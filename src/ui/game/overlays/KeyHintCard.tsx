/**
 * Thoại hướng dẫn điều khiển đầu cảnh: mỗi lần dạy một việc, đứng đó tới khi làm đúng (logic ở openingRunner.ts),
 * làm đúng thì khen rồi sang bước kế. Kèm hình phím/chuột (máy tính) hoặc ngón tay chỉ cách làm (cảm ứng).
 */
import { TUTORIAL_SPEAKER, TUTORIAL_STEPS, TUTORIAL_STUCK_LABEL, TUTORIAL_STUCK_LABEL_TOUCH, type TutorialStepId } from '../../../config/opening';
import type { UiActions, UiState } from '../store';
import { CameraIcon } from '../TouchControls';
import { Kbd } from '../Kbd';

function MouseDragArt() {
  return (
    <span class="g-tut-mouse" aria-hidden="true">
      <span>◀</span>
      <svg width="26" height="34" viewBox="0 0 26 34">
        <rect x="2" y="2" width="22" height="30" rx="11" fill="#fff" stroke="currentColor" stroke-width="2.5" />
        <path d="M13 2 V13 H2.5 C3 6 7 2.5 13 2 Z" fill="#f2b53a" stroke="currentColor" stroke-width="2" />
        <path d="M13 2 V13 H24" fill="none" stroke="currentColor" stroke-width="2" />
      </svg>
      <span>▶</span>
    </span>
  );
}

function KeyArt({ step }: { step: TutorialStepId }) {
  if (step === 'run') {
    return (
      <div class="g-tut-keys" aria-hidden="true">
        <span class="g-tut-wasd"><Kbd>W</Kbd><span><Kbd>A</Kbd><Kbd>S</Kbd><Kbd>D</Kbd></span></span>
        <span class="g-tut-plus">+</span>
        <Kbd class="hot wide">Shift</Kbd>
      </div>
    );
  }
  if (step === 'photo') return <div class="g-tut-keys" aria-hidden="true"><Kbd class="hot"><CameraIcon size={20} /></Kbd></div>;
  return <div class="g-tut-keys" aria-hidden="true"><MouseDragArt /></div>;
}

export function KeyHintCard({ keyHint, touch, a }: { keyHint: NonNullable<UiState['keyHint']>; touch: boolean; a: UiActions }) {
  const { step, index, total, progress, done, canSkip } = keyHint;
  const def = TUTORIAL_STEPS.find((s) => s.id === step)!;
  return (
    <div class={`g-key-hint${done ? ' done' : ''}`} data-testid="key-hint" data-step={step} data-done={String(done)} role="status">
      {/* key đổi theo bước và lúc khen → khung bật lên lại như một câu thoại mới */}
      <div class="g-tut-pop" key={`${step}:${done}`}>
        <div class="g-tut-name">{TUTORIAL_SPEAKER}</div>
        <div class="g-tut-box">
          <div class="g-tut-dots" aria-label={`Bước ${index + 1} trên ${total}`}>
            {Array.from({ length: total }, (_, i) => <i key={i} class={i < index || (i === index && done) ? 'on' : i === index ? 'now' : ''} />)}
            <b>{index + 1}/{total}</b>
          </div>
          <p class="g-tut-text">{done ? `✓ ${def.praise}` : touch ? def.touch : def.keyboard}</p>
          {!done && !touch && <KeyArt step={step} />}
          {step !== 'photo' && <div class="g-tut-bar" data-testid="tutorial-progress" data-progress={progress}><i style={{ width: `${progress * 100}%` }} /></div>}
          {canSkip && <button type="button" class="g-tut-skip" data-act="tutorial-skip" onClick={a.skipTutorial}>{touch ? TUTORIAL_STUCK_LABEL_TOUCH : TUTORIAL_STUCK_LABEL}</button>}
        </div>
      </div>
    </div>
  );
}

/** Nét vẽ của từng bước: [vệt chấm, mũi tên]. Mũi tên mảnh chỉ hướng — không phải hình tròn để khỏi tưởng là nút. */
const POINTER_ART: Record<TutorialStepId, { box: string; trail: string; arrow: string }> = {
  run: { box: '0 0 26 42', trail: 'M13 40 V10', arrow: 'M4 13 L13 4 L22 13' },
  look: { box: '0 0 150 26', trail: 'M18 13 H132', arrow: 'M14 4 L5 13 L14 22 M136 4 L145 13 L136 22' },
  photo: { box: '0 0 52 26', trail: 'M4 13 H40', arrow: 'M38 4 L47 13 L38 22' },
};

/** Hình chỉ cách làm trên màn cảm ứng (vệt vuốt / mũi tên); không nhận chạm, trình đọc màn hình bỏ qua. */
export function TutorialPointer({ step }: { step: TutorialStepId }) {
  const art = POINTER_ART[step];
  return (
    <div class={`g-tut-finger is-${step}`} data-testid="tutorial-finger" aria-hidden="true">
      <svg viewBox={art.box}>
        <path class="edge" d={art.arrow} />
        <path class="edge trail" d={art.trail} />
        <path class="core trail" d={art.trail} />
        <path class="core" d={art.arrow} />
      </svg>
    </div>
  );
}
