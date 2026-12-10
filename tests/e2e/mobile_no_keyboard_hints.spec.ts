/**
 * Phase 4 (P0): trên cảm ứng KHÔNG còn gợi ý phím ở bất kỳ chỗ nào đang HIỆN (844×390).
 * Mỗi tình huống: 0 phần tử <kbd> đang hiện; innerText của trang (chỉ phần đang hiện) cùng aria-label/title của phần tử đang hiện
 * không khớp /\b(WASD|Shift|Space|Esc|Enter)\b|phím|nhấn E|\[E\]/i; không còn sót "{act:"; nút ✋ không chứa chữ "E" đứng riêng.
 * Không lọc bớt vùng nào: quét cả `document.body`. Có ca đối chứng laptop 1366×768 (vẫn thấy kbd E/WASD, chữ nhắc phím y như cũ).
 * `window.__game` chỉ để đặt tình huống và đọc trạng thái.
 */
import { expect, test, type Page } from '@playwright/test';
import { firstTouch, gameBooted } from './helpers/boot';
import { PHOTO_MODE_CONFIG } from '../../src/config/photoMode';

const KEY_HINT = /\b(WASD|Shift|Space|Esc|Enter)\b|phím|nhấn E|\[E\]/i;

type St = { mode: string | null; device: string; opening: string; camera: { locked: boolean } | null; ui: { panel: string | null; dialogue: string | null } };
const state = (page: Page) => page.evaluate(() => window.__game!.state() as unknown as St);

const collectErrors = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
};

async function open(page: Page, query: string, tap = true) {
  await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
  await page.goto(`/?play=1&fullscreen=1${query}`);
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  if (tap) await firstTouch(page); else await gameBooted(page);
}

async function backToTouch(page: Page) {
  if ((await state(page)).device === 'touch') return;
  const vp = page.viewportSize()!;
  await page.touchscreen.tap(vp.width * 0.55, vp.height * 0.55);
  await expect.poll(async () => (await state(page)).device).toBe('touch');
}

/** Tới khi đứng tự do (không thoại, không bảng, hết hướng dẫn đầu cảnh). */
async function untilFree(page: Page, mode: 'day' | 'hub', touch = true) {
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
  if (touch) await backToTouch(page);
}

/** Đo chữ ĐANG HIỆN: kbd hiện, innerText toàn trang, aria-label/title của phần tử hiện, `{act:` còn sót. */
async function scan(page: Page, where: string) {
  const r = await page.evaluate(() => {
    const visible = (el: Element) => {
      const cs = getComputedStyle(el); const b = el.getBoundingClientRect();
      return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) !== 0 && b.width > 0 && b.height > 0;
    };
    const kbd = Array.from(document.querySelectorAll('kbd')).filter(visible).map((e) => e.textContent ?? '');
    const attrs = Array.from(document.querySelectorAll('[aria-label], [title], [placeholder], img[alt]')).filter(visible)
      .flatMap((e) => ['aria-label', 'title', 'placeholder', 'alt'].map((a) => e.getAttribute(a)).filter((v): v is string => !!v));
    const text = document.body.innerText;
    return { kbd, attrs, text };
  });
  expect.soft(r.kbd, `${where}: <kbd> đang hiện`).toEqual([]);
  expect.soft(r.text, `${where}: chữ trên màn`).not.toMatch(KEY_HINT);
  expect.soft(r.text, `${where}: còn sót token`).not.toContain('{act:');
  for (const a of r.attrs) {
    expect.soft(a, `${where}: aria-label/title "${a}"`).not.toMatch(KEY_HINT);
    expect.soft(a, `${where}: token trong thuộc tính "${a}"`).not.toContain('{act:');
  }
  return r;
}

async function expectHandButton(page: Page, where: string) {
  const btn = page.locator('[data-act="interact"]');
  await expect(btn, `${where}: nút ✋`).toBeVisible({ timeout: 20_000 });
  const info = await btn.evaluate((e) => ({ text: (e as HTMLElement).innerText, label: e.getAttribute('aria-label') ?? '', hand: !!e.querySelector('[data-testid="hand-icon"]'), w: e.querySelector('b')!.getBoundingClientRect().width }));
  expect(info.hand, `${where}: có icon bàn tay`).toBe(true);
  expect(info.text, `${where}: nút ✋ không chứa chữ E đứng riêng`).not.toMatch(/(^|\s)E(\s|$)/);
  expect(info.label.trim().length, `${where}: aria-label = nhãn hành động`).toBeGreaterThan(0);
  expect(info.w, `${where}: ô vàng 52 px`).toBeGreaterThanOrEqual(51.5);
}

/** Chơi từ đầu (bot) tới bước "mở Hộp Kỷ Vật": phòng 2026 có mục tiêu "{act:interact} để mở Hộp Kỷ Vật". */
async function toBoxObjective(page: Page, touch = true) {
  await expect.poll(async () => {
    const s = (await page.evaluate(() => window.__game!.state())) as unknown as { mode: string | null; active: string[]; name_length: number; ui: { dialogue: string | null } };
    if (s.mode === 'hub' && s.active.includes('q_hub_pd_01.s02') && !s.ui.dialogue && s.name_length > 0) return true;
    await page.evaluate(() => window.__game!.botStep({ name: 'Tí', optional: false }));
    return false;
  }, { timeout: 180_000, intervals: [200] }).toBe(true);
  await page.waitForTimeout(1500);
  if (touch) await backToTouch(page);
  // GDD Trang 1 v0.4 §3: mục tiêu đầu tiên là sổ đỏ (không còn là thùng) → kiểm chữ gợi ý, rồi đọc sổ để mục tiêu chuyển sang thùng.
  const ob = await page.locator('[data-testid="objective"]').innerText();
  expect(ob).toContain(touch ? 'chạm nút ✋ khi tới gần sổ đỏ' : 'nhấn E khi tới gần sổ đỏ');
  await page.evaluate(() => window.__game!.hubClick('itr.hub.notebook'));
  await expect.poll(async () => {
    const s = (await page.evaluate(() => window.__game!.state())) as unknown as { active: string[]; ui: { dialogue: string | null; narrator: string | null; panel: string | null } };
    if (s.active.includes('q_hub_pd_04.s01') && !s.ui.panel && !s.ui.dialogue && !s.ui.narrator) return true;
    await page.evaluate(() => window.__game!.botStep({ name: 'Tí', optional: false }));
    return false;
  }, { timeout: 60_000, intervals: [200] }).toBe(true);
  await page.waitForTimeout(800);
  if (touch) await backToTouch(page);
}

/** Đóng thoại hộp/sách (bot bấm tiếp) cho tới khi điều kiện đúng. */
async function advanceUntil(page: Page, cond: () => Promise<boolean>) {
  await expect.poll(async () => {
    if (await cond()) return true;
    await page.evaluate(() => {
      const b = document.querySelector<HTMLElement>('[data-act="next"]');
      if (b) b.click(); else if ((window.__game!.state() as unknown as { ui: { dialogue: string | null } }).ui.dialogue) window.__game!.botStep({ name: 'Tí', optional: false });
    });
    return false;
  }, { timeout: 60_000, intervals: [300] }).toBe(true);
}

async function untilChoice(page: Page) {
  await expect.poll(async () => {
    if (await page.locator('[data-act^="choice-"]').count()) return true;
    await page.evaluate(() => { window.__game!.botStep({ name: 'Bot', optional: false }); });   // không còn thanh "Đi tiếp" (GDD §12)
    return false;
  }, { timeout: 90_000, intervals: [300] }).toBe(true);
}

test.describe('cảm ứng 844×390', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('Phòng 2026 có mục tiêu · Hộp Kỷ Vật · Menu · máy ảnh', async ({ page }) => {
    test.setTimeout(360_000);
    const errors = collectErrors(page);
    await open(page, '');
    await toBoxObjective(page);
    await expect(page.locator('[data-testid="objective"]')).toBeVisible();
    expect(await page.locator('[data-testid="objective"]').innerText()).toContain('Tìm kỷ vật của nhóm trong thùng carton cũ · chạm nút ✋ để mở thùng');
    await scan(page, 'Phòng 2026');

    // Hộp Kỷ Vật
    await page.evaluate(() => window.__game!.hubClick('itr.hub.memory_box'));
    await page.waitForTimeout(800);
    await scan(page, 'Hộp Kỷ Vật (lúc đầu / thoại lục đồ)');
    await advanceUntil(page, async () => (await page.locator('[data-testid="box-hint"]').count()) > 0 && !(await state(page)).ui.dialogue);
    await backToTouch(page);
    await expect(page.locator('[data-testid="box-hint"]')).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(1200);
    await scan(page, 'Hộp Kỷ Vật');
    await page.locator('[data-testid="panel-box3d"] [data-act="close"]').tap();
    await expect(page.locator('[data-testid="panel-box3d"]')).toHaveCount(0);
    await advanceUntil(page, async () => (await page.locator('[data-act="next"]').count()) === 0 && !(await state(page)).ui.dialogue);

    // Menu
    await page.locator('[data-act="menu"]').tap();
    await expect(page.locator('[data-testid="panel-menu"]')).toBeVisible();
    await page.waitForTimeout(600);
    await scan(page, 'Menu (Phòng 2026)');
    await page.locator('[data-act="resume"]').tap();
    await expect(page.locator('[data-testid="panel-menu"]')).toHaveCount(0);

    // Máy ảnh
    await page.locator('[data-testid="touch-camera"]').tap();
    await expect(page.locator('[data-testid="cam-frame"]')).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(800);
    await scan(page, 'Máy ảnh mở');
    expect(errors).toEqual([]);
  });

  test('sách hồ sơ (Phòng 2026)', async ({ page }) => {
    test.setTimeout(300_000);
    const errors = collectErrors(page);
    await open(page, '&hub=1');
    await untilFree(page, 'hub');
    // đặt tình huống: mở thẳng bảng sách (bấm sách ngoài đời phát thoại trước — chốt chặn của openPanel khi đang thoại)
    await page.evaluate(() => window.__game!.openPanel('book'));
    await expect(page.locator('[data-act="next-page"]')).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(1200);
    await backToTouch(page);
    await scan(page, 'Sách hồ sơ');
    expect(await page.locator('.g-corp-footer-hint').innerText()).toBe('Chạm mũi tên hoặc vuốt để lật trang');
    // 844×390: tờ memo của trang 1 đè lên nút "Lật trang sau" (lỗi bố cục có sẵn, ngoài phạm vi chữ) → bấm bằng click() để sang trang kế
    await page.locator('[data-act="next-page"]').evaluate((e) => (e as HTMLElement).click());
    await page.waitForTimeout(500);
    await scan(page, 'Sách hồ sơ, trang kế');
    expect(errors).toEqual([]);
  });

  test('Album sau Trang 1: hồi tưởng + hướng dẫn hai tab · mẩu giấy mật lệnh (GDD §11)', async ({ page }) => {
    test.setTimeout(300_000);
    const errors = collectErrors(page);
    await open(page, '&hub=1&done=1');
    await untilFree(page, 'hub');
    await page.locator('[data-act="album-open"]').tap();
    await expect(page.locator('[data-testid="album-tour"]')).toHaveAttribute('data-beat', 'recall');
    await page.waitForTimeout(600);
    await scan(page, 'Album · hồi tưởng');
    await page.locator('[data-act="album-tour-next"]').tap();
    await scan(page, 'Album · hướng dẫn nhịp 1');
    await page.locator('[data-act="album-tab-free"]').tap();
    await expect(page.locator('[data-testid="album-tour"]')).toHaveAttribute('data-beat', '2');
    await page.waitForTimeout(400);
    await scan(page, 'Album · hướng dẫn nhịp 2');
    await page.locator('[data-act="album-tab-story"]').tap();
    await expect(page.locator('[data-testid="album-tour"]')).toHaveCount(0);
    await page.locator('[data-act="note-open-art_m1_01"]').tap();
    await expect(page.locator('[data-testid="note-viewer"]')).toBeVisible();
    await scan(page, 'Mẩu giấy mật lệnh');
    expect(errors).toEqual([]);
  });

  test('trong Ngày: đứng gần vật (nút ✋) · Sổ tay · Menu', async ({ page }) => {
    test.setTimeout(360_000);
    const errors = collectErrors(page);
    await open(page, '&day=d.g07.03&step=q_m1_main_05.s01');
    await untilFree(page, 'day');
    await page.evaluate(() => window.__game!.teleportTo('NPC_A'));
    await expectHandButton(page, 'gần vật');
    await scan(page, 'Ngày, đứng gần vật');
    await page.locator('[data-act="journal"]').tap();
    await expect.poll(async () => (await state(page)).ui.panel).toBe('journal');
    await page.waitForTimeout(600);
    await scan(page, 'Sổ tay');
    await page.locator('[data-act="close"]').first().tap();
    await expect.poll(async () => (await state(page)).ui.panel).toBe(null);
    await page.locator('[data-act="menu"]').tap();
    await expect(page.locator('[data-testid="panel-menu"]')).toBeVisible();
    await page.waitForTimeout(600);
    await scan(page, 'Menu (Ngày)');
    await page.locator('[data-act="resume"]').tap();
    // máy ảnh trong Ngày (phòng 2026 không có chân máy): bảng Hướng dẫn cả hai tab, rồi trạng thái đã đặt máy (nút "Vào thế" không kèm tên phím)
    await page.locator('[data-testid="touch-camera"]').tap();
    await page.locator('[data-act="cam-mode-tripod"]').tap();
    await expect(page.getByTestId('cam-steps')).toBeVisible();
    await scan(page, 'Máy ảnh: bước 1 canh góc (dải bước + lời nhắc)');
    if (PHOTO_MODE_CONFIG.help_enabled) {
      await page.locator('[data-act="cam-help"]').tap();
      await scan(page, 'Hướng dẫn máy ảnh: chân máy');
      await page.locator('[data-act="cam-help-pov"]').tap();
      await scan(page, 'Hướng dẫn máy ảnh: cầm tay');
      await page.locator('[data-act="cam-help-ok"]').tap();
    }
    await page.locator('[data-act="cam-shutter"]').tap();                                  // Đặt máy
    await expect(page.locator('[data-act="cam-mode-tripod"]')).toHaveAttribute('data-state', 'placed');
    await scan(page, 'Máy ảnh: bước 2 canh mình');
    await page.locator('[data-act="cam-shutter"]').tap();                                  // Chụp: chạy về
    await expect(page.locator('[data-act="cam-strike"]')).toBeVisible();
    await scan(page, 'Máy ảnh: bước 3 chạy về (nút Vào thế không kèm tên phím)');
    expect(errors).toEqual([]);
  });

  test('thoại có lựa chọn (ChoiceBox)', async ({ page }) => {
    test.setTimeout(300_000);
    const errors = collectErrors(page);
    await open(page, '&day=d.g07.03&step=q_m1_main_05.s02');
    await untilChoice(page);
    await backToTouch(page);
    await page.waitForTimeout(600);
    await scan(page, 'ChoiceBox');
    expect(errors).toEqual([]);
  });

  test('minigame (Đá cầu): màn luật, lúc chơi, mở lại luật', async ({ page }) => {
    test.setTimeout(300_000);
    const errors = collectErrors(page);
    await open(page, '&day=d.g06.01&step=q_m1_main_01.s03');
    await expect.poll(async () => {
      if (await page.locator('[data-testid="minigame"]').count()) return true;
      await page.evaluate(() => { window.__game!.botStep({ name: 'Bot', optional: false }); });   // không còn thanh "Đi tiếp" (GDD §12)
      return false;
    }, { timeout: 120_000, intervals: [300] }).toBe(true);
    await backToTouch(page);
    await page.waitForTimeout(600);
    await expect(page.locator('.g-mg-rules')).toBeVisible();
    expect(await page.locator('.g-mg-rules').innerText()).toContain('Chạm vào màn hình khi vòng trùng vòng đích.');
    await scan(page, 'Minigame, màn luật');
    await page.locator('[data-act="minigame-done"]').tap();
    await page.waitForTimeout(800);
    await scan(page, 'Minigame, đang chơi');
    await page.locator('[aria-label="Luật chơi"]').tap();
    await page.waitForTimeout(400);
    await scan(page, 'Minigame, mở lại luật');
    expect(errors).toEqual([]);
  });

  test('ảnh bộ ba (thử thách hẹn giờ GDD Trang 1 §10.2): khung ngắm, lúc đếm, màn xem lại', async ({ page }) => {
    test.setTimeout(300_000);
    const errors = collectErrors(page);
    await open(page, '&day=d.g06.01&step=q_m1_main_01.s07');
    const start = page.locator('[data-act="photo-start"]');
    await expect.poll(async () => {
      if (await start.count()) return true;
      await page.evaluate(() => { const b = document.querySelector<HTMLButtonElement>('[data-act="free-continue"]'); if (b) b.click(); else window.__game!.botStep({ name: 'Bot', optional: false }); });
      return false;
    }, { timeout: 120_000, intervals: [300] }).toBe(true);
    await backToTouch(page);
    await page.waitForTimeout(600);
    await scan(page, 'Ảnh bộ ba, khung ngắm');
    await start.tap();
    await expect(page.locator('[data-testid="photo-asks"]')).toBeVisible({ timeout: 20_000 });
    await scan(page, 'Ảnh bộ ba, lúc đếm');
    for (const b of await page.locator('[data-testid="photo-asks"] button').all()) {
      const bb = (await b.boundingBox())!;
      expect.soft(Math.min(bb.width, bb.height), 'nút dáng/biểu cảm ≥ 44 px').toBeGreaterThanOrEqual(43.5);
      expect.soft(bb.x + bb.width, 'nút dáng/biểu cảm nằm trong màn').toBeLessThanOrEqual(844.5);
    }
    await page.locator('[data-act="photo-ask-pose-peace"]').tap();
    await expect(page.locator('[data-act="photo-ask-pose-peace"]')).toHaveAttribute('aria-pressed', 'true');
    // lời mở đầu của cảnh ảnh (first_line) chặn đồng hồ tới khi chạm qua; chạm vùng cảnh = qua một lượt (GDD §12)
    await expect.poll(async () => {
      if (await page.locator('[data-testid="dialogue"]').count()) await page.touchscreen.tap(422, 120);
      return page.locator('[data-testid="photo-pick"]').count();
    }, { timeout: 60_000, intervals: [400] }).toBeGreaterThan(0);
    await expect(page.locator('[data-testid="photo-pick"]')).toBeVisible({ timeout: 60_000 });
    await scan(page, 'Ảnh bộ ba, xem lại');
    expect(errors).toEqual([]);
  });
});

test.describe('đối chứng laptop 1366×768', () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test('Phòng 2026: vẫn thấy kbd E/WASD và chữ nhắc phím y như cũ', async ({ page }) => {
    test.setTimeout(360_000);
    const errors = collectErrors(page);
    await open(page, '', false);
    await toBoxObjective(page, false);
    const keys = page.locator('[data-testid="keys"]');
    await expect(keys).toBeVisible();
    expect(await keys.locator('kbd').allInnerTexts()).toEqual(['WASD', 'Shift', '←', '→', 'E']);
    expect(await keys.innerText()).toBe('WASD đi · Shift chạy · kéo chuột hoặc ← → xoay 360° · E hoặc bấm chuột để tương tác');
    expect(await page.locator('[data-testid="objective"]').innerText()).toContain('Tìm kỷ vật của nhóm trong thùng carton cũ · nhấn E để mở thùng');
    expect(await page.locator('.g-buttons kbd').allInnerTexts()).toContain('Esc');
    await page.evaluate(() => window.__game!.hubClick('itr.hub.memory_box'));
    await advanceUntil(page, async () => (await page.locator('[data-testid="box-hint"]').count()) > 0 && !(await state(page)).ui.dialogue);
    expect(await page.locator('[data-testid="box-hint"]').innerText()).toBe('Bấm vào mẩu giấy gấp tư đang sáng · hoặc rê chuột khám phá các đồ vật trong thùng');
    expect(await page.locator('[data-testid="panel-box3d"] [data-act="close"] kbd').innerText()).toBe('Esc');
    expect(errors).toEqual([]);
  });

  test('thoại có lựa chọn: kbd số như cũ', async ({ page }) => {
    test.setTimeout(300_000);
    const errors = collectErrors(page);
    await open(page, '&day=d.g07.03&step=q_m1_main_05.s02', false);
    await untilChoice(page);
    expect(await page.locator('[data-act^="choice-"] kbd').first().innerText()).toBe('1');
    expect(errors).toEqual([]);
  });
});
