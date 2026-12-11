import { test, expect } from '@playwright/test';

test('Ảnh bộ ba trên điện thoại ngang thấy đủ ba mặt ngay lượt đầu', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/?play=1&day=d.g06.01&step=q_m1_main_01.s07');
  await page.waitForFunction(() => {
    const keep = document.querySelector<HTMLButtonElement>('[data-act="photo-keep"]');
    if (keep && !keep.disabled) return true;
    window.__game?.botStep({ optional: false });
    return false;
  }, null, { polling: 120, timeout: 90000 });
  await expect(page.locator('[data-act="photo-keep"]')).toHaveText('Giữ ảnh này');
  await expect(page.locator('[data-testid="photo-preview"], [data-testid="photo-pick"]').first()).not.toContainText('đã thua');
  await page.locator('[data-act="photo-keep"]').click();
  await page.waitForFunction(() => {
    window.__game?.botStep({ optional: false });
    return window.__game?.state().step === 'q_m1_main_01.s08';
  });
});
