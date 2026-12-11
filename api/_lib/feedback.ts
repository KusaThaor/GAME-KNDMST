/**
 * POST /api/feedback — phiếu khảo sát. Câu hỏi lấy từ SURVEY (src/config/survey.ts); server kiểm từng đáp án theo định nghĩa đó.
 * Ghi phiếu và bước survey_end / survey_exit cùng một transaction. Phiếu chỉ mang `aid` khi người đó là research.
 * Form lưu Phần A (stage 'a') ngay khi người chơi bấm Tiếp tục, rồi gửi 'ab' với CÙNG attempt_id: phiếu 'a' được cập nhật tại chỗ,
 * phiếu 'ab' không bao giờ bị ghi đè.
 */
import { SURVEY, OPTIONAL_NPS_VERSION, PREVIOUS_VERSION, setOfPlacement, surveyQuestionsOf, surveyVisible, type SurveySet, type SurveyStage } from '../../src/config/survey.js';
import { cleanComment } from '../../shared/comment.js';
import { isUuid, type AppEnvironment } from '../../shared/events.js';
import type { AnswerValue } from '../../shared/api.js';
import { isQuotaError, isTeamMachine, json, originAllowed, readGuestSession, readJson, readSession, sessionSecret, type Deps } from './http.js';
import { applyServerStep } from './people.js';

const BODY_LIMIT = 16384;
const VN_MS = 7 * 3600_000;
/** 00:00 giờ Việt Nam của ngày chứa `t` (giữ đúng ngày VN, không giữ giờ). */
const vnDayStart = (t: number): number => Math.floor((t + VN_MS) / 86400_000) * 86400_000 - VN_MS;

/**
 * Trả đáp án đã làm sạch, hoặc null nếu sai. Mã câu lạ bị bỏ; câu không thuộc bộ phiếu bị bỏ; Phần B bị bỏ khi stage 'a';
 * câu ẩn theo show_if bị bỏ (không phải lỗi). Câu `contact` có mặt → từ chối (Email/Zalo chỉ đi qua /api/contact).
 */
export function validateAnswers(raw: unknown, opts: { set: SurveySet; stage: SurveyStage; env: AppEnvironment; version?: string }): Record<string, AnswerValue> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;
  if (SURVEY.questions.some((q) => q.type === 'contact' && q.id in input)) return null;
  const out: Record<string, AnswerValue> = {};
  for (const q of surveyQuestionsOf(opts.version ?? SURVEY.version, opts.set)) {
    if (q.type === 'contact') continue;
    if (opts.stage === 'a' && q.part === 'b') continue;
    if (opts.stage === 'b' && q.part === 'a') continue;
    if (!surveyVisible(q, out)) continue;
    const v = input[q.id];
    if (v === undefined || v === null || v === '') {
      if (q.required) return null;
      continue;
    }
    switch (q.type) {
      case 'single':
        if (typeof v !== 'string' || !q.options.some((o) => o.id === v)) return null;
        out[q.id] = v; break;
      case 'multi':
        if (!Array.isArray(v) || v.length < 1 || v.length > q.max_choices || new Set(v).size !== v.length
          || !v.every((x) => typeof x === 'string' && q.options.some((o) => o.id === x))) return null;
        if (q.exclusive && v.includes(q.exclusive) && v.length > 1) return null;
        out[q.id] = v as string[]; break;
      case 'scale':
        if (typeof v !== 'number' || !Number.isInteger(v) || v < q.min || v > q.max) return null;
        out[q.id] = v; break;
      case 'number':
        if (typeof v !== 'number' || !Number.isInteger(v) || v < q.min || v > q.max) return null;
        out[q.id] = v; break;
      case 'text': {
        if (typeof v !== 'string' || v.length > q.max_length) return null;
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
  return async function POST(req: Request): Promise<Response> {
    // ctx riêng từng request (các request chạy đồng thời không được dùng chung)
    let ctx: { placement?: unknown; who?: unknown } = {};
    const fail = (status: number, error: string) => {
      if (status >= 400 && status < 500) console.warn('[feedback] reject', { status, error, placement: ctx.placement ?? null, who: ctx.who ?? null });   // không ghi id/cookie/IP/UA/body
      return json(status, { ok: false, error });
    };
    if (req.method !== 'POST') return fail(405, 'method_not_allowed');
    if (!originAllowed(req, deps.environment)) return fail(403, 'origin_not_allowed');
    const body = await readJson(req, BODY_LIMIT);
    if (!body.ok) return fail(body.status, body.status === 413 ? 'body_too_large' : 'bad_json');
    const b = body.value as Record<string, unknown> | null;
    if (b && typeof b === 'object') ctx = { placement: b.placement === 'demo_end' || b.placement === 'exit' || b.placement === 'page1' ? b.placement : undefined, who: b.who === 'account' || b.who === 'guest' ? b.who : undefined };
    if (!b || typeof b !== 'object' || !isUuid(b.attempt_id) || !isUuid(b.tmp) || (b.survey_version !== SURVEY.version && b.survey_version !== PREVIOUS_VERSION && b.survey_version !== OPTIONAL_NPS_VERSION)
      || (b.placement !== 'demo_end' && b.placement !== 'exit' && b.placement !== 'page1') || (b.stage !== 'a' && b.stage !== 'ab' && b.stage !== 'b') || (b.stage === 'b' && b.placement !== 'demo_end')
      || (b.trigger !== 'end' && b.trigger !== 'menu' && b.trigger !== 'return') || (b.placement === 'demo_end' && b.trigger === 'return') || (b.who !== 'account' && b.who !== 'guest')
      || (b.page1_attempt_id !== undefined && (!isUuid(b.page1_attempt_id) || b.carried !== true || b.placement === 'page1'))) return fail(400, 'bad_request');

    const t = now();
    const secret = (deps.secret ?? sessionSecret)();
    const session = secret ? readSession(req, secret, t) : null;
    if (b.who === 'account' && !session) return secret ? fail(401, 'session_required') : fail(503, 'unavailable');
    const guest = b.who === 'guest' && secret ? readGuestSession(req, secret, t) : null;
    const research = (b.who === 'account' && !!session?.res) || !!guest;
    const researchAid = guest?.aid ?? session?.aid ?? '';
    const answers = validateAnswers(b.answers, { set: setOfPlacement(b.placement), stage: b.stage, env: deps.environment, version: b.survey_version });
    if (!answers) return fail(400, 'bad_answers');
    const internal = !!secret && (!!session?.int || isTeamMachine(req, secret, t));
    const carried = b.carried === true && b.placement !== 'page1';
    const page1AttemptId = carried && isUuid(b.page1_attempt_id) ? b.page1_attempt_id.toLowerCase() : undefined;
    const placement = b.placement, stage = b.stage, trigger = b.trigger, who = b.who, attemptId = b.attempt_id.toLowerCase();

    try {
      const out = await deps.store().updatePerson(
        { aid: research ? researchAid : null, tmp: b.tmp.toLowerCase(), who },
        (prev, kind, claim, [old]) => {
          const data: Record<string, unknown> = {
            survey_version: b.survey_version, placement, finished: placement === 'demo_end', kind, stage, trigger, answers, internal,
            created_ms: kind === 'research' ? t : vnDayStart(t),          // phiếu ẩn danh chỉ giữ tới ngày, khỏi nối với giờ để lại liên hệ
            ...(kind === 'research' ? { aid: researchAid } : {}),         // người không research tuyệt đối không có aid
            ...(carried ? { carried: true } : {}),
            ...(page1AttemptId ? { page1_attempt_id: page1AttemptId } : {}),
          };
          const step = () => applyServerStep(prev, placement === 'demo_end' ? 'survey_end' : placement === 'page1' ? 'survey_page1' : 'survey_exit', { kind, internal, now: t, environment: deps.environment });
          if (claim === 'dup') {
            // Chỉ cho tab đang mở bản 12-09: bản đó dùng một mã cho phiếu "thoát" gửi kèm và phiếu cuối game. Từ 12-11 mỗi loại một mã riêng.
            const moved = b.survey_version === OPTIONAL_NPS_VERSION && carried && old?.carried === true && old.placement === 'exit' && placement === 'demo_end';
            const upgrade = !!old && old.stage === 'a' && old.aid === data.aid
              && (moved || (old.placement === placement && (stage === 'ab' || JSON.stringify(old.answers) !== JSON.stringify(answers))));
            const completedPage1 = carried && old?.placement === 'page1' && placement === 'demo_end'
              && stage === 'ab' && old.kind === kind && old.aid === data.aid;
            if (completedPage1) {
              const previous = validateAnswers(old.answers, { set: 'page1', stage: 'ab', env: deps.environment });
              return { doc: step(), writes: [{ col: 'feedback', id: attemptId, data: {
                ...data, internal: internal || old.internal === true, answers: { ...previous, ...answers },
              } }] };
            }
            if (!upgrade) return null;
            const writes = [{ col: 'feedback' as const, id: attemptId, data: { ...data, created_ms: old.created_ms, internal: internal || old.internal === true } }];
            return moved ? { doc: step(), writes } : { writes };
          }
          return { doc: step(), writes: [{ col: 'feedback', id: attemptId, data }] };
        },
        { col: 'feedback', ids: [attemptId] },
      );
      return json(200, { ok: true, duplicate: out.status === 'duplicate' });
    } catch (err) {
      console.error('[feedback] failed', (err as Error).name);
      return fail(isQuotaError(err) ? 429 : 503, 'unavailable');
    }
  };
}
