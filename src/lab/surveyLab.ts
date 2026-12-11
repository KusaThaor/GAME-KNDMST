import { h, render } from 'preact';
import { useState } from 'preact/hooks';
import { FeedbackModal } from '../ui/game/overlays/NoticeModal';
import type { UiActions } from '../ui/game/store';
import { SURVEY } from '../config/survey';
import { IDENTITY_KEY } from '../account/identity';

function SurveyLabForm({ placement, intro, events }: { placement: 'demo_end' | 'exit' | 'return'; intro: string | null; events: string[] }) {
  const [visible, setVisible] = useState(true);
  const a = {
    feedbackSkip: () => { events.push('skip'); setVisible(false); },
    feedbackSubmitted: () => { events.push('submitted'); setVisible(false); },
    feedbackCancel: () => events.push('cancel'),
    feedbackPartADone: () => events.push('partA'),
    paidPacks: () => [],
  } as unknown as UiActions;
  return visible ? h(FeedbackModal, { a, placement, intro }) : null;
}

/**
 * Xem riêng form khảo sát (`?lab=survey&set=end|exit|return&who=account|guest`, chỉ bản test — xem main.ts).
 * /api/feedback và /api/contact bị giả (trả ok), không gọi server thật. Bấm nút thì ghi vào `window.__survey`.
 */
export function runSurveyLab(app: HTMLElement, params: URLSearchParams): void {
  const set = params.get('set') === 'exit' ? 'exit' : params.get('set') === 'return' ? 'return' : 'end';
  const who = params.get('who') === 'guest' ? 'guest' : 'account';
  const log: { url: string; body: unknown }[] = [];
  const events: string[] = [];
  (window as unknown as { __survey: unknown }).__survey = { log, events };
  const real = window.fetch.bind(window);
  window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.includes('/api/feedback') || url.includes('/api/contact')) {
      log.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null });
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return real(input, init);
  }) as typeof fetch;
  try { localStorage.setItem(IDENTITY_KEY, JSON.stringify(who === 'guest' ? { mode: 'guest' } : { mode: 'account', slot: '0123456789abcdef' })); } catch { /* bị chặn */ }
  document.body.classList.add('game');
  const touch = params.get('touch') === '1';
  const placement = set === 'end' ? 'demo_end' : set === 'exit' ? 'exit' : 'return';
  const intro = set === 'return' ? SURVEY.return_intro.replace('{page}', 'Trang 2') : null;
  app.innerHTML = '<div class="g-ui" data-device="' + (touch ? 'touch' : 'mouse') + '" style="position:fixed;inset:0;background:#cfe3c2"></div>';
  render(h(SurveyLabForm, { placement, intro, events }), app.firstElementChild as HTMLElement);
}
