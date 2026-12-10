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
