/**
 * @file iranShahrShushtarEngine.ts
 * @description Pure deterministic hydrology, auto-irrigation, and population-cap engine
 * for Shushtar Historical Hydraulic System (Roadmap 3, Phase 7 — [جشنواره]).
 * Zero-allocation helpers, offline-first, and 100% compatible with schemaVersion: 2.
 */

import { getIranShahrMonumentById } from './iranplanetRegistry';
import {
  buildIranShahrMonumentInSave,
  IRANSHAHR_STATE_CHANGE_EVENT,
  resolveIranShahrScopedStorageKey,
  type IranShahrMonumentBuildResult,
  type IranShahrSaveData,
} from './iranShahrSaveEngine';

export const SHUSHTAR_MONUMENT_ID = 'shushtar_watermills' as const;
export const SHUSHTAR_POPULATION_CAP_BONUS_RATIO = 0.35;
export const SHUSHTAR_BASE_IRRIGATION_RADIUS = 180;
export const SHUSHTAR_SLUICE_STORAGE_KEY = 'takvin_iranshahr_shushtar_sluice_v1';

export type ShushtarSluiceMode = 'balanced' | 'irrigation_surge' | 'mill_overdrive';

export interface ShushtarSluicePreset {
  readonly id: ShushtarSluiceMode;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly populationCapBonusRatio: number;
  readonly irrigationRadiusMultiplier: number;
  readonly energyEfficiencyBonusRatio: number;
  readonly passiveGoldPerTick: number;
  readonly siltAccumulationPerTick: number;
}

export interface ShushtarOperationalState {
  sluiceMode: ShushtarSluiceMode;
  siltLevelPercent: number; // 0 (تمیز) تا 100 (گرفتگی کامل کانال)
}

export interface ShushtarHydrologySnapshot {
  isConstructed: boolean;
  sluiceMode: ShushtarSluiceMode;
  siltLevelPercent: number;
  efficiencyFactor: number; // 0.55 تا 1.0 بر اساس پاکیزگی کانال‌ها
  populationCapMultiplier: number; // 1.0 (نساخته) تا 1.35 (ساخته‌شده)
  populationCapBonusPercent: number;
  irrigationRadius: number;
  autoIrrigationFertilityBonus: number;
  energyEfficiencyBonusPercent: number;
  passiveGoldPerTick: number;
  needsDesilting: boolean;
}

export const SHUSHTAR_SLUICE_PRESETS: Readonly<Record<ShushtarSluiceMode, ShushtarSluicePreset>> = {
  balanced: {
    id: 'balanced',
    titleFa: 'جریان متعادل',
    subtitleFa: 'توازن میان آبیاری دشت‌ها، سقف جمعیت (+۳۵٪) و پاکیزگی کانال‌ها',
    populationCapBonusRatio: 0.35,
    irrigationRadiusMultiplier: 1.0,
    energyEfficiencyBonusRatio: 0.18,
    passiveGoldPerTick: 6,
    siltAccumulationPerTick: 2,
  },
  irrigation_surge: {
    id: 'irrigation_surge',
    titleFa: 'آبیاری حداکثری دشت‌ها',
    subtitleFa: 'گسترش شعاع آبیاری و جهش تولید انرژی؛ نیازمند لایروبی زودتر کانال‌ها',
    populationCapBonusRatio: 0.38,
    irrigationRadiusMultiplier: 1.35,
    energyEfficiencyBonusRatio: 0.28,
    passiveGoldPerTick: 3,
    siltAccumulationPerTick: 6,
  },
  mill_overdrive: {
    id: 'mill_overdrive',
    titleFa: 'چرخ‌آسیاب پرقدرت',
    subtitleFa: 'تمرکز فشار آب روی آسیاب‌ها برای درآمد سکه بیشتر و شعاع آبیاری محدودتر',
    populationCapBonusRatio: 0.3,
    irrigationRadiusMultiplier: 0.78,
    energyEfficiencyBonusRatio: 0.12,
    passiveGoldPerTick: 14,
    siltAccumulationPerTick: 4,
  },
};

export const SHUSHTAR_DEFAULT_OPERATIONAL_STATE: Readonly<ShushtarOperationalState> = {
  sluiceMode: 'balanced',
  siltLevelPercent: 0,
};

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function isShushtarSluiceMode(value: unknown): value is ShushtarSluiceMode {
  return value === 'balanced' || value === 'irrigation_surge' || value === 'mill_overdrive';
}

export function isShushtarConstructed(save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null): boolean {
  return Boolean(save?.unlockedMonuments?.[SHUSHTAR_MONUMENT_ID]);
}

export function getShushtarStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(SHUSHTAR_SLUICE_STORAGE_KEY, saveId);
}

export function sanitizeShushtarOperationalState(raw: unknown): ShushtarOperationalState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...SHUSHTAR_DEFAULT_OPERATIONAL_STATE };
  }
  const parsed = raw as Partial<ShushtarOperationalState>;
  return {
    sluiceMode: isShushtarSluiceMode(parsed.sluiceMode) ? parsed.sluiceMode : 'balanced',
    siltLevelPercent: Math.round(clampFinite(Number(parsed.siltLevelPercent), 0, 100, 0)),
  };
}

export function loadShushtarOperationalState(saveId?: string | null): ShushtarOperationalState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(getShushtarStorageKey(saveId));
      if (raw) {
        return sanitizeShushtarOperationalState(JSON.parse(raw));
      }
    }
  } catch {
    // fallback to safe default
  }
  return { ...SHUSHTAR_DEFAULT_OPERATIONAL_STATE };
}

export function saveShushtarOperationalState(
  state: ShushtarOperationalState,
  saveId?: string | null,
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const clean = sanitizeShushtarOperationalState(state);
      window.localStorage.setItem(getShushtarStorageKey(saveId), JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT, { detail: clean }));
    }
  } catch {
    // ignore storage write errors
  }
}

/**
 * Zero-allocation mutator for hot paths (writes directly into a pre-allocated snapshot object).
 */
export function computeShushtarHydrologySnapshotInto(
  out: ShushtarHydrologySnapshot,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: ShushtarOperationalState = SHUSHTAR_DEFAULT_OPERATIONAL_STATE,
): ShushtarHydrologySnapshot {
  const constructed = isShushtarConstructed(save);
  const mode: ShushtarSluiceMode = isShushtarSluiceMode(operational.sluiceMode)
    ? operational.sluiceMode
    : 'balanced';
  const silt = Math.round(clampFinite(operational.siltLevelPercent, 0, 100, 0));

  out.isConstructed = constructed;
  out.sluiceMode = mode;
  out.siltLevelPercent = constructed ? silt : 0;

  if (!constructed) {
    out.efficiencyFactor = 0;
    out.populationCapMultiplier = 1;
    out.populationCapBonusPercent = 0;
    out.irrigationRadius = 0;
    out.autoIrrigationFertilityBonus = 0;
    out.energyEfficiencyBonusPercent = 0;
    out.passiveGoldPerTick = 0;
    out.needsDesilting = false;
    return out;
  }

  const preset = SHUSHTAR_SLUICE_PRESETS[mode];
  // حتی در ۱۰۰٪ رسوب، کانال‌ها کاملاً از کار نمی‌افتند (جلوگیری از Soft-Lock)
  const efficiencyFactor = Number((1 - (silt / 100) * 0.45).toFixed(3));
  const effectivePopBonus = preset.populationCapBonusRatio * efficiencyFactor;

  out.efficiencyFactor = efficiencyFactor;
  out.populationCapMultiplier = Number((1 + effectivePopBonus).toFixed(4));
  out.populationCapBonusPercent = Math.round(effectivePopBonus * 100);
  out.irrigationRadius = Math.round(
    SHUSHTAR_BASE_IRRIGATION_RADIUS * preset.irrigationRadiusMultiplier * efficiencyFactor,
  );
  out.autoIrrigationFertilityBonus = Number((0.35 * efficiencyFactor).toFixed(3));
  out.energyEfficiencyBonusPercent = Math.round(
    preset.energyEfficiencyBonusRatio * efficiencyFactor * 100,
  );
  out.passiveGoldPerTick = Math.max(1, Math.round(preset.passiveGoldPerTick * efficiencyFactor));
  out.needsDesilting = silt >= 65;
  return out;
}

export function computeShushtarHydrologySnapshot(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: ShushtarOperationalState = SHUSHTAR_DEFAULT_OPERATIONAL_STATE,
): ShushtarHydrologySnapshot {
  const out: ShushtarHydrologySnapshot = {
    isConstructed: false,
    sluiceMode: 'balanced',
    siltLevelPercent: 0,
    efficiencyFactor: 0,
    populationCapMultiplier: 1,
    populationCapBonusPercent: 0,
    irrigationRadius: 0,
    autoIrrigationFertilityBonus: 0,
    energyEfficiencyBonusPercent: 0,
    passiveGoldPerTick: 0,
    needsDesilting: false,
  };
  return computeShushtarHydrologySnapshotInto(out, save, operational);
}

/**
 * اعمال مستقیم ضریب +۳۵٪ (یا ضریب فعال دریچه) روی سقف جمعیت سیاره بدون شکستن مقادیر نامعتبر.
 */
export function applyShushtarPopulationCap(
  baseCapacity: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: ShushtarOperationalState = SHUSHTAR_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = Math.max(0, Math.floor(clampFinite(baseCapacity, 0, Number.MAX_SAFE_INTEGER, 0)));
  if (safeBase === 0 || !isShushtarConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeShushtarHydrologySnapshot(save, operational);
  return Math.max(safeBase, Math.round(safeBase * snapshot.populationCapMultiplier));
}

/**
 * محاسبه ضریب آبیاری خودکار (۰ تا ۱) برای هر نقطه (x, z) پیرامون سازه‌های آبی شوشتر.
 */
export function computeShushtarAutoIrrigationFactor(
  pointX: number,
  pointZ: number,
  shushtarX: number,
  shushtarZ: number,
  snapshot: Pick<ShushtarHydrologySnapshot, 'isConstructed' | 'irrigationRadius' | 'efficiencyFactor'>,
): number {
  if (!snapshot.isConstructed || snapshot.irrigationRadius <= 0) return 0;
  if (
    !Number.isFinite(pointX) ||
    !Number.isFinite(pointZ) ||
    !Number.isFinite(shushtarX) ||
    !Number.isFinite(shushtarZ)
  ) {
    return 0;
  }
  const dx = pointX - shushtarX;
  const dz = pointZ - shushtarZ;
  const distSq = dx * dx + dz * dz;
  const maxR = snapshot.irrigationRadius;
  if (distSq >= maxR * maxR) return 0;
  const dist = Math.sqrt(distSq);
  const falloff = 1 - dist / maxR;
  return Number(Math.max(0, Math.min(1, falloff * snapshot.efficiencyFactor)).toFixed(3));
}

/**
 * احداث اتمیک سازه‌های آبی شوشتر با بررسی موجودی خزانه و حفظ schemaVersion: 2.
 */
export function constructShushtarWatermills(save: IranShahrSaveData): IranShahrMonumentBuildResult {
  const spec = getIranShahrMonumentById(SHUSHTAR_MONUMENT_ID);
  const cost = spec?.baseCost ?? { gold: 120, energy: 50, stone: 200 };
  return buildIranShahrMonumentInSave(save, SHUSHTAR_MONUMENT_ID, cost);
}

/**
 * پیشروی یک تیک رسوب‌گیری کانال‌ها بر اساس حالت دریچه.
 */
export function advanceShushtarSiltTick(
  operational: ShushtarOperationalState,
  isConstructed: boolean,
): ShushtarOperationalState {
  const safeMode = isShushtarSluiceMode(operational?.sluiceMode)
    ? operational.sluiceMode
    : 'balanced';
  if (!isConstructed) {
    return { sluiceMode: safeMode, siltLevelPercent: 0 };
  }
  const preset = SHUSHTAR_SLUICE_PRESETS[safeMode];
  const baseSilt = clampFinite(Number(operational?.siltLevelPercent), 0, 100, 0);
  const nextSilt = Math.round(
    clampFinite(baseSilt + preset.siltAccumulationPerTick, 0, 100, 0),
  );
  return {
    sluiceMode: preset.id,
    siltLevelPercent: nextSilt,
  };
}

/**
 * لایروبی کانال‌های شوشتر برای بازگرداندن بازدهی به ۱۰۰٪.
 */
export function clearShushtarCanalSilt(
  operational: ShushtarOperationalState,
): ShushtarOperationalState {
  return {
    sluiceMode: isShushtarSluiceMode(operational.sluiceMode) ? operational.sluiceMode : 'balanced',
    siltLevelPercent: 0,
  };
}

