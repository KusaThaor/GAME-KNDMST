/**
 * Đồng bộ tiến độ của TÀI KHOẢN lên server (GET/PUT /api/progress). Khách không dùng.
 * Nguồn thật khi chơi vẫn là localStorage `htx.save.<slot>`; server chỉ để mang sang máy khác.
 * Mọi lỗi mạng đều im lặng: chơi tiếp bằng bản trên máy, lần autosave sau thử lại.
 * Không đếm gì, không ghi analytics.
 */
import { SAVE_KEY, type KeyValueStore, type PhotoStore, type SaveStore } from '../core/save';
import type { Identity } from './identity';

export interface SyncMeta { rev: number; dirty: boolean; dirty_at: number }
export interface ServerProgress { save: string | null; rev: number; updated_at: number }
export interface PickResult { action: 'use_server' | 'push_local' | 'none'; conflictBackup?: 'local' | 'server' }

export const SYNC_PREFIX = 'htx.sync.';
export const CONFLICT_SUFFIX = '.conflict';
/** Cờ sessionStorage: "mang tiến trình khách sang tài khoản vừa tạo" (Menu bật khi mở hộp; SignupForm bật cho mọi đường tạo tài khoản khi máy có tiến độ khách). */
export const CARRY_FLAG = 'htx.carry.guest';
export const DEBOUNCE_MS = 20_000;
export const BOOT_TIMEOUT_MS = 4000;
const KEEPALIVE_MAX = 60_000;
const API = '/api/progress';

/** Luật chọn bản (hàm thuần). */
export function pickSave(local: { raw: string | null; meta: SyncMeta }, server: ServerProgress): PickResult {
  const { raw, meta } = local;
  if (server.rev === 0 || server.save === null) return raw ? { action: 'push_local' } : { action: 'none' };
  if (raw === null) return { action: 'use_server' };
  if (server.rev > meta.rev) {
    if (!meta.dirty) return { action: 'use_server' };
    return server.updated_at > meta.dirty_at
      ? { action: 'use_server', conflictBackup: 'local' }
      : { action: 'push_local', conflictBackup: 'server' };
  }
  // server.rev <= meta.rev: bản server không mới hơn bản đã biết
  return meta.dirty ? { action: 'push_local' } : { action: 'none' };
}

export const saveKey = (slot: string) => `${SAVE_KEY}.${slot}`;
export const metaKey = (slot: string) => `${SYNC_PREFIX}${slot}`;

export function readMeta(kv: KeyValueStore, slot: string): SyncMeta | null {
  try {
    const v = JSON.parse(kv.getItem(metaKey(slot)) ?? 'null') as Record<string, unknown> | null;
    if (v && typeof v.rev === 'number' && typeof v.dirty === 'boolean') return { rev: v.rev, dirty: v.dirty, dirty_at: typeof v.dirty_at === 'number' ? v.dirty_at : 0 };
  } catch { /* hỏng → coi như chưa có */ }
  return null;
}
export function writeMeta(kv: KeyValueStore, slot: string, m: SyncMeta): void {
  try { kv.setItem(metaKey(slot), JSON.stringify(m)); } catch { /* bộ nhớ đầy/bị chặn */ }
}
/** Chưa có meta mà đã có file lưu (chơi từ trước khi có đồng bộ) → coi là "bản máy chưa đẩy, cũ nhất". */
function loadMeta(kv: KeyValueStore, slot: string, raw: string | null): SyncMeta {
  return readMeta(kv, slot) ?? { rev: 0, dirty: raw !== null, dirty_at: 0 };
}

export interface SyncEnv { kv: KeyValueStore; fetchFn: typeof fetch; now: () => number }
const liveEnv = (): SyncEnv => ({ kv: window.localStorage, fetchFn: (...a) => fetch(...a), now: Date.now });

/** Ghi bản server xuống máy (và cất bản thua nếu có). */
function applyServer(env: SyncEnv, slot: string, server: ServerProgress, backup?: 'local' | 'server'): void {
  const { kv } = env;
  const local = kv.getItem(saveKey(slot));
  try {
    if (backup === 'local' && local) kv.setItem(saveKey(slot) + CONFLICT_SUFFIX, local);
    if (server.save !== null) kv.setItem(saveKey(slot), server.save);
  } catch { return; }
  writeMeta(kv, slot, { rev: server.rev, dirty: false, dirty_at: 0 });
}

const inflight = new Map<string, Promise<void>>();

/** Đẩy bản trên máy lên server. Tránh hai PUT cùng lúc; thành công → meta {rev mới, dirty:false} (nếu máy không đổi trong lúc chờ). */
export function pushNow(slot: string, env: SyncEnv = liveEnv(), keepalive = false, retry = true): Promise<void> {
  const busy = inflight.get(slot);
  if (busy && !keepalive) return busy;
  const run = async () => {
    const { kv } = env;
    const raw = kv.getItem(saveKey(slot));
    if (!raw) return;
    const meta = loadMeta(kv, slot, raw);
    const body = JSON.stringify({ save: raw, base_rev: meta.rev });
    if (keepalive && body.length > KEEPALIVE_MAX) keepalive = false;
    try {
      const res = await env.fetchFn(API, { method: 'PUT', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body, keepalive });
      const j = await res.json().catch(() => null) as Record<string, unknown> | null;
      if (res.status === 200 && j && j.ok === true && typeof j.rev === 'number') {
        const now = loadMeta(kv, slot, kv.getItem(saveKey(slot)));
        writeMeta(kv, slot, { rev: j.rev, dirty: kv.getItem(saveKey(slot)) !== raw, dirty_at: now.dirty_at });
      } else if (res.status === 409 && j && typeof j.rev === 'number') {
        // Trong phiên: bản trên máy là bản đang chơi nên giữ làm bản chính; bản server cất sang .conflict, nhận rev mới rồi đẩy lại một lần.
        if (typeof j.save === 'string') { try { kv.setItem(saveKey(slot) + CONFLICT_SUFFIX, j.save); } catch { /* */ } }
        writeMeta(kv, slot, { rev: j.rev, dirty: true, dirty_at: env.now() });
        if (retry) { inflight.delete(slot); await pushNow(slot, env, false, false); }
      }
    } catch { /* offline / hết thời gian: thử lại lần autosave sau */ }
  };
  const p = run().finally(() => { if (inflight.get(slot) === p) inflight.delete(slot); });
  inflight.set(slot, p);
  return p;
}

/** Chạy TRƯỚC `store.load()` (chỉ tài khoản). Không bao giờ ném lỗi. */
export async function bootSync(identity: Identity, env: SyncEnv = liveEnv()): Promise<void> {
  if (identity.mode !== 'account') return;
  const { slot } = identity;
  try {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), BOOT_TIMEOUT_MS);
    let res: Response;
    try { res = await env.fetchFn(API, { credentials: 'same-origin', signal: ac.signal }); } finally { clearTimeout(timer); }
    if (res.status !== 200) return;
    const j = await res.json() as Record<string, unknown>;
    if (j.ok !== true || typeof j.rev !== 'number') return;
    const server: ServerProgress = { save: typeof j.save === 'string' ? j.save : null, rev: j.rev, updated_at: typeof j.updated_at === 'number' ? j.updated_at : 0 };
    const raw = env.kv.getItem(saveKey(slot));
    const meta = loadMeta(env.kv, slot, raw);
    const pick = pickSave({ raw, meta }, server);
    if (pick.action === 'use_server') { applyServer(env, slot, server, pick.conflictBackup); return; }
    if (pick.action === 'push_local') {
      if (pick.conflictBackup === 'server' && server.save) { try { env.kv.setItem(saveKey(slot) + CONFLICT_SUFFIX, server.save); } catch { /* */ } }
      writeMeta(env.kv, slot, { rev: server.rev, dirty: true, dirty_at: Math.max(meta.dirty_at, 1) });
      void pushNow(slot, env);                    // không chặn khởi động
    }
  } catch { /* bỏ qua im lặng */ }
}

/** Gắn sau autosave: mỗi lần ghi xuống máy → đánh dấu dirty, 20 s sau đẩy; rời tab → đẩy ngay. Trả hàm gỡ. */
export function attachProgressSync(identity: Identity, store: SaveStore, env: SyncEnv = liveEnv()): () => void {
  if (identity.mode !== 'account') return () => undefined;
  const { slot } = identity;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const schedule = () => {
    if (timer !== null) return;
    timer = setTimeout(() => { timer = null; void pushNow(slot, env); }, DEBOUNCE_MS);
  };
  store.onPersisted = () => {
    const raw = env.kv.getItem(saveKey(slot));
    const m = loadMeta(env.kv, slot, raw);
    writeMeta(env.kv, slot, { rev: m.rev, dirty: true, dirty_at: env.now() });
    schedule();
  };
  const onVis = () => {
    if (document.visibilityState !== 'hidden') return;
    if (loadMeta(env.kv, slot, env.kv.getItem(saveKey(slot))).dirty) void pushNow(slot, env, true);
  };
  document.addEventListener('visibilitychange', onVis);
  if (readMeta(env.kv, slot)?.dirty) schedule();     // còn bản chưa đẩy từ phiên trước
  return () => { store.onPersisted = undefined; document.removeEventListener('visibilitychange', onVis); if (timer !== null) clearTimeout(timer); };
}

// ---------- khách → tài khoản ----------
/** Chép `htx.save` (khách) sang ô của tài khoản nếu ô đó còn trống. Trả true nếu đã chép. */
export function carryGuestSave(kv: KeyValueStore, slot: string): boolean {
  try {
    if (kv.getItem(saveKey(slot)) !== null) return false;
    const guest = kv.getItem(SAVE_KEY);
    if (guest === null) return false;
    kv.setItem(saveKey(slot), guest);
    return true;
  } catch { return false; }
}

/** Chép ảnh giữa hai kho (khách → tài khoản). Lỗi từng ảnh bị bỏ qua. */
export async function copyPhotos(from: PhotoStore, to: PhotoStore): Promise<number> {
  let n = 0;
  try {
    for (const k of await from.keys()) {
      try { const d = await from.get(k); if (d) { await to.put(k, d); n++; } } catch { /* bỏ ảnh này */ }
    }
  } catch { /* không đọc được kho */ }
  return n;
}

/**
 * Gọi sau `bootSync`, trước `store.load()`: nếu Menu đã đặt cờ mang tiến trình khách sang, và ô tài khoản còn trống
 * (server không trả bản nào) thì chép. Trả true nếu đã chép (để chép ảnh theo).
 */
export function consumeCarryFlag(identity: Identity, env: SyncEnv = liveEnv(), storage: Pick<Storage, 'getItem' | 'removeItem'> = sessionStorage): boolean {
  let flagged = false;
  try { flagged = storage.getItem(CARRY_FLAG) === '1'; storage.removeItem(CARRY_FLAG); } catch { /* */ }
  if (!flagged || identity.mode !== 'account') return false;
  if (!carryGuestSave(env.kv, identity.slot)) return false;
  writeMeta(env.kv, identity.slot, { rev: readMeta(env.kv, identity.slot)?.rev ?? 0, dirty: true, dirty_at: env.now() });
  return true;
}
