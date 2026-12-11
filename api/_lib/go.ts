/**
 * /api/go:
 *  - GET  ?s=threads|facebook|banbe  → đếm 1 lượt rồi 302 tới /?src=… (rewrite từ /threads, /facebook, /banbe (/story cũ vẫn chạy, tính vào facebook))
 *  - GET  ?s=team&k=…             → đánh dấu máy của nhóm bằng cookie ký `vku_t` (rewrite từ /team)
 *  - POST CounterRequest          → bộ đếm landing / CTA / bảng thông báo / chơi thử
 * Không lưu IP, User-Agent hay cookie vào đâu cả: chỉ cộng số vào document `daily`.
 */
import { COUNTER_IDS, LINK_SOURCES, vnDay, type CounterId, type LandingSrcId, type LinkSource } from '../../shared/metrics.js';
import { TEAM_COOKIE, cookieHeader, isQuotaError, isTeamMachine, json, originAllowed, readJson, safeEqual, sessionSecret, signToken, type Deps } from './http.js';
import type { DailyDoc } from './store.js';

const BODY_LIMIT = 1024;
/** Robot xem trước link (Facebook, Zalo, Telegram…) và crawler nói chung. */
const BOT_RE = /facebookexternalhit|facebot|meta-externalagent|meta-externalfetcher|twitterbot|zalo[\s_-]*(?:bot|crawler|preview)|telegrambot|slackbot|discordbot|whatsapp|linkedinbot|skypeuripreview|(?<!cu)bot\b|crawler|spider|preview|headless|curl|wget|python-requests|go-http-client/i;

export const isRobot = (req: Request): boolean => {
  const ua = req.headers.get('user-agent') ?? '';
  const purpose = `${req.headers.get('sec-purpose') ?? ''} ${req.headers.get('purpose') ?? ''} ${req.headers.get('x-purpose') ?? ''}`;
  return req.method === 'HEAD' || !ua || BOT_RE.test(ua) || /prefetch|prerender/i.test(purpose);
};

const COUNTER_FIELDS: Record<CounterId, [n: keyof DailyDoc, u: keyof DailyDoc]> = {
  landing: ['landing_n', 'landing_u'], cta: ['cta_n', 'cta_u'], notice: ['notice_n', 'notice_u'], consent: ['consent_n', 'consent_u'], signup_open: ['signup_open_n', 'signup_open_u'], guest_start: ['guest_start_n', 'guest_start_u'],
};
const LINK_FIELD: Record<LinkSource, keyof DailyDoc> = { threads: 'click_threads', facebook: 'click_facebook', banbe: 'click_banbe' };

/** Nguồn của một Landing_u: client bỏ trống = vào thẳng (direct); giá trị lạ = unknown. */
const landingSrc = (v: unknown): LandingSrcId =>
  v === undefined || v === 'direct' ? 'direct' : (LINK_SOURCES as readonly string[]).includes(v as string) ? (v as LinkSource) : 'unknown';

const page = (status: number, text: string, cookies: string[] = []): Response => {
  const h = new Headers({ 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  for (const c of cookies) h.append('set-cookie', c);
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Vùng Ký Ức</title><p style="font:20px sans-serif;padding:2rem">${text}</p>`, { status, headers: h });
};

export function makeGoHandler(deps: Deps) {
  const now = deps.now ?? Date.now;
  const teamKey = deps.teamKey ?? (() => process.env.TEAM_KEY || null);
  const secretOf = deps.secret ?? sessionSecret;

  async function GET(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const s = url.searchParams.get('s');
    const t = now();

    if (s === 'team') {
      const want = teamKey(), given = url.searchParams.get('k');
      if (!want || !given || !safeEqual(given, want)) return page(404, 'Không tìm thấy trang.');
      const secret = secretOf();
      if (!secret) return page(503, 'Chưa cấu hình.');
      const cookie = cookieHeader(req, TEAM_COOKIE, signToken(secret, { team: 1, exp: t + 365 * 86400_000 }), 365 * 86400);
      return page(200, 'Máy này đã được đánh dấu là máy của nhóm.', [cookie]);
    }

    if (!s || !(LINK_SOURCES as readonly string[]).includes(s)) return page(404, 'Không tìm thấy trang.');
    const src = s as LinkSource;
    const secret = secretOf();
    // Máy của nhóm: không đếm gì. Robot/prefetch/HEAD: không tính lượt bấm, đếm riêng ở click_robot. Lỗi Firestore thì vẫn chuyển hướng.
    if (!(secret && isTeamMachine(req, secret, t))) {
      const robot = isRobot(req), day = vnDay(t);
      try { await deps.store().bumpDaily(day, robot ? { click_robot: 1 } : { [LINK_FIELD[src]]: 1 }); }
      catch (err) {
        console.error('[go] count failed', (err as Error).name);
        // KHÔNG thử cộng lại lượt bấm (lần đầu có thể đã ghi được) — chỉ đánh dấu là có lỗi.
        if (!robot) {
          try { await deps.store().bumpDaily(day, { click_error: 1 }); }
          catch { console.error('[go] click lost', day, src); }
        }
      }
    }
    return new Response(null, { status: 302, headers: { location: `/?src=${src}`, 'cache-control': 'no-store' } });
  }

  async function POST(req: Request): Promise<Response> {
    if (!originAllowed(req, deps.environment)) return json(403, { ok: false, error: 'origin_not_allowed' });
    const body = await readJson(req, BODY_LIMIT);
    if (!body.ok) return json(body.status, { ok: false, error: 'bad_request' });
    const b = body.value as Record<string, unknown> | null;
    if (!b || typeof b !== 'object' || typeof b.c !== 'string' || !(COUNTER_IDS as readonly string[]).includes(b.c)) return json(400, { ok: false, error: 'bad_request' });
    if (b.request_id !== undefined && (typeof b.request_id !== 'string' || !/^[A-Za-z0-9_-]{16,80}$/.test(b.request_id))) return json(400, { ok: false, error: 'bad_request' });
    const [nField, uField] = COUNTER_FIELDS[b.c as CounterId];
    const t = now();
    const secret = secretOf();
    if (secret && isTeamMachine(req, secret, t)) return json(200, { ok: true });   // máy của nhóm: không đếm
    // Chỉ lượt Landing_u mới: tách theo nguồn; robot / không lưu được cờ chỉ ĐÁNH DẤU thêm, không trừ khỏi landing_u. Cùng một lần ghi.
    const extra: DailyDoc = b.c === 'landing' && b.first === true
      ? { [`landing_u_${landingSrc(b.src)}`]: 1, ...(isRobot(req) ? { landing_u_robot: 1 } : {}), ...(b.nostore === true ? { landing_u_nostore: 1 } : {}) }
      : {};
    try {
      const inc = { [nField]: 1, ...(b.first === true ? { [uField]: 1 } : {}), ...(b.c === 'landing' && b.day_first === true ? { landing_d: 1 } : {}), ...extra };
      if (typeof b.request_id === 'string') await deps.store().bumpDailyOnce(vnDay(t), b.request_id, inc);
      else await deps.store().bumpDaily(vnDay(t), inc);
      return json(200, { ok: true });
    } catch (err) {
      console.error('[go] count failed', (err as Error).name);
      return json(isQuotaError(err) ? 429 : 503, { ok: false, error: 'unavailable' });
    }
  }
  return { GET, HEAD: GET, POST };
}
