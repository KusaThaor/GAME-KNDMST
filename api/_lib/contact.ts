/**
 * POST /api/contact — Email/Zalo để báo tin, cho cả tài khoản và khách. Hoàn toàn tự nguyện, phải tick đồng ý.
 * Mỗi liên hệ một document, khóa = HMAC của liên hệ đã chuẩn hóa → cùng liên hệ không tạo hai lần.
 * Email và Zalo của một người chung mã `lead`; bước `contact` chỉ tính khi CHƯA liên hệ nào trong đó tồn tại → một người = một lead.
 * Khách không có `aid` trong document liên hệ (không nối được sang dữ liệu chơi).
 * Chống spam cho khách: tối đa 4 liên hệ mỗi lần chơi, trần theo ngày, và giới hạn tần suất theo địa chỉ giữ TRONG BỘ NHỚ (không lưu, không ghi log).
 */
import { randomUUID } from 'node:crypto';
import { CONSENT_VERSION } from '../../src/config/consent.js';
import { normalizeEmail, normalizeZalo, type ContactKind, type ContactResponse } from '../../shared/api.js';
import { isUuid } from '../../shared/events.js';
import { vnDay } from '../../shared/metrics.js';
import { PACK_IDS } from '../../shared/packs.js';
import { contactKey, isQuotaError, isTeamMachine, json, originAllowed, readGuestSession, readJson, readSession, sessionSecret, type Deps } from './http.js';
import { applyServerStep } from './people.js';

const BODY_LIMIT = 2048;
export const MAX_CONTACTS_PER_PERSON = 4;
export const MAX_GUEST_CONTACTS_PER_DAY = 300;
const RATE_MAX = 20, RATE_WINDOW_MS = 10 * 60_000;

const fail = (status: number, error: Extract<ContactResponse, { ok: false }>['error']) => json(status, { ok: false, error } satisfies ContactResponse);

/** Các ô đã điền. Nhận cả kiểu cũ `{ kind, value }` của trang đang mở từ trước lúc cập nhật. null = sai khung. */
function entriesOf(b: Record<string, unknown>): { kind: ContactKind; raw: string }[] | null {
  const list: { kind: ContactKind; raw: unknown }[] = b.kind === 'email' || b.kind === 'zalo'
    ? [{ kind: b.kind, raw: b.value }]
    : [{ kind: 'email', raw: b.email }, { kind: 'zalo', raw: b.zalo }];
  const out: { kind: ContactKind; raw: string }[] = [];
  for (const e of list) {
    if (e.raw === undefined || e.raw === '') continue;
    if (typeof e.raw !== 'string' || e.raw.length > 200) return null;
    if (e.raw.trim()) out.push({ kind: e.kind, raw: e.raw });
  }
  return out.length ? out : null;
}

export function makeContactHandler(deps: Deps) {
  const now = deps.now ?? Date.now;
  const recent = new Map<string, number[]>();
  const tooMany = (req: Request, t: number): boolean => {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim();
    if (!ip) return false;
    if (recent.size > 5000) recent.clear();
    const hits = (recent.get(ip) ?? []).filter((x) => t - x < RATE_WINDOW_MS);
    if (hits.length >= RATE_MAX) return true;
    recent.set(ip, [...hits, t]);
    return false;
  };

  return async function POST(req: Request): Promise<Response> {
    if (!originAllowed(req, deps.environment)) return fail(403, 'origin_not_allowed');
    const secret = (deps.secret ?? sessionSecret)();
    if (!secret) return fail(503, 'unavailable');
    const t = now();
    const body = await readJson(req, BODY_LIMIT);
    if (!body.ok) return fail(body.status, 'bad_request');
    const b = body.value as Record<string, unknown> | null;
    if (!b || typeof b !== 'object' || typeof b.tmp !== 'string' || !isUuid(b.tmp) || !Array.isArray(b.paid_packs)) return fail(400, 'bad_request');
    const entries = entriesOf(b);
    if (!entries) return fail(400, 'bad_request');
    if (b.agree !== true) return fail(400, 'agree_required');
    if (b.consent_version !== CONSENT_VERSION) return fail(400, 'bad_request');
    const values: { kind: ContactKind; value: string }[] = [];
    for (const e of entries) {
      const value = e.kind === 'email' ? normalizeEmail(e.raw) : normalizeZalo(e.raw);
      if (!value) return fail(400, 'bad_contact');
      values.push({ kind: e.kind, value });
    }

    const session = b.who === 'guest' ? null : readSession(req, secret, t);
    const guest = session ? null : readGuestSession(req, secret, t);
    if (!session && tooMany(req, t)) return fail(429, 'rate_limited');
    const tmp = b.tmp.toLowerCase();
    const who = session ? 'account' as const : 'guest' as const;
    const paidPacks = [...new Set(b.paid_packs.filter((p): p is string => typeof p === 'string' && PACK_IDS.includes(p)))];
    const internal = !!session?.int || isTeamMachine(req, secret, t);
    const ids = values.map((v) => contactKey(secret, v.kind, v.value));
    const owner = contactKey(secret, 'owner', tmp), gday = vnDay(t);

    try {
      const out = await deps.store().updatePerson(
        { aid: session ? (session.res ? session.aid : null) : guest?.aid ?? null, tmp, who },
        (prev, kind, claim, existing) => {
          if (claim === 'dup') return null;
          const seen = existing.find((d) => !!d);
          const lead = typeof seen?.lead === 'string' ? seen.lead : randomUUID();
          return {
            // đã có một liên hệ của người này từ trước → lead đã được tính, không tính thêm
            ...(seen ? {} : { doc: applyServerStep(prev, 'contact', { kind, internal, now: t, environment: deps.environment, paidPacks: kind === 'research' ? [] : paidPacks }) }),
            writes: values.flatMap((v, i) => existing[i] ? [] : [{
              col: 'contacts' as const, id: ids[i],
              data: { kind: v.kind, value: v.value, who, lead, consent_version: CONSENT_VERSION, agreed_ms: t, internal, ...(session ? { aid: session.aid } : { owner, gday }) },
            }]),
          };
        },
        {
          col: 'contacts', ids,
          limits: session
            ? [{ field: 'aid', value: session.aid, max: MAX_CONTACTS_PER_PERSON }]
            : [{ field: 'owner', value: owner, max: MAX_CONTACTS_PER_PERSON }, { field: 'gday', value: gday, max: MAX_GUEST_CONTACTS_PER_DAY }],
        },
      );
      if (out.status === 'limit') return fail(400, 'bad_request');
      return json(200, { ok: true, duplicate: out.status === 'duplicate' } satisfies ContactResponse);
    } catch (err) {
      console.error('[contact] failed', (err as Error).name);
      return fail(isQuotaError(err) ? 429 : 503, 'unavailable');
    }
  };
}
