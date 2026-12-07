/** Dòng lệnh quản trị cho chủ dự án. Gọi qua tools/admin/admin.mjs (npm run admin -- ...). */
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import type { AppEnvironment } from '../../shared/events.js';
import { AdminError, deleteContact, deleteUser, exportContacts, isInsideRoot, purge, showUser, withdrawGuest, withdrawUser, type Ctx, type Db } from './commands.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export const HELP = `Công cụ quản trị (chỉ chủ dự án dùng).
Cách dùng: npm run admin -- <lệnh> [tham số] --env test|production

Lệnh:
  contacts --out <file.csv>        xuất danh sách liên hệ (Email/Zalo)
  user <tên đăng nhập> [--out <file.json>]   xem (và xuất) dữ liệu của một tài khoản
  user-delete <tên> [--yes]        xóa tài khoản và mọi dữ liệu gắn với nó (không có --yes = chạy thử)
  user-withdraw <tên> [--yes]      rút đồng ý nghiên cứu
  guest-withdraw <khach_xxxxxx> [--yes]   rút đồng ý của khách đã tick ô theo dõi (mã hiện trên Sheet)
  contact-delete <email|zalo> [--yes]   xóa một liên hệ
  purge [--yes --confirm "XOA HET <env>"]   xóa SẠCH mọi collection của môi trường (mặc định chạy thử)

Bắt buộc: --env test hoặc --env production.
Khóa: biến FIREBASE_SERVICE_ACCOUNT_FILE = đường dẫn file JSON nằm NGOÀI thư mục dự án (hoặc FIRESTORE_EMULATOR_HOST để thử).
Xem tools/admin/README.md.`;

export interface Args { cmd: string; pos: string[]; flags: Record<string, string | true> }
const VALUE_FLAGS = new Set(['env', 'out', 'confirm']);
export function parseArgs(argv: string[]): Args {
  const flags: Args['flags'] = {}, pos: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      if (VALUE_FLAGS.has(k)) {
        const v = argv[++i];
        if (v === undefined || v.startsWith('--')) throw new AdminError(`Thiếu giá trị sau --${k}.`);
        flags[k] = v;
      } else flags[k] = true;
    } else pos.push(a);
  }
  return { cmd: pos[0] ?? '', pos: pos.slice(1), flags };
}

/** Kết nối Firestore: emulator, hoặc file khóa dịch vụ nằm ngoài thư mục dự án. */
export function openDb(envVars: NodeJS.ProcessEnv = process.env, root = ROOT): { db: Db; projectId: string } {
  if (envVars.FIRESTORE_EMULATOR_HOST) {
    const projectId = envVars.GCLOUD_PROJECT ?? 'demo-htx';
    const app = getApps()[0] ?? initializeApp({ projectId });
    return { db: getFirestore(app) as unknown as Db, projectId: `${projectId} (emulator ${envVars.FIRESTORE_EMULATOR_HOST})` };
  }
  const file = envVars.FIREBASE_SERVICE_ACCOUNT_FILE;
  if (!file) throw new AdminError('Chưa đặt biến FIREBASE_SERVICE_ACCOUNT_FILE (đường dẫn tới file khóa .json). Xem tools/admin/README.md.');
  if (!existsSync(file)) throw new AdminError(`Không thấy file khóa: ${file}`);
  if (isInsideRoot(realpathSync(file), root)) throw new AdminError('File khóa đang nằm TRONG thư mục dự án. Hãy chuyển nó ra ngoài (ví dụ C:\\Users\\<tên>\\khoa-firebase\\) rồi đặt lại đường dẫn.');
  let sa: { project_id?: string; client_email?: string; private_key?: string };
  try { sa = JSON.parse(readFileSync(file, 'utf8')); } catch { throw new AdminError('File khóa không đọc được (không phải JSON hợp lệ).'); }
  if (!sa.project_id || !sa.client_email || !sa.private_key) throw new AdminError('File khóa thiếu project_id, client_email hoặc private_key. Có phải bạn tải nhầm file?');
  const app = getApps()[0] ?? initializeApp({ credential: cert({ projectId: sa.project_id, clientEmail: sa.client_email, privateKey: sa.private_key.replace(/\\n/g, '\n') }) });
  return { db: getFirestore(app) as unknown as Db, projectId: sa.project_id };
}

export async function run(argv: string[], envVars: NodeJS.ProcessEnv = process.env): Promise<number> {
  try {
    if (!argv.length || argv.includes('--help') || argv.includes('-h') || argv[0] === 'help') { console.log(HELP); return 0; }
    const { cmd, pos, flags } = parseArgs(argv);
    const env = flags.env;
    if (env !== 'test' && env !== 'production') throw new AdminError('Bắt buộc có --env test hoặc --env production.');
    const need = (n: number, what: string) => { if (pos.length !== n) throw new AdminError(`Lệnh "${cmd}" cần đúng ${n} tham số: ${what}.`); };
    const outFile = typeof flags.out === 'string' ? flags.out : undefined;
    const known = ['contacts', 'user', 'user-delete', 'user-withdraw', 'guest-withdraw', 'contact-delete', 'purge'];
    if (!known.includes(cmd)) throw new AdminError(`Không có lệnh "${cmd}". Gõ npm run admin -- --help để xem danh sách.`);
    if (cmd === 'contacts' && !outFile) throw new AdminError('Thiếu --out <file.csv>.');
    if (cmd === 'contacts') need(0, '');
    if (cmd === 'user') need(1, 'tên đăng nhập');
    if (cmd === 'user-delete' || cmd === 'user-withdraw') need(1, 'tên đăng nhập');
    if (cmd === 'guest-withdraw') need(1, 'mã khách');
    if (cmd === 'contact-delete') need(1, 'Email hoặc số Zalo');
    if (cmd === 'purge') need(0, '');

    const { db, projectId } = openDb(envVars);
    const c: Ctx = { db, env: env as AppEnvironment, projectId, root: ROOT, out: (l) => console.log(l), deleteField: FieldValue.delete() };
    const yes = flags.yes === true;
    switch (cmd) {
      case 'contacts': await exportContacts(c, outFile!); return 0;
      case 'user': await showUser(c, pos[0], outFile); return 0;
      case 'user-delete': return await deleteUser(c, pos[0], yes);
      case 'user-withdraw': return await withdrawUser(c, pos[0], yes);
      case 'guest-withdraw': return await withdrawGuest(c, pos[0], yes);
      case 'contact-delete': return await deleteContact(c, pos[0], yes);
      default: return await purge(c, yes, typeof flags.confirm === 'string' ? flags.confirm : undefined);
    }
  } catch (e) {
    console.error(e instanceof AdminError ? `LỖI: ${e.message}` : `LỖI không rõ: ${(e as Error).message}`);
    return 1;
  }
}
