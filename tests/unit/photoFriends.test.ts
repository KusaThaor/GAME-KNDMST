import { describe, expect, it } from 'vitest';
import { PHOTO_MODE_CONFIG as CFG } from '../../src/config/photoMode';
import { findAsideSpot, lookTarget, pointInFrame, type Vec3 } from '../../src/systems/photoRig';
import { crowdSafeMotion, friendChoiceFor, friendExpression, friendMotion, isFriendNear, nearestGap, nearestToPoint, shortName, spreadApart, withFriendChoice, FRIEND_MAX_SHIFT_M, FRIEND_MIN_GAP_M } from '../../src/systems/photoFriends';

const rad = (d: number) => (d * Math.PI) / 180;
const everywhere = () => true;

describe('chỗ đứng cạnh chân máy lúc vừa đặt', () => {
  const from = { x: 2, z: 3 };

  it.each([0, 0.7, Math.PI, -2.1])('yaw %f: đứng ngoài vùng đệm, lệch sang bên đủ để chạy thẳng vào khung không vướng chân máy', (yaw) => {
    const spot = findAsideSpot(from, yaw, CFG.tripod.aside, everywhere)!;
    const dx = spot.x - from.x, dz = spot.z - from.z;
    const forward = dx * -Math.sin(yaw) + dz * -Math.cos(yaw);
    const side = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw));
    expect(Math.hypot(dx, dz)).toBeGreaterThanOrEqual(CFG.tripod.min_radius);
    expect(side).toBeGreaterThanOrEqual(CFG.tripod.min_radius);
    expect(forward).toBeLessThanOrEqual(0.01);                // không đứng sẵn trước ống kính
  });

  it('bên phải bị tường chắn thì sang bên trái; chắn hết thì thôi', () => {
    const rightBlocked = findAsideSpot(from, 0, CFG.tripod.aside, (x) => x <= from.x)!;
    expect(rightBlocked.x).toBeLessThan(from.x);
    expect(findAsideSpot(from, 0, CFG.tripod.aside, () => false)).toBeNull();
  });
});

describe('một điểm có nằm trong khung ảnh không', () => {
  const eye: Vec3 = [0, 1.2, 0];
  const at = (p: Vec3, yaw = 0, pitch = 0) => pointInFrame(eye, yaw, pitch, 50, 4 / 3, p);

  it('thẳng trước mặt thì trong; sau lưng, quá lệch ngang hay quá cao thì ngoài', () => {
    expect(at([0, 1.2, -3])).toBe(true);
    expect(at([0, 1.2, 3])).toBe(false);
    expect(at([3, 1.2, -3])).toBe(false);
    expect(at([0, 3.2, -3])).toBe(false);
  });

  it('theo đúng hướng và góc chúc của máy, đúng tỉ lệ khung', () => {
    for (const [yaw, pitch] of [[1.3, 0.2], [-2.4, -0.3]]) expect(at(lookTarget(eye, yaw, pitch).map((v, i) => eye[i] + (v - eye[i]) * 3) as Vec3, yaw, pitch)).toBe(true);
    const edge: Vec3 = [Math.tan(rad(25)) * 3 * 1.2, 1.2, -3];      // lệch ngang 1,2 lần nửa chiều cao khung
    expect(pointInFrame(eye, 0, 0, 50, 4 / 3, edge)).toBe(true);
    expect(pointInFrame(eye, 0, 0, 50, 1, edge)).toBe(false);
  });
});

describe('bạn đứng gần khi chụp', () => {
  const R = CFG.friends.radius;

  it('trong tầm và cùng tầng mới tính', () => {
    expect(isFriendNear(1, 0, 1, R)).toBe(true);
    expect(isFriendNear(R + 0.1, 0, 0, R)).toBe(false);
    expect(isFriendNear(1, 3, 1, R)).toBe(false);
  });

  it('"hưởng ứng": mỗi người một dáng khác người bên cạnh, mặt đi theo dáng', () => {
    const motions = [0, 1, 2].map((i) => friendMotion('auto', i, 'idle'));
    expect(new Set(motions).size).toBe(3);
    expect(motions).not.toContain('idle');
    expect(friendExpression('auto', motions[0]!)).toBeNull();
  });

  it('chọn một dáng thì ai cũng dáng đó; "để nguyên" thì không đụng; đang ngồi thì vẫn ngồi', () => {
    expect(friendMotion('wave', 1, 'idle')).toBe('pose_wave');
    expect(friendMotion('stand', 1, 'talk')).toBe('idle');
    expect(friendMotion('keep', 1, 'think')).toBeNull();
    for (const c of ['auto', 'wave', 'sit', 'stand'] as const) expect(friendMotion(c, 0, 'sit')).toBeNull();
  });

  it('"hưởng ứng" cho người đang ngồi: vẫn ngồi nhưng cười', () => {
    expect(friendExpression('auto', 'sit')).toBe('happy');
    expect(friendExpression('wink', 'sit')).toBe('wink');
  });
});

describe('dáng theo từng bạn (theo mã nhân vật)', () => {
  const base = { pose: 'auto' as const, face: 'auto' as const };

  it('phần riêng thắng phần chung; người khác không bị ảnh hưởng', () => {
    const by = withFriendChoice({}, 'duc', { pose: 'wave' });
    expect(friendChoiceFor({ ...base, by }, 'duc')).toEqual({ pose: 'wave', face: 'auto' });
    expect(friendChoiceFor({ ...base, by }, 'lan')).toEqual(base);
  });

  it('đổi tiếp mặt không làm mất dáng đã chọn; không sửa object cũ', () => {
    const one = withFriendChoice({}, 'duc', { pose: 'wave' });
    const two = withFriendChoice(one, 'duc', { face: 'wink' });
    expect(two.duc).toEqual({ pose: 'wave', face: 'wink' });
    expect(one.duc).toEqual({ pose: 'wave' });
  });

  it('mặc định "hưởng ứng": năm bạn đứng cạnh nhau, hai bạn liền kề luôn khác dáng', () => {
    const motions = [0, 1, 2, 3, 4].map((i) => friendMotion('auto', i, 'idle'));
    expect(new Set(motions).size).toBe(5);
    for (let i = 0; i < 12; i++) expect(friendMotion('auto', i, 'idle')).not.toBe(friendMotion('auto', i + 1, 'idle'));
  });

  it('tên ngắn lấy tên gọi cuối, cắt gọn', () => {
    expect(shortName('Nguyễn Minh Đức')).toBe('Đức');
    expect(shortName('  Lan ')).toBe('Lan');
    expect(shortName('Bao-Nguyenxxxxx')).toHaveLength(8);
    expect(shortName('')).toBe('');
  });

  it('đứng sát nhau thì bỏ dáng tay/chân rộng; đứng thoáng thì giữ', () => {
    for (const m of ['pose_wave', 'cheer', 'pose_tada', 'cool'] as const) {
      expect(crowdSafeMotion(m, 0.5)).not.toBe(m);
      expect(crowdSafeMotion(m, 2)).toBe(m);
    }
    expect(crowdSafeMotion('pose_peace', 0.2)).toBe('pose_peace');
    expect(crowdSafeMotion('idle', 0.2)).toBe('idle');
  });

  it('khoảng cách tới người gần nhất', () => {
    expect(nearestGap({ x: 0, z: 0 }, [{ x: 3, z: 4 }, { x: 0, z: 2 }])).toBe(2);
    expect(nearestGap({ x: 0, z: 0 }, [])).toBe(Infinity);
  });

  it('đẩy các bạn đứng chồng ra cho đủ khoảng cách, không ai bị đẩy quá xa, người đã cách xa không động', () => {
    const pts = [{ x: 0, z: 0 }, { x: 0.1, z: 0 }, { x: 5, z: 5 }];
    const d = spreadApart(pts);
    const moved = pts.map((p, i) => ({ x: p.x + d[i].dx, z: p.z + d[i].dz }));
    expect(Math.hypot(moved[1].x - moved[0].x, moved[1].z - moved[0].z)).toBeGreaterThanOrEqual(FRIEND_MIN_GAP_M - 0.02);
    for (const o of d) expect(Math.hypot(o.dx, o.dz)).toBeLessThanOrEqual(FRIEND_MAX_SHIFT_M + 1e-9);
    expect(d[2]).toEqual({ dx: 0, dz: 0 });
  });

  it('hai bạn trùng hẳn một chỗ vẫn tách ra được', () => {
    const d = spreadApart([{ x: 1, z: 1 }, { x: 1, z: 1 }]);
    expect(d[0].dx).toBeLessThan(0);
    expect(d[1].dx).toBeGreaterThan(0);
  });

  it('chạm vào bạn nào: lấy bạn gần ngón nhất trong tầm chạm', () => {
    const c = [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 0.3, y: 0 }];
    expect(nearestToPoint({ x: 0.2, y: 0 }, c, 0.16)).toBe('b');
    expect(nearestToPoint({ x: 0.9, y: 0.9 }, c, 0.16)).toBeNull();
    expect(nearestToPoint({ x: 0, y: 0 }, [], 1)).toBeNull();
  });
});
