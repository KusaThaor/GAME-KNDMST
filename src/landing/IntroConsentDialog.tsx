/** Màn giới thiệu dự án + thông báo xử lý dữ liệu (Nghị định 13/2023/NĐ-CP) hiện sau nút "Chơi ngay". Hai ô bắt buộc, không tích sẵn. */
import { useEffect, useState } from 'preact/hooks';
import { INTRO_CONSENT } from '../config/consent';
import { Modal, NoticeBox } from './AccountDialog';
import { count, countConsent } from './counters';
import { writeConsent } from './consentState';
import { PLAY_URL } from './session';

/** Giải thích hai cách chơi (dùng cả ở landing). */
export function PlayModes() {
  return (
    <ul class="lp-modes" data-testid="play-modes">
      <li><strong>{INTRO_CONSENT.account_title}</strong> {INTRO_CONSENT.account}</li>
      <li><strong>{INTRO_CONSENT.guest_title}</strong> {INTRO_CONSENT.guest}</li>
    </ul>
  );
}

export function IntroConsentDialog({ onClose }: { onClose: () => void }) {
  const [read, setRead] = useState(false), [agree, setAgree] = useState(false);
  useEffect(() => { count('notice'); }, []);          // đếm khi màn này mở; đóng giữa chừng không đếm thêm gì
  const ok = read && agree;
  const next = () => {
    if (!ok) return;
    countConsent();
    writeConsent();
    location.assign(PLAY_URL);
  };
  return (
    <Modal id="intro-consent" title={INTRO_CONSENT.title} onClose={onClose}>
      <div class="lp-form">
        <p>{INTRO_CONSENT.about}</p>
        <p>{INTRO_CONSENT.law}</p>
        <NoticeBox />
        <PlayModes />
        <label class="lp-check"><input type="checkbox" name="read" checked={read} onChange={(e) => setRead((e.target as HTMLInputElement).checked)} /><span>{INTRO_CONSENT.read}</span></label>
        <label class="lp-check"><input type="checkbox" name="agree" checked={agree} onChange={(e) => setAgree((e.target as HTMLInputElement).checked)} /><span>{INTRO_CONSENT.agree}</span></label>
        {!ok && <p class="lp-hint" data-testid="consent-missing">{INTRO_CONSENT.missing}</p>}
        <div class="lp-actions">
          <button type="button" class="lp-btn" data-testid="consent-next" disabled={!ok} onClick={next}>{INTRO_CONSENT.next}</button>
        </div>
      </div>
    </Modal>
  );
}
