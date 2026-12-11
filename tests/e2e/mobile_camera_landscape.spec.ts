/**
 * Phase 5 (P1-d): máy ảnh + Album trên máy cảm ứng CẦM NGANG, không lúc nào phải xoay máy.
 * Khung 4:3 ≥ 45% diện tích màn (≥ 50% ở 844×390); không nút nào đè khung, đè nhau, ra ngoài màn hay bị che; mọi nút ≥ 44×44;
 * ảnh chụp ra khớp đúng vùng trong khung ngắm, kể cả sau khi đổi cỡ màn / đổi tỉ lệ lúc đang mở máy.
 * Chỉ chạm nút trên màn hình. Cảm ứng là giả lập của Chrome — chưa thay cho điện thoại thật.
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { PHOTO_MODE_CONFIG } from '../../src/config/photoMode';

const OUT = 'shots/debug/photo';
mkdirSync(OUT, { recursive: true });

const SIZES = [
  { width: 640, height: 360 }, { width: 667, height: 320 }, { width: 844, height: 390 }, { width: 932, height: 430 }, { width: 1180, height: 820 },
  // vùng thật còn thanh trình duyệt (docs/MOBILE_GUIDELINES.md mục 6)
  { width: 800, height: 300 }, { width: 844, height: 340 },
];

const press = (page: Page, act: string) => page.locator(`[data-act="${act}"]`).first().tap();

async function openDay(page: Page) {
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
}

/** Nút trong `scope`: nhỏ hơn 44, ra ngoài màn, bị che, đè khung ngắm hoặc đè nút khác. `scrollers` = dải được phép cuộn. */
function badButtons(page: Page, scope: string, scrollers = '') {
  return page.evaluate(({ sel, skip }) => {
    const bad: string[] = [];
    // ảnh dán nghiêng vài độ trong sổ: đặt thẳng lại trong lúc đo, vì khung bao của hai nút trên cùng một tấm ảnh nghiêng luôn chờm nhau
    const tilted = [...document.querySelectorAll<HTMLElement>('.g-snap')].map((el) => [el, el.style.transform] as const);
    for (const [el] of tilted) el.style.transform = 'none';
    const frame = document.querySelector('[data-testid="cam-frame"]')?.getBoundingClientRect();
    const tray = document.querySelector('[data-testid="cam-tray"]');
    const list = [...document.querySelectorAll<HTMLElement>(`${sel} button`)]
      .filter((b) => !(skip && b.closest(skip)))
      .map((b) => ({ b, r: b.getBoundingClientRect(), name: b.dataset.act ?? b.textContent ?? '?' }))
      .filter(({ r }) => r.width > 0 && r.height > 0);
    const over = (a: DOMRect, c: DOMRect) => Math.min(a.right, c.right) - Math.max(a.left, c.left) > 0.5 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 0.5;
    for (const { b, r, name } of list) {
      if (b.offsetWidth < 44 || b.offsetHeight < 44) bad.push(`${name}: nhỏ ${b.offsetWidth}×${b.offsetHeight}`);
      if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) bad.push(`${name}: ngoài màn hình`);
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!hit || !b.contains(hit)) bad.push(`${name}: bị che bởi ${(hit as HTMLElement | null)?.outerHTML.slice(0, 70) ?? 'null'}`);
      // dải chọn bật lên được đè mép khung, mọi nút khác thì không
      // bảng Hướng dẫn là hộp thoại che cả màn nên được phủ lên khung
      if (frame && b.closest('.g-cam') && !tray?.contains(b) && !b.closest('.g-cam-help') && over(r, frame)) bad.push(`${name}: đè khung ngắm`);
    }
    list.forEach((x, i) => list.slice(i + 1).forEach((y) => { if (over(x.r, y.r)) bad.push(`${x.name} đè ${y.name}`); }));
    for (const [el, transform] of tilted) el.style.transform = transform;
    return bad;
  }, { sel: scope, skip: scrollers });
}

/** Ô Ống kính chỉ để nhìn: không được đè lên nút, nút tròn hay dải chọn nào. */
function pipClashes(page: Page) {
  return page.evaluate(() => {
    const pip = document.querySelector('[data-testid="cam-pip"]')!.getBoundingClientRect();
    const bad = pip.left < 0 || pip.top < 0 || pip.right > innerWidth || pip.bottom > innerHeight ? ['ra ngoài màn'] : [];
    for (const el of document.querySelectorAll<HTMLElement>('[data-testid="viewfinder"] button, [data-testid="stick"], [data-testid="cam-tray"]')) {
      const r = el.getBoundingClientRect();
      if (!r.width || getComputedStyle(el).visibility === 'hidden') continue;
      if (Math.min(r.right, pip.right) - Math.max(r.left, pip.left) > 0.5 && Math.min(r.bottom, pip.bottom) - Math.max(r.top, pip.top) > 0.5) bad.push(el.dataset.act ?? el.dataset.testid ?? el.className);
    }
    return bad;
  });
}

/** Nhãn bước: không đè nút nào, không đè khung ảnh, không ra ngoài màn (ẩn hẳn ở 800×300 thì bỏ qua). */
function stepsClash(page: Page) {
  return page.evaluate(() => {
    const el = document.querySelector<HTMLElement>('[data-testid="cam-steps"]');
    if (!el || getComputedStyle(el).display === 'none') return [];
    const r = el.getBoundingClientRect();
    const bad = r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight ? ['ra ngoài màn'] : [];
    const frame = document.querySelector('[data-testid="cam-frame"]')?.getBoundingClientRect();
    const others = [...document.querySelectorAll<HTMLElement>('[data-testid="viewfinder"] button, [data-testid="stick"], [data-testid="cam-pip"], [data-testid="cam-inframe"]')].map((e) => ({ n: e.dataset.act ?? e.dataset.testid ?? '?', r: e.getBoundingClientRect(), v: getComputedStyle(e).visibility }));
    if (frame) others.push({ n: 'khung ngắm', r: frame, v: 'visible' });
    for (const o of others) {
      if (!o.r.width || o.v === 'hidden') continue;
      if (Math.min(r.right, o.r.right) - Math.max(r.left, o.r.left) > 0.5 && Math.min(r.bottom, o.r.bottom) - Math.max(r.top, o.r.top) > 0.5) bad.push(`đè ${o.n}`);
    }
    return bad;
  });
}

const frameBox = async (page: Page) => (await page.getByTestId('cam-frame').boundingBox())!;

/** Khung nằm đúng giữa màn (khớp tâm ống kính), trọn trong màn, đúng tỉ lệ. Trả về phần diện tích màn. */
async function checkFrame(page: Page, aspect: number) {
  const vp = page.viewportSize()!;
  const f = await frameBox(page);
  expect(Math.abs(f.x + f.width / 2 - vp.width / 2)).toBeLessThanOrEqual(1);
  expect(Math.abs(f.y + f.height / 2 - vp.height / 2)).toBeLessThanOrEqual(1);
  expect(f.x).toBeGreaterThanOrEqual(0);
  expect(f.y).toBeGreaterThanOrEqual(0);
  expect(Math.abs(f.width / f.height - aspect)).toBeLessThan(0.02);
  return (f.width * f.height) / (vp.width * vp.height);
}

/** Cảnh 3D trần (ẩn giao diện) ngay trước khi chụp. */
async function bareScene(page: Page) {
  const style = await page.addStyleTag({ content: '.g-ui, .g-ui * { visibility: hidden !important; }' });
  const png = await page.screenshot();
  await style.evaluate((el) => (el as HTMLElement).remove());
  return png.toString('base64');
}

/**
 * So ảnh vừa chụp với cảnh trong khung: đúng khung phải giống hơn hẳn so với cắt rộng/hẹp hơn hay lệch theo mỗi hướng.
 * (Cảnh có người đi lại nên không so từng điểm ảnh.)
 */
async function expectPhotoMatchesFrame(page: Page, scene: string, frame: { x: number; y: number; width: number; height: number }) {
  const diff = await page.evaluate(async ({ scene: png, frame: f }) => {
    const load = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
    const shot = await load(`data:image/png;base64,${png}`);
    const photo = await load(document.querySelector<HTMLImageElement>('.g-review-print img')!.src);
    const k = shot.naturalWidth / innerWidth;
    const W = 96, H = Math.round((W * photo.naturalHeight) / photo.naturalWidth);
    const pixels = (img: HTMLImageElement, x: number, y: number, w: number, h: number) => {
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const g = c.getContext('2d')!;
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, x, y, w, h, 0, 0, W, H);
      return g.getImageData(0, 0, W, H).data;
    };
    const want = pixels(photo, 0, 0, photo.naturalWidth, photo.naturalHeight);
    const at = (scale: number, dx: number, dy: number) => {
      const w = f.width * scale, h = f.height * scale;
      const got = pixels(shot, (f.x + f.width / 2 - w / 2 + dx * f.width) * k, (f.y + f.height / 2 - h / 2 + dy * f.height) * k, w * k, h * k);
      let sum = 0;
      for (let i = 0; i < want.length; i += 4) sum += Math.abs(want[i] - got[i]) + Math.abs(want[i + 1] - got[i + 1]) + Math.abs(want[i + 2] - got[i + 2]);
      return sum / (want.length * 0.75);
    };
    return { exact: at(1, 0, 0), others: { hep: at(0.92, 0, 0), rong: at(1.05, 0, 0), trai: at(1, -0.05, 0), phai: at(1, 0.05, 0), tren: at(1, 0, -0.03), duoi: at(1, 0, 0.03) } };
  }, { scene, frame });
  for (const [name, v] of Object.entries(diff.others)) expect(diff.exact, `khớp khung hơn bản cắt "${name}": ${JSON.stringify(diff)}`).toBeLessThan(v * 0.7);
}

async function newPhone(open: (o: object) => Promise<BrowserContext>, viewport: { width: number; height: number }) {
  const context = await open({ viewport, hasTouch: true, isMobile: true, acceptDownloads: true, baseURL: `http://localhost:${process.env.PW_PORT || 5174}` });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { context, page, errors };
}

const TRAYS = {
  ratio: ['cam-ratio-4:3', 'cam-ratio-1:1', 'cam-ratio-16:9', 'cam-ratio-polaroid'],
  filter: ['cam-filter-standard', 'cam-filter-film', 'cam-filter-warm', 'cam-filter-bw', 'cam-filter-cool'],
  pose: ['cam-part-pose', 'cam-part-face', 'cam-pose-stand', 'cam-pose-peace', 'cam-pose-wave', 'cam-pose-sit', 'cam-pose-think', 'cam-pose-cool'],
  timer: ['cam-timer-3', 'cam-timer-5', 'cam-timer-10'],
};

for (const vp of SIZES) {
  const tag = `${vp.width}x${vp.height}`;
  test(`cầm ngang ${tag}: khung ngắm lớn, chụp → xem lại → lưu → thấy trong Album`, async ({ browser }) => {
    test.setTimeout(360_000);
    const { context, page, errors } = await newPhone((o) => browser.newContext(o), vp);
    const shot = (name: string) => page.screenshot({ path: `${OUT}/ngang-${tag}-${name}.png` });
    const low = vp.height <= 520;
    /** Mở một dải chọn: mọi lựa chọn thấy trọn và bấm được ngay (không giấu sau mép cuộn), rồi đóng lại. */
    const checkTray = async (tray: keyof typeof TRAYS) => {
      await press(page, `cam-tray-${tray}`);
      await page.waitForTimeout(250);
      await shot(`2-dai-chon-${tray}`);
      for (const act of TRAYS[tray]) await expect(page.locator(`[data-act="${act}"]`)).toBeInViewport({ ratio: 1 });
      expect(await badButtons(page, '[data-testid="viewfinder"]')).toEqual([]);
      await press(page, `cam-tray-${tray}`);
      await expect(page.getByTestId('cam-tray')).toHaveCount(0);
    };
    await openDay(page);

    // ---- Cầm tay ----
    await press(page, 'camera-open');
    await expect(page.getByTestId('viewfinder')).toBeVisible();
    await page.waitForTimeout(600);
    await shot('1-cam-tay');
    const share = await checkFrame(page, 4 / 3);
    const f = await frameBox(page);
    console.log(`KHUNG ${tag}: ${Math.round(f.width)}×${Math.round(f.height)} = ${(share * 100).toFixed(1)}%`);
    expect(share).toBeGreaterThanOrEqual(vp.width === 844 && vp.height === 390 ? 0.5 : 0.45);
    expect(await badButtons(page, '[data-testid="viewfinder"]')).toEqual([]);
    if (low) await expect(page.getByTestId('stick')).toBeHidden();       // điện thoại: cầm tay không có nút tròn che khung
    await expect(page.locator('[data-act="cam-album"]')).toContainText('🖼️');
    await checkTray('ratio');
    await checkTray('filter');

    // ---- Chân máy ----
    await press(page, 'cam-mode-tripod');
    await expect(page.getByTestId('viewfinder')).toHaveAttribute('data-mode', 'tripod');
    await page.waitForTimeout(600);
    await shot('3-chan-may');
    await checkFrame(page, 4 / 3);
    expect(await badButtons(page, '[data-testid="viewfinder"]')).toEqual([]);
    expect(await stepsClash(page)).toEqual([]);
    const helpCount = PHOTO_MODE_CONFIG.help_enabled ? 1 : 0;                                   // đang tạm ẩn Hướng dẫn thì không có "?"
    await expect(page.locator('[data-act="cam-help"]')).toHaveCount(helpCount);                 // "?" có ở cả bước canh góc
    await expect(page.getByTestId('stick')).toBeVisible();
    if (low) {
      expect(await page.getByTestId('stick').evaluate((e) => getComputedStyle(e).opacity)).toBe('0.6');
      const stick = (await page.getByTestId('stick').boundingBox())!;
      for (const b of await page.locator('[data-testid="viewfinder"] button').all()) {
        const r = (await b.boundingBox())!;
        const touching = Math.min(r.x + r.width, stick.x + stick.width) - Math.max(r.x, stick.x) > 0.5 && Math.min(r.y + r.height, stick.y + stick.height) - Math.max(r.y, stick.y) > 0.5;
        expect(touching, `nút tròn chạm ${await b.getAttribute('data-act')}`).toBe(false);
      }
    }
    await checkTray('pose');
    await checkTray('timer');
    // bảng Hướng dẫn: Đóng thấy ngay, không phải cuộn; mọi nút bấm được
    if (PHOTO_MODE_CONFIG.help_enabled) {
      await press(page, 'cam-help');
      await page.waitForTimeout(250);
      await shot('3-huong-dan');
      await expect(page.locator('[data-act="cam-help-close"]')).toBeInViewport({ ratio: 1 });
      expect(await badButtons(page, '[data-testid="cam-help-panel"]')).toEqual([]);
      await press(page, 'cam-help-close');
    }
    // ô "Tạo dáng" phần Mặt: đủ tám mặt, không phải cuộn
    await press(page, 'cam-tray-pose');
    await press(page, 'cam-part-face');
    await page.waitForTimeout(250);
    await shot('2-dai-chon-mat');
    for (const id of ['auto', 'happy', 'wink', 'laugh', 'shy', 'cool', 'pout', 'surprised']) await expect(page.locator(`[data-act="cam-face-${id}"]`)).toBeInViewport({ ratio: 1 });
    expect(await badButtons(page, '[data-testid="viewfinder"]')).toEqual([]);
    await press(page, 'cam-part-pose');
    await press(page, 'cam-tray-pose');
    // Đặt máy: chưa đếm giờ, nhìn qua ống kính, thấy mình đã vào khung chưa; "?" vẫn có
    await press(page, 'cam-shutter');
    await expect(page.locator('[data-act="cam-mode-tripod"]')).toHaveAttribute('data-state', 'placed');
    await expect(page.getByTestId('viewfinder')).toHaveAttribute('data-step', 'stand');
    await expect(page.getByTestId('cam-countdown')).toHaveCount(0);
    await expect(page.getByTestId('cam-frame')).toHaveCount(1);
    await expect(page.getByTestId('cam-inframe')).toBeVisible();
    await expect(page.locator('[data-act="cam-help"]')).toHaveCount(helpCount);
    await page.waitForTimeout(400);
    await shot('3a-canh-minh');
    expect(await badButtons(page, '[data-testid="viewfinder"]')).toEqual([]);
    expect(await stepsClash(page)).toEqual([]);
    // Nhìn quanh rồi Chụp: đang đếm thì có ô Ống kính, "?" nhường chỗ; báo đã vào khung chưa
    await press(page, 'cam-view');
    await expect(page.getByTestId('cam-pip')).toBeVisible();
    if (low) await expect(page.locator('[data-act="cam-help"]')).toBeHidden();
    await press(page, 'cam-shutter');
    await expect(page.getByTestId('cam-countdown')).toBeVisible();
    await expect(page.getByTestId('cam-inframe')).toBeVisible();
    await expect(page.getByTestId('cam-pip')).toBeVisible();
    if (low) await expect(page.locator('[data-act="cam-help"]')).toBeHidden();                  // đang đếm: ẩn
    await page.waitForTimeout(300);
    await shot('3b-dang-dem');
    expect(await pipClashes(page)).toEqual([]);
    expect(await badButtons(page, '[data-testid="viewfinder"]')).toEqual([]);
    expect(await stepsClash(page)).toEqual([]);
    await press(page, 'cam-shutter');                                                           // hủy đếm → về bước canh mình, nhìn qua ống kính
    await expect(page.getByTestId('cam-countdown')).toHaveCount(0);
    await expect(page.getByTestId('viewfinder')).toHaveAttribute('data-step', 'stand');
    await expect(page.getByTestId('cam-frame')).toHaveCount(1);
    expect(await badButtons(page, '[data-testid="viewfinder"]')).toEqual([]);
    // nhìn quanh: đổi dáng khi có ô Ống kính, dải chọn mở ra không bị ô đè
    await press(page, 'cam-view');
    await expect(page.getByTestId('cam-frame')).toHaveCount(0);
    await press(page, 'cam-tray-pose');
    await page.waitForTimeout(250);
    await shot('3b-dai-dang-khi-co-o-ong-kinh');
    expect(await pipClashes(page)).toEqual([]);
    await press(page, 'cam-tray-pose');
    await press(page, 'cam-view');
    await expect(page.getByTestId('cam-frame')).toHaveCount(1);
    await shot('3c-da-dat-may');
    expect(await badButtons(page, '[data-testid="viewfinder"]')).toEqual([]);
    await press(page, 'cam-mode-pov');

    // ---- chụp → xem lại → lưu ----
    await page.waitForTimeout(600);
    const scene = await bareScene(page);
    const frame = await frameBox(page);
    await press(page, 'cam-shutter');
    await expect(page.getByTestId('photo-review')).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(500);
    await shot('4-xem-lai');
    await expectPhotoMatchesFrame(page, scene, frame);
    expect(await badButtons(page, '[data-testid="photo-review"]')).toEqual([]);
    await press(page, 'cam-save');
    await expect(page.getByTestId('review-message')).toContainText('Đã lưu');
    await page.waitForTimeout(300);
    expect(await badButtons(page, '[data-testid="photo-review"]')).toEqual([]);      // thêm dòng báo vẫn không đẩy nút nào ra ngoài
    await press(page, 'cam-retake');
    await expect(page.getByTestId('cam-slots')).toHaveText('1/10');

    // ---- Album: lưới ảnh, xem một ảnh, ghi chú ----
    await press(page, 'cam-album');
    await expect(page.getByTestId('panel-album')).toBeVisible();
    await expect(page.locator('[data-testid="free-photo"] img')).toHaveCount(1);
    await page.waitForTimeout(600);
    await shot('5-album');
    const ALBUM = '[data-testid="panel-album"]', BARS = '.g-sticker-bar, .g-paper-bar, .g-free-decor';
    expect(await badButtons(page, ALBUM, BARS)).toEqual([]);
    for (const act of ['free-prev', 'free-next', 'free-add-note', 'close']) await expect(page.locator(`${ALBUM} [data-act="${act}"]`)).toBeInViewport({ ratio: 1 });
    await press(page, 'free-next');
    await expect(page.locator('[data-testid="free-slot-empty"]').first()).toBeVisible();
    await page.waitForTimeout(600);
    expect(await badButtons(page, ALBUM, BARS)).toEqual([]);
    await press(page, 'free-prev');
    await page.waitForTimeout(600);
    await press(page, 'free-view');
    await expect(page.getByTestId('free-big')).toBeVisible();
    await page.waitForTimeout(400);
    await shot('6-album-mot-anh');
    expect(await badButtons(page, '.g-free-viewer')).toEqual([]);
    await press(page, 'free-decorate');
    await page.waitForTimeout(300);
    await shot('7-album-trang-tri');
    expect(await badButtons(page, '.g-free-viewer', '.g-free-decor')).toEqual([]);
    await press(page, 'free-back');
    await press(page, 'free-add-note');
    await expect(page.getByTestId('free-note-editor')).toBeVisible();
    await page.waitForTimeout(300);
    await shot('8-album-ghi-chu');
    expect(await badButtons(page, '[data-testid="free-note-editor"]')).toEqual([]);
    await page.locator('[data-act="free-note-input"]').fill('Giờ ra chơi');
    await press(page, 'free-note-done');
    await expect(page.getByTestId('free-note')).toHaveText('Giờ ra chơi');
    // tab Kỷ niệm: vẫn là sổ mở hai trang cạnh nhau
    await press(page, 'album-tab-story');
    await page.waitForTimeout(400);
    await shot('9-album-ky-niem');
    expect(await badButtons(page, `${ALBUM} .g-album-head`)).toEqual([]);
    const leaves = await page.locator('.g-album-leaf').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
    expect(Math.abs(leaves[0] - leaves[1])).toBeLessThanOrEqual(1);
    await press(page, 'close');
    await expect(page.locator('[data-act="camera-open"]').first()).toBeVisible();

    expect(page.viewportSize()).toEqual(vp);                                          // cả ca không xoay máy
    await expect(page.getByTestId('rotate-gate')).toHaveCount(0);
    expect(errors).toEqual([]);
    await context.close();
  });
}

test('đang mở máy mà đổi cỡ màn, lật máy có tai thỏ, đổi tỉ lệ: khung tính lại và ảnh vẫn khớp khung', async ({ browser }) => {
  test.setTimeout(300_000);
  const { context, page, errors } = await newPhone((o) => browser.newContext(o), { width: 844, height: 390 });
  await openDay(page);
  await press(page, 'camera-open');
  await expect(page.getByTestId('viewfinder')).toBeVisible();

  // thanh trình duyệt hiện ra / thu lại
  for (const vp of [{ width: 844, height: 340 }, { width: 667, height: 320 }, { width: 932, height: 430 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(vp);
    await expect.poll(async () => Math.round((await frameBox(page)).height), { message: `khung ở ${vp.width}×${vp.height}` }).toBe(vp.height - 24);
    await checkFrame(page, 4 / 3);
    expect(await badButtons(page, '[data-testid="viewfinder"]')).toEqual([]);
  }

  // tai thỏ một bên, lật 180° sang bên kia (cỡ màn không đổi), rồi kiểu iPhone (hai bên + vạch đáy)
  const cdp = await context.newCDPSession(page);
  await page.setViewportSize({ width: 667, height: 375 });
  for (const insets of [{ left: 44, right: 0, bottom: 0 }, { left: 0, right: 44, bottom: 0 }, { left: 47, right: 47, bottom: 21 }]) {
    await cdp.send('Emulation.setSafeAreaInsetsOverride' as never, { insets } as never);
    const side = Math.max(128 + insets.left, 124 + insets.right);       // 124 = PHONE_FRAME.right (cột phải rộng thêm chỗ cho nút "?")
    await expect.poll(async () => Math.round((await frameBox(page)).width), { message: JSON.stringify(insets) }).toBe(667 - 2 * side);
    await checkFrame(page, 4 / 3);
    await press(page, 'cam-mode-tripod');
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/ngang-tai-tho-${insets.left}-${insets.right}.png` });
    expect(await badButtons(page, '[data-testid="viewfinder"]')).toEqual([]);
    await press(page, 'cam-mode-pov');
  }
  await cdp.send('Emulation.setSafeAreaInsetsOverride' as never, { insets: {} } as never);
  await page.setViewportSize({ width: 844, height: 390 });

  // đổi tỉ lệ: ảnh ra đúng tỉ lệ và đúng vùng trong khung
  for (const [id, aspect] of [['16:9', 16 / 9], ['1:1', 1]] as const) {
    await press(page, 'cam-tray-ratio');
    await press(page, `cam-ratio-${id}`);
    await press(page, 'cam-tray-ratio');
    await expect.poll(async () => { const b = await frameBox(page); return Math.abs(b.width / b.height - aspect) < 0.02; }).toBe(true);
    await page.waitForTimeout(500);
    await checkFrame(page, aspect);
    expect(await badButtons(page, '[data-testid="viewfinder"]')).toEqual([]);
    const scene = await bareScene(page);
    const frame = await frameBox(page);
    await press(page, 'cam-shutter');
    await expect(page.getByTestId('photo-review')).toBeVisible({ timeout: 60_000 });
    await expect.poll(() => page.locator('.g-review-print img').evaluate((i) => (i as HTMLImageElement).naturalWidth / (i as HTMLImageElement).naturalHeight)).toBeCloseTo(aspect, 1);
    await expectPhotoMatchesFrame(page, scene, frame);
    await press(page, 'cam-retake');
  }
  // Polaroid: cả tấm giấy trắng nằm trong màn và không chạm hai cột nút
  await press(page, 'cam-tray-ratio');
  await press(page, 'cam-ratio-polaroid');
  await press(page, 'cam-tray-ratio');
  await page.waitForTimeout(400);
  const paper = (await page.locator('.g-cam-paper').boundingBox())!;
  expect(paper.y).toBeGreaterThanOrEqual(0);
  expect(paper.y + paper.height).toBeLessThanOrEqual(390);
  expect(paper.x).toBeGreaterThanOrEqual(120);
  expect(paper.x + paper.width).toBeLessThanOrEqual(844 - 96);
  expect(errors).toEqual([]);
  await context.close();
});

test('667×320: bộ nhớ đầy, xóa bớt ngay tại màn xem lại mà không phải xoay máy', async ({ browser }) => {
  test.setTimeout(300_000);
  const { context, page, errors } = await newPhone((o) => browser.newContext(o), { width: 667, height: 320 });
  await openDay(page);
  await press(page, 'camera-open');
  for (let i = 0; i < 11; i++) {
    await press(page, 'cam-shutter');
    await expect(page.getByTestId('photo-review')).toBeVisible({ timeout: 60_000 });
    await press(page, 'cam-save');
    if (i < 10) {
      await expect(page.getByTestId('review-message')).toContainText('Đã lưu');
      await press(page, 'cam-retake');
    }
  }
  const full = page.getByTestId('review-full');
  await expect(full.getByTestId('free-photo')).toHaveCount(10);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/ngang-667x320-bo-nho-day.png` });
  expect(await badButtons(page, '[data-testid="photo-review"]', '.g-free-pick')).toEqual([]);   // lưới chọn ảnh là vùng cuộn duy nhất
  await full.locator('[data-act="free-delete"]').first().tap();
  await full.getByRole('button', { name: 'Xóa hẳn?' }).tap();
  await expect(full).toHaveCount(0);
  await press(page, 'cam-save');
  await expect(page.getByTestId('review-message')).toContainText('Đã lưu');
  expect(errors).toEqual([]);
  await context.close();
});
