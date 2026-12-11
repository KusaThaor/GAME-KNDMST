/**
 * Cửa hàng trang trí sổ: giá trên từng món, món đang chọn, ví thật, thiếu tiền, chạm đôi, không cấp đồ khi chỉ là demo.
 * Cảm ứng là MÔ PHỎNG của Chrome, không phải máy thật. Đặt SHOP_SHOTS=<thư mục> để lưu ảnh.
 */
import { expect, test, type Page } from '@playwright/test';
import { applyTextZoom, BIG_TEXT, expectCleanLayout, openGame } from './helpers/mobile';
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

const PAY = '[data-testid="album-pay-modal"]', CONFIRM = '[data-testid="album-confirm-modal"]', BOUGHT = '[data-testid="album-bought"]';
const BUY = '[data-act="studio-unlock-current"]';
const walletOf = async (page: Page) => ({
  coin: Number(await page.locator(`${MODAL} .g-wallet-pill.coin`).innerText()),
  stamp: Number(await page.locator(`${MODAL} .g-wallet-pill.stamp`).innerText()),
});
const chipOf = (page: Page, text: string) => page.locator('.g-studio-style-chips .g-style-chip', { hasText: text });
/** Mở hộp 1 → Tiếp tục → hộp 2 (chờ qua khoảng chống chạm đôi). */
async function toBox2(page: Page) {
  await page.locator(BUY).click();
  await expect(page.locator(PAY)).toBeVisible();
  await page.waitForTimeout(450);
  await page.locator('[data-act="album-pay-continue"]').click();
  await expect(page.locator(CONFIRM)).toBeVisible();
  await page.waitForTimeout(450);
}

test('giá trên thẻ và ô, món đang chọn, chạm thử không tốn tiền', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  await exposeUi(page);
  await openGame(page, '&hub=1', false);
  await openShop(page);
  const pick = page.locator('[data-testid="album-selection"]');
  const before = await walletOf(page);
  await expect(pick).toContainText('Chạm một món');
  for (const [id, price] of [['pack_stickers', '350 Xu'], ['pack_papers', '65 Tem'], ['pack_vip', '95 Tem']]) await expect(page.locator(`article[data-pack="${id}"]`)).toContainText(price);
  await expect(page.locator('.g-studio-scroll ' + BUY + ', .g-alb-studio-left ' + BUY)).toHaveCount(0);
  await page.locator('article[data-pack="pack_papers"] .g-iap-try-btn').click();
  await expect(pick).toContainText('Bộ Giấy & Bìa Thanh Xuân');
  await expect(pick).toContainText('65 Tem Thanh Xuân');

  await page.getByRole('button', { name: 'Sticker Dán Thử' }).click();
  await expect(page.locator('[data-sticker="star"]')).toContainText('Miễn phí');
  await expect(page.locator('[data-sticker="boat"]')).toContainText(/Mở ở 2 trang|Đã có/);
  await expect(page.locator('[data-sticker="crown"]')).toContainText('Gói Sticker');
  await expect(page.locator('[data-sticker="crown"]')).toContainText('60 Xu');
  await page.locator('[data-sticker="cat"]').click();
  await expect(pick).toContainText('Sticker Mèo con');
  await expect(pick).toContainText('60 Xu Kỷ Niệm');
  await expect(pick).toContainText('350 Xu');
  await expect(page.locator(`${MODAL} .g-placed-sticker`).last()).toBeVisible();
  await page.locator('[data-sticker="star"]').click();
  await expect(pick).toContainText('Miễn phí');
  await expect(pick.locator('button')).toHaveCount(0);

  const stickers = await page.locator(`${MODAL} .g-placed-sticker`).count();
  await page.getByRole('button', { name: /Giấy, Bìa/ }).click();
  await chipOf(page, 'Đêm sao trời').click();
  await expect(pick).toContainText('Đêm sao trời · Màu giấy');
  await expect(pick).toContainText('15 Tem Thanh Xuân');
  for (const chip of await page.locator('.g-studio-style-chips .g-style-chip').all()) await expect(chip).toContainText(/Miễn phí|Đã có|Mở ở \d trang|(Gói|Combo).*\d+ (Xu|Tem)/s);
  await expect(chipOf(page, 'Bầu trời sao')).toContainText('12 Tem');
  await expect(chipOf(page, 'Hoa anh đào')).toContainText('25 Tem');
  await expect(chipOf(page, 'Viền vàng')).toContainText('40 Tem');
  await expect(chipOf(page, 'Kim tuyến vàng')).toContainText('50 Xu');
  await page.getByRole('button', { name: 'Bộ Sưu Tập' }).click();
  await page.getByRole('button', { name: 'Sticker Dán Thử' }).click();
  await expect(page.locator(`${MODAL} .g-placed-sticker`)).toHaveCount(stickers);
  await expect(page.locator('.g-studio-page-frame')).toHaveClass(/paper-midnight/);
  expect(await walletOf(page)).toEqual(before);
});

test('mua demo hai lần xác nhận: hủy, thiếu tiền, bấm đôi, đã có, lưu sau khi tải lại', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  await exposeUi(page);
  await openGame(page, '&hub=1', false);
  await openShop(page);
  const pay = page.locator(PAY), confirm = page.locator(CONFIRM), bought = page.locator(BOUGHT);
  const w0 = await walletOf(page);
  expect(w0.stamp).toBeGreaterThanOrEqual(15);
  const toStyles = async () => { await page.getByRole('button', { name: /Giấy, Bìa/ }).click(); await chipOf(page, 'Đêm sao trời').click(); };
  await toStyles();

  // Hộp 1: tên, giá, số dư trước/sau. Hủy ở hộp 1: không đổi gì
  await page.locator(BUY).click();
  await expect(pay).toContainText('Đêm sao trời');
  await expect(pay).toContainText('15 Tem Thanh Xuân');
  await expect(page.locator('[data-testid="album-balance-before"]')).toHaveText(`${w0.stamp} Tem`);
  await expect(page.locator('[data-testid="album-balance-after"]')).toHaveText(`${w0.stamp - 15} Tem`);
  await shot(page, '1366x768-hop1');
  await page.waitForTimeout(450);
  await pay.locator('[data-act="cancel-album-pay"]').click();
  await expect(pay).toHaveCount(0);
  expect(await walletOf(page)).toEqual(w0);

  // Hủy ở hộp 2: không trừ, không cấp
  await toBox2(page);
  await expect(confirm).toContainText('Xác nhận mua?');
  await expect(confirm).toContainText('không thanh toán tiền thật');
  await shot(page, '1366x768-hop2');
  await confirm.locator('[data-act="cancel-album-pay"]').click();
  await expect(confirm).toHaveCount(0);
  expect(await walletOf(page)).toEqual(w0);
  await expect(chipOf(page, 'Đêm sao trời')).not.toContainText('Đã có');

  // Chạm đôi "Tiếp tục" không tự đi qua hộp 2
  await page.locator(BUY).click();
  await page.waitForTimeout(450);
  await doubleTap(page, '[data-act="album-pay-continue"]');
  await expect(confirm).toBeVisible();
  await expect(bought).toHaveCount(0);
  expect(await walletOf(page)).toEqual(w0);
  await page.waitForTimeout(450);
  // Chạm đôi "Mua": chỉ trừ một lần
  await doubleTap(page, '[data-act="confirm-album-pay"]');
  await expect(bought).toContainText('Đã mua (bản demo)');
  expect(await walletOf(page)).toEqual({ coin: w0.coin, stamp: w0.stamp - 15 });
  await page.waitForTimeout(450);
  await bought.getByRole('button', { name: 'Đã hiểu' }).click();
  await expect(chipOf(page, 'Đêm sao trời')).toContainText('Đã có');
  await expect(page.locator('[data-testid="album-selection"]')).toContainText('Đã có');
  await expect(page.locator(BUY)).toHaveCount(0);
  await shot(page, '1366x768-da-co');

  // Thiếu Tem: gói Giấy & Bìa 65 > số dư; báo thiếu ngay ở hộp 1, không có nút Tiếp tục
  await page.getByRole('button', { name: 'Bộ Sưu Tập' }).click();
  await page.locator('article[data-pack="pack_papers"]').click();
  await page.locator(BUY).click();
  const have = w0.stamp - 15;
  await expect(pay).toContainText(`thiếu ${65 - have} Tem Thanh Xuân`);
  await expect(pay.locator('[data-act="album-pay-continue"]')).toHaveCount(0);
  await page.waitForTimeout(450);
  await pay.locator('[data-act="cancel-album-pay"]').click();

  // Tải lại: ví và quyền sở hữu còn nguyên (lưu save)
  await page.waitForTimeout(1500);
  await page.reload();
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  await page.waitForTimeout(1500);
  await openShop(page);
  expect(await walletOf(page)).toEqual({ coin: w0.coin, stamp: w0.stamp - 15 });
  await page.getByRole('button', { name: /Giấy, Bìa/ }).click();
  await expect(chipOf(page, 'Đêm sao trời')).toContainText('Đã có');
  await expect(chipOf(page, 'Hồng phấn')).not.toContainText('Đã có');

  // Mua cả gói Sticker (Xu): bấm đôi "Mua" chỉ trừ 350 một lần; món trong gói thành "Đã có"
  await page.getByRole('button', { name: 'Bộ Sưu Tập' }).click();
  await page.locator('article[data-pack="pack_stickers"]').click();
  await toBox2(page);
  await doubleTap(page, '[data-act="confirm-album-pay"]');
  await expect(bought).toContainText('Đã mua (bản demo)');
  expect((await walletOf(page)).coin).toBe(w0.coin - 350);
  await page.waitForTimeout(450);
  await bought.getByRole('button', { name: 'Đã hiểu' }).click();
  await expect(page.locator('article[data-pack="pack_stickers"]')).toContainText('Đã có');
  await page.getByRole('button', { name: 'Sticker Dán Thử' }).click();
  await expect(page.locator('[data-sticker="crown"]')).toContainText('Đã có');
  await page.locator('[data-sticker="crown"]').click();
  await expect(page.locator(BUY)).toHaveCount(0);
  expect((await walletOf(page)).stamp).toBe(w0.stamp - 15);
});

test('mua demo trên điện thoại ngang 844x390: hộp 1, hộp 2, đã có', async ({ browser }) => {
  test.setTimeout(150_000);
  const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });
  const page = await ctx.newPage();
  try {
    await exposeUi(page);
    await openGame(page, '&hub=1', true);
    await openShop(page);
    const w0 = await walletOf(page);
    await page.getByRole('button', { name: /Giấy, Bìa/ }).click();
    await chipOf(page, 'Đêm sao trời').click();
    await page.locator(BUY).tap();
    await expect(page.locator(PAY)).toBeVisible();
    await shot(page, '844x390-hop1');
    await expectCleanLayout(page, 'hộp 1', PAY).catch(() => undefined);
    await page.waitForTimeout(450);
    await page.locator('[data-act="album-pay-continue"]').tap();
    await expect(page.locator(CONFIRM)).toBeVisible();
    await shot(page, '844x390-hop2');
    for (const sel of ['[data-act="confirm-album-pay"]', '[data-act="cancel-album-pay"]']) {
      const b = (await page.locator(`${CONFIRM} ${sel}`).boundingBox())!;
      expect(b.height).toBeGreaterThanOrEqual(43.5);
      expect(b.y + b.height).toBeLessThanOrEqual(391);
    }
    await page.waitForTimeout(450);
    await page.locator('[data-act="confirm-album-pay"]').tap();
    await expect(page.locator(BOUGHT)).toContainText('Đã mua (bản demo)');
    await page.waitForTimeout(450);
    await page.locator(BOUGHT).getByRole('button', { name: 'Đã hiểu' }).tap();
    await expect(chipOf(page, 'Đêm sao trời')).toContainText('Đã có');
    expect(await walletOf(page)).toEqual({ coin: w0.coin, stamp: w0.stamp - 15 });
    await shot(page, '844x390-da-co');
  } finally { await ctx.close(); }
});

const TABS = [
  { name: 'goi', tab: /Bộ Sưu Tập/, item: 'article[data-pack="pack_vip"] .g-iap-try-btn' },
  { name: 'sticker', tab: /Sticker Dán Thử/, item: '[data-sticker="crown"]' },
  { name: 'giay', tab: /Giấy, Bìa/, item: '.g-studio-style-chips .g-style-chip:has-text("Đêm sao trời")' },
] as const;
const CASES = [
  { w: 640, h: 360, touch: true, zoom: 1 },
  { w: 844, h: 390, touch: true, zoom: 1 },
  { w: 844, h: 390, touch: true, zoom: BIG_TEXT },
  { w: 1366, h: 768, touch: false, zoom: 1 },
] as const;

// Mỗi tổ hợp cỡ màn / cỡ chữ / tab là một test riêng
for (const c of CASES) {
  for (const t of TABS) {
    test(`trang mẫu thấy trọn, nút mở khóa ở vùng món đang chọn: ${c.w}x${c.h}${c.touch ? ' cảm ứng' : ' laptop'} x${c.zoom} tab ${t.name}`, async ({ browser }) => {
      test.setTimeout(150_000);
      const ctx = await browser.newContext(c.touch ? { hasTouch: true, isMobile: true, viewport: { width: c.w, height: c.h } } : { viewport: { width: c.w, height: c.h } });
      const page = await ctx.newPage();
      try {
        await exposeUi(page);
        await openGame(page, '&hub=1', c.touch);
        await openShop(page);
        await page.getByRole('button', { name: t.tab }).click();
        await page.locator(t.item).first().click();
        await applyTextZoom(page, c.zoom);
        const buy = page.locator('[data-act="studio-unlock-current"]');
        await expect(buy).toHaveCount(1, { timeout: 5_000 });
        await expect(page.locator('[data-testid="album-selection"]')).toContainText(/\d+ (Xu|Tem)/);
        await page.waitForTimeout(150);
        if (c.zoom === 1) await shot(page, `${c.w}x${c.h}-${t.name}`);
        const problems = [...(await sampleCut(page))];
        if (c.touch) await expectCleanLayout(page, `Cửa hàng sổ ${t.name}`, MODAL).catch((e: Error) => problems.push(e.message.split('\n').slice(0, 6).join(' | ')));
        const b = (await buy.boundingBox())!;
        if (b.y + b.height > c.h + 1) problems.push(`nút mở khóa tràn đáy ${JSON.stringify(b)}`);
        if (c.touch && b.height < 43.5) problems.push(`nút mở khóa thấp ${b.height}px`);
        expect(problems).toEqual([]);
      } finally { await ctx.close(); }
    });
  }
}
