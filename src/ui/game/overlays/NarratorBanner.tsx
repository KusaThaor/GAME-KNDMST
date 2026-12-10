import { useEffect, useRef, useState } from 'preact/hooks';
import { ADVANCE_TAP_EVENT } from '../../../game/dialogueTap';
import type { UiActions, UiState } from '../store';
import { useAdvanceTap } from '../useAdvanceTap';

export function NarratorBanner({
  narrator,
  touch,
  a,
}: {
  narrator: NonNullable<UiState['narrator']>;
  touch: boolean;
  a: UiActions;
}) {
  const fullText = narrator.text || '';
  // chữ đã gõ gắn với đúng câu đang hiện: sang câu mới thì tự về 0, không nháy độ dài của câu cũ
  const [typed, setTyped] = useState({ text: fullText, length: 0 });
  const displayedLength = typed.text === fullText ? typed.length : 0;
  const isTyping = displayedLength < fullText.length;
  const isTypingRef = useRef(isTyping);
  isTypingRef.current = isTyping;
  const timerRef = useRef<number | null>(null);
  const stopTimer = () => {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
  };
  /** Hiện đủ câu ngay và HỦY nhịp gõ — không hủy thì nhịp kế tiếp ghi đè, chữ tụt lại. */
  const finishTyping = () => {
    stopTimer();
    isTypingRef.current = false;       // lần bấm kế tiếp (kể cả trước khi vẽ lại) đã tính là "đóng"
    setTyped({ text: fullText, length: fullText.length });
  };

  useEffect(() => {
    stopTimer();
    setTyped({ text: fullText, length: 0 });
    if (!fullText) return;

    let idx = 0;
    // Tốc độ gõ phím mượt mà, cozy (~24ms mỗi ký tự)
    timerRef.current = window.setInterval(() => {
      idx += 1;
      setTyped({ text: fullText, length: idx });
      if (idx >= fullText.length) stopTimer();
    }, 24);

    return stopTimer;
  }, [fullText]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ' || e.code === 'Enter') {
        if (isTypingRef.current) {
          // chặn tại đây để phím này không đồng thời đóng khung (game.ts · continueKey)
          e.preventDefault();
          e.stopPropagation();
          finishTyping();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [fullText]);

  // Cú chạm qua thoại (vùng cảnh, khối chữ, vùng đọc trống): đang gõ thì chỉ hiện đủ câu, đã đủ chữ thì sang câu kế.
  useEffect(() => {
    const onTap = (e: Event) => { if (isTypingRef.current) { e.preventDefault(); finishTyping(); } };
    window.addEventListener(ADVANCE_TAP_EVENT, onTap);
    return () => window.removeEventListener(ADVANCE_TAP_EVENT, onTap);
  }, [fullText]);
  const tapNext = useAdvanceTap(a.tapAdvance, { token: fullText });

  const visibleText = fullText.slice(0, displayedLength);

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
          </div>
          {!isTyping && (
            <div class="next">
              {touch ? 'Chạm bất kỳ để tiếp tục ▸' : 'Nhấn Space để tiếp tục ▸'}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
