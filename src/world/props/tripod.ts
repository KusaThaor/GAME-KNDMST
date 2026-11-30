/** Chân máy + máy ảnh compact dựng bằng code (chế độ hẹn giờ). Gốc đặt dưới sàn, ống kính hướng về -Z. */
import * as THREE from 'three';
import { flat, toon } from '../../render/materials';

export interface Tripod {
  root: THREE.Group;
  readonly ledOn: boolean;
  setLed(on: boolean): void;
  dispose(): void;
}

export function createTripod(opts: { lensHeight: number }): Tripod {
  const root = new THREE.Group();
  root.name = 'photo-tripod';
  const geos: THREE.BufferGeometry[] = [];
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D = root) => {
    geos.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const h = Math.max(0.5, opts.lensHeight);
  const metal = toon('#4a4f57'), dark = toon('#2c2a2e'), body = toon('#d9d3c4'), glass = toon('#25384f');

  // ba chân choè ra từ cổ máy xuống sàn
  const neckY = h - 0.11, spread = 0.28;
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const foot = new THREE.Vector3(Math.sin(a) * spread, 0.012, Math.cos(a) * spread);
    const top = new THREE.Vector3(0, neckY, 0);
    const dir = top.clone().sub(foot);
    const leg = add(new THREE.CylinderGeometry(0.014, 0.01, dir.length(), 8), metal);
    leg.position.copy(foot).addScaledVector(dir, 0.5);
    leg.quaternion.setFromUnitVectors(up, dir.normalize());
  }
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 10), dark).position.y = neckY;

  // thân máy, ống kính, nút chụp, đèn báo
  add(new THREE.BoxGeometry(0.19, 0.12, 0.07), body).position.y = h;
  const lens = add(new THREE.CylinderGeometry(0.042, 0.047, 0.05, 18), dark);
  lens.rotation.x = Math.PI / 2; lens.position.set(-0.02, h - 0.005, -0.058);
  const eye = add(new THREE.CylinderGeometry(0.027, 0.027, 0.012, 18), glass);
  eye.rotation.x = Math.PI / 2; eye.position.set(-0.02, h - 0.005, -0.088);
  add(new THREE.CylinderGeometry(0.015, 0.015, 0.02, 10), toon('#d8332a')).position.set(0.055, h + 0.068, 0);
  const offMat = flat('#5a2a1c'), onMat = flat('#ffd54a');
  const led = add(new THREE.SphereGeometry(0.016, 10, 8), offMat);
  led.position.set(0.062, h + 0.032, -0.04);
  const glow = add(new THREE.SphereGeometry(0.05, 12, 10), flat('#fff2b0', { transparent: true, opacity: 0.45 }));
  glow.position.copy(led.position); glow.visible = false; glow.castShadow = false;

  let ledOn = false;
  return {
    root,
    get ledOn() { return ledOn; },
    setLed(on) { ledOn = on; led.material = on ? onMat : offMat; glow.visible = on; },
    // vật liệu toon()/flat() được cache dùng chung giữa các cảnh → chỉ giải phóng geometry
    dispose() { root.removeFromParent(); for (const g of geos) g.dispose(); },
  };
}
