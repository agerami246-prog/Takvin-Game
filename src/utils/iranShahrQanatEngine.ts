/**
 * @file iranShahrQanatEngine.ts
 * @description Pure deterministic engine for Ancient Qanat and Kariz Hydraulic System
 * (Iran-Shahr Planet, Roadmap 3, Phase 8 — [جشنواره]).
 * Zero-allocation helpers, offline-first, aquifer dynamics, and 100% schemaVersion: 2 compatible.
 */

import { getIranShahrMonumentById } from './iranplanetRegistry';
import {
  buildIranShahrMonumentInSave,
  IRANSHAHR_STATE_CHANGE_EVENT,
  resolveIranShahrScopedStorageKey,
  type IranShahrMonumentBuildResult,
  type IranShahrSaveData,
} from './iranShahrSaveEngine';
import { SHUSHTAR_MONUMENT_ID } from './iranShahrShushtarEngine';

export const QANAT_MONUMENT_ID = 'qanat_system' as const;
export const QANAT_STORAGE_KEY = 'takvin_iranshahr_qanat_op_v1';
export const QANAT_LOW_AQUIFER_THRESHOLD_PERCENT = 30;
export const QANAT_MIN_EFFICIENCY_FLOOR = 0.5;

export type QanatExtractionMode = 'sustainable' | 'oasis_expansion' | 'recharge_conservation';

export interface QanatExtractionPreset {
  readonly id: QanatExtractionMode;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly buildablePlotsBonus: number;
  readonly waterConsumptionReductionRatio: number;
  readonly drySoilFertilityBonus: number;
  readonly oasisRadius: number;
  readonly aquiferDeltaPerTick: number;
}

export interface QanatOperationalState {
  extractionMode: QanatExtractionMode;
  aquiferLevelPercent: number; // 0 تا 100، پیش‌فرض 85
}

export interface QanatHydrologySnapshot {
  isConstructed: boolean;
  extractionMode: QanatExtractionMode;
  aquiferLevelPercent: number;
  isAquiferLow: boolean;
  efficiencyFactor: number; // 0.5 (در صفر درصد آبخوان) تا 1.0 (در ۳۰ درصد و بالاتر)
  hasWaterNetworkSynergy: boolean; // هم‌افزایی شوشتر + قنات
  buildablePlotsBonus: number;
  waterConsumptionReductionRatio: number;
  waterConsumptionReductionPercent: number;
  drySoilFertilityBonus: number;
  oasisRadius: number;
  aquiferDeltaPerTick: number;
}

export const QANAT_EXTRACTION_PRESETS: Readonly<Record<QanatExtractionMode, QanatExtractionPreset>> = {
  sustainable: {
    id: 'sustainable',
    titleFa: 'برداشت پایدار',
    subtitleFa: 'توازن میان استخراج آبخوان، سرسبزی مداوم و پایداری سفره‌های زیرزمینی',
    buildablePlotsBonus: 2,
    waterConsumptionReductionRatio: 0.2,
    drySoilFertilityBonus: 0.25,
    oasisRadius: 160,
    aquiferDeltaPerTick: 2,
  },
  oasis_expansion: {
    id: 'oasis_expansion',
    titleFa: 'احیای حداکثری کویر',
    subtitleFa: 'گسترش سریع اراضی قابل ساخت با افت تدریجی سطح آبخوان زیرزمینی',
    buildablePlotsBonus: 4,
    waterConsumptionReductionRatio: 0.14,
    drySoilFertilityBonus: 0.38,
    oasisRadius: 225,
    aquiferDeltaPerTick: -5,
  },
  recharge_conservation: {
    id: 'recharge_conservation',
    titleFa: 'تغذیه مصنوعی آبخوان',
    subtitleFa: 'کاهش حداکثری مصرف آب شهر و بازیابی شتابان ذخایر زیرزمینی کاریز',
    buildablePlotsBonus: 1,
    waterConsumptionReductionRatio: 0.3,
    drySoilFertilityBonus: 0.18,
    oasisRadius: 130,
    aquiferDeltaPerTick: 8,
  },
};

export const QANAT_DEFAULT_OPERATIONAL_STATE: Readonly<QanatOperationalState> = {
  extractionMode: 'sustainable',
  aquiferLevelPercent: 85,
};

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function isQanatExtractionMode(value: unknown): value is QanatExtractionMode {
  return value === 'sustainable' || value === 'oasis_expansion' || value === 'recharge_conservation';
}

export function isQanatConstructed(save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null): boolean {
  return Boolean(save?.unlockedMonuments?.[QANAT_MONUMENT_ID]);
}

export function getQanatStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(QANAT_STORAGE_KEY, saveId);
}

export function sanitizeQanatOperationalState(raw: unknown): QanatOperationalState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...QANAT_DEFAULT_OPERATIONAL_STATE };
  }
  const parsed = raw as Partial<QanatOperationalState>;
  return {
    extractionMode: isQanatExtractionMode(parsed.extractionMode)
      ? parsed.extractionMode
      : 'sustainable',
    aquiferLevelPercent: Math.round(clampFinite(Number(parsed.aquiferLevelPercent), 0, 100, 85)),
  };
}

export function loadQanatOperationalState(saveId?: string | null): QanatOperationalState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(getQanatStorageKey(saveId));
      if (raw) {
        return sanitizeQanatOperationalState(JSON.parse(raw));
      }
    }
  } catch {
    // fallback to safe default
  }
  return { ...QANAT_DEFAULT_OPERATIONAL_STATE };
}

export function saveQanatOperationalState(
  state: QanatOperationalState,
  saveId?: string | null,
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const clean = sanitizeQanatOperationalState(state);
      window.localStorage.setItem(getQanatStorageKey(saveId), JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT, { detail: clean }));
    }
  } catch {
    // ignore storage write errors
  }
}

/**
 * Zero-allocation mutator for hot paths (writes directly into a pre-allocated snapshot object).
 */
export function computeQanatSnapshotInto(
  out: QanatHydrologySnapshot,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: QanatOperationalState = QANAT_DEFAULT_OPERATIONAL_STATE,
): QanatHydrologySnapshot {
  const constructed = isQanatConstructed(save);
  const mode: QanatExtractionMode = isQanatExtractionMode(operational.extractionMode)
    ? operational.extractionMode
    : 'sustainable';
  const aquifer = Math.round(clampFinite(operational.aquiferLevelPercent, 0, 100, 85));

  out.isConstructed = constructed;
  out.extractionMode = mode;
  out.aquiferLevelPercent = constructed ? aquifer : 0;

  if (!constructed) {
    out.isAquiferLow = false;
    out.efficiencyFactor = 0;
    out.hasWaterNetworkSynergy = false;
    out.buildablePlotsBonus = 0;
    out.waterConsumptionReductionRatio = 0;
    out.waterConsumptionReductionPercent = 0;
    out.drySoilFertilityBonus = 0;
    out.oasisRadius = 0;
    out.aquiferDeltaPerTick = 0;
    return out;
  }

  const preset = QANAT_EXTRACTION_PRESETS[mode];
  const isAquiferLow = aquifer < QANAT_LOW_AQUIFER_THRESHOLD_PERCENT;

  // بازدهی تدریجاً در کمتر از ۳۰ درصد کاهش می‌یابد اما هرگز از ۰.۵ کمتر نمی‌شود (عدم رخ دادن Soft-Lock)
  const efficiencyFactor = isAquiferLow
    ? Math.max(QANAT_MIN_EFFICIENCY_FLOOR, Number((0.5 + 0.5 * (aquifer / QANAT_LOW_AQUIFER_THRESHOLD_PERCENT)).toFixed(3)))
    : 1.0;

  const hasWaterNetworkSynergy = Boolean(
    save?.unlockedMonuments?.[SHUSHTAR_MONUMENT_ID] && save?.unlockedMonuments?.[QANAT_MONUMENT_ID],
  );

  const basePlots = Math.round(preset.buildablePlotsBonus * efficiencyFactor);
  const buildablePlotsBonus = basePlots + (hasWaterNetworkSynergy ? 1 : 0);

  const waterRatio = Number((preset.waterConsumptionReductionRatio * efficiencyFactor).toFixed(3));
  const dryFertility = Number((preset.drySoilFertilityBonus * efficiencyFactor).toFixed(3));
  const oasisRadius = Math.round(preset.oasisRadius * efficiencyFactor);
  const aquiferDeltaPerTick = preset.aquiferDeltaPerTick + (hasWaterNetworkSynergy ? 3 : 0);

  out.isAquiferLow = isAquiferLow;
  out.efficiencyFactor = efficiencyFactor;
  out.hasWaterNetworkSynergy = hasWaterNetworkSynergy;
  out.buildablePlotsBonus = Math.max(1, buildablePlotsBonus);
  out.waterConsumptionReductionRatio = waterRatio;
  out.waterConsumptionReductionPercent = Math.round(waterRatio * 100);
  out.drySoilFertilityBonus = dryFertility;
  out.oasisRadius = oasisRadius;
  out.aquiferDeltaPerTick = aquiferDeltaPerTick;

  return out;
}

export function computeQanatSnapshot(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: QanatOperationalState = QANAT_DEFAULT_OPERATIONAL_STATE,
): QanatHydrologySnapshot {
  const out: QanatHydrologySnapshot = {
    isConstructed: false,
    extractionMode: 'sustainable',
    aquiferLevelPercent: 0,
    isAquiferLow: false,
    efficiencyFactor: 0,
    hasWaterNetworkSynergy: false,
    buildablePlotsBonus: 0,
    waterConsumptionReductionRatio: 0,
    waterConsumptionReductionPercent: 0,
    drySoilFertilityBonus: 0,
    oasisRadius: 0,
    aquiferDeltaPerTick: 0,
  };
  return computeQanatSnapshotInto(out, save, operational);
}

/**
 * اعمال ظرفیت زمین‌های قابل ساخت آزاد شده توسط قنات بر سقف پایه زمین‌های شهر.
 */
export function applyQanatBuildablePlotsBonus(
  baseMaxPlots: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: QanatOperationalState = QANAT_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = Math.max(0, Math.floor(clampFinite(baseMaxPlots, 0, Number.MAX_SAFE_INTEGER, 0)));
  if (!isQanatConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeQanatSnapshot(save, operational);
  return safeBase + snapshot.buildablePlotsBonus;
}

/**
 * اعمال کاهش مصرف آب شهر بر اساس بهره‌برداری کاریز.
 */
export function applyQanatWaterConsumptionReduction(
  baseConsumption: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: QanatOperationalState = QANAT_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = Math.max(0, clampFinite(baseConsumption, 0, Number.MAX_SAFE_INTEGER, 0));
  if (safeBase === 0 || !isQanatConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeQanatSnapshot(save, operational);
  const factor = Math.max(0, 1 - snapshot.waterConsumptionReductionRatio);
  return Number((safeBase * factor).toFixed(2));
}

/**
 * محاسبه ضریب سرسبزی کویر پیرامون مظهر قنات برای هر نقطه (x, z).
 */
export function computeQanatOasisGreeningFactor(
  pointX: number,
  pointZ: number,
  qanatX: number,
  qanatZ: number,
  snapshot: Pick<QanatHydrologySnapshot, 'isConstructed' | 'oasisRadius' | 'efficiencyFactor'>,
): number {
  if (!snapshot.isConstructed || snapshot.oasisRadius <= 0) return 0;
  if (
    !Number.isFinite(pointX) ||
    !Number.isFinite(pointZ) ||
    !Number.isFinite(qanatX) ||
    !Number.isFinite(qanatZ)
  ) {
    return 0;
  }
  const dx = pointX - qanatX;
  const dz = pointZ - qanatZ;
  const distSq = dx * dx + dz * dz;
  const maxR = snapshot.oasisRadius;
  if (distSq >= maxR * maxR) return 0;
  const dist = Math.sqrt(distSq);
  const falloff = 1 - dist / maxR;
  return Number(Math.max(0, Math.min(1, falloff * snapshot.efficiencyFactor)).toFixed(3));
}

/**
 * احداث اتمیک قنات و کاریز باستانی در ذخیره با حفظ schemaVersion: 2.
 */
export function constructIranShahrQanat(save: IranShahrSaveData): IranShahrMonumentBuildResult {
  const spec = getIranShahrMonumentById(QANAT_MONUMENT_ID);
  const cost = spec?.baseCost ?? { gold: 90, energy: 30, stone: 150 };
  return buildIranShahrMonumentInSave(save, QANAT_MONUMENT_ID, cost);
}

/**
 * پیشروی یک تیک سطح آبخوان کاریز بر اساس نرخ برداشت/تغذیه و هم‌افزایی با شوشتر.
 */
export function advanceQanatAquiferTick(
  operational: QanatOperationalState,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): QanatOperationalState {
  const safeMode = isQanatExtractionMode(operational?.extractionMode)
    ? operational.extractionMode
    : 'sustainable';
  const constructed = isQanatConstructed(save);
  if (!constructed) {
    return {
      extractionMode: safeMode,
      aquiferLevelPercent: Math.round(clampFinite(Number(operational?.aquiferLevelPercent), 0, 100, 85)),
    };
  }

  const preset = QANAT_EXTRACTION_PRESETS[safeMode];
  const hasSynergy = Boolean(
    save?.unlockedMonuments?.[SHUSHTAR_MONUMENT_ID] && save?.unlockedMonuments?.[QANAT_MONUMENT_ID],
  );
  const delta = preset.aquiferDeltaPerTick + (hasSynergy ? 3 : 0);
  const currentLevel = clampFinite(Number(operational?.aquiferLevelPercent), 0, 100, 85);
  const nextLevel = Math.round(clampFinite(currentLevel + delta, 0, 100, 85));

  return {
    extractionMode: preset.id,
    aquiferLevelPercent: nextLevel,
  };
}
