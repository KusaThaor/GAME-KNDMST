/**
 * Màn nhắc xoay ngang: chỉ hiện trên máy cảm ứng đang cầm dọc; laptop không bao giờ thấy.
 * Playwright có navigator.webdriver nên gate tự tắt — muốn thử gate phải thêm ?rotategate=1.
 * Cảm ứng ở đây là MÔ PHỎNG của Chrome (hasTouch + isMobile), chưa phải điện thoại thật.
 */
import { expect, test, type Page } from '@playwright/test';
import { firstTouch } from './helpers/boot';
import { applyTextZoom, BIG_TEXT, expectCleanLayout, openGame, PHONE_SIZES } from './helpers/mobile';

const PORTRAIT = { width: 390, height: 844 };
const LANDSCAPE = { width: 844, height: 390 };

const gate = (page: Page) => page.locator('[data-testid="rotate-gate"]');

/** Mở game và chờ giao diện sẵn sàng (để ca "không thấy gate" không đạt chỉ vì trang chưa kịp vẽ). */
async function open(page: Page, query = '') {
  await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
  await page.goto(`/?play=1${query}`);
  await expect(page.locator('.g-ui[data-ready="true"]')).toBeAttached({ timeout: 60_000 });
}

test.describe('máy cảm ứng (điện thoại mô phỏng)', () => {
  test.use({ viewport: PORTRAIT, hasTouch: true, isMobile: true });

  test('dọc thì hiện, xoay ngang thì gỡ khỏi trang, dọc lại thì hiện lại', async ({ page }) => {
    await open(page, '&rotategate=1');
    await expect(gate(page)).toBeVisible();
    await expect(gate(page)).toContainText('Xoay ngang điện thoại để tiếp tục hành trình');
    await expect(gate(page)).toContainText('Không xoay được? Hãy tắt Khóa xoay màn hình.');
    await page.screenshot({ path: 'shots/rotate-gate/doc.png' });

    await page.setViewportSize(LANDSCAPE);
    await expect(gate(page)).toHaveCount(0);

    await page.setViewportSize(PORTRAIT);
    await expect(gate(page)).toBeVisible();
  });

  test('phủ kín màn, nằm trên cả lời dẫn mở đầu, chạm không lọt xuống game', async ({ page }) => {
    await open(page, '&rotategate=1');
    await expect(page.locator('[data-testid="narrator-banner"], [data-testid="dialogue"]').first()).toBeAttached({ timeout: 30_000 });   // lời dẫn mở đầu: giao diện thật đầu tiên
    await expect(gate(page)).toBeVisible();
    // bốn góc và giữa màn đều trúng gate
    const covered = await page.evaluate(() => {
      const w = innerWidth, h = innerHeight;
      return [[2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3], [w / 2, h / 2]]
        .every(([x, y]) => !!document.elementFromPoint(x, y)?.closest('[data-testid="rotate-gate"]'));
    });
    expect(covered).toBe(true);
    // #app là nơi game nghe chạm: không được nhận gì từ gate
    await page.evaluate(() => {
      const w = window as unknown as { __leaked: string[] };
      w.__leaked = [];
      for (const type of ['pointerdown', 'touchstart', 'click']) document.getElementById('app')!.addEventListener(type, () => w.__leaked.push(type));
    });
    await page.touchscreen.tap(195, 600);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => (window as unknown as { __leaked: string[] }).__leaked)).toEqual([]);
  });

  test('đang gõ trong ô nhập chữ thì không hiện (bàn phím ảo làm đổi cỡ màn), gõ xong dọc thì hiện lại', async ({ page }) => {
    await page.setViewportSize(LANDSCAPE);
    await open(page, '&rotategate=1');
    await firstTouch(page);
    // ô tên hiện sau các câu mở đầu trong phòng → đọc qua bằng Space
    const name = page.locator('[data-act="name"]');
    await expect.poll(async () => {
      if (!(await name.count())) await page.keyboard.press('Space');
      return name.count();
    }, { timeout: 60_000, intervals: [300] }).toBe(1);
    // bảng hiện dần từ visibility:hidden — focus sớm quá thì trình duyệt tự bỏ focus, nên chờ hiện xong (opacity ghi thẳng = 1)
    await expect.poll(() => page.locator('[data-testid="profile"]').evaluate((el) => (el as HTMLElement).style.opacity)).toBe('1');
    await name.focus();
    await page.setViewportSize(PORTRAIT);
    await expect(name).toBeFocused();
    await page.waitForTimeout(300);
    await expect(gate(page)).toHaveCount(0);

    await name.blur();
    await expect(gate(page)).toBeVisible();
  });

  test('người chơi thật (giả navigator.webdriver = false): không cần tham số vẫn hiện; ?rotategate=0 tắt hẳn', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'webdriver', { configurable: true, get: () => false });
      localStorage.setItem('vku.identity', JSON.stringify({ mode: 'guest' }));   // người chơi thật đã chọn "chơi thử" ở trang giới thiệu
    });
    await open(page);
    await expect(gate(page)).toBeVisible();

    await open(page, '&rotategate=0');
    await page.waitForTimeout(300);
    await expect(gate(page)).toHaveCount(0);
  });

  test('bot kiểm thử (navigator.webdriver) không có rotategate → tự tắt', async ({ page }) => {
    await open(page);
    expect(await page.evaluate(() => navigator.webdriver)).toBe(true);
    await page.waitForTimeout(300);
    await expect(gate(page)).toHaveCount(0);
  });
});

// ---------------- Mobile v3: nút "Xoay ngang & Toàn màn hình" + lời mời mở bằng Chrome/Safari ----------------
const goButton = (page: Page) => page.locator('[data-act="rotate-fullscreen"]');
const fallback = (page: Page) => page.locator('[data-testid="rotate-fallback"]');
const hint = (page: Page) => page.locator('[data-testid="inapp-hint"]');
const card = (page: Page) => page.locator('[data-testid="inapp-card"]');

type FsMode = 'ok' | 'deny' | 'deny-lock' | 'hang';
/** Giả trình duyệt cho/từ chối toàn màn và khóa ngang (Chrome headless không khóa được hướng thật). Ghi lại từng lần gọi. */
const fakeFullscreen = (page: Page, mode: FsMode) => page.addInitScript((m) => {
  const w = window as unknown as { __fs: string[]; __active: boolean[] };
  w.__fs = []; w.__active = [];
  let el: Element | null = null;
  Object.defineProperty(Document.prototype, 'fullscreenEnabled', { configurable: true, get: () => true });
  Object.defineProperty(Document.prototype, 'fullscreenElement', { configurable: true, get: () => el });
  Element.prototype.requestFullscreen = function () {
    w.__fs.push('request');
    w.__active.push(navigator.userActivation?.isActive ?? true);                       // còn nằm trong thao tác của người chơi không
    if (m === 'deny') return Promise.reject(new TypeError('denied'));
    if (m === 'hang') return new Promise(() => {});
    return new Promise((ok) => setTimeout(() => { el = this; document.dispatchEvent(new Event('fullscreenchange')); ok(); }, 30));
  };
  (ScreenOrientation.prototype as unknown as { lock: (d: string) => Promise<void> }).lock = (d) => {
    w.__fs.push(`lock:${d}`);
    return m === 'deny-lock' ? Promise.reject(new DOMException('no', 'NotSupportedError')) : Promise.resolve();
  };
}, mode);
const fsCalls = (page: Page) => page.evaluate(() => (window as unknown as { __fs: string[] }).__fs);

test.describe('nút Xoay ngang & Toàn màn hình', () => {
  test.use({ viewport: PORTRAIT, hasTouch: true, isMobile: true });

  test('bấm: đúng một lần xin toàn màn (trong thao tác của người chơi) + khóa ngang; đang toàn màn mà vẫn dọc thì bấm lại chỉ khóa lại', async ({ page }) => {
    await fakeFullscreen(page, 'ok');
    await open(page, '&rotategate=1&fullscreen=1');
    await expect(goButton(page)).toHaveText('Xoay ngang & Toàn màn hình');
    expect((await goButton(page).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await goButton(page).tap();                                                        // cũng là lần chạm đầu: initFullscreen nghe pointerup
    await expect.poll(() => fsCalls(page)).toEqual(['request', 'lock:landscape']);
    expect(await page.evaluate(() => (window as unknown as { __active: boolean[] }).__active)).toEqual([true]);
    await page.waitForTimeout(300);
    expect(await fsCalls(page)).toEqual(['request', 'lock:landscape']);
    await expect(fallback(page)).toHaveCount(0);

    await goButton(page).tap();
    await expect.poll(() => fsCalls(page)).toEqual(['request', 'lock:landscape', 'lock:landscape']);
    await page.setViewportSize(LANDSCAPE);                                             // máy quay ngang
    await expect(gate(page)).toHaveCount(0);
    await page.setViewportSize(PORTRAIT);
    await expect(gate(page)).toBeVisible();
    await expect(fallback(page)).toHaveCount(0);                                       // lần hiện mới bắt đầu sạch
  });

  for (const [mode, name] of [['deny', 'từ chối toàn màn'], ['deny-lock', 'không cho khóa ngang'], ['hang', 'không trả lời'], ['ok', 'nhận lời mà màn vẫn dọc']] as const) {
    test(`${name} → hiện cách tự xoay, không im lặng, không lỗi`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await fakeFullscreen(page, mode);
      await open(page, '&rotategate=1&fullscreen=1');
      await goButton(page).tap();
      await expect(fallback(page)).toBeVisible({ timeout: 3_000 });
      await expect(fallback(page)).toContainText('tắt Khóa xoay');
      await expect(gate(page)).toContainText('Không xoay được? Hãy tắt Khóa xoay màn hình.');
      expect(errors).toEqual([]);
    });
  }

  test('máy không có toàn màn (iPhone) hoặc bot không có ?fullscreen=1 → không có nút', async ({ page }) => {
    await open(page, '&rotategate=1');
    await expect(gate(page)).toBeVisible();
    await expect(goButton(page)).toHaveCount(0);
    await page.addInitScript(() => Object.defineProperty(Document.prototype, 'fullscreenEnabled', { configurable: true, get: () => false }));
    await open(page, '&rotategate=1&fullscreen=1');
    await expect(gate(page)).toBeVisible();
    await expect(goButton(page)).toHaveCount(0);
  });
});

const ZALO_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-A536E; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.6367.82 Mobile Safari/537.36 Zalo android/12110 ZaloTheme/light ZaloLanguage/vi';
const MESSENGER_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/MessengerForiOS;FBAV/452.0.0.33.109;FBDV/iPhone14,5]';
/** Đọc qua lời mở đầu tới ô nhập tên (không thẻ nào chặn giữa chừng). */
const toNameBox = (page: Page) => expect.poll(async () => {
  if (!(await page.locator('[data-act="name"]').count())) await page.keyboard.press('Space');
  return page.locator('[data-act="name"]').count();
}, { timeout: 60_000, intervals: [300] }).toBe(1);

test.describe('trình duyệt nhúng Android (Zalo)', () => {
  test.use({ viewport: PORTRAIT, hasTouch: true, isMobile: true, userAgent: ZALO_ANDROID });

  test('màn nhắc xoay có link mở Chrome giữ nguyên địa chỉ; "Chơi tiếp ở đây" nhớ trong phiên', async ({ page }) => {
    await open(page, '&rotategate=1&inapp=1&ref=a%26b');
    await expect(hint(page)).toContainText('Mở bằng Chrome để ẩn thanh địa chỉ và chơi toàn màn hình');
    await expect(hint(page)).toHaveAttribute('data-app', 'zalo');
    const href = await page.locator('[data-act="inapp-open"]').getAttribute('href');
    const url = `${page.url()}&from=inapp`;                        // from=inapp: Chrome không đếm lại người này
    expect(href).toBe(`intent://${url.slice('http://'.length)}#Intent;scheme=http;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`);
    await page.locator('[data-act="inapp-close"]').tap();
    await expect(hint(page)).toHaveCount(0);
    await expect(gate(page)).toBeVisible();
    await page.reload();
    await expect(gate(page)).toBeVisible({ timeout: 60_000 });
    await expect(hint(page)).toHaveCount(0);
  });

  test('vừa màn 360×640 và 390×844 ở chữ ×1 và ×1,3, kể cả khi hiện thêm cách tự xoay', async ({ page }) => {
    test.setTimeout(120_000);
    await fakeFullscreen(page, 'deny');
    await open(page, '&rotategate=1&inapp=1&fullscreen=1');
    const check = async (tag: string) => {
      for (const k of [1, BIG_TEXT]) for (const vp of [{ width: 360, height: 640 }, PORTRAIT]) {
        await page.setViewportSize(vp);
        await applyTextZoom(page, k);
        await page.waitForTimeout(250);
        const where = `${tag} ${vp.width}×${vp.height} ×${k}`;
        await expectCleanLayout(page, where, '[data-testid="rotate-gate"]');
        expect(await gate(page).evaluate((el) => el.scrollHeight - el.clientHeight), `${where}: phải cuộn`).toBeLessThanOrEqual(1);
        await page.screenshot({ path: `shots/rotate-gate/${tag}-${vp.width}-${k}.png` });
      }
    };
    await check('loi-moi');
    await goButton(page).tap();
    await expect(fallback(page)).toBeVisible();
    await check('loi-moi-tu-choi');
  });

  test('mở link lúc đã cầm ngang: thẻ hiện ngay khi game dựng xong, trước nhập tên; chọn chơi tiếp thì đi tiếp, tải lại không hỏi nữa', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize(LANDSCAPE);
    await open(page, '&rotategate=1&inapp=1');
    await expect(card(page)).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(800);                                                    // hiệu ứng hiện thẻ xong mới đo
    for (const k of [1, BIG_TEXT]) for (const vp of PHONE_SIZES) {
      await page.setViewportSize(vp);
      await applyTextZoom(page, k);
      await page.waitForTimeout(250);
      await expectCleanLayout(page, `thẻ ${vp.width}×${vp.height} ×${k}`, '[data-testid="inapp-card"]');
    }
    await applyTextZoom(page, 1);
    await page.setViewportSize(LANDSCAPE);
    await page.screenshot({ path: 'shots/rotate-gate/the-dau-game.png' });
    await page.locator('[data-act="inapp-close"]').tap();
    await expect(card(page)).toHaveCount(0);
    await toNameBox(page);
    await page.reload();
    await expect(page.locator('.g-ui[data-ready="true"]')).toBeAttached({ timeout: 60_000 });
    await toNameBox(page);
    await expect(hint(page)).toHaveCount(0);
  });

  test('người đã có tiến trình không bị hỏi; bot không có ?inapp=1 không thấy gì', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(LANDSCAPE);
    await openGame(page, '&hub=1&inapp=1');
    await page.waitForFunction(() => window.__game!.ready(), null, { timeout: 60_000 });
    await expect(hint(page)).toHaveCount(0);
    await page.setViewportSize(PORTRAIT);
    await open(page, '&rotategate=1');
    await expect(gate(page)).toBeVisible();
    await expect(hint(page)).toHaveCount(0);
  });
});

test.describe('trình duyệt nhúng iPhone (Messenger)', () => {
  test.use({ viewport: PORTRAIT, hasTouch: true, isMobile: true, userAgent: MESSENGER_IOS });

  test('mời mở bằng Safari, không có link intent; không hiện thẻ "Thêm vào Màn hình chính"', async ({ page }) => {
    test.setTimeout(120_000);
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'webdriver', { configurable: true, get: () => false });
      localStorage.setItem('vku.identity', JSON.stringify({ mode: 'guest' }));   // người chơi thật đã chọn "chơi thử" ở trang giới thiệu
    });
    await open(page, '&fullscreen=0');
    await expect(hint(page)).toContainText('Safari');
    await expect(page.locator('[data-act="inapp-open"]')).toHaveCount(0);
    await page.screenshot({ path: 'shots/rotate-gate/iphone.png' });
    await page.setViewportSize(LANDSCAPE);
    await expect(card(page)).toContainText('Safari', { timeout: 30_000 });
    await expect(page.locator('[data-testid="a2hs-card"]')).toHaveCount(0);
    await page.setViewportSize(PORTRAIT);                                              // đóng ở màn nhắc xoay cũng là đã chọn
    await page.locator('[data-testid="rotate-gate"] [data-act="inapp-close"]').tap();
    await page.setViewportSize(LANDSCAPE);
    await expect(card(page)).toHaveCount(0);
    await toNameBox(page);
    await expect(page.locator('[data-testid="a2hs-card"]')).toHaveCount(0);
  });
});

test.describe('laptop không cảm ứng', () => {
  test.use({ viewport: { width: 1366, height: 768 }, hasTouch: false, isMobile: false });

  test('ép ?rotategate=1 vẫn không thấy, kể cả khi thu cửa sổ thành dọc', async ({ page }) => {
    await open(page, '&rotategate=1');
    await page.waitForTimeout(300);
    await expect(gate(page)).toHaveCount(0);
    await page.setViewportSize(PORTRAIT);
    await page.waitForTimeout(300);
    await expect(gate(page)).toHaveCount(0);
  });

  test('ép ?fullscreen=1&inapp=1 cũng không có nút hay lời mời nào', async ({ page }) => {
    await openGame(page, '&rotategate=1&fullscreen=1&inapp=1', false);
    await toNameBox(page);                                                             // không có thẻ chặn giữa chừng
    await expect(goButton(page)).toHaveCount(0);
    await expect(hint(page)).toHaveCount(0);
  });
});
