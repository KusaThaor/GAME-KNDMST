/**
 * Phase 3 (P0): mật độ HUD trên máy cảm ứng cầm NGANG, ở đủ bộ cỡ chuẩn của docs/MOBILE_GUIDELINES.md mục 6.
 * Chuẩn: dải trên (nút + mục tiêu) ≤ 52 px; tổng diện tích (HỢP các hình chữ nhật, không cộng trùng) của MỌI phần tử HUD
 * cố định đang hiện ≤ 20% màn; vùng chạm mọi nút ≥ 44×44 và hai vùng chạm không chồng nhau.
 * Không tính (theo chuẩn): nút tròn đi, nút ✋ tương tác, nút Chụp. Mọi phần tử khác trong `.g-ui` đều bị tính, không lọc theo selector.
 * Vùng chạm đo bằng boundingBox rồi dò ra ngoài bằng elementFromPoint (bắt được vùng đệm ::before/::after).
 * Năm tình huống: Phòng 2026 · Ngày bình thường · có thẻ hướng dẫn · có bảng việc mở · có ChoiceBox.
 * Bảng việc MỞ (màn thấp) tạm ẩn bản đồ nhỏ + thanh "Đi tiếp" và chỉ cao ≤ 30% màn; vẫn phải ≤ 20% ở mọi cỡ, không có trần riêng.
 * ChoiceBox là hộp chặn (không phải lúc "đang tự do đi lại") nên chỉ ghi số đo, không đòi ≤ 52 / ≤ 20%; nút vẫn phải ≥ 44.
 * `window.__game` chỉ dùng để đặt tình huống và đọc trạng thái.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { firstTouch } from './helpers/boot';

const SHOTS = process.env.HUD_SHOTS ?? 'shots/debug/hud-density';
mkdirSync(SHOTS, { recursive: true });

const SIZES = [
  { width: 640, height: 360 }, { width: 667, height: 320 }, { width: 800, height: 300 }, { width: 844, height: 340 },
  { width: 667, height: 375 }, { width: 844, height: 390 }, { width: 932, height: 430 }, { width: 1180, height: 820 },
];
const MAX_STRIP = 52;
const MAX_COVER = 0.2;

type St = { mode: string | null; device: string; opening: string; camera: { locked: boolean } | null; ui: { panel: string | null; dialogue: string | null } };
const state = (page: Page) => page.evaluate(() => window.__game!.state() as unknown as St);

const collectErrors = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
};

async function open(page: Page, query: string) {
  await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
  await page.goto(`/?play=1&fullscreen=1${query}`);
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  await firstTouch(page);
}

async function backToTouch(page: Page) {
  if ((await state(page)).device === 'touch') return;
  const vp = page.viewportSize()!;
  await page.touchscreen.tap(vp.width * 0.55, vp.height * 0.55);
  await expect.poll(async () => (await state(page)).device).toBe('touch');
}

/** Tới khi đứng tự do (không thoại, không bảng, hết hướng dẫn đầu cảnh). */
async function untilFree(page: Page, mode: 'day' | 'hub') {
  await expect.poll(async () => {
    const s = await state(page);
    const ready = await page.evaluate(() => window.__game!.ready());
    if (await page.locator('.g-tut-skip').count()) { await page.locator('.g-tut-skip').click({ timeout: 2_000 }).catch(() => {}); return false; }
    // B2 (GDD v0.4): Trang 1 mở bằng s01 (9 lượt thoại, có khoảng nghỉ giữa các lượt) → chưa "tự do" cho tới khi sang bước sau
    if (ready && s.mode === mode && (s as { step?: string | null }).step !== 'q_m1_main_01.s01' && !s.ui.dialogue && !s.ui.panel && !(mode === 'day' && (s.camera?.locked || s.opening !== 'off'))
      && !(await page.locator('[data-testid="narrator-banner"], [data-testid="title-card"]').count())) return true;
    await page.evaluate((m) => {
      const g = window.__game!;
      const now = g.state() as unknown as { mode: string | null; opening: string; ui: { dialogue: string | null } };
      if (now.mode !== m || now.ui.dialogue || now.opening !== 'off' || document.querySelector('[data-testid="narrator-banner"]')) g.botStep({ name: 'Bot' });
    }, mode);
    return false;
  }, { timeout: 120_000, intervals: [200] }).toBe(true);
  await backToTouch(page);
}

const settle = (page: Page) => page.waitForTimeout(700);

/**
 * Đo trong trang. Mọi phần tử con cháu của `.g-ui` đang hiện và có "vẽ" gì đó (nền, viền, bóng, chữ riêng, canvas, svg) là một hình chữ nhật HUD;
 * phần tử chỉ là lớp chứa không vẽ gì thì đi xuống con. Phần tử bên trong một phần tử đã tính thì không tính lại.
 * Loại đúng ba thứ chuẩn cho phép: nút tròn đi, nút ✋ tương tác, nút Chụp.
 */
function measureInPage() {
  const ui = document.querySelector<HTMLElement>('.g-ui')!;
  const vw = window.innerWidth, vh = window.innerHeight;
  const EXEMPT = '[data-testid="stick-zone"], [data-testid="stick"], [data-act="interact"], [data-testid="touch-camera"]';
  const rects: { name: string; x: number; y: number; w: number; h: number }[] = [];
  const nameOf = (el: Element) => el.getAttribute('data-testid') ?? el.getAttribute('data-act') ?? (el.getAttribute('class') ? el.getAttribute('class')!.split(' ')[0] : el.tagName.toLowerCase());
  const painted = (el: Element, cs: CSSStyleDeclaration) => {
    if (el instanceof HTMLCanvasElement || el instanceof SVGElement || el instanceof HTMLImageElement) return true;
    const bg = cs.backgroundColor;
    if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') return true;
    if (cs.backgroundImage !== 'none') return true;
    if (['top', 'right', 'bottom', 'left'].some((s) => parseFloat(cs.getPropertyValue(`border-${s}-width`)) > 0 && cs.getPropertyValue(`border-${s}-style`) !== 'none')) return true;
    if (cs.boxShadow !== 'none') return true;
    return Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? '').trim() !== '');
  };
  const walk = (el: Element) => {
    if (el.matches(EXEMPT)) return;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return;
    const r = el.getBoundingClientRect();
    if (el !== ui && r.width > 0 && r.height > 0 && painted(el, cs)) {
      const x0 = Math.max(0, r.left), y0 = Math.max(0, r.top), x1 = Math.min(vw, r.right), y1 = Math.min(vh, r.bottom);
      if (x1 > x0 && y1 > y0) rects.push({ name: nameOf(el), x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
      return;
    }
    for (const c of Array.from(el.children)) walk(c);
  };
  walk(ui);
  // hợp hình chữ nhật: nén toạ độ rồi tô lưới
  const xs = [...new Set(rects.flatMap((r) => [r.x, r.x + r.w]))].sort((a, b) => a - b);
  const ys = [...new Set(rects.flatMap((r) => [r.y, r.y + r.h]))].sort((a, b) => a - b);
  let area = 0;
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) {
    const cx = (xs[i] + xs[i + 1]) / 2, cy = (ys[j] + ys[j + 1]) / 2;
    if (rects.some((r) => cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h)) area += (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j]);
  }
  // dải trên = đáy thấp nhất của các nút hàng trên và ô mục tiêu
  const strip = Array.from(document.querySelectorAll<HTMLElement>('.g-top .g-buttons button, .g-top [data-testid="objective"]'))
    .filter((e) => { const c = getComputedStyle(e); return c.display !== 'none' && c.visibility !== 'hidden'; })
    .reduce((m, e) => Math.max(m, e.getBoundingClientRect().bottom), 0);
  // nút: vùng chạm = boundingBox, mở rộng tới đâu elementFromPoint còn trả về chính nó (hoặc con của nó)
  const buttons = Array.from(ui.querySelectorAll<HTMLElement>('button, [role="button"], input, textarea, a[href]'))
    .filter((e) => { const c = getComputedStyle(e); const r = e.getBoundingClientRect(); return c.display !== 'none' && c.visibility !== 'hidden' && r.width > 0 && r.height > 0; })
    .map((e) => {
      const r = e.getBoundingClientRect();
      const own = (x: number, y: number) => { const t = document.elementFromPoint(x, y); return !!t && (t === e || e.contains(t)); };
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const probe = (dx: number, dy: number, start: number) => {   // bước 0,5 px; trả về số px nằm ngoài boundingBox mà vẫn thuộc nút
        let k = 0;
        while (k < 48) {
          const d = start + (k + 1) / 2;
          const x = cx + dx * d, y = cy + dy * d;
          if (x < 0 || y < 0 || x > vw || y > vh || !own(x, y)) break;
          k++;
        }
        return k / 2;
      };
      const l = probe(-1, 0, r.width / 2), rt = probe(1, 0, r.width / 2), t = probe(0, -1, r.height / 2), b = probe(0, 1, r.height / 2);
      return { name: nameOf(e), act: e.getAttribute('data-act'), x: r.left - l, y: r.top - t, w: r.width + l + rt, h: r.height + t + b };
    });
  return { strip, coverage: area / (vw * vh), rects, buttons };
}

type Scenario = 'hub' | 'ngay' | 'huong-dan' | 'huong-dan-bo-qua' | 'bang-viec' | 'lua-chon';
const EXEMPT_NAMES = ['stick-zone', 'stick', 'touch-camera'];

async function check(page: Page, scenario: Scenario, vp: { width: number; height: number }) {
  await page.setViewportSize(vp);
  await settle(page);
  const where = `${scenario} ${vp.width}×${vp.height}`;
  // bong bóng lời Đức khi dẫn đường (GDD Trang 1 v0.4 §6) là thông báo tạm ~6 s, hiện lại theo nhịp nhắc → không phải HUD cố định; kích thước của nó kiểm ở trang1_gdd_v04
  await page.addStyleTag({ content: '[data-testid="guide-bubble"]{display:none!important}' });
  await page.screenshot({ path: `${SHOTS}/${scenario}-${vp.width}x${vp.height}.png` });
  const m = await page.evaluate(measureInPage);
  const bt = m.buttons.filter((b) => !EXEMPT_NAMES.includes(b.name) && b.act !== 'interact');
  console.log(`DO ${where} | strip=${Math.round(m.strip)} | cover=${(m.coverage * 100).toFixed(1)}% | ${m.rects.map((r) => `${r.name}[${[r.x, r.y, r.w, r.h].map(Math.round)}]`).join(' ')}`);
  if (scenario !== 'lua-chon') {
    expect.soft(m.strip, `${where}: dải trên`).toBeLessThanOrEqual(MAX_STRIP);
    expect.soft(m.coverage, `${where}: tổng diện tích HUD`).toBeLessThanOrEqual(MAX_COVER);
  }
  for (const b of bt) {
    expect.soft(b.w, `${where}: vùng chạm rộng của ${b.name}`).toBeGreaterThanOrEqual(43.5);
    expect.soft(b.h, `${where}: vùng chạm cao của ${b.name}`).toBeGreaterThanOrEqual(43.5);
  }
  for (let i = 0; i < bt.length; i++) for (let j = i + 1; j < bt.length; j++) {
    const a = bt[i], c = bt[j];
    const ov = Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x) > 0.5 && Math.min(a.y + a.h, c.y + c.h) - Math.max(a.y, c.y) > 0.5;
    expect.soft(ov, `${where}: vùng chạm ${a.name} chồng ${c.name}`).toBe(false);
  }
}

test.use({ viewport: SIZES[0], hasTouch: true, isMobile: true });

test('mật độ HUD: Phòng 2026', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await open(page, '&hub=1');
  await untilFree(page, 'hub');
  for (const vp of SIZES) await check(page, 'hub', vp);
  expect(errors).toEqual([]);
});

test('mật độ HUD: trong Ngày — bình thường, rồi bảng việc mở', async ({ page }) => {
  test.setTimeout(360_000);
  const errors = collectErrors(page);
  // d.g06.01 sau cảnh mở đầu: đứng tự do giữa sân, có mục tiêu + nút tròn — đúng trạng thái đi lại bình thường của một Ngày (GDD §12: không còn thanh "Đi tiếp")
  await open(page, '&day=d.g06.01');
  await untilFree(page, 'day');
  await expect(page.locator('[data-testid="checklist"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-testid="stick"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-testid="free"]')).toHaveCount(0);
  const toggle = page.locator('[data-act="checklist-toggle"]');
  const isOpen = () => page.locator('[data-testid="checklist"] li').count().then((n) => n > 0);
  for (const wantOpen of [false, true]) {
    for (const vp of SIZES) {
      await page.setViewportSize(vp);
      await settle(page);
      if ((await isOpen()) !== wantOpen) await toggle.tap();
      if (wantOpen) await expect(page.locator('[data-testid="checklist"] li').first()).toBeVisible();
      await check(page, wantOpen ? 'bang-viec' : 'ngay', vp);
      if (wantOpen && vp.height <= 500) {
        const box = (await page.locator('[data-testid="checklist"]').boundingBox())!;
        expect.soft(box.width, `bảng việc mở ${vp.width}×${vp.height}: rộng ≤ 200`).toBeLessThanOrEqual(200.5);
        expect.soft(box.height, `bảng việc mở ${vp.width}×${vp.height}: cao ≤ 30% màn`).toBeLessThanOrEqual(vp.height * 0.3 + 0.5);
      }
    }
  }
  expect(errors).toEqual([]);
});

test('mật độ HUD: thẻ hướng dẫn đầu Ngày', async ({ page }) => {
  test.setTimeout(600_000);
  const errors = collectErrors(page);
  await open(page, '&day=d.g06.01');
  await expect(page.locator('[data-testid="key-hint"]')).toBeVisible({ timeout: 90_000 });
  for (const vp of SIZES) {
    await check(page, 'huong-dan', vp);
    if (vp.height <= 500) {
      const box = (await page.locator('[data-testid="key-hint"]').boundingBox())!;
      expect.soft(box.width, `thẻ hướng dẫn ${vp.width}×${vp.height}: rộng ≤ 60%`).toBeLessThanOrEqual(vp.width * 0.6 + 0.5);
      expect.soft(box.height, `thẻ hướng dẫn ${vp.width}×${vp.height}: cao ≤ 64`).toBeLessThanOrEqual(64.5);
    }
  }
  // đứng yên ~30 s THEO GIỜ GAME → hiện nút "Bỏ qua": chạm được ≥ 44, không đè HUD khác, tổng che vẫn ≤ 20%
  // (giờ game bị kẹp dt ≤ 0,1 s/khung nên ở 2–4 fps của swiftshader phải chờ tới ~150 s thật)
  await expect(page.locator('[data-act="tutorial-skip"]')).toBeVisible({ timeout: 240_000 });
  for (const vp of [{ width: 667, height: 320 }, { width: 844, height: 390 }]) {
    await check(page, 'huong-dan-bo-qua', vp);
    const skip = (await page.locator('[data-act="tutorial-skip"]').boundingBox())!;
    const card = (await page.locator('[data-testid="key-hint"]').boundingBox())!;
    expect.soft(card.height, `thẻ có nút Bỏ qua ${vp.width}×${vp.height}: thẻ vẫn ≤ 64`).toBeLessThanOrEqual(64.5);
    const others = await page.evaluate(() => ['.g-top .g-buttons button', '[data-testid="objective"]', '[data-testid="minimap"]', '[data-testid="touch-camera"]', '[data-testid="stick"]']
      .flatMap((s) => Array.from(document.querySelectorAll(s)).map((e) => { const r = e.getBoundingClientRect(); return { n: s, x: r.left, y: r.top, w: r.width, h: r.height }; })));
    for (const o of others) {
      const ov = Math.min(skip.x + skip.width, o.x + o.w) - Math.max(skip.x, o.x) > 0.5 && Math.min(skip.y + skip.height, o.y + o.h) - Math.max(skip.y, o.y) > 0.5;
      expect.soft(ov, `Bỏ qua ${vp.width}×${vp.height} đè ${o.n}`).toBe(false);
    }
  }
  expect(errors).toEqual([]);
});

test('mật độ HUD: ChoiceBox — lựa chọn xếp ngang, mỗi nút cao ≥ 44', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await open(page, '&day=d.g07.03&step=q_m1_main_05.s02');
  await expect.poll(async () => {
    if (await page.locator('[data-act^="choice-"]').count()) return true;
    await page.evaluate(() => { window.__game!.botStep({ name: 'Bot', optional: false }); });   // không còn thanh "Đi tiếp" (GDD §12)
    return false;
  }, { timeout: 90_000, intervals: [300] }).toBe(true);
  await backToTouch(page);
  for (const vp of SIZES) {
    await check(page, 'lua-chon', vp);
    const boxes = await page.locator('[data-act^="choice-"]').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { y: r.top, h: r.height }; }));
    expect.soft(boxes.length, `lựa chọn ${vp.width}×${vp.height}`).toBeGreaterThanOrEqual(2);
    for (const b of boxes) expect.soft(b.h, `lựa chọn ${vp.width}×${vp.height}: nút cao`).toBeGreaterThanOrEqual(43.5);
    if (vp.height <= 500) expect.soft(new Set(boxes.map((b) => Math.round(b.y))).size, `lựa chọn ${vp.width}×${vp.height}: cùng một hàng`).toBe(1);
  }
  expect(errors).toEqual([]);
});
