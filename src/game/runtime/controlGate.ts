/**
 * Quyền điều khiển theo lớp đang mở (GDD Trang 1 v0.4 §12 "Quyền điều khiển khi quest hoặc thoại đang mở").
 * Tách bốn quyền thay cho khóa chung `presentationQueue.locked()`:
 *   move     = đi lại (WASD / nút tròn)
 *   look     = xoay camera (kéo chuột / ngón, vuốt touchpad, phím mũi tên ở phòng 2026)
 *   interact = tương tác thế giới (E, bấm vật thể, nút ✋)
 *   advance  = một cú bấm/chạm đơn lên vùng cảnh hoặc ô thoại qua MỘT lượt thoại
 *
 * Hàm thuần — không đọc DOM, không đọc scene. Thứ của scene (đang ngồi…) truyền qua `opts`.
 *
 * Dàn cảnh khai quyền đi lại / xoay bằng `UiState.stageControl` (nhóm B dùng):
 *   ui.set({ stageControl: { move: false } })  → khóa đi lại (kể cả lúc quest chờ hành động) tới khi trả lại
 *   ui.set({ stageControl: { move: true } })   → cho đi lại TRONG lúc thoại (mặc định thoại không cho đi)
 *   ui.set({ stageControl: { look: false } })  → camera đạo diễn giữ khung (không cho xoay)
 *   ui.set({ stageControl: null })             → về mặc định (cancelAll cũng tự xóa)
 * "Đang ngồi" đọc từ scene (`dayScene.playerSeated()` — cue `motion: 'sit'`; phòng 2026: `hubScene.isSitting`):
 * trong thoại thì giữ tại ghế dù `stageControl.move === true`; ngoài thoại bấm đi là đứng dậy như trước.
 */
import type { UiState } from '../../ui/game/store';

/** Popup xin khảo sát chỉ hiện (và chỉ khóa điều khiển) khi màn đã yên: không đè bảng kết Trang, thoại, thông báo, bảng. */
export const surveyAskVisible = (s: Pick<UiState, 'surveyAsk' | 'mode' | 'dayEnd' | 'fade' | 'dialogue' | 'narrator' | 'notice' | 'choice' | 'panel' | 'feedback' | 'thanksLetter' | 'minigame' | 'photo' | 'profile'>): boolean =>
  !!s.surveyAsk && !!s.mode && !s.dayEnd && !s.fade.on && !s.dialogue && !s.narrator && !s.notice && !s.choice && !s.panel && !s.feedback && s.thanksLetter == null && !s.minigame && !s.photo && !s.profile;

export interface ControlPermissions { move: boolean; look: boolean; interact: boolean; advance: boolean }

/** Lớp đang giữ đầu vào. 'reading' = đọc sổ/hộp đang có thoại; 'ui' = form, menu, bảng, minigame, lựa chọn… */
export type ControlLayer = 'fade' | 'ui' | 'reading' | 'dialogue' | 'narrator' | 'play';

/** Các trường UiState mà cổng cần đọc. */
export type ControlGateUi = Pick<UiState,
  'fade' | 'dialogue' | 'narrator' | 'choice' | 'profile' | 'endPrompt' | 'dayEnd' | 'minigame' | 'notice' | 'panel'
  | 'feedback' | 'thanksLetter' | 'a2hsCard' | 'accountGate' | 'photo' | 'stageControl' | 'surveyAsk' | 'replayAsk' | 'mode'>;

export interface ControlGateOptions {
  /** Người chơi đang ngồi theo dàn cảnh (giữ tại ghế tới cue đứng dậy). */
  seated?: boolean;
}

/** Bảng đọc (sổ, Hộp Kỷ Vật): khi có thoại, chạm vùng đọc trống / vùng cảnh ngoài bảng thì qua thoại. */
export const READING_PANELS: ReadonlySet<NonNullable<UiState['panel']>> = new Set(['book', 'box', 'box3d', 'notebook']);

export const NO_CONTROL: Readonly<ControlPermissions> = Object.freeze({ move: false, look: false, interact: false, advance: false });

export function controlLayer(s: ControlGateUi): ControlLayer {
  if (s.fade.on) return 'fade';
  if (s.replayAsk || surveyAskVisible(s)) return 'ui';
  const talking = !!(s.dialogue || s.narrator);
  if (s.panel) return talking && READING_PANELS.has(s.panel) ? 'reading' : 'ui';
  if (s.choice || s.profile || s.endPrompt || s.dayEnd || s.minigame || s.notice || s.feedback || s.thanksLetter != null || s.a2hsCard || s.accountGate) return 'ui';
  // Ảnh hẹn giờ: lúc đếm ngược (chưa tạo dáng) người chơi tự chạy vào chỗ → coi như đang chơi; các pha khác là màn ảnh.
  if (s.photo && (s.photo.phase !== 'countdown' || s.photo.posed)) return 'ui';
  if (s.dialogue) return 'dialogue';
  if (s.narrator) return 'narrator';
  return 'play';
}

export function controlPermissions(s: ControlGateUi, opts: ControlGateOptions = {}): ControlPermissions {
  const stage = s.stageControl ?? null;
  const stageMoveLock = stage?.move === false;
  const look = stage?.look !== false;
  switch (controlLayer(s)) {
    case 'fade':
    case 'ui':
      return { ...NO_CONTROL };
    case 'reading':
      // Giữ người chơi tại chỗ, giữ góc đọc; chạm vùng đọc trống (hoặc vùng cảnh ngoài bảng) qua thoại.
      return { move: false, look: false, interact: false, advance: true };
    case 'dialogue':
      // Thoại trong cảnh 3D: giữ-kéo để xoay, bấm đơn qua thoại, tương tác quest chờ câu cuối.
      return { move: stage?.move === true && !opts.seated, look, interact: false, advance: true };
    case 'narrator':
      // Lời dẫn trước giờ không khóa đi lại (narrativeRunner) → giữ như cũ, trừ khi dàn cảnh khóa hoặc đang ngồi.
      // Lời dẫn có ảnh nền phủ màn hình thì cảnh 3D bị che → không xoay.
      return { move: !stageMoveLock && !opts.seated, look: look && !s.narrator?.backdrop, interact: false, advance: true };
    case 'play':
      return { move: !stageMoveLock, look, interact: true, advance: false };
  }
}

export const samePermissions = (a: ControlPermissions | null | undefined, b: ControlPermissions | null | undefined) =>
  !!a && !!b && a.move === b.move && a.look === b.look && a.interact === b.interact && a.advance === b.advance;

/** Phần input mà bộ đồng bộ cần (để test không phải dựng input thật). */
export interface ControlSyncInput {
  /** Buông mọi phím/nút tròn đang giữ; phím còn giữ phải nhấn lại mới tính. */
  releaseHeld(): void;
}

/**
 * Đẩy quyền đang có lên `UiState.controls` (HUD đọc để hiện/ẩn nút tròn) khi đổi, và buông phím/nút tròn đang giữ
 * mỗi khi quyền đi lại đổi (vào/ra thoại, form, fade…) — giữ W suốt đoạn thoại không làm nhân vật tự đi khi thoại xong.
 */
export function createControlSync(ui: { get(): Pick<UiState, 'controls'>; set(p: Partial<UiState>): void }, input: ControlSyncInput) {
  return (perm: ControlPermissions) => {
    const prev = ui.get().controls;
    if (samePermissions(prev, perm)) return;
    if (prev && prev.move !== perm.move) input.releaseHeld();
    ui.set({ controls: perm });
  };
}
