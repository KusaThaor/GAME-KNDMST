import { describe, expect, it } from 'vitest';
import { makeGoHandler } from '../../api/_lib/go';
import { signToken } from '../../api/_lib/http';
import { memoryStore } from '../../api/_lib/memory';

const SECRET = 'test-secret-'.padEnd(40, 'x');
// 00:30 ngày 07/12 giờ VN = 17:30 ngày 06/12 UTC
const NOW = Date.parse('2026-12-06T17:30:00Z');
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile Safari/604.1';
const make = (store = memoryStore(), environment: 'test' | 'production' = 'test') =>
  ({ store, h: makeGoHandler({ environment, store: () => store, now: () => NOW, secret: () => SECRET, teamKey: () => 'khoa-nhom' }) });
const get = (s: string, headers: Record<string, string> = { 'user-agent': UA }, method = 'GET', extra = '') =>
  new Request(`https://htx.test/api/go?s=${s}${extra}`, { method, headers });
const post = (body: unknown, headers: Record<string, string> = {}) => new Request('https://htx.test/api/go', {
  method: 'POST', headers: { 'content-type': 'application/json', host: 'htx.test', origin: 'https://htx.test', ...headers }, body: JSON.stringify(body),
});

describe('GET /api/go', () => {
  it('đếm 1 lượt theo ngày VN (qua nửa đêm) rồi chuyển hướng 302', async () => {
    const { store, h } = make();
    const r = await h.GET(get('threads'));
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('/?src=threads');
    expect(store.daily.get('2026-12-07')).toEqual({ click_threads: 1 });
    expect(store.daily.has('2026-12-06')).toBe(false);
  });
  it('robot xem trước, prefetch, HEAD, thiếu User-Agent không được đếm nhưng vẫn chuyển hướng', async () => {
    const { store, h } = make();
    const bots = ['facebookexternalhit/1.1', 'Facebot', 'meta-externalagent/1.1', 'Twitterbot/1.0', 'Mozilla/5.0 (compatible; ZaloBot/1.0)',
      'TelegramBot (like TwitterBot)', 'Slackbot-LinkExpanding 1.0', 'Discordbot/2.0', 'WhatsApp/2.23', 'Googlebot/2.1', 'SomeCrawler/1', 'x-spider'];
    for (const ua of bots) expect((await h.GET(get('facebook', { 'user-agent': ua }))).status).toBe(302);
    expect((await h.GET(get('facebook', { 'user-agent': UA, 'sec-purpose': 'prefetch' }))).status).toBe(302);
    expect((await h.HEAD(get('facebook', { 'user-agent': UA }, 'HEAD'))).status).toBe(302);
    expect((await h.GET(get('facebook', {}))).status).toBe(302);
    expect(store.daily.get('2026-12-07')).toEqual({ click_robot: bots.length + 3 });   // đếm riêng, không vào lượt bấm
    await h.GET(get('facebook'));
    expect(store.daily.get('2026-12-07')).toEqual({ click_robot: bots.length + 3, click_facebook: 1 });
  });
  it('máy nhóm (vku_t) không được đếm', async () => {
    const { store, h } = make();
    await h.GET(get('banbe', { 'user-agent': UA, cookie: `vku_t=${signToken(SECRET, { team: 1, exp: NOW + 1e9 })}` }));
    expect(store.daily.size).toBe(0);
  });
  it('lỗi Firestore vẫn chuyển hướng', async () => {
    const store = { ...memoryStore(), bumpDaily: async () => { throw new Error('boom'); } };
    const r = await makeGoHandler({ environment: 'test', store: () => store, now: () => NOW, secret: () => SECRET }).GET(get('threads'));
    expect(r.status).toBe(302);
  });
  it('kênh lạ → 404', async () => {
    expect((await make().h.GET(get('hack'))).status).toBe(404);
  });
  it('/team: đúng khóa → cookie vku_t ký + trang chữ; sai/thiếu → 404', async () => {
    const { h } = make();
    const ok = await h.GET(get('team', { 'user-agent': UA }, 'GET', '&k=khoa-nhom'));
    expect(ok.status).toBe(200);
    expect(await ok.text()).toContain('Máy này đã được đánh dấu là máy của nhóm');
    expect(ok.headers.getSetCookie()[0]).toMatch(/^vku_t=.+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=31536000/);
    expect((await h.GET(get('team', { 'user-agent': UA }, 'GET', '&k=sai'))).status).toBe(404);
    expect((await h.GET(get('team'))).status).toBe(404);
    expect((await makeGoHandler({ environment: 'test', store: () => memoryStore(), teamKey: () => null, secret: () => SECRET }).GET(get('team', {}, 'GET', '&k='))).status).toBe(404);
  });
});

describe('POST /api/go', () => {
  it('cộng _n, và _u khi first', async () => {
    const { store, h } = make();
    await h.POST(post({ c: 'landing', first: true }));
    await h.POST(post({ c: 'landing', first: false }));
    await h.POST(post({ c: 'guest_start', first: true }));
    // post() không gửi User-Agent → đánh dấu thêm landing_u_robot, landing_u vẫn tính
    expect(store.daily.get('2026-12-07')).toEqual({ landing_n: 2, landing_u: 1, landing_u_direct: 1, landing_u_robot: 1, guest_start_n: 1, guest_start_u: 1 });
  });
  it('mã lạ → 400; production thiếu Origin → 403; máy nhóm không đếm', async () => {
    const { store, h } = make(undefined, 'production');
    expect((await h.POST(post({ c: 'x', first: true }))).status).toBe(400);
    expect((await h.POST(post({ c: 'cta', first: true }, { origin: '' }))).status).toBe(403);
    await h.POST(post({ c: 'cta', first: true }, { cookie: `vku_t=${signToken(SECRET, { team: 1, exp: NOW + 1e9 })}` }));
    expect(store.daily.size).toBe(0);
  });
  it('request_id lặp lại chỉ tăng bộ đếm một lần; request_id sai định dạng bị từ chối', async () => {
    const { store, h } = make();
    const body = { c: 'landing', first: true, day_first: true, request_id: '12345678-1234-4234-8234-123456789abc' };
    const retries = await Promise.all([h.POST(post(body)), h.POST(post(body))]);
    expect(retries.map((r) => r.status)).toEqual([200, 200]);
    expect((await h.POST(post({ ...body, request_id: 'bad' }))).status).toBe(400);
    expect(store.daily.get('2026-12-07')).toEqual({ landing_n: 1, landing_u: 1, landing_d: 1, landing_u_direct: 1, landing_u_robot: 1 });
  });
});
