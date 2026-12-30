/**
 * @file iranShahrAdurGushnaspEngine.ts
 * @description Pure deterministic engine for Adur Gushnasp Fire Temple (آتشکده آذرگشسب)
 * (Iran-Shahr Planet, Roadmap 3, Phase 21 — Wave 4 Opener: Ancient Ritual & Culture).
 * Features:
 * - Atomic construction with exact registry cost (gold: 350, energy: 300, stone: 450).
 * - 3-mode tactical dilemma ('eternal_flame_balance', 'war_hearth_forge', 'lakeside_sanctuary'):
 *   1) 'eternal_flame_balance' (شعله جاودان — متعادل): +26% fire law synergy, +24% army offense, +14% origin energy, +2%/tick ember depletion.
 *   2) 'war_hearth_forge' (کوره نبرد آذرگشسب): +38% fire law synergy, +40% army offense, +8% origin energy, +5%/tick ember depletion.
 *   3) 'lakeside_sanctuary' (حریم دریاچه مقدس): +22% fire law synergy, +14% army offense, +24% origin energy, +14% wisdom, 0%/tick ember depletion.
 * - Hearth ember depletion management (0-100%, warning >= 65%, efficiency floor >= 0.6 to prevent soft-locks).
 * - Real synergies with prior monuments:
 *   - Persepolis + Adur Gushnasp (hasAncientSplendorSynergy): +12% extra origin energy, +10% extra army offense, halved ember depletion rate per tick.
 *   - Alamut Castle + Adur Gushnasp (hasBladeAndEmberSynergy): +15% extra army offense and hunter guild power bonus.
 *   - Maragheh Observatory + Adur Gushnasp (hasStarAndFireSynergy): +18% extra fire law synergy (capped at 75% total) and +12% wisdom production.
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
import { PERSEPOLIS_MONUMENT_ID } from './iranShahrPersepolisEngine';
import { ALAMUT_MONUMENT_ID } from './iranShahrAlamutEngine';
import { MARAGHEH_MONUMENT_ID } from './iranShahrMaraghehEngine';

export const ADUR_GUSHNASP_MONUMENT_ID = 'adur_gushnasp' as const;
export const ADUR_GUSHNASP_STORAGE_KEY = 'takvin_iranshahr_adur_gushnasp_op_v1';
export const ADUR_GUSHNASP_MIN_EFFICIENCY_FLOOR = 0.6;
export const ADUR_GUSHNASP_TEND_THRESHOLD_PERCENT = 65;
export const ADUR_GUSHNASP_MAX_FIRE_LAW_SYNERGY_RATIO = 0.75;

export type AdurGushnaspMode =
  | 'eternal_flame_balance'
  | 'war_hearth_forge'
  | 'lakeside_sanctuary';

export interface AdurGushnaspPreset {
  readonly id: AdurGushnaspMode;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly fireLawSynergyRatio: number;
  readonly armyOffenseBonusRatio: number;
  readonly originEnergyBonusRatio: number;
  readonly sanctuaryWisdomBonusRatio: number;
  readonly emberDepletionRatePerTick: number;
}

export interface AdurGushnaspOperationalState {
  templeMode: AdurGushnaspMode;
  emberDepletionPercent: number; // 0 تا 100، پیش‌فرض 0
}

export interface AdurGushnaspSnapshot {
  isConstructed: boolean;
  templeMode: AdurGushnaspMode;
  emberDepletionPercent: number;
  needsFlameTending: boolean;
  efficiencyFactor: number; // 0.6 تا 1.0 (هنگام ساخته‌نشدن 0)
  hasAncientSplendorSynergy: boolean; // تخت جمشید + آتشکده آذرگشسب
  hasBladeAndEmberSynergy: boolean; // دژ الموت + آتشکده آذرگشسب
  hasStarAndFireSynergy: boolean; // رصدخانه مراغه + آتشکده آذرگشسب
  fireLawSynergyRatio: number;
  fireLawSynergyPercent: number;
  armyOffenseBonusRatio: number;
  armyOffenseBonusPercent: number;
  originEnergyBonusRatio: number;
  originEnergyBonusPercent: number;
  wisdomBonusRatio: number;
  wisdomBonusPercent: number;
  hunterGuildEmberBonusRatio: number;
  hunterGuildEmberBonusPercent: number;
  emberDepletionRatePerTick: number;
}

export const ADUR_GUSHNASP_MODE_PRESETS: Readonly<
  Record<AdurGushnaspMode, AdurGushnaspPreset>
> = {
  eternal_flame_balance: {
    id: 'eternal_flame_balance',
    titleFa: 'شعله جاودان (متعادل)',
    subtitleFa:
      'نگهبانی پایدار از آتش ورام در چهارطاقی ساسانی؛ توازن میان هم‌افزایی قوانین آتش، یورش ارتش و جریان انرژی مبدأ',
    fireLawSynergyRatio: 0.26,
    armyOffenseBonusRatio: 0.24,
    originEnergyBonusRatio: 0.14,
    sanctuaryWisdomBonusRatio: 0,
    emberDepletionRatePerTick: 2,
  },
  war_hearth_forge: {
    id: 'war_hearth_forge',
    titleFa: 'کوره نبرد آذرگشسب',
    subtitleFa:
      'دمیدن در اخگرهای آذرگشسب برای سپاهیان سیاره؛ جهش چشمگیر قدرت هجومی ارتش و قوانین آتش با مصرف سریع‌تر اخگر',
    fireLawSynergyRatio: 0.38,
    armyOffenseBonusRatio: 0.4,
    originEnergyBonusRatio: 0.08,
    sanctuaryWisdomBonusRatio: 0,
    emberDepletionRatePerTick: 5,
  },
  lakeside_sanctuary: {
    id: 'lakeside_sanctuary',
    titleFa: 'حریم دریاچه مقدس',
    subtitleFa:
      'هم‌نشینی آرام آتش و آب فیروزه‌ای؛ پایداری کامل اخگر بدون افت دوره‌ای، شکوفایی انرژی مبدأ و بالندگی خرد',
    fireLawSynergyRatio: 0.22,
    armyOffenseBonusRatio: 0.14,
    originEnergyBonusRatio: 0.24,
    sanctuaryWisdomBonusRatio: 0.14,
    emberDepletionRatePerTick: 0,
  },
};

export const ADUR_GUSHNASP_DEFAULT_OPERATIONAL_STATE: Readonly<AdurGushnaspOperationalState> = {
  templeMode: 'eternal_flame_balance',
  emberDepletionPercent: 0,
};

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) {
    if (value === Number.POSITIVE_INFINITY) return max;
    if (value === Number.NEGATIVE_INFINITY) return min;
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
  return value;
}

export function isAdurGushnaspMode(value: unknown): value is AdurGushnaspMode {
  return (
    value === 'eternal_flame_balance' ||
    value === 'war_hearth_forge' ||
    value === 'lakeside_sanctuary'
  );
}

export function isAdurGushnaspConstructed(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): boolean {
  return Boolean(save?.unlockedMonuments?.[ADUR_GUSHNASP_MONUMENT_ID]);
}

export function getAdurGushnaspStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(ADUR_GUSHNASP_STORAGE_KEY, saveId);
}

export function sanitizeAdurGushnaspOperationalState(
  raw: unknown,
): AdurGushnaspOperationalState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...ADUR_GUSHNASP_DEFAULT_OPERATIONAL_STATE };
  }
  const parsed = raw as Partial<AdurGushnaspOperationalState>;
  return {
    templeMode: isAdurGushnaspMode(parsed.templeMode)
      ? parsed.templeMode
      : 'eternal_flame_balance',
    emberDepletionPercent:
      Math.round(clampFinite(Number(parsed.emberDepletionPercent), 0, 100, 0) * 10) / 10,
  };
}

export function loadAdurGushnaspOperationalState(
  saveId?: string | null,
): AdurGushnaspOperationalState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(getAdurGushnaspStorageKey(saveId));
      if (raw) {
        return sanitizeAdurGushnaspOperationalState(JSON.parse(raw));
      }
    }
  } catch {
    // fallback to safe default
  }
  return { ...ADUR_GUSHNASP_DEFAULT_OPERATIONAL_STATE };
}

export function saveAdurGushnaspOperationalState(
  state: AdurGushnaspOperationalState,
  saveId?: string | null,
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const clean = sanitizeAdurGushnaspOperationalState(state);
      window.localStorage.setItem(getAdurGushnaspStorageKey(saveId), JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT, { detail: clean }));
    }
  } catch {
    // ignore storage write errors
  }
}

/**
 * افروختن دوباره اخگر آتشدان آذرگشسب و بازگرداندن افت اخگر به ۰٪.
 */
export function tendAdurGushnaspFlame(
  operational: AdurGushnaspOperationalState,
): AdurGushnaspOperationalState {
  return {
    templeMode: isAdurGushnaspMode(operational?.templeMode)
      ? operational.templeMode
      : 'eternal_flame_balance',
    emberDepletionPercent: 0,
  };
}

/**
 * احداث اتمیک آتشکده آذرگشسب با کسر دقیق هزینه رجیستری (350 طلا، 300 انرژی، 450 سنگ).
 */
export function constructAdurGushnasp(
  save: IranShahrSaveData,
): IranShahrMonumentBuildResult {
  const spec = getIranShahrMonumentById(ADUR_GUSHNASP_MONUMENT_ID);
  const cost = spec?.baseCost ?? { gold: 350, energy: 300, stone: 450 };
  return buildIranShahrMonumentInSave(save, ADUR_GUSHNASP_MONUMENT_ID, cost);
}

/**
 * Zero-allocation mutator for hot paths (writes directly into a pre-allocated snapshot object).
 */
export function computeAdurGushnaspSnapshotInto(
  out: AdurGushnaspSnapshot,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: AdurGushnaspOperationalState = ADUR_GUSHNASP_DEFAULT_OPERATIONAL_STATE,
): AdurGushnaspSnapshot {
  const constructed = isAdurGushnaspConstructed(save);
  const mode: AdurGushnaspMode = isAdurGushnaspMode(operational?.templeMode)
    ? operational.templeMode
    : 'eternal_flame_balance';
  const emberDepletion =
    Math.round(clampFinite(Number(operational?.emberDepletionPercent), 0, 100, 0) * 10) / 10;

  out.isConstructed = constructed;
  out.templeMode = mode;
  out.emberDepletionPercent = constructed ? emberDepletion : 0;

  if (!constructed) {
    out.needsFlameTending = false;
    out.efficiencyFactor = 0;
    out.hasAncientSplendorSynergy = false;
    out.hasBladeAndEmberSynergy = false;
    out.hasStarAndFireSynergy = false;
    out.fireLawSynergyRatio = 0;
    out.fireLawSynergyPercent = 0;
    out.armyOffenseBonusRatio = 0;
    out.armyOffenseBonusPercent = 0;
    out.originEnergyBonusRatio = 0;
    out.originEnergyBonusPercent = 0;
    out.wisdomBonusRatio = 0;
    out.wisdomBonusPercent = 0;
    out.hunterGuildEmberBonusRatio = 0;
    out.hunterGuildEmberBonusPercent = 0;
    out.emberDepletionRatePerTick = 0;
    return out;
  }

  const preset = ADUR_GUSHNASP_MODE_PRESETS[mode];
  const unlocked = save?.unlockedMonuments;
  const needsFlameTending = emberDepletion >= ADUR_GUSHNASP_TEND_THRESHOLD_PERCENT;

  // ضریب بازدهی با افزایش افت اخگر کاهش می‌یابد اما هرگز از ۰.۶ کمتر نمی‌شود (ضد Soft-Lock)
  const rawEfficiency = 1.0 - 0.4 * (emberDepletion / 100);
  const efficiencyFactor =
    Math.round(
      Math.max(ADUR_GUSHNASP_MIN_EFFICIENCY_FLOOR, Math.min(1.0, rawEfficiency)) * 1000,
    ) / 1000;

  // هم‌افزایی‌های واقعی با بناهای پیشین
  const hasAncientSplendorSynergy = Boolean(unlocked?.[PERSEPOLIS_MONUMENT_ID]);
  const hasBladeAndEmberSynergy = Boolean(unlocked?.[ALAMUT_MONUMENT_ID]);
  const hasStarAndFireSynergy = Boolean(unlocked?.[MARAGHEH_MONUMENT_ID]);

  const totalFireLawSynergyRatio =
    Math.round(
      Math.min(
        ADUR_GUSHNASP_MAX_FIRE_LAW_SYNERGY_RATIO,
        Math.max(
          0,
          preset.fireLawSynergyRatio * efficiencyFactor +
            (hasStarAndFireSynergy ? 0.18 : 0),
        ),
      ) * 1000,
    ) / 1000;

  const totalArmyOffenseBonusRatio =
    Math.round(
      Math.max(
        0,
        preset.armyOffenseBonusRatio * efficiencyFactor +
          (hasAncientSplendorSynergy ? 0.1 : 0) +
          (hasBladeAndEmberSynergy ? 0.15 : 0),
      ) * 1000,
    ) / 1000;

  const totalOriginEnergyBonusRatio =
    Math.round(
      Math.max(
        0,
        preset.originEnergyBonusRatio * efficiencyFactor +
          (hasAncientSplendorSynergy ? 0.12 : 0),
      ) * 1000,
    ) / 1000;

  const totalWisdomBonusRatio =
    Math.round(
      Math.max(
        0,
        preset.sanctuaryWisdomBonusRatio * efficiencyFactor +
          (hasStarAndFireSynergy ? 0.12 : 0),
      ) * 1000,
    ) / 1000;

  const hunterGuildEmberBonusRatio = hasBladeAndEmberSynergy ? 0.15 : 0;

  const depletionRate = hasAncientSplendorSynergy
    ? Math.round(preset.emberDepletionRatePerTick * 0.5 * 10) / 10
    : preset.emberDepletionRatePerTick;

  out.needsFlameTending = needsFlameTending;
  out.efficiencyFactor = efficiencyFactor;
  out.hasAncientSplendorSynergy = hasAncientSplendorSynergy;
  out.hasBladeAndEmberSynergy = hasBladeAndEmberSynergy;
  out.hasStarAndFireSynergy = hasStarAndFireSynergy;
  out.fireLawSynergyRatio = totalFireLawSynergyRatio;
  out.fireLawSynergyPercent = Math.round(totalFireLawSynergyRatio * 100);
  out.armyOffenseBonusRatio = totalArmyOffenseBonusRatio;
  out.armyOffenseBonusPercent = Math.round(totalArmyOffenseBonusRatio * 100);
  out.originEnergyBonusRatio = totalOriginEnergyBonusRatio;
  out.originEnergyBonusPercent = Math.round(totalOriginEnergyBonusRatio * 100);
  out.wisdomBonusRatio = totalWisdomBonusRatio;
  out.wisdomBonusPercent = Math.round(totalWisdomBonusRatio * 100);
  out.hunterGuildEmberBonusRatio = hunterGuildEmberBonusRatio;
  out.hunterGuildEmberBonusPercent = Math.round(hunterGuildEmberBonusRatio * 100);
  out.emberDepletionRatePerTick = depletionRate;

  return out;
}

export function computeAdurGushnaspSnapshot(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: AdurGushnaspOperationalState = ADUR_GUSHNASP_DEFAULT_OPERATIONAL_STATE,
): AdurGushnaspSnapshot {
  const out: AdurGushnaspSnapshot = {
    isConstructed: false,
    templeMode: 'eternal_flame_balance',
    emberDepletionPercent: 0,
    needsFlameTending: false,
    efficiencyFactor: 0,
    hasAncientSplendorSynergy: false,
    hasBladeAndEmberSynergy: false,
    hasStarAndFireSynergy: false,
    fireLawSynergyRatio: 0,
    fireLawSynergyPercent: 0,
    armyOffenseBonusRatio: 0,
    armyOffenseBonusPercent: 0,
    originEnergyBonusRatio: 0,
    originEnergyBonusPercent: 0,
    wisdomBonusRatio: 0,
    wisdomBonusPercent: 0,
    hunterGuildEmberBonusRatio: 0,
    hunterGuildEmberBonusPercent: 0,
    emberDepletionRatePerTick: 0,
  };
  return computeAdurGushnaspSnapshotInto(out, save, operational);
}

const _adurGushnaspScratchSnapshot: AdurGushnaspSnapshot = {
  isConstructed: false,
  templeMode: 'eternal_flame_balance',
  emberDepletionPercent: 0,
  needsFlameTending: false,
  efficiencyFactor: 0,
  hasAncientSplendorSynergy: false,
  hasBladeAndEmberSynergy: false,
  hasStarAndFireSynergy: false,
  fireLawSynergyRatio: 0,
  fireLawSynergyPercent: 0,
  armyOffenseBonusRatio: 0,
  armyOffenseBonusPercent: 0,
  originEnergyBonusRatio: 0,
  originEnergyBonusPercent: 0,
  wisdomBonusRatio: 0,
  wisdomBonusPercent: 0,
  hunterGuildEmberBonusRatio: 0,
  hunterGuildEmberBonusPercent: 0,
  emberDepletionRatePerTick: 0,
};

/**
 * اعمال هم‌افزایی قوانین آتش از طریق آتشکده آذرگشسب (با سقف منطقی کل تا ۷۵٪).
 * ایمن در برابر NaN، بی‌نهایت و مقادیر منفی.
 */
export function applyAdurGushnaspFireLawBonus(
  baseFirePower: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: AdurGushnaspOperationalState = ADUR_GUSHNASP_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(baseFirePower);
  if (safeBase === 0 || !isAdurGushnaspConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeAdurGushnaspSnapshotInto(
    _adurGushnaspScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.fireLawSynergyRatio <= 0) {
    return safeBase;
  }
  const cappedRatio = Math.min(
    ADUR_GUSHNASP_MAX_FIRE_LAW_SYNERGY_RATIO,
    snapshot.fireLawSynergyRatio,
  );
  return (
    Math.round(
      Math.min(Number.MAX_SAFE_INTEGER, safeBase * (1 + cappedRatio)) * 1000,
    ) / 1000
  );
}

/**
 * اعمال جهش قدرت هجومی ارتش سیاره (و هم‌افزایی‌های تخت جمشید و دژ الموت) از طریق آتشکده آذرگشسب.
 */
export function applyAdurGushnaspArmyOffenseBonus(
  baseOffensePower: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: AdurGushnaspOperationalState = ADUR_GUSHNASP_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(baseOffensePower);
  if (safeBase === 0 || !isAdurGushnaspConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeAdurGushnaspSnapshotInto(
    _adurGushnaspScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.armyOffenseBonusRatio <= 0) {
    return safeBase;
  }
  return (
    Math.round(
      Math.min(Number.MAX_SAFE_INTEGER, safeBase * (1 + snapshot.armyOffenseBonusRatio)) * 1000,
    ) / 1000
  );
}

/**
 * اعمال افزایش تولید انرژی مبدأ سیاره (و هم‌افزایی شکوه ایران باستان با تخت جمشید).
 */
export function applyAdurGushnaspOriginEnergyBonus(
  baseEnergyRate: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: AdurGushnaspOperationalState = ADUR_GUSHNASP_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(baseEnergyRate);
  if (safeBase === 0 || !isAdurGushnaspConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeAdurGushnaspSnapshotInto(
    _adurGushnaspScratchSnapshot,
    save,
    operational,
  );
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
 * اعمال تولید خرد از حالت «حریم دریاچه مقدس» و هم‌افزایی «اختر و آذر» با رصدخانه مراغه.
 */
export function applyAdurGushnaspWisdomBonus(
  baseWisdomRate: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: AdurGushnaspOperationalState = ADUR_GUSHNASP_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(baseWisdomRate);
  if (safeBase === 0 || !isAdurGushnaspConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeAdurGushnaspSnapshotInto(
    _adurGushnaspScratchSnapshot,
    save,
    operational,
  );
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
 * پیشروی یک تیک افت اخگر آتشدان آذرگشسب (نصف شدن نرخ در هم‌افزایی با تخت جمشید، صفر در حریم دریاچه مقدس).
 */
export function advanceAdurGushnaspEmberTick(
  operational: AdurGushnaspOperationalState,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): AdurGushnaspOperationalState {
  const safeMode = isAdurGushnaspMode(operational?.templeMode)
    ? operational.templeMode
    : 'eternal_flame_balance';
  const currentDepletion =
    Math.round(clampFinite(Number(operational?.emberDepletionPercent), 0, 100, 0) * 10) / 10;

  if (!isAdurGushnaspConstructed(save)) {
    return {
      templeMode: safeMode,
      emberDepletionPercent: currentDepletion,
    };
  }

  const preset = ADUR_GUSHNASP_MODE_PRESETS[safeMode];
  const hasAncientSplendorSynergy = Boolean(save?.unlockedMonuments?.[PERSEPOLIS_MONUMENT_ID]);
  const delta = hasAncientSplendorSynergy
    ? Math.round(preset.emberDepletionRatePerTick * 0.5 * 10) / 10
    : preset.emberDepletionRatePerTick;

  if (delta <= 0) {
    return {
      templeMode: safeMode,
      emberDepletionPercent: currentDepletion,
    };
  }

  const nextDepletion =
    Math.round(Math.min(100, Math.max(0, currentDepletion + delta)) * 10) / 10;
  return {
    templeMode: safeMode,
    emberDepletionPercent: nextDepletion,
  };
}
