/**
 * Shared bot roster.
 *
 * Base bots are always part of the random matchmaking pool. Premium bots are
 * sold in the shop and are mixed into the pool only after purchase.
 */
export interface BotDef {
  id: string;
  name: string;
  /** File name in public/img/bot/webp/<portrait>.webp. */
  portrait: string;
  premium: boolean;
}

export const BOT_ROSTER: readonly BotDef[] = [
  // Base bots (always available).
  { id: 'morn', name: 'Морн', portrait: 'Morn', premium: false },
  { id: 'xyl', name: 'Ксил', portrait: 'Xyl', premium: false },
  { id: 'rusty', name: 'Ржавый', portrait: 'Rusty', premium: false },
  { id: 'ignis', name: 'Игнис', portrait: 'Ignis', premium: false },
  { id: 'selena', name: 'Селена', portrait: 'Selena', premium: false },
  { id: 'thunder', name: 'Гром', portrait: 'Thunder', premium: false },
  { id: 'vex', name: 'Векс', portrait: 'Vex', premium: false },
  { id: 'shadow', name: 'Тень', portrait: 'Shadow', premium: false },

  // Premium bots (unlocked in the shop).
  { id: 'ugolyok', name: 'Уголёк', portrait: 'Ugolyok', premium: true },
  { id: 'mira', name: 'Мира', portrait: 'Mira', premium: true },
  { id: 'klyk', name: 'Клык', portrait: 'Klyk', premium: true },
  { id: 'cyrus', name: 'Сайрус', portrait: 'Cyrus', premium: true },
  { id: 'pepel', name: 'Пепел', portrait: 'Pepel', premium: true },
  { id: 'nox', name: 'Нокс', portrait: 'Nox', premium: true },
  { id: 'tern', name: 'Терн', portrait: 'Tern', premium: true },
  { id: 'astra', name: 'Астра', portrait: 'Astra', premium: true },
];

export const BOT_BY_ID = new Map(BOT_ROSTER.map((bot) => [bot.id, bot]));

export const BASE_BOT_NAMES: readonly string[] = BOT_ROSTER.filter((bot) => !bot.premium).map((bot) => bot.name);

export function getBotById(id: string): BotDef | undefined {
  return BOT_BY_ID.get(id);
}

export function portraitForBotName(name: string): string | null {
  const bot = BOT_ROSTER.find((entry) => entry.name === name);
  return bot ? `/img/bot/webp/${bot.portrait}.webp` : null;
}

/** Accepts only known premium bot ids, removing duplicates and junk values. */
export function sanitizeOwnedBotIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const value of raw) {
    if (typeof value !== 'string') continue;
    const bot = BOT_BY_ID.get(value);
    if (!bot || !bot.premium || seen.has(bot.id)) continue;
    seen.add(bot.id);
    out.push(bot.id);
  }
  return out;
}
