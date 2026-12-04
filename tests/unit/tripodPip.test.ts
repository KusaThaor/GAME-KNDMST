/** Ô ống kính vẽ thưa hơn cảnh chính — đây là chỗ giữ cho FPS không tụt khi đang đếm giờ. */
import { describe, expect, it } from 'vitest';
import { createTripodPip } from '../../src/game/tripodPip';

const setup = (hz = 10) => {
  let shot: { id: number } | null = { id: 1 };
  let drawn = 0;
  const pip = createTripodPip({ shot: () => shot, draw: () => { drawn++; }, hz: () => hz, minFrames: 3 });
  const canvas = {} as HTMLCanvasElement;
  /** Chạy `seconds` giây ở 60 khung/giây, trả số lần đã vẽ trong đoạn đó. */
  const run = (seconds: number) => {
    const before = drawn;
    for (let i = 0; i < Math.round(seconds * 60); i++) pip.tick(1 / 60);
    return drawn - before;
  };
  return { pip, canvas, run, drop: () => { shot = null; }, back: () => { shot = { id: 2 }; }, count: () => drawn };
};

describe('nhịp vẽ ô ống kính', () => {
  it('cảnh 60 khung/giây nhưng ô nhỏ chỉ vẽ đúng số lần đã đặt', () => {
    const s = setup(10);
    s.pip.setCanvas(s.canvas);
    const n = s.run(3);
    expect(n).toBeGreaterThanOrEqual(28);
    expect(n).toBeLessThanOrEqual(31);
  });

  it('vừa hiện là vẽ ngay khung đầu, không để ô đen một nhịp', () => {
    const s = setup(10);
    s.pip.setCanvas(s.canvas);
    s.pip.tick(1 / 60);
    expect(s.count()).toBe(1);
    s.drop(); s.run(0.5); s.back();
    s.pip.tick(1 / 60);
    expect(s.count()).toBe(2);
  });

  it('chưa có khung vẽ hoặc không có gì để chụp thì không tốn lần vẽ nào', () => {
    const s = setup();
    expect(s.run(1)).toBe(0);
    s.pip.setCanvas(s.canvas);
    s.drop();
    expect(s.run(1)).toBe(0);
    s.back();
    s.pip.setCanvas(null);
    expect(s.run(1)).toBe(0);
  });

  it('máy chậm (5 khung/giây) cũng chỉ vẽ mỗi 3 khung một lần — ô nhỏ không được ăn quá nửa sức máy', () => {
    const s = setup(15);
    s.pip.setCanvas(s.canvas);
    for (let i = 0; i < 30; i++) s.pip.tick(0.2);
    expect(s.count()).toBe(10);
  });
});
