/** Bảng "?" của máy ảnh: giải thích hai chế độ. Lần đầu mở máy thì tự hiện (game.ts + photoHelpSeen.ts); nút "Đã hiểu" ở chân bảng luôn thấy, chỉ phần chữ cuộn. Chữ ở config/photoMode.ts; phím chỉ hiện trên máy tính. */
import { useState } from 'preact/hooks';
import { PHOTO_HELP, PHOTO_TEXT as T, type PhotoShootMode } from '../../../config/photoMode';
import { Kbd } from '../Kbd';

export function CameraHelp({ mode, touch, onClose }: { mode: PhotoShootMode; touch: boolean; onClose: () => void }) {
  const [tab, setTab] = useState(mode);                             // mở ra đúng chế độ đang dùng
  const help = PHOTO_HELP[tab];
  return (
    <div class="g-cam-help" data-testid="cam-help-panel" role="dialog" aria-modal="true" aria-label={T.help}>
      <div class="g-cam-help-card">
        <header>
          {(['pov', 'tripod'] as const).map((id) => (
            <button type="button" key={id} class={id === tab ? 'on' : ''} data-act={`cam-help-${id}`} aria-pressed={id === tab} onClick={() => setTab(id)}>{PHOTO_HELP[id].tab}</button>
          ))}
          <button type="button" class="g-cam-help-x" data-act="cam-help-close" aria-label={T.help_close} title={T.help_close} onClick={onClose}>✕</button>
        </header>
        <div class="g-cam-help-body" key={tab}>
          <h2>{help.title}</h2>
          <p>{help.intro}</p>
          <ul>
            {help.steps.map((step) => (
              <li key={step.title}>
                <b>{step.title}</b> {step.text}
                {!touch && step.key && <> <Kbd>{step.key.code}</Kbd> {step.key.text}.</>}
              </li>
            ))}
          </ul>
        </div>
        <footer>
          <button type="button" class="g-cam-help-ok" data-act="cam-help-ok" onClick={onClose}>{T.help_ok}</button>
        </footer>
      </div>
    </div>
  );
}
