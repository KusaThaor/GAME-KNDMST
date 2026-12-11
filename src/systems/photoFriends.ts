/** Bạn đứng gần lúc chụp ảnh: ai được tính, tạo dáng nào, mặt nào. Logic thuần — cảnh chỉ việc áp vào nhân vật. */
import type { Motion } from '../actors/character/animate';
import type { Expression } from '../actors/character/build';
import { PHOTO_POSES, type PhotoFaceId, type PhotoFriendPoseId } from '../config/photoMode';

/** "Hưởng ứng": luân phiên theo thứ tự để hai người cạnh nhau không đứng y hệt nhau. */
const CHEER: readonly Motion[] = ['pose_peace', 'pose_wave', 'cool', 'think', 'cheer'];
/** Dáng giơ tay/dạng chân rộng: đứng sát bạn khác thì tay hoặc chân sẽ xuyên người bên cạnh. */
const WIDE: Partial<Record<Motion, Motion>> = { pose_wave: 'pose_peace', cheer: 'pose_peace', pose_tada: 'pose_peace', cool: 'think' };
/** Hai bạn gần hơn mức này (m, trên mặt đất) thì không dùng dáng tay rộng. */
export const FRIEND_CROWD_M = 0.95;
/** Hai bạn gần hơn mức này thì đẩy ra cho bằng mức này. */
export const FRIEND_MIN_GAP_M = 0.6;
/** Mỗi bạn bị đẩy tối đa bấy nhiêu mét (đẩy xa hơn dễ chui vào bàn ghế/tường). */
export const FRIEND_MAX_SHIFT_M = 0.45;

/** Lựa chọn dáng/mặt cho một nhóm bạn: mặc định chung, thêm riêng từng người (theo mã nhân vật) và người đang chọn. */
export interface FriendsSetting {
  group?: boolean;
  pose: PhotoFriendPoseId;
  face: PhotoFaceId;
  by?: Readonly<Record<string, { pose?: PhotoFriendPoseId; face?: PhotoFaceId }>>;
  selected?: string | null;
}

export type FriendBy = NonNullable<FriendsSetting['by']>;

/** Dáng và mặt áp cho đúng người `id`: phần riêng thắng phần chung. */
export function friendChoiceFor(f: FriendsSetting, id: string): { pose: PhotoFriendPoseId; face: PhotoFaceId } {
  const own = f.by?.[id];
  return { pose: own?.pose ?? f.pose, face: own?.face ?? f.face };
}

/** Đổi dáng/mặt của DUY NHẤT người `id`; người khác giữ nguyên. */
export function withFriendChoice(by: FriendBy, id: string, patch: { pose?: PhotoFriendPoseId; face?: PhotoFaceId }): FriendBy {
  return { ...by, [id]: { ...by[id], ...patch } };
}

/** Tên ngắn trên nhãn: từ cuối của họ tên ("Nguyễn Minh Đức" → "Đức"), tối đa 8 ký tự. */
export function shortName(full: string): string {
  const words = full.trim().split(/\s+/).filter(Boolean);
  const last = words[words.length - 1] ?? '';
  return last.length > 8 ? last.slice(0, 8) : last;
}

/** Tránh tay/chân rộng xuyên người bên cạnh: có bạn đứng sát thì đổi sang dáng gọn hơn. */
export function crowdSafeMotion(motion: Motion, nearestM: number): Motion {
  return nearestM < FRIEND_CROWD_M ? WIDE[motion] ?? motion : motion;
}

/** Khoảng cách tới người gần nhất trong `others` (m); Infinity nếu không có ai. */
export function nearestGap(at: { x: number; z: number }, others: readonly { x: number; z: number }[]): number {
  let best = Infinity;
  for (const o of others) best = Math.min(best, Math.hypot(o.x - at.x, o.z - at.z));
  return best;
}

/**
 * Đẩy các bạn đứng chồng lên nhau ra cho cách nhau ít nhất `gap`; không ai bị đẩy quá `maxShift`.
 * Trả độ dời (dx, dz) theo đúng thứ tự đầu vào. Thuần: chưa biết bàn ghế, bên gọi tự kiểm tra chỗ đứng mới.
 */
export function spreadApart(points: readonly { x: number; z: number }[], gap = FRIEND_MIN_GAP_M, maxShift = FRIEND_MAX_SHIFT_M): { dx: number; dz: number }[] {
  const out = points.map(() => ({ dx: 0, dz: 0 }));
  for (let round = 0; round < 4; round++) {
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const ax = points[i].x + out[i].dx, az = points[i].z + out[i].dz, bx = points[j].x + out[j].dx, bz = points[j].z + out[j].dz;
        const d = Math.hypot(bx - ax, bz - az);
        if (d >= gap) continue;
        // trùng hẳn chỗ: tách theo trục x, người sau sang phải
        const ux = d < 1e-4 ? 1 : (bx - ax) / d, uz = d < 1e-4 ? 0 : (bz - az) / d;
        const push = (gap - d) / 2;
        out[i].dx -= ux * push; out[i].dz -= uz * push;
        out[j].dx += ux * push; out[j].dz += uz * push;
      }
    }
  }
  return out.map((o) => {
    const len = Math.hypot(o.dx, o.dz);
    return len > maxShift ? { dx: (o.dx / len) * maxShift, dz: (o.dz / len) * maxShift } : o;
  });
}

/** Người nào bị chạm: lấy người có tâm gần điểm chạm nhất trong bán kính `maxDist` (đơn vị tùy bên gọi, vd. NDC). */
export function nearestToPoint(point: { x: number; y: number }, candidates: readonly { id: string; x: number; y: number }[], maxDist: number): string | null {
  let best: string | null = null, bestD = maxDist;
  for (const c of candidates) {
    const d = Math.hypot(c.x - point.x, c.y - point.y);
    if (d <= bestD) { best = c.id; bestD = d; }
  }
  return best;
}
const seated = (motion: string) => motion === 'sit' || motion === 'sit_ground';

export function isFriendNear(dx: number, dy: number, dz: number, radius: number): boolean {
  return Math.abs(dy) < 1.2 && dx * dx + dz * dz <= radius * radius;
}

/** Dáng cho một người bạn; null = không đụng vào (chọn "để nguyên", hoặc đang ngồi — đứng dậy sẽ xuyên bàn ghế). */
export function friendMotion(choice: PhotoFriendPoseId, index: number, current: string): Motion | null {
  if (choice === 'keep' || seated(current)) return null;
  if (choice === 'auto') return CHEER[index % CHEER.length];
  if (choice === 'tada') return 'pose_tada';
  if (choice === 'cheer') return 'cheer';
  return PHOTO_POSES.find((p) => p.id === choice)?.motion ?? 'idle';
}

/** Mặt cho một người bạn; null = đi theo dáng. */
export function friendExpression(choice: PhotoFaceId, motion: string): Expression | null {
  if (choice !== 'auto') return choice;
  return motion === 'sit' ? 'happy' : null;           // người đang ngồi không đổi dáng được thì ít nhất cũng cười
}
