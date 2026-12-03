try {
  const legacy = localStorage.getItem('autoflow.soundMuted');
  if (localStorage.getItem('afterchess.soundMuted') === null && legacy !== null) {
    localStorage.setItem('afterchess.soundMuted', legacy);
  }
} catch {}
let muted = localStorage.getItem('afterchess.soundMuted') === '1';
let ctx = null;
let lastTickAt = 0;
let noiseBuffer = null;
const sfxVolumes = { ui: 1, hover: 1, unit: 1 };
const sfxEnabled = { ui: true, hover: true, unit: true };

function ensureCtx() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  } catch {
    ctx = null;
  }
  return ctx;
}

function getNoiseBuffer(ac) {
  if (noiseBuffer && noiseBuffer.sampleRate === ac.sampleRate) return noiseBuffer;
  const len = Math.floor(ac.sampleRate * 0.4);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  noiseBuffer = buf;
  return noiseBuffer;
}

export function initSoundUnlock() {
  if (typeof window === 'undefined') return;
  const unlock = () => {
    const ac = ensureCtx();
    if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
  };
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', unlock, { capture: true });
}

export function tone(freq, dur, type, gain, delay = 0, slide, filterFreq, category = 'ui') {
  if (muted) return;
  if (sfxEnabled[category] === false) return;
  if (typeof document !== 'undefined' && document.hidden) return;
  try {
    const ac = ensureCtx();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime + Math.max(0, delay);
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, freq), t);
    if (slide !== undefined && slide !== null) {
      o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + Math.max(0.01, dur));
    }
    const volume = sfxVolumes[category] ?? 1;
    const safeGain = Math.min(0.06, Math.max(0, gain) * volume);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, safeGain), t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.02, dur));
    let last = g;
    if (filterFreq) {
      const f = ac.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(filterFreq, t);
      f.Q.setValueAtTime(0.8, t);
      g.connect(f);
      last = f;
    }
    o.connect(g);
    last.connect(ac.destination);
    o.start(t);
    o.stop(t + Math.max(0.02, dur) + 0.04);
  } catch {
    // Sound failure must never break UI.
  }
}

function noise(dur, gain, delay = 0, filterFreq = 1800, type = 'bandpass', q = 0.7, category = 'ui') {
  if (muted) return;
  if (sfxEnabled[category] === false) return;
  if (typeof document !== 'undefined' && document.hidden) return;
  try {
    const ac = ensureCtx();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime + Math.max(0, delay);
    const src = ac.createBufferSource();
    src.buffer = getNoiseBuffer(ac);
    const f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(filterFreq, t);
    f.Q.setValueAtTime(q, t);
    const g = ac.createGain();
    const volume = sfxVolumes[category] ?? 1;
    const safeGain = Math.min(0.06, Math.max(0, gain) * volume);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, safeGain), t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.02, dur));
    src.connect(f);
    f.connect(g);
    g.connect(ac.destination);
    src.start(t);
    src.stop(t + Math.max(0.02, dur) + 0.03);
  } catch {
    // Sound failure must never break UI.
  }
}

export function tick() {
  const now = performance.now();
  if (now - lastTickAt < 80) return;
  lastTickAt = now;
  tone(2400, 0.025, 'sine', 0.012, 0, 1800, 5000);
}

export function blip() {
  // Dark UI tap: muted low click, no cartoon slide-up.
  tone(220, 0.045, 'triangle', 0.028, 0, 160, 1200);
  noise(0.018, 0.008, 0, 900, 'bandpass', 0.9);
}

export function clickSoft() {
  tone(260, 0.04, 'triangle', 0.02, 0, 180, 1100);
}

export function hover() {
  tone(520, 0.03, 'sine', 0.01, 0, 420, 2400, 'hover');
}

export function open() {
  tone(140, 0.12, 'triangle', 0.022, 0, 220, 900);
  tone(330, 0.09, 'sine', 0.012, 0.015, 440, 1800);
  noise(0.05, 0.006, 0, 700, 'lowpass', 0.5);
}

export function close() {
  tone(220, 0.09, 'triangle', 0.02, 0, 120, 900);
  noise(0.04, 0.005, 0, 600, 'lowpass', 0.5);
}

export function select() {
  tone(420, 0.06, 'sine', 0.018, 0, 520, 2200);
  tone(210, 0.05, 'triangle', 0.01, 0, 180, 1000);
}

export function place() {
  // Unit placed on board/cell: solid stone thud + subtle edge.
  tone(110, 0.11, 'triangle', 0.045, 0, 70, 700);
  tone(220, 0.05, 'sine', 0.012, 0.01, 140, 1200);
  noise(0.035, 0.012, 0, 500, 'lowpass', 0.6);
}

export function pickup() {
  tone(180, 0.05, 'triangle', 0.018, 0, 260, 1400);
  noise(0.02, 0.006, 0, 1200, 'bandpass', 0.8);
}

export function buy() {
  // Purchase: magical dark riff (moved from reroll).
  tone(220, 0.09, 'sine', 0.02, 0, 330, 1800);
  tone(330, 0.1, 'sine', 0.022, 0.045, 440, 2200);
  tone(440, 0.12, 'triangle', 0.02, 0.09, 554.37, 2600);
  tone(554.37, 0.16, 'sine', 0.018, 0.135, 660, 3200);
  tone(277.18, 0.14, 'triangle', 0.01, 0.06, 220, 1400);
  noise(0.08, 0.004, 0.02, 1800, 'bandpass', 0.8);
}

export function sell() {
  tone(360, 0.08, 'triangle', 0.022, 0, 180, 1600);
  tone(180, 0.1, 'sine', 0.012, 0.02, 120, 900);
  noise(0.03, 0.006, 0, 900, 'lowpass', 0.7);
}

export function reroll() {
  // Reroll: arcane sweep/riff, distinct from buy.
  tone(164.81, 0.08, 'triangle', 0.02, 0, 246.94, 1400);
  tone(246.94, 0.09, 'sine', 0.018, 0.035, 329.63, 1800);
  tone(329.63, 0.11, 'sine', 0.02, 0.07, 493.88, 2200);
  tone(493.88, 0.14, 'triangle', 0.016, 0.11, 392, 2600);
  tone(392, 0.16, 'sine', 0.014, 0.15, 523.25, 3000);
  noise(0.07, 0.005, 0, 1400, 'bandpass', 0.7);
}

export function lock() {
  tone(180, 0.07, 'triangle', 0.024, 0, 140, 900);
  tone(420, 0.04, 'sine', 0.01, 0.01, 320, 1800);
}

export function xp() {
  tone(220, 0.1, 'sine', 0.018, 0, 330, 1800);
  tone(330, 0.12, 'sine', 0.014, 0.04, 440, 2200);
  tone(440, 0.14, 'triangle', 0.008, 0.08, 550, 2400);
}

export function chime() {
  // Dark success: minor-noir bell.
  tone(392, 0.14, 'sine', 0.03, 0, 440, 2600);
  tone(587.33, 0.18, 'sine', 0.022, 0.05, 523.25, 2800);
  tone(220, 0.12, 'triangle', 0.008, 0, 196, 900);
}

export function thunk() {
  tone(90, 0.14, 'triangle', 0.05, 0, 55, 500);
  noise(0.06, 0.014, 0, 350, 'lowpass', 0.4);
}

export function error() {
  tone(140, 0.18, 'sawtooth', 0.03, 0, 110, 700);
  tone(185, 0.14, 'triangle', 0.018, 0.03, 146, 800);
  noise(0.05, 0.008, 0, 500, 'lowpass', 0.8);
}

export function warn() {
  tone(180, 0.1, 'triangle', 0.02, 0, 150, 900);
  tone(220, 0.08, 'sine', 0.01, 0.03, 170, 1000);
}

export function starUp() {
  // Unit star upgrade: dark magical ascension.
  tone(392, 0.12, 'sine', 0.02, 0, 523.25, 2600);
  tone(523.25, 0.14, 'sine', 0.024, 0.05, 783.99, 3200);
  tone(783.99, 0.22, 'triangle', 0.02, 0.1, 1046.5, 4200);
  tone(196, 0.18, 'triangle', 0.012, 0, 261.63, 1400);
  noise(0.05, 0.004, 0.06, 2600, 'bandpass', 1.0);
}

export function shopCall() {
  // Shop summon/open: arcane chest reveal.
  tone(130.81, 0.12, 'triangle', 0.022, 0, 196, 900);
  tone(261.63, 0.1, 'sine', 0.016, 0.03, 392, 1800);
  tone(392, 0.14, 'sine', 0.014, 0.07, 523.25, 2400);
  noise(0.06, 0.006, 0, 1200, 'bandpass', 0.7);
}

export function countdownTick(second = 3) {
  // Clock ticking: dry mechanical tick-tock feel, last tick stronger.
  const last = second === 1;
  const tick = [0, 1, 0, 1, 0, 1][second] ?? 1;
  const hi = tick ? 2200 : 1800;
  const body = tick ? 820 : 680;
  const g = last ? 0.022 : 0.016;
  noise(last ? 0.03 : 0.016, g, 0, hi, 'bandpass', 2.4);
  noise(last ? 0.05 : 0.024, g * 0.45, 0, 900, 'lowpass', 0.8);
  tone(body, last ? 0.06 : 0.028, 'triangle', g * 0.55, 0, body * 0.7, 1800);
  tone(hi * 0.6, 0.018, 'sine', g * 0.25, 0, hi * 0.45, 3200);
  if (last) {
    noise(0.08, 0.006, 0.03, 1400, 'bandpass', 1.2);
    tone(440, 0.18, 'sine', 0.008, 0.02, 360, 1600);
  }
}

export function setSfxVolume(category, value) {
  if (!(category in sfxVolumes)) return;
  const v = Number(value);
  sfxVolumes[category] = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1;
}

export function setSfxEnabled(category, value) {
  if (!(category in sfxEnabled)) return;
  sfxEnabled[category] = Boolean(value);
}

export function getSfxVolume(category) {
  return sfxVolumes[category] ?? 1;
}

export function getSfxEnabled(category) {
  return sfxEnabled[category] !== false;
}

export function isMuted() {
  return muted;
}

export function setMuted(value) {
  muted = Boolean(value);
  try {
    localStorage.setItem('afterchess.soundMuted', muted ? '1' : '0');
  } catch {}
  return muted;
}

export function toggleMuted() {
  return setMuted(!muted);
}
