/** Chân trang chung của landing và trang chính sách: liên kết chính sách, điều khoản, email liên hệ. */
import { CONSENT_FILL } from '../config/consent';

export function SiteFooter() {
  return (
    <footer class="lp-foot">
      <div class="lp-wrap lp-foot-in">
        <span class="lp-foot-name">Vùng Ký Ức · Nhóm {CONSENT_FILL.group} · UEH</span>
        <nav class="lp-foot-links" aria-label="Thông tin pháp lý">
          <a href="/chinh-sach-du-lieu" data-testid="foot-policy">Chính sách dữ liệu</a>
          <a href="/dieu-khoan" data-testid="foot-terms">Điều khoản</a>
        </nav>
        <p class="lp-foot-mail">Liên hệ: <a href={`mailto:${CONSENT_FILL.email}`} data-testid="foot-email">{CONSENT_FILL.email}</a></p>
      </div>
    </footer>
  );
}
