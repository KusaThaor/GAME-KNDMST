/**
 * GDD Trang 1 v0.4 §13 — thưởng +50 Xu Kỷ Niệm theo lượt và bộ đếm thua theo bước.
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

/** Khóa thưởng của một bước cốt truyện trong lượt Trang hiện tại. */
export function storyRunKey(save: SaveState, dayId: string, stepId: string): string {
  return `story:${stepKey(dayId, stepId)}#${playIndex(save, dayId)}`;
}

/** Khóa thưởng cho một lượt Kho mới (mỗi lần gọi là một lượt khác). */
export function nextVaultRunKey(save: SaveState, gameId: string): string {
  const r = runs(save);
  r.seq += 1;
  return `vault:${gameId}#${r.seq}`;
}

/** Cộng thưởng đúng một lần cho `runKey`. Trả số xu vừa cộng (0 nếu lượt này đã nhận). */
export function grantRun(save: SaveState, runKey: string, amount = RUN_REWARD_COIN): number {
  const r = runs(save);
  if (r.rewarded[runKey]) return 0;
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
  const w = wallet(save);
  const take = Math.min(w.coin, Math.max(0, amount));
  w.coin -= take;
  return take;
}
