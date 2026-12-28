/**
 * @file iranShahrIcehouseEngine.ts
 * @description Pure deterministic engine for Ancient Mud-brick Icehouses (یخچال‌های خشتی باستانی)
 * (Iran-Shahr Planet, Roadmap 3, Phase 11 — [جشنواره]).
 * Features zero-allocation hot paths, 3-mode tactical storage steering,
 * plaster wear mechanics with soft-lock prevention (floor 0.6), 100% winter famine immunity,
 * food spoilage preservation, Qanat synergy (Phase 8), Desert Climate Triad synergy (Qanat + Windcatchers + Icehouse),
 * and schemaVersion: 2 compatibility.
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
import { WINDCATCHERS_MONUMENT_ID } from './iranShahrWindcatchersEngine';

export const ICEHOUSE_MONUMENT_ID = 'traditional_icehouse' as const;
export const ICEHOUSE_STORAGE_KEY = 'takvin_iranshahr_icehouse_op_v1';
export const ICEHOUSE_MIN_EFFICIENCY_FLOOR = 0.6;
export const ICEHOUSE_PLASTER_MAINTENANCE_THRESHOLD = 65;
export const ICEHOUSE_MAX_FOOD_SPOILAGE_REDUCTION_CAP = 0.6;

export type IcehouseStorageMode =
  | 'balanced_preserve'
  | 'summer_harvest_max'
  | 'winter_emergency_vault';

export interface IcehouseStoragePreset {
  readonly id: IcehouseStorageMode;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly winterFamineImmune: boolean;
  readonly foodSpoilageReductionRatio: number;
  readonly winterReserveShieldRatio: number;
  readonly winterMoraleBonus: number;
  readonly plasterWearPerTick: number;
}

export interface IcehouseOperationalState {
  storageMode: IcehouseStorageMode;
  iceReservePercent: number; // 0 تا 100، پیش‌فرض 85
  plasterWearPercent: number; // 0 تا 100، پیش‌فرض 0
}

export interface IcehouseSnapshot {
  isConstructed: boolean;
  storageMode: IcehouseStorageMode;
  iceReservePercent: number;
  plasterWearPercent: number;
  needsPlasterMaintenance: boolean;
  efficiencyFactor: number; // 0.6 (در فرسایش ۱۰۰٪) تا 1.0 (در اندود تازه)
  winterFamineImmune: boolean; // همواره true پس از احداث
  foodSpoilageReductionRatio: number;
  foodSpoilageReductionPercent: number;
  winterReserveShieldRatio: number;
  winterReserveShieldPercent: number;
  winterMoraleBonus: number;
  plasterWearPerTick: number;
  hasQanatIceSynergy: boolean; // هم‌افزایی قنات + یخچال
  hasDesertClimateTriadSynergy: boolean; // مثلث اقلیم کویر: قنات + بادگیر + یخچال
}

export const ICEHOUSE_STORAGE_PRESETS: Readonly<Record<IcehouseStorageMode, IcehouseStoragePreset>> = {
  balanced_preserve: {
    id: 'balanced_preserve',
    titleFa: 'ذخیره‌سازی متعادل',
    subtitleFa: 'تعادل در انجماد و ماندگاری، مصونیت کامل قحطی، ۲۵٪ کاهش فساد و فرسایش اندک ساروج',
    winterFamineImmune: true,
    foodSpoilageReductionRatio: 0.25,
    winterReserveShieldRatio: 0.12,
    winterMoraleBonus: 3,
    plasterWearPerTick: 2,
  },
  summer_harvest_max: {
    id: 'summer_harvest_max',
    titleFa: 'انباشت حداکثری تابستانی',
    subtitleFa: 'حداکثر عایق‌بندی و انجماد خوراک، ۴۰٪ کاهش فساد، رضایت بالا با استهلاک سریع‌تر اندود',
    winterFamineImmune: true,
    foodSpoilageReductionRatio: 0.40,
    winterReserveShieldRatio: 0.16,
    winterMoraleBonus: 6,
    plasterWearPerTick: 6,
  },
  winter_emergency_vault: {
    id: 'winter_emergency_vault',
    titleFa: 'انبار اضطراری زمستان',
    subtitleFa: 'گشایش مخازن در سرمای سخت، ۲۶٪ سپر ذخیره و کاهش افت انرژی، ۱۸٪ کاهش فساد',
    winterFamineImmune: true,
    foodSpoilageReductionRatio: 0.18,
    winterReserveShieldRatio: 0.26,
    winterMoraleBonus: 5,
    plasterWearPerTick: 1,
  },
};

export const ICEHOUSE_DEFAULT_OPERATIONAL_STATE: Readonly<IcehouseOperationalState> = {
  storageMode: 'balanced_preserve',
  iceReservePercent: 85,
  plasterWearPercent: 0,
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

export function isIcehouseStorageMode(value: unknown): value is IcehouseStorageMode {
  return (
    value === 'balanced_preserve' ||
    value === 'summer_harvest_max' ||
    value === 'winter_emergency_vault'
  );
}

export function isIcehouseConstructed(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): boolean {
  return Boolean(save?.unlockedMonuments?.[ICEHOUSE_MONUMENT_ID]);
}

export function getIcehouseStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(ICEHOUSE_STORAGE_KEY, saveId);
}

export function sanitizeIcehouseOperationalState(raw: unknown): IcehouseOperationalState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...ICEHOUSE_DEFAULT_OPERATIONAL_STATE };
  }
  const parsed = raw as Partial<IcehouseOperationalState>;
  return {
    storageMode: isIcehouseStorageMode(parsed.storageMode)
      ? parsed.storageMode
      : 'balanced_preserve',
    iceReservePercent: Math.round(
      clampFinite(Number(parsed.iceReservePercent), 0, 100, 85),
    ),
    plasterWearPercent: Math.round(
      clampFinite(Number(parsed.plasterWearPercent), 0, 100, 0),
    ),
  };
}

export function loadIcehouseOperationalState(
  saveId?: string | null,
): IcehouseOperationalState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(getIcehouseStorageKey(saveId));
      if (raw) {
        return sanitizeIcehouseOperationalState(JSON.parse(raw));
      }
    }
  } catch {
    // fallback to safe default
  }
  return { ...ICEHOUSE_DEFAULT_OPERATIONAL_STATE };
}

export function saveIcehouseOperationalState(
  state: IcehouseOperationalState,
  saveId?: string | null,
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const clean = sanitizeIcehouseOperationalState(state);
      window.localStorage.setItem(getIcehouseStorageKey(saveId), JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT, { detail: clean }));
    }
  } catch {
    // ignore storage write errors
  }
}

/**
 * مرمت اندود ساروج گنبد و حوضچه یخچال (صفر کردن فرسایش و احیای ذخیره یخ تا حداقل ۸۵٪).
 */
export function repairIcehousePlaster(
  operational: IcehouseOperationalState,
): IcehouseOperationalState {
  const currentIce = clampFinite(Number(operational?.iceReservePercent), 0, 100, 85);
  return {
    storageMode: isIcehouseStorageMode(operational?.storageMode)
      ? operational.storageMode
      : 'balanced_preserve',
    iceReservePercent: Math.max(85, Math.round(currentIce)),
    plasterWearPercent: 0,
  };
}

/**
 * Zero-allocation mutator for hot paths (writes directly into a pre-allocated snapshot object).
 */
export function computeIcehouseSnapshotInto(
  out: IcehouseSnapshot,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: IcehouseOperationalState = ICEHOUSE_DEFAULT_OPERATIONAL_STATE,
): IcehouseSnapshot {
  const constructed = isIcehouseConstructed(save);
  const mode: IcehouseStorageMode = isIcehouseStorageMode(operational?.storageMode)
    ? operational.storageMode
    : 'balanced_preserve';
  const ice = Math.round(clampFinite(operational?.iceReservePercent, 0, 100, 85));
  const wear = Math.round(clampFinite(operational?.plasterWearPercent, 0, 100, 0));

  out.isConstructed = constructed;
  out.storageMode = mode;
  out.iceReservePercent = constructed ? ice : 0;
  out.plasterWearPercent = constructed ? wear : 0;

  if (!constructed) {
    out.needsPlasterMaintenance = false;
    out.efficiencyFactor = 0;
    out.winterFamineImmune = false;
    out.foodSpoilageReductionRatio = 0;
    out.foodSpoilageReductionPercent = 0;
    out.winterReserveShieldRatio = 0;
    out.winterReserveShieldPercent = 0;
    out.winterMoraleBonus = 0;
    out.plasterWearPerTick = 0;
    out.hasQanatIceSynergy = false;
    out.hasDesertClimateTriadSynergy = false;
    return out;
  }

  const preset = ICEHOUSE_STORAGE_PRESETS[mode];
  const needsPlasterMaintenance = wear >= ICEHOUSE_PLASTER_MAINTENANCE_THRESHOLD;

  // بازدهی با افزایش فرسایش اندود ساروج افت می‌کند ولی هرگز از ۰.۶ کمتر نمی‌شود تا از قفل شدن بازی جلوگیری شود
  const rawEfficiency = 1.0 - 0.4 * (wear / 100);
  const efficiencyFactor = Number(
    Math.max(ICEHOUSE_MIN_EFFICIENCY_FLOOR, Math.min(1.0, rawEfficiency)).toFixed(3),
  );

  // هم‌افزایی قنات + یخچال (تأمین آب زلال و آبراهه زیرزمینی مستقیم)
  const hasQanatIceSynergy = Boolean(
    save?.unlockedMonuments?.[QANAT_MONUMENT_ID] &&
      save?.unlockedMonuments?.[ICEHOUSE_MONUMENT_ID],
  );

  // هم‌افزایی مثلث اقلیم کویر: قنات + بادگیرهای یزد + یخچال‌های خشتی
  const hasDesertClimateTriadSynergy = Boolean(
    save?.unlockedMonuments?.[QANAT_MONUMENT_ID] &&
      save?.unlockedMonuments?.[WINDCATCHERS_MONUMENT_ID] &&
      save?.unlockedMonuments?.[ICEHOUSE_MONUMENT_ID],
  );

  // کاهش فساد غذا: ضریب پایه * بازدهی + هم‌افزایی قنات (+۱۲٪، سقف منطقی کل ۶۰٪)
  const baseFoodReduction = preset.foodSpoilageReductionRatio * efficiencyFactor;
  const synergyFoodReduction = hasQanatIceSynergy ? 0.12 : 0;
  const totalFoodRatio = Number(
    Math.min(
      ICEHOUSE_MAX_FOOD_SPOILAGE_REDUCTION_CAP,
      Math.max(0, baseFoodReduction + synergyFoodReduction),
    ).toFixed(3),
  );

  // سپر ذخیره زمستانی: ضریب پایه * بازدهی + هم‌افزایی قنات (+۱۰٪)
  const baseWinterShield = preset.winterReserveShieldRatio * efficiencyFactor;
  const synergyWinterShield = hasQanatIceSynergy ? 0.10 : 0;
  const totalWinterShieldRatio = Number(
    Math.max(0, baseWinterShield + synergyWinterShield).toFixed(3),
  );

  // پاداش رضایت زمستانی پایه یخچال + ۶ امتیاز در صورت فعال بودن مثلث اقلیم کویر
  const baseMoraleBonus = Math.round(preset.winterMoraleBonus * efficiencyFactor);
  const triadMoraleBonus = hasDesertClimateTriadSynergy ? 6 : 0;
  const totalWinterMorale = baseMoraleBonus + triadMoraleBonus;

  // نرخ فرسایش اندود ساروج (در صورت مثلث اقلیم کویر نصف می‌شود)
  const basePlasterWear = preset.plasterWearPerTick;
  const effectivePlasterWear = hasDesertClimateTriadSynergy
    ? Math.max(1, Math.round(basePlasterWear / 2))
    : basePlasterWear;

  out.needsPlasterMaintenance = needsPlasterMaintenance;
  out.efficiencyFactor = efficiencyFactor;
  out.winterFamineImmune = true; // مصونیت قحطی زمستان پس از احداث همواره فعال است
  out.foodSpoilageReductionRatio = totalFoodRatio;
  out.foodSpoilageReductionPercent = Math.round(totalFoodRatio * 100);
  out.winterReserveShieldRatio = totalWinterShieldRatio;
  out.winterReserveShieldPercent = Math.round(totalWinterShieldRatio * 100);
  out.winterMoraleBonus = totalWinterMorale;
  out.plasterWearPerTick = effectivePlasterWear;
  out.hasQanatIceSynergy = hasQanatIceSynergy;
  out.hasDesertClimateTriadSynergy = hasDesertClimateTriadSynergy;

  return out;
}

export function computeIcehouseSnapshot(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: IcehouseOperationalState = ICEHOUSE_DEFAULT_OPERATIONAL_STATE,
): IcehouseSnapshot {
  const out: IcehouseSnapshot = {
    isConstructed: false,
    storageMode: 'balanced_preserve',
    iceReservePercent: 0,
    plasterWearPercent: 0,
    needsPlasterMaintenance: false,
    efficiencyFactor: 0,
    winterFamineImmune: false,
    foodSpoilageReductionRatio: 0,
    foodSpoilageReductionPercent: 0,
    winterReserveShieldRatio: 0,
    winterReserveShieldPercent: 0,
    winterMoraleBonus: 0,
    plasterWearPerTick: 0,
    hasQanatIceSynergy: false,
    hasDesertClimateTriadSynergy: false,
  };
  return computeIcehouseSnapshotInto(out, save, operational);
}

/**
 * مهار کامل جریمه قحطی زمستان؛ در صورت احداث یخچال و فصل زمستان، جریمه را به صفر می‌رساند.
 */
export function applyIcehouseWinterFamineProtection(
  baseWinterFaminePenalty: number,
  isWinter: boolean,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): number {
  const safePenalty = Math.max(0, clampFinite(baseWinterFaminePenalty, 0, Number.MAX_SAFE_INTEGER, 0));
  if (Boolean(isWinter) && isIcehouseConstructed(save)) {
    return 0;
  }
  return safePenalty;
}

/**
 * اعمال کاهش فساد غذا یا تلفات ذخایر غذایی و انرژی توسط یخچال خشتی.
 */
export function applyIcehouseFoodPreservation(
  baseSpoilageOrLoss: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: IcehouseOperationalState = ICEHOUSE_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = Math.max(0, clampFinite(baseSpoilageOrLoss, 0, Number.MAX_SAFE_INTEGER, 0));
  if (safeBase === 0 || !isIcehouseConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeIcehouseSnapshot(save, operational);
  const factor = Math.max(0, 1 - snapshot.foodSpoilageReductionRatio);
  return Number((safeBase * factor).toFixed(2));
}

/**
 * اعمال بونوس رضایت زمستانی (و تابستانی در صورت فعال بودن مثلث اقلیم کویر) روی شاخص روحیه شهروندان (سقف ۱۰۰ و ایمنی در برابر NaN).
 */
export function applyIcehouseWinterMoraleBonus(
  baseMoralePct: number,
  isWinter: boolean,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: IcehouseOperationalState = ICEHOUSE_DEFAULT_OPERATIONAL_STATE,
  isSummer?: boolean,
): number {
  const safeBase = Math.max(0, Math.min(100, Math.round(clampFinite(baseMoralePct, 0, 100, 75))));
  if (!isIcehouseConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeIcehouseSnapshot(save, operational);
  let bonus = 0;

  if (Boolean(isWinter)) {
    bonus += snapshot.winterMoraleBonus;
  } else if (Boolean(isSummer) && snapshot.hasDesertClimateTriadSynergy) {
    // مثلث اقلیم کویر در تابستان نیز +۶ رضایت نشاط‌آور از خنکای شربت‌خانه‌های سنتی می‌بخشد
    bonus += 6;
  }

  return Math.min(100, safeBase + bonus);
}

/**
 * پیشروی یک تیک فصلی فرسایش اندود ساروج و تحول ذخیره یخ.
 */
export function advanceIcehouseSeasonalTick(
  operational: IcehouseOperationalState,
  isWinter: boolean,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): IcehouseOperationalState {
  const safeMode = isIcehouseStorageMode(operational?.storageMode)
    ? operational.storageMode
    : 'balanced_preserve';
  const constructed = isIcehouseConstructed(save);
  if (!constructed) {
    return {
      storageMode: safeMode,
      iceReservePercent: Math.round(clampFinite(Number(operational?.iceReservePercent), 0, 100, 85)),
      plasterWearPercent: Math.round(clampFinite(Number(operational?.plasterWearPercent), 0, 100, 0)),
    };
  }

  const snapshot = computeIcehouseSnapshot(save, operational);
  const currentWear = clampFinite(Number(operational?.plasterWearPercent), 0, 100, 0);
  const nextWear = Math.round(clampFinite(currentWear + snapshot.plasterWearPerTick, 0, 100, 0));

  const currentIce = clampFinite(Number(operational?.iceReservePercent), 0, 100, 85);
  // در زمستان ذخیره یخ از حوضچه‌های یخ‌بندان شبانه احیا می‌شود (+۱۰٪)
  // در فصول دیگر، اندکی یخ مصرف/ذوب می‌شود (تابستان -۳٪، یا -۱٪ در صورت هم‌افزایی قنات)
  let iceDelta = 0;
  if (isWinter) {
    iceDelta = 10;
  } else {
    iceDelta = snapshot.hasQanatIceSynergy ? -1 : -3;
  }
  const nextIce = Math.round(clampFinite(currentIce + iceDelta, 0, 100, 85));

  return {
    storageMode: safeMode,
    iceReservePercent: nextIce,
    plasterWearPercent: nextWear,
  };
}

/**
 * احداث اتمیک یخچال‌های خشتی باستانی با هزینه رجیستری (gold: 110, energy: 50, stone: 140).
 */
export function constructTraditionalIcehouse(save: IranShahrSaveData): IranShahrMonumentBuildResult {
  const spec = getIranShahrMonumentById(ICEHOUSE_MONUMENT_ID);
  const cost = spec?.baseCost ?? { gold: 110, energy: 50, stone: 140 };
  return buildIranShahrMonumentInSave(save, ICEHOUSE_MONUMENT_ID, cost);
}
