/**
 * GDD Trang 1 v0.4 §12 "Bấm một lần để qua thoại, giữ và kéo để xoay" — phân loại tap / kéo / giữ / hủy (ca §15 13–14).
 */
import { describe, expect, it } from 'vitest';
import { POINTER_INPUT } from '../../src/config/camera';
import { classifyRelease, TapTracker } from '../../src/game/dialogueTap';
import { LookGestures } from '../../src/game/gestures';

const cfg = POINTER_INPUT;
const HOLD = cfg.tap_hold_ms;

describe('ngưỡng trong config', () => {
  it('giữ 250 ms (GDD đề xuất), ngưỡng dịch chuyển dùng chung với bộ nhận kéo xoay', () => {
    expect(HOLD).toBe(250);
    expect(cfg.drag_threshold_px.mouse).toBeGreaterThan(0);
    expect(cfg.drag_threshold_px.touch).toBeGreaterThanOrEqual(cfg.drag_threshold_px.mouse);
  });
});

describe('classifyRelease', () => {
  it('nhả nhanh tại chỗ = tap', () => {
    expect(classifyRelease({ kind: 'mouse', dragged: false, distancePx: 2, durationMs: 80 }, cfg)).toBe('tap');
    expect(classifyRelease({ kind: 'touch', dragged: false, distancePx: 6, durationMs: HOLD - 1 }, cfg)).toBe('tap');
  });
  it('giữ tại chỗ ≥ ngưỡng rồi nhả = hold (không qua thoại)', () => {
    expect(classifyRelease({ kind: 'touch', dragged: false, distancePx: 0, durationMs: HOLD }, cfg)).toBe('hold');
  });
  it('đã vượt ngưỡng dịch chuyển = drag, kể cả kéo về lại điểm đầu (distance 0)', () => {
    expect(classifyRelease({ kind: 'mouse', dragged: true, distancePx: 0, durationMs: 40 }, cfg)).toBe('drag');
    expect(classifyRelease({ kind: 'mouse', dragged: false, distancePx: cfg.drag_threshold_px.mouse, durationMs: 40 }, cfg)).toBe('drag');
  });
  it('ngưỡng cảm ứng lớn hơn chuột: 8 px là tap với ngón, là kéo với chuột', () => {
    expect(classifyRelease({ kind: 'touch', dragged: false, distancePx: 8, durationMs: 50 }, cfg)).toBe('tap');
    expect(classifyRelease({ kind: 'mouse', dragged: false, distancePx: 8, durationMs: 50 }, cfg)).toBe('drag');
  });
});

describe('TapTracker', () => {
  const T = 'line-1';
  it('một cú bấm đơn = đúng một tap', () => {
    const t = new TapTracker(cfg);
    t.down(1, 'mouse', 100, 100, 0, T, true);
    t.move(1, 102, 101);
    expect(t.up(1, 102, 101, 90, T)).toBe('tap');
    expect(t.up(1, 102, 101, 95, T)).toBeNull();               // nhả lặp không tính thêm
  });

  it('kéo quá ngưỡng rồi kéo về chỗ cũ trước khi nhả = drag (câu thoại giữ nguyên)', () => {
    const t = new TapTracker(cfg);
    t.down(1, 'mouse', 100, 100, 0, T, true);
    t.move(1, 140, 100);
    t.move(1, 100, 100);
    expect(t.up(1, 100, 100, 120, T)).toBe('drag');
  });

  it('giữ tại chỗ rồi nhả = hold', () => {
    const t = new TapTracker(cfg);
    t.down(7, 'touch', 50, 50, 1000, T, true);
    expect(t.up(7, 51, 50, 1000 + HOLD + 10, T)).toBe('hold');
  });

  it('pointercancel giữa chừng = không theo dõi nữa (nhả không tính)', () => {
    const t = new TapTracker(cfg);
    t.down(7, 'touch', 50, 50, 0, T, true);
    t.cancel(7);
    expect(t.up(7, 50, 50, 30, T)).toBeNull();
  });

  it('đổi lớp UI giữa lúc giữ (mã lớp khác) = cancel', () => {
    const t = new TapTracker(cfg);
    t.down(1, 'mouse', 0, 0, 0, 'line-1', true);
    expect(t.up(1, 0, 0, 50, 'line-2')).toBe('cancel');
    t.down(1, 'mouse', 0, 0, 0, 'line-2', true);
    expect(t.up(1, 0, 0, 50, null)).toBe('cancel');            // thoại đã đóng trước khi nhả
  });

  it('đa chạm: ngón thứ hai chạm khi ngón đầu đang giữ → cú đầu bị hủy, ngón hai không được theo dõi', () => {
    const t = new TapTracker(cfg);
    t.down(1, 'touch', 0, 0, 0, T, true);
    t.down(2, 'touch', 80, 0, 10, T, false);
    expect(t.up(2, 80, 0, 40, T)).toBeNull();
    expect(t.up(1, 0, 0, 50, T)).toBe('cancel');
  });

  it('cuộn / mất focus giữa lúc giữ (poison) → nhả là cancel', () => {
    const t = new TapTracker(cfg);
    t.down(1, 'mouse', 0, 0, 0, T, true);
    t.poison();
    expect(t.up(1, 0, 0, 30, T)).toBe('cancel');
  });

  it('ngón ma (mất pointerup): ngón đầu tiên mới chạm thì bỏ cú cũ, theo dõi cú mới', () => {
    const t = new TapTracker(cfg);
    t.down(3, 'touch', 0, 0, 0, T, true);
    t.down(4, 'touch', 10, 10, 500, T, true);                 // isPrimary: mọi ngón cũ đã rời
    expect(t.up(4, 10, 10, 560, T)).toBe('tap');
    expect(t.up(3, 0, 0, 600, T)).toBeNull();
  });

  it('chạm liên tiếp: mỗi lần chạm đúng một lượt (ca 04)', () => {
    const t = new TapTracker(cfg);
    let taps = 0;
    for (let i = 0; i < 5; i++) {
      t.down(10 + i, 'touch', 200, 200, i * 120, T, true);
      if (t.up(10 + i, 201, 199, i * 120 + 60, T) === 'tap') taps++;
    }
    expect(taps).toBe(5);
  });
});

describe('cùng ngưỡng với bộ nhận kéo xoay (LookGestures)', () => {
  it('cú nào TapTracker coi là kéo thì LookGestures cũng đã bắt đầu xoay — không có cú vừa qua thoại vừa xoay', () => {
    for (const kind of ['mouse', 'touch'] as const) {
      for (let d = 0; d <= 30; d++) {
        const g = new LookGestures(cfg);
        const t = new TapTracker(cfg);
        g.down(1, kind, 0, 0);
        t.down(1, kind, 0, 0, 0, 'x', true);
        g.move(1, d, 0); t.move(1, d, 0);
        const r = t.up(1, d, 0, 50, 'x');
        expect(r === 'drag', `${kind} ${d}px`).toBe(g.isDragging(1));
      }
    }
  });
});
