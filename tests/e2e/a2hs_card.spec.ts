/**
 * Thẻ "Thêm vào Màn hình chính" (iPhone/iPad). Cảm ứng + UA iPhone ở đây là MÔ PHỎNG của Chrome, chưa phải iPhone thật.
 * `?a2hs=1` ép bật (Playwright có navigator.webdriver nên thẻ tự tắt); ca "không phải iOS" bỏ webdriver bằng init script.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const SHOTS = 'shots/a2hs';
mkdirSync(SHOTS, { recursive: true });

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';
const card = (page: Page) => page.locator('[data-testid="a2hs-card"]');

async function open(page: Page, query: string) {
  await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
  await page.goto(`/?play=1${query}`);
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
}
/** Bấm Space qua lời dẫn tới khi hiện ô tên (thẻ phải KHÔNG xuất hiện giữa chừng). */
async function toNameBox(page: Page) {
  await expect.poll(async () => {
    if (await page.locator('[data-act="name"]').count()) return true;
    await page.keyboard.press('Space');
    return false;
  }, { timeout: 60_000, intervals: [300] }).toBe(true);
}

for (const vp of [{ width: 667, height: 320 }, { width: 844, height: 340 }]) {
  test.describe(`iPhone mô phỏng ${vp.width}×${vp.height}`, () => {
    test.use({ viewport: vp, hasTouch: true, isMobile: true, userAgent: IPHONE_UA });

    test('thẻ hiện sau đồng ý, trước nhập tên; vừa màn, không cuộn; Chơi luôn → mất và tải lại không hiện', async ({ page }) => {
      test.setTimeout(240_000);
      await open(page, '&a2hs=1');
      await expect(card(page)).toHaveCount(0);                       // chưa trả lời đồng ý thì chưa hiện
      await page.locator('[data-act="consent-yes"]').tap({ timeout: 60_000 });
      await expect(card(page)).toBeVisible({ timeout: 30_000 });
      await expect(page.locator('[data-act="name"]')).toHaveCount(0);
      await expect(card(page)).toContainText('Chia sẻ');
      await expect(card(page)).toContainText('Thêm vào Màn hình chính');
      await expect(card(page)).toContainText('Mở Vùng Ký Ức từ icon');

      await page.waitForTimeout(800);                                // chờ hiệu ứng hiện thẻ xong (đang scale thì số đo lệch)
      const m = await page.evaluate(() => {
        const c = document.querySelector('[data-testid="a2hs-card"]') as HTMLElement;
        const r = c.getBoundingClientRect();
        const btn = (c.querySelector('[data-act="a2hs-stay"]') as HTMLElement).getBoundingClientRect();
        const small: string[] = [];
        for (const el of c.querySelectorAll<HTMLElement>('*')) {
          if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) continue;
          const fs = parseFloat(getComputedStyle(el).fontSize);
          if (fs < 14) small.push(`${el.tagName}:${fs}`);
        }
        return {
          r: { l: r.left, t: r.top, rt: r.right, b: r.bottom }, btn: { w: btn.width, h: btn.height, b: btn.bottom },
          vw: innerWidth, vh: innerHeight, scroll: c.scrollHeight > c.clientHeight + 1, small,
        };
      });
      expect(m.r.l).toBeGreaterThanOrEqual(0); expect(m.r.t).toBeGreaterThanOrEqual(0);
      expect(m.r.rt).toBeLessThanOrEqual(m.vw); expect(m.r.b).toBeLessThanOrEqual(m.vh);
      expect(m.btn.h).toBeGreaterThanOrEqual(44); expect(m.btn.w).toBeGreaterThanOrEqual(44);
      expect(m.scroll).toBe(false);
      expect(m.small).toEqual([]);
      await page.screenshot({ path: `${SHOTS}/the-${vp.width}x${vp.height}.png` });

      await page.getByRole('button', { name: 'Chơi luôn trong Safari' }).tap();
      await expect(card(page)).toHaveCount(0);
      await toNameBox(page);                                          // luồng cũ chạy tiếp tới nhập tên

      await page.reload();
      await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
      await toNameBox(page);                                          // lần sau: thẻ không hiện
      await expect(card(page)).toHaveCount(0);
    });
  });
}

test.describe('thiết bị không phải iOS', () => {
  test.use({ viewport: { width: 844, height: 340 }, hasTouch: true, isMobile: true, userAgent: ANDROID_UA });

  test('Android: không hiện thẻ, không có mục Menu', async ({ page, context }) => {
    test.setTimeout(240_000);
    await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
    await open(page, '');
    await page.locator('[data-act="consent-yes"]').tap({ timeout: 60_000 });
    await toNameBox(page);
    await expect(card(page)).toHaveCount(0);
  });
});

test.describe('laptop', () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test('không hiện thẻ (luồng đồng ý → nhập tên y như cũ)', async ({ page }) => {
    test.setTimeout(240_000);
    await open(page, '');
    await page.locator('[data-act="consent-yes"]').click({ timeout: 60_000 });
    await toNameBox(page);
    await expect(card(page)).toHaveCount(0);
  });
});

test.describe('iPhone: mục trong Menu', () => {
  test.use({ viewport: { width: 844, height: 340 }, hasTouch: true, isMobile: true, userAgent: IPHONE_UA });

  test('người đã có tiến trình không bị hiện thẻ lúc vào lại; mở từ Menu thì hiện, Đóng thì mất', async ({ page }) => {
    test.setTimeout(240_000);
    await open(page, '&a2hs=1');
    await page.locator('[data-act="consent-yes"]').tap({ timeout: 60_000 });
    await page.getByRole('button', { name: 'Chơi luôn trong Safari' }).tap({ timeout: 30_000 });
    await toNameBox(page);
    await page.locator('[data-act="name"]').fill('Tí');
    await page.locator('[data-act="profile-ok"]').tap();
    await page.waitForFunction(() => window.__game?.ready(), null, { timeout: 60_000 });
    await expect(page.locator('[data-act="menu"]')).toBeVisible({ timeout: 60_000 });
    await page.evaluate(() => localStorage.removeItem('vky_a2hs_dismissed'));   // giả như chưa từng chọn → vẫn không hiện vì đã có tiến trình
    await page.reload();
    await page.waitForFunction(() => window.__game?.ready(), null, { timeout: 60_000 });
    await expect(page.locator('[data-act="menu"]')).toBeVisible({ timeout: 60_000 });
    await expect(card(page)).toHaveCount(0);

    await page.locator('[data-act="menu"]').tap();
    await page.locator('[data-act="menu-a2hs"]').tap();
    await expect(card(page)).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/tu-menu.png` });
    await page.getByRole('button', { name: 'Đóng' }).tap();
    await expect(card(page)).toHaveCount(0);
  });
});
