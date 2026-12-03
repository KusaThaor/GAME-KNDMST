import type { HiDpiCanvas } from './canvasStage';
import type { MinigameLoop } from './loopLifecycle';

export interface Pt { x: number; y: number }

export interface PointerDragOpts {
  /** Vừa nhấn/chạm. Trả `false` nếu không trúng gì: ngón này bị bỏ qua, ngón khác vẫn bắt đầu được. */
  down(p: Pt, e: PointerEvent): boolean | void;
  move?(p: Pt, e: PointerEvent): void;
  /** Nhấc tay / thả chuột thật sự → được chốt thao tác (đặt món, phóng thuyền…). */
  up?(p: Pt, e: PointerEvent): void;
  /** Hệ thống giành mất cử chỉ (thông báo, vuốt mép màn, mất capture) → chỉ hoàn tác, KHÔNG chốt thao tác. */
  cancel?(): void;
  /** Con trỏ di trên khung khi không giữ gì (chuột rê qua). */
  hover?(p: Pt, e: PointerEvent): void;
}

export interface PointerDrag {
  readonly active: boolean;
  /** Bỏ ngón đang giữ mà không gọi `up`/`cancel` (trò tự dọn, vd. trong `onPause`). */
  release(): void;
}

/**
 * Một ngón cho một lần kéo: nhớ `pointerId` của lần nhấn đầu, mọi ngón khác chạm thêm / nhấc lên đều không ảnh hưởng.
 * Có `setPointerCapture` nên kéo ra ngoài khung vẫn nhận; `pointercancel` và `lostpointercapture` đi vào `cancel`.
 */
export function trackPointer(loop: MinigameLoop, stage: Pick<HiDpiCanvas, 'canvas' | 'toLocal'>, opts: PointerDragOpts): PointerDrag {
  const { canvas, toLocal } = stage;
  let held: { id: number } | null = null;
  const mine = (e: PointerEvent) => held !== null && held.id === e.pointerId;

  loop.on(canvas, 'pointerdown', (e) => {
    if (e.button !== 0 || loop.paused || held) return;
    held = { id: e.pointerId };                                       // gán trước: `down` có thể tự gọi release()
    if (opts.down(toLocal(e), e) === false) { held = null; return; }
    e.preventDefault();
    if (held) try { canvas.setPointerCapture(e.pointerId); } catch { /* con trỏ đã nhấc */ }
  });
  loop.on(canvas, 'pointermove', (e) => {
    if (loop.paused) return;
    if (mine(e)) opts.move?.(toLocal(e), e);
    else if (!held) opts.hover?.(toLocal(e), e);
  });
  loop.on(canvas, 'pointerup', (e) => {
    if (!mine(e)) return;
    held = null;
    if (!loop.paused) opts.up?.(toLocal(e), e);
  });
  const lost = (e: PointerEvent) => {                                 // sau `pointerup` trình duyệt cũng bắn lostpointercapture: lúc đó `held` đã null
    if (!mine(e)) return;
    held = null;
    opts.cancel?.();
  };
  loop.on(canvas, 'pointercancel', lost);
  loop.on(canvas, 'lostpointercapture', lost);

  return {
    get active() { return held !== null; },
    release() {
      const h = held;
      held = null;
      if (h) try { canvas.releasePointerCapture(h.id); } catch { /* đã mất capture */ }
    },
  };
}

/** Nửa cạnh vùng chạm ngón tay (px màn hình): 48 px, hơn chuẩn 44 một chút vì đầu ngón hay lệch. */
const TOUCH_HALF_CSS = 24;

/** Nửa cạnh vùng chạm tối thiểu đổi sang px logic của khung; chuột = 0 (giữ đúng hình vẽ như trước). */
export function touchReach(stage: Pick<HiDpiCanvas, 'canvas' | 'width'>, e: Pick<PointerEvent, 'pointerType'>): number {
  if (e.pointerType !== 'touch') return 0;
  const shown = stage.canvas.getBoundingClientRect().width;
  return shown > 0 ? (TOUCH_HALF_CSS * stage.width) / shown : TOUCH_HALF_CSS;
}

/**
 * Món được chạm. Trúng hình → món nằm trên cùng (cuối danh sách). Không trúng hình nào thì lấy món gần nhất
 * mà ngón tay còn nằm trong ô chạm `reach` quanh tâm nó; `reach = 0` (chuột) → chỉ tính trúng hình.
 */
export function pickNearest<T>(items: readonly T[], p: Pt, box: (it: T) => { x: number; y: number; w: number; h: number }, reach = 0): T | undefined {
  let best: T | undefined, bestD = Infinity;
  for (const it of [...items].reverse()) {
    const b = box(it), dx = Math.abs(p.x - b.x), dy = Math.abs(p.y - b.y);
    const ex = dx - b.w / 2, ey = dy - b.h / 2;
    if (ex <= 0 && ey <= 0) return it;
    if (dx > Math.max(b.w / 2, reach) || dy > Math.max(b.h / 2, reach)) continue;
    const d = Math.hypot(Math.max(0, ex), Math.max(0, ey));
    if (d < bestD) { best = it; bestD = d; }
  }
  return best;
}
