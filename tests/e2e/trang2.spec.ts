import { expect, test, type Page } from '@playwright/test';

async function playUntil(page: Page, gender: 'male' | 'female', target: string) {
  await page.waitForFunction(({ gender, target }) => {
    const game = window.__game;
    if (game?.state().step === target) return true;
    game?.botStep({ name: 'An', gender, optional: false });
    return false;
  }, { gender, target }, { timeout: 75_000, polling: 100 });
}

for (const [choice, gender] of [['draw', 'male'], ['fold', 'female']] as const) {
  test(`Trang 2 · nhánh ${choice}`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 960, height: 540 });
    await page.route('**/api/collect', (route) => route.fulfill({ status: 204 }));
    await page.goto(choice === 'draw' ? '/?play=1&day=d.g07.01' : '/?play=1&day=d.g07.01&step=q_m1_main_02.s09');
    await page.waitForFunction((gender) => {
      const game = window.__game;
      if (game?.state().mode === 'day') return true;
      game?.botStep({ name: 'An', gender, optional: false });
      return false;
    }, gender, { timeout: 75_000, polling: 100 });
    const dialogue = page.getByTestId('dialogue');
    if (choice === 'draw') await expect(dialogue).toContainText('chạy vào lẹ đi');

    await playUntil(page, gender, 'q_m1_main_02.s09');
    await page.locator(`[data-act="choice-${choice}"]`).click();
    await expect(dialogue).toContainText(choice === 'draw' ? 'đang vẽ tranh' : 'đang gấp giấy');
    if (choice === 'fold') {
      await playUntil(page, gender, 'q_m1_main_02.s10');
      await expect(page.getByText('Nói chuyện với Quân', { exact: true }).first()).toContainText('Nói chuyện với Quân');
      return;
    }
    await playUntil(page, gender, 'q_m1_main_02.s06');
    const game = page.getByRole('dialog', { name: 'Gấp thuyền giấy' });
    await game.getByRole('button', { name: 'Bắt đầu' }).click();
    for (let n = 0; n < 4; n++) await page.keyboard.press('Space');
    const option = game.getByRole('button', { name: /hết hè nhanh quá/ });
    await option.click();
    await page.keyboard.down('Space');
    try {
      await expect(game.locator('[data-result="complete"]')).toBeVisible({ timeout: 15_000 });
    } finally {
      await page.keyboard.up('Space');
    }
    await game.locator('[data-act="minigame-done"]').click();
    await playUntil(page, gender, 'q_m1_main_02.s07');
    await expect(page.getByTestId('boat-camera-frame')).toBeVisible();
    const drag = async (from: number, to: number) => {
      await page.mouse.move(from, 180);
      await page.mouse.down();
      await page.mouse.move(to, 180, { steps: 8 });
      await page.mouse.up();
    };
    const shutter = page.locator('[data-act="photo-start"]');
    const preview = page.getByTestId('photo-preview');
    await drag(200, 700);
    await shutter.click();
    await expect(preview.locator('[data-mark="false"]')).toContainText('Đủ năm chiếc thuyền');
    await expect(preview.getByRole('button', { name: 'Giữ ảnh này' })).toBeDisabled();
    await preview.getByRole('button', { name: 'Chụp lại' }).click();
    await drag(700, 200);
    await shutter.click();
    await expect(preview.locator('[data-mark="true"]')).toHaveText('● Đủ năm chiếc thuyền');
    await preview.getByRole('button', { name: 'Giữ ảnh này' }).click();
    await playUntil(page, gender, 'q_m1_main_02.s04');
    // Cuộc đua dùng minigame hiện có. Bỏ qua ván để kiểm đường nối tới lời hẹn.
    await page.getByRole('dialog', { name: /Đua thuyền/ }).getByRole('button', { name: 'Bỏ qua' }).click();
    await playUntil(page, gender, 'q_m1_main_02.s05');
    await page.waitForFunction((gender) => {
      if (document.querySelector('[data-testid="dialogue"]')?.textContent?.includes('Hẹn mai gặp lại mọi người')) return true;
      window.__game?.botStep({ name: 'An', gender, optional: false });
      return false;
    }, gender, { timeout: 75_000, polling: 100 });
  });
}
