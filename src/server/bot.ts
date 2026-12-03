import { computeSynergies, getUnitDef, SYNERGIES, unitCounts } from '../shared/content';
import { BENCH_SIZE, MAX_LEVEL, type BotDifficulty } from '../shared/types';
import type { GamePlayer, OwnedUnit } from './game';

export type BotAction =
  | { kind: 'buy'; index: number }
  | { kind: 'reroll' }
  | { kind: 'xp' }
  | { kind: 'sell'; uid: string }
  | { kind: 'place'; uid: string; x: number; y: number }
  | { kind: 'bench'; uid: string };

type Mode = 'eco' | 'level' | 'roll' | 'all_in';

interface BotProfile {
  difficulty: BotDifficulty;
  randomness: number;
  interestDiscipline: number;
  boardRebuild: boolean;
  reposition: boolean;
  sellWeakBoard: boolean;
  synergyFocus: number;
  upgradeFocus: number;
  rerollAggression: number;
  levelAggression: number;
  mistakeChance: number;
}

interface UnitScoreCtx {
  player: GamePlayer;
  round: number;
  mode: Mode;
  profile: BotProfile;
  allUnits: OwnedUnit[];
  targetSynergies: Set<string>;
  counts: { races: Record<string, number>; classes: Record<string, number> };
}

const PROFILES: Record<BotDifficulty, BotProfile> = {
  easy: {
    difficulty: 'easy',
    randomness: 10,
    interestDiscipline: 0.25,
    boardRebuild: false,
    reposition: false,
    sellWeakBoard: false,
    synergyFocus: 0.7,
    upgradeFocus: 0.8,
    rerollAggression: 0.35,
    levelAggression: 0.45,
    mistakeChance: 0.18,
  },
  normal: {
    difficulty: 'normal',
    randomness: 4,
    interestDiscipline: 0.7,
    boardRebuild: true,
    reposition: true,
    sellWeakBoard: false,
    synergyFocus: 1.15,
    upgradeFocus: 1.2,
    rerollAggression: 0.7,
    levelAggression: 0.75,
    mistakeChance: 0.06,
  },
  hard: {
    difficulty: 'hard',
    randomness: 1.5,
    interestDiscipline: 1,
    boardRebuild: true,
    reposition: true,
    sellWeakBoard: true,
    synergyFocus: 1.45,
    upgradeFocus: 1.5,
    rerollAggression: 1,
    levelAggression: 1,
    mistakeChance: 0.015,
  },
};

function profileFor(difficulty: BotDifficulty): BotProfile {
  return PROFILES[difficulty] ?? PROFILES.normal;
}

function allUnitsOf(player: GamePlayer): OwnedUnit[] {
  return [...player.board, ...player.bench];
}

function copiesOf(units: OwnedUnit[], defId: string, star = 1): number {
  return units.filter((u) => u.defId === defId && u.star === star).length;
}

function isFrontline(defId: string): boolean {
  const def = getUnitDef(defId);
  return def.range <= 1 || def.unitClass === 'warrior' || (def.hp >= 900 && def.range <= 2);
}

function unitPower(unit: OwnedUnit): number {
  const def = getUnitDef(unit.defId);
  const starMult = unit.star === 3 ? 3.2 : unit.star === 2 ? 1.8 : 1;
  const abilityValue =
    def.ability.kind === 'heal' || def.ability.kind === 'shield' ? def.ability.power * 0.35 : def.ability.power * 0.45;
  const role = def.range <= 1 ? def.hp * 0.03 : def.attack * 2.2;
  return (
    def.cost * 12 +
    (unit.star - 1) * 70 +
    def.hp * 0.018 * starMult +
    def.attack * 0.22 * starMult +
    def.armor * 1.1 +
    def.attackSpeed * 18 +
    abilityValue * 0.08 +
    role
  );
}

function interestThreshold(gold: number): number {
  if (gold >= 50) return 50;
  if (gold >= 40) return 40;
  if (gold >= 30) return 30;
  if (gold >= 20) return 20;
  if (gold >= 10) return 10;
  return 0;
}

function boardStrength(player: GamePlayer): number {
  const units = player.board.length > 0 ? player.board : player.bench;
  const sorted = [...units].sort((a, b) => unitPower(b) - unitPower(a)).slice(0, Math.max(1, player.level));
  return sorted.reduce((sum, u) => sum + unitPower(u), 0);
}

function chooseMode(player: GamePlayer, round: number, profile: BotProfile): Mode {
  const hp = player.lives;
  const gold = player.gold;
  const level = player.level;
  const strength = boardStrength(player);

  if (hp <= 12) return 'all_in';
  if (hp <= 18 && round >= 4) return 'roll';

  if (profile.difficulty === 'easy') {
    if (gold >= 20 && level < 6) return 'level';
    if (round >= 5 && gold >= 10) return 'roll';
    return 'eco';
  }

  if (round <= 2) return gold >= 10 ? 'level' : 'eco';
  if (level < 5 && gold >= 12) return 'level';
  if (level < 6 && gold >= 20 && hp > 18) return 'level';
  if (level < 7 && gold >= 30 && hp > 20 && profile.levelAggression >= 0.7) return 'level';
  if (level < 8 && gold >= 40 && hp > 24 && profile.difficulty === 'hard') return 'level';

  const weakBoard = strength < player.level * 45;
  if (weakBoard && gold >= 10) return 'roll';
  if (round >= 5 && level >= 5 && gold >= 12) return 'roll';
  return 'eco';
}

function targetSynergies(player: GamePlayer, profile: BotProfile): Set<string> {
  const units = allUnitsOf(player);
  const counts = unitCounts(units);
  const scored: { key: string; score: number }[] = [];
  for (const synergy of SYNERGIES) {
    const count = synergy.group === 'race' ? (counts.races[synergy.ref] ?? 0) : (counts.classes[synergy.ref] ?? 0);
    if (count <= 0) continue;
    let score = count * 10;
    for (const threshold of synergy.thresholds) {
      const diff = threshold - count;
      if (diff === 0) score += 30;
      else if (diff === 1) score += 22;
      else if (diff === 2) score += 8;
    }
    if (synergy.group === 'class') score += 2;
    scored.push({ key: synergy.key, score });
  }
  scored.sort((a, b) => b.score - a.score);
  const limit = profile.difficulty === 'hard' ? 3 : profile.difficulty === 'normal' ? 2 : 1;
  return new Set(scored.slice(0, limit).map((s) => s.key));
}

function synergyContribution(defId: string, ctx: UnitScoreCtx): number {
  const def = getUnitDef(defId);
  const raceCount = ctx.counts.races[def.race] ?? 0;
  const classCount = ctx.counts.classes[def.unitClass] ?? 0;
  let score = 0;

  const raceSyn = SYNERGIES.find((s) => s.group === 'race' && s.ref === def.race);
  const classSyn = SYNERGIES.find((s) => s.group === 'class' && s.ref === def.unitClass);

  for (const [count, syn] of [
    [raceCount, raceSyn],
    [classCount, classSyn],
  ] as const) {
    if (!syn) continue;
    const next = syn.thresholds.find((t) => t > count);
    if (next !== undefined) {
      const diff = next - count;
      if (diff === 1) score += 28;
      else if (diff === 2) score += 12;
      else score += 4;
    } else {
      score += 2;
    }
    if (ctx.targetSynergies.has(syn.key)) score += 16;
    if (count > 0) score += 4;
  }

  // Penalize splashing too many unrelated traits on hard.
  if (ctx.profile.difficulty === 'hard') {
    if (raceSyn && !ctx.targetSynergies.has(raceSyn.key) && raceCount === 0) score -= 4;
    if (classSyn && !ctx.targetSynergies.has(classSyn.key) && classCount === 0) score -= 3;
  }

  return score * ctx.profile.synergyFocus;
}

function upgradeContribution(defId: string, ctx: UnitScoreCtx): number {
  const copies = copiesOf(ctx.allUnits, defId, 1);
  let score = 0;
  if (copies >= 2) score += 85;
  else if (copies === 1) score += 24;
  const twoStarCopies = copiesOf(ctx.allUnits, defId, 2);
  if (twoStarCopies >= 2) score += 120;
  else if (twoStarCopies === 1) score += 20;
  return score * ctx.profile.upgradeFocus;
}

function roleNeed(defId: string, ctx: UnitScoreCtx): number {
  const units = ctx.allUnits.length > 0 ? ctx.allUnits : ctx.player.board;
  const frontline = units.filter((u) => isFrontline(u.defId)).length;
  const backline = units.length - frontline;
  const def = getUnitDef(defId);
  const wantsFront = isFrontline(defId);
  if (units.length < 2) return 0;
  if (wantsFront && frontline < Math.max(1, Math.ceil(ctx.player.level / 3))) return 10;
  if (!wantsFront && backline < Math.max(1, Math.ceil(ctx.player.level / 3))) return 8;
  if (wantsFront && frontline > backline + 2) return -6;
  if (!wantsFront && backline > frontline + 3) return -6;
  return 0;
}

function unitValue(unit: OwnedUnit, ctx: UnitScoreCtx): number {
  let score = unitPower(unit);
  score += synergyContribution(unit.defId, ctx);
  score += upgradeContribution(unit.defId, ctx) * 0.35;
  score += roleNeed(unit.defId, ctx);
  if (ctx.player.level >= 7 && getUnitDef(unit.defId).cost === 1 && unit.star === 1 && copiesOf(ctx.allUnits, unit.defId, 1) < 2) {
    score -= 18;
  }
  return score;
}

function offerValue(defId: string, index: number, ctx: UnitScoreCtx): number {
  const def = getUnitDef(defId);
  let score = unitPower({ uid: `shop-${index}`, defId, star: 1, x: 0, y: 0 });
  score += synergyContribution(defId, ctx);
  score += upgradeContribution(defId, ctx);
  score += roleNeed(defId, ctx);

  if (ctx.mode === 'eco' && def.cost >= 4 && ctx.player.gold < 20) score -= 8;
  if (ctx.mode === 'all_in') score += def.cost * 1.5;
  if (ctx.round <= 3 && def.cost === 1) score += 8;
  if (ctx.player.level <= 4 && def.cost <= 2) score += 4;

  score += (Math.random() - 0.5) * ctx.profile.randomness;
  if (Math.random() < ctx.profile.mistakeChance) score -= 25 + Math.random() * 20;
  return score;
}

function shouldBuyXp(player: GamePlayer, round: number, mode: Mode, profile: BotProfile): boolean {
  if (player.level >= MAX_LEVEL) return false;
  if (player.gold < 4) return false;
  if (mode === 'all_in') return player.gold >= 4 && player.level < 7 && player.lives > 4;
  if (mode === 'roll') return profile.difficulty === 'hard' && player.gold >= 12 && player.level < 8;

  const nextLevelCost = 4;
  const after = player.gold - nextLevelCost;
  const threshold = interestThreshold(player.gold);
  if (profile.interestDiscipline > 0 && threshold > 0 && after < threshold && player.lives > 16) {
    // Allow breaking interest for key level timings on normal/hard.
    const keyTiming = (round <= 3 && player.level < 4) || (round <= 5 && player.level < 5) || (round <= 7 && player.level < 6);
    if (!(keyTiming && profile.levelAggression > 0.6 && player.lives > 20)) return false;
  }

  if (round <= 2) return player.level < 4 && player.gold >= 8;
  if (round <= 4) return player.level < 5 && player.gold >= 8;
  if (round <= 6) return player.level < 6 && player.gold >= 12;
  if (round <= 9) return player.level < 7 && player.gold >= 16 && profile.levelAggression >= 0.7;
  if (round <= 13) return player.level < 8 && player.gold >= 20 && profile.levelAggression >= 0.7;
  return player.level < 9 && player.gold >= 24 && profile.difficulty === 'hard';
}

function sellCandidates(player: GamePlayer, ctx: UnitScoreCtx, reserveSlots = 0): OwnedUnit[] {
  const bench = [...player.bench];
  const protectedUids = new Set<string>();

  for (const unit of bench) {
    const c1 = copiesOf(ctx.allUnits, unit.defId, 1);
    const c2 = copiesOf(ctx.allUnits, unit.defId, 2);
    if (unit.star === 1 && c1 >= 2) protectedUids.add(unit.uid);
    if (unit.star === 2 && c2 >= 2) protectedUids.add(unit.uid);
  }

  const sorted = bench
    .filter((u) => !protectedUids.has(u.uid))
    .sort((a, b) => unitValue(a, ctx) - unitValue(b, ctx));

  const need = Math.max(0, player.bench.length - (BENCH_SIZE - reserveSlots));
  if (need <= 0) return [];

  const out: OwnedUnit[] = [];
  for (const unit of sorted) {
    out.push(unit);
    if (out.length >= need) break;
  }
  return out;
}

function maybeSellJunk(player: GamePlayer, ctx: UnitScoreCtx, actions: BotAction[], sold: Set<string>): void {
  if (ctx.profile.difficulty === 'easy') return;
  if (ctx.mode === 'all_in') return;
  if (player.gold >= 20) return;

  const all = allUnitsOf(player).filter((u) => !sold.has(u.uid));
  for (const unit of all) {
    if (sold.has(unit.uid)) continue;
    const def = getUnitDef(unit.defId);
    const c1 = copiesOf(all, unit.defId, 1);
    const c2 = copiesOf(all, unit.defId, 2);
    const protectedPair = (unit.star === 1 && c1 >= 2) || (unit.star === 2 && c2 >= 2);
    if (protectedPair) continue;

    const weakLateOneCost = ctx.round >= 6 && def.cost === 1 && unit.star === 1 && c1 === 1;
    const weakBench = player.bench.some((b) => b.uid === unit.uid) && unitValue(unit, ctx) < 35 && ctx.round >= 5;
    const boardWeak = ctx.profile.sellWeakBoard && player.board.some((b) => b.uid === unit.uid) && unitValue(unit, ctx) < 30 && ctx.round >= 7;

    if ((weakLateOneCost || weakBench || boardWeak) && player.bench.length + player.board.length > player.level) {
      sold.add(unit.uid);
      actions.push({ kind: 'sell', uid: unit.uid });
      if (sold.size >= 2) break;
    }
  }
}

export function planBotEconomy(player: GamePlayer, round: number, difficulty: BotDifficulty = 'normal'): BotAction[] {
  const profile = profileFor(difficulty);
  const mode = chooseMode(player, round, profile);
  const actions: BotAction[] = [];
  let gold = player.gold;
  const sold = new Set<string>();

  const ctxBase: Omit<UnitScoreCtx, 'allUnits' | 'counts' | 'targetSynergies'> = { player, round, mode, profile };
  const initialUnits = allUnitsOf(player);
  const initialCtx: UnitScoreCtx = {
    ...ctxBase,
    allUnits: initialUnits,
    counts: unitCounts(initialUnits),
    targetSynergies: targetSynergies(player, profile),
  };

  maybeSellJunk(player, initialCtx, actions, sold);
  for (const uid of sold) {
    const unit = player.bench.find((u) => u.uid === uid) ?? player.board.find((u) => u.uid === uid);
    if (unit) gold += getUnitDef(unit.defId).cost * Math.pow(3, unit.star - 1);
  }

  let benchCount = player.bench.filter((u) => !sold.has(u.uid)).length;
  while (benchCount >= BENCH_SIZE) {
    const units = allUnitsOf(player).filter((u) => !sold.has(u.uid));
    const ctx: UnitScoreCtx = { ...ctxBase, allUnits: units, counts: unitCounts(units), targetSynergies: targetSynergies(player, profile) };
    const candidates = sellCandidates({ ...player, bench: player.bench.filter((u) => !sold.has(u.uid)) } as GamePlayer, ctx, 0);
    const weak = candidates[0];
    if (!weak) break;
    sold.add(weak.uid);
    actions.push({ kind: 'sell', uid: weak.uid });
    gold += getUnitDef(weak.defId).cost * Math.pow(3, weak.star - 1);
    benchCount -= 1;
    if (sold.size > 4) break;
  }

  // Level up before shopping when it makes sense.
  let xpBuys = 0;
  while (xpBuys < 3 && shouldBuyXp({ ...player, gold, level: Math.min(MAX_LEVEL, player.level + xpBuys) } as GamePlayer, round, mode, profile)) {
    actions.push({ kind: 'xp' });
    gold -= 4;
    xpBuys += 1;
  }

  const unitsAfterSells = allUnitsOf(player).filter((u) => !sold.has(u.uid));
  const shopCtx: UnitScoreCtx = {
    ...ctxBase,
    allUnits: unitsAfterSells,
    counts: unitCounts(unitsAfterSells),
    targetSynergies: targetSynergies(player, profile),
  };

  const offers = player.shop
    .map((defId, index) => (defId ? { defId, index, score: offerValue(defId, index, shopCtx) } : null))
    .filter((o): o is { defId: string; index: number; score: number } => Boolean(o))
    .sort((a, b) => b.score - a.score);

  let benchSlots = BENCH_SIZE - benchCount;
  let bought = 0;
  for (const offer of offers) {
    const def = getUnitDef(offer.defId);
    if (gold < def.cost) continue;
    const copies = copiesOf(unitsAfterSells, offer.defId, 1) + offers.filter((o, i) => i < offers.indexOf(offer) && o.defId === offer.defId).length;
    const willCombine = copies >= 2;
    if (benchSlots <= 0 && !willCombine) continue;

    // Interest discipline: don't break thresholds for mediocre buys unless all-in/roll.
    if (profile.interestDiscipline > 0 && mode !== 'all_in') {
      const threshold = interestThreshold(gold);
      const after = gold - def.cost;
      const mediocre = offer.score < 55;
      if (threshold > 0 && after < threshold && mediocre && player.lives > 14) continue;
    }

    // Easy bots sometimes skip good buys.
    if (profile.difficulty === 'easy' && Math.random() < 0.12 && offer.score < 75) continue;

    actions.push({ kind: 'buy', index: offer.index });
    gold -= def.cost;
    bought += 1;
    if (!willCombine) benchSlots -= 1;
  }

  const shouldReroll =
    (mode === 'all_in' && gold >= 2) ||
    (mode === 'roll' && gold >= 2 && (bought === 0 || player.bench.length >= BENCH_SIZE - 1)) ||
    (bought === 0 && gold >= (mode === 'eco' ? 8 : 4) && round >= 2 && Math.random() < 0.35 + profile.rerollAggression * 0.35);

  if (shouldReroll && gold >= 2) {
    actions.push({ kind: 'reroll' });
    gold -= 2;
  }

  // Hard bots may spend leftover gold on XP after shopping in late game.
  if (profile.difficulty === 'hard' && mode !== 'all_in' && gold >= 8 && player.level < MAX_LEVEL) {
    while (gold >= 8 && player.level < MAX_LEVEL && actions.filter((a) => a.kind === 'xp').length < 2) {
      actions.push({ kind: 'xp' });
      gold -= 4;
    }
  }

  return actions;
}

function desiredBoard(player: GamePlayer, profile: BotProfile): OwnedUnit[] {
  const ctx: UnitScoreCtx = {
    player,
    round: 0,
    mode: 'roll',
    profile,
    allUnits: allUnitsOf(player),
    counts: unitCounts(allUnitsOf(player)),
    targetSynergies: targetSynergies(player, profile),
  };
  const sorted = [...allUnitsOf(player)].sort((a, b) => unitValue(b, ctx) - unitValue(a, ctx));
  const cap = Math.max(0, Math.min(player.level, sorted.length));
  return sorted.slice(0, cap);
}

function cellScore(unit: OwnedUnit, cell: { x: number; y: number }, profile: BotProfile): number {
  const def = getUnitDef(unit.defId);
  const frontline = isFrontline(def.id);
  const centerDist = Math.abs(cell.x - 3.5);
  let score = 0;

  if (frontline) {
    score += cell.y === 4 ? 30 : cell.y === 5 ? 20 : -20;
    score += (4 - centerDist) * 2;
    if (def.range > 1) score += cell.y === 5 ? 6 : 0; // short-range bruisers
  } else {
    score += cell.y === 7 ? 30 : cell.y === 6 ? 22 : -20;
    score += centerDist * 1.2; // safer corners/edges slightly preferred
  }

  // Protect valuable backline by keeping center back cells for tanks/support in hard mode.
  if (profile.difficulty === 'hard' && !frontline && (cell.x === 0 || cell.x === 7) && cell.y === 7) {
    score += 4;
  }

  return score;
}

function assignPositions(units: OwnedUnit[], profile: BotProfile): Map<string, { x: number; y: number }> {
  const cells: { x: number; y: number }[] = [];
  for (const y of [4, 5, 6, 7]) {
    for (const x of [0, 1, 2, 3, 4, 5, 6, 7]) cells.push({ x, y });
  }

  const result = new Map<string, { x: number; y: number }>();
  const remaining = [...units].sort((a, b) => {
    const af = isFrontline(a.defId) ? 1 : 0;
    const bf = isFrontline(b.defId) ? 1 : 0;
    if (af !== bf) return bf - af;
    return unitPower(b) - unitPower(a);
  });

  for (const unit of remaining) {
    let bestIdx = -1;
    let bestScore = -Infinity;
    for (let i = 0; i < cells.length; i++) {
      const score = cellScore(unit, cells[i], profile);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0) {
      const [cell] = cells.splice(bestIdx, 1);
      result.set(unit.uid, cell);
    }
  }
  return result;
}

function placeActionsSimple(player: GamePlayer, profile: BotProfile): BotAction[] {
  const actions: BotAction[] = [];
  const occupied = new Set(player.board.map((u) => `${u.x}:${u.y}`));
  const cells: { x: number; y: number }[] = [];
  const cols = [3, 4, 2, 5, 1, 6, 0, 7];
  for (const y of [4, 5, 6, 7]) for (const x of cols) if (!occupied.has(`${x}:${y}`)) cells.push({ x, y });

  const available = Math.max(0, player.level - player.board.length);
  const ctx: UnitScoreCtx = {
    player,
    round: 0,
    mode: 'roll',
    profile,
    allUnits: allUnitsOf(player),
    counts: unitCounts(allUnitsOf(player)),
    targetSynergies: targetSynergies(player, profile),
  };
  const candidates = [...player.bench].sort((a, b) => unitValue(b, ctx) - unitValue(a, ctx)).slice(0, available);

  for (const unit of candidates) {
    let bestIdx = -1;
    let bestScore = -Infinity;
    for (let i = 0; i < cells.length; i++) {
      const score = cellScore(unit, cells[i], profile);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) break;
    const [cell] = cells.splice(bestIdx, 1);
    actions.push({ kind: 'place', uid: unit.uid, x: cell.x, y: cell.y });
  }
  return actions;
}

export function planBotPlacement(player: GamePlayer, difficulty: BotDifficulty = 'normal'): BotAction[] {
  const profile = profileFor(difficulty);
  if (!profile.boardRebuild) {
    return placeActionsSimple(player, profile);
  }

  const desired = desiredBoard(player, profile);
  const desiredIds = new Set(desired.map((u) => u.uid));
  const positions = assignPositions(desired, profile);
  const actions: BotAction[] = [];

  // 1) Move undesired board units to bench when possible.
  const benchSpace = () => {
    const benchUids = new Set(player.bench.map((u) => u.uid));
    // Account for actions we've planned: benching adds, placing from bench removes.
    for (const a of actions) {
      if (a.kind === 'bench') benchUids.add(a.uid);
      if (a.kind === 'place') benchUids.delete(a.uid);
    }
    return BENCH_SIZE - benchUids.size;
  };

  for (const unit of player.board) {
    if (desiredIds.has(unit.uid)) continue;
    if (benchSpace() <= 0) break;
    actions.push({ kind: 'bench', uid: unit.uid });
  }

  // 2) Ensure desired units are on board at their target positions.
  for (const unit of desired) {
    const pos = positions.get(unit.uid);
    if (!pos) continue;
    const onBoard = player.board.some((u) => u.uid === unit.uid) || actions.some((a) => a.kind === 'place' && a.uid === unit.uid);
    const alreadyThere = player.board.some((u) => u.uid === unit.uid && u.x === pos.x && u.y === pos.y);
    if (alreadyThere) continue;
    // Place/relocate. moveUnit handles swaps and board->board moves.
    actions.push({ kind: 'place', uid: unit.uid, x: pos.x, y: pos.y });
  }

  // 3) Optional light reposition pass: if not repositioning, filter to only bench->board placements.
  if (!profile.reposition) {
    return actions.filter((a) => a.kind === 'place' && player.bench.some((u) => u.uid === a.uid));
  }

  // Avoid duplicate place actions for same uid+cell and cap action count.
  const seen = new Set<string>();
  const deduped: BotAction[] = [];
  for (const action of actions) {
    const key =
      action.kind === 'place'
        ? `p:${action.uid}:${action.x}:${action.y}`
        : action.kind === 'bench'
          ? `b:${action.uid}`
          : `${action.kind}:${'uid' in action ? action.uid : ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(action);
    if (deduped.length >= 24) break;
  }
  return deduped;
}
