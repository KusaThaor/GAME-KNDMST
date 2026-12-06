/** Đồng bộ tiến độ tài khoản: bản server về máy trước khi game đọc file lưu; /api/progress lỗi thì game vẫn khởi động. Menu có "Về trang giới thiệu". */
import { expect, test, type Page } from '@playwright/test';

const SLOT = '0123456789abcdef';
const SAVE = JSON.stringify({ v: 3, attempt_id: '11111111-1111-4111-8111-111111111111', player_name: 'SyncTest' });

async function boot(page: Page) {
  await page.addInitScript((slot) => localStorage.setItem('vku.identity', JSON.stringify({ mode: 'account', slot, research: false })), SLOT);
  await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
  await page.goto('/?play=1&hub=1&done=9&rotategate=1');
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  await expect(page.locator('[data-act="menu"]')).toBeVisible({ timeout: 60_000 });
}

test('server trả bản lưu rev 3 → về localStorage của slot trước khi game đọc; Menu có "Về trang giới thiệu"', async ({ page }) => {
  await page.route('**/api/progress', (r) => r.request().method() === 'GET'
    ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, save: SAVE, rev: 3, updated_at: 1000 }) })
    : r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"rev":4,"updated_at":2000}' }));
  await boot(page);
  const raw = await page.evaluate((slot) => localStorage.getItem(`htx.save.${slot}`), SLOT);
  // ?hub=1&done=9 (prepareSave) ghi đè tên Player, nên nhận diện bản server bằng attempt_id; tên 'SyncTest' có trong bản server trả về.
  expect(raw).toContain('11111111-1111-4111-8111-111111111111');
  await page.locator('[data-act="menu"]').click();
  await expect(page.locator('[data-act="menu-landing"]')).toHaveText('Về trang giới thiệu');
  await expect(page.locator('[data-act="menu-signup"]')).toHaveCount(0);   // tài khoản không thấy mục tạo tài khoản
});

test('/api/progress lỗi → game vẫn khởi động bình thường', async ({ page }) => {
  await page.route('**/api/progress', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"ok":false,"error":"unavailable"}' }));
  await boot(page);
  expect(await page.evaluate(() => window.__game !== undefined)).toBe(true);
});
