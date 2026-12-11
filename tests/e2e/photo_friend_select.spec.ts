/**
 * Máy ảnh dùng chung: chạm vào từng bạn để chỉnh riêng (viền chọn + tên ngắn), đổi dáng chỉ bạn đó đổi,
 * chụp → màn xem lại → lưu → mở lại ảnh trong Album → màn sửa ảnh (thanh icon, chỉ mở bảng đang dùng).
 * Mỗi cỡ màn là một test riêng; chụp ảnh màn hình vào qa-1112/p4 để soi bằng mắt.
 * Cảm ứng là giả lập của Chrome — chưa thay cho điện thoại thật.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const OUT = 'C:/Users/Admin/Desktop/GAME/qa-1112/p4';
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

const DEVICES = [
  { name: 'laptop-1366x768', viewport: { width: 1366, height: 768 }, touch: false },
  { name: 'phone-844x390', viewport: { width: 844, height: 390 }, touch: true },
  { name: 'phone-640x360', viewport: { width: 640, height: 360 }, touch: true },
];

for (const device of DEVICES) {
  test(`chạm chọn từng bạn, đổi dáng, chụp, xem lại, mở lại trong Album — ${device.name}`, async ({ browser }) => {
    test.setTimeout(180_000);
    const context = await browser.newContext({ viewport: device.viewport, hasTouch: device.touch, isMobile: device.touch, baseURL: `http://localhost:${process.env.PW_PORT || 5174}` });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const shot = (name: string) => page.screenshot({ path: `${OUT}/${device.name}-${name}.png` });
    const press = async (act: string) => { const b = page.locator(`[data-act="${act}"]`).first(); if (device.touch) await b.tap(); else await b.click(); };
    await openByDuc(page);
    // lùi cho bạn lọt vào khung (cảm ứng: kéo cần tròn như người chơi, cũng qua bước hướng dẫn đầu)
    if (device.touch) {
      const cdp = await context.newCDPSession(page);
      const b = (await page.getByTestId('stick').boundingBox())!;
      const x = b.x + b.width / 2, y = b.y + b.height / 2;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + b.height * 0.45 }] });
      await page.waitForTimeout(350);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else { await page.keyboard.down('KeyS'); await page.waitForTimeout(900); await page.keyboard.up('KeyS'); }
    await page.waitForTimeout(600);

    await press('camera-open');
    await expect(page.getByTestId('viewfinder')).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(800);
    await shot('0-mo-may');
    await expect(page.locator('[data-act="cam-tray-pose"]')).toBeVisible();
    await expect(page.getByTestId('cam-who')).toHaveCount(0);

    // tên truy cập cho nút chỉ có icon
    for (const act of ['cam-mode-pov', 'cam-mode-tripod']) await expect(page.locator(`[data-act="${act}"]`)).toHaveAttribute('aria-label', /.+/);
    await expect(page.locator('[data-act="cam-mode-pov"]')).toHaveAttribute('aria-pressed', 'true');

    // chạm lên cảnh quanh khung cho tới khi trúng một bạn
    const box = (await page.locator('[data-testid="cam-frame"]').boundingBox())!;
    let hit = false;
    for (let fy = 0.3; fy <= 0.85 && !hit; fy += 0.07) {
      for (let fx = 0.2; fx <= 0.8 && !hit; fx += 0.07) {
        const x = box.x + box.width * fx, y = box.y + box.height * fy;
        if (device.touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
        hit = (await page.getByTestId('cam-who').count()) > 0;
      }
    }
    expect(hit, 'chạm trúng được một bạn trên cảnh').toBe(true);
    await expect(page.getByTestId('cam-tray')).toBeVisible();
    await expect(page.getByTestId('cam-friends')).toBeVisible();
    const name = (await page.getByTestId('cam-who').locator('b').innerText()).trim();
    expect(name.length).toBeGreaterThan(0);
    expect(name.length).toBeLessThanOrEqual(8);
    await expect(page.locator('[data-act="cam-friend-all"]')).toHaveAttribute('aria-pressed', 'false');
    await page.waitForTimeout(500);
    await shot('1-chon-ban-vien-chon');

    // chỉ bạn đang chọn đổi dáng
    await press('cam-friend-pose-wave');
    const onChips = page.locator('.g-cam-friend.on');
    await expect(onChips).toHaveCount(1);
    await expect(onChips.first()).toContainText('👋');
    await expect(page.locator('.g-cam-friend:not(.on)').filter({ hasText: '👋' })).toHaveCount(0);
    await page.waitForTimeout(500);
    await shot('2-doi-dang-mot-ban');

    // tap chạm bàn "Cả nhóm": bỏ chọn, tên biến mất
    await press('cam-friend-all');
    await expect(page.getByTestId('cam-who')).toHaveCount(0);
    await press('cam-tray-pose');
    await page.waitForTimeout(400);

    // chụp → xem lại
    await press('cam-shutter');
    await expect(page.getByTestId('photo-review')).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(500);
    await shot('3-man-xem-lai');
    const photo = (await page.locator('.g-review-print img').boundingBox())!;
    {
      const save = (await page.locator('[data-act="cam-save"]').boundingBox())!;
      expect(save.y, 'hàng nút nằm dưới ảnh').toBeGreaterThan(photo.y + photo.height - 1);
      expect(Math.abs(photo.x + photo.width / 2 - device.viewport.width / 2), 'ảnh ở giữa màn').toBeLessThan(6);
    }
    await press('cam-save');
    await expect(page.getByTestId('review-message')).toContainText('Đã lưu');
    // chụp lại → quay về máy ảnh với lựa chọn còn nguyên
    await press('cam-retake');
    await expect(page.getByTestId('viewfinder')).toBeVisible();
    await expect(page.getByTestId('cam-slots')).toHaveText('1/10');

    // mở lại Album: đúng một ảnh, xem lớn, ảnh dọc/ngang đúng tỉ lệ
    await press('cam-album');
    await expect(page.getByTestId('panel-album')).toBeVisible();
    await expect(page.locator('[data-testid="free-photo"] img')).toHaveCount(1);
    await press('free-view');
    await expect(page.getByTestId('free-big')).toBeVisible();
    await page.waitForTimeout(500);
    const dims = await page.locator('.g-free-viewer-photo img').first().evaluate((el) => ({ w: (el as HTMLImageElement).naturalWidth, h: (el as HTMLImageElement).naturalHeight }));
    expect(dims.w, 'ảnh đã lưu có nội dung').toBeGreaterThan(0);
    expect(dims.w / dims.h, 'ảnh 4:3 nằm ngang').toBeCloseTo(4 / 3, 1);
    await shot('4-anh-da-luu');

    // màn sửa ảnh: thanh icon, chỉ bảng của công cụ đang dùng
    await press('free-decorate');
    await expect(page.getByTestId('free-decor')).toBeVisible();
    await expect(page.locator('[data-act^="free-tool-"]')).toHaveCount(4);
    await expect(page.locator('[data-act^="free-frame-"]')).toHaveCount(0);
    await expect(page.locator('[data-act="free-caption-input"]')).toBeVisible();
    await shot('5-sua-anh-chu');
    await press('free-tool-frame');
    await expect(page.locator('[data-act^="free-frame-"]').first()).toBeVisible();
    await expect(page.locator('[data-act="free-caption-input"]')).toHaveCount(0);
    await expect(page.locator('[data-act="free-tool-frame"]')).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(300);
    await shot('6-sua-anh-khung');
    if (device.touch) {
      for (const b of await page.locator('.g-free-tools button').all()) {
        const r = (await b.boundingBox())!;
        expect(r.width, 'nút công cụ ≥ 44px').toBeGreaterThanOrEqual(43.5);
        expect(r.height).toBeGreaterThanOrEqual(43.5);
      }
    }
    expect(errors).toEqual([]);
    await context.close();
  });
}
