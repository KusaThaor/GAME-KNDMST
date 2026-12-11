import { useEffect, useRef, useState } from 'preact/hooks';
import { cleanComment } from '../../../shared/comment';
import { normalizeEmail, normalizeZalo, type AnswerValue, type ContactRequest, type SurveyRequest } from '../../../shared/api';
import { readIdentity, saveSuffix, type Identity } from '../../account/identity';
import { CONSENT_VERSION, CONTACT_TEXT } from '../../config/consent';
import { SURVEY, setOfPlacement, surveyQuestions, surveyVisible, type SurveyQuestion } from '../../config/survey';
import { getTmp } from './tmp';

type Answers = Record<string, AnswerValue>;
type Stage = 'a' | 'ab' | 'b';
type Trigger = 'end' | 'menu' | 'return';
type Q<T extends SurveyQuestion['type']> = Extract<SurveyQuestion, { type: T }>;

const EMAIL_HINT = 'Email chưa đúng (ví dụ ten@gmail.com). Sửa lại hoặc để trống ô này.';
const ZALO_HINT = 'Số Zalo chưa đúng (số di động Việt Nam, ví dụ 0912345678). Sửa lại hoặc để trống ô này.';

/**
 * Một mã phiếu cho mỗi (lần chơi trong tab, loại phiếu): Phần A đã lưu sớm, nên mở lại phiếu (huỷ rồi Thoát lại, tải lại trang)
 * phải cập nhật đúng phiếu cũ chứ không thành người thứ hai. Đổi cách chơi thì `tmp` đổi → mã mới.
 */
function attemptFor(placement: string): string {
  const key = `vku.survey.${getTmp()}.${placement}`;
  try {
    const old = sessionStorage.getItem(key);
    if (old) return old;
    const id = crypto.randomUUID();
    sessionStorage.setItem(key, id);
    return id;
  } catch { return crypto.randomUUID(); }
}

/**
 * Đáp án "nhận thông báo" đã gửi sau Trang 1: cuối game không hỏi lại nhưng gửi kèm, để phiếu cuối game vẫn có Phần A.
 * Chỉ giữ trên máy, mỗi ô lưu một khóa — không đưa vào file lưu vì file lưu đồng bộ lên server theo tài khoản.
 */
const page1NotifyKey = (id: Identity | null) => `vku.survey.p1notify${saveSuffix(id)}`;
function readPage1Notify(id: Identity | null): string | null {
  try {
    const v = localStorage.getItem(page1NotifyKey(id));
    return v === 'yes' || v === 'maybe' || v === 'no' ? v : null;
  } catch { return null; }
}
function keepPage1Notify(id: Identity | null, v: AnswerValue | undefined): void {
  try { if (typeof v === 'string') localStorage.setItem(page1NotifyKey(id), v); } catch { /* bị chặn */ }
}

/** Bỏ đáp án của câu đang ẩn (show_if) — gọi sau mỗi lần đổi đáp án. */
function prune(questions: readonly SurveyQuestion[], answers: Answers): Answers {
  const out = { ...answers };
  for (let pass = 0; pass < questions.length; pass++) {
    let changed = false;
    for (const q of questions) if (q.id in out && !surveyVisible(q, out)) { delete out[q.id]; changed = true; }
    if (!changed) break;
  }
  return out;
}

/**
 * Khảo sát cuối game, 2 bước, dựng từ SURVEY (src/config/survey.ts).
 * Bước 1 = Phần A (nhận thông báo; ai chọn Có / Có thể cũng để lại được Email/Zalo → POST /api/contact RIÊNG, không vào phiếu).
 * Bấm Tiếp tục là lưu Phần A ngay (stage 'a'); gửi Phần B dùng cùng attempt_id nên server cập nhật đúng phiếu đó.
 * Bước 2 = Phần B. `placement` là loại phiếu về số liệu, `trigger` là phiếu mở từ đâu.
 */
export function FeedbackForm({ placement, trigger, heading, intro, skip, submitted, cancel, partADone, paidPacks, onlyB = false }: {
  placement: 'demo_end' | 'exit' | 'page1'; trigger: Trigger; /** Đã gửi phiếu sau Trang 1 → chỉ hỏi Phần B. */ onlyB?: boolean; heading?: string; intro?: string;
  skip(): void; /** `full` = đã gửi trọn Phần A + B (không phải bỏ qua Phần B). */ submitted(full: boolean): void; cancel?: () => void; partADone?: () => void; paidPacks?: () => string[];
}) {
  const set = setOfPlacement(placement);
  const qa = surveyQuestions(set, 'a');
  const qb = surveyQuestions(set, 'b');
  const all = [...qa, ...qb];
  const identity = readIdentity();
  const isAccount = identity?.mode === 'account';
  const [attemptId] = useState(() => attemptFor(placement));
  const [step, setStep] = useState<1 | 2>(onlyB ? 2 : 1);
  const page1 = placement === 'page1';                          // một màn: Phần A + câu 2, gửi luôn
  const [carried] = useState(() => (onlyB ? readPage1Notify(identity) : null));   // đáp án Phần A đã trả lời sau Trang 1
  const [answers, setAnswers] = useState<Answers>({});
  const [email, setEmail] = useState('');                      // Email/Zalo KHÔNG đi vào answers, không ghi log
  const [zalo, setZalo] = useState('');
  const [agree, setAgree] = useState(false);
  const [contactFailed, setContactFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const posting = useRef(false);
  const sent = useRef(false);                                  // đã có phiếu nào tới server chưa (pagehide không gửi lại)
  const savedA = useRef('');                                   // đáp án Phần A server đã nhận
  const contactSent = useRef('');                              // giá trị đã gửi /api/contact thành công
  const latest = useRef<Answers>(answers);
  latest.current = answers;

  const contactQ = qa.find((q): q is SurveyQuestion & Q<'contact'> => q.type === 'contact');
  const showContactField = !!contactQ && surveyVisible(contactQ, answers);

  const setAnswer = (id: string, v: AnswerValue | undefined) => {
    const next = { ...answers };
    if (v === undefined || v === '' || (Array.isArray(v) && !v.length)) delete next[id]; else next[id] = v;
    const pruned = prune(all, next);
    if (id === 'notify' && !(v === 'yes' || v === 'maybe')) { setEmail(''); setZalo(''); setAgree(false); setContactFailed(false); setError(''); }   // chọn "Không": xóa cả ô và dấu tick
    setAnswers(pruned);
  };

  function partAAnswers(): Answers {
    const out: Answers = carried ? { notify: carried } : {};
    for (const q of qa) if (q.type !== 'contact' && answers[q.id] !== undefined) out[q.id] = answers[q.id];
    return out;
  }
  function partABAnswers(): Answers {
    const out: Answers = {};
    for (const q of all) {
      if (q.type === 'contact' || !surveyVisible(q, answers)) continue;
      const v = answers[q.id];
      if (v === undefined) continue;
      out[q.id] = typeof v === 'string' && q.type === 'text' ? cleanComment(v).slice(0, q.max_length) : v;
    }
    for (const k of Object.keys(out)) if (out[k] === '') delete out[k];
    return out;
  }

  const review = __DEV_TOOLS__ && new URLSearchParams(location.search).get('review') === '1';
  const bodyFor = (stage: Stage, a: Answers): SurveyRequest => ({
    attempt_id: attemptId, survey_version: SURVEY.version, placement, stage, trigger,
    who: isAccount ? 'account' : 'guest', tmp: getTmp(), answers: a,
  });

  async function postFeedback(stage: Stage, a: Answers): Promise<boolean> {
    if (review) return true;
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST', signal: AbortSignal.timeout(20000), referrerPolicy: 'no-referrer',
        headers: { 'content-type': 'application/json' }, body: JSON.stringify(bodyFor(stage, a)),
      });
      const ok = response.ok && (await response.json().catch(() => null))?.ok === true;
      if (ok) sent.current = true;
      else setError(response.status === 429 ? 'Đã hết hạn mức. Bạn có thể gửi lại sau.' : 'Chưa gửi được. Bạn có thể thử lại.');
      return ok;
    } catch { setError('Chưa gửi được. Hãy kiểm tra kết nối rồi thử lại.'); return false; }
  }

  /** Lưu Phần A ngay khi người chơi xác nhận. Không chặn, không báo lỗi: hỏng thì lúc gửi Phần B / đóng tab gửi lại. */
  async function savePartA(a: Answers): Promise<void> {
    if (review) return;
    const key = JSON.stringify(a);
    if (savedA.current === key) return;
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST', keepalive: true, referrerPolicy: 'no-referrer',
        headers: { 'content-type': 'application/json' }, body: JSON.stringify(bodyFor('a', a)),
      });
      if (response.ok && (await response.json().catch(() => null))?.ok === true) { savedA.current = key; sent.current = true; }
    } catch { /* bỏ qua */ }
  }

  // Đóng tab ở bước 2 khi Phần A chưa tới được server: gửi nốt một lần (server dedupe theo attempt_id).
  useEffect(() => {
    if (review || step !== 2 || (onlyB && !carried)) return;
    const onHide = () => {
      if (sent.current) return;
      sent.current = true;
      const a: Answers = carried ? { notify: carried } : {};
      for (const q of qa) if (q.type !== 'contact' && latest.current[q.id] !== undefined) a[q.id] = latest.current[q.id];
      // fetch keepalive thay sendBeacon: Chrome chặn sendBeacon với Blob application/json (không thuộc loại CORS-safelisted)
      try {
        void fetch('/api/feedback', {
          method: 'POST', keepalive: true, referrerPolicy: 'no-referrer',
          headers: { 'content-type': 'application/json' }, body: JSON.stringify(bodyFor('a', a)),
        }).catch(() => undefined);
      } catch { /* bỏ qua */ }
    };
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, [step]);

  async function postContact(mail: string | null, phone: string | null): Promise<boolean> {
    if (review) return true;
    const key = `${mail ?? ''}|${phone ?? ''}`;
    if (contactSent.current === key) return true;
    try {
      const body: ContactRequest = { who: isAccount ? 'account' : 'guest', ...(mail ? { email: mail } : {}), ...(phone ? { zalo: phone } : {}), agree: true, consent_version: CONSENT_VERSION, tmp: getTmp(), paid_packs: paidPacks?.() ?? [] };
      const response = await fetch('/api/contact', {
        method: 'POST', signal: AbortSignal.timeout(20000), referrerPolicy: 'no-referrer',
        headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
      });
      const res = await response.json().catch(() => null) as { ok?: boolean; error?: string } | null;
      if (res?.ok === true) { contactSent.current = key; return true; }
      setError('Chưa gửi được Email/Zalo. Bạn có thể thử lại, hoặc tiếp tục mà không gửi.');
    } catch { setError('Chưa gửi được Email/Zalo, có thể do mạng. Bạn có thể thử lại, hoặc tiếp tục mà không gửi.'); }
    setContactFailed(true);
    return false;
  }

  const goPartB = () => { setError(''); setContactFailed(false); partADone?.(); setStep(2); };

  async function next() {
    if (posting.current) return;
    setError('');
    if (!answers.notify) { setError('Bạn chọn một đáp án giúp nhóm nhé.'); return; }
    const rawMail = showContactField ? email.trim() : '', rawPhone = showContactField ? zalo.trim() : '';
    const mail = rawMail ? normalizeEmail(rawMail) : null, phone = rawPhone ? normalizeZalo(rawPhone) : null;
    if (rawMail && !mail) { setError(EMAIL_HINT); return; }
    if (rawPhone && !phone) { setError(ZALO_HINT); return; }
    if ((mail || phone) && !agree) { setError('Hãy tick đồng ý nhận tin nếu muốn để lại Email/Zalo, hoặc để trống hai ô.'); return; }
    posting.current = true; setBusy(true);
    try {
      if (!page1) void savePartA(partAAnswers());
      if ((mail || phone) && !(await postContact(mail, phone))) return;
      if (page1) await finishPage1(); else goPartB();
    } finally { posting.current = false; setBusy(false); }
  }

  async function finishPage1() {
    if (await postFeedback('ab', partABAnswers())) { keepPage1Notify(identity, answers.notify); partADone?.(); submitted(true); }
  }

  async function submitAll() {
    if (posting.current) return;
    setError('');
    for (const q of qb) if (q.required && surveyVisible(q, answers) && answers[q.id] === undefined) { setError(`Bạn chưa trả lời: ${q.label}`); return; }
    posting.current = true; setBusy(true);
    const all = partABAnswers();
    if (carried) all.notify = carried;
    const stage: Stage = onlyB && !carried ? 'b' : 'ab';          // 'b' chỉ còn khi máy này không giữ đáp án sau Trang 1
    try { if (await postFeedback(stage, all)) { if (onlyB) partADone?.(); submitted(true); } } finally { posting.current = false; setBusy(false); }
  }

  async function skipPartB() {
    if (posting.current) return;
    if (onlyB) partADone?.();
    if (onlyB && !carried) { skip(); return; }
    posting.current = true; setBusy(true); setError('');
    const a = partAAnswers();
    try { if (savedA.current === JSON.stringify(a) || await postFeedback('a', a)) submitted(false); else skip(); } finally { posting.current = false; setBusy(false); }
  }

  // ---------- trình bày từng loại câu ----------
  const single = (q: Q<'single'> & { id: string; label: string }, cls = '') => (
    <fieldset key={q.id} class={`g-survey-q ${cls}`} data-q={q.id} role="radiogroup">
      <legend>{q.label}</legend>
      {q.options.map((o) => <label key={o.id} class={`g-survey-opt${answers[q.id] === o.id ? ' on' : ''}`}>
        <input type="radio" name={q.id} value={o.id} checked={answers[q.id] === o.id} onChange={() => setAnswer(q.id, o.id)} />
        <span>{o.label}</span>
      </label>)}
    </fieldset>
  );

  const multi = (q: SurveyQuestion & Q<'multi'>) => {
    const chosen = (answers[q.id] as string[] | undefined) ?? [];
    const toggle = (id: string) => {
      let nextSel: string[];
      if (chosen.includes(id)) nextSel = chosen.filter((c) => c !== id);
      else if (id === q.exclusive) nextSel = [id];
      else nextSel = [...chosen.filter((c) => c !== q.exclusive), id];
      setAnswer(q.id, nextSel);
    };
    return <fieldset key={q.id} class="g-survey-q" data-q={q.id}>
      <legend>{q.label}</legend>
      {q.options.map((o) => {
        const on = chosen.includes(o.id);
        const full = !on && o.id !== q.exclusive && chosen.filter((c) => c !== q.exclusive).length >= q.max_choices;
        return <label key={o.id} class={`g-survey-opt${on ? ' on' : ''}${full ? ' off' : ''}`}>
          <input type="checkbox" checked={on} disabled={full} onChange={() => toggle(o.id)} />
          <span>{o.label}</span>
        </label>;
      })}
    </fieldset>;
  };

  const scale = (q: SurveyQuestion & Q<'scale'>) => {
    const cur = typeof answers[q.id] === 'number' ? (answers[q.id] as number) : 0;
    const vals = Array.from({ length: q.max - q.min + 1 }, (_, i) => q.min + i);
    const onKey = (e: KeyboardEvent) => {
      const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      const n = Math.min(q.max, Math.max(q.min, (cur || (d > 0 ? q.min - 1 : q.max + 1)) + d));
      setAnswer(q.id, n);
      queueMicrotask(() => (document.querySelector(`[data-q="${q.id}"] [data-score="${n}"]`) as HTMLElement | null)?.focus());
    };
    return <div key={q.id} class="g-survey-q" data-q={q.id}>
      <div class="g-survey-label" id={`lbl-${q.id}`}>{q.label}</div>
      <div class="g-scale" role="radiogroup" aria-labelledby={`lbl-${q.id}`} onKeyDown={onKey as never}>
        {vals.map((n) => <button key={n} type="button" role="radio" aria-checked={cur === n} aria-label={`${n} trên ${q.max}`} data-score={n}
          tabIndex={cur === n || (!cur && n === q.min) ? 0 : -1} class={n === cur ? 'on' : ''} onClick={() => setAnswer(q.id, n)}>{n}</button>)}
      </div>
      <div class="g-scale-labels"><span>{q.min} · {q.low_label}</span><span>{q.max} · {q.high_label}</span></div>
    </div>;
  };

  const numberQ = (q: SurveyQuestion & Q<'number'>) => (
    <label key={q.id} class="g-survey-q" data-q={q.id}>{q.label}
      <span class="g-survey-num">
        <input type="number" inputMode="numeric" min={q.min} max={q.max} step={1000} placeholder={q.placeholder}
          value={typeof answers[q.id] === 'number' ? String(answers[q.id]) : ''}
          onInput={(e) => { const raw = e.currentTarget.value; const n = Number(raw); setAnswer(q.id, raw !== '' && Number.isFinite(n) ? Math.min(q.max, Math.max(q.min, Math.round(n))) : undefined); }} />
        <span class="g-survey-unit">{q.unit}</span>
      </span>
    </label>
  );

  const textQ = (q: SurveyQuestion & Q<'text'>) => (
    <label key={q.id} class="g-survey-q" data-q={q.id}>{q.label}
      <textarea name={q.id} maxLength={q.max_length} placeholder={q.placeholder} value={typeof answers[q.id] === 'string' ? (answers[q.id] as string) : ''}
        onInput={(e) => setAnswer(q.id, e.currentTarget.value)} />
      <small class="g-hint" data-testid="feedback-privacy-note">{SURVEY.text_note}</small>
    </label>
  );

  function field(q: SurveyQuestion) {
    if (!surveyVisible(q, answers)) return null;
    switch (q.type) {
      case 'single': return single(q, q.id === 'notify' ? 'g-survey-big' : '');
      case 'multi': return multi(q);
      case 'scale': return scale(q);
      case 'number': return numberQ(q);
      case 'text': return textQ(q);
      case 'contact': return null;
    }
  }

  const cq = contactQ;
  const stepA = <>
    {qa.map(field)}
    {showContactField && cq && <div class="g-survey-q g-survey-contact" data-q="contact">
      <div class="g-survey-label">{cq.label}</div>
      <label>{cq.email_label}
        <input name="email" type="text" inputMode="email" autoComplete="off" autoCapitalize="off" spellcheck={false} maxLength={cq.max_length}
          placeholder={cq.email_placeholder} value={email} onInput={(e) => { setEmail(e.currentTarget.value); setError(''); }} />
      </label>
      <label>{cq.zalo_label}
        <input name="zalo" type="text" inputMode="tel" autoComplete="off" spellcheck={false} maxLength={20}
          placeholder={cq.zalo_placeholder} value={zalo} onInput={(e) => { setZalo(e.currentTarget.value); setError(''); }} />
      </label>
      <label class="g-contact-agree">
        <input type="checkbox" name="agree" checked={agree} onChange={(e) => setAgree(e.currentTarget.checked)} />
        <span>{CONTACT_TEXT.agree}</span>
      </label>
    </div>}
  </>;

  return <form class="g-survey" data-step={step} onSubmit={(e) => { e.preventDefault(); void (step === 1 ? next() : submitAll()); }}>
    <h2>{step === 1 ? (heading ?? SURVEY.title[set]) : SURVEY.part_title.b}</h2>
    {step === 1 && intro && <p class="g-survey-intro" data-testid="feedback-intro">{intro}</p>}
    {!page1 && !onlyB && <p class="g-survey-part">{step === 1 ? `Bước 1/2 · ${SURVEY.part_title.a}` : `Bước 2/2 · ${SURVEY.part_title.b}`}</p>}
    <fieldset disabled={busy} class="g-survey-fields">
      {step === 1 ? <>{stepA}{page1 && qb.map(field)}</> : qb.map(field)}
      {error && <p role="alert" class="g-form-error" data-testid="feedback-error">{error}</p>}
      <div class="g-row">
        {step === 1
          ? <button class="primary" type="submit" data-act="feedback-next">{busy ? 'Đang gửi…' : page1 ? 'Gửi khảo sát' : 'Tiếp tục tới khảo sát'}</button>
          : <button class="primary" type="submit" data-act="feedback-submit">{busy ? 'Đang gửi…' : 'Gửi khảo sát'}</button>}
        {step === 1 && contactFailed && <button type="button" data-act="contact-skip" onClick={() => { if (page1) void finishPage1(); else goPartB(); }}>Tiếp tục, không gửi liên hệ</button>}
        {step === 2 && !onlyB && <button type="button" data-act="feedback-back" onClick={() => { setError(''); setStep(1); }}>Quay lại</button>}
        <button type="button" data-act="feedback-skip" onClick={() => { if (step === 1) skip(); else void skipPartB(); }}>Bỏ qua</button>
        {cancel && <button type="button" data-act="feedback-cancel" onClick={cancel}>Quay lại chơi</button>}
      </div>
    </fieldset>
  </form>;
}
