/**
 * Luật đọc chung cho thoại / lời dẫn / suy nghĩ (src/game/readGate.ts; "lại chơi và fix" tr.9–12, 18):
 * chữ hiện dần → bấm lúc đang chạy chỉ hiện đủ → 500 ms bỏ mọi cú bấm (không xếp hàng) → hiện "Tiếp" → một lần bấm mới.
 * Mốc 499/500 ms kiểm ở tests/unit/readGate.test.ts bằng fake timer; ở đây kiểm đường nhập thật (chuột, chạm, Space, giữ phím).
 * Thoại thật: dùng bot đi tới câu đầu của Đức ở Trang 1 (một lần cho cả nhóm); lời dẫn / suy nghĩ đặt qua cầu nối giao diện.
 */
import { expect, test, type Page } from '@playwright/test';
import { waitReadNext } from './helpers/readRule';
import { CLEAR, exposeUi, setUi } from './helpers/uiState';
import { openGame } from './helpers/mobile';

const state = (page: Page) => page.evaluate(() => window.__game!.state() as unknown as { day: string | null; step: string | null; ui: { dialogue: string | null } });
const botStep = (page: Page) => page.evaluate(() => window.__game!.botStep({ name: 'Minh', gender: 'male' }));
const dlg = (page: Page) => page.locator('[data-testid="dialogue"]');
const SCENE = { x: 480, y: 200 };
const SHOT = 'C:/Users/Admin/Desktop/GAME/qa-1112/p5';
const restCount = (page: Page, sel: string) => page.locator(`${sel} .g-read-rest`).count();

test.describe('luật đọc: thoại trực tiếp (chuột / phím)', () => {
  test.describe.configure({ mode: 'serial' });
  let page: Page;
  test.beforeAll(async ({ browser }) => {
    test.setTimeout(180_000);
    page = await (await browser.newContext({ viewport: { width: 960, height: 540 } })).newPage();
    await exposeUi(page);
    await openGame(page, '', false);
    const t0 = Date.now();
    for (;;) {
      const s = await state(page);
      if (s.day === 'd.g06.01' && s.step === 'q_m1_main_01.s01' && s.ui.dialogue) break;
      await botStep(page);
      if (Date.now() - t0 > 120_000) throw new Error(`Không tới được thoại s01: ${JSON.stringify(await state(page))}`);
      await page.waitForTimeout(70);
    }
  });
  test.afterAll(async () => { await page.context().close(); });

  test('bấm lúc chữ đang chạy hiện đủ câu; bấm dồn trong 0,5 s không qua câu, không xếp hàng', async () => {
    const line0 = (await state(page)).ui.dialogue;
    await page.mouse.click(SCENE.x, SCENE.y);
    await expect.poll(() => restCount(page, '[data-testid="dialogue"]')).toBe(0);
    expect((await state(page)).ui.dialogue).toBe(line0);
    await expect(dlg(page).locator('.text')).toHaveAttribute('data-full-text', line0!);
    // bấm dồn: sáu cú bấm liền trong một nhịp trình duyệt, chắc chắn nằm trong 0,5 s kể từ lúc hiện đủ
    await page.evaluate(() => { for (let i = 0; i < 6; i++) document.querySelector<HTMLElement>('[data-testid="dialogue"]')!.click(); });
    expect((await state(page)).ui.dialogue).toBe(line0);
    await waitReadNext(page);
    await page.screenshot({ path: `${SHOT}/pc-thoai-co-tiep.png` });
    await page.waitForTimeout(300);                        // bấm dồn trước đó không được xếp hàng → vẫn đứng ở câu này
    expect((await state(page)).ui.dialogue).toBe(line0);
  });

  test('có "Tiếp" thì một lần bấm mới qua đúng một câu', async () => {
    const line0 = (await state(page)).ui.dialogue;
    await waitReadNext(page);
    await page.mouse.click(SCENE.x, SCENE.y);
    await expect.poll(async () => (await state(page)).ui.dialogue).not.toBe(line0);
    const line1 = (await state(page)).ui.dialogue;
    await page.waitForTimeout(300);
    expect((await state(page)).ui.dialogue).toBe(line1);
    expect(await page.locator('[data-testid="read-next"]').count(), 'khung mới: "Tiếp" phải biến mất rồi chờ lại').toBe(0);
  });

  test('Space: giữ phím không tính thành lần bấm mới', async () => {
    const before = (await state(page)).ui.dialogue;
    await page.keyboard.press('Space');                     // đang chạy chữ → chỉ hiện đủ
    await expect.poll(() => restCount(page, '[data-testid="dialogue"]')).toBe(0);
    expect((await state(page)).ui.dialogue).toBe(before);
    await waitReadNext(page);
    await page.keyboard.down('Space');                      // lần nhấn mới → qua một câu
    await expect.poll(async () => (await state(page)).ui.dialogue).not.toBe(before);
    const after = (await state(page)).ui.dialogue;
    for (let i = 0; i < 8; i++) { await page.keyboard.down('Space'); await page.waitForTimeout(80); }   // phím lặp (giữ) trong lúc khung mới đã hiện đủ
    await page.keyboard.up('Space');
    expect((await state(page)).ui.dialogue, 'giữ phím không qua thêm câu').toBe(after);
  });
});

test.describe('luật đọc: lời dẫn và suy nghĩ (đặt qua cầu nối giao diện)', () => {
  for (const [name, viewport, touch] of [['laptop', { width: 1280, height: 720 }, false], ['điện thoại ngang 844×390', { width: 844, height: 390 }, true]] as const) {
    test.describe(name, () => {
      test.use({ viewport, hasTouch: touch, isMobile: touch });
      const tap = (page: Page, sel: string) => (touch ? page.locator(sel).tap() : page.locator(sel).click());

      test('lời dẫn: chạm hiện đủ, sau 0,5 s hiện "Tiếp"', async ({ page }) => {
        test.setTimeout(120_000);
        await exposeUi(page);
        await openGame(page, '&hub=1&done=9', touch);
        const text = 'Buổi sáng hôm ấy nắng rất đẹp, tiếng trống trường vang lên từ phía sân và tất cả chúng tôi chạy ào vào lớp.';
        await setUi(page, { ...CLEAR, narrator: { text, channel: 'narrator' } });
        const banner = page.getByTestId('narrator-banner');
        await expect(banner).toBeVisible();
        expect(await restCount(page, '[data-testid="narrator-banner"]'), 'đang gõ chữ').toBeGreaterThan(0);
        const k = touch ? 'dt' : 'pc';
        await page.screenshot({ path: `${SHOT}/${k}-loi-dan-dang-chay.png` });
        await tap(page, '.g-narrator-screen-wrap');
        await expect.poll(() => restCount(page, '[data-testid="narrator-banner"]')).toBe(0);
        await page.screenshot({ path: `${SHOT}/${k}-loi-dan-du-chua-tiep.png` });   // chụp mất vài trăm ms: có thể đã sát mốc "Tiếp"
        await expect(page.locator('[data-testid="read-next"]')).toHaveText('Tiếp ▸');
        await page.screenshot({ path: `${SHOT}/${k}-loi-dan-co-tiep.png` });
      });

      test('suy nghĩ: popup như khi mở Hộp Kỷ Vật, cùng luật đọc', async ({ page }) => {
        test.setTimeout(120_000);
        await exposeUi(page);
        await openGame(page, '&hub=1&done=9', touch);
        await setUi(page, { ...CLEAR, mode: 'day', dialogue: { who: 'Minh', color: '#3a2c26', text: 'Mình có nên nói với cậu ấy không nhỉ?', thought: true, rigId: 'player1', grade: 6 } });
        const pop = page.locator('.g-thought-pop');
        await expect(pop).toBeVisible();
        await expect(pop.locator('.text')).toHaveAttribute('data-full-text', 'Mình có nên nói với cậu ấy không nhỉ?');
        await expect(pop.locator('.next')).toHaveText('Tiếp ▸', { timeout: 15_000 });
        expect(await page.locator('.g-dlg-stack').count(), 'không dùng khung thoại thường').toBe(0);
        const dir = SHOT;
        await page.screenshot({ path: `${dir}/${touch ? 'dt' : 'pc'}-suy-nghi-tiep.png` });
      });
    });
  }
});
