/** Bản lưu trong bộ nhớ của `Store`: dùng cho unit test (không cần Firestore). Mỗi phương thức chạy không `await` giữa đọc và ghi → nguyên tử như transaction. */
import { LOCK_AFTER, LOCK_MS, type Account, type CachedStats, type ContactDoc, type DailyDoc, type DocWrite, type FeedbackDoc, type PersonDoc, type ProgressDoc, type Store } from './store.js';

export interface MemoryStore extends Store {
  accounts: Map<string, Account>;
  people: Map<string, PersonDoc>;
  daily: Map<string, DailyDoc>;
  counterRequests: Set<string>;
  cols: Record<DocWrite['col'], Map<string, Record<string, unknown>>>;
  cache: CachedStats | null;
  progress: Map<string, ProgressDoc>;
}

export function memoryStore(): MemoryStore {
  const s: MemoryStore = {
    accounts: new Map(), people: new Map(), daily: new Map(), counterRequests: new Set(),
    cols: { event_batches: new Map(), feedback: new Map(), contacts: new Map() }, cache: null, progress: new Map(),
    async getAccount(name) { const a = s.accounts.get(name); return a ? structuredClone(a) : null; },
    async createAccount(name, acc, countSignupOn) {
      if (s.accounts.has(name)) return 'exists';
      s.accounts.set(name, structuredClone(acc));
      if (countSignupOn) await s.bumpDaily(countSignupOn, { signup_n: 1 });
      return 'created';
    },
    async reserveAttempt(name, now) {
      const a = s.accounts.get(name);
      if (!a) return { status: 'missing' };
      if (a.lock_until_ms > now) return { status: 'locked', retry_after_s: Math.ceil((a.lock_until_ms - now) / 1000) };
      if (a.lock_until_ms) { a.fails = 0; a.lock_until_ms = 0; }
      a.fails += 1;
      if (a.fails >= LOCK_AFTER) a.lock_until_ms = now + LOCK_MS;
      return { status: 'ok', fails: a.fails };
    },
    async clearFails(name) { const a = s.accounts.get(name); if (a) { a.fails = 0; a.lock_until_ms = 0; } },
    async updatePerson(target, apply, claim) {
      let id = target.aid ?? target.tmp;
      let kind = target.aid ? 'research' as const : target.who;
      if (target.aid && s.people.get(target.aid)?.withdrawn) { kind = target.who; id = target.tmp; }
      if (!id) return { status: 'duplicate', kind, claim: null };
      let claimState: 'new' | 'dup' | null = null;
      let existing: (Record<string, unknown> | undefined)[] = [];
      if (claim) {
        const col = s.cols[claim.col];
        existing = claim.ids.map((x) => { const d = col.get(x); return d ? structuredClone(d) : undefined; });
        const missing = existing.filter((d) => !d).length;
        claimState = missing ? 'new' : 'dup';
        if (missing && claim.limits?.some((l) => [...col.values()].filter((d) => d[l.field] === l.value).length + missing > l.max)) return { status: 'limit', kind, claim: claimState };
      }
      const prev = s.people.get(id);
      const out = apply(prev ? structuredClone(prev) : undefined, kind, claimState, existing);
      if (!out) return { status: 'duplicate', kind, claim: claimState };
      if (out.doc) s.people.set(id, structuredClone(out.doc));
      for (const w of out.writes) s.cols[w.col].set(w.id, structuredClone(w.data));
      return { status: 'applied', kind, claim: claimState };
    },
    async bumpDaily(day, inc) {
      const d = s.daily.get(day) ?? {};
      for (const [k, v] of Object.entries(inc) as [keyof DailyDoc, number][]) d[k] = (d[k] ?? 0) + v;
      s.daily.set(day, d);
    },
    async bumpDailyOnce(day, requestId, inc) {
      const key = `${day}:${requestId}`;
      if (s.counterRequests.has(key)) return false;
      s.counterRequests.add(key);
      await s.bumpDaily(day, inc);
      return true;
    },
    async listPeople() { return [...s.people.values()].map((p) => structuredClone(p)); },
    async listAccounts() { return [...s.accounts].map(([name, acc]) => ({ name, acc: structuredClone(acc) })); },
    async listPeopleById() { return new Map([...s.people].map(([k, v]) => [k, structuredClone(v)])); },
    async listFeedback() { return [...s.cols.feedback].map(([id, d]) => ({ ...structuredClone(d), attempt_id: id }) as unknown as FeedbackDoc); },
    async listContacts() { return [...s.cols.contacts.values()].map((d) => structuredClone(d) as unknown as ContactDoc); },
    async listDaily() { return Object.fromEntries([...s.daily].map(([k, v]) => [k, { ...v }])); },
    async getStatsCache() { return s.cache; },
    async setStatsCache(c) { s.cache = c; },
    async getProgress(aid) { const p = s.progress.get(aid); return p ? { ...p } : null; },
    async putProgress(aid, save, baseRev, now) {
      const cur = s.progress.get(aid);
      if ((cur?.rev ?? 0) !== baseRev) return { status: 'conflict', current: cur ? { ...cur } : null };
      const doc = { save, rev: baseRev + 1, updated_at: now };
      s.progress.set(aid, doc);
      return { status: 'ok', rev: doc.rev, updated_at: now };
    },
  };
  return s;
}
