/**
 * POST /api/auth — đăng ký, đăng nhập, đăng xuất, "tôi là ai".
 * Mật khẩu băm scrypt (N=2^15, r=8, p=1, 64 byte, salt 16 byte). Cookie `vku_s` ký HMAC-SHA256.
 * Không bao giờ trả `aid` cho trình duyệt: chỉ trả `slot` (HMAC rút gọn).
 */
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { CONSENT_VERSION } from '../../src/config/consent.js';
import { PASSWORD_MAX, PASSWORD_MIN, normalizeUsername, usernameProblem, type AuthError, type AuthResponse } from '../../shared/api.js';
import { vnDay } from '../../shared/metrics.js';
import { clearGuestCookie, clearSessionCookie, guestCookie, isQuotaError, isTeamMachine, json, originAllowed, readGuestSession, readJson, readSession, sessionCookie, sessionSecret, slotOf, type Deps } from './http.js';
import { LOCK_AFTER, LOCK_MS, type Account } from './store.js';

const BODY_LIMIT = 2048;
const PARAMS = { N: 2 ** 15, r: 8, p: 1, len: 64 } as const;
const MAX_PARAMS = { N: 2 ** 16, r: 16, p: 2, len: 128 };      // chặn document sửa tay làm server cạn bộ nhớ

type Params = Account['scrypt'];
export const hashPassword = (password: string, salt: Buffer, p: Params = PARAMS): Promise<Buffer> =>
  new Promise((resolve, reject) => scrypt(password, salt, p.len, { N: p.N, r: p.r, p: p.p, maxmem: 256 * p.N * p.r + (1 << 20) }, (e, k) => (e ? reject(e) : resolve(k))));

/** Băm giả cho tên không tồn tại, để thời gian trả lời như nhau. */
const DUMMY_SALT = Buffer.alloc(16, 7);
const dummyHash = (password: string) => hashPassword(password, DUMMY_SALT).then(() => false);

async function verify(acc: Account, password: string): Promise<boolean> {
  const p = acc.scrypt;
  if (!p || p.N > MAX_PARAMS.N || p.r > MAX_PARAMS.r || p.p > MAX_PARAMS.p || p.len > MAX_PARAMS.len) return dummyHash(password);
  const want = Buffer.from(acc.hash, 'hex');
  const got = await hashPassword(password, Buffer.from(acc.salt, 'hex'), p);
  return got.length === want.length && timingSafeEqual(got, want);
}

const STATUS: Record<AuthError, number> = {
  bad_request: 400, bad_username: 400, bad_password: 400, consent_required: 400, consent_outdated: 400, username_taken: 409,
  wrong_credentials: 401, locked: 429, busy: 503, unavailable: 503, origin_not_allowed: 403,
};
const fail = (error: AuthError, extra: { retry_after_s?: number } = {}) => json(STATUS[error], { ok: false, error, ...extra } satisfies AuthResponse);

export function makeAuthHandler(deps: Deps) {
  const now = deps.now ?? Date.now;
  return async function POST(req: Request): Promise<Response> {
    if (!originAllowed(req, deps.environment)) return fail('origin_not_allowed');
    const secret = (deps.secret ?? sessionSecret)();
    if (!secret) return fail('unavailable');                        // thiếu SESSION_SECRET → 503, không dùng giá trị mặc định
    const body = await readJson(req, BODY_LIMIT);
    if (!body.ok) return body.status === 413 ? json(413, { ok: false, error: 'bad_request' }) : fail('bad_request');
    const b = body.value as Record<string, unknown> | null;
    if (!b || typeof b !== 'object') return fail('bad_request');
    const t = now();
    const ok = (session: { slot: string; research: boolean } | null, cookies: string[] = []) => json(200, { ok: true, session } satisfies AuthResponse, cookies);

    try {
      if (b.action === 'logout') return ok(null, [clearSessionCookie(req), clearGuestCookie(req)]);
      if (b.action === 'guest') {
        // Khách tick ô "theo dõi các bước chơi gắn với mã ngẫu nhiên". Không ghi gì vào Firestore: chỉ ký cookie.
        if (b.consent_version !== CONSENT_VERSION) return fail('consent_outdated');
        if (b.research !== true) return ok(null, [clearGuestCookie(req)]);
        const keep = readGuestSession(req, secret, t);
        const g = keep && keep.cv === CONSENT_VERSION ? keep : { aid: crypto.randomUUID(), cv: CONSENT_VERSION, at: t };
        return ok(null, [guestCookie(req, secret, { aid: g.aid, cv: g.cv, at: g.at }, t)]);
      }
      if (b.action === 'me') {
        const s = readSession(req, secret, t);
        return ok(s ? { slot: slotOf(secret, s.aid), research: s.res } : null);
      }
      if (b.action !== 'signup' && b.action !== 'login') return fail('bad_request');
      if (typeof b.username !== 'string' || typeof b.password !== 'string' || b.password.length > 1024) return fail('bad_request');
      const name = normalizeUsername(b.username);
      const store = deps.store();
      const team = isTeamMachine(req, secret, t);

      if (b.action === 'signup') {
        if (usernameProblem(name)) return fail('bad_username');
        if (b.password.length < PASSWORD_MIN || b.password.length > PASSWORD_MAX) return fail('bad_password');
        const c = b.consent as Record<string, unknown> | undefined;
        if (!c || c.age16 !== true || c.account !== true) return fail('consent_required');
        if (b.consent_version !== CONSENT_VERSION) return fail('consent_outdated');
        const salt = randomBytes(16);
        const hash = await hashPassword(b.password, salt);
        const research = c.research === true;
        const acc: Account = {
          aid: crypto.randomUUID(), hash: hash.toString('hex'), salt: salt.toString('hex'), scrypt: { ...PARAMS }, created_ms: t,
          consent: { version: CONSENT_VERSION, at_ms: t, age16: true, account: true, research },
          internal: team, fails: 0, lock_until_ms: 0,
        };
        if ((await store.createAccount(name, acc, team ? null : vnDay(t))) === 'exists') return fail('username_taken');
        return ok({ slot: slotOf(secret, acc.aid), research }, [sessionCookie(req, secret, { aid: acc.aid, res: research, int: team }, t)]);
      }

      // ----- đăng nhập -----
      // Đặt chỗ lượt thử TRƯỚC khi so mật khẩu (nguyên tử): gửi song song cũng chỉ được tối đa 5 lượt so mỗi lần khóa.
      const acc = usernameProblem(name) ? null : await store.getAccount(name);
      const slot = acc ? await store.reserveAttempt(name, t) : null;
      if (slot?.status === 'locked') return fail('locked', { retry_after_s: slot.retry_after_s });
      if (!acc || slot?.status !== 'ok') { await dummyHash(b.password); return fail('wrong_credentials'); }
      if (!(await verify(acc, b.password))) {
        return slot.fails >= LOCK_AFTER ? fail('locked', { retry_after_s: LOCK_MS / 1000 }) : fail('wrong_credentials');
      }
      await store.clearFails(name);
      return ok({ slot: slotOf(secret, acc.aid), research: acc.consent.research }, [sessionCookie(req, secret, { aid: acc.aid, res: acc.consent.research, int: acc.internal || team }, t)]);
    } catch (err) {
      console.error('[auth] failed', (err as Error).name);          // không ghi message: có thể chứa tên tài khoản
      return fail(isQuotaError(err) ? 'busy' : 'unavailable');
    }
  };
}
