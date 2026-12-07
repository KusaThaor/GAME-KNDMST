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

/** Cờ đã đếm? Đọc thôi, KHÔNG ghi (chỉ ghi sau khi server nhận, xem `count`). Bị chặn localStorage: coi như chưa có. */
function hasFlag(k: string): boolean {
  try { return !!localStorage.getItem(k); } catch { return false; }
}
function setFlag(k: string): void {
  try { localStorage.setItem(k, '1'); } catch { /* bị chặn: lần sau coi như lần đầu */ }
}

/** Cờ theo NGÀY (giờ VN): `vku.c.<c>.<YYYY-MM-DD>`. */
const dayFlagKey = (c: CounterId) => `${flagKey(c)}.${vnDay(Date.now())}`;

/** Khóa cờ đang có yêu cầu "lần đầu" bay trên đường: lượt gọi đồng thời gửi first=false để không đếm đúp người. */
const inFlight = new Set<string>();

/**
 * Gửi một lượt đếm. Cờ `vku.c.*` chỉ được ghi SAU khi server trả 2xx: mạng hỏng thì lần sau vẫn là "lần đầu".
 * Trả Promise (không bao giờ từ chối) để test chờ được; chỗ gọi trong game cứ gọi `count` rồi bỏ qua.
 */
export async function countNow(c: CounterId): Promise<void> {
  // Mở lại từ trình duyệt nhúng: người này đã bấm CTA ở đó rồi (lời mời chỉ hiện sau CTA) → không đếm lần hai.
  if (c === 'cta' && new URLSearchParams(location.search).get('from') === 'inapp') return;
  const fk = flagKey(c);
  const first = !hasFlag(fk) && !inFlight.has(fk);
  const dk = c === 'landing' ? dayFlagKey(c) : null;
  const dayFirst = dk === null ? undefined : !hasFlag(dk) && !inFlight.has(dk);
  if (first) inFlight.add(fk);
  if (dk !== null && dayFirst) inFlight.add(dk);
  let ok = false;
  try { ok = await postCounter(c, first, c === 'landing' ? linkSource() : undefined, undefined, dayFirst); } finally {
    // Chỉ gỡ khóa do CHÍNH lượt này đặt (lượt đồng thời không-đầu-tiên không được gỡ khóa của lượt kia).
    if (first) inFlight.delete(fk);
    if (dk !== null && dayFirst) inFlight.delete(dk);
  }
  if (!ok) return;
  if (first) setFlag(fk);
  if (dk !== null && dayFirst) setFlag(dk);
}

export function count(c: CounterId): void { void countNow(c); }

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
