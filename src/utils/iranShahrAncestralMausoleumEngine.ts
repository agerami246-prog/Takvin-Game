/**
 * @file iranShahrAncestralMausoleumEngine.ts
 * @description Pure deterministic engine for Ancestral Mausoleum & Memorial Garden (باغ مزار و آرامگاه نیاکان)
 * (Iran-Shahr Planet, Roadmap 3, Phase 26 — Wave 4: Ancient Ritual & Culture Finale, Milestone 106/200 / 53%,
 * 20th and final registry monument, 26/50 Iran-Shahr phases complete).
 * Features:
 * - Atomic construction with exact registry cost (id: 'ancestral_mausoleum', gold: 150, energy: 70, stone: 280).
 * - 3-mode tactical soul-essence extraction & ancestral memorial dilemma
 *   ('memorial_cypress_sanctuary', 'grand_soul_extraction_vigil', 'serene_ancestral_pilgrimage'):
 *   1) 'memorial_cypress_sanctuary' (آیین سرو و فانوس یادبود — متعادل):
 *      +28% soul essence, +22% reincarnation wisdom, +18% hero revival power,
 *      +10% origin energy, +5 morale, +2%/tick lantern weathering.
 *   2) 'grand_soul_extraction_vigil' (چله استخراج جوهر روح — حداکثر بهره‌وری):
 *      +48% soul essence, +38% reincarnation wisdom, +30% hero revival power,
 *      +18% origin energy, +2 morale, +5%/tick lantern weathering.
 *   3) 'serene_ancestral_pilgrimage' (زیارت آرام و پایدار نیاکان — پایدار):
 *      +20% soul essence, +24% reincarnation wisdom, +14% hero revival power,
 *      +12% origin energy, +9 morale, 0%/tick lantern weathering.
 * - Memorial lantern & arcade weathering management (0-100%, restoration warning >= 65%,
 *   efficiency floor >= 0.6 to prevent soft-locks).
 * - 3 real synergies with prior Iran-Shahr monuments (exact IDs from iranplanetRegistry.ts):
 *   - Historic Watchtowers ('historic_watchtowers', Wave 4): Lantern Vigil & Minarets (+10% soul essence,
 *     +8% reincarnation wisdom & halved lantern weathering rate).
 *   - Pasargadae Garden ('pasargadae_garden', Wave 2): Immortal Cypress Garden (+12% soul essence & +6 morale).
 *   - All 20 Registry Monuments ('grand legacy completion'): Grand Heritage of Iran-Shahr (+16% soul essence,
 *     +14% reincarnation wisdom, +14% hero revival power & +12% origin energy).
 * - Zero-allocation hot paths, saveId-scoped offline localStorage, and 100% schemaVersion: 2 compatibility.
 */

import { IRANSHAHR_MONUMENTS, getIranShahrMonumentById } from './iranplanetRegistry';
import {
  buildIranShahrMonumentInSave,
  IRANSHAHR_STATE_CHANGE_EVENT,
  resolveIranShahrScopedStorageKey,
  type IranShahrMonumentBuildResult,
  type IranShahrSaveData,
} from './iranShahrSaveEngine';
import { HISTORIC_WATCHTOWERS_MONUMENT_ID } from './iranShahrHistoricWatchtowersEngine';
import { PASARGADAE_MONUMENT_ID } from './iranShahrPasargadaeEngine';

export const ANCESTRAL_MAUSOLEUM_MONUMENT_ID = 'ancestral_mausoleum' as const;
export const ANCESTRAL_MAUSOLEUM_STORAGE_KEY = 'takvin_iranshahr_ancestral_mausoleum_op_v1';
export const ANCESTRAL_MAUSOLEUM_MIN_EFFICIENCY_FLOOR = 0.6;
export const ANCESTRAL_MAUSOLEUM_RESTORATION_THRESHOLD_PERCENT = 65;
export const ANCESTRAL_MAUSOLEUM_MAX_SOUL_ESSENCE_BONUS_RATIO = 0.75;
export const ANCESTRAL_MAUSOLEUM_MAX_REINCARNATION_WISDOM_RATIO = 0.55;
export const ANCESTRAL_MAUSOLEUM_MAX_HERO_POWER_BONUS_RATIO = 0.45;
export const ANCESTRAL_MAUSOLEUM_MAX_ORIGIN_ENERGY_RATIO = 0.3;
export const ANCESTRAL_MAUSOLEUM_MAX_MORALE_SCORE = 100;

export type AncestralMausoleumMode =
  | 'memorial_cypress_sanctuary'
  | 'grand_soul_extraction_vigil'
  | 'serene_ancestral_pilgrimage';

export interface AncestralMausoleumModePreset {
  readonly id: AncestralMausoleumMode;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly soulEssenceBonusRatio: number;
  readonly reincarnationWisdomBonusRatio: number;
  readonly heroRevivalPowerBonusRatio: number;
  readonly originEnergyBonusRatio: number;
  readonly publicMoraleBonusPoints: number;
  readonly lanternWeatheringRatePerTick: number;
}

export interface AncestralMausoleumOperationalState {
  ritualMode: AncestralMausoleumMode;
  lanternWeatheringPercent: number; // 0 تا 100، پیش‌فرض 0
}

export interface AncestralMausoleumSnapshot {
  isConstructed: boolean;
  ritualMode: AncestralMausoleumMode;
  lanternWeatheringPercent: number;
  needsLanternRestoration: boolean;
  efficiencyFactor: number; // 0.6 تا 1.0 (هنگام ساخته‌نشدن 0)
  unlockedMonumentsCount: number;
  hasWatchtowerLanternVigilSynergy: boolean; // برج‌های دیده‌بانی + آرامگاه نیاکان (نصف شدن فرسایش)
  hasPasargadaeCypressGardenSynergy: boolean; // باغ پاسارگاد + آرامگاه نیاکان
  hasTwentyMonumentsLegacySynergy: boolean; // تکمیل هر ۲۰ بنای تاریخی ایران‌شهر (هم‌افزایی کلان)
  soulEssenceBonusRatio: number;
  soulEssenceBonusPercent: number;
  reincarnationWisdomBonusRatio: number;
  reincarnationWisdomBonusPercent: number;
  heroRevivalPowerBonusRatio: number;
  heroRevivalPowerBonusPercent: number;
  originEnergyBonusRatio: number;
  originEnergyBonusPercent: number;
  publicMoraleBonusPoints: number;
  lanternWeatheringRatePerTick: number;
}

export const ANCESTRAL_MAUSOLEUM_MODE_PRESETS: Readonly<
  Record<AncestralMausoleumMode, AncestralMausoleumModePreset>
> = {
  memorial_cypress_sanctuary: {
    id: 'memorial_cypress_sanctuary',
    titleFa: 'آیین سرو و فانوس یادبود (متعادل)',
    subtitleFa:
      'افروختن متوازن فانوس‌های آرامگاه زیر سایه سروهای کهنسال؛ افزایش پیوسته جوهر روح، خرد باززایی و آرامش شهر با فرسایش ملایم طاق‌نماها',
    soulEssenceBonusRatio: 0.28,
    reincarnationWisdomBonusRatio: 0.22,
    heroRevivalPowerBonusRatio: 0.18,
    originEnergyBonusRatio: 0.1,
    publicMoraleBonusPoints: 5,
    lanternWeatheringRatePerTick: 2,
  },
  grand_soul_extraction_vigil: {
    id: 'grand_soul_extraction_vigil',
    titleFa: 'چله استخراج جوهر روح',
    subtitleFa:
      'برپایی شب‌زنده‌داری پیوسته در صحن طاق‌نماها؛ اوج استخراج جوهر روح، قدرت باززایی قهرمانان و انرژی مبدأ با فرسایش سریع‌تر فانوس‌ها و سنگ‌فرش',
    soulEssenceBonusRatio: 0.48,
    reincarnationWisdomBonusRatio: 0.38,
    heroRevivalPowerBonusRatio: 0.3,
    originEnergyBonusRatio: 0.18,
    publicMoraleBonusPoints: 2,
    lanternWeatheringRatePerTick: 5,
  },
  serene_ancestral_pilgrimage: {
    id: 'serene_ancestral_pilgrimage',
    titleFa: 'زیارت آرام و پایدار نیاکان',
    subtitleFa:
      'آیین یادبود بی‌شتاب و مردمی در سایه‌سار باغ مزار؛ بیشترین روحیه عمومی، حفظ خرد نسل‌ها و صفر درصد فرسایش فانوس‌ها و طاق‌ها',
    soulEssenceBonusRatio: 0.2,
    reincarnationWisdomBonusRatio: 0.24,
    heroRevivalPowerBonusRatio: 0.14,
    originEnergyBonusRatio: 0.12,
    publicMoraleBonusPoints: 9,
    lanternWeatheringRatePerTick: 0,
  },
};

export const ANCESTRAL_MAUSOLEUM_DEFAULT_OPERATIONAL_STATE: Readonly<AncestralMausoleumOperationalState> =
  {
    ritualMode: 'memorial_cypress_sanctuary',
    lanternWeatheringPercent: 0,
  };

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function sanitizeNonNegativeFinite(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.min(Number.MAX_SAFE_INTEGER, value);
}

function countUnlockedRegistryMonuments(
  unlocked?: Readonly<Record<string, boolean>> | null,
): number {
  if (!unlocked) return 0;
  let count = 0;
  for (let i = 0; i < IRANSHAHR_MONUMENTS.length; i += 1) {
    if (unlocked[IRANSHAHR_MONUMENTS[i].id]) {
      count += 1;
    }
  }
  return count;
}

export function isAncestralMausoleumMode(value: unknown): value is AncestralMausoleumMode {
  return (
    value === 'memorial_cypress_sanctuary' ||
    value === 'grand_soul_extraction_vigil' ||
    value === 'serene_ancestral_pilgrimage'
  );
}

export function isAncestralMausoleumConstructed(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): boolean {
  return Boolean(save?.unlockedMonuments?.[ANCESTRAL_MAUSOLEUM_MONUMENT_ID]);
}

export function getAncestralMausoleumStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(ANCESTRAL_MAUSOLEUM_STORAGE_KEY, saveId);
}

export function sanitizeAncestralMausoleumOperationalState(
  raw: unknown,
): AncestralMausoleumOperationalState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      ritualMode: ANCESTRAL_MAUSOLEUM_DEFAULT_OPERATIONAL_STATE.ritualMode,
      lanternWeatheringPercent:
        ANCESTRAL_MAUSOLEUM_DEFAULT_OPERATIONAL_STATE.lanternWeatheringPercent,
    };
  }
  const parsed = raw as Partial<AncestralMausoleumOperationalState>;
  return {
    ritualMode: isAncestralMausoleumMode(parsed.ritualMode)
      ? parsed.ritualMode
      : 'memorial_cypress_sanctuary',
    lanternWeatheringPercent:
      Math.round(clampFinite(Number(parsed.lanternWeatheringPercent), 0, 100, 0) * 10) / 10,
  };
}

export function loadAncestralMausoleumOperationalState(
  saveId?: string | null,
): AncestralMausoleumOperationalState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(getAncestralMausoleumStorageKey(saveId));
      if (raw) {
        return sanitizeAncestralMausoleumOperationalState(JSON.parse(raw));
      }
    }
  } catch {
    // fallback to safe default
  }
  return {
    ritualMode: ANCESTRAL_MAUSOLEUM_DEFAULT_OPERATIONAL_STATE.ritualMode,
    lanternWeatheringPercent:
      ANCESTRAL_MAUSOLEUM_DEFAULT_OPERATIONAL_STATE.lanternWeatheringPercent,
  };
}

export function saveAncestralMausoleumOperationalState(
  state: AncestralMausoleumOperationalState,
  saveId?: string | null,
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const clean = sanitizeAncestralMausoleumOperationalState(state);
      window.localStorage.setItem(
        getAncestralMausoleumStorageKey(saveId),
        JSON.stringify(clean),
      );
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT, { detail: clean }));
    }
  } catch {
    // ignore storage write errors
  }
}

/**
 * مرمت طاق‌نماها و بازافروزی فانوس‌های یادبود باغ مزار (بازگرداندن فرسایش به صفر درصد).
 */
export function restoreAncestralMausoleumLanterns(
  operational: AncestralMausoleumOperationalState,
): AncestralMausoleumOperationalState {
  return {
    ritualMode: isAncestralMausoleumMode(operational?.ritualMode)
      ? operational.ritualMode
      : 'memorial_cypress_sanctuary',
    lanternWeatheringPercent: 0,
  };
}

/**
 * Zero-allocation mutator for hot paths (writes directly into a pre-allocated snapshot object).
 */
export function computeAncestralMausoleumSnapshotInto(
  out: AncestralMausoleumSnapshot,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: AncestralMausoleumOperationalState = ANCESTRAL_MAUSOLEUM_DEFAULT_OPERATIONAL_STATE,
): AncestralMausoleumSnapshot {
  const unlocked = save?.unlockedMonuments;
  const constructed = Boolean(unlocked?.[ANCESTRAL_MAUSOLEUM_MONUMENT_ID]);
  const mode: AncestralMausoleumMode = isAncestralMausoleumMode(operational?.ritualMode)
    ? operational.ritualMode
    : 'memorial_cypress_sanctuary';
  const rawWeathering = clampFinite(Number(operational?.lanternWeatheringPercent), 0, 100, 0);
  const weathering = Math.round(rawWeathering * 10) / 10;
  const unlockedMonumentsCount = countUnlockedRegistryMonuments(unlocked);

  out.isConstructed = constructed;
  out.ritualMode = mode;
  out.lanternWeatheringPercent = constructed ? weathering : 0;
  out.unlockedMonumentsCount = unlockedMonumentsCount;

  if (!constructed) {
    out.needsLanternRestoration = false;
    out.efficiencyFactor = 0;
    out.hasWatchtowerLanternVigilSynergy = false;
    out.hasPasargadaeCypressGardenSynergy = false;
    out.hasTwentyMonumentsLegacySynergy = false;
    out.soulEssenceBonusRatio = 0;
    out.soulEssenceBonusPercent = 0;
    out.reincarnationWisdomBonusRatio = 0;
    out.reincarnationWisdomBonusPercent = 0;
    out.heroRevivalPowerBonusRatio = 0;
    out.heroRevivalPowerBonusPercent = 0;
    out.originEnergyBonusRatio = 0;
    out.originEnergyBonusPercent = 0;
    out.publicMoraleBonusPoints = 0;
    out.lanternWeatheringRatePerTick = 0;
    return out;
  }

  const preset = ANCESTRAL_MAUSOLEUM_MODE_PRESETS[mode];
  const needsLanternRestoration =
    weathering >= ANCESTRAL_MAUSOLEUM_RESTORATION_THRESHOLD_PERCENT;

  // ضریب بازدهی با فرسایش فانوس‌ها کاهش می‌یابد اما هرگز از ۰.۶ کمتر نمی‌شود (ضد Soft-Lock)
  const rawEfficiency = 1.0 - 0.4 * (weathering / 100);
  const efficiencyFactor =
    Math.round(
      Math.max(ANCESTRAL_MAUSOLEUM_MIN_EFFICIENCY_FLOOR, Math.min(1.0, rawEfficiency)) * 1000,
    ) / 1000;

  // ۳ هم‌افزایی واقعی با بناهای پیشین و تکمیل آثار شاخص ایران‌شهر
  const hasWatchtowerLanternVigilSynergy = Boolean(unlocked?.[HISTORIC_WATCHTOWERS_MONUMENT_ID]);
  const hasPasargadaeCypressGardenSynergy = Boolean(unlocked?.[PASARGADAE_MONUMENT_ID]);
  const hasTwentyMonumentsLegacySynergy =
    unlockedMonumentsCount >= IRANSHAHR_MONUMENTS.length;

  const totalSoulEssenceBonusRatio =
    Math.round(
      Math.min(
        ANCESTRAL_MAUSOLEUM_MAX_SOUL_ESSENCE_BONUS_RATIO,
        Math.max(
          0,
          preset.soulEssenceBonusRatio * efficiencyFactor +
            (hasWatchtowerLanternVigilSynergy ? 0.1 : 0) +
            (hasPasargadaeCypressGardenSynergy ? 0.12 : 0) +
            (hasTwentyMonumentsLegacySynergy ? 0.16 : 0),
        ),
      ) * 1000,
    ) / 1000;

  const totalReincarnationWisdomBonusRatio =
    Math.round(
      Math.min(
        ANCESTRAL_MAUSOLEUM_MAX_REINCARNATION_WISDOM_RATIO,
        Math.max(
          0,
          preset.reincarnationWisdomBonusRatio * efficiencyFactor +
            (hasWatchtowerLanternVigilSynergy ? 0.08 : 0) +
            (hasTwentyMonumentsLegacySynergy ? 0.14 : 0),
        ),
      ) * 1000,
    ) / 1000;

  const totalHeroRevivalPowerBonusRatio =
    Math.round(
      Math.min(
        ANCESTRAL_MAUSOLEUM_MAX_HERO_POWER_BONUS_RATIO,
        Math.max(
          0,
          preset.heroRevivalPowerBonusRatio * efficiencyFactor +
            (hasTwentyMonumentsLegacySynergy ? 0.14 : 0),
        ),
      ) * 1000,
    ) / 1000;

  const totalOriginEnergyBonusRatio =
    Math.round(
      Math.min(
        ANCESTRAL_MAUSOLEUM_MAX_ORIGIN_ENERGY_RATIO,
        Math.max(
          0,
          preset.originEnergyBonusRatio * efficiencyFactor +
            (hasTwentyMonumentsLegacySynergy ? 0.12 : 0),
        ),
      ) * 1000,
    ) / 1000;

  const totalPublicMoralePoints = Math.round(
    Math.max(
      0,
      preset.publicMoraleBonusPoints * efficiencyFactor +
        (hasPasargadaeCypressGardenSynergy ? 6 : 0),
    ),
  );

  // هم‌افزایی موج ۴ (برج‌های دیده‌بانی + آرامگاه نیاکان) نرخ فرسایش فانوس‌ها را نصف می‌کند
  const weatheringRate = hasWatchtowerLanternVigilSynergy
    ? Math.round(preset.lanternWeatheringRatePerTick * 0.5 * 10) / 10
    : preset.lanternWeatheringRatePerTick;

  out.needsLanternRestoration = needsLanternRestoration;
  out.efficiencyFactor = efficiencyFactor;
  out.hasWatchtowerLanternVigilSynergy = hasWatchtowerLanternVigilSynergy;
  out.hasPasargadaeCypressGardenSynergy = hasPasargadaeCypressGardenSynergy;
  out.hasTwentyMonumentsLegacySynergy = hasTwentyMonumentsLegacySynergy;
  out.soulEssenceBonusRatio = totalSoulEssenceBonusRatio;
  out.soulEssenceBonusPercent = Math.round(totalSoulEssenceBonusRatio * 100);
  out.reincarnationWisdomBonusRatio = totalReincarnationWisdomBonusRatio;
  out.reincarnationWisdomBonusPercent = Math.round(totalReincarnationWisdomBonusRatio * 100);
  out.heroRevivalPowerBonusRatio = totalHeroRevivalPowerBonusRatio;
  out.heroRevivalPowerBonusPercent = Math.round(totalHeroRevivalPowerBonusRatio * 100);
  out.originEnergyBonusRatio = totalOriginEnergyBonusRatio;
  out.originEnergyBonusPercent = Math.round(totalOriginEnergyBonusRatio * 100);
  out.publicMoraleBonusPoints = totalPublicMoralePoints;
  out.lanternWeatheringRatePerTick = weatheringRate;

  return out;
}

export function computeAncestralMausoleumSnapshot(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: AncestralMausoleumOperationalState = ANCESTRAL_MAUSOLEUM_DEFAULT_OPERATIONAL_STATE,
): AncestralMausoleumSnapshot {
  const out: AncestralMausoleumSnapshot = {
    isConstructed: false,
    ritualMode: 'memorial_cypress_sanctuary',
    lanternWeatheringPercent: 0,
    needsLanternRestoration: false,
    efficiencyFactor: 0,
    unlockedMonumentsCount: 0,
    hasWatchtowerLanternVigilSynergy: false,
    hasPasargadaeCypressGardenSynergy: false,
    hasTwentyMonumentsLegacySynergy: false,
    soulEssenceBonusRatio: 0,
    soulEssenceBonusPercent: 0,
    reincarnationWisdomBonusRatio: 0,
    reincarnationWisdomBonusPercent: 0,
    heroRevivalPowerBonusRatio: 0,
    heroRevivalPowerBonusPercent: 0,
    originEnergyBonusRatio: 0,
    originEnergyBonusPercent: 0,
    publicMoraleBonusPoints: 0,
    lanternWeatheringRatePerTick: 0,
  };
  return computeAncestralMausoleumSnapshotInto(out, save, operational);
}

const _mausoleumScratchSnapshot: AncestralMausoleumSnapshot = {
  isConstructed: false,
  ritualMode: 'memorial_cypress_sanctuary',
  lanternWeatheringPercent: 0,
  needsLanternRestoration: false,
  efficiencyFactor: 0,
  unlockedMonumentsCount: 0,
  hasWatchtowerLanternVigilSynergy: false,
  hasPasargadaeCypressGardenSynergy: false,
  hasTwentyMonumentsLegacySynergy: false,
  soulEssenceBonusRatio: 0,
  soulEssenceBonusPercent: 0,
  reincarnationWisdomBonusRatio: 0,
  reincarnationWisdomBonusPercent: 0,
  heroRevivalPowerBonusRatio: 0,
  heroRevivalPowerBonusPercent: 0,
  originEnergyBonusRatio: 0,
  originEnergyBonusPercent: 0,
  publicMoraleBonusPoints: 0,
  lanternWeatheringRatePerTick: 0,
};

/**
 * اعمال افزایش استخراج جوهر روح در آرامستان و آیین‌های یادبود (سقف نسبت ۷۵٪).
 */
export function applyAncestralMausoleumSoulEssenceBonus(
  baseEssence: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: AncestralMausoleumOperationalState = ANCESTRAL_MAUSOLEUM_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(baseEssence);
  if (safeBase === 0 || !isAncestralMausoleumConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeAncestralMausoleumSnapshotInto(
    _mausoleumScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.soulEssenceBonusRatio <= 0) {
    return safeBase;
  }
  return Math.max(
    safeBase,
    Math.min(
      Number.MAX_SAFE_INTEGER,
      Math.round(safeBase * (1 + snapshot.soulEssenceBonusRatio)),
    ),
  );
}

/**
 * اعمال افزایش خرد باززایی قهرمانان و حکیمان (سقف نسبت ۵۵٪).
 */
export function applyAncestralMausoleumReincarnationWisdomBonus(
  baseWisdom: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: AncestralMausoleumOperationalState = ANCESTRAL_MAUSOLEUM_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(baseWisdom);
  if (safeBase === 0 || !isAncestralMausoleumConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeAncestralMausoleumSnapshotInto(
    _mausoleumScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.reincarnationWisdomBonusRatio <= 0) {
    return safeBase;
  }
  return (
    Math.round(
      Math.min(
        Number.MAX_SAFE_INTEGER,
        safeBase * (1 + snapshot.reincarnationWisdomBonusRatio),
      ) * 1000,
    ) / 1000
  );
}

/**
 * اعمال افزایش قدرت قهرمانان باززایی‌شده (سقف نسبت ۴۵٪).
 */
export function applyAncestralMausoleumHeroPowerBonus(
  basePower: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: AncestralMausoleumOperationalState = ANCESTRAL_MAUSOLEUM_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(basePower);
  if (safeBase === 0 || !isAncestralMausoleumConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeAncestralMausoleumSnapshotInto(
    _mausoleumScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.heroRevivalPowerBonusRatio <= 0) {
    return safeBase;
  }
  return Math.min(
    Number.MAX_SAFE_INTEGER,
    Math.round(safeBase * (1 + snapshot.heroRevivalPowerBonusRatio)),
  );
}

/**
 * اعمال افزایش انرژی مبدأ حاصل از آیین بزرگداشت نیاکان (سقف نسبت ۳۰٪).
 */
export function applyAncestralMausoleumOriginEnergyBonus(
  baseEnergy: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: AncestralMausoleumOperationalState = ANCESTRAL_MAUSOLEUM_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(baseEnergy);
  if (safeBase === 0 || !isAncestralMausoleumConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeAncestralMausoleumSnapshotInto(
    _mausoleumScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.originEnergyBonusRatio <= 0) {
    return safeBase;
  }
  return (
    Math.round(
      Math.min(
        Number.MAX_SAFE_INTEGER,
        safeBase * (1 + snapshot.originEnergyBonusRatio),
      ) * 1000,
    ) / 1000
  );
}

/**
 * اعمال امتیاز روحیه عمومی باغ مزار و آرامگاه نیاکان (با سقف ۱۰۰).
 */
export function applyAncestralMausoleumMoraleBonus(
  baseMoralePct: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: AncestralMausoleumOperationalState = ANCESTRAL_MAUSOLEUM_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseMoralePct, 0, ANCESTRAL_MAUSOLEUM_MAX_MORALE_SCORE, 0);
  if (!isAncestralMausoleumConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeAncestralMausoleumSnapshotInto(
    _mausoleumScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.publicMoraleBonusPoints <= 0) {
    return safeBase;
  }
  return clampFinite(
    safeBase + snapshot.publicMoraleBonusPoints,
    0,
    ANCESTRAL_MAUSOLEUM_MAX_MORALE_SCORE,
    safeBase,
  );
}

/**
 * پیشروی یک تیک فرسایش فانوس‌ها و طاق‌نماهای باغ مزار (نصف شدن نرخ در هم‌افزایی با برج‌های دیده‌بانی).
 */
export function advanceAncestralMausoleumWeatheringTick(
  operational: AncestralMausoleumOperationalState,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): AncestralMausoleumOperationalState {
  const safeMode = isAncestralMausoleumMode(operational?.ritualMode)
    ? operational.ritualMode
    : 'memorial_cypress_sanctuary';
  const currentWeathering =
    Math.round(clampFinite(Number(operational?.lanternWeatheringPercent), 0, 100, 0) * 10) / 10;

  if (!isAncestralMausoleumConstructed(save)) {
    return {
      ritualMode: safeMode,
      lanternWeatheringPercent: currentWeathering,
    };
  }

  const preset = ANCESTRAL_MAUSOLEUM_MODE_PRESETS[safeMode];
  const hasWatchtowerLanternVigilSynergy = Boolean(
    save?.unlockedMonuments?.[HISTORIC_WATCHTOWERS_MONUMENT_ID],
  );
  const delta = hasWatchtowerLanternVigilSynergy
    ? Math.round(preset.lanternWeatheringRatePerTick * 0.5 * 10) / 10
    : preset.lanternWeatheringRatePerTick;
  const nextWeathering =
    Math.round(clampFinite(currentWeathering + delta, 0, 100, 0) * 10) / 10;

  return {
    ritualMode: preset.id,
    lanternWeatheringPercent: nextWeathering,
  };
}

/**
 * احداث اتمیک باغ مزار و آرامگاه نیاکان در فایل ذخیره ایران‌شهر با کسر واقعی هزینه رجیستری.
 */
export function constructAncestralMausoleum(
  save: IranShahrSaveData,
): IranShahrMonumentBuildResult {
  const spec = getIranShahrMonumentById(ANCESTRAL_MAUSOLEUM_MONUMENT_ID);
  const cost = spec?.baseCost ?? { gold: 150, energy: 70, stone: 280 };
  return buildIranShahrMonumentInSave(save, ANCESTRAL_MAUSOLEUM_MONUMENT_ID, cost);
}
