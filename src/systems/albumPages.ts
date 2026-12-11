/**
 * Chia trang phần "Kỷ niệm" của Album (hàm thuần). Khung sổ cố định theo cỡ màn, nên trang dài không cuộn mà chia tiếp
 * sang trang sau: mỗi trang giấy chứa tối đa MỘT ảnh và MỘT đoạn ghi chú; kỷ vật/sticker dán chồng lên trang đầu.
 */

/** Bỏ tiền tố "Trang N:" khi hiện trong Album (dữ liệu giữ nguyên). Số là một phần của tên ("Mật lệnh số 01") thì giữ. */
export const stripPageNo = (title: string): string => title.replace(/^\s*Trang\s+\d+\s*[:.·–—-]\s*/u, '') || title;

/** Cắt chữ theo từ thành các đoạn không dài quá `max` ký tự; từ dài hơn `max` thì cắt cứng. Không mất, không thêm chữ. */
export function splitText(text: string, max: number): string[] {
  const out: string[] = [];
  let line = '';
  for (let word of text.split(/\s+/).filter(Boolean)) {
    while (word.length > max) {
      if (line) { out.push(line); line = ''; }
      out.push(word.slice(0, max));
      word = word.slice(max);
    }
    if (!word) continue;
    if (line && line.length + 1 + word.length > max) { out.push(line); line = word; }
    else line = line ? `${line} ${word}` : word;
  }
  if (line) out.push(line);
  return out;
}

export interface MemoryPart<P, N> {
  /** Thứ tự trang giấy trong cùng một Trang ký ức, từ 0. */
  part: number;
  photo: P | null;
  note: { source: N; text: string } | null;
}

export function memoryParts<P, N>(photos: P[], notes: N[], textOf: (n: N) => string, noteMax: number): MemoryPart<P, N>[] {
  const chunks = notes.flatMap((source) => splitText(textOf(source), noteMax).map((text) => ({ source, text })));
  const n = Math.max(1, photos.length, chunks.length);
  return Array.from({ length: n }, (_, part) => ({ part, photo: photos[part] ?? null, note: chunks[part] ?? null }));
}

/** Mã trang để dán sticker: trang đầu giữ `page_id` cũ (sticker đã lưu không đổi chỗ), trang tiếp thêm đuôi `.p2`, `.p3`. */
export const partDropId = (pageId: string, part: number): string => (part === 0 ? pageId : `${pageId}.p${part + 1}`);
