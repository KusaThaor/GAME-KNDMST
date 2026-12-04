/**
 * Cuối game: màn kết bản thử → bảng nhận tin (chỉ tài khoản) → khảo sát; thoát giữa chừng / sau khi xong bản thử.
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
  const yes = page.locator('[data-act="consent-yes"]');
  if (await yes.isVisible({ timeout: 8_000 }).catch(() => false)) await yes.click();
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

test('tài khoản: màn kết → bảng nhận tin → khảo sát; liên hệ không vào localStorage', async ({ page }) => {
  test.setTimeout(240_000);
  const seen = await open(page, 'account');
  await spaceUntil(page, '[data-testid="contact"]');
  const box = page.locator('[data-testid="contact"]');
  await expect(box).toContainText('Bạn muốn biết khi game ra bản chính thức?');
  await expect(box.locator('input[name="agree"]')).not.toBeChecked();
  await expect(box.locator('[data-act="contact-submit"]')).toBeDisabled();
  await page.screenshot({ path: 'shots/contact_1366x768.png' });

  await box.locator('input[name="contact"]').fill('khong-hop-le');
  await box.locator('input[name="agree"]').check();
  await box.locator('[data-act="contact-submit"]').click();
  await expect(box.locator('[data-testid="contact-error"]')).toBeVisible();
  expect(seen.contact).toEqual([]);

  await box.locator('[data-act="contact-kind-zalo"]').click();
  await box.locator('input[name="contact"]').fill('+84 912 345 678');
  await box.locator('[data-act="contact-submit"]').click();
  await expect(page.locator('[data-testid="feedback"]')).toBeVisible();
  expect(seen.contact).toHaveLength(1);
  expect(seen.contact[0]).toMatchObject({ kind: 'zalo', value: '0912345678', agree: true, paid_packs: [] });
  expect(String(seen.contact[0].tmp)).toMatch(/^[0-9a-f-]{36}$/);
  await expect(page.locator('[data-testid="contact"]')).toHaveCount(0);

  const form = page.locator('[data-testid="feedback"]');
  await expect(form.locator('select')).toHaveCount(4);
  await expect(form.locator('textarea[name="comment"]')).toBeVisible();    // research → có câu text
  await page.screenshot({ path: 'shots/survey_1366x768.png' });
  const sel = (name: string, v: string) => form.locator(`select[name="${name}"]`).selectOption(v);
  await sel('nostalgia', '4'); await sel('play_again', '5'); await sel('recommend', 'yes');
  await form.locator('select[name="favorite_page"]').selectOption({ index: 1 });
  await form.locator('textarea[name="comment"]').fill('Hay lắm, liên hệ 0912345678');
  await form.locator('button[type="submit"]').click();
  await expect(form).toHaveCount(0);
  expect(seen.feedback).toHaveLength(1);
  expect(seen.feedback[0]).toMatchObject({ placement: 'demo_end', who: 'account', survey_version: expect.any(String) });
  const ans = seen.feedback[0].answers as Record<string, unknown>;
  expect(ans).toMatchObject({ nostalgia: 4, play_again: 5, recommend: true });
  expect(String(ans.comment)).not.toContain('0912345678');

  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  expect(stored).not.toContain('0912345678');
  expect(stored).not.toContain('912345678');
});

test('tài khoản: Bỏ qua bảng nhận tin vẫn tới khảo sát, không gọi /api/contact', async ({ page }) => {
  test.setTimeout(240_000);
  const seen = await open(page, 'account');
  await spaceUntil(page, '[data-testid="contact"]');
  await page.locator('[data-act="contact-skip"]').click();
  await expect(page.locator('[data-testid="feedback"]')).toBeVisible();
  expect(seen.contact).toEqual([]);
});

test('khách: không có bảng nhận tin, khảo sát ẩn câu research_only; thoát sau khi xong bản thử tính là demo_end và không hỏi lại', async ({ page }) => {
  test.setTimeout(240_000);
  const seen = await open(page, 'guest');
  await spaceUntil(page, '[data-testid="feedback"]');
  await expect(page.locator('[data-testid="contact"]')).toHaveCount(0);
  await expect(page.locator('[data-testid="feedback"] textarea')).toHaveCount(0);
  await page.locator('[data-act="feedback-skip"]').click();            // bỏ qua ở màn kết

  await page.keyboard.press('Escape');
  await page.locator('[data-act="menu-exit"]').click();                // chưa gửi phiếu demo_end → hỏi, có nút quay lại
  const form = page.locator('[data-testid="feedback"]');
  await expect(form.locator('[data-act="feedback-cancel"]')).toBeVisible();
  await form.locator('select[name="nostalgia"]').selectOption('3');
  await form.locator('select[name="play_again"]').selectOption('3');
  await form.locator('select[name="favorite_page"]').selectOption({ index: 1 });
  await form.locator('select[name="recommend"]').selectOption('no');
  await Promise.all([page.waitForURL((u) => !u.searchParams.has('play'), { timeout: 15_000 }), form.locator('button[type="submit"]').click()]);
  expect(seen.feedback).toHaveLength(1);
  expect(seen.feedback[0]).toMatchObject({ placement: 'demo_end', who: 'guest' });
});

test('thoát giữa chừng gửi phiếu exit, không chặn khảo sát demo_end sau đó', async ({ page }) => {
  test.setTimeout(240_000);
  const seen = await open(page, 'guest', '&hub=1&done=1');
  await expect.poll(() => page.evaluate(() => (window.__game!.state() as { mode: string | null }).mode), { timeout: 90_000 }).toBe('hub');
  await page.waitForTimeout(800);
  await page.keyboard.press('Escape');
  await page.locator('[data-act="menu-exit"]').click();
  const form = page.locator('[data-testid="feedback"]');
  await form.locator('select[name="nostalgia"]').selectOption('2');
  await form.locator('select[name="play_again"]').selectOption('2');
  await form.locator('select[name="favorite_page"]').selectOption({ index: 1 });
  await form.locator('select[name="recommend"]').selectOption('yes');
  await Promise.all([page.waitForURL((u) => !u.searchParams.has('play'), { timeout: 15_000 }), form.locator('button[type="submit"]').click()]);
  expect(seen.feedback[0]).toMatchObject({ placement: 'exit' });
});

test('844×390: bảng nhận tin và khảo sát vừa màn, nút ≥ 44px', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 844, height: 390 });
  await open(page, 'account');
  await spaceUntil(page, '[data-testid="contact"]');
  await page.waitForTimeout(600);
  const fits = async (sel: string) => {
    const b = (await page.locator(sel).boundingBox())!;
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.y + b.height).toBeLessThanOrEqual(390.5);
  };
  await fits('[data-testid="contact"]');
  expect((await page.locator('[data-act="contact-skip"]').boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
  await page.screenshot({ path: 'shots/contact_844x390.png' });
  await page.locator('[data-act="contact-skip"]').click();
  await expect(page.locator('[data-testid="feedback"]')).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'shots/survey_844x390.png' });
  const sc = await page.locator('[data-testid="feedback"]').evaluate((e) => e.scrollHeight <= e.clientHeight + 1 || getComputedStyle(e).overflowY !== 'visible');
  expect(sc).toBe(true);
});
