/**
 * Win-streak sparks for the leaderboard.
 *
 * A single canvas is overlaid on the players panel. Every row that has a
 * positive win streak emits sparks from its left border; the sparks drift to
 * the right and fade out. Two size tiers are used (small / medium).
 *
 * Emission rate, brightness, spark size and the short "streak grew" burst all
 * scale with the streak level: a 1-win streak is a barely visible shimmer, an
 * 8-win streak is a dense golden current.
 *
 * Sparks are strictly contained by their own row: each spark keeps a snapshot
 * of the row box it was born in, is drawn inside a clip region of that box and
 * fades out before it can reach the right edge.
 *
 * Rows are re-rendered with innerHTML by main.ts, so mount() re-attaches the
 * same canvas instead of recreating it.
 */

import { getStreakEffectPalette, type StreakEffectId } from './cosmetics';

const MAX_SPARKS = 160;
const TARGET_REFRESH_MS = 140;
const SPRITE_SIZE = 48;
/** Horizontal distance over which a spark fades before the row's right edge. */
const EDGE_FADE = 18;

type Rgb = readonly [number, number, number];

const DEFAULT_PALETTE: readonly [Rgb, Rgb, Rgb, Rgb] = [
  [255, 236, 190],
  [255, 208, 122],
  [255, 172, 74],
  [255, 244, 222],
];

interface SparkTier {
  rate: number;        // Частота появления частиц (плотность)
  speedMin: number;    // Минимальная скорость
  speedMax: number;    // Максимальная скорость
  sizeMin: number;     // Минимальный размер
  sizeMax: number;     // Максимальный размер
  goldChance: number;  // Шанс появления золотого/оранжевого цвета (0.0 - 1.0)
  burstCount: number;  // Количество частиц при мгновенном увеличении серии
  bright: number;      // Базовая яркость (непрозрачность)
}

const STREAK_TIERS: Record<number, SparkTier> = {
  1: { rate: 1.5,  speedMin: 5, speedMax: 15,  sizeMin: 0.3, sizeMax: 1.2,  goldChance: 0.0, burstCount: 3,  bright: 0.4 },
  2: { rate: 3.0,  speedMin: 10, speedMax: 20,  sizeMin: 0.4, sizeMax: 1.7,  goldChance: 0.2, burstCount: 5,  bright: 0.5 },
  3: { rate: 5.0,  speedMin: 15, speedMax: 25,  sizeMin: 0.4, sizeMax: 2.1,  goldChance: 0.3, burstCount: 8,  bright: 0.65 },
  4: { rate: 7.0,  speedMin: 20, speedMax: 30,  sizeMin: 0.5, sizeMax: 2.5,  goldChance: 0.4, burstCount: 10, bright: 0.71 },
  5: { rate: 9.0,  speedMin: 20, speedMax: 35,  sizeMin: 0.5, sizeMax: 2.8,  goldChance: 0.5, burstCount: 12, bright: 0.81 },
  6: { rate: 11.0, speedMin: 25, speedMax: 40,  sizeMin: 0.6, sizeMax: 3.5,  goldChance: 0.6, burstCount: 15, bright: 0.91 },
  7: { rate: 13.0, speedMin: 30, speedMax: 45,  sizeMin: 0.6, sizeMax: 4.0,  goldChance: 0.7, burstCount: 18, bright: 0.95 },
  8: { rate: 16.0, speedMin: 35, speedMax: 50, sizeMin: 0.7, sizeMax: 4.5,  goldChance: 0.8, burstCount: 25, bright: 1.0 },
};

/** The row rect a spark belongs to; nothing is ever drawn outside of it. */
interface SparkBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface SparkTarget extends SparkBox {
  rate: number;
  streak: number;
  bright: number;
  playerId: string;
  tier: SparkTier;
  effectId: StreakEffectId | 'default';
  palette: readonly [Rgb, Rgb, Rgb, Rgb];
  sprites: HTMLCanvasElement[];
  confettiShape: 'ember' | 'lightning' | 'shadow';
}

interface Spark {
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  age: number;
  ttl: number;
  size: number;
  bright: number;
  box: SparkBox;
  playerId: string;
  sprite: HTMLCanvasElement;
  rgb: Rgb;
}

interface Confetti {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  ttl: number;
  size: number;
  rot: number;
  vr: number;
  alpha: number;
  box: SparkBox;
  playerId: string;
  rgb: Rgb;
  shape: 'ember' | 'lightning' | 'shadow';
}

interface Bolt {
  age: number;
  ttl: number;
  alpha: number;
  width: number;
  box: SparkBox;
  playerId: string;
  lines: Array<Array<[number, number]>>;
  lineWidths: number[];
}

interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  ttl: number;
  size: number;
  alpha: number;
  rgb: Rgb;
  box: SparkBox;
  playerId: string;
  kind: 'flame' | 'shadow';
}

export class LeaderSparks {
  private canvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D | null;
  private panel: HTMLElement | null = null;
  private sparks: Spark[] = [];
  private confetti: Confetti[] = [];
  private bolts: Bolt[] = [];
  private puffs: Puff[] = [];
  private targets: SparkTarget[] = [];
  private streaks = new Map<string, number>();
  private spriteCache = new Map<string, HTMLCanvasElement[]>();
  private raf = 0;
  private lastFrame = 0;
  private refreshIn = 0;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private reduced: boolean;

  constructor(options?: { ignoreReducedMotion?: boolean }) {
    this.canvas.className = 'leader-sparks';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.ctx = this.canvas.getContext('2d');
    this.getSprites('default', DEFAULT_PALETTE);

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reduced = options?.ignoreReducedMotion ? false : motion.matches;
    motion.addEventListener('change', (event) => {
      this.reduced = options?.ignoreReducedMotion ? false : event.matches;
      if (this.reduced) {
        this.sparks = [];
        this.confetti = [];
        this.bolts = [];
        this.puffs = [];
        this.clear();
      }
    });
  }

  private getSprites(key: string, palette: readonly [Rgb, Rgb, Rgb, Rgb]): HTMLCanvasElement[] {
    const cached = this.spriteCache.get(key);
    if (cached) return cached;
    const sprites = palette.map((rgb) => buildSprite(rgb));
    this.spriteCache.set(key, sprites);
    return sprites;
  }

  /** Keeps one canvas inside the panel and starts the render loop once. */
  mount(panel: HTMLElement): void {
    this.panel = panel;
    if (this.canvas.parentElement !== panel) {
      panel.appendChild(this.canvas);
      this.lastFrame = 0;
    }
    this.resize();
    if (!this.raf) this.raf = window.requestAnimationFrame(this.tick);
  }

  private tick = (time: number): void => {
    this.raf = window.requestAnimationFrame(this.tick);
    const panel = this.panel;
    if (!panel || !panel.isConnected || panel.offsetParent === null || document.hidden) {
      this.lastFrame = time;
      this.clear();
      return;
    }

    const dt = this.lastFrame ? Math.min(0.05, (time - this.lastFrame) / 1000) : 0;
    this.lastFrame = time;

    this.refreshIn -= dt * 1000;
    if (this.refreshIn <= 0) {
      this.refreshIn = TARGET_REFRESH_MS;
      this.resize();
      this.refreshTargets();
    }

    if (this.reduced) {
      if (this.sparks.length > 0 || this.confetti.length > 0 || this.bolts.length > 0 || this.puffs.length > 0) {
        this.sparks = [];
        this.confetti = [];
        this.bolts = [];
        this.puffs = [];
        this.clear();
      }
      return;
    }

    if (dt > 0) {
      this.emit(dt);
      this.step(dt);
    }
    this.draw();
  };

  private resize(): void {
    const panel = this.panel;
    if (!panel) return;
    const width = panel.clientWidth;
    const height = panel.clientHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (width === this.width && height === this.height && dpr === this.dpr) return;

    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(width * dpr));
    this.canvas.height = Math.max(1, Math.round(height * dpr));
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private refreshTargets(): void {
    const panel = this.panel;
    if (!panel) {
      this.targets = [];
      return;
    }

    const base = panel.getBoundingClientRect();
    const list = panel.querySelector<HTMLElement>('.leader-list');
    const listRect = list ? list.getBoundingClientRect() : base;
    const clipTop = Math.max(base.top, listRect.top) - base.top;
    const clipBottom = Math.min(base.bottom, listRect.bottom) - base.top;

    const targets: SparkTarget[] = [];
    const seen = new Set<string>();
    const rows = panel.querySelectorAll<HTMLElement>('.leader-row[data-streak]');
    
    rows.forEach((row) => {
      const streak = Number(row.dataset.streak ?? '0');
      if (!Number.isFinite(streak) || streak <= 0) return;
      if (row.classList.contains('dead')) return;

      const rect = row.getBoundingClientRect();
      const top = rect.top - base.top;
      const bottom = rect.bottom - base.top;
      if (bottom < clipTop || top > clipBottom) return;

      const playerId = row.dataset.playerId ?? '';
      seen.add(playerId);

      // Берем настройки для текущего уровня (максимум 8)
      const tier = STREAK_TIERS[Math.min(streak, 8)] ?? STREAK_TIERS[1];
      const effectAttr = (row.dataset.streakEffect as StreakEffectId | undefined) ?? null;
      const effect = getStreakEffectPalette(effectAttr);
      const palette = effect.colors;
      const sprites = this.getSprites(effect.id, palette);

      const target: SparkTarget = {
        left: rect.left - base.left,
        right: rect.right - base.left,
        top: Math.max(top, clipTop) + 2,
        bottom: Math.min(bottom, clipBottom) - 2,
        rate: tier.rate,
        streak,
        bright: tier.bright,
        playerId,
        tier, // Передаем весь объект настроек
        effectId: effectAttr ? effect.id : 'default',
        palette,
        sprites,
        confettiShape: effect.confettiShape,
      };

      const previous = this.streaks.get(playerId);
      if (previous !== undefined && streak > previous) {
        // Взрыв частиц при повышении серии
        for (let i = 0; i < tier.burstCount; i++) {
          this.spawn(target, true);
        }
        if (target.effectId !== 'default') {
          for (let i = 0; i < Math.max(4, Math.floor(tier.burstCount * 0.6)); i++) {
            this.spawnConfetti(target, true);
          }
        }
        if (target.effectId === 'flame' || target.effectId === 'shadow') {
          for (let i = 0; i < 3 + Math.floor(target.streak * 0.4); i++) this.spawnPuff(target);
        }
        if (target.effectId === 'lightning') this.spawnBolt(target);
      }
      this.streaks.set(playerId, streak);
      targets.push(target);
    });

    for (const id of this.streaks.keys()) {
      if (!seen.has(id)) this.streaks.delete(id);
    }

    this.targets = targets;

    const boxes = new Map<string, SparkBox>();
    for (const target of targets) {
      boxes.set(target.playerId, {
        left: target.left,
        right: target.right,
        top: target.top,
        bottom: target.bottom,
      });
    }
    this.sparks = this.sparks.filter((spark) => {
      const box = boxes.get(spark.playerId);
      if (!box) return false;
      const dx = box.left - spark.box.left;
      const dy = box.top - spark.box.top;
      spark.box = box;
      spark.x += dx;
      spark.y += dy;
      spark.px += dx;
      spark.py += dy;
      return true;
    });
    this.confetti = this.confetti.filter((p) => {
      const box = boxes.get(p.playerId);
      if (!box) return false;
      const dx = box.left - p.box.left;
      const dy = box.top - p.box.top;
      p.box = box;
      p.x += dx;
      p.y += dy;
      return true;
    });
    this.bolts = this.bolts.filter((b) => {
      const box = boxes.get(b.playerId);
      if (!box) return false;
      const dx = box.left - b.box.left;
      const dy = box.top - b.box.top;
      b.box = box;
      b.lines = b.lines.map((line) => line.map(([x, y]) => [x + dx, y + dy] as [number, number]));
      return true;
    });
    this.puffs = this.puffs.filter((p) => {
      const box = boxes.get(p.playerId);
      if (!box) return false;
      const dx = box.left - p.box.left;
      const dy = box.top - p.box.top;
      p.box = box;
      p.x += dx;
      p.y += dy;
      return true;
    });
  }

  private emit(dt: number): void {
    for (const target of this.targets) {
      if (Math.random() < target.rate * dt) this.spawn(target, false);

      // Extra confetti/shapes (on top of sparks) for equipped streak effects.
      if (target.effectId !== 'default') {
        const confettiRate = Math.max(0.8, target.rate * 0.55);
        if (Math.random() < confettiRate * dt) this.spawnConfetti(target, false);
      }

      // Flame / shadow atmospheric puffs.
      if (target.effectId === 'flame' || target.effectId === 'shadow') {
        const puffRate = 0.8 + target.streak * 0.14;
        if (Math.random() < puffRate * dt) this.spawnPuff(target);
      }

      // Bright lightning bolts for lightning effect.
      if (target.effectId === 'lightning') {
        const boltRate = 0.16 + target.streak * 0.045;
        if (Math.random() < boltRate * dt) this.spawnBolt(target);
        if (target.streak >= 7 && Math.random() < (0.015 * target.streak) * dt) this.spawnBolt(target);
      }
    }
  }

  private spawnPuff(target: SparkTarget): void {
    if (this.puffs.length >= 40) return;
    const width = Math.max(1, target.right - target.left);
    const height = Math.max(1, target.bottom - target.top);
    const isFlame = target.effectId === 'flame';
    const palette = target.palette;
    const rgb = palette[Math.floor(Math.random() * palette.length)] ?? palette[0];
    const x = target.left + 4 + Math.random() * Math.min(width * 0.35, 60);
    const y = isFlame
      ? target.bottom - 2 - Math.random() * (height * 0.45)
      : target.top + height * 0.3 + Math.random() * (height * 0.5);
    const size = (isFlame ? 10 : 12) + Math.random() * (isFlame ? 14 : 18) + target.streak * 0.8;
    this.puffs.push({
      x,
      y,
      vx: (isFlame ? 8 : 5) + Math.random() * (isFlame ? 16 : 10),
      vy: isFlame ? -(10 + Math.random() * 18) : -(4 + Math.random() * 10),
      age: 0,
      ttl: (isFlame ? 0.9 : 1.2) + Math.random() * (isFlame ? 0.9 : 1.2),
      size,
      alpha: (isFlame ? 0.10 : 0.12) + Math.random() * 0.08,
      rgb,
      box: { left: target.left, right: target.right, top: target.top, bottom: target.bottom },
      playerId: target.playerId,
      kind: isFlame ? 'flame' : 'shadow',
    });
  }

  private spawnConfetti(target: SparkTarget, burst: boolean): void {
    if (this.confetti.length >= 90) return;
    const width = Math.max(1, target.right - target.left);
    const height = Math.max(1, target.bottom - target.top);
    const t = target.tier;
    const palette = target.palette;
    const rgb = palette[Math.floor(Math.random() * palette.length)] ?? palette[0];
    const isFlame = target.confettiShape === 'ember';
    const isShadow = target.confettiShape === 'shadow';
    const isLightning = target.confettiShape === 'lightning';
    const sizeBase = (isShadow ? 2.8 : 2.2) + Math.random() * (isShadow ? 4.8 : 3.8) + target.streak * 0.15;
    const x = target.left + 4 + Math.random() * Math.min(26, width * 0.18);
    const y = isFlame
      ? target.bottom - 4 - Math.random() * Math.max(1, height * 0.7)
      : target.top + 4 + Math.random() * Math.max(1, height - 8);
    const speed = (8 + Math.random() * 18 + target.streak * 1.4) * (burst ? 1.2 : 1);
    const vyBase = isFlame ? -10 - Math.random() * 16
      : isShadow ? -3 - Math.random() * 8
      : (Math.random() - 0.5) * 10;
    this.confetti.push({
      x,
      y,
      vx: speed * (isLightning ? 1.25 : isShadow ? 0.8 : 1),
      vy: vyBase,
      age: 0,
      ttl: (isShadow ? 1.4 : 1.0) + Math.random() * 1.4 + (burst ? 0.2 : 0),
      size: sizeBase,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * (isLightning ? 5 : isShadow ? 1.8 : 3.5),
      alpha: (isShadow ? 0.13 : 0.16) + Math.random() * 0.16 + t.bright * 0.05,
      box: { left: target.left, right: target.right, top: target.top, bottom: target.bottom },
      playerId: target.playerId,
      rgb,
      shape: target.confettiShape,
    });
  }

  private spawnBolt(target: SparkTarget): void {
    if (this.bolts.length >= 16) return;
    const width = Math.max(1, target.right - target.left);
    const height = Math.max(1, target.bottom - target.top);
    const streak = Math.max(1, Math.min(8, target.streak));

    // Start from the left pulsation edge.
    const startX = target.left + 1.5;
    const startY = target.top + 2 + Math.random() * Math.max(1, height - 4);

    const len = width * (0.22 + streak * 0.06 + Math.random() * 0.18);
    const endX = Math.min(target.right - 6, startX + len);
    const endY = Math.max(target.top + 2, Math.min(target.bottom - 2, startY + (Math.random() - 0.5) * height * (0.45 + streak * 0.03)));

    const segments = 7 + Math.floor(streak * 0.7) + Math.floor(Math.random() * 4);
    const jitter = 6 + streak * 1.1;
    const main: Array<[number, number]> = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const x = startX + (endX - startX) * t + (Math.random() - 0.5) * jitter * 0.35;
      const y = startY + (endY - startY) * t + (Math.random() - 0.5) * jitter;
      main.push([x, y]);
    }

    const lines: Array<Array<[number, number]>> = [main];

    // Branched bolts: more likely/intense at higher streak.
    const branchCount = (Math.random() < 0.35 ? 1 : 0) + (streak >= 2 ? 1 : 0) + (streak >= 4 ? 1 : 0) + (streak >= 7 ? 1 : 0);
    for (let b = 0; b < branchCount; b++) {
      if (main.length < 3) break;
      const fromIndex = 1 + Math.floor(Math.random() * (main.length - 2));
      const [bx, by] = main[fromIndex];
      const branch: Array<[number, number]> = [[bx, by]];
      const bSeg = 3 + Math.floor(Math.random() * 4);
      const dirY = (Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 14 + streak * 0.5);
      const dirX = (endX - startX) * (0.1 + Math.random() * 0.2);
      let px = bx;
      let py = by;
      for (let i = 1; i <= bSeg; i++) {
        const t = i / bSeg;
        px = bx + dirX * t + (Math.random() - 0.5) * 7;
        py = by + dirY * t + (Math.random() - 0.5) * 8;
        branch.push([
          px,
          Math.max(target.top + 2, Math.min(target.bottom - 2, py)),
        ]);
      }
      lines.push(branch);

      // small sub-branch sometimes
      if (streak >= 4 && Math.random() < 0.35 && branch.length > 2) {
        const si = 1 + Math.floor(Math.random() * (branch.length - 2));
        const [sx, sy] = branch[si];
        const sub: Array<[number, number]> = [[sx, sy]];
        const sSeg = 2 + Math.floor(Math.random() * 2);
        for (let i = 1; i <= sSeg; i++) {
          const t = i / sSeg;
          sub.push([
            sx + (8 + Math.random() * 10) * t + (Math.random() - 0.5) * 4,
            Math.max(target.top + 2, Math.min(target.bottom - 2, sy + (dirY * 0.35) * t + (Math.random() - 0.5) * 6)),
          ]);
        }
        lines.push(sub);
      }
    }

    const baseWidth = 0.7 + Math.random() * 1.1 + streak * 0.08;
    const lineWidths = lines.map((_, i) => {
      if (i === 0) return baseWidth * (0.9 + Math.random() * 0.35);
      return baseWidth * (0.35 + Math.random() * 0.45);
    });

    this.bolts.push({
      age: 0,
      ttl: 0.28 + Math.random() * 0.28 + streak * 0.015,
      alpha: 0.5 + Math.random() * 0.2 + streak * 0.025,
      width: baseWidth,
      box: { left: target.left, right: target.right, top: target.top, bottom: target.bottom },
      playerId: target.playerId,
      lines,
      lineWidths,
    });
  }

  private spawn(target: SparkTarget, burst: boolean): void {
    if (this.sparks.length >= MAX_SPARKS) return;

    const tier = target.tier;
    const height = Math.max(1, target.bottom - target.top);
    const width = Math.max(1, target.right - target.left);
    const effectId = target.effectId;
    // Умный выбор цвета на основе goldChance
    let paletteIndex: number;
    if (Math.random() < tier.goldChance) {
      paletteIndex = Math.random() < 0.7 ? 1 : 2;
    } else {
      paletteIndex = Math.random() < 0.5 ? 0 : 3;
    }

    // Магия нелинейности: Math.pow дает много мелких частиц и мало крупных
    const randomFactor = Math.pow(Math.random(), 2.5);
    const size = tier.sizeMin + randomFactor * (tier.sizeMax - tier.sizeMin);
    const x = target.left + 1;
    const inset = Math.min(height * 0.35, size * 4 + 4);
    const y = target.top + inset + Math.random() * Math.max(1, height - inset * 2);

    // Скорость и дальность полета
    const speedBase = tier.speedMin + Math.random() * (tier.speedMax - tier.speedMin);
    const speed = effectId === 'lightning' ? speedBase * 1.25 : effectId === 'shadow' ? speedBase * 0.78 : speedBase;
    const travelMultiplier = burst ? 1.15 : 1.0; // Взрывные частицы летят чуть дальше
    const maxRange = (width - 26) * (0.4 + (target.streak / 8) * 0.6);
    const travel = Math.max(14, maxRange * (0.3 + 0.7 * Math.random())) * travelMultiplier;
    const ttlBase = Math.min(2.5, Math.max(0.4, travel / speed));
    const ttl = effectId === 'shadow' ? ttlBase * 1.25 : effectId === 'lightning' ? ttlBase * 0.82 : ttlBase;
    const vy = effectId === 'lightning'
      ? (Math.random() - 0.5) * (3.2 + target.streak * 0.45)
      : effectId === 'shadow'
        ? (Math.random() - 0.7) * (1.2 + target.streak * 0.18)
        : (Math.random() - 0.6) * (2 + target.streak * 0.3);

    this.sparks.push({
      x,
      y,
      px: x,
      py: y,
      vx: Math.min(speed * (effectId === 'lightning' ? 1.1 : 1), travel / ttl),
      // На высоких уровнях добавляем хаотичности по вертикали для эффекта "взрыва"
      vy,
      age: 0,
      ttl,
      size: effectId === 'shadow' ? size * 1.15 : size,
      bright: target.bright,
      box: { left: target.left, right: target.right, top: target.top, bottom: target.bottom },
      playerId: target.playerId,
      sprite: target.sprites[paletteIndex],
      rgb: target.palette[paletteIndex],
    });
  }

  private step(dt: number): void {
    const alive: Spark[] = [];
    for (const spark of this.sparks) {
      spark.px = spark.x;
      spark.py = spark.y;
      spark.age += dt;
      if (spark.age >= spark.ttl || spark.x > spark.box.right - 2) continue;

      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.vx *= 1 - 0.2 * dt;
      alive.push(spark);
    }
    this.sparks = alive;

    const confettiAlive: Confetti[] = [];
    for (const p of this.confetti) {
      p.age += dt;
      if (p.age >= p.ttl || p.x > p.box.right - 2 || p.y < p.box.top - 6 || p.y > p.box.bottom + 6) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 0.15 * dt;
      p.vy *= 1 - 0.08 * dt;
      p.vy += (p.shape === 'ember' ? -2 : p.shape === 'shadow' ? -0.8 : 0.4) * dt;
      p.rot += p.vr * dt;
      confettiAlive.push(p);
    }
    this.confetti = confettiAlive;

    const puffsAlive: Puff[] = [];
    for (const p of this.puffs) {
      p.age += dt;
      if (p.age >= p.ttl || p.x > p.box.right + p.size || p.y < p.box.top - p.size - 10) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 0.12 * dt;
      p.vy *= 1 - 0.05 * dt;
      if (p.kind === 'shadow') {
        p.vx += Math.sin(p.age * 2.2) * 2 * dt;
      } else {
        p.vx += Math.sin(p.age * 3.2) * 3 * dt;
      }
      puffsAlive.push(p);
    }
    this.puffs = puffsAlive;

    const boltsAlive: Bolt[] = [];
    for (const b of this.bolts) {
      b.age += dt;
      if (b.age < b.ttl) boltsAlive.push(b);
    }
    this.bolts = boltsAlive;
  }

  private draw(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.clearRect(0, 0, this.width, this.height);

    // Group by row box so nothing paints outside its own plate.
    const boxes = new Map<SparkBox, { sparks: Spark[]; confetti: Confetti[]; bolts: Bolt[]; puffs: Puff[] }>();
    const ensure = (box: SparkBox) => {
      let g = boxes.get(box);
      if (!g) { g = { sparks: [], confetti: [], bolts: [], puffs: [] }; boxes.set(box, g); }
      return g;
    };
    for (const spark of this.sparks) ensure(spark.box).sparks.push(spark);
    for (const c of this.confetti) ensure(c.box).confetti.push(c);
    for (const b of this.bolts) ensure(b.box).bolts.push(b);
    for (const p of this.puffs) ensure(p.box).puffs.push(p);

    for (const [box, group] of boxes) {
      const width = box.right - box.left;
      const height = box.bottom - box.top;
      if (width <= 0 || height <= 0) continue;

      ctx.save();
      ctx.beginPath();
      ctx.rect(box.left, box.top, width, height);
      ctx.clip();

      ctx.globalCompositeOperation = 'source-over';

      // Atmospheric puffs (flame haze / shadow smoke).
      for (const p of group.puffs) {
        const t = p.age / p.ttl;
        const fadeIn = Math.min(1, t / 0.2);
        const fadeOut = 1 - Math.max(0, (t - 0.2) / 0.8);
        const a = p.alpha * fadeIn * fadeOut;
        if (a <= 0.01) continue;
        const [r, g, b] = p.rgb;
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
        if (p.kind === 'flame') {
          grad.addColorStop(0, `rgba(255, ${Math.min(255, g + 40)}, ${Math.max(0, b - 10)}, ${a})`);
          grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${a * 0.55})`);
          grad.addColorStop(1, `rgba(${r}, ${Math.max(0, g - 40)}, ${b}, 0)`);
        } else {
          grad.addColorStop(0, `rgba(${Math.max(0, r - 30)}, ${Math.max(0, g - 30)}, ${Math.min(255, b + 10)}, ${a})`);
          grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${a * 0.5})`);
          grad.addColorStop(1, `rgba(40, 20, 70, 0)`);
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.size * 1.1, p.size * (p.kind === 'flame' ? 0.8 : 0.9), 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Confetti/shapes (semi-transparent, under the bright sparks).
      for (const p of group.confetti) {
        const t = p.age / p.ttl;
        const fadeIn = Math.min(1, t / 0.15);
        const fadeOut = 1 - Math.max(0, (t - 0.25) / 0.75);
        const alpha = p.alpha * fadeIn * fadeOut;
        if (alpha <= 0.01) continue;
        const flicker = p.shape === 'ember' ? (0.72 + 0.28 * Math.sin(p.age * 18 + p.x * 0.2)) : p.shape === 'shadow' ? (0.85 + 0.15 * Math.sin(p.age * 4 + p.y * 0.1)) : 1;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = alpha * flicker;
        drawConfettiShape(ctx, p.shape, p.size, p.rgb);
        ctx.restore();
      }

      // Sparks (bright additive layer) on top.
      ctx.globalCompositeOperation = 'lighter';
      for (const spark of group.sparks) {
        const progress = spark.age / spark.ttl;
        const fadeIn = Math.min(1, progress / 0.18);
        const fadeOut = 1 - Math.max(0, (progress - 0.45) / 0.55);
        const edge = Math.max(0, Math.min(1, (box.right - spark.x) / EDGE_FADE));
        const alpha = Math.max(0, Math.min(1, fadeIn * fadeOut * edge)) * spark.bright;
        if (alpha <= 0.01) continue;

        const [r, g, b] = spark.rgb;
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha * 0.3})`;
        ctx.lineWidth = spark.size;
        ctx.beginPath();
        ctx.moveTo(spark.px, spark.py);
        ctx.lineTo(spark.x, spark.y);
        ctx.stroke();

        const radius = spark.size * 2.4;
        ctx.globalAlpha = alpha;
        ctx.drawImage(spark.sprite, spark.x - radius, spark.y - radius, radius * 2, radius * 2);
      }

      // Lightning bolts (bright, crisp) for lightning streak effect.
      for (const bolt of group.bolts) {
        const t = bolt.age / bolt.ttl;
        const flicker = 0.6 + 0.4 * Math.sin(t * 36 + bolt.alpha * 10);
        const fade = t < 0.1 ? t / 0.1 : 1 - Math.pow((t - 0.1) / 0.9, 1.8);
        const a = bolt.alpha * Math.max(0, fade) * flicker;
        if (a <= 0.02) continue;

        for (let li = 0; li < bolt.lines.length; li++) {
          const pts = bolt.lines[li];
          if (pts.length < 2) continue;
          const isBranch = li > 0;
          const w = (bolt.lineWidths[li] ?? bolt.width) * (isBranch ? 1 : 1);

          const trace = () => {
            ctx.beginPath();
            ctx.moveTo(pts[0][0], pts[0][1]);
            for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
          };

          // Soft haze
          ctx.globalAlpha = a * (isBranch ? 0.12 : 0.18);
          ctx.strokeStyle = 'rgba(140, 200, 255, 0.9)';
          ctx.lineWidth = w * 7;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          trace();
          ctx.stroke();

          // Outer glow
          ctx.globalAlpha = a * (isBranch ? 0.22 : 0.35);
          ctx.strokeStyle = 'rgba(120, 190, 255, 0.95)';
          ctx.lineWidth = w * 3.2;
          trace();
          ctx.stroke();

          // Main bolt
          ctx.globalAlpha = a * (isBranch ? 0.7 : 0.95);
          ctx.strokeStyle = 'rgba(225, 245, 255, 0.98)';
          ctx.lineWidth = w * 1.25;
          trace();
          ctx.stroke();

          // Hot white core
          ctx.globalAlpha = a * (isBranch ? 0.55 : 0.9);
          ctx.strokeStyle = 'rgba(255, 255, 255, 1)';
          ctx.lineWidth = Math.max(0.6, w * 0.55);
          trace();
          ctx.stroke();
        }
      }

      ctx.globalAlpha = 1;
      ctx.restore();
    }

    ctx.globalCompositeOperation = 'source-over';
  }

  private clear(): void {
    if (!this.ctx || this.width === 0 || this.height === 0) return;
    this.ctx.clearRect(0, 0, this.width, this.height);
  }
}

function drawConfettiShape(
  ctx: CanvasRenderingContext2D,
  shape: 'ember' | 'lightning' | 'shadow',
  size: number,
  rgb: Rgb,
): void {
  const [r, g, b] = rgb;
  ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.75)`;
  ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.25)`;
  ctx.lineWidth = Math.max(0.4, size * 0.12);

  switch (shape) {
    case 'ember': {
      // Ember confetti: glowing flame shard
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 1.6);
      glow.addColorStop(0, `rgba(255, ${Math.min(255, g + 30)}, ${Math.max(0, b - 20)}, 0.35)`);
      glow.addColorStop(1, `rgba(${r}, ${Math.max(0, g - 30)}, 0, 0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, size * 1.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.82)`;
      ctx.beginPath();
      ctx.moveTo(0, -size);
      ctx.lineTo(size * 0.65, 0);
      ctx.lineTo(0, size * 1.05);
      ctx.lineTo(-size * 0.65, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'lightning': {
      // Electric shard confetti
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.78)`;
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
      // Dark smoky shard / petal
      const smoke = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 1.8);
      smoke.addColorStop(0, `rgba(${Math.max(0, r - 20)}, ${Math.max(0, g - 20)}, ${Math.min(255, b + 15)}, 0.22)`);
      smoke.addColorStop(1, 'rgba(20, 10, 35, 0)');
      ctx.fillStyle = smoke;
      ctx.beginPath();
      ctx.arc(0, 0, size * 1.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.55)`;
      ctx.beginPath();
      ctx.ellipse(0, 0, size * 0.6, size * 1.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(${Math.max(0, r - 40)}, ${Math.max(0, g - 40)}, ${Math.max(0, b - 30)}, 0.28)`;
      ctx.stroke();
      break;
    }
  }
}

function streak8(streak: number): number {
  return Math.max(1, Math.min(8, streak));
}

function buildSprite(rgb: Rgb): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_SIZE;
  canvas.height = SPRITE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const [r, g, b] = rgb;
  const center = SPRITE_SIZE / 2;
  const gradient = ctx.createRadialGradient(center, center, 0, center, center, center);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(0.16, `rgba(${r}, ${g}, ${b}, 0.95)`);
  gradient.addColorStop(0.42, `rgba(${r}, ${g}, ${b}, 0.32)`);
  gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  return canvas;
}
