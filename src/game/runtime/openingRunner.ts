/**
 * Cảnh mở đầu (config/opening.ts): tutorial → countdown → approaching → arrived → meeting → tắt.
 * Logic thuần theo nhịp `tick` của game (không dùng setTimeout) nên đứng yên khi mở menu/thẻ bối cảnh và test được.
 */
import { OPENING_TIMING, TUTORIAL_GOALS, TUTORIAL_STEPS, type DayOpening, type TutorialStepId } from '../../config/opening';
import type { MoveIntent } from '../../actors/player/controller';
import type { UiStore } from '../../ui/game/store';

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

export function createOpeningRunner({ ui, approach, meet }: OpeningRunnerDeps) {
  let phase: OpeningPhase = 'off';
  let def: DayOpening | null = null;
  let generation = 0;
  let done = new Set<TutorialStepId>();
  let runHeld = 0, lookPx = 0, idle = 0, waited = 0;

  const publish = () => ui.set({ keyHint: { steps: TUTORIAL_STEPS.map((s) => ({ id: s.id, done: done.has(s.id) })) } });
  const hideCard = () => { if (ui.get().keyHint) ui.set({ keyHint: null }); };

  function reset() {
    generation++;
    phase = 'off'; def = null; done = new Set();
    runHeld = lookPx = idle = waited = 0;
    hideCard();
  }

  function start(next: DayOpening, opts: { tutorial: boolean }) {
    reset();
    def = next;
    if (opts.tutorial) { phase = 'tutorial'; publish(); } else phase = 'countdown';
  }

  function mark(id: TutorialStepId) {
    if (phase !== 'tutorial' || done.has(id)) return;
    done.add(id);
    publish();
    if (done.size === TUTORIAL_STEPS.length) phase = 'countdown';   // thẻ còn hiện thêm một lát (tutorial_linger_s)
  }

  function skip() {
    if (phase !== 'tutorial' && phase !== 'countdown') return;
    phase = 'countdown';
    hideCard();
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
    if (phase === 'tutorial') {
      idle += dt;
      if (t.move?.run && (t.move.forward || t.move.strafe)) { runHeld += dt; if (runHeld >= TUTORIAL_GOALS.run_hold_s) mark('run'); }
      if (t.look) { lookPx += Math.abs(t.look.dx) + Math.abs(t.look.dy); if (lookPx >= TUTORIAL_GOALS.look_px) mark('look'); }
      if (idle >= OPENING_TIMING.tutorial_idle_s) skip();
      return;
    }
    waited += dt;
    if (waited >= OPENING_TIMING.tutorial_linger_s) hideCard();
    if (waited >= OPENING_TIMING.approach_delay_s) startApproach();
  }

  return {
    start,
    reset,
    skip,
    tick,
    /** Người chơi vừa chụp ảnh (phím C / nút máy ảnh). */
    notePhoto: () => mark('photo'),
    active: () => phase !== 'off',
    phase: () => phase,
    /** Nhân vật đang được cảnh mở đầu "giữ": chưa cho bấm E, chưa hiện bong bóng thoại. */
    heldActor: (): string | null => (phase === 'off' ? null : def!.actor),
    /** Khóa di chuyển (vẫn xoay camera được) từ lúc nhân vật chạy tới tới khi xong đoạn thoại. */
    frozen: () => phase === 'approaching' || phase === 'arrived' || phase === 'meeting',
  };
}

export type OpeningRunner = ReturnType<typeof createOpeningRunner>;
