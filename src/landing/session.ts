/** Việc chọn cách chơi ở landing: chơi thử, đăng xuất, đăng nhập thành công. */
import { callAuth } from '../account/api';
import { readIdentity, writeIdentity, type Identity } from '../account/identity';
import { flushStored } from '../analytics/tracker';
import { GAME_CONFIG } from '../config/game';
import { count } from './counters';

export const PLAY_URL = '/?play=1';

/** Gửi nốt số đếm đang chờ của cách chơi hiện tại. Không bao giờ ném lỗi, tối đa vài giây. */
export async function flushCurrent(current: Identity | null = readIdentity()): Promise<void> {
  if (current) await flushStored(current, GAME_CONFIG.release_stage).catch(() => undefined);
}

/** Gửi nốt số đếm của người đang chơi rồi mới xóa identity (và phiên trên server nếu là tài khoản). */
export async function signOut(current: Identity | null): Promise<void> {
  await flushCurrent(current);
  if (current?.mode === 'account') await callAuth({ action: 'logout' });
  writeIdentity(null);
}

/** Chơi thử: đếm, thoát phiên tài khoản cũ nếu có, ghi cách chơi "khách". */
export async function startGuest(current: Identity | null): Promise<void> {
  count('guest_start');
  if (current?.mode === 'account') await signOut(current);
  writeIdentity({ mode: 'guest' });
  location.assign(PLAY_URL);
}

/** Máy đang có tiến trình của khách (khóa cũ `htx.save`)? */
export function hasGuestSave(): boolean {
  try { return localStorage.getItem('htx.save') !== null; } catch { return false; }
}
