/**
 * Hình học thuần cho máy ảnh tự do. Quy ước yaw/pitch trùng CameraManager: nhìn theo (-sin yaw, -cos yaw),
 * pitch DƯƠNG = nhìn xuống — nhờ vậy dùng thẳng yaw này làm hướng "đi tới" của PlayerController.
 */
export type Vec3 = [number, number, number];

export function lookTarget(from: Vec3, yaw: number, pitch: number): Vec3 {
  const flat = Math.cos(pitch);
  return [from[0] - Math.sin(yaw) * flat, from[1] - Math.sin(pitch), from[2] - Math.cos(yaw) * flat];
}

export interface Anchor { x: number; z: number; radius: number }

/** Giữ người chơi quanh chân máy: bước làm ra xa thêm khỏi vòng giới hạn thì bỏ. */
export function keepWithin(prev: { x: number; z: number }, next: { x: number; z: number }, a: Anchor): { x: number; z: number } {
  const d = Math.hypot(next.x - a.x, next.z - a.z);
  return d > a.radius && d > Math.hypot(prev.x - a.x, prev.z - a.z) ? prev : next;
}

/** Chỗ trống xa nhất (theo thứ tự `distances`) ngay trước ống kính. */
export function findStepOut(from: { x: number; z: number }, yaw: number, distances: readonly number[], isFree: (x: number, z: number) => boolean): { x: number; z: number } | null {
  for (const d of distances) {
    const x = from.x - Math.sin(yaw) * d, z = from.z - Math.cos(yaw) * d;
    if (isFree(x, z)) return { x, z };
  }
  return null;
}
