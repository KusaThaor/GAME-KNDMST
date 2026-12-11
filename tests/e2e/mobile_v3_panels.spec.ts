/**
 * Mobile v3 — các bảng/hộp thoại lớn trên điện thoại cầm ngang: trọn trong màn, không cuộn ngang,
 * nút Đóng / nút chính thấy được và đủ 44 px. Nạp game một lần, mỗi cỡ màn đi hết các bảng; chữ ×1 và ×1,3.
 */
import { expect, test, type Page } from '@playwright/test';
import { applyTextZoom, BIG_TEXT, expectCleanLayout, openGame, untilFree } from './helpers/mobile';
import { CLEAR, exposeUi, setUi } from './helpers/uiState';

const SIZES = [{ width: 667, height: 320 }, { width: 800, height: 300 }, { width: 844, height: 390 }] as const;

const PNG = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120"><rect width="160" height="120" fill="#c9a77a"/></svg>');
const PHONE = {
  app: 'AloNhau', threads: [{ id: 't1', title: 'Nhóm lớp 7A' }],
  thread: { id: 't1', title: 'Nhóm lớp 7A', status: null, messages: [{ who: 'Châu', text: 'Chiều nay đi chụp ảnh lớp ở sân trường nhé, nhớ mang theo khăn quàng đỏ!', mine: false }],
    compose: { openers: [{ id: 'o1', text: 'Ok, tớ đi.', tone: null }, { id: 'o2', text: 'Để tớ xem đã, chiều nay tớ hơi bận.', tone: null }], draft: null } },
};

interface Spec {
  name: string; root: string; close: string;
  /** Mở bảng; trả về false nếu bảng này không mở được ở bản này. */
  open: (page: Page) => Promise<void>;
  extra?: (page: Page, tag: string) => Promise<void>;
  /** Cách tắt khi xong; mặc định xóa hết bảng bằng setUi. */
  end?: (page: Page) => Promise<void>;
}

const openReal = (panel: string, patch: Record<string, unknown> = {}) => async (page: Page) => {
  await setUi(page, { ...CLEAR, ...patch });
  await page.evaluate((p) => window.__game!.openPanel(p), panel);
};

const SPECS: Spec[] = [
  { name: 'menu', root: '[data-testid="panel-menu"]', close: '[data-act="resume"]', open: openReal('menu') },
  { name: 'phản hồi', root: '[data-testid="feedback"]', close: '[data-act="feedback-dismiss"]', open: async (p) => { await setUi(p, { ...CLEAR, feedback: 'exit' }); } },
  { name: 'Sổ tay', root: '[data-testid="panel-journal"]', close: '[data-act="close"]', open: async (p) => { await setUi(p, { ...CLEAR, panel: 'journal', objective: 'Chụp đủ bức ảnh lớp ở sân trường trước khi trống vào học', discovery: { found: 3, total: 8 },
      discoveryLeft: ['ghế đá', 'cây phượng', 'bảng phân công trực nhật', 'cột cờ'], quests: [
        { type: 'chính', title: 'Chụp ảnh lớp ở sân trường', state: 'active' }, { type: 'phụ', title: 'Tìm khăn quàng đỏ của Châu', state: 'available' },
        { type: 'phụ', title: 'Chép bài giúp Quân', state: 'completed' }, { type: 'phụ', title: 'Mượn cây thước kẻ', state: 'missed' }] }); } },
  { name: 'Hộp Kỷ Vật + Sổ Căn cứ', root: '[data-testid="panel-box"]', close: '[data-act="close"]', open: openReal('box'),
    extra: async (page, tag) => {
      const entry = page.locator('[data-act="open-rulebook-modal"]');
      if (!(await entry.isVisible())) return;                               // chưa có sổ trong hộp ở bản này
      await entry.tap();
      await expect(page.locator('[data-testid="panel-rulebook"]'), `${tag}: Sổ Căn cứ`).toBeVisible();
      await page.waitForTimeout(250);
      await expectCleanLayout(page, `Sổ Căn cứ ${tag}`, '[data-testid="panel-rulebook"]');
      await expect(page.locator('[data-testid="panel-rulebook"] [data-act="close"]'), `${tag}: Sổ Căn cứ có nút Đóng`).toBeVisible();
      await page.locator('[data-act="rulebook-back"]').tap();
      await expect(page.locator('[data-testid="panel-box"]')).toBeVisible();
    } },
  { name: 'thơ tuổi thơ', root: '[data-testid="panel-book"]', close: '[data-act="close"]', open: openReal('book') },
  { name: 'AloNhau', root: '[data-testid="panel-phone"]', close: '[data-act="close"]', open: async (p) => { await setUi(p, { ...CLEAR, panel: 'phone', phone: PHONE }); },
    extra: async (page, tag) => {
      for (const sel of ['[data-act="phone-custom-input"]', '[data-act="send-custom"]']) {
        const b = await page.locator(sel).boundingBox(), vp = page.viewportSize()!;
        expect(b, `${tag}: ${sel} thấy`).not.toBeNull();
        expect(b!.height, `${tag}: ${sel} cao ≥ 44`).toBeGreaterThanOrEqual(43.5);
        expect(b!.y + b!.height, `${tag}: ${sel} nằm trong màn`).toBeLessThanOrEqual(vp.height);
      }
      expect(await page.locator('[data-act="phone-custom-input"]').evaluate((e) => parseFloat(getComputedStyle(e).fontSize)), `${tag}: ô nhập ≥ 16px`).toBeGreaterThanOrEqual(15.9);
    } },
  { name: 'Album', root: '[data-testid="panel-album"]', close: '[data-act="close"]', open: openReal('album'),
    extra: async (page, tag) => {
      const shop = page.locator('[data-act="open-iap-shop"]').first();
      if (!(await shop.isVisible())) return;
      await shop.tap();
      await expect(page.locator('[data-testid="iap-shop-modal"]'), `${tag}: Studio Album`).toBeVisible();
      await page.waitForTimeout(300);
      await expectCleanLayout(page, `Studio Album ${tag}`, '[data-testid="iap-shop-modal"]');
      await expect(page.locator('.g-iap-close'), `${tag}: Studio có nút ✕`).toBeVisible();
      await page.locator('.g-iap-close').tap();
    } },
  { name: 'Tiệm Ký Ức', root: '[data-testid="panel-shop-demo"]', close: '[data-act="close"]', open: openReal('shop'),
    extra: async (page, tag) => {
      const tabs = page.locator('[data-act^="shop-tab-"]');
      const n = await tabs.count();
      expect(n, `${tag}: có tab Tiệm`).toBeGreaterThan(0);
      for (let i = 0; i < n; i++) {
        await tabs.nth(i).tap();
        await page.waitForTimeout(200);
        await expectCleanLayout(page, `Tiệm tab ${i} ${tag}`, '[data-testid="panel-shop-demo"]');
      }
    } },
  { name: 'Kho trò chơi', root: '[data-testid="panel-vault"]', close: '[data-act="close"]', open: openReal('vault') },
  { name: 'Tủ đồ', root: '[data-testid="panel-wardrobe"]', close: '[data-act="close"]', open: openReal('wardrobe') },
  { name: 'Trang trí phòng', root: '[data-testid="panel-room-decor"]', close: '[data-act="close"]', open: openReal('room_decor') },
  { name: 'chọn một tấm ảnh', root: '[data-testid="photo-pick"]', close: '[data-act="photo-keep"]',
    open: async (p) => { await setUi(p, { ...CLEAR, photo: { phase: 'pick', mode: 'solo', seconds: 0, posed: false, url: null, marks: [], score: 0, display: 'marks',
      picks: [0, 1, 2].map(() => ({ url: PNG, marks: [{ label: 'Có khăn quàng', ok: true }, { label: 'Nhìn thẳng ống kính', ok: false }], score: 3 })), picked: 0 } }); } },
  // GDD Trang 1 §10.2: màn xem lại của thử thách ảnh bộ ba (3 điều kiện, dòng trạng thái, "Chụp tiếp"/"Bỏ qua")
  { name: 'xem lại ảnh bộ ba', root: '[data-testid="photo-pick"]', close: '[data-act="photo-keep"]',
    open: async (p) => { await setUi(p, { ...CLEAR, photo: { phase: 'pick', mode: 'handheld', seconds: 0, posed: false, url: null, marks: [], score: 0, display: 'marks', hidePose: true,
      picks: [0, 1].map((i) => ({ url: PNG, ok: i === 1, marks: [{ label: 'Đúng vùng canh', ok: true }, { label: 'Đủ mặt ba đứa', ok: i === 1 }, { label: 'Đúng dáng/biểu cảm', ok: true }], score: 2 + i })), picked: 1,
      challenge: { shot: 2, max: 3, attempt: 1, ask: '😆 Cười tít', askFace: 'laugh', pose: 'stand', face: 'laugh', aim: null, fails: 3, skip: true, more: true, exhausted: false, anyPassed: true, reward: 50 } } }); } },
];

test.use({ viewport: SIZES[0], hasTouch: true, isMobile: true });

test('các bảng lớn trọn trong màn, nút Đóng/nút chính thấy và đủ 44 px (chữ ×1 và ×1,3)', async ({ page }) => {
  test.setTimeout(420_000);
  await exposeUi(page);
  await openGame(page, '&hub=1&done=9&shopdemo=1');
  await untilFree(page, 'hub');
  await setUi(page, { shopDemo: true, device: 'touch' });

  for (const spec of SPECS) {
    for (const vp of SIZES) for (const k of [1, BIG_TEXT]) {
      const tag = `${spec.name} ${vp.width}×${vp.height} ×${k}`;
      await page.setViewportSize(vp);
      await spec.open(page);
      const root = page.locator(spec.root);
      await expect(root, `${tag}: bảng mở được`).toBeVisible({ timeout: 10_000 });
      await applyTextZoom(page, k);
      await page.waitForTimeout(650);                                       // hết hiệu ứng hiện bảng
      const b = (await root.boundingBox())!;
      expect.soft(b.x, `${tag}: tràn trái`).toBeGreaterThanOrEqual(-0.5);
      expect.soft(b.y, `${tag}: tràn trên`).toBeGreaterThanOrEqual(-0.5);
      expect.soft(b.x + b.width, `${tag}: tràn phải`).toBeLessThanOrEqual(vp.width + 0.5);
      expect.soft(b.y + b.height, `${tag}: tràn dưới`).toBeLessThanOrEqual(vp.height + 0.5);
      const c = page.locator(`${spec.root} ${spec.close}`).first(), cb = await c.boundingBox();
      expect.soft(cb, `${tag}: nút Đóng thấy`).not.toBeNull();
      if (cb) {
        expect.soft(cb.y + cb.height, `${tag}: nút Đóng nằm trong màn`).toBeLessThanOrEqual(vp.height + 0.5);
        expect.soft(cb.x + cb.width, `${tag}: nút Đóng nằm trong màn (ngang)`).toBeLessThanOrEqual(vp.width + 0.5);
        expect.soft(Math.max(cb.height, 0), `${tag}: nút Đóng cao ≥ 44`).toBeGreaterThanOrEqual(43.5);
      }
      await expectCleanLayout(page, tag, spec.root);
      await spec.extra?.(page, tag);
    }
    await applyTextZoom(page, 1);
    await setUi(page, CLEAR);
    await page.waitForTimeout(150);
  }
});
