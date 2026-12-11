import { useEffect, useRef, useState } from 'preact/hooks';
import { cleanComment } from '../../../shared/comment';
import { normalizeEmail, normalizeZalo, type AnswerValue, type ContactRequest, type SurveyRequest } from '../../../shared/api';
import { readIdentity } from '../../account/identity';
import { CONSENT_VERSION, CONTACT_TEXT } from '../../config/consent';
import { SURVEY, setOfPlacement, surveyQuestions, surveyVisible, type SurveyQuestion } from '../../config/survey';
import { attemptFor, keepCarry, readCarry } from './page1Carry';
import { getTmp } from './tmp';

type Answers = Record<string, AnswerValue>;
type Stage = 'a' | 'ab' | 'b';
type Trigger = 'end' | 'menu' | 'return';
type Q<T extends SurveyQuestion['type']> = Extract<SurveyQuestion, { type: T }>;

const EMAIL_HINT = 'Email chưa đúng (ví dụ ten@gmail.com). Sửa lại hoặc để trống ô này.';
const ZALO_HINT = 'Số Zalo chưa đúng (số di động Việt Nam, ví dụ 0912345678). Sửa lại hoặc để trống ô này.';

const mark = (q: SurveyQuestion) => <span class="g-survey-req"> ({q.required ? 'bắt buộc' : 'không bắt buộc'})</span>;

function prune(questions: readonly SurveyQuestion[], answers: Answers): Answers {
  const out = { ...answers };
  for (let pass = 0; pass < questions.length; pass++) {
    let changed = false;
    for (const q of questions) if (q.id in out && !surveyVisible(q, out)) { delete out[q.id]; changed = true; }
    if (!changed) break;
  }
  return out;
}

/** Khảo sát một trang; Email/Zalo luôn được gửi riêng qua POST /api/contact. */
export function FeedbackForm({ placement, trigger, heading, intro, skip, submitted, cancel, partADone, paidPacks, onlyB = false }: {
  placement: 'demo_end' | 'exit' | 'page1'; trigger: Trigger; onlyB?: boolean; heading?: string; intro?: string;
  skip(): void; submitted(full: boolean): void; cancel?: () => void; partADone?: () => void; paidPacks?: () => string[];
}) {
  const set = setOfPlacement(placement);
  const qa = surveyQuestions(set, 'a');
  const qb = surveyQuestions(set, 'b');
  const allQuestions = [...qa, ...qb];
  const identity = readIdentity();
  const isAccount = identity?.mode === 'account';
  const [carry] = useState(() => (onlyB ? readCarry(identity) : null));
  const carried = carry?.notify ?? null;
  const [attemptId] = useState(() => attemptFor(placement));
  const [answers, setAnswers] = useState<Answers>({});
  const [email, setEmail] = useState('');
  const [zalo, setZalo] = useState('');
  const [agree, setAgree] = useState(false);
  const [contactFailed, setContactFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const posting = useRef(false);
  const sent = useRef(false);
  const contactSent = useRef('');
  const latest = useRef<Answers>(answers);
  latest.current = answers;

  const contactQ = qa.find((q): q is SurveyQuestion & Q<'contact'> => q.type === 'contact');
  const showContactField = !!contactQ && surveyVisible(contactQ, answers);
  const review = __DEV_TOOLS__ && new URLSearchParams(location.search).get('review') === '1';

  const setAnswer = (id: string, value: AnswerValue | undefined) => {
    const next = { ...answers };
    if (value === undefined || value === '' || (Array.isArray(value) && !value.length)) delete next[id]; else next[id] = value;
    setAnswers(prune(allQuestions, next));
    if (id === 'notify' && value !== 'yes' && value !== 'maybe') {
      setEmail('');
      setZalo('');
      setAgree(false);
      setContactFailed(false);
      setError('');
    }
  };

  function partAAnswers(source: Answers = answers): Answers {
    const out: Answers = carried ? { notify: carried } : {};
    for (const q of qa) {
      const value = source[q.id];
      if (q.type === 'contact' || value === undefined) continue;
      const clean = typeof value === 'string' && q.type === 'text' ? cleanComment(value).slice(0, q.max_length) : value;
      if (clean !== '') out[q.id] = clean;
    }
    return out;
  }

  function partABAnswers(source: Answers = answers): Answers {
    const out: Answers = {};
    for (const q of allQuestions) {
      if (q.type === 'contact' || !surveyVisible(q, source)) continue;
      const value = source[q.id];
      if (value === undefined) continue;
      out[q.id] = typeof value === 'string' && q.type === 'text' ? cleanComment(value).slice(0, q.max_length) : value;
    }
    for (const key of Object.keys(out)) if (out[key] === '') delete out[key];
    return out;
  }

  const bodyFor = (stage: Stage, value: Answers): SurveyRequest => ({
    attempt_id: attemptId, survey_version: SURVEY.version, placement, stage, trigger,
    who: isAccount ? 'account' : 'guest', tmp: getTmp(), answers: value, ...(carried ? { carried: true } : {}),
    ...(carry?.page1_attempt_id ? { page1_attempt_id: carry.page1_attempt_id } : {}),
  });

  async function postFeedback(stage: Stage, value: Answers): Promise<boolean> {
    if (review) return true;
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST', signal: AbortSignal.timeout(20000), referrerPolicy: 'no-referrer',
        headers: { 'content-type': 'application/json' }, body: JSON.stringify(bodyFor(stage, value)),
      });
      const ok = response.ok && (await response.json().catch(() => null))?.ok === true;
      if (ok) sent.current = true;
      else setError(response.status === 429 ? 'Đã hết hạn mức. Bạn có thể gửi lại sau.' : 'Chưa gửi được. Bạn có thể thử lại.');
      return ok;
    } catch {
      setError('Chưa gửi được. Hãy kiểm tra kết nối rồi thử lại.');
      return false;
    }
  }

  useEffect(() => {
    if (review || onlyB) return;
    const onHide = () => {
      const current = latest.current;
      if (sent.current || typeof current.notify !== 'string') return;
      sent.current = true;
      const value: Answers = {};
      for (const q of qa) {
        if (q.type === 'contact' || current[q.id] === undefined || !surveyVisible(q, current)) continue;
        value[q.id] = current[q.id];
      }
      try {
        void fetch('/api/feedback', {
          method: 'POST', keepalive: true, referrerPolicy: 'no-referrer',
          headers: { 'content-type': 'application/json' }, body: JSON.stringify(bodyFor('a', value)),
        }).catch(() => undefined);
      } catch { /* keepalive may be unavailable during page shutdown */ }
    };
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, [onlyB]);

  async function postContact(mail: string | null, phone: string | null): Promise<boolean> {
    if (review) return true;
    const key = `${mail ?? ''}|${phone ?? ''}`;
    if (contactSent.current === key) return true;
    try {
      const body: ContactRequest = {
        who: isAccount ? 'account' : 'guest', ...(mail ? { email: mail } : {}), ...(phone ? { zalo: phone } : {}),
        agree: true, consent_version: CONSENT_VERSION, tmp: getTmp(), paid_packs: paidPacks?.() ?? [],
      };
      const response = await fetch('/api/contact', {
        method: 'POST', signal: AbortSignal.timeout(20000), referrerPolicy: 'no-referrer',
        headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
      });
      const result = await response.json().catch(() => null) as { ok?: boolean } | null;
      if (result?.ok === true) { contactSent.current = key; return true; }
      setError('Chưa gửi được Email/Zalo. Bạn có thể thử lại, hoặc gửi khảo sát không kèm liên hệ.');
    } catch {
      setError('Chưa gửi được Email/Zalo, có thể do mạng. Bạn có thể thử lại, hoặc gửi khảo sát không kèm liên hệ.');
    }
    setContactFailed(true);
    return false;
  }

  async function submitAll(withoutContact = false) {
    if (posting.current) return;
    setError('');
    const visibleQuestions = onlyB ? qb : allQuestions;
    for (const q of visibleQuestions) {
      if (q.type === 'contact' || !q.required || !surveyVisible(q, answers)) continue;
      if (answers[q.id] === undefined) {
        setError(`Bạn chưa trả lời câu hỏi bắt buộc đầu tiên.`);
        return;
      }
    }
    const rawMail = showContactField && !withoutContact ? email.trim() : '';
    const rawPhone = showContactField && !withoutContact ? zalo.trim() : '';
    const mail = rawMail ? normalizeEmail(rawMail) : null;
    const phone = rawPhone ? normalizeZalo(rawPhone) : null;
    if (rawMail && !mail) { setError(EMAIL_HINT); return; }
    if (rawPhone && !phone) { setError(ZALO_HINT); return; }
    if ((mail || phone) && !agree) { setError('Hãy tick đồng ý nhận tin nếu muốn để lại Email/Zalo, hoặc để trống hai ô.'); return; }

    posting.current = true;
    setBusy(true);
    try {
      if ((mail || phone) && !(await postContact(mail, phone))) return;
      const value = partABAnswers();
      if (carried) value.notify = carried;
      const stage: Stage = onlyB && !carried ? 'b' : 'ab';
      if (await postFeedback(stage, value)) {
        if (placement === 'page1' && typeof answers.notify === 'string') keepCarry(identity, answers.notify, attemptId);
        partADone?.();
        submitted(true);
      }
    } finally {
      posting.current = false;
      setBusy(false);
    }
  }

  async function dismiss() {
    if (posting.current) return;
    if (!onlyB && typeof answers.notify === 'string') {
      posting.current = true;
      setBusy(true);
      setError('');
      const value = partAAnswers();
      try {
        if (await postFeedback('a', value)) {
          if (placement === 'page1') keepCarry(identity, answers.notify, attemptId);
          partADone?.();
          submitted(false);
          return;
        }
        return;
      } finally {
        posting.current = false;
        setBusy(false);
      }
    }
    skip();
  }

  const single = (q: SurveyQuestion & Q<'single'>, cls = '') => (
    <fieldset key={q.id} class={`g-survey-q ${cls}`} data-q={q.id} role="radiogroup">
      <legend>{q.label}{mark(q)}</legend>
      {q.options.map((option) => <label key={option.id} class={`g-survey-opt${answers[q.id] === option.id ? ' on' : ''}`}>
        <input type="radio" name={q.id} value={option.id} checked={answers[q.id] === option.id} onChange={() => setAnswer(q.id, option.id)} />
        <span>{option.label}</span>
      </label>)}
    </fieldset>
  );

  const multi = (q: SurveyQuestion & Q<'multi'>) => {
    const chosen = (answers[q.id] as string[] | undefined) ?? [];
    const toggle = (id: string) => {
      let next: string[];
      if (chosen.includes(id)) next = chosen.filter((value) => value !== id);
      else if (id === q.exclusive) next = [id];
      else next = [...chosen.filter((value) => value !== q.exclusive), id];
      setAnswer(q.id, next);
    };
    return <fieldset key={q.id} class="g-survey-q" data-q={q.id}>
      <legend>{q.label}{mark(q)}</legend>
      {q.options.map((option) => {
        const on = chosen.includes(option.id);
        const full = !on && option.id !== q.exclusive && chosen.filter((value) => value !== q.exclusive).length >= q.max_choices;
        return <label key={option.id} class={`g-survey-opt${on ? ' on' : ''}${full ? ' off' : ''}`}>
          <input type="checkbox" checked={on} disabled={full} onChange={() => toggle(option.id)} />
          <span>{option.label}</span>
        </label>;
      })}
    </fieldset>;
  };

  const scale = (q: SurveyQuestion & Q<'scale'>) => {
    const current = typeof answers[q.id] === 'number' ? answers[q.id] as number : 0;
    const values = Array.from({ length: q.max - q.min + 1 }, (_, index) => q.min + index);
    const onKey = (event: KeyboardEvent) => {
      const delta = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 0;
      if (!delta) return;
      event.preventDefault();
      const next = Math.min(q.max, Math.max(q.min, (current || (delta > 0 ? q.min - 1 : q.max + 1)) + delta));
      setAnswer(q.id, next);
      queueMicrotask(() => (document.querySelector(`[data-q="${q.id}"] [data-score="${next}"]`) as HTMLElement | null)?.focus());
    };
    return <div key={q.id} class="g-survey-q" data-q={q.id}>
      <div class="g-survey-label" id={`lbl-${q.id}`}>{q.label}{mark(q)}</div>
      <div class="g-scale" role="radiogroup" aria-labelledby={`lbl-${q.id}`} onKeyDown={onKey as never}>
        {values.map((value) => <button key={value} type="button" role="radio" aria-checked={current === value} aria-label={`${value} trên ${q.max}`} data-score={value}
          tabIndex={current === value || (!current && value === q.min) ? 0 : -1} class={value === current ? 'on' : ''} onClick={() => setAnswer(q.id, value)}>{value}</button>)}
      </div>
      <div class="g-scale-labels"><span>{q.min} · {q.low_label}</span><span>{q.max} · {q.high_label}</span></div>
    </div>;
  };

  const numberQ = (q: SurveyQuestion & Q<'number'>) => (
    <label key={q.id} class="g-survey-q" data-q={q.id}><span class="g-survey-label">{q.label}{mark(q)}</span>
      <span class="g-survey-num">
        <input type="number" inputMode="numeric" min={q.min} max={q.max} step={1000} placeholder={q.placeholder}
          value={typeof answers[q.id] === 'number' ? String(answers[q.id]) : ''}
          onInput={(event) => { const raw = event.currentTarget.value; const value = Number(raw); setAnswer(q.id, raw !== '' && Number.isFinite(value) ? Math.min(q.max, Math.max(q.min, Math.round(value))) : undefined); }} />
        <span class="g-survey-unit">{q.unit}</span>
      </span>
    </label>
  );

  const textQ = (q: SurveyQuestion & Q<'text'>) => (
    <label key={q.id} class="g-survey-q" data-q={q.id}><span class="g-survey-label">{q.label}{mark(q)}</span>
      <textarea name={q.id} maxLength={q.max_length} placeholder={q.placeholder} value={typeof answers[q.id] === 'string' ? answers[q.id] as string : ''}
        onInput={(event) => setAnswer(q.id, event.currentTarget.value)} />
      <small class="g-hint" data-testid="feedback-privacy-note">{SURVEY.text_note}</small>
    </label>
  );

  function field(question: SurveyQuestion) {
    if (!surveyVisible(question, answers)) return null;
    switch (question.type) {
      case 'single': return single(question, question.id === 'notify' ? 'g-survey-big' : '');
      case 'multi': return multi(question);
      case 'scale': return scale(question);
      case 'number': return numberQ(question);
      case 'text': return textQ(question);
      case 'contact': return null;
    }
  }

  const contactBlock = showContactField && contactQ && <div key="contact" class="g-survey-q g-survey-contact" data-q="contact">
    <div class="g-survey-label">{contactQ.label}{mark(contactQ)}</div>
    <label>{contactQ.email_label}
      <input name="email" type="text" inputMode="email" autoComplete="off" autoCapitalize="off" spellcheck={false} maxLength={contactQ.max_length}
        placeholder={contactQ.email_placeholder} value={email} onInput={(event) => { setEmail(event.currentTarget.value); setError(''); }} />
    </label>
    <label>{contactQ.zalo_label}
      <input name="zalo" type="text" inputMode="tel" autoComplete="off" spellcheck={false} maxLength={20}
        placeholder={contactQ.zalo_placeholder} value={zalo} onInput={(event) => { setZalo(event.currentTarget.value); setError(''); }} />
    </label>
    <label class="g-contact-agree">
      <input type="checkbox" name="agree" checked={agree} onChange={(event) => setAgree(event.currentTarget.checked)} />
      <span>{CONTACT_TEXT.agree}</span>
    </label>
  </div>;

  const reward = placement === 'page1' || placement === 'demo_end';

  return <form class="g-survey" data-testid="feedback-fields" onSubmit={(event) => { event.preventDefault(); void submitAll(); }}>
    <div class="g-survey-heading">
      <h2>{heading ?? SURVEY.title[set]}</h2>
      <button type="button" class="g-survey-dismiss" data-act="feedback-dismiss" aria-label="Để sau" title="Để sau" disabled={busy} onClick={() => { void dismiss(); }}>×</button>
    </div>
    {intro && <p class="g-survey-intro" data-testid="feedback-intro">{intro}</p>}
    <p class="g-survey-intro">Chỉ mất khoảng 15 giây nếu cậu chỉ trả lời câu đầu tiên. Cảm ơn cậu đã giúp tụi mình hoàn thiện bản chính thức tốt hơn cho cậu.</p>
    <fieldset disabled={busy} class="g-survey-fields">
      {onlyB ? qb.map(field) : qa.map((question) => question.type === 'contact' ? contactBlock : field(question))}
      {!onlyB && qb.map(field)}
      {error && <p role="alert" class="g-form-error" data-testid="feedback-error">{error}</p>}
      {contactFailed && <button type="button" data-act="contact-skip" onClick={() => { void submitAll(true); }}>Gửi khảo sát không kèm liên hệ</button>}
      {reward && <div class="g-survey-reward" data-testid="survey-reward">
        <strong>Gửi phản hồi để mở khóa ngay chủ đề “Đêm Đom Đóm Ấm Áp” và tự áp dụng cho phòng của cậu.</strong>
        <small>Muốn đổi lại: Trang trí phòng → Chủ đề phòng → Phòng Trọ 2026.</small>
      </div>}
      <div class="g-survey-actions">
        <button class="primary" type="submit" data-act="feedback-submit">{busy ? 'Đang gửi…' : 'Gửi khảo sát'}</button>
        {cancel && <button type="button" data-act="feedback-cancel" onClick={cancel}>Tiếp tục chơi</button>}
      </div>
    </fieldset>
  </form>;
}
