/**
 * Việc C: HUD trên điện thoại cầm NGANG. Cảm ứng + isMobile là MÔ PHỎNG của Chrome, không phải máy thật.
 * Đo boundingBox thật: các nút/ô HUD không đè nhau, nằm trọn trong màn, vùng chạm đủ lớn.
 * `window.__game` chỉ dùng để đặt tình huống (dịch chuyển cạnh NPC) và đọc trạng thái.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { firstTouch } from './helpers/boot';

const SHOTS = process.env.HUD_SHOTS ?? 'shots/mobile-hud';
mkdirSync(SHOTS, { recursive: true });

// Bộ cỡ ngang chuẩn của docs/MOBILE_GUIDELINES.md mục 6: máy nhỏ 640×360, 667×375, 844×390, 932×430, máy tính bảng 1180×820,
// và vùng thật còn thanh trình duyệt 667×320 · 800×300 · 844×340 (667×320 và 800×300 là cỡ lỗi trong ảnh chụp thật).
const SIZES = [
  { width: 640, height: 360 }, { width: 667, height: 320 }, { width: 800, height: 300 }, { width: 844, height: 340 },
  { width: 667, height: 375 }, { width: 844, height: 390 }, { width: 932, height: 430 }, { width: 1180, height: 820 },
];

type Box = { name: string; x: number; y: number; width: number; height: number };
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
  await page.goto(`/?play=1&fullscreen=1${query}`);   // ép bật nút ⛶ dưới Playwright (xem src/game/fullscreen.ts)
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  const resume = page.locator('[data-act="replay-continue"]');
  if (await resume.isVisible()) await resume.click();
  await firstTouch(page);       // chạm (click chuột sẽ đổi sang chế độ bàn phím)
}

/** Tới khi đứng tự do (không thoại, không bảng, hết hướng dẫn đầu cảnh). Trong Ngày không cho bot đi. */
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
      const now = g.state() as unknown as { mode: string | null; ui: { dialogue: string | null } };
      const opening = (now as unknown as { opening: string }).opening;
      if (now.mode !== m || now.ui.dialogue || opening !== 'off' || document.querySelector('[data-testid="narrator-banner"]')) g.botStep({ name: 'Bot' });
    }, mode);
    return false;
  }, { timeout: 120_000, intervals: [200] }).toBe(true);
  await backToTouch(page);
}

/** Bot gõ phím giả nên game đổi sang chế độ bàn phím → chạm một chỗ trống trên cảnh 3D (không trúng nút) để về cảm ứng. */
async function backToTouch(page: Page) {
  if ((await state(page)).device === 'touch') return;
  const vp = page.viewportSize()!;
  await page.touchscreen.tap(vp.width * 0.55, vp.height * 0.55);
  await expect.poll(async () => (await state(page)).device).toBe('touch');
}

/**
 * Nút ⛶ chỉ hiện khi đang KHÔNG toàn màn. Chrome headless có thể đã vào toàn màn ở lần chạm đầu → thoát ra như người chơi vuốt thoát,
 * rồi chờ nút hiện. Gọi sau untilFree (lúc đó đã về chế độ cảm ứng).
 */
async function showFullscreenButton(page: Page) {
  await page.evaluate(async () => { if (document.fullscreenElement) await document.exitFullscreen(); });
  await expect(page.locator('.g-top .g-buttons [data-act="fullscreen"]'), 'nút ⛶ trong hàng nút').toBeVisible({ timeout: 20_000 });
}

/** Chờ hiệu ứng vào màn (GSAP/CSS) xong rồi mới đo/chụp. */
const settle = (page: Page) => page.waitForTimeout(700);

async function boxOf(page: Page, selector: string, name: string): Promise<Box> {
  const loc = page.locator(selector);
  await expect(loc, name).toBeVisible({ timeout: 20_000 });
  return { name, ...(await loc.boundingBox())! };
}

/** Các nút ở hàng trên (đúng thứ tự trong DOM). */
async function topButtons(page: Page): Promise<Box[]> {
  const list = page.locator('.g-top .g-buttons button');
  const out: Box[] = [];
  for (let i = 0; i < (await list.count()); i++) {
    const b = list.nth(i);
    out.push({ name: `nút ${await b.getAttribute('data-act')}`, ...(await b.boundingBox())! });
  }
  return out;
}

const overlaps = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

function expectNoOverlap(boxes: Box[], where: string) {
  const bad: string[] = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      // nút tròn nằm TRONG vùng chạm của nó — không tính là đè
      const pair = `${boxes[i].name} × ${boxes[j].name}`;
      if (pair === 'vùng nút tròn × nút tròn') continue;
      if (overlaps(boxes[i], boxes[j])) bad.push(pair);
    }
  }
  expect.soft(bad, `${where}: các cặp bị đè nhau`).toEqual([]);
}

function expectInside(boxes: Box[], vp: { width: number; height: number }, where: string) {
  const bad = boxes.filter((b) => b.x < 0 || b.y < 0 || b.x + b.width > vp.width + 0.5 || b.y + b.height > vp.height + 0.5)
    .map((b) => `${b.name} ${JSON.stringify([b.x, b.y, b.width, b.height].map(Math.round))}`);
  expect.soft(bad, `${where}: phần tử lọt ra ngoài màn`).toEqual([]);
}

/** Hàng trên: icon vuông ≥ 44 px, cách nhau ≥ 8 px, có tên đọc được, chữ vẫn còn trong DOM nhưng không chiếm chỗ. */
async function expectIconRow(page: Page, buttons: Box[], where: string) {
  const fs = buttons.find((b) => b.name === 'nút fullscreen');
  expect.soft(fs, `${where}: có nút ⛶ trong hàng nút`).toBeDefined();
  if (fs) {
    expect.soft(Math.round(fs.width), `${where}: nút ⛶ rộng 44`).toBe(44);
    expect.soft(Math.round(fs.height), `${where}: nút ⛶ cao 44`).toBe(44);
  }
  for (const b of buttons) {
    expect.soft(b.width, `${where}: ${b.name} rộng`).toBeGreaterThanOrEqual(44);
    expect.soft(b.height, `${where}: ${b.name} cao`).toBeGreaterThanOrEqual(44);
  }
  const row = [...buttons].sort((a, b) => a.x - b.x);
  for (let i = 1; i < row.length; i++) {
    expect.soft(row[i].x - (row[i - 1].x + row[i - 1].width), `${where}: khoảng cách ${row[i - 1].name} → ${row[i].name}`).toBeGreaterThanOrEqual(7.5);
  }
  expect.soft(new Set(buttons.map((b) => Math.round(b.y))).size, `${where}: nút trên cùng một hàng`).toBe(1);
  const names = await page.locator('.g-top .g-buttons button').evaluateAll((els) => els.map((el) => ({
    act: el.getAttribute('data-act'), aria: el.getAttribute('aria-label') ?? '', title: el.getAttribute('title') ?? '',
  })));
  for (const n of names) {
    expect.soft(n.aria.trim(), `${where}: aria-label của ${n.act}`).not.toBe('');
    expect.soft(n.title.trim(), `${where}: title của ${n.act}`).not.toBe('');
  }
}

/** Nút Album (từ nhánh máy ảnh): có trong hàng nút, chữ bọc .g-btn-label, icon 🖼️ khác icon Sổ tay 📔, tên đọc được. */
async function expectAlbumButton(page: Page, buttons: Box[], where: string) {
  expect.soft(buttons.some((b) => b.name === 'nút album-open'), `${where}: có nút Album trong hàng nút`).toBe(true);
  const r = await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>('.g-top .g-buttons [data-act="album-open"]');
    const journal = document.querySelector<HTMLElement>('.g-top .g-buttons [data-act="journal"]');
    if (!el) return null;
    return {
      labelInside: !!el.querySelector(':scope > .g-btn-label'),
      labelHidden: getComputedStyle(el.querySelector('.g-btn-label')!).display === 'none',
      icon: (el.firstChild?.textContent ?? '').trim(),
      journalIcon: journal ? getComputedStyle(journal, '::before').content.replace(/"/g, '') : null,
      aria: el.getAttribute('aria-label'), title: el.getAttribute('title'),
    };
  });
  expect.soft(r, `${where}: thấy nút Album`).not.toBeNull();
  if (!r) return;
  expect.soft(r.labelInside, `${where}: chữ Album bọc trong .g-btn-label`).toBe(true);
  expect.soft(r.labelHidden, `${where}: chữ Album ẩn (chỉ còn icon)`).toBe(true);
  expect.soft(r.icon, `${where}: icon Album`).toBe('🖼️');
  if (r.journalIcon !== null) expect.soft(r.journalIcon, `${where}: icon Sổ tay khác icon Album`).not.toBe(r.icon);
  expect.soft(r.aria, `${where}: aria-label Album`).toBe('Album');
  expect.soft(r.title, `${where}: title Album`).toBe('Album kỷ niệm');
}

async function expectWalletRow(page: Page, vp: { width: number; height: number }, where: string) {
  const wallet = page.locator('.g-top .g-buttons .g-shop-hud-btn');
  await expect(wallet, `${where}: thấy nút Ví tiền / Cửa hàng`).toBeVisible();
  const layout = await wallet.evaluate((el) => {
    const button = el as HTMLElement;
    const rects = [...button.children].map((child) => child.getBoundingClientRect());
    const currencies = [...button.querySelectorAll<HTMLElement>('.g-hud-cur')];
    const icons = [...button.querySelectorAll<SVGElement>('.g-hud-cur svg, .g-shop-hud-bag svg')];
    const style = getComputedStyle(button);
    return {
      direction: style.flexDirection,
      wrap: style.flexWrap,
      align: style.alignItems,
      height: button.getBoundingClientRect().height,
      clientWidth: button.clientWidth,
      scrollWidth: button.scrollWidth,
      childTopRange: Math.max(...rects.map((rect) => rect.top)) - Math.min(...rects.map((rect) => rect.top)),
      currencyWhiteSpace: currencies.map((currency) => getComputedStyle(currency).whiteSpace),
      currencyFlexShrink: currencies.map((currency) => getComputedStyle(currency).flexShrink),
      iconSizes: icons.map((icon) => [icon.getBoundingClientRect().width, icon.getBoundingClientRect().height]),
      iconFlexShrink: icons.map((icon) => getComputedStyle(icon).flexShrink),
    };
  });
  expect.soft(layout.direction, `${where}: ví nằm ngang`).toBe('row');
  expect.soft(layout.wrap, `${where}: các thành phần không xuống dòng`).toBe('nowrap');
  expect.soft(layout.align, `${where}: các thành phần căn giữa theo trục dọc`).toBe('center');
  expect.soft(layout.height, `${where}: chiều cao khớp với HUD`).toBe(vp.width > vp.height ? 44 : 40);
  expect.soft(layout.scrollWidth, `${where}: nội dung không tràn khỏi nút`).toBeLessThanOrEqual(layout.clientWidth);
  expect.soft(layout.childTopRange, `${where}: thành phần ví cùng một hàng`).toBeLessThanOrEqual(2);
  expect.soft(layout.currencyWhiteSpace, `${where}: số dư không xuống dòng`).toEqual(['nowrap', 'nowrap']);
  expect.soft(layout.currencyFlexShrink, `${where}: số dư không bị co`).toEqual(['0', '0']);
  expect.soft(layout.iconSizes, `${where}: icon rõ nét, không bị bóp`).toEqual([[14, 14], [14, 14], [16, 16]]);
  expect.soft(layout.iconFlexShrink, `${where}: icon không bị co`).toEqual(['0', '0', '0']);
}

/** Chữ dài phải gói trong một dòng và cắt "…" (thử bằng cách nhồi chữ dài vào đúng ô chữ đang hiện, đo, rồi trả lại). */
async function expectOneLine(page: Page, container: string, textSelector: string, where: string) {
  const r = await page.evaluate(([c, t]) => {
    const box = document.querySelector<HTMLElement>(c)!;
    const el = document.querySelector<HTMLElement>(t);
    if (!el) return null;
    const node = el.firstChild as Text;
    const old = node.data;
    const before = box.getBoundingClientRect();
    node.data = 'chữ mục tiêu rất dài '.repeat(12);
    const after = box.getBoundingClientRect();
    const out = { beforeH: before.height, afterH: after.height, right: after.right, cut: el.scrollWidth > el.clientWidth, ellipsis: getComputedStyle(el).textOverflow };
    node.data = old;
    return out;
  }, [container, textSelector]);
  if (!r) { expect.soft(r, `${where}: không thấy ô chữ ${textSelector}`).not.toBeNull(); return; }
  expect.soft(r.afterH, `${where}: chữ dài không làm cao thêm`).toBeLessThanOrEqual(r.beforeH + 1);
  expect.soft(r.cut, `${where}: chữ dài bị cắt`).toBe(true);
  expect.soft(r.ellipsis, `${where}: cắt bằng dấu …`).toBe('ellipsis');
}

test.use({ viewport: SIZES[0], hasTouch: true, isMobile: true });

test('Ngày ký ức (ngang): bản đồ, nút trên, Chụp, E, nút tròn không đè nhau', async ({ page }) => {
  test.setTimeout(360_000);
  const errors = collectErrors(page);
  await open(page, '&day=d.g07.03&step=q_m1_main_05.s01');                 // bước "tới gặp bạn" (như ca 11b) → có nút E
  await untilFree(page, 'day');
  await showFullscreenButton(page);
  expect((await state(page)).device).toBe('touch');
  await page.evaluate(() => window.__game!.teleportTo('NPC_A'));            // đặt tình huống: có nút E
  await expect(page.locator('[data-act="interact"]')).toBeVisible({ timeout: 20_000 });

  for (const vp of SIZES) {
    await page.setViewportSize(vp);
    await settle(page);
    const where = `Ngày ${vp.width}×${vp.height}`;
    await page.screenshot({ path: `${SHOTS}/ngay-${vp.width}x${vp.height}.png` });
    const buttons = await topButtons(page);
    const map = await boxOf(page, '[data-testid="minimap"]', 'bản đồ nhỏ');
    const badge = await boxOf(page, '.g-minimap-zone-badge', 'nhãn khu');
    const camera = await boxOf(page, '[data-testid="touch-camera"]', 'nút Chụp');
    const e = await boxOf(page, '[data-act="interact"]', 'nút E');
    const zone = await boxOf(page, '[data-testid="stick-zone"]', 'vùng nút tròn');
    const stick = await boxOf(page, '[data-testid="stick"]', 'nút tròn');
    const objective = await boxOf(page, '[data-testid="objective"]', 'mục tiêu');
    const all = [...buttons, map, camera, e, zone, stick, objective];
    console.log(`${where}: ${all.concat(badge).map((b) => `${b.name}[${[b.x, b.y, b.width, b.height].map(Math.round)}]`).join(' ')}`);

    expectNoOverlap(all, where);
    expectNoOverlap([badge, camera], where);
    expectNoOverlap([badge, e], where);
    expectInside([...all, badge], vp, where);
    for (const b of [map, camera, e]) expect.soft(b.height, `${where}: ${b.name} cao`).toBeGreaterThanOrEqual(40);
    // giới hạn 88 px là của điện thoại (màn cao ≤ 500); máy tính bảng 1180×820 giữ bản đồ cỡ thường nằm dưới hàng nút
    if (vp.height <= 500) {
      expect.soft(map.width, `${where}: bản đồ rộng`).toBeLessThanOrEqual(88.5);
      expect.soft(map.height, `${where}: bản đồ cao`).toBeLessThanOrEqual(88.5);
    }
    expect.soft(camera.y + camera.height, `${where}: Chụp nằm trên nút E`).toBeLessThanOrEqual(e.y - 7.5);
    expect.soft(camera.y + camera.height / 2, `${where}: tâm nút Chụp ở nửa dưới màn`).toBeGreaterThanOrEqual(vp.height / 2);
    expect.soft(camera.y - (badge.y + badge.height), `${where}: Chụp cách nhãn khu của bản đồ`).toBeGreaterThanOrEqual(24);
    expect.soft(Math.max(...buttons.map((b) => b.y + b.height), objective.y + objective.height), `${where}: dải trên gọn (chuẩn 52 px)`).toBeLessThanOrEqual(52.5);
    await expectIconRow(page, buttons, where);
    await expectAlbumButton(page, buttons, where);
    await expectOneLine(page, '[data-testid="objective"]', '[data-testid="objective"] .hud-objective-text', where);
  }
  expect(errors).toEqual([]);
});

test('Ngày ký ức (ngang): không còn thanh "Đi tiếp" (GDD §12); nút tròn, Chụp, bản đồ không đè nhau', async ({ page }) => {
  test.setTimeout(360_000);
  const errors = collectErrors(page);
  await open(page, '&day=d.g06.01');
  await untilFree(page, 'day');                                            // Trang 1: sau cảnh mở đầu, quest chờ hành động
  await showFullscreenButton(page);
  await expect(page.locator('[data-testid="stick"]')).toBeVisible({ timeout: 30_000 });

  for (const vp of SIZES) {
    await page.setViewportSize(vp);
    await settle(page);
    const where = `Đi lại tự do ${vp.width}×${vp.height}`;
    await page.screenshot({ path: `${SHOTS}/di-lai-${vp.width}x${vp.height}.png` });
    await expect(page.locator('[data-testid="free"], [data-act="free-continue"]')).toHaveCount(0);
    const stick = await boxOf(page, '[data-testid="stick"]', 'nút tròn');
    const camera = await boxOf(page, '[data-testid="touch-camera"]', 'nút Chụp');
    const map = await boxOf(page, '[data-testid="minimap"]', 'bản đồ nhỏ');
    const others = [camera, map, ...(await topButtons(page))];
    if (await page.locator('[data-act="interact"]').count()) others.push(await boxOf(page, '[data-act="interact"]', 'nút E'));
    console.log(`${where}: ${[stick, ...others].map((b) => `${b.name}[${[b.x, b.y, b.width, b.height].map(Math.round)}]`).join(' ')}`);
    for (const o of others) expectNoOverlap([stick, o], where);
    expectInside([stick, camera, map], vp, where);
  }
  expect(errors).toEqual([]);
});

test('Ngày ký ức (ngang): hàng nút rộng nhất (có "Kết thúc Ngày") vẫn không đè bản đồ và mục tiêu', async ({ page }) => {
  test.setTimeout(360_000);
  const errors = collectErrors(page);
  await open(page, '&day=d.g06.01&step=q_m1_main_01.s08&drafts=1');
  await expect.poll(async () => {
    if (await page.locator('[data-act="end-day"]').count()) return true;
    await page.evaluate(() => {
      const g = window.__game!;
      if (document.querySelector('[data-act="stay"]')) (document.querySelector('[data-act="stay"]') as HTMLButtonElement).click();
      else if (document.querySelector('[data-testid="dialogue"], [data-testid="narrator-banner"], [data-testid="notice"], .g-tut-skip') || (g.state() as unknown as { mode: string | null }).mode !== 'day') g.botStep({ name: 'Bot', optional: false });
    });
    return false;
  }, { timeout: 180_000, intervals: [300] }).toBe(true);
  await untilFree(page, 'day');
  await showFullscreenButton(page);

  for (const vp of SIZES) {
    await page.setViewportSize(vp);
    await settle(page);
    const where = `Hết chuỗi chính ${vp.width}×${vp.height}`;
    await page.screenshot({ path: `${SHOTS}/ket-ngay-${vp.width}x${vp.height}.png` });
    const buttons = await topButtons(page);
    const map = await boxOf(page, '[data-testid="minimap"]', 'bản đồ nhỏ');
    const others = [...buttons, map];
    if (await page.locator('[data-testid="objective"]').count()) others.push(await boxOf(page, '[data-testid="objective"]', 'mục tiêu'));
    console.log(`${where}: ${others.map((b) => `${b.name}[${[b.x, b.y, b.width, b.height].map(Math.round)}]`).join(' ')}`);
    expectNoOverlap(others, where);
    expectInside(others, vp, where);
    await expectIconRow(page, buttons, where);
  }
  expect(errors).toEqual([]);
});

test('Phòng 2026 (ngang): nút trên là icon, không đè mục tiêu / nút tròn', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = collectErrors(page);
  await open(page, '&hub=1');
  await untilFree(page, 'hub');
  await showFullscreenButton(page);

  for (const vp of SIZES) {
    await page.setViewportSize(vp);
    await settle(page);
    const where = `Phòng 2026 ${vp.width}×${vp.height}`;
    await page.screenshot({ path: `${SHOTS}/phong-${vp.width}x${vp.height}.png` });
    const buttons = await topButtons(page);
    const others = [...buttons, await boxOf(page, '[data-testid="stick-zone"]', 'vùng nút tròn'), await boxOf(page, '[data-testid="stick"]', 'nút tròn')];
    if (await page.locator('[data-testid="touch-camera"]').count()) others.push(await boxOf(page, '[data-testid="touch-camera"]', 'nút Chụp'));
    if (await page.locator('[data-testid="objective"]').count()) others.push(await boxOf(page, '[data-testid="objective"]', 'mục tiêu'));
    console.log(`${where}: ${others.map((b) => `${b.name}[${[b.x, b.y, b.width, b.height].map(Math.round)}]`).join(' ')}`);
    expectNoOverlap(others, where);
    expectInside(others, vp, where);
    await expectIconRow(page, buttons, where);
  }
  expect(errors).toEqual([]);
});

test('Ví tiền / Cửa hàng: giữ một hàng trên điện thoại dọc và ngang', async ({ page }) => {
  test.setTimeout(180_000);
  await open(page, '&hub=1');
  const viewports = [...SIZES, { width: 360, height: 800 }, { width: 390, height: 844 }, { width: 430, height: 932 }];
  for (const vp of viewports) {
    await page.setViewportSize(vp);
    await settle(page);
    await expectWalletRow(page, vp, `HUD ${vp.width}×${vp.height}`);
  }
});
