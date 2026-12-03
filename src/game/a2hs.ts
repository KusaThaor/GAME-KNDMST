import { A2HS } from '../config/mobile';
import { detectInApp } from './inApp';

/** `?a2hs=1` ép bật (kể cả bot kiểm thử / không phải iOS); `?a2hs=0` tắt hẳn. */
const flag = () => new URLSearchParams(location.search).get('a2hs');

const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** Đang chạy như web app (mở từ icon Màn hình chính). */
function standalone(): boolean {
  if ((navigator as { standalone?: boolean }).standalone === true) return true;
  try { return matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches; } catch { return false; }
}

/** Có ý nghĩa để giới thiệu "Thêm vào Màn hình chính" không (không tính việc đã chọn chơi luôn trong Safari). */
export function a2hsApplicable(): boolean {
  const f = flag();
  if (f === '0') return false;
  if (f === '1') return true;
  if (navigator.webdriver === true) return false;
  // Trình duyệt nhúng (Zalo, Facebook…) thường không có mục "Thêm vào Màn hình chính" → ở đó mời mở bằng Safari (inApp.ts)
  return isIos() && !standalone() && !detectInApp(navigator.userAgent, navigator.maxTouchPoints);
}

export function a2hsDismissed(): boolean {
  try { return localStorage.getItem(A2HS.storageKey) === '1'; } catch { return false; }
}

export function a2hsRememberDismissed(): void {
  try { localStorage.setItem(A2HS.storageKey, '1'); } catch { /* trình duyệt chặn lưu: lần sau hiện lại, không sao */ }
}
