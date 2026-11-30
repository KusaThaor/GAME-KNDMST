/**
 * Phần tính toán thuần của chế độ chụp: khung ngắm, góc nhìn và màu.
 *
 * Nguyên tắc "thấy sao ra vậy" trên mọi thiết bị: ẢNH có góc nhìn dọc cố định (`photoFov`), còn camera đang hiện
 * trên màn hình được mở rộng ra sao cho vùng bên trong khung ngắm đúng bằng góc đó — điện thoại dọc hay màn
 * máy tính ngang đều chụp ra cùng một khung hình.
 */
import type { FilterOp } from '../config/photoMode';

export interface FrameSize { width: number; height: number }

/** Khung lớn nhất đúng tỉ lệ `aspect`, nằm GIỮA màn hình, chừa lề `inset` mỗi bên cho nút bấm. */
export function fitFrame(viewW: number, viewH: number, aspect: number, inset: { x: number; y: number }): FrameSize {
  const maxW = Math.max(1, viewW - inset.x * 2), maxH = Math.max(1, viewH - inset.y * 2);
  const width = Math.min(maxW, maxH * aspect);
  return { width: Math.max(1, width), height: Math.max(1, width / aspect) };
}

const MAX_LIVE_FOV = 150;

/** Góc nhìn dọc (độ) của camera đang hiện, để phần cao `frameH` giữa màn hình đúng bằng `photoFov`. */
export function liveFov(photoFov: number, viewH: number, frameH: number): number {
  const half = Math.tan((photoFov * Math.PI) / 360) * (Math.max(1, viewH) / Math.max(1, frameH));
  return Math.min(MAX_LIVE_FOV, (Math.atan(half) * 360) / Math.PI);
}

/** Chuỗi CSS `filter` để xem trước (phủ màu `tint` vẽ bằng một lớp riêng — xem `tintOf`). */
export function cssFilter(ops: readonly FilterOp[]): string {
  const parts = ops.filter((o) => o.op !== 'tint').map((o) => `${o.op}(${o.amount})`);
  return parts.length ? parts.join(' ') : 'none';
}

export function tintOf(ops: readonly FilterOp[]): { color: string; opacity: number } | null {
  const t = ops.find((o): o is Extract<FilterOp, { op: 'tint' }> => o.op === 'tint');
  return t ? { color: `rgb(${t.color.join(', ')})`, opacity: t.amount } : null;
}

type Matrix = [number, number, number, number, number, number, number, number, number];

/** Ma trận màu theo đặc tả CSS Filter Effects. */
function matrixOf(op: 'grayscale' | 'sepia' | 'saturate', a: number): Matrix {
  if (op === 'saturate') {
    return [0.213 + 0.787 * a, 0.715 - 0.715 * a, 0.072 - 0.072 * a,
      0.213 - 0.213 * a, 0.715 + 0.285 * a, 0.072 - 0.072 * a,
      0.213 - 0.213 * a, 0.715 - 0.715 * a, 0.072 + 0.928 * a];
  }
  const s = 1 - Math.min(1, Math.max(0, a));
  if (op === 'grayscale') {
    return [0.2126 + 0.7874 * s, 0.7152 - 0.7152 * s, 0.0722 - 0.0722 * s,
      0.2126 - 0.2126 * s, 0.7152 + 0.2848 * s, 0.0722 - 0.0722 * s,
      0.2126 - 0.2126 * s, 0.7152 - 0.7152 * s, 0.0722 + 0.9278 * s];
  }
  return [0.393 + 0.607 * s, 0.769 - 0.769 * s, 0.189 - 0.189 * s,
    0.349 - 0.349 * s, 0.686 + 0.314 * s, 0.168 - 0.168 * s,
    0.272 - 0.272 * s, 0.534 - 0.534 * s, 0.131 + 0.869 * s];
}

/**
 * Áp lần lượt các phép lọc lên điểm ảnh RGBA (mỗi bước tự chặn 0–255 như CSS).
 * Tính tay thay vì `ctx.filter` vì không phải trình duyệt nào cũng hỗ trợ `ctx.filter`.
 */
export function applyFilterOps(data: Uint8ClampedArray, ops: readonly FilterOp[]): void {
  for (const o of ops) {
    if (o.op === 'grayscale' || o.op === 'sepia' || o.op === 'saturate') {
      const m = matrixOf(o.op, o.amount);
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        data[i] = m[0] * r + m[1] * g + m[2] * b;
        data[i + 1] = m[3] * r + m[4] * g + m[5] * b;
        data[i + 2] = m[6] * r + m[7] * g + m[8] * b;
      }
      continue;
    }
    // các phép còn lại có dạng v·k + c trên từng kênh
    const k = o.op === 'tint' ? 1 - o.amount : o.amount;
    const c = o.op === 'tint' ? o.color.map((v) => v * o.amount) : o.op === 'contrast' ? [0, 0, 0].map(() => (0.5 - 0.5 * o.amount) * 255) : [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) {
      data[i] = data[i] * k + c[0];
      data[i + 1] = data[i + 1] * k + c[1];
      data[i + 2] = data[i + 2] * k + c[2];
    }
  }
}

/** Hạt phim: nhiễu sáng/tối ngẫu nhiên theo `seed` (cùng seed → cùng hạt). `amount` 0–1. */
export function addGrain(data: Uint8ClampedArray, amount: number, seed: number): void {
  if (!(amount > 0)) return;
  let s = (seed >>> 0) || 1;
  const span = 48 * Math.min(1, amount);
  for (let i = 0; i < data.length; i += 4) {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    const n = (s / 0xffffffff - 0.5) * span;
    data[i] += n; data[i + 1] += n; data[i + 2] += n;
  }
}
