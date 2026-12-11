/** Trang chủ (landing) của Vùng Ký Ức. Không kéo three.js hay gói game vào. */
import { useEffect, useState } from 'preact/hooks';
import { readIdentity, type Identity } from '../account/identity';
import { currentInApp, inAppDismissed, type InApp } from '../game/inApp';
import { FRIENDS, MEMORIES, MEMORY_BUTTONS, TEXT } from './content';
import { count, countLanding } from './counters';
import { MotionDialog } from './MotionDialog';
import { InAppDialog, LoginDialog, SignupDialog } from './AccountDialog';
import { IntroConsentDialog } from './IntroConsentDialog';
import { PLAY_URL, signOut } from './session';
import { DevTools } from './DevTools';
import { AirMail, Envelope, Postmark } from './Deco';
import { SiteFooter } from './SiteFooter';
import heroImg from './assets/hero-5-nguoi.jpg';

type Dialog = null | 'intro' | 'signup' | 'login' | 'inapp' | 'motion';
/** Link "Chuyển động & camera" ở trang giới thiệu: chủ dự án ẩn 11/12 (trong game vẫn mở được từ HUD). */
const SHOW_MOTION_LINK = false;

function Hero({ identity, onCta, onSignup, onLogin, onResume, onLogout, onMotion, busy }: {
  identity: Identity | null; onCta(): void; onMotion(): void; onSignup(): void; onLogin(): void; onResume(): void; onLogout(): void; busy: boolean;
}) {
  return (
    <section class="lp-hero" aria-labelledby="lp-game">
      <div class="lp-barline">
        <div class="lp-wrap">
          <header class="lp-bar">
            <a class="lp-brand" href="#dau-trang">Vùng Ký Ức</a>
            <nav aria-label="Các phần trên trang"><a href="#ky-vat">Kỷ vật</a><a href="#luu-but">Lưu bút</a><a href="#du-an">Dự án</a></nav>
          </header>
        </div>
      </div>
      <div class="lp-stage"><img class="lp-hero-art" src={heroImg} width="1024" height="768" alt={TEXT.heroAlt} fetchpriority="high" decoding="async" /></div>
      <div class="lp-band">
        <div class="lp-wrap lp-band-in">
          <h1 id="lp-game">Vùng Ký Ức</h1>
          <p class="lp-lead">{TEXT.lead}</p>
          {identity ? (
            <div class="lp-cta" data-testid="has-identity">
              <button type="button" class="lp-btn lp-stamp" data-testid="resume" onClick={onResume}>{TEXT.resume}</button>
              <div class="lp-small">
                <span class="lp-who">{identity.mode === 'account' ? 'Đang chơi bằng tài khoản.' : 'Đang chơi thử, không tài khoản.'}</span>
                {identity.mode === 'guest'
                  ? <><button type="button" class="lp-link" data-testid="signup-link" onClick={onSignup}>Tạo tài khoản</button><button type="button" class="lp-link" data-testid="login" onClick={onLogin}>{TEXT.login}</button></>
                  : <button type="button" class="lp-link" data-testid="logout" disabled={busy} onClick={onLogout}>{busy ? 'Đang đăng xuất…' : TEXT.logout}</button>}
                {SHOW_MOTION_LINK && <button type="button" class="lp-link" data-testid="motion-link" onClick={onMotion}>Chuyển động &amp; camera</button>}
              </div>
            </div>
          ) : (
            <div class="lp-cta">
              <button type="button" class="lp-btn lp-stamp" data-testid="cta" onClick={onCta}><Envelope />{TEXT.cta}</button>
              <div class="lp-small">
                <button type="button" class="lp-link lp-note" data-testid="login" onClick={onLogin}>Đã có tài khoản? {TEXT.login}</button>
                {SHOW_MOTION_LINK && <button type="button" class="lp-link" data-testid="motion-link" onClick={onMotion}>Chuyển động &amp; camera</button>}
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
    setDialog(found ? 'inapp' : 'intro');
  };
  const logout = async () => { setBusy(true); await signOut(identity); setIdentity(null); setBusy(false); };
  const m = MEMORIES[mem];

  return (
    <div class="lp" id="dau-trang">
      <a class="lp-skip" href="#ky-vat">Đến phần kỷ vật</a>
      <AirMail />
      <main>
        <Hero identity={identity} busy={busy} onCta={cta} onSignup={() => setDialog('signup')} onLogin={() => setDialog('login')} onResume={() => location.assign(PLAY_URL)} onMotion={() => setDialog('motion')} onLogout={() => void logout()} />
        <section id="ky-vat" class="lp-sec">
          <div class="lp-wrap lp-spread">
            <div class="lp-head"><h2>{TEXT.memoryTitle}</h2><p>{TEXT.memoryLine}</p></div>
            <div class="lp-shelf" role="group" aria-label="Chọn kỷ vật">
              {MEMORY_BUTTONS.map((label, i) => (
                <button key={label} type="button" class="lp-item" aria-controls="ky-uc" aria-pressed={i === mem} onClick={() => setMem(i)}><small aria-hidden="true">{`0${i + 1}`}</small>{label}</button>
              ))}
            </div>
            <figure id="ky-uc" class="lp-memory" aria-live="polite" aria-atomic="true">
              <img src={`/landing/${m.key}.webp`} width="960" height="540" loading="lazy" decoding="async" alt={m.alt} />
              <figcaption class="lp-caption"><span class="lp-date">{m.date}</span><h3>{m.title}</h3><p>{m.story}</p></figcaption>
            </figure>
          </div>
        </section>
        <section id="luu-but" class="lp-sec">
          <div class="lp-wrap">
            <div class="lp-head"><h2>{TEXT.friendsTitle}</h2><p>{TEXT.friendsLine}</p></div>
            <dl class="lp-roll">{FRIENDS.map(([n, d]) => <div class="lp-person" key={n}><dt>{n}</dt><dd>{d}</dd></div>)}</dl>
          </div>
        </section>
        <section id="du-an" class="lp-sec">
          <div class="lp-wrap lp-project">
            <Postmark top="MEMORIA" middle="UEH" bottom="2026" />
            <div class="lp-project-text">
              <h2>{TEXT.projectTitle}</h2>
              <p>{TEXT.project1}</p><p>{TEXT.project2}</p>
            </div>
          </div>
        </section>
        <section class="lp-ending">
          <div class="lp-wrap lp-ending-in">
            <div><h2>{TEXT.endingTitle}</h2><p>{TEXT.endingLine}</p></div>
            <div class="lp-cta lp-cta-end">
              {identity
                ? <button type="button" class="lp-btn lp-stamp" onClick={() => location.assign(PLAY_URL)}>{TEXT.resume}</button>
                : <button type="button" class="lp-btn lp-stamp" data-testid="cta-end" onClick={cta}>{TEXT.cta}</button>}
            </div>
          </div>
        </section>
        {__DEV_TOOLS__ && <div class="lp-wrap lp-devwrap"><DevTools /></div>}
      </main>
      <SiteFooter />
      {dialog === 'inapp' && inApp && <InAppDialog inApp={inApp} onClose={() => setDialog(null)} onContinue={() => setDialog('intro')} />}
      {dialog === 'intro' && <IntroConsentDialog onClose={() => setDialog(null)} />}
      {dialog === 'motion' && <MotionDialog onClose={() => setDialog(null)} />}
      {dialog === 'signup' && <SignupDialog onClose={() => setDialog(null)} onLogin={() => setDialog('login')} />}
      {dialog === 'login' && <LoginDialog onClose={() => setDialog(null)} onSignup={() => setDialog('signup')} />}
    </div>
  );
}
