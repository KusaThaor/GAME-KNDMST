/**
 * Cuối game: màn kết bản thử → khảo sát 2 bước (Phần A có hai ô Email/Zalo cho cả tài khoản và khách); thoát giữa chừng / sau khi xong bản thử.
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

/** Mở màn kết và trả về form. */
async function endForm(page: Page, mode: 'account' | 'guest') {
  const seen = await open(page, mode);
  await spaceUntil(page, '[data-testid="feedback"]');
  return { seen, form: page.locator('[data-testid="feedback"]') };
}

for (const mode of ['account', 'guest'] as const) {
  test(`${mode}: chọn Có, nhập cả Email và Zalo → một /api/contact; Phần A lưu ngay; phiếu không chứa liên hệ`, async ({ page }) => {
    test.setTimeout(240_000);
    const { seen, form } = await endForm(page, mode);
    await expect(form.locator('input[name="email"]')).toHaveCount(0);
    await form.locator('[data-act="feedback-next"]').click();                // chưa chọn → báo lỗi, chưa sang Phần B
    await expect(form.locator('[data-testid="feedback-error"]')).toBeVisible();
    await pick(page, 'notify', 'yes');
    await expect(form.locator('input[name="agree"]')).not.toBeChecked();
    await form.locator('input[name="email"]').fill('khong-hop-le');
    await form.locator('[data-act="feedback-next"]').click();
    await expect(form.locator('[data-testid="feedback-error"]')).toContainText('Email chưa đúng');
    await form.locator('input[name="email"]').fill('Ten.Ban@Gmail.com');
    await form.locator('input[name="zalo"]').fill('123');
    await form.locator('[data-act="feedback-next"]').click();
    await expect(form.locator('[data-testid="feedback-error"]')).toContainText('Zalo chưa đúng');
    await form.locator('input[name="zalo"]').fill('0912 345 678');
    await form.locator('[data-act="feedback-next"]').click();                // chưa tick đồng ý
    await expect(form.locator('[data-testid="feedback-error"]')).toContainText('tick đồng ý');
    expect(seen.contact).toEqual([]);
    expect(seen.feedback).toEqual([]);
    await page.screenshot({ path: `shots/survey_a_${mode}_1366x768.png` });
    await form.locator('input[name="agree"]').check();
    await form.locator('[data-act="feedback-next"]').click();
    await expect(form.locator('[data-q="nostalgia10"]')).toBeVisible();
    expect(seen.contact).toHaveLength(1);
    expect(seen.contact[0]).toMatchObject({ who: mode, email: 'ten.ban@gmail.com', zalo: '0912345678', agree: true, paid_packs: [] });
    await expect.poll(() => seen.feedback.length).toBe(1);
    expect(seen.feedback[0]).toMatchObject({ stage: 'a', who: mode, answers: { notify: 'yes' } });
    await form.locator('[data-q="nostalgia10"] [data-score="4"]').click();
    await form.locator('[data-act="feedback-submit"]').click();
    await expect(form).toHaveCount(0);
    expect(seen.feedback).toHaveLength(2);
    expect(seen.feedback[1]).toMatchObject({ stage: 'ab', attempt_id: seen.feedback[0].attempt_id, answers: { notify: 'yes', nostalgia10: 4 } });
    expect(JSON.stringify(seen.feedback)).not.toMatch(/@|0912/);
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    expect(stored).not.toMatch(/gmail\.com|0912345678/);
  });

  test(`${mode}: chọn Có / Có thể mà để trống hai ô vẫn đi tiếp; Bỏ qua Phần B không mất Phần A`, async ({ page }) => {
    test.setTimeout(240_000);
    const { seen, form } = await endForm(page, mode);
    await pick(page, 'notify', mode === 'guest' ? 'maybe' : 'yes');
    await form.locator('[data-act="feedback-next"]').click();
    await expect(form.locator('[data-q="nostalgia10"]')).toBeVisible();
    await expect.poll(() => seen.feedback.length).toBe(1);
    await form.locator('[data-act="feedback-skip"]').click();
    await expect(form).toHaveCount(0);
    expect(seen.contact).toEqual([]);
    expect(seen.feedback).toHaveLength(1);
    expect(seen.feedback[0]).toMatchObject({ placement: 'demo_end', stage: 'a', trigger: 'end', who: mode });
  });

  test(`${mode}: chọn Không → ẩn và xóa hai ô cùng dấu tick; Bỏ qua ở Phần A không gửi gì`, async ({ page }) => {
    test.setTimeout(240_000);
    const { seen, form } = await endForm(page, mode);
    await pick(page, 'notify', 'maybe');
    await form.locator('input[name="email"]').fill('a@b.vn');
    await form.locator('input[name="zalo"]').fill('0912345678');
    await form.locator('input[name="agree"]').check();
    await pick(page, 'notify', 'no');
    await expect(form.locator('input[name="email"], input[name="zalo"], input[name="agree"]')).toHaveCount(0);
    await pick(page, 'notify', 'yes');
    await expect(form.locator('input[name="email"]')).toHaveValue('');
    await expect(form.locator('input[name="zalo"]')).toHaveValue('');
    await expect(form.locator('input[name="agree"]')).not.toBeChecked();
    await form.locator('[data-act="feedback-skip"]').click();
    await expect(form).toHaveCount(0);
    expect(seen.contact).toEqual([]);
    expect(seen.feedback).toEqual([]);
  });
}

test('khách: mất mạng khi gửi liên hệ → thử lại được, hoặc tiếp tục mà không gửi', async ({ page }) => {
  test.setTimeout(240_000);
  const { seen, form } = await endForm(page, 'guest');
  let tries = 0;
  await page.route('**/api/contact', (r) => { tries++; return r.abort('internetdisconnected'); });
  await pick(page, 'notify', 'yes');
  await form.locator('input[name="zalo"]').fill('0912345678');
  await form.locator('input[name="agree"]').check();
  await form.locator('[data-act="feedback-next"]').click();
  await expect(form.locator('[data-testid="feedback-error"]')).toContainText('Chưa gửi được');
  await form.locator('[data-act="feedback-next"]').click();                // thử lại
  await expect.poll(() => tries).toBe(2);
  await form.locator('[data-act="contact-skip"]').click();
  await expect(form.locator('[data-q="nostalgia10"]')).toBeVisible();
  await expect.poll(() => seen.feedback.length).toBe(1);
  expect(seen.feedback[0]).toMatchObject({ stage: 'a', answers: { notify: 'yes' } });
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
  expect(seen.feedback.map((f) => f.stage)).toEqual(['a', 'ab']);
  expect(seen.feedback[1]).toMatchObject({ placement: 'demo_end', stage: 'ab', trigger: 'menu', who: 'guest' });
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
  expect(seen.feedback.at(-1)).toMatchObject({ placement: 'exit', stage: 'ab', trigger: 'menu' });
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
