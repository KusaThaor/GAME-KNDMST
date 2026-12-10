/**
 * Cú bấm/chạm đơn để qua thoại trên phần tử giao diện (ô thoại, khối lời dẫn, vùng đọc trống của sổ/hộp) —
 * GDD Trang 1 v0.4 §12. Cùng luật với vùng cảnh 3D (input.ts), phân loại bằng game/dialogueTap.ts:
 *   nhả trong ngưỡng dịch chuyển + trước `tap_hold_ms` → `onTap` đúng một lần; kéo / giữ lâu / pointercancel (cuộn) → bỏ;
 *   lớp đổi giữa lúc giữ (`token` khác) → bỏ. Cú `click` trình duyệt bắn theo sau bị bỏ (kẻo xuyên xuống nút vừa hiện).
 *   `element.click()` / bấm phím trên phần tử (click không có pointerdown trước) vẫn chạy `onTap` như cũ (bot, trợ năng).
 *
 * Dùng: `<div {...useAdvanceTap(a.tapAdvance, { token })}>`. `ignoreInteractive` = bấm trên nút/ô nhập trong vùng thì
 * để nút làm việc của nó (vùng đọc trống của bảng).
 */
import { useRef } from 'preact/hooks';
import { POINTER_INPUT } from '../../config/camera';
import { TapTracker, type TapKind } from '../../game/dialogueTap';
import { GHOST_CLICK_MS, swallowGhostClick } from '../../game/ghostClick';

/** Phần tử tự có việc khi bấm: không tính là vùng đọc trống. */
const INTERACTIVE = 'button, a[href], input, textarea, select, label, summary, [role="button"], [role="tab"], [contenteditable="true"], [data-act]';

export interface AdvanceTapOptions {
  /** false = không nhận (vd. không có thoại). Mặc định true. */
  enabled?: boolean;
  /** Mã lớp lúc nhấn (câu thoại đang hiện); lúc nhả khác → bỏ. */
  token?: unknown;
  /** Bỏ qua cú nhấn bắt đầu trên nút/ô nhập bên trong vùng (vùng đọc trống của bảng). */
  ignoreInteractive?: boolean;
}

export interface AdvanceTapHandlers {
  onPointerDown(e: PointerEvent): void;
  onPointerMove(e: PointerEvent): void;
  onPointerUp(e: PointerEvent): void;
  onPointerCancel(e: PointerEvent): void;
  onClick(e: MouseEvent): void;
}

const kindOf = (e: PointerEvent): TapKind => (e.pointerType === 'touch' ? 'touch' : e.pointerType === 'pen' ? 'pen' : 'mouse');
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Nhấn bắt đầu trên nút/ô nhập nằm TRONG vùng (không tính chính vùng). */
export function startsOnInteractive(target: EventTarget | null, zone: EventTarget | null): boolean {
  const el = target as Element | null;
  if (!el || typeof el.closest !== 'function') return false;
  const hit = el.closest(INTERACTIVE);
  return !!hit && hit !== zone && !!(zone as Element | null)?.contains?.(hit);
}

export function useAdvanceTap(onTap: () => void, opts: AdvanceTapOptions = {}): AdvanceTapHandlers {
  const tracker = useRef<TapTracker | null>(null);
  if (!tracker.current) tracker.current = new TapTracker(POINTER_INPUT);
  const lastRelease = useRef(-Infinity);
  const live = useRef({ onTap, opts });
  live.current = { onTap, opts };
  const enabled = () => live.current.opts.enabled !== false;
  const skip = (e: Event) => !!live.current.opts.ignoreInteractive && startsOnInteractive(e.target, e.currentTarget);

  return {
    onPointerDown(e) {
      if (!enabled() || skip(e) || (e.pointerType === 'mouse' && e.button !== 0)) return;
      tracker.current!.down(e.pointerId, kindOf(e), e.clientX, e.clientY, now(), live.current.opts.token, e.pointerType === 'mouse' || e.isPrimary);
    },
    onPointerMove(e) { tracker.current!.move(e.pointerId, e.clientX, e.clientY); },
    onPointerUp(e) {
      const r = tracker.current!.up(e.pointerId, e.clientX, e.clientY, now(), live.current.opts.token);
      if (r === null) return;
      lastRelease.current = now();
      if (e.pointerType !== 'mouse') swallowGhostClick();
      if (r === 'tap' && enabled()) live.current.onTap();
    },
    onPointerCancel(e) { tracker.current!.cancel(e.pointerId); },
    onClick(e) {
      // click ăn theo một lần nhả đã xử lý (tap/kéo/giữ) → bỏ; click "trần" (element.click(), phím) → qua thoại
      if (now() - lastRelease.current < GHOST_CLICK_MS) { lastRelease.current = -Infinity; e.stopPropagation(); return; }
      if (!enabled() || skip(e)) return;
      e.stopPropagation();
      live.current.onTap();
    },
  };
}
