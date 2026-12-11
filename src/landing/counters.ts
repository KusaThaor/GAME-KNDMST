/**
 * Bộ đếm của landing (POST /api/go). `first` theo cờ localStorage `vku.c.<id>`: cờ không phải mã nhận dạng, chỉ để server đếm "người" khi chưa có mã.
 * KHÔNG đếm landing khi mở từ màn hình chính (standalone/fullscreen hoặc src=homescreen) hay khi URL có from=inapp
 * (lượt đó đã được đếm ở trình duyệt nhúng trước khi người chơi bấm "Mở bằng Chrome/Safari"); lượt from=inapp còn ghi cờ
 * để lần mở sau ở trình duyệt này không bị tính là người mới.
 */
import { postCounter } from '../account/api';
import { LINK_SOURCES, vnDay, type CounterId, type LandingSrcId, type LinkSource } from '../../shared/metrics';

const flagKey = (c: CounterId) => `vku.c.${c}`;

export function linkSource(search = location.search): LinkSource | undefined {
  const p = new URLSearchParams(search);
  const s = p.get('src')?.trim() || p.get('utm_source')?.trim() || p.get('source')?.trim();
  return (LINK_SOURCES as readonly string[]).includes(s?.toLowerCase() ?? '') ? (s?.toLowerCase() as LinkSource) : undefined;
}

/** Nguồn gửi kèm Landing_u: không có src = bỏ trống (server tính direct); 'story' = tên cũ của facebook; còn lại lạ = unknown. */
function landingSrc(search = location.search): LandingSrcId | undefined {
  const p = new URLSearchParams(search);
  const raw = p.get('src')?.trim() || p.get('utm_source')?.trim() || p.get('source')?.trim();
  if (!raw) return undefined;
  const s = raw.toLowerCase();
  if (s === 'direct') return 'direct';
  return s === 'story' ? 'facebook' : linkSource(search) ?? 'unknown';
}

const LANDING_REQUEST_KEY = 'vku.landing.request_id';
function landingRequestId(): string | undefined {
  try {
    const saved = sessionStorage.getItem(LANDING_REQUEST_KEY);
    if (saved && /^[A-Za-z0-9_-]{16,80}$/.test(saved)) return saved;
    const id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
    sessionStorage.setItem(LANDING_REQUEST_KEY, id);
    return id;
  } catch { return undefined; }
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

/** Như `inFlight` nhưng giữa NHIỀU TAB (chỉ landing): dấu "đang gửi" trong localStorage, tự hết hạn nếu tab bị đóng giữa chừng. */
const PENDING_MS = 30_000;
const pendingKey = (k: string) => `${k}.pending`;
function pendingElsewhere(k: string): boolean {
  try { return Date.now() - Number(localStorage.getItem(pendingKey(k)) ?? 0) < PENDING_MS; } catch { return false; }
}
function setPending(k: string, on: boolean): void {
  try { if (on) localStorage.setItem(pendingKey(k), String(Date.now())); else localStorage.removeItem(pendingKey(k)); } catch { /* bị chặn */ }
}
function storageBlocked(): boolean {
  try { localStorage.setItem('vku.c.probe', '1'); localStorage.removeItem('vku.c.probe'); return false; } catch { return true; }
}

/** Đến từ nút "Mở bằng Chrome/Safari": người này đã được đếm ở trình duyệt nhúng → ghi cờ, không gửi gì. */
export function markHandoff(search = location.search): void {
  if (new URLSearchParams(search).get('from') !== 'inapp') return;
  setFlag(flagKey('landing'));
  setFlag(dayFlagKey('landing'));
}

/**
 * Gửi một lượt đếm. Cờ `vku.c.*` chỉ được ghi SAU khi server trả 2xx: mạng hỏng thì lần sau vẫn là "lần đầu".
 * Trả Promise (không bao giờ từ chối) để test chờ được; chỗ gọi trong game cứ gọi `count` rồi bỏ qua.
 */
export async function countNow(c: CounterId): Promise<void> {
  // Mở lại từ trình duyệt nhúng: người này đã bấm CTA ở đó rồi (lời mời chỉ hiện sau CTA) → không đếm lần hai.
  if (c === 'cta' && new URLSearchParams(location.search).get('from') === 'inapp') return;
  const fk = flagKey(c), landing = c === 'landing';
  const free = (k: string) => !hasFlag(k) && !inFlight.has(k) && !(landing && pendingElsewhere(k));
  const first = free(fk);
  const dk = landing ? dayFlagKey(c) : null;
  const dayFirst = dk === null ? undefined : free(dk);
  const mine = [...(first ? [fk] : []), ...(dk !== null && dayFirst ? [dk] : [])];
  for (const k of mine) { inFlight.add(k); if (landing) setPending(k, true); }
  let ok = false;
  const requestId = landing ? landingRequestId() : undefined;
  try { ok = await postCounter(c, first, landing ? landingSrc() : undefined, undefined, dayFirst, landing && first && storageBlocked(), requestId); } finally {
    // Chỉ gỡ khóa do CHÍNH lượt này đặt (lượt đồng thời không-đầu-tiên không được gỡ khóa của lượt kia).
    for (const k of mine) { inFlight.delete(k); if (landing) setPending(k, false); }
  }
  if (!ok) { console.warn('[counter] delivery failed', { counter: c }); return; }
  if (first) setFlag(fk);
  if (dk !== null && dayFirst) setFlag(dk);
  if (requestId) {
    try { if (sessionStorage.getItem(LANDING_REQUEST_KEY) === requestId) sessionStorage.removeItem(LANDING_REQUEST_KEY); } catch { /* storage may be blocked */ }
  }
}

export function count(c: CounterId): void { void countNow(c); }

let landingSent = false;
/** Chỉ cho test: giả lập một tab khác (bộ nhớ trong tab trống, localStorage vẫn chung). */
export function resetCounterState(): void { inFlight.clear(); landingSent = false; }
/** Một lần mỗi lần tải trang. */
export function countLanding(): void {
  if (!landingSent) markHandoff();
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
