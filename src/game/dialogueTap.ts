/**
 * Phân loại cú bấm/chạm khi thoại đang chờ (GDD Trang 1 v0.4 §12 "Bấm một lần để qua thoại, giữ và kéo để xoay").
 * Logic thuần, không đụng DOM — input.ts (vùng cảnh 3D) và useAdvanceTap (ô thoại, vùng đọc trống) dùng chung.
 *
 *  - Bắt đầu theo dõi lúc nhấn xuống, phân loại trước khi xử lý nhả.
 *  - Nhả trong ngưỡng dịch chuyển và trước `tap_hold_ms` = 'tap' → qua đúng một lượt thoại.
 *  - Đã vượt ngưỡng dịch chuyển (kể cả kéo về lại điểm đầu) = 'drag' → chỉ xoay camera.
 *  - Giữ tại chỗ ≥ `tap_hold_ms` rồi nhả = 'hold' → không làm gì.
 *  - pointercancel, mất focus, đổi lớp UI giữa chừng (mã lớp khác lúc nhấn), thêm ngón thứ hai, cuộn = 'cancel'.
 */
import type { PointerInputConfig } from '../config/camera';

export type TapKind = 'mouse' | 'touch' | 'pen';
export type TapOutcome = 'tap' | 'drag' | 'hold' | 'cancel';
export type TapConfig = Pick<PointerInputConfig, 'drag_threshold_px' | 'tap_hold_ms'>;

/** Sự kiện cho lớp đang hiện chặn một cú chạm qua thoại (vd. lời dẫn đang gõ chữ → chỉ hiện đủ câu). */
export const ADVANCE_TAP_EVENT = 'vku:advance-tap';

/** Báo một cú chạm qua thoại; trả false nếu có lớp đã dùng cú chạm này (gọi preventDefault). */
export function announceAdvanceTap(): boolean {
  if (typeof window === 'undefined') return true;
  return window.dispatchEvent(new CustomEvent(ADVANCE_TAP_EVENT, { cancelable: true }));
}

export const tapThreshold = (kind: TapKind, cfg: TapConfig) => (kind === 'mouse' ? cfg.drag_threshold_px.mouse : cfg.drag_threshold_px.touch);

/** Phân loại một lần nhả (hàm thuần). `dragged` = đã từng vượt ngưỡng trong lúc giữ. */
export function classifyRelease(p: { kind: TapKind; dragged: boolean; distancePx: number; durationMs: number }, cfg: TapConfig): Exclude<TapOutcome, 'cancel'> {
  if (p.dragged || p.distancePx >= tapThreshold(p.kind, cfg)) return 'drag';
  if (p.durationMs >= cfg.tap_hold_ms) return 'hold';
  return 'tap';
}

interface Press { id: number; kind: TapKind; sx: number; sy: number; t0: number; token: unknown; dragged: boolean; cancelled: boolean }

/**
 * Theo dõi MỘT cú nhấn để qua thoại. Ngón/chuột thứ hai nhấn xuống khi đang giữ → hủy cú đang theo dõi (đa chạm đi luồng riêng).
 * `token` = mã lớp UI lúc nhấn (thoại đang hiện); lúc nhả mã khác → 'cancel'.
 */
export class TapTracker {
  private press: Press | null = null;
  constructor(private cfg: TapConfig) {}

  get active(): number | null { return this.press && !this.press.cancelled ? this.press.id : null; }
  /** Đang giữ một cú nhấn (kể cả đã bị hủy, chờ nhả). */
  get holding(): boolean { return this.press !== null; }

  /**
   * Nhấn xuống. `first` = ngón đầu tiên đang chạm màn hình (isPrimary): cú cũ còn ghi là ngón ma (mất `pointerup`) → bỏ.
   * Cùng pointerId nhấn lại (chuột mất `pointerup`) → bắt đầu cú mới.
   */
  down(id: number, kind: TapKind, x: number, y: number, t: number, token: unknown, first = false): void {
    if (this.press && this.press.id !== id && !first) {   // ngón thứ hai: chụm/đa chạm → không phải cú chạm đơn
      this.press.cancelled = true;
      return;
    }
    this.press = { id, kind, sx: x, sy: y, t0: t, token, dragged: false, cancelled: false };
  }

  move(id: number, x: number, y: number): void {
    const p = this.press;
    if (!p || p.id !== id || p.dragged) return;
    if (Math.hypot(x - p.sx, y - p.sy) >= tapThreshold(p.kind, this.cfg)) p.dragged = true;
  }

  /** null = pointer này không được theo dõi. */
  up(id: number, x: number, y: number, t: number, token: unknown): TapOutcome | null {
    const p = this.press;
    if (!p || p.id !== id) return null;
    this.press = null;
    if (p.cancelled || p.token !== token) return 'cancel';
    return classifyRelease({ kind: p.kind, dragged: p.dragged, distancePx: Math.hypot(x - p.sx, y - p.sy), durationMs: t - p.t0 }, this.cfg);
  }

  /** Hủy cú đang giữ (pointercancel của chính nó → bỏ hẳn; cuộn/mất focus/lớp đổi → đánh dấu, nhả sẽ là 'cancel'). */
  cancel(id?: number): void {
    if (!this.press) return;
    if (id === undefined || this.press.id === id) this.press = null;
  }

  /** Đánh dấu hủy nhưng vẫn chờ nhả (để nhả không bị coi là click thường). */
  poison(): void { if (this.press) this.press.cancelled = true; }
}
