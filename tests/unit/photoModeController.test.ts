import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { PHOTO_MODE_CONFIG, PHOTO_TEXT } from '../../src/config/photoMode';
import { EventBus } from '../../src/core/eventBus';
import { MemoryPhotoStore, newSave } from '../../src/core/save';
import { createFreePhotoGallery } from '../../src/game/runtime/freePhotoGallery';
import { createPhotoModeController, type PhotoStage, type StageFrame } from '../../src/game/runtime/photoModeController';
import { PhotoStorageManager } from '../../src/systems/photoStorage';
import { createUiStore } from '../../src/ui/game/store';

const flush = () => new Promise((r) => setTimeout(r, 0));
const NO_LOOK = { dx: 0, dy: 0, zoom: 0 };

function setup(opts: { tripod?: boolean; room?: boolean; viewport?: { width: number; height: number } } = {}) {
  const ui = createUiStore();
  ui.set({ mode: 'day', fade: { on: false, label: '' } });
  const bus = new EventBus();
  const save = newSave('a');
  const photos = new MemoryPhotoStore();
  let n = 0;
  const storage = new PhotoStorageManager({ save, photos, bus, uuid: () => `p${++n}` });
  let url = 0;
  const revoked: string[] = [];
  const urls = { create: () => `blob:${++url}`, revoke: (u: string) => revoked.push(u) };
  const gallery = createFreePhotoGallery({ ui, storage, urls });

  const frames: StageFrame[] = [];
  const log: string[] = [];
  const scene = new THREE.Scene();
  const stage: PhotoStage = {
    scene,
    dayId: 'd.g07.01',
    tripodAvailable: opts.tripod ?? true,
    enter: () => ({ yaw: 0.3, pitch: 0.1 }),
    exit: () => log.push('exit'),
    update: (f) => frames.push(f),
    lens: (fov) => new THREE.PerspectiveCamera(fov),
    placeTripod: () => (opts.room === false ? null : { lens: [1, 1.2, 2], pitch: 0.17 }),
    removeTripod: () => log.push('removeTripod'),
    rotatePlayer: (r) => log.push(`rotate:${r.toFixed(2)}`),
    setTripodLed: () => undefined,
    setTripodVisible: (v) => log.push(`tripodVisible:${v}`),
  };
  let current: PhotoStage | null = stage;
  let locked = false;
  const viewport = opts.viewport ?? { width: 1280, height: 720 };
  const capture = vi.fn(async (..._a: unknown[]) => new Blob(['raw'], { type: 'image/jpeg' }));
  const share = vi.fn(async () => 'shared' as const);
  const download = vi.fn();
  const onShot = vi.fn();
  const onToggle = vi.fn();
  const preview = vi.fn();
  const ctl = createPhotoModeController({
    ui, storage, gallery, urls,
    stage: () => current,
    queueLocked: () => locked,
    viewport: () => viewport,
    capture,
    bake: async (b) => b,
    share, download, onShot, onToggle, preview,
    sfx: () => undefined,
    flash: () => undefined,
    caption: () => 'Vùng Ký Ức',
    now: () => new Date('2026-12-01T08:00:00Z'),
  });
  const run = (seconds: number) => { for (let t = 0; t < seconds - 1e-9; t += 0.25) ctl.frame(0.25, NO_LOOK); };
  return {
    ctl, ui, storage, gallery, photos, frames, log, capture, share, download, onShot, onToggle, preview, viewport, revoked, run,
    cam: () => ui.get().camera!,
    setLocked: (v: boolean) => { locked = v; },
    dropStage: () => { current = null; },
  };
}

describe('mở / đóng máy ảnh', () => {
  it('mở: hiện khung ngắm nằm trong màn hình, mặc định cầm tay, 0/10 ô', () => {
    const { ctl, cam, onToggle, frames } = setup();
    ctl.open();
    expect(ctl.active()).toBe(true);
    expect(cam()).toMatchObject({ mode: 'pov', ratio: '4:3', filter: 'standard', countdown: null, used: 0, capacity: 10, review: null });
    expect(cam().frame.width).toBeLessThan(1280);
    expect(onToggle).toHaveBeenLastCalledWith(true);
    ctl.frame(0.016, NO_LOOK);
    expect(frames.at(-1)).toMatchObject({ mode: 'pov', yaw: 0.3, pitch: 0.1, motion: null, tripod: null });
  });

  it.each([
    ['đang thoại', { dialogue: { who: 'A', color: '#000', text: 'x' } }],
    ['đang chụp ảnh cốt truyện', { photo: { phase: 'ready', mode: 'timer', seconds: 0, posed: false, url: null, marks: [], score: 0, display: 'marks' } }],
    ['đang mở bảng', { panel: 'menu' }],
    ['đang chuyển cảnh', { fade: { on: true, label: '' } }],
  ])('không mở được khi %s', (_name, patch) => {
    const { ctl, ui } = setup();
    ui.set(patch as never);
    ctl.open();
    expect(ctl.active()).toBe(false);
    expect(ui.get().camera ?? null).toBeNull();
  });

  it('không mở được khi hàng đợi trình diễn đang khóa', () => {
    const { ctl, setLocked } = setup();
    setLocked(true);
    ctl.open();
    expect(ctl.active()).toBe(false);
  });

  it.each(['dialogue', 'queue', 'scene'])('cốt truyện giành điều khiển (%s) → tự đóng và trả lại mọi thứ', async (how) => {
    const s = setup();
    s.ctl.open();
    s.ctl.setMode('tripod');
    s.ctl.shutter();
    if (how === 'dialogue') s.ui.set({ dialogue: { who: 'A', color: '#000', text: 'x' } });
    if (how === 'queue') s.setLocked(true);
    if (how === 'scene') s.dropStage();
    s.run(12);
    await flush();
    expect(s.ctl.active()).toBe(false);
    expect(s.ui.get().camera).toBeNull();
    expect(s.log).toContain('removeTripod');
    expect(s.log).toContain('exit');
    expect(s.capture).not.toHaveBeenCalled();
    expect(s.onToggle).toHaveBeenLastCalledWith(false);
    expect(s.preview).toHaveBeenLastCalledWith('none');
  });
});

describe('chỉnh máy', () => {
  it('đổi màu → xem trước ngay; đổi khung → khung đổi tỉ lệ; đổi cỡ màn hình → tính lại', () => {
    const s = setup();
    s.ctl.open();
    s.ctl.setOption({ filter: 'bw' });
    expect(s.preview).toHaveBeenLastCalledWith(expect.stringContaining('grayscale(1)'));
    s.ctl.setOption({ ratio: '1:1' });
    expect(s.cam().frame.width).toBeCloseTo(s.cam().frame.height, 0);
    s.viewport.width = 390; s.viewport.height = 844;
    s.ctl.frame(0.016, NO_LOOK);
    expect(s.cam().frame.width).toBeLessThanOrEqual(390);
  });

  it('kéo để ngắm, lăn/chụm và nút để zoom, có chặn trên dưới', () => {
    const s = setup();
    s.ctl.open();
    s.ctl.frame(0.016, { dx: 100, dy: 10000, zoom: 0 });
    expect(s.frames.at(-1)!.yaw).toBeLessThan(0.3);
    expect(s.frames.at(-1)!.pitch).toBeCloseTo((PHOTO_MODE_CONFIG.pitch_max_deg * Math.PI) / 180);
    for (let i = 0; i < 30; i++) s.ctl.zoom(1);
    expect(s.cam().canZoomIn).toBe(false);
    s.ctl.frame(0.016, { dx: 0, dy: 0, zoom: 100 });
    expect(s.cam().canZoomOut).toBe(false);
  });
});

describe('chân máy và hẹn giờ', () => {
  it('đặt được chân máy; không có chỗ thì ở lại cầm tay kèm lời nhắc', () => {
    const ok = setup();
    ok.ctl.open(); ok.ctl.setMode('tripod'); ok.ctl.setOption({ pose: 'sit' }); ok.ctl.frame(0.016, NO_LOOK);
    expect(ok.cam()).toMatchObject({ mode: 'tripod', view: 'lens' });
    expect(ok.frames.at(-1)).toMatchObject({ mode: 'tripod', tripod: [1, 1.2, 2], motion: 'sit_ground' });

    const no = setup({ room: false });
    no.ctl.open(); no.ctl.setMode('tripod');
    expect(no.cam()).toMatchObject({ mode: 'pov', message: PHOTO_TEXT.tripod_no_room });
  });

  it('đặt chân máy: tự chĩa vào người và trả zoom về 1× để thấy cả người', () => {
    const s = setup();
    s.ctl.open(); s.ctl.zoom(1); s.ctl.zoom(1);
    s.ctl.setMode('tripod');
    expect(s.cam().zoom).toBeCloseTo(1);
    expect(s.frames.at(-1)!.pitch).toBeCloseTo(0.17);
  });

  it('phòng 2026 (không hỗ trợ chân máy) giữ chế độ cầm tay', () => {
    const s = setup({ tripod: false });
    s.ctl.open(); s.ctl.setMode('tripod');
    expect(s.cam()).toMatchObject({ mode: 'pov', tripodAvailable: false });
  });

  it('hẹn 3 giây: đếm 3 → 2 → 1 rồi chụp đúng một lần', async () => {
    const s = setup();
    s.ctl.open(); s.ctl.setMode('tripod'); s.ctl.setOption({ timer: 3 });
    s.ctl.shutter();
    expect(s.cam().countdown).toBe(3);
    s.run(1.25);
    expect(s.cam().countdown).toBe(2);
    expect(s.capture).not.toHaveBeenCalled();
    s.run(5);
    await flush();
    expect(s.capture).toHaveBeenCalledTimes(1);
    expect(s.onShot).toHaveBeenCalledTimes(1);
    expect(s.cam().review).not.toBeNull();
    expect(s.log.indexOf('tripodVisible:false')).toBeLessThan(s.log.indexOf('tripodVisible:true'));
  });

  it('bấm lại nút chụp khi đang đếm = hủy hẹn giờ', async () => {
    const s = setup();
    s.ctl.open(); s.ctl.setMode('tripod'); s.ctl.shutter(); s.ctl.shutter();
    expect(s.cam().countdown).toBeNull();
    s.run(12); await flush();
    expect(s.capture).not.toHaveBeenCalled();
  });
});

describe('góc "Nhìn quanh" của chân máy', () => {
  it('kéo/lăn lúc nhìn quanh là xoay camera nhìn, KHÔNG được xê dịch ống kính trên chân máy', () => {
    const s = setup();
    s.ctl.open(); s.ctl.setMode('tripod');
    expect(s.ctl.lookGoesToScene()).toBe(false);
    s.ctl.setView('follow');
    expect(s.ctl.lookGoesToScene()).toBe(true);
    const before = { ...s.frames.at(-1)! }, zoom = s.cam().zoom;
    s.ctl.frame(0.016, { dx: 300, dy: 200, zoom: 3 });
    expect(s.frames.at(-1)).toMatchObject({ yaw: before.yaw, pitch: before.pitch });
    expect(s.cam().zoom).toBe(zoom);
    s.ctl.setView('lens');
    expect(s.ctl.lookGoesToScene()).toBe(false);
  });
});

describe('sau khi chụp', () => {
  async function shot(opts: Parameters<typeof setup>[0] = {}) {
    const s = setup(opts);
    s.ctl.open(); s.ctl.shutter(); await flush();
    return s;
  }

  it('cầm tay chụp ngay, đúng cỡ ảnh của khung đã chọn', async () => {
    const s = setup();
    s.ctl.open(); s.ctl.setOption({ ratio: '16:9' }); s.ctl.shutter(); s.ctl.shutter(); await flush();
    expect(s.capture).toHaveBeenCalledTimes(1);
    expect(s.capture.mock.calls[0][2]).toMatchObject({ width: 1280, height: 720 });
  });

  it('lưu bấm hai lần liền chỉ thành một ảnh', async () => {
    const s = await shot();
    void s.ctl.save(); void s.ctl.save(); await flush();
    await s.ctl.save();
    expect(s.storage.items()).toHaveLength(1);
    expect(s.cam().review).toMatchObject({ saved: true, message: PHOTO_TEXT.saved });
    expect(s.cam().used).toBe(1);
  });

  it('đầy ô: báo đầy kèm danh sách ảnh để xóa; xóa một tấm rồi lưu được', async () => {
    const s = await shot();
    for (let i = 0; i < 10; i++) await s.storage.add(new Blob(['x']), { day_id: null, mode: 'pov', ratio: '4:3', filter: 'standard' });
    await s.ctl.save(); await flush();
    expect(s.cam().review).toMatchObject({ saved: false, full: true });
    expect(s.ui.get().freePhotos!.items).toHaveLength(10);
    await s.gallery.remove(s.ui.get().freePhotos!.items[0].id);
    s.ctl.frame(0.016, NO_LOOK);
    expect(s.cam().review!.full).toBe(false);
    await s.ctl.save();
    expect(s.storage.items()).toHaveLength(10);
    expect(s.cam().review!.saved).toBe(true);
  });

  it('tải xuống và chia sẻ không làm mất ảnh đang xem', async () => {
    const s = await shot();
    s.ctl.download();
    expect(s.download).toHaveBeenCalledWith(expect.any(Blob), 'vung-ky-uc-2026-12-01T08-00-00.jpg');
    await s.ctl.share();
    expect(s.cam().review!.message).toBe(PHOTO_TEXT.shared);
  });

  it('hủy chia sẻ thì không báo lỗi', async () => {
    const s = await shot();
    s.share.mockResolvedValueOnce('cancelled' as never);
    await s.ctl.share();
    expect(s.cam().review!.message).toBeNull();
  });

  it('"Chụp tiếp" quay về khung ngắm và giải phóng ảnh tạm; ngắm không xoay khi đang xem lại', async () => {
    const s = await shot();
    s.ctl.frame(0.016, { dx: 500, dy: 0, zoom: 0 });
    expect(s.frames.at(-1)!.yaw).toBe(0.3);
    s.ctl.retake();
    expect(s.cam().review).toBeNull();
    expect(s.revoked).toHaveLength(1);
  });

  it('đóng máy trong lúc ảnh đang xử lý: không bật màn xem lại', async () => {
    const s = setup();
    s.ctl.open(); s.ctl.shutter(); s.ctl.close(); await flush();
    expect(s.ui.get().camera).toBeNull();
    expect(s.onShot).not.toHaveBeenCalled();
  });

  it('lỗi chụp: ở lại khung ngắm và báo lỗi', async () => {
    const s = setup();
    s.capture.mockRejectedValueOnce(new Error('gl'));
    s.ctl.open(); s.ctl.shutter(); await flush();
    expect(s.cam()).toMatchObject({ review: null, message: PHOTO_TEXT.capture_error, busy: false });
  });
});

describe('thư viện ảnh tự do', () => {
  it('nạp ảnh, báo ảnh đã mất, giữ blob sẵn để chia sẻ ngay trong cú bấm', async () => {
    const s = setup();
    await s.storage.add(new Blob(['a']), { day_id: null, mode: 'pov', ratio: '4:3', filter: 'standard' });
    await s.storage.add(new Blob(['b']), { day_id: null, mode: 'tripod', ratio: '1:1', filter: 'bw' });
    await s.photos.delete(s.storage.items()[0].key);
    await s.gallery.open();
    const items = s.ui.get().freePhotos!.items;
    expect(items).toHaveLength(2);
    expect(items.filter((i) => i.missing)).toHaveLength(1);
    const ok = items.find((i) => !i.missing)!;
    expect(ok.url).toMatch(/^blob:/);
    expect(s.gallery.blob(ok.id)).toBeInstanceOf(Blob);
    s.gallery.close();
    expect(s.ui.get().freePhotos).toBeNull();
    expect(s.revoked.length).toBeGreaterThan(0);
  });
});

describe('đặt lại zoom từ thanh trạng thái', () => {
  it('zoom rồi bấm đặt lại → về 1.0×', () => {
    const { ctl, cam } = setup();
    ctl.open();
    ctl.zoom(1); ctl.zoom(1);
    expect(cam().zoom).toBeGreaterThan(1.1);
    ctl.zoomReset();
    expect(cam().zoom).toBeCloseTo(1, 5);
  });
});
