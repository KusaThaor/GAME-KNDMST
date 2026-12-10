/**
 * GDD Trang 1 v0.4 §8 — phạt về lớp trễ (hàm thuần trên SaveState; nhóm B nối vào bước `late_return`).
 *
 * - Tích lũy ms chơi CHỦ ĐỘNG vào `save.late` theo khóa bước của lượt Trang hiện tại (`<day>/<step>#<lượt>`).
 *   Người gọi chỉ `tickLate` khi đang chơi thật: không menu/bảng, không khóa input (thoại/dàn cảnh), tab đang hiện.
 * - Mỗi kỳ tròn sau `grace_s` (mặc định mốc 60 s, 120 s…) trừ `penalty_per_min` Xu bằng `spendClamped` (chặn ở 0).
 * - `applied` = số kỳ đã xử lý → tải lại giữ ms + kỳ đã trừ, không trừ lặp. Chơi lại Trang = khóa mới, tính lại từ 0.
 * - Có xu bị trừ (`charged > 0`) thì người gọi phát `save_requested` một lần + đồng bộ HUD ví (`syncWalletView`).
 */
import type { SaveState } from '../core/save';
import { LATE_RETURN, type LateReturnConfig } from '../config/lateReturn';
import { playIndex, spendClamped, stepKey } from './rewards';

/** Dữ liệu cho HUD mục tiêu (`UiState.lateTimer`): giây còn tới lần trừ kế, tổng xu đã bị trừ (danh nghĩa) của bước. */
export interface LateView { next_s: number; lost: number }
export interface LateTick extends LateView { /** Xu thực trừ ở lần tick này (0 nếu chưa qua mốc hoặc ví đã 0). */ charged: number }

/** Khóa phạt của bước trong lượt Trang hiện tại. */
export function lateKey(save: SaveState, dayId: string, stepId: string): string {
  return `${stepKey(dayId, stepId)}#${playIndex(save, dayId)}`;
}

/** Số kỳ phạt đến hạn sau `ms` chơi chủ động. */
export function latePeriodsDue(ms: number, cfg: LateReturnConfig = LATE_RETURN): number {
  return Math.max(0, Math.floor((ms / 1000 - cfg.grace_s) / cfg.period_s));
}

export function lateView(save: SaveState, cfg: LateReturnConfig = LATE_RETURN): LateView | null {
  const l = save.late;
  if (!l) return null;
  const nextAt = (cfg.grace_s + (l.applied + 1) * cfg.period_s) * 1000;
  return { next_s: Math.max(0, Math.ceil((nextAt - l.ms) / 1000)), lost: l.applied * cfg.penalty_per_min };
}

/**
 * Bắt đầu (hoặc tiếp tục sau tải lại) tính phạt cho bước `late_return`. Cùng khóa thì giữ nguyên ms/kỳ đã trừ;
 * khóa khác (bước khác hoặc lượt Trang mới) thì bắt đầu lại từ 0.
 */
export function beginLate(save: SaveState, dayId: string, stepId: string, cfg: LateReturnConfig = LATE_RETURN): LateView {
  const key = lateKey(save, dayId, stepId);
  if (save.late?.step_key !== key) save.late = { step_key: key, ms: 0, applied: 0 };
  return lateView(save, cfg)!;
}

/**
 * Cộng `dtMs` thời gian chơi chủ động (bị chặn `max_tick_ms`/lần) rồi xử lý mọi kỳ mới đến hạn.
 * Gọi khi chưa `beginLate` (hoặc khác khóa) thì không làm gì và trả null.
 */
export function tickLate(save: SaveState, dayId: string, stepId: string, dtMs: number, cfg: LateReturnConfig = LATE_RETURN): LateTick | null {
  const l = save.late;
  if (!l || l.step_key !== lateKey(save, dayId, stepId)) return null;
  l.ms += Math.min(Math.max(0, dtMs), cfg.max_tick_ms);
  let charged = 0;
  const due = latePeriodsDue(l.ms, cfg);
  while (l.applied < due) {
    l.applied++;
    charged += spendClamped(save, cfg.penalty_per_min);
  }
  return { ...lateView(save, cfg)!, charged };
}

/**
 * Qua ngưỡng cửa lớp: người gọi ngừng `tickLate` và hoàn thành bước. Bản ghi được GIỮ (không xóa) để nếu tải lại
 * trước khi mốc hoàn thành kịp lưu, `beginLate` tiếp tục đúng ms/kỳ cũ thay vì tính lại từ 0. Trả tổng xu danh nghĩa đã trừ.
 */
export function endLate(save: SaveState, cfg: LateReturnConfig = LATE_RETURN): number {
  return (save.late?.applied ?? 0) * cfg.penalty_per_min;
}
