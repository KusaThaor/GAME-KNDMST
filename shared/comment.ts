/**
 * Bộ lọc chữ tự do (ý kiến khác trong khảo sát). Chạy ở cả trình duyệt (trước khi gửi) và server (trước khi ghi).
 * Không import gì.
 */
export const COMMENT_LIMIT = 300;

export function cleanComment(value: string, limit: number = COMMENT_LIMIT): string {
  const hidden = '[đã ẩn]';
  return value.normalize('NFKC')
    .replace(/[^\s@<>(),;:]+@[^\s@<>(),;:]+/gu, hidden)
    .replace(/[\da-f:]*:[\da-f:]*:[\da-f:.]*/gi, token => {
      try { new URL(`http://[${token}]/`); return hidden; } catch { return token; }
    })
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, hidden)
    .replace(/\+?\(?\d(?:[\s().–-]*\d){6,}/g, hidden)
    .trim().slice(0, limit);
}
