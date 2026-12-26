import {
  normalizeTowerMode,
  towerFixedProgressReward,
  towerFixedRepeatReward,
  towerFixedVictoryReward,
  towerModeConfig,
  TOWER_MODES,
  type TowerMode,
  type TowerRunSummary,
} from '../shared/tower';

export const TOWER_META_KEY = 'afterchess.tower';
/** Soft daily budget: after this much tower XP, further endless runs pay a fraction. */
export const TOWER_DAILY_XP_CAP = 360;
/** XP multiplier once the daily budget is exhausted. */
export const TOWER_REPEAT_XP_RATE = 0.35;
/** Soft daily budget for endless ash (record pushes count too). */
export const TOWER_DAILY_ASH_CAP = 120;
/** Ash multiplier once the daily ash budget is exhausted. */
export const TOWER_REPEAT_ASH_RATE = 0.35;

const FIXED_MODES: TowerMode[] = ['fixed10', 'fixed15', 'fixed20'];

export interface TowerMeta {
  /** Overall / endless record kept for legacy UI and titles. */
  bestFloor: number;
  /** Best cleared floors per route. */
  modeBest: Partial<Record<TowerMode, number>>;
  /** Completed fixed routes per mode. */
  modeClears: Partial<Record<TowerMode, number>>;
  runs: number;
  totalFloors: number;
  /** Tower currency (ash). */
  tokens: number;
  dailyDate: string;
  dailyXp: number;
  dailyAsh: number;
  /** Fixed routes whose once-per-day main reward was claimed on dailyDate. */
  dailyMainClaimed: TowerMode[];
  lastRunAt: number;
  /** Last run already paid out; guards reconnect/reload duplicates. */
  lastRunId: string;
}

export interface TowerRunAward {
  mode: TowerMode;
  victory: boolean;
  /** True when a fixed route paid its once-per-day main reward. */
  mainReward: boolean;
  /** True when a fixed route was cleared again after the daily main reward. */
  repeatReward: boolean;
  /** True when a fixed run ended early and paid only progress ash/XP. */
  progressReward: boolean;
  /** XP actually added to the profile after the daily anti-farm budget. */
  xp: number;
  /** XP the server calculated before the budget. */
  rawXp: number;
  /** Ash actually added after the daily anti-farm budget. */
  tokens: number;
  /** Ash calculated by the server before the daily budget. */
  rawTokens: number;
  newBest: boolean;
  /** True when part of the run paid the reduced repeat rate. */
  capped: boolean;
  /** True when ash was reduced by the daily ash budget. */
  ashCapped: boolean;
  /** True when this exact run was already paid out (reconnect/reload). */
  alreadyClaimed: boolean;
  meta: TowerMeta;
}

function todayKey(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function finiteFloor(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function sanitizeModeCounter(raw: unknown, capAtLimit: boolean): Partial<Record<TowerMode, number>> {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const out: Partial<Record<TowerMode, number>> = {};
  for (const def of TOWER_MODES) {
    let value = finiteFloor(source[def.id]);
    if (value <= 0) continue;
    if (capAtLimit && def.floorLimit) value = Math.min(def.floorLimit, value);
    out[def.id] = value;
  }
  return out;
}

function sanitizeDailyMainClaimed(raw: unknown): TowerMode[] {
  if (!Array.isArray(raw)) return [];
  const claimed = new Set<TowerMode>();
  for (const value of raw) {
    if (value === 'fixed10' || value === 'fixed15' || value === 'fixed20') claimed.add(value);
  }
  return [...claimed];
}

export function emptyTowerMeta(): TowerMeta {
  return {
    bestFloor: 0,
    modeBest: {},
    modeClears: {},
    runs: 0,
    totalFloors: 0,
    tokens: 0,
    dailyDate: todayKey(),
    dailyXp: 0,
    dailyAsh: 0,
    dailyMainClaimed: [],
    lastRunAt: 0,
    lastRunId: '',
  };
}

export function loadTowerMeta(): TowerMeta {
  let raw: unknown = null;
  try {
    raw = JSON.parse(localStorage.getItem(TOWER_META_KEY) ?? 'null');
  } catch {
    raw = null;
  }
  const base = emptyTowerMeta();
  if (!raw || typeof raw !== 'object') return base;
  const data = raw as Partial<TowerMeta> & { dailyMainClaimed?: unknown };
  const bestFloor = finiteFloor(data.bestFloor);
  const modeBest = sanitizeModeCounter(data.modeBest, true);
  if (bestFloor > 0) modeBest.endless = Math.max(modeBest.endless ?? 0, bestFloor);
  return {
    bestFloor,
    modeBest,
    modeClears: sanitizeModeCounter(data.modeClears, false),
    runs: finiteFloor(data.runs),
    totalFloors: finiteFloor(data.totalFloors),
    tokens: finiteFloor(data.tokens),
    dailyDate: typeof data.dailyDate === 'string' ? data.dailyDate : base.dailyDate,
    dailyXp: finiteFloor(data.dailyXp),
    dailyAsh: finiteFloor(data.dailyAsh),
    dailyMainClaimed: sanitizeDailyMainClaimed(data.dailyMainClaimed),
    lastRunAt: finiteFloor(data.lastRunAt),
    lastRunId: typeof data.lastRunId === 'string' ? data.lastRunId : '',
  };
}

export function saveTowerMeta(meta: TowerMeta): void {
  localStorage.setItem(TOWER_META_KEY, JSON.stringify(meta));
}

export function towerDailyXpLeft(meta: TowerMeta): number {
  if (meta.dailyDate !== todayKey()) return TOWER_DAILY_XP_CAP;
  return Math.max(0, TOWER_DAILY_XP_CAP - meta.dailyXp);
}

export function towerDailyAshLeft(meta: TowerMeta): number {
  if (meta.dailyDate !== todayKey()) return TOWER_DAILY_ASH_CAP;
  return Math.max(0, TOWER_DAILY_ASH_CAP - meta.dailyAsh);
}

/** Whether a fixed route's once-per-day main reward was already claimed today. */
export function towerHasDailyMain(meta: TowerMeta, mode: TowerMode): boolean {
  if (mode === 'endless') return false;
  return meta.dailyDate === todayKey() && meta.dailyMainClaimed.includes(mode);
}

export function towerDailyMainAvailable(meta: TowerMeta, mode: TowerMode): boolean {
  return mode !== 'endless' && !towerHasDailyMain(meta, mode);
}

export function towerModeBest(meta: TowerMeta, mode: TowerMode): number {
  if (mode === 'endless') return Math.max(meta.bestFloor, meta.modeBest.endless ?? 0);
  return meta.modeBest[mode] ?? 0;
}

export function towerModeClears(meta: TowerMeta, mode: TowerMode): number {
  if (mode === 'endless') return meta.runs;
  return meta.modeClears[mode] ?? 0;
}

/**
 * Applies a finished run to the local profile.
 *
 * - Fixed routes: a full clear pays a once-per-day main reward; later clears
 *   the same day pay the reduced repeat reward, and failed runs pay a smaller
 *   progress reward. These rewards bypass the endless soft caps.
 * - Endless: XP and ash always pay out, but soft daily budgets throttle grinding.
 */
export function awardTowerRun(summary: TowerRunSummary): TowerRunAward {
  const mode = normalizeTowerMode(summary.mode);
  const victory = Boolean(summary.victory) || summary.reason === 'victory';
  const meta = loadTowerMeta();
  if (meta.dailyDate !== todayKey()) {
    meta.dailyDate = todayKey();
    meta.dailyXp = 0;
    meta.dailyAsh = 0;
    meta.dailyMainClaimed = [];
  }

  if (summary.runId && meta.lastRunId === summary.runId) {
    return {
      mode,
      victory,
      mainReward: false,
      repeatReward: false,
      progressReward: false,
      xp: 0,
      rawXp: Math.max(0, Math.floor(summary.xp)),
      tokens: 0,
      rawTokens: Math.max(0, Math.floor(summary.tokens)),
      newBest: summary.newBest,
      capped: false,
      ashCapped: false,
      alreadyClaimed: true,
      meta,
    };
  }

  let xp = 0;
  let tokens = 0;
  let rawXp = Math.max(0, Math.floor(summary.xp));
  let rawTokens = Math.max(0, Math.floor(summary.tokens));
  let capped = false;
  let ashCapped = false;
  let mainReward = false;
  let repeatReward = false;
  let progressReward = false;

  if (mode === 'endless') {
    const remainingXp = towerDailyXpLeft(meta);
    const fullXp = Math.min(rawXp, remainingXp);
    const overflowXp = Math.max(0, rawXp - fullXp);
    xp = Math.max(0, Math.round(fullXp + overflowXp * TOWER_REPEAT_XP_RATE));
    capped = overflowXp > 0;

    const remainingAsh = towerDailyAshLeft(meta);
    const fullAsh = Math.min(rawTokens, remainingAsh);
    const overflowAsh = Math.max(0, rawTokens - fullAsh);
    tokens = Math.max(0, Math.round(fullAsh + overflowAsh * TOWER_REPEAT_ASH_RATE));
    ashCapped = overflowAsh > 0;

    meta.dailyXp += xp;
    meta.dailyAsh += tokens;
  } else if (victory) {
    if (towerDailyMainAvailable(meta, mode)) {
      const reward = towerFixedVictoryReward(mode);
      xp = reward.xp;
      tokens = reward.ash;
      rawXp = xp;
      rawTokens = tokens;
      mainReward = true;
      meta.dailyMainClaimed = [...meta.dailyMainClaimed, mode];
    } else {
      const reward = towerFixedRepeatReward(mode);
      xp = reward.xp;
      tokens = reward.ash;
      rawXp = xp;
      rawTokens = tokens;
      repeatReward = true;
    }
    meta.modeClears = {
      ...meta.modeClears,
      [mode]: (meta.modeClears[mode] ?? 0) + 1,
    };
  } else {
    const reward = towerFixedProgressReward(mode, summary.floorsCleared);
    xp = reward.xp;
    tokens = reward.ash;
    rawXp = xp;
    rawTokens = tokens;
    progressReward = xp > 0 || tokens > 0;
  }

  const xpNow = Number(localStorage.getItem('afterchess.xp') ?? '0');
  localStorage.setItem('afterchess.xp', String((Number.isFinite(xpNow) ? xpNow : 0) + xp));

  const floors = Math.max(0, Math.floor(summary.floorsCleared));
  meta.runs += 1;
  meta.totalFloors += floors;
  if (mode === 'endless') {
    meta.bestFloor = Math.max(meta.bestFloor, floors);
    meta.modeBest = { ...meta.modeBest, endless: Math.max(meta.modeBest.endless ?? 0, floors) };
  } else {
    const def = towerModeConfig(mode);
    const cappedFloors = def.floorLimit ? Math.min(def.floorLimit, floors) : floors;
    meta.modeBest = {
      ...meta.modeBest,
      [mode]: Math.max(meta.modeBest[mode] ?? 0, cappedFloors),
    };
  }
  meta.tokens += tokens;
  meta.lastRunAt = Date.now();
  meta.lastRunId = summary.runId;
  saveTowerMeta(meta);

  return {
    mode,
    victory,
    mainReward,
    repeatReward,
    progressReward,
    xp,
    rawXp,
    tokens,
    rawTokens,
    newBest: summary.newBest,
    capped,
    ashCapped,
    alreadyClaimed: false,
    meta,
  };
}

/** Routes in display order for menus. */
export function fixedTowerModes(): TowerMode[] {
  return FIXED_MODES;
}
