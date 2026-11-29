/**
 * NPC nền (học sinh + thầy cô) dựng từ `buildCharacter`: ẩn mặt, xuất hiện theo buổi, có va chạm,
 * và KHÔNG đứng đè lên marker cốt truyện / máy ảnh / tường của bản đồ trường thật.
 */
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';

// Đạo cụ cầm tay (sổ giáo án) vẽ chữ bằng canvas 2D — mock tối thiểu cho Node (như trang1Staging.test.ts).
if (typeof document === 'undefined') {
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (t, k) => (k in t ? t[k as string] : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop: () => {} }) : () => ({ width: 0 })),
    set: (t, k, v) => { t[k as string] = v; return true; },
  });
  (globalThis as unknown as { document: unknown }).document = {
    createElement: (tag: string) => (tag === 'canvas' ? { width: 512, height: 512, getContext: () => ctx } : {}),
  };
}

import { buildCharacter } from '../../src/actors/character/build';
import { BG_NPC_ROSTER, bgSceneFor, type BgNpcSpec, type BgScene } from '../../src/config/backgroundNpcs';
import { indexContent } from '../../src/content/indexContent';
import { CONTENT, contentConfig } from '../../src/content/pack';
import { bindCamera } from '../../src/world/dayBindings';
import { DEFAULT_BODY, CollisionWorld } from '../../src/world/collision';
import { buildBgFigure } from '../../src/world/dressing/bgFigure';
import m1BackgroundNpcsSet from '../../src/world/dressing/sets/m1_background_npcs';
import { DEFAULT_DECOR } from '../../src/world/variants';
import { loadWorld, type World } from '../../src/world/world';
import { readAsset } from '../../scripts/world-cli';
import { THCS } from './world/helpers';

const idx = indexContent(CONTENT, contentConfig('test'));
const SCENES: BgScene[] = ['recess', 'after_school', 'rain_recess'];
const inScene = (scene: BgScene) => BG_NPC_ROSTER.filter((s) => s.when.includes(scene));
/** Mọi điểm NPC có thể đứng: chỗ đứng, hoặc lấy mẫu 0,25 m dọc lộ trình đi bộ. */
function samples(s: BgNpcSpec): [number, number][] {
  if (!s.path) return [[s.x, s.z]];
  const out: [number, number][] = [];
  s.path.forEach((a, i) => {
    const b = s.path![(i + 1) % s.path!.length];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25));
    for (let k = 0; k <= n; k++) out.push([a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n]);
  });
  return out;
}

let world: World;
beforeAll(async () => { world = await loadWorld(THCS, { openZones: 'all', decorSet: 'g07', fetchAsset: readAsset, merge: false }); });

describe('NPC nền — tạo hình từ buildCharacter, ẩn mặt', () => {
  const faceless = (spec: BgNpcSpec) => buildBgFigure(spec, { scarf: true });

  it('không còn mắt / miệng / chân mày nào gắn trên đầu, kể cả sau khi đổi biểu cảm', () => {
    for (const spec of BG_NPC_ROSTER) {
      const fig = faceless(spec);
      fig.rig.setExpression('talk');
      fig.rig.setMouthOpen(1);
      expect(fig.rig.faceFeatures.length, spec.id).toBeGreaterThan(5);
      for (const f of fig.rig.faceFeatures) expect(f.parent, `${spec.id}: còn nét mặt`).toBeNull();
    }
  });

  it('giữ nguyên rig nhân vật chính: buildCharacter thường vẫn có đủ mặt', () => {
    const rig = buildCharacter('player1', 6);
    expect(rig.faceFeatures.every((f) => f.parent !== null)).toBe(true);
  });

  it('giáo viên cao hơn học sinh (1,6–1,8 m so với 1,3–1,45 m) và cầm giáo án', () => {
    for (const spec of BG_NPC_ROSTER) {
      const fig = faceless(spec);
      const [lo, hi] = spec.role === 'teacher' ? [1.6, 1.8] : [1.3, 1.45];
      expect(fig.height, spec.id).toBeGreaterThanOrEqual(lo);
      expect(fig.height, spec.id).toBeLessThanOrEqual(hi);
      if (spec.role === 'teacher') expect(fig.rig.root.userData.currentProp, spec.id).toBe('prop.notebook');
      if (spec.role === 'student') expect(spec.carry === 'bag' || spec.carry === 'book', spec.id).toBe(true);
    }
  });

  it('gộp mesh theo khớp: mỗi nhân vật nền không quá 14 mesh (đỡ lượt vẽ)', () => {
    for (const spec of BG_NPC_ROSTER) {
      let meshes = 0;
      faceless(spec).rig.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes++; });
      expect(meshes, spec.id).toBeLessThanOrEqual(14);
    }
  });
});

describe('NPC nền — ngân sách hình', () => {
  it('mỗi người không quá 3.000 tam giác (rig đầy đủ ~21.000; hợp đồng học sinh phụ: ≤ 2.500)', () => {
    const over: string[] = [];
    for (const spec of BG_NPC_ROSTER) {
      let tris = 0;
      buildBgFigure(spec, { scarf: true }).rig.root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3;
      });
      if (tris > 3000) over.push(`${spec.id}: ${Math.round(tris)}`);
    }
    expect(over).toEqual([]);
  });
});

describe('NPC nền — xuất hiện theo buổi', () => {
  const inClass = (s: BgNpcSpec) => world.zoneAt(s.x, s.z) === 'zone.thcs.classroom';
  const outside = (scene: BgScene) => inScene(scene).filter((s) => !inClass(s));

  it('trời tạnh: sân trường đông (ra chơi ≥ 18, tan trường ≥ 15 người ngoài lớp), cả trường không quá 22, có cả thầy cô', () => {
    expect(outside('recess').length).toBeGreaterThanOrEqual(18);
    expect(outside('after_school').length).toBeGreaterThanOrEqual(15);
    for (const scene of SCENES) {
      expect(inScene(scene).length, scene).toBeLessThanOrEqual(22);
      expect(inScene(scene).some((s) => s.role === 'teacher'), scene).toBe(true);
    }
  });

  it('ngày mưa: ngoài lớp chỉ còn vài người (3–5), đều ĐỨNG trong hành lang', () => {
    const list = outside('rain_recess');
    expect(list.length).toBeGreaterThanOrEqual(3);
    expect(list.length).toBeLessThanOrEqual(5);
    for (const s of list) {
      expect(s.pose, s.id).toBe('stand');
      expect(world.zoneAt(s.x, s.z), s.id).toBe('zone.thcs.corridor');
    }
  });

  it('trong lớp: học sinh chỉ ngồi hai hàng cuối (r1, r2), không ngồi hàng đầu gần bảng', () => {
    const seated = BG_NPC_ROSTER.filter((s) => s.pose === 'sit');
    expect(seated.length).toBeGreaterThanOrEqual(4);
    // hàng r1 tâm x = -7,75 (cuối lớp), r2 = -6,05; ghế băng nằm lệch -0,25 m. Hàng r3, r4 và bảng ở phía x lớn hơn.
    for (const s of seated) expect(s.x, s.id).toBeLessThanOrEqual(-6.0);
  });

  it('không ngồi/đứng chồng lên nhau trong cùng một buổi (cách nhau ≥ 0,55 m)', () => {
    const bad: string[] = [];
    for (const scene of SCENES) {
      const list = inScene(scene);
      list.forEach((a, i) => list.slice(i + 1).forEach((b) => {
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        if (d < 0.55) bad.push(`${scene}: ${a.id} ↔ ${b.id} ${d.toFixed(2)} m`);
      }));
    }
    expect(bad).toEqual([]);
  });

  it('tan trường / mưa: có học sinh ngồi trong lớp + thầy cô đứng lớp; giờ chơi đầu Trang 1 thì lớp trống cho cảnh truyện', () => {
    for (const scene of ['after_school', 'rain_recess'] as const) {
      const cls = inScene(scene).filter(inClass);
      expect(cls.filter((s) => s.pose === 'sit').length, scene).toBeGreaterThanOrEqual(4);
      expect(cls.filter((s) => s.role === 'teacher' && s.pose === 'stand').length, scene).toBe(1);
    }
    expect(inScene('recess').filter(inClass)).toHaveLength(0);
  });

  it('lịch theo Ngày và bước', () => {
    expect(bgSceneFor('d.g06.01', 'q_m1_main_01.s01')).toBe('recess');
    expect(bgSceneFor('d.g06.01', 'q_m1_main_01.s05')).toBe('after_school');
    expect(bgSceneFor('d.g07.01', 'q_m1_main_02.s01')).toBe('rain_recess');
    expect(bgSceneFor('d.g07.02', 'q_m1_main_03.s01')).toBe('after_school');
    expect(bgSceneFor('d.g07.03', 'q_m1_main_05.s06')).toBe('rain_recess');
    expect(bgSceneFor('d.g07.03', 'q_m1_main_05.s07')).toBe('after_school');
  });
});

describe('NPC nền — vị trí trên bản đồ trường thật', () => {
  it('có sàn, không đứng/đi xuyên tường, cột, bàn ghế (học sinh ngồi ghế thì được ở trong hộp bàn)', () => {
    for (const s of BG_NPC_ROSTER) {
      for (const [x, z] of samples(s)) {
        const y = world.ground(x, z, 0.5);
        expect(y, `${s.id} (${x.toFixed(1)}, ${z.toFixed(1)}) không có sàn`).not.toBeNull();
        if (s.pose !== 'sit') expect(world.collision.blocked(x, z, y!, { ...DEFAULT_BODY, radius: 0.26 }), `${s.id} (${x.toFixed(2)}, ${z.toFixed(2)}) đè vật cản`).toBe(false);
      }
    }
  });

  it('cách mọi chỗ đứng cốt truyện (itr./spot./spawn.) ít nhất 0,95 m (đi bộ: 0,8 m)', () => {
    const marks = world.allMarkers().filter((m) => m.kind === 'interact' || m.kind === 'spot' || m.kind === 'spawn');
    const bad: string[] = [];
    for (const s of BG_NPC_ROSTER) {
      const min = s.path ? 0.8 : 0.95;
      for (const m of marks) {
        const d = Math.min(...samples(s).map(([x, z]) => Math.hypot(x - m.position[0], z - m.position[2])));
        if (d < min) bad.push(`${s.id} ↔ ${m.id}: ${d.toFixed(2)} m`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('không chắn giữa máy ảnh cốt truyện và nhóm được chụp', () => {
    const bad: string[] = [];
    const days = [...idx.days.values()].filter((d) => /^d\.g0[67]\./.test(d.id));
    expect(days.length).toBe(4);
    for (const day of days) {
      const scenes = new Set<BgScene>();
      for (const q of day.main_chain) for (const st of idx.quests.get(q)!.steps) scenes.add(bgSceneFor(day.id, st.id));
      for (const point of day.cameras) {
        const shot = bindCamera(point, world);
        if (!shot) continue;
        const [ax, , az] = shot.position, [bx, , bz] = shot.look_at;
        const len2 = (bx - ax) ** 2 + (bz - az) ** 2;
        for (const s of BG_NPC_ROSTER.filter((n) => n.when.some((w) => scenes.has(w)))) {
          for (const [x, z] of samples(s)) {
            const t = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / len2;
            if (t < -0.05 || t > 1.05) continue;
            const d = Math.hypot(x - (ax + (bx - ax) * t), z - (az + (bz - az) * t));
            if (d < 0.75) { bad.push(`${day.id} ${point.id}: ${s.id} cách trục máy ${d.toFixed(2)} m`); break; }
          }
        }
      }
    }
    expect(bad).toEqual([]);
  });
});

describe('Va chạm — vật cản di động', () => {
  it('CollisionWorld đẩy người chơi ra khỏi thân NPC, kể cả sau khi NPC đi xa ô lưới ban đầu', () => {
    const body = { id: 'bg', zone: '', type: 'circle' as const, r: 0.3, cx: 0, cz: 0, hx: 0.3, hz: 0.3, rot: 0, y0: 0, y1: 1.4, blocksCamera: false };
    const col = new CollisionWorld([], [body]);
    expect(col.resolve(0.2, 0, 0).hit).toBe(true);
    body.cx = 30; body.cz = -17;
    const r = col.resolve(30.2, -17, 0);
    expect(r.hit).toBe(true);
    expect(Math.hypot(r.x - 30, r.z + 17)).toBeGreaterThanOrEqual(0.3 + DEFAULT_BODY.radius - 1e-6);
    expect(col.resolve(0.2, 0, 0).hit).toBe(false);
  });

  it('bộ NPC nền đăng ký collider r 0,28–0,32; NPC ẩn theo buổi thì không cản; đổi bước thì đổi người', async () => {
    const w = await loadWorld(THCS, { openZones: 'all', decorSet: 'g06', fetchAsset: readAsset, merge: false });
    const updaters: ((dt: number, t: number) => void)[] = [];
    let onStep: (id: string) => void = () => {};
    const player = new THREE.Vector3(0, 0, 100);
    const root = await m1BackgroundNpcsSet.build({
      scene: new THREE.Scene(), world: w, dayId: 'd.g06.01', decor: DEFAULT_DECOR, flag: () => undefined,
      addUpdate: (fn) => { updaters.push(fn); }, playerPosition: () => player,
      stepId: 'q_m1_main_01.s01', onStep: (fn) => { onStep = fn; },
    });
    const tick = (n: number, t0 = 0) => { for (let i = 0; i < n; i++) updaters.forEach((fn) => fn(0.05, t0 + i * 0.05)); };
    tick(2);
    const visible = () => root.children.filter((c) => c.visible).map((c) => c.name).sort();
    expect(visible()).toEqual(inScene('recess').map((s) => s.id).sort());

    for (const s of inScene('recess').filter((n) => n.pose === 'stand')) {
      const y = w.ground(s.x, s.z, 0.5)!;
      const r = w.resolve(s.x + 0.05, s.z, y);
      expect(Math.hypot(r.x - s.x, r.z - s.z), `${s.id} đi xuyên được`).toBeGreaterThanOrEqual(0.28 + DEFAULT_BODY.radius - 0.02);
    }
    for (const c of w.bodies) { expect(c.r).toBeGreaterThanOrEqual(0.28); expect(c.r).toBeLessThanOrEqual(0.32); }

    const hidden = BG_NPC_ROSTER.find((s) => s.pose === 'stand' && !s.when.includes('recess'))!;
    expect(w.collision.blocked(hidden.x, hidden.z, w.ground(hidden.x, hidden.z, 0.5)!, { ...DEFAULT_BODY, radius: 0.26 })).toBe(false);

    onStep('q_m1_main_01.s05');
    tick(2, 1);
    expect(visible()).toEqual(inScene('after_school').map((s) => s.id).sort());
    expect(w.collision.blocked(hidden.x, hidden.z, w.ground(hidden.x, hidden.z, 0.5)!, { ...DEFAULT_BODY, radius: 0.26 })).toBe(true);
  });

  it('NPC đi dạo dừng lại khi người chơi đứng chắn đường, không ủi xuyên qua', async () => {
    const w = await loadWorld(THCS, { openZones: 'all', decorSet: 'g06', fetchAsset: readAsset, merge: false });
    const updaters: ((dt: number, t: number) => void)[] = [];
    const player = new THREE.Vector3(0, 0, 100);
    const root = await m1BackgroundNpcsSet.build({
      scene: new THREE.Scene(), world: w, dayId: 'd.g06.01', decor: DEFAULT_DECOR, flag: () => undefined,
      addUpdate: (fn) => { updaters.push(fn); }, playerPosition: () => player, stepId: 'q_m1_main_01.s01',
    });
    const spec = inScene('recess').find((s) => s.path)!;
    const walker = root.getObjectByName(spec.id)!;
    for (let i = 0; i < 80; i++) updaters.forEach((fn) => fn(0.05, i * 0.05));
    const from = walker.position.clone();
    expect(from.distanceTo(new THREE.Vector3(spec.x, from.y, spec.z))).toBeGreaterThan(0.2);   // có đi thật
    // người chơi đứng ngay trước mặt
    const yaw = walker.rotation.y;
    player.set(from.x + Math.sin(yaw) * 0.7, from.y, from.z + Math.cos(yaw) * 0.7);
    for (let i = 0; i < 100; i++) updaters.forEach((fn) => fn(0.05, 4 + i * 0.05));
    expect(Math.hypot(walker.position.x - player.x, walker.position.z - player.z)).toBeGreaterThanOrEqual(0.6);
  });
});
