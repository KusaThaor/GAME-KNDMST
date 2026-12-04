/**
 * Máy ảnh trong cảnh Ngày thật (bản đồ map_thcs): bạn đứng gần tạo dáng rồi được trả lại nguyên trạng; đặt chân máy.
 */
import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';

// Mock tối thiểu cho Node.js khi buildDayScene dựng sky/dressing/backdrop/bong bóng có dùng canvas 2D (như trang1Staging.test.ts).
if (typeof document === 'undefined') {
  const ctx = {
    canvas: null as unknown,
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '', textAlign: 'left', textBaseline: 'top',
    fillRect: () => {}, strokeRect: () => {}, clearRect: () => {}, fillText: () => {},
    beginPath: () => {}, moveTo: () => {}, lineTo: () => {}, stroke: () => {}, fill: () => {}, closePath: () => {},
    arc: () => {}, ellipse: () => {}, save: () => {}, restore: () => {}, translate: () => {}, rotate: () => {}, scale: () => {},
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
  };
  const makeCanvas = (w = 256, h = 256) => {
    const c = { width: w, height: h, getContext: () => ctx };
    ctx.canvas = c;
    return c;
  };
  (globalThis as unknown as { document: unknown }).document = {
    createElement: (tag: string) => (tag === 'canvas' ? makeCanvas(512, 512) : {}),
  };
}

import { indexContent } from '../../src/content/indexContent';
import { CONTENT, contentConfig } from '../../src/content/pack';
import type { MemoryDay } from '../../src/content/types';
import { PHOTO_MODE_CONFIG as CFG } from '../../src/config/photoMode';
import { buildDayScene, type DayScene, type PhotoRig } from '../../src/game/scenes/dayScene';
import { createDayPhotoStage, createHubPhotoStage } from '../../src/game/runtime/photoStages';
import type { HubScene } from '../../src/game/scenes/hubScene';
import { bodyInFrame, type Vec3 } from '../../src/systems/photoRig';
import { readAsset } from '../../scripts/world-cli';

const idx = indexContent(CONTENT, contentConfig('test'));
const day = idx.days.get('d.g06.01') as MemoryDay;

let ds: DayScene | null = null;
const build = async () => (ds = await buildDayScene(day, idx, 'male', { fetchAsset: readAsset }));
afterEach(() => { ds?.dispose(); ds = null; });

const duc = (s: DayScene) => s.actorPose('NPC_A')!;
/** Đứng cách Đức 2 m. */
const standByDuc = (s: DayScene) => s.teleport(duc(s).x, duc(s).z + 2);
const rig = (s: DayScene, friends: PhotoRig['friends'] = { pose: 'wave', face: 'auto' }): PhotoRig => {
  const p = s.playerPosition;
  return { view: 'lens', pose: { position: [p.x, p.y + 1.2, p.z], look_at: [p.x, p.y + 1.2, p.z - 1], fov: 50 }, moveYaw: 0, hidePlayer: true, motion: null, face: null, friends, anchor: null, hold: false };
};
/** Đang vẫy tay = có một cánh tay giơ quá vai (xoay hơn 2 rad). Chạy vài khung để dáng chuyển xong. */
const waving = (s: DayScene) => {
  for (let i = 0; i < 30; i++) s.update(1 / 30, i / 30, { move: null, look: null });
  const at = duc(s);
  const root = s.scene.children.find((o) => o.name === 'avatar' && Math.hypot(o.position.x - at.x, o.position.z - at.z) < 0.01)!;
  let up = false;
  root.traverse((o) => { if (Math.abs(o.rotation.z) > 2 && o.type === 'Group') up = true; });
  return up;
};
const toLens = (s: DayScene) => Math.atan2(s.playerPosition.x - duc(s).x, s.playerPosition.z - duc(s).z);
const angle = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

describe('bạn đứng gần tạo dáng khi mở máy ảnh', () => {
  it('quay về máy và vẫy tay; đóng máy thì đứng lại đúng hướng, đúng dáng cũ', async () => {
    const s = await build();
    standByDuc(s);
    const facing = duc(s).facing;
    s.setPhotoRig(rig(s));
    expect(s.photoFriendCount()).toBeGreaterThanOrEqual(1);
    expect(angle(duc(s).facing, toLens(s))).toBeLessThan(0.05);
    expect(waving(s)).toBe(true);

    s.setPhotoRig(null);
    expect(s.photoFriendCount()).toBe(0);
    expect(angle(duc(s).facing, facing)).toBeLessThan(1e-6);
    expect(waving(s)).toBe(false);
  }, 30_000);

  it('đứng xa thì không ai tạo dáng; "để nguyên" thì không ai bị quay đi đâu', async () => {
    const s = await build();
    const facing = duc(s).facing;
    s.teleport(duc(s).x, duc(s).z + CFG.friends.radius + 6);
    s.setPhotoRig(rig(s));
    expect(angle(duc(s).facing, facing)).toBeLessThan(1e-6);
    s.setPhotoRig(null);
    standByDuc(s);
    s.setPhotoRig(rig(s, { pose: 'keep', face: 'auto' }));
    expect(angle(duc(s).facing, facing)).toBeLessThan(1e-6);
    expect(waving(s)).toBe(false);
  }, 30_000);

  it.each([
    ['đổi dáng', (s: DayScene) => s.setActorMotion('NPC_A', 'pose_wave')],
    ['đưa đi chỗ khác', (s: DayScene) => { s.setActorMotion('NPC_A', 'pose_wave'); s.faceActor('NPC_A', 'player'); }],
  ])('cốt truyện %s đúng lúc đang tạo dáng: lệnh của cốt truyện thắng, đóng máy không ghi đè lại', async (_name, direct) => {
    const s = await build();
    standByDuc(s);
    s.setPhotoRig(rig(s, { pose: 'think', face: 'auto' }));
    direct(s);
    const facing = duc(s).facing;
    s.setPhotoRig(null);
    expect(duc(s).facing).toBeCloseTo(facing, 6);
    expect(waving(s)).toBe(true);
  }, 30_000);
});

const ringsAt = (s: DayScene, at: Vec3) => s.scene.children.filter((o) => (o as unknown as { geometry?: { type: string } }).geometry?.type === 'RingGeometry' && o.visible && Math.hypot(o.position.x - at[0], o.position.z - at[2]) < 0.01).length;
const PITCH = 0.08;

describe('đặt chân máy trong cảnh', () => {
  it('đặt máy: nhân vật vào trong khung, cách ống kính đúng bước đã định, quay mặt về máy; ống kính vẫn là mắt cũ', async () => {
    const s = await build();
    const stage = createDayPhotoStage(s, 'd.g06.01');
    const { yaw } = stage.enter();
    const from = s.playerPosition.clone();
    const placed = stage.placeTripod(yaw, PITCH)!;
    expect(placed).not.toBeNull();
    expect(placed.lens[0]).toBeCloseTo(from.x, 6);
    expect(placed.lens[2]).toBeCloseTo(from.z, 6);
    const p = s.playerPosition;
    const away = Math.hypot(p.x - from.x, p.z - from.z);
    expect(away).toBeGreaterThanOrEqual(Math.min(...CFG.tripod.step_out) - 1e-6);
    expect(away).toBeLessThanOrEqual(Math.max(...CFG.tripod.step_out) + 1e-6);
    expect(bodyInFrame(placed.lens, yaw, PITCH, CFG.fov, 4 / 3, [p.x, p.y, p.z], s.playerHeight)).toBe(true);
    expect(Math.abs(stage.facingOff())).toBeLessThan(0.02);        // đã quay mặt về ống kính
    s.setPhotoRig(null);
  }, 30_000);

  it('thử mọi hướng ngắm trong lớp: có chỗ thì luôn trong khung và nhìn về máy', async () => {
    const s = await build();
    const stage = createDayPhotoStage(s, 'd.g06.01');
    const { yaw: base } = stage.enter();
    let placedAny = 0;
    for (let k = 0; k < 8; k++) {
      const yaw = base + (k * Math.PI) / 4;
      const placed = stage.placeTripod(yaw, PITCH);
      if (!placed) continue;
      placedAny++;
      const p = s.playerPosition;
      expect(bodyInFrame(placed.lens, yaw, PITCH, CFG.fov, 4 / 3, [p.x, p.y, p.z], s.playerHeight), `hướng ${k}`).toBe(true);
      expect(Math.abs(stage.facingOff())).toBeLessThan(0.02);
      stage.removeTripod();
      s.teleport(placed.lens[0], placed.lens[2]);
    }
    expect(placedAny).toBeGreaterThanOrEqual(1);
  }, 30_000);

  it('startRun: vòng sáng nằm đúng chỗ đã canh, nhân vật ra cạnh máy; returnToSpot trả đúng vị trí và hướng mặt (kể cả đã xoay người)', async () => {
    const s = await build();
    const stage = createDayPhotoStage(s, 'd.g06.01');
    const { yaw } = stage.enter();
    const lens = stage.placeTripod(yaw, PITCH)!.lens;
    stage.rotatePlayer(0.7);                                        // người chơi đã bấm xoay người
    const at = s.playerPosition.clone(), facing = s.navState().facing;
    expect(stage.spotDistance()).toBeNull();
    expect(stage.startRun()).toBe(true);
    const mark: Vec3 = [at.x, at.y, at.z];
    stage.setFrameMark(true);
    expect(ringsAt(s, [mark[0], mark[1], mark[2]])).toBe(1);        // vòng sáng đúng chỗ đứng
    const now = s.playerPosition;
    const dist = Math.hypot(now.x - at.x, now.z - at.z);
    expect(dist).toBeGreaterThanOrEqual(CFG.tripod.run.fallback_from_stand);
    expect(stage.spotDistance()).toBeCloseTo(dist, 6);
    expect(Math.hypot(now.x - lens[0], now.z - lens[2])).toBeLessThan(2.5);            // đang ở cạnh máy
    stage.returnToSpot();
    expect(s.playerPosition.x).toBeCloseTo(at.x, 6);
    expect(s.playerPosition.z).toBeCloseTo(at.z, 6);
    expect(s.playerPosition.y).toBeCloseTo(at.y, 6);
    expect(angle(s.navState().facing, facing)).toBeLessThan(1e-6);
    expect(stage.spotDistance()).toBeCloseTo(0, 6);
    stage.removeTripod();                                            // dọn: vòng sáng tắt, chỗ nhớ bỏ
    expect(ringsAt(s, mark)).toBe(0);
    expect(stage.spotDistance()).toBeNull();
  }, 30_000);

  it('bấm Chụp xong chỉ cần giữ phím tới là chạy trúng vòng sáng: camera nhìn về chỗ đã canh, không lướt qua bên cạnh', async () => {
    const s = await build();
    const stage = createDayPhotoStage(s, 'd.g06.01');
    const { yaw } = stage.enter();
    const lens = stage.placeTripod(yaw, PITCH)!.lens;
    expect(stage.startRun()).toBe(true);
    stage.update({ mode: 'tripod', view: 'follow', yaw, pitch: PITCH, tripod: lens, liveFov: 50, motion: null, face: null, friends: { pose: 'keep', face: 'auto' }, hold: false });
    stage.lookAtSpot();
    let closest = Infinity;
    for (let i = 0; i < 60; i++) {
      s.update(1 / 30, i / 30, { move: { forward: 1, strafe: 0, run: true }, look: null });
      closest = Math.min(closest, stage.spotDistance()!);
    }
    expect(closest).toBeLessThanOrEqual(CFG.tripod.snap.near);
  }, 30_000);

  it('startRun khi chưa đặt máy: false, không dời ai', async () => {
    const s = await build();
    const stage = createDayPhotoStage(s, 'd.g06.01');
    stage.enter();
    const from = s.playerPosition.clone();
    expect(stage.startRun()).toBe(false);
    expect(s.playerPosition.distanceTo(from)).toBe(0);
  }, 30_000);

  it('phòng 2026 (không có chân máy): placeTripod null, startRun false, không có chỗ nhớ, returnToSpot không làm gì', () => {
    const stage = createHubPhotoStage({ scene: {}, camera: { fov: 50 } } as unknown as HubScene, () => undefined);
    expect(stage.tripodAvailable).toBe(false);
    expect(stage.placeTripod(0, 0)).toBeNull();
    expect(stage.startRun()).toBe(false);
    expect(stage.spotDistance()).toBeNull();
    expect(() => stage.returnToSpot()).not.toThrow();
  });

  it('vòng sáng chỗ đứng chỉ hiện khi đang chạy về (được bật), và ẩn đúng lúc bấm máy', async () => {
    const s = await build();
    const p = s.playerPosition;
    const mark: Vec3 = [p.x + 1, p.y, p.z];
    s.setPhotoMark(mark);
    expect(ringsAt(s, mark)).toBe(0);
    s.setPhotoMarkVisible(true);
    expect(ringsAt(s, mark)).toBe(1);
    s.setTripodVisible(false);
    expect(ringsAt(s, mark)).toBe(0);
    s.setTripodVisible(true);
    expect(ringsAt(s, mark)).toBe(1);
    s.setPhotoMark(null);
    expect(ringsAt(s, mark)).toBe(0);
  }, 30_000);
});

describe('giữ yên và ô ống kính', () => {
  const FORWARD = { forward: 1, strafe: 0, run: false };
  const step = (s: DayScene, move: typeof FORWARD | null) => { for (let i = 0; i < 10; i++) s.update(1 / 30, i / 30, { move, look: null }); };

  it('đang giữ thế thì bấm đi cũng đứng yên, nhưng game vẫn biết người chơi đang bấm', async () => {
    const s = await build();
    const yaw = s.photoStart().yaw;
    s.setPhotoRig({ ...rig(s), view: 'follow', hold: true });
    const from = s.playerPosition.clone();
    step(s, FORWARD);
    expect(s.playerPosition.distanceTo(from)).toBeLessThan(1e-6);
    expect(s.photoPushing()).toBe(true);
    step(s, null);
    expect(s.photoPushing()).toBe(false);
    s.setPhotoRig({ ...rig(s), view: 'lens', moveYaw: yaw, hold: false });
    step(s, FORWARD);
    expect(s.playerPosition.distanceTo(from)).toBeGreaterThan(0.3);
  }, 30_000);

  it('vẽ qua ống kính: không chân máy, không vòng đứng, thấy người chơi; vẽ xong trả lại y nguyên', async () => {
    const s = await build();
    const stage = createDayPhotoStage(s, 'd.g06.01');
    const { yaw } = stage.enter();
    const before = new Set(s.scene.children);
    const eye = stage.placeTripod(yaw, PITCH)!.lens;                  // nhân vật đã bước ra đứng trước ống kính
    const tripod = s.scene.children.find((o) => !before.has(o) && o.type === 'Group')!;
    const p = s.playerPosition;
    const mark: Vec3 = [p.x, p.y, p.z];
    s.setPhotoMark(mark);
    s.setPhotoMarkVisible(true);
    s.setPhotoRig({ ...rig(s), view: 'follow', hidePlayer: false, hold: false });
    const player = s.scene.children.find((o) => o.position === s.playerPosition)!;
    const ring = s.scene.children.find((o) => (o as unknown as { geometry?: { type: string } }).geometry?.type === 'RingGeometry' && Math.hypot(o.position.x - mark[0], o.position.z - mark[2]) < 0.01)!;
    player.visible = false;                                           // camera bám theo đang lọt sát đầu nên tạm ẩn
    const lens = new THREE.PerspectiveCamera(50);
    lens.position.set(...eye);
    let seen: boolean[] = [];
    s.asPhotographed(lens, () => { seen = [tripod.visible, ring.visible, player.visible]; });
    expect(seen).toEqual([false, false, true]);
    expect([tripod.visible, ring.visible, player.visible]).toEqual([true, true, false]);
  }, 30_000);
});
