import { describe, expect, it, vi, type Mock } from 'vitest';
import { getMg, newSave, recordMg } from '../../src/core/save';
import { MinigameHost } from '../../src/game/minigames/host';
import { getMinigame } from '../../src/game/minigames/registry';
import type { MinigameCtx, MinigameResult } from '../../src/game/minigames/types';
import type { RoundOutcome } from '../../src/systems/rewards';

function setup(id = 'mg_demo', opponentId: string | null = null,
  opts: { closable?: boolean; params?: Record<string, unknown>; outcome?: (round: MinigameResult) => RoundOutcome } = {}) {
  let time = 0;
  let ctx: MinigameCtx;
  const instance = { pause: vi.fn(), resume: vi.fn(), dispose: vi.fn() };
  const save = newSave('test');
  const finished = vi.fn((round: MinigameResult, _duration: number) => {
    if (round.result !== 'quit') recordMg(save, id, round, opponentId, 'story');
    return round.result === 'quit' ? undefined : opts.outcome?.(round);
  });
  const hooks = { changed: vi.fn(), started: vi.fn(), finished, next: vi.fn(), skip: vi.fn(),
    ...(opts.closable ? { close: vi.fn() } : {}) } as { changed: Mock; started: Mock; finished: typeof finished; next: Mock; skip: Mock; close?: Mock };
  const game = { ...getMinigame(id), mount(_el: HTMLElement, context: MinigameCtx) {
    ctx = context;
    return instance;
  } };
  const host = new MinigameHost(game, false, { opponentId, difficulty: null, params: opts.params,
    save: { get: vi.fn(), set: vi.fn() } }, hooks, () => time);
  return { host, hooks, save, instance, play: () => host.play({} as HTMLElement),
    tick: (ms: number) => { time += ms; }, context: () => ctx };
}

describe('MinigameHost', () => {
  it('đăng ký demo và trả thẻ Xong khi id lạ', () => {
    expect(getMinigame('mg_demo').id).toBe('mg_demo');
    expect(getMinigame('unknown').id).toBe('mg_fallback');
  });

  it.each(['win', 'lose', 'draw', 'complete'] as const)('%s: hook không trả kết cục thì vẫn cho đi tiếp đúng một lần', result => {
    const { host, play, context, hooks, instance } = setup();
    expect(host.phase).toBe('rules');
    play();
    const round = { result, score: 4, hints_used: 2, stars: 1 };
    context().onFinish(round);
    context().onFinish(round);
    expect(host.result).toEqual(round);
    expect(hooks.finished).toHaveBeenCalledExactlyOnceWith(round, 0);
    host.next();
    host.next();
    expect(hooks.next).toHaveBeenCalledTimes(1);
    expect(instance.dispose).toHaveBeenCalledTimes(1);
  });

  it('dừng module và đồng hồ trong menu và màn luật', () => {
    const { host, play, context, hooks, instance, tick } = setup();
    play();
    for (const overlay of ['help', 'menu'] as const) {
      tick(1000);
      host.toggleOverlay(overlay);
      tick(10000);
      context().onFinish({ result: 'lose' });
      host.toggleOverlay(overlay);
    }
    tick(1000);
    context().onFinish({ result: 'win' });
    expect(instance.pause).toHaveBeenCalledTimes(2);
    expect(instance.resume).toHaveBeenCalledTimes(2);
    expect(hooks.finished).toHaveBeenCalledExactlyOnceWith({ result: 'win' }, 3);
  });

  it('màn luật không bỏ qua được: quit ở màn luật không kết thúc, không đi tiếp', () => {
    const { host, hooks } = setup();
    host.quit();
    expect(host.phase).toBe('rules');
    expect(hooks.started).not.toHaveBeenCalled();
    expect(hooks.finished).not.toHaveBeenCalled();
    expect(hooks.next).not.toHaveBeenCalled();
  });

  it('bỏ ván giữa chừng (cốt truyện): báo quit một lần cho analytics rồi về màn luật, không đi tiếp; chơi lại được', () => {
    const { host, play, hooks, context, tick, instance } = setup();
    play();
    const first = context();
    tick(2000);
    host.toggleOverlay('menu');
    tick(60000);
    host.quit();
    expect(hooks.finished).toHaveBeenCalledExactlyOnceWith({ result: 'quit' }, 2);
    expect(instance.dispose).toHaveBeenCalledTimes(1);
    expect([host.phase, host.overlay, host.result, host.outcome]).toEqual(['rules', null, undefined, null]);
    host.next();
    host.skip();
    expect(hooks.next).not.toHaveBeenCalled();
    first.onFinish({ result: 'win' });                     // callback muộn của ván đã bỏ
    expect(hooks.finished).toHaveBeenCalledTimes(1);
    play();
    expect(hooks.started).toHaveBeenCalledTimes(2);
  });

  it('Kho (có close): bỏ ván đóng trò về Kho, không qua next', () => {
    const { host, play, hooks } = setup('mg_demo', null, { closable: true });
    expect(host.closable).toBe(true);
    play();
    host.quit();
    expect(hooks.close).toHaveBeenCalledTimes(1);
    expect(hooks.next).not.toHaveBeenCalled();
    expect(host.phase).toBe('closed');
  });

  it('lượt thua chưa đạt: không đi tiếp; Bỏ qua chỉ khi outcome.canSkip', () => {
    let fails = 0;
    const { host, play, context, hooks } = setup('mg_demo', null, {
      outcome: (round) => (round.result === 'lose' ? { coin: 0, passed: false, fails: ++fails, canSkip: fails >= 3 } : { coin: 50, passed: true, fails: 0, canSkip: false }),
    });
    for (let i = 1; i <= 3; i++) {
      play();
      context().onFinish({ result: 'lose' });
      expect(host.outcome).toMatchObject({ passed: false, fails: i });
      expect(host.canNext).toBe(false);
      expect(host.canSkip).toBe(i === 3);
      host.next();
      if (i < 3) host.skip();
    }
    expect(hooks.next).not.toHaveBeenCalled();
    expect(hooks.skip).not.toHaveBeenCalled();
    host.skip();
    host.skip();
    expect(hooks.skip).toHaveBeenCalledTimes(1);
    expect(host.phase).toBe('closed');
  });

  it('lượt đạt: outcome có thưởng, đi tiếp đúng một lần', () => {
    const { host, play, context, hooks } = setup('mg_demo', null, { outcome: () => ({ coin: 50, passed: true, fails: 0, canSkip: false }) });
    play();
    context().onFinish({ result: 'complete' });
    context().onFinish({ result: 'complete' });
    expect(hooks.finished).toHaveBeenCalledTimes(1);
    expect(host.outcome?.coin).toBe(50);
    host.next(); host.next();
    expect(hooks.next).toHaveBeenCalledTimes(1);
  });

  it('settle (bot/lab): từ màn luật mở lượt rồi chốt qua đúng finished', () => {
    const { host, hooks } = setup();
    host.settle({ result: 'complete' });
    expect(hooks.started).toHaveBeenCalledTimes(1);
    expect(hooks.finished).toHaveBeenCalledExactlyOnceWith({ result: 'complete' }, 0);
    expect(host.canNext).toBe(true);
    host.settle({ result: 'quit' });
    expect(hooks.finished).toHaveBeenCalledTimes(1);
  });

  it('truyền params của bước vào trò', () => {
    const { play, context } = setup('mg_demo', null, { params: { phrase: 'chau' } });
    play();
    expect(context().params).toEqual({ phrase: 'chau' });
  });

  it('chơi lại cập nhật thành tích, giữ kết quả truyện và bỏ callback ván trước', () => {
    const { host, play, context, save, hooks } = setup();
    play();
    const first = context();
    first.onFinish({ result: 'lose', stars: 1 });
    play();
    first.onFinish({ result: 'draw' });
    context().onFinish({ result: 'win', stars: 3 });
    expect(save.minigames_story.mg_demo).toEqual({ result: 'lose', stars: 1 });
    expect(getMg(save, 'mg_demo')).toMatchObject({ losses: 1, wins: 1, draws: 0 });
    expect(save.flags).toEqual({});
    expect(hooks.started).toHaveBeenCalledTimes(2);
    expect(hooks.finished).toHaveBeenCalledTimes(2);
    expect(hooks.next).not.toHaveBeenCalled();
    host.next();
    expect(hooks.next).toHaveBeenCalledTimes(1);
  });

  it('thua Đức ở Caro tăng tỉ số truyện đúng một lần và ghi thành tích theo đối thủ', () => {
    const { play, context, save } = setup('mg_caro', 'chr_duc');
    play();
    expect(context().opponentId).toBe('chr_duc');
    context().onFinish({ result: 'lose' });
    expect(save.caro.series).toEqual({ quan: 3, duc: 4 });
    play();
    context().onFinish({ result: 'win' });
    expect(save.caro.series).toEqual({ quan: 3, duc: 4 });
    expect(save.minigames_story.mg_caro).toEqual({ result: 'lose', stars: null });
    expect(getMg(save, 'mg_caro', 'chr_duc')).toMatchObject({ losses: 1, wins: 1, draws: 0 });
    expect(Object.keys(save.minigames)).toEqual(['mg_caro.chr_duc']);
  });
});
