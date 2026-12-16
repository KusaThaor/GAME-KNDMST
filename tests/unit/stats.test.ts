import { describe, expect, it } from 'vitest';
import { makeStatsHandler, buildStats, buildRetention, buildSurveyUnique, SURVEY_SHORT } from '../../api/_lib/stats';
import { SURVEY } from '../../src/config/survey';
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
    person('guest', { first: { enter: DAY1, page1: DAY1 }, secs: { [DAY1]: 50 }, pd: { [DAY1]: 1 }, areas: { 'price.topup': { n: 7, s: 0, u: 1 } } }),
    person('account', { internal: true, first: { enter: DAY1 }, secs: { [DAY1]: 5000 }, pd: { [DAY1]: 1 } }),
  ];
  const daily = { [DAY1]: { click_threads: 4, click_story: 2, click_banbe: 1, landing_u: 9, cta_n: 5, cta_u: 3, signup_n: 2 } };
  const s = buildStats(people, daily, NOW, 'production');

  it('ba loại người cùng một quần thể: guest tính, research thiếu enter bị loại, internal bị loại', () => {
    expect(s.days[0].values[IDX.enter]).toBe(3);                    // research #1 + account #3 + guest #4
    expect(s.days[0].values[IDX.page1]).toBe(2);                    // research #1 + guest; research #2 (không enter) không tính
    expect(s.days[1].values[IDX.price]).toBe(1);
    expect(s.days[1].values[IDX.contact]).toBe(1);                  // account
  });
  it('cột link/landing/kênh lấy từ daily; B = tổng 3 kênh', () => {
    expect(s.days[0].values[IDX.link]).toBe(7);
    expect(s.days[0].values[IDX.landing]).toBe(9);
    expect(s.days[0].values[IDX.threads]).toBe(4);
  });
  it('phút TB: research đếm người có giây, account đếm pd; làm tròn 1 số lẻ', () => {
    expect(s.days[0].values[IDX.minutes]).toBe(5.3);                // (600+300+50)/3/60: research + account + guest
    expect(s.days[1].values[IDX.minutes]).toBe(2);                  // 120/1/60
  });
  it('ngày chưa tới → null; ngày đã tới mà trống → 0 (phút → null)', () => {
    expect(s.days).toHaveLength(10);
    expect(s.days[2].values.every((v) => v === null)).toBe(true);   // 08/12 chưa tới
    const empty = buildStats([], {}, NOW, 'production');
    expect(empty.days[0].values.map((v) => v)).toEqual([0, 0, 0, 0, 0, 0, 0, null, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, null]);
    expect(col(empty, IDX.enter).slice(0, 2)).toEqual([0, 0]);
  });
  it('trước kỳ đo: mọi ngày null', () => {
    const early = buildStats(people, daily, Date.parse('2026-12-05T10:00:00Z'), 'production');
    expect(early.days.every((d) => d.values.every((v) => v === null))).toBe(true);
  });
  it('gói giá: chỉ người đã đăng ký, payers_contact đúng cho research và account', () => {
    const p1 = s.packs.find((p) => p.id === 'P1')!;
    expect(p1).toEqual({ id: 'P1', views: 11, seconds: null, payers: 2, payers_contact: 1, clicks: 3, checkouts: 2, checkout_share: 1 });
    expect(s.packs.find((p) => p.id === 'P2')).toMatchObject({ views: 11, payers: 0, clicks: 0, checkouts: 0, checkout_share: 0 });
  });
  it('khu vực: mỗi AREA_DEFS một dòng, Landing, và Chơi không tài khoản', () => {
    const topup = s.areas.find((a) => a.code === 'price.topup')!;
    expect(topup).toMatchObject({ clicks: 11, people: 3, seconds: 45 });   // research 1 người + account Σu=1 + guest Σu=1
    expect(s.areas.slice(0, AREA_DEFS.length).map((a) => a.code)).toEqual(AREA_DEFS.map((a) => a.code));
    expect(s.areas.find((a) => a.code === 'landing.cta')).toMatchObject({ clicks: 5, people: 3 });
    expect(s.areas.find((a) => a.code === 'landing.signup')).toMatchObject({ clicks: 2, people: 2 });
    expect(s.areas.find((a) => a.code === 'guest.enter')).toMatchObject({ clicks: 1, people: 1 });
    expect(s.areas.find((a) => a.code === 'guest.time')!.seconds).toBe(50);
  });
  it('cột nối thêm R..X, nguồn chạm đầu, viewers, hàng Landing mới', () => {
    const v = s.days[0].values;
    expect(v.slice(16)).toEqual([2, 5, 3, 0, 0, 0, null]);           // signup_n, cta_n, cta_u, consent_u, guest_start_u, landing_d, checkouts (không có theo ngày)
    expect(s.viewers).toBe(1);                                         // chỉ research #1 có price_view trong kỳ
    expect(s.sources).toEqual({ threads: 0, facebook: 0, banbe: 0, direct: 3 });   // 3 người có enter, chưa ai có src → direct
    const withSrc = buildStats([person('guest', { first: { enter: DAY1 }, src: 'banbe' }), person('account', { first: { enter: DAY1 }, src: 'threads' })], {}, NOW, 'production');
    expect(withSrc.sources).toEqual({ threads: 1, facebook: 0, banbe: 1, direct: 0 });
    for (const c of ['landing.visit', 'landing.consent', 'landing.signup_open']) expect(s.areas.some((a) => a.code === c)).toBe(true);
  });  it('kết quả không chứa liên hệ, tên đăng nhập, mã người', () => {
    const json = JSON.stringify(s);
    expect(Object.keys(s).sort()).toEqual(['areas', 'days', 'environment', 'extra', 'generated_at', 'ok', 'packs', 'sources', 'viewers']);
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
  it('các view dùng chung snapshot Firestore 5 phút, kể cả request đồng thời', async () => {
    const base = memoryStore();
    const reads = { people: 0, accounts: 0, feedback: 0, daily: 0, contacts: 0 };
    const store = {
      ...base,
      async listPeopleById() { reads.people++; return base.listPeopleById(); },
      async listAccounts() { reads.accounts++; return base.listAccounts(); },
      async listFeedback() { reads.feedback++; return base.listFeedback(); },
      async listDaily() { reads.daily++; return base.listDaily(); },
      async listContacts() { reads.contacts++; return base.listContacts(); },
    };
    let t = NOW;
    const h = makeStatsHandler({ environment: 'production', store: () => store, now: () => t, statsKey: () => 'k' });
    const call = (q: string, key = 'k') => h(new Request(`https://htx.test/api/stats${q}`, { headers: { 'x-stats-key': key } }));

    expect((await call('?view=contacts', 'wrong')).status).toBe(404);
    const responses = await Promise.all([
      call(''), call('?view=players'), call('?view=survey'), call('?view=survey_unique'), call('?view=retention'),
      call('?view=tracking'), call('?view=survey_a'), call('?view=survey_b'), call('?view=contacts'),
    ]);
    expect(responses.map((response) => response.status)).toEqual(Array(9).fill(200));
    expect(reads).toEqual({ people: 1, accounts: 1, feedback: 1, daily: 1, contacts: 1 });

    t += 5 * 60_000 + 1;
    await call('?view=retention');
    expect(reads.people).toBe(2);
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

describe('GET /api/stats?view=players', () => {
  const acc = (aid: string, research: boolean, over: Record<string, unknown> = {}) => ({
    aid, hash: 'h', salt: 's', scrypt: { N: 1, r: 1, p: 1, len: 1 }, created_ms: Date.parse('2026-12-06T10:00:00Z'),
    consent: { version: 'v', at_ms: 0, age16: true, account: true, research }, internal: false, fails: 0, lock_until_ms: 0, ...over,
  });
  const get = (key = 'k') => new Request('https://htx.test/api/stats?view=players', { headers: { 'x-stats-key': key } });
  const setup = () => {
    const store = memoryStore();
    store.accounts.set('an_nhien', acc('aid1', true));
    store.accounts.set('bao_chau', acc('aid2', false));
    store.accounts.set('cuong', acc('aid3', true));
    store.accounts.set('nhom_nhom', acc('aid4', true, { internal: true }));
    store.accounts.set('dung', acc('aid5', true));
    store.people.set('aid1', person('research', { src: 'threads', first: { enter: DAY1, page1: DAY1, price_view: DAY2, pay_click: DAY2 }, secs: { [DAY1]: 600, [DAY2]: 120 }, areas: { 'pay.P2': { n: 2, s: 0, u: 0 }, 'pay.P1': { n: 0, s: 0, u: 0 } } }));
    store.people.set('aid2', person('account', { first: { enter: DAY1 }, secs: { [DAY1]: 999 } }));      // không phải research: không được lộ
    store.people.set('aid3', person('research', { withdrawn: true, first: { enter: DAY1 }, secs: { [DAY1]: 300 } }));
    return store;
  };
  const run = async (store = setup(), key = 'k') => makeStatsHandler({ environment: 'production', store: () => store, now: () => NOW, statsKey: () => 'k' })(get(key));

  it('sai khóa → 404, không lộ danh sách', async () => {
    expect((await run(setup(), 'sai')).status).toBe(404);
  });
  it('mỗi tài khoản một dòng, bỏ nội bộ, sắp theo ngày tạo rồi tên', async () => {
    const j = await (await run()).json();
    expect(j.ok).toBe(true);
    expect(j.rows.map((r: string[]) => r[0])).toEqual(['an_nhien', 'bao_chau', 'cuong', 'dung']);
    expect(j.rows.every((r: unknown[]) => r.length === j.columns.length)).toBe(true);
  });
  it('người đồng ý nghiên cứu: có từng bước, phút, ngày chơi, gói đã bấm', async () => {
    const r = (await (await run()).json()).rows[0];
    expect(r).toEqual(['an_nhien', '06/12/2026', 'Có', 'threads', '06/12/2026', '06/12/2026', '', '', '', '07/12/2026', '07/12/2026', '', '', '', 12, 2, 'P2', 'aid1']);
  });
  it('người từ chối hoặc đã rút: chỉ tên + ngày tạo + trạng thái, hành vi để trống dù server có số đếm', async () => {
    const rows = (await (await run()).json()).rows;
    expect(rows[1]).toEqual(['bao_chau', '06/12/2026', 'Không', ...Array(15).fill('')]);
    expect(rows[2]).toEqual(['cuong', '06/12/2026', 'Đã rút', ...Array(15).fill('')]);
  });
  it('đồng ý nhưng chưa vào game: không gắn mã khi chưa có hành vi nghiên cứu', async () => {
    const store = setup();
    store.cols.contacts.set('x', { value: 'a@b.vn', aid: 'aid1' });
    const text = await (await run(store)).text();
    expect(JSON.parse(text).rows[3]).toEqual(['dung', '06/12/2026', 'Có', ...Array(15).fill('')]);
    expect(text).toContain('aid1');
    for (const secret of ['aid2', 'aid5', 'a@b.vn', 'scrypt', '"hash"']) expect(text).not.toContain(secret);
  });
  it('khách đồng ý nghiên cứu: một dòng khach_xxxxxx, có hành vi, không có tên đăng nhập; khách thường và nội bộ không có dòng', async () => {
    const store = setup();
    const gid = 'abcdef12-0000-4000-8000-000000000000';
    store.people.set(gid, person('research', { src: 'facebook', consent: { version: 'v', at_ms: Date.parse('2026-12-07T01:00:00Z') }, first: { enter: DAY2, page1: DAY2 }, secs: { [DAY2]: 90 } }));
    store.people.set('khach-thuong', person('guest', { first: { enter: DAY1 } }));
    store.people.set('noi-bo', person('research', { internal: true, first: { enter: DAY1 } }));
    const rows = (await (await run(store)).json()).rows;
    const r = rows.find((x: string[]) => x[0].startsWith('khach_'));
    expect(r).toEqual(['khach_abcdef', '07/12/2026', 'Có (khách)', 'facebook', '07/12/2026', '07/12/2026', '', '', '', '', '', '', '', '', 1.5, 1, '', gid]);
    expect(rows).toHaveLength(5);
    expect(rows[rows.length - 1][0]).toBe('khach_abcdef');           // sắp theo ngày tạo/đồng ý
    expect(r[17]).toBe(gid);
  });
});

describe('GET /api/stats?view=survey', () => {
  const doc = (over: Record<string, unknown> = {}) => ({
    survey_version: 'mvp-2026-12-07', placement: 'demo_end', finished: true, kind: 'research', internal: false, created_ms: Date.parse('2026-12-07T05:30:00Z'),
    stage: 'ab', trigger: 'end', aid: 'SECRET-AID', answers: { notify: 'yes', nostalgia: 4, nostalgia10: 9, recommend: 8, touching: ['story', 'hub'], pack: 'P2', price_ok: 39000, improve: 'Hay' }, ...over,
  });
  const run = async (docs: Record<string, unknown>[], key = 'k') => {
    const store = memoryStore();
    docs.forEach((d, i) => store.cols.feedback.set(`f${i}`, d));
    return makeStatsHandler({ environment: 'production', store: () => store, now: () => NOW, statsKey: () => 'k' })(
      new Request('https://htx.test/api/stats?view=survey', { headers: { 'x-stats-key': key } }));
  };

  it('sai khóa → 404', async () => { expect((await run([doc()], 'sai')).status).toBe(404); });
  it('mỗi phiếu một dòng, giữ nguyên cột cũ và nối mã đối soát; bỏ phiếu nội bộ', async () => {
    const j = await (await run([doc({ carried: true, page1_attempt_id: '11111111-1111-4111-8111-111111111111' }), doc({ internal: true }), doc({ placement: 'exit', trigger: 'return', stage: 'a', kind: 'guest', answers: { notify: 'no' } })])).json();
    expect(j.ok).toBe(true);
    expect(j.rows.filter((r: unknown[]) => r[0] !== '')).toHaveLength(2);          // các dòng sau chỉ chứa khối đếm phiếu
    expect(j.rows.every((r: unknown[]) => r.length === j.columns.length)).toBe(true);
    const col = (name: string) => j.columns.indexOf(name);
    const r = j.rows[0];
    expect(r.slice(0, 6)).toEqual(['07/12/2026', 'Cuối game', 'Màn kết', 'Cả hai phần', 'Tài khoản/khách đồng ý nghiên cứu', 'mvp-2026-12-07']);
    expect(r[col('Muốn nhận thông báo')]).toBe('Có, mình muốn nhận thông báo');
    expect(r[col('Gợi nhớ kỷ niệm (sao 1–5, trước 09/12)')]).toBe(4);
    expect(r[col('Gợi nhớ kỷ niệm (1–10)')]).toBe(9);
    expect(r[col('Sẵn lòng giới thiệu (1–10)')]).toBe(8);
    expect(j.columns.slice(18, 23)).toEqual(['Gợi nhớ kỷ niệm (1–10)', 'Sẵn lòng giới thiệu (1–10)', 'Mức hoàn thành', 'Số câu Phần B đã trả lời', 'Nguồn câu 1']);
    expect(j.columns.slice(20, 23)).toEqual(['Mức hoàn thành', 'Số câu Phần B đã trả lời', 'Nguồn câu 1']); // U–W
    expect(j.columns.slice(24, 29)).toEqual(['Đếm phiếu: loại', 'Số phiếu đã lưu', 'Số phiếu đã gửi Phần B', 'Số phiếu chỉ Phần A / bỏ qua Phần B', 'Số phiếu có điểm NPS hợp lệ']); // Y–AC
    expect(j.columns.slice(29)).toEqual(['Mã phiếu (attempt_id)', 'Mã người (aid)', 'Mang từ Trang 1', 'Mã phiếu gốc Trang 1 (page1_attempt_id)']); // AD–AG
    expect(j.columns).toHaveLength(33);
    expect(r[col('Mã phiếu (attempt_id)')]).toBe('f0');
    expect(r[col('Mã người (aid)')]).toBe('SECRET-AID');
    expect(r[col('Mang từ Trang 1')]).toBe('Có');
    expect(r[col('Mã phiếu gốc Trang 1 (page1_attempt_id)')]).toBe('11111111-1111-4111-8111-111111111111');
    for (const q of SURVEY.questions) if (q.type !== 'contact') expect(SURVEY_SHORT[q.id]).toBeTruthy();
    expect(r[col('Chi tiết chạm cảm xúc')]).toBe('Cốt truyện và các đoạn hội thoại gợi nhớ kỷ niệm cũ; Phòng Hub 2026');
    expect(r[col('Gói hấp dẫn nhất')]).toBe('Hộp Tem Thanh Xuân, 49.000đ (gói sưu tầm, trang trí gắn với album)');
    expect(r[col('Giá thấy hợp lý (đ)')]).toBe(39000);
    expect(j.rows[1].slice(1, 5)).toEqual(['Thoát / bỏ dở', 'Hỏi lại khi quay lại', 'Chỉ Phần A', 'Khách không đồng ý nghiên cứu']);
  });
  it('hiện đúng nguồn và loại phiếu ngắn sau Trang 1 với dữ liệu đã lưu', async () => {
    const j = await (await run([doc({ placement: 'page1', trigger: 'end', stage: 'ab', answers: { notify: 'no' } })])).json();
    expect(j.rows[0].slice(1, 4)).toEqual(['Sau Trang 1', 'Sau Trang 1', 'Phiếu ngắn Trang 1']);
  });
  it('chỉ lộ aid giả danh để đối soát, không lộ liên hệ hay giờ phút', async () => {
    const response = await run([doc({ answers: { notify: 'yes', contact: 'a@b.vn' } })]);
    const text = await response.text();
    const row = JSON.parse(text).rows[0];
    expect(row[JSON.parse(text).columns.indexOf('Mã người (aid)')]).toBe('SECRET-AID');
    for (const secret of ['a@b.vn', 'T05:30', '05:30']) expect(text).not.toContain(secret);
  });
});

describe('buildSurveyUnique', () => {
  const at = (day: string) => Date.parse(`${day}T05:00:00Z`);
  const doc = (day: string, over: Record<string, unknown> = {}) => ({
    survey_version: SURVEY.version, placement: 'demo_end' as const, finished: true, kind: 'guest', internal: false,
    created_ms: at(day), stage: 'ab' as const, trigger: 'end' as const, answers: { notify: 'yes', nostalgia10: 7 }, ...over,
  });
  const value = (rows: (string | number)[][], phase: string, metric: string) =>
    rows.find((row) => row[0] === phase && row[2] === metric)?.[3];

  it('tách cũ/mới, nối A+B bằng aid hoặc attempt ID, bỏ internal và không loại carried thiếu liên kết', () => {
    const docs = [
      doc('2026-12-10', { placement: 'exit', aid: 'old-research', attempt_id: 'old-exit' }),
      doc('2026-12-10', { placement: 'demo_end', aid: 'old-research', attempt_id: 'old-end' }),
      doc('2026-12-10', { attempt_id: 'old-guest' }),
      doc('2026-12-11', { placement: 'page1', stage: 'a', attempt_id: 'p1-anon', answers: { notify: 'yes' } }),
      doc('2026-12-12', { placement: 'exit', stage: 'a', attempt_id: 'exit-anon', carried: true, page1_attempt_id: 'p1-anon', answers: { notify: 'yes' } }),
      doc('2026-12-13', { stage: 'b', attempt_id: 'end-anon', carried: true, page1_attempt_id: 'p1-anon', answers: { nostalgia10: 7 } }),
      doc('2026-12-11', { placement: 'page1', stage: 'a', aid: 'research-person', attempt_id: 'p1-research', answers: { notify: 'yes' } }),
      doc('2026-12-14', { stage: 'b', aid: 'research-person', attempt_id: 'end-research', answers: { nostalgia10: 8 } }),
      doc('2026-12-11', { placement: 'page1', stage: 'a', attempt_id: 'a-only', answers: { notify: 'no' } }),
      doc('2026-12-12', { stage: 'b', attempt_id: 'b-only', answers: { nostalgia10: 6 } }),
      doc('2026-12-12', { stage: 'b', attempt_id: 'carried-without-link', carried: true, answers: { nostalgia10: 6 } }),
      doc('2026-12-12', { placement: 'page1', stage: 'a', attempt_id: 'internal', internal: true, answers: { notify: 'yes' } }),
    ];
    const result = buildSurveyUnique(docs, at('2026-12-15'), 'production');
    expect(value(result.rows, 'Trước 11/12', 'Điền tại exit')).toBe(1);
    expect(value(result.rows, 'Trước 11/12', 'Điền tại cuối game')).toBe(2);
    expect(value(result.rows, 'Trước 11/12', 'Có cả hai loại')).toBe(1);
    expect(value(result.rows, 'Trước 11/12', 'Tổng duy nhất')).toBe(2);
    expect(value(result.rows, 'Từ 11/12', 'Điền Phần A')).toBe(3);
    expect(value(result.rows, 'Từ 11/12', 'Điền Phần B')).toBe(4);
    expect(value(result.rows, 'Từ 11/12', 'Điền cả A và B')).toBe(2);
    expect(value(result.rows, 'Từ 11/12', 'Chỉ điền A')).toBe(1);
    expect(value(result.rows, 'Từ 11/12', 'Chỉ điền B')).toBe(2);
    expect(value(result.rows, 'Từ 11/12', 'Có phiếu exit')).toBe(1);
    expect(value(result.rows, 'Từ 11/12', 'Chỉ B hoặc exit')).toBe(2);
    expect(value(result.rows, 'Từ 11/12', 'Tổng duy nhất')).toBe(5);
    expect(value(result.rows, 'Toàn kỳ', 'Có ít nhất một feedback')).toBe(7);
    expect(result.notes.join(' ')).toContain('Contacts-only');
    expect(JSON.stringify(result)).not.toContain('research-person');
  });

  it('dùng carried để nối khi chỉ có một ứng viên Trang 1, nhưng vẫn giữ phiếu carried không có nguồn', () => {
    const rows = buildSurveyUnique([
      doc('2026-12-11', { placement: 'page1', stage: 'a', attempt_id: 'only-page1', answers: { notify: 'yes' } }),
      doc('2026-12-12', { stage: 'b', attempt_id: 'carried-no-ref', carried: true, answers: { nostalgia10: 7 } }),
    ], at('2026-12-15'), 'production').rows;
    expect(value(rows, 'Từ 11/12', 'Điền cả A và B')).toBe(1);
    expect(value(rows, 'Toàn kỳ', 'Có ít nhất một feedback')).toBe(1);
  });
});

describe('buildRetention (D1/D7, người có mã)', () => {
  const D = (n: number) => `2026-12-${String(6 + n).padStart(2, '0')}`;           // D(0)=06/12
  const r = (over: Partial<PersonDoc>) => person('research', { first: { enter: D(0) }, ...over });
  const NOW8 = Date.parse('2026-12-14T05:00:00Z');                                  // 14/12: D1 và D7 của ngày 06/12 đã đủ hạn
  it('đếm quay lại khi ngày N có chơi ≥ 60 giây; < 60 giây thì không', () => {
    const people = [r({ secs: { [D(0)]: 300, [D(1)]: 60, [D(7)]: 61 } }), r({ secs: { [D(0)]: 300, [D(1)]: 59 } }), r({ secs: { [D(0)]: 10 } })];
    const j = buildRetention(people, NOW8, 'production');
    expect(j.rows[0]).toEqual(['06/12/2026', 3, 3, 1, 33.3, 3, 1, 33.3]);
    expect(j.rows[j.rows.length - 1][0]).toBe('Cả kỳ');
  });
  it('chưa tới ngày thì chưa tính: ô "—", không đưa vào mẫu', () => {
    const j = buildRetention([r({ secs: { [D(0)]: 300 } })], NOW, 'production');   // hôm nay 07/12: D1 đủ hạn, D7 chưa
    expect(j.rows[0]).toEqual(['06/12/2026', 1, 1, 0, 0, 0, 0, '—']);
    expect(j.rows[1][1]).toBe(0);                                                  // ngày 07/12: chưa ai vào đầu
    expect(j.rows[2]).toEqual(['08/12/2026', '—', 0, 0, '—', 0, 0, '—']);          // ngày chưa tới
  });
  it('chỉ người research, bỏ nội bộ, bỏ người rút đồng ý, bỏ vào ngoài kỳ; không có mã người trong kết quả', () => {
    const people = [r({}), person('account', { first: { enter: D(0) } }), person('guest', { first: { enter: D(0) } }), r({ internal: true }), r({ withdrawn: true }), r({ first: { enter: '2026-12-01' } })];
    const j = buildRetention(people, NOW8, 'production');
    expect(j.rows[0][1]).toBe(1);
    expect(j.rows.every((x) => x.length === j.columns.length)).toBe(true);
  });
  it('qua handler: sai khóa 404, đúng khóa trả bảng', async () => {
    const store = memoryStore();
    store.people.set('p', r({ secs: { [D(0)]: 100, [D(1)]: 100 } }));
    const call = (key: string) => makeStatsHandler({ environment: 'production', store: () => store, now: () => NOW, statsKey: () => 'k' })(new Request('https://htx.test/api/stats?view=retention', { headers: { 'x-stats-key': key } }));
    expect((await call('sai')).status).toBe(404);
    const j = await (await call('k')).json();
    expect(j.ok).toBe(true);
    expect(j.rows[0]).toEqual(['06/12/2026', 1, 1, 1, 100, 0, 0, '—']);
  });
});
