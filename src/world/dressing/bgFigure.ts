/**
 * Dựng một NPC nền từ chính rig nhân vật chính (`buildCharacter`): cùng tỉ lệ chibi, cùng khối + vật liệu toon.
 * Khác nhân vật chính ở: không có nét mặt, tóc mái dài phủ tới ngang mắt, và mesh được gộp theo khớp để đỡ lượt vẽ.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildCharacter, type CharacterRig } from '../../actors/character/build';
import { capsule, cyl, mesh, onSphere, rbox, shade, sphere } from '../../actors/character/geometry';
import type { BgNpcSpec } from '../../config/backgroundNpcs';
import { DEFAULT_OUTFIT } from '../../config/cosmetics';
import { toon } from '../../render/materials';

/** Thầy cô: khung người lớp 9 phóng nhẹ. */
const TEACHER_SCALE = 1.06;
/** Mặt ghế băng cao 0,41 m so với sàn lớp (gen_map_thcs.py: desk()). */
const SEAT_TOP = 0.41;

export interface BgFigure {
  rig: CharacterRig;
  /** Chiều cao đứng (m), đã tính tỉ lệ. */
  height: number;
}

/** Tóc mái dài: vòm tóc phủ trán xuống quá hàng mắt, mép dưới so le vài lọn. */
function addLongFringe(rig: CharacterRig): void {
  const R = rig.dims.headR;
  const mat = toon(rig.def.hairColor);
  const top = Math.PI * 0.14;
  const bottom = Math.PI / 2 + 0.1;                       // thấp hơn tâm mắt (pitch −0,06)
  // vòng qua cả thái dương: để hở bên hông thì lọn tóc mai của kiểu tóc gốc đứng lẻ trên má, nhìn nghiêng ra con mắt
  const HALF = 1.85;
  const veil = mesh(new THREE.SphereGeometry(R * 1.075, 28, 10, Math.PI / 2 - HALF, HALF * 2, top, bottom - top), mat, [0, 0, 0], rig.face);
  veil.scale.set(1.04, 0.97, 1.01);
  for (const [i, yaw] of [-0.66, -0.33, 0, 0.33, 0.66].entries()) {
    const lock = mesh(sphere(R * 0.17, 10, 8), mat);
    onSphere(lock, R * 1.035, yaw, -0.1 - (i % 2) * 0.05);
    lock.scale.set(1.05, 0.85, 0.34);
    rig.face.add(lock);
  }
}

/**
 * Gỡ lọn tóc mai mảnh hai bên má của vài kiểu tóc gốc: khi không còn mắt, nhìn nghiêng chúng đọc ra con mắt/giọt nước.
 */
function removeSideLocks(rig: CharacterRig): void {
  const R = rig.dims.headR;
  for (const o of [...rig.face.children]) {
    const g = (o as THREE.Mesh).geometry;
    if (g?.type === 'CapsuleGeometry' && Math.abs(o.position.x) > R * 0.8 && o.position.z > -R * 0.1) o.removeFromParent();
  }
}

/** Hai tà áo dài trước và sau, buông từ hông. */
function addAoDaiFlaps(rig: CharacterRig, color: string): void {
  const d = rig.dims;
  const mat = toon(color);
  const len = d.legLen * 0.84;
  for (const s of [-1, 1]) {
    const flap = mesh(rbox(d.torsoW * 0.92, len + 0.06, 0.026, 0.012), mat, [0, 0.12 - (len + 0.06) / 2, s * (d.torsoD / 2 + 0.014)], rig.hips);
    flap.rotation.x = -s * 0.05;
  }
}

/** Ngồi: thay hai chân thẳng của rig bằng đùi nằm ngang + cẳng chân thả xuống (rig chân không có đầu gối). */
function seatLegs(rig: CharacterRig, trousers: string, shoes: string): void {
  const d = rig.dims;
  const thigh = d.legLen * 0.62;
  for (const leg of [rig.legL, rig.legR]) {
    leg.clear();
    const upper = mesh(capsule(d.legR, thigh), toon(trousers), [0, 0, thigh / 2], leg);
    upper.rotation.x = Math.PI / 2;
    const shin = SEAT_TOP - 0.07;
    mesh(capsule(d.legR * 0.9, shin - d.legR), toon(trousers), [0, -shin / 2, thigh], leg);
    mesh(rbox(d.legR * 2.3, d.shoeH, d.legR * 3.3, 0.03), toon(shoes), [0, -shin - 0.02, thigh + d.legR * 0.5], leg);
  }
  // tay đặt lên mặt bàn
  rig.armL.rotation.set(-1.0, 0, 0.14);
  rig.armR.rotation.set(-1.0, 0, -0.14);
}

/** Cao độ gốc nhân vật khi ngồi, tính từ sàn (m). */
export const seatLift = (rig: CharacterRig): number => SEAT_TOP + rig.dims.legR - rig.dims.legLen;

/**
 * Bản ít đoạn của một khối rig: cùng kích thước, ít tam giác hơn nhiều. Rig nhân vật chính ~21.000 tam giác,
 * quá nặng cho cả chục người đứng nền (mỗi người còn vẽ thêm lượt viền và lượt bóng).
 */
function lowPoly(m: THREE.Mesh): THREE.BufferGeometry {
  const src = m.geometry;
  const p = (src as unknown as { parameters?: Record<string, number> }).parameters;
  if (!p) return src.clone();
  const scale = Math.max(Math.abs(m.scale.x), Math.abs(m.scale.y), Math.abs(m.scale.z));
  switch (src.type) {
    case 'SphereGeometry': {
      const size = p.radius * scale;
      const [w, h] = size > 0.2 ? [12, 8] : size > 0.07 ? [8, 5] : [5, 3];
      return new THREE.SphereGeometry(p.radius, Math.max(4, Math.ceil((w * p.phiLength) / (Math.PI * 2))), h, p.phiStart, p.phiLength, p.thetaStart, p.thetaLength);
    }
    case 'CapsuleGeometry': return new THREE.CapsuleGeometry(p.radius, p.height, 2, 6);
    case 'CylinderGeometry': return new THREE.CylinderGeometry(p.radiusTop, p.radiusBottom, p.height, Math.min(8, p.radialSegments));
    case 'ConeGeometry': return new THREE.ConeGeometry(p.radius, p.height, 4);
    case 'TorusGeometry': return new THREE.TorusGeometry(p.radius, p.tube, 4, 10, p.arc);
    case 'RoundedBoxGeometry':
      // hộp nhỏ nhìn từ vài mét không thấy bo góc
      return Math.max(p.width, p.height, p.depth) < 0.2
        ? new THREE.BoxGeometry(p.width, p.height, p.depth)
        : new RoundedBoxGeometry(p.width, p.height, p.depth, 1, p.radius);
    default: return src.clone();
  }
}

/**
 * Gộp mọi mesh thuộc cùng một khớp thành một mesh tô màu theo đỉnh (một nhóm cho mỗi mức phát sáng).
 * Khớp vẫn cử động như cũ nên `CharacterAnimator` chạy được; một người còn ~8–12 mesh thay vì ~50.
 */
function mergePerJoint(rig: CharacterRig): void {
  const joints = [rig.ponytail, rig.head, rig.armL, rig.armR, rig.torso, rig.legL, rig.legR, rig.hips].filter(Boolean) as THREE.Object3D[];
  const isJoint = new Set(joints);
  rig.root.updateMatrixWorld(true);
  for (const joint of joints) {
    const parts: THREE.Mesh[] = [];
    const visit = (o: THREE.Object3D) => {
      for (const c of o.children) {
        if (isJoint.has(c) || !c.visible) continue;
        if ((c as THREE.Mesh).isMesh) parts.push(c as THREE.Mesh);
        visit(c);
      }
    };
    visit(joint);
    if (!parts.length) continue;
    const toJoint = new THREE.Matrix4().copy(joint.matrixWorld).invert();
    const buckets = new Map<string, THREE.BufferGeometry[]>();
    for (const m of parts) {
      const mat = m.material as THREE.MeshToonMaterial;
      if (Array.isArray(mat) || mat.map || mat.transparent) continue;     // chữ vẽ trên sổ, vật trong suốt: để nguyên
      const low = lowPoly(m);
      const g = low.index ? low.toNonIndexed() : low;
      if (g !== low) low.dispose();
      const keepColor = mat.vertexColors && g.getAttribute('color');
      for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && !(keepColor && name === 'color')) g.deleteAttribute(name);
      if (!keepColor) {
        const n = g.getAttribute('position').count;
        const col = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) col.set([mat.color.r, mat.color.g, mat.color.b], i * 3);
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      }
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toJoint, m.matrixWorld));
      const glow = mat.emissive ? mat.emissive.getHexString() : '000000';
      const list = buckets.get(glow);
      if (list) list.push(g); else buckets.set(glow, [g]);
      m.userData.merged = true;
    }
    for (const m of parts) {
      if (!m.userData.merged) continue;
      // con chưa gộp của mesh bị bỏ (nếu có) được giữ đúng chỗ
      for (const child of [...m.children]) if (!child.userData.merged) joint.attach(child);
    }
    for (const m of parts) if (m.userData.merged) m.removeFromParent();
    for (const [glow, geos] of buckets) {
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (!merged) continue;
      const mat = toon('#ffffff', glow === '000000' ? { vertexColors: true } : { vertexColors: true, emissive: `#${glow}` });
      mesh(merged, mat, undefined, joint);
    }
  }
}

export function buildBgFigure(spec: BgNpcSpec, opts: { scarf: boolean }): BgFigure {
  const teacher = spec.role === 'teacher';
  const look = spec.look;
  const shirtColor = look.shirt ?? DEFAULT_OUTFIT.shirtColor;
  const trousersColor = look.trousers ?? DEFAULT_OUTFIT.trousersColor;
  const rig = buildCharacter(look.base, teacher ? 9 : 6, {
    scarf: !teacher && opts.scarf,
    aodai: look.aodai,
    outfit: {
      ...DEFAULT_OUTFIT,
      shirtColor,
      trousersColor,
      shoeColor: teacher ? '#4a3b33' : DEFAULT_OUTFIT.shoeColor,
      hairStyle: look.hair,
      hairColor: look.hairColor,
    },
  });

  // bỏ đạo cụ riêng của nhân vật gốc (túi bi, bóng, sổ vẽ…) rồi trang bị theo vai
  const own: THREE.Object3D[] = [];
  rig.root.traverse((o) => { if (o.name.startsWith('prop:')) own.push(o); });
  for (const o of own) o.removeFromParent();
  for (const arm of [rig.armL, rig.armR]) { delete arm.userData.holdIn; delete arm.userData.holdOut; delete arm.userData.baseHoldIn; }
  if (teacher || spec.carry === 'book') rig.setProp('prop.notebook');
  if (!teacher && spec.carry === 'bag') {
    const d = rig.dims;
    const accent = rig.def.accent;
    mesh(rbox(d.torsoW * 0.82, d.torsoH * 0.82, 0.14, 0.05), toon(accent), [0, d.torsoH * 0.52, -d.torsoD / 2 - 0.06], rig.torso);
    for (const s of [-1, 1]) mesh(rbox(0.04, 0.05, d.torsoD * 1.02, 0.015), toon(shade(accent, 0.7)), [s * d.torsoW * 0.27, d.torsoH - 0.01, 0], rig.torso);
  }

  for (const f of rig.faceFeatures) f.removeFromParent();
  removeSideLocks(rig);
  addLongFringe(rig);
  if (look.aodai) addAoDaiFlaps(rig, shirtColor);
  if (spec.pose === 'sit') seatLegs(rig, trousersColor, DEFAULT_OUTFIT.shoeColor);
  mergePerJoint(rig);

  if (teacher) rig.root.scale.setScalar(TEACHER_SCALE);
  return { rig, height: rig.dims.height * (teacher ? TEACHER_SCALE : 1) };
}

/** Bục giảng thấp dưới chân thầy cô trong lớp. */
export function buildPodium(): THREE.Mesh {
  const m = mesh(cyl(0.38, 0.42, 0.08, 18), toon('#8a6a48'));
  m.receiveShadow = true;
  return m;
}
