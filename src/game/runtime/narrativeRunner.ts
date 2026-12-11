/**
 * Trình chạy trình bày R-B2 (cắm vào `stepHooks`):
 *  - `before`: hiển thị `step.title_card` (fade ~0.5s – giữ – fade ~0.5s) và `step.narrative.before` trên `NarratorBanner`.
 *  - `after`: hiển thị `step.narrative.after` trên `NarratorBanner`.
 *  - `stage`: thực thi cue `camera` qua `dayScene.dollyCamera(point, dolly_ms)`.
 * Lời dẫn không khóa `queue.locked()` nên người chơi vẫn di chuyển tự do; hỗ trợ skip bằng Space/click và hủy sạch khi chuyển cảnh.
 */
import type { MemoryDay, NarrativeLine, StageAt, Step } from '../../content/types';
import { evalCondition, type ConditionContext } from '../../core/conditions';
import type { UiStore } from '../../ui/game/store';
import type { DayScene } from '../scenes/dayScene';
import { playSfx } from '../sfx';
import { CANCEL, type PresentationQueue } from './presentationQueue';
import type { StepHookPart } from './stepHooks';

export const DEFAULT_TITLE_CARD_MS = 3000;
export const DEFAULT_NARRATOR_MS = 2600;
export const DEFAULT_DOLLY_MS = 900;

export interface NarrativeRunnerDeps {
  ui: UiStore;
  fmt: (text: string) => string;
  conditions: ConditionContext;
  getQueue?: () => Pick<PresentationQueue, 'wait' | 'signal'> | null;
  getDayScene?: () => Pick<DayScene, 'dollyCamera'> | null;
  getCurrentDay?: () => MemoryDay | null;
  /** Tiêm bộ chờ tùy biến cho unit test; trả false nếu bị hủy. */
  waitMs?: (slot: string, ms: number, alive: () => boolean) => Promise<boolean>;
  /** Phát tiếng của dòng lời dẫn (`NarrativeLine.sfx`); mặc định game/sfx.ts. */
  sfx?: (cue: string) => void;
}

export interface NarrativeRunner extends StepHookPart {
  /**
   * Vào Ngày: đặt thẻ bối cảnh của bước lên màn hình NGAY (đồng bộ), không đợi người chơi tương tác với bước đó.
   * `before` của chính bước ấy sau này bỏ qua thẻ (chỉ phát lời dẫn). Bước không có thẻ → không làm gì.
   * Trả false nếu bị hủy giữa chừng.
   */
  openTitleCard(step: Step, alive: () => boolean): Promise<boolean>;
}

function matchesAt(cueAt: StageAt | undefined, targetAt: StageAt): boolean {
  const actual = cueAt ?? 'start';
  if (typeof targetAt === 'string') return actual === targetAt;
  return typeof actual === 'object' && actual.line === targetAt.line;
}

function resolveNarrativeText(line: NarrativeLine, conditions: ConditionContext): string | null {
  if (!line.when || evalCondition(line.when, conditions)) return line.text;
  return line.fallback || null;
}

function resolveBackdropUrl(path?: string): string | null {
  if (!path) return null;
  if (/^(https?:|data:|blob:|\/)/.test(path)) return path;
  const base = typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL ? import.meta.env.BASE_URL : '/';
  return `${base.endsWith('/') ? base : `${base}/`}${path}`;
}

export function createNarrativeRunner(deps: NarrativeRunnerDeps): NarrativeRunner {
  const { ui, fmt, conditions, getQueue, getDayScene, getCurrentDay } = deps;
  const sfx = deps.sfx ?? playSfx;
  /** Bước đã hiện thẻ lúc vào Ngày (openTitleCard) — `before` của nó bỏ qua thẻ. */
  const openedCards = new Set<string>();

  const waitOrSkip = async (slot: string, ms: number, alive: () => boolean): Promise<boolean> => {
    if (!alive()) return false;
    if (deps.waitMs) return deps.waitMs(slot, ms, alive);

    const queue = getQueue?.();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<'timeout'>((resolve) => {
      timer = setTimeout(() => resolve('timeout'), Math.max(0, ms));
    });
    if (!queue) {
      await timeout;
      return alive();
    }
    const result = await Promise.race([queue.wait(slot), timeout]);
    if (timer !== undefined) clearTimeout(timer);
    if (result === 'timeout') queue.signal(slot);
    if (result === CANCEL || !alive()) return false;
    return true;
  };

  /**
   * Chờ người chơi qua lời dẫn (luật đọc chung, game/readGate.ts): KHÔNG có hẹn giờ tự chuyển — `duration_ms` của dòng chỉ còn
   * là nhịp dự phòng khi không có hàng đợi (unit test / lab không giao diện). Timer của thẻ bối cảnh và cue dàn cảnh (waitOrSkip)
   * tách riêng, vẫn chạy theo thời lượng khai báo.
   */
  const waitForReader = async (ms: number, alive: () => boolean): Promise<boolean> => {
    if (!alive()) return false;
    if (deps.waitMs) return deps.waitMs('next', ms, alive);
    const queue = getQueue?.();
    if (!queue) return waitOrSkip('next', ms, alive);
    const result = await queue.wait('next');
    return result !== CANCEL && alive();
  };

  const playNarrative = async (lines: readonly NarrativeLine[], alive: () => boolean): Promise<boolean> => {
    for (const line of lines) {
      if (!alive()) return false;
      const text = resolveNarrativeText(line, conditions);
      if (!text) continue;
      ui.set({
        narrator: {
          text: fmt(text),
          channel: line.channel ?? 'narrator',
          backdrop: resolveBackdropUrl(line.backdrop),
        },
      });
      if (line.sfx) sfx(line.sfx);
      const ok = await waitForReader(line.duration_ms ?? DEFAULT_NARRATOR_MS, alive);
      if (!ok) {
        ui.set({ narrator: null });
        return false;
      }
    }
    ui.set({ narrator: null });
    return alive();
  };

  /** Đặt thẻ lên màn hình ngay trong lượt gọi, rồi mới chờ hết thời lượng. */
  const showTitleCard = async (card: NonNullable<Step['title_card']>, alive: () => boolean, instant: boolean): Promise<boolean> => {
    const durationMs = card.duration_ms ?? DEFAULT_TITLE_CARD_MS;
    ui.set({
      titleCard: {
        title: fmt(card.title),
        subtitle: card.subtitle ? fmt(card.subtitle) : null,
        durationMs,
        backdrop: resolveBackdropUrl(card.backdrop),
        ...(instant ? { instant } : {}),
      },
    });
    const ok = await waitOrSkip('title_card', durationMs, alive);
    ui.set({ titleCard: null });
    return ok;
  };

  return {
    id: 'R-B2 narrative',
    openTitleCard(step: Step, alive: () => boolean) {
      if (!step.title_card) return Promise.resolve(true);
      openedCards.add(step.id);
      return showTitleCard(step.title_card, alive, true);
    },
    async before(step: Step, alive: () => boolean) {
      if (!alive()) return false;
      if (step.title_card && !openedCards.delete(step.id)) {
        if (!(await showTitleCard(step.title_card, alive, false))) return false;
      }
      if (step.narrative?.before?.length) {
        if (!(await playNarrative(step.narrative.before, alive))) return false;
      }
      return alive();
    },
    async after(step: Step, alive: () => boolean) {
      if (!alive()) return false;
      if (step.narrative?.after?.length) {
        if (!(await playNarrative(step.narrative.after, alive))) return false;
      }
      return alive();
    },
    async stage(step: Step, at: StageAt) {
      const cues = step.stage;
      if (!cues?.length) return;
      const scene = getDayScene?.();
      const day = getCurrentDay?.();
      for (const cue of cues) {
        if (!matchesAt(cue.at, at) || cue.cue !== 'camera') continue;
        if (!scene) continue;
        if (cue.camera_id === null) {
          scene.dollyCamera(null, cue.dolly_ms);
          continue;
        }
        const point = day?.cameras.find((c) => c.id === cue.camera_id);
        if (!point) continue;
        const ms = cue.dolly_ms ?? DEFAULT_DOLLY_MS;
        scene.dollyCamera(point, ms);
        if (cue.wait && ms > 0) {
          await waitOrSkip('stage_camera', ms, () => true);
        }
      }
    },
  };
}
