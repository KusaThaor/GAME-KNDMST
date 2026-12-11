/**
 * Form "Chuyển động & camera" dùng chung cho landing (chưa vào game) và menu tạm dừng. KHÔNG kéo three.js.
 * Chỉ nhận/trả giá trị (`value`/`onChange`); lưu, hủy, thử do nơi gọi lo.
 * Chuột, bàn phím (←/→ trên thanh; Tab tới nút −/+) và cảm ứng (nút −/+ cao 44px) đều dùng được.
 * Chỉ hiện thanh thực sự có tác dụng: game KHÔNG có nhảy chủ động và KHÔNG có nhấp nhô camera (xem báo cáo) nên không có thanh nào cho hai thứ đó.
 */
import './motionForm.css';
import { MOTION_DEFAULT, MOTION_GENTLE, MOTION_LIMITS, clampField, presetOf, stepField, type MotionField, type MotionSettings } from '../core/motionSettings';

const ROWS: { field: MotionField; label: string; hint: string }[] = [
  { field: 'speed', label: 'Tốc độ di chuyển', hint: '100% là tốc độ đi và chạy hiện nay. Thấp hơn thì đi chậm hơn, tỷ lệ đi/chạy giữ nguyên.' },
  { field: 'look', label: 'Độ nhạy xoay camera', hint: 'Thấp hơn thì camera xoay chậm, êm hơn khi rê, kéo chuột hoặc vuốt. Áp cho phòng 2026, camera đi lại, máy ảnh và canh ảnh nhiệm vụ.' },
];

function Row({ field, label, hint, value, onChange }: { field: MotionField; label: string; hint: string; value: MotionSettings; onChange(v: MotionSettings): void }) {
  const l = MOTION_LIMITS[field];
  const v = value[field];
  const id = `ms-${field}`;
  const set = (n: number) => onChange({ ...value, [field]: clampField(field, n) });
  return (
    <div class="ms-row" data-field={field}>
      <label class="ms-label" for={id}>{label}</label>
      <div class="ms-ctl">
        <button type="button" class="ms-step" data-act={`${field}-dec`} aria-label={`Giảm ${label}`} disabled={v <= l.min} onClick={() => onChange(stepField(value, field, -1))}>−</button>
        <input id={id} class="ms-range" type="range" min={l.min} max={l.max} step={l.step} value={v} aria-valuetext={`${v}%`}
          onInput={(e) => set(Number((e.target as HTMLInputElement).value))}
          onPointerMove={(e) => e.stopPropagation()} onTouchMove={(e) => e.stopPropagation()} />
        <button type="button" class="ms-step" data-act={`${field}-inc`} aria-label={`Tăng ${label}`} disabled={v >= l.max} onClick={() => onChange(stepField(value, field, 1))}>+</button>
        <output class="ms-val" data-testid={`ms-${field}-val`} for={id}>{v}%</output>
      </div>
      <p class="ms-hint">{hint}</p>
    </div>
  );
}

export function MotionForm({ value, onChange }: { value: MotionSettings; onChange(v: MotionSettings): void }) {
  const p = presetOf(value);
  return (
    <div class="ms-form" data-testid="motion-form" data-preset={p}>
      <div class="ms-presets" role="group" aria-label="Bộ cài sẵn">
        <button type="button" class="ms-preset" data-act="preset-default" aria-pressed={p === 'default'} onClick={() => onChange({ ...MOTION_DEFAULT })}>Mặc định</button>
        <button type="button" class="ms-preset" data-act="preset-gentle" aria-pressed={p === 'gentle'} onClick={() => onChange({ ...MOTION_GENTLE })}>Chuyển động nhẹ</button>
        <button type="button" class="ms-preset" data-act="preset-custom" aria-pressed={p === 'custom'} onClick={() => { /* "Tự chỉnh" tự sáng khi kéo thanh; bấm chỉ giữ giá trị hiện tại */ }}>Tự chỉnh</button>
      </div>
      {ROWS.map((r) => <Row key={r.field} {...r} value={value} onChange={onChange} />)}
    </div>
  );
}
