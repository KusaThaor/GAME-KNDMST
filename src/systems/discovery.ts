/**
 * Góc khám phá sân trường — logic thuần (không Three.js, không DOM): món nào đã mở theo Trang, ghi món đã tìm vào bản lưu.
 * Bản lưu: `save.discovery = { found: string[], outro_done: boolean }` (trường mới, bản lưu cũ thiếu thì coi như chưa tìm món nào;
 * không đổi SAVE_VERSION — cùng cách các trường album_stickers/wallet đã thêm).
 */
import type { DiscoveryDef } from '../content/discoveries';
import type { SaveState } from '../core/save';

export interface DiscoveryRecord { found: string[]; outro_done: boolean }

/** Đọc (và sửa nếu hỏng) phần Góc khám phá trong bản lưu. Luôn trả về đúng đối tượng nằm trong `save`. */
export function discoveryRecord(save: SaveState): DiscoveryRecord {
  const raw = save.discovery as Partial<DiscoveryRecord> | undefined;
  const found = Array.isArray(raw?.found) ? [...new Set(raw.found.filter((x): x is string => typeof x === 'string'))] : [];
  const rec: DiscoveryRecord = { found, outro_done: raw?.outro_done === true };
  save.discovery = rec;
  return rec;
}

export interface UnlockContext {
  /** Thứ tự Trang của bản phát hành (idx.releaseDays). */
  order: readonly string[];
  /** Trang đang chơi. */
  dayId: string;
  /** Đã xong chuỗi Main của Trang đang chơi chưa (engine.phase là 'end_prompt' hoặc 'free_after_main'). */
  mainDone: boolean;
}

/** Món đã mở ở Trang đang chơi chưa. Trang không nằm trong thứ tự phát hành → không mở gì (an toàn). */
export function isUnlocked(def: DiscoveryDef, ctx: UnlockContext): boolean {
  const at = ctx.order.indexOf(ctx.dayId);
  const from = ctx.order.indexOf(def.unlock.page);
  if (at < 0 || from < 0) return false;
  if (at > from) return true;
  if (at < from) return false;
  return !def.unlock.after_main || ctx.mainDone;
}

export interface FindResult {
  /** Lần đầu tìm món này (có cộng số). */
  isNew: boolean;
  count: number;
  total: number;
  /** Đã tìm đủ mà câu kết chưa từng hiện → cần hiện câu kết (hiện xong gọi `markOutroShown`). */
  outro: boolean;
}

/** Ghi một món vào bản lưu. Gọi lại với món đã tìm: không cộng số. */
export function markFound(save: SaveState, defs: readonly DiscoveryDef[], id: string): FindResult {
  const rec = discoveryRecord(save);
  const isNew = defs.some((d) => d.id === id) && !rec.found.includes(id);
  if (isNew) rec.found.push(id);
  const count = defs.filter((d) => rec.found.includes(d.id)).length;
  const total = defs.length;
  return { isNew, count, total, outro: count === total && total > 0 && !rec.outro_done };
}

/** Câu kết đã hiện — không bao giờ hiện lại trong bản lưu này. */
export function markOutroShown(save: SaveState): void { discoveryRecord(save).outro_done = true; }

export function foundCount(save: SaveState, defs: readonly DiscoveryDef[]): number {
  const found = Array.isArray(save.discovery?.found) ? save.discovery.found : [];
  return defs.filter((d) => found.includes(d.id)).length;
}
