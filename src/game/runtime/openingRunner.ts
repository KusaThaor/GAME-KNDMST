/**
 * Cảnh mở đầu (config/opening.ts): tutorial → countdown → approaching → arrived → meeting → tắt.
 * Tutorial đi từng bước theo thứ tự TUTORIAL_STEPS: làm đúng việc của bước đang hiện mới được khen rồi sang bước kế.
 * Logic thuần theo nhịp `tick` của game (không dùng setTimeout) nên đứng yên khi mở menu/thẻ bối cảnh và test được.
 */
import { OPENING_TIMING, TUTORIAL_GOALS, TUTORIAL_STEPS, type DayOpening, type TutorialStepId } from '../../config/opening';
import type { MoveIntent } from '../../actors/player/controller';
import type { UiState, UiStore } from '../../ui/game/store';

export type OpeningPhase = 'off' | 'tutorial' | 'countdown' | 'approaching' | 'arrived' | 'meeting';

export interface OpeningTick {
  /** true = đang có thẻ bối cảnh / bảng / thoại: đồng hồ đứng yên, thao tác không tính. */
  paused: boolean;
  move: MoveIntent | null;
  look: { dx: number; dy: number } | null;
  /** Bước Main đang chờ — đổi khác bước mở đầu nghĩa là đã nói chuyện xong. */
  stepId: string | null;
}

export interface OpeningRunnerDeps {
  ui: UiStore;
  /** Cho nhân vật chạy tới người chơi; trả true khi đã tới nơi, false khi cảnh bị hủy. */
  approach: (actor: string) => Promise<boolean>;
  /** Nhân vật đã tới nơi: phát lời dẫn + thoại của bước. */
  meet: (actor: string) => void;
}

/** Thanh tiến độ vẽ lại theo nấc, khỏi cập nhật giao diện mỗi khung hình. */
const PROGRESS_NOTCHES = 20;

export function createOpeningRunner({ ui, approach, meet }: OpeningRunnerDeps) {
  let phase: OpeningPhase = 'off';
  let def: DayOpening | null = null;
  let generation = 0;
  let index = 0;
  /** Lượng đã làm của bước đang hiện (giây giữ chạy, hoặc pixel đã kéo). */
  let amount = 0;
  let finished = false;
  let praiseLeft = 0, stuck = 0, waited = 0;

  const current = (): TutorialStepId => TUTORIAL_STEPS[index].id;
  const progress = () => {
    if (finished) return 1;
    const goal = current() === 'run' ? TUTORIAL_GOALS.run_hold_s : current() === 'look' ? TUTORIAL_GOALS.look_px : 1;
    return Math.floor(Math.min(1, amount / goal) * PROGRESS_NOTCHES) / PROGRESS_NOTCHES;
  };
  const publish = () => {
    const next: NonNullable<UiState['keyHint']> = {
      step: current(), index, total: TUTORIAL_STEPS.length, progress: progress(), done: finished,
      canSkip: !finished && stuck >= OPENING_TIMING.stuck_help_s,
    };
    const prev = ui.get().keyHint;
    if (prev && prev.step === next.step && prev.progress === next.progress && prev.done === next.done && prev.canSkip === next.canSkip) return;
    ui.set({ keyHint: next });
  };
  const hideCard = () => { if (ui.get().keyHint) ui.set({ keyHint: null }); };
  const clearStep = () => { amount = 0; finished = false; praiseLeft = 0; stuck = 0; };

  function reset() {
    generation++;
    phase = 'off'; def = null; index = 0; waited = 0;
    clearStep();
    hideCard();
  }

  function start(next: DayOpening, opts: { tutorial: boolean }) {
    reset();
    def = next;
    if (opts.tutorial) { phase = 'tutorial'; publish(); } else phase = 'countdown';
  }

  /** Sang bước kế; hết bước thì đóng thoại hướng dẫn và bắt đầu chờ (coi như đã chờ sẵn `alreadyWaited` giây). */
  function advance(alreadyWaited: number) {
    if (index + 1 < TUTORIAL_STEPS.length) { index++; clearStep(); publish(); return; }
    phase = 'countdown';
    waited = alreadyWaited;
    hideCard();
  }

  function complete() {
    finished = true;
    praiseLeft = OPENING_TIMING.step_praise_s;
    publish();
  }

  /** Qua bước đang hiện mà không cần làm: nút chốt chặn kẹt, và bot kiểm thử. */
  function skip() {
    if (phase === 'tutorial') advance(0);
  }

  function tickTutorial(dt: number, t: OpeningTick) {
    if (finished) {
      praiseLeft -= dt;
      if (praiseLeft <= 0) advance(OPENING_TIMING.step_praise_s);
      return;
    }
    stuck += dt;
    const step = current();
    if (step === 'run' && t.move?.run && (t.move.forward || t.move.strafe)) amount += dt;
    if (step === 'look' && t.look) amount += Math.abs(t.look.dx) + Math.abs(t.look.dy);
    // trừ sai số cộng dồn số thực khi cộng nhiều nhịp dt nhỏ
    if ((step === 'run' && amount >= TUTORIAL_GOALS.run_hold_s - 1e-9) || (step === 'look' && amount >= TUTORIAL_GOALS.look_px)) complete();
    else publish();
  }

  function startApproach() {
    const actor = def!.actor;
    const mine = generation;
    phase = 'approaching';
    hideCard();
    void approach(actor).then((arrived) => {
      if (mine === generation && arrived) phase = 'arrived';
    });
  }

  function tick(dt: number, t: OpeningTick) {
    if (phase === 'off') return;
    if (phase === 'meeting') { if (t.stepId !== def!.stepId) reset(); return; }
    if (phase === 'approaching' || t.paused) return;
    // Bắt chuyện ở nhịp đầu tiên không bị tạm dừng: đang mở menu thì lời dẫn không phát chìm bên dưới.
    if (phase === 'arrived') { phase = 'meeting'; meet(def!.actor); return; }
    if (phase === 'tutorial') { tickTutorial(dt, t); return; }
    waited += dt;
    if (waited >= OPENING_TIMING.approach_delay_s) startApproach();
  }

  return {
    start,
    reset,
    skip,
    tick,
    /** Người chơi vừa chụp ảnh (phím C / nút máy ảnh). Chỉ tính khi đúng bước chụp ảnh đang hiện. */
    notePhoto: () => { if (phase === 'tutorial' && !finished && current() === 'photo') complete(); },
    active: () => phase !== 'off',
    phase: () => phase,
    /** Nhân vật đang được cảnh mở đầu "giữ": chưa cho bấm E, chưa hiện bong bóng thoại. */
    heldActor: (): string | null => (phase === 'off' ? null : def!.actor),
    /** Khóa di chuyển (vẫn xoay camera được) từ lúc nhân vật chạy tới tới khi xong đoạn thoại. */
    frozen: () => phase === 'approaching' || phase === 'arrived' || phase === 'meeting',
  };
}

export type OpeningRunner = ReturnType<typeof createOpeningRunner>;
