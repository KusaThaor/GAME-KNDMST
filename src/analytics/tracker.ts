/**
 * Bộ gom số đếm phía trình duyệt (docs/MEASUREMENT_MVP.md mục 2 và 6).
 * - Mọi người chơi: gom `TallyBucket` (bước, giây chơi, khu vực), gửi tới /api/collect. Không có mã nhận dạng ngoài `tmp` của lần chơi (sessionStorage).
 * - Chỉ người `research` (tài khoản + đồng ý nghiên cứu) mới có event thô; hàng đợi của họ nằm ở localStorage, người khác ở sessionStorage.
 * - Người `account`/`guest`: cờ "đã đếm" ở localStorage (`vku.seen<suffix>`) để không đếm một bước/khu vực hai lần. Cờ không phải mã nhận dạng.
 *   Cờ chỉ được GHI sau khi server trả 2xx (hoặc sendBeacon nhận lô lúc đóng tab); lô bị bỏ thì lần chơi sau gửi lại.
 * - Gửi mỗi 120 giây, khi ẩn tab (sendBeacon) và ngay khi có bước mới. Gửi lại GIỮ NGUYÊN batch_id và nội dung
 *   tới khi server trả 2xx hoặc 400/401/403/413. 401 session_required: bỏ lô, ngừng gửi trong phiên, game vẫn chơi.
 */
import type { AnalyticsEvent, CollectBatch, EventName, PropValue, ReleaseStage } from '../../shared/events';
import { FORBIDDEN_PROP_KEYS } from '../../shared/events';
import { TALLY_LIMITS, isSrcId, vnDay, type SrcId, type StepId, type TallyBucket, type Who } from '../../shared/metrics';
import type { MeasureSink } from './measure';
import { saveSuffix, type Identity } from '../account/identity';

const K = { tmp: 'vku.tmp', queue: 'vku.q', seen: 'vku.seen', session: 'htx.session', src: 'vku.src' } as const;
/** Khóa của bản cũ (đồng ý kiểu cũ): dọn một lần. */
const LEGACY_KEYS = ['htx.consent', 'htx.visitor_id', 'htx.queue'] as const;
const SESSION_IDLE_MS = 30 * 60 * 1000;
const FLUSH_MS = 120_000;
/** Trình duyệt từ chối fetch keepalive có body quá 64 KB. */
const KEEPALIVE_MAX = 50_000;
const MAX_EVENTS = 1000, MAX_PENDING = 20, TRIES = 3;
const IMMEDIATE: ReadonlySet<EventName> = new Set([
  'game_started', 'page_started', 'page_completed', 'milestone_completed', 'end_message_sent', 'public_demo_completed', 'feedback_submitted', 'pipeline_test',
]);

const uuid = () => crypto.randomUUID();
const safeGet = (s: Storage, k: string) => { try { return s.getItem(k); } catch { return null; } };
const safeSet = (s: Storage, k: string, v: string) => { try { s.setItem(k, v); } catch { /* bộ nhớ đầy/bị chặn */ } };
const store = (kind: 'local' | 'session'): Storage | null => { try { return kind === 'local' ? localStorage : sessionStorage; } catch { return null; } };

/** Dọn ba khóa của cách đồng ý cũ. An toàn khi gọi nhiều lần. */
export function cleanLegacyAnalytics(): void {
  const ls = store('local');
  if (ls) for (const k of LEGACY_KEYS) { try { ls.removeItem(k); } catch { /* */ } }
}

export type FlushResult = { ok: boolean; status?: number; body?: unknown };

export interface TrackerOptions {
  disabled?: boolean;
  identity: Identity;
  releaseStage: ReleaseStage;
  endpoint?: string;
  buildVersion?: string;
  fetchImpl?: typeof fetch;
  autoFlush?: boolean;
  /** Chỉ cho trang kiểm tra đường ống ở bản test: xếp event thô kể cả khi không phải `research`. */
  rawEvents?: boolean;
  now?: () => number;
  /** Chờ giữa các lần thử lại (mặc định 800 ms × số lần). Test đặt 0. */
  retryMs?: number;
}

interface Seen { s: string[]; a: string[]; d: string[] }
/** Phần lưu xuống máy: để lô treo / bucket đang mở sống qua việc tải lại trang. */
interface Persisted { owner: string; tmp: string; pending: CollectBatch[]; events: AnalyticsEvent[]; buckets: TallyBucket[]; areaSec: Record<string, number> }

export class Tracker implements MeasureSink {
  readonly who: Who;
  readonly research: boolean;
  readonly buildVersion: string;
  private readonly owner: string;
  private readonly tmp: string;
  private readonly queueStore: Storage | null;
  private readonly seenKey: string;
  private readonly seen: Seen;             // cờ trong bộ nhớ (chưa chắc đã được server nhận)
  private committed: Seen;               // cờ đã được server ack, ghi ở localStorage
  private readonly rawOn: boolean;
  private readonly endpoint: string;
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;
  private events: AnalyticsEvent[] = [];
  private buckets: TallyBucket[] = [];
  private areaSec: Record<string, number> = {};
  private pending: CollectBatch[] = [];
  private stepsSeen = new Set<string>();
  private inflight: Promise<FlushResult | null> | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private attemptId: string | null = null;
  private stopped = false;
  private droppedCount = 0;
  private guestRetryAt = 0;

  constructor(private opts: TrackerOptions) {
    const id = opts.identity;
    this.who = id.mode === 'account' ? 'account' : 'guest';
    this.research = id.research === true;               // tài khoản đồng ý nghiên cứu, hoặc khách đã tick ô theo dõi (cookie vku_g do server cấp)
    this.rawOn = this.research || opts.rawEvents === true;
    this.owner = id.mode === 'account' ? id.slot : (id.research ? 'guest-r' : 'guest');
    this.endpoint = opts.endpoint ?? '/api/collect';
    this.fetchImpl = opts.fetchImpl ?? fetch.bind(globalThis);
    this.now = opts.now ?? Date.now;
    this.buildVersion = opts.buildVersion ?? __BUILD_VERSION__;
    if (opts.disabled) {
      this.stopped = true;
      this.tmp = this.seenKey = '';
      this.queueStore = null;
      this.seen = this.committed = { s: [], a: [], d: [] };
      return;
    }
    cleanLegacyAnalytics();
    this.tmp = this.loadTmp();
    this.queueStore = store(this.research ? 'local' : 'session');
    this.seenKey = K.seen + saveSuffix(id);
    this.seen = this.loadSeen();
    this.committed = { s: [...this.seen.s], a: [...this.seen.a], d: [...this.seen.d] };
    this.restore();
    this.adoptPendingFlags();
    if (opts.autoFlush !== false && typeof window !== 'undefined') {
      this.timer = setInterval(() => void this.flush(), FLUSH_MS);
      window.addEventListener('pagehide', () => this.flushBeacon());
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.flushBeacon(); });
      if (this.pending.length || this.buckets.length || this.events.length) void this.flush();   // lô còn treo từ lần trước
    }
  }

  get isStopped(): boolean { return this.stopped; }
  /** Số lô/event bị bỏ không gửi được (chỉ trong bộ nhớ, để debug; không lưu, không gửi đi). */
  get dropped(): number { return this.droppedCount; }

  private drop(reason: string, events: number, steps: readonly string[], status?: number, batches = 1) {
    this.droppedCount += Math.max(batches, events > 0 ? 1 : 0);
    console.warn('[tracker] drop', { reason, ...(status !== undefined ? { status } : {}), events, steps: [...new Set(steps)] });
  }
  private stepsOf(b: CollectBatch): string[] { return (b.tally?.buckets ?? []).flatMap((x) => x.steps); }
  setAttempt(id: string | null) { this.attemptId = id; }

  // ---------- mã tạm, cờ đã đếm, hàng đợi ----------
  private loadTmp(): string {
    const ss = store('session');
    let v = ss ? safeGet(ss, K.tmp) : null;
    if (!v || !/^[0-9a-f-]{36}$/i.test(v)) { v = uuid(); if (ss) safeSet(ss, K.tmp, v); }
    return v;
  }

  private loadSeen(): Seen {
    const empty: Seen = { s: [], a: [], d: [] };
    if (this.research) return empty;                          // server chống lặp theo tài khoản
    const ls = store('local');
    try {
      const v = JSON.parse((ls && safeGet(ls, this.seenKey)) ?? 'null') as Partial<Seen> | null;
      const arr = (x: unknown) => (Array.isArray(x) ? x.filter((e): e is string => typeof e === 'string').slice(0, 400) : []);
      return v ? { s: arr(v.s), a: arr(v.a), d: arr(v.d).slice(-30) } : empty;
    } catch { return empty; }
  }
  /**
   * Cờ chỉ GHI XUỐNG MÁY (localStorage) sau khi server trả 2xx cho lô mang chúng (hoặc khi sendBeacon nhận lô lúc đóng tab).
   * `this.seen` là bản trong bộ nhớ, dùng để không gửi trùng trong phiên; `this.committed` là bản đã được ack.
   * Lô bị bỏ (400/403/413/401, tràn hàng đợi) → cờ không được ghi, NHƯNG bước page1–4 chỉ phát MỘT lần nên bước nằm trong lô bị bỏ là mất hẳn,
   * không có lần gửi lại (chỉ còn dấu vết ở console.warn '[tracker] drop' và bộ đếm `dropped`).
   */
  private saveSeen() { const ls = store('local'); if (ls && !this.research) safeSet(ls, this.seenKey, JSON.stringify(this.committed)); }

  /** Đưa cờ mà một lô mang theo vào bản đã ack và ghi xuống máy. */
  private commitFlags(buckets: readonly TallyBucket[]) {
    if (this.research) return;
    const add = (list: string[], v: string) => { if (!list.includes(v)) list.push(v); };
    for (const b of buckets) {
      for (const s of b.steps) add(this.committed.s, s);
      for (const [code, d] of Object.entries(b.areas)) if (d.u === 1) add(this.committed.a, code);
      if (b.nd === 1) add(this.committed.d, vnDay(Date.parse(b.t)));
    }
    this.committed.d = this.committed.d.slice(-30);
    this.saveSeen();
  }

  /** Sau tải lại: bước/khu/ngày còn nằm trong lô treo hoặc bucket đang mở coi như đã đếm (sẽ được gửi lại), để không phát sinh bản thứ hai. */
  private adoptPendingFlags() {
    if (this.research) return;
    const buckets = [...this.pending.flatMap((b) => b.tally?.buckets ?? []), ...this.buckets];
    for (const b of buckets) {
      for (const s of b.steps) if (!this.seen.s.includes(s)) this.seen.s.push(s);
      for (const [code, d] of Object.entries(b.areas)) if (d.u === 1 && !this.seen.a.includes(code)) this.seen.a.push(code);
      if (b.nd === 1) { const day = vnDay(Date.parse(b.t)); if (!this.seen.d.includes(day)) this.seen.d.push(day); }
    }
  }

  private persist() {
    if (!this.queueStore) return;
    const p: Persisted = { owner: this.owner, tmp: this.tmp, pending: this.pending, events: this.events.slice(-MAX_EVENTS), buckets: this.buckets, areaSec: this.areaSec };
    safeSet(this.queueStore, K.queue, JSON.stringify(p));
  }

  private restore() {
    if (!this.queueStore) return;
    try {
      const p = JSON.parse(safeGet(this.queueStore, K.queue) ?? 'null') as Persisted | null;
      if (!p || p.owner !== this.owner || (!this.research && p.tmp !== this.tmp)) return;   // của người khác / lần chơi khác → bỏ
      if (Array.isArray(p.pending)) this.pending = p.pending.slice(-MAX_PENDING);
      if (Array.isArray(p.events)) this.events = p.events;
      if (Array.isArray(p.buckets)) this.buckets = p.buckets;
      if (p.areaSec && typeof p.areaSec === 'object') this.areaSec = p.areaSec;
    } catch { /* hỏng thì bỏ */ }
  }

  /** Xóa hết hàng đợi trên máy (đăng xuất, hoặc server bảo không còn phiên). */
  private clearQueue(reason = 'clear') {
    const n = this.pending.length;
    const ev = this.pending.reduce((a, b) => a + b.events.length, 0) + this.events.length;
    const steps = [...this.pending.flatMap((b) => this.stepsOf(b)), ...this.buckets.flatMap((b) => b.steps)];
    if (n || ev || this.buckets.length) this.drop(reason, ev, steps, undefined, n);
    this.pending = []; this.events = []; this.buckets = []; this.areaSec = {};
    if (this.queueStore) { try { this.queueStore.removeItem(K.queue); } catch { /* */ } }
  }

  // ---------- bucket ----------
  private bucket(): TallyBucket {
    const t = this.now(), last = this.buckets[this.buckets.length - 1];
    if (last && vnDay(Date.parse(last.t)) === vnDay(t)) return last;
    if (this.buckets.length >= TALLY_LIMITS.maxBuckets) this.seal();   // đầy: đóng gói rồi mở bucket mới
    const b: TallyBucket = { t: new Date(t).toISOString(), steps: [], sec: 0, nd: 0, areas: {} };
    this.buckets.push(b);
    return b;
  }

  /** Báo một bước người-chơi (enter, page1…). Bước đã có cờ thì bỏ; bước mới gửi ngay. */
  step(id: StepId): void {
    if (this.stopped) return;
    if (this.research ? this.stepsSeen.has(id) : this.seen.s.includes(id)) return;
    this.stepsSeen.add(id);
    if (!this.research) this.seen.s.push(id);
    const b = this.bucket();
    if (!b.steps.includes(id)) b.steps.push(id);
    this.persist();
    void this.flush();
  }

  area(code: string, d: { n?: number; s?: number }): void {
    if (this.stopped) return;
    const n = d.n ?? 0, s = d.s ?? 0;
    if (!(n > 0) && !(s > 0)) return;
    const b = this.bucket();
    const a = (b.areas[code] ??= { n: 0, s: 0, u: 0 });
    a.n += n; a.s = Math.round((a.s + s) * 10) / 10;
    if (!this.research && !this.seen.a.includes(code)) { this.seen.a.push(code); a.u = 1; }
    if (this.rawOn) {
      if (n > 0) this.pushEvent('area_event', { code, n, s: 0 });
      if (s > 0) this.areaSec[code] = (this.areaSec[code] ?? 0) + s;      // giây gộp, phát khi flush
    }
    this.persist();
  }

  /** Nhịp chơi thật (mỗi 15 giây) cộng vào `sec`; `nd` = 1 ở lần đầu có giờ chơi trong ngày VN trên máy này. */
  private addPlaySeconds(sec: number) {
    if (this.stopped || !(sec > 0)) return;
    const b = this.bucket();
    b.sec = Math.round((b.sec + sec) * 10) / 10;
    const day = vnDay(this.now());
    if (!this.research && !this.seen.d.includes(day)) { this.seen.d.push(day); b.nd = 1; }
    this.persist();
  }

  // ---------- event thô ----------
  private sessionId(): string {
    const ss = store('session');
    const now = this.now();
    let s: { id: string; last: number } | null = null;
    try { s = JSON.parse((ss && safeGet(ss, K.session)) ?? 'null'); } catch { s = null; }
    if (!s || now - s.last > SESSION_IDLE_MS) s = { id: uuid(), last: now };
    s.last = now;
    if (ss) safeSet(ss, K.session, JSON.stringify(s));
    return s.id;
  }

  private pushEvent(name: EventName, props?: Record<string, PropValue>) {
    this.events.push({
      event_id: uuid(), name, client_time: new Date(this.now()).toISOString(),
      visitor_id: this.tmp, session_id: this.sessionId(), attempt_id: this.attemptId,
      ...(props && Object.keys(props).length ? { props } : {}),
    });
    if (this.events.length > MAX_EVENTS) { const cut = this.events.length - MAX_EVENTS; this.events.splice(0, cut); this.drop('events_overflow', cut, [], undefined, 0); }
  }

  track(name: EventName, props?: Record<string, PropValue>) {
    if (this.stopped) return;
    if (name === 'active_heartbeat') {            // nhịp giờ chơi: vào `sec`, không gửi từng event
      const ms = props?.active_delta_ms;
      if (typeof ms === 'number') this.addPlaySeconds(ms / 1000);
      return;
    }
    if (!this.rawOn) return;
    if (props) for (const k of Object.keys(props)) {
      if (FORBIDDEN_PROP_KEYS.has(k.toLowerCase())) { console.warn(`[analytics] bỏ khóa cấm: ${k}`); delete props[k]; }
    }
    this.pushEvent(name, props);
    this.persist();
    if (IMMEDIATE.has(name)) void this.flush();
  }

  /** Nguồn chạm đầu: landing ghi sessionStorage['vku.src'] (threads|facebook|banbe|direct). Thiếu/lạ → 'direct'. */
  private src(): SrcId {
    const ss = store('session');
    const v = ss ? safeGet(ss, K.src) : null;
    return isSrcId(v) ? v : 'direct';
  }

  // ---------- đóng gói và gửi ----------
  /** Gom bucket + event đang mở thành một lô MỚI (nội dung đóng băng từ đây). */
  private seal() {
    for (const [code, s] of Object.entries(this.areaSec)) if (s > 0) this.pushEvent('area_event', { code, n: 0, s: Math.round(s * 10) / 10 });
    this.areaSec = {};
    const buckets = this.buckets;
    const events = this.events.splice(0, 200);
    if (!buckets.length && !events.length) return;
    this.buckets = [];
    this.pending.push({
      batch_id: uuid(), build_version: this.buildVersion, release_stage: this.opts.releaseStage, events,
      // Lô chỉ có events (buckets: []) vẫn mang tally.who, nếu không server mặc định 'account' và khách bị 401. Chỉ làm với người nghiên cứu
      // (chỉ họ có events); người không research mà gửi tally rỗng sẽ khiến server tạo document người rỗng.
      ...(buckets.length || this.research ? { tally: { who: this.who, tmp: this.tmp, sent_at: new Date(this.now()).toISOString(), buckets, src: this.src() } } : {}),
    });
    if (this.pending.length > MAX_PENDING) {
      const cut = this.pending.splice(0, this.pending.length - MAX_PENDING);
      this.drop('queue_overflow', cut.reduce((a, b) => a + b.events.length, 0), cut.flatMap((b) => this.stepsOf(b)), undefined, cut.length);
    }
    this.persist();
  }

  /** Gửi hết số đếm đang có. Trả kết quả lô cuối (để test và trang kiểm tra hiển thị). */
  flush(): Promise<FlushResult | null> {
    if (this.stopped) return Promise.resolve(null);
    if (this.now() < this.guestRetryAt) return Promise.resolve(null);   // khách vừa bị 401: chờ rồi mới thử lại, không gửi liên tục
    // đang gửi: chờ kết quả; chỉ gửi tiếp phần mới phát sinh nếu lần vừa rồi thành công (lỗi thì để lần flush sau thử lại)
    if (this.inflight) return this.inflight.then((r) => (r?.ok && (this.buckets.length || this.events.length) ? this.flush() : r));
    // Còn lô treo thì gửi lô đó trước, chưa đóng gói thêm: mất mạng lâu cũng không dồn quá MAX_PENDING rồi rơi mất bước.
    if (!this.pending.length) this.seal();
    if (!this.pending.length) return Promise.resolve(null);
    this.inflight = this.sendAll().finally(() => { this.inflight = null; });
    return this.inflight;
  }

  private async sendAll(): Promise<FlushResult | null> {
    let last: FlushResult | null = null;
    while (!this.stopped) {
      if (!this.pending.length && (this.events.length || this.buckets.length)) this.seal();   // phần dồn lại trong lúc gửi lô treo
      if (!this.pending.length) break;
      const batch = this.pending[0];
      last = await this.sendOne(batch);
      const s = last.status;
      if (last.ok) this.commitFlags(batch.tally?.buckets ?? []);   // chỉ khi server nhận 2xx mới ghi cờ xuống máy
      if (last.ok) { this.pending.shift(); this.persist(); continue; }
      if (s === 400 || s === 403 || s === 413) {
        this.drop(`http_${s}`, batch.events.length, this.stepsOf(batch), s);
        this.pending.shift(); this.persist(); continue;
      }
      if (s === 401) {
        if (this.who === 'guest') {                 // cookie khách có thể chưa có/hết hạn: giữ lô, thử lại ở lần flush sau (sau khoảng chờ)
          this.guestRetryAt = this.now() + (this.opts.retryMs ?? 30_000);
          break;
        }
        this.stopped = true; this.clearQueue('http_401');   // tài khoản mất phiên: bỏ hết, ngừng gửi, game vẫn chơi
        break;
      }
      break;                                        // lỗi mạng/5xx: giữ lô nguyên vẹn, lần flush sau gửi lại
    }
    return last;
  }

  /** Nội dung gửi đi: chỉ `sent_at` được làm mới mỗi lần gửi, để server tính đúng NGÀY CHƠI cho lô gửi lại sau nhiều giờ mất mạng. */
  private bodyOf(batch: CollectBatch): string {
    return JSON.stringify(batch.tally ? { ...batch, tally: { ...batch.tally, sent_at: new Date(this.now()).toISOString() } } : batch);
  }

  private async sendOne(batch: CollectBatch): Promise<FlushResult> {
    let last: FlushResult = { ok: false };
    for (let i = 1; i <= TRIES; i++) {
      try {
        const payload = this.bodyOf(batch);
        const res = await this.fetchImpl(this.endpoint, {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: payload, keepalive: payload.length < KEEPALIVE_MAX, credentials: 'same-origin',
        });
        const body = await res.json().catch(() => null);
        last = { ok: res.ok, status: res.status, body };
        if (res.ok || [400, 401, 403, 413].includes(res.status)) return last;
      } catch { last = { ok: false }; }
      if (i < TRIES) await new Promise((r) => setTimeout(r, (this.opts.retryMs ?? 800) * i));
    }
    return last;
  }

  /** Khi ẩn tab / đóng tab: gửi nhanh bằng sendBeacon. Lô vẫn giữ trong hàng đợi (server bỏ lô trùng batch_id). */
  flushBeacon() {
    if (this.stopped || typeof navigator === 'undefined' || !navigator.sendBeacon) return;
    if (this.pending.length < 3) this.seal();
    for (const batch of this.pending.slice(0, 3)) {
      try {
        // Đóng tab: không có ack. Trình duyệt nhận lô (true) thì coi như đã đếm, nếu không lần sau mở lại sẽ đếm thêm một người nữa.
        if (navigator.sendBeacon(this.endpoint, new Blob([this.bodyOf(batch)], { type: 'application/json' }))) this.commitFlags(batch.tally?.buckets ?? []);
      } catch { /* */ }
    }
  }

  /** Bỏ hết số đếm chưa gửi và ngừng hẳn (đăng xuất). */
  discard() { this.stopped = true; this.clearQueue('discard'); this.dispose(); }

  dispose() { if (this.timer) clearInterval(this.timer); this.timer = null; }
}

/**
 * Gửi nốt số đếm còn nằm trên máy của `identity` (dùng khi đăng xuất ở landing, trước khi xóa identity) rồi dọn hàng đợi.
 * Chờ tối đa `timeoutMs` để đăng xuất không bị kẹt khi mạng yếu.
 */
export async function flushStored(identity: Identity, releaseStage: ReleaseStage, timeoutMs = 4000): Promise<void> {
  const t = new Tracker({ identity, releaseStage, autoFlush: false });
  await Promise.race([t.flush(), new Promise((r) => setTimeout(r, timeoutMs))]);
  t.discard();
}
