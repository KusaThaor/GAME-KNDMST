/**
 * Điều phối minigame trong câu chuyện: thoại mở đầu (`intro_lines`) → `MinigameHost`
 * (kèm cầu nối `save.flags` và sự kiện analytics) → thoại kết (`lines`) → hoàn thành bước.
 * GDD Trang 1 v0.4 §13: chỉ lượt đạt (+50 Xu một lần/lượt Trang) hoặc "Bỏ qua" sau 3 lần thua mới đi tiếp;
 * bỏ ván quay lại màn luật. Bỏ qua → câu dẫn chuyện lời giải (`game.reveal`) trước thoại kế.
 */
import type { Step } from '../../content/types';
import type { EventBus } from '../../core/eventBus';
import { recordMg, type SaveState } from '../../core/save';
import type { QuestEngine } from '../../systems/questEngine';
import type { UiStore } from '../../ui/game/store';
import { DEFAULT_WISH_OPTIONS } from '../minigames/games/mg_fold_boat';
import { MinigameHost } from '../minigames/host';
import { getMinigame } from '../minigames/registry';
import { CANCEL, type PresentationQueue } from './presentationQueue';
import { beginDayPlay, settleStoryRound, skipStoryRound, wallet, type RoundOutcome } from '../../systems/rewards';
import { syncWalletView } from './walletSync';

export interface MinigameRunnerDeps {
  save: SaveState;
  bus: EventBus;
  engine: QuestEngine;
  ui: UiStore;
  getQueue: () => PresentationQueue;
}

function readMgData(save: SaveState, gameId: string, key: string): unknown {
  const raw = save.flags[`mg.${gameId}.data.${key}`];
  if (typeof raw !== 'string') return undefined;
  try { return JSON.parse(raw); } catch { return undefined; }
}

export function writeMgData(save: SaveState, gameId: string, key: string, value: unknown): void {
  const name = `mg.${gameId}.data.${key}`;
  const json = JSON.stringify(value);
  if (json === undefined) delete save.flags[name];
  else save.flags[name] = json;
}

function syncFoldBoatWish(save: SaveState): void {
  const wish = readMgData(save, 'mg_fold_boat', 'wish');
  if (typeof wish !== 'string' || !wish.trim()) return;
  save.flags['m1.boat_wish'] = wish;
  if (save.flags['m1.wish'] === undefined) save.flags['m1.wish'] = wish;
}

function prepareBoatWish(save: SaveState, engine: QuestEngine): void {
  const foldedText = readMgData(save, 'mg_fold_boat', 'wish_text');
  if (typeof foldedText === 'string' && foldedText.trim()) {
    writeMgData(save, 'mg_boat', 'wish_text', foldedText.trim());
    return;
  }
  if (readMgData(save, 'mg_boat', 'wish_text') !== undefined) return;
  const wishFlag =
    save.flags['m1.boat_wish'] ??
    engine.flag('m1.boat_wish') ??
    save.flags['m1.wish'] ??
    engine.flag('m1.wish');
  if (typeof wishFlag !== 'string' || !wishFlag.trim()) return;
  const matched = DEFAULT_WISH_OPTIONS.find((o) => o.id === wishFlag);
  writeMgData(save, 'mg_boat', 'wish_text', matched ? matched.text : wishFlag.trim());
}

export function createMinigameRunner(deps: MinigameRunnerDeps) {
  const { save, bus, engine, ui, getQueue } = deps;
  // Lượt chơi Trang mới (vào Trang lần đầu, chơi lại, "Chơi lại Ngày từ đầu"): khóa thưởng mới + xóa đếm thua của Trang.
  // Tải lại giữa Trang (`resumed`) giữ nguyên. Phát trước `checkpoint('day_started')` nên ghi cùng lần lưu.
  bus.on('day_started', (e) => { if (!e.resumed) beginDayPlay(save, e.day_id); });

  return async function runMinigame(s: Extract<Step, { kind: 'minigame' }>, alive: () => boolean): Promise<void> {
    const queue = getQueue();
    if (s.intro_lines?.length && !(await queue.playLines(s.intro_lines))) return; // thoại TRƯỚC khi mở trò; bị hủy (chơi lại Ngày…) thì không mở trò [N-01b]
    if (s.game === 'mg_boat') prepareBoatWish(save, engine);
    if (s.choice) {
      // R-D5: lựa chọn nằm trong trò — đưa danh sách vào trò, xóa lựa chọn cũ (chơi lại) để "Bỏ qua" không tính lại lựa chọn trước
      writeMgData(save, s.game, 'choice_options', s.choice.options.map((o) => ({ id: o.id, text: o.text })));
      writeMgData(save, s.game, 'choice', undefined);
    }
    const mg = { game_id: s.game, context: 'story' as const, page_id: engine.dayId, opponent_id: s.opponent ?? null, difficulty: null };
    const game = getMinigame(s.game);
    const dayId = engine.dayId ?? 'hub';
    const host = new MinigameHost(game, save.minigames_story[s.game] !== undefined, {
      opponentId: mg.opponent_id,
      difficulty: mg.difficulty,
      params: s.params,
      wallet: {
        balance: () => wallet(save).coin,
        spend(coins) {
          const w = wallet(save);
          if (w.coin < coins) return false;
          w.coin -= coins;
          syncWalletView(ui, save);
          bus.emit('save_requested', { reason: 'minigame_data' });
          return true;
        },
      },
      save: {
        get(key) {
          return readMgData(save, s.game, key);
        },
        set(key, value) {
          writeMgData(save, s.game, key, value);
          bus.emit('save_requested', { reason: 'minigame_data' });
        },
      },
    }, {
      changed: () => ui.set({ minigame: host }),
      started: () => bus.emit('minigame_started', mg),
      finished(round, duration_s): RoundOutcome | void {
        const quit = round.result === 'quit';
        if (s.choice && !quit) {
          const picked = readMgData(save, s.game, 'choice');
          if (typeof picked === 'string') engine.recordMinigameChoice(s.id, picked);
        }
        if (s.game === 'mg_fold_boat') syncFoldBoatWish(save);
        // Bỏ ván không phải kết quả: không ghi thành tích/kết quả truyện, không đếm thua, không thưởng (vẫn báo analytics như cũ).
        const outcome = quit ? undefined : settleStoryRound(save, dayId, s.id, round.result as Exclude<typeof round.result, 'quit'>);
        if (!quit) recordMg(save, s.game, round, mg.opponent_id, mg.context);
        if (outcome?.coin) syncWalletView(ui, save);
        bus.emit('minigame_finished', {
          ...mg,
          duration_s,
          result: round.result,
          stars: round.stars ?? null,
          hints_used: round.hints_used ?? null,
          score: round.score ?? null,
        });
        bus.emit('save_requested', { reason: 'minigame_result' });
        return outcome;
      },
      next: () => queue.signal('minigame', 'next'),
      skip: () => {
        if (!skipStoryRound(save, dayId, s.id)) return;
        bus.emit('save_requested', { reason: 'minigame_skip' });
        queue.signal('minigame', 'skip');
      },
    });
    const done = queue.wait<'next' | 'skip'>('minigame');
    ui.set({ minigame: host });
    const how = await done;
    if (how === CANCEL || !alive()) return;
    if (s.game === 'mg_fold_boat') syncFoldBoatWish(save);
    ui.set({ minigame: null });
    // GDD §7.1: qua bằng "Bỏ qua" thì hiện lời giải trước thoại kế để câu chuyện liền mạch.
    const reveal = how === 'skip' ? game.reveal?.(s.params) : null;
    if (reveal && !(await queue.playLines([{ speaker: 'narrator', text: reveal }]))) return;
    if (s.lines?.length && !(await queue.playLines(s.lines))) return; // thoại của bước phát SAU khi chơi xong (thắng, thua hay "Bỏ qua") [N-01]
    if (s.stage?.length) { await queue.hooks.stage(s, 'end'); if (!alive()) return; }
    if (!(await queue.hooks.after(s, alive))) return;
    engine.complete(s.id);
  };
}
