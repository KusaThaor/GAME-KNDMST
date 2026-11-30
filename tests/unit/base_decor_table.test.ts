/** Đồ trang trí + sổ "LUẬT" phải nằm trên mặt bàn gỗ thật của Căn cứ (PROP_old_table trong zone_base.glb). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import m1BaseSet, { type M1BaseController } from '../../src/world/dressing/sets/m1_base';
import { makeBaseDecor } from '../../src/world/props/m1/baseDecor';
import type { DressingCtx } from '../../src/world/dressing';
import { EXTRAS } from '../../src/world/maps/map_thcs.extras';

if (typeof document === 'undefined') {
  const ctx2d = new Proxy({}, {
    get: (_t, k) => (k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : k === 'createLinearGradient' ? () => ({ addColorStop: () => {} }) : () => {}),
    set: () => true,
  });
  (globalThis as unknown as { document: unknown }).document = { createElement: () => ({ width: 256, height: 256, getContext: () => ctx2d }) };
}

/** Tư thế + mặt bàn đọc thẳng từ GLB — không chép số từ code đang được kiểm. */
function readTable() {
  const buf = readFileSync('public/assets/world/map_thcs/zone_base.glb');
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const bin = buf.subarray(20 + jsonLen + 8);
  const node = gltf.nodes.find((n: { name: string }) => n.name === 'PROP_old_table');
  const pts: THREE.Vector3[] = [];
  for (const prim of gltf.meshes[node.mesh].primitives) {
    const acc = gltf.accessors[prim.attributes.POSITION], view = gltf.bufferViews[acc.bufferView];
    for (let i = 0; i < acc.count; i++) {
      const o = (view.byteOffset ?? 0) + (acc.byteOffset ?? 0) + i * (view.byteStride ?? 12);
      pts.push(new THREE.Vector3(bin.readFloatLE(o), bin.readFloatLE(o + 4), bin.readFloatLE(o + 8)));
    }
  }
  const topY = Math.max(...pts.map((p) => p.y));
  const top = new THREE.Box3().setFromPoints(pts.filter((p) => topY - p.y < 1e-3));
  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(...(node.translation as [number, number, number])),
    new THREE.Quaternion(...(node.rotation as [number, number, number, number])),
    new THREE.Vector3(1, 1, 1),
  );
  return { topY, top, inverse: matrix.clone().invert() };
}
const TABLE = readTable();
const local = (v: THREE.Vector3) => v.clone().applyMatrix4(TABLE.inverse);
const onTop = (p: THREE.Vector3) => p.x >= TABLE.top.min.x && p.x <= TABLE.top.max.x && p.z >= TABLE.top.min.z && p.z <= TABLE.top.max.z;

/** Tam giác (toạ độ thế giới) của mọi mesh trong các nhánh đang hiện. */
function triangles(...roots: (THREE.Object3D | undefined)[]): THREE.Triangle[] {
  const out: THREE.Triangle[] = [];
  for (const root of roots) {
    if (!root || !root.visible) continue;
    root.updateWorldMatrix(true, true);
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const pos = mesh.geometry.getAttribute('position'), index = mesh.geometry.index;
      const n = index ? index.count : pos.count;
      for (let i = 0; i < n; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld));
        out.push(new THREE.Triangle(a, b, c));
      }
    });
  }
  return out;
}
const vertices = (tris: THREE.Triangle[]) => tris.flatMap((t) => [t.a, t.b, t.c]);

async function buildBase(style: string) {
  const ctx = {
    scene: new THREE.Scene(), world: { marker: () => null }, dayId: 'd.g07.03', decor: 'default',
    flag: (n: string) => (n === 'm1.base_decor' ? style : undefined), addUpdate: () => {},
  } as unknown as DressingCtx;
  const root = (await m1BaseSet.build(ctx)) as THREE.Group;
  const decorTris = () => triangles(root.getObjectByName('m1_base:decor'), root.getObjectByName('m1_base:decorPosts'));
  return { root, decorTris, book: root.getObjectByName('ruleBook:merged')! };
}

const HUNG = { paper: 1.8, photos: 1.5 } as const;   // độ cao dây treo so với mặt bàn

describe('Căn cứ — đồ nằm trên bàn thật', () => {
  it.each(['paper', 'flowers', 'photos'] as const)('"%s": đồ để bàn đặt đúng trên mặt bàn, không lơ lửng ngoài mép', async (style) => {
    const { decorTris } = await buildBase(style);
    const low = vertices(decorTris()).filter((v) => v.y > TABLE.topY - 0.2 && v.y < TABLE.topY + 0.3);
    expect(low.length).toBeGreaterThan(0);
    expect(Math.min(...low.map((v) => v.y))).toBeCloseTo(TABLE.topY, 2);
    expect(low.map(local).filter((v) => !onTop(v)).length, 'số đỉnh nằm ngoài mặt bàn').toBe(0);
  });

  it.each(['paper', 'flowers', 'photos'] as const)('"%s": sổ "LUẬT" nằm trên bàn, không đè lên đồ trang trí', async (style) => {
    const { decorTris, book } = await buildBase(style);
    const world = vertices(triangles(book));
    expect(Math.min(...world.map((v) => v.y))).toBeCloseTo(TABLE.topY, 2);
    const verts = world.map(local);
    expect(verts.filter((v) => !onTop(v)).length, 'số đỉnh sổ nằm ngoài mặt bàn').toBe(0);
    const bookBox = new THREE.Box3().setFromPoints(verts).expandByScalar(-0.002);
    const hits = decorTris().filter((t) => bookBox.intersectsTriangle(new THREE.Triangle(local(t.a), local(t.b), local(t.c))));
    expect(hits.length).toBe(0);
  });

  it.each(['paper', 'photos'] as const)('"%s": dây treo có hai cọc cắm đất, ngoài mặt bàn, chừa chỗ NPC đứng', async (style) => {
    const { decorTris } = await buildBase(style);
    const verts = vertices(decorTris());
    const feet = verts.filter((v) => v.y < 0.02);
    const spot = EXTRAS.markers.find((m) => m.id === 'spot.thcs.base_table')?.position ?? [44.4, 0, -28.6];
    for (const side of [-1, 1]) {
      const foot = feet.filter((v) => Math.sign(local(v).x) === side);
      expect(foot.length, `chân cọc phía ${side}`).toBeGreaterThan(0);
      const axis = new THREE.Box3().setFromPoints(foot).getCenter(new THREE.Vector3());
      expect(Math.abs(local(axis).x)).toBeGreaterThan(TABLE.top.max.x);
      expect(Math.hypot(axis.x - spot[0], axis.z - spot[2])).toBeGreaterThanOrEqual(0.3);
      const post = verts.filter((v) => Math.hypot(v.x - axis.x, v.z - axis.z) < 0.06);
      expect(Math.max(...post.map((v) => v.y))).toBeGreaterThanOrEqual(TABLE.topY + HUNG[style]);
    }
  });

  it('đổi từ cờ giấy sang hoa thì cọc biến mất', async () => {
    const { root, decorTris } = await buildBase('paper');
    (root.userData.m1Base as M1BaseController).setDecor('flowers');
    expect(vertices(decorTris()).filter((v) => v.y < TABLE.topY - 0.2).length).toBe(0);
  });

  it('cờ giấy treo sát sợi dây (không lơ lửng bên dưới)', () => {
    const meshes = makeBaseDecor('paper').children as THREE.Mesh[];
    const flagTris = triangles(...meshes.filter((m) => (m.material as THREE.Material).side === THREE.DoubleSide));
    const rope = triangles(...meshes.filter((m) => (m.material as THREE.MeshToonMaterial).color.getHexString() === '8d99ae'));
    expect(flagTris.length).toBe(8);
    const near = new THREE.Vector3();
    for (const f of flagTris) {
      const [p, q] = [f.a, f.b, f.c].sort((u, v) => v.y - u.y);
      const mid = p.clone().add(q).multiplyScalar(0.5);
      const gap = Math.min(...rope.map((t) => t.closestPointToPoint(mid, near).distanceTo(mid)));
      expect(gap, `cờ tại x=${mid.x.toFixed(2)}`).toBeLessThanOrEqual(0.012);
    }
  });
});
