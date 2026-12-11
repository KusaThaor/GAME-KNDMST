import { expect, test } from '@playwright/test';

test('dev review controls can skip the current dialogue line', async ({ page }) => {
  await page.goto('/?play=1&review=1');
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });

  const activeText = () => page.evaluate(() => {
    const ui = window.__game!.state() as unknown as { ui: { dialogue: string | null; narrator: string | null } };
    return ui.ui.dialogue ?? ui.ui.narrator;
  });
  await expect.poll(activeText, { timeout: 30_000 }).not.toBeNull();
  const before = await activeText();
  const skip = page.getByRole('button', { name: 'Bỏ qua thoại' });
  await expect(skip).toBeVisible();
  await skip.click();
  await expect.poll(activeText, { timeout: 10_000 }).not.toBe(before);
});
