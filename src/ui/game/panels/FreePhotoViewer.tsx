/**
 * Xem lớn một ảnh trong sổ: tải xuống / chia sẻ (chọn ảnh gốc, ảnh có khung hoặc cả trang sổ), xóa (2 bước)
 * và trang trí — quote, khung, băng dính, góc nghiêng.
 */
import { useState } from 'preact/hooks';
import { FREE_ALBUM_CONFIG as CFG, FREE_FRAME_STYLES, PHOTO_TEXT as T } from '../../../config/photoMode';
import { freePageId } from '../../../systems/freeAlbumLayout';
import type { AlbumStyle, FreePhotoView, FreePhotosView, UiActions } from '../store';
import { isUnlocked, WASHI_STYLES, type UnlockRule } from './albumCatalog';
import { renderCard, renderPage, useDecoratedExport, type FreeExportKind } from './freeExport';
import { photoDateLabel } from './freePhotoDate';
import { DraftText, NoteStyleChips, SnapTape, TiltControl } from './FreePhotoAlbumUI';

type DecorTool = 'text' | 'frame' | 'washi' | 'tilt';
const TOOLS: { id: DecorTool; icon: string; label: string }[] = [
  { id: 'text', icon: '✎', label: T.decor_tool_text },
  { id: 'frame', icon: '🖼', label: T.decor_frame },
  { id: 'washi', icon: '🎀', label: T.decor_washi },
  { id: 'tilt', icon: '↻', label: T.decor_tilt },
];

const EXPORTS: { id: FreeExportKind; label: string; suffix: string }[] = [
  { id: 'original', label: T.export_original, suffix: '' },
  { id: 'card', label: T.export_card, suffix: '-co-khung' },
  { id: 'page', label: T.export_page, suffix: '-trang-so' },
];

export function FreePhotoViewer({ photo, view, albumStyle, a, message, startDecorating, pagesRestored, iapPacks, onClose }: {
  photo: FreePhotoView; view: FreePhotosView;
  /** Giấy/băng dính ĐÃ LƯU của quyển sổ (không lấy bản đang xem thử). */
  albumStyle: AlbumStyle;
  a: UiActions; message?: string | null; startDecorating: boolean;
  pagesRestored: number; iapPacks: readonly string[]; onClose: () => void;
}) {
  const [kind, setKind] = useState<FreeExportKind>('original');
  const [decorating, setDecorating] = useState(startDecorating);
  const [armed, setArmed] = useState(false);
  /** Công cụ đang mở trong thanh icon: chỉ bảng của nó hiện ra. */
  const [tool, setTool] = useState<DecorTool>('text');
  /** Băng dính đang khóa: chỉ xem thử, không lưu. */
  const [tryOn, setTryOn] = useState<{ id: string; rule: UnlockRule } | null>(null);
  const date = photoDateLabel(photo.taken_at);
  const set = (patch: Parameters<UiActions['freePhotoDecorate']>[1]) => a.freePhotoDecorate(photo.id, patch);
  const page = Math.floor(photo.slot / CFG.photos_per_page);
  const pageId = freePageId(page);
  const exportKey = JSON.stringify([photo.id, photo.url, photo.caption, photo.noteStyle, photo.frame, photo.washi, photo.tilt, albumStyle,
    kind === 'page' ? [view.stickers[pageId], view.notes[pageId], view.items.filter((p) => Math.floor(p.slot / CFG.photos_per_page) === page)] : null]);
  const made = useDecoratedExport(kind, exportKey, () => (kind === 'page' ? renderPage(page, view, albumStyle) : renderCard(photo, albumStyle)));
  const canSend = !!photo.url && (kind === 'original' || made.status === 'ready');
  const decorated = () => (kind === 'original' ? undefined : { blob: made.blob!, suffix: EXPORTS.find((x) => x.id === kind)!.suffix });
  /** Đang trang trí thì xem tấm ảnh sống; còn lại, nếu chọn bản trang trí thì xem đúng bản sẽ gửi. */
  const preview = !decorating && made.status === 'ready' ? made.url : null;
  const washiChoices = [
    { id: 'auto', label: T.washi_auto, swatch: '', unlock: { type: 'free' } as UnlockRule },
    { id: 'none', label: T.washi_none, swatch: '', unlock: { type: 'free' } as UnlockRule },
    ...WASHI_STYLES,
  ];
  return (
    <div class={`g-free-viewer ${decorating ? 'is-decorating' : ''}`} data-testid="free-big" onPointerDown={(e) => e.stopPropagation()}>
      <div class="g-free-viewer-photo">
        {preview ? <img class="g-free-export-preview" src={preview} alt={T.export_preview} data-testid="export-preview" /> : (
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
        )}
      </div>
      <div class="g-free-viewer-side">
        <div class="g-free-actions">
          <button type="button" data-act="free-back" onClick={onClose}>← {T.album_back}</button>
          <button type="button" class={decorating ? 'on' : ''} data-act="free-decorate" aria-expanded={decorating} onClick={() => setDecorating(!decorating)}>✎ {T.decorate}</button>
          <button type="button" data-act="free-download" disabled={!canSend} onClick={() => a.freePhotoDownload(photo.id, decorated())}>⬇ {T.download_short}</button>
          <button type="button" data-act="free-share" disabled={!canSend} onClick={() => a.freePhotoShare(photo.id, decorated())}>↗ {T.share}</button>
          <button type="button" class={armed ? 'danger' : ''} data-act="free-delete" onClick={() => { if (!armed) { setArmed(true); return; } onClose(); a.freePhotoDelete(photo.id); }}>
            {armed ? T.album_delete_confirm : `🗑 ${T.album_delete}`}
          </button>
        </div>
        <div class="g-free-export" role="radiogroup" aria-label={T.export_label} data-testid="free-export" data-status={made.status}>
          <span>{T.export_label}</span>
          {EXPORTS.map((x) => (
            <button type="button" key={x.id} role="radio" aria-checked={kind === x.id} class={`g-decor-chip ${kind === x.id ? 'on' : ''}`} data-act={`free-export-${x.id}`} onClick={() => setKind(x.id)}>{x.label}</button>
          ))}
        </div>
        {(made.status === 'busy' || made.status === 'error') && <p class="g-hint" role="status">{made.status === 'busy' ? T.export_preparing : T.export_error}</p>}
        {message && <p class="g-free-message" role="status" data-testid="free-message">{message}</p>}
        {decorating && (
          <div class="g-free-decor" data-testid="free-decor" data-tool={tool}>
            <div class="g-free-tools" role="toolbar" aria-label={T.decor_tools}>
              {TOOLS.map((t) => (
                <button type="button" key={t.id} class={tool === t.id ? 'on' : ''} data-act={`free-tool-${t.id}`} aria-pressed={tool === t.id} aria-label={t.label} title={t.label} onClick={() => setTool(t.id)}>
                  <i aria-hidden="true">{t.icon}</i><span>{t.label}</span>
                </button>
              ))}
            </div>
            {tool === 'text' && (
              <>
                <DraftText key={photo.id} value={photo.caption} max={CFG.caption_max} label={T.caption_label} act="free-caption-input" autoFocus={startDecorating} onChange={(caption) => set({ caption })} />
                <NoteStyleChips value={photo.noteStyle} onPick={(note_style) => set({ note_style })} />
              </>
            )}
            {tool === 'frame' && (
              <div class="g-decor-row">
                <span>{T.decor_frame}</span>
                {FREE_FRAME_STYLES.map((f) => (
                  <button type="button" key={f.id} class={`g-decor-chip ${photo.frame === f.id ? 'on' : ''}`} data-act={`free-frame-${f.id}`} aria-pressed={photo.frame === f.id} onClick={() => set({ frame_style: f.id })}>{f.label}</button>
                ))}
              </div>
            )}
            {tool === 'washi' && (
              <>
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
              </>
            )}
            {tool === 'tilt' && <TiltControl tilt={photo.tilt} onChange={(tilt) => set({ tilt })} />}
          </div>
        )}
      </div>
    </div>
  );
}
