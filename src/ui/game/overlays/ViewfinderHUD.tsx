/**
 * ViewfinderHUD: khung ngắm kiểu máy compact + các cụm điều khiển.
 *  - Thanh trên: đóng · thanh trạng thái (pin, tỉ lệ, zoom — bấm để về 1.0×) · ô Album.
 *  - Cụm chế độ: Cầm tay / Chân máy; ở chân máy thêm Qua ống kính / Nhìn quanh và Xoay người.
 *  - Điện thoại ngang: không có thanh trên; mọi nút chia vào hai cột hai bên khung (styles.css), nút tròn chỉ hiện ở chân máy.
 *  - Dock thông số: mỗi lúc chỉ mở một dải chọn; bấm ra ngoài hoặc bấm chụp thì tự đóng.
 *  - Nút chụp, zoom; nút tròn đi lại chỉ hiện trên cảm ứng (máy tính đi bằng WASD, ngắm bằng kéo chuột).
 * Chỉ đọc `UiState.camera` và gọi `UiActions`. Pin là hình trang trí. Bố cục theo màn hình nằm ở styles.css.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { PHOTO_FILTERS, PHOTO_POSES, PHOTO_RATIOS, PHOTO_TEXT as T, PHOTO_TIMERS } from '../../../config/photoMode';
import { SELFIE_FRAME } from '../../../config/photo';
import { cssFilter, tintOf } from '../../../systems/photoFraming';
import type { CameraView, UiActions, UiState } from '../store';
import { TouchStick } from '../TouchControls';
import { touchPress } from '../touchPress';

type Tray = 'ratio' | 'filter' | 'pose' | 'timer';

function Frame({ cam }: { cam: CameraView }) {
  const { width, height } = cam.frame;
  const filter = PHOTO_FILTERS.find((f) => f.id === cam.filter)!;
  const tint = tintOf(filter.ops);
  const polaroid = !!PHOTO_RATIOS.find((r) => r.id === cam.ratio)?.polaroid;
  const side = Math.round(width * SELFIE_FRAME.border), bottom = Math.round(width * SELFIE_FRAME.bottom);
  return (
    <div class={`g-cam-frame ${polaroid ? 'is-polaroid' : ''}`} data-testid="cam-frame" style={{ width: `${width}px`, height: `${height}px` }}>
      {tint && <i class="g-cam-tint" style={{ background: tint.color, opacity: tint.opacity }} />}
      {filter.grain > 0 && <i class="g-cam-grain" style={{ opacity: filter.grain * 0.35 }} />}
      {polaroid && (
        <i class="g-cam-paper" style={{ top: `-${side}px`, left: `-${side}px`, right: `-${side}px`, bottom: `-${bottom}px`, borderWidth: `${side}px ${side}px ${bottom}px`, borderColor: SELFIE_FRAME.paper }} />
      )}
      <i class="g-cam-grid" />
      <i class="g-cam-corners" />
      <i class="g-cam-reticle" />
    </div>
  );
}

export function ViewfinderHUD({ s, a }: { s: UiState; a: UiActions }) {
  const cam = s.camera!;
  const [tray, setTray] = useState<Tray | null>(null);
  const options = useRef<HTMLDivElement>(null);
  const touch = s.device === 'touch';
  const tripod = cam.mode === 'tripod';
  const shown: Tray | null = !tripod && (tray === 'pose' || tray === 'timer') ? null : tray;
  const counting = cam.countdown !== null;

  // bấm bất cứ đâu ngoài dock (kéo ngắm, nút khác) thì dải chọn tự đóng
  useEffect(() => {
    if (!tray) return;
    const outside = (e: PointerEvent) => { if (!options.current?.contains(e.target as Node)) setTray(null); };
    window.addEventListener('pointerdown', outside, true);
    return () => window.removeEventListener('pointerdown', outside, true);
  }, [tray]);

  const ratio = PHOTO_RATIOS.find((r) => r.id === cam.ratio)!;
  const filter = PHOTO_FILTERS.find((f) => f.id === cam.filter)!;
  const pose = PHOTO_POSES.find((p) => p.id === cam.pose)!;
  const dock: { id: Tray; label: string; value: string; icon: preact.JSX.Element }[] = [
    { id: 'ratio', label: T.panel_ratio, value: ratio.label, icon: <i class={`g-cam-ico-ratio ${ratio.polaroid ? 'is-polaroid' : ''}`} style={{ aspectRatio: String(ratio.aspect) }} /> },
    { id: 'filter', label: T.panel_filter, value: filter.label, icon: <i class="g-cam-swatch" style={{ filter: cssFilter(filter.ops) }} /> },
    ...(tripod ? [
      { id: 'pose' as const, label: T.panel_pose, value: pose.label, icon: <i class="g-cam-ico">{pose.icon}</i> },
      { id: 'timer' as const, label: T.panel_timer, value: `${cam.timer} giây`, icon: <i class="g-cam-ico">⏱</i> },
    ] : []),
  ];
  const chip = (act: string, on: boolean, label: string, pick: () => void, swatch?: string) => (
    <button type="button" key={act} class={`g-cam-chip ${on ? 'on' : ''}`} data-act={act} aria-pressed={on} onClick={pick}>
      {swatch !== undefined && <i class="g-cam-swatch" style={{ filter: swatch }} />}
      {label}
    </button>
  );
  /** Nửa đang chọn không đổi gì; nửa còn lại mang `cam-view` — bấm là chuyển góc nhìn. */
  const viewButton = (view: 'lens' | 'follow', label: string) => (
    <button type="button" class={cam.view === view ? 'on' : ''} aria-pressed={cam.view === view} data-act={cam.view === view ? 'cam-view-current' : 'cam-view'} onClick={() => a.cameraView(view)}>{label}</button>
  );
  const hint = cam.message ?? (!cam.tripodAvailable ? T.tripod_unavailable
    : tripod ? (touch ? T.hint_tripod : T.hint_tripod_keys) : touch ? T.hint_pov : T.hint_pov_keys);

  return (
    <div class="g-cam" data-testid="viewfinder" data-mode={cam.mode} data-view={cam.view} data-tray={shown ?? undefined}>
      {cam.view === 'lens' && <Frame cam={cam} />}

      {!cam.review && (
        <>
          <div class="g-cam-top">
            <button type="button" class="g-cam-close" data-act="cam-close" aria-label={T.close} onClick={a.cameraClose}>✕</button>
            <button type="button" class="g-cam-status" data-act="cam-zoom-reset" aria-label={T.zoom_reset} title={T.zoom_reset} onClick={a.cameraZoomReset}>
              <span class="g-cam-battery" aria-hidden="true"><i /></span>
              <span>{ratio.label}</span>
              <b data-testid="cam-zoom">{cam.zoom.toFixed(1)}×</b>
            </button>
            <button type="button" class="g-cam-album" data-act="cam-album" aria-label={T.open_album} onClick={a.openPhotoAlbum}>
              {/* cảm ứng: 🖼️ như nút Album ngoài HUD (📔 là Sổ tay); máy tính giữ nguyên */}
              {touch ? '🖼️' : '📔'} <b data-testid="cam-slots">{cam.used}/{cam.capacity}</b>
            </button>
          </div>

          <div class="g-cam-modes">
            <div class="g-cam-seg" role="group">
              <button type="button" class={tripod ? '' : 'on'} data-act="cam-mode-pov" aria-pressed={!tripod} onClick={() => a.cameraMode('pov')}><i class="g-cam-seg-ico">✋</i> {T.mode_pov}</button>
              <button type="button" class={tripod ? 'on' : ''} data-act="cam-mode-tripod" aria-pressed={tripod} disabled={!cam.tripodAvailable} title={cam.tripodAvailable ? undefined : T.tripod_unavailable} onClick={() => a.cameraMode('tripod')}><i class="g-cam-seg-ico">📐</i> {T.mode_tripod}</button>
            </div>
            {tripod && (
              <div class="g-cam-rig">
                <div class="g-cam-seg" role="group">
                  {viewButton('lens', T.view_lens)}
                  {viewButton('follow', T.view_follow)}
                </div>
                <button type="button" class="g-cam-pill" data-act="cam-rotate" onClick={a.cameraRotate}>↻ {T.rotate}</button>
              </div>
            )}
            {/* key đổi → hiệu ứng chạy lại: lời nhắc thường tự mờ sau vài giây, lời báo lỗi thì ở lại */}
            <p key={`${cam.mode}|${cam.message ?? ''}|${touch}`} class={`g-cam-hint ${cam.message || !cam.tripodAvailable ? 'is-message' : ''} ${cam.message ? '' : 'is-note'}`} role="status" data-testid="cam-hint">{hint}</p>
          </div>

          {touch && <TouchStick a={a} />}

          <div class="g-cam-options" ref={options}>
            {shown && (
              <div class="g-cam-tray" data-testid="cam-tray">
                {shown === 'ratio' && PHOTO_RATIOS.map((r) => chip(`cam-ratio-${r.id}`, r.id === cam.ratio, r.label, () => a.cameraOption({ ratio: r.id })))}
                {shown === 'filter' && PHOTO_FILTERS.map((f) => chip(`cam-filter-${f.id}`, f.id === cam.filter, f.label, () => a.cameraOption({ filter: f.id }), cssFilter(f.ops)))}
                {shown === 'pose' && PHOTO_POSES.map((p) => chip(`cam-pose-${p.id}`, p.id === cam.pose, `${p.icon} ${p.label}`, () => a.cameraOption({ pose: p.id })))}
                {shown === 'timer' && PHOTO_TIMERS.map((t) => chip(`cam-timer-${t}`, t === cam.timer, `${t} giây`, () => a.cameraOption({ timer: t })))}
              </div>
            )}
            <div class="g-cam-dock">
              {dock.map((t) => (
                <button type="button" key={t.id} class={shown === t.id ? 'on' : ''} data-act={`cam-tray-${t.id}`} aria-label={`${t.label}: ${t.value}`} title={t.label} aria-expanded={shown === t.id} onClick={() => setTray(shown === t.id ? null : t.id)}>
                  {t.icon}
                  <b>{t.value}</b>
                </button>
              ))}
            </div>
          </div>

          <div class="g-cam-shoot">
            <button type="button" class={`g-cam-shutter ${counting ? 'is-counting' : ''}`} data-act="cam-shutter" disabled={cam.busy} aria-label={counting ? T.cancel_timer : T.shutter} {...touchPress(() => { setTray(null); a.cameraShutter(); })}>
              <i><span>{counting ? '■' : tripod ? `${cam.timer}s` : ''}</span></i>
            </button>
            <small>{counting ? T.cancel_timer : T.shutter}</small>
          </div>

          <div class="g-cam-zoom">
            <button type="button" data-act="cam-zoom-in" aria-label={T.zoom_in} disabled={!cam.canZoomIn} {...touchPress(() => a.cameraZoom(1))}>＋</button>
            <button type="button" data-act="cam-zoom-out" aria-label={T.zoom_out} disabled={!cam.canZoomOut} {...touchPress(() => a.cameraZoom(-1))}>－</button>
          </div>

          {counting && <div class="g-cam-countdown" data-testid="cam-countdown" aria-live="assertive">{cam.countdown}</div>}
        </>
      )}
      {s.toast && <div class="g-cam-toast">{s.toast}</div>}
    </div>
  );
}
