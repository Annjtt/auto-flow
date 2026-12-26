import { computeSynergies, getUnitDef, UNITS } from '../shared/content';
import { applyTowerUpgrades, totalTowerUpgradeLevels } from '../shared/shop';
import { TOWER_UNITS } from '../shared/towerUnits';
import {
  TOWER_MAX_HEARTS,
  TOWER_PREP_SECONDS,
  TOWER_RELIC_EVERY,
  TOWER_STARTING_GOLD,
  TOWER_STARTING_LEVEL,
  normalizeTowerMode,
  rollTowerRelics,
  toRelicView,
  towerBossName,
  towerEnemyModifiers,
  towerFixedProgressReward,
  towerFixedVictoryReward,
  towerFloorTheme,
  towerIsBossFloor,
  towerModeConfig,
  towerModifiersForRelics,
  towerRelicById,
  towerRelicGoldPerFloor,
  towerRelicXpPerFloor,
  towerTokenRewardBreakdown,
  towerXpReward,
  type TowerMode,
  type TowerRelicDef,
  type TowerRunSummary,
  type TowerView,
} from '../shared/tower';
import {
  BENCH_SIZE,
  MAX_LEVEL,
  POOL_COPIES,
  SHOP_ODDS,
  SHOP_SIZE,
  XP_BUY_AMOUNT,
  XP_BUY_COST,
  XP_FOR_LEVEL,
  type BattleSideModifiers,
  type BattleSnapshot,
  type GamePhase,
  type LobbySettings,
  type PublicPlayer,
  type RoomView,
  type SelfView,
  type UnitDef,
  type UnitView,
} from '../shared/types';
import { Battle } from './battle';
import { GamePlayer } from './game';

const PLAYER_ROWS = [4, 5, 6, 7];
const BOSS_IDS = new Set(['tw_hollow_king', 'tw_iron_behemoth']);

export interface TowerGameCallbacks {
  roomUpdate: () => void;
  sendBattle: (playerId: string, snapshot: BattleSnapshot) => void;
  towerOver: (playerId: string, summary: TowerRunSummary) => void;
  toast: (playerId: string, message: string) => void;
  isConnected: (playerId: string) => boolean;
}

export interface TowerGameOptions {
  code: string;
  roomName: string;
  hostId: string;
  player: { id: string; name: string; isBot: boolean };
  settings: LobbySettings;
  /** Personal best sent by the client; used for anti-farm meta rewards. */
  bestFloor: number;
  /** Route chosen for this run; defaults to endless for compatibility. */
  mode?: TowerMode;
  towerUpgrades?: Record<string, number>;
  callbacks: TowerGameCallbacks;
}

interface TowerWaveUnit {
  uid: string;
  defId: string;
  star: number;
  x: number;
  y: number;
}

function pickWeighted(odds: number[]): number {
  const total = odds.reduce((sum, value) => sum + value, 0);
  let roll = Math.random() * total;
  for (let i = 0; i < odds.length; i++) {
    roll -= odds[i];
    if (roll <= 0) return i + 1;
  }
  return 1;
}

/**
 * Server-authoritative endless PvE mode. It reuses the normal economy and
 * battle simulator, but replaces pairings with generated waves and adds
 * hearts, relics and the run summary.
 */
export class TowerGame {
  code: string;
  roomName: string;
  hostId: string;
  settings: LobbySettings;
  players: GamePlayer[];
  phase: GamePhase = 'prep';
  round = 1;
  timeLeft = 0;

  readonly mode: TowerMode;
  /** Fixed floor count for this route, or `null` in endless mode. */
  readonly floorLimit: number | null;
  floor = 1;
  hearts: number;
  maxHearts: number;
  private bestFloor: number;
  private runCleared = false;
  private relics: string[] = [];
  private pendingRelics: string[] = [];
  private wave: TowerWaveUnit[] = [];
  private waveName = '';
  private bossWave = false;
  private floorsCleared = 0;
  private bossesDefeated = 0;
  private startedAt = Date.now();
  private upgradeMods: BattleSideModifiers = {};
  private upgradeGoldPerFloor = 0;
  private upgradeXpPerFloor = 0;
  private prepSeconds = TOWER_PREP_SECONDS;
  private startGoldBonus = 0;
  private startLevelBonus = 0;

  private battle: Battle | null = null;
  /** Seeds each combat differently so replaying a floor is not a fixed outcome. */
  private battleAttempt = 0;
  private battleApplied = false;
  private latestSnapshot: BattleSnapshot | null = null;
  private lastOutcome: 'win' | 'loss' | 'draw' | null = null;
  private lastGoldEarned = 0;
  private runEnded = false;
  private finished = false;
  private summary: TowerRunSummary | null = null;

  private callbacks: TowerGameCallbacks;
  private pool: Record<string, number> = {};
  private uidCounter = 0;
  private broadcastAccum = 0;
  private snapshotAccum = 0;

  constructor(options: TowerGameOptions) {
    this.code = options.code;
    this.roomName = options.roomName;
    this.hostId = options.hostId;
    this.settings = options.settings;
    this.callbacks = options.callbacks;
    this.mode = normalizeTowerMode(options.mode);
    this.floorLimit = towerModeConfig(this.mode).floorLimit;
    this.bestFloor = Math.max(0, Math.floor(options.bestFloor));
    const baseHearts = Math.min(TOWER_MAX_HEARTS, Math.max(1, options.settings.startingLives || TOWER_MAX_HEARTS));
    const upgrades = applyTowerUpgrades(
      {
        hearts: baseHearts,
        maxHearts: baseHearts,
        startGold: 0,
        startLevel: 0,
        prepSeconds: options.settings.prepSeconds || TOWER_PREP_SECONDS,
        goldPerFloor: 0,
        xpPerFloor: 0,
        modifiers: {},
      },
      options.towerUpgrades,
    );
    this.hearts = Math.max(1, upgrades.hearts);
    this.maxHearts = Math.max(this.hearts, upgrades.maxHearts);
    this.prepSeconds = Math.max(10, upgrades.prepSeconds);
    this.startGoldBonus = Math.max(0, upgrades.startGold);
    this.startLevelBonus = Math.max(0, upgrades.startLevel);
    this.upgradeGoldPerFloor = Math.max(0, upgrades.goldPerFloor);
    this.upgradeXpPerFloor = Math.max(0, upgrades.xpPerFloor);
    this.upgradeMods = upgrades.modifiers;
    const player = new GamePlayer(options.player.id, options.player.name, options.player.isBot);
    this.players = [player];
    this.initPool();
  }

  private get player(): GamePlayer {
    return this.players[0];
  }

  start(): void {
    const player = this.player;
    player.gold = (this.settings.startingGold || TOWER_STARTING_GOLD) + this.startGoldBonus;
    player.level = Math.min(MAX_LEVEL, Math.max(1, (this.settings.startingLevel || TOWER_STARTING_LEVEL) + this.startLevelBonus));
    player.xp = 0;
    player.lives = this.hearts;
    player.alive = true;
    this.startedAt = Date.now();
    this.rollShop(player);
    this.generateWave();
    this.floor = 1;
    this.round = 1;
    this.phase = 'prep';
    this.timeLeft = this.prepSeconds;
    this.callbacks.roomUpdate();
  }

  tick(dtMs: number): void {
    if (this.finished) return;
    const dt = dtMs / 1000;
    this.broadcastAccum += dt;

    if (this.phase === 'prep') {
      this.timeLeft -= dt;
      if (this.broadcastAccum >= 1) {
        this.broadcastAccum = 0;
        this.callbacks.roomUpdate();
      }
      if (this.timeLeft <= 0) this.startCombat();
      return;
    }

    if (this.phase === 'combat') {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      this.tickCombat(dt);
      if (this.broadcastAccum >= 1) {
        this.broadcastAccum = 0;
        this.callbacks.roomUpdate();
      }
      return;
    }

    if (this.phase === 'result') {
      this.timeLeft -= dt;
      if (this.broadcastAccum >= 1) {
        this.broadcastAccum = 0;
        this.callbacks.roomUpdate();
      }
      if (this.timeLeft <= 0) this.afterResult();
    }
  }

  private initPool(): void {
    this.pool = {};
    for (const def of UNITS) {
      this.pool[def.id] = POOL_COPIES[def.cost] ?? 10;
    }
  }

  // ---------- Wave generation ----------

  private generateWave(): void {
    const floor = this.floor;
    const boss = towerIsBossFloor(floor);
    const normalMaxCost = Math.min(5, 1 + Math.ceil(floor / 3));
    const bossAddMaxCost = floor <= 10 ? 2 : floor <= 20 ? 3 : 4;
    const maxCost = boss ? Math.min(normalMaxCost, bossAddMaxCost) : normalMaxCost;
    const nonBossPool = TOWER_UNITS.filter((def) => !BOSS_IDS.has(def.id));
    let budget = Math.round(2 + floor * 0.9 + (boss ? 1 : 0));
    const chosen: UnitDef[] = [];
    let bossId: string | null = null;

    if (boss) {
      bossId = Math.floor(floor / 10) % 2 === 1 ? 'tw_hollow_king' : 'tw_iron_behemoth';
      const bossDef = TOWER_UNITS.find((def) => def.id === bossId);
      if (bossDef) {
        chosen.push(bossDef);
        budget -= bossDef.cost;
      }
    }

    const maxUnits = boss ? (floor <= 10 ? 3 : floor <= 20 ? 4 : 5) : 9;
    let guard = 0;
    while (chosen.length < maxUnits && budget >= 1 && guard++ < 80) {
      const candidates = nonBossPool.filter((def) => def.cost <= budget && def.cost <= maxCost);
      if (candidates.length === 0) break;
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      chosen.push(pick);
      budget -= pick.cost;
    }
    if (chosen.length === 0) chosen.push(nonBossPool[0]);

    const minCount = boss
      ? Math.min(maxUnits, floor <= 10 ? 2 : floor <= 20 ? 3 : 4)
      : Math.min(7, 2 + Math.floor(Math.max(0, floor - 1) / 3));
    while (chosen.length < minCount) {
      const fillerPool = nonBossPool.filter((def) => def.cost <= maxCost);
      const pick = (fillerPool.length > 0 ? fillerPool : nonBossPool)[
        Math.floor(Math.random() * (fillerPool.length > 0 ? fillerPool.length : nonBossPool.length))
      ];
      chosen.push(pick);
    }

    const star = floor >= 36 ? 3 : floor >= 12 ? 2 : 1;
    const bossStar = floor >= 30 ? 2 : 1;
    const columnOrder = [3, 4, 2, 5, 1, 6, 0, 7];
    const used = new Set<string>();
    const units: TowerWaveUnit[] = [];
    chosen.forEach((def, index) => {
      const isRanged = def.range > 1;
      const preferredRows = isRanged ? [6, 7, 5, 4] : [4, 5, 6, 7];
      let cell: { x: number; y: number } | null = null;
      for (const y of preferredRows) {
        for (const x of columnOrder) {
          const key = `${x}:${y}`;
          if (used.has(key)) continue;
          cell = { x, y };
          used.add(key);
          break;
        }
        if (cell) break;
      }
      if (!cell) return;
      units.push({
        uid: `tw-${floor}-${index}`,
        defId: def.id,
        star: bossId && def.id === bossId ? bossStar : star,
        x: cell.x,
        y: cell.y,
      });
    });

    this.wave = units;
    this.bossWave = boss;
    this.waveName = (boss ? towerBossName(floor) : null) ?? towerFloorTheme(floor);
  }

  // ---------- Combat ----------

  private boardSide(): { ownerId: string; name: string; units: UnitView[]; modifiers: ReturnType<typeof towerModifiersForRelics> } {
    const relicMods = towerModifiersForRelics(this.relics);
    const up = this.upgradeMods;
    const modifiers = {
      hpMult: (relicMods.hpMult ?? 1) * (up.hpMult ?? 1),
      attackMult: (relicMods.attackMult ?? 1) * (up.attackMult ?? 1),
      attackSpeedMult: (relicMods.attackSpeedMult ?? 1) * (up.attackSpeedMult ?? 1),
      spellPowerMult: (relicMods.spellPowerMult ?? 1) * (up.spellPowerMult ?? 1),
      armorAdd: (relicMods.armorAdd ?? 0) + (up.armorAdd ?? 0),
      lifestealAdd: (relicMods.lifestealAdd ?? 0) + (up.lifestealAdd ?? 0),
      dodgeAdd: (relicMods.dodgeAdd ?? 0) + (up.dodgeAdd ?? 0),
      critChanceAdd: (relicMods.critChanceAdd ?? 0) + (up.critChanceAdd ?? 0),
    };
    return {
      ownerId: this.player.id,
      name: this.player.name,
      units: this.player.board.map((unit) => ({ ...unit })),
      modifiers,
    };
  }

  private startCombat(): void {
    if (this.finished) return;
    if (this.wave.length === 0) this.generateWave();
    this.battleAttempt += 1;
    this.battle = new Battle(
      this.floor * 1000 + this.battleAttempt,
      this.boardSide(),
      {
        ownerId: 'tower',
        name: this.waveName,
        units: this.wave.map((unit) => ({ ...unit })),
        modifiers: towerEnemyModifiers(this.floor),
      },
    );
    this.battleApplied = false;
    this.phase = 'combat';
    this.timeLeft = 45;
    this.broadcastAccum = 0;
    this.snapshotAccum = 0;
    this.latestSnapshot = this.battle.snapshot(0, this.waveName);
    this.callbacks.sendBattle(this.player.id, this.latestSnapshot);
    this.callbacks.roomUpdate();
  }

  private tickCombat(dt: number): void {
    if (!this.battle) return;
    if (!this.battle.result) {
      this.battle.step(dt);
      this.snapshotAccum += dt;
      if (this.snapshotAccum >= 0.14) {
        this.snapshotAccum = 0;
        this.latestSnapshot = this.battle.snapshot(0, this.waveName);
        this.callbacks.sendBattle(this.player.id, this.latestSnapshot);
      }
    }
    if (this.battle.result && !this.battleApplied) {
      this.battleApplied = true;
      this.latestSnapshot = this.battle.snapshot(0, this.waveName);
      this.callbacks.sendBattle(this.player.id, this.latestSnapshot);
      this.applyBattleResult(this.battle);
      this.phase = 'result';
      this.timeLeft = 4;
      this.callbacks.roomUpdate();
    }
  }

  private applyBattleResult(battle: Battle): void {
    const won = battle.result === 'left';
    this.lastOutcome = won ? 'win' : battle.result === 'draw' ? 'draw' : 'loss';
    if (won) {
      this.floorsCleared += 1;
      if (towerIsBossFloor(this.floor)) this.bossesDefeated += 1;
      const interest = Math.min(5, Math.floor(this.player.gold / 10));
      const income =
        5 + this.floor + interest + towerRelicGoldPerFloor(this.relics) + this.upgradeGoldPerFloor;
      this.player.gold += income;
      this.lastGoldEarned = income;
      this.addXp(
        this.player,
        3 + Math.floor(this.floor / 2) + towerRelicXpPerFloor(this.relics) + this.upgradeXpPerFloor,
      );
      const clearedRoute = this.floorLimit !== null && this.floorsCleared >= this.floorLimit;
      if (clearedRoute) this.runCleared = true;
      this.callbacks.toast(
        this.player.id,
        `Этаж ${this.floor} пройден · +${income} золота` +
          (towerIsBossFloor(this.floor) ? ' · босс повержен!' : '') +
          (clearedRoute ? ' · маршрут покорён!' : ''),
      );
    } else {
      this.hearts = Math.max(0, this.hearts - 1);
      this.player.lives = this.hearts;
      this.player.gold += 2;
      this.lastGoldEarned = 2;
      if (this.hearts <= 0) {
        this.runEnded = true;
        this.callbacks.toast(this.player.id, 'Последнее сердце разбито.');
      } else {
        this.callbacks.toast(
          this.player.id,
          `Поражение · −1 сердце · осталось ${this.hearts}. Этаж повторится.`,
        );
      }
    }
  }

  private afterResult(): void {
    if (this.runEnded) {
      this.finish('defeat');
      return;
    }
    if (this.lastOutcome === 'win') {
      // A fixed route ends in victory immediately after its final floor; no
      // relic choice or next-floor prep is needed for the last fight.
      if (this.runCleared && this.floorLimit !== null) {
        this.finish('victory');
        return;
      }
      if (this.floor % TOWER_RELIC_EVERY === 0) {
        const choices = rollTowerRelics(this.relics, 3);
        if (choices.length > 0) {
          this.pendingRelics = choices.map((relic) => relic.id);
          this.phase = 'relic';
          this.timeLeft = 0;
          this.callbacks.roomUpdate();
          return;
        }
      }
      this.floor += 1;
      this.round = this.floor;
      this.generateWave();
      this.beginPrep();
      return;
    }
    // A loss replays the same floor against the same wave; the player keeps
    // their board and gold, so the retry is about positioning and economy.
    this.beginPrep();
  }

  private beginPrep(): void {
    this.battle = null;
    this.battleApplied = false;
    this.latestSnapshot = null;
    this.phase = 'prep';
    this.timeLeft = this.prepSeconds;
    this.lastOutcome = null;
    this.player.lives = this.hearts;
    if (!this.player.locked) this.rollShop(this.player);
    else this.player.locked = false;
    this.callbacks.roomUpdate();
  }

  chooseRelic(playerId: string, relicId: string): void {
    if (this.finished || this.phase !== 'relic') return;
    if (playerId !== this.player.id) return;
    if (!this.pendingRelics.includes(relicId)) return;
    const relic = towerRelicById(relicId);
    if (!relic) return;
    this.relics.push(relic.id);
    this.pendingRelics = [];
    this.applyRelicInstant(relic);
    this.callbacks.toast(this.player.id, `Реликвия: ${relic.name}`);
    this.floor += 1;
    this.round = this.floor;
    this.generateWave();
    this.beginPrep();
  }

  private applyRelicInstant(relic: TowerRelicDef): void {
    if (relic.extraHeart) {
      this.maxHearts += 1;
      this.hearts += 1;
    }
    if (relic.goldNow) {
      this.player.gold += relic.goldNow;
    }
  }

  private finish(reason: 'defeat' | 'surrender' | 'victory'): void {
    if (this.finished) return;
    this.finished = true;
    this.phase = 'finished';
    this.timeLeft = 0;
    this.player.alive = false;
    const victory = reason === 'victory';

    let xp: number;
    let tokens: number;
    let tokensBase: number;
    let tokensRecord = 0;
    let tokensBoss = 0;
    if (this.floorLimit !== null) {
      // Fixed routes pay either their full victory reward (the client turns
      // this into the once-per-day main reward or the reduced repeat reward)
      // or a small progress reward proportional to cleared floors.
      const reward = victory
        ? towerFixedVictoryReward(this.mode)
        : towerFixedProgressReward(this.mode, this.floorsCleared);
      xp = reward.xp;
      tokens = reward.ash;
      tokensBase = reward.ash;
    } else {
      const tokenReward = towerTokenRewardBreakdown(this.floorsCleared, this.bestFloor, this.bossesDefeated);
      xp = towerXpReward(this.floorsCleared, this.bossesDefeated);
      tokens = tokenReward.total;
      tokensBase = tokenReward.base;
      tokensRecord = tokenReward.recordBonus;
      tokensBoss = tokenReward.bossBonus;
    }

    const summary: TowerRunSummary = {
      runId: this.code,
      mode: this.mode,
      floorLimit: this.floorLimit,
      floor: victory && this.floorLimit !== null ? this.floorLimit : this.floor,
      floorsCleared: this.floorsCleared,
      bossesDefeated: this.bossesDefeated,
      heartsLeft: this.hearts,
      durationSeconds: Math.max(0, Math.round((Date.now() - this.startedAt) / 1000)),
      xp,
      tokens,
      tokensBase,
      tokensRecord,
      tokensBoss,
      newBest: this.floorsCleared > this.bestFloor,
      bestFloor: this.bestFloor,
      victory,
      reason,
    };
    this.summary = summary;
    this.callbacks.roomUpdate();
    this.callbacks.towerOver(this.player.id, summary);
  }

  /** Sent again on reconnect so a finished run can still show its results. */
  getFinishedSummary(): TowerRunSummary | null {
    return this.summary;
  }

  // ---------- Player actions (shared rules with the normal match) ----------

  private playerViewUnit(unit: { uid: string; defId: string; star: number; x: number; y: number }): UnitView {
    return { uid: unit.uid, defId: unit.defId, star: unit.star, x: unit.x, y: unit.y };
  }

  private rollShop(player: GamePlayer): void {
    for (const offer of player.shop) {
      if (offer) this.returnToPool(offer);
    }
    player.shop = Array.from({ length: SHOP_SIZE }, () => null);
    const odds = SHOP_ODDS[Math.min(MAX_LEVEL, Math.max(1, player.level))] ?? SHOP_ODDS[1];
    for (let i = 0; i < SHOP_SIZE; i++) {
      let cost = pickWeighted(odds);
      let candidates = this.availableUnits(cost);
      let guard = 0;
      while (candidates.length === 0 && guard < 10) {
        cost = 1 + Math.floor(Math.random() * 5);
        candidates = this.availableUnits(cost);
        guard++;
      }
      if (candidates.length === 0) continue;
      const def = candidates[Math.floor(Math.random() * candidates.length)];
      this.pool[def.id] = Math.max(0, (this.pool[def.id] ?? 0) - 1);
      player.shop[i] = def.id;
    }
  }

  private availableUnits(cost: number): UnitDef[] {
    return UNITS.filter((def) => def.cost === cost && (this.pool[def.id] ?? 0) > 0);
  }

  private returnToPool(defId: string): void {
    this.pool[defId] = (this.pool[defId] ?? 0) + 1;
  }

  buyUnit(playerId: string, index: number, silent = false): void {
    const player = this.getPlayer(playerId);
    if (!player || !this.canAct(player, silent)) return;
    if (this.phase !== 'prep') return this.fail(player, 'Покупки доступны только в фазе подготовки.', silent);
    const offer = player.shop[index];
    if (!offer) return this.fail(player, 'Этот слот магазина уже пуст.', silent);
    const def = getUnitDef(offer);
    if (player.gold < def.cost) return this.fail(player, 'Недостаточно золота.', silent);
    const copies = [...player.board, ...player.bench].filter((unit) => unit.defId === offer && unit.star === 1).length;
    const willCombine = copies >= 2;
    if (player.bench.length >= BENCH_SIZE && !willCombine) {
      return this.fail(player, 'Скамья заполнена.', silent);
    }
    player.gold -= def.cost;
    player.shop[index] = null;
    player.bench.push({ uid: `u-${++this.uidCounter}`, defId: offer, star: 1, x: 0, y: 0 });
    this.tryCombine(player, silent);
    this.callbacks.roomUpdate();
  }

  reroll(playerId: string, silent = false): void {
    const player = this.getPlayer(playerId);
    if (!player || !this.canAct(player, silent)) return;
    if (this.phase !== 'prep') return this.fail(player, 'Обновление доступно только в фазе подготовки.', silent);
    if (player.gold < 2) return this.fail(player, 'Нужно 2 золота для обновления.', silent);
    player.gold -= 2;
    player.locked = false;
    this.rollShop(player);
    this.callbacks.roomUpdate();
  }

  buyXp(playerId: string, silent = false): void {
    const player = this.getPlayer(playerId);
    if (!player || !this.canAct(player, silent)) return;
    if (this.phase !== 'prep') return this.fail(player, 'Опыт покупается только в фазе подготовки.', silent);
    if (player.level >= MAX_LEVEL) return this.fail(player, 'Достигнут максимальный уровень.', silent);
    if (player.gold < XP_BUY_COST) return this.fail(player, `Нужно ${XP_BUY_COST} золота для покупки опыта.`, silent);
    player.gold -= XP_BUY_COST;
    const before = player.level;
    this.addXp(player, XP_BUY_AMOUNT);
    if (player.level > before && !silent) {
      this.callbacks.toast(player.id, `Уровень ${player.level}! Теперь можно выставить ${player.level} бойцов.`);
    }
    this.callbacks.roomUpdate();
  }

  toggleLock(playerId: string): void {
    const player = this.getPlayer(playerId);
    if (!player || !this.canAct(player, false)) return;
    if (this.phase !== 'prep') return;
    player.locked = !player.locked;
    this.callbacks.roomUpdate();
  }

  moveUnit(
    playerId: string,
    uid: string,
    to: { type: 'board'; x: number; y: number } | { type: 'bench'; index?: number },
    silent = false,
  ): void {
    const player = this.getPlayer(playerId);
    if (!player || !this.canAct(player, silent)) return;
    if (this.phase !== 'prep') return this.fail(player, 'Расстановка доступна только в фазе подготовки.', silent);
    const boardUnit = player.board.find((unit) => unit.uid === uid);
    const benchUnit = player.bench.find((unit) => unit.uid === uid);
    if (!boardUnit && !benchUnit) return;

    if (to.type === 'bench') {
      const targetIndex =
        to.index === undefined
          ? player.bench.length
          : Math.max(0, Math.min(BENCH_SIZE - 1, Math.floor(to.index)));

      if (benchUnit) {
        const fromIndex = player.bench.indexOf(benchUnit);
        if (fromIndex < 0) return;
        if (targetIndex === fromIndex) return;
        const targetUnit = player.bench[targetIndex];
        if (targetUnit) {
          player.bench[targetIndex] = benchUnit;
          player.bench[fromIndex] = targetUnit;
        } else {
          player.bench.splice(fromIndex, 1);
          const insert = Math.min(targetIndex, player.bench.length);
          player.bench.splice(insert, 0, benchUnit);
        }
        this.callbacks.roomUpdate();
        return;
      }

      if (!boardUnit) return;
      const benchTarget = to.index === undefined ? undefined : player.bench[targetIndex];
      if (benchTarget) {
        const oldX = boardUnit.x;
        const oldY = boardUnit.y;
        player.board = player.board.filter((unit) => unit.uid !== uid);
        player.bench[targetIndex] = boardUnit;
        boardUnit.x = 0;
        boardUnit.y = 0;
        benchTarget.x = oldX;
        benchTarget.y = oldY;
        player.board.push(benchTarget);
        this.callbacks.roomUpdate();
        return;
      }

      if (player.bench.length >= BENCH_SIZE) return this.fail(player, 'Скамья заполнена.', silent);
      player.board = player.board.filter((unit) => unit.uid !== uid);
      boardUnit.x = 0;
      boardUnit.y = 0;
      const insert = Math.min(targetIndex, player.bench.length);
      player.bench.splice(insert, 0, boardUnit);
      this.callbacks.roomUpdate();
      return;
    }

    const x = Math.floor(to.x);
    const y = Math.floor(to.y);
    if (x < 0 || x > 7 || !PLAYER_ROWS.includes(y)) {
      return this.fail(player, 'Бойцов можно ставить только на свою половину поля.', silent);
    }
    const occupant = player.board.find((unit) => unit.uid !== uid && unit.x === x && unit.y === y);
    if (benchUnit) {
      if (player.board.length >= player.level && !occupant) {
        return this.fail(player, `Максимум бойцов на поле: ${player.level}. Повысьте уровень.`, silent);
      }
      player.bench = player.bench.filter((unit) => unit.uid !== uid);
      if (occupant) {
        player.board = player.board.filter((unit) => unit.uid !== occupant.uid);
        occupant.x = 0;
        occupant.y = 0;
        player.bench.push(occupant);
      }
      benchUnit.x = x;
      benchUnit.y = y;
      player.board.push(benchUnit);
    } else if (boardUnit) {
      if (occupant) {
        occupant.x = boardUnit.x;
        occupant.y = boardUnit.y;
      }
      boardUnit.x = x;
      boardUnit.y = y;
    }
    this.callbacks.roomUpdate();
  }

  sellUnit(playerId: string, uid: string, silent = false): void {
    const player = this.getPlayer(playerId);
    if (!player || !this.canAct(player, silent)) return;
    if (this.phase !== 'prep') return this.fail(player, 'Продажа доступна только в фазе подготовки.', silent);
    const unit = player.board.find((entry) => entry.uid === uid) ?? player.bench.find((entry) => entry.uid === uid);
    if (!unit) return;
    const def = getUnitDef(unit.defId);
    const copies = Math.pow(3, unit.star - 1);
    player.gold += def.cost * copies;
    for (let i = 0; i < copies; i++) this.returnToPool(unit.defId);
    player.board = player.board.filter((entry) => entry.uid !== uid);
    player.bench = player.bench.filter((entry) => entry.uid !== uid);
    this.callbacks.roomUpdate();
  }

  surrender(playerId: string): void {
    if (this.finished) return;
    if (playerId !== this.player.id) return;
    this.finish('surrender');
  }

  private tryCombine(player: GamePlayer, silent = false): void {
    let changed = true;
    while (changed) {
      changed = false;
      const all = [
        ...player.board.map((unit) => ({ unit, onBoard: true })),
        ...player.bench.map((unit) => ({ unit, onBoard: false })),
      ];
      const groups = new Map<string, typeof all>();
      for (const entry of all) {
        if (entry.unit.star >= 3) continue;
        const key = `${entry.unit.defId}:${entry.unit.star}`;
        const list = groups.get(key) ?? [];
        list.push(entry);
        groups.set(key, list);
      }
      for (const group of groups.values()) {
        if (group.length < 3) continue;
        const keep = group.find((entry) => entry.onBoard) ?? group[0];
        const remove = group.filter((entry) => entry !== keep).slice(0, 2);
        for (const entry of remove) {
          if (entry.onBoard) player.board = player.board.filter((unit) => unit.uid !== entry.unit.uid);
          else player.bench = player.bench.filter((unit) => unit.uid !== entry.unit.uid);
        }
        keep.unit.star += 1;
        if (!silent) {
          const def = getUnitDef(keep.unit.defId);
          this.callbacks.toast(player.id, `${def.name}: звёздность повышена до ${keep.unit.star}!`);
        }
        changed = true;
        break;
      }
    }
  }

  private addXp(player: GamePlayer, amount: number): void {
    if (player.level >= MAX_LEVEL) return;
    player.xp += amount;
    while (player.level < MAX_LEVEL && player.xp >= (XP_FOR_LEVEL[player.level] ?? 0)) {
      player.xp -= XP_FOR_LEVEL[player.level] ?? 0;
      player.level += 1;
    }
    if (player.level >= MAX_LEVEL) player.xp = 0;
  }

  private getPlayer(playerId: string): GamePlayer | null {
    return this.players.find((player) => player.id === playerId) ?? null;
  }

  private canAct(player: GamePlayer, silent: boolean): boolean {
    if (!player.alive) {
      if (!silent) this.callbacks.toast(player.id, 'Забег завершён.');
      return false;
    }
    return true;
  }

  private fail(player: GamePlayer, message: string, silent: boolean): void {
    if (!silent) this.callbacks.toast(player.id, message);
  }

  // ---------- Views ----------

  private towerView(): TowerView {
    return {
      mode: this.mode,
      floorLimit: this.floorLimit,
      floor: this.floor,
      hearts: this.hearts,
      maxHearts: this.maxHearts,
      boss: this.bossWave,
      enemyName: this.waveName,
      enemyBoard: this.wave.map((unit) => ({ ...unit })),
      relics: this.relics
        .map((id) => towerRelicById(id))
        .filter((relic): relic is TowerRelicDef => Boolean(relic))
        .map(toRelicView),
      pendingRelics: this.pendingRelics
        .map((id) => towerRelicById(id))
        .filter((relic): relic is TowerRelicDef => Boolean(relic))
        .map(toRelicView),
      floorsCleared: this.floorsCleared,
      bossesDefeated: this.bossesDefeated,
      relicEvery: TOWER_RELIC_EVERY,
      bestFloor: this.bestFloor,
    };
  }

  viewFor(playerId: string): RoomView {
    const self = this.players.find((player) => player.id === playerId) ?? null;
    const publicPlayers: PublicPlayer[] = this.players.map((player) => ({
      id: player.id,
      name: player.name,
      isBot: player.isBot,
      host: player.id === this.hostId,
      ready: false,
      connected: this.callbacks.isConnected(player.id) || player.isBot,
      alive: !this.finished,
      lives: this.hearts,
      level: player.level,
      streak: 0,
      placement: null,
      board: player.board.map((unit) => this.playerViewUnit(unit)),
      synergies: computeSynergies(player.board),
    }));

    let selfView: SelfView | null = null;
    if (self) {
      selfView = {
        id: self.id,
        name: self.name,
        isBot: self.isBot,
        gold: self.gold,
        level: self.level,
        xp: self.xp,
        xpNeeded: XP_FOR_LEVEL[self.level] ?? 0,
        lives: this.hearts,
        alive: !this.finished,
        streak: 0,
        board: self.board.map((unit) => this.playerViewUnit(unit)),
        bench: self.bench.map((unit) => ({ uid: unit.uid, defId: unit.defId, star: unit.star })),
        shop: [...self.shop],
        locked: self.locked,
        synergies: computeSynergies(self.board),
        placement: null,
        lastResult: this.lastOutcome,
        lastDamage: 0,
        lastDamageDealt: 0,
        lastGoldEarned: this.lastGoldEarned,
        matchStats: null,
      };
    }

    return {
      code: this.code,
      name: this.roomName,
      hostId: this.hostId,
      settings: this.settings,
      phase: this.phase,
      round: this.floor,
      maxRounds: 0,
      timeLeft: Math.max(0, Math.ceil(this.timeLeft)),
      selfId: playerId,
      players: publicPlayers,
      self: selfView,
      opponentName: this.waveName,
      opponentId: 'tower',
      tower: this.towerView(),
    };
  }

  getBattleSnapshotFor(playerId: string): BattleSnapshot | null {
    if (playerId !== this.player.id) return null;
    return this.latestSnapshot;
  }
}
