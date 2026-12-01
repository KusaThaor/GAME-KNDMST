/** Xem lớn một ảnh trong sổ: tải xuống, chia sẻ, xóa (2 bước) và trang trí — quote, khung, băng dính, góc nghiêng. */
import { useState } from 'preact/hooks';
import { FREE_ALBUM_CONFIG as CFG, FREE_FRAME_STYLES, PHOTO_TEXT as T } from '../../../config/photoMode';
import type { FreePhotoView, UiActions } from '../store';
import { isUnlocked, WASHI_STYLES, type UnlockRule } from './albumCatalog';
import { photoDateLabel } from './freePhotoDate';
import { DraftText, NoteStyleChips, SnapTape, TiltControl } from './FreePhotoAlbumUI';

export function FreePhotoViewer({ photo, a, message, startDecorating, pagesRestored, iapPacks, onClose }: {
  photo: FreePhotoView; a: UiActions; message?: string | null; startDecorating: boolean;
  pagesRestored: number; iapPacks: readonly string[]; onClose: () => void;
}) {
  const [decorating, setDecorating] = useState(startDecorating);
  const [armed, setArmed] = useState(false);
  /** Băng dính đang khóa: chỉ xem thử, không lưu. */
  const [tryOn, setTryOn] = useState<{ id: string; rule: UnlockRule } | null>(null);
  const date = photoDateLabel(photo.taken_at);
  const set = (patch: Parameters<UiActions['freePhotoDecorate']>[1]) => a.freePhotoDecorate(photo.id, patch);
  const washiChoices = [
    { id: 'auto', label: T.washi_auto, swatch: '', unlock: { type: 'free' } as UnlockRule },
    { id: 'none', label: T.washi_none, swatch: '', unlock: { type: 'free' } as UnlockRule },
    ...WASHI_STYLES,
  ];
  return (
    <div class={`g-free-viewer ${decorating ? 'is-decorating' : ''}`} data-testid="free-big" onPointerDown={(e) => e.stopPropagation()}>
      <div class="g-free-viewer-photo">
        <figure class={`g-snap frame-${photo.frame}`} style={{ transform: `rotate(${photo.tilt}deg)` }}>
          <SnapTape washi={tryOn?.id ?? photo.washi} />
          <div class="g-snap-img">
            {photo.url ? <img src={photo.url} alt={`Ảnh chụp ${date}`} /> : <span class="g-snap-blank">{photo.missing ? T.album_missing : '…'}</span>}
          </div>
          <figcaption>
            {photo.caption && <span class={`g-snap-caption note-${photo.noteStyle}`}>{photo.caption}</span>}
            <span class="g-snap-date">{date}</span>
          </figcaption>
        </figure>
      </div>
      <div class="g-free-viewer-side">
        <div class="g-free-actions">
          <button type="button" data-act="free-back" onClick={onClose}>← {T.album_back}</button>
          <button type="button" class={decorating ? 'on' : ''} data-act="free-decorate" aria-expanded={decorating} onClick={() => setDecorating(!decorating)}>✎ {T.decorate}</button>
          <button type="button" data-act="free-download" disabled={!photo.url} onClick={() => a.freePhotoDownload(photo.id)}>⬇ {T.download_short}</button>
          <button type="button" data-act="free-share" disabled={!photo.url} onClick={() => a.freePhotoShare(photo.id)}>↗ {T.share}</button>
          <button type="button" class={armed ? 'danger' : ''} data-act="free-delete" onClick={() => { if (!armed) { setArmed(true); return; } onClose(); a.freePhotoDelete(photo.id); }}>
            {armed ? T.album_delete_confirm : `🗑 ${T.album_delete}`}
          </button>
        </div>
        {message && <p class="g-free-message" role="status" data-testid="free-message">{message}</p>}
        {decorating && (
          <div class="g-free-decor" data-testid="free-decor">
            <DraftText key={photo.id} value={photo.caption} max={CFG.caption_max} label={T.caption_label} act="free-caption-input" autoFocus={startDecorating} onChange={(caption) => set({ caption })} />
            <NoteStyleChips value={photo.noteStyle} onPick={(note_style) => set({ note_style })} />
            <div class="g-decor-row">
              <span>{T.decor_frame}</span>
              {FREE_FRAME_STYLES.map((f) => (
                <button type="button" key={f.id} class={`g-decor-chip ${photo.frame === f.id ? 'on' : ''}`} data-act={`free-frame-${f.id}`} aria-pressed={photo.frame === f.id} onClick={() => set({ frame_style: f.id })}>{f.label}</button>
              ))}
            </div>
            <div class="g-decor-row">
              <span>{T.decor_washi}</span>
              {washiChoices.map((w) => {
                const open = isUnlocked(w.unlock, pagesRestored, iapPacks);
                const on = (tryOn?.id ?? photo.washi) === w.id;
                return (
                  <button type="button" key={w.id} class={`g-decor-chip ${on ? 'on' : ''} ${open ? '' : 'locked'}`} data-act={`free-washi-${w.id}`} aria-pressed={on} onClick={() => { if (!open) { setTryOn({ id: w.id, rule: w.unlock }); return; } setTryOn(null); set({ washi_style: w.id }); }}>
                    {w.swatch && <i class="g-style-swatch" style={{ background: w.swatch }} />}
                    {w.label}{open ? '' : ' 🔒'}
                  </button>
                );
              })}
            </div>
            {tryOn && <p class="g-hint" role="status">{tryOn.rule.type === 'milestone' ? T.washi_locked_milestone.replace('{n}', String(tryOn.rule.pagesRequired)) : T.washi_locked_shop}</p>}
            <TiltControl tilt={photo.tilt} onChange={(tilt) => set({ tilt })} />
          </div>
        )}
      </div>
    </div>
  );
}
