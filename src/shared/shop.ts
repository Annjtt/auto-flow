import type { BattleSideModifiers } from './types';
import { BUILTIN_MAP_META, type MapDoc } from './maps';

export type ShopCategoryId = 'tower' | 'maps' | 'bots' | 'frames' | 'streaks';
export type ShopCurrency = 'ash';

export interface ShopCategoryDef {
  id: ShopCategoryId;
  name: string;
  subtitle: string;
  icon: string;
}

export interface TowerUpgradeEffect {
  /** Additive max hearts at run start. */
  hearts?: number;
  /** Additive starting gold. */
  startGold?: number;
  /** Additive starting level. */
  startLevel?: number;
  /** Extra seconds in prep phase. */
  prepSeconds?: number;
  /** Extra gold after every cleared floor. */
  goldPerFloor?: number;
  /** Extra in-run XP after every cleared floor. */
  xpPerFloor?: number;
  /** Player board combat modifiers. */
  modifiers?: BattleSideModifiers;
}

export interface ShopItemDef {
  id: string;
  category: ShopCategoryId;
  name: string;
  description: string;
  /** Short label shown on card art. */
  art: string;
  tone: string;
  price: number;
  currency: ShopCurrency;
  /** For non-upgrade items: single purchase. For upgrades: max level. */
  maxLevel: number;
  /** Tower upgrade effect per level (upgrades only). */
  upgrade?: TowerUpgradeEffect;
  /** Optional badge like "NEW" / "HIT". */
  tag?: string;
  /** Item is visible but not purchasable yet. */
  comingSoon?: boolean;
  /** Map id to equip when this map item is selected. */
  mapId?: string;
  /** Profile frame visual id. */
  frameId?: string;
  /** Win streak effect id. */
  streakId?: string;
  /** Bot cosmetic id. */
  botId?: string;
}

export const SHOP_CATEGORIES: ShopCategoryDef[] = [
  { id: 'tower', name: 'Башня', subtitle: 'Улучшения и усиления для забегов', icon: '♜' },
  { id: 'maps', name: 'Карты', subtitle: 'Арены и доски для боёв', icon: '⌘' },
  { id: 'bots', name: 'Боты', subtitle: 'Компаньоны и стили противников', icon: '⚙' },
  { id: 'frames', name: 'Рамки', subtitle: 'Рамки профиля и аватара', icon: '◈' },
  { id: 'streaks', name: 'Серии побед', subtitle: 'Эффекты победной серии', icon: '✦' },
];

export const SHOP_ITEMS: ShopItemDef[] = [
  // ---------- Tower upgrades ----------
  {
    id: 'tu_heart',
    category: 'tower',
    name: 'Запасное сердце',
    description: 'Начинайте забег с дополнительным сердцем. Спасает от фатальной ошибки.',
    art: '♥',
    tone: '#ff7a8c',
    price: 120,
    currency: 'ash',
    maxLevel: 2,
    upgrade: { hearts: 1 },
    tag: 'HIT',
  },
  {
    id: 'tu_gold',
    category: 'tower',
    name: 'Казна башни',
    description: '+2 стартового золота за уровень. Быстрее собирайте первый отряд.',
    art: '◉',
    tone: '#f6dfa4',
    price: 60,
    currency: 'ash',
    maxLevel: 3,
    upgrade: { startGold: 2 },
  },
  {
    id: 'tu_prep',
    category: 'tower',
    name: 'Песочные часы',
    description: '+5 секунд подготовки за уровень. Больше времени на расстановку.',
    art: '⧗',
    tone: '#8fb7ff',
    price: 50,
    currency: 'ash',
    maxLevel: 3,
    upgrade: { prepSeconds: 5 },
  },
  {
    id: 'tu_income',
    category: 'tower',
    name: 'Ростовщик',
    description: '+1 золото после каждого пройденного этажа за уровень.',
    art: '⬡',
    tone: '#e3b964',
    price: 75,
    currency: 'ash',
    maxLevel: 3,
    upgrade: { goldPerFloor: 1 },
  },
  {
    id: 'tu_xp',
    category: 'tower',
    name: 'Древний том',
    description: '+1 опыт отряда после каждого пройденного этажа за уровень.',
    art: '▤',
    tone: '#93a1b3',
    price: 70,
    currency: 'ash',
    maxLevel: 3,
    upgrade: { xpPerFloor: 1 },
  },
  {
    id: 'tu_hp',
    category: 'tower',
    name: 'Каменная кровь',
    description: '+4% здоровья всем бойцам за уровень на весь забег.',
    art: '⛨',
    tone: '#7fda9c',
    price: 80,
    currency: 'ash',
    maxLevel: 5,
    upgrade: { modifiers: { hpMult: 1.04 } },
  },
  {
    id: 'tu_atk',
    category: 'tower',
    name: 'Кузня ярости',
    description: '+4% атаки всем бойцам за уровень на весь забег.',
    art: '⚔',
    tone: '#f0a35e',
    price: 80,
    currency: 'ash',
    maxLevel: 5,
    upgrade: { modifiers: { attackMult: 1.04 } },
  },
  {
    id: 'tu_armor',
    category: 'tower',
    name: 'Руны стали',
    description: '+2 брони всем бойцам за уровень на весь забег.',
    art: '◫',
    tone: '#b0c4de',
    price: 90,
    currency: 'ash',
    maxLevel: 3,
    upgrade: { modifiers: { armorAdd: 2 } },
  },


  // ---------- Bots ----------
  {
    id: 'bot_knight',
    category: 'bots',
    name: 'Сэр Болт',
    description: 'Бот-компаньон с рыцарским стилем. Будет появляться в ваших матчах.',
    art: '♞',
    tone: '#e3b964',
    price: 90,
    currency: 'ash',
    maxLevel: 1,
    botId: 'knight',
  },
  {
    id: 'bot_ghost',
    category: 'bots',
    name: 'Пепельный Шёпот',
    description: 'Холодный и тихий бот. Любит поздние победы.',
    art: '☾',
    tone: '#93a1b3',
    price: 110,
    currency: 'ash',
    maxLevel: 1,
    botId: 'ghost',
  },
  {
    id: 'bot_forge',
    category: 'bots',
    name: 'Кузнец Искр',
    description: 'Громкий механический компаньон из кузни.',
    art: '⚙',
    tone: '#f0a35e',
    price: 140,
    currency: 'ash',
    maxLevel: 1,
    botId: 'forge',
    tag: 'NEW',
  },

  // ---------- Frames ----------
  {
    id: 'frame_ember',
    category: 'frames',
    name: 'Угольная рамка',
    description: 'Тёплая рамка с угольным свечением вокруг аватара.',
    art: '◌',
    tone: '#ff9a5a',
    price: 70,
    currency: 'ash',
    maxLevel: 1,
    frameId: 'ember',
  },
  {
    id: 'frame_gold',
    category: 'frames',
    name: 'Золотая рамка',
    description: 'Классическая золотая рамка для профиля.',
    art: '◈',
    tone: '#f6dfa4',
    price: 100,
    currency: 'ash',
    maxLevel: 1,
    frameId: 'gold',
  },
  {
    id: 'frame_void',
    category: 'frames',
    name: 'Рамка пустоты',
    description: 'Фиолетовый контур с тихим свечением.',
    art: '◎',
    tone: '#a98bf5',
    price: 130,
    currency: 'ash',
    maxLevel: 1,
    frameId: 'void',
    tag: 'NEW',
  },
  {
    id: 'frame_jade',
    category: 'frames',
    name: 'Нефритовая рамка',
    description: 'Зелёный нефритовый контур, спокойный и редкий.',
    art: '❖',
    tone: '#7fda9c',
    price: 130,
    currency: 'ash',
    maxLevel: 1,
    frameId: 'jade',
  },

  // ---------- Win streak effects ----------
  {
    id: 'streak_flame',
    category: 'streaks',
    name: 'Пламя серии',
    description: 'Огненный эффект при серии побед в HUD.',
    art: '▲',
    tone: '#ff7a5a',
    price: 90,
    currency: 'ash',
    maxLevel: 1,
    streakId: 'flame',
  },
  {
    id: 'streak_lightning',
    category: 'streaks',
    name: 'Грозовая серия',
    description: 'Электрические искры вокруг индикатора серии.',
    art: '↯',
    tone: '#8fb7ff',
    price: 110,
    currency: 'ash',
    maxLevel: 1,
    streakId: 'lightning',
  },
  {
    id: 'streak_shadow',
    category: 'streaks',
    name: 'Тень победителя',
    description: 'Тёмный дымный эффект для длинной серии.',
    art: '◐',
    tone: '#93a1b3',
    price: 140,
    currency: 'ash',
    maxLevel: 1,
    streakId: 'shadow',
    tag: 'NEW',
  },
];

export const SHOP_ITEM_BY_ID = new Map(SHOP_ITEMS.map((item) => [item.id, item]));
const DYNAMIC_SHOP_ITEMS = new Map<string, ShopItemDef>();

export function setDynamicShopItems(items: ShopItemDef[]): void {
  DYNAMIC_SHOP_ITEMS.clear();
  for (const item of items) DYNAMIC_SHOP_ITEMS.set(item.id, item);
}

export function getShopItem(id: string): ShopItemDef | undefined {
  return SHOP_ITEM_BY_ID.get(id) ?? DYNAMIC_SHOP_ITEMS.get(id);
}

export function shopItemsByCategory(category: ShopCategoryId): ShopItemDef[] {
  if (category === 'maps') return [...DYNAMIC_SHOP_ITEMS.values()].filter((item) => item.category === 'maps');
  return SHOP_ITEMS.filter((item) => item.category === category);
}

export function buildMapShopItems(customMaps: MapDoc[], options?: { allFree?: boolean }): ShopItemDef[] {
  const allFree = options?.allFree === true;
  const builtin: ShopItemDef[] = BUILTIN_MAP_META.map((meta, index) => ({
    id: `map_${meta.id}`,
    category: 'maps' as const,
    name: meta.name,
    description: `${meta.subtitle}. Встроенная арена After Chess.`,
    art: index === 0 ? '♜' : index === 1 ? '✦' : index === 2 ? '◌' : '♣',
    tone: meta.glow,
    price: 0, // maps free for now
    currency: 'ash' as const,
    maxLevel: 1,
    mapId: meta.id,
    tag: meta.id === 'jaddy' ? 'БАЗА' : undefined,
  }));

  const publishedCustom: ShopItemDef[] = customMaps
    .filter((doc) => doc.published === true)
    .map((doc) => ({
      id: `map_${doc.id}`,
      category: 'maps' as const,
      name: doc.name,
      description: doc.subtitle || 'Пользовательская карта из Map Lab.',
      art: '▣',
      tone: doc.theme?.accent || '#e3b964',
      price: allFree ? 0 : Math.max(0, Math.floor(doc.price ?? 0)),
      currency: 'ash' as const,
      maxLevel: 1,
      mapId: doc.id,
      tag: 'CUSTOM',
    }));

  return [...builtin, ...publishedCustom];
}

export function towerUpgradePrice(item: ShopItemDef, currentLevel: number): number {
  if (item.maxLevel <= 1) return item.price;
  return Math.round(item.price * (1 + currentLevel * 0.6));
}

export function totalTowerUpgradeLevels(upgrades: Record<string, number> | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  if (!upgrades) return out;
  for (const item of SHOP_ITEMS) {
    if (item.category !== 'tower' || !item.upgrade) continue;
    const lvl = Math.max(0, Math.min(item.maxLevel, Math.floor(upgrades[item.id] ?? 0)));
    if (lvl > 0) out[item.id] = lvl;
  }
  return out;
}

export function applyTowerUpgrades(base: {
  hearts: number;
  maxHearts: number;
  startGold: number;
  startLevel: number;
  prepSeconds: number;
  goldPerFloor: number;
  xpPerFloor: number;
  modifiers: BattleSideModifiers;
}, upgrades: Record<string, number> | undefined): typeof base {
  const levels = totalTowerUpgradeLevels(upgrades);
  const out = {
    ...base,
    modifiers: { ...base.modifiers },
  };
  for (const [id, lvl] of Object.entries(levels)) {
    const item = SHOP_ITEM_BY_ID.get(id);
    const effect = item?.upgrade;
    if (!effect || lvl <= 0) continue;
    out.hearts += (effect.hearts ?? 0) * lvl;
    out.maxHearts += (effect.hearts ?? 0) * lvl;
    out.startGold += (effect.startGold ?? 0) * lvl;
    out.startLevel += (effect.startLevel ?? 0) * lvl;
    out.prepSeconds += (effect.prepSeconds ?? 0) * lvl;
    out.goldPerFloor += (effect.goldPerFloor ?? 0) * lvl;
    out.xpPerFloor += (effect.xpPerFloor ?? 0) * lvl;
    const mod = effect.modifiers;
    if (mod?.hpMult) out.modifiers.hpMult = (out.modifiers.hpMult ?? 1) * Math.pow(mod.hpMult, lvl);
    if (mod?.attackMult) out.modifiers.attackMult = (out.modifiers.attackMult ?? 1) * Math.pow(mod.attackMult, lvl);
    if (mod?.attackSpeedMult) out.modifiers.attackSpeedMult = (out.modifiers.attackSpeedMult ?? 1) * Math.pow(mod.attackSpeedMult, lvl);
    if (mod?.spellPowerMult) out.modifiers.spellPowerMult = (out.modifiers.spellPowerMult ?? 1) * Math.pow(mod.spellPowerMult, lvl);
    if (mod?.armorAdd) out.modifiers.armorAdd = (out.modifiers.armorAdd ?? 0) + mod.armorAdd * lvl;
    if (mod?.lifestealAdd) out.modifiers.lifestealAdd = (out.modifiers.lifestealAdd ?? 0) + mod.lifestealAdd * lvl;
    if (mod?.dodgeAdd) out.modifiers.dodgeAdd = (out.modifiers.dodgeAdd ?? 0) + mod.dodgeAdd * lvl;
    if (mod?.critChanceAdd) out.modifiers.critChanceAdd = (out.modifiers.critChanceAdd ?? 0) + mod.critChanceAdd * lvl;
  }
  return out;
}

export function describeTowerUpgradeEffect(item: ShopItemDef, level: number): string {
  const e = item.upgrade;
  if (!e || level <= 0) return item.description;
  const parts: string[] = [];
  if (e.hearts) parts.push(`+${e.hearts * level} сердце`);
  if (e.startGold) parts.push(`+${e.startGold * level} старт. золота`);
  if (e.startLevel) parts.push(`+${e.startLevel * level} старт. ур.`);
  if (e.prepSeconds) parts.push(`+${e.prepSeconds * level}с подготовки`);
  if (e.goldPerFloor) parts.push(`+${e.goldPerFloor * level} золота/этаж`);
  if (e.xpPerFloor) parts.push(`+${e.xpPerFloor * level} XP отряда/этаж`);
  const m = e.modifiers;
  if (m?.hpMult) parts.push(`+${Math.round((Math.pow(m.hpMult, level) - 1) * 100)}% HP`);
  if (m?.attackMult) parts.push(`+${Math.round((Math.pow(m.attackMult, level) - 1) * 100)}% атаки`);
  if (m?.armorAdd) parts.push(`+${m.armorAdd * level} брони`);
  return parts.join(' · ') || item.description;
}
