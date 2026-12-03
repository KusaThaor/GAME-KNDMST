/** Một bước dài nhất (giây): máy quá yếu thì game chậm lại, không nhảy cóc. */
export const MAX_FRAME_DT = 0.1;

/**
 * Đồng hồ khung hình của vòng lặp game. Mốc `last` CHỈ được đặt lại khi chuyển thật từ "ngừng vẽ" sang "vẽ":
 * đặt lại ở mỗi lần giao diện đổi làm mất khoảng thời gian đã trôi trong khung đó (nhân vật đi giật), và vì mốc giờ
 * rAF đứng trước `performance.now()` nên khung kế còn ra bước âm.
 */
export class FrameClock {
  private last: number;
  private isPaused = false;
  constructor(now: number) { this.last = now; }

  get paused(): boolean { return this.isPaused; }

  /** Trả về true nếu trạng thái thật sự đổi. */
  setPaused(paused: boolean, now: number): boolean {
    if (paused === this.isPaused) return false;
    this.isPaused = paused;
    if (!paused) this.last = now;
    return true;
  }

  /** `raw` = thời gian thật (để tính FPS), `dt` = bước dùng cho game; cả hai không bao giờ âm (giây). */
  tick(now: number): { raw: number; dt: number } {
    const raw = Math.max(0, (now - this.last) / 1000);
    this.last = Math.max(this.last, now);
    return { raw, dt: Math.min(raw, MAX_FRAME_DT) };
  }
}
