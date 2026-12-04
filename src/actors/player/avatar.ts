/**
 * Avatar = phần HÌNH của một nhân vật điều khiển được. Bộ điều khiển, camera, ảnh chụp chỉ làm việc qua giao diện này,
 * nên thay model (nhân vật dựng bằng code hiện tại → model GLB có xương sau này) chỉ cần viết một adapter mới.
 */
import * as THREE from 'three';
import { CharacterAnimator, type Motion } from '../character/animate';
import type { CharacterRig, Expression } from '../character/build';

export interface Avatar {
  /** Gốc của model: đặt ở chân nhân vật, mặt nhìn về +z khi rotation.y = 0. */
  root: THREE.Object3D;
  /** Chiều cao (m) — dùng để đặt camera và kiểm tra "trong khung" khi chụp ảnh. */
  height: number;
  setMotion(motion: Motion, speed?: number): void;
  readonly motion: Motion;
  setProp?(propId: string | null): void;
  /** Tùy chọn: khóa một biểu cảm (chụp ảnh); null = trả về mặt theo dáng. Model không có mặt chỉnh được thì bỏ qua. */
  setExpression?(e: Expression | null): void;
  /**
   * Tùy chọn: nhận lại trạng thái của avatar cũ khi thay model giữa chừng (đổi trang phục) — dáng/nhịp animation
   * và đồ đang cầm. Adapter không hỗ trợ thì cảnh vẫn chạy, chỉ là animation bắt đầu lại từ đầu.
   */
  adoptStateFrom?(prev: Avatar): void;
  update(dt: number): void;
}

/** Animator + đồ đang cầm của từng avatar dựng bằng code — để `adoptStateFrom` đọc được từ avatar cũ. */
const rigState = new WeakMap<Avatar, { anim: CharacterAnimator; prop: string | null }>();

/** Adapter cho nhân vật dựng bằng code (actors/character). */
export function rigAvatar(rig: CharacterRig, seed = 0): Avatar {
  const anim = new CharacterAnimator(rig, seed);
  // Bộ animation thủ tục tự đặt lại rig.root.position.y = 0 mỗi khung hình → bọc thêm một nhóm để đặt được cao độ (bậc thềm, tầng).
  const root = new THREE.Group();
  root.name = 'avatar';
  root.add(rig.root);
  const state = { anim, prop: null as string | null };
  const avatar: Avatar = {
    root,
    height: rig.dims.height,
    get motion() { return anim.motion; },
    setMotion(motion, speed) {
      if (speed !== undefined) anim.speed = speed;
      if (anim.motion !== motion) anim.setMotion(motion);
    },
    setProp(propId) { state.prop = propId; rig.setProp(propId); },
    setExpression(e) { anim.setExpressionOverride(e); },
    adoptStateFrom(prev) {
      root.visible = prev.root.visible;
      const old = rigState.get(prev);
      if (!old) { anim.setMotion(prev.motion); return; }
      anim.copyStateFrom(old.anim);
      if (old.prop) avatar.setProp!(old.prop);
    },
    update(dt) { anim.update(dt); },
  };
  rigState.set(avatar, state);
  return avatar;
}
