/**
 * Các trang của quyển sổ "Khoảnh khắc tự do": trang bìa, trang ảnh dán kiểu scrapbook (mỗi trang 2 ô cố định),
 * mảnh ghi chú tự do và hộp sửa ghi chú. Khung sách, lật trang, sticker và giấy/bìa dùng chung ở AlbumPanel.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { FREE_ALBUM_CONFIG as CFG, FREE_NOTE_STYLES, PHOTO_TEXT as T } from '../../../config/photoMode';
import type { FreePageNote } from '../../../core/save';
import { COVER_PAGE_ID, freePageId } from '../../../systems/freeAlbumLayout';
import { isTouchPrimary } from '../keyboardAvoid';
import type { FreePhotoView, FreePhotosView, UiActions } from '../store';
import { WASHI_STYLES } from './albumCatalog';
import { AlbumSticker } from './albumStickers';
import { CameraGlyph } from './AlbumStoryLeaf';
import { photoDateLabel } from './freePhotoDate';
import { PlacedStickers, type PreviewPlacedSticker, type StickerHandlers } from './PlacedStickers';

/** Băng dính trên một tấm ảnh: 'auto' theo băng dính của quyển sổ, 'none' không dán. */
export function SnapTape({ washi }: { washi: string }) {
  if (washi === 'none') return null;
  const own = WASHI_STYLES.find((w) => w.id === washi);
  return <span class="g-washi" aria-hidden="true" data-washi={washi} style={own ? { background: own.swatch } : undefined} />;
}

function Snapshot({ photo, onOpen }: { photo: FreePhotoView; onOpen: (id: string, decorate: boolean) => void }) {
  const date = photoDateLabel(photo.taken_at);
  /** Tỉ lệ thật của ảnh (4:3, 1:1, 16:9, polaroid) — để khung ôm sát ảnh. */
  const [aspect, setAspect] = useState<number | null>(null);
  return (
    <figure class={`g-snap is-photo frame-${photo.frame}`} style={{ transform: `rotate(${photo.tilt}deg)`, ...(aspect ? { '--a': String(aspect) } : {}) }} data-testid="free-photo" data-slot={photo.slot} data-missing={String(photo.missing)}>
      <SnapTape washi={photo.washi} />
      <button type="button" class="g-snap-img" data-act="free-view" aria-label={`Xem ảnh chụp ${date}`} onClick={() => onOpen(photo.id, false)}>
        {photo.url ? <img src={photo.url} alt={`Ảnh chụp ${date}`} draggable={false} onLoad={(e) => { const img = e.currentTarget as HTMLImageElement; if (img.naturalHeight) setAspect(img.naturalWidth / img.naturalHeight); }} /> : <span class="g-snap-blank">{photo.missing ? T.album_missing : '…'}</span>}
      </button>
      <figcaption>
        <button type="button" class={`g-snap-caption note-${photo.noteStyle} ${photo.caption ? '' : 'is-empty'}`} data-act="free-caption" onClick={() => onOpen(photo.id, true)}>
          {photo.caption || `✎ ${T.caption_placeholder}`}
        </button>
        <span class="g-snap-date">{date}</span>
      </figcaption>
    </figure>
  );
}

const openCamera = (a: UiActions) => () => { a.closePanel(); a.cameraOpen(); };

/** Mảnh ghi chú dán tự do: kéo để dời (thả trong trang), bấm để sửa. */
function PageNote({ pageId, note, a, onEdit }: { pageId: string; note: FreePageNote; a: UiActions; onEdit: (pageId: string, noteId: string) => void }) {
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  const start = (e: PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget as HTMLElement;
    const page = el.closest<HTMLElement>('[data-drop-page]');
    const from = { x: e.clientX, y: e.clientY };
    const move = (m: PointerEvent) => { if (m.pointerId === e.pointerId) setDrag({ dx: m.clientX - from.x, dy: m.clientY - from.y }); };
    const stop = (u: PointerEvent) => {
      if (u.pointerId !== e.pointerId) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      setDrag(null);
      if (u.type === 'pointercancel') return;
      const dx = u.clientX - from.x, dy = u.clientY - from.y;
      if (Math.hypot(dx, dy) < 8) { onEdit(pageId, note.id); return; }
      const r = page?.getBoundingClientRect();
      if (!r) return;
      a.freeNoteUpdate(pageId, note.id, { x: note.x + (dx / Math.max(1, r.width)) * 100, y: note.y + (dy / Math.max(1, r.height)) * 100 });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  };
  return (
    <button
      type="button"
      class={`g-page-note note-${note.style} ${drag ? 'is-dragging' : ''}`}
      data-testid="free-note"
      data-note={note.id}
      data-act="free-note-edit"
      style={{ left: `${note.x}%`, top: `${note.y}%`, transform: `translate(calc(-50% + ${drag?.dx ?? 0}px), calc(-50% + ${drag?.dy ?? 0}px)) rotate(${note.tilt}deg)` }}
      onPointerDown={start}
      onClick={(e) => { e.stopPropagation(); if (e.detail === 0) onEdit(pageId, note.id); }}   // bàn phím: Enter/Space
    >
      {note.text || T.note_placeholder}
    </button>
  );
}

export interface FreeLeafProps extends StickerHandlers {
  view: FreePhotosView;
  a: UiActions;
  placed: PreviewPlacedSticker[];
  dragging: boolean;
  onEditNote: (pageId: string, noteId: string) => void;
}

function Overlays({ pageId, view, a, placed, onEditNote, onStartMoveSticker, onRemoveSticker }: FreeLeafProps & { pageId: string }) {
  return (
    <>
      {(view.notes[pageId] ?? []).map((n) => <PageNote key={n.id} pageId={pageId} note={n} a={a} onEdit={onEditNote} />)}
      <PlacedStickers pageId={pageId} placed={placed} onStartMoveSticker={onStartMoveSticker} onRemoveSticker={onRemoveSticker} />
    </>
  );
}

export function FreeCoverLeaf(props: FreeLeafProps & { message?: string | null }) {
  const { view, a, dragging, message } = props;
  const newest = view.items.find((p) => p.url);
  const [aspect, setAspect] = useState<number | null>(null);
  return (
    <section class={`g-album-page g-album-cover-page g-free-cover ${dragging ? 'drop-ready' : ''}`} data-drop-page={COVER_PAGE_ID}>
      <div class="g-cover-badge">{T.album_tab_free.toUpperCase()}</div>
      {newest ? (
        <figure class="g-snap frame-polaroid g-free-cover-snap" style={{ transform: 'rotate(-2deg)', ...(aspect ? { '--a': String(aspect) } : {}) }}>
          <SnapTape washi="auto" />
          <div class="g-snap-img">
            <img src={newest.url!} alt="" draggable={false} onLoad={(e) => { const img = e.currentTarget as HTMLImageElement; if (img.naturalHeight) setAspect(img.naturalWidth / img.naturalHeight); }} />
          </div>
        </figure>
      ) : (
        <button type="button" class="g-snap frame-polaroid g-free-cover-snap is-camera" data-act="free-open-camera" aria-label={T.open} style={{ transform: 'rotate(-2deg)' }} onClick={openCamera(a)}>
          <SnapTape washi="auto" />
          <span class="g-snap-img"><span class="g-snap-blank"><CameraGlyph /></span></span>
        </button>
      )}
      {view.items.length === 0 ? (
        <p class="g-free-empty" data-testid="free-empty">{T.album_empty}</p>
      ) : (
        <p class="g-cover-title">{T.album_cover_title}</p>
      )}
      <div class="g-free-count" data-testid="free-count">
        {view.used}/{view.capacity} ô
        <i aria-hidden="true"><b style={{ width: `${Math.min(100, (view.used / Math.max(1, view.capacity)) * 100)}%` }} /></i>
      </div>
      {message && <p class="g-free-message" role="status" data-testid="free-message">{message}</p>}
      <Overlays {...props} pageId={COVER_PAGE_ID} />
    </section>
  );
}

export function FreePageLeaf(props: FreeLeafProps & { page: number; onOpen: (id: string, decorate: boolean) => void }) {
  const { view, a, page, dragging, onOpen } = props;
  const bySlot = new Map(view.items.map((p) => [p.slot, p]));
  const limit = Math.max(view.capacity, ...view.items.map((p) => p.slot + 1));
  const slots = Array.from({ length: CFG.photos_per_page }, (_, i) => page * CFG.photos_per_page + i);
  const pageId = freePageId(page);
  return (
    <section class={`g-album-page g-free-page ${dragging ? 'drop-ready' : ''}`} data-drop-page={pageId} data-page={pageId}>
      {slots.map((slot) => {
        const photo = bySlot.get(slot);
        return (
          <div key={photo?.id ?? slot} class="g-snap-cell">
            {photo ? <Snapshot photo={photo} onOpen={onOpen} /> : slot >= limit ? null : (
              <button type="button" class="g-snap is-waiting" data-testid="free-slot-empty" data-act="free-open-camera" aria-label={`${T.slot_waiting} — ${T.open}`} onClick={openCamera(a)} style={{ transform: `rotate(${CFG.default_tilts[slot % CFG.default_tilts.length] / 2}deg)` }}>
                <SnapTape washi="auto" />
                <CameraGlyph size={34} />
              </button>
            )}
          </div>
        );
      })}
      <Overlays {...props} pageId={pageId} />
    </section>
  );
}

export function FreeEndLeaf() {
  return (
    <section class="g-album-page g-album-end-page">
      <div class="g-cover-stickers" aria-hidden="true">
        <AlbumSticker kind="heart" rotate={-10} />
        <AlbumSticker kind="clover" rotate={8} />
        <AlbumSticker kind="star" rotate={-5} />
      </div>
      <p class="g-cover-title">{T.album_end_title}</p>
    </section>
  );
}

/**
 * Ô nhập chữ giữ bản nháp riêng: không ghi đè lại ô đang gõ (bộ gõ tiếng Việt trên điện thoại đang ghép dấu).
 * Cảm ứng không tự focus: bàn phím ảo bật lên sẽ che mất trang sổ, người chơi chạm vào ô mới mở.
 */
export function DraftText({ value, max, label, act, autoFocus, onChange }: { value: string; max: number; label: string; act: string; autoFocus?: boolean; onChange: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  return (
    <label class="g-free-text">
      <span>{label} <small>{Array.from(draft).length}/{max}</small></span>
      <textarea
        data-act={act}
        rows={2}
        maxLength={max}
        value={draft}
        ref={(el) => { if (el && autoFocus && !isTouchPrimary() && !el.dataset.focused) { el.dataset.focused = '1'; el.focus(); } }}
        onInput={(e) => { const v = (e.target as HTMLTextAreaElement).value; setDraft(v); onChange(v); }}
      />
    </label>
  );
}

export function TiltControl({ tilt, onChange }: { tilt: number; onChange: (v: number) => void }) {
  return (
    <div class="g-decor-row">
      <span>{T.decor_tilt}</span>
      <button type="button" data-act="free-tilt-left" aria-label={T.tilt_left} disabled={tilt <= -CFG.tilt_max} onClick={() => onChange(tilt - CFG.tilt_step)}>↺</button>
      <button type="button" data-act="free-tilt-zero" onClick={() => onChange(0)}>{tilt > 0 ? '+' : ''}{tilt}°</button>
      <button type="button" data-act="free-tilt-right" aria-label={T.tilt_right} disabled={tilt >= CFG.tilt_max} onClick={() => onChange(tilt + CFG.tilt_step)}>↻</button>
    </div>
  );
}

export function NoteStyleChips({ value, onPick }: { value: string; onPick: (id: string) => void }) {
  return (
    <div class="g-decor-row">
      <span>{T.decor_note_style}</span>
      {FREE_NOTE_STYLES.map((st) => (
        <button type="button" key={st.id} class={`g-decor-chip note-${st.id} ${value === st.id ? 'on' : ''}`} data-act={`free-note-style-${st.id}`} aria-pressed={value === st.id} onClick={() => onPick(st.id)}>{st.label}</button>
      ))}
    </div>
  );
}

export function FreeNoteEditor({ pageId, note, a, onClose }: { pageId: string; note: FreePageNote; a: UiActions; onClose: () => void }) {
  // đóng bằng cách nào (Xong, đóng Album, đổi tab) thì ghi chú để trống cũng được bỏ
  const text = useRef(note.text);
  text.current = note.text;
  useEffect(() => () => { if (!text.current.trim()) a.freeNoteRemove(pageId, note.id); }, [pageId, note.id]);
  return (
    <div class="g-free-sheet" data-testid="free-note-editor" onPointerDown={(e) => e.stopPropagation()}>
      <DraftText key={note.id} value={note.text} max={CFG.note_max} label={T.note_label} act="free-note-input" autoFocus onChange={(text) => a.freeNoteUpdate(pageId, note.id, { text })} />
      <NoteStyleChips value={note.style} onPick={(style) => a.freeNoteUpdate(pageId, note.id, { style })} />
      <TiltControl tilt={note.tilt} onChange={(tilt) => a.freeNoteUpdate(pageId, note.id, { tilt })} />
      <p class="g-hint">{T.note_drag_hint}</p>
      <div class="g-decor-row is-end">
        <button type="button" data-act="free-note-delete" onClick={() => { a.freeNoteRemove(pageId, note.id); onClose(); }}>{T.album_delete}</button>
        <button type="button" class="primary" data-act="free-note-done" onClick={onClose}>{T.done}</button>
      </div>
    </div>
  );
}
