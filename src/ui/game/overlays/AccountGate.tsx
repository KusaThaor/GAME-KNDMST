/** Màn chọn trước khi nhập tên: tạo tài khoản / đăng nhập / bỏ qua (chơi khách trên máy này). Dùng lại hộp đăng ký–đăng nhập của landing. */
import { useState } from 'preact/hooks';
import '../../../landing/landing.css';
import './accountGate.css';
import { ACCOUNT_GATE } from '../../../config/consent';
import { LoginDialog, SignupDialog } from '../../../landing/AccountDialog';
import type { UiActions } from '../store';

export function AccountGate({ a }: { a: UiActions }) {
  const [view, setView] = useState<'choice' | 'signup' | 'login'>('choice');
  return (
    <div class="lp g-gate" data-testid="account-gate">
      <div class="g-gate-card" role="group" aria-labelledby="g-gate-t">
        <h2 id="g-gate-t">{ACCOUNT_GATE.title}</h2>
        <p>{ACCOUNT_GATE.lead}</p>
        <button type="button" class="g-gate-main" data-testid="gate-signup" onClick={() => setView('signup')}>{ACCOUNT_GATE.signup}</button>
        <button type="button" class="g-gate-link" data-testid="gate-login" onClick={() => setView('login')}>{ACCOUNT_GATE.login}</button>
        <button type="button" class="g-gate-skip" data-testid="gate-skip" onClick={a.accountGateSkip}>{ACCOUNT_GATE.skip}</button>
        <p class="g-gate-note">{ACCOUNT_GATE.skip_note}</p>
      </div>
      {view === 'signup' && <SignupDialog onClose={() => setView('choice')} onLogin={() => setView('login')} />}
      {view === 'login' && <LoginDialog onClose={() => setView('choice')} onSignup={() => setView('signup')} />}
    </div>
  );
}
