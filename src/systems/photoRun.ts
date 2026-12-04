/**
 * Chọn chỗ cho chân máy (hàm thuần; va chạm, độ cao… do bên gọi cấp qua `isFree`):
 * - `findStandSpot`: chỗ đứng trước ống kính, ưu tiên chính giữa rồi lệch nhẹ trái/phải, luôn nằm trong ảnh.
 * - `chooseRunSpot`: chỗ nhân vật xuất phát để tự chạy về chỗ đứng — luôn có đường đi (walkField), ưu tiên đường ngắn nhất
 *   và không chắn ống kính.
 */
import type { MoveIntent } from '../actors/player/controller';
import { findStepOut } from './photoRig';
import { walkField, type WalkField } from './walkField';

type Pt = { x: number; z: number };

export interface StandSpotOptions {
  distances: readonly number[];
  /** Góc lệch thử lần lượt (độ, dương = sang phải); phần tử đầu nên là 0. */
  turns_deg: readonly number[];
  minDistance: number;
  isFree(x: number, z: number): boolean;
  /** Người đứng ở (x, z) có nằm trong ảnh không. */
  inFrame(x: number, z: number): boolean;
}

/**
 * Chỗ đứng trống, nằm trong khung. Thử các khoảng cách ở chính giữa trước, rồi mới lệch trái/phải.
 * Không chỗ nào nằm trong khung (vd. đang ngắm xuống đất) → chỗ trống chính giữa; null chỉ khi không có chỗ trống nào.
 */
export function findStandSpot(here: Pt, yaw: number, o: StandSpotOptions): Pt | null {
  for (const turn of o.turns_deg) {
    const a = yaw - (turn * Math.PI) / 180;
    for (const d of o.distances) {
      if (d < o.minDistance) continue;
      const x = here.x - Math.sin(a) * d, z = here.z - Math.cos(a) * d;
      if (o.isFree(x, z) && o.inFrame(x, z)) return { x, z };
    }
  }
  return findStepOut(here, yaw, o.distances, o.isFree, o.minDistance);
}

export interface RunSpotOptions {
  aside: readonly { turn_deg: number; dist: number }[];
  /** Đi lại không quá bấy nhiêu mét; bán kính loang thật = min(`walkRadius`, chỗ đứng→máy + chỗ cạnh máy xa nhất + `margin`). */
  walkRadius: number;
  margin: number;
  cell: number;
  fallbackFromStand: number;
  fallbackFromTripod: number;
  isFree(x: number, z: number): boolean;
  inFrame(x: number, z: number): boolean;
}

export interface RunSpot extends Pt {
  /** Quãng đường đi bộ về chỗ đứng (m). */
  distance: number;
  kind: 'aside' | 'nearest';
  /** Trường đường đi loang từ chỗ đứng, để dẫn hướng lúc chạy về (guideHome). */
  field: WalkField;
}

/**
 * Chỗ xuất phát: trong `aside` lấy chỗ có đường về ngắn nhất; không có thì ô tới được gần máy nhất mà cách chỗ đứng đủ xa.
 * Chỗ nằm trong khung ảnh chỉ được chọn khi không còn lựa chọn nào khác. null = không đi tới đâu được.
 */
export function chooseRunSpot(stand: Pt, tripod: Pt, yaw: number, o: RunSpotOptions): RunSpot | null {
  const farthest = Math.max(0, ...o.aside.map((c) => c.dist));
  const radius = Math.min(o.walkRadius, Math.hypot(stand.x - tripod.x, stand.z - tripod.z) + farthest + o.margin);
  const field = walkField(stand, { radius, cell: o.cell, isFree: o.isFree });
  const snap = (v: number, c: number) => c + Math.round((v - c) / o.cell) * o.cell;     // tâm ô lưới (chỗ chắc chắn trống)

  let best: (Omit<RunSpot, 'field'> & { rank: number }) | null = null;
  for (const c of o.aside) {
    const a = yaw - (c.turn_deg * Math.PI) / 180;
    const x = snap(tripod.x - Math.sin(a) * c.dist, stand.x), z = snap(tripod.z - Math.cos(a) * c.dist, stand.z);
    const d = field.distance(x, z);
    if (d === null) continue;
    const rank = o.inFrame(x, z) ? 1 : 0;
    if (!best || rank < best.rank || (rank === best.rank && d < best.distance)) best = { x, z, distance: d, kind: 'aside', rank };
  }
  if (best) return { x: best.x, z: best.z, distance: best.distance, kind: best.kind, field };

  let nearest: (Omit<RunSpot, 'field'> & { rank: number; key: number }) | null = null;
  for (const cell of field.cells()) {
    if (Math.hypot(cell.x - stand.x, cell.z - stand.z) < o.fallbackFromStand) continue;
    const toTripod = Math.hypot(cell.x - tripod.x, cell.z - tripod.z);
    if (toTripod < o.fallbackFromTripod) continue;
    const rank = o.inFrame(cell.x, cell.z) ? 1 : 0;
    if (!nearest || rank < nearest.rank || (rank === nearest.rank && toTripod < nearest.key)) {
      nearest = { x: cell.x, z: cell.z, distance: cell.distance, kind: 'nearest', rank, key: toTripod };
    }
  }
  return nearest ? { x: nearest.x, z: nearest.z, distance: nearest.distance, kind: nearest.kind, field } : null;
}

/** Kiểm đoạn thẳng có đi lọt không, lấy mẫu mỗi bấy nhiêu mét. */
const LINE_STEP = 0.1;

/**
 * Dẫn hướng lúc chạy về chỗ đã canh: người chơi đang đi VỀ PHÍA đó (lệch không quá `coneDeg` so với chỗ đứng hoặc với đường đi vòng)
 * thì trả góc yaw để đi "tới" theo đường lách bàn ghế; đi hướng khác hoặc không có đường → null, không can thiệp.
 * Quy ước hướng trùng PlayerController: tới = (-sin yaw, -cos yaw).
 */
export function guideHome(move: MoveIntent, cameraYaw: number, at: Pt, home: Pt, field: WalkField, isFree: (x: number, z: number) => boolean, coneDeg: number): number | null {
  if (!move.forward && !move.strafe) return null;
  const path = field.path(at.x, at.z);
  if (!path) return null;
  const clear = (p: Pt) => {
    const d = Math.hypot(p.x - at.x, p.z - at.z), steps = Math.ceil(d / LINE_STEP);
    for (let i = 1; i <= steps; i++) if (!isFree(at.x + ((p.x - at.x) * i) / steps, at.z + ((p.z - at.z) * i) / steps)) return false;
    return true;
  };
  // điểm xa nhất trên đường còn đi thẳng tới được; sát vật cản quá thì theo từng ô
  let target = path[Math.min(2, path.length - 1)];
  for (let i = path.length - 1; i > 2; i--) if (clear(path[i])) { target = path[i]; break; }
  const fx = -Math.sin(cameraYaw), fz = -Math.cos(cameraYaw);
  const wx = fx * move.forward - fz * move.strafe, wz = fz * move.forward + fx * move.strafe;
  const min = Math.cos((coneDeg * Math.PI) / 180) * Math.hypot(wx, wz);
  const towards = (p: Pt) => {
    const dx = p.x - at.x, dz = p.z - at.z, d = Math.hypot(dx, dz);
    return d > 1e-6 && (wx * dx + wz * dz) / d >= min;
  };
  return towards(target) || towards(home) ? Math.atan2(-(target.x - at.x), -(target.z - at.z)) : null;
}
