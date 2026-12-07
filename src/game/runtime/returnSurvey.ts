import type { SaveState } from '../../core/save';

/** Hỏi lại người bỏ dở khi quay lại (khảo sát 07/12): cờ đã hỏi, mốc lần cuối thấy người chơi (ms epoch, số trong flags). */
export const RETURN_ASKED_FLAG = 'feedback.return_asked';
export const LAST_SEEN_FLAG = 'measure.last_seen_ms';
export const RETURN_GAP_MS = 30 * 60_000;
/** Ghi mốc "lần cuối thấy" không dày hơn mức này (ms). */
export const LAST_SEEN_THROTTLE_MS = 60_000;

/** Số thứ tự (từ 1) của Trang xa nhất đã tới (đang chơi hoặc xong); 0 = chưa vào Trang nào. */
export function furthestPage(save: SaveState, pageIds: readonly string[]): number {
  let far = 0;
  pageIds.forEach((id, i) => {
    const st = save.days[id]?.state;
    if (st === 'completed' || st === 'in_progress' || save.current.memory_day_id === id) far = i + 1;
  });
  return far;
}

/**
 * Đủ điều kiện hỏi lại: chưa xong bản thử, chưa gửi phiếu thoát, chưa hỏi lần nào, đã xong ≥ 1 Trang,
 * và lần cuối thấy người chơi cách đây ≥ 30 phút (chưa có mốc = chưa từng đo → không hỏi).
 */
export function shouldAskReturn(save: SaveState, now: number, exitSent: boolean, pageIds: readonly string[]): boolean {
  if (save.public_demo_done || exitSent || save.flags[RETURN_ASKED_FLAG]) return false;
  if (!pageIds.some((id) => save.days[id]?.state === 'completed')) return false;
  const last = save.flags[LAST_SEEN_FLAG];
  return typeof last === 'number' && Number.isFinite(last) && now - last >= RETURN_GAP_MS;
}
