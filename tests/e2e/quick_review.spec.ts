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

test('chạm đôi nút bỏ qua không tắt chế độ duyệt, không nhảy bước, không tự chọn phương án', async ({ page }) => {
  test.setTimeout(900_000);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/?play=1&review=1');
  const toggle = page.getByRole('button', { name: 'Tắt duyệt nhanh' });
  await toggle.waitFor();
  const st = () => page.evaluate(() => {
    const s = window.__game!.state() as any;
    return { step: s.step as string | null, talking: !!(s.ui.dialogue || s.ui.narrator), wish: s.flags['m1.wish'] as string | undefined };
  });
  // Bot chơi, bấm nút bỏ qua (click DOM) cho tới khi gặp đúng nút cần chạm đôi.
  const runUntil = async (label: string) => {
    const target = page.getByRole('button', { name: label });
    for (let i = 0; i < 3000; i++) {
      if (await target.count()) return target;
      await page.evaluate(() => {
        const bar = [...document.querySelectorAll('button')].find(b => b.textContent === 'Tắt duyệt nhanh')?.parentElement;
        const skip = bar?.querySelectorAll('button')[1];
        if (skip) skip.click(); else window.__game!.botStep({ name: 'Minh', optional: false });
      });
      await page.waitForTimeout(85);
    }
    throw new Error('không gặp nút ' + label);
  };
  const succOf = (id: string) => page.evaluate(async (id) => {
    const path = '/src/content/pack.ts';
    const { CONTENT } = await import(/* @vite-ignore */ path);
    for (const q of CONTENT.quests) { const i = q.steps.findIndex((s: any) => s.id === id); if (i >= 0) return (q.steps[i + 1]?.id ?? null) as string | null; }
    return null;
  }, id);

  for (const label of ['Bỏ qua bước nhiệm vụ', 'Bỏ qua chụp ảnh']) {
    const skip = await runUntil(label);
    const step0 = (await st()).step!;
    const next = await succOf(step0);
    await skip.dblclick({ delay: 10 });
    await expect(toggle).toBeVisible();
    expect(page.url()).toContain('review=1');
    // Đọc hết thoại sau khi bỏ qua; bước đầu tiên khác step0 phải đúng là bước kế tiếp.
    await expect.poll(async () => {
      const s = await st();
      if (s.step === step0) await page.evaluate(() => window.__game!.botStep({ name: 'Minh', optional: false }));
      return s.step !== step0;
    }, { timeout: 60_000, intervals: [200] }).toBe(true);
    if (next) expect((await st()).step).toBe(next);
  }

  // Minigame có lựa chọn: chạm đôi chỉ mở hàng phương án, chưa chọn gì.
  const choice = page.getByRole('button', { name: 'Mình buồn vì hết hè nhanh quá.' });
  for (let n = 0; n < 12; n++) {
    const skip = await runUntil('Bỏ qua minigame');
    await skip.dblclick({ delay: 10 });
    await page.waitForTimeout(600);
    expect(page.url()).toContain('review=1');
    if (await choice.count()) break;
  }
  await expect(choice).toBeVisible();
  expect((await st()).wish).toBeUndefined();
  await choice.click();
  await expect.poll(async () => (await st()).wish).toBe('fun');
});
