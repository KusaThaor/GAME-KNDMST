/**
 * GDD Trang 1 v0.4 §13 — thưởng +50 Xu Kỷ Niệm (cốt truyện: một lần mỗi bước; Kho: mỗi lượt) và bộ đếm thua theo bước.
 * Hàm thuần trên SaveState: gọi xong thì phát `save_requested` một lần để số dư + dấu đã thưởng ghi cùng lúc.
 */
import type { SaveState } from '../core/save';
import { SHOP_DEMO_CONFIG } from '../config/shopDemo';

export const RUN_REWARD_COIN = 50;
export const FAILS_TO_SKIP = 3;

type Runs = NonNullable<SaveState['mg_runs']>;

export function runs(save: SaveState): Runs {
  const r = (save.mg_runs ??= { seq: 0, play: {}, rewarded: {}, fails: {} });
  r.play ??= {}; r.rewarded ??= {}; r.fails ??= {};
  return r;
}

export function wallet(save: SaveState): { coin: number; stamp: number } {
  return (save.wallet ??= { coin: SHOP_DEMO_CONFIG.demo_wallet.coin, stamp: SHOP_DEMO_CONFIG.demo_wallet.stamp });
}

/** Khóa bước: `<dayId>/<stepId>` — dùng cho bộ đếm thua và phạt trễ. */
export function stepKey(dayId: string, stepId: string): string { return `${dayId}/${stepId}`; }

/** Lượt chơi Trang hiện tại (tăng khi bắt đầu chơi/chơi lại Trang từ đầu). */
export function playIndex(save: SaveState, dayId: string): number { return runs(save).play[dayId] ?? 0; }

/** Gọi khi bắt đầu một lượt chơi Trang mới (startDay, chơi lại): tăng lượt, xóa bộ đếm thua của Trang đó. */
export function beginDayPlay(save: SaveState, dayId: string): number {
  const r = runs(save);
  r.play[dayId] = (r.play[dayId] ?? 0) + 1;
  for (const k of Object.keys(r.fails)) if (k.startsWith(dayId + '/')) delete r.fails[k];
  return r.play[dayId];
}

/** Khóa thưởng của một bước cốt truyện: chỉ thưởng MỘT lần cho mỗi bước, kể cả chơi lại Trang (chủ dự án duyệt 10/12). */
export function storyRunKey(_save: SaveState, dayId: string, stepId: string): string {
  return `story:${stepKey(dayId, stepId)}`;
}

/** Khóa thưởng cho một lượt Kho mới (mỗi lần gọi là một lượt khác). */
export function nextVaultRunKey(save: SaveState, gameId: string): string {
  const r = runs(save);
  r.seq += 1;
  return `vault:${gameId}#${r.seq}`;
}

/**
 * Đang chơi lại một Ngày đã xong ("Nhớ lại" / kỷ vật trên kệ): ví giữ nguyên — không thưởng, không tự trừ.
 * Đọc từ `save.current.replay` nên tải lại giữa chừng vẫn đúng.
 */
export const isReplayPlay = (save: SaveState): boolean => !!save.current?.replay;

/** Cộng thưởng đúng một lần cho `runKey`. Trả số xu vừa cộng (0 nếu lượt này đã nhận hoặc đang chơi lại). */
export function grantRun(save: SaveState, runKey: string, amount = RUN_REWARD_COIN): number {
  const r = runs(save);
  if (isReplayPlay(save) || r.rewarded[runKey]) return 0;
  r.rewarded[runKey] = 1;
  wallet(save).coin += amount;
  return amount;
}

export function failCount(save: SaveState, key: string): number { return runs(save).fails[key] ?? 0; }
/** Ghi một lần thua do luật trò; trả số lần thua mới. */
export function addFail(save: SaveState, key: string): number {
  const r = runs(save);
  r.fails[key] = (r.fails[key] ?? 0) + 1;
  return r.fails[key];
}
export function clearFails(save: SaveState, key: string): void { delete runs(save).fails[key]; }
export function canSkip(save: SaveState, key: string): boolean { return failCount(save, key) >= FAILS_TO_SKIP; }

/** Trừ xu, chặn ở 0. Trả số thực trừ. */
export function spendClamped(save: SaveState, amount: number): number {
  if (isReplayPlay(save)) return 0;           // chỉ dùng cho phạt về lớp trễ
  const w = wallet(save);
  const take = Math.min(w.coin, Math.max(0, amount));
  w.coin -= take;
  return take;
}

/**
 * Kết cục một lượt chơi đã chốt — dùng chung cho minigame (host) và thử thách ảnh (photoRunner).
 * `coin`: số xu vừa cộng (0 nếu không thưởng/đã nhận). `passed`: được đi tiếp/về Kho.
 * `fails`/`canSkip`: chỉ có nghĩa ở thử thách cốt truyện vừa thua.
 */
export interface RoundOutcome { coin: number; passed: boolean; fails: number; canSkip: boolean }

/** Kết quả một lượt do luật trò trả (bỏ ván `quit` không phải kết quả — đừng gọi settle). */
export type RoundResult = 'win' | 'complete' | 'lose' | 'draw';

/**
 * Chốt một lượt thử thách cốt truyện (GDD §13):
 * - `win`/`complete` = đạt: +50 một lần cho lượt Trang này (`storyRunKey`), xóa đếm thua.
 * - `lose` = một lần thua: tăng đếm thua của bước; chưa được đi tiếp, `canSkip` khi đủ 3 lần.
 * - `draw` (trò cốt truyện chưa có luật hòa): đi tiếp, 0 xu, giữ đếm thua.
 * Gọi xong phát `save_requested` một lần.
 */
export function settleStoryRound(save: SaveState, dayId: string, stepId: string, result: RoundResult): RoundOutcome {
  const key = stepKey(dayId, stepId);
  if (result === 'lose') {
    const fails = addFail(save, key);
    return { coin: 0, passed: false, fails, canSkip: fails >= FAILS_TO_SKIP };
  }
  if (result === 'draw') return { coin: 0, passed: true, fails: failCount(save, key), canSkip: false };
  const coin = grantRun(save, storyRunKey(save, dayId, stepId));
  clearFails(save, key);
  return { coin, passed: true, fails: 0, canSkip: false };
}

/** Người chơi bấm "Bỏ qua" (đã đủ 3 lần thua): đi tiếp, 0 xu, xóa đếm thua. Trả false nếu chưa đủ điều kiện. */
export function skipStoryRound(save: SaveState, dayId: string, stepId: string): boolean {
  const key = stepKey(dayId, stepId);
  if (!canSkip(save, key)) return false;
  clearFails(save, key);
  return true;
}

/** Chốt một lượt Kho Minigame: mọi kết quả hợp lệ (thắng/thua/hòa/hoàn thành) đều +50 một lần cho `runKey` của lượt đó. */
export function settleVaultRound(save: SaveState, runKey: string): RoundOutcome {
  return { coin: grantRun(save, runKey), passed: true, fails: 0, canSkip: false };
}
