/**
 * GET/PUT /api/progress — tiến độ của tài khoản (chuỗi JSON của file lưu), khóa theo aid trong cookie phiên.
 * Không đếm gì, không ghi people/analytics, không log nội dung file lưu.
 */
import { PROGRESS_MAX_BYTES, type ProgressGetResponse, type ProgressPutResponse } from '../../shared/api.js';
import { isQuotaError, json, originAllowed, readJson, readSession, sessionSecret, type Deps } from './http.js';

const failGet = (status: number, error: Extract<ProgressGetResponse, { ok: false }>['error']) => json(status, { ok: false, error } satisfies ProgressGetResponse);
const failPut = (status: number, error: Exclude<Extract<ProgressPutResponse, { ok: false }>['error'], 'conflict'>) => json(status, { ok: false, error } satisfies ProgressPutResponse);

const byteLength = (s: string) => new TextEncoder().encode(s).length;

export function makeProgressHandler(deps: Deps) {
  const now = deps.now ?? Date.now;

  async function GET(req: Request): Promise<Response> {
    if (!originAllowed(req, deps.environment)) return failGet(403, 'origin_not_allowed');
    const secret = (deps.secret ?? sessionSecret)();
    if (!secret) return failGet(503, 'unavailable');
    const session = readSession(req, secret, now());
    if (!session) return failGet(401, 'session_required');
    try {
      const doc = await deps.store().getProgress(session.aid);
      return json(200, { ok: true, save: doc?.save ?? null, rev: doc?.rev ?? 0, updated_at: doc?.updated_at ?? 0 } satisfies ProgressGetResponse);
    } catch (err) {
      console.error('[progress] get failed', (err as Error).name);
      return failGet(isQuotaError(err) ? 429 : 503, 'unavailable');
    }
  }

  async function PUT(req: Request): Promise<Response> {
    if (!originAllowed(req, deps.environment)) return failPut(403, 'origin_not_allowed');
    const secret = (deps.secret ?? sessionSecret)();
    if (!secret) return failPut(503, 'unavailable');
    const t = now();
    const session = readSession(req, secret, t);
    if (!session) return failPut(401, 'session_required');
    const body = await readJson(req, PROGRESS_MAX_BYTES + 1024);
    if (!body.ok) return failPut(body.status, body.status === 413 ? 'too_large' : 'bad_request');
    const b = body.value as Record<string, unknown> | null;
    if (!b || typeof b !== 'object' || typeof b.save !== 'string' || typeof b.base_rev !== 'number' || !Number.isInteger(b.base_rev) || b.base_rev < 0) return failPut(400, 'bad_request');
    if (byteLength(b.save) > PROGRESS_MAX_BYTES) return failPut(413, 'too_large');
    try { JSON.parse(b.save); } catch { return failPut(400, 'bad_request'); }
    try {
      const out = await deps.store().putProgress(session.aid, b.save, b.base_rev, t);
      if (out.status === 'conflict') {
        return json(409, { ok: false, error: 'conflict', save: out.current?.save ?? null, rev: out.current?.rev ?? 0, updated_at: out.current?.updated_at ?? 0 } satisfies ProgressPutResponse);
      }
      return json(200, { ok: true, rev: out.rev, updated_at: out.updated_at } satisfies ProgressPutResponse);
    } catch (err) {
      console.error('[progress] put failed', (err as Error).name);
      return failPut(isQuotaError(err) ? 429 : 503, 'unavailable');
    }
  }

  return { GET, PUT };
}
