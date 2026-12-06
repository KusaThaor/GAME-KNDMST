/**
 * Mobile v3: hai ngón cùng lúc + buông ngón khi trang bị gián đoạn. Cảm ứng là MÔ PHỎNG của Chrome (CDP Input.dispatchTouchEvent):
 * cũng như điện thoại thật, khi đang có ngón khác giữ màn hình thì trình duyệt KHÔNG tạo `click` cho ngón thứ hai.
 */
import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { openGame, untilFree } from './helpers/mobile';

test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, actionTimeout: 20_000 });

type Pt = { x: number; y: number; id: number };
type St = {
  player: { x: number; z: number } | null; step: string | null; device: string;
  camera: { state: string; yaw: number; distance: number } | null;
  ui: { panel: string | null; dialogue: string | null };
};
const state = (page: Page) => page.evaluate(() => window.__game!.state() as unknown as St);
const gait = async (page: Page) => (await state(page)).camera!.state;
/** `touchEnd`: danh sách là các ngón vừa NHẤC ([] = nhấc hết); `touchStart`/`touchMove`: mọi ngón đang chạm. */
const send = (cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', points: Pt[]) =>
  cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p) => ({ ...p, radiusX: 4, radiusY: 4, force: 1 })) });
const center = async (page: Page, sel: string) => { const b = (await page.locator(sel).first().boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const dist = (a: St, b: St) => Math.hypot(a.player!.x - b.player!.x, a.player!.z - b.player!.z);
const frames = (page: Page, n = 6) => page.evaluate((k) => new Promise<void>((r) => { let i = 0; const f = () => (++i >= k ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

/** Đứng tự do trong Ngày, cạnh NPC_A nếu `near`. Trả phiên CDP và tâm nút tròn. */
async function openDay(page: Page, near = false, query = '') {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openGame(page, near ? `&day=d.g07.03&step=q_m1_main_05.s01${query}` : `&day=d.g06.01${query}`);
  await untilFree(page, 'day');
  if (near) {
    await page.evaluate(() => window.__game!.teleportTo('NPC_A'));
    await expect(page.locator('[data-act="interact"]')).toBeVisible({ timeout: 20_000 });
  }
  return { cdp: await page.context().newCDPSession(page), st: await center(page, '[data-testid="stick"]'), errors };
}
/** Ngón trái giữ nút tròn, đẩy sang `dx`,`dy` (đi bộ). */
async function hold(page: Page, cdp: CDPSession, st: { x: number; y: number }, dx = 0, dy = -30, id = 1): Promise<Pt> {
  await send(cdp, 'touchStart', [{ ...st, id }]);
  const f = { id, x: st.x + dx, y: st.y + dy };
  await send(cdp, 'touchMove', [f]);
  await expect.poll(() => gait(page)).not.toBe('idle');
  return f;
}
/** Ngón thứ hai chạm rồi nhấc ở `sel` trong khi ngón `held` vẫn giữ. */
async function tapSecond(page: Page, cdp: CDPSession, held: Pt, sel: string, id = 2) {
  const p = { ...(await center(page, sel)), id };
  await send(cdp, 'touchStart', [held, p]);
  await page.waitForTimeout(60);
  await send(cdp, 'touchEnd', [p]);
}
/** Ghi mọi cú click tới trang, để chắc ca "hai ngón" thật sự không có click nào giúp. */
const watchClicks = (page: Page) => page.evaluate(() => {
  const w = window as unknown as { __clicks: string[] };
  w.__clicks = [];
  document.addEventListener('click', (e) => w.__clicks.push((e.target as Element).closest('[data-act]')?.getAttribute('data-act') ?? (e.target as Element).tagName), true);
});
const clicks = (page: Page) => page.evaluate(() => (window as unknown as { __clicks: string[] }).__clicks);

test('giữ nút tròn + kéo camera + bấm ✋: thoại mở đúng một lần (không nhảy câu), nhân vật dừng', async ({ page }) => {
  test.setTimeout(240_000);
  const { cdp, st, errors } = await openDay(page, true);
  await watchClicks(page);
  const s0 = await state(page);
  const f1 = await hold(page, cdp, st, 0, -14);                                       // đi VỀ PHÍA bạn (bị chặn lại ngay trước mặt) để luôn còn trong tầm ✋
  await send(cdp, 'touchStart', [f1, { id: 2, x: 520, y: 150 }]);
  for (let i = 1; i <= 6; i++) await send(cdp, 'touchMove', [f1, { id: 2, x: 520 + i * 12, y: 150 }]);
  await send(cdp, 'touchEnd', [{ id: 2, x: 592, y: 150 }]);
  await frames(page);
  expect(Math.abs((await state(page)).camera!.yaw - s0.camera!.yaw)).toBeGreaterThan(0.1);

  await page.evaluate(() => window.__game!.teleportTo('NPC_A'));
  await expect(page.locator('[data-act="interact"]')).toBeVisible();
  await tapSecond(page, cdp, f1, '[data-act="interact"]', 3);
  await expect(page.locator('[data-testid="dialogue"]')).toBeVisible();
  const first = (await state(page)).ui.dialogue;
  await page.waitForTimeout(600);
  expect((await state(page)).ui.dialogue).toBe(first);
  expect(await clicks(page)).toEqual([]);
  await expect(page.locator('[data-testid="stick"]')).toHaveCount(0);
  expect(await gait(page)).toBe('idle');
  await send(cdp, 'touchEnd', []);
  expect(errors).toEqual([]);
});

test('giữ nút tròn + bấm Chụp: mở khung ngắm, không tự chụp; chân máy: giữ nút tròn vẫn zoom và bấm chụp được', async ({ page }) => {
  test.setTimeout(240_000);
  const { cdp, st, errors } = await openDay(page);
  const f1 = await hold(page, cdp, st);
  await tapSecond(page, cdp, f1, '[data-testid="touch-camera"]');
  await expect(page.getByTestId('viewfinder')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.locator('[data-act="cam-exit"]')).toHaveCount(0);                  // chưa có màn xem lại = chưa chụp
  await send(cdp, 'touchEnd', []);

  await page.locator('[data-act="cam-mode-tripod"]').tap();
  const st2 = await center(page, '[data-testid="stick"]');
  await send(cdp, 'touchStart', [{ ...st2, id: 1 }]);
  const f2 = { id: 1, x: st2.x + 25, y: st2.y };
  await send(cdp, 'touchMove', [f2]);
  await tapSecond(page, cdp, f2, '[data-act="cam-zoom-in"]');
  await expect(page.getByTestId('cam-zoom')).not.toHaveText('1.0×');
  await tapSecond(page, cdp, f2, '[data-act="cam-zoom-out"]', 3);
  await expect(page.getByTestId('cam-zoom')).toHaveText('1.0×');                       // mỗi lần bấm đúng một nấc
  await tapSecond(page, cdp, f2, '[data-act="cam-shutter"]', 4);                       // Đặt máy: chưa đếm giờ
  await expect(page.locator('[data-act="cam-mode-tripod"]')).toHaveAttribute('data-state', 'placed');
  await expect(page.getByTestId('viewfinder')).toHaveAttribute('data-step', 'stand');
  await expect(page.locator('[data-act="cam-shutter"]')).not.toHaveClass(/is-counting/);
  await tapSecond(page, cdp, f2, '[data-act="cam-shutter"]', 4);                       // Chụp: bắt đầu đếm
  await expect(page.locator('[data-act="cam-shutter"]')).toHaveClass(/is-counting/);
  await page.waitForTimeout(400);
  await expect(page.locator('[data-act="cam-shutter"]')).toHaveClass(/is-counting/);   // không bị bấm thêm lần nữa thành hủy
  await send(cdp, 'touchEnd', []);
  expect(errors).toEqual([]);
});

test('hẹn giờ chụp: giữ nút tròn chạy vào khung + bấm "Tạo dáng" bằng ngón kia', async ({ page }) => {
  test.setTimeout(240_000);
  await openGame(page, '&day=d.g07.03&step=q_m1_main_05.s05', true, 'top');
  const start = page.locator('[data-act="photo-start"]');
  await expect.poll(async () => {
    await page.evaluate(() => { if (!document.querySelector('[data-act="photo-start"]')) window.__game!.botStep({ name: 'Bot', optional: false }); });
    return start.count();
  }, { timeout: 90_000, intervals: [200] }).toBe(1);
  await start.tap();
  await expect(page.locator('[data-act="photo-pose"]')).toBeVisible({ timeout: 20_000 });
  const cdp = await page.context().newCDPSession(page);
  const st = await center(page, '[data-testid="stick"]');
  await send(cdp, 'touchStart', [{ ...st, id: 1 }]);
  const f1 = { id: 1, x: st.x, y: st.y - 25 };
  await send(cdp, 'touchMove', [f1]);
  await tapSecond(page, cdp, f1, '[data-act="photo-pose"]');
  await expect(page.locator('[data-testid="photo-countdown"]')).toContainText('Giữ nguyên nha!');
  await send(cdp, 'touchEnd', []);
});

test('một ngón / chuột / element.click(): mỗi lần bấm chạy đúng một lần; trượt ra ngoài rồi thả thì hủy', async ({ page }) => {
  test.setTimeout(240_000);
  const { cdp, errors } = await openDay(page);
  // nút Chụp mở khung ngắm: cú click ăn theo không được trúng nút chụp vừa hiện ra
  await page.locator('[data-testid="touch-camera"]').tap();
  await expect(page.getByTestId('viewfinder')).toBeVisible();
  await page.waitForTimeout(800);
  await expect(page.locator('[data-act="cam-exit"]')).toHaveCount(0);

  const plus = page.locator('[data-act="cam-zoom-in"]');
  const val = async () => parseFloat((await page.getByTestId('cam-zoom').textContent())!);
  await plus.tap();
  await page.waitForTimeout(300);
  const step = (await val()) - 1;
  expect(step).toBeGreaterThan(0);
  await plus.tap();
  await page.waitForTimeout(300);
  expect(await val()).toBeCloseTo(1 + step * 2, 5);
  await plus.evaluate((el) => (el as HTMLElement).click());
  await expect.poll(val).toBeCloseTo(1 + step * 3, 5);

  const p = { ...(await center(page, '[data-act="cam-zoom-out"]')), id: 5 };
  await send(cdp, 'touchStart', [p]);
  await send(cdp, 'touchMove', [{ ...p, x: p.x - 90 }]);
  await send(cdp, 'touchEnd', []);
  await page.waitForTimeout(300);
  expect(await val()).toBeCloseTo(1 + step * 3, 5);

  await page.locator('[data-act="cam-zoom-out"]').click();                             // chuột
  await expect.poll(val).toBeCloseTo(1 + step * 2, 5);
  expect(errors).toEqual([]);
});

test('bản đồ: chạm bản đồ nhỏ cạnh bạn không mở thoại; kéo trên bản đồ lớn không xoay camera', async ({ page }) => {
  test.setTimeout(240_000);
  const { cdp, errors } = await openDay(page, true);
  const mini = page.locator('.g-minimap');
  await expect(mini).toBeVisible();
  const b = (await mini.locator('canvas').boundingBox())!;
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await expect(page.getByTestId('full-map')).toBeVisible();
  await page.waitForTimeout(500);
  expect((await state(page)).ui.dialogue).toBeNull();

  const s0 = await state(page);
  const m = await center(page, '.g-fullmap-canvas');
  await send(cdp, 'touchStart', [{ ...m, id: 1 }]);
  for (let i = 1; i <= 8; i++) await send(cdp, 'touchMove', [{ id: 1, x: m.x - i * 10, y: m.y }]);
  await send(cdp, 'touchEnd', []);
  await page.waitForTimeout(500);                                                     // Chrome bỏ `click` của cú chạm tới ngay sau một cú kéo nhanh
  await page.locator('[data-act="map-close"]').tap();
  await expect(page.getByTestId('full-map')).toHaveCount(0);
  await frames(page);
  const s = await state(page);
  expect(s.camera!.yaw).toBeCloseTo(s0.camera!.yaw, 5);
  expect(s.camera!.distance).toBeCloseTo(s0.camera!.distance, 5);
  expect(s.ui.dialogue).toBeNull();
  expect(errors).toEqual([]);
});

test('mở bảng giữa lúc giữ nút tròn: dừng hẳn, đóng bảng không tự đi tiếp', async ({ page }) => {
  test.setTimeout(240_000);
  const { cdp, st } = await openDay(page);
  const f1 = await hold(page, cdp, st);
  await page.evaluate(() => window.__game!.openPanel('menu'));
  await expect(page.locator('[data-testid="panel-menu"]')).toBeVisible();
  await expect.poll(() => gait(page)).toBe('idle');
  await send(cdp, 'touchMove', [{ ...f1, y: f1.y - 10 }]);                             // ngón vẫn đang giữ và nhích
  await page.evaluate(() => (document.querySelector('[data-act="resume"]') as HTMLElement).click());
  await expect(page.locator('[data-testid="panel-menu"]')).toHaveCount(0);
  const a = await state(page);
  await page.waitForTimeout(500);
  expect(dist(a, await state(page))).toBeLessThan(0.05);
  await send(cdp, 'touchEnd', []);
  await hold(page, cdp, await center(page, '[data-testid="stick"]'), 0, -30, 7);       // chạm lại thì đi được ngay
  await send(cdp, 'touchEnd', []);
  await expect.poll(() => gait(page)).toBe('idle');
});

test('mất tiêu điểm / ẩn trang / pagehide / pointercancel giữa lúc giữ: dừng, nút tròn về chỗ, chạm lại dùng được', async ({ page }) => {
  test.setTimeout(240_000);
  const { cdp, st } = await openDay(page);
  const interrupts: [string, () => Promise<unknown>][] = [
    ['blur', () => page.evaluate(() => window.dispatchEvent(new Event('blur')))],
    ['pagehide', () => page.evaluate(() => window.dispatchEvent(new Event('pagehide')))],
    ['ẩn trang', () => page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
      delete (document as unknown as Record<string, unknown>).visibilityState;
      document.dispatchEvent(new Event('visibilitychange'));
    })],
    ['pointercancel', () => send(cdp, 'touchCancel', [])],
  ];
  let id = 10;
  for (const [name, interrupt] of interrupts) {
    // ngón trái đi, ngón phải đang kéo camera
    const f1 = await hold(page, cdp, st, 0, -30, ++id);
    const f2 = { id: ++id, x: 560, y: 150 };
    await send(cdp, 'touchStart', [f1, f2]);
    await send(cdp, 'touchMove', [f1, { ...f2, x: 530 }]);
    await interrupt();
    await expect.poll(() => gait(page), { message: `${name}: phải dừng` }).toBe('idle');
    await expect(page.locator('[data-testid="stick"]'), name).toHaveAttribute('data-gait', 'idle');
    if (name !== 'pointercancel') {
      // hai ngón vẫn còn trên màn: nhích tiếp cũng không đi, không xoay
      await frames(page);
      const before = await state(page);
      await send(cdp, 'touchMove', [{ ...f1, y: f1.y - 12 }, { ...f2, x: 470 }]);
      await frames(page, 10);
      const after = await state(page);
      expect(after.camera!.state, name).toBe('idle');
      expect(after.camera!.yaw, name).toBeCloseTo(before.camera!.yaw, 4);
      await send(cdp, 'touchEnd', []);
    }
    await hold(page, cdp, st, 0, 30, ++id);                                            // chạm lại: một ngón đi được ngay
    await send(cdp, 'touchEnd', []);
    await expect.poll(() => gait(page)).toBe('idle');
  }
});

test('ngón ma (mất pointerup như trên iOS): nút tròn không chết, kéo một ngón là xoay chứ không phải chụm', async ({ page }) => {
  test.setTimeout(240_000);
  const { cdp, st } = await openDay(page);
  // giả ngón chạm xuống mà trình duyệt không bao giờ báo nhấc
  await page.evaluate(() => {
    const down = (el: Element, pointerId: number, isPrimary: boolean) => {
      const r = el.getBoundingClientRect();
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch', pointerId, isPrimary, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
    };
    down(document.querySelector('#app > canvas')!, 901, true);
    down(document.querySelector('[data-testid="stick-zone"]')!, 902, false);
  });
  await hold(page, cdp, st, 0, -30, 1);                                                // nút tròn nhận ngón mới
  await send(cdp, 'touchEnd', []);
  await expect.poll(() => gait(page)).toBe('idle');

  await page.evaluate(() => document.querySelector('#app > canvas')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', pointerId: 903, isPrimary: true, clientX: 420, clientY: 200 })));
  const s0 = await state(page);
  await send(cdp, 'touchStart', [{ id: 2, x: 600, y: 150 }]);
  for (let i = 1; i <= 8; i++) await send(cdp, 'touchMove', [{ id: 2, x: 600 - i * 12, y: 150 }]);
  await send(cdp, 'touchEnd', []);
  await frames(page);
  const s1 = await state(page);
  expect(Math.abs(s1.camera!.yaw - s0.camera!.yaw)).toBeGreaterThan(0.1);
  expect(s1.camera!.distance).toBeCloseTo(s0.camera!.distance, 5);
});

test('máy quay dọc giữa lúc giữ nút tròn: màn nhắc xoay hiện thì nhân vật dừng, xoay lại đi tiếp được', async ({ page }) => {
  test.setTimeout(240_000);
  const { cdp, st } = await openDay(page, false, '&rotategate=1');
  const f1 = await hold(page, cdp, st);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('[data-testid="rotate-gate"]')).toBeVisible();
  await expect.poll(() => gait(page)).toBe('idle');
  await send(cdp, 'touchMove', [{ ...f1, y: f1.y - 8 }]);
  await frames(page);
  expect(await gait(page)).toBe('idle');
  await send(cdp, 'touchEnd', []);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('[data-testid="rotate-gate"]')).toHaveCount(0);
  await hold(page, cdp, await center(page, '[data-testid="stick"]'), 0, 30, 9);
  await send(cdp, 'touchEnd', []);
});
