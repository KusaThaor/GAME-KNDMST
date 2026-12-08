/**
 * Kiểm thử tích hợp với Firestore Emulator (chạy thật, không giả lập).
 * Chỉ chạy khi có FIRESTORE_EMULATOR_HOST, ví dụ:
 *   firebase emulators:exec --only firestore --project demo-htx "npx vitest run tests/unit/firestore.int.test.ts"
 */
import { describe, expect, it, vi } from 'vitest';
import { makeCollectHandler } from '../../api/_lib/collect';
import { makeContactHandler } from '../../api/_lib/contact';
import { makeFeedbackHandler } from '../../api/_lib/feedback';
import { makeStatsHandler } from '../../api/_lib/stats';
import { CONSENT_VERSION } from '../../src/config/consent';
import { SURVEY } from '../../src/config/survey';
import { signToken } from '../../api/_lib/http';
import { COLLECTIONS, colName, firestoreStore, getDb } from '../../api/_lib/firestore';

const enabled = !!process.env.FIRESTORE_EMULATOR_HOST;
const u = () => crypto.randomUUID();
const SECRET = 'test-secret-'.padEnd(40, 'x');

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });      // lần gọi đầu mở kết nối gRPC, máy yếu có thể lâu
describe.skipIf(!enabled)('Firestore (emulator): collect', () => {
  it('research: ghi lô event kèm aid, chống ghi trùng, lưu đúng environment, collection có tiền tố test_', async () => {
    const h = makeCollectHandler({ store: () => firestoreStore('test'), environment: 'test', serverBuild: 'emu0001', secret: () => SECRET });
    const aid = u();
    const batch = {
      batch_id: u(), build_version: '20261113-emu0001', release_stage: 'prototype',
      events: [{ event_id: u(), name: 'pipeline_test', client_time: new Date().toISOString(), visitor_id: u(), session_id: u(), props: { source: 'vitest' } }],
      tally: { who: 'account', tmp: u(), sent_at: new Date().toISOString(), buckets: [{ t: new Date().toISOString(), steps: ['enter'], sec: 5, nd: 1, areas: { shop: { n: 1, s: 2, u: 1 } } }] },
    };
    const cookie = `vku_s=${signToken(SECRET, { aid, res: true, int: false, exp: Date.now() + 1e9 })}`;
    const req = () => new Request('http://localhost/api/collect', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(batch) });
    const r1 = await h(req());
    expect(await r1.json()).toMatchObject({ ok: true, duplicate: false, accepted: 1 });
    expect(await (await h(req())).json()).toMatchObject({ ok: true, duplicate: true });

    const snap = await getDb().collection(colName('test', COLLECTIONS.batches)).doc(batch.batch_id).get();
    expect(snap.data()).toMatchObject({ aid, environment: 'test', event_count: 1 });
    const person = (await getDb().collection(colName('test', COLLECTIONS.people)).doc(aid).get()).data()!;
    expect(person.areas.shop).toEqual({ n: 1, s: 2, u: 1 });          // gửi lại không cộng đôi
    expect(person.secs[Object.keys(person.secs)[0]]).toBe(5);
  });
});

describe.skipIf(!enabled)('Firestore (emulator): liên hệ, phiếu A→AB, /api/stats', () => {
  const deps = { store: () => firestoreStore('test'), environment: 'test' as const, secret: () => SECRET, statsKey: () => 'sk' };
  const post = (path: string, body: unknown) => new Request(`http://localhost/api/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const col = (name: keyof typeof COLLECTIONS) => getDb().collection(colName('test', COLLECTIONS[name]));

  it('khách để lại Email + Zalo: hai document, một lead; gửi lại là duplicate; quá giới hạn bị chặn', async () => {
    const h = makeContactHandler(deps);
    const tmp = u(), mail = `${u().slice(0, 8)}@example.com`;
    const body = { who: 'guest', email: mail, zalo: `091${String(Date.now()).slice(-7)}`, agree: true, consent_version: CONSENT_VERSION, tmp, paid_packs: [] };
    expect(await (await h(post('contact', body))).json()).toEqual({ ok: true, duplicate: false });
    expect(await (await h(post('contact', body))).json()).toEqual({ ok: true, duplicate: true });
    const docs = (await col('contacts').where('value', '==', mail).get()).docs;
    expect(docs).toHaveLength(1);
    expect((await col('contacts').where('lead', '==', docs[0].data().lead).get()).size).toBe(2);
    expect((await col('people').doc(tmp).get()).data()!.first.contact).toBeTruthy();
    const over = await h(post('contact', { ...body, email: `a-${mail}`, zalo: '', }));
    expect(over.status).toBe(200);
    const over2 = await h(post('contact', { ...body, email: `b-${mail}`, zalo: '' }));
    expect(over2.status).toBe(200);
    expect((await h(post('contact', { ...body, email: `c-${mail}`, zalo: '' }))).status).toBe(400);
  });

  it('phiếu a rồi ab cùng attempt_id là một document; /api/stats ghi được cache (không mảng lồng mảng)', async () => {
    const f = makeFeedbackHandler(deps);
    const form = { attempt_id: u(), survey_version: SURVEY.version, placement: 'demo_end', stage: 'a', trigger: 'end', who: 'guest', tmp: u(), answers: { notify: 'yes' } };
    expect(await (await f(post('feedback', form))).json()).toEqual({ ok: true, duplicate: false });
    expect(await (await f(post('feedback', { ...form, stage: 'ab', answers: { notify: 'yes', nostalgia10: 8, recommend: 9 } }))).json()).toEqual({ ok: true, duplicate: false });
    expect((await col('feedback').doc(form.attempt_id).get()).data()).toMatchObject({ stage: 'ab', answers: { recommend: 9 } });
    await col('cache').doc('stats').delete();
    const stats = makeStatsHandler(deps);
    const get = () => stats(new Request('http://localhost/api/stats', { headers: { 'x-stats-key': 'sk' } }));
    const first = await get();
    expect(first.status).toBe(200);
    expect((await col('cache').doc('stats').get()).exists).toBe(true);
    expect((await first.json()).extra.rows).toHaveLength(11);
    expect((await get()).status).toBe(200);                                  // đọc lại từ cache
  });
});
