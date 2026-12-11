/**
 * Cảnh mở đầu (GDD Trang 1 v0.4 §3; chủ dự án 11/12): quyển Album trên bàn TỰ mở, lật vài trang rồi đóng lại, trong lúc người chơi
 * đọc thoại. Sổ nhỏ nằm ở nửa trên màn, không phủ ô thoại, không nhận con trỏ (bấm/chạm đi thẳng xuống cảnh để qua thoại).
 * Giảm chuyển động (prefers-reduced-motion): đổi trang tĩnh, không lật.
 */
import { useEffect, useState } from 'preact/hooks';
import type { AlbumStyle, UiState } from '../store';
import { memoryParts } from '../../../systems/albumPages';
import { CoverLeaf, MemoryLeaf, pageItems, type PageData } from './AlbumStoryLeaf';
import { useMediaQuery } from './useMediaQuery';

/** Mốc thời gian (ms) từ lúc hiện: mở bìa → lật → lật → đóng. */
export const PEEK_STEPS_MS = [350, 1900, 3450, 5000] as const;
/** 0 = còn đóng, 1–3 = đang mở (ba cặp trang), 4 = đã đóng lại. */
type Step = 0 | 1 | 2 | 3 | 4;

const noop = () => undefined;

export function NotebookPeek({ s }: { s: UiState }) {
  const [step, setStep] = useState<Step>(0);
  const still = useMediaQuery('(prefers-reduced-motion: reduce)');
  useEffect(() => {
    const timers = PEEK_STEPS_MS.map((ms, i) => window.setTimeout(() => setStep((i + 1) as Step), ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, []);
  const al = s.album;
  if (!al) return null;
  const style: AlbumStyle = al.albumStyle ?? { paperColor: 'cream', paperPattern: 'dots', coverTheme: 'classic', washiStyle: 'amber' };
  const open = step >= 1 && step <= 3;
  const leaf = (p: PageData | undefined, i: number) => {
    if (i < 0) return <CoverLeaf al={al} placed={[]} dragging={false} onStartMoveSticker={noop} onRemoveSticker={noop} />;
    if (!p) return <section class="g-album-page g-nbpeek-blank" />;
    const items = pageItems(p);
    return <MemoryLeaf p={p} part={memoryParts(items.photos, items.notes, (n) => n.text ?? '', 60)[0]} pageIdx={i} a={null} placed={[]} dragging={false} onStartMoveSticker={noop} onRemoveSticker={noop} />;
  };
  /** -1 = bìa; số vượt quá số Trang = trang trắng. */
  const spreads: [number, number][] = [[-1, 0], [1, 2], [3, al.pages.length]];
  const [l, r] = spreads[Math.min(2, Math.max(0, step - 1))];

  return (
    <div class="g-nbpeek" data-testid="panel-notebook" data-step={step} data-open={String(open)} aria-hidden="true">
      {open ? (
        <div class={`g-album g-nbpeek-book theme-${style.coverTheme} paper-${style.paperColor} pattern-${style.paperPattern} washi-${style.washiStyle}`}>
          <div class="g-album-spread">
            <div class="g-album-leaf left"><div class="g-leaf-body">{leaf(al.pages[l], l)}</div></div>
            <div class="g-album-spine" />
            <div class="g-album-leaf right"><div class="g-leaf-body">{leaf(al.pages[r], r)}</div></div>
            {!still && step > 1 && <div key={step} class="g-album-flipper next"><div class="g-album-flipper-face" /></div>}
          </div>
        </div>
      ) : (
        <div class="g-nbpeek-cover"><span class="g-bar-lines"><i /><i /></span></div>
      )}
    </div>
  );
}
