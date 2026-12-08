/**
 * Màn nhắc xoay ngang: phủ lên mọi thứ khi điện thoại/máy tính bảng đang cầm dọc, và nuốt chạm.
 * Chỉ che — KHÔNG tạm dừng game. Không hiện thì không có phần tử nào trên trang.
 * Có nút xin toàn màn + khóa ngang (máy cho phép mới hiện), và lời mời mở bằng Chrome/Safari khi đang ở trình duyệt nhúng
 * (Messenger, Zalo…). Người mở link lúc đã cầm ngang thấy lời mời đó dưới dạng thẻ, TRƯỚC khi nhập tên (game/inApp.ts).
 * ?rotategate=0 tắt hẳn; ?rotategate=1 bỏ qua điều kiện "không phải bot kiểm thử" (vẫn phải là máy cảm ứng cầm dọc).
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import '../../../styles/mobile-gate.css';
import { INAPP, ROTATE_FALLBACK_MS, ROTATE_GATE, ROTATE_GATE_SETTLE_MS } from '../../../config/mobile';
import { enterFullscreen, fullscreenSupported } from '../../../game/fullscreen';
import { chromeIntentUrl, currentInApp, dismissInApp, externalUrl, inAppCardOpen, inAppDismissed, watchInApp, type InApp } from '../../../game/inApp';
import { resetTouch } from '../../../game/touchReset';
import { Pop } from './NoticeModal';

/** Con trỏ CHÍNH là ngón tay: laptop cảm ứng có chuột/touchpad và cửa sổ desktop thu hẹp đều không khớp. */
const FINGER_ONLY = '(pointer: coarse) and (hover: none)';
const PORTRAIT = '(orientation: portrait)';
/** Các kiểu input không mở bàn phím ảo. */
const NO_KEYBOARD = new Set(['button', 'checkbox', 'color', 'file', 'image', 'radio', 'range', 'reset', 'submit']);

/** Bàn phím ảo đang mở làm đổi cỡ màn → không hiện gate để khỏi nháy. */
function typing() {
  const el = document.activeElement;
  return el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !NO_KEYBOARD.has(el.type));
}

function shouldShow() {
  const param = new URLSearchParams(location.search).get('rotategate');
  if (param === '0' || (param !== '1' && navigator.webdriver === true)) return false;
  return matchMedia(FINGER_ONLY).matches && matchMedia(PORTRAIT).matches && !typing();
}

const swallow = (e: Event) => e.stopPropagation();

/** Lời mời mở bằng Chrome/Safari: dùng chung cho màn nhắc xoay (cầm dọc) và thẻ đầu game (cầm ngang). */
function InAppHint({ inApp }: { inApp: InApp }) {
  const link = inApp.platform === 'android' ? chromeIntentUrl(externalUrl(location.href)) : null;
  const text = INAPP[inApp.platform];
  return (
    <div class="g-inapp" data-testid="inapp-hint" data-app={inApp.app} data-platform={inApp.platform}>
      <b>{text.title}</b>
      <p>{text.how} {INAPP.note}</p>
      <div class="g-inapp-row">
        {link && <a class="g-inapp-open" data-act="inapp-open" href={link}>{INAPP.android.open}</a>}
        <button type="button" data-act="inapp-close" onClick={dismissInApp}>{INAPP.close}</button>
      </div>
    </div>
  );
}

/** Nút xin toàn màn + khóa ngang. Bị từ chối, hoặc chờ mãi màn vẫn dọc → chỉ cách tự xoay. */
function RotateButton() {
  const [failed, setFailed] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const go = () => {
    setFailed(false);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setFailed(true), ROTATE_FALLBACK_MS);
    void enterFullscreen().then((r) => { if (r !== 'ok') setFailed(true); });
  };
  return (
    <>
      <button type="button" class="primary g-rotate-go" data-act="rotate-fullscreen" onClick={go}>{ROTATE_GATE.button}</button>
      {failed && <p class="g-rotate-fail" role="status" data-testid="rotate-fallback">{ROTATE_GATE.fallback}</p>}
    </>
  );
}

export function RotateGate() {
  const [show, setShow] = useState(shouldShow);
  useEffect(() => {
    const queries = [matchMedia(FINGER_ONLY), matchMedia(PORTRAIT)];
    let timer = 0, settle = 0;
    const update = () => {
      clearTimeout(settle);
      if (!shouldShow()) { setShow(false); return; }      // ẩn thì ẩn ngay
      // hiện thì chờ kích thước đứng yên (đang xoay máy / bàn phím ảo nháy cỡ → không nháy gate)
      settle = window.setTimeout(() => setShow(shouldShow()), ROTATE_GATE_SETTLE_MS);
    };
    // lúc `focusout` thì activeElement chưa kịp đổi → xét lại ở lượt sau
    const updateLater = () => { clearTimeout(timer); timer = window.setTimeout(update, 0); };
    for (const q of queries) q.addEventListener('change', update);
    window.addEventListener('resize', update);
    window.visualViewport?.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    document.addEventListener('focusin', updateLater);
    document.addEventListener('focusout', updateLater);
    update();
    return () => {
      clearTimeout(timer); clearTimeout(settle);
      for (const q of queries) q.removeEventListener('change', update);
      window.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      document.removeEventListener('focusin', updateLater);
      document.removeEventListener('focusout', updateLater);
    };
  }, []);
  // ngón đang giữ nút tròn / xoay camera lúc máy quay dọc: buông ra, đừng để nhân vật đi tiếp sau màn nhắc
  useEffect(() => { if (show) resetTouch(); }, [show]);
  const [, redraw] = useState(0);
  useEffect(() => {
    const again = () => redraw((n) => n + 1);
    const off = watchInApp(again);
    again();                                               // lời mời có thể đã bật trước khi kịp nghe
    return off;
  }, []);
  const inApp = inAppDismissed() ? null : currentInApp();
  if (!show) return inApp && inAppCardOpen() ? <Pop class="g-card g-inapp-card" testid="inapp-card"><InAppHint inApp={inApp} /></Pop> : null;
  return (
    // game nghe chạm ở #app (cha của giao diện) → chặn nổi bọt tại đây
    <div class="g-rotate-gate" data-testid="rotate-gate" role="alert" onPointerDown={swallow} onTouchStart={swallow} onClick={swallow}>
      <div class="g-rotate-phone" aria-hidden="true" />
      <p class="g-rotate-title">Xoay ngang điện thoại để tiếp tục hành trình</p>
      <p class="g-rotate-sub">Không xoay được? Hãy tắt Khóa xoay màn hình.</p>
      {fullscreenSupported() && <RotateButton />}
      {inApp && <InAppHint inApp={inApp} />}
    </div>
  );
}
