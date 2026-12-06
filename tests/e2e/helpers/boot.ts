/**
 * Vào game sau khi bỏ hộp đồng ý trong game (đồng ý nay nằm ở trang giới thiệu, lúc đăng ký).
 * Hộp đó từng là "lần chạm đầu" của người chơi (chuyển giao diện sang chế độ cảm ứng, xin toàn màn hình) và là mốc "game đã dựng xong".
 */
import type { Page } from '@playwright/test';

/** Đợi game dựng xong (giao diện đã sẵn sàng). */
export async function gameBooted(page: Page, timeout = 60_000) {
  await page.waitForFunction(() => window.__game !== undefined && window.__game.ready() === true, null, { timeout });
}

/**
 * Lần chạm tay đầu tiên vào cảnh 3D (giữa màn, lệch phải-dưới như `backToTouch` của các spec mobile):
 * đổi giao diện sang chế độ cảm ứng và là cú chạm đầu để xin toàn màn hình (`?fullscreen=1`).
 * KHÔNG chạm mép trên: cú chạm đổi HUD sang bố cục cảm ứng ngay giữa pointerdown và click, nút ví "Tiệm Ký Ức"
 * (rộng hơn từ khi hiện số Tem) dời tới đúng chỗ ngón tay → click mở Tiệm.
 */
export async function firstTouch(page: Page, timeout = 60_000, at: 'scene' | 'top' = 'scene') {
  await gameBooted(page, timeout);
  const vp = page.viewportSize()!;
  // `top`: mép trên giữa màn, cho ca đang ở giữa một bước Ngày mà cú chạm vào cảnh làm lệch (vd. hẹn giờ chụp ở mobile_v3_touch).
  if (at === 'top') await page.touchscreen.tap(Math.round(vp.width / 2), 6);
  else await page.touchscreen.tap(Math.round(vp.width * 0.55), Math.round(vp.height * 0.55));
}
