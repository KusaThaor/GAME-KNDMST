/**
 * Cài đặt "Chuyển động & camera" (tốc độ di chuyển, độ nhạy xoay).
 * - Lưu RIÊNG khỏi file save (khóa `htx.motion`): landing chưa có save vẫn chọn được, và xóa tiến trình không làm mất lựa chọn dễ chóng mặt.
 * - Không có khóa / khóa hỏng = mặc định hiện hành (100% / 100%) → save cũ chơi y như trước.
 * - `effective()` = bản NHÁP (đang chỉnh trong bảng / đang thử) nếu có, không thì bản đã lưu. Cảnh đọc `effective()` mỗi khung hình
 *   nên kéo thanh hoặc đang thử có tác dụng ngay; Hủy chỉ cần bỏ bản nháp.
 * - Hệ số chỉ nhân MỘT lần ở mỗi đường: đi bộ (`speedScale`), xoay ngang/dọc (`lookScale`). Zoom, tốc độ NPC dàn cảnh không đổi.
 */
export interface MotionSettings { speed: number; look: number }

export const MOTION_KEY = 'htx.motion';
export const MOTION_LIMITS = {
  speed: { min: 50, max: 125, step: 5, def: 100 },
  look: { min: 10, max: 150, step: 5, def: 100 },
} as const;
export type MotionField = keyof MotionSettings;

export const MOTION_DEFAULT: MotionSettings = { speed: MOTION_LIMITS.speed.def, look: MOTION_LIMITS.look.def };
/** "Chuyển động nhẹ": đi chậm hơn một chút, xoay êm hơn — cho người dễ chóng mặt. */
export const MOTION_GENTLE: MotionSettings = { speed: 75, look: 50 };

export function clampField(field: MotionField, v: number): number {
  const l = MOTION_LIMITS[field];
  if (!Number.isFinite(v)) return l.def;
  const snapped = Math.round(v / l.step) * l.step;
  return Math.min(l.max, Math.max(l.min, snapped));
}

export function sanitizeMotion(raw: unknown): MotionSettings {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return { speed: clampField('speed', typeof o.speed === 'number' ? o.speed : NaN), look: clampField('look', typeof o.look === 'number' ? o.look : NaN) };
}

export type MotionPreset = 'default' | 'gentle' | 'custom';
export function presetOf(m: MotionSettings): MotionPreset {
  if (m.speed === MOTION_DEFAULT.speed && m.look === MOTION_DEFAULT.look) return 'default';
  if (m.speed === MOTION_GENTLE.speed && m.look === MOTION_GENTLE.look) return 'gentle';
  return 'custom';
}

export function stepField(m: MotionSettings, field: MotionField, dir: 1 | -1): MotionSettings {
  return { ...m, [field]: clampField(field, m[field] + dir * MOTION_LIMITS[field].step) };
}

interface Kv { getItem(k: string): string | null; setItem(k: string, v: string): void }
const kv = (): Kv | null => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

export function readMotion(store: Kv | null = kv()): MotionSettings {
  try {
    const raw = store?.getItem(MOTION_KEY);
    return raw ? sanitizeMotion(JSON.parse(raw)) : { ...MOTION_DEFAULT };
  } catch { return { ...MOTION_DEFAULT }; }
}
export function writeMotion(m: MotionSettings, store: Kv | null = kv()): void {
  try { store?.setItem(MOTION_KEY, JSON.stringify(sanitizeMotion(m))); } catch { /* bộ nhớ đầy / bị chặn: vẫn dùng được trong phiên */ }
}

let saved: MotionSettings | null = null;
let draft: MotionSettings | null = null;

export function savedMotion(): MotionSettings { return (saved ??= readMotion()); }
export function effectiveMotion(): MotionSettings { return draft ?? savedMotion(); }
export function draftMotion(): MotionSettings | null { return draft; }
export function setDraftMotion(m: MotionSettings | null): void { draft = m ? sanitizeMotion(m) : null; }
export function commitMotion(m: MotionSettings): MotionSettings {
  saved = sanitizeMotion(m); draft = null; writeMotion(saved); return saved;
}
/** Chỉ cho test: đọc lại từ bộ nhớ. */
export function resetMotionCache(): void { saved = null; draft = null; }

/** Hệ số nhân tốc độ đi/chạy (1 = như hiện hành). Đi và chạy cùng hệ số nên giữ nguyên tỷ lệ. */
export const speedScale = (): number => effectiveMotion().speed / 100;
/** Độ cong của vùng dưới 100%: >1 = kéo thanh xuống thì chậm nhanh hơn tỷ lệ thẳng (25% ≈ 0,16 lần; 50% ≈ 0,41 lần). */
export const LOOK_CURVE_BELOW_DEFAULT = 1.3;
/** Hệ số nhân độ nhạy xoay ngang/dọc (không áp cho zoom). 100% = 1; trên 100% tỷ lệ thẳng, dưới 100% theo đường cong. */
export const lookScale = (): number => {
  const v = effectiveMotion().look / 100;
  return v < 1 ? v ** LOOK_CURVE_BELOW_DEFAULT : v;
};
