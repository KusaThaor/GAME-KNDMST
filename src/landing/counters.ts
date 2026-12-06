/**
 * Bộ đếm của landing (POST /api/go). `first` theo cờ localStorage `vku.c.<id>`: cờ không phải mã nhận dạng, chỉ để server đếm "người" khi chưa có mã.
 * KHÔNG đếm landing khi mở từ màn hình chính (standalone/fullscreen hoặc src=homescreen) hay khi URL có from=inapp
 * (lượt đó đã được đếm ở trình duyệt nhúng trước khi người chơi bấm "Mở bằng Chrome/Safari").
 */
import { postCounter } from '../account/api';
import { LINK_SOURCES, vnDay, type CounterId, type LinkSource } from '../../shared/metrics';

const flagKey = (c: CounterId) => `vku.c.${c}`;

export function linkSource(search = location.search): LinkSource | undefined {
  const s = new URLSearchParams(search).get('src');
  return (LINK_SOURCES as readonly string[]).includes(s ?? '') ? (s as LinkSource) : undefined;
}

function standaloneMode(): boolean {
  if ((navigator as { standalone?: boolean }).standalone === true) return true;
  try { return matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches; } catch { return false; }
}

/** Landing này có được đếm không. */
export function landingCountable(search = location.search): boolean {
  const p = new URLSearchParams(search);
  return !(standaloneMode() || p.get('src') === 'homescreen' || p.get('from') === 'inapp');
}

/** Lần đầu trên máy này cho bộ đếm `c` ? Đồng thời ghi cờ. */
function firstTime(c: CounterId): boolean {
  try {
    if (localStorage.getItem(flagKey(c))) return false;
    localStorage.setItem(flagKey(c), '1');
  } catch { /* bị chặn: coi như lần đầu mỗi lần */ }
  return true;
}

/** Lần đầu trong NGÀY (giờ VN) trên máy này cho bộ đếm `c`. Cờ `vku.c.<c>.<YYYY-MM-DD>`. */
function firstOfDay(c: CounterId): boolean {
  const k = `${flagKey(c)}.${vnDay(Date.now())}`;
  try {
    if (localStorage.getItem(k)) return false;
    localStorage.setItem(k, '1');
  } catch { /* bị chặn: coi như lần đầu mỗi lần */ }
  return true;
}

export function count(c: CounterId): void {
  // Mở lại từ trình duyệt nhúng: người này đã bấm CTA ở đó rồi (lời mời chỉ hiện sau CTA) → không đếm lần hai.
  if (c === 'cta' && new URLSearchParams(location.search).get('from') === 'inapp') return;
  const first = firstTime(c);
  postCounter(c, first, c === 'landing' ? linkSource() : undefined, undefined, c === 'landing' ? firstOfDay(c) : undefined);
}

let landingSent = false;
/** Một lần mỗi lần tải trang. */
export function countLanding(): void {
  if (landingSent || !landingCountable()) return;
  landingSent = true;
  count('landing');
}

/** Bấm "Tiếp tục" ở màn giới thiệu + đồng ý. */
export const countConsent = (): void => count('consent');
/** Màn chọn tài khoản trong game: một lần mỗi lần tải trang. */
let signupOpenSent = false;
export function countSignupOpen(): void {
  if (signupOpenSent) return;
  signupOpenSent = true;
  count('signup_open');
}
