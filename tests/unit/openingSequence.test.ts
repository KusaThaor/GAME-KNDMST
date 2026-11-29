/**
 * Cảnh mở đầu Trang 1: thoại hướng dẫn TỪNG BƯỚC (chạy → chụp ảnh → xoay camera), làm đúng mới qua bước
 * → đợi ~5 s → Đức tự chạy tới → vào thoại.
 */
import { describe, expect, it } from 'vitest';
import { findDayOpening, OPENING_TIMING, TUTORIAL_GOALS, TUTORIAL_STEPS } from '../../src/config/opening';
import { createOpeningRunner, type OpeningTick } from '../../src/game/runtime/openingRunner';
import { createUiStore } from '../../src/ui/game/store';

const DEF = findDayOpening('d.g06.01', 'q_m1_main_01.s01')!;
const RUN = { forward: 1, strafe: 0, run: true };
const WALK = { forward: 1, strafe: 0, run: false };
const DRAG = { dx: 40, dy: 0 };
const PRAISE = OPENING_TIMING.step_praise_s + 0.2;

function harness(arrives = true) {
  const ui = createUiStore();
  const log: string[] = [];
  const runner = createOpeningRunner({
    ui,
    approach: async (actor) => { log.push(`approach:${actor}`); return arrives; },
    meet: (actor) => { log.push(`meet:${actor}`); },
  });
  const tick = (dt: number, over: Partial<OpeningTick> = {}) =>
    runner.tick(dt, { paused: false, move: null, look: null, stepId: DEF.stepId, ...over });
  /** Chạy `seconds` giây theo nhịp 0,1 s. */
  const wait = (seconds: number, over: Partial<OpeningTick> = {}) => { for (let t = 0; t < seconds - 1e-9; t += 0.1) tick(0.1, over); };
  const card = () => ui.get().keyHint;
  const doRun = () => wait(TUTORIAL_GOALS.run_hold_s + 0.1, { move: RUN });
  const doLook = () => { for (let px = 0; px <= TUTORIAL_GOALS.look_px; px += DRAG.dx) tick(0.1, { look: DRAG }); };
  /** Làm đúng cả 3 bước, đợi hết lời khen của bước cuối. */
  const finishTutorial = () => { doRun(); wait(PRAISE); runner.notePhoto(); wait(PRAISE); doLook(); wait(PRAISE); };
  /** Đợi hết thời gian chờ → Đức chạy tới → tới nơi → bắt chuyện. */
  const untilMeet = async () => { wait(OPENING_TIMING.approach_delay_s + 0.2); await new Promise<void>((r) => setTimeout(r, 0)); tick(0.1); };
  return { ui, runner, log, tick, wait, card, doRun, doLook, finishTutorial, untilMeet };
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

  it('mỗi bước có lời hướng dẫn và lời khen riêng cho máy tính lẫn điện thoại', () => {
    expect(TUTORIAL_STEPS.map((s) => s.id)).toEqual(['run', 'photo', 'look']);
    for (const s of TUTORIAL_STEPS) for (const text of [s.keyboard, s.touch, s.praise]) expect(text.length).toBeGreaterThan(8);
  });
});

describe('thoại hướng dẫn từng bước', () => {
  it('mở ở bước 1/3 (chạy), chỉ một việc một lúc, và giữ Đức lại; vẫn đi lại được', () => {
    const h = harness();
    h.runner.start(DEF, { tutorial: true });
    expect(h.card()).toMatchObject({ step: 'run', index: 0, total: 3, progress: 0, done: false, canSkip: false });
    expect(h.runner.heldActor()).toBe('NPC_A');
    expect(h.runner.frozen()).toBe(false);
  });

  it('đi bộ không tính là chạy; thanh tiến độ tăng khi giữ chạy; đủ mới xong bước', () => {
    const h = harness();
    h.runner.start(DEF, { tutorial: true });
    h.wait(3, { move: WALK });
    expect(h.card()).toMatchObject({ step: 'run', progress: 0, done: false });
    h.wait(TUTORIAL_GOALS.run_hold_s / 2, { move: RUN });
    expect(h.card()!.progress).toBeGreaterThan(0.3);
    expect(h.card()!.progress).toBeLessThan(0.7);
    expect(h.card()!.done).toBe(false);
    h.doRun();
    expect(h.card()).toMatchObject({ step: 'run', progress: 1, done: true });
  });

  it('xong một bước thì hiện lời khen một lát rồi mới sang bước kế', () => {
    const h = harness();
    h.runner.start(DEF, { tutorial: true });
    h.doRun();
    h.wait(OPENING_TIMING.step_praise_s - 0.3);
    expect(h.card()).toMatchObject({ step: 'run', done: true });
    h.wait(0.5);
    expect(h.card()).toMatchObject({ step: 'photo', index: 1, progress: 0, done: false });
  });

  it('bắt làm đúng thứ tự: chụp ảnh hay xoay camera trước khi tới lượt thì không tính', () => {
    const h = harness();
    h.runner.start(DEF, { tutorial: true });
    h.runner.notePhoto();
    h.doLook();
    expect(h.card()).toMatchObject({ step: 'run', progress: 0, done: false });
    h.doRun(); h.wait(PRAISE);
    h.wait(1, { move: RUN });
    h.doLook();
    expect(h.card()).toMatchObject({ step: 'photo', done: false });
    h.runner.notePhoto();
    expect(h.card()).toMatchObject({ step: 'photo', done: true });
    h.wait(PRAISE);
    expect(h.card()).toMatchObject({ step: 'look', progress: 0 });
    h.doLook();
    expect(h.card()).toMatchObject({ step: 'look', done: true });
  });

  it('không làm thì không tự qua: đợi rất lâu vẫn ở bước đó và Đức không chạy tới', () => {
    const h = harness();
    h.runner.start(DEF, { tutorial: true });
    h.wait(300);
    expect(h.card()).toMatchObject({ step: 'run', done: false });
    expect(h.log).toEqual([]);
  });

  it('kẹt quá lâu ở một bước mới hiện nút qua bước (phòng khi máy không làm được); bấm chỉ qua ĐÚNG bước đó', () => {
    const h = harness();
    h.runner.start(DEF, { tutorial: true });
    h.wait(OPENING_TIMING.stuck_help_s - 1);
    expect(h.card()!.canSkip).toBe(false);
    h.wait(1.5);
    expect(h.card()!.canSkip).toBe(true);
    h.runner.skip();
    expect(h.card()).toMatchObject({ step: 'photo', done: false, canSkip: false });
    expect(OPENING_TIMING.stuck_help_s).toBeGreaterThanOrEqual(20);
  });

  it('đang có thẻ bối cảnh / bảng mở (paused) thì thao tác không được tính và đồng hồ đứng yên', () => {
    const h = harness();
    h.runner.start(DEF, { tutorial: true });
    h.wait(OPENING_TIMING.stuck_help_s + 10, { paused: true, move: RUN, look: { dx: 500, dy: 0 } });
    expect(h.card()).toMatchObject({ step: 'run', progress: 0, canSkip: false });
    h.doRun();
    h.wait(10, { paused: true });
    expect(h.card()).toMatchObject({ step: 'run', done: true });
  });

  it('đủ 3 bước: hộp thoại đóng; Đức chỉ chạy tới sau đúng thời gian đợi tính từ lúc làm xong, và chỉ một lần', async () => {
    const h = harness();
    h.runner.start(DEF, { tutorial: true });
    h.finishTutorial();
    expect(h.card()).toBeNull();
    h.wait(OPENING_TIMING.approach_delay_s - PRAISE - 0.4);
    expect(h.log).toEqual([]);
    h.wait(1);
    await flush();
    h.wait(5);
    expect(h.log).toEqual(['approach:NPC_A', 'meet:NPC_A']);
  });

  it('xem lại Ngày (không hướng dẫn): không hiện thoại hướng dẫn, Đức chạy tới sau thời gian đợi', async () => {
    const h = harness();
    h.runner.start(DEF, { tutorial: false });
    expect(h.card()).toBeNull();
    await h.untilMeet();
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
    h.tick(0.1);
    expect(h.log).toEqual(['approach:NPC_A']);
    expect(h.runner.heldActor()).toBeNull();
    expect(h.card()).toBeNull();
  });

  it('cảnh bị hủy giữa chừng (approach trả false): không bắt chuyện', async () => {
    const h = harness(false);
    h.runner.start(DEF, { tutorial: false });
    await h.untilMeet();
    expect(h.log).toEqual(['approach:NPC_A']);
  });
});
