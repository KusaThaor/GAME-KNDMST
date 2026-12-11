import type { CharacterId } from '../../actors/character/presets';
import type { MinigameHost } from '../../game/minigames/host';
import type { MinimapView, QuestCompassView } from '../../game/runtime/navigationHud';
/** Trạng thái giao diện của game. UI (Preact) chỉ ĐỌC trạng thái này và gọi `UiActions`; không tự đổi tiến trình. */
import type { Gender } from '../../content/types';
import { DEFAULT_CAMERA_MODE, type CameraModeId } from '../../config/camera';
import type { OutfitStyle, RoomDecorStyle } from '../../config/cosmetics';
import type { TutorialStepId } from '../../config/opening';

import type { DailyQuestRecord, FreePageNote, MinigameDifficulty } from '../../core/save';
import type { FreeFrameId, FreeNoteStyleId, PhotoFaceId, PhotoFilterId, PhotoFriendPoseId, PhotoPoseId, PhotoRatioId, PhotoShootMode, PhotoTimer } from '../../config/photoMode';
import type { NotePatch, PhotoDecorPatch } from '../../systems/photoStorage';

export interface VaultGameView {
  id: string;
  title: string;
  icon: string;
  description: string;
  unlockHint: string;
  unlocked: boolean;
  supportsNpc: boolean;
  supportsDifficulty: boolean;
  defaultOpponentId: string | null;
  plays: number;
  wins: number;
  bestScore: number;
}

export interface VaultView {
  games: VaultGameView[];
  dailyQuests: DailyQuestRecord[];
  claimableCount: number;
  wallet: { coin: number; stamp: number };
}

export interface CosmeticsView {
  roomDecor: RoomDecorStyle;
  outfit: OutfitStyle;
  unlockedIds: string[];
  pagesRestored: number;
  gender: Gender;
  wallet: { coin: number; stamp: number };
}
export interface RulebookView {
  unlocked: boolean;
  cipherUnlocked: boolean;
  rulesUnlocked: boolean;
  cipher: { title: string; solution: string; symbols: string[]; note: string };
  rules: { index: number; by: string; text: string }[];
  notes: { label: string; value: string }[];
  /** null = Ký ức nhòe / Điều 6 đang tạm ẩn (MEMORY_RECALL_CONFIG). */
  clause6: {
    title: string;
    subtitle: string;
    items: { dayId: string; unlocked: boolean; text: string }[];
  } | null;
}
export interface BoxView {
  compartments: { title: string; open: boolean; artifacts: { id: string; name: string; hook: string; state: string; action: 'first' | 'replay' | null }[] }[];
  rulebook?: RulebookView;
  rulebookOpen?: boolean;
}
export interface AlbumEntryView {
  id: string; slot_type: string; owned: boolean; text: string | null; url: string | null; isPhoto: boolean;
  variants: number; selected: number;
  /** GDD §11: ô chỉ giữ tấm đã xác nhận (bước photo `keep: 'selected'`) → không hiện tab "Ảnh 1/2/3". */
  keepSelected?: boolean;
}
export interface PlacedStickerView {
  id: string; kind: string; x: number; y: number; rotate: number;
}
export interface AlbumStyle {
  paperColor: string;
  paperPattern: string;
  coverTheme: string;
  washiStyle: string;
}
export interface AlbumView {
  progress: string;
  pagesRestored: number;
  coverUrl: string | null;
  pages: { page_id: string; title: string; state: string; entries: AlbumEntryView[]; back: { entry_id: string; text: string } | null; flipped: boolean; canRecall?: boolean }[];
  placedStickers?: Record<string, PlacedStickerView[]>;
  albumStyle?: AlbumStyle;
  iapPacks?: string[];
}
export interface PhoneView {
  app: string;
  threads: { id: string; title: string }[];
  thread: {
    id: string; title: string;
    /** Dòng trạng thái thay cho lịch sử chat (B8: "tin cuối cùng đã từ rất lâu"); null = không hiện. */
    status: string | null;
    messages: { who: string; text: string; mine: boolean }[];
    compose: { openers: { id: string; text: string; tone: string | null }[]; draft: string | null } | null;
  } | null;
}
export interface PhotoView {
  phase: 'ready' | 'countdown' | 'preview' | 'pick';
  keepDisabled?: boolean;
  aimFrame?: { width: number; height: number };
  mode: string; seconds: number; posed: boolean;
  url: string | null; marks: { label: string; ok: boolean }[]; score: number; display: 'marks' | 'score';
  /** Chụp nhiều lần (N-14): lần đang chụp (đếm từ 1) / tổng số lần. */
  shot?: { index: number; total: number };
  /** Lời nhắc riêng của khung ngắm (lấy từ `shot_prompts[n]` hoặc `step.prompt`). */
  prompt?: string;
  /** Ẩn nút/nhắc tạo dáng ở chế độ hẹn giờ (ảnh cầu vồng Trang 4). */
  hidePose?: boolean;
  /** Thoại chen không chặn lúc đếm ngược (chỉ hiện trong phase 'countdown'). */
  countdownLine?: { who: string; color: string; text: string } | null;
  /** Màn chọn 1 tấm (phase 'pick'): các tấm vừa chụp và tấm đang chọn. */
  picks?: { url: string; marks: { label: string; ok: boolean }[]; score: number; /** thử thách: tấm đạt đủ 3 điều kiện */ ok?: boolean }[];
  picked?: number;
  /** GDD Trang 1 v0.4 §10.2: thử thách ảnh hẹn giờ (ảnh bộ ba). Không có = luồng chụp cũ. */
  challenge?: PhotoChallengeView;
}

/** Trạng thái thử thách ảnh hẹn giờ cho PhotoOverlay (photoRunner đặt). */
export interface PhotoChallengeView {
  /** Tấm đang chụp (phase ready/countdown) hoặc số tấm đã chụp (phase pick) trong lượt; tối đa `max`. */
  shot: number; max: number;
  /** Lượt thử thứ mấy (đếm từ 1). */
  attempt: number;
  /** Dáng/biểu cảm được giao cho tấm này (nhãn), id để làm nổi nút. */
  ask: string | null; askPose?: PhotoPoseId; askFace?: PhotoFaceId;
  /** Đang chọn. */
  pose: PhotoPoseId; face: PhotoFaceId;
  /** Vùng canh trên màn (phần trăm khung cảnh); `ok` = tâm khung đang nằm trong vùng. null = không có vùng canh. */
  aim: { x: number; y: number; ok: boolean; front: boolean } | null;
  /** Số lần thua đã ghi của bước; `skip` = đã mở "Bỏ qua". */
  fails: number; skip: boolean;
  /** Màn xem lại: còn lượt bấm / hết lượt mà chưa tấm nào đạt / đã có tấm đạt. */
  more?: boolean; exhausted?: boolean; anyPassed?: boolean;
  /** Xu thưởng khi giữ ảnh đạt. */
  reward: number;
}

/** Chế độ chụp ảnh tự do đang mở (ViewfinderHUD vẽ theo đây). */
export interface CameraView {
  story?: boolean;
  retryLabel?: string;
  mode: PhotoShootMode;
  /** Chỉ có ở chân máy: nhìn qua ống kính, hay nhìn quanh như thường. */
  view: 'lens' | 'follow';
  tripodAvailable: boolean;
  ratio: PhotoRatioId; filter: PhotoFilterId; pose: PhotoPoseId; timer: PhotoTimer;
  face: PhotoFaceId; friendPose: PhotoFriendPoseId; friendFace: PhotoFaceId;
  /**
   * Bước của chế độ Chân máy: 'frame' = canh góc (chưa đặt máy); 'stand' = canh mình trong khung (qua ống kính, chưa/đang đếm tại chỗ);
   * 'run' = đã bấm Chụp, nhân vật ra cạnh máy và đang chạy về chỗ đã canh. null = cầm tay hoặc phòng 2026.
   */
  step: 'frame' | 'stand' | 'run' | null;
  /** Chân máy đã đặt xuống chưa (chưa = đang canh góc). */
  placed: boolean;
  /** Chỉ khi đã đặt máy: nhân vật có đang nằm trong khung không. */
  inFrame: boolean | null;
  /** Đang đứng ở thế đã chọn (đã quay về máy). */
  posed: boolean;
  /** Bảng Hướng dẫn máy ảnh đang mở. */
  help: boolean;
  /** Đang quay lưng/nghiêng so với máy. */
  facingAway: boolean;
  /** Số bạn đứng gần đang tạo dáng cùng được. */
  friends: number;
  /** Từng bạn đang tạo dáng cùng (mã, tên ngắn, dáng và mặt đang áp) và bạn đang chọn để chỉnh (null = cả nhóm). */
  friendList: { id: string; name: string; pose: PhotoFriendPoseId; face: PhotoFaceId }[];
  selectedFriend: string | null;
  /** Giây còn lại (làm tròn lên); null = không đếm ngược. */
  countdown: number | null;
  zoom: number; canZoomIn: boolean; canZoomOut: boolean;
  /** Cỡ khung ngắm (px CSS), luôn nằm giữa màn hình. */
  frame: { width: number; height: number };
  used: number; capacity: number;
  busy: boolean;
  message: string | null;
  /** Màn xem lại ảnh vừa chụp. `full` = bộ nhớ đầy khi bấm lưu. */
  review: { url: string; canKeep?: boolean; saved: boolean; saving: boolean; full: boolean; message: string | null } | null;
}

/** Ảnh "Khoảnh khắc tự do" (tab trong Album và màn bộ nhớ đầy). */
export interface FreePhotoView {
  id: string; url: string | null; missing: boolean; taken_at: string;
  /** Ô cố định trong sổ. */
  slot: number;
  caption: string; noteStyle: FreeNoteStyleId; frame: FreeFrameId; washi: string; tilt: number;
}
/** Bản đã trang trí do giao diện dựng sẵn; không truyền = gửi ảnh gốc. */
export interface DecoratedPhoto { blob: Blob; suffix: string }

export interface FreePhotosView {
  /** Mới nhất trước. */
  items: FreePhotoView[];
  used: number; capacity: number;
  stickers: Record<string, PlacedStickerView[]>;
  notes: Record<string, FreePageNote[]>;
}

export interface UiState {
  ready: boolean;
  /** Thẻ "Thêm vào Màn hình chính": 'start' = lúc mở đầu, 'menu' = mở từ Menu. */
  a2hsCard: false | 'start' | 'menu';
  /** Màn chọn tài khoản / bỏ qua, trước khi nhập tên (người chưa có cách chơi). */
  accountGate: boolean;
  /** Hiện mục mở lại thẻ trong Menu (iPhone/iPad, không đang chạy web app). */
  a2hsAvailable: boolean;
  fade: { on: boolean; label: string };
  mode: 'hub' | 'day' | null;
  objective: string | null;
  collectProgress?: { done: number; total: number } | null;
  quests: { title: string; type: string; state: string }[];
  prompt: { key: string; text: string } | null;
  toast: string | null;
  /** Kiểu điều khiển camera đang dùng trong Ngày ký ức (Chuẩn: kéo · A: giữ chuột phải · B: khóa con trỏ). */
  cameraMode: CameraModeId;
  /** Người chơi đang dùng gì: 'keyboard' = chuột/bàn phím/touchpad, 'touch' = cảm ứng. Chỉ để đổi giao diện; không vào analytics. */
  device: 'keyboard' | 'touch';
  /** Tùy chọn "Nhìn tự do" đang bật; con trỏ đang bị khóa. Chỉ để hiện chữ hướng dẫn. */
  freeLook: boolean;
  /** Có cho người chơi đổi kiểu camera / bật Nhìn tự do không (CAMERA_OPTIONS; mặc định tắt). */
  camOptions: { modeSwitch: boolean; freeLook: boolean };
  pointerLocked: boolean;
  /**
   * Quyền điều khiển hiện tại (runtime/controlGate.ts, controller Ngày/phòng 2026 cập nhật mỗi khi đổi).
   * HUD đọc `move` để hiện nút tròn. Chưa có (null) = HUD dùng điều kiện cũ.
   */
  controls?: { move: boolean; look: boolean; interact: boolean; advance: boolean } | null;
  /**
   * Dàn cảnh khai quyền đi lại / xoay (controlGate.ts): `move: false` khóa đi lại, `move: true` cho đi lại trong lúc thoại,
   * `look: false` = camera đạo diễn giữ khung. null = mặc định. `cancelAll` tự xóa.
   */
  stageControl?: { move?: boolean; look?: boolean } | null;
  dialogue: { who: string; color: string; text: string; speakerId?: string; rigId?: CharacterId; grade?: 6 | 9; thought?: boolean } | null;
  narrator: { text: string; channel: 'narrator' | 'world_event'; backdrop?: string | null } | null;
  /** `instant` = thẻ mở màn Ngày: hiện đủ ngay từ khung hình đầu (không mờ dần vào, không lộ cảnh 3D phía sau). */
  titleCard: { title: string; subtitle: string | null; durationMs: number; backdrop?: string | null; instant?: boolean } | null;
  /**
   * Thoại hướng dẫn điều khiển đầu cảnh (config/opening.ts): bước đang dạy (`index` đếm từ 0), thanh tiến độ 0–1,
   * `done` = vừa làm đúng (đang khen), `canSkip` = kẹt quá lâu nên cho qua bước này.
   */
  keyHint: { step: TutorialStepId; index: number; total: number; progress: number; done: boolean; canSkip: boolean } | null;
  choice: { who: string; prompt: string | null; options: { id: string; text: string; tone: string | null }[] } | null;
  profile: boolean;
  endPrompt: { open: number } | null;
  dayEnd: { title: string; replay: boolean } | null;
  /** Người chơi chọn "Ở lại" ở bảng kết Trang: còn trong cảnh, có nút "Về phòng" góc phải dưới. */
  dayStay: boolean;
  /** Đang chờ xin làm khảo sát sau một Trang ('page1' = sau Trang 1, 'end' = hết bản thử). Popup hiện khi màn yên. */
  surveyAsk: false | 'page1' | 'end';
  /** Đã gửi phiếu sau Trang 1 → phiếu cuối chỉ còn Phần B. */
  surveyOnlyB?: boolean;
  /** Người chơi cũ vào lại: hỏi có chơi lại từ đầu không. */
  replayAsk: false | 'account' | 'guest';
  photo: PhotoView | null;
  minigame: MinigameHost | null;
  notice: { title: string; text: string; effect: string } | null;
  /** 'box3d' = đang nhìn cận cảnh vào Hộp Kỷ Vật ở phòng 2026; 'box' = bảng kỷ vật trên kệ (xem lại ký ức); 'book' = lật xem sách trên kệ. */
  panel: 'box' | 'box3d' | 'album' | 'phone' | 'menu' | 'journal' | 'shop' | 'room_decor' | 'wardrobe' | 'vault' | 'book' | 'notebook' | 'motion' | null;
  /** Đang thử điều khiển với cài đặt nháp (bảng Chuyển động & camera đóng tạm, người chơi đi lại được). */
  motionTrial: boolean;
  /** Bật chế độ Demo Tiệm Ký Ức / Hệ thống vật phẩm (chỉ bật ở bản test hoặc khi cấu hình cho phép). */
  shopDemo: boolean;
  box: BoxView | null;
  /** Lớp chữ khi đang nhìn vào Hộp Kỷ Vật: dòng hướng dẫn + tên món dưới con trỏ + chú thích. */
  boxView: { hint: string; hover: string | null; hoverDesc?: string | null; hoverIcon?: string | null; first: boolean; hasRulebook?: boolean; reading?: string | null } | null;
  /** Sổ đỏ ở HUB (GDD Trang 1 v0.4 §3): 'cover' = bìa, 'flipping' = đang tự lật, 'frames' = hiện 5 khung ảnh mờ. */
  notebook?: { stage: 'cover' | 'flipping' | 'frames' } | null;
  album: AlbumView | null;
  phone: PhoneView | null;
  cosmetics?: CosmeticsView | null;
  vault?: VaultView | null;
  /** Số trang sách hiện tại khi mở Sổ lưu bút / sách cũ trên kệ. */
  bookPage?: number;
  /** Trạng thái nhân vật đang ngồi nghỉ trên giường tại phòng 2026. */
  hubSitting?: boolean;
  /** Trạng thái bật/tắt đèn bàn phòng 2026. */
  lampOn?: boolean;
  /**
   * Form phản hồi đang mở: 'demo_end' = sau màn kết bản thử; 'exit' = người chơi bấm Thoát giữa chừng (xong form thì rời game);
   * 'exit_done' = bấm Thoát khi ĐÃ xong bản thử (cách hiện như 'exit', nhưng phiếu tính là demo_end).
   */
  feedback: false | 'demo_end' | 'exit' | 'exit_done' | 'return' | 'page1';
  /** Thư cảm ơn đang mở: tên người chơi để hiển thị ('' = dùng "bạn"); null = không mở. */
  thanksLetter: string | null;
  /** Dòng mở đầu phiếu hỏi lại khi quay lại (đã thay {page}); null = không có. */
  feedbackIntro: string | null;
  /** Bảng nhận tin (Email/Zalo) sau màn kết bản thử; chỉ hiện với người có tài khoản. Đóng xong mới tới khảo sát. */
  canEndDay: boolean;
  inReplay: boolean;
  wipeArmed: boolean;
  placeholderBanner: boolean;
  questCompass?: QuestCompassView | null;
  minimap?: MinimapView | null;
  mapOpen?: boolean;
  shutterFlash?: boolean;
  camera?: CameraView | null;
  freePhotos?: FreePhotosView | null;
  /** Tab đang mở trong Album: ảnh/sổ cốt truyện, hay ảnh tự chụp. */
  albumTab?: 'story' | 'free';
  /** GDD §11: trang Album cần mở thẳng (page_id, vd. 'page.d.g06.01'); panel đọc một lần rồi xóa. */
  albumPage?: string | null;
  /** GDD §11.1: nhịp hướng dẫn hai phần Album đang hiện (1, 2, 3); null = không hướng dẫn. */
  albumTour?: 1 | 2 | 3 | null;
  /** GDD §11: lời hồi tưởng phát một lần ở lần mở Album đầu sau Trang 1 (hiện trong dải hướng dẫn); null = không. */
  albumRecall?: string | null;
  /** GDD §11: đang đọc mẩu giấy mật lệnh (ID hiện vật). */
  noteViewer?: string | null;
  /** GDD §8: đồng hồ về lớp trễ trên HUD — giây tới lần trừ kế, số xu đã trừ. */
  lateTimer?: { next_s: number; lost: number } | null;
  /** Thông báo vừa bị trừ xu vì về lớp trễ — hiện giữa màn hình. */
  lateNotice?: string | null;
  /** GDD §6: bong bóng ngắn tự biến mất của Đức khi dẫn đường (nhắc/quay lại đón) hoặc suy nghĩ "cửa khóa" — không chặn đi lại. */
  /** Câu báo kết quả khi tải/chia sẻ một ảnh trong tab ảnh tự chụp. */
  albumMessage?: string | null;
  /** Đã nhận ô ảnh mở rộng từ Tiệm Ký Ức chưa. */
  photoCardOwned?: boolean;
  /** Góc khám phá: câu suy nghĩ của Player hiện bằng ô thoại nhưng KHÔNG khóa điều khiển, tự tắt sau vài giây. */
  thought?: { who: string; color: string; text: string } | null;
  /** Góc khám phá: thông báo góc màn hình ("Đã tìm 3/8"). */
  discoveryToast?: string | null;
  /** Góc khám phá: số món đã tìm / tổng (hiện trong Sổ tay J). null = Ngày này không có Góc khám phá. */
  discovery?: { found: number; total: number } | null;
  /** Góc khám phá: gợi ý trong Sổ tay, mỗi dòng một khu ("còn 2 món ở hành lang"). null/rỗng = không gợi ý. */
  discoveryLeft?: string[] | null;
  /** Bảng "Việc nhỏ trước giờ tan trường" của Trang đang chơi. null = Trang này không có bảng. */
  checklist?: { title: string; items: { id: string; label: string; have: number; need: number; done: boolean }[]; done: number; total: number; reward?: { item: number; all: number } | null } | null;
  /** Bảng việc nhỏ đang thu gọn (người chơi bấm tiêu đề). Chỉ trong phiên, không lưu. */
  checklistCollapsed?: boolean;
  /** Thông báo của bảng việc nhỏ ("Xong: …"). */
  checklistToast?: string | null;
  memoryBlur?: { label: string; hint: string } | null;
  /** Canvas 3D mất WebGL context: 'recovering' = đang chờ trình duyệt trả lại; 'stuck' = quá lâu, mời tải lại. */
  gfxLost?: 'recovering' | 'stuck' | null;
}

export const initialUi: UiState = {
  ready: false, a2hsCard: false, accountGate: false, a2hsAvailable: false, fade: { on: true, label: '' }, mode: null, objective: null, collectProgress: null, quests: [], prompt: null, toast: null, cameraMode: DEFAULT_CAMERA_MODE, device: 'keyboard', freeLook: false, pointerLocked: false, camOptions: { modeSwitch: false, freeLook: false },
  dialogue: null, narrator: null, titleCard: null, keyHint: null, choice: null, profile: false, endPrompt: null, dayEnd: null, dayStay: false, surveyAsk: false, replayAsk: false, photo: null, minigame: null, notice: null,
  panel: null, motionTrial: false, shopDemo: false, box: null, boxView: null, album: null, phone: null, feedback: false, feedbackIntro: null, thanksLetter: null, canEndDay: false, inReplay: false, wipeArmed: false, placeholderBanner: false,
  questCompass: null, minimap: null, mapOpen: false, shutterFlash: false,
  thought: null, discoveryToast: null, discovery: null, checklist: null, checklistCollapsed: false, checklistToast: null, memoryBlur: null,
};

export interface UiActions {
  /** Đóng thẻ; `stay` = người chơi chọn chơi luôn trong Safari (nhớ lại). */
  a2hsClose(stay: boolean): void;
  a2hsOpen(): void;
  /** Màn chọn tài khoản: bỏ qua = chơi khách trên máy này. */
  accountGateSkip(): void;
  next(): void;
  choose(id: string): void;
  submitProfile(name: string, gender: Gender): void;
  endPrompt(answer: 'leave' | 'stay'): void;
  continueDayEnd(): void;
  /** Bảng kết Trang: đóng bảng, ở lại cảnh. */
  stayAfterDayEnd(): void;
  surveyAskAnswer(now: boolean): void;
  replayAnswer(restart: boolean): void;
  endDayNow(): void;
  photoStart(): void; photoPose(): void; photoKeep(): void; photoRetry(): void;
  /** Màn chọn 1 tấm: đánh dấu tấm thứ `index` (đếm từ 0); "Giữ ảnh này" mới lưu. */
  photoPick(index: number): void;
  /**
   * Một cú bấm/chạm đơn (đã phân loại là "tap", không phải kéo/giữ) lên ô thoại, vùng cảnh hoặc vùng đọc trống:
   * qua đúng một lượt thoại nếu đang được phép (không fade). Lời dẫn đang gõ chữ thì chỉ hiện đủ câu.
   */
  tapAdvance(): void;
  /** Thử thách ảnh: chọn dáng / biểu cảm cho Player trong lúc đếm. */
  photoAsk(kind: 'pose' | 'face', id: string): void;
  /** Thử thách ảnh: chỉnh hướng máy (độ) — phím mũi tên, công cụ test. */
  photoAim(dPitch: number, dYaw: number): void;
  hubClick(id: string): void;
  openPanel(p: NonNullable<UiState['panel']>): void;
  closePanel(): void;
  /** Menu → Chuyển động & camera. */
  motionOpen(): void;
  /** Từ bảng Chuyển động & camera về menu (sau Lưu / Hủy). */
  motionBack(): void;
  /** Thử điều khiển: đóng bảng, nhớ chỗ đứng + góc camera. */
  motionTrialStart(): void;
  /** Kết thúc thử: về đúng chỗ đứng + góc camera cũ, mở lại bảng với bản nháp. */
  motionTrialEnd(): void;
  openArtifact(id: string): void;
  /** Bấm một món trong Hộp Kỷ Vật (cận cảnh): đồ linh tinh nói một câu; kỷ vật đang sáng đưa về quá khứ. */
  boxPick(id: string): void;
  /** Mở modal xem lại Cuốn sổ mật mã & Quy tắc Căn cứ từ Hộp Kỷ Vật / Kệ 2026. */
  openRulebook(): void;
  albumFlip(pageId: string): void;
  /** Album → "Nhớ lại": chơi lại Ngày của trang này (không thưởng xu). */
  albumRecall(pageId: string): void;
  albumSelect(entryId: string, index: number): void;
  albumPlaceSticker(pageId: string, kind: string, x: number, y: number): void;
  albumMoveSticker(pageId: string, stickerId: string, x: number, y: number): void;
  albumRemoveSticker(pageId: string, stickerId: string): void;
  albumSetStyle(patch: Partial<AlbumStyle>): void;
  albumBuyIap(packId: string): void;
  /** Mua demo trong Studio sau khi đã xác nhận hai lần: trừ ví, cấp quyền, lưu. Gọi lại món đã có thì không trừ thêm. */
  albumPurchase(target: import('./panels/albumShopStatus').BuyTarget): import('./panels/albumShopStatus').PurchaseResult;
  albumResetIap(): void;
  roomSetDecor(decor: RoomDecorStyle, persist: boolean): void;
  outfitSet(outfit: OutfitStyle, persist: boolean): void;
  unlockCosmetic(id: string, currency: 'coin' | 'stamp', price: number): boolean;
  /** Lật trang trước (-1) hoặc trang sau (+1) của cuốn sách / sổ lưu bút trên kệ. */
  turnBookPage(delta: number): void;
  topupWallet(currency: 'coin' | 'stamp', amount: number): void;
  resetCosmeticsDemo(): void;
  playVaultMinigame(gameId: string, opponentId: string | null, difficulty: MinigameDifficulty): void;
  claimDailyQuest(questId: string): void;
  phoneOpenThread(id: string | null): void;
  phonePick(id: string): void; phoneErase(): void; phoneSend(): void; phoneSendCustom(text: string): void;
  menuRestartDay(): void; menuLeaveDay(): void; menuSafeSpot(): void; menuWipe(): void; menuWipeCancel(): void;
  /** Nút Thoát (Menu tạm dừng, cả phòng 2026, Ngày ký ức lẫn lúc đang chơi minigame): hiện Form phản hồi rồi rời game. */
  menuExit(): void;
  /** Lưu tiến trình rồi tải lại trang (dùng khi đồ họa 3D không tự khôi phục). */
  gfxReload(): void;
  /** Đóng Form phản hồi mở từ nút Thoát, quay lại chơi tiếp (không gửi, không rời game). */
  feedbackCancel(): void;
  feedbackSkip(): void;
  feedbackSubmitted(full?: boolean): void;
  closeThanksLetter(): void;
  /** Đã gửi / bỏ qua bảng nhận tin → tới khảo sát cuối game. */
  feedbackPartADone(): void;
  /** Xác nhận chọn gói: nhớ lựa chọn (flag `measure.pay.Px`, gửi kèm liên hệ) và cộng Tem thử ĐÚNG MỘT LẦN mỗi gói. true = vừa cộng. */
  payChoice(packId: string): boolean;
  /** Các gói đã bấm ô thanh toán trên máy này (gửi kèm liên hệ). */
  paidPacks(): string[];
  toggleCameraMode(): void;
  /** Thu gọn / mở bảng việc nhỏ. */
  toggleChecklist(): void;
  /** Bật/tắt "Nhìn tự do" (phím L hoặc nút trong Menu). */
  toggleFreeLook(): void;
  /** Nút E ảo (cảm ứng) / bấm gợi ý: tương tác với thứ đang ở gần. */
  interact(): void;
  /** Nút tròn ảo: ý định di chuyển, null = thả tay. */
  stick(v: { forward: number; strafe: number; run: boolean } | null): void;
  /** Qua bước hướng dẫn đang hiện (nút chỉ có khi kẹt quá lâu; bot kiểm thử cũng dùng). */
  skipTutorial(): void;
  /** Bật/tắt toàn map định vị (phím M hoặc bấm minimap). */
  toggleMap(): void;
  /** Máy ảnh tự do — mọi thao tác đều có nút trên màn hình. */
  cameraOpen(): void;
  cameraClose(): void;
  cameraMode(mode: PhotoShootMode): void;
  cameraView(view: 'lens' | 'follow'): void;
  cameraZoomReset(): void;
  /** Trang trí sổ "Khoảnh khắc tự do": từng ảnh, sticker và ghi chú theo trang (`free.cover`, `free.p<n>`). */
  freePhotoDecorate(id: string, patch: PhotoDecorPatch): void;
  freeStickerPlace(pageId: string, kind: string, x: number, y: number): void;
  freeStickerMove(pageId: string, stickerId: string, x: number, y: number): void;
  freeStickerRemove(pageId: string, stickerId: string): void;
  /** Trả mã ghi chú mới; null = trang đã đầy ghi chú. */
  freeNoteAdd(pageId: string): string | null;
  freeNoteUpdate(pageId: string, noteId: string, patch: NotePatch): void;
  freeNoteRemove(pageId: string, noteId: string): void;
  cameraOption(patch: Partial<{ ratio: PhotoRatioId; filter: PhotoFilterId; pose: PhotoPoseId; timer: PhotoTimer; face: PhotoFaceId; friendPose: PhotoFriendPoseId; friendFace: PhotoFaceId }>): void;
  /** "Đặt lại máy": gỡ chân máy để canh góc khác. */
  cameraReplace(): void;
  /** "Vào thế": quay về máy và tạo dáng ngay. */
  cameraStrike(): void;
  cameraHelp(open: boolean): void;
  /** Chọn bạn để chỉnh dáng/mặt (null = cả nhóm). */
  cameraFriend(id: string | null): void;
  /** Giao diện đưa cho game khung vẽ của ô ống kính (null = ô đã gỡ). */
  cameraPip(canvas: HTMLCanvasElement | null): void;
  cameraZoom(direction: 1 | -1): void;
  cameraRotate(): void;
  cameraShutter(): void;
  cameraSave(): void;
  cameraDownload(): void;
  cameraShare(): void;
  cameraRetake(): void;
  /** Mở Album thẳng vào tab ảnh tự chụp (đóng máy ảnh trước). */
  openPhotoAlbum(): void;
  albumTab(tab: 'story' | 'free'): void;
  /** GDD §11.1: "Bỏ qua hướng dẫn" — kết thúc hướng dẫn Album, về Trang 1. */
  albumTourSkip(): void;
  /** Album đã mở tới `albumPage` → xóa yêu cầu. */
  albumPageShown(): void;
  /** GDD §11: mở / đóng trình đọc mẩu giấy (ID hiện vật). */
  noteOpen(id: string): void;
  noteClose(): void;
  freePhotoDelete(id: string): void;
  freePhotoDownload(id: string, decorated?: DecoratedPhoto): void;
  freePhotoShare(id: string, decorated?: DecoratedPhoto): void;
  /** Tiệm Ký Ức: đổi "Thẻ nhớ mở rộng". false = không đủ Xu. */
  buyPhotoSlots(): boolean;
}

export interface UiStore {
  get(): UiState;
  set(patch: Partial<UiState>): void;
  subscribe(fn: (s: UiState) => void): () => void;
}

export function createUiStore(): UiStore {
  let state = initialUi;
  const subs = new Set<(s: UiState) => void>();
  return {
    get: () => state,
    set(patch) { state = { ...state, ...patch }; subs.forEach((f) => f(state)); },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
}
