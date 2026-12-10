// Split before substituting profile values so punctuation in a name never adds frames.
export function dialogueFrames(text: string): string[] {
  const sentences = text.match(/[^.!?…]+(?:[.!?…]+[”’"]*)?|[.!?…]+/gu)?.map(s => s.trim()).filter(Boolean) ?? [];
  const frames: string[] = [];
  for (let i = 0; i < sentences.length; i++) {
    let frame = sentences[i];
    if (i + 1 < sentences.length && frame.length + sentences[i + 1].length < 110) {
      frame += ' ' + sentences[++i];
    }
    frames.push(frame);
  }
  return frames;
}
