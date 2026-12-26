import type { BattleSideModifiers, UnitView } from './types';

/** How many mistakes a tower run survives. */
export const TOWER_MAX_HEARTS = 3;
export const TOWER_STARTING_GOLD = 10;
export const TOWER_STARTING_LEVEL = 2;
export const TOWER_PREP_SECONDS = 30;
/** A relic choice opens after every N cleared floors. */
export const TOWER_RELIC_EVERY = 3;
/** Boss floors: 10, 20, 30... */
export const TOWER_BOSS_EVERY = 10;

export type TowerMode = 'endless' | 'fixed10' | 'fixed15' | 'fixed20';
export type FixedTowerMode = Exclude<TowerMode, 'endless'>;

export interface TowerModeReward {
  xp: number;
  ash: number;
}

export interface TowerModeDef {
  id: TowerMode;
  /** Floor count for fixed routes; `null` means endless. */
  floorLimit: number | null;
  name: string;
  badge: string;
  kicker: string;
  audience: string;
  description: string;
  glyph: string;
  tone: string;
  /** Once-per-day main reward for clearing every floor of a fixed route. */
  daily: TowerModeReward | null;
  /** Reduced reward for a repeat clear or partial progress on a fixed route. */
  repeat: TowerModeReward | null;
}

/**
 * Tower routes. Fixed routes end in victory after clearing the listed number
 * of floors and pay their main reward once per day. Endless is the original
 * unlimited climb with soft daily caps.
 */
export const TOWER_MODES: TowerModeDef[] = [
  {
    id: 'fixed10',
    floorLimit: 10,
    name: '10 этажей',
    badge: 'Простой',
    kicker: 'Для старта',
    audience: 'Начальный уровень',
    description: 'Босс на 10-м этаже. Проверка базового отряда.',
    glyph: '10',
    tone: '#7de09a',
    daily: { xp: 70, ash: 60 },
    repeat: { xp: 20, ash: 18 },
  },
  {
    id: 'fixed15',
    floorLimit: 15,
    name: '15 этажей',
    badge: 'Средний',
    kicker: 'Средняя прокачка',
    audience: 'Средний уровень',
    description: 'Два босса. Нужны реликвии и крепкая экономика.',
    glyph: '15',
    tone: '#f6c66a',
    daily: { xp: 120, ash: 110 },
    repeat: { xp: 35, ash: 32 },
  },
  {
    id: 'fixed20',
    floorLimit: 20,
    name: '20 этажей',
    badge: 'Сложный',
    kicker: 'Поздняя стадия',
    audience: 'Сложный уровень',
    description: 'Два усиленных босса. Испытание для прокачанной башни.',
    glyph: '20',
    tone: '#ff7a6b',
    daily: { xp: 200, ash: 180 },
    repeat: { xp: 55, ash: 50 },
  },
  {
    id: 'endless',
    floorLimit: null,
    name: 'Бесконечный забег',
    badge: '∞',
    kicker: 'Классический режим',
    audience: 'Без лимита этажей',
    description: 'Этажи без конца и рекорды.',
    glyph: '∞',
    tone: '#ffb45e',
    daily: null,
    repeat: null,
  },
];

const TOWER_MODE_BY_ID = new Map<TowerMode, TowerModeDef>(TOWER_MODES.map((mode) => [mode.id, mode]));

export function normalizeTowerMode(raw: unknown): TowerMode {
  return raw === 'fixed10' || raw === 'fixed15' || raw === 'fixed20' || raw === 'endless' ? raw : 'endless';
}

export function isFixedTowerMode(mode: TowerMode): mode is FixedTowerMode {
  return mode !== 'endless';
}

export function towerModeConfig(mode: TowerMode): TowerModeDef {
  return TOWER_MODE_BY_ID.get(mode) ?? TOWER_MODE_BY_ID.get('endless')!;
}

export function towerFixedVictoryReward(mode: TowerMode): TowerModeReward {
  const reward = towerModeConfig(mode).daily;
  return reward ? { ...reward } : { xp: 0, ash: 0 };
}

export function towerFixedRepeatReward(mode: TowerMode): TowerModeReward {
  const reward = towerModeConfig(mode).repeat;
  return reward ? { ...reward } : { xp: 0, ash: 0 };
}

/** Partial reward for a fixed route that ended before the last floor. */
export function towerFixedProgressReward(mode: TowerMode, floorsCleared: number): TowerModeReward {
  const def = towerModeConfig(mode);
  if (!def.floorLimit || !def.repeat) return { xp: 0, ash: 0 };
  const ratio = Math.max(0, Math.min(1, Math.floor(floorsCleared) / def.floorLimit));
  return {
    xp: Math.round(def.repeat.xp * ratio),
    ash: Math.round(def.repeat.ash * ratio),
  };
}

export interface TowerRelicDef {
  id: string;
  name: string;
  description: string;
  /** Small glyph shown on the relic card. */
  glyph: string;
  tone: string;
  /** Combat modifiers granted to the player's whole board. */
  modifiers?: BattleSideModifiers;
  /** Extra gold after every cleared floor. */
  goldPerFloor?: number;
  /** Extra in-run experience after every cleared floor. */
  xpPerFloor?: number;
  /** One-time bonus heart, applied when the relic is chosen. */
  extraHeart?: boolean;
  /** One-time gold bonus, applied when the relic is chosen. */
  goldNow?: number;
}

export interface TowerRelicView {
  id: string;
  name: string;
  description: string;
  glyph: string;
  tone: string;
}

export interface TowerView {
  mode: TowerMode;
  /** Fixed floor count, or `null` in endless mode. */
  floorLimit: number | null;
  floor: number;
  hearts: number;
  maxHearts: number;
  boss: boolean;
  enemyName: string;
  enemyBoard: UnitView[];
  relics: TowerRelicView[];
  pendingRelics: TowerRelicView[];
  floorsCleared: number;
  bossesDefeated: number;
  relicEvery: number;
  bestFloor: number;
}

export interface TowerRunSummary {
  /** Unique id of this run; the client uses it to avoid double rewards. */
  runId: string;
  /** Route played in this run. */
  mode: TowerMode;
  /** Floor count for fixed routes, or `null` in endless mode. */
  floorLimit: number | null;
  /** Floor the run ended on. */
  floor: number;
  floorsCleared: number;
  bossesDefeated: number;
  heartsLeft: number;
  durationSeconds: number;
  /** Base profile XP calculated by the server. */
  xp: number;
  /** Ash (tower currency) awarded for this run. */
  tokens: number;
  /** Base ash for completing/progressing the run (awarded even without record). */
  tokensBase?: number;
  /** Extra ash for beating personal best. */
  tokensRecord?: number;
  /** Extra ash for boss milestones in this run. */
  tokensBoss?: number;
  newBest: boolean;
  bestFloor: number;
  /** True when every floor of a fixed route was cleared. */
  victory: boolean;
  reason: 'defeat' | 'surrender' | 'victory';
}

/**
 * Tower relics are intentionally simple, readable modifiers. They stack
 * multiplicatively when they touch the same multiplier and additively when they
 * touch flat stats.
 */
export const TOWER_RELICS: TowerRelicDef[] = [
  {
    id: 'iron_oath',
    name: 'Железная клятва',
    description: 'Все бойцы получают +12% здоровья.',
    glyph: '⛨',
    tone: '#8fb7ff',
    modifiers: { hpMult: 1.12 },
  },
  {
    id: 'whetstone',
    name: 'Точильный камень',
    description: 'Все бойцы наносят +12% урона атаками.',
    glyph: '⚔',
    tone: '#f0a35e',
    modifiers: { attackMult: 1.12 },
  },
  {
    id: 'frenzy_drum',
    name: 'Барабан ярости',
    description: 'Скорость атаки всех бойцов +12%.',
    glyph: '♬',
    tone: '#f07a8c',
    modifiers: { attackSpeedMult: 1.12 },
  },
  {
    id: 'plated_heart',
    name: 'Пластинчатое сердце',
    description: 'Все бойцы получают +6 брони.',
    glyph: '♥',
    tone: '#e3b964',
    modifiers: { armorAdd: 6 },
  },
  {
    id: 'arcane_focus',
    name: 'Арканный фокус',
    description: 'Сила способностей всех бойцов +18%.',
    glyph: '✦',
    tone: '#a98bf5',
    modifiers: { spellPowerMult: 1.18 },
  },
  {
    id: 'vampiric_fang',
    name: 'Вампирский клык',
    description: 'Все бойцы восстанавливают 8% нанесённого атакой урона.',
    glyph: '☾',
    tone: '#c25f8a',
    modifiers: { lifestealAdd: 0.08 },
  },
  {
    id: 'dodge_cloak',
    name: 'Плащ уклонения',
    description: 'Все бойцы получают +8% шанса уклонения.',
    glyph: '➶',
    tone: '#7fda9c',
    modifiers: { dodgeAdd: 0.08 },
  },
  {
    id: 'hunter_eye',
    name: 'Глаз охотника',
    description: 'Все бойцы получают +12% шанса критического удара.',
    glyph: '◎',
    tone: '#ffb45e',
    modifiers: { critChanceAdd: 0.12 },
  },
  {
    id: 'midas_coin',
    name: 'Монета Мидаса',
    description: 'Даёт +2 золота после каждого пройденного этажа.',
    glyph: '◉',
    tone: '#f6dfa4',
    goldPerFloor: 2,
  },
  {
    id: 'scholar_tome',
    name: 'Фолиант этажей',
    description: 'Даёт +1 опыт отряда после каждого пройденного этажа.',
    glyph: '▤',
    tone: '#93a1b3',
    xpPerFloor: 1,
  },
  {
    id: 'stone_heart',
    name: 'Каменное сердце',
    description: 'Даёт дополнительное сердце на этот забег.',
    glyph: '❖',
    tone: '#ff9a5a',
    extraHeart: true,
  },
  {
    id: 'war_chest',
    name: 'Военный сундук',
    description: 'Сразу даёт 6 золота.',
    glyph: '▣',
    tone: '#e3b964',
    goldNow: 6,
  },
];

const RELIC_BY_ID = new Map(TOWER_RELICS.map((relic) => [relic.id, relic]));

export function towerRelicById(id: string): TowerRelicDef | undefined {
  return RELIC_BY_ID.get(id);
}

export function toRelicView(relic: TowerRelicDef): TowerRelicView {
  return {
    id: relic.id,
    name: relic.name,
    description: relic.description,
    glyph: relic.glyph,
    tone: relic.tone,
  };
}

/** Picks up to `count` relics the run does not own yet. */
export function rollTowerRelics(
  owned: readonly string[],
  count = 3,
  rng: () => number = Math.random,
): TowerRelicDef[] {
  const available = TOWER_RELICS.filter((relic) => !owned.includes(relic.id));
  for (let i = available.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [available[i], available[j]] = [available[j], available[i]];
  }
  return available.slice(0, Math.max(0, count));
}

/** Combines every combat relic into one set of side modifiers. */
export function towerModifiersForRelics(relicIds: readonly string[]): BattleSideModifiers {
  const result: BattleSideModifiers = {};
  for (const id of relicIds) {
    const modifiers = towerRelicById(id)?.modifiers;
    if (!modifiers) continue;
    result.hpMult = (result.hpMult ?? 1) * (modifiers.hpMult ?? 1);
    result.attackMult = (result.attackMult ?? 1) * (modifiers.attackMult ?? 1);
    result.attackSpeedMult = (result.attackSpeedMult ?? 1) * (modifiers.attackSpeedMult ?? 1);
    result.spellPowerMult = (result.spellPowerMult ?? 1) * (modifiers.spellPowerMult ?? 1);
    result.armorAdd = (result.armorAdd ?? 0) + (modifiers.armorAdd ?? 0);
    result.lifestealAdd = (result.lifestealAdd ?? 0) + (modifiers.lifestealAdd ?? 0);
    result.dodgeAdd = (result.dodgeAdd ?? 0) + (modifiers.dodgeAdd ?? 0);
    result.critChanceAdd = (result.critChanceAdd ?? 0) + (modifiers.critChanceAdd ?? 0);
  }
  return result;
}

export function towerRelicGoldPerFloor(relicIds: readonly string[]): number {
  return relicIds.reduce((sum, id) => sum + (towerRelicById(id)?.goldPerFloor ?? 0), 0);
}

export function towerRelicXpPerFloor(relicIds: readonly string[]): number {
  return relicIds.reduce((sum, id) => sum + (towerRelicById(id)?.xpPerFloor ?? 0), 0);
}

export function towerIsBossFloor(floor: number): boolean {
  return floor > 0 && floor % TOWER_BOSS_EVERY === 0;
}

/** Enemy stat scaling for a floor. Boss waves get an extra bump. */
export function towerEnemyModifiers(floor: number): BattleSideModifiers {
  const f = Math.max(1, floor);
  const boss = towerIsBossFloor(f);
  // Softer curve overall: easier start, and still comfortably below the old scaling in late floors.
  const ease = Math.min(0.82, 0.5 + (f - 1) * 0.03);
  const hp = 1 + (0.095 * (f - 1) + 0.0065 * f * f) * ease;
  const attack = 1 + (0.065 * (f - 1) + 0.004 * f * f) * ease;
  return {
    hpMult: hp * (boss ? 1.12 : 1),
    attackMult: attack * (boss ? 1.06 : 1),
    attackSpeedMult: 1 + Math.min(0.24, 0.009 * (f - 1)) * ease,
    armorAdd: Math.floor(f * 0.35 * ease),
    spellPowerMult: 1 + 0.04 * (f - 1) * ease,
  };
}

const TOWER_FLOOR_THEMES = [
  'Пепельный гарнизон',
  'Ржавый легион',
  'Костяной хор',
  'Сумеречная засада',
  'Горнило',
  'Чумной дозор',
  'Пустотный патруль',
  'Кошмарный выводок',
];

export function towerFloorTheme(floor: number): string {
  return TOWER_FLOOR_THEMES[Math.max(0, Math.floor((floor - 1) / 2)) % TOWER_FLOOR_THEMES.length];
}

export function towerBossName(floor: number): string | null {
  if (!towerIsBossFloor(floor)) return null;
  return Math.floor(floor / TOWER_BOSS_EVERY) % 2 === 1 ? 'Полый король' : 'Железный бегемот';
}

/** How much profile XP a finished run is worth before client-side anti-farm. */
export function towerXpReward(floorsCleared: number, bossesDefeated: number): number {
  return Math.max(0, 4 + Math.max(0, floorsCleared) * 3 + Math.max(0, bossesDefeated) * 8);
}

export interface TowerTokenReward {
  total: number;
  base: number;
  recordBonus: number;
  bossBonus: number;
}

/**
 * Tower ash reward:
 * - base: always paid for the run (so a normal run is worthwhile)
 * - record bonus: extra for floors above personal best
 * - boss bonus: small bonus for boss milestones reached in this run
 *
 * This keeps "new record" rewarding while making regular runs meaningful.
 */
export function towerTokenRewardBreakdown(
  floorsCleared: number,
  bestFloor: number,
  bossesDefeated: number,
): TowerTokenReward {
  const floors = Math.max(0, Math.floor(floorsCleared));
  const best = Math.max(0, Math.floor(bestFloor));
  const bosses = Math.max(0, Math.floor(bossesDefeated));

  // Base ash for participation/progress in this run.
  // Curve: small start, steady growth, but much lower than "record push" value.
  const base = floors > 0 ? Math.floor(4 + floors * 1.6 + Math.min(floors, 20) * 0.35) : 0;

  // Extra for pushing record (main tower progression reward).
  const delta = Math.max(0, floors - best);
  const recordBonus = delta * 6;

  // Small boss milestone bonus (once per boss reached in this run, capped softly by count).
  const bossBonus = bosses * 2;

  const total = Math.max(0, base + recordBonus + bossBonus);
  return { total, base, recordBonus, bossBonus };
}

export function towerTokenReward(floorsCleared: number, bestFloor: number, bossesDefeated: number): number {
  return towerTokenRewardBreakdown(floorsCleared, bestFloor, bossesDefeated).total;
}

/** Short title shown in the tower HUD. */
export function towerTitle(bestFloor: number): string {
  if (bestFloor >= 50) return 'Покоритель бездны';
  if (bestFloor >= 40) return 'Ходящий по этажам';
  if (bestFloor >= 30) return 'Смотритель вершины';
  if (bestFloor >= 20) return 'Ветеран башни';
  if (bestFloor >= 10) return 'Страж десятого';
  if (bestFloor >= 5) return 'Новичок башни';
  return 'Гость башни';
}
