import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';

mkdirSync('shots/debug', { recursive: true });

test.describe('navigation HUD, minimap, and camera capture', () => {
  test('hub + day: camera button, quest compass, minimap, full map, and photo download', async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/?play=1&day=d.g06.01');
    await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });

    const t0 = Date.now();
    for (;;) {
      const s = await page.evaluate(() => window.__game!.state() as { mode: string | null; ui: { dialogue: string | null; panel: string | null } });
      if (s.mode === 'day' && !s.ui.dialogue && !s.ui.panel && (await page.evaluate(() => window.__game!.ready()))) break;
      await page.evaluate(() => {
        const g = window.__game!;
        const s = g.state() as { mode: string | null; ui: { dialogue: string | null } };
        if (s.mode !== 'day' || s.ui.dialogue) g.botStep({ name: 'Tí' });
      });
      await page.waitForTimeout(100);
      if (Date.now() - t0 > 90_000) throw new Error('timeout entering day');
    }
    await page.waitForTimeout(300);
    await page.screenshot({ path: 'shots/debug/day-hud.png' });

    await expect(page.locator('[data-act="camera-open"]')).toBeVisible();
    await expect(page.locator('[data-testid="minimap"]')).toBeVisible();

    // Test clicking circular minimap expands to full map
    await page.locator('[data-testid="minimap"]').click();
    await expect(page.locator('[data-testid="full-map"]')).toBeVisible();
    await page.waitForTimeout(150);
    await page.screenshot({ path: 'shots/debug/full-map.png' });
    await page.locator('[data-act="map-close"]').click();
    await expect(page.locator('[data-testid="full-map"]')).toHaveCount(0);

    // Chụp + tải xuống + màn hình sống lại sau khi đóng máy ảnh
    await page.locator('[data-act="camera-open"]').click();
    await page.locator('[data-act="cam-shutter"]').click();
    await expect(page.getByTestId('photo-review')).toBeVisible({ timeout: 30_000 });
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-act="cam-download"]').click(),
    ]);
    await page.locator('[data-act="cam-exit"]').click();
    await download.saveAs('shots/debug/selfie.jpg');
    await page.waitForTimeout(300);
    await page.screenshot({ path: 'shots/debug/after-selfie.png' });

    // Also test Hub mode selfie button & capture (fresh save)
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('vky_camera_help_seen', '1'); });   // save mới, nhưng vẫn là trình duyệt đã xem hướng dẫn máy ảnh
    await page.goto('/?play=1');
    await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
    await page.locator('[data-act="consent-yes"]').click({ timeout: 30_000 });
    // Phòng 2026 mở màn có thoại → qua hết thoại thì nút máy ảnh mới hiện.
    await expect.poll(async () => {
      if (await page.locator('[data-act="camera-open"]').count()) return true;
      await page.evaluate(() => window.__game!.botStep({ name: 'Tí' }));
      return false;
    }, { timeout: 90_000, intervals: [200] }).toBe(true);
    await page.locator('[data-act="camera-open"]').click();
    await page.locator('[data-act="cam-shutter"]').click();
    await expect(page.getByTestId('photo-review')).toBeVisible({ timeout: 30_000 });
    const [hubDl] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('[data-act="cam-download"]').click(),
    ]);
    await hubDl.saveAs('shots/debug/hub-selfie.jpg');
    await page.waitForTimeout(250);
    await page.screenshot({ path: 'shots/debug/hub-after-selfie.png' });

    expect(errors).toEqual([]);
  });
});
