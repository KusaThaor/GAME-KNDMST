/**
 * Ô "nhìn từ ống kính" khi đang chạy vào khung: quyết định LÚC NÀO vẽ và vẽ vào đâu. Vẽ thế nào là việc của view.ts.
 * Cảnh phải dựng thêm một lần cho mỗi lần vẽ ô, nên vẽ thưa hơn cảnh chính (config/photoMode.ts → tripod.pip):
 * không quá `hz` lần/giây VÀ không quá một lần mỗi `minFrames` khung — máy chậm hơn `hz` thì chặn thứ hai mới có tác dụng.
 */
export function createTripodPip<S>(deps: {
  /** Có gì để chiếu không (null = ô đang ẩn). */
  shot: () => S | null;
  draw: (shot: S, canvas: HTMLCanvasElement) => void;
  /** Số lần vẽ tối đa mỗi giây. */
  hz: () => number;
  minFrames: number;
}) {
  let canvas: HTMLCanvasElement | null = null;
  let wait = 0, skipped = 0;
  const reset = () => { wait = 0; skipped = deps.minFrames; };   // vừa hiện là vẽ ngay
  reset();
  return {
    setCanvas(next: HTMLCanvasElement | null) { canvas = next; reset(); },
    /** Gọi mỗi khung hình, TRƯỚC khi vẽ cảnh chính (hình chính vẽ đè lên góc vừa mượn). */
    tick(dt: number) {
      const shot = canvas ? deps.shot() : null;
      if (!shot) { reset(); return; }
      wait -= dt;
      skipped++;
      if (wait > 1e-6 || skipped < deps.minFrames) return;
      wait = Math.max(0, wait + 1 / deps.hz());                // giữ đúng nhịp trung bình, không dồn bù khi máy chậm
      skipped = 0;
      deps.draw(shot, canvas!);
    },
  };
}
