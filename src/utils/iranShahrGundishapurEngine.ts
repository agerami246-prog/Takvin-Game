/**
 * @file iranShahrGundishapurEngine.ts
 * @description Pure deterministic engine for Gundishapur Academy (دانشگاه جندی‌شاپور)
 * (Iran-Shahr Planet, Roadmap 3, Phase 13 — Final phase of Wave 2: Water & Knowledge).
 * Features:
 * - Atomic construction with registry cost (gold: 280, energy: 120, stone: 250).
 * - 3-state tactical dilemma ('bimaristan_care', 'grand_symposium', 'plague_quarantine'):
 *   1) 'bimaristan_care' (بیمارستان و طبابت متعادل): +25% lifespan, -35% mortality, +14% scholar wisdom, +2%/tick supply depletion.
 *   2) 'grand_symposium' (انجمن حکیمان و ترجمه): +18% lifespan, -22% mortality, +28% scholar wisdom, +8% generational skill bonus, +6%/tick depletion.
 *   3) 'plague_quarantine' (پایش تندرستی و پیشگیری): +32% lifespan, -50% mortality, 100% seasonal illness immunity, +8% scholar wisdom, +1%/tick depletion.
 * - Herbarium & manuscript depletion management (0-100%, restock warning >= 65%, efficiency floor >= 0.6 to prevent soft-locks).
 * - True Wave 2 Synergies:
 *   - Pasargadae + Gundishapur (hasHerbalGardenSynergy): halved supply depletion rate & -10% extra mortality reduction (capped at 70% total).
 *   - Maragheh + Gundishapur (hasGrandAcademySynergy): +15% extra scholar wisdom & +8% extra lifespan.
 *   - Shushtar + Pasargadae + Maragheh + Gundishapur (hasWave2GoldenAgeSynergy): +6 permanent morale & +10% generational skill inheritance bonus.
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
import { SHUSHTAR_MONUMENT_ID } from './iranShahrShushtarEngine';
import { PASARGADAE_MONUMENT_ID } from './iranShahrPasargadaeEngine';
import { MARAGHEH_MONUMENT_ID } from './iranShahrMaraghehEngine';

export const GUNDISHAPUR_MONUMENT_ID = 'gundishapur_academy' as const;
export const GUNDISHAPUR_STORAGE_KEY = 'takvin_iranshahr_gundishapur_op_v1';
export const GUNDISHAPUR_MIN_EFFICIENCY_FLOOR = 0.6;
export const GUNDISHAPUR_RESTOCK_THRESHOLD_PERCENT = 65;
export const GUNDISHAPUR_MAX_MORTALITY_REDUCTION_CAP = 0.7;

export type GundishapurAcademyMode =
  | 'bimaristan_care'
  | 'grand_symposium'
  | 'plague_quarantine';

export interface GundishapurAcademyPreset {
  readonly id: GundishapurAcademyMode;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly lifespanBonusRatio: number;
  readonly mortalityReductionRatio: number;
  readonly scholarWisdomBonusRatio: number;
  readonly generationalSkillBonusRatio: number;
  readonly seasonalIllnessImmune: boolean;
  readonly supplyDepletionRatePerTick: number;
}

export interface GundishapurOperationalState {
  academyMode: GundishapurAcademyMode;
  herbariumDepletionPercent: number; // 0 تا 100، پیش‌فرض 0
}

export interface GundishapurSnapshot {
  isConstructed: boolean;
  academyMode: GundishapurAcademyMode;
  herbariumDepletionPercent: number;
  needsRestock: boolean;
  efficiencyFactor: number; // 0.6 تا 1.0 (هنگام ساخته‌نشدن 0)
  seasonalIllnessImmune: boolean;
  hasHerbalGardenSynergy: boolean; // پاسارگاد + جندی‌شاپور
  hasGrandAcademySynergy: boolean; // مراغه + جندی‌شاپور
  hasWave2GoldenAgeSynergy: boolean; // شوشتر + پاسارگاد + مراغه + جندی‌شاپور
  lifespanBonusRatio: number;
  lifespanBonusPercent: number;
  mortalityReductionRatio: number;
  mortalityReductionPercent: number;
  scholarWisdomBonusRatio: number;
  scholarWisdomBonusPercent: number;
  generationalSkillBonusRatio: number;
  generationalSkillBonusPercent: number;
  moraleBonus: number;
  supplyDepletionRatePerTick: number;
}

export const GUNDISHAPUR_ACADEMY_PRESETS: Readonly<
  Record<GundishapurAcademyMode, GundishapurAcademyPreset>
> = {
  bimaristan_care: {
    id: 'bimaristan_care',
    titleFa: 'بیمارستان و طبابت متعادل',
    subtitleFa: 'درمانگاه شبانه‌روزی جندی‌شاپور، تعادل پایدار میان طبابت، عمر طولانی و پرورش حکیمان',
    lifespanBonusRatio: 0.25,
    mortalityReductionRatio: 0.35,
    scholarWisdomBonusRatio: 0.14,
    generationalSkillBonusRatio: 0,
    seasonalIllnessImmune: false,
    supplyDepletionRatePerTick: 2,
  },
  grand_symposium: {
    id: 'grand_symposium',
    titleFa: 'انجمن حکیمان و ترجمه',
    subtitleFa: 'ترجمه متون پزشکی و فلسفی ملل، جهش پرورش دانشمندان و انتقال مهارت به نسل‌ها',
    lifespanBonusRatio: 0.18,
    mortalityReductionRatio: 0.22,
    scholarWisdomBonusRatio: 0.28,
    generationalSkillBonusRatio: 0.08,
    seasonalIllnessImmune: false,
    supplyDepletionRatePerTick: 6,
  },
  plague_quarantine: {
    id: 'plague_quarantine',
    titleFa: 'پایش تندرستی و پیشگیری',
    subtitleFa: 'قرنطینه هوشمند و پایش بهداشت عمومی؛ مصونیت کامل از بیماری فصلی و بیشترین عمر',
    lifespanBonusRatio: 0.32,
    mortalityReductionRatio: 0.5,
    scholarWisdomBonusRatio: 0.08,
    generationalSkillBonusRatio: 0,
    seasonalIllnessImmune: true,
    supplyDepletionRatePerTick: 1,
  },
};

export const GUNDISHAPUR_DEFAULT_OPERATIONAL_STATE: Readonly<GundishapurOperationalState> = {
  academyMode: 'bimaristan_care',
  herbariumDepletionPercent: 0,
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

export function isGundishapurAcademyMode(value: unknown): value is GundishapurAcademyMode {
  return (
    value === 'bimaristan_care' ||
    value === 'grand_symposium' ||
    value === 'plague_quarantine'
  );
}

export function isGundishapurConstructed(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): boolean {
  return Boolean(save?.unlockedMonuments?.[GUNDISHAPUR_MONUMENT_ID]);
}

export function getGundishapurStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(GUNDISHAPUR_STORAGE_KEY, saveId);
}

export function sanitizeGundishapurOperationalState(raw: unknown): GundishapurOperationalState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...GUNDISHAPUR_DEFAULT_OPERATIONAL_STATE };
  }
  const parsed = raw as Partial<GundishapurOperationalState>;
  return {
    academyMode: isGundishapurAcademyMode(parsed.academyMode)
      ? parsed.academyMode
      : 'bimaristan_care',
    herbariumDepletionPercent:
      Math.round(clampFinite(Number(parsed.herbariumDepletionPercent), 0, 100, 0) * 10) / 10,
  };
}

export function loadGundishapurOperationalState(
  saveId?: string | null,
): GundishapurOperationalState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(getGundishapurStorageKey(saveId));
      if (raw) {
        return sanitizeGundishapurOperationalState(JSON.parse(raw));
      }
    }
  } catch {
    // fallback to safe default
  }
  return { ...GUNDISHAPUR_DEFAULT_OPERATIONAL_STATE };
}

export function saveGundishapurOperationalState(
  state: GundishapurOperationalState,
  saveId?: string | null,
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const clean = sanitizeGundishapurOperationalState(state);
      window.localStorage.setItem(getGundishapurStorageKey(saveId), JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT, { detail: clean }));
    }
  } catch {
    // ignore storage write errors
  }
}

/**
 * تجدید ذخایر گیاهان دارویی و نسخ خطی کتابخانه جندی‌شاپور (بازگرداندن کاهش ذخایر به صفر درصد).
 */
export function restockGundishapurHerbarium(
  operational: GundishapurOperationalState,
): GundishapurOperationalState {
  return {
    academyMode: isGundishapurAcademyMode(operational?.academyMode)
      ? operational.academyMode
      : 'bimaristan_care',
    herbariumDepletionPercent: 0,
  };
}

/**
 * Zero-allocation mutator for hot paths (writes directly into a pre-allocated snapshot object).
 */
export function computeGundishapurSnapshotInto(
  out: GundishapurSnapshot,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: GundishapurOperationalState = GUNDISHAPUR_DEFAULT_OPERATIONAL_STATE,
): GundishapurSnapshot {
  const constructed = isGundishapurConstructed(save);
  const mode: GundishapurAcademyMode = isGundishapurAcademyMode(operational?.academyMode)
    ? operational.academyMode
    : 'bimaristan_care';
  const depletion =
    Math.round(clampFinite(Number(operational?.herbariumDepletionPercent), 0, 100, 0) * 10) / 10;

  out.isConstructed = constructed;
  out.academyMode = mode;
  out.herbariumDepletionPercent = constructed ? depletion : 0;

  if (!constructed) {
    out.needsRestock = false;
    out.efficiencyFactor = 0;
    out.seasonalIllnessImmune = false;
    out.hasHerbalGardenSynergy = false;
    out.hasGrandAcademySynergy = false;
    out.hasWave2GoldenAgeSynergy = false;
    out.lifespanBonusRatio = 0;
    out.lifespanBonusPercent = 0;
    out.mortalityReductionRatio = 0;
    out.mortalityReductionPercent = 0;
    out.scholarWisdomBonusRatio = 0;
    out.scholarWisdomBonusPercent = 0;
    out.generationalSkillBonusRatio = 0;
    out.generationalSkillBonusPercent = 0;
    out.moraleBonus = 0;
    out.supplyDepletionRatePerTick = 0;
    return out;
  }

  const preset = GUNDISHAPUR_ACADEMY_PRESETS[mode];
  const needsRestock = depletion >= GUNDISHAPUR_RESTOCK_THRESHOLD_PERCENT;

  // ضریب بازدهی با افزایش مصرف ذخایر کاهش می‌یابد اما هرگز از ۰.۶ کمتر نمی‌شود (جلوگیری از Soft-Lock)
  const efficiencyFactor = Number(
    Math.max(
      GUNDISHAPUR_MIN_EFFICIENCY_FLOOR,
      Math.min(1.0, 1.0 - 0.4 * (depletion / 100)),
    ).toFixed(3),
  );

  // هم‌افزایی باغ دارویی پاسارگاد + جندی‌شاپور
  const hasHerbalGardenSynergy = Boolean(
    save?.unlockedMonuments?.[PASARGADAE_MONUMENT_ID] &&
      save?.unlockedMonuments?.[GUNDISHAPUR_MONUMENT_ID],
  );

  // هم‌افزایی محفل دانش مراغه + جندی‌شاپور
  const hasGrandAcademySynergy = Boolean(
    save?.unlockedMonuments?.[MARAGHEH_MONUMENT_ID] &&
      save?.unlockedMonuments?.[GUNDISHAPUR_MONUMENT_ID],
  );

  // هم‌افزایی چهارگانه عصر طلایی آب و دانش (شوشتر + پاسارگاد + مراغه + جندی‌شاپور)
  const hasWave2GoldenAgeSynergy = Boolean(
    save?.unlockedMonuments?.[SHUSHTAR_MONUMENT_ID] &&
      save?.unlockedMonuments?.[PASARGADAE_MONUMENT_ID] &&
      save?.unlockedMonuments?.[MARAGHEH_MONUMENT_ID] &&
      save?.unlockedMonuments?.[GUNDISHAPUR_MONUMENT_ID],
  );

  // افزایش طول عمر: ضریب حالت * بازدهی + ۸٪ در صورت هم‌افزایی مراغه
  const totalLifespanRatio = Number(
    (preset.lifespanBonusRatio * efficiencyFactor + (hasGrandAcademySynergy ? 0.08 : 0)).toFixed(
      3,
    ),
  );

  // کاهش مرگ‌ومیر: ضریب حالت * بازدهی + ۱۰٪ در صورت هم‌افزایی باغ دارویی پاسارگاد (با سقف منطقی ۷۰٪)
  const totalMortalityReductionRatio = Number(
    Math.min(
      GUNDISHAPUR_MAX_MORTALITY_REDUCTION_CAP,
      preset.mortalityReductionRatio * efficiencyFactor + (hasHerbalGardenSynergy ? 0.1 : 0),
    ).toFixed(3),
  );

  // پرورش دانشمندان و تولید خرد: ضریب حالت * بازدهی + ۱۵٪ در صورت هم‌افزایی مراغه
  const totalScholarWisdomRatio = Number(
    (
      preset.scholarWisdomBonusRatio * efficiencyFactor +
      (hasGrandAcademySynergy ? 0.15 : 0)
    ).toFixed(3),
  );

  // ارث‌بری مهارت نسل‌ها: ضریب حالت * بازدهی + ۱۰٪ در صورت عصر طلایی موج ۲
  const totalGenerationalSkillRatio = Number(
    (
      preset.generationalSkillBonusRatio * efficiencyFactor +
      (hasWave2GoldenAgeSynergy ? 0.1 : 0)
    ).toFixed(3),
  );

  // پاداش رضایت دائمی شهروندان در عصر طلایی موج ۲
  const moraleBonus = hasWave2GoldenAgeSynergy ? 6 : 0;

  // نرخ کاهش ذخایر در هر تیک (با هم‌افزایی باغ دارویی پاسارگاد نصف می‌شود)
  const supplyDepletionRatePerTick = hasHerbalGardenSynergy
    ? Number((preset.supplyDepletionRatePerTick * 0.5).toFixed(1))
    : preset.supplyDepletionRatePerTick;

  out.needsRestock = needsRestock;
  out.efficiencyFactor = efficiencyFactor;
  out.seasonalIllnessImmune = preset.seasonalIllnessImmune;
  out.hasHerbalGardenSynergy = hasHerbalGardenSynergy;
  out.hasGrandAcademySynergy = hasGrandAcademySynergy;
  out.hasWave2GoldenAgeSynergy = hasWave2GoldenAgeSynergy;
  out.lifespanBonusRatio = totalLifespanRatio;
  out.lifespanBonusPercent = Math.round(totalLifespanRatio * 100);
  out.mortalityReductionRatio = totalMortalityReductionRatio;
  out.mortalityReductionPercent = Math.round(totalMortalityReductionRatio * 100);
  out.scholarWisdomBonusRatio = totalScholarWisdomRatio;
  out.scholarWisdomBonusPercent = Math.round(totalScholarWisdomRatio * 100);
  out.generationalSkillBonusRatio = totalGenerationalSkillRatio;
  out.generationalSkillBonusPercent = Math.round(totalGenerationalSkillRatio * 100);
  out.moraleBonus = moraleBonus;
  out.supplyDepletionRatePerTick = supplyDepletionRatePerTick;

  return out;
}

export function computeGundishapurSnapshot(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: GundishapurOperationalState = GUNDISHAPUR_DEFAULT_OPERATIONAL_STATE,
): GundishapurSnapshot {
  const out: GundishapurSnapshot = {
    isConstructed: false,
    academyMode: 'bimaristan_care',
    herbariumDepletionPercent: 0,
    needsRestock: false,
    efficiencyFactor: 0,
    seasonalIllnessImmune: false,
    hasHerbalGardenSynergy: false,
    hasGrandAcademySynergy: false,
    hasWave2GoldenAgeSynergy: false,
    lifespanBonusRatio: 0,
    lifespanBonusPercent: 0,
    mortalityReductionRatio: 0,
    mortalityReductionPercent: 0,
    scholarWisdomBonusRatio: 0,
    scholarWisdomBonusPercent: 0,
    generationalSkillBonusRatio: 0,
    generationalSkillBonusPercent: 0,
    moraleBonus: 0,
    supplyDepletionRatePerTick: 0,
  };
  return computeGundishapurSnapshotInto(out, save, operational);
}

/**
 * اعمال افزایش طول عمر نژاد و قهرمانان ناشی از دانشگاه جندی‌شاپور (ایمن در برابر NaN و منفی).
 */
export function applyGundishapurLifespanBonus(
  baseLifespanYears: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: GundishapurOperationalState = GUNDISHAPUR_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseLifespanYears, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isGundishapurConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeGundishapurSnapshot(save, operational);
  const boosted = safeBase * (1 + snapshot.lifespanBonusRatio);
  if (safeBase >= 1) {
    return Math.round(boosted);
  }
  return Number(boosted.toFixed(2));
}

/**
 * اعمال کاهش نرخ مرگ‌ومیر دانشگاه جندی‌شاپور.
 * در حالت 'plague_quarantine' مرگ‌ومیر ناشی از بیماری فصلی (isSeasonalIllness = true) را کاملاً صفر می‌کند.
 * کاملاً ایمن در برابر NaN، Infinity و اعداد منفی.
 */
export function applyGundishapurMortalityReduction(
  baseDeaths: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: GundishapurOperationalState = GUNDISHAPUR_DEFAULT_OPERATIONAL_STATE,
  isSeasonalIllness = false,
): number {
  if (!Number.isFinite(baseDeaths) || baseDeaths <= 0) {
    return 0;
  }
  const safeBase = Math.max(0, baseDeaths);
  if (!isGundishapurConstructed(save)) {
    return Math.round(safeBase);
  }
  const snapshot = computeGundishapurSnapshot(save, operational);
  if (Boolean(isSeasonalIllness) && snapshot.seasonalIllnessImmune) {
    return 0;
  }
  return Math.max(0, Math.round(safeBase * (1 - snapshot.mortalityReductionRatio)));
}

/**
 * اعمال بونوس پرورش دانشمندان و تولید خرد دانشگاه جندی‌شاپور.
 */
export function applyGundishapurScholarWisdomBonus(
  baseWisdomRate: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: GundishapurOperationalState = GUNDISHAPUR_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseWisdomRate, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isGundishapurConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeGundishapurSnapshot(save, operational);
  return Number((safeBase * (1 + snapshot.scholarWisdomBonusRatio)).toFixed(3));
}

/**
 * اعمال بونوس ارث‌بری مهارت نسل‌ها (سقف ۵۰٪).
 */
export function applyGundishapurGenerationalSkillBonus(
  baseSkillBonusRatio: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: GundishapurOperationalState = GUNDISHAPUR_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseSkillBonusRatio, 0, 0.5, 0);
  if (!isGundishapurConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeGundishapurSnapshot(save, operational);
  return Number(Math.min(0.5, safeBase + snapshot.generationalSkillBonusRatio).toFixed(4));
}

/**
 * اعمال پاداش رضایت شهروندان ناشی از عصر طلایی موج ۲ (شوشتر + پاسارگاد + مراغه + جندی‌شاپور)، با سقف ۱۰۰.
 */
export function applyGundishapurMoraleBonus(
  baseMoralePct: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: GundishapurOperationalState = GUNDISHAPUR_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = Math.max(0, Math.min(100, Math.round(clampFinite(baseMoralePct, 0, 100, 75))));
  if (!isGundishapurConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeGundishapurSnapshot(save, operational);
  return Math.min(100, safeBase + snapshot.moraleBonus);
}

/**
 * پیشروی یک تیک مصرف ذخایر دارویی و نسخ خطی دانشگاه جندی‌شاپور.
 */
export function advanceGundishapurSupplyTick(
  operational: GundishapurOperationalState,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): GundishapurOperationalState {
  const safeMode = isGundishapurAcademyMode(operational?.academyMode)
    ? operational.academyMode
    : 'bimaristan_care';
  const currentDepletion =
    Math.round(clampFinite(Number(operational?.herbariumDepletionPercent), 0, 100, 0) * 10) / 10;

  if (!isGundishapurConstructed(save)) {
    return {
      academyMode: safeMode,
      herbariumDepletionPercent: currentDepletion,
    };
  }

  const preset = GUNDISHAPUR_ACADEMY_PRESETS[safeMode];
  const hasHerbalGardenSynergy = Boolean(
    save?.unlockedMonuments?.[PASARGADAE_MONUMENT_ID] &&
      save?.unlockedMonuments?.[GUNDISHAPUR_MONUMENT_ID],
  );
  const delta = hasHerbalGardenSynergy
    ? Number((preset.supplyDepletionRatePerTick * 0.5).toFixed(1))
    : preset.supplyDepletionRatePerTick;
  const nextDepletion =
    Math.round(clampFinite(currentDepletion + delta, 0, 100, 0) * 10) / 10;

  return {
    academyMode: preset.id,
    herbariumDepletionPercent: nextDepletion,
  };
}

/**
 * احداث اتمیک دانشگاه جندی‌شاپور در فایل ذخیره ایران‌شهر با کسر واقعی طلا، انرژی و سنگ.
 */
export function constructGundishapurAcademy(
  save: IranShahrSaveData,
): IranShahrMonumentBuildResult {
  const spec = getIranShahrMonumentById(GUNDISHAPUR_MONUMENT_ID);
  const cost = spec?.baseCost ?? { gold: 280, energy: 120, stone: 250 };
  return buildIranShahrMonumentInSave(save, GUNDISHAPUR_MONUMENT_ID, cost);
}
