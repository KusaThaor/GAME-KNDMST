/**
 * Hàng đợi trình diễn: mọi thoại, lựa chọn, thông báo, bước tự hiện chạy tuần tự và hủy sạch khi chuyển cảnh.
 */
import { GAME_CONFIG } from '../../config/game';
import type { CharacterId } from '../../actors/character/presets';
import type { ContentIndex, StepRef } from '../../content/indexContent';
import type { DialogueLine, Step } from '../../content/types';
import type { SaveState } from '../../core/save';
import { resolveLines, speakerName, type PlayerProfile } from '../../systems/dialogue';
import type { QuestEngine } from '../../systems/questEngine';
import type { UiStore } from '../../ui/game/store';
import type { DayScene } from '../scenes/dayScene';
import { createStepHooks, type StepHooks } from './stepHooks';

const KNOWN_RIGS = new Set<CharacterId>(['duc', 'quan', 'chau', 'ha', 'player1', 'player2']);

function resolveSpeakerRig(speaker: string, idx: ContentIndex, gender: 'male' | 'female'): CharacterId {
  if (speaker === 'player' || speaker === 'chr_player') return gender === 'female' ? 'player2' : 'player1';
  const chr = idx.resolveActor(speaker);
  const rigId = chr?.age_variants?.AGE_G6_7?.rig_id ?? chr?.age_variants?.AGE_G8_9?.rig_id;
  if (rigId && KNOWN_RIGS.has(rigId as CharacterId)) return rigId as CharacterId;
  const stripped = speaker.replace(/^chr_/, '');
  if (KNOWN_RIGS.has(stripped as CharacterId)) return stripped as CharacterId;
  return gender === 'female' ? 'player2' : 'player1';
}

function resolveDayGrade(dayId: string | null | undefined, idx: ContentIndex): 6 | 9 {
  const sy = dayId ? idx.days.get(dayId)?.school_year_id : undefined;
  return sy === 'g08' || sy === 'g09' || sy === 'g10' || sy === 'g11' || sy === 'g12' ? 9 : 6;
}

export const CANCEL = Symbol('cancel');
const PRESENT = new Set<Step['kind']>(['cutscene', 'choice', 'photo', 'minigame', 'free', 'album_restore']);
/** Bước tự hiện trong `drain()` (không cần người chơi tương tác trong cảnh). */
export const isSelfPresenting = (step: Pick<Step, 'kind'>) => PRESENT.has(step.kind);

export interface PresentationQueueDeps {
  idx: ContentIndex;
  save: SaveState;
  engine: QuestEngine;
  ui: UiStore;
  introId: string;
  profile: () => PlayerProfile;
  fmt: (text: string) => string;
  getDayScene: () => DayScene | null;
  refreshHud: () => void;
  runPhoto: (step: Extract<Step, { kind: 'photo' }>, alive: () => boolean) => Promise<void>;
  runMinigame: (step: Extract<Step, { kind: 'minigame' }>, alive: () => boolean) => Promise<void>;
  /** Điểm nối Đợt 2 (stepHooks.ts). Bỏ trống = không có phần nào cắm (hành vi như trước). */
  hooks?: StepHooks;
}

export function createPresentationQueue(deps: PresentationQueueDeps) {
  const { idx, save, engine, ui, introId, profile, fmt, getDayScene, refreshHud, runPhoto, runMinigame } = deps;
  const hooks = deps.hooks ?? createStepHooks();
  let epoch = 0;
  let chain: Promise<void> = Promise.resolve();
  let pauseBeforeNext = false;
  let stageHold: number | null = null;
  const presented = new Set<string>();
  const tickers = new Set<(dt: number) => void>();
  const waiters = new Map<string, (v: unknown) => void>();

  const enqueue = (fn: () => Promise<void>) => {
    chain = chain.then(fn).catch((e) => console.error('[game]', e));
    return chain;
  };
  const wait = <T>(slot: string) => new Promise<T | typeof CANCEL>((resolve) => waiters.set(slot, resolve as (v: unknown) => void));
  const signal = (slot: string, value: unknown = true) => {
    const w = waiters.get(slot);
    if (w) { waiters.delete(slot); w(value); }
  };
  const cancelAll = () => {
    epoch++;
    stageHold = null;
    pauseBeforeNext = false;
    ui.get().minigame?.dispose();
    for (const [slot, w] of [...waiters]) { waiters.delete(slot); w(CANCEL); }
    tickers.clear(); presented.clear();
    ui.set({ dialogue: null, narrator: null, titleCard: null, keyHint: null, choice: null, photo: null, minigame: null, free: null, notice: null, endPrompt: null, profile: false });
    const dayScene = getDayScene();
    dayScene?.setStandZone(null); dayScene?.setPlayerMotion(null); dayScene?.lockCamera(null);
  };

  const locked = () => {
    const s = ui.get();
    return !!(stageHold !== null || s.fade.on || s.dialogue || s.choice || s.profile || s.endPrompt || s.dayEnd || s.minigame || s.notice || s.panel || s.feedback || s.a2hsCard || s.accountGate
      || (s.photo && (s.photo.phase !== 'countdown' || s.photo.posed)));
  };

  /** Phát thoại. Có `step` → gọi `hooks.stage(step, { line: i })` trước dòng thứ i (chỉ số theo mảng gốc). */
  async function playLines(lines: DialogueLine[], step?: Step): Promise<boolean> {
    const ep = epoch;
    for (let i = 0; i < lines.length; i++) {
      if (step?.stage?.length) { await hooks.stage(step, { line: i }); if (ep !== epoch) return false; }
      const l = resolveLines([lines[i]], engine.conditions)[0];
      if (!l) continue;
      if (l.speaker === 'narrator') {
        ui.set({ dialogue: null, narrator: { text: fmt(l.text), channel: 'narrator' } });
      } else {
        const chr = idx.resolveActor(l.speaker);
        const rigId = resolveSpeakerRig(l.speaker, idx, profile().gender);
        const grade = resolveDayGrade(engine.dayId, idx);
        // Không chỉnh camera khi thoại (chủ dự án chốt 29/11): người chơi giữ góc nhìn tự do.
        ui.set({
          narrator: null,
          dialogue: {
            who: l.name_override ?? speakerName(l.speaker, idx, profile()),
            color: chr?.ui_color ?? '#3a2c26',
            text: fmt(l.text),
            speakerId: l.speaker,
            thought: l.thought === true,
            rigId,
            grade,
          },
        });
      }
      if ((await wait('next')) === CANCEL || ep !== epoch) return false;
    }
    ui.set({ dialogue: null, narrator: null });
    return true;
  }

  async function notice(title: string, text: string, effect = 'plain'): Promise<boolean> {
    const ep = epoch;
    ui.set({ notice: { title, text, effect } });
    const r = await wait('next');
    if (r === CANCEL || ep !== epoch) return false;
    ui.set({ notice: null });
    return true;
  }

  /**
   * Bọc một bước bằng điểm nối Đợt 2: before → stage('start') → body → stage('end') → after → complete().
   * `body` trả false = bị hủy giữa chừng (không gọi after/complete). Dùng cho cả bước "tự hiện" và talk/interact ở dayController.
   */
  async function runStep(s: Step, alive: () => boolean, body: () => Promise<boolean>, complete: () => void): Promise<boolean> {
    if (ui.get().free && s.kind !== 'free') ui.set({ free: null });
    if (!(await hooks.before(s, alive))) return false;
    if (s.stage?.length) { await hooks.stage(s, 'start'); if (!alive()) return false; }
    if (!(await body()) || !alive()) return false;
    if (s.stage?.length) {
      const atEpoch = epoch;
      if (s.stage.some(c => c.cue === 'pause' && c.at === 'end')) stageHold = atEpoch;
      try { await hooks.stage(s, 'end'); }
      finally { if (stageHold === atEpoch) stageHold = null; }
      if (!alive()) return false;
    }
    if (!(await hooks.after(s, alive))) return false;
    complete();
    if (s.kind !== 'free') pauseBeforeNext = true;
    return true;
  }

  async function presentStep(ref: StepRef): Promise<void> {
    const ep = epoch, s = ref.step;
    const alive = () => ep === epoch;
    if (s.kind === 'cutscene') {
      await runStep(s, alive, async () => {
        if (!(await playLines(s.lines, s))) return false; // cancelAll đã nhả camera
        if (ref.quest.id === introId && !save.profile_done) {
          ui.set({ profile: true });
          if ((await wait('profile')) === CANCEL || !alive()) return false;
        }
        return true;
      }, () => engine.complete(s.id));
    } else if (s.kind === 'choice') {
      if (!(await hooks.before(s, alive))) return;
      if (s.stage?.length) { await hooks.stage(s, 'start'); if (!alive()) return; }
      const p = s.prompt ? resolveLines([s.prompt], engine.conditions)[0] : undefined;
      ui.set({
        choice: {
          who: p ? speakerName(p.speaker, idx, profile()) : '',
          prompt: p ? fmt(p.text) : null,
          options: s.options.map((o) => ({ id: o.id, text: fmt(o.text), tone: o.tone ? GAME_CONFIG.tone_labels[o.tone] : null })),
        },
      });
      const pick = await wait<string>('choice');
      if (pick === CANCEL || !alive()) return;
      ui.set({ choice: null });
      // R-D0: câu phản ứng theo lựa chọn (ChoiceOption.lines) — phát trước khi báo xong bước.
      const reaction = s.options.find((o) => o.id === pick)?.lines;
      if (reaction?.length && !(await playLines(reaction))) return;
      if (s.stage?.length) { await hooks.stage(s, 'end'); if (!alive()) return; }
      if (!(await hooks.after(s, alive))) return;
      engine.complete(s.id, { option_id: pick });
    } else if (s.kind === 'photo') {
      // photoRunner tự gọi engine.complete; điểm nối chỉ bọc trước/sau (R-B3 có thể chuyển hẳn vào photoRunner).
      if (!(await hooks.before(s, alive))) return;
      if (s.stage?.length) { await hooks.stage(s, 'start'); if (!alive()) return; }
      await runPhoto(s, alive);
    } else if (s.kind === 'minigame') {
      if (!(await hooks.before(s, alive))) return;
      if (s.stage?.length) { await hooks.stage(s, 'start'); if (!alive()) return; }
      await runMinigame(s, alive);
    } else if (s.kind === 'free') {
      await runStep(s, alive, async () => {
        ui.set({ free: { text: fmt(s.prompt ?? 'Dạo quanh một chút rồi đi tiếp.') } });
        if ((await wait('free')) === CANCEL || !alive()) return false;
        ui.set({ free: null });
        return true;
      }, () => engine.complete(s.id));
    } else if (s.kind === 'album_restore') {
      await runStep(s, alive, () => notice('Album', 'Một trang Album hiện rõ trở lại.', 'album_restore'), () => engine.complete(s.id));
    }
  }

  /** Trình diễn mọi bước đang chờ thuộc loại "tự hiện", nhường quyền di chuyển/bấm nút sau mỗi đoạn thoại. */
  async function drain(opts?: { resume?: boolean }): Promise<void> {
    if (opts?.resume) pauseBeforeNext = false;
    for (;;) {
      refreshHud();
      const next = engine.activeSteps().find((r) => PRESENT.has(r.step.kind) && !presented.has(r.step.id));
      if (!next) {
        pauseBeforeNext = false;
        return;
      }
      const continuousStory = engine.dayId === 'd.g07.01' || engine.dayId === 'd.g07.02' || engine.dayId === 'd.g07.03';
      if (pauseBeforeNext && !continuousStory && next.step.kind !== 'free') {
        ui.set({ free: { text: 'Tự do di chuyển · Bấm nút hoặc Đi tiếp khi sẵn sàng' } });
        return;
      }
      pauseBeforeNext = false;
      presented.add(next.step.id);
      await presentStep(next);
      if (next.step.kind !== 'free' && !ui.get().dayEnd && !ui.get().endPrompt) {
        pauseBeforeNext = true;
      }
    }
  }

  /** Tiếp tục mạch trình diễn sau khoảng tự do di chuyển / tương tác nút. */
  const continueFree = () => {
    if (waiters.has('free')) {
      signal('free');
      return;
    }
    if (ui.get().free) {
      ui.set({ free: null });
      void enqueue(() => drain({ resume: true }));
    }
  };

  return {
    getEpoch: () => epoch,
    enqueue,
    wait,
    signal,
    cancelAll,
    locked,
    playLines,
    notice,
    drain,
    continueFree,
    runStep,
    hooks,
    addTicker: (fn: (dt: number) => void) => { tickers.add(fn); },
    deleteTicker: (fn: (dt: number) => void) => { tickers.delete(fn); },
    clearTickers: () => { tickers.clear(); },
    runTickers: (dt: number) => { for (const f of [...tickers]) f(dt); },
  };
}

export type PresentationQueue = ReturnType<typeof createPresentationQueue>;
