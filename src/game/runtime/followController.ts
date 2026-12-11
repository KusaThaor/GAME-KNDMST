/**
 * GDD Trang 1 v0.4 §6 — nối bước `follow` (Đức dẫn tới cửa lớp 6A1) vào cảnh 3D.
 * Logic quyết định nằm ở guideRunner.ts (thuần); file này đọc vị trí từ dayScene, thực thi lệnh (đi, đứng đợi, chạy đi đón),
 * phát lời bằng khung thoại thường (mỗi câu một khung), mở cửa và hoàn thành bước. Cửa mở = mốc lưu (engine.complete → checkpoint).
 */
import type { DialogueLine, MemoryDay, Step } from '../../content/types';
import type { QuestEngine } from '../../systems/questEngine';
import type { DayScene } from '../scenes/dayScene';
import { createGuideRunner, nearestOnPolyline, type GuideAction, type GuideRunner, type Pt } from './guideRunner';

type FollowStep = Extract<Step, { kind: 'follow' }>;

export interface FollowControllerDeps {
  engine: QuestEngine;
  scene: () => DayScene | null;
  day: () => MemoryDay | null;
  /** Phát lời bằng khung thoại thường (xếp hàng); resolve false khi cảnh bị hủy. Điều khiển khóa trong lúc thoại. */
  say: (lines: DialogueLine[]) => Promise<boolean>;
  rng?: () => number;
}

/** Đi dẫn đường chậm hơn đi bộ thường để người chơi theo kịp. */
const LEAD_SPEED = 0.8;

/** Đã đi qua bước `follow` của quest chưa (cửa lớp phải mở) — dùng cả khi tải lại giữa chừng. */
export function doorsShouldBeOpen(engine: QuestEngine, day: MemoryDay): boolean {
  const main = engine.mainStep();
  if (!main) return true;                                     // hết chuỗi Main
  const steps = main.quest.steps;
  const follow = steps.findIndex((s) => s.kind === 'follow');
  return follow >= 0 && main.quest.steps.indexOf(main.step) > follow && day.closed_doors !== undefined;
}

export function createFollowController(deps: FollowControllerDeps) {
  const { engine } = deps;
  let runner: GuideRunner | null = null;
  let stepId: string | null = null;
  let resumedMount = false;
  /** Đang nói / đang kết thúc đoạn dẫn: không nhận lệnh mới. */
  let talking = false;
  let generation = 0;

  /** Đức đứng lại, quay mặt về người chơi rồi nói; xong mới đi tiếp. */
  function speak(step: FollowStep, scene: DayScene, lines: DialogueLine[], then?: () => void) {
    if (talking) return;
    talking = true;
    const mine = generation;
    const finish = (ok: boolean) => {
      if (mine !== generation) return;
      talking = false;
      if (ok) then?.();
    };
    scene.stopActor(step.guide);
    scene.faceActor(step.guide, 'player');
    void deps.say(lines).then(finish, () => finish(false));
  }

  function reset() {
    runner = null; stepId = null; talking = false; generation++;
  }

  /** Mỗi lần dựng lại cảnh Ngày: `resumed` = tải lại giữa chừng (đặt lại Đức/người chơi vào tuyến). */
  function mount(resumed: boolean) { reset(); resumedMount = resumed; }

  function start(step: FollowStep, scene: DayScene) {
    const spots = step.route.map((id) => scene.markerSpot(id)).filter((m): m is NonNullable<typeof m> => !!m);
    const door = scene.markerSpot(step.door);
    if (spots.length < 2 || !door) { console.warn(`[follow] ${step.id}: thiếu marker tuyến/cửa`); return; }
    const route: Pt[] = spots.map((m) => ({ x: m.x, z: m.z }));
    runner = createGuideRunner({
      route, door: { x: door.x, z: door.z },
      lostCount: step.lost_lines?.length ?? 0,
      hasRemind: !!step.remind_line,
      remindAfterS: step.remind_after_s,
      rng: deps.rng,
    });
    stepId = step.id;
    if (resumedMount) {
      // Tải lại trước mốc mở cửa: đưa Đức tới chỗ người chơi (nếu quá xa) rồi dẫn tiếp từ điểm nhập tuyến gần nhất.
      resumedMount = false;
      const p = scene.playerPosition;
      const near = nearestOnPolyline({ x: p.x, z: p.z }, route);
      runner.setLeg(near.segment + 1);
      const g = scene.actorPose(step.guide);
      if (g && Math.hypot(g.x - p.x, g.z - p.z) > 8) void scene.approachPlayer(step.guide);
    } else resumedMount = false;
  }

  function act(a: GuideAction, step: FollowStep, scene: DayScene) {
    switch (a.type) {
      case 'move': void scene.moveActorToPoint(step.guide, a.to.x, a.to.z, a.pace, { speed: a.pace === 'walk' ? LEAD_SPEED : 1, aroundPlayer: true }); break;
      case 'hold':
        scene.stopActor(step.guide);
        if (a.wave) { scene.faceActor(step.guide, 'player'); scene.setActorMotion(step.guide, 'pose_wave'); }
        break;
      case 'fetch': scene.stopActor(step.guide); void scene.approachPlayer(step.guide); break;
      case 'say': {
        const line = a.kind === 'remind' ? step.remind_line : step.lost_lines?.[a.index];
        if (line) speak(step, scene, [line]);
        break;
      }
      // suy nghĩ của người chơi: không dừng Đức đang chạy tới
      case 'locked':
        if (step.door_locked_line && !talking) void deps.say([step.door_locked_line]);
        break;
      case 'open': {
        const done = () => {
          for (const id of deps.day()?.closed_doors ?? []) scene.setDoorOpen(id, true);
          scene.stopActor(step.guide);
          engine.complete(step.id);
        };
        if (a.caughtUp && step.arrive_lines?.length) speak(step, scene, step.arrive_lines, done);
        else done();
        break;
      }
    }
  }

  /** `active`: đang chơi chủ động (không menu/thoại/fade/tab ẩn). */
  function tick(dt: number, active: boolean) {
    const scene = deps.scene();
    const step = engine.mainStep()?.step;
    if (!scene || !step || step.kind !== 'follow') { if (runner) reset(); return; }
    if (stepId !== step.id) start(step, scene);
    if (!runner || talking) return;
    const guide = scene.actorPose(step.guide);
    if (!guide) return;
    const p = scene.playerPosition;
    for (const a of runner.tick({ dt, active, player: { x: p.x, z: p.z }, guide: { x: guide.x, z: guide.z } })) act(a, step, scene);
  }

  return { tick, mount, reset, runner: () => runner };
}

export type FollowController = ReturnType<typeof createFollowController>;
