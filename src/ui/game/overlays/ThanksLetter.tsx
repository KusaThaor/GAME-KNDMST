import { THANKS_LETTER } from '../../../config/thanksLetter';
import type { UiActions } from '../store';
import { Pop } from './NoticeModal';

/** Lá thư giấy ngà sau khảo sát cuối. Tên người chơi chỉ để hiển thị, không gửi đi đâu. */
export function ThanksLetter({ name, a }: { name: string; a: UiActions }) {
  return (
    <Pop class="g-card g-letter" testid="thanks-letter">
      <div class="g-letter-body">
        <p>{THANKS_LETTER.greeting(name.trim() || THANKS_LETTER.fallback_name)}</p>
        {THANKS_LETTER.paragraphs.map((text) => <p key={text}>{text}</p>)}
        <p class="g-letter-end">{THANKS_LETTER.closing}<br /><span class="g-letter-sign">{THANKS_LETTER.signature}</span></p>
      </div>
      <button class="primary" data-act="letter-close" onClick={a.closeThanksLetter}>{THANKS_LETTER.close}</button>
    </Pop>
  );
}
