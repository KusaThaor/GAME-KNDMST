/**
 * Màn nhắc xoay ngang: chỉ hiện trên máy cảm ứng đang cầm dọc; laptop không bao giờ thấy.
 * Playwright có navigator.webdriver nên gate tự tắt — muốn thử gate phải thêm ?rotategate=1.
 * Cảm ứng ở đây là MÔ PHỎNG của Chrome (hasTouch + isMobile), chưa phải điện thoại thật.
 */
import { expect, test, type Page } from '@playwright/test';

const PORTRAIT = { width: 390, height: 844 };
const LANDSCAPE = { width: 844, height: 390 };

const gate = (page: Page) => page.locator('[data-testid="rotate-gate"]');

/** Mở game và chờ giao diện sẵn sàng (để ca "không thấy gate" không đạt chỉ vì trang chưa kịp vẽ). */
async function open(page: Page, query = '') {
  await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
  await page.goto(`/?play=1${query}`);
  await expect(page.locator('.g-ui[data-ready="true"]')).toBeAttached({ timeout: 60_000 });
}

test.describe('máy cảm ứng (điện thoại mô phỏng)', () => {
  test.use({ viewport: PORTRAIT, hasTouch: true, isMobile: true });

  test('dọc thì hiện, xoay ngang thì gỡ khỏi trang, dọc lại thì hiện lại', async ({ page }) => {
    await open(page, '&rotategate=1');
    await expect(gate(page)).toBeVisible();
    await expect(gate(page)).toContainText('Xoay ngang điện thoại để tiếp tục hành trình');
    await expect(gate(page)).toContainText('Không xoay được? Hãy tắt Khóa xoay màn hình.');
    await page.screenshot({ path: 'shots/rotate-gate/doc.png' });

    await page.setViewportSize(LANDSCAPE);
    await expect(gate(page)).toHaveCount(0);

    await page.setViewportSize(PORTRAIT);
    await expect(gate(page)).toBeVisible();
  });

  test('phủ kín màn, nằm trên cả câu hỏi đồng ý, chạm không lọt xuống game', async ({ page }) => {
    await open(page, '&rotategate=1');
    await expect(page.locator('[data-act="consent-yes"]')).toBeAttached({ timeout: 30_000 });
    await expect(gate(page)).toBeVisible();
    // bốn góc và giữa màn đều trúng gate
    const covered = await page.evaluate(() => {
      const w = innerWidth, h = innerHeight;
      return [[2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3], [w / 2, h / 2]]
        .every(([x, y]) => !!document.elementFromPoint(x, y)?.closest('[data-testid="rotate-gate"]'));
    });
    expect(covered).toBe(true);
    // #app là nơi game nghe chạm: không được nhận gì từ gate
    await page.evaluate(() => {
      const w = window as unknown as { __leaked: string[] };
      w.__leaked = [];
      for (const type of ['pointerdown', 'touchstart', 'click']) document.getElementById('app')!.addEventListener(type, () => w.__leaked.push(type));
    });
    await page.touchscreen.tap(195, 600);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => (window as unknown as { __leaked: string[] }).__leaked)).toEqual([]);
  });

  test('đang gõ trong ô nhập chữ thì không hiện (bàn phím ảo làm đổi cỡ màn), gõ xong dọc thì hiện lại', async ({ page }) => {
    await page.setViewportSize(LANDSCAPE);
    await open(page, '&rotategate=1');
    await page.locator('[data-act="consent-yes"]').tap({ timeout: 30_000 });
    // ô tên hiện sau các câu mở đầu trong phòng → đọc qua bằng Space
    const name = page.locator('[data-act="name"]');
    await expect.poll(async () => {
      if (!(await name.count())) await page.keyboard.press('Space');
      return name.count();
    }, { timeout: 60_000, intervals: [300] }).toBe(1);
    // bảng hiện dần từ visibility:hidden — focus sớm quá thì trình duyệt tự bỏ focus, nên chờ hiện xong (opacity ghi thẳng = 1)
    await expect.poll(() => page.locator('[data-testid="profile"]').evaluate((el) => (el as HTMLElement).style.opacity)).toBe('1');
    await name.focus();
    await page.setViewportSize(PORTRAIT);
    await expect(name).toBeFocused();
    await page.waitForTimeout(300);
    await expect(gate(page)).toHaveCount(0);

    await name.blur();
    await expect(gate(page)).toBeVisible();
  });

  test('người chơi thật (giả navigator.webdriver = false): không cần tham số vẫn hiện; ?rotategate=0 tắt hẳn', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { configurable: true, get: () => false }));
    await open(page);
    await expect(gate(page)).toBeVisible();

    await open(page, '&rotategate=0');
    await page.waitForTimeout(300);
    await expect(gate(page)).toHaveCount(0);
  });

  test('bot kiểm thử (navigator.webdriver) không có rotategate → tự tắt', async ({ page }) => {
    await open(page);
    expect(await page.evaluate(() => navigator.webdriver)).toBe(true);
    await page.waitForTimeout(300);
    await expect(gate(page)).toHaveCount(0);
  });
});

test.describe('laptop không cảm ứng', () => {
  test.use({ viewport: { width: 1366, height: 768 }, hasTouch: false, isMobile: false });

  test('ép ?rotategate=1 vẫn không thấy, kể cả khi thu cửa sổ thành dọc', async ({ page }) => {
    await open(page, '&rotategate=1');
    await page.waitForTimeout(300);
    await expect(gate(page)).toHaveCount(0);
    await page.setViewportSize(PORTRAIT);
    await page.waitForTimeout(300);
    await expect(gate(page)).toHaveCount(0);
  });
});
