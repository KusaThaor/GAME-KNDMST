import { useEffect, useState } from 'preact/hooks';
import { CAMERA_MODES } from '../../../config/camera';
import { PHOTO_TEXT } from '../../../config/photoMode';
import { photoBlocked } from '../../../game/runtime/photoModeController';
import { SHOP_DEMO_CONFIG } from '../../../config/shopDemo';
import { isVaultEnabled } from '../../../config/minigameVault';
import { enterFullscreen, watchFullscreenButton } from '../../../game/fullscreen';
import { CoinSvg, ShopBagSvg, StampSvg } from '../panels/shopIcons';
import type { UiActions, UiState } from '../store';
import { CameraIcon, TouchCamera, TouchInteract, TouchStick } from '../TouchControls';
import { Kbd } from '../Kbd';
import { LateTimerBadge } from './LateTimerBadge';
import '../../../styles/mobile-hud.css';

/** Dòng hướng dẫn xoay camera trên máy tính: theo kiểu camera, hoặc theo "Nhìn tự do" nếu đang bật. */
function lookHint(s: UiState): string {
  if (s.freeLook && s.cameraMode !== 'B') return s.pointerLocked ? 'Rê touchpad/chuột để nhìn · Esc để thả' : 'Bấm vào màn hình để nhìn tự do (L để tắt)';
  return CAMERA_MODES[s.cameraMode].hint;
}

/** Nút vào lại toàn màn (chỉ điện thoại có hỗ trợ, và khi đang không toàn màn). */
function FullscreenButton() {
  const [visible, setVisible] = useState(false);
  useEffect(() => watchFullscreenButton(setVisible), []);
  if (!visible) return null;
  return (
    <button class="g-btn-fullscreen" data-act="fullscreen" title="Toàn màn hình" aria-label="Toàn màn hình" onClick={enterFullscreen}>
      ⛶
    </button>
  );
}

export function HudBar({ s, a, blocking }: { s: UiState; a: UiActions; blocking: boolean }) {
  const touch = s.device === 'touch';
  const canCamera = !photoBlocked(s);
  const wallet = s.cosmetics?.wallet ?? SHOP_DEMO_CONFIG.demo_wallet;
  /** Cảm ứng: điện thoại ngang chỉ hiện icon (CSS ẩn chữ) nên nút cần tên đọc được. Laptop không thêm gì. */
  const named = (name: string, title: string = name) => (touch ? { 'aria-label': name, title } : {});
  /**
   * Nút tròn hiện đúng khi được đi lại (controlGate.ts, GDD §12): thoại trong cảnh đi lại được thì vẫn hiện; ẩn đi giữa lúc
   * đang giữ → TouchStick tự thả (nhân vật không đi mãi). Chưa có `controls` (trước khung hình đầu) → điều kiện cũ.
   */
  const canMove = s.controls
    ? s.controls.move && !s.mapOpen
    : !blocking && (!s.photo || (s.photo.phase === 'countdown' && !s.photo.posed));
  const canInteract = s.controls ? s.controls.interact : true;
  const walletName = `${SHOP_DEMO_CONFIG.ui.panel_title}: ${wallet.coin} ${SHOP_DEMO_CONFIG.demo_wallet.coin_label}, ${wallet.stamp} ${SHOP_DEMO_CONFIG.demo_wallet.stamp_label}`;
  return (
    <>
      {s.mode && !s.fade.on && s.panel !== 'box3d' && (
        <div class="g-top">
          <div class="g-top-left">
            {s.objective && (
              <div class="hud-objective" data-testid="objective">
                <span class="dot" />
                <span class="hud-objective-text">{s.objective}</span>
                {s.collectProgress && (
                  <span class="tag" data-testid="collect-counter">
                    {s.collectProgress.done}/{s.collectProgress.total}
                  </span>
                )}
              </div>
            )}
          </div>
          <div class="g-buttons">
            {canCamera && !touch && (
              <button class="g-btn-icon" data-act="camera-open" title={PHOTO_TEXT.open} onClick={a.cameraOpen}>
                <CameraIcon />
                <span>{PHOTO_TEXT.open}</span>
              </button>
            )}
            {s.mode && (
              <button data-act="album-open" title="Album kỷ niệm" {...named('Album', 'Album kỷ niệm')} onClick={() => a.openPanel('album')}>
                {/* cảm ứng: 🖼️ (Sổ tay giữ 📔, không trùng); máy tính giữ nguyên "📔 Album" */}
                {touch ? '🖼️' : '📔'} <span class="g-btn-label">Album</span>
              </button>
            )}
            {s.mode === 'day' && s.device !== 'touch' && s.camOptions.modeSwitch && (
              <button data-act="camera-mode" data-mode={s.cameraMode} title={CAMERA_MODES[s.cameraMode].hint} onClick={a.toggleCameraMode}>
                Camera {CAMERA_MODES[s.cameraMode].label.replace('Kiểu ', '')} <Kbd>V</Kbd>
              </button>
            )}
            {s.shopDemo && (
              <button
                class="g-shop-hud-btn"
                data-act="shop-demo"
                title={SHOP_DEMO_CONFIG.ui.panel_title}
                {...named(walletName, SHOP_DEMO_CONFIG.ui.panel_title)}
                onClick={() => a.openPanel('shop')}
              >
                <span class="g-hud-cur"><CoinSvg size={15} /> {wallet.coin}</span>
                <span class="g-hud-cur"><StampSvg size={15} /> {wallet.stamp}</span>
                <span class="g-shop-hud-label"><ShopBagSvg size={14} /> {SHOP_DEMO_CONFIG.ui.hud_button_label}</span>
              </button>
            )}
            {s.mode === 'hub' && isVaultEnabled(__APP_ENV__) && (
              <button data-act="minigame-vault" title="Kho trò chơi & Nhiệm vụ ngày" {...named('Kho trò chơi', 'Kho trò chơi & Nhiệm vụ ngày')} onClick={() => a.openPanel('vault')}>
                🎮 <span class="g-btn-label">Kho trò chơi</span>
              </button>
            )}
            {s.mode === 'hub' && (
              <button data-act="room-decor" title="Trang trí phòng 2026" {...named('Trang trí phòng', 'Trang trí phòng 2026')} onClick={() => a.openPanel('room_decor')}>
                🛋️ <span class="g-btn-label">Trang trí phòng</span>
              </button>
            )}
            {s.mode && (
              <button data-act="wardrobe" title="Tủ đồ & trang phục 3D" {...named('Tủ đồ', 'Tủ đồ & trang phục 3D')} onClick={() => a.openPanel('wardrobe')}>
                👕 <span class="g-btn-label">Tủ đồ</span>
              </button>
            )}
            <button data-act="motion-open" title="Setting camera di chuyển" {...named('Setting camera di chuyển')} onClick={() => a.openPanel('motion')}>
              🎥 <span class="g-btn-label">Setting camera di chuyển</span>
            </button>
            {s.mode === 'day' && <button data-act="journal" {...named('Sổ tay')} onClick={() => a.openPanel('journal')}><span class="g-btn-label">Sổ tay</span> <Kbd>J</Kbd></button>}
            {s.canEndDay && <button class="primary" data-act="end-day" {...named('Kết thúc Ngày')} onClick={a.endDayNow}><span class="g-btn-label">Kết thúc Ngày</span></button>}
            {touch && <FullscreenButton />}
            <button data-act="menu" {...named('Menu')} onClick={() => a.openPanel('menu')}><span class="g-btn-label">Menu</span> <Kbd>Esc</Kbd></button>
          </div>
        </div>
      )}
      {s.mode === 'day' && s.dayStay && !s.fade.on && !blocking && (
        <button class="primary g-stay-home" data-act="stay-home" onClick={a.continueDayEnd}>Về phòng</button>
      )}
      {s.toast && <div class="hud-zone" data-testid="toast">{s.toast}</div>}
      {s.mode === 'day' && !s.fade.on && !blocking && (s.lateTimer || s.lateNotice) && (
        <div class="hud-late-center">
          {s.lateNotice && <div class="hud-late-notice" data-testid="late-notice" role="alert">{s.lateNotice}</div>}
          {s.lateTimer && <LateTimerBadge t={s.lateTimer} />}
        </div>
      )}
      {s.mode === 'day' && !s.fade.on && !blocking && !s.photo && (
        s.device === 'touch'
          ? <div class="hud-keys" data-testid="keys" data-device="touch">Kéo nút tròn để đi · Kéo màn hình để xoay · Chụm 2 ngón để phóng</div>
          : <div class="hud-keys" data-testid="keys" data-device="keyboard"><Kbd>WASD</Kbd> đi · <Kbd>Shift</Kbd> chạy · <Kbd>E</Kbd> tương tác · {lookHint(s)} · lăn chuột để phóng · touchpad: vuốt 2 ngón ngang để xoay, dọc để phóng</div>
      )}
      {s.mode === 'hub' && !s.fade.on && !blocking && (
        touch
          ? <div class="hud-keys" data-testid="keys" data-device="touch">Kéo nút tròn để đi · Kéo màn hình để nhìn quanh 360°</div>
          : <div class="hud-keys" data-testid="keys" data-device="keyboard"><Kbd>WASD</Kbd> đi · <Kbd>Shift</Kbd> chạy · kéo chuột hoặc <Kbd>←</Kbd> <Kbd>→</Kbd> xoay 360° · <Kbd>E</Kbd> hoặc bấm chuột để tương tác</div>
      )}
      {s.prompt && !blocking && !touch && (
        <div class="hud-prompt" data-testid="prompt"><Kbd>{s.prompt.key}</Kbd>{s.prompt.text}</div>
      )}
      {touch && (s.mode === 'day' || s.mode === 'hub') && !s.fade.on && canMove && <TouchStick a={a} />}
      {touch && (s.mode === 'day' || s.mode === 'hub') && s.prompt && !blocking && !s.photo && canInteract && <TouchInteract a={a} text={s.prompt.text} />}
      {touch && canCamera && !blocking && <TouchCamera a={a} />}
    </>
  );
}
