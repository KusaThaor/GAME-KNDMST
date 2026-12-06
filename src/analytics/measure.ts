/**
 * Cửa duy nhất để giao diện báo số đếm của kỳ đo: `measure.area()`, `measure.open()`, `measure.step()`.
 * Nơi nhận thật (Tracker) gắn vào bằng `bindMeasure` lúc game khởi động; chưa gắn thì các lệnh không làm gì (test, trang lab).
 * Mã khu vực: shared/metrics.ts AREA_DEFS. Mã lạ bị bỏ và báo ở console.
 */
import { AREA_CODES, type StepId } from '../../shared/metrics';

export interface MeasureSink {
  step(id: StepId): void;
  area(code: string, d: { n?: number; s?: number }): void;
}

let sink: MeasureSink | null = null;
export function bindMeasure(s: MeasureSink | null): void { sink = s; }

const DWELL_IDLE_MS = 60_000, DWELL_TICK_MS = 5_000, INPUT_THROTTLE_MS = 1_000;
const INPUTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;

function area(code: string, d: { n?: number; s?: number } = { n: 1 }): void {
  if (!AREA_CODES.has(code)) { console.warn(`[measure] mã khu vực lạ: ${code}`); return; }
  sink?.area(code, d);
}

/**
 * Đếm 1 lượt mở và bấm giờ xem: ngừng khi ẩn tab hoặc 60 giây không thao tác.
 * Trả về hàm đóng; gọi nhiều lần cũng chỉ tính một lần.
 */
function open(code: string): () => void {
  area(code, { n: 1 });
  let last = performance.now(), lastInput = last, visible = document.visibilityState === 'visible', closed = false;
  const tick = () => {
    const now = performance.now();
    const until = Math.min(now, lastInput + DWELL_IDLE_MS);
    if (visible && until > last) area(code, { s: (until - last) / 1000 });
    last = now;
  };
  // pointermove bắn dày: chỉ ghi mốc thao tác khi đã quá 1 giây
  const onInput = () => {
    if (performance.now() - lastInput < INPUT_THROTTLE_MS) return;
    tick();
    lastInput = performance.now();
  };
  const onVisible = () => {
    tick();
    visible = document.visibilityState === 'visible';
    if (visible) lastInput = performance.now();
  };
  const timer = setInterval(tick, DWELL_TICK_MS);
  for (const e of INPUTS) window.addEventListener(e, onInput, { passive: true, capture: true });
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    if (closed) return;
    closed = true;
    tick();
    clearInterval(timer);
    for (const e of INPUTS) window.removeEventListener(e, onInput, { capture: true });
    document.removeEventListener('visibilitychange', onVisible);
  };
}

export const measure = { step: (id: StepId): void => sink?.step(id), area, open };
