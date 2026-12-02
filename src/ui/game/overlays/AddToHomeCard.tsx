import { A2HS } from '../../../config/mobile';
import type { UiActions } from '../store';
import { Pop } from './NoticeModal';

const STROKE = { fill: 'none', stroke: 'currentColor', 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;

/** Icon nét mực cho 3 bước: Chia sẻ (hộp có mũi tên lên), Thêm (ô vuông dấu cộng), icon app (ô bo góc + ngôi nhà nhỏ). */
function StepIcon({ kind }: { kind: string }) {
  return (
    <svg class="g-a2hs-icon" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true" {...STROKE}>
      {kind === 'share' && <><path d="M16 21V5M10.5 10.5 16 5l5.5 5.5" /><path d="M10 13H7.5v14h17V13H22" /></>}
      {kind === 'add' && <><rect x="5" y="5" width="22" height="22" rx="5" /><path d="M16 11v10M11 16h10" /></>}
      {kind === 'app' && <><rect x="4" y="4" width="24" height="24" rx="7" /><path d="M10 17l6-5 6 5M12 16v6h8v-6" /></>}
    </svg>
  );
}

export function AddToHomeCard({ from, a }: { from: 'start' | 'menu'; a: UiActions }) {
  return (
    <Pop class="g-card g-a2hs" testid="a2hs-card">
      <h2>{A2HS.title}</h2>
      <ol class="g-a2hs-steps">
        {A2HS.steps.map((st, i) => (
          <li key={st.icon}><span class="g-a2hs-num">{i + 1}</span><StepIcon kind={st.icon} /><span>{st.text}</span></li>
        ))}
      </ol>
      <p class="g-a2hs-why">{A2HS.why}</p>
      <button class="primary" data-act="a2hs-stay" onClick={() => a.a2hsClose(true)}>{from === 'menu' ? A2HS.close : A2HS.stay}</button>
    </Pop>
  );
}
