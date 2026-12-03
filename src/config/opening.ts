/**
 * Cảnh mở đầu một Ngày: thoại hướng dẫn điều khiển từng bước → đợi → nhân vật tự chạy tới → vào thoại (không cần bấm E).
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
  /** Xong bước hướng dẫn cuối thì đợi bấy nhiêu giây (gồm cả lời khen cuối) rồi nhân vật chạy tới. */
  approach_delay_s: 5,
  /** Làm đúng một bước: giữ lời khen bấy nhiêu giây rồi sang bước kế. */
  step_praise_s: 1.4,
  /**
   * Chốt chặn kẹt: làm mãi một bước không được (phím hỏng, trình duyệt chặn…) thì sau bấy nhiêu giây mới hiện nút
   * qua RIÊNG bước đó. Hướng dẫn không có nút bỏ qua ngay từ đầu và không tự đóng.
   */
  stuck_help_s: 30,
};

/** Làm bao nhiêu thì tính là xong: giữ chạy bao lâu (giây), kéo xoay camera tổng bao nhiêu pixel. */
export const TUTORIAL_GOALS = { run_hold_s: 1.2, look_px: 240 };

export const TUTORIAL_SPEAKER = 'Hướng dẫn';
export const TUTORIAL_STUCK_LABEL = 'Không làm được? Qua bước này';
/** Cảm ứng: thẻ hẹp, nút treo cạnh nút tròn đi nên chữ phải ngắn. */
export const TUTORIAL_STUCK_LABEL_TOUCH = 'Qua bước này';

export type TutorialStepId = 'run' | 'photo' | 'look';
export const TUTORIAL_STEPS: { id: TutorialStepId; keyboard: string; touch: string; praise: string }[] = [
  {
    id: 'run',
    keyboard: 'Đi bằng W A S D, rồi giữ thêm Shift để chạy. Chạy thử một đoạn nào!',
    touch: 'Giữ nút tròn và kéo ra tới vòng ngoài cùng để chạy. Chạy thử một đoạn nào!',
    praise: 'Tuyệt! Bạn biết chạy rồi đó.',
  },
  {
    id: 'photo',
    keyboard: 'Bấm nút “Máy ảnh” để mở máy, rồi bấm nút tròn lớn để chụp một tấm.',
    touch: 'Chạm nút “Chụp” để mở máy ảnh, rồi chạm nút tròn lớn để chụp một tấm.',
    praise: 'Tách! Bạn vừa có tấm ảnh đầu tiên.',
  },
  {
    id: 'look',
    keyboard: 'Giữ chuột và kéo sang hai bên để xoay camera, ngắm quanh sân trường.',
    touch: 'Vuốt trên màn hình sang hai bên để xoay camera, ngắm quanh sân trường.',
    praise: 'Chuẩn luôn! Giờ cứ tự do dạo quanh sân nhé.',
  },
];
