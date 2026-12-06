/** Công cụ test cũ của trang chủ (chỉ bản test, __DEV_TOOLS__): trang thử, công cụ của game, nút kiểm tra đường ống dữ liệu. */
import { useState } from 'preact/hooks';
import { Tracker } from '../analytics/tracker';

export function DevTools() {
  const [out, setOut] = useState('Chưa gửi.');
  const send = async () => {
    // người chơi khách + bật event thô riêng cho trang này; autoFlush tắt để không gửi thêm gì ngoài event thử
    const tracker = new Tracker({ identity: { mode: 'guest' }, releaseStage: 'prototype', autoFlush: false, rawEvents: true });
    tracker.track('pipeline_test', { source: 'home_button' });
    setOut('Đang gửi…');
    const r = await tracker.flush();
    setOut(JSON.stringify(r, null, 2));
  };
  return (
    <details class="lp-dev" data-testid="dev-tools">
      <summary>Công cụ test (chỉ có ở bản test) · build {__BUILD_VERSION__} · môi trường {__APP_ENV__}</summary>
      <h3>Trang thử</h3>
      <ul>
        <li><a href="?lab=sheet&grade=6">Bảng nhân vật lớp 6</a> · <a href="?lab=sheet&grade=9">lớp 9</a> · <a href="?lab=sheet&grade=6&motion=mix">các dáng</a> · <a href="?lab=sheet&grade=6&motion=walk">đi bộ</a></li>
        <li><a href="?lab=yard">Góc sân trường — camera thứ ba</a> · <a href="?lab=yard&view=wide">toàn cảnh</a></li>
        <li>Thử nghiệm S2: <a href="?lab=yard&fx=dust&intro=1&tweak=1">bụi nắng + camera lướt + bảng chỉnh</a> · <a href="?lab=yard&asset=desk">bàn học từ Blender</a></li>
        <li><a href="?lab=noodle">Minigame Bóp mì gói (chơi riêng)</a></li>
      </ul>
      <h3>Công cụ test của game</h3>
      <ul>
        <li><a href="?play=1&bot=release">Bot chơi hết bản thử</a> · <a href="?play=1&day=d.g07.03&step=q_m1_main_05.s03">nhảy tới bước đặt máy ảnh</a> · <a href="?play=1">vào game như khách</a></li>
        <li>Thử bảng vai (D-01): <a href="?play=1&cast=A">A</a> · <a href="?play=1&cast=B">B</a> · <a href="?play=1&cast=C">C</a></li>
      </ul>
      <h3>Kiểm tra đường ống dữ liệu</h3>
      <button type="button" id="pipe" class="lp-btn lp-btn-ghost" onClick={send}>Gửi 1 event thử</button>
      <pre id="pipe-out">{out}</pre>
    </details>
  );
}
