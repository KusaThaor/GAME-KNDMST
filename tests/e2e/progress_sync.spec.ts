/** Đồng bộ tiến độ tài khoản: bản server về máy trước khi game đọc file lưu; /api/progress lỗi thì game vẫn khởi động. Menu có "Về trang giới thiệu". */
import { expect, test, type Page } from '@playwright/test';
import { readToEnd } from './helpers/readAll';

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

test('khách chơi dở → Tạo tài khoản ở trang giới thiệu → vào game, tiến độ khách nằm trong ô tài khoản mới', async ({ page }) => {
  const GUEST = JSON.stringify({ v: 3, attempt_id: '22222222-2222-4222-8222-222222222222', player_name: 'KhachCu' });
  await page.addInitScript((g) => { if (localStorage.getItem('htx.save') === null) localStorage.setItem('htx.save', g); }, GUEST);
  await page.route('**/api/**', (r) => {
    const url = r.request().url();
    if (url.endsWith('/api/auth')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, session: { slot: SLOT, research: false } }) });
    if (url.endsWith('/api/progress')) return r.request().method() === 'GET'
      ? r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"save":null,"rev":0,"updated_at":0}' })
      : r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"rev":1,"updated_at":1}' });
    return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' });
  });
  await page.goto('/');
  await page.getByTestId('login').click();
  await page.getByTestId('to-signup').click();
  await expect(page.getByTestId('fresh-start')).toContainText('chuyển vào tài khoản mới');
  await page.locator('#su-user').fill('khach_moi'); await page.locator('#su-pass').fill('matkhau123');
  await readToEnd(page);
  await page.locator('input[name=age16]').check(); await page.locator('input[name=account]').check();
  await page.getByTestId('signup-submit').click();
  await page.waitForURL(/play=1/);
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  const raw = await page.evaluate((slot) => localStorage.getItem(`htx.save.${slot}`), SLOT);
  expect(raw).toContain('22222222-2222-4222-8222-222222222222');
  expect(await page.evaluate(() => sessionStorage.getItem('htx.carry.guest'))).toBeNull();   // game đã dùng cờ
});
