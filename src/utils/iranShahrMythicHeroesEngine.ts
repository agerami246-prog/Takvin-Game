/**
 * @file iranShahrMythicHeroesEngine.ts
 * @description Pure deterministic engine for Iran-Shahr Mythic Hero collectible cards,
 * unlock/upgrade/deploy progression, Zero-Allocation combat snapshot computation,
 * and canonical 3D monument fallback coordinates.
 *
 * Engineering guarantees:
 * - Zero side effects on import, SSR/Vitest safe (no mandatory window/document/WebGL).
 * - schemaVersion: 2 compatible, saveId-scoped storage registered in `iranShahrBundleEngine`.
 * - NaN/Infinity-safe numeric guards and anti-soft-lock floors (Rostam starts unlocked).
 * - Zero-allocation `computeMythicHeroesSnapshotInto` hot path.
 */

import {
  IRANSHAHR_STATE_CHANGE_EVENT,
  resolveIranShahrScopedStorageKey,
  type IranShahrSaveData,
} from './iranShahrSaveEngine';
import type { LiteraryPortraitId } from './iranShahrLiteraryEngine';

export const MYTHIC_HEROES_STORAGE_KEY = 'takvin_iranshahr_mythic_heroes_v1' as const;

export const MYTHIC_HERO_MAX_LEVEL = 10 as const;
export const MYTHIC_HERO_MAX_DEPLOYED = 3 as const;
export const MYTHIC_HERO_MIN_LEVEL = 1 as const;
export const DEFAULT_FREE_MYTHIC_HERO_ID = 'rostam' as const;

export type MythicHeroId =
  | 'rostam'
  | 'cyrus'
  | 'simurgh'
  | 'kaveh'
  | 'arash'
  | 'khajeh_nasir';

export type MythicHeroRarity = 'mythic' | 'legendary' | 'epic';

export type MythicHeroRoleId =
  | 'vanguard'
  | 'commander'
  | 'guardian_healer'
  | 'heavy_defender'
  | 'ranged_marksman'
  | 'strategic_sage';

export type MythicHeroEmblemId =
  | 'mace_helm'
  | 'royal_crown'
  | 'simurgh_wing'
  | 'banner_shield'
  | 'bow_arrow'
  | 'astrolabe';

export interface MythicHeroStats {
  readonly attack: number;
  readonly defense: number;
  readonly wisdom: number;
  readonly hp: number;
}

export interface MythicHeroCost {
  readonly gold: number;
  readonly energy: number;
}

export interface MythicHeroDefinition {
  readonly id: MythicHeroId;
  readonly nameFa: string;
  readonly epithetFa: string;
  readonly rarity: MythicHeroRarity;
  readonly rarityLabelFa: string;
  readonly role: MythicHeroRoleId;
  readonly roleLabelFa: string;
  readonly skillNameFa: string;
  readonly skillDescFa: string;
  readonly baseStats: MythicHeroStats;
  readonly growthPerLevel: MythicHeroStats;
  readonly unlockCost: MythicHeroCost;
  readonly upgradeBaseCost: MythicHeroCost;
  readonly freeStarter: boolean;
  readonly portraitId: LiteraryPortraitId | 'kaveh' | 'arash';
  readonly portraitAssetPath: string;
  readonly emblemId: MythicHeroEmblemId;
  readonly stars: number;
}

export interface MythicHeroProgressRecord {
  readonly unlocked: boolean;
  readonly level: number;
}

export interface MythicHeroesOperationalState {
  readonly schemaVersion: 2;
  readonly heroes: Record<MythicHeroId, MythicHeroProgressRecord>;
  readonly deployedHeroIds: MythicHeroId[];
  readonly lastUpdatedAt: number;
}

export interface MythicHeroesSnapshot {
  totalAttackBonus: number;
  totalDefenseBonus: number;
  totalWisdomBonus: number;
  totalHpBonus: number;
  deployedCount: number;
  unlockedCount: number;
  totalTeamPower: number;
  combatPowerMultiplierPercent: number;
  dungeonWisdomBonus: number;
  averageDeployedLevel: number;
}

export interface MythicHeroUnlockResult {
  readonly ok: boolean;
  readonly reason?: 'invalid_hero' | 'already_unlocked' | 'insufficient_resources';
  readonly messageFa: string;
  readonly nextSave: IranShahrSaveData;
  readonly nextState: MythicHeroesOperationalState;
}

export interface MythicHeroUpgradeResult {
  readonly ok: boolean;
  readonly reason?: 'invalid_hero' | 'not_unlocked' | 'max_level' | 'insufficient_resources';
  readonly messageFa: string;
  readonly nextSave: IranShahrSaveData;
  readonly nextState: MythicHeroesOperationalState;
}

export interface MythicHeroDeployResult {
  readonly ok: boolean;
  readonly action: 'deployed' | 'undeployed' | 'blocked';
  readonly reason?: 'invalid_hero' | 'not_unlocked' | 'squad_full';
  readonly messageFa: string;
  readonly nextState: MythicHeroesOperationalState;
}

export const ALL_MYTHIC_HERO_IDS: readonly MythicHeroId[] = Object.freeze([
  'rostam',
  'cyrus',
  'simurgh',
  'kaveh',
  'arash',
  'khajeh_nasir',
]);

export const MYTHIC_HERO_CATALOG: Readonly<Record<MythicHeroId, MythicHeroDefinition>> =
  Object.freeze({
    rostam: {
      id: 'rostam',
      nameFa: 'رستم دستان',
      epithetFa: 'تهمتن زابلستان',
      rarity: 'mythic',
      rarityLabelFa: 'اسطوره‌ای',
      role: 'vanguard',
      roleLabelFa: 'پیشتاز خط مقدم',
      skillNameFa: 'ضربه گرز گاوسر',
      skillDescFa: 'آسیب سنگین و شکستن دفاع دشمن در خط نخست نبرد.',
      baseStats: { attack: 48, defense: 36, wisdom: 18, hp: 420 },
      growthPerLevel: { attack: 12, defense: 8, wisdom: 3, hp: 75 },
      unlockCost: { gold: 0, energy: 0 },
      upgradeBaseCost: { gold: 120, energy: 45 },
      freeStarter: true,
      portraitId: 'rostam',
      portraitAssetPath: '/assets/iran_shahr/portraits/rostam.png',
      emblemId: 'mace_helm',
      stars: 5,
    },
    cyrus: {
      id: 'cyrus',
      nameFa: 'کوروش بزرگ',
      epithetFa: 'بنیان‌گذار عدل و اتحاد',
      rarity: 'mythic',
      rarityLabelFa: 'اسطوره‌ای',
      role: 'commander',
      roleLabelFa: 'فرمانده دادگر',
      skillNameFa: 'منشور اتحاد',
      skillDescFa: 'افزایش قدرت حمله، پایداری و روحیه کل تیم اعزامی.',
      baseStats: { attack: 38, defense: 38, wisdom: 34, hp: 390 },
      growthPerLevel: { attack: 9, defense: 9, wisdom: 7, hp: 68 },
      unlockCost: { gold: 180, energy: 70 },
      upgradeBaseCost: { gold: 135, energy: 55 },
      freeStarter: false,
      portraitId: 'cyrus',
      portraitAssetPath: '/assets/iran_shahr/portraits/cyrus.png',
      emblemId: 'royal_crown',
      stars: 5,
    },
    simurgh: {
      id: 'simurgh',
      nameFa: 'سیمرغ افسانه‌ای',
      epithetFa: 'نگهبان قاف و خرد',
      rarity: 'legendary',
      rarityLabelFa: 'کیهانی',
      role: 'guardian_healer',
      roleLabelFa: 'محافظ و درمانگر',
      skillNameFa: 'پر نورین',
      skillDescFa: 'احیا و سپر محافظ تیم در برابر موج نسیان و آسیب سنگین.',
      baseStats: { attack: 30, defense: 34, wisdom: 46, hp: 410 },
      growthPerLevel: { attack: 6, defense: 8, wisdom: 11, hp: 78 },
      unlockCost: { gold: 240, energy: 110 },
      upgradeBaseCost: { gold: 150, energy: 65 },
      freeStarter: false,
      portraitId: 'simurgh',
      portraitAssetPath: '/assets/iran_shahr/portraits/simurgh.png',
      emblemId: 'simurgh_wing',
      stars: 5,
    },
    kaveh: {
      id: 'kaveh',
      nameFa: 'کاوه آهنگر',
      epithetFa: 'درفش‌دار آزادگان',
      rarity: 'epic',
      rarityLabelFa: 'حماسی',
      role: 'heavy_defender',
      roleLabelFa: 'مدافع سنگین',
      skillNameFa: 'برافراشتن درفش کاویانی',
      skillDescFa: 'سپر دفاعی کل تیم و مقاومت پایدار در برابر موج‌های یورش.',
      baseStats: { attack: 32, defense: 44, wisdom: 16, hp: 460 },
      growthPerLevel: { attack: 7, defense: 11, wisdom: 3, hp: 90 },
      unlockCost: { gold: 120, energy: 45 },
      upgradeBaseCost: { gold: 95, energy: 35 },
      freeStarter: false,
      portraitId: 'kaveh',
      portraitAssetPath: '/assets/iran_shahr/portraits/kaveh.png',
      emblemId: 'banner_shield',
      stars: 4,
    },
    arash: {
      id: 'arash',
      nameFa: 'آرش کمانگیر',
      epithetFa: 'گسترنده مرز سپید',
      rarity: 'epic',
      rarityLabelFa: 'حماسی',
      role: 'ranged_marksman',
      roleLabelFa: 'تیرانداز دوربرد',
      skillNameFa: 'تیر مرزگستر',
      skillDescFa: 'ضربه بحرانی دوربرد و دقیق بر هدف اصلی میدان.',
      baseStats: { attack: 46, defense: 22, wisdom: 28, hp: 310 },
      growthPerLevel: { attack: 13, defense: 4, wisdom: 6, hp: 52 },
      unlockCost: { gold: 140, energy: 55 },
      upgradeBaseCost: { gold: 105, energy: 40 },
      freeStarter: false,
      portraitId: 'arash',
      portraitAssetPath: '/assets/iran_shahr/portraits/arash.png',
      emblemId: 'bow_arrow',
      stars: 4,
    },
    khajeh_nasir: {
      id: 'khajeh_nasir',
      nameFa: 'خواجه نصیرالدین طوسی',
      epithetFa: 'استاد رصدخانه مراغه',
      rarity: 'epic',
      rarityLabelFa: 'حماسی',
      role: 'strategic_sage',
      roleLabelFa: 'حکیم استراتژیک',
      skillNameFa: 'رصد افلاک',
      skillDescFa: 'تقویت خرد، دقت تاکتیکی و بازدهی مهارت‌های کل تیم.',
      baseStats: { attack: 22, defense: 28, wisdom: 52, hp: 320 },
      growthPerLevel: { attack: 4, defense: 6, wisdom: 13, hp: 56 },
      unlockCost: { gold: 150, energy: 80 },
      upgradeBaseCost: { gold: 110, energy: 50 },
      freeStarter: false,
      portraitId: 'khajeh_nasir',
      portraitAssetPath: '/assets/iran_shahr/portraits/khajeh_nasir.png',
      emblemId: 'astrolabe',
      stars: 4,
    },
  });

export const MYTHIC_HERO_LIST: readonly MythicHeroDefinition[] = Object.freeze(
  ALL_MYTHIC_HERO_IDS.map((id) => MYTHIC_HERO_CATALOG[id]),
);

/**
 * Canonical base coordinates matching WorldLandmarks3D.tsx Iran-Shahr placements.
 * Used only as a safe fallback when live terrain-snapped placement map has not reported yet.
 */
export const IRANSHAHR_MONUMENT_FALLBACK_COORDS: Readonly<
  Record<string, readonly [number, number, number]>
> = Object.freeze({
  shushtar_watermills: [-210, 6, 140],
  qanat_system: [235, 6, -135],
  pasargadae_garden: [-145, 6, -155],
  yazd_windcatchers: [175, 6, 165],
  traditional_icehouse: [105, 6, -215],
  maragheh_observatory: [-230, 8, -230],
  gundishapur_academy: [-195, 6, 235],
  persepolis: [25, 8, -185],
  chogha_zanbil: [-265, 6, 65],
  bam_citadel: [245, 6, 180],
  alamut_castle: [-110, 10, -245],
  grand_bazaar: [165, 6, 25],
  shah_abbasi_caravanserai: [95, 6, 240],
  khaju_bridge: [-115, 6, 235],
  adur_gushnasp: [-285, 8, -145],
  ctesiphon_arch: [165, 6, 295],
  bistoon_inscription: [-330, 8, -290],
  soltaniyeh_dome: [310, 8, -265],
  historic_watchtowers: [-245, 6, 315],
  ancestral_mausoleum: [265, 6, 295],
});

function isValidMythicHeroId(value: unknown): value is MythicHeroId {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(MYTHIC_HERO_CATALOG, value)
  );
}

function clampFiniteInt(raw: unknown, min: number, max: number, fallback: number): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return fallback;
  const rounded = Math.trunc(num);
  if (rounded < min) return min;
  if (rounded > max) return max;
  return rounded;
}

function sanitizePlunderAmount(raw: unknown): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.floor(num);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Restricted storage environment
  }
  return null;
}

export function getMythicHeroesStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(MYTHIC_HEROES_STORAGE_KEY, saveId);
}

export function createEmptyMythicHeroesSnapshot(): MythicHeroesSnapshot {
  return {
    totalAttackBonus: 0,
    totalDefenseBonus: 0,
    totalWisdomBonus: 0,
    totalHpBonus: 0,
    deployedCount: 0,
    unlockedCount: 0,
    totalTeamPower: 0,
    combatPowerMultiplierPercent: 0,
    dungeonWisdomBonus: 0,
    averageDeployedLevel: 0,
  };
}

export function getDefaultMythicHeroesState(): MythicHeroesOperationalState {
  return {
    schemaVersion: 2,
    heroes: {
      rostam: { unlocked: true, level: 1 },
      cyrus: { unlocked: false, level: 1 },
      simurgh: { unlocked: false, level: 1 },
      kaveh: { unlocked: false, level: 1 },
      arash: { unlocked: false, level: 1 },
      khajeh_nasir: { unlocked: false, level: 1 },
    },
    deployedHeroIds: [DEFAULT_FREE_MYTHIC_HERO_ID],
    lastUpdatedAt: 0,
  };
}

export function sanitizeMythicHeroesState(raw: unknown): MythicHeroesOperationalState {
  const defaults = getDefaultMythicHeroesState();
  if (!isPlainObject(raw)) {
    return defaults;
  }

  const rawHeroes = isPlainObject(raw.heroes) ? raw.heroes : {};
  const nextHeroes: Record<MythicHeroId, MythicHeroProgressRecord> = {
    rostam: { unlocked: true, level: 1 },
    cyrus: { unlocked: false, level: 1 },
    simurgh: { unlocked: false, level: 1 },
    kaveh: { unlocked: false, level: 1 },
    arash: { unlocked: false, level: 1 },
    khajeh_nasir: { unlocked: false, level: 1 },
  };

  for (let i = 0; i < ALL_MYTHIC_HERO_IDS.length; i += 1) {
    const id = ALL_MYTHIC_HERO_IDS[i];
    const def = MYTHIC_HERO_CATALOG[id];
    const entry = isPlainObject(rawHeroes[id]) ? rawHeroes[id] : undefined;
    const unlocked = def.freeStarter ? true : Boolean(entry?.unlocked);
    const level = clampFiniteInt(
      entry?.level,
      MYTHIC_HERO_MIN_LEVEL,
      MYTHIC_HERO_MAX_LEVEL,
      MYTHIC_HERO_MIN_LEVEL,
    );
    nextHeroes[id] = { unlocked, level };
  }

  const rawDeployed = Array.isArray(raw.deployedHeroIds) ? raw.deployedHeroIds : [];
  const nextDeployed: MythicHeroId[] = [];
  for (let i = 0; i < rawDeployed.length; i += 1) {
    const candidate = rawDeployed[i];
    if (!isValidMythicHeroId(candidate)) continue;
    if (!nextHeroes[candidate].unlocked) continue;
    if (nextDeployed.includes(candidate)) continue;
    if (nextDeployed.length >= MYTHIC_HERO_MAX_DEPLOYED) break;
    nextDeployed.push(candidate);
  }

  // If raw payload had no valid deployed array field at all, preserve default starter deployment.
  if (!Array.isArray(raw.deployedHeroIds) && nextDeployed.length === 0) {
    nextDeployed.push(DEFAULT_FREE_MYTHIC_HERO_ID);
  }

  const rawTimestamp = typeof raw.lastUpdatedAt === 'number' ? raw.lastUpdatedAt : Number(raw.lastUpdatedAt);
  const lastUpdatedAt =
    Number.isFinite(rawTimestamp) && rawTimestamp > 0 ? Math.trunc(rawTimestamp) : 0;

  return {
    schemaVersion: 2,
    heroes: nextHeroes,
    deployedHeroIds: nextDeployed,
    lastUpdatedAt,
  };
}

export function loadMythicHeroesState(saveId?: string | null): MythicHeroesOperationalState {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return getDefaultMythicHeroesState();
  }
  try {
    const raw = storage.getItem(getMythicHeroesStorageKey(saveId));
    if (!raw) {
      return getDefaultMythicHeroesState();
    }
    return sanitizeMythicHeroesState(JSON.parse(raw));
  } catch {
    return getDefaultMythicHeroesState();
  }
}

export function saveMythicHeroesState(
  state: MythicHeroesOperationalState,
  saveId?: string | null,
): MythicHeroesOperationalState {
  const sanitized = sanitizeMythicHeroesState(state);
  const storage = getSafeLocalStorage();
  if (storage) {
    try {
      storage.setItem(getMythicHeroesStorageKey(saveId), JSON.stringify(sanitized));
    } catch {
      // Ignore storage quota or restricted-mode errors
    }
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT));
    } catch {
      // Ignore event errors in non-DOM test shims
    }
  }
  return sanitized;
}

export function computeMythicHeroEffectiveStats(
  heroId: MythicHeroId,
  level: number,
): MythicHeroStats {
  const def = MYTHIC_HERO_CATALOG[heroId] ?? MYTHIC_HERO_CATALOG.rostam;
  const safeLevel = clampFiniteInt(level, MYTHIC_HERO_MIN_LEVEL, MYTHIC_HERO_MAX_LEVEL, 1);
  const bonusLevels = safeLevel - 1;
  return {
    attack: Math.max(1, Math.round(def.baseStats.attack + def.growthPerLevel.attack * bonusLevels)),
    defense: Math.max(
      1,
      Math.round(def.baseStats.defense + def.growthPerLevel.defense * bonusLevels),
    ),
    wisdom: Math.max(1, Math.round(def.baseStats.wisdom + def.growthPerLevel.wisdom * bonusLevels)),
    hp: Math.max(10, Math.round(def.baseStats.hp + def.growthPerLevel.hp * bonusLevels)),
  };
}

export function computeMythicHeroUpgradeCost(
  heroId: MythicHeroId,
  currentLevel: number,
): MythicHeroCost {
  const def = MYTHIC_HERO_CATALOG[heroId] ?? MYTHIC_HERO_CATALOG.rostam;
  const safeLevel = clampFiniteInt(currentLevel, MYTHIC_HERO_MIN_LEVEL, MYTHIC_HERO_MAX_LEVEL, 1);
  const mult = 1 + (safeLevel - 1) * 0.45;
  return {
    gold: Math.max(10, Math.round(def.upgradeBaseCost.gold * mult)),
    energy: Math.max(5, Math.round(def.upgradeBaseCost.energy * mult)),
  };
}

export function unlockMythicHero(
  saveData: IranShahrSaveData,
  opState: MythicHeroesOperationalState,
  heroId: MythicHeroId,
): MythicHeroUnlockResult {
  const safeState = sanitizeMythicHeroesState(opState);
  if (!isValidMythicHeroId(heroId)) {
    return {
      ok: false,
      reason: 'invalid_hero',
      messageFa: 'قهرمان انتخاب‌شده معتبر نیست.',
      nextSave: saveData,
      nextState: safeState,
    };
  }

  const def = MYTHIC_HERO_CATALOG[heroId];
  const record = safeState.heroes[heroId];
  if (record.unlocked) {
    return {
      ok: false,
      reason: 'already_unlocked',
      messageFa: `${def.nameFa} پیش‌تر فراخوانی شده است.`,
      nextSave: saveData,
      nextState: safeState,
    };
  }

  const curGold = sanitizePlunderAmount(saveData?.gatheredPlunder?.gold);
  const curEnergy = sanitizePlunderAmount(saveData?.gatheredPlunder?.energy);
  const costGold = sanitizePlunderAmount(def.unlockCost.gold);
  const costEnergy = sanitizePlunderAmount(def.unlockCost.energy);

  if (curGold < costGold || curEnergy < costEnergy) {
    return {
      ok: false,
      reason: 'insufficient_resources',
      messageFa: `برای فراخوانی ${def.nameFa} به ${costGold.toLocaleString('fa-IR')} طلا و ${costEnergy.toLocaleString('fa-IR')} انرژی نیاز دارید.`,
      nextSave: saveData,
      nextState: safeState,
    };
  }

  const nextSave: IranShahrSaveData = {
    ...saveData,
    gatheredPlunder: {
      ...saveData.gatheredPlunder,
      gold: Math.max(0, curGold - costGold),
      energy: Math.max(0, curEnergy - costEnergy),
    },
  };

  const nextDeployed =
    safeState.deployedHeroIds.length < MYTHIC_HERO_MAX_DEPLOYED &&
    !safeState.deployedHeroIds.includes(heroId)
      ? [...safeState.deployedHeroIds, heroId]
      : [...safeState.deployedHeroIds];

  const nextState: MythicHeroesOperationalState = {
    schemaVersion: 2,
    heroes: {
      ...safeState.heroes,
      [heroId]: { unlocked: true, level: 1 },
    },
    deployedHeroIds: nextDeployed,
    lastUpdatedAt: Date.now(),
  };

  return {
    ok: true,
    messageFa:
      nextDeployed.includes(heroId) && !safeState.deployedHeroIds.includes(heroId)
        ? `${def.nameFa} فراخوانی شد و به ترکیب فعال پیوست.`
        : `${def.nameFa} به کلکسیون قهرمانان اسطوره‌ای افزوده شد.`,
    nextSave,
    nextState,
  };
}

export function upgradeMythicHero(
  saveData: IranShahrSaveData,
  opState: MythicHeroesOperationalState,
  heroId: MythicHeroId,
): MythicHeroUpgradeResult {
  const safeState = sanitizeMythicHeroesState(opState);
  if (!isValidMythicHeroId(heroId)) {
    return {
      ok: false,
      reason: 'invalid_hero',
      messageFa: 'قهرمان انتخاب‌شده معتبر نیست.',
      nextSave: saveData,
      nextState: safeState,
    };
  }

  const def = MYTHIC_HERO_CATALOG[heroId];
  const record = safeState.heroes[heroId];
  if (!record.unlocked) {
    return {
      ok: false,
      reason: 'not_unlocked',
      messageFa: `ابتدا باید ${def.nameFa} را فراخوانی کنید.`,
      nextSave: saveData,
      nextState: safeState,
    };
  }

  if (record.level >= MYTHIC_HERO_MAX_LEVEL) {
    return {
      ok: false,
      reason: 'max_level',
      messageFa: `${def.nameFa} به اوج سطح اسطوره‌ای رسیده است.`,
      nextSave: saveData,
      nextState: safeState,
    };
  }

  const cost = computeMythicHeroUpgradeCost(heroId, record.level);
  const curGold = sanitizePlunderAmount(saveData?.gatheredPlunder?.gold);
  const curEnergy = sanitizePlunderAmount(saveData?.gatheredPlunder?.energy);

  if (curGold < cost.gold || curEnergy < cost.energy) {
    return {
      ok: false,
      reason: 'insufficient_resources',
      messageFa: `برای ارتقای ${def.nameFa} به ${cost.gold.toLocaleString('fa-IR')} طلا و ${cost.energy.toLocaleString('fa-IR')} انرژی نیاز دارید.`,
      nextSave: saveData,
      nextState: safeState,
    };
  }

  const nextLevel = Math.min(MYTHIC_HERO_MAX_LEVEL, record.level + 1);
  const nextSave: IranShahrSaveData = {
    ...saveData,
    gatheredPlunder: {
      ...saveData.gatheredPlunder,
      gold: Math.max(0, curGold - cost.gold),
      energy: Math.max(0, curEnergy - cost.energy),
    },
  };

  const nextState: MythicHeroesOperationalState = {
    schemaVersion: 2,
    heroes: {
      ...safeState.heroes,
      [heroId]: { unlocked: true, level: nextLevel },
    },
    deployedHeroIds: [...safeState.deployedHeroIds],
    lastUpdatedAt: Date.now(),
  };

  return {
    ok: true,
    messageFa: `${def.nameFa} به سطح ${nextLevel.toLocaleString('fa-IR')} ارتقا یافت.`,
    nextSave,
    nextState,
  };
}

export function toggleDeployMythicHero(
  opState: MythicHeroesOperationalState,
  heroId: MythicHeroId,
): MythicHeroDeployResult {
  const safeState = sanitizeMythicHeroesState(opState);
  if (!isValidMythicHeroId(heroId)) {
    return {
      ok: false,
      action: 'blocked',
      reason: 'invalid_hero',
      messageFa: 'قهرمان انتخاب‌شده معتبر نیست.',
      nextState: safeState,
    };
  }

  const def = MYTHIC_HERO_CATALOG[heroId];
  const record = safeState.heroes[heroId];
  if (!record.unlocked) {
    return {
      ok: false,
      action: 'blocked',
      reason: 'not_unlocked',
      messageFa: `ابتدا ${def.nameFa} را فراخوانی کنید.`,
      nextState: safeState,
    };
  }

  const currentlyDeployed = safeState.deployedHeroIds.includes(heroId);
  if (currentlyDeployed) {
    return {
      ok: true,
      action: 'undeployed',
      messageFa: `${def.nameFa} از ترکیب فعال نبرد خارج شد.`,
      nextState: {
        ...safeState,
        deployedHeroIds: safeState.deployedHeroIds.filter((id) => id !== heroId),
        lastUpdatedAt: Date.now(),
      },
    };
  }

  if (safeState.deployedHeroIds.length >= MYTHIC_HERO_MAX_DEPLOYED) {
    return {
      ok: false,
      action: 'blocked',
      reason: 'squad_full',
      messageFa: `ظرفیت ترکیب فعال تکمیل است (حداکثر ${MYTHIC_HERO_MAX_DEPLOYED.toLocaleString('fa-IR')} قهرمان). ابتدا یکی را خارج کنید.`,
      nextState: safeState,
    };
  }

  return {
    ok: true,
    action: 'deployed',
    messageFa: `${def.nameFa} به ترکیب فعال نبرد اعزام شد.`,
    nextState: {
      ...safeState,
      deployedHeroIds: [...safeState.deployedHeroIds, heroId],
      lastUpdatedAt: Date.now(),
    },
  };
}

/**
 * Zero-Allocation hot-path snapshot computation.
 * Mutates `out` directly in place with zero heap allocations.
 */
export function computeMythicHeroesSnapshotInto(
  opState: MythicHeroesOperationalState | null | undefined,
  out: MythicHeroesSnapshot,
): MythicHeroesSnapshot {
  let totalAtk = 0;
  let totalDef = 0;
  let totalWis = 0;
  let totalHp = 0;
  let deployedCount = 0;
  let unlockedCount = 0;
  let levelSum = 0;

  const heroesObj = opState && isPlainObject(opState.heroes) ? opState.heroes : null;
  for (let i = 0; i < ALL_MYTHIC_HERO_IDS.length; i += 1) {
    const id = ALL_MYTHIC_HERO_IDS[i];
    const def = MYTHIC_HERO_CATALOG[id];
    const entry = heroesObj && isPlainObject(heroesObj[id]) ? heroesObj[id] : null;
    if (def.freeStarter || Boolean(entry?.unlocked)) {
      unlockedCount += 1;
    }
  }

  const deployedList = opState && Array.isArray(opState.deployedHeroIds) ? opState.deployedHeroIds : null;
  if (deployedList && heroesObj) {
    for (let i = 0; i < deployedList.length && deployedCount < MYTHIC_HERO_MAX_DEPLOYED; i += 1) {
      const id = deployedList[i];
      if (!isValidMythicHeroId(id)) continue;

      // Avoid double-counting duplicate IDs without allocating a Set
      let isDuplicate = false;
      for (let j = 0; j < i; j += 1) {
        if (deployedList[j] === id) {
          isDuplicate = true;
          break;
        }
      }
      if (isDuplicate) continue;

      const def = MYTHIC_HERO_CATALOG[id];
      const entry = isPlainObject(heroesObj[id]) ? heroesObj[id] : null;
      const isUnlocked = def.freeStarter || Boolean(entry?.unlocked);
      if (!isUnlocked) continue;

      const level = clampFiniteInt(
        entry?.level,
        MYTHIC_HERO_MIN_LEVEL,
        MYTHIC_HERO_MAX_LEVEL,
        MYTHIC_HERO_MIN_LEVEL,
      );
      const bonusLevels = level - 1;
      totalAtk += Math.round(def.baseStats.attack + def.growthPerLevel.attack * bonusLevels);
      totalDef += Math.round(def.baseStats.defense + def.growthPerLevel.defense * bonusLevels);
      totalWis += Math.round(def.baseStats.wisdom + def.growthPerLevel.wisdom * bonusLevels);
      totalHp += Math.round(def.baseStats.hp + def.growthPerLevel.hp * bonusLevels);
      levelSum += level;
      deployedCount += 1;
    }
  } else if (!opState) {
    // Uninitialized default: Rostam Lv.1 active
    const r = MYTHIC_HERO_CATALOG.rostam.baseStats;
    totalAtk = r.attack;
    totalDef = r.defense;
    totalWis = r.wisdom;
    totalHp = r.hp;
    deployedCount = 1;
    unlockedCount = 1;
    levelSum = 1;
  }

  const totalTeamPower = Math.max(
    0,
    Math.round(totalAtk * 2 + totalDef * 1.4 + totalWis * 1.15 + totalHp * 0.12),
  );
  // Synergy percentage boost capped sensibly for balance
  const combatPowerMultiplierPercent = Math.min(
    85,
    Math.max(0, Math.round(totalAtk * 0.14 + totalDef * 0.08 + deployedCount * 4)),
  );
  const dungeonWisdomBonus = Math.min(120, Math.max(0, Math.round(totalWis * 0.45)));
  const averageDeployedLevel =
    deployedCount > 0 ? Math.round((levelSum / deployedCount) * 10) / 10 : 0;

  out.totalAttackBonus = totalAtk;
  out.totalDefenseBonus = totalDef;
  out.totalWisdomBonus = totalWis;
  out.totalHpBonus = totalHp;
  out.deployedCount = deployedCount;
  out.unlockedCount = unlockedCount;
  out.totalTeamPower = totalTeamPower;
  out.combatPowerMultiplierPercent = combatPowerMultiplierPercent;
  out.dungeonWisdomBonus = dungeonWisdomBonus;
  out.averageDeployedLevel = averageDeployedLevel;

  return out;
}

export function computeMythicHeroesSnapshot(
  opState: MythicHeroesOperationalState | null | undefined,
): MythicHeroesSnapshot {
  return computeMythicHeroesSnapshotInto(opState, createEmptyMythicHeroesSnapshot());
}

/**
 * Applies deployed Iran-Shahr Mythic Heroes combat bonus to the player's army/tower power.
 * Strictly additive and finite-safe.
 */
export function applyMythicHeroesArmyPowerBonus(
  basePower: number,
  opState: MythicHeroesOperationalState | null | undefined,
): number {
  const safeBase = Number.isFinite(basePower) && basePower > 0 ? basePower : 0;
  if (safeBase <= 0) return 0;
  const snap = computeMythicHeroesSnapshot(opState);
  if (snap.deployedCount <= 0) return Math.round(safeBase);
  const multiplied = safeBase * (1 + snap.combatPowerMultiplierPercent / 100);
  return Math.max(1, Math.round(multiplied + snap.totalTeamPower * 0.35));
}

/**
 * Non-destructively computes boosted squad power delta per hero for BattleArena overlays.
 * Never mutates the original gameSave.heroes array.
 */
export function computeMythicHeroPerUnitPowerBonus(
  opState: MythicHeroesOperationalState | null | undefined,
  heroCount: number,
): number {
  const safeCount = Number.isFinite(heroCount) && heroCount > 0 ? Math.floor(heroCount) : 1;
  const snap = computeMythicHeroesSnapshot(opState);
  if (snap.deployedCount <= 0) return 0;
  const effectiveSquadSize = Math.min(5, safeCount);
  return Math.max(
    0,
    Math.round((snap.totalAttackBonus + snap.totalDefenseBonus * 0.5) / effectiveSquadSize),
  );
}
