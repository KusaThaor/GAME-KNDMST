/**
 * GDD Trang 1 v0.4 §12 / §15 ca 12–14: không còn thanh "Tự do di chuyển · Đi tiếp"; khi có thoại trong cảnh 3D,
 * giữ-kéo vùng cảnh xoay camera mà câu giữ nguyên (kể cả kéo về chỗ cũ), giữ tại chỗ rồi nhả không qua câu,
 * bấm đơn vùng cảnh qua đúng MỘT câu; hết câu cuối thì bước tự hiện kế tiếp (minigame s02) chạy luôn.
 */
import { expect, test, type Page } from '@playwright/test';
import { READ_NEXT, waitReadNext } from './helpers/readRule';

type St = {
  mode: string | null;
  day: string | null;
  step: string | null;
  camera: { yaw: number; pointerLocked: boolean } | null;
  ui: { dialogue: string | null; panel: string | null };
};

const state = (page: Page) => page.evaluate(() => window.__game!.state() as unknown as St);
const botStep = (page: Page) => page.evaluate(() => window.__game!.botStep({ name: 'Minh', gender: 'male' }));
/** Điểm trống trên vùng cảnh (không đè HUD/ô thoại): phải trúng thẳng canvas 3D. */
const SCENE = { x: 480, y: 200 };
const NO_BAR = '[data-testid="free"], [data-act="free-continue"]';

test.describe('thoại trong cảnh 3D: bấm đơn qua câu, giữ-kéo xoay', () => {
  test('d.g06.01 s01 → s01b (theo Đức) nối thẳng; tap / kéo / giữ trên vùng cảnh', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

    await page.route('**/api/collect', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }),
    );
    await page.setViewportSize({ width: 960, height: 540 });
    await page.goto('/?play=1');
    await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });

    // Bot đi qua Phòng 2026 → Trang 1 cho tới khi thoại s01 với Đức hiện (dừng bot ở đó)
    const labels: string[] = [];
    const t0 = Date.now();
    for (;;) {
      const s = await state(page);
      if (s.day === 'd.g06.01' && s.step === 'q_m1_main_01.s01' && s.ui.dialogue) break;
      expect(await page.locator(NO_BAR).count()).toBe(0);
      const lbl = await botStep(page);
      if (lbl !== 'wait' && lbl !== labels[labels.length - 1]) labels.push(lbl);
      if (Date.now() - t0 > 100_000) throw new Error(`Không tới được thoại s01 (${labels.join(' -> ')}): ${JSON.stringify(await state(page))}`);
      await page.waitForTimeout(70);
    }
    await page.waitForTimeout(400);
    expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName, SCENE)).toBe('CANVAS');

    const line0 = (await state(page)).ui.dialogue;
    const yaw0 = (await state(page)).camera!.yaw;

    // 1. Giữ-kéo rồi kéo về đúng chỗ cũ trước khi nhả: camera xoay, câu giữ nguyên (ca 13)
    await page.mouse.move(SCENE.x, SCENE.y);
    await page.mouse.down();
    await page.mouse.move(SCENE.x + 160, SCENE.y + 10, { steps: 12 });
    await page.mouse.move(SCENE.x, SCENE.y, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(500);
    expect((await state(page)).ui.dialogue).toBe(line0);
    await page.mouse.move(SCENE.x, SCENE.y);
    await page.mouse.down();
    await page.mouse.move(SCENE.x + 200, SCENE.y, { steps: 15 });
    await page.mouse.up();
    await expect.poll(async () => Math.abs((await state(page)).camera!.yaw - yaw0), { timeout: 5_000 }).toBeGreaterThan(0.05);
    expect((await state(page)).ui.dialogue).toBe(line0);

    // 2. Giữ tại chỗ quá 250 ms rồi nhả: không qua câu (ca 14)
    await page.mouse.move(SCENE.x, SCENE.y);
    await page.mouse.down();
    await page.waitForTimeout(500);
    await page.mouse.up();
    await page.waitForTimeout(400);
    expect((await state(page)).ui.dialogue).toBe(line0);

    // 3. Bấm đơn vùng cảnh: qua đúng MỘT câu, không xin khóa con trỏ (ca 13). Luật đọc: chờ "Tiếp" rồi mới bấm.
    await waitReadNext(page);
    await page.mouse.click(SCENE.x, SCENE.y);
    await expect.poll(async () => (await state(page)).ui.dialogue, { timeout: 5_000 }).not.toBe(line0);
    const line1 = (await state(page)).ui.dialogue;
    await page.waitForTimeout(400);
    expect((await state(page)).ui.dialogue).toBe(line1);
    expect((await state(page)).camera!.pointerLocked).toBe(false);

    // 4. Bấm đơn ô thoại cũng qua đúng một câu
    await waitReadNext(page);
    await page.locator('[data-testid="dialogue"]').click();
    await expect.poll(async () => (await state(page)).ui.dialogue, { timeout: 5_000 }).not.toBe(line1);

    // 5. Đọc hết bằng bấm vùng cảnh; hết câu cuối s01 thì s01a/s01b (theo Đức, đi lại được) tự hiện — không có thanh "Đi tiếp" (ca 12)
    await expect.poll(async () => {
      const s = await state(page);
      expect(await page.locator(NO_BAR).count()).toBe(0);
      if (s.step === 'q_m1_main_01.s01b') return true;
      if (s.ui.dialogue && (await page.locator(READ_NEXT).count())) await page.mouse.click(SCENE.x, SCENE.y);
      return false;
    }, { timeout: 90_000, intervals: [350] }).toBe(true);
    // B2: s01b là bước đi theo Đức — người chơi đi lại được (nút tròn/WASD), không có thanh "Đi tiếp"
    await expect(page.locator(NO_BAR)).toHaveCount(0);
    expect(errors).toEqual([]);
  });
});
