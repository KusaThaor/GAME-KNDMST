/**
 * Bàn phím thật (page.keyboard): Space/Enter làm đúng việc của nút "đi tiếp" như click, Esc luôn mở được menu,
 * phím di chuyển không kẹt khi mở/đóng giao diện.
 */
import { expect, test, type Page } from '@playwright/test';

type St = { mode: string | null; flow: string; day: string | null; player: { x: number; z: number } | null; ui: { dialogue: string | null; panel: string | null } };
const state = (page: Page) => page.evaluate(() => window.__game!.state() as unknown as St);
const collectErrors = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
};
async function open(page: Page, query = '') {
  await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
  await page.goto(`/?play=1${query}`);
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
}
const text = (page: Page, testid: string) => page.locator(`[data-testid="${testid}"]`).textContent({ timeout: 1000 }).catch(() => null);

test.describe('bàn phím thật', () => {
  test('hub: Space/Enter chuyển thoại; Esc mở menu cả khi đang có thoại, menu mở thì Space không chuyển thoại bên dưới', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = collectErrors(page);
    await open(page);
    const dlg = page.locator('[data-testid="narrator-banner"] .text');
    await expect(dlg).toBeVisible({ timeout: 30_000 });
    // Lời dẫn mở đầu có 2 dòng (N-08, B10: độc thoại dời ra sau khi mở thùng): Space qua dòng 1, Enter qua dòng 2.
    // Chữ đang gõ thì lần bấm đầu chỉ hiện đủ câu (polish 29/11) → chờ gõ xong rồi mới bấm "đi tiếp".
    // Luật 500 ms: sau khi gõ xong còn chờ rồi mới hiện "Tiếp ▸" (data-testid=read-next); bấm trước đó bị bỏ.
    const typed = async () => {
      await expect(page.locator('.g-narrator-cursor')).toHaveCount(0, { timeout: 15_000 });
      await expect(page.getByTestId('read-next')).toBeVisible({ timeout: 5_000 });
    };
    await typed();
    const l1 = await dlg.textContent();
    await page.keyboard.press('Space');
    await expect(dlg).not.toHaveText(l1!);
    await typed();
    const l2 = await dlg.textContent();
    // Esc khi đang có thoại → menu
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-testid="panel-menu"]')).toBeVisible();
    await page.keyboard.press('Space');
    await page.waitForTimeout(300);
    await expect(dlg).toHaveText(l2!);                                       // menu đang mở: thoại bên dưới đứng yên
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-testid="panel-menu"]')).toHaveCount(0);
    await expect(page.getByTestId('read-next')).toBeVisible({ timeout: 5_000 });
    // Còn dòng sau dòng 2 (lời dẫn hồi trước có thêm câu): Enter từng dòng sau khi "Tiếp ▸" hiện, đến khi hết lời dẫn.
    for (let i = 0; i < 6 && (await dlg.count()) > 0; i++) {
      await expect(page.getByTestId('read-next')).toBeVisible({ timeout: 8_000 });
      await page.keyboard.press('Enter');                                      // Enter = đi tiếp (sang form tên, hết lời dẫn)
      await expect(page.getByTestId('read-next')).toHaveCount(0, { timeout: 2_000 }).catch(() => {});   // qua dòng: nhãn "Tiếp" tắt
    }
    await expect(dlg).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('màn kết Trang: Space đưa về phòng 2026 như bấm "Về phòng"; Enter qua thông báo ở phòng', async ({ page }) => {
    test.setTimeout(180_000);
    const errors = collectErrors(page);
    await open(page, '&day=d.g06.01&step=q_m1_main_01.s02');
    const t0 = Date.now();
    while (!(await page.locator('[data-testid="day-end"]').count())) {        // bot chơi tới màn kết Trang (không bấm nút ở đó)
      await page.evaluate(() => {
        // N-01: Trang 1 có trò thật — bot không chơi được nên chốt lượt đạt (botStep → passMinigame; màn luật không còn "Bỏ qua")
        window.__game!.botStep({ name: 'Tí', optional: false });
      });
      await page.waitForTimeout(60);
      if (Date.now() - t0 > 150_000) throw new Error('không tới màn kết Trang');
    }
    await page.keyboard.press('Space');
    await expect(page.locator('[data-testid="day-end"]')).toHaveCount(0, { timeout: 5000 });
    await expect.poll(async () => (await state(page)).mode, { timeout: 60_000 }).toBe('hub');
    const notice = page.locator('[data-testid="notice"]');
    await expect(notice).toBeVisible({ timeout: 30_000 });
    const n1 = await text(page, 'notice');
    await page.keyboard.press('Enter');
    await expect.poll(() => text(page, 'notice')).not.toBe(n1);
    expect(errors).toEqual([]);
  });

  test('phím đi không bị kẹt: giữ W, mở menu, thả W, đóng menu → đứng yên', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = collectErrors(page);
    await open(page, '&day=d.g06.01');
    const t0 = Date.now();
    for (;;) {                                                                 // qua thoại mở Trang
      const s = await state(page);
      if (s.mode === 'day' && !s.ui.dialogue && !s.ui.panel && (await page.evaluate(() => window.__game!.ready()))) break;
      await page.evaluate(() => { const g = window.__game!; const s = g.state() as { mode: string | null; ui: { dialogue: string | null } }; if (s.mode !== 'day' || s.ui.dialogue) g.botStep({ name: 'Tí' }); });
      await page.waitForTimeout(100);
      if (Date.now() - t0 > 90_000) throw new Error('không vào được Trang');
    }
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(300);
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-testid="panel-menu"]')).toBeVisible();
    await page.keyboard.up('KeyW');
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-testid="panel-menu"]')).toHaveCount(0);
    const a = (await state(page)).player!;
    await page.waitForTimeout(800);
    const b = (await state(page)).player!;
    expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(0.05);
    expect(errors).toEqual([]);
  });
});
