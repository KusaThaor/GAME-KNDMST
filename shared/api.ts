/**
 * Hợp đồng của /api/auth, /api/contact, /api/go, /api/feedback và bộ kiểm định dạng dùng ở cả hai phía.
 * Không import runtime gì ngoài file có đuôi `.js`.
 */
import type { CounterId, LandingSrcId } from './metrics.js';

// ---------- tài khoản ----------
export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;
export const PASSWORD_MIN = 8, PASSWORD_MAX = 72;
export const normalizeUsername = (v: string): string => v.normalize('NFKC').trim().toLowerCase();

export type UsernameProblem = 'format' | 'looks_like_phone';
/** Tên đăng nhập là biệt danh: chặn chuỗi giống số điện thoại (từ 8 chữ số trở lên). */
export function usernameProblem(v: string): UsernameProblem | null {
  if (!USERNAME_RE.test(v)) return 'format';
  return v.replace(/\D/g, '').length >= 8 ? 'looks_like_phone' : null;
}

export interface ConsentChoices { age16: boolean; account: boolean; research: boolean }
export type AuthRequest =
  | { action: 'signup'; username: string; password: string; consent: ConsentChoices; consent_version: string }
  | { action: 'login'; username: string; password: string }
  | { action: 'logout' }
  /** Khách (không tài khoản) tick ô nghiên cứu: server cấp cookie `vku_g` mang một mã ngẫu nhiên. `research:false` = xóa cookie đó. */
  | { action: 'guest'; research: boolean; consent_version: string }
  | { action: 'me' };
/** `slot` = mã ô lưu trên máy (16 ký tự hex, băm từ mã tài khoản, không suy ngược được). Không bao giờ trả mã tài khoản cho trình duyệt. */
export type AuthOk = { ok: true; session: { slot: string; research: boolean } | null };
export type AuthError = 'bad_request' | 'bad_username' | 'bad_password' | 'consent_required' | 'consent_outdated' | 'username_taken'
  | 'wrong_credentials' | 'locked' | 'busy' | 'unavailable' | 'origin_not_allowed';
export type AuthResponse = AuthOk | { ok: false; error: AuthError; retry_after_s?: number };

// ---------- liên hệ nhận tin ----------
export type ContactKind = 'email' | 'zalo';
/** Zalo = số di động Việt Nam. Trả về dạng chuẩn 0xxxxxxxxx, hoặc null. */
export function normalizeZalo(v: string): string | null {
  const d = v.normalize('NFKC').trim().replace(/[\s.\-()]/g, '').replace(/^\+?84(?=\d{9}$)/, '0');
  return /^0(3[2-9]|5[25689]|7[06-9]|8[1-9]|9[0-46-9])\d{7}$/.test(d) ? d : null;
}
export function normalizeEmail(v: string): string | null {
  const e = v.normalize('NFKC').trim().toLowerCase();
  const ok = e.length <= 120 && !e.includes('..')
    && /^[^\s@<>(),;:"\\]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$/.test(e);
  return ok ? e : null;
}
export interface ContactRequest {
  /** Khách cũng được gửi (từ 09/12). Ít nhất một trong hai ô. */
  who: 'account' | 'guest';
  email?: string;
  zalo?: string;
  agree: true;
  consent_version: string;
  tmp: string;                              // mã tạm của lần chơi (dùng khi không đồng ý nghiên cứu)
  paid_packs: string[];                     // gói đã bấm ô thanh toán trên máy này
}
export type ContactResponse = { ok: true; duplicate: boolean }
  | { ok: false; error: 'bad_request' | 'bad_contact' | 'agree_required' | 'rate_limited' | 'unavailable' | 'origin_not_allowed' };

// ---------- bộ đếm trước khi chọn cách chơi: POST /api/go ----------
/** first = lần đầu trên trình duyệt này; day_first = lần đầu trong ngày VN (chỉ dùng cho 'landing' → landing_d). */
export interface CounterRequest {
  c: CounterId; first: boolean; day_first?: boolean; src?: LandingSrcId; nostore?: boolean;
  /** Reused only while retrying the pending landing request, deduped atomically by the server. */
  request_id?: string;
}

// ---------- khảo sát: POST /api/feedback ----------
/** placement quyết định bộ câu hỏi: demo_end → bộ 'end', exit → bộ 'exit', page1 → bộ 'page1' (src/config/survey.ts). */
export type SurveyPlacement = 'demo_end' | 'exit' | 'page1';
export type AnswerValue = string | number | boolean | string[];
export interface SurveyRequest {
  attempt_id: string;                       // UUID riêng của lần mở form — chống gửi trùng
  survey_version: string;
  placement: SurveyPlacement;
  /** 'a' = chỉ Phần A (bỏ qua / đóng tab ở Phần B); 'ab' = đủ hai phần; 'b' = chỉ Phần B (cuối game, đã gửi phiếu page1) */
  stage: 'a' | 'ab' | 'b';
  /** phiếu mở từ đâu: màn kết / nút Thoát trong Menu / hỏi lại khi người bỏ dở quay lại */
  trigger: 'end' | 'menu' | 'return';
  who: 'account' | 'guest';
  tmp: string;
  /** KHÔNG chứa Email/Zalo: liên hệ đi riêng qua /api/contact. */
  answers: Record<string, AnswerValue>;
  /** `notify` là đáp án đã trả lời sau Trang 1, gửi kèm chứ không hỏi lại (src/ui/game/page1Carry.ts). */
  carried?: boolean;
  /** Mã riêng của phiếu Trang 1 gốc; chỉ gửi kèm phiếu exit/demo_end đã mang đáp án đó. */
  page1_attempt_id?: string;
}

// ---------- tiến độ tài khoản: GET/PUT /api/progress (cần cookie phiên vku_s) ----------
/** `save` = chuỗi JSON của SaveState (src/core/save.ts), server không đọc bên trong. rev 0 = chưa có bản nào. */
export type ProgressGetResponse = { ok: true; save: string | null; rev: number; updated_at: number }
  | { ok: false; error: 'session_required' | 'unavailable' | 'origin_not_allowed' };
/** PUT: ghi khi `base_rev` bằng rev hiện tại trên server; lệch → 409 kèm bản server. */
export interface ProgressPutRequest { save: string; base_rev: number }
export type ProgressPutResponse = { ok: true; rev: number; updated_at: number }
  | { ok: false; error: 'conflict'; save: string | null; rev: number; updated_at: number }
  | { ok: false; error: 'bad_request' | 'too_large' | 'session_required' | 'unavailable' | 'origin_not_allowed' };
export const PROGRESS_MAX_BYTES = 200_000;
