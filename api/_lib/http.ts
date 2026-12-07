/**
 * Phần dùng chung của các API đo MVP: trả JSON, kiểm Origin, đọc body có giới hạn, cookie ký, so sánh bí mật.
 * KHÔNG ghi body, cookie hay khóa vào log ở bất kỳ đâu.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { AppEnvironment } from '../../shared/events.js';
import type { Store } from './store.js';

export interface Deps {
  environment: AppEnvironment;
  store: () => Store;                       // khởi tạo lười để lỗi cấu hình trả 503
  now?: () => number;
  secret?: () => string | null;             // SESSION_SECRET (null → 503)
  teamKey?: () => string | null;            // TEAM_KEY
  statsKey?: () => string | null;           // STATS_KEY
}

export const json = (status: number, body: unknown, setCookies: string[] = []): Response => {
  const h = new Headers({ 'content-type': 'application/json; charset=utf-8' });
  for (const c of setCookies) h.append('set-cookie', c);
  return new Response(JSON.stringify(body), { status, headers: h });
};

/** Chặn gửi từ trang khác. Ở production bắt buộc có Origin trùng host. */
export function originAllowed(req: Request, env: AppEnvironment): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return env === 'test';                // curl/bot thử chỉ được phép ở môi trường test
  try {
    const o = new URL(origin);
    const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? new URL(req.url).host;
    if (o.host === host) return true;
    return env === 'test' && (o.hostname === 'localhost' || o.hostname === '127.0.0.1');
  } catch { return false; }
}

/** Đọc JSON có giới hạn kích thước, kể cả khi thiếu Content-Length. */
export async function readJson(req: Request, limit: number): Promise<{ ok: true; value: unknown } | { ok: false; status: 400 | 413 }> {
  if (Number(req.headers.get('content-length') ?? '0') > limit) return { ok: false, status: 413 };
  try {
    const reader = req.body?.getReader();
    if (!reader) return { ok: false, status: 400 };
    const decoder = new TextDecoder();
    let text = '', size = 0;
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > limit) { await reader.cancel(); return { ok: false, status: 413 }; }
      text += decoder.decode(chunk.value, { stream: true });
    }
    return { ok: true, value: JSON.parse(text + decoder.decode()) };
  } catch { return { ok: false, status: 400 }; }
}

export const isQuotaError = (err: unknown): boolean => {
  const { code, message } = (err ?? {}) as { code?: number | string; message?: string };
  return code === 8 || code === 'resource-exhausted' || /RESOURCE_EXHAUSTED|quota/i.test(message ?? '');
};

// ---------- bí mật & so sánh hằng thời gian ----------
/** SESSION_SECRET ≥ 32 ký tự. Chỉ khi chạy với Firestore Emulator mới có giá trị dev cố định; nơi khác → null (503). */
export function sessionSecret(): string | null {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  return process.env.FIRESTORE_EMULATOR_HOST ? 'dev-only-secret-for-emulator-0000000000' : null;
}
const hmac = (key: string, data: string): Buffer => createHmac('sha256', key).update(data).digest();

/** So hai chuỗi bí mật bằng HMAC cùng độ dài + timingSafeEqual. */
export function safeEqual(a: string, b: string): boolean {
  const k = 'cmp';
  return timingSafeEqual(hmac(k, a), hmac(k, b));
}

// ---------- cookie ký: base64url(JSON).HMAC ----------
export function signToken(secret: string, payload: object): string {
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${p}.${hmac(secret, `token:${p}`).toString('base64url')}`;
}
export function verifyToken(secret: string, token: string | undefined | null): Record<string, unknown> | null {
  if (!token || token.length > 1024) return null;
  const dot = token.indexOf('.');
  if (dot < 1 || token.indexOf('.', dot + 1) !== -1) return null;
  const p = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1), 'base64url');
  const want = hmac(secret, `token:${p}`);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null;
  try {
    const v = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch { return null; }
}
/** Mã ô lưu trên máy: 16 hex đầu của HMAC(aid). Không suy ngược ra aid. */
export const slotOf = (secret: string, aid: string): string => hmac(secret, `slot:${aid}`).toString('hex').slice(0, 16);
/** Khóa document liên hệ: HMAC của liên hệ đã chuẩn hóa. */
export const contactKey = (secret: string, kind: string, value: string): string => hmac(secret, `contact:${kind}:${value}`).toString('hex');

export function readCookie(req: Request, name: string): string | undefined {
  const raw = req.headers.get('cookie');
  if (!raw) return undefined;
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return undefined;
}
const isHttps = (req: Request): boolean => (req.headers.get('x-forwarded-proto') ?? new URL(req.url).protocol.replace(':', '')) === 'https';
export function cookieHeader(req: Request, name: string, value: string, maxAgeS: number): string {
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.max(0, Math.floor(maxAgeS))}${isHttps(req) ? '; Secure' : ''}`;
}

// ---------- phiên đăng nhập (vku_s) và máy của nhóm (vku_t) ----------
export const SESSION_COOKIE = 'vku_s', TEAM_COOKIE = 'vku_t';
export interface Session { aid: string; res: boolean; int: boolean; exp: number }
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Hạn cookie phiên: 30 ngày, nhưng không quá hết 31/12/2026 (giờ VN). */
export const sessionExpiry = (now: number): number => Math.min(now + 30 * 86400_000, Date.parse('2026-12-31T23:59:59+07:00'));

export function readSession(req: Request, secret: string, now: number): Session | null {
  const v = verifyToken(secret, readCookie(req, SESSION_COOKIE));
  if (!v || typeof v.aid !== 'string' || !UUID_RE.test(v.aid) || typeof v.exp !== 'number' || v.exp <= now) return null;
  return { aid: v.aid, res: v.res === true, int: v.int === true, exp: v.exp };
}
export function isTeamMachine(req: Request, secret: string, now: number): boolean {
  const v = verifyToken(secret, readCookie(req, TEAM_COOKIE));
  return !!v && v.team === 1 && typeof v.exp === 'number' && v.exp > now;
}
export const sessionCookie = (req: Request, secret: string, s: Omit<Session, 'exp'>, now: number): string => {
  const exp = sessionExpiry(now);
  return cookieHeader(req, SESSION_COOKIE, signToken(secret, { aid: s.aid, res: s.res, int: s.int, exp }), (exp - now) / 1000);
};
export const clearSessionCookie = (req: Request): string => cookieHeader(req, SESSION_COOKIE, '', 0);

// ---------- khách đồng ý nghiên cứu (vku_g): chỉ mang mã ngẫu nhiên + bằng chứng đồng ý. KHÔNG phải tài khoản: /api/progress, /api/contact không nhận cookie này. ----------
export const GUEST_COOKIE = 'vku_g';
export interface GuestSession { aid: string; cv: string; at: number; exp: number }
export function readGuestSession(req: Request, secret: string, now: number): GuestSession | null {
  const v = verifyToken(secret, readCookie(req, GUEST_COOKIE));
  if (!v || typeof v.aid !== 'string' || !UUID_RE.test(v.aid) || typeof v.cv !== 'string' || typeof v.at !== 'number' || typeof v.exp !== 'number' || v.exp <= now) return null;
  return { aid: v.aid, cv: v.cv, at: v.at, exp: v.exp };
}
export const guestCookie = (req: Request, secret: string, g: Omit<GuestSession, 'exp'>, now: number): string => {
  const exp = sessionExpiry(now);
  return cookieHeader(req, GUEST_COOKIE, signToken(secret, { aid: g.aid, cv: g.cv, at: g.at, exp }), (exp - now) / 1000);
};
export const clearGuestCookie = (req: Request): string => cookieHeader(req, GUEST_COOKIE, '', 0);
