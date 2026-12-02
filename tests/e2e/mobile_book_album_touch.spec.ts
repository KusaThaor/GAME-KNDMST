/**
 * Sửa lỗi cảm ứng (đợt P1):
 *  (a) Sách hồ sơ: hai nút lật trang phải chạm được ở mọi cỡ ngang (tờ ghi chú không đè nút).
 *  (b) Album trang trí: nút × gỡ sticker phải hiện được trên cảm ứng (không chỉ khi rê chuột), vùng chạm ≥ 44 px.
 */
import { expect, test, type Page } from '@playwright/test';

const SIZES = [{ width: 667, height: 320 }, { width: 800, height: 300 }, { width: 844, height: 390 }, { width: 1180, height: 820 }] as const;

async function toHub(page: Page) {
  await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
  await page.goto('/?play=1&hub=1&done=9&rotategate=1');
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  await page.locator('[data-act="consent-yes"]').click({ timeout: 8_000 }).catch(() => {});
  await expect(page.locator('[data-act="menu"]')).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(800);
  // Chạm một cái vào cảnh để giao diện chuyển sang chế độ cảm ứng như máy thật.
  const vp = page.viewportSize()!;
  await page.touchscreen.tap(vp.width / 2, vp.height / 2);
  await expect(page.locator('.g-ui')).toHaveAttribute('data-device', 'touch');
}

/**
 * Chạm thật (giữ ~120 ms như ngón tay) vào một sticker khóa nằm trọn trên thanh → dán thử lên trang.
 * Giữ lâu một chút vì bộ nghe pointerup của sổ chỉ gắn sau lần dựng lại kế tiếp.
 */
async function tapLockedChip(page: Page, touch: boolean) {
  const chips = page.locator('.g-sticker-chip.locked');
  const n = await chips.count();
  for (let i = 0; i < n; i++) {
    const chip = chips.nth(i);
    await chip.scrollIntoViewIfNeeded();
    const pt = await chip.evaluate((el) => {
      const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const bar = el.closest('.g-sticker-bar')!.getBoundingClientRect();
      return { x, y, ok: el.contains(document.elementFromPoint(x, y)) && r.left >= bar.left + 4 && r.right <= bar.right - 4 };
    });
    if (!pt.ok) continue;
    if (touch) {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pt.x, y: pt.y }] });
      await page.waitForTimeout(120);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
    } else {
      await page.mouse.move(pt.x, pt.y);
      await page.mouse.down();
      await page.waitForTimeout(120);
      await page.mouse.up();
    }
    return;
  }
  throw new Error('không có sticker khóa nào bấm được');
}

for (const size of SIZES) {
  test.describe(`sách hồ sơ ${size.width}×${size.height}`, () => {
    test.use({ viewport: size, hasTouch: true, isMobile: true });

    test('chạm thật nút lật trang sau/trước ở cả hai trang đầu, nút không bị đè', async ({ page }) => {
      test.setTimeout(120_000);
      await toHub(page);
      await page.evaluate(() => window.__game!.openPanel('book'));
      const book = page.locator('[data-testid="panel-book"]');
      await expect(book).toBeVisible();
      await page.waitForTimeout(700);
      const pill = book.locator('.g-corp-page-pill');
      const next = page.locator('[data-act="next-page"]'), prev = page.locator('[data-act="prev-page"]');

      // Không bị đè: phần tử tại điểm giữa nút phải chính là nút (hoặc con của nó) — sau khi đã cuộn nút vào vùng thấy được của sách.
      const hitSelf = async (act: string) => {
        const btn = page.locator(`[data-act="${act}"]`);
        await btn.scrollIntoViewIfNeeded();
        await page.waitForTimeout(150);
        const info = await btn.evaluate((n) => {
          const r = n.getBoundingClientRect();
          const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return { ok: !!el && n.contains(el), who: el ? `${el.tagName}.${el.className}` : null, w: r.width, h: r.height, bottom: r.bottom, vh: innerHeight };
        });
        expect(info.ok, `${act}: bị ${info.who} đè`).toBe(true);
        expect(info.w, `${act}: rộng`).toBeGreaterThanOrEqual(44);
        expect(info.h, `${act}: cao`).toBeGreaterThanOrEqual(44);
        expect(info.bottom, `${act}: khuất dưới màn`).toBeLessThanOrEqual(info.vh);
      };

      await expect(pill).toContainText('1 – 2');
      await hitSelf('next-page');
      await next.tap();
      await expect(pill).toContainText('3 – 4');          // trang có tờ ghi chú + mảnh giấy thơ rớt ra
      await page.waitForTimeout(700);                      // hết hiệu ứng rớt giấy
      await hitSelf('next-page');
      await hitSelf('prev-page');
      await next.tap();
      await expect(pill).toContainText('5 – 6');
      await prev.tap();
      await expect(pill).toContainText('3 – 4');
      await prev.tap();
      await expect(pill).toContainText('1 – 2');
    });
  });
}

test.describe('Album trang trí: nút × gỡ sticker trên cảm ứng', () => {
  for (const size of [{ width: 844, height: 390 }, { width: 667, height: 320 }]) {
    test(`${size.width}×${size.height}: nút × hiện không cần rê chuột, ≥ 44 px, không chồng nút khác, chạm là gỡ`, async ({ browser }) => {
      test.setTimeout(120_000);
      const ctx = await browser.newContext({ viewport: size, hasTouch: true, isMobile: true });
      const page = await ctx.newPage();
      try {
        await toHub(page);
        await page.locator('[data-act="album-open"]').tap();
        await expect(page.locator('.g-album-book')).toBeVisible({ timeout: 10_000 });
        await page.waitForTimeout(800);
        // dán thử một sticker bằng cách chạm vào sticker khóa trên thanh (đường chơi thật)
        await tapLockedChip(page, true);
        await page.waitForTimeout(500);
        const stk = page.locator('.g-placed-sticker');
        await expect(stk).toHaveCount(1);
        await stk.evaluate((el) => el.scrollIntoView({ block: 'center' }));                 // trang sổ cuộn được: đưa sticker vừa dán vào vùng thấy
        await page.waitForTimeout(200);
        const del = stk.locator('.g-placed-sticker-del');
        expect(await del.isVisible(), '× hiện sẵn trên cảm ứng').toBe(true);
        const b = (await del.boundingBox())!;
        expect(b.width).toBeGreaterThanOrEqual(44);
        expect(b.height).toBeGreaterThanOrEqual(44);
        // điểm giữa nút chạm đúng nút × (không bị nút/thành phần khác che)
        const hit = await del.evaluate((n) => { const r = n.getBoundingClientRect(); return n.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); });
        expect(hit, '× bị che bởi ' + await del.evaluate((n) => { const r = n.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e ? e.tagName + '.' + e.className : 'null'; })).toBe(true);
        // × không chiếm chỗ của nút khác: tâm mỗi nút khác trong sổ (đang nằm trong màn) không được rơi vào ×
        const stolen = await page.evaluate(() => {
          const vw = innerWidth, vh = innerHeight;
          return [...document.querySelectorAll<HTMLElement>('.g-album-book button, .g-album-book [data-act]')]
            .filter((el) => !el.classList.contains('g-placed-sticker-del') && !el.closest('.g-placed-sticker'))
            .filter((el) => {
              const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2;
              if (r.width === 0 || x < 0 || y < 0 || x > vw || y > vh) return false;
              return !!document.elementFromPoint(x, y)?.closest('.g-placed-sticker-del');
            })
            .map((el) => el.getAttribute('data-act') ?? el.className);
        });
        expect(stolen, '× che mất nút khác').toEqual([]);
        await del.tap();
        await expect(page.locator('.g-placed-sticker')).toHaveCount(0);
      } finally { await ctx.close(); }
    });
  }
});

test.describe('Album trang trí: laptop giữ nguyên (× chỉ hiện khi rê chuột)', () => {
  test.use({ viewport: { width: 1366, height: 768 } });
  test('× ẩn khi chưa rê, hiện khi rê', async ({ page }) => {
    test.setTimeout(120_000);
    await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
    await page.goto('/?play=1&hub=1&done=9');
    await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
    await page.locator('[data-act="consent-yes"]').click({ timeout: 8_000 }).catch(() => {});
    await expect(page.locator('[data-act="menu"]')).toBeVisible({ timeout: 60_000 });
    await page.locator('[data-act="album-open"]').click();
    await expect(page.locator('.g-album-book')).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(800);
    await tapLockedChip(page, false);
    const stk = page.locator('.g-placed-sticker');
    await expect(stk).toHaveCount(1);
    await page.mouse.move(5, 5);
    await expect(stk.locator('.g-placed-sticker-del')).toBeHidden();
    await stk.hover();
    await expect(stk.locator('.g-placed-sticker-del')).toBeVisible();
  });
});
