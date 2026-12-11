/**
 * Điều phối phần chơi (F3 + F7): nối engine (logic thuần) với cảnh 3D và giao diện.
 * Luồng: Boot → Hub(intro|idle) → chuyển cảnh → Ngày ký ức → kết Ngày → chuyển cảnh → Hub.
 */
import { CAMERA_OPTIONS, DEFAULT_CAMERA_MODE, isCameraMode, isControl } from '../config/camera';
import { DRAFT_QUESTS, GAME_CONFIG } from '../config/game';
import { ALBUM_CONFIG } from '../config/album';
import { HUB_CONFIG } from '../config/hub';
import { SELFIE_FRAME } from '../config/photo';
import { PHOTO_MODE_CONFIG, PHOTO_SLOTS_CONFIG, PHOTO_TEXT } from '../config/photoMode';
import { autoOpenPhotoHelp } from './photoHelpSeen';
import { MEMORY_RECALL_BY_DAY, MEMORY_RECALL_CONFIG, resolveMemoryRecall, type MemoryRecallDef } from '../config/memoryRecall';
import { isShopDemoEnabled } from '../config/shopDemo';
import { isVaultEnabled } from '../config/minigameVault';
import { attachAnalytics } from '../analytics/bridge';
import { ActivePlaytime } from '../analytics/heartbeat';
import { bindMeasure, measure } from '../analytics/measure';
import { sendCarriedExit } from '../ui/game/page1Carry';
import { Tracker } from '../analytics/tracker';
import { readIdentity, saveSuffix, writeIdentity, type Identity } from '../account/identity';
import { attachProgressSync, bootSync, consumeCarryFlag, copyPhotos } from '../account/progressSync';
import { count, countSignupOpen } from '../landing/counters';
import { consentResearch, validConsent } from '../landing/consentState';
import { callAuth } from '../account/api';
import { CONSENT_VERSION } from '../config/consent';
import { SURVEY } from '../config/survey';
import { TOPUP_PACKS } from '../config/shopDemo';
import { RELEASES } from '../content/release';
import { furthestPage, LAST_SEEN_FLAG, LAST_SEEN_THROTTLE_MS, RETURN_ASKED_FLAG, shouldAskReturn } from './runtime/returnSurvey';
import { indexContent, type ContentIndex } from '../content/indexContent';
import { CONTENT, contentConfig, packForSession } from '../content/pack';
import type { Gender, MemoryDay } from '../content/types';
import { formatReport, validateContent } from '../content/validate';
import { EventBus } from '../core/eventBus';
import { IdbPhotoStore } from '../core/photoStoreIdb';
import { MemoryPhotoStore, SaveStore, attachAutosave, reconcileSave, sanitizePlayerName, type PhotoStore, type SaveState } from '../core/save';
import { AlbumModel } from '../systems/album';
import { GameFlow } from '../systems/gameFlow';
import { HubModel } from '../systems/hub';
import { QuestEngine } from '../systems/questEngine';
import { setDraftMotion } from '../core/motionSettings';
import { ReleaseTracker } from '../systems/release';
import { ART_STYLES } from '../render/style';
import { mountGameUi } from '../ui/game/GameUi';
import { createUiStore, type DecoratedPhoto, type UiActions, type UiState, type UiStore } from '../ui/game/store';
import { createInput, type GameInput } from './input';
import { controlPermissions, surveyPendingVisible } from './runtime/controlGate';
import { createDayController } from './runtime/dayController';
import { createAlbumTourRuntime } from './runtime/albumTourRuntime';
import { choiceReadGate, readGate } from './readGate';
import { CONTACT_DONE_FLAG, createHubController, endFeedbackSent, exitFeedbackSent, FEEDBACK_END_FLAG, FEEDBACK_EXIT_FLAG, FEEDBACK_PAGE1_FLAG } from './runtime/hubController';
import { PACK_IDS } from '../../shared/packs';
import { createMinigameRunner, writeMgData } from './runtime/minigameRunner';
import { createNarrativeRunner } from './runtime/narrativeRunner';
import { createPhotoRunner, createPropHook } from './runtime/photoRunner';
import { createPresentationQueue, type PresentationQueue } from './runtime/presentationQueue';
import { createStepHooks } from './runtime/stepHooks';
import { createStageRunner } from './runtime/stageRunner';
import { createStepReactions } from './runtime/stepReactions';
import { formatGameText } from './runtime/uiAdapters';
import { setTextDevice } from '../systems/dialogue';
import type { DayScene } from './scenes/dayScene';
import type { BoxItemView, HubPlayer } from './scenes/hubScene';
import { armAudioUnlock, playSfx, playTransitionSound } from './sfx';
import { createGateProbe, createRenderPause } from './renderPause';
import { createGameView, type GameView } from './view';
import { polaroidCaption } from '../render/polaroid';
import { bakePhoto } from '../render/photoProcess';
import { attachPhotoSlotRewards, PhotoStorageManager } from '../systems/photoStorage';
import { downloadBlob, photoFileName, sharePhoto } from './photoExport';
import { createFreePhotoGallery } from './runtime/freePhotoGallery';
import { createPhotoModeController, type PhotoModeController, type PhotoStage, type PipShot } from './runtime/photoModeController';
import { createTripodPip } from './tripodPip';
import { createDayPhotoStage, createHubPhotoStage } from './runtime/photoStages';
import { a2hsApplicable, a2hsDismissed, a2hsRememberDismissed } from './a2hs';
import { offerInAppCard } from './inApp';
import { safeAreaX } from './safeArea';

export type TransitionHook = (kind: 'to_day' | 'to_hub', info: { day?: MemoryDay }) => void | Promise<void>;
const transitionHooks: TransitionHook[] = [];
export function registerTransitionFx(hook: TransitionHook) { transitionHooks.push(hook); }

export interface GameHandle {
  reviewSkip?: (id: string, option?: string) => Promise<void>;
  idx: ContentIndex; save: SaveState; bus: EventBus; engine: QuestEngine; album: AlbumModel; hub: HubModel; flow: GameFlow;
  ui: UiStore; actions: UiActions; view: GameView; photos: PhotoStore; tracker: Tracker; input: GameInput; store: SaveStore;
  day(): { scene: DayScene; def: MemoryDay } | null;
  hubPoint(id: string): { x: number; y: number } | null;
  hubView(): { player: HubPlayer; nearest: string | null; boxOpen: boolean; boxBlend: number; items: (BoxItemView & { clickable: boolean })[] } | null;
  hubTeleport(x: number, z: number, yaw?: number): boolean;
  hubPick(px: number, py: number): string | null;
  /** Góc khám phá: trạng thái từng món trong Ngày đang chơi (công cụ test). */
  discovery(): ReturnType<ReturnType<typeof createDayController>['discovery']['debug']>;
  /** Cảnh mở đầu đang ở chặng nào ('off' = không có) — công cụ test. */
  openingPhase(): ReturnType<ReturnType<typeof createDayController>['openingPhase']>;
}

export interface RunOptions { prepareSave?: (save: SaveState, idx: ContentIndex) => void; castName?: string; artStyle?: string }
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function runGame(container: HTMLElement, opts: RunOptions = {}): Promise<GameHandle> {
  const t0 = performance.now();
  // BUG-T1-A: bản test mặc định ẩn Side/Daily nháp; ?drafts=1 (hoặc DRAFT_QUESTS.show_in_test) bật lại.
  const showDrafts = __DEV_TOOLS__ && (DRAFT_QUESTS.show_in_test || new URLSearchParams(location.search).get(DRAFT_QUESTS.url_param) === '1');
  const pack = packForSession(CONTENT, __APP_ENV__, showDrafts);
  const idx = indexContent(pack, contentConfig(__APP_ENV__, opts.castName));
  const report = validateContent(pack, idx.config);
  if (report.errors.length) console.error(`[content] gói nội dung có lỗi:\n${formatReport(report)}`);

  // Mỗi tài khoản một ô lưu riêng (save + kho ảnh); khách giữ khóa cũ.
  const identity: Identity = readIdentity() ?? { mode: 'guest' };
  const review = __DEV_TOOLS__ && new URLSearchParams(location.search).get('review') === '1';
  const suffix = saveSuffix(identity) + (review ? '.review' : '');
  // Tài khoản: lấy bản mới nhất từ server (im lặng nếu lỗi) TRƯỚC khi đọc file lưu; khách không gọi gì.
  let carriedFromGuest = false;
  // Khách đồng ý nghiên cứu: gia hạn/cấp lại cookie vku_g (giữ nguyên mã nếu còn hạn). Mất cookie mà không cấp lại thì máy chủ đếm như khách thường theo mã tạm của từng phiên → số bước bị đếm lặp.
  if (!review && identity.mode === 'guest' && identity.research) await callAuth({ action: 'guest', research: true, consent_version: CONSENT_VERSION });
  if (!review && identity.mode === 'account') {
    await bootSync(identity);
    carriedFromGuest = consumeCarryFlag(identity);
  }
  const store = new SaveStore(window.localStorage, undefined, suffix);
  const loaded = store.load();
  if (review && loaded.status === 'new') {
    loaded.save = new SaveStore(window.localStorage, undefined, saveSuffix(identity)).load().save;
    await copyPhotos(new IdbPhotoStore(saveSuffix(identity)), new IdbPhotoStore(suffix)).catch(() => 0);
    store.persist(loaded.save);
  }
  const save = reconcileSave(loaded.save, idx);
  opts.prepareSave?.(save, idx);
  let photos: PhotoStore;
  try { photos = 'indexedDB' in window ? new IdbPhotoStore(suffix) : new MemoryPhotoStore(); } catch { photos = new MemoryPhotoStore(); }
  if (carriedFromGuest) await copyPhotos(new IdbPhotoStore(''), photos).catch(() => 0);

  const bus = new EventBus();
  const tracker = new Tracker({ disabled: review, identity, releaseStage: GAME_CONFIG.release_stage });
  bindMeasure(tracker);
  attachAnalytics({ bus, idx, save, tracker });
  attachAutosave(bus, store, () => save);
  if (!review) attachProgressSync(identity, store);
  const engine = new QuestEngine({ idx, save, bus });
  const album = new AlbumModel({ idx, save, bus, config: ALBUM_CONFIG });
  const hub = new HubModel({ idx, save, bus, engine, album, config: HUB_CONFIG });
  new ReleaseTracker({ idx, save, bus });
  const flow = new GameFlow(bus);
  tracker.track('game_load_started');

  const view = createGameView(container);
  const uiEl = document.createElement('div');
  container.appendChild(uiEl);
  const ui = createUiStore();
  // Mất WebGL context (trình duyệt thu hồi khi quá nhiều context, driver GPU reset…): three tự dựng lại nếu nhận
  // `webglcontextrestored`. Báo cho người chơi biết đang khôi phục; quá 3 giây vẫn chưa có thì mời tải lại.
  let gfxTimer = 0;
  view.stage.renderer.domElement.addEventListener('webglcontextlost', () => {
    window.clearTimeout(gfxTimer);
    ui.set({ gfxLost: 'recovering' });
    gfxTimer = window.setTimeout(() => ui.set({ gfxLost: 'stuck' }), 3000);
  });
  view.stage.renderer.domElement.addEventListener('webglcontextrestored', () => {
    window.clearTimeout(gfxTimer);
    ui.set({ gfxLost: null });
  });
  const input = createInput(container);
  setTextDevice(input.device);
  const camTest = __DEV_TOOLS__ && new URLSearchParams(location.search).get('camtest') === '1';
  const camOpts = { modeSwitch: CAMERA_OPTIONS.allow_mode_switch || camTest, freeLook: CAMERA_OPTIONS.allow_free_look || camTest };
  if (!camOpts.modeSwitch || !isCameraMode(save.settings?.camera_mode)) save.settings = { ...save.settings, camera_mode: DEFAULT_CAMERA_MODE };
  if (!camOpts.freeLook && save.settings.free_look) save.settings = { ...save.settings, free_look: false };

  const style = ART_STYLES[opts.artStyle ?? ''];
  const profile = () => ({ player_name: save.player_name, gender: save.appearance.gender });
  const fmt = (text: string) => formatGameText(text, save);
  const introId = idx.pack.hub.intro_quest_id;
  const introDone = () => save.quests[introId]?.state === 'completed';

  let promptId: string | null = null;
  /** Tư thế lúc bắt đầu Thử điều khiển (Cài đặt chuyển động) — trả lại khi kết thúc thử. */
  let trialPose: { day?: import('./scenes/dayScene').DayPose; hub?: { x: number; z: number; yaw: number } } | null = null;
  const setPrompt = (id: string | null, prompt: UiState['prompt']) => { if (id !== promptId) { promptId = id; ui.set({ prompt }); } };

  let queue!: PresentationQueue;
  let hubCtrlRef: { onIntroLine(step: { id: string }, i: number): void } | null = null;
  let narrative!: ReturnType<typeof createNarrativeRunner>;
  let photoMode!: PhotoModeController;
  const dayCtrl = createDayController({ idx, save, bus, engine, flow, ui, input, view, getQueue: () => queue, style, camOpts, fmt, setPrompt, goHub, openTitleCard: (step, alive) => narrative.openTitleCard(step, alive), photoMode: () => photoMode, photoAim: (dt, look, move) => photo.aimLook(dt, look, move) });
  const runMinigame = createMinigameRunner({ save, bus, engine, ui, getQueue: () => queue });
  let photo!: ReturnType<typeof createPhotoRunner>;
  /**
   * Điểm nối Đợt 2 (runtime/stepHooks.ts). Mỗi nhánh R-B* chỉ THÊM một dòng `stepHooks.register(...)` ngay dưới đây,
   * không sửa dòng khác của game.ts.
   */
  const stepHooks = createStepHooks();
  stepHooks.register(createStepReactions({ idx, bus, engine, ui, getQueue: () => queue, getDayScene: dayCtrl.scene }));
  stepHooks.register(createPropHook(dayCtrl.scene));
  stepHooks.register(createStageRunner({ getDayScene: dayCtrl.scene, setFade: (on) => ui.set({ fade: { on, label: '' } }) }));
  narrative = createNarrativeRunner({ ui, fmt, conditions: engine.conditions, getQueue: () => queue, getDayScene: dayCtrl.scene, getCurrentDay: dayCtrl.currentDay });
  stepHooks.register(narrative);
  queue = createPresentationQueue({
    idx, save, engine, ui, introId, profile, fmt, getDayScene: dayCtrl.scene, refreshHud: dayCtrl.refreshHud,
    runPhoto: (s, alive) => photo.runPhoto(s, alive), runMinigame, hooks: stepHooks,
    onLine: (st, i) => hubCtrlRef?.onIntroLine(st, i),
  });
  photo = createPhotoRunner({ openTripod: story => photoMode.open(story), input, idx, save, bus, engine, album, photos, view, ui, queue, style, getDayScene: dayCtrl.scene, getCurrentDay: dayCtrl.currentDay, toast: (t, ms) => dayCtrl.toast(t, ms) });
  const setCursor = (cursor: string) => { view.stage.renderer.domElement.style.cursor = cursor; };
  const albumTour = createAlbumTourRuntime({ save, bus, ui });          // GDD §11/§11.1: hồi tưởng + hướng dẫn hai phần Album
  const hubCtrl = createHubController({
    idx, save, bus, engine, album, hub, flow, ui, input, view, queue, photo, introId, introDone, profile, fmt, setPrompt, setCursor, refreshHud: dayCtrl.refreshHud, goDay,
    photoMode: () => photoMode,
  });
  hubCtrlRef = hubCtrl;

  // ---- Máy ảnh tự do + ảnh "Khoảnh khắc tự do" trong Album ----
  const photoStorage = new PhotoStorageManager({ save, photos, bus });
  const photoUrlFactory = { create: (blob: Blob) => URL.createObjectURL(blob), revoke: (url: string) => URL.revokeObjectURL(url) };
  const gallery = createFreePhotoGallery({ ui, storage: photoStorage, urls: photoUrlFactory });
  const photoStages = new WeakMap<object, PhotoStage>();
  const currentPhotoStage = (): PhotoStage | null => {
    const mode = ui.get().mode;
    const day = mode === 'day' ? dayCtrl.scene() : null;
    const room = mode === 'hub' ? hubCtrl.scene() : null;
    const target = day ?? room;
    if (!target) return null;
    let stage = photoStages.get(target);
    if (!stage) {
      stage = day
        ? createDayPhotoStage(day, save.current.memory_day_id ?? '')
        : createHubPhotoStage(room!, (visible) => room!.setBoxHint(visible && hubCtrl.boxHintWanted()));
      photoStages.set(target, stage);
    }
    return stage;
  };
  const canvasStyle = view.stage.renderer.domElement.style;
  let lookBeforeCamera = input.lookMode;
  let flashTimer = 0;
  photoMode = createPhotoModeController({
    ui, storage: photoStorage, gallery, urls: photoUrlFactory,
    stage: currentPhotoStage,
    // Đang dắt nhân vật theo kịch bản thì không mở máy; khi máy đã mở, chính nó giữ camera nên không hỏi `directing()`.
    // bước `follow` (Đức dẫn đường) luôn có actor đang đi nhưng người chơi vẫn tự do → không tính là "đạo diễn đang dắt"
    queueLocked: () => queue.locked() || dayCtrl.openingBusy() || (!photoMode.active() && ui.get().mode === 'day' && !!dayCtrl.scene()?.directing() && engine.mainStep()?.step.kind !== 'follow'),
    viewport: () => ({ width: container.clientWidth, height: container.clientHeight, ...safeAreaX() }),
    capture: (scene, camera, size) => view.capture(scene, camera, size),
    bake: bakePhoto,
    share: (blob, name) => sharePhoto(blob, name),
    download: downloadBlob,
    onShot(ok) {
      if (ui.get().mode !== 'day') return;
      dayCtrl.notePhoto();
      // Đo (free_photo_taken đã có trong danh sách event) + bảng việc nhỏ.
      if (ok && save.current.memory_day_id) bus.emit('free_photo_taken', { memory_day_id: save.current.memory_day_id, zone_id: save.current.zone_id ?? null });
    },
    onToggle(open) {
      input.setStick(null);
      promptId = null;
      if (open) {
        input.releasePointer();
        lookBeforeCamera = input.lookMode;
        input.setLookMode('free');
        setCursor('');
        ui.set({ prompt: null });
      } else {
        input.setLookMode(lookBeforeCamera);
        if (ui.get().mode === 'day') dayCtrl.refreshHud();
      }
    },
    preview: (css) => { canvasStyle.filter = css === 'none' ? '' : css; },
    sfx: (cue) => playSfx(cue),
    flash() {
      window.clearTimeout(flashTimer);
      ui.set({ shutterFlash: true });
      flashTimer = window.setTimeout(() => ui.set({ shutterFlash: false }), 180);
    },
    caption() {
      const day = ui.get().mode === 'day' ? idx.days.get(save.current.memory_day_id ?? '') : undefined;
      const year = idx.pack.school_years.find((y) => y.id === day?.school_year_id);
      return polaroidCaption(SELFIE_FRAME.caption, year ? `${year.start_year}–${year.end_year}` : '2026');
    },
  });
  const pip = createTripodPip<PipShot>({
    shot: () => photoMode.pipShot(),
    draw: (shot, canvas) => shot.around(() => view.renderInset(shot.scene, shot.camera, canvas, PHOTO_MODE_CONFIG.tripod.pip.max_px)),
    hz: () => (input.device === 'touch' ? PHOTO_MODE_CONFIG.tripod.pip.hz_touch : PHOTO_MODE_CONFIG.tripod.pip.hz),
    minFrames: PHOTO_MODE_CONFIG.tripod.pip.min_frames,
  });
  /** Mở máy ảnh; lần đầu trên trình duyệt này thì bảng Hướng dẫn tự hiện (đúng một lần, kể cả phòng 2026). */
  const openCamera = () => {
    const wasOpen = photoMode.active();
    photoMode.open();
    if (!wasOpen && photoMode.active()) autoOpenPhotoHelp(() => photoMode.setHelp(true));
  };
  attachPhotoSlotRewards(bus, photoStorage, save, (added) => {
    // chờ một nhịp để không đè lời báo của bảng việc nhỏ
    window.setTimeout(() => dayCtrl.toast(PHOTO_TEXT.slots_rewarded.replace('{n}', String(added)), 4200), 1500);
    gallery.refresh();
  });
  /** Ảnh trong tab Album → tải / chia sẻ. Blob đã nạp sẵn nên chia sẻ được ngay trong cú bấm. */
  const freePhoto = (id: string, decorated?: DecoratedPhoto) => {
    const blob = decorated?.blob ?? gallery.blob(id), item = photoStorage.items().find((p) => p.id === id);
    return blob && item ? { blob, name: photoFileName(new Date(item.taken_at), decorated?.suffix) } : null;
  };

  async function fadeTo(label: string, kind: 'to_day' | 'to_hub', day?: MemoryDay) {
    ui.set({ fade: { on: true, label }, prompt: null });
    playTransitionSound(kind);
    await Promise.all([sleep(480), ...transitionHooks.map((h) => h(kind, { day }))]);
  }
  let pendingRecall: { def: MemoryRecallDef; dayEnd: NonNullable<UiState['dayEnd']> } | null = null;
  const teardown = () => { photoMode.close(true); gallery.close(); pendingRecall = null; ui.set({ memoryBlur: null }); setCursor(''); view.setScene(null, null); hubCtrl.dispose(); dayCtrl.dispose(); photo.clearUrls(); };
  async function goHub() { queue.cancelAll(); await fadeTo('Năm 2026', 'to_hub'); teardown(); hubCtrl.mount(); }
  async function goDay(dayId: string, replay: boolean, resume: boolean) {
    const day = idx.days.get(dayId);
    if (!day) return;
    queue.cancelAll(); ui.set({ dayStay: false }); await fadeTo(fmt(day.title), 'to_day', day); teardown(); await dayCtrl.mount(day, replay, resume);
  }
  const interact = () => {
    if (photoMode.active() || (ui.get().panel === 'album' && ui.get().mode === 'day')) return;
    if (pendingRecall && promptId === pendingRecall.def.targetId) {
      const rec = pendingRecall;
      pendingRecall = null;
      save.flags[rec.def.recallFlag] = true;
      bus.emit('save_requested', { reason: 'memory_recall' });
      dayCtrl.setRecallTarget(null);
      const ds = dayCtrl.scene();
      ds?.setMemoryBlur(false);
      ds?.setHighlights([]);
      ds?.setPrimaryTarget(null);
      ui.set({ memoryBlur: null, prompt: null, objective: null });
      promptId = null;
      playSfx('sfx_memory_clear');
      const resolved = resolveMemoryRecall(rec.def.dayId, save);
      void (async () => {
        await queue.playLines(resolved?.adultReflection ?? rec.def.adultReflection);
        if (!ui.get().fade.on) ui.set({ dayEnd: rec.dayEnd });
      })();
      return;
    }
    if (engine.context?.kind === 'hub') hubCtrl.interact(actions.openPanel); else dayCtrl.interact();
  };

  /** Rời game = về trang chủ (bỏ `?play=1`). Tiến trình đã lưu ở `save_requested`; analytics tự gửi nốt khi `pagehide`. */
  const leaveGame = () => { location.href = location.pathname; };

  /** Chơi khách thường (chỉ đếm ẩn danh). */
  const guestPlain = () => {
      // Chơi khách ngay trong phiên này: game đã chạy với identity khách (dòng `readIdentity() ?? guest`), chỉ cần ghi lại + đếm, không tải lại.
      const tmp = (() => { try { return sessionStorage.getItem('vku.tmp'); } catch { return null; } })();
      count('guest_start');
      writeIdentity({ mode: 'guest' });
      if (tmp) { try { sessionStorage.setItem('vku.tmp', tmp); } catch { /* bị chặn */ } }   // giữ mã tạm của lần chơi này (tracker đã nạp)
      ui.set({ accountGate: false }); queue.signal('gate');
  };

  const choiceGate = choiceReadGate;
  /** Bảng Chuyển động & camera mở từ menu thì Lưu / Hủy quay về menu; mở từ HUD hoặc tự bật thì đóng. */
  let motionReturn: 'menu' | null = null;
  const actions: GameHandle['actions'] = {
    a2hsClose: (stay) => { if (stay) a2hsRememberDismissed(); ui.set({ a2hsCard: false }); queue.signal('a2hs'); },
    accountGateSkip: () => {
      // Khách đã tick ô theo dõi ở màn Trước khi chơi: xin server cấp mã (cookie vku_g), ghi identity khách-nghiên-cứu rồi tải lại để tracker chạy đúng chế độ ngay từ đầu.
      // Server từ chối/mạng hỏng → rơi về khách thường (chỉ đếm ẩn danh), không báo lỗi.
      if (consentResearch()) {
        void (async () => {
          const r = await callAuth({ action: 'guest', research: true, consent_version: CONSENT_VERSION });
          if (r.ok) { count('guest_start'); writeIdentity({ mode: 'guest', research: true }); location.reload(); return; }
          guestPlain();
        })();
        return;
      }
      guestPlain();
    },

    a2hsOpen: () => { if (ui.get().a2hsAvailable && !ui.get().a2hsCard) ui.set({ a2hsCard: 'menu' }); },
    next: () => {
      // Luật đọc chung (readGate.ts): đang gõ chữ → chỉ hiện đủ; trong 500 ms sau khi hiện đủ → bỏ; sau đó mới qua một lượt.
      const s = ui.get();
      if ((s.dialogue || s.narrator) && readGate.press() !== 'advance') return;
      queue.signal('next');
    },
    tapAdvance: () => {
      // Cú bấm/chạm đơn (đã phân loại là tap) trên ô thoại / vùng cảnh / vùng đọc trống: một lần bấm mới cho `next` quyết định.
      if (photoMode.active() || !controlPermissions(ui.get()).advance) return;
      actions.next();
    },
    choose: (id) => { if (ui.get().choice && !choiceGate.ready()) return; queue.signal('choice', id); },
    submitProfile(name, gender: Gender) {
      const clean = sanitizePlayerName(name);
      if (!clean) return;
      save.player_name = clean; save.appearance = { gender, preset: 'default' }; save.profile_done = true;
      bus.emit('profile_set', { gender }); bus.emit('save_requested', { reason: 'profile' });
      ui.set({ profile: false }); queue.signal('profile');
    },
    endPrompt: (answer) => { ui.set({ endPrompt: null }); engine.answerEndPrompt(answer); dayCtrl.refreshHud(); },
    continueDayEnd: () => { const s = ui.get(); if (!s.dayEnd && !s.dayStay) return; ui.set({ dayEnd: null, dayStay: false }); flow.dispatch('continue'); void goHub(); },
    stayAfterDayEnd: () => { if (ui.get().dayEnd) { promptId = null; ui.set({ dayEnd: null, dayStay: true, inReplay: false, objective: null, prompt: null }); } },
    replayAnswer: (restart) => {
      if (!ui.get().replayAsk) return;
      ui.set({ replayAsk: false });
      if (!restart) { queue.signal('replay'); return; }
      void (async () => {
        wiping = true;
        bus.emit('progress_reset', { source: 'return_ask' });
        store.persist(await store.wipe(photos));
        location.href = `${location.pathname}?play=1`;
      })();
    },
    endDayNow: () => engine.requestEndDay(),
    photoStart: () => {
      const s = ui.get();
      if (s.photo?.phase === 'ready' && !s.panel && !s.mapOpen && !s.fade.on) queue.signal('photo_start');
    }, photoPose: photo.pose,
    photoKeep: () => queue.signal('photo_decide', 'keep'), photoRetry: () => queue.signal('photo_decide', 'retry'), photoPick: photo.pick,
    photoAsk: (kind, id) => photo.choose(kind, id), photoAim: (dPitch, dYaw) => { photo.nudge(dPitch, dYaw); },
    interact,
    hubClick: (id) => hubCtrl.hubClick(id, actions.openPanel),
    openPanel(p) {
      const s = ui.get();
      if (p === 'shop' && !s.shopDemo) return;
      if (p === 'vault' && !isVaultEnabled(__APP_ENV__)) return;
      if (s.minigame) { if (p === 'menu') s.minigame.toggleOverlay('menu'); return; }
      if (s.camera) return;                                   // đang cầm máy ảnh: đóng máy trước
      if (p === 'menu' ? (s.fade.on || s.profile || s.a2hsCard || s.feedback || s.thanksLetter != null || s.panel) : (s.fade.on || s.dialogue || s.choice || s.profile || s.notice || s.dayEnd || s.feedback || s.thanksLetter != null || s.photo)) return;
      // Đang dàn cảnh (dắt nhân vật đi, camera khóa khung cutscene): không cho thay model người chơi giữa chừng.
      if (p === 'wardrobe' && s.mode === 'day' && dayCtrl.scene()?.directing()) { dayCtrl.toast('Đợi cảnh này xong rồi hãy thay đồ nhé.'); return; }
      if (s.replayAsk || surveyPendingVisible(s)) return;
      if (p !== 'shop' && p !== 'wardrobe' && p !== 'motion' && ((s.mode === 'day' && p !== 'menu' && p !== 'journal' && p !== 'album') || (s.mode === 'hub' && p === 'journal') || (s.mode !== 'hub' && (p === 'room_decor' || p === 'vault')))) return;
      if (p === 'motion') motionReturn = null;               // mở thẳng từ HUD: Lưu / Hủy là đóng hẳn
      if (p !== 'album') { gallery.close(); ui.set({ albumTab: 'story' }); }
      else albumTour.beforeOpen(s.mode);
      ui.set({ panel: p, mapOpen: false, wipeArmed: false, prompt: null }); promptId = null; hubCtrl.onOpenPanel(p);
      if (p === 'album' && ui.get().albumTab === 'free') void gallery.open();
    },
    motionOpen: () => { if (ui.get().panel === 'menu') { motionReturn = 'menu'; ui.set({ panel: 'motion' }); } },
    motionBack: () => { if (ui.get().panel !== 'motion') return; if (motionReturn) ui.set({ panel: motionReturn }); else actions.closePanel(); },
    motionTrialStart: () => {
      const s = ui.get();
      if (s.panel !== 'motion' || s.motionTrial) return;
      trialPose = s.mode === 'hub' ? (() => { const sc = hubCtrl.scene(); return sc ? { hub: { ...sc.player } } : null; })() : (() => { const sc = dayCtrl.scene(); return sc ? { day: sc.poseSnapshot() } : null; })();
      if (!trialPose) return;
      ui.set({ panel: null, motionTrial: true, prompt: null }); promptId = null;
    },
    motionTrialEnd: () => {
      if (!ui.get().motionTrial) return;
      const p = trialPose; trialPose = null;
      if (p?.day) dayCtrl.scene()?.restorePose(p.day);
      if (p?.hub) hubCtrl.scene()?.teleport(p.hub.x, p.hub.z, p.hub.yaw);
      ui.set({ motionTrial: false, panel: 'motion' });
    },
    closePanel: () => { if (hubCtrl.panelLocked()) return; if (ui.get().panel === 'motion') setDraftMotion(null); gallery.close(); ui.set({ panel: null, wipeArmed: false, boxView: null, albumTab: 'story', albumMessage: null, ...albumTour.closed }); hubCtrl.onClosePanel(); },
    openArtifact: hubCtrl.openArtifact, boxPick: hubCtrl.boxPick, openRulebook: () => hubCtrl.openRulebook(actions.openPanel), albumFlip: hubCtrl.albumFlip, albumRecall: (id) => hubCtrl.albumRecall(id, actions.closePanel), albumSelect: hubCtrl.albumSelect,
    albumPlaceSticker: hubCtrl.albumPlaceSticker, albumMoveSticker: hubCtrl.albumMoveSticker, albumRemoveSticker: hubCtrl.albumRemoveSticker,
    albumSetStyle: hubCtrl.albumSetStyle, albumBuyIap: hubCtrl.albumBuyIap, albumPurchase: hubCtrl.albumPurchase, albumResetIap: hubCtrl.albumResetIap,
    roomSetDecor: hubCtrl.roomSetDecor,
    outfitSet: (outfit, persist) => {
      hubCtrl.outfitSet(outfit, persist);
      if (persist) { dayCtrl.refreshPlayerOutfit(); view.invalidate(); }
    },
    unlockCosmetic: hubCtrl.unlockCosmetic,
    topupWallet: hubCtrl.topupWallet,
    resetCosmeticsDemo: hubCtrl.resetCosmeticsDemo,
    playVaultMinigame: hubCtrl.playVaultMinigame,
    claimDailyQuest: hubCtrl.claimDailyQuest,
    turnBookPage: (delta) => {
      const cur = ui.get().bookPage ?? 0;
      const next = Math.max(0, Math.min(2, cur + delta));
      ui.set({ bookPage: next });
    },
    phoneOpenThread: hubCtrl.phoneOpenThread, phonePick: hubCtrl.phonePick, phoneErase: hubCtrl.phoneErase, phoneSend: hubCtrl.phoneSend, phoneSendCustom: hubCtrl.phoneSendCustom,
    menuRestartDay: () => { photoMode.close(true); dayCtrl.menuRestartDay(); }, menuLeaveDay: dayCtrl.menuLeaveDay, menuSafeSpot: dayCtrl.menuSafeSpot,
    menuWipe: async () => {
      if (!ui.get().wipeArmed) { ui.set({ wipeArmed: true }); return; }
      if (wiping) return;
      wiping = true;
      bus.emit('progress_reset', { source: 'menu' });
      const fresh = await store.wipe(photos);
      // Lưu lượt mới để tài khoản đồng bộ đúng tiến trình khi vào lại game.
      store.persist(fresh);
      location.href = `${location.pathname}?play=1`;
    },
    menuWipeCancel: () => ui.set({ wipeArmed: false }),
    gfxReload: () => {
      bus.emit('save_requested', { reason: 'gfx_reload' });
      location.href = `${location.pathname}?play=1`;
    },
    menuExit: () => {
      // R-P1: bấm Thoát ở bất kỳ đâu → lưu, hiện Form phản hồi (một lần mỗi bản lưu), xong form thì rời game.
      const s = ui.get();
      if (s.feedback || s.thanksLetter != null || s.fade.on) return;
      ui.set({ surveyPending: false });
      if (s.panel) actions.closePanel();
      bus.emit('save_requested', { reason: 'exit' });
      // Đã xong bản thử → phiếu này là 'demo_end' về số liệu (và không hỏi lại nếu đã gửi); chưa xong → phiếu 'exit'.
      const done = save.public_demo_done;
      if (done ? endFeedbackSent(save) : exitFeedbackSent(save)) { sendPage1Answer(); leaveGame(); return; }
      ui.set({ feedback: done ? 'exit_done' : 'exit', surveyOnlyB: !!save.flags[FEEDBACK_PAGE1_FLAG] });
      bus.emit('feedback_shown', { placement: done ? 'demo_end' : 'exit' });
    },
    closeThanksLetter: () => ui.set({ thanksLetter: null }),
    feedbackSubmitted: (full) => {
      const current = ui.get();
      const placement = current.feedback || (current.surveyPending === 'page1' ? 'page1' : current.surveyPending === 'end' ? 'demo_end' : null);
      if (!placement) return;
      // Thư cảm ơn chỉ dành cho khảo sát cuối bản chơi gửi trọn; phiếu lúc thoát / hỏi lại thì không.
      if (full && (placement === 'demo_end' || placement === 'page1')) hubCtrl.grantSurveyRoomTheme();
      const letterPlacement = full && (placement === 'demo_end' || placement === 'page1') ? placement : null;
      if (letterPlacement) bus.emit('thanks_letter_opened', { placement: letterPlacement });
      ui.set({ feedback: false, surveyPending: false, feedbackIntro: null, thanksLetter: letterPlacement });
      // Phiếu sau Trang 1 cũng đặt cờ "thoát": đã hỏi rồi thì không hỏi thêm lúc thoát / quay lại.
      if (placement === 'page1') {
        save.flags[FEEDBACK_PAGE1_FLAG] = true;
        if (!full) dayCtrl.toast('Cảm ơn bạn đã gửi phản hồi!');
      }
      save.flags[placement === 'exit' || placement === 'return' || placement === 'page1' ? FEEDBACK_EXIT_FLAG : FEEDBACK_END_FLAG] = true; bus.emit('save_requested', { reason: 'feedback_sent' });
      bus.emit('feedback_submitted', { feedback_id: crypto.randomUUID() });
      if (placement === 'exit' || placement === 'exit_done') leaveGame();
    },
    feedbackSkip: () => {
      const current = ui.get();
      const placement = current.feedback || (current.surveyPending === 'page1' ? 'page1' : current.surveyPending === 'end' ? 'demo_end' : null);
      if (!placement) return;
      ui.set({ feedback: false, surveyPending: false, feedbackIntro: null });
      bus.emit('feedback_skipped', { placement: placement === 'page1' ? 'page1' : placement === 'exit' || placement === 'return' ? 'exit' : 'demo_end' });
      if (placement === 'exit' || placement === 'exit_done') leaveGame();
    },
    feedbackCancel: () => { if (ui.get().feedback === 'exit' || ui.get().feedback === 'exit_done') ui.set({ feedback: false }); },
    // Phần A xong (sang Phần B hoặc gửi riêng Phần A): không hỏi lại nhận tin ở lần vào phòng sau. Không ghi liên hệ.
    feedbackPartADone: () => { save.flags[CONTACT_DONE_FLAG] = true; bus.emit('save_requested', { reason: 'contact_done' }); },
    // Nhớ gói giá người chơi đã bấm ô thanh toán (chỉ mã gói, gửi kèm liên hệ nếu họ để lại).
    payChoice: (packId) => {
      const pack = TOPUP_PACKS.find((p) => p.id === packId);
      const flag = `measure.pay.${packId}`;
      if (!pack || save.flags[flag] === true) return false;
      save.flags[flag] = true; bus.emit('save_requested', { reason: 'pay_choice' });
      hubCtrl.topupWallet('stamp', pack.stampAmount);
      return true;
    },
    paidPacks: () => PACK_IDS.filter((id) => save.flags[`measure.pay.${id}`] === true),
    toggleChecklist: () => ui.set({ checklistCollapsed: !ui.get().checklistCollapsed }),
    toggleCameraMode: dayCtrl.toggleCameraMode, toggleFreeLook: dayCtrl.toggleFreeLook, stick: (v) => {
      // màn thấp cảm ứng: bảng việc nhỏ đang mở thì tự thu khi người chơi bắt đầu đi (bảng mở còn ẩn tạm bản đồ)
      if (v && ui.get().device === 'touch' && !ui.get().checklistCollapsed && window.matchMedia('(max-height: 500px)').matches) ui.set({ checklistCollapsed: true });
      input.setStick(v);
    },
    skipTutorial: dayCtrl.skipTutorial,
    toggleMap: () => {
      const s = ui.get();
      if (s.mode !== 'day' || s.fade.on || s.profile || s.a2hsCard || s.minigame || s.feedback || s.panel || s.photo || s.dayEnd || s.endPrompt) return;
      ui.set({ mapOpen: !s.mapOpen });
    },
    cameraOpen: openCamera,
    cameraClose: () => photoMode.close(),
    cameraMode: (mode) => photoMode.setMode(mode),
    cameraView: (v) => photoMode.setView(v),
    cameraOption: (patch) => photoMode.setOption(patch),
    cameraFriend: (id) => photoMode.selectFriend(id),
    cameraZoom: (direction) => photoMode.zoom(direction),
    cameraZoomReset: () => photoMode.zoomReset(),
    freePhotoDecorate: (id, patch) => gallery.decorate(id, patch),
    freeStickerPlace: (pageId, kind, x, y) => { gallery.placeSticker(pageId, kind, x, y); },
    freeStickerMove: (pageId, id, x, y) => gallery.moveSticker(pageId, id, x, y),
    freeStickerRemove: (pageId, id) => gallery.removeSticker(pageId, id),
    freeNoteAdd: (pageId) => gallery.addNote(pageId),
    freeNoteUpdate: (pageId, id, patch) => gallery.updateNote(pageId, id, patch),
    freeNoteRemove: (pageId, id) => gallery.removeNote(pageId, id),
    cameraRotate: () => photoMode.rotatePlayer(),
    cameraReplace: () => photoMode.replaceTripod(),
    cameraStrike: () => photoMode.strikePose(),
    cameraHelp: (open) => photoMode.setHelp(open),
    cameraPip: (canvas) => pip.setCanvas(canvas),
    cameraShutter: () => photoMode.shutter(),
    cameraSave: () => { void photoMode.save(); },
    cameraDownload: () => photoMode.download(),
    cameraShare: () => { void photoMode.share(); },
    cameraRetake: () => photoMode.retake(),
    openPhotoAlbum() {
      photoMode.close();
      ui.set({ albumTab: 'free', albumMessage: null });
      actions.openPanel('album');
    },
    albumTab(tab) {
      ui.set({ albumTab: tab, albumMessage: null });
      if (tab === 'free') void gallery.open(); else gallery.close();
      albumTour.onTab(tab);
    },
    albumTourSkip() {
      albumTour.skip();
      if (ui.get().albumTab !== 'story') { ui.set({ albumTab: 'story', albumMessage: null }); gallery.close(); }
    },
    albumPageShown: () => ui.set({ albumPage: null }),
    noteOpen: (id) => ui.set({ noteViewer: id }),
    noteClose: () => ui.set({ noteViewer: null }),
    freePhotoDelete: (id) => { ui.set({ albumMessage: null }); void gallery.remove(id); },
    freePhotoDownload(id, decorated) {
      const p = freePhoto(id, decorated);
      if (!p) return;
      downloadBlob(p.blob, p.name);
      ui.set({ albumMessage: PHOTO_TEXT.downloaded });
    },
    freePhotoShare(id, decorated) {
      const p = freePhoto(id, decorated);
      if (!p) return;
      void sharePhoto(p.blob, p.name).then((r) => ui.set({
        albumMessage: r === 'shared' ? PHOTO_TEXT.shared : r === 'copied' ? PHOTO_TEXT.copied : r === 'unsupported' ? PHOTO_TEXT.share_unsupported : null,
      }));
    },
    buyPhotoSlots() {
      const rule = PHOTO_SLOTS_CONFIG.shop_item;
      if (!photoStorage.hasGrant(rule.source)) {
        if (!hubCtrl.unlockCosmetic(rule.id, 'coin', rule.price)) return false;
        photoStorage.grantSlots(rule.source, rule.slots);
      }
      ui.set({ photoCardOwned: true });
      return true;
    },
  };

  bus.on('day_end_prompt', (e) => ui.set({ endPrompt: { open: e.open_side_quests.length } }));
  /** Đã trả lời sau Trang 1 mà rời game khi chưa chơi hết → ghi đáp án đó vào "thoát giữa chừng" (không hiện câu hỏi). */
  const sendPage1Answer = () => { if (!save.public_demo_done && save.flags[FEEDBACK_PAGE1_FLAG]) sendCarriedExit(); };
  /** Xong Trang 1 (lần đầu) → xin khảo sát. Trang 2–3 không hỏi; sau Trang 4 do phòng 2026 hỏi (hubController). Đã gửi phiếu rồi thì thôi. */
  const askPageSurvey = (dayId: string, replay: boolean) => {
    if (replay || dayId !== idx.releaseDays[0]?.id || endFeedbackSent(save) || exitFeedbackSent(save)) return;
    ui.set({ surveyPending: 'page1', surveyOnlyB: false });
    bus.emit('feedback_shown', { placement: 'page1' });
  };
  bus.on('day_completed', (e) => {
    flow.dispatch('day_completed'); queue.clearTickers(); promptId = null;
    const dayEnd = { title: fmt(idx.days.get(e.day_id)?.title ?? e.day_id), replay: e.is_replay };
    const rec = MEMORY_RECALL_CONFIG.enabled && !e.is_replay ? MEMORY_RECALL_BY_DAY[e.day_id] : undefined;
    if (rec && !save.flags[rec.recallFlag] && dayCtrl.scene()) {
      pendingRecall = { def: rec, dayEnd };
      askPageSurvey(e.day_id, e.is_replay);
      const ds = dayCtrl.scene()!;
      ds.setMemoryBlur(true, rec.targetId);
      dayCtrl.setRecallTarget({ id: rec.targetId, label: rec.promptLabel });
      ui.set({
        memoryBlur: { label: rec.label, hint: fmt(rec.blurHint) },
        objective: rec.objective,
        endPrompt: null,
        canEndDay: false,
        prompt: null,
        photo: null,
      });
      playSfx('sfx_memory_blur');
      dayCtrl.proximity();
      void queue.playLines(rec.blurThought);
      return;
    }
    ui.set({ dayEnd, endPrompt: null, canEndDay: false, prompt: null, photo: null });
    askPageSurvey(e.day_id, e.is_replay);
  });

  function continueKey(): boolean {
    const s = ui.get();
    if (photoMode.active()) return false;
    if ((s.panel && s.panel !== 'box3d' && s.panel !== 'notebook') || s.mapOpen || s.fade.on) return false;
    if (s.dialogue || s.narrator || s.notice) { actions.next(); return true; }
    if (s.dayEnd) { actions.continueDayEnd(); return true; }
    if (s.minigame) return false;
    if (s.photo?.phase === 'countdown') { actions.photoPose(); return true; }
    return false;
  }
  input.onKey((code) => {
    const s = ui.get();
    // Máy ảnh điều khiển bằng nút trên màn hình; C / Esc chỉ là lối tắt đóng. Các phím khác không làm gì phía sau.
    if (photoMode.active()) {
      if (isControl('menu', code)) photoMode.back();
      else if (isControl('film_camera', code)) photoMode.close();
      else if (isControl('pose_now', code)) photoMode.strikePose();
      return true;
    }
    if (code === 'Space' || code === 'Enter') return continueKey();
    if (isControl('film_camera', code)) { openCamera(); return true; }
    if (isControl('map', code) && s.mode === 'day') { actions.toggleMap(); return true; }
    if (isControl('interact', code)) interact();
    else if (/^(Digit|Numpad)[1-9]$/.test(code) && s.choice && !s.panel) { const o = s.choice.options[Number(code.slice(-1)) - 1]; if (o) actions.choose(o.id); }
    else if (/^(Digit|Numpad)[1-9]$/.test(code) && s.photo?.phase === 'pick' && !s.panel) actions.photoPick(Number(code.slice(-1)) - 1);
    else if (isControl('menu', code)) { if (s.motionTrial) actions.motionTrialEnd(); else if (s.mapOpen) ui.set({ mapOpen: false }); else if (s.panel) actions.closePanel(); else actions.openPanel('menu'); }
    else if (isControl('journal', code) && s.mode === 'day') { if (s.panel === 'journal') actions.closePanel(); else actions.openPanel('journal'); }
    else if (isControl('camera_mode', code) && !queue.locked()) dayCtrl.toggleCameraMode();
    else if (isControl('free_look', code) && s.mode === 'day' && !queue.locked()) dayCtrl.toggleFreeLook();
  });
  // Khóa con trỏ chỉ khi đang chơi tự do: lúc chờ qua thoại / lời dẫn, cú bấm đơn là qua thoại, giữ-kéo là xoay.
  input.setLockGuard(() => ui.get().mode === 'day' && !queue.locked() && !ui.get().mapOpen && controlPermissions(ui.get()).interact);
  // Qua thoại bằng cú bấm/chạm đơn trên vùng cảnh (GDD §12): mã lớp đổi mỗi khi câu/lớp UI đổi → nhả sau khi đổi lớp = hủy.
  // Khung đọc: mỗi lần ui.dialogue / ui.narrator đổi đối tượng là một khung mới (kể cả câu giống chữ); khung chọn có nhịp chờ riêng.
  let gateD: unknown = null, gateN: unknown = null, gateC: unknown = null;
  ui.subscribe((st) => {
    if (st.dialogue !== gateD || st.narrator !== gateN) {
      gateD = st.dialogue; gateN = st.narrator;
      if (st.dialogue || st.narrator) readGate.begin(); else readGate.end();
    }
    if (st.choice !== gateC) { gateC = st.choice; if (st.choice) choiceGate.begin(true); else choiceGate.end(); }
  });
  let advanceSeq = 0;
  let advanceLayer: unknown[] = [];
  ui.subscribe((st) => {
    const layer = [st.dialogue, st.narrator, st.panel, st.fade.on, st.choice, st.notice, st.minigame, st.profile, st.mapOpen, st.camera];
    if (layer.some((v, i) => v !== advanceLayer[i])) { advanceLayer = layer; advanceSeq++; }
  });
  input.setAdvanceGate(() => {
    const st = ui.get();
    if (!st.mode || st.mapOpen || st.camera || photoMode.active()) return null;
    return controlPermissions(st).advance ? advanceSeq : null;
  });
  input.onAdvanceTap(() => actions.tapAdvance());
  input.setAimGate(() => { const p = ui.get().photo; return !!p?.challenge && (p.phase === 'ready' || p.phase === 'countdown'); });
  input.onLockChange((isLocked, byUser) => { ui.set({ pointerLocked: isLocked }); if (!isLocked && byUser && ui.get().mode === 'day' && !ui.get().panel) actions.openPanel('menu'); });
  input.onLockError(() => { if (ui.get().mode === 'day') dayCtrl.toast('Trình duyệt không cho khóa chuột — vẫn xoay được bằng cách bấm giữ rồi kéo', 5000); });
  input.setFreeLook(!!save.settings.free_look);
  input.onPointer((kind, x, y) => { if (photoMode.active()) { if (kind === 'click') photoMode.pickFriendAt(x, y); return; } if (!hubCtrl.handlePointer(kind, x, y, interact) && kind === 'click') interact(); });
  // đổi thiết bị giữa chừng: chữ đã dựng sẵn (mục tiêu, gợi ý hộp) có token theo máy → dựng lại để đổi theo
  input.onDeviceChange((d) => { setTextDevice(d); ui.set({ device: d }); if (ui.get().mode) { dayCtrl.refreshHud(); if (ui.get().mode === 'hub') hubCtrl.refreshPanels(); } });
  ui.set({ freeLook: !!save.settings.free_look, camOptions: camOpts, device: input.device, cosmetics: hubCtrl.currentCosmeticsView() });

  // Hỏi lại người bỏ dở khi quay lại: chốt điều kiện NGAY khi mở game (trước khi mốc "lần cuối thấy" bị ghi đè).
  const releasePages = RELEASES[__APP_ENV__].memory_day_ids;
  let returnPending = shouldAskReturn(save, Date.now(), exitFeedbackSent(save), releasePages);
  let wiping = false;
  const touchLastSeen = (persist: boolean) => {
    if (wiping) return;
    save.flags[LAST_SEEN_FLAG] = Date.now();
    if (persist) store.persist(save);
  };
  touchLastSeen(false);
  let lastSeenWritten = Date.now();
  // Chỉ cập nhật trong bộ nhớ (autosave thường lệ mang theo); KHÔNG persist mỗi phút: với tài khoản, persist = đẩy
  // /api/progress → tốn lượt ghi Firestore (Spark 20.000/ngày). Ghi xuống máy khi ẩn tab / đóng tab (bên dưới).
  const tickLastSeen = () => {
    if (!ui.get().mode || ui.get().fade.on || document.visibilityState !== 'visible') return;
    const due = Date.now() - lastSeenWritten >= LAST_SEEN_THROTTLE_MS;
    if (due) { lastSeenWritten = Date.now(); touchLastSeen(false); }
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && ui.get().mode) touchLastSeen(true); });
  window.addEventListener('pagehide', () => { if (ui.get().mode) { sendPage1Answer(); touchLastSeen(true); } });
  const tryAskReturn = () => {
    if (!returnPending) return;
    const s = ui.get();
    if (!s.mode || s.surveyPending || s.feedback || s.narrator || s.titleCard || s.memoryBlur || s.mapOpen || queue.locked()) return;
    returnPending = false;
    save.flags[RETURN_ASKED_FLAG] = true;
    const page = furthestPage(save, releasePages);
    ui.set({ feedback: 'return', feedbackIntro: SURVEY.return_intro.replace('{page}', page > 0 ? `Trang ${page}` : 'Trang 1') });
    bus.emit('save_requested', { reason: 'return_asked' });
    bus.emit('feedback_shown', { placement: 'exit' });
  };
  setInterval(() => { tickLastSeen(); tryAskReturn(); }, 2000);

  const heartbeat = new ActivePlaytime({ now: () => performance.now(), onBeat: (ms) => tracker.track('active_heartbeat', { active_delta_ms: ms, memory_day_id: engine.dayId, step_id: engine.mainStep()?.step.id ?? null }) });
  input.onActivity(() => heartbeat.markInput());
  armAudioUnlock();
  document.addEventListener('visibilitychange', () => heartbeat.setVisible(document.visibilityState === 'visible'));
  setInterval(() => { heartbeat.setPlaying(!ui.get().fade.on && !!ui.get().mode); heartbeat.tick(); }, 5000);

  const moveIntent = () => {
    const f = (input.held('forward') ? 1 : 0) - (input.held('back') ? 1 : 0), s = (input.held('right') ? 1 : 0) - (input.held('left') ? 1 : 0);
    return f || s || !input.stick ? { forward: f, strafe: s, run: input.held('run') } : { forward: input.stick.forward, strafe: input.stick.strafe, run: input.stick.run || input.held('run') };
  };

  mountGameUi(uiEl, ui, actions);
  const fingerOnly = window.matchMedia('(pointer: coarse) and (hover: none)');
  const updateRenderPause = createRenderPause({
    ui: ui.get, touchPrimary: () => fingerOnly.matches, gateShowing: createGateProbe(), setPaused: view.setRenderPaused,
  });
  view.start((dt, t) => {
    updateRenderPause(dt);
    queue.runTickers(dt);
    if (ui.get().minigame) { photoMode.close(); return; }
    dayCtrl.tick(dt, t, moveIntent);
    hubCtrl.tick(dt, t, moveIntent);
    pip.tick(dt);                                            // sau khi cảnh đã đi một bước, trước khi vẽ hình chính
  });
  const shopDemo = isShopDemoEnabled(__APP_ENV__, location.search);
  ui.set({
    // Màn nhỏ (điện thoại dọc/ngang): bảng việc nhỏ thu gọn sẵn cho đỡ che cảnh; người chơi bấm tiêu đề để mở.
    checklistCollapsed: window.matchMedia('(max-width: 600px), (max-height: 500px)').matches,
    ready: true,
    a2hsAvailable: a2hsApplicable(),
    shopDemo,
    photoCardOwned: photoStorage.hasGrant(PHOTO_SLOTS_CONFIG.shop_item.source),
    placeholderBanner: idx.releaseDays.some((d) => d.main_chain.some((q) => idx.quests.get(q)?.ownership_label === 'AI_PROPOSED')),
  });

  void (async () => {
    // Người đã đồng ý ở landing nhưng chưa chọn cách chơi: hỏi tài khoản hay bỏ qua TRƯỚC khi nhập tên. Chọn xong mới tính bước 'enter'.
    if (!review && !readIdentity() && validConsent()) { countSignupOpen(); ui.set({ accountGate: true }); await queue.wait('gate'); }
    // Người mới trên iPhone/iPad: giới thiệu web app TRƯỚC khi nhập tên (bản trên Màn hình chính có bộ nhớ riêng).
    if (!save.profile_done && a2hsApplicable() && !a2hsDismissed()) { ui.set({ a2hsCard: 'start' }); await queue.wait('a2hs'); }
    else if (!save.profile_done) await offerInAppCard();          // trình duyệt nhúng trong Messenger/Zalo…: cũng hỏi trước khi có tiến trình
    // Vào lại bằng save đã có người chơi: hỏi một lần mỗi phiên tab có muốn chơi lại không. Khách mới không bị hỏi.
    const askedKey = `vku.replay_asked${suffix}`;
    let asked = false;
    try { asked = sessionStorage.getItem(askedKey) === '1'; sessionStorage.setItem(askedKey, '1'); } catch { /* bị chặn: cứ hỏi */ }
    if (!review && !asked && save.profile_done) {
      ui.set({ replayAsk: readIdentity()?.mode === 'account' ? 'account' : 'guest', fade: { on: false, label: '' } });
      await queue.wait('replay');
      ui.set({ fade: { on: true, label: '' } });
    }
    const where = engine.resume();
    tracker.track('game_ready', { load_ms: Math.round(performance.now() - t0) });
    measure.step('enter');
    if (where === 'day' && save.current.memory_day_id) {
      bus.emit('game_resumed', { memory_day_id: save.current.memory_day_id, step_id: save.current.step_id });
      flow.dispatch('boot_resume_day'); await goDay(save.current.memory_day_id, engine.isReplay, true);
    } else {
      if (introDone()) bus.emit('game_resumed', { memory_day_id: null, step_id: null });
      flow.dispatch(introDone() ? 'boot_idle' : 'boot_new'); await goHub();
    }
  })();

  return {
    idx, save, bus, engine, album, hub, flow, ui, actions, view, photos, tracker, store, input,
    reviewSkip: review ? async (id, option) => {
      const ref = engine.mainStep();
      if (!ref || ref.step.id !== id) return;
      const step = ref.step;
      const state = ui.get();
      if (state.dialogue || state.narrator || state.choice || state.fade.on) return;
      if (step.kind === 'minigame' && state.minigame) {
        if (step.choice && (!option || !engine.recordMinigameChoice(id, option))) return;
        if (step.choice && option) {
          const picked = step.choice.options.find(o => o.id === option)!;
          writeMgData(save, step.game, 'choice', option);
          if (step.game === 'mg_fold_boat') {
            writeMgData(save, step.game, 'wish', option);
            writeMgData(save, step.game, 'wish_text', picked.text);
          }
        }
        state.minigame.dispose();
        queue.signal('minigame', 'skip');
      } else if (step.kind === 'photo' && (state.photo || state.camera?.story)) {
        photoMode.close(true);
        queue.cancelAll(id);
        album.grant(step.album_entry_id);   // không vẽ ảnh giả: Album lấy ảnh cảnh thật máy tự chụp lúc xong bước (`auto:`)
        void queue.enqueue(async () => {
          if (step.after_lines && !(await queue.playLines(step.after_lines))) return;
          if (step.stage?.length) await queue.hooks.stage(step, 'end');
          if (await queue.hooks.after(step, () => engine.mainStep()?.step.id === id)) engine.complete(id);
          await queue.drain();
        });
      } else if (['goto','follow','late_return','collect','place','talk','interact'].includes(step.kind)) {
        dayCtrl.reviewAdvance(step);
      }
    } : undefined,
    day: dayCtrl.dayHandle, hubPoint: (id) => hubCtrl.hubPoint(container, id), hubView: hubCtrl.hubView,
    hubTeleport: hubCtrl.hubTeleport, hubPick: (px, py) => hubCtrl.hubPick(container, px, py),
    discovery: () => dayCtrl.discovery.debug(),
    openingPhase: dayCtrl.openingPhase,
  };
}

export type { UiState };
