import { useState } from 'preact/hooks';
import { commitMotion, draftMotion, savedMotion, setDraftMotion, type MotionSettings } from '../../../core/motionSettings';
import { MotionForm } from '../../MotionForm';
import { Pop } from '../overlays/NoticeModal';
import type { UiActions, UiState } from '../store';

/** "Chuyển động & camera" mở từ menu tạm dừng. Kéo thanh = bản nháp có tác dụng ngay (để Thử); Lưu ghi lại, Hủy bỏ nháp. */
export function MotionPanel({ s, a }: { s: UiState; a: UiActions }) {
  const [v, setV] = useState<MotionSettings>(() => draftMotion() ?? savedMotion());
  const change = (n: MotionSettings) => { setDraftMotion(n); setV(n); };
  const canTry = (s.mode === 'day' || (s.mode === 'hub' && !s.hubSitting)) && !s.dialogue && !s.narrator && !s.choice && !s.photo && !s.minigame;
  const save = () => { commitMotion(v); a.motionBack(); };
  const cancel = () => { setDraftMotion(null); a.motionBack(); };
  return (
    <Pop class="g-card g-motion" testid="panel-motion">
      <h2>Chuyển động &amp; camera</h2>
      <MotionForm value={v} onChange={change} />
      <div class="ms-actions">
        {canTry && <button type="button" data-act="motion-try" onClick={a.motionTrialStart}>Thử điều khiển</button>}
        <button type="button" class="primary" data-act="motion-save" onClick={save}>Lưu</button>
        <button type="button" data-act="motion-cancel" onClick={cancel}>Hủy</button>
      </div>
    </Pop>
  );
}

/** Thanh nhỏ trên cùng khi đang thử: người chơi đi lại/xoay với giá trị nháp, bấm Xong để về đúng chỗ cũ. */
export function MotionTrialBar({ a }: { a: UiActions }) {
  return (
    <div class="g-motion-trial" data-testid="motion-trial" role="status">
      <span>Đang thử điều khiển. Đi lại và xoay thử, xong bấm nút để về đúng chỗ cũ.</span>
      <button type="button" class="primary" data-act="motion-trial-end" onClick={a.motionTrialEnd}>Xong, về chỗ cũ</button>
    </div>
  );
}
