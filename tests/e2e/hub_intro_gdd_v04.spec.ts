/**
 * HUB 2026 mở đầu theo GDD Trang 1 v0.4 §2–4, §15 ca 01–04 (viết, CHƯA chạy): desktop + cảm ứng ngang.
 * Chơi bằng thao tác thật: click / chạm vào sổ đỏ, thùng, mẩu giấy; qua thoại bằng Space (desktop) hoặc chạm vùng đọc (cảm ứng).
 */
import { expect, test, type Page } from '@playwright/test';
import { expectCleanLayout, openGame } from './helpers/mobile';
import { exposeUi } from './helpers/uiState';

const ui = (page: Page) => page.evaluate(() => window.__ui!.get() as unknown as {
  mode: string | null; dialogue: { text: string } | null; narrator: { text: string } | null; profile: boolean; panel: string | null;
  objective: string | null; fade: { on: boolean }; boxView: { reading?: string | null } | null; notebook: { stage: string } | null; stageControl: unknown;
});
const active = (page: Page) => page.evaluate(() => (window.__game!.state() as unknown as { active: string[] }).active);

/** Một lượt thoại = một lần bấm hợp lệ. Cảm ứng: chạm vùng trống; desktop: Space. */
async function advance(page: Page, touch: boolean) {
  const vp = page.viewportSize()!;
  if (touch) await page.touchscreen.tap(Math.round(vp.width * 0.5), Math.round(vp.height * 0.3));
  else await page.keyboard.press('Space');
}
async function readUntil(page: Page, touch: boolean, until: () => Promise<boolean>, max = 40) {
  for (let i = 0; i < max; i++) {
    if (await until()) return;
    const s = await ui(page);
    if (s.dialogue || s.narrator) await advance(page, touch);
    await page.waitForTimeout(250);
  }
  expect(await until()).toBe(true);
}

for (const kind of ['desktop', 'touch'] as const) {
  const touch = kind === 'touch';
  test.describe(`HUB mở đầu GDD v0.4 — ${kind}`, () => {
    test.use(touch ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } });

    test('ca 01–04: cutscene 5 nhịp → form → sổ đỏ → xem thùng sớm → đọc sổ → chọn giấy → một lần sang Trang 1', async ({ page }) => {
      test.setTimeout(240_000);
      await exposeUi(page);
      await openGame(page, '', touch);

      // --- ca 01: năm nhịp, form chỉ hiện sau câu cuối; giữ phím di chuyển không làm nhân vật đi
      const beats: string[] = [];
      if (!touch) await page.keyboard.down('KeyW');
      await readUntil(page, touch, async () => {
        const s = await ui(page);
        const text = s.dialogue?.text ?? s.narrator?.text;
        if (text && beats[beats.length - 1] !== text) beats.push(text);
        if (!s.profile) expect(s.objective, 'mục tiêu ẩn trong cutscene').toBeNull();
        return s.profile;
      });
      if (!touch) await page.keyboard.up('KeyW');
      expect(beats).toHaveLength(7);                                         // 5 nhịp = 7 lượt bấm (b96e8c5 chia dòng dài)
      expect(beats[0]).toBe('Năm 2026. Mới chuyển trọ về gần chỗ làm việc mới.');
      expect(beats[6]).toContain('Tên của mình mờ hết trơn rồi…');
      if (touch) await expectCleanLayout(page, `${kind}: form tên`, '[data-testid="profile"]');
      await page.fill('[data-act="name"]', 'Ánh Dương');
      await page.click('[data-act="gender-female"]');
      await page.click('[data-act="profile-ok"]');
      await expect.poll(async () => (await ui(page)).profile).toBe(false);

      // --- sau form: quest sổ đỏ + marker, trả điều khiển
      await expect.poll(async () => (await active(page)).includes('q_hub_pd_01.s02')).toBe(true);
      await expect.poll(async () => (await ui(page)).objective).toContain('cuốn sổ cũ');
      // Vuốt một đoạn ngắn để quay về chế độ cảm ứng sau khi gõ form. Vuốt = xoay nhìn; còn CHẠM vào cảnh là tương tác vật gần nhất
      // (đang ngồi ghế thì mở đọc cuốn Album ngay, trước ca 02 muốn xem thùng sớm).
      if (touch) {
        const vp = page.viewportSize()!;
        const cdp = await page.context().newCDPSession(page);
        const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: vp.height * 0.4 }] });
        await send('touchStart', vp.width * 0.6);
        for (let k = 1; k <= 5; k++) await send('touchMove', vp.width * 0.6 + k * 16);
        await send('touchEnd');
        await cdp.detach();
        await expect.poll(async () => ((await page.evaluate(() => window.__game!.state())) as unknown as { device: string }).device).toBe('touch');
      }

      // --- ca 02: mở thùng trước → chỉ xem, mẩu giấy chưa phát sáng, thử chọn không kích hoạt ký ức
      await page.evaluate(() => window.__game!.hubTeleport(-1.4, -1.0, 2.3));
      await page.evaluate(() => window.__game!.hubClick('itr.hub.memory_box'));
      await expect.poll(async () => (await ui(page)).panel).toBe('box3d');
      await expect(page.locator('[data-testid="box-hint"]')).toContainText('chưa sáng');
      const pt = await page.evaluate(() => window.__game!.hubPoint('art_m1_01'));
      if (pt) await page.evaluate(({ x, y }) => window.__game!.boxPick('art_m1_01') ?? [x, y], pt);
      await readUntil(page, touch, async () => !(await ui(page)).dialogue && !(await ui(page)).narrator, 10);
      expect((await ui(page)).mode).toBe('hub');
      expect(await active(page)).toContain('q_hub_pd_01.s02');              // mục tiêu vẫn ở sổ
      await page.click('[data-act="close"]');
      await expect.poll(async () => (await ui(page)).panel).toBeNull();

      // --- ca 03: sổ đỏ (= Album) — 3 lượt, các khung ảnh trống, đọc hết mới đóng
      await page.evaluate(() => window.__game!.hubTeleport(1.85, -1.2, 0));
      await page.evaluate(() => window.__game!.hubClick('itr.hub.notebook'));
      await readUntil(page, touch, async () => (await ui(page)).panel === 'notebook', 10);
      await expect(page.locator('[data-testid="panel-notebook"] .g-album-spread')).toBeVisible();   // sổ đỏ = giao diện Album
      await expect.poll(async () => (await ui(page)).notebook?.stage).toBe('frames');
      if (touch) await expectCleanLayout(page, `${kind}: sổ đỏ`, '[data-testid="panel-notebook"]');
      await readUntil(page, touch, async () => (await ui(page)).panel === null && !(await ui(page)).dialogue);
      await expect.poll(async () => (await active(page)).includes('q_hub_pd_04.s01')).toBe(true);
      await expect.poll(async () => (await ui(page)).objective).toContain('thùng carton cũ');

      // --- ca 04: mở thùng → 3 lượt → chọn giấy (hào quang) → "Mật lệnh số 01 – C…" → 4 lượt → fade một lần
      await page.evaluate(() => window.__game!.hubTeleport(-1.4, -1.0, 2.3));
      await page.evaluate(() => window.__game!.hubClick('itr.hub.memory_box'));
      await readUntil(page, touch, async () => (await ui(page)).panel === 'box3d' && !(await ui(page)).dialogue && !(await ui(page)).narrator);
      await expect(page.locator('[data-testid="box-hint"]')).toContainText('đang sáng');
      await page.evaluate(() => { const g = window.__game!; g.boxPick('art_m1_01'); g.boxPick('art_m1_01'); g.boxPick('art_m1_01'); });   // chạm liên tiếp
      // desktop: dòng "Mật lệnh số 01 – C…" ở khung chú thích thùng; cảm ứng: lời dẫn toàn màn che khung đó ngay → kiểm lời dẫn đầu của chuỗi 4 lượt
      if (touch) await expect.poll(async () => (await ui(page)).narrator?.text ?? (await ui(page)).dialogue?.text ?? '', { timeout: 5_000 }).toContain('Mẩu giấy vẽ đầy ký tự');
      else await expect(page.locator('[data-testid="box-reading"]')).toContainText('Mật lệnh số 01 – C…');
      const lines: string[] = [];
      await readUntil(page, touch, async () => {
        const s = await ui(page);
        const text = s.dialogue?.text ?? s.narrator?.text;
        if (text && lines[lines.length - 1] !== text) lines.push(text);
        return s.mode === 'day';
      }, 80);
      expect(lines).toHaveLength(4);
      expect(lines[3]).toBe('Mà mấy chữ kiểu này sao hồi đó mình hiểu được hay vậy?');
      await expect.poll(async () => (await ui(page)).mode, { timeout: 30_000 }).toBe('day');
    });

    test('save cũ đã vào Trang 1: bỏ qua cutscene và quest HUB, không kẹt', async ({ page }) => {
      await exposeUi(page);
      await openGame(page, '&hub=1', touch);
      await expect.poll(async () => (await ui(page)).mode, { timeout: 60_000 }).toBe('hub');
      const act = await active(page);
      expect(act).not.toContain('q_hub_pd_01.s02');
      expect(act).not.toContain('q_hub_pd_04.s01');
      expect((await ui(page)).profile).toBe(false);
    });
  });
}
