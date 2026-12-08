/**
 * Trình duyệt nhúng trong app (Messenger, Zalo, Facebook…): không ẩn được thanh địa chỉ của app, thường không cho toàn màn hình.
 * Phần đầu là hàm thuần (test đơn vị), phần sau là lời mời mở bằng Chrome/Safari.
 * `?inapp=1` bật lời mời kể cả khi là bot kiểm thử / UA không phải trình duyệt nhúng; `?inapp=0` tắt. Laptop không bao giờ bật.
 */
import { INAPP } from '../config/mobile';

export type InAppId = 'messenger' | 'threads' | 'facebook' | 'instagram' | 'zalo' | 'tiktok' | 'line' | 'webview';
export interface InApp { app: InAppId; platform: 'android' | 'ios' }

/** Thứ tự quan trọng: Messenger cũng mang nhãn FBAN/FB_IAB; app nào cũng có thể có thêm "; wv". */
const APPS: readonly [InAppId, RegExp][] = [
  ['messenger', /MessengerForiOS|MessengerLite|FBAN\/(?:Messenger|Orca)|FB_IAB\/(?:MESSENGER|Orca)/i],
  ['threads', /\bBarcelona\b/],                    // app Threads (UA mang tên mã "Barcelona", có thể kèm nhãn Instagram)
  ['instagram', /\bInstagram\b/i],
  ['facebook', /\b(?:FBAN|FBAV|FB_IAB|FBIOS)\b/],
  ['zalo', /\bZalo/i],
  ['tiktok', /musical_ly|BytedanceWebview|\btrill_|\bTikTok/i],
  ['line', /\bLine\/\d/],
  ['webview', /;\s*wv\)/],
];

function platformOf(ua: string, touchPoints: number): InApp['platform'] | null {
  if (/Android/.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/.test(ua)) return 'ios';
  return /Macintosh/.test(ua) && touchPoints > 1 ? 'ios' : null;      // iPad xin bản máy tính
}

/** null = trình duyệt thường, hoặc máy tính (Zalo PC…). `touchPoints` = `navigator.maxTouchPoints` (phân biệt iPad với Mac). */
export function detectInApp(ua: string, touchPoints = 0): InApp | null {
  const platform = platformOf(ua, touchPoints);
  const app = APPS.find(([, re]) => re.test(ua))?.[0];
  return platform && app ? { app, platform } : null;
}

/** Địa chỉ mở lại trang này ở trình duyệt ngoài: thêm from=inapp (không đếm landing/CTA lần nữa), giữ src và play. */
export function externalUrl(href: string): string {
  const u = new URL(href);
  u.hash = ''; u.searchParams.set('from', 'inapp');
  return u.toString();
}

/**
 * Link Android mở đúng trang này bằng Chrome. Máy không có Chrome thì quay về `browser_fallback_url` (chính trang này).
 * Bỏ phần `#…`: cú pháp intent dùng dấu # cho riêng nó.
 */
export function chromeIntentUrl(href: string): string | null {
  let u: URL;
  try { u = new URL(href); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const path = `${u.host}${u.pathname}${u.search}`, scheme = u.protocol.slice(0, -1);
  return `intent://${path}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(`${scheme}://${path}`)};end`;
}

// ---------- lời mời mở bằng Chrome / Safari ----------

/** Máy đang mở game trong trình duyệt nhúng (null = không, hoặc không được phép nhắc). Chưa xét việc người chơi đã đóng lời mời. */
export function currentInApp(): InApp | null {
  const flag = new URLSearchParams(location.search).get('inapp');
  if (flag === '0' || (navigator.webdriver === true && flag !== '1')) return null;
  if (!matchMedia('(pointer: coarse) and (hover: none)').matches) return null;
  const found = detectInApp(navigator.userAgent, navigator.maxTouchPoints);
  if (found || flag !== '1') return found;
  return { app: 'webview', platform: platformOf(navigator.userAgent, navigator.maxTouchPoints) ?? 'android' };
}

/** Trình duyệt chặn bộ nhớ thì vẫn nhớ được tới khi tải lại trang. */
let closedHere = false;
export function inAppDismissed(): boolean {
  if (closedHere) return true;
  try { return sessionStorage.getItem(INAPP.storageKey) === '1'; } catch { return false; }
}

let closeCard: (() => void) | null = null;
let notify: () => void = () => {};

/** Người chơi chọn chơi tiếp trong app: nhớ trong phiên, đóng cả thẻ đang chờ (nếu có). */
export function dismissInApp(): void {
  closedHere = true;
  try { sessionStorage.setItem(INAPP.storageKey, '1'); } catch { /* bị chặn: đã nhớ bằng closedHere */ }
  if (closeCard) closeCard(); else notify();
}

/**
 * Người mới (chưa nhập tên): hiện thẻ và chờ họ chọn. Không cần nhắc thì xong ngay — kể cả khi app này cho toàn màn hình
 * (lần chạm "Đồng ý" vừa bật được, hoặc bật xong ngay sau khi thẻ hiện).
 */
export function offerInAppCard(): Promise<void> {
  if (!currentInApp() || inAppDismissed() || document.fullscreenElement) return Promise.resolve();
  return new Promise((resolve) => {
    const onFullscreen = () => { if (document.fullscreenElement) closeCard?.(); };
    closeCard = () => {
      closeCard = null;
      document.removeEventListener('fullscreenchange', onFullscreen);
      notify();
      resolve();
    };
    document.addEventListener('fullscreenchange', onFullscreen);
    notify();
  });
}
export const inAppCardOpen = (): boolean => closeCard !== null;

/** Giao diện (RotateGate) nghe để vẽ lại. Trả về hàm gỡ. */
export function watchInApp(fn: () => void): () => void {
  notify = fn;
  return () => { if (notify === fn) notify = () => {}; };
}
