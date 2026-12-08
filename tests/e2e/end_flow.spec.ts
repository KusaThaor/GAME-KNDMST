/**
 * Cuối game: màn kết bản thử → khảo sát 2 bước (Phần A có ô Email/Zalo cho tài khoản); thoát giữa chừng / sau khi xong bản thử.
 * /api/* được giả lập bằng page.route; liên hệ KHÔNG được lọt vào localStorage.
 */
import { expect, test, type Page } from '@playwright/test';

const SLOT = '0123456789abcdef';
interface Seen { contact: Record<string, unknown>[]; feedback: Record<string, unknown>[] }

async function open(page: Page, mode: 'account' | 'guest', query = '&hub=1&done=4', demoDone = query.includes('done=4')): Promise<Seen> {
  const seen: Seen = { contact: [], feedback: [] };
  await page.addInitScript(([m, slot]) => {
    if (!sessionStorage.getItem('e2e.init')) {
      sessionStorage.setItem('e2e.init', '1');
      localStorage.setItem('vku.identity', JSON.stringify(m === 'account' ? { mode: 'account', slot, research: true } : { mode: 'guest' }));
    }
  }, [mode, SLOT]);
  const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route('**/api/collect', (r) => r.fulfill(json({ ok: true, accepted: 0, dropped: [] })));
  await page.route('**/api/auth', (r) => r.fulfill(json({ ok: true, session: mode === 'account' ? { slot: SLOT, research: true } : null })));
  await page.route('**/api/contact', (r) => { seen.contact.push(r.request().postDataJSON()); return r.fulfill(json({ ok: true, duplicate: false })); });
  await page.route('**/api/feedback', (r) => { seen.feedback.push(r.request().postDataJSON()); return r.fulfill(json({ ok: true })); });
  if (demoDone) {
    // công cụ test không tự ghi "xong bản thử": vá gameTools để đánh dấu ngay sau khi dựng file lưu phòng 2026
    await page.route('**/src/lab/gameTools.ts*', async (r) => {
      const res = await r.fetch();
      const body = (await res.text()).replace(/(const err = jumpToHub\(save, idx,[^\n]*\n)/, '$1save.public_demo_done = true;\n');
      await r.fulfill({ response: res, body });
    });
  }
  await page.goto(`/?play=1${query}`);
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  return seen;
}
/** Bấm Space tới khi hết thoại (màn kết bản thử). */
async function spaceUntil(page: Page, sel: string) {
  await expect.poll(async () => {
    if (await page.locator(sel).count()) return true;
    if (await page.locator('[data-testid="dialogue"], [data-testid="narrator-banner"], [data-testid="notice"]').count()) await page.keyboard.press('Space');
    return false;
  }, { timeout: 90_000, intervals: [300] }).toBe(true);
}

test.use({ viewport: { width: 1366, height: 768 } });

const pick = (page: Page, q: string, v: string) => page.locator(`[data-testid="feedback"] [data-q="${q}"] label:has(input[value="${v}"])`).click();

test('tài khoản: màn kết → Phần A (email) → /api/contact → Phần B; phiếu không chứa email', async ({ page }) => {
  test.setTimeout(240_000);
  const seen = await open(page, 'account');
  await spaceUntil(page, '[data-testid="feedback"]');
  const form = page.locator('[data-testid="feedback"]');
  await expect(page.locator('[data-testid="contact"]')).toHaveCount(0);
  await expect(form.locator('input[name="contact"]')).toHaveCount(0);
  await form.locator('[data-act="feedback-next"]').click();                // chưa chọn → báo lỗi, chưa sang Phần B
  await expect(form.locator('[data-testid="feedback-error"]')).toBeVisible();
  await pick(page, 'notify', 'yes');
  await page.screenshot({ path: 'shots/survey_a_1366x768.png' });
  await form.locator('input[name="contact"]').fill('khong-hop-le');
  await form.locator('input[name="agree"]').check();
  await form.locator('[data-act="feedback-next"]').click();
  await expect(form.locator('[data-testid="feedback-error"]')).toBeVisible();
  expect(seen.contact).toEqual([]);
  await form.locator('input[name="contact"]').fill('Ten.Ban@Gmail.com');
  await form.locator('[data-act="feedback-next"]').click();
  await expect(form.locator('[data-q="nostalgia10"]')).toBeVisible();
  expect(seen.contact).toHaveLength(1);
  expect(seen.contact[0]).toMatchObject({ kind: 'email', value: 'ten.ban@gmail.com', agree: true, paid_packs: [] });
  expect(String(seen.contact[0].tmp)).toMatch(/^[0-9a-f-]{36}$/);
  expect(seen.feedback).toEqual([]);
  await page.screenshot({ path: 'shots/survey_b_1366x768.png' });
  await form.locator('[data-q="nostalgia10"] [data-score="4"]').click();
  await form.locator('textarea[name="improve"]').fill('Hay lắm');
  await form.locator('[data-act="feedback-submit"]').click();
  await expect(form).toHaveCount(0);
  expect(seen.feedback).toHaveLength(1);
  expect(seen.feedback[0]).toMatchObject({ placement: 'demo_end', stage: 'ab', trigger: 'end', who: 'account', survey_version: expect.any(String) });
  expect(seen.feedback[0].answers).toMatchObject({ notify: 'yes', nostalgia10: 4, improve: 'Hay lắm' });
  expect(JSON.stringify(seen.feedback[0])).not.toContain('@');
  expect(Object.keys(seen.feedback[0].answers as object)).not.toContain('contact');
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  expect(stored).not.toContain('gmail.com');
});

test('tài khoản: chọn Không → không có ô liên hệ; Bỏ qua ở Phần A không gửi gì', async ({ page }) => {
  test.setTimeout(240_000);
  const seen = await open(page, 'account');
  await spaceUntil(page, '[data-testid="feedback"]');
  const form = page.locator('[data-testid="feedback"]');
  await pick(page, 'notify', 'maybe');
  await expect(form.locator('input[name="contact"]')).toBeVisible();
  await form.locator('input[name="contact"]').fill('0912345678');
  await pick(page, 'notify', 'no');
  await expect(form.locator('input[name="contact"]')).toHaveCount(0);
  await pick(page, 'notify', 'yes');
  await expect(form.locator('input[name="contact"]')).toHaveValue('');
  await expect(form.locator('input[name="agree"]')).not.toBeChecked();
  await form.locator('[data-act="feedback-skip"]').click();
  await expect(form).toHaveCount(0);
  expect(seen.contact).toEqual([]);
  expect(seen.feedback).toEqual([]);
});

test('khách: chọn Có → chỉ có gợi ý tạo tài khoản, không ô nhập; Bỏ qua ở Phần B gửi đúng một phiếu stage a', async ({ page }) => {
  test.setTimeout(240_000);
  const seen = await open(page, 'guest');
  await spaceUntil(page, '[data-testid="feedback"]');
  const form = page.locator('[data-testid="feedback"]');
  await pick(page, 'notify', 'yes');
  await expect(form.locator('[data-testid="feedback-guest-hint"]')).toBeVisible();
  await expect(form.locator('input[name="contact"]')).toHaveCount(0);
  await form.locator('[data-act="feedback-next"]').click();
  await expect(form.locator('[data-q="nostalgia10"]')).toBeVisible();
  await form.locator('[data-act="feedback-skip"]').click();
  await expect(form).toHaveCount(0);
  expect(seen.contact).toEqual([]);
  expect(seen.feedback).toHaveLength(1);
  expect(seen.feedback[0]).toMatchObject({ placement: 'demo_end', stage: 'a', trigger: 'end', who: 'guest', answers: { notify: 'yes' } });

  // đã gửi phiếu demo_end → Thoát không hỏi lại
  await page.keyboard.press('Escape');
  await Promise.all([page.waitForURL((u) => !u.searchParams.has('play'), { timeout: 15_000 }), page.locator('[data-act="menu-exit"]').click()]);
  expect(seen.feedback).toHaveLength(1);
});

test('khách: Bỏ qua ở màn kết, rồi Thoát từ Menu mở phiếu demo_end (trigger menu) và gửi đủ hai phần', async ({ page }) => {
  test.setTimeout(240_000);
  const seen = await open(page, 'guest');
  await spaceUntil(page, '[data-testid="feedback"]');
  await page.locator('[data-act="feedback-skip"]').click();
  await page.keyboard.press('Escape');
  await page.locator('[data-act="menu-exit"]').click();
  const form = page.locator('[data-testid="feedback"]');
  await expect(form.locator('[data-act="feedback-cancel"]')).toBeVisible();
  await pick(page, 'notify', 'no');
  await form.locator('[data-act="feedback-next"]').click();
  await form.locator('[data-q="nostalgia10"] [data-score="3"]').click();
  await Promise.all([page.waitForURL((u) => !u.searchParams.has('play'), { timeout: 15_000 }), form.locator('[data-act="feedback-submit"]').click()]);
  expect(seen.feedback).toHaveLength(1);
  expect(seen.feedback[0]).toMatchObject({ placement: 'demo_end', stage: 'ab', trigger: 'menu', who: 'guest' });
});

test('thoát giữa chừng gửi phiếu exit (bộ rút gọn), không chặn khảo sát demo_end sau đó', async ({ page }) => {
  test.setTimeout(240_000);
  const seen = await open(page, 'guest', '&hub=1&done=1');
  await expect.poll(() => page.evaluate(() => (window.__game!.state() as { mode: string | null }).mode), { timeout: 90_000 }).toBe('hub');
  await page.waitForTimeout(800);
  await page.keyboard.press('Escape');
  await page.locator('[data-act="menu-exit"]').click();
  const form = page.locator('[data-testid="feedback"]');
  await pick(page, 'notify', 'no');
  await form.locator('[data-act="feedback-next"]').click();
  await expect(form.locator('textarea[name="stop_reason"]')).toBeVisible();
  await expect(form.locator('[data-q="pay_intent"]')).toHaveCount(0);
  await form.locator('[data-q="nostalgia10"] [data-score="2"]').click();
  await Promise.all([page.waitForURL((u) => !u.searchParams.has('play'), { timeout: 15_000 }), form.locator('[data-act="feedback-submit"]').click()]);
  expect(seen.feedback[0]).toMatchObject({ placement: 'exit', stage: 'ab', trigger: 'menu' });
});

test('844×390: khảo sát (hai bước) nằm trong màn, cuộn được, nút ≥ 44px', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 844, height: 390 });
  await open(page, 'account');
  await spaceUntil(page, '[data-testid="feedback"]');
  await page.waitForTimeout(600);
  const card = page.locator('[data-testid="feedback"]');
  const b = (await card.boundingBox())!;
  expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.y + b.height).toBeLessThanOrEqual(390.5);
  expect(await card.evaluate((e) => getComputedStyle(e).overflowY)).not.toBe('visible');
  for (const act of ['feedback-next', 'feedback-skip']) expect((await page.locator(`[data-act="${act}"]`).boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
  await page.screenshot({ path: 'shots/survey_844x390.png' });
});
