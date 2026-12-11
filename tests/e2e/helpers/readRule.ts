import type { Page } from '@playwright/test';

/**
 * Luật đọc chung (src/game/readGate.ts): hiện đủ chữ → 500 ms bỏ mọi cú bấm → hiện "Tiếp" → một lần bấm mới mới qua câu.
 * Spec nào dùng chuột/phím thật để qua thoại nên đi qua đây: chờ "Tiếp" (đã hết 500 ms) rồi mới bấm.
 */
export const READ_NEXT = '[data-testid="read-next"], .g-thought-pop .next:not(:empty)';

/** Chờ khung đọc hiện hiện "Tiếp" (đã hết nhịp chờ), tối đa `timeout` ms. */
export async function waitReadNext(page: Page, timeout = 20_000): Promise<void> {
  await page.waitForFunction((sel) => !!document.querySelector(sel) && ((document.querySelector(sel) as HTMLElement).textContent ?? '').includes('Tiếp'), READ_NEXT, { timeout });
}

/** Qua đúng một khung: chờ "Tiếp" rồi bấm bằng `act` (chuột, chạm hoặc phím). */
export async function passFrame(page: Page, act: () => Promise<unknown>, timeout = 20_000): Promise<void> {
  await waitReadNext(page, timeout);
  await act();
}
