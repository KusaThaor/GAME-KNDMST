import { useEffect, useRef } from 'preact/hooks';
import { fadeIn } from '../../motion';
import { FeedbackForm } from '../FeedbackForm';
import { useKeyboardAvoid } from '../keyboardAvoid';
import type { UiActions, UiState } from '../store';
import type { AdvanceTapHandlers } from '../useAdvanceTap';

/** `tap` = vùng đọc trống của bảng nhận cú chạm qua thoại (useAdvanceTap, GDD §12). */
export function Pop(props: { class: string; children: preact.ComponentChildren; testid?: string; act?: string; tap?: AdvanceTapHandlers }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (ref.current) fadeIn(ref.current); }, []);
  useKeyboardAvoid(ref);                                   // cảm ứng: bàn phím ảo mở thì thẻ nhường chỗ cho ô nhập
  return <div ref={ref} class={props.class} data-testid={props.testid} data-act={props.act} {...props.tap}>{props.children}</div>;
}

export function NoticeModal({ notice, a }: { notice: NonNullable<UiState['notice']>; a: UiActions }) {
  return (
    <Pop class={`g-card g-notice fx-${notice.effect}`} testid="notice">
      <h2>{notice.title}</h2>
      <p>{notice.text}</p>
      <button class="primary" data-act="next" onClick={a.next}>Tiếp</button>
    </Pop>
  );
}

export function EndPromptModal({ endPrompt, a }: { endPrompt: NonNullable<UiState['endPrompt']>; a: UiActions }) {
  return (
    <Pop class="g-card" testid="end-prompt">
      <h2>Kết thúc ngày hôm nay?</h2>
      <p>Còn {endPrompt.open} việc chưa làm với các bạn. Không làm cũng không sao.</p>
      <div class="g-row">
        <button data-act="stay" onClick={() => a.endPrompt('stay')}>Ở lại</button>
        <button class="primary" data-act="leave" onClick={() => a.endPrompt('leave')}>Đi tiếp</button>
      </div>
    </Pop>
  );
}

export function DayEndModal({ dayEnd, a }: { dayEnd: NonNullable<UiState['dayEnd']>; a: UiActions }) {
  return (
    <Pop class="g-card" testid="day-end">
      <h2>{dayEnd.title}</h2>
      <p>{dayEnd.replay ? 'Bạn vừa ghé lại ký ức này.' : 'Một ngày đã khép lại.'}</p>
      <button class="primary" data-act="day-end-continue" onClick={a.continueDayEnd}>Về phòng</button>
    </Pop>
  );
}

export function FeedbackModal({ a, placement, intro }: { a: UiActions; placement: 'demo_end' | 'exit' | 'exit_done' | 'return'; intro?: string | null }) {
  const kind = placement === 'demo_end' ? 'demo_end' : placement === 'exit_done' ? 'demo_end' : 'exit';
  const trigger = placement === 'demo_end' ? 'end' : placement === 'return' ? 'return' : 'menu';
  return (
    <Pop class="g-card" testid="feedback">
      <FeedbackForm placement={kind} trigger={trigger} intro={intro ?? undefined} skip={a.feedbackSkip} submitted={a.feedbackSubmitted}
        partADone={a.feedbackPartADone} paidPacks={a.paidPacks}
        cancel={placement === 'exit' || placement === 'exit_done' ? a.feedbackCancel : undefined} />
    </Pop>
  );
}
