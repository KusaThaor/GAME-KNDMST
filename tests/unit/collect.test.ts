import { describe, expect, it, vi } from 'vitest';
import { validateBatch } from '../../shared/events';
import { makeCollectHandler } from '../../api/_lib/collect';
import { memoryStore } from '../../api/_lib/memory';
import { signToken } from '../../api/_lib/http';

const u = () => crypto.randomUUID();
const ev = (over: Record<string, unknown> = {}) => ({
  event_id: u(), name: 'pipeline_test', client_time: new Date().toISOString(),
  visitor_id: u(), session_id: u(), props: { label: 'hello', n: 1 }, ...over,
});
const batch = (events: unknown[], over: Record<string, unknown> = {}) => ({
  batch_id: u(), build_version: '20261113-abc1234', release_stage: 'prototype', events, ...over,
});

describe('validateBatch', () => {
  it('nhận lô hợp lệ', () => {
    const r = validateBatch(batch([ev(), ev()]));
    expect(r.ok).toBe(true);
    expect(r.batch?.events).toHaveLength(2);
  });

  it('bỏ event có tên người chơi (quyền riêng tư)', () => {
    const r = validateBatch(batch([ev({ props: { player_name: 'An' } }), ev()]));
    expect(r.ok).toBe(true);
    expect(r.batch?.events).toHaveLength(1);
    expect(r.dropped[0].reason).toMatch(/forbidden_key/);
  });

  it('bỏ event lạ, event trùng id trong lô', () => {
    const dup = ev();
    const r = validateBatch(batch([ev({ name: 'hack' }), dup, { ...dup }]));
    expect(r.batch?.events).toHaveLength(1);
    expect(r.dropped.map((d) => d.reason).sort()).toEqual(['duplicate_in_batch', 'unknown_event']);
  });

  it('từ chối cả lô khi sai cấu trúc', () => {
    expect(validateBatch(batch([ev()], { build_version: 'x' })).ok).toBe(false);
    expect(validateBatch(batch([])).ok).toBe(false);
    expect(validateBatch(batch(Array.from({ length: 201 }, () => ev()))).ok).toBe(false);
    expect(validateBatch({}).ok).toBe(false);
  });

  it('chặn chuỗi quá dài và giá trị phức tạp', () => {
    const r = validateBatch(batch([ev({ props: { a: 'x'.repeat(500) } }), ev({ props: { a: { nested: 1 } } }), ev()]));
    expect(r.batch?.events).toHaveLength(1);
  });
});

const SECRET = 'test-secret-'.padEnd(40, 'x');
const T0 = Date.parse('2026-12-06T05:00:00Z');                     // 12:00 ngày 06/12 giờ VN
const AID = crypto.randomUUID();
const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('https://htx.vercel.app/api/collect', {
    method: 'POST', headers: { 'content-type': 'application/json', host: 'htx.vercel.app', ...headers }, body: JSON.stringify(body),
  });
const session = (res: boolean, over: Record<string, unknown> = {}) =>
  `vku_s=${signToken(SECRET, { aid: AID, res, int: false, exp: T0 + 1e9, ...over })}`;
const tally = (over: Record<string, unknown> = {}) => ({
  who: 'account', tmp: u(), sent_at: new Date(T0).toISOString(),
  buckets: [{ t: new Date(T0).toISOString(), steps: ['enter', 'page1'], sec: 30, nd: 1, areas: { 'price.topup': { n: 2, s: 12, u: 1 }, 'bogus.code': { n: 9, s: 9, u: 1 } } }], ...over,
});
const make = (environment: 'test' | 'production' = 'test') => {
  const store = memoryStore();
  return { store, h: makeCollectHandler({ store: () => store, environment, serverBuild: 'abc1234', now: () => T0, secret: () => SECRET }) };
};

describe('POST /api/collect', () => {
  it('research: ghi event_batches kèm aid từ cookie và cộng số vào people[aid]', async () => {
    const { store, h } = make();
    const b = batch([ev(), ev()], { tally: tally() });
    const res = await h(post(b, { origin: 'https://htx.vercel.app', cookie: session(true) }));
    expect(await res.json()).toMatchObject({ ok: true, duplicate: false, accepted: 2 });
    const doc = store.cols.event_batches.get(b.batch_id)!;
    expect(doc).toMatchObject({ aid: AID, environment: 'test', event_count: 2, server_received_ms: T0 });
    const p = store.people.get(AID)!;
    expect(p.kind).toBe('research');
    expect(p.first).toEqual({ enter: '2026-12-06', page1: '2026-12-06' });
    expect(p.areas).toEqual({ 'price.topup': { n: 2, s: 12, u: 1 } });   // mã lạ bị bỏ
  });
  it('gửi lại cùng lô không cộng đôi', async () => {
    const { store, h } = make();
    const b = batch([ev()], { tally: tally() });
    await h(post(b, { cookie: session(true) }));
    const r2 = await h(post(b, { cookie: session(true) }));
    expect(await r2.json()).toMatchObject({ ok: true, duplicate: true, accepted: 0 });
    expect(store.people.get(AID)!.secs['2026-12-06']).toBe(30);
    expect(store.people.get(AID)!.areas['price.topup'].n).toBe(2);
    expect(store.cols.event_batches.size).toBe(1);
  });
  it('account từ chối nghiên cứu: không event thô, không aid, theo tmp', async () => {
    const { store, h } = make();
    const ty = tally();
    const r = await h(post(batch([ev()], { tally: ty }), { cookie: session(false) }));
    expect(await r.json()).toMatchObject({ ok: true, accepted: 0 });
    expect(store.cols.event_batches.size).toBe(0);
    expect(store.people.has(AID)).toBe(false);
    expect(store.people.get(ty.tmp)!.kind).toBe('account');
    expect(JSON.stringify([...store.people.values()])).not.toContain(AID);
  });
  it('who=account mà cookie thiếu / sai / hết hạn → 401 session_required', async () => {
    const { store, h } = make();
    const b = () => batch([], { tally: tally() });
    for (const cookie of [undefined, 'vku_s=abc.def', session(true, { exp: T0 - 1 }), `vku_s=${signToken('khac-'.padEnd(40, 'z'), { aid: AID, res: true, int: false, exp: T0 + 1e9 })}`]) {
      const r = await h(post(b(), cookie ? { cookie } : {}));
      expect(r.status).toBe(401);
      expect(await r.json()).toMatchObject({ error: 'session_required' });
    }
    expect(store.people.size).toBe(0);
  });
  it('guest: cộng theo tmp, bỏ event thô dù trình duyệt gửi kèm', async () => {
    const { store, h } = make();
    const ty = tally({ who: 'guest' });
    const r = await h(post(batch([ev()], { tally: ty }), { cookie: session(true) }));   // cookie research nhưng who=guest → vẫn là guest
    expect(await r.json()).toMatchObject({ ok: true, accepted: 0 });
    expect(store.people.get(ty.tmp)!.kind).toBe('guest');
    expect(store.cols.event_batches.size).toBe(0);
  });
  it('research đã rút đồng ý: bỏ event thô, đếm như account theo tmp', async () => {
    const { store, h } = make();
    store.people.set(AID, { kind: 'research', internal: false, first: {}, secs: {}, pd: {}, areas: {}, paid_contact: [], batches: [], updated_ms: 1, withdrawn: true });
    const ty = tally();
    const r = await h(post(batch([ev()], { tally: ty }), { cookie: session(true) }));
    expect(await r.json()).toMatchObject({ ok: true, accepted: 0 });
    expect(store.cols.event_batches.size).toBe(0);
    expect(store.people.get(AID)!.batches).toEqual([]);
    expect(store.people.get(ty.tmp)!.kind).toBe('account');
  });
  it('máy nhóm hoặc tài khoản internal → people.internal', async () => {
    const { store, h } = make();
    const ty = tally({ who: 'guest' });
    await h(post(batch([], { tally: ty }), { cookie: `vku_t=${signToken(SECRET, { team: 1, exp: T0 + 1e9 })}` }));
    expect(store.people.get(ty.tmp)!.internal).toBe(true);
  });
  it('production chỉ cộng ngày trong kỳ đo; test cộng luôn', async () => {
    const before = tally({ who: 'guest', sent_at: '2026-12-06T05:00:00Z', buckets: [{ t: '2026-12-01T05:00:00Z', steps: ['enter'], sec: 10, nd: 1, areas: {} }] });
    const prod = make('production'), test = make('test');
    const mk = () => batch([], { tally: before });
    // thời điểm server = T0 nhưng bucket cũ hơn 72 giờ bị kẹp về 72 giờ trước (03/12): vẫn ngoài kỳ
    await prod.h(post(mk(), { origin: 'https://htx.vercel.app' }));
    await test.h(post(mk()));
    expect(prod.store.people.get(before.tmp)!.first).toEqual({});
    expect(Object.keys(test.store.people.get(before.tmp)!.first)).toEqual(['enter']);
  });
  it('giữ đúng 30 batch_id gần nhất', async () => {
    const { store, h } = make();
    const ids: string[] = [];
    const ty = tally({ who: 'guest' });
    for (let i = 0; i < 32; i++) { const b = batch([], { tally: ty }); ids.push(b.batch_id); await h(post(b)); }
    expect(store.people.get(ty.tmp)!.batches).toEqual(ids.slice(-30));
  });
  it('tally sai khung → 400', async () => {
    const { h } = make();
    expect((await h(post(batch([], { tally: { who: 'guest', tmp: 'x' } })))).status).toBe(400);
  });
  it('production: chặn yêu cầu không có Origin hoặc từ trang khác', async () => {
    const { h } = make('production');
    const b = () => batch([], { tally: tally({ who: 'guest' }) });
    expect((await h(post(b()))).status).toBe(403);
    expect((await h(post(b(), { origin: 'https://evil.example' }))).status).toBe(403);
    expect((await h(post(b(), { origin: 'https://htx.vercel.app' }))).status).toBe(200);
  });
  it('body quá lớn → 413', async () => {
    const { h } = make();
    const r = await h(post(batch([ev({ props: { a: 'x'.repeat(150) } })], { pad: 'y'.repeat(300_000) })));
    expect(r.status).toBe(413);
  });
  it('chưa cấu hình Firebase → 503 rõ ràng', async () => {
    const h = makeCollectHandler({ store: () => { throw new Error('FIREBASE_SERVICE_ACCOUNT is not set'); }, environment: 'test', serverBuild: 'x', secret: () => SECRET });
    expect((await h(post(batch([], { tally: tally({ who: 'guest' }) })))).status).toBe(503);
  });
  it('hết hạn mức Firestore → 429 để client gửi lại sau', async () => {
    const store = { ...memoryStore(), updatePerson: async () => { throw new Error('8 RESOURCE_EXHAUSTED: Quota exceeded.'); } };
    const h = makeCollectHandler({ store: () => store, environment: 'test', serverBuild: 'x', secret: () => SECRET });
    expect((await h(post(batch([], { tally: tally({ who: 'guest' }) })))).status).toBe(429);
  });
});

describe('POST /api/collect: khách đồng ý nghiên cứu (cookie vku_g)', () => {
  const guestCookie = (over: Record<string, unknown> = {}) => `vku_g=${signToken(SECRET, { aid: AID, cv: 'v-test', at: T0 - 1000, exp: T0 + 1e9, ...over })}`;
  it('who=guest + cookie vku_g hợp lệ → research: event thô, aid ngẫu nhiên, bằng chứng đồng ý', async () => {
    const { store, h } = make();
    const b = batch([ev()], { tally: tally({ who: 'guest' }) });
    const r = await h(post(b, { cookie: guestCookie() }));
    expect(await r.json()).toMatchObject({ ok: true, accepted: 1 });
    expect(store.cols.event_batches.get(b.batch_id)).toMatchObject({ aid: AID });
    const p = store.people.get(AID)!;
    expect(p.kind).toBe('research');
    expect(p.consent).toEqual({ version: 'v-test', at_ms: T0 - 1000 });
  });
  it('không cookie / cookie sai chữ ký / hết hạn → khách thường theo tmp, không event thô', async () => {
    for (const cookie of [undefined, 'vku_g=abc.def', guestCookie({ exp: T0 - 1 }), `vku_g=${signToken('khac-'.padEnd(40, 'z'), { aid: AID, cv: 'v', at: 1, exp: T0 + 1e9 })}`]) {
      const { store, h } = make();
      const ty = tally({ who: 'guest' });
      const r = await h(post(batch([ev()], { tally: ty }), cookie ? { cookie } : {}));
      expect(await r.json()).toMatchObject({ ok: true, accepted: 0 });
      expect(store.people.has(AID)).toBe(false);
      expect(store.people.get(ty.tmp)!.kind).toBe('guest');
      expect(store.cols.event_batches.size).toBe(0);
    }
  });
  it('cookie vku_g không biến who=account thành research, và vku_s không thay được vku_g', async () => {
    const { store, h } = make();
    const r = await h(post(batch([ev()], { tally: tally() }), { cookie: guestCookie() }));   // who=account, chỉ có vku_g
    expect(r.status).toBe(401);
    expect(store.people.size).toBe(0);
  });
});


describe('POST /api/collect: lô chỉ có events (không tally)', () => {
  const guestCookie = () => `vku_g=${signToken(SECRET, { aid: AID, cv: 'v-test', at: T0 - 1000, exp: T0 + 1e9 })}`;
  it('khách có cookie vku_g → 200, lưu event, người ghi kind research', async () => {
    const { store, h } = make();
    const b = batch([ev(), ev()]);
    const r = await h(post(b, { cookie: guestCookie() }));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ ok: true, accepted: 2 });
    expect(store.cols.event_batches.get(b.batch_id)).toMatchObject({ aid: AID, event_count: 2 });
    expect(store.people.get(AID)!.kind).toBe('research');
    expect(store.people.get(AID)!.consent).toEqual({ version: 'v-test', at_ms: T0 - 1000 });
  });
  it('không cookie nào → vẫn 401', async () => {
    const { store, h } = make();
    const r = await h(post(batch([ev()])));
    expect(r.status).toBe(401);
    expect(store.people.size).toBe(0);
  });
  it('account có session → 200 như cũ', async () => {
    const { store, h } = make();
    const b = batch([ev()]);
    const r = await h(post(b, { cookie: session(true) }));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ ok: true, accepted: 1 });
    expect(store.cols.event_batches.has(b.batch_id)).toBe(true);
  });
  it('log reject có status, không lộ cookie hay id người', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const { h } = make();
      const cookie = guestCookie().replace('vku_g=', 'vku_s=') + 'x';
      const r = await h(post(batch([ev()]), { cookie }));
      expect(r.status).toBe(401);
      expect(warn).toHaveBeenCalledTimes(1);
      const text = JSON.stringify(warn.mock.calls[0]);
      expect(text).toContain('[collect] reject');
      expect(warn.mock.calls[0][1]).toMatchObject({ status: 401, error: 'session_required', who: 'account', events: 1, tally: false, build: 'abc1234' });
      expect(text).not.toContain(cookie.split('=')[1]);
      expect(text).not.toContain(AID);
    } finally { warn.mockRestore(); }
  });
});
