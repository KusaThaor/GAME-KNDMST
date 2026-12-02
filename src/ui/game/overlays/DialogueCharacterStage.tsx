import { useEffect, useRef, useState } from 'preact/hooks';
import * as THREE from 'three';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import { CharacterAnimator } from '../../../actors/character/animate';
import { buildCharacter, type CharacterRig } from '../../../actors/character/build';
import type { CharacterId } from '../../../actors/character/presets';
import type { OutfitStyle } from '../../../config/cosmetics';
import { clampedPixelRatio } from '../../../render/quality';

interface CachedActor {
  rig: CharacterRig;
  anim: CharacterAnimator;
  centerY: number;
  camDist: number;
}

function computeHalfBodyFraming(rig: CharacterRig): { centerY: number; camDist: number } {
  rig.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(rig.root);
  const waistY = rig.hips.position.y + 0.02;
  const topY = (Number.isFinite(box.max.y) ? box.max.y : (rig.grade === 9 ? 1.55 : 1.35)) + 0.06;
  const centerY = (waistY + topY) * 0.5;
  const spanY = Math.max(0.75, topY - waistY);
  const halfFov = THREE.MathUtils.degToRad(30) * 0.5;
  const camDist = (spanY * 0.5) / Math.tan(halfFov) * 1.06;
  return { centerY, camDist };
}

/**
 * Sân khấu chân dung 3D nửa người (kiểu Play Together) bên cạnh khung thoại:
 * dựng từ `buildCharacter`, cắt cận từ thắt lưng tới đỉnh đầu với OutlineEffect một màu nét mực,
 * xoay nhẹ về phía khung thoại trung tâm và chạy hoạt ảnh `talk` theo từng câu.
 */
export function DialogueCharacterStage({
  rigId,
  grade,
  outfit,
  who,
  side,
  talkKey,
  hidden = false,
}: {
  rigId: CharacterId;
  grade: 6 | 9;
  outfit?: OutfitStyle;
  who: string;
  side: 'left' | 'right';
  talkKey: string | number;
  /** Câu suy nghĩ: giữ model trong DOM nhưng không cho thấy. */
  hidden?: boolean;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const stageRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    outline: OutlineEffect;
    cache: Map<string, CachedActor>;
    activeKey: string | null;
    talkUntil: number;
  } | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const width = Math.max(150, el.clientWidth || 260);
    const height = Math.max(200, el.clientHeight || 340);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 20);
    camera.position.set(0, 0.96, 1.95);
    camera.lookAt(0, 0.93, 0);

    const hemi = new THREE.HemisphereLight('#ffffff', '#cfc0a6', 1.3);
    const keyLight = new THREE.DirectionalLight('#fff8eb', 1.2);
    keyLight.position.set(1.4, 2.8, 2.4);
    const rim = new THREE.DirectionalLight('#fff2dc', 0.45);
    rim.position.set(-1.5, 1.6, -1.2);
    scene.add(hemi, keyLight, rim);

    let renderer: THREE.WebGLRenderer;
    let outline: OutlineEffect;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
      renderer.setPixelRatio(clampedPixelRatio(2));
      renderer.setSize(width, height);
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      outline = new OutlineEffect(renderer, { defaultThickness: 0.0045, defaultColor: [0.22, 0.15, 0.13], defaultAlpha: 1 });
      el.innerHTML = '';
      el.appendChild(renderer.domElement);
    } catch {
      setWebglFailed(true);
      return;
    }

    const cache = new Map<string, CachedActor>();
    stageRef.current = { scene, camera, renderer, outline, cache, activeKey: null, talkUntil: 0 };

    const ro = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          const w = Math.max(120, el.clientWidth || 260);
          const h = Math.max(160, el.clientHeight || 340);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        })
      : null;
    ro?.observe(el);

    let raf = 0;
    let lastT = performance.now();
    const loop = () => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      const st = stageRef.current;
      if (st?.activeKey) {
        const actor = st.cache.get(st.activeKey);
        if (actor) {
          if (now > st.talkUntil && actor.anim.motion === 'talk') {
            actor.anim.setMotion('idle');
          }
          actor.anim.update(dt);
        }
      }
      outline.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      stageRef.current = null;
      cache.clear();
      renderer.forceContextLoss();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    const st = stageRef.current;
    if (!st) return;

    const isPlayer = rigId === 'player1' || rigId === 'player2';
    const outfitKey = isPlayer && outfit ? JSON.stringify(outfit) : 'uniform';
    const cacheKey = `${rigId}:g${grade}:${outfitKey}`;

    for (const [k, entry] of st.cache.entries()) {
      entry.rig.root.visible = k === cacheKey;
    }

    let actor = st.cache.get(cacheKey);
    if (!actor) {
      const rig = buildCharacter(rigId, grade, isPlayer && outfit ? { outfit } : {});
      const anim = new CharacterAnimator(rig);
      st.scene.add(rig.root);
      const { centerY, camDist } = computeHalfBodyFraming(rig);
      actor = { rig, anim, centerY, camDist };
      st.cache.set(cacheKey, actor);
    }

    st.camera.position.set(0, actor.centerY + 0.03, actor.camDist);
    st.camera.lookAt(0, actor.centerY, 0);
    actor.rig.root.rotation.y = side === 'left' ? 0.30 : -0.30;
    actor.rig.root.visible = true;
    actor.anim.setMotion('talk');
    st.activeKey = cacheKey;
    st.talkUntil = performance.now() + 1850;
  }, [rigId, grade, outfit, side, talkKey]);

  if (webglFailed) {
    const initial = (who || '?').trim().slice(0, 1).toUpperCase();
    return (
      <div class={`g-dlg-char-slot is-${side} is-fallback${hidden ? ' is-hidden' : ''}`} aria-label={who}>
        <div class="g-dlg-char-fallback-badge">{initial}</div>
      </div>
    );
  }

  return <div class={`g-dlg-char-slot is-${side}${hidden ? ' is-hidden' : ''}`} ref={hostRef} data-speaker-rig={rigId} aria-label={who} />;
}
