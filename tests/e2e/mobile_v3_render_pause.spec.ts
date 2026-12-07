/**
 * Cảnh 3D ngừng vẽ khi bị che kín trên máy cảm ứng (Album, Tiệm, Tủ đồ, màn xem ảnh, màn nhắc xoay), vẽ tiếp ngay khi bỏ che,
 * và đổi cỡ lúc đang ngừng vẽ không để canvas trắng. Laptop: cảnh quanh bảng vẫn sống như cũ.
 * Cảm ứng ở đây là MÔ PHỎNG của Chrome, không phải máy thật.
 */
import { expect, test, type Page } from '@playwright/test';
import { openGame, untilFree } from './helpers/mobile';

const PHONE = { width: 844, height: 390 };
const frame = (page: Page) => page.evaluate(() => window.__game!.stats().frame);
/** Số lượt vẽ trong `ms` mili giây. */
const drawnIn = async (page: Page, ms = 400) => { const a = await frame(page); await page.waitForTimeout(ms); return (await frame(page)) - a; };
const expectStopped = (page: Page, where: string) => expect.poll(() => drawnIn(page), { message: `${where}: cảnh phải ngừng vẽ`, timeout: 10_000 }).toBe(0);
/** Chỉ cần chứng minh cảnh ĐÃ vẽ lại (không đo tốc độ): máy chậm/swiftshader chỉ vài khung mỗi giây nên poll tới khi có ít nhất một khung mới. */
const expectLive = (page: Page, where: string) => expect.poll(() => drawnIn(page, 500), { message: `${where}: cảnh phải đang vẽ`, timeout: 15_000 }).toBeGreaterThan(0);

/** Ảnh đang thấy trên canvas chính (giấu hết giao diện): độ lệch chuẩn độ sáng; canvas trắng/đen đều ≈ 0. */
async function canvasDetail(page: Page): Promise<number> {
  await page.addStyleTag({ content: '.hide-ui .g-ui { visibility: hidden !important; } .hide-ui .g-ui * { visibility: hidden !important; }' });
  await page.evaluate(() => document.documentElement.classList.add('hide-ui'));
  const png = (await page.screenshot()).toString('base64');
  await page.evaluate(() => document.documentElement.classList.remove('hide-ui'));
  return page.evaluate(async (b64) => {
    const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(160, 90), g = c.getContext('2d')!;
    g.drawImage(bmp, 0, 0, 160, 90);
    const d = g.getImageData(0, 0, 160, 90).data, l: number[] = [];
    for (let i = 0; i < d.length; i += 4) l.push(0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]);
    const m = l.reduce((a, b) => a + b, 0) / l.length;
    return Math.sqrt(l.reduce((a, b) => a + (b - m) ** 2, 0) / l.length);
  }, png);
}
const openPanel = (page: Page, p: string) => page.evaluate((n) => window.__game!.openPanel(n), p);
const closePanel = async (page: Page) => { await page.locator('[data-act="close"]').first().tap(); await expect.poll(() => page.evaluate(() => (window.__game!.state() as unknown as { ui: { panel: string | null } }).ui.panel)).toBeNull(); };

test.describe('điện thoại ngang (cảm ứng mô phỏng)', () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

  test('phòng 2026: Album, Tiệm, Tủ đồ → ngừng vẽ, đóng → vẽ ngay; đổi cỡ lúc ngừng không trắng canvas', async ({ page }) => {
    test.setTimeout(240_000);
    await openGame(page, '&hub=1&done=3');
    await untilFree(page, 'hub');
    await expectLive(page, 'phòng 2026');
    const before = await canvasDetail(page);
    expect(before).toBeGreaterThan(5);
    for (const p of ['album', 'shop', 'wardrobe']) {
      await openPanel(page, p);
      await expect(page.locator('[data-act="close"]').first()).toBeVisible();
      await expectStopped(page, p);
      expect(await canvasDetail(page), `${p}: hình cuối vẫn còn trên canvas`).toBeGreaterThan(before * 0.5);
      if (p === 'album') {
        for (const size of [{ width: 800, height: 300 }, { width: 667, height: 375 }, PHONE]) {
          await page.setViewportSize(size);
          await expect.poll(() => page.evaluate(() => { const c = document.querySelector('canvas')!; return `${c.clientWidth}x${c.clientHeight}`; })).toBe(`${size.width}x${size.height}`);
          await page.waitForTimeout(100);
          expect(await canvasDetail(page), `đổi cỡ ${size.width}×${size.height} khi đang ngừng vẽ`).toBeGreaterThan(before * 0.4);
        }
        await expectStopped(page, 'album sau khi đổi cỡ');
      }
      await closePanel(page);
      await expectLive(page, `đóng ${p}`);
    }
    // Những bảng phải giữ cảnh sống
    for (const p of ['room_decor', 'menu']) {
      await openPanel(page, p);
      await page.waitForTimeout(1000);
      await expectLive(page, p);
      await page.evaluate(() => document.querySelector<HTMLElement>('[data-act="close"], [data-act="resume"]')!.click());
    }
  });

  test('mở/đóng Tủ đồ 5 lần chỉ dùng thêm MỘT WebGL context, không chồng khung cũ trong bộ nhớ', async ({ page }) => {
    test.setTimeout(180_000);
    await page.addInitScript(() => {
      const w = window as unknown as { __gl: Set<unknown> };
      const orig = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, ...a: unknown[]) => unknown;
      w.__gl = new Set();
      (HTMLCanvasElement.prototype as unknown as { getContext: unknown }).getContext = function (this: HTMLCanvasElement, ...a: unknown[]) {
        const c = orig.apply(this, a);
        if (c && /webgl/.test(String(a[0]))) w.__gl.add(c);
        return c;
      };
    });
    await openGame(page, '&hub=1');
    await untilFree(page, 'hub');
    for (let i = 0; i < 5; i++) {
      await openPanel(page, 'wardrobe');
      await expect(page.locator('.g-wardrobe-stage canvas')).toBeVisible();
      await page.waitForTimeout(150);
      const size = await page.locator('.g-wardrobe-stage canvas').evaluate((c: HTMLCanvasElement) => Math.min(c.width, c.height));
      expect(size, `lần ${i + 1}: khung xem phải có cỡ thật`).toBeGreaterThan(100);
      await closePanel(page);
    }
    expect(await page.evaluate(() => (window as unknown as { __gl: Set<unknown> }).__gl.size)).toBe(2);
  });

  test('trong Ngày: màn xem ảnh → ngừng vẽ; chụp lại → vẽ ngay, canvas không trắng', async ({ page }) => {
    test.setTimeout(240_000);
    await openGame(page, '&day=d.g06.01');
    await untilFree(page, 'day');
    await page.locator('[data-act="camera-open"]').tap();
    await expect(page.locator('[data-testid="cam-frame"]')).toBeVisible();
    await page.waitForTimeout(800);
    await expectLive(page, 'khung ngắm');
    await page.locator('[data-act="cam-shutter"]').tap();
    await expect(page.locator('[data-testid="photo-review"]')).toBeVisible();
    await expectStopped(page, 'màn xem ảnh');
    expect(await canvasDetail(page), 'sau khi chụp, canvas vẫn còn cảnh').toBeGreaterThan(5);
    await page.locator('[data-act="cam-retake"]').tap();
    await expectLive(page, 'chụp lại');
  });

  test('màn nhắc xoay: dọc → ngừng vẽ, ngang → vẽ ngay', async ({ page }) => {
    test.setTimeout(180_000);
    await openGame(page, '&hub=1&rotategate=1');
    await untilFree(page, 'hub');
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.locator('[data-testid="rotate-gate"]')).toBeVisible();
    await expectStopped(page, 'màn nhắc xoay');
    await page.setViewportSize(PHONE);
    await expect(page.locator('[data-testid="rotate-gate"]')).toHaveCount(0);
    await expectLive(page, 'về ngang');
    expect(await canvasDetail(page)).toBeGreaterThan(5);
  });

  test('cầm dọc mà màn nhắc xoay KHÔNG hiện (bot kiểm thử) thì vẫn vẽ', async ({ page }) => {
    test.setTimeout(180_000);
    await openGame(page, '&hub=1');
    await untilFree(page, 'hub');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(1200);
    await expect(page.locator('[data-testid="rotate-gate"]')).toHaveCount(0);
    await expectLive(page, 'dọc, không có màn nhắc');
  });
});

test.describe('laptop 1366×768', () => {
  test.use({ viewport: { width: 1366, height: 768 } });
  test('mở Album, Tủ đồ: cảnh quanh bảng vẫn vẽ như cũ', async ({ page }) => {
    test.setTimeout(180_000);
    await openGame(page, '&hub=1&done=3', false);
    await untilFree(page, 'hub', false);
    for (const p of ['album', 'wardrobe']) {
      await openPanel(page, p);
      await page.waitForTimeout(1000);
      await expectLive(page, p);
      await page.locator('[data-act="close"]').first().click();
    }
  });
});
