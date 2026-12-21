import {
  SHOP_ITEMS,
  getShopItem,
  shopItemsByCategory,
  towerUpgradePrice,
  type ShopCategoryId,
  type ShopItemDef,
} from '../shared/shop';
import { loadTowerMeta, saveTowerMeta } from './tower';

export const META_KEY = 'afterchess.meta';
export const CRYSTALS_KEY = 'afterchess.crystals';

export interface MetaState {
  owned: Record<string, number>; // itemId -> level/count (1 for non-upgrades)
  equipped: Partial<Record<ShopCategoryId, string>>;
}

function loadCrystals(): number {
  try {
    const raw = JSON.parse(localStorage.getItem(CRYSTALS_KEY) ?? '0');
    return typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
  } catch {
    return 0;
  }
}

function saveCrystals(value: number): void {
  localStorage.setItem(CRYSTALS_KEY, JSON.stringify(Math.max(0, Math.floor(value))));
}

function defaults(): MetaState {
  return {
    owned: { map_jaddy: 1 },
    equipped: { maps: 'map_jaddy' },
  };
}

function sanitizeOwned(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return { ...defaults().owned };
  const out: Record<string, number> = { ...defaults().owned };
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    const item = getShopItem(id);
    if (!item) continue;
    const lvl = typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : 0;
    if (lvl <= 0) continue;
    out[id] = Math.max(1, Math.min(item.maxLevel, lvl));
  }
  // Ensure default map always owned
  out['map_jaddy'] = Math.max(1, out['map_jaddy'] ?? 1);
  return out;
}

function sanitizeEquipped(raw: unknown, owned: Record<string, number>): Partial<Record<ShopCategoryId, string>> {
  const base = defaults().equipped;
  if (!raw || typeof raw !== 'object') return base;
  const data = raw as Partial<Record<ShopCategoryId, unknown>>;
  const out: Partial<Record<ShopCategoryId, string>> = { ...base };
  (['tower', 'maps', 'bots', 'frames', 'streaks'] as ShopCategoryId[]).forEach((cat) => {
    const id = data[cat];
    if (typeof id !== 'string') return;
    const item = getShopItem(id);
    if (!item || item.category !== cat) return;
    if (!owned[id]) return;
    out[cat] = id;
  });
  if (!out.maps || !owned[out.maps]) out.maps = 'map_jaddy';
  return out;
}

export function loadMeta(): MetaState {
  let raw: unknown = null;
  try {
    raw = JSON.parse(localStorage.getItem(META_KEY) ?? 'null');
  } catch {
    raw = null;
  }
  if (!raw || typeof raw !== 'object') return defaults();
  const owned = sanitizeOwned((raw as MetaState).owned);
  const equipped = sanitizeEquipped((raw as MetaState).equipped, owned);
  return { owned, equipped };
}

export function saveMeta(state: MetaState): void {
  localStorage.setItem(META_KEY, JSON.stringify(state));
}

// --- Ash (tower currency) ---

export function getAsh(): number {
  return loadTowerMeta().tokens;
}

export function spendAsh(amount: number): boolean {
  const cost = Math.max(0, Math.floor(amount));
  const tower = loadTowerMeta();
  if (tower.tokens < cost) return false;
  tower.tokens -= cost;
  saveTowerMeta(tower);
  return true;
}

export function addAsh(amount: number): void {
  const gain = Math.max(0, Math.floor(amount));
  if (gain <= 0) return;
  const tower = loadTowerMeta();
  tower.tokens += gain;
  saveTowerMeta(tower);
}

// --- Crystals (cosmetics / maps currency) ---

export function getCrystals(): number {
  return loadCrystals();
}

export function spendCrystals(amount: number): boolean {
  const cost = Math.max(0, Math.floor(amount));
  const have = loadCrystals();
  if (have < cost) return false;
  saveCrystals(have - cost);
  return true;
}

export function addCrystals(amount: number): number {
  const gain = Math.max(0, Math.floor(amount));
  if (gain <= 0) return loadCrystals();
  const next = loadCrystals() + gain;
  saveCrystals(next);
  return next;
}

export function getCurrency(currency: 'ash' | 'crystals'): number {
  return currency === 'crystals' ? getCrystals() : getAsh();
}

function spendCurrency(currency: 'ash' | 'crystals', amount: number): boolean {
  return currency === 'crystals' ? spendCrystals(amount) : spendAsh(amount);
}

export function currencyName(currency: 'ash' | 'crystals'): string {
  return currency === 'crystals' ? 'кристаллов' : 'пепла';
}

export function currencyGlyph(currency: 'ash' | 'crystals'): string {
  return currency === 'crystals' ? '◆' : '◈';
}

export function ownedLevel(state: MetaState, itemId: string): number {
  return Math.max(0, Math.floor(state.owned[itemId] ?? 0));
}

export function isOwned(state: MetaState, itemId: string): boolean {
  return ownedLevel(state, itemId) > 0;
}

export function isEquipped(state: MetaState, itemId: string): boolean {
  const item = getShopItem(itemId);
  if (!item) return false;
  return state.equipped[item.category] === itemId;
}

export function canBuy(state: MetaState, item: ShopItemDef): { ok: boolean; reason?: string; price: number } {
  if (item.comingSoon) return { ok: false, reason: 'Скоро', price: item.price };
  const lvl = ownedLevel(state, item.id);
  if (lvl >= item.maxLevel) return { ok: false, reason: 'Максимум', price: 0 };
  const price = item.category === 'tower' ? towerUpgradePrice(item, lvl) : item.price;
  if (getCurrency(item.currency) < price) {
    return { ok: false, reason: `Не хватает ${currencyName(item.currency)}`, price };
  }
  return { ok: true, price };
}

export function buyItem(itemId: string): { ok: boolean; reason?: string; state: MetaState } {
  const state = loadMeta();
  const item = getShopItem(itemId);
  if (!item) return { ok: false, reason: 'Предмет не найден', state };
  const check = canBuy(state, item);
  if (!check.ok) return { ok: false, reason: check.reason, state };
  if (!spendCurrency(item.currency, check.price)) {
    return { ok: false, reason: `Не хватает ${currencyName(item.currency)}`, state };
  }
  const lvl = ownedLevel(state, item.id);
  state.owned[item.id] = Math.min(item.maxLevel, lvl + 1);
  // Auto-equip first purchase for equippable categories
  if (item.category !== 'tower' && lvl === 0) {
    state.equipped[item.category] = item.id;
  }
  saveMeta(state);
  return { ok: true, state };
}

export function equipItem(itemId: string): { ok: boolean; reason?: string; state: MetaState } {
  const state = loadMeta();
  const item = getShopItem(itemId);
  if (!item) return { ok: false, reason: 'Предмет не найден', state };
  if (item.category === 'tower') return { ok: false, reason: 'Улучшения активны всегда', state };
  if (!isOwned(state, itemId)) return { ok: false, reason: 'Сначала купите предмет', state };
  state.equipped[item.category] = itemId;
  saveMeta(state);
  return { ok: true, state };
}

export function getTowerUpgrades(): Record<string, number> {
  const state = loadMeta();
  const out: Record<string, number> = {};
  for (const item of shopItemsByCategory('tower')) {
    const lvl = ownedLevel(state, item.id);
    if (lvl > 0) out[item.id] = lvl;
  }
  return out;
}

export function towerUpgradeRefund(state: MetaState = loadMeta()): number {
  let total = 0;
  for (const item of shopItemsByCategory('tower')) {
    const lvl = ownedLevel(state, item.id);
    for (let i = 0; i < lvl; i++) total += towerUpgradePrice(item, i);
  }
  return Math.max(0, Math.floor(total));
}

export function resetTowerUpgrades(): { ok: boolean; refunded: number; state: MetaState } {
  const state = loadMeta();
  const refunded = towerUpgradeRefund(state);
  if (refunded <= 0) return { ok: false, refunded: 0, state };

  for (const item of shopItemsByCategory('tower')) {
    if (state.owned[item.id]) delete state.owned[item.id];
  }

  // Refund is calculated from the same price formula used for purchases.
  addAsh(refunded);
  saveMeta(state);
  return { ok: true, refunded, state: loadMeta() };
}

export function getEquipped(category: ShopCategoryId): ShopItemDef | null {
  const state = loadMeta();
  const id = state.equipped[category];
  if (!id) return null;
  const item = getShopItem(id);
  return item && isOwned(state, id) ? item : null;
}

export function equippedMapId(): string | null {
  return getEquipped('maps')?.mapId ?? null;
}

export function equippedFrameId(): string | null {
  return getEquipped('frames')?.frameId ?? null;
}

export function equippedStreakId(): string | null {
  return getEquipped('streaks')?.streakId ?? null;
}

/** Premium bot ids unlocked in the shop, sent to the server for matchmaking. */
export function ownedBotIds(): string[] {
  const state = loadMeta();
  const ids: string[] = [];
  for (const item of shopItemsByCategory('bots')) {
    if (item.botId && isOwned(state, item.id)) ids.push(item.botId);
  }
  return ids;
}

export function ensureDefaultOwnership(): MetaState {
  const state = loadMeta();
  let changed = false;
  if (!state.owned['map_jaddy']) { state.owned['map_jaddy'] = 1; changed = true; }
  if (!state.equipped.maps || !state.owned[state.equipped.maps]) { state.equipped.maps = 'map_jaddy'; changed = true; }
  // Give owned for free items (static + dynamic maps)
  for (const item of [...SHOP_ITEMS, ...shopItemsByCategory('maps')]) {
    if (item.price === 0 && !item.comingSoon && !state.owned[item.id]) {
      state.owned[item.id] = 1;
      changed = true;
    }
  }
  if (changed) saveMeta(state);
  return state;
}
