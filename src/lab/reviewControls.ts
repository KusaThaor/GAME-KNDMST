import type { GameHandle } from '../game/game';
import { readGate } from '../game/readGate';

export function attachReviewControls(game: GameHandle) {
  const root = document.createElement('div');
  root.style.cssText = 'position:fixed;right:max(8px,env(safe-area-inset-right));top:48px;z-index:100000;display:flex;flex-direction:column;align-items:flex-end;gap:4px;max-width:85vw';
  const bar = document.createElement('div');
  bar.style.cssText = 'display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end';
  document.body.append(root);
  // Bấm xong, nút thường bị gỡ hoặc đổi chỗ. Chắn đúng chỗ vừa bấm một lúc ngắn để cú chạm thứ hai
  // của một lần chạm đôi không lọt xuống HUD (mở Bản đồ…) hay trúng nút khác vừa hiện.
  function shield(over: HTMLElement) {
    const r = over.getBoundingClientRect();
    const d = document.createElement('div');
    d.style.cssText = `position:fixed;left:${r.left - 8}px;top:${r.top - 8}px;width:${r.width + 16}px;height:${r.height + 16}px;z-index:100001;touch-action:none`;
    document.body.append(d);
    window.setTimeout(() => d.remove(), 400);
  }
  function button(parent: HTMLElement, label: string, click: () => void) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = label;
    b.style.cssText = 'padding:7px;border:2px solid #634c35;border-radius:8px;background:#fff4dc;color:#382818;font-weight:bold';
    b.onclick = () => { shield(b); click(); }; parent.append(b); return b;
  }
  const skipDialogue = button(root, 'Bỏ qua thoại', () => {
    readGate.skipWait();
    game.actions.next();
  });
  skipDialogue.hidden = true;
  const refreshDialogue = () => {
    const s = game.ui.get();
    skipDialogue.hidden = !s.dialogue && !s.narrator;
  };
  game.ui.subscribe(refreshDialogue); refreshDialogue();
  const enabled = !!game.reviewSkip;
  button(root, enabled ? 'Tắt duyệt nhanh' : 'Duyệt nhanh', () => {
    const url = new URL(location.href);
    url.searchParams.set('play','1');
    if (enabled) url.searchParams.delete('review'); else url.searchParams.set('review','1');
    location.assign(url.href);
  });
  // Nút duyệt (chỉ bản thử) nằm đúng góc phải thanh Album, che mất nút Đóng: ẩn khi Album đang mở.
  const hideOverAlbum = () => { root.style.display = game.ui.get().panel === 'album' ? 'none' : 'flex'; };
  game.ui.subscribe(hideOverAlbum); hideOverAlbum();
  if (!enabled) return;
  root.append(bar);
  let last = '', busy = false;
  function refresh() {
    const s = game.ui.get(), step = game.engine.mainStep()?.step;
    const available = !!step && !s.dialogue && !s.narrator && !s.fade.on && !s.titleCard && !s.choice && !s.panel && !s.endPrompt && !s.dayEnd;
    const label = !available ? '' : step.kind === 'photo' && (s.photo || s.camera?.story) ? 'Bỏ qua chụp ảnh'
      : step.kind === 'minigame' && s.minigame ? 'Bỏ qua minigame'
      : ['goto','talk','interact','place','follow','collect','late_return'].includes(step.kind) ? 'Bỏ qua bước nhiệm vụ' : '';
    const key = (step?.id ?? '') + label + busy;
    if (key === last) return; last = key;
    bar.replaceChildren();
    if (!label || !step || busy) return;
    const skip = async (option?: string) => {
      if (busy) return;
      busy = true; refresh();
      try { await game.reviewSkip?.(step.id, option); }
      finally { window.setTimeout(() => { busy = false; refresh(); }, 300); }
    };
    button(bar, label, () => {
      if (step.kind === 'minigame' && step.choice) {
        bar.replaceChildren();
        for (const opt of step.choice.options) button(bar, opt.text, () => void skip(opt.id));
      } else void skip();
    });
  }
  game.ui.subscribe(refresh); refresh();
}
