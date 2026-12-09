/**
 * GDD Trang 1 v0.4 §11 / §11.1 — dải hướng dẫn hai phần Album, nằm TRONG luồng bố cục của bảng Album (dưới đầu bảng),
 * nên không bao giờ che hai tab, nút Đóng hay nút được làm nổi. Chuyển nhịp chỉ bằng tab thật (AlbumPanel → a.albumTab);
 * dải này chỉ có "Tiếp" (qua lời hồi tưởng) và "Bỏ qua hướng dẫn".
 */
import { useEffect, useState } from 'preact/hooks';
import { ALBUM_TOUR_TEXT as T } from '../../../config/albumTour';
import './albumTour.css';

/** `**chữ**` → <strong>. */
export function richText(text: string) {
  return text.split('**').map((part, i) => (i % 2 === 1 ? <strong key={i}>{part}</strong> : part));
}

/** Space trên nút: game chặn Space ở cửa sổ (input.ts) nên tự bấm ở đây. */
export function spaceClicks(e: KeyboardEvent) {
  if (e.code !== 'Space' && e.key !== ' ') return;
  e.preventDefault();
  e.stopPropagation();
  if (e.type === 'keydown' && !e.repeat) (e.currentTarget as HTMLElement).click();
}

export function AlbumTour({ beat, recall, onSkip }: { beat: 1 | 2 | 3 | null; recall: string | null; onSkip: () => void }) {
  const [recallOpen, setRecallOpen] = useState(!!recall);
  useEffect(() => { if (beat !== 1) setRecallOpen(false); }, [beat]);
  if (beat !== 1 && beat !== 2) return null;
  const showRecall = recallOpen && !!recall && beat === 1;
  const line = beat === 1 ? T.step1 : T.step2;
  const hint = beat === 1 ? T.step1_hint : T.step2_hint;
  return (
    <div
      class={`g-album-tour beat-${beat} ${showRecall ? 'is-recall' : ''}`}
      data-testid="album-tour"
      data-beat={showRecall ? 'recall' : String(beat)}
      role="region"
      aria-label="Hướng dẫn Album"
    >
      <p class="g-album-tour-text" aria-live="polite">
        {showRecall ? (
          <span class="g-album-tour-recall" data-testid="album-recall"><span class="g-album-tour-who">{T.recall_label}</span> “{recall}”</span>
        ) : (
          <>
            <span class="g-album-tour-line">{richText(line)}</span>{' '}
            <span class="g-album-tour-hint" data-testid="album-tour-hint">{richText(hint)}</span>
          </>
        )}
      </p>
      <div class="g-album-tour-actions">
        {showRecall && (
          <button type="button" class="primary" data-act="album-tour-next" onClick={() => setRecallOpen(false)} onKeyDown={spaceClicks} onKeyUp={spaceClicks}>
            {T.next}
          </button>
        )}
        <button type="button" class="g-album-tour-skip" data-act="album-tour-skip" onClick={onSkip} onKeyDown={spaceClicks} onKeyUp={spaceClicks}>
          {T.skip}
        </button>
      </div>
    </div>
  );
}
