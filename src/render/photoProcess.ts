/** Biến ảnh thô vừa chụp thành ảnh cuối: màu + hạt phim + (tùy chọn) khung Polaroid. Chạy trong trình duyệt. */
import { SELFIE_FRAME } from '../config/photo';
import { PHOTO_FILTERS, PHOTO_RATIOS, type PhotoFilterId, type PhotoRatioId } from '../config/photoMode';
import { addGrain, applyFilterOps } from '../systems/photoFraming';
import { framePolaroid } from './polaroid';

export interface BakeOptions { filter: PhotoFilterId; ratio: PhotoRatioId; caption: string; quality: number; seed: number }

async function recolor(photo: Blob, o: BakeOptions): Promise<Blob> {
  const filter = PHOTO_FILTERS.find((f) => f.id === o.filter);
  if (!filter || (!filter.ops.length && !filter.grain)) return photo;
  const img = await createImageBitmap(photo);
  const canvas = document.createElement('canvas');
  canvas.width = img.width; canvas.height = img.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return photo;
  ctx.drawImage(img, 0, 0);
  img.close();
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  applyFilterOps(pixels.data, filter.ops);
  addGrain(pixels.data, filter.grain, o.seed);
  ctx.putImageData(pixels, 0, 0);
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('không tạo được ảnh'))), 'image/jpeg', o.quality));
}

export async function bakePhoto(photo: Blob, o: BakeOptions): Promise<Blob> {
  const colored = await recolor(photo, o);
  if (!PHOTO_RATIOS.find((r) => r.id === o.ratio)?.polaroid) return colored;
  // Màu do bộ lọc người chơi chọn quyết định → khung Polaroid không tự thêm sepia nữa.
  return framePolaroid(colored, o.caption, o.quality, { ...SELFIE_FRAME, enabled: true, filter: 'none' });
}
