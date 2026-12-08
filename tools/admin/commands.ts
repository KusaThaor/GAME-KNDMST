/**
 * Các lệnh quản trị. Mọi hàm nhận Firestore qua `Ctx` (không tự kết nối) nên test được bằng bản giả trong bộ nhớ.
 * Tên collection lấy từ api/_lib/firestore.ts để không lệch với server.
 */
import { randomUUID } from 'node:crypto';
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { normalizeEmail, normalizeUsername, normalizeZalo } from '../../shared/api.js';
import type { AppEnvironment } from '../../shared/events.js';
import { COLLECTIONS, colName } from '../../api/_lib/firestore.js';
import { newPerson } from '../../api/_lib/people.js';
import type { PersonDoc } from '../../api/_lib/store.js';
import { PACK_IDS } from '../../shared/packs.js';

// ---------- phần Firestore mà công cụ cần (Firestore thật và bản giả đều đáp ứng) ----------
export interface Snap { id: string; exists: boolean; data(): Record<string, any> | undefined; ref: Ref }   // eslint-disable-line @typescript-eslint/no-explicit-any
export interface Ref { id: string; get(): Promise<Snap>; update(data: Record<string, unknown>): Promise<unknown>; set(data: Record<string, unknown>): Promise<unknown> }
export interface Query { get(): Promise<{ docs: Snap[]; size: number }>; limit(n: number): Query; where(field: string, op: '==', value: unknown): Query }
export interface Col extends Query { doc(id: string): Ref }
export interface Batch { delete(ref: Ref): unknown; set(ref: Ref, data: Record<string, unknown>): unknown; commit(): Promise<unknown> }
export interface Db { collection(name: string): Col; batch(): Batch }

export interface Ctx {
  db: Db;
  env: AppEnvironment;
  projectId: string;
  /** Thư mục dự án: không được ghi file xuất ra trong đó (chứa dữ liệu thật của người chơi). */
  root: string;
  out: (line: string) => void;
  /** Giá trị đặc biệt để xóa một trường (FieldValue.delete() của Firestore). */
  deleteField: unknown;
  now?: () => number;
}

export const BATCH_MAX = 400;
export class AdminError extends Error {}

const col = (c: Ctx, name: keyof typeof COLLECTIONS): Col => c.db.collection(colName(c.env, COLLECTIONS[name]));
const now = (c: Ctx) => (c.now ?? Date.now)();

export function header(c: Ctx): void {
  c.out(`Dự án Firebase: ${c.projectId}  |  Môi trường: ${c.env} (tiền tố ${c.env}_)`);
}

/** Giờ Việt Nam dạng 2026-12-06 14:05:09. */
export const vnTime = (ms: unknown): string => (typeof ms === 'number' && Number.isFinite(ms) ? new Date(ms + 7 * 3600_000).toISOString().slice(0, 19).replace('T', ' ') : '');

// ---------- file xuất ----------
const inside = (file: string, dir: string): boolean => {
  const rel = relative(dir, file);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
};
const real = (p: string): string => { try { return realpathSync(p); } catch { return resolve(p); } };
/** Đường dẫn (kể cả qua shortcut/ký tự hoa-thường) nằm trong thư mục `root` không. */
export function isInsideRoot(file: string, root: string): boolean {
  const abs = resolve(file);
  const lower = (s: string) => (process.platform === 'win32' ? s.toLowerCase() : s);
  const r = lower(real(root));
  return [abs, resolve(real(dirname(abs)), abs.slice(dirname(abs).length + 1))].some((p) => inside(lower(p), r));
}
function safeWrite(c: Ctx, file: string, text: string): void {
  if (isInsideRoot(file, c.root)) throw new AdminError(`Không ghi file vào trong thư mục dự án (${c.root}). Hãy chọn nơi khác, ví dụ Desktop hoặc Documents.`);
  mkdirSync(dirname(resolve(file)), { recursive: true });
  writeFileSync(file, text, 'utf8');
}

/** Ô CSV: chặn công thức (= + - @ tab) và bao dấu nháy khi cần. */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// ---------- xóa theo lô ----------
async function deleteRefs(c: Ctx, refs: Ref[]): Promise<void> {
  for (let i = 0; i < refs.length; i += BATCH_MAX) {
    const b = c.db.batch();
    for (const r of refs.slice(i, i + BATCH_MAX)) b.delete(r);
    await b.commit();
  }
}
async function deleteWholeCollection(c: Ctx, name: string): Promise<number> {
  let n = 0;
  for (;;) {
    const s = await c.db.collection(name).limit(BATCH_MAX).get();
    if (!s.size) return n;
    await deleteRefs(c, s.docs.map((d) => d.ref));
    n += s.size;
  }
}

// ---------- lệnh ----------
export async function exportContacts(c: Ctx, file: string): Promise<number> {
  header(c);
  if (isInsideRoot(file, c.root)) throw new AdminError(`Không ghi file vào trong thư mục dự án (${c.root}). Hãy chọn nơi khác.`);
  const snap = await col(c, 'contacts').get();
  const rows = snap.docs.map((d) => d.data() ?? {}).sort((a, b) => (a.agreed_ms ?? 0) - (b.agreed_ms ?? 0));
  // "Mã người": Email và Zalo của cùng một người chung mã (bản ghi cũ không có thì mỗi dòng là một người).
  const leads = new Map<string, number>();
  const leadNo = (r: Record<string, unknown>, i: number): number => {
    const key = typeof r.lead === 'string' ? r.lead : `#${i}`;
    if (!leads.has(key)) leads.set(key, leads.size + 1);
    return leads.get(key)!;
  };
  const lines = [['Loại', 'Liên hệ', 'Giờ đồng ý (giờ VN)', 'Phiên bản đồng ý', 'Nội bộ', 'Người chơi', 'Mã người'].join(',')];
  rows.forEach((r, i) => lines.push([r.kind, r.value, vnTime(r.agreed_ms), r.consent_version, r.internal ? 'có' : 'không', r.who === 'guest' ? 'khách' : 'tài khoản', leadNo(r, i)].map(csvCell).join(',')));
  safeWrite(c, file, `\uFEFF${lines.join('\r\n')}\r\n`);
  c.out(`Đã xuất ${rows.length} liên hệ ra ${resolve(file)}. File này chứa dữ liệu thật: đừng gửi lên nơi công khai.`);
  return rows.length;
}

async function loadUser(c: Ctx, usernameRaw: string) {
  const name = normalizeUsername(usernameRaw);
  const accSnap = await col(c, 'accounts').doc(name).get();
  if (!accSnap.exists) throw new AdminError(`Không có tài khoản "${name}" ở môi trường ${c.env}.`);
  const acc = accSnap.data() as Record<string, any>;   // eslint-disable-line @typescript-eslint/no-explicit-any
  const aid = String(acc.aid);
  const [person, batches, feedback, contacts] = await Promise.all([
    col(c, 'people').doc(aid).get(),
    col(c, 'batches').where('aid', '==', aid).get(),
    col(c, 'feedback').where('aid', '==', aid).get(),
    col(c, 'contacts').where('aid', '==', aid).get(),
  ]);
  return { name, accSnap, acc, aid, person, batches, feedback, contacts };
}
/** Bỏ mọi thứ liên quan mật khẩu trước khi in hoặc xuất. */
const publicAccount = (acc: Record<string, any>) => {   // eslint-disable-line @typescript-eslint/no-explicit-any
  const { hash: _h, salt: _s, scrypt: _p, ...rest } = acc;
  return rest;
};

export async function showUser(c: Ctx, usernameRaw: string, outFile?: string): Promise<void> {
  header(c);
  const u = await loadUser(c, usernameRaw);
  const consent = u.acc.consent ?? {};
  c.out(`Tài khoản: ${u.name}`);
  c.out(`  Tạo lúc (giờ VN): ${vnTime(u.acc.created_ms)}`);
  c.out(`  Đồng ý: tuổi 16+=${!!consent.age16}, tài khoản=${!!consent.account}, nghiên cứu=${!!consent.research} (bản ${consent.version ?? '?'}, lúc ${vnTime(consent.at_ms)})`);
  c.out(`  Nội bộ: ${u.acc.internal ? 'có' : 'không'}${u.person.data()?.withdrawn ? '  |  đã rút đồng ý nghiên cứu' : ''}`);
  c.out(`  Số liệu: people=${u.person.exists ? 1 : 0}, event_batches=${u.batches.size}, feedback=${u.feedback.size}, contacts=${u.contacts.size}`);
  if (outFile) {
    const data = {
      environment: c.env,
      account: publicAccount(u.acc),
      people: u.person.exists ? u.person.data() : null,
      event_batches: u.batches.docs.map((d) => ({ id: d.id, ...d.data() })),
      feedback: u.feedback.docs.map((d) => ({ id: d.id, ...d.data() })),
      contacts: u.contacts.docs.map((d) => ({ id: d.id, ...d.data() })),
    };
    safeWrite(c, outFile, `${JSON.stringify(data, null, 2)}\n`);
    c.out(`Đã xuất dữ liệu ra ${resolve(outFile)} (không có mật khẩu băm).`);
  }
}

/** Xóa hẳn một tài khoản. Document tài khoản xóa CUỐI CÙNG: nếu bị ngắt giữa chừng, chạy lại lệnh vẫn tìm thấy aid. */
export async function deleteUser(c: Ctx, usernameRaw: string, yes: boolean): Promise<number> {
  header(c);
  const u = await loadUser(c, usernameRaw);
  c.out(`Sẽ xóa tài khoản "${u.name}": people=${u.person.exists ? 1 : 0}, event_batches=${u.batches.size}, feedback=${u.feedback.size}, contacts=${u.contacts.size}, rồi tới tài khoản.`);
  if (!yes) { c.out('CHẠY THỬ: chưa xóa gì. Thêm --yes để xóa thật.'); return 0; }
  await deleteRefs(c, [...(u.person.exists ? [u.person.ref] : []), ...u.batches.docs.map((d) => d.ref), ...u.feedback.docs.map((d) => d.ref), ...u.contacts.docs.map((d) => d.ref)]);
  await deleteRefs(c, [u.accSnap.ref]);
  const [acc, person, b, f, k] = await Promise.all([
    col(c, 'accounts').doc(u.name).get(), col(c, 'people').doc(u.aid).get(),
    col(c, 'batches').where('aid', '==', u.aid).get(), col(c, 'feedback').where('aid', '==', u.aid).get(), col(c, 'contacts').where('aid', '==', u.aid).get(),
  ]);
  const left = { accounts: acc.exists ? 1 : 0, people: person.exists ? 1 : 0, event_batches: b.size, feedback: f.size, contacts: k.size };
  c.out(`Còn lại sau khi xóa: ${Object.entries(left).map(([k2, v]) => `${k2}=${v}`).join(', ')}`);
  const ok = Object.values(left).every((v) => v === 0);
  c.out(ok ? 'XONG: không còn gì của tài khoản này.' : 'CÒN SÓT: chạy lại lệnh này.');
  return ok ? 0 : 1;
}

/** Số đếm của người research → dạng ẩn danh mà api/_lib/stats.ts vẫn đếm ra đúng như cũ (loại account dùng pd, u, paid_contact). Giữ mốc tới ngày. */
export function anonymize(p: PersonDoc, nowMs: number, kind: 'account' | 'guest' = 'account'): PersonDoc {
  return {
    ...newPerson(kind, p.internal, Math.floor(nowMs / 86400_000) * 86400_000),
    first: p.first, secs: p.secs,
    pd: Object.fromEntries(Object.entries(p.secs).filter(([, s]) => s > 0).map(([d]) => [d, 1 as const])),
    areas: Object.fromEntries(Object.entries(p.areas).map(([k, a]) => [k, { ...a, u: a.n > 0 ? 1 : 0 }])),
    paid_contact: p.first.contact ? PACK_IDS.filter((id) => (p.areas[`pay.${id}`]?.n ?? 0) > 0) : [],
  };
}

/**
 * Rút đồng ý nghiên cứu. Số đếm được chuyển sang một document mã ngẫu nhiên (không nối về tài khoản được nữa) để tổng số không đổi;
 * document theo mã tài khoản chỉ còn cờ withdrawn. Cờ cần có vì (api/_lib/firestore.ts updatePerson): cookie cũ vẫn ghi res=true cho tới khi người đó
 * đăng nhập lại, nhưng `people.withdrawn` làm server đếm họ như loại account theo `tmp` và không ghi event thô nữa.
 */
export async function withdrawUser(c: Ctx, usernameRaw: string, yes: boolean): Promise<number> {
  header(c);
  const u = await loadUser(c, usernameRaw);
  c.out(`Sẽ rút đồng ý nghiên cứu của "${u.name}": tách số đếm khỏi tài khoản, xóa ${u.batches.size} event_batches, gỡ mã tài khoản khỏi ${u.feedback.size} phiếu feedback.`);
  if (!yes) { c.out('CHẠY THỬ: chưa đổi gì. Thêm --yes để làm thật.'); return 0; }
  const people = col(c, 'people').doc(u.aid);
  const prev = u.person.data() as PersonDoc | undefined;
  const w = c.db.batch();                                     // cùng một lần ghi: không bao giờ mất số hoặc đếm hai lần
  if (prev && !prev.withdrawn && Object.keys(prev.first).length + Object.keys(prev.secs).length + Object.keys(prev.areas).length) {
    w.set(col(c, 'people').doc(randomUUID()), { ...anonymize(prev, now(c)) });
  }
  w.set(people, { ...newPerson('research', !!u.acc.internal, now(c)), withdrawn: true });   // chặn ghi lại theo mã tài khoản nếu họ chơi tiếp
  await w.commit();
  await deleteRefs(c, u.batches.docs.map((d) => d.ref));
  for (const d of u.feedback.docs) await d.ref.update({ aid: c.deleteField });
  await u.accSnap.ref.update({ consent: { ...(u.acc.consent ?? {}), research: false } });
  const [b, f] = await Promise.all([col(c, 'batches').where('aid', '==', u.aid).get(), col(c, 'feedback').where('aid', '==', u.aid).get()]);
  c.out(`Còn lại: event_batches=${b.size}, feedback có mã=${f.size}`);
  c.out('Số đếm đã chuyển sang bản ghi ẩn danh, không nối về tài khoản được nữa. Muốn xóa cả tài khoản thì dùng user-delete.');
  return b.size === 0 && f.size === 0 ? 0 : 1;
}

/**
 * Rút đồng ý của KHÁCH đã tick ô theo dõi (không có tài khoản, chỉ có mã ngẫu nhiên; trên Sheet là `khach_` + 6 ký tự đầu).
 * Giống withdrawUser: số đếm chuyển sang document ẩn danh (kiểu khách) để tổng không đổi; document theo mã chỉ còn cờ withdrawn
 * (cookie vku_g cũ vẫn còn trên máy họ cho tới khi hết hạn; cờ này làm server đếm họ như khách thường); xóa event_batches; gỡ mã khỏi phiếu feedback.
 */
export async function withdrawGuest(c: Ctx, codeRaw: string, yes: boolean): Promise<number> {
  header(c);
  const prefix = codeRaw.trim().toLowerCase().replace(/^khach_/, '');
  if (!/^[0-9a-f]{6,36}$/.test(prefix)) throw new AdminError('Mã khách không hợp lệ: nhập "khach_" cùng 6 ký tự đầu (hoặc cả mã) như hiện trên Sheet.');
  const all = await col(c, 'people').get();
  const hits = all.docs.filter((d) => d.id.startsWith(prefix) && d.data()?.kind === 'research');
  if (hits.length === 0) throw new AdminError(`Không có khách nào mã "${prefix}" ở môi trường ${c.env}.`);
  if (hits.length > 1) throw new AdminError(`Mã "${prefix}" khớp ${hits.length} người. Nhập dài hơn (thêm ký tự) cho tới khi chỉ còn một.`);
  const doc = hits[0], aid = doc.id;
  const owner = await col(c, 'accounts').where('aid', '==', aid).limit(1).get();
  if (owner.size) throw new AdminError('Mã này thuộc một tài khoản, không phải khách. Dùng user-withdraw với tên đăng nhập.');
  const [batches, feedback] = await Promise.all([col(c, 'batches').where('aid', '==', aid).get(), col(c, 'feedback').where('aid', '==', aid).get()]);
  c.out(`Sẽ rút đồng ý của khách khach_${aid.slice(0, 6)}: tách số đếm khỏi mã, xóa ${batches.size} event_batches, gỡ mã khỏi ${feedback.size} phiếu feedback.`);
  if (!yes) { c.out('CHẠY THỬ: chưa đổi gì. Thêm --yes để làm thật.'); return 0; }
  const prev = doc.data() as PersonDoc;
  const w = c.db.batch();
  if (!prev.withdrawn && Object.keys(prev.first).length + Object.keys(prev.secs).length + Object.keys(prev.areas).length) {
    w.set(col(c, 'people').doc(randomUUID()), { ...anonymize(prev, now(c), 'guest') });
  }
  w.set(col(c, 'people').doc(aid), { ...newPerson('research', !!prev.internal, now(c)), withdrawn: true });
  await w.commit();
  await deleteRefs(c, batches.docs.map((d) => d.ref));
  for (const d of feedback.docs) await d.ref.update({ aid: c.deleteField });
  const [b, f] = await Promise.all([col(c, 'batches').where('aid', '==', aid).get(), col(c, 'feedback').where('aid', '==', aid).get()]);
  c.out(`Còn lại: event_batches=${b.size}, feedback có mã=${f.size}`);
  return b.size === 0 && f.size === 0 ? 0 : 1;
}

export async function deleteContact(c: Ctx, raw: string, yes: boolean): Promise<number> {
  header(c);
  // Khóa document là HMAC bí mật nên tìm theo `value`, chuẩn hóa giống API (shared/api.ts).
  const value = raw.includes('@') ? normalizeEmail(raw) : normalizeZalo(raw);
  if (!value) throw new AdminError('Liên hệ không hợp lệ: nhập Email hoặc số Zalo (di động Việt Nam).');
  const found = await col(c, 'contacts').where('value', '==', value).get();
  if (!found.size) { c.out('Không tìm thấy liên hệ này.'); return 0; }
  for (const d of found.docs) c.out(`  Tìm thấy: ${d.data()?.kind}, đồng ý lúc ${vnTime(d.data()?.agreed_ms)} (giờ VN)`);
  if (!yes) { c.out('CHẠY THỬ: chưa xóa gì. Thêm --yes để xóa thật.'); return 0; }
  await deleteRefs(c, found.docs.map((d) => d.ref));
  const left = await col(c, 'contacts').where('value', '==', value).get();
  c.out(`Còn lại: ${left.size}`);
  return left.size === 0 ? 0 : 1;
}

export const purgePhrase = (env: AppEnvironment): string => `XOA HET ${env}`;

export async function purge(c: Ctx, yes: boolean, confirm: string | undefined): Promise<number> {
  header(c);
  const names = Object.values(COLLECTIONS).map((n) => colName(c.env, n));
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (await c.db.collection(n).get()).size);
  for (const [n, k] of counts) c.out(`  ${n}: ${k} document`);
  if (!yes || confirm !== purgePhrase(c.env)) {
    c.out(`CHẠY THỬ: chưa xóa gì. Để xóa thật: thêm --yes --confirm "${purgePhrase(c.env)}"`);
    return 0;
  }
  for (const n of names) { const k = await deleteWholeCollection(c, n); c.out(`  đã xóa ${k} document của ${n}`); }
  let left = 0;
  for (const n of names) left += (await c.db.collection(n).get()).size;
  c.out(left === 0 ? 'XONG: môi trường này đã sạch.' : `CÒN SÓT ${left} document: chạy lại lệnh.`);
  return left === 0 ? 0 : 1;
}
