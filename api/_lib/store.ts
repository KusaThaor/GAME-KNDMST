/**
 * Giao diện lưu trữ của các API đo MVP. Bản thật: firestore.ts. Bản bộ nhớ (unit test, dev): memory.ts.
 * Mọi thao tác "đọc rồi ghi" đều nằm TRONG một phương thức → bản thật chạy bằng transaction, không lách được khi gửi song song.
 */
import type { LandingSrcId, PersonKind, SrcId, Who } from '../../shared/metrics.js';
import type { ConsentChoices } from '../../shared/api.js';

export interface AreaTotals { n: number; s: number; u: number }

/** Document `people`: số đếm của MỘT người (research → khóa là aid) hoặc MỘT lần chơi (account/guest → khóa là tmp). */
export interface PersonDoc {
  kind: PersonKind;
  internal: boolean;
  first: Record<string, string>;            // bước → ngày VN đầu tiên đạt
  secs: Record<string, number>;             // ngày → giây chơi
  pd: Record<string, 1>;                    // ngày → đã có giờ chơi (nd)
  areas: Record<string, AreaTotals>;
  paid_contact: string[];                   // mã gói đã bấm thanh toán, gửi kèm lúc để lại liên hệ
  batches: string[];                        // tối đa 30 batch_id gần nhất
  updated_ms: number;
  withdrawn?: boolean;                      // đã rút đồng ý nghiên cứu: server bỏ event thô
  consent?: { version: string; at_ms: number };   // khách đồng ý nghiên cứu (không có tài khoản): bằng chứng đồng ý, lấy từ cookie ký
  src?: SrcId;                              // nguồn chạm đầu (threads|facebook|banbe|direct); chỉ ghi khi còn trống
}

export interface Account {
  aid: string;
  hash: string;                             // hex
  salt: string;                             // hex
  scrypt: { N: number; r: number; p: number; len: number };
  created_ms: number;
  consent: { version: string; at_ms: number } & ConsentChoices;
  internal: boolean;
  fails: number;
  lock_until_ms: number;
}

export type DailyDoc = Partial<Record<
  'click_threads' | 'click_story' | 'click_facebook' | 'click_banbe' | 'landing_n' | 'landing_u' | 'cta_n' | 'cta_u'
  | 'notice_n' | 'notice_u' | 'guest_start_n' | 'guest_start_u' | 'signup_n'
  | 'consent_n' | 'consent_u' | 'signup_open_n' | 'signup_open_u' | 'landing_d'
  | `landing_u_${LandingSrcId}` | 'landing_u_robot' | 'landing_u_nostore' | 'click_robot' | 'click_error', number>>;

/** Document ghi kèm trong cùng transaction với `people`. */
export interface DocWrite { col: 'event_batches' | 'feedback' | 'contacts'; id: string; data: Record<string, unknown> }

export interface PersonTarget {
  aid: string | null;                       // chỉ có khi là người research; null = account/guest theo tmp
  tmp: string | null;
  who: Who;               // loại dùng khi rơi về tmp (không research, hoặc đã rút đồng ý)
}
/**
 * Đọc các document "chủ" trước khi ghi: tất cả đã có → 'dup', còn thiếu → 'new'.
 * `limits`: không cho số document có `field == value` vượt `max` sau khi thêm các document còn thiếu.
 */
export interface ClaimSpec { col: DocWrite['col']; ids: string[]; limits?: { field: string; value: string; max: number }[] }
export type ApplyResult = { doc?: PersonDoc; writes: DocWrite[] } | null;   // null = không ghi gì (trùng); thiếu doc = không đụng `people`
/** `existing` = nội dung hiện có của từng id trong `claim.ids` (undefined = chưa có). */
export type PersonApply = (prev: PersonDoc | undefined, kind: PersonKind, claim: 'new' | 'dup' | null, existing: (Record<string, unknown> | undefined)[]) => ApplyResult;
export interface UpdateOutcome { status: 'applied' | 'duplicate' | 'limit'; kind: PersonKind; claim: 'new' | 'dup' | null }

export type ReserveOutcome = { status: 'ok'; fails: number } | { status: 'locked'; retry_after_s: number } | { status: 'missing' };

export interface CachedStats { at_ms: number; ttl_ms: number; body: unknown }

/** Tiến độ của một tài khoản, doc `${prefix}progress/{aid}`. Không dùng cho phân tích. */
export interface ProgressDoc { save: string; rev: number; updated_at: number }
export type PutProgressOutcome = { status: 'ok'; rev: number; updated_at: number } | { status: 'conflict'; current: ProgressDoc | null };

/** Phiếu khảo sát như ghi bởi api/_lib/feedback.ts. `aid` chỉ được xuất dạng mã giả danh cho research. */
export interface FeedbackDoc {
  survey_version: string; placement: 'demo_end' | 'exit' | 'page1'; finished: boolean; kind: string; internal: boolean; created_ms: number;
  attempt_id?: string; stage?: 'a' | 'ab' | 'b'; trigger?: 'end' | 'menu' | 'return'; answers: Record<string, string | number | boolean | string[]>; aid?: string;
  /** Đáp án `notify` lấy lại từ phiếu sau Trang 1. */
  carried?: boolean;
  /** Mã của phiếu Trang 1 có đáp án được mang sang phiếu này. */
  page1_attempt_id?: string;
}

/** A contact document; the export view projects this down to lead fields only. */
export interface ContactDoc {
  kind: 'email' | 'zalo';
  value: string;
  lead: string;
  consent_version: string;
  agreed_ms: number;
  internal: boolean;
  aid?: string;
  owner?: string;
  gday?: string;
}

export interface Store {
  getAccount(name: string): Promise<Account | null>;
  /** Tạo tài khoản (không ghi đè); cộng daily.signup_n khi `countSignupOn` có ngày. */
  createAccount(name: string, acc: Account, countSignupOn: string | null): Promise<'created' | 'exists'>;
  /** Nguyên tử: kiểm khóa → cộng bộ đếm sai → khóa nếu đủ 5. Gọi TRƯỚC khi so mật khẩu. */
  reserveAttempt(name: string, now: number): Promise<ReserveOutcome>;
  clearFails(name: string): Promise<void>;
  updatePerson(target: PersonTarget, apply: PersonApply, claim?: ClaimSpec): Promise<UpdateOutcome>;
  bumpDaily(day: string, inc: DailyDoc): Promise<void>;
  /** Increments only once per day/request ID; retries return false without incrementing. */
  bumpDailyOnce(day: string, requestId: string, inc: DailyDoc): Promise<boolean>;
  listPeople(): Promise<PersonDoc[]>;
  /** Cho danh sách người chơi (tab riêng của Sheet): tài khoản theo tên đăng nhập, và `people` theo id document. */
  listAccounts(): Promise<{ name: string; acc: Account }[]>;
  listPeopleById(): Promise<Map<string, PersonDoc>>;
  listDaily(): Promise<Record<string, DailyDoc>>;
  /** Cho tab "Khảo sát" của Sheet: mọi phiếu trong collection feedback (không có Email/Zalo). */
  listFeedback(): Promise<FeedbackDoc[]>;
  /** Cho view contacts đã xác thực; caller chỉ được trả các trường lead đã cho phép. */
  listContacts(): Promise<ContactDoc[]>;
  getStatsCache(): Promise<CachedStats | null>;
  setStatsCache(c: CachedStats): Promise<void>;
  getProgress(aid: string): Promise<ProgressDoc | null>;
  /** Nguyên tử: chỉ ghi khi rev hiện tại (0 nếu chưa có) bằng `baseRev`; ghi xong rev = baseRev + 1. */
  putProgress(aid: string, save: string, baseRev: number, now: number): Promise<PutProgressOutcome>;
}

export const MAX_BATCH_IDS = 30;
export const LOCK_AFTER = 5;
export const LOCK_MS = 15 * 60_000;
