import type { TowerMode, TowerRunSummary, TowerView } from './tower';

export type Race = 'human' | 'undead' | 'mech' | 'beast' | 'demon' | 'elf';
export type UnitClass = 'warrior' | 'mage' | 'hunter' | 'assassin';
export type AbilityKind = 'nuke' | 'aoe' | 'heal' | 'shield' | 'stun' | 'buff' | 'chain' | 'drain';

export type GamePhase = 'waiting' | 'prep' | 'combat' | 'result' | 'relic' | 'finished';

/**
 * Optional per-side combat modifiers. Regular matches leave them empty; the
 * tower mode uses them for wave scaling and relic bonuses without touching the
 * authored unit stats.
 */
export interface BattleSideModifiers {
  hpMult?: number;
  attackMult?: number;
  attackSpeedMult?: number;
  armorAdd?: number;
  spellPowerMult?: number;
  lifestealAdd?: number;
  dodgeAdd?: number;
  critChanceAdd?: number;
}

export interface AbilityDef {
  name: string;
  description: string;
  kind: AbilityKind;
  power: number;
  radius?: number;
  duration?: number;
  secondary?: number;
}

export interface UnitDef {
  id: string;
  name: string;
  race: Race;
  unitClass: UnitClass;
  cost: 1 | 2 | 3 | 4 | 5;
  hp: number;
  attack: number;
  armor: number;
  attackSpeed: number;
  range: number;
  maxMana: number;
  ability: AbilityDef;
  flavor: string;
}

export interface SynergyDef {
  key: string;
  name: string;
  group: 'race' | 'class';
  ref: Race | UnitClass;
  thresholds: number[];
  effects: string[];
}

export interface SynergyStatus {
  key: string;
  name: string;
  group: 'race' | 'class';
  count: number;
  thresholds: number[];
  threshold: number;
  next: number | null;
  active: boolean;
  tier: number;
  effects: string[];
}

export interface LobbySettings {
  maxPlayers: number;
  startingGold: number;
  startingLevel: number;
  startingLives: number;
  prepSeconds: number;
  maxRounds: number;
  aiFill: boolean;
  privateLobby: boolean;
}

export const DEFAULT_SETTINGS: LobbySettings = {
  maxPlayers: 8,
  startingGold: 6,
  startingLevel: 2,
  startingLives: 30,
  prepSeconds: 32,
  maxRounds: 24,
  aiFill: true,
  privateLobby: false,
};

export interface UnitView {
  uid: string;
  defId: string;
  star: number;
  x: number;
  y: number;
}

export interface BenchUnitView {
  uid: string;
  defId: string;
  star: number;
}

export interface PublicPlayer {
  id: string;
  name: string;
  isBot: boolean;
  host: boolean;
  ready: boolean;
  connected: boolean;
  alive: boolean;
  lives: number;
  level: number;
  streak: number;
  placement: number | null;
  board: UnitView[];
  synergies: SynergyStatus[];
  /** Difficulty assigned to AI-controlled players for this match. */
  botDifficulty?: BotDifficulty;
}

export interface SelfView {
  id: string;
  name: string;
  isBot: boolean;
  gold: number;
  level: number;
  xp: number;
  xpNeeded: number;
  lives: number;
  alive: boolean;
  streak: number;
  board: UnitView[];
  bench: BenchUnitView[];
  shop: (string | null)[];
  locked: boolean;
  synergies: SynergyStatus[];
  placement: number | null;
  lastResult: 'win' | 'loss' | 'draw' | null;
  lastDamage: number;
  /** Damage this player's board dealt to the opponent's lives this round. */
  lastDamageDealt: number;
  /** Gold awarded for the round (base + interest + streak + win bonuses). */
  lastGoldEarned: number;
  /** Aggregated combat statistics, available once the match is finished. */
  matchStats: MatchStats | null;
}

export interface RoomView {
  code: string;
  name: string;
  hostId: string;
  settings: LobbySettings;
  phase: GamePhase;
  round: number;
  maxRounds: number;
  timeLeft: number;
  selfId: string;
  players: PublicPlayer[];
  self: SelfView | null;
  opponentName?: string;
  opponentId?: string;
  /** Present only in tower runs. */
  tower?: TowerView;
}

export interface LobbySummary {
  code: string;
  name: string;
  hostName: string;
  players: number;
  maxPlayers: number;
  aiFill: boolean;
  phase: GamePhase;
}

export interface BattleJumpView {
  fromX: number;
  fromY: number;
  /** Seconds left until the unit lands. */
  remaining: number;
  duration: number;
}

export interface BattleUnitView {
  uid: string;
  defId: string;
  star: number;
  team: 0 | 1;
  x: number;
  y: number;
  /** Yaw angle in radians, the direction the model is facing. */
  facing: number;
  /** Present while the unit is in the air during an opening assassin leap. */
  jump?: BattleJumpView;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  shield: number;
  alive: boolean;
}

export interface BattleEffectView {
  id: string;
  kind: 'hit' | 'crit' | 'cast' | 'heal' | 'shield' | 'death' | 'miss' | 'jump';
  x: number;
  y: number;
  team: 0 | 1;
  value?: number;
  sx?: number;
  sy?: number;
  sourceUid?: string;
  sourceDef?: string;
  ability?: AbilityKind;
  radius?: number;
  targets?: { x: number; y: number }[];
}

export interface BattleSnapshot {
  round: number;
  time: number;
  units: BattleUnitView[];
  effects: BattleEffectView[];
  opponentName: string;
  result?: 'win' | 'loss' | 'draw';
}

/** Combat contribution of one unit across every battle it fought. */
export interface UnitMatchStats {
  uid: string;
  defId: string;
  star: number;
  damageDealt: number;
  damageTaken: number;
  healingDone: number;
  kills: number;
  casts: number;
  /** Number of battles this unit participated in. */
  rounds: number;
  /** Whether the unit was still standing in its last battle. */
  survived: boolean;
}

/** End-of-match recap used by the results screen. */
export interface MatchStats {
  /** Rounds the player actually played (or survived). */
  rounds: number;
  totalDamage: number;
  totalDamageTaken: number;
  totalHealing: number;
  totalKills: number;
  units: UnitMatchStats[];
  mvpUid: string | null;
}

export type BotDifficulty = 'easy' | 'normal' | 'hard';

export function botDifficultyForProfileLevel(level: number): BotDifficulty {
  // Ranks: F(1-4), E(5-9), D(10-14), C(15-19), B(20-24), A(25+)
  // Difficulty mapping: F-E => easy, D-C => normal, B-A => hard
  if (level >= 20) return 'hard';
  if (level >= 10) return 'normal';
  return 'easy';
}

export type ClientMessage =
  | { type: 'auth'; name: string; token?: string; profileLevel?: number }
  | { type: 'set_name'; name: string }
  | { type: 'list_lobbies' }
  | { type: 'create_lobby'; name: string; settings: Partial<LobbySettings>; ownedBots?: string[] }
  | { type: 'join_lobby'; code: string }
  | { type: 'quick_play'; maxPlayers?: number; preset?: 'tower'; towerMode?: TowerMode; towerBestFloor?: number; towerUpgrades?: Record<string, number>; ownedBots?: string[] }
  | { type: 'tower_choose_relic'; relicId: string }
  | { type: 'leave_lobby' }
  | { type: 'ready'; ready: boolean }
  | { type: 'start_game' }
  | { type: 'buy_unit'; index: number }
  | { type: 'reroll' }
  | { type: 'buy_xp' }
  | { type: 'toggle_lock' }
  | {
      type: 'move_unit';
      uid: string;
      to: { type: 'board'; x: number; y: number } | { type: 'bench'; index?: number };
    }
  | { type: 'sell_unit'; uid: string }
  | { type: 'surrender' };

export type ServerMessage =
  | { type: 'auth'; playerId: string; token: string; playerName: string }
  | { type: 'lobby_list'; lobbies: LobbySummary[] }
  | { type: 'room'; room: RoomView }
  | { type: 'battle'; battle: BattleSnapshot }
  | { type: 'toast'; message: string }
  | { type: 'error'; message: string }
  | { type: 'left' }
  | {
      type: 'game_over';
      placement: number;
      totalPlayers: number;
      victory: boolean;
      stats: MatchStats;
    }
  | { type: 'tower_over'; summary: TowerRunSummary };

export const BOARD_WIDTH = 8;
export const BOARD_HEIGHT = 8;
export const PLAYER_ROWS = [4, 5, 6, 7];
export const BENCH_SIZE = 9;
export const SHOP_SIZE = 5;
export const MAX_LEVEL = 9;
/** Cost in gold of one experience purchase. */
export const XP_BUY_COST = 4;
/** Experience granted by one purchase. */
export const XP_BUY_AMOUNT = 4;
export const XP_FOR_LEVEL: Record<number, number> = {
  1: 2,
  2: 4,
  3: 6,
  4: 10,
  5: 12,
  6: 14,
  7: 16,
  8: 18,
  9: 0,
};
export const SHOP_ODDS: Record<number, number[]> = {
  1: [100, 0, 0, 0, 0],
  2: [72, 28, 0, 0, 0],
  3: [60, 30, 10, 0, 0],
  4: [50, 35, 15, 0, 0],
  5: [40, 35, 20, 5, 0],
  6: [30, 35, 25, 10, 0],
  7: [20, 30, 30, 15, 5],
  8: [15, 20, 30, 25, 10],
  9: [10, 15, 25, 30, 20],
};
export const POOL_COPIES: Record<number, number> = { 1: 18, 2: 14, 3: 10, 4: 7, 5: 4 };
export const STAR_MULTIPLIER = [0, 1, 1.8, 3.2];
export const SELL_VALUE = [0, 1, 3, 9, 27, 81];
export const RACE_NAMES: Record<Race, string> = {
  human: 'Люди',
  undead: 'Нежить',
  mech: 'Мехи',
  beast: 'Звери',
  demon: 'Демоны',
  elf: 'Эльфы',
};
export const CLASS_NAMES: Record<UnitClass, string> = {
  warrior: 'Воины',
  mage: 'Маги',
  hunter: 'Охотники',
  assassin: 'Убийцы',
};
