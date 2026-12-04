import { describe, expect, it } from 'vitest';
import { cleanComment } from '../../api/feedback';
import { makeFeedbackHandler, validateAnswers } from '../../api/_lib/feedback';
import { signToken } from '../../api/_lib/http';
import { memoryStore } from '../../api/_lib/memory';
import { SURVEY } from '../../src/config/survey';

const SECRET = 'test-secret-'.padEnd(40, 'x');
const NOW = Date.parse('2026-12-06T05:00:00Z');
const AID = crypto.randomUUID();
const cookie = (res: boolean) => `vku_s=${signToken(SECRET, { aid: AID, res, int: false, exp: NOW + 1e9 })}`;
const answers = { nostalgia: 4, play_again: 5, favorite_page: 'd.g06.01', recommend: false, comment: 'Liên hệ bạn@example.com hoặc (+84) 912-345-678.' };
const payload = (over: Record<string, unknown> = {}) => ({
  attempt_id: crypto.randomUUID(), survey_version: SURVEY.version, placement: 'demo_end', who: 'account', tmp: crypto.randomUUID(), answers, ...over,
});
const request = (data: unknown, headers: Record<string, string> = {}) => new Request('http://localhost/api/feedback', { method: 'POST', headers, body: JSON.stringify(data) });
const make = () => { const store = memoryStore(); return { store, h: makeFeedbackHandler({ environment: 'test', store: () => store, now: () => NOW, secret: () => SECRET }) }; };

describe('cleanComment', () => {
  it.each(['a.b+tag@example.org', '0901 234 567', '+84 (901) 234-567', '192.0.2.55', '2001:db8::1', '2001:db8::'])('lọc thông tin liên hệ: %s', (token) => {
    expect(cleanComment('Ổn ' + token)).toBe('Ổn [đã ẩn]');
  });
});

describe('validateAnswers', () => {
  it('nhận đáp án đúng, bỏ mã lạ, lọc chữ tự do', () => {
    const a = validateAnswers({ ...answers, hack: 1 }, true, 'test')!;
    expect(Object.keys(a).sort()).toEqual(['comment', 'favorite_page', 'nostalgia', 'play_again', 'recommend']);
    expect(a.comment).not.toMatch(/example|912/);
  });
  it('bỏ câu text research_only khi không phải research', () => {
    expect(validateAnswers(answers, false, 'test')).not.toHaveProperty('comment');
  });
  it.each([{ nostalgia: 0 }, { play_again: '5' }, { recommend: 'no' }, { favorite_page: 'tự nhập' }, { comment: 'a'.repeat(301) }, { nostalgia: undefined }])('từ chối đáp án sai %j', (patch) => {
    expect(validateAnswers({ ...answers, ...patch }, true, 'test')).toBeNull();
  });
  it('thiếu câu bắt buộc → từ chối, kể cả phiếu gửi lúc thoát', () => {
    expect(validateAnswers({ nostalgia: 3 }, false, 'test')).toBeNull();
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
  it('đã rút đồng ý mà cookie cũ còn ghi research: như người từ chối (không aid, không chữ tự do, giờ chỉ tới ngày)', async () => {
    const { store, h } = make();
    store.people.set(AID, { kind: 'research', internal: false, first: {}, secs: {}, pd: {}, areas: {}, paid_contact: [], batches: [], updated_ms: 1, withdrawn: true });
    const p = payload();
    expect((await h(request(p, { cookie: cookie(true) }))).status).toBe(200);
    const d = store.cols.feedback.get(p.attempt_id)! as Record<string, unknown>;
    expect(d).toMatchObject({ kind: 'account', created_ms: Date.parse('2026-12-06T00:00:00Z') });
    expect(d).not.toHaveProperty('aid');
    expect(d.answers).not.toHaveProperty('comment');
    expect(store.people.get(AID)!.first).toEqual({});
  });
  it('account từ chối nghiên cứu: không aid, không chữ tự do; guest cũng vậy', async () => {
    const { store, h } = make();
    const a = payload({ placement: 'exit' }), g = payload({ who: 'guest' });
    expect((await h(request(a, { cookie: cookie(false) }))).status).toBe(200);
    expect((await h(request(g))).status).toBe(200);
    for (const id of [a.attempt_id, g.attempt_id]) {
      const d = store.cols.feedback.get(id)!;
      expect(d).not.toHaveProperty('aid');
      expect(d.answers).not.toHaveProperty('comment');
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
    expect((await h(request({ ...payload(), pad: 'ế'.repeat(5000) }, { cookie: cookie(true) }))).status).toBe(413);
    expect((await h(request(payload(), { origin: 'https://other.example', cookie: cookie(true) }))).status).toBe(403);
    expect(store.cols.feedback.size).toBe(0);
  });
});
