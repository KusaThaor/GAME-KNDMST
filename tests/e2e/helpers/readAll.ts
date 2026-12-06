import type { Page } from '@playwright/test';

/** Cuộn vùng cuộn duy nhất của hộp đang mở tới cuối (để hiện các ô tick). */
export async function readToEnd(page: Page): Promise<void> {
  await page.locator('dialog[open] .modal-scroll').evaluate((e) => { e.scrollTop = e.scrollHeight; });
  await page.waitForTimeout(50);
}
