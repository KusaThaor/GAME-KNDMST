import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { FieldValue, getFirestore, type Firestore } from 'firebase-admin/firestore';
import type { AppEnvironment } from '../../shared/events.js';
import { LOCK_AFTER, LOCK_MS, type Account, type CachedStats, type ContactDoc, type DailyDoc, type FeedbackDoc, type PersonDoc, type ProgressDoc, type Store } from './store.js';

/** Tên collection (bỏ tiền tố môi trường). Giữ ổn định — dashboard và CSV dựa vào đây. */
export const COLLECTIONS = {
  accounts: 'accounts', people: 'people', daily: 'daily', batches: 'event_batches', contacts: 'contacts', feedback: 'feedback', cache: 'cache', progress: 'progress',
} as const;
/** Tên thật trong Firestore: gắn tiền tố môi trường (production_ hoặc test_). */
export const colName = (env: AppEnvironment, name: string): string => `${env}_${name}`;

let db: Firestore | null = null;

/**
 * Đọc khóa tài khoản dịch vụ từ biến môi trường FIREBASE_SERVICE_ACCOUNT
 * (dán nguyên nội dung file JSON, hoặc bản base64 của file đó).
 * Khi chạy thử với Firestore Emulator (FIRESTORE_EMULATOR_HOST) thì không cần khóa.
 */
export function getDb(): Firestore {
  if (db) return db;
  let app: App;
  if (getApps().length) app = getApps()[0];
  else if (process.env.FIRESTORE_EMULATOR_HOST) app = initializeApp({ projectId: process.env.GCLOUD_PROJECT ?? 'demo-htx' });
  else {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set');
    const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const sa = JSON.parse(text) as { project_id: string; client_email: string; private_key: string };
    app = initializeApp({
      credential: cert({ projectId: sa.project_id, clientEmail: sa.client_email, privateKey: sa.private_key.replace(/\\n/g, '\n') }),
    });
  }
  db = getFirestore(app);
  db.settings({ ignoreUndefinedProperties: true });
  return db;
}

/** Môi trường do server quyết định: chỉ Vercel Production là "production". */
export const serverEnvironment = (): AppEnvironment => (process.env.VERCEL_ENV === 'production' ? 'production' : 'test');
export const serverBuild = (): string => (process.env.VERCEL_GIT_COMMIT_SHA ?? 'local').slice(0, 7);

const ALREADY_EXISTS = (err: unknown): boolean => {
  const { code, message } = (err ?? {}) as { code?: number | string; message?: string };
  return code === 6 || code === 'already-exists' || /ALREADY_EXISTS/.test(String(message));
};

/**
 * Store thật. Mọi thao tác đọc-rồi-ghi chạy trong transaction; document có khóa chứa dấu chấm (areas['pay.P1'])
 * luôn được ghi nguyên cả document bằng tx.set, KHÔNG dùng update với đường dẫn chấm.
 */
export function firestoreStore(env: AppEnvironment): Store {
  const db = getDb();
  const col = (name: string) => db.collection(colName(env, name));
  return {
    async getAccount(name) { const s = await col(COLLECTIONS.accounts).doc(name).get(); return s.exists ? (s.data() as Account) : null; },
    async createAccount(name, acc, countSignupOn) {
      return db.runTransaction(async (tx) => {
        const ref = col(COLLECTIONS.accounts).doc(name);
        if ((await tx.get(ref)).exists) return 'exists' as const;
        tx.create(ref, acc);
        if (countSignupOn) tx.set(col(COLLECTIONS.daily).doc(countSignupOn), { signup_n: FieldValue.increment(1) }, { merge: true });
        return 'created' as const;
      });
    },
    async reserveAttempt(name, now) {
      return db.runTransaction(async (tx) => {
        const ref = col(COLLECTIONS.accounts).doc(name);
        const snap = await tx.get(ref);
        if (!snap.exists) return { status: 'missing' as const };
        const a = snap.data() as Account;
        if (a.lock_until_ms > now) return { status: 'locked' as const, retry_after_s: Math.ceil((a.lock_until_ms - now) / 1000) };
        const fails = (a.lock_until_ms ? 0 : a.fails) + 1;   // khóa đã hết hạn → đếm lại từ đầu
        tx.update(ref, { fails, lock_until_ms: fails >= LOCK_AFTER ? now + LOCK_MS : 0 });
        return { status: 'ok' as const, fails };
      });
    },
    async clearFails(name) { await col(COLLECTIONS.accounts).doc(name).update({ fails: 0, lock_until_ms: 0 }); },
    async updatePerson(target, apply, claim) {
      return db.runTransaction(async (tx) => {
        const people = col(COLLECTIONS.people);
        let id = target.aid ?? target.tmp;
        let kind: PersonDoc['kind'] = target.aid ? 'research' : target.who;
        let snap = id ? await tx.get(people.doc(id)) : null;
        if (target.aid && snap?.data()?.withdrawn) {      // đã rút đồng ý: đếm như account theo tmp
          kind = target.who; id = target.tmp;
          snap = id ? await tx.get(people.doc(id)) : null;
        }
        if (!id) return { status: 'duplicate' as const, kind, claim: null };
        let claimState: 'new' | 'dup' | null = null;
        let existing: (Record<string, unknown> | undefined)[] = [];
        if (claim) {
          const c = col(claim.col);
          existing = (await Promise.all(claim.ids.map((x) => tx.get(c.doc(x))))).map((d) => d.data());
          const missing = existing.filter((d) => !d).length;
          claimState = missing ? 'new' : 'dup';
          for (const l of missing ? claim.limits ?? [] : []) {
            const q = await tx.get(c.where(l.field, '==', l.value).limit(l.max));
            if (q.size + missing > l.max) return { status: 'limit' as const, kind, claim: claimState };
          }
        }
        const out = apply(snap?.exists ? (snap.data() as PersonDoc) : undefined, kind, claimState, existing);
        if (!out) return { status: 'duplicate' as const, kind, claim: claimState };
        if (out.doc) tx.set(people.doc(id), out.doc);
        for (const w of out.writes) tx.set(col(w.col).doc(w.id), w.data);
        return { status: 'applied' as const, kind, claim: claimState };
      });
    },
    async bumpDaily(day, inc: DailyDoc) {
      const data = Object.fromEntries(Object.entries(inc).map(([k, v]) => [k, FieldValue.increment(v as number)]));
      await col(COLLECTIONS.daily).doc(day).set(data, { merge: true });
    },
    async bumpDailyOnce(day, requestId, inc) {
      const data = Object.fromEntries(Object.entries(inc).map(([k, v]) => [k, FieldValue.increment(v as number)]));
      return db.runTransaction(async (tx) => {
        const dayRef = col(COLLECTIONS.daily).doc(day);
        const requestRef = dayRef.collection('counter_requests').doc(requestId);
        if ((await tx.get(requestRef)).exists) return false;
        tx.create(requestRef, {});
        tx.set(dayRef, data, { merge: true });
        return true;
      });
    },
    async listPeople() { return (await col(COLLECTIONS.people).get()).docs.map((d) => d.data() as PersonDoc); },
    async listAccounts() { return (await col(COLLECTIONS.accounts).get()).docs.map((d) => ({ name: d.id, acc: d.data() as Account })); },
    async listPeopleById() { return new Map((await col(COLLECTIONS.people).get()).docs.map((d) => [d.id, d.data() as PersonDoc] as const)); },
    async listFeedback() { return (await col(COLLECTIONS.feedback).get()).docs.map((d) => ({ ...d.data(), attempt_id: d.id }) as FeedbackDoc); },
    async listContacts() { return (await col(COLLECTIONS.contacts).get()).docs.map((d) => d.data() as ContactDoc); },
    async listDaily() { return Object.fromEntries((await col(COLLECTIONS.daily).get()).docs.map((d) => [d.id, d.data() as DailyDoc])); },
    async getStatsCache() { const s = await col(COLLECTIONS.cache).doc('stats').get(); return s.exists ? (s.data() as CachedStats) : null; },
    async setStatsCache(c) { await col(COLLECTIONS.cache).doc('stats').set(c); },
    async getProgress(aid) { const s = await col(COLLECTIONS.progress).doc(aid).get(); return s.exists ? (s.data() as ProgressDoc) : null; },
    async putProgress(aid, save, baseRev, now) {
      return db.runTransaction(async (tx) => {
        const ref = col(COLLECTIONS.progress).doc(aid);
        const snap = await tx.get(ref);
        const cur = snap.exists ? (snap.data() as ProgressDoc) : null;
        if ((cur?.rev ?? 0) !== baseRev) return { status: 'conflict' as const, current: cur };
        tx.set(ref, { save, rev: baseRev + 1, updated_at: now });
        return { status: 'ok' as const, rev: baseRev + 1, updated_at: now };
      });
    },
  };
}
export { ALREADY_EXISTS };
