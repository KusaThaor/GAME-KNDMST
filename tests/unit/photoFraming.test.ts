import { describe, expect, it } from 'vitest';
import { PHOTO_FILTERS, PHOTO_RATIOS } from '../../src/config/photoMode';
import { addGrain, applyFilterOps, cssFilter, fitFrame, liveFov, tintOf } from '../../src/systems/photoFraming';

const rad = (d: number) => (d * Math.PI) / 180;
const px = (...v: number[]) => new Uint8ClampedArray(v);

describe('khung ngắm', () => {
  const screens: [number, number][] = [[1280, 720], [390, 844], [844, 390], [360, 640], [768, 1024]];

  it('khung nằm trong màn hình, đúng tỉ lệ, trên mọi cỡ máy', () => {
    for (const [w, h] of screens) for (const r of PHOTO_RATIOS) {
      const f = fitFrame(w, h, r.aspect, { x: 12, y: 60 });
      expect(f.width).toBeLessThanOrEqual(w - 24 + 0.5);
      expect(f.height).toBeLessThanOrEqual(h - 120 + 0.5);
      expect(f.width / f.height).toBeCloseTo(r.aspect, 1);
      expect(f.width).toBeGreaterThan(100);
    }
  });

  it('màn hình tí hon hoặc chưa có kích thước vẫn trả khung dương', () => {
    const f = fitFrame(0, 0, 4 / 3, { x: 40, y: 40 });
    expect(f.width).toBeGreaterThan(0);
    expect(f.height).toBeGreaterThan(0);
  });

  it('góc nhìn camera sống cho ra đúng góc nhìn của ảnh bên trong khung', () => {
    for (const [viewH, frameH] of [[844, 275], [720, 600], [390, 310]]) {
      const live = liveFov(50, viewH, frameH);
      const inside = 2 * Math.atan(Math.tan(rad(live) / 2) * (frameH / viewH));
      expect(inside).toBeCloseTo(rad(50), 5);
    }
  });

  it('khung quá thấp so với màn hình: góc nhìn bị chặn ở mức an toàn', () => {
    expect(liveFov(68, 2000, 50)).toBeLessThanOrEqual(150);
  });
});

describe('bộ lọc màu', () => {
  const ops = (id: string) => PHOTO_FILTERS.find((f) => f.id === id)!.ops;

  it('"Gốc" không đổi điểm ảnh và không đặt CSS filter', () => {
    const d = px(10, 120, 240, 255);
    applyFilterOps(d, ops('standard'));
    expect([...d]).toEqual([10, 120, 240, 255]);
    expect(cssFilter(ops('standard'))).toBe('none');
    expect(tintOf(ops('standard'))).toBeNull();
  });

  it('đen trắng: ba kênh bằng nhau, giữ alpha', () => {
    const d = px(200, 40, 90, 255, 5, 250, 5, 128);
    applyFilterOps(d, ops('bw'));
    expect(d[0]).toBe(d[1]);
    expect(d[1]).toBe(d[2]);
    expect(d[4]).toBe(d[6]);
    expect(d[7]).toBe(128);
  });

  it('phủ màu: v·(1−a) + màu·a', () => {
    const d = px(100, 100, 100, 255);
    applyFilterOps(d, [{ op: 'tint', color: [200, 0, 100], amount: 0.5 }]);
    expect([...d]).toEqual([150, 50, 100, 255]);
  });

  it('CSS xem trước dùng đúng các phép lọc, phủ màu tách riêng', () => {
    expect(cssFilter(ops('warm'))).toBe('sepia(0.18) saturate(1.2) brightness(1.04)');
    expect(tintOf(ops('warm'))).toEqual({ color: 'rgb(255, 179, 71)', opacity: 0.1 });
  });

  it('xanh mát nghiêng xanh, nắng vàng nghiêng ấm', () => {
    const a = px(128, 128, 128, 255), b = px(128, 128, 128, 255);
    applyFilterOps(a, ops('cool'));
    applyFilterOps(b, ops('warm'));
    expect(a[2]).toBeGreaterThan(a[0]);
    expect(b[0]).toBeGreaterThan(b[2]);
  });

  it('hạt phim lặp lại được theo seed và mức 0 thì không đổi', () => {
    const base = () => new Uint8ClampedArray(64).fill(128);
    const a = base(), b = base(), c = base();
    addGrain(a, 0.5, 7); addGrain(b, 0.5, 7); addGrain(c, 0, 7);
    expect([...a]).toEqual([...b]);
    expect([...a]).not.toEqual([...base()]);
    expect([...c]).toEqual([...base()]);
  });
});
