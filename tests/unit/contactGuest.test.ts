/** Liên hệ cho cả khách và tài khoản (09/12): hai ô Email/Zalo, một người = một lead. */
import { describe, expect, it } from 'vitest';
import { CONSENT_VERSION } from '../../src/config/consent';
import { makeContactHandler } from '../../api/_lib/contact';
import { signToken } from '../../api/_lib/http';
import { memoryStore } from '../../api/_lib/memory';

const SECRET = 'test-secret-'.padEnd(40, 'x');
const NOW = Date.parse('2026-12-09T05:00:00Z');
const make = () => { const store = memoryStore(); return { store, h: makeContactHandler({ environment: 'test', store: () => store, now: () => NOW, secret: () => SECRET }) }; };
const body = (over: Record<string, unknown> = {}) => ({ who: 'guest', email: 'An@Example.com', zalo: '+84 912 345 678', agree: true, consent_version: CONSENT_VERSION, tmp: crypto.randomUUID(), paid_packs: ['P1'], ...over });
const post = (b: unknown, headers: Record<string, string> = {}) => new Request('https://htx.test/api/contact', {
  method: 'POST', headers: { 'content-type': 'application/json', host: 'htx.test', origin: 'https://htx.test', ...headers }, body: JSON.stringify(b),
});
const leads = (store: ReturnType<typeof memoryStore>) => [...store.people.values()].filter((p) => p.first.contact).length;

describe('POST /api/contact cho khách', () => {
  it('khách gửi cả Email và Zalo: hai document cùng lead, một người, không có aid', async () => {
    const { store, h } = make();
    const b = body();
    expect(await (await h(post(b))).json()).toEqual({ ok: true, duplicate: false });
    const docs = [...store.cols.contacts.values()];
    expect(docs.map((d) => d.value).sort()).toEqual(['0912345678', 'an@example.com']);
    expect(new Set(docs.map((d) => d.lead)).size).toBe(1);
    expect(docs.every((d) => d.who === 'guest' && !('aid' in d))).toBe(true);
    expect(leads(store)).toBe(1);
    expect(store.people.get(b.tmp)!.kind).toBe('guest');
  });
  it('gửi một trong hai ô cũng được; không có ô nào, thiếu đồng ý hoặc sai định dạng bị từ chối', async () => {
    const { store, h } = make();
    expect((await h(post(body({ zalo: '' })))).status).toBe(200);
    expect(await (await h(post(body({ email: '', zalo: '' })))).json()).toMatchObject({ error: 'bad_request' });
    expect(await (await h(post(body({ agree: false })))).json()).toMatchObject({ error: 'agree_required' });
    expect(await (await h(post(body({ email: 'x@', zalo: '0912345678' })))).json()).toMatchObject({ error: 'bad_contact' });
    expect(await (await h(post(body({ email: 'ok@b.vn', zalo: '123' })))).json()).toMatchObject({ error: 'bad_contact' });
    expect(store.cols.contacts.size).toBe(1);
  });
  it('gửi lại cùng liên hệ (kể cả tab khác) không thêm lead; thêm ô mới cho liên hệ cũ cũng không', async () => {
    const { store, h } = make();
    await h(post(body({ zalo: '' })));
    expect(await (await h(post(body({ zalo: '' })))).json()).toEqual({ ok: true, duplicate: true });
    await h(post(body()));                                        // email cũ + zalo mới, tmp mới
    expect(store.cols.contacts.size).toBe(2);
    expect(leads(store)).toBe(1);
    expect(new Set([...store.cols.contacts.values()].map((d) => d.lead)).size).toBe(1);
  });
  it('chống spam: tối đa 4 liên hệ mỗi lần chơi; quá nhiều yêu cầu từ một địa chỉ bị 429', async () => {
    const { store, h } = make();
    const tmp = crypto.randomUUID();
    await h(post(body({ tmp })));
    await h(post(body({ tmp, email: 'b@b.vn', zalo: '0912345679' })));
    expect((await h(post(body({ tmp, email: 'c@b.vn', zalo: '' })))).status).toBe(400);
    expect(store.cols.contacts.size).toBe(4);
    const ip = { 'x-forwarded-for': '203.0.113.9' };
    const codes: number[] = [];
    for (let i = 0; i < 22; i++) codes.push((await h(post(body({ email: `n${i}@b.vn`, zalo: '' }), ip))).status);
    expect(codes.filter((c) => c === 429).length).toBe(2);
    expect(JSON.stringify([...store.cols.contacts.values(), ...store.people.values()])).not.toContain('203.0.113.9');
  });
  it('tài khoản vẫn gắn aid; yêu cầu kiểu cũ (kind/value) của trang đang mở vẫn nhận', async () => {
    const { store, h } = make();
    const aid = crypto.randomUUID();
    const cookie = `vku_s=${signToken(SECRET, { aid, res: false, int: false, exp: NOW + 1e9 })}`;
    const old = { kind: 'email', value: 'cu@b.vn', agree: true, consent_version: CONSENT_VERSION, tmp: crypto.randomUUID(), paid_packs: [] };
    expect((await h(post(old, { cookie }))).status).toBe(200);
    expect([...store.cols.contacts.values()][0]).toMatchObject({ aid, who: 'account', value: 'cu@b.vn' });
  });
});
