import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BATCH_MAX, csvCell, deleteContact, deleteUser, exportContacts, isInsideRoot, purge, showUser, withdrawGuest, withdrawUser, type Batch, type Col, type Ctx, type Db, type Query, type Ref, type Snap } from '../../tools/admin/commands';
import { HELP, parseArgs, run } from '../../tools/admin/cli';
import { buildStats } from '../../api/_lib/stats';
import type { PersonDoc } from '../../api/_lib/store';

const DEL = Symbol('delete');
type Data = Record<string, any>;   // eslint-disable-line @typescript-eslint/no-explicit-any

/** Firestore giả trong bộ nhớ: đủ cho các lệnh quản trị. */
function fakeDb() {
  const store = new Map<string, Map<string, Data>>();
  const batches: number[] = [];
  const colMap = (n: string) => { if (!store.has(n)) store.set(n, new Map()); return store.get(n)!; };
  const mkRef = (c: string, id: string): Ref => ({
    id,
    async get() { return mkSnap(c, id); },
    async update(d) { const m = colMap(c); if (!m.has(id)) throw new Error('NOT_FOUND'); const cur = { ...m.get(id)! }; for (const [k, v] of Object.entries(d)) { if (v === DEL) delete cur[k]; else cur[k] = structuredClone(v); } m.set(id, cur); },
    async set(d) { colMap(c).set(id, structuredClone(d)); },
  });
  const mkSnap = (c: string, id: string): Snap => ({ id, exists: colMap(c).has(id), data: () => (colMap(c).has(id) ? structuredClone(colMap(c).get(id)) : undefined), ref: mkRef(c, id) });
  const query = (c: string, filters: [string, unknown][], max?: number): Query => ({
    async get() { let ids = [...colMap(c)].filter(([, d]) => filters.every(([f, v]) => d[f] === v)).map(([id]) => id); if (max) ids = ids.slice(0, max); return { docs: ids.map((i) => mkSnap(c, i)), size: ids.length }; },
    limit: (n) => query(c, filters, n),
    where: (f, _op, v) => query(c, [...filters, [f, v]], max),
  });
  const db: Db = {
    collection(n): Col { return { ...query(n, []), doc: (id) => mkRef(n, id) }; },
    batch(): Batch {
      const refs: { c: string; id: string }[] = [], sets: [Ref, Data][] = [];
      return { set(r, d) { sets.push([r, d]); }, delete(r) { const owner = [...store].find(([, m]) => m.has(r.id)); refs.push({ c: owner?.[0] ?? '', id: r.id }); }, async commit() { for (const [r, d] of sets) await r.set(d); if (refs.length) batches.push(refs.length); for (const r of refs) store.get(r.c)?.delete(r.id); } };
    },
  };
  return { db, store, batches, put: (c: string, id: string, d: Data) => colMap(c).set(id, structuredClone(d)), get: (c: string, id: string) => colMap(c).get(id), size: (c: string) => colMap(c).size };
}

const ROOT = resolve('C:/fake/repo');
const OUT = mkdtempSync(join(tmpdir(), 'admin-test-'));
function setup(env: 'test' | 'production' = 'test', root = ROOT) {
  const f = fakeDb();
  const lines: string[] = [];
  const c: Ctx = { db: f.db, env, projectId: 'demo-x', root, out: (l) => lines.push(l), deleteField: DEL, now: () => 1_700_000_000_000 };
  return { f, c, lines, text: () => lines.join('\n') };
}
const P = 'test_';
function seedUser(f: ReturnType<typeof fakeDb>, name = 'mai', aid = 'aid-1', research = true) {
  f.put(`${P}accounts`, name, { aid, hash: 'HASH-SECRET', salt: 'SALT-SECRET', scrypt: { N: 1, r: 1, p: 1, len: 64 }, created_ms: 1_765_000_000_000, consent: { version: 'v1', at_ms: 1_765_000_000_000, age16: true, account: true, research }, internal: false, fails: 0, lock_until_ms: 0 });
  f.put(`${P}people`, aid, { kind: 'research', internal: false, first: { enter: '2026-12-06' }, secs: {}, pd: {}, areas: {}, paid_contact: [], batches: [], updated_ms: 1 });
  f.put(`${P}event_batches`, 'b1', { aid, events: [] });
  f.put(`${P}event_batches`, 'b2', { aid, events: [] });
  f.put(`${P}event_batches`, 'other', { aid: 'someone-else' });
  f.put(`${P}feedback`, 'f1', { aid, answers: {} });
  f.put(`${P}feedback`, 'f2', { answers: {} });
  f.put(`${P}contacts`, 'c1', { kind: 'email', value: 'mai@example.com', aid, consent_version: 'v1', agreed_ms: 1_765_000_000_000, internal: false });
  f.put(`${P}contacts`, 'c2', { kind: 'zalo', value: '0912345678', aid: 'someone-else', consent_version: 'v1', agreed_ms: 1_765_000_000_000, internal: false });
}

describe('admin: tiện ích', () => {
  it('csvCell chặn công thức và bao dấu nháy', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+84')).toBe("'+84");
    expect(csvCell('-1')).toBe("'-1");
    expect(csvCell('@a')).toBe("'@a");
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell(null)).toBe('');
    expect(csvCell('mai@example.com')).toBe('mai@example.com');
  });
  it('isInsideRoot', () => {
    expect(isInsideRoot(join(ROOT, 'a.csv'), ROOT)).toBe(true);
    expect(isInsideRoot(join(ROOT, 'x', '..', 'y', 'a.csv'), ROOT)).toBe(true);
    expect(isInsideRoot(join(OUT, 'a.csv'), ROOT)).toBe(false);
    expect(isInsideRoot('C:/fake/repo-other/a.csv', ROOT)).toBe(false);
  });
  it('parseArgs và --help', async () => {
    expect(parseArgs(['user', 'mai', '--env', 'test', '--yes'])).toEqual({ cmd: 'user', pos: ['mai'], flags: { env: 'test', yes: true } });
    expect(() => parseArgs(['user', '--env'])).toThrow();
    expect(HELP).toContain('--env');
    expect(await run(['--help'])).toBe(0);
  });
  it('run: thiếu --env, lệnh lạ, thiếu khóa, khóa nằm trong dự án', async () => {
    expect(await run(['user', 'mai'], {})).toBe(1);
    expect(await run(['hello', '--env', 'test'], {})).toBe(1);
    expect(await run(['user', 'mai', '--env', 'test'], {})).toBe(1);                 // không có FIREBASE_SERVICE_ACCOUNT_FILE
    expect(await run(['user', 'mai', '--env', 'test'], { FIREBASE_SERVICE_ACCOUNT_FILE: resolve('package.json') })).toBe(1);   // nằm trong repo
  });
});

describe('admin: contacts', () => {
  it('xuất CSV UTF-8 có BOM, giờ VN, chặn công thức', async () => {
    const { f, c } = setup();
    f.put(`${P}contacts`, 'a', { kind: 'email', value: 'a@b.vn', aid: 'x', consent_version: 'v1', agreed_ms: Date.UTC(2026, 11, 6, 17, 30, 0), internal: false });   // 00:30 ngày 07 giờ VN
    f.put(`${P}contacts`, 'b', { kind: 'email', value: '=cmd|x', aid: 'y', consent_version: 'v1', agreed_ms: Date.UTC(2026, 11, 7), internal: true });
    const file = join(OUT, 'c.csv');
    expect(await exportContacts(c, file)).toBe(2);
    const raw = readFileSync(file);
    expect([raw[0], raw[1], raw[2]]).toEqual([0xef, 0xbb, 0xbf]);
    const text = raw.toString('utf8').slice(1);
    expect(text).toContain('a@b.vn,2026-12-07 00:30:00,v1,không');
    expect(text).toContain("'=cmd|x,2026-12-07 07:00:00,v1,có");
    expect(text).not.toMatch(/aid|"x"|,y,/);
  });
  it('từ chối ghi trong thư mục dự án', async () => {
    const { c } = setup();
    await expect(exportContacts(c, join(ROOT, 'c.csv'))).rejects.toThrow(/thư mục dự án/);
  });
});

describe('admin: user', () => {
  it('hiển thị đếm, không in hash/salt, xuất JSON không có hash/salt', async () => {
    const { f, c, text } = setup();
    seedUser(f);
    const file = join(OUT, 'u.json');
    await showUser(c, ' MAI ', file);
    expect(text()).toContain('event_batches=2, feedback=1, contacts=1');
    expect(text()).not.toMatch(/SECRET/);
    const json = readFileSync(file, 'utf8');
    expect(json).not.toMatch(/SECRET|"hash"|"salt"/);
    expect(JSON.parse(json).event_batches).toHaveLength(2);
    expect(existsSync(file)).toBe(true);
  });
  it('tài khoản không có → báo lỗi', async () => {
    const { c } = setup();
    await expect(showUser(c, 'khongco')).rejects.toThrow(/Không có tài khoản/);
  });
  it('xuất JSON vào trong dự án bị từ chối', async () => {
    const { f, c } = setup();
    seedUser(f);
    await expect(showUser(c, 'mai', join(ROOT, 'u.json'))).rejects.toThrow(/thư mục dự án/);
  });
});

describe('admin: user-delete', () => {
  it('mặc định chạy thử, không xóa', async () => {
    const { f, c, text } = setup();
    seedUser(f);
    expect(await deleteUser(c, 'mai', false)).toBe(0);
    expect(text()).toContain('CHẠY THỬ');
    expect(f.size(`${P}event_batches`)).toBe(3);
  });
  it('--yes xóa đúng dữ liệu của người đó, giữ dữ liệu người khác, account xóa cuối', async () => {
    const { f, c, text } = setup();
    seedUser(f);
    expect(await deleteUser(c, 'mai', true)).toBe(0);
    expect(f.get(`${P}accounts`, 'mai')).toBeUndefined();
    expect(f.get(`${P}people`, 'aid-1')).toBeUndefined();
    expect([...f.store.get(`${P}event_batches`)!.keys()]).toEqual(['other']);
    expect([...f.store.get(`${P}feedback`)!.keys()]).toEqual(['f2']);
    expect([...f.store.get(`${P}contacts`)!.keys()]).toEqual(['c2']);
    expect(text()).toContain('accounts=0, people=0, event_batches=0, feedback=0, contacts=0');
    expect(f.batches.at(-1)).toBe(1);        // lô cuối chỉ có document tài khoản
  });
  it('chạy lại sau khi bị ngắt (dữ liệu con đã mất, account còn) vẫn xong', async () => {
    const { f, c } = setup();
    seedUser(f);
    f.store.get(`${P}event_batches`)!.delete('b1');
    f.store.get(`${P}people`)!.delete('aid-1');
    expect(await deleteUser(c, 'mai', true)).toBe(0);
    expect(f.get(`${P}accounts`, 'mai')).toBeUndefined();
  });
});

describe('admin: user-withdraw', () => {
  it('đặt withdrawn, bỏ consent.research, xóa batches, gỡ aid khỏi feedback; giữ contacts', async () => {
    const { f, c } = setup();
    seedUser(f);
    expect(await withdrawUser(c, 'mai', false)).toBe(0);
    expect(f.get(`${P}people`, 'aid-1')!.withdrawn).toBeUndefined();
    expect(await withdrawUser(c, 'mai', true)).toBe(0);
    expect(f.get(`${P}accounts`, 'mai')!.consent).toMatchObject({ research: false, account: true, version: 'v1' });
    expect(f.get(`${P}people`, 'aid-1')).toMatchObject({ withdrawn: true, kind: 'research' });
    expect([...f.store.get(`${P}event_batches`)!.keys()]).toEqual(['other']);
    expect('aid' in f.get(`${P}feedback`, 'f1')!).toBe(false);
    expect(f.get(`${P}feedback`, 'f1')!.answers).toEqual({});
    expect(f.size(`${P}contacts`)).toBe(2);
    expect(await withdrawUser(c, 'mai', true)).toBe(0);      // làm lại không sao
  });
  it('số đếm chuyển sang bản ghi ẩn danh: /api/stats ra y như trước, bản ghi theo mã tài khoản trống', async () => {
    const { f, c } = setup();
    seedUser(f);
    f.put(`${P}people`, 'aid-1', { kind: 'research', internal: false, first: { enter: '2026-12-06', page1: '2026-12-07', price_view: '2026-12-07', pay_click: '2026-12-07', contact: '2026-12-08' },
      secs: { '2026-12-06': 620.5, '2026-12-07': 90 }, pd: {}, areas: { 'price.topup': { n: 3, s: 41, u: 0 }, 'pack.P2': { n: 2, s: 0, u: 0 }, 'pay.P2': { n: 2, s: 0, u: 0 } }, paid_contact: [], batches: ['x'], updated_ms: 5 });
    const stats = () => { const s = buildStats([...f.store.get(`${P}people`)!.values()] as PersonDoc[], {}, Date.parse('2026-12-10T12:00:00+07:00'), 'test'); return { days: s.days, packs: s.packs, areas: s.areas }; };
    const before = stats();
    expect(before.packs[1]).toMatchObject({ payers: 1, payers_contact: 1, clicks: 2 });
    await withdrawUser(c, 'mai', true);
    await withdrawUser(c, 'mai', true);                      // chạy lại không nhân đôi
    expect(stats()).toEqual(before);
    expect(f.size(`${P}people`)).toBe(2);
    expect(f.get(`${P}people`, 'aid-1')).toMatchObject({ withdrawn: true, first: {}, secs: {}, areas: {} });
    const anon = [...f.store.get(`${P}people`)!].find(([id]) => id !== 'aid-1')!;
    expect(JSON.stringify(anon)).not.toContain('aid-1');
    expect(anon[1].updated_ms % 86400_000).toBe(0);
  });
  it('chưa có people → tạo document đủ trường để server không lỗi', async () => {
    const { f, c } = setup();
    seedUser(f);
    f.store.get(`${P}people`)!.delete('aid-1');
    await withdrawUser(c, 'mai', true);
    expect(f.get(`${P}people`, 'aid-1')).toMatchObject({ withdrawn: true, first: {}, batches: [], paid_contact: [] });
  });
});

describe('admin: guest-withdraw', () => {
  const GID = 'abcdef12-0000-4000-8000-000000000000';
  const seedGuest = (f: ReturnType<typeof setup>['f']) => {
    seedUser(f);
    f.put(`${P}people`, GID, { kind: 'research', internal: false, first: { enter: '2026-12-07', page1: '2026-12-07' }, secs: { '2026-12-07': 90 }, pd: {}, areas: { 'price.topup': { n: 1, s: 5, u: 0 } }, paid_contact: [], batches: ['x'], updated_ms: 5 });
    f.put(`${P}event_batches`, 'gb1', { aid: GID });
    f.put(`${P}feedback`, 'gf1', { aid: GID, answers: {} });
  };
  it('chạy thử không đổi gì; --yes: withdrawn, xóa event_batches, gỡ aid khỏi feedback, số đếm sang bản ghi khách ẩn danh', async () => {
    const { f, c } = setup();
    seedGuest(f);
    expect(await withdrawGuest(c, 'khach_abcdef', false)).toBe(0);
    expect(f.get(`${P}people`, GID)!.withdrawn).toBeUndefined();
    expect(await withdrawGuest(c, 'KHACH_ABCDEF', true)).toBe(0);
    expect(f.get(`${P}people`, GID)).toMatchObject({ withdrawn: true, first: {}, secs: {}, areas: {} });
    expect(f.get(`${P}event_batches`, 'gb1')).toBeUndefined();
    expect('aid' in f.get(`${P}feedback`, 'gf1')!).toBe(false);
    const anon = [...f.store.get(`${P}people`)!].find(([id]) => id !== GID && id !== 'aid-1')!;
    expect(anon[1]).toMatchObject({ kind: 'guest', first: { enter: '2026-12-07' } });
    expect(JSON.stringify(anon)).not.toContain(GID);
    expect(await withdrawGuest(c, 'khach_abcdef', true)).toBe(0);      // làm lại không nhân đôi
    expect(f.size(`${P}people`)).toBe(3);
  });
  it('mã sai, không có, trùng, hoặc là của tài khoản → lỗi rõ, không đổi gì', async () => {
    const { f, c } = setup();
    seedGuest(f);
    await expect(withdrawGuest(c, 'xyz', true)).rejects.toThrow(/không hợp lệ/);
    await expect(withdrawGuest(c, 'khach_ffffff', true)).rejects.toThrow(/Không có khách/);
    f.put(`${P}people`, 'abcdef99-0000-4000-8000-000000000000', { kind: 'research', internal: false, first: {}, secs: {}, pd: {}, areas: {}, paid_contact: [], batches: [], updated_ms: 1 });
    await expect(withdrawGuest(c, 'khach_abcdef', true)).rejects.toThrow(/khớp 2 người/);
    await expect(withdrawGuest(c, 'aid-1', true)).rejects.toThrow();     // 'aid-1' không phải hex → từ chối
    expect(f.get(`${P}people`, GID)!.withdrawn).toBeUndefined();
  });
});

describe('admin: contact-delete', () => {
  it('tìm theo giá trị đã chuẩn hóa như API', async () => {
    const { f, c } = setup();
    seedUser(f);
    expect(await deleteContact(c, ' MAI@Example.com ', false)).toBe(0);
    expect(f.size(`${P}contacts`)).toBe(2);
    expect(await deleteContact(c, ' MAI@Example.com ', true)).toBe(0);
    expect(f.get(`${P}contacts`, 'c1')).toBeUndefined();
    expect(await deleteContact(c, '+84 912 345 678', true)).toBe(0);
    expect(f.size(`${P}contacts`)).toBe(0);
  });
  it('liên hệ sai định dạng → lỗi; không thấy → báo, mã 0', async () => {
    const { c, text } = setup();
    await expect(deleteContact(c, 'abc', true)).rejects.toThrow(/không hợp lệ/);
    expect(await deleteContact(c, 'x@y.vn', true)).toBe(0);
    expect(text()).toContain('Không tìm thấy');
  });
});

describe('admin: purge', () => {
  const seedAll = (f: ReturnType<typeof fakeDb>, env: string, n: number) => { for (const name of ['accounts', 'people', 'daily', 'event_batches', 'contacts', 'feedback', 'cache']) for (let i = 0; i < n; i++) f.put(`${env}_${name}`, `d${i}`, { i }); };
  it('chạy thử đếm theo collection, không xóa; thiếu confirm không xóa', async () => {
    const { f, c, text } = setup();
    seedAll(f, 'test', 3);
    expect(await purge(c, false, undefined)).toBe(0);
    expect(await purge(c, true, 'xoa het test')).toBe(0);
    expect(await purge(c, true, 'XOA HET production')).toBe(0);
    expect(text()).toContain('test_accounts: 3 document');
    expect(f.size('test_people')).toBe(3);
  });
  it('xóa thật theo lô ≤400, chỉ môi trường được chọn', async () => {
    const { f, c } = setup('test');
    seedAll(f, 'test', 3);
    for (let i = 0; i < 1000; i++) f.put('test_people', `p${i}`, {});
    seedAll(f, 'production', 2);
    expect(await purge(c, true, 'XOA HET test')).toBe(0);
    for (const name of ['accounts', 'people', 'daily', 'event_batches', 'contacts', 'feedback', 'cache']) expect(f.size(`test_${name}`)).toBe(0);
    expect(f.size('production_people')).toBe(2);
    expect(Math.max(...f.batches)).toBeLessThanOrEqual(BATCH_MAX);
    expect(f.batches.length).toBeGreaterThanOrEqual(3);
  });
  it('production cần đúng cụm của production', async () => {
    const { f, c } = setup('production');
    seedAll(f, 'production', 1);
    await purge(c, true, 'XOA HET test');
    expect(f.size('production_people')).toBe(1);
    await purge(c, true, 'XOA HET production');
    expect(f.size('production_people')).toBe(0);
  });
});
