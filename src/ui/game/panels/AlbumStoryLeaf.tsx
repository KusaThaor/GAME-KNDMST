/**
 * Các trang giấy phần "Kỷ niệm": bìa, trang ký ức (ảnh + ghi chú, kỷ vật dán chồng như sticker) và trang cuối.
 * Dùng chung cho bảng Album và quyển sổ tự lật ở cảnh mở đầu. Khung trang cố định: không cuộn, trang dài chia ở `systems/albumPages`.
 * Phần chưa mở: bìa mờ không chữ, ô ảnh chỉ còn icon máy ảnh, ghi chú là vạch mờ (không lộ chữ), tên trang mờ nhẹ.
 */
import { NOTE_TEXT, noteOfAlbumEntry } from '../../../config/albumTour';
import { partDropId, stripPageNo, type MemoryPart } from '../../../systems/albumPages';
import type { AlbumEntryView, AlbumView, UiActions } from '../store';
import { AlbumSticker, pageDecoStickers, pickStickerKind } from './albumStickers';
import { PlacedStickers, type PreviewPlacedSticker, type StickerHandlers } from './PlacedStickers';

export type PageData = AlbumView['pages'][number];
export type StoryPart = MemoryPart<AlbumEntryView, AlbumEntryView>;

const SLOT_LABEL: Record<string, string> = {
  main_photo: 'Ảnh kỷ niệm', free_photo: 'Ảnh tự chọn', sticker: 'Sticker', note: 'Ghi chú', artifact: 'Kỷ vật',
  quest_record: 'Dấu đã làm', personal_memory: 'Ký ức riêng', back_note: 'Mặt sau ảnh',
};
const PAGE_LABEL: Record<string, string> = { faded: 'Còn mờ', restored: 'Đã phục hồi', enriched: 'Thêm kỷ niệm', complete: 'Trọn vẹn' };
const PHOTO_TILTS = [-1.2, 1.0, -0.8, 1.2];
const NOTE_TILTS = [1.0, -1.2, 0.9, -1.0];
const STICKER_TILTS = [-9, 8, -6, 11, -12];

const isNote = (e: AlbumEntryView) => e.slot_type === 'note' || e.slot_type === 'personal_memory';

/** Ảnh, ghi chú và kỷ vật của một Trang ký ức. Không có ghi chú riêng thì lấy chữ mặt sau ảnh. */
export function pageItems(p: PageData): { photos: AlbumEntryView[]; notes: AlbumEntryView[]; stickers: AlbumEntryView[] } {
  const items = p.entries.filter((e) => e.slot_type !== 'back_note');
  const direct = items.filter((e) => !e.isPhoto && isNote(e));
  const notes = direct.length > 0 ? direct : p.back ? [{
    id: p.back.entry_id, slot_type: 'note', owned: p.state !== 'locked', text: p.back.text, url: null, isPhoto: false, variants: 0, selected: 0,
  }] : [];
  return { photos: items.filter((e) => e.isPhoto), notes, stickers: items.filter((e) => !e.isPhoto && !isNote(e)) };
}

/** Icon máy ảnh nét mảnh — ô ảnh trống. */
export function CameraGlyph({ size = 40 }: { size?: number }) {
  return (
    <svg class="g-photo-blank-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  );
}

const BarLines = ({ n }: { n: number }) => <span class="g-bar-lines" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} />)}</span>;

export function MemoryLeaf({ p, part, pageIdx, a, placed, dragging, onStartMoveSticker, onRemoveSticker }: {
  p: PageData;
  part: StoryPart;
  pageIdx: number;
  /** null = chỉ xem (sổ tự lật): không có nút nào. */
  a: UiActions | null;
  placed: PreviewPlacedSticker[];
  dragging: boolean;
} & StickerHandlers) {
  const { stickers } = pageItems(p);
  const dropId = partDropId(p.page_id, part.part);
  const unopened = !p.entries.some((e) => e.owned);
  const first = part.part === 0;
  /** Trang 4: mỗi ô một ảnh đơn — không mặt sau, không chuyển Ảnh 1/2 (chủ dự án 11/12). */
  const single = p.page_id === 'page.d.g07.03';
  const decos = first && !unopened && p.state !== 'faded' ? pageDecoStickers(p.page_id) : [];
  const photo = part.photo;
  const note = part.note;
  const badges = first ? stickers : [];

  return (
    <section
      class={`g-album-page g-page st-${p.state} ${unopened ? 'is-unopened' : ''} ${dragging ? 'drop-ready' : ''}`}
      data-page={p.page_id}
      data-drop-page={dropId}
      data-state={p.state}
      data-part={part.part}
    >
      <div class="g-page-head">
        <h3>{stripPageNo(p.title)}</h3>
        {!unopened && PAGE_LABEL[p.state] && <span class="tag">{PAGE_LABEL[p.state]}</span>}
        {a && first && p.canRecall && (
          <button type="button" class="g-recall" data-act={`recall-${p.page_id}`} onClick={() => a.albumRecall(p.page_id)}>Nhớ lại</button>
        )}
      </div>
      {decos.length > 0 && (
        <div class="g-page-decos" aria-hidden="true">
          {decos.map((d, i) => <AlbumSticker key={i} kind={d.kind} rotate={d.rotate} />)}
        </div>
      )}
      <PlacedStickers pageId={dropId} placed={placed} onStartMoveSticker={onStartMoveSticker} onRemoveSticker={onRemoveSticker} />
      <div class={`g-mem ${photo ? '' : 'no-photo'}`}>
        {photo && (
          <div class={`g-scrap-photo ${photo.owned ? 'owned' : 'is-faded'}`} style={{ transform: `rotate(${PHOTO_TILTS[(pageIdx * 2 + part.part) % PHOTO_TILTS.length]}deg)` }} data-entry={photo.id} data-owned={String(photo.owned)}>
            <span class="g-washi" aria-hidden="true" />
            {!photo.owned ? (
              <div class="g-photo-blank" role="img" aria-label="Ảnh chưa mở"><CameraGlyph /></div>
            ) : !single && p.flipped && p.back ? (
              <div class="g-back" data-testid="photo-back">{p.back.text}</div>
            ) : photo.url ? (
              <img src={photo.url} alt="" data-testid="album-photo" />
            ) : (
              <div class="g-loading">Đang dựng lại ảnh…</div>
            )}
            {a && !single && photo.owned && p.back && (
              <div class="g-scrap-caption">
                <button type="button" data-act={`flip-${p.page_id}`} onClick={() => a.albumFlip(p.page_id)}>
                  {p.flipped ? 'Xem mặt trước' : 'Lật mặt sau'}
                </button>
              </div>
            )}
            {a && !single && photo.owned && photo.variants > 1 && !photo.keepSelected && (
              <div class="g-row g-variants">
                {Array.from({ length: photo.variants }, (_, k) => (
                  <button type="button" key={k} class={k === photo.selected ? 'on' : ''} data-act={`variant-${photo.id}-${k}`} onClick={() => a.albumSelect(photo.id, k)}>Ảnh {k + 1}</button>
                ))}
              </div>
            )}
          </div>
        )}
        {note && (
          <div class="g-scrap-notes">
            <div class={`g-scrap-note ${note.source.owned ? 'owned' : 'is-faded'}`} style={{ transform: `rotate(${NOTE_TILTS[(pageIdx * 2 + part.part) % NOTE_TILTS.length]}deg)` }} data-entry={note.source.id} data-owned={String(note.source.owned)}>
              {note.source.owned
                ? <p class="g-scrap-note-text owned">“{note.text}”</p>
                : <p class="g-scrap-note-text is-faded" aria-label="Lời ghi chưa mở"><BarLines n={2} /></p>}
            </div>
          </div>
        )}
        {badges.length > 0 && (
          <div class="g-scrap-extras">
            {badges.map((e, i) => {
              const noteId = e.owned && e.slot_type === 'artifact' ? noteOfAlbumEntry(e.id) : null;
              const label = e.owned ? e.text ?? SLOT_LABEL[e.slot_type] : `${SLOT_LABEL[e.slot_type] ?? 'Kỷ vật'} chưa mở`;
              return (
                <div key={e.id} class={`g-scrap-badge ${e.owned ? 'owned' : 'is-faded'}`} style={{ transform: `rotate(${STICKER_TILTS[(pageIdx * 3 + i) % STICKER_TILTS.length]}deg)` }} data-entry={e.id} data-owned={String(e.owned)}>
                  <AlbumSticker kind={pickStickerKind(e.id, e.slot_type, i)} label={label} />
                  {e.owned && e.text && <span class="g-badge-cap">{e.text}</span>}
                  {a && noteId && (
                    <button type="button" class="g-scrap-read" data-act={`note-open-${noteId}`} onClick={() => a.noteOpen(noteId)}>{NOTE_TEXT.read}</button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

export function CoverLeaf({ al, placed, dragging, onStartMoveSticker, onRemoveSticker }: {
  al: AlbumView;
  placed: PreviewPlacedSticker[];
  dragging: boolean;
} & StickerHandlers) {
  const unopened = al.pagesRestored === 0 && !al.coverUrl;
  return (
    <section class={`g-album-page g-album-cover-page ${unopened ? 'is-unopened' : ''} ${dragging ? 'drop-ready' : ''}`} data-drop-page="cover">
      <div class="g-cover">{al.coverUrl ? <img src={al.coverUrl} alt="Ảnh bìa" /> : <CameraGlyph size={44} />}</div>
      {unopened ? <BarLines n={1} /> : <p class="g-cover-title">Vùng Ký Ức</p>}
      <div class="g-cover-stickers" aria-hidden="true">
        <AlbumSticker kind="star" rotate={-12} />
        <AlbumSticker kind="camera" rotate={8} />
        <AlbumSticker kind="flower" rotate={-6} />
      </div>
      <PlacedStickers pageId="cover" placed={placed} onStartMoveSticker={onStartMoveSticker} onRemoveSticker={onRemoveSticker} />
    </section>
  );
}

export function BackEndPage({ al }: { al: AlbumView }) {
  const ownedCount = al.pages.reduce((n, p) => n + p.entries.filter((e) => e.owned).length, 0);
  return (
    <section class="g-album-page g-album-end-page">
      <div class="g-page-head"><h3>Góc Sticker & Kỷ Vật</h3></div>
      <p class="g-hint">Đã sưu tầm {ownedCount} mảnh ký ức trong quyển Album.</p>
      <div class="g-sticker-tray">
        {(['star', 'shuttle', 'boat', 'chalk', 'flower', 'rainbow', 'camera', 'clover', 'heart'] as const).map((k, i) => (
          <AlbumSticker key={k} kind={k} rotate={STICKER_TILTS[i % STICKER_TILTS.length]} />
        ))}
      </div>
    </section>
  );
}
