/**
 * Cảnh mở đầu Trang 1: hướng dẫn điều khiển (chạy / chụp ảnh / xoay camera) → đợi ~5 s → Đức tự chạy tới → vào thoại.
 */
import { describe, expect, it } from 'vitest';
import { findDayOpening, OPENING_TIMING, TUTORIAL_GOALS } from '../../src/config/opening';
import { createOpeningRunner } from '../../src/game/runtime/openingRunner';
import { createUiStore } from '../../src/ui/game/store';

const DEF = findDayOpening('d.g06.01', 'q_m1_main_01.s01')!;
const RUN = { forward: 1, strafe: 0, run: true };
const WALK = { forward: 1, strafe: 0, run: false };

function harness(arrives = true) {
  const ui = createUiStore();
  const log: string[] = [];
  const runner = createOpeningRunner({
    ui,
    approach: async (actor) => { log.push(`approach:${actor}`); return arrives; },
    meet: (actor) => { log.push(`meet:${actor}`); },
  });
  const tick = (dt: number, over: Partial<{ paused: boolean; move: typeof RUN | null; look: { dx: number; dy: number } | null; stepId: string | null }> = {}) =>
    runner.tick(dt, { paused: false, move: null, look: null, stepId: DEF.stepId, ...over });
  /** Chạy `seconds` giây theo nhịp 0,1 s. */
  const wait = (seconds: number, over: Parameters<typeof tick>[1] = {}) => { for (let t = 0; t < seconds - 1e-9; t += 0.1) tick(0.1, over); };
  const done = () => Object.fromEntries((ui.get().keyHint?.steps ?? []).map((s) => [s.id, s.done]));
  const finishTutorial = () => {
    wait(TUTORIAL_GOALS.run_hold_s + 0.1, { move: RUN });
    runner.notePhoto();
    tick(0.1, { look: { dx: TUTORIAL_GOALS.look_px + 1, dy: 0 } });
  };
  return { ui, runner, log, tick, wait, done, finishTutorial };
}
const flush = () => new Promise<void>((r) => setTimeout(r, 0));

describe('cấu hình cảnh mở đầu', () => {
  it('chỉ Trang 1 bước s01 có cảnh mở đầu, người chạy tới là Đức (NPC_A); đợi 5–6 giây', () => {
    expect(DEF.actor).toBe('NPC_A');
    expect(findDayOpening('d.g06.01', 'q_m1_main_01.s02')).toBeNull();
    expect(findDayOpening('d.g07.01', 'q_m1_main_02.s01')).toBeNull();
    expect(OPENING_TIMING.approach_delay_s).toBeGreaterThanOrEqual(5);
    expect(OPENING_TIMING.approach_delay_s).toBeLessThanOrEqual(6);
  });
});

describe('hướng dẫn điều khiển', () => {
  it('mở ra 3 bước đúng thứ tự, chưa bước nào xong, và giữ Đức lại (không cho bấm E)', () => {
    const h = harness();
    h.runner.start(DEF, { tutorial: true });
    expect(h.ui.get().keyHint?.steps.map((s) => s.id)).toEqual(['run', 'photo', 'look']);
    expect(h.done()).toEqual({ run: false, photo: false, look: false });
    expect(h.runner.heldActor()).toBe('NPC_A');
    expect(h.runner.frozen()).toBe(false);
  });

  it('đi bộ không tính là chạy; giữ chạy đủ lâu mới đánh dấu; xoay camera phải đủ xa', () => {
    const h = harness();
    h.runner.start(DEF, { tutorial: true });
    h.wait(2, { move: WALK });
    expect(h.done().run).toBe(false);
    h.wait(TUTORIAL_GOALS.run_hold_s + 0.1, { move: RUN });
    expect(h.done().run).toBe(true);
    h.tick(0.1, { look: { dx: 5, dy: 0 } });
    expect(h.done().look).toBe(false);
    h.tick(0.1, { look: { dx: TUTORIAL_GOALS.look_px, dy: 0 } });
    expect(h.done().look).toBe(true);
    h.runner.notePhoto();
    expect(h.done().photo).toBe(true);
  });

  it('đang có thẻ bối cảnh / bảng mở (paused) thì thao tác không được tính và đồng hồ đứng yên', () => {
    const h = harness();
    h.runner.start(DEF, { tutorial: true });
    h.wait(OPENING_TIMING.tutorial_idle_s + 10, { paused: true, move: RUN, look: { dx: 500, dy: 0 } });
    expect(h.done()).toEqual({ run: false, photo: false, look: false });
    expect(h.log).toEqual([]);
  });

  it('đủ 3 bước: thẻ hiện dấu xong một lát rồi ẩn; Đức chỉ chạy tới sau đúng thời gian đợi, và chỉ một lần', async () => {
    const h = harness();
    h.runner.start(DEF, { tutorial: true });
    h.finishTutorial();
    expect(h.done()).toEqual({ run: true, photo: true, look: true });
    h.wait(OPENING_TIMING.tutorial_linger_s + 0.1);
    expect(h.ui.get().keyHint).toBeNull();
    h.wait(OPENING_TIMING.approach_delay_s - OPENING_TIMING.tutorial_linger_s - 0.4);
    expect(h.log).toEqual([]);
    h.wait(1);
    await flush();
    h.wait(5);
    expect(h.log).toEqual(['approach:NPC_A', 'meet:NPC_A']);
  });

  it('bấm "Bỏ qua": thẻ ẩn ngay, Đức vẫn chạy tới sau thời gian đợi', async () => {
    const h = harness();
    h.runner.start(DEF, { tutorial: true });
    h.runner.skip();
    expect(h.ui.get().keyHint).toBeNull();
    h.wait(OPENING_TIMING.approach_delay_s + 0.2);
    await flush();
    h.tick(0.1);
    expect(h.log).toEqual(['approach:NPC_A', 'meet:NPC_A']);
  });

  it('không làm gì cả: hết thời gian chờ thì tự bỏ hướng dẫn (không kẹt cốt truyện)', async () => {
    const h = harness();
    h.runner.start(DEF, { tutorial: true });
    h.wait(OPENING_TIMING.tutorial_idle_s + OPENING_TIMING.approach_delay_s + 0.5);
    await flush();
    h.tick(0.1);
    expect(h.ui.get().keyHint).toBeNull();
    expect(h.log).toEqual(['approach:NPC_A', 'meet:NPC_A']);
  });

  it('xem lại Ngày (không hướng dẫn): không hiện thẻ, Đức chạy tới sau thời gian đợi', async () => {
    const h = harness();
    h.runner.start(DEF, { tutorial: false });
    expect(h.ui.get().keyHint).toBeNull();
    h.wait(OPENING_TIMING.approach_delay_s + 0.2);
    await flush();
    h.tick(0.1);
    expect(h.log).toEqual(['approach:NPC_A', 'meet:NPC_A']);
  });
});

describe('Đức chạy tới và bắt chuyện', () => {
  it('khóa di chuyển từ lúc Đức chạy tới tới khi xong bước nói chuyện, rồi trả lại', async () => {
    const h = harness();
    h.runner.start(DEF, { tutorial: false });
    h.wait(OPENING_TIMING.approach_delay_s + 0.2);
    expect(h.runner.frozen()).toBe(true);
    await flush();
    h.wait(1);
    expect(h.runner.frozen()).toBe(true);
    expect(h.runner.heldActor()).toBe('NPC_A');
    h.tick(0.1, { stepId: 'q_m1_main_01.s02' });
    expect(h.runner.frozen()).toBe(false);
    expect(h.runner.heldActor()).toBeNull();
    expect(h.runner.active()).toBe(false);
  });

  it('Đức tới đúng lúc đang mở menu: đợi đóng menu rồi mới phát lời dẫn + thoại', async () => {
    const h = harness();
    h.runner.start(DEF, { tutorial: false });
    h.wait(OPENING_TIMING.approach_delay_s + 0.2);
    await flush();
    h.wait(3, { paused: true });
    expect(h.log).toEqual(['approach:NPC_A']);
    expect(h.runner.frozen()).toBe(true);
    h.tick(0.1);
    h.tick(0.1);
    expect(h.log).toEqual(['approach:NPC_A', 'meet:NPC_A']);
  });

  it('rời cảnh khi Đức đang chạy: không bắt chuyện nữa', async () => {
    const h = harness();
    h.runner.start(DEF, { tutorial: false });
    h.wait(OPENING_TIMING.approach_delay_s + 0.2);
    h.runner.reset();
    await flush();
    expect(h.log).toEqual(['approach:NPC_A']);
    expect(h.runner.heldActor()).toBeNull();
    expect(h.ui.get().keyHint).toBeNull();
  });

  it('cảnh bị hủy giữa chừng (approach trả false): không bắt chuyện', async () => {
    const h = harness(false);
    h.runner.start(DEF, { tutorial: false });
    h.wait(OPENING_TIMING.approach_delay_s + 0.2);
    await flush();
    expect(h.log).toEqual(['approach:NPC_A']);
  });
});
