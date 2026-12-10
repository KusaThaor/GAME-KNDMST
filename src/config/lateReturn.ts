/**
 * GDD Trang 1 v0.4 §8 — phạt về lớp trễ. Chủ dự án chốt: −10 Xu mỗi phút tròn thời gian chơi chủ động,
 * mốc đầu ở 60 s, mốc sau 120 s… (grace_s = 0). Chỉnh sau playtest ở đây, không viết cứng trong code.
 */
export interface LateReturnConfig {
  /** Giây miễn phạt trước khi bắt đầu đếm phút (0 = mốc đầu ở 60 s). */
  grace_s: number;
  /** Độ dài một kỳ phạt (giây). */
  period_s: number;
  /** Xu Kỷ Niệm trừ mỗi kỳ (chặn ở 0). */
  penalty_per_min: number;
  /** Mỗi lần tick cộng tối đa chừng này ms (khung hình bị treo / vừa mở lại tab không nhảy cóc). */
  max_tick_ms: number;
}

export const LATE_RETURN: LateReturnConfig = {
  grace_s: 0,
  period_s: 60,
  penalty_per_min: 10,
  max_tick_ms: 250,
};
