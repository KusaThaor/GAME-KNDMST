/**
 * Màn nhắc xoay ngang: phủ lên mọi thứ khi điện thoại/máy tính bảng đang cầm dọc, và nuốt chạm.
 * Chỉ che — KHÔNG tạm dừng game. Không hiện thì không có phần tử nào trên trang.
 * ?rotategate=0 tắt hẳn; ?rotategate=1 bỏ qua điều kiện "không phải bot kiểm thử" (vẫn phải là máy cảm ứng cầm dọc).
 */
import { useEffect, useState } from 'preact/hooks';
import { ROTATE_GATE_SETTLE_MS } from '../../../config/mobile';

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
  if (!show) return null;
  return (
    // game nghe chạm ở #app (cha của giao diện) → chặn nổi bọt tại đây
    <div class="g-rotate-gate" data-testid="rotate-gate" role="alert" onPointerDown={swallow} onTouchStart={swallow} onClick={swallow}>
      <div class="g-rotate-phone" aria-hidden="true" />
      <p class="g-rotate-title">Xoay ngang điện thoại để tiếp tục hành trình</p>
      <p class="g-rotate-sub">Không xoay được? Hãy tắt Khóa xoay màn hình.</p>
    </div>
  );
}
