import { describe, expect, it } from 'vitest';
import { CONSENT_VERSION } from '../../src/config/consent';
import { makeAuthHandler } from '../../api/_lib/auth';
import { signToken } from '../../api/_lib/http';
import { memoryStore } from '../../api/_lib/memory';

const SECRET = 'test-secret-'.padEnd(40, 'x');
const T0 = Date.parse('2026-12-06T05:00:00Z');
const post = (body: unknown, headers: Record<string, string> = {}) => new Request('https://htx.test/api/auth', {
  method: 'POST', headers: { 'content-type': 'application/json', host: 'htx.test', origin: 'https://htx.test', ...headers }, body: JSON.stringify(body),
});
const signup = (username = 'minh_an', research = true) => ({
  action: 'signup', username, password: 'mat-khau-dai-123', consent_version: CONSENT_VERSION, consent: { age16: true, account: true, research },
});
const cookieOf = (r: Response) => r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
function setup(over: { now?: () => number; secret?: () => string | null; environment?: 'test' | 'production' } = {}) {
  const store = memoryStore();
  const now = over.now ?? (() => T0);
  const h = makeAuthHandler({ environment: over.environment ?? 'test', store: () => store, now, secret: over.secret ?? (() => SECRET) });
  return { store, h };
}

describe('POST /api/auth: đăng ký', () => {
  it('tạo tài khoản, đặt cookie HttpOnly, không trả aid cho trình duyệt', async () => {
    const { store, h } = setup();
    const r = await h(post(signup()));
    const body = await r.json();
    expect(r.status).toBe(200);
    expect(body).toMatchObject({ ok: true, session: { research: true } });
    expect(body.session.slot).toMatch(/^[0-9a-f]{16}$/);
    const acc = store.accounts.get('minh_an')!;
    expect(JSON.stringify(body)).not.toContain(acc.aid);
    const cookie = r.headers.getSetCookie()[0];
    expect(cookie).toMatch(/^vku_s=.+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=\d+/);
    expect(cookie).toContain('Secure');                              // https
    expect(acc.hash).not.toContain('mat-khau');
    expect(acc.scrypt).toEqual({ N: 32768, r: 8, p: 1, len: 64 });
    expect(Buffer.from(acc.salt, 'hex')).toHaveLength(16);
    expect(store.daily.get('2026-12-06')?.signup_n).toBe(1);
  });
  it('trùng tên, sai định dạng, mật khẩu ngắn, thiếu đồng ý, phiên bản cũ', async () => {
    const { h } = setup();
    expect((await h(post(signup()))).status).toBe(200);
    expect(await (await h(post(signup('MINH_AN')))).json()).toMatchObject({ error: 'username_taken' });   // chuẩn hóa chữ hoa
    expect(await (await h(post(signup('a b')))).json()).toMatchObject({ error: 'bad_username' });
    expect(await (await h(post(signup('0912345678')))).json()).toMatchObject({ error: 'bad_username' });
    expect(await (await h(post({ ...signup('abc_1'), password: 'ngan' }))).json()).toMatchObject({ error: 'bad_password' });
    expect(await (await h(post({ ...signup('abc_2'), consent: { age16: false, account: true, research: true } }))).json()).toMatchObject({ error: 'consent_required' });
    expect(await (await h(post({ ...signup('abc_3'), consent_version: 'cu' }))).json()).toMatchObject({ error: 'consent_outdated' });
  });
  it('người không đồng ý nghiên cứu: cookie res=false', async () => {
    const { h } = setup();
    const r = await h(post(signup('khong_nc', false)));
    expect((await r.json()).session.research).toBe(false);
    const me = await h(post({ action: 'me' }, { cookie: cookieOf(r) }));
    expect((await me.json()).session.research).toBe(false);
  });
});

describe('POST /api/auth: đăng nhập, khóa, cookie', () => {
  it('đúng mật khẩu → me trả đúng slot; đăng xuất xóa cookie', async () => {
    const { h } = setup();
    const s = await (await h(post(signup()))).json();
    const l = await h(post({ action: 'login', username: ' Minh_An ', password: 'mat-khau-dai-123' }));
    expect(l.status).toBe(200);
    const me = await (await h(post({ action: 'me' }, { cookie: cookieOf(l) }))).json();
    expect(me.session.slot).toBe(s.session.slot);
    const out = await h(post({ action: 'logout' }));
    expect(out.headers.getSetCookie()[0]).toMatch(/^vku_s=; .*Max-Age=0/);
  });
  it('tên không tồn tại và sai mật khẩu cùng một lỗi', async () => {
    const { h } = setup();
    await h(post(signup()));
    const a = await h(post({ action: 'login', username: 'minh_an', password: 'sai-mat-khau-1' }));
    const b = await h(post({ action: 'login', username: 'khong_co', password: 'sai-mat-khau-1' }));
    expect(a.status).toBe(401); expect(b.status).toBe(401);
    expect(await a.json()).toEqual(await b.json());
    expect(a.headers.getSetCookie()).toHaveLength(0);
  });
  it('sai 5 lần liên tiếp → khóa 15 phút, hết hạn thì mở lại, đúng thì xóa bộ đếm', async () => {
    let t = T0;
    const { h, store } = setup({ now: () => t });
    await h(post(signup()));
    const bad = () => h(post({ action: 'login', username: 'minh_an', password: 'sai-mat-khau-1' }));
    for (let i = 0; i < 3; i++) expect((await bad()).status).toBe(401);
    expect((await h(post({ action: 'login', username: 'minh_an', password: 'mat-khau-dai-123' }))).status).toBe(200);   // đúng → xóa đếm
    expect(store.accounts.get('minh_an')!.fails).toBe(0);
    for (let i = 0; i < 4; i++) expect((await bad()).status).toBe(401);
    const fifth = await bad();
    expect(fifth.status).toBe(429);
    expect(await fifth.json()).toMatchObject({ error: 'locked', retry_after_s: 900 });
    const locked = await h(post({ action: 'login', username: 'minh_an', password: 'mat-khau-dai-123' }));   // đúng mật khẩu cũng bị khóa
    expect(locked.status).toBe(429);
    t += 15 * 60_000 + 1000;
    expect((await h(post({ action: 'login', username: 'minh_an', password: 'mat-khau-dai-123' }))).status).toBe(200);
  });
  it('gửi song song 12 lần sai không lách được: chỉ 5 lượt được so mật khẩu', async () => {
    const { h, store } = setup();
    await h(post(signup()));
    const rs = await Promise.all(Array.from({ length: 12 }, () => h(post({ action: 'login', username: 'minh_an', password: 'sai-mat-khau-1' }))));
    const codes = rs.map((r) => r.status);
    expect(codes.filter((c) => c === 401)).toHaveLength(4);   // lượt 1–4: sai; lượt 5 đã trả locked
    expect(codes.filter((c) => c === 429)).toHaveLength(8);
    expect(store.accounts.get('minh_an')!.fails).toBe(5);
    // gửi song song 1 lần ĐÚNG giữa các lượt sai cũng không vượt: sau khóa, đúng vẫn bị chặn
    expect((await h(post({ action: 'login', username: 'minh_an', password: 'mat-khau-dai-123' }))).status).toBe(429);
  });
  it('cookie bị sửa hoặc hết hạn bị từ chối', async () => {
    let t = T0;
    const { h } = setup({ now: () => t });
    const r = await h(post(signup()));
    const cookie = cookieOf(r);
    const [p, sig] = cookie.replace('vku_s=', '').split('.');
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p, 'base64url').toString()), res: true, int: true })).toString('base64url');
    for (const bad of [`vku_s=${forged}.${sig}`, `vku_s=${p}.${sig.slice(0, -2)}AA`, `vku_s=${p}`, 'vku_s=', `vku_s=${p}.${sig}.x`]) {
      expect((await (await h(post({ action: 'me' }, { cookie: bad }))).json()).session).toBeNull();
    }
    const other = signToken('khac-'.padEnd(40, 'y'), { aid: crypto.randomUUID(), res: true, int: false, exp: T0 + 1e9 });   // ký bằng khóa khác
    expect((await (await h(post({ action: 'me' }, { cookie: `vku_s=${other}` }))).json()).session).toBeNull();
    expect((await (await h(post({ action: 'me' }, { cookie }))).json()).session).not.toBeNull();
    t += 31 * 86400_000;                                              // quá 30 ngày (và quá 31/12/2026)
    expect((await (await h(post({ action: 'me' }, { cookie }))).json()).session).toBeNull();
  });
  it('hạn cookie không quá 31/12/2026', async () => {
    const { h } = setup({ now: () => Date.parse('2026-12-20T05:00:00Z') });
    const c = (await h(post(signup()))).headers.getSetCookie()[0];
    const maxAge = Number(/Max-Age=(\d+)/.exec(c)![1]);
    expect(maxAge).toBeLessThan(12 * 86400);
  });
});

describe('POST /api/auth: cấu hình và bảo vệ', () => {
  it('thiếu SESSION_SECRET → 503, không dùng giá trị mặc định', async () => {
    const { h } = setup({ secret: () => null });
    for (const a of [signup(), { action: 'me' }, { action: 'login', username: 'abc', password: 'x' }]) expect((await h(post(a))).status).toBe(503);
  });
  it('production: chặn thiếu Origin / Origin lạ; body quá lớn → 413; sai kiểu → 400', async () => {
    const { h } = setup({ environment: 'production' });
    expect((await h(post(signup(), { origin: '' }))).status).toBe(403);
    expect((await h(post(signup(), { origin: 'https://evil.example' }))).status).toBe(403);
    expect((await h(post({ action: 'login', username: 'a'.repeat(5000), password: 'x' }))).status).toBe(413);
    expect((await h(post({ action: 'login', username: 5, password: 'x' }))).status).toBe(400);
    expect((await h(post({ action: 'hack' }))).status).toBe(400);
  });
  it('máy nhóm (vku_t) → tài khoản internal, không cộng signup_n', async () => {
    const { h, store } = setup();
    const team = signToken(SECRET, { team: 1, exp: T0 + 1e9 });
    const r = await h(post(signup('nhom_1'), { cookie: `vku_t=${team}` }));
    expect(r.status).toBe(200);
    expect(store.accounts.get('nhom_1')!.internal).toBe(true);
    expect(store.daily.get('2026-12-06')).toBeUndefined();
    const me = readInt(r);
    expect(me).toBe(true);
  });
});
function readInt(r: Response): boolean {
  const p = r.headers.getSetCookie()[0].split('=')[1].split('.')[0];
  return JSON.parse(Buffer.from(p, 'base64url').toString()).int;
}

describe('POST /api/auth: khách đồng ý nghiên cứu (vku_g)', () => {
  const guest = (research: boolean, version: string = CONSENT_VERSION) => ({ action: 'guest', research, consent_version: version });
  it('research:true → cookie vku_g HttpOnly, KHÔNG tạo tài khoản, không đặt vku_s; gọi lại giữ nguyên mã', async () => {
    const { store, h } = setup();
    const r = await h(post(guest(true)));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, session: null });
    const cookies = r.headers.getSetCookie();
    expect(cookies).toHaveLength(1);
    expect(cookies[0]).toMatch(/^vku_g=.+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=\d+/);
    expect(store.accounts.size).toBe(0);
    const again = await h(post(guest(true), { cookie: cookieOf(r) }));
    expect(cookieOf(again)).toBe(cookieOf(r));                         // cùng aid, cùng chữ ký (cùng giờ)
  });
  it('research:false xóa cookie; sai phiên bản đồng ý → consent_outdated, không đặt cookie', async () => {
    const { h } = setup();
    const r = await h(post(guest(false)));
    expect(r.headers.getSetCookie()[0]).toMatch(/^vku_g=; .*Max-Age=0/);
    const old = await h(post(guest(true, '2026-12-07.1')));
    expect(old.status).toBe(400);
    expect(await old.json()).toMatchObject({ error: 'consent_outdated' });
    expect(old.headers.getSetCookie()).toHaveLength(0);
  });
  it('đăng xuất xóa cả vku_s lẫn vku_g', async () => {
    const { h } = setup();
    const r = await h(post({ action: 'logout' }));
    expect(r.headers.getSetCookie().map((c) => c.split('=')[0]).sort()).toEqual(['vku_g', 'vku_s']);
  });
});
