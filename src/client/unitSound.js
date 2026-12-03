/**
 * Separate Web Audio module for unit combat sounds.
 * No audio files, no libraries - only OscillatorNode/NoiseBuffer -> GainNode -> destination.
 * Config is editable through Unit Lab tuning (getUnitSoundConfig/setUnitSoundConfig).
 */

let ctx = null;
let muted = false;
let enabled = true;
let volume = 1;
let noiseBuffer = null;

/** @type {Record<string, UnitSoundProfile>} */
const unitConfigs = {};

export const UNIT_SOUND_EVENTS = ['attack', 'cast', 'hit', 'death'];

const DEFAULT_EVENT = {
  attack: { enabled: true, wave: 'triangle', freq: 220, freqEnd: 140, duration: 0.08, gain: 0.025, filter: 990, noise: 0.008, noiseFilter: 600 },
  cast:   { enabled: true, wave: 'sine',     freq: 320, freqEnd: 520, duration: 0.18, gain: 0.03,  filter: 2600, noise: 0.006, noiseFilter: 1800 },
  hit:    { enabled: true, wave: 'triangle', freq: 160, freqEnd: 90,  duration: 0.06, gain: 0.03,  filter: 1400, noise: 0.018, noiseFilter: 900  },
  death:  { enabled: true, wave: 'sawtooth', freq: 180, freqEnd: 55,  duration: 0.28, gain: 0.032, filter: 1200, noise: 0.02,  noiseFilter: 700  },
};

const S = (event, patch) => ({ ...DEFAULT_EVENT[event], ...patch });

const UNIT_SOUND_PROFILES = {
  squire: {
    attack: S('attack', { wave: 'triangle', freq: 260, freqEnd: 120, duration: 0.09, gain: 0.026, filter: 880, noise: 0.017, noiseFilter: 450 }),
    cast:   S('cast',   { wave: 'square',   freq: 180, freqEnd: 90,  duration: 0.22, gain: 0.034, filter: 1200, noise: 0.03,  noiseFilter: 700 }),
    hit:    S('hit',    { wave: 'triangle', freq: 200, freqEnd: 110, duration: 0.07, gain: 0.03,  filter: 1400, noise: 0.02,  noiseFilter: 800 }),
    death:  S('death',  { wave: 'sawtooth', freq: 220, freqEnd: 70,  duration: 0.32, gain: 0.03,  filter: 1100, noise: 0.022, noiseFilter: 600 }),
  },
  lightfoot: {
    attack: S('attack', { wave: 'sawtooth', freq: 720, freqEnd: 260, duration: 0.055, gain: 0.02, filter: 2310, noise: 0.011, noiseFilter: 1600 }),
    cast:   S('cast',   { wave: 'triangle', freq: 980, freqEnd: 420, duration: 0.12,  gain: 0.026, filter: 5200, noise: 0.01,  noiseFilter: 3800 }),
    hit:    S('hit',    { wave: 'triangle', freq: 320, freqEnd: 180, duration: 0.05,  gain: 0.028, filter: 2200, noise: 0.014, noiseFilter: 1800 }),
    death:  S('death',  { wave: 'triangle', freq: 420, freqEnd: 90,  duration: 0.24,  gain: 0.028, filter: 1600, noise: 0.016, noiseFilter: 900 }),
  },
  arcanist: {
    attack: S('attack', { wave: 'sine',     freq: 640, freqEnd: 920, duration: 0.11, gain: 0.019, filter: 2310, noise: 0.004, noiseFilter: 1300 }),
    cast:   S('cast',   { wave: 'sine',     freq: 280, freqEnd: 1120,duration: 0.32, gain: 0.03,  filter: 5200, noise: 0.008, noiseFilter: 3000 }),
    hit:    S('hit',    { wave: 'sine',     freq: 520, freqEnd: 220, duration: 0.07, gain: 0.024, filter: 3000, noise: 0.008, noiseFilter: 1600 }),
    death:  S('death',  { wave: 'triangle', freq: 520, freqEnd: 80,  duration: 0.34, gain: 0.028, filter: 2200, noise: 0.012, noiseFilter: 900 }),
  },
  paladin: {
    attack: S('attack', { wave: 'triangle', freq: 220, freqEnd: 160, duration: 0.12, gain: 0.024, filter: 990, noise: 0.013, noiseFilter: 600 }),
    cast:   S('cast',   { wave: 'sine',     freq: 392, freqEnd: 784, duration: 0.38, gain: 0.028, filter: 3600, noise: 0.005, noiseFilter: 2200 }),
    hit:    S('hit',    { wave: 'triangle', freq: 180, freqEnd: 100, duration: 0.07, gain: 0.03,  filter: 1400, noise: 0.02,  noiseFilter: 900 }),
    death:  S('death',  { wave: 'sawtooth', freq: 260, freqEnd: 65,  duration: 0.36, gain: 0.03,  filter: 1200, noise: 0.02,  noiseFilter: 700 }),
  },
  ghoul: {
    attack: S('attack', { wave: 'sawtooth', freq: 170, freqEnd: 95,  duration: 0.1,  gain: 0.024, filter: 700, noise: 0.02, noiseFilter: 450 }),
    cast:   S('cast',   { wave: 'sawtooth', freq: 110, freqEnd: 180, duration: 0.28, gain: 0.03,  filter: 1000, noise: 0.024, noiseFilter: 600 }),
    hit:    S('hit',    { wave: 'triangle', freq: 150, freqEnd: 80,  duration: 0.06, gain: 0.03,  filter: 1200, noise: 0.022, noiseFilter: 700 }),
    death:  S('death',  { wave: 'sawtooth', freq: 140, freqEnd: 45,  duration: 0.35, gain: 0.032, filter: 900,  noise: 0.026, noiseFilter: 500 }),
  },
  crypt_archer: {
    attack: S('attack', { wave: 'triangle', freq: 520, freqEnd: 240, duration: 0.06, gain: 0.019, filter: 2090, noise: 0.013, noiseFilter: 1400 }),
    cast:   S('cast',   { wave: 'triangle', freq: 380, freqEnd: 180, duration: 0.2,  gain: 0.024, filter: 2400, noise: 0.022, noiseFilter: 1600 }),
    hit:    S('hit',    { wave: 'triangle', freq: 260, freqEnd: 140, duration: 0.05, gain: 0.026, filter: 2000, noise: 0.016, noiseFilter: 1400 }),
    death:  S('death',  { wave: 'sawtooth', freq: 220, freqEnd: 60,  duration: 0.3,  gain: 0.028, filter: 1200, noise: 0.02,  noiseFilter: 700 }),
  },
  necromancer: {
    attack: S('attack', { wave: 'sine',     freq: 260, freqEnd: 180, duration: 0.14, gain: 0.017, filter: 1210, noise: 0.006, noiseFilter: 700 }),
    cast:   S('cast',   { wave: 'sawtooth', freq: 140, freqEnd: 320, duration: 0.36, gain: 0.028, filter: 1600, noise: 0.014, noiseFilter: 900 }),
    hit:    S('hit',    { wave: 'triangle', freq: 180, freqEnd: 100, duration: 0.07, gain: 0.026, filter: 1400, noise: 0.014, noiseFilter: 900 }),
    death:  S('death',  { wave: 'sawtooth', freq: 200, freqEnd: 50,  duration: 0.4,  gain: 0.03,  filter: 1000, noise: 0.02,  noiseFilter: 600 }),
  },
  bone_dragon: {
    attack: S('attack', { wave: 'sawtooth', freq: 120, freqEnd: 70,  duration: 0.16, gain: 0.029,  filter: 700, noise: 0.021,  noiseFilter: 450 }),
    cast:   S('cast',   { wave: 'sawtooth', freq: 90,  freqEnd: 220, duration: 0.45, gain: 0.038, filter: 1400, noise: 0.035, noiseFilter: 1200 }),
    hit:    S('hit',    { wave: 'triangle', freq: 140, freqEnd: 70,  duration: 0.08, gain: 0.032, filter: 1200, noise: 0.024, noiseFilter: 700 }),
    death:  S('death',  { wave: 'sawtooth', freq: 160, freqEnd: 40,  duration: 0.5,  gain: 0.038, filter: 900,  noise: 0.03,  noiseFilter: 500 }),
  },
  scrapbot: {
    attack: S('attack', { wave: 'square',   freq: 180, freqEnd: 120, duration: 0.07, gain: 0.022,  filter: 770, noise: 0.014,  noiseFilter: 900 }),
    cast:   S('cast',   { wave: 'square',   freq: 440, freqEnd: 660, duration: 0.24, gain: 0.022, filter: 2600, noise: 0.012, noiseFilter: 2400 }),
    hit:    S('hit',    { wave: 'square',   freq: 220, freqEnd: 140, duration: 0.05, gain: 0.028, filter: 1600, noise: 0.018, noiseFilter: 1400 }),
    death:  S('death',  { wave: 'sawtooth', freq: 240, freqEnd: 60,  duration: 0.3,  gain: 0.03,  filter: 1200, noise: 0.024, noiseFilter: 900 }),
  },
  steamgunner: {
    attack: S('attack', { wave: 'triangle', freq: 900, freqEnd: 220, duration: 0.045,gain: 0.022,  filter: 2860, noise: 0.02, noiseFilter: 2100 }),
    cast:   S('cast',   { wave: 'sawtooth', freq: 700, freqEnd: 180, duration: 0.2,  gain: 0.028, filter: 3800, noise: 0.03,  noiseFilter: 3200 }),
    hit:    S('hit',    { wave: 'triangle', freq: 240, freqEnd: 120, duration: 0.05, gain: 0.028, filter: 1800, noise: 0.018, noiseFilter: 1400 }),
    death:  S('death',  { wave: 'sawtooth', freq: 200, freqEnd: 55,  duration: 0.32, gain: 0.03,  filter: 1100, noise: 0.024, noiseFilter: 800 }),
  },
  sparkmage: {
    attack: S('attack', { wave: 'sine',     freq: 1200,freqEnd: 480, duration: 0.06, gain: 0.017, filter: 3300, noise: 0.006, noiseFilter: 2500 }),
    cast:   S('cast',   { wave: 'sawtooth', freq: 320, freqEnd: 1600,duration: 0.26, gain: 0.026, filter: 5600, noise: 0.014, noiseFilter: 4200 }),
    hit:    S('hit',    { wave: 'sine',     freq: 480, freqEnd: 200, duration: 0.05, gain: 0.024, filter: 3200, noise: 0.01,  noiseFilter: 2600 }),
    death:  S('death',  { wave: 'triangle', freq: 360, freqEnd: 70,  duration: 0.3,  gain: 0.028, filter: 1800, noise: 0.016, noiseFilter: 1000 }),
  },
  siege_colossus: {
    attack: S('attack', { wave: 'triangle', freq: 120, freqEnd: 60,  duration: 0.14, gain: 0.032, filter: 700,  noise: 0.028,  noiseFilter: 450 }),
    cast:   S('cast',   { wave: 'sawtooth', freq: 80,  freqEnd: 45,  duration: 0.4,  gain: 0.048, filter: 800,  noise: 0.045, noiseFilter: 450 }),
    hit:    S('hit',    { wave: 'triangle', freq: 140, freqEnd: 70,  duration: 0.07, gain: 0.032, filter: 1200, noise: 0.024, noiseFilter: 700 }),
    death:  S('death',  { wave: 'sawtooth', freq: 120, freqEnd: 35,  duration: 0.5,  gain: 0.04,  filter: 800,  noise: 0.035, noiseFilter: 400 }),
  },
  direwolf: {
    attack: S('attack', { wave: 'sawtooth', freq: 220, freqEnd: 110, duration: 0.09, gain: 0.027, filter: 770, noise: 0.022, noiseFilter: 450 }),
    cast:   S('cast',   { wave: 'sawtooth', freq: 160, freqEnd: 80,  duration: 0.18, gain: 0.038, filter: 1200, noise: 0.036, noiseFilter: 700 }),
    hit:    S('hit',    { wave: 'triangle', freq: 180, freqEnd: 90,  duration: 0.06, gain: 0.03,  filter: 1300, noise: 0.022, noiseFilter: 800 }),
    death:  S('death',  { wave: 'sawtooth', freq: 180, freqEnd: 50,  duration: 0.32, gain: 0.032, filter: 1000, noise: 0.026, noiseFilter: 600 }),
  },
  boar_rider: {
    attack: S('attack', { wave: 'triangle', freq: 160, freqEnd: 90,  duration: 0.1,  gain: 0.027, filter: 700, noise: 0.02, noiseFilter: 450 }),
    cast:   S('cast',   { wave: 'sawtooth', freq: 100, freqEnd: 60,  duration: 0.24, gain: 0.042, filter: 900,  noise: 0.038, noiseFilter: 500 }),
    hit:    S('hit',    { wave: 'triangle', freq: 150, freqEnd: 80,  duration: 0.07, gain: 0.03,  filter: 1200, noise: 0.022, noiseFilter: 700 }),
    death:  S('death',  { wave: 'sawtooth', freq: 150, freqEnd: 45,  duration: 0.34, gain: 0.032, filter: 1000, noise: 0.026, noiseFilter: 600 }),
  },
  owl_sage: {
    attack: S('attack', { wave: 'sine',     freq: 740, freqEnd: 520, duration: 0.12, gain: 0.016, filter: 2310, noise: 0.004, noiseFilter: 1600 }),
    cast:   S('cast',   { wave: 'sine',     freq: 440, freqEnd: 880, duration: 0.34, gain: 0.024, filter: 3600, noise: 0.004, noiseFilter: 2600 }),
    hit:    S('hit',    { wave: 'sine',     freq: 360, freqEnd: 220, duration: 0.06, gain: 0.022, filter: 2600, noise: 0.008, noiseFilter: 1600 }),
    death:  S('death',  { wave: 'triangle', freq: 320, freqEnd: 90,  duration: 0.32, gain: 0.026, filter: 1800, noise: 0.012, noiseFilter: 900 }),
  },
  elder_bear: {
    attack: S('attack', { wave: 'sawtooth', freq: 110, freqEnd: 70,  duration: 0.14, gain: 0.03, filter: 700,  noise: 0.024, noiseFilter: 450 }),
    cast:   S('cast',   { wave: 'sawtooth', freq: 75,  freqEnd: 140, duration: 0.42, gain: 0.04,  filter: 800,  noise: 0.038, noiseFilter: 450 }),
    hit:    S('hit',    { wave: 'triangle', freq: 130, freqEnd: 70,  duration: 0.07, gain: 0.032, filter: 1100, noise: 0.024, noiseFilter: 700 }),
    death:  S('death',  { wave: 'sawtooth', freq: 130, freqEnd: 40,  duration: 0.42, gain: 0.034, filter: 900,  noise: 0.028, noiseFilter: 500 }),
  },
  imp: {
    attack: S('attack', { wave: 'sawtooth', freq: 520, freqEnd: 320, duration: 0.08, gain: 0.019, filter: 1760, noise: 0.008, noiseFilter: 1200 }),
    cast:   S('cast',   { wave: 'sawtooth', freq: 280, freqEnd: 720, duration: 0.24, gain: 0.03,  filter: 2800, noise: 0.018, noiseFilter: 1800 }),
    hit:    S('hit',    { wave: 'triangle', freq: 240, freqEnd: 140, duration: 0.05, gain: 0.026, filter: 1800, noise: 0.014, noiseFilter: 1200 }),
    death:  S('death',  { wave: 'sawtooth', freq: 260, freqEnd: 70,  duration: 0.28, gain: 0.028, filter: 1400, noise: 0.02,  noiseFilter: 800 }),
  },
  hellhound: {
    attack: S('attack', { wave: 'sawtooth', freq: 180, freqEnd: 100, duration: 0.1,  gain: 0.026, filter: 770, noise: 0.021,  noiseFilter: 450 }),
    cast:   S('cast',   { wave: 'sawtooth', freq: 140, freqEnd: 260, duration: 0.28, gain: 0.034, filter: 1600, noise: 0.034, noiseFilter: 1100 }),
    hit:    S('hit',    { wave: 'triangle', freq: 170, freqEnd: 90,  duration: 0.06, gain: 0.03,  filter: 1300, noise: 0.022, noiseFilter: 800 }),
    death:  S('death',  { wave: 'sawtooth', freq: 160, freqEnd: 50,  duration: 0.34, gain: 0.032, filter: 1100, noise: 0.026, noiseFilter: 700 }),
  },
  doomguard: {
    attack: S('attack', { wave: 'sawtooth', freq: 150, freqEnd: 85,  duration: 0.12, gain: 0.029,  filter: 700, noise: 0.021,  noiseFilter: 450 }),
    cast:   S('cast',   { wave: 'square',   freq: 110, freqEnd: 70,  duration: 0.3,  gain: 0.038, filter: 1000, noise: 0.034, noiseFilter: 650 }),
    hit:    S('hit',    { wave: 'triangle', freq: 150, freqEnd: 80,  duration: 0.07, gain: 0.032, filter: 1200, noise: 0.022, noiseFilter: 800 }),
    death:  S('death',  { wave: 'sawtooth', freq: 140, freqEnd: 45,  duration: 0.38, gain: 0.034, filter: 1000, noise: 0.028, noiseFilter: 600 }),
  },
  pit_fiend: {
    attack: S('attack', { wave: 'sawtooth', freq: 220, freqEnd: 120, duration: 0.11, gain: 0.024, filter: 990, noise: 0.018, noiseFilter: 600 }),
    cast:   S('cast',   { wave: 'sawtooth', freq: 90,  freqEnd: 55,  duration: 0.4,  gain: 0.044, filter: 1000, noise: 0.042, noiseFilter: 550 }),
    hit:    S('hit',    { wave: 'triangle', freq: 160, freqEnd: 85,  duration: 0.07, gain: 0.03,  filter: 1300, noise: 0.022, noiseFilter: 800 }),
    death:  S('death',  { wave: 'sawtooth', freq: 140, freqEnd: 40,  duration: 0.44, gain: 0.036, filter: 900,  noise: 0.03,  noiseFilter: 500 }),
  },
  scout: {
    attack: S('attack', { wave: 'triangle', freq: 680, freqEnd: 320, duration: 0.055,gain: 0.017, filter: 2420, noise: 0.01, noiseFilter: 1800 }),
    cast:   S('cast',   { wave: 'triangle', freq: 920, freqEnd: 380, duration: 0.14, gain: 0.026, filter: 5000, noise: 0.012, noiseFilter: 3800 }),
    hit:    S('hit',    { wave: 'triangle', freq: 260, freqEnd: 150, duration: 0.05, gain: 0.026, filter: 2200, noise: 0.014, noiseFilter: 1600 }),
    death:  S('death',  { wave: 'triangle', freq: 340, freqEnd: 90,  duration: 0.26, gain: 0.026, filter: 1600, noise: 0.014, noiseFilter: 900 }),
  },
  blade_dancer: {
    attack: S('attack', { wave: 'sawtooth', freq: 860, freqEnd: 420, duration: 0.06, gain: 0.019, filter: 2640, noise: 0.01, noiseFilter: 1800 }),
    cast:   S('cast',   { wave: 'triangle', freq: 620, freqEnd: 980, duration: 0.2,  gain: 0.028, filter: 4400, noise: 0.016, noiseFilter: 3200 }),
    hit:    S('hit',    { wave: 'triangle', freq: 300, freqEnd: 160, duration: 0.05, gain: 0.026, filter: 2200, noise: 0.014, noiseFilter: 1600 }),
    death:  S('death',  { wave: 'triangle', freq: 360, freqEnd: 80,  duration: 0.28, gain: 0.028, filter: 1600, noise: 0.016, noiseFilter: 900 }),
  },
  starweaver: {
    attack: S('attack', { wave: 'sine',     freq: 880, freqEnd: 1320,duration: 0.1,  gain: 0.017, filter: 2860, noise: 0.004, noiseFilter: 1800 }),
    cast:   S('cast',   { wave: 'sine',     freq: 440, freqEnd: 1320,duration: 0.34, gain: 0.026, filter: 5600, noise: 0.006, noiseFilter: 3200 }),
    hit:    S('hit',    { wave: 'sine',     freq: 520, freqEnd: 260, duration: 0.06, gain: 0.022, filter: 3200, noise: 0.008, noiseFilter: 1800 }),
    death:  S('death',  { wave: 'triangle', freq: 520, freqEnd: 90,  duration: 0.34, gain: 0.026, filter: 2200, noise: 0.012, noiseFilter: 1000 }),
  },
  ancient_warden: {
    attack: S('attack', { wave: 'triangle', freq: 140, freqEnd: 85,  duration: 0.13, gain: 0.029,  filter: 700, noise: 0.021,  noiseFilter: 450 }),
    cast:   S('cast',   { wave: 'sine',     freq: 220, freqEnd: 440, duration: 0.36, gain: 0.028, filter: 2200, noise: 0.01,  noiseFilter: 1400 }),
    hit:    S('hit',    { wave: 'triangle', freq: 140, freqEnd: 75,  duration: 0.07, gain: 0.032, filter: 1200, noise: 0.024, noiseFilter: 700 }),
    death:  S('death',  { wave: 'sawtooth', freq: 160, freqEnd: 45,  duration: 0.4,  gain: 0.032, filter: 1000, noise: 0.026, noiseFilter: 600 }),
  },
};

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function ensureCtx() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  const Ctor = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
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

function normalizeEvent(raw, fallback) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const wave = ['sine', 'triangle', 'square', 'sawtooth'].includes(src.wave) ? src.wave : fallback.wave;
  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : fallback.enabled,
    wave,
    freq: clamp(Number(src.freq ?? fallback.freq), 30, 4000),
    freqEnd: clamp(Number(src.freqEnd ?? fallback.freqEnd), 30, 4000),
    duration: clamp(Number(src.duration ?? fallback.duration), 0.02, 1.5),
    gain: clamp(Number(src.gain ?? fallback.gain), 0, 0.06),
    filter: clamp(Number(src.filter ?? fallback.filter), 100, 8000),
    noise: clamp(Number(src.noise ?? fallback.noise), 0, 0.06),
    noiseFilter: clamp(Number(src.noiseFilter ?? fallback.noiseFilter), 100, 8000),
  };
}

export function defaultUnitSoundEvent(event, attackStyle = 'melee', defId) {
  const byUnit = defId ? UNIT_SOUND_PROFILES[defId]?.[event] : undefined;
  const base = byUnit ?? DEFAULT_EVENT[event] ?? DEFAULT_EVENT.attack;
  return normalizeEvent(base, DEFAULT_EVENT[event] ?? DEFAULT_EVENT.attack);
}

export function defaultUnitSoundProfile(attackStyle = 'melee', defId) {
  if (defId && UNIT_SOUND_PROFILES[defId]) {
    const p = UNIT_SOUND_PROFILES[defId];
    return {
      attack: normalizeEvent(p.attack, DEFAULT_EVENT.attack),
      cast: normalizeEvent(p.cast, DEFAULT_EVENT.cast),
      hit: normalizeEvent(p.hit, DEFAULT_EVENT.hit),
      death: normalizeEvent(p.death, DEFAULT_EVENT.death),
    };
  }
  return {
    attack: defaultUnitSoundEvent('attack', attackStyle, defId),
    cast: defaultUnitSoundEvent('cast', attackStyle, defId),
    hit: defaultUnitSoundEvent('hit', attackStyle, defId),
    death: defaultUnitSoundEvent('death', attackStyle, defId),
  };
}

export function normalizeUnitSoundProfile(raw, attackStyle = 'melee', defId) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const base = defaultUnitSoundProfile(attackStyle, defId);
  return {
    attack: normalizeEvent(src.attack, base.attack),
    cast: normalizeEvent(src.cast, base.cast),
    hit: normalizeEvent(src.hit, base.hit),
    death: normalizeEvent(src.death, base.death),
  };
}

export function setUnitSoundConfig(unitId, profile, attackStyle = 'melee') {
  if (!unitId) return;
  unitConfigs[unitId] = normalizeUnitSoundProfile(profile, attackStyle, unitId);
}

export function getUnitSoundConfig(unitId, attackStyle = 'melee') {
  if (unitId && unitConfigs[unitId]) return unitConfigs[unitId];
  return defaultUnitSoundProfile(attackStyle, unitId);
}

export function clearUnitSoundConfigs() {
  for (const key of Object.keys(unitConfigs)) delete unitConfigs[key];
}

export function initUnitSoundUnlock() {
  if (typeof window === 'undefined') return;
  const unlock = () => {
    const ac = ensureCtx();
    if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
  };
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', unlock, { capture: true });
}

export function setUnitSoundEnabled(value) {
  enabled = Boolean(value);
}

export function getUnitSoundEnabled() {
  return enabled;
}

export function setUnitSoundVolume(value) {
  const v = Number(value);
  volume = Number.isFinite(v) ? clamp(v, 0, 1) : 1;
}

export function getUnitSoundVolume() {
  return volume;
}

export function setUnitSoundMuted(value) {
  muted = Boolean(value);
}

export function isUnitSoundMuted() {
  return muted;
}

function playEventConfig(cfg) {
  if (muted || !enabled) return;
  if (!cfg || cfg.enabled === false) return;
  if (typeof document !== 'undefined' && document.hidden) return;
  try {
    const ac = ensureCtx();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const t = ac.currentTime;
    const dur = clamp(Number(cfg.duration) || 0.08, 0.02, 1.5);
    const baseGain = clamp((Number(cfg.gain) || 0) * volume, 0, 0.06);
    const freq = clamp(Number(cfg.freq) || 220, 30, 4000);
    const endFreq = clamp(Number(cfg.freqEnd) || freq, 30, 4000);
    const filterFreq = clamp(Number(cfg.filter) || 1800, 100, 8000);
    const wave = cfg.wave || 'triangle';

    if (baseGain > 0.0001) {
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0001, baseGain), t + 0.006);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0001, baseGain * 0.72), t + dur * 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      const f = ac.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(filterFreq, t);
      f.frequency.exponentialRampToValueAtTime(Math.max(100, filterFreq * 0.72), t + dur);
      f.Q.setValueAtTime(0.9, t);

      const o = ac.createOscillator();
      o.type = wave;
      o.frequency.setValueAtTime(freq, t);
      o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
      o.connect(g);
      g.connect(f);

      // Sub/body layer adds weight for low or heavy sounds.
      let sub = null;
      let subG = null;
      if (freq < 260 || baseGain >= 0.034) {
        sub = ac.createOscillator();
        subG = ac.createGain();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(Math.max(30, freq * 0.5), t);
        sub.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq * 0.5), t + dur);
        subG.gain.setValueAtTime(0.0001, t);
        subG.gain.exponentialRampToValueAtTime(Math.max(0.0001, baseGain * 0.45), t + 0.008);
        subG.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        sub.connect(subG);
        subG.connect(f);
      }

      f.connect(ac.destination);
      o.start(t);
      o.stop(t + dur + 0.04);
      if (sub) { sub.start(t); sub.stop(t + dur + 0.04); }
    }

    const noiseGain = clamp((Number(cfg.noise) || 0) * volume, 0, 0.06);
    if (noiseGain > 0.0001) {
      const src = ac.createBufferSource();
      src.buffer = getNoiseBuffer(ac);
      const nf = ac.createBiquadFilter();
      nf.type = 'bandpass';
      nf.frequency.setValueAtTime(clamp(Number(cfg.noiseFilter) || 1200, 100, 8000), t);
      nf.Q.setValueAtTime(1.0, t);
      const ng = ac.createGain();
      const nd = Math.max(0.025, Math.min(dur, 0.22));
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.exponentialRampToValueAtTime(Math.max(0.0001, noiseGain), t + 0.004);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + nd);
      src.connect(nf);
      nf.connect(ng);
      ng.connect(ac.destination);
      src.start(t);
      src.stop(t + nd + 0.03);
    }
  } catch {
    // Sound failure must never break gameplay.
  }
}

export function previewUnitSoundEvent(event, profile, attackStyle = 'melee') {
  const cfg = normalizeUnitSoundProfile(profile, attackStyle)[event] || defaultUnitSoundEvent(event, attackStyle);
  playEventConfig(cfg);
}

export function playUnitSound(unitId, event, attackStyle = 'melee') {
  const profile = getUnitSoundConfig(unitId, attackStyle);
  const cfg = profile[event];
  if (!cfg) return;
  playEventConfig(cfg);
}

export function playUnitAttack(unitId, attackStyle) { playUnitSound(unitId, 'attack', attackStyle); }
export function playUnitCast(unitId, attackStyle) { playUnitSound(unitId, 'cast', attackStyle); }
export function playUnitHit(unitId, attackStyle) { playUnitSound(unitId, 'hit', attackStyle); }
export function playUnitDeath(unitId, attackStyle) { playUnitSound(unitId, 'death', attackStyle); }
