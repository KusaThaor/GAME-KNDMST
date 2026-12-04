/**
 * Hình học thuần cho máy ảnh tự do. Quy ước yaw/pitch trùng CameraManager: nhìn theo (-sin yaw, -cos yaw),
 * pitch DƯƠNG = nhìn xuống — nhờ vậy dùng thẳng yaw này làm hướng "đi tới" của PlayerController.
 */
export type Vec3 = [number, number, number];

export function lookTarget(from: Vec3, yaw: number, pitch: number): Vec3 {
  const flat = Math.cos(pitch);
  return [from[0] - Math.sin(yaw) * flat, from[1] - Math.sin(pitch), from[2] - Math.cos(yaw) * flat];
}

export interface Anchor { x: number; z: number; radius: number; /** Vùng đệm: không bước vào gần chân máy hơn mức này. */ min_radius?: number }

/** Khoảng cách từ điểm c tới đoạn thẳng a→b trên mặt đất. */
function distanceToStep(a: { x: number; z: number }, b: { x: number; z: number }, c: { x: number; z: number }): number {
  const dx = b.x - a.x, dz = b.z - a.z;
  const len = dx * dx + dz * dz;
  const t = len > 0 ? Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / len)) : 0;
  return Math.hypot(a.x + dx * t - c.x, a.z + dz * t - c.z);
}

/**
 * Giữ người chơi trong vành quanh chân máy.
 * - Ngoài `radius`: bước làm ra xa thêm thì bỏ.
 * - Trong `min_radius`: bước vào sâu thì TRƯỢT theo mép vùng đệm; bước dài đâm xuyên qua thì đứng yên.
 *   Nếu đã bị đặt sẵn bên trong thì chỉ cho đi ra, không cho vào sâu hơn.
 */
export function keepWithin(prev: { x: number; z: number }, next: { x: number; z: number }, a: Anchor): { x: number; z: number } {
  const d = Math.hypot(next.x - a.x, next.z - a.z);
  const before = Math.hypot(prev.x - a.x, prev.z - a.z);
  if (d > a.radius && d > before) return prev;
  const edge = Math.min(a.min_radius ?? 0, before);
  if (edge <= 0 || distanceToStep(prev, next, a) >= edge - 1e-9) return next;
  const crossing = (next.x - a.x) * (prev.x - a.x) + (next.z - a.z) * (prev.z - a.z) <= 0;
  if (crossing || d < 1e-6) return prev;
  if (d >= edge) return distanceToStep(prev, next, a) >= edge - 0.12 ? next : prev;   // chỉ sượt qua mép
  return { x: a.x + ((next.x - a.x) / d) * edge, z: a.z + ((next.z - a.z) / d) * edge };
}

/** Tâm đầu cao bằng bấy nhiêu phần chiều cao nhân vật (đầu chibi to). */
const HEAD_CENTER = 0.8;

/** Camera ở quá gần đầu → mặt cắt gần sẽ cắt xuyên mặt/tóc. `feet` = vị trí gốc (dưới chân) của nhân vật. */
export function headTooClose(camera: Vec3, feet: Vec3, height: number, min: number): boolean {
  return Math.hypot(camera[0] - feet[0], camera[1] - (feet[1] + height * HEAD_CENTER), camera[2] - feet[2]) < min;
}

/** Chỗ trống đầu tiên cạnh chân máy; `turn_deg` là góc lệch khỏi hướng ống kính (dương = sang phải). */
export function findAsideSpot(from: { x: number; z: number }, yaw: number, candidates: readonly { turn_deg: number; dist: number }[], isFree: (x: number, z: number) => boolean): { x: number; z: number } | null {
  for (const c of candidates) {
    const a = yaw - (c.turn_deg * Math.PI) / 180;
    const x = from.x - Math.sin(a) * c.dist, z = from.z - Math.cos(a) * c.dist;
    if (isFree(x, z)) return { x, z };
  }
  return null;
}

/** Điểm `p` có nằm trong khung ảnh của máy đặt ở `eye` không (`fov` = góc nhìn dọc của bức ảnh, độ). Không xét bị che. */
export function pointInFrame(eye: Vec3, yaw: number, pitch: number, fov: number, aspect: number, p: Vec3): boolean {
  const dx = p[0] - eye[0], dy = p[1] - eye[1], dz = p[2] - eye[2];
  const flat = -Math.sin(yaw) * dx - Math.cos(yaw) * dz;                    // đi tới theo mặt đất
  const depth = flat * Math.cos(pitch) - dy * Math.sin(pitch);
  if (depth <= 0.1) return false;
  const up = flat * Math.sin(pitch) + dy * Math.cos(pitch);
  const right = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
  const half = depth * Math.tan((fov * Math.PI) / 360);
  return Math.abs(up) <= half && Math.abs(right) <= half * aspect;
}

/** Đầu và ngực cùng nằm trong ảnh thì coi là đã vào khung (chân bị cắt là chuyện bình thường). `feet` = chỗ chân. */
export function bodyInFrame(eye: Vec3, yaw: number, pitch: number, fov: number, aspect: number, feet: Vec3, height: number): boolean {
  return [HEAD_CENTER, 0.5].every((k) => pointInFrame(eye, yaw, pitch, fov, aspect, [feet[0], feet[1] + height * k, feet[2]]));
}

/** Chỗ trống xa nhất (theo thứ tự `distances`) ngay trước ống kính; không bao giờ gần hơn `minDistance`. */
export function findStepOut(from: { x: number; z: number }, yaw: number, distances: readonly number[], isFree: (x: number, z: number) => boolean, minDistance = 0): { x: number; z: number } | null {
  for (const d of distances) {
    if (d < minDistance) continue;
    const x = from.x - Math.sin(yaw) * d, z = from.z - Math.cos(yaw) * d;
    if (isFree(x, z)) return { x, z };
  }
  return null;
}
