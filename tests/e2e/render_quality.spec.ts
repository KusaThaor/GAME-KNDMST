/** P1-c: độ nét 3D — điện thoại ≤ 1,5; laptop = min(dpr, 2); áp cả lúc đổi cỡ; ép bằng ?quality= ở bản test. */
import { expect, test, type Page } from '@playwright/test';

async function open(page: Page, query = '') {
  await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
  await page.goto(`/?play=1${query}`);
  await expect(page.locator('.g-ui[data-ready="true"]')).toBeAttached({ timeout: 60_000 });
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
}
const ratio = (page: Page) => page.evaluate(() => window.__game!.stats().pixelRatio);
const frames = (page: Page) => page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

test.describe('điện thoại ngang 844×390, dpr 3', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
  test('độ nét ≤ 1,5 lúc tạo và sau khi đổi cỡ', async ({ page }) => {
    await open(page);
    expect(await ratio(page)).toBe(1.5);
    for (const size of [{ width: 667, height: 320 }, { width: 932, height: 430 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(size);
      await frames(page);
      expect(await ratio(page), `sau đổi cỡ ${size.width}x${size.height}`).toBeLessThanOrEqual(1.5);
    }
  });
  test('?quality=desktop ép trần 2 (bản test)', async ({ page }) => {
    await open(page, '&quality=desktop');
    expect(await ratio(page)).toBe(2);
  });
});

test.describe('laptop 1366×768', () => {
  test.use({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 });
  test('dpr 2 → độ nét 2', async ({ page }) => {
    await open(page);
    expect(await ratio(page)).toBe(2);
    await page.setViewportSize({ width: 1280, height: 720 });
    await frames(page);
    expect(await ratio(page)).toBe(2);
  });
  test('?quality=mobile ép trần 1,5 (bản test)', async ({ page }) => {
    await open(page, '&quality=mobile');
    expect(await ratio(page)).toBe(1.5);
  });
});

test.describe('laptop dpr 3', () => {
  test.use({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 3 });
  test('trần laptop vẫn là 2', async ({ page }) => {
    await open(page);
    expect(await ratio(page)).toBe(2);
  });
});
