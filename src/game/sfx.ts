/**
 * Tổng hợp âm thanh (WebAudio, không cần file).
 * Trình duyệt chặn trước thao tác đầu hoặc chạy headless/test không có AudioContext → bỏ qua im lặng, không lỗi.
 */
let ctx: AudioContext | null = null;
/** Nút đích tạm thời cho một lần phát (dùng để nén tiếng mưa khi đứng trong nhà). null = loa. */
let routeTo: AudioNode | null = null;
/** Tab đang ẩn: không tự resume khi có tiếng phát (tránh bật lại tiếng khi người chơi đã rời tab). */
let hiddenByTab = false;
/** Đã chạm lần đầu (mở khóa âm thanh). Tiếng mưa nền chỉ dựng sau lúc này. */
let unlocked = false;
/** Mức mưa mới nhất mà game yêu cầu trước khi mở khóa; áp ngay khi mở khóa nếu còn cần. */
let pendingRain: { gain: number; hz: number } | null = null;
const out = (ac: AudioContext): AudioNode => routeTo ?? ac.destination;

/**
 * Xin chạy lại khi context CHƯA chạy, bất kể vì sao: `suspended` (chưa chạm / ẩn tab) hay `interrupted` (iOS: có cuộc gọi, Siri…).
 * Tab đang ẩn thì thôi. Không chờ; lời hứa có thể treo mãi trên iOS nên lần nào cũng gọi lại, không giữ cờ "đang xin".
 */
function tryResume(ac: AudioContext): void {
  if (hiddenByTab || ac.state === 'running' || ac.state === 'closed') return;
  void Promise.resolve(ac.resume()).then(() => { if (ac.state === 'running') disarmUnlock(); }, () => undefined);
}

/** Hệ điều hành tự đổi trạng thái: đang chạy thì gỡ bộ nghe, bị ngắt lúc trang còn hiện thì gắn lại để cú chạm kế mở tiếng. */
function onStateChange(ac: AudioContext): void {
  try {
    if (ac !== ctx) return;
    if (ac.state === 'running') {
      if (hiddenByTab) void Promise.resolve(ac.suspend()).catch(() => undefined);   // xin chạy từ trước, tới lúc ẩn tab mới được → im
      else disarmUnlock();
    } else if (!hiddenByTab && unlocked && visibilityBound) armAudioUnlock();
  } catch { /* im lặng */ }
}

function getAudioContext(): AudioContext | null {
  try {
    const Ctor =
      (globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ??
      (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!ctx) {
      const made = new Ctor();
      ctx = made;
      made.addEventListener?.('statechange', () => onStateChange(made));
    }
    tryResume(ctx);
    return ctx;
  } catch {
    return null;
  }
}

interface ToneOpts {
  type?: OscillatorType;
  freq: number;
  freqEnd?: number;
  delay?: number;
  dur: number;
  gain: number;
  attack?: number;
}

function playTone(ac: AudioContext, opts: ToneOpts): void {
  const start = ac.currentTime + (opts.delay ?? 0);
  const atk = Math.min(opts.attack ?? 0.01, opts.dur * 0.4);
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(Math.max(20, opts.freq), start);
  if (opts.freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), start + opts.dur);
  }
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain), start + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, start + opts.dur);
  osc.connect(g).connect(out(ac));
  osc.start(start);
  osc.stop(start + opts.dur + 0.02);
}

interface NoiseOpts {
  delay?: number;
  dur: number;
  filterType?: BiquadFilterType;
  freq: number;
  q?: number;
  gain: number;
  attack?: number;
}

function playNoise(ac: AudioContext, opts: NoiseOpts): void {
  const start = ac.currentTime + (opts.delay ?? 0);
  const sampleCount = Math.max(1, Math.floor(ac.sampleRate * opts.dur));
  const buffer = ac.createBuffer(1, sampleCount, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) data[i] = Math.random() * 2 - 1;

  const src = ac.createBufferSource();
  src.buffer = buffer;

  const filter = ac.createBiquadFilter();
  filter.type = opts.filterType ?? 'bandpass';
  filter.frequency.setValueAtTime(opts.freq, start);
  if (opts.q !== undefined) filter.Q.setValueAtTime(opts.q, start);

  const g = ac.createGain();
  const atk = Math.min(opts.attack ?? 0.015, opts.dur * 0.4);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain), start + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, start + opts.dur);

  src.connect(filter).connect(g).connect(out(ac));
  src.start(start);
  src.stop(start + opts.dur + 0.02);
}

const SFX_SYNTH: Record<string, (ac: AudioContext) => void> = {
  sfx_book_drop: (ac) => {
    playTone(ac, { type: 'triangle', freq: 145, freqEnd: 48, dur: 0.14, gain: 0.14, attack: 0.005 });
    playNoise(ac, { filterType: 'bandpass', freq: 900, q: 1.2, dur: 0.08, gain: 0.07, attack: 0.004 });
  },
  sfx_school_drum_3beats: (ac) => {
    for (const delay of [0, 0.28, 0.56]) {
      playTone(ac, { type: 'sine', freq: 132, freqEnd: 58, delay, dur: 0.24, gain: 0.16, attack: 0.006 });
      playNoise(ac, { filterType: 'lowpass', freq: 420, delay, dur: 0.06, gain: 0.05, attack: 0.003 });
    }
  },
  /** Góc khám phá kp_08: một tiếng "tùng" nhỏ (nhẹ hơn hồi trống ra chơi). */
  sfx_school_drum_single: (ac) => {
    playTone(ac, { type: 'sine', freq: 120, freqEnd: 55, dur: 0.32, gain: 0.11, attack: 0.006 });
    playNoise(ac, { filterType: 'lowpass', freq: 380, dur: 0.06, gain: 0.035, attack: 0.003 });
  },
  sfx_shuttle_kick: (ac) => {
    playTone(ac, { type: 'triangle', freq: 270, freqEnd: 110, dur: 0.09, gain: 0.11, attack: 0.004 });
    playNoise(ac, { filterType: 'highpass', freq: 1800, dur: 0.06, gain: 0.04, attack: 0.003 });
  },
  sfx_chalk_wipe: (ac) => {
    playNoise(ac, { filterType: 'bandpass', freq: 1400, q: 1.6, dur: 0.26, gain: 0.06, attack: 0.04 });
  },
  sfx_camera_shutter: (ac) => {
    playNoise(ac, { filterType: 'highpass', freq: 2600, dur: 0.035, gain: 0.11, attack: 0.002 });
    playTone(ac, { type: 'sine', freq: 2200, freqEnd: 900, dur: 0.03, gain: 0.06, attack: 0.002 });
    playNoise(ac, { filterType: 'highpass', freq: 2200, delay: 0.055, dur: 0.04, gain: 0.09, attack: 0.002 });
  },
  sfx_rain_pour: (ac) => {
    playNoise(ac, { filterType: 'bandpass', freq: 1100, q: 0.7, dur: 0.9, gain: 0.05, attack: 0.18 });
  },
  sfx_summer_rain_thunder: (ac) => {
    playNoise(ac, { filterType: 'lowpass', freq: 140, dur: 1.2, gain: 0.14, attack: 0.08 });
    playTone(ac, { type: 'sine', freq: 65, freqEnd: 36, dur: 0.9, gain: 0.12, attack: 0.05 });
    playNoise(ac, { filterType: 'bandpass', freq: 1000, q: 0.7, delay: 0.15, dur: 0.9, gain: 0.05, attack: 0.15 });
  },
  sfx_birds_after_rain: (ac) => {
    for (const [delay, f0, f1] of [[0, 2300, 3100], [0.13, 2700, 2200], [0.28, 2500, 3300]] as const) {
      playTone(ac, { type: 'sine', freq: f0, freqEnd: f1, delay, dur: 0.08, gain: 0.05, attack: 0.01 });
    }
  },
  sfx_tick: (ac) => {
    playTone(ac, { type: 'sine', freq: 880, freqEnd: 1320, dur: 0.075, gain: 0.07, attack: 0.004 });
  },
  sfx_message_sent: (ac) => {
    playTone(ac, { type: 'sine', freq: 520, freqEnd: 1040, dur: 0.14, gain: 0.08, attack: 0.008 });
    playNoise(ac, { filterType: 'bandpass', freq: 1800, dur: 0.08, gain: 0.03, attack: 0.01 });
  },
  sfx_paper_fold: (ac) => {
    playNoise(ac, { filterType: 'bandpass', freq: 2200, q: 1.4, dur: 0.12, gain: 0.06, attack: 0.015 });
  },
  sfx_water_splash: (ac) => {
    playNoise(ac, { filterType: 'bandpass', freq: 1300, q: 0.9, dur: 0.25, gain: 0.08, attack: 0.01 });
    playTone(ac, { type: 'sine', freq: 420, freqEnd: 760, delay: 0.04, dur: 0.08, gain: 0.05, attack: 0.005 });
  },
  /** Bảng việc nhỏ: xong một việc — hai nốt nhẹ đi lên. */
  sfx_checklist_tick: (ac) => {
    playTone(ac, { type: 'triangle', freq: 660, dur: 0.09, gain: 0.05, attack: 0.004 });
    playTone(ac, { type: 'triangle', freq: 880, delay: 0.08, dur: 0.12, gain: 0.05, attack: 0.004 });
  },
  /** Bảng việc nhỏ: xong hết — ba nốt rải. */
  sfx_checklist_all: (ac) => {
    for (const [i, f] of [523, 659, 784, 1047].entries()) playTone(ac, { type: 'triangle', freq: f, delay: i * 0.09, dur: 0.16, gain: 0.05, attack: 0.004 });
  },
  sfx_memory_blur: (ac) => {
    playTone(ac, { type: 'sine', freq: 523.25, freqEnd: 392, dur: 0.45, gain: 0.07, attack: 0.04 });
    playTone(ac, { type: 'triangle', freq: 392, freqEnd: 293.66, delay: 0.14, dur: 0.55, gain: 0.055, attack: 0.04 });
  },
  sfx_memory_clear: (ac) => {
    playTone(ac, { type: 'sine', freq: 440, delay: 0, dur: 0.24, gain: 0.07, attack: 0.015 });
    playTone(ac, { type: 'sine', freq: 554.37, delay: 0.09, dur: 0.28, gain: 0.075, attack: 0.015 });
    playTone(ac, { type: 'sine', freq: 659.25, delay: 0.18, dur: 0.42, gain: 0.08, attack: 0.02 });
  },
};

const SFX_ALIASES: Record<string, string> = {
  tick: 'sfx_tick',
  sfx_school_drum_recess: 'sfx_school_drum_3beats',
  sfx_drum_roll_summer_cicadas: 'sfx_school_drum_3beats',
  sfx_paper_unfold: 'sfx_paper_fold',
  sfx_cardboard_rustle: 'sfx_paper_fold',
  sfx_box_open: 'sfx_paper_fold',
  sfx_tin_box_rattle: 'sfx_tick',
  sfx_ambient_room_night: 'sfx_rain_pour',
};

export const KNOWN_SFX_CUES: readonly string[] = Object.keys(SFX_SYNTH);

export interface SfxOpts {
  /** Nén âm qua lowpass (Hz) + hạ âm lượng — nghe như từ ngoài hiên vọng vào. */
  muffle?: { lowpass_hz: number; gain: number };
}

/** Phát một mã âm thanh (`sfx_*`); thiếu AudioContext hoặc không rõ mã → bỏ qua im lặng. */
export function playSfx(cue: string, opts?: SfxOpts): void {
  try {
    if (!cue) return;
    const key = SFX_ALIASES[cue] ?? cue;
    const synth = SFX_SYNTH[key];
    if (!synth) return;
    const ac = getAudioContext();
    if (!ac) return;
    if (opts?.muffle) {
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = opts.muffle.lowpass_hz;
      const g = ac.createGain();
      g.gain.value = opts.muffle.gain;
      lp.connect(g).connect(ac.destination);
      routeTo = lp;
      try { synth(ac); } finally { routeTo = null; }
      setTimeout(() => { try { lp.disconnect(); g.disconnect(); } catch { /* đã ngắt */ } }, 3000);
      return;
    }
    synth(ac);
  } catch { routeTo = null; /* không có âm thanh cũng không sao */ }
}

/** Tiếng mưa nền liên tục (một vòng nhiễu lặp → lowpass → gain). */
let rainBed: { src: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode } | null = null;

/**
 * Đặt tiếng mưa nền: `gain` = 0 → tắt dần. `lowpass_hz` thấp = nghe trầm, như mưa ngoài hiên khi ngồi trong lớp.
 * Đổi mức mượt trong ~0,6 giây. Không có AudioContext → bỏ qua im lặng.
 */
export function setRainAmbience(gain: number, lowpass_hz: number): void {
  try {
    if (!unlocked) { pendingRain = gain > 0 ? { gain, hz: lowpass_hz } : null; return; }
    if (gain <= 0 && !rainBed) return;
    const ac = getAudioContext();
    if (!ac) return;
    if (!rainBed) {
      const len = Math.floor(ac.sampleRate * 2);
      const buffer = ac.createBuffer(1, len, ac.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const src = ac.createBufferSource();
      src.buffer = buffer; src.loop = true;
      const filter = ac.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = lowpass_hz; filter.Q.value = 0.4;
      const g = ac.createGain();
      g.gain.value = 0.0001;
      src.connect(filter).connect(g).connect(ac.destination);
      src.start();
      rainBed = { src, filter, gain: g };
    }
    const now = ac.currentTime;
    rainBed.filter.frequency.setTargetAtTime(Math.max(80, lowpass_hz), now, 0.2);
    rainBed.gain.gain.setTargetAtTime(Math.max(0.0001, gain), now, 0.2);
    if (gain <= 0) {
      const bed = rainBed;
      rainBed = null;
      setTimeout(() => { try { bed.src.stop(); bed.src.disconnect(); bed.filter.disconnect(); bed.gain.disconnect(); } catch { /* đã dừng */ } }, 1200);
    }
  } catch { /* không có âm thanh cũng không sao */ }
}

export function playTransitionSound(kind: 'to_day' | 'to_hub'): void {
  try {
    const ac = getAudioContext();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator(), gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(kind === 'to_day' ? 330 : 520, now);
    osc.frequency.exponentialRampToValueAtTime(kind === 'to_day' ? 660 : 260, now + 0.6);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
    osc.connect(gain).connect(ac.destination);
    osc.start(now); osc.stop(now + 0.75);
  } catch { /* không có âm thanh cũng không sao */ }
}

// ---------------------------------------------------------------- Mở khóa âm thanh + tắt tiếng khi ẩn tab

const UNLOCK_EVENTS = ['pointerdown', 'touchend', 'keydown'] as const;
let unlockArmed: { doc: Document; win: Window } | null = null;

function disarmUnlock(): void {
  if (!unlockArmed) return;
  for (const ev of UNLOCK_EVENTS) unlockArmed.win.removeEventListener(ev, unlockAudio, true);
  unlockArmed = null;
}

/**
 * Mở khóa âm thanh bằng lần chạm/phím đầu tiên (trình duyệt điện thoại chặn AudioContext tới lúc đó):
 * tạo/resume AudioContext + phát bộ đệm im lặng, rồi dựng tiếng mưa nền nếu đang cần. Không chờ (không await).
 * Chỉ gỡ bộ nghe khi context đã thật sự chạy; còn chưa chạy thì chờ lần chạm kế.
 */
export function unlockAudio(): void {
  try {
    const ac = getAudioContext();
    if (!ac) { unlocked = true; disarmUnlock(); return; }
    if (ac.state !== 'running' && !hiddenByTab) {
      // Lời xin chạy đã gửi trong getAudioContext() — ngay trong cú chạm này.
      try {
        const src = ac.createBufferSource();
        src.buffer = ac.createBuffer(1, 1, ac.sampleRate);
        src.connect(ac.destination);
        src.start(0);
      } catch { /* im lặng */ }
    } else if (ac.state === 'running') {
      disarmUnlock();
    }
    if (!unlocked) {
      unlocked = true;
      const p = pendingRain;
      pendingRain = null;
      if (p) setRainAmbience(p.gain, p.hz);
    }
  } catch { /* không có âm thanh cũng không sao */ }
}

function onVisibility(): void {
  try {
    const hidden = document.visibilityState === 'hidden';
    hiddenByTab = hidden;
    if (!ctx) return;
    if (hidden) {
      void Promise.resolve(ctx.suspend()).catch(() => undefined);
    } else {
      // Gắn lại bộ nghe TRƯỚC (iOS hay để lời hứa treo thay vì từ chối); chạy được thì tự gỡ.
      if (ctx.state !== 'running') armAudioUnlock();
      tryResume(ctx);
    }
  } catch { /* im lặng */ }
}

/** Gắn bộ nghe mở khóa (1 lần, capture) và bộ nghe ẩn/hiện tab. Gọi một lần lúc khởi động game. */
export function armAudioUnlock(win: Window = window, doc: Document = document): void {
  if (!unlockArmed) {
    unlockArmed = { doc, win };
    for (const ev of UNLOCK_EVENTS) win.addEventListener(ev, unlockAudio, true);
  }
  if (!visibilityBound) {
    visibilityBound = true;
    hiddenByTab = doc.visibilityState === 'hidden';
    doc.addEventListener('visibilitychange', onVisibility);
  }
}
let visibilityBound = false;

/** Chỉ dùng trong test: đưa module về trạng thái ban đầu. */
export function __resetAudioForTest(): void {
  disarmUnlock();
  ctx = null; rainBed = null; unlocked = false; pendingRain = null; hiddenByTab = false; visibilityBound = false;
}
