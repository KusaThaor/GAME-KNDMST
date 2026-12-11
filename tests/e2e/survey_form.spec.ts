/**
 * Khảo sát một trang: kiểm hành vi từng loại câu qua trang xem riêng (?lab=survey, API giả) + hỏi lại khi quay lại.
 */
import { expect, test, type Page } from '@playwright/test';

type Log = { url: string; body: Record<string, unknown> }[];
const logOf = (page: Page) => page.evaluate(() => (window as unknown as { __survey: { log: Log } }).__survey.log);
const fullOf = async (page: Page) => (await logOf(page)).filter((entry) => entry.body.stage === 'ab');
const eventsOf = (page: Page) => page.evaluate(() => (window as unknown as { __survey: { events: string[] } }).__survey.events);
const continueIfPrompted = async (page: Page) => {
  const button = page.getByRole('button', { name: 'Chơi tiếp' });
  if (await button.count()) await button.click();
};

async function lab(page: Page, query: string) {
  await page.goto(`/?lab=survey&${query}`);
  await expect(page.locator('[data-testid="feedback"]')).toBeVisible();
  return page.locator('[data-testid="feedback"]');
}

async function chooseNotify(form: ReturnType<Page['locator']>, value = 'no') {
  await expect(async () => {
    await form.locator(`[data-q="notify"] input[value="${value}"]`).check({ force: true, timeout: 2000 });
  }).toPass({ timeout: 15000 });
}

test('chỉ câu notify bắt buộc; nhãn và nội dung lựa chọn có typography riêng', async ({ page }) => {
  const form = await lab(page, 'set=end&who=guest');
  await form.locator('[data-act="feedback-submit"]').click();
  await expect(form.locator('[data-testid="feedback-error"]')).toBeVisible();
  expect(await logOf(page)).toEqual([]);

  await chooseNotify(form);
  await expect(form.locator('[data-q="notify"] legend')).toHaveCSS('font-weight', '700');
  await expect(form.locator('[data-q="notify"] .g-survey-req')).toHaveCSS('font-weight', '400');
  await expect(form.locator('[data-q="notify"] .g-survey-opt span').first()).toHaveCSS('font-weight', '400');
  const markRatio = await form.locator('[data-q="notify"] .g-survey-req').evaluate((mark) => {
    const status = parseFloat(getComputedStyle(mark).fontSize);
    const question = parseFloat(getComputedStyle(mark.parentElement!).fontSize);
    return status / question;
  });
  expect(markRatio).toBeCloseTo(0.85, 2);
  await form.locator('[data-act="feedback-submit"]').click();
  await expect.poll(async () => (await fullOf(page)).length).toBe(1);
  expect((await fullOf(page))[0].body).toMatchObject({ stage: 'ab', trigger: 'end', placement: 'demo_end', answers: { notify: 'no' } });
});

test('thang 1–10 hỗ trợ bàn phím, câu Phần B có thể bỏ trống', async ({ page }) => {
  const form = await lab(page, 'set=end&who=guest');
  await chooseNotify(form);
  const nostalgia = form.locator('[data-q="nostalgia10"] [role="radiogroup"]');
  await expect(nostalgia.locator('[role="radio"]')).toHaveCount(10);
  await nostalgia.locator('[data-score="2"]').click();
  await page.keyboard.press('ArrowRight');
  await expect(nostalgia.locator('[data-score="3"]')).toHaveAttribute('aria-checked', 'true');
  await nostalgia.locator('[data-score="10"]').click();
  await page.keyboard.press('ArrowRight');
  await expect(nostalgia.locator('[data-score="10"]')).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect(nostalgia.locator('[data-score="9"]')).toHaveAttribute('aria-checked', 'true');
  await form.locator('[data-act="feedback-submit"]').click();
  await expect.poll(async () => (await fullOf(page)).length).toBe(1);
  expect((await fullOf(page))[0].body).toMatchObject({ answers: { notify: 'no', nostalgia10: 9 } });
  expect((await fullOf(page))[0].body.answers).not.toHaveProperty('recommend');
});

test('nhiều lựa chọn có giới hạn; chọn free_only ẩn và xóa pack', async ({ page }) => {
  const form = await lab(page, 'set=end&who=guest');
  await chooseNotify(form);
  const box = (id: string) => form.locator('[data-q="touching"] input[type="checkbox"]').nth(['story', 'visual', 'hub', 'minigame', 'album', 'none'].indexOf(id));
  await box('story').check();
  await box('visual').check();
  await expect(box('hub')).toBeDisabled();
  await box('none').check();
  await expect(box('story')).not.toBeChecked();
  await expect(box('hub')).toBeEnabled();
  await form.locator('[data-q="pay_intent"] input[value="sure"]').check({ force: true });
  await expect(form.locator('[data-q="pack"]')).toBeVisible();
  await form.locator('[data-q="pack"] input[value="P2"]').check({ force: true });
  await form.locator('[data-q="pay_intent"] input[value="free_only"]').check({ force: true });
  await expect(form.locator('[data-q="pack"]')).toHaveCount(0);
  await form.locator('[data-q="price_ok"] input').fill('39000');
  await form.locator('[data-act="feedback-submit"]').click();
  await expect.poll(async () => (await fullOf(page)).length).toBe(1);
  const answers = (await fullOf(page))[0].body.answers as Record<string, unknown>;
  expect(answers).toMatchObject({ pay_intent: 'free_only', price_ok: 39000 });
  expect(answers).not.toHaveProperty('pack');
});

test('đóng bằng nút nhỏ lưu câu notify thành stage a, không hiện nút bỏ qua lộ liễu', async ({ page }) => {
  const form = await lab(page, 'set=end&who=account');
  await chooseNotify(form, 'maybe');
  await expect(form.locator('[data-act="feedback-skip"]')).toHaveCount(0);
  await form.locator('[data-act="feedback-dismiss"]').click();
  await expect(form).toHaveCount(0);
  await expect.poll(async () => (await logOf(page)).length).toBe(1);
  expect((await logOf(page))[0].body).toMatchObject({ stage: 'a', placement: 'demo_end', answers: { notify: 'maybe' } });
  expect(await eventsOf(page)).toEqual(['partA', 'submitted']);
});

test('đóng tab sau khi chọn notify chỉ gửi một phiếu stage a', async ({ page }) => {
  const form = await lab(page, 'set=exit&who=guest');
  await chooseNotify(form, 'maybe');
  await page.evaluate(() => { window.dispatchEvent(new Event('pagehide')); window.dispatchEvent(new Event('pagehide')); });
  await expect.poll(async () => (await logOf(page)).filter((entry) => entry.url.includes('/api/feedback')).length).toBe(1);
  expect((await logOf(page))[0].body).toMatchObject({ stage: 'a', trigger: 'menu', placement: 'exit', answers: { notify: 'maybe' } });
});

test('phiếu hỏi lại hiện trực tiếp, dùng bộ exit và trigger return', async ({ page }) => {
  const form = await lab(page, 'set=return&who=guest');
  await expect(form.locator('[data-testid="feedback-intro"]')).toContainText('Trang 2');
  await expect(form.locator('[data-act="feedback-cancel"]')).toHaveCount(0);
  await chooseNotify(form);
  await expect(form.locator('textarea[name="stop_reason"]')).toBeVisible();
  await form.locator('[data-act="feedback-submit"]').click();
  await expect.poll(async () => (await fullOf(page)).length).toBe(1);
  expect((await fullOf(page))[0].body).toMatchObject({ placement: 'exit', trigger: 'return', stage: 'ab', answers: { notify: 'no' } });
});

test.describe('hỏi lại khi quay lại (game thật)', () => {
  test.setTimeout(180_000);
  test('hiện một lần, đóng phiếu không làm thoát game', async ({ browser }) => {
    const seed = await browser.newContext();
    const firstPage = await seed.newPage();
    await firstPage.addInitScript(() => {
      if (!sessionStorage.getItem('i')) {
        sessionStorage.setItem('i', '1');
        localStorage.setItem('vku.identity', JSON.stringify({ mode: 'guest' }));
      }
    });
    await firstPage.route('**/api/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
    await firstPage.goto('/?play=1&hub=1&done=1');
    await firstPage.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
    await continueIfPrompted(firstPage);
    await expect.poll(() => firstPage.evaluate(() => (window.__game!.state() as { mode: string | null }).mode), { timeout: 90_000 }).toBe('hub');
    await firstPage.waitForTimeout(1500);
    const saveJson = await firstPage.evaluate(() => localStorage.getItem('htx.save')!);
    await seed.close();
    const save = JSON.parse(saveJson);
    save.flags['measure.last_seen_ms'] = Date.now() - 40 * 60_000;
    delete save.flags['feedback.return_asked'];

    const context = await browser.newContext();
    const page = await context.newPage();
    const feedback: Record<string, unknown>[] = [];
    await page.addInitScript(([serialized]) => {
      if (!sessionStorage.getItem('i')) {
        sessionStorage.setItem('i', '1');
        localStorage.setItem('vku.identity', JSON.stringify({ mode: 'guest' }));
        localStorage.setItem('htx.save', serialized);
      }
    }, [JSON.stringify(save)]);
    await page.route('**/api/**', (route) => {
      if (route.request().url().includes('/api/feedback')) feedback.push(route.request().postDataJSON());
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    });
    await page.goto('/?play=1');
    await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
    await continueIfPrompted(page);
    const form = page.locator('[data-testid="feedback"]');
    await expect(form).toBeVisible({ timeout: 90_000 });
    await expect(form.locator('[data-testid="feedback-intro"]')).toContainText('Trang 1');
    await form.locator('[data-act="feedback-dismiss"]').click();
    await expect(form).toHaveCount(0);
    expect(new URL(page.url()).searchParams.get('play')).toBe('1');
    expect(feedback).toEqual([]);
    await page.reload();
    await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
    await expect.poll(() => page.evaluate(() => (window.__game!.state() as { mode: string | null }).mode), { timeout: 90_000 }).toBe('hub');
    await page.waitForTimeout(6000);
    await expect(form).toHaveCount(0);
    await context.close();
  });
});

test('form 844×390 nằm gọn trong màn, cuộn được và nút đủ cao', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  const form = await lab(page, 'set=end&who=account');
  const card = page.locator('[data-testid="feedback"]');
  const bounds = (await card.boundingBox())!;
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(390.5);
  expect(await card.evaluate((element) => getComputedStyle(element).overflowY)).not.toBe('visible');
  await form.locator('[data-act="feedback-submit"]').scrollIntoViewIfNeeded();
  expect((await form.locator('[data-act="feedback-submit"]').boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
});
