/**
 * NPC nền sân trường & hành lang (thầy cô, học sinh) dạng hình khối mờ nhòe, không rõ mặt.
 * Tạo cảm giác trường học sống động, hoài niệm mà không lấn át nhóm nhân vật chính:
 *  - Có lớp quầng mờ (soft halo) bao quanh đầu/thân để nhìn nhòe như ký ức ngoài tiêu cự.
 *  - Thầy cô có dáng cao, tà áo dài / sổ giáo án; học sinh có cặp sau lưng và kiểu tóc khối khác nhau.
 *  - Có nhóm đứng trò chuyện, nhóm đi dạo theo lộ trình đa điểm, và tự mờ dần khi người chơi tới gần.
 */
import * as THREE from 'three';
import type { DressingCtx, DressingSet } from '../index';

type BgRole = 'student' | 'teacher';
type HairCapKind = 'short' | 'bob' | 'bun' | 'ponytail';

interface Waypoint {
  x: number;
  z: number;
  pauseSec?: number;
}

interface BgNpcSpec {
  id: string;
  role: BgRole;
  x: number;
  z: number;
  facing: number;
  tint: string;
  hairCap: HairCapKind;
  hasBag?: boolean;
  /** Lộ trình đi bộ nhiều điểm (nếu có). */
  waypoints?: readonly Waypoint[];
  walkSpeed?: number;
  phase: number;
}

const BG_NPCS: readonly BgNpcSpec[] = [
  // Hành lang dãy lớp — giáo viên đi dạo và trao đổi nhẹ
  {
    id: 'bg_teacher_corridor_w',
    role: 'teacher',
    x: -13.5,
    z: -20.5,
    facing: Math.PI / 2,
    tint: '#b8c4d4',
    hairCap: 'bun',
    phase: 0.2,
  },
  {
    id: 'bg_teacher_corridor_e',
    role: 'teacher',
    x: 11.5,
    z: -20.6,
    facing: Math.PI / 2,
    tint: '#c4bcd0',
    hairCap: 'short',
    walkSpeed: 0.72,
    waypoints: [
      { x: 11.5, z: -20.6, pauseSec: 2.0 },
      { x: 16.5, z: -20.6, pauseSec: 2.4 },
    ],
    phase: 1.1,
  },

  // Mép sân gần hành lang — cô giáo nói chuyện với 2 học sinh
  { id: 'bg_teacher_yard_n', role: 'teacher', x: 7.6, z: -17.1, facing: 0.65, tint: '#b5c3ce', hairCap: 'bun', phase: 0.4 },
  { id: 'bg_student_yard_n1', role: 'student', x: 8.7, z: -16.5, facing: -2.4, tint: '#cfd8e3', hairCap: 'bob', hasBag: true, phase: 1.4 },
  { id: 'bg_student_yard_n2', role: 'student', x: 8.0, z: -15.8, facing: -3.0, tint: '#d7d2df', hairCap: 'short', hasBag: true, phase: 2.3 },

  // Góc đông bắc sân — nhóm học sinh tụm lại trò chuyện
  { id: 'bg_student_ne_1', role: 'student', x: 18.2, z: -10.2, facing: 0.9, tint: '#cad6e0', hairCap: 'short', hasBag: true, phase: 0.8 },
  { id: 'bg_student_ne_2', role: 'student', x: 19.1, z: -9.5, facing: -2.1, tint: '#d9d4c7', hairCap: 'ponytail', phase: 1.9 },
  { id: 'bg_student_ne_3', role: 'student', x: 18.4, z: -8.9, facing: 2.8, tint: '#cdd7d5', hairCap: 'bob', hasBag: true, phase: 2.6 },

  // Góc tây sân — nhóm học sinh gần bồn cây / ghế đá
  { id: 'bg_student_w_1', role: 'student', x: -19.8, z: 4.2, facing: 1.1, tint: '#c8d2dc', hairCap: 'short', hasBag: true, phase: 0.5 },
  { id: 'bg_student_w_2', role: 'student', x: -20.9, z: 4.9, facing: -1.8, tint: '#d5cedc', hairCap: 'ponytail', phase: 1.6 },
  { id: 'bg_student_w_3', role: 'student', x: -20.1, z: 5.7, facing: 3.0, tint: '#cdd9d2', hairCap: 'bob', hasBag: true, phase: 2.7 },

  // Sân đông nam — đôi bạn đi dạo vòng chữ L chậm rãi
  {
    id: 'bg_student_walk_1',
    role: 'student',
    x: 19.2,
    z: 8.5,
    facing: 0,
    tint: '#cbd5e0',
    hairCap: 'short',
    hasBag: true,
    walkSpeed: 0.85,
    waypoints: [
      { x: 19.2, z: 8.5, pauseSec: 1.5 },
      { x: 19.2, z: 14.2, pauseSec: 1.8 },
      { x: 15.5, z: 14.2, pauseSec: 1.4 },
      { x: 19.2, z: 14.2, pauseSec: 0.6 },
    ],
    phase: 0.9,
  },
  {
    id: 'bg_student_walk_2',
    role: 'student',
    x: 20.3,
    z: 9.0,
    facing: 0,
    tint: '#d6d0c8',
    hairCap: 'bob',
    hasBag: true,
    walkSpeed: 0.85,
    waypoints: [
      { x: 20.3, z: 9.0, pauseSec: 1.5 },
      { x: 20.3, z: 15.0, pauseSec: 1.8 },
      { x: 16.4, z: 15.0, pauseSec: 1.4 },
      { x: 20.3, z: 15.0, pauseSec: 0.6 },
    ],
    phase: 1.7,
  },

  // Hành lang tây — học sinh đi ngang qua cửa lớp
  {
    id: 'bg_student_corridor_walk',
    role: 'student',
    x: -16.5,
    z: -20.3,
    facing: Math.PI / 2,
    tint: '#ced8e2',
    hairCap: 'ponytail',
    hasBag: true,
    walkSpeed: 0.95,
    waypoints: [
      { x: -16.5, z: -20.3, pauseSec: 2.2 },
      { x: -9.8, z: -20.3, pauseSec: 1.6 },
    ],
    phase: 0.4,
  },

  // Gần cổng trường — thầy giám thị & 2 học sinh đứng chờ
  { id: 'bg_teacher_gate', role: 'teacher', x: 7.4, z: 22.0, facing: -2.1, tint: '#bac4ce', hairCap: 'short', phase: 0.7 },
  { id: 'bg_student_gate_1', role: 'student', x: 6.2, z: 22.8, facing: -1.4, tint: '#c7d1db', hairCap: 'short', hasBag: true, phase: 1.2 },
  { id: 'bg_student_gate_2', role: 'student', x: 5.1, z: 23.1, facing: 1.6, tint: '#d8d2cc', hairCap: 'bob', hasBag: true, phase: 2.4 },
];

interface SharedGeometries {
  studentLegs: THREE.CylinderGeometry;
  teacherLegs: THREE.CylinderGeometry;
  studentTorso: THREE.CylinderGeometry;
  teacherTorso: THREE.CylinderGeometry;
  studentHaloTorso: THREE.CylinderGeometry;
  teacherHaloTorso: THREE.CylinderGeometry;
  arm: THREE.CapsuleGeometry;
  head: THREE.SphereGeometry;
  haloHead: THREE.SphereGeometry;
  hairShort: THREE.SphereGeometry;
  hairBun: THREE.SphereGeometry;
  hairPonytail: THREE.CapsuleGeometry;
  backpack: THREE.BoxGeometry;
  teacherBook: THREE.BoxGeometry;
  shadowDisc: THREE.CircleGeometry;
}

function createSharedGeometries(): SharedGeometries {
  return {
    studentLegs: new THREE.CylinderGeometry(0.115, 0.135, 0.46, 10),
    teacherLegs: new THREE.CylinderGeometry(0.145, 0.215, 0.68, 10),
    studentTorso: new THREE.CylinderGeometry(0.155, 0.135, 0.4, 10),
    teacherTorso: new THREE.CylinderGeometry(0.18, 0.155, 0.56, 10),
    studentHaloTorso: new THREE.CylinderGeometry(0.205, 0.185, 0.46, 10),
    teacherHaloTorso: new THREE.CylinderGeometry(0.23, 0.21, 0.62, 10),
    arm: new THREE.CapsuleGeometry(0.042, 0.23, 4, 8),
    head: new THREE.SphereGeometry(0.18, 12, 10),
    haloHead: new THREE.SphereGeometry(0.23, 12, 10),
    hairShort: new THREE.SphereGeometry(0.188, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairBun: new THREE.SphereGeometry(0.08, 8, 6),
    hairPonytail: new THREE.CapsuleGeometry(0.048, 0.14, 4, 6),
    backpack: new THREE.BoxGeometry(0.23, 0.28, 0.11),
    teacherBook: new THREE.BoxGeometry(0.16, 0.22, 0.05),
    shadowDisc: new THREE.CircleGeometry(0.32, 14),
  };
}

interface WalkState {
  waypoints: readonly Waypoint[];
  speed: number;
  segIndex: number;
  segProgress: number;
  pauseLeft: number;
}

interface AnimatedBgNpc {
  group: THREE.Group;
  body: THREE.Group;
  head: THREE.Mesh;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  coreMat: THREE.MeshLambertMaterial;
  haloMat: THREE.MeshBasicMaterial;
  shadowMat: THREE.MeshBasicMaterial;
  baseOpacity: number;
  currentOpacity: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  currentYaw: number;
  walk?: WalkState;
  phase: number;
}

function normalizeAngleDiff(target: number, current: number): number {
  let d = (target - current) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function buildSilhouetteFigure(spec: BgNpcSpec, geo: SharedGeometries): AnimatedBgNpc {
  const isTeacher = spec.role === 'teacher';
  const scale = isTeacher ? 1.06 : 0.94;
  const group = new THREE.Group();
  group.name = spec.id;

  const body = new THREE.Group();
  body.scale.setScalar(scale);
  group.add(body);

  const baseOpacity = isTeacher ? 0.62 : 0.56;
  const baseColor = new THREE.Color(spec.tint);

  // Vật liệu lõi hình khối mờ (không mặt, không nét sắc)
  const coreMat = new THREE.MeshLambertMaterial({
    color: baseColor,
    emissive: baseColor.clone().multiplyScalar(0.22),
    transparent: true,
    opacity: baseOpacity,
    depthWrite: true,
  });

  // Quầng mờ bao quanh giúp viền nhân vật nhòe mềm như ký ức ngoài tiêu cự
  const haloMat = new THREE.MeshBasicMaterial({
    color: baseColor.clone().lerp(new THREE.Color('#f4efe6'), 0.35),
    transparent: true,
    opacity: baseOpacity * 0.24,
    depthWrite: false,
  });

  const shadowMat = new THREE.MeshBasicMaterial({
    color: '#6e727a',
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });

  const shadow = new THREE.Mesh(geo.shadowDisc, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  group.add(shadow);

  // Chân / tà áo
  const legs = new THREE.Mesh(isTeacher ? geo.teacherLegs : geo.studentLegs, coreMat);
  legs.position.y = isTeacher ? 0.34 : 0.23;
  body.add(legs);

  // Thân & quầng thân
  const torsoY = isTeacher ? 0.94 : 0.66;
  const torso = new THREE.Mesh(isTeacher ? geo.teacherTorso : geo.studentTorso, coreMat);
  torso.position.y = torsoY;
  const haloTorso = new THREE.Mesh(isTeacher ? geo.teacherHaloTorso : geo.studentHaloTorso, haloMat);
  haloTorso.position.y = torsoY;
  body.add(torso, haloTorso);

  // Tay
  const armL = new THREE.Mesh(geo.arm, coreMat);
  armL.position.set(-0.21, torsoY + 0.03, 0);
  const armR = new THREE.Mesh(geo.arm, coreMat);
  armR.position.set(0.21, torsoY + 0.03, 0);
  body.add(armL, armR);

  if (isTeacher) {
    // Sổ giáo án / tập tài liệu mờ trên tay phải giáo viên
    const book = new THREE.Mesh(geo.teacherBook, coreMat);
    book.position.set(0.03, -0.1, 0.07);
    book.rotation.x = 0.35;
    armR.add(book);
  } else if (spec.hasBag) {
    // Cặp đi học sau lưng học sinh
    const bag = new THREE.Mesh(geo.backpack, coreMat);
    bag.position.set(0, torsoY + 0.01, -0.16);
    body.add(bag);
  }

  // Đầu trơn hoàn toàn (không mắt, mũi, miệng) + quầng mờ đầu
  const headY = torsoY + (isTeacher ? 0.44 : 0.36);
  const head = new THREE.Mesh(geo.head, coreMat);
  head.position.y = headY;
  const haloHead = new THREE.Mesh(geo.haloHead, haloMat);
  haloHead.position.y = headY;
  body.add(head, haloHead);

  // Khối tóc đơn giản để phân biệt dáng thầy cô / học sinh từ phía sau & ngang
  const hairCap = new THREE.Mesh(geo.hairShort, coreMat);
  hairCap.rotation.x = -0.18;
  head.add(hairCap);
  if (spec.hairCap === 'bun') {
    const bun = new THREE.Mesh(geo.hairBun, coreMat);
    bun.position.set(0, 0.06, -0.18);
    head.add(bun);
  } else if (spec.hairCap === 'ponytail') {
    const tail = new THREE.Mesh(geo.hairPonytail, coreMat);
    tail.position.set(0, -0.04, -0.19);
    tail.rotation.x = 0.32;
    head.add(tail);
  } else if (spec.hairCap === 'bob') {
    const bob = new THREE.Mesh(geo.hairBun, coreMat);
    bob.scale.set(1.7, 1.3, 1.1);
    bob.position.set(0, -0.05, -0.11);
    head.add(bob);
  }

  const walk: WalkState | undefined = spec.waypoints && spec.waypoints.length >= 2
    ? {
        waypoints: spec.waypoints,
        speed: spec.walkSpeed ?? 0.8,
        segIndex: 0,
        segProgress: 0,
        pauseLeft: (spec.phase % 1) * 1.2,
      }
    : undefined;

  return {
    group,
    body,
    head,
    armL,
    armR,
    coreMat,
    haloMat,
    shadowMat,
    baseOpacity,
    currentOpacity: baseOpacity,
    baseX: spec.x,
    baseY: 0,
    baseZ: spec.z,
    currentYaw: spec.facing,
    walk,
    phase: spec.phase,
  };
}

const m1BackgroundNpcsSet: DressingSet = {
  id: 'm1_background_npcs',
  appliesTo(ctx: DressingCtx): boolean {
    return ctx.dayId.startsWith('d.g06') || ctx.dayId.startsWith('d.g07');
  },
  build(ctx: DressingCtx): THREE.Object3D {
    const root = new THREE.Group();
    root.name = 'dressing:m1_background_npcs';
    const sharedGeo = createSharedGeometries();
    root.userData.sharedGeometries = sharedGeo;

    const animated: AnimatedBgNpc[] = [];
    for (const spec of BG_NPCS) {
      const npc = buildSilhouetteFigure(spec, sharedGeo);
      const y = ctx.world.ground(spec.x, spec.z, 0.5) ?? 0;
      npc.baseY = y;
      npc.group.position.set(spec.x, y, spec.z);
      npc.group.rotation.y = spec.facing;
      root.add(npc.group);
      animated.push(npc);
    }

    ctx.addUpdate((dt, t) => {
      const pPos = ctx.playerPosition?.();
      const blurred = ctx.isMemoryBlurred?.() ?? false;

      for (const npc of animated) {
        // 1. Làm mờ dần khi người chơi tới sát gần hoặc khi cảnh đang nhòe ký ức
        let targetOpacity = npc.baseOpacity;
        if (pPos) {
          const dist = Math.hypot(npc.group.position.x - pPos.x, npc.group.position.z - pPos.z);
          if (dist < 2.6) {
            const fadeT = THREE.MathUtils.clamp((dist - 1.1) / 1.5, 0, 1);
            targetOpacity *= 0.28 + 0.72 * fadeT;
          }
        }
        if (blurred) targetOpacity *= 0.55;
        npc.currentOpacity += (targetOpacity - npc.currentOpacity) * Math.min(1, dt * 6);
        npc.coreMat.opacity = npc.currentOpacity;
        npc.haloMat.opacity = npc.currentOpacity * 0.24;
        npc.shadowMat.opacity = (npc.currentOpacity / npc.baseOpacity) * 0.16;

        // 2. Nhịp thở / gật gù nhẹ
        npc.head.rotation.y = Math.sin(t * 0.65 + npc.phase) * 0.15;
        npc.head.rotation.x = Math.sin(t * 0.9 + npc.phase * 1.3) * 0.06;

        // 3. Đi bộ đa điểm mượt mà (tạm dừng nếu cảnh đang nhòe ký ức)
        if (npc.walk && !blurred) {
          const w = npc.walk;
          if (w.pauseLeft > 0) {
            w.pauseLeft = Math.max(0, w.pauseLeft - dt);
            npc.body.position.y = Math.sin(t * 1.4 + npc.phase) * 0.012;
            npc.armL.rotation.x *= Math.max(0, 1 - dt * 6);
            npc.armR.rotation.x *= Math.max(0, 1 - dt * 6);
          } else {
            const from = w.waypoints[w.segIndex];
            const nextIdx = (w.segIndex + 1) % w.waypoints.length;
            const to = w.waypoints[nextIdx];
            const dx = to.x - from.x;
            const dz = to.z - from.z;
            const segLen = Math.max(0.01, Math.hypot(dx, dz));
            w.segProgress += (w.speed * dt) / segLen;
            if (w.segProgress >= 1) {
              w.segProgress = 0;
              w.segIndex = nextIdx;
              w.pauseLeft = to.pauseSec ?? 1.0;
            }
            const nx = from.x + dx * w.segProgress;
            const nz = from.z + dz * w.segProgress;
            const ny = ctx.world.ground(nx, nz, npc.baseY + 0.5) ?? npc.baseY;
            npc.group.position.set(nx, ny, nz);

            const targetYaw = Math.atan2(dx, dz);
            npc.currentYaw += normalizeAngleDiff(targetYaw, npc.currentYaw) * Math.min(1, dt * 6);
            npc.group.rotation.y = npc.currentYaw;

            const stepPhase = t * 4.8 + npc.phase;
            npc.body.position.y = Math.abs(Math.sin(stepPhase)) * 0.025;
            const swing = Math.sin(stepPhase) * 0.28;
            npc.armL.rotation.x = swing;
            npc.armR.rotation.x = -swing;
          }
        } else {
          npc.body.position.y = Math.sin(t * 1.35 + npc.phase) * 0.014;
          npc.armL.rotation.x = Math.sin(t * 1.05 + npc.phase) * 0.05;
          npc.armR.rotation.x = -Math.sin(t * 1.05 + npc.phase) * 0.05;
        }
      }
    });

    return root;
  },
};

export default m1BackgroundNpcsSet;
