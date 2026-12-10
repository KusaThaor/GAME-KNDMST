import { describe, expect, it, vi } from 'vitest';
import type { Step } from '../../src/content/types';
import { indexContent } from '../../src/content/indexContent';
import { EventBus } from '../../src/core/eventBus';
import { newSave } from '../../src/core/save';
import { getMinigame } from '../../src/game/minigames/registry';
import {
  DEFAULT_WISH_OPTIONS,
  FOLD_BOAT,
  FoldBoatLogic,
  resolveWishOptions,
} from '../../src/game/minigames/games/mg_fold_boat';
import type { MinigameHost } from '../../src/game/minigames/host';
import type { MinigameResult } from '../../src/game/minigames/types';
import { CIPHERS } from '../../src/content/ciphers';
import { createMinigameRunner } from '../../src/game/runtime/minigameRunner';
import { createPresentationQueue } from '../../src/game/runtime/presentationQueue';
import { createStepHooks } from '../../src/game/runtime/stepHooks';
import type { QuestEngine } from '../../src/systems/questEngine';
import { createUiStore } from '../../src/ui/game/store';
import { makeConfig, makePack } from './fixtures/pack';

describe('mg_fold_boat — đăng ký trò', () => {
  it('có trong registry, kiểu special, tiêu đề đúng và luật 1–3 dòng', () => {
    const game = getMinigame('mg_fold_boat');
    expect(game.id).toBe('mg_fold_boat');
    expect(game.title).toBe('Gấp thuyền giấy');
    expect(game.kind).toBe('special');
    expect(game.rules.lines.length).toBeGreaterThan(0);
    expect(game.rules.lines.length).toBeLessThanOrEqual(3);
  });
});

describe('FoldBoatLogic — 3 nhịp gấp → chọn → tự ghi', () => {
  const swipeCurrentFold = (logic: FoldBoatLogic) => {
    const pts = logic.currentFold!.checkpoints;
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (pts.length <= 4) {
      return logic.swipeFold(first.x, first.y, last.x, last.y);
    }
    const mid = pts[Math.floor(pts.length / 2)];
    logic.swipeFold(first.x, first.y, mid.x, mid.y);
    return logic.swipeFold(mid.x, mid.y, last.x, last.y);
  };

  it('nhịp 1 (fold): chạm 1 điểm không qua nếp; vuốt dọc 4 nếp gấp thì sang nhịp chọn điều ước (không có thua)', () => {
    const logic = new FoldBoatLogic();
    expect(logic.phase).toBe('fold');
    expect(logic.foldStep).toBe(0);

    // Chạm một điểm đơn lẻ giữa nếp 1 chỉ trúng tối đa các chốt gần, chưa hoàn thành nếp
    expect(logic.swipeFold(240, 155)).toBe(false);
    expect(logic.foldStep).toBe(0);
    expect(logic.foldHitCount).toBeGreaterThan(0);
    expect(logic.chooseWish('friendship')).toBe(false);

    // Vuốt đủ 4 bước nếp gấp
    for (let s = 0; s < FOLD_BOAT.steps.length; s++) {
      expect(swipeCurrentFold(logic)).toBe(true);
    }
    expect(logic.phase).toBe('wish');
  });

  it('nhịp 1 hỗ trợ bàn phím Space/Enter hoàn thành từng nếp', () => {
    const logic = new FoldBoatLogic();
    for (let s = 0; s < FOLD_BOAT.steps.length; s++) {
      expect(logic.completeCurrentFold()).toBe(true);
    }
    expect(logic.phase).toBe('wish');
    expect(logic.completeCurrentFold()).toBe(false);
  });

  it('nhịp 2 (wish): dùng 3 điều ước mặc định hoặc đọc từ wish_options, hỗ trợ chọn theo id hoặc chỉ số', () => {
    expect(resolveWishOptions(undefined)).toEqual(DEFAULT_WISH_OPTIONS);
    expect(resolveWishOptions([])).toEqual(DEFAULT_WISH_OPTIONS);
    expect(resolveWishOptions([{ id: 'custom', text: 'Chạy thiệt xa' }])).toEqual([
      { id: 'custom', text: 'Chạy thiệt xa' },
    ]);

    const logic = new FoldBoatLogic();
    for (let s = 0; s < FOLD_BOAT.steps.length; s++) logic.completeCurrentFold();
    expect(logic.wishOptions).toEqual(DEFAULT_WISH_OPTIONS);
    expect(logic.chooseWish('unknown')).toBe(false);
    expect(logic.chooseWish(99)).toBe(false);

    expect(logic.chooseWish(1)).toBe(true);
    expect(logic.selectedWish).toEqual(DEFAULT_WISH_OPTIONS[1]);
    expect(logic.phase).toBe('write');
  });

  it('nhịp 3 (write): kéo nét ngoài cánh buồm không tính; tô đạt ≥ 85% điểm hướng dẫn → done, 3 sao', () => {
    const logic = new FoldBoatLogic();
    for (let s = 0; s < FOLD_BOAT.steps.length; s++) logic.completeCurrentFold();
    logic.chooseWish('friendship');

    // Nét vẽ nằm ngoài vùng cánh buồm
    expect(logic.traceWrite(10, 10, 80, 80)).toBe(0);
    expect(logic.phase).toBe('write');

    // Tô hàng 1 (6/12 = 50% < 85%)
    logic.traceWrite(170, 140, 310, 140);
    expect(logic.writeProgress).toBeCloseTo(0.5);
    expect(logic.phase).toBe('write');

    // Tô hàng 2 → đủ 12/12 (100% ≥ 85%) → done
    const pct = logic.traceWrite(170, 168, 310, 168);
    expect(pct).toBe(1);
    expect(logic.phase).toBe('done');
    expect(logic.result()).toEqual({ result: 'complete', stars: 3 });
  });

  it('nhịp 3 hỗ trợ giữ Space (advanceWriteByKey) để tô đủ ngưỡng và hoàn thành', () => {
    const logic = new FoldBoatLogic();
    for (let s = 0; s < FOLD_BOAT.steps.length; s++) logic.completeCurrentFold();
    logic.chooseWish('secret');

    logic.advanceWriteByKey(FOLD_BOAT.keyWriteTotalMs / 2);
    expect(logic.phase).toBe('write');
    expect(logic.writeProgress).toBeLessThan(FOLD_BOAT.writeDoneRatio);

    logic.advanceWriteByKey(FOLD_BOAT.keyWriteTotalMs / 2);
    expect(logic.phase).toBe('done');
    expect(logic.result()).toEqual({ result: 'complete', stars: 3 });
  });
});

/** Chốt một lượt đạt rồi đi tiếp (màn luật không còn "Bỏ qua"; bỏ ván không hoàn thành bước — GDD Trang 1 v0.4 §13). */
const pass = (host: MinigameHost, round: MinigameResult = { result: 'complete' }) => { host.settle(round); host.next(); };

describe('minigameRunner — nối stage/after và điều ước giữa mg_fold_boat ↔ mg_boat', () => {
  function makeRunnerDeps(opts: { hookAfterResult?: boolean; log?: string[] } = {}) {
    const save = newSave('test');
    const bus = new EventBus();
    const ui = createUiStore();
    const idx = indexContent(makePack(), makeConfig());
    const complete = vi.fn();
    const recordMinigameChoice = vi.fn(() => true);
    const engine = {
      dayId: 'd.g07.01',
      flag: (n: string) => save.flags[n],
      conditions: { flag: (n: string) => save.flags[n], questCompleted: () => false, dayCompleted: () => false },
      complete,
      recordMinigameChoice,
    } as unknown as QuestEngine;

    const hooks = createStepHooks([
      {
        id: 'test-hook',
        stage: (_s, at) => { opts.log?.push(`stage:${JSON.stringify(at)}`); },
        after: () => {
          opts.log?.push('after');
          return opts.hookAfterResult ?? true;
        },
      },
    ]);

    let queue!: ReturnType<typeof createPresentationQueue>;
    const runMinigame = createMinigameRunner({ save, bus, engine, ui, getQueue: () => queue });
    queue = createPresentationQueue({
      idx,
      save,
      engine,
      ui,
      introId: 'q_hub_pd_01',
      profile: () => ({ player_name: 'An', gender: 'male' }),
      fmt: (t) => t,
      getDayScene: () => null,
      refreshHud: () => {},
      runPhoto: async () => {},
      runMinigame,
      hooks,
    });

    return { save, bus, ui, complete, recordMinigameChoice, queue, runMinigame };
  }

  it('gọi hooks.stage(s, "end") và hooks.after(s, alive) trước engine.complete; after=false thì dừng', async () => {
    const log: string[] = [];
    const { ui, complete, runMinigame } = makeRunnerDeps({ log });
    const step: Extract<Step, { kind: 'minigame' }> = {
      id: 'q_m1_main_02.s03',
      kind: 'minigame',
      game: 'mg_fold_boat',
      stage: [{ cue: 'motion', actor: 'NPC_C', motion: 'cheer', at: 'end' }],
    };

    const p = runMinigame(step, () => true);
    await Promise.resolve();
    pass(ui.get().minigame!);
    await p;

    expect(log).toEqual(['stage:"end"', 'after']);
    expect(complete).toHaveBeenCalledExactlyOnceWith(step.id);

    // Nếu after trả false thì không gọi engine.complete
    const logBlocked: string[] = [];
    const blocked = makeRunnerDeps({ log: logBlocked, hookAfterResult: false });
    const p2 = blocked.runMinigame(step, () => true);
    await Promise.resolve();
    pass(blocked.ui.get().minigame!);
    await p2;
    expect(logBlocked).toEqual(['stage:"end"', 'after']);
    expect(blocked.complete).not.toHaveBeenCalled();
  });

  it('mg_fold_boat xong ghi m1.boat_wish (và m1.wish nếu chưa có); mg_boat nạp wish_text vào mg.mg_boat.data.wish_text', async () => {
    const { save, ui, runMinigame } = makeRunnerDeps();
    const foldStep: Extract<Step, { kind: 'minigame' }> = {
      id: 'q_m1_main_02.s03',
      kind: 'minigame',
      game: 'mg_fold_boat',
    };

    const pFold = runMinigame(foldStep, () => true);
    await Promise.resolve();
    const foldHost = ui.get().minigame!;
    // Giả lập mg_fold_boat lưu điều ước trước khi hoàn thành
    save.flags['mg.mg_fold_boat.data.wish'] = JSON.stringify('fun');
    save.flags['mg.mg_fold_boat.data.wish_text'] = JSON.stringify('Lớp 7 vui hơn lớp 6');
    pass(foldHost);
    await pFold;

    expect(save.flags['m1.boat_wish']).toBe('fun');
    expect(save.flags['m1.wish']).toBe('fun');

    // Chạy tiếp mg_boat → tự nạp wish_text vào mg.mg_boat.data.wish_text
    const boatStep: Extract<Step, { kind: 'minigame' }> = {
      id: 'q_m1_main_02.s04',
      kind: 'minigame',
      game: 'mg_boat',
    };
    const pBoat = runMinigame(boatStep, () => true);
    await Promise.resolve();
    expect(save.flags['mg.mg_boat.data.wish_text']).toBe(JSON.stringify('Lớp 7 vui hơn lớp 6'));
    pass(ui.get().minigame!);
    await pBoat;
  });

  it('R-D5: step.choice → đưa choice_options vào trò, xóa lựa chọn cũ; xong ván thì engine.recordMinigameChoice với id đã chọn', async () => {
    const { save, ui, runMinigame, recordMinigameChoice, complete } = makeRunnerDeps();
    save.flags['mg.mg_fold_boat.data.choice'] = JSON.stringify('secret');   // lựa chọn cũ của lần chơi trước
    const step: Extract<Step, { kind: 'minigame' }> = {
      id: 'q_m1_main_02.s06',
      kind: 'minigame',
      game: 'mg_fold_boat',
      choice: {
        choice_id: 'c_m1_02_wish',
        measured: true,
        options: [
          { id: 'friendship', tone: 'gentle', text: 'Mai mốt vẫn chơi chung vầy.' },
          { id: 'fun', tone: 'playful', text: 'Lớp 7 vui hơn lớp 6.' },
        ],
      },
    };
    const p = runMinigame(step, () => true);
    await Promise.resolve();
    expect(JSON.parse(save.flags['mg.mg_fold_boat.data.choice_options'] as string)).toEqual([
      { id: 'friendship', text: 'Mai mốt vẫn chơi chung vầy.' },
      { id: 'fun', text: 'Lớp 7 vui hơn lớp 6.' },
    ]);
    expect(save.flags['mg.mg_fold_boat.data.choice']).toBeUndefined();     // không mang lựa chọn cũ sang lần này

    // Bỏ ván (quit) → không ghi lựa chọn, KHÔNG hoàn thành bước (về màn luật); đạt mà chưa chọn → vẫn không ghi
    ui.get().minigame!.quit();
    expect(ui.get().minigame!.phase).toBe('rules');
    expect(complete).not.toHaveBeenCalled();
    pass(ui.get().minigame!);
    await p;
    expect(recordMinigameChoice).not.toHaveBeenCalled();
    expect(complete).toHaveBeenCalledExactlyOnceWith(step.id);

    // Chơi xong có chọn → ghi đúng 1 lần, TRƯỚC engine.complete
    const d2 = makeRunnerDeps();
    const p2 = d2.runMinigame(step, () => true);
    await Promise.resolve();
    d2.save.flags['mg.mg_fold_boat.data.choice'] = JSON.stringify('fun');
    pass(d2.ui.get().minigame!, { result: 'complete', stars: 3 });
    await p2;
    expect(d2.recordMinigameChoice).toHaveBeenCalledExactlyOnceWith('q_m1_main_02.s06', 'fun');
    expect(d2.recordMinigameChoice.mock.invocationCallOrder[0]).toBeLessThan(d2.complete.mock.invocationCallOrder[0]);
  });

  it('mg_boat đọc được điều ước từ flag m1.boat_wish / m1.wish khi chưa có dữ liệu mg_fold_boat', async () => {
    const { save, ui, runMinigame } = makeRunnerDeps();
    save.flags['m1.boat_wish'] = 'friendship';
    const boatStep: Extract<Step, { kind: 'minigame' }> = {
      id: 'q_m1_main_02.s04',
      kind: 'minigame',
      game: 'mg_boat',
    };
    const pBoat = runMinigame(boatStep, () => true);
    await Promise.resolve();
    expect(save.flags['mg.mg_boat.data.wish_text']).toBe(JSON.stringify('Mai mốt vẫn chơi chung vầy'));
    pass(ui.get().minigame!);
    await pBoat;
  });

  it('GDD §13/§7.1: thua 3 lần mới mở Bỏ qua; Bỏ qua → 0 xu, câu dẫn chuyện lời giải TRƯỚC thoại kế, rồi hoàn thành bước', async () => {
    const { save, ui, queue, runMinigame, complete, bus } = makeRunnerDeps();
    save.wallet = { coin: 450, stamp: 50 };
    bus.emit('day_started', { day_id: 'd.g07.01', is_replay: false, resumed: false });
    const saves: string[] = [];
    bus.on('save_requested', (e) => saves.push(e.reason));
    const step: Extract<Step, { kind: 'minigame' }> = {
      id: 'q_m1_main_01.s02b', kind: 'minigame', game: 'mg_cipher', params: { phrase: 'chau' },
      lines: [{ speaker: 'player', text: 'Câu sau mật lệnh' }],
    };
    const p = runMinigame(step, () => true);
    await Promise.resolve();
    const host = ui.get().minigame!;
    for (let i = 1; i <= 3; i++) {
      host.settle({ result: 'lose' });
      expect(host.outcome).toMatchObject({ coin: 0, passed: false, fails: i, canSkip: i === 3 });
      host.next();                                            // thua thì không đi tiếp
    }
    expect(complete).not.toHaveBeenCalled();
    host.skip();
    await new Promise((r) => setTimeout(r, 0));
    expect(ui.get().narrator?.text).toContain(CIPHERS.chau.answer);
    queue.signal('next');
    await new Promise((r) => setTimeout(r, 0));
    expect(ui.get().dialogue?.text).toBe('Câu sau mật lệnh');
    queue.signal('next');
    await p;
    expect(complete).toHaveBeenCalledExactlyOnceWith(step.id);
    expect(save.wallet).toEqual({ coin: 450, stamp: 50 });
    expect(save.mg_runs?.fails).toEqual({});
    expect(saves).toEqual(['minigame_result', 'minigame_result', 'minigame_result', 'minigame_skip']);
  });

  it('GDD §13: lượt đạt cộng +50 một lần (ca 16: 450 → 500), HUD ví đồng bộ', async () => {
    const { save, ui, runMinigame } = makeRunnerDeps();
    save.wallet = { coin: 450, stamp: 50 };
    ui.set({ cosmetics: { roomDecor: {} as never, outfit: {} as never, unlockedIds: [], pagesRestored: 0, gender: 'male', wallet: { coin: 450, stamp: 50 } } });
    const step: Extract<Step, { kind: 'minigame' }> = { id: 'q_m1_main_01.s02', kind: 'minigame', game: 'mg_cipher', params: { phrase: 'duc' } };
    const p = runMinigame(step, () => true);
    await Promise.resolve();
    const host = ui.get().minigame!;
    host.settle({ result: 'win' });
    expect(host.outcome?.coin).toBe(50);
    host.settle({ result: 'win' });                          // chơi lại cùng lượt Trang: không cộng nữa
    expect(host.outcome?.coin).toBe(0);
    host.next(); host.next();
    await p;
    expect(save.wallet).toEqual({ coin: 500, stamp: 50 });
    expect(ui.get().cosmetics?.wallet).toEqual({ coin: 500, stamp: 50 });
  });
});
