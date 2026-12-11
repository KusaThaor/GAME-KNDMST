/** Đóng khung Polaroid cho một ảnh JPEG (ảnh tự chụp phím C). Chạy trong trình duyệt; lỗi gì thì trả ảnh gốc. */
import { SELFIE_FRAME } from '../config/photo';

export async function framePolaroid(photo: Blob, caption: string, quality = 0.88, cfg = SELFIE_FRAME): Promise<Blob> {
  if (!cfg.enabled) return photo;
  try {
    const img = await createImageBitmap(photo);
    const side = Math.round(img.width * cfg.border);
    const bottom = Math.round(img.width * cfg.bottom);
    const canvas = document.createElement('canvas');
    canvas.width = img.width + side * 2;
    canvas.height = img.height + side + bottom;
    const ctx = canvas.getContext('2d');
    if (!ctx) return photo;
    ctx.fillStyle = cfg.paper;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.filter = cfg.filter;
    ctx.drawImage(img, side, side);
    ctx.filter = 'none';
    // tối nhẹ bốn góc ảnh như phim cũ
    const vg = ctx.createRadialGradient(side + img.width / 2, side + img.height / 2, img.height * 0.45, side + img.width / 2, side + img.height / 2, img.width * 0.72);
    vg.addColorStop(0, 'rgba(40,28,20,0)');
    vg.addColorStop(1, 'rgba(40,28,20,0.22)');
    ctx.fillStyle = vg;
    ctx.fillRect(side, side, img.width, img.height);
    ctx.strokeStyle = 'rgba(74,59,51,0.18)';
    ctx.lineWidth = 2;
    ctx.strokeRect(side, side, img.width, img.height);
    const px = Math.round(bottom * 0.36);
    ctx.fillStyle = cfg.ink;
    const font = `400 ${px}px 'Patrick Hand', Nunito, sans-serif`;
    await document.fonts?.load(font, caption || 'a').catch(() => undefined);
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(caption, canvas.width / 2, img.height + side + bottom / 2);
    img.close();
    return await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b ?? photo), 'image/jpeg', quality));
  } catch {
    return photo;
  }
}

/** Dòng chữ dưới ảnh: thay `{years}` bằng năm học (hoặc năm hiện tại của phòng 2026). */
export function polaroidCaption(template: string, years: string): string {
  return template.replaceAll('{years}', years);
}
