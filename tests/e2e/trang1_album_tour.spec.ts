/**
 * GDD Trang 1 v0.4 §11 / §11.1 — mở Album lần đầu sau Trang 1: lời hồi tưởng một lần, hướng dẫn hai tab (3 nhịp),
 * bỏ qua, đóng giữa chừng giữ nhịp, tải lại không lặp; mẩu giấy mật lệnh đọc/đóng/mở lại từ Album và từ Kệ.
 * Ca §15: 26 (phần Album), 28, 29. Desktop (chuột + bàn phím) và điện thoại ngang cảm ứng (mô phỏng, không phải máy thật).
 *
 * Save dựng bằng công cụ test: `?hub=1&done=1` = đã qua phần mở đầu + chơi xong Trang 1 và chạy phục hồi trang (pde_01).
 * Tải lại = `/?play=1` (đọc lại bản lưu đã ghi, không dựng lại).
 */
import { expect, test, type Page } from '@playwright/test';
import { expectCleanLayout, openGame, overlaps, untilFree } from './helpers/mobile';

const T1 = 'page.d.g06.01';
const RECALL = 'À nhớ rồi, do thằng Tí Nổ nó lanh chanh nên mình mới quen được Châu, cũng nhờ nó mà mình kết bạn được với Hạ và Quân.';
const CODE_DUC = "xj'u r4 ch0j +)4' c4`u gju4 s@^n tru0`ng nh4";
const CODE_CHAU = '(h0 t0\' (h0j (hun9 v0\'j +)u0c kh0n9?';

type St = { mode: string | null; flags: Record<string, unknown>; pde_done: string[]; day: string | null; ui: { panel: string | null; dialogue: string | null } };
const state = (page: Page) => page.evaluate(() => window.__game!.state() as unknown as St);
const flags = async (page: Page) => { const f = (await state(page)).flags; return { recall: f['album.t1_recall'] ?? null, tour: f['album.tour'] ?? null }; };

const tour = (page: Page) => page.locator('[data-testid="album-tour"]');
const tabStory = (page: Page) => page.locator('[data-act="album-tab-story"]');
const tabFree = (page: Page) => page.locator('[data-act="album-tab-free"]');
const album = (page: Page) => page.locator('[data-testid="panel-album"]');

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/AudioContext/.test(m.text())) errors.push(m.text()); });
  return errors;
}

async function toHubAfterT1(page: Page, touch = false) {
  await openGame(page, '&hub=1&done=1', touch);
  await expect.poll(async () => (await state(page)).mode, { timeout: 60_000 }).toBe('hub');
  await untilFree(page, 'hub', touch);
  const s = await state(page);
  expect(s.pde_done).toContain('pde_01');
  expect(await flags(page)).toEqual({ recall: null, tour: null });
}

async function reloadSave(page: Page) {
  await page.goto('/?play=1');
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  await expect.poll(async () => (await state(page)).mode, { timeout: 60_000 }).toBe('hub');
  await untilFree(page, 'hub', false);
}

/** Album ở bàn (đường chơi thật: tương tác vật trên bàn). */
const openDeskAlbum = async (page: Page) => {
  await page.evaluate(() => window.__game!.hubClick('itr.hub.notebook'));
  await expect(album(page)).toBeVisible();
};
const closeAlbum = async (page: Page) => {
  await album(page).locator('[data-act="close"]').first().click();
  await expect(album(page)).toHaveCount(0);
};

/** Trang 1 đang hiện và ô ảnh chính chỉ có một ảnh, không có tab Ảnh 1/2/3. */
async function expectT1OnePhoto(page: Page) {
  const p1 = page.locator(`[data-page="${T1}"]`);
  await expect(p1).toBeVisible();
  expect(await p1.locator('[data-testid="album-photo"]').count()).toBeLessThanOrEqual(1);
  await expect(page.locator('[data-act^="variant-alb.d.g06.01.01-"]')).toHaveCount(0);
}

test.describe('máy tính', () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test('ca 28: lần đầu mở Album → hồi tưởng → nhịp 1 → Khoảnh khắc tự do → Kỷ niệm về Trang 1; tải lại không lặp (ca 26)', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = collectErrors(page);
    await toHubAfterT1(page);
    await openDeskAlbum(page);

    // Mở ở tab Kỷ niệm, Trang 1, kèm lời hồi tưởng (một lần)
    await expect(tour(page)).toHaveAttribute('data-beat', 'recall');
    await expect(page.locator('[data-testid="album-recall"]')).toContainText(RECALL);
    await expect(tabStory(page)).toHaveAttribute('aria-selected', 'true');
    await expectT1OnePhoto(page);
    expect(await flags(page)).toEqual({ recall: true, tour: '1' });

    await page.locator('[data-act="album-tour-next"]').click();
    await expect(tour(page)).toHaveAttribute('data-beat', '1');
    await expect(tour(page)).toContainText('Đây là Kỷ niệm, album chính lưu ảnh và kỷ vật theo từng Trang.');
    await expect(page.locator('[data-testid="album-tour-hint"]')).toHaveText('Bấm Khoảnh khắc tự do để xem album phụ.');
    await expect(tabStory(page)).toHaveClass(/is-tour-target/);
    await expect(tabFree(page)).toHaveClass(/is-tour-next/);

    // Chạm nền / lật trang giữ ngữ cảnh (không chuyển nhịp)
    await page.locator('.g-album-leaf.right').click({ position: { x: 20, y: 20 } });
    await page.waitForTimeout(600);
    await expect(tour(page)).toHaveAttribute('data-beat', '1');

    // Tab thật → nhịp 2 (album phụ trống vẫn qua được, không cần chụp)
    await tabFree(page).click();
    await expect(tour(page)).toHaveAttribute('data-beat', '2');
    await expect(tabFree(page)).toHaveAttribute('aria-selected', 'true');
    await expect(tour(page)).toContainText('Đây là Khoảnh khắc tự do, album phụ dành cho những tấm ảnh bạn tự chụp bằng nút Máy ảnh.');
    await expect(page.locator('[data-testid="album-tour-hint"]')).toHaveText('Bấm Kỷ niệm để về lại Trang 1.');
    expect((await flags(page)).tour).toBe('2');

    // Kỷ niệm → nhịp 3: về đúng Trang 1, bỏ làm nổi, lưu done
    await tabStory(page).click();
    await expect(tour(page)).toHaveCount(0);
    await expect(page.locator('.is-tour-target, .is-tour-next')).toHaveCount(0);
    await expectT1OnePhoto(page);
    expect(await flags(page)).toEqual({ recall: true, tour: 'done' });

    // Đóng, mở lại, tải lại: không hồi tưởng, không hướng dẫn
    await closeAlbum(page);
    await openDeskAlbum(page);
    await expect(tour(page)).toHaveCount(0);
    await closeAlbum(page);
    await reloadSave(page);
    expect(await flags(page)).toEqual({ recall: true, tour: 'done' });
    await page.locator('[data-act="album-open"]').click();
    await expect(album(page)).toBeVisible();
    await expect(tour(page)).toHaveCount(0);
    await expect(page.locator('[data-testid="album-recall"]')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('bàn phím: ←/→ trong hàng tab đổi tab (không lật trang), Space/Enter chọn tab, Tab đi tiếp; aria/tabindex chuẩn', async ({ page }) => {
    test.setTimeout(180_000);
    await toHubAfterT1(page);
    await openDeskAlbum(page);
    await page.locator('[data-act="album-tour-next"]').press('Enter');          // Enter trên nút "Tiếp"
    await expect(tour(page)).toHaveAttribute('data-beat', '1');
    const folio = page.locator('[data-testid="album-folio"]').first();
    const before = await folio.textContent();

    await expect(tabStory(page)).toHaveAttribute('tabindex', '0');
    await expect(tabFree(page)).toHaveAttribute('tabindex', '-1');
    await tabStory(page).focus();
    await page.keyboard.press('ArrowRight');
    await expect(tabFree(page)).toHaveAttribute('aria-selected', 'true');
    await expect(tabFree(page)).toBeFocused();
    await expect(tabFree(page)).toHaveAttribute('tabindex', '0');
    await expect(tour(page)).toHaveAttribute('data-beat', '2');

    await tabStory(page).focus();
    await page.keyboard.press('Space');
    await expect(tabStory(page)).toHaveAttribute('aria-selected', 'true');
    await expect(tour(page)).toHaveCount(0);
    await expect(folio).toHaveText(before ?? '');                              // ←/→ / Space trong hàng tab không lật trang
    await expect(page.locator(`[data-page="${T1}"]`)).toBeVisible();

    // ←/→ ngoài hàng tab vẫn lật trang như cũ
    await page.locator('body').focus();
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press('ArrowRight');
    await expect(folio).not.toHaveText(before ?? '');

    // Tab rời khỏi hàng tab (không bị game chặn)
    await tabStory(page).focus();
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.getAttribute('data-act'))).not.toBe('album-tab-story');
  });

  test('ca 29 (máy tính): đóng ở nhịp 2 → mở lại tiếp nhịp 2; tải lại vẫn nhịp 2; Bỏ qua hướng dẫn → về Trang 1, không lặp', async ({ page }) => {
    test.setTimeout(240_000);
    await toHubAfterT1(page);
    await page.locator('[data-act="album-open"]').click();                    // nút Album trên HUD cũng là "mở Album ở HUB"
    await expect(tour(page)).toHaveAttribute('data-beat', 'recall');
    await tabFree(page).click();                                              // bấm tab ngay khi đang hồi tưởng: sang nhịp 2
    await expect(tour(page)).toHaveAttribute('data-beat', '2');
    await closeAlbum(page);
    expect(await flags(page)).toEqual({ recall: true, tour: '2' });

    await openDeskAlbum(page);
    await expect(tour(page)).toHaveAttribute('data-beat', '2');
    await expect(tabFree(page)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-testid="album-recall"]')).toHaveCount(0);
    await closeAlbum(page);

    await reloadSave(page);
    await openDeskAlbum(page);
    await expect(tour(page)).toHaveAttribute('data-beat', '2');
    await page.locator('[data-act="album-tour-skip"]').click();
    await expect(tour(page)).toHaveCount(0);
    await expect(tabStory(page)).toHaveAttribute('aria-selected', 'true');
    await expectT1OnePhoto(page);
    expect(await flags(page)).toEqual({ recall: true, tour: 'done' });
    await closeAlbum(page);
    await reloadSave(page);
    await openDeskAlbum(page);
    await expect(tour(page)).toHaveCount(0);
  });

  test('ca 26: mẩu giấy mở từ Album và từ Kệ: dòng chữ + hai mật lệnh đúng ký tự, mực đen/đỏ; Esc chỉ đóng mẩu giấy; không chạy lại Trang', async ({ page }) => {
    test.setTimeout(180_000);
    await toHubAfterT1(page);
    await openDeskAlbum(page);
    await page.locator('[data-act="album-tour-skip"]').click();
    const viewer = page.locator('[data-testid="note-viewer"]');

    const checkNote = async () => {
      await expect(viewer).toBeVisible();
      await expect(viewer.locator('[data-testid="note-headline"]')).toHaveText('Mật lệnh số 01 – C…');
      await expect(viewer.locator('[data-testid="note-code-duc"] .g-note-code-text')).toHaveText(CODE_DUC);
      await expect(viewer.locator('[data-testid="note-code-chau"] .g-note-code-text')).toHaveText(CODE_CHAU);
      const ink = await viewer.evaluate((el) => ['duc', 'chau'].map((id) => getComputedStyle(el.querySelector(`[data-testid="note-code-${id}"]`)!).color));
      expect(ink[0]).toBe('rgb(29, 26, 24)');                                   // mực đen
      expect(ink[1]).toBe('rgb(198, 40, 40)');                                  // mực đỏ
    };

    await page.locator('[data-act="note-open-art_m1_01"]').click();
    await checkNote();
    await page.keyboard.press('Escape');
    await expect(viewer).toHaveCount(0);
    await expect(album(page)).toBeVisible();                                   // Esc không đóng luôn Album
    await page.locator('[data-act="note-open-art_m1_01"]').click();            // mở lại
    await checkNote();
    await viewer.locator('[data-act="note-close"]').click();
    await expect(viewer).toHaveCount(0);
    await closeAlbum(page);

    // Kệ (bảng kỷ vật): nút "Đọc" cạnh "Xem lại ký ức"
    await page.evaluate(() => window.__game!.openPanel('box'));
    await expect(page.locator('[data-testid="panel-box"]')).toBeVisible();
    await page.locator('[data-act="note-read-art_m1_01"]').click();
    await checkNote();
    await viewer.locator('[data-act="note-close"]').click();
    await expect(viewer).toHaveCount(0);
    const s = await state(page);
    expect(s.mode).toBe('hub');                                                 // chỉ xem lại, không vào Trang
    expect(s.day).toBeNull();
  });
});

for (const size of [{ width: 667, height: 320 }, { width: 844, height: 390 }]) {
  test.describe(`điện thoại ngang ${size.width}×${size.height} (cảm ứng mô phỏng)`, () => {
    test.use({ viewport: size, hasTouch: true, isMobile: true });

    test('ca 28/29: gợi ý không che hai tab / nút Đóng / nút được làm nổi; chạm tab chuyển nhịp; đóng ở nhịp 2 mở lại giữ nhịp; bỏ qua không lặp', async ({ page }) => {
      test.setTimeout(240_000);
      const errors = collectErrors(page);
      await toHubAfterT1(page, true);
      await page.locator('[data-act="album-open"]').tap();
      await expect(album(page)).toBeVisible();
      await page.waitForTimeout(500);
      await expect(tour(page)).toHaveAttribute('data-beat', 'recall');

      const noCover = async (tag: string) => {
        for (const sel of ['[data-act="album-tab-story"]', '[data-act="album-tab-free"]', '[data-testid="panel-album"] .g-album-close-btn', '[data-act="free-open-camera"]']) {
          if (!(await page.locator(sel).first().isVisible())) continue;
          expect(await overlaps(page, '[data-testid="album-tour"]', sel), `${tag}: gợi ý đè ${sel}`).toBe(false);
          const b = (await page.locator(sel).first().boundingBox())!;
          expect(b.y + b.height, `${tag}: ${sel} trong màn`).toBeLessThanOrEqual(size.height + 0.5);
        }
        for (const sel of ['[data-act="album-tab-story"]', '[data-act="album-tab-free"]', '[data-act="album-tour-skip"]']) {
          const b = (await page.locator(sel).boundingBox())!;
          expect(b.height, `${tag}: ${sel} cao ≥ 44`).toBeGreaterThanOrEqual(43.5);
        }
        await expectCleanLayout(page, tag, '[data-testid="panel-album"]');
      };
      await noCover('hồi tưởng');
      expect(await page.locator('[data-testid="panel-album"] kbd').count(), 'không gợi ý phím trên cảm ứng').toBe(0);

      await page.locator('[data-act="album-tour-next"]').tap();
      await expect(tour(page)).toHaveAttribute('data-beat', '1');
      await noCover('nhịp 1');

      // vuốt lật trang trên sổ: giữ nhịp
      const spread = (await page.locator('.g-album-spread').boundingBox())!;
      await page.touchscreen.tap(spread.x + spread.width * 0.85, spread.y + spread.height * 0.5);
      await page.waitForTimeout(600);
      await expect(tour(page)).toHaveAttribute('data-beat', '1');

      await tabFree(page).tap();
      await expect(tour(page)).toHaveAttribute('data-beat', '2');
      await page.waitForTimeout(400);
      await noCover('nhịp 2');

      // đóng giữa chừng → mở lại tiếp nhịp 2
      await album(page).locator('[data-act="close"]').first().tap();
      await expect(album(page)).toHaveCount(0);
      await page.locator('[data-act="album-open"]').tap();
      await expect(tour(page)).toHaveAttribute('data-beat', '2');
      await expect(tabFree(page)).toHaveAttribute('aria-selected', 'true');

      await page.locator('[data-act="album-tour-skip"]').tap();
      await expect(tour(page)).toHaveCount(0);
      await expect(tabStory(page)).toHaveAttribute('aria-selected', 'true');
      await expect(page.locator(`[data-page="${T1}"]`)).toBeVisible();
      expect(await flags(page)).toEqual({ recall: true, tour: 'done' });

      // mẩu giấy trên cảm ứng: vừa màn, nút Đóng ≥ 44
      await page.locator('[data-act="note-open-art_m1_01"]').tap();
      await expect(page.locator('[data-testid="note-viewer"]')).toBeVisible();
      await expectCleanLayout(page, 'mẩu giấy', '[data-testid="note-viewer"]');
      await page.locator('[data-act="note-close"]').tap();
      await expect(page.locator('[data-testid="note-viewer"]')).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  });
}
