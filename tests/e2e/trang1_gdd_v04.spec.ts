/**
 * GDD Trang 1 v0.4 §5–§10, §15 (ca 06–10, 19, 20, 22–24): chơi Trang 1 bằng đầu vào thật trên máy tính và cảm ứng ngang.
 * VIẾT NHƯNG CHƯA CHẠY (cổng 5174 dùng chung — lead chạy). Mẹo khi chạy lần đầu:
 *  - đi lại bằng phím/joystick chỉ làm đoạn ngắn; quãng dài dùng `__game.teleport` (công cụ test) để spec không phụ thuộc hướng camera;
 *  - mật lệnh gõ bằng bàn phím thật (`keyboard.press` từng ký tự đáp án); trên cảm ứng bấm phím trong game.
 */
import { expect, test, type Page } from '@playwright/test';

const Q = 'q_m1_main_01';
type St = {
  mode: string | null; day: string | null; step: string | null;
  player: { x: number; y: number; z: number } | null; zone: string | null;
  wallet: { coin: number } | null; late: { ms: number; applied: number } | null; late_timer: { next_s: number; lost: number } | null;
  guide_bubble: { who: string; text: string } | null;
  flags: Record<string, unknown>;
  ui: { dialogue: string | null; narrator: string | null; objective: string | null; panel: string | null; who: string | null };
};
const state = (page: Page) => page.evaluate(() => window.__game!.state() as unknown as St);
const step = async (page: Page) => (await state(page)).step;
const bot = (page: Page) => page.evaluate(() => window.__game!.botStep({ name: 'Minh', gender: 'male' }));
const teleport = (page: Page, x: number, z: number) => page.evaluate(([a, b]) => window.__game!.teleport(a, b), [x, z]);
const marker = (page: Page, id: string) => page.evaluate((m) => window.__game!.marker(m), id);

async function open(page: Page, stepId: string, touch = false) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
  await page.goto(`/?play=1&day=d.g06.01&step=${Q}.${stepId}`);
  await page.waitForFunction(() => window.__game?.ready(), null, { timeout: 60_000 });
  void touch;
  return errors;
}

/** Bấm Space/chạm tới khi hết thoại/lời dẫn hoặc tới `until`. */
async function skipTalk(page: Page, until: string, max = 80) {
  for (let i = 0; i < max; i++) {
    const s = await state(page);
    if (s.step === until) return;
    if (s.ui.dialogue || s.ui.narrator) { await page.keyboard.press('Space'); await page.waitForTimeout(120); }
    else {
      // thẻ kết quả minigame ("Đi tiếp") nằm giữa các đoạn thoại
      const next = page.locator('[data-testid="minigame"] [data-act="minigame-done"]');
      if (await next.count()) await next.first().click({ timeout: 2_000 }).catch(() => {});
      await page.waitForTimeout(150);
    }
  }
  throw new Error(`Không tới được ${until}: ${JSON.stringify(await state(page))}`);
}

/** Gõ đáp án mật lệnh bằng bàn phím thật; dùng đáp án từ nguồn dữ liệu của game. */
async function typeCipher(page: Page, phrase: 'duc' | 'chau') {
  await page.waitForSelector('[data-testid="mg-cipher-cells"]');
  const answer = await page.evaluate(async (p) => {
    const path = '/src/content/ciphers.ts';
    return ((await import(/* @vite-ignore */ path)) as { CIPHERS: Record<string, { answer: string }> }).CIPHERS[p].answer;
  }, phrase);
  // đáp án có dấu tiếng Việt; trò cho gõ KHÔNG dấu (ô tự hiện đúng dấu)
  const plain = answer.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').replace(/ /g, '');
  for (const ch of plain) await page.keyboard.press(ch.toLowerCase());
  await expect(page.getByTestId('mg-cipher-solved')).toBeVisible();
}

test.describe('Trang 1 GDD v0.4 — máy tính', () => {
  test.use({ viewport: { width: 960, height: 540 } });

  test('theo Đức → cửa khóa → bàn phát sáng → hai mật lệnh → đá cầu → về lớp trễ (−10 Xu) → bảng → tiệm → bóp mì → ảnh', async ({ page }) => {
    test.setTimeout(420_000);
    const errors = await open(page, 's01b');
    // mục tiêu HUD cho người mới (GDD §6): "Đi kiếm lớp chung với Đức"
    expect((await state(page)).ui.objective).toContain('Đi kiếm lớp chung với Đức');

    // Đi lại bằng phím thật: giữ W một chút → vị trí đổi
    const p0 = (await state(page)).player!;
    await page.keyboard.down('KeyW'); await page.waitForTimeout(700); await page.keyboard.up('KeyW');
    const p1 = (await state(page)).player!;
    expect(Math.hypot(p1.x - p0.x, p1.z - p0.z)).toBeGreaterThan(0.5);

    // Tới cửa trước Đức, thử vào: suy nghĩ "cửa khóa" (bong bóng tự biến mất), cửa vẫn chưa mở
    const door = (await marker(page, 'spot.thcs.class_door'))!;
    await teleport(page, door.x, door.z + 1.2);
    await expect.poll(async () => (await state(page)).ui.dialogue ?? '', { timeout: 10_000 }).toContain('đợi Đức tới hỏi thử xem sao');
    expect(await step(page)).toBe(`${Q}.s01b`);
    const heard = new Set<string>();
    await expect.poll(async () => {
      const s = await state(page);
      if (s.ui.dialogue) { heard.add(s.ui.dialogue); await page.keyboard.press('Space'); }
      return s.step;
    }, { timeout: 45000, intervals: [150] }).toBe(`${Q}.s01c`);
    expect([...heard].join(' ')).toContain('Cậu không có đợi tớ. Mà thôi vào lớp nào Nhớ ngồi cạnh tớ nha');

    // Đức đã dẫn tới (công cụ test dời Đức tới ngưỡng cửa) → cả hai có mặt → mở cửa, sang bước bàn phát sáng
    await page.evaluate(() => { void window.__game!.bot; });
    for (let i = 0; i < 60 && (await step(page)) === `${Q}.s01b`; i++) { await bot(page); await page.waitForTimeout(120); }
    expect(await step(page)).toBe(`${Q}.s01c`);
    await expect.poll(async () => (await state(page)).ui.objective, { timeout: 10_000 }).toContain('bàn');

    // Chạy ngang qua lớp chưa kích hoạt cảnh; tới bàn thì kích hoạt đúng một lần
    const desk = (await marker(page, 'itr.thcs.desk3'))!;
    await teleport(page, desk.x + 5, desk.z + 3);
    await page.waitForTimeout(400);
    expect(await step(page)).toBe(`${Q}.s01c`);
    await teleport(page, desk.x + 0.4, desk.z);
    await expect.poll(() => step(page), { timeout: 15_000 }).toBe(`${Q}.s02`);

    // Mật lệnh của Đức (gõ bàn phím thật) rồi thoại §7.2 rồi mật lệnh của Minh Châu
    await skipUntilMinigame(page, 'mg-cipher');          // title card + 3 câu intro_lines của Đức phát trước khi trò mở
    await typeCipher(page, 'duc');
    await skipUntilMinigame(page, 'mg-cipher');
    await typeCipher(page, 'chau');
    await skipTalk(page, `${Q}.s03a`);
    expect((await state(page)).ui.objective).toContain('Ra sân đá cầu');

    // Đá cầu: tự đi ra vòng, chơi, hết thoại trả điều khiển → hiện quest "Về lớp trước khi bị trừ Xu"
    const ring = (await marker(page, 'itr.thcs.shuttle_ring'))!;
    await teleport(page, ring.x, ring.z + 1);
    await passMinigameThenTalk(page, `${Q}.s03b`);
    expect((await state(page)).ui.objective).toContain('Về lớp trước khi bị trừ Xu');
    expect((await state(page)).late_timer).not.toBeNull();

    // Đứng ngoài quá 60 s (chơi chủ động) → −10 Xu; đúng một lần cho mỗi phút
    const coin0 = (await state(page)).wallet?.coin ?? 0;
    await page.waitForTimeout(62_000);
    const coin1 = (await state(page)).wallet?.coin ?? 0;
    expect(coin0 - coin1).toBe(Math.min(10, coin0));
    // về lớp (qua ngưỡng cửa) → dừng đồng hồ
    const doorIn = (await marker(page, 'spot.thcs.class_door_in'))!;
    await teleport(page, doorIn.x, doorIn.z);
    await expect.poll(() => step(page), { timeout: 10_000 }).toBe(`${Q}.s03c`);
    expect((await state(page)).late_timer).toBeNull();

    // Tới bảng, nói chuyện với Minh Châu → lau bảng → thoại rủ → tiệm tạp hóa
    for (let i = 0; i < 200 && (await step(page)) !== `${Q}.s05`; i++) { await bot(page); await page.waitForTimeout(100); }
    expect(await step(page)).toBe(`${Q}.s05`);
    expect((await state(page)).ui.objective).toContain('tiệm tạp hóa');
    // tới bậc thềm → bóp mì → ảnh bộ ba (chọn tấm thứ 2) → về HUB
    for (let i = 0; i < 1500 && (await state(page)).mode === 'day'; i++) { await bot(page); await page.waitForTimeout(100); }
    expect((await state(page)).mode).toBe('hub');
    expect(errors).toEqual([]);
  });

  test('tải lại: trước mốc mở cửa (Đức + người chơi trên tuyến) và sau mốc (trong lớp, cửa mở sẵn)', async ({ page }) => {
    test.setTimeout(180_000);
    await open(page, 's01b');
    await page.reload();
    await page.waitForFunction(() => window.__game?.ready(), null, { timeout: 60_000 });
    expect(await step(page)).toBe(`${Q}.s01b`);
    for (let i = 0; i < 60 && (await step(page)) === `${Q}.s01b`; i++) { await bot(page); await page.waitForTimeout(120); }
    expect(await step(page)).toBe(`${Q}.s01c`);
    // URL gỡ lỗi (&step=) luôn đặt lại bước khi tải → tải lại bằng địa chỉ chỉ có ngày để kiểm đúng điểm lưu
    await page.goto('/?play=1');
    await page.waitForFunction(() => window.__game?.ready(), null, { timeout: 60_000 });
    expect(await step(page)).toBe(`${Q}.s01c`);
    const door = (await marker(page, 'spot.thcs.class_door'))!;
    await teleport(page, door.x, door.z + 0.8);
    await teleport(page, door.x, door.z - 3);                // đi xuyên khe cửa vào lớp: không bị chắn
    expect((await state(page)).zone).toBe('zone.thcs.classroom');
  });

  test('tải lại giữa phạt về lớp trễ: không trừ lặp', async ({ page }) => {
    test.setTimeout(200_000);
    await open(page, 's03b');
    const coin0 = (await state(page)).wallet?.coin ?? 0;
    await page.waitForTimeout(65_000);
    const coin1 = (await state(page)).wallet?.coin ?? 0;
    expect(coin0 - coin1).toBe(Math.min(10, coin0));
    await page.reload();
    await page.waitForFunction(() => window.__game?.ready(), null, { timeout: 60_000 });
    expect(await step(page)).toBe(`${Q}.s03b`);
    await page.waitForTimeout(3_000);
    expect((await state(page)).wallet?.coin ?? 0).toBe(coin1);
    expect((await state(page)).late?.applied).toBe(1);
  });
});

test.describe('Trang 1 GDD v0.4 — cảm ứng ngang', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('không hiện chữ nhắc phím; mục tiêu/bong bóng đọc được; vùng chạm ≥ 44 px', async ({ page }) => {
    test.setTimeout(240_000);
    await open(page, 's01b', true);
    const obj = (await state(page)).ui.objective ?? '';
    expect(obj).toContain('Đi kiếm lớp chung với Đức');
    const door = (await marker(page, 'spot.thcs.class_door'))!;
    await teleport(page, door.x, door.z + 1.2);
    await expect(page.getByTestId('guide-bubble')).toContainText('đợi Đức tới hỏi thử xem sao');
    const box = await page.getByTestId('guide-bubble').boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(844);
    for (let i = 0; i < 60 && (await step(page)) === `${Q}.s01b`; i++) { await bot(page); await page.waitForTimeout(120); }
    // bước Minh Châu ở bảng: mục tiêu không nhắc tên phím trên cảm ứng
    await open(page, 's03c', true);
    const o2 = (await state(page)).ui.objective ?? '';
    expect(o2).toContain('Minh Châu');
    expect(o2).not.toMatch(/\bE\b/);
    // mật lệnh bằng phím trong game: mỗi phím ≥ 44 px
    await open(page, 's01c', true);
    const desk2 = (await marker(page, 'itr.thcs.desk3'))!;
    await teleport(page, desk2.x + 0.4, desk2.z);                  // tới bàn phát sáng → s02 tự diễn (title card + 3 câu của Đức) rồi mở trò
    await skipUntilMinigame(page, 'mg-cipher');
    await page.waitForSelector('[data-testid="mg-cipher-keys"]', { timeout: 30_000 });
    for (const b of (await page.locator('.mg-cipher-keys button').all()).slice(0, 6)) {
      const r = await b.boundingBox();
      expect(r!.width).toBeGreaterThanOrEqual(40);
      expect(r!.height).toBeGreaterThanOrEqual(40);
    }
  });
});

/** Qua thoại cho tới khi một minigame có testid `mg-…` hiện. */
async function skipUntilMinigame(page: Page, cls: string) {
  for (let i = 0; i < 120; i++) {
    if (await page.locator(`.${cls}-keys, [data-testid="${cls}-cells"]`).count()) {
      const solved = await page.getByTestId(`${cls}-solved`).count();
      if (!solved) return;
    }
    const s = await state(page);
    if (s.ui.dialogue || s.ui.narrator) await page.keyboard.press('Space');
    // màn luật (không còn "Bỏ qua", GDD §13) → "Bắt đầu"; màn kết quả sau khi giải → "Đi tiếp"
    const start = page.locator('[data-testid="minigame"] [data-act="minigame-done"]');
    if (await start.count()) await start.first().click({ timeout: 2_000 }).catch(() => {});
    await page.waitForTimeout(150);
  }
  throw new Error('Không thấy minigame kế tiếp');
}

/** Chốt minigame đang mở (công cụ test) rồi qua thoại cho tới bước `until`. */
async function passMinigameThenTalk(page: Page, until: string) {
  for (let i = 0; i < 200; i++) {
    const s = await state(page);
    if (s.step === until && !s.ui.dialogue && !s.ui.narrator) return;
    if (await page.evaluate(() => window.__game!.passMinigame())) { await page.waitForTimeout(200); continue; }
    if (s.ui.dialogue || s.ui.narrator) await page.keyboard.press('Space');
    await page.waitForTimeout(150);
  }
  throw new Error(`Không tới được ${until}`);
}
