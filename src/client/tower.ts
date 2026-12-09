import type { TowerRunSummary } from '../shared/tower';

export const TOWER_META_KEY = 'afterchess.tower';
/** Soft daily budget: after this much tower XP, further runs pay a fraction. */
export const TOWER_DAILY_XP_CAP = 360;
/** XP multiplier once the daily budget is exhausted. */
export const TOWER_REPEAT_XP_RATE = 0.35;
/** Soft daily budget for ash from tower runs (record pushes count too). */
export const TOWER_DAILY_ASH_CAP = 120;
/** Ash multiplier once the daily ash budget is exhausted. */
export const TOWER_REPEAT_ASH_RATE = 0.35;

export interface TowerMeta {
  bestFloor: number;
  runs: number;
  totalFloors: number;
  /** Tower currency (ash). */
  tokens: number;
  dailyDate: string;
  dailyXp: number;
  dailyAsh: number;
  lastRunAt: number;
  /** Last run already paid out; guards reconnect/reload duplicates. */
  lastRunId: string;
}

export interface TowerRunAward {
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

export function emptyTowerMeta(): TowerMeta {
  return {
    bestFloor: 0,
    runs: 0,
    totalFloors: 0,
    tokens: 0,
    dailyDate: todayKey(),
    dailyXp: 0,
    dailyAsh: 0,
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
  const data = raw as Partial<TowerMeta>;
  return {
    bestFloor: finiteFloor(data.bestFloor),
    runs: finiteFloor(data.runs),
    totalFloors: finiteFloor(data.totalFloors),
    tokens: finiteFloor(data.tokens),
    dailyDate: typeof data.dailyDate === 'string' ? data.dailyDate : base.dailyDate,
    dailyXp: finiteFloor(data.dailyXp),
    dailyAsh: finiteFloor((data as Partial<TowerMeta>).dailyAsh),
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

/**
 * Applies a finished run to the local profile. XP always pays out (including
 * runs that do not beat the record), but the daily budget throttles grinding.
 * Ash (tokens) is awarded for every meaningful run; record pushes grant extra.
 */
export function awardTowerRun(summary: TowerRunSummary): TowerRunAward {
  const meta = loadTowerMeta();
  if (meta.dailyDate !== todayKey()) {
    meta.dailyDate = todayKey();
    meta.dailyXp = 0;
    meta.dailyAsh = 0;
  }

  if (summary.runId && meta.lastRunId === summary.runId) {
    return {
      xp: 0,
      rawXp: summary.xp,
      tokens: 0,
      rawTokens: Math.max(0, summary.tokens),
      newBest: summary.newBest,
      capped: false,
      ashCapped: false,
      alreadyClaimed: true,
      meta,
    };
  }

  const remainingXp = towerDailyXpLeft(meta);
  const fullXp = Math.min(summary.xp, remainingXp);
  const overflowXp = Math.max(0, summary.xp - fullXp);
  const xp = Math.max(0, Math.round(fullXp + overflowXp * TOWER_REPEAT_XP_RATE));
  const capped = overflowXp > 0;

  const rawTokens = Math.max(0, summary.tokens);
  const remainingAsh = towerDailyAshLeft(meta);
  const fullAsh = Math.min(rawTokens, remainingAsh);
  const overflowAsh = Math.max(0, rawTokens - fullAsh);
  const tokens = Math.max(0, Math.round(fullAsh + overflowAsh * TOWER_REPEAT_ASH_RATE));
  const ashCapped = overflowAsh > 0;

  const xpNow = Number(localStorage.getItem('afterchess.xp') ?? '0');
  localStorage.setItem('afterchess.xp', String((Number.isFinite(xpNow) ? xpNow : 0) + xp));

  meta.dailyXp += xp;
  meta.dailyAsh += tokens;
  meta.runs += 1;
  meta.totalFloors += Math.max(0, summary.floorsCleared);
  meta.bestFloor = Math.max(meta.bestFloor, summary.floorsCleared);
  meta.tokens += tokens;
  meta.lastRunAt = Date.now();
  meta.lastRunId = summary.runId;
  saveTowerMeta(meta);

  return {
    xp,
    rawXp: summary.xp,
    tokens,
    rawTokens,
    newBest: summary.newBest,
    capped,
    ashCapped,
    alreadyClaimed: false,
    meta,
  };
}
