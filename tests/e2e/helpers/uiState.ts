/**
 * Đặt giao diện vào một tình huống bất kỳ mà không phải chơi tới đó: mở game thật, giữ lại kho trạng thái giao diện (`UiStore`)
 * rồi vá vài trường. Component, CSS, dữ liệu và hành động đều là thật; chỉ đường đi tới màn đó là tắt.
 * Không đụng mã nguồn: chặn module `store.ts` lúc tải và bọc `createUiStore`.
 */
import type { Page } from '@playwright/test';

declare global { interface Window { __ui?: { get(): Record<string, unknown>; set(patch: Record<string, unknown>): void } } }

/** Gọi TRƯỚC `openGame`. */
export async function exposeUi(page: Page) {
  await page.route('**/src/ui/game/store.ts*', async (route) => {
    const res = await route.fetch();
    const body = (await res.text()).replace('export function createUiStore(', 'function __createUiStore(');
    await route.fulfill({ response: res, body: `${body}\nexport function createUiStore() { const s = __createUiStore(); window.__ui = s; return s; }` });
  });
}

/** Vá trạng thái. `undefined` không đi qua được cầu nối: dùng null / false để tắt. */
export const setUi = (page: Page, patch: Record<string, unknown>) => page.evaluate((p) => window.__ui!.set(p), patch);

/** Các lớp phủ hay dùng trong test, để tắt một lượt. */
export const CLEAR = {
  dialogue: null, narrator: null, titleCard: null, choice: null, thought: null, photo: null, notice: null, profile: false, endPrompt: null,
  dayEnd: null, feedback: false, camera: null, boxView: null, panel: null,
};

/** Câu dài nhất THẬT trong src/content (lời dẫn / lời thoại), đọc thẳng từ module nội dung. */
export const longestLines = (page: Page) => page.evaluate(async () => {
  const mods = await Promise.all(['/src/content/pack.ts', '/src/content/hub.ts'].map((m) => import(/* @vite-ignore */ m) as Promise<Record<string, unknown>>));
  const narrator: string[] = [], dialogue: string[] = [], seen = new Set<unknown>();
  const walk = (o: unknown) => {
    if (!o || typeof o !== 'object' || seen.has(o)) return;
    seen.add(o);
    const n = o as Record<string, unknown>;
    if (typeof n.text === 'string') {
      if (n.channel || n.speaker === 'narrator') narrator.push(n.text);
      else if (n.speaker) dialogue.push(n.text);
    }
    // lời Đức khi dẫn đường (B2) hiện bằng bong bóng gợi ý, không đi qua khung thoại → không tính vào "lời thoại dài nhất"
    Object.entries(n).forEach(([k, v]) => { if (!['lost_lines', 'remind_line', 'door_locked_line'].includes(k)) walk(v); });
  };
  mods.forEach((m) => walk({ ...m }));
  const longest = (a: string[]) => a.reduce((x, y) => (y.length > x.length ? y : x), '');
  return { narrator: longest(narrator), dialogue: longest(dialogue).replace(/\{g:([^|}]*)\|[^}]*\}/g, '$1').replace('{player_name}', 'Nguyễn Hoàng') };
});
