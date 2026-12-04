/**
 * Chạy về chỗ đã canh trong lớp học THẬT: chỗ đặt máy lấy mẫu khắp lớp, chỗ đứng và chỗ xuất phát do chính mã sản phẩm
 * (`findStandSpot`, `chooseRunSpot`) chọn; điều khiển chạy thẳng về chỗ đứng trong 3 giây.
 * Anchor lấy từ chính `createDayPhotoStage().update()` (stage giả ghi lại rig) nên thêm lại `min_radius` là test đỏ.
 */
import { beforeAll, describe, expect, it } from 'vitest';

if (typeof document === 'undefined') {
  (globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({ width: 1, height: 1, getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {}, width: 0 }), set: () => true }) }),
  };
}

import { DEFAULT_MOVE, PlayerController } from '../../src/actors/player/controller';
import { PHOTO_MODE_CONFIG as CFG } from '../../src/config/photoMode';
import { createDayPhotoStage } from '../../src/game/runtime/photoStages';
import type { DayScene, PhotoRig } from '../../src/game/scenes/dayScene';
import { bodyInFrame, keepWithin, type Anchor, type Vec3 } from '../../src/systems/photoRig';
import { chooseRunSpot, findStandSpot, guideHome } from '../../src/systems/photoRun';
import { DEFAULT_BODY } from '../../src/world/collision';
import { loadWorld, type World } from '../../src/world/world';
import { readAsset } from '../../scripts/world-cli';
import { THCS } from './world/helpers';

let world: World;
beforeAll(async () => { world = await loadWorld(THCS, { openZones: 'all', decorSet: 'g07', fetchAsset: readAsset, merge: false }); });

/** Anchor mà sản phẩm thật truyền cho cảnh khi đã đặt máy ở (x, z). */
function productAnchor(x: number, z: number): Anchor {
  let rig: PhotoRig | null = null;
  const fake = {
    scene: {}, playerPosition: { x, y: 0, z }, setPhotoRig: (r: PhotoRig | null) => { rig = r; },
  } as unknown as DayScene;
  createDayPhotoStage(fake, 'd.test').update({
    mode: 'tripod', view: 'follow', yaw: 0, pitch: 0, tripod: [x, 1.2, z], liveFov: 50, motion: null, face: null,
    friends: { pose: 'wave', face: 'auto' }, hold: false,
  } as never);
  const anchor = (rig as PhotoRig | null)?.anchor;
  if (!anchor) throw new Error('stage không truyền anchor');
  return anchor;
}

const HEIGHT = 1.35;
const RUN_SECONDS = 3;

describe('chạy thẳng về chỗ đứng sau khi bấm Chụp (lớp học thật)', () => {
  it('sau startRun luôn có đường về, và chạy thẳng về kịp trong 3 giây ở >= 90% mẫu', () => {
    const y = world.ground(-0.2, -25, 0.5)!;
    const D = DEFAULT_BODY;
    const T = CFG.tripod;
    const pitch = 0.08;
    const physical = (x: number, z: number) => {
      const g = world.ground(x, z, y);
      if (g === null || Math.abs(g - y) > 0.3) return false;
      const r = world.collision.resolve(x, z, g, D);
      return Math.hypot(r.x - x, r.z - z) <= 0.15;
    };
    let X = 0, Z = 0, places = 0, reached = 0, held = 0, noPath = 0, fallback = 0;
    for (let x = -8.9; x < 1; x += 0.45) for (let z = -29.6; z < -22.3; z += 0.45) {
      if (world.zoneAt(x, z) !== 'zone.thcs.classroom' || world.collision.blocked(x, z, y, D)) continue;
      X = x; Z = z;
      const anchor = productAnchor(x, z);
      const lens: Vec3 = [x, y + HEIGHT * 0.9, z];
      const inFrame = (yaw: number) => (px: number, pz: number) => {
        const g = world.ground(px, pz, y);
        return g !== null && bodyInFrame(lens, yaw, pitch, CFG.fov, 4 / 3, [px, g, pz], HEIGHT);
      };
      for (let k = 0; k < 8; k++) {
        const yaw = (k * Math.PI) / 4;
        const stand = findStandSpot({ x, z }, yaw, {
          distances: T.step_out, turns_deg: T.step_out_turn_deg, minDistance: T.min_radius, inFrame: inFrame(yaw),
          isFree: (px, pz) => physical(px, pz) && world.segmentHit([X, y + 0.9, Z], [px, (world.ground(px, pz, y) ?? y) + 0.9, pz], 0.15) === null,
        });
        if (!stand) continue;
        places++;
        // người chơi đã đứng ở chỗ đứng khi bấm Chụp: chỗ xuất phát tính từ đó
        const spot = chooseRunSpot(stand, { x, z }, yaw, {
          aside: T.aside, walkRadius: T.walk_radius, margin: T.run.margin, cell: T.run.cell,
          fallbackFromStand: T.run.fallback_from_stand, fallbackFromTripod: T.run.fallback_from_tripod,
          isFree: physical, inFrame: inFrame(yaw),
        });
        if (!spot) { noPath++; continue; }
        if (spot.kind === 'nearest') fallback++;
        const c = new PlayerController(world as never, DEFAULT_MOVE);
        c.teleport(spot.x, spot.z, 0, y);
        for (let t = 0; t < RUN_SECONDS * 60; t++) {
          const from = { x: c.x, y: c.y, z: c.z };
          c.update(1 / 60, { forward: 1, strafe: 0, run: true }, Math.atan2(-(stand.x - c.x), -(stand.z - c.z)));
          const kept = keepWithin(from, { x: c.x, z: c.z }, anchor);     // như dayScene.update
          if (kept.x !== c.x || kept.z !== c.z) {
            const g = world.ground(kept.x, kept.z, from.y);
            const r = g === null ? null : world.resolve(kept.x, kept.z, g, D);
            if (g !== null && r && Math.hypot(r.x - kept.x, r.z - kept.z) <= 0.05) { c.x = kept.x; c.z = kept.z; } else { c.x = from.x; c.z = from.z; }
          }
        }
        if (Math.hypot(c.x - stand.x, c.z - stand.z) < 0.5) reached++;

        // người chơi CHỈ giữ phím tới, không bẻ lái, không xoay camera (camera nhìn về chỗ đã canh lúc bấm Chụp)
        const h = new PlayerController(world as never, DEFAULT_MOVE);
        h.teleport(spot.x, spot.z, 0, y);
        const camYaw = Math.atan2(-(stand.x - spot.x), -(stand.z - spot.z)), hold = { forward: 1, strafe: 0, run: true };
        for (let t = 0; t < RUN_SECONDS * 60; t++) {
          h.update(1 / 60, hold, guideHome(hold, camYaw, h, stand, spot.field, physical, T.run.guide_cone_deg) ?? camYaw);
          if (Math.hypot(h.x - stand.x, h.z - stand.z) <= T.snap.near) { held++; break; }
        }
      }
    }
    console.log(`[photoTripodWalk] mẫu=${places} không có đường=${noPath} dự phòng=${fallback} kịp 3s=${reached} (${((100 * reached) / places).toFixed(1)}%) chỉ giữ phím tới=${held} (${((100 * held) / places).toFixed(1)}%)`);
    expect(places).toBeGreaterThan(300);
    expect(noPath).toBe(0);                                            // luôn có chỗ xuất phát có đường về
    expect(reached / places).toBeGreaterThanOrEqual(0.9);
    expect(held / places).toBeGreaterThanOrEqual(0.98);
  }, 280_000);

  it('cảnh không còn vùng đệm quanh chân máy; vẫn giữ bán kính đi lại', () => {
    const a = productAnchor(0, 0);
    expect(a.min_radius ?? 0).toBe(0);
    expect(a.radius).toBe(CFG.tripod.walk_radius);
  });
});
