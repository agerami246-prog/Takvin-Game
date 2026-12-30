/**
 * @file iranShahrSoltaniyehEngine.ts
 * @description Pure deterministic engine for Soltaniyeh Dome (گنبد سلطانیه)
 * (Iran-Shahr Planet, Roadmap 3, Phase 24 — Wave 4: Ancient Ritual & Culture, Milestone 104/200 / 52%).
 * Features:
 * - Atomic construction with exact registry cost (id: 'soltaniyeh_dome', gold: 380, energy: 190, stone: 650).
 * - 3-mode tactical evolution & architectural wonder dilemma
 *   ('imperial_turquoise_dome', 'ascended_era_beacon', 'geometric_muqarnas_sanctuary'):
 *   1) 'imperial_turquoise_dome' (گنبد فیروزه‌ای ایلخانی — متعادل):
 *      +28% evolution score boost, +22% origin energy, +18% wisdom, +2 wonder structure points, +4 morale, +2%/tick tile weathering.
 *   2) 'ascended_era_beacon' (مناره جهش عصر متعالی — حداکثر بهره‌وری):
 *      +46% evolution score boost, +36% origin energy, +4 wonder structure points, +2 morale, +5%/tick tile weathering.
 *   3) 'geometric_muqarnas_sanctuary' (رواق کاشی‌کاری و مقرنس جاودان — پایدار):
 *      +20% evolution score boost, +14% origin energy, +30% wisdom, +2 wonder structure points, +9 morale, 0%/tick tile weathering.
 * - Turquoise tile & brick dome weathering management (0-100%, restoration warning >= 65%, efficiency floor >= 0.6 to prevent soft-locks).
 * - 3 real synergies with prior monuments (exact IDs from iranplanetRegistry.ts):
 *   - Maragheh Observatory ('maragheh_observatory'): Ilkhanate Star & Dome (+14% evolution score boost & +12% wisdom production).
 *   - Ctesiphon Arch ('ctesiphon_arch', Wave 4): Imperial Vault & Dome (+12% evolution score boost, +1 wonder structure point & halved weathering rate).
 *   - Bistoon Inscription ('bistoon_inscription', Wave 4): Eternal Monument Chronicle (+14% origin energy production & +6 cultural morale points).
 * - Zero-allocation hot paths, saveId-scoped offline localStorage, and 100% schemaVersion: 2 compatibility.
 */

import { getIranShahrMonumentById } from './iranplanetRegistry';
import {
  buildIranShahrMonumentInSave,
  IRANSHAHR_STATE_CHANGE_EVENT,
  resolveIranShahrScopedStorageKey,
  type IranShahrMonumentBuildResult,
  type IranShahrSaveData,
} from './iranShahrSaveEngine';
import { MARAGHEH_MONUMENT_ID } from './iranShahrMaraghehEngine';
import { CTESIPHON_ARCH_MONUMENT_ID } from './iranShahrCtesiphonEngine';
import { BISTOON_MONUMENT_ID } from './iranShahrBistoonEngine';

export const SOLTANIYEH_DOME_MONUMENT_ID = 'soltaniyeh_dome' as const;
export const SOLTANIYEH_DOME_STORAGE_KEY = 'takvin_iranshahr_soltaniyeh_dome_op_v1';
export const SOLTANIYEH_MIN_EFFICIENCY_FLOOR = 0.6;
export const SOLTANIYEH_RESTORATION_THRESHOLD_PERCENT = 65;
export const SOLTANIYEH_MAX_EVOLUTION_SCORE_BONUS_RATIO = 0.65;
export const SOLTANIYEH_MAX_ORIGIN_ENERGY_BONUS_RATIO = 0.55;
export const SOLTANIYEH_MAX_WISDOM_BONUS_RATIO = 0.5;
export const SOLTANIYEH_MAX_WONDER_PRESTIGE_POINTS = 6;
export const SOLTANIYEH_MAX_MORALE_SCORE = 100;

export type SoltaniyehDomeMode =
  | 'imperial_turquoise_dome'
  | 'ascended_era_beacon'
  | 'geometric_muqarnas_sanctuary';

export interface SoltaniyehModePreset {
  readonly id: SoltaniyehDomeMode;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly evolutionScoreBonusRatio: number;
  readonly originEnergyBonusRatio: number;
  readonly wisdomBonusRatio: number;
  readonly wonderArchitectureBonusPoints: number;
  readonly culturalMoraleBonusPoints: number;
  readonly tileWeatheringRatePerTick: number;
}

export interface SoltaniyehOperationalState {
  domeMode: SoltaniyehDomeMode;
  tileWeatheringPercent: number; // 0 تا 100، پیش‌فرض 0
}

export interface SoltaniyehSnapshot {
  isConstructed: boolean;
  domeMode: SoltaniyehDomeMode;
  tileWeatheringPercent: number;
  needsTileRestoration: boolean;
  efficiencyFactor: number; // 0.6 تا 1.0 (هنگام ساخته‌نشدن 0)
  hasIlkhanateStarBridgeSynergy: boolean; // رصدخانه مراغه + گنبد سلطانیه
  hasImperialVaultDomeSynergy: boolean; // طاق کسری + گنبد سلطانیه (موج ۴ — نصف شدن فرسایش)
  hasEternalMonumentChronicleSynergy: boolean; // کتیبه بیستون + گنبد سلطانیه (موج ۴)
  evolutionScoreBonusRatio: number;
  evolutionScoreBonusPercent: number;
  originEnergyBonusRatio: number;
  originEnergyBonusPercent: number;
  wisdomBonusRatio: number;
  wisdomBonusPercent: number;
  wonderArchitectureBonusPoints: number;
  culturalMoraleBonusPoints: number;
  tileWeatheringRatePerTick: number;
}

export const SOLTANIYEH_MODE_PRESETS: Readonly<
  Record<SoltaniyehDomeMode, SoltaniyehModePreset>
> = {
  imperial_turquoise_dome: {
    id: 'imperial_turquoise_dome',
    titleFa: 'گنبد فیروزه‌ای ایلخانی (متعادل)',
    subtitleFa:
      'هماهنگی پوسته دوگانه آجری و کاشی‌های فیروزه‌ای؛ تعادل جهش تکامل ۶ مرحله‌ای، تولید انرژی منشأ و خرد تمدنی با فرسایش ملایم',
    evolutionScoreBonusRatio: 0.28,
    originEnergyBonusRatio: 0.22,
    wisdomBonusRatio: 0.18,
    wonderArchitectureBonusPoints: 2,
    culturalMoraleBonusPoints: 4,
    tileWeatheringRatePerTick: 2,
  },
  ascended_era_beacon: {
    id: 'ascended_era_beacon',
    titleFa: 'مناره جهش عصر متعالی',
    subtitleFa:
      'بهره‌برداری حداکثری از هشت مناره و کانون انرژی گنبد؛ اوج شتاب امتیاز تکامل و انرژی منشأ برای صعود سریع به عصر بالاتر با فرسایش بیشتر کاشی‌ها',
    evolutionScoreBonusRatio: 0.46,
    originEnergyBonusRatio: 0.36,
    wisdomBonusRatio: 0,
    wonderArchitectureBonusPoints: 4,
    culturalMoraleBonusPoints: 2,
    tileWeatheringRatePerTick: 5,
  },
  geometric_muqarnas_sanctuary: {
    id: 'geometric_muqarnas_sanctuary',
    titleFa: 'رواق کاشی‌کاری و مقرنس جاودان',
    subtitleFa:
      'پاسداشت مداوم نقوش هندسی لاجوردی و فیروزه‌ای؛ تمرکز بر شکوفایی خرد، نشاط فرهنگی و پایداری کامل بدون فرسایش کاشی‌ها',
    evolutionScoreBonusRatio: 0.2,
    originEnergyBonusRatio: 0.14,
    wisdomBonusRatio: 0.3,
    wonderArchitectureBonusPoints: 2,
    culturalMoraleBonusPoints: 9,
    tileWeatheringRatePerTick: 0,
  },
};

export const SOLTANIYEH_DEFAULT_OPERATIONAL_STATE: Readonly<SoltaniyehOperationalState> = {
  domeMode: 'imperial_turquoise_dome',
  tileWeatheringPercent: 0,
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

export function isSoltaniyehDomeMode(value: unknown): value is SoltaniyehDomeMode {
  return (
    value === 'imperial_turquoise_dome' ||
    value === 'ascended_era_beacon' ||
    value === 'geometric_muqarnas_sanctuary'
  );
}

export function isSoltaniyehConstructed(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): boolean {
  return Boolean(save?.unlockedMonuments?.[SOLTANIYEH_DOME_MONUMENT_ID]);
}

export function getSoltaniyehStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(SOLTANIYEH_DOME_STORAGE_KEY, saveId);
}

export function sanitizeSoltaniyehOperationalState(raw: unknown): SoltaniyehOperationalState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      domeMode: SOLTANIYEH_DEFAULT_OPERATIONAL_STATE.domeMode,
      tileWeatheringPercent: SOLTANIYEH_DEFAULT_OPERATIONAL_STATE.tileWeatheringPercent,
    };
  }
  const parsed = raw as Partial<SoltaniyehOperationalState>;
  return {
    domeMode: isSoltaniyehDomeMode(parsed.domeMode)
      ? parsed.domeMode
      : 'imperial_turquoise_dome',
    tileWeatheringPercent:
      Math.round(clampFinite(Number(parsed.tileWeatheringPercent), 0, 100, 0) * 10) / 10,
  };
}

export function loadSoltaniyehOperationalState(
  saveId?: string | null,
): SoltaniyehOperationalState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(getSoltaniyehStorageKey(saveId));
      if (raw) {
        return sanitizeSoltaniyehOperationalState(JSON.parse(raw));
      }
    }
  } catch {
    // fallback to safe default
  }
  return {
    domeMode: SOLTANIYEH_DEFAULT_OPERATIONAL_STATE.domeMode,
    tileWeatheringPercent: SOLTANIYEH_DEFAULT_OPERATIONAL_STATE.tileWeatheringPercent,
  };
}

export function saveSoltaniyehOperationalState(
  state: SoltaniyehOperationalState,
  saveId?: string | null,
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const clean = sanitizeSoltaniyehOperationalState(state);
      window.localStorage.setItem(getSoltaniyehStorageKey(saveId), JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT, { detail: clean }));
    }
  } catch {
    // ignore storage write errors
  }
}

/**
 * مرمت و بازسازی کاشی‌های فیروزه‌ای و سفت‌کاری گنبد سلطانیه (بازگرداندن فرسایش به صفر درصد).
 */
export function restoreSoltaniyehTiles(
  operational: SoltaniyehOperationalState,
): SoltaniyehOperationalState {
  return {
    domeMode: isSoltaniyehDomeMode(operational?.domeMode)
      ? operational.domeMode
      : 'imperial_turquoise_dome',
    tileWeatheringPercent: 0,
  };
}

/**
 * Zero-allocation mutator for hot paths (writes directly into a pre-allocated snapshot object).
 */
export function computeSoltaniyehSnapshotInto(
  out: SoltaniyehSnapshot,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: SoltaniyehOperationalState = SOLTANIYEH_DEFAULT_OPERATIONAL_STATE,
): SoltaniyehSnapshot {
  const unlocked = save?.unlockedMonuments;
  const constructed = Boolean(unlocked?.[SOLTANIYEH_DOME_MONUMENT_ID]);
  const mode: SoltaniyehDomeMode = isSoltaniyehDomeMode(operational?.domeMode)
    ? operational.domeMode
    : 'imperial_turquoise_dome';
  const rawWeathering = clampFinite(Number(operational?.tileWeatheringPercent), 0, 100, 0);
  const weathering = Math.round(rawWeathering * 10) / 10;

  out.isConstructed = constructed;
  out.domeMode = mode;
  out.tileWeatheringPercent = constructed ? weathering : 0;

  if (!constructed) {
    out.needsTileRestoration = false;
    out.efficiencyFactor = 0;
    out.hasIlkhanateStarBridgeSynergy = false;
    out.hasImperialVaultDomeSynergy = false;
    out.hasEternalMonumentChronicleSynergy = false;
    out.evolutionScoreBonusRatio = 0;
    out.evolutionScoreBonusPercent = 0;
    out.originEnergyBonusRatio = 0;
    out.originEnergyBonusPercent = 0;
    out.wisdomBonusRatio = 0;
    out.wisdomBonusPercent = 0;
    out.wonderArchitectureBonusPoints = 0;
    out.culturalMoraleBonusPoints = 0;
    out.tileWeatheringRatePerTick = 0;
    return out;
  }

  const preset = SOLTANIYEH_MODE_PRESETS[mode];
  const needsTileRestoration = weathering >= SOLTANIYEH_RESTORATION_THRESHOLD_PERCENT;

  // ضریب بازدهی با فرسایش کاشی‌ها کاهش می‌یابد اما هرگز از ۰.۶ کمتر نمی‌شود (ضد Soft-Lock)
  const rawEfficiency = 1.0 - 0.4 * (weathering / 100);
  const efficiencyFactor =
    Math.round(
      Math.max(SOLTANIYEH_MIN_EFFICIENCY_FLOOR, Math.min(1.0, rawEfficiency)) * 1000,
    ) / 1000;

  // ۳ هم‌افزایی واقعی با بناهای پیشین ایران‌شهر
  const hasIlkhanateStarBridgeSynergy = Boolean(unlocked?.[MARAGHEH_MONUMENT_ID]);
  const hasImperialVaultDomeSynergy = Boolean(unlocked?.[CTESIPHON_ARCH_MONUMENT_ID]);
  const hasEternalMonumentChronicleSynergy = Boolean(unlocked?.[BISTOON_MONUMENT_ID]);

  const totalEvolutionScoreBonusRatio =
    Math.round(
      Math.min(
        SOLTANIYEH_MAX_EVOLUTION_SCORE_BONUS_RATIO,
        Math.max(
          0,
          preset.evolutionScoreBonusRatio * efficiencyFactor +
            (hasIlkhanateStarBridgeSynergy ? 0.14 : 0) +
            (hasImperialVaultDomeSynergy ? 0.12 : 0),
        ),
      ) * 1000,
    ) / 1000;

  const totalOriginEnergyBonusRatio =
    Math.round(
      Math.min(
        SOLTANIYEH_MAX_ORIGIN_ENERGY_BONUS_RATIO,
        Math.max(
          0,
          preset.originEnergyBonusRatio * efficiencyFactor +
            (hasEternalMonumentChronicleSynergy ? 0.14 : 0),
        ),
      ) * 1000,
    ) / 1000;

  const totalWisdomBonusRatio =
    Math.round(
      Math.min(
        SOLTANIYEH_MAX_WISDOM_BONUS_RATIO,
        Math.max(
          0,
          preset.wisdomBonusRatio * efficiencyFactor +
            (hasIlkhanateStarBridgeSynergy ? 0.12 : 0),
        ),
      ) * 1000,
    ) / 1000;

  const totalWonderArchitecturePoints = Math.min(
    SOLTANIYEH_MAX_WONDER_PRESTIGE_POINTS,
    Math.round(
      Math.max(
        0,
        preset.wonderArchitectureBonusPoints * efficiencyFactor +
          (hasImperialVaultDomeSynergy ? 1 : 0),
      ),
    ),
  );

  const totalCulturalMoralePoints = Math.round(
    Math.max(
      0,
      preset.culturalMoraleBonusPoints * efficiencyFactor +
        (hasEternalMonumentChronicleSynergy ? 6 : 0),
    ),
  );

  // هم‌افزایی موج ۴ (طاق کسری + گنبد سلطانیه) نرخ فرسایش را نصف می‌کند
  const weatheringRate = hasImperialVaultDomeSynergy
    ? Math.round(preset.tileWeatheringRatePerTick * 0.5 * 10) / 10
    : preset.tileWeatheringRatePerTick;

  out.needsTileRestoration = needsTileRestoration;
  out.efficiencyFactor = efficiencyFactor;
  out.hasIlkhanateStarBridgeSynergy = hasIlkhanateStarBridgeSynergy;
  out.hasImperialVaultDomeSynergy = hasImperialVaultDomeSynergy;
  out.hasEternalMonumentChronicleSynergy = hasEternalMonumentChronicleSynergy;
  out.evolutionScoreBonusRatio = totalEvolutionScoreBonusRatio;
  out.evolutionScoreBonusPercent = Math.round(totalEvolutionScoreBonusRatio * 100);
  out.originEnergyBonusRatio = totalOriginEnergyBonusRatio;
  out.originEnergyBonusPercent = Math.round(totalOriginEnergyBonusRatio * 100);
  out.wisdomBonusRatio = totalWisdomBonusRatio;
  out.wisdomBonusPercent = Math.round(totalWisdomBonusRatio * 100);
  out.wonderArchitectureBonusPoints = totalWonderArchitecturePoints;
  out.culturalMoraleBonusPoints = totalCulturalMoralePoints;
  out.tileWeatheringRatePerTick = weatheringRate;

  return out;
}

export function computeSoltaniyehSnapshot(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: SoltaniyehOperationalState = SOLTANIYEH_DEFAULT_OPERATIONAL_STATE,
): SoltaniyehSnapshot {
  const out: SoltaniyehSnapshot = {
    isConstructed: false,
    domeMode: 'imperial_turquoise_dome',
    tileWeatheringPercent: 0,
    needsTileRestoration: false,
    efficiencyFactor: 0,
    hasIlkhanateStarBridgeSynergy: false,
    hasImperialVaultDomeSynergy: false,
    hasEternalMonumentChronicleSynergy: false,
    evolutionScoreBonusRatio: 0,
    evolutionScoreBonusPercent: 0,
    originEnergyBonusRatio: 0,
    originEnergyBonusPercent: 0,
    wisdomBonusRatio: 0,
    wisdomBonusPercent: 0,
    wonderArchitectureBonusPoints: 0,
    culturalMoraleBonusPoints: 0,
    tileWeatheringRatePerTick: 0,
  };
  return computeSoltaniyehSnapshotInto(out, save, operational);
}

const _soltaniyehScratchSnapshot: SoltaniyehSnapshot = {
  isConstructed: false,
  domeMode: 'imperial_turquoise_dome',
  tileWeatheringPercent: 0,
  needsTileRestoration: false,
  efficiencyFactor: 0,
  hasIlkhanateStarBridgeSynergy: false,
  hasImperialVaultDomeSynergy: false,
  hasEternalMonumentChronicleSynergy: false,
  evolutionScoreBonusRatio: 0,
  evolutionScoreBonusPercent: 0,
  originEnergyBonusRatio: 0,
  originEnergyBonusPercent: 0,
  wisdomBonusRatio: 0,
  wisdomBonusPercent: 0,
  wonderArchitectureBonusPoints: 0,
  culturalMoraleBonusPoints: 0,
  tileWeatheringRatePerTick: 0,
};

/**
 * اعمال جهش امتیاز تکامل گنبد سلطانیه بر انرژی منشأ مؤثر در ارزیابی ارتقای ۶ مرحله‌ای سیاره.
 */
export function applySoltaniyehEvolutionOriginBoost(
  baseOriginEnergy: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: SoltaniyehOperationalState = SOLTANIYEH_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(baseOriginEnergy);
  if (safeBase === 0 || !isSoltaniyehConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeSoltaniyehSnapshotInto(_soltaniyehScratchSnapshot, save, operational);
  if (snapshot.evolutionScoreBonusRatio <= 0) {
    return safeBase;
  }
  return Math.round(
    Math.min(Number.MAX_SAFE_INTEGER, safeBase * (1 + snapshot.evolutionScoreBonusRatio)),
  );
}

/**
 * اعمال امتیاز شگفتی معماری گنبد سلطانیه بر شمارش سازه‌های تکامل سیاره (با سقف ۶).
 */
export function applySoltaniyehWonderBuildingsBonus(
  baseBuildingsCount: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: SoltaniyehOperationalState = SOLTANIYEH_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = Math.floor(sanitizeNonNegativeFinite(baseBuildingsCount));
  if (!isSoltaniyehConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeSoltaniyehSnapshotInto(_soltaniyehScratchSnapshot, save, operational);
  if (snapshot.wonderArchitectureBonusPoints <= 0) {
    return safeBase;
  }
  return Math.min(
    Number.MAX_SAFE_INTEGER,
    safeBase + snapshot.wonderArchitectureBonusPoints,
  );
}

/**
 * اعمال افزایش نرخ تولید انرژی منشأ گنبد سلطانیه (با سقف نسبت تا ۵۵٪).
 */
export function applySoltaniyehOriginEnergyBonus(
  baseEnergyRate: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: SoltaniyehOperationalState = SOLTANIYEH_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(baseEnergyRate);
  if (safeBase === 0 || !isSoltaniyehConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeSoltaniyehSnapshotInto(_soltaniyehScratchSnapshot, save, operational);
  if (snapshot.originEnergyBonusRatio <= 0) {
    return safeBase;
  }
  return (
    Math.round(
      Math.min(Number.MAX_SAFE_INTEGER, safeBase * (1 + snapshot.originEnergyBonusRatio)) * 1000,
    ) / 1000
  );
}

/**
 * اعمال افزایش تولید خرد گنبد سلطانیه (با سقف نسبت تا ۵۰٪).
 */
export function applySoltaniyehWisdomBonus(
  baseWisdomRate: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: SoltaniyehOperationalState = SOLTANIYEH_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(baseWisdomRate);
  if (safeBase === 0 || !isSoltaniyehConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeSoltaniyehSnapshotInto(_soltaniyehScratchSnapshot, save, operational);
  if (snapshot.wisdomBonusRatio <= 0) {
    return safeBase;
  }
  return (
    Math.round(
      Math.min(Number.MAX_SAFE_INTEGER, safeBase * (1 + snapshot.wisdomBonusRatio)) * 1000,
    ) / 1000
  );
}

/**
 * اعمال امتیاز روحیه شکوه معماری گنبد سلطانیه (با سقف ۱۰۰).
 */
export function applySoltaniyehMoraleBonus(
  baseMoralePct: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: SoltaniyehOperationalState = SOLTANIYEH_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseMoralePct, 0, SOLTANIYEH_MAX_MORALE_SCORE, 0);
  if (!isSoltaniyehConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeSoltaniyehSnapshotInto(_soltaniyehScratchSnapshot, save, operational);
  if (snapshot.culturalMoraleBonusPoints <= 0) {
    return safeBase;
  }
  return clampFinite(
    safeBase + snapshot.culturalMoraleBonusPoints,
    0,
    SOLTANIYEH_MAX_MORALE_SCORE,
    safeBase,
  );
}

/**
 * پیشروی یک تیک فرسایش کاشی‌های فیروزه‌ای گنبد سلطانیه (نصف شدن نرخ در هم‌افزایی با طاق کسری).
 */
export function advanceSoltaniyehWeatheringTick(
  operational: SoltaniyehOperationalState,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): SoltaniyehOperationalState {
  const safeMode = isSoltaniyehDomeMode(operational?.domeMode)
    ? operational.domeMode
    : 'imperial_turquoise_dome';
  const currentWeathering =
    Math.round(clampFinite(Number(operational?.tileWeatheringPercent), 0, 100, 0) * 10) / 10;

  if (!isSoltaniyehConstructed(save)) {
    return {
      domeMode: safeMode,
      tileWeatheringPercent: currentWeathering,
    };
  }

  const preset = SOLTANIYEH_MODE_PRESETS[safeMode];
  const hasImperialVaultDomeSynergy = Boolean(save?.unlockedMonuments?.[CTESIPHON_ARCH_MONUMENT_ID]);
  const delta = hasImperialVaultDomeSynergy
    ? Math.round(preset.tileWeatheringRatePerTick * 0.5 * 10) / 10
    : preset.tileWeatheringRatePerTick;
  const nextWeathering =
    Math.round(clampFinite(currentWeathering + delta, 0, 100, 0) * 10) / 10;

  return {
    domeMode: preset.id,
    tileWeatheringPercent: nextWeathering,
  };
}

/**
 * احداث اتمیک گنبد سلطانیه در فایل ذخیره ایران‌شهر با کسر واقعی هزینه رجیستری.
 */
export function constructSoltaniyehDome(
  save: IranShahrSaveData,
): IranShahrMonumentBuildResult {
  const spec = getIranShahrMonumentById(SOLTANIYEH_DOME_MONUMENT_ID);
  const cost = spec?.baseCost ?? { gold: 380, energy: 190, stone: 650 };
  return buildIranShahrMonumentInSave(save, SOLTANIYEH_DOME_MONUMENT_ID, cost);
}
