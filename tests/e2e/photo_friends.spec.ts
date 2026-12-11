/**
 * Chụp cùng bạn, trọn luồng bằng đúng thao tác của người chơi: bạn đứng gần tạo dáng → chọn dáng/mặt cho bạn →
 * canh góc, chọn sẵn → Đặt máy (không đếm giờ, thấy mình qua ống kính, đã vào thế) → Chụp → TỰ CHẠY về chỗ đã canh (chỉ giữ đi tới) → chụp → lưu. Có chụp ảnh màn hình từng bước để soi.
 * Cảm ứng là giả lập của Chrome — chưa thay cho điện thoại thật.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { expectCleanLayout } from './helpers/mobile';
import { PHOTO_MODE_CONFIG } from '../../src/config/photoMode';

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
    const context = await browser.newContext({ viewport: device.viewport, hasTouch: device.touch, isMobile: device.touch, baseURL: `http://localhost:${process.env.PW_PORT || 5174}` });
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
    await expect(page.getByTestId('viewfinder')).toHaveAttribute('data-step', 'frame');
    await expect(page.getByTestId('cam-steps').locator('[aria-current="step"]')).toContainText('Canh góc');
    await press('cam-shutter');                                                   // Đặt máy: chưa đếm giờ
    await expect(page.locator('[data-act="cam-mode-tripod"]')).toHaveAttribute('data-state', 'placed');
    await expect(page.getByTestId('viewfinder')).toHaveAttribute('data-step', 'stand');
    await expect(page.getByTestId('viewfinder')).toHaveAttribute('data-view', 'lens');
    await expect(page.getByTestId('cam-countdown')).toHaveCount(0);
    await expect(page.getByTestId('cam-steps').locator('[aria-current="step"]')).toContainText('Canh mình');
    // nhân vật đã đứng sẵn trong khung, quay về máy và vào thế: thấy đúng tấm ảnh sẽ chụp
    await expect(page.getByTestId('cam-inframe')).toHaveText('✓ Đã vào thế', { timeout: 20_000 });
    await expect(page.getByTestId('cam-countdown')).toHaveCount(0);
    await page.waitForTimeout(600);
    await shot('5-canh-minh');
    // Chụp: bắt đầu đếm, nhân vật ra cạnh máy, bạn tự chạy về
    await press('cam-shutter');
    await expect(page.getByTestId('viewfinder')).toHaveAttribute('data-step', 'run');
    await expect(page.getByTestId('cam-countdown')).toBeVisible();
    await expect(page.getByTestId('cam-steps').locator('[aria-current="step"]')).toContainText(device.touch ? 'Chạy về' : 'Chụp & chạy về');
    await expect(page.getByTestId('cam-inframe')).toHaveText('Ngoài khung');
    // ô Ống kính có hình thật (không phải ô đen) và được vẽ thưa
    const pip = page.getByTestId('cam-pip').locator('canvas');
    await expect.poll(() => pip.evaluate((el) => {
      const c = el as HTMLCanvasElement;
      if (!c.width) return 0;
      const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      const seen = new Set<number>();
      for (let i = 0; i < d.length; i += 4 * 97) seen.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4));
      return seen.size;
    }), { timeout: 60_000 }).toBeGreaterThan(8);
    const size = await pip.evaluate((el) => ({ w: (el as HTMLCanvasElement).width, h: (el as HTMLCanvasElement).height }));
    expect(Math.max(size.w, size.h)).toBeLessThanOrEqual(360);
    await page.waitForTimeout(600);
    await shot('6-vua-bam-chup');

    // ---- chạy về chỗ đã canh: chỉ giữ phím / cần đi TỚI (camera đã nhìn về chỗ canh) ----
    await walk(1);
    await expect(page.getByTestId('cam-inframe')).toHaveText('✓ Đã vào thế', { timeout: 60_000 });
    await stop(1);
    await expect(page.locator('[data-act="cam-rotate"]')).toContainText('Xoay người');
    await page.waitForTimeout(600);
    await shot('7-da-ve-cho-canh');
    await press('cam-view');
    await page.waitForTimeout(500);
    await shot('7b-qua-ong-kinh');
    // vẽ phần mềm chỉ vài khung/giây: 10 giây trong game có thể mất vài phút thật
    await expect(page.getByTestId('photo-review')).toBeVisible({ timeout: 240_000 });
    await page.waitForTimeout(400);
    await shot('8-anh-chup-duoc');
    // năm nút phụ: mọi màn ngang xếp MỘT hàng dưới ảnh, ảnh lớn nằm giữa (không chia đôi màn)
    const rows = await page.locator('.g-review-secondary button').evaluateAll((els) => {
      const byTop = new Map<number, { x: number; w: number; clipped: boolean }[]>();
      for (const el of els) {
        const r = el.getBoundingClientRect();
        const list = byTop.get(Math.round(r.top / 4)) ?? [];
        list.push({ x: r.left, w: r.width, clipped: [el, ...el.querySelectorAll('span')].some((e) => e.scrollWidth > e.clientWidth + 1) });
        byTop.set(Math.round(r.top / 4), list);
      }
      return [...byTop.entries()].sort((a, b) => a[0] - b[0]).map(([, list]) => list.sort((a, b) => a.x - b.x));
    });
    expect(rows.map((r) => r.length), 'năm nút phụ: một hàng').toEqual([5]);
    for (const row of rows) expect(row.some((b) => b.clipped), 'chữ nút phụ không bị cắt').toBe(false);
    {
      const photo = (await page.locator('.g-review-print img').boundingBox())!, save = (await page.locator('[data-act="cam-save"]').boundingBox())!;
      expect(save.y, 'hàng nút nằm dưới ảnh').toBeGreaterThan(photo.y + photo.height - 1);
      expect(Math.abs(photo.x + photo.width / 2 - device.viewport.width / 2), 'ảnh nằm giữa màn hình').toBeLessThan(6);
      expect(photo.height, 'ảnh đủ lớn').toBeGreaterThan(device.viewport.height * 0.45);
    }
    if (device.touch) await expectCleanLayout(page, 'xem ảnh 5 nút (điện thoại)', '[data-testid="photo-review"]');
    await press('cam-save');
    await expect(page.getByTestId('review-message')).toContainText('Đã lưu');
    // "Đặt lại chân máy" ngay từ màn xem ảnh → về bước canh góc
    await press('cam-replace');
    await expect(page.getByTestId('photo-review')).toHaveCount(0);
    await expect(page.locator('[data-act="cam-mode-tripod"]')).not.toHaveAttribute('data-state', 'placed');
    await expect(page.getByTestId('cam-pip')).toHaveCount(0);
    if (PHOTO_MODE_CONFIG.help_enabled) {
      // bảng Hướng dẫn mở đúng chế độ đang dùng, đổi tab được, đóng được
      await press('cam-help');
      await expect(page.getByTestId('cam-help-panel')).toContainText('Canh mình trong khung');
      await shot('9-huong-dan-chan-may');
      await press('cam-help-pov');
      await expect(page.getByTestId('cam-help-panel')).toContainText('Chụp nhanh');
      await press('cam-help-ok');
      await expect(page.getByTestId('cam-help-panel')).toHaveCount(0);
    } else {
      await expect(page.locator('[data-act="cam-help"]')).toHaveCount(0);   // đang tạm ẩn Hướng dẫn
    }
    await press('cam-close');
    await expect(page.getByTestId('viewfinder')).toHaveCount(0);
    await page.waitForTimeout(900);
    await shot('10-dong-may');
    expect(errors).toEqual([]);
    await context.close();
  });
}

/**
 * Ô Ống kính mượn góc canvas chính để vẽ rồi chép sang ô nhỏ. OutlineEffect (three) không xóa màn trước lượt vẽ chính,
 * nên hình ô nhỏ còn sót ở góc dưới trái. Bọc lệnh WebGL: sau MỖI lần chép ô Ống kính (drawImage) phải có một lần
 * xóa màu + độ sâu lên màn chính (không scissor) trước lần chép kế.
 */
test('ô Ống kính không để lại hình sót: màn chính được xóa trước mỗi lượt vẽ', async ({ browser }) => {
  test.setTimeout(240_000);
  const context = await browser.newContext({ viewport: { width: 1280, height: 640 }, baseURL: `http://localhost:${process.env.PW_PORT || 5174}` });
  await context.addInitScript(() => {
    const w = window as unknown as { __glog: unknown[][] | null };
    w.__glog = null;
    const P = WebGL2RenderingContext.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
    const orig = P.clear;
    P.clear = function (this: WebGL2RenderingContext, ...a: unknown[]) {
      if (w.__glog) {
        const cm = this.getParameter(this.COLOR_WRITEMASK) as boolean[];
        w.__glog.push(['clear', a[0], this.isEnabled(this.SCISSOR_TEST), this.getParameter(this.DEPTH_WRITEMASK), cm.every(Boolean), !!this.getParameter(this.FRAMEBUFFER_BINDING)]);
      }
      return orig.apply(this, a as []);
    };
    const draw = CanvasRenderingContext2D.prototype.drawImage as (...a: unknown[]) => void;
    CanvasRenderingContext2D.prototype.drawImage = function (this: CanvasRenderingContext2D, ...a: unknown[]) {
      if (w.__glog) w.__glog.push(['drawImage']);
      return draw.apply(this, a);
    } as typeof CanvasRenderingContext2D.prototype.drawImage;
  });
  const page = await context.newPage();
  await openByDuc(page);
  for (const act of ['camera-open', 'cam-mode-tripod', 'cam-shutter', 'cam-shutter']) await page.locator(`[data-act="${act}"]`).first().click();
  await expect(page.getByTestId('cam-pip')).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { (window as unknown as { __glog: unknown[][] }).__glog = []; });
  // vẽ phần mềm chỉ vài khung/giây: chờ đủ số lần chép chứ không chờ theo đồng hồ
  await expect.poll(() => page.evaluate(() => (window as unknown as { __glog: unknown[][] }).__glog.filter((e) => e[0] === 'drawImage').length), { timeout: 60_000 }).toBeGreaterThanOrEqual(4);
  const log = await page.evaluate(() => { const w = window as unknown as { __glog: unknown[][] | null }; const l = w.__glog; w.__glog = null; return l!; });
  const COLOR = 16384, DEPTH = 256;
  const copies = log.map((e, i) => (e[0] === 'drawImage' ? i : -1)).filter((i) => i >= 0);
  expect(copies.length).toBeGreaterThanOrEqual(3);
  for (let k = 0; k + 1 < copies.length; k++) {
    const between = log.slice(copies[k] + 1, copies[k + 1]);
    const full = between.some((e) => e[0] === 'clear' && ((e[1] as number) & COLOR) !== 0 && ((e[1] as number) & DEPTH) !== 0 && e[2] === false && e[3] === true && e[4] === true && e[5] === false);
    expect(full, `giữa hai lần chép ô Ống kính thứ ${k} và ${k + 1} không có lệnh xóa màn chính`).toBe(true);
  }
  await context.close();
});
