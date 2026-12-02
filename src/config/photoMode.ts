/**
 * Chế độ chụp ảnh tự do + ảnh "Khoảnh khắc tự do" trong Album.
 * Số liệu chủ dự án duyệt 01/12. Chữ giao diện mới là PROPOSED, gom hết ở đây để sửa một chỗ.
 */
import type { Motion } from '../actors/character/animate';

export type PhotoShootMode = 'pov' | 'tripod';
export type PhotoRatioId = '4:3' | '1:1' | '16:9' | 'polaroid';
export type PhotoFilterId = 'standard' | 'film' | 'warm' | 'bw' | 'cool';

export interface PhotoRatio { id: PhotoRatioId; label: string; aspect: number; width: number; height: number; polaroid: boolean }
export const PHOTO_RATIOS: readonly PhotoRatio[] = [
  { id: '4:3', label: '4:3', aspect: 4 / 3, width: 1280, height: 960, polaroid: false },
  { id: '1:1', label: '1:1', aspect: 1, width: 1080, height: 1080, polaroid: false },
  { id: '16:9', label: '16:9', aspect: 16 / 9, width: 1280, height: 720, polaroid: false },
  { id: 'polaroid', label: 'Polaroid', aspect: 4 / 3, width: 1280, height: 960, polaroid: true },
];

/** Một phép lọc — đúng tên và công thức của CSS `filter`; `tint` = phủ một lớp màu trong suốt lên ảnh. */
export type FilterOp =
  | { op: 'grayscale' | 'sepia' | 'saturate' | 'brightness' | 'contrast'; amount: number }
  | { op: 'tint'; color: [number, number, number]; amount: number };

export interface PhotoFilter { id: PhotoFilterId; label: string; ops: readonly FilterOp[]; /** Độ mạnh hạt phim 0–1. */ grain: number }
export const PHOTO_FILTERS: readonly PhotoFilter[] = [
  { id: 'standard', label: 'Gốc', ops: [], grain: 0 },
  { id: 'film', label: 'Phim cũ', ops: [{ op: 'sepia', amount: 0.24 }, { op: 'saturate', amount: 0.85 }, { op: 'contrast', amount: 1.08 }], grain: 0.55 },
  { id: 'warm', label: 'Nắng vàng', ops: [{ op: 'sepia', amount: 0.18 }, { op: 'saturate', amount: 1.2 }, { op: 'brightness', amount: 1.04 }, { op: 'tint', color: [255, 179, 71], amount: 0.1 }], grain: 0 },
  { id: 'bw', label: 'Đen trắng', ops: [{ op: 'grayscale', amount: 1 }, { op: 'contrast', amount: 1.25 }], grain: 0.12 },
  { id: 'cool', label: 'Xanh mát', ops: [{ op: 'saturate', amount: 0.85 }, { op: 'contrast', amount: 1.04 }, { op: 'tint', color: [61, 125, 255], amount: 0.14 }], grain: 0 },
];

export type PhotoPoseId = 'stand' | 'peace' | 'wave' | 'sit' | 'think' | 'cool';
export const PHOTO_POSES: readonly { id: PhotoPoseId; label: string; icon: string; motion: Motion | null }[] = [
  { id: 'stand', label: 'Đứng', icon: '🧍', motion: null },
  { id: 'peace', label: 'Chữ V', icon: '✌️', motion: 'pose_peace' },
  { id: 'wave', label: 'Vẫy tay', icon: '👋', motion: 'pose_wave' },
  { id: 'sit', label: 'Ngồi bệt', icon: '🪑', motion: 'sit_ground' },
  { id: 'think', label: 'Trầm ngâm', icon: '💭', motion: 'think' },
  { id: 'cool', label: 'Ngầu', icon: '😎', motion: 'cool' },
];

export const PHOTO_TIMERS = [3, 5, 10] as const;
export type PhotoTimer = (typeof PHOTO_TIMERS)[number];

export const PHOTO_MODE_CONFIG = {
  /** Góc nhìn dọc của BỨC ẢNH ở zoom 1× (độ) — giống nhau trên mọi thiết bị. */
  fov: 50,
  min_fov: 22,
  max_fov: 68,
  /** Một lần bấm nút zoom đổi bấy nhiêu độ; lăn chuột/chụm tính theo nấc. */
  zoom_step_deg: 6,
  wheel_step_deg: 3,
  pitch_min_deg: -55,
  pitch_max_deg: 65,
  default_timer: 5 as PhotoTimer,
  jpeg_quality: 0.9,
  tripod: {
    /** Nhân vật được đưa ra trước ống kính; thử lần lượt các khoảng cách (m). */
    step_out: [3.5, 3, 2.5, 2],
    /** Máy chúc xuống để tâm khung rơi vào giữa người: thấp hơn ống kính bấy nhiêu phần chiều cao mắt. */
    aim_drop: 0.42,
    /** Đi lại quanh chân máy không quá bấy nhiêu mét. */
    walk_radius: 8,
    /** Vùng đệm: nhân vật không bước vào gần chân máy hơn mức này (đầu chibi to, gần hơn là choán hết khung). */
    min_radius: 1.1,
    rotate_deg: 45,
  },
  clip: {
    /** Camera cách TÂM ĐẦU dưới mức này (m) thì tạm ẩn nhân vật — tóc dài nhất ~0,55 m + góc mặt cắt gần ~0,2 m. */
    head_distance: 0.95,
  },
};

/**
 * Điện thoại ngang (màn cao ≤ 520 px — cùng mốc với `@media (orientation: landscape) and (max-height: 520px)` của `.g-cam-*`):
 * không có hàng trên/dưới, mọi nút dồn vào hai cột hẹp nên khung ngắm cao gần hết màn. Số px phải khớp styles.css:
 * cột trái = 8 lề + 112 nút + 8 hở, cột phải = 8 lề + 88 nút + 8 hở.
 */
export const PHONE_FRAME = {
  max_height: 520,
  left: 128,
  right: 104,
  y: 12,
  /** Màn cực thấp (vd. 800×300 còn thanh trình duyệt): lề trên dưới 12 thì khung 4:3 chỉ được 42% màn → thu còn 6. */
  tiny_height: 310,
  tiny_y: 6,
  /** Khung Polaroid: chừa chỗ cho cả phần giấy trắng dưới ảnh, cách mép màn bấy nhiêu. */
  paper_margin: 4,
} as const;

export const PHOTO_SLOTS_CONFIG = {
  base: 10,
  max: 20,
  /** Lần đầu làm xong hết bảng "Việc nhỏ trước giờ tan trường" của một Trang. */
  checklist_reward: { source: 'quest.checklist_all_done', slots: 5 },
  /** Món trong Tiệm Ký Ức (mua một lần, trừ Xu trong ví minh họa). */
  shop_item: { id: 'utl_photo_card', source: 'shop.memory_card', slots: 5, price: 150 },
} as const;

/** Trang trí sổ "Khoảnh khắc tự do": các kiểu khung ảnh, kiểu ghi chú và giới hạn. */
export type FreeFrameId = 'polaroid' | 'classic' | 'rounded' | 'stamp';
export const FREE_FRAME_STYLES: readonly { id: FreeFrameId; label: string }[] = [
  { id: 'polaroid', label: 'Polaroid' },
  { id: 'classic', label: 'Khung cổ điển' },
  { id: 'rounded', label: 'Bo góc' },
  { id: 'stamp', label: 'Thẻ tem' },
];
export type FreeNoteStyleId = 'sticky' | 'caption' | 'ink';
export const FREE_NOTE_STYLES: readonly { id: FreeNoteStyleId; label: string }[] = [
  { id: 'sticky', label: 'Giấy note vàng' },
  { id: 'caption', label: 'Chú thích Polaroid' },
  { id: 'ink', label: 'Mực viết tay' },
];
/** Cách vẽ từng loại băng dính khi xuất ảnh đã trang trí (mã trùng WASHI_STYLES trong albumCatalog.ts). */
export const FREE_WASHI_PAINT: Record<string, { kind: 'solid' | 'stripe' | 'gradient'; colors: string[]; angle?: number }> = {
  amber: { kind: 'solid', colors: ['rgba(242,181,58,.78)'] },
  mint_stripe: { kind: 'stripe', colors: ['#8fd3b8', '#d8f3e8'], angle: 45 },
  glitter_gold: { kind: 'gradient', colors: ['#ffd95a', '#f29f05', '#ffe793'] },
  sakura_tape: { kind: 'stripe', colors: ['#f8a5b8', '#ffd6e0'], angle: -45 },
};

export const FREE_ALBUM_CONFIG = {
  photos_per_page: 2,
  caption_max: 80,
  note_max: 120,
  tilt_max: 8,
  tilt_step: 2,
  stickers_per_page: 20,
  notes_per_page: 6,
  /** Góc nghiêng mặc định theo ô, để ảnh trông như dán tay. */
  default_tilts: [-2, 2, 1.5, -1.5],
};

/** Chữ giao diện (PROPOSED). */
export const PHOTO_TEXT = {
  open: 'Máy ảnh',
  close: 'Đóng máy ảnh',
  shutter: 'Chụp',
  cancel_timer: 'Hủy hẹn giờ',
  mode_pov: 'Cầm tay',
  mode_tripod: 'Chân máy',
  tripod_unavailable: 'Phòng 2026 chỉ chụp cầm tay',
  tripod_no_room: 'Chỗ này hẹp quá, không đặt được chân máy. Lùi ra chỗ trống hoặc quay sang hướng khác nhé.',
  view_lens: 'Qua ống kính',
  view_follow: 'Nhìn quanh',
  rotate: 'Xoay người',
  replace_tripod: 'Đặt lại máy',
  zoom_in: 'Phóng to',
  zoom_out: 'Thu nhỏ',
  panel_ratio: 'Khung',
  panel_filter: 'Màu',
  panel_pose: 'Tư thế',
  panel_timer: 'Hẹn giờ',
  hint_pov: 'Kéo màn hình để ngắm · dùng nút tròn để đi',
  hint_tripod: 'Dùng nút tròn đi vào khung, chọn tư thế rồi bấm Chụp',
  hint_pov_keys: 'Kéo chuột để ngắm · WASD để đi',
  hint_tripod_keys: 'Đi vào khung bằng WASD, chọn tư thế rồi bấm Chụp',
  zoom_reset: 'Đặt lại zoom 1×',
  open_album: 'Mở ảnh trong Album',
  download_short: 'Tải xuống',
  review_title: 'Ảnh vừa chụp',
  save: 'Lưu vào Album',
  saved: 'Đã lưu vào Album',
  download: 'Tải xuống máy',
  share: 'Chia sẻ',
  retake: 'Chụp tiếp',
  exit: 'Thoát',
  shared: 'Đã mở chia sẻ.',
  copied: 'Đã chép ảnh vào bộ nhớ tạm, bạn dán vào nơi muốn gửi nhé.',
  share_unsupported: 'Trình duyệt này chưa chia sẻ hay chép ảnh được. Bạn bấm "Tải xuống máy" rồi gửi nhé.',
  downloaded: 'Đã tải ảnh xuống máy.',
  save_error: 'Máy không lưu được ảnh (có thể đang ở chế độ riêng tư hoặc hết dung lượng). Bạn vẫn tải xuống được.',
  capture_error: 'Không chụp được ảnh lúc này.',
  full_title: 'Bộ nhớ ảnh đã đầy',
  full_hint: 'Xóa bớt ảnh cũ ở dưới, hoặc mở rộng bộ nhớ: làm xong hết bảng "Việc nhỏ trước giờ tan trường" (+5 ô), hoặc đổi "Thẻ nhớ mở rộng" trong Tiệm Ký Ức (+5 ô).',
  slots_rewarded: 'Bộ nhớ ảnh tăng thêm {n} ô!',
  album_tab_story: 'Kỷ niệm',
  album_tab_free: 'Khoảnh khắc tự do',
  album_empty: 'Chưa có ảnh nào. Bấm nút máy ảnh để chụp tấm đầu tiên.',
  album_missing: 'Ảnh không còn trên máy này',
  album_delete: 'Xóa',
  album_delete_confirm: 'Xóa hẳn?',
  album_back: 'Quay lại',
  // Sổ "Khoảnh khắc tự do" dạng scrapbook
  album_cover_title: 'Sổ ảnh của mình',
  album_end_title: 'Còn nhiều ngày để nhớ…',
  slot_waiting: 'Chỗ này đang chờ một tấm ảnh',
  caption_placeholder: 'Viết quote…',
  caption_label: 'Quote cho tấm ảnh',
  decorate: 'Trang trí',
  decor_frame: 'Khung',
  decor_washi: 'Băng dính',
  decor_note_style: 'Kiểu chữ',
  decor_tilt: 'Nghiêng',
  tilt_left: 'Nghiêng trái',
  tilt_right: 'Nghiêng phải',
  washi_auto: 'Theo sổ',
  washi_none: 'Không dán',
  washi_locked_milestone: 'Đang xem thử. Phục hồi đủ {n} trang kỷ niệm để dùng.',
  washi_locked_shop: 'Đang xem thử. Mở khóa trong Cửa hàng của Album để dùng.',
  add_note: 'Thêm ghi chú / quote',
  add_note_short: 'Ghi chú',
  note_label: 'Ghi chú / quote',
  note_placeholder: 'Ghi chú…',
  note_drag_hint: 'Kéo mảnh ghi chú trên trang để dời chỗ.',
  notes_full: 'Trang này dán đủ ghi chú rồi.',
  done: 'Xong',
  export_label: 'Gửi đi',
  export_original: 'Ảnh gốc',
  export_card: 'Ảnh có khung',
  export_page: 'Cả trang sổ',
  export_preparing: 'Đang chuẩn bị ảnh…',
  export_error: 'Không dựng được bản này. Bạn chọn "Ảnh gốc" nhé.',
  export_preview: 'Bản sẽ gửi đi',
  prev_page: 'Trang trước',
  next_page: 'Trang sau',
};
