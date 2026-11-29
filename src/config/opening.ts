/**
 * Cảnh mở đầu một Ngày: hướng dẫn điều khiển → đợi → nhân vật tự chạy tới → vào thoại (không cần bấm E).
 * Số và câu chữ hướng dẫn chỉnh ở đây, không sửa code. Logic chạy ở game/runtime/openingRunner.ts.
 */
import type { ActorRef } from '../content/types';

export interface DayOpening { dayId: string; stepId: string; /** Nhân vật tự chạy tới (cũng là `with` của bước talk). */ actor: ActorRef }

export const DAY_OPENINGS: DayOpening[] = [
  { dayId: 'd.g06.01', stepId: 'q_m1_main_01.s01', actor: 'NPC_A' },
];

export const findDayOpening = (dayId: string, stepId: string | null | undefined): DayOpening | null =>
  DAY_OPENINGS.find((o) => o.dayId === dayId && o.stepId === stepId) ?? null;

export const OPENING_TIMING = {
  /** Xong (hoặc bỏ qua) hướng dẫn thì đợi bấy nhiêu giây rồi nhân vật chạy tới. */
  approach_delay_s: 5,
  /** Đủ cả 3 bước: giữ thẻ có dấu ✓ thêm bấy nhiêu giây rồi ẩn (nằm trong thời gian đợi ở trên). */
  tutorial_linger_s: 1.2,
  /** Người chơi không làm xong và không bấm "Bỏ qua": sau bấy nhiêu giây tự đóng hướng dẫn để cốt truyện không kẹt. */
  tutorial_idle_s: 45,
};

/** Ngưỡng tính là "đã làm": giữ chạy bao lâu (giây), kéo xoay camera bao nhiêu pixel. */
export const TUTORIAL_GOALS = { run_hold_s: 0.4, look_px: 120 };

export type TutorialStepId = 'run' | 'photo' | 'look';
export const TUTORIAL_STEPS: { id: TutorialStepId; keyboard: string; touch: string }[] = [
  { id: 'run', keyboard: 'Giữ Shift khi đi (WASD) để chạy', touch: 'Kéo nút tròn ra sát mép để chạy' },
  { id: 'photo', keyboard: 'Bấm C để chụp ảnh', touch: 'Chạm nút “Chụp” để chụp ảnh' },
  { id: 'look', keyboard: 'Giữ chuột và kéo để xoay camera', touch: 'Vuốt màn hình để xoay camera' },
];
