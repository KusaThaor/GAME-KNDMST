/**
 * Polish 29/11: lời dẫn (bấm hiện đủ → bấm đóng), thoại phòng 2026 không có model nửa người, Hộp Kỷ Vật một khung chú thích,
 * khung thoại to trên laptop, NPC nền trong Ngày ký ức có va chạm.
 */
import { expect, test, type Page } from '@playwright/test';
import { BG_NPC_ROSTER } from '../../src/config/backgroundNpcs';

const collectErrors = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
};
async function open(page: Page, query = '') {
  await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
  await page.goto(`/?play=1${query}`);
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
}
const narrator = (page: Page) => page.locator('[data-testid="narrator-banner"]');
const dialogue = (page: Page) => page.locator('[data-testid="dialogue"]');
/** Đẩy thoại tới khi thấy `want` (lời dẫn được để nguyên đang gõ). */
async function advanceUntil(page: Page, want: () => Promise<boolean>, maxMs = 60_000) {
  const t0 = Date.now();
  while (!(await want())) {
    if (Date.now() - t0 > maxMs) throw new Error('không tới được trạng thái mong đợi');
    if (await page.locator('[data-testid="dialogue"], [data-testid="narrator-banner"], [data-testid="notice"]').count()) await page.keyboard.press('Space');
    await page.waitForTimeout(250);
  }
}

/** Bot chơi từng thao tác (đi tới Đức, bấm E…) cho tới khi ô thoại hiện. */
async function botUntilDialogue(page: Page, maxMs = 120_000) {
  const t0 = Date.now();
  while (!(await dialogue(page).count())) {
    if (Date.now() - t0 > maxMs) throw new Error('bot không mở được thoại');
    await page.evaluate(() => { window.__game!.botStep({ name: 'Tí', optional: false }); });
    await page.waitForTimeout(200);
  }
}

/** Đưa một lời dẫn thử vào đúng kho UI đang chạy rồi đo: bấm 1 lần → đủ chữ và giữ nguyên; bấm lần 2 → đóng ngay. */
for (const input of ['click', 'Space', 'Enter'] as const) {
  test(`lời dẫn (${input}): lần 1 hiện đủ câu và dừng gõ, lần 2 đóng ngay`, async ({ page }) => {
    test.setTimeout(180_000);
    const errors = collectErrors(page);
    await page.setViewportSize({ width: 1366, height: 768 });
    await open(page);
    await expect(narrator(page).or(dialogue(page)).first()).toBeVisible({ timeout: 60_000 });
    await advanceUntil(page, async () => (await narrator(page).locator('.g-narrator-cursor').count()) > 0);
    const full = (await narrator(page).locator('.text').getAttribute('data-full-text'))!;
    const press = async () => { if (input === 'click') await page.mouse.click(683, 600); else await page.keyboard.press(input); };

    await press();
    await expect(narrator(page).locator('.g-narrator-cursor')).toHaveCount(0, { timeout: 1000 });
    expect(await narrator(page).locator('.text').innerText()).toBe(full);
    await page.waitForTimeout(400);                                   // lỗi cũ: nhịp gõ kế tiếp ghi đè, chữ tụt lại
    expect(await narrator(page).locator('.g-narrator-cursor').count()).toBe(0);
    expect(await narrator(page).locator('.text').innerText()).toBe(full);

    await press();
    await expect.poll(() => page.evaluate((t) => document.querySelector('[data-testid="narrator-banner"] .text')?.getAttribute('data-full-text') !== t, full), { timeout: 500, intervals: [30] }).toBe(true);
    expect(errors).toEqual([]);
  });
}

test('phòng 2026: thoại không có model nửa người; Hộp Kỷ Vật chỉ còn khung chú thích phía trên', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = collectErrors(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await open(page);
  await expect(narrator(page).or(dialogue(page)).first()).toBeVisible({ timeout: 60_000 });
  await advanceUntil(page, async () => (await page.locator('[data-act="name"]').count()) > 0 || (await dialogue(page).count()) > 0);
  if (await dialogue(page).count()) await expect(page.locator('.g-dlg-char-slot')).toHaveCount(0);
  await advanceUntil(page, async () => (await page.locator('[data-act="name"]').count()) > 0);
  await page.locator('[data-act="name"]').fill('Tí');
  await page.locator('[data-act="profile-ok"]').click();
  await expect.poll(() => page.evaluate(() => (window.__game!.state() as { mode: string }).mode)).toBe('hub');
  await page.waitForTimeout(800);
  // GDD Trang 1 v0.4 §3: đọc sổ đỏ trước, thùng mới mở theo chuỗi kể chuyện
  await page.evaluate(() => window.__game!.hubClick('itr.hub.notebook'));
  await advanceUntil(page, () => page.evaluate(() => { const g = window.__game!.state() as unknown as { active: string[]; ui: { panel: string | null } }; return g.active.includes('q_hub_pd_04.s01') && !g.ui.panel; }));
  await page.waitForTimeout(500);

  await page.evaluate(() => window.__game!.hubClick('itr.hub.memory_box'));
  const bar = page.locator('[data-testid="panel-box3d"]');
  await expect(bar).toBeVisible();
  await expect(narrator(page).or(dialogue(page)).first()).toBeVisible({ timeout: 20_000 });     // câu "lục đồ"
  await expect(page.locator('.g-dlg-char-slot')).toHaveCount(0);
  await expect(page.locator('[data-testid="box-item-card"], .g-box3d-card')).toHaveCount(0);
  await advanceUntil(page, async () => (await page.locator('[data-testid="dialogue"], [data-testid="narrator-banner"]').count()) === 0, 30_000);
  await expect(page.locator('[data-testid="box-hint"]')).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window.__game!.hubView() as { boxBlend: number }).boxBlend), { timeout: 15_000 }).toBe(1);

  const pt = (await page.evaluate(() => window.__game!.hubPoint('deco.scarf')))!;
  await page.mouse.move(pt.x, pt.y);
  const hover = page.locator('[data-testid="box-hover"]');
  await expect(hover).toBeVisible();
  await expect(hover.locator('.g-box3d-hover-name')).not.toBeEmpty();
  await expect(hover.locator('.g-box3d-hover-desc')).not.toBeEmpty();
  await expect(page.locator('[data-testid="box-hint"]')).toHaveCount(0);      // chú thích THAY dòng gợi ý
  await expect(page.locator('[data-testid="box-item-card"], .g-box3d-card')).toHaveCount(0);
  const barBox = (await bar.boundingBox())!;
  expect(barBox.y + barBox.height, 'thanh trên không lấn xuống giữa màn hình').toBeLessThan(768 * 0.3);
  await page.screenshot({ path: 'test-results/polish/hub-box-hover.png' });

  await page.mouse.click(pt.x, pt.y);                                          // lời dẫn tả món đồ rồi câu thoại
  await advanceUntil(page, async () => (await dialogue(page).count()) > 0, 30_000);
  await expect(page.locator('.g-dlg-char-slot')).toHaveCount(0);
  await page.waitForTimeout(700);                                              // chờ ô thoại hiện xong
  await page.screenshot({ path: 'test-results/polish/hub-box-dialogue.png' });
  expect(errors).toEqual([]);
});

for (const vp of [{ width: 1366, height: 768 }, { width: 1280, height: 720 }, { width: 1024, height: 640 }]) {
  test(`Ngày 1 ${vp.width}×${vp.height}: khung thoại to, model nửa người nằm gọn trong màn hình`, async ({ page }) => {
    test.setTimeout(240_000);
    const errors = collectErrors(page);
    await page.setViewportSize(vp);
    await open(page, '&day=d.g06.01');
    await botUntilDialogue(page);
    await page.waitForTimeout(900);
    const stack = (await page.locator('.g-dlg-stack').boundingBox())!;
    expect(stack.width).toBeGreaterThanOrEqual(Math.min(760, vp.width - 320) - 1);
    const text = await page.locator('[data-testid="dialogue"] .text').evaluate((e) => ({ size: parseFloat(getComputedStyle(e).fontSize), lh: parseFloat(getComputedStyle(e).lineHeight) }));
    expect(text.size).toBeGreaterThanOrEqual(20);
    expect(text.size).toBeLessThanOrEqual(21);
    expect(text.lh / text.size).toBeCloseTo(1.5, 1);
    const name = await page.locator('[data-testid="dialogue"] .g-dlg-name-oval').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    expect(name).toBeGreaterThanOrEqual(15);
    const slot = (await page.locator('.g-dlg-char-slot').boundingBox())!;
    expect(slot.x).toBeGreaterThanOrEqual(-1);
    expect(slot.x + slot.width).toBeLessThanOrEqual(vp.width + 1);
    expect(slot.width).toBeGreaterThanOrEqual(150);
    await page.screenshot({ path: `test-results/polish/day1-dialogue-${vp.width}.png` });
    expect(errors).toEqual([]);
  });
}

test('Ngày 1: người chơi đi thẳng vào NPC nền thì bị chặn', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await open(page, '&day=d.g06.01');
  type S = { mode: string | null; player: { x: number; z: number } | null; ui: { dialogue: string | null; narrator: string | null; titleCard: string | null } };
  const state = () => page.evaluate(() => window.__game!.state() as unknown as S);
  await expect.poll(async () => !!(await state()).player, { timeout: 90_000 }).toBe(true);
  // nói xong đoạn mở đầu để được đi lại tự do
  await botUntilDialogue(page);
  await advanceUntil(page, async () => { const u = (await state()).ui; return !u.dialogue && !u.narrator && !u.titleCard; }, 90_000);
  await page.waitForTimeout(800);

  // đứng phía nam bạn ở ghế đá gốc bàng, nhìn bắc, giữ W đi thẳng vào
  const target = BG_NPC_ROSTER.find((n) => n.id === 'bg_student_bang_1')!;
  await page.evaluate(([x, z]) => window.__game!.teleport(x, z + 1.8, Math.PI), [target.x, target.z] as const);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/polish/day1-npc-before.png' });
  let closest = Infinity;
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(150);
    const p = (await state()).player!;
    closest = Math.min(closest, Math.hypot(p.x - target.x, p.z - target.z));
  }
  await page.keyboard.up('KeyW');
  expect(closest, 'đã tới sát NPC').toBeLessThan(1.0);
  expect(closest, 'không đi xuyên').toBeGreaterThanOrEqual(0.6);
  await page.screenshot({ path: 'test-results/polish/day1-npc-bumped.png' });
  expect(errors).toEqual([]);
});
