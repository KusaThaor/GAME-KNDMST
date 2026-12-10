/**
 * "Buông hết ngón": trang bị che/ẩn, mất tiêu điểm, đổi hướng máy, hoặc màn nhắc xoay hiện lên thì trình duyệt có thể không bao giờ gửi
 * `pointerup` → nút tròn đi mãi, ngón ma bị tính là chụm. Ai đang theo dõi ngón (input.ts, nút tròn) thì nghe ở đây để xóa.
 */
const TOUCH_RESET = 'vku:touch-reset';

/** Gọi khi có lớp phủ chặn chạm vừa hiện (màn nhắc xoay). */
export function resetTouch(): void { window.dispatchEvent(new Event(TOUCH_RESET)); }

/** Danh sách sự kiện phải buông ngón; `fn` được gọi khi có bất kỳ sự kiện nào. */
export function touchResetEvents(fn: () => void): [EventTarget, string, EventListener][] {
  return [
    [window, 'blur', fn], [window, 'pagehide', fn], [window, TOUCH_RESET, fn], [window, 'orientationchange', fn],
    [document, 'visibilitychange', () => { if (document.visibilityState !== 'visible') fn(); }],
  ];
}

/** Trả về hàm gỡ. */
export function onTouchReset(fn: () => void): () => void {
  const list = touchResetEvents(fn);
  for (const [t, name, f] of list) t.addEventListener(name, f);
  return () => { for (const [t, name, f] of list) t.removeEventListener(name, f); };
}
