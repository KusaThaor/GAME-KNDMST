/**
 * Giao diện game (Preact): HUD, thoại, lựa chọn, ảnh, Hộp Kỷ Vật, Album, điện thoại, menu.
 * Chỉ đọc UiState và gọi UiActions. Mọi nút có `data-act` để bot kiểm thử bấm được.
 */
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import '../../styles/mobile-base.css';
import '../../styles/mobile-story.css';
import '../../styles/mobile-panels.css';
import { MinigameFrame } from './MinigameFrame';
import { ChecklistCard } from './overlays/ChecklistCard';
import { ChoiceBox } from './overlays/ChoiceBox';
import { DialogueBox, ThoughtBox } from './overlays/DialogueBox';
import { HudBar } from './overlays/HudBar';
import { KeyHintCard, TutorialPointer } from './overlays/KeyHintCard';
import { MinimapOverlay } from './overlays/MinimapOverlay';
import { NarratorBanner } from './overlays/NarratorBanner';
import { AddToHomeCard } from './overlays/AddToHomeCard';
import { DayEndModal, EndPromptModal, FeedbackModal, NoticeModal, ReplayAskModal } from './overlays/NoticeModal';
import { surveyPendingVisible } from '../../game/runtime/controlGate';
import { ThanksLetter } from './overlays/ThanksLetter';
import { PhotoOverlay } from './overlays/PhotoOverlay';
import { PhotoReviewModal } from './overlays/PhotoReviewModal';
import { RotateGate } from './overlays/RotateGate';
import { ViewfinderHUD } from './overlays/ViewfinderHUD';
import { TitleCardOverlay } from './overlays/TitleCardOverlay';
import { AlbumPanel } from './panels/AlbumPanel';
import { BookModal } from './panels/BookModal';
import { Box3dBar, BoxPanel } from './panels/BoxPanel';
import { JournalPanel } from './panels/JournalPanel';
import { MenuModal } from './panels/MenuModal';
import { MotionPanel, MotionTrialBar } from './panels/MotionPanel';
import { MinigameVaultPanel } from './panels/MinigameVaultPanel';
import { NoteViewer } from './panels/NoteViewer';
import { NotebookPeek } from './panels/NotebookPeek';
import { PhonePanel } from './panels/PhonePanel';
import { ProfileCard } from './panels/ProfileCard';
import { RoomDecorPanel } from './panels/RoomDecorPanel';
import { ShopDemoPanel } from './panels/ShopDemoPanel';
import { WardrobePanel } from './panels/WardrobePanel';
import { AccountGate } from './overlays/AccountGate';
import { DeviceContext } from './Kbd';
import { isTouchPrimary } from './keyboardAvoid';
import type { UiActions, UiStore } from './store';

function Ui({ store, a }: { store: UiStore; a: UiActions }) {
  const [s, setS] = useState(store.get());
  // đăng ký xong thì đọc lại ngay: trạng thái có thể đã đổi giữa lần vẽ đầu và lúc effect chạy (vd. câu hỏi đồng ý lúc mở game)
  useEffect(() => { const off = store.subscribe(setS); setS(store.get()); return off; }, []);
  const touch = s.device === 'touch';
  const aimingAtBoats = s.photo?.phase === 'ready' && !!s.photo.aimFrame;
  const pendingSurvey = surveyPendingVisible(s);
  const blocking = !!(s.dialogue || s.choice || s.profile || s.endPrompt || (s.dayEnd && !pendingSurvey) || s.photo?.phase === 'preview' || s.photo?.phase === 'pick' || s.minigame || s.notice || s.feedback || s.thanksLetter != null || s.a2hsCard || s.accountGate || s.panel || s.mapOpen || s.replayAsk || pendingSurvey);
  const tutorial = s.keyHint && !s.titleCard && !s.narrator && !s.fade.on && !blocking && !s.camera ? s.keyHint : null;
  return (
    // data-tutorial = bước đang chờ người chơi làm → CSS viền sáng đúng nút, làm mờ phần còn lại
    <DeviceContext.Provider value={s.device}>
    <div class="g-ui" data-ready={String(s.ready)} data-mode={s.mode ?? ''} data-device={s.device} data-tutorial={tutorial ? (tutorial.done ? 'praise' : tutorial.step) : undefined}>
      {/* Không còn lớp phủ bắt click khi có thoại (GDD §12): vùng cảnh nhận thẳng con trỏ — bấm đơn qua thoại, giữ-kéo xoay (input.ts). */}
      {s.placeholderBanner && !s.camera && <div class="g-banner">Bản khung — nội dung [PLACEHOLDER], không phải cốt truyện</div>}
      {/* Cầm máy ảnh thì HUD thường ẩn hết, chỉ còn khung ngắm. */}
      {!s.camera && !aimingAtBoats && <HudBar s={s} a={a} blocking={blocking} />}
      {!s.camera && !aimingAtBoats && <MinimapOverlay s={s} a={a} blocking={blocking} />}
      {s.camera && <ViewfinderHUD s={s} a={a} />}
      {s.camera?.review && <PhotoReviewModal s={s} a={a} />}
      {s.shutterFlash && <div class="g-shutter-flash" data-testid="shutter-flash" />}
      {s.memoryBlur && (
        <div class="g-memory-blur-overlay" data-testid="memory-blur-overlay">
          <div class="g-memory-blur-pill">
            <strong>{s.memoryBlur.label}</strong>
            <span>{s.memoryBlur.hint}</span>
          </div>
        </div>
      )}
      {tutorial && <KeyHintCard keyHint={tutorial} touch={touch} a={a} />}
      {tutorial && touch && !tutorial.done && <TutorialPointer step={tutorial.step} />}
      {/* Cảm ứng: màn thấp, thanh hộp sẽ đè lời dẫn và ép cái hộp giữa hai khung → đang có lời dẫn/thoại thì nhường chỗ. Laptop giữ nguyên. */}
      {s.panel === 'box3d' && s.boxView && !((s.narrator || s.dialogue) && isTouchPrimary()) && <Box3dBar boxView={s.boxView} touch={touch} a={a} />}
      {s.dialogue && <DialogueBox dialogue={s.dialogue} outfit={s.cosmetics?.outfit} showCharacter={s.mode === 'day'} touch={touch} a={a} />}
      {s.thought && !s.dialogue && !s.narrator && !blocking && !s.photo && !s.camera && <ThoughtBox thought={s.thought} />}
      {s.discoveryToast && !s.fade.on && !s.camera && <div class="hud-discovery" data-testid="discovery-toast">{s.discoveryToast}</div>}
      {s.mode === 'day' && s.checklist && !s.keyHint && !s.fade.on && !s.titleCard && !s.narrator &&!s.photo && !s.camera && !s.minigame && !s.panel && !s.mapOpen && <ChecklistCard s={s} a={a} />}
      {s.checklistToast && !s.fade.on && !s.minigame && !s.camera && <div class="hud-checklist-toast" data-testid="checklist-toast">{s.checklistToast}</div>}
      {s.narrator && <NarratorBanner narrator={s.narrator} touch={touch} a={a} />}
      {s.titleCard && <TitleCardOverlay titleCard={s.titleCard} />}
      {s.choice && <ChoiceBox choice={s.choice} a={a} />}
      {s.profile && <ProfileCard a={a} />}
      {s.endPrompt && <EndPromptModal endPrompt={s.endPrompt} a={a} />}
      {s.dayEnd && !pendingSurvey && <DayEndModal dayEnd={s.dayEnd} a={a} />}
      {pendingSurvey && <FeedbackModal a={a} placement={s.surveyPending === 'page1' ? 'page1' : 'demo_end'} />}
      {s.replayAsk && <ReplayAskModal kind={s.replayAsk} a={a} />}
      {s.photo && <PhotoOverlay photo={s.photo} touch={touch} a={a} />}
      {s.minigame && <MinigameFrame host={s.minigame} onExit={a.menuExit} />}
      {s.notice && <NoticeModal notice={s.notice} a={a} />}
      {s.panel === 'box' && <BoxPanel s={s} a={a} />}
      {s.panel === 'album' && <AlbumPanel s={s} a={a} />}
      {s.panel === 'phone' && <PhonePanel s={s} a={a} />}
      {s.panel === 'journal' && <JournalPanel s={s} a={a} />}
      {s.panel === 'book' && <BookModal s={s} a={a} />}
      {s.panel === 'notebook' && <NotebookPeek s={s} />}
      {s.panel === 'room_decor' && <RoomDecorPanel s={s} a={a} />}
      {s.panel === 'wardrobe' && <WardrobePanel s={s} a={a} />}
      {s.panel === 'vault' && <MinigameVaultPanel s={s} a={a} />}
      {s.shopDemo && s.panel === 'shop' && <ShopDemoPanel s={s} a={a} />}
      {s.panel === 'menu' && <MenuModal s={s} a={a} />}
      {s.panel === 'motion' && <MotionPanel s={s} a={a} />}
      {s.motionTrial && <MotionTrialBar a={a} />}
      {s.noteViewer && (s.panel === 'box' || s.panel === 'album') && <NoteViewer id={s.noteViewer} a={a} />}
      {s.feedback && <FeedbackModal a={a} placement={s.feedback} intro={s.feedbackIntro} onlyB={s.surveyOnlyB} />}
      {s.thanksLetter != null && <ThanksLetter placement={s.thanksLetter} a={a} />}
      {s.a2hsCard && <AddToHomeCard from={s.a2hsCard} a={a} />}
      {s.accountGate && <AccountGate a={a} />}
      {s.gfxLost && (
        <div class="g-gfx-lost" role="alertdialog" aria-live="assertive" data-testid="gfx-lost" data-state={s.gfxLost}>
          <div class="g-gfx-lost-card">
            {s.gfxLost === 'recovering' ? (
              <p>Đang khôi phục đồ họa…</p>
            ) : (
              <>
                <p>Đồ họa 3D bị trình duyệt tắt và chưa tự bật lại được.</p>
                <p class="g-gfx-lost-sub">Tiến trình đã được lưu. Tải lại để chơi tiếp.</p>
                <button type="button" class="primary" data-act="gfx-reload" onClick={a.gfxReload}>Tải lại trò chơi</button>
              </>
            )}
          </div>
        </div>
      )}
      <div class={`g-fade ${s.fade.on ? 'on' : ''}`} data-testid="fade" data-on={String(s.fade.on)}><span>{s.fade.label}</span></div>
      <RotateGate />
    </div>
    </DeviceContext.Provider>
  );
}

export function mountGameUi(el: HTMLElement, store: UiStore, actions: UiActions) {
  render(<Ui store={store} a={actions} />, el);
  return () => render(null, el);
}
