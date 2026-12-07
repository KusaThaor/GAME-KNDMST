/** Luồng vào game: Chơi ngay → giới thiệu + đồng ý → (game) màn chọn tài khoản. /api giả lập bằng page.route. */
import { expect, test, type Page } from '@playwright/test';
import { CONSENT_VERSION } from '../../src/config/consent';
import { gameBooted } from './helpers/boot';
import { readToEnd } from './helpers/readAll';

const SLOT = '0123456789abcdef';
type Json = Record<string, unknown>;
type Log = { url: string; body: Json }[];

async function mockApi(page: Page): Promise<Log> {
  const log: Log = [];
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const body = (req.postDataJSON?.() ?? {}) as Json;
    log.push({ url: new URL(req.url()).pathname, body });
    if (req.url().endsWith('/api/auth')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, session: { slot: SLOT, research: false } }) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' });
  });
  return log;
}
const counters = (log: Log) => log.filter((l) => l.url === '/api/go').map((l) => l.body.c);
const identity = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('vku.identity') ?? 'null')).catch(() => 'navigating');

async function acceptIntro(page: Page) {
  await page.getByTestId('cta').click();
  await readToEnd(page);
  await page.locator('input[name=read]').check();
  await page.locator('input[name=agree]').check();
  await page.getByTestId('consent-next').click();
  await page.waitForURL(/play=1/);
}

test('a) Chơi ngay rồi đóng ở màn đồng ý: chỉ đếm landing, cta, notice; không vào game', async ({ page }) => {
  const log = await mockApi(page);
  const navs: string[] = [];
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) navs.push(f.url()); });
  await page.goto('/');
  await page.getByTestId('cta').click();
  const next = page.getByTestId('consent-next');
  await expect(next).toBeDisabled();
  await readToEnd(page);
  await page.locator('input[name=read]').check();
  await expect(next).toBeDisabled();
  await page.getByRole('button', { name: 'Đóng' }).click();
  await expect(page.getByTestId('intro-consent')).toHaveCount(0);
  await page.waitForTimeout(400);
  expect(counters(log)).toEqual(['landing', 'cta', 'notice']);
  expect(navs.filter((u) => /play=1/.test(u))).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem('vku.consent'))).toBeNull();
});

test('b) đồng ý → game → màn chọn tài khoản → Bỏ qua: consent, signup_open, guest_start mỗi cái một lần, không gọi /api/auth', async ({ page }) => {
  const log = await mockApi(page);
  await page.goto('/');
  await acceptIntro(page);
  await expect(page.getByTestId('account-gate')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId('account-gate')).toContainText('Tiến độ sẽ lưu trên máy này');
  expect(await identity(page)).toBeNull();
  await page.getByTestId('gate-skip').click();
  await expect(page.getByTestId('account-gate')).toHaveCount(0);
  await expect.poll(() => identity(page)).toEqual({ mode: 'guest' });
  await gameBooted(page);
  await expect.poll(() => counters(log)).toEqual(['landing', 'cta', 'notice', 'consent', 'signup_open', 'guest_start']);
  expect(log.some((l) => l.url === '/api/auth')).toBe(false);
  // vào game không tải lại: không có lượt đếm thứ hai
  await page.waitForTimeout(500);
  expect(counters(log).filter((c) => c === 'guest_start')).toHaveLength(1);
});

test('c) đồng ý → game → Tạo tài khoản: /api/auth signup kèm consent_version, tải lại với identity tài khoản, không guest_start', async ({ page }) => {
  const log = await mockApi(page);
  await page.goto('/');
  await acceptIntro(page);
  await expect(page.getByTestId('account-gate')).toBeVisible({ timeout: 60_000 });
  await page.getByTestId('gate-signup').click();
  await expect(page.getByTestId('signup')).toBeVisible();
  await page.locator('#su-user').fill('be_mit');
  await page.locator('#su-pass').fill('matkhau123');
  await readToEnd(page);
  await page.locator('input[name=age16]').check(); await page.locator('input[name=account]').check();
  await page.getByTestId('signup-submit').click();
  await expect.poll(() => identity(page)).toEqual({ mode: 'account', slot: SLOT, research: false });
  const auth = log.find((l) => l.url === '/api/auth')!.body;
  expect(auth).toMatchObject({ action: 'signup', username: 'be_mit', consent: { age16: true, account: true, research: false }, consent_version: CONSENT_VERSION });
  await gameBooted(page);
  await expect(page.getByTestId('account-gate')).toHaveCount(0);
  expect(counters(log)).not.toContain('guest_start');
  expect(counters(log).filter((c) => c === 'signup_open')).toHaveLength(1);
});

test('đã có identity thì không thấy màn chọn tài khoản', async ({ page }) => {
  await mockApi(page);
  await page.addInitScript(() => { localStorage.setItem('vku.identity', '{"mode":"guest"}'); localStorage.setItem('vku.consent', JSON.stringify({ v: CONSENT_VERSION, at: 1 })); });
  await page.goto('/?play=1');
  await gameBooted(page);
  await expect(page.getByTestId('account-gate')).toHaveCount(0);
});

test('b2) khách tick ô theo dõi → Bỏ qua: /api/auth guest research:true, identity khách-nghiên-cứu sau khi tải lại, guest_start một lần', async ({ page }) => {
  const log = await mockApi(page);
  await page.goto('/');
  await page.getByTestId('cta').click();
  await readToEnd(page);
  await expect(page.getByTestId('guest-research')).not.toBeChecked();          // KHÔNG tích sẵn
  await page.locator('input[name=read]').check();
  await page.locator('input[name=agree]').check();
  await page.getByTestId('guest-research').check();
  await page.getByTestId('consent-next').click();
  await page.waitForURL(/play=1/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('vku.consent') ?? 'null').r)).toBe(true);
  await expect(page.getByTestId('account-gate')).toBeVisible({ timeout: 60_000 });
  await page.getByTestId('gate-skip').click();
  await expect.poll(() => identity(page), { timeout: 30_000 }).toEqual({ mode: 'guest', research: true });
  await expect(page.getByTestId('account-gate')).toHaveCount(0, { timeout: 60_000 });   // tải lại: identity đã có nên không hỏi lại
  await gameBooted(page);
  const auth = log.filter((l) => l.url === '/api/auth');
  expect(auth).toHaveLength(2);                                   // lần 1 lúc Bỏ qua (cấp mã), lần 2 lúc game nạp lại (gia hạn cookie, giữ mã)
  for (const a of auth) expect(a.body).toMatchObject({ action: 'guest', research: true });
  expect(counters(log).filter((c) => c === 'guest_start')).toHaveLength(1);
});

test('b3) khách KHÔNG tick ô theo dõi: không gọi /api/auth, consent không có cờ r', async ({ page }) => {
  const log = await mockApi(page);
  await page.goto('/');
  await acceptIntro(page);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('vku.consent') ?? 'null').r)).toBeUndefined();
  expect(log.some((l) => l.url === '/api/auth')).toBe(false);
});
