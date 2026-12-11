/**
 * Chế độ chụp ảnh tự do + ảnh "Khoảnh khắc tự do" trong Album.
 * Số liệu chủ dự án duyệt 01/12. Chữ giao diện mới là PROPOSED, gom hết ở đây để sửa một chỗ.
 */
import type { Motion } from '../actors/character/animate';
import type { Expression } from '../actors/character/build';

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

/** Biểu cảm chọn được khi chụp; 'auto' = mặt đi theo dáng. Nhãn PROPOSED. */
export type PhotoFaceId = 'auto' | Extract<Expression, 'happy' | 'wink' | 'laugh' | 'shy' | 'cool' | 'pout' | 'surprised'>;
export const PHOTO_FACES: readonly { id: PhotoFaceId; label: string; icon: string }[] = [
  { id: 'auto', label: 'Theo dáng', icon: '🎭' },
  { id: 'happy', label: 'Cười', icon: '😊' },
  { id: 'wink', label: 'Nháy mắt', icon: '😉' },
  { id: 'laugh', label: 'Cười tít', icon: '😆' },
  { id: 'shy', label: 'Ngại', icon: '🥰' },
  { id: 'cool', label: 'Điềm tĩnh', icon: '😌' },
  { id: 'pout', label: 'Dỗi', icon: '😤' },
  { id: 'surprised', label: 'Ngạc nhiên', icon: '😮' },
];

/** Dáng cho bạn đứng gần: 'auto' = mỗi người tự hưởng ứng một kiểu, 'keep' = để nguyên. */
/** 'tada' / 'cheer' chỉ dùng cho ảnh theo kịch bản (không có nút trong bảng chọn dáng). */
export type PhotoFriendPoseId = 'auto' | 'keep' | PhotoPoseId | 'tada' | 'cheer';
export const PHOTO_FRIEND_POSES: readonly { id: PhotoFriendPoseId; label: string; icon: string }[] = [
  { id: 'auto', label: 'Hưởng ứng', icon: '🎉' },
  { id: 'keep', label: 'Để nguyên', icon: '➖' },
  ...PHOTO_POSES,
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
  /** Khóa localStorage nhớ đã tự mở bảng Hướng dẫn máy ảnh cho trình duyệt này (chỉ tự mở một lần). */
  help_seen_key: 'vky_camera_help_seen',
  /** TẠM ẨN (05/12, chủ dự án yêu cầu): false = không có nút "? Hướng dẫn" và bảng không tự mở, ở cả Cầm tay lẫn Chân máy. Đổi lại true là có lại nguyên như cũ. */
  help_enabled: false as boolean,
  tripod: {
    /** Chỗ nên đứng trước ống kính (vòng sáng dưới đất); thử lần lượt các khoảng cách (m). */
    step_out: [3.5, 3, 2.5, 2],
    /** Chính giữa vướng thì thử lệch trái/phải các góc nhỏ này (độ so với hướng ống kính); chỗ đứng vẫn phải nằm trong ảnh 4:3 ở fov mặc định. */
    step_out_turn_deg: [0, 8, -8, 16, -16, 24, -24],
    /** Lúc bấm Chụp, nhân vật ra đứng cạnh máy rồi tự chạy về chỗ đã canh: ứng viên (góc lệch khỏi hướng ống kính, khoảng cách), chọn chỗ có đường về ngắn nhất. */
    aside: [
      { turn_deg: 90, dist: 1.25 }, { turn_deg: -90, dist: 1.25 }, { turn_deg: 120, dist: 1.5 }, { turn_deg: -120, dist: 1.5 },
      { turn_deg: 135, dist: 1.65 }, { turn_deg: -135, dist: 1.65 }, { turn_deg: 180, dist: 1.3 },
    ],
    /** Đi lại quanh chân máy không quá bấy nhiêu mét. */
    walk_radius: 8,
    /** Vùng đệm: nhân vật không bước vào gần chân máy hơn mức này (đầu chibi to, gần hơn là choán hết khung). */
    min_radius: 1.1,
    rotate_deg: 45,
    /** Quay lệch máy quá chừng này (độ) thì nút xoay thành "Quay mặt lại": một chạm là nhìn thẳng vào máy. */
    face_off_deg: 30,
    /** Tìm đường từ chỗ đứng ra cạnh máy: ô lưới `cell` (m); dự phòng = ô tới được gần máy nhất, cách chỗ đứng ≥ `fallback_from_stand` và cách máy ≥ `fallback_from_tripod` (m). Lúc chạy về mà đang đi lệch không quá `guide_cone_deg` độ so với đường về thì game bẻ hướng để lách bàn ghế. */
    run: { cell: 0.2, margin: 0.6, fallback_from_stand: 1, fallback_from_tripod: 0.6, guide_cone_deg: 75 },
    /**
     * Tự vào thế khi đứng lại trong khung đủ `settle_s` giây; đang đếm mà còn `late_s` giây thì không chờ dừng nữa.
     * Chạy về chỗ đã canh thì dính (đúng chỗ, đúng hướng, vào thế) khi cách ≤ `near` m dù còn bấm đi;
     * ≤ `mid` m và đã dừng `settle_s`; hoặc còn ≤ `late_s` giây và cách ≤ `far` m.
     */
    snap: { settle_s: 0.25, late_s: 0.8, near: 0.35, mid: 0.6, far: 1.2 },
    /** Ô nhìn từ ống kính lúc đang chạy: vẽ tối đa bấy nhiêu lần/giây và tối đa một lần mỗi `min_frames` khung; cạnh dài ≤ `max_px` điểm ảnh. */
    pip: { hz: 15, hz_touch: 10, min_frames: 3, max_px: 360 },
  },
  /** Bạn đứng trong bán kính này (m) quanh máy thì tạo dáng cùng. */
  friends: { radius: 6 },
  clip: {
    /** Camera cách TÂM ĐẦU dưới mức này (m) thì tạm ẩn nhân vật — tóc dài nhất ~0,55 m + góc mặt cắt gần ~0,2 m. */
    head_distance: 0.95,
  },
};

/**
 * Điện thoại ngang (màn cao ≤ 520 px — cùng mốc với `@media (orientation: landscape) and (max-height: 520px)` của `.g-cam-*`):
 * không có hàng trên/dưới, mọi nút dồn vào hai cột hẹp nên khung ngắm cao gần hết màn. Số px phải khớp styles.css:
 * cột trái = 8 lề + 112 nút + 8 hở; cột phải = 8 lề + ô trạng thái 64 + 6 + nút "?" 44 + 2 hở = 124 (nút "?" nằm ngay trái ô trạng thái; các nút còn lại ở cột phải rộng 88).
 * Khung ở giữa màn nên mỗi bên chừa max(left + tai thỏ trái, right + tai thỏ phải): chỉ khi tai thỏ bên phải lớn hơn bên trái thì `right` mới quyết định.
 */
export const PHONE_FRAME = {
  max_height: 520,
  left: 128,
  right: 124,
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
  panel_pose: 'Tạo dáng',
  panel_timer: 'Hẹn giờ',
  hint_pov: 'Kéo màn hình để ngắm · dùng nút tròn để đi',
  hint_pov_keys: 'Kéo chuột để ngắm · WASD để đi',
  // lời nhắc theo từng bước Chân máy: nói việc cần làm kế tiếp
  hint_frame: 'Kéo màn hình để canh góc. Ưng rồi thì bấm Đặt máy.',
  hint_frame_keys: 'Kéo chuột để canh góc. Ưng rồi thì bấm Đặt máy.',
  hint_stand: 'Đi lại để chọn chỗ đứng, chọn dáng và mặt. Ưng rồi thì bấm Chụp.',
  hint_stand_keys: 'Đi lại bằng WASD để chọn chỗ đứng, chọn dáng và mặt. Ưng rồi thì bấm Chụp.',
  hint_counting: 'Đứng yên, máy sắp chụp. Muốn canh lại thì bấm Hủy hẹn giờ.',
  hint_run: 'Chạy về vòng sáng trước khi hết giờ',
  hint_run_keys: 'Chạy về vòng sáng bằng WASD trước khi hết giờ',
  place: 'Đặt máy',
  steps_label: 'Các bước chụp bằng chân máy',
  help_ok: 'Đã hiểu',
  help_open: 'Hướng dẫn',
  replace_short: 'Đặt lại',
  face_camera: 'Quay mặt lại',
  in_frame: '✓ Đã vào khung',
  out_of_frame: 'Ngoài khung',
  posed_in_frame: '✓ Đã vào thế',
  strike: 'Vào thế',
  pip_title: 'Ống kính',
  help: 'Hướng dẫn máy ảnh',
  help_close: 'Đóng hướng dẫn',
  retake_tripod: 'Chụp lại',
  replace_long: 'Đặt lại chân máy',
  who_me: 'Mình',
  who_friends: 'Bạn bè',
  who_group: 'Cả nhóm',
  who_editing: 'Đang chỉnh',
  friend_pick_hint: 'Chạm vào một bạn trên màn hình để chỉnh riêng bạn đó',
  part_pose: 'Dáng',
  part_face: 'Mặt',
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
  decor_tools: 'Công cụ chỉnh ảnh',
  decor_tool_text: 'Chữ',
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
  /** Chữ trên nút ở hàng đầu quyển sổ (chủ dự án 11/12); tên đọc được vẫn là `add_note`. */
  add_note_button: '+ NOTE',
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

/** Dải bước của chế độ Chân máy (chữ PROPOSED). `short` dùng trên màn hẹp (điện thoại ngang, laptop dưới 1100 px). */
export type PhotoStepId = 'frame' | 'stand' | 'run';
export const PHOTO_STEPS: readonly { id: PhotoStepId; label: string; short: string }[] = [
  { id: 'frame', label: 'Canh góc', short: 'Canh góc' },
  { id: 'stand', label: 'Canh mình trong khung', short: 'Canh mình' },
  { id: 'run', label: 'Chụp & chạy về', short: 'Chạy về' },
];

/** Bảng "?" trong máy ảnh (chữ PROPOSED). `key` chỉ hiện trên máy tính. */
export interface PhotoHelpStep { title: string; text: string; key?: { code: string; text: string } }
export const PHOTO_HELP: Record<PhotoShootMode, { tab: string; title: string; intro: string; steps: readonly PhotoHelpStep[] }> = {
  pov: {
    tab: 'Cầm tay',
    title: 'Chụp nhanh (Cầm tay)',
    intro: 'Chụp ngay cảnh trước mắt. Ảnh chụp từ mắt nhân vật nên mình không có trong ảnh. Muốn có mình trong ảnh thì dùng Chân máy.',
    steps: [
      { title: 'Mở máy.', text: 'Bấm nút Máy ảnh trên màn hình rồi chọn Cầm tay.', key: { code: 'C', text: 'mở / đóng nhanh' } },
      { title: 'Ngắm.', text: 'Kéo để xoay, ＋ và － để phóng to, thu nhỏ.' },
      { title: 'Bạn đứng gần.', text: 'Bấm Tạo dáng để chọn dáng và mặt cho bạn.' },
      { title: 'Chụp.', text: 'Bấm nút đỏ, xem ảnh rồi Lưu vào Album. Không phải đặt máy hay chờ đếm.' },
    ],
  },
  tripod: {
    tab: 'Chân máy',
    title: 'Chân máy: có mình trong ảnh',
    intro: 'Đặt máy ở một chỗ, canh xem mình đứng đâu, rồi chạy về đúng chỗ đó khi máy đếm giờ. Phòng 2026 chỉ chụp cầm tay.',
    steps: [
      { title: '1. Canh góc.', text: 'Kéo để xoay máy, ＋ và － để phóng to, thu nhỏ. Chọn Khung và Màu. Ưng góc rồi thì bấm Đặt máy.' },
      { title: '2. Canh mình trong khung.', text: 'Nhân vật đứng sẵn trước máy, bạn thấy đúng tấm ảnh sẽ chụp. Đi lại để chọn chỗ đứng. Bấm Tạo dáng để chọn dáng và mặt, bấm Hẹn giờ để chọn 3, 5 hoặc 10 giây. Ưng rồi thì bấm Chụp.', key: { code: 'Space', text: 'vào thế ngay' } },
      { title: '3. Chụp và chạy về.', text: 'Bấm Chụp, máy bắt đầu đếm giờ. Nhân vật ra đứng cạnh máy, bạn chạy về vòng sáng trước khi hết giờ. Tới gần là nhân vật tự vào đúng chỗ, đúng dáng. Ô Ống kính ở góc màn hình cho bạn thấy máy đang thấy gì. Không kịp thì máy vẫn chụp.' },
      { title: 'Xem lại ảnh.', text: 'Lưu vào Album, hoặc Chụp lại (về bước 2, máy vẫn đứng đó), hoặc Đặt lại chân máy (về bước 1).' },
    ],
  },
};
