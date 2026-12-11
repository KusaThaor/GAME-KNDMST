/** Đường đi đầy đủ của khách đồng ý nghiên cứu qua các handler thật (memoryStore): cấp mã → collect → khảo sát → /api/stats → danh sách người chơi. */
import { describe, expect, it } from 'vitest';
import { makeAuthHandler } from '../../api/_lib/auth';
import { makeCollectHandler } from '../../api/_lib/collect';
import { makeFeedbackHandler } from '../../api/_lib/feedback';
import { memoryStore } from '../../api/_lib/memory';
import { makeStatsHandler } from '../../api/_lib/stats';
import { CONSENT_VERSION } from '../../src/config/consent';
import { SURVEY } from '../../src/config/survey';

const SECRET = 'test-secret-'.padEnd(40, 'x');
const T0 = Date.parse('2026-12-07T05:00:00Z');
const mk = () => {
  const store = memoryStore();
  const deps = { environment: 'production' as const, store: () => store, secret: () => SECRET, statsKey: () => 'sk', now: () => T0 };
  return { store, auth: makeAuthHandler(deps), collect: makeCollectHandler({ ...deps, serverBuild: 't' }), feedback: makeFeedbackHandler(deps), stats: makeStatsHandler(deps) };
};
const post = (path: string, body: unknown, cookie?: string) => new Request(`https://htx.test/api/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', host: 'htx.test', origin: 'https://htx.test', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });
const cookieOf = (r: Response) => r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
const batch = (tmp: string, steps: string[], areas: Record<string, { n: number; s: number; u: number }> = {}, sec = 0) => ({
  batch_id: crypto.randomUUID(), build_version: '20261207-flow', release_stage: 'prototype',
  events: [{ event_id: crypto.randomUUID(), name: 'page_started', client_time: new Date(T0).toISOString(), visitor_id: crypto.randomUUID(), session_id: crypto.randomUUID(), props: { page_id: 'd.g06.01' } }],
  tally: { who: 'guest', tmp, sent_at: new Date(T0).toISOString(), src: 'threads', buckets: [{ t: new Date(T0).toISOString(), steps, sec, nd: 0, areas }] },
});
const getStats = async (h: ReturnType<typeof mk>) => (await h.stats(new Request('https://htx.test/api/stats', { headers: { 'x-stats-key': 'sk' } }))).json();
const getPlayers = async (h: ReturnType<typeof mk>) => (await (await h.stats(new Request('https://htx.test/api/stats?view=players', { headers: { 'x-stats-key': 'sk' } }))).json()).rows;

describe('khách đồng ý nghiên cứu: thu đủ dữ liệu tracking', () => {
  it('hai phiên chơi (mã tạm khác nhau) cùng cookie = MỘT người; bước không đếm lặp; có event thô, khảo sát, giây chơi, gói đã bấm', async () => {
    const h = mk();
    const c = cookieOf(await h.auth(post('auth', { action: 'guest', research: true, consent_version: CONSENT_VERSION })));
    expect(c).toMatch(/^vku_g=/);
    // phiên 1
    await h.collect(post('collect', batch('11111111-1111-4111-8111-111111111111', ['enter', 'page1'], { 'price.topup': { n: 2, s: 10, u: 0 } }, 120), c));
    // phiên 2 (tải lại trang → mã tạm mới, đồng hồ chạy tiếp) lặp lại bước enter/page1 và thêm page2, thanh toán
    await h.collect(post('collect', batch('22222222-2222-4222-8222-222222222222', ['enter', 'page1', 'page2', 'pay_click'], { 'pay.P2': { n: 1, s: 0, u: 0 } }, 60), c));
    const fb = await h.feedback(post('feedback', { attempt_id: crypto.randomUUID(), survey_version: SURVEY.version, placement: 'demo_end', stage: 'ab', trigger: 'end', who: 'guest', tmp: '22222222-2222-4222-8222-222222222222', answers: { notify: 'no', nostalgia10: 4, recommend: 8, improve: 'bí mật' } }, c));
    expect((await fb.json()).ok).toBe(true);

    const s = await getStats(h);
    const day = s.days.find((d: { date: string }) => d.date === '2026-12-07');
    // [enter, page1, page2, page3, page4]: mỗi bước đúng 1 người dù gửi hai phiên
    expect(day.values.slice(2, 7)).toEqual([1, 1, 1, 0, 0]);
    expect(day.values[7]).toBe(3);                         // 180 giây / 1 người = 3 phút
    expect(day.values[9]).toBe(1);                         // pay_click
    expect(day.values[11]).toBe(1);                        // survey_end
    expect(s.packs.find((p: { id: string }) => p.id === 'P2')).toMatchObject({ payers: 1, checkouts: 1 });
    expect(s.sources.threads).toBe(1);

    const rows = await getPlayers(h);
    expect(rows).toHaveLength(1);
    expect(rows[0][0]).toMatch(/^khach_[0-9a-f]{6}$/);
    expect(rows[0].slice(2, 6)).toEqual(['Có (khách)', 'threads', '07/12/2026', '07/12/2026']);
    expect(rows[0][14]).toBe(3);                           // phút chơi
    expect(rows[0][16]).toBe('P2');                        // gói đã bấm thanh toán
    expect([...h.store.cols.event_batches.values()]).toHaveLength(2);
    expect([...h.store.cols.feedback.values()][0]).toHaveProperty('aid');   // phiếu gắn mã để nối với người đó
  });
  it('mất cookie giữa chừng → rơi về khách thường (không event thô), không làm hỏng số của người khác', async () => {
    const h = mk();
    const r = await h.collect(post('collect', batch('33333333-3333-4333-8333-333333333333', ['enter'])));
    expect((await r.json()).accepted).toBe(0);
    expect([...h.store.cols.event_batches.values()]).toHaveLength(0);
    expect(await getPlayers(h)).toHaveLength(0);
  });
});
