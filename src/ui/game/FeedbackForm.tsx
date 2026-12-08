import { useEffect, useRef, useState } from 'preact/hooks';
import { cleanComment } from '../../../shared/comment';
import { normalizeEmail, normalizeZalo, type AnswerValue, type ContactRequest, type SurveyRequest } from '../../../shared/api';
import { readIdentity } from '../../account/identity';
import { CONSENT_VERSION, CONTACT_TEXT } from '../../config/consent';
import { SURVEY, setOfPlacement, surveyQuestions, surveyVisible, type SurveyQuestion } from '../../config/survey';
import { getTmp } from './tmp';

type Answers = Record<string, AnswerValue>;
type Stage = 'a' | 'ab';
type Trigger = 'end' | 'menu' | 'return';
type Q<T extends SurveyQuestion['type']> = Extract<SurveyQuestion, { type: T }>;

const CONTACT_HINT = 'Nhập Email hợp lệ (ten@gmail.com) hoặc số Zalo di động Việt Nam (0912345678).';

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
 * Bước 1 = Phần A (nhận thông báo; người có tài khoản để lại Email/Zalo → POST /api/contact RIÊNG, không vào phiếu).
 * Bước 2 = Phần B. `placement` là loại phiếu về số liệu, `trigger` là phiếu mở từ đâu.
 */
export function FeedbackForm({ placement, trigger, intro, skip, submitted, cancel, partADone, paidPacks }: {
  placement: 'demo_end' | 'exit'; trigger: Trigger; intro?: string;
  skip(): void; submitted(): void; cancel?: () => void; partADone?: () => void; paidPacks?: () => string[];
}) {
  const set = setOfPlacement(placement);
  const qa = surveyQuestions(set, 'a');
  const qb = surveyQuestions(set, 'b');
  const all = [...qa, ...qb];
  const identity = readIdentity();
  const isAccount = identity?.mode === 'account';
  const [attemptId] = useState(() => crypto.randomUUID());
  const [step, setStep] = useState<1 | 2>(1);
  const [answers, setAnswers] = useState<Answers>({});
  const [contact, setContact] = useState('');                  // KHÔNG đi vào answers, không ghi log
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const posting = useRef(false);
  const sent = useRef(false);                                  // đã có phiếu nào tới server chưa (beacon không gửi lại)
  const contactSent = useRef('');                              // giá trị đã gửi /api/contact thành công
  const latest = useRef<Answers>(answers);
  latest.current = answers;

  const contactQ = qa.find((q): q is SurveyQuestion & Q<'contact'> => q.type === 'contact');
  const showContactField = !!contactQ && surveyVisible(contactQ, answers) && isAccount;
  const showGuestHint = !!contactQ && surveyVisible(contactQ, answers) && !isAccount;

  const setAnswer = (id: string, v: AnswerValue | undefined) => {
    const next = { ...answers };
    if (v === undefined || v === '' || (Array.isArray(v) && !v.length)) delete next[id]; else next[id] = v;
    const pruned = prune(all, next);
    if (id === 'notify' && !(v === 'yes' || v === 'maybe')) { setContact(''); setAgree(false); setError(''); }   // chọn "Không": xóa cả ô và dấu tick
    setAnswers(pruned);
  };

  function partAAnswers(): Answers {
    const out: Answers = {};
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

  const bodyFor = (stage: Stage, a: Answers): SurveyRequest => ({
    attempt_id: attemptId, survey_version: SURVEY.version, placement, stage, trigger,
    who: isAccount ? 'account' : 'guest', tmp: getTmp(), answers: a,
  });

  async function postFeedback(stage: Stage, a: Answers): Promise<boolean> {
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

  // Đóng tab ở bước 2: gửi nốt Phần A một lần (server dedupe theo attempt_id).
  useEffect(() => {
    if (step !== 2) return;
    const onHide = () => {
      if (sent.current) return;
      sent.current = true;
      const a: Answers = {};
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

  async function postContact(value: string): Promise<boolean> {
    const isEmail = value.includes('@');
    const clean = isEmail ? normalizeEmail(value) : normalizeZalo(value);
    if (!clean) { setError(CONTACT_HINT); return false; }
    if (contactSent.current === clean) return true;
    try {
      const body: ContactRequest = { kind: isEmail ? 'email' : 'zalo', value: clean, agree: true, consent_version: CONSENT_VERSION, tmp: getTmp(), paid_packs: paidPacks?.() ?? [] };
      const response = await fetch('/api/contact', {
        method: 'POST', signal: AbortSignal.timeout(20000), referrerPolicy: 'no-referrer',
        headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
      });
      const res = await response.json().catch(() => null) as { ok?: boolean; error?: string } | null;
      if (res?.ok === true) { contactSent.current = clean; return true; }
      setError(res?.error === 'bad_contact' ? CONTACT_HINT : 'Chưa gửi được Email/Zalo. Bạn có thể thử lại hoặc bấm Bỏ qua.');
    } catch { setError('Chưa gửi được Email/Zalo, có thể do mạng. Bạn có thể thử lại hoặc bấm Bỏ qua.'); }
    return false;
  }

  async function next() {
    if (posting.current) return;
    setError('');
    if (!answers.notify) { setError('Bạn chọn một đáp án giúp nhóm nhé.'); return; }
    const value = showContactField ? contact.trim() : '';
    // Câu 1b bắt buộc khi hiện (chủ dự án 07/12): không muốn để lại thì chọn "Không" hoặc Bỏ qua.
    if (showContactField && !value) { setError('Bạn để lại Email hoặc Zalo nhé. Không muốn thì chọn "Không" ở câu trên.'); return; }
    if (value && !agree) { setError('Hãy tick đồng ý nhận tin nếu muốn để lại Email/Zalo, hoặc xóa ô này.'); return; }
    posting.current = true; setBusy(true);
    try {
      if (value && !(await postContact(value))) return;
      partADone?.();
      setStep(2);
    } finally { posting.current = false; setBusy(false); }
  }

  async function submitAll() {
    if (posting.current) return;
    setError('');
    for (const q of qb) if (q.required && surveyVisible(q, answers) && answers[q.id] === undefined) { setError(`Bạn chưa trả lời: ${q.label}`); return; }
    posting.current = true; setBusy(true);
    try { if (await postFeedback('ab', partABAnswers())) submitted(); } finally { posting.current = false; setBusy(false); }
  }

  async function skipPartB() {
    if (posting.current) return;
    posting.current = true; setBusy(true); setError('');
    try { if (await postFeedback('a', partAAnswers())) submitted(); else skip(); } finally { posting.current = false; setBusy(false); }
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
      <label>{cq.label}
        <input name="contact" type="text" inputMode="email" autoComplete="off" autoCapitalize="off" spellcheck={false} maxLength={cq.max_length}
          placeholder={cq.placeholder} value={contact} onInput={(e) => { setContact(e.currentTarget.value); setError(''); }} />
      </label>
      <label class="g-contact-agree">
        <input type="checkbox" name="agree" checked={agree} onChange={(e) => setAgree(e.currentTarget.checked)} />
        <span>{CONTACT_TEXT.agree}</span>
      </label>
    </div>}
    {showGuestHint && cq && <p class="g-hint" data-testid="feedback-guest-hint" data-q="contact">{cq.guest_hint}</p>}
  </>;

  return <form class="g-survey" data-step={step} onSubmit={(e) => { e.preventDefault(); void (step === 1 ? next() : submitAll()); }}>
    <h2>{step === 1 ? SURVEY.title[set] : SURVEY.part_title.b}</h2>
    {step === 1 && intro && <p class="g-survey-intro" data-testid="feedback-intro">{intro}</p>}
    <p class="g-survey-part">{step === 1 ? `Bước 1/2 · ${SURVEY.part_title.a}` : `Bước 2/2 · ${SURVEY.part_title.b}`}</p>
    <fieldset disabled={busy} class="g-survey-fields">
      {step === 1 ? stepA : qb.map(field)}
      {error && <p role="alert" class="g-form-error" data-testid="feedback-error">{error}</p>}
      <div class="g-row">
        {step === 1
          ? <button class="primary" type="submit" data-act="feedback-next">{busy ? 'Đang gửi…' : 'Tiếp tục tới khảo sát'}</button>
          : <button class="primary" type="submit" data-act="feedback-submit">{busy ? 'Đang gửi…' : 'Gửi khảo sát'}</button>}
        {step === 2 && <button type="button" data-act="feedback-back" onClick={() => { setError(''); setStep(1); }}>Quay lại</button>}
        <button type="button" data-act="feedback-skip" onClick={() => { if (step === 1) skip(); else void skipPartB(); }}>Bỏ qua</button>
        {cancel && <button type="button" data-act="feedback-cancel" onClick={cancel}>Quay lại chơi</button>}
      </div>
    </fieldset>
  </form>;
}
