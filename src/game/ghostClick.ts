/**
 * Cú `click` "ma" do chạm sinh ra: trình duyệt bắn `click` SAU khi nhấc ngón, trúng thứ đang nằm dưới ngón lúc đó —
 * có thể là nút/vật vừa hiện ra (vd. câu thoại cuối vừa đóng, ô lựa chọn hiện lên đúng chỗ). Ai đã xử lý cú chạm ở
 * `pointerup` thì gọi `swallowGhostClick()` để bỏ đúng một cú `click` theo sau.
 * Chuột, phím (detail 0) và `element.click()` (isTrusted false) vẫn lọt.
 */

/** Cú `click` ăn theo đến ngay sau khi nhấc ngón; quá chừng này thì thôi chờ. */
export const GHOST_CLICK_MS = 700;

/** Bỏ đúng một cú `click` do chạm sinh ra trong `GHOST_CLICK_MS`; lần chạm mới (pointerdown) thì thôi. */
export function swallowGhostClick(): void {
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
