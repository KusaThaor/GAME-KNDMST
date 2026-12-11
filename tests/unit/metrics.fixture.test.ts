/**
 * Fixture đo MVP: 11 tình huống người chơi, chạy qua TOÀN BỘ handler (auth, collect, go, contact, feedback, stats) trên memoryStore.
 * Mỗi tình huống: chụp /api/stats + document `daily` trước và sau, rồi so BẢNG CHÊNH LỆCH ĐẦY ĐỦ:
 * cột nào đổi phải đổi đúng số tiền ghi trong `expected`, mọi cột khác phải đứng yên (0).
 * Bảng chênh lệch in ra bằng console.table để dán vào docs/AUDIT_TRACKING_MVP.md.
 * Số trong file này là số do kịch bản sinh ra, không liên quan dữ liệu trong Google Sheet.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { makeAuthHandler } from '../../api/_lib/auth';
import { makeCollectHandler } from '../../api/_lib/collect';
import { makeContactHandler } from '../../api/_lib/contact';
import { makeFeedbackHandler } from '../../api/_lib/feedback';
import { makeGoHandler } from '../../api/_lib/go';
import { memoryStore } from '../../api/_lib/memory';
import { makeStatsHandler } from '../../api/_lib/stats';
import { CONSENT_VERSION } from '../../src/config/consent';
import { SURVEY } from '../../src/config/survey';
import type { CounterId, SrcId, StepId } from '../../shared/metrics';

const SECRET = 'test-secret-'.padEnd(40, 'x');
const T0 = Date.parse('2026-12-06T05:00:00Z');             // 12:00 ngày 06/12 giờ VN, trong kỳ đo
const DAY = '2026-12-06';
const store = memoryStore();
const deps = { environment: 'test' as const, store: () => store, secret: () => SECRET, teamKey: () => 'tk', statsKey: () => 'sk', now: () => T0 };
const auth = makeAuthHandler(deps), collect = makeCollectHandler({ ...deps, serverBuild: 'fixture' });
const contact = makeContactHandler(deps), feedback = makeFeedbackHandler(deps), go = makeGoHandler(deps), stats = makeStatsHandler(deps);

const uid = () => crypto.randomUUID();
const post = (path: string, body: unknown, cookie?: string) => new Request(`https://htx.test/api/${path}`, {
  method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile Safari/537.36', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body),
});
const cookieOf = (r: Response) => r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');

// ---------- hành động của người chơi ----------
let nameSeq = 0;
async function signup(research: boolean): Promise<string> {
  const username = `nguoi_${++nameSeq}`;
  const r = await auth(post('auth', { action: 'signup', username, password: 'mat-khau-dai-123', consent_version: CONSENT_VERSION, consent: { age16: true, account: true, research } }));
  expect(r.status).toBe(200);
  return cookieOf(r);
}
const counter = async (c: CounterId, extra: Record<string, unknown> = {}) => expect((await go.POST(post('go', { c, first: true, ...extra }))).status).toBe(200);
type Areas = Record<string, { n: number; u: 0 | 1 }>;
interface Person { who: 'account' | 'guest'; tmp: string; cookie?: string }
const guest = (): Person => ({ who: 'guest', tmp: uid() });
const account = async (research: boolean): Promise<Person> => ({ who: 'account', tmp: uid(), cookie: await signup(research) });
async function send(p: Person, steps: StepId[], areas: Areas = {}, src?: SrcId, batchId = uid()) {
  const body = {
    batch_id: batchId, build_version: '20261205-fixture', release_stage: 'prototype', events: [],
    tally: { who: p.who, tmp: p.tmp, sent_at: new Date(T0).toISOString(), ...(src ? { src } : {}),
      buckets: [{ t: new Date(T0).toISOString(), steps, sec: 0, nd: 0, areas: Object.fromEntries(Object.entries(areas).map(([k, v]) => [k, { n: v.n, s: 0, u: v.u }])) }] },
  };
  const r = await collect(post('collect', body, p.cookie));
  expect(r.status).toBe(200);
  return r;
}
const sendContact = (p: Person, packs: string[], value = `ng${nameSeq}.${Math.random().toString(36).slice(2, 8)}@example.com`) =>
  contact(post('contact', { kind: 'email', value, agree: true, consent_version: CONSENT_VERSION, tmp: p.tmp, paid_packs: packs }, p.cookie));
const sendSurvey = (p: Person, placement: 'demo_end' | 'exit', attempt = uid()) =>
  feedback(post('feedback', { attempt_id: attempt, survey_version: SURVEY.version, placement, stage: 'ab', trigger: placement === 'exit' ? 'menu' : 'end', who: p.who, tmp: p.tmp, answers: { notify: 'no', nostalgia10: 4, recommend: 8, improve: 'bí mật' } }, p.cookie));

// ---------- chụp số liệu ----------
const COLS = ['link', 'landing_u', 'enter', 'page1', 'page2', 'page3', 'page4', 'minutes', 'price_view', 'pay_click', 'contact', 'survey_end', 'survey_exit', 'threads', 'facebook', 'banbe',
  'signup_n', 'cta_n', 'cta_u', 'consent_u', 'guest_start_u', 'landing_d', 'checkouts'] as const;
const DAILY_KEYS = ['click_threads', 'click_facebook', 'click_banbe', 'landing_n', 'landing_u', 'landing_d', 'cta_n', 'cta_u', 'notice_n', 'notice_u', 'consent_n', 'consent_u',
  'signup_open_n', 'signup_open_u', 'guest_start_n', 'guest_start_u', 'signup_n'] as const;
type Snap = Record<string, number>;
async function snap(): Promise<Snap> {
  const r = await stats(new Request(`https://htx.test/api/stats?start=${DAY}`, { headers: { 'x-stats-key': 'sk' } }));
  expect(r.status).toBe(200);
  const s = await r.json();
  const out: Snap = {};
  expect(s.days[0].date).toBe(DAY);
  expect(s.days[0].values).toHaveLength(23);
  COLS.forEach((c, i) => { out[`col.${c}`] = s.days[0].values[i] ?? 0; });
  for (const p of s.packs) for (const f of ['views', 'payers', 'payers_contact', 'clicks', 'checkouts', 'checkout_share'] as const) out[`pack.${p.id}.${f}`] = p[f] ?? 0;
  out.viewers = s.viewers;
  for (const [k, v] of Object.entries(s.sources)) out[`sources.${k}`] = v as number;
  for (const a of s.areas) { out[`area.${a.code}.clicks`] = a.clicks; out[`area.${a.code}.people`] = a.people; }
  const d = store.daily.get(DAY) ?? {};
  for (const k of DAILY_KEYS) out[`daily.${k}`] = d[k] ?? 0;
  return out;
}
const delta = (a: Snap, b: Snap): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const v = Math.round(((b[k] ?? 0) - (a[k] ?? 0)) * 1e6) / 1e6;
    if (v !== 0) out[k] = v;
  }
  return out;
};
/** Chạy một tình huống: chụp, làm, chụp, so bảng chênh lệch với `expected` (khóa không ghi = phải bằng 0), in bảng. */
async function runCase(title: string, act: () => Promise<void>, expected: Record<string, number>) {
  const before = await snap();
  await act();
  const d = delta(before, await snap());
  console.log(`\n=== ${title} ===`);
  console.table(Object.entries(d).map(([cột, chênh_lệch]) => ({ cột, chênh_lệch })));
  expect(d).toEqual(expected);
}

describe('Fixture đo MVP: chênh lệch từng tình huống', () => {
  beforeAll(() => { expect(store.people.size).toBe(0); });

  it('1. bấm CTA rồi bỏ, không đăng ký', () => runCase('1 CTA rồi bỏ', async () => {
    await counter('landing', { day_first: true });
    await counter('cta');
  }, {
    'col.landing_u': 1, 'col.landing_d': 1, 'col.cta_n': 1, 'col.cta_u': 1,
    'daily.landing_n': 1, 'daily.landing_u': 1, 'daily.landing_d': 1, 'daily.cta_n': 1, 'daily.cta_u': 1,
    'area.landing.visit.clicks': 1, 'area.landing.visit.people': 1, 'area.landing.cta.clicks': 1, 'area.landing.cta.people': 1,
    'area.landing.src.direct.clicks': 1, 'area.landing.src.direct.people': 1,
  }));

  it('2. tạo tài khoản nhưng chưa vào game', () => runCase('2 có tài khoản, chưa vào game', async () => { await signup(true); }, {
    'col.signup_n': 1, 'daily.signup_n': 1, 'area.landing.signup.clicks': 1, 'area.landing.signup.people': 1,
  }));

  it('3. khách chơi hết màn 4 (enter, page1..4), vào từ link threads', () => runCase('3 guest xong màn 4', async () => {
    await send(guest(), ['enter', 'page1', 'page2', 'page3', 'page4'], {}, 'threads');
  }, {
    'col.enter': 1, 'col.page1': 1, 'col.page2': 1, 'col.page3': 1, 'col.page4': 1, 'sources.threads': 1,
    'area.guest.enter.clicks': 1, 'area.guest.enter.people': 1,
    'area.guest.page1.clicks': 1, 'area.guest.page1.people': 1, 'area.guest.page2.clicks': 1, 'area.guest.page2.people': 1,
    'area.guest.page3.clicks': 1, 'area.guest.page3.people': 1, 'area.guest.page4.clicks': 1, 'area.guest.page4.people': 1,
  }));

  it('4. replay màn 4: page4 lần hai của cùng một người không đổi gì', async () => {
    const g = guest();
    await send(g, ['enter', 'page1', 'page2', 'page3', 'page4'], {}, 'facebook');
    await runCase('4 replay màn 4', async () => { await send(g, ['page4']); await send(g, ['page4']); }, {});
  });

  it('5. chọn gói P2 nhưng chưa checkout (chỉ khu pack.P2)', () => runCase('5 chọn gói chưa checkout', async () => {
    await send(guest(), [], { 'pack.P2': { n: 1, u: 1 } });
  }, { 'pack.P2.clicks': 1, 'area.pack.P2.clicks': 1, 'area.pack.P2.people': 1 }));

  it('6. một người bấm checkout hai lần (pay.P1 n=2): người +1, lượt +2', () => runCase('6 checkout hai lần', async () => {
    await send(guest(), ['pay_click'], { 'pay.P1': { n: 2, u: 1 } });
  }, {
    'col.pay_click': 1, 'pack.P1.payers': 1, 'pack.P1.checkouts': 2, 'pack.P1.checkout_share': 1,
    'area.pay.P1.clicks': 2, 'area.pay.P1.people': 1, 'area.guest.pay_click.clicks': 1, 'area.guest.pay_click.people': 1,
  }));

  it('7. checkout hai gói P1, P3 rồi đăng ký nhận tin', async () => {
    const p = await account(false);
    await send(p, ['enter'], {}, 'banbe');
    await runCase('7 checkout P1+P3 rồi để lại liên hệ', async () => {
      await send(p, ['pay_click'], { 'pay.P1': { n: 1, u: 1 }, 'pay.P3': { n: 1, u: 1 } });
      expect(await (await sendContact(p, ['P1', 'P3'])).json()).toEqual({ ok: true, duplicate: false });
    }, {
      'col.pay_click': 1, 'col.contact': 1,
      'pack.P1.payers': 1, 'pack.P3.payers': 1, 'pack.P1.checkouts': 1, 'pack.P3.checkouts': 1,
      'pack.P1.payers_contact': 1, 'pack.P3.payers_contact': 1,
      'pack.P1.checkout_share': -0.25, 'pack.P3.checkout_share': 0.25,       // P1: 2/2 → 3/4; P3: 0 → 1/4
      'area.pay.P1.clicks': 1, 'area.pay.P1.people': 1, 'area.pay.P3.clicks': 1, 'area.pay.P3.people': 1,
    });
  });

  it('8. gửi khảo sát khi thoát: survey_exit +1, survey_end không đổi', () => runCase('8 khảo sát khi thoát', async () => {
    expect((await (await sendSurvey(guest(), 'exit')).json())).toEqual({ ok: true, duplicate: false });
  }, { 'col.survey_exit': 1, 'area.guest.survey_exit.clicks': 1, 'area.guest.survey_exit.people': 1, 'area.notify.exit.no.clicks': 1, 'area.notify.exit.no.people': 1 }));

  it('9. bấm Chơi ngay rồi bỏ ở màn tick Nghị định 13 (có notice, không consent, không enter)', () => runCase('9 bỏ ở màn Nghị định', async () => {
    await counter('landing', { day_first: true });
    await counter('cta');
    await counter('notice');
  }, {
    'col.landing_u': 1, 'col.landing_d': 1, 'col.cta_n': 1, 'col.cta_u': 1,
    'daily.landing_n': 1, 'daily.landing_u': 1, 'daily.landing_d': 1, 'daily.cta_n': 1, 'daily.cta_u': 1, 'daily.notice_n': 1, 'daily.notice_u': 1,
    'area.landing.visit.clicks': 1, 'area.landing.visit.people': 1, 'area.landing.cta.clicks': 1, 'area.landing.cta.people': 1,
    'area.landing.notice.clicks': 1, 'area.landing.notice.people': 1,
    'area.landing.src.direct.clicks': 1, 'area.landing.src.direct.people': 1,
  }));

  it('10. tick xong rồi Bỏ qua: vào game như khách (signup_n không đổi)', () => runCase('10 tick xong, Bỏ qua', async () => {
    await counter('consent');
    await counter('signup_open');
    await counter('guest_start');
    await send(guest(), ['enter'], {}, 'direct');
  }, {
    'col.consent_u': 1, 'col.guest_start_u': 1, 'col.enter': 1, 'sources.direct': 1,
    'daily.consent_n': 1, 'daily.consent_u': 1, 'daily.signup_open_n': 1, 'daily.signup_open_u': 1, 'daily.guest_start_n': 1, 'daily.guest_start_u': 1,
    'area.landing.consent.clicks': 1, 'area.landing.consent.people': 1, 'area.landing.signup_open.clicks': 1, 'area.landing.signup_open.people': 1,
    'area.landing.guest.clicks': 1, 'area.landing.guest.people': 1, 'area.guest.enter.clicks': 1, 'area.guest.enter.people': 1,
  }));

  it('11. tick xong rồi Tạo tài khoản (đồng ý nghiên cứu): vào game như người research', () => runCase('11 tick xong, Tạo tài khoản', async () => {
    await counter('consent');
    await counter('signup_open');
    const p = await account(true);
    await send(p, ['enter'], {}, 'facebook');
  }, {
    'col.consent_u': 1, 'col.signup_n': 1, 'col.enter': 1, 'sources.facebook': 1,
    'daily.consent_n': 1, 'daily.consent_u': 1, 'daily.signup_open_n': 1, 'daily.signup_open_u': 1, 'daily.signup_n': 1,
    'area.landing.consent.clicks': 1, 'area.landing.consent.people': 1, 'area.landing.signup_open.clicks': 1, 'area.landing.signup_open.people': 1,
    'area.landing.signup.clicks': 1, 'area.landing.signup.people': 1,
  }));

  it('liên hệ gửi hai lần (kể cả viết hoa khác): lần hai báo duplicate, không đếm thêm', async () => {
    const p = await account(false);
    await send(p, ['enter']);
    const value = 'trung.lap@example.com';
    expect(await (await sendContact(p, ['P2'], value)).json()).toEqual({ ok: true, duplicate: false });
    await runCase('liên hệ gửi lần hai', async () => {
      expect(await (await sendContact(p, ['P2'], value)).json()).toEqual({ ok: true, duplicate: true });
      expect(await (await sendContact(p, ['P2'], 'TRUNG.LAP@Example.com')).json()).toEqual({ ok: true, duplicate: true });   // chuẩn hóa chữ hoa
    }, {});
    expect(store.cols.contacts.size).toBeGreaterThanOrEqual(2);
    expect([...store.cols.contacts.values()].filter((c) => c.value === value)).toHaveLength(1);
  });

  it('khảo sát gửi hai lần cùng attempt_id: survey_end chỉ +1', async () => {
    const g = guest();
    await send(g, ['enter', 'page4']);
    const attempt = uid();
    await runCase('khảo sát cuối game lần đầu', async () => {
      expect(await (await sendSurvey(g, 'demo_end', attempt)).json()).toEqual({ ok: true, duplicate: false });
    }, { 'col.survey_end': 1, 'area.guest.survey_end.clicks': 1, 'area.guest.survey_end.people': 1, 'area.notify.end.no.clicks': 1, 'area.notify.end.no.people': 1,
      'area.nps.answers.clicks': 1, 'area.nps.answers.people': 1, 'area.nps.passives.clicks': 1, 'area.nps.passives.people': 1 });
    await runCase('khảo sát cùng attempt_id lần hai', async () => {
      expect(await (await sendSurvey(g, 'demo_end', attempt)).json()).toEqual({ ok: true, duplicate: true });
    }, {});
    expect([...store.cols.feedback.keys()].filter((k) => k === attempt)).toHaveLength(1);
  });

  it('gửi lại cùng batch_id không cộng đôi', async () => {
    const g = guest();
    const id = uid();
    await send(g, ['enter'], { 'price.topup': { n: 1, u: 1 } }, 'threads', id);
    await runCase('gửi lại cùng batch_id', async () => { await send(g, ['enter'], { 'price.topup': { n: 1, u: 1 } }, 'threads', id); }, {});
  });
});
