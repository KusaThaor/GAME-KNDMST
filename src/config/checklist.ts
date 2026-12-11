/**
 * Bảng "Việc nhỏ trước giờ tan trường" (VKU-R2, 29/11) — danh sách việc nhỏ hiện ở góc trái khi đi trong một Trang,
 * để người chơi luôn có việc tiếp theo và ở lại lâu hơn (mục tiêu bản đo 06–15/12: tăng thời gian chơi).
 * Chữ trên bảng là chữ giao diện, trạng thái **PROPOSED** (Claude soạn, chủ dự án sửa thẳng ở đây).
 * Logic: src/systems/checklist.ts · chạy trong Ngày: src/game/runtime/checklistRunner.ts.
 */

export type ChecklistKind =
  /** Xong chuỗi việc chính (Main) của Trang. */
  | 'main_done'
  /** Bước vào N khu khác nhau trong Trang (khu đang mở). */
  | 'zones'
  /** Tự chụp N ảnh bằng máy ảnh tự do. */
  | 'free_photo'
  /** Tìm N món ở Góc khám phá trong Trang (chỉ hiện khi Góc khám phá đang bật và còn món chưa tìm). */
  | 'discovery';

export interface ChecklistItemDef {
  id: string;
  kind: ChecklistKind;
  /** Số lần cần. Tự hạ xuống nếu Trang không đủ (vd. chỉ mở 2 khu). */
  need: number;
  /** `{need}` được thay bằng số cần thật. */
  label: string;
}

export const CHECKLIST_CONFIG = {
  /** Chủ dự án duyệt chữ xong thì bật `production`. */
  enabled: { test: true, production: true } as Record<'test' | 'production', boolean>,   // chủ dự án duyệt chữ + bật 29/11
  status: 'HUMAN_CANON' as 'PROPOSED' | 'HUMAN_CANON',
  /** Bản đồ có bảng việc nhỏ. */
  map_ids: ['map_thcs'] as readonly string[],
  title: 'Trước giờ tan trường',
  /** Trang 13: xu kỷ niệm mỗi việc / khi xong hết, chỉ các Trang trong `day_ids`, mỗi khoản một lần. */
  reward: { day_ids: ['d.g06.01'] as readonly string[], item: 5, all: 10 },
  /** Hiện ở góc khi xong một việc. */
  item_done_toast: 'Xong: {label}',
  /** Hiện khi xong hết bảng trong Trang. */
  all_done_toast: 'Xong hết việc nhỏ hôm nay!',
  toast_ms: 2600,
  /** Việc có thể bị ẩn nếu Trang không có điều kiện (xem `kind`). Thứ tự ở đây = thứ tự trên bảng. */
  items: [
    { id: 'ck_main', kind: 'main_done', need: 1, label: 'Xong việc chính của Trang' },
    { id: 'ck_zones', kind: 'zones', need: 3, label: 'Ghé {need} khu khác nhau trong trường' },
    { id: 'ck_find', kind: 'discovery', need: 2, label: 'Tìm {need} món đồ quen quanh sân' },
    { id: 'ck_photo', kind: 'free_photo', need: 1, label: 'Tự chụp một tấm ảnh bằng nút máy ảnh' },
  ] as readonly ChecklistItemDef[],
};
