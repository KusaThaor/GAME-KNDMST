/**
 * GDD Trang 1 v0.4 §8 — cảnh báo phạt về lớp trễ trên HUD mục tiêu: thời gian tới lần trừ kế + tổng đã bị trừ.
 * Dữ liệu `UiState.lateTimer` do bước `late_return` (nhóm B) đặt từ `systems/lateReturn.ts`.
 */
import { LATE_RETURN } from '../../../config/lateReturn';
import { SHOP_DEMO_CONFIG } from '../../../config/shopDemo';

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;

export function LateTimerBadge({ t }: { t: { next_s: number; lost: number } }) {
  const label = `Về lớp trễ: −${LATE_RETURN.penalty_per_min} ${SHOP_DEMO_CONFIG.demo_wallet.coin_label} sau ${mmss(t.next_s)}`
    + (t.lost > 0 ? `, đã trừ ${t.lost}` : '');
  return (
    <span style={{ position: 'fixed', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', margin: 0, pointerEvents: 'none' }} class={`hud-late${t.next_s <= 10 ? ' is-soon' : ''}`} data-testid="late-timer" role="timer" aria-label={label} title={label}>
      ⏱ −{LATE_RETURN.penalty_per_min} sau <b>{mmss(t.next_s)}</b>
      {t.lost > 0 && <span class="hud-late-lost">(−{t.lost})</span>}
    </span>
  );
}
