/**
 * Câu hỏi khảo sát (bộ của chủ dự án gửi 07/12/2026, sửa 09/12/2026). Form (FeedbackForm) và server (api/_lib/feedback.ts) cùng đọc file này.
 * Đổi câu hỏi thì đổi `version`. Chữ câu hỏi/đáp án là NGUYÊN VĂN chủ dự án duyệt; mã (`id`) cố định, đừng đổi trong kỳ đo.
 * Server cũng đọc file này → không import gì.
 *
 * Hai bộ phiếu (`sets`):
 *  - 'end'  = sau màn kết bản thử (placement demo_end).
 *  - 'exit' = bấm Thoát giữa chừng, hoặc hỏi lại khi người bỏ dở quay lại game (placement exit, bản rút gọn).
 *  - 'page1' = sau Trang 1 (từ 11/12): nguyên Phần A (nhận thông báo, liên hệ, vì sao).
 * Phiếu cuối của người đã gửi phiếu 'page1' chỉ gửi Phần B (stage 'b').
 * Hai phần (`part`): 'a' = câu North Star (nhận thông báo), 'b' = khảo sát sau khi chơi.
 */
export type SurveySet = 'end' | 'exit' | 'page1';
export type SurveyPart = 'a' | 'b';
export type SurveyStage = 'a' | 'ab' | 'b';           // phiếu gửi: chỉ Phần A (bỏ qua Phần B), đủ hai phần, hay chỉ Phần B
export type SurveyTrigger = 'end' | 'menu' | 'return'; // phiếu mở từ đâu: màn kết / nút Thoát / hỏi lại khi quay lại
/** Bộ câu hỏi theo placement của phiếu (shared/api.ts SurveyPlacement). */
export const setOfPlacement = (p: 'demo_end' | 'exit' | 'page1'): SurveySet => (p === 'demo_end' ? 'end' : p);
export interface SurveyOption { id: string; label: string }

interface Base {
  id: string;
  label: string;
  /** Bắt buộc khi câu đang hiện VÀ phần của nó được gửi (Phần B không bắt buộc gì nếu phiếu chỉ có Phần A). */
  required: boolean;
  part: SurveyPart;
  sets: readonly SurveySet[];
  /** Chỉ hiện khi câu `q` đã chọn một trong `in`. Ẩn thì giá trị bị xóa (form) và bị bỏ (server). */
  show_if?: { q: string; in: readonly string[] };
}

export type SurveyQuestion = Base & (
  | { type: 'single'; options: readonly SurveyOption[] }
  /** `exclusive`: chọn mã này thì bỏ mọi mục khác (và ngược lại). */
  | { type: 'multi'; options: readonly SurveyOption[]; max_choices: number; exclusive?: string }
  | { type: 'scale'; min: 1; max: number; low_label: string; high_label: string }
  | { type: 'number'; min: number; max: number; unit: string; placeholder: string }
  /** Câu mở: server che SĐT/email (cleanComment) và cắt theo max_length. Mọi người đều thấy (chủ dự án chốt 07/12). */
  | { type: 'text'; max_length: number; placeholder: string }
  /**
   * Câu 1b: Email và Zalo, hai ô riêng, KHÔNG bắt buộc, cả tài khoản và khách đều thấy (từ 09/12). Giá trị KHÔNG BAO GIỜ nằm trong phiếu:
   * form gửi riêng qua POST /api/contact (collection `contacts`); server /api/feedback từ chối phiếu có mã câu này.
   * Ô đồng ý dùng nguyên CONTACT_TEXT.agree (src/config/consent.ts) → không phải đổi CONSENT_VERSION.
   */
  | { type: 'contact'; max_length: number; email_label: string; email_placeholder: string; zalo_label: string; zalo_placeholder: string }
);

const BOTH: readonly SurveySet[] = ['end', 'exit'];
const ALL: readonly SurveySet[] = ['end', 'exit', 'page1'];
const END: readonly SurveySet[] = ['end'];
const EXIT: readonly SurveySet[] = ['exit'];
export const TEXT_MAX = 500;

export const SURVEY: {
  version: string;
  title: Record<SurveySet, string>;
  part_title: Record<SurveyPart, string>;
  /** dòng mở đầu khi hỏi lại người bỏ dở; {page} = "Trang 2" */
  return_intro: string;
  text_note: string;
  questions: readonly SurveyQuestion[];
} = {
  version: 'mvp-2026-12-11',
  title: { end: 'Phản hồi sau khi chơi', exit: 'Trước khi bạn đi', page1: 'Phản hồi sau Trang 1' },
  part_title: { a: 'Nhận thông báo', b: 'Khảo sát sau khi chơi' },
  return_intro: 'Lần trước bạn dừng ở {page}. Cho nhóm hỏi vài câu ngắn nhé.',
  text_note: 'Đừng ghi tên, số điện thoại hay thông tin cá nhân.',
  questions: [
    // ---------- Phần A ----------
    {
      id: 'notify', type: 'single', part: 'a', sets: ALL, required: true,
      label: 'Sau khi trải nghiệm bản web MVP, bạn có muốn nhận thông báo khi Memoria ra mắt bản chính thức không?',
      options: [
        { id: 'yes', label: 'Có, mình muốn nhận thông báo' },
        { id: 'maybe', label: 'Có thể, mình sẽ cân nhắc khi game ra mắt' },
        { id: 'no', label: 'Không, mình chỉ chơi thử cho biết' },
      ],
    },
    {
      id: 'contact', type: 'contact', part: 'a', sets: ALL, required: false,
      show_if: { q: 'notify', in: ['yes', 'maybe'] },
      label: 'Bạn để lại email hoặc Zalo để tụi mình báo tin nhé:',
      max_length: 120, email_label: 'Email', email_placeholder: 'ten@gmail.com', zalo_label: 'Số điện thoại Zalo', zalo_placeholder: '0912345678',
    },
    {
      id: 'notify_reason', type: 'text', part: 'a', sets: ['end', 'page1'], required: false, max_length: TEXT_MAX,
      label: 'Bạn chọn (hoặc không chọn) nhận thông báo vì điều gì?', placeholder: 'Không bắt buộc',
    },
    // ---------- Phần B ----------
    {
      id: 'stop_reason', type: 'text', part: 'b', sets: EXIT, required: false, max_length: TEXT_MAX,
      label: 'Điều gì khiến bạn dừng lại giữa chừng?', placeholder: 'Không bắt buộc',
    },
    {
      id: 'feelings', type: 'text', part: 'b', sets: END, required: false, max_length: TEXT_MAX,
      label: 'Khi chơi game này, bạn có cảm xúc hoặc suy nghĩ gì? Điều gì để lại ấn tượng nhất với bạn (nếu có)?', placeholder: 'Không bắt buộc',
    },
    {
      // mã mới vì đổi thang 5 → 10: không trộn với điểm `nostalgia` đã thu từ 07/12
      id: 'nostalgia10', type: 'scale', part: 'b', sets: BOTH, required: false, min: 1, max: 10,
      label: 'Bản chơi thử gợi lại kỷ niệm tuổi học trò của bạn ở mức nào?',
      low_label: 'Không gợi lại', high_label: 'Gợi lại rất rõ',
    },
    {
      id: 'recommend', type: 'scale', part: 'b', sets: END, required: false, min: 1, max: 10,
      label: 'Bạn sẵn lòng giới thiệu Memoria cho một người bạn ở mức nào?',
      low_label: 'Không giới thiệu', high_label: 'Chắc chắn giới thiệu',
    },
    {
      id: 'touching', type: 'multi', part: 'b', sets: END, required: false, max_choices: 2, exclusive: 'none',
      label: 'Chi tiết nào trong Memoria chạm tới cảm xúc của bạn rõ nhất? (tối đa 2)',
      options: [
        { id: 'story', label: 'Cốt truyện và các đoạn hội thoại gợi nhớ kỷ niệm cũ' },
        { id: 'visual', label: 'Hình ảnh, phong cách visual novel và không khí hoài niệm' },
        { id: 'hub', label: 'Phòng Hub 2026' },
        { id: 'minigame', label: 'Các minigame xen kẽ trong màn chơi' },
        { id: 'album', label: 'Tính năng lưu giữ kỷ niệm qua Album Thanh Xuân' },
        { id: 'none', label: 'Chưa có điểm nào nổi bật với mình' },
      ],
    },
    {
      id: 'length', type: 'single', part: 'b', sets: END, required: false,
      label: 'Bạn thấy độ dài bản chơi thử thế nào?',
      options: [
        { id: 'too_short', label: 'Quá ngắn' },
        { id: 'ok', label: 'Vừa' },
        { id: 'too_long', label: 'Quá dài' },
      ],
    },
    {
      id: 'pay_intent', type: 'single', part: 'b', sets: END, required: false,
      label: 'Nếu Memoria mở bán các gói vật phẩm hoặc nội dung mở rộng, mức độ sẵn sàng chi trả của bạn như thế nào?',
      options: [
        { id: 'sure', label: 'Chắc chắn sẽ mua nếu thấy hợp lý và ưng ý' },
        { id: 'maybe', label: 'Có thể cân nhắc mua (gói nhỏ hoặc khi có ưu đãi)' },
        { id: 'free_only', label: 'Chỉ chơi bản miễn phí, không có nhu cầu chi tiền' },
      ],
    },
    {
      id: 'pack', type: 'single', part: 'b', sets: END, required: false,
      show_if: { q: 'pay_intent', in: ['sure', 'maybe'] },
      label: 'Gói nào dưới đây hấp dẫn với bạn nhất?',
      // mã P1–P5 khớp shared/packs.ts (test kiểm giá trong nhãn khớp PRICE_PACKS)
      options: [
        { id: 'P1', label: 'Túi tem nhỏ, 29.000đ (gói khởi đầu)' },
        { id: 'P2', label: 'Hộp Tem Thanh Xuân, 49.000đ (gói sưu tầm, trang trí gắn với album)' },
        { id: 'P3', label: 'Vé mở chương, 89.000đ (mở khóa thêm chương cốt truyện)' },
        { id: 'P4', label: 'Rương kỉ niệm, 149.000đ (bộ vật phẩm, kỷ niệm)' },
        { id: 'P5', label: 'Kho báu tuổi học trò, 239.000đ (gói trọn bộ)' },
        { id: 'none', label: 'Không chọn gói nào' },
      ],
    },
    {
      id: 'price_view', type: 'single', part: 'b', sets: END, required: false,
      label: 'Bạn thấy mức giá dự kiến của các gói vật phẩm thế nào?',
      options: [
        { id: 'too_high', label: 'Quá đắt' },
        { id: 'fair', label: 'Hợp lý' },
        { id: 'cheap', label: 'Rẻ' },
      ],
    },
    {
      id: 'price_ok', type: 'number', part: 'b', sets: END, required: false, min: 0, max: 10_000_000, unit: 'đ',
      label: 'Mức giá bạn thấy hợp lý', placeholder: 'Ví dụ 39000',
    },
    {
      id: 'improve', type: 'text', part: 'b', sets: BOTH, required: false, max_length: TEXT_MAX,
      label: 'Bạn có gặp vướng mắc hoặc góp ý gì để game tốt hơn không?', placeholder: 'Không bắt buộc',
    },
  ],
};

/** Bản câu hỏi liền trước: tab game mở trước lúc cập nhật vẫn gửi được phiếu (server nhận cả hai). */
export const OPTIONAL_NPS_VERSION = 'mvp-2026-12-09';
export const PREVIOUS_VERSION = 'mvp-2026-12-07';

/** Câu của bộ `set` theo đúng bản người chơi đang thấy. Bản trước: điểm kỷ niệm 1–5 (`nostalgia`), chưa có câu giới thiệu. */
export function surveyQuestionsOf(version: string, set: SurveySet): SurveyQuestion[] {
  const now = surveyQuestions(set);
  if (version !== PREVIOUS_VERSION && version !== OPTIONAL_NPS_VERSION) return now;
  // Hai bản trước: câu "vì sao" còn ở Phần B, câu giới thiệu không bắt buộc.
  const old = now.map((q): SurveyQuestion => (
    q.id === 'notify_reason' ? { ...q, part: 'b' }
      : q.id === 'nostalgia10' ? { ...q, required: true }
        : q.id === 'recommend' ? { ...q, required: false } : q
  ));
  if (version === OPTIONAL_NPS_VERSION) return old;
  return old.filter((q) => q.id !== 'recommend')
    .map((q) => (q.type === 'scale' && q.id === 'nostalgia10' ? { ...q, id: 'nostalgia', max: 5 } : q));
}

/** Các câu của một bộ phiếu và một phần, theo đúng thứ tự trong SURVEY. */
export function surveyQuestions(set: SurveySet, part?: SurveyPart): SurveyQuestion[] {
  return SURVEY.questions.filter((q) => q.sets.includes(set) && (part === undefined || q.part === part));
}

/** Câu `q` có đang hiện với các đáp án hiện tại không (theo show_if). */
export function surveyVisible(q: SurveyQuestion, answers: Readonly<Record<string, unknown>>): boolean {
  if (!q.show_if) return true;
  const v = answers[q.show_if.q];
  return typeof v === 'string' && q.show_if.in.includes(v);
}
