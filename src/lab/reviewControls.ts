import type { GameHandle } from '../game/game';

export function attachReviewControls(game: GameHandle) {
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;right:max(8px,env(safe-area-inset-right));top:48px;z-index:100000;display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end;max-width:85vw';
  document.body.append(bar);
  function button(label: string, click: () => void) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label;
    b.style.cssText = 'padding:7px;border:2px solid #634c35;border-radius:8px;background:#fff4dc;color:#382818;font-weight:bold';
    b.onclick = click; bar.append(b); return b;
  }
  const enabled = !!game.reviewSkip;
  button(enabled ? 'Tắt duyệt nhanh' : 'Duyệt nhanh', () => {
    const url = new URL(location.href);
    url.searchParams.set('play','1');
    if (enabled) url.searchParams.delete('review'); else url.searchParams.set('review','1');
    location.assign(url.href);
  });
  if (!enabled) return;
  let last = '', busy = false;
  function refresh() {
    const s = game.ui.get(), step = game.engine.mainStep()?.step;
    const available = !!step && !s.dialogue && !s.narrator && !s.fade.on && !s.titleCard && !s.choice && !s.panel && !s.endPrompt && !s.dayEnd;
    const label = !available ? '' : step.kind === 'photo' && (s.photo || s.camera?.story) ? 'Bỏ qua chụp ảnh'
      : step.kind === 'minigame' && s.minigame ? 'Bỏ qua minigame'
      : ['goto','talk','interact','place','follow','collect','late_return'].includes(step.kind) ? 'Bỏ qua bước nhiệm vụ' : '';
    const key = (step?.id ?? '') + label + busy;
    if (key === last) return; last = key;
    while (bar.children.length > 1) bar.lastElementChild!.remove();
    if (!label || !step || busy) return;
    const skip = async (option?: string) => {
      if (busy) return;
      busy = true; refresh();
      try { await game.reviewSkip?.(step.id, option); }
      finally { window.setTimeout(() => { busy = false; refresh(); }, 300); }
    };
    button(label, () => {
      if (step.kind === 'minigame' && step.choice) {
        while (bar.children.length > 1) bar.lastElementChild!.remove();
        for (const opt of step.choice.options) button(opt.text, () => void skip(opt.id));
      } else void skip();
    });
  }
  game.ui.subscribe(refresh); refresh();
}
