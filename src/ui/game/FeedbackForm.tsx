import { useRef, useState } from 'preact/hooks';
import { cleanComment } from '../../../shared/comment';
import type { AnswerValue, SurveyRequest } from '../../../shared/api';
import { readIdentity } from '../../account/identity';
import { FEEDBACK_TEXT } from '../../config/feedback';
import { SURVEY, type SurveyQuestion } from '../../config/survey';
import { RELEASES } from '../../content/release';
import { getTmp } from './ContactForm';

/**
 * Khảo sát cuối game, dựng hoàn toàn từ SURVEY (src/config/survey.ts).
 * `placement` là loại phiếu về mặt số liệu: 'demo_end' (xong bản thử) hoặc 'exit' (thoát giữa chừng).
 */
export function FeedbackForm({ placement, skip, submitted, cancel }: { placement: 'demo_end' | 'exit'; skip(): void; submitted(): void; cancel?: () => void }) {
  const [attemptId] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const posting = useRef(false);
  const [error, setError] = useState('');
  const [multi, setMulti] = useState<Record<string, string[]>>({});
  const pages = RELEASES[__APP_ENV__].memory_day_ids;
  const identity = readIdentity();
  const research = identity?.mode === 'account' && identity.research;
  const questions = SURVEY.questions.filter((q) => q.type !== 'text' || !q.research_only || research);

  function collect(form: HTMLFormElement): Record<string, AnswerValue> | string {
    const values = new FormData(form);
    const answers: Record<string, AnswerValue> = {};
    for (const q of questions) {
      let v: AnswerValue | undefined;
      const raw = String(values.get(q.id) ?? '');
      if (q.type === 'scale') v = raw ? Number(raw) : undefined;
      else if (q.type === 'yes_no') v = raw ? raw === 'yes' : undefined;
      else if (q.type === 'page' || q.type === 'single') v = raw || undefined;
      else if (q.type === 'multi') v = multi[q.id]?.length ? multi[q.id] : undefined;
      else v = cleanComment(raw).slice(0, q.max_length) || undefined;
      if (v === undefined) { if (q.required) return `Bạn chưa trả lời: ${q.label}`; continue; }
      answers[q.id] = v;
    }
    return answers;
  }

  async function send(form: HTMLFormElement) {
    if (posting.current) return;
    const answers = collect(form);
    if (typeof answers === 'string') { setError(answers); return; }
    posting.current = true;
    setBusy(true);
    setError('');
    try {
      const body: SurveyRequest = {
        attempt_id: attemptId, survey_version: SURVEY.version, placement,
        who: identity?.mode === 'account' ? 'account' : 'guest', tmp: getTmp(), answers,
      };
      const response = await fetch('/api/feedback', {
        method: 'POST', signal: AbortSignal.timeout(20000), referrerPolicy: 'no-referrer',
        headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
      });
      if (response.ok && (await response.json()).ok === true) { submitted(); return; }
      setError(response.status === 429 ? 'Đã hết hạn mức. Bạn có thể gửi lại sau.' : 'Chưa gửi được. Bạn có thể thử lại.');
    } catch { setError('Chưa gửi được. Hãy kiểm tra kết nối rồi thử lại.'); }
    finally { posting.current = false; setBusy(false); }
  }

  const select = (q: SurveyQuestion & { placeholder: string }, options: readonly { id: string; label: string }[]) => (
    <label key={q.id}>{q.label}{' '}
      <select required={q.required} name={q.id}>
        <option value="" selected disabled={q.required}>{q.placeholder}</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    </label>
  );

  function field(q: SurveyQuestion) {
    switch (q.type) {
      case 'scale': return select(q, Array.from({ length: q.max - q.min + 1 }, (_, i) => ({ id: String(q.min + i), label: String(q.min + i) })));
      case 'page': return select(q, pages.map((id, i) => ({ id, label: `Trang ${i + 1}` })));
      case 'yes_no': return select(q, [{ id: 'yes', label: q.yes }, { id: 'no', label: q.no }]);
      case 'single': return select(q, q.options);
      case 'multi': {
        const chosen = multi[q.id] ?? [];
        return <fieldset key={q.id} class="g-survey-multi" data-q={q.id}>
          <legend>{q.label}</legend>
          {q.options.map((o) => {
            const on = chosen.includes(o.id);
            return <label key={o.id}>
              <input type="checkbox" checked={on} disabled={!on && q.max_choices !== undefined && chosen.length >= q.max_choices}
                onChange={() => setMulti({ ...multi, [q.id]: on ? chosen.filter((c) => c !== o.id) : [...chosen, o.id] })} />
              <span>{o.label}</span>
            </label>;
          })}
        </fieldset>;
      }
      case 'text': return <label key={q.id}>{q.label}
        <textarea name={q.id} maxLength={q.max_length} placeholder={q.placeholder} />
        <small class="g-hint" data-testid="feedback-privacy-note">{q.note || FEEDBACK_TEXT.privacy_note}</small>
      </label>;
    }
  }

  return <form class="g-survey" onSubmit={e => { e.preventDefault(); void send(e.currentTarget); }}>
    <h2>{SURVEY.title}</h2>
    <fieldset disabled={busy} style={{ display: 'grid', gap: '0.75rem', border: 0, margin: 0, padding: 0 }}>
      {questions.map(field)}
      {error && <p role="alert" class="g-form-error">{error}</p>}
      <div class="g-row"><button class="primary" type="submit">{busy ? 'Đang gửi…' : 'Gửi phản hồi'}</button>
        <button type="button" data-act="feedback-skip" onClick={skip}>Bỏ qua</button>
        {cancel && <button type="button" data-act="feedback-cancel" onClick={cancel}>Quay lại chơi</button>}</div>
    </fieldset>
  </form>;
}
