/**
 * GDD Trang 1 v0.4 §11 / §11.1 — lời hồi tưởng khi mở Album lần đầu sau Trang 1, hướng dẫn hai phần Album
 * và trình đọc mẩu giấy mật lệnh. Chữ lấy nguyên văn GDD (chủ dự án duyệt) → HUMAN_CANON.
 * `**…**` = chữ đậm (tên tab/nút đúng như trên giao diện). Không có chữ nhắc phím: dùng được cả máy tính lẫn cảm ứng.
 */
import { CIPHER_ORDER, NOTE_HEADLINE, type CipherPhrase } from '../content/ciphers';

export const ALBUM_TOUR_CONFIG = {
  /** Mốc kích hoạt: PDE phục hồi trang Album của Trang 1 đã chạy (`save.pde_done`). */
  trigger_pde: 'pde_01',
  /** PDE của Trang 1. Bản lưu đã có PDE của Trang sau mà chưa từng bắt đầu hướng dẫn = người chơi cũ đã quen Album → không bật hướng dẫn/hồi tưởng. */
  t1_pdes: ['pde_01', 'pde_02'] as readonly string[],
  /** Trang Album mở thẳng khi hồi tưởng / hướng dẫn (Trang 1 · Mật lệnh số 01). */
  page_id: 'page.d.g06.01',
  /** Cờ theo hồ sơ (`save.flags`). */
  recall_flag: 'album.t1_recall',
  tour_flag: 'album.tour',
} as const;

export const ALBUM_TOUR_TEXT = {
  ownership_label: 'HUMAN_CANON',
  recall: 'À nhớ rồi, do thằng Tí Nổ nó lanh chanh nên mình mới quen được Châu, cũng nhờ nó mà mình kết bạn được với Hạ và Quân.',
  step1: 'Đây là **Kỷ niệm**, album chính lưu ảnh và kỷ vật theo từng Trang. Tấm ảnh ba đứa mình vừa chọn nằm ở đây.',
  step1_hint: 'Bấm **Khoảnh khắc tự do** để xem album phụ.',
  step2: 'Đây là **Khoảnh khắc tự do**, album phụ dành cho những tấm ảnh bạn tự chụp bằng nút **Máy ảnh**.',
  step2_hint: 'Bấm **Kỷ niệm** để về lại Trang 1.',
  next: 'Tiếp',
  skip: 'Bỏ qua hướng dẫn',
  /** Nhãn nhỏ trên lời hồi tưởng (đây là suy nghĩ của Player). */
  recall_label: 'Suy nghĩ',
} as const;

/** Hiện vật đọc được ở HUB (mẩu giấy): mở từ Hộp Kỷ Vật/Kệ (nút "Đọc") và từ ô hiện vật trong Album. Chỉ xem lại, không chạy lại Trang. */
export interface NoteDef {
  title: string;
  headline: string;
  ciphers: CipherPhrase['id'][];
  /** Ô hiện vật trong Album (slot_type 'artifact') có nút "Đọc". */
  album_entry_id: string;
}
export const NOTE_VIEWERS: Record<string, NoteDef> = {
  art_m1_01: { title: 'Mẩu giấy mật lệnh số 01', headline: NOTE_HEADLINE, ciphers: CIPHER_ORDER, album_entry_id: 'alb.d.g06.01.03' },
};

export const NOTE_TEXT = {
  read: 'Đọc',
  close: 'Đóng',
  /** Tên đọc được cho trình đọc màn hình (mực của từng dòng). */
  ink_label: { black: 'Mật lệnh viết mực đen', red: 'Mật lệnh viết mực đỏ' },
} as const;

/** ID hiện vật có trình đọc, theo ô Album. */
export function noteOfAlbumEntry(entryId: string): string | null {
  for (const [id, def] of Object.entries(NOTE_VIEWERS)) if (def.album_entry_id === entryId) return id;
  return null;
}
