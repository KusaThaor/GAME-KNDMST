/**
 * Cài đặt "Chuyển động & camera": mở từ landing và menu tạm dừng, lưu/hủy/tải lại, tốc độ đi và độ nhạy xoay đo thật
 * (cùng một input, so khoảng đi và góc xoay), Thử điều khiển trả về đúng chỗ đứng + góc camera.
 * Mỗi cỡ màn là một ca riêng. Chuột phải kéo = xoay (kiểu camera mặc định).
 */
import { expect, test, type Page } from '@playwright/test';
import { expectCleanLayout, openGame, untilFree } from './helpers/mobile';

type St = { player: { x: number; z: number } | null; camera: { yaw: number } | null };
const st = (page: Page) => page.evaluate(() => window.__game!.state() as unknown as St);
const stored = (page: Page) => page.evaluate(() => localStorage.getItem('htx.motion'));
const val = (page: Page, f: 'speed' | 'look') => page.locator(`[data-testid="ms-${f}-val"]`).textContent();
const menu = (page: Page) => page.locator('[data-testid="panel-menu"]');
const panel = (page: Page) => page.locator('[data-testid="panel-motion"]');

async function openPanel(page: Page) {
  await page.evaluate(() => window.__game!.openPanel('menu'));
  await expect(menu(page)).toBeVisible();
  await menu(page).locator('[data-act="menu-motion"]').click();
  await expect(panel(page)).toBeVisible();
}
async function clickN(page: Page, act: string, n: number) { for (let i = 0; i < n; i++) await panel(page).locator(`[data-act="${act}"]`).click(); }
async function closeAll(page: Page) { await page.keyboard.press('Escape'); await expect(menu(page)).toHaveCount(0); }

/** Giữ W đúng `ms` rồi trả quãng đi được trên mặt phẳng. */
async function walkDistance(page: Page, ms = 1200) {
  const a = (await st(page)).player!;
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(ms);
  await page.keyboard.up('KeyW');
  const b = (await st(page)).player!;
  return Math.hypot(b.x - a.x, b.z - a.z);
}
/** Kéo chuột phải sang ngang `px` pixel, trả độ đổi yaw. */
async function dragYaw(page: Page, px = 240) {
  const y0 = (await st(page)).camera!.yaw;
  await page.mouse.move(600, 400);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(600 + px, 400, { steps: 8 });
  await page.mouse.up({ button: 'right' });
  return Math.abs((await st(page)).camera!.yaw - y0);
}

test.describe('laptop 1366×768', () => {
  test.use({ viewport: { width: 1366, height: 768 } });
  test.setTimeout(180_000);

  test('menu → thanh có tên, số %, −/+; Lưu rồi tải lại vẫn giữ; đo tốc độ và độ nhạy', async ({ page }) => {
    await openGame(page, '&day=d.g06.01', false);
    await untilFree(page, 'day', false);
    const base = await walkDistance(page);
    const baseYaw = await dragYaw(page);
    expect(base).toBeGreaterThan(1);
    expect(baseYaw).toBeGreaterThan(0.3);

    await openPanel(page);
    await expect(panel(page).getByText('Tốc độ di chuyển')).toBeVisible();
    await expect(panel(page).getByText('Độ nhạy xoay camera')).toBeVisible();
    await expect(panel(page).getByText(/nhảy|nhấp nhô/i)).toHaveCount(0);      // chỉ thanh có tác dụng
    expect(await val(page, 'speed')).toBe('100%');
    await clickN(page, 'speed-dec', 10); await clickN(page, 'look-dec', 15);
    expect(await val(page, 'speed')).toBe('50%'); expect(await val(page, 'look')).toBe('25%');
    await panel(page).locator('[data-act="motion-save"]').click();
    await expect(menu(page)).toBeVisible();
    expect(JSON.parse((await stored(page))!)).toEqual({ speed: 50, look: 25 });
    await closeAll(page);

    expect(await walkDistance(page)).toBeCloseTo(base * 0.5, 0);
    const slow = await walkDistance(page);
    expect(slow / base).toBeGreaterThan(0.38); expect(slow / base).toBeLessThan(0.62);
    const slowYaw = await dragYaw(page);
    expect(slowYaw / baseYaw).toBeGreaterThan(0.18); expect(slowYaw / baseYaw).toBeLessThan(0.33);

    await page.reload();
    await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
    await untilFree(page, 'day', false);
    await openPanel(page);
    expect(await val(page, 'speed')).toBe('50%'); expect(await val(page, 'look')).toBe('25%');
  });

  test('Hủy không đổi gì; save cũ (không có khóa) = 100%/100%', async ({ page }) => {
    await openGame(page, '&day=d.g06.01', false);
    await untilFree(page, 'day', false);
    expect(await stored(page)).toBeNull();
    const base = await walkDistance(page);
    await openPanel(page);
    await panel(page).locator('[data-act="preset-gentle"]').click();
    expect(await val(page, 'speed')).toBe('75%'); expect(await val(page, 'look')).toBe('50%');
    await panel(page).locator('[data-act="motion-cancel"]').click();
    await closeAll(page);
    expect(await stored(page)).toBeNull();
    const after = await walkDistance(page);
    expect(after / base).toBeGreaterThan(0.8); expect(after / base).toBeLessThan(1.2);
  });

  test('Thử điều khiển: đi và xoay thử, Xong thì về đúng chỗ + góc camera cũ, bảng mở lại với bản nháp', async ({ page }) => {
    await openGame(page, '&day=d.g06.01', false);
    await untilFree(page, 'day', false);
    const before = await st(page);
    await openPanel(page);
    await clickN(page, 'speed-inc', 5);
    await panel(page).locator('[data-act="motion-try"]').click();
    await expect(page.locator('[data-testid="motion-trial"]')).toBeVisible();
    await expect(panel(page)).toHaveCount(0);
    await walkDistance(page, 900); await dragYaw(page, 300);
    const moved = await st(page);
    expect(Math.hypot(moved.player!.x - before.player!.x, moved.player!.z - before.player!.z)).toBeGreaterThan(1);
    await page.locator('[data-act="motion-trial-end"]').click();
    await expect(panel(page)).toBeVisible();
    const after = await st(page);
    expect(Math.hypot(after.player!.x - before.player!.x, after.player!.z - before.player!.z)).toBeLessThan(0.15);
    expect(Math.abs(after.camera!.yaw - before.camera!.yaw)).toBeLessThan(0.02);
    expect(await val(page, 'speed')).toBe('125%');
    await panel(page).locator('[data-act="motion-cancel"]').click();
    expect(await stored(page)).toBeNull();
  });

  test('landing: chọn trước khi chơi, có hiệu lực khi vào game', async ({ page }) => {
    await page.goto('/');
    await page.locator('[data-testid="motion-link"]').first().click();
    await expect(page.locator('[data-testid="motion-form"]')).toBeVisible();
    await page.locator('[data-act="preset-gentle"]').click();
    await page.locator('[data-testid="motion-save"]').click();
    expect(JSON.parse((await stored(page))!)).toEqual({ speed: 75, look: 50 });
    await openGame(page, '&day=d.g06.01', false);
    await untilFree(page, 'day', false);
    await openPanel(page);
    expect(await val(page, 'speed')).toBe('75%');
  });
});

for (const size of [{ width: 640, height: 360 }, { width: 844, height: 390 }]) {
  test.describe(`cảm ứng ${size.width}×${size.height}`, () => {
    test.use({ viewport: size, hasTouch: true, isMobile: true });
    test.setTimeout(180_000);

    test('bảng gọn, vùng chạm ≥ 44px, nút −/+ dùng được bằng chạm', async ({ page }) => {
      await openGame(page, '&day=d.g06.01');
      await untilFree(page, 'day');
      await page.evaluate(() => window.__game!.openPanel('menu'));
      await menu(page).locator('[data-act="menu-motion"]').tap();
      await expect(panel(page)).toBeVisible();
      await expectCleanLayout(page, `motion ${size.width}`, '[data-testid="panel-motion"]');
      await panel(page).locator('[data-act="speed-dec"]').tap();
      await panel(page).locator('[data-act="look-inc"]').tap();
      expect(await val(page, 'speed')).toBe('95%'); expect(await val(page, 'look')).toBe('105%');
      await panel(page).locator('[data-act="motion-save"]').tap();
      expect(JSON.parse((await stored(page))!)).toEqual({ speed: 95, look: 105 });
    });
  });
}
