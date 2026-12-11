// Split before substituting profile values so punctuation in a name never adds frames.
/** Một khung chứa tối đa chừng này ký tự (khoảng hai dòng chữ). Câu dài hơn vẫn đứng riêng, không bị cắt. */
export const FRAME_MAX_CHARS = 110;

// Các câu ngắn liên tiếp trong CÙNG một lượt nói gom chung một khung (chủ dự án đổi 11/12, thay luật mỗi câu một khung).
export function dialogueFrames(text: string): string[] {
  const frames: string[] = [];
  let cur = '';
  for (const s of text.match(/[^.!?…]+(?:[.!?…]+[”’"]*)?|[.!?…]+/gu) ?? []) {
    if (cur && (cur + s).trim().length > FRAME_MAX_CHARS) { frames.push(cur.trim()); cur = ''; }
    cur += s;
  }
  if (cur.trim()) frames.push(cur.trim());
  return frames;
}
