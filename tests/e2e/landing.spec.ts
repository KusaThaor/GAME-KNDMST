/** Landing + tài khoản: /api giả lập bằng page.route. Cảm ứng ở đây là mô phỏng của Chrome. */
import { expect, test, type Page, type Request } from '@playwright/test';

const SLOT = '0123456789abcdef';
type Json = Record<string, unknown>;

async function mockApi(page: Page, auth: (body: Json) => { status?: number; body: Json } = () => ({ body: { ok: true, session: { slot: SLOT, research: true } } })) {
  const log: { url: string; body: Json }[] = [];
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const body = (req.postDataJSON?.() ?? {}) as Json;
    log.push({ url: new URL(req.url()).pathname, body });
    if (req.url().endsWith('/api/auth')) {
      const r = body.action === 'logout' ? { body: { ok: true, session: null } } : auth(body);
      return route.fulfill({ status: r.status ?? 200, contentType: 'application/json', body: JSON.stringify(r.body) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' });
  });
  return log;
}
const counters = (log: { url: string; body: Json }[]) => log.filter((l) => l.url === '/api/go').map((l) => l.body);

test('landing: nút chính, hai link nhỏ, không kéo gói game, ảnh ≤ 300 KB', async ({ page }) => {
  const reqs: string[] = [];
  let imgBytes = 0;
  page.on('request', (r: Request) => reqs.push(r.url()));
  page.on('response', async (r) => { if (r.request().resourceType() === 'image') imgBytes += (await r.body().catch(() => Buffer.alloc(0))).length; });
  await mockApi(page);
  await page.goto('/');
  await expect(page.getByTestId('cta')).toHaveText('Tạo tài khoản và chơi ngay');
  await expect(page.getByTestId('guest')).toHaveText('Chơi thử không cần tài khoản');
  await expect(page.getByTestId('login')).toHaveText('Đã có tài khoản? Đăng nhập');
  await page.waitForLoadState('networkidle');
  expect(reqs.filter((u) => /three|src\/game\/game|characterSheet/.test(u))).toEqual([]);
  expect(imgBytes).toBeLessThanOrEqual(300 * 1024);
  await expect(page.getByTestId('dev-tools')).toBeAttached();       // bản test: công cụ test nằm cuối trang
});

test('bộ đếm: landing một lần mỗi lần tải, first theo cờ, src; không đếm from=inapp / homescreen', async ({ page }) => {
  const log = await mockApi(page);
  await page.goto('/?src=threads');
  await expect.poll(() => counters(log).length).toBe(1);
  expect(counters(log)[0]).toEqual({ c: 'landing', first: true, src: 'threads' });
  await page.reload();
  await expect.poll(() => counters(log).length).toBe(2);
  expect(counters(log)[1]).toMatchObject({ c: 'landing', first: false, src: 'threads' });
  await page.goto('/?from=inapp&src=story');
  await page.goto('/?src=homescreen');
  await page.waitForTimeout(500);
  expect(counters(log)).toHaveLength(2);
});

test('CTA: đếm cta + notice, bảng thông báo cuộn được, ô không tích sẵn, báo thiếu ô, chơi thử luôn bấm được', async ({ page }) => {
  const log = await mockApi(page);
  await page.goto('/');
  await page.getByTestId('cta').click();
  await expect(page.getByTestId('signup')).toBeVisible();
  const notice = page.getByTestId('notice');
  expect(await notice.evaluate((e) => e.scrollHeight > e.clientHeight)).toBe(true);
  await expect(page.getByTestId('notice-more')).toBeVisible();        // chưa đọc hết: có nhắc cuộn
  await notice.evaluate((e) => { e.scrollTop = e.scrollHeight; });
  await expect(page.getByTestId('notice-more')).toHaveCount(0);
  for (const n of ['age16', 'account', 'research']) await expect(page.locator(`input[name=${n}]`)).not.toBeChecked();
  await expect.poll(() => counters(log).map((c) => c.c)).toEqual(expect.arrayContaining(['landing', 'cta', 'notice']));
  await page.locator('#su-user').fill('Be_Mit');
  await page.locator('#su-pass').fill('matkhau123');
  await page.getByTestId('signup-submit').click();
  await expect(page.getByTestId('auth-error')).toContainText('16 tuổi');
  await expect(page.getByTestId('auth-error')).toContainText('đồng ý lưu tài khoản');
  expect(log.some((l) => l.url === '/api/auth')).toBe(false);
  await expect(page.getByTestId('signup-guest')).toBeEnabled();
  await page.locator('input[name=password]').first().fill('abc');
  await page.locator('input[name=age16]').check(); await page.locator('input[name=account]').check();
  await page.getByTestId('signup-submit').click();
  await expect(page.getByTestId('auth-error')).toContainText('8 đến 72');
});

test('đăng ký thành công → ghi identity, vào /?play=1; body gửi đúng', async ({ page }) => {
  const log = await mockApi(page);
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('htx.save', '{}'));
  await page.getByTestId('cta').click();
  await expect(page.getByTestId('fresh-start')).toContainText('chơi lại từ đầu');
  await page.locator('#su-user').fill('  Be_Mit ');
  await page.locator('#su-pass').fill('matkhau123');
  await page.locator('input[name=age16]').check(); await page.locator('input[name=account]').check();
  await page.getByTestId('signup-submit').click();
  await page.waitForURL(/play=1/);
  const auth = log.find((l) => l.url === '/api/auth')!.body;
  expect(auth).toMatchObject({ action: 'signup', username: 'be_mit', consent: { age16: true, account: true, research: false }, consent_version: '2026-12-05.1' });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('vku.identity')!))).toEqual({ mode: 'account', slot: SLOT, research: true });
});

test('lỗi auth hiện tiếng Việt: locked nói số phút, username_taken', async ({ page }) => {
  let n = 0;
  await mockApi(page, () => (n++ === 0 ? { status: 429, body: { ok: false, error: 'locked', retry_after_s: 600 } } : { status: 409, body: { ok: false, error: 'username_taken' } }));
  await page.goto('/');
  await page.getByTestId('login').click();
  await page.locator('#li-user').fill('abc'); await page.locator('#li-pass').fill('xxxxxxxx');
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('auth-error')).toContainText('10 phút');
  await page.getByTestId('to-signup').click();
  await page.locator('#su-user').fill('abc'); await page.locator('#su-pass').fill('xxxxxxxx');
  await page.locator('input[name=age16]').check(); await page.locator('input[name=account]').check();
  await page.getByTestId('signup-submit').click();
  await expect(page.getByTestId('auth-error')).toContainText('đã có người dùng');
});

test('đăng nhập: server trả slot + research → identity', async ({ page }) => {
  await mockApi(page, () => ({ body: { ok: true, session: { slot: SLOT, research: false } } }));
  await page.goto('/');
  await page.getByTestId('login').click();
  await page.locator('#li-user').fill('abc'); await page.locator('#li-pass').fill('xxxxxxxx');
  await page.getByTestId('login-submit').click();
  await page.waitForURL(/play=1/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('vku.identity')!))).toEqual({ mode: 'account', slot: SLOT, research: false });
});

test('chơi thử: đếm guest_start, identity khách', async ({ page }) => {
  const log = await mockApi(page);
  await page.goto('/');
  await page.getByTestId('guest').click();
  await page.waitForURL(/play=1/);
  expect(counters(log).some((c) => c.c === 'guest_start')).toBe(true);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('vku.identity')!))).toEqual({ mode: 'guest' });
});

test('đã có identity: Chơi tiếp + Đăng xuất; đăng xuất flush số đếm trước rồi mới xóa identity', async ({ page }) => {
  const log = await mockApi(page);
  await page.goto('/');
  await page.evaluate((slot) => {
    localStorage.setItem('vku.identity', JSON.stringify({ mode: 'account', slot, research: true }));
    localStorage.setItem('vku.q', JSON.stringify({ owner: slot, tmp: '11111111-1111-4111-8111-111111111111', pending: [], events: [], areaSec: {},
      buckets: [{ t: new Date().toISOString(), steps: ['enter'], sec: 3, nd: 0, areas: {} }] }));
  }, SLOT);
  await page.reload();
  await expect(page.getByTestId('resume')).toBeVisible();
  await expect(page.getByTestId('cta')).toHaveCount(0);
  await page.getByTestId('logout').click();
  await expect(page.getByTestId('cta')).toBeVisible();
  const order = log.map((l) => l.url).filter((u) => u !== '/api/go');
  expect(order).toEqual(['/api/collect', '/api/auth']);
  const sent = log.find((l) => l.url === '/api/collect')!.body as { tally: { buckets: { steps: string[] }[] } };
  expect(sent.tally.buckets[0].steps).toEqual(['enter']);
  expect(await page.evaluate(() => localStorage.getItem('vku.identity'))).toBeNull();
});

test('đang chơi thử: vẫn tạo được tài khoản, số đếm của lần chơi thử được gửi trước', async ({ page }) => {
  const log = await mockApi(page);
  await page.goto('/');
  await page.evaluate(() => {
    const tmp = '22222222-2222-4222-8222-222222222222';
    localStorage.setItem('vku.identity', '{"mode":"guest"}');
    sessionStorage.setItem('vku.tmp', tmp);
    sessionStorage.setItem('vku.q', JSON.stringify({ owner: 'guest', tmp, pending: [], events: [], areaSec: {}, buckets: [{ t: new Date().toISOString(), steps: ['enter'], sec: 3, nd: 0, areas: {} }] }));
  });
  await page.reload();
  await expect(page.getByTestId('resume')).toBeVisible();
  await page.getByTestId('cta').click();
  await page.locator('#su-user').fill('abc'); await page.locator('#su-pass').fill('xxxxxxxx');
  await page.locator('input[name=age16]').check(); await page.locator('input[name=account]').check();
  await page.getByTestId('signup-submit').click();
  await page.waitForURL(/play=1/);
  const sent = log.find((l) => l.url === '/api/collect')!.body as { tally: { who: string; tmp: string } };
  expect(sent.tally).toMatchObject({ who: 'guest', tmp: '22222222-2222-4222-8222-222222222222' });
  expect(await page.evaluate(() => sessionStorage.getItem('vku.tmp'))).not.toBe('22222222-2222-4222-8222-222222222222');
});

test('/?play=1 chưa chọn cách chơi: ?gate=1 ép về landing', async ({ page }) => {
  await mockApi(page);
  await page.goto('/?play=1&gate=1');
  await expect(page.getByTestId('cta')).toBeVisible();
});

test.describe('điện thoại trong trình duyệt nhúng', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('lời mời mở bằng Chrome hiện TRƯỚC khi tạo tài khoản, link có from=inapp, giữ src', async ({ page }) => {
    await mockApi(page);
    await page.goto('/?inapp=1&src=threads');
    await page.getByTestId('cta').tap();
    await expect(page.getByTestId('inapp')).toBeVisible();
    await expect(page.getByTestId('signup')).toHaveCount(0);
    const href = decodeURIComponent((await page.getByTestId('inapp-open').getAttribute('href')) ?? '');
    expect(href).toContain('from=inapp'); expect(href).toContain('src=threads');
    await page.getByTestId('inapp-stay').tap();
    await expect(page.getByTestId('signup')).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem('vku.inapp.dismissed'))).toBe('1');
  });
});

const SIZES = [{ name: '360x800', width: 360, height: 800, touch: true }, { name: '844x390', width: 844, height: 390, touch: true }, { name: '1366x768', width: 1366, height: 768, touch: false }];
for (const s of SIZES) {
  test(`bố cục ${s.name}: không tràn ngang, nút chính trong màn đầu, không có màn nhắc xoay; chụp ảnh`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: s.width, height: s.height }, hasTouch: s.touch, isMobile: s.touch });
    const page = await ctx.newPage();
    await mockApi(page);
    await page.goto('/?rotategate=1');
    await expect(page.getByTestId('cta')).toBeVisible();
    await expect(page.getByTestId('rotate-gate')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const box = (await page.getByTestId('cta').boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(s.height);
    expect(box.height).toBeGreaterThanOrEqual(44);
    await page.waitForLoadState('networkidle');
    await page.screenshot({ path: `shots/landing/${s.name}-landing.png` });
    await page.screenshot({ path: `shots/landing/${s.name}-full.png`, fullPage: true });
    await page.getByTestId('cta').click();
    await expect(page.getByTestId('signup')).toBeVisible();
    await page.screenshot({ path: `shots/landing/${s.name}-signup.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await ctx.close();
  });
}
