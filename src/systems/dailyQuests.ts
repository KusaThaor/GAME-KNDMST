/**
 * Hệ thống Nhiệm vụ hằng ngày (Daily Quest) tại Hub 2026.
 * Thuần logic: sinh 3 nhiệm vụ theo ngày (YYYY-MM-DD) từ các minigame đã mở khoá,
 * cập nhật tiến độ khi chơi xong ở Kho Minigame và cộng thưởng Xu Kỷ Niệm vào ví.
 */
import { isMinigameUnlocked, MINIGAME_VAULT_ITEMS } from '../config/minigameVault';
import { SHOP_DEMO_CONFIG } from '../config/shopDemo';
import type { MinigameResult } from '../core/eventBus';
import type { DailyQuestRecord, DailyQuestState, MinigameDifficulty, SaveState } from '../core/save';

export const DAILY_DIFFICULTY_RANK: Record<MinigameDifficulty, number> = {
  easy: 1,
  normal: 2,
  hard: 3,
};

export function localDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function hashDate(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function generateDailyQuests(save: SaveState, dateKey: string): DailyQuestRecord[] {
  const unlockedIds = MINIGAME_VAULT_ITEMS
    .filter((m) => isMinigameUnlocked(save, m.id))
    .map((m) => m.id);
  const seed = hashDate(dateKey);

  // Slot 1: 30 Xu — nhiệm vụ khởi động nhẹ nhàng
  const q1: DailyQuestRecord = {
    id: `dq_${dateKey}_play`,
    title: 'Ôn lại tuổi thơ',
    description: 'Chơi hoàn thành 2 ván minigame bất kỳ tại Kho trò chơi.',
    kind: 'play_any',
    target: 2,
    progress: 0,
    rewardCoin: 30,
    claimed: false,
  };

  // Slot 2: 50 Xu — thắng trò chơi cụ thể đã mở khoá hoặc chơi đa dạng
  const npcGames = unlockedIds.filter((id) => id === 'mg_footbag' || id === 'mg_oan_quan');
  const pickNpc = npcGames.length > 0 ? npcGames[seed % npcGames.length] : null;
  const q2: DailyQuestRecord = pickNpc === 'mg_footbag'
    ? {
        id: `dq_${dateKey}_footbag`,
        title: 'Giữ nhịp sân trường',
        description: 'Thắng 1 trận Đá cầu ở mức Thường trở lên.',
        kind: 'win_game',
        targetGameId: 'mg_footbag',
        minDifficulty: 'normal',
        target: 1,
        progress: 0,
        rewardCoin: 50,
        claimed: false,
      }
    : pickNpc === 'mg_oan_quan'
      ? {
          id: `dq_${dateKey}_oanquan`,
          title: 'Cao thủ rải sỏi',
          description: 'Thắng 1 ván Ô ăn quan ở mức Thường trở lên.',
          kind: 'win_game',
          targetGameId: 'mg_oan_quan',
          minDifficulty: 'normal',
          target: 1,
          progress: 0,
          rewardCoin: 50,
          claimed: false,
        }
      : {
          id: `dq_${dateKey}_win2`,
          title: 'Phong độ ổn định',
          description: 'Giành chiến thắng 2 ván minigame bất kỳ.',
          kind: 'win_any',
          target: 2,
          progress: 0,
          rewardCoin: 50,
          claimed: false,
        };

  // Slot 3: 80 Xu — thử thách mức Khó hoặc chơi nhiều trò khác nhau
  let q3: DailyQuestRecord;
  if (npcGames.length > 0) {
    const hardTarget = npcGames[(seed + 1) % npcGames.length];
    const title = hardTarget === 'mg_oan_quan' ? 'Trùm Ô ăn quan' : 'Vua đá cầu';
    const gameLabel = hardTarget === 'mg_oan_quan' ? 'Ô ăn quan' : 'Đá cầu';
    q3 = {
      id: `dq_${dateKey}_hard`,
      title,
      description: `Thắng NPC trong ${gameLabel} ở mức Khó.`,
      kind: 'win_game',
      targetGameId: hardTarget,
      minDifficulty: 'hard',
      target: 1,
      progress: 0,
      rewardCoin: 80,
      claimed: false,
    };
  } else if (unlockedIds.length >= 2) {
    q3 = {
      id: `dq_${dateKey}_distinct`,
      title: 'Khám phá kho ký ức',
      description: 'Chơi hoàn thành 2 minigame khác nhau trong ngày.',
      kind: 'play_distinct',
      target: 2,
      progress: 0,
      rewardCoin: 80,
      claimed: false,
    };
  } else {
    q3 = {
      id: `dq_${dateKey}_win3`,
      title: 'Bền bỉ luyện tập',
      description: 'Giành chiến thắng 3 ván minigame trong ngày.',
      kind: 'win_any',
      target: 3,
      progress: 0,
      rewardCoin: 80,
      claimed: false,
    };
  }

  return [q1, q2, q3];
}

export function ensureDailyQuests(save: SaveState, dateKey = localDateKey()): DailyQuestState {
  if (!save.daily_quests || save.daily_quests.date !== dateKey) {
    save.daily_quests = {
      date: dateKey,
      quests: generateDailyQuests(save, dateKey),
      played_today: [],
    };
  }
  return save.daily_quests;
}

export function recordDailyQuestProgress(
  save: SaveState,
  event: { gameId: string; result: MinigameResult; difficulty?: MinigameDifficulty | null },
  dateKey = localDateKey(),
): DailyQuestState {
  const state = ensureDailyQuests(save, dateKey);
  if (event.result === 'quit') return state;

  if (!state.played_today.includes(event.gameId)) {
    state.played_today.push(event.gameId);
  }

  const diffRank = DAILY_DIFFICULTY_RANK[event.difficulty ?? 'normal'];
  const won = event.result === 'win' || event.result === 'complete';

  for (const q of state.quests) {
    if (q.claimed || q.progress >= q.target) continue;
    if (q.kind === 'play_any') {
      q.progress = Math.min(q.target, q.progress + 1);
    } else if (q.kind === 'win_any' && won) {
      q.progress = Math.min(q.target, q.progress + 1);
    } else if (q.kind === 'win_game' && won && q.targetGameId === event.gameId) {
      const reqRank = q.minDifficulty ? DAILY_DIFFICULTY_RANK[q.minDifficulty] : 1;
      if (diffRank >= reqRank) {
        q.progress = Math.min(q.target, q.progress + 1);
      }
    } else if (q.kind === 'play_distinct') {
      q.progress = Math.min(q.target, state.played_today.length);
    }
  }

  return state;
}

export function claimDailyQuest(
  save: SaveState,
  questId: string,
  defaultWallet: { coin: number; stamp: number } = SHOP_DEMO_CONFIG.demo_wallet,
  dateKey = localDateKey(),
): number {
  const state = ensureDailyQuests(save, dateKey);
  const q = state.quests.find((item) => item.id === questId);
  if (!q || q.claimed || q.progress < q.target) return 0;
  q.claimed = true;
  const wallet = (save.wallet ??= { coin: defaultWallet.coin, stamp: defaultWallet.stamp });
  wallet.coin += q.rewardCoin;
  return q.rewardCoin;
}

export function countClaimableDailyQuests(save: SaveState, dateKey = localDateKey()): number {
  const state = ensureDailyQuests(save, dateKey);
  return state.quests.filter((q) => !q.claimed && q.progress >= q.target).length;
}
