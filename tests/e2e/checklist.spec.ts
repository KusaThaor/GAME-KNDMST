/**
 * Bảng "Việc nhỏ trước giờ tan trường" trên trình duyệt thật: hiện ở góc trái, chụp bằng nút máy ảnh đánh dấu việc chụp ảnh,
 * bấm tiêu đề thu gọn, F5 giữ tiến độ. `window.__game` chỉ dùng để chờ vào Ngày và đọc trạng thái.
 */
import { expect, test, type Page } from '@playwright/test';

async function freeInDay(page: Page) {
  await expect.poll(async () => page.evaluate(() => {
    const g = window.__game!;
    // `opening` = cảnh mở đầu của Ngày (thẻ "Hướng dẫn 1/3" → Đức tự chạy tới): suốt lúc đó bảng việc nhỏ bị ẩn (GameUi: !s.keyHint)
    const s = g.state() as unknown as { mode: string | null; opening: string; camera: { locked: boolean } | null; ui: { dialogue: string | null; narrator: string | null; titleCard: string | null; panel: string | null } };
    if (g.ready() && s.mode === 'day' && s.opening === 'off' && !s.ui.dialogue && !s.ui.narrator && !s.ui.titleCard && !s.ui.panel && s.camera && !s.camera.locked) return true;
    // botStep bỏ qua từng bước hướng dẫn rồi đợi cảnh mở đầu tự chạy xong
    if (s.mode !== 'day' || s.opening !== 'off' || s.ui.dialogue || s.ui.narrator) g.botStep({ name: 'Bot' });
    return false;
  }), { timeout: 90_000, intervals: [150] }).toBe(true);
}

test('bảng việc nhỏ: hiện đủ việc, chụp một tấm → xong việc chụp ảnh, thu gọn được, F5 còn nguyên', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/?play=1&day=d.g06.01');
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  await freeInDay(page);
  const card = page.locator('[data-testid="checklist"]');
  await expect(card).toBeVisible();
  await expect(card.locator('li')).toHaveCount(4);
  await expect(card.locator('li[data-item="ck_photo"]')).toHaveAttribute('data-done', 'false');
  await page.locator('[data-act="camera-open"]').first().click();
  await page.locator('[data-act="cam-shutter"]').click();
  await expect(page.getByTestId('photo-review')).toBeVisible({ timeout: 30_000 });
  await page.locator('[data-act="cam-exit"]').click();
  await expect(card.locator('li[data-item="ck_photo"]')).toHaveAttribute('data-done', 'true', { timeout: 10_000 });
  await expect(page.locator('[data-testid="checklist-toast"]')).toContainText('Xong: Tự chụp một tấm ảnh');
  const count = await page.locator('[data-testid="checklist-count"]').textContent();
  await page.locator('[data-act="checklist-toggle"]').click();
  await expect(card.locator('li')).toHaveCount(0);
  await expect(page.locator('[data-testid="checklist-count"]')).toHaveText(count!);
  await page.reload();
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  await freeInDay(page);
  await expect(page.locator('[data-testid="checklist"] li[data-item="ck_photo"]')).toHaveAttribute('data-done', 'true');
});

test('Sổ tay (J) gợi ý còn mấy món chưa tìm ở mỗi khu, không lộ vị trí', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?play=1&day=d.g06.01');
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  await freeInDay(page);
  await page.keyboard.press('KeyJ');
  // Trang 1 mở 4 món: 2 ở sân (lò cò, chữ khắc thân phượng), 2 ở hành lang (bảng tin, trống trường)
  await expect(page.locator('[data-testid="journal-discovery-hint"]')).toHaveText('Gợi ý: còn 2 món ở sân trường · còn 2 món ở hành lang.');
});
