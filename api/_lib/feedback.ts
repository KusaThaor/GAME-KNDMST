/**
 * POST /api/feedback — phiếu khảo sát. Câu hỏi lấy từ SURVEY (src/config/survey.ts); server kiểm từng đáp án theo định nghĩa đó.
 * Ghi phiếu và bước survey_end / survey_exit cùng một transaction. Phiếu chỉ mang `aid` khi người đó là research.
 */
import { SURVEY } from '../../src/config/survey.js';
import { RELEASES } from '../../src/content/release.js';
import { cleanComment } from '../../shared/comment.js';
import { isUuid, type AppEnvironment } from '../../shared/events.js';
import type { AnswerValue } from '../../shared/api.js';
import { isQuotaError, isTeamMachine, json, originAllowed, readGuestSession, readJson, readSession, sessionSecret, type Deps } from './http.js';
import { applyServerStep } from './people.js';

const BODY_LIMIT = 4096;

/** Trả đáp án đã làm sạch, hoặc null nếu sai. Mã câu lạ bị bỏ; câu text `research_only` bị bỏ nếu không phải research. */
export function validateAnswers(raw: unknown, research: boolean, env: AppEnvironment): Record<string, AnswerValue> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;
  const out: Record<string, AnswerValue> = {};
  for (const q of SURVEY.questions) {
    const v = input[q.id];
    if (v === undefined || v === null || v === '') {
      if (q.required && !(q.type === 'text' && q.research_only && !research)) return null;
      continue;
    }
    switch (q.type) {
      case 'scale':
        if (typeof v !== 'number' || !Number.isInteger(v) || v < q.min || v > q.max) return null;
        out[q.id] = v; break;
      case 'page':
        if (typeof v !== 'string' || !RELEASES[env].memory_day_ids.includes(v)) return null;
        out[q.id] = v; break;
      case 'yes_no':
        if (typeof v !== 'boolean') return null;
        out[q.id] = v; break;
      case 'single':
        if (typeof v !== 'string' || !q.options.some((o) => o.id === v)) return null;
        out[q.id] = v; break;
      case 'multi':
        if (!Array.isArray(v) || (q.max_choices && v.length > q.max_choices) || new Set(v).size !== v.length
          || !v.every((x) => typeof x === 'string' && q.options.some((o) => o.id === x))) return null;
        out[q.id] = v as string[]; break;
      case 'text': {
        if (typeof v !== 'string' || v.length > q.max_length) return null;
        if (q.research_only && !research) break;               // người từ chối nghiên cứu: bỏ chữ tự do
        const clean = cleanComment(v, q.max_length);
        if (clean) out[q.id] = clean;
        break;
      }
    }
  }
  return out;
}

export function makeFeedbackHandler(deps: Deps) {
  const now = deps.now ?? Date.now;
  const fail = (status: number, error: string) => json(status, { ok: false, error });
  return async function POST(req: Request): Promise<Response> {
    if (req.method !== 'POST') return fail(405, 'method_not_allowed');
    if (!originAllowed(req, deps.environment)) return fail(403, 'origin_not_allowed');
    const body = await readJson(req, BODY_LIMIT);
    if (!body.ok) return fail(body.status, body.status === 413 ? 'body_too_large' : 'bad_json');
    const b = body.value as Record<string, unknown> | null;
    if (!b || typeof b !== 'object' || !isUuid(b.attempt_id) || !isUuid(b.tmp) || b.survey_version !== SURVEY.version
      || (b.placement !== 'demo_end' && b.placement !== 'exit') || (b.who !== 'account' && b.who !== 'guest')) return fail(400, 'bad_request');

    const t = now();
    const secret = (deps.secret ?? sessionSecret)();
    const session = secret ? readSession(req, secret, t) : null;
    if (b.who === 'account' && !session) return secret ? fail(401, 'session_required') : fail(503, 'unavailable');
    const guest = b.who === 'guest' && secret ? readGuestSession(req, secret, t) : null;
    const research = (b.who === 'account' && !!session?.res) || !!guest;
    const researchAid = guest?.aid ?? session?.aid ?? '';
    const answers = validateAnswers(b.answers, research, deps.environment);
    if (!answers) return fail(400, 'bad_answers');
    const internal = !!secret && (!!session?.int || isTeamMachine(req, secret, t));
    const placement = b.placement, who = b.who, attemptId = b.attempt_id.toLowerCase();

    try {
      const out = await deps.store().updatePerson(
        { aid: research ? researchAid : null, tmp: b.tmp.toLowerCase(), who },
        (prev, kind, claim) => {
          if (claim === 'dup') return null;
          // đã rút đồng ý nhưng cookie cũ còn ghi research: bỏ luôn ô góp ý tự do
          const kept = research && kind !== 'research' ? validateAnswers(b.answers, false, deps.environment) ?? {} : answers;
          const doc = applyServerStep(prev, placement === 'demo_end' ? 'survey_end' : 'survey_exit', { kind, internal, now: t, environment: deps.environment });
          const data: Record<string, unknown> = {
            survey_version: SURVEY.version, placement, finished: placement === 'demo_end', kind, answers: kept, internal,
            created_ms: kind === 'research' ? t : Math.floor(t / 86400_000) * 86400_000,   // phiếu ẩn danh chỉ giữ tới ngày, khỏi nối với giờ để lại liên hệ
            ...(kind === 'research' ? { aid: researchAid } : {}),         // người không research tuyệt đối không có aid
          };
          return { doc, writes: [{ col: 'feedback', id: attemptId, data }] };
        },
        { col: 'feedback', id: attemptId },
      );
      return json(200, { ok: true, duplicate: out.status === 'duplicate' });
    } catch (err) {
      console.error('[feedback] failed', (err as Error).name);
      return fail(isQuotaError(err) ? 429 : 503, 'unavailable');
    }
  };
}
