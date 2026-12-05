/**
 * Kịch bản đo MVP trên Firestore Emulator: auth (khóa song song), collect, feedback, contact, go, stats.
 *   firebase emulators:exec --only firestore --project demo-htx "npx vitest run tests/unit/metrics.int.test.ts"
 */
import { describe, expect, it, vi } from 'vitest';
import { makeAuthHandler } from '../../api/_lib/auth';
import { makeCollectHandler } from '../../api/_lib/collect';
import { makeContactHandler } from '../../api/_lib/contact';
import { makeFeedbackHandler } from '../../api/_lib/feedback';
import { COLLECTIONS, colName, firestoreStore, getDb } from '../../api/_lib/firestore';
import { makeGoHandler } from '../../api/_lib/go';
import { makeStatsHandler } from '../../api/_lib/stats';
import { CONSENT_VERSION } from '../../src/config/consent';
import { SURVEY } from '../../src/config/survey';

const enabled = !!process.env.FIRESTORE_EMULATOR_HOST;
const SECRET = 'test-secret-'.padEnd(40, 'x');
const u = () => crypto.randomUUID();
const UA = 'Mozilla/5.0 (Windows NT 10.0) Chrome/120';
const deps = { environment: 'test' as const, store: () => firestoreStore('test'), secret: () => SECRET, teamKey: () => 'tk', statsKey: () => 'sk' };
const post = (path: string, body: unknown, cookie?: string) => new Request(`http://localhost/api/${path}`, {
  method: 'POST', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body),
});
const cookieOf = (r: Response) => r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
const signup = (username: string, research: boolean) => ({ action: 'signup', username, password: 'mat-khau-dai-123', consent_version: CONSENT_VERSION, consent: { age16: true, account: true, research } });

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });      // lần gọi đầu mở kết nối gRPC, máy yếu có thể lâu
describe.skipIf(!enabled)('Đo MVP (emulator)', () => {
  const auth = makeAuthHandler(deps), collect = makeCollectHandler({ ...deps, serverBuild: 'emu' });
  const feedback = makeFeedbackHandler(deps), contact = makeContactHandler(deps), go = makeGoHandler(deps);
  const sfx = u().slice(0, 8).replace(/-/g, '');
  const now = () => new Date().toISOString();
  const tally = (who: 'account' | 'guest', tmp: string, steps: string[] = ['enter']) =>
    ({ who, tmp, sent_at: now(), buckets: [{ t: now(), steps, sec: 60, nd: 1, areas: { 'price.topup': { n: 1, s: 10, u: 1 }, 'pay.P1': { n: 1, s: 0, u: 1 } } }] });

  it('mật khẩu sai gửi song song: Firestore chỉ cho 5 lượt, sau đó khóa', async () => {
    const name = `khoa_${sfx}`;
    expect((await auth(post('auth', signup(name, true)))).status).toBe(200);
    const rs = await Promise.all(Array.from({ length: 10 }, () => auth(post('auth', { action: 'login', username: name, password: 'sai-mat-khau-1' }))));
    const codes = rs.map((r) => r.status);
    expect(codes.filter((c) => c === 401).length).toBeLessThanOrEqual(4);
    expect(codes.filter((c) => c === 429).length).toBeGreaterThanOrEqual(6);
    const acc = (await getDb().collection(colName('test', COLLECTIONS.accounts)).doc(name).get()).data()!;
    expect(acc.fails).toBe(5);
    expect(acc.lock_until_ms).toBeGreaterThan(Date.now());
    expect((await auth(post('auth', { action: 'login', username: name, password: 'mat-khau-dai-123' }))).status).toBe(429);
  });

  it('người từ chối nghiên cứu: aid chỉ nằm ở accounts/contacts, không có event_batches; stats không lộ liên hệ', async () => {
    const name = `tu_choi_${sfx}`;
    const su = await auth(post('auth', signup(name, false)));
    const cookie = cookieOf(su);
    const acc = (await getDb().collection(colName('test', COLLECTIONS.accounts)).doc(name).get()).data()!;
    const tmp = u();
    const ev = { event_id: u(), name: 'pipeline_test', client_time: now(), visitor_id: u(), session_id: u(), props: {} };
    const b = { batch_id: u(), build_version: '20261205-emu', release_stage: 'prototype', events: [ev], tally: tally('account', tmp) };
    expect((await collect(post('collect', b, cookie))).status).toBe(200);
    expect((await collect(post('collect', b, cookie))).status).toBe(200);          // gửi lại
    const fb = { attempt_id: u(), survey_version: SURVEY.version, placement: 'demo_end', who: 'account', tmp, answers: { nostalgia: 4, play_again: 5, favorite_page: 'd.g06.01', recommend: true, comment: 'bí mật' } };
    expect((await feedback(post('feedback', fb, cookie))).status).toBe(200);
    const ct = { kind: 'email', value: `ng.${sfx}@example.com`, agree: true, consent_version: CONSENT_VERSION, tmp, paid_packs: ['P1'] };
    expect(await (await contact(post('contact', ct, cookie))).json()).toEqual({ ok: true, duplicate: false });
    expect(await (await contact(post('contact', ct, cookie))).json()).toEqual({ ok: true, duplicate: true });

    const db = getDb();
    const holders: string[] = [];
    for (const c of Object.values(COLLECTIONS)) {
      for (const d of (await db.collection(colName('test', c)).get()).docs) {
        if (JSON.stringify(d.data()).includes(acc.aid) || d.id === acc.aid) holders.push(c);
      }
    }
    expect([...new Set(holders)].sort()).toEqual(['accounts', 'contacts']);
    expect((await db.collection(colName('test', COLLECTIONS.batches)).doc(b.batch_id).get()).exists).toBe(false);
    const person = (await db.collection(colName('test', COLLECTIONS.people)).doc(tmp).get()).data()!;
    expect(person).toMatchObject({ kind: 'account', paid_contact: ['P1'] });
    expect(person.areas['price.topup'].n).toBe(1);                                 // gửi lại không cộng đôi
    expect(person.first).toMatchObject({ enter: expect.any(String), survey_end: expect.any(String), contact: expect.any(String) });

    const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const stats = makeStatsHandler(deps);
    const s = await (await stats(new Request(`http://localhost/api/stats?start=${today}`, { headers: { 'x-stats-key': 'sk' } }))).json();
    expect(s.days[0].values[2]).toBeGreaterThanOrEqual(1);
    const text = JSON.stringify(s);
    expect(text).not.toContain(sfx);
    expect(text).not.toContain(acc.aid);
  });

  it('go: đếm bằng increment nguyên tử; robot không đếm', async () => {
    const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const ref = getDb().collection(colName('test', COLLECTIONS.daily)).doc(today);
    const before = (await ref.get()).data()?.click_threads ?? 0;
    const hit = (ua: string) => go.GET(new Request('http://localhost/api/go?s=threads', { headers: { 'user-agent': ua } }));
    await Promise.all([hit(UA), hit(UA), hit(UA), hit('facebookexternalhit/1.1')]);
    expect((await ref.get()).data()!.click_threads).toBe(before + 3);
  });
});
