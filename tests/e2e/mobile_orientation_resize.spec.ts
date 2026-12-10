/**
 * Phase 1: xoay máy / đổi cỡ khung phải ổn định. Cảm ứng ở đây là MÔ PHỎNG của Chrome (hasTouch + isMobile),
 * chưa phải điện thoại thật. Canvas 3D phải khớp khung game trong ≤ 2 khung hình sau khi đổi cỡ,
 * màn nhắc xoay đúng theo hướng, và tiến trình game không bị mất.
 */
import { expect, test, type Page } from '@playwright/test';

const LANDSCAPE = { width: 844, height: 390 };
const PORTRAIT = { width: 390, height: 844 };

const gate = (page: Page) => page.locator('[data-testid="rotate-gate"]');

async function open(page: Page) {
  await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
  await page.goto('/?play=1&rotategate=1');
  await expect(page.locator('.g-ui[data-ready="true"]')).toBeAttached({ timeout: 60_000 });
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
}

/** Chờ đúng 2 khung hình rồi so cỡ canvas (CSS px) với cỡ khung chứa nó. */
const canvasVsFrame = (page: Page) => page.evaluate(() => new Promise<{ cw: number; ch: number; fw: number; fh: number; bufW: number; bufH: number; dpr: number }>((resolve) => {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const c = document.querySelector('canvas')!;
    const f = c.parentElement!;
    resolve({ cw: c.clientWidth, ch: c.clientHeight, fw: f.clientWidth, fh: f.clientHeight, bufW: c.width, bufH: c.height, dpr: window.devicePixelRatio });
  }));
}));

const progress = (page: Page) => page.evaluate(() => {
  const s = window.__game!.state() as Record<string, unknown>;
  return JSON.stringify({ flow: s.flow, mode: s.mode, day: s.day, days: s.days, quests: s.quests });
});

test.describe('xoay ngang → dọc → ngang (cảm ứng mô phỏng)', () => {
  test.use({ viewport: LANDSCAPE, hasTouch: true, isMobile: true });

  test('canvas khớp khung ≤ 2 khung hình, gate đúng hướng, tiến trình giữ nguyên', async ({ page }) => {
    test.setTimeout(180_000);
    await open(page);
    // HUB mở đầu (GDD v0.4 §3) bật quest sổ đỏ ngay khi vào phòng → đợi trạng thái ổn định rồi mới lấy mốc
    await page.waitForFunction(() => (window.__game!.state() as { mode: string | null }).mode !== null, null, { timeout: 60_000 });
    await page.waitForTimeout(1_500);
    const before = await progress(page);

    for (const [size, gateOn] of [[LANDSCAPE, false], [PORTRAIT, true], [LANDSCAPE, false]] as const) {
      await page.setViewportSize(size);
      const m = await canvasVsFrame(page);
      expect(m.fw, 'khung rộng').toBeGreaterThan(0);
      expect(Math.abs(m.cw - m.fw), `canvas rộng ${m.cw} vs khung ${m.fw}`).toBeLessThanOrEqual(1);
      expect(Math.abs(m.ch - m.fh), `canvas cao ${m.ch} vs khung ${m.fh}`).toBeLessThanOrEqual(1);
      expect(m.bufW).toBeGreaterThan(0);
      await expect(gate(page)).toHaveCount(gateOn ? 1 : 0);
      expect(await progress(page)).toBe(before);
    }
  });

  test('gate hiện sau khi kích thước đứng yên, ẩn ngay khi về ngang', async ({ page }) => {
    await open(page);
    await page.setViewportSize(PORTRAIT);
    await expect(gate(page)).toBeVisible();
    await page.setViewportSize(LANDSCAPE);
    await expect(gate(page)).toHaveCount(0, { timeout: 1000 });
  });
});
