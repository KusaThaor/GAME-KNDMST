import { describe, expect, it } from 'vitest';
import { PHOTO_MODE_CONFIG as CFG } from '../../src/config/photoMode';
import { chooseRunSpot, findStandSpot } from '../../src/systems/photoRun';

const T = CFG.tripod;
const stand = (isFree: (x: number, z: number) => boolean, inFrame: (x: number, z: number) => boolean = () => true) =>
  findStandSpot({ x: 0, z: 0 }, 0, { distances: T.step_out, turns_deg: T.step_out_turn_deg, minDistance: T.min_radius, isFree, inFrame });
const run = (stand: { x: number; z: number }, isFree: (x: number, z: number) => boolean, inFrame: (x: number, z: number) => boolean = () => false) =>
  chooseRunSpot(stand, { x: 0, z: 0 }, 0, {
    aside: T.aside, walkRadius: T.walk_radius, margin: T.run.margin, cell: T.run.cell,
    fallbackFromStand: T.run.fallback_from_stand, fallbackFromTripod: T.run.fallback_from_tripod, isFree, inFrame,
  });

describe('findStandSpot', () => {
  it('chính giữa trống thì lấy khoảng xa nhất ở chính giữa', () => {
    const s = stand(() => true)!;
    expect(s.x).toBeCloseTo(0, 9); expect(s.z).toBeCloseTo(-T.step_out[0], 9);
  });
  it('chính giữa vướng cả bốn khoảng thì lệch nhẹ trái/phải, vẫn trong khung', () => {
    const spot = stand((x) => Math.abs(x) > 0.05)!;               // dải hẹp quanh trục ngắm bị chắn
    expect(spot).not.toBeNull();
    expect(Math.abs(spot.x)).toBeGreaterThan(0.05);
    const turn = Math.abs((Math.atan2(spot.x, -spot.z) * 180) / Math.PI);
    expect(turn).toBeLessThanOrEqual(Math.max(...T.step_out_turn_deg.map(Math.abs)) + 1e-6);
  });
  it('chỗ lệch ra ngoài khung thì bị bỏ; không chỗ nào trong khung thì dự phòng chính giữa; không chỗ nào trống thì null', () => {
    expect(stand((x) => Math.abs(x) > 0.05, () => false)).toBeNull();
    const s = stand(() => true, () => false)!;
    expect(s.x).toBeCloseTo(0, 9); expect(s.z).toBeCloseTo(-T.step_out[0], 9);
    expect(stand(() => false)).toBeNull();
  });
});

describe('chooseRunSpot', () => {
  it('chọn chỗ cạnh máy có đường về ngắn nhất, không đi xuyên tường', () => {
    const spot = run({ x: 0, z: -3 }, () => true)!;
    expect(spot.kind).toBe('aside');
    expect(spot.distance).toBeGreaterThan(0);
    const wall = run({ x: 0, z: -3 }, (x, z) => !(z > -1.6 && z < -1.4 && x > -0.5 && x < 0.5))!;   // tấm chắn giữa máy và chỗ đứng
    expect(wall.distance).toBeGreaterThanOrEqual(spot.distance);
  });
  it('ưu tiên chỗ ngoài khung; chỉ khi không còn lựa chọn mới lấy chỗ trong khung', () => {
    const noFront = run({ x: 0, z: -3 }, () => true, (_x, z) => z < -0.3)!;            // phía trước máy = trong khung
    expect(noFront.z).toBeGreaterThanOrEqual(-0.3);
    const allIn = run({ x: 0, z: -3 }, () => true, () => true);
    expect(allIn).not.toBeNull();
  });
  it('mọi chỗ cạnh máy bị chắn thì lấy ô tới được gần máy nhất, cách chỗ đứng >= 1 m', () => {
    const blocked = (x: number, z: number) => !T.aside.some((c) => Math.hypot(x - (-Math.sin(-(c.turn_deg * Math.PI) / 180) * c.dist), z - (-Math.cos(-(c.turn_deg * Math.PI) / 180) * c.dist)) < 0.4);
    const spot = run({ x: 0, z: -3 }, blocked)!;
    expect(spot.kind).toBe('nearest');
    expect(Math.hypot(spot.x, spot.z + 3)).toBeGreaterThanOrEqual(1);
    expect(Math.hypot(spot.x, spot.z)).toBeLessThan(2.2);
  });
  it('chỗ đứng bị nhốt kín → null', () => {
    expect(run({ x: 0, z: -3 }, (x, z) => Math.hypot(x, z + 3) < 0.05)).toBeNull();
  });
});
