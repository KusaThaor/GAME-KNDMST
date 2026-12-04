/**
 * Máy ảnh tự do + Album trên trình duyệt thật, ở nhiều cỡ màn hình (máy tính + giả lập cảm ứng điện thoại).
 * Chỉ bấm nút trên màn hình (không dùng phím). `window.__game` chỉ dùng để chờ vào Ngày.
 * Lưu ý: đây là giả lập trên Chrome — không thay cho thử trên điện thoại/Safari thật.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { PHOTO_MODE_CONFIG } from '../../src/config/photoMode';

const OUT = 'shots/debug/photo';
mkdirSync(OUT, { recursive: true });

/** Máy cảm ứng chỉ chơi NGANG (docs/MOBILE_GUIDELINES.md): mọi cỡ cảm ứng ở đây là cỡ ngang, cỡ dọc chỉ dùng ở ca màn nhắc xoay. */
const DEVICES = [
  { name: 'desktop', viewport: { width: 1280, height: 720 }, touch: false },
  { name: 'desktop-fhd', viewport: { width: 1920, height: 1080 }, touch: false },
  { name: 'tablet', viewport: { width: 1180, height: 820 }, touch: true },
  { name: 'phone-landscape', viewport: { width: 844, height: 390 }, touch: true },
  { name: 'phone-max', viewport: { width: 932, height: 430 }, touch: true },
  { name: 'phone-small', viewport: { width: 640, height: 360 }, touch: true },
  { name: 'phone-safari', viewport: { width: 667, height: 320 }, touch: true },
];

async function freeInDay(page: Page) {
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  await expect.poll(async () => page.evaluate(() => {
    const g = window.__game!;
    const s = g.state() as unknown as { mode: string | null; camera: { locked: boolean } | null; ui: { dialogue: string | null; narrator: string | null; titleCard: string | null; panel: string | null } };
    if (g.ready() && s.mode === 'day' && !s.ui.dialogue && !s.ui.narrator && !s.ui.titleCard && !s.ui.panel && s.camera && !s.camera.locked) return true;
    if (s.mode !== 'day' || s.ui.dialogue || s.ui.narrator) g.botStep({ name: 'Bot' });
    return false;
  }), { timeout: 90_000, intervals: [150] }).toBe(true);
}

/** Nút nào trong khung chọn bị tràn ra ngoài màn hình hoặc bị thứ khác đè lên giữa nút. */
function badButtons(page: Page, scope: string) {
  return page.evaluate((sel) => {
    const bad: string[] = [];
    for (const b of document.querySelectorAll<HTMLElement>(`${sel} button`)) {
      if (b.closest('.g-cam-tray')) continue;               // dải chip cuộn ngang: được phép tràn trong dải
      const r = b.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const name = b.dataset.act ?? b.textContent ?? '?';
      if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) { bad.push(`${name}: ngoài màn hình ${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}`); continue; }
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!hit || !b.contains(hit)) bad.push(`${name}: bị che bởi ${(hit as HTMLElement | null)?.className ?? 'null'}`);
      if (r.width < 43.5 || r.height < 43.5) bad.push(`${name}: nhỏ ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return bad;
  }, scope);
}

/** Cụm điều khiển nào đè lên khung ngắm (dải chọn bật lên và lời nhắc mờ dần thì được phép). */
function coversFrame(page: Page) {
  return page.evaluate(() => {
    const frame = document.querySelector('[data-testid="cam-frame"]')!.getBoundingClientRect();
    return [...document.querySelectorAll<HTMLElement>('.g-cam-top button, .g-cam-seg, .g-cam-pill, .g-cam-dock, .g-cam-shutter, .g-cam-zoom button')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => Math.min(r.right, frame.right) - Math.max(r.left, frame.left) > 1.5 && Math.min(r.bottom, frame.bottom) - Math.max(r.top, frame.top) > 1.5)
      .map(({ el, r }) => `${el.dataset.act ?? el.className}: ${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)} / khung ${Math.round(frame.left)},${Math.round(frame.top)},${Math.round(frame.right)},${Math.round(frame.bottom)}`);
  });
}

/** Nút trong sổ ảnh bị cắt khỏi màn hình hoặc bị che (bỏ qua các dải cuộn ngang/dọc). */
function hiddenAlbumButtons(page: Page, scope: string) {
  return page.evaluate((sel) => {
    const bad: string[] = [];
    for (const b of document.querySelectorAll<HTMLElement>(`${sel} button`)) {
      if (b.closest('.g-sticker-bar, .g-paper-bar, .g-free-decor')) continue;
      const r = b.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const name = b.dataset.act ?? b.textContent ?? '?';
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) bad.push(`${name}: ngoài màn hình`);
      else if ((!hit || !b.contains(hit)) && !hit?.closest('.g-placed-sticker, .g-page-note')) bad.push(`${name}: bị che bởi ${hit?.outerHTML.slice(0, 80) ?? 'null'}`);   // sticker/ghi chú người chơi tự dán đè lên thì được
    }
    return bad;
  }, scope);
}

function jpegSize(path: string) {
  const b = readFileSync(path);
  for (let i = 2; i < b.length - 9;) {
    const marker = b[i + 1], len = b.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xc3) return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
    i += 2 + len;
  }
  throw new Error('không đọc được cỡ JPEG');
}

/** Chrome bỏ `click` của cú chạm tới ngay sau một cú kéo nhanh (đo được: 120 ms thì mất, 500 ms thì có); tay người không nhanh vậy. */
const AFTER_DRAG_MS = 500;

for (const device of DEVICES) {
  test(`máy ảnh + album bằng nút trên màn hình — ${device.name}`, async ({ browser }) => {
    test.setTimeout(480_000);                            // màn 1920×1080 vẽ 3D bằng phần mềm rất chậm
    const context = await browser.newContext({ viewport: device.viewport, hasTouch: device.touch, isMobile: device.touch, acceptDownloads: true, baseURL: 'http://localhost:5174' });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
    const shot = (name: string) => page.screenshot({ path: `${OUT}/${device.name}-${name}.png` });
    const hit = async (b: Locator) => { if (device.touch) await b.tap(); else await b.click(); };
    const press = (act: string) => hit(page.locator(`[data-act="${act}"]`).first());
    const touchPoints = device.touch ? await context.newCDPSession(page) : null;
    /** Kéo như người dùng thật: ngón tay (sự kiện chạm) trên cảm ứng, chuột trên máy tính. */
    const drag = async (from: { x: number; y: number }, to: { x: number; y: number }, acrossFirst = false) => {
      if (!touchPoints) {
        await page.mouse.move(from.x, from.y); await page.mouse.down();
        await page.mouse.move(to.x, to.y, { steps: 12 }); await page.mouse.up();
        return;
      }
      const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number, y?: number) =>
        touchPoints.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: y! }] });
      await send('touchStart', from.x, from.y);
      // khay sticker giữ lại hướng CUỘN của nó: khay ngang → kéo dọc trước; điện thoại ngang khay là cột dọc → kéo ngang trước
      if (acrossFirst) {
        for (let i = 1; i <= 8; i++) await send('touchMove', from.x + (to.x - from.x) * (i / 8), from.y);
        for (let i = 1; i <= 6; i++) await send('touchMove', to.x, from.y + (to.y - from.y) * (i / 6));
        await send('touchEnd');
        await page.waitForTimeout(AFTER_DRAG_MS);
        return;
      }
      for (let i = 1; i <= 6; i++) await send('touchMove', from.x, from.y + (to.y - from.y) * (i / 6));
      for (let i = 1; i <= 8; i++) await send('touchMove', from.x + (to.x - from.x) * (i / 8), to.y);
      await send('touchEnd');
      await page.waitForTimeout(AFTER_DRAG_MS);
    };
    const canvasFilter = () => page.evaluate(() => document.querySelector('canvas')!.style.filter);

    await page.goto('/?play=1&day=d.g06.01');
    await freeInDay(page);
    await shot('01-hud');
    await expect(page.locator('[data-act="camera-open"]').first()).toBeVisible();
    await expect(page.locator('[data-act="album-open"]')).toBeVisible();

    // ---- sổ ảnh tự chụp khi chưa có ảnh: vẫn là quyển sổ, có lối mở máy ----
    await press('album-open');
    await press('album-tab-free');
    await expect(page.getByTestId('free-empty')).toBeVisible();
    await expect(page.locator('.g-album-spread')).toBeVisible();
    await page.waitForTimeout(500);
    await shot('00-album-empty');
    expect(await hiddenAlbumButtons(page, '[data-testid="panel-album"]')).toEqual([]);
    await press('free-open-camera');

    // ---- máy ảnh, chỉnh khung + màu ----
    await expect(page.getByTestId('viewfinder')).toBeVisible();
    await page.waitForTimeout(500);
    await shot('02-viewfinder-pov');
    await expect(page.getByTestId('stick-zone')).toHaveCount(device.touch ? 1 : 0);   // nút tròn chỉ trên cảm ứng
    expect(await badButtons(page, '[data-testid="viewfinder"]')).toEqual([]);
    expect(await coversFrame(page)).toEqual([]);
    await press('cam-zoom-in');
    await expect(page.getByTestId('cam-zoom')).not.toHaveText('1.0×');
    await press('cam-zoom-reset');
    await expect(page.getByTestId('cam-zoom')).toHaveText('1.0×');
    await press('cam-tray-filter');
    await expect(page.getByTestId('cam-tray')).toBeVisible();
    await press('cam-zoom-in');                                 // bấm ra ngoài dải chọn → tự đóng
    await expect(page.getByTestId('cam-tray')).toHaveCount(0);
    await press('cam-zoom-reset');
    await press('cam-tray-filter');
    await press('cam-filter-bw');
    expect(await canvasFilter()).toContain('grayscale');
    await shot('03-filter-tray');
    expect(await badButtons(page, '[data-testid="viewfinder"]')).toEqual([]);
    await press('cam-tray-ratio');
    await press('cam-ratio-1:1');
    const frame = (await page.getByTestId('cam-frame').boundingBox())!;
    expect(Math.abs(frame.width - frame.height)).toBeLessThan(2);
    await press('cam-tray-ratio');
    await press('cam-zoom-in');
    await expect(page.getByTestId('cam-zoom')).not.toHaveText('1.0×');

    // ---- chụp, lưu, tải ----
    expect(await coversFrame(page)).toEqual([]);
    await press('cam-shutter');
    await expect(page.getByTestId('photo-review')).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(500);
    await shot('04-review');
    expect(await badButtons(page, '[data-testid="photo-review"]')).toEqual([]);
    const [download] = await Promise.all([page.waitForEvent('download'), press('cam-download')]);
    expect(download.suggestedFilename()).toMatch(/^vung-ky-uc-.*\.jpg$/);
    await download.saveAs(`${OUT}/${device.name}-photo.jpg`);
    expect(jpegSize(`${OUT}/${device.name}-photo.jpg`)).toEqual({ width: 1080, height: 1080 });
    await press('cam-save');
    await expect(page.locator('[data-act="cam-save"]')).toBeDisabled();
    await expect(page.getByTestId('review-message')).toContainText('Đã lưu');
    await press('cam-retake');
    await expect(page.getByTestId('cam-slots')).toHaveText('1/10');

    // ---- chân máy + hẹn giờ + tư thế ----
    await press('cam-mode-tripod');
    await expect(page.getByTestId('viewfinder')).toHaveAttribute('data-mode', 'tripod');
    // bước 1: canh góc — chưa đặt máy nên chưa có "Qua ống kính / Nhìn quanh"
    await expect(page.locator('[data-act="cam-view"]')).toHaveCount(0);
    await press('cam-tray-pose');
    await press('cam-pose-sit');
    await press('cam-part-face');
    await press('cam-face-wink');
    await press('cam-tray-timer');
    await press('cam-timer-10');
    await press('cam-tray-timer');
    await page.waitForTimeout(600);
    await shot('05-tripod-framing');
    expect(await badButtons(page, '[data-testid="viewfinder"]')).toEqual([]);
    expect(await coversFrame(page)).toEqual([]);
    // bước 2: Đặt máy → không đếm giờ, nhìn qua ống kính, nhân vật đã đứng trong khung
    await expect(page.getByTestId('viewfinder')).toHaveAttribute('data-step', 'frame');
    await press('cam-shutter');
    await expect(page.locator('[data-act="cam-mode-tripod"]')).toHaveAttribute('data-state', 'placed');
    await expect(page.getByTestId('viewfinder')).toHaveAttribute('data-step', 'stand');
    await expect(page.getByTestId('viewfinder')).toHaveAttribute('data-view', 'lens');
    await expect(page.getByTestId('cam-countdown')).toHaveCount(0);
    await expect(page.getByTestId('cam-frame')).toHaveCount(1);
    await expect(page.getByTestId('cam-inframe')).toHaveText(/Đã vào (khung|thế)/, { timeout: 20_000 });
    await page.waitForTimeout(600);
    await shot('06-tripod-stand');
    expect(await badButtons(page, '[data-testid="viewfinder"]')).toEqual([]);
    expect(await coversFrame(page)).toEqual([]);
    // bước 3: Chụp → đếm ngược, nhân vật ra cạnh máy, nhìn quanh; chưa về tới chỗ nên "Ngoài khung"
    await press('cam-shutter');
    await expect(page.getByTestId('viewfinder')).toHaveAttribute('data-step', 'run');
    await expect(page.getByTestId('cam-countdown')).toBeVisible();
    await expect(page.getByTestId('cam-frame')).toHaveCount(0);
    await expect(page.getByTestId('cam-inframe')).toHaveText('Ngoài khung');
    await page.waitForTimeout(900);
    await shot('06-tripod-follow');
    await press('cam-shutter');                               // hủy đếm → về bước 2, nhân vật trở lại chỗ đã canh, máy vẫn đứng đó
    await expect(page.getByTestId('cam-countdown')).toHaveCount(0);
    await expect(page.getByTestId('viewfinder')).toHaveAttribute('data-step', 'stand');
    await expect(page.getByTestId('viewfinder')).toHaveAttribute('data-view', 'lens');
    await expect(page.getByTestId('cam-frame')).toHaveCount(1);
    expect(await badButtons(page, '[data-testid="viewfinder"]')).toEqual([]);
    expect(await coversFrame(page)).toEqual([]);
    await press('cam-tray-timer');
    await press('cam-timer-3');
    await press('cam-tray-timer');
    await press('cam-shutter');
    await expect(page.getByTestId('cam-countdown')).toBeVisible();
    await expect(page.getByTestId('photo-review')).toBeVisible({ timeout: 60_000 });
    await shot('07-timer-photo');
    await press('cam-save');
    await expect(page.getByTestId('review-message')).toContainText('Đã lưu');
    await press('cam-exit');
    await expect(page.getByTestId('viewfinder')).toHaveCount(0);
    expect(await canvasFilter()).toBe('');

    // ---- Album mở ngay trong Ngày, tab ảnh tự do ----
    await press('album-open');
    await expect(page.getByTestId('panel-album')).toBeVisible();
    await shot('08-album-story');
    await press('album-tab-free');
    await expect(page.getByTestId('free-photo')).toHaveCount(2);
    await expect(page.locator('[data-testid="free-photo"] img')).toHaveCount(2);
    await shot('09-album-free');
    expect(await hiddenAlbumButtons(page, '[data-testid="panel-album"]')).toEqual([]);
    // ảnh trong sổ phải đủ lớn để xem được, kể cả trên máy nhỏ
    const widths = await page.locator('[data-testid="free-photo"] .g-snap-img').evaluateAll((els) => els.map((el) => (el as HTMLElement).offsetWidth));
    expect(Math.min(...widths)).toBeGreaterThanOrEqual(100);

    // ---- trang trí: quote, khung, băng dính, nghiêng cho tấm thứ hai ----
    const second = page.locator('[data-testid="free-photo"][data-slot="1"]');
    await hit(second.locator('[data-act="free-caption"]'));
    await expect(page.getByTestId('free-decor')).toBeVisible();
    await page.locator('[data-act="free-caption-input"]').fill('Giờ ra chơi vui nhất');
    await press('free-note-style-ink');
    await press('free-frame-stamp');
    await press('free-washi-none');
    await press('free-tilt-zero');
    await press('free-tilt-right');
    await page.waitForTimeout(300);
    await shot('10-album-decorate');
    expect(await hiddenAlbumButtons(page, '.g-free-viewer')).toEqual([]);
    await press('free-back');
    await expect(second.locator('[data-act="free-caption"]')).toHaveText('Giờ ra chơi vui nhất');
    await expect(second).toHaveClass(/frame-stamp/);
    await expect(second.locator('.g-washi')).toHaveCount(0);

    // ---- ghi chú tự do + sticker kéo thả ----
    await press('free-add-note');
    await page.locator('[data-act="free-note-input"]').fill('Hè năm ấy 🌸');
    await press('free-note-done');
    const note = page.getByTestId('free-note');
    await expect(note).toHaveText('Hè năm ấy 🌸');
    const firstChip = page.locator('.g-sticker-bar .g-sticker-chip:not(.locked)').first();
    const chip = (await firstChip.boundingBox())!;
    const columnTray = (await firstChip.evaluate((el) => getComputedStyle(el).touchAction)) === 'pan-y';
    const leaf = (await page.locator('[data-drop-page="free.p0"]').boundingBox())!;
    await drag({ x: chip.x + chip.width / 2, y: chip.y + chip.height / 2 }, { x: leaf.x + leaf.width * 0.82, y: leaf.y + leaf.height * 0.46 }, columnTray);
    await expect(page.locator('[data-drop-page="free.p0"] .g-placed-sticker')).toHaveCount(1);
    // kéo mảnh ghi chú sang chỗ khác
    const before = (await note.boundingBox())!;
    await drag({ x: before.x + before.width / 2, y: before.y + before.height / 2 }, { x: before.x + before.width / 2 - 40, y: before.y + before.height / 2 - 50 });
    await expect.poll(async () => Math.round((await note.boundingBox())!.y)).toBeLessThan(Math.round(before.y) - 25);
    await expect(page.getByTestId('free-note-editor')).toHaveCount(0);   // kéo thì không mở hộp sửa
    // giấy & bìa dùng chung với tab Kỷ niệm
    await hit(page.getByRole('button', { name: 'Giấy & Bìa' }));
    await hit(page.locator('.g-style-chip', { hasText: 'Giấy trơn' }));
    await expect(page.getByTestId('panel-album')).toHaveClass(/pattern-blank/);
    await hit(page.getByRole('button', { name: 'Sticker', exact: true }));
    // ghi chú để trống rồi đóng Album giữa chừng → không để lại mảnh trống
    await press('free-add-note');
    await expect(page.getByTestId('free-note')).toHaveCount(2);
    await press('close');
    await press('album-open');
    await press('album-tab-free');
    await expect(page.getByTestId('free-note')).toHaveCount(1);
    await page.waitForTimeout(500);
    await shot('11-album-decorated');
    expect(await hiddenAlbumButtons(page, '[data-testid="panel-album"]')).toEqual([]);
    // lật trang
    await press('free-next');
    await expect(page.locator('[data-testid="free-slot-empty"]').first()).toBeVisible();
    await page.waitForTimeout(600);
    await shot('12-album-next-page');
    await press('free-prev');
    await page.waitForTimeout(600);

    // ---- gửi đi: ảnh có khung / cả trang sổ / ảnh gốc ----
    // chạm góc trên trái của ảnh: giữa ảnh có thể đang bị chính sticker / mảnh ghi chú vừa dán che (trang càng nhỏ càng dễ che)
    const openPhoto = async (slot: number) => {
      const photo = page.locator(`[data-testid="free-photo"][data-slot="${slot}"] [data-act="free-view"]`);
      if (device.touch) await photo.tap({ position: { x: 14, y: 14 } }); else await photo.click({ position: { x: 14, y: 14 } });
    };
    await openPhoto(1);
    const download2 = async (kind: string) => {
      const [file] = await Promise.all([page.waitForEvent('download'), press('free-download')]);
      const path = `${OUT}/${device.name}-export-${kind}.jpg`;
      await file.saveAs(path);
      return { name: file.suggestedFilename(), size: jpegSize(path) };
    };
    for (const [kind, suffix] of [['card', '-co-khung'], ['page', '-trang-so']] as const) {
      await press(`free-export-${kind}`);
      await expect(page.getByTestId('free-export')).toHaveAttribute('data-status', 'ready', { timeout: 30_000 });
      await expect(page.getByTestId('export-preview')).toBeVisible();
      await page.waitForTimeout(300);
      await shot(`15-export-${kind}`);
      expect(await hiddenAlbumButtons(page, '.g-free-viewer')).toEqual([]);
      const got = await download2(kind);
      expect(got.name).toMatch(new RegExp(`^vung-ky-uc-.*${suffix}\\.jpg$`));
      expect(Math.abs(Math.max(got.size.width, got.size.height) - 1600)).toBeLessThanOrEqual(2);
    }
    // Chia sẻ phải gọi NGAY trong cú bấm, kèm đúng bản đã chọn (navigator.share ở đây là bản giả để ghi lại)
    await page.evaluate(() => {
      const w = window as unknown as { __shared: unknown[] };
      w.__shared = [];
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
      Object.defineProperty(navigator, 'share', { configurable: true, value: async (d: { files: File[] }) => { w.__shared.push({ name: d.files[0].name, big: d.files[0].size > 20_000, inTap: navigator.userActivation.isActive }); } });
    });
    await press('free-share');
    await expect.poll(() => page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared)).toEqual([{ name: expect.stringMatching(/-trang-so\.jpg$/), big: true, inTap: true }]);
    await press('free-export-original');
    const plain = await download2('original');
    expect(plain.name).toMatch(/^vung-ky-uc-[0-9T-]+\.jpg$/);
    expect(plain.size).toEqual({ width: 1080, height: 1080 });
    await press('free-back');
    await page.waitForTimeout(300);

    // ---- xóa tấm đầu: tấm còn lại không đổi chỗ ----
    await openPhoto(0);
    await expect(page.getByTestId('free-big')).toBeVisible();
    await shot('13-album-big');
    await press('free-delete');
    await press('free-delete');
    await expect(page.getByTestId('free-photo')).toHaveCount(1);
    await expect(page.getByTestId('free-photo')).toHaveAttribute('data-slot', '1');
    await press('close');

    // ---- còn nguyên sau khi tải lại trang ----
    await page.reload();
    await freeInDay(page);
    await press('album-open');
    await press('album-tab-free');
    await expect(page.locator('[data-testid="free-photo"] img')).toHaveCount(1);
    // mọi trang trí còn nguyên sau khi tải lại
    await expect(page.locator('[data-testid="free-photo"] [data-act="free-caption"]')).toHaveText('Giờ ra chơi vui nhất');
    await expect(page.getByTestId('free-photo')).toHaveClass(/frame-stamp/);
    await expect(page.getByTestId('free-note')).toHaveText('Hè năm ấy 🌸');
    await expect(page.locator('[data-drop-page="free.p0"] .g-placed-sticker')).toHaveCount(1);
    await expect(page.getByTestId('panel-album')).toHaveClass(/pattern-blank/);
    await page.waitForTimeout(500);
    await shot('14-album-after-reload');
    await press('close');

    expect(errors).toEqual([]);
    await context.close();
  });
}

test('điện thoại cầm dọc chỉ thấy màn nhắc xoay; xoay ngang thì mở được máy ảnh, khung đúng', async ({ browser }) => {
  test.setTimeout(180_000);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, baseURL: 'http://localhost:5174' });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
  await page.goto('/?play=1&day=d.g06.01&rotategate=1');
  await expect(page.getByTestId('rotate-gate')).toBeVisible({ timeout: 60_000 });
  await page.screenshot({ path: `${OUT}/rotate-doc.png` });

  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.getByTestId('rotate-gate')).toHaveCount(0);
  await freeInDay(page);
  await page.locator('[data-act="camera-open"]').first().tap();
  await expect(page.getByTestId('viewfinder')).toBeVisible();
  await page.waitForTimeout(500);
  const frame = (await page.getByTestId('cam-frame').boundingBox())!;
  expect(Math.round(frame.width)).toBe(488);
  expect(Math.round(frame.height)).toBe(366);
  expect(Math.abs(frame.x + frame.width / 2 - 422)).toBeLessThanOrEqual(1);
  expect(await badButtons(page, '[data-testid="viewfinder"]')).toEqual([]);
  expect(await coversFrame(page)).toEqual([]);
  await page.screenshot({ path: `${OUT}/rotate-ngang.png` });

  // đang mở máy mà lỡ xoay dọc: màn nhắc che lại; xoay về ngang thì máy ảnh còn nguyên, khung như cũ
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTestId('rotate-gate')).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.getByTestId('rotate-gate')).toHaveCount(0);
  await expect.poll(async () => Math.round((await page.getByTestId('cam-frame').boundingBox())!.height)).toBe(366);
  expect(await coversFrame(page)).toEqual([]);
  expect(errors).toEqual([]);
  await context.close();
});

test('hướng dẫn đầu cảnh: bước chụp ảnh qua được chỉ bằng nút trên màn hình', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?play=1&day=d.g06.01');
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  const hint = page.locator('.g-key-hint');
  await expect.poll(async () => {
    if (await hint.count()) return true;
    await page.evaluate(() => { const g = window.__game!; const s = g.state() as unknown as { ui: { dialogue: string | null; narrator: string | null } }; if (s.ui.dialogue || s.ui.narrator || !g.ready()) g.botStep({ name: 'Bot' }); });
    return false;
  }, { timeout: 90_000, intervals: [200] }).toBe(true);
  await expect(hint).toContainText('1/3');
  // bước 1: chạy thật (đi lại không đổi so với trước)
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('KeyW');
  await expect(hint).toContainText('2/3', { timeout: 60_000 });
  await page.keyboard.up('KeyW');
  await page.keyboard.up('ShiftLeft');
  await expect(hint).toContainText('Máy ảnh');
  await page.screenshot({ path: `${OUT}/tutorial-photo-step.png` });
  // bước 2: mở máy → chụp → đóng, toàn bằng nút
  await page.locator('[data-act="camera-open"]').first().click();
  await expect(hint).toHaveCount(0);
  await page.locator('[data-act="cam-shutter"]').click();
  await expect(page.getByTestId('photo-review')).toBeVisible({ timeout: 30_000 });
  await page.locator('[data-act="cam-exit"]').click();
  await expect(hint).toContainText('3/3', { timeout: 30_000 });
  expect(errors).toEqual([]);
});

test('đang cầm máy ảnh: không còn nút "Đi tiếp", cốt truyện không nhảy tiếp', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?play=1&day=d.g06.01');
  await freeInDay(page);
  // chơi tới lúc thanh "Tự do di chuyển · Đi tiếp" hiện ra (dừng lại trước khi bot bấm nó)
  const next = page.locator('[data-act="free-continue"]');
  await expect.poll(async () => {
    if (await next.count()) return true;
    await page.evaluate(() => window.__game!.botStep({ name: 'Bot' }));
    return false;
  }, { timeout: 120_000, intervals: [250] }).toBe(true);
  const story = () => page.evaluate(() => {
    const s = window.__game!.state() as unknown as { step: string | null; ui: { dialogue: string | null; narrator: string | null } };
    return JSON.stringify([s.step, s.ui.dialogue, s.ui.narrator]);
  });
  const before = await story();
  const stale = (await next.elementHandle())!;                 // giữ lại nút cũ để thử gọi thẳng hành động

  await page.locator('[data-act="camera-open"]').first().click();
  await expect(page.getByTestId('viewfinder')).toBeVisible();
  await expect(page.getByTestId('free')).toHaveCount(0);
  await page.screenshot({ path: `${OUT}/no-free-prompt.png` });
  await stale.evaluate((el) => (el as HTMLElement).click());   // hành động freeContinue bị chặn ở game.ts
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1200);
  await expect(page.getByTestId('viewfinder')).toBeVisible();
  expect(await story()).toBe(before);

  await page.locator('[data-act="cam-close"]').click();
  await expect(next).toBeVisible();                           // đóng máy thì lời mời "Đi tiếp" còn nguyên
  expect(await story()).toBe(before);
  expect(errors).toEqual([]);
});

test('đầy bộ nhớ: xóa bớt ngay tại màn xem lại, đổi thẻ nhớ trong Tiệm Ký Ức tăng ô', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?play=1&day=d.g06.01');
  await freeInDay(page);
  await page.locator('[data-act="camera-open"]').first().click();
  for (let i = 0; i < 11; i++) {
    await page.locator('[data-act="cam-shutter"]').click();
    await expect(page.getByTestId('photo-review')).toBeVisible({ timeout: 30_000 });
    await page.locator('[data-act="cam-save"]').click();
    if (i < 10) {
      await expect(page.getByTestId('review-message')).toContainText('Đã lưu');
      await page.locator('[data-act="cam-retake"]').click();
    }
  }
  await expect(page.getByTestId('review-full')).toBeVisible();
  await expect(page.getByTestId('review-full').getByTestId('free-photo')).toHaveCount(10);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/full-memory.png` });
  const del = page.getByTestId('review-full').locator('[data-act="free-delete"]').first();
  await del.click();
  await page.getByTestId('review-full').getByRole('button', { name: 'Xóa hẳn?' }).click();
  await expect(page.getByTestId('review-full')).toHaveCount(0);
  await page.locator('[data-act="cam-save"]').click();
  await expect(page.getByTestId('review-message')).toContainText('Đã lưu');
  await page.locator('[data-act="cam-exit"]').click();

  await page.locator('[data-act="shop-demo"]').click();
  await page.locator('[data-act="shop-item-utl_photo_card"]').first().click();
  await expect(page.getByTestId('shop-photo-card-bought')).toBeVisible();
  await page.locator('[data-act="close-bought"]').click();
  await expect(page.locator('[data-act="shop-item-utl_photo_card"]').first()).toHaveText('Đã sở hữu');
  await page.locator('[data-testid="panel-shop-demo"] [data-act="close"]').click();
  await page.locator('[data-act="camera-open"]').first().click();
  await expect(page.getByTestId('cam-slots')).toHaveText('10/15');
  expect(errors).toEqual([]);
});

test('phòng 2026: chỉ chụp cầm tay, chân máy bị khóa, chụp và lưu được', async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?play=1');
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  await page.locator('[data-act="consent-yes"]').click({ timeout: 30_000 });
  await expect.poll(async () => {
    const open = page.locator('[data-act="camera-open"]');
    if (await open.count()) return true;
    await page.evaluate(() => window.__game!.botStep({ name: 'Bot' }));
    return false;
  }, { timeout: 90_000, intervals: [200] }).toBe(true);
  await page.locator('[data-act="camera-open"]').first().click();
  await expect(page.locator('[data-act="cam-mode-tripod"]')).toBeDisabled();
  await expect(page.getByTestId('cam-hint')).toContainText('Phòng 2026');
  await page.screenshot({ path: `${OUT}/hub-viewfinder.png` });
  await page.locator('[data-act="cam-tray-filter"]').click();
  await page.locator('[data-act="cam-filter-warm"]').click();
  await page.locator('[data-act="cam-tray-ratio"]').click();
  await page.locator('[data-act="cam-ratio-polaroid"]').click();
  await page.screenshot({ path: `${OUT}/hub-polaroid-preview.png` });
  await page.locator('[data-act="cam-shutter"]').click();
  await expect(page.getByTestId('photo-review')).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: `${OUT}/hub-polaroid-review.png` });
  await page.locator('[data-act="cam-save"]').click();
  await expect(page.getByTestId('review-message')).toContainText('Đã lưu');
  await page.locator('[data-act="cam-exit"]').click();
  expect(errors).toEqual([]);
});

/**
 * Hướng dẫn máy ảnh tự hiện đúng một lần trên mỗi trình duyệt. Các ca khác đã được đặt sẵn khóa "đã xem" (playwright.config.ts: storageState);
 * ca này mở với localStorage trống để kiểm lần đầu.
 */
test('lần đầu mở máy ảnh bảng Hướng dẫn tự hiện; đóng rồi mở lại (kể cả tải lại trang) thì không hiện nữa', async ({ browser }) => {
  test.skip(!PHOTO_MODE_CONFIG.help_enabled, 'Hướng dẫn máy ảnh đang tạm ẩn');
  test.setTimeout(240_000);
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] }, viewport: { width: 1280, height: 720 }, baseURL: 'http://localhost:5174' });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
  const seen = () => page.evaluate(() => localStorage.getItem('vky_camera_help_seen'));
  const panel = page.getByTestId('cam-help-panel');
  await page.goto('/?play=1&day=d.g06.01');
  await freeInDay(page);
  expect(await seen()).toBeNull();
  await page.locator('[data-act="camera-open"]').first().click();
  await expect(page.getByTestId('viewfinder')).toBeVisible();
  await expect(panel).toBeVisible();                                                  // tự hiện, không phải bấm "?"
  await expect(page.locator('[data-act="cam-help-pov"]')).toHaveAttribute('aria-pressed', 'true');   // mở đúng chế độ đang dùng
  await expect(page.locator('[data-act="cam-help-ok"]')).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: `${OUT}/help-lan-dau.png` });
  expect(await seen()).toBe('1');
  await page.locator('[data-act="cam-help-ok"]').click();
  await expect(panel).toHaveCount(0);
  await page.locator('[data-act="cam-close"]').click();
  await expect(page.getByTestId('viewfinder')).toHaveCount(0);
  await page.locator('[data-act="camera-open"]').first().click();
  await expect(page.getByTestId('viewfinder')).toBeVisible();
  await page.waitForTimeout(600);
  await expect(panel).toHaveCount(0);                                                 // lần hai: không tự mở
  await page.locator('[data-act="cam-help"]').click();                                // nút "? Hướng dẫn" vẫn mở được
  await expect(panel).toBeVisible();
  await page.locator('[data-act="cam-help-close"]').click();
  await page.locator('[data-act="cam-close"]').click();
  // tải lại trang: cờ còn đó nên vẫn không tự mở
  await page.reload();
  await freeInDay(page);
  await page.locator('[data-act="camera-open"]').first().click();
  await expect(page.getByTestId('viewfinder')).toBeVisible();
  await page.waitForTimeout(600);
  await expect(panel).toHaveCount(0);
  expect(errors).toEqual([]);
  await context.close();
});

test('đang tạm ẩn Hướng dẫn: lần đầu mở máy ảnh không tự hiện bảng, cả hai chế độ không có nút "?"', async ({ browser }) => {
  test.skip(PHOTO_MODE_CONFIG.help_enabled, 'Hướng dẫn máy ảnh đang bật');
  test.setTimeout(240_000);
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] }, viewport: { width: 1280, height: 720 }, baseURL: 'http://localhost:5174' });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
  await page.goto('/?play=1&day=d.g06.01');
  await freeInDay(page);
  await page.locator('[data-act="camera-open"]').first().click();
  await expect(page.getByTestId('viewfinder')).toBeVisible();
  await page.waitForTimeout(600);
  const noHelp = async () => {
    await expect(page.getByTestId('cam-help-panel')).toHaveCount(0);
    await expect(page.locator('[data-act="cam-help"]')).toHaveCount(0);
  };
  await noHelp();                                                                     // Cầm tay
  await page.locator('[data-act="cam-mode-tripod"]').click();
  await expect(page.getByTestId('viewfinder')).toHaveAttribute('data-mode', 'tripod');
  await noHelp();                                                                     // Chân máy
  expect(await page.evaluate(() => localStorage.getItem('vky_camera_help_seen'))).toBeNull();
  expect(errors).toEqual([]);
  await context.close();
});
