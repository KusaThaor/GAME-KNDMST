// Split before substituting profile values so punctuation in a name never adds frames.
// Mỗi câu / câu hỏi theo kịch bản là MỘT khung riêng (chủ dự án chốt 11/12): không gộp hai câu ngắn vào một khung.
export function dialogueFrames(text: string): string[] {
  return text.match(/[^.!?…]+(?:[.!?…]+[”’"]*)?|[.!?…]+/gu)?.map(s => s.trim()).filter(Boolean) ?? [];
}
