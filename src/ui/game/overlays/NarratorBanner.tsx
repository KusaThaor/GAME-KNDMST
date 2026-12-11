import type { UiActions, UiState } from '../store';
import { useAdvanceTap } from '../useAdvanceTap';
import { useReadFrame } from '../useReadFrame';

export function NarratorBanner({
  narrator,
  a,
}: {
  narrator: NonNullable<UiState['narrator']>;
  touch?: boolean;
  a: UiActions;
}) {
  const fullText = narrator.text || '';
  // Luật đọc chung (game/readGate.ts): gõ dần → bấm hiện đủ → 500 ms bỏ mọi cú bấm → hiện "Tiếp" → một lần bấm mới mới sang câu.
  // Khóa khung = đối tượng `narrator` (không phải chữ): hai lời dẫn giống chữ vẫn là hai khung.
  const { shown, typing: isTyping, ready } = useReadFrame(fullText, narrator);
  const tapNext = useAdvanceTap(a.tapAdvance, { token: narrator });

  const visibleText = fullText.slice(0, shown);
  const hiddenRest = fullText.slice(shown);

  return (
    <>
      {narrator.backdrop && (
        <div class="g-narrator-backdrop" aria-hidden="true" data-testid="narrator-backdrop">
          <img src={narrator.backdrop} alt="" />
        </div>
      )}
      <div
        class="g-narrator-screen-wrap"
        data-act="next"
        {...tapNext}
      >
        <div
          class={`g-narrator g-click${narrator.channel === 'world_event' ? ' is-world-event' : ''}`}
          data-testid="narrator-banner"
          data-channel={narrator.channel}
        >
          <div class="text" data-full-text={fullText}>
            <span>{visibleText}</span>
            {isTyping && <span class="g-narrator-cursor" aria-hidden="true">|</span>}
            {hiddenRest && <span class="g-read-rest" aria-hidden="true">{hiddenRest}</span>}
          </div>
          {ready && <div class="next" data-testid="read-next">Tiếp ▸</div>}
        </div>
      </div>
    </>
  );
}
