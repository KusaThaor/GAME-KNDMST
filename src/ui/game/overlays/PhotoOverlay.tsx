import { PHOTO_FACES, PHOTO_POSES } from '../../../config/photoMode';
import type { PhotoChallengeView, UiActions, UiState } from '../store';
import { Pop } from './NoticeModal';
import { Kbd } from '../Kbd';
import { touchPress } from '../touchPress';

type Photo = NonNullable<UiState['photo']>;

export function PhotoOverlay({ photo, touch, a }: { photo: Photo; touch: boolean; a: UiActions }) {
  if (photo.challenge) return <ChallengeOverlay photo={photo} c={photo.challenge} touch={touch} a={a} />;
  if (photo.phase === 'ready' && photo.aimFrame) {
    const { width, height } = photo.aimFrame;
    return (
      <div class="g-boat-camera" data-testid="photo-ready">
        <div class="g-cam-frame" data-testid="boat-camera-frame" style={{ width: `${width}px`, height: `${height}px` }}>
          <i class="g-cam-grid" />
          <i class="g-cam-corners" />
          <i class="g-cam-reticle" />
        </div>
        <p>{touch ? 'Kéo màn hình để canh góc' : 'Giữ và kéo chuột để canh góc'} · {photo.prompt}</p>
        <div class="g-cam-shoot">
          <button type="button" class="g-cam-shutter" data-act="photo-start" aria-label="Chụp" {...touchPress(a.photoStart)}><i>Chụp</i></button>
        </div>
      </div>
    );
  }
  if (photo.phase === 'ready') {
    const readyPrompt = photo.prompt ?? (photo.mode === 'timer'
      ? (photo.hidePose
        ? `Bấm hẹn giờ rồi thong thả đi vào vòng sáng (${photo.seconds} giây).`
        : `Bấm hẹn giờ, chạy vào vòng sáng rồi bấm ${touch ? 'nút Tạo dáng' : 'Space'} để tạo dáng (${photo.seconds} giây).`)
      : photo.shot
        ? `Máy quay ngược, không thấy khung — cứ đoán rồi bấm. Chụp đủ ${photo.shot.total} lần rồi chọn một tấm để giữ.`
        : 'Bấm để chụp.');
    return (
      <Pop class="g-card g-photo-ready" testid="photo-ready">
        <h2>{photo.shot ? `Tự sướng — lần ${photo.shot.index}/${photo.shot.total}` : 'Máy ảnh đã đặt'}</h2>
        <p>{readyPrompt}</p>
        <button class="primary" data-act="photo-start" data-shot={photo.shot?.index} onClick={a.photoStart}>
          {photo.mode === 'timer' ? 'Hẹn giờ' : 'Chụp'}
        </button>
      </Pop>
    );
  }
  if (photo.phase === 'pick' && photo.picks) {
    const chosen = photo.picks[photo.picked ?? 0];
    return (
      <Pop class="g-card g-photo g-photo-pick" testid="photo-pick">
        <h2>Chọn một tấm để giữ</h2>
        {chosen && <img src={chosen.url} alt={`Tấm ${(photo.picked ?? 0) + 1}`} data-testid="photo-picked" data-index={photo.picked ?? 0} style={{ maxHeight: 'min(32vh, 260px)' }} />}
        <div class="g-row g-picks" style={{ justifyContent: 'center' }}>
          {photo.picks.map((p, i) => (
            <button type="button" class={i === photo.picked ? 'on' : ''} data-act={`photo-pick-${i}`} aria-pressed={i === photo.picked} onClick={() => a.photoPick(i)}>
              <img src={p.url} alt="" style={{ width: '92px', height: '68px', objectFit: 'cover', borderWidth: '3px', marginBottom: '4px', pointerEvents: 'none' }} />
              <span>{!touch && <Kbd>{i + 1}</Kbd>} Tấm {i + 1}</span>
            </button>
          ))}
        </div>
        {chosen && (photo.display === 'marks'
          ? <div class="g-marks">{chosen.marks.map((m) => <span class={m.ok ? 'ok' : ''} data-mark={String(m.ok)}>{m.ok ? '●' : '○'} {m.label}</span>)}</div>
          : <div class="g-marks"><span class="ok">Điểm ảnh: {chosen.score}</span></div>)}
        <div class="g-row">
          <button data-act="photo-retry" onClick={a.photoRetry}>Chụp lại cả {photo.picks.length} tấm</button>
          <button class="primary" data-act="photo-keep" disabled={photo.keepDisabled} onClick={a.photoKeep}>Giữ ảnh này</button>
        </div>
      </Pop>
    );
  }
  if (photo.phase === 'countdown') {
    return (
      <div class="g-countdown" data-testid="photo-countdown">
        <b>{Math.max(0, Math.ceil(photo.seconds))}</b>
        {!photo.hidePose && (photo.posed ? <span>Giữ nguyên nha!</span> : <button class="primary" data-act="photo-pose" {...touchPress(a.photoPose)}>Tạo dáng{!touch && <> <Kbd>Space</Kbd></>}</button>)}
        {photo.countdownLine && (
          <div class="g-countdown-line" data-testid="photo-countdown-line" style={{
            marginTop: '10px', padding: '6px 14px', borderRadius: '12px',
            background: 'rgba(255, 250, 238, 0.94)', color: '#3a2c26',
            border: '2px solid #3a2c26', textShadow: 'none', fontSize: '16px',
            maxWidth: 'min(480px, 85vw)', pointerEvents: 'none',
          }}>
            {photo.countdownLine.who && <strong style={{ color: photo.countdownLine.color }}>{photo.countdownLine.who}: </strong>}
            <span>{photo.countdownLine.text}</span>
          </div>
        )}
      </div>
    );
  }
  if (photo.phase === 'preview') {
    return (
      <Pop class="g-card g-photo" testid="photo-preview">
        {photo.url && <img src={photo.url} alt="Ảnh vừa chụp" />}
        {photo.display === 'marks'
          ? <div class="g-marks">{photo.marks.map((m) => <span class={m.ok ? 'ok' : ''} data-mark={String(m.ok)}>{m.ok ? '●' : '○'} {m.label}</span>)}</div>
          : <div class="g-marks"><span class="ok">Điểm ảnh: {photo.score}</span></div>}
        <div class="g-row">
          <button data-act="photo-retry" onClick={a.photoRetry}>Chụp lại</button>
          <button class="primary" data-act="photo-keep" disabled={photo.keepDisabled} onClick={a.photoKeep}>Giữ ảnh này</button>
        </div>
      </Pop>
    );
  }
  return null;
}

/**
 * GDD Trang 1 v0.4 §10.2 — thử thách ảnh hẹn giờ (ảnh bộ ba). Chữ giao diện PROPOSED.
 * Lúc đếm: lớp khung ngắm KHÔNG nhận chạm (kéo trên cảnh để chỉnh hướng máy), chỉ hàng nút dáng/biểu cảm nhận chạm.
 */
function ChallengeOverlay({ photo, c, touch, a }: { photo: Photo; c: PhotoChallengeView; touch: boolean; a: UiActions }) {
  if (photo.phase === 'ready') {
    return (
      <Pop class="g-card g-photo-ready g-photo-challenge" testid="photo-ready">
        <h2>Ảnh bộ ba — tấm {c.shot}/{c.max}</h2>
        {photo.prompt && <p>{photo.prompt}</p>}
        {c.ask && <p data-testid="photo-ask"><b>Tấm này cần:</b> {c.ask}</p>}
        {c.shot === 1 && c.attempt === 1 && <><p>Bấm <b>Chụp</b>, máy đếm {photo.seconds} giây rồi tự chụp. Trong lúc đếm, làm đủ 3 việc:</p>
        <ol class="g-photo-howto" data-testid="photo-howto" style={{ margin: '0 0 4px', paddingLeft: '1.3em', textAlign: 'left' }}>
          <li>{touch ? 'Kéo ngón trên màn' : 'Kéo chuột (hoặc phím đi)'} để đưa dấu <b>+</b> giữa màn vào <b>vòng nét đứt</b> — vòng chuyển <b>xanh</b> là đúng chỗ.</li>
          <li>Giữ <b>cả ba bạn</b> trong khung, không ai bị che mặt.</li>
          <li>Chạm nút dáng/biểu cảm có dấu <b>★</b> ở cuối màn.</li>
        </ol>
        <p class="g-photo-tries">Chụp đủ {c.max} tấm để lưu tấm cuối vào Album.</p></>}
        {c.fails > 0 && <p class="g-photo-fails" data-testid="photo-fails">Đã thua {c.fails} lượt{c.skip ? ' · đã mở Bỏ qua' : ''}</p>}
        <button class="primary" data-act="photo-start" data-shot={c.shot} onClick={a.photoStart}>Chụp</button>
      </Pop>
    );
  }
  if (photo.phase === 'countdown') {
    const aim = c.aim;
    return (
      <>
        <div class="g-photo-aim" data-testid="photo-aim" aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
          {/* khung ảnh 4:3 (phần cảnh sẽ vào ảnh) */}
          <div style={{ position: 'absolute', top: 0, bottom: 0, left: '50%', height: '100%', aspectRatio: '4 / 3', transform: 'translateX(-50%)', boxShadow: '0 0 0 2px rgba(255,253,246,.55) inset' }} />
          {aim && aim.front && (
            <div data-testid="photo-aim-zone" data-ok={String(aim.ok)} style={{
              position: 'absolute', left: `${aim.x}%`, top: `${aim.y}%`, height: '35%', aspectRatio: '4 / 3', transform: 'translate(-50%, -50%)',
              borderRadius: '50%', border: `3px dashed ${aim.ok ? '#7be38a' : '#ffe27a'}`, background: aim.ok ? 'rgba(123,227,138,.12)' : 'rgba(255,226,122,.10)',
            }} />
          )}
          <div style={{ position: 'absolute', left: '50%', top: '50%', width: '28px', height: '28px', transform: 'translate(-50%, -50%)' }}>
            <div style={{ position: 'absolute', left: '13px', top: 0, width: '2px', height: '28px', background: aim?.ok ? '#7be38a' : '#fffdf6' }} />
            <div style={{ position: 'absolute', top: '13px', left: 0, height: '2px', width: '28px', background: aim?.ok ? '#7be38a' : '#fffdf6' }} />
          </div>
        </div>
        <div class="g-countdown g-photo-challenge" data-testid="photo-countdown">
          <b>{Math.max(0, Math.ceil(photo.seconds))}</b>
          <span data-testid="photo-aim-state" data-ok={String(!!aim?.ok)}>{aim ? (aim.ok ? '✓ Đúng vùng canh' : '✗ Chưa vào vùng canh') : ''}</span>
          {c.ask && <span data-testid="photo-ask">Cần: {c.ask}{(c.askPose || c.askFace) && ((!c.askPose || c.pose === c.askPose) && (!c.askFace || c.face === c.askFace) ? ' ✓' : ' — chạm nút có ★')}</span>}
        </div>
        <div class="g-photo-asks" data-testid="photo-asks" style={{
          position: 'absolute', left: '50%', bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))', transform: 'translateX(-50%)',
          display: 'flex', flexDirection: 'column', gap: '6px', pointerEvents: 'none', maxWidth: 'min(760px, calc(100% - 24px))',
        }}>
          <div class="g-row" role="group" aria-label="Dáng" style={{ justifyContent: 'center', flexWrap: 'wrap', gap: '6px' }}>
            {PHOTO_POSES.map((p) => (
              <button type="button" class={p.id === c.pose ? 'on' : ''} data-act={`photo-ask-pose-${p.id}`} data-asked={String(p.id === c.askPose)}
                aria-pressed={p.id === c.pose} aria-label={`Dáng ${p.label}`} title={p.label} style={{ minWidth: '44px', minHeight: '44px', padding: '4px 8px' }}
                {...touchPress(() => a.photoAsk('pose', p.id))}>
                {p.icon}<span class="lbl"> {p.label}</span>{p.id === c.askPose && ' ★'}
              </button>
            ))}
          </div>
          <div class="g-row" role="group" aria-label="Biểu cảm" style={{ justifyContent: 'center', flexWrap: 'wrap', gap: '6px' }}>
            {PHOTO_FACES.map((f) => (
              <button type="button" class={f.id === c.face ? 'on' : ''} data-act={`photo-ask-face-${f.id}`} data-asked={String(f.id === c.askFace)}
                aria-pressed={f.id === c.face} aria-label={`Biểu cảm ${f.label}`} title={f.label} style={{ minWidth: '44px', minHeight: '44px', padding: '4px 8px' }}
                {...touchPress(() => a.photoAsk('face', f.id))}>
                {f.icon}<span class="lbl"> {f.label}</span>{f.id === c.askFace && ' ★'}
              </button>
            ))}
          </div>
        </div>
      </>
    );
  }
  if (photo.phase === 'pick' && photo.picks) {
    const i0 = photo.picked ?? 0;
    const chosen = photo.picks[i0];
    const status = c.scripted && c.more ? 'Chụp tiếp để hoàn thành bộ ba.' : c.anyPassed
      ? `Chọn một tấm đạt để giữ (+${c.reward} Xu Kỷ Niệm).`
      : c.exhausted
        ? `Hết ${c.max} tấm mà chưa có tấm đạt — thua ${c.fails} lượt.${c.skip ? ' Đã mở Bỏ qua: vẫn chọn được một tấm để giữ (0 Xu).' : ''}`
        : `Chưa có tấm đạt — còn ${c.max - c.shot} lần bấm.${c.skip ? ' Hoặc Bỏ qua và giữ một tấm (0 Xu).' : ''}`;
    const keepable = (!c.scripted || (c.shot === c.max && i0 === photo.picks.length - 1)) && (!!chosen?.ok || c.skip);
    return (
      <Pop class="g-card g-photo g-photo-pick g-photo-challenge" testid="photo-pick">
        <h2>Xem lại — {c.shot}/{c.max} tấm<br /><small data-testid="photo-review-status" style={{ fontSize: '14px', fontWeight: 600 }}>{status}</small></h2>
        {chosen && <img src={chosen.url} alt={`Tấm ${i0 + 1}`} data-testid="photo-picked" data-index={i0} data-ok={String(!!chosen.ok)} style={{ maxHeight: 'min(32vh, 260px)' }} />}
        <div class="g-row g-picks" style={{ justifyContent: 'center' }}>
          {photo.picks.map((p, i) => (
            <button type="button" class={i === photo.picked ? 'on' : ''} data-act={`photo-pick-${i}`} data-ok={String(!!p.ok)} aria-pressed={i === photo.picked}
              aria-label={`Tấm ${i + 1}: ${p.ok ? 'đạt' : 'chưa đạt'}`} onClick={() => a.photoPick(i)}>
              <img src={p.url} alt="" style={{ width: '92px', height: '68px', objectFit: 'cover', borderWidth: '3px', marginBottom: '4px', pointerEvents: 'none' }} />
              <span>{!touch && <Kbd>{i + 1}</Kbd>} {p.ok ? '✓' : '✗'} Tấm {i + 1}</span>
            </button>
          ))}
        </div>
        {chosen && <div class="g-marks" data-testid="photo-checks">{chosen.marks.map((m) => <span class={m.ok ? 'ok' : ''} data-mark={String(m.ok)}>{m.ok ? '●' : '○'} {m.label}</span>)}</div>}
        <div class="g-row">
          {(c.more || !c.anyPassed) && (
            <button data-act="photo-retry" onClick={a.photoRetry}>{c.more ? `Chụp tiếp (tấm ${c.shot + 1}/${c.max})` : 'Thử lại lượt mới'}</button>
          )}
          <button class="primary" data-act="photo-keep" disabled={!keepable} aria-disabled={!keepable} onClick={a.photoKeep}>
            {chosen?.ok ? 'Giữ ảnh này' : c.skip ? 'Bỏ qua — giữ ảnh này' : 'Giữ ảnh này'}
          </button>
        </div>
      </Pop>
    );
  }
  return null;
}
