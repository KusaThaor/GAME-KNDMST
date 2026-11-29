/**
 * Camera bám theo không được chui vào cây — tán lá lẫn thân (từng làm cả màn hình thành một màu).
 * "Ở trong cây" đo trên HÌNH HỌC THẬT của GLB: nhìn từ camera về nhân vật, mặt đầu tiên gặp là mặt TRONG.
 */
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { CameraManager } from '../../../src/actors/camera/cameraManager';
import { CAMERA_PRESETS } from '../../../src/config/camera';
import { CollisionWorld } from '../../../src/world/collision';
import { loadWorld, type World } from '../../../src/world/world';
import { readAsset } from '../../../scripts/world-cli';
import { THCS } from './helpers';

const P = CAMERA_PRESETS.follow_default;
/** Gốc cây (x, z) — như tools/blender/world/gen_map_thcs.py. */
const TREES: Record<string, [number, number]> = {
  phuong: [-12, -6], bang: [12, -8], west_1: [-31.8, -10], west_2: [-31.8, 0], west_3: [-31.8, 10],
  east_1: [23.6, 12], field_lone: [48, -14], base_big: [40.6, -33.6],
};

describe('camera bám theo không chui vào cây', () => {
  let world: World;
  const crowns = new Map<string, THREE.Mesh[]>();

  beforeAll(async () => {
    world = await loadWorld(THCS, { fetchAsset: readAsset, merge: false });
    world.root.updateMatrixWorld(true);
    for (const slug of Object.keys(TREES)) {
      const meshes: THREE.Mesh[] = [];
      world.root.getObjectByName(`TREE_${slug}`)?.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const probe = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
        probe.matrixAutoUpdate = false; probe.matrixWorld.copy(m.matrixWorld);
        meshes.push(probe);
      });
      crowns.set(slug, meshes);
    }
  });

  const insideLeaves = (slug: string, cam: THREE.Vector3, focus: THREE.Vector3): boolean => {
    const dir = focus.clone().sub(cam).normalize();
    // bỏ bồn cây (cao 0,46 m): camera luôn ở cao hơn
    const hit = new THREE.Raycaster(cam, dir, 0, 30).intersectObjects(crowns.get(slug)!, false).find((h) => h.point.y > 0.6);
    return !!hit && hit.face!.normal.clone().transformDirection(hit.object.matrixWorld).dot(dir) > 0;
  };

  /** Đứng quanh gốc cây ở nhiều khoảng cách, xoay camera đủ vòng. Trả về các tư thế mà camera nằm trong lá. */
  const sweep = (slug: string, pitchDeg: number, distance: number): string[] => {
    const [tx, tz] = TREES[slug];
    const bad: string[] = [];
    for (const r of [1.6, 3, 4.76, 6.5]) for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      const target = { x: tx + Math.sin(ang) * r, y: 0, z: tz + Math.cos(ang) * r };
      const c = new CameraManager(P, world);
      c.distance = distance; c.pitch = THREE.MathUtils.degToRad(pitchDeg);
      c.snapBehind(ang, target);                      // yaw = ang + π: camera ở phía bên kia nhân vật, ngang qua gốc cây
      const focus = new THREE.Vector3(target.x, P.look_height, target.z);
      if (insideLeaves(slug, c.camera.position, focus)) bad.push(`đứng (${target.x.toFixed(1)}; ${target.z.toFixed(1)})`);
    }
    return bad;
  };

  it('đủ 8 cây trong bản đồ', () => {
    for (const slug of Object.keys(TREES)) expect(crowns.get(slug)!.length, slug).toBeGreaterThan(0);
  });

  it.each(Object.keys(TREES))('cây %s: góc mặc định, zoom gần → xa đều không chui vào cây', (slug) => {
    for (const d of [P.min_distance, P.distance, P.max_distance]) expect(sweep(slug, P.pitch_deg, d), `zoom ${d}`).toEqual([]);
  });

  it.each(Object.keys(TREES))('cây %s: kéo camera thấp ngang mắt hay nhìn từ cao xuống cũng không chui vào cây', (slug) => {
    for (const pitch of [P.min_pitch_deg, 15, 45, P.max_pitch_deg]) expect(sweep(slug, pitch, P.distance), `góc ${pitch}`).toEqual([]);
  });

  it('đứng cạnh nhà kho nhìn bắc (chỗ chủ dự án gặp màn hình xanh): camera ở ngoài lá, còn cách nhân vật ≥ 1,5 m', () => {
    const c = new CameraManager(P, world);
    c.snapBehind(Math.PI, { x: 47.5, y: 0, z: -19.5 });
    expect(insideLeaves('field_lone', c.camera.position, new THREE.Vector3(47.5, P.look_height, -19.5))).toBe(false);
    expect(c.current).toBeGreaterThanOrEqual(1.5);
  });

  it('vật cản cây chỉ dành cho camera: không đổi gì việc đi lại', () => {
    const without = new CollisionWorld(world.collision.shapes.filter((s) => !s.id.startsWith('crown_') && !s.id.startsWith('camtrunk_')));
    for (const [slug, [x, z]] of Object.entries(TREES)) {
      const crown = world.collision.shapes.filter((s) => s.id.startsWith(`crown_${slug}_`));
      expect(crown.length, slug).toBeGreaterThan(0);
      for (const s of crown) expect(s.y0, s.id).toBeGreaterThan(1.8);          // thân người cao 1,4 m
      // sàn cao nhất là hiên 0,15 m
      for (const y of [0, 0.15]) for (let a = 0; a < 8; a++) for (const r of [0.2, 0.5, 0.8, 1.7, 2.6]) {
        const px = x + Math.sin(a * Math.PI / 4) * r, pz = z + Math.cos(a * Math.PI / 4) * r;
        const got = world.collision.resolve(px, pz, y), want = without.resolve(px, pz, y), at = `${slug} (${px.toFixed(1)}; ${pz.toFixed(1)})`;
        expect(got.hit, at).toBe(want.hit);
        expect(got.x, at).toBeCloseTo(want.x, 6);
        expect(got.z, at).toBeCloseTo(want.z, 6);
      }
    }
  });
});
