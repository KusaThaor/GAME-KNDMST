/**
 * Khung hiển thị của game: MỘT renderer dùng chung, đổi qua lại giữa scene Hub và scene Ngày ký ức.
 * Dùng lại renderer + viền nét của render/stage.ts để cùng phong cách với các trang thử.
 */
import * as THREE from 'three';
import { createStage, type Stage } from '../render/stage';
import { FrameClock } from './frameClock';

export interface GameView {
  stage: Stage;
  setScene(scene: THREE.Scene | null, camera: THREE.PerspectiveCamera | null): void;
  /** Ngừng/tiếp tục vẽ cảnh (vòng lặp game vẫn chạy); hình cuối vẫn nằm trên canvas. */
  setRenderPaused(paused: boolean): void;
  /** Xin vẽ thêm một khung dù đang ngừng vẽ (cảnh vừa đổi ở phần còn nhìn thấy, trang vừa hiện lại…). */
  invalidate(): void;
  start(update: (dt: number, t: number) => void): void;
  stop(): void;
  /** Gỡ bộ nghe đổi cỡ của khung nhìn và của stage. */
  dispose(): void;
  /** Chụp ảnh từ một máy ảnh ảo trong cảnh (không dính HUD) → JPEG. */
  capture(scene: THREE.Scene, camera: THREE.PerspectiveCamera, size: { width: number; height: number; quality: number }): Promise<Blob>;
  stats(): { fps: number; drawCalls: number; triangles: number; geometries: number; textures: number; programs: number; frame: number; pipDraws: number };
  /**
   * Vẽ cảnh qua `camera` vào khung 2D `target`, cạnh dài không quá `maxPx` điểm ảnh. Mượn một góc của canvas chính
   * (không mở thêm WebGL context, không dựng lại bóng đổ), nên phải gọi trước lúc vẽ cảnh chính trong cùng khung.
   */
  renderInset(scene: THREE.Scene, camera: THREE.PerspectiveCamera, target: HTMLCanvasElement, maxPx: number): void;
}

export function createGameView(container: HTMLElement): GameView {
  const stage = createStage(container);
  const { renderer, outline } = stage;
  let scene: THREE.Scene | null = null, camera: THREE.PerspectiveCamera | null = null;
  let raf = 0, fps = 0, frames = 0, acc = 0, elapsed = 0, pipDraws = 0;
  const clock = new FrameClock(performance.now());

  const fit = () => {
    if (!camera) return;
    camera.aspect = container.clientWidth / Math.max(1, container.clientHeight);
    camera.updateProjectionMatrix();
  };
  let needsFrame = false;
  const renderNow = () => { needsFrame = false; if (scene && camera) outline.render(scene, camera); };
  const invalidate = () => { needsFrame = true; };
  // Đổi cỡ xóa trắng canvas sau khi vòng lặp đã vẽ khung này → vẽ lại ngay, kể cả lúc cảnh đang ngừng vẽ.
  stage.onResized(() => { fit(); renderNow(); });
  // Đổi app rồi quay lại / khôi phục WebGL: canvas có thể đã mất hình trong lúc ngừng vẽ.
  const onVisible = () => { if (document.visibilityState === 'visible') invalidate(); };
  document.addEventListener('visibilitychange', onVisible);
  renderer.domElement.addEventListener('webglcontextrestored', invalidate);

  return {
    stage,
    setScene(s, c) { scene = s; camera = c; fit(); },
    invalidate,
    setRenderPaused(p) { clock.setPaused(p, performance.now()); },
    start(update) {
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop);
        const { raw, dt } = clock.tick(now); elapsed += dt;
        if (!clock.paused) {
          acc += raw; frames++;                                // FPS tính theo thời gian thật
          if (acc >= 0.5) { fps = Math.round(frames / acc); frames = 0; acc = 0; }
        }
        update(dt, elapsed);
        if (!clock.paused || needsFrame) renderNow();
      };
      raf = requestAnimationFrame(loop);
    },
    stop() { cancelAnimationFrame(raf); },
    dispose() { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', onVisible); stage.dispose(); },
    capture(s, c, size) {
      const prevRatio = renderer.getPixelRatio();
      const prev = renderer.getSize(new THREE.Vector2());
      const prevAspect = c.aspect;
      renderer.setPixelRatio(1);
      renderer.setSize(size.width, size.height, false);
      c.aspect = size.width / size.height; c.updateProjectionMatrix();
      outline.render(s, c);
      const out = document.createElement('canvas');
      out.width = size.width; out.height = size.height;
      out.getContext('2d')!.drawImage(renderer.domElement, 0, 0, size.width, size.height);
      renderer.setPixelRatio(prevRatio);
      renderer.setSize(prev.x, prev.y, false);
      c.aspect = prevAspect; c.updateProjectionMatrix();
      renderNow();                                             // đổi cỡ ở trên đã xóa trắng canvas → trả lại hình, kể cả khi đang ngừng vẽ
      return new Promise((resolve, reject) => out.toBlob((b) => (b ? resolve(b) : reject(new Error('không tạo được ảnh'))), 'image/jpeg', size.quality));
    },
    renderInset(s, c, target, maxPx) {
      if (clock.paused) return;                                // cảnh đang ngừng vẽ: sẽ không có hình chính đè lên góc mượn
      const cssW = target.clientWidth, cssH = target.clientHeight;
      if (!cssW || !cssH) return;
      const ratio = renderer.getPixelRatio();
      const scale = Math.min(1, maxPx / (Math.max(cssW, cssH) * ratio));
      const vw = Math.floor(cssW * scale), vh = Math.floor(cssH * scale);     // cỡ theo px CSS, đúng đơn vị của setViewport
      const w = Math.floor(vw * ratio), h = Math.floor(vh * ratio);
      if (w < 1 || h < 1) return;
      const full = renderer.getSize(new THREE.Vector2());
      const shadows = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;                   // dùng lại bóng của khung trước
      renderer.setViewport(0, 0, vw, vh);
      renderer.setScissor(0, 0, vw, vh);
      renderer.setScissorTest(true);
      try {
        renderer.render(s, c);                                 // bỏ lượt viền nét: nó nhân đôi số lệnh vẽ, ô nhỏ gần như không thấy
        if (target.width !== w || target.height !== h) { target.width = w; target.height = h; }
        // gốc viewport WebGL ở góc DƯỚI trái, còn canvas 2D tính từ trên xuống
        target.getContext('2d')!.drawImage(renderer.domElement, 0, renderer.domElement.height - h, w, h, 0, 0, w, h);
        pipDraws++;
      } finally {
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, full.x, full.y);
        renderer.shadowMap.autoUpdate = shadows;
      }
    },
    stats: () => ({ pipDraws, fps, drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs?.length ?? 0, frame: renderer.info.render.frame }),
  };
}

/**
 * Giải phóng một scene khi rời đi. Vật liệu toon() được cache dùng chung giữa các scene nên KHÔNG dispose;
 * chỉ dispose geometry và các texture riêng của scene (vật liệu có `map`).
 */
export function disposeScene(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh && !(o as THREE.Points).isPoints && !(o as THREE.Line).isLine) return;
    m.geometry?.dispose();
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      const map = (mat as THREE.MeshBasicMaterial | undefined)?.map;
      if (map) { map.dispose(); mat.dispose(); }
    }
  });
  root.traverse((o) => { const l = o as THREE.DirectionalLight; if (l.isDirectionalLight) l.shadow.map?.dispose(); });
}
