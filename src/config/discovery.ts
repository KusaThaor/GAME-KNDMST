/**
 * Góc khám phá sân trường — thông số chỉnh được. Chữ ở src/content/discoveries.ts, vị trí ở src/world/maps/map_thcs.discoveries.ts.
 */
export const DISCOVERY_CONFIG = {
  /**
   * Bật theo môi trường. Câu chữ còn PROPOSED nên bản production TẮT (CLAUDE.md mục 4: nội dung chưa duyệt không lên production).
   * Chủ dự án duyệt chữ xong thì đổi `production` thành true.
   */
  enabled: { test: true, production: true } as Record<'test' | 'production', boolean>,   // chủ dự án bật production 29/11
  /** Bản đồ có Góc khám phá. */
  map_id: 'map_thcs',
  /** Đứng trong khoảng này (m) thì món chưa tìm lấp lánh nhẹ. */
  sparkle_radius: 3.5,
  /** Đứng trong khoảng này (m) thì hiện "[E] + tên món" (mặc định; từng món có thể khai riêng). */
  interact_radius: 1.5,
  /** Câu suy nghĩ của Player hiện bao lâu (ms). Không khóa điều khiển. */
  thought_ms: 3800,
  /** Thông báo góc màn hình "Đã tìm x/8" hiện bao lâu (ms). */
  toast_ms: 2600,
  /**
   * Gợi ý trong Sổ tay (J): còn bao nhiêu món CHƯA tìm ở mỗi khu (chỉ món đã mở ở Trang này; không lộ vị trí).
   * Tên khu hiện trong câu gợi ý. VKU-Q3 (29/11), chữ giao diện PROPOSED.
   */
  hint_zone_names: { 'zone.thcs.yard': 'sân trường', 'zone.thcs.corridor': 'hành lang' } as Record<string, string>,
  hint_template: 'còn {n} món ở {zone}',
} as const;
