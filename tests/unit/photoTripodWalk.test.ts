/**
 * Đi lại quanh chân máy trong lớp học THẬT: chỗ đặt máy lấy mẫu khắp lớp, chạy thẳng về vòng sáng 5 giây.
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
import { findAsideSpot, findStepOut, keepWithin, type Anchor } from '../../src/systems/photoRig';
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

describe('chạy thẳng về chỗ đứng quanh chân máy (lớp học thật)', () => {
  it('đa số cách đặt máy đều chạy về tới vòng sáng trong 5 giây (>= 90%)', () => {
    const y = world.ground(-0.2, -25, 0.5)!;
    const D = DEFAULT_BODY;
    let X = 0, Z = 0, places = 0, reached = 0;
    const free = (x: number, z: number) => {
      const g = world.ground(x, z, y);
      if (g === null || Math.abs(g - y) > 0.3) return false;
      const r = world.collision.resolve(x, z, g, D);
      return Math.hypot(r.x - x, r.z - z) <= 0.15 && world.segmentHit([X, y + 0.9, Z], [x, g + 0.9, z], 0.15) === null;
    };
    for (let x = -8.9; x < 1; x += 0.45) for (let z = -29.6; z < -22.3; z += 0.45) {
      if (world.zoneAt(x, z) !== 'zone.thcs.classroom' || world.collision.blocked(x, z, y, D)) continue;
      X = x; Z = z;
      const anchor = productAnchor(x, z);
      for (let k = 0; k < 8; k++) {
        const yaw = (k * Math.PI) / 4;
        const mark = findStepOut({ x, z }, yaw, CFG.tripod.step_out, free, CFG.tripod.min_radius);
        const as = mark && findAsideSpot({ x, z }, yaw, CFG.tripod.aside, free);
        if (!mark || !as) continue;
        places++;
        const c = new PlayerController(world as never, DEFAULT_MOVE);
        c.teleport(as.x, as.z, 0, y);
        for (let t = 0; t < 300; t++) {
          const from = { x: c.x, y: c.y, z: c.z };
          c.update(1 / 60, { forward: 1, strafe: 0, run: true }, Math.atan2(-(mark.x - c.x), -(mark.z - c.z)));
          const kept = keepWithin(from, { x: c.x, z: c.z }, anchor);     // như dayScene.update
          if (kept.x !== c.x || kept.z !== c.z) {
            const g = world.ground(kept.x, kept.z, from.y);
            const r = g === null ? null : world.resolve(kept.x, kept.z, g, D);
            if (g !== null && r && Math.hypot(r.x - kept.x, r.z - kept.z) <= 0.05) { c.x = kept.x; c.z = kept.z; } else { c.x = from.x; c.z = from.z; }
          }
        }
        if (Math.hypot(c.x - mark.x, c.z - mark.z) < 0.5) reached++;
      }
    }
    expect(places).toBeGreaterThan(300);
    expect(reached / places).toBeGreaterThanOrEqual(0.9);
  }, 110_000);

  it('cảnh không còn vùng đệm quanh chân máy; vẫn giữ bán kính đi lại', () => {
    const a = productAnchor(0, 0);
    expect(a.min_radius ?? 0).toBe(0);
    expect(a.radius).toBe(CFG.tripod.walk_radius);
  });
});
