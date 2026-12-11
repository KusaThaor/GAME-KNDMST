/**
 * Scene Hub 2026: phòng trọ đi lại được bằng góc nhìn thứ nhất (chủ dự án chốt 22/11). Số liệu ở config/hubRoom.ts.
 * - WASD/mũi tên đi theo hướng đang nhìn, Shift chạy; va chạm với tường và đồ đạc (hình chữ nhật).
 * - Nhìn: rê chuột về phía nào thì nhìn về phía đó, chỉ trong giới hạn (không quay vòng). Cảm ứng: kéo màn hình.
 * - Lại gần một vật đang ở trong góc nhìn → `nearest()` (game hiện gợi ý E / bấm chuột).
 * - Mở Hộp Kỷ Vật: camera lướt vào cận cảnh miệng hộp; các món trong hộp bấm được qua `pick()`.
 * Đồ trong phòng dựng procedural (D3, PX-50; hàm dựng ở world/props/hub): đồ tĩnh gộp bằng `mergeStatic()`, vật lặp dùng
 * `InstancedMesh`. Tông phòng (preset theo số Ngày đã xong) lấy từ config/hub.ts; bố trí + va chạm ở config/hubRoom.ts.
 * Đèn bàn là vật tự sáng (emissive), không phải nguồn sáng — xem ghi chú ở bộ đèn bên dưới. [K2: ghép N-08 vào khung hub-2026]
 */
import * as THREE from 'three';
import type { RoomDecorStyle } from '../../config/cosmetics';
import type { HubConfig } from '../../config/hub';
import { HUB_ROOM } from '../../config/hubRoom';
import type { Artifact, HubContent } from '../../content/types';
import { flat, toon } from '../../render/materials';
import { mergeStatic } from '../../render/merge';
import { PAL, box } from '../../world/school/props';
import { enableShadows } from '../../world/props/common/helpers';
import { lookScale, speedScale } from '../../core/motionSettings';
import { buildHubDecor } from '../../world/props/hub';
import { lift, makeCurtain, makeDeskLamp, makeGlassFrame, makeLaptop, makeNightWindow, makePaperStack, makeRedNotebook, makeRug, makeRulebook, makeWallFrame } from '../../world/props/hub/room';
import { makeCompactCamera } from '../../world/props/m1/handProps';
import { createPaperBoatGeometry } from '../../world/props/m1/paperBoats';
import { makeRuleBook } from '../../world/props/m1/ruleBook';
import { disposeScene } from '../view';

export interface HubMove { forward: number; strafe: number; run: boolean }
/** Điều khiển một khung hình. Trường nào null = khung này không có (đang có thoại/bảng, hoặc thiết bị không có). */
export interface HubControl {
  move: HubMove | null;
  /** Vị trí con trỏ chuột (NDC, -1..1): nhìn về phía con trỏ. */
  cursor: { x: number; y: number } | null;
  /** Kéo chuột hoặc cảm ứng (px, cộng dồn từ khung trước). */
  drag: { dx: number; dy: number } | null;
  /** Xoay góc nhìn bằng phím mũi tên (-1 quay phải, +1 quay trái). */
  turn?: number;
}
/** Một món trong Hộp Kỷ Vật. `glow` = món kế tiếp (bấm được để về quá khứ); `dim` = chưa tới lượt. */
export interface BoxItemView { id: string; kind: 'artifact' | 'decor'; shape: string; state: 'glow' | 'normal' | 'dim' }
export type HubShot = 'box' | 'window' | 'desk' | 'notebook';
export interface HubPlayer { x: number; z: number; yaw: number; pitch: number }

export interface HubScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  update(dt: number, t: number, ctl?: HubControl): void;
  /** Vật dưới con trỏ (NDC). Hộp đang mở → món trong hộp; ngược lại → đồ trong phòng. */
  pick(ndcX: number, ndcY: number): string | null;
  setHover(id: string | null): void;
  /** Tâm của một vật / một món trong hộp trên màn hình (NDC) — cho bot/test bấm chuột thật. */
  screenPoint(id: string): { x: number; y: number } | null;
  /** Đồ trong phòng gần nhất mà người chơi với tới và đang nhìn về phía nó. null khi hộp đang mở. */
  nearest(): string | null;
  /** Người chơi đứng đủ gần vật này để tương tác. */
  reachable(id: string): boolean;
  readonly player: HubPlayer;
  /** Đặt người chơi tới (x, z), có va chạm; `yaw` = hướng nhìn (0 = về phía cửa sổ). */
  teleport(x: number, z: number, yaw?: number): void;
  setLighting(presetName: string): void;
  /** Kỷ vật đã lên kệ (phòng có thêm một món sau mỗi Trang). */
  setShelf(artifacts: Artifact[]): void;
  /** Mở/đóng Hộp Kỷ Vật: nắp mở và camera lướt vào cận cảnh / lướt về góc nhìn thứ nhất. */
  setBoxOpen(open: boolean): void;
  readonly boxOpen: boolean;
  /** 0 = góc nhìn thứ nhất, 1 = camera đã lướt xong vào cận cảnh hộp. */
  readonly boxBlend: number;
  setBoxItems(items: BoxItemView[]): void;
  /** Bật/tắt vòng sáng và mũi tên gợi ý bấm vào Hộp Kỷ Vật. */
  setBoxHint(visible: boolean): void;
  /** GDD §11: vòng sáng + mũi tên trên Album ở bàn khi hướng dẫn hai phần Album chưa xong. */
  setAlbumHint(visible: boolean): void;
  /** GDD Trang 1 v0.4 §3: kim cương vàng trên cuốn sổ đỏ (Quest 1). */
  setNotebookHint(visible: boolean): void;
  /** Camera đạo diễn của cutscene mở đầu / cận sổ đỏ (null = trả về góc nhìn thứ nhất). */
  setShot(shot: HubShot | null): void;
  /** Áp dụng gói/màu trang trí phòng 2026 theo thời gian thực. */
  setRoomDecor(decor: RoomDecorStyle): void;
  /** Bật / tắt đèn bàn làm việc. */
  toggleLamp(): boolean;
  readonly lampOn: boolean;
  /** Ngồi lên giường / đứng dậy (khỏi giường hoặc ghế). */
  toggleSitting(): boolean;
  /** Ngồi vào ghế bàn học. Đang ngồi ghế thì đi tới/lui là đứng dậy. */
  sitAtDesk(): void;
  readonly isSitting: boolean;
  /** Đang ngồi ở đâu (null = đang đứng). */
  readonly sittingAt: 'bed' | 'chair' | null;
  dispose(): void;
}

const D2R = Math.PI / 180;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
interface Rect { x0: number; x1: number; z0: number; z1: number }

function sharedPropMesh(shape: string | undefined): THREE.Object3D | null {
  switch (shape) {
    case 'camera': {
      const cam = makeCompactCamera();
      cam.scale.setScalar(1.35);
      cam.rotation.y = 0.35;
      return cam;
    }
    case 'rulebook':
    case 'ruleBook':
      return makeRuleBook({ textured: false });
    default:
      return null;
  }
}

function artifactMesh(shape: string | undefined): THREE.Object3D {
  const shared = sharedPropMesh(shape);
  if (shared) return shared;
  switch (shape) {
    case 'paper': { const g = new THREE.Group(); const m = box(0.15, 0.012, 0.2, '#f4ecd2'); m.rotation.y = 0.4; const ink = box(0.08, 0.013, 0.02, '#c0392b'); ink.position.set(0.01, 0.001, 0.03); ink.rotation.y = 0.4; g.add(m, ink); return g; }
    case 'photo': { const g = new THREE.Group(); g.add(box(0.2, 0.01, 0.15, '#f8f4ea')); const p = box(0.16, 0.011, 0.11, '#c9b37a'); p.position.y = 0.001; g.add(p); g.rotation.y = -0.2; return g; }
    case 'boat': {
      const m = new THREE.Mesh(createPaperBoatGeometry(), toon('#e9e1c6', { side: THREE.DoubleSide }));
      m.scale.setScalar(1.25);
      m.rotation.y = 0.5;
      return m;
    }
    case 'sign': {
      const g = new THREE.Group();
      const plank = box(0.22, 0.02, 0.1, '#b98a5a');
      plank.position.y = 0.01;
      const book = makeRuleBook({ textured: false });
      book.scale.setScalar(0.62);
      book.position.set(0.02, 0.02, 0.01);
      book.rotation.y = -0.3;
      g.add(plank, book);
      return g;
    }
    case 'box': {                                         // hộp phấn giấy đã móp (N-08): thân + nắp lệch
      const g = new THREE.Group();
      g.add(lift(box(0.16, 0.065, 0.1, PAL.trim, 0.01), 0.0325));
      const lid = lift(box(0.165, 0.02, 0.105, PAL.wallYellow, 0.006), 0.075); lid.rotation.z = 0.06; g.add(lid);
      g.rotation.y = 0.25; return g;
    }
    default: return box(0.14, 0.1, 0.14, '#c9a56b', 0.02);
  }
}
function decorMesh(shape: string): THREE.Object3D {
  const shared = sharedPropMesh(shape);
  if (shared) return shared;
  const g = new THREE.Group();
  switch (shape) {
    case 'notebooks': { const a = box(0.3, 0.022, 0.22, '#5a7fb5'); const b = box(0.29, 0.022, 0.21, '#6f9b6a'); b.position.set(0.02, 0.022, -0.01); b.rotation.y = 0.12; g.add(a, b); break; }
    case 'scarf': { const a = box(0.3, 0.014, 0.08, '#c8302c'); a.rotation.y = 0.35; const b = box(0.24, 0.015, 0.07, '#b8282a'); b.rotation.y = -0.35; b.position.set(0.02, 0.008, 0.03); g.add(a, b); break; }
    case 'class_photo': { g.add(box(0.19, 0.008, 0.13, '#d8d0bd')); const p = box(0.16, 0.009, 0.09, '#a8adb0'); p.position.y = 0.001; g.add(p); g.rotation.y = 0.15; break; }
    case 'pencil_case': g.add(box(0.2, 0.04, 0.065, '#5b7fa6', 0.01)); g.rotation.y = -0.2; break;
    case 'eraser': g.add(box(0.06, 0.025, 0.035, '#e99ab0', 0.006)); g.rotation.y = 0.6; break;
    case 'ruler': g.add(box(0.26, 0.006, 0.035, '#e8e2c8')); g.rotation.y = -0.5; break;
    default: g.add(box(0.1, 0.05, 0.1, '#bba88a'));
  }
  return g;
}

/** Chỗ đặt từng món trong lòng hộp (toạ độ trong hộp, mét). Lớp dưới: vở, khăn; lớp trên: lưới 4 × 2. */
const DECOR_SLOT: Record<string, [number, number, number]> = {
  'deco.notebooks': [-0.22, 0.045, 0.02], 'deco.scarf': [0.22, 0.04, 0.0],
  'deco.pencil_case': [-0.12, 0.1, -0.15], 'deco.eraser': [0.36, 0.1, -0.15], 'deco.class_photo': [-0.36, 0.09, 0.15], 'deco.ruler': [0.12, 0.09, 0.15],
};
/** Kỷ vật theo thứ tự Trang: Trang 1 ở góc trước-trái (gần người chơi nhất khi cúi nhìn). */
const ART_SLOT: [number, number, number][] = [[-0.36, 0.1, -0.15], [0.12, 0.1, -0.15], [0.36, 0.1, 0.15], [-0.12, 0.1, 0.15]];

/** Id vật tương tác của ghế bàn học (không có trong content/hub.ts: chỉ là chỗ ngồi). */
export const HUB_CHAIR_ID = 'itr.hub.chair';

/** `start`: 'desk' = ngồi ở ghế bàn học (phần mở đầu); 'room' = đứng giữa phòng (đã qua ký ức đầu). */
export function buildHubScene(hub: HubContent, config: HubConfig, opts: { start?: 'desk' | 'room' } = {}): HubScene {
  const R = HUB_ROOM, L = R.layout;
  const W = R.size.w / 2, Dz = R.size.d / 2, H = R.size.h;
  const scene = new THREE.Scene();
  const ambient = new THREE.HemisphereLight('#ffffff', '#9c968e', 1);
  const key = new THREE.DirectionalLight('#ffffff', 1.2);
  key.position.set(-0.8, 4.2, 2.2); key.castShadow = true;                  // cao, giữa phòng, sau lưng người chơi: bóng tủ áo không phủ góc bàn học
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0005; key.shadow.normalBias = 0.03;          // hết vệt sọc (shadow acne) trên cửa, rèm, mặt tủ
  const sc = key.shadow.camera; sc.left = -5; sc.right = 5; sc.top = 5; sc.bottom = -5; sc.near = 0.5; sc.far = 20;
  // Chỉ dùng đúng bộ đèn như cảnh Trang (bán cầu + một đèn hướng): vật liệu toon dùng chung giữa hai cảnh, thêm loại đèn
  // khác (vd. PointLight) làm Three.js phải biên dịch lại mọi shader lúc chuyển cảnh → khựng gần 1 giây khi vào Trang.
  scene.add(ambient, key);

  const room = new THREE.Group(); scene.add(room);
  /** Vật tương tác / vật động: đặt thẳng vào `room` để còn bắt chuột và phóng to khi rê. */
  const put = (m: THREE.Object3D, x: number, y: number, z: number) => { m.position.set(x, y, z); room.add(m); return enableShadows(m); };
  /** Đồ tĩnh: gom vào `decor`, cuối hàm gộp một lần bằng `mergeStatic` (ít lượt vẽ). */
  const decor = new THREE.Group();
  const fix = (m: THREE.Object3D, x: number, y: number, z: number, rotY = 0, rotZ = 0) => { m.position.set(x, y, z); m.rotation.y = rotY; m.rotation.z = rotZ; decor.add(m); return enableShadows(m); };
  const C = R.colors;
  // Vật liệu động của vỏ phòng & đồ trang trí lớn (cho phép đổi màu trực tiếp khi trang trí phòng 2026).
  const floorMat = toon(C.floor);
  const wallMat = toon(C.wall);
  const wallSideMat = toon(C.wall_side);
  const bedMat = toon(C.bed);
  const curtainMat = toon(C.curtain);
  const mkColoredBox = (w: number, h: number, d: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  };
  // Vỏ phòng chỉ NHẬN bóng: nếu trần/tường đổ bóng thì đèn hướng (đặt trên cao) bị trần che hết → cả phòng nằm trong bóng,
  // chỉ còn đèn bán cầu → tối và ngả màu (một nguyên nhân của ám vàng trước K2).
  const shell = (m: THREE.Mesh, x: number, y: number, z: number) => { fix(m, x, y, z); m.castShadow = false; return m; };
  shell(mkColoredBox(R.size.w, 0.1, R.size.d, floorMat), 0, -0.05, 0);                  // sàn
  shell(box(R.size.w, 0.08, R.size.d, C.ceiling), 0, H + 0.04, 0);                    // trần
  shell(mkColoredBox(R.size.w, H, 0.12, wallMat), 0, H / 2, -Dz - 0.06);              // tường có cửa sổ
  shell(mkColoredBox(R.size.w, H, 0.12, wallMat), 0, H / 2, Dz + 0.06);               // tường sau lưng
  shell(mkColoredBox(0.12, H, R.size.d, wallSideMat), -W - 0.06, H / 2, 0);           // tường trái
  shell(mkColoredBox(0.12, H, R.size.d, wallSideMat), W + 0.06, H / 2, 0);            // tường phải
  // cửa sổ (N-08): khung tĩnh gộp; ô kính + trăng sao đổi theo preset
  const WX = L.window.x, WIN_Y = 1.65 - 0.08 - 1.1 / 2, WZ = -Dz + 0.05;
  const win = makeNightWindow(1.5, 1.1);
  fix(win.frame, WX, WIN_Y, WZ);
  win.pane.position.add(new THREE.Vector3(WX, WIN_Y, WZ)); room.add(win.pane);
  win.sky.position.set(WX, WIN_Y, WZ); room.add(win.sky);
  fix(box(2.5, 0.03, 0.03, PAL.trunkDark), WX, 2.38, -Dz + 0.12);                     // thanh treo rèm
  for (const dx of [-1.05, 1.05]) {
    const c = makeCurtain(0.4, 1.44, 6, C.curtain);
    c.material = curtainMat;
    c.position.set(WX + dx, 0.92, -Dz + 0.11);
    room.add(c);
  }
  // khung ảnh tường (N-08) — góc trái tường cửa sổ, trên Hộp Kỷ Vật
  fix(makeWallFrame(0.46, 0.34, '#9db7c9'), -2.65, 1.58, -Dz, 0, 0.02);
  fix(makeWallFrame(0.3, 0.4, '#e2d3bd'), -2.03, 1.83, -Dz, 0, -0.03);
  fix(makeWallFrame(0.36, 0.26, PAL.leaf2), -2.13, 1.38, -Dz, 0, 0.015);
  const rug = makeRug(1.4, 0.95, C.rug);
  const rugMats: THREE.MeshToonMaterial[] = [];
  rug.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = (m.material as THREE.MeshToonMaterial).clone();
    m.material = mat;
    rugMats.push(mat);
  });
  fix(rug, L.rug.x, 0, L.rug.z);                                                      // thảm giữa phòng
  // giường sát tường phải, đầu giường phía sau lưng
  const bedBox = mkColoredBox(1.5, 0.42, 2.2, bedMat);
  fix(bedBox, L.bed.x, 0.21, L.bed.z);
  fix(box(0.6, 0.12, 0.4, C.pillow, 0.05), L.bed.x, 0.48, L.bed.z + 0.8);

  // ---- Vật trang trí 3D mở khóa thêm (đồng bộ với Trang Trí Phòng 2026) ----
  const deskPlantGroup = new THREE.Group();
  {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.048, 0.09, 12), toon('#c87654'));
    pot.position.y = 0.045;
    const leafMat = toon('#65a86b');
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const lf = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), leafMat);
      lf.scale.set(1.2, 0.55, 0.7);
      lf.position.set(Math.cos(a) * 0.04, 0.105 + (i % 2) * 0.02, Math.sin(a) * 0.04);
      deskPlantGroup.add(lf);
    }
    const flower = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), toon('#f28599'));
    flower.position.set(0, 0.135, 0);
    deskPlantGroup.add(pot, flower);
    deskPlantGroup.position.set(L.desk.x - 0.8, 0.82, L.desk.z - 0.16);
    deskPlantGroup.visible = false;
    room.add(deskPlantGroup);
  }

  const catPlushGroup = new THREE.Group();
  {
    const fur = toon('#f5cfa0');
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), fur);
    body.scale.set(1.1, 0.85, 1.3); body.position.y = 0.09;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), fur);
    head.position.set(0, 0.17, 0.1);
    const earMat = toon('#e89aa8');
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.05, 6), earMat);
      ear.position.set(s * 0.048, 0.24, 0.09);
      catPlushGroup.add(ear);
    }
    catPlushGroup.add(body, head);
    catPlushGroup.position.set(L.bed.x - 0.18, 0.42, L.bed.z + 0.3);
    catPlushGroup.rotation.y = -0.5;
    catPlushGroup.visible = false;
    room.add(catPlushGroup);
  }

  const rocketGroup = new THREE.Group();
  {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.22, 12), toon('#fffdf6'));
    body.position.y = 0.11;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.09, 12), toon('#d8332a'));
    nose.position.y = 0.265;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const fin = box(0.015, 0.07, 0.05, '#d8332a');
      fin.position.set(Math.cos(a) * 0.05, 0.035, Math.sin(a) * 0.05);
      fin.rotation.y = -a;
      rocketGroup.add(fin);
    }
    rocketGroup.add(body, nose);
    rocketGroup.position.set(L.shelf.x - 0.55, 1.45 + 0.55 + 0.025, -Dz + 0.16);
    rocketGroup.visible = false;
    room.add(rocketGroup);
  }

  const fairyLightsGroup = new THREE.Group();
  {
    const bulbMat = flat('#ffe47a');
    for (let i = 0; i < 11; i++) {
      const u = i / 10;
      const x = -2.1 + u * 4.2;
      const sag = Math.sin(u * Math.PI) * 0.16;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), bulbMat);
      b.position.set(x, 2.34 - sag, -Dz + 0.09);
      fairyLightsGroup.add(b);
    }
    fairyLightsGroup.visible = false;
    room.add(fairyLightsGroup);
  }
  // bàn học dưới kệ
  fix(box(1.9, 0.08, 0.8, C.desk), L.desk.x, 0.78, L.desk.z);
  for (const [dx, dz] of [[-0.85, -0.3], [0.85, -0.3], [-0.85, 0.3], [0.85, 0.3]]) fix(box(0.08, 0.76, 0.08, C.desk_leg), L.desk.x + dx, 0.38, L.desk.z + dz);
  fix(makeGlassFrame(0.2, 0.15), L.frame.x, 0.82, L.frame.z, 0.1);                    // khung kính trên bàn (N-08)
  fix(makePaperStack(), L.papers.x, 0.82, L.papers.z, 0.12);                          // xấp giấy trắng
  // đèn bàn: vật tự sáng (emissive), KHÔNG phải nguồn sáng. Độ sáng = preset.lamp (setLighting).
  const lamp = put(makeDeskLamp(), L.desk.x + 0.7, 0.82, L.desk.z - 0.2);
  const lampShade = lamp.getObjectByName('lamp:shade') as THREE.Mesh, lampBulb = lamp.getObjectByName('lamp:bulb') as THREE.Mesh;
  lampShade.material = (lampShade.material as THREE.MeshToonMaterial).clone();
  lampBulb.material = (lampBulb.material as THREE.MeshBasicMaterial).clone();
  const shadeMat = lampShade.material as THREE.MeshToonMaterial, bulbMat = lampBulb.material as THREE.MeshBasicMaterial;
  const BULB_OFF = new THREE.Color('#bdb6a8'), BULB_ON = new THREE.Color('#fff1c8');
  // vầng sáng đèn hắt trên mặt bàn: đĩa phẳng trong suốt (không phải nguồn sáng), độ đậm theo preset.lamp
  const glowMat = new THREE.MeshBasicMaterial({ color: '#ffe2b0', transparent: true, opacity: 0, depthWrite: false });
  glowMat.userData.outlineParameters = { visible: false };
  const lampGlow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 28), glowMat);
  lampGlow.name = 'lamp:glow'; lampGlow.rotation.x = -Math.PI / 2;
  lampGlow.position.set(L.desk.x + 0.55, 0.823, L.desk.z - 0.05); lampGlow.scale.set(1, 0.85, 1); lampGlow.renderOrder = 1;
  room.add(lampGlow);
  let lampOn = true;
  function setLampState(on: boolean) {
    lampOn = on;
    shadeMat.emissiveIntensity = on ? 1 : 0;
    bulbMat.color.copy(on ? BULB_ON : BULB_OFF);
    lampGlow.visible = on;
    glowMat.opacity = on ? 0.22 : 0;
  }
  // đồ trang trí K2 (kệ sách, tủ áo, ghế, cửa, cây, đèn trần, bảng ghim, móc balo) — gộp riêng một nhóm
  room.add(mergeStatic(buildHubDecor(R.decor)));

  // ---- vật tương tác trong phòng (id khớp content/hub.ts) ----
  const items = new Map<string, THREE.Object3D>();
  const spots = new Map<string, { x: number; z: number }>();
  // Hộp Kỷ Vật: thùng carton rỗng ruột, nắp bản lề ở cạnh sau; đặt hơi xoay ra giữa phòng
  const BW = 1.0, BD = 0.7, BH = 0.42, T = 0.03;
  const boxGroup = new THREE.Group();
  const cardboard = '#b08355';
  const bottom = box(BW, T, BD, cardboard); bottom.position.y = T / 2;
  const front = box(BW, BH, T, cardboard); front.position.set(0, BH / 2, BD / 2 - T / 2);
  const back = box(BW, BH, T, cardboard); back.position.set(0, BH / 2, -BD / 2 + T / 2);
  const left = box(T, BH, BD, cardboard); left.position.set(-BW / 2 + T / 2, BH / 2, 0);
  const right = box(T, BH, BD, cardboard); right.position.set(BW / 2 - T / 2, BH / 2, 0);
  const tape = box(0.5, 0.06, 0.005, '#e2c25a'); tape.position.set(0, BH - 0.06, BD / 2 + 0.002);
  boxGroup.add(bottom, front, back, left, right, tape);
  const lidPivot = new THREE.Group(); lidPivot.position.set(0, BH, -BD / 2);
  const lid = box(BW + 0.04, 0.025, BD + 0.04, '#c4955f'); lid.position.set(0, 0.0125, (BD + 0.04) / 2 - 0.02);
  lidPivot.add(lid); boxGroup.add(lidPivot);
  const contents = new THREE.Group(); boxGroup.add(contents);
  boxGroup.rotation.y = 0.35;
  items.set('itr.hub.memory_box', put(boxGroup, L.memory_box.x, 0, L.memory_box.z));
  spots.set('itr.hub.memory_box', L.memory_box);
  put(makeLaptop(), L.laptop.x, 0.82, L.laptop.z);                                    // laptop trang trí trên bàn học
  const NB = L.notebook;
  items.set('itr.hub.notebook', put(makeRedNotebook(), NB.x, 0.82, NB.z)); spots.set('itr.hub.notebook', NB);
  items.set('itr.hub.phone', put(box(0.16, 0.025, 0.3, '#2c2f36', 0.01), L.phone.x, 0.835, L.phone.z)); spots.set('itr.hub.phone', L.phone);
  const shelf = new THREE.Group();
  shelf.add(box(1.8, 0.05, 0.3, C.shelf));
  const plank2 = box(1.8, 0.05, 0.3, C.shelf); plank2.position.y = 0.55; shelf.add(plank2);
  items.set('itr.hub.shelf', put(shelf, L.shelf.x, 1.45, -Dz + 0.16)); spots.set('itr.hub.shelf', L.shelf);
  enableShadows(shelf, { cast: false });                                             // ván treo mỏng: bóng của nó phủ tối cả mảng tường sau bàn
  // Sổ luật Căn cứ (N-08, Kết demo Bước 1): đứng ở đầu phải tấm ván dưới, hơi xoay và nhô ra phía trước.
  const rulebook = put(makeRulebook(), L.rulebook.x, 1.45 + 0.025, -Dz + 0.18);
  rulebook.rotation.y = 0.3;
  items.set('itr.hub.rulebook', rulebook); spots.set('itr.hub.rulebook', L.rulebook);
  // Đèn bàn có thể bật / tắt
  items.set('itr.hub.lamp', lamp); spots.set('itr.hub.lamp', { x: L.desk.x + 0.7, z: L.desk.z - 0.2 });
  // Giường ngủ có thể nằm / ngồi nghỉ
  const bedHit = put(box(1.5, 0.5, 2.2, '#000000', 0), L.bed.x, 0.25, L.bed.z);
  bedHit.visible = false;
  items.set('itr.hub.bed', bedHit); spots.set('itr.hub.bed', { x: L.bed.x - 0.55, z: L.bed.z });
  // Ghế bàn học: bấm để ngồi. Hình ghế nằm trong đồ gộp, đây chỉ là khối bắt chuột/chạm.
  const chair = R.decor.chair;
  const chairHit = put(box(0.46, 0.88, 0.46, '#000000', 0), chair.x, 0.44, chair.z);
  chairHit.visible = false;
  items.set(HUB_CHAIR_ID, chairHit); spots.set(HUB_CHAIR_ID, { x: chair.x, z: chair.z });
  // Sách lưu bút trên kệ sách tường trái (decor.bookshelf x = -3.34)
  const bookProp = makeRulebook();
  bookProp.scale.setScalar(0.85);
  bookProp.rotation.y = Math.PI / 2 + 0.15;
  const bookItem = put(bookProp, -3.22, 1.05, -0.6);
  items.set('itr.hub.book', bookItem); spots.set('itr.hub.book', { x: -2.85, z: -0.6 });

  for (const it of hub.interactables) if (!items.has(it.id)) {
    const p = { x: it.position?.[0] ?? 0, z: it.position?.[1] ?? 0 };
    items.set(it.id, put(box(0.3, 0.3, 0.3, '#c0b090'), p.x, 0.15, p.z)); spots.set(it.id, p);
  }
  const shelfItems = new THREE.Group(); shelfItems.position.set(L.shelf.x, 1.48, -Dz + 0.16); room.add(shelfItems);

  // Vòng sáng + mũi tên nổi gợi ý bấm vào Hộp Kỷ Vật lúc mở đầu.
  const boxHintRingMat = flat('#f2b53a', { transparent: true, opacity: 0.85 });
  const boxHintRing = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.84, 36), boxHintRingMat);
  boxHintRing.rotation.x = -Math.PI / 2; boxHintRing.position.y = 0.025;
  const boxHintGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), toon('#f2b53a', { emissive: '#9a6200' }));
  boxHintGem.position.y = 0.85;
  const boxHintGroup = new THREE.Group();
  boxHintGroup.name = 'hub:box-hint';
  boxHintGroup.position.set(L.memory_box.x, 0, L.memory_box.z);
  boxHintGroup.add(boxHintRing, boxHintGem);
  boxHintGroup.visible = false;
  room.add(boxHintGroup);
  // Cùng kiểu cho Album trên bàn (GDD §11): vòng nằm trên mặt bàn quanh cuốn Album, mũi tên nổi phía trên.
  const albumHintRingMat = flat('#f2b53a', { transparent: true, opacity: 0.85 });
  const albumHintRing = new THREE.Mesh(new THREE.RingGeometry(0.265, 0.3, 32), albumHintRingMat);
  albumHintRing.rotation.x = -Math.PI / 2; albumHintRing.position.y = 0.905;
  const albumHintGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), toon('#f2b53a', { emissive: '#9a6200' }));
  albumHintGem.position.y = 1.3;
  const albumHintGroup = new THREE.Group();
  albumHintGroup.name = 'hub:album-hint';
  albumHintGroup.position.set(L.album.x, 0, L.album.z);
  albumHintGroup.add(albumHintRing, albumHintGem);
  albumHintGroup.visible = false;
  room.add(albumHintGroup);
  const nbHintRingMat = flat('#f2b53a', { transparent: true, opacity: 0.85 });
  const nbHintRing = new THREE.Mesh(new THREE.RingGeometry(0.265, 0.3, 32), nbHintRingMat);
  nbHintRing.rotation.x = -Math.PI / 2; nbHintRing.position.y = 0.87;
  const nbHintGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), toon('#f2b53a', { emissive: '#9a6200' }));
  nbHintGem.position.y = 1.2;
  const nbHintGroup = new THREE.Group();
  nbHintGroup.name = 'hub:notebook-hint';
  nbHintGroup.position.set(NB.x, 0, NB.z);
  nbHintGroup.add(nbHintRing, nbHintGem);
  nbHintGroup.visible = false;
  room.add(nbHintGroup);

  room.add(mergeStatic(decor));

  // ---- va chạm: đồ đạc là hình chữ nhật (hộp xoay → lấy khung bao) ----
  const rot = boxGroup.rotation.y, bhx = (Math.abs(Math.cos(rot)) * BW + Math.abs(Math.sin(rot)) * BD) / 2, bhz = (Math.abs(Math.sin(rot)) * BW + Math.abs(Math.cos(rot)) * BD) / 2;
  const rects: Rect[] = [
    { x0: L.memory_box.x - bhx, x1: L.memory_box.x + bhx, z0: L.memory_box.z - bhz, z1: L.memory_box.z + bhz },
    { x0: L.desk.x - 0.95, x1: L.desk.x + 0.95, z0: L.desk.z - 0.4, z1: L.desk.z + 0.4 },
    { x0: L.bed.x - 0.75, x1: L.bed.x + 0.75, z0: L.bed.z - 1.1, z1: L.bed.z + 1.1 },
    ...R.colliders,
  ];
  const body = R.move.body_radius;
  const p: HubPlayer = { x: R.return_point.x, z: R.return_point.z, yaw: 0, pitch: R.look.base_pitch_deg * D2R };
  let bodyYaw = p.yaw;
  let yawT = p.yaw, pitchT = p.pitch;
  let pitchBase = p.pitch;
  function settle(x: number, z: number) {
    let nx = clamp(x, -W + body, W - body), nz = clamp(z, -Dz + body, Dz - body);
    for (const r of rects) {
      const x0 = r.x0 - body, x1 = r.x1 + body, z0 = r.z0 - body, z1 = r.z1 + body;
      if (nx <= x0 || nx >= x1 || nz <= z0 || nz >= z1) continue;
      const pen = [nx - x0, x1 - nx, nz - z0, z1 - nz], m = Math.min(...pen);
      if (m === pen[0]) nx = x0; else if (m === pen[1]) nx = x1; else if (m === pen[2]) nz = z0; else nz = z1;
    }
    p.x = nx; p.z = nz;
  }

  // ---- camera: góc nhìn thứ nhất ↔ cận cảnh miệng hộp ----
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 60);
  camera.rotation.order = 'YXZ';
  const fpPos = new THREE.Vector3(), fpQ = new THREE.Quaternion(), fpE = new THREE.Euler(0, 0, 0, 'YXZ');
  const boxCamPos = new THREE.Vector3(0, 1.15, 0.55).applyAxisAngle(new THREE.Vector3(0, 1, 0), rot).add(new THREE.Vector3(L.memory_box.x, 0, L.memory_box.z));
  // lookAt của camera quay trục −Z về phía mục tiêu (Object3D thường quay +Z) → phải dùng một camera tạm
  const boxCamQ = (() => { const o = new THREE.PerspectiveCamera(); o.position.copy(boxCamPos); o.lookAt(L.memory_box.x, 0.12, L.memory_box.z); return o.quaternion.clone(); })();
  let boxOpen = false, blend = 0;
  // Camera đạo diễn (cutscene mở đầu): trượt mượt từ góc nhìn hiện tại tới khung đã đặt.
  const SHOTS: Record<HubShot, { pos: [number, number, number]; look: [number, number, number] }> = {
    box: { pos: [-1.55, 1.25, -0.75], look: [L.memory_box.x, 0.3, L.memory_box.z] },
    window: { pos: [0.4, 1.55, 1.3], look: [L.window.x, 1.5, L.window.z] },
    desk: { pos: [0.7, 1.45, -0.6], look: [1.8, 0.85, -2.0] },
    notebook: { pos: [1.45, 1.28, -1.3], look: [1.66, 0.82, -1.92] },
  };
  const shotQ = Object.fromEntries((Object.keys(SHOTS) as HubShot[]).map((k) => {
    const o = new THREE.PerspectiveCamera(); o.position.set(...SHOTS[k].pos); o.lookAt(...SHOTS[k].look);
    return [k, o.quaternion.clone()];
  })) as Record<HubShot, THREE.Quaternion>;
  let shot: HubShot | null = null, lastShot: HubShot | null = null, shotBlend = 0;
  const shotPos = new THREE.Vector3(), shotCur = new THREE.Quaternion();
  let eyeHeight: number = R.eye_height;
  let sitting = false, sittingAt: 'bed' | 'chair' | null = null;
  function setSittingState(sit: boolean) {
    sitting = sit;
    if (sit) {
      sittingAt = 'bed';
      settle(L.bed.x - 0.55, L.bed.z);
      bodyYaw = -Math.PI / 2;
      yawT = -Math.PI / 2;
      pitchBase = -0.05;
      pitchT = -0.05;
      eyeHeight = 0.98;
    } else {
      eyeHeight = R.eye_height;
      pitchBase = base;
      // đứng dậy khỏi ghế bàn học: lùi nửa bước ra khỏi ghế rồi mới đi (ghế là vật cản)
      if (sittingAt === 'chair') { settle(R.seat.x, R.seat.z + 0.75); bodyYaw = yawT = p.yaw; }
      sittingAt = null;
    }
  }

  const lookCfg = R.look;
  const pUp = lookCfg.pitch_up_deg * D2R, pDown = -lookCfg.pitch_down_deg * D2R, base = lookCfg.base_pitch_deg * D2R;
  const curve = (v: number) => { const a = Math.abs(v); return a <= lookCfg.dead_zone ? 0 : Math.sign(v) * Math.min(1, (a - lookCfg.dead_zone) / (1 - lookCfg.dead_zone)); };
  const forwardOf = (yaw: number) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
  /** Điểm nhìn đầu tiên của phòng: ngồi trên ghế bàn học, mắt hơi cúi nhìn vào bàn (R.seat). */
  function sitAtDesk() {
    const S = R.seat;
    sitting = true; sittingAt = 'chair';
    p.x = S.x; p.z = S.z;
    p.yaw = bodyYaw = yawT = 0;                       // 0 = hướng tường z âm (bàn học, cửa sổ)
    p.pitch = pitchBase = pitchT = S.pitch_deg * D2R;
    eyeHeight = S.eye_height;
  }
  if ((opts.start ?? 'desk') === 'desk') sitAtDesk();
  function placeCamera() {
    fpPos.set(p.x, eyeHeight, p.z);
    fpE.set(p.pitch, p.yaw, 0, 'YXZ'); fpQ.setFromEuler(fpE);
    const e = blend * blend * (3 - 2 * blend);
    camera.position.lerpVectors(fpPos, boxCamPos, e);
    camera.quaternion.slerpQuaternions(fpQ, boxCamQ, e);
    if (shotBlend > 0.001) {
      const k = shotBlend * shotBlend * (3 - 2 * shotBlend), cur = shot ?? lastShot;
      if (cur) {
        shotPos.set(...SHOTS[cur].pos);
        camera.position.lerp(shotPos, k);
        shotCur.copy(shotQ[cur]);
        camera.quaternion.slerp(shotCur, k);
      }
    }
  }
  placeCamera();

  // ---- món trong hộp ----
  interface BoxItem { obj: THREE.Object3D; mats: THREE.MeshToonMaterial[]; state: BoxItemView['state']; baseY: number }
  const boxItems = new Map<string, BoxItem>();
  function clearBoxItems() {
    for (const it of boxItems.values()) { contents.remove(it.obj); it.obj.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); it.mats.forEach((m) => { m.map?.dispose(); m.dispose(); }); }
    boxItems.clear();
  }

  const ray = new THREE.Raycaster();
  let hover: string | null = null;
  const hit = (objs: Iterable<[string, THREE.Object3D]>, x: number, y: number) => {
    ray.setFromCamera(new THREE.Vector2(x, y), camera);
    let best: string | null = null, bestD = Infinity;
    for (const [id, obj] of objs) {
      const h = ray.intersectObject(obj, true)[0];
      if (h && h.distance < bestD) { best = id; bestD = h.distance; }
    }
    return best;
  };
  const distTo = (id: string) => { const s = spots.get(id); return s ? Math.hypot(s.x - p.x, s.z - p.z) : Infinity; };

  return {
    scene, camera,
    get player() { return { ...p }; },
    get boxOpen() { return boxOpen; },
    get boxBlend() { return blend; },
    toggleLamp() {
      setLampState(!lampOn);
      return lampOn;
    },
    get lampOn() { return lampOn; },
    toggleSitting() {
      setSittingState(!sitting);
      return sitting;
    },
    sitAtDesk() { sitAtDesk(); placeCamera(); },
    get isSitting() { return sitting; },
    get sittingAt() { return sittingAt; },
    update(dt, t, ctl) {
      // 1. Kéo chuột hoặc chạm cảm ứng (drag): xoay góc nhìn 360 độ tự do
      if (ctl?.drag && (ctl.drag.dx || ctl.drag.dy)) {
        const ls = lookScale();
        bodyYaw -= ctl.drag.dx * lookCfg.touch_deg_per_px * ls * D2R;
        pitchBase = clamp(pitchBase - ctl.drag.dy * lookCfg.touch_deg_per_px * ls * D2R, pDown, pUp);
      }
      // 2. Phím mũi tên (ArrowLeft / ArrowRight): xoay người 360 độ mượt mà
      if (ctl?.turn) {
        bodyYaw += ctl.turn * 2.5 * lookScale() * dt;
      }
      // 3. Rê chuột (cursor): liếc nhìn tự nhiên theo vị trí con trỏ chuột trong góc cố định (±35°, thu hẹp theo độ nhạy),
      // TUYỆT ĐỐI KHÔNG quay vòng vòng liên tục khi chuột ở mép màn hình.
      if (ctl?.cursor && !boxOpen) {
        // Độ nhạy thấp = cùng một quãng rê chuột thì xoay ít hơn. Trên 100% giữ biên độ gốc. Trục dọc giữ sàn cao để vẫn cúi nhìn được bàn.
        const ls = Math.min(1, lookScale()), floor = lookCfg.cursor_min_scale;
        const cy = curve(ctl.cursor.y) * Math.max(floor.pitch, ls);
        pitchT = cy >= 0 ? pitchBase + cy * (pUp - pitchBase) : pitchBase + cy * (pitchBase - pDown);
        const headYaw = -curve(ctl.cursor.x) * (lookCfg.cursor_yaw_deg * D2R) * Math.max(floor.yaw, ls);
        yawT = bodyYaw + headYaw;
      } else {
        yawT = bodyYaw;
        pitchT = pitchBase;
      }
      const k = 1 - Math.exp(-lookCfg.follow * dt);
      p.yaw += (yawT - p.yaw) * k; p.pitch += (pitchT - p.pitch) * k;
      const mv = ctl?.move;
      if (mv && sitting && (mv.forward || mv.strafe)) {
        setSittingState(false);
      }
      if (mv && !boxOpen && (mv.forward || mv.strafe)) {
        const f = forwardOf(p.yaw), r = { x: -f.z, z: f.x };
        const len = Math.hypot(mv.forward, mv.strafe) || 1;
        const sp = (mv.run ? R.move.run : R.move.walk) * speedScale() * dt / Math.max(1, len);
        settle(p.x + (f.x * mv.forward + r.x * mv.strafe) * sp, p.z + (f.z * mv.forward + r.z * mv.strafe) * sp);
      }
      blend = clamp(blend + (boxOpen ? 1 : -1) * dt * 1.8, 0, 1);
      shotBlend = clamp(shotBlend + (shot ? 1 : -1) * dt * 0.9, 0, 1);
      placeCamera();
      lidPivot.rotation.x = THREE.MathUtils.lerp(lidPivot.rotation.x, boxOpen ? -1.9 : 0, 0.12);
      for (const [id, obj] of items) {
        const k2 = id === hover && !boxOpen ? (id === 'itr.hub.memory_box' ? 1.03 : 1.06 + Math.sin(t * 6) * 0.012) : 1;
        obj.scale.setScalar(THREE.MathUtils.lerp(obj.scale.x, k2, 0.25));
      }
      if (boxHintGroup.visible) {
        boxHintGem.rotation.y = t * 1.8;
        boxHintGem.position.y = 0.85 + Math.sin(t * 3) * 0.06;
        boxHintRingMat.opacity = 0.5 + 0.35 * (0.5 + 0.5 * Math.sin(t * 4));
      }
      if (nbHintGroup.visible) {
        nbHintGem.rotation.y = t * 1.8;
        nbHintGem.position.y = 1.2 + Math.sin(t * 3) * 0.05;
        nbHintRingMat.opacity = 0.5 + 0.35 * (0.5 + 0.5 * Math.sin(t * 4));
      }
      if (albumHintGroup.visible) {
        albumHintGem.rotation.y = t * 1.8;
        albumHintGem.position.y = 1.3 + Math.sin(t * 3) * 0.05;
        albumHintRingMat.opacity = 0.5 + 0.35 * (0.5 + 0.5 * Math.sin(t * 4));
      }
      for (const [id, it] of boxItems) {
        const s = id === hover && boxOpen ? 1.15 : 1;
        it.obj.scale.setScalar(THREE.MathUtils.lerp(it.obj.scale.x, s, 0.25));
        if (it.state === 'glow') {
          const g = 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(t * 4));
          it.mats.forEach((m) => { m.emissiveIntensity = g; });
          it.obj.position.y = it.baseY + 0.012 * (0.5 + 0.5 * Math.sin(t * 3));
        }
      }
    },
    pick(x, y) {
      // hộp đang mở: chỉ chọn món trong hộp, và chỉ khi camera đã lướt gần tới cận cảnh
      if (boxOpen) return blend > 0.6 ? hit([...boxItems].map(([id, it]) => [id, it.obj] as [string, THREE.Object3D]), x, y) : null;
      // đang ngồi ghế thì ghế ở ngay dưới mắt: không để nó chắn cú bấm vào đồ trên bàn
      return hit(sittingAt === 'chair' ? [...items].filter(([id]) => id !== HUB_CHAIR_ID) : items, x, y);
    },
    setHover(id) { hover = id; },
    screenPoint(id) {
      const obj = items.get(id) ?? boxItems.get(id)?.obj;
      if (!obj) return null;
      const c = new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3()).project(camera);
      if (c.z > 1 || Math.abs(c.x) > 1 || Math.abs(c.y) > 1) return null;   // sau lưng camera / ngoài khung hình
      return { x: c.x, y: c.y };
    },
    nearest() {
      if (boxOpen) return null;
      const f = forwardOf(p.yaw), cone = Math.cos(R.view_cone_deg * D2R);
      let best: string | null = null, bestD = Infinity;
      for (const [id, s] of spots) {
        if (id === HUB_CHAIR_ID) continue;                       // ghế xét riêng bên dưới
        const dx = s.x - p.x, dz = s.z - p.z, d = Math.hypot(dx, dz);
        if (d > R.reach || d >= bestD) continue;
        if (d > 0.3 && (dx * f.x + dz * f.z) / d < cone) continue;
        best = id; bestD = d;
      }
      // Ghế: chỉ gợi ý khi đang nhìn thẳng vào ghế, hoặc không còn vật nào khác trước mặt — để không tranh với Album trên bàn.
      if (sittingAt !== 'chair' && distTo(HUB_CHAIR_ID) <= R.reach) {
        if (hit(items, 0, 0) === HUB_CHAIR_ID) return HUB_CHAIR_ID;
        const s = spots.get(HUB_CHAIR_ID)!, dx = s.x - p.x, dz = s.z - p.z, d = Math.hypot(dx, dz);
        if (!best && (d <= 0.3 || (dx * f.x + dz * f.z) / d >= cone)) return HUB_CHAIR_ID;
      }
      return best;
    },
    reachable(id) { return distTo(id) <= R.reach; },
    teleport(x, z, yaw) {
      if (sitting) { sitting = false; sittingAt = null; eyeHeight = R.eye_height; pitchBase = base; }
      settle(x, z);
      if (yaw !== undefined) { p.yaw = yawT = bodyYaw = yaw; }
      placeCamera();
    },
    setLighting(name) {
      const pr = config.presets[name] ?? Object.values(config.presets)[0];
      if (!pr) return;
      scene.background = new THREE.Color(pr.background);
      ambient.color.set(pr.ambient); ambient.groundColor.set(pr.ground); ambient.intensity = pr.ambientIntensity;
      key.color.set(pr.key); key.intensity = pr.keyIntensity;
      win.pane.material.color.set(config.window_colors[pr.window]);
      win.sky.visible = pr.window === 'night';
      const lampK = clamp(pr.lamp, 0, 1);
      lampOn = lampK > 0;
      shadeMat.emissiveIntensity = lampK;
      bulbMat.color.copy(BULB_OFF).lerp(BULB_ON, lampK);
      glowMat.opacity = 0.22 * lampK; lampGlow.visible = lampK > 0;
    },
    setShelf(artifacts) {
      for (const c of [...shelfItems.children]) { shelfItems.remove(c); c.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); }
      artifacts.forEach((a, i) => {
        const m = artifactMesh(a.shape);
        m.scale.setScalar(1.4);
        m.position.x += -0.6 + (i % 5) * 0.3; m.position.y += i >= 5 ? 0.6 : 0.03;
        shelfItems.add(m);
      });
    },
    setBoxOpen(open) { boxOpen = open; if (!open) hover = null; },
    setBoxHint(visible) { boxHintGroup.visible = visible; },
    setAlbumHint(visible) { albumHintGroup.visible = visible; },
    setNotebookHint(visible) { nbHintGroup.visible = visible; },
    setShot(next) { if (next) lastShot = next; shot = next; },
    setRoomDecor(d) {
      wallMat.color.set(d.wallColor);
      wallSideMat.color.set(d.wallColor).multiplyScalar(0.95);
      floorMat.color.set(d.floorColor);
      curtainMat.color.set(d.curtainColor);
      bedMat.color.set(d.bedColor);
      rugMats.forEach((m, i) => { if (d.rugColors[i]) m.color.set(d.rugColors[i]); });
      fairyLightsGroup.visible = d.accentFairyLights;
      deskPlantGroup.visible = d.accentDeskPlant;
      rocketGroup.visible = d.accentRocket;
      catPlushGroup.visible = d.accentCatPlush;
    },
    setBoxItems(list) {
      clearBoxItems();
      let artIndex = 0;
      for (const v of list) {
        const obj = v.kind === 'artifact' ? artifactMesh(v.shape) : decorMesh(v.shape);
        const slot = v.kind === 'artifact' ? ART_SLOT[artIndex++ % ART_SLOT.length] : DECOR_SLOT[v.id] ?? [0, 0.1, 0];
        obj.position.set(slot[0], slot[1], slot[2]);
        obj.userData.id = v.id;
        const mats: THREE.MeshToonMaterial[] = [];
        obj.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          const m = (mesh.material as THREE.MeshToonMaterial).clone();
          if (v.state === 'dim') m.color.multiplyScalar(0.42);
          if (v.state === 'glow') { m.emissive = new THREE.Color('#ffcf5a'); m.emissiveIntensity = 0.5; }
          mesh.material = m; mats.push(m);
        });
        contents.add(obj);
        boxItems.set(v.id, { obj, mats, state: v.state, baseY: slot[1] });
      }
    },
    dispose() { clearBoxItems(); disposeScene(scene); },
  };
}
