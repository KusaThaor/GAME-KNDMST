import { describe, expect, it } from 'vitest';
import { FREE_ALBUM_CONFIG as CFG } from '../../src/config/photoMode';
import { EventBus } from '../../src/core/eventBus';
import { MemoryKv, MemoryPhotoStore, SaveStore, attachAutosave, newSave, type SaveState } from '../../src/core/save';
import { createFreePhotoGallery } from '../../src/game/runtime/freePhotoGallery';
import { freeLeaves, openingLeaf } from '../../src/systems/freeAlbumLayout';
import { PhotoStorageManager, type FreePhotoMeta } from '../../src/systems/photoStorage';
import { createUiStore } from '../../src/ui/game/store';

const META: FreePhotoMeta = { day_id: null, mode: 'pov', ratio: '4:3', filter: 'standard' };
const blob = () => new Blob(['x'], { type: 'image/jpeg' });

function setup(save: SaveState = newSave('a')) {
  const bus = new EventBus();
  const kv = new MemoryKv();
  const store = new SaveStore(kv);
  attachAutosave(bus, store, () => save);                    // đúng đường tự lưu của game
  const photos = new MemoryPhotoStore();
  let n = 0;
  const manager = new PhotoStorageManager({ save, photos, bus, uuid: () => `u${++n}` });
  const reload = () => new PhotoStorageManager({ save: store.load().save, photos, bus: new EventBus() });
  return { manager, save, bus, store, photos, reload };
}
const fill = async (m: PhotoStorageManager, n: number) => { for (let i = 0; i < n; i++) await m.add(blob(), META); };
const slots = (m: PhotoStorageManager) => m.layout().map((e) => [e.photo.id, e.slot]);

describe('ô cố định trong sổ', () => {
  it('ảnh mới vào ô trống đầu tiên; xóa một ảnh thì ảnh khác KHÔNG dồn chỗ', async () => {
    const { manager } = setup();
    await fill(manager, 3);
    expect(slots(manager)).toEqual([['u1', 0], ['u2', 1], ['u3', 2]]);
    await manager.remove('u2');
    expect(slots(manager)).toEqual([['u1', 0], ['u3', 2]]);
    await manager.add(blob(), META);
    expect(slots(manager)).toEqual([['u1', 0], ['u4', 1], ['u3', 2]]);
  });

  it('bản lưu cũ chưa có `slot`: xếp theo thứ tự chụp, xóa ảnh giữa không làm ảnh sau dồn lên', async () => {
    const save = newSave('a');
    const old = (id: string) => ({ id, key: `free_${id}`, taken_at: '2026-12-01T08:00:00.000Z', day_id: null, mode: 'pov', ratio: '4:3', filter: 'standard' });
    save.photo_album = { items: [old('a'), old('b'), old('c')], grants: {} };
    const { manager, reload } = setup(save);
    expect(slots(manager)).toEqual([['a', 0], ['b', 1], ['c', 2]]);
    await manager.remove('a');
    expect(slots(manager)).toEqual([['b', 1], ['c', 2]]);
    expect(slots(reload())).toEqual([['b', 1], ['c', 2]]);
  });

  it('`slot` trùng hoặc hỏng trong bản lưu thì được xếp lại, không mất ảnh', () => {
    const save = newSave('a');
    const p = (id: string, slot: unknown) => ({ id, key: id, taken_at: 'x', day_id: null, mode: 'pov', ratio: '4:3', filter: 'standard', slot });
    save.photo_album = { items: [p('a', 1), p('b', 1), p('c', -4), p('d', 'zz')] as never, grants: {} };
    const got = slots(setup(save).manager);
    expect(got.map((e) => e[0]).sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(new Set(got.map((e) => e[1])).size).toBe(4);
  });
});

describe('trang trí từng ảnh', () => {
  it('quote, kiểu ghi chú, khung, băng dính, góc nghiêng được tự lưu và còn nguyên sau khi tải lại', async () => {
    const { manager, reload } = setup();
    await fill(manager, 1);
    expect(manager.decorate('u1', { caption: 'Giờ ra chơi vui nhất!', note_style: 'ink', frame_style: 'stamp', washi_style: 'mint_stripe', tilt: 4 })).toBe(true);
    expect(reload().items()[0]).toMatchObject({ caption: 'Giờ ra chơi vui nhất!', note_style: 'ink', frame_style: 'stamp', washi_style: 'mint_stripe', tilt: 4 });
  });

  it('chữ quá dài bị cắt (đếm theo ký tự, không cắt đôi emoji), bỏ ký tự điều khiển, giữ dấu cách đang gõ', async () => {
    const { manager } = setup();
    await fill(manager, 1);
    manager.decorate('u1', { caption: '🌸'.repeat(CFG.caption_max + 20) });
    expect(Array.from(manager.items()[0].caption!)).toHaveLength(CFG.caption_max);
    manager.decorate('u1', { caption: 'Nhớ\u0007 mãi \n\n\n\nlớp 6A ' });
    expect(manager.items()[0].caption).toBe('Nhớ mãi \n\nlớp 6A ');
  });

  it('giá trị lạ bị bỏ qua, góc nghiêng bị kẹp, ảnh không tồn tại trả false', async () => {
    const { manager } = setup();
    await fill(manager, 1);
    manager.decorate('u1', { frame_style: 'rounded', tilt: 90 });
    manager.decorate('u1', { frame_style: 'hack' as never, note_style: 'x' as never, washi_style: '"><img>', tilt: Number.NaN });
    const p = manager.items()[0];
    expect(p.frame_style).toBe('rounded');
    expect(p.note_style).toBeUndefined();
    expect(p.washi_style).toBeUndefined();
    expect(p.tilt).toBe(CFG.tilt_max);
    expect(manager.decorate('khong-co', { tilt: 1 })).toBe(false);
  });
});

describe('sticker và ghi chú trên trang', () => {
  it('dán, kéo, gỡ sticker; vị trí bị kẹp trong trang; tự lưu', () => {
    const { manager, reload } = setup();
    const id = manager.placeSticker('free.p0', 'star', 150, -20)!;
    expect(manager.pageStickers()['free.p0']).toMatchObject([{ id, kind: 'star', x: 92, y: 6 }]);
    expect(manager.moveSticker('free.p0', id, 40.04, 55.55)).toBe(true);
    expect(reload().pageStickers()['free.p0']).toMatchObject([{ x: 40, y: 55.6 }]);
    expect(manager.removeSticker('free.p0', id)).toBe(true);
    expect(reload().pageStickers()['free.p0'] ?? []).toEqual([]);
  });

  it('thêm, sửa, xóa ghi chú; tự lưu', () => {
    const { manager, reload } = setup();
    const id = manager.addNote('free.cover')!;
    expect(manager.updateNote('free.cover', id, { text: 'Hè 2014', style: 'caption', tilt: -3, x: 20, y: 80 })).toBe(true);
    expect(reload().pageNotes()['free.cover']).toEqual([{ id, text: 'Hè 2014', style: 'caption', tilt: -3, x: 20, y: 80 }]);
    expect(manager.removeNote('free.cover', id)).toBe(true);
    expect(reload().pageNotes()['free.cover'] ?? []).toEqual([]);
  });

  it('mã trang lạ bị từ chối (không ghi đè khóa của đối tượng), mỗi trang có giới hạn', () => {
    const { manager } = setup();
    for (const bad of ['__proto__', 'constructor', 'free.p999', 'm1.page1', '']) {
      expect(manager.placeSticker(bad, 'star', 10, 10), bad).toBeNull();
      expect(manager.addNote(bad), bad).toBeNull();
    }
    for (let i = 0; i < CFG.stickers_per_page; i++) expect(manager.placeSticker('free.p1', 'star', 10, 10)).not.toBeNull();
    expect(manager.placeSticker('free.p1', 'star', 10, 10)).toBeNull();
    for (let i = 0; i < CFG.notes_per_page; i++) expect(manager.addNote('free.p1')).not.toBeNull();
    expect(manager.addNote('free.p1')).toBeNull();
  });

  it('dữ liệu trang trí hỏng trong bản lưu không làm vỡ sổ', () => {
    const save = newSave('a');
    save.photo_album = { items: [], grants: {}, page_stickers: { 'free.p0': 'rác' as never, 'free.p1': [null, { id: 's', kind: 'star', x: 1, y: 2, rotate: 0 }] as never }, page_notes: 7 as never };
    const { manager } = setup(save);
    expect(manager.pageStickers()['free.p0'] ?? []).toEqual([]);
    expect(manager.pageStickers()['free.p1']).toHaveLength(1);
    expect(manager.pageNotes()).toEqual({});
    expect(manager.addNote('free.p0')).not.toBeNull();
  });
});

describe('gallery đưa trang trí ra giao diện', () => {
  it('mỗi thay đổi hiện ngay; ảnh có sẵn góc nghiêng và khung mặc định', async () => {
    const { manager } = setup();
    await fill(manager, 2);
    const ui = createUiStore();
    const gallery = createFreePhotoGallery({ ui, storage: manager, urls: { create: () => 'blob:1', revoke: () => undefined } });
    await gallery.open();
    const first = () => ui.get().freePhotos!.items.find((i) => i.id === 'u1')!;
    expect(first()).toMatchObject({ slot: 0, caption: '', frame: 'polaroid', washi: 'auto', noteStyle: 'sticky' });
    expect(Math.abs(first().tilt)).toBeGreaterThan(0);
    gallery.decorate('u1', { caption: 'A', tilt: 0 });
    expect(first()).toMatchObject({ caption: 'A', tilt: 0 });
    const s = gallery.placeSticker('free.p0', 'heart', 50, 50)!;
    expect(ui.get().freePhotos!.stickers['free.p0']).toHaveLength(1);
    gallery.removeSticker('free.p0', s);
    expect(ui.get().freePhotos!.stickers['free.p0'] ?? []).toEqual([]);
    const note = gallery.addNote('free.p0')!;
    gallery.updateNote('free.p0', note, { text: 'ghi' });
    expect(ui.get().freePhotos!.notes['free.p0'][0].text).toBe('ghi');
  });
});

describe('chia trang quyển sổ', () => {
  it('trang bìa + đủ trang cho mọi ô (kể cả ô còn trống), thêm trang cuối cho chẵn', () => {
    expect(freeLeaves(10, -1)).toEqual([{ kind: 'cover' }, ...[0, 1, 2, 3, 4].map((page) => ({ kind: 'page', page }))]);
    expect(freeLeaves(15, -1)).toHaveLength(10);              // bìa + 8 trang + 1 trang cuối
    expect(freeLeaves(15, -1).at(-1)).toEqual({ kind: 'end' });
    expect(freeLeaves(10, 13).filter((l) => l.kind === 'page')).toHaveLength(7);   // ô vượt dung lượng vẫn có trang
  });
  it('mở sổ tại trang có ảnh mới nhất; chưa có ảnh thì ở trang bìa', () => {
    expect(openingLeaf(null)).toBe(0);
    expect(openingLeaf(0)).toBe(1);
    expect(openingLeaf(1)).toBe(1);
    expect(openingLeaf(7)).toBe(4);
  });
});
