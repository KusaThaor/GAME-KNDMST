/**
 * Bàn phím ảo không được che ô nhập (P1-b). Chỉ chạy trên cảm ứng; laptop không đổi gì.
 * Khi một ô nhập trong thẻ/bảng đang focus và `visualViewport` thấp hơn cửa sổ > 80 px (bàn phím đang mở):
 * thẻ được đặt giữa phần còn thấy được, cao tối đa bằng phần đó (cuộn bên trong), rồi cuộn để ô nhập VÀ nút gửi cùng thấy.
 * Đóng bàn phím (hoặc blur) thì gỡ hết, thẻ về chỗ cũ.
 */
import type { RefObject } from 'preact';
import { useEffect } from 'preact/hooks';

/** Chênh lệch tối thiểu (px) giữa cửa sổ và khung nhìn để coi là bàn phím đang mở. */
export const KEYBOARD_MIN_COVER = 80;
/** Lề (px) giữ giữa thẻ và mép vùng còn thấy được. */
const MARGIN = 4;
export const KB_CLASS = 'g-kb-open';

/** Điện thoại / máy tính bảng: con trỏ chính là ngón tay và không rê chuột được (cùng điều kiện với RotateGate). */
export function isTouchPrimary(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse) and (hover: none)').matches;
}

const TEXT_FIELD = 'input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]):not([type=range]), textarea';

function focusedField(root: HTMLElement): HTMLElement | null {
  const a = document.activeElement;
  return a instanceof HTMLElement && root.contains(a) && a.matches(TEXT_FIELD) ? a : null;
}

/** Cuộn thẻ để ô nhập (trên) và nút gửi (dưới) cùng nằm trong phần nhìn thấy của thẻ. */
function revealFieldAndSubmit(root: HTMLElement, field: HTMLElement): void {
  field.scrollIntoView({ block: 'nearest' });
  const submit = root.querySelector<HTMLElement>('[data-kb-submit], button[type=submit], button.primary');
  if (!submit || !root.scrollHeight || root.scrollHeight <= root.clientHeight + 1) return;
  const box = root.getBoundingClientRect();
  const f = field.getBoundingClientRect(), s = submit.getBoundingClientRect();
  const below = s.bottom - (box.bottom - MARGIN - 3);        // phần nút gửi còn khuất phía dưới (3 = viền)
  if (below > 0) {
    const room = f.top - (box.top + MARGIN + 3);             // có thể cuộn thêm mà ô nhập vẫn không tụt khỏi mép trên
    root.scrollTop += Math.min(below, Math.max(0, room));
  }
}

export function useKeyboardAvoid(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const root = ref.current;
    if (!root || !isTouchPrimary()) return;
    const vv = window.visualViewport;
    if (!vv) return;
    let raf = 0;

    const clear = () => {
      root.classList.remove(KB_CLASS);
      root.style.removeProperty('--kb-top');
      root.style.removeProperty('--kb-h');
    };
    const apply = () => {
      raf = 0;
      const field = focusedField(root);
      const open = vv.height < window.innerHeight - KEYBOARD_MIN_COVER;
      if (!field || !open) { clear(); return; }
      const host = (root.offsetParent as HTMLElement | null) ?? document.body;
      const hostTop = host.getBoundingClientRect().top;
      root.style.setProperty('--kb-top', `${Math.round(vv.offsetTop + vv.height / 2 - hostTop)}px`);
      root.style.setProperty('--kb-h', `${Math.max(80, Math.floor(vv.height - MARGIN * 2))}px`);
      root.classList.add(KB_CLASS);
      revealFieldAndSubmit(root, field);
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(apply); };
    // blur: activeElement chưa kịp đổi lúc `focusout` → xét lại ở khung kế
    root.addEventListener('focusin', schedule);
    root.addEventListener('focusout', schedule);
    vv.addEventListener('resize', schedule);
    vv.addEventListener('scroll', schedule);
    schedule();
    return () => {
      cancelAnimationFrame(raf);
      root.removeEventListener('focusin', schedule);
      root.removeEventListener('focusout', schedule);
      vv.removeEventListener('resize', schedule);
      vv.removeEventListener('scroll', schedule);
      clear();
    };
  }, []);
}
