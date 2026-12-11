/**
 * GDD Trang 1 v0.4 §11 / §11.1 — dải hướng dẫn hai phần Album, nằm TRONG luồng bố cục của bảng Album (dưới đầu bảng),
 * nên không bao giờ che hai tab, nút Đóng hay nút được làm nổi. Chuyển nhịp chỉ bằng tab thật (AlbumPanel → a.albumTab);
 * dải này chỉ có "Tiếp" (qua lời hồi tưởng) và "Bỏ qua hướng dẫn".
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { ReadGate } from '../../../game/readGate';
import { useAdvanceTap } from '../useAdvanceTap';
import { useReadFrame } from '../useReadFrame';
import { Pop } from '../overlays/NoticeModal';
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

/** Khung đọc riêng của câu hồi tưởng (popup suy nghĩ, "lại chơi và fix" tr.18) — cùng luật đọc với thoại. */
const recallGate = new ReadGate();

/** Suy nghĩ hồi tưởng: popup giữa bảng như lúc mở Hộp Kỷ Vật; chữ hiện dần, 500 ms sau khi đủ chữ mới hiện "Tiếp", một lần bấm mới mới đóng. */
function RecallPopup({ recall, onDone }: { recall: string; onDone: () => void }) {
  const frame = useRef({});                                   // một khung cho mỗi lần mở
  // Phải mở khung TRƯỚC useReadFrame: effect chạy theo thứ tự khai báo, và khung chữ chụp mã khung lúc khởi chạy.
  useEffect(() => { recallGate.begin(); return () => recallGate.end(); }, []);
  const read = useReadFrame(recall, frame.current, recallGate);
  const press = () => { if (recallGate.press() === 'advance') onDone(); };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || (e.code !== 'Space' && e.code !== 'Enter')) return;   // giữ phím không phải lần bấm mới
      e.preventDefault(); e.stopPropagation();
      press();
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, []);
  const tap = useAdvanceTap(press, {});
  return (
    <Pop class="g-card g-thought-pop is-recall g-click" testid="album-recall" act="album-recall" tap={tap}>
      <div class="g-thought-who">{T.recall_label}</div>
      <p class="text" data-full-text={recall}>
        <span>“{recall.slice(0, read.shown)}</span>{read.typing ? <span class="g-read-rest" aria-hidden="true">{recall.slice(read.shown)}</span> : null}<span>{read.typing ? '' : '”'}</span>
      </p>
      <div class="g-thought-actions">
        {read.ready ? <button type="button" class="primary" data-act="album-tour-next" onClick={onDone}>{T.next}</button> : <span class="next">&nbsp;</span>}
      </div>
    </Pop>
  );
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
      {showRecall && <RecallPopup recall={recall!} onDone={() => setRecallOpen(false)} />}
      <p class="g-album-tour-text" aria-live="polite">
        {showRecall ? null : (
          <>
            <span class="g-album-tour-line">{richText(line)}</span>{' '}
            <span class="g-album-tour-hint" data-testid="album-tour-hint">{richText(hint)}</span>
          </>
        )}
      </p>
      <div class="g-album-tour-actions">
        <button type="button" class="g-album-tour-skip" data-act="album-tour-skip" onClick={onSkip} onKeyDown={spaceClicks} onKeyUp={spaceClicks}>
          {T.skip}
        </button>
      </div>
    </div>
  );
}
