import { test, expect } from '@playwright/test';

test('duyệt từ HUB qua bốn Trang trong ô lưu riêng', async ({ page }) => {
  test.setTimeout(360000);
  const sent: string[] = [];
  page.on('request', r => { if (r.method() === 'POST' && /api\/(collect|progress)/.test(r.url())) sent.push(r.url()); });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto((process.env.REVIEW_PREVIEW ?? '') + '/?play=1&review=1');
  await page.getByRole('button', { name: 'Tắt duyệt nhanh' }).waitFor();
  const used = new Set<string>();
  let prev = '';
  for (let i = 0; i < 2400; i++) {
    const result = await page.evaluate(() => {
      const g = window.__game!;
      const state = g.state();
      const bar = [...document.querySelectorAll('button')].find(b => b.textContent === 'Tắt duyệt nhanh')!.parentElement!;
      const skip = bar.querySelectorAll('button')[1];
      if (skip) { skip.click(); return { action: skip.textContent, step: state.step, done: false }; }
      if (!state.public_demo_done) g.botStep({ name: 'Minh', optional: false });
      return { action: '', step: state.step, done: !!state.public_demo_done };
    });
    if (i % 180 === 179) console.log(result, await page.locator('body').innerText());
    if (prev !== String(result.step)) { prev = String(result.step); console.log(prev); }
    if (result.action) used.add(result.action);
    if (result.done) break;
    await page.waitForTimeout(85);
  }
  expect(await page.evaluate(() => Object.values(window.__game!.state().days as Record<string,string>))).toEqual(Array(4).fill('completed'));
  for (const action of ['Bỏ qua minigame','Bỏ qua chụp ảnh','Bỏ qua bước nhiệm vụ']) expect(used.has(action)).toBe(true);
  expect(sent).toEqual([]);
  await page.reload();
  await page.waitForFunction(() => window.__game?.state().public_demo_done === true);
  await page.getByRole('button', { name: 'Tắt duyệt nhanh' }).click();
  await page.waitForFunction(() => window.__game?.ready());
  expect(await page.evaluate(() => window.__game!.state().public_demo_done)).toBeFalsy();
});

test('chạm đôi nút bỏ qua không tắt chế độ duyệt và chỉ qua một bước', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/?play=1&review=1');
  await page.getByRole('button', { name: 'Tắt duyệt nhanh' }).waitFor();
  const skip = page.getByRole('button', { name: 'Bỏ qua bước nhiệm vụ' });
  for (let i = 0; i < 1500 && !(await skip.count()); i++) {
    await page.evaluate(() => window.__game!.botStep({ name: 'Minh', optional: false }));
    await page.waitForTimeout(85);
  }
  const step0 = await page.evaluate(() => window.__game!.state().step);
  await skip.dblclick({ delay: 10 });
  await page.waitForTimeout(2500);
  expect(page.url()).toContain('review=1');
  await expect(page.getByRole('button', { name: 'Tắt duyệt nhanh' })).toBeVisible();
  expect(await page.evaluate(() => window.__game!.state().step)).not.toBe(step0);
});
