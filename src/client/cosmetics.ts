import { equippedFrameId, equippedStreakId } from './meta';

export type FrameId = 'ember' | 'gold' | 'void' | 'jade' | 'electric' | 'shadow' | 'confetti' | 'frost';
export type StreakEffectId = 'flame' | 'lightning' | 'shadow' | 'umbra' | 'candy' | 'emerald' | 'gold' | 'frost';

export const FRAME_IDS: readonly FrameId[] = ['ember', 'gold', 'void', 'jade', 'electric', 'shadow', 'confetti', 'frost'];
export const STREAK_EFFECT_IDS: readonly StreakEffectId[] = ['flame', 'lightning', 'shadow', 'umbra', 'candy', 'emerald', 'gold', 'frost'];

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
  shape: 'ember' | 'gold' | 'void' | 'jade' | 'electric' | 'shadow' | 'confetti' | 'frost';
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
  electric: {
    id: 'electric',
    colors: [
      [225, 245, 255],
      [140, 205, 255],
      [90, 150, 255],
      [190, 230, 255],
    ],
    shape: 'electric',
  },
  shadow: {
    id: 'shadow',
    colors: [
      [40, 40, 48],
      [80, 80, 92],
      [20, 20, 26],
      [110, 110, 125],
    ],
    shape: 'shadow',
  },
  confetti: {
    id: 'confetti',
    colors: [
      [255, 120, 200],
      [255, 220, 90],
      [120, 220, 255],
      [140, 255, 170],
      [255, 160, 120],
      [190, 140, 255],
    ],
    shape: 'confetti',
  },
  frost: {
    id: 'frost',
    colors: [
      [245, 252, 255],
      [175, 220, 255],
      [120, 180, 240],
      [215, 242, 255],
    ],
    shape: 'frost',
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

interface AuraBolt {
  age: number;
  ttl: number;
  alpha: number;
  width: number;
  lines: Array<Array<[number, number]>>;
}

interface AuraDrip {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  ttl: number;
  width: number;
  length: number;
  alpha: number;
  wobble: number;
}

class FrameAura {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private particles: AuraParticle[] = [];
  private bolts: AuraBolt[] = [];
  private drips: AuraDrip[] = [];
  private raf = 0;
  private last = 0;
  private spawnAcc = 0;
  private boltAcc = 0;
  private dripAcc = 0;
  private readonly config: FrameAuraConfig;
  private readonly reduced: boolean;
  private size = 0;
  private dpr = 1;

  constructor(target: HTMLElement, frameId: FrameId) {
    this.config = FRAME_AURAS[frameId];
    this.canvas = document.createElement('canvas');
    this.canvas.className = `avatar-frame-aura avatar-frame-aura-${frameId}`;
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
    const host = this.canvas.parentElement as HTMLElement | null;
    host?.classList.remove('frame-electric-flash');
    this.canvas.remove();
    this.particles = [];
    this.bolts = [];
    this.drips = [];
  }

  get frameId(): FrameId {
    return this.config.id;
  }

  private resize(target: HTMLElement): void {
    const rect = target.getBoundingClientRect();
    const base = Math.max(24, Math.min(rect.width || 40, rect.height || 40));
    // canvas is bigger than avatar so particles can drift around edges
    const size = Math.round(base * 2.6);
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
    const rate = this.config.shape === 'shadow' ? 18 : this.config.shape === 'confetti' ? 14 : this.config.shape === 'electric' ? 12 : this.config.shape === 'frost' ? 9 : 10;
    this.spawnAcc += dt * rate;
    while (this.spawnAcc >= 1) {
      this.spawnAcc -= 1;
      this.emitOne();
    }

    if (this.config.shape === 'electric') {
      // Randomized cadence so bolts feel less rhythmic/predictable.
      this.boltAcc += dt * (0.35 + Math.random() * 0.45);
      while (this.boltAcc >= 1) {
        this.boltAcc -= 1;
        if (Math.random() < 0.45) this.emitBolt();
      }
    }

    if (this.config.shape === 'shadow') {
      this.dripAcc += dt * 10;
      while (this.dripAcc >= 1) {
        this.dripAcc -= 1;
        this.emitDrip();
      }
    }
  }

  private emitOne(): void {
    const max = this.config.shape === 'shadow' ? 46 : this.config.shape === 'confetti' ? 40 : this.config.shape === 'electric' ? 34 : this.config.shape === 'frost' ? 30 : 28;
    if (this.particles.length > max) return;
    const center = this.size / 2;
    const angle = Math.random() * Math.PI * 2;
    // Spawn near center (under avatar), then drift outward.
    const spawnRadius = this.size * (0.04 + Math.random() * 0.12);
    const speedMul = this.config.shape === 'shadow' ? 0.07 : this.config.shape === 'confetti' ? 0.11 : this.config.shape === 'frost' ? 0.06 : 0.09;
    const speed = this.size * (speedMul + Math.random() * speedMul);
    const ttl = (this.config.shape === 'shadow' ? 1.8 : this.config.shape === 'frost' ? 2.2 : 1.3) + Math.random() * 1.4;
    // Frost mixes tiny crystals with occasional large flakes instead of one uniform size.
    const frostBig = Math.random() < 0.28;
    const size =
      this.config.shape === 'frost'
        ? this.size * (frostBig ? 0.026 + Math.random() * 0.018 : 0.008 + Math.random() * 0.012)
        : this.size * ((this.config.shape === 'confetti' ? 0.02 : this.config.shape === 'shadow' ? 0.022 : 0.018) + Math.random() * (this.config.shape === 'shadow' ? 0.05 : 0.04));
    const palette = this.config.colors;
    const color = palette[Math.floor(Math.random() * palette.length)] ?? palette[0];
    const vx = Math.cos(angle) * speed + (Math.random() - 0.5) * speed * 0.25;
    const vy = Math.sin(angle) * speed + (Math.random() - 0.5) * speed * 0.25;
    this.particles.push({
      x: center + Math.cos(angle) * spawnRadius,
      y: center + Math.sin(angle) * spawnRadius,
      vx,
      vy: this.config.shape === 'shadow' ? vy - speed * 0.15 : vy,
      age: 0,
      ttl,
      size,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * (this.config.shape === 'confetti' ? 4 : this.config.shape === 'frost' ? 1.4 : 2.2),
      color,
      alpha: (this.config.shape === 'shadow' ? 0.2 : this.config.shape === 'frost' ? 0.22 : 0.18) + Math.random() * (this.config.shape === 'frost' ? 0.2 : 0.18),
      shape: this.config.shape,
    });
  }

  private emitBolt(): void {
    if (this.bolts.length > 6) return;
    const center = this.size / 2;
    const angle = Math.random() * Math.PI * 2;
    const inner = this.size * 0.08;
    const outer = this.size * (0.28 + Math.random() * 0.18);
    const segments = 5 + Math.floor(Math.random() * 4);
    const main: Array<[number, number]> = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const r = inner + (outer - inner) * t;
      const jitter = (1 - t) * 0.12 + 0.03;
      const a = angle + (Math.random() - 0.5) * jitter * Math.PI;
      main.push([center + Math.cos(a) * r, center + Math.sin(a) * r]);
    }
    const lines: Array<Array<[number, number]>> = [main];
    const branchCount = 1 + Math.floor(Math.random() * 2);
    for (let b = 0; b < branchCount; b++) {
      const idx = 2 + Math.floor(Math.random() * Math.max(1, main.length - 3));
      const [bx, by] = main[idx];
      const branch: Array<[number, number]> = [[bx, by]];
      const bSeg = 2 + Math.floor(Math.random() * 3);
      const side = (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.45);
      for (let i = 1; i <= bSeg; i++) {
        const t = i / bSeg;
        const a = angle + side * t * 0.7 + (Math.random() - 0.5) * 0.15;
        const r = inner + (outer - inner) * (idx / segments + t * 0.28);
        branch.push([center + Math.cos(a) * r, center + Math.sin(a) * r]);
      }
      lines.push(branch);
    }
    this.bolts.push({
      age: 0,
      ttl: 0.12 + Math.random() * 0.12,
      alpha: 0.55 + Math.random() * 0.25,
      width: 0.8 + Math.random() * 0.7,
      lines,
    });

    const host = this.canvas.parentElement as HTMLElement | null;
    if (host) {
      host.classList.remove('frame-electric-flash');
      // Restart animation so glow pulse syncs with this lightning discharge.
      void host.offsetWidth;
      host.classList.add('frame-electric-flash');
    }
  }

  private emitDrip(): void {
    if (this.drips.length > 46) return;
    const center = this.size / 2;
    const radius = this.size * 0.26; // near avatar edge
    // Bias toward sides and bottom where dripping is visible.
    const side = Math.random();
    let angle = 0;
    let vx = 0;
    if (side < 0.45) {
      // bottom arc
      angle = Math.PI * (0.15 + Math.random() * 0.7);
      vx = (Math.random() - 0.5) * this.size * 0.008;
    } else if (side < 0.72) {
      // left edge -> drips down-left
      angle = Math.PI * (0.55 + Math.random() * 0.35);
      vx = -this.size * (0.002 + Math.random() * 0.006);
    } else {
      // right edge -> drips down-right
      angle = Math.PI * (0.1 + Math.random() * 0.35);
      vx = this.size * (0.002 + Math.random() * 0.006);
    }
    const jitter = (Math.random() - 0.5) * this.size * 0.025;
    const x = center + Math.cos(angle) * (radius + jitter);
    const y = center + Math.sin(angle) * (radius + jitter * 0.3);
    this.drips.push({
      x,
      y,
      vx,
      vy: this.size * (0.006 + Math.random() * 0.016),
      age: 0,
      ttl: 1.4 + Math.random() * 1.8,
      width: this.size * (0.012 + Math.random() * 0.02),
      length: this.size * (0.04 + Math.random() * 0.09),
      alpha: 0.26 + Math.random() * 0.22,
      wobble: Math.random() * Math.PI * 2,
    });
  }

  private step(dt: number): void {
    const alive: AuraParticle[] = [];
    const center = this.size / 2;
    const maxR = this.size * 0.54;
    for (const p of this.particles) {
      p.age += dt;
      if (p.age >= p.ttl) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 0.35 * dt;
      p.vy *= 1 - 0.35 * dt;
      if (p.shape === 'shadow') {
        p.vy += this.size * 0.01 * dt; // slight downward ooze
        p.vx += Math.sin(p.age * 2.4) * this.size * 0.01 * dt;
      }
      if (p.shape === 'frost') {
        // Snow drifts gently downward and sways side to side.
        p.vy += this.size * 0.004 * dt;
        p.vx += Math.sin(p.age * 1.7 + p.rot) * this.size * 0.006 * dt;
      }
      p.rot += p.vr * dt;
      const dx = p.x - center;
      const dy = p.y - center;
      if (Math.sqrt(dx * dx + dy * dy) > maxR) continue;
      alive.push(p);
    }
    this.particles = alive;

    this.bolts = this.bolts.filter((b) => {
      b.age += dt;
      return b.age < b.ttl;
    });

    this.drips = this.drips.filter((d) => {
      d.age += dt;
      d.y += d.vy * dt;
      d.x += d.vx * dt + Math.sin(d.age * 3.5 + d.wobble) * this.size * 0.004;
      d.vy *= 1 + 0.03 * dt;
      d.vx *= 0.98;
      return d.age < d.ttl && d.y < this.size * 0.95;
    });
  }

  private draw(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.clearRect(0, 0, this.size, this.size);

    // Shadow edge ooze base
    if (this.config.shape === 'shadow') {
      const c = this.size / 2;
      const r = this.size * 0.255;
      const ring = ctx.createRadialGradient(c, c, r * 0.82, c, c, r * 1.18);
      ring.addColorStop(0, 'rgba(0,0,0,0)');
      ring.addColorStop(0.55, 'rgba(18,18,24,0.10)');
      ring.addColorStop(0.78, 'rgba(30,30,38,0.08)');
      ring.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = ring;
      ctx.fillRect(0, 0, this.size, this.size);
    }

    // Shadow drips (flowing black substance along edges)
    if (this.config.shape === 'shadow') {
      for (const d of this.drips) {
        const t = d.age / d.ttl;
        const a = d.alpha * (1 - Math.pow(t, 1.4)) * Math.min(1, t / 0.12);
        if (a <= 0.01) continue;
        const wobbleX = Math.sin(d.age * 3.2 + d.wobble) * d.width * 0.9;
        const tailX = d.x + wobbleX;
        const tailY = d.y + d.length;

        // dark ooze trail
        const grad = ctx.createLinearGradient(d.x, d.y - d.width * 0.5, tailX, tailY);
        grad.addColorStop(0, `rgba(70, 70, 82, ${a * 0.75})`);
        grad.addColorStop(0.25, `rgba(25, 25, 32, ${a})`);
        grad.addColorStop(0.75, `rgba(8, 8, 12, ${a * 0.85})`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = d.width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(d.x, d.y - d.width * 0.4);
        ctx.quadraticCurveTo(d.x + wobbleX * 0.5, d.y + d.length * 0.45, tailX, tailY);
        ctx.stroke();

        // droplet head
        const headR = d.width * (0.75 + (1 - t) * 0.35);
        const headGrad = ctx.createRadialGradient(d.x - headR * 0.2, d.y - headR * 0.2, headR * 0.1, d.x, d.y, headR * 1.6);
        headGrad.addColorStop(0, `rgba(90, 90, 105, ${a * 0.7})`);
        headGrad.addColorStop(0.45, `rgba(20, 20, 28, ${a * 0.95})`);
        headGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = headGrad;
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, headR * 1.1, headR * 1.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Electric bolts from center outward
    if (this.config.shape === 'electric') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const bolt of this.bolts) {
        const t = bolt.age / bolt.ttl;
        const flicker = 0.6 + 0.4 * Math.sin(t * 40 + bolt.alpha * 10);
        const a = bolt.alpha * (1 - t) * flicker;
        if (a <= 0.02) continue;
        for (let li = 0; li < bolt.lines.length; li++) {
          const pts = bolt.lines[li];
          if (pts.length < 2) continue;
          const isBranch = li > 0;
          const w = bolt.width * (isBranch ? 0.6 : 1);
          const trace = () => {
            ctx.beginPath();
            ctx.moveTo(pts[0][0], pts[0][1]);
            for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
          };
          ctx.globalAlpha = a * (isBranch ? 0.12 : 0.18);
          ctx.strokeStyle = 'rgba(120, 200, 255, 0.95)';
          ctx.lineWidth = w * 6;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          trace(); ctx.stroke();
          ctx.globalAlpha = a * (isBranch ? 0.25 : 0.4);
          ctx.strokeStyle = 'rgba(150, 220, 255, 0.95)';
          ctx.lineWidth = w * 2.8;
          trace(); ctx.stroke();
          ctx.globalAlpha = a * (isBranch ? 0.7 : 0.95);
          ctx.strokeStyle = 'rgba(230, 248, 255, 1)';
          ctx.lineWidth = w * 1.1;
          trace(); ctx.stroke();
          ctx.globalAlpha = a * (isBranch ? 0.6 : 0.9);
          ctx.strokeStyle = 'rgba(255,255,255,1)';
          ctx.lineWidth = Math.max(0.5, w * 0.45);
          trace(); ctx.stroke();
        }
      }
      ctx.restore();
    }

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
      drawFrameAuraShape(ctx, p.shape, p.size, p.color);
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
      drawFrameAuraShape(ctx, this.config.shape, size, color);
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

/** Draws one frame-aura particle shape (also reused by the quick-play hover effect). */
export function drawFrameAuraShape(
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
  halo.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${shape === 'shadow' ? 0.16 : shape === 'frost' ? 0.12 : 0.28})`);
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
      const s = size * 0.85;
      const rad = s * 0.28;
      roundRectPath(ctx, -s, -s * 0.6, s * 2, s * 1.2, rad);
      ctx.fill();
      break;
    }
    case 'void': {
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
      ctx.beginPath();
      ctx.ellipse(0, 0, size * 0.95, size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'electric': {
      // small electric shard
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.9)`;
      ctx.beginPath();
      ctx.moveTo(-size * 0.2, -size);
      ctx.lineTo(size * 0.7, -size * 0.1);
      ctx.lineTo(size * 0.1, size * 0.1);
      ctx.lineTo(size * 0.45, size);
      ctx.lineTo(-size * 0.7, size * 0.1);
      ctx.lineTo(-size * 0.1, -size * 0.1);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'shadow': {
      // dark smoky blob
      const smoke = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 1.4);
      smoke.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.72)`);
      smoke.addColorStop(1, `rgba(0, 0, 0, 0)`);
      ctx.fillStyle = smoke;
      ctx.beginPath();
      ctx.arc(0, 0, size * 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(${Math.max(0, r - 10)}, ${Math.max(0, g - 10)}, ${Math.max(0, b - 10)}, 0.55)`;
      ctx.beginPath();
      ctx.ellipse(0, 0, size * 0.7, size * 0.95, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'confetti': {
      // colorful confetti piece (rect/circle mix by size)
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.9)`;
      if (size % 0.02 > 0.01) {
        const s = size * 0.85;
        roundRectPath(ctx, -s, -s * 0.6, s * 2, s * 1.2, s * 0.25);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.75, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'frost': {
      // Snowflake: six icy arms with side branches and a crystal core.
      // The soft halo comes from the shared radial gradient above (cheap; no shadowBlur).
      ctx.strokeStyle = `rgba(240, 252, 255, 0.92)`;
      ctx.lineWidth = Math.max(0.6, size * 0.22);
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const ex = Math.cos(a) * size;
        const ey = Math.sin(a) * size;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        const bx = Math.cos(a) * size * 0.62;
        const by = Math.sin(a) * size * 0.62;
        for (const side of [-1, 1]) {
          const ba = a + side * (Math.PI / 4);
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(ba) * size * 0.38, by + Math.sin(ba) * size * 0.38);
          ctx.stroke();
        }
      }
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.9)`;
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.32, 0, Math.PI * 2);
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
  confettiShape: 'ember' | 'lightning' | 'shadow' | 'candy' | 'emerald' | 'gold' | 'umbra' | 'frost';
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
      [230, 214, 255],
      [180, 140, 255],
      [120, 80, 210],
      [210, 185, 255],
    ],
    glowRgb: '165, 120, 255',
    rowClass: 'streak-effect-shadow',
    confettiShape: 'shadow',
  },
  umbra: {
    id: 'umbra',
    colors: [
      [170, 170, 182],
      [90, 90, 102],
      [35, 35, 42],
      [130, 130, 145],
    ],
    glowRgb: '90, 90, 105',
    rowClass: 'streak-effect-umbra',
    confettiShape: 'umbra',
  },
  candy: {
    id: 'candy',
    colors: [
      [255, 150, 210],
      [255, 225, 120],
      [130, 225, 255],
      [170, 255, 170],
    ],
    glowRgb: '255, 150, 210',
    rowClass: 'streak-effect-candy',
    confettiShape: 'candy',
  },
  emerald: {
    id: 'emerald',
    colors: [
      [210, 255, 230],
      [120, 235, 170],
      [60, 180, 120],
      [170, 255, 210],
    ],
    glowRgb: '110, 225, 160',
    rowClass: 'streak-effect-emerald',
    confettiShape: 'emerald',
  },
  gold: {
    id: 'gold',
    colors: [
      [255, 246, 200],
      [245, 210, 110],
      [220, 165, 60],
      [255, 232, 150],
    ],
    glowRgb: '240, 200, 100',
    rowClass: 'streak-effect-gold',
    confettiShape: 'gold',
  },
  frost: {
    id: 'frost',
    colors: [
      [245, 252, 255],
      [175, 220, 255],
      [110, 175, 245],
      [215, 242, 255],
    ],
    glowRgb: '150, 210, 255',
    rowClass: 'streak-effect-frost',
    confettiShape: 'frost',
  },
};

export const DEFAULT_STREAK_EFFECT: StreakEffectId = 'flame';

export function getStreakEffectPalette(id: StreakEffectId | null | undefined): StreakEffectPalette {
  const key = normalizeStreakEffectId(id) ?? DEFAULT_STREAK_EFFECT;
  return STREAK_EFFECTS[key];
}
