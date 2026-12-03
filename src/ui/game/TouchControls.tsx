/**
 * Điều khiển cảm ứng (điện thoại/máy tính bảng): nút tròn ảo để đi, nút E để tương tác.
 * Chỉ hiện khi người chơi đang dùng cảm ứng (UiState.device). Tự viết bằng Pointer Events, không thêm thư viện.
 * Mỗi ngón theo dõi bằng pointerId → một ngón giữ nút tròn, ngón khác kéo màn hình xoay camera cùng lúc (input.ts lo phần xoay).
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { POINTER_INPUT } from '../../config/camera';
import { floatingStickCenter, joystickVector } from '../../game/gestures';
import { onTouchReset } from '../../game/touchReset';
import { touchPress } from './touchPress';
import type { UiActions } from './store';

const J = POINTER_INPUT.joystick;

/**
 * Nút tròn ảo. Mặc định "nổi" (POINTER_INPUT.joystick.floating): chạm đâu trong vùng góc trái dưới thì nút hiện dưới ngón tay
 * và đo hướng đi từ chỗ đó; thả tay nút về chỗ cũ. `floating: false` = nút cố định (cách cũ, giữ làm dự phòng):
 * chỉ chạm đúng vào nút mới đi.
 */
export function TouchStick({ a }: { a: UiActions }) {
  const zone = useRef<HTMLDivElement>(null);
  const base = useRef<HTMLDivElement>(null);
  const pid = useRef<number | null>(null);
  /** Tâm nút (tọa độ màn hình) của lần chạm hiện tại. */
  const origin = useRef<{ x: number; y: number } | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0, run: false, on: false });
  /** Tâm nút trong vùng chạm khi đang nổi; null = ở chỗ mặc định. */
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);

  // ẩn đi (mở thoại/bảng…) giữa lúc đang giữ → thả, không để nhân vật đi mãi
  useEffect(() => () => a.stick(null), []);

  const release = () => {
    if (pid.current === null) return;
    pid.current = null;
    origin.current = null;
    setKnob({ x: 0, y: 0, run: false, on: false });
    setAt(null);
    a.stick(null);
  };
  useEffect(() => {
    // ngón ĐẦU TIÊN đang chạm mà khác ngón đang ghi → ngón đang ghi đã rời từ lâu (mất `pointerup`); không bỏ thì nút tròn chết
    const ghost = (e: PointerEvent) => { if (e.pointerType === 'touch' && e.isPrimary && e.pointerId !== pid.current) release(); };
    window.addEventListener('pointerdown', ghost, true);
    const off = onTouchReset(release);
    return () => { window.removeEventListener('pointerdown', ghost, true); off(); };
  }, []);

  const update = (e: PointerEvent) => {
    const o = origin.current!;
    const v = joystickVector(e.clientX - o.x, e.clientY - o.y, J);
    setKnob({ x: v.knobX, y: v.knobY, run: v.run, on: true });
    a.stick(v.moving ? { forward: v.forward, strafe: v.strafe, run: v.run } : null);
  };
  const begin = (e: PointerEvent) => {
    if (pid.current !== null) return;
    pid.current = e.pointerId;
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ngón đã rời: pointerup/pointercancel tự dọn */ }
    e.preventDefault();
    if (J.floating) {
      const z = zone.current!.getBoundingClientRect();
      origin.current = floatingStickCenter(e.clientX, e.clientY, z, J.radius_px);
      setAt({ x: origin.current.x - z.left, y: origin.current.y - z.top });
    } else {
      const r = base.current!.getBoundingClientRect();
      origin.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    update(e);
  };
  const end = (e: PointerEvent) => { if (e.pointerId === pid.current) release(); };
  const handlers = {
    onPointerDown: begin,
    onPointerMove: (e: PointerEvent) => { if (e.pointerId === pid.current) update(e); },
    onPointerUp: end, onPointerCancel: end, onLostPointerCapture: end,
  };
  const Z = J.zone;
  const size = J.radius_px * 2;
  const gait = !knob.on ? 'idle' : knob.run ? 'run' : 'walk';
  /** Vòng ngưỡng chạy: núm đi ra tới vòng này (run_at × bán kính) là chuyển sang chạy. */
  const ringInset = `${((1 - J.run_at) * 50).toFixed(1)}%`;

  return (
    <div
      ref={zone}
      class={`g-stick-zone ${J.floating ? 'floating' : ''}`}
      data-testid="stick-zone"
      style={{ width: `min(${Z.width_frac * 100}%, ${Z.max_width_px}px)`, height: `min(${Z.height_frac * 100}%, ${Z.max_height_px}px)` }}
      {...(J.floating ? handlers : {})}
    >
      <div
        ref={base}
        class={`g-stick ${knob.on ? 'on' : ''} ${knob.run ? 'run' : ''}`}
        data-testid="stick"
        data-gait={gait}
        style={{ width: `${size}px`, height: `${size}px`, ...(at ? { left: `${at.x - J.radius_px}px`, top: `${at.y - J.radius_px}px`, bottom: 'auto' } : {}) }}
        {...(J.floating ? {} : handlers)}
      >
        <div class="g-stick-ring" style={{ inset: ringInset }} aria-hidden="true" />
        <div class="g-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}>{knob.run ? '»' : ''}</div>
        {knob.on && <span class="g-stick-gait" data-testid="stick-gait">{knob.run ? 'Đang chạy' : 'Đi bộ · kéo ra mép để chạy'}</span>}
      </div>
    </div>
  );
}

export function CameraIcon({ size = 17 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  );
}

/** Nút máy ảnh lớn cho cảm ứng: góc dưới phải, nằm TRÊN nút E (không đè nút E, nút tròn). Bấm để mở khung ngắm. */
export function TouchCamera({ a }: { a: UiActions }) {
  return (
    <button class="g-touch-camera" data-act="camera-open" data-testid="touch-camera" aria-label="Mở máy ảnh" {...touchPress(a.cameraOpen)}>
      <CameraIcon size={26} />
      <span>Chụp</span>
    </button>
  );
}

/** Bàn tay ✋ nét mực: thay chữ "E" trên nút tương tác cảm ứng (không nhắc phím). */
export function HandIcon({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" data-testid="hand-icon">
      <path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5V4a1.5 1.5 0 0 1 3 0v5.5m0-3.5a1.5 1.5 0 0 1 3 0v6m0-3a1.5 1.5 0 0 1 3 0v5.5a7 7 0 0 1-7 7h-1.2a7 7 0 0 1-5.6-2.8L4 15.5a1.6 1.6 0 0 1 2.4-2.1L8 15" />
    </svg>
  );
}

/** Nút tương tác ảo (✋): hiện khi có gợi ý tương tác. Tên đọc được = nhãn hành động. */
export function TouchInteract({ a, text }: { a: UiActions; text: string }) {
  return (
    <button class="g-touch-e" data-act="interact" aria-label={text} {...touchPress(a.interact)}>
      <b aria-hidden="true"><HandIcon /></b><span>{text}</span>
    </button>
  );
}
