/**
 * Mobile v3 — chuyện kể trên điện thoại cầm ngang: thanh Hộp Kỷ Vật, lời dẫn, thoại hai bên, thẻ chữ, câu suy nghĩ.
 * Lỗi gốc (ảnh máy thật 03/12): thanh hộp (z-index 12) đè dòng đầu lời dẫn (z-index 3); thanh + khung thoại chỉ chừa một khe cho cái hộp 3D.
 * Mỗi ca nạp game một lần rồi đổi cỡ màn, chữ ×1 và ×1,3.
 */
import { expect, test, type Page } from '@playwright/test';
import { applyTextZoom, BIG_TEXT, expectCleanLayout, openGame, overlaps, PHONE_SIZES, untilFree } from './helpers/mobile';
import { CLEAR, exposeUi, longestLines, setUi } from './helpers/uiState';

const box = async (page: Page, sel: string) => (await page.locator(sel).first().boundingBox())!;

/** Chạy `check` ở sáu cỡ màn × hai cỡ chữ. */
async function eachSize(page: Page, check: (tag: string, vp: { width: number; height: number }) => Promise<void>) {
  for (const k of [1, BIG_TEXT]) for (const vp of PHONE_SIZES) {
    await page.setViewportSize(vp);
    await applyTextZoom(page, k);
    await page.waitForTimeout(220);
    await check(`${vp.width}×${vp.height} ×${k}`, vp);
  }
  await applyTextZoom(page, 1);
}

/** Bấm hết thoại/lời dẫn đang chờ. */
async function drainTalk(page: Page) {
  await expect.poll(async () => page.evaluate(() => {
    const s = window.__ui!.get();
    if (!s.dialogue && !s.narrator) return true;
    window.__game!.botStep({ name: 'Bot' });
    return false;
  }), { timeout: 30_000, intervals: [200] }).toBe(true);
}

test.describe('cảm ứng', () => {
  test.use({ viewport: PHONE_SIZES[2], hasTouch: true, isMobile: true });

  test('Hộp Kỷ Vật: thanh một hàng, nhường chỗ khi có thoại hoặc lời dẫn', async ({ page }) => {
    test.setTimeout(180_000);
    await exposeUi(page);
    await openGame(page, '&hub=1&done=9');
    await untilFree(page, 'hub');
    const bar = page.getByTestId('panel-box3d');
    await page.evaluate(() => window.__game!.hubClick('itr.hub.memory_box'));
    await expect(page.getByTestId('dialogue')).toBeVisible({ timeout: 20_000 });      // câu "lục thùng" lúc mở hộp
    await expect(bar, 'đang thoại: thanh hộp nhường chỗ').toHaveCount(0);
    await drainTalk(page);
    await expect(bar).toBeVisible();

    const view = await page.evaluate(() => window.__ui!.get().boxView as Record<string, unknown>);
    const hover = { ...view, hover: 'Khăn quàng đỏ bạc màu', hoverDesc: 'Chiếc khăn quàng sờn mép, hồi đó sáng nào cũng thắt vội ngay cổng trường vì sợ sao đỏ ghi sổ.', hoverIcon: '🧣' };
    for (const boxView of [view, hover]) {
      await setUi(page, { boxView, device: 'touch' });
      await eachSize(page, async (tag, vp) => {
        const b = await box(page, '[data-testid="panel-box3d"]');
        expect.soft(b.height / vp.height, `${tag}: thanh hộp cao`).toBeLessThanOrEqual(0.25);
        expect.soft(b.y, `${tag}: thanh hộp sát mép trên`).toBeLessThanOrEqual(8);
        await expectCleanLayout(page, `hộp ${tag}`);
      });
    }

    await setUi(page, { narrator: { text: 'Một câu dẫn.', channel: 'narrator' } });
    await expect(page.getByTestId('narrator-banner')).toBeVisible();
    await expect(bar, 'đang có lời dẫn: thanh hộp nhường chỗ').toHaveCount(0);
    await setUi(page, { narrator: null });
    await expect(bar).toBeVisible();
    await bar.locator('[data-act="close"]').tap();
    await expect(bar).toHaveCount(0);
  });

  test('lời dẫn dài nhất, thoại, lựa chọn, thẻ chữ, câu suy nghĩ', async ({ page }) => {
    test.setTimeout(240_000);
    await exposeUi(page);
    await openGame(page, '&hub=1');
    await untilFree(page, 'hub');
    const long = await longestLines(page);
    expect(long.narrator.length, 'đọc được lời dẫn thật').toBeGreaterThan(100);
    expect(long.dialogue.length, 'đọc được lời thoại thật').toBeGreaterThan(60);

    // ---- lời dẫn ----
    await setUi(page, { narrator: { text: long.narrator, channel: 'narrator' } });
    await page.locator('.g-narrator-screen-wrap').tap();                                // hiện đủ chữ ngay
    await expect(page.locator('.g-narrator .next')).toBeVisible();
    await eachSize(page, async (tag, vp) => {
      const t = await box(page, '.g-narrator .text'), n = await box(page, '.g-narrator .next');
      expect.soft(t.y, `${tag}: lời dẫn chạm hàng nút trên`).toBeGreaterThanOrEqual(56);
      expect.soft(n.y + n.height, `${tag}: "Chạm bất kỳ" chạm mép dưới`).toBeLessThanOrEqual(vp.height - 12);
      expect.soft(t.x, `${tag}: mép trái`).toBeGreaterThanOrEqual(12);
      expect.soft(t.x + t.width, `${tag}: mép phải`).toBeLessThanOrEqual(vp.width - 12);
      await expectCleanLayout(page, `lời dẫn ${tag}`, '.g-narrator-screen-wrap');
    });

    // ---- thoại hai bên: khung ≤ 40% màn, nhân vật đứng SÁT khung ở cả hai bên và trọn trong màn ----
    await setUi(page, { ...CLEAR, mode: 'day', dialogue: { who: 'Đức', color: '#000', text: long.dialogue, rigId: 'duc', grade: 6 } });
    await expect(page.locator('.g-dlg-char-slot.is-left')).toHaveCount(1);
    const dialogueFits = (side: 'left' | 'right') => eachSize(page, async (tag, vp) => {
      const b = await box(page, '.g-dlg-row.is-current .g-dlg-box'), s = await box(page, '.g-dlg-char-slot'), all = await box(page, '.g-dlg-stack');
      expect.soft(all.height / vp.height, `${tag}: cụm thoại cao`).toBeLessThanOrEqual(0.4);
      const gap = side === 'left' ? b.x - (s.x + s.width) : s.x - (b.x + b.width);
      expect.soft(Math.abs(gap), `${tag}: nhân vật ${side} cách khung thoại ${Math.round(gap)} px`).toBeLessThanOrEqual(14);
      expect.soft(s.x, `${tag}: nhân vật lòi trái`).toBeGreaterThanOrEqual(-1);
      expect.soft(s.x + s.width, `${tag}: nhân vật lòi phải`).toBeLessThanOrEqual(vp.width + 1);
      const c = await box(page, '.g-dlg-char-slot canvas');
      expect.soft(Math.abs(c.width - s.width) + Math.abs(c.height - s.height), `${tag}: hình nhân vật tràn khỏi ô`).toBeLessThanOrEqual(2);
      await expectCleanLayout(page, `thoại ${side} ${tag}`, '.g-dlg-stage');
    });
    await dialogueFits('left');
    await setUi(page, { dialogue: { who: 'Châu', color: '#000', text: `${long.dialogue} `, rigId: 'chau', grade: 6 } });
    await expect(page.locator('.g-dlg-char-slot.is-right')).toHaveCount(1);
    await dialogueFits('right');

    // tai thỏ trái / phải: khung và nhân vật nằm ngoài vùng bị che
    const cdp = await page.context().newCDPSession(page);
    for (const insets of [{ left: 44, right: 0, bottom: 0 }, { left: 0, right: 44, bottom: 0 }, { left: 47, right: 47, bottom: 21 }]) {
      await page.setViewportSize({ width: 844, height: 390 });
      await cdp.send('Emulation.setSafeAreaInsetsOverride' as never, { insets } as never);
      await page.waitForTimeout(250);
      const all = await box(page, '.g-dlg-stack'), s = await box(page, '.g-dlg-char-slot');
      expect.soft(all.x, JSON.stringify(insets)).toBeGreaterThanOrEqual(insets.left - 1);
      expect.soft(s.x + s.width, JSON.stringify(insets)).toBeLessThanOrEqual(844 - insets.right + 1);
      expect.soft(all.y + all.height, JSON.stringify(insets)).toBeLessThanOrEqual(390 - insets.bottom);
    }
    await cdp.send('Emulation.setSafeAreaInsetsOverride' as never, { insets: {} } as never);

    // ---- lựa chọn ----
    await setUi(page, { ...CLEAR, choice: { who: 'Quân', prompt: 'Nguyễn Hoàng chọn giùm mọi người đi, chụp kiểu nào đây?', options: [
      { id: 'a', text: 'Tạo dáng nhí nhố làm mặt hề', tone: null }, { id: 'b', text: 'Đứng tự nhiên, khoác vai cười tươi', tone: null }, { id: 'c', text: 'Nghiêm trang chỉnh tề như ảnh thẻ', tone: null }] } });
    await eachSize(page, (tag) => expectCleanLayout(page, `lựa chọn ${tag}`, '[data-testid="choice"]'));

    // ---- thẻ chữ ----
    await setUi(page, { ...CLEAR, titleCard: { title: 'Lớp 7. Một chiều mưa.', subtitle: 'Giờ ra chơi, mưa đổ ào xuống sân.', durationMs: 600_000, instant: true } });
    await eachSize(page, async (tag, vp) => {
      const t = await box(page, '.g-title-card-box');
      expect.soft(t.height / vp.height, `${tag}: thẻ chữ cao`).toBeLessThanOrEqual(0.5);
      expect.soft(t.x, `${tag}: thẻ chữ lòi trái`).toBeGreaterThanOrEqual(8);
      expect.soft(t.x + t.width, `${tag}: thẻ chữ lòi phải`).toBeLessThanOrEqual(vp.width - 8);
    });

    // ---- câu suy nghĩ: vẫn đi lại được nên không che nút đi, ✋, Chụp, thanh "Đi tiếp" ----
    await setUi(page, { ...CLEAR, mode: 'day', checklist: null, device: 'touch', prompt: { key: 'E', text: 'Xem bảng phân công trực nhật' },
      thought: { who: 'Nguyễn Hoàng', color: '#8a4b10', text: 'Cái ghế đá này hồi đó ba đứa hay ngồi chép bài, giờ ra chơi nào cũng chật ních người.' } });
    await expect(page.getByTestId('thought')).toBeVisible();
    await expect(page.locator('[data-act="interact"]')).toBeVisible();
    for (const free of [null, { text: 'Tự do di chuyển' }]) {
      await setUi(page, { free });
      await eachSize(page, async (tag) => {
        for (const sel of ['[data-testid="stick"]', '[data-act="interact"]', '[data-testid="touch-camera"]', ...(free ? ['[data-testid="free"]'] : [])])
          expect.soft(await overlaps(page, '[data-testid="thought"]', sel), `${tag}${free ? ' + Đi tiếp' : ''}: câu suy nghĩ đè ${sel}`).toBe(false);
        await expectCleanLayout(page, `câu suy nghĩ ${tag}`);
      });
    }
  });
});

test.describe('laptop 1366×768', () => {
  test.use({ viewport: { width: 1366, height: 768 } });
  test('thanh Hộp Kỷ Vật vẫn hiện cùng thoại như cũ', async ({ page }) => {
    test.setTimeout(120_000);
    await exposeUi(page);
    await openGame(page, '&hub=1&done=9', false);
    await untilFree(page, 'hub', false);
    await page.evaluate(() => window.__game!.hubClick('itr.hub.memory_box'));
    await expect(page.getByTestId('dialogue')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('panel-box3d')).toBeVisible();
    expect((await box(page, '[data-testid="panel-box3d"]')).width).toBe(720);
    expect(await page.locator('.g-box3d-note').evaluate((e) => getComputedStyle(e).display)).toBe('flex');
  });
});
