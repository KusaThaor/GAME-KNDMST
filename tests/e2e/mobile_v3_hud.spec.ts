/**
 * Mobile v3 — HUD điện thoại cầm ngang, chữ thường và chữ máy phóng ×1,3:
 *  - thẻ hướng dẫn đầu cảnh nằm góc trái dưới hàng nút, không đụng nhân vật / nút / bản đồ / nút tròn đi;
 *  - hình chỉ cách làm (mũi tên) không nhận chạm, không tròn, chỉ đúng chỗ;
 *  - tên khu ở bản đồ nhỏ, ví, bản đồ lớn không bị cắt;
 *  - khung ngắm: chữ "Cầm tay", "Chân máy", "Qua ống kính", "Nhìn quanh" hiện trọn ở mọi cỡ.
 * Cảm ứng ở đây là MÔ PHỎNG của Chrome, không phải máy thật.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { applyTextZoom, BIG_TEXT, expectCleanLayout, openGame, PHONE_SIZES, untilFree } from './helpers/mobile';
import { PHOTO_MODE_CONFIG } from '../../src/config/photoMode';

const SHOTS = 'shots/mobile-v3-hud';
mkdirSync(SHOTS, { recursive: true });
const SIZES = [...PHONE_SIZES, { width: 900, height: 370 }];
const ZOOMS = [1, BIG_TEXT];

test.use({ viewport: { width: 900, height: 370 }, hasTouch: true, isMobile: true });

type Rect = { n: string; l: number; t: number; r: number; b: number };
const rects = (page: Page, selectors: string[]) => page.evaluate((list) => list.flatMap((s) => Array.from(document.querySelectorAll<HTMLElement>(s))
  .filter((e) => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return c.display !== 'none' && c.visibility !== 'hidden' && r.width > 0; })
  .map((e) => { const r = e.getBoundingClientRect(); return { n: s, l: r.left, t: r.top, r: r.right, b: r.bottom }; })), selectors) as Promise<Rect[]>;
const hit = (a: Rect, b: Rect) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.5 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.5;

/** Chữ thật sự nằm trọn trong nút (đo bằng Range) và không rơi ra ngoài phần bị `overflow: hidden` cắt. */
const cutLabels = (page: Page, root: string) => page.evaluate((sel) => {
  const bad: string[] = [];
  for (const btn of Array.from(document.querySelectorAll<HTMLElement>(`${sel} button`))) {
    const cs = getComputedStyle(btn), box = btn.getBoundingClientRect();
    if (cs.display === 'none' || cs.visibility === 'hidden' || !box.width) continue;
    const walker = document.createTreeWalker(btn, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!(n.textContent ?? '').trim()) continue;
      const range = document.createRange(); range.selectNodeContents(n);
      for (const r of Array.from(range.getClientRects())) {
        if (r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 2 || r.bottom > box.bottom + 2)
          bad.push(`${btn.dataset.act}: "${n.textContent!.trim()}" [${[r.left, r.top, r.right, r.bottom].map(Math.round)}] ngoài [${[box.left, box.top, box.right, box.bottom].map(Math.round)}]`);
      }
    }
  }
  return bad;
}, root);

/** Mở Ngày có hướng dẫn, đi tới thẻ đầu tiên. */
async function openTutorial(page: Page) {
  await openGame(page, '&day=d.g06.01');
  await expect.poll(async () => {
    if (await page.locator('[data-testid="key-hint"]').count()) return true;
    await page.evaluate(() => {
      const s = window.__game!.state() as unknown as { ui: { dialogue: string | null } };
      if (s.ui.dialogue || document.querySelector('[data-testid="narrator-banner"]')) window.__game!.botStep({ name: 'Bot' });
    });
    return false;
  }, { timeout: 90_000, intervals: [200] }).toBe(true);
}

async function checkCard(page: Page, step: string) {
  for (const vp of SIZES) for (const k of ZOOMS) {
    await page.setViewportSize(vp);
    await applyTextZoom(page, k);
    await page.waitForTimeout(300);
    const where = `${step} ${vp.width}×${vp.height} ×${k}`;
    await page.screenshot({ path: `${SHOTS}/${step}-${vp.width}x${vp.height}-${k}.png` });
    // thẻ + nhãn tên + số bước nhô lên viền + nút "Qua bước này" đều phải né
    const card = await rects(page, ['[data-testid="key-hint"]', '.g-tut-name', '.g-tut-dots', '[data-act="tutorial-skip"]']);
    const avoid = await rects(page, ['.g-top .g-buttons button', '[data-testid="objective"]', '[data-testid="minimap"]', '.g-minimap-zone-badge', '[data-testid="stick"]', '[data-testid="touch-camera"]']);
    expect(avoid.some((r) => r.n.includes('stick')), `${where}: có nút tròn`).toBe(true);
    for (const c of card) for (const o of avoid) expect.soft(hit(c, o), `${where}: ${c.n} đè ${o.n}`).toBe(false);
    const box = card[0];
    expect.soft(box.r, `${where}: chừa nhân vật ở giữa`).toBeLessThanOrEqual(vp.width / 2 - 24);
    expect.soft(box.r - box.l, `${where}: rộng ≤ 44%`).toBeLessThanOrEqual(vp.width * 0.44 + 0.5);
    if (k === 1) expect.soft(box.b - box.t, `${where}: cao ≤ 64`).toBeLessThanOrEqual(64.5);
    const lines = await page.locator('.g-tut-text').evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set(Array.from(r.getClientRects()).map((q) => Math.round(q.top))).size; });
    expect.soft(lines, `${where}: số dòng chữ`).toBeLessThanOrEqual(k === 1 ? 2 : 3);
    await expectCleanLayout(page, where, '.g-ui');
    // hình chỉ cách làm
    const p = await page.locator('[data-testid="tutorial-finger"]').evaluate((e) => {
      const cs = getComputedStyle(e), art = e.firstElementChild!, r = e.getBoundingClientRect(), mid = [r.left + r.width / 2, r.top + r.height / 2];
      const under = document.elementFromPoint(mid[0], mid[1]);
      return { cls: e.className, events: cs.pointerEvents, hidden: e.getAttribute('aria-hidden'), w: r.width, h: r.height, l: r.left, t: r.top, r: r.right, b: r.bottom, radius: getComputedStyle(art).borderRadius, catches: !!under && e.contains(under) };
    });
    expect.soft(p.cls, where).toContain(`is-${step}`);
    expect.soft([p.events, p.hidden, p.catches, p.radius], `${where}: hình chỉ không nhận chạm`).toEqual(['none', 'true', false, '0px']);
    expect.soft(Math.max(p.w, p.h) / Math.min(p.w, p.h), `${where}: hình dài, không tròn`).toBeGreaterThan(1.5);
    expect.soft(p.l >= 0 && p.t >= 0 && p.r <= vp.width && p.b <= vp.height, `${where}: hình chỉ trong màn`).toBe(true);
    if (step === 'photo') {
      const cam = (await rects(page, ['[data-testid="touch-camera"]']))[0];
      expect.soft(cam.l - p.r, `${where}: mũi tên sát nút Chụp`).toBeGreaterThanOrEqual(0);
      expect.soft(cam.l - p.r, `${where}: mũi tên sát nút Chụp`).toBeLessThanOrEqual(16);
      expect.soft(Math.abs((cam.t + cam.b) / 2 - (p.t + p.b) / 2), `${where}: mũi tên ngang tâm nút Chụp`).toBeLessThanOrEqual(3);
    } else if (step === 'run') {
      const st = (await rects(page, ['[data-testid="stick"]']))[0];
      expect.soft(Math.abs((st.l + st.r) / 2 - (p.l + p.r) / 2), `${where}: vệt nằm giữa nút tròn`).toBeLessThanOrEqual(2);
    }
  }
  await applyTextZoom(page, 1);
}

test('hướng dẫn đầu cảnh: thẻ và hình chỉ ở cả ba bước, mọi cỡ máy, chữ ×1 và ×1,3', async ({ page }) => {
  test.setTimeout(900_000);
  await openTutorial(page);
  const card = page.locator('[data-testid="key-hint"]');
  await checkCard(page, 'run');

  // kéo nút tròn thật: chữ "Đi bộ · kéo ra mép để chạy" / "Đang chạy" không đụng thẻ; hình chỉ ẩn đi vì nút đã theo tay
  await page.setViewportSize({ width: 800, height: 300 });
  await applyTextZoom(page, BIG_TEXT);
  const cdp = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: { x: number; y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  for (const start of [{ x: 84, y: 204 }, { x: 70, y: 130 }]) {   // giữa nút · sát mép trên vùng chạm
    await send('touchStart', [start]);
    for (const dy of [20, 50]) {
      await send('touchMove', [{ x: start.x, y: start.y - dy }]);
      await expect(page.getByTestId('stick-gait')).toBeVisible();
      const [gait, c, skip] = [await rects(page, ['[data-testid="stick-gait"]']), await rects(page, ['[data-testid="key-hint"]', '.g-tut-name']), await rects(page, ['[data-act="tutorial-skip"]'])];
      for (const o of [...c, ...skip]) expect.soft(hit(gait[0], o), `chữ của nút tròn đè ${o.n}`).toBe(false);
      expect.soft(gait[0].r).toBeLessThanOrEqual(800);
      await expect(page.getByTestId('tutorial-finger')).toBeHidden();
    }
    await send('touchEnd', []);
  }
  await applyTextZoom(page, 1);

  // kẹt 30 giây (THEO GIỜ GAME, kẹp dt ≤ 0,1 s/khung → ở 2–4 fps của swiftshader là tới ~150 s thật) mới có nút "Qua bước này": né mọi thứ ở mọi cỡ, rồi bấm bằng tay thật
  await page.setViewportSize({ width: 900, height: 370 });
  const skip = page.locator('[data-act="tutorial-skip"]');
  const stepNow = () => card.getAttribute('data-step');
  if ((await stepNow()) === 'run') {
    await expect(skip).toBeVisible({ timeout: 240_000 });
    await checkCard(page, 'run');
    await skip.tap();
  }
  await expect(card).toHaveAttribute('data-step', 'photo', { timeout: 20_000 });
  await checkCard(page, 'photo');
  await expect(skip).toBeVisible({ timeout: 240_000 });
  await skip.tap();
  await expect(card).toHaveAttribute('data-step', 'look', { timeout: 20_000 });
  await checkCard(page, 'look');
});

test('HUD trong Ngày và Phòng 2026: tên khu, ví, bản đồ lớn, bảng việc ở chữ ×1,3', async ({ page }) => {
  test.setTimeout(300_000);
  await openGame(page, '&day=d.g06.01');
  await untilFree(page, 'day');
  const toggle = page.locator('[data-act="checklist-toggle"]');
  for (const open of [false, true]) {
    if (((await page.locator('[data-testid="checklist"] li').count()) > 0) !== open) await toggle.tap();
    for (const vp of SIZES) for (const k of ZOOMS) {
      await page.setViewportSize(vp);
      await applyTextZoom(page, k);
      await page.waitForTimeout(250);
      const where = `Ngày ${open ? 'mở' : 'thu'} bảng việc ${vp.width}×${vp.height} ×${k}`;
      await page.screenshot({ path: `${SHOTS}/day-${open ? 'list' : 'free'}-${vp.width}x${vp.height}-${k}.png` });
      await expectCleanLayout(page, where, '.g-ui');
      expect.soft(await cutLabels(page, '.g-top .g-buttons'), `${where}: chữ hàng nút`).toEqual([]);
      const list = (await rects(page, ['[data-testid="checklist"]']))[0], stick = (await rects(page, ['[data-testid="stick"]']))[0];
      expect.soft(hit(list, stick), `${where}: bảng việc đè nút tròn`).toBe(false);
      if (!open) {
        const badge = await page.locator('.g-minimap-zone-badge').evaluate((e) => { const r = e.getBoundingClientRect(); return { cut: e.scrollWidth - e.clientWidth, font: parseFloat(getComputedStyle(e).fontSize), l: r.left, r: r.right, t: r.top, b: r.bottom }; });
        expect.soft(badge.cut, `${where}: tên khu bị cắt`).toBeLessThanOrEqual(0);
        expect.soft(badge.font, `${where}: cỡ chữ tên khu`).toBeGreaterThanOrEqual(12);
        for (const o of await rects(page, ['.g-top .g-buttons button', '[data-testid="touch-camera"]'])) expect.soft(hit({ n: 'tên khu', ...badge }, o), `${where}: tên khu đè ${o.n}`).toBe(false);
      }
    }
  }
  await applyTextZoom(page, 1);
  await toggle.tap();
  await page.locator('[data-act="map-toggle"]').tap();
  for (const vp of SIZES) for (const k of ZOOMS) {
    await page.setViewportSize(vp);
    await applyTextZoom(page, k);
    await page.waitForTimeout(250);
    const where = `bản đồ lớn ${vp.width}×${vp.height} ×${k}`;
    await page.screenshot({ path: `${SHOTS}/map-${vp.width}x${vp.height}-${k}.png` });
    await expectCleanLayout(page, where, '[data-testid="full-map"]');
    const m = await page.getByTestId('full-map').evaluate((e) => {
      const c = e.querySelector('canvas')!.getBoundingClientRect(), r = e.getBoundingClientRect();
      return { scroll: e.scrollHeight - e.clientHeight, inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, map: c.bottom <= r.bottom && c.right <= r.right, aspect: c.width / c.height, share: c.height / innerHeight,
        legend: Array.from(e.querySelectorAll('.g-fullmap-legend span')).every((s) => { const q = s.getBoundingClientRect(); return q.right <= r.right && q.bottom <= r.bottom; }) };
    });
    expect.soft([m.scroll <= 0, m.inside, m.map, m.legend], `${where}: không cuộn, đủ chú thích`).toEqual([true, true, true, true]);
    expect.soft(Math.abs(m.aspect - 1.44), `${where}: không méo`).toBeLessThan(0.03);
    expect.soft(m.share, `${where}: bản đồ dùng chiều cao màn`).toBeGreaterThanOrEqual(0.75);
  }
});

test('khung ngắm: chữ các nút chế độ hiện trọn, hai cột không đè nhau ở mọi chiều cao 300–520', async ({ page }) => {
  test.setTimeout(480_000);                                 // ba trạng thái máy × mọi cỡ màn: máy vẽ phần mềm mất ~5 phút
  await openGame(page, '&day=d.g06.01');
  await untilFree(page, 'day');
  await page.locator('[data-testid="touch-camera"]').tap();
  await expect(page.getByTestId('viewfinder')).toBeVisible();
  const heights = [300, 310, 320, 340, 349, 350, 360, 375, 390, 399, 400, 430, 520].map((height) => ({ width: 844, height }));
  // 'tripod' = bước 1 (canh góc); 'placed' = bước 2 (đã Đặt máy, canh mình qua ống kính, chưa đếm); 'follow' = đã đặt máy, đang nhìn quanh (có ô Ống kính, nút Vào thế)
  for (const mode of ['pov', 'tripod', 'placed', 'follow'] as const) {
    if (mode === 'tripod') { await applyTextZoom(page, 1); await page.locator('[data-act="cam-mode-tripod"]').tap(); await expect(page.getByTestId('viewfinder')).toHaveAttribute('data-mode', 'tripod'); }
    if (mode === 'placed') {
      await applyTextZoom(page, 1);
      await page.locator('[data-act="cam-shutter"]').tap();                       // Đặt máy: không đếm giờ
      await expect(page.locator('[data-act="cam-mode-tripod"]')).toHaveAttribute('data-state', 'placed');
      await expect(page.getByTestId('viewfinder')).toHaveAttribute('data-step', 'stand');
      await expect(page.getByTestId('cam-countdown')).toHaveCount(0);
    }
    if (mode === 'follow') {
      await applyTextZoom(page, 1);
      await page.locator('[data-act="cam-view"]').tap();
      await expect(page.getByTestId('viewfinder')).toHaveAttribute('data-view', 'follow');
    }
    for (const vp of [...SIZES, ...heights]) for (const k of ZOOMS) {
      await page.setViewportSize(vp);
      await applyTextZoom(page, k);
      await page.waitForTimeout(200);
      const where = `khung ngắm ${mode} ${vp.width}×${vp.height} ×${k}`;
      await page.screenshot({ path: `${SHOTS}/vf-${mode}-${vp.width}x${vp.height}-${k}.png` });
      expect.soft(await cutLabels(page, '[data-testid="viewfinder"]'), `${where}: chữ bị cắt`).toEqual([]);
      await expectCleanLayout(page, where, '[data-testid="viewfinder"]');
      // từng hàng trong cột trái cách nhau, không đè
      const col = await rects(page, ['.g-cam-close', '.g-cam-modes > .g-cam-seg', '.g-cam-rig > .g-cam-seg', '.g-cam-steps', '.g-cam-dock']);
      for (let i = 1; i < col.length; i++) expect.soft(col[i].t - col[i - 1].b, `${where}: ${col[i - 1].n} → ${col[i].n}`).toBeGreaterThanOrEqual(2);
      // "?" (tròn vàng, cạnh ô trạng thái) có ở Cầm tay, bước 1 và bước 2; nhường chỗ cho ô Ống kính khi nhìn quanh
      const placed = mode === 'placed' || mode === 'follow';
      for (const act of ['cam-mode-pov', 'cam-mode-tripod', ...(placed ? ['cam-view-current', 'cam-view', 'cam-rotate'] : []), ...(mode === 'follow' ? ['cam-strike'] : PHOTO_MODE_CONFIG.help_enabled ? ['cam-help'] : [])]) {
        const b = (await page.locator(`[data-act="${act}"]`).boundingBox())!;
        expect.soft(Math.min(b.width, b.height), `${where}: ${act} ≥ 44`).toBeGreaterThanOrEqual(43.5);
      }
    }
  }
});

test('khung ngắm đã đặt chân máy: dải chọn và bảng Hướng dẫn ở chữ ×1,3 nằm gọn trong màn', async ({ page }) => {
  test.setTimeout(480_000);
  await openGame(page, '&day=d.g06.01');
  await untilFree(page, 'day');
  await page.locator('[data-testid="touch-camera"]').tap();
  await expect(page.getByTestId('viewfinder')).toBeVisible();
  await page.locator('[data-act="cam-mode-tripod"]').tap();
  await page.locator('[data-act="cam-shutter"]').tap();                           // Đặt máy (không đếm giờ)
  await expect(page.locator('[data-act="cam-mode-tripod"]')).toHaveAttribute('data-state', 'placed');
  await expect(page.getByTestId('cam-countdown')).toHaveCount(0);
  // dải chọn mở ra ở chữ lớn: mọi lựa chọn nằm trong màn, không đụng cột phải
  for (const vp of SIZES) for (const tray of ['ratio', 'filter', 'pose', 'timer']) {
    await page.setViewportSize(vp);
    await applyTextZoom(page, 1);
    await page.locator(`[data-act="cam-tray-${tray}"]`).tap();
    await applyTextZoom(page, BIG_TEXT);
    await page.waitForTimeout(150);
    await expectCleanLayout(page, `dải ${tray} ${vp.width}×${vp.height} ×1.3`, '[data-testid="viewfinder"]');
    if (tray === 'pose') {
      await page.locator('[data-act="cam-part-face"]').tap();
      await page.waitForTimeout(150);
      await page.screenshot({ path: `${SHOTS}/vf-dai-mat-${vp.width}x${vp.height}-1.3.png` });
      await expectCleanLayout(page, `dải mặt ${vp.width}×${vp.height} ×1.3`, '[data-testid="viewfinder"]');
      await page.locator('[data-act="cam-part-pose"]').tap();
    }
    await page.locator(`[data-act="cam-tray-${tray}"]`).tap();
    await expect(page.getByTestId('cam-tray')).toHaveCount(0);
  }
  // bảng Hướng dẫn ở chữ lớn (cả hai tab): nút Đóng ở đầu bảng, "Đã hiểu" luôn thấy và ≥ 44 px, không nút nào bị cắt
  if (PHOTO_MODE_CONFIG.help_enabled) for (const vp of SIZES) {
    await page.setViewportSize(vp);
    await applyTextZoom(page, 1);
    await page.locator('[data-act="cam-help"]').tap();
    await applyTextZoom(page, BIG_TEXT);
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${SHOTS}/vf-huong-dan-${vp.width}x${vp.height}-1.3.png` });
    for (const tab of ['cam-help-tripod', 'cam-help-pov']) {
      await page.locator(`[data-act="${tab}"]`).tap();
      await page.waitForTimeout(100);
      await expect.soft(page.locator('[data-act="cam-help-close"]'), `hướng dẫn ${vp.width}×${vp.height} ${tab}`).toBeInViewport({ ratio: 1 });
      await expect.soft(page.locator('[data-act="cam-help-ok"]'), `Đã hiểu ${vp.width}×${vp.height} ${tab}`).toBeInViewport({ ratio: 1 });
      const ok = (await page.locator('[data-act="cam-help-ok"]').boundingBox())!;
      expect.soft(Math.min(ok.width, ok.height), `Đã hiểu ≥ 44 ${vp.width}×${vp.height}`).toBeGreaterThanOrEqual(43.5);
      await expectCleanLayout(page, `hướng dẫn ${vp.width}×${vp.height} ${tab} ×1.3`, '[data-testid="cam-help-panel"]');
    }
    await page.locator('[data-act="cam-help-ok"]').tap();
  }
});
