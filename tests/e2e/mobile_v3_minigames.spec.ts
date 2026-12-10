/**
 * Mobile v3 — 11 trò chơi nhỏ trên điện thoại cầm ngang, chữ thường và chữ máy phóng ×1,3.
 * Mở qua Kho trò chơi (Phòng 2026) để chạy hết trong một lần tải trang; Kho bỏ qua màn luật nên màn luật đo ở ca riêng (trong Ngày).
 * Kéo/chạm dùng sự kiện chạm thật của Chrome (CDP), không gọi thẳng code trò chơi. Đây vẫn là MÔ PHỎNG, không phải máy thật.
 */
import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { applyTextZoom, BIG_TEXT, expectCleanLayout, openGame, untilFree } from './helpers/mobile';

const SHOTS = 'shots/mobile-v3-minigames';
mkdirSync(SHOTS, { recursive: true });
const SIZES = [{ width: 667, height: 320 }, { width: 844, height: 390 }, { width: 640, height: 360 }, { width: 800, height: 300 }];
const ZOOMS = [1, BIG_TEXT];
const MG = '[data-testid="minigame"]';

/** id → phần tử bàn chơi. `null` = trò mẫu chỉ có một nút. */
const GAMES: Record<string, string | null> = {
  mg_footbag: 'mg-footbag', mg_wipe_board: 'mg-wipe-board', mg_noodle: 'mg-noodle', mg_fold_boat: 'mg-fold-boat', mg_boat: 'mg-boat-canvas',
  mg_base_build: 'mg-base-build', mg_lineup: 'mg-lineup', mg_oan_quan: 'mg-oan-quan', mg_cipher: 'mg-cipher', mg_rules: 'mg-rules', mg_demo: null,
};

test.use({ viewport: SIZES[0], hasTouch: true, isMobile: true });

const collectErrors = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
};

async function openVault(page: Page) {
  await openGame(page, '&hub=1');
  await untilFree(page, 'hub');
  await page.evaluate(async () => {
    const path = '/src/config/minigameVault.ts';
    const m = await import(/* @vite-ignore */ path) as { MINIGAME_VAULT_ITEMS: Record<string, unknown>[] };
    m.MINIGAME_VAULT_ITEMS.forEach((x) => { x.unlockedByDefault = true; });
    m.MINIGAME_VAULT_ITEMS.push({ id: 'mg_demo', title: 'Demo', icon: '', description: '', unlockHint: '', unlockedByDefault: true });
  });
}

async function play(page: Page, id: string) {
  if (!(await page.locator('[data-testid="panel-vault"]').count())) await page.evaluate(() => window.__game!.openPanel('vault'));
  await page.locator(`[data-act="vault-play-${id}"]`).evaluate((b) => (b as HTMLButtonElement).click());
  await expect(page.locator(MG)).toBeVisible();
}
const leave = async (page: Page) => {
  await page.locator(`${MG} [data-act="minigame-quit"]`).tap();          // Kho: bỏ ván = về Kho (GDD §13)
  await expect(page.locator(MG)).toHaveCount(0);
};

async function measure(page: Page, board: string | null) {
  return page.evaluate((tid) => {
    const card = document.querySelector<HTMLElement>('[data-testid="minigame"]')!, r = card.getBoundingClientRect();
    const el = tid ? card.querySelector<HTMLElement>(`[data-testid="${tid}"]`) : card.querySelector<HTMLElement>('.g-mg-board > button');
    const b = el!.getBoundingClientRect(), cv = el instanceof HTMLCanvasElement ? el : null;
    const tools = Array.from(card.querySelectorAll<HTMLElement>('.g-mg-tools button')).map((e) => { const q = e.getBoundingClientRect(); return { w: q.width, h: q.height, over: Math.min(q.right, b.right) - Math.max(q.left, b.left) > 0.5 && Math.min(q.bottom, b.bottom) - Math.max(q.top, b.top) > 0.5 }; });
    // nội dung tràn khỏi khối gốc của trò (trò DOM không có canvas)
    const host = card.querySelector<HTMLElement>('.g-mg-board')!, h = host.getBoundingClientRect();
    const spill = Array.from(host.querySelectorAll<HTMLElement>('*')).filter((e) => {
      const c = getComputedStyle(e), q = e.getBoundingClientRect();
      return c.visibility !== 'hidden' && q.width > 0 && !(e.parentElement!.closest('ol') && c.position !== 'absolute') && (q.left < h.left - 4 || q.top < h.top - 4 || q.right > h.right + 4 || q.bottom > h.bottom + 4);
    }).map((e) => `${e.tagName}.${e.className}`);
    const inner = Array.from(host.querySelectorAll<HTMLElement>('ol, .mg-wishes')).some((e) => e.scrollHeight > e.clientHeight + 1 && getComputedStyle(e).display !== 'none');
    return {
      card: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, cardW: r.width / innerWidth, cardH: r.height / innerHeight,
      scroll: card.scrollHeight - card.clientHeight, scrollX: card.scrollWidth - card.clientWidth, inner, spill,
      board: b.left >= r.left && b.top >= r.top && b.right <= r.right && b.bottom <= r.bottom, share: b.height / innerHeight,
      skew: cv ? Math.abs(b.width / b.height / (cv.width / cv.height) - 1) : 0, tools, canvas: !!cv,
      touchAction: getComputedStyle(el!).touchAction, kbd: card.querySelectorAll('kbd').length,
    };
  }, board);
}

async function checkPlaying(page: Page, name: string, board: string | null, sizes = SIZES, minShare = 0.6) {
  for (const vp of sizes) for (const k of ZOOMS) {
    await page.setViewportSize(vp);
    await applyTextZoom(page, k);
    await page.waitForTimeout(150);
    const where = `${name} ${vp.width}×${vp.height} ×${k}`;
    await page.screenshot({ path: `${SHOTS}/${name}-${vp.width}x${vp.height}-${k}.png` });
    const m = await measure(page, board);
    expect.soft([m.card, m.board], `${where}: thẻ và bàn chơi nằm trọn trong màn`).toEqual([true, true]);
    expect.soft(Math.min(m.cardW, m.cardH), `${where}: thẻ dùng gần hết màn`).toBeGreaterThanOrEqual(0.94);
    expect.soft([m.scroll <= 0, m.scrollX <= 0, m.inner], `${where}: không có gì phải cuộn`).toEqual([true, true, false]);
    expect.soft(m.spill, `${where}: nội dung tràn khỏi bàn chơi`).toEqual([]);
    expect.soft(m.kbd, `${where}: gợi ý phím`).toBe(0);
    expect.soft(m.tools.length, `${where}: đủ ?, Bỏ ván, Menu`).toBe(3);
    for (const t of m.tools) expect.soft([t.w >= 44, t.h >= 43.5, t.over], `${where}: nút cột phải`).toEqual([true, true, false]);
    if (m.canvas) {
      expect.soft(m.skew, `${where}: khung vẽ bị méo`).toBeLessThan(0.02);
      expect.soft(m.share, `${where}: khung vẽ dùng chiều cao màn`).toBeGreaterThanOrEqual(minShare);
      expect.soft(m.touchAction, `${where}: khung vẽ không nhường cử chỉ cho trình duyệt`).toBe('none');
    }
    await expectCleanLayout(page, where, MG);
  }
  await applyTextZoom(page, 1);
}

async function checkCard(page: Page, name: string) {
  for (const vp of SIZES) for (const k of ZOOMS) {
    await page.setViewportSize(vp);
    await applyTextZoom(page, k);
    await page.waitForTimeout(150);
    const where = `${name} ${vp.width}×${vp.height} ×${k}`;
    await page.screenshot({ path: `${SHOTS}/${name}-${vp.width}x${vp.height}-${k}.png` });
    const r = await page.locator(MG).evaluate((e) => { const b = e.getBoundingClientRect(); return [b.left >= 0, b.top >= 0, b.right <= innerWidth, b.bottom <= innerHeight, e.scrollHeight <= e.clientHeight, e.scrollWidth <= e.clientWidth]; });
    expect.soft(r, `${where}: thẻ trong màn, không cuộn`).toEqual([true, true, true, true, true, true]);
    await expectCleanLayout(page, where, MG);
  }
  await applyTextZoom(page, 1);
}

type Touch = { x: number; y: number; id?: number };
const touch = (cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', touchPoints: Touch[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
/** Đổi tọa độ khung vẽ (px logic) sang màn hình. */
async function mapper(page: Page, board: string, w: number, h: number) {
  const b = (await page.locator(`[data-testid="${board}"]`).boundingBox())!;
  return (x: number, y: number, id = 1): Touch => ({ x: b.x + (x / w) * b.width, y: b.y + (y / h) * b.height, id });
}
/** Màu (rgb) đang vẽ tại điểm logic — cách duy nhất để thấy trạng thái trò vẽ canvas. */
const pixel = (page: Page, board: string, x: number, y: number) => page.locator(`[data-testid="${board}"]`).evaluate((c, p) => {
  const cv = c as HTMLCanvasElement, dpr = Math.min(devicePixelRatio || 1, 2);
  return Array.from(cv.getContext('2d')!.getImageData(Math.round(p[0] * dpr), Math.round(p[1] * dpr), 1, 1).data.slice(0, 3)).join(',');
}, [x, y]);
const BOX = '217,178,124';       // #d9b27c — thùng giấy
const GREEN = '143,208,138';     // #8fd08a — vùng xanh của thanh lực

test('11 trò: thẻ, bàn chơi, nút vừa màn ở bốn cỡ máy, chữ ×1 và ×1,3', async ({ page }) => {
  test.setTimeout(420_000);
  const errors = collectErrors(page);
  await openVault(page);
  for (const [id, board] of Object.entries(GAMES)) {
    await play(page, id);
    if (id === 'mg_boat') {
      await checkPlaying(page, 'mg_boat-fold', 'mg-boat');
      for (const b of await page.locator('[data-fold]').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(80);
      await page.locator('[data-fold="roof"]').tap();
    }
    await checkPlaying(page, id, board);
    await leave(page);
  }
  expect(errors).toEqual([]);
});

test('trạng thái giữa và cuối ván: điều ước, tô chữ, giải xong mật lệnh, sổ luật sau bốn điều', async ({ page }) => {
  test.setTimeout(420_000);
  const errors = collectErrors(page);
  await openVault(page);
  const cdp = await page.context().newCDPSession(page);

  await page.setViewportSize(SIZES[0]);
  await play(page, 'mg_fold_boat');
  const steps = await page.evaluate(async () => { const path = '/src/game/minigames/games/mg_fold_boat.ts'; return ((await import(/* @vite-ignore */ path)) as { FOLD_BOAT: { steps: { checkpoints: { x: number; y: number }[] }[]; writeGuides: { x: number; y: number }[] } }).FOLD_BOAT; });
  const at = await mapper(page, 'mg-fold-boat', 480, 290);
  const swipe = async (pts: { x: number; y: number }[]) => {
    await touch(cdp, 'touchStart', [at(pts[0].x, pts[0].y)]);
    for (const p of pts.slice(1)) await touch(cdp, 'touchMove', [at(p.x, p.y)]);
    await touch(cdp, 'touchEnd', []);
    await page.waitForTimeout(60);
  };
  for (const s of steps.steps) await swipe(s.checkpoints);
  await expect(page.getByTestId('mg-fold-boat-wishes')).toBeVisible();
  await checkPlaying(page, 'mg_fold_boat-wish', 'mg-fold-boat');
  for (const b of await page.locator('[data-wish-idx]').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.locator('[data-wish-idx="0"]').tap();
  await checkPlaying(page, 'mg_fold_boat-write', 'mg-fold-boat');
  await page.setViewportSize(SIZES[0]);
  await page.waitForTimeout(200);
  await swipe(steps.writeGuides);
  await expect(page.locator('.g-mg-result')).toBeVisible({ timeout: 10_000 });      // có ★★★
  await expect(page.locator('.g-mg-stars')).toHaveText('★★★');
  await page.waitForTimeout(700);
  await checkCard(page, 'result-stars');
  await page.locator('[data-act="minigame-done"]').tap();

  await play(page, 'mg_cipher');
  // GDD Trang 1 v0.4 §7.1: ô theo cụm từ + bàn phím game; Kho không truyền params → câu của Đức
  const answer = await page.evaluate(async () => { const path = '/src/content/ciphers.ts'; return ((await import(/* @vite-ignore */ path)) as { CIPHERS: { duc: { answer: string } } }).CIPHERS.duc.answer; });
  const letters = [...answer.normalize('NFC')].filter((c) => c !== ' ');
  for (const b of await page.locator('.mg-cipher-keys button').all()) {
    const box = (await b.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
  const fill = async (from: number, to: number) => { for (const ch of letters.slice(from, to)) await page.locator(`[data-key="${ch}"]`).tap(); };
  await fill(0, 12);
  await checkPlaying(page, 'mg_cipher-mid', 'mg-cipher');
  // "giải xong" chỉ hiện chưa tới 1 giây rồi sang kết quả → đo một lần ở cỡ khó nhất
  await page.setViewportSize({ width: 800, height: 300 });
  await applyTextZoom(page, BIG_TEXT);
  await fill(12, letters.length);
  await expect(page.getByTestId('mg-cipher-solved')).toBeVisible();
  const solved = await measure(page, 'mg-cipher');
  await page.screenshot({ path: `${SHOTS}/mg_cipher-solved-800x300-1.3.png` });
  expect([solved.spill, solved.scroll <= 0]).toEqual([[], true]);
  await expect(page.locator('.g-mg-result')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId('minigame-coin')).toBeVisible();          // lượt Kho hợp lệ: +50 Xu Kỷ Niệm
  await applyTextZoom(page, 1);
  await page.locator('[data-act="minigame-done"]').tap();

  await play(page, 'mg_rules');
  const tails = await page.evaluate(async () => { const path = '/src/game/minigames/games/mg_rules.ts'; return ((await import(/* @vite-ignore */ path)) as { RULES: { lines: { tail: string }[] } }).RULES.lines.map((l) => l.tail); });
  for (const t of tails.slice(0, 4)) await page.locator('[data-slot]', { hasText: t }).tap();
  await expect(page.locator('[data-testid="mg-rules"] li[data-done]')).toHaveCount(4);
  await checkPlaying(page, 'mg_rules-four', 'mg-rules');
  await page.locator('[data-slot]', { hasText: tails[4] }).tap();
  await expect(page.locator('.g-mg-result')).toBeVisible({ timeout: 10_000 });
  await page.locator('[data-act="minigame-done"]').tap();
  expect(errors).toEqual([]);
});

test('màn luật lần đầu (trong Ngày): vừa màn, bấm Bắt đầu vào chơi được', async ({ page }) => {
  test.setTimeout(420_000);
  const errors = collectErrors(page);
  await openGame(page, '&day=d.g06.01&step=q_m1_main_01.s03');
  await expect.poll(async () => {
    if (await page.locator(MG).count()) return true;
    await page.evaluate(() => { const b = document.querySelector<HTMLButtonElement>('[data-act="free-continue"]'); if (b) b.click(); else window.__game!.botStep({ name: 'Bot', optional: false }); });
    return false;
  }, { timeout: 120_000, intervals: [300] }).toBe(true);
  await page.touchscreen.tap(5, 5);
  await expect(page.locator('.g-mg-rules')).toBeVisible();
  await checkCard(page, 'rules-screen');
  await page.locator('[data-act="minigame-done"]').tap();
  await expect(page.getByTestId('mg-footbag')).toBeVisible();
  expect(errors).toEqual([]);
});

test('?, tạm dừng, kết quả: vừa màn, không cuộn, không gợi ý phím', async ({ page }) => {
  test.setTimeout(420_000);
  const errors = collectErrors(page);
  await openVault(page);
  for (const id of Object.keys(GAMES)) {                                   // ? của cả 11 trò: luật dài ngắn khác nhau
    await play(page, id);
    await page.locator('[aria-label="Luật chơi"]').tap();
    await expect(page.locator('.g-mg-rules')).toBeVisible();
    const text = await page.locator('.g-mg-rules').innerText();
    expect.soft(text, `${id}: luật nhắc phím`).not.toMatch(/Space|Enter|phím|chuột|←|→|click|A\/D/i);
    await checkCard(page, `help-${id}`);
    await page.locator(`${MG} button`, { hasText: 'Quay lại' }).tap();
    await leave(page);
  }
  await play(page, 'mg_demo');
  await page.locator(`${MG} .g-mg-tools button`, { hasText: 'Menu' }).tap();
  await expect(page.locator(`${MG} h3`)).toHaveText('Tạm dừng');
  await expect(page.locator('[data-act="menu-exit"]')).toBeVisible();
  await checkCard(page, 'pause');
  await page.locator(`${MG} button`, { hasText: 'Quay lại' }).tap();
  for (let i = 0; i < 3; i++) await page.locator('.g-mg-board [data-act="minigame-done"]').tap();
  await expect(page.locator('.g-mg-result')).toBeVisible();
  await page.waitForTimeout(700);                                          // con dấu đóng xong
  await checkCard(page, 'result');
  expect(errors).toEqual([]);
});

test('Dựng Căn cứ: kéo thật, ngón thứ hai, hệ thống hủy chạm, chạm lệch ngoài hình', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = collectErrors(page);
  await openVault(page);
  await page.setViewportSize({ width: 800, height: 300 });
  const cdp = await page.context().newCDPSession(page);
  await play(page, 'mg_base_build');
  await page.waitForTimeout(300);
  const at = await mapper(page, 'mg-base-build', 480, 340);
  const tray = (i: number) => ({ x: 172 + i * 62, y: 298 });
  const has = async (x: number, y: number) => (await pixel(page, 'mg-base-build', x + 10, y + 8)) === BOX;
  const spot = { s2: [240, 62], s3: [128, 118], s4: [352, 118] } as const;
  expect(await has(tray(0).x, tray(0).y)).toBe(true);

  // 1. đang giữ thùng ngay trên chỗ số 3 thì hệ thống hủy chạm → thùng về khay, KHÔNG được đặt
  await touch(cdp, 'touchStart', [at(tray(0).x, tray(0).y)]);
  await touch(cdp, 'touchMove', [at(160, 200)]);
  await touch(cdp, 'touchMove', [at(...spot.s3)]);
  await expect.poll(() => has(...spot.s3)).toBe(true);
  await touch(cdp, 'touchCancel', []);
  await expect.poll(() => has(...spot.s3)).toBe(false);
  expect(await has(tray(0).x, tray(0).y)).toBe(true);

  // 2. ngón thứ hai chạm thùng khác rồi nhấc: lần kéo đầu vẫn nguyên, thùng thứ hai không treo lơ lửng
  await touch(cdp, 'touchStart', [at(tray(0).x, tray(0).y, 1)]);
  await touch(cdp, 'touchMove', [at(200, 160, 1)]);
  await touch(cdp, 'touchStart', [at(200, 160, 1), at(tray(2).x, tray(2).y, 2)]);
  await touch(cdp, 'touchMove', [at(200, 160, 1), at(400, 200, 2)]);
  await touch(cdp, 'touchEnd', [at(400, 200, 2)]);                          // nhấc ngón 2 (touchEnd ghi ngón được nhấc)
  await page.waitForTimeout(80);
  expect(await has(tray(2).x, tray(2).y)).toBe(true);
  await touch(cdp, 'touchMove', [at(...spot.s3, 1)]);
  await touch(cdp, 'touchEnd', [at(...spot.s3, 1)]);
  await expect.poll(() => has(...spot.s3)).toBe(true);
  expect(await has(tray(0).x, tray(0).y)).toBe(false);

  // 3. kéo thùng đã đặt mà bị hủy → về lại đúng chỗ đã đặt
  await touch(cdp, 'touchStart', [at(...spot.s3)]);
  await touch(cdp, 'touchMove', [at(...spot.s4)]);
  await touch(cdp, 'touchCancel', []);
  await expect.poll(() => has(...spot.s3)).toBe(true);
  expect(await has(...spot.s4)).toBe(false);

  // 4. chạm lệch 20 px màn hình phía trên thùng (hình chỉ cao 34 px) vẫn nhấc được
  const b = at(tray(3).x, tray(3).y);
  await touch(cdp, 'touchStart', [{ x: b.x, y: b.y - 20, id: 1 }]);
  const target = at(...spot.s2);
  await touch(cdp, 'touchMove', [{ x: target.x, y: target.y + 10, id: 1 }]);
  await touch(cdp, 'touchMove', [{ x: target.x, y: target.y - 20, id: 1 }]);
  await touch(cdp, 'touchEnd', []);
  await expect.poll(() => has(...spot.s2)).toBe(true);
  await leave(page);
  expect(errors).toEqual([]);
});

test('Đua thuyền: hủy chạm lúc nạp lực không phóng thuyền, nhấc tay mới phóng; Đá cầu: chạm cạnh khung vẫn tính', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = collectErrors(page);
  await openVault(page);
  await page.setViewportSize({ width: 844, height: 390 });
  const cdp = await page.context().newCDPSession(page);
  await play(page, 'mg_boat');
  await page.locator('[data-fold="roof"]').tap();
  const at = await mapper(page, 'mg-boat-canvas', 480, 330);
  const bar = () => pixel(page, 'mg-boat-canvas', 35, 172);                 // giữa vùng xanh: chỉ vẽ khi chưa phóng
  await expect.poll(bar).toBe(GREEN);
  await touch(cdp, 'touchStart', [at(200, 200)]);
  await page.waitForTimeout(250);
  await touch(cdp, 'touchCancel', []);
  await page.waitForTimeout(300);
  expect(await bar()).toBe(GREEN);
  // ngón thứ hai chạm rồi nhấc khi ngón đầu còn giữ: vẫn đang nạp
  await touch(cdp, 'touchStart', [at(200, 200, 1)]);
  await touch(cdp, 'touchStart', [at(200, 200, 1), at(300, 100, 2)]);
  await touch(cdp, 'touchEnd', [at(300, 100, 2)]);
  await page.waitForTimeout(200);
  expect(await bar()).toBe(GREEN);
  await touch(cdp, 'touchEnd', [at(200, 200, 1)]);
  await expect.poll(bar).not.toBe(GREEN);
  await checkPlaying(page, 'mg_boat-race', 'mg-boat-canvas', [SIZES[0]]);
  await leave(page);

  await play(page, 'mg_footbag');
  await page.setViewportSize({ width: 844, height: 390 });
  const cv = (await page.getByTestId('mg-footbag').boundingBox())!, host = (await page.locator('.g-mg-board').boundingBox())!;
  expect(cv.x - host.x).toBeGreaterThan(20);                                // có khoảng trống cạnh khung vẽ
  // trò nhận cú chạm = nó chặn hành vi mặc định của pointerdown
  await page.evaluate(() => { const w = window as unknown as { __taps: boolean[] }; w.__taps = []; window.addEventListener('pointerdown', (e) => w.__taps.push(e.defaultPrevented)); });
  for (const p of [[host.x + 10, host.y + 10], [host.x + host.width - 10, host.y + host.height - 10], [cv.x + cv.width / 2, cv.y + cv.height / 2]]) await page.touchscreen.tap(p[0], p[1]);
  expect(await page.evaluate(() => (window as unknown as { __taps: boolean[] }).__taps)).toEqual([true, true, true]);
  // nút bên phải không bị tính là cú đá
  await page.locator('[aria-label="Luật chơi"]').tap();
  expect(await page.evaluate(() => (window as unknown as { __taps: boolean[] }).__taps[3])).toBe(false);
  await page.locator(`${MG} button`, { hasText: 'Quay lại' }).tap();
  await leave(page);
  expect(errors).toEqual([]);
});
