/**
 * Điều khiển một Ngày ký ức: nạp scene Ngày, HUD mục tiêu, kiểm tra lại gần / tương tác,
 * vòng lặp cập nhật scene, đổi kiểu camera và menu trong Ngày.
 */
import { CAMERA_MODES, nextCameraMode } from '../../config/camera';
import { findDayOpening } from '../../config/opening';
import type { ContentIndex } from '../../content/indexContent';
import type { MemoryDay, Step } from '../../content/types';
import type { EventBus } from '../../core/eventBus';
import type { SaveState } from '../../core/save';
import type { ArtStyle } from '../../render/style';
import type { GameFlow } from '../../systems/gameFlow';
import type { QuestEngine, TriggerResult } from '../../systems/questEngine';
import type { UiState, UiStore } from '../../ui/game/store';
import { formatProblems } from '../../world/validate';
import type { GameInput } from '../input';
import { buildDayScene, type DayControl, type DayScene } from '../scenes/dayScene';
import { setRainAmbience } from '../sfx';
import type { GameView } from '../view';
import {
  computeCompass,
  computeMapBounds,
  resolvePrimaryTargetId,
  type MapBounds,
  type MapTargetPin,
  type MapZoneRegion,
} from './navigationHud';
import { createChecklistRunner } from './checklistRunner';
import { createDiscoveryRunner } from './discoveryRunner';
import { createOpeningRunner } from './openingRunner';
import type { PhotoModeController } from './photoModeController';
import { isSelfPresenting, type PresentationQueue } from './presentationQueue';
import { resolveZoneName } from './zoneNames';

export interface DayControllerDeps {
  idx: ContentIndex;
  save: SaveState;
  bus: EventBus;
  engine: QuestEngine;
  flow: GameFlow;
  ui: UiStore;
  input: GameInput;
  view: GameView;
  getQueue: () => PresentationQueue;
  style: ArtStyle | undefined;
  camOpts: { modeSwitch: boolean; freeLook: boolean };
  fmt: (text: string) => string;
  setPrompt: (id: string | null, prompt: UiState['prompt']) => void;
  goHub: () => Promise<void>;
  /** Thẻ bối cảnh lúc vào Ngày (narrativeRunner.openTitleCard). */
  openTitleCard: (step: Step, alive: () => boolean) => Promise<boolean>;
  /** Máy ảnh tự do (tạo sau controller này nên lấy qua hàm). */
  photoMode: () => PhotoModeController;
}

export function createDayController(deps: DayControllerDeps) {
  const { idx, save, bus, engine, flow, ui, input, view, getQueue, style, camOpts, fmt, setPrompt, goHub, openTitleCard } = deps;

  let dayScene: DayScene | null = null;
  let currentDay: MemoryDay | null = null;
  let toastTimer = 0;
  let lastZoneName: string | null = null;
  let unsubStepCompleted: (() => void) | null = null;
  let cachedRegions: MapZoneRegion[] = [];
  let cachedBounds: MapBounds = { minX: -20, minZ: -20, maxX: 20, maxZ: 20 };
  let activeHighlightIds: string[] = [];
  let recallTarget: { id: string; label: string } | null = null;
  let lastNavEmit = 0;
  let lastNavSnap: { x: number; z: number; facing: number; yaw: number; primary: string | null; zone: string | null } | null = null;
  /** Góc khám phá sân trường (map_thcs): món nhỏ giấu quanh sân, chỉ hiện khi đi tự do. */
  const discovery = createDiscoveryRunner({ idx, save, bus, engine, ui, getQueue, env: __APP_ENV__ === 'production' ? 'production' : 'test' });
  /** Bảng "Việc nhỏ trước giờ tan trường" (VKU-R2): việc nhỏ để người chơi luôn có điều tiếp theo để làm. */
  const checklist = createChecklistRunner({ save, bus, ui, env: __APP_ENV__ === 'production' ? 'production' : 'test' });

  /** Cảnh mở đầu (config/opening.ts): hướng dẫn điều khiển → nhân vật tự chạy tới → vào thoại. */
  let openingStepId: string | null = null;
  const opening = createOpeningRunner({
    ui,
    approach: (actor) => dayScene?.approachPlayer(actor) ?? Promise.resolve(false),
    meet: (actor) => {
      const r = engine.trigger('interact', actor);
      if (r) present(r);
    },
  });

  function toast(text: string | null, ms = 2600) {
    window.clearTimeout(toastTimer);
    ui.set({ toast: text });
    if (text) toastTimer = window.setTimeout(() => ui.set({ toast: null }), ms);
  }

  function syncNavHud(force = false) {
    if (!dayScene || !currentDay) return;
    const now = performance.now();
    if (!force && now - lastNavEmit < 50) return;
    const nav = dayScene.navState();
    const wanted = recallTarget ? recallTarget.id : resolvePrimaryTargetId(engine, dayScene.targets, nav, new Set(activeHighlightIds));
    const primaryId = wanted === opening.heldActor() ? null : wanted;   // mở màn: chưa chỉ đường tới người sắp tự chạy tới
    dayScene.setPrimaryTarget(primaryId);
    const zone = dayScene.zone;
    if (
      !force &&
      lastNavSnap &&
      Math.abs(nav.x - lastNavSnap.x) < 0.02 &&
      Math.abs(nav.z - lastNavSnap.z) < 0.02 &&
      Math.abs(nav.facing - lastNavSnap.facing) < 0.015 &&
      Math.abs(nav.cameraYaw - lastNavSnap.yaw) < 0.015 &&
      lastNavSnap.primary === primaryId &&
      lastNavSnap.zone === zone
    ) return;
    lastNavEmit = now;
    lastNavSnap = { x: nav.x, z: nav.z, facing: nav.facing, yaw: nav.cameraYaw, primary: primaryId, zone };
    const primaryTarget = primaryId ? dayScene.targets.find((t) => t.id === primaryId) ?? null : null;
    const primaryLabel = primaryTarget ? (recallTarget && primaryTarget.id === recallTarget.id ? recallTarget.label : fmt(primaryTarget.label)) : '';
    const questCompass = primaryTarget ? computeCompass(nav, nav.cameraYaw, { label: primaryLabel, position: primaryTarget.position }) : null;
    const pinIds = new Set<string>(activeHighlightIds);
    if (primaryId) pinIds.add(primaryId);
    const targets: MapTargetPin[] = [];
    for (const id of pinIds) {
      const t = dayScene.targets.find((x) => x.id === id);
      if (!t) continue;
      targets.push({ id: t.id, label: fmt(t.label), x: t.position.x, z: t.position.z, primary: t.id === primaryId, kind: t.kind });
    }
    const zoneLabel = zone ? (resolveZoneName(currentDay, zone, engine, idx) ?? zone) : null;
    ui.set({
      questCompass,
      minimap: {
        zones: cachedRegions,
        bounds: cachedBounds,
        player: { x: nav.x, z: nav.z, facing: nav.facing, cameraYaw: nav.cameraYaw },
        targets,
        currentZone: zoneLabel,
      },
    });
  }

  function refreshHud() {
    const steps = engine.activeSteps();
    const main = engine.mainStep() ?? steps[0];
    const aiTargets = new Set<string>();
    const nonAiTargets = new Set<string>();
    for (const r of steps) {
      const target = r.step.kind === 'talk' ? r.step.with : (r.step.kind === 'goto' || r.step.kind === 'interact' || r.step.kind === 'place') ? r.step.target : null;
      if (!target) continue;
      if (r.quest.ownership_label === 'AI_PROPOSED') aiTargets.add(target);
      else nonAiTargets.add(target);
    }
    const highlights = recallTarget
      ? [recallTarget.id]
      : engine.targetsOfInterest().filter((id) => id !== opening.heldActor() && (nonAiTargets.has(id) || !aiTargets.has(id) && engine.optionalQuests().some((q) => q.quest.ownership_label !== 'AI_PROPOSED')));
    activeHighlightIds = highlights;
    if (!recallTarget) {
      ui.set({
        // mở màn: chưa nhắc "nói chuyện với bạn vừa nhặt vở" khi chuyện đó chưa xảy ra
        objective: opening.active() && main?.step.id === openingStepId ? null : main?.step.objective ? fmt(main.step.objective) : main ? fmt(main.quest.title) : null,
        quests: engine.optionalQuests().map((q) => ({ title: fmt(q.quest.title), type: q.quest.type, state: q.state })),
        canEndDay: engine.phase === 'free_after_main',
      });
    }
    dayScene?.setHighlights(highlights);
    syncNavHud(true);
  }

  function setRecallTarget(target: { id: string; label: string } | null) {
    recallTarget = target;
    if (dayScene) refreshHud();
  }

  function nearestUseful() {
    if (!dayScene) return null;
    const p = dayScene.playerPosition;
    if (recallTarget) {
      const rt = dayScene.targets.find((t) => t.id === recallTarget!.id);
      if (rt && rt.position.distanceTo(p) <= Math.max(rt.radius, 2.6)) {
        return { ...rt, label: recallTarget.label };
      }
      return null;
    }
    const held = opening.heldActor();
    return dayScene.targets.filter((t) => t.id !== held && t.position.distanceTo(p) <= t.radius && engine.peek('interact', t.id) && groupArrived(t.id))
      .sort((a, b) => a.position.distanceTo(p) - b.position.distanceTo(p))[0] ?? null;
  }

  function groupArrived(target: string) {
    if (!dayScene || (target !== 'itr.thcs.rain_shelter' && target !== 'itr.thcs.rainbow_photo')) return true;
    const center = dayScene.targets.find(t => t.id === target)?.position;
    if (!center) return false;
    const radius = target === 'itr.thcs.rain_shelter' ? 2.3 : 5.5;
    return ['NPC_A', 'NPC_B', 'NPC_C', 'NPC_D'].every(actor => {
      const npc = dayScene!.targets.find(t => t.id === actor);
      return !!npc && npc.position.distanceTo(center) <= radius;
    });
  }

  function proximity() {
    if (!dayScene || engine.context?.kind !== 'day') return;
    const queue = getQueue();
    const p = dayScene.playerPosition;
    for (const t of dayScene.targets) {
      if (queue.locked()) break;
      const near = t.position.distanceTo(p) <= t.radius;
      if (near && groupArrived(t.id) && engine.peek('arrive', t.id) && engine.trigger('arrive', t.id)) void queue.enqueue(queue.drain);
    }
    const tgt = queue.locked() ? null : nearestUseful();
    const portal = tgt || queue.locked() ? null : dayScene.portalPrompt();
    const disc = tgt || portal || queue.locked() ? null : discovery.prompt();
    const id = tgt?.id ?? portal?.id ?? disc?.id ?? null;
    setPrompt(id, tgt ? { key: 'E', text: fmt(tgt.label) } : portal ? { key: 'E', text: fmt(portal.label) } : disc ? { key: 'E', text: disc.text } : null);
  }

  function interact() {
    const queue = getQueue();
    if (queue.locked() || opening.frozen() || engine.context?.kind !== 'day') return;
    const tgt = nearestUseful();
    if (!tgt) { if (!dayScene?.usePortal()) discovery.interact(); return; }
    const r = engine.trigger('interact', tgt.id);
    if (r) present(r);
  }

  /** Trình diễn kết quả một lần tương tác (thoại của bước talk/interact) rồi chạy tiếp các bước tự hiện. */
  function present(r: TriggerResult) {
    const queue = getQueue();
    void queue.enqueue(async () => {
      if (r.action === 'present') {
        const s = r.ref.step;
        const lines = s.kind === 'talk' ? s.lines : s.kind === 'interact' ? s.lines ?? [] : [];
        const ep = queue.getEpoch();
        await queue.runStep(s, () => ep === queue.getEpoch(), () => queue.playLines(lines, s), () => engine.complete(s.id));
      }
      await queue.drain();
    });
  }

  /** Đổi kiểu điều khiển camera Chuẩn → A → B → Chuẩn (lưu cục bộ trong file lưu; không vào analytics). */
  function toggleCameraMode() {
    if (ui.get().mode !== 'day' || !camOpts.modeSwitch) return;
    const next = nextCameraMode(save.settings.camera_mode);
    save.settings.camera_mode = next;
    input.setLookMode(CAMERA_MODES[next].look);
    ui.set({ cameraMode: next });
    toast(input.device === 'touch' ? `Camera: ${CAMERA_MODES[next].label}` : `${CAMERA_MODES[next].label}: ${CAMERA_MODES[next].hint}`, 3600);
    bus.emit('save_requested', { reason: 'settings' });
  }

  /** "Nhìn tự do": tùy chọn riêng, giữ nguyên kiểu camera đang chọn (lưu cục bộ; không vào analytics). */
  function toggleFreeLook() {
    if (!camOpts.freeLook) return;
    const on = !save.settings.free_look;
    save.settings.free_look = on;
    input.setFreeLook(on);
    ui.set({ freeLook: on });
    toast(on ? 'Nhìn tự do: BẬT — bấm vào màn hình, rồi rê touchpad để nhìn · Esc để thả' : 'Nhìn tự do: TẮT', 4200);
    bus.emit('save_requested', { reason: 'settings' });
  }

  function restoreCast(scene: DayScene, day: MemoryDay) {
    const step = engine.mainStep()?.step;
    if (day.id === 'd.g07.03' && step) {
      scene.setPlayerFollowers([]);
      const id = step.id.split('.').pop();
      const group = ['s09', 's10', 's11', 's12'].includes(id!) ? 'shelter'
        : ['s07', 's08'].includes(id!) ? 'rainbow_group' : 'phuong_group';
      for (const [index, npc] of day.npc_placements.entries()) {
        const marker = id === 's01' ? npc.marker : 'spot.thcs.' + group + '_' + (index + 1);
        if (marker) scene.teleportActor(npc.actor, marker);
        scene.setActorProp(npc.actor, null);
        scene.setActorMotion(npc.actor, 'idle');
      }
      scene.setStandZone(null);
      scene.setWeather(day.weather_by_step?.[step.id] ?? 'late_afternoon');
      return;
    }
    const main = engine.mainStep();
    if (day.id !== 'd.g07.02' || !main) return;
    scene.setPlayerFollowers([]);
    scene.setPlayerGuide(undefined);
    for (const npc of day.npc_placements) {
      if (npc.marker) scene.teleportActor(npc.actor, npc.marker);
      scene.setActorProp(npc.actor, null);
    }
    if (main.step.guide && main.step.id === 'q_m1_main_03.s09' && scene.zone === 'zone.thcs.base') {
      scene.teleportActor(main.step.guide.actor, 'spot.thcs.base_quan');
    } else if (main.step.guide && (main.step.id === 'q_m1_main_03.s09' || scene.zone === 'zone.thcs.field' || scene.zone === 'zone.thcs.base')) {
      scene.teleportActor(main.step.guide.actor, 'spot.thcs.quan_chau');
    }
    // Các mốc cũ s02–s07 và các mốc mới sau cuộc gặp đều cần đủ nhóm ở căn cứ.
    const meeting = main.quest.steps.find((step) => step.id === 'q_m1_main_03.s09');
    if (!meeting || main.index <= main.quest.steps.indexOf(meeting)) return;
    for (const cue of meeting.stage ?? []) {
      if (cue.cue === 'teleport') scene.teleportActor(cue.actor, cue.to);
    }
  }

  async function mount(day: MemoryDay, replay: boolean, resume: boolean) {
    const queue = getQueue();
    if (!resume) { engine.startDay(day.id, { replay }); save.current.zone_id = null; }
    const ep = queue.getEpoch();
    const scene = await buildDayScene(day, idx, save.appearance.gender, {
      style,
      flag: n => engine.flag(n),
      bus,
      stepId: engine.mainStep()?.step.id,
      startZone: resume ? save.current.zone_id : null,
      playerOutfit: save.player_outfit,
      rainAudio: setRainAmbience,
    });
    if (ep !== queue.getEpoch()) { scene.dispose(); return; }       // người chơi đã rời đi trong lúc tải
    currentDay = day; dayScene = scene;
    if (resume) restoreCast(scene, day);
    if (scene.problems.length) console.warn(`[world] ${day.map_id}:\n${formatProblems(scene.problems)}`);
    view.setScene(scene.scene, scene.camera);
    discovery.mount(scene, day);
    checklist.mount(day, {
      zonesAvailable: day.open_zones?.length ?? new Set(scene.mapRegions().map((r) => r.zone)).size,
      discoveryAvailable: discovery.debug().filter((it) => it.unlocked && !it.found).length,
      mainDone: engine.phase === 'end_prompt' || engine.phase === 'free_after_main'
        || (day.main_chain.length > 0 && day.main_chain.every((q) => save.quests[q]?.state === 'completed')),
      currentZone: scene.zone,
    });
    input.setLookMode(CAMERA_MODES[save.settings.camera_mode].look);
    // Tên khu hiện thoáng khi bước vào; `zone_entered` ghi một lần cho mỗi khu trong một lượt vào Ngày.
    const zoneName = (id: string | null) => resolveZoneName(day, id, engine, idx);
    const seenZones = new Set<string>();
    const enterZone = (id: string, record: boolean) => {
      save.current.zone_id = id;
      const name = zoneName(id);
      lastZoneName = name;
      toast(name);
      if (record && !seenZones.has(id)) bus.emit('zone_entered', { memory_day_id: day.id, zone_id: id });
      seenZones.add(id);
    };
    unsubStepCompleted?.();
    unsubStepCompleted = bus.on('step_completed', () => {
      if (!dayScene || currentDay !== day || !dayScene.zone) return;
      const nextName = zoneName(dayScene.zone);
      if (nextName !== lastZoneName) {
        lastZoneName = nextName;
        toast(nextName);
      }
    });
    scene.onZoneChange = (to) => { enterZone(to, true); bus.emit('save_requested', { reason: 'zone' }); };
    cachedRegions = scene.mapRegions().map((r) => ({ ...r, name: zoneName(r.zone) ?? r.zone }));
    cachedBounds = computeMapBounds(cachedRegions, scene.targets.map((t) => ({ x: t.position.x, z: t.position.z })));
    lastNavSnap = null;
    // Thẻ bối cảnh đặt TRƯỚC khi mở màn tối → màn tối tan ra là thấy thẻ ngay, không đợi người chơi tương tác.
    const card = beginStory(day);
    ui.set({ mode: 'day', inReplay: replay, panel: null, mapOpen: false, cameraMode: save.settings.camera_mode, fade: { on: false, label: '' } });
    if (scene.zone) enterZone(scene.zone, !resume);
    if (scene.placeholder) toast('[Bản đồ chưa tải được — đang dùng mặt bằng tạm]', 6000);
    if (flow.state === 'to_day') flow.dispatch('scene_ready');
    syncNavHud(true);
    runStory(card);
  }

  /** Mở thẻ bối cảnh của bước Main đang chờ (bước tự hiện thì tự có thẻ trong lúc chạy) và cảnh mở đầu nếu có. */
  function beginStory(day: MemoryDay): Promise<boolean> {
    const queue = getQueue();
    const ep = queue.getEpoch();
    const main = engine.mainStep();
    const def = main ? findDayOpening(day.id, main.step.id) : null;
    openingStepId = def?.stepId ?? null;
    if (def) opening.start(def, { tutorial: !engine.isReplay }); else opening.reset();
    return main && !isSelfPresenting(main.step) ? openTitleCard(main.step, () => ep === queue.getEpoch()) : Promise.resolve(true);
  }

  function runStory(card: Promise<boolean>) {
    const queue = getQueue();
    void queue.enqueue(async () => { if (await card) await queue.drain(); });
  }

  function dispose() {
    unsubStepCompleted?.();
    unsubStepCompleted = null;
    window.clearTimeout(toastTimer);
    opening.reset();
    lastZoneName = null;
    cachedRegions = [];
    activeHighlightIds = [];
    recallTarget = null;
    lastNavSnap = null;
    ui.set({ questCompass: null, minimap: null, mapOpen: false });
    checklist.dispose();
    discovery.dispose();
    dayScene?.dispose();
    dayScene = null;
    currentDay = null;
  }

  function menuRestartDay() {
    if (!currentDay || !dayScene) return;
    recallTarget = null;
    const queue = getQueue();
    queue.cancelAll();
    if (!engine.restartDay()) return;
    dayScene.toSpawn();
    restoreCast(dayScene, currentDay);
    ui.set({ panel: null });
    // Chơi lại từ đầu: người chạy tới ở cảnh mở đầu về lại chỗ đứng ban đầu.
    const actor = findDayOpening(currentDay.id, engine.mainStep()?.step.id)?.actor;
    const placement = currentDay.npc_placements.find((n) => n.actor === actor);
    if (placement?.marker) { dayScene.teleportActor(placement.actor, placement.marker); dayScene.setActorProp(placement.actor, null); }
    const card = beginStory(currentDay);
    refreshHud();
    runStory(card);
  }

  function menuLeaveDay() {
    if (!engine.isReplay) return;
    getQueue().cancelAll();
    engine.abandonReplay();
    flow.dispatch('leave_day');
    void goHub();
  }

  function menuSafeSpot() {
    const ph = ui.get().photo?.phase;
    if (ph === 'pick' || ph === 'preview') { ui.set({ panel: null }); return; }
    dayScene?.toSpawn();
    ui.set({ panel: null });
  }

  let idleAtBase = 0;
  let lastReminder = -1;
  let nearestBaseDistance = Infinity;
  function tick(dt: number, t: number, moveIntent: () => { forward: number; strafe: number; run: boolean }) {
    if (!dayScene) return;
    const camera = deps.photoMode();
    const storyLocked = getQueue().locked() || camera.active() || !!ui.get().panel || ui.get().mapOpen;
    const step = engine.mainStep()?.step;
    if (step?.id === 'q_m1_main_05.s12' && !storyLocked) {
      const marker = dayScene.markerSpot('itr.thcs.rainbow_photo');
      const pos = dayScene.playerPosition;
      const distance = marker ? Math.hypot(pos.x - marker.x, pos.z - marker.z) : 0;
      if (distance < nearestBaseDistance - 1 || distance < 1.5) {
        nearestBaseDistance = distance;
        idleAtBase = 0;
      } else idleAtBase += dt;
      if (idleAtBase >= 12) {
        const reminders = ['Quân: Lối này nè, cậu. Qua tới căn cứ là thấy.', 'Châu: Còn thấy cầu vồng kìa! Mấy người lẹ chút đi!'];
        lastReminder = lastReminder < 0 ? Math.floor(Math.random() * reminders.length) : 1 - lastReminder;
        toast(reminders[lastReminder]);
        idleAtBase = 0;
      }
    } else { idleAtBase = 0; nearestBaseDistance = Infinity; }
    dayScene.setPlayerGuide(step?.guide, storyLocked);
    dayScene.setPlayerFollowers(storyLocked ? [] : step?.followers ?? []);
    if (camera.active()) {
      const look = input.takeLook();
      camera.frame(dt, look);
      if (camera.active()) {
        // Đang chụp ảnh: vẫn đi lại được, nhưng không kích hoạt quest / cổng / góc khám phá.
        dayScene.update(dt, t, { move: camera.reviewing() ? null : moveIntent(), look: camera.lookGoesToScene() && !camera.reviewing() ? look : null });
        setPrompt(null, null);
        return;
      }
    }
    // Đang mở Album trong Ngày: đứng yên, khỏi đi lạc vào thoại phía sau cuốn sổ.
    const free = !getQueue().locked() && ui.get().panel !== 'album';
    const intent = free && !opening.frozen() ? moveIntent() : null;
    const look = input.takeLook();                    // luôn đọc để chuyển động chuột lúc đang khóa không dồn lại
    const ctl: DayControl = free
      ? { move: intent, look }
      : { move: null, look: null };
    if (!free && input.pointerLocked) input.releasePointer();
    dayScene.update(dt, t, ctl);
    if (opening.active()) {
      const s = ui.get();
      opening.tick(dt, { paused: !free || !!s.titleCard || !!s.mapOpen, move: intent, look: ctl.look, stepId: engine.mainStep()?.step.id ?? null });
    }
    dayScene.setTalkBubbles(talkBubbleIds());
    discovery.tick(dt);
    proximity();
    syncNavHud(false);
  }

  /** NPC đang có chuyện để nói → bong bóng trên đầu. Ẩn khi đang mở bảng, đang thoại/lời dẫn/thẻ, hoặc đang chụp ảnh. */
  function talkBubbleIds(): string[] {
    const s = ui.get();
    if (!dayScene || engine.context?.kind !== 'day' || getQueue().locked() || s.narrator || s.titleCard || s.mapOpen || s.photo) return [];
    const held = opening.heldActor();
    return dayScene.targets
      .filter((t) => t.kind === 'npc' && t.id !== held && (recallTarget ? t.id === recallTarget.id : engine.peek('interact', t.id)))
      .map((t) => t.id);
  }

  return {
    scene: () => dayScene,
    skipTutorial: () => opening.skip(),
    /** Người chơi vừa chụp ảnh (tính cho bước hướng dẫn "chụp ảnh"). */
    notePhoto: () => opening.notePhoto(),
    openingPhase: () => opening.phase(),
    /** Cảnh mở đầu đang dắt nhân vật chạy tới người chơi. */
    openingBusy: () => opening.frozen(),
    currentDay: () => currentDay,
    dayHandle: () => (dayScene && currentDay ? { scene: dayScene, def: currentDay } : null),
    toast,
    refreshHud,
    setRecallTarget,
    nearestUseful,
    proximity,
    interact,
    toggleCameraMode,
    toggleFreeLook,
    mount,
    dispose,
    menuRestartDay,
    menuLeaveDay,
    menuSafeSpot,
    refreshPlayerOutfit: () => dayScene?.setPlayerOutfit(save.player_outfit),
    discovery,
    checklist,
    tick,
  };
}

export type DayController = ReturnType<typeof createDayController>;
