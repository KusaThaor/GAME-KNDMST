import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { SELFIE_FRAME } from '../../src/config/photo';
import { PHOTO_MODE_CONFIG, PHOTO_TEXT } from '../../src/config/photoMode';
import { EventBus } from '../../src/core/eventBus';
import { MemoryPhotoStore, newSave } from '../../src/core/save';
import { createFreePhotoGallery } from '../../src/game/runtime/freePhotoGallery';
import { createPhotoModeController, type PhotoStage, type StageFrame } from '../../src/game/runtime/photoModeController';
import { PhotoStorageManager } from '../../src/systems/photoStorage';
import { createUiStore } from '../../src/ui/game/store';

const flush = () => new Promise((r) => setTimeout(r, 0));
const NO_LOOK = { dx: 0, dy: 0, zoom: 0 };

function setup(opts: { tripod?: boolean; room?: boolean; run?: boolean; viewport?: { width: number; height: number; safeLeft?: number; safeRight?: number } } = {}) {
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
  const body = { position: [9, 0, 9] as [number, number, number], height: 1.35 };
  const facingOff = { value: 0 };
  const friends = { value: 0 };
  /** Các bạn đang đứng trong tầm (mã) và bạn nằm dưới ngón chạm kế tiếp. */
  const crowd = { ids: [] as string[], hit: null as string | null };
  const stick = { on: false };
  /** Chỗ đã canh: cách nhân vật bao xa (m); null = chưa có chỗ nào được nhớ. */
  const spot = { distance: null as number | null };
  /** Đặt chân máy ở (1, 1,2, 2): chỗ đứng nằm cách ống kính 3 m ngay trước mặt. */
  const lensAt: [number, number, number] = [1, 1.2, 2];
  const stage: PhotoStage = {
    scene,
    dayId: 'd.g07.01',
    tripodAvailable: opts.tripod ?? true,
    enter: () => ({ yaw: 0.3, pitch: 0.1 }),
    exit: () => log.push('exit'),
    update: (f) => frames.push(f),
    lens: (fov) => new THREE.PerspectiveCamera(fov),
    placeTripod: (yaw) => {
      if (opts.room === false) return null;
      log.push('place');
      body.position = [lensAt[0] - Math.sin(yaw) * 3, 0, lensAt[2] - Math.cos(yaw) * 3];   // đưa vào khung
      facingOff.value = 0;
      return { lens: lensAt };
    },
    startRun: () => {
      if (opts.run === false) return false;
      log.push('startRun');
      spot.distance = 4;
      body.position = [9, 0, 9];                                       // ra đứng cạnh máy, ngoài khung
      return true;
    },
    spotDistance: () => spot.distance,
    returnToSpot: () => {
      log.push('returnToSpot');
      spot.distance = 0;
      const yaw = frames.at(-1)?.yaw ?? 0.3;
      body.position = [lensAt[0] - Math.sin(yaw) * 3, 0, lensAt[2] - Math.cos(yaw) * 3];   // về đúng chỗ đã canh, trong khung
    },
    lookAtSpot: () => log.push('lookAtSpot'),
    setFrameMark: (on) => log.push(`mark:${on}`),
    playerBody: () => body,
    facingOff: () => facingOff.value,
    friendCount: () => friends.value,
    friendList: () => crowd.ids.map((id) => ({ id, name: id.toUpperCase() })),
    pickFriend: () => crowd.hit,
    pushing: () => stick.on,
    asPhotographed: (_camera, draw) => { log.push('asPhotographed'); draw(); },
    removeTripod: () => { log.push('removeTripod'); spot.distance = null; },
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
    ctl, ui, storage, gallery, photos, frames, log, body, facingOff, friends, crowd, stick, spot, capture, share, download, onShot, onToggle, preview, viewport, revoked, run,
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
    s.ctl.shutter(); s.ctl.shutter();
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

describe('khung ngắm theo cỡ màn', () => {
  const frameAt = (viewport: { width: number; height: number; safeLeft?: number; safeRight?: number }, ratio: '4:3' | '1:1' | '16:9' | 'polaroid' = '4:3') => {
    const s = setup({ viewport });
    s.ctl.open();
    s.ctl.setOption({ ratio });
    return s.cam().frame;
  };

  it.each([
    [640, 360, 384, 288], [667, 320, 395, 296], [667, 375, 411, 308], [844, 340, 421, 316],
    [844, 390, 488, 366], [932, 430, 541, 406], [800, 300, 384, 288],
  ])('điện thoại ngang %i×%i: khung 4:3 cao gần hết màn, hai bên chừa đủ cột nút', (width, height, w, h) => {
    const f = frameAt({ width, height });
    expect(f).toEqual({ width: w, height: h });
    expect((width - f.width) / 2).toBeGreaterThanOrEqual(128);
    expect((f.width * f.height) / (width * height)).toBeGreaterThanOrEqual(width === 844 && height === 390 ? 0.5 : 0.45);
  });

  it('tai thỏ ở bên nào cũng không để cột nút đè khung', () => {
    for (const notch of [{ safeLeft: 47 }, { safeRight: 47 }, { safeLeft: 47, safeRight: 47 }]) {
      const f = frameAt({ width: 667, height: 375, ...notch });
      const side = (667 - f.width) / 2;
      expect(side).toBeGreaterThanOrEqual(128 + (notch.safeLeft ?? 0) - 0.5);
      expect(side).toBeGreaterThanOrEqual(124 + (notch.safeRight ?? 0) - 0.5);
    }
  });

  it('đổi khung trên điện thoại ngang: đúng tỉ lệ; Polaroid còn chỗ cho phần giấy trắng dưới ảnh', () => {
    expect(frameAt({ width: 844, height: 390 }, '1:1')).toEqual({ width: 366, height: 366 });
    const wide = frameAt({ width: 844, height: 390 }, '16:9');
    expect(wide.width / wide.height).toBeCloseTo(16 / 9, 1);
    for (const [width, height] of [[640, 360], [667, 320], [800, 300], [844, 390]]) {
      const f = frameAt({ width, height }, 'polaroid');
      expect(f.width / f.height).toBeCloseTo(4 / 3, 1);
      expect(height / 2 + f.height / 2 + Math.round(f.width * SELFIE_FRAME.bottom)).toBeLessThanOrEqual(height);
    }
  });

  it('laptop và máy tính bảng ngang giữ khung như trước', () => {
    expect(frameAt({ width: 1280, height: 720 })).toEqual({ width: 757, height: 568 });
    expect(frameAt({ width: 1366, height: 768 })).toEqual({ width: 821, height: 616 });
    expect(frameAt({ width: 1920, height: 1080 })).toEqual({ width: 1237, height: 928 });
    expect(frameAt({ width: 1180, height: 820 })).toEqual({ width: 802, height: 602 });
  });

  it('đang mở máy mà đổi cỡ / lật máy: khung và góc nhìn tính lại ngay, vùng trong khung vẫn đúng bằng ảnh sẽ chụp', () => {
    const s = setup({ viewport: { width: 844, height: 390 } });
    s.ctl.open();
    for (const v of [{ width: 667, height: 320, safeLeft: 0 }, { width: 667, height: 320, safeLeft: 44 }, { width: 1280, height: 720, safeLeft: 0 }]) {
      Object.assign(s.viewport, v);
      s.ctl.frame(0.016, NO_LOOK);
      const live = (s.frames.at(-1)!.liveFov * Math.PI) / 360, shown = s.cam().frame;
      const inside = (Math.atan(Math.tan(live) * (shown.height / v.height)) * 360) / Math.PI;
      expect(inside).toBeCloseTo(PHOTO_MODE_CONFIG.fov, 0);
    }
  });
});

/** Đặt chân máy rồi đưa nhân vật ra ngoài khung (để thử đếm giờ tại chỗ). */
const outOfFrame = (s: ReturnType<typeof setup>) => { s.body.position = [9, 0, 9]; };
/** Nhân vật đứng giữa khung, 3 m trước ống kính. */
const intoFrame = (s: ReturnType<typeof setup>) => {
  const yaw = s.frames.at(-1)!.yaw;
  s.body.position = [1 - Math.sin(yaw) * 3, 0, 2 - Math.cos(yaw) * 3];
};

describe('chân máy: canh góc → đặt máy → canh mình → chụp & chạy về', () => {
  const tripod = (opts: Parameters<typeof setup>[0] = {}) => { const s = setup(opts); s.ctl.open(); s.ctl.setMode('tripod'); return s; };

  it('chọn Chân máy mới chỉ là canh góc (step "frame"): chưa đặt máy, chưa đưa ai đi đâu, vẫn kéo để ngắm và zoom được', () => {
    const s = setup();
    s.ctl.open(); s.ctl.zoom(1);
    expect(s.cam().step).toBeNull();                                  // cầm tay không có bước
    s.ctl.setMode('tripod');
    s.ctl.frame(0.016, { dx: 100, dy: 0, zoom: 0 });
    expect(s.cam()).toMatchObject({ mode: 'tripod', step: 'frame', placed: false, view: 'lens', countdown: null });
    expect(s.cam().zoom).toBeGreaterThan(1);                           // giữ nguyên góc đang canh
    expect(s.frames.at(-1)).toMatchObject({ mode: 'tripod', tripod: null, motion: null, face: null });
    expect(s.frames.at(-1)!.yaw).toBeLessThan(0.3);
    expect(s.log).not.toContain('place');
  });

  it('nút chụp lần đầu = ĐẶT MÁY: đúng góc đã canh, nhìn qua ống kính, nhân vật vào thế ngay, KHÔNG đếm giờ, không chạy đi đâu', () => {
    const s = tripod();
    s.ctl.setOption({ timer: 3, pose: 'sit' });
    s.ctl.frame(0.016, { dx: 100, dy: 0, zoom: 0 });
    const aimed = s.frames.at(-1)!;
    s.ctl.shutter();
    s.ctl.frame(0.016, NO_LOOK);
    expect(s.cam()).toMatchObject({ step: 'stand', placed: true, view: 'lens', countdown: null, posed: true, inFrame: true });
    expect(s.frames.at(-1)).toMatchObject({ tripod: [1, 1.2, 2], yaw: aimed.yaw, pitch: aimed.pitch, motion: 'sit_ground' });
    expect(s.log).toContain('place');
    expect(s.log).not.toContain('startRun');
    expect(s.log).not.toContain('lookAtSpot');
    expect(s.log.filter((l) => l.startsWith('mark:')).at(-1)).not.toBe('mark:true');   // chưa có vòng sáng
    expect(s.capture).not.toHaveBeenCalled();
  });

  it('đã đặt máy: đổi dáng, mặt, giờ có hiệu lực ngay (không cần đặt lại)', () => {
    const s = tripod();
    s.ctl.shutter();
    s.ctl.setOption({ pose: 'think', face: 'wink', timer: 10 });
    expect(s.frames.at(-1)).toMatchObject({ motion: 'think', face: 'wink' });
    expect(s.cam()).toMatchObject({ step: 'stand', timer: 10, countdown: null });
    s.ctl.shutter();
    expect(s.cam().countdown).toBe(10);
  });

  it('đang canh mình vẫn bấm "Nhìn quanh" và quay lại ống kính như cũ', () => {
    const s = tripod();
    s.ctl.shutter();
    s.ctl.setView('follow');
    expect(s.cam()).toMatchObject({ step: 'stand', view: 'follow' });
    s.ctl.setView('lens');
    expect(s.cam().view).toBe('lens');
  });

  it('không có chỗ đứng trước ống kính: báo, ở lại bước canh góc, không đếm', () => {
    const s = tripod({ room: false });
    s.ctl.shutter();
    expect(s.cam()).toMatchObject({ step: 'frame', placed: false, countdown: null, message: PHOTO_TEXT.tripod_no_room });
  });

  it('phòng 2026 (không hỗ trợ chân máy) giữ chế độ cầm tay, không có bước nào', () => {
    const s = setup({ tripod: false });
    s.ctl.open(); s.ctl.setMode('tripod');
    expect(s.cam()).toMatchObject({ mode: 'pov', tripodAvailable: false, step: null });
  });

  it('bấm Chụp khi đang trong khung: máy nhớ chỗ đứng, nhân vật ra cạnh máy, vòng sáng hiện, góc Nhìn quanh, bắt đầu đếm', () => {
    const s = tripod();
    s.ctl.setOption({ timer: 3 });
    s.ctl.shutter();
    s.ctl.shutter();
    s.ctl.frame(0.016, NO_LOOK);
    expect(s.cam()).toMatchObject({ step: 'run', view: 'follow', countdown: 3, posed: false });
    expect(s.log).toEqual(expect.arrayContaining(['startRun', 'lookAtSpot', 'mark:true']));
    expect(s.log.indexOf('startRun')).toBeLessThan(s.log.indexOf('lookAtSpot'));
    expect(s.log.filter((l) => l === 'place')).toHaveLength(1);        // không đặt lại máy
  });

  it('bấm Chụp lúc đang ngoài khung: đếm tại chỗ, vẫn ở bước "stand", không đổi góc nhìn, không đưa ai đi đâu', () => {
    const s = tripod();
    s.ctl.shutter();
    outOfFrame(s);
    s.ctl.frame(0.016, NO_LOOK);
    expect(s.cam().inFrame).toBe(false);
    s.ctl.shutter();
    expect(s.cam()).toMatchObject({ step: 'stand', view: 'lens', countdown: 5 });
    expect(s.log).not.toContain('startRun');
    expect(s.log).not.toContain('lookAtSpot');
    expect(s.log.filter((l) => l.startsWith('mark:')).at(-1)).not.toBe('mark:true');
  });

  it('không tìm được chỗ xuất phát (startRun trả false): cũng đếm tại chỗ, không đổi gì', () => {
    const s = tripod({ run: false });
    s.ctl.shutter(); s.ctl.shutter();
    expect(s.cam()).toMatchObject({ step: 'stand', view: 'lens', countdown: 5, inFrame: true });
    expect(s.log).not.toContain('lookAtSpot');
  });

  it('hẹn 3 giây: đếm 3 → 2 → 1 rồi chụp đúng một lần, vòng đứng không dính vào ảnh', async () => {
    const s = tripod();
    s.ctl.setOption({ timer: 3 });
    s.ctl.shutter(); s.ctl.shutter();
    expect(s.cam().countdown).toBe(3);
    s.run(1.25);
    expect(s.cam().countdown).toBe(2);
    expect(s.capture).not.toHaveBeenCalled();
    s.run(5);
    await flush();
    expect(s.capture).toHaveBeenCalledTimes(1);
    expect(s.onShot).toHaveBeenCalledTimes(1);
    expect(s.cam().review).not.toBeNull();
    expect(s.cam().view).toBe('lens');
    expect(s.log.indexOf('tripodVisible:false')).toBeLessThan(s.log.indexOf('tripodVisible:true'));
    expect(s.log.filter((l) => l.startsWith('mark:')).at(-1)).toBe('mark:false');
  });

  it('báo đã vào khung hay chưa theo chỗ nhân vật đứng, suốt lúc máy đang đặt', () => {
    const s = tripod();
    expect(s.cam().inFrame).toBeNull();
    s.ctl.shutter();
    s.ctl.frame(0.016, NO_LOOK);
    expect(s.cam().inFrame).toBe(true);                               // vừa đặt máy là đã trong khung
    outOfFrame(s);
    s.ctl.frame(0.016, NO_LOOK);
    expect(s.cam().inFrame).toBe(false);
    intoFrame(s);
    s.ctl.frame(0.016, NO_LOOK);
    expect(s.cam().inFrame).toBe(true);
  });

  it('bấm lại nút chụp khi đang đếm = hủy: nhân vật về chỗ đã canh đúng thế, góc ống kính, máy vẫn đứng đó; bấm nữa thì đếm lại', async () => {
    const s = tripod();
    s.ctl.shutter(); s.ctl.shutter();
    expect(s.cam().step).toBe('run');
    s.ctl.shutter();
    expect(s.cam()).toMatchObject({ countdown: null, placed: true, step: 'stand', view: 'lens', posed: true });
    expect(s.log).toContain('returnToSpot');
    expect(s.log.filter((l) => l.startsWith('mark:')).at(-1)).toBe('mark:false');
    s.run(12); await flush();
    expect(s.capture).not.toHaveBeenCalled();
    s.ctl.shutter();
    expect(s.cam().countdown).toBe(5);
    expect(s.log.filter((l) => l === 'place')).toHaveLength(1);
  });

  it('hủy lượt đếm tại chỗ: giữ nguyên chỗ đứng và góc nhìn, không "về chỗ cũ"', () => {
    const s = tripod();
    s.ctl.shutter();
    outOfFrame(s);
    s.ctl.setView('follow');
    s.ctl.shutter(); s.ctl.shutter();
    expect(s.cam()).toMatchObject({ countdown: null, step: 'stand', view: 'follow' });
    expect(s.log).not.toContain('returnToSpot');
  });

  it('"Đặt lại máy": hủy đếm, gỡ chân máy, quay về bước canh góc', async () => {
    const s = tripod();
    s.ctl.shutter(); s.ctl.shutter();
    s.ctl.replaceTripod();
    expect(s.cam()).toMatchObject({ mode: 'tripod', step: 'frame', placed: false, countdown: null, view: 'lens' });
    expect(s.log).toContain('removeTripod');
    s.run(12); await flush();
    expect(s.capture).not.toHaveBeenCalled();
  });

  it('đóng máy giữa lúc chạy về: nhân vật ở đâu đứng đó (không bị kéo về), chân máy và vòng sáng được dọn', () => {
    const s = tripod();
    s.ctl.shutter(); s.ctl.shutter();
    s.ctl.close();
    expect(s.log).not.toContain('returnToSpot');
    expect(s.log).toContain('removeTripod');
    expect(s.log).toContain('exit');
    expect(s.spot.distance).toBeNull();
  });

  it('đổi sang Cầm tay giữa lúc chạy về: gỡ máy, không kéo nhân vật về, về lại bước null', () => {
    const s = tripod();
    s.ctl.shutter(); s.ctl.shutter();
    s.ctl.setMode('pov');
    expect(s.cam()).toMatchObject({ mode: 'pov', step: null, countdown: null, placed: false });
    expect(s.log).not.toContain('returnToSpot');
  });

  it('xoay người: đang quay lưng thì quay mặt về máy trước, đã nhìn máy rồi thì xoay tiếp 45°', () => {
    const s = tripod();
    s.ctl.rotatePlayer();                                             // chưa đặt máy: không có gì để quay về
    expect(s.log.some((l) => l.startsWith('rotate'))).toBe(false);
    s.ctl.shutter();
    s.facingOff.value = 2.5;
    s.ctl.frame(0.016, NO_LOOK);
    expect(s.cam().facingAway).toBe(true);
    s.ctl.rotatePlayer();
    expect(s.log.filter((l) => l.startsWith('rotate')).at(-1)).toBe('rotate:2.50');
    s.facingOff.value = 0.1;
    s.ctl.frame(0.016, NO_LOOK);
    expect(s.cam().facingAway).toBe(false);
    s.ctl.rotatePlayer();
    expect(s.log.filter((l) => l.startsWith('rotate')).at(-1)).toBe('rotate:0.79');
  });
});

describe('canh mình: đứng lại trong khung là tự vào thế', () => {
  /** Đã đặt máy, nhân vật đang đi (chưa vào thế) ở ngoài khung, mặt quay lệch 2,5 rad; chưa đếm. */
  const placed = (timer: 3 | 5 | 10 = 10) => {
    const s = setup();
    s.ctl.open(); s.ctl.setMode('tripod');
    s.ctl.setOption({ timer, pose: 'peace' });
    s.ctl.shutter();
    s.facingOff.value = 2.5;
    outOfFrame(s);
    s.stick.on = true; for (let i = 0; i < 2; i++) s.ctl.frame(0.1, NO_LOOK); s.stick.on = false;   // bước đi thì thôi dáng
    const base = s.log.length;
    const step = (seconds: number) => { for (let t = 0; t < seconds - 1e-9; t += 0.1) s.ctl.frame(0.1, NO_LOOK); };
    const enterFrame = () => intoFrame(s);
    const leaveFrame = () => outOfFrame(s);
    const rotations = () => s.log.slice(base).filter((l) => l.startsWith('rotate'));
    return { ...s, step, enterFrame, leaveFrame, rotations, motion: () => s.frames.at(-1)!.motion, hold: () => s.frames.at(-1)!.hold };
  };

  it('chưa hẹn giờ: đứng lại trong khung một nhịp là quay mặt về máy và vào đúng dáng đã chọn, chỉ quay một lần', () => {
    const s = placed();
    expect(s.cam().posed).toBe(false);
    s.stick.on = true; s.enterFrame(); s.step(1);
    expect(s.motion()).toBeNull();                                    // còn đang chạy
    expect(s.rotations()).toEqual([]);
    s.stick.on = false; s.step(0.1);
    expect(s.motion()).toBeNull();                                    // mới dừng, chưa đủ một nhịp
    s.step(0.4);
    expect(s.motion()).toBe('pose_peace');
    expect(s.cam()).toMatchObject({ posed: true, step: 'stand', countdown: null });
    expect(s.rotations()).toEqual(['rotate:2.50']);
    s.step(1);
    expect(s.rotations()).toHaveLength(1);                            // sau đó tự do "Xoay người", không bị kéo lại
    expect(s.hold()).toBe(false);
  });

  it('đứng ngoài khung thì không tự vào thế; đã vào thế mà đi tiếp thì thôi dáng, dừng lại lại vào', () => {
    const s = placed();
    s.step(1);
    expect(s.motion()).toBeNull();
    s.enterFrame(); s.step(0.5);
    expect(s.motion()).toBe('pose_peace');
    s.stick.on = true; s.step(0.2);
    expect(s.motion()).toBeNull();
    expect(s.cam().posed).toBe(false);
    s.stick.on = false; s.step(0.5);
    expect(s.motion()).toBe('pose_peace');
    expect(s.rotations()).toHaveLength(2);
  });

  it('đếm tại chỗ, sắp hết giờ mà vẫn đang chạy trong khung: vào thế ngay và giữ nguyên tới lúc chụp', async () => {
    const s = placed(3);
    s.ctl.shutter();                                                  // ngoài khung → đếm tại chỗ
    expect(s.cam().step).toBe('stand');
    s.stick.on = true; s.step(1.5);
    s.enterFrame(); s.step(0.3);
    expect(s.cam().posed).toBe(false);                                // còn hơn 0,8 giây: cứ chạy
    s.step(0.6);
    expect(s.cam().posed).toBe(true);
    expect(s.motion()).toBe('pose_peace');
    expect(s.hold()).toBe(true);                                      // nút tròn còn giữ cũng không kéo ra khỏi thế
    s.step(1);
    await flush();
    expect(s.capture).toHaveBeenCalledTimes(1);
    expect(s.hold()).toBe(false);
  });

  it('đếm tại chỗ, sắp hết giờ, đứng yên ở ngoài khung: vẫn quay về máy vào dáng nhưng không khóa chân', () => {
    const s = placed(3);
    s.ctl.shutter();
    s.step(2.5);
    expect(s.cam().posed).toBe(true);
    expect(s.hold()).toBe(false);
    s.stick.on = true; s.step(0.1);
    expect(s.cam().posed).toBe(false);                                // còn kịp chạy vào
  });

  it('nút "Vào thế": dùng được bất cứ lúc nào đã đặt máy; đang giữ nút tròn thì đứng yên tới khi thả', () => {
    const s = placed();
    s.stick.on = true; s.step(0.2);
    s.ctl.strikePose();
    expect(s.rotations()).toEqual(['rotate:2.50']);
    expect(s.motion()).toBe('pose_peace');
    expect(s.hold()).toBe(true);
    s.step(0.5);
    expect(s.cam().posed).toBe(true);                                 // vẫn đang giữ: chưa nhả thế
    s.stick.on = false; s.step(0.1);
    expect(s.hold()).toBe(false);
    s.stick.on = true; s.step(0.1);                                   // bấm đi lại: đi bình thường
    expect(s.cam().posed).toBe(false);
  });

  it('"Vào thế" không làm gì khi chưa đặt máy hoặc đang xem lại ảnh', async () => {
    const s = setup();
    s.ctl.open(); s.ctl.strikePose(); s.ctl.setMode('tripod'); s.ctl.strikePose();
    expect(s.log.some((l) => l.startsWith('rotate'))).toBe(false);
    s.ctl.setMode('pov'); s.ctl.shutter(); await flush();
    s.ctl.strikePose();
    expect(s.log.some((l) => l.startsWith('rotate'))).toBe(false);
  });

  it('chụp tại chỗ xong "Chụp lại": máy đứng nguyên, trở về đúng góc nhìn lúc nãy, nhân vật không bị dời', async () => {
    const s = placed(3);
    s.ctl.shutter();
    s.ctl.setView('follow');
    s.enterFrame(); s.step(3.2);
    await flush();
    expect(s.cam().view).toBe('lens');
    s.ctl.retake();
    expect(s.cam()).toMatchObject({ view: 'follow', step: 'stand', placed: true, posed: true, review: null });
    expect(s.log).not.toContain('returnToSpot');
    expect(s.log.filter((l) => l === 'place')).toHaveLength(1);
  });

  it('từ màn xem lại bấm "Đặt lại chân máy": bỏ ảnh tạm, về bước canh góc', async () => {
    const s = placed(3);
    s.ctl.shutter();
    s.step(3.2); await flush();
    s.ctl.replaceTripod();
    expect(s.cam()).toMatchObject({ review: null, step: 'frame', placed: false, posed: false, view: 'lens' });
    expect(s.revoked).toHaveLength(1);
  });
});

describe('chạy về chỗ đã canh: tới gần là dính', () => {
  /** Đã đặt máy, bấm Chụp trong khung → đang ở bước chạy về, cách chỗ đã canh 4 m. */
  const running = (timer: 3 | 5 | 10 = 10) => {
    const s = setup();
    s.ctl.open(); s.ctl.setMode('tripod');
    s.ctl.setOption({ timer, pose: 'peace' });
    s.ctl.shutter(); s.ctl.shutter();
    const step = (seconds: number) => { for (let t = 0; t < seconds - 1e-9; t += 0.1) s.ctl.frame(0.1, NO_LOOK); };
    const snaps = () => s.log.filter((l) => l === 'returnToSpot').length;
    return { ...s, step, snaps, motion: () => s.frames.at(-1)!.motion, hold: () => s.frames.at(-1)!.hold };
  };

  it('chạy ra xa chỗ cũ (>1,2 m) thì không dính, dù đứng yên', () => {
    const s = running();
    expect(s.cam()).toMatchObject({ step: 'run', posed: false });
    s.spot.distance = 2; s.step(1);
    expect(s.snaps()).toBe(0);
    expect(s.cam().posed).toBe(false);
  });

  it('cách ≤ 0,35 m: dính ngay dù còn đang bấm đi, giữ yên tới khi thả; bấm đi tiếp thì đi được và thôi dáng; quay lại gần thì dính lại', () => {
    const s = running();
    s.stick.on = true;
    s.spot.distance = 0.3; s.step(0.1);
    expect(s.snaps()).toBe(1);
    expect(s.cam()).toMatchObject({ posed: true, step: 'run' });
    expect(s.motion()).toBe('pose_peace');
    expect(s.hold()).toBe(true);
    s.step(0.5);
    expect(s.hold()).toBe(true);                                      // còn giữ nút: đứng yên
    s.stick.on = false; s.step(0.1);
    expect(s.hold()).toBe(false);
    s.stick.on = true; s.spot.distance = 0.5; s.step(0.2);            // bấm đi tiếp
    expect(s.cam().posed).toBe(false);
    expect(s.motion()).toBeNull();
    s.spot.distance = 0.2; s.step(0.1);
    expect(s.snaps()).toBe(2);
    expect(s.cam().posed).toBe(true);
  });

  it('cách ≤ 0,6 m: chỉ dính sau khi đã dừng đủ nhịp; còn đang chạy thì chưa', () => {
    const s = running();
    s.spot.distance = 0.5;
    s.stick.on = true; s.step(1);
    expect(s.snaps()).toBe(0);
    s.stick.on = false; s.step(0.1);
    expect(s.snaps()).toBe(0);
    s.step(0.3);
    expect(s.snaps()).toBe(1);
    expect(s.cam().posed).toBe(true);
  });

  it('còn ≤ 0,8 giây: cách ≤ 1,2 m cũng dính; xa hơn thì chụp như đang có', async () => {
    const s = running(3);
    s.spot.distance = 1.1; s.stick.on = true;
    s.step(2);
    expect(s.snaps()).toBe(0);
    s.step(0.4);
    expect(s.snaps()).toBe(1);
    expect(s.hold()).toBe(true);                                      // đã dính, sắp chụp: giữ nguyên
    s.step(1);
    await flush();
    expect(s.capture).toHaveBeenCalledTimes(1);

    const far = running(3);
    far.spot.distance = 1.6; far.stick.on = true;
    far.step(3.4);
    await flush();
    expect(far.snaps()).toBe(0);
    expect(far.capture).toHaveBeenCalledTimes(1);                     // không kịp về: vẫn chụp
  });

  it('dừng ở chỗ khác trong khung thì vào thế tại đó như logic cũ (không kéo về chỗ đã canh)', () => {
    const s = running();
    s.spot.distance = 3; s.facingOff.value = 1.2;
    intoFrame(s);
    s.step(0.5);
    expect(s.snaps()).toBe(0);
    expect(s.cam().posed).toBe(true);
    expect(s.log.filter((l) => l.startsWith('rotate')).at(-1)).toBe('rotate:1.20');
  });

  it('chụp xong "Chụp lại": nhân vật về đúng chỗ đã canh, vào thế, bước "stand", góc ống kính', async () => {
    const s = running(3);
    s.spot.distance = 2; s.step(3.2);                                  // không kịp về
    await flush();
    expect(s.cam().review).not.toBeNull();
    const before = s.snaps();
    s.ctl.retake();
    expect(s.snaps()).toBe(before + 1);
    expect(s.cam()).toMatchObject({ step: 'stand', view: 'lens', posed: true, review: null, placed: true });
    expect(s.log.filter((l) => l === 'place')).toHaveLength(1);
    expect(s.log.filter((l) => l === 'startRun')).toHaveLength(1);
  });

  it('"Chụp lại" bằng nút quay lại (Esc) cũng trả về chỗ đã canh', async () => {
    const s = running(3);
    s.step(3.2); await flush();
    s.ctl.back();
    expect(s.cam()).toMatchObject({ step: 'stand', view: 'lens', review: null });
    expect(s.log).toContain('returnToSpot');
  });

  it('chụp xong "Đặt lại chân máy": về bước canh góc, chỗ nhớ bị bỏ', async () => {
    const s = running(3);
    s.step(3.2); await flush();
    s.ctl.replaceTripod();
    expect(s.cam()).toMatchObject({ step: 'frame', placed: false });
    expect(s.spot.distance).toBeNull();
  });
});

describe('ô ống kính khi đang canh mình hoặc chạy về', () => {
  it('chỉ có khi đã đặt máy và đang "Nhìn quanh": đúng góc ảnh, đúng tỉ lệ, vẽ như lúc chụp', () => {
    const s = setup();
    s.ctl.open(); s.ctl.setMode('tripod');
    expect(s.ctl.pipShot()).toBeNull();                               // đang canh góc: cả màn đã là ống kính
    s.ctl.setOption({ ratio: '1:1' });
    s.ctl.zoom(1);
    s.ctl.shutter();
    expect(s.ctl.pipShot()).toBeNull();                               // canh mình qua ống kính: không cần ô nhỏ
    s.ctl.setView('follow');
    const shot = s.ctl.pipShot()!;
    expect(shot.scene).toBeDefined();
    expect(shot.camera.aspect).toBeCloseTo(1);
    expect(shot.camera.fov).toBeCloseTo(PHOTO_MODE_CONFIG.fov - PHOTO_MODE_CONFIG.zoom_step_deg);
    let drawn = 0;
    shot.around(() => drawn++);
    expect(drawn).toBe(1);
    expect(s.log).toContain('asPhotographed');
    expect(s.ctl.pipShot()!.camera).toBe(shot.camera);                // gọi liên tục không tạo máy ảnh mới
    s.ctl.setView('lens');
    expect(s.ctl.pipShot()).toBeNull();
  });

  it('lúc chạy về (góc Nhìn quanh) có ô ống kính ngay', () => {
    const s = setup();
    s.ctl.open(); s.ctl.setMode('tripod'); s.ctl.shutter(); s.ctl.shutter();
    expect(s.cam().step).toBe('run');
    expect(s.ctl.pipShot()).not.toBeNull();
  });

  it('kéo đổi góc qua ống kính rồi về "Nhìn quanh": ô nhỏ theo góc mới, không giữ góc cũ', () => {
    const s = setup();
    s.ctl.open(); s.ctl.setMode('tripod'); s.ctl.shutter(); s.ctl.setView('follow');
    const old = s.ctl.pipShot()!.camera;
    s.ctl.setView('lens');
    s.ctl.frame(0.016, { dx: 120, dy: 0, zoom: 0 });
    s.ctl.setView('follow');
    expect(s.ctl.pipShot()!.camera).not.toBe(old);
  });

  it('trong khung hay ngoài khung được báo suốt lúc máy đang đặt, kể cả khi đã hủy hẹn giờ', () => {
    const s = setup();
    s.ctl.open(); s.ctl.setMode('tripod'); s.ctl.shutter();
    outOfFrame(s);
    s.ctl.shutter(); s.ctl.shutter();
    s.ctl.frame(0.016, NO_LOOK);
    expect(s.cam()).toMatchObject({ countdown: null, inFrame: false });
  });
});

describe('bảng Hướng dẫn máy ảnh', () => {
  it('mở thì hủy hẹn giờ, không chụp, không ngắm; Esc đóng bảng trước, máy vẫn mở', async () => {
    const s = setup();
    s.ctl.open(); s.ctl.setMode('tripod'); s.ctl.shutter(); s.ctl.setView('follow'); s.ctl.shutter();
    s.ctl.setHelp(true);
    expect(s.cam()).toMatchObject({ help: true, countdown: null });
    expect(s.ctl.pipShot()).toBeNull();
    const yaw = s.frames.at(-1)!.yaw;
    s.ctl.shutter();
    s.run(12); await flush();
    s.ctl.frame(0.016, { dx: 200, dy: 0, zoom: 0 });
    expect(s.capture).not.toHaveBeenCalled();
    expect(s.frames.at(-1)!.yaw).toBe(yaw);
    s.ctl.back();
    expect(s.ctl.active()).toBe(true);
    expect(s.cam().help).toBe(false);
  });

  it('mở khi đang chạy về: nhân vật về chỗ đã canh, bước "stand", góc ống kính, không đếm', () => {
    const s = setup();
    s.ctl.open(); s.ctl.setMode('tripod'); s.ctl.shutter(); s.ctl.shutter();
    expect(s.cam().step).toBe('run');
    s.ctl.setHelp(true);
    expect(s.cam()).toMatchObject({ step: 'stand', view: 'lens', countdown: null, posed: true, help: true });
    expect(s.log).toContain('returnToSpot');
  });
});

describe('biểu cảm và bạn đứng gần', () => {
  it('mặt tự chọn đi vào cảnh; đổi dáng không đụng tới; đóng máy rồi mở lại thì về "theo dáng"', () => {
    const s = setup();
    s.ctl.open(); s.ctl.setMode('tripod'); s.ctl.shutter(); s.ctl.shutter();
    s.ctl.strikePose();
    s.ctl.setOption({ face: 'wink' });
    s.ctl.setOption({ pose: 'think' });
    expect(s.frames.at(-1)).toMatchObject({ face: 'wink', motion: 'think' });
    expect(s.cam().face).toBe('wink');
    s.ctl.setOption({ face: 'auto' });
    expect(s.frames.at(-1)!.face).toBeNull();
    s.ctl.setOption({ face: 'pout', friendPose: 'wave', friendFace: 'laugh' });
    s.ctl.close(); s.ctl.open();
    expect(s.cam()).toMatchObject({ face: 'auto', friendPose: 'auto', friendFace: 'auto' });
  });

  it('bạn đứng gần: mặc định hưởng ứng cả khi cầm tay; chọn dáng và mặt riêng cho bạn', () => {
    const s = setup();
    s.friends.value = 2;
    s.ctl.open();
    expect(s.frames.at(-1)!.friends).toMatchObject({ pose: 'auto', face: 'auto', selected: null });
    s.ctl.frame(0.016, NO_LOOK);
    expect(s.cam().friends).toBe(2);
    s.ctl.setOption({ friendPose: 'cool', friendFace: 'shy' });
    expect(s.frames.at(-1)!.friends).toMatchObject({ pose: 'cool', face: 'shy' });
    expect(s.cam()).toMatchObject({ friendPose: 'cool', friendFace: 'shy' });
  });
});

describe('chọn từng bạn để chỉnh dáng và mặt', () => {
  const crowded = () => {
    const s = setup();
    s.friends.value = 3;
    s.crowd.ids = ['lan', 'duc', 'mai'];
    s.ctl.open();
    s.ctl.frame(0.016, NO_LOOK);
    return s;
  };

  it('chạm trúng một bạn thì chọn bạn đó; chỉ bạn đó đổi dáng, hai bạn kia giữ mặc định', () => {
    const s = crowded();
    s.crowd.hit = 'duc';
    s.ctl.pickFriendAt(0.1, 0);
    expect(s.cam().selectedFriend).toBe('duc');
    s.ctl.setOption({ friendPose: 'wave', friendFace: 'wink' });
    const f = s.frames.at(-1)!.friends;
    expect(f).toMatchObject({ pose: 'auto', face: 'auto', selected: 'duc', by: { duc: { pose: 'wave', face: 'wink' } } });
    expect(f.by).not.toHaveProperty('lan');
    expect(f.by).not.toHaveProperty('mai');
    // bảng dáng hiện đúng giá trị của bạn đang chọn; danh sách cho thấy từng bạn
    expect(s.cam()).toMatchObject({ friendPose: 'wave', friendFace: 'wink' });
    expect(s.cam().friendList.map((x) => [x.id, x.pose])).toEqual([['lan', 'auto'], ['duc', 'wave'], ['mai', 'auto']]);
  });

  it('đổi dáng hai bạn liên tiếp: bạn trước giữ nguyên dáng của mình', () => {
    const s = crowded();
    s.ctl.selectFriend('lan'); s.ctl.setOption({ friendPose: 'peace' });
    s.ctl.selectFriend('mai'); s.ctl.setOption({ friendPose: 'sit' });
    expect(s.frames.at(-1)!.friends.by).toEqual({ lan: { pose: 'peace' }, mai: { pose: 'sit' } });
    expect(s.cam().friendPose).toBe('sit');
    s.ctl.selectFriend('lan');
    expect(s.cam().friendPose).toBe('peace');
  });

  it('chạm lại bạn đang chọn hoặc chạm khoảng trống thì bỏ chọn; chạm vào người không đứng gần thì bỏ qua', () => {
    const s = crowded();
    s.crowd.hit = 'lan'; s.ctl.pickFriendAt(0, 0);
    s.ctl.pickFriendAt(0, 0);
    expect(s.cam().selectedFriend).toBeNull();
    s.ctl.selectFriend('lan'); s.crowd.hit = null; s.ctl.pickFriendAt(0.5, 0.5);
    expect(s.cam().selectedFriend).toBeNull();
    s.ctl.selectFriend('khong-co');
    expect(s.cam().selectedFriend).toBeNull();
  });

  it('không chọn ai thì đổi dáng là đổi cả nhóm và xóa phần riêng (chọn lại "Hưởng ứng" = tự động)', () => {
    const s = crowded();
    s.ctl.selectFriend('duc'); s.ctl.setOption({ friendPose: 'cool' });
    s.ctl.selectFriend(null);
    s.ctl.setOption({ friendPose: 'auto' });
    expect(s.frames.at(-1)!.friends).toMatchObject({ pose: 'auto', by: {}, selected: null });
  });

  it('bạn rời khỏi tầm thì bỏ chọn; đóng máy xóa phần riêng', () => {
    const s = crowded();
    s.ctl.selectFriend('mai'); s.ctl.setOption({ friendPose: 'think' });
    s.crowd.ids = ['lan', 'duc'];
    s.ctl.frame(0.016, NO_LOOK);
    expect(s.cam().selectedFriend).toBeNull();
    s.ctl.close(); s.ctl.open();
    expect(s.frames.at(-1)!.friends).toMatchObject({ by: {}, selected: null });
  });

  it('đang xem lại ảnh thì chạm cảnh không chọn bạn', async () => {
    const s = crowded();
    s.crowd.hit = 'lan';
    s.ctl.shutter();
    await flush();
    s.ctl.pickFriendAt(0, 0);
    expect(s.cam().selectedFriend).toBeNull();
  });
});

describe('góc "Nhìn quanh" của chân máy', () => {
  it('kéo/lăn lúc nhìn quanh là xoay camera nhìn, KHÔNG được xê dịch ống kính trên chân máy', () => {
    const s = setup();
    s.ctl.open(); s.ctl.setMode('tripod'); s.ctl.shutter(); s.ctl.shutter();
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

  it('lỗi chụp sau khi đã chạy về: báo lỗi và trở lại bước canh mình ở đúng chỗ cũ, không kẹt ở bước chạy', async () => {
    const s = setup();
    s.ctl.open(); s.ctl.setMode('tripod'); s.ctl.shutter(); s.ctl.setOption({ timer: 3 }); s.ctl.shutter();
    expect(s.cam()).toMatchObject({ step: 'run' });
    s.capture.mockRejectedValueOnce(new Error('gl'));
    for (let i = 0; i < 40; i++) s.ctl.frame(0.1, NO_LOOK);
    await flush();
    expect(s.cam()).toMatchObject({ step: 'stand', view: 'lens', countdown: null, message: PHOTO_TEXT.capture_error, inFrame: true, posed: true });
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

it('Trang 4: ba tấm đầu miễn phí, tấm thứ tư mất 50 xu khi chụp và vẫn giữ được tấm đạt trước đó', async () => {
  const { ctl, cam, run } = setup();
  let coins = 50;
  let valid = true;
  const keep = vi.fn(async () => undefined);
  ctl.open({ yaw: 0, pitch: 0, friends: { pose: 'stand', face: 'happy' },
    inFrame: () => valid, coins: () => coins, pay: () => { coins -= 50; },
    attempt: () => {}, countdown: () => null, keep });
  ctl.shutter();
  for (let i = 0; i < 4; i++) {
    expect(coins).toBe(50);
    ctl.shutter();
    run(11);
    await flush();
    expect(cam().review?.canKeep).toBe(true);
    if (i === 2) expect(cam().retryLabel).toContain('50 xu');
    if (i < 3) ctl.retake();
    valid = false;
  }
  expect(coins).toBe(0);
  await ctl.save();
  expect(keep).toHaveBeenCalledOnce();
});
