/** Trang đọc chính sách dữ liệu (/chinh-sach-du-lieu) và điều khoản (/dieu-khoan). Cùng nguồn chữ với hộp thông báo: src/config/consent.ts.
 *  Trang này KHÔNG gọi bộ đếm landing (không gửi gì lên /api/go). */
import { useEffect } from 'preact/hooks';
import { TERMS } from '../config/consent';
import { NoticeBox } from './AccountDialog';
import { AirMail } from './Deco';
import { SiteFooter } from './SiteFooter';

export type PolicyKind = 'privacy' | 'terms';
export const POLICY_PATHS: Record<string, PolicyKind> = { '/chinh-sach-du-lieu': 'privacy', '/dieu-khoan': 'terms' };

export function PolicyPage({ kind }: { kind: PolicyKind }) {
  const title = kind === 'privacy' ? 'Chính sách dữ liệu' : TERMS.title;
  useEffect(() => { document.title = `${title} · Vùng Ký Ức`; }, [title]);
  return (
    <div class="lp lp-policy">
      <AirMail />
      <div class="lp-wrap"><header class="lp-bar"><a class="lp-brand" href="/">Vùng Ký Ức</a></header></div>
      <main class="lp-wrap lp-doc">
        <h1 data-testid="policy-title">{title}</h1>
        {kind === 'privacy'
          ? <NoticeBox />
          : <div class="lp-terms" data-testid="terms">{TERMS.paragraphs.map((p) => <p key={p}>{p}</p>)}</div>}
        <p class="lp-doc-back"><a class="lp-btn" data-testid="policy-home" href="/">Về trang chủ</a></p>
      </main>
      <SiteFooter />
    </div>
  );
}
