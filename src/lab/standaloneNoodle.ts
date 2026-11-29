/**
 * Trang thử riêng minigame "Bóp mì gói" (`?lab=noodle`, chỉ có ở bản test — xem main.ts).
 * Chạy thẳng module `mg_noodle` ngoài luồng game: không đụng save, không gửi analytics.
 */
import noodle from '../game/minigames/games/mg_noodle';
import type { MinigameInstance, MinigameResult } from '../game/minigames/types';

export function runStandaloneNoodle(app: HTMLElement): void {
  app.innerHTML = `
    <main class="home" data-testid="lab-noodle">
      <h1>${noodle.title}</h1>
      <p class="sub">Trang thử riêng minigame — không lưu tiến trình.</p>
      <ul>${noodle.rules.lines.map((l) => `<li>${l}</li>`).join('')}</ul>
      <div id="noodle-stage" style="margin:16px 0;min-height:300px"></div>
      <p id="noodle-result" class="build">Đang chơi…</p>
      <p><button id="noodle-again">Chơi lại</button> · <a href="./">← Về trang chủ</a></p>
    </main>`;
  const stage = app.querySelector<HTMLElement>('#noodle-stage')!;
  const out = app.querySelector<HTMLElement>('#noodle-result')!;
  const mem = new Map<string, unknown>();
  let instance: MinigameInstance | null = null;

  const start = () => {
    instance?.dispose();
    stage.innerHTML = '';
    out.textContent = 'Đang chơi…';
    instance = noodle.mount(stage, {
      seed: Math.floor(Math.random() * 0x100000000),
      opponentId: null,
      difficulty: null,
      save: { get: (k) => mem.get(k), set: (k, v) => { mem.set(k, v); } },
      onFinish: (r: MinigameResult) => {
        out.textContent = `Xong: ${'★'.repeat(r.stars ?? 0)}${'☆'.repeat(3 - (r.stars ?? 0))} · ${r.score ?? '?'} giây`;
      },
    });
  };
  app.querySelector('#noodle-again')!.addEventListener('click', start);
  start();
}
