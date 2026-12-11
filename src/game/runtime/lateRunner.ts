/**
 * GDD Trang 1 v0.4 §8 — runtime của bước `late_return`: nối `systems/lateReturn.ts` (hàm thuần trên SaveState) vào vòng lặp game.
 *  - vào bước → `beginLate` (cùng khóa thì giữ ms/kỳ đã trừ nên tải lại không xóa phạt, không trừ lặp);
 *  - mỗi khung hình CHƠI CHỦ ĐỘNG → `tickLate`; người gọi truyền `active: false` khi menu/thoại/khóa input/tab ẩn;
 *  - qua mốc → cập nhật ví HUD + lưu một lần; đẩy `{ next_s, lost }` lên `ui.lateTimer`;
 *  - tới nơi → `endLate`, tắt đồng hồ, hoàn thành bước.
 * Không đụng cảnh 3D: người gọi tự biết đã tới nơi (`arrived`).
 */
import type { Step } from '../../content/types';
import type { EventBus } from '../../core/eventBus';
import type { SaveState } from '../../core/save';
import { LATE_RETURN, type LateReturnConfig } from '../../config/lateReturn';
import { beginLate, endLate, tickLate } from '../../systems/lateReturn';
import type { QuestEngine } from '../../systems/questEngine';
import type { UiStore } from '../../ui/game/store';
import { syncWalletView } from './walletSync';
import { isReplayPlay } from '../../systems/rewards';

export interface LateRunnerDeps {
  save: SaveState;
  bus: EventBus;
  engine: QuestEngine;
  ui: UiStore;
  /** Báo người chơi vừa bị trừ xu (toast). */
  onCharged?: (coins: number, lostTotal: number) => void;
}

export interface LateTickEnv {
  /** Bước Main đang chờ. */
  step: Step | null;
  /** Đang chơi chủ động (không menu/thoại/fade/tab ẩn). */
  active: boolean;
  /** Người chơi đã qua ngưỡng cửa lớp. */
  arrived: boolean;
}

/** Lưu thời gian đã tích lũy mỗi chừng này giây chơi chủ động (kèm mỗi lần bị trừ xu), để tải lại không mất quá nhiều. */
const SAVE_EVERY_S = 10;

export function createLateRunner(deps: LateRunnerDeps) {
  const { save, bus, engine, ui } = deps;
  let activeStep: string | null = null;
  let cfg: LateReturnConfig = LATE_RETURN;
  let sinceSave = 0;
  let lastShown = '';

  const show = (v: { next_s: number; lost: number } | null) => {
    if (isReplayPlay(save)) v = null;
    const k = v ? `${v.next_s}/${v.lost}` : '';
    if (k === lastShown) return;
    lastShown = k;
    ui.set({ lateTimer: v });
  };

  function reset() {
    activeStep = null; sinceSave = 0;
    show(null);
  }

  function tick(dt: number, env: LateTickEnv) {
    const s = env.step && env.step.kind === 'late_return' ? env.step : null;
    const dayId = engine.dayId;
    if (!s || !dayId) { if (activeStep) reset(); return; }
    if (activeStep !== s.id) {
      activeStep = s.id;
      cfg = { ...LATE_RETURN, penalty_per_min: s.penalty_per_min, grace_s: s.grace_s };
      sinceSave = 0;
      show(beginLate(save, dayId, s.id, cfg));
    }
    if (env.arrived) {
      const lost = endLate(save, cfg);
      reset();
      bus.emit('save_requested', { reason: 'late_return_done' });
      if (lost >= 0) engine.complete(s.id);
      return;
    }
    if (!env.active) return;
    const r = tickLate(save, dayId, s.id, dt * 1000, cfg);
    if (!r) return;
    show({ next_s: r.next_s, lost: r.lost });
    sinceSave += dt;
    if (r.charged > 0) {
      syncWalletView(ui, save);
      sinceSave = 0;
      bus.emit('save_requested', { reason: 'late_penalty' });
      deps.onCharged?.(r.charged, r.lost);
    } else if (sinceSave >= SAVE_EVERY_S) {
      sinceSave = 0;
      bus.emit('save_requested', { reason: 'late_tick' });
    }
  }

  return { tick, reset, current: () => activeStep };
}

export type LateRunner = ReturnType<typeof createLateRunner>;
