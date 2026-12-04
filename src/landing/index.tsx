import { render } from 'preact';
// Lora: chữ có chân đủ dấu tiếng Việt (Georgia trên Windows thiếu ồ, ề, ố nên dấu bị tách khỏi chữ)
import '@fontsource/lora/latin-500.css';
import '@fontsource/lora/vietnamese-500.css';
import '@fontsource/lora/latin-500-italic.css';
import '@fontsource/lora/vietnamese-500-italic.css';
import './landing.css';
import { Landing } from './Landing';

/** Dựng landing vào #app. Trang này cuộn như trang web thường (khác game: body.game cố định khung hình). */
export function mountLanding(app: HTMLElement): void {
  document.body.classList.add('landing');
  app.innerHTML = '';
  render(<Landing />, app);
}
