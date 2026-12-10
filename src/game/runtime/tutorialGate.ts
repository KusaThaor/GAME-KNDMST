/**
 * GDD Trang 1 v0.4 §5 — hướng dẫn di chuyển chỉ hiện MỘT lần theo hồ sơ (cờ `tut.move_done`, đồng bộ cloud theo tài khoản).
 * Save cũ đã qua cảnh mở đầu (đã xong Trang nào, hoặc đã đi qua s01 theo luồng v0.4) coi như đã xem.
 */
import type { SaveState } from '../../core/save';

export const MOVE_TUTORIAL_FLAG = 'tut.move_done';
/** Cờ do bước setFlag s01a của Trang 1 đặt: save này đã đi qua cuộc gặp Đức (cũng dùng để phân biệt id bước cũ khi reconcile). */
export const T1_FLOW_FLAG = 'm1.t1_flow';

export function shouldShowMoveTutorial(save: SaveState, isReplay: boolean): boolean {
  if (isReplay) return false;
  if (save.flags[MOVE_TUTORIAL_FLAG]) return false;
  if (save.flags[T1_FLOW_FLAG]) return false;
  return !Object.values(save.days).some((d) => d.state === 'completed');
}
