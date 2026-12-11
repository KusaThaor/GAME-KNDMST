/**
 * Cuối game: khảo sát một trang, liên hệ tách riêng, thưởng chủ đề phòng; thoát giữa chừng / sau khi xong bản thử.
 * /api/* được giả lập bằng page.route; liên hệ KHÔNG được lọt vào localStorage.
 */
import { expect, test, type Page } from '@playwright/test';

const SLOT = '0123456789abcdef';
interface Seen { contact: Record<string, unknown>[]; feedback: Record<string, unknown>[] }

async function open(page: Page, mode: 'account' | 'guest', query = '&hub=1&done=4', demoDone = query.includes('done=4')): Promise<Seen> {
  const seen: Seen = { contact: [], feedback: [] };
  await page.addInitScript(([accountMode, slot]) => {
    if (!sessionStorage.getItem('e2e.init')) {
      sessionStorage.setItem('e2e.init', '1');
      localStorage.setItem('vku.identity', JSON.stringify(accountMode === 'account' ? { mode: 'account', slot, research: true } : { mode: 'guest' }));
    }
  }, [mode, SLOT]);
  const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route('**/api/collect', (route) => route.fulfill(json({ ok: true, accepted: 0, dropped: [] })));
  await page.route('**/api/auth', (route) => route.fulfill(json({ ok: true, session: mode === 'account' ? { slot: SLOT, research: true } : null })));
  await page.route('**/api/contact', (route) => { seen.contact.push(route.request().postDataJSON()); return route.fulfill(json({ ok: true, duplicate: false })); });
  await page.route('**/api/feedback', (route) => { seen.feedback.push(route.request().postDataJSON()); return route.fulfill(json({ ok: true })); });
  if (demoDone) {
    await page.route('**/src/lab/gameTools.ts*', async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace(/(const err = jumpToHub\(save, idx,[^\n]*\n)/, '$1save.public_demo_done = true;\n');
      await route.fulfill({ response, body });
    });
  }
  await page.goto(`/?play=1${query}`);
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  const continueButton = page.locator('[data-act="replay-continue"]');
  if (await continueButton.count()) await continueButton.click();
  return seen;
}

async function spaceUntil(page: Page, selector: string) {
  await expect.poll(async () => {
    if (await page.locator(selector).count()) return true;
    if (await page.locator('[data-testid="dialogue"], [data-testid="narrator-banner"], [data-testid="notice"]').count()) await page.keyboard.press('Space');
    return false;
  }, { timeout: 90_000, intervals: [300] }).toBe(true);
}

test.use({ viewport: { width: 1366, height: 768 } });

const pick = (page: Page, question: string, value: string) =>
  page.locator(`[data-testid="feedback"] [data-q="${question}"] label:has(input[value="${value}"])`).click();

async function endForm(page: Page, mode: 'account' | 'guest') {
  const seen = await open(page, mode);
  await spaceUntil(page, '[data-testid="feedback"]');
  return { seen, form: page.locator('[data-testid="feedback"]') };
}

for (const mode of ['account', 'guest'] as const) {
  test(`${mode}: chỉ notify bắt buộc; gửi liên hệ riêng một lần và không lưu trong phiếu`, async ({ page }) => {
    test.setTimeout(240_000);
    const { seen, form } = await endForm(page, mode);
    await expect(form.locator('input[name="email"]')).toHaveCount(0);
    await form.locator('[data-act="feedback-submit"]').click();
    await expect(form.locator('[data-testid="feedback-error"]')).toBeVisible();
    await pick(page, 'notify', 'yes');
    await form.locator('input[name="email"]').fill('khong-hop-le');
    await form.locator('[data-act="feedback-submit"]').click();
    await expect(form.locator('[data-testid="feedback-error"]')).toContainText('Email chưa đúng');
    await form.locator('input[name="email"]').fill('Ten.Ban@Gmail.com');
    await form.locator('input[name="zalo"]').fill('123');
    await form.locator('[data-act="feedback-submit"]').click();
    await expect(form.locator('[data-testid="feedback-error"]')).toContainText('Zalo chưa đúng');
    await form.locator('input[name="zalo"]').fill('0912 345 678');
    await form.locator('[data-act="feedback-submit"]').click();
    await expect(form.locator('[data-testid="feedback-error"]')).toContainText('tick đồng ý');
    expect(seen.contact).toEqual([]);
    expect(seen.feedback).toEqual([]);
    await form.locator('input[name="agree"]').check();
    await form.locator('[data-q="nostalgia10"] [data-score="4"]').click();
    await form.locator('[data-act="feedback-submit"]').click();
    await expect(form).toHaveCount(0);
    await expect(page.locator('[data-testid="thanks-letter"]')).toBeVisible();
    expect(seen.contact).toHaveLength(1);
    expect(seen.contact[0]).toMatchObject({ who: mode, email: 'ten.ban@gmail.com', zalo: '0912345678', agree: true, paid_packs: [] });
    expect(seen.feedback).toHaveLength(1);
    expect(seen.feedback[0]).toMatchObject({ stage: 'ab', who: mode, placement: 'demo_end', answers: { notify: 'yes', nostalgia10: 4 } });
    expect(JSON.stringify(seen.feedback)).not.toMatch(/@|0912/);
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    expect(stored).not.toMatch(/gmail\.com|0912345678/);

    await expect(page.locator('[data-testid="thanks-letter"] .g-envelope')).toBeVisible();
    await expect(page.locator('[data-testid="thanks-letter"] .g-letter-paper')).toBeVisible();
    await expect(page.locator('[data-testid="thanks-letter"]')).toContainText('Tiếp tục hành trình');
    await expect(page.locator('[data-testid="thanks-letter"]')).toContainText('Trang trí phòng → Chủ đề phòng → Phòng Trọ 2026');
    const state = await page.evaluate(() => (window.__game!.state() as { cosmetics?: { unlockedIds: string[]; roomDecor: { wallColor: string; accentFairyLights: boolean } } }).cosmetics);
    expect(state?.unlockedIds).toContain('dec_04');
    expect(state?.roomDecor).toMatchObject({ wallColor: '#3c425e', accentFairyLights: true });
    await page.locator('[data-act="letter-close"]').click();
    await expect(page.locator('[data-testid="thanks-letter"]')).toHaveCount(0);
  });

  test(`${mode}: nút đóng tinh tế lưu câu đầu thành stage a; dữ liệu liên hệ không gửi`, async ({ page }) => {
    test.setTimeout(240_000);
    const { seen, form } = await endForm(page, mode);
    await pick(page, 'notify', 'maybe');
    await form.locator('input[name="zalo"]').fill('0912345678');
    await form.locator('input[name="agree"]').check();
    await form.locator('[data-act="feedback-dismiss"]').click();
    await expect(form).toHaveCount(0);
    expect(seen.contact).toEqual([]);
    expect(seen.feedback).toHaveLength(1);
    expect(seen.feedback[0]).toMatchObject({ placement: 'demo_end', stage: 'a', trigger: 'end', who: mode, answers: { notify: 'maybe' } });
  });
}

test('khách: mất mạng khi gửi liên hệ → gửi khảo sát mà không kèm liên hệ', async ({ page }) => {
  test.setTimeout(240_000);
  const { seen, form } = await endForm(page, 'guest');
  let tries = 0;
  await page.route('**/api/contact', (route) => { tries++; return route.abort('internetdisconnected'); });
  await pick(page, 'notify', 'yes');
  await form.locator('input[name="zalo"]').fill('0912345678');
  await form.locator('input[name="agree"]').check();
  await form.locator('[data-act="feedback-submit"]').click();
  await expect(form.locator('[data-testid="feedback-error"]')).toContainText('Chưa gửi được');
  await expect.poll(() => tries).toBe(1);
  await form.locator('[data-act="contact-skip"]').click();
  await expect(form).toHaveCount(0);
  expect(seen.feedback).toHaveLength(1);
  expect(seen.feedback[0]).toMatchObject({ stage: 'ab', answers: { notify: 'yes' } });
});

test('khách: đóng khảo sát cuối, thoát từ Menu mở phiếu demo_end trigger menu', async ({ page }) => {
  test.setTimeout(240_000);
  const seen = await open(page, 'guest');
  await spaceUntil(page, '[data-testid="feedback"]');
  await page.locator('[data-act="feedback-dismiss"]').click();
  await page.keyboard.press('Escape');
  await page.locator('[data-act="menu-exit"]').click();
  const form = page.locator('[data-testid="feedback"]');
  await expect(form.locator('[data-act="feedback-cancel"]')).toBeVisible();
  await pick(page, 'notify', 'no');
  await Promise.all([
    page.waitForURL((url) => !url.searchParams.has('play'), { timeout: 15_000 }),
    form.locator('[data-act="feedback-submit"]').click(),
  ]);
  expect(seen.feedback.at(-1)).toMatchObject({ placement: 'demo_end', stage: 'ab', trigger: 'menu', who: 'guest' });
});

test('thoát giữa chừng gửi phiếu exit và giữ đúng bộ câu rút gọn', async ({ page }) => {
  test.setTimeout(240_000);
  const seen = await open(page, 'guest', '&hub=1&done=1');
  await expect.poll(() => page.evaluate(() => (window.__game!.state() as { mode: string | null }).mode), { timeout: 90_000 }).toBe('hub');
  await page.waitForTimeout(800);
  await page.keyboard.press('Escape');
  await page.locator('[data-act="menu-exit"]').click();
  const form = page.locator('[data-testid="feedback"]');
  await pick(page, 'notify', 'no');
  await expect(form.locator('textarea[name="stop_reason"]')).toBeVisible();
  await expect(form.locator('[data-q="pay_intent"]')).toHaveCount(0);
  await Promise.all([
    page.waitForURL((url) => !url.searchParams.has('play'), { timeout: 15_000 }),
    form.locator('[data-act="feedback-submit"]').click(),
  ]);
  expect(seen.feedback.at(-1)).toMatchObject({ placement: 'exit', stage: 'ab', trigger: 'menu' });
});

test('844×390: khảo sát một trang nằm trong màn, cuộn được, nút đủ cao', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 844, height: 390 });
  await open(page, 'account');
  await spaceUntil(page, '[data-testid="feedback"]');
  const card = page.locator('[data-testid="feedback"]');
  const bounds = (await card.boundingBox())!;
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(390.5);
  expect(await card.evaluate((element) => getComputedStyle(element).overflowY)).not.toBe('visible');
  const submit = page.locator('[data-act="feedback-submit"]');
  await submit.scrollIntoViewIfNeeded();
  expect((await submit.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
  await page.screenshot({ path: 'shots/survey_844x390.png' });
});
