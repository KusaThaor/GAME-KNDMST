import { LIMITS, validateBatch, type AppEnvironment, type CollectBatch } from '../../shared/events.js';
import { applyTally } from './people.js';
import { isQuotaError, isTeamMachine, json, originAllowed, readGuestSession, readJson, readSession, sessionSecret, type Deps } from './http.js';

/** Document `event_batches` — CHỈ người research mới có. */
export interface StoredBatch {
  batch_id: string;
  aid: string;                        // lấy từ cookie đã ký, không phải do trình duyệt khai
  environment: AppEnvironment;        // do SERVER quyết định, client không tự khai được
  build_version: string;              // client báo
  server_build: string;               // mã commit của function đang chạy
  release_stage: CollectBatch['release_stage'];
  server_received_ms: number;         // Date.now() phía server (UTC)
  first_client_time: string;
  event_count: number;
  dropped_count: number;
  events: CollectBatch['events'];
}

export interface CollectDeps extends Deps { serverBuild: string }

/**
 * POST /api/collect: một transaction đọc `people`, bỏ nếu trùng batch_id, cộng số, ghi;
 * nếu là người research (cookie ký + chưa rút đồng ý) thì ghi thêm event_batches.
 * Người account/guest: event thô bị bỏ, chỉ cộng số đếm vào document theo `tmp`.
 */
export function makeCollectHandler(deps: CollectDeps) {
  const now = deps.now ?? Date.now;
  return async function POST(req: Request): Promise<Response> {
    if (!originAllowed(req, deps.environment)) return json(403, { ok: false, error: 'origin_not_allowed' });
    const body = await readJson(req, LIMITS.maxBodyBytes);
    if (!body.ok) return json(body.status, { ok: false, error: body.status === 413 ? 'body_too_large' : 'bad_json' });

    const v = validateBatch(body.value);
    if (!v.ok || !v.batch) return json(400, { ok: false, error: v.error, dropped: v.dropped.slice(0, 20) });
    const b = v.batch;
    const t = now();

    // Danh tính chỉ lấy từ cookie ký. `who` của trình duyệt chỉ cho biết có đăng nhập hay không.
    const who = b.tally?.who ?? 'account';
    const secret = (deps.secret ?? sessionSecret)();
    const session = secret ? readSession(req, secret, t) : null;
    if (who === 'account' && !session) return secret ? json(401, { ok: false, error: 'session_required' }) : json(503, { ok: false, error: 'unavailable' });
    // Khách đồng ý nghiên cứu: cookie `vku_g` (mã ngẫu nhiên). Cookie không có/hết hạn/đã đổi phiên bản đồng ý → đếm như khách thường.
    const guest = who === 'guest' && secret ? readGuestSession(req, secret, t) : null;
    const research = (who === 'account' && !!session?.res) || !!guest;
    const aid = research ? (guest?.aid ?? session!.aid) : null;
    const internal = !!secret && (!!session?.int || isTeamMachine(req, secret, t));
    const tmp = b.tally?.tmp ?? null;

    let store;
    try { store = deps.store(); } catch (err) {
      console.error('[collect] store not configured', (err as Error).message);
      return json(503, { ok: false, error: 'storage_not_configured' });
    }
    try {
      const out = await store.updatePerson({ aid, tmp, who }, (prev, kind) => {
        if (kind !== 'research' && !b.tally) return null;
        const doc = applyTally(prev, b.tally, { kind, internal, batchId: b.batch_id, now: t, environment: deps.environment, ...(guest ? { consent: { version: guest.cv, at_ms: guest.at } } : {}) });
        if (!doc) return null;
        const keep = kind === 'research' && b.events.length > 0;
        const stored: StoredBatch = {
          batch_id: b.batch_id, aid: aid ?? '', environment: deps.environment, build_version: b.build_version,
          server_build: deps.serverBuild, release_stage: b.release_stage, server_received_ms: t,
          first_client_time: b.events.map((e) => e.client_time).sort()[0] ?? '', event_count: b.events.length,
          dropped_count: v.dropped.length, events: b.events,
        };
        return { doc, writes: keep ? [{ col: 'event_batches', id: b.batch_id, data: stored as unknown as Record<string, unknown> }] : [] };
      });
      return json(200, { ok: true, duplicate: out.status === 'duplicate', accepted: out.status === 'applied' && out.kind === 'research' ? b.events.length : 0, dropped: v.dropped });
    } catch (err) {
      console.error('[collect] write failed', (err as Error).message);
      // Hết hạn mức miễn phí trong ngày (gói Spark) → client giữ lại và gửi lại sau.
      if (isQuotaError(err)) return json(429, { ok: false, error: 'quota_exhausted' });
      return json(502, { ok: false, error: 'write_failed' });
    }
  };
}
