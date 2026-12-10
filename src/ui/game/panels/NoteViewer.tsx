/**
 * GDD Trang 1 v0.4 §11 — đọc lại mẩu giấy mật lệnh (`art_m1_01`) ở HUB: dòng chữ trên mặt giấy + hai mật lệnh đúng ký tự
 * đã thấy trong lớp (Đức mực đen nguệch ngoạc, Minh Châu mực đỏ). Chỉ xem lại; không chạy lại Trang.
 * Mở từ Hộp Kỷ Vật/Kệ (nút "Đọc") và từ ô hiện vật trong Album. Esc / nút Đóng để đóng, mở lại bao nhiêu lần cũng được.
 */
import { useEffect, useRef } from 'preact/hooks';
import { CIPHERS } from '../../../content/ciphers';
import { NOTE_TEXT, NOTE_VIEWERS } from '../../../config/albumTour';
import { isTouchPrimary } from '../keyboardAvoid';
import type { UiActions } from '../store';
import './noteViewer.css';

export function NoteViewer({ id, a }: { id: string; a: UiActions }) {
  const def = NOTE_VIEWERS[id];
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isTouchPrimary()) closeRef.current?.focus();          // bàn phím: Enter/Space đóng ngay; cảm ứng không tự đặt tiêu điểm
    // Bắt trước game (pha capture ở cửa sổ): Esc chỉ đóng mẩu giấy, không đóng luôn bảng phía sau; Tab/Space dùng như trang web thường.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation();
        if (e.type === 'keydown') a.noteClose();
        return;
      }
      if (e.key === 'Tab') { e.stopPropagation(); return; }
      const t = e.target as HTMLElement | null;
      if ((e.code === 'Space' || e.key === ' ') && t?.tagName === 'BUTTON' && t.closest('.g-note-viewer')) {
        e.preventDefault(); e.stopPropagation();
        if (e.type === 'keydown' && !e.repeat) t.click();
      }
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
    return () => { window.removeEventListener('keydown', onKey, true); window.removeEventListener('keyup', onKey, true); };
  }, [id]);

  if (!def) return null;
  return (
    <div class="g-note-viewer" role="dialog" aria-modal="true" aria-labelledby="g-note-title" data-testid="note-viewer" data-note={id}>
      <div class="g-note-card">
        <header class="g-note-head">
          <h2 id="g-note-title">{def.title}</h2>
          <button type="button" ref={closeRef} data-act="note-close" onClick={a.noteClose}>{NOTE_TEXT.close}</button>
        </header>
        <div class="g-note-paper">
          <p class="g-note-headline" data-testid="note-headline">{def.headline}</p>
          {def.ciphers.map((cid) => {
            const c = CIPHERS[cid];
            return (
              <p key={cid} class={`g-note-code ink-${c.ink}`} data-testid={`note-code-${cid}`} data-ink={c.ink}>
                <span class="g-sr-only">{NOTE_TEXT.ink_label[c.ink]}: </span>
                <span class="g-note-code-text">{c.code}</span>
              </p>
            );
          })}
        </div>
      </div>
    </div>
  );
}
