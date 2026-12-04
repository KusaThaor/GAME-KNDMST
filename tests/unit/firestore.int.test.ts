/**
 * Kiểm thử tích hợp với Firestore Emulator (chạy thật, không giả lập).
 * Chỉ chạy khi có FIRESTORE_EMULATOR_HOST, ví dụ:
 *   firebase emulators:exec --only firestore --project demo-htx "npx vitest run tests/unit/firestore.int.test.ts"
 */
import { describe, expect, it, vi } from 'vitest';
import { makeCollectHandler } from '../../api/_lib/collect';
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
