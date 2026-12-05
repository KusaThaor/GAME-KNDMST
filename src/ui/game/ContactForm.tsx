import { useRef, useState } from 'preact/hooks';
import { CONSENT_VERSION, CONTACT_TEXT } from '../../config/consent';
import { normalizeEmail, normalizeZalo, type ContactKind, type ContactRequest } from '../../../shared/api';

/** Mã tạm của lần chơi (sessionStorage, mất khi đóng tab). Chưa có thì tạo; KHÔNG bao giờ ghi vào localStorage. */
export function getTmp(): string {
  try {
    const v = sessionStorage.getItem('vku.tmp');
    if (v) return v;
    const id = crypto.randomUUID();
    sessionStorage.setItem('vku.tmp', id);
    return id;
  } catch { return crypto.randomUUID(); }
}

const KINDS: readonly { id: ContactKind; label: string; hint: string; mode: 'email' | 'tel'; example: string }[] = [
  { id: 'email', label: 'Email', hint: 'Nhập Email hợp lệ, ví dụ ten@gmail.com.', mode: 'email', example: 'ten@gmail.com' },
  { id: 'zalo', label: 'Zalo', hint: 'Nhập số Zalo (số di động Việt Nam), ví dụ 0912345678.', mode: 'tel', example: '0912345678' },
];

/**
 * Bảng nhận tin cuối game. Liên hệ chỉ đi qua POST /api/contact: không ghi vào save, localStorage, event hay console.
 * `paidPacks` = các gói đã bấm ô thanh toán trên máy này.
 */
export function ContactForm({ skip, submitted, paidPacks }: { skip(): void; submitted(): void; paidPacks(): string[] }) {
  const [kind, setKind] = useState<ContactKind>('email');
  const [value, setValue] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const posting = useRef(false);
  const cur = KINDS.find((k) => k.id === kind)!;

  async function send() {
    if (posting.current || !agree) return;
    const clean = kind === 'email' ? normalizeEmail(value) : normalizeZalo(value);
    if (!clean) { setError(cur.hint); return; }
    posting.current = true;
    setBusy(true);
    setError('');
    try {
      const body: ContactRequest = { kind, value: clean, agree: true, consent_version: CONSENT_VERSION, tmp: getTmp(), paid_packs: paidPacks() };
      const response = await fetch('/api/contact', {
        method: 'POST', signal: AbortSignal.timeout(20000), referrerPolicy: 'no-referrer',
        headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
      });
      const res = await response.json().catch(() => null) as { ok?: boolean; error?: string } | null;
      if (res?.ok === true) { submitted(); return; }
      setError(res?.error === 'bad_contact' ? cur.hint : 'Chưa gửi được. Bạn có thể thử lại hoặc bấm Bỏ qua.');
    } catch { setError('Chưa gửi được, có thể do mạng. Bạn có thể thử lại hoặc bấm Bỏ qua.'); }
    finally { posting.current = false; setBusy(false); }
  }

  return <form class="g-contact" onSubmit={(e) => { e.preventDefault(); void send(); }}>
    <h2>{CONTACT_TEXT.title}</h2>
    <p>{CONTACT_TEXT.body}</p>
    <fieldset disabled={busy} class="g-contact-fields">
      <div class="g-contact-kinds" role="group" aria-label="Chọn cách nhận tin">
        {KINDS.map((k) => (
          <button key={k.id} type="button" class={kind === k.id ? 'on' : ''} aria-pressed={kind === k.id} data-act={`contact-kind-${k.id}`}
            onClick={() => { setKind(k.id); setError(''); }}>{k.label}</button>
        ))}
      </div>
      <label class="g-contact-field">{cur.label}
        <input name="contact" type="text" inputMode={cur.mode} autoComplete="off" maxLength={120}
          placeholder={cur.example} value={value} onInput={(e) => { setValue(e.currentTarget.value); setError(''); }} />
      </label>
      <label class="g-contact-agree">
        <input type="checkbox" name="agree" checked={agree} onChange={(e) => setAgree(e.currentTarget.checked)} />
        <span>{CONTACT_TEXT.agree}</span>
      </label>
      {error && <p role="alert" class="g-form-error" data-testid="contact-error">{error}</p>}
      <div class="g-row">
        <button class="primary" type="submit" data-act="contact-submit" disabled={!agree || busy}>{busy ? 'Đang gửi…' : CONTACT_TEXT.submit}</button>
        <button type="button" data-act="contact-skip" onClick={skip}>{CONTACT_TEXT.skip}</button>
      </div>
    </fieldset>
  </form>;
}
