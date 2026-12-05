/** Trang chủ (landing) của Vùng Ký Ức. Dựng từ bản nháp của chủ dự án; không kéo three.js hay gói game vào. */
import { useEffect, useState } from 'preact/hooks';
import { readIdentity, type Identity } from '../account/identity';
import { currentInApp, inAppDismissed, type InApp } from '../game/inApp';
import { FRIENDS, MEMORIES, MEMORY_BUTTONS, TEXT } from './content';
import { count, countLanding } from './counters';
import { InAppDialog, LoginDialog, SignupDialog } from './AccountDialog';
import { PLAY_URL, signOut, startGuest } from './session';
import { DevTools } from './DevTools';

type Dialog = null | 'signup' | 'login' | 'inapp';

function Hero({ identity, onCta, onGuest, onLogin, onResume, onLogout, busy }: {
  identity: Identity | null; onCta(): void; onGuest(): void; onLogin(): void; onResume(): void; onLogout(): void; busy: boolean;
}) {
  return (
    <section class="lp-hero" aria-labelledby="lp-game">
      <img class="lp-hero-art" src="/landing/hero.webp" width="1280" height="545" alt={TEXT.heroAlt} fetchpriority="high" decoding="async" />
      <div class="lp-veil" />
      <div class="lp-wrap">
        <header class="lp-bar">
          <a class="lp-brand" href="#dau-trang"><i class="lp-fold" aria-hidden="true" />Vùng Ký Ức</a>
          <nav aria-label="Các phần trên trang"><a href="#ky-vat">Kỷ vật</a><a href="#luu-but">Lưu bút</a><a href="#du-an">Dự án</a></nav>
        </header>
        <div class="lp-opening">
          <h1 id="lp-game">Vùng <em>Ký Ức</em></h1>
          <p class="lp-lead">{TEXT.lead}</p>
          {identity ? (
            <div class="lp-cta" data-testid="has-identity">
              <button type="button" class="lp-btn" data-testid="resume" onClick={onResume}><i class="lp-playmark" aria-hidden="true" />{TEXT.resume}</button>
              <p class="lp-who">{identity.mode === 'account' ? 'Bạn đang chơi bằng tài khoản của mình.' : 'Bạn đang chơi thử, không tài khoản.'}</p>
              <div class="lp-small">
                {identity.mode === 'guest'
                  ? <><button type="button" class="lp-link" data-testid="cta" onClick={onCta}>Tạo tài khoản</button><button type="button" class="lp-link" data-testid="login" onClick={onLogin}>{TEXT.login}</button></>
                  : <button type="button" class="lp-link" data-testid="logout" disabled={busy} onClick={onLogout}>{busy ? 'Đang đăng xuất…' : TEXT.logout}</button>}
              </div>
            </div>
          ) : (
            <div class="lp-cta">
              <button type="button" class="lp-btn" data-testid="cta" onClick={onCta}><i class="lp-playmark" aria-hidden="true" />{TEXT.cta}</button>
              <div class="lp-small">
                <button type="button" class="lp-link" data-testid="guest" onClick={onGuest}>{TEXT.guest}</button>
                <button type="button" class="lp-link" data-testid="login" onClick={onLogin}>{TEXT.login}</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function Landing() {
  const [identity, setIdentity] = useState<Identity | null>(readIdentity);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [inApp, setInApp] = useState<InApp | null>(null);
  const [mem, setMem] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => { countLanding(); }, []);

  const cta = () => {
    count('cta');
    const found = inAppDismissed() ? null : currentInApp();
    setInApp(found);
    setDialog(found ? 'inapp' : 'signup');
  };
  const guest = () => { void startGuest(identity); };
  const logout = async () => { setBusy(true); await signOut(identity); setIdentity(null); setBusy(false); };
  const m = MEMORIES[mem];

  return (
    <div class="lp" id="dau-trang">
      <a class="lp-skip" href="#ky-vat">Đến phần kỷ vật</a>
      <main>
        <Hero identity={identity} busy={busy} onCta={cta} onGuest={guest} onLogin={() => setDialog('login')} onResume={() => location.assign(PLAY_URL)} onLogout={() => void logout()} />
        <section id="ky-vat" class="lp-wrap lp-pad">
          <div class="lp-section-head"><h2>Hộp kỷ vật</h2><p>Chọn một món đồ để mở lại một trang ký ức.</p></div>
          <div class="lp-spread">
            <div class="lp-shelf" role="group" aria-label="Chọn kỷ vật">
              {MEMORY_BUTTONS.map((label, i) => (
                <button key={label} type="button" class="lp-item" aria-controls="ky-uc" aria-pressed={i === mem} onClick={() => setMem(i)}><small aria-hidden="true">{`0${i + 1}`}</small>{label}</button>
              ))}
            </div>
            <div id="ky-uc" class="lp-memory" aria-live="polite" aria-atomic="true">
              <img src={`/landing/${m.key}.webp`} width="960" height="540" loading="lazy" decoding="async" alt={m.alt} />
              <div class="lp-caption"><span class="lp-ink">{m.date}</span><h3>{m.title}</h3><p>{m.story}</p></div>
            </div>
          </div>
        </section>
        <section id="luu-but" class="lp-friends">
          <div class="lp-wrap lp-pad lp-two">
            <div><h2>Tụi mình hồi đó</h2><p class="lp-lede">Bốn đứa bạn. Còn chỗ thứ năm trong trang lưu bút, tụi mình chừa cho bạn.</p></div>
            <dl class="lp-roll">{FRIENDS.map(([n, d]) => <div class="lp-person" key={n}><dt>{n}</dt><dd>{d}</dd></div>)}</dl>
          </div>
        </section>
        <section id="du-an" class="lp-wrap lp-pad lp-two lp-project">
          <h2>Chuyện của nhóm UEH</h2>
          <div><p>{TEXT.project1}</p><p>{TEXT.project2}</p></div>
        </section>
        <section class="lp-ending">
          <div class="lp-wrap lp-pad lp-ending-in">
            <div><h2>{TEXT.endingTitle}</h2><p>{TEXT.endingLine}</p></div>
            <div class="lp-cta lp-cta-end">
              {identity
                ? <button type="button" class="lp-btn" onClick={() => location.assign(PLAY_URL)}><i class="lp-playmark" aria-hidden="true" />{TEXT.resume}</button>
                : <><button type="button" class="lp-btn" data-testid="cta-end" onClick={cta}><i class="lp-playmark" aria-hidden="true" />{TEXT.cta}</button>
                  <div class="lp-small"><button type="button" class="lp-link" onClick={guest}>{TEXT.guest}</button></div></>}
            </div>
          </div>
        </section>
        {__DEV_TOOLS__ && <div class="lp-wrap lp-pad"><DevTools /></div>}
      </main>
      <footer class="lp-wrap lp-foot"><span>Vùng Ký Ức · Nhóm sinh viên UEH</span><a href="#dau-trang">Về đầu trang ↑</a></footer>
      {dialog === 'inapp' && inApp && <InAppDialog inApp={inApp} onClose={() => setDialog(null)} onContinue={() => setDialog('signup')} />}
      {dialog === 'signup' && <SignupDialog onClose={() => setDialog(null)} onGuest={guest} onLogin={() => setDialog('login')} />}
      {dialog === 'login' && <LoginDialog onClose={() => setDialog(null)} onGuest={guest} onSignup={() => setDialog('signup')} />}
    </div>
  );
}
