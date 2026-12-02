/** Sticker đã dán trên một trang sổ (cả hai tab Album): kéo để dời, nút × để gỡ; sticker "dán thử" có nhãn riêng. */
import type { PlacedStickerView } from '../store';
import { AlbumSticker, type StickerKind } from './albumStickers';

export type PreviewPlacedSticker = PlacedStickerView & { isPreview?: boolean };

export interface StickerHandlers {
  onStartMoveSticker: (pageId: string, sticker: PreviewPlacedSticker, e: PointerEvent) => void;
  onRemoveSticker: (pageId: string, sticker: PreviewPlacedSticker) => void;
}

export function PlacedStickers({ pageId, placed, onStartMoveSticker, onRemoveSticker }: { pageId: string; placed: PreviewPlacedSticker[] } & StickerHandlers) {
  return (
    <>
      {placed.map((stk) => (
        <div
          key={stk.id}
          data-sticker={stk.id}
          class={`g-placed-sticker ${stk.isPreview ? 'is-preview' : ''}`}
          style={{ left: `${stk.x}%`, top: `${stk.y}%` }}
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            onStartMoveSticker(pageId, stk, e);
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {stk.isPreview && <span class="g-placed-preview-tag">Thử</span>}
          <AlbumSticker kind={stk.kind as StickerKind} rotate={stk.rotate} />
          <button
            type="button"
            class="g-placed-sticker-del"
            aria-label="Gỡ sticker"
            onClick={(e) => { e.stopPropagation(); onRemoveSticker(pageId, stk); }}
          >×</button>
        </div>
      ))}
    </>
  );
}
