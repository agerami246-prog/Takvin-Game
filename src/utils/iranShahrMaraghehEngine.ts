/**
 * @file iranShahrMaraghehEngine.ts
 * @description Pure deterministic engine for Maragheh Observatory
 * (Iran-Shahr Planet, Roadmap 3, Phase 12 — [جشنواره]).
 * Features:
 * - Atomic construction with registry cost (gold: 250, energy: 150, stone: 300).
 * - 3-state tactical observation dilemma:
 *   1) 'zij_ilkhani' (زیج ایلخانی — متعادل): +50% tech speed, -20% tech cost, +15% wisdom, +2% drift/tick.
 *   2) 'deep_cosmos_scan' (رصد ژرف کیهانی): +70% tech speed, -28% tech cost, +25% wisdom, +6% drift/tick.
 *   3) 'celestial_calendar' (تقویم دقیق فصلی): +38% tech speed, -15% tech cost, +12% wisdom, +6 morale, 0% drift/tick.
 * - Astrolabe drift calibration management (0-100%, warning at >=65%, efficiency floor >=0.6 to prevent soft-locks).
 * - True synergies:
 *   - Pasargadae + Maragheh (hasGardenObservatorySynergy): +12% tech speed bonus & halved drift rate.
 *   - Shushtar + Pasargadae + Maragheh (hasStarlightTriadSynergy): +10% wisdom bonus & 25% star era threshold discount.
 * - Zero-allocation hot paths, offline-first localStorage, and 100% schemaVersion: 2 backward-compatible.
 */

import { getIranShahrMonumentById } from './iranplanetRegistry';
import {
  buildIranShahrMonumentInSave,
  IRANSHAHR_STATE_CHANGE_EVENT,
  resolveIranShahrScopedStorageKey,
  type IranShahrMonumentBuildResult,
  type IranShahrSaveData,
} from './iranShahrSaveEngine';
import { PASARGADAE_MONUMENT_ID } from './iranShahrPasargadaeEngine';
import { SHUSHTAR_MONUMENT_ID } from './iranShahrShushtarEngine';

export const MARAGHEH_MONUMENT_ID = 'maragheh_observatory' as const;
export const MARAGHEH_STORAGE_KEY = 'takvin_iranshahr_maragheh_op_v1';
export const MARAGHEH_MIN_EFFICIENCY_FLOOR = 0.6;
export const MARAGHEH_DRIFT_WARNING_THRESHOLD_PERCENT = 65;

export type MaraghehObservationMode = 'zij_ilkhani' | 'deep_cosmos_scan' | 'celestial_calendar';

export interface MaraghehObservationPreset {
  readonly id: MaraghehObservationMode;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly techSpeedBonusRatio: number;
  readonly techCostDiscountRatio: number;
  readonly wisdomProductionBonusRatio: number;
  readonly moraleBonus: number;
  readonly astrolabeDriftRatePerTick: number;
}

export interface MaraghehOperationalState {
  observationMode: MaraghehObservationMode;
  astrolabeDriftPercent: number; // 0 تا 100، پیش‌فرض 0
}

export interface MaraghehSnapshot {
  isConstructed: boolean;
  observationMode: MaraghehObservationMode;
  astrolabeDriftPercent: number;
  needsCalibration: boolean;
  efficiencyFactor: number; // 0.6 تا 1.0
  starEraPathUnlocked: boolean; // همواره true پس از احداث
  hasGardenObservatorySynergy: boolean; // پاسارگاد + مراغه (+۱۲٪ شتاب فناوری و نصف شدن نرخ انحراف)
  hasStarlightTriadSynergy: boolean; // شوشتر + پاسارگاد + مراغه (+۱۰٪ تولید خرد و ۲۵٪ کاهش آستانه عصر ستارگان)
  techSpeedBonusRatio: number;
  techSpeedBonusPercent: number;
  techCostDiscountRatio: number;
  techCostDiscountPercent: number;
  wisdomProductionBonusRatio: number;
  wisdomProductionBonusPercent: number;
  moraleBonus: number;
  driftRatePerTick: number;
}

export const MARAGHEH_OBSERVATION_PRESETS: Readonly<Record<MaraghehObservationMode, MaraghehObservationPreset>> = {
  zij_ilkhani: {
    id: 'zij_ilkhani',
    titleFa: 'زیج ایلخانی',
    subtitleFa: 'جدول‌های دقیق نجومی خواجه نصیر، تعادل در پژوهش و کشف افلاک',
    techSpeedBonusRatio: 0.50,
    techCostDiscountRatio: 0.20,
    wisdomProductionBonusRatio: 0.15,
    moraleBonus: 0,
    astrolabeDriftRatePerTick: 2,
  },
  deep_cosmos_scan: {
    id: 'deep_cosmos_scan',
    titleFa: 'رصد ژرف کیهانی',
    subtitleFa: 'پویش ژرف اعماق کیهان، شتاب حداکثری پژوهش با انحراف سریع‌تر اسطرلاب',
    techSpeedBonusRatio: 0.70,
    techCostDiscountRatio: 0.28,
    wisdomProductionBonusRatio: 0.25,
    moraleBonus: 0,
    astrolabeDriftRatePerTick: 6,
  },
  celestial_calendar: {
    id: 'celestial_calendar',
    titleFa: 'تقویم دقیق فصلی',
    subtitleFa: 'گاه‌شماری بی‌نقص خورشیدی، ثبات کالیبراسیون و شادکامی مردمان',
    techSpeedBonusRatio: 0.38,
    techCostDiscountRatio: 0.15,
    wisdomProductionBonusRatio: 0.12,
    moraleBonus: 6,
    astrolabeDriftRatePerTick: 0,
  },
};

export const MARAGHEH_DEFAULT_OPERATIONAL_STATE: Readonly<MaraghehOperationalState> = {
  observationMode: 'zij_ilkhani',
  astrolabeDriftPercent: 0,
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

export function isMaraghehObservationMode(value: unknown): value is MaraghehObservationMode {
  return value === 'zij_ilkhani' || value === 'deep_cosmos_scan' || value === 'celestial_calendar';
}

export function isMaraghehConstructed(save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null): boolean {
  return Boolean(save?.unlockedMonuments?.[MARAGHEH_MONUMENT_ID]);
}

export function getMaraghehStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(MARAGHEH_STORAGE_KEY, saveId);
}

export function sanitizeMaraghehOperationalState(raw: unknown): MaraghehOperationalState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...MARAGHEH_DEFAULT_OPERATIONAL_STATE };
  }
  const parsed = raw as Partial<MaraghehOperationalState>;
  return {
    observationMode: isMaraghehObservationMode(parsed.observationMode)
      ? parsed.observationMode
      : 'zij_ilkhani',
    astrolabeDriftPercent: Math.round(
      clampFinite(Number(parsed.astrolabeDriftPercent), 0, 100, 0),
    ),
  };
}

export function loadMaraghehOperationalState(
  saveId?: string | null,
): MaraghehOperationalState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(getMaraghehStorageKey(saveId));
      if (raw) {
        return sanitizeMaraghehOperationalState(JSON.parse(raw));
      }
    }
  } catch {
    // fallback to safe default
  }
  return { ...MARAGHEH_DEFAULT_OPERATIONAL_STATE };
}

export function saveMaraghehOperationalState(
  state: MaraghehOperationalState,
  saveId?: string | null,
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const clean = sanitizeMaraghehOperationalState(state);
      window.localStorage.setItem(getMaraghehStorageKey(saveId), JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT, { detail: clean }));
    }
  } catch {
    // ignore storage write errors
  }
}

/**
 * کالیبراسیون و هم‌ترازی حلقه‌های اسطرلاب رصدخانه مراغه (بازگرداندن انحراف به صفر درصد).
 */
export function calibrateMaraghehAstrolabe(
  operational: MaraghehOperationalState,
): MaraghehOperationalState {
  return {
    observationMode: isMaraghehObservationMode(operational?.observationMode)
      ? operational.observationMode
      : 'zij_ilkhani',
    astrolabeDriftPercent: 0,
  };
}

/**
 * Zero-allocation mutator for hot paths (writes directly into a pre-allocated snapshot object).
 */
export function computeMaraghehSnapshotInto(
  out: MaraghehSnapshot,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: MaraghehOperationalState = MARAGHEH_DEFAULT_OPERATIONAL_STATE,
): MaraghehSnapshot {
  const constructed = isMaraghehConstructed(save);
  const mode: MaraghehObservationMode = isMaraghehObservationMode(operational.observationMode)
    ? operational.observationMode
    : 'zij_ilkhani';
  const drift = Math.round(clampFinite(operational.astrolabeDriftPercent, 0, 100, 0));

  out.isConstructed = constructed;
  out.observationMode = mode;
  out.astrolabeDriftPercent = constructed ? drift : 0;

  if (!constructed) {
    out.needsCalibration = false;
    out.efficiencyFactor = 0;
    out.starEraPathUnlocked = false;
    out.hasGardenObservatorySynergy = false;
    out.hasStarlightTriadSynergy = false;
    out.techSpeedBonusRatio = 0;
    out.techSpeedBonusPercent = 0;
    out.techCostDiscountRatio = 0;
    out.techCostDiscountPercent = 0;
    out.wisdomProductionBonusRatio = 0;
    out.wisdomProductionBonusPercent = 0;
    out.moraleBonus = 0;
    out.driftRatePerTick = 0;
    return out;
  }

  const preset = MARAGHEH_OBSERVATION_PRESETS[mode];
  const needsCalibration = drift >= MARAGHEH_DRIFT_WARNING_THRESHOLD_PERCENT;

  // ضریب بازدهی با افزایش انحراف اسطرلاب کاهش می‌یابد اما هرگز از ۰.۶ کمتر نمی‌شود (جلوگیری از Soft-Lock)
  const efficiencyFactor = Number(
    Math.max(
      MARAGHEH_MIN_EFFICIENCY_FLOOR,
      Math.min(1.0, 1.0 - 0.4 * (drift / 100)),
    ).toFixed(3),
  );

  // هم‌افزایی باغ پاسارگاد و رصدخانه مراغه
  const hasGardenObservatorySynergy = Boolean(
    save?.unlockedMonuments?.[PASARGADAE_MONUMENT_ID] &&
      save?.unlockedMonuments?.[MARAGHEH_MONUMENT_ID],
  );

  // هم‌افزایی سه‌گانه ستاره‌باران (شوشتر + پاسارگاد + مراغه)
  const hasStarlightTriadSynergy = Boolean(
    save?.unlockedMonuments?.[SHUSHTAR_MONUMENT_ID] &&
      save?.unlockedMonuments?.[PASARGADAE_MONUMENT_ID] &&
      save?.unlockedMonuments?.[MARAGHEH_MONUMENT_ID],
  );

  // شتاب فناوری: ضریب حالت ضربدر بازدهی + ۱۲٪ در صورت هم‌افزایی باغ پاسارگاد
  const baseTechSpeed = preset.techSpeedBonusRatio * efficiencyFactor;
  const synergyTechSpeed = hasGardenObservatorySynergy ? 0.12 : 0;
  const totalTechSpeed = Number((baseTechSpeed + synergyTechSpeed).toFixed(3));

  // تخفیف هزینه فناوری
  const techCostDiscount = Number((preset.techCostDiscountRatio * efficiencyFactor).toFixed(3));

  // پاداش تولید خرد: ضریب حالت ضربدر بازدهی + ۱۰٪ در صورت هم‌افزایی سه‌گانه
  const baseWisdomRatio = preset.wisdomProductionBonusRatio * efficiencyFactor;
  const synergyWisdomRatio = hasStarlightTriadSynergy ? 0.10 : 0;
  const totalWisdomRatio = Number((baseWisdomRatio + synergyWisdomRatio).toFixed(3));

  // پاداش روحیه (فقط در حالت تقویم فصلی)
  const moraleBonus = Math.round(preset.moraleBonus * efficiencyFactor);

  // نرخ انحراف در هر تیک (با هم‌افزایی باغ پاسارگاد نصف می‌شود)
  const baseDriftRate = preset.astrolabeDriftRatePerTick;
  const driftRatePerTick = hasGardenObservatorySynergy
    ? Math.floor(baseDriftRate / 2)
    : baseDriftRate;

  out.needsCalibration = needsCalibration;
  out.efficiencyFactor = efficiencyFactor;
  out.starEraPathUnlocked = true; // پس از احداث همواره باز است
  out.hasGardenObservatorySynergy = hasGardenObservatorySynergy;
  out.hasStarlightTriadSynergy = hasStarlightTriadSynergy;
  out.techSpeedBonusRatio = totalTechSpeed;
  out.techSpeedBonusPercent = Math.round(totalTechSpeed * 100);
  out.techCostDiscountRatio = techCostDiscount;
  out.techCostDiscountPercent = Math.round(techCostDiscount * 100);
  out.wisdomProductionBonusRatio = totalWisdomRatio;
  out.wisdomProductionBonusPercent = Math.round(totalWisdomRatio * 100);
  out.moraleBonus = moraleBonus;
  out.driftRatePerTick = driftRatePerTick;

  return out;
}

export function computeMaraghehSnapshot(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: MaraghehOperationalState = MARAGHEH_DEFAULT_OPERATIONAL_STATE,
): MaraghehSnapshot {
  const out: MaraghehSnapshot = {
    isConstructed: false,
    observationMode: 'zij_ilkhani',
    astrolabeDriftPercent: 0,
    needsCalibration: false,
    efficiencyFactor: 0,
    starEraPathUnlocked: false,
    hasGardenObservatorySynergy: false,
    hasStarlightTriadSynergy: false,
    techSpeedBonusRatio: 0,
    techSpeedBonusPercent: 0,
    techCostDiscountRatio: 0,
    techCostDiscountPercent: 0,
    wisdomProductionBonusRatio: 0,
    wisdomProductionBonusPercent: 0,
    moraleBonus: 0,
    driftRatePerTick: 0,
  };
  return computeMaraghehSnapshotInto(out, save, operational);
}

/**
 * اعمال شتاب درخت فناوری رصدخانه مراغه بر نرخ پایه پژوهش.
 */
export function applyMaraghehTechSpeedBonus(
  baseResearchRate: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: MaraghehOperationalState = MARAGHEH_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseResearchRate, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isMaraghehConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeMaraghehSnapshot(save, operational);
  const factor = 1 + snapshot.techSpeedBonusRatio;
  return Number((safeBase * factor).toFixed(3));
}

/**
 * اعمال تخفیف هزینه خرد/پژوهش فناوری با حفظ حداقل مقدار ۱ برای هزینه‌های مثبت و ایمنی کامل در برابر NaN.
 */
export function applyMaraghehTechCostDiscount(
  baseWisdomCost: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: MaraghehOperationalState = MARAGHEH_DEFAULT_OPERATIONAL_STATE,
): number {
  if (!Number.isFinite(baseWisdomCost)) {
    return 1;
  }
  const safeBase = Math.floor(baseWisdomCost);
  if (safeBase <= 0) {
    return 0;
  }
  if (!isMaraghehConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeMaraghehSnapshot(save, operational);
  const discounted = Math.round(safeBase * (1 - snapshot.techCostDiscountRatio));
  return Math.max(1, discounted);
}

/**
 * کاهش آستانه خرد مورد نیاز برای ورود به عصر ستارگان / ساخت سفینه فضایی پس از ساخت رصدخانه مراغه.
 * (کاهش استاندارد با بازدهی رصدخانه و در صورت هم‌افزایی سه‌گانه، کاهش ۲۵٪ قطعی).
 */
export function applyMaraghehStarEraThreshold(
  baseRequiredWisdom: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: MaraghehOperationalState = MARAGHEH_DEFAULT_OPERATIONAL_STATE,
): number {
  if (!Number.isFinite(baseRequiredWisdom)) {
    return 1;
  }
  const safeBase = Math.max(1, Math.floor(baseRequiredWisdom));
  if (!isMaraghehConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeMaraghehSnapshot(save, operational);
  const discountFactor = snapshot.hasStarlightTriadSynergy
    ? 0.75
    : Number((1 - 0.15 * snapshot.efficiencyFactor).toFixed(3));
  return Math.max(1, Math.round(safeBase * discountFactor));
}

/**
 * اعمال پاداش رضایت شهروندان ناشی از تقویم خورشیدی دقیق رصدخانه مراغه بر شاخص روحیه پایه (سقف ۱۰۰).
 */
export function applyMaraghehMoraleBonus(
  baseMoralePct: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: MaraghehOperationalState = MARAGHEH_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = Math.max(0, Math.min(100, Math.round(clampFinite(baseMoralePct, 0, 100, 75))));
  if (!isMaraghehConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeMaraghehSnapshot(save, operational);
  return Math.min(100, safeBase + snapshot.moraleBonus);
}

/**
 * پیشروی یک تیک انحراف کالیبراسیون اسطرلاب رصدخانه مراغه.
 */
export function advanceMaraghehDriftTick(
  operational: MaraghehOperationalState,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): MaraghehOperationalState {
  const safeMode = isMaraghehObservationMode(operational?.observationMode)
    ? operational.observationMode
    : 'zij_ilkhani';
  const constructed = isMaraghehConstructed(save);
  if (!constructed) {
    return {
      observationMode: safeMode,
      astrolabeDriftPercent: Math.round(clampFinite(Number(operational?.astrolabeDriftPercent), 0, 100, 0)),
    };
  }

  const preset = MARAGHEH_OBSERVATION_PRESETS[safeMode];
  const hasGardenObservatorySynergy = Boolean(
    save?.unlockedMonuments?.[PASARGADAE_MONUMENT_ID] &&
      save?.unlockedMonuments?.[MARAGHEH_MONUMENT_ID],
  );

  const driftDelta = hasGardenObservatorySynergy
    ? Math.floor(preset.astrolabeDriftRatePerTick / 2)
    : preset.astrolabeDriftRatePerTick;

  const currentDrift = clampFinite(Number(operational?.astrolabeDriftPercent), 0, 100, 0);
  const nextDrift = Math.round(clampFinite(currentDrift + driftDelta, 0, 100, 0));

  return {
    observationMode: preset.id,
    astrolabeDriftPercent: nextDrift,
  };
}

/**
 * احداث اتمیک رصدخانه مراغه در فایل ذخیره ایران‌شهر با کسر واقعی طلا، انرژی و سنگ.
 */
export function constructMaraghehObservatory(save: IranShahrSaveData): IranShahrMonumentBuildResult {
  const spec = getIranShahrMonumentById(MARAGHEH_MONUMENT_ID);
  const cost = spec?.baseCost ?? { gold: 250, energy: 150, stone: 300 };
  return buildIranShahrMonumentInSave(save, MARAGHEH_MONUMENT_ID, cost);
}
