/** P1-a: mở khóa âm thanh bằng lần chạm đầu, tắt tiếng khi ẩn tab, tiếng mưa không bật sai (AudioContext giả). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { __resetAudioForTest, armAudioUnlock, playSfx, setRainAmbience, unlockAudio } from '../../src/game/sfx';

interface FakeCtx { state: string; os(state: string): void; resume: ReturnType<typeof vi.fn>; suspend: ReturnType<typeof vi.fn>; sources: number; bufferSources: number }
let made: FakeCtx[] = [];
let resumeMode: 'ok' | 'reject' | 'hang' = 'ok';
let doc: EventTarget & { visibilityState: string };
let win: EventTarget;

function param() { return { value: 0, setTargetAtTime: vi.fn(), setValueAtTime: vi.fn() }; }
function node() { const n: Record<string, unknown> = { connect: () => n, disconnect: vi.fn(), start: vi.fn(), stop: vi.fn(), gain: param(), frequency: param(), Q: param() }; return n; }

class FakeAudioContext extends EventTarget {
  state = 'suspended'; sampleRate = 44100; currentTime = 0; destination = node(); bufferSources = 0;
  resume = vi.fn(() => {
    if (resumeMode === 'hang') return new Promise<void>(() => undefined);
    if (resumeMode === 'reject') return Promise.reject(new Error('blocked'));
    return Promise.resolve().then(() => { this.state = 'running'; });
  });
  suspend = vi.fn(() => { this.state = 'suspended'; return Promise.resolve(); });
  createBuffer(_c: number, n: number) { return { getChannelData: () => new Float32Array(n) }; }
  createBufferSource() { this.bufferSources++; return node(); }
  createBiquadFilter() { return node(); }
  createGain() { return node(); }
  /** Hệ điều hành đổi trạng thái (iOS: cuộc gọi tới → 'interrupted'). */
  os(state: string) { this.state = state; this.dispatchEvent(new Event('statechange')); }
  constructor() { super(); made.push(this as unknown as FakeCtx); }
}

const flush = () => new Promise((r) => setTimeout(r, 0));
const visibility = (s: 'visible' | 'hidden') => { doc.visibilityState = s; doc.dispatchEvent(new Event('visibilitychange')); };

beforeEach(() => {
  made = []; resumeMode = 'ok';
  win = new EventTarget();
  doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('AudioContext', FakeAudioContext);
  __resetAudioForTest();
});
afterEach(() => { __resetAudioForTest(); vi.unstubAllGlobals(); });

describe('mở khóa âm thanh', () => {
  it('lần chạm đầu tạo ĐÚNG một AudioContext, resume và gỡ bộ nghe', async () => {
    armAudioUnlock(win as Window, doc as unknown as Document);
    expect(made.length).toBe(0);
    win.dispatchEvent(new Event('pointerdown'));
    await flush();
    expect(made.length).toBe(1);
    expect(made[0].resume).toHaveBeenCalled();
    expect(made[0].state).toBe('running');
    const calls = made[0].resume.mock.calls.length;
    win.dispatchEvent(new Event('touchend')); win.dispatchEvent(new Event('keydown'));
    await flush();
    expect(made.length).toBe(1);
    expect(made[0].resume.mock.calls.length).toBe(calls);   // bộ nghe đã gỡ
  });

  it('resume bị từ chối thì giữ bộ nghe, chờ lần chạm kế', async () => {
    resumeMode = 'reject';
    armAudioUnlock(win as Window, doc as unknown as Document);
    win.dispatchEvent(new Event('pointerdown'));
    await flush();
    resumeMode = 'ok';
    win.dispatchEvent(new Event('touchend'));
    await flush();
    expect(made.length).toBe(1);
    expect(made[0].state).toBe('running');
  });

  it('resume treo (headless) không chặn luồng: unlockAudio trả về ngay', () => {
    resumeMode = 'hang';
    const t0 = Date.now();
    unlockAudio();
    expect(Date.now() - t0).toBeLessThan(100);
  });
});

describe('tiếng mưa nền', () => {
  it('trước khi mở khóa không dựng gì; sau khi mở khóa mới bật đúng mức mới nhất', () => {
    setRainAmbience(0.3, 600);
    setRainAmbience(0.5, 700);
    expect(made.length).toBe(0);
    unlockAudio();
    expect(made.length).toBe(1);
    expect(made[0].bufferSources).toBeGreaterThanOrEqual(2);   // bộ đệm im lặng + vòng mưa
  });

  it('trời đã tạnh trước khi chạm thì chạm xong KHÔNG có mưa', () => {
    setRainAmbience(0.5, 700);
    setRainAmbience(0, 0);
    unlockAudio();
    expect(made[0].bufferSources).toBe(1);                      // chỉ bộ đệm im lặng
  });
});

describe('ẩn / hiện tab', () => {
  it('ẩn → suspend, hiện → resume; không await', async () => {
    armAudioUnlock(win as Window, doc as unknown as Document);
    unlockAudio(); await flush();
    visibility('hidden'); await flush();
    expect(made[0].suspend).toHaveBeenCalledTimes(1);
    expect(made[0].state).toBe('suspended');
    visibility('visible'); await flush();
    expect(made[0].state).toBe('running');
  });

  it('hiện lại mà resume lỗi thì gắn lại bộ nghe, lần chạm kế mở được', async () => {
    armAudioUnlock(win as Window, doc as unknown as Document);
    unlockAudio(); await flush();
    visibility('hidden'); await flush();
    resumeMode = 'reject';
    visibility('visible'); await flush();
    expect(made[0].state).toBe('suspended');
    resumeMode = 'ok';
    win.dispatchEvent(new Event('pointerdown')); await flush();
    expect(made[0].state).toBe('running');
  });

  it('mưa tạnh lúc tab ẩn → hiện lại không có vòng mưa mới', async () => {
    armAudioUnlock(win as Window, doc as unknown as Document);
    unlockAudio(); await flush();
    setRainAmbience(0.5, 700);
    const before = made[0].bufferSources;
    visibility('hidden'); await flush();
    setRainAmbience(0, 0);
    visibility('visible'); await flush();
    expect(made[0].bufferSources).toBe(before);
  });
});

describe("iOS: 'interrupted' (cuộc gọi, Siri…) và resume treo", () => {
  const start = async () => { armAudioUnlock(win as Window, doc as unknown as Document); unlockAudio(); await flush(); };

  it('bị ngắt lúc trang vẫn hiện → cú chạm kế mở lại được', async () => {
    await start();
    made[0].os('interrupted');
    expect(made[0].state).toBe('interrupted');
    win.dispatchEvent(new Event('touchend')); await flush();
    expect(made[0].state).toBe('running');
    const calls = made[0].resume.mock.calls.length;
    win.dispatchEvent(new Event('touchend')); await flush();
    expect(made[0].resume.mock.calls.length).toBe(calls);       // chạy lại rồi thì gỡ bộ nghe
  });

  it("phát tiếng lúc đang 'interrupted' cũng xin chạy lại", async () => {
    await start();
    made[0].state = 'interrupted';
    playSfx('sfx_tick'); await flush();
    expect(made[0].state).toBe('running');
  });

  it('hiện lại tab mà resume TREO (không từ chối) → cú chạm kế vẫn mở được', async () => {
    await start();
    visibility('hidden'); await flush();
    made[0].state = 'interrupted';
    resumeMode = 'hang';
    visibility('visible'); await flush();
    expect(made[0].state).toBe('interrupted');
    win.dispatchEvent(new Event('pointerdown')); await flush();  // vẫn treo
    resumeMode = 'ok';
    win.dispatchEvent(new Event('touchend')); await flush();
    expect(made[0].state).toBe('running');
  });

  it('tab đang ẩn thì im: không resume khi có tiếng phát / đổi trạng thái / chạm; lỡ chạy thì dừng lại', async () => {
    await start();
    visibility('hidden'); await flush();
    const calls = made[0].resume.mock.calls.length;
    playSfx('sfx_tick'); made[0].os('interrupted'); unlockAudio(); await flush();
    expect(made[0].resume.mock.calls.length).toBe(calls);
    made[0].os('running'); await flush();
    expect(made[0].state).toBe('suspended');
  });
});
