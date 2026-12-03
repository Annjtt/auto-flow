import type { TowerRunSummary } from '../shared/tower';

export const TOWER_META_KEY = 'afterchess.tower';
/** Soft daily budget: after this much tower XP, further runs pay a fraction. */
export const TOWER_DAILY_XP_CAP = 360;
/** XP multiplier once the daily budget is exhausted. */
export const TOWER_REPEAT_XP_RATE = 0.35;

export interface TowerMeta {
  bestFloor: number;
  runs: number;
  totalFloors: number;
  /** Meta currency: awarded only for beating the personal record. */
  tokens: number;
  dailyDate: string;
  dailyXp: number;
  lastRunAt: number;
  /** Last run already paid out; guards reconnect/reload duplicates. */
  lastRunId: string;
}

export interface TowerRunAward {
  /** XP actually added to the profile after the daily anti-farm budget. */
  xp: number;
  /** XP the server calculated before the budget. */
  rawXp: number;
  tokens: number;
  newBest: boolean;
  /** True when part of the run paid the reduced repeat rate. */
  capped: boolean;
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

/**
 * Applies a finished run to the local profile. XP always pays out (including
 * runs that do not beat the record), but the daily budget throttles grinding.
 * Tokens come from the server and are only non-zero for a new record.
 */
export function awardTowerRun(summary: TowerRunSummary): TowerRunAward {
  const meta = loadTowerMeta();
  if (meta.dailyDate !== todayKey()) {
    meta.dailyDate = todayKey();
    meta.dailyXp = 0;
  }

  if (summary.runId && meta.lastRunId === summary.runId) {
    return {
      xp: 0,
      rawXp: summary.xp,
      tokens: 0,
      newBest: summary.newBest,
      capped: false,
      alreadyClaimed: true,
      meta,
    };
  }

  const remaining = towerDailyXpLeft(meta);
  const fullXp = Math.min(summary.xp, remaining);
  const overflowXp = Math.max(0, summary.xp - fullXp);
  const xp = Math.max(0, Math.round(fullXp + overflowXp * TOWER_REPEAT_XP_RATE));
  const capped = overflowXp > 0;

  const xpNow = Number(localStorage.getItem('afterchess.xp') ?? '0');
  localStorage.setItem('afterchess.xp', String((Number.isFinite(xpNow) ? xpNow : 0) + xp));

  meta.dailyXp += xp;
  meta.runs += 1;
  meta.totalFloors += Math.max(0, summary.floorsCleared);
  meta.bestFloor = Math.max(meta.bestFloor, summary.floorsCleared);
  meta.tokens += Math.max(0, summary.tokens);
  meta.lastRunAt = Date.now();
  meta.lastRunId = summary.runId;
  saveTowerMeta(meta);

  return {
    xp,
    rawXp: summary.xp,
    tokens: Math.max(0, summary.tokens),
    newBest: summary.newBest,
    capped,
    alreadyClaimed: false,
    meta,
  };
}
