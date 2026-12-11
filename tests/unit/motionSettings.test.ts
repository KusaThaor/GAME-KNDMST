import { beforeEach, describe, expect, it } from 'vitest';
import { PlayerController, DEFAULT_MOVE, type Navigation } from '../../src/actors/player/controller';
import {
  MOTION_DEFAULT, MOTION_GENTLE, MOTION_KEY, MOTION_LIMITS, clampField, commitMotion, effectiveMotion, lookScale, presetOf, readMotion,
  resetMotionCache, sanitizeMotion, setDraftMotion, speedScale, stepField, writeMotion,
} from '../../src/core/motionSettings';
import { MemoryKv } from '../../src/core/save';

const flat: Navigation = { resolve: (x, z) => ({ x, z, hit: false }), ground: () => 0 };

describe('motionSettings', () => {
  beforeEach(() => { resetMotionCache(); });

  it('mặc định = 100% / 100% (save cũ, khóa hỏng, thiếu khóa)', () => {
    const kv = new MemoryKv();
    expect(readMotion(kv)).toEqual(MOTION_DEFAULT);
    kv.setItem(MOTION_KEY, '{không phải json');
    expect(readMotion(kv)).toEqual(MOTION_DEFAULT);
    kv.setItem(MOTION_KEY, JSON.stringify({ speed: 'nhanh' }));
    expect(readMotion(kv)).toEqual(MOTION_DEFAULT);
  });

  it('kẹp theo dải và làm tròn theo bước', () => {
    expect(clampField('speed', 10)).toBe(MOTION_LIMITS.speed.min);
    expect(clampField('speed', 999)).toBe(MOTION_LIMITS.speed.max);
    expect(clampField('look', 24)).toBe(25);
    expect(clampField('look', 3)).toBe(MOTION_LIMITS.look.min);
    expect(clampField('look', 151)).toBe(150);
    expect(clampField('speed', 77)).toBe(75);
    expect(clampField('look', NaN)).toBe(100);
    expect(sanitizeMotion({ speed: 60, look: 30, thua: 1 })).toEqual({ speed: 60, look: 30 });
  });

  it('nút − và + đi từng bước, dừng ở đầu dải', () => {
    let m = { ...MOTION_DEFAULT };
    m = stepField(m, 'speed', -1); expect(m.speed).toBe(95);
    for (let i = 0; i < 20; i++) m = stepField(m, 'speed', -1);
    expect(m.speed).toBe(50);
    for (let i = 0; i < 40; i++) m = stepField(m, 'look', 1);
    expect(m.look).toBe(150);
  });

  it('lưu rồi đọc lại đúng giá trị; bản nháp chỉ có tác dụng tới khi Lưu/Hủy', () => {
    const kv = new MemoryKv();
    writeMotion({ speed: 60, look: 40 }, kv);
    expect(readMotion(kv)).toEqual({ speed: 60, look: 40 });
    resetMotionCache();
    expect(effectiveMotion()).toEqual(MOTION_DEFAULT);      // localStorage thật không có trong môi trường test → mặc định
    setDraftMotion({ speed: 50, look: 25 });
    expect(speedScale()).toBe(0.5); expect(lookScale()).toBeCloseTo(0.25 ** 1.3, 6);
    setDraftMotion(null);                                    // Hủy
    expect(speedScale()).toBe(1); expect(lookScale()).toBe(1);
    setDraftMotion({ speed: 125, look: 150 });
    commitMotion({ speed: 125, look: 150 });                 // Lưu
    expect(speedScale()).toBe(1.25); expect(lookScale()).toBe(1.5);
  });

  it('nhận diện bộ cài sẵn', () => {
    expect(presetOf(MOTION_DEFAULT)).toBe('default');
    expect(presetOf(MOTION_GENTLE)).toBe('gentle');
    expect(presetOf({ speed: 90, look: 100 })).toBe('custom');
  });

  it('hệ số tốc độ nhân cả đi lẫn chạy, giữ tỷ lệ chạy/đi', () => {
    const dist = (scale: number, run: boolean) => {
      const c = new PlayerController(flat, DEFAULT_MOVE);
      c.speedScale = scale;
      for (let i = 0; i < 60; i++) c.update(1 / 60, { forward: 1, strafe: 0, run }, 0);
      return Math.hypot(c.x, c.z);
    };
    const w100 = dist(1, false), r100 = dist(1, true);
    expect(w100).toBeCloseTo(DEFAULT_MOVE.walk, 1);
    expect(r100).toBeCloseTo(DEFAULT_MOVE.run, 1);
    for (const k of [0.5, 0.75, 1.25]) {
      expect(dist(k, false)).toBeCloseTo(w100 * k, 1);
      expect(dist(k, true)).toBeCloseTo(r100 * k, 1);
      expect(dist(k, true) / dist(k, false)).toBeCloseTo(r100 / w100, 2);
    }
  });
});
