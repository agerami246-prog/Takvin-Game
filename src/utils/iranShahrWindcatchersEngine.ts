/**
 * @file iranShahrWindcatchersEngine.ts
 * @description Pure deterministic engine for Yazd Windcatchers (بادگیرهای یزد)
 * (Iran-Shahr Planet, Roadmap 3, Phase 10 — [جشنواره]).
 * Features zero-allocation hot paths, 3-mode tactical airflow steering,
 * dust clog mechanics with soft-lock prevention (floor 0.6), evaporative cooling synergy
 * with Qanat (Phase 8), 100% summer heatwave immunity, and schemaVersion: 2 compatibility.
 */

import { getIranShahrMonumentById } from './iranplanetRegistry';
import {
  buildIranShahrMonumentInSave,
  IRANSHAHR_STATE_CHANGE_EVENT,
  resolveIranShahrScopedStorageKey,
  type IranShahrMonumentBuildResult,
  type IranShahrSaveData,
} from './iranShahrSaveEngine';
import { QANAT_MONUMENT_ID } from './iranShahrQanatEngine';

export const WINDCATCHERS_MONUMENT_ID = 'yazd_windcatchers' as const;
export const WINDCATCHERS_STORAGE_KEY = 'takvin_iranshahr_windcatchers_op_v1';
export const WINDCATCHERS_MIN_EFFICIENCY_FLOOR = 0.6;
export const WINDCATCHERS_DUST_CLEANING_THRESHOLD = 65;
export const WINDCATCHERS_MAX_WATER_REDUCTION_CAP = 0.6;

export type WindcatcherAirflowMode = 'passive_breeze' | 'desert_cyclone' | 'qanat_cool_cellar';

export interface WindcatcherAirflowPreset {
  readonly id: WindcatcherAirflowMode;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly summerHeatwaveImmune: boolean;
  readonly waterReductionRatio: number;
  readonly energySavingsRatio: number;
  readonly summerMoraleBonus: number;
  readonly dustPerTick: number;
}

export interface WindcatchersOperationalState {
  airflowMode: WindcatcherAirflowMode;
  dustClogPercent: number; // 0 تا 100، پیش‌فرض 0
}

export interface WindcatchersSnapshot {
  isConstructed: boolean;
  airflowMode: WindcatcherAirflowMode;
  dustClogPercent: number;
  needsVentCleaning: boolean;
  efficiencyFactor: number; // 0.6 (در گرفتگی ۱۰۰٪) تا 1.0 (در دریچه‌های پاک)
  hasEvaporativeCoolingSynergy: boolean; // هم‌افزایی قنات + بادگیر
  summerHeatwaveImmune: boolean;
  waterReductionRatio: number;
  waterReductionPercent: number;
  energySavingsRatio: number;
  energySavingsPercent: number;
  summerMoraleBonus: number;
  dustPerTick: number;
}

export const WINDCATCHER_AIRFLOW_PRESETS: Readonly<Record<WindcatcherAirflowMode, WindcatcherAirflowPreset>> = {
  passive_breeze: {
    id: 'passive_breeze',
    titleFa: 'نسیم طبیعی متعادل',
    subtitleFa: 'تهویه ملایم، مکش هوای مطبوع، مصونیت کامل گرما و جذب کم گردوغبار کویر',
    summerHeatwaveImmune: true,
    waterReductionRatio: 0.18,
    energySavingsRatio: 0.14,
    summerMoraleBonus: 2,
    dustPerTick: 2,
  },
  desert_cyclone: {
    id: 'desert_cyclone',
    titleFa: 'تهویه پرفشار کویری',
    subtitleFa: 'مکش قدرتمند هوای داغ با حداکثر صرفه‌جویی انرژی، رضایت بالا و گردوغبارگیری سریع‌تر',
    summerHeatwaveImmune: true,
    waterReductionRatio: 0.12,
    energySavingsRatio: 0.26,
    summerMoraleBonus: 6,
    dustPerTick: 6,
  },
  qanat_cool_cellar: {
    id: 'qanat_cool_cellar',
    titleFa: 'خنک‌سازی سرداب و ذخیره آب',
    subtitleFa: 'گذر باد از روی حوض سرداب، کاهش حداکثری مصرف آب و غبارگیری بسیار کم',
    summerHeatwaveImmune: true,
    waterReductionRatio: 0.28,
    energySavingsRatio: 0.10,
    summerMoraleBonus: 3,
    dustPerTick: 1,
  },
};

export const WINDCATCHERS_DEFAULT_OPERATIONAL_STATE: Readonly<WindcatchersOperationalState> = {
  airflowMode: 'passive_breeze',
  dustClogPercent: 0,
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

export function isWindcatcherAirflowMode(value: unknown): value is WindcatcherAirflowMode {
  return value === 'passive_breeze' || value === 'desert_cyclone' || value === 'qanat_cool_cellar';
}

export function isWindcatchersConstructed(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): boolean {
  return Boolean(save?.unlockedMonuments?.[WINDCATCHERS_MONUMENT_ID]);
}

export function getWindcatchersStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(WINDCATCHERS_STORAGE_KEY, saveId);
}

export function sanitizeWindcatchersOperationalState(raw: unknown): WindcatchersOperationalState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...WINDCATCHERS_DEFAULT_OPERATIONAL_STATE };
  }
  const parsed = raw as Partial<WindcatchersOperationalState>;
  return {
    airflowMode: isWindcatcherAirflowMode(parsed.airflowMode)
      ? parsed.airflowMode
      : 'passive_breeze',
    dustClogPercent: Math.round(clampFinite(Number(parsed.dustClogPercent), 0, 100, 0)),
  };
}

export function loadWindcatchersOperationalState(
  saveId?: string | null,
): WindcatchersOperationalState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(getWindcatchersStorageKey(saveId));
      if (raw) {
        return sanitizeWindcatchersOperationalState(JSON.parse(raw));
      }
    }
  } catch {
    // fallback to safe default
  }
  return { ...WINDCATCHERS_DEFAULT_OPERATIONAL_STATE };
}

export function saveWindcatchersOperationalState(
  state: WindcatchersOperationalState,
  saveId?: string | null,
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const clean = sanitizeWindcatchersOperationalState(state);
      window.localStorage.setItem(getWindcatchersStorageKey(saveId), JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT, { detail: clean }));
    }
  } catch {
    // ignore storage write errors
  }
}

/**
 * پاکسازی و غبارروبی دریچه‌های بادگیر (صفر کردن گرفتگی گردوغبار).
 */
export function cleanWindcatcherVents(
  operational: WindcatchersOperationalState,
): WindcatchersOperationalState {
  return {
    airflowMode: isWindcatcherAirflowMode(operational?.airflowMode)
      ? operational.airflowMode
      : 'passive_breeze',
    dustClogPercent: 0,
  };
}

/**
 * Zero-allocation mutator for hot paths (writes directly into a pre-allocated snapshot object).
 */
export function computeWindcatchersSnapshotInto(
  out: WindcatchersSnapshot,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: WindcatchersOperationalState = WINDCATCHERS_DEFAULT_OPERATIONAL_STATE,
): WindcatchersSnapshot {
  const constructed = isWindcatchersConstructed(save);
  const mode: WindcatcherAirflowMode = isWindcatcherAirflowMode(operational?.airflowMode)
    ? operational.airflowMode
    : 'passive_breeze';
  const dust = Math.round(clampFinite(operational?.dustClogPercent, 0, 100, 0));

  out.isConstructed = constructed;
  out.airflowMode = mode;
  out.dustClogPercent = constructed ? dust : 0;

  if (!constructed) {
    out.needsVentCleaning = false;
    out.efficiencyFactor = 0;
    out.hasEvaporativeCoolingSynergy = false;
    out.summerHeatwaveImmune = false;
    out.waterReductionRatio = 0;
    out.waterReductionPercent = 0;
    out.energySavingsRatio = 0;
    out.energySavingsPercent = 0;
    out.summerMoraleBonus = 0;
    out.dustPerTick = 0;
    return out;
  }

  const preset = WINDCATCHER_AIRFLOW_PRESETS[mode];
  const needsVentCleaning = dust >= WINDCATCHERS_DUST_CLEANING_THRESHOLD;

  // بازدهی با افزایش گردوغبار افت می‌کند ولی هرگز از ۰.۶ کمتر نمی‌شود تا از قفل شدن بازی جلوگیری شود
  const rawEfficiency = 1.0 - 0.4 * (dust / 100);
  const efficiencyFactor = Number(
    Math.max(WINDCATCHERS_MIN_EFFICIENCY_FLOOR, Math.min(1.0, rawEfficiency)).toFixed(3),
  );

  // هم‌افزایی قنات + بادگیر (خنک‌سازی تبخیری کویری)
  const hasEvaporativeCoolingSynergy = Boolean(
    save?.unlockedMonuments?.[QANAT_MONUMENT_ID] &&
      save?.unlockedMonuments?.[WINDCATCHERS_MONUMENT_ID],
  );

  // کاهش مصرف آب: ضریب پایه * بازدهی + هم‌افزایی (سقف منطقی ۶۰٪)
  const baseWaterReduction = preset.waterReductionRatio * efficiencyFactor;
  const synergyWaterReduction = hasEvaporativeCoolingSynergy ? 0.10 : 0;
  const totalWaterRatio = Number(
    Math.min(
      WINDCATCHERS_MAX_WATER_REDUCTION_CAP,
      Math.max(0, baseWaterReduction + synergyWaterReduction),
    ).toFixed(3),
  );

  // صرفه‌جویی انرژی: ضریب پایه * بازدهی + هم‌افزایی (+۸٪)
  const baseEnergySavings = preset.energySavingsRatio * efficiencyFactor;
  const synergyEnergySavings = hasEvaporativeCoolingSynergy ? 0.08 : 0;
  const totalEnergyRatio = Number(
    Math.max(0, baseEnergySavings + synergyEnergySavings).toFixed(3),
  );

  // پاداش رضایت تابستانی: پاداش حالت + ۵ امتیاز در صورت هم‌افزایی تبخیری
  const baseMoraleBonus = Math.round(preset.summerMoraleBonus * efficiencyFactor);
  const synergyMoraleBonus = hasEvaporativeCoolingSynergy ? 5 : 0;
  const totalSummerMorale = baseMoraleBonus + synergyMoraleBonus;

  out.needsVentCleaning = needsVentCleaning;
  out.efficiencyFactor = efficiencyFactor;
  out.hasEvaporativeCoolingSynergy = hasEvaporativeCoolingSynergy;
  out.summerHeatwaveImmune = true; // مصونیت موج گرمای تابستان پس از احداث همواره فعال است
  out.waterReductionRatio = totalWaterRatio;
  out.waterReductionPercent = Math.round(totalWaterRatio * 100);
  out.energySavingsRatio = totalEnergyRatio;
  out.energySavingsPercent = Math.round(totalEnergyRatio * 100);
  out.summerMoraleBonus = totalSummerMorale;
  out.dustPerTick = preset.dustPerTick;

  return out;
}

export function computeWindcatchersSnapshot(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: WindcatchersOperationalState = WINDCATCHERS_DEFAULT_OPERATIONAL_STATE,
): WindcatchersSnapshot {
  const out: WindcatchersSnapshot = {
    isConstructed: false,
    airflowMode: 'passive_breeze',
    dustClogPercent: 0,
    needsVentCleaning: false,
    efficiencyFactor: 0,
    hasEvaporativeCoolingSynergy: false,
    summerHeatwaveImmune: false,
    waterReductionRatio: 0,
    waterReductionPercent: 0,
    energySavingsRatio: 0,
    energySavingsPercent: 0,
    summerMoraleBonus: 0,
    dustPerTick: 0,
  };
  return computeWindcatchersSnapshotInto(out, save, operational);
}

/**
 * اعمال کاهش مصرف آب شهر توسط بادگیرهای یزد.
 */
export function applyWindcatcherWaterReduction(
  baseWaterConsumption: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: WindcatchersOperationalState = WINDCATCHERS_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = Math.max(0, clampFinite(baseWaterConsumption, 0, Number.MAX_SAFE_INTEGER, 0));
  if (safeBase === 0 || !isWindcatchersConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeWindcatchersSnapshot(save, operational);
  const factor = Math.max(0, 1 - snapshot.waterReductionRatio);
  return Number((safeBase * factor).toFixed(2));
}

/**
 * اعمال صرفه‌جویی مصرف یا تخلیه انرژی شهری ناشی از تهویه طبیعی بادگیرها.
 */
export function applyWindcatcherEnergySavings(
  baseEnergyCostOrDrain: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: WindcatchersOperationalState = WINDCATCHERS_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = Math.max(0, clampFinite(baseEnergyCostOrDrain, 0, Number.MAX_SAFE_INTEGER, 0));
  if (safeBase === 0 || !isWindcatchersConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeWindcatchersSnapshot(save, operational);
  const factor = Math.max(0, 1 - snapshot.energySavingsRatio);
  return Number((safeBase * factor).toFixed(2));
}

/**
 * مهار کامل جریمه موج گرمای تابستان؛ در صورت احداث بادگیر و فصل تابستان، جریمه گرما را به صفر می‌رساند.
 */
export function applyWindcatcherSummerHeatProtection(
  baseSummerPenalty: number,
  isSummer: boolean,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): number {
  const safePenalty = Math.max(0, clampFinite(baseSummerPenalty, 0, Number.MAX_SAFE_INTEGER, 0));
  if (Boolean(isSummer) && isWindcatchersConstructed(save)) {
    return 0;
  }
  return safePenalty;
}

/**
 * اعمال بونوس رضایت تابستانی بادگیرهای یزد روی شاخص روحیه شهروندان (سقف ۱۰۰ و ایمنی در برابر NaN).
 */
export function applyWindcatcherSummerMoraleBonus(
  baseMoralePct: number,
  isSummer: boolean,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: WindcatchersOperationalState = WINDCATCHERS_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = Math.max(0, Math.min(100, Math.round(clampFinite(baseMoralePct, 0, 100, 75))));
  if (!Boolean(isSummer) || !isWindcatchersConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeWindcatchersSnapshot(save, operational);
  return Math.min(100, safeBase + snapshot.summerMoraleBonus);
}

/**
 * پیشروی یک تیک گردوغبارگیری دریچه‌ها بر اساس حالت جریان باد.
 */
export function advanceWindcatcherDustTick(
  operational: WindcatchersOperationalState,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): WindcatchersOperationalState {
  const safeMode = isWindcatcherAirflowMode(operational?.airflowMode)
    ? operational.airflowMode
    : 'passive_breeze';
  const constructed = isWindcatchersConstructed(save);
  if (!constructed) {
    return {
      airflowMode: safeMode,
      dustClogPercent: Math.round(clampFinite(Number(operational?.dustClogPercent), 0, 100, 0)),
    };
  }

  const preset = WINDCATCHER_AIRFLOW_PRESETS[safeMode];
  const currentDust = clampFinite(Number(operational?.dustClogPercent), 0, 100, 0);
  const nextDust = Math.round(clampFinite(currentDust + preset.dustPerTick, 0, 100, 0));

  return {
    airflowMode: preset.id,
    dustClogPercent: nextDust,
  };
}

/**
 * احداث اتمیک بادگیرهای یزد با هزینه رجیستری (gold: 100, energy: 40, stone: 120).
 */
export function constructYazdWindcatchers(save: IranShahrSaveData): IranShahrMonumentBuildResult {
  const spec = getIranShahrMonumentById(WINDCATCHERS_MONUMENT_ID);
  const cost = spec?.baseCost ?? { gold: 100, energy: 40, stone: 120 };
  return buildIranShahrMonumentInSave(save, WINDCATCHERS_MONUMENT_ID, cost);
}
