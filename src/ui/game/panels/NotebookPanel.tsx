import type { UiActions, UiState } from '../store';
import { Pop } from '../overlays/NoticeModal';
import { useAdvanceTap } from '../useAdvanceTap';
import { Kbd } from '../Kbd';
import { NOTEBOOK_FRAME_COUNT } from '../../../systems/hubIntro';
import './notebook.css';

/**
 * Sổ đỏ ở HUB (GDD Trang 1 v0.4 §3): bìa → tự lật một lần → năm khung ảnh trống/mờ. Chạm vùng đọc trống khi đang có thoại = qua một lượt.
 * Đang trong chuỗi đọc bắt buộc thì không có nút đóng (đọc hết mới đóng); xem lại sau đó có nút Gấp sổ.
 */
export function NotebookPanel({ s, a }: { s: UiState; a: UiActions }) {
  const stage = s.notebook?.stage ?? 'frames';
  const reading = !!(s.dialogue || s.narrator);
  const readTap = useAdvanceTap(a.tapAdvance, { enabled: reading, token: `${s.dialogue?.text ?? ''}|${s.narrator?.text ?? ''}`, ignoreInteractive: true });
  const touch = s.device === 'touch';
  return (
    <Pop class={`g-panel g-notebook g-notebook-${stage}`} testid="panel-notebook" tap={readTap}>
      <div class="g-nb-book" data-stage={stage}>
        <div class="g-nb-cover" aria-hidden="true">
          <span class="g-nb-cover-title">Sổ</span>
          <span class="g-nb-cover-name">tên đã mờ…</span>
        </div>
        <div class="g-nb-spread" data-testid="notebook-spread">
          {Array.from({ length: NOTEBOOK_FRAME_COUNT }, (_, i) => (
            <div key={i} class="g-nb-frame" data-testid="notebook-frame" style={{ '--tilt': `${(i % 2 ? 1 : -1) * (1 + i * 0.6)}deg` } as never}>
              <span class="g-nb-frame-blur" />
            </div>
          ))}
        </div>
      </div>
      {!reading && stage === 'frames' && (
        <button data-act="close" class="g-nb-close" onClick={a.closePanel}>Gấp sổ lại{!touch && <> <Kbd>Esc</Kbd></>}</button>
      )}
    </Pop>
  );
}
