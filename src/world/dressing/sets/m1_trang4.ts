import * as THREE from 'three';
import type { DressingCtx, DressingSet } from '../index';

/**
 * Trang 4 (d.g07.03): điểm vài chùm hoa đỏ quanh tán phượng.
 * Cầu vồng được quản lý duy nhất qua `sky.ts` (`rainbowArc`) + `atmosphere.ts` (`after_rain_rainbow`).
 */
const m1Trang4Set: DressingSet = {
  id: 'm1_trang4',
  appliesTo(ctx: DressingCtx): boolean {
    return ctx.dayId === 'd.g07.03';
  },
  build(): THREE.Object3D {
    const root = new THREE.Group();
    root.name = 'dressing:m1_trang4';

    const blossoms = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.18, 0),
      new THREE.MeshStandardMaterial({ color: '#d94b39' }), 28);
    for (let i = 0; i < blossoms.count; i++) {
      const angle = i * 2.4, radius = 1.2 + (i % 5) * 0.28;
      blossoms.setMatrixAt(i, new THREE.Matrix4().makeTranslation(
        -12 + radius * Math.cos(angle), 4.3 + (i % 3) * 0.22, -6 + radius * Math.sin(angle)));
    }
    blossoms.name = 'phuong_blossoms';
    root.add(blossoms);
    return root;
  },
};

export default m1Trang4Set;
