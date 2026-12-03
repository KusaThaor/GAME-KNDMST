/**
 * Máy để cỡ chữ hệ thống lớn (WebView Messenger/Zalo phóng chữ ×1,3): nền chung của mobile v3.
 * Bằng chứng: ảnh chụp máy thật 03/12 — khoảng cách dòng lời dẫn 61 px trong khi CSS cho 49 px.
 */
import { expect, test } from '@playwright/test';
import { BIG_TEXT, applyTextZoom, expectCleanLayout, openGame, PHONE_SIZES, untilFree } from './helpers/mobile';

test.use({ viewport: PHONE_SIZES[2], hasTouch: true, isMobile: true });

test('giữ nguyên cỡ chữ khi máy phóng chữ, và bộ giả lập ×1,3 nhân đúng', async ({ page }) => {
  await openGame(page, '&hub=1');
  await untilFree(page, 'hub');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('text-size-adjust'))).toBe('100%');
  await page.evaluate(() => window.__game!.openPanel('menu'));
  const h2 = page.locator('[data-testid="panel-menu"] h2');
  const size = () => h2.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  const base = await size();
  await applyTextZoom(page, BIG_TEXT);
  expect(await size()).toBeCloseTo(base * BIG_TEXT, 1);
  await applyTextZoom(page, BIG_TEXT);                       // gọi lại không nhân chồng
  expect(await size()).toBeCloseTo(base * BIG_TEXT, 1);
  await applyTextZoom(page, 1);
  expect(await size()).toBeCloseTo(base, 1);
});

test('Phòng 2026: hàng nút trên không lòi, không đè, đủ 44 px ở chữ ×1 và ×1,3', async ({ page }) => {
  test.setTimeout(180_000);
  await openGame(page, '&hub=1');
  await untilFree(page, 'hub');
  for (const k of [1, BIG_TEXT]) for (const vp of PHONE_SIZES) {
    await page.setViewportSize(vp);
    await applyTextZoom(page, k);
    await page.waitForTimeout(300);
    await expectCleanLayout(page, `hub ${vp.width}×${vp.height} ×${k}`);
  }
});
