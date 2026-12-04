/**
 * Chọn chỗ cho chân máy (hàm thuần; va chạm, độ cao… do bên gọi cấp qua `isFree`):
 * - `findStandSpot`: chỗ đứng trước ống kính, ưu tiên chính giữa rồi lệch nhẹ trái/phải, luôn nằm trong ảnh.
 * - `chooseRunSpot`: chỗ nhân vật xuất phát để tự chạy về chỗ đứng — luôn có đường đi (walkField), ưu tiên đường ngắn nhất
 *   và không chắn ống kính.
 */
import { findStepOut } from './photoRig';
import { walkField } from './walkField';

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

  let best: (RunSpot & { rank: number }) | null = null;
  for (const c of o.aside) {
    const a = yaw - (c.turn_deg * Math.PI) / 180;
    const x = snap(tripod.x - Math.sin(a) * c.dist, stand.x), z = snap(tripod.z - Math.cos(a) * c.dist, stand.z);
    const d = field.distance(x, z);
    if (d === null) continue;
    const rank = o.inFrame(x, z) ? 1 : 0;
    if (!best || rank < best.rank || (rank === best.rank && d < best.distance)) best = { x, z, distance: d, kind: 'aside', rank };
  }
  if (best) return strip(best);

  let nearest: (RunSpot & { rank: number; key: number }) | null = null;
  for (const cell of field.cells()) {
    if (Math.hypot(cell.x - stand.x, cell.z - stand.z) < o.fallbackFromStand) continue;
    const toTripod = Math.hypot(cell.x - tripod.x, cell.z - tripod.z);
    if (toTripod < o.fallbackFromTripod) continue;
    const rank = o.inFrame(cell.x, cell.z) ? 1 : 0;
    if (!nearest || rank < nearest.rank || (rank === nearest.rank && toTripod < nearest.key)) {
      nearest = { x: cell.x, z: cell.z, distance: cell.distance, kind: 'nearest', rank, key: toTripod };
    }
  }
  return nearest ? strip(nearest) : null;
}

const strip = ({ x, z, distance, kind }: RunSpot): RunSpot => ({ x, z, distance, kind });
