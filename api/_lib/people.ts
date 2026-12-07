/**
 * Cộng số đếm vào document `people`. Các hàm ở đây THUẦN (không đụng Firestore) để test được;
 * transaction nằm ở firestore.ts và memory.ts.
 */
import type { AppEnvironment } from '../../shared/events.js';
import { correctedMs, inPeriod, vnDay, type PersonKind, type StepId, type Tally } from '../../shared/metrics.js';
import { MAX_BATCH_IDS, type PersonDoc } from './store.js';

const MAX_DAY_KEYS = 60;                    // chặn document phình ra ở môi trường test (production chỉ có ≤ 10 ngày)

export const newPerson = (kind: PersonKind, internal: boolean, now: number): PersonDoc =>
  ({ kind, internal, first: {}, secs: {}, pd: {}, areas: {}, paid_contact: [], batches: [], updated_ms: now });

/** Production chỉ ghi ngày trong kỳ đo; môi trường test ghi mọi ngày (để thử với ?start=). */
export const inScope = (day: string, env: AppEnvironment): boolean => env === 'test' || inPeriod(day);

const copy = (prev: PersonDoc | undefined, kind: PersonKind, internal: boolean, now: number): PersonDoc => {
  const doc: PersonDoc = prev ? structuredClone(prev) : newPerson(kind, internal, now);
  doc.kind = kind;                          // người rút đồng ý rơi về account: theo lần gửi hiện tại
  doc.internal = doc.internal || internal;
  // Người không research: chỉ giữ tới NGÀY, để không nối được document ẩn danh với liên hệ/tài khoản qua mốc giờ trùng nhau.
  doc.updated_ms = kind === 'research' ? now : Math.floor(now / 86400_000) * 86400_000;
  return doc;
};

/** Ghi bước `step` ở ngày `day` nếu người này chưa có (mỗi người một lần trong cả kỳ). */
const setFirst = (doc: PersonDoc, step: StepId, day: string, env: AppEnvironment): void => {
  if (!doc.first[step] && inScope(day, env)) doc.first[step] = day;
};

export interface TallyCtx { kind: PersonKind; internal: boolean; batchId: string; now: number; environment: AppEnvironment; consent?: { version: string; at_ms: number } }

/** Cộng một lô số đếm. Trả null nếu batch_id đã có trong 30 lô gần nhất (gửi lại) → không ghi gì. */
export function applyTally(prev: PersonDoc | undefined, tally: Tally | undefined, ctx: TallyCtx): PersonDoc | null {
  if (prev?.batches.includes(ctx.batchId)) return null;
  const doc = copy(prev, ctx.kind, ctx.internal, ctx.now);
  if (ctx.consent && ctx.kind === 'research' && !doc.consent) doc.consent = ctx.consent;
  if (!doc.src && tally?.src) doc.src = tally.src;          // nguồn chạm đầu: chỉ ghi lần đầu
  for (const b of tally?.buckets ?? []) {
    const day = vnDay(correctedMs(b.t, tally!.sent_at, ctx.now));
    if (!inScope(day, ctx.environment)) continue;
    for (const s of b.steps) setFirst(doc, s, day, ctx.environment);
    if (b.sec > 0 && (day in doc.secs || Object.keys(doc.secs).length < MAX_DAY_KEYS)) doc.secs[day] = Math.round(((doc.secs[day] ?? 0) + b.sec) * 10) / 10;
    if (b.nd === 1 && (day in doc.pd || Object.keys(doc.pd).length < MAX_DAY_KEYS)) doc.pd[day] = 1;
    for (const [code, d] of Object.entries(b.areas)) {   // mã đã được validateTally lọc theo AREA_CODES
      const a = doc.areas[code] ?? { n: 0, s: 0, u: 0 };
      doc.areas[code] = { n: a.n + d.n, s: Math.round((a.s + d.s) * 10) / 10, u: a.u + d.u };
    }
  }
  doc.batches = [...doc.batches, ctx.batchId].slice(-MAX_BATCH_IDS);
  return doc;
}

/** Bước do server ghi (contact, survey_end, survey_exit) + gói đã bấm thanh toán (chỉ người account cần). */
export function applyServerStep(prev: PersonDoc | undefined, step: StepId, ctx: { kind: PersonKind; internal: boolean; now: number; environment: AppEnvironment; paidPacks?: readonly string[] }): PersonDoc {
  const doc = copy(prev, ctx.kind, ctx.internal, ctx.now);
  setFirst(doc, step, vnDay(ctx.now), ctx.environment);
  if (ctx.paidPacks?.length) doc.paid_contact = [...new Set([...doc.paid_contact, ...ctx.paidPacks])].sort();
  return doc;
}
