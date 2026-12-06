/**
 * Câu hỏi khảo sát cuối game. Form (FeedbackForm) và server (api/feedback.ts) cùng đọc file này → đổi câu hỏi chỉ sửa ở đây.
 * Đổi câu hỏi thì đổi `version`. KHÔNG tự viết câu mới: chủ dự án sẽ gửi (05/12 đang tạm giữ 5 câu cũ).
 * Server cũng đọc file này → không import gì.
 */
export type SurveyQuestion = { id: string; label: string; required: boolean } & (
  | { type: 'scale'; min: number; max: number; placeholder: string }
  | { type: 'page'; placeholder: string }                                                // chọn Trang trong bản phát hành
  | { type: 'yes_no'; yes: string; no: string; placeholder: string }
  | { type: 'single'; options: readonly { id: string; label: string }[]; placeholder: string }
  | { type: 'multi'; options: readonly { id: string; label: string }[]; max_choices?: number }
  /** research_only: chỉ hiện (và server chỉ nhận) với người đồng ý nghiên cứu */
  | { type: 'text'; max_length: number; placeholder: string; note: string; research_only: boolean }
);

export const SURVEY: { version: string; title: string; questions: readonly SurveyQuestion[] } = {
  version: 'tam-5-cau-cu',
  title: 'Phản hồi sau khi chơi',
  questions: [
    { id: 'nostalgia', type: 'scale', min: 1, max: 5, required: true, label: 'Bạn thấy hoài niệm thế nào?', placeholder: 'Chọn mức 1–5' },
    { id: 'play_again', type: 'scale', min: 1, max: 5, required: true, label: 'Bạn muốn chơi tiếp phần sau đến mức nào?', placeholder: 'Chọn mức 1–5' },
    { id: 'favorite_page', type: 'page', required: true, label: 'Bạn thích Trang nào nhất?', placeholder: 'Chọn Trang' },
    { id: 'recommend', type: 'yes_no', yes: 'Có', no: 'Không', required: true, label: 'Bạn sẽ giới thiệu game cho bạn bè chứ?', placeholder: 'Chọn câu trả lời' },
    {
      id: 'comment', type: 'text', required: false, max_length: 300, research_only: true,
      label: 'Ý kiến khác (không bắt buộc, tối đa 300 ký tự)', placeholder: 'Vui lòng bỏ tên và thông tin liên hệ.',
      note: 'Đừng ghi tên, số điện thoại hay thông tin cá nhân.',
    },
  ],
};
