/**
 * Phòng 2026 (hub) góc nhìn thứ nhất — bàn phím và chuột thật (page.keyboard / page.mouse).
 * Vào phòng → đi tới Hộp Kỷ Vật → E mở → lần đầu chỉ mật lệnh bấm được → Trang 1 → xong → về phòng → món kế sáng → bấm được.
 */
import { expect, test, type Page } from '@playwright/test';

type Item = { id: string; kind: 'artifact' | 'decor'; state: 'glow' | 'normal' | 'dim'; clickable: boolean };
type HubV = { player: { x: number; z: number; yaw: number; pitch: number }; nearest: string | null; boxOpen: boolean; items: Item[] };
type St = { mode: string | null; flow: string; day: string | null; days: Record<string, string>; artifacts: Record<string, string>; pages: Record<string, string>; hub: HubV | null; ui: { dialogue: string | null; panel: string | null } };
const state = (page: Page) => page.evaluate(() => window.__game!.state() as unknown as St);
const hubv = async (page: Page) => (await state(page)).hub!;
const DEG = Math.PI / 180;

const collectErrors = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
};
async function open(page: Page, query = '') {
  await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
  await page.goto(`/?play=1${query}`);
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
}
/** Bấm Space (phím thật) cho tới khi hết thoại/thông báo. */
async function spaceThrough(page: Page, maxMs = 20_000) {
  const t0 = Date.now();
  for (;;) {
    await page.waitForTimeout(250);
    const busy = await page.evaluate(() => !!document.querySelector('[data-testid="dialogue"], [data-testid="narrator-banner"], [data-testid="notice"]'));
    if (!busy) { await page.waitForTimeout(300); if (!(await page.evaluate(() => !!document.querySelector('[data-testid="dialogue"], [data-testid="narrator-banner"], [data-testid="notice"]')))) return; }
    else await page.keyboard.press('Space');
    if (Date.now() - t0 > maxMs) throw new Error('thoại không chịu qua');
  }
}
/** Bấm chuột thật vào một vật/món trong phòng (toạ độ lấy từ chính camera của game). */
async function clickHub(page: Page, id: string) {
  const pt = await page.evaluate((x) => window.__game!.hubPoint(x), id);
  expect(pt, `không thấy ${id} trên màn hình`).not.toBeNull();
  await page.mouse.click(pt!.x, pt!.y);
}
/** Bot chơi hết Trang đang mở rồi bấm Space ở màn kết Trang để về phòng. */
async function finishDay(page: Page) {
  const t0 = Date.now();
  while (!(await page.locator('[data-testid="day-end"]').count())) {
    await page.evaluate(() => {
      // N-01: Trang 1 có trò thật (mật lệnh, đá cầu, lau bảng, mì tôm) — bot không chơi được nên chốt lượt đạt (botStep → passMinigame)
      window.__game!.botStep({ name: 'Tí', optional: false });
    });
    await page.waitForTimeout(60);
    if (Date.now() - t0 > 200_000) throw new Error('không tới màn kết Trang');
  }
  await page.keyboard.press('Space');
  await expect.poll(async () => (await state(page)).mode, { timeout: 60_000 }).toBe('hub');
}
const item = (h: HubV, id: string) => h.items.find((i) => i.id === id);
/** Chờ camera lướt xong vào cận cảnh Hộp Kỷ Vật. */
const boxSettled = (page: Page) => expect.poll(async () => ((await hubv(page)) as HubV & { boxBlend: number }).boxBlend, { timeout: 10_000 }).toBe(1);

test.describe('phòng 2026 góc nhìn thứ nhất', () => {
  test('đi tới hộp → mở → chỉ mật lệnh bấm được → Trang 1 → về phòng → món kế sáng → bấm được', async ({ page }) => {
    test.setTimeout(420_000);
    const errors = collectErrors(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await open(page);
    await expect(page.locator('[data-testid="narrator-banner"], [data-testid="dialogue"]').first()).toBeVisible({ timeout: 30_000 });
    await spaceThrough(page);                                                   // 4 câu mở đầu bằng Space
    await page.locator('[data-act="name"]').fill('Tí');
    await page.locator('[data-act="profile-ok"]').click();
    await expect.poll(async () => (await state(page)).mode).toBe('hub');
    await expect(page.locator('[data-testid="keys"]')).toContainText('WASD');

    // ---- GDD Trang 1 v0.4 §3: quest đầu là sổ đỏ — đọc xong (3 lượt, bằng Space) thì thùng mới "sáng" để mở ra lần đầu ----
    const start = (await hubv(page)).player;
    await page.evaluate(() => window.__game!.hubTeleport(1.85, -1.2, 0));
    await page.evaluate(() => window.__game!.hubClick('itr.hub.notebook'));
    await expect.poll(async () => {
      const st = (await page.evaluate(() => window.__game!.state())) as unknown as { active: string[]; ui: { panel: string | null } };
      if (st.active.includes('q_hub_pd_01.s02') || st.ui.panel) await page.keyboard.press('Space');
      return st.active.includes('q_hub_pd_01.s02') || st.ui.panel !== null;
    }, { timeout: 30_000, intervals: [250] }).toBe(false);
    await page.evaluate(([x, z]) => window.__game!.hubTeleport(x, z, 0), [start.x, start.z]);

    // ---- nhìn quanh (đổi có chủ ý ở 5d07e15, 28/11: phòng quay 360°): rê con trỏ chỉ LIẾC ±35° quanh hướng người,
    //      để yên ở mép màn hình thì không quay vòng; xoay người thật bằng phím ←/→ hoặc kéo chuột/chạm ----
    const p0 = (await hubv(page)).player;
    await page.mouse.move(1279, 360);
    await page.waitForTimeout(1500);
    const right = (await hubv(page)).player;
    expect(right.yaw).toBeLessThan(-34 * DEG);
    expect(right.yaw).toBeGreaterThanOrEqual(-35.5 * DEG);
    await page.waitForTimeout(1000);                                          // con trỏ vẫn ở mép: không được quay tiếp
    expect(Math.abs((await hubv(page)).player.yaw - right.yaw)).toBeLessThan(0.5 * DEG);
    await page.mouse.move(0, 360);
    await page.waitForTimeout(1500);
    const left = (await hubv(page)).player;
    expect(left.yaw).toBeGreaterThan(34 * DEG);
    expect(left.yaw).toBeLessThanOrEqual(35.5 * DEG);
    await page.waitForTimeout(1000);
    expect(Math.abs((await hubv(page)).player.yaw - left.yaw)).toBeLessThan(0.5 * DEG);
    expect(Math.hypot(left.x - p0.x, left.z - p0.z)).toBeLessThan(0.01);      // rê chuột không làm người chơi di chuyển

    // phím ← xoay cả người, vượt giới hạn ±65° của bản cũ (con trỏ để giữa màn nên không liếc thêm)
    await page.mouse.move(640, 360);
    await page.keyboard.down('ArrowLeft');
    // tốc độ xoay theo dt nên phụ thuộc nhịp khung hình của máy chạy test → giữ phím tới khi vượt ngưỡng (tối đa 6 giây), không canh theo thời gian cố định
    await expect.poll(async () => (await hubv(page)).player.yaw, { timeout: 6_000, intervals: [100] }).toBeGreaterThan(66 * DEG);
    await page.keyboard.up('ArrowLeft');
    await page.evaluate(([x, z]) => window.__game!.hubTeleport(x, z, 0), [p0.x, p0.z]);   // trả về hướng ban đầu cho đoạn đi tới hộp

    // ---- đi tới Hộp Kỷ Vật (góc trong cùng bên trái) bằng W, nhìn về phía hộp bằng chuột ----
    // hộp lệch ~38° so với hướng xuất phát; từ 28/11 con trỏ chỉ liếc tối đa 35° (ở mép màn hình), con trỏ ở 18% chỉ cho ~20° →
    // đi lệch hộp, tới được hay không tùy va chạm (lúc xanh lúc đỏ). Đặt con trỏ ở mép trái để nhìn gần đúng hướng hộp.
    await page.mouse.move(0, 330);
    await page.waitForTimeout(800);
    await page.keyboard.down('KeyW');
    await expect.poll(async () => (await hubv(page)).nearest, { timeout: 30_000 }).toBe('itr.hub.memory_box');
    await page.keyboard.up('KeyW');
    const moved = (await hubv(page)).player;
    expect(Math.hypot(moved.x - p0.x, moved.z - p0.z)).toBeGreaterThan(1.5);
    await expect(page.locator('[data-testid="prompt"]')).toContainText('Hộp Kỷ Vật');
    await page.keyboard.press('KeyE');
    await expect(page.locator('[data-testid="panel-box3d"]')).toBeVisible();
    await expect(page.locator('[data-testid="panel-box3d"]')).toHaveAttribute('data-first', 'true');
    await expect(page.locator('[data-testid="box-hint"]')).toContainText('mẩu giấy gấp tư');
    await spaceThrough(page);                                                   // câu "lục đồ" khi mở hộp
    let h = await hubv(page);
    expect(h.boxOpen).toBe(true);
    expect(item(h, 'art_m1_01')).toMatchObject({ state: 'glow', clickable: true });
    // đổi có chủ ý ở 27fd244 (28/11): mọi vật trong hộp đều bấm xem được; kỷ vật chưa tới lượt chỉ còn MỜ (state 'dim'), bấm chỉ nói, không vào cảnh
    for (const id of ['art_m1_02', 'art_m1_03', 'art_m1_05']) expect(item(h, id), id).toMatchObject({ state: 'dim', clickable: true });
    expect(h.items.filter((i) => i.kind === 'decor').length).toBeGreaterThan(h.items.filter((i) => i.kind === 'artifact').length);   // phần lớn là đồ linh tinh
    expect(h.items.filter((i) => i.state === 'glow').map((i) => i.id)).toEqual(['art_m1_01']);     // chỉ một món sáng: mật lệnh
    await boxSettled(page);                                                     // camera lướt xong vào cận cảnh

    // lần đầu: bấm đồ linh tinh / kỷ vật chưa tới lượt → lời dẫn + câu của người chơi (27fd244), KHÔNG vào cảnh, vẫn ở phòng
    await clickHub(page, 'deco.ruler');
    await expect(page.locator('[data-testid="narrator-banner"]')).toContainText('Cây thước nhựa dẻo 20cm', { timeout: 10_000 });
    await spaceThrough(page);
    await clickHub(page, 'art_m1_02');
    await expect(page.locator('[data-testid="narrator-banner"]')).toContainText('thuyền giấy gấp', { timeout: 10_000 });
    await spaceThrough(page);
    expect((await state(page)).mode).toBe('hub');

    // bấm mật lệnh → độc thoại B10 của Player (N-08: mở thùng trước, độc thoại sau; chờ Space) → chuyển cảnh → Trang 1
    await clickHub(page, 'art_m1_01');
    // GDD v0.4 §3/§4: chọn mẩu giấy → 4 lượt (lời dẫn tả mẩu giấy trước, rồi thoại Player) → fade vào Trang 1
    await expect(page.locator('[data-testid="narrator-banner"], [data-testid="dialogue"]').first()).toBeVisible({ timeout: 10_000 });
    await expect.poll(async () => {
      const s = await state(page);
      if (s.ui.dialogue || (s.ui as { narrator?: unknown }).narrator) await page.keyboard.press('Space');
      return `${s.mode}|${s.day}`;
    }, { timeout: 60_000, intervals: [250] }).toBe('day|d.g06.01');

    // ---- xong Trang 1 → về phòng; món kế (Trang 2) sáng, Trang 3–4 còn mờ; mật lệnh đã lên kệ ----
    await finishDay(page);
    await spaceThrough(page, 30_000);                                           // thông báo Album / kệ
    h = await hubv(page);
    // chủ dự án 11/12: sau mỗi ký ức về giữa phòng, không về ghế bàn học
    expect(h.player.x).toBeCloseTo(0, 1);
    expect(h.player.z).toBeCloseTo(0.4, 1);
    expect(item(h, 'art_m1_01')).toBeUndefined();
    expect(item(h, 'art_m1_02')).toMatchObject({ state: 'glow', clickable: true });
    expect(item(h, 'art_m1_03')).toMatchObject({ state: 'dim' });
    expect(item(h, 'art_m1_05')).toMatchObject({ state: 'dim' });
    expect((await state(page)).artifacts.art_m1_01).toBe('on_shelf');

    // tới hộp lần nữa (đặt sẵn cạnh hộp, nhìn về phía hộp), E mở, đồ linh tinh giờ nói một câu, kỷ vật mờ chỉ nói, không vào cảnh
    // (28/11, 5d07e15: thêm cuốn hồ sơ ở (-3,-0.6), cách đây ~1,1 m — hướng 0,75 rad thì nó nằm trong góc nhìn 75° và gần hơn hộp
    //  nên `nearest` ra "itr.hub.book". Quay bớt về phía hộp (0,3 rad): hộp lệch ~25°, cuốn hồ sơ lệch ~88° → ra khỏi góc nhìn.)
    await page.evaluate(() => window.__game!.hubTeleport(-1.9, -0.9, 0.3));
    await page.mouse.move(640, 300);
    await expect.poll(async () => (await hubv(page)).nearest, { timeout: 10_000 }).toBe('itr.hub.memory_box');
    await page.keyboard.press('KeyE');
    await expect(page.locator('[data-testid="panel-box3d"]')).toHaveAttribute('data-first', 'false');
    await spaceThrough(page);
    await boxSettled(page);
    await clickHub(page, 'deco.scarf');
    // R-D (SO_HOA narr_decor_scarf): lời dẫn chuyện tả món đồ trước, rồi mới tới câu của người chơi
    await expect(page.locator('[data-testid="narrator-banner"]')).toContainText('khăn quàng đỏ đã bạc màu');
    await expect.poll(async () => {
      if (!(await page.locator('[data-testid="dialogue"]').count())) await page.keyboard.press('Space');
      return page.locator('[data-testid="dialogue"]').count();
    }, { timeout: 10_000, intervals: [300] }).toBe(1);
    await expect(page.locator('[data-testid="dialogue"]')).toContainText('Khăn quàng đỏ nè');
    await spaceThrough(page);
    await clickHub(page, 'art_m1_05');                                          // kỷ vật mờ: lời dẫn (HUB_ARTIFACT_LOCKED_LINES) rồi mới tới câu của người chơi
    await expect(page.locator('[data-testid="narrator-banner"]')).toContainText('nhóm bạn thân trong buổi cắm trại');
    await expect.poll(async () => {
      if (!(await page.locator('[data-testid="dialogue"]').count())) await page.keyboard.press('Space');
      return page.locator('[data-testid="dialogue"]').count();
    }, { timeout: 10_000, intervals: [300] }).toBe(1);
    await expect(page.locator('[data-testid="dialogue"]')).toContainText('Tấm ảnh chụp chung cả bọn');
    await spaceThrough(page);
    expect((await state(page)).mode).toBe('hub');
    // bấm thuyền giấy (đang sáng) → câu móc → Trang 2
    await clickHub(page, 'art_m1_02');
    await spaceThrough(page);
    await expect.poll(async () => { const s = await state(page); return `${s.mode}|${s.day}`; }, { timeout: 60_000 }).toBe('day|d.g07.01');
    expect(errors).toEqual([]);
  });

  test('tải lại trang ở phòng 2026: về đúng phòng, đúng món đang sáng, Album còn nguyên', async ({ page }) => {
    test.setTimeout(300_000);
    const errors = collectErrors(page);
    await open(page, '&day=d.g06.01&step=q_m1_main_01.s02');
    await finishDay(page);
    await spaceThrough(page, 30_000);
    const before = await state(page);
    expect(before.days['d.g06.01']).toBe('completed');
    expect(['restored', 'enriched', 'complete']).toContain(before.pages['page.d.g06.01']);
    await page.goto('/?play=1');
    await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
    await expect.poll(async () => (await state(page)).mode, { timeout: 60_000 }).toBe('hub');
    const after = await state(page);
    expect(after.pages).toEqual(before.pages);
    expect(after.artifacts).toEqual(before.artifacts);
    expect(item(after.hub!, 'art_m1_02')).toMatchObject({ state: 'glow', clickable: true });
    expect(item(after.hub!, 'art_m1_03')).toMatchObject({ state: 'dim' });
    expect(errors).toEqual([]);
  });

  test('kết demo (K2 + N-08): điện thoại — nhóm chat cũ không có dòng chat, chỉ nhãn "tin cuối…"; tin Rộn ràng hiện tỉ số 3–3', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = collectErrors(page);
    await open(page, '&hub=1&done=4');                                          // đã xong 4 Trang Mốc 1 (công cụ test)
    await expect.poll(async () => (await state(page)).mode, { timeout: 90_000 }).toBe('hub');
    await spaceThrough(page, 30_000);
    await page.evaluate(() => window.__game!.hubClick('itr.hub.phone'));
    await expect(page.locator('[data-testid="panel-phone"]')).toBeVisible();
    await page.locator('[data-act="thread-thread.old_group"]').click();
    await expect(page.locator('[data-testid="thread-status"]')).toHaveText('tin cuối cùng đã từ rất lâu');
    expect(await page.locator('.g-msg').count()).toBe(0);                      // B8: không có dòng chat cũ nào
    await expect(page.locator('[data-act="opener-playful"]')).toContainText('Ván caro hồi lớp 8 vẫn đang 3–3 đó nha. Ai gỡ?', { timeout: 15_000 });
    await expect(page.locator('[data-act="opener-playful"]')).not.toContainText('{quan}');
    expect(errors).toEqual([]);
  });
});
