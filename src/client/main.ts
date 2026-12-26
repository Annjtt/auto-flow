import { getUnitDef } from '../shared/content';
import * as Sound from './sound.js';
import * as UnitSound from './unitSound.js';
import {
  BENCH_SIZE,
  CLASS_NAMES,
  MAX_LEVEL,
  PLAYER_ROWS,
  RACE_NAMES,
  SHOP_ODDS,
  STAR_MULTIPLIER,
  XP_BUY_AMOUNT,
  XP_BUY_COST,
  type BattleSnapshot,
  type LobbySettings,
  type MatchStats,
  type RoomView,
  type SelfView,
  type ServerMessage,
  type UnitDef,
  type UnitView,
} from '../shared/types';
import { Net } from './net';
import { MusicManager, type MusicContext } from './music';
import { traitIcon, traitLabel } from './icons';
import { LeaderSparks } from './leaderSparks';
import {
  FRAME_AURAS,
  applyAvatarFrame,
  drawFrameAuraShape,
  getEquippedFrame,
  getEquippedStreakEffect,
  mountFrameAuras,
  normalizeFrameId,
  normalizeStreakEffectId,
  syncLocalAvatarFrames,
  type FrameAuraConfig,
  type Rgb,
} from './cosmetics';
import { ArenaScene, type FloatTextKind, type MapId } from './scene';
import { ShopPreview } from './shopPreview';
import { loadTuningFromServer } from './tuningRuntime';
import { BUILTIN_MAP_META, mapAccent } from '../shared/maps';
import { getBotById, portraitForBotName } from '../shared/bots';
import { getCustomMap, getCustomMaps, loadMapsFromServer } from './mapRuntime';
import { MenuBackdrop } from './menuBackdrop';
import {
  awardTowerRun,
  loadTowerMeta,
  towerDailyAshLeft,
  towerDailyMainAvailable,
  towerDailyXpLeft,
  towerModeBest,
  towerModeClears,
  TOWER_DAILY_XP_CAP,
} from './tower';
import {
  TOWER_MODES,
  TOWER_RELIC_EVERY,
  isFixedTowerMode,
  normalizeTowerMode,
  towerModeConfig,
  towerTitle,
  type TowerMode,
  type TowerModeDef,
  type TowerRelicView,
  type TowerRunSummary,
  type TowerView,
} from '../shared/tower';
import {
  SHOP_CATEGORIES,
  buildMapShopItems,
  describeTowerUpgradeEffect,
  getShopItem,
  setDynamicShopItems,
  shopItemsByCategory,
  towerUpgradePrice,
  type ShopCategoryId,
  type ShopItemDef,
} from '../shared/shop';
import {
  addAsh,
  addCrystals,
  buyItem,
  currencyGlyph,
  ensureDefaultOwnership,
  equipItem,
  equippedMapId,
  getAsh,
  getCrystals,
  getCurrency,
  getTowerUpgrades,
  isEquipped,
  loadMeta,
  ownedBotIds,
  ownedLevel,
  resetTowerUpgrades,
  towerUpgradeRefund,
} from './meta';

// Временный переключатель наборного шрифта: ?font=onest|golos|inter|rubik|nunito|manrope
// (после выбора шрифта эту строку и пресеты в style.css можно оставить только для одного)
const bodyFontParam = new URLSearchParams(location.search).get('font');
if (bodyFontParam) document.body.dataset.bodyFont = bodyFontParam;

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element as T;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stars(count: number): string {
  return '★'.repeat(Math.max(0, count));
}

function livesWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'жизнь';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'жизни';
  return 'жизней';
}

function formatNumber(value: number): string {
  return String(Math.round(value));
}

interface MapOption {
  id: MapId;
  name: string;
  subtitle: string;
  light: string;
  dark: string;
  glow: string;
}

const MAP_OPTIONS: MapOption[] = BUILTIN_MAP_META.map((entry) => ({
  id: entry.id,
  name: entry.name,
  subtitle: entry.subtitle,
  light: entry.light,
  dark: entry.dark,
  glow: entry.glow,
}));

function syncMapShopItems(): void {
  // "Карты пока все будут бесплатными" — цена хранится в Map Lab и будет включена позже.
  setDynamicShopItems(buildMapShopItems(getCustomMaps(), { allFree: true }));
  ensureDefaultOwnership();
}

function mergeCustomMapOptions(): void {
  for (let index = MAP_OPTIONS.length - 1; index >= 0; index--) {
    if (!BUILTIN_MAP_META.some((entry) => entry.id === MAP_OPTIONS[index].id)) MAP_OPTIONS.splice(index, 1);
  }
  for (const doc of getCustomMaps()) {
    if (doc.published !== true) continue;
    MAP_OPTIONS.push({
      id: doc.id,
      name: doc.name,
      subtitle: doc.subtitle,
      light: doc.theme.tiles.playerLight,
      dark: doc.theme.tiles.playerDark,
      glow: doc.theme.accent,
    });
  }
  syncMapShopItems();
}

function loadMap(): MapId {
  const stored = localStorage.getItem('afterchess.map');
  return stored && MAP_OPTIONS.some((entry) => entry.id === stored) ? stored : 'jaddy';
}

function storedMapId(): string | null {
  return localStorage.getItem('afterchess.map');
}

function mapOption(id: MapId): MapOption {
  return MAP_OPTIONS.find((entry) => entry.id === id) ?? MAP_OPTIONS[0];
}

interface AvatarDef {
  id: string;
  glyph: string;
  tone: string;
}

const AVATARS: AvatarDef[] = [
  { id: 'knight', glyph: '♞', tone: '#e3b964' },
  { id: 'rook', glyph: '♜', tone: '#7fd7ff' },
  { id: 'spade', glyph: '♠', tone: '#b07cff' },
  { id: 'star', glyph: '✦', tone: '#7de09a' },
  { id: 'swords', glyph: '⚔', tone: '#ff8a5a' },
  { id: 'skull', glyph: '☠', tone: '#d9e2ec' },
  { id: 'crown', glyph: '♛', tone: '#f6dfa4' },
  { id: 'gear', glyph: '⚙', tone: '#8fb8e8' },
];

interface LocalProfile {
  name: string;
  avatar: string;
}

const PROFILE_KEY = 'afterchess.profile';

function migrateLegacyLocalStorage(): void {
  try {
    const toCopy: Array<[string, string]> = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('autoflow.')) continue;
      const next = `afterchess.${key.slice('autoflow.'.length)}`;
      if (localStorage.getItem(next) === null) toCopy.push([key, next]);
    }
    for (const [oldKey, newKey] of toCopy) {
      const value = localStorage.getItem(oldKey);
      if (value !== null) localStorage.setItem(newKey, value);
    }
  } catch {
    // Ignore storage access errors (private mode, quota, etc.).
  }
}

migrateLegacyLocalStorage();

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

interface GameSettings {
  music: boolean;
  musicVolume: number;
  uiSounds: boolean;
  uiVolume: number;
  hoverSounds: boolean;
  hoverVolume: number;
  unitSounds: boolean;
  unitVolume: number;
  cameraShake: boolean;
}

const GAME_SETTINGS_KEY = 'afterchess.settings';
const DEFAULT_GAME_SETTINGS: GameSettings = {
  music: true,
  musicVolume: 0.35,
  uiSounds: true,
  uiVolume: 0.8,
  hoverSounds: true,
  hoverVolume: 0.6,
  unitSounds: true,
  unitVolume: 0.8,
  cameraShake: true,
};

function clampVolume(value: unknown, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback;
}

function loadGameSettings(): GameSettings {
  const stored = readJson<Partial<GameSettings> | null>(GAME_SETTINGS_KEY, null);
  return {
    music: stored?.music ?? DEFAULT_GAME_SETTINGS.music,
    musicVolume: clampVolume(stored?.musicVolume, DEFAULT_GAME_SETTINGS.musicVolume),
    uiSounds: stored?.uiSounds ?? DEFAULT_GAME_SETTINGS.uiSounds,
    uiVolume: clampVolume(stored?.uiVolume, DEFAULT_GAME_SETTINGS.uiVolume),
    hoverSounds: stored?.hoverSounds ?? DEFAULT_GAME_SETTINGS.hoverSounds,
    hoverVolume: clampVolume(stored?.hoverVolume, DEFAULT_GAME_SETTINGS.hoverVolume),
    unitSounds: stored?.unitSounds ?? DEFAULT_GAME_SETTINGS.unitSounds,
    unitVolume: clampVolume(stored?.unitVolume, DEFAULT_GAME_SETTINGS.unitVolume),
    cameraShake: stored?.cameraShake ?? DEFAULT_GAME_SETTINGS.cameraShake,
  };
}

let gameSettings = loadGameSettings();

function saveGameSettings(): void {
  localStorage.setItem(GAME_SETTINGS_KEY, JSON.stringify(gameSettings));
}

function loadAccounts(): LocalProfile[] {
  const list = readJson<unknown>('afterchess.accounts', []);
  if (!Array.isArray(list)) return [];
  return list
    .filter((entry): entry is LocalProfile => Boolean(entry) && typeof entry === 'object')
    .map((entry) => ({
      name: String((entry as LocalProfile).name ?? '').slice(0, 18),
      avatar: String((entry as LocalProfile).avatar ?? AVATARS[0].id),
    }))
    .filter((entry) => entry.name.length > 0);
}

function saveAccounts(accounts: LocalProfile[]): void {
  localStorage.setItem('afterchess.accounts', JSON.stringify(accounts));
}

/** Active remembered profile, valid only while it still matches a saved account. */
function rememberedProfile(): LocalProfile | null {
  const raw = readJson<Partial<LocalProfile> | null>(PROFILE_KEY, null);
  if (!raw || typeof raw.name !== 'string' || typeof raw.avatar !== 'string') return null;
  const name = raw.name.trim().slice(0, 18);
  const avatar = raw.avatar;
  if (!name || !AVATARS.some((entry) => entry.id === avatar)) return null;
  return (
    loadAccounts().find(
      (account) => account.name.toLowerCase() === name.toLowerCase() && account.avatar === avatar,
    ) ?? null
  );
}

function storedAvatarId(): string {
  const profile = readJson<Partial<LocalProfile> | null>(PROFILE_KEY, null);
  const id = profile?.avatar ?? localStorage.getItem('afterchess.avatar') ?? AVATARS[0].id;
  return AVATARS.some((avatar) => avatar.id === id) ? id : AVATARS[0].id;
}

function avatarById(id: string): AvatarDef {
  return AVATARS.find((avatar) => avatar.id === id) ?? AVATARS[0];
}

function avatarStyle(id: string): string {
  return `--avatar-tone:${avatarById(id).tone}`;
}

const AVATAR_PHOTO_KEY = 'afterchess.avatarPhoto';
const AVATAR_PHOTO_SIZE = 256;

function storedAvatarPhoto(): string {
  const raw = localStorage.getItem(AVATAR_PHOTO_KEY);
  return raw && raw.startsWith('data:image/') ? raw : '';
}

function saveAvatarPhoto(dataUrl: string): void {
  if (!dataUrl) {
    localStorage.removeItem(AVATAR_PHOTO_KEY);
    return;
  }
  try {
    localStorage.setItem(AVATAR_PHOTO_KEY, dataUrl);
  } catch {
    toast('Не удалось сохранить фото: в хранилище нет места.', 'error');
  }
}

/** Center-crops the picked file into a square and shrinks it to the preset avatar size. */
function shrinkAvatarFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) return Promise.reject(new Error('not an image'));
  const url = URL.createObjectURL(file);
  const load = new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('broken image'));
    image.src = url;
  });
  return load
    .then((image) => {
      const side = Math.min(image.naturalWidth, image.naturalHeight);
      if (!side) throw new Error('empty image');
      const canvas = document.createElement('canvas');
      canvas.width = AVATAR_PHOTO_SIZE;
      canvas.height = AVATAR_PHOTO_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('no canvas');
      ctx.drawImage(
        image,
        (image.naturalWidth - side) / 2,
        (image.naturalHeight - side) / 2,
        side,
        side,
        0,
        0,
        AVATAR_PHOTO_SIZE,
        AVATAR_PHOTO_SIZE,
      );
      const webp = canvas.toDataURL('image/webp', 0.86);
      return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.9);
    })
    .finally(() => URL.revokeObjectURL(url));
}

let room: RoomView | null = null;
let battle: BattleSnapshot | null = null;
let selectedUid: string | null = null;
let lastRoomAt = 0;
let lastCountdownSecond = -1;
let gameOverShown = false;
let towerOverShown = false;
let relicModalKey = '';
let surrenderPending = false;
/** Set when the player asks for another tower run before the server confirms leaving. */
let pendingTowerRestart: TowerMode | null = null;
/** Set when the player wants to pick another tower mode after leaving a run. */
let pendingTowerModesModal = false;
type ScreenName = 'auth' | 'menu' | 'play' | 'map' | 'create' | 'lobby' | 'game';
let currentScreen: ScreenName = 'auth';
let createOrigin: ScreenName = 'menu';
let lastTooltipDef: string | null = null;
let lastTooltipPlayer: string | null = null;
let shopSig = '';
let benchSig = '';
let selectedSig = '';
let synergySig = '';
let playersSig = '';
let resultSig = '';
let phaseSig = '';
let oddsSig = '';
let currentMap: MapId = loadMap();
let shopOpen = false;
let matchLoading = false;
let loadTimer = 0;
let loadStartedAt = 0;

const playerNameInput = byId<HTMLInputElement>('playerName');
const codeInput = byId<HTMLInputElement>('codeInput');
const canvas = byId<HTMLCanvasElement>('renderCanvas');
const connectionBadge = byId('connection');
const lobbyList = byId('lobbyList');
const lobbyPlayers = byId('lobbyPlayers');
const lobbySettings = byId('lobbySettings');
const lobbyHint = byId('lobbyHint');
const readyBtn = byId<HTMLButtonElement>('readyBtn');
const startBtn = byId<HTMLButtonElement>('startBtn');
const shopCards = byId('shopCards');
const benchCards = byId('benchCards');
const selectedPanel = byId('selectedPanel');
const synergyPanel = byId('synergyPanel');
const playersPanel = byId('playersPanel');
const leaderSparks = new LeaderSparks();
const rulesBtn = byId<HTMLButtonElement>('rulesBtn');
const surrenderBtn = byId<HTMLButtonElement>('surrenderBtn');
const shopBar = byId('shopBar');
const shopFrame = document.querySelector('.shop-frame') as HTMLElement;
const benchBar = byId('benchBar');
const battleResult = byId('battleResult');
const phaseBanner = byId('phaseBanner');
const floatLayer = byId('floatLayer');
const tooltip = byId('tooltip');
const modalRoot = byId('modalRoot');
const spectatorBanner = byId('spectatorBanner');
const gameOver = byId('gameOver');
const gameOverTitle = byId('gameOverTitle');
const gameOverText = byId('gameOverText');
const gameOverEmblem = byId('gameOverEmblem');
const gameOverPlace = byId('gameOverPlace');
const gameOverKicker = byId('gameOverKicker');
const gameOverGrade = byId('gameOverGrade');
const gameOverGradeValue = byId('gameOverGradeValue');
const gameOverScore = byId('gameOverScore');
const gameOverSummary = byId('gameOverSummary');
const gameOverBadges = byId('gameOverBadges');
const gameOverMvp = byId('gameOverMvp');
const gameOverUnits = byId('gameOverUnits');
const gameOverUnitCount = byId('gameOverUnitCount');
const gameOverXp = byId('gameOverXp');
const mapGrid = byId('mapGrid');
const shopToggleBtn = byId<HTMLButtonElement>('shopToggleBtn');
const shopCloseBtn = byId<HTMLButtonElement>('shopCloseBtn');
const shopOdds = byId('shopOdds');
const shopLevel = byId('shopLevel');
const shopGold = byId('shopGold');
const hudUnitCount = byId('hudUnitCount');
const hudLevelCap = byId('hudLevelCap');
const hudOpponent = byId('hudOpponent');
const hudRoundKicker = byId('hudRoundKicker');
const hudXpText = byId('hudXpText');
const hudXpPreview = byId('hudXpPreview');
const xpBtn = byId<HTMLButtonElement>('xpBtn');
const xpMeter = document.querySelector('.chud-xp-meter') as HTMLElement;
let xpHover = false;
const hudPhaseCard = byId('hudPhaseCard');
const hudFocusRing = document.getElementById('hudFocusRing') as unknown as SVGCircleElement;
const lobbyBoardPreview = byId('lobbyBoardPreview');
const lobbyBoardName = byId('lobbyBoardName');
const playNameLabel = byId('playNameLabel');
const playMapName = byId('playMapName');
const playAvatarGlyph = byId('playAvatarGlyph');
const menuAvatarGlyph = byId('menuAvatarGlyph');
const menuAvatarIcon = byId<HTMLImageElement>('menuAvatarIcon');
const menuProfileBtn = byId<HTMLButtonElement>('menuProfileBtn');
const menuLevelValue = byId('menuLevelValue');
const menuPlayerName = byId('menuPlayerName');
const menuXpFill = byId('menuXpFill');
const menuAshValue = byId('menuAshValue');
const menuCrystalsValue = document.getElementById('menuCrystalsValue');
const playRankBadge = byId('playRankBadge');
const mapCurrentName = byId('mapCurrentName');
const menuMapName = byId('menuMapName');
const authNameInput = byId<HTMLInputElement>('authNameInput');
const authSubmit = byId<HTMLButtonElement>('authSubmit');
const authContinue = byId<HTMLButtonElement>('authContinue');
const authRankCard = byId('authRankCard');
const authMessage = byId('authMessage');
const menuCanvas = byId<HTMLCanvasElement>('menuCanvas');
let menuBackdrop: MenuBackdrop | null = null;

const matchLoader = byId('matchLoader');
const loadRoster = byId('loadRoster');
const loadCaption = byId('loadCaption');
const loadDifficulty = byId('loadDifficulty');
const loadBar = byId('loadBar');

const storedName = localStorage.getItem('afterchess.name') ?? '';
playerNameInput.value = storedName;
document.body.dataset.map = currentMap;

const net = new Net();
const scene = new ArenaScene(
  canvas,
  {
    onCellClick: (x, y) => {
      if (!room || room.phase !== 'prep' || !room.self?.alive) return;
      if (!selectedUid) return;
      uiSound('place');
      net.send({ type: 'move_unit', uid: selectedUid, to: { type: 'board', x, y } });
      selectedUid = null;
      refreshSelection();
    },
    onUnitClick: (uid) => {
      if (!room || room.phase !== 'prep' || !room.self?.alive) return;
      const self = room.self;
      if (selectedUid && selectedUid !== uid) {
        const target = self.board.find((unit) => unit.uid === uid);
        if (target) {
          uiSound('place');
          net.send({ type: 'move_unit', uid: selectedUid, to: { type: 'board', x: target.x, y: target.y } });
          selectedUid = null;
          refreshSelection();
          return;
        }
      }
      selectedUid = selectedUid === uid ? null : uid;
      uiSound('select');
      refreshSelection();
    },
    onFloatText: spawnFloatText,
  },
  currentMap,
);
const music = new MusicManager();
let musicUnlocked = false;

function musicTargetVolume(): number {
  return Math.min(1, Math.max(0, gameSettings.musicVolume));
}

function desiredMusicTrack(): MusicContext | null {
  if (!gameSettings.music) return null;
  if (currentScreen === 'game') {
    if (room?.tower) return 'tower';
    if (!room) return null;
    if (room.phase === 'combat') return 'battle';
    if (room.phase === 'finished') return null;
    return 'planning';
  }
  if (
    currentScreen === 'menu' ||
    currentScreen === 'auth' ||
    currentScreen === 'play' ||
    currentScreen === 'map' ||
    currentScreen === 'create' ||
    currentScreen === 'lobby'
  ) {
    return 'menu';
  }
  return null;
}

function syncMusic(): void {
  if (!musicUnlocked) return;
  music.sync(desiredMusicTrack(), musicTargetVolume());
}

function unlockMusic(): void {
  if (musicUnlocked) return;
  musicUnlocked = true;
  window.removeEventListener('pointerdown', unlockMusic, { capture: true });
  window.removeEventListener('keydown', unlockMusic, { capture: true });
  syncMusic();
}

window.addEventListener('pointerdown', unlockMusic, { capture: true });
window.addEventListener('keydown', unlockMusic, { capture: true });

/** Applies persisted game settings to the live scene and future audio hooks. */
function syncOpenSettingsModal(): void {
  const modal = document.getElementById('gameSettingsModal');
  if (!modal) return;
  for (const input of modal.querySelectorAll<HTMLInputElement>('[data-setting]')) {
    const key = input.dataset.setting as keyof GameSettings | undefined;
    if (!key) continue;
    const value = gameSettings[key];
    if (typeof value === 'boolean') input.checked = value;
  }
  for (const range of modal.querySelectorAll<HTMLInputElement>('[data-volume]')) {
    const key = range.dataset.volume as keyof GameSettings | undefined;
    if (!key) continue;
    const value = Math.round(Number(gameSettings[key]) * 100);
    range.value = String(value);
    const label = modal.querySelector<HTMLElement>(`[data-volume-value="${key}"]`);
    if (label) label.textContent = `${value}%`;
  }
}

function applyGameSettings(): void {
  scene.setCameraShakeEnabled(gameSettings.cameraShake);
  document.body.dataset.music = gameSettings.music ? 'on' : 'off';
  document.body.dataset.unitSounds = gameSettings.unitSounds ? 'on' : 'off';
  document.body.dataset.hoverSounds = gameSettings.hoverSounds ? 'on' : 'off';
  document.body.dataset.cameraShake = gameSettings.cameraShake ? 'on' : 'off';
  Sound.setSfxEnabled('ui', gameSettings.uiSounds);
  Sound.setSfxEnabled('hover', gameSettings.hoverSounds);
  Sound.setSfxEnabled('unit', gameSettings.unitSounds);
  Sound.setSfxVolume('ui', gameSettings.uiVolume);
  Sound.setSfxVolume('hover', gameSettings.hoverVolume);
  Sound.setSfxVolume('unit', gameSettings.unitVolume);
  Sound.setMuted(isAllAudioMuted());
  UnitSound.setUnitSoundEnabled(gameSettings.unitSounds);
  UnitSound.setUnitSoundVolume(gameSettings.unitVolume);
  UnitSound.setUnitSoundMuted(isAllAudioMuted());
  syncMusic();
  syncSoundToggles();
  syncOpenSettingsModal();
}

type QuickMuteSnapshot = Pick<GameSettings, 'music' | 'uiSounds' | 'hoverSounds' | 'unitSounds'>;
let quickMuteSnapshot: QuickMuteSnapshot | null = null;

function isAllAudioMuted(): boolean {
  return !gameSettings.music && !gameSettings.uiSounds && !gameSettings.hoverSounds && !gameSettings.unitSounds;
}

function syncSoundToggles(): void {
  const muted = isAllAudioMuted();
  const label = muted ? 'Звук и музыка выключены' : 'Звук и музыка включены';
  const buttons = document.querySelectorAll<HTMLButtonElement>('#soundToggle, [data-sound-toggle]');
  for (const btn of buttons) {
    btn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    btn.setAttribute('aria-label', label);
    btn.title = label;
    btn.classList.toggle('is-muted', muted);
    if (btn.hasAttribute('data-sound-toggle')) {
      btn.textContent = muted ? '🔇' : '♫';
    }
  }
}

function toggleSoundMuted(): void {
  const muted = isAllAudioMuted();
  if (!muted) {
    quickMuteSnapshot = {
      music: gameSettings.music,
      uiSounds: gameSettings.uiSounds,
      hoverSounds: gameSettings.hoverSounds,
      unitSounds: gameSettings.unitSounds,
    };
    Sound.setMuted(true);
    gameSettings = {
      ...gameSettings,
      music: false,
      uiSounds: false,
      hoverSounds: false,
      unitSounds: false,
    };
  } else {
    Sound.setMuted(false);
    const restore = quickMuteSnapshot ?? {
      music: true,
      uiSounds: true,
      hoverSounds: true,
      unitSounds: true,
    };
    quickMuteSnapshot = null;
    gameSettings = { ...gameSettings, ...restore };
  }
  saveGameSettings();
  applyGameSettings();
  if (!Sound.isMuted()) Sound.blip();
}

Sound.initSoundUnlock();
UnitSound.initUnitSoundUnlock();
applyGameSettings();

const shopPreview = new ShopPreview(byId<HTMLCanvasElement>('shopPreview'));
const benchPreview = new ShopPreview(byId<HTMLCanvasElement>('benchPreview'), {
  capacity: BENCH_SIZE,
  attribute: 'bench-preview',
});

function spawnFloatText(text: string, x: number, y: number, kind: FloatTextKind): void {
  if (floatLayer.childElementCount > 40) floatLayer.firstElementChild?.remove();
  const el = document.createElement('div');
  el.className = `float-text ${kind}`;
  el.textContent = text;
  el.style.left = `${Math.round(x)}px`;
  el.style.top = `${Math.round(y)}px`;
  floatLayer.appendChild(el);
  window.setTimeout(() => el.remove(), 1000);
}

function renderMapGrid(): void {
  const meta = loadMeta();
  mapGrid.innerHTML = MAP_OPTIONS.map((option) => {
    const selected = option.id === currentMap;
    const shopItem = shopItemsByCategory('maps').find((entry) => entry.mapId === option.id);
    const owned = !shopItem || shopItem.price === 0 || ownedLevel(meta, shopItem.id) > 0;
    const locked = !owned;
    return `
      <button class="map-card ${selected ? 'selected' : ''} ${locked ? 'locked' : ''}" type="button"
        data-map-choice="${option.id}"
        style="--map-light:${option.light};--map-dark:${option.dark};--map-glow:${option.glow}"
        aria-pressed="${selected}">
        <span class="map-art" aria-hidden="true">
          <span class="map-art-grid"></span>
          <span class="map-art-shade"></span>
          ${locked ? `<span class="map-lock"><b>${currencyGlyph(shopItem?.currency ?? 'crystals')} ${shopItem?.price ?? 0}</b><small>В магазине</small></span>` : ''}
        </span>
        <span class="map-copy"><b>${option.name}</b><small>${option.subtitle}</small></span>
        <span class="map-check" aria-hidden="true">${locked ? '🔒' : '✓'}</span>
      </button>`;
  }).join('');
}

function syncMapLabels(): void {
  const option = mapOption(currentMap);
  const doc = getCustomMap(currentMap);
  document.body.dataset.map = currentMap;
  document.body.style.setProperty('--map-accent', mapAccent(currentMap, doc));
  lobbyBoardPreview.dataset.map = currentMap;
  lobbyBoardPreview.style.setProperty('--map-light', option.light);
  lobbyBoardPreview.style.setProperty('--map-dark', option.dark);
  lobbyBoardPreview.style.setProperty('--map-glow', option.glow);
  lobbyBoardName.textContent = option.name;
  playMapName.textContent = option.name;
  mapCurrentName.textContent = option.name;
  menuMapName.textContent = option.name;
  const mapOrb = document.querySelector<HTMLElement>('.map-orb-art');
  if (mapOrb) {
    mapOrb.style.setProperty('--map-light', option.light);
    mapOrb.style.setProperty('--map-dark', option.dark);
    mapOrb.style.setProperty('--map-glow', option.glow);
  }
}

function syncAvatarUI(): void {
  syncIdentityAvatars(rankForLevel(levelForXp(playerXp())));
  playersSig = '';
  if (room) renderPlayers();
}

const XP_PER_LEVEL = 100;

interface RankDef {
  id: string;
  name: string;
  minLevel: number;
  tone: string;
  glyph: string;
  image: string;
  blurb: string;
}

/**
 * Profile ladder. This is intentionally separate from the match grade
 * (S/A/B/C/D) shown on the recap: ranks are long-term progression, use their
 * own colours and always spell out a name next to the letter.
 */
const RANKS: RankDef[] = [
  {
    id: 'A',
    name: 'Apostle',
    minLevel: 25,
    tone: '#ff7a8c',
    glyph: '✠',
    image: '/img/ranks/apostle.svg',
    blurb: 'Высший ранг арены. Ваше имя уже стало легендой.',
  },
  {
    id: 'B',
    name: 'Demigod',
    minLevel: 20,
    tone: '#f0a35e',
    glyph: '♛',
    image: '/img/ranks/demigod.svg',
    blurb: 'На грани бессмертия. Остался один шаг до вершины.',
  },
  {
    id: 'C',
    name: 'Leviathan',
    minLevel: 15,
    tone: '#a98bf5',
    glyph: '♆',
    image: '/img/ranks/leviathan.svg',
    blurb: 'Глубинная мощь, которую почти невозможно остановить.',
  },
  {
    id: 'D',
    name: 'Apollo',
    minLevel: 10,
    tone: '#7fda9c',
    glyph: '❖',
    image: '/img/ranks/apollo.svg',
    blurb: 'Светлый чемпион арены. Ваши победы говорят сами за себя.',
  },
  {
    id: 'E',
    name: 'Nova',
    minLevel: 5,
    tone: '#63d4e6',
    glyph: '✦',
    image: '/img/ranks/nova.svg',
    blurb: 'Вспышка силы. Первые серьёзные победы уже позади.',
  },
  {
    id: 'F',
    name: 'Outsider',
    minLevel: 1,
    tone: '#93a1b3',
    glyph: '◇',
    image: '/img/ranks/outsider.svg',
    blurb: 'Странник без имени. Путь к вершине только начинается.',
  },
];

function playerXp(): number {
  const stored = Number(localStorage.getItem('afterchess.xp') ?? '0');
  return Number.isFinite(stored) && stored > 0 ? Math.floor(stored) : 0;
}

function levelForXp(xp: number): number {
  return Math.floor(xp / XP_PER_LEVEL) + 1;
}

function rankForLevel(level: number): RankDef {
  return RANKS.find((rank) => level >= rank.minLevel) ?? RANKS[RANKS.length - 1];
}

function nextRankFor(rank: RankDef): RankDef | null {
  const index = RANKS.indexOf(rank);
  return index > 0 ? RANKS[index - 1] : null;
}

/** Profile identity art: the uploaded photo wins, otherwise the rank emblem. */
function rankAvatarMarkup(rank: RankDef): string {
  const photo = storedAvatarPhoto();
  return photo
    ? `<img class="avatar-photo" src="${photo}" alt="" draggable="false" />`
    : `<img class="profile-rank-avatar" src="${rank.image}" alt="" draggable="false" />`;
}

function syncIdentityAvatars(rank: RankDef): void {
  const photo = storedAvatarPhoto();
  for (const host of [menuAvatarGlyph, playAvatarGlyph]) {
    host.innerHTML = rankAvatarMarkup(rank);
    host.classList.toggle('has-photo', Boolean(photo));
    host.style.setProperty('--avatar-tone', rank.tone);
    host.style.setProperty('--rank-tone', rank.tone);
  }
  // The small badge used to show the old avatar icon; it now carries the rank.
  menuAvatarIcon.src = rank.image;
  menuAvatarIcon.alt = `${rank.id} · ${rank.name}`;
  menuAvatarIcon.title = `${rank.id} · ${rank.name}`;
  menuAvatarIcon.style.setProperty('--rank-tone', rank.tone);
  syncLocalAvatarFrames();
}

function syncProgressUI(): void {
  const xp = playerXp();
  const level = levelForXp(xp);
  const rank = rankForLevel(level);
  const inLevel = xp % XP_PER_LEVEL;
  menuLevelValue.textContent = String(level);
  menuProfileBtn.style.setProperty('--rank-tone', rank.tone);
  syncIdentityAvatars(rank);
  syncMenuWallet();
  menuXpFill.style.width = `${inLevel}%`;
  menuXpFill.style.setProperty('--rank-tone', rank.tone);
  menuProfileBtn.title = `Ранг ${rank.id} · ${rank.name} — уровень ${level} (${inLevel}/${XP_PER_LEVEL} XP)`;
  menuProfileBtn.setAttribute(
    'aria-label',
    `Профиль. Ранг ${rank.id} ${rank.name}, уровень ${level}`,
  );
  if (playRankBadge) {
    playRankBadge.textContent = rank.id;
    playRankBadge.style.setProperty('--rank-tone', rank.tone);
    playRankBadge.title = `${rank.id} · ${rank.name}`;
  }
}

function isLastPlacement(placement: number, totalPlayers: number): boolean {
  return totalPlayers > 1 && placement > Math.ceil(totalPlayers / 2);
}

function grantMatchXp(placement: number, totalPlayers: number): number {
  if (isLastPlacement(placement, totalPlayers)) return 0;
  const gained = Math.max(12, 40 - Math.max(1, placement) * 4);
  localStorage.setItem('afterchess.xp', String(playerXp() + gained));
  net.setProfileLevel(levelForXp(playerXp()));
  syncProgressUI();
  return gained;
}

function matchCrystalsReward(placement: number, totalPlayers: number): number {
  // Cosmetic currency: top half earns crystals.
  if (isLastPlacement(placement, totalPlayers)) return 0;
  const n = Math.max(2, totalPlayers);
  if (placement <= 1) return Math.max(18, 10 + n * 2);
  if (placement === 2) return n >= 4 ? 14 : 10;
  if (placement === 3) return n >= 6 ? 10 : 6;
  if (placement === 4 && n >= 8) return 6;
  return n >= 6 ? 3 : 0;
}

function matchAshReward(placement: number, totalPlayers: number): number {
  // Tower currency bonus for top places in normal matches. Smaller than a tower run.
  if (isLastPlacement(placement, totalPlayers)) return 0;
  const n = Math.max(2, totalPlayers);
  if (placement <= 1) return n >= 6 ? 8 : 5;
  if (placement === 2) return n >= 6 ? 5 : 3;
  if (placement === 3) return n >= 6 ? 3 : 2;
  if (placement === 4 && n >= 8) return 2;
  return 0;
}

type MatchCurrencyReward = { crystals: number; ash: number };

function awardMatchCurrencies(placement: number, totalPlayers: number): MatchCurrencyReward {
  const crystals = matchCrystalsReward(placement, totalPlayers);
  const ash = matchAshReward(placement, totalPlayers);
  if (crystals > 0) addCrystals(crystals);
  if (ash > 0) addAsh(ash);
  if (crystals > 0 || ash > 0) syncMenuWallet();
  return { crystals, ash };
}

function syncNameLabels(): void {
  const name = playerNameInput.value.trim() || 'Странник';
  playNameLabel.textContent = name;
  menuPlayerName.textContent = name;
  syncAvatarUI();
  syncProgressUI();
}

function isMapOwned(id: MapId): boolean {
  const item = shopItemsByCategory('maps').find((entry) => entry.mapId === id);
  if (!item) return true; // custom/uncatalogued maps are free
  if (item.price === 0) return true;
  return ownedLevel(loadMeta(), item.id) > 0;
}

function selectMap(id: MapId): void {
  if (!isMapOwned(id)) {
    uiSound('error');
    toast('Эта карта закрыта. Откройте её в магазине.', 'error');
    openShopModal('maps');
    return;
  }
  const doc = getCustomMap(id);
  if (id === currentMap) {
    // Re-apply even for the same id: the custom map may have been edited in
    // Map Lab, and the backdrop would otherwise keep the cached build.
    scene.setMap(id, doc);
    menuBackdrop?.setMap(id, doc);
    showScreen('menu');
    return;
  }
  currentMap = id;
  localStorage.setItem('afterchess.map', currentMap);
  scene.setMap(currentMap, getCustomMap(currentMap));
  menuBackdrop?.setMap(currentMap, getCustomMap(currentMap));
  syncMapLabels();
  renderMapGrid();
  showScreen('menu');
  toast(`Доска: ${mapOption(currentMap).name}`, 'success');
}

let mapsRefreshedAt = 0;

function mapDocsSignature(): string {
  return JSON.stringify(getCustomMaps());
}

/**
 * Re-reads published custom maps and rebuilds the menu backdrop / arena board
 * when their content changed (e.g. after editing in Map Lab). Without this the
 * menu kept rendering the copy that was fetched at boot.
 */
async function refreshCustomMaps(): Promise<void> {
  const now = performance.now();
  if (now - mapsRefreshedAt < 700) return;
  mapsRefreshedAt = now;
  const before = mapDocsSignature();
  await loadMapsFromServer();
  if (mapDocsSignature() === before) return;
  mergeCustomMapOptions();
  if (!MAP_OPTIONS.some((entry) => entry.id === currentMap)) {
    currentMap = MAP_OPTIONS[0].id;
    localStorage.setItem('afterchess.map', currentMap);
  }
  scene.setMap(currentMap, getCustomMap(currentMap));
  menuBackdrop?.setMap(currentMap, getCustomMap(currentMap));
  syncMapLabels();
  renderMapGrid();
}

function setShopOpen(open: boolean): void {
  const canPrepare = Boolean(room?.self?.alive && room.phase === 'prep');
  const next = open && canPrepare;
  const changed = next !== shopOpen;
  shopOpen = next;
  shopBar.classList.toggle('hidden', !shopOpen);
  shopToggleBtn.classList.toggle('active', shopOpen);
  shopToggleBtn.setAttribute('aria-pressed', String(shopOpen));
  if (changed) uiSound(shopOpen ? 'shopCall' : 'close');
}

function showScreen(name: ScreenName): void {
  currentScreen = name;
  for (const screen of document.querySelectorAll<HTMLElement>('.screen')) {
    screen.classList.toggle('active', screen.id === `${name}-screen`);
  }
  document.body.classList.toggle('in-game', name === 'game');
  document.body.classList.toggle('in-menu', name === 'menu' || name === 'auth');
  if (name === 'menu') syncMenuAsh();
  if (name === 'game') scene.show();
  if (name === 'map') {
    renderMapGrid();
    void refreshCustomMaps();
  }
  if (name === 'menu') {
    menuBackdrop?.show();
    // Custom maps may have been re-published in Map Lab while we were away.
    void refreshCustomMaps();
  } else {
    menuBackdrop?.hide();
  }
  syncMusic();
}

function currentName(): string {
  const value = playerNameInput.value.trim().slice(0, 18);
  const name = value || 'Странник';
  localStorage.setItem('afterchess.name', name);
  syncNameLabels();
  net.setName(name);
  return name;
}

function syncName(): string {
  const name = currentName();
  if (net.playerId) net.send({ type: 'set_name', name });
  return name;
}

function requireOnline(): boolean {
  if (net.playerId) return true;
  toast('Сервер ещё не ответил. Подождите пару секунд.', 'error');
  return false;
}

function toast(message: string, kind: 'info' | 'error' | 'success' = 'info'): void {
  if (kind === 'success') Sound.chime();
  else if (kind === 'error') Sound.error();
  const container = byId('toasts');
  const el = document.createElement('div');
  el.className = `toast ${kind === 'info' ? '' : kind}`.trim();
  el.textContent = message;
  container.appendChild(el);
  while (container.children.length > 5) container.firstElementChild?.remove();
  window.setTimeout(() => el.remove(), 4200);
}

function setConnection(status: 'connecting' | 'online' | 'offline'): void {
  connectionBadge.classList.remove('online', 'offline');
  const label = status === 'online' ? 'На связи' : status === 'offline' ? 'Нет связи' : 'Соединение...';
  connectionBadge.textContent = label;
  if (status === 'online') connectionBadge.classList.add('online');
  else if (status === 'offline') connectionBadge.classList.add('offline');
  const settingsConnection = document.getElementById('settingsConnection');
  if (settingsConnection) settingsConnection.textContent = label;
}

net.onStatus = setConnection;
net.onMessage = handleServerMessage;

function handleServerMessage(message: ServerMessage): void {
  switch (message.type) {
    case 'auth':
      if (!playerNameInput.value.trim()) {
        playerNameInput.value = message.playerName;
      }
      syncNameLabels();
      break;
    case 'lobby_list':
      renderLobbyList(message.lobbies);
      break;
    case 'room':
      handleRoom(message.room);
      break;
    case 'battle':
      if (!room || (room.phase !== 'combat' && room.phase !== 'result')) return;
      battle = message.battle;
      scene.updateBattle(message.battle);
      renderBattleResult();
      break;
    case 'toast':
      toast(message.message);
      break;
    case 'error':
      surrenderPending = false;
      toast(message.message, 'error');
      break;
    case 'left':
      resetToMenu();
      break;
    case 'game_over':
      showGameOver(
        message.placement,
        message.totalPlayers,
        message.victory,
        surrenderPending ? 'surrender' : undefined,
        message.stats,
      );
      surrenderPending = false;
      break;
    case 'tower_over':
      surrenderPending = false;
      showTowerOver(message.summary);
      break;
  }
}

// Long enough to actually look at the opponent portraits before the match.
const LOADING_MIN_MS = 5600;
const MATCH_INTRO_KEY = 'afterchess.matchIntro';

/** Bot portraits live in /img/bot/webp/<file>.webp and are keyed by bot name. */
function portraitFor(name: string): string | null {
  return portraitForBotName(name);
}

function rankForBotDifficulty(difficulty: RoomView['players'][number]['botDifficulty']): RankDef | null {
  if (difficulty === 'hard') return rankForLevel(25); // A
  if (difficulty === 'normal') return rankForLevel(15); // C
  if (difficulty === 'easy') return rankForLevel(5); // E
  return null;
}

/**
 * Rank shown for a player in shared match UI. The local player uses their real
 * profile rank; bots use the match difficulty rank; other humans use their
 * in-match level as a fallback.
 */
function playerRankFor(player: RoomView['players'][number], isSelf: boolean): RankDef {
  if (isSelf) return rankForLevel(levelForXp(playerXp()));
  if (player.isBot) {
    const byDifficulty = rankForBotDifficulty(player.botDifficulty);
    if (byDifficulty) return byDifficulty;
  }
  return rankForLevel(Math.max(1, player.level));
}

function shuffle<T>(list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

const TOWER_LOADING_ART: Record<TowerMode, string> = {
  fixed10: '/img/tower/loading/webp/TowerLoadingEasy.webp',
  fixed15: '/img/tower/loading/webp/TowerLoadingMedium.webp',
  fixed20: '/img/tower/loading/webp/TowerLoadingHard.webp',
  endless: '/img/tower/loading/webp/TowerLoadingEndless.webp',
};

function loadCardMarkup(
  player: RoomView['players'][number],
  isSelf: boolean,
  towerMode: TowerMode | null = null,
): string {
  const rank = playerRankFor(player, isSelf);
  const name = escapeHtml(player.name);
  const level = player.isBot ? `Бот · ур. ${player.level}` : `Уровень ${player.level}`;
  const towerArt = isSelf && towerMode ? TOWER_LOADING_ART[towerMode] : null;
  const portrait = towerArt ?? (isSelf ? storedAvatarPhoto() : player.isBot ? portraitFor(player.name) : null);
  const tone = isSelf && towerMode ? towerModeConfig(towerMode).tone : rank.tone;
  const art = portrait
    ? `<img class="load-card-portrait${towerArt ? ' is-tower-art' : ''}" src="${portrait}" alt="" decoding="async" />`
    : `<img class="load-card-rank" src="${rank.image}" alt="" draggable="false" />`;
  return `
    <article class="load-card${isSelf ? ' is-self' : ''}" style="--tone:${tone};--rank-tone:${rank.tone}">
      <div class="load-card-art${portrait ? ' has-portrait' : ''}" aria-hidden="true">
        ${art}
        <span class="load-card-hero">${name}</span>
      </div>
      <div class="load-card-plate">
        <span class="load-card-avatar" aria-hidden="true" title="${rank.id} · ${rank.name}">
          <img src="${rank.image}" alt="" draggable="false" />
        </span>
        <span class="load-card-meta">
          <b class="load-card-name">${name}</b>
          <span class="load-card-level">${level}</span>
        </span>
        ${isSelf ? '<span class="load-card-tag">вы</span>' : ''}
      </div>
    </article>`;
}

function revealLoadedPortraits(): void {
  for (const image of loadRoster.querySelectorAll<HTMLImageElement>('.load-card-portrait')) {
    if (image.complete && image.naturalWidth > 0) {
      image.classList.add('loaded');
      continue;
    }
    image.addEventListener('load', () => image.classList.add('loaded'), { once: true });
  }
}

function renderMatchRoster(): void {
  if (!room) return;
  const selfId = room.selfId;
  const isTower = Boolean(room.tower);
  matchLoader.classList.toggle('is-tower', isTower);
  loadRoster.classList.toggle('is-tower', isTower);
  loadCaption.hidden = !isTower;
  matchLoader.setAttribute('aria-label', isTower ? 'Загрузка испытания башни' : 'Загрузка матча');
  if (isTower) {
    const self = room.players.find((player) => player.id === selfId) ?? room.players[0];
    const mode = normalizeTowerMode(room.tower?.mode);
    const modeDef = towerModeConfig(mode);
    loadCaption.style.setProperty('--mode-tone', modeDef.tone);
    loadDifficulty.textContent = mode === 'endless' ? modeDef.name : modeDef.badge;
    loadRoster.style.removeProperty('--cols');
    loadRoster.innerHTML = self ? loadCardMarkup(self, true, mode) : '';
    revealLoadedPortraits();
    return;
  }
  // The splash is a peek at the table, so shuffle it on every match. The self
  // card stays identifiable through its gold outline and "вы" tag.
  const ordered = shuffle(room.players.slice());
  const total = Math.max(ordered.length, 2);
  loadRoster.style.setProperty('--cols', String(Math.ceil(total / 2)));
  loadRoster.innerHTML = ordered.map((player) => loadCardMarkup(player, player.id === selfId)).join('');
  revealLoadedPortraits();
}

function setLoadProgress(value: number): void {
  const clamped = Math.max(0, Math.min(1, value));
  loadBar.style.width = `${(clamped * 100).toFixed(1)}%`;
}

function matchIntroId(target: RoomView): string {
  return `${target.code}:${target.selfId}`;
}

function hasShownMatchIntro(target: RoomView): boolean {
  try {
    return sessionStorage.getItem(MATCH_INTRO_KEY) === matchIntroId(target);
  } catch {
    return false;
  }
}

function rememberMatchIntro(target: RoomView): void {
  try {
    sessionStorage.setItem(MATCH_INTRO_KEY, matchIntroId(target));
  } catch {
    // The loader still works without persistence; a reload may show it again.
  }
}

function clearMatchIntro(): void {
  try {
    sessionStorage.removeItem(MATCH_INTRO_KEY);
  } catch {
    // Ignore storage access errors.
  }
}

function startMatchLoading(): void {
  if (!room || matchLoading) return;
  matchLoading = true;
  loadStartedAt = performance.now();
  matchLoader.classList.remove('hidden', 'leaving');
  document.body.classList.add('is-match-loading');
  showScreen('menu');
  renderMatchRoster();
  setLoadProgress(0);
  window.clearInterval(loadTimer);
  const step = (): void => {
    if (!matchLoading) {
      window.clearInterval(loadTimer);
      return;
    }
    const t = Math.min(1, (performance.now() - loadStartedAt) / LOADING_MIN_MS);
    // A near-linear crawl: the bar keeps visibly moving for the whole wait
    // instead of snapping to ~90% and then sitting there.
    setLoadProgress(Math.pow(t, 0.85));
    if (t >= 1) {
      window.clearInterval(loadTimer);
      finishMatchLoading();
    }
  };
  loadTimer = window.setInterval(step, 70);
}

function finishMatchLoading(): void {
  if (!matchLoading) return;
  matchLoading = false;
  setLoadProgress(1);
  document.body.classList.remove('is-match-loading');
  showScreen('game');
  if (room) {
    renderGame();
    syncScene();
    syncTowerRelicModal();
  }
  matchLoader.classList.add('leaving');
  window.setTimeout(() => {
    matchLoader.classList.add('hidden');
    matchLoader.classList.remove('leaving', 'is-tower');
    setLoadProgress(0);
  }, 520);
}

function cancelMatchLoading(): void {
  if (!matchLoading) return;
  matchLoading = false;
  window.clearInterval(loadTimer);
  matchLoader.classList.add('hidden');
  matchLoader.classList.remove('leaving', 'is-tower');
  document.body.classList.remove('is-match-loading');
  setLoadProgress(0);
}

function syncTowerRelicModal(): void {
  if (!room) return;
  if (room.phase === 'relic' && room.tower?.pendingRelics.length) {
    const key = `${room.tower.floor}:${room.tower.pendingRelics.map((relic) => relic.id).join(',')}`;
    if (key !== relicModalKey) {
      relicModalKey = key;
      openTowerRelicModal(room.tower);
    }
  } else if (room.phase !== 'relic') {
    relicModalKey = '';
  }
}

function handleRoom(nextRoom: RoomView): void {
  const previous = room;
  const enteringMatch = nextRoom.phase !== 'waiting' && (!previous || previous.phase === 'waiting');
  // A reload reconnects to an already running room with no previous local
  // state. The session marker keeps the intro from replaying for that match.
  const showMatchIntro = enteringMatch && !hasShownMatchIntro(nextRoom);
  let didStarUp = false;
  if (previous?.self && nextRoom.self) {
    const prevStars = new Map<string, number>();
    for (const unit of previous.self.board) prevStars.set(unit.uid, unit.star);
    for (const unit of previous.self.bench) prevStars.set(unit.uid, unit.star);
    for (const unit of [...nextRoom.self.board, ...nextRoom.self.bench]) {
      const prevStar = prevStars.get(unit.uid);
      if ((prevStar !== undefined && unit.star > prevStar) || (prevStar === undefined && unit.star > 1)) {
        didStarUp = true;
        break;
      }
    }
  }
  room = nextRoom;
  lastRoomAt = Date.now();
  if (didStarUp && !enteringMatch && !matchLoading) uiSound('starUp');
  if (drag && (nextRoom.phase !== 'prep' || !nextRoom.self?.alive)) cancelDrag();
  if (selectedUid && nextRoom.self) {
    const exists =
      nextRoom.self.board.some((unit) => unit.uid === selectedUid) ||
      nextRoom.self.bench.some((unit) => unit.uid === selectedUid);
    if (!exists) selectedUid = null;
  }
  if (nextRoom.self && !nextRoom.self.alive) selectedUid = null;

  if (nextRoom.phase === 'waiting') {
    cancelMatchLoading();
    battle = null;
    showScreen('lobby');
    renderLobby();
    return;
  }

  if (nextRoom.phase === 'prep' && previous?.phase !== 'prep') {
    battle = null;
    battleResult.classList.add('hidden');
    shopOpen = Boolean(nextRoom.self?.alive);
  }
  if (nextRoom.phase === 'combat' || nextRoom.phase === 'result' || nextRoom.phase === 'finished') {
    shopOpen = false;
  }
  document.body.dataset.phase = nextRoom.phase;
  syncMusic();

  if (showMatchIntro) {
    rememberMatchIntro(nextRoom);
    startMatchLoading();
  }

  if (matchLoading) {
    // The loader covers the screen until the progress bar fills up. The game
    // state is updated in the background so the reveal is instant.
    renderGame();
    syncScene();
    return;
  }

  showScreen('game');
  renderGame();
  syncScene();
  syncTowerRelicModal();
  if (surrenderPending && nextRoom.self && !nextRoom.self.alive && nextRoom.phase !== 'finished') {
    showGameOver(
      nextRoom.self.placement ?? nextRoom.players.length,
      nextRoom.players.length,
      false,
      'surrender',
      nextRoom.self.matchStats,
    );
    surrenderPending = false;
  }
  if (nextRoom.phase === 'finished' && !nextRoom.tower && nextRoom.self?.placement && !gameOverShown) {
    showGameOver(
      nextRoom.self.placement,
      nextRoom.players.length,
      nextRoom.self.placement === 1,
      surrenderPending ? 'surrender' : undefined,
      nextRoom.self.matchStats,
    );
    surrenderPending = false;
  }
}

function resetToMenu(): void {
  cancelDrag();
  cancelMatchLoading();
  clearMatchIntro();
  room = null;
  battle = null;
  selectedUid = null;
  gameOverShown = false;
  towerOverShown = false;
  relicModalKey = '';
  surrenderPending = false;
  shopOpen = false;
  setShopOpen(false);
  scene.clearUnits();
  shopPreview.setUnits([]);
  benchPreview.setUnits([]);
  shopSig = '';
  benchSig = '';
  delete document.body.dataset.phase;
  gameOver.classList.add('hidden');
  byId('spectatorBanner').classList.add('hidden');
  showScreen('menu');
  syncMenuAsh();
  net.send({ type: 'list_lobbies' });
  if (pendingTowerRestart) {
    const mode = pendingTowerRestart;
    pendingTowerRestart = null;
    startTowerRun(mode);
  } else if (pendingTowerModesModal) {
    pendingTowerModesModal = false;
    openTowerModesModal();
  }
}

function syncScene(): void {
  if (!room || !room.self) return;
  const towerEnemy = room.tower?.enemyBoard ?? [];
  if (room.phase === 'prep' || room.phase === 'relic') {
    if (!room.self.alive) {
      const units = spectateBoard();
      if (units) {
        scene.updatePrep(units, null);
        scene.setPreparing(false);
      } else {
        scene.clearUnits();
      }
      return;
    }
    scene.setPreparing(true);
    scene.updatePrep(room.self.board, selectedUid, towerEnemy);
  } else if ((room.phase === 'combat' || room.phase === 'result') && battle) {
    scene.setPreparing(false);
    scene.updateBattle(battle);
  }
}

function spectateBoard(): UnitView[] | null {
  if (!room || room.self?.alive !== false) return null;
  const alive = room.players.filter((player) => player.alive);
  if (alive.length === 0) return null;
  return alive.reduce((best, player) => (player.lives > best.lives ? player : best), alive[0]).board;
}

function refreshSelection(): void {
  if (room?.phase === 'prep' && room.self?.alive) {
    scene.updatePrep(room.self.board, selectedUid);
  }
  renderSelectedPanel();
  renderBench();
}

type DragSource = 'bench' | 'board';

interface DragState {
  uid: string;
  defId: string;
  star: number;
  source: DragSource;
  pointerId: number;
  startX: number;
  startY: number;
  active: boolean;
  ghost: HTMLElement | null;
  cell: { x: number; y: number } | null;
  cellValid: boolean;
  overBench: boolean;
  benchValid: boolean;
  benchIndex: number | null;
  fromWorld: { x: number; z: number } | null;
}

let drag: DragState | null = null;
let suppressBenchClick = false;

function dragOrigin(unit: { x: number; y: number } | null): { x: number; z: number } | null {
  if (!unit) return null;
  return { x: unit.x - 3.5, z: unit.y - 3.5 };
}

function beginDrag(uid: string, source: DragSource, event: PointerEvent): void {
  const self = room?.self;
  if (!self || !self.alive || room?.phase !== 'prep') return;
  const unit =
    source === 'bench'
      ? self.bench.find((item) => item.uid === uid)
      : self.board.find((item) => item.uid === uid);
  if (!unit) return;
  let fromWorld = source === 'board' ? dragOrigin(unit as UnitView) : null;
  if (source === 'bench') {
    const card = benchCards.querySelector<HTMLElement>(`[data-bench-uid="${uid}"]`);
    if (card) {
      const rect = card.getBoundingClientRect();
      fromWorld = scene.screenToGround(rect.left + rect.width / 2, rect.top + rect.height / 2);
    }
  }
  drag = {
    uid,
    defId: unit.defId,
    star: unit.star,
    source,
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    active: false,
    ghost: null,
    cell: null,
    cellValid: false,
    overBench: false,
    benchValid: false,
    benchIndex: null,
    fromWorld,
  };
  if (source === 'board') scene.setDragging(true);
}

function createDragGhost(defId: string, star: number): HTMLElement {
  const def = getUnitDef(defId);
  const el = document.createElement('div');
  el.className = `drag-ghost race-${def.race} cost-${def.cost}`;
  el.innerHTML = `
    <span class="drag-cost">${def.cost}</span>
    <span class="drag-stars">${star > 1 ? stars(star) : ''}</span>
    <span class="drag-name">${escapeHtml(def.name)}</span>
    <span class="drag-traits">${traitLabel(def.race, RACE_NAMES[def.race])}<i>·</i>${traitLabel(def.unitClass, CLASS_NAMES[def.unitClass])}</span>`;
  return el;
}

function activateDrag(): void {
  if (!drag || drag.active) return;
  drag.active = true;
  suppressBenchClick = true;
  hideTooltip();
  if (shopOpen) setShopOpen(false);
  scene.setDragging(true);
  scene.setDraggedUnit(drag.uid);
  uiSound('pickup');
  if (drag.source === 'bench') {
    drag.ghost = createDragGhost(drag.defId, drag.star);
    document.body.appendChild(drag.ghost);
    const card = benchCards.querySelector<HTMLElement>(`[data-bench-uid="${drag.uid}"]`);
    card?.classList.add('dragging');
  }
  document.body.classList.add('dragging-unit');
}

function updateGhostPosition(x: number, y: number): void {
  if (!drag?.ghost) return;
  drag.ghost.style.left = `${x}px`;
  drag.ghost.style.top = `${y}px`;
}

function pointInRect(element: HTMLElement, x: number, y: number): boolean {
  const rect = element.getBoundingClientRect();
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

function canDropOnCell(cell: { x: number; y: number }): boolean {
  const self = room?.self;
  if (!self || !drag) return false;
  if (!PLAYER_ROWS.includes(cell.y)) return false;
  const fromBoard = self.board.some((unit) => unit.uid === drag?.uid);
  const occupant = self.board.find(
    (unit) => unit.uid !== drag?.uid && unit.x === cell.x && unit.y === cell.y,
  );
  if (!fromBoard && !occupant && self.board.length >= self.level) return false;
  return true;
}

function benchIndexAt(x: number, y: number): number | null {
  const cards = Array.from(benchCards.querySelectorAll<HTMLElement>('[data-bench-index]'));
  if (cards.length === 0) return null;
  let best: HTMLElement | null = null;
  let bestDist = Infinity;
  for (const card of cards) {
    const rect = card.getBoundingClientRect();
    const dist = Math.hypot(x - (rect.left + rect.width / 2), y - (rect.top + rect.height / 2));
    if (dist < bestDist) {
      bestDist = dist;
      best = card;
    }
  }
  return best?.dataset.benchIndex ? Number(best.dataset.benchIndex) : null;
}

function updateDropTarget(x: number, y: number): void {
  if (!drag) return;
  const self = room?.self;
  const overBench = !benchBar.classList.contains('hidden') && pointInRect(benchBar, x, y);
  drag.overBench = overBench;
  drag.benchIndex = overBench ? benchIndexAt(x, y) : null;
  benchBar.classList.remove('drop-valid', 'drop-invalid');
  for (const card of benchCards.querySelectorAll('.bench-card.drop-target')) {
    card.classList.remove('drop-target');
  }

  if (overBench) {
    const benchFull = Boolean(self && self.bench.length >= BENCH_SIZE);
    const targetUnit =
      drag.benchIndex === null ? undefined : self?.bench[drag.benchIndex];
    if (drag.source === 'bench') {
      // Bench -> bench: swap with the hovered unit or move to an empty slot.
      drag.benchValid = drag.benchIndex !== null;
    } else {
      // Board -> bench: full bench only accepts a swap onto an occupied slot.
      drag.benchValid = Boolean(self && (!benchFull || targetUnit));
    }
    drag.cell = null;
    drag.cellValid = false;
    benchBar.classList.add(drag.benchValid ? 'drop-valid' : 'drop-invalid');
    if (drag.benchValid && drag.benchIndex !== null) {
      const target = benchCards.querySelector<HTMLElement>(`[data-bench-index="${drag.benchIndex}"]`);
      target?.classList.add('drop-target');
    }
    scene.setDropHighlight(null, false);
    scene.setDragPath(null, null, false);
    return;
  }

  const cell = scene.pickCellAt(x, y);
  drag.cell = cell;
  drag.cellValid = cell ? canDropOnCell(cell) : false;
  scene.setDropHighlight(cell, drag.cellValid);
  scene.setDragPath(drag.fromWorld, cell, drag.cellValid);
}

function cleanupDrag(): { state: DragState; wasActive: boolean } | null {
  if (!drag) return null;
  const state = drag;
  drag = null;
  const wasActive = state.active;
  state.ghost?.remove();
  document.body.classList.remove('dragging-unit');
  benchBar.classList.remove('drop-valid', 'drop-invalid');
  for (const card of benchCards.querySelectorAll('.bench-card.dragging, .bench-card.drop-target')) {
    card.classList.remove('dragging', 'drop-target');
  }
  scene.setDragging(false);
  scene.setDraggedUnit(null);
  scene.setDropHighlight(null, false);
  scene.hideDragPath();
  window.setTimeout(() => {
    suppressBenchClick = false;
  }, 0);
  return { state, wasActive };
}

function finishDrag(event: PointerEvent): void {
  if (!drag || event.pointerId !== drag.pointerId) return;
  const cell = drag.cell;
  const cellValid = drag.cellValid;
  const overBench = drag.overBench;
  const benchValid = drag.benchValid;
  const benchIndex = drag.benchIndex;
  const uid = drag.uid;
  const fromWorld = drag.fromWorld;
  const result = cleanupDrag();
  if (!result?.wasActive) return;

  if (overBench && benchValid) {
    net.send({
      type: 'move_unit',
      uid,
      to: { type: 'bench', index: benchIndex ?? undefined },
    });
    selectedUid = null;
    refreshSelection();
    uiSound('place');
  } else if (overBench) {
    toast('На скамью нельзя: она заполнена.', 'error');
  } else if (cell && cellValid) {
    scene.queueDropJump(uid, fromWorld);
    net.send({ type: 'move_unit', uid, to: { type: 'board', x: cell.x, y: cell.y } });
    selectedUid = null;
    refreshSelection();
    uiSound('place');
  } else if (cell) {
    toast('Сюда ставить нельзя.', 'error');
  }
}

function cancelDrag(): void {
  cleanupDrag();
}


function setXpHover(show: boolean): void {
  if (xpHover === show) return;
  xpHover = show;
  renderXpHover();
}

function renderXpHover(): void {
  const self = room?.self;
  if (!self) return;
  const needed = Math.max(1, self.xpNeeded);
  if (!xpHover) {
    hudXpPreview.classList.remove('visible', 'level-up', 'blocked');
    hudXpText.textContent = self.level >= MAX_LEVEL ? 'макс.' : `${self.xp} / ${needed}`;
    xpBtn.title =
      self.level >= MAX_LEVEL
        ? 'Достигнут максимальный уровень'
        : `Купить опыт · ${XP_BUY_COST} золота · +${XP_BUY_AMOUNT} XP (F)`;
    if (tooltip.classList.contains('xp-tip')) hideTooltip();
    return;
  }

  const atMax = self.level >= MAX_LEVEL;
  const gain = atMax ? 0 : XP_BUY_AMOUNT;
  const startPct = Math.max(0, Math.min(100, (self.xp / needed) * 100));
  const endPct = Math.max(0, Math.min(100, ((self.xp + gain) / needed) * 100));
  const levelUp = !atMax && self.xp + gain >= needed;
  hudXpPreview.style.left = `${startPct.toFixed(2)}%`;
  hudXpPreview.style.width = `${Math.max(gain > 0 ? 2 : 0, endPct - startPct).toFixed(2)}%`;
  hudXpPreview.classList.toggle('visible', gain > 0);
  hudXpPreview.classList.toggle('level-up', levelUp);
  hudXpPreview.classList.toggle('blocked', self.gold < XP_BUY_COST || atMax);
  hudXpText.textContent = atMax ? 'макс.' : `${self.xp} / ${needed} (+${gain})`;
  xpBtn.title = atMax
    ? 'Достигнут максимальный уровень'
    : `Купить опыт · ${XP_BUY_COST} золота · +${gain} XP (F)`;

  const goldLine =
    self.gold >= XP_BUY_COST
      ? `Стоимость: ${XP_BUY_COST} золота`
      : `Не хватает ${XP_BUY_COST - self.gold} золота`;
  const progressLine = atMax
    ? 'Максимальный уровень'
    : levelUp
      ? `Хватит на новый уровень (${self.level + 1})`
      : `До уровня: ${Math.max(0, needed - self.xp - gain)} XP`;
  tooltip.classList.remove('player-tip');
  tooltip.classList.add('xp-tip');
  tooltip.innerHTML = `
    <div class="tip-name">Покупка уровня</div>
    <div class="tip-meta">+${gain} опыта · ${goldLine}</div>
    <div class="tip-stats"><span>Сейчас ${self.xp} / ${needed}</span><span>${progressLine}</span></div>`;
  tooltip.classList.remove('hidden');
  const rect = xpBtn.getBoundingClientRect();
  positionTooltip(rect.left + rect.width / 2, rect.top);
}

function renderGame(): void {
  if (!room || !room.self) return;
  const self = room.self;
  const tower = room.tower;
  byId('hudLives').textContent = String(tower ? tower.hearts : self.lives);
  byId('hudGold').textContent = String(self.gold);
  byId('hudLevel').textContent = String(self.level);
  const xpNeeded = Math.max(1, self.xpNeeded);
  byId('hudXpFill').style.width = `${Math.min(100, (self.xp / xpNeeded) * 100)}%`;
  hudXpText.textContent = self.level >= MAX_LEVEL ? 'макс.' : `${self.xp} / ${xpNeeded}`;
  hudRoundKicker.textContent = tower ? 'этаж' : 'раунд';
  byId('hudRound').textContent = String(tower ? tower.floor : room.round);
  byId('hudMaxRounds').textContent = tower
    ? tower.floorLimit
      ? String(tower.floorLimit)
      : '∞'
    : String(room.maxRounds);
  hudUnitCount.textContent = String(self.board.length);
  hudLevelCap.textContent = String(self.level);
  const focusPercent = Math.max(0, Math.min(1, self.board.length / Math.max(1, self.level)));
  hudFocusRing.style.strokeDasharray = `${(focusPercent * 276.46).toFixed(1)} 276.46`;
  shopGold.textContent = String(self.gold);
  shopLevel.textContent = `lvl. ${self.level}`;
  updateClock();
  renderPlayers();
  renderSynergies();
  renderShop();
  renderShopOdds();
  renderBench();
  renderSelectedPanel();
  renderBattleResult();
  renderPhaseBanner();

  const canPrepare = self.alive && room.phase === 'prep';
  setShopOpen(canPrepare && shopOpen);
  benchBar.classList.toggle('hidden', !canPrepare);
  spectatorBanner.classList.toggle(
    'hidden',
    self.alive || room.phase === 'waiting' || room.phase === 'finished',
  );
  selectedPanel.classList.toggle('hidden', !canPrepare || !selectedUid);
  const rerollBtn = byId<HTMLButtonElement>('rerollBtn');
  const lockBtn = byId<HTMLButtonElement>('lockBtn');
  xpBtn.disabled = !canPrepare || self.level >= MAX_LEVEL || self.gold < XP_BUY_COST;
  rerollBtn.disabled = !canPrepare || self.gold < 2;
  lockBtn.disabled = !canPrepare;
  shopToggleBtn.disabled = !canPrepare;
  lockBtn.classList.toggle('active', self.locked);
  byId('lockState').textContent = self.locked ? 'закреплён' : 'замок';
  byId('benchCount').textContent = `${self.bench.length} / ${BENCH_SIZE}`;
  hudOpponent.textContent = opponentLine();
  hudOpponent.classList.toggle('battle', room.phase === 'combat');
  const canSurrender = self.alive && room.phase !== 'finished';
  surrenderBtn.disabled = !canSurrender || surrenderPending;
  surrenderBtn.classList.toggle('hidden', !canSurrender);
  renderXpHover();
  syncMapLabels();
}

function opponentLine(): string {
  if (!room) return '';
  const tower = room.tower;
  if (tower) {
    const floorText = tower.floorLimit ? `${tower.floor}/${tower.floorLimit}` : `${tower.floor}`;
    if (room.phase === 'combat') {
      return `Бой · этаж ${floorText} · ${tower.enemyName}`;
    }
    if (room.phase === 'result') {
      const word =
        room.self?.lastResult === 'win'
          ? 'этаж пройден'
          : room.self?.lastResult === 'draw'
            ? 'ничья · сердце потеряно'
            : 'поражение · сердце потеряно';
      return `${word} · этаж ${floorText}`;
    }
    if (room.phase === 'relic') return 'Выберите реликвию';
    if (room.phase === 'prep') {
      return tower.boss
        ? `Босс этажа · ${tower.enemyName}`
        : `Этаж ${floorText} · ${tower.enemyName}`;
    }
    if (room.phase === 'finished') return 'Забег завершён';
    return 'Башня ждёт';
  }
  if (room.phase === 'combat') {
    return `Бой против ${room.opponentName ?? 'неизвестного соперника'}`;
  }
  if (room.phase === 'result') {
    const word =
      room.self?.lastResult === 'win'
        ? 'победа'
        : room.self?.lastResult === 'loss'
          ? 'поражение'
          : room.self?.lastResult === 'draw'
            ? 'ничья'
            : 'итоги';
    return `${word} · раунд ${room.round}`;
  }
  if (room.phase === 'prep') {
    return room.opponentName ? `Следующий соперник · ${room.opponentName}` : 'Соперник определится в бою';
  }
  if (room.phase === 'finished') return 'Матч завершён';
  return 'Ожидание соперников';
}

function renderShopOdds(): void {
  if (!room?.self) return;
  const self = room.self;
  const sig = `${self.level}|${self.gold}`;
  if (sig === oddsSig) return;
  oddsSig = sig;
  const odds = SHOP_ODDS[self.level] ?? SHOP_ODDS[1];
  shopOdds.innerHTML = odds
    .map(
      (chance, index) =>
        `<span class="odd cost-${index + 1}" title="Шанс бойца за ${index + 1} золота"><i></i><b>${chance}%</b></span>`,
    )
    .join('');
}


function updateClock(): void {
  if (!room) return;
  const timer = byId('hudTimer');
  const label = byId('hudPhaseLabel');
  const elapsed = (Date.now() - lastRoomAt) / 1000;
  const remaining = Math.max(0, room.timeLeft - elapsed);
  hudPhaseCard.dataset.phase = room.phase;
  if (room.phase === 'finished') {
    timer.textContent = '—';
    label.textContent = 'завершён';
    lastCountdownSecond = -1;
    return;
  }
  if (room.phase === 'relic') {
    timer.textContent = '—';
    label.textContent = 'реликвия';
    lastCountdownSecond = -1;
    return;
  }
  const second = Math.ceil(remaining);
  timer.textContent = String(second);
  if (room.phase === 'prep' && second > 0 && second <= 5) {
    if (second !== lastCountdownSecond) {
      lastCountdownSecond = second;
      Sound.countdownTick(second);
    }
  } else {
    lastCountdownSecond = -1;
  }
  label.textContent =
    room.phase === 'prep' ? 'подготовка' : room.phase === 'combat' ? 'бой' : room.phase === 'result' ? 'итоги' : 'ожидание';
}

function renderPlayers(): void {
  if (!room) return;
  const maxLives = Math.max(1, room.settings.startingLives);
  const sig = `${room.selfId}|${maxLives}|${room.opponentId ?? ''}|${
    storedAvatarPhoto() ? 'photo' : 'rank'
  }|${levelForXp(playerXp())}|${JSON.stringify(room.players)}|${JSON.stringify(room.tower ?? null)}`;
  if (sig === playersSig) return;
  playersSig = sig;
  if (room.tower) {
    renderTowerPanel(room.tower);
    return;
  }
  const players = [...room.players].sort((a, b) => {
    if (a.alive !== b.alive) return a.alive ? -1 : 1;
    if (!a.alive) return (a.placement ?? 99) - (b.placement ?? 99);
    if (a.lives !== b.lives) return b.lives - a.lives;
    if (a.streak !== b.streak) return b.streak - a.streak;
    return (a.placement ?? 99) - (b.placement ?? 99);
  });
  const aliveCount = players.filter((player) => player.alive).length;
  const rows = players
    .map((player, index) => {
      const classes = ['leader-row'];
      if (player.id === room?.selfId) classes.push('self');
      if (!player.alive) classes.push('dead');
      const nextOpponent = player.id === room?.opponentId && player.id !== room?.selfId && player.alive;
      if (nextOpponent) classes.push('next-opponent');
      const hpPercent = Math.max(0, Math.min(100, (player.lives / maxLives) * 100));
      if (hpPercent <= 25) classes.push('hp-low');
      const rank = player.alive ? index + 1 : (player.placement ?? index + 1);
      const streak =
        player.streak > 0
          ? `<span class="leader-streak hot" title="Победная серия: ${player.streak}">▲ ${player.streak}</span>`
          : player.streak < 0
            ? `<span class="leader-streak cold" title="Серия поражений: ${Math.abs(player.streak)}">▼ ${Math.abs(player.streak)}</span>`
            : '';
      const isSelf = player.id === room?.selfId;
      // Photos and official bot portraits win; otherwise the rank emblem is the
      // player's identity icon, replacing the old avatar glyphs.
      const photo = isSelf ? storedAvatarPhoto() : player.isBot ? portraitFor(player.name) : null;
      const displayRank = playerRankFor(player, isSelf);
      const selfFrame = isSelf ? getEquippedFrame() : null;
      const frameAttr = selfFrame ? ` data-frame="${selfFrame}"` : '';
      const frameClass = selfFrame ? ' has-cosmetic-frame' : '';
      const leaderAvatar = photo
        ? `<span class="leader-avatar has-photo${frameClass}"${frameAttr}><img class="leader-photo" src="${photo}" alt="" decoding="async" /></span>`
        : `<span class="leader-avatar${frameClass}"${frameAttr} style="--rank-tone:${displayRank.tone}" title="${displayRank.id} · ${displayRank.name}">
            <img class="leader-rank-icon" src="${displayRank.image}" alt="${displayRank.id} · ${displayRank.name}" draggable="false" />
          </span>`;
      const selfStreakEffect = isSelf && player.streak > 0 ? getEquippedStreakEffect() : null;
      const streakEffectAttr = selfStreakEffect ? ` data-streak-effect="${selfStreakEffect}"` : '';
      const streakEffectClass = selfStreakEffect ? ` streak-effect-${selfStreakEffect}` : '';
      return `
        <div class="${classes.join(' ')}${streakEffectClass}" data-player-id="${escapeHtml(player.id)}" data-streak="${Math.min(8, Math.max(0, player.streak))}"${streakEffectAttr}>
          <span class="leader-rank ${rank === 1 ? 'first' : ''}">${rank}</span>
          ${leaderAvatar}
          <div class="leader-main">
            <div class="leader-line">
              <b class="leader-name">${escapeHtml(player.name)}</b>
              ${player.isBot ? '<span class="bot-tag">ИИ</span>' : ''}
              ${nextOpponent ? '<span class="opp-tag">соперник</span>' : ''}
              <span class="leader-lives">${player.lives}</span>
            </div>
            <div class="leader-hp" role="progressbar" aria-valuemin="0" aria-valuemax="${maxLives}" aria-valuenow="${player.lives}" aria-label="Здоровье">
              <i style="width:${hpPercent.toFixed(1)}%"></i>
            </div>
            <div class="leader-meta">
              <span>lvl. ${player.level}</span>
              ${streak}
              ${player.alive ? '' : '<span class="dead-tag">выбыл</span>'}
            </div>
          </div>
        </div>`;
    })
    .join('');
  playersPanel.innerHTML = `
    <div class="panel-head">
      <span>Таблица лидеров</span>
      <b>${aliveCount} / ${players.length}</b>
    </div>
    <div class="leader-list">${rows}</div>`;
  leaderSparks.mount(playersPanel);
  mountFrameAuras(playersPanel);
}

/** Relic illustrations live in /img/tower/relics/webp/<file>.webp and are keyed by relic id. */
const TOWER_RELIC_ART: Record<string, string> = {
  iron_oath: '/img/tower/relics/webp/IronOath.webp',
  whetstone: '/img/tower/relics/webp/Whetstone.webp',
  frenzy_drum: '/img/tower/relics/webp/FrenzyDrum.webp',
  plated_heart: '/img/tower/relics/webp/PlatedHeart.webp',
  arcane_focus: '/img/tower/relics/webp/ArcaneFocus.webp',
  vampiric_fang: '/img/tower/relics/webp/VampiricFang.webp',
  dodge_cloak: '/img/tower/relics/webp/DodgeCloak.webp',
  hunter_eye: '/img/tower/relics/webp/HunterEye.webp',
  midas_coin: '/img/tower/relics/webp/MidasCoin.webp',
  scholar_tome: '/img/tower/relics/webp/ScholarTome.webp',
  stone_heart: '/img/tower/relics/webp/StoneHeart.webp',
  war_chest: '/img/tower/relics/webp/WarChest.webp',
};

function towerRelicArt(id: string): string | null {
  return TOWER_RELIC_ART[id] ?? null;
}

function heartPips(hearts: number, maxHearts: number): string {
  const total = Math.max(hearts, maxHearts);
  let out = '';
  for (let i = 0; i < total; i++) {
    out += i < hearts ? '<i class="heart-full">♥</i>' : '<i class="heart-empty">♡</i>';
  }
  return out;
}

function renderTowerPanel(tower: TowerView): void {
  const meta = loadTowerMeta();
  const towerMode = normalizeTowerMode(tower.mode);
  const modeDef = towerModeConfig(towerMode);
  const fixed = isFixedTowerMode(towerMode);
  const floorLimit = tower.floorLimit ?? modeDef.floorLimit;
  const bestFloor = Math.max(tower.bestFloor, towerModeBest(meta, towerMode));
  const hearts = heartPips(tower.hearts, tower.maxHearts);
  const groups = new Map<string, number>();
  for (const unit of tower.enemyBoard) {
    groups.set(unit.defId, (groups.get(unit.defId) ?? 0) + 1);
  }
  const enemyChips = [...groups.entries()]
    .map(([defId, count]) => {
      const def = getUnitDef(defId);
      return `<span class="tower-enemy-chip cost-${def.cost}" title="${escapeHtml(def.name)}">${escapeHtml(def.name)}${count > 1 ? `<b>×${count}</b>` : ''}</span>`;
    })
    .join('');
  const relicChips = tower.relics.length
    ? tower.relics
        .map((relic) => {
          const art = towerRelicArt(relic.id);
          return `
            <span class="tower-relic-chip" style="--relic-tone:${relic.tone}" title="${escapeHtml(relic.description)}">
              <span class="tower-relic-thumb${art ? ' has-art' : ''}" aria-hidden="true">
                ${art ? `<img src="${art}" alt="" decoding="async" draggable="false" />` : ''}
                <i>${relic.glyph}</i>
              </span>
              <span class="tower-relic-chip-name">${escapeHtml(relic.name)}</span>
            </span>`;
        })
        .join('')
    : '<span class="tower-relic-empty">Пока нет реликвий</span>';
  const bestLine = fixed
    ? bestFloor > 0
      ? `лучший результат · ${Math.min(bestFloor, floorLimit ?? bestFloor)}${floorLimit ? ` / ${floorLimit}` : ''}`
      : `цель · ${floorLimit} этажей`
    : bestFloor > 0
      ? `рекорд · этаж ${bestFloor}`
      : 'рекорда пока нет';
  playersPanel.innerHTML = `
    <div class="panel-head">
      <span>${fixed ? `Башня · ${escapeHtml(modeDef.name)}` : 'Башня'}</span>
      <b>этаж ${tower.floor}${floorLimit ? ` / ${floorLimit}` : ''}</b>
    </div>
    <div class="tower-panel">
      <div class="tower-hearts" title="Сердца: ${tower.hearts} из ${tower.maxHearts}">
        <span>сердца</span>
        <b>${hearts}</b>
      </div>
      <div class="tower-meta-row">
        <span>${escapeHtml(fixed ? modeDef.kicker : towerTitle(bestFloor))}</span>
        <span>${escapeHtml(bestLine)}</span>
      </div>
      <div class="tower-wave${tower.boss ? ' boss' : ''}">
        <div class="tower-wave-top">
          <span class="tower-wave-tag">${tower.boss ? 'БОСС' : 'ВОЛНА'}</span>
          <span class="tower-wave-count">${tower.enemyBoard.length} ${fighterWord(tower.enemyBoard.length)}</span>
        </div>
        <div class="tower-wave-name">${escapeHtml(tower.enemyName)}</div>
        <div class="tower-enemy-chips">${enemyChips}</div>
      </div>
      <div class="tower-relic-head"><span>Реликвии</span><b>${tower.relics.length}</b></div>
      <div class="tower-relics">${relicChips}</div>
      <div class="tower-foot">
        <span>${tower.floorsCleared}${floorLimit ? ` / ${floorLimit}` : ''} пройдено</span>
        <span>${tower.bossesDefeated} боссов</span>
        <span>${meta.tokens} пепла</span>
      </div>
    </div>`;

  for (const img of playersPanel.querySelectorAll<HTMLImageElement>('.tower-relic-thumb img')) {
    const thumb = img.parentElement;
    img.addEventListener('error', () => {
      img.remove();
      thumb?.classList.remove('has-art');
    });
  }
}

const SYNERGY_ICON_FALLBACK = 'rune';

function renderSynergies(): void {
  if (!room?.self) return;
  const list = room.self.synergies;
  const sig = JSON.stringify(list);
  if (sig === synergySig) return;
  synergySig = sig;
  const activeCount = list.filter((synergy) => synergy.active).length;
  if (list.length === 0) {
    synergyPanel.innerHTML = `
      <div class="panel-head"><span>Синергии</span><b>0</b></div>
      <div class="synergy-empty">
        <span class="syn-icon muted" aria-hidden="true">${traitIcon(SYNERGY_ICON_FALLBACK)}</span>
        <div><b>Пока пусто</b><p>Выставьте бойцов на поле, чтобы открыть бонусы рас и классов.</p></div>
      </div>`;
    return;
  }
  synergyPanel.innerHTML = `
    <div class="panel-head"><span>Синергии</span><b>${activeCount} / ${list.length}</b></div>
    <div class="synergy-list">
      ${list
        .map((synergy) => {
          const target = synergy.next ?? synergy.threshold ?? Math.max(1, synergy.count);
          const percent = Math.max(0, Math.min(100, (synergy.count / Math.max(1, target)) * 100));
          const effect = synergy.effects[Math.max(0, synergy.tier - 1)] ?? synergy.effects[0] ?? '';
          return `
            <div class="synergy-item ${synergy.active ? 'active' : ''} ${synergy.group} race-${synergy.key}">
              <span class="syn-icon" aria-hidden="true">${traitIcon(synergy.key)}</span>
              <div class="syn-body">
                <div class="syn-line"><b>${escapeHtml(synergy.name)}</b><span>${synergy.count} / ${target}</span></div>
                <div class="syn-bar"><i style="width:${percent.toFixed(1)}%"></i></div>
                <div class="syn-thresholds">${synergy.thresholds
                  .map((value) => `<span class="${synergy.count >= value ? 'on' : ''}">${value}</span>`)
                  .join('')}</div>
                <div class="syn-desc">${escapeHtml(effect)}</div>
              </div>
            </div>`;
        })
        .join('')}
    </div>`;
}

function unitCardMarkup(
  def: UnitDef,
  star: number,
  attributes: string,
  extraClass = '',
  upgradeReady = false,
  previewIndex = -1,
): string {
  const mult = STAR_MULTIPLIER[star] ?? 1;
  const glow = `race-${def.race}`;
  return `
    <button class="unit-card cost-${def.cost} ${glow} ${extraClass}" ${attributes} data-def="${def.id}" data-star="${star}">
      ${upgradeReady ? '<span class="upgrade-tag">Триплет</span>' : ''}
      <span class="cost">${def.cost}</span>
      <div class="unit-stars">${star > 1 ? stars(star) : ''}</div>
      <div class="unit-name">${escapeHtml(def.name)}</div>
      <div class="unit-preview" data-preview-index="${previewIndex}"></div>
      <div class="unit-traits">${traitLabel(def.race, RACE_NAMES[def.race])}<i>·</i>${traitLabel(def.unitClass, CLASS_NAMES[def.unitClass])}</div>
      <div class="unit-stats">
        <span>HP <b>${formatNumber(def.hp * mult)}</b></span>
        <span>ATK <b>${formatNumber(def.attack * mult)}</b></span>
      </div>
      <div class="unit-ability">${escapeHtml(def.ability.name)}</div>
      <span class="buy-tag">Купить · ${def.cost}</span>
    </button>`;
}

function ownedStarOneCount(self: SelfView, defId: string): number {
  let count = 0;
  for (const unit of self.board) {
    if (unit.defId === defId && unit.star === 1) count++;
  }
  for (const unit of self.bench) {
    if (unit.defId === defId && unit.star === 1) count++;
  }
  return count;
}

function renderShop(): void {
  if (!room?.self) return;
  const self = room.self;
  const owned = [...self.board, ...self.bench]
    .filter((unit) => unit.star === 1)
    .map((unit) => unit.defId)
    .sort()
    .join(',');
  const sig = `${self.shop.join('|')}|${self.gold}|${owned}`;
  if (sig === shopSig) return;
  shopSig = sig;
  shopCards.innerHTML = self.shop
    .map((defId, index) => {
      if (!defId) {
        return '<div class="unit-card empty"><div class="unit-name">Пусто</div><div class="unit-traits">слот продан</div></div>';
      }
      const def = getUnitDef(defId);
      const upgradeReady = ownedStarOneCount(self, defId) >= 2;
      const classes = [self.gold < def.cost ? 'poor' : '', upgradeReady ? 'upgrade-ready' : '']
        .filter(Boolean)
        .join(' ');
      return unitCardMarkup(def, 1, `data-buy="${index}"`, classes, upgradeReady, index);
    })
    .join('');
  shopPreview.setUnits(self.shop);
}

function renderBench(): void {
  if (!room?.self) return;
  const self = room.self;
  const sig = `${selectedUid}|${self.bench.map((unit) => `${unit.uid}:${unit.defId}:${unit.star}`).join('|')}`;
  if (sig === benchSig) return;
  benchSig = sig;
  const cards: string[] = [];
  for (let i = 0; i < BENCH_SIZE; i++) {
    const unit = self.bench[i];
    if (!unit) {
      cards.push(`<div class="bench-card empty" data-bench-index="${i}"></div>`);
      continue;
    }
    const def = getUnitDef(unit.defId);
    cards.push(`
      <button class="bench-card race-${def.race} ${selectedUid === unit.uid ? 'selected' : ''}"
        data-bench-uid="${unit.uid}" data-bench-index="${i}" data-def="${def.id}" data-star="${unit.star}"
        title="Перетащите, чтобы поменять местами">
        <span class="bench-preview" data-bench-preview="${i}" aria-hidden="true"></span>
        <span class="bench-stars">${unit.star > 1 ? stars(unit.star) : ''}</span>
        <span class="bench-cost">${def.cost}</span>
        <span class="bench-name">${traitIcon(def.race)}<em>${escapeHtml(def.name)}</em></span>
      </button>`);
  }
  benchCards.innerHTML = cards.join('');
  benchPreview.setUnits(
    Array.from({ length: BENCH_SIZE }, (_, index) => self.bench[index]?.defId ?? null),
    Array.from({ length: BENCH_SIZE }, (_, index) => self.bench[index]?.star ?? 1),
  );
}

function renderSelectedPanel(): void {
  if (!room?.self || room.phase !== 'prep' || !selectedUid) {
    selectedSig = '';
    selectedPanel.classList.add('hidden');
    return;
  }
  const self = room.self;
  const boardUnit = self.board.find((unit) => unit.uid === selectedUid);
  const benchUnit = self.bench.find((unit) => unit.uid === selectedUid);
  const unit = boardUnit ?? benchUnit;
  if (!unit) {
    selectedUid = null;
    selectedSig = '';
    selectedPanel.classList.add('hidden');
    return;
  }
  const sig = `${selectedUid}|${unit.defId}|${unit.star}|${boardUnit ? 'board' : 'bench'}`;
  if (sig === selectedSig) {
    selectedPanel.classList.remove('hidden');
    return;
  }
  selectedSig = sig;
  const def = getUnitDef(unit.defId);
  const mult = STAR_MULTIPLIER[unit.star] ?? 1;
  const refund = def.cost * Math.pow(3, unit.star - 1);
  selectedPanel.classList.remove('hidden');
  selectedPanel.innerHTML = `
    <h3>${escapeHtml(def.name)}</h3>
    <div class="selected-meta"><span>${traitLabel(def.race, RACE_NAMES[def.race])}</span><i>·</i><span>${traitLabel(def.unitClass, CLASS_NAMES[def.unitClass])}</span><i>·</i><span>${stars(unit.star)}</span></div>
    <div class="selected-stats">
      <span>HP ${formatNumber(def.hp * mult)}</span>
      <span>ATK ${formatNumber(def.attack * mult)}</span>
      <span>ARM ${def.armor}</span>
    </div>
    <div class="selected-ability"><b>${escapeHtml(def.ability.name)}.</b> ${escapeHtml(def.ability.description)}</div>
    <div class="selected-actions">
      ${boardUnit ? '<button class="btn" data-selected-action="bench" type="button">На скамью</button>' : ''}
      <button class="btn" data-selected-action="sell" type="button">Продать +${refund}</button>
    </div>`;
}

function renderBattleResult(): void {
  if (
    !battle?.result ||
    !room ||
    !room.self?.alive ||
    (room.phase !== 'combat' && room.phase !== 'result')
  ) {
    resultSig = '';
    battleResult.classList.add('hidden');
    return;
  }
  const self = room.self;
  const damageTaken = self.lastDamage;
  const damageDealt = self.lastDamageDealt ?? 0;
  const goldEarned = self.lastGoldEarned ?? 0;
  const sig = `${battle.result}|${battle.opponentName}|${room.phase}|${damageTaken}|${damageDealt}|${goldEarned}`;
  if (sig === resultSig) {
    battleResult.classList.remove('hidden');
    return;
  }
  resultSig = sig;

  const outcome = battle.result;
  const word = outcome === 'win' ? 'Победа' : outcome === 'loss' ? 'Поражение' : 'Ничья';
  const art = outcome === 'win' ? '/img/win.png' : outcome === 'loss' ? '/img/loss.png' : '';

  const damage = outcome === 'win' ? damageDealt : damageTaken;
  const damageLabel = outcome === 'win' ? 'урон по врагу' : outcome === 'loss' ? 'урон по вам' : 'урон';
  const damageTile =
    damage > 0
      ? `<div class="result-stat damage ${outcome === 'win' ? 'dealt' : 'taken'}">
          <span class="res-icon heart" aria-hidden="true"></span>
          <span class="result-stat-copy">
            <small>${damageLabel}</small>
            <b>−${damage}</b>
          </span>
        </div>`
      : '';
  const goldTile =
    goldEarned > 0
      ? `<div class="result-stat gold">
          <span class="res-icon coin" aria-hidden="true"></span>
          <span class="result-stat-copy">
            <small>золото за раунд</small>
            <b>+${goldEarned}</b>
          </span>
        </div>`
      : '';

  battleResult.className = `battle-result ${outcome}${art ? ' has-art' : ''}`;
  battleResult.innerHTML = `
    ${
      art
        ? `<div class="result-art">
            <img class="result-art-img" src="${art}" alt="${word}" draggable="false" />
            <div class="result-word">${word}</div>
          </div>`
        : `<div class="result-word result-word-plain">${word}</div>`
    }
    <div class="result-report">
      <div class="result-opponent">
        <span>соперник</span>
        <b>${escapeHtml(battle.opponentName)}</b>
      </div>
      <div class="result-stats">${damageTile}${goldTile}</div>
    </div>`;
}

function renderPhaseBanner(): void {
  if (!room) return;
  const observing = room.self?.alive === false;
  const lastResult = room.self?.lastResult ?? null;
  const lastDamage = room.self?.lastDamage ?? 0;
  const sig = `${room.phase}|${room.round}|${room.opponentName ?? ''}|${observing}|${lastResult}|${lastDamage}`;
  if (sig === phaseSig) return;
  phaseSig = sig;
  if (room.tower) {
    const tower = room.tower;
    if (room.phase === 'relic') {
      phaseBanner.innerHTML = `<div class="banner-main">Реликвия</div><div class="banner-sub">Этаж ${tower.floor} пройден · выберите награду</div>`;
    } else if (room.phase === 'prep') {
      phaseBanner.innerHTML = `<div class="banner-main">${tower.boss ? 'Босс башни' : 'Подготовка'}</div><div class="banner-sub">Этаж ${tower.floor} · ${escapeHtml(tower.enemyName)}</div>`;
    } else if (room.phase === 'combat') {
      phaseBanner.innerHTML = `<div class="banner-main">Бой</div><div class="banner-sub">Этаж ${tower.floor} · ${escapeHtml(tower.enemyName)}</div>`;
    } else if (room.phase === 'result') {
      const resultWord = lastResult === 'win' ? 'этаж пройден' : lastResult ? 'поражение · −1 сердце' : '';
      phaseBanner.innerHTML = `<div class="banner-main">Итоги этажа ${tower.floor}</div>${resultWord ? `<div class="banner-sub">${resultWord}</div>` : ''}`;
    } else {
      phaseBanner.innerHTML = '';
    }
    return;
  }
  if (observing) {
    phaseBanner.innerHTML = `<div class="banner-main">Наблюдение</div><div class="banner-sub">Раунд ${room.round}</div>`;
  } else if (room.phase === 'prep') {
    const opponent = room.opponentName
      ? ` · соперник: ${escapeHtml(room.opponentName)}`
      : '';
    phaseBanner.innerHTML = `<div class="banner-main">Подготовка</div><div class="banner-sub">Раунд ${room.round}${opponent}</div>`;
  } else if (room.phase === 'combat') {
    phaseBanner.innerHTML = `<div class="banner-main">Бой</div><div class="banner-sub">против ${escapeHtml(room.opponentName ?? 'неизвестного соперника')}</div>`;
  } else if (room.phase === 'result') {
    const resultWord = lastResult === 'win' ? 'победа' : lastResult === 'loss' ? 'поражение' : lastResult === 'draw' ? 'ничья' : '';
    const damageText = lastResult && lastResult !== 'win' && lastDamage > 0 ? ` · −${lastDamage} ${livesWord(lastDamage)}` : '';
    const recap = resultWord ? `<div class="banner-sub">${resultWord}${damageText}</div>` : '';
    phaseBanner.innerHTML = `<div class="banner-main">Итоги раунда</div>${recap}`;
  } else {
    phaseBanner.innerHTML = '';
  }
}

function renderLobby(): void {
  if (!room) return;
  syncMapLabels();
  byId('roomName').textContent = room.name;
  byId('roomCode').textContent = room.code;
  byId('lobbyCount').textContent = `${room.players.length} / ${room.settings.maxPlayers}`;
  const me = room.players.find((player) => player.id === room?.selfId);
  const isHost = room.hostId === room.selfId;

  const slots: string[] = [];
  for (let i = 0; i < room.settings.maxPlayers; i++) {
    const player = room.players[i];
    if (!player) {
      slots.push('<div class="player-slot empty"><span>Свободное место</span></div>');
      continue;
    }
    const classes = ['player-slot'];
    if (player.id === room.selfId) classes.push('self');
    if (player.isBot) classes.push('bot');
    const role = player.isBot ? 'Бот' : player.host ? 'Хозяин зала' : 'Игрок';
    slots.push(`
      <div class="${classes.join(' ')}">
        <div class="player-avatar">${escapeHtml(player.name.slice(0, 1).toUpperCase())}</div>
        <div class="player-slot-info">
          <b>${escapeHtml(player.name)}</b>
          <span>${role}${player.id === room.selfId ? ' · вы' : ''}</span>
        </div>
        <span class="ready-pill ${player.ready || player.isBot ? '' : 'not'}">${player.isBot || player.ready ? 'готов' : 'не готов'}</span>
      </div>`);
  }
  lobbyPlayers.innerHTML = slots.join('');

  const settings = room.settings;
  const settingsTiles: [string, string][] = [
    ['Игроки', String(settings.maxPlayers)],
    ['Старт. золото', String(settings.startingGold)],
    ['Старт. уровень', String(settings.startingLevel)],
    ['Жизни', String(settings.startingLives)],
    ['Подготовка', `${settings.prepSeconds} сек`],
    ['Раунды', String(settings.maxRounds)],
    ['Боты', settings.aiFill ? 'добивают' : 'нет'],
    ['Доступ', settings.privateLobby ? 'по коду' : 'публичный'],
  ];
  lobbySettings.innerHTML = settingsTiles
    .map(([label, value]) => `<div class="setting-tile"><span>${label}</span><b>${value}</b></div>`)
    .join('');

  readyBtn.textContent = me?.ready ? 'Не готов' : 'Готов';
  readyBtn.disabled = false;
  startBtn.classList.toggle('hidden', !isHost);
  if (isHost) {
    const unready = room.players.filter((player) => !player.isBot && player.id !== room!.hostId && !player.ready);
    startBtn.disabled = unready.length > 0 || (room.players.length < 2 && !settings.aiFill);
  }
  if (isHost) {
    if (room.players.length < 2 && !settings.aiFill) {
      lobbyHint.textContent = 'Нужен ещё игрок или включите добивание ботами.';
    } else if (room.players.some((player) => !player.isBot && player.id !== room!.hostId && !player.ready)) {
      lobbyHint.textContent = 'Дождитесь готовности всех игроков.';
    } else if (settings.aiFill) {
      lobbyHint.textContent = 'Свободные места займут боты. Можно начинать.';
    } else {
      lobbyHint.textContent = 'Все готовы. Запускайте матч.';
    }
  } else {
    lobbyHint.textContent = me?.ready ? 'Вы готовы. Ждём хозяина зала.' : 'Нажмите «Готов», когда закончите с настройкой.';
  }
}

function renderLobbyList(lobbies: { code: string; name: string; hostName: string; players: number; maxPlayers: number; aiFill: boolean }[]): void {
  if (lobbies.length === 0) {
    lobbyList.innerHTML = '<div class="empty-state">Пока нет открытых лобби.<br />Создайте своё!</div>';
    return;
  }
  lobbyList.innerHTML = lobbies
    .map(
      (lobby) => `
        <div class="lobby-row">
          <div>
            <div class="lobby-code">${escapeHtml(lobby.code)}</div>
            <small>${lobby.players}/${lobby.maxPlayers}${lobby.aiFill ? ' · ИИ' : ''}</small>
          </div>
          <div>
            <div class="lobby-name">${escapeHtml(lobby.name)}</div>
            <small>хозяин: ${escapeHtml(lobby.hostName)}</small>
          </div>
          <button class="btn" data-join="${escapeHtml(lobby.code)}" type="button">Войти</button>
        </div>`,
    )
    .join('');
}

function openCreateScreen(): void {
  if (!requireOnline()) return;
  createOrigin = currentScreen === 'play' ? 'play' : 'menu';
  syncName();
  const roomName = document.querySelector<HTMLInputElement>('#createForm [name="roomName"]');
  if (roomName) roomName.value = `${currentName()}: арена`;
  showScreen('create');
}

function openRulesModal(): void {
  const tower = room?.tower;
  const towerMode = tower ? normalizeTowerMode(tower.mode) : null;
  const towerDef = towerMode ? towerModeConfig(towerMode) : null;
  const towerLimit = tower?.floorLimit ?? towerDef?.floorLimit ?? null;
  uiSound('open');
  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="rulesModal">
      <div class="modal rules-modal">
        <h2>${tower ? 'Правила башни' : 'Правила арены'}</h2>
        <p class="modal-sub">${
          tower
            ? towerLimit
              ? `Фиксированный маршрут на ${towerLimit} этажей: волны, сердца и реликвии.`
              : 'Бесконечный забег: волны, сердца и реликвии.'
            : 'Короткая памятка по текущему матчу.'
        }</p>
        <div class="rules-grid">
          ${
            tower
              ? `${
                  towerLimit
                    ? `<div class="rule-card">
            <b>Маршрут</b>
            <p>Пройдите ${towerLimit} этажей. Победа на последнем этаже сразу завершает забег; поражение отнимает сердце и повторяет этаж, а на нуле сердец маршрут провален.</p>
          </div>`
                    : `<div class="rule-card">
            <b>Сердца</b>
            <p>У вас три сердца. Победа поднимает на следующий этаж, поражение отнимает сердце и повторяет этаж. На нуле забег завершается.</p>
          </div>`
                }
          <div class="rule-card">
            <b>Реликвии</b>
            <p>Каждые три этажа вы выбираете одну из трёх реликвий. Они усиливают весь отряд до конца забега.</p>
          </div>
          <div class="rule-card">
            <b>Награды</b>
            <p>${
              towerLimit
                ? `За полное прохождение раз в сутки выдаётся основная награда — опыт профиля и пепел. Повторное прохождение в тот же день и прогресс без победы приносят уменьшенную награду.`
                : 'За этажи начисляются опыт и пепел, дополнительный пепел — за новый рекорд и боссов. После дневного лимита награда снижается.'
            }</p>
          </div>`
              : ''
          }
          <div class="rule-card">
            <b>Экономика</b>
            <p>Каждый раунд вы получаете базовое золото, проценты с накоплений, бонус за серию и +1 за победу.</p>
          </div>
          <div class="rule-card">
            <b>Магазин</b>
            <p>Пять бойцов. Обновление стоит 2 золота, опыт — 4. Замок сохраняет магазин на следующий раунд.</p>
          </div>
          <div class="rule-card">
            <b>Объединение</b>
            <p>Три одинаковых бойца одного уровня объединяются в бойца следующей звезды. Подсвеченные карточки подскажут триплет.</p>
          </div>
          <div class="rule-card">
            <b>Бой</b>
            <p>Бойцы действуют автоматически. Побеждает отряд, который уничтожит соперника. Ничья ранит обоих.</p>
          </div>
          <div class="rule-card">
            <b>Жизни</b>
            <p>Поражение отнимает жизни. На нуле вы выбываете, но можете наблюдать за матчем до конца.</p>
          </div>
          <div class="rule-card">
            <b>Синергии</b>
            <p>Расы и классы на поле открывают бонусы при достижении порогов. Следите за панелью синергий.</p>
          </div>
          <div class="rule-card">
            <b>Сдача</b>
            <p>Кнопка «Сдаться» сразу завершает ваш матч и фиксирует текущее место. Отменить сдачу нельзя.</p>
          </div>
          <div class="rule-card">
            <b>Победа</b>
            <p>Последний выживший игрок занимает первое место. Общий пул бойцов не даёт собрать всё одним игрокам.</p>
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn btn-primary" id="closeRules" type="button">Понятно</button>
        </div>
      </div>
    </div>`;
  byId('closeRules').addEventListener('click', closeModal);
  byId('rulesModal').addEventListener('click', (event) => {
    if ((event.target as HTMLElement).id === 'rulesModal') closeModal();
  });
}

function openSurrenderModal(): void {
  if (!room?.self?.alive || room.phase === 'finished') return;
  const tower = room.tower;
  uiSound('open');
  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="surrenderModal">
      <div class="modal confirm-modal">
        <h2>${tower ? 'Завершить забег?' : 'Сдаться?'}</h2>
        <p class="modal-sub">${
          tower
            ? `Забег закончится на этаже ${tower.floor}${tower.floorLimit ? ` из ${tower.floorLimit}` : ''}. Награды за пройденные этажи сохранятся, но вернуться к этому забегу нельзя.`
            : 'Вы сразу выбудете из матча. Текущее место будет зафиксировано, вернуться в этот бой нельзя.'
        }</p>
        <div class="modal-actions">
          <button class="btn" id="cancelSurrender" type="button">Остаться</button>
          <button class="btn btn-danger" id="confirmSurrender" type="button">${tower ? 'Завершить' : 'Сдаться'}</button>
        </div>
      </div>
    </div>`;
  byId('cancelSurrender').addEventListener('click', closeModal);
  byId('confirmSurrender').addEventListener('click', () => {
    closeModal();
    surrenderPending = true;
    surrenderBtn.disabled = true;
    net.send({ type: 'surrender' });
  });
  byId('surrenderModal').addEventListener('click', (event) => {
    if ((event.target as HTMLElement).id === 'surrenderModal') closeModal();
  });
}

let lastUiSoundAt = 0;
function uiSound(kind: 'tap' | 'open' | 'close' | 'place' | 'pickup' | 'buy' | 'sell' | 'reroll' | 'lock' | 'xp' | 'select' | 'warn' | 'chime' | 'error' | 'thunk' | 'starUp' | 'shopCall' = 'tap'): void {
  const now = performance.now();
  if (now - lastUiSoundAt < 40) return;
  lastUiSoundAt = now;
  switch (kind) {
    case 'open': Sound.open(); break;
    case 'close': Sound.close(); break;
    case 'place': Sound.place(); break;
    case 'pickup': Sound.pickup(); break;
    case 'buy': Sound.buy(); break;
    case 'sell': Sound.sell(); break;
    case 'reroll': Sound.reroll(); break;
    case 'lock': Sound.lock(); break;
    case 'xp': Sound.xp(); break;
    case 'select': Sound.select(); break;
    case 'warn': Sound.warn(); break;
    case 'chime': Sound.chime(); break;
    case 'error': Sound.error(); break;
    case 'thunk': Sound.thunk(); break;
    case 'starUp': Sound.starUp(); break;
    case 'shopCall': Sound.shopCall(); break;
    default: Sound.blip(); break;
  }
}
function uiBlip(): void { uiSound('tap'); }

function closeModal(): void {
  if (modalRoot.innerHTML) {
    uiSound('close');
    destroyStoreCardSparks();
    modalRoot.innerHTML = '';
  }
}

// ---------- Auth, profile and settings ----------

let authMode: 'login' | 'register' = 'login';

function renderAuthRankCard(): void {
  const xp = playerXp();
  const level = levelForXp(xp);
  const rank = rankForLevel(level);
  authRankCard.style.setProperty('--rank-tone', rank.tone);
  authRankCard.innerHTML = `
    <span class="auth-rank-art">
      <img src="${rank.image}" alt="" draggable="false" />
      <b class="auth-rank-level">${level}</b>
    </span>
    <span class="auth-rank-copy">
      <small>Ваш ранг</small>
      <b>${rank.id} · ${rank.name}</b>
      <span>${xp % XP_PER_LEVEL} / ${XP_PER_LEVEL} XP до следующего уровня</span>
    </span>`;
}

function setAuthMode(mode: 'login' | 'register'): void {
  authMode = mode;
  for (const tab of document.querySelectorAll<HTMLElement>('[data-auth-mode]')) {
    tab.classList.toggle('active', tab.dataset.authMode === mode);
  }
  authRankCard.classList.toggle('hidden', mode === 'login');
  authSubmit.textContent = mode === 'login' ? 'Войти' : 'Создать профиль';
  authMessage.textContent = '';
  authMessage.className = 'auth-message';
}

function findAccount(name: string): LocalProfile | null {
  const needle = name.trim().toLowerCase();
  return loadAccounts().find((account) => account.name.toLowerCase() === needle) ?? null;
}

function commitProfile(name: string, avatarId: string): string {
  const clean = name.trim().slice(0, 18) || 'Странник';
  const avatar = AVATARS.some((entry) => entry.id === avatarId) ? avatarId : AVATARS[0].id;
  playerNameInput.value = clean;
  localStorage.setItem('afterchess.name', clean);
  localStorage.setItem('afterchess.avatar', avatar);
  localStorage.setItem(PROFILE_KEY, JSON.stringify({ name: clean, avatar }));
  const accounts = loadAccounts();
  const index = accounts.findIndex((account) => account.name.toLowerCase() === clean.toLowerCase());
  const entry: LocalProfile = { name: clean, avatar };
  if (index >= 0) accounts[index] = entry;
  else accounts.push(entry);
  saveAccounts(accounts);
  syncNameLabels();
  if (net.playerId) net.send({ type: 'set_name', name: clean });
  return clean;
}

function enterWithProfile(name: string, avatarId: string): void {
  commitProfile(name, avatarId);
  authMessage.textContent = '';
  net.connect(currentName(), levelForXp(playerXp()));
  showScreen('menu');
}

function clearActiveProfile(): void {
  localStorage.removeItem(PROFILE_KEY);
  localStorage.removeItem('afterchess.name');
  localStorage.removeItem('afterchess.avatar');
  localStorage.removeItem(AVATAR_PHOTO_KEY);
  playerNameInput.value = '';
}

function logoutToAuth(): void {
  closeModal();
  cancelMatchLoading();
  clearMatchIntro();
  net.resetIdentity();
  clearActiveProfile();
  setupAuth();
  showScreen('auth');
}

function setupAuth(): void {
  const profile = rememberedProfile();
  const accounts = loadAccounts();
  renderAuthRankCard();
  authNameInput.value = profile?.name ?? accounts[0]?.name ?? '';
  authContinue.classList.toggle('hidden', !profile);
  if (profile) authContinue.textContent = `Продолжить как ${profile.name}`;
  setAuthMode(accounts.length === 0 ? 'register' : 'login');
}

/** Profile editor: nickname, photo and rank showcase. */
function openProfileModal(): void {
  uiSound('open');
  const selected = storedAvatarId();
  let pendingPhoto = storedAvatarPhoto();
  const xp = playerXp();
  const level = levelForXp(xp);
  const rank = rankForLevel(level);
  const nextRank = nextRankFor(rank);
  const inLevel = xp % XP_PER_LEVEL;
  const progressLabel = nextRank
    ? `до ${nextRank.id} · ${nextRank.name}: ${Math.max(0, nextRank.minLevel - level)} ур.`
    : 'высший ранг';
  const ladder = RANKS.map((entry) => {
    const reached = level >= entry.minLevel;
    const current = entry.id === rank.id;
    const higher = nextRankFor(entry);
    const range = higher ? `${entry.minLevel}–${higher.minLevel - 1}` : `${entry.minLevel}+`;
    const state = current ? 'сейчас' : reached ? 'пройден' : '';
    return `<div class="rank-step${current ? ' current' : ''}${reached ? ' reached' : ''}"
      style="--rank-tone:${entry.tone}" title="${entry.id} · ${entry.name} — ${range} ур.">
      <span class="rank-step-art-wrap">
        <img class="rank-step-art" src="${entry.image}" alt="" draggable="false" />
      </span>
      <span class="rank-step-copy"><b>${entry.id} · ${entry.name}</b><small>${range} ур.</small></span>
      <em class="rank-step-tag">${state}</em>
    </div>`;
  }).join('');
  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="profileModal">
      <div class="modal profile-modal profile-modal-v2">
        <header class="modal-head">
          <div class="profile-heading">
            <h2>Профиль</h2>
            <p class="profile-heading-sub">
              ${rank.id} · ${rank.name} <i>·</i> уровень ${level} <i>·</i> ${inLevel}/${XP_PER_LEVEL} XP
            </p>
          </div>
          <button class="menu-orb tiny" id="closeProfile" type="button" aria-label="Закрыть" title="Закрыть">
            <span class="orb-glyph close" aria-hidden="true"></span>
          </button>
        </header>
        <div class="settings-scroll profile-scroll">
          <div class="profile-grid-v2">
            <div class="profile-hero">
              <button class="profile-avatar-btn${pendingPhoto ? ' has-photo' : ''}" id="profileAvatarBtn" type="button"
                style="--avatar-tone:${rank.tone};--rank-tone:${rank.tone}" aria-label="Изменить аватар">
                ${pendingPhoto
                  ? `<img class="avatar-photo" src="${pendingPhoto}" alt="" />`
                  : `<img class="profile-rank-avatar" src="${rank.image}" alt="" draggable="false" />`}
                <span class="settings-avatar-rank-badge" aria-hidden="true">
                  <img src="${rank.image}" alt="" draggable="false" />
                </span>
                <span class="profile-avatar-edit-hint">Изменить</span>
              </button>
              <input id="profileAvatarFile" class="visually-hidden" type="file" accept="image/*" />
              <label class="form-field profile-name-field">
                <span>Позывной</span>
                <input id="profileNameInput" maxlength="18" autocomplete="nickname" value="${escapeHtml(playerNameInput.value || 'Странник')}" />
              </label>
              <div class="rank-card profile-rank-card" data-rank="${rank.id}" style="--rank-tone:${rank.tone}">
                <div class="rank-art-frame">
                  <img class="rank-art" src="${rank.image}" alt="${rank.id} · ${rank.name}" draggable="false" />
                  <span class="rank-art-level">${level}</span>
                </div>
                <div class="rank-copy">
                  <span class="rank-eyebrow">Ранг профиля · уровень ${level}</span>
                  <h3 class="rank-title">${rank.name} <b>${rank.id}</b></h3>
                  <p class="rank-blurb">${rank.blurb}</p>
                  <div class="rank-progress" role="progressbar" aria-label="Опыт уровня"
                    aria-valuemin="0" aria-valuemax="100" aria-valuenow="${inLevel}">
                    <span class="rank-progress-track"><i style="width:${inLevel}%"></i></span>
                    <span class="rank-progress-label">
                      <b>${inLevel} / ${XP_PER_LEVEL} XP</b>
                      <span>${progressLabel}</span>
                    </span>
                  </div>
                </div>
              </div>
            </div>
            <div class="profile-ladder-wrap">
              <div class="settings-section-head"><h3>Путь рангов</h3><small>6 ступеней</small></div>
              <div class="rank-ladder" aria-label="Лестница рангов">${ladder}</div>
              <p class="rank-ladder-hint">С ростом вашего ранга растёт и уровень мышления ботов: F–E — простой, D–C — продвинутый, B–A — сильный.</p>
            </div>
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn btn-danger profile-logout-btn" id="logoutProfile" type="button">Выйти / сменить</button>
          <button class="btn" id="cancelProfile" type="button">Отмена</button>
          <button class="btn btn-primary" id="saveProfile" type="button">Сохранить</button>
        </div>
        <div class="avatar-micro-modal hidden" id="avatarMicroModal" role="dialog" aria-label="Фото профиля">
          <div class="avatar-micro-modal-inner">
            <button class="btn" id="avatarUploadBtn" type="button">Загрузить фото</button>
            <button class="btn" id="avatarRemoveBtn" type="button"${pendingPhoto ? '' : ' disabled'}>Убрать фото</button>
            <button class="btn" id="avatarMicroClose" type="button">Закрыть</button>
          </div>
        </div>
      </div>
    </div>`;

  const avatarBtn = byId<HTMLButtonElement>('profileAvatarBtn');
  const nameInput = byId<HTMLInputElement>('profileNameInput');
  const fileInput = byId<HTMLInputElement>('profileAvatarFile');
  const avatarMicroModal = byId('avatarMicroModal');
  const avatarUploadBtn = byId<HTMLButtonElement>('avatarUploadBtn');
  const avatarRemoveBtn = byId<HTMLButtonElement>('avatarRemoveBtn');
  applyAvatarFrame(avatarBtn, getEquippedFrame());

  const renderPreview = (): void => {
    avatarBtn.style.setProperty('--avatar-tone', rank.tone);
    avatarBtn.style.setProperty('--rank-tone', rank.tone);
    avatarBtn.classList.toggle('has-photo', Boolean(pendingPhoto));
    const art = pendingPhoto
      ? `<img class="avatar-photo" src="${pendingPhoto}" alt="" />`
      : `<img class="profile-rank-avatar" src="${rank.image}" alt="" draggable="false" />`;
    avatarBtn.innerHTML = `${art}
      <span class="settings-avatar-rank-badge" aria-hidden="true">
        <img src="${rank.image}" alt="" draggable="false" />
      </span>
      <span class="profile-avatar-edit-hint">Изменить</span>`;
    avatarRemoveBtn.disabled = !pendingPhoto;
    applyAvatarFrame(avatarBtn, getEquippedFrame());
  };

  const profileModalEl = byId('profileModal');
  const profileCardEl = profileModalEl.querySelector<HTMLElement>('.profile-modal-v2');

  const positionAvatarMicroModal = (event: MouseEvent): void => {
    if (!profileCardEl) return;
    const cardRect = profileCardEl.getBoundingClientRect();
    const popW = avatarMicroModal.offsetWidth || 180;
    const popH = avatarMicroModal.offsetHeight || 140;
    let left = event.clientX - cardRect.left + 8;
    let top = event.clientY - cardRect.top + 8;
    left = Math.max(8, Math.min(left, cardRect.width - popW - 8));
    top = Math.max(8, Math.min(top, cardRect.height - popH - 8));
    avatarMicroModal.style.left = `${left}px`;
    avatarMicroModal.style.top = `${top}px`;
  };

  const openAvatarMicroModal = (event: MouseEvent): void => {
    renderPreview();
    avatarMicroModal.classList.remove('hidden');
    positionAvatarMicroModal(event);
  };
  const closeAvatarMicroModal = (): void => {
    avatarMicroModal.classList.add('hidden');
  };

  avatarBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    if (avatarMicroModal.classList.contains('hidden')) openAvatarMicroModal(event);
    else closeAvatarMicroModal();
  });
  byId('avatarMicroClose').addEventListener('click', closeAvatarMicroModal);
  profileModalEl.addEventListener('click', (event) => {
    if (avatarMicroModal.classList.contains('hidden')) return;
    const target = event.target as Node;
    if (!avatarMicroModal.contains(target) && !avatarBtn.contains(target)) {
      closeAvatarMicroModal();
    }
  });
  avatarUploadBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    shrinkAvatarFile(file)
      .then((dataUrl) => {
        pendingPhoto = dataUrl;
        renderPreview();
        closeAvatarMicroModal();
      })
      .catch(() => toast('Не удалось прочитать изображение.', 'error'));
  });
  avatarRemoveBtn.addEventListener('click', () => {
    pendingPhoto = '';
    renderPreview();
    Sound.thunk();
  });

  const close = (): void => closeModal();
  byId('closeProfile').addEventListener('click', close);
  byId('cancelProfile').addEventListener('click', close);
  byId('logoutProfile').addEventListener('click', logoutToAuth);
  byId('saveProfile').addEventListener('click', () => {
    saveAvatarPhoto(pendingPhoto);
    commitProfile(nameInput.value, selected);
    closeModal();
    toast('Профиль сохранён.', 'success');
  });
  byId('profileModal').addEventListener('click', (event) => {
    if ((event.target as HTMLElement).id === 'profileModal') closeModal();
  });
}

/** Game settings: audio, camera shake and developer tools. */
function openGameSettingsModal(): void {
  uiSound('open');
  const currentMapName = mapOption(currentMap).name;
  const toggleRow = (
    key: keyof GameSettings,
    title: string,
    description: string,
  ): string => `
    <label class="setting-row">
      <span class="setting-copy"><b>${title}</b><small>${description}</small></span>
      <input type="checkbox" data-setting="${key}" ${gameSettings[key] ? 'checked' : ''} />
      <span class="setting-switch" aria-hidden="true"><i></i></span>
    </label>`;
  const soundBlock = (
    toggleKey: keyof GameSettings,
    volumeKey: keyof GameSettings,
    title: string,
    description: string,
  ): string => {
    const volume = Math.round(Number(gameSettings[volumeKey]) * 100);
    return `
    <div class="setting-block">
      <label class="setting-row">
        <span class="setting-copy"><b>${title}</b><small>${description}</small></span>
        <input type="checkbox" data-setting="${toggleKey}" ${gameSettings[toggleKey] ? 'checked' : ''} />
        <span class="setting-switch" aria-hidden="true"><i></i></span>
      </label>
      <div class="setting-volume">
        <span class="setting-volume-label">Громкость</span>
        <input class="setting-range" type="range" min="0" max="100" step="1" value="${volume}" data-volume="${volumeKey}" />
        <b class="setting-volume-value" data-volume-value="${volumeKey}">${volume}%</b>
      </div>
    </div>`;
  };
  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="gameSettingsModal">
      <div class="modal settings-modal game-settings-modal">
        <header class="modal-head">
          <h2>Настройки</h2>
          <button class="menu-orb tiny" id="closeGameSettings" type="button" aria-label="Закрыть" title="Закрыть">
            <span class="orb-glyph close" aria-hidden="true"></span>
          </button>
        </header>
        <div class="settings-scroll">
          <div class="settings-columns">
            <section class="settings-column">
              <div class="settings-section-head">
                <h3>Звук</h3>
                <small>музыка и эффекты</small>
              </div>
              <div class="settings-stack settings-sound-stack">
                ${soundBlock('music', 'musicVolume', 'Музыка', 'Меню и боевая фаза')}
                ${soundBlock('uiSounds', 'uiVolume', 'Звуки интерфейса', 'Клики, кнопки и действия UI')}
                ${soundBlock('hoverSounds', 'hoverVolume', 'Звуки наведения', 'Ховеры по интерактивным элементам')}
                ${soundBlock('unitSounds', 'unitVolume', 'Звуки юнитов', 'Атаки, способности и бойцы')}
              </div>
            </section>
            <section class="settings-column">
              <div class="settings-section-head"><h3>Камера и эффекты</h3></div>
              <div class="settings-stack">
                ${toggleRow('cameraShake', 'Тряска камеры', 'Отдача от мощных способностей в бою')}
              </div>
              <div class="settings-section-head settings-section-head-spaced"><h3>О игре</h3></div>
              <div class="settings-meta">
                <div class="setting-tile"><span>Сервер</span><b id="settingsConnection">${connectionBadge.textContent ?? 'Соединение...'}</b></div>
                <div class="setting-tile"><span>Доска</span><b>${escapeHtml(currentMapName)}</b></div>
                <div class="setting-tile"><span>Версия</span><b>0.5.0</b></div>
              </div>
            </section>
            <section class="settings-column">
              <div class="settings-section-head"><h3>Инструменты</h3></div>
              <div class="settings-stack">
                <a class="tool-card panel" href="/tools/map-lab/" target="_blank" rel="noreferrer">
                  <span class="tool-icon map" aria-hidden="true"></span>
                  <b>Map Lab ↗</b>
                  <small>Редактор карт и окружения.</small>
                </a>
                <a class="tool-card panel" href="/tools/unit-lab/" target="_blank" rel="noreferrer">
                  <span class="tool-icon unit" aria-hidden="true"></span>
                  <b>Unit Lab ↗</b>
                  <small>Бойцы, модели и характеристики.</small>
                </a>
              </div>
            </section>
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn btn-primary" id="doneGameSettings" type="button">Готово</button>
        </div>
      </div>
    </div>`;

  for (const input of modalRoot.querySelectorAll<HTMLInputElement>('[data-setting]')) {
    input.addEventListener('change', () => {
      const key = input.dataset.setting as keyof GameSettings | undefined;
      if (!key) return;
      gameSettings = { ...gameSettings, [key]: input.checked };
      saveGameSettings();
      applyGameSettings();
    });
  }

  for (const range of modalRoot.querySelectorAll<HTMLInputElement>('[data-volume]')) {
    range.addEventListener('input', () => {
      const key = range.dataset.volume as keyof GameSettings | undefined;
      if (!key) return;
      const value = Math.min(100, Math.max(0, Number(range.value)));
      gameSettings = { ...gameSettings, [key]: value / 100 } as GameSettings;
      const label = modalRoot.querySelector<HTMLElement>(`[data-volume-value="${key}"]`);
      if (label) label.textContent = `${Math.round(value)}%`;
      saveGameSettings();
      applyGameSettings();
    });
  }

  const close = (): void => closeModal();
  byId('closeGameSettings').addEventListener('click', close);
  byId('doneGameSettings').addEventListener('click', close);
  byId('gameSettingsModal').addEventListener('click', (event) => {
    if ((event.target as HTMLElement).id === 'gameSettingsModal') closeModal();
  });
}

function startQuickMatch(options: { maxPlayers?: number; preset?: 'tower' } = {}): void {
  if (!requireOnline()) return;
  syncName();
  gameOverShown = false;
  towerOverShown = false;
  surrenderPending = false;
  pendingTowerRestart = null;
  pendingTowerModesModal = false;
  net.send({ type: 'quick_play', maxPlayers: options.maxPlayers, preset: options.preset, ownedBots: ownedBotIds() });
}

function startTowerRun(mode: TowerMode = 'endless'): void {
  if (!requireOnline()) return;
  syncName();
  gameOverShown = false;
  towerOverShown = false;
  surrenderPending = false;
  relicModalKey = '';
  pendingTowerRestart = null;
  pendingTowerModesModal = false;
  const towerMode = normalizeTowerMode(mode);
  const meta = loadTowerMeta();
  net.send({
    type: 'quick_play',
    preset: 'tower',
    towerMode,
    towerBestFloor: towerModeBest(meta, towerMode),
    towerUpgrades: getTowerUpgrades(),
  });
}

type StoreMode = 'shop' | 'inventory';

function syncMenuWallet(): void {
  if (menuAshValue) menuAshValue.textContent = String(getAsh());
  if (menuCrystalsValue) menuCrystalsValue.textContent = String(getCrystals());
}
function syncMenuAsh(): void { syncMenuWallet(); }

function walletLabel(): string {
  return `<div class="store-wallet" aria-label="Валюта">
    <span class="store-ash"><i aria-hidden="true">◈</i><b>${getAsh()}</b><small>пепел</small></span>
    <span class="store-ash crystal"><i aria-hidden="true">◆</i><b>${getCrystals()}</b><small>кристаллы</small></span>
  </div>`;
}
function ashLabel(): string { return walletLabel(); }

function storeTabButton(cat: (typeof SHOP_CATEGORIES)[number], active: ShopCategoryId, mode: StoreMode): string {
  return `<button class="store-tab ${active === cat.id ? 'active' : ''}" type="button" data-store-tab="${cat.id}" data-store-mode="${mode}">
    <span class="store-tab-icon" aria-hidden="true">${cat.icon}</span>
    <span class="store-tab-copy"><b>${escapeHtml(cat.name)}</b><small>${escapeHtml(cat.subtitle)}</small></span>
  </button>`;
}

let storeCardSparks: LeaderSparks[] = [];

function destroyStoreCardSparks(): void {
  for (const sparks of storeCardSparks) sparks.destroy();
  storeCardSparks = [];
}

function storeItemCard(item: ShopItemDef, state: ReturnType<typeof loadMeta>, mode: StoreMode): string {
  const lvl = ownedLevel(state, item.id);
  const owned = lvl > 0;
  const isBot = item.category === 'bots';
  // Every purchased bot joins the random match pool, so bots are not equipped one at a time.
  const equipped = !isBot && isEquipped(state, item.id);
  const active = equipped || (isBot && owned);
  const maxed = lvl >= item.maxLevel;
  const isUpgrade = item.category === 'tower' && !!item.upgrade;
  const price = isUpgrade ? towerUpgradePrice(item, lvl) : item.price;
  const currency = item.currency;
  const canAfford = getCurrency(currency) >= price;
  const glyph = currencyGlyph(currency);
  const buyDisabled = item.comingSoon || maxed || (!canAfford && !owned);
  const statusClass = active ? 'is-equipped' : owned ? 'is-owned' : '';
  const tag = item.tag ? `<span class="store-tag">${escapeHtml(item.tag)}</span>` : '';
  const soon = item.comingSoon ? `<span class="store-tag soon">СКОРО</span>` : '';
  const previewBtn =
    item.category === 'frames' || item.category === 'streaks'
      ? `<button class="store-preview-btn" type="button" data-store-preview="${item.id}" aria-label="Предпросмотр" title="Предпросмотр">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/>
            <circle cx="12" cy="12" r="2.7"/>
          </svg>
        </button>`
      : '';

  let progress = '';
  let action = '';

  if (isUpgrade) {
    const pips = Array.from({ length: item.maxLevel }, (_, i) =>
      `<i class="${i < lvl ? 'on' : ''}"></i>`,
    ).join('');
    const effect = lvl > 0 ? describeTowerUpgradeEffect(item, lvl) : '';
    const next = !maxed ? describeTowerUpgradeEffect(item, lvl + 1) : 'Максимальный уровень';
    progress = `
      <div class="store-upgrade">
        <div class="store-pips" aria-label="Уровень ${lvl} из ${item.maxLevel}">${pips}</div>
        <div class="store-upgrade-meta"><span>Ур. ${lvl}/${item.maxLevel}</span>${effect ? `<small>${escapeHtml(effect)}</small>` : ''}</div>
      </div>
      <div class="store-next"><span>${maxed ? 'Улучшено полностью' : 'Следующий уровень'}</span><b>${escapeHtml(next)}</b></div>`;
    if (mode === 'shop') {
      action = maxed
        ? `<span class="store-state owned">Максимум</span>`
        : `<button class="btn btn-primary store-buy ${currency === 'crystals' ? 'is-crystal' : 'is-ash'}" type="button" data-store-buy="${item.id}" ${!canAfford ? 'disabled' : ''}>
            <span>Улучшить</span><b>${price} ${glyph}</b>
          </button>`;
    } else {
      if (maxed) {
        action = `<span class="store-state">Максимум</span>`;
      } else if (owned) {
        action = `<div class="store-inv-upgrade"><button class="btn btn-primary store-buy" type="button" data-store-switch="shop">Улучшить</button></div>`;
      } else {
        action = `<span class="store-state">Не куплено</span>`;
      }
    }
  } else {
    if (mode === 'shop') {
      if (isBot && owned) {
        action = `<span class="store-state equipped">В пуле соперников</span>`;
      } else if (equipped) {
        action = `<span class="store-state equipped">Экипировано</span>`;
      } else if (owned) {
        action = `<button class="btn store-equip" type="button" data-store-equip="${item.id}">Экипировать</button>`;
      } else if (item.comingSoon) {
        action = `<span class="store-state soon">Скоро</span>`;
      } else {
        action = `<button class="btn btn-primary store-buy ${currency === 'crystals' ? 'is-crystal' : 'is-ash'}" type="button" data-store-buy="${item.id}" ${!canAfford ? 'disabled' : ''}>
            <span>Купить</span><b>${price} ${glyph}</b>
          </button>`;
      }
    } else {
      if (isBot && owned) action = `<span class="store-state equipped">В пуле соперников</span>`;
      else if (equipped) action = `<span class="store-state equipped">Экипировано</span>`;
      else if (owned) action = `<button class="btn btn-primary store-equip" type="button" data-store-equip="${item.id}">Экипировать</button>`;
      else action = `<span class="store-state">Не куплено</span>`;
    }
  }

  let artInner = `<span class="store-card-glyph" aria-hidden="true">${item.art}</span>`;
  let artStyle = '';
  if (isUpgrade && item.artImage) {
    artInner = `<img class="store-upgrade-art" src="${item.artImage}" alt="" loading="lazy" decoding="async" /><span class="store-card-glyph" aria-hidden="true">${item.art}</span>`;
  } else if (item.category === 'maps' && item.mapId) {
    const opt = MAP_OPTIONS.find((m) => m.id === item.mapId);
    const doc = getCustomMap(item.mapId);
    const light = opt?.light ?? doc?.theme.tiles.playerLight ?? '#cfd3e8';
    const dark = opt?.dark ?? doc?.theme.tiles.playerDark ?? '#211f30';
    const glow = opt?.glow ?? doc?.theme.accent ?? item.tone;
    artStyle = ` style="--map-light:${light};--map-dark:${dark};--map-glow:${glow}"`;
    artInner = `
      <span class="map-art" aria-hidden="true">
        <span class="map-art-grid"></span>
        <span class="map-art-shade"></span>
      </span>`;
  } else if (item.category === 'bots' && item.botId) {
    const bot = getBotById(item.botId);
    if (bot) {
      artInner = `<img class="store-bot-portrait" src="/img/bot/webp/${bot.portrait}.webp" alt="" loading="lazy" decoding="async" /><span class="store-card-glyph" aria-hidden="true">${item.art}</span>`;
    }
  } else if (item.category === 'frames' && item.frameId) {
    const frameId = normalizeFrameId(item.frameId);
    if (frameId) {
      const rank = rankForLevel(levelForXp(playerXp()));
      const photo = storedAvatarPhoto();
      const avatarImg = photo
        ? `<img class="avatar-photo" src="${photo}" alt="" draggable="false" />`
        : `<img class="profile-rank-avatar" src="${rank.image}" alt="" draggable="false" />`;
      artInner = `
        <div class="store-frame-card-preview" aria-hidden="true">
          <span class="profile-avatar store-frame-card-avatar" style="--rank-tone:${rank.tone}; --avatar-tone:${rank.tone}">
            <span class="avatar-glyph has-cosmetic-frame" data-frame="${frameId}">
              ${avatarImg}
            </span>
          </span>
        </div>`;
    }
  } else if (item.category === 'streaks' && item.streakId) {
    const streakId = normalizeStreakEffectId(item.streakId);
    if (streakId) {
      const previewStreak = 6;
      const name = playerNameInput.value.trim() || 'Странник';
      const level = levelForXp(playerXp());
      const rank = rankForLevel(level);
      const photo = storedAvatarPhoto();
      const lives = Math.max(4, Math.min(30, room?.settings.startingLives ?? 30));
      const maxLives = 30;
      const hp = Math.max(4, Math.round(lives - (previewStreak - 1) * ((lives - 4) / 7)));
      const pct = Math.max(0, Math.min(100, (hp / maxLives) * 100));
      const avatar = photo
        ? `<img class="leader-photo" src="${photo}" alt="" decoding="async" />`
        : `<img class="leader-rank-icon" src="${rank.image}" alt="" draggable="false" />`;
      artInner = `
        <div class="store-streak-card-preview" aria-hidden="true">
          <div class="leader-row self streak-effect-${streakId} store-streak-card-row" data-player-id="store-streak-${item.id}" data-streak="${previewStreak}" data-streak-effect="${streakId}">
            <span class="leader-rank">1</span>
            <span class="leader-avatar${photo ? ' has-photo' : ''}" style="--rank-tone:${rank.tone}">${avatar}</span>
            <div class="leader-main">
              <div class="leader-line">
                <b class="leader-name">${escapeHtml(name)}</b>
                <span class="leader-lives">${hp}</span>
              </div>
              <div class="leader-hp"><i style="width:${pct.toFixed(1)}%"></i></div>
              <div class="leader-meta">
                <span>lvl. ${level}</span>
                <span class="leader-streak hot" title="Серия побед: ${previewStreak}">🔥 ${previewStreak}</span>
              </div>
            </div>
          </div>
        </div>`;
    }
  }

  return `<article class="store-card ${statusClass} ${isBot ? 'is-bot' : ''} ${isUpgrade ? 'is-upgrade' : ''} ${maxed ? 'is-maxed' : ''}" style="--store-tone:${item.tone}">
    <div class="store-card-art ${item.category === 'maps' ? 'is-map' : ''} ${item.category === 'bots' ? 'is-bot' : ''} ${isUpgrade ? 'is-upgrade' : ''}"${artStyle}>
      ${artInner}
      ${tag}${soon}
      ${active ? '<span class="store-equipped-mark">✓</span>' : ''}
      ${previewBtn}
    </div>
    <div class="store-card-body">
      <div class="store-card-head">
        <b>${escapeHtml(item.name)}</b>
        ${isUpgrade ? `<span class="store-lvl">LVL ${lvl}</span>` : ''}
      </div>
      <p>${escapeHtml(item.description)}</p>
      ${progress}
      <div class="store-card-foot">${action}</div>
    </div>
  </article>`;
}

function renderStoreModal(
  mode: StoreMode,
  tab: ShopCategoryId,
  options: { preserveScroll?: boolean } = {},
): void {
  closeStorePreview();
  destroyStoreCardSparks();
  const prevScroll = options.preserveScroll
    ? modalRoot.querySelector<HTMLElement>('.store-grid')?.scrollTop ?? 0
    : 0;
  syncMapShopItems();
  ensureDefaultOwnership();
  const state = loadMeta();
  syncMenuAsh();
  const cats = SHOP_CATEGORIES;
  const active = cats.some((c) => c.id === tab) ? tab : cats[0].id;
  const items = shopItemsByCategory(active);
  const towerRefund = towerUpgradeRefund(state);
  const title = mode === 'shop' ? 'Магазин' : 'Инвентарь';
  const sub =
    mode === 'shop'
      ? 'Улучшайте башню, открывайте карты и собирайте косметику.'
      : 'Всё купленное здесь. Экипируйте карты, рамки и эффекты.';
  const visibleItems =
    mode === 'inventory'
      ? items.filter((item) => ownedLevel(state, item.id) > 0)
      : items;
  const empty =
    mode === 'inventory'
      ? `<div class="store-empty"><b>Пока пусто</b><p>Купите предметы в магазине, и они появятся здесь.</p><button class="btn btn-primary" type="button" data-store-switch="shop">В магазин</button></div>`
      : `<div class="store-empty"><b>Скоро</b><p>В этой категории пока нет товаров.</p></div>`;

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="storeModal">
      <div class="modal store-modal">
        <header class="store-head">
          <div class="store-head-left">
            <div class="store-title">
              <h2>${title}</h2>
              <p>${sub}</p>
            </div>
          </div>
          <div class="store-head-right">
            ${ashLabel()}
            <div class="store-mode-switch">
              <button class="store-mode-btn ${mode === 'shop' ? 'active' : ''}" type="button" data-store-switch="shop">Магазин</button>
              <button class="store-mode-btn ${mode === 'inventory' ? 'active' : ''}" type="button" data-store-switch="inventory">Инвентарь</button>
            </div>
            <button class="menu-orb tiny" id="closeStore" type="button" aria-label="Закрыть" title="Закрыть">
              <span class="orb-glyph close" aria-hidden="true"></span>
            </button>
          </div>
        </header>
        <div class="store-layout">
          <aside class="store-tabs" aria-label="Категории">
            ${cats.map((cat) => storeTabButton(cat, active, mode)).join('')}
          </aside>
          <section class="store-content">
            <div class="store-content-head">
              <div>
                <b>${escapeHtml(cats.find((c) => c.id === active)?.name ?? '')}</b>
                <small>${escapeHtml(cats.find((c) => c.id === active)?.subtitle ?? '')}</small>
              </div>
              <div class="store-content-actions">
                ${active === 'tower' ? `
                  <button class="store-reset-btn" type="button" id="resetTowerUpgrades" ${towerRefund <= 0 ? 'disabled' : ''} title="Сбросить улучшения башни и вернуть весь потраченный пепел">
                    <svg class="store-reset-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M3 12a9 9 0 1 0 2.64-6.36"/>
                      <polyline points="3 4 3 8 7 8"/>
                    </svg>
                    <span class="store-reset-label">Сбросить</span>
                    <span class="store-reset-refund ${towerRefund > 0 ? '' : 'is-zero'}">+${towerRefund} <i aria-hidden="true">◈</i></span>
                  </button>
                ` : ''}
                <span class="store-count">${visibleItems.length} ${mode === 'inventory' ? 'в наличии' : 'товаров'}</span>
              </div>
            </div>
            <div class="store-grid ${visibleItems.length === 0 ? 'is-empty' : ''} ${active === 'maps' ? 'is-maps' : ''}">
              ${visibleItems.length > 0 ? visibleItems.map((item) => storeItemCard(item, state, mode)).join('') : empty}
            </div>
          </section>
        </div>
      </div>
    </div>`;

  mountFrameAuras(modalRoot);
  for (const host of modalRoot.querySelectorAll<HTMLElement>('.store-streak-card-preview')) {
    const sparks = new LeaderSparks({ ignoreReducedMotion: true });
    sparks.mount(host);
    storeCardSparks.push(sparks);
  }

  for (const img of modalRoot.querySelectorAll<HTMLImageElement>('.store-bot-portrait, .store-upgrade-art')) {
    const art = img.parentElement;
    const markLoaded = (): void => {
      art?.classList.add('has-portrait');
    };
    img.addEventListener('error', () => img.remove());
    if (img.complete && img.naturalWidth > 0) markLoaded();
    else img.addEventListener('load', markLoaded);
  }

  const modal = byId('storeModal');
  byId('closeStore').addEventListener('click', closeModal);
  modal.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    if (target.id === 'storeModal') {
      closeModal();
      return;
    }
    const switchMode = target.closest<HTMLElement>('[data-store-switch]')?.dataset.storeSwitch as StoreMode | undefined;
    if (switchMode) {
      uiSound('tap');
      renderStoreModal(switchMode, active);
      return;
    }
    const tabBtn = target.closest<HTMLElement>('[data-store-tab]');
    if (tabBtn?.dataset.storeTab) {
      uiSound('tap');
      renderStoreModal(mode, tabBtn.dataset.storeTab as ShopCategoryId);
      return;
    }
    const previewBtn = target.closest<HTMLElement>('[data-store-preview]');
    if (previewBtn?.dataset.storePreview) {
      uiSound('tap');
      openStorePreview(previewBtn.dataset.storePreview, mode, active);
      return;
    }
    const buyBtn = target.closest<HTMLElement>('[data-store-buy]');
    if (buyBtn?.dataset.storeBuy) {
      const res = buyItem(buyBtn.dataset.storeBuy);
      if (res.ok) {
        uiSound('buy');
        const item = getShopItem(buyBtn.dataset.storeBuy);
        if (item?.category === 'maps' && item.mapId) {
          // Keep map selection in sync when bought from shop
          const mapId = item.mapId as MapId;
          if (MAP_OPTIONS.some((m) => m.id === mapId)) {
            currentMap = mapId;
            localStorage.setItem('afterchess.map', currentMap);
            scene.setMap(currentMap, getCustomMap(currentMap));
            menuBackdrop?.setMap(currentMap, getCustomMap(currentMap));
            renderMapGrid();
            syncMapLabels();
          }
        }
        syncMenuWallet();
        renderStoreModal(mode, active, { preserveScroll: true });
      } else {
        uiSound('error');
        toast(res.reason === 'no_currency' || res.reason === 'no_ash' ? 'Недостаточно валюты.' : res.reason === 'max_level' ? 'Уже максимум.' : (res.reason ?? 'Не удалось купить'), 'error');
      }
      return;
    }

    const resetBtn = target.closest<HTMLElement>('#resetTowerUpgrades');
    if (resetBtn) {
      if (towerRefund <= 0) return;
      uiSound('open');
      const resetScroll = modalRoot.querySelector<HTMLElement>('.store-grid')?.scrollTop ?? 0;
      const backToStore = (): void => {
        renderStoreModal(mode, active);
        const grid = modalRoot.querySelector<HTMLElement>('.store-grid');
        if (grid) grid.scrollTop = resetScroll;
      };
      modalRoot.innerHTML = `
        <div class="modal-backdrop" id="resetTowerModal">
          <div class="modal confirm-modal store-reset-confirm">
            <div class="store-reset-confirm-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 12a9 9 0 1 0 2.64-6.36"/>
                <polyline points="3 4 3 8 7 8"/>
              </svg>
            </div>
            <h2>Сбросить улучшения башни?</h2>
            <p class="modal-sub">Все улучшения башни будут обнулены. В казну вернётся <b class="store-reset-confirm-ash">${towerRefund} ◈</b> пепла — ровно столько, сколько было потрачено.</p>
            <div class="modal-actions">
              <button class="btn" id="cancelResetTower" type="button">Отмена</button>
              <button class="btn btn-danger" id="confirmResetTower" type="button">Сбросить и вернуть</button>
            </div>
          </div>
        </div>`;
      byId('cancelResetTower').addEventListener('click', () => { uiSound('close'); backToStore(); });
      byId('confirmResetTower').addEventListener('click', () => {
        const res = resetTowerUpgrades();
        if (res.ok) { uiSound('sell'); syncMenuWallet(); toast(`Улучшения сброшены. Возвращено ${res.refunded} ◈`, 'success'); backToStore(); }
        else { uiSound('error'); toast('Нет улучшений для сброса.', 'error'); backToStore(); }
      });
      byId('resetTowerModal').addEventListener('click', (e) => {
        if ((e.target as HTMLElement).id === 'resetTowerModal') { uiSound('close'); backToStore(); }
      });
      return;
    }
    const equipBtn = target.closest<HTMLElement>('[data-store-equip]');
    if (equipBtn?.dataset.storeEquip) {
      const res = equipItem(equipBtn.dataset.storeEquip);
      if (res.ok) {
        uiSound('select');
        const item = getShopItem(equipBtn.dataset.storeEquip);
        if (item?.category === 'maps' && item.mapId) {
          const mapId = item.mapId as MapId;
          if (MAP_OPTIONS.some((m) => m.id === mapId)) {
            currentMap = mapId;
            localStorage.setItem('afterchess.map', currentMap);
            scene.setMap(currentMap, getCustomMap(currentMap));
            menuBackdrop?.setMap(currentMap, getCustomMap(currentMap));
            renderMapGrid();
            syncMapLabels();
          }
        }
        renderStoreModal(mode, active, { preserveScroll: true });
        syncName();
        syncLocalAvatarFrames();
        if (item?.category === 'frames' || item?.category === 'streaks') {
          playersSig = '';
          if (room) renderPlayers();
        }
      } else {
        uiSound('error');
        toast(res.reason ?? 'Не удалось экипировать', 'error');
      }
    }
  });
  if (prevScroll > 0) {
    const grid = modalRoot.querySelector<HTMLElement>('.store-grid');
    if (grid) grid.scrollTop = prevScroll;
  }
}

function openShopModal(tab: ShopCategoryId = 'tower'): void {
  uiSound('open');
  renderStoreModal('shop', tab);
}

function openInventoryModal(tab: ShopCategoryId = 'tower'): void {
  uiSound('open');
  renderStoreModal('inventory', tab);
}

let storePreviewCleanup: (() => void) | null = null;

function closeStorePreview(): void {
  storePreviewCleanup?.();
  storePreviewCleanup = null;
  document.getElementById('storePreviewModal')?.remove();
}

/** Frame/streak preview with the same avatar and leaderboard visuals as the game. */
function openStorePreview(itemId: string, mode: StoreMode, active: ShopCategoryId): void {
  closeStorePreview();
  const item = getShopItem(itemId);
  if (!item) return;

  const state = loadMeta();
  const owned = ownedLevel(state, item.id) > 0;
  const equipped = isEquipped(state, item.id);
  const canAfford = getCurrency(item.currency) >= item.price;
  const name = playerNameInput.value.trim() || 'Странник';
  const level = levelForXp(playerXp());
  const rank = rankForLevel(level);
  const photo = storedAvatarPhoto();
  const avatarMarkup = photo
    ? `<img class="avatar-photo" src="${photo}" alt="" draggable="false" />`
    : `<img class="profile-rank-avatar" src="${rank.image}" alt="" draggable="false" />`;

  const isFrame = item.category === 'frames';
  const isStreak = item.category === 'streaks';
  const equippedFrame = getEquippedFrame();
  const previewFrame = isFrame ? normalizeFrameId(item.frameId) ?? equippedFrame : equippedFrame;
  const previewStreak = isStreak ? normalizeStreakEffectId(item.streakId) ?? 'flame' : null;
  const glyph = currencyGlyph(item.currency);

  const status = item.comingSoon
    ? '<span class="store-state soon">Скоро</span>'
    : equipped
      ? '<span class="store-state equipped">Выбрано</span>'
      : owned
        ? `<button class="btn btn-primary store-equip" type="button" data-preview-equip="${item.id}">Выбрать</button>`
        : `<button class="btn btn-primary store-buy ${item.currency === 'crystals' ? 'is-crystal' : 'is-ash'}" type="button" data-preview-buy="${item.id}" ${canAfford ? '' : 'disabled'}>
            <span>Купить</span><b>${item.price} ${glyph}</b>
          </button>`;

  const frameStage = isFrame
    ? `
      <div class="store-frame-preview-stage">
        <div class="store-frame-preview-card">
          <div class="profile-block store-frame-preview-profile" aria-hidden="true" style="--rank-tone:${rank.tone}; --avatar-tone:${rank.tone}">
            <span class="profile-avatar" style="--rank-tone:${rank.tone}">
              <span class="avatar-glyph${previewFrame ? ' has-cosmetic-frame' : ''}"${previewFrame ? ` data-frame="${previewFrame}"` : ''}>
                ${avatarMarkup}
              </span>
              <img class="profile-badge" src="${rank.image}" alt="" draggable="false" style="display:block" />
            </span>
            <span class="profile-meta">
              <span class="profile-name">${escapeHtml(name)}</span>
            </span>
          </div>
        </div>
      </div>`
    : '';

  const lives = Math.max(4, Math.min(30, room?.settings.startingLives ?? 30));
  const maxLives = 30;
  const frameAttr = equippedFrame ? ` data-frame="${equippedFrame}"` : '';
  const frameClass = equippedFrame ? ' has-cosmetic-frame' : '';
  const streakRows = [1, 2, 3, 4, 5, 6, 7, 8]
    .map((n) => {
      const hp = Math.max(4, Math.round(lives - (n - 1) * ((lives - 4) / 7)));
      const pct = Math.max(0, Math.min(100, (hp / maxLives) * 100));
      const avatar = photo
        ? `<span class="leader-avatar has-photo${frameClass}"${frameAttr}><img class="leader-photo" src="${photo}" alt="" decoding="async" /></span>`
        : `<span class="leader-avatar${frameClass}"${frameAttr} style="--rank-tone:${rank.tone}" title="${escapeHtml(rank.id)} · ${escapeHtml(rank.name)}"><img class="leader-rank-icon" src="${rank.image}" alt="" draggable="false" /></span>`;
      return `
        <div class="leader-row self${pct <= 25 ? ' hp-low' : ''}${previewStreak ? ` streak-effect-${previewStreak}` : ''} store-streak-preview-row" data-player-id="preview-streak-${n}" data-streak="${n}"${previewStreak ? ` data-streak-effect="${previewStreak}"` : ''}>
          <span class="leader-rank">${n}</span>
          ${avatar}
          <div class="leader-main">
            <div class="leader-line">
              <b class="leader-name">${escapeHtml(name)}</b>
              <span class="leader-lives">${hp}</span>
            </div>
            <div class="leader-hp"><i style="width:${pct.toFixed(1)}%"></i></div>
            <div class="leader-meta">
              <span>lvl. ${level}</span>
              <span class="leader-streak hot" title="Серия побед: ${n}">🔥 ${n}</span>
            </div>
          </div>
        </div>`;
    })
    .join('');

  const streakStage = isStreak
    ? `
      <div class="store-streak-preview-stage">
        <div class="leaderboard-list store-streak-preview-list" id="storeStreakPreviewList">
          ${streakRows}
        </div>
      </div>`
    : '';

  const backdrop = document.createElement('div');
  backdrop.className = 'store-preview-backdrop';
  backdrop.id = 'storePreviewModal';
  backdrop.innerHTML = `
    <div class="store-preview-modal ${isStreak ? 'is-streak' : 'is-frame'}" role="dialog" aria-modal="true" aria-label="Предпросмотр">
      <div class="store-preview-head">
        <div class="store-preview-title">
          <b>${escapeHtml(item.name)}</b>
          <small>${isStreak ? 'Предпросмотр серии побед (1–8)' : 'Предпросмотр рамки'}</small>
        </div>
        <button class="menu-orb tiny store-preview-close" id="closeStorePreview" type="button" aria-label="Закрыть" title="Закрыть">
          <span class="orb-glyph close" aria-hidden="true"></span>
        </button>
      </div>
      <div class="store-preview-body">
        ${frameStage}
        ${streakStage}
      </div>
      <div class="store-preview-foot">
        <div class="store-preview-price">${
          !owned && !item.comingSoon
            ? `<span>Цена</span><b>${item.price} ${glyph}</b>`
            : owned
              ? '<span>В коллекции</span>'
              : '<span>&nbsp;</span>'
        }</div>
        <div class="store-preview-actions">${status}</div>
      </div>
    </div>`;
  document.body.appendChild(backdrop);

  backdrop.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    if (target === backdrop || target.closest('#closeStorePreview')) {
      uiSound('tap');
      closeStorePreview();
      return;
    }

    const buyBtn = target.closest<HTMLElement>('[data-preview-buy]');
    if (buyBtn?.dataset.previewBuy) {
      const res = buyItem(buyBtn.dataset.previewBuy);
      if (res.ok) {
        uiSound('buy');
        closeStorePreview();
        syncMenuWallet();
        renderStoreModal(mode, active, { preserveScroll: true });
        syncLocalAvatarFrames();
        toast('Куплено', 'success');
      } else {
        uiSound('error');
        toast(
          res.reason === 'no_currency' || res.reason === 'no_ash'
            ? 'Недостаточно валюты.'
            : res.reason ?? 'Не удалось купить',
          'error',
        );
      }
      return;
    }

    const equipBtn = target.closest<HTMLElement>('[data-preview-equip]');
    if (equipBtn?.dataset.previewEquip) {
      const res = equipItem(equipBtn.dataset.previewEquip);
      if (res.ok) {
        uiSound('select');
        const picked = getShopItem(equipBtn.dataset.previewEquip);
        closeStorePreview();
        renderStoreModal(mode, active, { preserveScroll: true });
        syncName();
        syncLocalAvatarFrames();
        if (picked?.category === 'frames' || picked?.category === 'streaks') {
          playersSig = '';
          if (room) renderPlayers();
        }
      } else {
        uiSound('error');
        toast(res.reason ?? 'Не удалось выбрать', 'error');
      }
    }
  });

  mountFrameAuras(backdrop);
  if (isStreak) {
    const list = backdrop.querySelector<HTMLElement>('#storeStreakPreviewList');
    if (list) {
      const sparks = new LeaderSparks({ ignoreReducedMotion: true });
      sparks.mount(list);
      storePreviewCleanup = () => sparks.destroy();
    }
  }
}

function towerRunWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'забег';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'забега';
  return 'забегов';
}

function openModesModal(): void {
  uiSound('open');
  const towerMeta = loadTowerMeta();
  const towerBestFloor = towerModeBest(towerMeta, 'endless');
  const towerBest = towerBestFloor > 0 ? `Рекорд: этаж ${towerBestFloor}` : 'Первый забег';
  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="modesModal">
      <div class="modal mode-modal">
        <header class="modal-head">
          <h2>Режимы игры</h2>
          <button class="menu-orb tiny" id="closeModes" type="button" aria-label="Закрыть" title="Закрыть">
            <span class="orb-glyph close" aria-hidden="true"></span>
          </button>
        </header>
        <div class="mode-grid">
          <button class="mode-card" type="button" data-match-mode="quick6">
            <span class="mode-icon" aria-hidden="true"><span class="orb-glyph swords"></span></span>
            <b>Быстрый 1×6</b>
            <small>Шесть мест за столом, короткая партия с ботами.</small>
            <span class="mode-tag">6 игроков</span>
          </button>
          <button class="mode-card" type="button" data-match-mode="quick8">
            <span class="mode-icon" aria-hidden="true"><span class="orb-glyph users"></span></span>
            <b>Быстрый 1×8</b>
            <small>Полный стол на восемь мест и больше соперников.</small>
            <span class="mode-tag">8 игроков</span>
          </button>
          <button class="mode-card mode-card-tower" type="button" data-match-mode="tower">
            <span class="mode-icon" aria-hidden="true"><span class="orb-glyph tower"></span></span>
            <b>Башня</b>
            <small>Маршруты на 10, 15 и 20 этажей или бесконечный забег.</small>
            <span class="mode-tag">${escapeHtml(towerBest)}</span>
          </button>
        </div>
        <div class="tower-meta-line">
          <span>${escapeHtml(towerTitle(towerBestFloor))}</span>
          <i>·</i>
          <span>${towerMeta.tokens} пепла</span>
          <i>·</i>
          <span>${towerMeta.runs} ${towerRunWord(towerMeta.runs)}</span>
        </div>
      </div>
    </div>`;

  byId('closeModes').addEventListener('click', closeModal);
  byId('modesModal').addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    if (target.id === 'modesModal') {
      closeModal();
      return;
    }
    const card = target.closest('[data-match-mode]') as HTMLElement | null;
    const mode = card?.dataset.matchMode;
    if (!mode) return;
    if (mode === 'tower') {
      openTowerModesModal();
      return;
    }
    closeModal();
    if (mode === 'quick6') startQuickMatch({ maxPlayers: 6 });
    else if (mode === 'quick8') startQuickMatch({ maxPlayers: 8 });
  });
}

interface TowerConfettiParticle {
  x: number;
  y: number;
  s: number;
  o: number;
  dx: number;
  dy: number;
  dur: number;
  d: number;
}

function buildTowerConfetti(): TowerConfettiParticle[] {
  const dots: TowerConfettiParticle[] = [];
  let seed = 20261225;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // Dots start hidden under the CTA button and fly outward from its edges.
  const addDot = (x: number, y: number, dirX: number, dirY: number) => {
    const len = Math.hypot(dirX, dirY) || 1;
    const speed = 9 + rnd() * 13;
    const dur = +(1.4 + rnd() * 1.2).toFixed(2);
    dots.push({
      x: +x.toFixed(1),
      y: +y.toFixed(1),
      s: +(4.5 + rnd() * 6).toFixed(1),
      o: +(0.12 + rnd() * 0.88).toFixed(2),
      dx: +((dirX / len) * speed).toFixed(1),
      dy: +((dirY / len) * speed).toFixed(1),
      dur,
      d: 0,
    });
  };
  // Density is proportional to each edge length (button is wide and short).
  const topCount = 30;
  for (let i = 0; i < topCount; i++) {
    addDot(5 + ((i + 0.5) / topCount) * 90 + (rnd() - 0.5) * 3, 8 + rnd() * 10, (rnd() - 0.5) * 0.7, -1);
  }
  const bottomCount = 30;
  for (let i = 0; i < bottomCount; i++) {
    addDot(5 + ((i + 0.5) / bottomCount) * 90 + (rnd() - 0.5) * 3, 82 + rnd() * 10, (rnd() - 0.5) * 0.7, 1);
  }
  const sideCount = 5;
  for (let i = 0; i < sideCount; i++) {
    const y = 22 + ((i + 0.5) / sideCount) * 56 + (rnd() - 0.5) * 4;
    addDot(3 + rnd() * 4, y, -1, (rnd() - 0.5) * 0.7);
    addDot(93 + rnd() * 4, y + (rnd() - 0.5) * 4, 1, (rnd() - 0.5) * 0.7);
  }
  addDot(4 + rnd() * 3, 12 + rnd() * 5, -0.75, -0.75);
  addDot(93 + rnd() * 3, 12 + rnd() * 5, 0.75, -0.75);
  addDot(4 + rnd() * 3, 83 + rnd() * 5, -0.75, 0.75);
  addDot(93 + rnd() * 3, 83 + rnd() * 5, 0.75, 0.75);
  // Shuffle, then spread phases evenly so every side burns continuously.
  for (let i = dots.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [dots[i], dots[j]] = [dots[j], dots[i]];
  }
  dots.forEach((p, i) => {
    const phase = (i / dots.length + (rnd() * 0.4) / dots.length) % 1;
    p.d = +(-(phase * p.dur)).toFixed(2);
  });
  return dots;
}

const TOWER_CONFETTI = buildTowerConfetti();

function towerConfettiMarkup(): string {
  return `<span class="tm-confetti" aria-hidden="true">${TOWER_CONFETTI.map(
    (p) =>
      `<i style="--x:${p.x}%;--y:${p.y}%;--s:${p.s}px;--o:${p.o};--dx:${p.dx}px;--dy:${p.dy}px;--dur:${p.dur}s;--d:${p.d}s"></i>`,
  ).join('')}</span>`;
}

function towerModeCardMarkup(
  def: TowerModeDef,
  meta: ReturnType<typeof loadTowerMeta>,
  recommended = false,
): string {
  const fixed = isFixedTowerMode(def.id);
  const best = towerModeBest(meta, def.id);
  const clears = towerModeClears(meta, def.id);

  if (!fixed) {
    const xpLeft = towerDailyXpLeft(meta);
    const ashLeft = towerDailyAshLeft(meta);
    return `
      <button class="tower-mode-card is-endless" type="button" data-tower-mode="${def.id}" style="--mode-tone:${def.tone}">
        <span class="tm-top">
          <span class="tm-icon" aria-hidden="true">${def.glyph}</span>
          <span class="tm-title-wrap">
            <b class="tm-title">${escapeHtml(def.name)}</b>
            <small class="tm-tagline">${escapeHtml(def.audience)}</small>
          </span>
        </span>
        <span class="tm-endless-stats">
          <span class="tm-stat" title="Титул за рекорд бесконечного забега">
            <small>Титул</small>
            <b>${escapeHtml(towerTitle(best))}</b>
          </span>
          <span class="tm-stat" title="После исчерпания дневного лимита награда за забег снижается до 35%">
            <small>Остаток лимита</small>
            <b>${xpLeft} XP · ${ashLeft} <i aria-hidden="true">◈</i></b>
          </span>
        </span>
        <span class="tm-cta-wrap">${towerConfettiMarkup()}<span class="tm-cta">${best > 0 ? 'Продолжить забег' : 'Начать забег'}</span></span>
      </button>`;
  }

  const daily = def.daily ?? { xp: 0, ash: 0 };
  const repeat = def.repeat ?? { xp: 0, ash: 0 };
  const mainAvailable = towerDailyMainAvailable(meta, def.id);
  const limit = def.floorLimit ?? 0;
  const cleared = limit > 0 && best >= limit;
  const percent = limit > 0 ? Math.round((Math.min(best, limit) / limit) * 100) : 0;
  const clearLabel =
    clears === 1 ? '1 победа' : clears >= 2 && clears <= 4 ? `${clears} победы` : `${clears} побед`;
  const progressLabel = cleared ? 'Пройден' : best > 0 ? 'Рекорд' : 'Статус';
  const progressValue = cleared ? clearLabel : best > 0 ? `${best} / ${limit}` : 'Не пройден';
  return `
    <button class="tower-mode-card${mainAvailable ? '' : ' is-claimed'}${recommended ? ' is-recommended' : ''}" type="button" data-tower-mode="${def.id}" aria-label="${escapeHtml(def.name)} — ${escapeHtml(def.audience)}" style="--mode-tone:${def.tone}">
      <span class="tm-top">
        <span class="tm-icon" aria-hidden="true">${def.glyph}</span>
        <span class="tm-title-wrap">
          <b class="tm-title">этажей</b>
        </span>
        <span class="tm-flags">
          <span class="tm-badge">${escapeHtml(def.badge)}</span>
          ${recommended ? '<span class="tm-recommend">Рекомендуем</span>' : ''}
        </span>
      </span>
      <span class="tm-reward-box">
        <span class="tm-reward-main">
          <b class="tm-reward-ash" title="Пепел — валюта магазина башни">+${daily.ash}<i aria-hidden="true">◈</i><span>пепла</span></b>
          <b class="tm-reward-xp" title="Опыт профиля">+${daily.xp} XP</b>
        </span>
        <span class="tm-status ${mainAvailable ? 'is-ready' : 'is-done'}" title="${mainAvailable ? 'Основная награда за полное прохождение — раз в сутки' : 'Основная награда обновится завтра'}">${mainAvailable ? 'Доступно' : 'Получено'}</span>
        <small class="tm-repeat" title="Награда за повторное прохождение или прогресс">Повторно: <b>+${repeat.ash} <i class="tm-repeat-ash" aria-hidden="true">◈</i></b> <b>+${repeat.xp} XP</b></small>
      </span>
      <span class="tm-progress">
        <span class="tm-progress-copy">
          <span>${progressLabel}</span>
          <b>${progressValue}</b>
        </span>
        <span class="tm-progress-bar" aria-hidden="true"><i style="width:${percent}%"></i></span>
      </span>
      <span class="tm-cta-wrap">${towerConfettiMarkup()}<span class="tm-cta">${mainAvailable ? 'Начать забег' : 'Повторить забег'} <span class="tm-cta-arrow" aria-hidden="true">→</span></span></span>
    </button>`;
}

function openTowerModesModal(): void {
  uiSound('open');
  const meta = loadTowerMeta();
  const fixedModes = TOWER_MODES.filter((mode) => isFixedTowerMode(mode.id));
  const endless = towerModeConfig('endless');
  const bestEndless = towerModeBest(meta, 'endless');
  // Suggest the next fixed route the player has not conquered yet.
  const recommendedMode =
    fixedModes.find((def) => {
      const limit = def.floorLimit ?? 0;
      return limit > 0 && towerModeBest(meta, def.id) < limit;
    })?.id ?? null;
  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="towerModesModal">
      <div class="modal tower-modes-modal">
        <header class="modal-head tower-modes-head">
          <div class="tower-modes-title">
            <button class="tower-modes-back" id="towerModesBack" type="button" aria-label="Назад к режимам" title="Назад к режимам">←</button>
            <div>
              <span class="tower-modes-kicker">Башня</span>
              <h2>Режим забега</h2>
            </div>
          </div>
          <button class="menu-orb tiny" id="closeTowerModes" type="button" aria-label="Закрыть" title="Закрыть">
            <span class="orb-glyph close" aria-hidden="true"></span>
          </button>
        </header>
        <div class="tower-modes-summary">
          <span title="Пепел — валюта магазина башни"><i aria-hidden="true">◈</i>${meta.tokens.toLocaleString('ru-RU')} пепла</span>
          <span title="Всего забегов в башне"><i aria-hidden="true">♜</i>${meta.runs} ${towerRunWord(meta.runs)}</span>
          <span title="Рекорд бесконечного забега"><i aria-hidden="true">∞</i>рекорд · ${bestEndless > 0 ? `этаж ${bestEndless}` : '—'}</span>
        </div>
        <div class="tower-modes-section-head">
          <span>Маршруты</span>
          <small>главная награда — раз в сутки</small>
        </div>
        <div class="tower-modes-grid">
          ${fixedModes.map((def) => towerModeCardMarkup(def, meta, def.id === recommendedMode)).join('')}
        </div>
        ${towerModeCardMarkup(endless, meta)}
      </div>
    </div>`;

  byId('towerModesBack').addEventListener('click', () => openModesModal());
  byId('closeTowerModes').addEventListener('click', closeModal);
  byId('towerModesModal').addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    if (target.id === 'towerModesModal') {
      closeModal();
      return;
    }
    const card = target.closest('[data-tower-mode]') as HTMLElement | null;
    if (!card?.dataset.towerMode) return;
    uiSound('tap');
    const mode = normalizeTowerMode(card.dataset.towerMode);
    closeModal();
    startTowerRun(mode);
  });
}

function openTowerRelicModal(tower: TowerView): void {
  const relics = tower.pendingRelics;
  if (relics.length === 0) return;
  uiSound('open');
  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="towerRelicModal">
      <div class="modal relic-modal">
        <header class="modal-head">
          <div>
            <h2>Выберите реликвию</h2>
            <span class="relic-floor">этаж ${tower.floor} пройден</span>
          </div>
          <span class="relic-hearts" title="Сердца">${heartPips(tower.hearts, tower.maxHearts)}</span>
        </header>
        <p class="modal-sub">Реликвия действует до конца забега. Следующий выбор — через ${TOWER_RELIC_EVERY} этажа.</p>
        <div class="relic-grid">
          ${relics
            .map((relic: TowerRelicView) => {
              const art = towerRelicArt(relic.id);
              return `
                <button class="relic-card" type="button" data-relic-id="${escapeHtml(relic.id)}" style="--relic-tone:${relic.tone}">
                  <span class="relic-card-art${art ? ' has-art' : ''}" aria-hidden="true">
                    ${art ? `<img class="relic-art-img" src="${art}" alt="" decoding="async" draggable="false" />` : ''}
                    <span class="relic-glyph">${relic.glyph}</span>
                  </span>
                  <span class="relic-card-body">
                    <b>${escapeHtml(relic.name)}</b>
                    <small>${escapeHtml(relic.description)}</small>
                    <span class="relic-take"><span>Взять</span><i aria-hidden="true">→</i></span>
                  </span>
                </button>`;
            })
            .join('')}
        </div>
      </div>
    </div>`;

  for (const img of modalRoot.querySelectorAll<HTMLImageElement>('.relic-art-img')) {
    const art = img.closest<HTMLElement>('.relic-card-art');
    img.addEventListener('error', () => {
      img.remove();
      art?.classList.remove('has-art');
    });
  }

  byId('towerRelicModal').addEventListener('click', (event) => {
    const card = (event.target as HTMLElement).closest('[data-relic-id]') as HTMLElement | null;
    if (!card?.dataset.relicId) return;
    uiSound('buy');
    net.send({ type: 'tower_choose_relic', relicId: card.dataset.relicId });
    closeModal();
  });
}

function showTowerOver(summary: TowerRunSummary): void {
  if (towerOverShown) return;
  towerOverShown = true;
  uiSound('open');
  const mode = normalizeTowerMode(summary.mode);
  const modeDef = towerModeConfig(mode);
  const isFixed = isFixedTowerMode(mode);
  const victory = Boolean(summary.victory) || summary.reason === 'victory';
  const award = awardTowerRun(summary);
  net.setProfileLevel(levelForXp(playerXp()));
  syncProgressUI();
  syncMenuWallet();

  const xpNow = playerXp();
  const level = levelForXp(xpNow);
  const levelBefore = levelForXp(Math.max(0, xpNow - award.xp));
  const leveledUp = award.xp > 0 && level > levelBefore;
  const rank = rankForLevel(level);
  const percent = Math.max(0, Math.min(100, xpNow % XP_PER_LEVEL));
  const dailyLeft = towerDailyXpLeft(award.meta);
  const minutes = Math.floor(summary.durationSeconds / 60);
  const seconds = summary.durationSeconds % 60;
  const duration = `${minutes}:${String(seconds).padStart(2, '0')}`;
  const floorLimit = summary.floorLimit ?? modeDef.floorLimit;
  const clearRatio = floorLimit ? Math.min(1, summary.floorsCleared / floorLimit) : 0;
  const grade = isFixed
    ? victory
      ? 'S'
      : clearRatio >= 0.75
        ? 'A'
        : clearRatio >= 0.45
          ? 'B'
          : 'C'
    : summary.floorsCleared >= 20
      ? 'S'
      : summary.floorsCleared >= 12
        ? 'A'
        : summary.floorsCleared >= 6
          ? 'B'
          : 'C';

  const kicker = victory
    ? 'Маршрут башни пройден'
    : summary.reason === 'surrender'
      ? 'Забег прерван'
      : isFixed
        ? 'Маршрут не покорён'
        : 'Башня поглотила отряд';
  const headline = victory
    ? `${modeDef.name} покорены!`
    : summary.newBest
      ? 'Новый рекорд!'
      : isFixed
        ? `${summary.floorsCleared} из ${floorLimit} этажей`
        : `Этаж ${summary.floor}`;
  const story = victory
    ? `Все ${summary.floorsCleared} этажей пройдены за ${duration}. Отряд вырвался из башни с добычей.`
    : summary.reason === 'surrender'
      ? isFixed
        ? `Вы остановились на этаже ${summary.floor}. Пройдено ${summary.floorsCleared} из ${floorLimit}, сердец осталось ${summary.heartsLeft}.`
        : `Вы остановились на этаже ${summary.floor}. Пройдено ${summary.floorsCleared}, сердец осталось ${summary.heartsLeft}.`
      : isFixed
        ? `Пройдено ${summary.floorsCleared} из ${floorLimit} этажей за ${duration}. Сердца закончились — маршрут можно попробовать снова.`
        : `Пройдено ${summary.floorsCleared} этажей за ${duration}. Сердца закончились — башня ждёт следующего.`;

  const badgeList = [
    victory ? { label: isFixed ? 'Маршрут покорён' : 'Победа', tone: 'gold', glyph: '✓' } : null,
    summary.newBest && !victory ? { label: 'Новый рекорд', tone: 'gold', glyph: '♛' } : null,
    award.mainReward ? { label: 'Основная награда дня', tone: 'gold', glyph: '★' } : null,
    award.repeatReward ? { label: 'Повторная награда', tone: 'silver', glyph: '↻' } : null,
    award.progressReward ? { label: 'Награда за прогресс', tone: 'silver', glyph: '◈' } : null,
    summary.bossesDefeated > 0
      ? { label: `${summary.bossesDefeated} ${summary.bossesDefeated === 1 ? 'босс' : 'боссов'}`, tone: 'damage', glyph: '☠' }
      : null,
    summary.floorsCleared >= 10 && !isFixed ? { label: 'Десятый этаж', tone: 'silver', glyph: '✦' } : null,
    summary.reason === 'surrender' ? { label: 'Добровольный выход', tone: 'iron', glyph: '✕' } : null,
    award.capped ? { label: 'Дневной лимит опыта', tone: 'iron', glyph: '◷' } : null,
    award.ashCapped ? { label: 'Дневной лимит пепла', tone: 'iron', glyph: '◈' } : null,
    award.alreadyClaimed ? { label: 'Награда уже получена', tone: 'iron', glyph: '✓' } : null,
  ].filter((badge): badge is { label: string; tone: string; glyph: string } => Boolean(badge));

  let rewardHeadline: string;
  let rewardDetail: string;
  if (award.alreadyClaimed) {
    rewardHeadline = 'Награда получена ранее';
    rewardDetail = isFixed
      ? `Этот забег уже учтён · маршрут «${modeDef.name}»`
      : `Этот забег уже учтён · дневной лимит ${TOWER_DAILY_XP_CAP} XP`;
  } else if (!isFixed) {
    rewardHeadline = `+${award.xp} XP${award.tokens > 0 ? ` · +${award.tokens} ◈ пепла` : ''}`;
    const parts: string[] = [];
    if ((summary.tokensBase ?? 0) > 0) parts.push(`за забег +${summary.tokensBase}`);
    if ((summary.tokensRecord ?? 0) > 0) parts.push(`рекорд +${summary.tokensRecord}`);
    if ((summary.tokensBoss ?? 0) > 0) parts.push(`боссы +${summary.tokensBoss}`);
    const ashLine =
      parts.length > 0
        ? `Пепел: ${parts.join(' · ')}${award.ashCapped ? ` (дневной лимит, начислено +${award.tokens})` : ''}`
        : award.tokens > 0
          ? `Пепел начислен за забег +${award.tokens}`
          : 'Пепел не начислен';
    const xpLine =
      award.rawXp > award.xp
        ? `дневной лимит XP почти исчерпан (осталось ${dailyLeft})`
        : `ур. ${level}${leveledUp ? ` (был ${levelBefore})` : ''} · лимит XP ${TOWER_DAILY_XP_CAP}/день`;
    rewardDetail = `${ashLine} · ${xpLine}`;
  } else if (victory) {
    rewardHeadline = `+${award.xp} XP · +${award.tokens} ◈ пепла`;
    if (award.mainReward && modeDef.daily && modeDef.repeat) {
      rewardDetail = `Основная награда маршрута «${modeDef.name}» · повторно сегодня: +${modeDef.repeat.xp} XP и +${modeDef.repeat.ash} ◈`;
    } else if (award.repeatReward && modeDef.repeat) {
      rewardDetail = 'Основная награда уже получена сегодня · уменьшенная награда за повторное прохождение';
    } else {
      rewardDetail = `Награда за прохождение маршрута «${modeDef.name}»`;
    }
  } else {
    const progressHeadline =
      award.xp > 0 || award.tokens > 0
        ? `+${award.xp} XP · +${award.tokens} ◈ пепла`
        : 'Награда не начислена';
    rewardHeadline = progressHeadline;
    const dailyDef = modeDef.daily;
    rewardDetail = dailyDef
      ? `Награда за прогресс: ${summary.floorsCleared} из ${floorLimit} этажей · за полное прохождение — до +${dailyDef.xp} XP и +${dailyDef.ash} ◈ раз в день`
      : `Пройдено ${summary.floorsCleared} из ${floorLimit} этажей`;
  }

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="towerOverModal">
      <div class="modal game-over-modal tower-over-modal${victory ? ' is-victory' : ''}">
        <header class="go-head">
          <div class="go-emblem" data-tier="${victory || summary.newBest ? 'gold' : 'iron'}">
            <span>${victory ? '✓' : summary.floor}</span>
            <small>${victory ? 'победа' : 'этаж'}</small>
          </div>
          <div class="go-head-copy">
            <span class="go-kicker">${kicker}</span>
            <h2>${escapeHtml(headline)}</h2>
            <p>${escapeHtml(story)}</p>
          </div>
          <div class="go-grade" data-grade="${grade}">
            <b>${isFixed ? grade : summary.floorsCleared}</b>
            <span>${isFixed ? (victory ? 'маршрут' : 'прогресс') : 'этажей'}</span>
            <i>${isFixed ? `${summary.floorsCleared}/${floorLimit}` : `${summary.bossesDefeated} боссов`}</i>
          </div>
        </header>
        <div class="go-summary">
          <div class="go-stat tone-round"><span class="go-stat-glyph" aria-hidden="true">◈</span><div><b>${floorLimit ? `${summary.floorsCleared}/${floorLimit}` : summary.floor}</b><small>${floorLimit ? 'этажей пройдено' : 'этаж'}</small></div></div>
          <div class="go-stat tone-gold"><span class="go-stat-glyph" aria-hidden="true">♛</span><div><b>${summary.bestFloor}</b><small>прежний рекорд</small></div></div>
          <div class="go-stat tone-damage"><span class="go-stat-glyph" aria-hidden="true">☠</span><div><b>${summary.bossesDefeated}</b><small>боссов</small></div></div>
          <div class="go-stat tone-heal"><span class="go-stat-glyph" aria-hidden="true">♥</span><div><b>${summary.heartsLeft}</b><small>сердец</small></div></div>
          <div class="go-stat tone-round"><span class="go-stat-glyph" aria-hidden="true">◷</span><div><b>${duration}</b><small>в башне</small></div></div>
        </div>
        <div class="go-badges">
          ${badgeList
            .map(
              (badge) =>
                `<span class="go-badge tone-${badge.tone}"><i aria-hidden="true">${badge.glyph}</i>${escapeHtml(badge.label)}</span>`,
            )
            .join('')}
        </div>
        <footer class="go-foot">
          <div class="go-xp" style="--rank-tone:${rank.tone}">
            <div class="go-xp-copy">
              <span>Опыт профиля <em class="go-xp-rank">${rank.id} · ${rank.name}</em></span>
              <b>${escapeHtml(rewardHeadline)}</b>
              <small>${escapeHtml(rewardDetail)}</small>
            </div>
            <div class="go-xp-track" aria-hidden="true"><i style="width:${percent}%"></i></div>
          </div>
          <button class="btn" id="towerOverMenu" type="button">В меню</button>
          <button class="btn" id="towerOverModes" type="button">Режимы</button>
          <button class="btn btn-primary" id="towerOverAgain" type="button">Ещё забег</button>
        </footer>
      </div>
    </div>`;

  byId('towerOverMenu').addEventListener('click', () => {
    closeModal();
    pendingTowerRestart = null;
    pendingTowerModesModal = false;
    net.send({ type: 'leave_lobby' });
    resetToMenu();
  });
  byId('towerOverModes').addEventListener('click', () => {
    closeModal();
    pendingTowerRestart = null;
    pendingTowerModesModal = true;
    net.send({ type: 'leave_lobby' });
  });
  byId('towerOverAgain').addEventListener('click', () => {
    closeModal();
    pendingTowerModesModal = false;
    pendingTowerRestart = mode;
    net.send({ type: 'leave_lobby' });
  });
}

function openNetworkModal(): void {
  uiSound('open');
  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="networkModal">
      <div class="modal network-modal">
        <header class="modal-head">
          <h2>Сетевая игра</h2>
          <button class="menu-orb tiny" id="closeNetwork" type="button" aria-label="Закрыть" title="Закрыть">
            <span class="orb-glyph close" aria-hidden="true"></span>
          </button>
        </header>
        <div class="network-grid">
          <button class="network-tile" id="networkCreate" type="button">
            <span class="mode-icon" aria-hidden="true"><span class="orb-glyph plus"></span></span>
            <span><b>Создать лобби</b><small>Свои правила, карта и боты.</small></span>
          </button>
          <button class="network-tile" id="networkBrowse" type="button">
            <span class="mode-icon" aria-hidden="true"><span class="orb-glyph users"></span></span>
            <span><b>Список лобби</b><small>Открытые залы и быстрый вход.</small></span>
          </button>
          <div class="network-join">
            <span>Код лобби</span>
            <div class="join-row">
              <input id="networkCodeInput" maxlength="5" placeholder="КОД" spellcheck="false" autocomplete="off" />
              <button class="btn btn-primary" id="networkJoinBtn" type="button">Войти</button>
            </div>
          </div>
        </div>
      </div>
    </div>`;

  const input = byId<HTMLInputElement>('networkCodeInput');
  const joinByCode = (): void => {
    if (!requireOnline()) return;
    syncName();
    const code = input.value.trim().toUpperCase();
    if (code.length < 4) {
      toast('Введите код лобби.', 'error');
      return;
    }
    closeModal();
    net.send({ type: 'join_lobby', code });
  };

  byId('closeNetwork').addEventListener('click', closeModal);
  byId('networkModal').addEventListener('click', (event) => {
    if ((event.target as HTMLElement).id === 'networkModal') closeModal();
  });
  byId('networkCreate').addEventListener('click', () => {
    closeModal();
    openCreateScreen();
  });
  byId('networkBrowse').addEventListener('click', () => {
    closeModal();
    showScreen('play');
    net.send({ type: 'list_lobbies' });
  });
  byId('networkJoinBtn').addEventListener('click', joinByCode);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') joinByCode();
  });
  input.addEventListener('input', () => {
    input.value = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  });
  window.setTimeout(() => input.focus(), 80);
}

function setupAuthListeners(): void {
  for (const tab of document.querySelectorAll<HTMLElement>('[data-auth-mode]')) {
    tab.addEventListener('click', () => {
      const mode = tab.dataset.authMode;
      if (mode === 'login' || mode === 'register') setAuthMode(mode);
    });
  }

  byId<HTMLFormElement>('authForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const name = authNameInput.value.trim();
    if (!name) {
      authMessage.textContent = 'Введите позывной.';
      authMessage.className = 'auth-message error';
      return;
    }
    if (authMode === 'login') {
      const account = findAccount(name);
      if (!account) {
        authMessage.textContent = 'Такой профиль не найден. Создайте новый.';
        authMessage.className = 'auth-message error';
        return;
      }
      enterWithProfile(account.name, account.avatar);
      return;
    }
    if (findAccount(name)) {
      authMessage.textContent = 'Этот позывной уже занят. Выберите другой.';
      authMessage.className = 'auth-message error';
      return;
    }
    enterWithProfile(name, storedAvatarId());
  });

  authContinue.addEventListener('click', () => {
    const profile = rememberedProfile();
    if (!profile) return;
    enterWithProfile(profile.name, profile.avatar);
  });
}

function showGameOver(
  placement: number,
  totalPlayers: number,
  victory: boolean,
  reason?: 'surrender',
  stats?: MatchStats | null,
): void {
  // The room update and the dedicated game_over message can arrive in either
  // order. The first call grants XP; later calls simply enrich the recap.
  const firstShow = !gameOverShown;
  if (firstShow) {
    gameOverShown = true;
    uiSound('open');
    const wasLoading = matchLoading;
    cancelMatchLoading();
    if (wasLoading) showScreen('game');
  }

  // Idle/empty matches must not become an XP farm: award progress only when
  // the player actually fielded fighters in at least one resolved battle.
  const played = stats ? stats.units.length > 0 : true;
  const emptyMatch = firstShow && !played;
  const earlyLeave =
    reason === 'surrender' && (stats ? stats.rounds <= 1 : firstShow);
  const lastPlace = isLastPlacement(placement, totalPlayers);
  const noXpReason = emptyMatch
    ? 'empty'
    : earlyLeave
      ? 'early-leave'
      : lastPlace
        ? 'last-place'
        : null;
  const gained =
    firstShow && played && !earlyLeave && !lastPlace
      ? grantMatchXp(placement, totalPlayers)
      : 0;
  const currencyReward: MatchCurrencyReward =
    firstShow && played && !earlyLeave
      ? awardMatchCurrencies(placement, totalPlayers)
      : { crystals: 0, ash: 0 };
  const xpNow = playerXp();
  const level = Math.floor(xpNow / XP_PER_LEVEL) + 1;
  const levelBefore = Math.floor(Math.max(0, xpNow - gained) / XP_PER_LEVEL) + 1;
  const leveledUp = gained > 0 && level > levelBefore;

  gameOverEmblem.dataset.tier =
    victory ? 'gold' : placement === 2 ? 'silver' : placement === 3 ? 'bronze' : 'iron';
  gameOverPlace.textContent = `#${placement}`;
  gameOverKicker.textContent =
    reason === 'surrender'
      ? 'Досрочное завершение'
      : victory
        ? 'Победа на арене'
        : placement <= 3
          ? 'Пьедестал'
          : 'Итоги матча';

  if (reason === 'surrender') {
    gameOverTitle.textContent = 'Вы сдались';
    gameOverText.textContent = `Матч завершён для вас. Итоговое место — ${placement} из ${totalPlayers}.`;
  } else {
    gameOverTitle.textContent = victory
      ? 'Арена ваша'
      : placement <= 3
        ? `Почётное ${placement} место`
        : 'Матч завершён';
    gameOverText.textContent = victory
      ? `Первое место из ${totalPlayers}. Отряд выстоял, синергии сработали, арена покорена.`
      : `Вы заняли ${placement} место из ${totalPlayers}. Соберите новый отряд и попробуйте снова.`;
  }

  if (firstShow) {
    renderGameOverXp(gained, level, levelBefore, leveledUp, xpNow, noXpReason, currencyReward);
  }
  if (stats) {
    renderGameOverStats(stats, placement, totalPlayers, victory, reason);
  } else if (firstShow) {
    renderGameOverStats(null, placement, totalPlayers, victory, reason);
  }
  gameOver.classList.remove('hidden');
}

function matchGrade(score: number): 'S' | 'A' | 'B' | 'C' | 'D' {
  if (score >= 820) return 'S';
  if (score >= 680) return 'A';
  if (score >= 540) return 'B';
  if (score >= 380) return 'C';
  return 'D';
}

function renderGameOverStats(
  stats: MatchStats | null,
  placement: number,
  totalPlayers: number,
  victory: boolean,
  reason?: 'surrender',
): void {
  const rounds = stats?.rounds ?? 0;
  const totalDamage = stats?.totalDamage ?? 0;
  const totalDamageTaken = stats?.totalDamageTaken ?? 0;
  const totalHealing = stats?.totalHealing ?? 0;
  const totalKills = stats?.totalKills ?? 0;
  const units = stats?.units ?? [];

  // A light arena rating that rewards placement, damage, kills, healing and
  // survival. It is deliberately readable rather than a strict ELO value.
  const placementRatio = totalPlayers > 1 ? (totalPlayers - placement) / (totalPlayers - 1) : 1;
  const score = Math.round(
    Math.max(0, placementRatio) * 420 +
      Math.min(260, totalDamage / 28) +
      Math.min(120, totalHealing / 35) +
      Math.min(120, totalKills * 7) +
      Math.min(80, rounds * 6) +
      (victory ? 80 : 0),
  );
  const grade = matchGrade(score);
  gameOverGrade.dataset.grade = grade;
  gameOverGradeValue.textContent = grade;
  gameOverScore.textContent = `${score} очков`;

  const summary = [
    { label: 'раундов', value: rounds, glyph: '◈', tone: 'round' },
    { label: 'урона нанесено', value: totalDamage, glyph: '⚔', tone: 'damage' },
    { label: 'убийств', value: totalKills, glyph: '☠', tone: 'kills' },
    { label: 'исцелено', value: totalHealing, glyph: '✚', tone: 'heal' },
    { label: 'урона получено', value: totalDamageTaken, glyph: '⛨', tone: 'tank' },
  ];
  gameOverSummary.innerHTML = summary
    .map(
      (entry) => `
        <div class="go-stat tone-${entry.tone}">
          <span class="go-stat-glyph" aria-hidden="true">${entry.glyph}</span>
          <div><b>${formatNumber(entry.value)}</b><small>${entry.label}</small></div>
        </div>`,
    )
    .join('');

  const badges: { label: string; tone: string; glyph: string }[] = [];
  if (victory) badges.push({ label: 'Покоритель арены', tone: 'gold', glyph: '♛' });
  if (placement > 1 && placement <= 3) {
    badges.push({ label: `Топ-${placement}`, tone: 'silver', glyph: '✦' });
  }
  if (totalDamage >= 2000) badges.push({ label: 'Гроза арены', tone: 'damage', glyph: '⚔' });
  if (totalKills >= 10) badges.push({ label: 'Мясник', tone: 'blood', glyph: '☠' });
  else if (totalKills >= 5) badges.push({ label: 'Охотник за головами', tone: 'blood', glyph: '☠' });
  if (totalHealing >= 300) badges.push({ label: 'Живой щит', tone: 'heal', glyph: '✚' });
  if (rounds >= 8) badges.push({ label: 'Ветеран арены', tone: 'round', glyph: '◈' });
  if (units.some((unit) => unit.damageTaken >= 1200)) {
    badges.push({ label: 'Несокрушимый', tone: 'tank', glyph: '⛨' });
  }
  if (reason === 'surrender') badges.push({ label: 'Досрочный выход', tone: 'iron', glyph: '✕' });
  if (badges.length === 0) badges.push({ label: 'Участник арены', tone: 'iron', glyph: '✦' });
  gameOverBadges.innerHTML = badges
    .slice(0, 6)
    .map(
      (badge) =>
        `<span class="go-badge tone-${badge.tone}"><i aria-hidden="true">${badge.glyph}</i>${escapeHtml(badge.label)}</span>`,
    )
    .join('');

  const mvp = units.find((unit) => unit.uid === stats?.mvpUid) ?? units[0];
  if (mvp) {
    const def = getUnitDef(mvp.defId);
    gameOverMvp.classList.remove('hidden');
    gameOverMvp.innerHTML = `
      <span class="go-mvp-crown" aria-hidden="true">♛</span>
      <div class="go-mvp-copy"><small>Герой матча</small><b>${escapeHtml(def.name)} ${mvp.star > 1 ? stars(mvp.star) : ''}</b></div>
      <div class="go-mvp-numbers"><b>${formatNumber(mvp.damageDealt)}</b><small>урона · ${mvp.kills} убийств</small></div>`;
  } else {
    gameOverMvp.classList.add('hidden');
    gameOverMvp.innerHTML = '';
  }

  gameOverUnitCount.textContent =
    units.length > 0 ? `${units.length} ${fighterWord(units.length)}` : 'нет данных';
  if (units.length === 0) {
    gameOverUnits.innerHTML = `
      <div class="go-empty">
        <span aria-hidden="true">◈</span>
        <b>Статистика пока пуста</b>
        <small>Бойцы не успели выйти на арену. Соберите отряд и начните новый матч.</small>
      </div>`;
    return;
  }

  const maxDamage = Math.max(1, ...units.map((unit) => unit.damageDealt));
  gameOverUnits.innerHTML = units
    .map((unit, index) => {
      const def = getUnitDef(unit.defId);
      const isMvp = unit.uid === stats?.mvpUid;
      const percent = Math.max(2, (unit.damageDealt / maxDamage) * 100);
      return `
        <div class="go-unit ${isMvp ? 'is-mvp' : ''}">
          <span class="go-unit-rank">${index + 1}</span>
          <span class="go-unit-icon race-${def.race}" title="${escapeHtml(RACE_NAMES[def.race])}">${traitIcon(def.race)}</span>
          <div class="go-unit-main">
            <div class="go-unit-line">
              <b>${escapeHtml(def.name)}</b>
              <span class="go-unit-stars">${unit.star > 1 ? stars(unit.star) : ''}</span>
              ${isMvp ? '<span class="go-mvp-chip">MVP</span>' : ''}
            </div>
            <div class="go-unit-meta">${escapeHtml(RACE_NAMES[def.race])} · ${escapeHtml(CLASS_NAMES[def.unitClass])} · ${unit.rounds} ${battleWord(unit.rounds)}</div>
            <div class="go-unit-bar"><i style="width:${percent.toFixed(1)}%"></i></div>
          </div>
          <div class="go-unit-numbers">
            <span><b>${formatNumber(unit.damageDealt)}</b><small>урон</small></span>
            <span><b>${unit.kills}</b><small>убийства</small></span>
            <span><b>${formatNumber(unit.healingDone)}</b><small>лечение</small></span>
            <span><b>${formatNumber(unit.damageTaken)}</b><small>получено</small></span>
          </div>
        </div>`;
    })
    .join('');
}

function battleWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'бой';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'боя';
  return 'боёв';
}

function fighterWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'боец';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return 'бойца';
  return 'бойцов';
}

type GameOverNoXpReason = 'empty' | 'early-leave' | 'last-place';

function renderGameOverXp(
  gained: number,
  level: number,
  levelBefore: number,
  leveledUp: boolean,
  xpNow: number,
  noXpReason: GameOverNoXpReason | null = null,
  reward: MatchCurrencyReward = { crystals: 0, ash: 0 },
): void {
  const percent = Math.max(0, Math.min(100, xpNow % XP_PER_LEVEL));
  const rank = rankForLevel(level);
  const rankBefore = rankForLevel(levelBefore);
  const rankUp = gained > 0 && rank.id !== rankBefore.id;
  const nextRank = nextRankFor(rank);
  const rankNote = nextRank
    ? ` · до ${nextRank.id} · ${nextRank.name}: ${Math.max(0, nextRank.minLevel - level)} ур.`
    : ' · высший ранг';
  const noXpNote: Record<GameOverNoXpReason, string> = {
    'empty': 'пустой матч — опыт не начислен',
    'early-leave': 'выход в начале матча — опыт не начислен',
    'last-place': 'последние места — опыт не начислен',
  };
  const headline = noXpReason
    ? 'Без опыта'
    : rankUp
      ? `Ранг ${rank.id} · ${rank.name}`
      : leveledUp
        ? 'Новый уровень!'
        : `+${gained} XP`;
  const note = noXpReason
    ? `Уровень ${level} · ${noXpNote[noXpReason]}`
    : `Уровень ${level}${leveledUp ? ` · был ${levelBefore}` : ''}${rankNote}`;
  const rewardParts: string[] = [];
  if (reward.crystals > 0) rewardParts.push(`<span class="go-reward-chip crystal"><i aria-hidden="true">◆</i><b>+${reward.crystals}</b><span>кристаллов</span></span>`);
  if (reward.ash > 0) rewardParts.push(`<span class="go-reward-chip ash"><i aria-hidden="true">◈</i><b>+${reward.ash}</b><span>пепла</span></span>`);
    const crystalsLine = rewardParts.length > 0
    ? `<div class="go-crystals-reward"><div class="go-reward-chips">${rewardParts.join('')}</div><small>награда за топовое место</small></div>`
    : (noXpReason ? '' : `<div class="go-crystals-reward is-muted"><span class="go-crystals-gem" aria-hidden="true">◆</span><span>Топовые места дают кристаллы и немного пепла</span></div>`);
  gameOverXp.style.setProperty('--rank-tone', rank.tone);
  gameOverXp.innerHTML = `
    <div class="go-xp-copy">
      <span>Опыт профиля <em class="go-xp-rank">${rank.id} · ${rank.name}</em></span>
      <b>${headline}</b>
      <small>${note}</small>
    </div>
    <div class="go-xp-track" aria-hidden="true"><i style="width:${percent}%"></i></div>
    ${crystalsLine}`;
}

function showTooltip(defId: string, star: number, x: number, y: number): void {
  const def = getUnitDef(defId);
  const mult = STAR_MULTIPLIER[star] ?? 1;
  lastTooltipDef = defId;
  lastTooltipPlayer = null;
  tooltip.classList.remove('player-tip');
  tooltip.innerHTML = `
    <div class="tip-name">${escapeHtml(def.name)} ${star > 1 ? stars(star) : ''}</div>
    <div class="tip-meta">${traitLabel(def.race, RACE_NAMES[def.race])}<i>·</i>${traitLabel(def.unitClass, CLASS_NAMES[def.unitClass])}<i>·</i>${def.cost} золота</div>
    <div class="tip-stats">
      <span>HP ${formatNumber(def.hp * mult)}</span>
      <span>ATK ${formatNumber(def.attack * mult)}</span>
      <span>ARM ${def.armor}</span>
      <span>MANA ${def.maxMana}</span>
    </div>
    <div class="tip-ability"><b>${escapeHtml(def.ability.name)}.</b> ${escapeHtml(def.ability.description)}</div>
    <div class="tip-flavor">${escapeHtml(def.flavor)}</div>`;
  tooltip.classList.remove('hidden');
  positionTooltip(x, y);
}

function showPlayerTooltip(playerId: string, x: number, y: number): void {
  if (!room) return;
  const player = room.players.find((entry) => entry.id === playerId);
  if (!player) return;
  if (lastTooltipPlayer === playerId && !tooltip.classList.contains('hidden')) return;
  lastTooltipDef = null;
  lastTooltipPlayer = player.id;

  const isSelf = player.id === room.selfId;
  const photo = isSelf ? storedAvatarPhoto() : player.isBot ? portraitFor(player.name) : null;
  const displayRank = playerRankFor(player, isSelf);
  const avatar = photo
    ? `<span class="tip-avatar has-photo"><img src="${photo}" alt="" decoding="async" /></span>`
    : `<span class="tip-avatar" style="--rank-tone:${displayRank.tone}"><img class="tip-rank-avatar" src="${displayRank.image}" alt="" draggable="false" /></span>`;

  const grouped = new Map<string, { count: number; topStar: number; cost: number }>();
  for (const unit of player.board) {
    const def = getUnitDef(unit.defId);
    const group = grouped.get(unit.defId);
    if (group) {
      group.count += 1;
      group.topStar = Math.max(group.topStar, unit.star);
    } else {
      grouped.set(unit.defId, { count: 1, topStar: unit.star, cost: def.cost });
    }
  }

  const sortedUnits = [...grouped.entries()].sort(
    (a, b) => b[1].cost - a[1].cost || b[1].topStar - a[1].topStar || b[1].count - a[1].count,
  );
  const maxRows = 8;
  const visibleUnits = sortedUnits.slice(0, maxRows);
  const hiddenCount = sortedUnits.length - visibleUnits.length;
  const unitRows = visibleUnits
    .map(([defId, info]) => {
      const def = getUnitDef(defId);
      const starText = info.topStar > 1 ? `<span class="tip-unit-stars">${stars(info.topStar)}</span>` : '';
      return `
        <div class="tip-unit-row">
          <span class="tip-unit-class cost-${def.cost}" title="${escapeHtml(CLASS_NAMES[def.unitClass])}">${traitIcon(def.unitClass)}</span>
          <span class="tip-unit-name">${escapeHtml(def.name)}${starText}</span>
          <span class="tip-unit-count">×${info.count}</span>
        </div>`;
    })
    .join('');
  const moreRow = hiddenCount > 0 ? `<div class="tip-more">ещё ${hiddenCount}</div>` : '';

  const activeSynergies = (player.synergies ?? [])
    .filter((s) => s.active)
    .sort((a, b) => b.tier - a.tier || b.count - a.count || a.name.localeCompare(b.name));
  const synergyChips = activeSynergies.length
    ? `<div class="tip-synergies">${activeSynergies
        .map(
          (s) =>
            `<span class="tip-syn-chip ${s.group} tier-${s.tier}" title="${escapeHtml(s.name)}: ${s.count}">${traitIcon(s.key)}<b>${s.count}</b></span>`,
        )
        .join('')}</div>`
    : '';

  const place = player.placement ? `#${player.placement}` : '';
  const streakText =
    player.streak > 0
      ? `<span class="tip-streak hot">▲ ${player.streak}</span>`
      : player.streak < 0
        ? `<span class="tip-streak cold">▼ ${Math.abs(player.streak)}</span>`
        : '';
  const statusText = player.alive
    ? `<span class="tip-lives">${player.lives} ${livesWord(player.lives)}</span>`
    : '<span class="tip-dead">Выбыл</span>';
  const metaParts = [
    streakText,
    !player.alive && player.placement ? `<span class="tip-place">Место ${player.placement}</span>` : '',
  ].filter(Boolean);
  const metaRow = metaParts.length ? `<div class="tip-player-meta">${metaParts.join('')}</div>` : '';

  tooltip.classList.add('player-tip');
  tooltip.innerHTML = `
    <div class="tip-player-head">
      ${avatar}
      <div class="tip-player-id">
        <div class="tip-player-name-row">
          <span class="tip-name">${escapeHtml(player.name)}</span>
          ${player.isBot ? '<span class="tip-bot">ИИ</span>' : ''}
          ${statusText}
        </div>
        <div class="tip-player-rank" style="--rank-tone:${displayRank.tone}">
          <img class="tip-rank-mark" src="${displayRank.image}" alt="" draggable="false" />
          <span class="tip-rank-name">${displayRank.id} · ${escapeHtml(displayRank.name)}</span>
          <i>·</i>
          <span>ур. ${player.level}</span>
          ${place ? `<i>·</i><span>${place}</span>` : ''}
        </div>
        ${metaRow}
      </div>
    </div>
    <div class="tip-comp-title"><span>Состав</span><b>${player.board.length}</b></div>
    <div class="tip-units">${unitRows || '<div class="tip-empty">Поле пустое</div>'}${moreRow}</div>
    ${synergyChips}`;
  tooltip.classList.remove('hidden');
  positionTooltip(x, y);
}

function positionTooltip(x: number, y: number): void {
  const width = tooltip.offsetWidth || 260;
  const height = tooltip.offsetHeight || 190;
  let left = x + 16;
  let top = y + 16;
  if (left + width > window.innerWidth - 10) left = x - width - 16;
  if (top + height > window.innerHeight - 10) top = y - height - 16;
  tooltip.style.left = `${Math.max(8, left)}px`;
  tooltip.style.top = `${Math.max(8, top)}px`;
}

function hideTooltip(): void {
  tooltip.classList.add('hidden');
  tooltip.classList.remove('player-tip', 'xp-tip');
  lastTooltipDef = null;
  lastTooltipPlayer = null;
}

// ---------- Drag & drop ----------

canvas.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  if (!room || room.phase !== 'prep' || !room.self?.alive) return;
  const uid = scene.pickUnitAt(event.clientX, event.clientY);
  if (!uid || !room.self.board.some((unit) => unit.uid === uid)) return;
  beginDrag(uid, 'board', event);
});

benchCards.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  if (!room || room.phase !== 'prep' || !room.self?.alive) return;
  const target = (event.target as HTMLElement).closest('[data-bench-uid]') as HTMLElement | null;
  if (!target?.dataset.benchUid) return;
  beginDrag(target.dataset.benchUid, 'bench', event);
});

document.addEventListener('pointermove', (event) => {
  if (!drag || event.pointerId !== drag.pointerId) return;
  if (!drag.active) {
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 6) return;
    activateDrag();
  }
  event.preventDefault();
  updateGhostPosition(event.clientX, event.clientY);
  updateDropTarget(event.clientX, event.clientY);
});

document.addEventListener('pointerup', finishDrag);
document.addEventListener('pointercancel', () => cancelDrag());
window.addEventListener('blur', () => cancelDrag());

// ---------- UI events ----------

playerNameInput.addEventListener('change', () => {
  const name = currentName();
  net.send({ type: 'set_name', name });
});

document.addEventListener('click', (event) => {
  const target = (event.target as HTMLElement).closest('[data-open-screen]') as HTMLElement | null;
  let screen = target?.dataset.openScreen as ScreenName | undefined;
  if (!screen || !['menu', 'play', 'map', 'create'].includes(screen)) return;
  if (screen === 'create') {
    openCreateScreen();
    return;
  }
  // When a map is changed from inside a lobby, the back arrow returns to that lobby.
  if (screen === 'menu' && currentScreen === 'map' && room) screen = 'lobby';
  if (screen === 'menu' && currentScreen === 'create') screen = createOrigin;
  showScreen(screen);
});

byId('menuProfileBtn').addEventListener('click', openProfileModal);
byId('menuSettingsBtn').addEventListener('click', openGameSettingsModal);
byId('menuModesBtn').addEventListener('click', openModesModal);
byId('menuNetworkBtn').addEventListener('click', openNetworkModal);
byId('menuShopBtn').addEventListener('click', () => openShopModal('tower'));
byId('menuInventoryBtn').addEventListener('click', () => openInventoryModal('tower'));
document.addEventListener('click', (event) => {
  const toggle = (event.target as HTMLElement).closest('#soundToggle, [data-sound-toggle]');
  if (toggle) {
    toggleSoundMuted();
    return;
  }
  const target = event.target as HTMLElement | null;
  const semantic = target?.closest?.(
    '#xpBtn, #rerollBtn, #lockBtn, #shopToggleBtn, #shopCloseBtn, [data-buy], [data-selected-action="sell"], [data-selected-action="bench"]',
  );
  if (semantic) return;
  const control = target?.closest?.(
    'button:not(:disabled), [role="button"], a.btn, .btn, input[type="checkbox"], input[type="radio"], select, .map-card, .auth-tab, .setting-row, .mode-card, .network-tile, .bench-card, .unit-card',
  );
  if (control) uiBlip();
}, { capture: true });

let lastHoverSoundAt = 0;
document.addEventListener('pointerover', (event) => {
  if (!gameSettings.hoverSounds || Sound.isMuted()) return;
  const target = event.target as HTMLElement | null;
  const control = target?.closest?.(
    'button:not(:disabled), [role="button"], a.btn, .btn, .map-card, .bench-card, .unit-card, .shop-card, .mode-card, .network-tile, .setting-row, .menu-orb, .play-orb, .profile-block, .lobby-row, .player-slot, .auth-tab',
  ) as HTMLElement | null;
  if (!control) return;
  const from = event.relatedTarget as Node | null;
  if (from && control.contains(from)) return;
  const now = performance.now();
  if (now - lastHoverSoundAt < 70) return;
  lastHoverSoundAt = now;
  Sound.hover();
}, { capture: true });

document.addEventListener('input', (event) => {
  const target = event.target as HTMLInputElement | null;
  if (target?.matches?.('input[type="range"]')) Sound.tick();
}, { capture: true });

byId('quickPlay').addEventListener('click', () => startQuickMatch({ maxPlayers: 6 }));
mountQuickPlayHoverEffect();

interface QuickPlayParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  ttl: number;
  size: number;
  rot: number;
  vr: number;
  color: Rgb;
  shape: FrameAuraConfig['shape'];
  alpha: number;
}

interface QuickPlayBolt {
  age: number;
  ttl: number;
  alpha: number;
  width: number;
  lines: Array<Array<[number, number]>>;
}

/** Emits the equipped frame's particles behind the quick-play orb on hover. */
function mountQuickPlayHoverEffect(): void {
  const button = byId<HTMLButtonElement>('quickPlay');
  const host = button.parentElement;
  if (!host) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'quickplay-hover-confetti';
  canvas.setAttribute('aria-hidden', 'true');
  host.insertBefore(canvas, button);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let particles: QuickPlayParticle[] = [];
  let bolts: QuickPlayBolt[] = [];
  let raf = 0;
  let last = 0;
  let hovering = false;
  let fade = 0;
  let spawnAcc = 0;
  let boltAcc = 0;
  let width = 0;
  let height = 0;

  const auraConfig = (): FrameAuraConfig => {
    const id = getEquippedFrame();
    return id ? FRAME_AURAS[id] : FRAME_AURAS.gold;
  };

  const resize = (): void => {
    const rect = host.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const nextW = Math.max(320, Math.round(rect.width + 340));
    const nextH = Math.max(320, Math.round(rect.height + 340));
    const pixelW = Math.round(nextW * dpr);
    const pixelH = Math.round(nextH * dpr);
    if (canvas.width !== pixelW || canvas.height !== pixelH) {
      canvas.width = pixelW;
      canvas.height = pixelH;
      canvas.style.width = `${nextW}px`;
      canvas.style.height = `${nextH}px`;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    width = nextW;
    height = nextH;
  };

  const spawn = (x: number, y: number): void => {
    const config = auraConfig();
    for (let i = 0; i < 4; i++) {
      const angle = Math.random() * Math.PI * 2;
      // Spawn just outside the orb and fly outward so the halo is clearly visible.
      const radius = 26 + Math.random() * 42;
      const speed = 32 + Math.random() * 34;
      const drift = (Math.random() - 0.5) * speed * 0.22;
      particles.push({
        x: x + Math.cos(angle) * radius,
        y: y + Math.sin(angle) * radius,
        vx: Math.cos(angle) * speed - Math.sin(angle) * drift,
        vy: Math.sin(angle) * speed + Math.cos(angle) * drift,
        age: 0,
        ttl: 1.9 + Math.random() * 1.4,
        size: 5 + Math.random() * 10,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 6,
        color: config.colors[Math.floor(Math.random() * config.colors.length)] ?? config.colors[0],
        shape: config.shape,
        alpha: 0.45 + Math.random() * 0.35,
      });
    }
    if (particles.length > 70) particles = particles.slice(-70);
  };

  const spawnBolt = (): void => {
    if (bolts.length > 6) return;
    const cx = width / 2;
    const cy = height / 2;
    const angle = Math.random() * Math.PI * 2;
    const inner = 8;
    const outer = Math.min(width, height) * (0.26 + Math.random() * 0.2);
    const segments = 5 + Math.floor(Math.random() * 4);
    const main: Array<[number, number]> = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const r = inner + (outer - inner) * t;
      const jitter = (1 - t) * 0.12 + 0.03;
      const a = angle + (Math.random() - 0.5) * jitter * Math.PI;
      main.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    const lines: Array<Array<[number, number]>> = [main];
    const branchCount = 1 + Math.floor(Math.random() * 2);
    for (let b = 0; b < branchCount; b++) {
      const idx = 2 + Math.floor(Math.random() * Math.max(1, main.length - 3));
      const [bx, by] = main[idx];
      const branch: Array<[number, number]> = [[bx, by]];
      const bSeg = 2 + Math.floor(Math.random() * 3);
      const side = (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.45);
      for (let i = 1; i <= bSeg; i++) {
        const t = i / bSeg;
        const a = angle + side * t * 0.7 + (Math.random() - 0.5) * 0.15;
        const r = inner + (outer - inner) * (idx / segments + t * 0.28);
        branch.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
      lines.push(branch);
    }
    bolts.push({
      age: 0,
      ttl: 0.14 + Math.random() * 0.14,
      alpha: 0.65 + Math.random() * 0.25,
      width: 1.2 + Math.random() * 1,
      lines,
    });
  };

  const step = (time: number): void => {
    raf = window.requestAnimationFrame(step);
    const dt = last ? Math.min(0.04, (time - last) / 1000) : 0;
    last = time;
    resize();
    ctx.clearRect(0, 0, width, height);

    if (hovering) {
      spawnAcc += dt * 7;
      while (spawnAcc >= 1) {
        spawnAcc -= 1;
        spawn(width / 2, height / 2);
      }
      if (auraConfig().shape === 'electric') {
        boltAcc += dt * (0.9 + Math.random() * 0.8);
        while (boltAcc >= 1) {
          boltAcc -= 1;
          if (Math.random() < 0.75) spawnBolt();
        }
      } else {
        boltAcc = 0;
      }
    } else {
      spawnAcc = 0;
      boltAcc = 0;
    }
    fade = hovering ? Math.min(1, fade + dt * 4) : Math.max(0, fade - dt * 1.8);

    const alive: QuickPlayParticle[] = [];
    for (const particle of particles) {
      particle.age += dt;
      if (particle.age >= particle.ttl) continue;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= 1 - 0.08 * dt;
      particle.vy *= 1 - 0.08 * dt;
      particle.rot += particle.vr * dt;

      const progress = particle.age / particle.ttl;
      const fadeIn = Math.min(1, progress / 0.12);
      const fadeOut = 1 - Math.pow(progress, 1.5);
      const alpha = Math.max(0, fadeIn * fadeOut * particle.alpha * (0.25 + fade * 0.75));
      if (alpha <= 0.01) continue;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(particle.x, particle.y);
      ctx.rotate(particle.rot);
      drawFrameAuraShape(ctx, particle.shape, particle.size, particle.color);
      ctx.restore();
      alive.push(particle);
    }
    particles = alive;

    bolts = bolts.filter((bolt) => {
      bolt.age += dt;
      return bolt.age < bolt.ttl;
    });
    if (bolts.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const bolt of bolts) {
        const t = bolt.age / bolt.ttl;
        const flicker = 0.6 + 0.4 * Math.sin(t * 40 + bolt.alpha * 10);
        const a = bolt.alpha * (1 - t) * flicker * (0.25 + fade * 0.75);
        if (a <= 0.02) continue;
        for (let li = 0; li < bolt.lines.length; li++) {
          const pts = bolt.lines[li];
          if (pts.length < 2) continue;
          const isBranch = li > 0;
          const w = bolt.width * (isBranch ? 0.6 : 1);
          const trace = (): void => {
            ctx.beginPath();
            ctx.moveTo(pts[0][0], pts[0][1]);
            for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
          };
          ctx.globalAlpha = a * (isBranch ? 0.12 : 0.18);
          ctx.strokeStyle = 'rgba(120, 200, 255, 0.95)';
          ctx.lineWidth = w * 6;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          trace();
          ctx.stroke();
          ctx.globalAlpha = a * (isBranch ? 0.25 : 0.4);
          ctx.strokeStyle = 'rgba(150, 220, 255, 0.95)';
          ctx.lineWidth = w * 2.8;
          trace();
          ctx.stroke();
          ctx.globalAlpha = a * (isBranch ? 0.7 : 0.95);
          ctx.strokeStyle = 'rgba(230, 248, 255, 1)';
          ctx.lineWidth = w * 1.1;
          trace();
          ctx.stroke();
          ctx.globalAlpha = a * (isBranch ? 0.6 : 0.9);
          ctx.strokeStyle = 'rgba(255, 255, 255, 1)';
          ctx.lineWidth = Math.max(0.5, w * 0.45);
          trace();
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    if (!hovering && fade <= 0.01 && particles.length === 0 && bolts.length === 0) {
      window.cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
      fade = 0;
      ctx.clearRect(0, 0, width, height);
    }
  };

  const start = (): void => {
    hovering = true;
    if (!raf) {
      last = 0;
      raf = window.requestAnimationFrame(step);
    }
  };
  const stop = (): void => {
    hovering = false;
  };

  button.addEventListener('mouseenter', start);
  button.addEventListener('mouseleave', stop);
  button.addEventListener('focus', start);
  button.addEventListener('blur', stop);
}

byId<HTMLFormElement>('createForm').addEventListener('submit', (event) => {
  event.preventDefault();
  if (!requireOnline()) return;
  syncName();
  const form = new FormData(event.currentTarget as HTMLFormElement);
  const settings: Partial<LobbySettings> = {
    maxPlayers: Number(form.get('maxPlayers')),
    startingGold: Number(form.get('startingGold')),
    startingLevel: Number(form.get('startingLevel')),
    startingLives: Number(form.get('startingLives')),
    prepSeconds: Number(form.get('prepSeconds')),
    maxRounds: Number(form.get('maxRounds')),
    aiFill: form.get('aiFill') === 'on',
    privateLobby: form.get('privateLobby') === 'on',
  };
  gameOverShown = false;
  surrenderPending = false;
  net.send({ type: 'create_lobby', name: String(form.get('roomName') ?? 'Арена'), settings, ownedBots: ownedBotIds() });
});

byId('joinBtn').addEventListener('click', () => {
  if (!requireOnline()) return;
  syncName();
  const code = codeInput.value.trim().toUpperCase();
  if (code.length < 4) {
    toast('Введите код лобби.', 'error');
    return;
  }
  net.send({ type: 'join_lobby', code });
});

codeInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') byId<HTMLButtonElement>('joinBtn').click();
});

codeInput.addEventListener('input', () => {
  codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
});

byId('refreshLobbies').addEventListener('click', () => net.send({ type: 'list_lobbies' }));

mapGrid.addEventListener('click', (event) => {
  const target = (event.target as HTMLElement).closest('[data-map-choice]') as HTMLElement | null;
  const id = target?.dataset.mapChoice;
  if (!id || !MAP_OPTIONS.some((entry) => entry.id === id)) return;
  selectMap(id as MapId);
});

shopToggleBtn.addEventListener('click', () => {
  if (!room?.self?.alive || room.phase !== 'prep') return;
  setShopOpen(!shopOpen);
});

shopCloseBtn.addEventListener('click', () => setShopOpen(false));

lobbyList.addEventListener('click', (event) => {
  const target = (event.target as HTMLElement).closest('[data-join]') as HTMLElement | null;
  if (!target) return;
  syncName();
  net.send({ type: 'join_lobby', code: target.dataset.join ?? '' });
});

byId('copyCode').addEventListener('click', async () => {
  if (!room) return;
  try {
    await navigator.clipboard.writeText(room.code);
    toast('Код скопирован.', 'success');
  } catch {
    toast(`Код: ${room.code}`);
  }
});

readyBtn.addEventListener('click', () => {
  const me = room?.players.find((player) => player.id === room?.selfId);
  net.send({ type: 'ready', ready: !me?.ready });
});

startBtn.addEventListener('click', () => {
  net.send({ type: 'start_game' });
});

for (const id of ['leaveLobbyTop']) {
  byId(id).addEventListener('click', () => {
    net.send({ type: 'leave_lobby' });
    resetToMenu();
  });
}

byId('backToMenu').addEventListener('click', () => {
  net.send({ type: 'leave_lobby' });
  resetToMenu();
});

byId('spectatorLeave').addEventListener('click', () => {
  net.send({ type: 'leave_lobby' });
  resetToMenu();
});

rulesBtn.addEventListener('click', openRulesModal);
surrenderBtn.addEventListener('click', openSurrenderModal);

xpBtn.addEventListener('click', () => {
  uiSound('xp');
  net.send({ type: 'buy_xp' });
});
const xpArea = xpBtn.parentElement;
xpArea?.addEventListener('pointermove', (event) => {
  const overButton = pointInRect(xpBtn, event.clientX, event.clientY);
  const overMeter = pointInRect(xpMeter, event.clientX, event.clientY);
  setXpHover(overButton || overMeter);
});
xpArea?.addEventListener('pointerleave', () => setXpHover(false));
byId('rerollBtn').addEventListener('click', () => {
  uiSound('reroll');
  net.send({ type: 'reroll' });
});
byId('lockBtn').addEventListener('click', () => {
  uiSound('lock');
  net.send({ type: 'toggle_lock' });
});

shopCards.addEventListener('click', (event) => {
  const target = (event.target as HTMLElement).closest('[data-buy]') as HTMLElement | null;
  if (!target) return;
  uiSound('buy');
  net.send({ type: 'buy_unit', index: Number(target.dataset.buy) });
  hideTooltip();
});

benchCards.addEventListener('click', (event) => {
  if (suppressBenchClick) {
    suppressBenchClick = false;
    return;
  }
  const target = (event.target as HTMLElement).closest('[data-bench-uid]') as HTMLElement | null;
  if (!target) return;
  const uid = target.dataset.benchUid ?? null;
  selectedUid = selectedUid === uid ? null : uid;
  uiSound('select');
  refreshSelection();
});

selectedPanel.addEventListener('click', (event) => {
  const target = (event.target as HTMLElement).closest('[data-selected-action]') as HTMLElement | null;
  if (!target || !selectedUid) return;
  const action = target.dataset.selectedAction;
  if (action === 'bench') {
    uiSound('place');
    net.send({ type: 'move_unit', uid: selectedUid, to: { type: 'bench' } });
    selectedUid = null;
    refreshSelection();
  } else if (action === 'sell') {
    uiSound('sell');
    net.send({ type: 'sell_unit', uid: selectedUid });
    selectedUid = null;
    refreshSelection();
  }
});

document.addEventListener('pointerover', (event) => {
  const playerTarget = (event.target as HTMLElement).closest('[data-player-id]') as HTMLElement | null;
  if (playerTarget?.dataset.playerId) {
    const rect = playerTarget.getBoundingClientRect();
    showPlayerTooltip(playerTarget.dataset.playerId, rect.left + rect.width / 2, rect.top);
    return;
  }
  const target = (event.target as HTMLElement).closest('[data-def]') as HTMLElement | null;
  if (!target || !target.dataset.def) return;
  const star = Number(target.dataset.star ?? 1);
  const rect = target.getBoundingClientRect();
  showTooltip(target.dataset.def, star, rect.left + rect.width / 2, rect.top);
});

document.addEventListener('pointerout', (event) => {
  const from = (event.target as HTMLElement).closest('[data-def], [data-player-id]') as HTMLElement | null;
  if (!from) return;
  const to =
    event.relatedTarget instanceof Element
      ? (event.relatedTarget.closest('[data-def], [data-player-id]') as HTMLElement | null)
      : null;
  if (to === from) return;
  hideTooltip();
});

document.addEventListener('pointermove', (event) => {
  if (!tooltip.classList.contains('hidden')) positionTooltip(event.clientX, event.clientY);
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (document.getElementById('storePreviewModal')) {
      uiSound('close');
      closeStorePreview();
    } else if (drag) cancelDrag();
    else if (modalRoot.innerHTML) closeModal();
    else if (shopOpen) setShopOpen(false);
    else if (selectedUid) {
      selectedUid = null;
      refreshSelection();
    }
    return;
  }
  const target = event.target as HTMLElement | null;
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
  if ((event.key === 'b' || event.key === 'B') && currentScreen === 'game') {
    if (room?.self?.alive && room.phase === 'prep') {
      event.preventDefault();
      setShopOpen(!shopOpen);
    }
  }
  if ((event.key === 'f' || event.key === 'F') && currentScreen === 'game') {
    const buy = byId<HTMLButtonElement>('xpBtn');
    if (!buy.disabled) {
      event.preventDefault();
      uiSound('xp');
      net.send({ type: 'buy_xp' });
    }
  }
});

// Закрытие магазина при клике ВНЕ .shop-frame
document.addEventListener('click', (event) => {
  // 1. Если магазин и так закрыт — ничего не делаем
  if (!shopOpen) return;

  const target = event.target as HTMLElement;

  // 2. Если кликнули по кнопке открытия магазина — игнорируем (у неё своя логика)
  if (shopToggleBtn.contains(target)) return;

  // 3. Если кликнули НЕ внутри .shop-frame — закрываем магазин
  if (!shopFrame.contains(target)) {
    setShopOpen(false);
  }
});

window.setInterval(updateClock, 200);

// Map Lab publishes maps through /api/maps. Refresh when the window regains
// focus so the menu backdrop never keeps a stale build of the selected map.
window.addEventListener('focus', () => {
  void refreshCustomMaps();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') void refreshCustomMaps();
});

if (storedName) {
  playerNameInput.value = storedName;
}
async function boot(): Promise<void> {
  const remembered = rememberedProfile();
  // A remembered profile opens the menu without flashing the auth screen while
  // server tuning and maps are still loading.
  if (remembered) document.getElementById('auth-screen')?.classList.remove('active');
  else clearActiveProfile();
  ensureDefaultOwnership();
  // Pull the tuning published from the Unit Lab before the first room state
  // arrives, so new models, animations and stats all use the same values.
  await loadTuningFromServer();
  // Custom maps published from the Map Lab are merged into the picker and can
  // be restored from localStorage even if they were not available at startup.
  await loadMapsFromServer();
  mergeCustomMapOptions();
  const stored = storedMapId();
  currentMap = stored && MAP_OPTIONS.some((entry) => entry.id === stored) ? stored : currentMap;
  if (!isMapOwned(currentMap)) {
    const equipped = equippedMapId();
    currentMap = equipped && MAP_OPTIONS.some((entry) => entry.id === equipped) ? (equipped as MapId) : 'jaddy';
    localStorage.setItem('afterchess.map', currentMap);
  }
  scene.setMap(currentMap, getCustomMap(currentMap));
  renderMapGrid();
  syncMapLabels();
  syncNameLabels();
  syncAvatarUI();
  syncMenuAsh();
  syncSoundToggles();
  setupAuth();
  setupAuthListeners();
  menuBackdrop = new MenuBackdrop(menuCanvas, currentMap, getCustomMap(currentMap));
  document.documentElement.classList.remove('auth-pending');
  if (remembered) {
    enterWithProfile(remembered.name, remembered.avatar);
  } else {
    net.resetIdentity();
    showScreen('auth');
  }
}

void boot();
