/**
 * ViewfinderHUD: khung ngắm kiểu máy compact + các cụm điều khiển.
 *  - Thanh trên: đóng · thanh trạng thái (pin, tỉ lệ, zoom — bấm để về 1.0×) · ô Album.
 *  - Cụm chế độ: Cầm tay / Chân máy. Chân máy: canh góc (nút đỏ = "Đặt máy", không đếm), rồi đã đặt
 *    (nút Chân máy thành "Đặt lại", thêm Qua ống kính / Nhìn quanh, Xoay người và Vào thế).
 *    Đang "Nhìn quanh" thì có ô Ống kính: hình thật từ chân máy (game/tripodPip.ts vẽ vào canvas này).
 *  - Chân máy có dải bước 1 Canh góc › 2 Canh mình › 3 Chụp & chạy về (`cam.step`), lời nhắc đổi theo bước.
 *  - Nút "? Hướng dẫn" mở bảng Hướng dẫn hai chế độ (CameraHelp); lần đầu mở máy thì bảng tự hiện (game.ts).
 *  - Ô "Tạo dáng": dáng và mặt của mình, và của bạn đứng gần (cầm tay chỉ có phần của bạn).
 *  - Điện thoại ngang: không có thanh trên; mọi nút chia vào hai cột hai bên khung (styles.css), nút tròn chỉ hiện ở chân máy.
 *  - Dock thông số: mỗi lúc chỉ mở một dải chọn; bấm ra ngoài hoặc bấm chụp thì tự đóng.
 *  - Nút chụp, zoom; nút tròn đi lại chỉ hiện trên cảm ứng (máy tính đi bằng WASD, ngắm bằng kéo chuột).
 * Chỉ đọc `UiState.camera` và gọi `UiActions`. Pin là hình trang trí. Bố cục theo màn hình nằm ở styles.css.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { PHOTO_FACES, PHOTO_FILTERS, PHOTO_FRIEND_POSES, PHOTO_MODE_CONFIG, PHOTO_POSES, PHOTO_RATIOS, PHOTO_STEPS, PHOTO_TEXT as T, PHOTO_TIMERS } from '../../../config/photoMode';
import { SELFIE_FRAME } from '../../../config/photo';
import { cssFilter, tintOf } from '../../../systems/photoFraming';
import type { CameraView, UiActions, UiState } from '../store';
import { Kbd } from '../Kbd';
import { TouchStick } from '../TouchControls';
import { touchPress } from '../touchPress';
import { CameraHelp } from './CameraHelp';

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

/** Đã vào khung chưa, đã đứng đúng thế chưa. */
function FrameBadge({ cam, extra }: { cam: CameraView; extra: string }) {
  return (
    <div class={`g-cam-inframe ${extra} ${cam.inFrame ? 'is-ok' : ''}`} data-testid="cam-inframe" role="status">
      {!cam.inFrame ? T.out_of_frame : cam.posed ? T.posed_in_frame : T.in_frame}
    </div>
  );
}

/** Dải bước của Chân máy: bước hiện tại sáng, không tự mờ. Màn hẹp chỉ hiện nhãn ngắn của bước hiện tại (styles.css). */
function Steps({ step }: { step: NonNullable<CameraView['step']> }) {
  const at = PHOTO_STEPS.findIndex((x) => x.id === step);
  return (
    <ol class="g-cam-steps" data-testid="cam-steps" aria-label={T.steps_label}>
      {PHOTO_STEPS.map((x, i) => (
        <li key={x.id} class={i === at ? 'is-now' : i < at ? 'is-done' : ''} aria-current={i === at ? 'step' : undefined}>
          <b>{i + 1}<small>/{PHOTO_STEPS.length}</small></b>
          <span class="g-cam-step-long">{x.label}</span><span class="g-cam-step-short">{x.short}</span>
        </li>
      ))}
    </ol>
  );
}

/** Ô nhìn từ ống kính trên chân máy. */
function Pip({ cam, a }: { cam: CameraView; a: UiActions }) {
  const filter = PHOTO_FILTERS.find((f) => f.id === cam.filter)!;
  const tint = tintOf(filter.ops);
  const ratio = PHOTO_RATIOS.find((r) => r.id === cam.ratio)!;
  return (
    <div class="g-cam-pip" data-testid="cam-pip" style={{ aspectRatio: String(ratio.aspect) }}>
      <canvas ref={a.cameraPip} style={{ filter: cssFilter(filter.ops) }} />
      {tint && <i style={{ background: tint.color, opacity: tint.opacity }} />}
      <i class="g-cam-grid" />
      <b>{T.pip_title}</b>
      <FrameBadge cam={cam} extra="is-in-pip" />
    </div>
  );
}

export function ViewfinderHUD({ s, a }: { s: UiState; a: UiActions }) {
  const cam = s.camera!;
  const [tray, setTray] = useState<Tray | null>(null);
  const options = useRef<HTMLDivElement>(null);
  const touch = s.device === 'touch';
  const tripod = cam.mode === 'tripod';
  const framing = tripod && !cam.placed;                          // chân máy còn đang canh góc
  const posing = tripod || cam.friends > 0;                       // có ai để tạo dáng: mình (chân máy) hoặc bạn đứng gần
  const shown: Tray | null = (tray === 'timer' && !tripod) || (tray === 'pose' && !posing) ? null : tray;
  const counting = cam.countdown !== null;
  const [wantWho, setWho] = useState<'me' | 'friends'>('me');
  const [part, setPart] = useState<'pose' | 'face'>('pose');
  // cầm tay không thấy mình trong ảnh → chỉ chỉnh được cho bạn; không có bạn nào thì chỉ có mình
  const who = !tripod ? 'friends' : cam.friends > 0 ? wantWho : 'me';
  const chosen = cam.friendList.find((f) => f.id === cam.selectedFriend) ?? null;

  // chạm vào một bạn trên cảnh → mở sẵn bảng dáng của bạn đó
  useEffect(() => {
    if (!cam.selectedFriend) return;
    setWho('friends');
    setTray('pose');
  }, [cam.selectedFriend]);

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
    ...(posing ? [{ id: 'pose' as const, label: T.panel_pose, value: tripod ? pose.label : T.who_friends, icon: <i class="g-cam-ico">{tripod ? pose.icon : '🎉'}</i> }] : []),
    ...(tripod ? [{ id: 'timer' as const, label: T.panel_timer, value: `${cam.timer} giây`, icon: <i class="g-cam-ico">⏱</i> }] : []),
  ];
  const chip = (act: string, on: boolean, label: string, pick: () => void, swatch?: string) => (
    <button type="button" key={act} class={`g-cam-chip ${on ? 'on' : ''}`} data-act={act} aria-pressed={on} onClick={pick}>
      {swatch !== undefined && <i class="g-cam-swatch" style={{ filter: swatch }} />}
      {label}
    </button>
  );
  /** Nửa đang chọn không đổi gì; nửa còn lại mang `cam-view` — bấm là chuyển góc nhìn. */
  const viewButton = (view: 'lens' | 'follow', label: string) => (
    <button type="button" class={cam.view === view ? 'on' : ''} aria-pressed={cam.view === view} data-act={cam.view === view ? 'cam-view-current' : 'cam-view'} aria-label={label} title={label} onClick={() => a.cameraView(view)}><i class="g-cam-seg-ico" aria-hidden="true">{view === 'lens' ? '👁' : '🎥'}</i><span class="g-cam-lbl">{label}</span></button>
  );
  const pick = (touchText: string, keysText: string) => (touch ? touchText : keysText);
  const hint = cam.message ?? (!cam.tripodAvailable ? T.tripod_unavailable
    : cam.step === 'frame' ? pick(T.hint_frame, T.hint_frame_keys)
    : cam.step === 'run' ? pick(T.hint_run, T.hint_run_keys)
    : cam.step === 'stand' ? (counting ? T.hint_counting : pick(T.hint_stand, T.hint_stand_keys))
    : pick(T.hint_pov, T.hint_pov_keys));
  const shutterLabel = counting ? T.cancel_timer : framing ? T.place : T.shutter;
  /** Một ô chọn dáng/mặt: hình trên, chữ dưới (hẹp, để cả bốn cột vừa màn điện thoại ngang). */
  const tile = (act: string, on: boolean, icon: string, label: string, pick: () => void) => (
    <button type="button" key={act} class={`g-cam-chip g-cam-tile ${on ? 'on' : ''}`} data-act={act} aria-pressed={on} aria-label={label} title={label} onClick={pick}>
      <i aria-hidden="true">{icon}</i>
      <span>{label}</span>
    </button>
  );
  const tab = (act: string, on: boolean, label: string, pick: () => void) => (
    <button type="button" class={on ? 'on' : ''} data-act={act} aria-pressed={on} onClick={pick}>{label}</button>
  );
  const poseTray = () => (
    <>
      <div class="g-cam-tabs">
        {tripod && !cam.story && cam.friends > 0 && (
          <div class="g-cam-seg" role="group">
            {tab('cam-who-me', who === 'me', T.who_me, () => setWho('me'))}
            {tab('cam-who-friends', who === 'friends', T.who_friends, () => setWho('friends'))}
          </div>
        )}
        <div class="g-cam-seg" role="group">
          {tab('cam-part-pose', part === 'pose', T.part_pose, () => setPart('pose'))}
          {tab('cam-part-face', part === 'face', T.part_face, () => setPart('face'))}
        </div>
      </div>
      {who === 'friends' && cam.friendList.length > 0 && (
        <div class="g-cam-friends" role="group" aria-label={T.who_friends} data-testid="cam-friends">
          <button type="button" class={`g-cam-chip g-cam-friend ${!chosen ? 'on' : ''}`} data-act="cam-friend-all" aria-pressed={!chosen} aria-label={T.who_group} title={T.who_group} onClick={() => a.cameraFriend(null)}>
            <i aria-hidden="true">👥</i><span class="g-cam-lbl">{T.who_group}</span>
          </button>
          {cam.friendList.map((f) => (
            <button type="button" key={f.id} class={`g-cam-chip g-cam-friend ${chosen?.id === f.id ? 'on' : ''}`} data-act={`cam-friend-${f.id}`} aria-pressed={chosen?.id === f.id} aria-label={`${T.who_editing}: ${f.name}`} title={f.name} onClick={() => a.cameraFriend(chosen?.id === f.id ? null : f.id)}>
              <i aria-hidden="true">{PHOTO_FRIEND_POSES.find((p) => p.id === f.pose)?.icon ?? '🎉'}</i><span class="g-cam-lbl">{f.name}</span>
            </button>
          ))}
        </div>
      )}
      <div class="g-cam-tiles">
        {part === 'pose' && who === 'me' && PHOTO_POSES.map((p) => tile(`cam-pose-${p.id}`, p.id === cam.pose, p.icon, p.label, () => a.cameraOption({ pose: p.id })))}
        {part === 'pose' && who === 'friends' && PHOTO_FRIEND_POSES.map((p) => tile(`cam-friend-pose-${p.id}`, p.id === cam.friendPose, p.icon, p.label, () => a.cameraOption({ friendPose: p.id })))}
        {part === 'face' && PHOTO_FACES.map((f) => who === 'me'
          ? tile(`cam-face-${f.id}`, f.id === cam.face, f.icon, f.label, () => a.cameraOption({ face: f.id }))
          : tile(`cam-friend-face-${f.id}`, f.id === cam.friendFace, f.icon, f.label, () => a.cameraOption({ friendFace: f.id })))}
      </div>
    </>
  );

  return (
    <div class="g-cam" data-testid="viewfinder" data-mode={cam.mode} data-view={cam.view} data-tray={shown ?? undefined} data-placed={cam.placed || undefined} data-step={cam.step ?? undefined} data-counting={counting || undefined}>
      {cam.view === 'lens' && <Frame cam={cam} />}

      {!cam.review && (
        <>
          <div class="g-cam-top">
            <button type="button" hidden={cam.story} class="g-cam-close" data-act="cam-close" aria-label={T.close} onClick={a.cameraClose}>✕</button>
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
              <button type="button" class={tripod ? '' : 'on'} disabled={cam.story} data-act="cam-mode-pov" aria-pressed={!tripod} aria-label={T.mode_pov} title={T.mode_pov} onClick={() => a.cameraMode('pov')}><i class="g-cam-seg-ico">✋</i> <span class="g-cam-lbl">{T.mode_pov}</span></button>
              <button type="button" class={tripod ? 'on' : ''} data-act="cam-mode-tripod" data-state={cam.placed ? 'placed' : undefined} aria-pressed={tripod} disabled={!cam.tripodAvailable} aria-label={cam.placed ? T.replace_tripod : T.mode_tripod} title={cam.placed ? T.replace_tripod : cam.tripodAvailable ? T.mode_tripod : T.tripod_unavailable} onClick={() => (cam.placed ? a.cameraReplace() : a.cameraMode('tripod'))}><i class="g-cam-seg-ico">{cam.placed ? '↺' : '📐'}</i> <span class="g-cam-lbl">{cam.placed ? T.replace_short : T.mode_tripod}</span></button>
            </div>
            {cam.placed && (
              <div class="g-cam-rig">
                <div class="g-cam-seg" role="group">
                  {viewButton('lens', T.view_lens)}
                  {viewButton('follow', T.view_follow)}
                </div>
                <button type="button" class={`g-cam-pill ${cam.facingAway ? 'is-away' : ''}`} data-act="cam-rotate" {...touchPress(a.cameraRotate)}>↻ {cam.facingAway ? T.face_camera : T.rotate}</button>
              </div>
            )}
            {/* key đổi → hiệu ứng chạy lại: lời nhắc thường tự mờ sau vài giây, lời báo lỗi thì ở lại */}
            <p key={`${cam.mode}|${cam.step ?? ''}|${counting}|${cam.message ?? ''}|${touch}`} class={`g-cam-hint ${cam.message || !cam.tripodAvailable ? 'is-message' : ''} ${cam.message ? '' : 'is-note'}`} role="status" data-testid="cam-hint">{hint}</p>
          </div>

          {cam.step && <Steps step={cam.step} />}

          {PHOTO_MODE_CONFIG.help_enabled && (
            <button type="button" class="g-cam-help-btn" data-act="cam-help" aria-label={T.help} title={T.help} aria-haspopup="dialog" onClick={() => { setTray(null); a.cameraHelp(true); }}><i aria-hidden="true">?</i><span>{T.help_open}</span></button>
          )}

          {cam.placed && cam.view === 'follow' && <Pip cam={cam} a={a} />}
          {cam.placed && cam.view === 'follow' && (     /* qua ống kính thì cả màn là ảnh, không đặt nút lên */
            <button type="button" class={`g-cam-strike ${cam.posed ? 'is-posed' : ''}`} data-act="cam-strike" {...touchPress(a.cameraStrike)}>✨ {T.strike} <Kbd>Space</Kbd></button>
          )}

          {touch && <TouchStick a={a} />}

          <div class="g-cam-options" ref={options}>
            {shown && (
              <div class={`g-cam-tray ${shown === 'pose' ? 'is-pose' : ''}`} data-testid="cam-tray">
                {shown === 'ratio' && PHOTO_RATIOS.map((r) => chip(`cam-ratio-${r.id}`, r.id === cam.ratio, r.label, () => a.cameraOption({ ratio: r.id })))}
                {shown === 'filter' && PHOTO_FILTERS.map((f) => chip(`cam-filter-${f.id}`, f.id === cam.filter, f.label, () => a.cameraOption({ filter: f.id }), cssFilter(f.ops)))}
                {shown === 'pose' && poseTray()}
                {shown === 'timer' && PHOTO_TIMERS.map((t) => chip(`cam-timer-${t}`, t === cam.timer, `${t} giây`, () => a.cameraOption({ timer: t })))}
              </div>
            )}
            <div class="g-cam-dock">
              {dock.map((t) => (
                <button type="button" key={t.id} class={shown === t.id ? 'on' : ''} data-act={`cam-tray-${t.id}`} aria-label={`${t.label}: ${t.value}`} title={t.label} aria-expanded={shown === t.id} {...touchPress(() => setTray(shown === t.id ? null : t.id))}>
                  {t.icon}
                  <b>{t.value}</b>
                </button>
              ))}
            </div>
          </div>

          <div class="g-cam-shoot">
            <button type="button" class={`g-cam-shutter ${counting ? 'is-counting' : ''} ${framing ? 'is-placing' : ''} ${tripod && !counting ? 'has-label' : ''}`} data-act="cam-shutter" disabled={cam.busy} aria-label={shutterLabel} {...touchPress(() => { setTray(null); a.cameraShutter(); })}>
              <i><span>{counting ? '■' : framing ? <em>{T.place}</em> : tripod ? <><em>{T.shutter}</em>{cam.timer}s</> : ''}</span></i>
            </button>
            {/* chân máy: chữ đã nằm trong nút (đặt máy / Chụp 5s); dòng dưới nút chỉ cho cầm tay và lúc hủy hẹn giờ */}
            {(counting || !tripod) && <small>{shutterLabel}</small>}
          </div>

          <div class="g-cam-zoom">
            <button type="button" data-act="cam-zoom-in" aria-label={T.zoom_in} disabled={!cam.canZoomIn} {...touchPress(() => a.cameraZoom(1))}>＋</button>
            <button type="button" data-act="cam-zoom-out" aria-label={T.zoom_out} disabled={!cam.canZoomOut} {...touchPress(() => a.cameraZoom(-1))}>－</button>
          </div>

          {counting && <div class="g-cam-countdown" data-testid="cam-countdown" aria-live="assertive">{cam.countdown}</div>}
          {/* nhìn qua ống kính: cả màn là khung ảnh, nên nhãn Trong/Ngoài khung nằm ngay trên ảnh (lúc canh mình và lúc đang đếm) */}
          {cam.view === 'lens' && (counting || cam.step === 'stand') && <FrameBadge cam={cam} extra="" />}
          {chosen && !cam.review && <div class="g-cam-who" data-testid="cam-who" role="status">{T.who_editing}: <b>{chosen.name}</b></div>}
          {cam.help && <CameraHelp mode={cam.mode} touch={touch} onClose={() => a.cameraHelp(false)} />}
        </>
      )}
      {s.toast && <div class="g-cam-toast">{s.toast}</div>}
    </div>
  );
}
