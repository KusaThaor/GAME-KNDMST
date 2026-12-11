/**
 * "Phòng rửa ảnh": tấm ảnh vừa chụp làm trung tâm, một nút chính (Lưu vào Album) và một hàng nút phụ.
 * Màn ngang xếp hai cột, màn dọc xếp dọc (styles.css). Bộ nhớ đầy thì xóa bớt ngay tại đây.
 */
import { PHOTO_TEXT as T } from '../../../config/photoMode';
import { FreePhotoPicker } from '../panels/FreePhotoPicker';
import type { UiActions, UiState } from '../store';

export function PhotoReviewModal({ s, a }: { s: UiState; a: UiActions }) {
  const cam = s.camera;
  const review = cam?.review;
  if (!cam || !review) return null;
  /** Cảm ứng: 🖼️ như nút Album ngoài HUD; máy tính giữ 📔. */
  const book = s.device === 'touch' ? '🖼️' : '📔';
  const secondary = (act: string, icon: string, label: string, run: () => void) => (
    <button type="button" data-act={act} onClick={run}>
      <i aria-hidden="true">{icon}</i>
      <span>{label}</span>
    </button>
  );
  return (
    <div class={`g-review ${review.full ? 'is-full' : ''}`} data-testid="photo-review">
      <div class="g-review-card">
        <figure class="g-review-photo">
          <div class="g-review-print">
            <img src={review.url} alt={T.review_title} />
            <span class="g-review-badge" data-testid="review-slots">{book} {cam.used}/{cam.capacity} ô</span>
          </div>
        </figure>
        <div class="g-review-panel">
          <h2>{review.full ? T.full_title : T.review_title}</h2>
          {review.message && <p class="g-review-message" role="status" data-testid="review-message">{review.message}</p>}
          {review.full && (
            <div class="g-review-full" data-testid="review-full">
              <p>{T.full_hint}</p>
              {s.freePhotos && <FreePhotoPicker view={s.freePhotos} a={a} />}
            </div>
          )}
          <button type="button" class="primary g-review-save" data-act="cam-save" disabled={review.canKeep === false || review.saved || review.saving || review.full} onClick={a.cameraSave}>
            {review.saved ? `✓ ${T.saved}` : `${book} ${T.save}`}
          </button>
          <div class={`g-review-secondary ${cam.placed ? 'is-five' : ''}`}>
            {secondary('cam-download', '⬇', T.download_short, a.cameraDownload)}
            {secondary('cam-share', '↗', T.share, a.cameraShare)}
            {secondary('cam-retake', '📷', cam.retryLabel ?? (cam.placed ? T.retake_tripod : T.retake), a.cameraRetake)}
            {!cam.story && secondary('cam-exit', '✕', T.exit, a.cameraClose)}
            {cam.placed && !cam.story && secondary('cam-replace', '📐', T.replace_long, a.cameraReplace)}
          </div>
        </div>
      </div>
    </div>
  );
}
