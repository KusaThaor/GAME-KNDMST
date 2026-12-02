/**
 * Bề rộng tai thỏ / lỗ camera lấn vào hai bên màn (px) — phần tính toán bằng JS không đọc thẳng được `env(safe-area-inset-*)`.
 * Một phần tử vô hình mang đúng hai số đó làm bề rộng/cao; ResizeObserver cập nhật khi xoay máy (kể cả lật 180°, cỡ màn không đổi).
 */
let inset: { safeLeft: number; safeRight: number } | null = null;

export function safeAreaX(): { safeLeft: number; safeRight: number } {
  if (inset) return inset;
  const probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;width:env(safe-area-inset-left,0px);height:env(safe-area-inset-right,0px)';
  document.body.appendChild(probe);
  const read = () => { inset = { safeLeft: probe.offsetWidth, safeRight: probe.offsetHeight }; };
  read();
  if (typeof ResizeObserver === 'function') new ResizeObserver(read).observe(probe);
  return inset!;
}
