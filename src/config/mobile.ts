/**
 * Cấu hình riêng cho điện thoại / máy tính bảng. Các Phase sau thêm hằng số vào đây; laptop không đọc gì ở file này
 * ngoài những chỗ đã ghi rõ.
 */

/**
 * Hướng khóa màn sau khi vào toàn màn (Android Chrome):
 * - 'landscape': bắt buộc ngang nhưng được lật 180° (ngang trái ↔ ngang phải). Áp cho cả máy tính bảng. (Quyết định Q3)
 * - 'current': khóa đúng hướng ngang đang cầm (không khóa nếu đang cầm dọc).
 */
export const ORIENTATION_LOCK: 'landscape' | 'current' = 'landscape';

/** Giá trị `screen.orientation.lock` ta dùng (kiểu DOM của TypeScript chưa có). */
export type OrientationLockDir = 'landscape' | 'landscape-primary' | 'landscape-secondary';

/** Đổi `ORIENTATION_LOCK` thành tham số cho `screen.orientation.lock`; `null` = không khóa. */
export function resolveOrientationLock(mode: typeof ORIENTATION_LOCK = ORIENTATION_LOCK): OrientationLockDir | null {
  if (mode === 'landscape') return 'landscape';
  const type = screen.orientation?.type;
  return type === 'landscape-primary' || type === 'landscape-secondary' ? type : null;
}

/** Vừa hiện lại trang (đổi app, mở khóa màn) trong khoảng này thì việc thoát toàn màn KHÔNG tính là người chơi chủ động thoát. */
export const FS_RESUME_GRACE_MS = 1000;

/** Màn nhắc xoay chỉ đổi sang "hiện" sau khi kích thước đứng yên chừng này (tránh nháy lúc đang xoay máy). */
export const ROTATE_GATE_SETTLE_MS = 150;

/** Thoát toàn màn lúc trang còn hiện: chờ chừng này; nếu trang kịp chuyển sang ẩn (tắt màn hình / đổi app) thì không tính là chủ động thoát. */
export const FS_EXIT_CONFIRM_MS = 500;
