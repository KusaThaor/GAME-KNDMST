/**
 * GDD Trang 1 v0.4 §7.1 / §11 — hai mật lệnh trên mẩu giấy `art_m1_01`.
 * Nguồn duy nhất cho minigame `mg_cipher` (ô theo từ, đồng hồ) và trình đọc mẩu giấy ở HUB.
 * Nội dung lấy nguyên văn GDD (chủ dự án duyệt) → HUMAN_CANON.
 */
export interface CipherPhrase {
  id: 'duc' | 'chau';
  /** Người viết (vai trong Trang 1). */
  author: 'NPC_A' | 'NPC_B';
  /** Chuỗi ký hiệu đúng như trên giấy. */
  code: string;
  /** Đáp án chuẩn (chữ hoa, đủ dấu, khoảng trắng ngăn từ, không dấu câu). */
  answer: string;
  /** Giây cho một lượt giải. */
  time_s: number;
  /** Màu mực khi hiện lại trên mẩu giấy ở HUB. */
  ink: 'black' | 'red';
  /** Gợi ý miễn phí, theo thứ tự lộ: [chỉ số từ, chỉ số chữ trong từ]. Có trường này thì câu có nút gợi ý. */
  hints?: readonly (readonly [number, number])[];
}

export const CIPHERS: Record<CipherPhrase['id'], CipherPhrase> = {
  duc: {
    id: 'duc',
    author: 'NPC_A',
    code: "xj'u r4 ch0j +)4' c4`u gju4 s@^n tru0`ng nh4",
    answer: 'XÍU RA CHƠI ĐÁ CẦU GIỮA SÂN TRƯỜNG NHA',
    time_s: 60,
    ink: 'black',
  },
  chau: {
    id: 'chau',
    author: 'NPC_B',
    code: '(|-|0 +0\' (|-|0j (|-|un9 v0\'j +)u\'0\'.( |<|-|0n9?',
    answer: 'CHO TỚ CHƠI CHUNG VỚI ĐƯỢC KHÔNG',
    time_s: 90,
    ink: 'red',
    // trang 12: C của CHO → H của CHƠI → K của KHÔNG
    hints: [[0, 0], [2, 1], [6, 0]],
  },
};

/** Thứ tự xuất hiện trên mẩu giấy. */
export const CIPHER_ORDER: CipherPhrase['id'][] = ['duc', 'chau'];

/** Dòng chữ bị cắt trên mặt vật thể ở HUB (GDD §4). */
export const NOTE_HEADLINE = 'Mật lệnh số 01 – C…';
