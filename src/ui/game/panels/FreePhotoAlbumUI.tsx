/** FreePhotoAlbumUI: lưới ảnh "Khoảnh khắc tự do" — dùng trong tab của Album và trong màn "bộ nhớ đầy". */
import { useState } from 'preact/hooks';
import { PHOTO_TEXT as T } from '../../../config/photoMode';
import type { FreePhotosView, UiActions } from '../store';

const dateLabel = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
};

export function FreePhotoAlbumUI({ view, a, message, pickOnly = false }: {
  view: FreePhotosView; a: UiActions; message?: string | null;
  /** Chỉ để chọn ảnh xóa (không mở xem lớn). */
  pickOnly?: boolean;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const big = view.items.find((i) => i.id === openId);

  const remove = (id: string) => {
    if (armed !== id) { setArmed(id); return; }
    setArmed(null);
    setOpenId(null);
    a.freePhotoDelete(id);
  };
  const deleteButton = (id: string) => (
    <button type="button" class={armed === id ? 'danger' : ''} data-act="free-delete" onClick={() => remove(id)}>
      {armed === id ? T.album_delete_confirm : T.album_delete}
    </button>
  );

  return (
    <div class="g-free-album" data-testid="free-album">
      <div class="g-free-count" data-testid="free-count">
        {view.used}/{view.capacity} ô
        <i aria-hidden="true"><b style={{ width: `${Math.min(100, (view.used / Math.max(1, view.capacity)) * 100)}%` }} /></i>
      </div>
      {message && <p class="g-free-message" role="status" data-testid="free-message">{message}</p>}
      {big?.url && !pickOnly ? (
        <div class="g-free-big" data-testid="free-big">
          <img src={big.url} alt={`Ảnh chụp ${dateLabel(big.taken_at)}`} />
          <div class="g-free-actions">
            <button type="button" data-act="free-back" onClick={() => { setOpenId(null); setArmed(null); }}>← {T.album_back}</button>
            <button type="button" data-act="free-download" onClick={() => a.freePhotoDownload(big.id)}>⬇ {T.download}</button>
            <button type="button" data-act="free-share" onClick={() => a.freePhotoShare(big.id)}>↗ {T.share}</button>
            {deleteButton(big.id)}
          </div>
        </div>
      ) : view.items.length === 0 ? (
        <p class="g-free-empty">{T.album_empty}</p>
      ) : (
        <ul class="g-free-grid">
          {view.items.map((p) => (
            <li key={p.id} data-testid="free-photo" data-missing={String(p.missing)}>
              {p.url ? (
                <button type="button" class="g-free-thumb" data-act="free-view" disabled={pickOnly} onClick={() => setOpenId(p.id)}>
                  <img src={p.url} alt={`Ảnh chụp ${dateLabel(p.taken_at)}`} />
                </button>
              ) : (
                <div class="g-free-thumb is-blank">{p.missing ? T.album_missing : '…'}</div>
              )}
              <span>{dateLabel(p.taken_at)}</span>
              {(pickOnly || p.missing) && deleteButton(p.id)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
