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
      {/* Phong thư mở nắp rồi nhường chỗ cho lá thư (chỉ trang trí, không bắt bấm). */}
      <div class="g-envelope" aria-hidden="true"><span class="g-envelope-flap" /><span class="g-envelope-seal">♥</span></div>
      <div class="g-letter-body">
        <p class="g-letter-greeting">{THANKS_LETTER.greeting(name.trim() || THANKS_LETTER.fallback_name)}</p>
        {THANKS_LETTER.paragraphs.map((text) => <p key={text}>{text}</p>)}
        <p class="g-letter-end">{THANKS_LETTER.closing}<br /><span class="g-letter-sign">{THANKS_LETTER.signature}</span></p>
      </div>
      <button class="primary" data-act="letter-close" onClick={a.closeThanksLetter}>{THANKS_LETTER.close}</button>
    </Pop>
  );
}
