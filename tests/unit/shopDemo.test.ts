import { describe, expect, it } from 'vitest';
import {
  BLIND_BOX_CONFIG,
  isShopDemoEnabled,
  SHOP_DEMO_CONFIG,
  SHOP_DEMO_ITEMS,
  SHOP_NAV_TABS,
  TOPUP_PACKS,
} from '../../src/config/shopDemo';
import { AREA_DEFS } from '../../shared/metrics';
import { PRICE_PACKS } from '../../shared/packs';
import { COIN_EXCHANGE_PACKS } from '../../src/config/shopDemo';
import { IAP_PACKS, STICKER_CATALOG } from '../../src/ui/game/panels/albumCatalog';

describe('shopDemo config & catalog', () => {
  it('production theo đúng cờ enabled_in_production (chủ dự án bật 29/11), ?shopdemo không đổi được', () => {
    expect(SHOP_DEMO_CONFIG.enabled_in_production).toBe(true);
    expect(isShopDemoEnabled('production')).toBe(SHOP_DEMO_CONFIG.enabled_in_production);
    expect(isShopDemoEnabled('production', '?shopdemo=0')).toBe(SHOP_DEMO_CONFIG.enabled_in_production);
  });

  it('chỉ trưng bày: không có lệnh gọi thanh toán hay mạng nào trong Tiệm', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../../src/ui/game/panels/ShopDemoPanel.tsx', import.meta.url), 'utf8');
    expect(src).not.toMatch(/fetch\(|XMLHttpRequest|checkout|stripe|momo|zalopay|vnpay/i);
  });

  it('bật mặc định ở test và hỗ trợ ?shopdemo=0 / ?shopdemo=1', () => {
    expect(isShopDemoEnabled('test')).toBe(SHOP_DEMO_CONFIG.enabled_in_test);
    expect(isShopDemoEnabled('test', '?shopdemo=0')).toBe(false);
    expect(isShopDemoEnabled('test', '?shopdemo=1')).toBe(true);
  });

  it('đầy đủ mục cửa hàng, gói nạp và không chứa chữ demo hay [PLACEHOLDER]', () => {
    expect(SHOP_NAV_TABS.length).toBeGreaterThanOrEqual(5);
    expect(SHOP_DEMO_ITEMS.length).toBeGreaterThanOrEqual(12);
    expect(TOPUP_PACKS.length).toBeGreaterThanOrEqual(4);
    expect(BLIND_BOX_CONFIG.singleRoll.price).toBe(100);
    for (const item of SHOP_DEMO_ITEMS) {
      expect(item.id.length).toBeGreaterThan(0);
      expect(item.title.length).toBeGreaterThan(0);
      expect(item.actionLabel.length).toBeGreaterThan(0);
    }
    const serialized = JSON.stringify({ SHOP_DEMO_CONFIG, SHOP_DEMO_ITEMS, TOPUP_PACKS, BLIND_BOX_CONFIG });
    expect(serialized).not.toContain('[PLACEHOLDER]');
    expect(serialized.toLowerCase()).not.toContain('demo minh họa');
  });

  it('albumCatalog đồng bộ đơn vị tiền tệ Xu/Ngọc và không chứa nhãn Demo IAP hay VNĐ trực tiếp', () => {
    expect(IAP_PACKS.length).toBe(3);
    expect(STICKER_CATALOG.length).toBeGreaterThanOrEqual(15);
    for (const p of IAP_PACKS) {
      expect(['coin', 'stamp']).toContain(p.currency);
      expect(p.price).toBeGreaterThan(0);
    }
    const raw = JSON.stringify(IAP_PACKS);
    expect(raw).not.toContain('000đ');
    expect(raw.toLowerCase()).not.toContain('demo iap');
  });

  it('gói nạp lấy mã, tên, giá từ shared/packs.ts theo thứ tự P1→P5; P3 là vé mở chương', () => {
    expect(TOPUP_PACKS.map((p) => p.id)).toEqual(PRICE_PACKS.map((p) => p.id));
    expect(TOPUP_PACKS.map((p) => p.id)).toEqual(['P1', 'P2', 'P3', 'P4', 'P5']);
    TOPUP_PACKS.forEach((p, i) => { expect(p.title).toBe(PRICE_PACKS[i].title); expect(p.priceVnd.replace(/\D/g, '')).toBe(String(PRICE_PACKS[i].price_vnd)); });
    expect(TOPUP_PACKS.filter((p) => p.isPass).map((p) => p.id)).toEqual(['P3']);
    expect(TOPUP_PACKS.map((p) => p.stampAmount)).toEqual([60, 180, 150, 380, 980]);
  });

  it('không còn chữ "Ngọc" trong tiền tệ của Tiệm', () => {
    const raw = JSON.stringify({ SHOP_DEMO_CONFIG, SHOP_DEMO_ITEMS, TOPUP_PACKS, BLIND_BOX_CONFIG, SHOP_NAV_TABS });
    expect(raw).not.toContain('Ngọc');
    expect(SHOP_NAV_TABS.find((t) => t.id === 'topup')?.label).toBe('Nạp Tem');
  });

  it('mỗi món, gói và gói đổi Xu có mã đo khớp nhãn trong AREA_DEFS', () => {
    const label = new Map(AREA_DEFS.map((a) => [a.code, a.label]));
    for (const it of SHOP_DEMO_ITEMS) expect(label.get(`item.${it.id}`), it.id).toBe(it.title);
    for (const ex of COIN_EXCHANGE_PACKS) expect(label.has(`exchange.${ex.id}`), ex.id).toBe(true);
    for (const p of TOPUP_PACKS) { expect(label.has(`pack.${p.id}`)).toBe(true); expect(label.has(`pay.${p.id}`)).toBe(true); }
    for (const c of ['shop', 'shop.shortage', 'grocery', 'grocery.roll1', 'grocery.roll10', 'price.topup', 'price.topup.close', 'ad.reward']) expect(label.has(c), c).toBe(true);
  });
});
