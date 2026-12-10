/**
 * GDD Trang 1 v0.4 §10.2 — thử thách ảnh hẹn giờ (ảnh bộ ba): phần thuần logic, không đụng DOM.
 *  - chấm 3 điều kiện của một tấm: (a) vùng canh, (b) đủ mặt không bị cắt/che, (c) đúng dáng/biểu cảm được giao;
 *  - luật một lượt: tối đa `max_shots` tấm; hết lượt không tấm nào đạt = 1 lần thua; 3 lần thua mở "Bỏ qua";
 *  - kết thúc: đạt + xác nhận = +50 Xu một lần cho lượt Trang hiện tại; bỏ qua = 0 Xu. Cả hai xóa bộ đếm thua.
 */
import * as THREE from 'three';
import { PHOTO_CHALLENGE_CONFIG } from '../config/photo';
import { PHOTO_FACES, PHOTO_POSES, type PhotoFaceId, type PhotoPoseId } from '../config/photoMode';
import type { PhotoChallenge } from '../content/types';
import type { SaveState } from '../core/save';
import { addFail, canSkip, clearFails, failCount, grantRun, stepKey, storyRunKey } from './rewards';

export type Vec3 = [number, number, number];
export type ChallengeAsk = NonNullable<PhotoChallenge['asks']>[number];
export interface ChallengeChoice { pose: PhotoPoseId; face: PhotoFaceId }
/** Kết quả chấm một tấm. */
export interface ShotChecks { aim: boolean; faces: boolean; pose: boolean }
export type ChallengeConfig = typeof PHOTO_CHALLENGE_CONFIG;

export const DEFAULT_CHOICE: ChallengeChoice = { pose: 'stand', face: 'auto' };

export const shotPassed = (c: ShotChecks): boolean => c.aim && c.faces && c.pose;

export function challengeTimer(ch: PhotoChallenge): number {
  return Number.isFinite(ch.timer_s) && ch.timer_s > 0 ? ch.timer_s : 5;
}

export function challengeMaxShots(ch: PhotoChallenge): number {
  const n = Math.floor(ch.max_shots);
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

/** Dáng/biểu cảm giao cho tấm thứ `n` (đếm từ 0) của lượt; danh sách ngắn hơn thì quay vòng. */
export function askFor(ch: PhotoChallenge, n: number): ChallengeAsk | undefined {
  const a = ch.asks;
  return a?.length ? a[n % a.length] : undefined;
}

/** (c) Đúng dáng/biểu cảm được giao (phần nào không giao thì không chấm). */
export function askMatches(ask: ChallengeAsk | undefined, chosen: ChallengeChoice): boolean {
  if (!ask) return true;
  if (ask.pose && ask.pose !== chosen.pose) return false;
  if (ask.face && ask.face !== chosen.face) return false;
  return true;
}

/** Nhãn hiển thị của yêu cầu ("✌️ Chữ V · 😊 Cười"); không giao gì → null. */
export function askLabel(ask: ChallengeAsk | undefined): string | null {
  if (!ask) return null;
  const parts: string[] = [];
  const p = ask.pose ? PHOTO_POSES.find((x) => x.id === ask.pose) : null;
  const f = ask.face ? PHOTO_FACES.find((x) => x.id === ask.face) : null;
  if (p) parts.push(`${p.icon} ${p.label}`);
  if (f) parts.push(`${f.icon} ${f.label}`);
  return parts.length ? parts.join(' · ') : null;
}

/** Hướng máy lúc bắt đầu tấm `n` [ngửa lên, xoay ngang] (độ). */
export function startOffset(n: number, cfg: ChallengeConfig = PHOTO_CHALLENGE_CONFIG): [number, number] {
  const list = cfg.start_offsets_deg;
  return list.length ? [...list[n % list.length]] as [number, number] : [0, 0];
}

/** Cộng một lần chỉnh hướng (độ) và kẹp trong giới hạn. */
export function nudgeAim(aim: [number, number], dPitch: number, dYaw: number, cfg: ChallengeConfig = PHOTO_CHALLENGE_CONFIG): [number, number] {
  const L = cfg.aim_limit_deg;
  const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));
  return [clamp(aim[0] + dPitch, L.pitch), clamp(aim[1] + dYaw, L.yaw)];
}

/** Máy ảnh đặt sẵn xoay thêm [ngửa, ngang] (độ) — cùng quy ước với ảnh tự sướng cũ (rotateY rồi rotateX). */
export function aimedCamera(base: THREE.PerspectiveCamera, aim: [number, number]): THREE.PerspectiveCamera {
  const c = base.clone();
  c.rotateY((aim[1] * Math.PI) / 180);
  c.rotateX((aim[0] * Math.PI) / 180);
  c.updateMatrixWorld(true);
  return c;
}

/** Tư thế khóa camera (vị trí + điểm nhìn + fov) của một máy đã xoay. */
export function cameraPose(c: THREE.PerspectiveCamera): { position: Vec3; look_at: Vec3; fov: number } {
  const dir = c.getWorldDirection(new THREE.Vector3());
  const p = c.position;
  return { position: [p.x, p.y, p.z], look_at: [p.x + dir.x * 10, p.y + dir.y * 10, p.z + dir.z * 10], fov: c.fov };
}

/** Điểm chiếu lên ảnh (NDC −1…1); `front` = nằm trước ống kính. */
export function projectPoint(cam: THREE.Camera, point: Vec3): { x: number; y: number; front: boolean } {
  cam.updateMatrixWorld(true);
  const v = new THREE.Vector3(...point).project(cam);
  return { x: v.x, y: v.y, front: v.z < 1 && v.z > -1 };
}

/** (a) Điểm canh nằm trong vùng tâm khung (bán kính `aim_radius` nửa khung). */
export function aimInZone(cam: THREE.Camera, point: Vec3, radius = PHOTO_CHALLENGE_CONFIG.aim_radius): boolean {
  const p = projectPoint(cam, point);
  return p.front && Math.hypot(p.x, p.y) <= radius;
}

/** Mặt của một nhân vật: tâm đầu, bán kính đầu, hướng mặt (vector đơn vị). */
export interface FaceInfo { center: Vec3; radius: number; forward: Vec3 }
export interface FaceResult { visible: number; facing: boolean; ok: boolean }

/**
 * (b) Mặt có nằm trong khung và không bị che quá ngưỡng. Lấy mẫu một đĩa trên mặt cầu đầu phía ống kính
 * (tâm + một vòng), đếm phần điểm vừa nằm trong khung vừa không bị vật khác chắn (`occluded(từ, tới)`).
 * Mặt quay đi quá `face_max_angle_deg` thì không tính là thấy mặt.
 */
export function faceVisibility(
  cam: THREE.PerspectiveCamera,
  face: FaceInfo,
  occluded: (from: THREE.Vector3, to: THREE.Vector3) => boolean,
  cfg: ChallengeConfig = PHOTO_CHALLENGE_CONFIG,
): FaceResult {
  cam.updateMatrixWorld(true);
  const eye = cam.getWorldPosition(new THREE.Vector3());
  const center = new THREE.Vector3(...face.center);
  const toCam = eye.clone().sub(center);
  if (toCam.lengthSq() < 1e-9) return { visible: 0, facing: false, ok: false };
  toCam.normalize();
  const fwd = new THREE.Vector3(...face.forward);
  const facing = fwd.lengthSq() < 1e-9 ? true : fwd.normalize().dot(toCam) >= Math.cos((cfg.face_max_angle_deg * Math.PI) / 180);
  // hai trục vuông góc với tia nhìn để rải điểm trên đĩa
  const up = Math.abs(toCam.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const u = new THREE.Vector3().crossVectors(toCam, up).normalize();
  const v = new THREE.Vector3().crossVectors(u, toCam).normalize();
  const disc = center.clone().addScaledVector(toCam, face.radius * 0.9);
  const r = face.radius * cfg.face_sample_radius;
  const samples = [disc.clone()];
  for (let i = 0; i < cfg.face_ring; i++) {
    const a = (i / cfg.face_ring) * Math.PI * 2;
    samples.push(disc.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r));
  }
  let seen = 0;
  for (const s of samples) {
    const p = s.clone().project(cam);
    if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || p.z >= 1 || p.z <= -1) continue;
    if (occluded(eye, s)) continue;
    seen++;
  }
  const visible = seen / samples.length;
  return { visible, facing, ok: facing && visible >= 1 - cfg.face_max_hidden - 1e-9 };
}

/** Chấm đủ mặt: mọi nhân vật trong danh sách đều đạt. Nhân vật không có trong kết quả = không thấy. */
export function allFacesOk(results: Record<string, FaceResult | undefined>, refs: readonly string[]): boolean {
  return refs.every((r) => !!results[r]?.ok);
}

// ---------------------------------------------------------------- luật một lượt / thưởng

/** Màn xem lại: chụp tiếp được không, lượt đã hết chưa, tấm nào bấm "Giữ" được. */
export interface ReviewRules {
  /** Còn lượt bấm trong lượt này. */
  more: boolean;
  /** Đã chụp đủ `max` tấm mà chưa tấm nào đạt. */
  exhausted: boolean;
  /** Có ít nhất một tấm đạt. */
  anyPassed: boolean;
  /** "Bỏ qua" đang mở (đủ 3 lần thua). */
  skip: boolean;
}

export function reviewRules(passed: readonly boolean[], max: number, skipOpen: boolean): ReviewRules {
  const anyPassed = passed.some(Boolean);
  return { more: passed.length < max, exhausted: passed.length >= max && !anyPassed, anyPassed, skip: skipOpen && passed.length > 0 };
}

/**
 * Bấm "Giữ ảnh này" với tấm `picked`: 'pass' = tấm đạt (thưởng); 'skip' = tấm chưa đạt nhưng "Bỏ qua" đã mở (0 Xu);
 * null = chưa được giữ (tấm chưa đạt, chưa mở bỏ qua).
 */
export function keepVerdict(passed: readonly boolean[], picked: number, skipOpen: boolean): 'pass' | 'skip' | null {
  if (picked < 0 || picked >= passed.length) return null;
  if (passed[picked]) return 'pass';
  return skipOpen ? 'skip' : null;
}

/** Tấm chọn sẵn trên màn xem lại: tấm đạt mới nhất, không có thì tấm mới nhất. */
export function defaultPick(passed: readonly boolean[]): number {
  for (let i = passed.length - 1; i >= 0; i--) if (passed[i]) return i;
  return Math.max(0, passed.length - 1);
}

/** Ghi một lần thua của bước ảnh (hết lượt không tấm nào đạt). Trả số lần thua mới và "Bỏ qua" đã mở chưa. */
export function recordChallengeFail(save: SaveState, dayId: string, stepId: string): { fails: number; skip: boolean } {
  const key = stepKey(dayId, stepId);
  const fails = addFail(save, key);
  return { fails, skip: canSkip(save, key) };
}

export function challengeFails(save: SaveState, dayId: string, stepId: string): { fails: number; skip: boolean } {
  const key = stepKey(dayId, stepId);
  return { fails: failCount(save, key), skip: canSkip(save, key) };
}

/**
 * Kết thúc thử thách khi xác nhận ảnh. 'pass' → +50 Xu đúng một lần cho lượt Trang hiện tại (khóa `storyRunKey`);
 * 'skip' → 0 Xu. Cả hai xóa bộ đếm thua của bước. Trả số xu vừa cộng.
 */
export function settleChallenge(save: SaveState, dayId: string, stepId: string, verdict: 'pass' | 'skip'): number {
  const coins = verdict === 'pass' ? grantRun(save, storyRunKey(save, dayId, stepId)) : 0;
  clearFails(save, stepKey(dayId, stepId));
  return coins;
}
