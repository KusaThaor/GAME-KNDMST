/** Phần tính toán thuần cho việc xuất ảnh đã trang trí (vẽ canvas ở render/photoDecorate.ts). */
import { FREE_WASHI_PAINT, type FreeFrameId } from '../config/photoMode';

export interface Rect { x: number; y: number; w: number; h: number }

/** Ngắt quote theo từ cho vừa bề ngang; giữ chỗ xuống dòng của người chơi; quá `maxLines` thì cắt bằng dấu "…". */
export function wrapText(text: string, maxWidth: number, measure: (s: string) => number, maxLines: number): string[] {
  if (!text.trim()) return [];
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/ +/).filter(Boolean)) {
      const joined = line ? `${line} ${word}` : word;
      if (measure(joined) <= maxWidth) { line = joined; continue; }
      if (line) lines.push(line);
      line = '';
      for (const ch of Array.from(word)) {                    // từ dài hơn cả dòng: cắt theo ký tự (không cắt đôi emoji)
        if (line && measure(line + ch) > maxWidth) { lines.push(line); line = ch; } else line += ch;
      }
    }
    lines.push(line);
  }
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  const last = Array.from(kept[maxLines - 1]);
  while (last.length && measure(`${last.join('').trimEnd()}…`) > maxWidth) last.pop();
  kept[maxLines - 1] = `${last.join('').trimEnd()}…`;
  return kept;
}

/** Cỡ chuẩn của tấm ảnh xuất riêng (đơn vị vẽ; phóng to khi xuất). */
export const CARD = { imageWidth: 360, line: 24, date: 18 };
const PADDING: Record<FreeFrameId, { side: number; top: number; bottom: number }> = {
  polaroid: { side: 12, top: 12, bottom: 10 },
  classic: { side: 16, top: 16, bottom: 14 },
  rounded: { side: 9, top: 9, bottom: 9 },
  stamp: { side: 19, top: 19, bottom: 16 },
};

export interface CardLayout { width: number; height: number; image: Rect; caption: Rect | null; /** Đáy dòng ngày chụp. */ dateY: number }

export function cardLayout(frame: FreeFrameId, aspect: number, captionLines: number): CardLayout {
  const pad = PADDING[frame] ?? PADDING.polaroid;
  const image = { x: pad.side, y: pad.top, w: CARD.imageWidth, h: CARD.imageWidth / aspect };
  const below = image.y + image.h;
  const caption = captionLines > 0 ? { x: pad.side, y: below + 6, w: image.w, h: captionLines * CARD.line + 4 } : null;
  const dateY = (caption ? caption.y + caption.h : below + 4) + CARD.date;
  return { width: image.w + pad.side * 2, height: dateY + pad.bottom, image, caption, dateY };
}

/** Băng dính sẽ vẽ: 'auto' theo quyển sổ; null = không dán. */
export function resolveWashi(photoWashi: string, albumWashi: string): string | null {
  if (photoWashi === 'none') return null;
  const known = (id: string) => Object.hasOwn(FREE_WASHI_PAINT, id);
  const id = photoWashi === 'auto' ? albumWashi : photoWashi;
  return known(id) ? id : known(albumWashi) ? albumWashi : 'amber';
}

export const exportScale = (width: number, height: number, longSide: number): number => longSide / Math.max(1, width, height);
