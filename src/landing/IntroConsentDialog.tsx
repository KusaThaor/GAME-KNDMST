/** Màn giới thiệu dự án + thông báo xử lý dữ liệu (Nghị định 13/2023/NĐ-CP) hiện sau nút "Chơi ngay". Chỉ khi cuộn hết văn bản mới hiện hai ô; hai ô không tích sẵn. */
import { useEffect, useState } from 'preact/hooks';
import { INTRO_CONSENT } from '../config/consent';
import { Modal, NoticeBox, ReadEnd, useReadEnd } from './AccountDialog';
import { count, countConsent } from './counters';
import { writeConsent } from './consentState';
import { confirmIntro, introReady } from './readGate';
import { PLAY_URL } from './session';

function IntroForm() {
  const [read, setRead] = useState(false), [agree, setAgree] = useState(false);
  const { reached, endRef } = useReadEnd();
  useEffect(() => { count('notice'); }, []);          // đếm khi màn này mở; đóng giữa chừng không đếm thêm gì
  const state = { reached, read, agree };
  const ok = introReady(state);
  const next = () => { confirmIntro(state, { count: countConsent, write: writeConsent, go: () => location.assign(PLAY_URL) }); };
  return (
    <div class="lp-form">
      <p>{INTRO_CONSENT.about}</p>
      <p>{INTRO_CONSENT.law}</p>
      <NoticeBox />
      <p class="lp-full"><a class="lp-link" data-testid="policy-link" href="/chinh-sach-du-lieu" target="_blank" rel="noopener">Xem bản đầy đủ</a></p>
      <ReadEnd reached={reached} endRef={endRef} />
      {reached && <>
        <label class="lp-check"><input type="checkbox" name="read" checked={read} onChange={(e) => setRead((e.target as HTMLInputElement).checked)} /><span>{INTRO_CONSENT.read}</span></label>
        <label class="lp-check"><input type="checkbox" name="agree" checked={agree} onChange={(e) => setAgree((e.target as HTMLInputElement).checked)} /><span>{INTRO_CONSENT.agree}</span></label>
        {!ok && <p class="lp-hint" data-testid="consent-missing">{INTRO_CONSENT.missing}</p>}
      </>}
      <div class="lp-actions">
        <button type="button" class="lp-btn" data-testid="consent-next" disabled={!ok} onClick={next}>{INTRO_CONSENT.next}</button>
      </div>
    </div>
  );
}

export function IntroConsentDialog({ onClose }: { onClose: () => void }) {
  return <Modal id="intro-consent" title={INTRO_CONSENT.title} onClose={onClose}><IntroForm /></Modal>;
}
