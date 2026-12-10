/**
 * GDD Trang 1 v0.4 §6 — nối bước `follow` (Đức dẫn tới cửa lớp 6A1) vào cảnh 3D.
 * Logic quyết định nằm ở guideRunner.ts (thuần); file này đọc vị trí từ dayScene, thực thi lệnh (đi, đứng đợi, chạy đi đón),
 * hiện bong bóng ngắn tự biến mất, mở cửa và hoàn thành bước. Cửa mở = mốc lưu (engine.complete → checkpoint).
 */
import type { DialogueLine, MemoryDay, Step } from '../../content/types';
import type { QuestEngine } from '../../systems/questEngine';
import type { UiStore } from '../../ui/game/store';
import type { DayScene } from '../scenes/dayScene';
import { createGuideRunner, nearestOnPolyline, type GuideAction, type GuideRunner, type Pt } from './guideRunner';

type FollowStep = Extract<Step, { kind: 'follow' }>;

export interface FollowControllerDeps {
  engine: QuestEngine;
  ui: UiStore;
  scene: () => DayScene | null;
  day: () => MemoryDay | null;
  /** Tên hiện trên bong bóng cho một vai (NPC_A → Đức, player → tên người chơi). */
  nameOf: (speaker: string) => string;
  fmt: (text: string) => string;
  rng?: () => number;
}

/** Bong bóng tự biến mất sau chừng này giây (chơi chủ động hoặc không — chỉ để chữ không đọng lại). */
const BUBBLE_S = 6;

/** Đã đi qua bước `follow` của quest chưa (cửa lớp phải mở) — dùng cả khi tải lại giữa chừng. */
export function doorsShouldBeOpen(engine: QuestEngine, day: MemoryDay): boolean {
  const main = engine.mainStep();
  if (!main) return true;                                     // hết chuỗi Main
  const steps = main.quest.steps;
  const follow = steps.findIndex((s) => s.kind === 'follow');
  return follow >= 0 && main.quest.steps.indexOf(main.step) > follow && day.closed_doors !== undefined;
}

export function createFollowController(deps: FollowControllerDeps) {
  const { engine, ui } = deps;
  let runner: GuideRunner | null = null;
  let stepId: string | null = null;
  let resumedMount = false;
  let bubbleLeft = 0;

  function bubble(line: DialogueLine | undefined) {
    if (!line) return;
    ui.set({ guideBubble: { who: line.label ?? deps.nameOf(line.speaker), text: deps.fmt(line.text), thought: line.thought === true } });
    bubbleLeft = BUBBLE_S;
  }
  const clearBubble = () => { bubbleLeft = 0; if (ui.get().guideBubble) ui.set({ guideBubble: null }); };

  function reset() {
    runner = null; stepId = null;
    clearBubble();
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
      case 'move': void scene.moveActorToPoint(step.guide, a.to.x, a.to.z, a.pace); break;
      case 'hold':
        scene.stopActor(step.guide);
        if (a.wave) { scene.faceActor(step.guide, 'player'); scene.setActorMotion(step.guide, 'pose_wave'); }
        break;
      case 'fetch': scene.stopActor(step.guide); void scene.approachPlayer(step.guide); break;
      case 'say':
        if (a.kind === 'remind') bubble(step.remind_line);
        else bubble(step.lost_lines?.[a.index]);
        break;
      case 'locked': bubble(step.door_locked_line); break;
      case 'open': {
        const day = deps.day();
        for (const id of day?.closed_doors ?? []) scene.setDoorOpen(id, true);
        scene.stopActor(step.guide);
        clearBubble();
        engine.complete(step.id);
        break;
      }
    }
  }

  /** `active`: đang chơi chủ động (không menu/thoại/fade/tab ẩn). */
  function tick(dt: number, active: boolean) {
    if (bubbleLeft > 0) { bubbleLeft -= dt; if (bubbleLeft <= 0) clearBubble(); }
    const scene = deps.scene();
    const step = engine.mainStep()?.step;
    if (!scene || !step || step.kind !== 'follow') { if (runner) reset(); return; }
    if (stepId !== step.id) start(step, scene);
    if (!runner) return;
    const guide = scene.actorPose(step.guide);
    if (!guide) return;
    const p = scene.playerPosition;
    for (const a of runner.tick({ dt, active, player: { x: p.x, z: p.z }, guide: { x: guide.x, z: guide.z } })) act(a, step, scene);
  }

  return { tick, mount, reset, runner: () => runner };
}

export type FollowController = ReturnType<typeof createFollowController>;
