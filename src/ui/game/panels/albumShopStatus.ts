import { IAP_PACKS, isUnlocked, type IapPackInfo, type UnlockRule } from './albumCatalog';

export type ShopItemStatus =
  | { kind: 'free' | 'owned' | 'milestone'; text: string }
  | { kind: 'pack'; text: string; pack: IapPackInfo };

/** Nhãn hiện trên từng món: Miễn phí / Đã có / Mở ở mốc nào / Thuộc gói nào (giá đọc từ catalog). */
export function itemStatus(rule: UnlockRule, pagesRestored: number, iapPacks: readonly string[]): ShopItemStatus {
  if (rule.type === 'free') return { kind: 'free', text: 'Miễn phí' };
  if (isUnlocked(rule, pagesRestored, iapPacks)) return { kind: 'owned', text: 'Đã có' };
  if (rule.type === 'milestone') return { kind: 'milestone', text: `Mở ở ${rule.pagesRequired} trang` };
  const pack = IAP_PACKS.find((p) => p.id === rule.packId)!;
  return { kind: 'pack', text: pack.short, pack };
}

export function shortage(item: Pick<IapPackInfo, 'currency' | 'price'>, wallet: { coin: number; stamp: number }): number {
  return Math.max(0, item.price - wallet[item.currency]);
}
