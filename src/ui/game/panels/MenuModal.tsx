import { useState } from 'preact/hooks';
import '../../../landing/landing.css';
import { CARRY_FLAG } from '../../../account/progressSync';
import { readIdentity } from '../../../account/identity';
import { LoginDialog, SignupDialog } from '../../../landing/AccountDialog';
import { A2HS } from '../../../config/mobile';
import { CAMERA_MODES } from '../../../config/camera';
import { Pop } from '../overlays/NoticeModal';
import type { UiActions, UiState } from '../store';
import { Kbd } from '../Kbd';

export function MenuModal({ s, a }: { s: UiState; a: UiActions }) {
  const [signup, setSignup] = useState<'closed' | 'signup' | 'login'>('closed');
  const identity = readIdentity();
  const isGuest = !identity || identity.mode === 'guest';
  const open = (v: 'signup' | 'login') => {
    // Cờ cho game.ts: sau khi tạo xong và vào lại game, chép tiến trình khách sang ô tài khoản mới (chỉ nếu ô còn trống).
    try { sessionStorage.setItem(CARRY_FLAG, '1'); } catch { /* bị chặn: tạo tài khoản vẫn chạy, chỉ không chép */ }
    setSignup(v);
  };
  const close = () => { try { sessionStorage.removeItem(CARRY_FLAG); } catch { /* */ } setSignup('closed'); };
  return (
    <>
    <Pop class="g-card g-menu" testid="panel-menu">
      <h2>Tạm dừng</h2>
      <button class="primary" data-act="resume" onClick={a.closePanel}>Chơi tiếp</button>
      {s.mode === 'day' && !s.dayStay && <button data-act="restart-day" onClick={a.menuRestartDay}>Chơi lại Ngày từ đầu</button>}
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
      {s.a2hsAvailable && <button data-act="menu-a2hs" onClick={a.a2hsOpen}>{A2HS.menuButton}</button>}
      {isGuest && <button data-act="menu-signup" onClick={() => open('signup')}>Tạo tài khoản để giữ tiến độ</button>}
      <button data-act="menu-landing" onClick={() => location.assign('/')}>Về trang giới thiệu</button>
      <button data-act="menu-exit" onClick={a.menuExit}>Thoát</button>
      <button class="danger" data-act="wipe" onClick={() => { if (!s.wipeArmed) a.menuWipe(); }}>Xóa tiến trình</button>
      <p class="g-hint">Tiến trình và ảnh lưu trong trình duyệt này. Xóa dữ liệu trình duyệt sẽ mất cả hai.</p>
      {signup !== 'closed' && (
        <div class="lp">
          {signup === 'signup'
            ? <SignupDialog onClose={close} onLogin={() => open('login')} />
            : <LoginDialog onClose={close} onSignup={() => open('signup')} />}
        </div>
      )}
    </Pop>
      {s.wipeArmed && (
        <div class="g-shop-soon-backdrop" data-testid="wipe-confirm">
          <div class="g-shop-soon-modal" role="alertdialog" aria-label="Xóa tiến trình">
            <h3>Xóa tiến trình?</h3>
            <p>Xóa tiến trình sẽ xóa toàn bộ dữ liệu chơi và ảnh đã lưu để <b>chơi lại từ đầu</b>. Hành động này không thể hoàn tác.</p>
            <div class="g-row">
              <button type="button" class="primary" data-act="wipe-cancel" onClick={a.menuWipeCancel}>Hủy</button>
              <button type="button" class="danger" data-act="wipe-confirm" onClick={a.menuWipe}>Xác nhận xóa &amp; chơi lại từ đầu</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
