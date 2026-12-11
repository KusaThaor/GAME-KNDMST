import '@fontsource/dancing-script/latin-500.css';
import '@fontsource/dancing-script/latin-ext-500.css';
import '@fontsource/dancing-script/vietnamese-500.css';
import '@fontsource/dancing-script/latin-700.css';
import '@fontsource/dancing-script/latin-ext-700.css';
import '@fontsource/dancing-script/vietnamese-700.css';
import { THANKS_LETTER } from '../../../config/thanksLetter';
import type { UiActions } from '../store';
import { Pop } from './NoticeModal';

/** Lá thư giấy ngà sau khảo sát cuối. Tên người chơi chỉ để hiển thị, không gửi đi đâu. */
export function ThanksLetter({ name, a }: { name: string; a: UiActions }) {
  return (
    <Pop class="g-card g-letter" testid="thanks-letter">
      <div class="g-letter-stage">
        <div class="g-envelope" aria-hidden="true">
          <svg class="g-envelope-base" viewBox="0 0 500 260" role="presentation">
            <path d="M4 4H496V256H4Z" fill="#FAF3E0" stroke="#3B2818" stroke-width="4" />
            <path d="M4 4 250 154 496 4M4 256l182-148m314 148L318 108" fill="none" stroke="#3B2818" stroke-width="4" />
          </svg>
          <div class="g-envelope-flap">
            <svg viewBox="0 0 500 160" role="presentation">
              <path d="M4 4 250 154 496 4Z" fill="#F5E9CE" stroke="#3B2818" stroke-width="4" />
            </svg>
          </div>
          <span class="g-envelope-seal">♥</span>
        </div>
        <article class="g-letter-paper">
          <div class="g-letter-body">
            <p class="g-letter-greeting">{THANKS_LETTER.greeting(name.trim() || THANKS_LETTER.fallback_name)}</p>
            {THANKS_LETTER.paragraphs.map((text) => <p key={text}>{text}</p>)}
            <p class="g-letter-reward">{THANKS_LETTER.reward}</p>
            <p class="g-letter-end">{THANKS_LETTER.closing}<br /><span class="g-letter-sign">{THANKS_LETTER.signature}</span></p>
          </div>
          <button class="primary" data-act="letter-close" onClick={a.closeThanksLetter}>{THANKS_LETTER.close}</button>
        </article>
      </div>
    </Pop>
  );
}
