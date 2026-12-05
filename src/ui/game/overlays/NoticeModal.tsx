import { useEffect, useRef } from 'preact/hooks';
import { fadeIn } from '../../motion';
import { ContactForm } from '../ContactForm';
import { FeedbackForm } from '../FeedbackForm';
import { useKeyboardAvoid } from '../keyboardAvoid';
import type { UiActions, UiState } from '../store';

export function Pop(props: { class: string; children: preact.ComponentChildren; testid?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (ref.current) fadeIn(ref.current); }, []);
  useKeyboardAvoid(ref);                                   // cảm ứng: bàn phím ảo mở thì thẻ nhường chỗ cho ô nhập
  return <div ref={ref} class={props.class} data-testid={props.testid}>{props.children}</div>;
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

export function FeedbackModal({ a, placement }: { a: UiActions; placement: 'demo_end' | 'exit' | 'exit_done' }) {
  return (
    <Pop class="g-card" testid="feedback">
      <FeedbackForm placement={placement === 'exit' ? 'exit' : 'demo_end'} skip={a.feedbackSkip} submitted={a.feedbackSubmitted}
        cancel={placement === 'demo_end' ? undefined : a.feedbackCancel} />
    </Pop>
  );
}

/** Bảng nhận tin (Email/Zalo) sau màn kết bản thử; chỉ người có tài khoản. */
export function ContactModal({ a }: { a: UiActions }) {
  return (
    <Pop class="g-card g-contact-card" testid="contact">
      <ContactForm skip={a.contactSkip} submitted={a.contactSubmitted} paidPacks={a.paidPacks} />
    </Pop>
  );
}

