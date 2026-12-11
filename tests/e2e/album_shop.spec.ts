/**
 * Cửa hàng trang trí sổ: giá trên từng món, món đang chọn, ví thật, thiếu tiền, chạm đôi, không cấp đồ khi chỉ là demo.
 * Cảm ứng là MÔ PHỎNG của Chrome, không phải máy thật. Đặt SHOP_SHOTS=<thư mục> để lưu ảnh.
 */
import { expect, test, type Page } from '@playwright/test';
import { applyTextZoom, BIG_TEXT, expectCleanLayout, LAPTOP_SIZES, openGame, PHONE_SIZES } from './helpers/mobile';
import { CLEAR, exposeUi, setUi } from './helpers/uiState';

const MODAL = '[data-testid="iap-shop-modal"]';
const shots = process.env.SHOP_SHOTS;
const shot = async (page: Page, name: string) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };

async function openShop(page: Page) {
  await setUi(page, CLEAR);
  await page.evaluate(() => window.__game!.openPanel('album'));
  await page.locator('[data-act="open-iap-shop"]').first().click();
  await expect(page.locator(MODAL)).toBeVisible();
}
const saved = (page: Page) => page.evaluate(() => {
  const all = Object.entries(localStorage).map(([, v]) => v).join('\n');
  return { packs: /"album_iap_packs":\[[^\]]+\]/.test(all), wallet: all.match(/"wallet":\{[^}]*\}/)?.[0] ?? null };
});
/** Mọi phần của trang mẫu (kể cả mép dưới của khung) nằm trọn trong vùng thấy. */
const sampleCut = (page: Page) => page.evaluate(() => {
  const frame = document.querySelector<HTMLElement>('.g-studio-page-frame')!, leaf = document.querySelector<HTMLElement>('.g-studio-sample-leaf')!;
  const modal = document.querySelector('[data-testid="iap-shop-modal"]')!.getBoundingClientRect();
  const f = frame.getBoundingClientRect(), l = leaf.getBoundingClientRect();
  const out: string[] = [];
  if (leaf.scrollHeight > leaf.clientHeight + 1) out.push(`trang mẫu bị cuộn ${leaf.scrollHeight - leaf.clientHeight}px`);
  if (l.bottom > f.bottom + 1) out.push('mép dưới trang bị khung cắt');
  if (f.bottom > modal.bottom + 1) out.push('mép dưới khung ra ngoài bảng');
  for (const el of Array.from(leaf.querySelectorAll('.g-page-head, .g-scrap-photo, .g-scrap-note'))) if (el.getBoundingClientRect().bottom > l.bottom + 1) out.push(`cắt ${el.className}`);
  return out;
});
const doubleTap = async (page: Page, selector: string) => {
  const b = (await page.locator(selector).boundingBox())!;
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.click(x, y); await page.waitForTimeout(60); await page.mouse.click(x, y);
};

test('giá, món đang chọn, ví thật, thiếu tiền, chạm đôi và không tự cấp đồ', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  await exposeUi(page);
  await openGame(page, '&hub=1', false);
  await openShop(page);
  const pick = page.locator('[data-testid="album-selection"]'), pay = page.locator('[data-testid="album-pay-modal"]'), soon = page.locator('[data-testid="album-coming-soon"]');
  const walletUi = () => page.locator(`${MODAL} .g-shop-wallet`).innerText();
  const before = { ui: await walletUi(), save: await saved(page) };
  await expect(pick).toContainText('Chạm một món');

  // Bộ Sưu Tập: giá ngay trên thẻ, nút mua chỉ nằm ở vùng đang chọn
  for (const [id, price] of [['pack_stickers', '350 Xu'], ['pack_papers', '65 Tem'], ['pack_vip', '95 Tem']]) await expect(page.locator(`article[data-pack="${id}"]`)).toContainText(price);
  await expect(page.locator('.g-studio-scroll [data-act="studio-unlock-current"], .g-alb-studio-left [data-act="studio-unlock-current"]')).toHaveCount(0);
  await page.locator('article[data-pack="pack_papers"] .g-iap-try-btn').click();
  await expect(pick).toContainText('Bộ Giấy & Bìa Thanh Xuân');
  await expect(pick).toContainText('65 Tem Thanh Xuân');

  // Sticker
  await page.getByRole('button', { name: 'Sticker Dán Thử' }).click();
  await expect(page.locator('[data-sticker="star"]')).toContainText('Miễn phí');
  await expect(page.locator('[data-sticker="boat"]')).toContainText(/Mở ở 2 trang|Đã có/);
  await expect(page.locator('[data-sticker="crown"]')).toContainText('Gói Sticker');
  await expect(page.locator('[data-sticker="crown"]')).toContainText('350 Xu');
  await page.locator('[data-sticker="cat"]').click();
  await expect(pick).toContainText('Sticker Mèo con');
  await expect(pick).toContainText('350 Xu Kỷ Niệm');
  await expect(page.locator(`${MODAL} .g-placed-sticker`).last()).toBeVisible();
  await page.locator('[data-sticker="star"]').click();
  await expect(pick).toContainText('Miễn phí');
  await expect(pick.locator('button')).toHaveCount(0);

  // Giấy, bìa, washi: giữ vật đang thử khi đổi qua lại giữa các tab
  const stickers = await page.locator(`${MODAL} .g-placed-sticker`).count();
  await page.getByRole('button', { name: /Giấy, Bìa/ }).click();
  await page.locator('.g-studio-style-chips .g-style-chip', { hasText: 'Đêm sao trời' }).click();
  await expect(pick).toContainText('Đêm sao trời · Màu giấy');
  await expect(pick).toContainText('65 Tem Thanh Xuân');
  for (const chip of await page.locator('.g-studio-style-chips .g-style-chip').all()) await expect(chip).toContainText(/Miễn phí|Đã có|Mở ở \d trang|(Gói|Combo).*\d+ (Xu|Tem)/s);
  await page.getByRole('button', { name: 'Bộ Sưu Tập' }).click();
  await page.getByRole('button', { name: 'Sticker Dán Thử' }).click();
  await expect(page.locator(`${MODAL} .g-placed-sticker`)).toHaveCount(stickers);
  await expect(page.locator('.g-studio-page-frame')).toHaveClass(/paper-midnight/);

  // Thiếu Tem: 65 − 50 = 15; chạm đôi nút mở khóa không đóng hộp vừa hiện; chạm nền chỉ đóng hộp, không đóng cửa hàng
  await page.getByRole('button', { name: /Giấy, Bìa/ }).click();
  await page.locator('.g-studio-style-chips .g-style-chip', { hasText: 'Đêm sao trời' }).click();
  await doubleTap(page, '[data-act="studio-unlock-current"]');
  await expect(pay).toContainText('65 Tem Thanh Xuân');
  await expect(pay).toContainText('50 Tem');
  await expect(pay).toContainText('thiếu 15 Tem Thanh Xuân');
  await page.waitForTimeout(500);
  await page.mouse.click(8, 8);
  await expect(pay).toHaveCount(0);
  await expect(page.locator(MODAL)).toBeVisible();

  // Đủ Xu: xác nhận → thông báo demo, không "đã mua"; chạm đôi không làm mất thông báo
  await page.getByRole('button', { name: 'Sticker Dán Thử' }).click();
  await page.locator('[data-sticker="crown"]').click();
  await page.locator('[data-act="studio-unlock-current"]').click();
  await page.waitForTimeout(500);
  await doubleTap(page, '[data-act="confirm-album-pay"]');
  await expect(soon).toContainText('Tính năng đang cập nhật');
  await expect(soon).toContainText('350 Xu Kỷ Niệm');
  await expect(soon).not.toContainText(/đã mua|đã mở khóa/i);
  await expect(pay).toHaveCount(0);
  await page.waitForTimeout(500);
  await soon.getByRole('button', { name: 'Đã hiểu' }).click();

  // Đóng, mở lại: số dư và quyền sở hữu y nguyên
  await page.locator(`${MODAL} .g-iap-close`).click();
  await page.locator('[data-act="open-iap-shop"]').first().click();
  expect(await walletUi()).toBe(before.ui);
  expect(await saved(page)).toEqual(before.save);
  await expect(page.locator('article[data-pack="pack_stickers"]')).not.toContainText('Đã có');

  // Ví của bản đang chạy (không phải số cứng 450/50): ít Xu thì báo thiếu Xu, không mời nạp Tem thay Xu
  await page.evaluate(() => { const c = window.__ui!.get().cosmetics as Record<string, unknown>; window.__ui!.set({ cosmetics: { ...c, wallet: { coin: 300, stamp: 70 } } }); });
  await expect(page.locator(`${MODAL} .g-wallet-pill.coin`)).toHaveText('300');
  await page.getByRole('button', { name: 'Sticker Dán Thử' }).click();
  await page.locator('[data-sticker="crown"]').click();
  await page.locator('[data-act="studio-unlock-current"]').click();
  await expect(pay).toContainText('thiếu 50 Xu Kỷ Niệm');
  await expect(pay.locator('.g-alb-topup-row')).toHaveCount(0);
});

for (const touch of [true, false]) {
  test(`trang mẫu thấy trọn và bố cục không tràn (${touch ? 'điện thoại ngang' : 'laptop'})`, async ({ browser }) => {
    test.setTimeout(1_500_000);
    const ctx = await browser.newContext(touch ? { hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } } : { viewport: { width: 1366, height: 768 } });
    const page = await ctx.newPage();
    await exposeUi(page);
    await openGame(page, '&hub=1', touch);
    await openShop(page);
    const problems: string[] = [];
    for (const size of touch ? PHONE_SIZES : LAPTOP_SIZES) {
      await page.setViewportSize({ ...size });
      for (const zoom of touch ? [1, BIG_TEXT] : [1]) {
        for (const [tab, name, item] of [[/Bộ Sưu Tập/, 'goi', 'article[data-pack="pack_vip"] .g-iap-try-btn'], [/Sticker Dán Thử/, 'sticker', '[data-sticker="crown"]'], [/Giấy, Bìa/, 'giay', '.g-studio-style-chips .g-style-chip.locked >> nth=0']] as const) {
          await page.getByRole('button', { name: tab }).click();
          await page.locator(item).click();
          await applyTextZoom(page, zoom);
          await page.waitForTimeout(150);
          const tag = `${size.width}x${size.height} x${zoom} ${name}`;
          if (zoom === 1) await shot(page, `${size.width}x${size.height}-${name}`);
          problems.push(...(await sampleCut(page)).map((p) => `${tag}: ${p}`));
          if (touch) await expectCleanLayout(page, `Cửa hàng sổ ${tag}`, MODAL).catch((e: Error) => problems.push(`${tag}: ${e.message.split('\n').slice(0, 6).join(' | ')}`));
          const buy = await page.locator('[data-act="studio-unlock-current"]').boundingBox();
          if (buy && (buy.y + buy.height > size.height + 1 || (touch && buy.height < 43.5))) problems.push(`${tag}: nút mở khóa ${JSON.stringify(buy)}`);
        }
        await applyTextZoom(page, 1);
      }
    }
    expect(problems).toEqual([]);
    await ctx.close();
  });
}
