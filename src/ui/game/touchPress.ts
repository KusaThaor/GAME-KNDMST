/**
 * Nút bấm được bằng NGÓN THỨ HAI. Điện thoại không tạo `click` cho ngón chạm khi đang có ngón khác giữ màn hình
 * (vd. ngón trái giữ nút tròn) → nút chỉ có `onClick` sẽ chết. Ở đây ngón tay được tính theo pointerdown → pointerup.
 *
 * Dùng: `<button {...touchPress(fn)}>`. Mỗi lần bấm `fn` chạy đúng MỘT lần:
 *  - cảm ứng: chạy lúc nhấc ngón trong nút, rồi bỏ cú `click` trình duyệt bắn theo sau (kẻo trúng nút vừa hiện ra ở chỗ đó);
 *  - chuột, bàn phím, `element.click()`: chạy ở `onClick` như thường.
 */

/** Ngón lệch ra ngoài mép nút chừng này (px) vẫn tính là trong nút (nút co lại khi nhấn, ngón hay trượt nhẹ). */
export const PRESS_SLOP_PX = 12;
/** Cú `click` ăn theo đến ngay sau khi nhấc ngón; quá chừng này thì thôi chờ. */
export const GHOST_CLICK_MS = 700;

const presses = new Map<number, HTMLButtonElement>();

const inside = (el: Element, x: number, y: number) => {
  const r = el.getBoundingClientRect();
  return x >= r.left - PRESS_SLOP_PX && x <= r.right + PRESS_SLOP_PX && y >= r.top - PRESS_SLOP_PX && y <= r.bottom + PRESS_SLOP_PX;
};
/** Có lớp khác vừa phủ lên nút (màn nhắc xoay, bảng…) giữa lúc đang giữ. */
const covered = (el: Element) => {
  const r = el.getBoundingClientRect();
  const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return !!top && !el.contains(top);
};

/** Bỏ đúng một cú `click` do chạm sinh ra. Chuột, phím (detail 0) và `element.click()` (isTrusted false) vẫn lọt. */
function swallowGhostClick(): void {
  const done = () => {
    clearTimeout(timer);
    window.removeEventListener('click', onClick, true);
    window.removeEventListener('pointerdown', done, true);
  };
  const onClick = (e: Event) => {
    const c = e as PointerEvent;
    if (!c.isTrusted || c.detail === 0 || c.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    done();
  };
  const timer = setTimeout(done, GHOST_CLICK_MS);
  window.addEventListener('click', onClick, true);
  window.addEventListener('pointerdown', done, true);        // lần chạm mới: click của nó là thật
}

export function touchPress(fn: () => void) {
  const drop = (e: PointerEvent) => { presses.delete(e.pointerId); };
  return {
    onPointerDown(e: PointerEvent) {
      const el = e.currentTarget as HTMLButtonElement;
      if (e.pointerType !== 'touch' || el.disabled) return;
      if (e.isPrimary) presses.clear();                      // ngón đầu tiên trên màn → ngón cũ còn ghi là ngón ma
      presses.set(e.pointerId, el);
    },
    onPointerMove(e: PointerEvent) {
      const el = presses.get(e.pointerId);
      if (el && !inside(el, e.clientX, e.clientY)) presses.delete(e.pointerId);
    },
    onPointerUp(e: PointerEvent) {
      const el = presses.get(e.pointerId);
      presses.delete(e.pointerId);
      if (!el || el !== e.currentTarget || el.disabled || !inside(el, e.clientX, e.clientY) || covered(el)) return;
      swallowGhostClick();
      fn();
    },
    onPointerCancel: drop,
    onLostPointerCapture: drop,
    onClick: fn,
  };
}
