import { expect, test, type Page } from '@playwright/test';

async function playUntil(page: Page, step: string) {
  await page.waitForFunction((id) => {
    const game = window.__game;
    if (game?.state().step === `q_m1_main_03.${id}`) return true;
    game?.botStep({ optional: false });
    return false;
  }, step, { timeout: 70_000, polling: 110 });
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/collect', (route) => route.fulfill({ status: 204 }));
});

test('Trang 3 từ sân trường đến ảnh biển và kết Trang', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 960, height: 540 });
  await page.goto('/?play=1&day=d.g07.02');
  const dialogue = page.getByTestId('dialogue');
  const bubbleIds = () => page.evaluate(() => {
    const world = window.__game?.world();
    return (world?.talkBubbles as { id: string }[] | undefined)?.map(({ id }) => id);
  });

  await playUntil(page, 's01');
  await expect.poll(bubbleIds, { timeout: 25_000 }).toEqual(['NPC_D']);
  await playUntil(page, 's08');
  await expect.poll(bubbleIds, { timeout: 25_000 }).toEqual(['NPC_B']);
  await playUntil(page, 's09');
  await expect.poll(bubbleIds, { timeout: 25_000 }).toEqual(['NPC_A']);
  await playUntil(page, 's10');
  // Luật chọn: nút chọn chỉ nhận sau 500 ms kể từ lúc hiện (readGate.ts), nên chờ trước khi bấm.
  await expect(page.locator('[data-act="choice-ask_where"]')).toBeVisible();
  await page.waitForTimeout(600);
  await page.locator('[data-act="choice-ask_where"]').click();
  await expect(dialogue).toContainText('tớ với Đức nghe đồn');

  await playUntil(page, 's04');
  const build = page.getByRole('dialog', { name: 'Dựng Căn cứ' });
  await page.waitForFunction(() => {
    if (document.querySelector('[data-act="minigame-done"]')?.textContent?.includes('Bắt đầu')) return true;
    window.__game?.botStep({ optional: false });
    return false;
  });
  await build.getByRole('button', { name: 'Bắt đầu' }).click();
  await expect(page.getByTestId('mg-base-build')).toBeVisible();
  for (let position = 1; position <= 6; position++) await page.keyboard.press(String(position));
  await expect(build.locator('[data-result="complete"]')).toBeVisible();
  await build.locator('[data-act="minigame-done"]').click();

  await playUntil(page, 's05');
  const rules = page.getByRole('dialog', { name: 'Luật Căn cứ' });
  await rules.getByRole('button', { name: 'Bắt đầu' }).click();
  for (const tail of ['của người khác.', 'thì tự giác mua thêm!', 'thì dọn chỗ ngồi.', 'mọi người không được cãi nhau nha.', 'phải có đủ người.']) {
    await rules.getByRole('button', { name: tail, exact: true }).click();
  }
  await expect(rules.locator('[data-result="complete"]')).toBeVisible();
  await rules.locator('[data-act="minigame-done"]').click();

  await playUntil(page, 's07');
  await expect(page.getByTestId('boat-camera-frame')).toBeVisible();
  const drag = async (from: number, to: number) => {
    await page.mouse.move(from, 180);
    await page.mouse.down();
    await page.mouse.move(to, 180, { steps: 8 });
    await page.mouse.up();
  };
  const shutter = page.locator('[data-act="photo-start"]');
  const review = page.getByTestId('photo-preview');
  const keep = review.getByRole('button', { name: 'Giữ ảnh này' });
  await drag(200, 700);
  await shutter.click();
  await expect(keep).toBeDisabled();
  await review.getByRole('button', { name: 'Chụp lại' }).click();
  await drag(700, 200);
  await shutter.click();
  await expect(keep).toBeEnabled();
  await keep.click();
  await playUntil(page, 's14');
  await page.waitForTimeout(600);   // luật chọn 500 ms (readGate.ts)
  await page.getByRole('button', { name: 'Đá cầu chung với Quân và Đức.' }).click();
  await expect(dialogue).toContainText('Vậy là hôm nay tụi mình có căn cứ bí mật rồi.');
  await page.waitForFunction(() => {
    const game = window.__game;
    const state = game?.state();
    if ((state?.days as Record<string, string> | undefined)?.['d.g07.02'] === 'completed') return true;
    game?.botStep({ optional: false });
    return false;
  });
});

test('Trang 3 nhánh hỏi cách tìm căn cứ với Player nữ', async ({ page }) => {
  await page.goto('/?play=1&day=d.g07.02&step=q_m1_main_03.s09&gender=female');
  await playUntil(page, 's10');
  // Luật chọn: nút chọn chỉ nhận sau 500 ms kể từ lúc hiện (readGate.ts), nên chờ trước khi bấm.
  await expect(page.locator('[data-act="choice-ask_how"]')).toBeVisible();
  await page.waitForTimeout(600);
  await page.locator('[data-act="choice-ask_how"]').click();
  await expect(page.getByTestId('dialogue')).toContainText('đây sẽ là căn cứ bí mật của tụi mình');
  await playUntil(page, 's02');
  await expect(page.getByText(/Khảo sát 3 vị trí/)).toBeVisible();
});

test.describe('Camera Trang 3 trên màn hình cảm ứng ngang', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('kéo góc chụp biển rồi giữ ảnh trong khung', async ({ page, context }) => {
    await page.goto('/?play=1&day=d.g07.02&step=q_m1_main_03.s07');
    await expect(page.getByTestId('photo-ready')).toBeVisible({ timeout: 30_000 });
    const session = await context.newCDPSession(page);
    const swipe = async (from: number, to: number) => {
      const point = (x: number) => ({ x, y: 160 });
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(from)] });
      for (let i = 1; i <= 10; i++) {
        await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(from + (to - from) * i / 10)] });
      }
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    const shutter = page.getByRole('button', { name: 'Chụp', exact: true });
    const review = page.getByTestId('photo-preview');
    const keep = review.getByRole('button', { name: 'Giữ ảnh này' });
    await swipe(200, 650);
    await shutter.tap();
    await expect(keep).toBeDisabled();
    await review.getByRole('button', { name: 'Chụp lại' }).tap();
    await swipe(650, 200);
    await shutter.tap();
    await expect(keep).toBeEnabled();
    await keep.tap();
    await expect(page.getByTestId('dialogue')).toContainText('Hạ sẽ ra đây vẽ tranh');
  });
});
