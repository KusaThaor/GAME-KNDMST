/**
 * NPC nền sân trường (học sinh + thầy cô) cho Trang 1–4: dựng bằng rig nhân vật chính, không có mặt.
 *  - Đổi người theo buổi (ra chơi / tan trường / mưa) theo bước đang chơi: src/config/backgroundNpcs.ts.
 *  - Đứng tụm thành nhóm thay phiên nhau nói, ngồi trong lớp, hoặc đi dạo chậm theo lộ trình.
 *  - Có thân va chạm (`World.addBodies`) nên người chơi và NPC không đi xuyên nhau; người đi dạo dừng khi bị chắn.
 *  - Đứng yên khi cảnh đang nhòe ký ức cuối Trang.
 */
import * as THREE from 'three';
import { CharacterAnimator } from '../../../actors/character/animate';
import { BG_NPC_ROSTER, bgSceneFor, type BgNpcSpec, type BgScene } from '../../../config/backgroundNpcs';
import type { ColliderShape } from '../../types';
import { buildBgFigure, buildPodium, seatLift } from '../bgFigure';
import type { DressingCtx, DressingSet } from '../index';

/** Bán kính thân (m): đứng / đi dạo. */
const BODY_R = { stand: 0.32, walk: 0.28 } as const;
/** Người đi dạo dừng khi người chơi ở gần hơn khoảng này và nằm phía trước. */
const YIELD_DIST = 1.05;
/** Camera sát đầu hơn khoảng này thì ẩn người đó để không che cả màn hình. */
const CAMERA_CLEAR = 0.65;
/** Mỗi người trong nhóm nói chừng này giây rồi tới người kế. */
const TALK_TURN = 3.4;

interface Walk { path: NonNullable<BgNpcSpec['path']>; speed: number; seg: number; t: number; pause: number }
interface Actor {
  spec: BgNpcSpec;
  node: THREE.Group;
  anim: CharacterAnimator | null;
  height: number;
  baseY: number;
  active: boolean;
  body: ColliderShape | null;
  walk: Walk | null;
  turn: number;
  groupSize: number;
}

const turnToward = (cur: number, want: number, k: number) => cur + Math.atan2(Math.sin(want - cur), Math.cos(want - cur)) * Math.min(1, k);

const m1BackgroundNpcsSet: DressingSet = {
  id: 'm1_background_npcs',
  appliesTo(ctx: DressingCtx): boolean {
    return ctx.dayId.startsWith('d.g06') || ctx.dayId.startsWith('d.g07');
  },
  build(ctx: DressingCtx): THREE.Object3D {
    const root = new THREE.Group();
    root.name = 'dressing:m1_background_npcs';
    const actors: Actor[] = [];
    const bodies: ColliderShape[] = [];

    for (const [i, spec] of BG_NPC_ROSTER.entries()) {
      // khu chưa mở trong Ngày này (vd. lớp học ở Trang 3) thì không đặt người vào
      const zone = ctx.world.zoneAt?.(spec.x, spec.z) ?? null;
      if (zone && ctx.world.isOpen && !ctx.world.isOpen(zone)) continue;

      const fig = buildBgFigure(spec, { scarf: ctx.decor.scarf });
      const node = new THREE.Group();
      node.name = spec.id;
      // animator tự đặt lại rig.root.position.y mỗi khung hình → độ nâng của bục đặt ở nhóm bọc ngoài
      const stage = new THREE.Group();
      stage.add(fig.rig.root);
      node.add(stage);
      const floor = ctx.world.ground(spec.x, spec.z, 0.5) ?? 0;
      const baseY = floor + (spec.pose === 'sit' ? seatLift(fig.rig) : 0);
      node.position.set(spec.x, baseY, spec.z);
      node.rotation.y = spec.facing;
      if (spec.id === 'bg_teacher_class') {
        const podium = buildPodium();
        podium.position.y = 0.04;
        node.add(podium);
        stage.position.y = 0.08;
      }
      root.add(node);

      // người ngồi đã nằm trong hộp va chạm của bàn học → không thêm thân riêng
      let body: ColliderShape | null = null;
      if (spec.pose !== 'sit') {
        const r = BODY_R[spec.pose];
        body = { id: `bg:${spec.id}`, zone: zone ?? '', type: 'circle', r, cx: spec.x, cz: spec.z, hx: r, hz: r, rot: 0, y0: floor, y1: floor + fig.height, blocksCamera: false };
        bodies.push(body);
      }

      let anim: CharacterAnimator | null = null;
      if (spec.pose !== 'sit') anim = new CharacterAnimator(fig.rig, i + 3);
      const mates = spec.chat ? BG_NPC_ROSTER.filter((n) => n.chat === spec.chat) : [];
      actors.push({
        spec, node, anim, height: fig.height, baseY: floor, active: true, body,
        walk: spec.path ? { path: spec.path, speed: spec.speed ?? 0.8, seg: 0, t: 0, pause: (i % 4) * 0.3 } : null,
        turn: mates.findIndex((n) => n.id === spec.id),
        groupSize: mates.length,
      });
    }
    ctx.world.addBodies?.(bodies);

    const setActive = (a: Actor, active: boolean) => {
      a.active = active;
      a.node.visible = active;
      if (a.body) {
        // tắt va chạm bằng cách hạ nóc xuống dưới mặt đất (CollisionWorld bỏ qua vật thấp bước qua được)
        a.body.y1 = active ? a.baseY + a.height : -1e9;
      }
    };
    let scene: BgScene | null = null;
    const apply = (stepId: string | null | undefined) => {
      const next = bgSceneFor(ctx.dayId, stepId);
      if (next === scene) return;
      scene = next;
      for (const a of actors) setActive(a, a.spec.when.includes(next));
    };
    apply(ctx.stepId);
    ctx.onStep?.((id) => apply(id));

    const head = new THREE.Vector3();
    ctx.addUpdate((dt, t) => {
      const player = ctx.playerPosition?.();
      const camera = ctx.cameraPosition?.();
      const frozen = ctx.isMemoryBlurred?.() ?? false;

      for (const a of actors) {
        if (!a.active) continue;
        if (camera) {
          head.set(a.node.position.x, a.node.position.y + a.height * 0.75, a.node.position.z);
          a.node.visible = head.distanceTo(camera) > CAMERA_CLEAR;
        }
        if (!a.anim) continue;

        let walking = false;
        const w = a.walk;
        if (w && !frozen) {
          const from = w.path[w.seg], nextIdx = (w.seg + 1) % w.path.length, to = w.path[nextIdx];
          const dx = to.x - from.x, dz = to.z - from.z;
          const len = Math.max(0.01, Math.hypot(dx, dz));
          const px = player ? player.x - a.node.position.x : 0, pz = player ? player.z - a.node.position.z : 0;
          const gap = player ? Math.hypot(px, pz) : Infinity;
          const blocked = gap < YIELD_DIST && (px * dx + pz * dz) / len > 0;
          if (w.pause > 0) w.pause = Math.max(0, w.pause - dt);
          else if (!blocked) {
            walking = true;
            a.node.rotation.y = turnToward(a.node.rotation.y, Math.atan2(dx, dz), dt * 7);
            w.t += (w.speed * dt) / len;
            if (w.t >= 1) { w.t = 0; w.seg = nextIdx; w.pause = to.pause; }
            const nx = w.path[w.seg].x + (w.t ? dx * w.t : 0), nz = w.path[w.seg].z + (w.t ? dz * w.t : 0);
            a.baseY = ctx.world.ground(nx, nz, a.baseY + 0.5) ?? a.baseY;
            a.node.position.set(nx, a.baseY, nz);
            if (a.body) { a.body.cx = nx; a.body.cz = nz; a.body.y0 = a.baseY; a.body.y1 = a.baseY + a.height; }
          }
        }

        const speaking = !frozen && a.groupSize > 1 && Math.floor(t / TALK_TURN) % a.groupSize === a.turn;
        a.anim.speed = walking ? a.walk!.speed : 0;
        const motion = walking ? 'walk' : speaking ? 'talk' : 'idle';
        if (a.anim.motion !== motion) { a.anim.setMotion(motion); if (walking) a.anim.speed = a.walk!.speed; }
        if (!frozen) a.anim.update(dt);
      }
    });

    return root;
  },
};

export default m1BackgroundNpcsSet;
