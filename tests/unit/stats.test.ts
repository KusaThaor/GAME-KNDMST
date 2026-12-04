import { describe, expect, it } from 'vitest';
import { makeStatsHandler, buildStats } from '../../api/_lib/stats';
import { memoryStore } from '../../api/_lib/memory';
import { newPerson } from '../../api/_lib/people';
import type { PersonDoc } from '../../api/_lib/store';
import { AREA_DEFS } from '../../shared/metrics';

const DAY1 = '2026-12-06', DAY2 = '2026-12-07';
const NOW = Date.parse('2026-12-07T05:00:00Z');                      // 12:00 ngày 07/12 giờ VN
const person = (kind: PersonDoc['kind'], over: Partial<PersonDoc> = {}): PersonDoc => ({ ...newPerson(kind, false, 1), ...over });
const col = (s: ReturnType<typeof buildStats>, i: number) => s.days.map((d) => d.values[i]);
const IDX = { link: 0, landing: 1, enter: 2, page1: 3, minutes: 7, price: 8, pay: 9, contact: 10, threads: 13 };

describe('buildStats', () => {
  const people = [
    person('research', { first: { enter: DAY1, page1: DAY1, price_view: DAY2 }, secs: { [DAY1]: 600, [DAY2]: 120 }, areas: { 'price.topup': { n: 3, s: 40, u: 0 }, 'pay.P1': { n: 1, s: 0, u: 0 }, 'pack.P1': { n: 2, s: 0, u: 0 } } }),
    person('research', { first: { page1: DAY1 }, secs: { [DAY1]: 9999 } }),                       // chưa có enter trong kỳ → loại khỏi D–N
    person('account', { first: { enter: DAY1, contact: DAY2 }, secs: { [DAY1]: 300 }, pd: { [DAY1]: 1 }, paid_contact: ['P1'], areas: { 'price.topup': { n: 1, s: 5, u: 1 }, 'pay.P1': { n: 1, s: 0, u: 1 }, 'pack.P1': { n: 1, s: 0, u: 1 } } }),
    person('guest', { first: { enter: DAY1, page1: DAY1 }, secs: { [DAY1]: 50 }, areas: { 'price.topup': { n: 7, s: 0, u: 1 } } }),
    person('account', { internal: true, first: { enter: DAY1 }, secs: { [DAY1]: 5000 }, pd: { [DAY1]: 1 } }),
  ];
  const daily = { [DAY1]: { click_threads: 4, click_story: 2, click_banbe: 1, landing_u: 9, cta_n: 5, cta_u: 3, signup_n: 2 } };
  const s = buildStats(people, daily, NOW, 'production');

  it('ba loại người tách đúng: guest không vào cột D–N, research thiếu enter bị loại, internal bị loại', () => {
    expect(s.days[0].values[IDX.enter]).toBe(2);                    // research #1 + account #3
    expect(s.days[0].values[IDX.page1]).toBe(1);                    // research #2 (không enter) và guest không tính
    expect(s.days[1].values[IDX.price]).toBe(1);
    expect(s.days[1].values[IDX.contact]).toBe(1);                  // account
  });
  it('cột link/landing/kênh lấy từ daily; B = tổng 3 kênh', () => {
    expect(s.days[0].values[IDX.link]).toBe(7);
    expect(s.days[0].values[IDX.landing]).toBe(9);
    expect(s.days[0].values[IDX.threads]).toBe(4);
  });
  it('phút TB: research đếm người có giây, account đếm pd; làm tròn 1 số lẻ', () => {
    expect(s.days[0].values[IDX.minutes]).toBe(7.5);                // (600+300)/2/60
    expect(s.days[1].values[IDX.minutes]).toBe(2);                  // 120/1/60
  });
  it('ngày chưa tới → null; ngày đã tới mà trống → 0 (phút → null)', () => {
    expect(s.days).toHaveLength(10);
    expect(s.days[2].values.every((v) => v === null)).toBe(true);   // 08/12 chưa tới
    const empty = buildStats([], {}, NOW, 'production');
    expect(empty.days[0].values.map((v) => v)).toEqual([0, 0, 0, 0, 0, 0, 0, null, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(col(empty, IDX.enter).slice(0, 2)).toEqual([0, 0]);
  });
  it('trước kỳ đo: mọi ngày null', () => {
    const early = buildStats(people, daily, Date.parse('2026-12-05T10:00:00Z'), 'production');
    expect(early.days.every((d) => d.values.every((v) => v === null))).toBe(true);
  });
  it('gói giá: chỉ người đã đăng ký, payers_contact đúng cho research và account', () => {
    const p1 = s.packs.find((p) => p.id === 'P1')!;
    expect(p1).toEqual({ id: 'P1', views: 4, seconds: null, payers: 2, payers_contact: 1, clicks: 3 });
    expect(s.packs.find((p) => p.id === 'P2')).toMatchObject({ views: 4, payers: 0, clicks: 0 });
  });
  it('khu vực: mỗi AREA_DEFS một dòng, Landing, và Chơi không tài khoản', () => {
    const topup = s.areas.find((a) => a.code === 'price.topup')!;
    expect(topup).toMatchObject({ clicks: 4, people: 2, seconds: 45 });   // research 1 người + account Σu=1; guest không tính
    expect(s.areas.slice(0, AREA_DEFS.length).map((a) => a.code)).toEqual(AREA_DEFS.map((a) => a.code));
    expect(s.areas.find((a) => a.code === 'landing.cta')).toMatchObject({ clicks: 5, people: 3 });
    expect(s.areas.find((a) => a.code === 'landing.signup')).toMatchObject({ clicks: 2, people: 2 });
    expect(s.areas.find((a) => a.code === 'guest.enter')).toMatchObject({ clicks: 1, people: 1 });
    expect(s.areas.find((a) => a.code === 'guest.time')!.seconds).toBe(50);
  });
  it('kết quả không chứa liên hệ, tên đăng nhập, mã người', () => {
    const json = JSON.stringify(s);
    expect(Object.keys(s).sort()).toEqual(['areas', 'days', 'environment', 'generated_at', 'ok', 'packs']);
    expect(json).not.toMatch(/"(aid|tmp|username|value|email|zalo)"/i);
  });
  it('?start chỉ nhận ở môi trường test', () => {
    expect(buildStats([], {}, NOW, 'production', '2026-12-07').days[0].date).toBe(DAY1);
    expect(buildStats([], {}, NOW, 'test', '2026-12-07').days[0].date).toBe(DAY2);
  });
});

describe('GET /api/stats', () => {
  const get = (headers: Record<string, string> = {}, q = '') => new Request(`https://htx.test/api/stats${q}`, { headers });
  it('sai/thiếu khóa → 404; đúng khóa → số liệu và nhớ 10 phút', async () => {
    const store = memoryStore();
    store.people.set('p', person('guest', { first: { enter: DAY1 } }));
    let t = NOW;
    const h = makeStatsHandler({ environment: 'production', store: () => store, now: () => t, statsKey: () => 'khoa-dung' });
    expect((await h(get())).status).toBe(404);
    expect((await h(get({ 'x-stats-key': 'khoa-sai' }))).status).toBe(404);
    expect((await h(get({ 'x-stats-key': 'khoa-dung-' }))).status).toBe(404);
    const a = await (await h(get({ 'x-stats-key': 'khoa-dung' }))).json();
    expect(a.ok).toBe(true);
    store.people.set('q', person('guest', { first: { enter: DAY1 } }));
    t += 5 * 60_000;
    expect((await (await h(get({ 'x-stats-key': 'khoa-dung' }))).json()).generated_at).toBe(a.generated_at);   // còn trong 10 phút
    t += 6 * 60_000;
    expect((await (await h(get({ 'x-stats-key': 'khoa-dung' }))).json()).generated_at).not.toBe(a.generated_at);
  });
  it('hơn 1.500 người → nhớ 3 giờ', async () => {
    const store = memoryStore();
    for (let i = 0; i < 1501; i++) store.people.set(`p${i}`, person('guest'));
    const h = makeStatsHandler({ environment: 'production', store: () => store, now: () => NOW, statsKey: () => 'k' });
    await h(get({ 'x-stats-key': 'k' }));
    expect(store.cache!.ttl_ms).toBe(3 * 3600_000);
  });
  it('không đặt STATS_KEY → luôn 404', async () => {
    const h = makeStatsHandler({ environment: 'test', store: () => memoryStore(), statsKey: () => null });
    expect((await h(get({ 'x-stats-key': '' }))).status).toBe(404);
  });
  it('test: ?start bỏ qua bộ nhớ đệm; production: bỏ qua ?start', async () => {
    const store = memoryStore();
    const hT = makeStatsHandler({ environment: 'test', store: () => store, now: () => NOW, statsKey: () => 'k' });
    expect((await (await hT(get({ 'x-stats-key': 'k' }, '?start=2026-12-07'))).json()).days[0].date).toBe(DAY2);
    expect(store.cache).toBeNull();
    const hP = makeStatsHandler({ environment: 'production', store: () => store, now: () => NOW, statsKey: () => 'k' });
    expect((await (await hP(get({ 'x-stats-key': 'k' }, '?start=2026-12-07'))).json()).days[0].date).toBe(DAY1);
  });
});
