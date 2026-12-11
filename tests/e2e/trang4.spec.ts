import { expect, test } from '@playwright/test';

test('Trang 4: nghe hết thoại dưới mái rồi chờ mười giây mới thấy cầu vồng', async ({ page }) => {
  test.setTimeout(100_000);
  await page.route('**/api/collect', route => route.fulfill({ status: 204 }));
  await page.goto('/?play=1&day=d.g07.03&step=q_m1_main_05.s09');
  await page.waitForFunction(() => {
    if (window.__game?.ready() && window.__game.state().step === 'q_m1_main_05.s09') return true;
    window.__game?.botStep({ optional: false });
    return false;
  }, null, { timeout: 50_000 });
  const step = () => page.evaluate(() => window.__game!.state().step);
  await page.evaluate(() => window.__game!.teleportTo('itr.thcs.rain_shelter'));
  await expect.poll(step, { timeout: 20_000 }).toBe('q_m1_main_05.s10');
  await page.evaluate(() => window.__game!.teleportTo('NPC_A'));
  await page.keyboard.press('KeyE');
  const dialogue = page.getByTestId('dialogue');
  // Luật đọc (500 ms): mỗi câu hiện dần, phải chờ nhãn "Tiếp ▸" rồi mới bấm sang câu kế tiếp.
  await expect(dialogue).toContainText('Máy khô re');
  await expect(dialogue).toContainText('Tiếp ▸');
  await dialogue.click();
  await expect(dialogue).toContainText('Tấm hồi nãy đẹp');
  await expect(dialogue).toContainText('Tiếp ▸');
  const closed = Date.now();
  await dialogue.click();
  await expect(dialogue).toHaveCount(0);
  await expect.poll(step, { timeout: 16_000, intervals: [150] }).toBe('q_m1_main_05.s11');
  expect(Date.now() - closed).toBeGreaterThan(9_000);
});

for (const id of ['s05','s07']) {
  test('Trang 4 mở chân máy tại ' + id, async ({ page }) => {
    test.setTimeout(180_000);
    await page.goto('/?play=1&day=d.g07.03&step=q_m1_main_05.' + id);
    await page.waitForFunction(() => {
      if (document.querySelector('[data-act="cam-shutter"]')) return true;
      window.__game?.botStep({ optional: false });
      return false;
    }, null, { timeout: 55_000 });
    await expect(page.locator('[data-act="cam-mode-tripod"]')).toHaveAttribute('aria-pressed', 'true');
    await page.locator('[data-act="cam-shutter"]').click();
    await expect(page.locator('[data-act="cam-mode-tripod"]')).toHaveAttribute('data-state', 'placed');
    await page.locator('[data-act="cam-shutter"]').click();
    // Chỉ thay quãng chạy bằng dịch chuyển để tránh phụ thuộc FPS của GPU kiểm thử.
    await page.evaluate((first) => {
      if (first) window.__game!.teleport(-9.5, -5);
      else window.__game!.teleport(46.48, -27.32);
    }, id === 's05');
    const keep = page.locator('[data-act="cam-save"]');
    await expect(keep).toBeEnabled({ timeout: 125_000 });
    await keep.click();
    await expect(keep).toHaveCount(0);
    await page.waitForFunction((current) => {
      if (window.__game!.state().step !== 'q_m1_main_05.' + current) return true;
      window.__game!.botStep({ optional: false });
      return false;
    }, id, { timeout: 25_000 });

  });
}

test('Chơi lại Trang 4 về sân và xóa tiến trình về lượt mới', async ({ page }) => {
  await page.goto('/?play=1&day=d.g07.03&step=q_m1_main_05.s09');
  await page.waitForFunction(() => {
    if (window.__game?.ready() && window.__game.state().step === 'q_m1_main_05.s09') return true;
    window.__game?.botStep({ optional: false });
    return false;
  }, null, { timeout: 50_000 });
  const menu = page.locator('[data-act="menu"]');
  await menu.click();
  await page.locator('[data-act="restart-day"]').click();
  await expect.poll(() => page.evaluate(() => window.__game!.state().step)).toBe('q_m1_main_05.s01');
  await menu.click();
  const wipe = page.locator('[data-act="wipe"]');
  await wipe.click();
  await expect(wipe).toContainText('Bấm lần nữa');
  await wipe.click();
  await page.waitForURL('**/?play=1');
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('htx.save') ?? '{}'));
  expect(save.current?.memory_day_id).toBeNull();
  expect(save.days['d.g07.03']?.state).not.toBe('completed');
  expect(save.profile_done).toBe(false);
});

test('Từ gặp Đức ở sân tới dán ảnh cầu vồng và hoàn thành Trang 4', async ({ page }) => {
  test.setTimeout(210_000);
  await page.route('**/api/collect', route => route.fulfill({ status: 204 }));
  await page.goto('/?play=1&day=d.g07.03');
  await page.waitForFunction(() => {
    const game = window.__game;
    if ((game?.state().days as Record<string, string> | undefined)?.['d.g07.03'] === 'completed') return true;
    game?.botStep({ optional: false });
    return false;
  }, null, { timeout: 195_000, polling: 130 });
});
