/**
 * Góc khám phá sân trường (Cách B) trên trình duyệt thật. `window.__game` chỉ dùng để đặt người chơi và đọc trạng thái;
 * thao tác được kiểm là phím thật (E, J, S).
 */
import { expect, test, type Page } from '@playwright/test';

type Item = { id: string; shown: boolean; found: boolean; sparkle: boolean; unlocked: boolean };
type St = {
  mode: string | null; step: string | null; player: { x: number; z: number } | null; camera: { locked: boolean } | null;
  ui: { panel: string | null; dialogue: string | null; narrator: string | null; titleCard: string | null; prompt: string | null };
  discovery: { items: Item[]; save: { found: string[]; outro_done: boolean } | null; thought: string | null; toast: string | null; count: { found: number; total: number } | null };
};
const state = (page: Page) => page.evaluate(() => window.__game!.state() as unknown as St);

/** Qua câu hỏi đồng ý + lời dẫn tới khi đứng tự do trong Ngày (bot chỉ bấm khi chưa vào Ngày hoặc đang có thoại). */
async function freeInDay(page: Page) {
  await expect.poll(async () => {
    return page.evaluate(() => {
      const g = window.__game!;
      const s = g.state() as unknown as St;
      if (g.ready() && s.mode === 'day' && !s.ui.dialogue && !s.ui.narrator && !s.ui.titleCard && !s.ui.panel && s.camera && !s.camera.locked) return true;
      if (s.mode !== 'day' || s.ui.dialogue || s.ui.narrator) g.botStep({ name: 'Bot' });
      return false;
    });
  }, { timeout: 90_000, intervals: [150] }).toBe(true);
}
async function open(page: Page, query: string) {
  await page.goto(`/?play=1${query}`);
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  await freeInDay(page);
}
const unlockedIds = async (page: Page) => (await state(page)).discovery.items.filter((i) => i.unlocked).map((i) => i.id).sort();

test('Trang mở: Trang 1 chỉ có 4 món mở từ Trang 1; Trang 3 đủ 8 món', async ({ page }) => {
  await open(page, '&day=d.g06.01');
  expect(await unlockedIds(page)).toEqual(['kp_04', 'kp_05', 'kp_07', 'kp_08']);
  expect((await state(page)).discovery.count).toEqual({ found: 0, total: 8 });
  await open(page, '&day=d.g07.02');
  expect(await unlockedIds(page)).toHaveLength(8);
});

test('bấm E ở bảng tin: câu suy nghĩ + "Đã tìm 1/8", đi lại được ngay, bấm lại không cộng, Sổ tay ghi 1/8, F5 còn nguyên', async ({ page }) => {
  test.setTimeout(240_000);
  await open(page, '&day=d.g07.03');
  // đứng cách ~3 m: món hiện + lấp lánh, chưa có gợi ý E
  await page.evaluate(() => window.__game!.teleport(7.9, -18.2, Math.PI));
  await expect.poll(async () => (await state(page)).discovery.items.find((i) => i.id === 'kp_07')?.sparkle, { timeout: 10_000 }).toBe(true);
  // lại gần: "[E] Bảng tin hành lang"
  await page.evaluate(() => window.__game!.teleport(7.9, -20.6, Math.PI));
  await expect(page.locator('[data-testid="prompt"]')).toContainText('Bảng tin hành lang', { timeout: 10_000 });
  await page.keyboard.press('KeyE');
  await expect(page.locator('[data-testid="thought"]')).toContainText('Thông báo thu quỹ lớp', { timeout: 5_000 });
  await expect(page.locator('[data-testid="discovery-toast"]')).toHaveText('Đã tìm 1/8');
  await expect(page.locator('[data-testid="dialogue"]')).toHaveCount(0);           // không mở ô thoại chặn điều khiển
  // đi lại được ngay: giữ S (lùi ra sân) — người chơi phải nhúc nhích
  const p0 = (await state(page)).player!;
  await page.keyboard.down('KeyS');
  await expect.poll(async () => { const p = (await state(page)).player!; return Math.hypot(p.x - p0.x, p.z - p0.z); }, { timeout: 3_000, intervals: [100] }).toBeGreaterThan(0.15);
  await page.keyboard.up('KeyS');
  // bấm lại món đã tìm: vẫn có câu, không cộng số
  await page.evaluate(() => window.__game!.teleport(7.9, -20.6, Math.PI));
  await expect(page.locator('[data-testid="prompt"]')).toContainText('Bảng tin hành lang', { timeout: 10_000 });
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await state(page)).discovery.thought, { timeout: 5_000 }).toContain('Thông báo thu quỹ lớp');
  expect((await state(page)).discovery.count).toEqual({ found: 1, total: 8 });
  // Sổ tay (J): "Góc khám phá: 1/8"; đang mở bảng thì món ẩn (không phải lúc đi tự do)
  await page.keyboard.press('KeyJ');
  await expect(page.locator('[data-testid="journal-discovery"]')).toHaveText('Góc khám phá: 1/8');
  await expect.poll(async () => (await state(page)).discovery.items.filter((i) => i.shown).length, { timeout: 5_000 }).toBe(0);
  await page.keyboard.press('KeyJ');
  // F5 thật (không kèm ?day=, game tự tiếp tục Ngày đang dở): số đã tìm còn nguyên
  await page.waitForTimeout(300);
  await page.goto('/?play=1');
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  await freeInDay(page);
  const s = await state(page);
  expect(s.discovery.save?.found).toEqual(['kp_07']);
  expect(s.discovery.count).toEqual({ found: 1, total: 8 });
  expect(s.discovery.items.find((i) => i.id === 'kp_07')?.found).toBe(true);
});
