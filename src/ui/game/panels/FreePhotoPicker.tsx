/** Lưới chọn ảnh để xóa khi bộ nhớ đầy (màn xem lại). Xóa phải bấm hai lần. */
import { useState } from 'preact/hooks';
import { PHOTO_TEXT as T } from '../../../config/photoMode';
import type { FreePhotosView, UiActions } from '../store';
import { photoDateLabel } from './freePhotoDate';

export function FreePhotoPicker({ view, a }: { view: FreePhotosView; a: UiActions }) {
  const [armed, setArmed] = useState<string | null>(null);
  return (
    <ul class="g-free-pick">
      {view.items.map((p) => (
        <li key={p.id} data-testid="free-photo" data-missing={String(p.missing)}>
          {p.url ? <img src={p.url} alt={`Ảnh chụp ${photoDateLabel(p.taken_at)}`} /> : <span class="g-free-pick-blank">{p.missing ? T.album_missing : '…'}</span>}
          <small>{photoDateLabel(p.taken_at)}</small>
          <button type="button" class={armed === p.id ? 'danger' : ''} data-act="free-delete" onClick={() => { if (armed !== p.id) { setArmed(p.id); return; } setArmed(null); a.freePhotoDelete(p.id); }}>
            {armed === p.id ? T.album_delete_confirm : T.album_delete}
          </button>
        </li>
      ))}
    </ul>
  );
}
