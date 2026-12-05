/**
 * Việc B: toàn màn hình trên điện thoại + nút ⛶ trên HUD. Cảm ứng ở đây là MÔ PHỎNG của Chrome headless,
 * chưa phải máy Android/iPhone thật. `?fullscreen=1` ép bật dưới Playwright.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { firstTouch, gameBooted } from './helpers/boot';

const SHOTS = 'shots/fullscreen';
mkdirSync(SHOTS, { recursive: true });

type Spy = { __fsCalls: unknown[] };

const collectErrors = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
};
/** Ghi lại tham số mỗi lần game xin toàn màn, rồi vẫn gọi hàm thật. */
const spyRequest = (page: Page) => page.addInitScript(() => {
  const w = window as unknown as Spy;
  w.__fsCalls = [];
  const real = Element.prototype.requestFullscreen;
  Element.prototype.requestFullscreen = function (opts?: FullscreenOptions) {
    w.__fsCalls.push(opts ?? null);
    return real.call(this, opts);
  };
});
const calls = (page: Page) => page.evaluate(() => (window as unknown as Spy).__fsCalls);

/** Mở game → (chạm đầu) → đặt tên → đứng trong phòng 2026. `press` = cách bấm (tap trên cảm ứng, click trên laptop). */
async function openHub(page: Page, query: string, press: 'tap' | 'click') {
  await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
  await page.goto(`/?play=1${query}`);
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  if (press === 'tap') await firstTouch(page); else await gameBooted(page);
  // lời dẫn mở đầu: bấm Space qua hết tới khi hiện ô tên
  await expect.poll(async () => {
    if (await page.locator('[data-act="name"]').count()) return true;
    await page.keyboard.press('Space');
    return false;
  }, { timeout: 60_000, intervals: [300] }).toBe(true);
  await page.locator('[data-act="name"]').fill('Tí');
  await page.locator('[data-act="profile-ok"]')[press]();
  await page.waitForFunction(() => window.__game!.ready(), null, { timeout: 60_000 });
  await expect(page.locator('[data-act="menu"]')).toBeVisible({ timeout: 60_000 });
}
const fsButton = (page: Page) => page.locator('[data-act="fullscreen"]');

test.use({ actionTimeout: 20_000 });

test.describe('điện thoại ngang (cảm ứng mô phỏng 844×390)', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('?fullscreen=1: chạm đầu xin toàn màn; thoát ra thì hiện nút ⛶ ≥ 44px, không đè nút khác, bấm không lỗi', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = collectErrors(page);
    await spyRequest(page);
    await openHub(page, '&fullscreen=1', 'tap');
    expect((await calls(page))[0]).toEqual({ navigationUI: 'hide' });

    // Chrome headless có thể vào toàn màn hoặc không. Nếu đã vào: thoát ra như người chơi vuốt thoát.
    const entered = await page.evaluate(async () => {
      if (!document.fullscreenElement) return false;
      await document.exitFullscreen();
      return true;
    });
    test.info().annotations.push({ type: 'headless vào được toàn màn', description: String(entered) });
    // sự kiện `fullscreenchange` đến sau khi exitFullscreen() xong → chờ có kiểm lại
    if (entered) await expect.poll(() => page.evaluate(() => sessionStorage.getItem('vku.fs.optout'))).toBe('1');

    await expect(fsButton(page)).toBeVisible();
    await expect(fsButton(page)).toHaveAttribute('aria-label', 'Toàn màn hình');
    await expect(fsButton(page)).toHaveText('⛶');
    const box = (await fsButton(page).boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x + box.width).toBeLessThanOrEqual(844);
    for (const sel of ['[data-act="wardrobe"]', '[data-act="room-decor"]', '[data-act="menu"]', '[data-testid="objective"]', '[data-testid="stick"]']) {
      const other = page.locator(sel);
      if (!(await other.count())) continue;
      const b = (await other.boundingBox())!;
      const overlap = !(b.x >= box.x + box.width || b.x + b.width <= box.x || b.y >= box.y + box.height || b.y + b.height <= box.y);
      expect(overlap, `nút ⛶ đè lên ${sel}`).toBe(false);
    }
    await page.screenshot({ path: `${SHOTS}/844x390.png` });

    const before = (await calls(page)).length;
    await fsButton(page).tap();
    await expect.poll(async () => (await calls(page)).length).toBeGreaterThan(before);
    if (entered) {
      await expect(fsButton(page)).toHaveCount(0);                     // đang toàn màn thì ẩn nút
      expect(await page.evaluate(() => sessionStorage.getItem('vku.fs.optout'))).toBeNull();
    }
    expect(errors).toEqual([]);
  });

  for (const [name, query] of [['không có ?fullscreen=1 (Playwright)', ''], ['?fullscreen=0', '&fullscreen=0']] as const) {
    test(`${name}: không xin toàn màn, không có nút ⛶`, async ({ page }) => {
      test.setTimeout(240_000);
      await spyRequest(page);
      await openHub(page, query, 'tap');
      await expect(fsButton(page)).toHaveCount(0);
      expect(await calls(page)).toEqual([]);
    });
  }
});

test.describe('laptop 1366×768 (không cảm ứng)', () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test('kể cả ?fullscreen=1: không có nút ⛶, bấm chuột không xin toàn màn', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = collectErrors(page);
    await spyRequest(page);
    await openHub(page, '&fullscreen=1', 'click');
    await expect(fsButton(page)).toHaveCount(0);
    expect(await calls(page)).toEqual([]);
    expect(errors).toEqual([]);
  });
});
