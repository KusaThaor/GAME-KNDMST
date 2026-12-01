/**
 * VIỆC D: Tủ đồ, Trang trí phòng, Tiệm Ký Ức trên điện thoại NGANG (cảm ứng, cao 300–340 px).
 * Nút chính + Đóng luôn thấy mà không cuộn; mỗi bảng chỉ có một vùng cuộn.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

const SIZES = [
  { width: 667, height: 320 },
  { width: 800, height: 300 },
  { width: 844, height: 340 },
] as const;

const quiet = '[data-testid="dialogue"], [data-testid="narrator-banner"]';

/** Qua màn mở đầu, đứng tự do trong Phòng 2026, giao diện ở chế độ cảm ứng. */
async function openHub(page: Page) {
  await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
  await page.goto('/?play=1');
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  await page.locator('[data-act="consent-yes"]').click({ timeout: 8_000 }).catch(() => {});
  const advanceUntil = async (done: () => Promise<boolean>) => {
    const t0 = Date.now();
    while (!(await done())) {
      if (Date.now() - t0 > 90_000) throw new Error('không tới được Phòng 2026');
      if (await page.locator(`${quiet}, [data-testid="notice"]`).count()) await page.keyboard.press('Space');
      await page.waitForTimeout(250);
    }
  };
  await advanceUntil(async () => (await page.locator('[data-act="name"]').count()) > 0);
  await page.locator('[data-act="name"]').fill('Tí');
  await page.locator('[data-act="profile-ok"]').click();
  await advanceUntil(async () => (await page.locator('[data-act="wardrobe"]').count()) > 0 && (await page.locator(quiet).count()) === 0);
  await page.waitForTimeout(1500);
  await advanceUntil(async () => (await page.locator(quiet).count()) === 0);
  // Phím Space ở trên đã chuyển game sang "bàn phím" → chạm một cái vào cảnh để về cảm ứng như máy thật.
  const vp = page.viewportSize()!;
  await page.touchscreen.tap(vp.width / 2, vp.height / 2);
  await expect(page.locator('.g-ui')).toHaveAttribute('data-device', 'touch');
  await page.waitForTimeout(500);
}

async function openPanel(page: Page, act: string, testid: string) {
  await page.locator(`[data-act="${act}"]`).tap();
  const panel = page.locator(`[data-testid="${testid}"]`);
  await expect(panel).toBeVisible();
  await page.waitForTimeout(600);                                   // hết hiệu ứng hiện bảng
  return panel;
}

/** Nằm trọn trong màn hình VÀ không bị khung cuộn nào cắt / không bị thứ khác che (không cần cuộn để bấm). */
async function expectInView(el: Locator, name: string) {
  await expect(el, name).toHaveCount(1);
  const vp = el.page().viewportSize()!;
  const b = (await el.boundingBox())!;
  expect(b, `${name}: không có khung`).not.toBeNull();
  expect(b.x, `${name}: tràn trái`).toBeGreaterThanOrEqual(0);
  expect(b.y, `${name}: tràn trên`).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width, `${name}: tràn phải`).toBeLessThanOrEqual(vp.width);
  expect(b.y + b.height, `${name}: khuất dưới`).toBeLessThanOrEqual(vp.height);
  const covered = await el.evaluate((node) => {
    const r = node.getBoundingClientRect();
    return [[0.5, 0.5], [0.5, 0.12], [0.5, 0.88], [0.15, 0.5], [0.85, 0.5]]
      .filter(([fx, fy]) => !node.contains(document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy))).length;
  });
  expect(covered, `${name}: bị cắt hoặc bị che`).toBe(0);
}

/** Nút hành động trên cảm ứng: vùng bấm ≥ 44×44 (docs/MOBILE_GUIDELINES.md). */
async function expectTouchSize(el: Locator, name: string) {
  const b = (await el.boundingBox())!;
  expect(Math.round(b.height), `${name}: thấp hơn 44 px`).toBeGreaterThanOrEqual(44);
  expect(Math.round(b.width), `${name}: hẹp hơn 44 px`).toBeGreaterThanOrEqual(44);
}

/** Các phần tử trong bảng (kể cả chính nó) đang cuộn DỌC được. */
const verticalScrollers = (panel: Locator) => panel.evaluate((root) => [root, ...root.querySelectorAll('*')]
  .filter((n) => /auto|scroll/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight + 1)
  .map((n) => String(n.getAttribute('class'))));

/** Số phần tử con thấy TRỌN trong vùng cuộn (chưa cuộn). */
const fullyShown = (list: Locator, itemSelector: string) => list.evaluate((box, sel) => {
  const o = box.getBoundingClientRect();
  return [...box.querySelectorAll(sel)].filter((n) => {
    const r = n.getBoundingClientRect();
    return r.top >= o.top - 0.5 && r.bottom <= Math.min(o.bottom, window.innerHeight) + 0.5 && r.left >= o.left - 0.5 && r.right <= o.right + 0.5;
  }).length;
}, itemSelector);

for (const size of SIZES) {
  const tag = `${size.width}×${size.height}`;
  test.describe(`điện thoại ngang ${tag}`, () => {
    test.use({ viewport: size, hasTouch: true, isMobile: true });

    test(`Tủ đồ ${tag}: Lưu & Xong + Đóng ở hàng đầu, chỉ danh sách cuộn`, async ({ page }) => {
      test.setTimeout(240_000);
      await openHub(page);
      const panel = await openPanel(page, 'wardrobe', 'panel-wardrobe');
      const done = panel.locator('.g-decor-btn-done');
      const close = panel.locator('[data-act="close"]');
      const reset = panel.locator('.g-decor-reset-link');
      const list = panel.locator('.g-wardrobe-list');

      for (const [el, name] of [[done, 'Lưu & Xong'], [close, 'Đóng'], [reset, 'Đặt lại mặc định']] as const) {
        await expectInView(el, name);
        await expectTouchSize(el, name);
        const b = (await el.boundingBox())!;
        expect(b.y + b.height, `${name} phải nằm trên danh sách`).toBeLessThanOrEqual((await list.boundingBox())!.y);
      }
      const c = (await close.boundingBox())!;
      const d = (await done.boundingBox())!;
      expect(Math.abs((c.y + c.height / 2) - (d.y + d.height / 2)), 'Lưu & Xong cùng hàng với Đóng').toBeLessThanOrEqual(8);

      expect(await verticalScrollers(panel)).toEqual(['g-wardrobe-list']);
      expect(await fullyShown(list, '.g-decor-theme-card')).toBeGreaterThanOrEqual(2);
      // danh sách nằm bên phải khung xem nhân vật; cả 5 tab đều thấy
      const stage = (await panel.locator('.g-wardrobe-stage-wrap').boundingBox())!;
      expect((await list.boundingBox())!.x).toBeGreaterThanOrEqual(stage.x + stage.width);
      expect(stage.y + stage.height).toBeLessThanOrEqual(size.height);
      for (let i = 0; i < 5; i++) await expectInView(panel.locator('.g-wardrobe-tabs button').nth(i), `tab ${i}`);

      // xem thử đồ chưa sở hữu: thanh "Hoàn tác" vẫn thấy ngay, vẫn chỉ một vùng cuộn
      await list.locator('.g-decor-theme-card.locked').first().tap();
      await expectInView(panel.locator('.g-decor-preview-bar .g-decor-btn-ghost'), 'Hoàn tác');
      await expectInView(close, 'Đóng (đang xem thử)');
      expect(await verticalScrollers(panel)).toEqual(['g-wardrobe-list']);
      await panel.locator('.g-decor-btn-ghost').tap();

      await done.tap();
      await expect(panel).toHaveCount(0);
    });

    test(`Trang trí phòng ${tag}: ngăn kéo phải, Xong + Đóng ở header, thấy ≥ 2 mục`, async ({ page }) => {
      test.setTimeout(240_000);
      await openHub(page);
      const panel = await openPanel(page, 'room-decor', 'panel-room-decor');
      const done = panel.locator('.g-decor-btn-done');
      const close = panel.locator('[data-act="close"]');
      const list = panel.locator('.g-decor-body');

      const p = (await panel.boundingBox())!;
      expect(p.width, 'rộng tối đa min(42%, 380px)').toBeLessThanOrEqual(Math.min(size.width * 0.42, 380) + 1);
      expect(p.x, 'phía trái còn thấy phòng 3D').toBeGreaterThanOrEqual(size.width * 0.5);
      expect(p.height, 'cao gần toàn màn').toBeGreaterThanOrEqual(size.height - 20);

      for (const [el, name] of [[done, 'Xong'], [close, 'Đóng']] as const) {
        await expectInView(el, name);
        await expectTouchSize(el, name);
        const b = (await el.boundingBox())!;
        expect(b.y + b.height, `${name} phải nằm trên danh sách`).toBeLessThanOrEqual((await list.boundingBox())!.y);
      }
      // ví + hai tab chung một hàng
      const wallet = (await panel.locator('.g-decor-wallet-bar').boundingBox())!;
      const tabs = (await panel.locator('.g-decor-tabs').boundingBox())!;
      expect(Math.abs((wallet.y + wallet.height / 2) - (tabs.y + tabs.height / 2))).toBeLessThanOrEqual(8);
      await expectInView(panel.locator('.g-decor-shop-link'), '+ Nạp ở Tiệm');
      await expectInView(panel.locator('.g-decor-reset-link'), 'Đặt lại mặc định');
      for (let i = 0; i < 2; i++) await expectInView(panel.locator('.g-decor-tabs button').nth(i), `tab ${i}`);

      expect(await verticalScrollers(panel)).toEqual(['g-decor-body']);
      expect(await fullyShown(list, '.g-decor-theme-card'), 'số mục thấy trọn').toBeGreaterThanOrEqual(2);

      // xem thử đồ chưa sở hữu: nút trong thanh xem thử vẫn thấy ngay
      await list.locator('.g-decor-theme-card.locked').first().tap();
      await expectInView(panel.locator('.g-decor-preview-bar .g-decor-btn-ghost'), 'Hoàn tác');
      await expectInView(close, 'Đóng (đang xem thử)');
      expect(await fullyShown(list, '.g-decor-theme-card'), 'đang xem thử vẫn thấy ít nhất 1 mục').toBeGreaterThanOrEqual(1);
      await panel.locator('.g-decor-btn-ghost').tap();

      await panel.locator('.g-decor-tabs button').nth(1).tap();
      expect(await fullyShown(list, '.g-style-chip')).toBeGreaterThanOrEqual(2);

      await done.tap();
      await expect(panel).toHaveCount(0);
    });

    test(`Tiệm Ký Ức ${tag}: lưới 3 cột, thẻ đầu thấy trọn cả nút mua`, async ({ page }) => {
      test.setTimeout(240_000);
      await openHub(page);
      const panel = await openPanel(page, 'shop-demo', 'panel-shop-demo');
      const close = panel.locator('[data-act="close"]');
      const card = panel.locator('.g-shop-card').first();
      const buy = card.locator('.g-shop-action');

      await expectInView(close, 'Đóng');
      await expectTouchSize(close, 'Đóng');
      expect(await panel.locator('.g-shop-content').evaluate((n) => n.scrollTop)).toBe(0);
      await expectInView(buy, 'nút mua của thẻ đầu');
      await expectTouchSize(buy, 'nút mua của thẻ đầu');
      await expectInView(card.locator('.g-shop-price-pill'), 'giá của thẻ đầu');
      await expectInView(card, 'thẻ đầu');
      // giá và nút mua cùng một hàng
      const price = (await card.locator('.g-shop-price-pill').boundingBox())!;
      const b = (await buy.boundingBox())!;
      expect(Math.abs((price.y + price.height / 2) - (b.y + b.height / 2))).toBeLessThanOrEqual(8);
      expect(price.x + price.width).toBeLessThanOrEqual(b.x);
      // 3 cột: ba thẻ đầu cùng một hàng
      // offsetTop = vị trí trong bố cục, không tính hiệu ứng nhấc 2 px của :hover (trình duyệt giả lập giữ hover sau cú chạm)
      const tops = await panel.locator('.g-shop-grid').first().locator('.g-shop-card').evaluateAll((els) => (els as HTMLElement[]).slice(0, 3).map((e) => e.offsetTop));
      expect(tops).toHaveLength(3);
      expect(new Set(tops).size).toBe(1);
      expect(await verticalScrollers(panel)).toEqual(['g-shop-content']);
      // chữ trên nút mua không bị cắt ngang ở bất kỳ thẻ nào
      expect(await panel.locator('.g-shop-action').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).length)).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

      await close.tap();
      await expect(panel).toHaveCount(0);
    });
  });
}
