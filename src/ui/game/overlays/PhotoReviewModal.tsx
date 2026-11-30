/** Màn xem lại ảnh vừa chụp: lưu vào Album, tải xuống, chia sẻ; bộ nhớ đầy thì xóa bớt ngay tại đây. */
import { PHOTO_TEXT as T } from '../../../config/photoMode';
import { FreePhotoAlbumUI } from '../panels/FreePhotoAlbumUI';
import type { UiActions, UiState } from '../store';

export function PhotoReviewModal({ s, a }: { s: UiState; a: UiActions }) {
  const cam = s.camera;
  const review = cam?.review;
  if (!cam || !review) return null;
  return (
    <div class="g-review" data-testid="photo-review">
      <div class="g-review-card">
        <h2>{review.full ? T.full_title : T.review_title}</h2>
        <img class={review.full ? 'is-small' : ''} src={review.url} alt={T.review_title} />
        {review.message && <p class="g-review-message" role="status" data-testid="review-message">{review.message}</p>}
        {review.full && (
          <div class="g-review-full" data-testid="review-full">
            <p>{T.full_hint}</p>
            {s.freePhotos && <FreePhotoAlbumUI view={s.freePhotos} a={a} pickOnly />}
          </div>
        )}
        <div class="g-review-actions">
          <button type="button" class="primary" data-act="cam-save" disabled={review.saved || review.saving || review.full} onClick={a.cameraSave}>
            {review.saved ? `✓ ${T.saved}` : `📔 ${T.save}`}
          </button>
          <button type="button" data-act="cam-download" onClick={a.cameraDownload}>⬇ {T.download}</button>
          <button type="button" data-act="cam-share" onClick={a.cameraShare}>↗ {T.share}</button>
        </div>
        <div class="g-review-actions">
          <button type="button" data-act="cam-retake" onClick={a.cameraRetake}>📷 {T.retake}</button>
          <button type="button" data-act="cam-exit" onClick={a.cameraClose}>✕ {T.exit}</button>
        </div>
        <p class="g-review-used">Album: {cam.used}/{cam.capacity} ô</p>
      </div>
    </div>
  );
}
