/**
 * Test riêng: sau mỗi đoạn thoại, nhân vật điều khiển di chuyển được (WASD)
 * và bấm tương tác được với các nút HUD trước khi bấm "Đi tiếp" sang bước tiếp theo.
 */
import { expect, test, type Page } from '@playwright/test';

type St = {
  mode: string | null;
  day: string | null;
  step: string | null;
  player: { x: number; z: number } | null;
  camera: { mode: string } | null;
  ui: { dialogue: string | null; panel: string | null };
};

const state = (page: Page) => page.evaluate(() => window.__game!.state() as unknown as St);
const botStep = (page: Page) => page.evaluate(() => window.__game!.botStep({ name: 'Minh', gender: 'male' }));

test.describe('sau mỗi đoạn thoại: di chuyển & bấm nút tự do', () => {
  test('sau thoại s01 ở d.g06.01, nhân vật đi lại được và bấm được nút HUD trước khi Đi tiếp', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    await page.route('**/api/collect', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }),
    );
    await page.setViewportSize({ width: 960, height: 540 });
    await page.goto('/?play=1');
    await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });

    // Cho bot đi qua mở đầu Hub → vào Ngày 1 (d.g06.01) → nói chuyện xong s01 với NPC_A
    let sawS01Dialogue = false;
    const labels: string[] = [];
    const t0 = Date.now();
    for (;;) {
      const s = await state(page);
      if (s.day === 'd.g06.01' && s.step === 'q_m1_main_01.s01' && s.ui.dialogue) {
        sawS01Dialogue = true;
      }
      if (sawS01Dialogue && s.day === 'd.g06.01' && s.step === 'q_m1_main_01.s02') {
        const freeVisible = await page.locator('[data-testid="free"]').isVisible().catch(() => false);
        if (freeVisible) break;
      }
      const lbl = await botStep(page);
      if (lbl !== 'wait' && lbl !== labels[labels.length - 1]) labels.push(lbl);
      if (Date.now() - t0 > 90_000) {
        throw new Error(`Không tới được trạng thái tự do sau s01 (${labels.join(' -> ')}): ${JSON.stringify(await state(page))}`);
      }
      await page.waitForTimeout(70);
    }

    // 1. Không bị ép mở minigame s02 ngay lập tức
    await expect(page.locator('[data-testid="minigame"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="free"]')).toBeVisible();

    // 2. Nhân vật điều khiển di chuyển được bằng WASD
    const before = (await state(page)).player!;
    await page.keyboard.down('KeyW');
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(550);
    await page.keyboard.up('KeyW');
    await page.keyboard.up('KeyD');
    const after = (await state(page)).player!;
    const dist = Math.hypot(after.x - before.x, after.z - before.z);
    expect(dist).toBeGreaterThan(0.25);

    // 3. Tương tác được với các nút HUD (Sổ tay, đổi kiểu Camera)
    await page.locator('[data-act="journal"]').click();
    await expect(page.locator('[data-testid="panel-journal"]')).toBeVisible();
    await page.locator('[data-act="close"]').click();
    await expect(page.locator('[data-testid="panel-journal"]')).toHaveCount(0);

    await page.locator('[data-act="wardrobe"]').click();
    await expect(page.locator('[data-testid="panel-wardrobe"]')).toBeVisible();
    await page.locator('[data-act="close"]').click();
    await expect(page.locator('[data-testid="panel-wardrobe"]')).toHaveCount(0);

    // 4. Bấm "Đi tiếp" thì mới sang bước kế tiếp (s02: hiện intro_lines rồi vào minigame)
    await page.locator('[data-act="free-continue"]').click();
    await expect(page.locator('[data-testid="dialogue"]')).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press('Space');
    await expect(page.locator('[data-testid="minigame"]')).toBeVisible({ timeout: 15_000 });
    expect(errors).toEqual([]);
  });
});
