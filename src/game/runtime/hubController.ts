/**
 * Điều khiển phòng 2026 (Hub): cảnh 3D phòng trọ, Hộp Kỷ Vật, Album, Điện thoại,
 * chuỗi Present-day Event (`hubSettle`/`presentPde`) và tương tác gần/chuột ở Hub.
 */
import { purchaseAlbum, type BuyTarget, type PurchaseResult } from '../../ui/game/panels/albumShopStatus';
import { DEFAULT_OUTFIT, DEFAULT_ROOM_DECOR, ROOM_THEMES, type OutfitStyle, type RoomDecorStyle } from '../../config/cosmetics';
import { HUB_CONFIG } from '../../config/hub';
import { SHOP_DEMO_CONFIG } from '../../config/shopDemo';
import { getVaultStats, isMinigameUnlocked, MINIGAME_VAULT_ITEMS } from '../../config/minigameVault';
import { HUB_ARTIFACT_DESCRIPTIONS, HUB_ARTIFACT_LOCKED_LINES, HUB_BOX_HINTS, HUB_BOX_LINES, HUB_DECOR } from '../../config/hubRoom';
import { readIdentity } from '../../account/identity';
import type { ContentIndex } from '../../content/indexContent';
import type { AlbumEntry, DialogueLine } from '../../content/types';
import type { EventBus } from '../../core/eventBus';
import { recordMg, type MinigameDifficulty, type SaveState } from '../../core/save';
import type { AlbumModel } from '../../systems/album';
import { albumMarkerVisible } from '../../systems/albumTour';
import { BOX_QUEST_ID, INTRO_BEAT_OF_LINE, INTRO_CUTSCENE_STEP, INTRO_SHOT_OF_BEAT, MEMORY_BOX_ID, NOTEBOOK_ID, NOTEBOOK_LINES, NOTEBOOK_READ_FLAG, PAPER_READING_TEXT, enteredAnyMemory, enteredPage1, notebookRead } from '../../systems/hubIntro';
import type { PhotoModeController } from './photoModeController';
import { claimDailyQuest as claimDailyQuestReward, countClaimableDailyQuests, ensureDailyQuests, recordDailyQuestProgress } from '../../systems/dailyQuests';
import type { PlayerProfile } from '../../systems/dialogue';
import type { GameFlow } from '../../systems/gameFlow';
import type { HubModel, PdePresentation } from '../../systems/hub';
import type { QuestEngine } from '../../systems/questEngine';
import type { UiState, UiStore } from '../../ui/game/store';
import type { GameInput } from '../input';
import { MinigameHost } from '../minigames/host';
import { nextVaultRunKey, settleVaultRound } from '../../systems/rewards';
import { getMinigame } from '../minigames/registry';
import { buildHubScene, HUB_CHAIR_ID, type BoxItemView, type HubScene } from '../scenes/hubScene';
import type { GameView } from '../view';
import type { PhotoRunner } from './photoRunner';
import type { PresentationQueue } from './presentationQueue';
import { controlPermissions, createControlSync } from './controlGate';

/** Cờ CŨ (file lưu trước kỳ đo): đã gửi Form phản hồi ở đâu đó. Vẫn đọc được, không còn ghi. */
export const FEEDBACK_SENT_FLAG = 'hub.feedback_sent';
/** Hai cờ tách riêng: gửi khi thoát giữa chừng KHÔNG chặn khảo sát sau màn 4 (hỏi lại đúng một lần). */
export const FEEDBACK_EXIT_FLAG = 'hub.feedback_exit_sent';
export const FEEDBACK_END_FLAG = 'hub.feedback_end_sent';
export const FEEDBACK_PAGE1_FLAG = 'hub.feedback_page1_sent';
/** Đã gửi hoặc bỏ qua bảng nhận tin ở ô lưu này. */
export const CONTACT_DONE_FLAG = 'hub.contact_done';
/** Phiếu 'demo_end' đã gửi? Cờ cũ chỉ tính khi màn kết đã hiện (cờ cũ không phân biệt nơi gửi). */
export const endFeedbackSent = (save: SaveState): boolean => !!save.flags[FEEDBACK_END_FLAG] || (!!save.flags[FEEDBACK_SENT_FLAG] && !!save.flags['hub.demo_end_seen']);
export const exitFeedbackSent = (save: SaveState): boolean => !!save.flags[FEEDBACK_EXIT_FLAG] || !!save.flags[FEEDBACK_SENT_FLAG];
import { albumView, boxView, phoneView, rulebookView } from './uiAdapters';

export interface HubControllerDeps {
  idx: ContentIndex;
  save: SaveState;
  bus: EventBus;
  engine: QuestEngine;
  album: AlbumModel;
  hub: HubModel;
  flow: GameFlow;
  ui: UiStore;
  input: GameInput;
  view: GameView;
  queue: PresentationQueue;
  photo: PhotoRunner;
  introId: string;
  introDone: () => boolean;
  profile: () => PlayerProfile;
  fmt: (text: string) => string;
  setPrompt: (id: string | null, prompt: UiState['prompt']) => void;
  setCursor: (cursor: string) => void;
  refreshHud: () => void;
  goDay: (dayId: string, replay: boolean, resume: boolean) => Promise<void>;
  /** Máy ảnh tự do (tạo sau controller này nên lấy qua hàm). */
  photoMode: () => PhotoModeController;
}

export function createHubController(deps: HubControllerDeps) {
  const {
    idx, save, bus, engine, album, hub, flow, ui, input, view, queue, photo,
    introId, introDone, profile, fmt, setPrompt, setCursor, refreshHud, goDay,
  } = deps;

  let hubScene: HubScene | null = null;
  const flipped = new Set<string>();
  let phoneThread: string | null = null;
  let phoneDraft: string | null = null;
  // phòng 2026: con trỏ chuột (nhìn theo), vật dưới con trỏ trong tầm với, đang trình diễn một món trong hộp,
  // đã nói câu "mở hộp" trong lượt về phòng này chưa
  let hubCursor: { x: number; y: number } | null = null;
  let hubMouseHover: string | null = null;
  let boxBusy = false;
  let boxLinesSaid = false;
  let rulebookOpenRequest = false;
  /** Quest 1: chuỗi đọc sổ đang chạy / Quest 2: chuỗi đọc mẩu giấy tới lúc chuyển cảnh (khóa đóng bảng, chặn bấm chồng). */
  let notebookRun = false;
  let paperRun = false;
  let boxStorySaid = false;
  let introDirecting = false;
  /** Quyền điều khiển → `UiState.controls` (HUD) + buông phím/nút tròn đang giữ khi đổi lớp. */
  const syncControls = createControlSync(ui, input);

  const firstArtifactId = () => idx.artifactOfDay(idx.releaseDays[0]?.id ?? '')?.id ?? null;
  /** Lần đầu = kỷ vật của Trang đầu tiên đang sáng (chưa chơi Trang 1): chỉ món đó bấm được. */
  const boxFirstTime = () => { const id = firstArtifactId(); return !!id && hub.canOpen(id) === 'first'; };

  /** Các món đang nằm trong hộp: kỷ vật chưa lên kệ (theo thứ tự Trang) + đồ linh tinh. */
  function boxItems(): (BoxItemView & { clickable: boolean; name: string; desc: string; icon?: string })[] {
    const arts = hub.compartments().filter((c) => c.open).flatMap((c) => c.artifacts)
      .filter((x) => x.state === 'glowing' || x.state === 'dim')
      .map(({ artifact, state }) => {
        const meta = HUB_ARTIFACT_DESCRIPTIONS[artifact.id] ?? {
          desc: state === 'glowing' ? 'Kỷ vật đang sáng · Bấm để quay về quá khứ' : 'Kỷ vật chưa mở · Cần nhớ lại các trang trước',
          icon: state === 'glowing' ? '✨' : '📦',
        };
        return {
          id: artifact.id,
          kind: 'artifact' as const,
          shape: artifact.shape ?? 'box',
          name: fmt(artifact.name),
          desc: meta.desc,
          icon: meta.icon ?? (state === 'glowing' ? '✨' : '📦'),
          state: state === 'glowing' ? 'glow' as const : 'dim' as const,
          clickable: true, // Mọi vật trong hộp đều có thể tương tác xem chú thích và độc thoại
        };
      });
    const decor = HUB_DECOR.map((d) => ({
      id: d.id,
      kind: 'decor' as const,
      shape: d.shape,
      name: d.name,
      desc: d.desc,
      icon: d.shape === 'pencil_case' ? '✏️' : d.shape === 'eraser' ? '🧼' : d.shape === 'ruler' ? '📐' : d.shape === 'scarf' ? '🧣' : d.shape === 'notebooks' ? '📓' : '📷',
      state: 'normal' as const,
      clickable: true,
    }));
    // Chưa đọc sổ: ngăn kỷ vật còn đóng nhưng thùng vẫn cho xem — mẩu giấy hiện mờ, chưa chọn được (GDD §3, ca 02).
    const first = introDone() ? null : idx.artifactOfDay(idx.releaseDays[0]?.id ?? '');
    const paper = first ? [{
      id: first.id, kind: 'artifact' as const, shape: first.shape ?? 'paper', name: fmt(first.name),
      desc: 'Mẩu giấy gấp tư · Chưa nhớ ra điều gì', icon: '📜', state: 'dim' as const, clickable: true,
    }] : [];
    return [...paper, ...arts, ...decor];
  }

  /** Marker theo quest hiện tại: chỉ đích của việc đang chờ mới có kim cương vàng (GDD §3–4). */
  const notebookMarker = () => save.profile_done && !introDirecting && ui.get().panel !== 'notebook' && engine.peek('interact', NOTEBOOK_ID);
  const boxMarker = () => !introDirecting && ui.get().panel !== 'box3d' && engine.peek('interact', MEMORY_BOX_ID);
  const boxHintText = (first: boolean) => fmt(!introDone() ? HUB_BOX_HINTS.view : first ? HUB_BOX_HINTS.first : HUB_BOX_HINTS.normal);
  const syncMarkers = () => { hubScene?.setBoxHint(boxMarker()); hubScene?.setNotebookHint(notebookMarker()); };

  function refreshBox() {
    if (ui.get().panel !== 'box3d') return;
    const first = boxFirstTime();
    ui.set({
      boxView: {
        hint: boxHintText(first),
        reading: ui.get().boxView?.reading ?? null,
        hover: ui.get().boxView?.hover ?? null,
        hoverDesc: ui.get().boxView?.hoverDesc ?? null,
        hoverIcon: ui.get().boxView?.hoverIcon ?? null,
        first,
        hasRulebook: rulebookView({ save, fmt }).unlocked,
      },
    });
  }

  function ensureWallet() {
    return (save.wallet ??= {
      coin: SHOP_DEMO_CONFIG.demo_wallet.coin,
      stamp: SHOP_DEMO_CONFIG.demo_wallet.stamp,
    });
  }

  function currentCosmeticsView() {
    const w = ensureWallet();
    const prog = album.progress();
    return {
      roomDecor: save.room_decor ?? { ...DEFAULT_ROOM_DECOR },
      outfit: save.player_outfit ?? { ...DEFAULT_OUTFIT },
      unlockedIds: [...(save.unlocked_cosmetics ?? [])],
      pagesRestored: prog.pages_restored,
      gender: save.appearance.gender,
      wallet: { coin: w.coin, stamp: w.stamp },
    };
  }

  function currentVaultView() {
    const w = ensureWallet();
    const dq = ensureDailyQuests(save);
    return {
      games: MINIGAME_VAULT_ITEMS.map((m) => {
        const st = getVaultStats(save, m.id);
        return {
          id: m.id,
          title: m.title,
          icon: m.icon,
          description: m.description,
          unlockHint: m.unlockHint,
          unlocked: isMinigameUnlocked(save, m.id),
          supportsNpc: !!m.supportsNpc,
          supportsDifficulty: !!m.supportsDifficulty,
          defaultOpponentId: m.defaultOpponentId ?? null,
          plays: st.plays,
          wins: st.wins,
          bestScore: st.bestScore,
        };
      }),
      dailyQuests: dq.quests.map((q) => ({ ...q })),
      claimableCount: countClaimableDailyQuests(save),
      wallet: { coin: w.coin, stamp: w.stamp },
    };
  }

  function refreshHubScene() {
    if (!hubScene) return;
    hubScene.setLighting(hub.lightingPreset());
    hubScene.setShelf(hub.shelf());
    hubScene.setBoxItems(boxItems());
    syncMarkers();
    hubScene.setAlbumHint(albumMarkerVisible(save));
    hubScene.setRoomDecor(save.room_decor ?? DEFAULT_ROOM_DECOR);
  }

  /** Nói vài câu khi đang nhìn vào hộp (không chuyển cảnh). */
  async function sayBox(lines: DialogueLine[]): Promise<boolean> {
    boxBusy = true;
    try { return await queue.playLines(lines); } finally { boxBusy = false; }
  }

  /** Trang đã chơi xong, đang đứng ở phòng 2026 → được "Nhớ lại". */
  const recallDay = (pageId: string) => {
    const day = idx.dayOfPage(pageId);
    return day && ui.get().mode === 'hub' && save.days[day.id]?.state === 'completed' ? day : null;
  };

  function currentAlbumView() {
    const view = albumView({
      idx,
      album,
      photoUrls: photo.photoUrls,
      flipped,
      placedStickers: save.album_stickers,
      albumStyle: save.album_style,
      iapPacks: [...(save.album_iap_packs ?? []), ...(save.album_iap_items ?? [])],
      fmt,
    });
    return { ...view, pages: view.pages.map((p) => ({ ...p, canRecall: !!recallDay(p.page_id) })) };
  }

  function currentPhoneView() {
    return phoneView({ idx, hub, engine, phoneThread, phoneDraft, profile: profile(), fmt });
  }

  function loadAlbumPhotos() {
    const todo = new Map<string, AlbumEntry>();
    for (const p of album.pages()) for (const { entry, owned } of p.entries) {
      if (!owned || photo.photoUrls.has(entry.id) || (entry.slot_type !== 'main_photo' && entry.slot_type !== 'free_photo')) continue;
      todo.set(entry.id, entry);
    }
    // Ô bìa (đã kiểm owned + ô ảnh trong coverEntryId) có thể không nằm trên trang nào của bản phát hành.
    const coverId = album.coverEntryId(), cover = coverId ? idx.entries.get(coverId) : undefined;
    if (cover && !photo.photoUrls.has(cover.id)) todo.set(cover.id, cover);
    // Trong Ngày ký ức không dựng thêm một cảnh 3D chỉ để chụp lại ảnh đã mất.
    const rebuild = ui.get().mode === 'hub';
    for (const entry of todo.values()) void photo.photoUrl(entry, { rebuild }).then(() => { if (ui.get().panel === 'album') ui.set({ album: currentAlbumView() }); });
  }

  function refreshPanels() {
    const p = ui.get().panel;
    if (p === 'box') ui.set({ box: boxView({ hub, save, fmt, rulebookOpen: rulebookOpenRequest }) });
    if (p === 'box3d') { refreshBox(); hubScene?.setBoxItems(boxItems()); }
    if (p === 'album') { ui.set({ album: currentAlbumView(), cosmetics: currentCosmeticsView() }); loadAlbumPhotos(); }
    if (p === 'phone') ui.set({ phone: currentPhoneView() });
    if (p === 'room_decor' || p === 'wardrobe' || p === 'shop') {
      ui.set({ cosmetics: currentCosmeticsView() });
    }
    if (p === 'vault') {
      ui.set({ vault: currentVaultView(), cosmetics: currentCosmeticsView() });
    }
  }

  function presentPde(p: PdePresentation): Promise<boolean> {
    switch (p.kind) {
      case 'album_restore': return queue.notice('Album', `Trang "${fmt(idx.dayOfPage(p.page_id)?.title ?? p.page_id)}" hiện rõ trở lại.`, 'album_restore');
      case 'shelf': return queue.notice('Kệ', `${fmt(idx.artifacts.get(p.artifact_id)?.name ?? p.artifact_id)} được đặt lên kệ.`);
      case 'fragment': return (async () => (await queue.notice('Hộp Kỷ Vật', 'Một mảnh ký ức mới hiện ra trong Hộp.')) && queue.playLines(p.recall))();
      case 'contact': return queue.notice('Điện thoại', fmt(idx.quests.get(p.quest_id)?.title ?? 'Có một việc mới ở điện thoại.'));
      case 'reply': return queue.notice('Điện thoại', 'Có tin nhắn mới.');
    }
  }

  /** Sau màn kết: mở trực tiếp khảo sát cuối game nếu phiếu chưa gửi. */
  function showDemoEndForms() {
    if (endFeedbackSent(save)) return;
    ui.set({ surveyPending: 'end', surveyOnlyB: !!save.flags[FEEDBACK_PAGE1_FLAG] });
    bus.emit('feedback_shown', { placement: 'demo_end' });
  }

  /** Việc ở Hub sau mỗi thay đổi: trình diễn bước đang chờ → chạy Present-day Event → màn kết bản thử (nếu tới). */
  async function hubSettle(): Promise<void> {
    if (engine.context?.kind !== 'hub') return;
    const ep = queue.getEpoch();
    for (let i = 0; i < 6; i++) {
      await queue.drain();
      if (ep !== queue.getEpoch()) return;
      if (introDirecting && save.profile_done) endIntroDirection();
      if (flow.state === 'hub_intro' && introDone()) flow.dispatch('intro_done');
      hub.refresh();
      const shown = hub.runPdes();
      if (!shown.length) break;
      refreshHubScene();
      for (const p of shown) { if (!(await presentPde(p)) || ep !== queue.getEpoch()) return; }
    }
    refreshHubScene(); refreshPanels(); refreshHud();
    if (save.public_demo_done && !save.flags['hub.demo_end_seen']) {
      // Hoàn thành đã được ghi (public_demo_completed) TRƯỚC khi màn kết và form hiện ra.
      ui.set({ panel: null });
      if (!(await queue.playLines(idx.pack.hub.demo_end_lines)) || ep !== queue.getEpoch()) return;
      save.flags['hub.demo_end_seen'] = true;
      bus.emit('save_requested', { reason: 'demo_end_seen' });
      showDemoEndForms();
    } else if (save.public_demo_done && readIdentity()?.mode === 'account' && !save.flags[CONTACT_DONE_FLAG] && !ui.get().feedback && !ui.get().surveyPending) {
      // Tải lại trang lúc Phần A chưa xong (chưa gửi, chưa bỏ qua): lần vào phòng sau hiện lại.
      ui.set({ panel: null });
      showDemoEndForms();
    }
  }

  function mount() {
    const first = !save.quests[introId];
    engine.enterHub();
    hub.refresh();
    input.setLookMode('drag');                           // phòng 2026: nhìn theo con trỏ (không kéo, không khóa chuột)
    hubCursor = null; hubMouseHover = null; boxBusy = false; boxLinesSaid = false;
    notebookRun = false; paperRun = false; boxStorySaid = false; introDirecting = false;
    migrateOldSaveIntro();
    hubScene = buildHubScene(idx.pack.hub, HUB_CONFIG, { start: enteredAnyMemory(save) ? 'room' : 'desk' });
    refreshHubScene();
    view.setScene(hubScene.scene, hubScene.camera);
    ui.set({ mode: 'hub', inReplay: false, canEndDay: false, panel: null, dayEnd: null, dayStay: false, fade: { on: false, label: '' }, cosmetics: currentCosmeticsView() });
    bus.emit('hub_entered', { first });
    bus.emit('hub_opened', { page_id: null }); // một lần mỗi lần vào phòng 2026 (mount chỉ gọi từ goHub/khởi động)
    if (!save.profile_done && engine.activeSteps().some((r) => r.step.id === INTRO_CUTSCENE_STEP)) {
      // GDD §2: khóa điều khiển từ lúc bắt đầu fade tới khi xác nhận tên; màn tối dần sáng ở nhịp 1.
      introDirecting = true;
      ui.set({ fade: { on: true, label: '' }, stageControl: { move: false, look: false } });
      syncMarkers();
    }
    if (flow.state === 'to_hub') flow.dispatch('scene_ready');
    void queue.enqueue(hubSettle);
  }

  /** Camera từng nhịp cutscene mở đầu (presentationQueue báo trước mỗi dòng). */
  function onIntroLine(step: { id: string }, i: number) {
    if (step.id !== INTRO_CUTSCENE_STEP || !hubScene) return;
    const beat = INTRO_BEAT_OF_LINE[i] ?? 5;
    hubScene.setShot(INTRO_SHOT_OF_BEAT[beat] ?? null);
    if (beat === 1 && ui.get().fade.on) ui.set({ fade: { on: false, label: '' } });
  }
  /** Sau khi xác nhận hồ sơ: camera về góc chơi HUB, hiện marker sổ đỏ, trả quyền điều khiển. */
  function endIntroDirection() {
    introDirecting = false;
    hubScene?.setShot(null);
    // Hết phần mở đầu, người chơi bắt đầu được đi lại → mở luôn "Chuyển động & camera" cho chọn.
    ui.set({ stageControl: null, panel: 'motion', prompt: null });
    syncMarkers();
  }

  /**
   * Save cũ (GDD §14): quest nhập môn đã xong hoặc đã vào Trang 1 → coi như đã đọc sổ, bỏ cutscene/quest HUB, không chặn.
   * Chỉ đóng các bước còn treo của nhánh nhập môn; đã vào Trang 1 thì đóng cả quest tìm kỷ vật.
   */
  function migrateOldSaveIntro() {
    if (!notebookRead(save, introId)) return;
    const read = !!save.flags[NOTEBOOK_READ_FLAG];
    if (!read) { save.flags[NOTEBOOK_READ_FLAG] = true; bus.emit('save_requested', { reason: 'hub_intro_migrate' }); }
    if (!introDone()) {
      engine.complete(INTRO_CUTSCENE_STEP);
      engine.trigger('interact', NOTEBOOK_ID);
    }
    if (enteredPage1(save) && engine.questState(BOX_QUEST_ID) === 'active') {
      engine.trigger('interact', MEMORY_BOX_ID);
      engine.complete(`${BOX_QUEST_ID}.s02`);
    }
    hub.refresh();
  }

  function dispose() {
    setCursor('');
    hubScene?.dispose();
    hubScene = null;
  }

  const hubLabel = (id: string | null) => {
    if (!id) return null;
    if (id === 'itr.hub.lamp') return hubScene?.lampOn ? 'Tắt đèn bàn' : 'Bật đèn bàn';
    if (id === 'itr.hub.bed') return hubScene?.sittingAt === 'bed' ? 'Đứng dậy khỏi giường' : 'Nằm / Ngồi lên giường nghỉ';
    if (id === HUB_CHAIR_ID) return 'Ngồi vào bàn học';
    if (id === 'itr.hub.book') return 'Mở tập hồ sơ báo cáo tài chính (Q4/2026)';
    return idx.pack.hub.interactables.find((i) => i.id === id)?.label ?? null;
  };

  /** Mỗi khung hình: vật trong tầm với + đang nhìn về phía nó → gợi ý "E"; vật dưới con trỏ (trong tầm) được ưu tiên. */
  function hubProximity() {
    if (!hubScene || engine.context?.kind !== 'hub' || ui.get().panel === 'box3d') return;
    const id = queue.locked() ? null : hubMouseHover ?? hubScene.nearest();
    hubScene.setHover(id);
    const label = hubLabel(id);
    setPrompt(id, label ? { key: 'E', text: label } : null);
  }

  function hubClick(id: string, openPanel: (p: NonNullable<UiState['panel']>) => void) {
    if (queue.locked() || engine.context?.kind !== 'hub') return;
    if (notebookRun || paperRun) return;
    // Sổ đỏ và thùng có chuỗi riêng (hubIntro): quest chỉ được báo xong ở cuối chuỗi, không phải ngay lúc bấm.
    const r = id === NOTEBOOK_ID || id === MEMORY_BOX_ID ? null : engine.trigger('interact', id);
    if (r) { hub.refresh(); void queue.enqueue(hubSettle); }
    if (id === NOTEBOOK_ID) { openNotebook(openPanel); return; }
    if (id === 'itr.hub.phone') { openPanel('phone'); return; }
    if (id === 'itr.hub.lamp') {
      const on = hubScene?.toggleLamp() ?? true;
      ui.set({ lampOn: on });
      void queue.enqueue(async () => {
        await queue.playLines([
          on
            ? { speaker: 'player', text: 'Ánh đèn bàn vàng ấm áp… Cảm giác như lúc còn thức khuya ôn bài thi ngày xưa.' }
            : { speaker: 'player', text: 'Tắt bớt đèn cho dịu mắt một chút.' },
        ]);
      });
      return;
    }
    if (id === HUB_CHAIR_ID) {
      hubScene?.sitAtDesk();
      ui.set({ hubSitting: true });
      return;
    }
    if (id === 'itr.hub.bed') {
      const sitting = hubScene?.toggleSitting() ?? false;
      ui.set({ hubSitting: sitting });
      if (sitting) {
        void queue.enqueue(async () => {
          await queue.playLines([
            { speaker: 'narrator', text: 'Bạn ngồi tựa vào mép giường. Không gian căn phòng trọ nhỏ bỗng trở nên thật yên ả.' },
            { speaker: 'player', text: 'Nằm nghỉ một lát… Nhớ lại hồi cấp hai, phòng ngủ ở nhà lúc nào cũng bừa bộn sách vở.' },
          ]);
        });
      } else {
        ui.set({ toast: 'Đã đứng dậy khỏi giường' });
      }
      return;
    }
    if (id === 'itr.hub.book') {
      sayBox([
        { speaker: 'player', text: 'Tập hồ sơ tài chính năm 2026... Số liệu, KPI, deadline ngập đầu.' },
      ]);
      ui.set({ bookPage: 0 });
      openPanel('book');
      return;
    }
    if (id === MEMORY_BOX_ID) { openPanel('box3d'); return; }
    if (!introDone()) return;
    if (id === 'itr.hub.shelf') openPanel('box');           // kệ: danh sách kỷ vật đã xong, xem lại ký ức
    else if (id === 'itr.hub.rulebook' && !r) { rulebookOpenRequest = true; openPanel('box'); }
  }


  /** Quest 1 (GDD §3): bấm sổ đỏ → 3 lượt; đọc xong mới đóng sổ, báo quest, chuyển marker sang thùng. Đọc rồi thì chỉ xem lại. */
  function openNotebook(openPanel: (p: NonNullable<UiState['panel']>) => void) {
    if (!engine.peek('interact', NOTEBOOK_ID)) { openPanel('album'); return; }   // sổ đỏ = Album: đọc rồi thì mở Album thường
    notebookRun = true;
    ui.set({ prompt: null });
    syncMarkers();
    void queue.enqueue(async () => {
      let done = false;
      try {
        hubScene?.setShot('notebook');
        if (!(await queue.playLines([NOTEBOOK_LINES[0]]))) return;
        // Lượt 2: sổ đỏ mở ra là giao diện Album (chủ dự án chốt 10/12), các khung ảnh còn trống/mờ.
        ui.set({ panel: 'notebook', notebook: { stage: 'frames' }, album: currentAlbumView(), cosmetics: currentCosmeticsView(), prompt: null });
        hubScene?.setShot(null);
        if (!(await queue.playLines([NOTEBOOK_LINES[1]]))) return;
        if (!(await queue.playLines([NOTEBOOK_LINES[2]]))) return;
        done = true;
      } finally {
        notebookRun = false;
        hubScene?.setShot(null);
        if (ui.get().panel === 'notebook') ui.set({ panel: null, notebook: null });
        if (done && engine.context?.kind === 'hub') {
          save.flags[NOTEBOOK_READ_FLAG] = true;
          engine.trigger('interact', NOTEBOOK_ID);
          bus.emit('save_requested', { reason: 'notebook_read' });
          hub.refresh();
          refreshHubScene();
          void queue.enqueue(hubSettle);
        } else syncMarkers();
      }
    });
  }

  /** Bảng đang chạy chuỗi bắt buộc (đọc sổ / đọc mẩu giấy) thì chưa cho đóng. */
  const panelLocked = () => (notebookRun && ui.get().panel === 'notebook') || (paperRun && ui.get().panel === 'box3d');

  function interact(openPanel: (p: NonNullable<UiState['panel']>) => void) {
    if (queue.locked() || !hubScene) return;
    if (!controlPermissions(ui.get(), { seated: hubScene.isSitting }).interact) return;   // lời dẫn đang chờ: tương tác chờ câu cuối
    const id = hubMouseHover ?? hubScene.nearest();
    if (id) hubClick(id, openPanel);
  }

  function openArtifact(id: string) {
    if (flow.state !== 'hub_idle') return;
    const r = hub.openArtifact(id);
    if (!r) return;
    flow.dispatch('open_day');
    void goDay(r.day_id, r.replay, false);
  }

  function albumRecall(pageId: string, closePanel: () => void) {
    const s = ui.get();
    const day = recallDay(pageId);
    if (!day || s.panel !== 'album' || s.dialogue || s.notice || s.choice || s.fade.on || flow.state !== 'hub_idle') return;
    closePanel();
    flow.dispatch('open_day');
    void goDay(day.id, true, false);
  }

  function boxPick(id: string) {
    const s = ui.get();
    if (s.panel !== 'box3d' || s.dialogue || s.notice || s.choice || s.fade.on || boxBusy) return;
    const item = boxItems().find((x) => x.id === id);
    if (!item) return;
    if (item.kind === 'decor') {
      const d = HUB_DECOR.find((x) => x.id === id);
      if (d) void queue.enqueue(async () => { await sayBox(d.lines); });
      return;
    }
    if (!hub.canOpen(id)) {
      const lockedLines = HUB_ARTIFACT_LOCKED_LINES[id] ?? HUB_BOX_LINES.locked;
      void queue.enqueue(async () => { await sayBox(lockedLines); });
      return;
    }
    if (flow.state !== 'hub_idle') return;
    if (hub.canOpen(id) === 'first' && engine.peek('interact', MEMORY_BOX_ID)) { pickPaper(id); return; }
    // Kỷ vật đang sáng: Player nói câu móc (hook_2026) rồi về quá khứ — cùng một đường với trước đây (hub.openArtifact → goDay).
    const art = idx.artifacts.get(id);
    const introLines = idx.quests.get(introId)?.steps.flatMap((st) => (st.kind === 'cutscene' ? st.lines.map((l) => l.text) : [])) ?? [];
    const hook = art?.hook_2026 && !introLines.includes(art.hook_2026) ? [{ speaker: 'player', text: art.hook_2026 }] : [];
    boxBusy = true;
    void queue.enqueue(async () => {
      const ok = await sayBox(hook);
      boxBusy = true;
      if (!ok || engine.context?.kind !== 'hub') { boxBusy = false; return; }
      ui.set({ panel: null, boxView: null });
      hubScene?.setBoxOpen(false);
      boxBusy = false;
      openArtifact(id);
    });
  }

  /**
   * Quest 2 (GDD §4): chọn mẩu giấy → góc đọc hiện "Mật lệnh số 01 – C…" → 4 lượt → một lần fade vào Trang 1.
   * `paperRun` chặn chạm chồng; chuyển cảnh đi qua `openArtifact` (flow.dispatch('open_day') chỉ nhận được một lần).
   */
  function pickPaper(id: string) {
    if (paperRun) return;
    paperRun = true; boxBusy = true;
    const bv = ui.get().boxView;
    if (bv) ui.set({ boxView: { ...bv, reading: PAPER_READING_TEXT, hover: null, hoverDesc: null } });
    void queue.enqueue(async () => {
      let go = false;
      try {
        if (engine.context?.kind !== 'hub') return;
        engine.trigger('interact', MEMORY_BOX_ID);        // bước s01 xong → s02 (4 lượt đọc) tự hiện
        hub.refresh();
        await queue.drain();
        go = engine.questState(BOX_QUEST_ID) === 'completed' && engine.context?.kind === 'hub';
      } finally {
        if (!go) { paperRun = false; boxBusy = false; refreshBox(); }
      }
      if (!go) return;
      ui.set({ panel: null, boxView: null });
      hubScene?.setBoxOpen(false);
      boxBusy = false;
      openArtifact(id);
      // paperRun giữ true tới khi rời HUB (mount() đặt lại): chạm liên tiếp không mở lần hai.
    });
  }

  function onOpenPanel(p: NonNullable<UiState['panel']>) {
    setCursor('');
    if (p === 'box') hub.refresh();
    else rulebookOpenRequest = false;
    if (p === 'album') album.markViewed();
    if (p === 'phone') { phoneThread = null; phoneDraft = null; }
    hubScene?.setBoxOpen(p === 'box3d');
    syncMarkers();
    if (p === 'box3d') {
      hubMouseHover = null;
      hubScene?.setBoxItems(boxItems());
      const first = boxFirstTime();
      ui.set({
        boxView: {
          hint: boxHintText(first),
          reading: null,
          hover: null,
          hoverDesc: null,
          hoverIcon: null,
          first,
          hasRulebook: rulebookView({ save, fmt }).unlocked,
        },
      });
      if (!introDone()) {
        // Mở thùng trước khi đọc sổ: chỉ xem, không có chuỗi kể chuyện (mở lại sau Quest 1 mới chạy).
      } else if (engine.peek('interact', MEMORY_BOX_ID) || !boxLinesSaid) {
        // Quest 2: 3 lượt mở thùng chạy mỗi lần tương tác cho tới khi chọn mẩu giấy; việc xong rồi chỉ nói một câu mỗi lượt vào phòng.
        const questLines = engine.peek('interact', MEMORY_BOX_ID);
        if (questLines ? !boxStorySaid : !boxLinesSaid) {
          if (questLines) boxStorySaid = true; else boxLinesSaid = true;
          const lines = questLines ? HUB_BOX_LINES.open_first : first ? HUB_BOX_LINES.open_first : HUB_BOX_LINES.open_again;
          void queue.enqueue(async () => { if (ui.get().panel === 'box3d') await sayBox(lines); });
        }
      }
    }
    refreshPanels();
  }

  function onClosePanel() {
    setCursor('');
    rulebookOpenRequest = false;
    if (!notebookRun) ui.set({ notebook: null });
    hubScene?.setBoxOpen(false);
    syncMarkers();
    hubScene?.setAlbumHint(albumMarkerVisible(save));
    hubScene?.setRoomDecor(save.room_decor ?? DEFAULT_ROOM_DECOR);
  }

  function albumFlip(pageId: string) {
    if (flipped.has(pageId)) flipped.delete(pageId);
    else {
      flipped.add(pageId);
      const back = album.pages().find((p) => p.page_id === pageId)?.entries.find((e) => e.entry.slot_type === 'back_note' && e.owned);
      if (back) album.markBackViewed(back.entry.id);
    }
    refreshPanels();
  }

  function albumSelect(entryId: string, index: number) {
    if (!album.selectVariant(entryId, index)) return;
    photo.revokeUrl(entryId);
    bus.emit('save_requested', { reason: 'album_select' });
    refreshPanels();
  }

  function albumPlaceSticker(pageId: string, kind: string, x: number, y: number) {
    const list = (save.album_stickers ??= {})[pageId] ??= [];
    const tilts = [-14, -7, 6, 12, -10, 8];
    list.push({
      id: `stk_${crypto.randomUUID().slice(0, 8)}`,
      kind,
      x: Math.max(4, Math.min(92, Math.round(x * 10) / 10)),
      y: Math.max(4, Math.min(90, Math.round(y * 10) / 10)),
      rotate: tilts[list.length % tilts.length],
    });
    bus.emit('save_requested', { reason: 'album_sticker' });
    refreshPanels();
  }

  function albumMoveSticker(pageId: string, stickerId: string, x: number, y: number) {
    const item = save.album_stickers?.[pageId]?.find((s) => s.id === stickerId);
    if (!item) return;
    item.x = Math.max(4, Math.min(92, Math.round(x * 10) / 10));
    item.y = Math.max(4, Math.min(90, Math.round(y * 10) / 10));
    bus.emit('save_requested', { reason: 'album_sticker' });
    refreshPanels();
  }

  function albumRemoveSticker(pageId: string, stickerId: string) {
    const list = save.album_stickers?.[pageId];
    if (!list) return;
    const next = list.filter((s) => s.id !== stickerId);
    if (next.length === list.length) return;
    save.album_stickers![pageId] = next;
    bus.emit('save_requested', { reason: 'album_sticker' });
    refreshPanels();
  }

  function albumSetStyle(patch: Partial<{ paperColor: string; paperPattern: string; coverTheme: string; washiStyle: string }>) {
    save.album_style = {
      paperColor: save.album_style?.paperColor ?? 'cream',
      paperPattern: save.album_style?.paperPattern ?? 'dots',
      coverTheme: save.album_style?.coverTheme ?? 'classic',
      washiStyle: save.album_style?.washiStyle ?? 'amber',
      ...patch,
    };
    bus.emit('save_requested', { reason: 'album_style' });
    refreshPanels();
  }

  function albumBuyIap(packId: string) {
    const list = (save.album_iap_packs ??= []);
    if (!list.includes(packId)) list.push(packId);
    bus.emit('save_requested', { reason: 'album_iap' });
    refreshPanels();
  }

  function albumPurchase(target: BuyTarget): PurchaseResult {
    const state = { wallet: ensureWallet(), packs: (save.album_iap_packs ??= []), items: (save.album_iap_items ??= []) };
    const result = purchaseAlbum(state, target);
    if (result.ok) {
      bus.emit('save_requested', { reason: 'album_iap_purchase' });
      ui.set({ cosmetics: currentCosmeticsView() });
      refreshPanels();
    }
    return result;
  }

  function albumResetIap() {
    save.album_iap_packs = [];
    save.album_iap_items = [];
    save.album_style = { paperColor: 'cream', paperPattern: 'dots', coverTheme: 'classic', washiStyle: 'amber' };
    bus.emit('save_requested', { reason: 'album_iap_reset' });
    refreshPanels();
  }

  function roomSetDecor(decor: RoomDecorStyle, persist: boolean) {
    hubScene?.setRoomDecor(decor);
    if (persist) {
      save.room_decor = { ...decor, rugColors: [...decor.rugColors] as [string, string, string] };
      bus.emit('save_requested', { reason: 'room_decor' });
      refreshPanels();
    }
  }

  function grantSurveyRoomTheme(): boolean {
    const rewardFlag = 'hub.survey_room_theme_rewarded';
    if (save.flags[rewardFlag] === true) return false;
    const theme = ROOM_THEMES.find((item) => item.id === 'dec_04');
    if (!theme) throw new Error('Survey room theme reward is missing from ROOM_THEMES.');
    const unlocked = (save.unlocked_cosmetics ??= []);
    if (!unlocked.includes(theme.id)) unlocked.push(theme.id);
    const current = save.room_decor ?? DEFAULT_ROOM_DECOR;
    save.room_decor = {
      ...current,
      ...theme.style,
      rugColors: [...(theme.style.rugColors ?? current.rugColors)] as [string, string, string],
    };
    save.flags[rewardFlag] = true;
    hubScene?.setRoomDecor(save.room_decor);
    ui.set({ cosmetics: currentCosmeticsView() });
    refreshPanels();
    return true;
  }

  function outfitSet(outfit: OutfitStyle, persist: boolean) {
    if (persist) {
      save.player_outfit = { ...outfit };
      bus.emit('save_requested', { reason: 'player_outfit' });
      refreshPanels();
    }
  }

  function unlockCosmetic(id: string, currency: 'coin' | 'stamp', price: number): boolean {
    const unlocked = (save.unlocked_cosmetics ??= []);
    if (unlocked.includes(id)) return true;
    const w = ensureWallet();
    if (w[currency] < price) return false;
    w[currency] -= price;
    unlocked.push(id);
    bus.emit('save_requested', { reason: 'cosmetic_unlock' });
    ui.set({ cosmetics: currentCosmeticsView() });
    refreshPanels();
    return true;
  }

  function topupWallet(currency: 'coin' | 'stamp', amount: number) {
    const w = ensureWallet();
    w[currency] += Math.max(0, Math.round(amount));
    bus.emit('save_requested', { reason: 'wallet_topup' });
    ui.set({ cosmetics: currentCosmeticsView() });
    refreshPanels();
  }

  function resetCosmeticsDemo() {
    save.unlocked_cosmetics = [];
    save.room_decor = { ...DEFAULT_ROOM_DECOR, rugColors: [...DEFAULT_ROOM_DECOR.rugColors] };
    save.player_outfit = { ...DEFAULT_OUTFIT };
    save.wallet = { coin: SHOP_DEMO_CONFIG.demo_wallet.coin, stamp: SHOP_DEMO_CONFIG.demo_wallet.stamp };
    hubScene?.setRoomDecor(save.room_decor);
    bus.emit('save_requested', { reason: 'cosmetics_reset' });
    ui.set({ cosmetics: currentCosmeticsView() });
    refreshPanels();
  }

  function playVaultMinigame(gameId: string, opponentId: string | null, difficulty: MinigameDifficulty) {
    if (!isMinigameUnlocked(save, gameId)) return;
    ui.set({ panel: null });
    /** GDD §13: mỗi lượt Kho có khóa thưởng riêng (tạo khi bắt đầu lượt) → callback lặp/mở lại kết quả không cộng lần hai. */
    let runKey: string | null = null;
    const backToVault = () => ui.set({ minigame: null, panel: 'vault', vault: currentVaultView(), cosmetics: currentCosmeticsView() });
    const host = new MinigameHost(getMinigame(gameId), true, {
      opponentId,
      difficulty,
      save: {
        get: (key) => {
          const raw = save.flags[`mg.${gameId}.vault.${key}`];
          if (typeof raw !== 'string') return undefined;
          try { return JSON.parse(raw); } catch { return undefined; }
        },
        set: (key, value) => {
          const json = JSON.stringify(value);
          if (json === undefined) delete save.flags[`mg.${gameId}.vault.${key}`];
          else save.flags[`mg.${gameId}.vault.${key}`] = json;
        },
      },
    }, {
      changed: () => ui.set({ minigame: host }),
      started: () => {
        runKey = nextVaultRunKey(save, gameId);
        bus.emit('minigame_started', { game_id: gameId, context: 'hub', page_id: null, opponent_id: opponentId, difficulty });
      },
      finished(round, duration_s) {
        // Bỏ ván (quit) không phải kết quả: 0 xu, không ghi thành tích/nhiệm vụ ngày; vẫn báo analytics như cũ.
        const quit = round.result === 'quit';
        if (!quit) {
          recordMg(save, gameId, round, opponentId, 'hub', difficulty);
          recordDailyQuestProgress(save, { gameId, result: round.result, difficulty });
        }
        const outcome = !quit && runKey ? settleVaultRound(save, runKey) : undefined;
        bus.emit('minigame_finished', {
          game_id: gameId,
          context: 'hub',
          page_id: null,
          opponent_id: opponentId,
          difficulty,
          duration_s,
          result: round.result,
          stars: round.stars ?? null,
          hints_used: round.hints_used ?? null,
          score: round.score ?? null,
        });
        bus.emit('save_requested', { reason: 'vault_minigame' });
        ui.set({ cosmetics: currentCosmeticsView(), vault: currentVaultView() });
        return outcome;
      },
      next: backToVault,
      close: backToVault,
    });
    ui.set({ minigame: host });
  }

  function claimDailyQuest(questId: string) {
    const reward = claimDailyQuestReward(save, questId, SHOP_DEMO_CONFIG.demo_wallet);
    if (reward <= 0) return;
    bus.emit('save_requested', { reason: 'daily_quest_claim' });
    ui.set({
      cosmetics: currentCosmeticsView(),
      vault: currentVaultView(),
      toast: `Nhận +${reward} Xu Kỷ Niệm!`,
    });
  }

  function phoneOpenThread(id: string | null) {
    phoneThread = id; phoneDraft = null;
    if (id) {
      const step = engine.activeSteps().map((r) => r.step).find((s) => s.kind === 'phone_ui' && (!s.thread_id || s.thread_id === id));
      if (step && engine.complete(step.id)) void queue.enqueue(hubSettle);
    }
    refreshPanels();
  }

  function phonePick(id: string) { phoneDraft = id; refreshPanels(); }
  function phoneErase() { phoneDraft = null; refreshPanels(); }
  function phoneSend() {
    const step = engine.activeSteps().map((r) => r.step).find((s) => s.kind === 'compose_message' && s.thread_id === phoneThread);
    if (!step || !phoneDraft) return;
    const ok = engine.complete(step.id, { option_id: phoneDraft });
    phoneDraft = null;
    refreshPanels();
    if (ok) void queue.enqueue(hubSettle);
  }
  function phoneSendCustom(text: string) {
    const clean = text.trim();
    const step = engine.activeSteps().map((r) => r.step).find((s) => s.kind === 'compose_message' && s.thread_id === phoneThread);
    if (!step || !clean) return;
    const ok = engine.complete(step.id, { text: clean });
    phoneDraft = null;
    refreshPanels();
    if (ok) void queue.enqueue(hubSettle);
  }

  const hubActionable = (id: string | null) => {
    if (!id) return false;
    if (id === NOTEBOOK_ID || id === 'itr.hub.phone' || id === 'itr.hub.lamp' || id === 'itr.hub.bed' || id === 'itr.hub.book' || id === HUB_CHAIR_ID) return true;
    if (!introDone()) return id === MEMORY_BOX_ID;
    return id === 'itr.hub.memory_box' || id === 'itr.hub.shelf' || id === 'itr.hub.rulebook' || engine.peek('interact', id);
  };

  function handlePointer(kind: 'move' | 'click', x: number, y: number, onInteract: () => void): boolean {
    if (!hubScene || engine.context?.kind !== 'hub') return false;
    const s = ui.get();
    if (s.panel === 'box3d') {
      // cận cảnh hộp: rê chuột lên món nào thì món đó sáng + hiện tên và chú thích; bấm để chọn
      const busy = !!(s.dialogue || s.notice || s.choice || s.fade.on) || boxBusy;
      const id = busy ? null : hubScene.pick(x, y);
      const item = id ? boxItems().find((i) => i.id === id) ?? null : null;
      hubScene.setHover(item?.id ?? null);
      setCursor(item ? 'pointer' : '');
      if (s.boxView) {
        const hoverName = item?.name ?? null;
        const hoverDesc = item?.desc ?? null;
        const hoverIcon = item?.icon ?? null;
        if (hoverName !== s.boxView.hover || hoverDesc !== s.boxView.hoverDesc) {
          ui.set({ boxView: { ...s.boxView, hover: hoverName, hoverDesc, hoverIcon } });
        }
      }
      if (kind === 'click' && item) boxPick(item.id);
      return true;
    }
    if (kind === 'move' && input.device !== 'touch') hubCursor = { x, y };
    // đi lại trong phòng: vật dưới con trỏ chỉ tính khi đứng đủ gần; bấm chuột = tương tác (vật dưới con trỏ, hoặc vật gần nhất)
    const id = queue.locked() ? null : hubScene.pick(x, y);
    const hoverId = id && hubScene.reachable(id) && hubActionable(id) ? id : null;
    hubMouseHover = hoverId;
    setCursor(hoverId ? 'pointer' : '');
    if (kind === 'click') onInteract();
    return true;
  }

  function tick(dt: number, t: number, moveIntent: () => { forward: number; strafe: number; run: boolean }) {
    if (!hubScene) return;
    const drag = input.takeLook();                    // luôn đọc để chuyển động lúc đang khóa không dồn lại
    const camera = deps.photoMode();
    if (camera.active()) camera.frame(dt, { dx: 0, dy: 0, zoom: drag.zoom });   // hướng nhìn do phòng 2026 lo, máy ảnh chỉ nhận zoom
    const shooting = camera.active();
    // Quyền tách riêng (controlGate.ts, GDD §12): có thoại vẫn nhìn quanh được, đi lại theo dàn cảnh.
    const perm = controlPermissions(ui.get(), { seated: hubScene.isSitting });
    syncControls(perm);
    const reviewing = camera.reviewing();
    const free = perm.move && !reviewing;
    const look = perm.look && !reviewing;
    // Phím mũi tên Left / Right dùng để xoay người (Arrow turn), còn WASD dùng để di chuyển
    const turnKey = (input.down.has('ArrowLeft') ? 1 : 0) - (input.down.has('ArrowRight') ? 1 : 0);
    const mv = moveIntent();
    const move = free && mv ? {
      forward: mv.forward,
      strafe: (input.down.has('KeyD') ? 1 : 0) - (input.down.has('KeyA') ? 1 : 0) || (input.stick ? mv.strafe : 0),
      run: mv.run,
    } : null;
    hubScene.update(dt, t, {
      move,
      cursor: perm.interact && !reviewing && !shooting ? hubCursor : null,
      drag: look && (drag.dx || drag.dy) ? drag : null,
      turn: look ? turnKey : 0,
    });
    if (ui.get().hubSitting !== hubScene.isSitting) {
      ui.set({ hubSitting: hubScene.isSitting });
    }
    if (introDirecting && ui.get().objective) ui.set({ objective: null });   // GDD §1: mục tiêu góc trái ẩn trong cutscene và lúc nhập tên
    if (shooting) setPrompt(null, null); else hubProximity();
  }

  return {
    scene: () => hubScene,
    boxHintWanted: () => boxMarker(),
    mount,
    dispose,
    hubSettle,
    onIntroLine,
    panelLocked,
    boxItems,
    boxPick,
    sayBox,
    hubProximity,
    hubClick,
    interact,
    openArtifact,
    openRulebook: (openPanel: (p: NonNullable<UiState['panel']>) => void) => {
      rulebookOpenRequest = true;
      openPanel('box');
    },
    onOpenPanel,
    onClosePanel,
    refreshPanels,
    albumFlip,
    albumRecall,
    albumSelect,
    albumPlaceSticker,
    albumMoveSticker,
    albumRemoveSticker,
    albumSetStyle,
    albumBuyIap,
    albumPurchase,
    albumResetIap,
    roomSetDecor,
    grantSurveyRoomTheme,
    outfitSet,
    unlockCosmetic,
    topupWallet,
    resetCosmeticsDemo,
    playVaultMinigame,
    claimDailyQuest,
    currentCosmeticsView,
    phoneOpenThread,
    phonePick,
    phoneErase,
    phoneSend,
    phoneSendCustom,
    handlePointer,
    tick,
    hubPoint: (container: HTMLElement, id: string) => {
      const p = hubScene?.screenPoint(id);
      if (!p) return null;
      const r = container.getBoundingClientRect();
      return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
    },
    hubView: () => (hubScene && engine.context?.kind === 'hub'
      ? {
        player: hubScene.player,
        nearest: hubScene.nearest(),
        boxOpen: hubScene.boxOpen,
        boxBlend: hubScene.boxBlend,
        items: boxItems().map(({ id, kind, shape, state, clickable, name, desc }) => ({ id, kind, shape, state, clickable, name, desc })),
      }
      : null),
    hubTeleport: (x: number, z: number, yaw?: number) => {
      if (!hubScene) return false;
      hubScene.teleport(x, z, yaw);
      return true;
    },
    hubPick: (container: HTMLElement, px: number, py: number) => {
      if (!hubScene) return null;
      const r = container.getBoundingClientRect();
      return hubScene.pick(((px - r.left) / r.width) * 2 - 1, -(((py - r.top) / r.height) * 2 - 1));
    },
  };
}

export type HubController = ReturnType<typeof createHubController>;
