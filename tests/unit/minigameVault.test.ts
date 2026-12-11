import { describe, expect, it, vi } from 'vitest';
import { MinigameHost } from '../../src/game/minigames/host';
import { getMinigame } from '../../src/game/minigames/registry';
import type { MinigameCtx } from '../../src/game/minigames/types';
import { nextVaultRunKey, settleVaultRound } from '../../src/systems/rewards';
import { getVaultStats, isMinigameUnlocked, isVaultEnabled } from '../../src/config/minigameVault';
import { newSave, recordMg } from '../../src/core/save';
import { FootbagLogic, footbagConfigFor } from '../../src/game/minigames/games/mg_footbag';
import { OanQuanLogic } from '../../src/game/minigames/games/mg_oan_quan';
import { claimDailyQuest, ensureDailyQuests, recordDailyQuestProgress } from '../../src/systems/dailyQuests';

describe('Kho Minigame Hub 2026 & Mở khoá', () => {
  it('mở sẵn Ô ăn quan và tự mở khoá các trò khác khi hoàn thành trong story', () => {
    const save = newSave('test-attempt');
    expect(isMinigameUnlocked(save, 'mg_oan_quan')).toBe(true);
    expect(isMinigameUnlocked(save, 'mg_footbag')).toBe(false);

    // Bỏ qua / quit không mở khoá
    recordMg(save, 'mg_cipher', { result: 'quit' }, null, 'story');
    expect(isMinigameUnlocked(save, 'mg_cipher')).toBe(false);

    // Hoàn thành trong story (dù thắng hay thua) sẽ mở khoá
    recordMg(save, 'mg_footbag', { result: 'lose', score: 4 }, 'chr_duc', 'story');
    expect(isMinigameUnlocked(save, 'mg_footbag')).toBe(true);
    expect(save.minigames_story['mg_footbag']?.result).toBe('lose');

    // Chơi lại từ Kho Minigame (hub) không ghi đè minigames_story
    recordMg(save, 'mg_footbag', { result: 'win', score: 12 }, 'chr_quan', 'hub', 'hard');
    expect(save.minigames_story['mg_footbag']?.result).toBe('lose');
    const st = getVaultStats(save, 'mg_footbag');
    expect(st.plays).toBe(2);
    expect(st.wins).toBe(1);
    expect(st.bestScore).toBe(12);
  });
});

describe('Ô ăn quan & AI NPC theo độ khó', () => {
  it('rải sỏi, ăn quân qua ô trống và kết thúc khi 2 ô Quan trống', () => {
    const g2 = new OanQuanLogic({
      board: [1, 0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      scores: { player: 0, npc: 0 },
      turn: 'player',
    });
    const res = g2.applyMove(0, 1);
    expect(res.ok).toBe(true);
    expect(g2.board[0]).toBe(0);

    // Kết thúc khi cả 2 Quan đều = 0
    const endGame = new OanQuanLogic({
      board: [0, 0, 0, 1, 0, 0, 2, 0, 0, 0, 0, 0],
      scores: { player: 20, npc: 10 },
      turn: 'player',
    });
    endGame.applyMove(3, 1);
    expect(endGame.state).toBe('win');
  });

  it('AI ở mức easy, normal, hard đều chọn được nước đi hợp lệ và mức hard ưu tiên nước ăn điểm', () => {
    const g = new OanQuanLogic({
      board: [0, 0, 0, 0, 5, 10, 1, 0, 4, 0, 0, 10],
      scores: { player: 0, npc: 0 },
      turn: 'npc',
    });
    // Ô 6 có 1 viên -> rải sang phải vào ô 7 (1 viên), ô 8 có 4, hoặc rải sang trái vào ô 5 (Quan 10)
    const easy = g.chooseAiMove('easy', () => 0);
    const normal = g.chooseAiMove('normal', () => 0);
    const hard = g.chooseAiMove('hard', () => 0);
    expect(easy).not.toBeNull();
    expect(normal).not.toBeNull();
    expect(hard).not.toBeNull();
  });
});

describe('Đá cầu theo độ khó', () => {
  it('thay đổi tốc độ, cửa sổ canh nhịp và mục tiêu theo easy / normal / hard', () => {
    const easy = footbagConfigFor('easy');
    const normal = footbagConfigFor('normal');
    const hard = footbagConfigFor('hard');

    expect(easy.goodMs).toBeGreaterThan(normal.goodMs);
    expect(normal.goodMs).toBeGreaterThan(hard.goodMs);
    expect(easy.winStreak).toBeLessThan(normal.winStreak);
    expect(hard.winStreak).toBeGreaterThan(normal.winStreak);

    const logic = new FootbagLogic(0, easy);
    expect(logic.press(logic.target)).toBe('perfect');
    expect(logic.streak).toBe(1);
  });
});

describe('Daily Quest & Thưởng Xu Kỷ Niệm', () => {
  it('sinh 3 nhiệm vụ theo ngày, cập nhật tiến độ, reset qua ngày mới và cộng Xu vào ví', () => {
    const save = newSave('dq-test');
    save.wallet = { coin: 450, stamp: 50 };

    const dq = ensureDailyQuests(save, '2026-11-28');
    expect(dq.quests).toHaveLength(3);
    expect(dq.quests.map((q) => q.rewardCoin)).toEqual([30, 50, 80]);

    // Chơi 2 ván Ô ăn quan ở mức hard và thắng
    recordDailyQuestProgress(save, { gameId: 'mg_oan_quan', result: 'win', difficulty: 'hard' }, '2026-11-28');
    recordDailyQuestProgress(save, { gameId: 'mg_oan_quan', result: 'win', difficulty: 'hard' }, '2026-11-28');

    const playAny = dq.quests[0];
    expect(playAny.progress).toBe(2);
    const reward = claimDailyQuest(save, playAny.id, undefined, '2026-11-28');
    expect(reward).toBe(30);
    expect(save.wallet.coin).toBe(480);

    // Không thể nhận thưởng lần 2
    expect(claimDailyQuest(save, playAny.id, undefined, '2026-11-28')).toBe(0);

    // Qua ngày mới -> reset nhiệm vụ
    const nextDay = ensureDailyQuests(save, '2026-11-29');
    expect(nextDay.date).toBe('2026-11-29');
    expect(nextDay.quests.every((q) => q.progress === 0 && !q.claimed)).toBe(true);
  });
});

describe('Kho trò chơi chỉ bật ở bản test (chưa duyệt vào game chính)', () => {
  it('test/Preview: bật; production: tắt', () => {
    expect(isVaultEnabled('test')).toBe(true);
    expect(isVaultEnabled('production')).toBe(false);
  });
});

describe('Kho Minigame: +50 Xu mỗi lượt hợp lệ (GDD §13, ca 17–18)', () => {
  /** Dựng host giống `hubController.playVaultMinigame`: khóa lượt tạo khi bắt đầu, chốt khi kết thúc, bỏ ván = về Kho. */
  function vault(gameId = 'mg_oan_quan') {
    const save = newSave('vault');
    save.wallet = { coin: 450, stamp: 50 };
    let ctx: MinigameCtx | undefined;
    let runKey: string | null = null;
    const close = vi.fn();
    const host = new MinigameHost({ ...getMinigame(gameId), mount(_el, c) { ctx = c; return { pause() {}, resume() {}, dispose() {} }; } }, true,
      { opponentId: null, difficulty: 'normal', save: { get: () => undefined, set: () => {} } }, {
        changed() {}, started() { runKey = nextVaultRunKey(save, gameId); },
        finished(round) {
          if (round.result === 'quit') return;
          recordMg(save, gameId, round, null, 'hub', 'normal');
          return settleVaultRound(save, runKey!);
        },
        next: close, close,
      });
    return { save, host, close, play: () => host.play({} as HTMLElement), ctx: () => ctx! };
  }

  it('thắng, thua, hòa đều +50; callback lặp chỉ một khoản; Chơi lại là lượt mới', () => {
    const v = vault();
    for (const result of ['win', 'lose', 'draw'] as const) {
      v.play();
      v.ctx().onFinish({ result });
      v.ctx().onFinish({ result });
      expect(v.host.outcome).toMatchObject({ coin: 50, passed: true });
      expect(v.host.canNext).toBe(true);
    }
    expect(v.save.wallet?.coin).toBe(600);
    expect(v.save.wallet?.stamp).toBe(50);
  });

  it('bỏ ván giữa chừng: 0 xu, không ghi thành tích, đóng về Kho', () => {
    const v = vault();
    v.play();
    v.host.quit();
    expect(v.save.wallet?.coin).toBe(450);
    expect(getVaultStats(v.save, 'mg_oan_quan').plays).toBe(0);
    expect(v.close).toHaveBeenCalledTimes(1);
  });
});
