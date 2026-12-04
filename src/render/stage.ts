import * as THREE from 'three';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import { TONE_MAPPING } from '../config/look';
import { installColorGrade } from './grade';
import { clampedPixelRatio, renderQuality } from './quality';

const TONE_MAPPING_MODES = { neutral: THREE.NeutralToneMapping, agx: THREE.AgXToneMapping, aces: THREE.ACESFilmicToneMapping, linear: THREE.LinearToneMapping } as const;

// Chỉnh màu + sương thấp phải gắn vào shader trước khi vật liệu đầu tiên được dựng (VKU-L1).
installColorGrade();

/** Bộ khung render dùng chung: renderer, camera, viền nét vẽ, đổi kích thước, vòng lặp. */
export interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  outline: OutlineEffect;
  render(): void;
  start(update: (dt: number, t: number) => void): void;
  stop(): void;
  /** Hàm chạy ngay sau mỗi lần canvas THẬT SỰ đổi cỡ (đổi cỡ xóa trắng canvas → chỗ gọi vẽ lại luôn trong cùng khung). */
  onResized(fn: () => void): void;
  /** Gỡ bộ nghe đổi cỡ (renderer vẫn do chỗ gọi quản lý). */
  dispose(): void;
  stats: { fps: number; drawCalls: number; triangles: number };
}

/**
 * Gọi `fn` khi khung `el` đổi cỡ hoặc khung nhìn đổi (xoay máy, thanh địa chỉ co giãn, bàn phím ảo):
 * ResizeObserver + visualViewport.resize + orientationchange, gộp thành 1 lần mỗi khung hình (rAF).
 * `fn` tự đọc `clientWidth/clientHeight` lúc chạy. Trả về hàm gỡ.
 */
export function onViewportChange(el: HTMLElement, fn: () => void): () => void {
  let raf = 0;
  const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; fn(); }); };
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
  ro?.observe(el);
  if (!ro) window.addEventListener('resize', schedule);   // trình duyệt quá cũ
  window.visualViewport?.addEventListener('resize', schedule);
  window.addEventListener('orientationchange', schedule);
  return () => {
    cancelAnimationFrame(raf); raf = 0;
    ro?.disconnect();
    window.removeEventListener('resize', schedule);
    window.visualViewport?.removeEventListener('resize', schedule);
    window.removeEventListener('orientationchange', schedule);
  };
}

export function createStage(container: HTMLElement, opts: { preserve?: boolean; fov?: number; pixelRatioMax?: number } = {}): Stage {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: opts.preserve ?? false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(clampedPixelRatio(opts.pixelRatioMax));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = TONE_MAPPING_MODES[TONE_MAPPING.mode];
  renderer.toneMappingExposure = TONE_MAPPING.exposure;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;           // three r18x đã bỏ PCFSoft (tự lùi về PCF); độ mềm bóng = sun.shadow.radius
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    console.warn('[stage] WebGL context lost; default prevented for recovery');
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    console.info('[stage] WebGL context restored');
  });
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(opts.fov ?? 40, container.clientWidth / container.clientHeight, 0.1, 400);
  const outline = new OutlineEffect(renderer, { defaultThickness: 0.0045, defaultColor: [0.22, 0.15, 0.13], defaultAlpha: 1 });
  // OutlineEffect (three r187) không gán autoClear → undefined → lượt vẽ chính không xóa màn; ô Ống kính mượn góc canvas nên hình nó còn sót lại.
  (outline as unknown as { autoClear: boolean }).autoClear = true;

  let afterResize: (() => void) | null = null;
  const size = new THREE.Vector2();
  const onResize = () => {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    const ratio = clampedPixelRatio(opts.pixelRatioMax);             // đổi cỡ/xoay máy/kéo sang màn khác: áp lại trần
    renderer.getSize(size);
    // Bàn phím ảo, thanh địa chỉ… bắn sự kiện mà khung không đổi: đụng vào canvas chỉ làm nó trắng một khung.
    if (size.x === w && size.y === h && renderer.getPixelRatio() === ratio) return;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (afterResize) afterResize(); else if (raf) render();
  };
  const offViewport = onViewportChange(container, onResize);

  const stats = { fps: 0, drawCalls: 0, triangles: 0 };
  let raf = 0;
  const clock = new THREE.Clock();
  let frames = 0, acc = 0;

  const render = () => {
    outline.render(scene, camera);
    stats.drawCalls = renderer.info.render.calls;
    stats.triangles = renderer.info.render.triangles;
  };

  return {
    renderer, scene, camera, outline, render, stats,
    start(update) {
      const loop = () => {
        raf = requestAnimationFrame(loop);
        const dt = Math.min(clock.getDelta(), 0.1);
        acc += dt; frames++;
        if (acc >= 0.5) { stats.fps = Math.round(frames / acc); frames = 0; acc = 0; }
        update(dt, clock.elapsedTime);
        render();
      };
      loop();
    },
    stop() { cancelAnimationFrame(raf); raf = 0; },
    onResized(fn) { afterResize = fn; },
    dispose() { offViewport(); },
  };
}

/** Ánh sáng chuẩn: trời + mặt trời có bóng. Preset theo giờ trong ngày sẽ mở rộng ở S2. */
export function addDaylight(scene: THREE.Scene, opts: { sun?: THREE.Vector3; shadowSize?: number; warm?: number } = {}) {
  const hemi = new THREE.HemisphereLight('#e2f0ff', '#d9c7a6', 1.25);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(new THREE.Color('#fff1d8'), 1.75);
  sun.position.copy(opts.sun ?? new THREE.Vector3(-8, 14, 9));
  sun.castShadow = true;
  const s = opts.shadowSize ?? 12;
  sun.shadow.camera.left = -s; sun.shadow.camera.right = s; sun.shadow.camera.top = s; sun.shadow.camera.bottom = -s;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 80;
  const shadowPx = renderQuality().sunShadowSize;
  sun.shadow.mapSize.set(shadowPx, shadowPx);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  return { hemi, sun };
}
