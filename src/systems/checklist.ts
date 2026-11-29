/**
 * Bảng "Việc nhỏ trước giờ tan trường" — logic thuần (không DOM, không Three.js).
 * Bản lưu: `save.checklist[pageId] = { zones, photos, found, main, all_done }` (trường mới, bản lưu cũ thiếu thì coi như chưa
 * làm gì; không đổi SAVE_VERSION — cùng cách `discovery` đã thêm).
 */
import type { ChecklistItemDef } from '../config/checklist';
import type { SaveState } from '../core/save';

export interface ChecklistProgress {
  /** Khu đã ghé trong Trang (không trùng). */
  zones: string[];
  photos: number;
  /** Số món Góc khám phá tìm LẦN ĐẦU trong Trang này. */
  found: number;
  main: boolean;
  /** Đã báo "xong hết" chưa (chỉ báo một lần). */
  all_done: boolean;
}

/** Điều kiện của Trang lúc vào: để hạ/ẩn việc không làm được. */
export interface ChecklistContext {
  /** Số khu đang mở trong Trang. */
  zonesAvailable: number;
  /** Số món Góc khám phá còn tìm được trong Trang (đã mở + chưa tìm) cộng số đã tìm trong Trang. 0 = ẩn việc tìm món. */
  discoveryAvailable: number;
}

export interface ChecklistItemView { id: string; label: string; have: number; need: number; done: boolean }
export interface ChecklistView { items: ChecklistItemView[]; done: number; total: number }

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

/** Đọc (và sửa nếu hỏng) tiến độ của một Trang. Luôn trả về đúng đối tượng nằm trong `save`. */
export function checklistRecord(save: SaveState, pageId: string): ChecklistProgress {
  const all = (save.checklist && typeof save.checklist === 'object' ? save.checklist : {}) as Record<string, Partial<ChecklistProgress>>;
  const raw = all[pageId];
  // Sửa TẠI CHỖ (giữ nguyên đối tượng) để chỗ đang cầm tham chiếu vẫn ghi đúng vào bản lưu.
  const rec = (raw && typeof raw === 'object' ? raw : {}) as ChecklistProgress;
  rec.zones = Array.isArray(raw?.zones) ? [...new Set(raw.zones.filter((z): z is string => typeof z === 'string'))] : [];
  rec.photos = num(raw?.photos);
  rec.found = num(raw?.found);
  rec.main = raw?.main === true;
  rec.all_done = raw?.all_done === true;
  all[pageId] = rec;
  save.checklist = all as Record<string, ChecklistProgress>;
  return rec;
}

function have(def: ChecklistItemDef, p: ChecklistProgress): number {
  switch (def.kind) {
    case 'main_done': return p.main ? 1 : 0;
    case 'zones': return p.zones.length;
    case 'free_photo': return p.photos;
    case 'discovery': return p.found;
  }
}

/** Số cần thật của một việc trong Trang này; 0 = ẩn việc. */
export function effectiveNeed(def: ChecklistItemDef, ctx: ChecklistContext): number {
  if (def.kind === 'zones') { const n = Math.min(def.need, ctx.zonesAvailable); return n >= 2 ? n : 0; }
  if (def.kind === 'discovery') return Math.min(def.need, Math.max(0, ctx.discoveryAvailable));
  return Math.max(1, def.need);
}

export function checklistView(defs: readonly ChecklistItemDef[], p: ChecklistProgress, ctx: ChecklistContext): ChecklistView {
  const items: ChecklistItemView[] = [];
  for (const def of defs) {
    const need = effectiveNeed(def, ctx);
    if (!need) continue;
    const h = Math.min(have(def, p), need);
    items.push({ id: def.id, label: def.label.replaceAll('{need}', String(need)), have: h, need, done: h >= need });
  }
  return { items, done: items.filter((i) => i.done).length, total: items.length };
}

export type ChecklistSignal =
  | { type: 'zone'; zone_id: string }
  | { type: 'photo' }
  | { type: 'found' }
  | { type: 'main' };

/** Ghi một tín hiệu vào tiến độ. Trả về true nếu tiến độ đổi. */
export function applySignal(p: ChecklistProgress, s: ChecklistSignal): boolean {
  switch (s.type) {
    case 'zone': if (p.zones.includes(s.zone_id)) return false; p.zones.push(s.zone_id); return true;
    case 'photo': p.photos += 1; return true;
    case 'found': p.found += 1; return true;
    case 'main': if (p.main) return false; p.main = true; return true;
  }
}

/** Việc vừa chuyển sang xong giữa hai lần xem. */
export function newlyDone(before: ChecklistView, after: ChecklistView): ChecklistItemView[] {
  const was = new Set(before.items.filter((i) => i.done).map((i) => i.id));
  return after.items.filter((i) => i.done && !was.has(i.id));
}
