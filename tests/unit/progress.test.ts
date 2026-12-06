import { describe, expect, it } from 'vitest';
import { makeProgressHandler } from '../../api/_lib/progress';
import { signToken } from '../../api/_lib/http';
import { memoryStore } from '../../api/_lib/memory';
import { PROGRESS_MAX_BYTES } from '../../shared/api';

const SECRET = 'test-secret-'.padEnd(40, 'x');
const NOW = Date.parse('2026-12-07T05:00:00Z');
const AID = crypto.randomUUID();
const cookie = () => `vku_s=${signToken(SECRET, { aid: AID, res: false, int: false, exp: NOW + 1e9 })}`;
const H = { 'content-type': 'application/json', host: 'htx.test', origin: 'https://htx.test' };
const get = (headers: Record<string, string> = {}) => new Request('https://htx.test/api/progress', { method: 'GET', headers: { ...H, ...headers } });
const put = (b: unknown, headers: Record<string, string> = {}) => new Request('https://htx.test/api/progress', {
  method: 'PUT', headers: { ...H, ...headers }, body: typeof b === 'string' ? b : JSON.stringify(b),
});
const make = (secret: string | null = SECRET) => {
  const store = memoryStore();
  return { store, ...makeProgressHandler({ environment: 'test', store: () => store, now: () => NOW, secret: () => secret }) };
};
const SAVE = JSON.stringify({ v: 3, player_name: 'SyncTest' });

describe('/api/progress', () => {
  it('401 khi không có phiên, 503 khi thiếu secret, 403 sai origin', async () => {
    const { GET, PUT } = make();
    expect((await GET(get())).status).toBe(401);
    expect(await (await PUT(put({ save: SAVE, base_rev: 0 }))).json()).toMatchObject({ error: 'session_required' });
    expect((await make(null).GET(get({ cookie: cookie() }))).status).toBe(503);
    expect((await GET(get({ cookie: cookie(), origin: 'https://evil.test' }))).status).toBe(403);
  });
  it('GET rỗng → save null, rev 0', async () => {
    const r = await make().GET(get({ cookie: cookie() }));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, save: null, rev: 0, updated_at: 0 });
  });
  it('PUT ok → rev 1; GET trả đúng; không ghi people/cột nào khác', async () => {
    const { GET, PUT, store } = make();
    const r = await PUT(put({ save: SAVE, base_rev: 0 }, { cookie: cookie() }));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, rev: 1, updated_at: NOW });
    expect(await (await GET(get({ cookie: cookie() }))).json()).toEqual({ ok: true, save: SAVE, rev: 1, updated_at: NOW });
    expect(store.people.size).toBe(0);
    expect(store.daily.size).toBe(0);
  });
  it('PUT base_rev cũ → 409 kèm bản server', async () => {
    const { PUT } = make();
    await PUT(put({ save: SAVE, base_rev: 0 }, { cookie: cookie() }));
    const other = JSON.stringify({ v: 3, player_name: 'B' });
    const r = await PUT(put({ save: other, base_rev: 0 }, { cookie: cookie() }));
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ ok: false, error: 'conflict', save: SAVE, rev: 1, updated_at: NOW });
    expect((await PUT(put({ save: other, base_rev: 1 }, { cookie: cookie() }))).status).toBe(200);
  });
  it('body sai → 400', async () => {
    const { PUT } = make();
    const c = { cookie: cookie() };
    for (const b of [{ save: 5, base_rev: 0 }, { save: SAVE }, { save: SAVE, base_rev: -1 }, { save: SAVE, base_rev: 1.5 }, { save: 'khong-phai-json', base_rev: 0 }, 'not json', null]) {
      const r = await PUT(put(b, c));
      expect(r.status, JSON.stringify(b)).toBe(400);
      expect(await r.json()).toMatchObject({ error: 'bad_request' });
    }
  });
  it('quá lớn → 413 too_large (cả theo content-length lẫn theo save)', async () => {
    const { PUT } = make();
    const big = JSON.stringify({ pad: 'x'.repeat(PROGRESS_MAX_BYTES + 10) });
    const r = await PUT(put({ save: big, base_rev: 0 }, { cookie: cookie() }));
    expect(r.status).toBe(413);
    expect(await r.json()).toMatchObject({ error: 'too_large' });
    const r2 = await PUT(put({ save: SAVE, base_rev: 0, pad: 'x'.repeat(PROGRESS_MAX_BYTES + 2000) }, { cookie: cookie() }));
    expect(r2.status).toBe(413);
  });
});
