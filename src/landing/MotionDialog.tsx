/** "Chuyển động & camera" ở trang giới thiệu: chọn trước khi vào game (lưu cùng khóa với menu trong game, không cần save). */
import { useState } from 'preact/hooks';
import { commitMotion, savedMotion, type MotionSettings } from '../core/motionSettings';
import { MotionForm } from '../ui/MotionForm';
import { Modal } from './AccountDialog';

export function MotionDialog({ onClose }: { onClose: () => void }) {
  const [v, setV] = useState<MotionSettings>(() => savedMotion());
  return (
    <Modal id="motion" title="Chuyển động & camera" onClose={onClose}>
      <div class="lp-form">
        <p class="ms-note">Dành cho bạn dễ chóng mặt. Lựa chọn có tác dụng ngay khi bắt đầu chơi, và đổi lại được trong menu tạm dừng.</p>
        <MotionForm value={v} onChange={setV} />
        <div class="lp-actions ms-actions">
          <button type="button" class="lp-btn" data-testid="motion-save" onClick={() => { commitMotion(v); onClose(); }}>Lưu</button>
          <button type="button" class="lp-btn lp-btn-ghost" data-testid="motion-cancel" onClick={onClose}>Hủy</button>
        </div>
      </div>
    </Modal>
  );
}
