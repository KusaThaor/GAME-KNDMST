/**
 * 5 gói giá của kỳ đo MVP (06/12–15/12/2026). Mã, tên, giá khớp tab "Dữ liệu gói giá" của Google Sheet.
 * KHÔNG đổi mã hay giá trong kỳ đo. File này được cả trình duyệt và Vercel Function dùng → không import gì thêm.
 */
export interface PricePack { id: string; title: string; price_vnd: number }

export const PRICE_PACKS = [
  { id: 'P1', title: 'Túi tem nhỏ', price_vnd: 29000 },
  { id: 'P2', title: 'Hộp Tem Thanh Xuân', price_vnd: 49000 },
  { id: 'P3', title: 'Vé mở chương', price_vnd: 89000 },
  { id: 'P4', title: 'Rương kỉ niệm', price_vnd: 149000 },
  { id: 'P5', title: 'Kho báu tuổi học trò', price_vnd: 239000 },
] as const satisfies readonly PricePack[];

export type PackId = (typeof PRICE_PACKS)[number]['id'];
export const PACK_IDS: readonly string[] = PRICE_PACKS.map((p) => p.id);
export const formatVnd = (n: number): string => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`;
