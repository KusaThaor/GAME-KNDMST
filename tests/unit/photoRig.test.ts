import { describe, expect, it } from 'vitest';
import { buildCharacter } from '../../src/actors/character/build';
import { rigAvatar } from '../../src/actors/player/avatar';
import { PHOTO_POSES } from '../../src/config/photoMode';
import { findStepOut, keepWithin, lookTarget } from '../../src/systems/photoRig';
import { createTripod } from '../../src/world/props/tripod';

describe('hướng ngắm', () => {
  it('cùng quy ước với camera bám theo: yaw 0 nhìn về -Z, pitch dương nhìn xuống', () => {
    const [x, y, z] = lookTarget([1, 2, 3], 0, 0);
    expect([x, y, z].map((v) => +v.toFixed(5))).toEqual([1, 2, 2]);
    expect(lookTarget([0, 0, 0], Math.PI / 2, 0)[0]).toBeCloseTo(-1);
    expect(lookTarget([0, 0, 0], 0, 0.5)[1]).toBeLessThan(0);
  });
});

describe('giới hạn đi quanh chân máy', () => {
  const anchor = { x: 0, z: 0, radius: 8 };
  it('trong bán kính thì đi tự do', () => expect(keepWithin({ x: 7, z: 0 }, { x: 7.5, z: 0 }, anchor)).toEqual({ x: 7.5, z: 0 }));
  it('bước ra ngoài bán kính thì ở lại chỗ cũ', () => expect(keepWithin({ x: 7.9, z: 0 }, { x: 8.2, z: 0 }, anchor)).toEqual({ x: 7.9, z: 0 }));
  it('đang ở ngoài (bị dịch chuyển) vẫn được đi về phía trong', () => expect(keepWithin({ x: 12, z: 0 }, { x: 11.8, z: 0 }, anchor)).toEqual({ x: 11.8, z: 0 }));
});

describe('đưa nhân vật ra trước ống kính', () => {
  it('lấy khoảng cách xa nhất còn chỗ, theo đúng hướng ngắm', () => {
    const spot = findStepOut({ x: 0, z: 0 }, 0, [2.6, 2.1, 1.3], (_x, z) => z >= -2.2);
    expect(spot!.x).toBeCloseTo(0);
    expect(spot!.z).toBeCloseTo(-2.1);
  });
  it('không chỗ nào trống → null', () => expect(findStepOut({ x: 0, z: 0 }, 0, [2.6, 1.3], () => false)).toBeNull());
});

describe('tư thế tạo dáng', () => {
  it('mỗi tư thế trong danh sách đổi dáng nhân vật so với đứng thường', () => {
    const snapshot = (motion: Parameters<ReturnType<typeof rigAvatar>['setMotion']>[0]) => {
      const av = rigAvatar(buildCharacter('duc', 6));
      av.setMotion(motion, 0);
      for (let i = 0; i < 30; i++) av.update(1 / 30);
      const r: number[] = [];
      av.root.traverse((o) => r.push(o.position.y, o.rotation.x, o.rotation.z));
      return r;
    };
    const stand = snapshot('idle');
    for (const pose of PHOTO_POSES) {
      if (!pose.motion) continue;
      const now = snapshot(pose.motion);
      const diff = Math.max(...now.map((v, i) => Math.abs(v - stand[i])));
      expect(diff, pose.id).toBeGreaterThan(0.2);
    }
  });

  it('đứng dậy sau khi ngồi bệt: chân và hông về lại bình thường', () => {
    const av = rigAvatar(buildCharacter('duc', 6));
    const rootChild = () => { const out: number[] = []; av.root.traverse((o) => out.push(+o.position.y.toFixed(3))); return out; };
    av.setMotion('idle', 0); for (let i = 0; i < 20; i++) av.update(1 / 30);
    const before = rootChild();
    av.setMotion('sit_ground', 0); for (let i = 0; i < 20; i++) av.update(1 / 30);
    expect(rootChild()).not.toEqual(before);
    av.setMotion('idle', 0); for (let i = 0; i < 20; i++) av.update(1 / 30);
    rootChild().forEach((v, i) => expect(v).toBeCloseTo(before[i], 1));
  });
});

describe('chân máy', () => {
  it('chân chạm sàn, máy ở đúng độ cao ống kính, đèn bật tắt được, giải phóng sạch', () => {
    const tripod = createTripod({ lensHeight: 1.2 });
    tripod.root.updateMatrixWorld(true);
    let min = Infinity, max = -Infinity;
    tripod.root.traverse((o) => {
      const m = o as import('three').Mesh;
      if (!m.isMesh) return;
      m.geometry.computeBoundingBox();
      const box = m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld);
      min = Math.min(min, box.min.y); max = Math.max(max, box.max.y);
    });
    expect(min).toBeGreaterThan(-0.03);
    expect(min).toBeLessThan(0.05);
    expect(max).toBeGreaterThan(1.2);
    expect(max).toBeLessThan(1.45);
    tripod.setLed(true); expect(tripod.ledOn).toBe(true);
    tripod.setLed(false); expect(tripod.ledOn).toBe(false);
    tripod.dispose();
  });
});
