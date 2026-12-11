/**
 * P1-b: bàn phím ảo không che ô nhập. Playwright không có bàn phím ảo → GIẢ LẬP `visualViewport`
 * (đối tượng giả: `window.__setVV(height, offsetTop)` đổi cỡ + bắn sự kiện resize).
 * Khi còn ~180 px: ô nhập VÀ nút gửi đều nằm trọn trong vùng thấy được; đóng bàn phím thì về chỗ cũ.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

const KB_H = 180;
const SIZES = [{ width: 844, height: 390 }, { width: 667, height: 320 }] as const;
const quiet = '[data-testid="dialogue"], [data-testid="narrator-banner"]';

async function fakeVisualViewport(page: Page) {
  await page.addInitScript(() => {
    const t = new EventTarget();
    const state = { height: window.innerHeight, offsetTop: 0 };
    const vv = Object.defineProperties(t, {
      width: { get: () => window.innerWidth }, height: { get: () => state.height }, offsetTop: { get: () => state.offsetTop },
      offsetLeft: { value: 0 }, pageLeft: { value: 0 }, pageTop: { value: 0 }, scale: { value: 1 },
    });
    Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => vv });
    (window as unknown as { __setVV: (h: number | null, top?: number) => void }).__setVV = (h, top = 0) => {
      state.height = h ?? window.innerHeight; state.offsetTop = top;
      t.dispatchEvent(new Event('resize'));
    };
  });
}
const setVV = (page: Page, h: number | null) => page.evaluate((v) => (window as unknown as { __setVV: (h: number | null) => void }).__setVV(v), h);

async function routeCollect(page: Page) {
  await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
}

/** Tới form nhập tên (đi qua phần mở đầu bằng phím Space như các spec khác). */
async function toProfile(page: Page) {
  await routeCollect(page);
  await page.goto('/?play=1&rotategate=1');
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  const t0 = Date.now();
  while (!(await page.locator('[data-act="name"]').count())) {
    if (Date.now() - t0 > 90_000) throw new Error('không tới được form nhập tên');
    if (await page.locator(`${quiet}, [data-testid="notice"]`).count()) await page.keyboard.press('Space');
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(500);
}

async function toHub(page: Page) {
  await routeCollect(page);
  await page.goto('/?play=1&hub=1&done=9&rotategate=1');
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  const continueButton = page.locator('[data-act="replay-continue"]');
  if (await continueButton.count()) await continueButton.click();
  await expect(page.locator('[data-act="menu"]')).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(800);
  // Cú bấm đầu (trước kia là hộp đồng ý trong game): đổi kiểu thiết bị của HUD TRƯỚC khi bấm Menu — cú bấm đầu đổi bố cục HUD giữa lúc nhấn/nhả nên nút bị vẽ lại và click mất.
  const vp = page.viewportSize()!;
  await page.mouse.click(Math.round(vp.width * 0.55), Math.round(vp.height * 0.55));
  await page.waitForTimeout(300);
}

async function openPhoneCompose(page: Page) {
  await page.evaluate(() => window.__game!.openPanel('phone'));
  const panel = page.locator('[data-testid="panel-phone"]');
  await expect(panel).toBeVisible();
  await page.locator('[data-act="thread-thread.old_group"]').click();
  await expect(page.locator('[data-act="phone-custom-input"]')).toBeVisible();
  await page.waitForTimeout(600);
  return panel;
}

async function openFeedback(page: Page) {
  await page.evaluate(() => window.__game!.openPanel('menu'));
  await page.locator('[data-act="menu-exit"]').click();
  const f = page.locator('[data-testid="feedback"]');
  await expect(f).toBeVisible();
  await page.waitForTimeout(600);
  return f;
}

/** Nằm trọn trong vùng thấy được [0, h] VÀ không bị khung cuộn nào cắt (điểm giữa chạm đúng chính nó). */
async function expectVisibleWithin(el: Locator, h: number, name: string) {
  const b = (await el.boundingBox())!;
  expect(b, `${name}: không có khung`).not.toBeNull();
  expect(b.y, `${name}: tràn trên (y=${b.y})`).toBeGreaterThanOrEqual(0);
  expect(b.y + b.height, `${name}: khuất dưới bàn phím (đáy ${b.y + b.height} > ${h})`).toBeLessThanOrEqual(h + 0.5);
  const hit = await el.evaluate((n) => {
    const r = n.getBoundingClientRect();
    return n.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  });
  expect(hit, `${name}: bị cắt/che`).toBe(true);
}

const fonts = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.g-ui input, .g-ui textarea')]
  .filter((e) => !['checkbox', 'radio', 'range', 'button', 'submit'].includes((e as HTMLInputElement).type) && e.getClientRects().length)
  .map((e) => ({ name: e.getAttribute('data-act') ?? e.getAttribute('name') ?? e.tagName, px: parseFloat(getComputedStyle(e).fontSize) })));

for (const size of SIZES) {
  test.describe(`cảm ứng ${size.width}×${size.height}, bàn phím giả ${KB_H} px`, () => {
    test.use({ viewport: size, hasTouch: true, isMobile: true });

    test('ProfileCard: không tự focus; ô tên + nút Bắt đầu thấy; đóng bàn phím về chỗ cũ', async ({ page }) => {
      test.setTimeout(180_000);
      await fakeVisualViewport(page);
      await toProfile(page);
      const name = page.locator('[data-act="name"]'), ok = page.locator('[data-act="profile-ok"]'), card = page.locator('[data-testid="profile"]');
      expect(await name.evaluate((e) => (e as HTMLInputElement).autofocus), 'cảm ứng không autoFocus').toBe(false);
      expect(await page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.act ?? null), 'cảm ứng không tự focus').not.toBe('name');
      for (const f of await fonts(page)) expect(f.px, `font ${f.name}`).toBeGreaterThanOrEqual(16);
      // Chạm trước khi đo: lần chạm đầu đổi giao diện sang chế độ cảm ứng (nút cao tối thiểu 40 px) — không liên quan bàn phím.
      await name.tap();
      await name.fill('An');
      await name.blur();
      await page.waitForTimeout(200);
      const before = (await card.boundingBox())!;
      const canvasBefore = await page.evaluate(() => { const c = document.querySelector('canvas')!; return [c.clientWidth, c.clientHeight]; });

      await name.tap();
      await setVV(page, KB_H);
      await page.waitForTimeout(400);
      await expect(card).toHaveClass(/g-kb-open/);
      await expectVisibleWithin(name, KB_H, 'ô tên');
      await expectVisibleWithin(ok, KB_H, 'nút Bắt đầu');
      await expect(page.locator('[data-testid="rotate-gate"]')).toHaveCount(0);
      expect(await page.evaluate(() => { const c = document.querySelector('canvas')!; return [c.clientWidth, c.clientHeight]; })).toEqual(canvasBefore);

      await name.blur();
      await setVV(page, null);
      await page.waitForTimeout(400);
      await expect(card).not.toHaveClass(/g-kb-open/);
      const after = (await card.boundingBox())!;
      expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(after.height - before.height)).toBeLessThanOrEqual(1);
    });

    test('PhonePanel: ô nhập tin + nút Gửi thấy; đóng bàn phím về chỗ cũ; chữ ≥ 16 px', async ({ page }) => {
      test.setTimeout(120_000);
      await fakeVisualViewport(page);
      await toHub(page);
      const panel = await openPhoneCompose(page);
      for (const f of await fonts(page)) expect(f.px, `font ${f.name}`).toBeGreaterThanOrEqual(16);
      const input = page.locator('[data-act="phone-custom-input"]'), send = page.locator('[data-act="send-custom"]');
      const before = (await panel.boundingBox())!;
      await input.tap();
      await input.fill('Chào cả nhà');
      await setVV(page, KB_H);
      await page.waitForTimeout(400);
      await expect(panel).toHaveClass(/g-kb-open/);
      await expectVisibleWithin(input, KB_H, 'ô nhập tin');
      await expectVisibleWithin(send, KB_H, 'nút Gửi');
      await expect(page.locator('[data-testid="rotate-gate"]')).toHaveCount(0);
      await input.blur();
      await setVV(page, null);
      await page.waitForTimeout(400);
      await expect(panel).not.toHaveClass(/g-kb-open/);
      const after = (await panel.boundingBox())!;
      expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(after.height - before.height)).toBeLessThanOrEqual(1);
    });

    test('FeedbackForm: ô ý kiến + nút Gửi phản hồi thấy; đóng bàn phím về chỗ cũ; chữ ≥ 16 px', async ({ page }) => {
      test.setTimeout(120_000);
      await fakeVisualViewport(page);
      // Ô góp ý tự do chỉ hiện cho người đồng ý nghiên cứu (kỳ đo MVP, chủ dự án duyệt 05/12) → vào như tài khoản research.
      await page.addInitScript(() => localStorage.setItem('vku.identity', JSON.stringify({ mode: 'account', slot: '0123456789abcdef', research: true })));
      await toHub(page);
      const form = await openFeedback(page);
      // Chọn notify là đủ; phần góp ý bên dưới là tùy chọn trên cùng một trang.
      await form.locator('[data-q="notify"] label:has(input[value="no"])').click();
      await expect(form.locator('textarea[name="improve"]')).toBeVisible();
      await page.waitForTimeout(300);
      for (const f of await fonts(page)) expect(f.px, `font ${f.name}`).toBeGreaterThanOrEqual(16);
      const area = form.locator('textarea[name="improve"]'), send = form.locator('[data-act="feedback-submit"]');
      const before = (await form.boundingBox())!;
      await area.tap();
      await area.fill('Hay lắm');
      await setVV(page, KB_H);
      await page.waitForTimeout(400);
      await expect(form).toHaveClass(/g-kb-open/);
      await expectVisibleWithin(area, KB_H, 'ô ý kiến');
      await expectVisibleWithin(send, KB_H, 'nút Gửi phản hồi');
      await area.blur();
      await setVV(page, null);
      await page.waitForTimeout(400);
      await expect(form).not.toHaveClass(/g-kb-open/);
      const after = (await form.boundingBox())!;
      expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(after.height - before.height)).toBeLessThanOrEqual(1);
    });
  });
}

test.describe('laptop 1366×768', () => {
  test.use({ viewport: { width: 1366, height: 768 } });
  test('ProfileCard vẫn autoFocus; visualViewport thu nhỏ không gắn class nào', async ({ page }) => {
    test.setTimeout(180_000);
    await fakeVisualViewport(page);
    await toProfile(page);
    // Ghi chú: ở bản gốc (trước Phase 6) activeElement cũng là <body> trên laptop headless; chỉ so thuộc tính autofocus như cũ.
    expect(await page.locator('[data-act="name"]').evaluate((e) => (e as HTMLInputElement).autofocus)).toBe(true);
    await setVV(page, 300);
    await page.waitForTimeout(300);
    await expect(page.locator('[data-testid="profile"]')).not.toHaveClass(/g-kb-open/);
  });
});
