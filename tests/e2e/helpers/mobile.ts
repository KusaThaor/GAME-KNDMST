/**
 * Đồ nghề chung cho test điện thoại cầm ngang (docs/MOBILE_GUIDELINES.md mục 6).
 * Cảm ứng ở đây là MÔ PHỎNG của Chrome, không phải máy thật.
 */
import { expect, type Page } from '@playwright/test';
import { firstTouch, gameBooted } from './boot';

export const PHONE_SIZES = [
  { width: 640, height: 360 }, { width: 667, height: 320 }, { width: 844, height: 390 },
  { width: 932, height: 430 }, { width: 800, height: 300 }, { width: 844, height: 340 },
] as const;
export const LAPTOP_SIZES = [{ width: 1280, height: 720 }, { width: 1366, height: 768 }, { width: 1920, height: 1080 }] as const;
/** Cỡ chữ hệ thống lớn nhất thường gặp trên Android; WebView (Messenger, Zalo) phóng chữ đúng bằng hệ số này. */
export const BIG_TEXT = 1.3;

type St = { mode: string | null; device: string; opening: string; camera: { locked: boolean } | null; ui: { panel: string | null; dialogue: string | null } };
export const state = (page: Page) => page.evaluate(() => window.__game!.state() as unknown as St);

/** Mở game (vào thẳng như khách; không còn hộp đồng ý trong game): chờ dựng xong, rồi chạm đầu nếu là máy cảm ứng. `query` dạng `&hub=1`. */
export async function openGame(page: Page, query: string, touch = true, at: 'scene' | 'top' = 'scene') {
  await page.route('**/api/collect', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"accepted":0,"dropped":[]}' }));
  await page.goto(`/?play=1${query}`);
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 60_000 });
  if (touch) await firstTouch(page, 60_000, at);
  else await gameBooted(page);
}

export async function backToTouch(page: Page) {
  if ((await state(page)).device === 'touch') return;
  const vp = page.viewportSize()!;
  await page.touchscreen.tap(vp.width * 0.55, vp.height * 0.55);
  await expect.poll(async () => (await state(page)).device).toBe('touch');
}

/** Tới khi đứng tự do (không thoại, không bảng, hết hướng dẫn đầu cảnh). */
export async function untilFree(page: Page, mode: 'day' | 'hub', touch = true) {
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

/**
 * Giả lập máy để chữ lớn: nhân MỌI `font-size` tính bằng px/clamp/calc trong các stylesheet (và style viết thẳng) với `k`.
 * Gọi lại được nhiều lần (luôn tính từ giá trị gốc); gọi sau khi màn cần đo đã mở để bắt cả CSS nạp muộn.
 */
export async function applyTextZoom(page: Page, k: number) {
  await page.evaluate((factor) => {
    const w = window as unknown as { __tz?: Map<CSSStyleDeclaration, string> };
    const seen = (w.__tz ??= new Map());
    const relative = /^(?:[\d.]+(?:em|%)|inherit|initial|unset|revert|smaller|larger|medium|)$/;
    const scale = (st: CSSStyleDeclaration) => {
      const now = seen.get(st) ?? st.fontSize;
      if (relative.test(now)) return;
      seen.set(st, now);
      st.setProperty('font-size', factor === 1 ? now : `calc((${now}) * ${factor})`, st.getPropertyPriority('font-size'));
    };
    const walk = (rules: CSSRuleList) => {
      for (const r of Array.from(rules)) {
        if (r instanceof CSSStyleRule) scale(r.style);
        if ('cssRules' in r) walk((r as CSSGroupingRule).cssRules);
      }
    };
    for (const sheet of Array.from(document.styleSheets)) { try { walk(sheet.cssRules); } catch { /* stylesheet khác miền */ } }
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('.g-ui [style*="font-size"]'))) scale(el.style);
    document.documentElement.style.fontSize = factor === 1 ? '' : `${16 * factor}px`;   // chữ thừa kế từ gốc
  }, k);
}

export interface LayoutReport { outside: string[]; small: string[]; covered: string[]; clipped: string[]; hscroll: boolean }

/**
 * Soi mọi thứ ĐANG HIỆN trong `root`:
 *  - outside: nút/ô nhập lòi khỏi màn (không tính phần nằm trong vùng cuộn đang khuất);
 *  - small:   vùng chạm < 44 (tính cả đệm ::before bằng elementFromPoint);
 *  - covered: tâm nút bị phần tử khác đè;
 *  - clipped: chữ bị `overflow: hidden` cắt mà không có dấu "…";
 *  - hscroll: trang cuộn ngang.
 */
export async function inspectLayout(page: Page, root = '.g-ui'): Promise<LayoutReport> {
  return page.evaluate((sel) => {
    const out: LayoutReport = { outside: [], small: [], covered: [], clipped: [], hscroll: document.documentElement.scrollWidth > innerWidth + 1 };
    const rootEl = document.querySelector<HTMLElement>(sel);
    if (!rootEl) { out.outside.push(`không có ${sel}`); return out; }
    const name = (el: Element) => el.getAttribute('data-act') ?? el.getAttribute('data-testid') ?? `${el.tagName.toLowerCase()}.${(el.getAttribute('class') ?? '').split(' ')[0]}`;
    const shown = (el: Element) => {
      for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
      }
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const scroller = (el: Element) => {
      for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (/(auto|scroll)/.test(cs.overflowY + cs.overflowX) && (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1)) return e;
      }
      return null;
    };
    for (const el of Array.from(rootEl.querySelectorAll<HTMLElement>('button, input, textarea, select, a[href], [role="button"]'))) {
      if (!shown(el) || (el as HTMLButtonElement).disabled) continue;
      const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const sc = scroller(el)?.getBoundingClientRect();
      const scrolledOut = !!sc && (r.left < sc.left - 1 || r.right > sc.right + 1 || r.top < sc.top - 1 || r.bottom > sc.bottom + 1);
      if (scrolledOut) continue;
      if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) { out.outside.push(`${name(el)} [${[r.left, r.top, r.right, r.bottom].map(Math.round)}]`); continue; }
      const own = (x: number, y: number) => { const t = document.elementFromPoint(x, y); return !!t && (t === el || el.contains(t)); };
      if (getComputedStyle(el).pointerEvents === 'none') continue;
      if (!own(cx, cy)) { const t = document.elementFromPoint(cx, cy); out.covered.push(`${name(el)} bị ${t ? name(t) : '?'} đè`); continue; }
      const grow = (dx: number, dy: number, from: number) => { let k = 0; while (k < 48 && own(cx + dx * (from + (k + 1) / 2), cy + dy * (from + (k + 1) / 2))) k++; return k / 2; };
      const w = r.width + grow(-1, 0, r.width / 2) + grow(1, 0, r.width / 2), h = r.height + grow(0, -1, r.height / 2) + grow(0, 1, r.height / 2);
      if (w < 43.5 || h < 43.5) out.small.push(`${name(el)} ${Math.round(w)}×${Math.round(h)}`);
    }
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.textContent ?? '').trim(), host = n.parentElement!;
      if (!text || !shown(host)) continue;
      const hb = host.getBoundingClientRect();
      if ((hb.width <= 1.5 && hb.height <= 1.5) || host.closest(".g-sr-only, .sr-only")) continue;                                                       // chữ chỉ cho trình đọc màn hình (sr-only): cố ý ẩn
      const range = document.createRange(); range.selectNodeContents(n);
      const rects = Array.from(range.getClientRects()); if (!rects.length) continue;
      for (let e: HTMLElement | null = host; e && e !== document.body; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (/(auto|scroll)/.test(cs.overflowY + cs.overflowX)) break;                                       // khuất vì cuộn: bình thường
        if (cs.textOverflow === 'ellipsis' || (cs.getPropertyValue('-webkit-line-clamp') || 'none') !== 'none') break;
        if (!/(hidden|clip)/.test(cs.overflowX + cs.overflowY)) continue;
        const b = e.getBoundingClientRect();
        // khung chữ cao hơn nét chữ vài px → chỉ tính khi mất > 3 px
        if (rects.some((r) => r.bottom > b.bottom + 3 || r.top < b.top - 3 || r.right > b.right + 2 || r.left < b.left - 2)) { out.clipped.push(`"${text.slice(0, 40)}" trong ${name(e)}`); break; }
      }
    }
    return out;
  }, root);
}

/** Không lòi, không đè, không cắt, đủ 44 px, trang không cuộn ngang. */
export async function expectCleanLayout(page: Page, where: string, root = '.g-ui') {
  const r = await inspectLayout(page, root);
  expect.soft(r.outside, `${where}: lòi khỏi màn`).toEqual([]);
  expect.soft(r.covered, `${where}: bị đè`).toEqual([]);
  expect.soft(r.small, `${where}: vùng chạm < 44`).toEqual([]);
  expect.soft(r.clipped, `${where}: chữ bị cắt`).toEqual([]);
  expect.soft(r.hscroll, `${where}: trang cuộn ngang`).toBe(false);
}

/** Hai phần tử (đang hiện) có chồng nhau quá `slack` px không. */
export async function overlaps(page: Page, a: string, b: string, slack = 1): Promise<boolean> {
  const [x, y] = [await page.locator(a).first().boundingBox(), await page.locator(b).first().boundingBox()];
  if (!x || !y) return false;
  return Math.min(x.x + x.width, y.x + y.width) - Math.max(x.x, y.x) > slack && Math.min(x.y + x.height, y.y + y.height) - Math.max(x.y, y.y) > slack;
}
