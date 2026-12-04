/** Bạn đứng gần lúc chụp ảnh: ai được tính, tạo dáng nào, mặt nào. Logic thuần — cảnh chỉ việc áp vào nhân vật. */
import type { Motion } from '../actors/character/animate';
import type { Expression } from '../actors/character/build';
import { PHOTO_POSES, type PhotoFaceId, type PhotoFriendPoseId } from '../config/photoMode';

/** "Hưởng ứng": luân phiên theo thứ tự để hai người cạnh nhau không đứng y hệt nhau. */
const CHEER: readonly Motion[] = ['pose_peace', 'pose_wave', 'cool'];
const seated = (motion: string) => motion === 'sit' || motion === 'sit_ground';

export function isFriendNear(dx: number, dy: number, dz: number, radius: number): boolean {
  return Math.abs(dy) < 1.2 && dx * dx + dz * dz <= radius * radius;
}

/** Dáng cho một người bạn; null = không đụng vào (chọn "để nguyên", hoặc đang ngồi — đứng dậy sẽ xuyên bàn ghế). */
export function friendMotion(choice: PhotoFriendPoseId, index: number, current: string): Motion | null {
  if (choice === 'keep' || seated(current)) return null;
  if (choice === 'auto') return CHEER[index % CHEER.length];
  return PHOTO_POSES.find((p) => p.id === choice)?.motion ?? 'idle';
}

/** Mặt cho một người bạn; null = đi theo dáng. */
export function friendExpression(choice: PhotoFaceId, motion: string): Expression | null {
  if (choice !== 'auto') return choice;
  return motion === 'sit' ? 'happy' : null;           // người đang ngồi không đổi dáng được thì ít nhất cũng cười
}
