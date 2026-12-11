import '@fontsource/dancing-script/latin-500.css';
import '@fontsource/dancing-script/latin-ext-500.css';
import '@fontsource/dancing-script/vietnamese-500.css';
import '@fontsource/dancing-script/latin-700.css';
import '@fontsource/dancing-script/latin-ext-700.css';
import '@fontsource/dancing-script/vietnamese-700.css';
import { THANKS_LETTERS } from '../../../config/thanksLetter';
import type { UiActions } from '../store';
import { Pop } from './NoticeModal';

/** Thư cảm ơn giấy thủ công sau khảo sát Trang 1 hoặc cuối game. */
export function ThanksLetter({ placement, a }: { placement: 'page1' | 'demo_end'; a: UiActions }) {
  const letter = THANKS_LETTERS[placement];
  return (
    <Pop class="g-card g-letter" testid="thanks-letter">
      <div class="g-letter-stage">
        <div class="g-envelope" aria-hidden="true">
          <svg class="g-envelope-base" viewBox="0 0 500 320" role="presentation">
            <rect x="4" y="4" width="492" height="312" rx="20" fill="#F3E5C8" stroke="#5C4028" stroke-width="2" />
            <path d="M7 12 Q7 7 14 7 H486 Q493 7 493 12 L270 165 Q250 179 230 165 Z" fill="#E6D3B1" stroke="#5C4028" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M7 104 Q7 98 13 102 L250 273 487 102 Q493 98 493 104 V294 Q493 313 474 313 H26 Q7 313 7 294 Z" fill="#F3E5C8" stroke="#5C4028" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M15 105 Q18 102 23 106 L250 269 477 106 Q482 102 485 105" fill="none" stroke="#5C4028" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </div>
        <span class="g-envelope-stamp" aria-hidden="true">
          <svg viewBox="0 0 32 32" role="presentation">
            <path d="M7 24C5 15 11 7 23 6c1 10-3 19-12 21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M8 24 20 11m-7 8-1-6m4 2 6 1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
            <circle cx="25" cy="7" r="1.5" fill="#F5B841" />
          </svg>
        </span>
        <span class="g-envelope-seal" aria-hidden="true">✦</span>
        <article class="g-letter-paper">
          <div class="g-letter-body">
            <p class="g-letter-greeting">{letter.greeting}</p>
            {letter.paragraphs.map((text) => <p key={text}>{text}</p>)}
            <p class="g-letter-guidance">{letter.guidance}</p>
            <p class="g-letter-end">{letter.closing}<br /><span class="g-letter-sign">{letter.signature}</span></p>
          </div>
          <button class="primary" data-act="letter-close" onClick={a.closeThanksLetter}>{letter.close}</button>
        </article>
      </div>
    </Pop>
  );
}
