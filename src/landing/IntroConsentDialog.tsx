/** Màn giới thiệu dự án + thông báo xử lý dữ liệu (Nghị định 13/2023/NĐ-CP) hiện sau nút "Chơi ngay". Chỉ khi cuộn hết văn bản mới hiện hai ô; hai ô không tích sẵn. */
import { useEffect, useState } from 'preact/hooks';
import { INTRO_CONSENT } from '../config/consent';
import { Modal, NoticeBox, ReadEnd, useReadEnd } from './AccountDialog';
import { count, countConsent } from './counters';
import { consentResearch, writeConsent } from './consentState';
import { readIdentity } from '../account/identity';
import { confirmIntro, introReady } from './readGate';
import { PLAY_URL } from './session';
import { callAuth } from '../account/api';
import { CONSENT_VERSION } from '../config/consent';

function IntroForm() {
  const [read, setRead] = useState(false), [agree, setAgree] = useState(false), [research, setResearch] = useState(false);
  const { reached, endRef } = useReadEnd();
  useEffect(() => { count('notice'); }, []);          // đếm khi màn này mở; đóng giữa chừng không đếm thêm gì
  const state = { reached, read, agree };
  const ok = introReady(state);
  const next = () => {
    // Chỉ gọi khi máy này từng là khách-nghiên-cứu (để xóa cookie vku_g cũ); người chưa từng tick thì không gọi gì.
    if (ok && !research && (consentResearch() || readIdentity()?.research === true)) void callAuth({ action: 'guest', research: false, consent_version: CONSENT_VERSION }, (i, init) => fetch(i, { ...init, keepalive: true }));   // xóa cookie khách cũ nếu có (best effort)
    confirmIntro(state, { count: countConsent, write: () => writeConsent(research), go: () => location.assign(PLAY_URL) });
  };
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
        <label class="lp-check lp-optional"><input type="checkbox" name="guest-research" data-testid="guest-research" checked={research} onChange={(e) => setResearch((e.target as HTMLInputElement).checked)} /><span>{INTRO_CONSENT.research}</span></label>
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
