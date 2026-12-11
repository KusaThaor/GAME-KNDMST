import { useEffect, useRef, useState } from 'preact/hooks';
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
      <div class="g-row">
        <button data-act="day-end-stay" onClick={a.stayAfterDayEnd}>Ở lại</button>
        <button class="primary" data-act="day-end-continue" onClick={a.continueDayEnd}>Về phòng</button>
      </div>
    </Pop>
  );
}

export function SurveyAskModal({ a }: { a: UiActions }) {
  return (
    <Pop class="g-card" testid="survey-ask">
      <h2>Cho tớ xin vài phút nhé?</h2>
      <p>Cậu vừa xong một trang ký ức. Làm giúp nhóm một khảo sát ngắn nha.</p>
      <div class="g-row">
        <button data-act="survey-later" onClick={() => a.surveyAskAnswer(false)}>Đợi tớ chơi tiếp</button>
        <button class="primary" data-act="survey-now" onClick={() => a.surveyAskAnswer(true)}>Làm luôn</button>
      </div>
    </Pop>
  );
}

/** Vào lại game: chơi lại từ đầu xoá tiến trình và ảnh nên phải bấm xác nhận lần hai. */
export function ReplayAskModal({ kind, a }: { kind: 'account' | 'guest'; a: UiActions }) {
  const [armed, setArmed] = useState(false);
  return (
    <Pop class="g-card" testid="replay-ask">
      <h2>{kind === 'account' ? 'Trò chơi có nội dung mới' : 'Mừng cậu quay lại'}</h2>
      <p>{kind === 'account' ? 'Bản này vừa được thêm nội dung mới. ' : ''}Cậu có muốn chơi lại từ đầu không?</p>
      <p>Chơi lại từ đầu sẽ xoá tiến trình và ảnh đã lưu.</p>
      <div class="g-row">
        <button class="danger" data-act="replay-restart" onClick={() => (armed ? a.replayAnswer(true) : setArmed(true))}>{armed ? 'Bấm lần nữa để xoá và chơi lại' : 'Chơi lại từ đầu'}</button>
        <button class="primary" data-act="replay-continue" onClick={() => a.replayAnswer(false)}>Chơi tiếp</button>
      </div>
    </Pop>
  );
}

export function FeedbackModal({ a, placement, intro, onlyB }: { a: UiActions; placement: 'demo_end' | 'exit' | 'exit_done' | 'return' | 'page1'; intro?: string | null; onlyB?: boolean }) {
  const kind = placement === 'demo_end' || placement === 'exit_done' ? 'demo_end' : placement === 'page1' ? 'page1' : 'exit';
  const trigger = placement === 'demo_end' || placement === 'page1' ? 'end' : placement === 'return' ? 'return' : 'menu';
  return (
    <Pop class="g-card" testid="feedback">
      <FeedbackForm placement={kind} trigger={trigger} onlyB={kind === 'demo_end' && onlyB} intro={intro ?? undefined} skip={a.feedbackSkip} submitted={a.feedbackSubmitted}
        partADone={a.feedbackPartADone} paidPacks={a.paidPacks}
        cancel={placement === 'exit' || placement === 'exit_done' ? a.feedbackCancel : undefined} />
    </Pop>
  );
}
