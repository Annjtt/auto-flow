export type UnitSoundEventName = 'attack' | 'cast' | 'hit' | 'death';
export type UnitSoundWave = 'sine' | 'triangle' | 'square' | 'sawtooth';

export interface UnitSoundEventConfig {
  enabled: boolean;
  wave: UnitSoundWave;
  freq: number;
  freqEnd: number;
  duration: number;
  gain: number;
  filter: number;
  noise: number;
  noiseFilter: number;
}

export interface UnitSoundProfile {
  attack: UnitSoundEventConfig;
  cast: UnitSoundEventConfig;
  hit: UnitSoundEventConfig;
  death: UnitSoundEventConfig;
}

export const UNIT_SOUND_EVENTS: UnitSoundEventName[];

export function defaultUnitSoundEvent(event: UnitSoundEventName, attackStyle?: string, defId?: string): UnitSoundEventConfig;
export function defaultUnitSoundProfile(attackStyle?: string, defId?: string): UnitSoundProfile;
export function normalizeUnitSoundProfile(raw: unknown, attackStyle?: string, defId?: string): UnitSoundProfile;
export function setUnitSoundConfig(unitId: string, profile: unknown, attackStyle?: string): void;
export function getUnitSoundConfig(unitId: string, attackStyle?: string): UnitSoundProfile;
export function clearUnitSoundConfigs(): void;
export function initUnitSoundUnlock(): void;
export function setUnitSoundEnabled(value: boolean): void;
export function getUnitSoundEnabled(): boolean;
export function setUnitSoundVolume(value: number): void;
export function getUnitSoundVolume(): number;
export function setUnitSoundMuted(value: boolean): void;
export function isUnitSoundMuted(): boolean;
export function previewUnitSoundEvent(event: UnitSoundEventName, profile: unknown, attackStyle?: string): void;
export function playUnitSound(unitId: string, event: UnitSoundEventName, attackStyle?: string): void;
export function playUnitAttack(unitId: string, attackStyle?: string): void;
export function playUnitCast(unitId: string, attackStyle?: string): void;
export function playUnitHit(unitId: string, attackStyle?: string): void;
export function playUnitDeath(unitId: string, attackStyle?: string): void;
