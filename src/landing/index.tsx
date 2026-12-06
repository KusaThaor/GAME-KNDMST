import { render } from 'preact';
// Lora: chữ có chân đủ dấu tiếng Việt (Georgia trên Windows thiếu ồ, ề, ố nên dấu bị tách khỏi chữ)
import '@fontsource/lora/latin-500.css';
import '@fontsource/lora/vietnamese-500.css';
import '@fontsource/lora/latin-500-italic.css';
import '@fontsource/lora/vietnamese-500-italic.css';
// Patrick Hand: chỉ cho chú thích ngắn (ngày tháng trên kỷ vật)
import '@fontsource/patrick-hand/latin-400.css';
import '@fontsource/patrick-hand/vietnamese-400.css';
import './landing.css';
import { Landing } from './Landing';
import { PolicyPage, type PolicyKind } from './PolicyPage';

/** Dựng landing vào #app. Trang này cuộn như trang web thường (khác game: body.game cố định khung hình). */
export function mountLanding(app: HTMLElement): void {
  document.body.classList.add('landing');
  app.innerHTML = '';
  render(<Landing />, app);
}

/** Trang chính sách / điều khoản: cùng phong cách, không đếm landing. */
export function mountPolicy(app: HTMLElement, kind: PolicyKind): void {
  document.body.classList.add('landing');
  app.innerHTML = '';
  render(<PolicyPage kind={kind} />, app);
}
