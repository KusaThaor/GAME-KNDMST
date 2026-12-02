/** Chia trang quyển sổ "Khoảnh khắc tự do" (hàm thuần): trang bìa, các trang ảnh theo ô cố định, trang cuối cho chẵn. */
import { FREE_ALBUM_CONFIG as CFG } from '../config/photoMode';

export type FreeLeaf = { kind: 'cover' } | { kind: 'page'; page: number } | { kind: 'end' };

/** `maxSlot` = ô lớn nhất đang có ảnh (-1 = chưa có). Ô còn trống trong dung lượng vẫn có trang để chờ ảnh. */
export function freeLeaves(capacity: number, maxSlot: number): FreeLeaf[] {
  const pages = Math.max(1, Math.ceil(Math.max(capacity, maxSlot + 1) / CFG.photos_per_page));
  const leaves: FreeLeaf[] = [{ kind: 'cover' }, ...Array.from({ length: pages }, (_, page): FreeLeaf => ({ kind: 'page', page }))];
  if (leaves.length % 2 === 1) leaves.push({ kind: 'end' });
  return leaves;
}

/** Trang (chỉ số lá) nên mở ra đầu tiên: trang chứa ảnh mới nhất, hoặc bìa. */
export function openingLeaf(newestSlot: number | null): number {
  return newestSlot === null ? 0 : Math.floor(newestSlot / CFG.photos_per_page) + 1;
}

export const COVER_PAGE_ID = 'free.cover';
export const freePageId = (page: number): string => `free.p${page}`;
