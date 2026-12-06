/** Landing + tài khoản: /api giả lập bằng page.route. Cảm ứng ở đây là mô phỏng của Chrome. */
import { expect, test, type Page, type Request } from '@playwright/test';
import { CONSENT_FILL, CONSENT_VERSION, NOTICE, TERMS } from '../../src/config/consent';
import { readToEnd } from './helpers/readAll';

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

test('landing: nút Chơi ngay, link đăng nhập, không còn link chơi thử, không kéo gói game, ảnh ≤ 300 KB', async ({ page }) => {
  const reqs: string[] = [];
  let imgBytes = 0;
  page.on('request', (r: Request) => reqs.push(r.url()));
  page.on('response', async (r) => { if (r.request().resourceType() === 'image') imgBytes += (await r.body().catch(() => Buffer.alloc(0))).length; });
  await mockApi(page);
  await page.goto('/');
  await expect(page.getByTestId('cta')).toHaveText('Chơi ngay');
  await expect(page.getByTestId('cta-end')).toHaveText('Chơi ngay');
  await expect(page.getByTestId('guest')).toHaveCount(0);
  await expect(page.getByTestId('play-modes')).toHaveCount(0);
  await expect(page.getByTestId('login')).toHaveText('Đăng nhập');
  await page.waitForLoadState('networkidle');
  expect(reqs.filter((u) => /three|src\/game\/game|characterSheet/.test(u))).toEqual([]);
  expect(imgBytes).toBeLessThanOrEqual(300 * 1024);
  await expect(page.getByTestId('dev-tools')).toBeAttached();       // bản test: công cụ test nằm cuối trang
});

test('trang chính sách và điều khoản: hiện chữ, có nút về trang chủ, footer có liên kết, không gọi bộ đếm landing', async ({ page }) => {
  const log = await mockApi(page);
  await page.goto('/chinh-sach-du-lieu');
  await expect(page.getByTestId('policy-title')).toHaveText('Chính sách dữ liệu');
  await expect(page.getByTestId('notice')).toContainText(NOTICE.title);
  await expect(page.getByTestId('policy-home')).toHaveAttribute('href', '/');
  await page.goto('/dieu-khoan');
  await expect(page.getByTestId('policy-title')).toHaveText(TERMS.title);
  await expect(page.getByTestId('terms')).toContainText(TERMS.paragraphs[0]);
  await page.waitForTimeout(400);
  expect(log.filter((l) => l.url === '/api/go')).toEqual([]);
  await page.goto('/');
  await expect(page.getByTestId('foot-policy')).toHaveAttribute('href', '/chinh-sach-du-lieu');
  await expect(page.getByTestId('foot-terms')).toHaveAttribute('href', '/dieu-khoan');
  await expect(page.getByTestId('foot-email')).toHaveText(CONSENT_FILL.email);
});

test('bộ đếm: landing một lần mỗi lần tải, first theo cờ, src; không đếm from=inapp / homescreen', async ({ page }) => {
  const log = await mockApi(page);
  await page.goto('/?src=threads');
  await expect.poll(() => counters(log).length).toBe(1);
  expect(counters(log)[0]).toEqual({ c: 'landing', first: true, day_first: true, src: 'threads' });
  await page.reload();
  await expect.poll(() => counters(log).length).toBe(2);
  expect(counters(log)[1]).toMatchObject({ c: 'landing', first: false, day_first: false, src: 'threads' });
  await page.goto('/?from=inapp&src=story');
  await page.goto('/?src=homescreen');
  await page.waitForTimeout(500);
  expect(counters(log)).toHaveLength(2);
});

test('Chơi ngay: đếm cta + notice, thông báo cuộn được, hai ô không tích sẵn, Tiếp tục khóa tới khi tích cả hai', async ({ page }) => {
  const log = await mockApi(page);
  await page.goto('/');
  await page.getByTestId('cta').click();
  await expect(page.getByTestId('intro-consent')).toBeVisible();
  await expect(page.getByTestId('intro-consent')).toContainText('Nghị định 13/2023/NĐ-CP');
  await expect(page.getByTestId('intro-consent')).not.toContainText(/giảng viên|thầy|cô giáo/i);
  await expect(page.getByTestId('read-hint')).toBeVisible();
  await expect(page.locator('input[name=read]')).toHaveCount(0);
  await readToEnd(page);
  for (const n of ['read', 'agree']) await expect(page.locator(`input[name=${n}]`)).not.toBeChecked();
  await expect(page.getByTestId('consent-next')).toBeDisabled();
  await page.locator('input[name=read]').check();
  await expect(page.getByTestId('consent-next')).toBeDisabled();
  await page.locator('input[name=agree]').check();
  await expect(page.getByTestId('consent-next')).toBeEnabled();
  await expect.poll(() => counters(log).map((c) => c.c)).toEqual(['landing', 'cta', 'notice']);
  expect(await page.evaluate(() => localStorage.getItem('vku.consent'))).toBeNull();
});

test('Tiếp tục: đếm consent, ghi vku.consent + vku.src, vào /?play=1', async ({ page }) => {
  const log = await mockApi(page);
  await page.goto('/?src=story');
  await page.getByTestId('cta').click();
  await readToEnd(page);
  await page.locator('input[name=read]').check(); await page.locator('input[name=agree]').check();
  await page.getByTestId('consent-next').click();
  await page.waitForURL(/play=1/);
  expect(counters(log).map((c) => c.c)).toEqual(['landing', 'cta', 'notice', 'consent']);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('vku.consent')!))).toMatchObject({ v: CONSENT_VERSION });
  expect(await page.evaluate(() => sessionStorage.getItem('vku.src'))).toBe('story');
});

test('đăng nhập → Chưa có tài khoản → Tạo tài khoản: nút khóa tới khi tích đủ, gửi đúng body, ghi identity, vào /?play=1', async ({ page }) => {
  const log = await mockApi(page);
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('htx.save', '{}'));
  await page.getByTestId('login').click();
  await page.getByTestId('to-signup').click();
  await expect(page.getByTestId('fresh-start')).toContainText('chơi lại từ đầu');
  await expect(page.locator('input[name=age16]')).toHaveCount(0);
  await page.locator('#su-user').fill('  Be_Mit ');
  await page.locator('#su-pass').fill('matkhau123');
  await readToEnd(page);
  for (const n of ['age16', 'account', 'research']) await expect(page.locator(`input[name=${n}]`)).not.toBeChecked();
  await expect(page.getByTestId('signup-submit')).toBeDisabled();           // chưa tích ô nào
  await page.locator('input[name=age16]').check();
  await expect(page.getByTestId('signup-submit')).toBeDisabled();           // mới tích một ô
  expect(log.some((l) => l.url === '/api/auth')).toBe(false);
  await page.locator('input[name=account]').check();
  await expect(page.getByTestId('signup-submit')).toBeEnabled();
  await page.getByTestId('signup-submit').click();
  await page.waitForURL(/play=1/);
  const auth = log.find((l) => l.url === '/api/auth')!.body;
  expect(auth).toMatchObject({ action: 'signup', username: 'be_mit', consent: { age16: true, account: true, research: false }, consent_version: CONSENT_VERSION });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('vku.identity')!))).toEqual({ mode: 'account', slot: SLOT, research: true });
  expect(counters(log).some((c) => c.c === 'guest_start')).toBe(false);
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
  await readToEnd(page); await page.locator('input[name=age16]').check(); await page.locator('input[name=account]').check();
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
  await page.getByTestId('signup-link').click();
  await page.locator('#su-user').fill('abc'); await page.locator('#su-pass').fill('xxxxxxxx');
  await readToEnd(page); await page.locator('input[name=age16]').check(); await page.locator('input[name=account]').check();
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
  test('lời mời mở bằng Chrome hiện TRƯỚC màn giới thiệu, link có from=inapp, giữ src', async ({ page }) => {
    await mockApi(page);
    await page.goto('/?inapp=1&src=threads');
    await page.getByTestId('cta').tap();
    await expect(page.getByTestId('inapp')).toBeVisible();
    await expect(page.getByTestId('intro-consent')).toHaveCount(0);
    const href = decodeURIComponent((await page.getByTestId('inapp-open').getAttribute('href')) ?? '');
    expect(href).toContain('from=inapp'); expect(href).toContain('src=threads');
    await page.getByTestId('inapp-stay').tap();
    await expect(page.getByTestId('intro-consent')).toBeVisible();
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
    await expect(page.getByTestId('intro-consent')).toBeVisible();
    await page.screenshot({ path: `shots/landing/${s.name}-consent.png` });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await ctx.close();
  });
}
