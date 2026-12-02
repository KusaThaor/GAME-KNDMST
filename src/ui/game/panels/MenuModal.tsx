import { A2HS } from '../../../config/mobile';
import { CAMERA_MODES } from '../../../config/camera';
import { SHOP_DEMO_CONFIG } from '../../../config/shopDemo';
import { Pop } from '../overlays/NoticeModal';
import type { UiActions, UiState } from '../store';
import { Kbd } from '../Kbd';

export function MenuModal({ s, a }: { s: UiState; a: UiActions }) {
  return (
    <Pop class="g-card g-menu" testid="panel-menu">
      <h2>Tạm dừng</h2>
      <button class="primary" data-act="resume" onClick={a.closePanel}>Chơi tiếp</button>
      {s.mode === 'day' && <button data-act="restart-day" onClick={a.menuRestartDay}>Chơi lại Ngày từ đầu</button>}
      {s.mode === 'day' && s.photo?.phase !== 'pick' && s.photo?.phase !== 'preview' && (
        <button data-act="safe-spot" onClick={a.menuSafeSpot}>Về chỗ an toàn</button>
      )}
      {s.mode === 'day' && s.device !== 'touch' && s.camOptions.freeLook && (
        <button data-act="menu-free-look" data-on={String(s.freeLook)} onClick={a.toggleFreeLook}>
          Nhìn tự do bằng touchpad: {s.freeLook ? 'BẬT' : 'TẮT'} <Kbd>L</Kbd>
        </button>
      )}
      {s.mode === 'day' && s.camOptions.modeSwitch && (
        <button data-act="menu-camera-mode" data-mode={s.cameraMode} onClick={a.toggleCameraMode}>
          Kiểu camera: {CAMERA_MODES[s.cameraMode].label}{s.device === 'touch' ? '' : ` — ${CAMERA_MODES[s.cameraMode].hint}`}
        </button>
      )}
      {s.mode === 'day' && s.inReplay && <button data-act="leave-day" onClick={a.menuLeaveDay}>Về phòng (thôi xem lại)</button>}
      {s.shopDemo && <button data-act="menu-shop-demo" onClick={() => a.openPanel('shop')}>{SHOP_DEMO_CONFIG.ui.menu_button_label}</button>}
      {s.a2hsAvailable && <button data-act="menu-a2hs" onClick={a.a2hsOpen}>{A2HS.menuButton}</button>}
      <button data-act="menu-exit" onClick={a.menuExit}>Thoát</button>
      <button class="danger" data-act="wipe" onClick={a.menuWipe}>{s.wipeArmed ? 'Bấm lần nữa để xóa hết' : 'Xóa tiến trình'}</button>
      <p class="g-hint">Tiến trình và ảnh lưu trong trình duyệt này. Xóa dữ liệu trình duyệt sẽ mất cả hai.</p>
    </Pop>
  );
}
