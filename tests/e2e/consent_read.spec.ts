/** Đọc hết mới hiện ô tick: màn Nghị định (IntroConsentDialog) và hộp tạo tài khoản. /api giả lập bằng page.route. */
import { expect, test, type Page } from '@playwright/test';
import { CONSENT_VERSION } from '../../src/config/consent';
import { readToEnd } from './helpers/readAll';

type Json = Record<string, unknown>;
async function mockApi(page: Page) {
  const log: { url: string; body: Json }[] = [];
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    log.push({ url: new URL(req.url()).pathname, body: (req.postDataJSON?.() ?? {}) as Json });
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' });
  });
  return log;
}
const read = (p: Page) => p.locator('input[name=read]');
const next = (p: Page) => p.getByTestId('consent-next');
const scrollTo = (p: Page, top: number | 'end') => p.locator('dialog[open] .modal-scroll').evaluate((e, t) => { e.scrollTop = t === 'end' ? e.scrollHeight : t; }, top);

for (const vp of [{ width: 390, height: 844 }, { width: 1440, height: 3000 }]) {
  test.describe(`${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });
    const tall = vp.height > 2000;

    test('a-e) ô chỉ có sau khi cuộn hết, cờ không tụt, tick đủ mới bật, mở lại thì làm mới', async ({ page }) => {
      await mockApi(page);
      await page.goto('/');
      await page.getByTestId('cta').click();
      await expect(page.getByTestId('intro-consent')).toBeVisible();
      const scroller = page.locator('dialog[open] .modal-scroll');
      expect(await scroller.evaluate((e) => getComputedStyle(e).overflowY)).toBe('auto');
      expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('hidden');
      if (!tall) {
        await expect(read(page)).toHaveCount(0);
        await expect(page.getByTestId('read-hint')).toBeVisible();
        await expect(page.getByTestId('read-hint')).toHaveText('Cuộn đến cuối để xác nhận');
        await expect(next(page)).toBeDisabled();
        await scrollTo(page, 'end');
      }
      await expect(read(page)).toHaveCount(1);
      await expect(page.getByTestId('read-hint')).toHaveCount(0);
      await expect(next(page)).toBeDisabled();
      // (c) cuộn ngược lên đầu rồi xuống: ô vẫn còn
      await scrollTo(page, 0);
      await expect(read(page)).toHaveCount(1);
      await scrollTo(page, 'end');
      await expect(read(page)).toHaveCount(1);
      // (d)
      await read(page).check();
      await expect(next(page)).toBeDisabled();
      await page.locator('input[name=agree]').check();
      await expect(next(page)).toBeEnabled();
      await read(page).uncheck();
      await expect(next(page)).toBeDisabled();
      // (e) đóng rồi mở lại
      await page.getByRole('button', { name: 'Đóng' }).click();
      await expect(page.getByTestId('intro-consent')).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => document.documentElement.style.overflow)).toBe('');
      await expect(page.getByTestId('cta')).toBeFocused();
      await page.getByTestId('cta').click();
      await expect(page.getByTestId('intro-consent')).toBeVisible();
      if (!tall) { await expect(read(page)).toHaveCount(0); await expect(page.getByTestId('read-hint')).toBeVisible(); await scrollTo(page, 'end'); }
      await expect(read(page)).not.toBeChecked();
      await expect(page.locator('input[name=agree]')).not.toBeChecked();
      await expect(next(page)).toBeDisabled();
    });

    test('g) đóng giữa chừng không gửi consent, không ghi vku.consent', async ({ page }) => {
      const log = await mockApi(page);
      await page.goto('/');
      await page.getByTestId('cta').click();
      await readToEnd(page);
      await read(page).check(); await page.locator('input[name=agree]').check();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('intro-consent')).toHaveCount(0);
      await page.waitForTimeout(300);
      expect(log.filter((l) => l.url === '/api/go').map((l) => l.body.c)).not.toContain('consent');
      expect(await page.evaluate(() => localStorage.getItem('vku.consent'))).toBeNull();
    });

    test('h) tạo tài khoản: age16/account chỉ hiện sau khi cuộn hết thông báo', async ({ page }) => {
      await mockApi(page);
      await page.goto('/');
      await page.getByTestId('login').click();
      await page.getByTestId('to-signup').click();
      await expect(page.getByTestId('signup')).toBeVisible();
      if (!tall) {
        await expect(page.locator('input[name=age16]')).toHaveCount(0);
        await expect(page.locator('input[name=account]')).toHaveCount(0);
        await expect(page.getByTestId('read-hint')).toBeVisible();
        await scrollTo(page, 'end');
      }
      await expect(page.locator('input[name=age16]')).toHaveCount(1);
      await expect(page.locator('input[name=account]')).toHaveCount(1);
      await expect(page.locator('input[name=research]')).not.toBeChecked();
      await expect(page.locator('input[name=age16]')).not.toBeChecked();
    });
  });
}

test('f) bàn phím: Tab tới vùng cuộn, End tới cuối, Tab tới ô, Space tick, Enter ở Tiếp tục', async ({ page }) => {
  const log = await mockApi(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByTestId('cta').click();
  await expect(page.getByTestId('intro-consent')).toBeVisible();
  const scroller = page.locator('dialog[open] .modal-scroll');
  await expect(scroller).toHaveAttribute('tabindex', '0');
  await expect(scroller).toHaveAttribute('aria-label', /.+/);
  for (let i = 0; i < 6 && !(await scroller.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(scroller).toBeFocused();
  await expect(read(page)).toHaveCount(0);
  await page.keyboard.press('End');
  await expect(read(page)).toHaveCount(1);
  await page.keyboard.press('Tab'); // liên kết "Xem bản đầy đủ" hoặc ô đầu; Tab tới khi vào ô read
  for (let i = 0; i < 4 && !(await read(page).evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(read(page)).toBeFocused();
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab'); await page.keyboard.press('Space');
  await expect(next(page)).toBeEnabled();
  await page.keyboard.press('Tab');                                       // ô tùy chọn "theo dõi" (không tick)
  await expect(page.getByTestId('guest-research')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(next(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await page.waitForURL(/play=1/);
  expect(log.filter((l) => l.url === '/api/go').map((l) => l.body.c)).toContain('consent');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('vku.consent')!))).toMatchObject({ v: CONSENT_VERSION });
});

test('liên kết Xem bản đầy đủ mở tab mới', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await page.getByTestId('cta').click();
  const a = page.getByTestId('policy-link');
  await expect(a).toHaveAttribute('href', '/chinh-sach-du-lieu');
  await expect(a).toHaveAttribute('target', '_blank');
  await expect(a).toHaveAttribute('rel', 'noopener');
});
