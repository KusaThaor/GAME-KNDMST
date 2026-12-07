/** Hộp đăng ký / đăng nhập / mời mở bằng Chrome-Safari của landing. Dùng <dialog> gốc: Esc đóng, giữ tiêu điểm trong hộp. */
import type { ComponentChildren } from 'preact';
import { createContext } from 'preact';
import { useContext, useEffect, useRef, useState } from 'preact/hooks';
import { callAuth } from '../account/api';
import { writeIdentity } from '../account/identity';
import { CONSENT_BOXES, CONSENT_BUTTONS, CONSENT_VERSION, NOTICE, SIGNUP_HINTS } from '../config/consent';
import { INAPP } from '../config/mobile';
import { chromeIntentUrl, dismissInApp, type InApp } from '../game/inApp';
import { PASSWORD_MAX, PASSWORD_MIN, normalizeUsername, usernameProblem, type AuthResponse } from '../../shared/api';
import { Envelope } from './Deco';
import { authMessage } from './messages';
import { latchReached, signupMissing } from './readGate';
import { PLAY_URL, flushCurrent, hasGuestSave } from './session';

const ScrollCtx = createContext<{ current: HTMLElement | null }>({ current: null });

// khóa cuộn trang nền khi có hộp mở (đếm để hộp này chuyển sang hộp khác không nhả khóa sớm); nhớ phần tử đã mở hộp để trả focus
let locks = 0, savedOverflow = '', opener: HTMLElement | null = null;
function lockPage() {
  if (locks++ === 0) { savedOverflow = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden'; }
}
function unlockPage() {
  if (--locks <= 0) { locks = 0; document.documentElement.style.overflow = savedOverflow; }
}

/** Phần tử nhận Tab trong hộp (theo thứ tự DOM): bỏ disabled, tabindex âm, phần tử ẩn. */
function tabbables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex]'))
    .filter((el) => !(el as HTMLButtonElement).disabled && el.tabIndex >= 0 && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden');
}
/** <dialog> gốc để Tab đi tiếp ra thanh địa chỉ: tới phần tử cuối thì quay về đầu và ngược lại. */
function trapTab(d: HTMLElement, e: KeyboardEvent) {
  if (e.key !== 'Tab' || e.defaultPrevented) return;
  const list = tabbables(d);
  if (!list.length) { e.preventDefault(); return; }
  const first = list[0], last = list[list.length - 1], a = document.activeElement;
  const outside = !a || !d.contains(a) || a === d;
  if (e.shiftKey ? (a === first || outside) : (a === last || outside)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
}

/** Hộp thoại: tiêu đề + nút đóng cố định, MỘT vùng cuộn (.modal-scroll, focus được bằng bàn phím). */
export function Modal({ title, id, onClose, children }: { title: string; id: string; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const active = document.activeElement as HTMLElement | null;
    if (active && active !== document.body && !active.closest('dialog')) opener = active;   // hộp mở từ hộp khác thì giữ phần tử mở đầu tiên
    lockPage();
    const fire = () => closeRef.current();
    const tab = (e: KeyboardEvent) => trapTab(d, e);
    d.addEventListener('close', fire);
    d.addEventListener('keydown', tab);
    if (!d.open) d.showModal();
    // gỡ nghe trước khi đóng: chuyển hộp này sang hộp khác thì không được kích hoạt onClose của hộp cũ
    return () => {
      d.removeEventListener('close', fire); d.removeEventListener('keydown', tab); if (d.open) d.close();
      unlockPage();
      if (locks === 0) { const o = opener; opener = null; if (o && o.isConnected) o.focus(); }
    };
  }, []);
  return (
    <dialog ref={ref} class="lp-dialog modal" aria-labelledby={`${id}-t`} data-testid={id}>
      <div class="lp-sheet">
        <div class="lp-dialoghead modal-head">
          <Envelope />
          <h2 id={`${id}-t`}>{title}</h2>
          <button type="button" class="lp-close" aria-label="Đóng" onClick={onClose}>×</button>
        </div>
        <div class="lp-dialogbody modal-scroll" ref={scrollRef} tabIndex={0} aria-label={title} data-testid={`${id}-scroll`}>
          <ScrollCtx.Provider value={scrollRef}>{children}</ScrollCtx.Provider>
        </div>
      </div>
    </dialog>
  );
}

/** Đã cuộn tới cuối văn bản chưa: sentinel đặt ngay sau dòng cuối. Cờ chỉ lên. Kiểm lại khi mở, fonts.ready, resize, orientationchange, cuộn. */
export function useReadEnd(): { reached: boolean; endRef: { current: HTMLDivElement | null } } {
  const root = useContext(ScrollCtx);
  const endRef = useRef<HTMLDivElement>(null);
  const [reached, setReached] = useState(false);
  useEffect(() => {
    const r = root.current, s = endRef.current;
    if (!r || !s) return;
    const check = () => {
      if (!r.clientHeight) return;                                 // hộp chưa mở / đang ẩn
      const visible = s.getBoundingClientRect().top <= r.getBoundingClientRect().bottom + 1;
      setReached((p) => latchReached(p, visible));
    };
    let io: IntersectionObserver | undefined;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) setReached((p) => latchReached(p, true)); }, { root: r, threshold: 0 });
      io.observe(s);
    }
    const raf = requestAnimationFrame(check);
    void document.fonts?.ready.then(check);
    r.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      cancelAnimationFrame(raf); io?.disconnect();
      r.removeEventListener('scroll', check); window.removeEventListener('resize', check); window.removeEventListener('orientationchange', check);
    };
  }, [root]);
  return { reached, endRef };
}

/** Điểm đánh dấu cuối văn bản + dòng hướng dẫn khi chưa tới cuối. */
export function ReadEnd({ reached, endRef }: { reached: boolean; endRef: { current: HTMLDivElement | null } }) {
  return (
    <>
      <div class="read-end" ref={endRef} aria-hidden="true" />
      {!reached && <p class="read-hint lp-hint" data-testid="read-hint">{READ_HINT}</p>}
    </>
  );
}
const READ_HINT = 'Cuộn đến cuối để xác nhận';

/** Văn bản thông báo (chữ lấy từ config/consent.ts). Không có khung cuộn riêng: cuộn chung với hộp. */
export function NoticeBox() {
  return (
    <section class="lp-notice" aria-label="Thông báo về dữ liệu của dự án" data-testid="notice">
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

/**
 * Cờ "mang tiến độ khách sang tài khoản vừa tạo" (= CARRY_FLAG trong account/progressSync.ts; viết lại chuỗi để bundle landing
 * không kéo core/save). MenuModal bật sẵn khi mở hộp; SignupForm bật thêm cho mọi đường khác (landing, bảng Đăng ký trong game)
 * nếu máy có tiến độ khách. game.ts → consumeCarryFlag chép khi ô tài khoản còn trống.
 */
const CARRY_KEY = 'htx.carry.guest';
const carryGuest = (): boolean => { try { return sessionStorage.getItem(CARRY_KEY) === '1'; } catch { return false; } };
/** Bật cờ trước khi gửi đăng ký; trả hàm hoàn tác (đăng ký lỗi → trả cờ về như cũ). */
function armCarry(): () => void {
  let before: string | null = null;
  try {
    before = sessionStorage.getItem(CARRY_KEY);
    if (hasGuestSave()) sessionStorage.setItem(CARRY_KEY, '1');
  } catch { return () => {}; }
  return () => { try { if (before === null) sessionStorage.removeItem(CARRY_KEY); else sessionStorage.setItem(CARRY_KEY, before); } catch { /* */ } };
}

function SignupForm({ onClose, onLogin }: { onClose: () => void; onLogin: () => void }) {
  const [user, setUser] = useState(''), [pass, setPass] = useState('');
  const [age16, setAge16] = useState(false), [account, setAccount] = useState(false), [research, setResearch] = useState(false);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const { reached, endRef } = useReadEnd();
  const missing = signupMissing({ reached, age16, account });   // nút chỉ bật khi đã đọc hết thông báo và tích đủ hai ô; handler vẫn kiểm lại
  const refs = { age16: useRef<HTMLInputElement>(null), account: useRef<HTMLInputElement>(null) };

  const submit = async (e: Event) => {
    e.preventDefault();
    if (busy) return;
    if (missing.length) {
      if (missing.includes('notice')) setError('Bạn cần cuộn đọc hết thông báo ở trên trước khi tích hai ô xác nhận.');
      else {
        const names = missing.map((m) => (m === 'age16' ? 'ô "Mình từ đủ 16 tuổi"' : 'ô "Mình đã đọc thông báo và đồng ý lưu tài khoản"'));
        setError(`Bạn chưa tích ${names.join(' và ')}. Hai ô này cần để tạo tài khoản. Nếu chưa đủ 16 tuổi, hãy bấm "Quay lại" rồi chọn "Bỏ qua".`);
        (age16 ? refs.account : refs.age16).current?.focus();
      }
      return;
    }
    const name = normalizeUsername(user);
    if (usernameProblem(name)) { setError(authMessage('bad_username')); document.getElementById('su-user')?.focus(); return; }
    if (pass.length < PASSWORD_MIN || pass.length > PASSWORD_MAX) { setError(authMessage('bad_password')); document.getElementById('su-pass')?.focus(); return; }
    setError(''); setBusy(true);
    const undoCarry = armCarry();
    const r = await callAuth({ action: 'signup', username: name, password: pass, consent: { age16, account, research }, consent_version: CONSENT_VERSION });
    if (r.ok && await enter(r)) return;
    undoCarry();
    setBusy(false);
    setError(r.ok ? authMessage('unavailable') : authMessage(r.error, r.retry_after_s));
  };

  return (
      <form class="lp-form" onSubmit={submit} noValidate>
        {(carryGuest() || hasGuestSave()) && <p class="lp-info" data-testid="fresh-start">Tiến độ đang chơi trên máy này sẽ được chuyển vào tài khoản mới.</p>}
        <UsernameField id="su-user" value={user} onInput={setUser} hint={SIGNUP_HINTS.username} autoComplete="username" />
        <PasswordField id="su-pass" label="Mật khẩu" value={pass} onInput={setPass} autoComplete="new-password" hint={`${SIGNUP_HINTS.password} ${SIGNUP_HINTS.no_recovery}`} />
        <NoticeBox />
        <ReadEnd reached={reached} endRef={endRef} />
        {reached && <>
          <label class="lp-check"><input ref={refs.age16} type="checkbox" name="age16" checked={age16} aria-invalid={!age16 && !!error} onChange={(e) => setAge16((e.target as HTMLInputElement).checked)} /><span>{CONSENT_BOXES.age16}</span></label>
          <label class="lp-check"><input ref={refs.account} type="checkbox" name="account" checked={account} aria-invalid={!account && !!error} onChange={(e) => setAccount((e.target as HTMLInputElement).checked)} /><span>{CONSENT_BOXES.account}</span></label>
          <label class="lp-check"><input type="checkbox" name="research" checked={research} onChange={(e) => setResearch((e.target as HTMLInputElement).checked)} /><span>{CONSENT_BOXES.research}</span></label>
        </>}
        {error && <p class="lp-error" role="alert" data-testid="auth-error">{error}</p>}
        <div class="lp-actions">
          <button type="submit" class="lp-btn" data-testid="signup-submit" disabled={busy || missing.length > 0}>{busy ? 'Đang tạo tài khoản…' : CONSENT_BUTTONS.signup}</button>
          <button type="button" class="lp-link" data-testid="to-login" onClick={onLogin}>Đã có tài khoản? Đăng nhập</button>
          <button type="button" class="lp-link" data-testid="signup-back" onClick={onClose}>Quay lại</button>
        </div>
      </form>
  );
}

export function SignupDialog({ onClose, onLogin }: { onClose: () => void; onLogin: () => void }) {
  return <Modal id="signup" title="Tạo tài khoản" onClose={onClose}><SignupForm onClose={onClose} onLogin={onLogin} /></Modal>;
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
