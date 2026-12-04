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
import { pointInFrame } from '../../src/systems/photoRig';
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

describe('đặt chân máy trong cảnh', () => {
  it('người chơi bước sang cạnh máy, chỗ nên đứng nằm trước ống kính và trong khung', async () => {
    const s = await build();
    const yaw = s.photoStart().yaw;
    const from = s.playerPosition.clone();
    const mark = s.photoStepAside(yaw)!;
    expect(mark).not.toBeNull();
    const moved = Math.hypot(s.playerPosition.x - from.x, s.playerPosition.z - from.z);
    expect(moved).toBeGreaterThanOrEqual(CFG.tripod.min_radius);
    expect(moved).toBeLessThan(2);
    const eye: [number, number, number] = [from.x, from.y + s.playerHeight * 0.9, from.z];
    const chest = s.playerHeight * 0.5;
    expect(pointInFrame(eye, yaw, 0.08, CFG.fov, 4 / 3, [mark[0], mark[1] + chest, mark[2]])).toBe(true);
    expect(pointInFrame(eye, yaw, 0.08, CFG.fov, 4 / 3, [s.playerPosition.x, s.playerPosition.y + chest, s.playerPosition.z])).toBe(false);
  }, 30_000);

  it('vòng sáng chỗ đứng chỉ hiện khi đang đếm, và ẩn đúng lúc bấm máy', async () => {
    const s = await build();
    const mark = s.photoStepAside(s.photoStart().yaw)!;
    const rings = () => s.scene.children.filter((o) => (o as unknown as { geometry?: { type: string } }).geometry?.type === 'RingGeometry' && o.visible && Math.hypot(o.position.x - mark[0], o.position.z - mark[2]) < 0.01).length;
    s.setPhotoMark(mark);
    expect(rings()).toBe(0);
    s.setPhotoMarkVisible(true);
    expect(rings()).toBe(1);
    s.setTripodVisible(false);
    expect(rings()).toBe(0);
    s.setTripodVisible(true);
    expect(rings()).toBe(1);
    s.setPhotoMark(null);
    expect(rings()).toBe(0);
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
    const yaw = s.photoStart().yaw;
    const eye = s.playerPosition.clone();
    const mark = s.photoStepAside(yaw)!;
    const before = new Set(s.scene.children);
    s.setTripod({ x: eye.x, y: eye.y + 1.2, z: eye.z, yaw });
    const tripod = s.scene.children.find((o) => !before.has(o))!;
    s.setPhotoMark(mark);
    s.setPhotoMarkVisible(true);
    s.setPhotoRig({ ...rig(s), view: 'follow', hidePlayer: false, hold: false });
    const player = s.scene.children.find((o) => o.position === s.playerPosition)!;
    const ring = s.scene.children.find((o) => (o as unknown as { geometry?: { type: string } }).geometry?.type === 'RingGeometry' && Math.hypot(o.position.x - mark[0], o.position.z - mark[2]) < 0.01)!;
    player.visible = false;                                           // camera bám theo đang lọt sát đầu nên tạm ẩn
    const lens = new THREE.PerspectiveCamera(50);
    lens.position.set(eye.x, eye.y + 1.2, eye.z);
    let seen: boolean[] = [];
    s.asPhotographed(lens, () => { seen = [tripod.visible, ring.visible, player.visible]; });
    expect(seen).toEqual([false, false, true]);
    expect([tripod.visible, ring.visible, player.visible]).toEqual([true, true, false]);
  }, 30_000);
});
