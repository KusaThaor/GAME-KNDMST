/**
 * Chụp cùng bạn, trọn luồng bằng đúng thao tác của người chơi: bạn đứng gần tạo dáng → chọn dáng/mặt cho bạn →
 * canh góc → đặt máy & hẹn giờ → TỰ CHẠY vào khung → quay mặt lại → chụp → lưu. Có chụp ảnh màn hình từng bước để soi.
 * Cảm ứng là giả lập của Chrome — chưa thay cho điện thoại thật.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const OUT = 'shots/debug/photo-friends';
mkdirSync(OUT, { recursive: true });

async function openByDuc(page: Page) {
  await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
  await page.goto('/?play=1&day=d.g06.01');
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  await expect.poll(async () => page.evaluate(() => {
    const g = window.__game!;
    const s = g.state() as unknown as { mode: string | null; camera: { locked: boolean } | null; ui: { dialogue: string | null; narrator: string | null; titleCard: string | null; panel: string | null } };
    if (g.ready() && s.mode === 'day' && !s.ui.dialogue && !s.ui.narrator && !s.ui.titleCard && !s.ui.panel && s.camera && !s.camera.locked) return true;
    if (s.mode !== 'day' || s.ui.dialogue || s.ui.narrator) g.botStep({ name: 'Bot' });
    return false;
  }), { timeout: 90_000, intervals: [150] }).toBe(true);
  await page.evaluate(() => window.__game!.teleportTo('NPC_A'));
  await page.waitForTimeout(900);
}

for (const device of [
  { name: 'laptop', viewport: { width: 1280, height: 720 }, touch: false },
  { name: 'phone', viewport: { width: 844, height: 390 }, touch: true },
]) {
  test(`chụp cùng bạn: tạo dáng, đặt chân máy rồi chạy vào khung — ${device.name}`, async ({ browser }) => {
    test.setTimeout(600_000);
    const context = await browser.newContext({ viewport: device.viewport, hasTouch: device.touch, isMobile: device.touch, baseURL: 'http://localhost:5174' });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const shot = (name: string) => page.screenshot({ path: `${OUT}/${device.name}-${name}.png` });
    const press = async (act: string) => { const b = page.locator(`[data-act="${act}"]`).first(); if (device.touch) await b.tap(); else await b.click(); };
    await openByDuc(page);
    // lùi vài bước cho bạn đứng lọt vào khung thay vì sát ống kính
    const cdp = device.touch ? await context.newCDPSession(page) : null;
    /** Giữ hướng đi (1 = tới trước, -1 = lùi) tới khi thả. */
    const walk = async (forward: 1 | -1) => {
      if (!cdp) { await page.keyboard.down(forward > 0 ? 'KeyW' : 'KeyS'); return; }
      const b = (await page.getByTestId('stick').boundingBox())!;
      const x = b.x + b.width / 2, y = b.y + b.height / 2;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - forward * b.height * 0.45 }] });
    };
    const stop = async (forward: 1 | -1) => {
      if (!cdp) { await page.keyboard.up(forward > 0 ? 'KeyW' : 'KeyS'); return; }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    await walk(-1); await page.waitForTimeout(900); await stop(-1);
    await page.waitForTimeout(900);
    await shot('0-truoc-khi-mo-may');

    // ---- cầm tay: bạn tự hưởng ứng, chọn được dáng và mặt cho bạn ----
    await press('camera-open');
    await expect(page.getByTestId('viewfinder')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('[data-act="cam-tray-pose"]')).toBeVisible();
    await page.waitForTimeout(900);
    await shot('1-ban-huong-ung');
    await press('cam-tray-pose');
    await expect(page.locator('[data-act="cam-who-me"]')).toHaveCount(0);        // cầm tay: chỉ chỉnh cho bạn
    await press('cam-friend-pose-wave');
    await press('cam-part-face');
    await press('cam-friend-face-wink');
    await shot('2-chon-mat-cho-ban');
    await press('cam-tray-pose');
    await page.waitForTimeout(600);
    await shot('3-ban-vay-tay-nhay-mat');

    // ---- chân máy: canh góc, chọn cho mình, đặt máy & hẹn giờ ----
    await press('cam-mode-tripod');
    await press('cam-tray-pose');
    await press('cam-who-me');
    await press('cam-part-pose');
    await press('cam-pose-peace');
    await press('cam-part-face');
    await press('cam-face-laugh');
    await press('cam-tray-timer');
    await press('cam-timer-10');
    await press('cam-tray-timer');
    await page.waitForTimeout(600);
    await shot('4-canh-goc');
    await press('cam-shutter');
    await expect(page.locator('[data-act="cam-mode-tripod"]')).toHaveAttribute('data-state', 'placed');
    await expect(page.getByTestId('cam-inframe')).toHaveText('Chưa vào khung');
    await page.waitForTimeout(600);
    await shot('5-vua-dat-may');

    // ---- chạy vào khung: đi thẳng về phía máy đang ngắm ----
    await walk(1);
    await expect(page.getByTestId('cam-inframe')).toHaveText('✓ Đã vào khung', { timeout: 60_000 });
    await page.waitForTimeout(250);
    await stop(1);
    await shot('6-da-vao-khung');
    // đang quay lưng → một chạm là quay mặt lại
    await expect(page.locator('[data-act="cam-rotate"]')).toContainText('Quay mặt lại');
    await press('cam-rotate');
    await expect(page.locator('[data-act="cam-rotate"]')).toContainText('Xoay người');
    await press('cam-view');
    await page.waitForTimeout(500);
    await shot('7-qua-ong-kinh');
    // vẽ phần mềm chỉ vài khung/giây: 10 giây trong game có thể mất vài phút thật
    await expect(page.getByTestId('photo-review')).toBeVisible({ timeout: 240_000 });
    await page.waitForTimeout(400);
    await shot('8-anh-chup-duoc');
    await press('cam-save');
    await expect(page.getByTestId('review-message')).toContainText('Đã lưu');
    await press('cam-exit');
    await expect(page.getByTestId('viewfinder')).toHaveCount(0);
    await page.waitForTimeout(900);
    await shot('9-dong-may');
    expect(errors).toEqual([]);
    await context.close();
  });
}
