import { describe, expect, it } from 'vitest';
import { CONSENT_VERSION } from '../../src/config/consent';
import { makeContactHandler } from '../../api/_lib/contact';
import { signToken } from '../../api/_lib/http';
import { memoryStore } from '../../api/_lib/memory';

const SECRET = 'test-secret-'.padEnd(40, 'x');
const NOW = Date.parse('2026-12-06T05:00:00Z');
const AID = crypto.randomUUID();
const cookie = (res: boolean) => `vku_s=${signToken(SECRET, { aid: AID, res, int: false, exp: NOW + 1e9 })}`;
const TMP = crypto.randomUUID();
const body = (over: Record<string, unknown> = {}) => ({ kind: 'email', value: 'An@Example.com', agree: true, consent_version: CONSENT_VERSION, tmp: TMP, paid_packs: ['P1', 'ZZ'], ...over });
const post = (b: unknown, headers: Record<string, string> = {}) => new Request('https://htx.test/api/contact', {
  method: 'POST', headers: { 'content-type': 'application/json', host: 'htx.test', origin: 'https://htx.test', ...headers }, body: JSON.stringify(b),
});
const make = () => { const store = memoryStore(); return { store, h: makeContactHandler({ environment: 'test', store: () => store, now: () => NOW, secret: () => SECRET }) }; };

describe('POST /api/contact', () => {
  it('thiếu đồng ý / liên hệ sai bị từ chối', async () => {
    const { store, h } = make();
    expect(await (await h(post(body({ agree: false }), { cookie: cookie(false) }))).json()).toMatchObject({ error: 'agree_required' });
    expect(await (await h(post(body({ value: 'khong-phai-email' }), { cookie: cookie(false) }))).json()).toMatchObject({ error: 'bad_contact' });
    expect(await (await h(post(body({ kind: 'zalo', value: '123' }), { cookie: cookie(false) }))).json()).toMatchObject({ error: 'bad_contact' });
    expect(store.cols.contacts.size).toBe(0);
  });
  it('account (từ chối nghiên cứu): liên hệ có aid, người theo tmp không có aid, ghi gói đã thanh toán', async () => {
    const { store, h } = make();
    const r = await h(post(body(), { cookie: cookie(false) }));
    expect(await r.json()).toEqual({ ok: true, duplicate: false });
    const [doc] = [...store.cols.contacts.values()];
    expect(doc).toMatchObject({ kind: 'email', value: 'an@example.com', aid: AID, consent_version: CONSENT_VERSION, agreed_ms: NOW, internal: false });
    const p = store.people.get(TMP)!;
    expect(p.first.contact).toBe('2026-12-06');
    expect(p.paid_contact).toEqual(['P1']);
    expect(store.people.has(AID)).toBe(false);
    expect(JSON.stringify([...store.people.values()])).not.toContain(AID);
  });
  it('trùng liên hệ → duplicate, không tạo thêm, vẫn tính bước contact', async () => {
    const { store, h } = make();
    await h(post(body(), { cookie: cookie(true) }));
    const r = await h(post(body({ value: ' AN@example.COM ' }), { cookie: cookie(true) }));
    expect(await r.json()).toEqual({ ok: true, duplicate: true });
    expect(store.cols.contacts.size).toBe(1);
    expect(store.people.get(AID)!.first.contact).toBe('2026-12-06');   // research: theo aid
  });
  it('Zalo chuẩn hóa +84; tối đa 4 liên hệ mỗi tài khoản', async () => {
    const { store, h } = make();
    await h(post(body({ kind: 'zalo', value: '+84 912 345 678' }), { cookie: cookie(false) }));
    expect([...store.cols.contacts.values()][0].value).toBe('0912345678');
    await h(post(body(), { cookie: cookie(false) }));
    await h(post(body({ value: 'b@example.com' }), { cookie: cookie(false) }));
    await h(post(body({ value: 'c@example.com' }), { cookie: cookie(false) }));
    const r5 = await h(post(body({ value: 'd@example.com' }), { cookie: cookie(false) }));
    expect(r5.status).toBe(400);
    expect(store.cols.contacts.size).toBe(4);
  });
  it('mọi document trừ contacts/accounts không chứa aid của người từ chối nghiên cứu', async () => {
    const { store, h } = make();
    await h(post(body(), { cookie: cookie(false) }));
    expect(JSON.stringify([...store.people.values()])).not.toContain(AID);
    expect(store.cols.event_batches.size).toBe(0);
  });
});
