import {
  COVER_THEMES, IAP_PACKS, PAPER_COLORS, PAPER_PATTERNS, STICKER_CATALOG, WASHI_STYLES,
  isUnlocked, type IapPackInfo, type RetailPrice, type UnlockRule,
} from './albumCatalog';

export type ShopItemStatus =
  | { kind: 'free' | 'owned' | 'milestone'; text: string }
  | { kind: 'pack'; text: string; pack: IapPackInfo; retail: RetailPrice | null };

/** Nhãn hiện trên từng món: Miễn phí / Đã có / Mở ở mốc nào / Thuộc gói nào + giá lẻ (giá đọc từ catalog). */
export function itemStatus(rule: UnlockRule, pagesRestored: number, owned: readonly string[]): ShopItemStatus {
  if (rule.type === 'free') return { kind: 'free', text: 'Miễn phí' };
  if (isUnlocked(rule, pagesRestored, owned)) return { kind: 'owned', text: 'Đã có' };
  if (rule.type === 'milestone') return { kind: 'milestone', text: `Mở ở ${rule.pagesRequired} trang` };
  const pack = IAP_PACKS.find((p) => p.id === rule.packId)!;
  return { kind: 'pack', text: pack.short, pack, retail: rule.retail ?? null };
}

export function shortage(item: { currency: 'coin' | 'stamp'; price: number }, wallet: { coin: number; stamp: number }): number {
  return Math.max(0, item.price - wallet[item.currency]);
}

/** Món cần mua: cả gói hoặc một món lẻ (mã món lấy từ catalog). */
export type BuyTarget = { kind: 'pack'; packId: string } | { kind: 'item'; itemId: string };

export interface BuyInfo { name: string; currency: 'coin' | 'stamp'; price: number; ownKey: string; packId: string | null }

/** Tên + giá + loại tiền của món cần mua; null nếu không bán (mã lạ, món miễn phí / theo mốc). */
export function buyInfo(target: BuyTarget): BuyInfo | null {
  if (target.kind === 'pack') {
    const p = IAP_PACKS.find((x) => x.id === target.packId);
    return p ? { name: p.title, currency: p.currency, price: p.price, ownKey: p.id, packId: p.id } : null;
  }
  const rows: { label: string; unlock: UnlockRule }[] = [
    ...STICKER_CATALOG.map((x) => ({ label: `Sticker ${x.label}`, unlock: x.unlock })),
    ...PAPER_COLORS.map((x) => ({ label: `${x.label} · Màu giấy`, unlock: x.unlock })),
    ...PAPER_PATTERNS.map((x) => ({ label: `${x.label} · Kiểu giấy`, unlock: x.unlock })),
    ...COVER_THEMES.map((x) => ({ label: `${x.label} · Bìa sổ`, unlock: x.unlock })),
    ...WASHI_STYLES.map((x) => ({ label: `${x.label} · Băng dính Washi`, unlock: x.unlock })),
  ];
  const row = rows.find((r) => r.unlock.type === 'iap' && r.unlock.itemId === target.itemId);
  if (!row || row.unlock.type !== 'iap' || !row.unlock.retail) return null;
  return { name: row.label, currency: row.unlock.retail.currency, price: row.unlock.retail.price, ownKey: target.itemId, packId: row.unlock.packId };
}

export interface PurchaseState { wallet: { coin: number; stamp: number }; packs: string[]; items: string[] }
export type PurchaseResult =
  | { ok: true; name: string; currency: 'coin' | 'stamp'; price: number; before: number; after: number }
  | { ok: false; reason: 'unknown' | 'owned' | 'short'; shortBy?: number };

/**
 * Giao dịch demo (chỉ chạy sau khi người chơi xác nhận hai lần): trừ ví đúng loại tiền, cấp quyền sở hữu.
 * Gọi lại với cùng món thì trả `owned`, không trừ thêm (chống bấm đôi). Mua gói khi đã có vài món lẻ: vẫn giá gói.
 */
export function purchaseAlbum(state: PurchaseState, target: BuyTarget): PurchaseResult {
  const info = buyInfo(target);
  if (!info) return { ok: false, reason: 'unknown' };
  const owned = [...state.packs, ...state.items];
  const has = owned.includes('pack_vip') || owned.includes(info.ownKey) || (target.kind === 'item' && info.packId !== null && owned.includes(info.packId));
  if (has) return { ok: false, reason: 'owned' };
  const missing = shortage(info, state.wallet);
  if (missing > 0) return { ok: false, reason: 'short', shortBy: missing };
  const before = state.wallet[info.currency];
  state.wallet[info.currency] = before - info.price;
  (target.kind === 'pack' ? state.packs : state.items).push(info.ownKey);
  return { ok: true, name: info.name, currency: info.currency, price: info.price, before, after: before - info.price };
}
