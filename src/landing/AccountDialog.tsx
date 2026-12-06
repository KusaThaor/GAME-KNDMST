/** Hộp đăng ký / đăng nhập / mời mở bằng Chrome-Safari của landing. Dùng <dialog> gốc: Esc đóng, giữ tiêu điểm trong hộp. */
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { callAuth } from '../account/api';
import { writeIdentity } from '../account/identity';
import { CONSENT_BOXES, CONSENT_BUTTONS, CONSENT_VERSION, INTRO_CONSENT, NOTICE, SIGNUP_HINTS } from '../config/consent';
import { INAPP } from '../config/mobile';
import { chromeIntentUrl, dismissInApp, type InApp } from '../game/inApp';
import { PASSWORD_MAX, PASSWORD_MIN, normalizeUsername, usernameProblem, type AuthResponse } from '../../shared/api';
import { Envelope } from './Deco';
import { authMessage } from './messages';
import { PLAY_URL, flushCurrent, hasGuestSave } from './session';

export function Modal({ title, id, onClose, children }: { title: string; id: string; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const fire = () => closeRef.current();
    d.addEventListener('close', fire);
    if (!d.open) d.showModal();
    // gỡ nghe trước khi đóng: chuyển hộp này sang hộp khác thì không được kích hoạt onClose của hộp cũ
    return () => { d.removeEventListener('close', fire); if (d.open) d.close(); };
  }, []);
  return (
    <dialog ref={ref} class="lp-dialog" aria-labelledby={`${id}-t`} data-testid={id}>
      <div class="lp-sheet">
        <div class="lp-dialoghead">
          <Envelope />
          <h2 id={`${id}-t`}>{title}</h2>
          <button type="button" class="lp-close" aria-label="Đóng" onClick={onClose}>×</button>
        </div>
        <div class="lp-dialogbody">{children}</div>
      </div>
    </dialog>
  );
}

/** Bảng thông báo: cuộn được, chữ lấy từ config/consent.ts. */
export function NoticeBox() {
  const ref = useRef<HTMLElement>(null);
  const [more, setMore] = useState(true);            // thông báo luôn dài hơn khung; đo lúc cuộn (lúc dựng thì hộp chưa mở)
  const check = () => { const e = ref.current; if (e) setMore(e.scrollTop + e.clientHeight < e.scrollHeight - 24); };
  return (
    <div class="lp-noticebox">
    <section ref={ref} onScroll={check} class="lp-notice" tabIndex={0} aria-label="Thông báo về dữ liệu của dự án" data-testid="notice">
      <h3>{NOTICE.title}</h3>
      {NOTICE.intro.map((t) => <p key={t}>{t}</p>)}
      {NOTICE.sections.map((s) => (
        <div key={s.title}>
          <h4>{s.title}</h4>
          {s.paragraphs?.map((p) => <p key={p}>{p}</p>)}
          {s.bullets && <ul>{s.bullets.map((b) => <li key={b}>{b}</li>)}</ul>}
          {s.numbered && <ol>{s.numbered.map((b) => <li key={b}>{b}</li>)}</ol>}
          {s.after?.map((p) => <p key={p}>{p}</p>)}
        </div>
      ))}
    </section>
    {more && <button type="button" class="lp-more" data-testid="notice-more" onClick={() => ref.current?.scrollBy({ top: ref.current.clientHeight - 70 })}>Cuộn để đọc tiếp ↓</button>}
    </div>
  );
}

function PasswordField({ label, hint, autoComplete, value, onInput, id }: { label: string; hint?: string; autoComplete: string; value: string; onInput: (v: string) => void; id: string }) {
  const [show, setShow] = useState(false);
  return (
    <div class="lp-field">
      <label for={id}>{label}</label>
      <input id={id} name="password" type={(show ? 'text' : 'password') as 'text'} autoComplete={autoComplete} value={value} maxLength={PASSWORD_MAX}
        autoCapitalize="none" spellcheck={false} onInput={(e) => onInput((e.target as HTMLInputElement).value)} aria-describedby={hint ? `${id}-h` : undefined} />
      {hint && <p class="lp-hint" id={`${id}-h`}>{hint}</p>}
      <label class="lp-check lp-show"><input type="checkbox" checked={show} onChange={(e) => setShow((e.target as HTMLInputElement).checked)} /><span>Hiện mật khẩu</span></label>
    </div>
  );
}

function UsernameField({ value, onInput, hint, autoComplete, id }: { value: string; onInput: (v: string) => void; hint?: string; autoComplete: string; id: string }) {
  return (
    <div class="lp-field">
      <label for={id}>Tên đăng nhập</label>
      <input id={id} name="username" type="text" autoComplete={autoComplete} value={value} maxLength={40} autoCapitalize="none" autoCorrect="off"
        spellcheck={false} onInput={(e) => onInput((e.target as HTMLInputElement).value)} aria-describedby={hint ? `${id}-h` : undefined} />
      {hint && <p class="lp-hint" id={`${id}-h`}>{hint}</p>}
    </div>
  );
}

/** Đăng nhập/đăng ký thành công → ghi cách chơi rồi vào game. */
async function enter(r: Extract<AuthResponse, { ok: true }>): Promise<boolean> {
  if (!r.session) return false;
  await flushCurrent();                                     // đang chơi thử mà tạo tài khoản: gửi nốt số đếm của lần chơi thử
  writeIdentity({ mode: 'account', slot: r.session.slot, research: r.session.research });
  location.assign(PLAY_URL);
  return true;
}

export function SignupDialog({ onClose, onLogin }: { onClose: () => void; onLogin: () => void }) {
  const [user, setUser] = useState(''), [pass, setPass] = useState('');
  const [age16, setAge16] = useState(false), [account, setAccount] = useState(false), [research, setResearch] = useState(false);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [notice, setNotice] = useState(false);
  const refs = { age16: useRef<HTMLInputElement>(null), account: useRef<HTMLInputElement>(null) };

  const submit = async (e: Event) => {
    e.preventDefault();
    if (busy) return;
    const missing: string[] = [];
    if (!age16) missing.push('ô "Mình từ đủ 16 tuổi"');
    if (!account) missing.push('ô "Mình đã đọc thông báo và đồng ý lưu tài khoản"');
    if (missing.length) {
      setError(`Bạn chưa tích ${missing.join(' và ')}. Hai ô này cần để tạo tài khoản. Nếu chưa đủ 16 tuổi, hãy bấm "Quay lại" rồi chọn "Bỏ qua".`);
      (age16 ? refs.account : refs.age16).current?.focus();
      return;
    }
    const name = normalizeUsername(user);
    if (usernameProblem(name)) { setError(authMessage('bad_username')); document.getElementById('su-user')?.focus(); return; }
    if (pass.length < PASSWORD_MIN || pass.length > PASSWORD_MAX) { setError(authMessage('bad_password')); document.getElementById('su-pass')?.focus(); return; }
    setError(''); setBusy(true);
    const r = await callAuth({ action: 'signup', username: name, password: pass, consent: { age16, account, research }, consent_version: CONSENT_VERSION });
    if (r.ok && await enter(r)) return;
    setBusy(false);
    setError(r.ok ? authMessage('unavailable') : authMessage(r.error, r.retry_after_s));
  };

  return (
    <Modal id="signup" title="Tạo tài khoản" onClose={onClose}>
      <form class="lp-form" onSubmit={submit} noValidate>
        {hasGuestSave() && <p class="lp-info" data-testid="fresh-start">Máy này đang có tiến trình chơi thử. Tài khoản mới sẽ chơi lại từ đầu.</p>}
        <UsernameField id="su-user" value={user} onInput={setUser} hint={SIGNUP_HINTS.username} autoComplete="username" />
        <PasswordField id="su-pass" label="Mật khẩu" value={pass} onInput={setPass} autoComplete="new-password" hint={`${SIGNUP_HINTS.password} ${SIGNUP_HINTS.no_recovery}`} />
        <label class="lp-check"><input ref={refs.age16} type="checkbox" name="age16" checked={age16} aria-invalid={!age16 && !!error} onChange={(e) => setAge16((e.target as HTMLInputElement).checked)} /><span>{CONSENT_BOXES.age16}</span></label>
        <label class="lp-check"><input ref={refs.account} type="checkbox" name="account" checked={account} aria-invalid={!account && !!error} onChange={(e) => setAccount((e.target as HTMLInputElement).checked)} /><span>{CONSENT_BOXES.account}</span></label>
        <label class="lp-check"><input type="checkbox" name="research" checked={research} onChange={(e) => setResearch((e.target as HTMLInputElement).checked)} /><span>{CONSENT_BOXES.research}</span></label>
        <button type="button" class="lp-link" data-testid="review-notice" aria-expanded={notice} onClick={() => setNotice(!notice)}>{INTRO_CONSENT.review}</button>
        {notice && <NoticeBox />}
        {error && <p class="lp-error" role="alert" data-testid="auth-error">{error}</p>}
        <div class="lp-actions">
          <button type="submit" class="lp-btn" data-testid="signup-submit" disabled={busy}>{busy ? 'Đang tạo tài khoản…' : CONSENT_BUTTONS.signup}</button>
          <button type="button" class="lp-link" data-testid="to-login" onClick={onLogin}>Đã có tài khoản? Đăng nhập</button>
          <button type="button" class="lp-link" data-testid="signup-back" onClick={onClose}>Quay lại</button>
        </div>
      </form>
    </Modal>
  );
}

export function LoginDialog({ onClose, onSignup }: { onClose: () => void; onSignup: () => void }) {
  const [user, setUser] = useState(''), [pass, setPass] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const submit = async (e: Event) => {
    e.preventDefault();
    if (busy) return;
    const name = normalizeUsername(user);
    if (!name) { setError('Bạn chưa nhập tên đăng nhập.'); document.getElementById('li-user')?.focus(); return; }
    if (!pass) { setError('Bạn chưa nhập mật khẩu.'); document.getElementById('li-pass')?.focus(); return; }
    setError(''); setBusy(true);
    const r = await callAuth({ action: 'login', username: name, password: pass });
    if (r.ok && await enter(r)) return;
    setBusy(false);
    setError(r.ok ? authMessage('unavailable') : authMessage(r.error, r.retry_after_s));
  };
  return (
    <Modal id="login" title="Đăng nhập" onClose={onClose}>
      <form class="lp-form" onSubmit={submit} noValidate>
        <UsernameField id="li-user" value={user} onInput={setUser} autoComplete="username" />
        <PasswordField id="li-pass" label="Mật khẩu" value={pass} onInput={setPass} autoComplete="current-password" />
        {error && <p class="lp-error" role="alert" data-testid="auth-error">{error}</p>}
        <div class="lp-actions">
          <button type="submit" class="lp-btn" data-testid="login-submit" disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập và chơi'}</button>
          <button type="button" class="lp-link" data-testid="to-signup" onClick={onSignup}>Chưa có tài khoản? Tạo tài khoản</button>
        </div>
      </form>
    </Modal>
  );
}

/** Link mở lại chính landing này trong Chrome/Safari: thêm from=inapp (không đếm landing lần nữa), giữ src. */
export function externalUrl(): string {
  const u = new URL(location.href);
  u.hash = ''; u.searchParams.set('from', 'inapp');
  return u.toString();
}

/** Lời mời mở bằng Chrome/Safari, hiện TRƯỚC khi tạo tài khoản (tài khoản/tiến trình ở trình duyệt nhúng không theo sang). */
export function InAppDialog({ inApp, onContinue, onClose }: { inApp: InApp; onContinue: () => void; onClose: () => void }) {
  const text = INAPP[inApp.platform];
  const link = inApp.platform === 'android' ? chromeIntentUrl(externalUrl()) : null;
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(externalUrl()); setCopied(true); } catch { /* không có quyền: đã có hướng dẫn bên trên */ } };
  return (
    <Modal id="inapp" title={text.title} onClose={onClose}>
      <div class="lp-form" data-app={inApp.app} data-platform={inApp.platform}>
        <p>{text.how} {INAPP.note}</p>
        <div class="lp-actions">
          {link && <a class="lp-btn" data-testid="inapp-open" href={link}>{INAPP.android.open}</a>}
          {inApp.platform === 'ios' && <button type="button" class="lp-btn" data-testid="inapp-copy" onClick={copy}>{copied ? 'Đã sao chép liên kết' : 'Sao chép liên kết'}</button>}
          <button type="button" class="lp-btn lp-btn-ghost" data-testid="inapp-stay" onClick={() => { dismissInApp(); onContinue(); }}>{INAPP.close}</button>
        </div>
      </div>
    </Modal>
  );
}
