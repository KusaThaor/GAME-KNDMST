import { describe, expect, it } from 'vitest';
import { cleanComment } from '../../api/feedback';
import { makeFeedbackHandler, validateAnswers } from '../../api/_lib/feedback';
import { signToken } from '../../api/_lib/http';
import { memoryStore } from '../../api/_lib/memory';
import { OPTIONAL_NPS_VERSION, PREVIOUS_VERSION, SURVEY, surveyQuestions, surveyQuestionsOf } from '../../src/config/survey';
import { buildStats, buildSurvey } from '../../api/_lib/stats';
import { PRICE_PACKS } from '../../shared/packs';

const SECRET = 'test-secret-'.padEnd(40, 'x');
const NOW = Date.parse('2026-12-06T05:00:00Z');
const AID = crypto.randomUUID();
const cookie = (res: boolean) => `vku_s=${signToken(SECRET, { aid: AID, res, int: false, exp: NOW + 1e9 })}`;
const answers = { notify: 'yes', nostalgia10: 4, recommend: 8, improve: 'Liên hệ bạn@example.com hoặc (+84) 912-345-678.' };
const payload = (over: Record<string, unknown> = {}) => ({
  attempt_id: crypto.randomUUID(), survey_version: SURVEY.version, placement: 'demo_end', stage: 'ab', trigger: 'end', who: 'account', tmp: crypto.randomUUID(), answers, ...over,
});
const request = (data: unknown, headers: Record<string, string> = {}) => new Request('http://localhost/api/feedback', { method: 'POST', headers, body: JSON.stringify(data) });
const make = () => { const store = memoryStore(); return { store, h: makeFeedbackHandler({ environment: 'test', store: () => store, now: () => NOW, secret: () => SECRET }) }; };

describe('cleanComment', () => {
  it.each(['a.b+tag@example.org', '0901 234 567', '+84 (901) 234-567', '192.0.2.55', '2001:db8::1', '2001:db8::'])('lọc thông tin liên hệ: %s', (token) => {
    expect(cleanComment('Ổn ' + token)).toBe('Ổn [đã ẩn]');
  });
});

const V = (raw: unknown, set: 'end' | 'exit' = 'end', stage: 'a' | 'ab' = 'ab') => validateAnswers(raw, { set, stage, env: 'test' });
const base = { notify: 'no', nostalgia10: 3, recommend: 8 };

describe('SURVEY', () => {
  it('giữ nguyên bộ ngày 11/12: vì sao sau liên hệ và chỉ notify bắt buộc', () => {
    expect(SURVEY.version).toBe('mvp-2026-12-11');
    expect(surveyQuestions('page1', 'a').map((q) => q.id)).toEqual(['notify', 'contact', 'notify_reason']);
    expect(SURVEY.questions.filter((q) => q.required).map((q) => q.id)).toEqual(['notify']);
    expect(surveyQuestionsOf(SURVEY.version, 'end').find((q) => q.id === 'recommend')?.required).toBe(false);
    expect(surveyQuestionsOf(PREVIOUS_VERSION, 'end').find((q) => q.id === 'nostalgia')?.required).toBe(true);
  });
  it('nhãn gói khớp giá PRICE_PACKS (P1..P5 + none)', () => {
    const q = SURVEY.questions.find((x) => x.id === 'pack')!;
    if (q.type !== 'single') throw new Error('pack phải là single');
    expect(q.options.map((o) => o.id)).toEqual([...PRICE_PACKS.map((p) => p.id), 'none']);
    for (const p of PRICE_PACKS) {
      const o = q.options.find((x) => x.id === p.id)!;
      expect(o.label).toContain(p.title);
      expect(o.label).toContain(`${String(p.price_vnd).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`);
    }
  });
});

describe('validateAnswers', () => {
  it('nhận đáp án đúng, bỏ mã lạ, che SĐT/email', () => {
    const a = V({ ...answers, hack: 1 })!;
    expect(Object.keys(a).sort()).toEqual(['improve', 'nostalgia10', 'notify', 'recommend']);
    expect(a.improve).not.toMatch(/example|912/);
  });
  it('thiếu notify → null; stage a không cần nostalgia10 và bỏ Phần B', () => {
    expect(V({ nostalgia10: 3 })).toBeNull();
    expect(V({ notify: 'yes', improve: 'x', feelings: 'y' }, 'end', 'a')).toEqual({ notify: 'yes' });
    expect(V({ notify: 'yes' }, 'end', 'ab')).toEqual({ notify: 'yes' });
  });
  it('pack bị bỏ khi pay_intent=free_only, giữ khi sure', () => {
    expect(V({ ...base, pay_intent: 'free_only', pack: 'P1' })).toEqual({ ...base, pay_intent: 'free_only' });
    expect(V({ ...base, pay_intent: 'sure', pack: 'P1' })).toMatchObject({ pack: 'P1' });
  });
  it('multi: tối đa 2, exclusive, trùng, mã lạ', () => {
    expect(V({ ...base, touching: ['story', 'hub', 'album'] })).toBeNull();
    expect(V({ ...base, touching: ['none', 'story'] })).toBeNull();
    expect(V({ ...base, touching: ['story', 'story'] })).toBeNull();
    expect(V({ ...base, touching: [] })).toBeNull();
    expect(V({ ...base, touching: ['none'] })).toMatchObject({ touching: ['none'] });
  });
  it('contact có mặt → null', () => {
    expect(V({ ...base, contact: 'a@b.co' })).toBeNull();
    expect(V({ ...base, contact: '' })).toBeNull();
  });
  it('bộ exit bỏ câu chỉ của end, giữ stop_reason', () => {
    expect(V({ ...base, pay_intent: 'sure', pack: 'P1', feelings: 'x', stop_reason: 'chán' }, 'exit')).toEqual({ notify: 'no', nostalgia10: 3, stop_reason: 'chán' });
  });
  it.each([{ nostalgia10: 0 }, { nostalgia10: 3.5 }, { nostalgia10: '4' }, { notify: 'có' }, { price_ok: '39000' }, { price_ok: 1.5 }, { price_ok: 10_000_001 }, { improve: 'a'.repeat(501) }, { length: 'x' }])('từ chối đáp án sai %j', (patch) => {
    expect(V({ ...base, ...patch })).toBeNull();
  });
  it('mọi câu của bộ end: giá trị hợp lệ đầu tiên được nhận', () => {
    expect(surveyQuestions('end').length).toBeGreaterThan(5);
    expect(V({ ...base, price_ok: 39000, length: 'ok', price_view: 'fair' })).toMatchObject({ price_ok: 39000 });
  });
});

describe('POST /api/feedback', () => {
  it('research: ghi phiếu kèm aid, bước survey_end cùng transaction', async () => {
    const { store, h } = make();
    const p = payload();
    const r = await h(request(p, { cookie: cookie(true) }));
    expect(await r.json()).toEqual({ ok: true, duplicate: false });
    const doc = store.cols.feedback.get(p.attempt_id)!;
    expect(doc).toMatchObject({ survey_version: SURVEY.version, placement: 'demo_end', finished: true, kind: 'research', aid: AID, internal: false, created_ms: NOW });
    expect(store.people.get(AID)!.first.survey_end).toBe('2026-12-06');
  });
  it('lưu stage/trigger; stage a vẫn đếm bước survey_end', async () => {
    const { store, h } = make();
    const p = payload({ stage: 'a', trigger: 'menu', answers: { notify: 'maybe', nostalgia10: 2 } });
    expect((await h(request(p, { cookie: cookie(true) }))).status).toBe(200);
    expect(store.cols.feedback.get(p.attempt_id)).toMatchObject({ stage: 'a', trigger: 'menu', answers: { notify: 'maybe' } });
    expect(store.people.get(AID)!.first.survey_end).toBe('2026-12-06');
  });
  it('từ chối: trigger/stage sai, demo_end + return, thiếu notify, contact', async () => {
    const { store, h } = make();
    const c = { cookie: cookie(true) };
    for (const over of [{ trigger: 'x' }, { stage: 'abc' }, { placement: 'demo_end', trigger: 'return' }, { page1_attempt_id: 'bad', carried: true }, { answers: { nostalgia10: 3 } }, { answers: { ...answers, contact: 'a@b.co' } }, { answers: {} }]) {
      expect((await h(request(payload(over), c))).status).toBe(400);
    }
    expect((await h(request(payload({ placement: 'demo_end', trigger: 'menu' }), c))).status).toBe(200);
    expect((await h(request(payload({ placement: 'exit', trigger: 'return' }), c))).status).toBe(200);
    expect(store.cols.feedback.size).toBe(2);
  });
  it('thang 1–10: nhận 10, từ chối 11; câu Phần B không bắt buộc và recommend không thuộc bộ exit', () => {
    expect(V({ notify: 'no', nostalgia10: 10, recommend: 10 })).toMatchObject({ nostalgia10: 10, recommend: 10 });
    expect(V({ notify: 'no', nostalgia10: 7 })).toMatchObject({ nostalgia10: 7 });
    expect(V({ notify: 'no' })).toEqual({ notify: 'no' });
    expect(V({ ...base, nostalgia10: 11 })).toBeNull();
    expect(V({ ...base, recommend: 11 })).toBeNull();
    expect(V({ ...base, recommend: 7 }, 'exit')).not.toHaveProperty('recommend');
  });
  it('tab mở trước lúc cập nhật (bản 07/12) vẫn gửi được, giữ đúng mã và bản cũ', async () => {
    const { store, h } = make();
    const c = { cookie: cookie(true) };
    const p = payload({ survey_version: PREVIOUS_VERSION, answers: { notify: 'no', nostalgia: 5, recommend: 9 } });
    expect((await h(request(p, c))).status).toBe(200);
    const d = store.cols.feedback.get(p.attempt_id)!;
    expect(d.survey_version).toBe(PREVIOUS_VERSION);
    expect(d.answers).toEqual({ notify: 'no', nostalgia: 5 });
    expect((await h(request(payload({ survey_version: PREVIOUS_VERSION, answers: { notify: 'no', nostalgia: 6 } }), c))).status).toBe(400);
    expect((await h(request(payload({ survey_version: 'mvp-2026-12-01' }), c))).status).toBe(400);
  });
  it('nhận body ~10 KB', async () => {
    const { h } = make();
    const big = 'a '.repeat(250).trim();
    const r = await h(request(payload({ answers: { ...answers, improve: big, feelings: big, notify_reason: big }, pad: 'x'.repeat(9000) }), { cookie: cookie(true) }));
    expect(r.status).toBe(200);
  });
  it('account từ chối nghiên cứu: không aid, chữ tự do bị che; guest cũng vậy', async () => {
    const { store, h } = make();
    const a = payload({ placement: 'exit', trigger: 'menu' }), g = payload({ who: 'guest' });
    expect((await h(request(a, { cookie: cookie(false) }))).status).toBe(200);
    expect((await h(request(g))).status).toBe(200);
    for (const id of [a.attempt_id, g.attempt_id]) {
      const d = store.cols.feedback.get(id)!;
      expect(d).not.toHaveProperty('aid');
      expect(JSON.stringify(d.answers)).not.toMatch(/example|912/);
    }
    expect(store.people.get(a.tmp)!.first.survey_exit).toBe('2026-12-06');
    expect(store.people.get(g.tmp)!.kind).toBe('guest');
    expect(JSON.stringify([...store.people.values()])).not.toContain(AID);
  });
  it('gửi lại cùng attempt_id → duplicate, không ghi đôi', async () => {
    const { store, h } = make();
    const p = payload();
    await h(request(p, { cookie: cookie(true) }));
    expect(await (await h(request(p, { cookie: cookie(true) }))).json()).toEqual({ ok: true, duplicate: true });
    expect(store.cols.feedback.size).toBe(1);
  });
  it('từ chối: sai phiên bản, thiếu cookie account, body lớn, site khác', async () => {
    const { store, h } = make();
    expect((await h(request(payload({ survey_version: 'cu' }), { cookie: cookie(true) }))).status).toBe(400);
    expect((await h(request(payload()))).status).toBe(401);
    expect((await h(request({ ...payload(), pad: 'ế'.repeat(17000) }, { cookie: cookie(true) }))).status).toBe(413);
    expect((await h(request(payload(), { origin: 'https://other.example', cookie: cookie(true) }))).status).toBe(403);
    expect(store.cols.feedback.size).toBe(0);
  });
});

describe('đáp án gửi kèm từ phiếu sau Trang 1', () => {
  const post = async (h: ReturnType<typeof make>['h'], over: Record<string, unknown>) =>
    (await h(request(payload({ who: 'guest', ...over })))).status;
  const kpi = async (store: ReturnType<typeof make>['store']) =>
    buildStats([], {}, NOW, 'test', '2026-12-06', await store.listFeedback()).areas.find((a) => a.code === 'notify.kpi_yes')!.people;

  it('tab bản 12-09: rời game ghi vào "thoát"; chơi hết thì cùng phiếu chuyển sang "cuối game"', async () => {
    const { store, h } = make();
    const attempt_id = crypto.randomUUID();
    const old = { attempt_id, survey_version: OPTIONAL_NPS_VERSION, carried: true };
    expect(await post(h, { ...old, placement: 'exit', stage: 'a', trigger: 'menu', answers: { notify: 'yes' } })).toBe(200);
    expect(await store.listFeedback()).toMatchObject([{ placement: 'exit', carried: true }]);
    expect(await post(h, { ...old, answers: { notify: 'yes', nostalgia10: 7 } })).toBe(200);
    expect(await store.listFeedback()).toMatchObject([{ placement: 'demo_end', stage: 'ab', carried: true }]);
    expect((await store.listPeople()).some((p) => p.first.survey_end)).toBe(true);
  });

  it('ba loại phiếu có mã riêng, phiếu exit/cuối game nối về Trang 1 dù cuối game bỏ qua Phần B', async () => {
    const { store, h } = make();
    const page1Id = crypto.randomUUID(), exitId = crypto.randomUUID(), endId = crypto.randomUUID();
    await post(h, { attempt_id: page1Id, placement: 'page1', answers: { notify: 'yes', notify_reason: 'Vì thích game' } });
    await post(h, { attempt_id: exitId, placement: 'exit', stage: 'a', trigger: 'menu', answers: { notify: 'yes' }, carried: true, page1_attempt_id: page1Id });
    await post(h, { attempt_id: endId, stage: 'a', answers: { notify: 'yes' }, carried: true, page1_attempt_id: page1Id });
    const docs = await store.listFeedback();
    expect(docs).toHaveLength(3);
    expect(new Set(docs.map((d) => d.attempt_id)).size).toBe(3);
    expect(docs.find((d) => d.attempt_id === page1Id)).toMatchObject({ placement: 'page1' });
    expect(docs.find((d) => d.attempt_id === exitId)).toMatchObject({ placement: 'exit', carried: true, page1_attempt_id: page1Id });
    expect(docs.find((d) => d.attempt_id === endId)).toMatchObject({ placement: 'demo_end', stage: 'a', carried: true, page1_attempt_id: page1Id });
    const t = buildSurvey(await store.listFeedback(), NOW, 'test');
    const col = (name: string) => t.columns.indexOf(name);
    const pick = (name: string) => t.rows.slice(0, 3).map((r) => r[col(name)]);
    expect(pick('Mức hoàn thành')).toEqual(['Phiếu ngắn Trang 1', 'Chỉ gửi Phần A / bỏ qua Phần B', 'Chỉ gửi Phần A / bỏ qua Phần B']);
    expect(pick('Số câu Phần B đã trả lời')).toEqual([0, 0, 0]);
    expect(pick('Nguồn câu 1')).toEqual(['Trả lời tại phiếu này', 'Mang từ Trang 1', 'Mang từ Trang 1']);
    const from = col('Đếm phiếu: loại');
    expect(t.rows.slice(0, 3).map((r) => r.slice(from, from + 5))).toEqual([['Sau Trang 1', 1, '—', '—', '—'], ['Thoát / bỏ dở', 1, 0, 1, '—'], ['Cuối game', 1, 0, 1, 0]]);
    expect(t.rows.slice(0, 3).map((r) => r.slice(col('Mã phiếu (attempt_id)'), col('Mã phiếu (attempt_id)') + 4))).toEqual([
      [page1Id, '', 'Không', ''],
      [exitId, '', 'Có', page1Id],
      [endId, '', 'Có', page1Id],
    ]);
    expect(t.rows.every((r) => r.length === t.columns.length)).toBe(true);
  });

  it('phiếu thường không đổi được loại phiếu', async () => {
    const { store, h } = make();
    const attempt_id = crypto.randomUUID();
    await post(h, { attempt_id, placement: 'exit', stage: 'a', trigger: 'menu', answers: { notify: 'yes' } });
    await post(h, { attempt_id, answers: { notify: 'yes', nostalgia10: 7, recommend: 8 } });
    expect(await store.listFeedback()).toMatchObject([{ placement: 'exit' }]);
  });

  it('KPI hứng thú không đếm đôi người ẩn danh', async () => {
    const { store, h } = make();
    const page1 = payload({ who: 'guest', placement: 'page1', stage: 'a', trigger: 'return', answers: { notify: 'yes' } });
    await post(h, page1);
    await post(h, { page1_attempt_id: page1.attempt_id, answers: { notify: 'yes', nostalgia10: 7, recommend: 8 }, carried: true });
    expect(await kpi(store)).toBe(1);
  });

  it('carried ẩn danh không có phiếu A/link vẫn được tính, không bị loại khỏi KPI', async () => {
    const { store, h } = make();
    await post(h, { answers: { notify: 'yes', nostalgia10: 7, recommend: 8 }, carried: true });
    expect(await kpi(store)).toBe(1);
  });
});
