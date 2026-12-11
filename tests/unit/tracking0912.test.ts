/** Hồi quy cho các lỗi đếm đã xác nhận ở audit 09/12 (Click và Landing_u). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isRobot, makeGoHandler } from '../../api/_lib/go';
import { memoryStore } from '../../api/_lib/memory';
import { externalUrl } from '../../src/game/inApp';
import { writeConsent } from '../../src/landing/consentState';
import { countNow, linkSource, markHandoff, resetCounterState } from '../../src/landing/counters';

const SECRET = 'test-secret-'.padEnd(40, 'x');
const NOW = Date.parse('2026-12-09T05:00:00Z'), DAY = '2026-12-09';
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile Safari/604.1';
const make = (store = memoryStore()) => ({ store, h: makeGoHandler({ environment: 'test', store: () => store, now: () => NOW, secret: () => SECRET }) });
const get = (ua: string, extra: Record<string, string> = {}) => new Request('https://htx.test/api/go?s=threads', { headers: { 'user-agent': ua, ...extra } });
const post = (body: unknown, ua = UA) => new Request('https://htx.test/api/go', {
  method: 'POST', headers: { 'content-type': 'application/json', host: 'htx.test', origin: 'https://htx.test', 'user-agent': ua }, body: JSON.stringify(body),
});

describe('server: Landing_u theo nguồn, robot và lỗi ghi click', () => {
  it('chỉ lượt first mới ghi nguồn; thiếu src = direct, src lạ = unknown; landing_u tổng giữ nguyên cách tính', async () => {
    const { store, h } = make();
    for (const src of ['threads', 'facebook', 'banbe', undefined, 'unknown', 'hack']) await h.POST(post({ c: 'landing', first: true, ...(src ? { src } : {}) }));
    await h.POST(post({ c: 'landing', first: false, src: 'threads' }));
    await h.POST(post({ c: 'cta', first: true, src: 'threads' }));
    expect(store.daily.get(DAY)).toEqual({
      landing_n: 7, landing_u: 6, cta_n: 1, cta_u: 1,
      landing_u_threads: 1, landing_u_facebook: 1, landing_u_banbe: 1, landing_u_direct: 1, landing_u_unknown: 2,
    });
  });
  it('robot và không lưu được cờ: đếm riêng, KHÔNG trừ khỏi landing_u', async () => {
    const { store, h } = make();
    await h.POST(post({ c: 'landing', first: true }, 'Mozilla/5.0 (compatible; Googlebot/2.1)'));
    await h.POST(post({ c: 'landing', first: true, nostore: true }));
    expect(store.daily.get(DAY)).toMatchObject({ landing_u: 2, landing_u_robot: 1, landing_u_nostore: 1 });
  });
  it('robot/prefetch vào link: không tính lượt bấm, ghi click_robot', async () => {
    const { store, h } = make();
    await h.GET(get('facebookexternalhit/1.1'));
    await h.GET(get(UA, { 'sec-purpose': 'prefetch' }));
    expect(store.daily.get(DAY)).toEqual({ click_robot: 2 });
  });
  it('điện thoại CUBOT không bị coi là robot', async () => {
    const ua = 'Mozilla/5.0 (Linux; Android 11; CUBOT) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';
    expect(isRobot(get(ua))).toBe(false);
    expect(isRobot(get('Mozilla/5.0 (compatible; AhrefsBot/7.0)'))).toBe(true);
  });
  it('ghi click lỗi: vẫn chuyển hướng, ghi click_error nếu còn ghi được', async () => {
    const base = memoryStore();
    let n = 0;
    const store = { ...base, bumpDaily: async (d: string, inc: Record<string, number>) => { if (n++ === 0) throw new Error('boom'); await base.bumpDaily(d, inc); } };
    const r = await makeGoHandler({ environment: 'test', store: () => store, now: () => NOW, secret: () => SECRET }).GET(get(UA));
    expect(r.status).toBe(302);
    expect(base.daily.get(DAY)).toEqual({ click_error: 1 });
  });
});

describe('client: đếm trùng', () => {
  let store: Map<string, string>;
  let sessionStore: Map<string, string>;
  let calls: Record<string, unknown>[];
  const memStorage = (target: Map<string, string>) => ({ getItem: (k: string) => target.get(k) ?? null, setItem: (k: string, v: string) => { target.set(k, v); }, removeItem: (k: string) => { target.delete(k); } });
  const setFetch = (impl: () => Promise<{ ok: boolean }>) => vi.stubGlobal('fetch', vi.fn(async (_u: string, init: { body: string }) => { calls.push(JSON.parse(init.body)); return impl(); }));
  beforeEach(() => { store = new Map(); sessionStore = new Map(); calls = []; resetCounterState(); vi.stubGlobal('localStorage', memStorage(store)); vi.stubGlobal('sessionStorage', memStorage(sessionStore)); vi.stubGlobal('location', { search: '' }); setFetch(async () => ({ ok: true })); });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it('hai tab: tab sau thấy tab trước đang gửi → first=false', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    setFetch(async () => { await gate; return { ok: true }; });
    const a = countNow('landing');
    resetCounterState();                     // "tab khác": bộ nhớ trong tab trống, localStorage chung
    vi.stubGlobal('sessionStorage', memStorage(new Map())); // sessionStorage riêng theo tab
    const b = countNow('landing');
    release(); await Promise.all([a, b]);
    expect(calls.map((c) => c.first)).toEqual([true, false]);
    expect(calls.map((c) => c.day_first)).toEqual([true, false]);
  });
  it('gửi lỗi thì nhả dấu "đang gửi": lần sau vẫn là lần đầu', async () => {
    setFetch(async () => ({ ok: false }));
    await countNow('landing');
    resetCounterState();
    await countNow('landing');
    expect(calls.map((c) => c.first)).toEqual([true, true]);
  });
  it('quay lại sau khi chuyển sang Chrome/Safari: không đếm người mới', async () => {
    vi.stubGlobal('location', { search: '?src=threads&from=inapp' });
    markHandoff();
    vi.stubGlobal('location', { search: '' });
    await countNow('landing');
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ c: 'landing', first: false, day_first: false });
    expect(calls[0].request_id).toMatch(/^[A-Za-z0-9_-]{16,80}$/);
  });
  it('gửi nguồn: story = facebook, src lạ = unknown', async () => {
    vi.stubGlobal('location', { search: '?src=story' });
    await countNow('landing');
    expect(calls[0].src).toBe('facebook');
    store.clear(); resetCounterState();
    vi.stubGlobal('location', { search: '?src=zzz' });
    await countNow('landing');
    expect(calls[1].src).toBe('unknown');
  });
  it('đọc UTM/source, gửi request_id bền qua lần retry sau lỗi mạng', async () => {
    vi.stubGlobal('location', { search: '?utm_source=Threads' });
    expect(linkSource()).toBe('threads');
    setFetch(async () => ({ ok: false }));
    await countNow('landing');
    const firstRequestId = calls[0].request_id;
    resetCounterState();
    setFetch(async () => ({ ok: true }));
    vi.stubGlobal('location', { search: '?source=facebook' });
    await countNow('landing');
    expect(calls[1].request_id).toBe(firstRequestId);
    expect(calls[1].src).toBe('facebook');
    expect(linkSource('?source=FACEBOOK')).toBe('facebook');
  });
  it('chuẩn hóa source cho tracking phiên, bao gồm direct', () => {
    vi.stubGlobal('location', { search: '?utm_source=Threads' });
    writeConsent();
    expect(sessionStore.get('vku.src')).toBe('threads');
    sessionStore.delete('vku.src');
    vi.stubGlobal('location', { search: '?source=direct' });
    writeConsent();
    expect(sessionStore.get('vku.src')).toBe('direct');
  });
  it('localStorage bị chặn: báo nostore', async () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => {} });
    await countNow('landing');
    expect(calls[0]).toMatchObject({ first: true, nostore: true });
  });
  it('link "Mở bằng Chrome" mang from=inapp, giữ src và play', () => {
    expect(externalUrl('https://x.test/?play=1&src=threads#abc')).toBe('https://x.test/?play=1&src=threads&from=inapp');
  });
});
