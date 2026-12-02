/** Nối chế độ chụp ảnh vào hai loại cảnh: Ngày ký ức (có nhân vật, chân máy) và phòng 2026 (góc nhìn thứ nhất). */
import * as THREE from 'three';
import { PHOTO_MODE_CONFIG as CFG } from '../../config/photoMode';
import { lookTarget, type Vec3 } from '../../systems/photoRig';
import type { DayScene } from '../scenes/dayScene';
import type { HubScene } from '../scenes/hubScene';
import type { PhotoStage } from './photoModeController';

export function createDayPhotoStage(day: DayScene, dayId: string): PhotoStage {
  let eyeHeight = 1.2;
  let aim: { eye: Vec3; yaw: number; pitch: number } = { eye: [0, 1.2, 0], yaw: 0, pitch: 0 };
  const playerEye = (): Vec3 => {
    const p = day.playerPosition;
    return [p.x, p.y + eyeHeight, p.z];
  };
  return {
    scene: day.scene,
    dayId,
    tripodAvailable: true,
    enter() {
      const start = day.photoStart();
      eyeHeight = start.eyeHeight;
      day.setGizmosVisible(false);                          // vòng đánh dấu, bong bóng thoại không dính vào ảnh
      aim = { eye: playerEye(), yaw: start.yaw, pitch: 0.08 };
      return { yaw: aim.yaw, pitch: aim.pitch };
    },
    exit() {
      day.setPhotoRig(null);
      day.setTripod(null);
      day.setGizmosVisible(true);
    },
    update(f) {
      const eye = f.tripod ?? playerEye();
      aim = { eye, yaw: f.yaw, pitch: f.pitch };
      day.setPhotoRig({
        view: f.view,
        pose: { position: eye, look_at: lookTarget(eye, f.yaw, f.pitch), fov: f.liveFov },
        moveYaw: f.yaw,
        hidePlayer: f.mode === 'pov',
        motion: f.motion,
        anchor: f.tripod ? { x: f.tripod[0], z: f.tripod[2], radius: CFG.tripod.walk_radius, min_radius: CFG.tripod.min_radius } : null,
      });
    },
    lens(fov) {
      const c = new THREE.PerspectiveCamera(fov, 4 / 3, 0.1, 400);
      c.position.set(...aim.eye);
      c.lookAt(...lookTarget(aim.eye, aim.yaw, aim.pitch));
      c.updateMatrixWorld(true);
      return c;
    },
    placeTripod(yaw) {
      const at = playerEye();                               // chép lại trước khi nhân vật bước ra
      if (!day.photoStepOut(yaw, CFG.tripod.step_out)) return null;
      day.setTripod({ x: at[0], y: at[1], z: at[2], yaw });
      const away = Math.hypot(day.playerPosition.x - at[0], day.playerPosition.z - at[2]);
      return { lens: at, pitch: Math.atan2(eyeHeight * CFG.tripod.aim_drop, away) };
    },
    removeTripod: () => day.setTripod(null),
    rotatePlayer: (r) => day.rotatePlayer(r),
    setTripodLed: (on) => day.setTripodLed(on),
    setTripodVisible: (v) => day.setTripodVisible(v),
  };
}

export function createHubPhotoStage(hub: HubScene, setBoxHint: (visible: boolean) => void): PhotoStage {
  let fovBefore = hub.camera.fov;
  const setFov = (fov: number) => {
    if (Math.abs(hub.camera.fov - fov) < 1e-4) return;
    hub.camera.fov = fov;
    hub.camera.updateProjectionMatrix();
  };
  return {
    scene: hub.scene,
    dayId: null,
    tripodAvailable: false,
    enter() {
      fovBefore = hub.camera.fov;
      hub.setHover(null);
      setBoxHint(false);
      return { yaw: 0, pitch: 0 };                          // phòng 2026 tự lo hướng nhìn (kéo để xoay)
    },
    exit() {
      setFov(fovBefore);
      setBoxHint(true);
    },
    update: (f) => setFov(f.liveFov),
    lens(fov) {
      const c = hub.camera.clone();
      c.fov = fov;
      c.updateProjectionMatrix();
      c.updateMatrixWorld(true);
      return c;
    },
    placeTripod: () => null,
    removeTripod: () => undefined,
    rotatePlayer: () => undefined,
    setTripodLed: () => undefined,
    setTripodVisible: () => undefined,
  };
}
