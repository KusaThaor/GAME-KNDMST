/**
 * ViewfinderHUD: khung ngắm máy compact + toàn bộ nút điều khiển (không cần nhớ phím nào).
 * Chỉ đọc `UiState.camera` và gọi `UiActions`. Pin / ISO / EV là số trang trí.
 */
import { useState } from 'preact/hooks';
import { PHOTO_FILTERS, PHOTO_POSES, PHOTO_RATIOS, PHOTO_TEXT as T, PHOTO_TIMERS } from '../../../config/photoMode';
import { SELFIE_FRAME } from '../../../config/photo';
import { cssFilter, tintOf } from '../../../systems/photoFraming';
import type { CameraView, UiActions, UiState } from '../store';
import { TouchStick } from '../TouchControls';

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
  const tripod = cam.mode === 'tripod';
  const shown: Tray | null = !tripod && (tray === 'pose' || tray === 'timer') ? null : tray;
  const counting = cam.countdown !== null;

  const tabs: { id: Tray; label: string; value: string }[] = [
    { id: 'ratio', label: T.panel_ratio, value: PHOTO_RATIOS.find((r) => r.id === cam.ratio)!.label },
    { id: 'filter', label: T.panel_filter, value: PHOTO_FILTERS.find((f) => f.id === cam.filter)!.label },
    ...(tripod ? [
      { id: 'pose' as const, label: T.panel_pose, value: PHOTO_POSES.find((p) => p.id === cam.pose)!.label },
      { id: 'timer' as const, label: T.panel_timer, value: `${cam.timer} giây` },
    ] : []),
  ];
  const chip = (act: string, on: boolean, label: string, pick: () => void, swatch?: string) => (
    <button type="button" key={act} class={`g-cam-chip ${on ? 'on' : ''}`} data-act={act} aria-pressed={on} onClick={pick}>
      {swatch !== undefined && <i class="g-cam-swatch" style={{ filter: swatch }} />}
      {label}
    </button>
  );

  return (
    <div class="g-cam" data-testid="viewfinder" data-mode={cam.mode} data-view={cam.view}>
      {cam.view === 'lens' && <Frame cam={cam} />}

      {!cam.review && (
        <>
          <div class="g-cam-top">
            <button type="button" class="g-cam-close" data-act="cam-close" aria-label={T.close} onClick={a.cameraClose}>✕</button>
            <div class="g-cam-status" aria-hidden="true">
              <span class="g-cam-battery"><i /></span>
              <span>ISO 200</span>
              <span>EV ±0.0</span>
              <span>{PHOTO_RATIOS.find((r) => r.id === cam.ratio)!.label}</span>
              <span data-testid="cam-zoom">{cam.zoom.toFixed(1)}×</span>
            </div>
            <button type="button" class="g-cam-album" data-act="cam-album" onClick={a.openPhotoAlbum}>
              📔 <b data-testid="cam-slots">{cam.used}/{cam.capacity}</b>
            </button>
          </div>

          <div class="g-cam-modes">
            <div class="g-cam-seg">
              <button type="button" class={tripod ? '' : 'on'} data-act="cam-mode-pov" aria-pressed={!tripod} onClick={() => a.cameraMode('pov')}>✋ {T.mode_pov}</button>
              <button type="button" class={tripod ? 'on' : ''} data-act="cam-mode-tripod" aria-pressed={tripod} disabled={!cam.tripodAvailable} title={cam.tripodAvailable ? undefined : T.tripod_unavailable} onClick={() => a.cameraMode('tripod')}>📐 {T.mode_tripod}</button>
            </div>
            {tripod && (
              <div class="g-cam-seg">
                <button type="button" data-act="cam-view" onClick={() => a.cameraView(cam.view === 'lens' ? 'follow' : 'lens')}>👁 {cam.view === 'lens' ? T.view_follow : T.view_lens}</button>
                <button type="button" data-act="cam-rotate" onClick={a.cameraRotate}>↻ {T.rotate}</button>
              </div>
            )}
            <p class="g-cam-hint" role="status" data-testid="cam-hint">
              {cam.message ?? (!cam.tripodAvailable ? T.tripod_unavailable : tripod ? T.hint_tripod : T.hint_pov)}
            </p>
          </div>

          <TouchStick a={a} />

          <div class="g-cam-options">
            {shown && (
              <div class="g-cam-tray" data-testid="cam-tray">
                {shown === 'ratio' && PHOTO_RATIOS.map((r) => chip(`cam-ratio-${r.id}`, r.id === cam.ratio, r.label, () => a.cameraOption({ ratio: r.id })))}
                {shown === 'filter' && PHOTO_FILTERS.map((f) => chip(`cam-filter-${f.id}`, f.id === cam.filter, f.label, () => a.cameraOption({ filter: f.id }), cssFilter(f.ops)))}
                {shown === 'pose' && PHOTO_POSES.map((p) => chip(`cam-pose-${p.id}`, p.id === cam.pose, `${p.icon} ${p.label}`, () => a.cameraOption({ pose: p.id })))}
                {shown === 'timer' && PHOTO_TIMERS.map((t) => chip(`cam-timer-${t}`, t === cam.timer, `${t} giây`, () => a.cameraOption({ timer: t })))}
              </div>
            )}
            <div class="g-cam-tabs">
              {tabs.map((t) => (
                <button type="button" key={t.id} class={shown === t.id ? 'on' : ''} data-act={`cam-tray-${t.id}`} aria-expanded={shown === t.id} onClick={() => setTray(shown === t.id ? null : t.id)}>
                  <small>{t.label}</small>
                  <b>{t.value}</b>
                </button>
              ))}
            </div>
          </div>

          <div class="g-cam-shoot">
            <button type="button" class={`g-cam-shutter ${counting ? 'is-counting' : ''}`} data-act="cam-shutter" disabled={cam.busy} aria-label={counting ? T.cancel_timer : T.shutter} onClick={() => { setTray(null); a.cameraShutter(); }}>
              <span>{counting ? '■' : tripod ? `${cam.timer}s` : ''}</span>
            </button>
            <small>{counting ? T.cancel_timer : T.shutter}</small>
          </div>

          <div class="g-cam-zoom">
            <button type="button" data-act="cam-zoom-in" aria-label={T.zoom_in} disabled={!cam.canZoomIn} onClick={() => a.cameraZoom(1)}>＋</button>
            <button type="button" data-act="cam-zoom-out" aria-label={T.zoom_out} disabled={!cam.canZoomOut} onClick={() => a.cameraZoom(-1)}>－</button>
          </div>

          {counting && <div class="g-cam-countdown" data-testid="cam-countdown" aria-live="assertive">{cam.countdown}</div>}
        </>
      )}
      {s.toast && <div class="g-cam-toast">{s.toast}</div>}
    </div>
  );
}
