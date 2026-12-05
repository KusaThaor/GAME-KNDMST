/**
 * POST /api/contact — Email/Zalo để báo tin. Chỉ người có cookie tài khoản.
 * Khóa document = HMAC của liên hệ đã chuẩn hóa → cùng liên hệ không tạo hai lần; mỗi tài khoản tối đa 3 liên hệ.
 */
import { CONSENT_VERSION } from '../../src/config/consent.js';
import { normalizeEmail, normalizeZalo, type ContactResponse } from '../../shared/api.js';
import { isUuid } from '../../shared/events.js';
import { PACK_IDS } from '../../shared/packs.js';
import { contactKey, isQuotaError, isTeamMachine, json, originAllowed, readJson, readSession, sessionSecret, type Deps } from './http.js';
import { applyServerStep } from './people.js';

const BODY_LIMIT = 2048;
export const MAX_CONTACTS_PER_ACCOUNT = 3;

const fail = (status: number, error: Extract<ContactResponse, { ok: false }>['error']) => json(status, { ok: false, error } satisfies ContactResponse);

export function makeContactHandler(deps: Deps) {
  const now = deps.now ?? Date.now;
  return async function POST(req: Request): Promise<Response> {
    if (!originAllowed(req, deps.environment)) return fail(403, 'origin_not_allowed');
    const secret = (deps.secret ?? sessionSecret)();
    if (!secret) return fail(503, 'unavailable');
    const t = now();
    const session = readSession(req, secret, t);
    if (!session) return fail(401, 'account_required');
    const body = await readJson(req, BODY_LIMIT);
    if (!body.ok) return fail(body.status, 'bad_request');
    const b = body.value as Record<string, unknown> | null;
    if (!b || typeof b !== 'object' || (b.kind !== 'email' && b.kind !== 'zalo') || typeof b.value !== 'string' || b.value.length > 200
      || typeof b.tmp !== 'string' || !isUuid(b.tmp) || !Array.isArray(b.paid_packs)) return fail(400, 'bad_request');
    if (b.agree !== true) return fail(400, 'agree_required');
    if (b.consent_version !== CONSENT_VERSION) return fail(400, 'bad_request');
    const value = b.kind === 'email' ? normalizeEmail(b.value) : normalizeZalo(b.value);
    if (!value) return fail(400, 'bad_contact');
    const paidPacks = [...new Set(b.paid_packs.filter((p): p is string => typeof p === 'string' && PACK_IDS.includes(p)))];
    const internal = session.int || isTeamMachine(req, secret, t);

    try {
      const key = contactKey(secret, b.kind, value);
      const out = await deps.store().updatePerson(
        { aid: session.res ? session.aid : null, tmp: b.tmp.toLowerCase(), who: 'account' },
        (prev, kind, claim) => ({
          doc: applyServerStep(prev, 'contact', { kind, internal, now: t, environment: deps.environment, paidPacks: kind === 'research' ? [] : paidPacks }),
          writes: claim === 'new' ? [{ col: 'contacts', id: key, data: { kind: b.kind, value, aid: session.aid, consent_version: CONSENT_VERSION, agreed_ms: t, internal } }] : [],
        }),
        { col: 'contacts', id: key, limit: { aid: session.aid, max: MAX_CONTACTS_PER_ACCOUNT } },
      );
      if (out.status === 'limit') return fail(400, 'bad_request');
      return json(200, { ok: true, duplicate: out.claim === 'dup' } satisfies ContactResponse);
    } catch (err) {
      console.error('[contact] failed', (err as Error).name);
      return fail(isQuotaError(err) ? 429 : 503, 'unavailable');
    }
  };
}
