/**
 * Khảo sát 2 bước: kiểm hành vi từng loại câu qua trang xem riêng (?lab=survey, API giả) + hỏi lại khi quay lại (game thật).
 */
import { expect, test, type Page } from '@playwright/test';

type Log = { url: string; body: Record<string, unknown> }[];
const logOf = (page: Page) => page.evaluate(() => (window as unknown as { __survey: { log: Log } }).__survey.log);
/** Phiếu đủ hai phần (Phần A đã được gửi riêng lúc bấm Tiếp tục). */
const fullOf = async (page: Page) => (await logOf(page)).filter((e) => e.body.stage === 'ab');
const eventsOf = (page: Page) => page.evaluate(() => (window as unknown as { __survey: { events: string[] } }).__survey.events);
const continueIfPrompted = async (page: Page) => {
  const button = page.getByRole('button', { name: 'Chơi tiếp' });
  if (await button.count()) await button.click();
};
async function lab(page: Page, q: string) {
  await page.goto(`/?lab=survey&${q}`);
  await expect(page.locator('[data-testid="feedback"]')).toBeVisible();
  return page.locator('[data-testid="feedback"]');
}
const toStep2 = async (f: ReturnType<Page['locator']>, notify = 'no') => {
  // máy chủ Vite còn "nguội" có thể tải lại trang một lần (tối ưu dependency) → thử lại tới khi ô được chọn
  await expect(async () => {
    await f.locator(`[data-q="notify"] input[value="${notify}"]`).check({ force: true, timeout: 2000 });
  }).toPass({ timeout: 15000 });
  await f.locator('[data-act="feedback-next"]').click();
  await expect(f.locator('[data-q="nostalgia10"]')).toBeVisible();
};

test('thang 1–10: radiogroup, phím mũi tên đổi điểm, bắt buộc', async ({ page }) => {
  const f = await lab(page, 'set=end&who=guest');
  await toStep2(f);
  const group = f.locator('[data-q="nostalgia10"] [role="radiogroup"]');
  await expect(group.locator('[role="radio"]')).toHaveCount(10);
  await expect(group.getByRole('radio', { name: '3 trên 10' })).toBeVisible();
  await f.locator('[data-act="feedback-submit"]').click();                 // chưa chấm → lỗi, chưa gửi
  await expect(f.locator('[data-testid="feedback-error"]')).toBeVisible();
  expect(await fullOf(page)).toEqual([]);
  await group.locator('[data-score="2"]').click();
  await page.keyboard.press('ArrowRight');
  await expect(group.locator('[data-score="3"]')).toHaveAttribute('aria-checked', 'true');
  await group.locator('[data-score="10"]').click();
  await page.keyboard.press('ArrowRight');
  await expect(group.locator('[data-score="10"]')).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect(group.locator('[data-score="9"]')).toHaveAttribute('aria-checked', 'true');
  const rec = f.locator('[data-q="recommend"] [role="radiogroup"]');
  await expect(rec.locator('[role="radio"]')).toHaveCount(10);
  await rec.locator('[data-score="8"]').click();
  await f.locator('[data-act="feedback-submit"]').click();
  await expect.poll(async () => (await fullOf(page)).length).toBe(1);
  expect((await fullOf(page))[0].body).toMatchObject({ stage: 'ab', trigger: 'end', placement: 'demo_end', answers: { nostalgia10: 9, recommend: 8 } });
});

test('nhiều lựa chọn: tối đa 2, "Chưa có điểm nào" loại trừ các mục khác', async ({ page }) => {
  const f = await lab(page, 'set=end&who=guest');
  await toStep2(f);
  const box = (id: string) => f.locator(`[data-q="touching"] input[type="checkbox"]`).nth(['story', 'visual', 'hub', 'minigame', 'album', 'none'].indexOf(id));
  await box('story').check(); await box('visual').check();
  await expect(box('hub')).toBeDisabled();
  await expect(box('story')).toBeEnabled();
  await box('none').check();                                              // exclusive: xóa hai mục kia
  await expect(box('story')).not.toBeChecked(); await expect(box('visual')).not.toBeChecked();
  await expect(box('hub')).toBeEnabled();
  await box('hub').check();                                               // chọn mục khác: bỏ exclusive
  await expect(box('none')).not.toBeChecked();
  await expect(box('hub')).toBeChecked();
});

test('pay_intent = free_only ẩn "pack" và xóa đáp án; số tiền là input number', async ({ page }) => {
  const f = await lab(page, 'set=end&who=guest');
  await toStep2(f);
  await expect(f.locator('[data-q="pack"]')).toHaveCount(0);
  await f.locator('[data-q="pay_intent"] input[value="sure"]').check({ force: true });
  await expect(f.locator('[data-q="pack"]')).toBeVisible();
  await f.locator('[data-q="pack"] input[value="P2"]').check({ force: true });
  await f.locator('[data-q="pay_intent"] input[value="free_only"]').check({ force: true });
  await expect(f.locator('[data-q="pack"]')).toHaveCount(0);
  const num = f.locator('[data-q="price_ok"] input');
  await expect(num).toHaveAttribute('type', 'number'); await expect(num).toHaveAttribute('inputmode', 'numeric');
  await expect(num).toHaveAttribute('step', '1000');
  await num.fill('39000');
  await f.locator('[data-q="nostalgia10"] [data-score="5"]').click();
  await f.locator('[data-q="recommend"] [data-score="8"]').click();
  await f.locator('[data-act="feedback-submit"]').click();
  await expect.poll(async () => (await fullOf(page)).length).toBe(1);
  const a = (await fullOf(page))[0].body.answers as Record<string, unknown>;
  expect(a).toMatchObject({ pay_intent: 'free_only', price_ok: 39000, nostalgia10: 5 });
  expect(a).not.toHaveProperty('pack');
});

test('Bỏ qua ở Phần B: đúng một /api/feedback stage a, rồi coi như đã gửi', async ({ page }) => {
  const f = await lab(page, 'set=end&who=account');
  await toStep2(f, 'no');
  await f.locator('[data-act="feedback-back"]').click();                  // quay lại giữ đáp án
  await expect(f.locator('[data-q="notify"] input[value="no"]')).toBeChecked();
  await f.locator('[data-act="feedback-next"]').click();
  await f.locator('[data-act="feedback-skip"]').click();
  await expect.poll(async () => (await logOf(page)).length).toBe(1);
  expect((await logOf(page))[0].body).toMatchObject({ stage: 'a', answers: { notify: 'no' } });
  await expect.poll(() => eventsOf(page)).toEqual(['partA', 'partA', 'submitted']);
});

test('đóng tab ở Phần B: gửi Phần A một lần (fetch keepalive)', async ({ page }) => {
  const f = await lab(page, 'set=exit&who=guest');
  await toStep2(f, 'maybe');
  await page.evaluate(() => { window.dispatchEvent(new Event('pagehide')); window.dispatchEvent(new Event('pagehide')); });
  await expect.poll(async () => (await logOf(page)).filter((e) => e.url.includes('/api/feedback')).length).toBe(1);
  const b = (await logOf(page)).find((e) => e.url.includes('/api/feedback'))!;
  expect(b.body).toMatchObject({ stage: 'a', trigger: 'menu', placement: 'exit', answers: { notify: 'maybe' } });
});

test('phiếu hỏi lại: có dòng mở đầu, bộ exit, trigger return', async ({ page }) => {
  const f = await lab(page, 'set=return&who=guest');
  await expect(f.locator('[data-testid="feedback-intro"]')).toContainText('Trang 2');
  await expect(f.locator('[data-act="feedback-cancel"]')).toHaveCount(0);
  await toStep2(f);
  await expect(f.locator('textarea[name="stop_reason"]')).toBeVisible();
  await f.locator('[data-q="nostalgia10"] [data-score="1"]').click();
  await f.locator('[data-act="feedback-submit"]').click();
  await expect.poll(async () => (await fullOf(page)).length).toBe(1);
  expect((await fullOf(page))[0].body).toMatchObject({ placement: 'exit', trigger: 'return', stage: 'ab' });
});

test.describe('hỏi lại khi quay lại (game thật)', () => {
  test.setTimeout(180_000);
  test('hiện đúng một lần cho người chơi xong Trang 1 và vắng 40 phút; không thoát game', async ({ browser }) => {
    const seed = await browser.newContext();
    const p0 = await seed.newPage();
    await p0.addInitScript(() => { if (!sessionStorage.getItem('i')) { sessionStorage.setItem('i', '1'); localStorage.setItem('vku.identity', JSON.stringify({ mode: 'guest' })); } });
    await p0.route('**/api/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }));
    await p0.goto('/?play=1&hub=1&done=1');
    await p0.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
    await continueIfPrompted(p0);
    await expect.poll(() => p0.evaluate(() => (window.__game!.state() as { mode: string | null }).mode), { timeout: 90_000 }).toBe('hub');
    await p0.waitForTimeout(1500);
    const saveJson = await p0.evaluate(() => localStorage.getItem('htx.save')!);
    await seed.close();
    const save = JSON.parse(saveJson);
    save.flags['measure.last_seen_ms'] = Date.now() - 40 * 60_000;
    delete save.flags['feedback.return_asked'];

    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const feedback: Record<string, unknown>[] = [];
    await page.addInitScript(([s]) => { if (!sessionStorage.getItem('i')) { sessionStorage.setItem('i', '1'); localStorage.setItem('vku.identity', JSON.stringify({ mode: 'guest' })); localStorage.setItem('htx.save', s); } }, [JSON.stringify(save)]);
    await page.route('**/api/**', (r) => { if (r.request().url().includes('/api/feedback')) feedback.push(r.request().postDataJSON()); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); });
    await page.goto('/?play=1');
    await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
    await continueIfPrompted(page);
    const form = page.locator('[data-testid="feedback"]');
    await expect(form).toBeVisible({ timeout: 90_000 });
    await expect(form.locator('[data-testid="feedback-intro"]')).toContainText('Trang 1');
    await form.locator('[data-act="feedback-skip"]').click();               // bỏ qua ở bước 1: vẫn ở trong game
    await expect(form).toHaveCount(0);
    expect(new URL(page.url()).searchParams.get('play')).toBe('1');
    expect(feedback).toEqual([]);

    await page.reload();
    await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
    await expect.poll(() => page.evaluate(() => (window.__game!.state() as { mode: string | null }).mode), { timeout: 90_000 }).toBe('hub');
    await page.waitForTimeout(6000);
    await expect(form).toHaveCount(0);                                      // lần tải sau không hỏi lại
    await ctx.close();
  });
});

test('mở lại phiếu trong cùng tab (huỷ rồi Thoát lại, tải lại): dùng lại attempt_id, không thành phiếu thứ hai', async ({ page }) => {
  const f = await lab(page, 'set=exit&who=guest');
  await toStep2(f, 'yes');
  await expect.poll(async () => (await logOf(page)).length).toBe(1);
  const first = (await logOf(page))[0].body.attempt_id;
  await page.reload();
  await toStep2(page.locator('[data-testid="feedback"]'), 'no');
  await expect.poll(async () => (await logOf(page)).length).toBe(1);
  expect((await logOf(page))[0].body.attempt_id).toBe(first);
});
