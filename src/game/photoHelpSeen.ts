import { PHOTO_MODE_CONFIG } from '../config/photoMode';

/** Đã tự mở bảng Hướng dẫn máy ảnh cho trình duyệt này chưa (theo mẫu a2hs.ts). Bị chặn lưu thì coi như chưa. */
export function photoHelpSeen(): boolean {
  try { return localStorage.getItem(PHOTO_MODE_CONFIG.help_seen_key) === '1'; } catch { return false; }
}

export function photoHelpRemember(): void {
  try { localStorage.setItem(PHOTO_MODE_CONFIG.help_seen_key, '1'); } catch { /* bị chặn lưu: lần sau tự mở lại, không sao */ }
}

/**
 * Lần đầu mở máy trên trình duyệt này: gọi `open()` (mở bảng Hướng dẫn) rồi ghi cờ ngay, nên không bao giờ tự mở lần hai.
 * Trả về true nếu vừa tự mở. Đang tạm ẩn Hướng dẫn thì không mở và không ghi cờ.
 */
export function autoOpenPhotoHelp(open: () => void, enabled = PHOTO_MODE_CONFIG.help_enabled): boolean {
  if (!enabled || photoHelpSeen()) return false;
  open();
  photoHelpRemember();
  return true;
}
