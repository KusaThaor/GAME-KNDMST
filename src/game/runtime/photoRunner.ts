/**
 * Điều phối chụp ảnh trong Ngày ký ức: đếm ngược, tự sướng nhiều tấm, chọn/chụp lại,
 * cache URL ảnh từ IndexedDB và máy ảnh ảo tự chụp dự phòng khi bước hoàn thành.
 */
import { friendMotion, type FriendBy } from '../../systems/photoFriends';
import type * as THREE from 'three';
import { CRITERIA_LABELS, PHOTO_CHALLENGE_CONFIG as CH, PHOTO_CONFIG, photoQuality } from '../../config/photo';
import { PHOTO_FACES, PHOTO_POSES, type PhotoFaceId, type PhotoFriendPoseId, type PhotoPoseId } from '../../config/photoMode';
import type { StoryTripod } from './photoModeController';
import { SHOP_DEMO_CONFIG } from '../../config/shopDemo';
import { Euler, MathUtils, Vector3 } from 'three';
import { LOOK_SENSITIVITY } from '../../config/camera';
import { lookScale } from '../../core/motionSettings';
import { PHOTO_MODE_CONFIG } from '../../config/photoMode';
import { fitFrame, liveFov } from '../../systems/photoFraming';
import type { GameInput } from '../input';
import { paperBoatsInFrame } from '../../world/props/m1/paperBoats';
import { baseSignInFrame } from '../../world/props/m1/baseSign';
import type { ContentIndex } from '../../content/indexContent';
import type { AlbumEntry, CameraPoint, CountdownLine, MemoryDay, PhotoChallenge, StageAt, Step } from '../../content/types';
import type { EventBus, PhotoCriteria } from '../../core/eventBus';
import type { PhotoStore, SaveState } from '../../core/save';
import type { ArtStyle } from '../../render/style';
import { AlbumModel, autoPhotoKey } from '../../systems/album';
import {
  aimedCamera, aimInZone, allFacesOk, askFor, askLabel, askMatches, cameraPose, challengeFails, challengeMaxShots, challengeTimer,
  DEFAULT_CHOICE, defaultPick, keepVerdict, nudgeAim, projectPoint, recordChallengeFail, reviewRules, settleChallenge, shotPassed,
  startOffset, type ChallengeChoice, type ShotChecks, type Vec3,
} from '../../systems/photoChallenge';
import { isReplayPlay, RUN_REWARD_COIN } from '../../systems/rewards';
import { resolveLines, speakerName } from '../../systems/dialogue';
import type { QuestEngine } from '../../systems/questEngine';
import type { PhotoChallengeView, PhotoView, UiStore } from '../../ui/game/store';
import { buildDayScene, type DayScene } from '../scenes/dayScene';
import type { GameView } from '../view';
import { CANCEL, type PresentationQueue } from './presentationQueue';
import type { StepHookPart } from './stepHooks';
import { syncWalletView } from './walletSync';
import { formatGameText } from './uiAdapters';

/** Máy quay ngược nên khung lệch: [ngửa lên, xoay ngang] (độ) cho các lần trước tấm cuối. */
const SELFIE_OFFSETS: [number, number][] = [[14, 9], [5, -4], [-4, 6], [8, -7]];

/** Ảnh nhóm Trang 4 (chủ dự án 11/12): dáng + mặt theo tâm trạng đã chọn, hai tấm khác hẳn nhau. Thứ tự: NPC_A → NPC_D. */
type Mood = 'warm' | 'playful' | 'deep';
type Pose = [PhotoFriendPoseId, PhotoFaceId];
const STORY_POSES: Record<'phuong' | 'rainbow', Record<Mood, Pose[]>> = {
  phuong: {
    playful: [['tada', 'laugh'], ['peace', 'happy'], ['wave', 'laugh'], ['cheer', 'laugh']],
    warm: [['wave', 'happy'], ['peace', 'happy'], ['sit', 'happy'], ['stand', 'happy']],
    deep: [['think', 'auto'], ['stand', 'happy'], ['sit', 'happy'], ['wave', 'auto']],
  },
  rainbow: {
    playful: [['cheer', 'laugh'], ['tada', 'laugh'], ['cheer', 'happy'], ['wave', 'laugh']],
    warm: [['tada', 'happy'], ['wave', 'happy'], ['cheer', 'happy'], ['peace', 'happy']],
    deep: [['wave', 'happy'], ['tada', 'auto'], ['think', 'happy'], ['sit', 'happy']],
  },
};
const STORY_ACTORS = ['NPC_A', 'NPC_B', 'NPC_C', 'NPC_D'];
const storyPoses = (rainbow: boolean, style: unknown): FriendBy => {
  const row = STORY_POSES[rainbow ? 'rainbow' : 'phuong'][style === 'playful' || style === 'deep' ? style : 'warm'];
  return Object.fromEntries(STORY_ACTORS.map((id, i) => [id, { pose: row[i][0], face: row[i][1] }]));
};

/** Xếp cả năm người vào chỗ chụp với đúng dáng — dùng cho ảnh tự chụp dự phòng (nếu không, máy chỉ thấy cảnh trống hoặc lọt trong người). */
function arrangeStoryGroup(scene: DayScene, rainbow: boolean, style: unknown) {
  const spot = 'spot.thcs.' + (rainbow ? 'rainbow_group' : 'phuong_group');
  const poses = storyPoses(rainbow, style);
  for (const [i, actor] of STORY_ACTORS.entries()) {
    scene.teleportActor(actor, spot + '_' + (i + 1));
    scene.setActorMotion(actor, friendMotion(poses[actor].pose!, i, 'idle') ?? 'idle');
  }
  scene.teleportActor('player', spot);
  scene.setPlayerMotion('pose_peace');
}

export function selfieAimOffset(n: number, total: number): [number, number] {
  if (total <= 1 || n >= total - 1) return [0, 0];
  return SELFIE_OFFSETS[n % SELFIE_OFFSETS.length];
}

export function photoShots(s: Extract<Step, { kind: 'photo' }>): number {
  if (s.mode !== 'handheld') return 1;
  const n = Math.floor(s.shots ?? 1);
  return Number.isFinite(n) && n > 1 ? n : 1;
}

export interface ScheduledCountdownLine {
  who: string;
  color: string;
  text: string;
  at_s: number;
}

/** Lọc `countdown_lines` theo điều kiện hiện tại và gán mốc `at_s` (tự rải đều nếu bỏ trống). */
export function resolveCountdownLines(
  lines: CountdownLine[] | undefined,
  timerSeconds: number,
  deps: { idx: ContentIndex; save: SaveState; engine: QuestEngine },
): ScheduledCountdownLine[] {
  if (!lines?.length) return [];
  const { idx, save, engine } = deps;
  const profile = { player_name: save.player_name, gender: save.appearance.gender };
  const resolved: { who: string; color: string; text: string; at_s?: number }[] = [];
  for (const line of lines) {
    const r = resolveLines([line], engine.conditions)[0];
    if (!r) continue;
    const chr = idx.resolveActor(r.speaker);
    resolved.push({
      who: speakerName(r.speaker, idx, profile),
      color: chr?.ui_color ?? '#3a2c26',
      text: formatGameText(r.text, save),
      at_s: line.at_s,
    });
  }
  const unscheduled = resolved.filter((l) => l.at_s === undefined).length;
  let uIdx = 0;
  return resolved
    .map((l, idxOrder) => ({
      who: l.who,
      color: l.color,
      text: l.text,
      at_s: l.at_s !== undefined ? l.at_s : (timerSeconds * (unscheduled - uIdx++)) / (unscheduled + 1),
      idxOrder,
    }))
    .sort((a, b) => (b.at_s !== a.at_s ? b.at_s - a.at_s : a.idxOrder - b.idxOrder))
    .map(({ who, color, text, at_s }) => ({ who, color, text, at_s }));
}

export function activeCountdownLine(
  scheduled: readonly ScheduledCountdownLine[],
  leftSeconds: number,
): { who: string; color: string; text: string } | null {
  let chosen: ScheduledCountdownLine | null = null;
  for (const item of scheduled) {
    if (leftSeconds <= item.at_s) chosen = item;
  }
  return chosen ? { who: chosen.who, color: chosen.color, text: chosen.text } : null;
}

function matchStageAt(cueAt: StageAt | undefined, at: StageAt): boolean {
  const target = cueAt ?? 'start';
  if (typeof target === 'string' || typeof at === 'string') return target === at;
  return target.line === at.line;
}

/** Điểm nối cue `'prop'` (R-B3): gắn/gỡ đạo cụ cầm tay động cho nhân vật theo `step.stage`. */
export function createPropHook(getDayScene: () => DayScene | null): StepHookPart {
  return {
    id: 'R-B3 prop',
    stage(step, at) {
      const scene = getDayScene();
      if (!scene || !step.stage?.length) return;
      for (const c of step.stage) {
        if (c.cue === 'prop' && matchStageAt(c.at, at)) {
          scene.setActorProp(c.actor, c.prop);
        }
      }
    },
  };
}

export interface PhotoRunnerDeps {
  openTripod(story: StoryTripod): void;
  idx: ContentIndex;
  save: SaveState;
  bus: EventBus;
  engine: QuestEngine;
  album: AlbumModel;
  photos: PhotoStore;
  view: GameView;
  input: Pick<GameInput, 'lookMode' | 'releasePointer' | 'setLookMode' | 'takeLook'>;
  ui: UiStore;
  queue: PresentationQueue;
  style: ArtStyle | undefined;
  getDayScene: () => DayScene | null;
  getCurrentDay: () => MemoryDay | null;
  /** Báo ngắn trên màn (vd. "+50 Xu Kỷ Niệm"); không truyền = đặt `ui.toast` rồi tự tắt. */
  toast?: (text: string, ms?: number) => void;
}

type PhotoStep = Extract<Step, { kind: 'photo' }>;
/** Còn bấy nhiêu giây thì người che bắt đầu chạy lên; đứng cách người chơi bấy nhiêu mét về phía máy. */
const BLOCK_LEAD_S = 1.4;
const BLOCK_GAP_M = 0.85;
/** Nhãn ba điều kiện của thử thách, theo thứ tự hiển thị. */
const CHALLENGE_MARKS = (c: ShotChecks) => [
  { label: CH.labels.aim, ok: c.aim }, { label: CH.labels.faces, ok: c.faces }, { label: CH.labels.pose, ok: c.pose },
];
/** Ánh xạ sang tiêu chí cũ để KHÔNG đổi payload event analytics `photo_attempt` / `photo_kept`. */
const challengeCriteria = (c: ShotChecks): PhotoCriteria => ({ all_in_frame: c.faces, player_in_zone: c.aim, posed_in_time: c.pose });

export function createPhotoRunner(deps: PhotoRunnerDeps) {
  const { idx, save, bus, engine, album, photos, view, input, ui, queue, style, getDayScene, getCurrentDay } = deps;
  const photoUrls = new Map<string, string>();
  let photoPosed = false;
  let photoPicked = 0;
  let activePhotoFacing: number | null = null;
  /** Thử thách ảnh đang canh: máy gốc, hướng lệch [ngửa, ngang] (độ), điểm canh. */
  let aiming: { scene: DayScene; base: THREE.PerspectiveCamera; point: CameraPoint; aim: [number, number]; aimPoint: Vec3 | null } | null = null;
  let choice: ChallengeChoice = { ...DEFAULT_CHOICE };
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  const toast = deps.toast ?? ((text: string, ms = 3200) => {
    clearTimeout(toastTimer);
    ui.set({ toast: text });
    toastTimer = setTimeout(() => { if (ui.get().toast === text) ui.set({ toast: null }); }, ms);
  });

  /** Giữ ống kính ở vị trí kịch bản, dùng cùng cách kéo/zoom và tỉ lệ khung với Máy ảnh. */
  async function aimStoryCamera(scene: DayScene, lens: DayScene['camera']) {
    const canvas = view.stage.renderer.domElement;
    const viewport = canvas.parentElement ?? canvas;
    const aim = new Euler().setFromQuaternion(lens.quaternion, 'YXZ');
    const prevMode = input.lookMode;
    input.releasePointer();
    input.setLookMode('free');
    input.takeLook();
    lens.aspect = PHOTO_CONFIG.jpeg.width / PHOTO_CONFIG.jpeg.height;
    lens.updateProjectionMatrix();
    const tick = () => {
      const photo = ui.get().photo;
      if (photo?.phase !== 'ready') return;
      const { clientWidth: width, clientHeight: height } = viewport;
      const frame = fitFrame(width, height, lens.aspect, { x: width * 0.16, y: height * 0.16 });
      const blocked = ui.get().fade.on || !!ui.get().panel || !!ui.get().mapOpen;
      const look = blocked ? null : input.takeLook();
      if (look) {
        aim.y -= look.dx * LOOK_SENSITIVITY.yaw * lookScale();
        aim.x = MathUtils.clamp(aim.x + look.dy * LOOK_SENSITIVITY.pitch * lookScale(), -Math.PI / 2 + 0.02, Math.PI / 2 - 0.02);
        lens.quaternion.setFromEuler(aim);
        if (look.zoom) {
          lens.fov = MathUtils.clamp(lens.fov + look.zoom * PHOTO_MODE_CONFIG.wheel_step_deg, PHOTO_MODE_CONFIG.min_fov, PHOTO_MODE_CONFIG.max_fov);
          lens.updateProjectionMatrix();
        }
      }
      scene.camera.quaternion.copy(lens.quaternion);
      const fov = liveFov(lens.fov, height, frame.height);
      if (scene.camera.fov !== fov) {
        scene.camera.fov = fov;
        scene.camera.updateProjectionMatrix();
      }
      if (photo.aimFrame?.width !== frame.width || photo.aimFrame?.height !== frame.height) {
        ui.set({ photo: { ...photo, aimFrame: frame } });
      }
    };
    tick();
    queue.addTicker(tick);
    try {
      return await queue.wait('photo_start');
    } finally {
      queue.deleteTicker(tick);
      input.setLookMode(prevMode);
    }
  }

  /** Chơi lại: ô Album đã có ảnh thì giữ nguyên ảnh cũ, tấm chụp lại chỉ để xem. */
  function keepOriginal(entryId: string): boolean {
    const keep = isReplayPlay(save) && !!save.album[entryId]?.variants.length;
    if (keep) toast('Ảnh cũ trong Album được giữ nguyên.');
    return keep;
  }

  async function runPhoto(s: Extract<Step, { kind: 'photo' }>, alive: () => boolean): Promise<void> {
    const scene = getDayScene(), day = getCurrentDay();
    const point = day?.cameras.find((c) => c.id === s.camera_id);
    const cam = scene && point ? scene.cameraFor(point) : null;
    if (!scene || !point || !cam) {
      if (s.stage?.length) { await queue.hooks.stage(s, 'end'); if (!alive()) return; }
      if (!(await queue.hooks.after(s, alive))) return;
      engine.complete(s.id);
      return;
    }
    if (day?.id === 'd.g07.03' && s.mode === 'timer') {
      const rainbow = s.album_entry_id.endsWith('.cover');
      const style = engine.flag('m1.group_photo_style');
      const group = rainbow ? 'rainbow_group' : 'phuong_group';
      for (const [index, actor] of STORY_ACTORS.entries()) {
        scene.teleportActor(actor, 'spot.thcs.' + group + '_' + (index + 1));
      }
      scene.teleportActor('player', 'spot.thcs.' + group + '_tripod');
      const aim = new Euler().setFromQuaternion(cam.quaternion, 'YXZ');
      const wallet = save.wallet ??= { coin: SHOP_DEMO_CONFIG.demo_wallet.coin, stamp: SHOP_DEMO_CONFIG.demo_wallet.stamp };
      const backdrop = scene.scene.getObjectByName(rainbow ? 'rainbow' : 'phuong_blossoms');
      const lines = resolveCountdownLines(s.countdown_lines, PHOTO_CONFIG.timer_seconds, { idx, save, engine });
      const pending = queue.wait<string>('story_tripod');
      let attempts = 0;
      let keptAttempt = 0;
      deps.openTripod({
        yaw: aim.y, pitch: -aim.x,
        friends: { group: true, pose: 'stand', face: 'happy', by: storyPoses(rainbow, style) },
        inFrame(lens) {
          if (!scene.allInFrame(lens, s.subjects) || !backdrop?.visible) return false;
          const points = rainbow ? Array.from({ length: 17 }, (_, i) => {
            const angle = Math.PI * i / 16;
            return backdrop.localToWorld(new Vector3(51 * Math.cos(angle), 51 * Math.sin(angle), 0));
          }) : [new Vector3(-12, 4.3, -6), new Vector3(-10, 4.3, -5)];
          return points.some(p => { p.project(lens); return Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && Math.abs(p.z) < 1; });
        },
        attempt(ok) {
          if (ok) keptAttempt = attempts;
          bus.emit('photo_attempt', { step_id: s.id, mode: s.mode, retry_index: attempts++, all_in_frame: ok, player_in_zone: ok, posed_in_time: true });
        },
        countdown(seconds) {
          const line = activeCountdownLine(lines.filter(line => line.at_s <= seconds + 1), seconds);
          return line ? line.who + ' · ' + line.text : null;
        },
        coins: () => wallet.coin,
        pay() {
          wallet.coin -= 50;
          syncWalletView(ui, save);
          bus.emit('save_requested', { reason: 'settings' });
        },
        async keep(blob) {
          const key = 'ph_' + crypto.randomUUID();
          await photos.put(key, blob);
          if (!alive()) { await photos.delete(key); return; }
          queue.signal('story_tripod', key);
        },
      });
      const key = await pending;
      if (key === CANCEL) return;
      if (!alive()) { await photos.delete(key); return; }
      if (keepOriginal(s.album_entry_id)) await photos.delete(key);
      else {
        const { removed } = album.addVariant(s.album_entry_id, key);
        if (removed) void photos.delete(removed);
        revokeUrl(s.album_entry_id);
      }
      bus.emit('photo_kept', { step_id: s.id, mode: s.mode, retry_index: keptAttempt, all_in_frame: true, player_in_zone: true, posed_in_time: true });
      if (s.after_lines && !(await queue.playLines(s.after_lines))) return;
      if (alive() && await queue.hooks.after(s, alive)) engine.complete(s.id);
      return;
    }
    const spot = scene.standSpot(s.stand_zone);
    activePhotoFacing = spot?.facing ?? (spot ? Math.atan2(cam.position.x - spot.center[0], cam.position.z - spot.center[1]) : Math.atan2(cam.position.x - scene.playerPosition.x, cam.position.z - scene.playerPosition.z));
    const base = { mode: s.mode, url: null, marks: [], score: 0, display: PHOTO_CONFIG.quality_display, posed: false } as const;
    const targetLabel = s.require_base_sign ? 'Biển tên nằm trọn trong ảnh và rõ chữ'
      : s.require_paper_boats ? 'Đủ năm chiếc thuyền' : null;
    const marksOf = (c: PhotoCriteria) => targetLabel
      ? [{ label: targetLabel, ok: c.all_in_frame }]
      : (Object.keys(CRITERIA_LABELS) as (keyof PhotoCriteria)[]).map((k) => ({ label: CRITERIA_LABELS[k], ok: c[k] }));
    const total = photoShots(s);
    const firstLine = s.first_line;
    const hidePose = !!s.hide_pose;
    const stepPrompt = s.prompt ? formatGameText(s.prompt, save) : undefined;
    const aimed = (n: number) => {
      const [pitch, yaw] = selfieAimOffset(n, total);
      if (total === 1 || (!pitch && !yaw)) return cam;
      const c = cam.clone();
      c.rotateY((yaw * Math.PI) / 180); c.rotateX((pitch * Math.PI) / 180); c.updateMatrixWorld(true);
      return c;
    };
    // R-D6: thoại mở đầu TRƯỚC khi hiện khung ngắm; bị hủy (chơi lại Ngày…) thì không mở khung.
    if (s.intro_lines?.length && (!(await queue.playLines(s.intro_lines)) || !alive())) return;
    if (s.challenge && s.mode !== 'auto') {
      const ok = await runChallenge(s, s.challenge, scene, point, cam, alive);
      endAiming(scene);
      if (!ok || !alive()) return;
      await finishStep(s, scene, alive);
      const cheer = s.challenge.script?.block?.cheer;
      if (cheer && alive()) scene.setActorMotion(cheer, 'idle');
      return;
    }
    for (let retry = 0; ; retry++) {
      const takes: { blob: Blob; criteria: PhotoCriteria }[] = [];
      for (let n = 0; n < total; n++) {
        photoPosed = false;
        const shotNo = total > 1 ? { shot: { index: n + 1, total } } : {};
        const rawPrompt = s.shot_prompts?.[n];
        const shotPrompt = rawPrompt ? formatGameText(rawPrompt, save) : stepPrompt;
        if (s.mode !== 'auto') {
          scene.setStandZone(spot);
          scene.lockCamera(point);                          // khung ngắm: nhìn qua máy ảnh đặt sẵn
          ui.set({
            photo: {
              ...base, ...shotNo, prompt: shotPrompt, hidePose, countdownLine: null,
              marks: [], phase: 'ready', seconds: s.mode === 'timer' ? PHOTO_CONFIG.timer_seconds : 0,
            },
          });
          const started = targetLabel ? await aimStoryCamera(scene, cam) : await queue.wait('photo_start');
          scene.lockCamera(null);                           // hẹn giờ: về góc thứ ba để chạy vào vòng sáng
          if (started === CANCEL || !alive()) return;
          if (s.mode === 'timer') {
            const scheduled = resolveCountdownLines(s.countdown_lines, PHOTO_CONFIG.timer_seconds, { idx, save, engine });
            let left = PHOTO_CONFIG.timer_seconds;
            let lastLine = activeCountdownLine(scheduled, left);
            ui.set({ photo: { ...base, prompt: stepPrompt, hidePose, countdownLine: lastLine, marks: [], phase: 'countdown', seconds: left } });
            const done = queue.wait('photo_shutter');
            const tick = (dt: number) => {
              const before = Math.ceil(left); left -= dt;
              const nextLine = activeCountdownLine(scheduled, left);
              const lineChanged = nextLine?.who !== lastLine?.who || nextLine?.text !== lastLine?.text;
              lastLine = nextLine;
              const cur = ui.get().photo;
              if (cur && (Math.ceil(left) !== before || cur.posed !== photoPosed || lineChanged)) {
                ui.set({ photo: { ...cur, seconds: left, posed: photoPosed, countdownLine: nextLine } });
              }
              if (left <= 0) { queue.deleteTicker(tick); queue.signal('photo_shutter'); }
            };
            queue.addTicker(tick);
            if ((await done) === CANCEL || !alive()) return;
          }
        }
        const shotCam = aimed(n);
        const inZone = spot ? Math.hypot(scene.playerPosition.x - spot.center[0], scene.playerPosition.z - spot.center[1]) <= spot.radius : true;
        if (s.mode === 'timer' && inZone && activePhotoFacing !== null) scene.setPlayerFacing?.(activePhotoFacing);
        const criteria: PhotoCriteria = {
          all_in_frame: s.require_base_sign ? baseSignInFrame(scene.scene, shotCam)
            : s.require_paper_boats ? paperBoatsInFrame(scene.scene, shotCam)
            : scene.allInFrame(shotCam, s.subjects),
          player_in_zone: inZone,
          posed_in_time: s.mode === 'timer' && !hidePose ? photoPosed : true,
        };
        scene.setGizmosVisible(false);
        const shot = view.capture(scene.scene, shotCam, PHOTO_CONFIG.jpeg);
        scene.setGizmosVisible(true);
        const blob = await shot;
        if (!alive()) return;
        bus.emit('photo_attempt', { step_id: s.id, mode: s.mode, retry_index: retry, ...criteria });
        takes.push({ blob, criteria });
        if (n === 0 && retry === 0 && firstLine) {         // câu ngay sau lần chụp đầu (chỉ ở lượt chụp đầu)
          ui.set({ photo: null });
          if (!(await queue.playLines([firstLine])) || !alive()) return;
        }
      }
      let pick = 0;
      if (s.mode !== 'auto' && total === 1) {
        const { criteria, blob } = takes[0];
        const q = photoQuality(criteria, PHOTO_CONFIG);
        const url = URL.createObjectURL(blob);
        ui.set({ photo: { ...base, phase: 'preview', seconds: 0, url, score: q.score, display: targetLabel ? 'marks' : q.display, marks: marksOf(criteria), keepDisabled: !!targetLabel && !criteria.all_in_frame } });
        const decide = await queue.wait<'keep' | 'retry'>('photo_decide');
        URL.revokeObjectURL(url);
        if (decide === CANCEL || !alive()) return;
        if (decide === 'retry' || (targetLabel && !criteria.all_in_frame)) { scene.setPlayerMotion(null); continue; }
      } else if (total > 1) {
        // Màn chọn 1 tấm: mặc định chọn tấm cuối (đúng khung nhất); bấm tấm khác (hoặc phím 1–n) rồi "Giữ ảnh này".
        const urls = takes.map((t) => URL.createObjectURL(t.blob));
        photoPicked = total - 1;
        ui.set({
          photo: {
            ...base, marks: [], phase: 'pick', seconds: 0, picked: photoPicked,
            picks: takes.map((t, i) => ({ url: urls[i], marks: marksOf(t.criteria), score: photoQuality(t.criteria, PHOTO_CONFIG).score })),
          },
        });
        const decide = await queue.wait<'keep' | 'retry'>('photo_decide');
        urls.forEach((u) => URL.revokeObjectURL(u));
        if (decide === CANCEL || !alive()) return;
        if (decide === 'retry') { scene.setPlayerMotion(null); continue; }
        pick = Math.min(Math.max(0, photoPicked), total - 1);
      }
      // "Giữ ảnh này": hoàn thành bước — chất lượng ảnh không chặn quest.
      if (!keepOriginal(s.album_entry_id)) {
        const keys = takes.map(() => `ph_${crypto.randomUUID()}`);
        await Promise.all(takes.map((t, i) => photos.put(keys[i], t.blob).catch(() => undefined)));
        const removed = total > 1 ? album.keepShots(s.album_entry_id, keys, pick).removed : [album.addVariant(s.album_entry_id, keys[0]).removed];
        for (const k of removed) if (k) void photos.delete(k).catch(() => undefined);
        revokeUrl(s.album_entry_id);
      }
      bus.emit('photo_kept', { step_id: s.id, mode: s.mode, retry_index: retry, ...takes[pick].criteria });
      await finishStep(s, scene, alive);
      return;
    }
  }

  /** Sau khi giữ ảnh: thoại sau ảnh → dàn cảnh 'end' → hook after → hoàn thành bước. */
  async function finishStep(s: PhotoStep, scene: DayScene, alive: () => boolean): Promise<void> {
    ui.set({ photo: null });
    if (s.after_lines?.length) {
      scene.setStandZone(null); scene.setPlayerMotion(null);
      if (!(await queue.playLines(s.after_lines)) || !alive()) return;
    }
    if (s.stage?.length) { await queue.hooks.stage(s, 'end'); if (!alive()) return; }
    if (!(await queue.hooks.after(s, alive))) return;
    engine.complete(s.id);          // ảnh tự chụp dự phòng được chụp trong lúc này (nhân vật còn đang tạo dáng)
    scene.setStandZone(null); scene.setPlayerMotion(null);
  }

  // ---------------------------------------------------------------- GDD Trang 1 v0.4 §10.2: thử thách ảnh hẹn giờ

  function endAiming(scene: DayScene) {
    aiming = null;
    choice = { ...DEFAULT_CHOICE };
    scene.setPlayerExpression?.(null);
    scene.lockCamera(null);
  }

  type Block = NonNullable<NonNullable<PhotoChallenge['script']>['block']>;
  /** `actor` chạy lên đứng chắn giữa người chơi và ống kính; `cheer` tạo dáng theo. */
  function startBlock(scene: DayScene, block: Block, lens: THREE.PerspectiveCamera) {
    const p = scene.playerPosition;
    const dx = lens.position.x - p.x, dz = lens.position.z - p.z;
    const d = Math.max(0.01, Math.hypot(dx, dz));
    const step = Math.min(BLOCK_GAP_M, d * 0.5);
    scene.setActorMotion(block.cheer, block.cheer_motion);
    void scene.moveActorToPoint(block.actor, p.x + (dx / d) * step, p.z + (dz / d) * step, 'run').then(() => {
      scene.faceActor(block.actor, 'player');
      scene.setActorMotion(block.actor, block.motion);
    });
  }

  /** Trả hai bạn về chỗ đứng của bước (cue `teleport` trong `stage`). Bạn hưởng ứng (`cheer`) giữ dáng tới hết lượt chụp. */
  function endBlock(scene: DayScene, block: Block, s: PhotoStep) {
    scene.stopActor(block.actor);
    for (const actor of [block.actor, block.cheer]) {
      const home = s.stage?.find((c) => c.cue === 'teleport' && c.actor === actor);
      if (home?.cue === 'teleport') scene.teleportActor(actor, home.to);
      const motion = s.stage?.find((c) => c.cue === 'motion' && c.actor === actor);
      scene.setActorMotion(actor, actor === block.cheer ? block.cheer_motion : motion?.cue === 'motion' ? motion.motion : 'idle');
    }
  }

  /** Khóa camera theo hướng đang canh và cập nhật vùng canh trên màn. */
  function applyAim() {
    const a = aiming;
    if (!a) return;
    const c = aimedCamera(a.base, a.aim);
    a.scene.lockCamera({ id: `${a.point.id}#aim`, ...cameraPose(c) });
    const p = ui.get().photo;
    if (!p?.challenge) return;
    let aim: PhotoChallengeView['aim'] = null;
    if (a.aimPoint) {
      const screen = a.scene.camera;
      screen.updateMatrixWorld(true);
      const pr = projectPoint(screen, a.aimPoint);
      aim = { x: Math.round((pr.x + 1) * 500) / 10, y: Math.round((1 - pr.y) * 500) / 10, ok: aimInZone(c, a.aimPoint), front: pr.front };
    }
    const cur = p.challenge.aim;
    if (cur?.x === aim?.x && cur?.y === aim?.y && cur?.ok === aim?.ok && cur?.front === aim?.front) return;
    ui.set({ photo: { ...p, challenge: { ...p.challenge, aim } } });
  }

  function applyChoice(scene: DayScene) {
    scene.setPlayerMotion(PHOTO_POSES.find((x) => x.id === choice.pose)?.motion ?? null);
    scene.setPlayerExpression?.(choice.face === 'auto' ? null : choice.face);
  }

  /**
   * Một lượt thử thách (tối đa `max_shots` tấm, mỗi tấm: bấm Chụp → đếm `timer_s` giây, kéo để chỉnh hướng, chọn dáng/biểu cảm
   * → chụp lúc hết giờ → chấm 3 điều kiện → màn xem lại). Trả true khi người chơi đã xác nhận một tấm (đạt hoặc Bỏ qua).
   */
  async function runChallenge(s: PhotoStep, ch: PhotoChallenge, scene: DayScene, point: CameraPoint, cam: THREE.PerspectiveCamera, alive: () => boolean): Promise<boolean> {
    const dayId = getCurrentDay()?.id ?? '';
    const max = challengeMaxShots(ch), timer = challengeTimer(ch);
    const zone = scene.markerSpot(ch.aim_zone);
    if (!zone) console.warn(`[photo] thử thách ${s.id}: không thấy marker vùng canh "${ch.aim_zone}" — bỏ qua điều kiện vùng canh`);
    const aimPoint: Vec3 | null = zone ? [zone.x, zone.y + CH.aim_height, zone.z] : null;
    const stepPrompt = s.prompt ? formatGameText(s.prompt, save) : undefined;
    const base = { mode: s.mode, url: null, marks: [], score: 0, display: PHOTO_CONFIG.quality_display, posed: false } as const;
    scene.setStandZone(null);

    for (let attempt = 0; ; attempt++) {
      const shots: { blob: Blob; url: string; checks: ShotChecks; ok: boolean }[] = [];
      const revokeAll = () => shots.forEach((t) => URL.revokeObjectURL(t.url));
      const cview = (n: number, extra: Partial<PhotoChallengeView> = {}): PhotoChallengeView => {
        const ask = askFor(ch, n);
        return {
          shot: n + 1, max, attempt: attempt + 1, ask: askLabel(ask), askPose: ask?.pose as PhotoPoseId | undefined, askFace: ask?.face as PhotoFaceId | undefined,
          pose: choice.pose, face: choice.face, aim: null, ...challengeFails(save, dayId, s.id), reward: isReplayPlay(save) ? 0 : RUN_REWARD_COIN, ...extra,
        };
      };
      let needShot = true;
      for (;;) {
        if (needShot && shots.length < max) {
          const n = shots.length;
          // ---- khung ngắm: máy lệch sẵn, chọn lại dáng/biểu cảm từ đầu
          choice = { ...DEFAULT_CHOICE };
          applyChoice(scene);
          aiming = { scene, base: cam, point, aim: startOffset(n), aimPoint };
          const rawPrompt = s.shot_prompts?.[n];
          const prompt = rawPrompt ? formatGameText(rawPrompt, save) : stepPrompt;
          ui.set({ photo: { ...base, marks: [], shot: { index: n + 1, total: max }, prompt, hidePose: true, countdownLine: null, phase: 'ready', seconds: timer, challenge: cview(n) } });
          applyAim();
          if ((await queue.wait('photo_start')) === CANCEL || !alive()) { revokeAll(); return false; }
          // ---- đếm giờ: vẫn kéo xoay hướng máy + chọn dáng/biểu cảm; `posed: true` để hàng đợi coi như đang khóa (không đi lại)
          let left = timer;
          ui.set({ photo: { ...(ui.get().photo as PhotoView), phase: 'countdown', seconds: left, posed: true } });
          const done = queue.wait('photo_shutter');
          const block = attempt === 0 && ch.script?.block?.shot === n + 1 ? ch.script.block : null;
          let blocking = false;
          const tick = (dt: number) => {
            const before = Math.ceil(left); left -= dt;
            if (block && !blocking && left <= BLOCK_LEAD_S) { blocking = true; startBlock(scene, block, cam); }
            const cur = ui.get().photo;
            if (cur && Math.ceil(left) !== before) ui.set({ photo: { ...cur, seconds: Math.max(0, left) } });
            if (left <= 0) { queue.deleteTicker(tick); queue.signal('photo_shutter'); }
          };
          queue.addTicker(tick);
          if ((await done) === CANCEL || !alive()) { queue.deleteTicker(tick); revokeAll(); return false; }
          // ---- hết giờ: chụp đúng hướng máy + dáng/biểu cảm lúc này
          const a = aiming!;
          aiming = null;
          const shotCam = aimedCamera(cam, a.aim);
          // tấm bị che theo kịch bản không tính là lỗi "đủ mặt"
          const faces = !!block || (scene.faceCheck ? allFacesOk(scene.faceCheck(shotCam, s.subjects), s.subjects) : scene.allInFrame(shotCam, s.subjects));
          const checks: ShotChecks = {
            aim: aimPoint ? aimInZone(shotCam, aimPoint) : true,
            faces,
            pose: askMatches(askFor(ch, n), choice),
          };
          scene.setGizmosVisible(false);
          const shot = view.capture(scene.scene, shotCam, PHOTO_CONFIG.jpeg);
          scene.setGizmosVisible(true);
          const blob = await shot;
          if (!alive()) { revokeAll(); return false; }
          if (block) endBlock(scene, block, s);
          shots.push({ blob, url: URL.createObjectURL(blob), checks, ok: shotPassed(checks) });
          bus.emit('photo_attempt', { step_id: s.id, mode: s.mode, retry_index: attempt, ...challengeCriteria(checks) });
          // hết lượt mà chưa tấm nào đạt = một lần thua (ghi ngay để tải lại vẫn giữ)
          if (shots.length >= max && !shots.some((t) => t.ok)) {
            recordChallengeFail(save, dayId, s.id);
            bus.emit('save_requested', { reason: 'photo_challenge_fail' });
          }
          if (n === 0 && attempt === 0 && s.first_line) {   // câu ngay sau lần chụp đầu (chỉ ở lượt đầu)
            ui.set({ photo: null });
            if (!(await queue.playLines([s.first_line])) || !alive()) { revokeAll(); return false; }
          }
          if (block && ch.script?.lines?.length) {
            ui.set({ photo: null });
            if (!(await queue.playLines(ch.script.lines)) || !alive()) { revokeAll(); return false; }
          }
          // lượt đầu theo kịch bản: chụp liền đủ các tấm rồi mới mở màn chọn
          if (ch.script && attempt === 0 && shots.length < max) continue;
        }
        needShot = false;
        // ---- màn xem lại: đạt/chưa từng điều kiện trên từng tấm
        const passed = shots.map((t) => t.ok);
        const fails = challengeFails(save, dayId, s.id);
        const rules = reviewRules(passed, max, fails.skip);
        photoPicked = Math.min(Math.max(0, ui.get().photo?.phase === 'pick' ? photoPicked : defaultPick(passed)), shots.length - 1);
        ui.set({
          photo: {
            ...base, marks: [], phase: 'pick', seconds: 0, picked: photoPicked, hidePose: true,
            picks: shots.map((t) => ({ url: t.url, marks: CHALLENGE_MARKS(t.checks), score: Number(t.checks.aim) + Number(t.checks.faces) + Number(t.checks.pose), ok: t.ok })),
            challenge: cview(shots.length - 1, { shot: shots.length, ...fails, more: rules.more, exhausted: rules.exhausted, anyPassed: rules.anyPassed, skip: rules.skip }),
          },
        });
        const decide = await queue.wait<'keep' | 'retry'>('photo_decide');
        if (decide === CANCEL || !alive()) { revokeAll(); return false; }
        if (decide === 'retry') {
          if (rules.more) { needShot = true; continue; }
          if (!rules.anyPassed) break;                         // lượt mới 3 tấm
          continue;                                            // đã có tấm đạt, hết lượt bấm: chỉ còn chọn
        }
        const picked = Math.min(Math.max(0, photoPicked), shots.length - 1);
        const verdict = keepVerdict(passed, picked, rules.skip);
        if (!verdict) continue;                                // tấm chưa đạt, chưa mở Bỏ qua: không giữ được
        await keepChallengePhoto(s, shots.map((t) => t.blob), picked);
        revokeAll();
        const coins = settleChallenge(save, dayId, s.id, verdict);
        bus.emit('save_requested', { reason: 'photo_challenge' });
        if (coins > 0) toast(CH.reward_text.replace('{n}', String(coins)));
        bus.emit('photo_kept', { step_id: s.id, mode: s.mode, retry_index: attempt, ...challengeCriteria(shots[picked].checks) });
        return true;
      }
      revokeAll();
    }
  }

  /** Ghi ảnh đã xác nhận. `keep: 'selected'` = chỉ tấm được chọn vào ô (1 biến thể), các tấm khác không ghi xuống máy. */
  async function keepChallengePhoto(s: PhotoStep, blobs: Blob[], picked: number): Promise<void> {
    if (keepOriginal(s.album_entry_id)) return;
    let removed: (string | null)[];
    if (s.keep === 'selected') {
      const key = `ph_${crypto.randomUUID()}`;
      await photos.put(key, blobs[picked]).catch(() => undefined);
      removed = album.keepSelected(s.album_entry_id, key).removed;
    } else {
      const keys = blobs.map(() => `ph_${crypto.randomUUID()}`);
      await Promise.all(blobs.map((b, i) => photos.put(keys[i], b).catch(() => undefined)));
      removed = album.keepShots(s.album_entry_id, keys, picked).removed;
    }
    for (const k of removed) if (k) void photos.delete(k).catch(() => undefined);
    revokeUrl(s.album_entry_id);
  }

  // Máy ảnh ảo tự chụp ở khoảnh khắc chốt (nguồn B / ảnh dự phòng).
  bus.on('step_completed', (e) => {
    const scene = getDayScene(), day = getCurrentDay();
    if (!scene || !day) return;
    for (const entry of idx.pack.album_entries) {
      if (entry.snapshot?.at_step_id !== e.step_id) continue;
      const point = day.cameras.find((c) => c.id === entry.snapshot!.camera_id);
      const cam = point && scene.cameraFor(point);
      if (!cam) continue;
      if (day.id === 'd.g07.03' && entry.slot_type === 'main_photo') arrangeStoryGroup(scene, entry.id.endsWith('.cover'), engine.flag('m1.group_photo_style'));
      scene.setGizmosVisible(false);
      const shot = view.capture(scene.scene, cam, PHOTO_CONFIG.jpeg);
      scene.setGizmosVisible(true);
      const replay = isReplayPlay(save);
      void shot.then(async (blob) => {
        if (replay && await photos.get(autoPhotoKey(entry.id))) return;      // chơi lại không đè ảnh tự chụp lần đầu
        await photos.put(autoPhotoKey(entry.id), blob);
      }).then(() => {
        if (!save.album[entry.id]?.variants.length) revokeUrl(entry.id);
      }).catch(() => undefined);
    }
  });

  /** Ảnh của một ô. Nếu trong máy không còn ảnh nào (IndexedDB bị xóa) → dựng lại cảnh và chụp lại ảnh tự chụp. */
  async function photoUrl(entry: AlbumEntry, opts: { rebuild?: boolean } = {}): Promise<string | null> {
    const cached = photoUrls.get(entry.id);
    if (cached) return cached;
    let data = (await album.resolvePhoto(entry.id, photos))?.data ?? null;
    if (!data && entry.snapshot && opts.rebuild !== false) {
      const day = idx.dayOfPage(entry.page_id);
      const point = day?.cameras.find((c) => c.id === entry.snapshot!.camera_id);
      if (day && point) {
        const tmp = await buildDayScene(day, idx, save.appearance.gender, { style, flag: n => engine.flag(n), stepId: entry.snapshot.at_step_id });
        const cam = tmp.cameraFor(point);
        if (cam) {
          if (day.id === 'd.g07.03' && entry.slot_type === 'main_photo') arrangeStoryGroup(tmp, entry.id.endsWith('.cover'), engine.flag('m1.group_photo_style'));
          tmp.update(1, 0, { move: null, look: null }); tmp.setGizmosVisible(false);
          data = await view.capture(tmp.scene, cam, PHOTO_CONFIG.jpeg);
          await photos.put(autoPhotoKey(entry.id), data).catch(() => undefined);
        }
        tmp.dispose();
      }
    }
    if (!data) return null;
    const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data as BlobPart], { type: 'image/jpeg' }));
    photoUrls.set(entry.id, url);
    return url;
  }

  function revokeUrl(entryId: string) {
    const old = photoUrls.get(entryId);
    if (old) { URL.revokeObjectURL(old); photoUrls.delete(entryId); }
  }

  function clearUrls() {
    for (const u of photoUrls.values()) URL.revokeObjectURL(u);
    photoUrls.clear();
  }

  function pose() {
    const p = ui.get().photo;
    if (p?.phase === 'countdown' && !p.hidePose && !photoPosed) {
      photoPosed = true;
      const scene = getDayScene();
      if (scene) {
        if (activePhotoFacing !== null) scene.setPlayerFacing?.(activePhotoFacing);
        scene.setPlayerMotion('pose_peace');
      }
      ui.set({ photo: { ...p, posed: true } });
    }
  }

  function pick(index: number) {
    const p = ui.get().photo;
    if (p?.phase !== 'pick' || !p.picks?.[index]) return;
    photoPicked = index;
    ui.set({ photo: { ...p, picked: index } });
  }

  /** Thử thách ảnh: chọn dáng / biểu cảm (chỉ trong lúc đếm hoặc ở khung ngắm trước khi bấm). */
  function choose(kind: 'pose' | 'face', id: string) {
    const p = ui.get().photo, scene = getDayScene();
    if (!p?.challenge || (p.phase !== 'countdown' && p.phase !== 'ready') || !scene) return;
    if (kind === 'pose' && PHOTO_POSES.some((x) => x.id === id)) choice = { ...choice, pose: id as PhotoPoseId };
    else if (kind === 'face' && PHOTO_FACES.some((x) => x.id === id)) choice = { ...choice, face: id as PhotoFaceId };
    else return;
    applyChoice(scene);
    ui.set({ photo: { ...p, challenge: { ...p.challenge, pose: choice.pose, face: choice.face } } });
  }

  /** Thử thách ảnh: chỉnh hướng máy thêm (độ). Trả false khi không đang canh. */
  function nudge(dPitch: number, dYaw: number): boolean {
    const p = ui.get().photo;
    if (!aiming || !p?.challenge || (p.phase !== 'countdown' && p.phase !== 'ready')) return false;
    if (dPitch || dYaw) { aiming.aim = nudgeAim(aiming.aim, dPitch, dYaw); applyAim(); }
    return true;
  }

  /**
   * Mỗi khung hình khi cốt truyện đang khóa điều khiển (dayController): đang canh ảnh thử thách thì kéo chuột/ngón
   * (và phím đi / nút tròn) chỉnh hướng máy. Trả true = đã dùng đầu vào này.
   */
  function aimLook(dt: number, look: { dx: number; dy: number } | null, move: { forward: number; strafe: number } | null): boolean {
    const perPx = CH.drag_deg_per_px * lookScale();
    const dYaw = -(look?.dx ?? 0) * perPx - (move?.strafe ?? 0) * CH.key_deg_per_s * dt;
    const dPitch = -(look?.dy ?? 0) * perPx + (move?.forward ?? 0) * CH.key_deg_per_s * dt;
    return nudge(dPitch, dYaw);
  }

  return {
    photoUrls: photoUrls as ReadonlyMap<string, string>,
    runPhoto,
    photoUrl,
    revokeUrl,
    clearUrls,
    pose,
    pick,
    choose,
    nudge,
    aimLook,
  };
}

export type PhotoRunner = ReturnType<typeof createPhotoRunner>;
