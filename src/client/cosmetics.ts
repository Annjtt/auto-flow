import { equippedFrameId, equippedStreakId } from './meta';

export type FrameId = 'ember' | 'gold' | 'void' | 'jade';
export type StreakEffectId = 'flame' | 'lightning' | 'shadow';

export const FRAME_IDS: readonly FrameId[] = ['ember', 'gold', 'void', 'jade'];
export const STREAK_EFFECT_IDS: readonly StreakEffectId[] = ['flame', 'lightning', 'shadow'];

const FRAME_SET = new Set<string>(FRAME_IDS);
const STREAK_SET = new Set<string>(STREAK_EFFECT_IDS);

export function normalizeFrameId(id: string | null | undefined): FrameId | null {
  if (!id) return null;
  return FRAME_SET.has(id) ? (id as FrameId) : null;
}

export function normalizeStreakEffectId(id: string | null | undefined): StreakEffectId | null {
  if (!id) return null;
  return STREAK_SET.has(id) ? (id as StreakEffectId) : null;
}

export function getEquippedFrame(): FrameId | null {
  return normalizeFrameId(equippedFrameId());
}

export function getEquippedStreakEffect(): StreakEffectId | null {
  return normalizeStreakEffectId(equippedStreakId());
}

export type Rgb = readonly [number, number, number];

export interface FrameAuraConfig {
  id: FrameId;
  colors: readonly Rgb[];
  /** Particle shape style. */
  shape: 'ember' | 'gold' | 'void' | 'jade';
}

export const FRAME_AURAS: Record<FrameId, FrameAuraConfig> = {
  ember: {
    id: 'ember',
    colors: [
      [255, 210, 140],
      [255, 150, 80],
      [255, 110, 60],
      [255, 190, 120],
    ],
    shape: 'ember',
  },
  gold: {
    id: 'gold',
    colors: [
      [255, 244, 190],
      [240, 200, 110],
      [255, 226, 140],
      [210, 160, 70],
    ],
    shape: 'gold',
  },
  void: {
    id: 'void',
    colors: [
      [220, 200, 255],
      [165, 125, 255],
      [130, 95, 220],
      [200, 170, 255],
    ],
    shape: 'void',
  },
  jade: {
    id: 'jade',
    colors: [
      [210, 255, 225],
      [120, 225, 165],
      [90, 200, 140],
      [170, 245, 200],
    ],
    shape: 'jade',
  },
};

interface AuraParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  ttl: number;
  size: number;
  rot: number;
  vr: number;
  color: Rgb;
  alpha: number;
  shape: FrameAuraConfig['shape'];
}

class FrameAura {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private particles: AuraParticle[] = [];
  private raf = 0;
  private last = 0;
  private spawnAcc = 0;
  private readonly config: FrameAuraConfig;
  private readonly reduced: boolean;
  private size = 0;
  private dpr = 1;

  constructor(target: HTMLElement, frameId: FrameId) {
    this.config = FRAME_AURAS[frameId];
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'avatar-frame-aura';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.ctx = this.canvas.getContext('2d');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reduced = motion.matches;
    // Place behind avatar content.
    target.insertBefore(this.canvas, target.firstChild);
    this.resize(target);
    if (!this.reduced) this.raf = window.requestAnimationFrame(this.tick);
    else this.drawStatic(target);
  }

  updateConfig(frameId: FrameId): void {
    // handled by recreate in manager
    void frameId;
  }

  destroy(): void {
    if (this.raf) window.cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.canvas.remove();
    this.particles = [];
  }

  get frameId(): FrameId {
    return this.config.id;
  }

  private resize(target: HTMLElement): void {
    const rect = target.getBoundingClientRect();
    const base = Math.max(24, Math.min(rect.width || 40, rect.height || 40));
    // canvas is bigger than avatar so particles can drift around edges
    const size = Math.round(base * 2.4);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (size === this.size && dpr === this.dpr) return;
    this.size = size;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(size * dpr));
    this.canvas.height = Math.max(1, Math.round(size * dpr));
    this.canvas.style.width = `${size}px`;
    this.canvas.style.height = `${size}px`;
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private tick = (time: number): void => {
    this.raf = window.requestAnimationFrame(this.tick);
    const target = this.canvas.parentElement as HTMLElement | null;
    if (!target || !this.canvas.isConnected || !target.isConnected) {
      this.destroy();
      return;
    }
    if (document.hidden) {
      this.last = time;
      return;
    }
    const dt = this.last ? Math.min(0.05, (time - this.last) / 1000) : 0;
    this.last = time;
    this.resize(target);
    if (dt <= 0) return;
    this.spawn(dt);
    this.step(dt);
    this.draw();
  };

  private spawn(dt: number): void {
    this.spawnAcc += dt * 10; // ~10 particles/sec per avatar
    while (this.spawnAcc >= 1) {
      this.spawnAcc -= 1;
      this.emitOne();
    }
  }

  private emitOne(): void {
    if (this.particles.length > 28) return;
    const center = this.size / 2;
    const angle = Math.random() * Math.PI * 2;
    // Spawn near center (under avatar), then drift outward.
    const spawnRadius = this.size * (0.04 + Math.random() * 0.12);
    const speed = this.size * (0.08 + Math.random() * 0.14);
    const ttl = 1.4 + Math.random() * 1.4;
    const size = this.size * (0.018 + Math.random() * 0.04);
    const color = this.config.colors[Math.floor(Math.random() * this.config.colors.length)] ?? this.config.colors[0];
    this.particles.push({
      x: center + Math.cos(angle) * spawnRadius,
      y: center + Math.sin(angle) * spawnRadius,
      vx: Math.cos(angle) * speed + (Math.random() - 0.5) * speed * 0.25,
      vy: Math.sin(angle) * speed + (Math.random() - 0.5) * speed * 0.25,
      age: 0,
      ttl,
      size,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 2.2,
      color,
      alpha: 0.18 + Math.random() * 0.18,
      shape: this.config.shape,
    });
  }

  private step(dt: number): void {
    const alive: AuraParticle[] = [];
    const center = this.size / 2;
    const maxR = this.size * 0.52;
    for (const p of this.particles) {
      p.age += dt;
      if (p.age >= p.ttl) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 0.35 * dt;
      p.vy *= 1 - 0.35 * dt;
      p.rot += p.vr * dt;
      const dx = p.x - center;
      const dy = p.y - center;
      if (Math.sqrt(dx * dx + dy * dy) > maxR) continue;
      alive.push(p);
    }
    this.particles = alive;
  }

  private draw(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.clearRect(0, 0, this.size, this.size);
    for (const p of this.particles) {
      const t = p.age / p.ttl;
      const fadeIn = Math.min(1, t / 0.18);
      const fadeOut = 1 - Math.max(0, (t - 0.2) / 0.8);
      const a = p.alpha * fadeIn * fadeOut;
      if (a <= 0.005) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = a;
      drawShape(ctx, p.shape, p.size, p.color);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  private drawStatic(target: HTMLElement): void {
    // For reduced motion users: draw a few soft particles around the ring, no animation.
    this.resize(target);
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.clearRect(0, 0, this.size, this.size);
    const center = this.size / 2;
    const count = 10;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const r = this.size * 0.3;
      const size = this.size * (0.02 + (i % 3) * 0.008);
      const color = this.config.colors[i % this.config.colors.length];
      ctx.save();
      ctx.translate(center + Math.cos(angle) * r, center + Math.sin(angle) * r);
      ctx.rotate(angle);
      ctx.globalAlpha = 0.18;
      drawShape(ctx, this.config.shape, size, color);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawShape(
  ctx: CanvasRenderingContext2D,
  shape: FrameAuraConfig['shape'],
  size: number,
  color: Rgb,
): void {
  const [r, g, b] = color;
  const fill = `rgba(${r}, ${g}, ${b}, 0.85)`;
  const glow = `rgba(${r}, ${g}, ${b}, 0.22)`;

  // Soft smoky halo so particles read like bubbles/smoke around the edges.
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 1.6);
  halo.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.28)`);
  halo.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, size * 1.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = fill;
  ctx.strokeStyle = glow;
  ctx.lineWidth = Math.max(0.5, size * 0.18);

  switch (shape) {
    case 'ember': {
      // Diamond / ember flake
      ctx.beginPath();
      ctx.moveTo(0, -size);
      ctx.lineTo(size * 0.7, 0);
      ctx.lineTo(0, size);
      ctx.lineTo(-size * 0.7, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'gold': {
      // Confetti: rounded rectangle
      const s = size * 0.85;
      const rad = s * 0.28;
      roundRectPath(ctx, -s, -s * 0.6, s * 2, s * 1.2, rad);
      ctx.fill();
      break;
    }
    case 'void': {
      // Hex shard
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 2;
        const px = Math.cos(a) * size * 0.85;
        const py = Math.sin(a) * size * 0.85;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'jade': {
      // Soft leaf / ellipse
      ctx.beginPath();
      ctx.ellipse(0, 0, size * 0.95, size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
}

const auraByElement = new WeakMap<HTMLElement, FrameAura>();

function ensureAura(target: HTMLElement, frameId: FrameId): void {
  const existing = auraByElement.get(target);
  if (existing && existing.frameId === frameId && target.querySelector('.avatar-frame-aura')) {
    return;
  }
  if (existing) {
    existing.destroy();
    auraByElement.delete(target);
  }
  // Remove any stale canvases (e.g. if markup was cloned oddly)
  target.querySelectorAll('.avatar-frame-aura').forEach((n) => n.remove());
  const aura = new FrameAura(target, frameId);
  auraByElement.set(target, aura);
}

function removeAura(target: HTMLElement): void {
  const existing = auraByElement.get(target);
  if (existing) {
    existing.destroy();
    auraByElement.delete(target);
  }
  target.querySelectorAll('.avatar-frame-aura').forEach((n) => n.remove());
}

/** Applies (or clears) a cosmetic frame on an avatar container element. */
export function applyAvatarFrame(target: HTMLElement | null, frameId: FrameId | null): void {
  if (!target) return;
  if (!frameId) {
    target.removeAttribute('data-frame');
    target.classList.remove('has-cosmetic-frame');
    removeAura(target);
    return;
  }
  target.dataset.frame = frameId;
  target.classList.add('has-cosmetic-frame');
  ensureAura(target, frameId);
}

/** Applies the currently equipped frame to an avatar container. */
export function syncAvatarFrame(target: HTMLElement | null): void {
  applyAvatarFrame(target, getEquippedFrame());
}

/** Mounts frame particle auras for already-marked framed avatar elements. */
export function mountFrameAuras(root: ParentNode = document): void {
  const nodes = root.querySelectorAll<HTMLElement>('.has-cosmetic-frame[data-frame]');
  nodes.forEach((node) => {
    const frame = normalizeFrameId(node.dataset.frame);
    if (frame) ensureAura(node, frame);
    else removeAura(node);
  });
}

/** Applies equipped frame to all local avatar anchors present in the DOM. */
export function syncLocalAvatarFrames(root: ParentNode = document): void {
  syncAvatarFrame(document.getElementById('menuAvatarGlyph'));
  syncAvatarFrame(document.getElementById('playAvatarGlyph'));
  syncAvatarFrame(document.getElementById('profileAvatarBtn'));
  mountFrameAuras(root);
}

export interface StreakEffectPalette {
  id: StreakEffectId;
  /** Spark palette (4 RGB colors) used by LeaderSparks. */
  colors: readonly [Rgb, Rgb, Rgb, Rgb];
  /** Row edge/glow tint (CSS color triplet as r,g,b). */
  glowRgb: string;
  /** Extra CSS class on the row for optional styling. */
  rowClass: string;
  /** Shape used for extra confetti particles. */
  confettiShape: 'ember' | 'lightning' | 'shadow';
}

export const STREAK_EFFECTS: Record<StreakEffectId, StreakEffectPalette> = {
  flame: {
    id: 'flame',
    colors: [
      [255, 236, 190],
      [255, 170, 72],
      [255, 112, 48],
      [255, 244, 222],
    ],
    glowRgb: '255, 160, 72',
    rowClass: 'streak-effect-flame',
    confettiShape: 'ember',
  },
  lightning: {
    id: 'lightning',
    colors: [
      [236, 248, 255],
      [140, 198, 255],
      [92, 140, 255],
      [210, 236, 255],
    ],
    glowRgb: '120, 190, 255',
    rowClass: 'streak-effect-lightning',
    confettiShape: 'lightning',
  },
  shadow: {
    id: 'shadow',
    colors: [
      [214, 196, 255],
      [168, 132, 255],
      [110, 78, 170],
      [232, 220, 255],
    ],
    glowRgb: '165, 120, 255',
    rowClass: 'streak-effect-shadow',
    confettiShape: 'shadow',
  },
};

export const DEFAULT_STREAK_EFFECT: StreakEffectId = 'flame';

export function getStreakEffectPalette(id: StreakEffectId | null | undefined): StreakEffectPalette {
  const key = normalizeStreakEffectId(id) ?? DEFAULT_STREAK_EFFECT;
  return STREAK_EFFECTS[key];
}
