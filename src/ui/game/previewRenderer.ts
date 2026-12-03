/**
 * Renderer phụ DÙNG CHUNG cho các khung xem nhân vật (chân dung cạnh thoại, Tủ đồ).
 * Trước đây mỗi lần mở tạo một WebGLRenderer rồi bỏ; vật liệu toon() và hình học nhân vật nằm trong cache chung lại giữ bộ nghe
 * `dispose` của từng renderer đã bỏ, nên mọi renderer cũ (cùng canvas và khung chứa) không bao giờ được dọn. Giữ lại đúng MỘT cái,
 * khi không dùng thì thu bộ đệm về 1×1; mở lần sau cũng khỏi biên dịch lại shader.
 */
import * as THREE from 'three';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import { geoCache } from '../../actors/character/geometry';

interface Pair { renderer: THREE.WebGLRenderer; outline: OutlineEffect }
export interface PreviewRenderer extends Pair {
  /** Trả renderer: gỡ canvas khỏi trang, nhả bộ đệm vẽ. */
  release(): void;
}

let shared: Pair | null = null;
let busy = false;

function create(): Pair {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return { renderer, outline: new OutlineEffect(renderer, { defaultThickness: 0.0045, defaultColor: [0.22, 0.15, 0.13], defaultAlpha: 1 }) };
}

/** Ném lỗi nếu máy không tạo được WebGL (chỗ gọi tự lùi về hình thay thế). */
export function acquirePreviewRenderer(): PreviewRenderer {
  if (busy) {                                   // hiếm: hai khung xem cùng mở → cái thứ hai dùng renderer riêng rồi bỏ hẳn
    const own = create();
    return { ...own, release() { own.renderer.domElement.remove(); own.renderer.forceContextLoss(); own.renderer.dispose(); } };
  }
  if (!shared || shared.renderer.getContext().isContextLost()) {
    shared?.renderer.dispose();
    shared = create();
  }
  const pair = shared;
  busy = true;
  return {
    ...pair,
    release() {
      busy = false;
      pair.renderer.domElement.remove();
      pair.renderer.setSize(1, 1, false);
    },
  };
}

/** Nhả hình học RIÊNG của một cảnh xem trước (kính, mũ… dựng mỗi lần). Hình học trong cache chung để nguyên cho cảnh chính dùng. */
export function disposePreviewGeometry(root: THREE.Object3D): void {
  const keep = new Set<THREE.BufferGeometry>(geoCache.values());
  root.traverse((o) => {
    const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    if (g && !keep.has(g)) g.dispose();
  });
}
