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

/** Hai lần xin toàn màn (hoặc khóa hướng) cách nhau dưới chừng này thì dùng chung một yêu cầu; quá lâu coi như yêu cầu cũ bị treo. */
export const FS_SHARE_MS = 1000;

/** Bấm "Xoay ngang & Toàn màn hình" mà sau chừng này màn vẫn dọc → hiện cách tự xoay. */
export const ROTATE_FALLBACK_MS = 1500;

/** Chữ trên màn nhắc xoay ngoài hai câu cố định. */
export const ROTATE_GATE = {
  button: 'Xoay ngang & Toàn màn hình',
  fallback: 'Máy chưa cho xoay tự động. Bạn tắt Khóa xoay rồi tự xoay ngang điện thoại nhé.',
} as const;

/** Lời mời mở bằng Chrome / Safari khi đang ở trình duyệt nhúng trong Messenger, Zalo… */
export const INAPP = {
  /** Khóa sessionStorage: người chơi đã chọn chơi tiếp trong app. */
  storageKey: 'vku.inapp.dismissed',
  android: {
    title: 'Mở bằng Chrome để ẩn thanh địa chỉ và chơi toàn màn hình',
    how: 'Hoặc bấm ⋮ ở góc màn, chọn mở bằng trình duyệt.',
    open: 'Mở bằng Chrome',
  },
  ios: {
    title: 'Mở bằng Safari rồi thêm vào Màn hình chính để chơi toàn màn hình',
    how: 'Bấm ••• hoặc nút Chia sẻ ở góc màn, chọn mở bằng trình duyệt / Safari.',
  },
  note: 'Tiến trình chơi ở đây không theo sang.',
  close: 'Chơi tiếp ở đây',
} as const;

/** Thẻ "Thêm vào Màn hình chính" (iPhone/iPad). Quyết định Q2. */
export const A2HS = {
  /** Khóa localStorage nhớ người chơi đã chọn chơi luôn trong Safari. */
  storageKey: 'vky_a2hs_dismissed',
  title: 'Chơi toàn màn hình trên iPhone',
  why: 'Mở từ icon trên Màn hình chính thì game chiếm cả màn hình, không còn thanh Safari. Lưu ý: bản đó có bộ nhớ riêng, tiến trình chơi trong Safari sẽ không theo sang.',
  steps: [
    { icon: 'share', text: 'Bấm Chia sẻ' },
    { icon: 'add', text: 'Chọn Thêm vào Màn hình chính' },
    { icon: 'app', text: 'Mở Vùng Ký Ức từ icon để chơi toàn màn hình' },
  ],
  stay: 'Chơi luôn trong Safari',
  close: 'Đóng',
  menuButton: 'Chơi toàn màn hình trên iPhone',
} as const;

/**
 * Độ nét 3D + bóng (P1-c). Điện thoại: trần độ nét 1,5 và bóng mặt trời 1024. Laptop giữ nguyên 2 / 2048.
 * `particleScale`: hệ số lượng hạt (mưa, bụi nắng, lửa trại) — laptop phải là 1.
 */
export const RENDER_QUALITY = {
  phone: { maxPixelRatio: 1.5, sunShadowSize: 1024, particleScale: 0.5 },
  desktop: { maxPixelRatio: 2, sunShadowSize: 2048, particleScale: 1 },
} as const;
