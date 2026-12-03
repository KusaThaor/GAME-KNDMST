/** Đồng hồ khung hình: không mất thời gian khi giao diện đổi liên tục, không bao giờ ra bước âm. */
import { describe, expect, it } from 'vitest';
import { FrameClock, MAX_FRAME_DT } from '../../src/game/frameClock';

describe('FrameClock', () => {
  it('giao diện đổi giữa các khung (vẫn đang vẽ) không làm mất thời gian', () => {
    const c = new FrameClock(1000);
    let total = 0;
    for (let i = 1; i <= 60; i++) {
      // ui.set ngay trước mỗi khung: gọi setPaused(false) khi vốn đang chạy
      expect(c.setPaused(false, 1000 + i * 16 - 1)).toBe(false);
      total += c.tick(1000 + i * 16).dt;
    }
    expect(total).toBeCloseTo(0.96, 6);
  });

  it('mốc rAF đứng trước performance.now() của lần chuyển sang chạy → bước 0, không âm, khung sau không bù thừa', () => {
    const c = new FrameClock(0);
    c.setPaused(true, 10);
    c.setPaused(false, 105);
    expect(c.tick(100)).toEqual({ raw: 0, dt: 0 });
    expect(c.tick(121).dt).toBeCloseTo(0.016, 6);
  });

  it('chuyển thật từ ngừng sang chạy thì bỏ khoảng đã ngừng', () => {
    const c = new FrameClock(0);
    expect(c.setPaused(true, 0)).toBe(true);
    expect(c.paused).toBe(true);
    expect(c.setPaused(false, 5000)).toBe(true);
    expect(c.tick(5016).dt).toBeCloseTo(0.016, 6);
  });

  it('giữ trần bước cũ; thời gian thật không bị cắt (để tính FPS)', () => {
    const c = new FrameClock(0);
    expect(c.tick(900)).toEqual({ raw: 0.9, dt: MAX_FRAME_DT });
    expect(MAX_FRAME_DT).toBe(0.1);
  });
});
