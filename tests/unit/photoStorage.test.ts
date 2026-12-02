import { describe, expect, it, vi } from 'vitest';
import { PHOTO_SLOTS_CONFIG } from '../../src/config/photoMode';
import { EventBus } from '../../src/core/eventBus';
import { MemoryPhotoStore, SaveStore, MemoryKv, newSave, type PhotoStore, type SaveState } from '../../src/core/save';
import { attachPhotoSlotRewards, PhotoStorageManager, type FreePhotoMeta } from '../../src/systems/photoStorage';

const META: FreePhotoMeta = { day_id: null, mode: 'pov', ratio: '4:3', filter: 'standard' };
const blob = () => new Blob(['x'], { type: 'image/jpeg' });

function setup(photos: PhotoStore = new MemoryPhotoStore(), save: SaveState = newSave('a')) {
  const bus = new EventBus();
  const saves: string[] = [];
  bus.on('save_requested', (e) => saves.push(e.reason));
  let n = 0;
  const manager = new PhotoStorageManager({ save, photos, bus, uuid: () => `u${++n}`, now: () => new Date('2026-12-01T08:00:00Z') });
  return { manager, save, photos, bus, saves };
}

const fill = async (m: PhotoStorageManager, n: number) => { for (let i = 0; i < n; i++) await m.add(blob(), META); };

describe('PhotoStorageManager', () => {
  it('mặc định 10 ô, ảnh lưu vào kho ảnh và bản lưu', async () => {
    const { manager, save, photos, saves } = setup();
    expect(manager.capacity()).toBe(10);
    const r = await manager.add(blob(), META);
    expect(r.ok).toBe(true);
    expect(save.photo_album!.items).toHaveLength(1);
    expect(await photos.keys()).toEqual([save.photo_album!.items[0].key]);
    expect(save.photo_album!.items[0]).toMatchObject({ ...META, taken_at: '2026-12-01T08:00:00.000Z' });
    expect(saves).toContain('free_photo');
  });

  it('đầy 10 ô thì từ chối với lý do "full", không ghi thêm ảnh', async () => {
    const { manager, photos } = setup();
    await fill(manager, 10);
    expect(manager.isFull()).toBe(true);
    expect(await manager.add(blob(), META)).toEqual({ ok: false, reason: 'full' });
    expect(await photos.keys()).toHaveLength(10);
  });

  it('hai lần lưu song song khi còn 1 ô: chỉ một lần thành công', async () => {
    const { manager } = setup();
    await fill(manager, 9);
    const rs = await Promise.all([manager.add(blob(), META), manager.add(blob(), META)]);
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
    expect(manager.items()).toHaveLength(10);
  });

  it('kho ảnh lỗi: không tạo ô hỏng, lần sau vẫn lưu được', async () => {
    const photos = new MemoryPhotoStore();
    const put = vi.spyOn(photos, 'put').mockRejectedValueOnce(new Error('quota'));
    const { manager } = setup(photos);
    expect(await manager.add(blob(), META)).toEqual({ ok: false, reason: 'error' });
    expect(manager.items()).toHaveLength(0);
    put.mockRestore();
    expect((await manager.add(blob(), META)).ok).toBe(true);
  });

  it('xóa ảnh: bỏ ô, bỏ dữ liệu ảnh và có lại chỗ trống', async () => {
    const { manager, photos } = setup();
    await fill(manager, 10);
    const first = manager.items()[0];
    expect(await manager.remove(first.id)).toBe(true);
    expect(await manager.remove(first.id)).toBe(false);
    expect(manager.items()).toHaveLength(9);
    expect(await photos.get(first.key)).toBeNull();
    expect(manager.isFull()).toBe(false);
  });

  it('mất dữ liệu ảnh trong máy: load trả null chứ không ném lỗi', async () => {
    const { manager, photos } = setup();
    await manager.add(blob(), META);
    await photos.clear();
    expect(await manager.load(manager.items()[0].id)).toBeNull();
    vi.spyOn(photos, 'get').mockRejectedValue(new Error('idb'));
    expect(await manager.load(manager.items()[0].id)).toBeNull();
  });

  it('mỗi nguồn thưởng chỉ cộng một lần; tổng tối đa 20', () => {
    const { manager } = setup();
    expect(manager.grantSlots('a', 5)).toBe(5);
    expect(manager.grantSlots('a', 5)).toBe(0);
    expect(manager.capacity()).toBe(15);
    expect(manager.grantSlots('b', 50)).toBe(5);
    expect(manager.capacity()).toBe(PHOTO_SLOTS_CONFIG.max);
    expect(manager.hasGrant('a')).toBe(true);
    expect(manager.hasGrant('zzz')).toBe(false);
  });

  it('bản lưu cũ không có photo_album vẫn đọc được; dữ liệu hỏng bị bỏ qua', async () => {
    const old = newSave('a') as unknown as Record<string, unknown>;
    delete old.photo_album;
    const kv = new MemoryKv();
    kv.setItem('htx.save', JSON.stringify(old));
    const loaded = new SaveStore(kv).load();
    expect(loaded.status).toBe('loaded');
    const { manager } = setup(new MemoryPhotoStore(), loaded.save);
    expect(manager.capacity()).toBe(10);
    expect(manager.items()).toEqual([]);

    const broken = newSave('b');
    broken.photo_album = { items: [null, { id: 'x' }] as never, grants: { bad: 'nhiều' as never } };
    const m2 = setup(new MemoryPhotoStore(), broken).manager;
    expect(m2.items()).toEqual([]);
    expect(m2.capacity()).toBe(10);
  });
});

describe('thưởng ô khi xong bảng việc nhỏ', () => {
  const SLOTS = PHOTO_SLOTS_CONFIG.checklist_reward.slots;

  it('làm xong việc cuối → +5 một lần, báo một lần (kể cả Trang khác sau đó)', () => {
    const { manager, save, bus } = setup();
    const grants: number[] = [];
    attachPhotoSlotRewards(bus, manager, save, (n) => grants.push(n));
    bus.emit('checklist_item_done', { item_id: 'a', page_id: 'p1', done: 3, total: 4 });
    expect(grants).toEqual([]);
    bus.emit('checklist_item_done', { item_id: 'b', page_id: 'p1', done: 4, total: 4 });
    bus.emit('checklist_item_done', { item_id: 'b', page_id: 'p2', done: 4, total: 4 });
    expect(grants).toEqual([SLOTS]);
    expect(manager.capacity()).toBe(10 + SLOTS);
  });

  it('bản lưu đã xong bảng từ trước khi có tính năng → được cộng ngay khi gắn', () => {
    const save = newSave('a');
    save.checklist = { p1: { zones: [], photos: 1, found: 0, main: true, all_done: true } };
    const { manager, bus } = setup(new MemoryPhotoStore(), save);
    const grants: number[] = [];
    const off = attachPhotoSlotRewards(bus, manager, save, (n) => grants.push(n));
    expect(manager.capacity()).toBe(10 + SLOTS);
    expect(grants).toEqual([SLOTS]);
    off();
  });
});
