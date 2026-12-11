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
  /** Đã dựng chân máy chưa (startRun chỉ có nghĩa khi đã đặt). */
  let placed = false;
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
      placed = false;
      day.photoForgetSpot();
      day.setTripod(null);
      day.setPhotoMark(null);
      day.setGizmosVisible(true);
    },
    update(f) {
      const eye = f.tripod ?? playerEye();
      aim = { eye, yaw: f.yaw, pitch: f.pitch };
      day.setPhotoRig({
        view: f.view,
        pose: { position: eye, look_at: lookTarget(eye, f.yaw, f.pitch), fov: f.liveFov },
        moveYaw: f.yaw,
        hidePlayer: !f.tripod,                           // cầm tay, hoặc chân máy còn đang canh góc
        motion: f.motion,
        face: f.face,
        friends: f.friends,
        hold: f.hold,
        anchor: f.tripod ? { x: f.tripod[0], z: f.tripod[2], radius: CFG.tripod.walk_radius } : null,   // không vùng đệm: lối giữa hai dãy bàn chỉ rộng 0,76 m, chặn là kẹt; đầu quá gần đã có headTooClose
      });
    },
    lens(fov) {
      const c = new THREE.PerspectiveCamera(fov, 4 / 3, 0.1, 400);
      c.position.set(...aim.eye);
      c.lookAt(...lookTarget(aim.eye, aim.yaw, aim.pitch));
      c.updateMatrixWorld(true);
      return c;
    },
    placeTripod(yaw, pitch) {
      const at = playerEye();                               // mắt người chơi trước khi bước ra = vị trí ống kính
      if (!day.photoStepOut(at, yaw, pitch)) return null;
      day.setTripod({ x: at[0], y: at[1], z: at[2], yaw });
      placed = true;
      aim = { eye: at, yaw, pitch };                        // lens() và facingOff() dùng ngay, trước khi `update` kịp chạy
      return { lens: at };
    },
    startRun() {
      if (!placed) return false;
      const spot = day.photoStartRun(aim.eye, aim.yaw, aim.pitch);
      if (!spot) return false;
      day.setPhotoMark(spot);
      return true;
    },
    spotDistance: () => day.photoSpotDistance(),
    returnToSpot: () => day.photoReturnToSpot(),
    lookAtSpot: () => day.photoLookAtSpot(),
    setFrameMark: (on) => day.setPhotoMarkVisible(on),
    playerBody() {
      const p = day.playerPosition;
      return { position: [p.x, p.y, p.z], height: day.playerHeight };
    },
    facingOff() {
      const nav = day.navState(), p = day.playerPosition;
      const [x, , z] = aim.eye;
      const off = Math.atan2(x - p.x, z - p.z) - nav.facing;
      return Math.atan2(Math.sin(off), Math.cos(off));
    },
    friendCount: () => day.photoFriendCount(),
    friendList: () => day.photoFriendList(),
    pickFriend: (x, y) => day.photoPickFriend(x, y),
    pushing: () => day.photoPushing(),
    asPhotographed: (camera, draw) => day.asPhotographed(camera, draw),
    removeTripod: () => { placed = false; day.photoForgetSpot(); day.setTripod(null); day.setPhotoMark(null); },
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
    startRun: () => false,
    spotDistance: () => null,
    returnToSpot: () => undefined,
    lookAtSpot: () => undefined,
    setFrameMark: () => undefined,
    playerBody: () => ({ position: [0, 0, 0], height: 1.4 }),
    facingOff: () => 0,
    friendCount: () => 0,
    pushing: () => false,
    asPhotographed: (_camera, draw) => draw(),
    removeTripod: () => undefined,
    rotatePlayer: () => undefined,
    setTripodLed: () => undefined,
    setTripodVisible: () => undefined,
  };
}
