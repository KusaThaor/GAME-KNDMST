/** Màn chọn trước khi nhập tên: tạo tài khoản / đăng nhập / bỏ qua (chơi khách trên máy này). Dùng lại hộp đăng ký–đăng nhập của landing. */
import { useState } from 'preact/hooks';
import '../../../landing/landing.css';
import './accountGate.css';
import { ACCOUNT_GATE } from '../../../config/consent';
import { LoginDialog, SignupDialog } from '../../../landing/AccountDialog';
import { Envelope } from '../../../landing/Deco';
import type { UiActions } from '../store';

export function AccountGate({ a }: { a: UiActions }) {
  const [view, setView] = useState<'choice' | 'signup' | 'login'>('choice');
  return (
    <div class="lp g-gate" data-testid="account-gate">
      <div class="g-gate-card" role="group" aria-labelledby="g-gate-t">
        <div class="g-gate-sheet">
          <div class="g-gate-text">
            <Envelope class="lp-ico g-gate-ico" />
            <h2 id="g-gate-t">{ACCOUNT_GATE.title}</h2>
          </div>
          <div class="g-gate-actions">
            <div class="g-gate-opt">
              <button type="button" class="g-gate-skip" data-testid="gate-skip" onClick={a.accountGateSkip}>{ACCOUNT_GATE.skip}</button>
              <p class="g-gate-note">{ACCOUNT_GATE.skip_note}</p>
            </div>
            <div class="g-gate-opt">
              <button type="button" class="g-gate-main" data-testid="gate-signup" onClick={() => setView('signup')}>{ACCOUNT_GATE.signup}</button>
              <p class="g-gate-note">{ACCOUNT_GATE.signup_note}</p>
            </div>
            <div class="g-gate-opt">
              <button type="button" class="g-gate-link" data-testid="gate-login" onClick={() => setView('login')}>{ACCOUNT_GATE.login}</button>
            </div>
          </div>
        </div>
      </div>
      {view === 'signup' && <SignupDialog onClose={() => setView('choice')} onLogin={() => setView('login')} />}
      {view === 'login' && <LoginDialog onClose={() => setView('choice')} onSignup={() => setView('signup')} />}
    </div>
  );
}
