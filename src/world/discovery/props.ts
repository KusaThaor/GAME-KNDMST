/**
 * Góc khám phá sân trường — 8 món nhỏ dựng bằng code (Procedural Three.js, quyết định D3; không có model riêng).
 * Mỗi hàm trả một `DiscoveryProp`: hình 3D (toạ độ thế giới), chỗ đặt đốm lấp lánh, phản ứng khi bấm E, trạng thái "đã tìm".
 * Không khai vật cản: mọi món nằm sát đất/tường hoặc cao quá đầu nên không chặn đường, không làm kẹt nhân vật.
 * Vị trí từng món: src/world/maps/map_thcs.discoveries.ts.
 */
import * as THREE from 'three';
import { toon } from '../../render/materials';
import { createPaperBoatGeometry } from '../props/m1/paperBoats';
import { makeFootbag } from '../props/m1/footbag';
import { illegibleLine, safeCanvasTexture } from '../props/m1/texHelper';
import { PAL } from '../school/props';

export interface DiscoveryProp {
  root: THREE.Object3D;
  /** Chỗ đặt đốm lấp lánh (toạ độ thế giới). */
  sparkleAt: THREE.Vector3;
  /** Phản ứng ngay trong cảnh khi bấm E (gọi lại được nhiều lần). */
  react(): void;
  /** Trạng thái nghỉ: true = đã tìm (vd. quả cầu đã nằm dưới đất). */
  setFound(found: boolean): void;
  update(dt: number): void;
  /** Mã âm thanh phát khi phản ứng (src/game/sfx.ts); bỏ trống = im lặng. */
  sfx?: string;
  dispose(): void;
}

type V3 = [number, number, number];

/** Vật liệu có texture riêng (không cache) — tự giải phóng khi rời Ngày. */
function texMat(tex: THREE.Texture, opts: { transparent?: boolean; opacity?: number; side?: THREE.Side } = {}) {
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: opts.transparent ?? true, opacity: opts.opacity ?? 1, depthWrite: false, side: opts.side ?? THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.userData.outlineParameters = { visible: false };
  return m;
}

function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh && !(o as THREE.Sprite).isSprite) return;
    m.geometry?.dispose();
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      const map = (mat as THREE.MeshBasicMaterial | undefined)?.map;
      if (map) { map.dispose(); mat.dispose(); }
    }
  });
}

/** Bộ đếm phản ứng: `k` chạy 0 → 1 trong `dur` giây sau mỗi lần `start()`. */
class Pulse {
  t = Infinity;
  constructor(public dur: number) {}
  start() { this.t = 0; }
  get active() { return this.t < this.dur; }
  get k() { return Math.min(1, this.t / this.dur); }
  step(dt: number) { if (this.t < this.dur) this.t += dt; }
}

const ease = (k: number) => 1 - (1 - k) * (1 - k);

// ------------------------------------------------------------------ kp_01 · ký hiệu tròn – vuông ở chân ghế đá

/**
 * Ký hiệu khắc ở mặt ngoài chân phía đông của ghế đá (ghế GLB `BENCH_<slug>`: chân ở x = ±0,62 cục bộ, rộng 0,14, cao 0,38).
 * Mặt dưới ghế camera thứ ba không nhìn tới được, nên khắc ở mặt ngoài chân ghế, sát dưới mép mặt ghế.
 * Phản ứng: một đốm sáng chạy theo nét khắc (tròn rồi vuông).
 */
export function benchSymbol(bench: { x: number; z: number; rotY: number }): DiscoveryProp {
  const root = new THREE.Group();
  root.name = 'discovery:bench_symbol';
  root.position.set(bench.x, 0, bench.z);
  root.rotation.y = bench.rotY;
  const S = 0.2;
  const tex = safeCanvasTexture(128, 128, (g) => {
    g.clearRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(70,72,66,0.9)'; g.lineWidth = 7; g.lineCap = 'round';
    g.beginPath(); g.arc(44, 64, 26, 0, Math.PI * 2); g.stroke();
    g.strokeRect(74, 40, 44, 48);
  });
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(S, S), texMat(tex));
  decal.rotation.y = Math.PI / 2;                       // mặt nhìn về +x cục bộ (đầu ghế phía đông)
  decal.position.set(0.62 + 0.07 + 0.004, 0.22, 0);
  root.add(decal);
  // đường chạy của đốm sáng (toạ độ trên mặt khắc, mét): vòng tròn rồi hình vuông
  const path: THREE.Vector2[] = [];
  const px = (u: number) => (u / 128 - 0.5) * S, py = (v: number) => (0.5 - v / 128) * S;
  for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI * 2; path.push(new THREE.Vector2(px(44 + Math.cos(a) * 26), py(64 + Math.sin(a) * 26))); }
  for (const [u, v] of [[74, 40], [118, 40], [118, 88], [74, 88], [74, 40]] as const) path.push(new THREE.Vector2(px(u), py(v)));
  const glow = sparkleSprite(0.07, '#fff6c8');
  glow.visible = false;
  root.add(glow);
  const pulse = new Pulse(1.4);
  const at = (k: number) => {
    const f = k * (path.length - 1), i = Math.min(path.length - 2, Math.floor(f)), r = f - i;
    const p = path[i].clone().lerp(path[i + 1], r);
    glow.position.set(0.62 + 0.07 + 0.012, 0.22 + p.y, -p.x);
  };
  const world = new THREE.Vector3(0.62 + 0.1, 0.32, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), bench.rotY).add(root.position);
  return {
    root, sparkleAt: world, sfx: 'sfx_tick',
    react() { pulse.start(); glow.visible = true; },
    setFound() { /* nét khắc không đổi */ },
    update(dt) {
      if (!pulse.active) { glow.visible = false; return; }
      pulse.step(dt); at(pulse.k);
      (glow.material as THREE.SpriteMaterial).opacity = Math.sin(Math.PI * pulse.k) * 0.9 + 0.1;
    },
    dispose: () => disposeTree(root),
  };
}

// ------------------------------------------------------------------ kp_02 · quả cầu mắc trên cành bàng thấp

/** Cành thấp mọc từ thân cây ra `tip`, quả cầu mắc ở đầu cành. Phản ứng: cành rung, quả cầu rơi xuống đất (đã tìm = nằm dưới đất). */
export function shuttleOnBranch(o: { trunk: [number, number]; fromY: number; tip: V3 }): DiscoveryProp {
  const root = new THREE.Group();
  root.name = 'discovery:shuttle_branch';
  const base = new THREE.Vector3(o.trunk[0], o.fromY, o.trunk[1]);
  const tip = new THREE.Vector3(...o.tip);
  const branch = new THREE.Group();                     // gốc xoay ở chỗ cành mọc ra từ thân
  branch.position.copy(base);
  root.add(branch);
  const dir = tip.clone().sub(base);
  const len = dir.length();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, len, 6), toon(PAL.trunk));
  stick.position.copy(dir.clone().multiplyScalar(0.5));
  stick.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  branch.add(stick);
  for (const [k, r, c] of [[0.45, 0.26, PAL.leaf3], [0.7, 0.2, PAL.leaf], [0.3, 0.2, PAL.leaf2]] as const) {   // không che đầu cành (quả cầu)
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), toon(c));
    leaf.position.copy(dir.clone().multiplyScalar(k)).add(new THREE.Vector3(0, r * 0.7, 0));
    leaf.scale.y = 0.7;
    branch.add(leaf);
  }
  const shuttle = makeFootbag();
  shuttle.scale.setScalar(1.6);
  const perch = dir.clone().multiplyScalar(0.92).add(new THREE.Vector3(0, 0.03, 0));
  const ground = new THREE.Vector3(tip.x + 0.1, 0, tip.z + 0.15);
  root.add(shuttle);
  let fallen = false, vy = 0, falling = false, hop = new Pulse(0.45);
  const shake = new Pulse(0.8);
  const restOnBranch = () => { shuttle.position.copy(base).add(perch); shuttle.rotation.set(0.5, 0, 0.3); };
  const restOnGround = () => { shuttle.position.copy(ground); shuttle.rotation.set(Math.PI / 2 - 0.2, 0.6, 0); };
  restOnBranch();
  return {
    root, sparkleAt: base.clone().add(perch).add(new THREE.Vector3(0, 0.12, 0)), sfx: 'sfx_shuttle_kick',
    react() {
      shake.start();
      if (!fallen) { fallen = true; falling = true; vy = 0; } else hop.start();
    },
    setFound(found) { fallen = found; falling = false; if (found) restOnGround(); else restOnBranch(); },
    update(dt) {
      if (shake.active) { shake.step(dt); const a = (1 - shake.k) * 0.12 * Math.sin(shake.t * 32); branch.rotation.set(a, 0, a * 0.6); }
      else branch.rotation.set(0, 0, 0);
      if (falling) {
        vy -= 9.8 * dt;
        shuttle.position.y += vy * dt;
        shuttle.position.lerp(new THREE.Vector3(ground.x, shuttle.position.y, ground.z), Math.min(1, dt * 3));
        shuttle.rotation.x += dt * 4;
        if (shuttle.position.y <= 0) { falling = false; restOnGround(); hop.start(); }
      } else if (fallen && hop.active) {
        hop.step(dt); shuttle.position.y = Math.sin(Math.PI * hop.k) * 0.12;
      }
    },
    dispose: () => disposeTree(root),
  };
}

// ------------------------------------------------------------------ kp_03 · viên bi mắt mèo dưới gờ bồn cây

/** Viên bi nằm sát gờ bồn cây; phản ứng: lăn ra một đoạn ngắn theo `dir` (đã tìm = nằm ở chỗ đã lăn ra). */
export function marble(o: { at: [number, number]; dir: [number, number]; roll?: number }): DiscoveryProp {
  const R = 0.024, dist = o.roll ?? 0.45;
  const root = new THREE.Group();
  root.name = 'discovery:marble';
  const ball = new THREE.Group();
  ball.add(new THREE.Mesh(new THREE.SphereGeometry(R, 14, 10), toon('#7fc4d8', { emissive: '#12313a' })));
  const eye = new THREE.Mesh(new THREE.SphereGeometry(R * 0.55, 8, 6), toon('#f2b53a'));
  eye.scale.set(0.35, 1.6, 1.6);
  ball.add(eye);
  root.add(ball);
  const d = new THREE.Vector2(...o.dir).normalize();
  const start = new THREE.Vector3(o.at[0], R, o.at[1]);
  const end = new THREE.Vector3(o.at[0] + d.x * dist, R, o.at[1] + d.y * dist);
  const axis = new THREE.Vector3(d.y, 0, -d.x);           // trục lăn vuông góc hướng lăn
  let from = start.clone(), to = start.clone(), out = false;
  const roll = new Pulse(0.9);
  ball.position.copy(start);
  return {
    root, sparkleAt: start.clone().add(new THREE.Vector3(0, 0.08, 0)), sfx: 'sfx_tick',
    react() {
      from = ball.position.clone();
      out = !out || from.distanceTo(start) < 0.01;
      to = out ? end.clone() : start.clone().lerp(end, 0.35);
      roll.start();
    },
    setFound(found) { out = found; ball.position.copy(found ? end : start); },
    update(dt) {
      if (!roll.active) return;
      const prev = ball.position.clone();
      roll.step(dt);
      ball.position.copy(from).lerp(to, ease(roll.k));
      const moved = ball.position.clone().sub(prev);
      const sign = Math.sign(moved.dot(new THREE.Vector3(d.x, 0, d.y))) || 1;
      ball.rotateOnWorldAxis(axis, (sign * moved.length()) / R);
    },
    dispose: () => disposeTree(root),
  };
}

// ------------------------------------------------------------------ kp_04 · ô lò cò vẽ phấn, bỏ dở ở ô số 7

/** Ô lò cò vẽ phấn trên nền sân, mờ dần về phía ô cuối, bỏ dở ở ô số 7. Phản ứng: phấn sáng lên một nhịp. */
export function hopscotch(o: { x: number; z: number; rotY: number }): DiscoveryProp {
  const root = new THREE.Group();
  root.name = 'discovery:hopscotch';
  const W = 1.1, L = 3.3;                                // mét
  const tex = safeCanvasTexture(256, 768, (g) => {
    g.clearRect(0, 0, 256, 768);
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.font = '700 54px "Patrick Hand", Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    // ô 1–3 một hàng, 4–5 đôi, 6 đơn, 7 vẽ dở (thiếu cạnh trên + số mờ)
    const cell = 108, x0 = 128 - cell / 2, bottom = 748;
    const rows: { y: number; cells: number[]; n: number[] }[] = [];
    let y = bottom;
    for (const [cells, n] of [[[0], [1]], [[0], [2]], [[0], [3]], [[-0.5, 0.5], [4, 5]], [[0], [6]], [[0], [7]]] as [number[], number[]][]) {
      rows.push({ y, cells, n }); y -= cell;
    }
    rows.forEach((r, ri) => {
      const fade = 0.95 - ri * 0.11;
      r.cells.forEach((cx, ci) => {
        const left = x0 + cx * cell, top = r.y - cell;
        g.strokeStyle = `rgba(250,250,244,${fade})`; g.lineWidth = 8 - ri * 0.6;
        const last = r.n[ci] === 7;
        g.beginPath();
        g.moveTo(left, top + (last ? cell * 0.45 : 0)); g.lineTo(left, r.y); g.lineTo(left + cell, r.y); g.lineTo(left + cell, top + (last ? cell * 0.7 : 0));
        if (!last) g.lineTo(left, top);
        g.stroke();
        g.fillStyle = `rgba(250,250,244,${fade * (last ? 0.55 : 0.9)})`;
        g.fillText(String(r.n[ci]), left + cell / 2, r.y - cell / 2 + 4);
      });
    });
    // vệt phấn lấm tấm cho cũ
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(250,250,244,${Math.random() * 0.25})`; g.fillRect(Math.random() * 256, Math.random() * 768, 2, 2); }
  });
  const mat = texMat(tex, { opacity: 0.75 });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(W, L), mat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0.012;
  plane.renderOrder = 2;
  const holder = new THREE.Group();
  holder.position.set(o.x, 0, o.z);
  holder.rotation.y = o.rotY;
  holder.add(plane);
  root.add(holder);
  const flash = new Pulse(1.0);
  return {
    root, sparkleAt: new THREE.Vector3(0, 0.12, -L * 0.33).applyAxisAngle(new THREE.Vector3(0, 1, 0), o.rotY).add(holder.position), sfx: 'sfx_chalk_wipe',
    react() { flash.start(); },
    setFound() { /* không đổi */ },
    update(dt) {
      if (!flash.active) { mat.opacity = 0.75; return; }
      flash.step(dt);
      mat.opacity = 0.75 + 0.25 * Math.sin(Math.PI * flash.k);
    },
    dispose: () => disposeTree(root),
  };
}

// ------------------------------------------------------------------ kp_05 · hai chữ cái lồng nhau khắc trên thân phượng

/**
 * Hai chữ cái lồng nhau khắc trên thân cây, mặt khắc nhìn theo hướng `face` (radian, 0 = +z).
 * Phản ứng: vài chiếc lá/cánh hoa rơi từ tán xuống quanh gốc.
 */
export function treeCarving(o: { trunk: [number, number]; y: number; trunkR: number; face: number; crownY: number; letters: string; petals?: boolean }): DiscoveryProp {
  const root = new THREE.Group();
  root.name = 'discovery:tree_carving';
  const tex = safeCanvasTexture(128, 128, (g) => {
    g.clearRect(0, 0, 128, 128);
    g.fillStyle = 'rgba(214,190,160,0.55)';
    g.beginPath(); g.ellipse(64, 64, 52, 58, 0, 0, Math.PI * 2); g.fill();     // vỏ cây bị cạo sáng màu
    g.strokeStyle = 'rgba(70,45,30,0.95)'; g.lineWidth = 6; g.lineCap = 'round';
    g.font = '700 70px "Patrick Hand", Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const [a = '', b = ''] = o.letters.split(/\s+/);
    g.strokeText(a, 52, 60); g.strokeText(b, 78, 72);
  });
  const S = 0.24;
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(S, S), texMat(tex));
  const nx = Math.sin(o.face), nz = Math.cos(o.face);
  decal.position.set(o.trunk[0] + nx * (o.trunkR + 0.012), o.y, o.trunk[1] + nz * (o.trunkR + 0.012));
  decal.rotation.y = o.face;
  root.add(decal);
  // lá/cánh hoa rơi
  const colors = o.petals ? ['#d8402f', '#e65a3a', PAL.leaf2] : [PAL.leaf, PAL.leaf2, '#b9c65a'];
  const bits = Array.from({ length: 9 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.06), toon(colors[i % colors.length], { side: THREE.DoubleSide }));
    m.visible = false;
    root.add(m);
    return { m, x: 0, z: 0, y: 0, spin: 0, phase: 0, delay: 0 };
  });
  const fall = new Pulse(3.2);
  return {
    root, sparkleAt: decal.position.clone().add(new THREE.Vector3(nx * 0.05, 0.16, nz * 0.05)),
    react() {
      fall.start();
      bits.forEach((b, i) => {
        const a = i * 2.4 + Math.random(), r = 0.5 + Math.random() * 1.6;
        b.x = o.trunk[0] + Math.cos(a) * r; b.z = o.trunk[1] + Math.sin(a) * r;
        b.y = o.crownY - Math.random() * 0.8; b.spin = 2 + Math.random() * 3; b.phase = Math.random() * 6; b.delay = Math.random() * 0.6;
        b.m.visible = false;
      });
    },
    setFound() { /* không đổi */ },
    update(dt) {
      if (!fall.active) { for (const b of bits) b.m.visible = false; return; }
      fall.step(dt);
      for (const b of bits) {
        const t = fall.t - b.delay;
        if (t < 0) continue;
        const y = Math.max(0.01, b.y - t * 1.4);
        b.m.visible = true;
        b.m.position.set(b.x + Math.sin(t * 2.2 + b.phase) * 0.25, y, b.z + Math.cos(t * 1.7 + b.phase) * 0.18);
        b.m.rotation.set(y > 0.02 ? t * b.spin : -Math.PI / 2, t * b.spin * 0.5, 0);
      }
    },
    dispose: () => disposeTree(root),
  };
}

// ------------------------------------------------------------------ kp_06 · thuyền giấy lạ kẹt đầu rãnh

/** Thuyền giấy gấp bằng giấy kẻ ô vở (không phải màu thuyền của năm bạn), kẹt chéo trong rãnh. Phản ứng: lắc theo nước. */
export function strangeBoat(o: { x: number; y: number; z: number; rotY: number }): DiscoveryProp {
  const root = new THREE.Group();
  root.name = 'discovery:strange_boat';
  const boat = new THREE.Mesh(createPaperBoatGeometry(), toon('#d9dccf', { side: THREE.DoubleSide }));
  boat.scale.setScalar(1.3);
  const holder = new THREE.Group();
  holder.position.set(o.x, o.y, o.z);
  holder.rotation.y = o.rotY;
  holder.add(boat);
  root.add(holder);
  const rest = () => boat.rotation.set(0.05, 0, 0.18);
  rest();
  const rock = new Pulse(1.8);
  return {
    root, sparkleAt: new THREE.Vector3(o.x, o.y + 0.16, o.z), sfx: 'sfx_water_splash',
    react() { rock.start(); },
    setFound() { /* không đổi */ },
    update(dt) {
      if (!rock.active) { rest(); boat.position.y = 0; return; }
      rock.step(dt);
      const a = (1 - rock.k) * Math.sin(rock.t * 9);
      boat.rotation.set(0.05 + a * 0.12, a * 0.1, 0.18 + a * 0.25);
      boat.position.y = Math.abs(a) * 0.012;
    },
    dispose: () => disposeTree(root),
  };
}

// ------------------------------------------------------------------ kp_07 · bảng tin, tờ thu quỹ dán đè tờ kế hoạch nhỏ

/** Bảng tin gắn tường (mặt nhìn theo `face`), hai tờ thông báo dán đè. Phản ứng: góc tờ trên phất phơ. */
export function noticeBoard(o: { x: number; y: number; z: number; face: number }): DiscoveryProp {
  const root = new THREE.Group();
  root.name = 'discovery:notice_board';
  const holder = new THREE.Group();
  holder.position.set(o.x, o.y, o.z);
  holder.rotation.y = o.face;
  root.add(holder);
  const W = 1.3, H = 0.9;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(W + 0.08, H + 0.08, 0.03), toon(PAL.frameDark));
  frame.position.z = 0.015;
  const cork = new THREE.Mesh(new THREE.BoxGeometry(W, H, 0.012), toon('#b98b5a'));
  cork.position.z = 0.032;
  holder.add(frame, cork);
  const paper = (title: string, w: number, h: number, seed: number, tint: string) => safeCanvasTexture(256, Math.round(256 * h / w), (g) => {
    const hh = Math.round(256 * h / w);
    g.fillStyle = tint; g.fillRect(0, 0, 256, hh);
    g.fillStyle = '#2b3a67'; g.font = '800 22px Nunito, sans-serif'; g.textAlign = 'center';
    g.fillText('THÔNG BÁO', 128, 30);
    g.font = '700 18px Nunito, sans-serif'; g.fillText(title, 128, 54);
    for (let yy = 78, k = 0; yy < hh - 14; yy += 16, k++) illegibleLine(g, 22, yy, 212 - (k % 3) * 30, { color: '#555b66', height: 6, lineWidth: 1.5, seed: seed + k });
  });
  // tờ dưới: kế hoạch nhỏ (bị che gần nửa)
  const under = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.62), texMat(paper('Kế hoạch nhỏ', 0.5, 0.62, 11, '#f3eedc'), { transparent: false }));
  under.position.set(-0.22, 0.02, 0.04); under.rotation.z = 0.04;
  // tờ trên: thu quỹ lớp, dán đè lệch sang trái; góc dưới bên phải bong ra (mảnh riêng để phất phơ)
  const overTex = paper('Thu quỹ lớp', 0.48, 0.6, 31, '#fbf7ea');
  const over = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.6), texMat(overTex, { transparent: false }));
  over.position.set(0.02, -0.04, 0.046); over.rotation.z = -0.05;
  const cornerTex = overTex.clone(); cornerTex.needsUpdate = true;
  cornerTex.repeat.set(0.25, 0.2); cornerTex.offset.set(0.75, 0);
  const hinge = new THREE.Group();
  hinge.position.set(0.02 + 0.18, -0.04 - 0.24, 0.05);
  const corner = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.12), texMat(cornerTex, { transparent: false, side: THREE.DoubleSide }));
  corner.position.set(0, -0.06, 0);
  hinge.add(corner);
  const pins = [[-0.42, 0.3], [-0.04, 0.3], [0.2, 0.22], [-0.16, 0.22]].map(([px, py], i) => {
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), toon(i % 2 ? '#d8402f' : '#2f6fd8'));
    pin.position.set(px, py, 0.055);
    return pin;
  });
  holder.add(under, over, hinge, ...pins);
  const flap = new Pulse(1.6);
  const rest = () => { hinge.rotation.set(0.35, 0, 0); };
  rest();
  const fwd = new THREE.Vector3(Math.sin(o.face), 0, Math.cos(o.face));
  return {
    root, sparkleAt: new THREE.Vector3(o.x, o.y + H / 2 + 0.08, o.z).add(fwd.multiplyScalar(0.08)), sfx: 'sfx_paper_fold',
    react() { flap.start(); },
    setFound() { /* không đổi */ },
    update(dt) {
      if (!flap.active) { rest(); return; }
      flap.step(dt);
      hinge.rotation.x = 0.35 + (1 - flap.k) * 0.6 * Math.abs(Math.sin(flap.t * 11));
    },
    dispose: () => disposeTree(root),
  };
}

// ------------------------------------------------------------------ kp_08 · trống trường treo đầu hành lang

/**
 * Trống trường treo trên giá gắn tường cuối hành lang, mặt trống nhìn theo `face`. Đáy trống cao hơn đầu học sinh
 * (≥ 1,75 m trên sàn) nên đi bên dưới không vướng, không cần vật cản. Phản ứng: trống rung + tiếng "tùng".
 */
export function schoolDrum(o: { x: number; floorY: number; z: number; face: number; bottom?: number }): DiscoveryProp {
  const root = new THREE.Group();
  root.name = 'discovery:school_drum';
  const R = 0.38, LEN = 0.66, bottom = o.bottom ?? 1.8;
  const holder = new THREE.Group();
  holder.position.set(o.x, o.floorY + bottom + R, o.z);
  holder.rotation.y = o.face;
  root.add(holder);
  const drum = new THREE.Group();
  holder.add(drum);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(R, R, LEN, 20, 1, true), toon('#a23a24', { side: THREE.DoubleSide }));
  body.rotation.x = Math.PI / 2;                          // trục trống theo z cục bộ (mặt trống nhìn ra +z)
  const bulge = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.03, R + 0.03, LEN * 0.55, 20), toon('#b4452b'));
  bulge.rotation.x = Math.PI / 2;
  const skinMat = toon('#e9d9b2');
  const skinF = new THREE.Mesh(new THREE.CircleGeometry(R - 0.01, 24), skinMat);
  skinF.position.z = LEN / 2 + 0.001;
  const ringGeo = new THREE.TorusGeometry(R, 0.022, 6, 24);
  const ringF = new THREE.Mesh(ringGeo, toon('#3b2a1e'));
  ringF.position.z = LEN / 2;
  const ringB = new THREE.Mesh(ringGeo, toon('#3b2a1e'));
  ringB.position.z = -LEN / 2;
  drum.add(body, bulge, skinF, ringF, ringB);
  // giá gỗ: hai tay đỡ từ tường + thanh ngang
  const wood = toon('#5a3d2a');
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, LEN + 0.12), wood);
    arm.position.set(sx * (R + 0.05), -R * 0.55, -0.02);
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.06, R * 1.2, 0.06), wood);
    hook.position.set(sx * (R + 0.05), -R * 0.05, -LEN / 2 - 0.04);
    holder.add(arm, hook);
  }
  // dùi trống treo bên cạnh
  const stickMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.5, 6), wood);
  stickMesh.position.set(R + 0.16, -0.25, -LEN / 2 + 0.06);
  stickMesh.rotation.z = 0.12;
  holder.add(stickMesh);
  const hit = new Pulse(0.7);
  return {
    root, sparkleAt: new THREE.Vector3(0, 0, LEN / 2 + 0.06).applyAxisAngle(new THREE.Vector3(0, 1, 0), o.face).add(holder.position).add(new THREE.Vector3(0, R * 0.4, 0)),
    sfx: 'sfx_school_drum_single',
    react() { hit.start(); },
    setFound() { /* không đổi */ },
    update(dt) {
      if (!hit.active) { drum.scale.set(1, 1, 1); drum.rotation.set(0, 0, 0); return; }
      hit.step(dt);
      const a = (1 - hit.k) * Math.sin(hit.t * 40);
      drum.scale.set(1 + a * 0.015, 1 + a * 0.015, 1);
      drum.rotation.z = a * 0.03;
    },
    dispose: () => disposeTree(root),
  };
}

// ------------------------------------------------------------------ đốm lấp lánh dùng chung

let sparkleTex: THREE.Texture | null = null;
/** Đốm sáng nhỏ (sprite, cộng sáng). Dùng chung một texture cho mọi đốm. */
export function sparkleSprite(size = 0.14, color = '#fff3c0'): THREE.Sprite {
  sparkleTex ??= safeCanvasTexture(64, 64, (g) => {
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,250,220,0.85)'); grd.addColorStop(1, 'rgba(255,240,200,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(32, 4); g.lineTo(32, 60); g.moveTo(4, 32); g.lineTo(60, 32); g.stroke();
  });
  const mat = new THREE.SpriteMaterial({ map: sparkleTex, color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const s = new THREE.Sprite(mat);
  s.scale.setScalar(size);
  s.renderOrder = 10;
  return s;
}

/** Giải phóng vật liệu của đốm (texture dùng chung để lại cho lần vào Ngày sau). */
export function disposeSparkle(s: THREE.Sprite): void { (s.material as THREE.SpriteMaterial).dispose(); }

