/**
 * CameraPhotoModeController — chế độ chụp ảnh tự do: mở/đóng, Cầm tay (POV) ↔ Chân máy, zoom, khung, màu, tư thế,
 * hẹn giờ, chụp và màn xem lại. Không biết gì về DOM/Three cụ thể: cảnh đi qua `PhotoStage` (photoStages.ts),
 * giao diện chỉ đọc `UiState.camera` và gọi các hàm ở đây qua nút bấm trên màn hình.
 */
import type * as THREE from 'three';
import type { Motion } from '../../actors/character/animate';
import { LOOK_SENSITIVITY } from '../../config/camera';
import { lookScale } from '../../core/motionSettings';
import { SELFIE_FRAME } from '../../config/photo';
import {
  PHONE_FRAME, PHOTO_FILTERS, PHOTO_MODE_CONFIG as CFG, PHOTO_POSES, PHOTO_RATIOS, PHOTO_TEXT,
  type PhotoFaceId, type PhotoFilterId, type PhotoFriendPoseId, type PhotoPoseId, type PhotoRatioId, type PhotoShootMode,
} from '../../config/photoMode';
import type { Expression } from '../../actors/character/build';
import type { BakeOptions } from '../../render/photoProcess';
import { cssFilter, fitFrame, liveFov } from '../../systems/photoFraming';
import { friendChoiceFor, withFriendChoice, type FriendBy, type FriendsSetting } from '../../systems/photoFriends';
import { bodyInFrame, type Vec3 } from '../../systems/photoRig';
import type { PhotoStorageManager } from '../../systems/photoStorage';
import type { CameraView, UiState, UiStore } from '../../ui/game/store';
import { photoFileName, type ShareResult } from '../photoExport';
import type { FreePhotoGallery, UrlFactory } from './freePhotoGallery';

/** Những gì cảnh cần biết mỗi khung hình. */
export interface StageFrame {
  mode: PhotoShootMode;
  view: 'lens' | 'follow';
  yaw: number; pitch: number;
  /** Vị trí ống kính của chân máy; null = đang cầm tay. */
  tripod: Vec3 | null;
  /** Góc nhìn dọc của camera đang hiện (đã mở rộng theo khung ngắm). */
  liveFov: number;
  motion: Motion | null;
  /** Mặt người chơi tự chọn; null = đi theo dáng. */
  face: Expression | null;
  /** Bạn đứng gần tạo dáng thế nào. */
  friends: FriendsSetting;
  /** Giữ nhân vật đứng yên (đã vào thế mà người chơi còn đang bấm đi). */
  hold: boolean;
}

export interface PhotoStage {
  scene: THREE.Scene;
  dayId: string | null;
  tripodAvailable: boolean;
  /** Vào chế độ chụp: trả hướng đang nhìn. */
  enter(): { yaw: number; pitch: number };
  exit(): void;
  update(frame: StageFrame): void;
  /** Camera dùng để CHỤP, với góc nhìn của bức ảnh. */
  lens(fov: number): THREE.PerspectiveCamera;
  /**
   * Đặt chân máy ngay chỗ đang ngắm (ống kính = mắt người chơi) và đưa nhân vật ra đứng trước ống kính, trong khung, quay mặt về máy.
   * null = không có chỗ đứng nào (không dời ai).
   */
  placeTripod(yaw: number, pitch: number): { lens: Vec3 } | null;
  /**
   * Bấm Chụp: nhớ chỗ đứng + hướng mặt hiện tại, đặt vòng sáng ở đó và đưa nhân vật ra cạnh máy (chỗ luôn có đường về).
   * false = không tìm được chỗ, không dời ai.
   */
  startRun(): boolean;
  /** Còn cách chỗ đã nhớ bao xa (m); null = chưa nhớ chỗ nào. */
  spotDistance(): number | null;
  /** Về đúng vị trí và hướng mặt đã nhớ. */
  returnToSpot(): void;
  /** Đưa camera bám theo ra sau lưng nhân vật, nhìn thẳng về chỗ đã canh: chỉ cần bấm tới là chạy về (gọi sau khi đã nhả ống kính). */
  lookAtSpot(): void;
  /** Vòng sáng dưới đất chỗ nên đứng. */
  setFrameMark(on: boolean): void;
  /** Chỗ chân và chiều cao nhân vật, để biết đã vào khung chưa. */
  playerBody(): { position: Vec3; height: number };
  /** Góc (rad) cần xoay để nhân vật nhìn thẳng vào chân máy. */
  facingOff(): number;
  /** Số bạn đứng gần đang tạo dáng cùng được. */
  friendCount(): number;
  /** Các bạn đang tạo dáng cùng (mã + tên ngắn); thiếu = cảnh không cho chọn từng bạn. */
  friendList?(): { id: string; name: string }[];
  /** Bạn nào nằm dưới điểm chạm (NDC của khung 3D); null = không trúng ai. */
  pickFriend?(ndcX: number, ndcY: number): string | null;
  /** Người chơi đang bấm đi (nút tròn / WASD), kể cả khi đang bị giữ yên. */
  pushing(): boolean;
  /** Gọi `draw` khi cảnh đang ăn mặc đúng như lúc ống kính `camera` chụp (không chân máy, không vòng đứng). */
  asPhotographed(camera: THREE.PerspectiveCamera, draw: () => void): void;
  removeTripod(): void;
  rotatePlayer(radians: number): void;
  setTripodLed(on: boolean): void;
  setTripodVisible(visible: boolean): void;
}

export interface PhotoModeDeps {
  ui: UiStore;
  storage: PhotoStorageManager;
  gallery: FreePhotoGallery;
  urls: UrlFactory;
  /** Cảnh đang chơi; null = không có cảnh để chụp. */
  stage: () => PhotoStage | null;
  queueLocked: () => boolean;
  /** Cỡ màn; `safeLeft/safeRight` = phần tai thỏ lấn vào hai bên (px). */
  viewport: () => { width: number; height: number; safeLeft?: number; safeRight?: number };
  capture: (scene: THREE.Scene, camera: THREE.PerspectiveCamera, size: { width: number; height: number; quality: number }) => Promise<Blob>;
  bake: (raw: Blob, opts: BakeOptions) => Promise<Blob>;
  share: (blob: Blob, name: string) => Promise<ShareResult>;
  download: (blob: Blob, name: string) => void;
  /** Vừa chụp xong một tấm (đo lường, bảng việc nhỏ, bước hướng dẫn). `ok` = false khi lỗi chụp. */
  onShot: (ok: boolean) => void;
  onToggle: (open: boolean) => void;
  /** CSS filter xem trước đặt lên khung 3D ('none' = bỏ). */
  preview: (cssFilter: string) => void;
  sfx: (cue: 'sfx_camera_shutter' | 'sfx_tick') => void;
  flash: () => void;
  caption: () => string;
  now?: () => Date;
}

/** Một lần vẽ ô ống kính. */
export interface PipShot { scene: THREE.Scene; camera: THREE.PerspectiveCamera; around: (draw: () => void) => void }

const rad = (d: number) => (d * Math.PI) / 180;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Lề khung ngắm trên điện thoại ngang. Khung phải nằm GIỮA màn (khớp tâm ống kính) nên hai bên chừa bằng nhau, theo cột rộng hơn.
 * Polaroid: giấy trắng dưới ảnh thò ra ngoài khung, thu khung lại để cả tấm giấy còn nằm trong màn.
 */
function phoneInset(v: ReturnType<PhotoModeDeps['viewport']>, ratio: (typeof PHOTO_RATIOS)[number]) {
  const x = Math.max(PHONE_FRAME.left + (v.safeLeft ?? 0), PHONE_FRAME.right + (v.safeRight ?? 0));
  const y = v.height <= PHONE_FRAME.tiny_height ? PHONE_FRAME.tiny_y : PHONE_FRAME.y;
  if (!ratio.polaroid) return { x, y };
  const frameH = (v.height - 2 * PHONE_FRAME.paper_margin) / (1 + 2 * SELFIE_FRAME.bottom * ratio.aspect);
  return { x, y: Math.max(y, (v.height - frameH) / 2) };
}

/** Cốt truyện / giao diện khác đang giữ màn hình → không được mở máy, đang mở thì đóng. */
export function photoBlocked(s: UiState): boolean {
  return !!(!s.mode || s.fade.on || s.dialogue || s.narrator || s.titleCard || s.choice || s.profile
    || s.photo || s.minigame || s.notice || s.dayEnd || s.endPrompt || s.feedback || s.thanksLetter != null || s.memoryBlur || s.gfxLost
    || s.panel || s.mapOpen);
}

interface Review { blob: Blob; url: string; name: string; saved: boolean; saving: boolean; full: boolean; message: string | null }

export interface StoryTripod {
  yaw: number;
  pitch: number;
  friends: StageFrame['friends'];
  inFrame(camera: THREE.PerspectiveCamera): boolean;
  attempt(ok: boolean): void;
  countdown(seconds: number): string | null;
  coins(): number;
  pay(): void;
  keep(blob: Blob): Promise<void>;
}

interface Session {
  story?: StoryTripod;
  attempts: number;
  best?: Blob;
  stage: PhotoStage;
  mode: PhotoShootMode;
  view: 'lens' | 'follow';
  yaw: number; pitch: number; fov: number;
  tripod: Vec3 | null;
  countdown: number | null;
  inFrame: boolean | null;
  /** Đã bấm Chụp và đưa nhân vật ra cạnh máy: đang chạy về chỗ đã canh (bước 'run'). */
  running: boolean;
  /** Đang đứng ở thế đã chọn (đã quay về máy). Bước đi là thôi. */
  posed: boolean;
  /** `release` = giữ yên tới khi người chơi thả nút đi; `shot` = giữ yên tới lúc chụp. */
  hold: 'release' | 'shot' | null;
  /** Đã đứng không bấm đi được bao lâu (giây). */
  still: number;
  /** Góc nhìn trước khi chụp, để "Chụp lại" trở về đúng chỗ cũ. */
  viewBeforeShot: 'lens' | 'follow';
  help: boolean;
  /** Máy ảnh của ô Ống kính, dựng lại khi góc, zoom hay tỉ lệ đổi (`key`). */
  pip: { key: string; camera: THREE.PerspectiveCamera } | null;
  shooting: boolean;
  review: Review | null;
  message: string | null;
  frame: { width: number; height: number };
}

export function createPhotoModeController(deps: PhotoModeDeps) {
  const { ui, storage, gallery } = deps;
  let session: Session | null = null;
  /** Lựa chọn khung/màu/tư thế/giờ được giữ giữa các lần mở trong phiên chơi. */
  const options = { ratio: '4:3' as PhotoRatioId, filter: 'standard' as PhotoFilterId, pose: 'stand' as PhotoPoseId, timer: CFG.default_timer, face: 'auto' as PhotoFaceId, friendPose: 'auto' as PhotoFriendPoseId, friendFace: 'auto' as PhotoFaceId };
  let published = '';
  /** Dáng/mặt riêng từng bạn (theo mã nhân vật) và bạn đang được chọn để chỉnh; chỉ giữ trong một lần mở máy. */
  let friendBy: FriendBy = {};
  let selectedFriend: string | null = null;

  const ratioOf = () => PHOTO_RATIOS.find((r) => r.id === options.ratio) ?? PHOTO_RATIOS[0];

  function frameSize() {
    const v = deps.viewport();
    const landscape = v.width > v.height;
    const ratio = ratioOf();
    if (landscape && v.height <= PHONE_FRAME.max_height) return fitFrame(v.width, v.height, ratio.aspect, phoneInset(v, ratio));
    // Chừa chỗ cho cụm nút để chúng không đè khung ngắm: ngang → cụm nằm hai bên + thanh trên/dock dưới (điện thoại ngang: chỉ hai cột, xem `phoneInset`);
    // dọc → thanh trên + cụm chế độ ở trên, dock + nút chụp ở dưới. Khung luôn ở giữa màn (khớp tâm ống kính).
    const inset = landscape
      ? { x: clamp(v.width * 0.16, 170, 250), y: 76 }
      : { x: 8, y: Math.max(196, v.height * 0.2) };
    return fitFrame(v.width, v.height, ratio.aspect, inset);
  }

  function applyPreview() {
    if (!session) return;
    const f = PHOTO_FILTERS.find((x) => x.id === options.filter);
    deps.preview(session.view === 'lens' && f ? cssFilter(f.ops) : 'none');
  }

  const facingAway = (s: Session) => !!s.tripod && Math.abs(s.stage.facingOff()) > rad(CFG.tripod.face_off_deg);

  /** Đầu và ngực cùng nằm trong ảnh thì coi là đã vào khung (chân bị cắt là chuyện bình thường). */
  function standsInFrame(s: Session): boolean {
    if (!s.tripod) return false;
    const { position, height } = s.stage.playerBody();
    return bodyInFrame(s.tripod, s.yaw, s.pitch, s.fov, ratioOf().aspect, position, height);
  }

  function publish() {
    const s = session;
    if (!s) return;
    const view: CameraView = {
      story: !!s.story, retryLabel: s.story && s.attempts >= 3 ? (s.story.coins() >= 50 ? 'Chụp thêm · 50 xu' : s.best ? 'Hết xu' : 'Chơi lại cảnh chụp') : undefined, mode: s.mode, view: s.view, tripodAvailable: s.stage.tripodAvailable,
      ...options,
      ...(selectedFriend ? ((c) => ({ friendPose: c.pose, friendFace: c.face }))(friendChoiceFor({ pose: options.friendPose, face: options.friendFace, by: friendBy }, selectedFriend)) : {}),
      friendList: (s.stage.friendList?.() ?? []).map((f) => ({ ...f, ...friendChoiceFor({ pose: options.friendPose, face: options.friendFace, by: friendBy }, f.id) })),
      selectedFriend,
      step: s.mode !== 'tripod' ? null : !s.tripod ? 'frame' : s.running ? 'run' : 'stand',
      placed: !!s.tripod, inFrame: s.inFrame, posed: s.posed, facingAway: facingAway(s), friends: s.stage.friendCount(), help: s.help,
      countdown: s.countdown === null ? null : Math.max(1, Math.ceil(s.countdown)),
      zoom: Math.tan(rad(CFG.fov) / 2) / Math.tan(rad(s.fov) / 2),
      canZoomIn: s.fov > CFG.min_fov + 0.01, canZoomOut: s.fov < CFG.max_fov - 0.01,
      frame: { width: Math.round(s.frame.width), height: Math.round(s.frame.height) },
      used: storage.items().length, capacity: storage.capacity(),
      busy: s.shooting, message: (s.story && s.countdown !== null ? s.story.countdown(s.countdown) : null) ?? s.message ?? (s.story ? (s.attempts < 3 ? 'Còn ' + (3 - s.attempts) + ' lượt chụp miễn phí' : 'Chụp thêm · 50 xu') : null),
      review: s.review ? { url: s.review.url, canKeep: !s.story || !!s.best, saved: s.review.saved, saving: s.review.saving, full: s.review.full, message: s.review.message } : null,
    };
    const key = JSON.stringify(view);
    if (key === published && ui.get().camera) return;
    published = key;
    ui.set({ camera: view });
  }

  function dropReview() {
    if (!session?.review) return;
    deps.urls.revoke(session.review.url);
    session.review = null;
    gallery.close();
  }

  function close(force = false) {
    const s = session;
    if (!s) return;
    if (s.story && !force) return;
    dropReview();
    session = null;
    published = '';
    deps.preview('none');
    s.stage.removeTripod();
    s.stage.exit();
    friendBy = {}; selectedFriend = null;
    Object.assign(options, { face: 'auto', friendPose: 'auto', friendFace: 'auto' });   // mặt và dáng của bạn chỉ giữ trong một lần mở máy
    ui.set({ camera: null });
    deps.onToggle(false);
  }

  function open(story?: StoryTripod) {
    if (session || (!story && (deps.queueLocked() || photoBlocked(ui.get())))) return;
    const stage = deps.stage();
    if (!stage) return;
    deps.onToggle(true);
    const aim = stage.enter();
    session = {
      stage, story, attempts: 0, mode: story ? 'tripod' : 'pov', view: 'lens', yaw: story?.yaw ?? aim.yaw, pitch: story?.pitch ?? aim.pitch, fov: CFG.fov,
      tripod: null, countdown: null, inFrame: null, running: false, posed: false, hold: null, still: 0, viewBeforeShot: 'lens', help: false, pip: null,
      shooting: false, review: null, message: null, frame: { width: 1, height: 1 },
    };
    session.frame = frameSize();
    applyPreview();
    update(session);
    publish();
  }

  function update(s: Session) {
    if (selectedFriend && !s.stage.friendList?.().some((f) => f.id === selectedFriend)) selectedFriend = null;   // bạn đã đi khỏi tầm
    const pose = PHOTO_POSES.find((p) => p.id === options.pose);
    s.stage.update({
      mode: s.mode, view: s.view, yaw: s.yaw, pitch: s.pitch, tripod: s.tripod,
      liveFov: liveFov(s.fov, deps.viewport().height, s.frame.height),
      motion: s.tripod && s.posed ? pose?.motion ?? null : null,
      hold: s.hold !== null,
      face: s.tripod && options.face !== 'auto' ? options.face : null,
      friends: s.story?.friends ?? { pose: options.friendPose, face: options.friendFace, by: friendBy, selected: selectedFriend },
    });
    s.stage.setFrameMark(s.running && s.countdown !== null);   // vòng sáng chỉ khi đang chạy về
    s.inFrame = s.tripod ? standsInFrame(s) : null;
  }

  /** Quay mặt về máy và vào thế đã chọn. */
  function strike(s: Session) {
    s.stage.rotatePlayer(s.stage.facingOff());
    s.posed = true;
  }

  /**
   * Đang chạy về chỗ đã canh mà tới gần thì dính: về đúng chỗ, đúng hướng mặt đã nhớ, vào thế.
   * ≤ near: dù còn bấm đi (giữ yên tới khi thả); ≤ mid và đã dừng; còn ≤ late_s giây và ≤ far.
   */
  function snapToSpot(s: Session, pushing: boolean, late: boolean): boolean {
    const d = s.stage.spotDistance(), k = CFG.tripod.snap;
    if (d === null || !(d <= k.near || (d <= k.mid && s.still >= k.settle_s) || (late && d <= k.far))) return false;
    s.stage.returnToSpot();
    s.posed = true;
    if (pushing) s.hold = 'release';
    return true;
  }

  /**
   * Mỗi khung hình khi đã đặt máy: bước đi thì thôi dáng; đứng lại trong khung (hoặc sắp hết giờ) thì tự vào thế;
   * đang chạy về thì tới gần chỗ đã canh là dính.
   */
  function autoPose(s: Session, dt: number) {
    if (!s.tripod || s.review) return;
    const pushing = s.stage.pushing();
    if (s.hold === 'release' && !pushing) s.hold = null;
    if (pushing && !s.hold) s.posed = false;
    s.still = pushing ? 0 : s.still + dt;
    const counting = s.countdown !== null;
    const late = counting && s.countdown! <= CFG.tripod.snap.late_s;
    if (!s.posed && s.running && counting && snapToSpot(s, pushing, late)) { if (late && standsInFrame(s)) s.hold = 'shot'; return; }
    const inside = standsInFrame(s);
    if (!s.posed && ((inside && s.still >= CFG.tripod.snap.settle_s) || (late && (inside || !pushing)))) strike(s);
    // sắp chụp và đang đứng đúng chỗ: không để ngón còn giữ nút tròn kéo ra khỏi thế
    if (late && s.posed && inside) s.hold = 'shot';
  }

  /** Dừng đếm (hủy, đổi chế độ, mở Hướng dẫn): trả lại chân cho người chơi. */
  function stopCountdown(s: Session) {
    s.countdown = null;
    if (s.hold === 'shot') s.hold = null;
    s.stage.setTripodLed(false);
  }

  /** Đang chạy về mà hủy (hủy đếm, mở Hướng dẫn, chụp lại): nhân vật về chỗ đã canh, đã vào thế, nhìn qua ống kính. Không chạy thì không đụng gì. */
  function backToSpot(s: Session) {
    if (!s.running) return;
    s.running = false;
    s.stage.returnToSpot();
    s.posed = true; s.hold = null; s.still = 0;
    s.view = 'lens';
    applyPreview();
  }

  async function capture(s: Session) {
    s.shooting = true;
    s.message = null;
    publish();
    try {
      const ratio = ratioOf();
      const lens = s.stage.lens(s.fov);
      lens.aspect = ratio.aspect;
      lens.updateProjectionMatrix();
      const valid = s.story?.inFrame(lens) ?? true;
      s.stage.setTripodVisible(false);
      let shot: Promise<Blob>;
      try {
        shot = deps.capture(s.stage.scene, lens, { width: ratio.width, height: ratio.height, quality: CFG.jpeg_quality });
      } finally {
        s.stage.setTripodVisible(true);
      }
      deps.sfx('sfx_camera_shutter');
      deps.flash();
      const at = (deps.now ?? (() => new Date()))();
      const blob = await deps.bake(await shot, { filter: options.filter, ratio: ratio.id, caption: deps.caption(), quality: CFG.jpeg_quality, seed: at.getTime() });
      if (session !== s) return;                             // đã đóng máy trong lúc xử lý
      s.review = { blob, url: deps.urls.create(blob), name: photoFileName(at), saved: false, saving: false, full: false, message: null };
      if (s.story) {
        if (s.attempts >= 3) s.story.pay();
        s.attempts++;
        if (valid) s.best = blob;
        s.story.attempt(valid);
        s.review.message = valid ? 'Đủ năm đứa rồi!' : 'Canh lại để thấy đủ năm bạn và hậu cảnh.';
        if (!valid && s.best) s.review.message += ' Bấm lưu để giữ ảnh đạt lần trước.';
      } else deps.onShot(true);
    } catch {
      if (session !== s) return;
      s.message = PHOTO_TEXT.capture_error;
      if (s.running) { backToSpot(s); update(s); }
      deps.onShot(false);                                    // người chơi đã làm đúng thao tác — không giữ họ ở bước hướng dẫn
    } finally {
      s.shooting = false;
      if (session === s) publish();
    }
  }

  /**
   * Đổi dáng/mặt của bạn: đang chọn một bạn thì CHỈ bạn đó đổi (phần riêng); không chọn ai thì cả nhóm đổi
   * và các phần riêng được xóa (bấm "Hưởng ứng" là quay lại chế độ tự động cho cả nhóm).
   */
  function routeFriendPatch(patch: Partial<typeof options>): Partial<typeof options> {
    const { friendPose, friendFace, ...rest } = patch;
    if (friendPose === undefined && friendFace === undefined) return patch;
    if (selectedFriend) {
      friendBy = withFriendChoice(friendBy, selectedFriend, { ...(friendPose !== undefined && { pose: friendPose }), ...(friendFace !== undefined && { face: friendFace }) });
      return rest;
    }
    friendBy = {};
    return patch;
  }

  /** Chọn bạn để chỉnh (hoặc bỏ chọn bằng null). Chỉ chọn được bạn đang đứng trong tầm chụp. */
  function selectFriend(id: string | null) {
    const s = session;
    if (!s || s.review || s.help) return;
    if (id !== null && !s.stage.friendList?.().some((f) => f.id === id)) return;
    selectedFriend = id;
    update(s);
    publish();
  }

  return {
    active: () => session !== null,
    selectFriend,
    /** Chạm lên cảnh (không phải kéo): trúng bạn nào thì chọn bạn đó; chạm lại bạn đang chọn hoặc chạm khoảng trống thì bỏ chọn. */
    pickFriendAt(ndcX: number, ndcY: number) {
      const s = session;
      if (!s || s.review || s.help || s.shooting || !s.stage.pickFriend) return;
      const id = s.stage.pickFriend(ndcX, ndcY);
      selectFriend(id === selectedFriend ? null : id);
    },
    /** Đang xem lại ảnh vừa chụp → cảnh phía sau đứng yên. */
    reviewing: () => !!session?.review,
    /** Cần vẽ ô ống kính không, và vẽ bằng gì: chỉ khi đã đặt máy và người chơi đang nhìn quanh để đi vào khung. */
    pipShot(): PipShot | null {
      const s = session;
      if (!s?.tripod || s.view !== 'follow' || s.review || s.help || s.shooting) return null;
      const aspect = ratioOf().aspect;
      const key = `${s.yaw}|${s.pitch}|${s.fov}|${aspect}`;
      if (s.pip?.key !== key) {
        const lens = s.stage.lens(s.fov);
        lens.aspect = aspect;
        lens.updateProjectionMatrix();
        s.pip = { key, camera: lens };
      }
      const { camera } = s.pip;
      return { scene: s.stage.scene, camera, around: (draw) => s.stage.asPhotographed(camera, draw) };
    },
    /** Đang "Nhìn quanh": kéo/zoom thuộc về camera bám theo của cảnh, không phải ống kính trên chân máy. */
    lookGoesToScene: () => !!session && session.view === 'follow',
    open,
    close,
    toggle() { if (session) close(); else open(); },
    /** Nút Esc / "quay lại": đóng Hướng dẫn, rồi tới màn xem lại ảnh, rồi mới đóng máy. */
    back() { if (session?.help) this.setHelp(false); else if (session?.review) this.retake(); else close(); },

    /** Gọi mỗi khung hình, TRƯỚC khi cảnh cập nhật. `look` = chuyển động kéo/zoom đã đọc từ input. */
    frame(dt: number, look: { dx: number; dy: number; zoom: number } | null) {
      const s = session;
      if (!s) return;
      const stage = deps.stage();
      if ((!s.story && (deps.queueLocked() || photoBlocked(ui.get()))) || !stage || stage.scene !== s.stage.scene) { close(true); return; }
      s.frame = frameSize();
      if (!s.review && !s.help && look && s.view === 'lens') {
        s.yaw -= look.dx * LOOK_SENSITIVITY.yaw * lookScale();
        s.pitch = clamp(s.pitch + look.dy * LOOK_SENSITIVITY.pitch * lookScale(), rad(CFG.pitch_min_deg), rad(CFG.pitch_max_deg));
        if (look.zoom) s.fov = clamp(s.fov + look.zoom * CFG.wheel_step_deg, CFG.min_fov, CFG.max_fov);
      }
      if (s.review?.full && !storage.isFull()) { s.review.full = false; s.review.message = null; }
      autoPose(s, dt);
      if (s.countdown !== null) {
        const before = Math.ceil(s.countdown);
        s.countdown -= dt;
        // đèn nháy nhanh dần trong 1,5 giây cuối
        s.stage.setTripodLed((s.countdown * (s.countdown < 1.5 ? 6 : 2)) % 1 > 0.5);
        if (s.countdown <= 0) {
          s.countdown = null;
          s.hold = null;
          s.viewBeforeShot = s.view;
          s.view = 'lens';                                      // đang nhìn quanh thì về ống kính để thấy đúng tấm vừa chụp
          applyPreview();
          s.stage.setTripodLed(true);
          update(s);
          void capture(s).finally(() => s.stage.setTripodLed(false));
          return;
        }
        if (Math.ceil(s.countdown) !== before) deps.sfx('sfx_tick');
      }
      update(s);
      publish();
    },

    setMode(mode: PhotoShootMode) {
      const s = session;
      if (!s || s.review || s.shooting || s.mode === mode || s.story) return;
      stopCountdown(s);
      s.message = null;
      // chọn Chân máy mới chỉ là canh góc — máy được đặt khi bấm nút chụp (xem `shutter`)
      if (mode === 'tripod' && !s.stage.tripodAvailable) { s.message = PHOTO_TEXT.tripod_unavailable; publish(); return; }
      s.stage.removeTripod();
      s.tripod = null;
      s.running = false;
      s.posed = false; s.hold = null; s.pip = null;
      s.mode = mode;
      s.view = 'lens';
      applyPreview();
      update(s);
      publish();
    },

    setView(view: 'lens' | 'follow') {
      const s = session;
      if (!s || !s.tripod) return;
      s.view = view;
      applyPreview();
      update(s);
      publish();
    },

    setOption(patch: Partial<typeof options>) {
      const s = session;
      if (!s || s.review) return;
      patch = routeFriendPatch(patch);
      Object.assign(options, patch);
      s.message = null;
      s.frame = frameSize();
      applyPreview();
      update(s);
      publish();
    },

    /** +1 = phóng to, -1 = thu nhỏ. */
    zoom(direction: 1 | -1) {
      const s = session;
      if (!s || s.review) return;
      s.fov = clamp(s.fov - direction * CFG.zoom_step_deg, CFG.min_fov, CFG.max_fov);
      update(s);
      publish();
    },

    /** Bấm thanh trạng thái: về 1.0×. */
    zoomReset() {
      const s = session;
      if (!s || s.review) return;
      s.fov = CFG.fov;
      update(s);
      publish();
    },

    /** Đang quay lưng/nghiêng so với máy → quay mặt lại; đã nhìn máy → xoay tiếp một nấc để tạo dáng. */
    rotatePlayer() {
      const s = session;
      if (!s?.tripod || s.review) return;
      s.stage.rotatePlayer(facingAway(s) ? s.stage.facingOff() : rad(CFG.tripod.rotate_deg));
      update(s);
      publish();
    },

    /** "Vào thế": quay mặt về máy và tạo dáng ngay, không cần chờ dừng lại. */
    strikePose() {
      const s = session;
      if (!s?.tripod || s.review || s.shooting || s.help) return;
      strike(s);
      if (s.stage.pushing() && !s.hold) s.hold = 'release';
      update(s);
      publish();
    },

    setHelp(open: boolean) {
      const s = session;
      if (!s || s.shooting || s.help === open) return;
      if (open) { stopCountdown(s); backToSpot(s); }            // không chụp lén sau lưng bảng Hướng dẫn
      s.help = open;
      update(s);
      publish();
    },

    /** "Đặt lại chân máy" (cả từ màn xem ảnh): gỡ chân máy, quay về bước canh góc. */
    replaceTripod() {
      const s = session;
      if (!s?.tripod || s.shooting) return;
      dropReview();
      stopCountdown(s);
      s.message = null;
      s.tripod = null;
      s.running = false;
      s.posed = false; s.hold = null; s.pip = null;
      s.view = 'lens';
      s.stage.removeTripod();
      applyPreview();
      update(s);
      publish();
    },

    /**
     * Nút đỏ: cầm tay = chụp ngay. Chân máy: 'frame' → đặt máy (chưa đếm); 'stand' → đếm giờ (trong khung thì ra cạnh máy và chạy về);
     * đang đếm → hủy.
     */
    shutter() {
      const s = session;
      if (!s || s.review || s.shooting || s.help) return;
      if (s.countdown !== null) { stopCountdown(s); backToSpot(s); update(s); publish(); return; }
      if (s.mode !== 'tripod') { void capture(s); return; }
      s.message = null;
      if (!s.tripod) {
        const placed = s.stage.placeTripod(s.yaw, s.pitch);
        if (!placed) { s.message = PHOTO_TEXT.tripod_no_room; publish(); return; }
        s.tripod = placed.lens;
        s.running = false; s.pip = null; s.hold = null; s.still = 0;
        s.posed = true;                                         // đã đứng sẵn trước ống kính, quay mặt về máy: vào thế luôn
        s.view = 'lens';                                        // thấy đúng ảnh sẽ chụp
        applyPreview();
        update(s);
        publish();
        return;
      }
      if (standsInFrame(s) && s.stage.startRun()) {
        s.running = true; s.posed = false; s.hold = null; s.pip = null;
        s.view = 'follow';                                      // nhìn thấy mình để chạy về
        applyPreview();
        update(s);                                              // nhả ống kính trước, rồi mới xoay được camera bám theo
        s.stage.lookAtSpot();
      }                                                         // ngoài khung hoặc không có chỗ xuất phát: đếm tại chỗ
      if (s.story && s.attempts >= 3 && s.story.coins() < 50) {
        backToSpot(s); s.message = 'Chưa đủ 50 xu để chụp thêm.'; publish(); return;
      }
      s.countdown = options.timer;
      s.still = 0;
      deps.sfx('sfx_tick');
      update(s);
      publish();
    },

    async save(): Promise<void> {
      const s = session, r = s?.review;
      if (!s || !r || r.saved || r.saving) return;
      if (s.story) {
        if (!s.best) return;
        const { keep } = s.story;
        const best = s.best;
        r.saving = true;
        publish();
        try {
          await keep(best);
          if (session === s) close(true);
        } catch {
          r.saving = false;
          r.message = PHOTO_TEXT.save_error;
          publish();
        }
        return;
      }
      r.saving = true;
      publish();
      const result = await storage.add(r.blob, { day_id: s.stage.dayId, mode: s.mode, ratio: options.ratio, filter: options.filter });
      r.saving = false;
      if (session !== s || s.review !== r) return;
      if (result.ok) {
        r.saved = true; r.full = false; r.message = PHOTO_TEXT.saved;
        gallery.close();
      } else if (result.reason === 'full') {
        r.full = true; r.message = null;
        void gallery.open();
      } else r.message = PHOTO_TEXT.save_error;
      publish();
    },

    download() {
      const r = session?.review;
      if (!r) return;
      deps.download(r.blob, r.name);
      r.message = PHOTO_TEXT.downloaded;
      publish();
    },

    async share(): Promise<void> {
      const s = session, r = s?.review;
      if (!s || !r) return;
      // gọi NGAY trong cú bấm — trình duyệt chỉ cho chia sẻ khi còn thao tác của người dùng
      const result = await deps.share(r.blob, r.name);
      if (session !== s || s.review !== r) return;
      r.message = result === 'shared' ? PHOTO_TEXT.shared : result === 'copied' ? PHOTO_TEXT.copied : result === 'unsupported' ? PHOTO_TEXT.share_unsupported : null;
      publish();
    },

    retake() {
      const s = session;
      if (!s?.review || s.review.saving) return;
      if (s.story && s.attempts >= 3 && s.story.coins() < 50) {
        if (s.best) return;
        s.attempts = 0;
      }
      dropReview();
      if (s.running) { backToSpot(s); update(s); }              // chụp lại: về đúng chỗ đã canh
      else if (s.tripod && s.view !== s.viewBeforeShot) { s.view = s.viewBeforeShot; applyPreview(); update(s); }
      publish();
    },
  };
}

export type PhotoModeController = ReturnType<typeof createPhotoModeController>;
