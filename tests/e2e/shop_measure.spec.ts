/**
 * Đo Tiệm Ký Ức (MEASUREMENT_MVP): mỗi thao tác đúng một mã khu vực; luồng gói giá = chọn → "Chọn thanh toán" → "Đã ghi nhận lựa chọn".
 * Cầu nối: vá module measure.ts lúc tải để ghi lại mọi lệnh đo vào window.__meas (không cần Tracker thật).
 */
import { expect, test, type Page } from '@playwright/test';

type Call = [string, { n?: number; s?: number } | string];
declare global { interface Window { __meas?: Call[] } }

async function patchMeasure(page: Page) {
  await page.route('**/src/analytics/measure.ts*', async (route) => {
    const res = await route.fetch();
    let body = await res.text();
    const a = 'sink?.area(code, d);', b = 'step: (id) => sink?.step(id)';
    if (!body.includes(a) || !body.includes(b)) throw new Error('measure.ts đổi dạng, sửa lại phần vá của test');
    body = body.replace(a, '(window.__meas ??= []).push([code, d]); ' + a).replace(b, 'step: (id) => { (window.__meas ??= []).push(["step", id]); sink?.step(id); }');
    await route.fulfill({ response: res, body });
  });
}
const calls = (page: Page) => page.evaluate(() => window.__meas ?? []);
const count0 = async (page: Page, code: string) => (await calls(page)).filter(([c, d]) => c === code && typeof d === 'object' && (d.n ?? 0) > 0).length;
/** Đợi giao diện vẽ xong (effect chạy sau render) rồi mới đọc số. */
const count = async (page: Page, code: string) => { await page.waitForTimeout(150); return count0(page, code); };
const seconds = async (page: Page, code: string) => (await calls(page)).reduce((t, [c, d]) => t + (c === code && typeof d === 'object' ? d.s ?? 0 : 0), 0);
const steps = async (page: Page) => (await calls(page)).filter(([c, id]) => c === 'step' && id !== 'enter').map(([, id]) => id);

async function openShop(page: Page) {
  await patchMeasure(page);
  await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
  const net: string[] = [];
  page.on('request', (r) => { if (['fetch', 'xhr'].includes(r.resourceType()) && /\/api\/(pay|checkout|contact|feedback)/.test(r.url())) net.push(r.url()); });
  await page.goto('/?play=1&hub=1&done=1&shopdemo=1');
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  const yes = page.locator('[data-act="consent-yes"]');
  if (await yes.isVisible({ timeout: 8_000 }).catch(() => false)) await yes.click();
  await expect.poll(() => page.evaluate(() => (window.__game!.state() as { mode: string | null }).mode), { timeout: 90_000 }).toBe('hub');
  await expect.poll(() => page.evaluate(() => window.__game!.ready()), { timeout: 30_000 }).toBe(true);
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__game!.openPanel('shop'));
  await expect(page.locator('[data-testid="panel-shop-demo"]')).toBeVisible();
  return net;
}

test.describe('Đo Tiệm Ký Ức', () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test('mỗi tab, món, túi mù, bảng thiếu tiền, đổi xu, quảng cáo đo đúng một mã; đóng bằng Esc vẫn chốt giờ', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openShop(page);
    expect(await count(page, 'shop')).toBe(1);
    expect(await count(page, 'shop.tab.store')).toBe(1);

    // bấm món bằng nút: 1 lượt; bấm bằng thân thẻ: thêm 1 lượt (không đếm đôi)
    await page.locator('[data-act="shop-item-utl_01"]').click();
    expect(await count(page, 'item.utl_01')).toBe(1);
    await page.locator('[data-act="close-coming-soon"]').click();
    await page.locator('[data-shop-item="utl_01"] h4').click();
    expect(await count(page, 'item.utl_01')).toBe(2);
    await page.locator('[data-act="close-coming-soon"]').click();

    // thiếu Tem → bảng thiếu tiền
    await page.locator('[data-act="shop-item-str_01"]').click();
    await expect(page.locator('[data-testid="shop-insufficient-modal"]')).toBeVisible();
    expect(await count(page, 'item.str_01')).toBe(1);
    expect(await count(page, 'shop.shortage')).toBe(1);
    await expect(page.locator('[data-testid="price-foot"]')).toBeVisible();
    await page.locator('[data-act="close-shortage"]').click();

    for (const t of ['utility', 'stories', 'upcoming']) {
      await page.locator(`[data-act="shop-tab-${t}"]`).click();
      expect(await count(page, `shop.tab.${t}`)).toBe(1);
      await expect(page.locator('[data-testid="price-foot"]')).toBeVisible();
    }

    await page.locator('[data-act="shop-tab-blindbox"]').click();
    expect(await count(page, 'grocery')).toBe(1);
    await page.locator('[data-act="blindbox-roll-1"]').click();
    await page.locator('[data-act="close-coming-soon"]').click();
    await page.locator('[data-act="blindbox-roll-10"]').click();
    await page.locator('[data-act="close-coming-soon"]').click();
    expect(await count(page, 'grocery.roll1')).toBe(1);
    expect(await count(page, 'grocery.roll10')).toBe(1);

    // Nạp Tem
    await page.locator('[data-act="shop-tab-topup"]').click();
    expect(await count(page, 'price.topup')).toBe(1);
    expect(await steps(page)).toEqual(['price_view']);
    await expect(page.locator('[data-testid="price-disclaimer"]')).toBeVisible();
    await expect(page.locator('[data-testid="price-foot"]')).toHaveCount(0);
    const ids = await page.locator('[data-topup-pack]').evaluateAll((els) => els.map((e) => e.getAttribute('data-topup-pack')));
    expect(ids).toEqual(['P1', 'P2', 'P3', 'P4', 'P5']);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: 'shots/shop_topup_1366x768.png' });

    await page.locator('[data-act="blindbox-roll-1"]').count();
    await page.locator('[data-act="exchange-ex_100"]').count();
    // đổi xu: thẻ có 10 Tem → đủ (ví demo 50)
    await page.locator('.g-exchange-card').first().click();
    expect(await count(page, 'exchange.ex_100')).toBe(1);
    await expect(page.locator('.g-shop-soon-badge')).toHaveText('Đã nhận');
    await page.locator('[data-act="close-topup-done"]').click();
    await page.locator('.g-exchange-card.is-ad').click();
    expect(await count(page, 'ad.reward')).toBe(1);
    await expect(page.locator('.g-shop-soon-badge')).toHaveText('Đã nhận');
    await page.locator('[data-act="close-topup-done"]').click();

    // đóng bằng Esc → chốt giờ topup + shop
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-testid="panel-shop-demo"]')).toHaveCount(0);
    expect(await count(page, 'price.topup.close')).toBe(1);
    expect(await seconds(page, 'shop')).toBeGreaterThan(1);
    expect(await seconds(page, 'price.topup')).toBeGreaterThan(1);
    expect(errors).toEqual([]);
  });

  test('luồng gói giá: chọn chưa nhận gì → Chọn thanh toán → cộng Tem + "Đã ghi nhận lựa chọn" + nhớ gói, không có mạng thanh toán', async ({ page }) => {
    test.setTimeout(180_000);
    const net = await openShop(page);
    await page.locator('[data-act="shop-tab-topup"]').click();
    const stamp = () => page.locator('[data-act="wallet-stamp-topup"] b').innerText().then(Number);
    const before = await stamp();
    await expect(page.locator('[data-act^="pay-"]')).toHaveCount(0);

    await page.locator('[data-topup-pack="P2"] .g-topup-pick').click();
    await expect(page.locator('[data-topup-pack="P2"] .g-topup-pick')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-act="pay-P2"]')).toHaveText('Chọn thanh toán gói này');
    expect(await count(page, 'pack.P2')).toBe(1);        // bấm nút trong thẻ cũng chỉ đếm một lần
    expect(await stamp()).toBe(before);
    expect(await count(page, 'pay.P2')).toBe(0);
    await page.locator('[data-topup-pack="P4"] h4').click();
    await expect(page.locator('[data-act="pay-P2"]')).toHaveCount(0);
    await expect(page.locator('[data-act="pay-P4"]')).toBeVisible();
    await page.screenshot({ path: 'shots/shop_pack_picked_1366x768.png' });

    await page.locator('[data-act="pay-P4"]').click();
    expect(await count(page, 'pay.P4')).toBe(1);
    expect(await steps(page)).toEqual(['price_view', 'pay_click']);
    await expect(page.locator('.g-shop-soon-badge')).toHaveText('Đã ghi nhận lựa chọn');
    await expect(page.locator('[data-testid="pay-disclaimer"]')).toContainText('Không thu tiền');
    await expect(page.locator('.g-shop-soon-modal')).not.toContainText('Giao dịch hoàn tất');
    await page.screenshot({ path: 'shots/shop_pay_done_1366x768.png' });
    await page.locator('[data-act="close-topup-done"]').click();
    expect(await stamp()).toBe(before + 380);
    const flags = await page.evaluate(() => (window.__game!.state() as { flags: Record<string, unknown> }).flags);
    expect(flags['measure.pay.P4']).toBe(true);
    expect(Object.keys(flags).filter((k) => k.startsWith('measure.pay.'))).toEqual(['measure.pay.P4']);
    expect(net).toEqual([]);
  });

  test('844×390: tab Nạp Tem và thẻ gói chọn vẫn dùng được, nút ≥ 44px', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 844, height: 390 });
    await openShop(page);
    await page.locator('[data-act="shop-tab-topup"]').click();
    await page.locator('[data-topup-pack="P1"] .g-topup-pick').click();
    const pay = page.locator('[data-act="pay-P1"]');
    await pay.scrollIntoViewIfNeeded();
    expect((await pay.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    await page.screenshot({ path: 'shots/shop_topup_844x390.png' });
    await pay.click();
    await expect(page.locator('[data-testid="pay-disclaimer"]')).toBeInViewport();
    await page.screenshot({ path: 'shots/shop_pay_done_844x390.png' });
  });
});
