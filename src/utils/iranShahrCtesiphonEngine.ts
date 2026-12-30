/**
 * @file iranShahrCtesiphonEngine.ts
 * @description Pure deterministic engine for Ctesiphon Arch / Eyvan-e Madaen (طاق کسری / ایوان مدائن)
 * (Iran-Shahr Planet, Roadmap 3, Phase 22 — Wave 4: Ancient Ritual & Culture, Milestone 102/200 / 51%).
 * Features:
 * - Atomic construction with exact registry cost (id: 'ctesiphon_arch', gold: 450, energy: 220, stone: 750).
 * - 3-mode tactical governance & justice dilemma ('chain_of_justice', 'imperial_council_decree', 'covenant_of_wisdom'):
 *   1) 'chain_of_justice' (زنجیر عدل — متعادل): +55% council edict impact, +22% governance stability, +8 justice morale points, +2%/tick vault wear.
 *   2) 'imperial_council_decree' (دیوان شاهنشاهی مدائن): +100% council edict impact (doubled), -28% edict cost discount, +14% governance stability, +5%/tick vault wear.
 *   3) 'covenant_of_wisdom' (پیمان خرد و دادگری): +40% council edict impact, +18% council wisdom bonus, -20% crisis morale shield, 0%/tick vault wear.
 * - Brick vault wear management (0-100%, reinforcement warning >= 65%, efficiency floor >= 0.6 to prevent soft-locks).
 * - Real synergies with prior monuments (exact IDs from iranplanetRegistry.ts):
 *   - Adur Gushnasp ('adur_gushnasp'): Sassanian Empire (+20% edict impact capped at 135% & halved vault wear rate).
 *   - Persepolis ('persepolis'): Royal Diplomacy (+18% governance stability & +12% edict cost discount capped at 45%).
 *   - Gundishapur Academy ('gundishapur_academy'): Just Scholars (+16% council wisdom & +6 justice morale points capped at 100).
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
import { ADUR_GUSHNASP_MONUMENT_ID } from './iranShahrAdurGushnaspEngine';
import { PERSEPOLIS_MONUMENT_ID } from './iranShahrPersepolisEngine';
import { GUNDISHAPUR_MONUMENT_ID } from './iranShahrGundishapurEngine';

export const CTESIPHON_ARCH_MONUMENT_ID = 'ctesiphon_arch' as const;
export const CTESIPHON_ARCH_STORAGE_KEY = 'takvin_iranshahr_ctesiphon_arch_op_v1';
export const CTESIPHON_ARCH_MIN_EFFICIENCY_FLOOR = 0.6;
export const CTESIPHON_ARCH_REINFORCE_THRESHOLD_PERCENT = 65;
export const CTESIPHON_ARCH_MAX_EDICT_IMPACT_BONUS_RATIO = 1.35;
export const CTESIPHON_ARCH_MAX_EDICT_COST_DISCOUNT_RATIO = 0.45;
export const CTESIPHON_ARCH_MAX_MORALE_SCORE = 100;

export type CtesiphonArchMode =
  | 'chain_of_justice'
  | 'imperial_council_decree'
  | 'covenant_of_wisdom';

export interface CtesiphonArchModePreset {
  readonly id: CtesiphonArchMode;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly edictImpactBonusRatio: number;
  readonly edictCostDiscountRatio: number;
  readonly governanceStabilityRatio: number;
  readonly justiceMoraleBonusPoints: number;
  readonly councilWisdomBonusRatio: number;
  readonly crisisMoraleShieldRatio: number;
  readonly vaultWearRatePerTick: number;
}

export interface CtesiphonArchOperationalState {
  archMode: CtesiphonArchMode;
  vaultWearPercent: number; // 0 تا 100، پیش‌فرض 0
}

export interface CtesiphonArchSnapshot {
  isConstructed: boolean;
  archMode: CtesiphonArchMode;
  vaultWearPercent: number;
  needsVaultReinforcement: boolean;
  efficiencyFactor: number; // 0.6 تا 1.0 (هنگام ساخته‌نشدن 0)
  hasSassanianEmpireSynergy: boolean; // آتشکده آذرگشسب + طاق کسری
  hasRoyalDiplomacySynergy: boolean; // تخت جمشید + طاق کسری
  hasJustScholarsSynergy: boolean; // دانشگاه جندی‌شاپور + طاق کسری
  edictImpactBonusRatio: number;
  edictImpactBonusPercent: number;
  edictCostDiscountRatio: number;
  edictCostDiscountPercent: number;
  governanceStabilityRatio: number;
  governanceStabilityPercent: number;
  justiceMoraleBonusPoints: number;
  councilWisdomBonusRatio: number;
  councilWisdomBonusPercent: number;
  crisisMoraleShieldRatio: number;
  crisisMoraleShieldPercent: number;
  vaultWearRatePerTick: number;
}

export const CTESIPHON_ARCH_MODE_PRESETS: Readonly<
  Record<CtesiphonArchMode, CtesiphonArchModePreset>
> = {
  chain_of_justice: {
    id: 'chain_of_justice',
    titleFa: 'زنجیر عدل (متعادل)',
    subtitleFa:
      'دادگری پایدار زیر طاق باشکوه مدائن؛ تقویت متوازن احکام شورا، ثبات حکومت و رضایت عدالت با فرسایش ملایم طاق خشتی',
    edictImpactBonusRatio: 0.55,
    edictCostDiscountRatio: 0,
    governanceStabilityRatio: 0.22,
    justiceMoraleBonusPoints: 8,
    councilWisdomBonusRatio: 0,
    crisisMoraleShieldRatio: 0,
    vaultWearRatePerTick: 2,
  },
  imperial_council_decree: {
    id: 'imperial_council_decree',
    titleFa: 'دیوان شاهنشاهی مدائن',
    subtitleFa:
      'دو برابر شدن تأثیر احکام عدالت و سیاست همراه با تخفیف صدور فرمان‌ها و فرسایش سریع‌تر طاق آجری',
    edictImpactBonusRatio: 1.0,
    edictCostDiscountRatio: 0.28,
    governanceStabilityRatio: 0.14,
    justiceMoraleBonusPoints: 0,
    councilWisdomBonusRatio: 0,
    crisisMoraleShieldRatio: 0,
    vaultWearRatePerTick: 5,
  },
  covenant_of_wisdom: {
    id: 'covenant_of_wisdom',
    titleFa: 'پیمان خرد و دادگری',
    subtitleFa:
      'هم‌نشینی دبیران و دادوران؛ افزایش خرد و مدیریت شورا، سپر روحیه در بحران‌ها و حفظ کامل طاق خشتی بدون فرسایش',
    edictImpactBonusRatio: 0.4,
    edictCostDiscountRatio: 0,
    governanceStabilityRatio: 0,
    justiceMoraleBonusPoints: 0,
    councilWisdomBonusRatio: 0.18,
    crisisMoraleShieldRatio: 0.2,
    vaultWearRatePerTick: 0,
  },
};

export const CTESIPHON_ARCH_DEFAULT_OPERATIONAL_STATE: Readonly<CtesiphonArchOperationalState> = {
  archMode: 'chain_of_justice',
  vaultWearPercent: 0,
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

export function isCtesiphonArchMode(value: unknown): value is CtesiphonArchMode {
  return (
    value === 'chain_of_justice' ||
    value === 'imperial_council_decree' ||
    value === 'covenant_of_wisdom'
  );
}

export function isCtesiphonArchConstructed(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): boolean {
  return Boolean(save?.unlockedMonuments?.[CTESIPHON_ARCH_MONUMENT_ID]);
}

export function getCtesiphonArchStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(CTESIPHON_ARCH_STORAGE_KEY, saveId);
}

export function sanitizeCtesiphonOperationalState(
  raw: unknown,
): CtesiphonArchOperationalState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      archMode: CTESIPHON_ARCH_DEFAULT_OPERATIONAL_STATE.archMode,
      vaultWearPercent: CTESIPHON_ARCH_DEFAULT_OPERATIONAL_STATE.vaultWearPercent,
    };
  }
  const parsed = raw as Partial<CtesiphonArchOperationalState>;
  return {
    archMode: isCtesiphonArchMode(parsed.archMode) ? parsed.archMode : 'chain_of_justice',
    vaultWearPercent:
      Math.round(clampFinite(Number(parsed.vaultWearPercent), 0, 100, 0) * 10) / 10,
  };
}

export function loadCtesiphonOperationalState(
  saveId?: string | null,
): CtesiphonArchOperationalState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(getCtesiphonArchStorageKey(saveId));
      if (raw) {
        return sanitizeCtesiphonOperationalState(JSON.parse(raw));
      }
    }
  } catch {
    // fallback to safe default
  }
  return {
    archMode: CTESIPHON_ARCH_DEFAULT_OPERATIONAL_STATE.archMode,
    vaultWearPercent: CTESIPHON_ARCH_DEFAULT_OPERATIONAL_STATE.vaultWearPercent,
  };
}

export function saveCtesiphonOperationalState(
  state: CtesiphonArchOperationalState,
  saveId?: string | null,
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const clean = sanitizeCtesiphonOperationalState(state);
      window.localStorage.setItem(getCtesiphonArchStorageKey(saveId), JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT, { detail: clean }));
    }
  } catch {
    // ignore storage write errors
  }
}

/**
 * تحکیم و مرمت طاق خشتی ایوان مدائن و بازگرداندن فرسایش طاق به صفر درصد.
 */
export function reinforceCtesiphonVault(
  operational: CtesiphonArchOperationalState,
): CtesiphonArchOperationalState {
  return {
    archMode: isCtesiphonArchMode(operational?.archMode)
      ? operational.archMode
      : 'chain_of_justice',
    vaultWearPercent: 0,
  };
}

/**
 * Zero-allocation mutator for hot paths (writes directly into a pre-allocated snapshot object).
 */
export function computeCtesiphonSnapshotInto(
  out: CtesiphonArchSnapshot,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: CtesiphonArchOperationalState = CTESIPHON_ARCH_DEFAULT_OPERATIONAL_STATE,
): CtesiphonArchSnapshot {
  const unlocked = save?.unlockedMonuments;
  const constructed = Boolean(unlocked?.[CTESIPHON_ARCH_MONUMENT_ID]);
  const mode: CtesiphonArchMode = isCtesiphonArchMode(operational?.archMode)
    ? operational.archMode
    : 'chain_of_justice';
  const rawWear = clampFinite(Number(operational?.vaultWearPercent), 0, 100, 0);
  const wear = Math.round(rawWear * 10) / 10;

  out.isConstructed = constructed;
  out.archMode = mode;
  out.vaultWearPercent = constructed ? wear : 0;

  if (!constructed) {
    out.needsVaultReinforcement = false;
    out.efficiencyFactor = 0;
    out.hasSassanianEmpireSynergy = false;
    out.hasRoyalDiplomacySynergy = false;
    out.hasJustScholarsSynergy = false;
    out.edictImpactBonusRatio = 0;
    out.edictImpactBonusPercent = 0;
    out.edictCostDiscountRatio = 0;
    out.edictCostDiscountPercent = 0;
    out.governanceStabilityRatio = 0;
    out.governanceStabilityPercent = 0;
    out.justiceMoraleBonusPoints = 0;
    out.councilWisdomBonusRatio = 0;
    out.councilWisdomBonusPercent = 0;
    out.crisisMoraleShieldRatio = 0;
    out.crisisMoraleShieldPercent = 0;
    out.vaultWearRatePerTick = 0;
    return out;
  }

  const preset = CTESIPHON_ARCH_MODE_PRESETS[mode];
  const needsVaultReinforcement = wear >= CTESIPHON_ARCH_REINFORCE_THRESHOLD_PERCENT;

  // ضریب بازدهی با افزایش فرسایش طاق کاهش می‌یابد اما هرگز از ۰.۶ کمتر نمی‌شود (ضد Soft-Lock)
  const rawEfficiency = 1.0 - 0.4 * (wear / 100);
  const efficiencyFactor =
    Math.round(
      Math.max(CTESIPHON_ARCH_MIN_EFFICIENCY_FLOOR, Math.min(1.0, rawEfficiency)) * 1000,
    ) / 1000;

  // هم‌افزایی‌های واقعی با بناهای پیشین
  const hasSassanianEmpireSynergy = Boolean(unlocked?.[ADUR_GUSHNASP_MONUMENT_ID]);
  const hasRoyalDiplomacySynergy = Boolean(unlocked?.[PERSEPOLIS_MONUMENT_ID]);
  const hasJustScholarsSynergy = Boolean(unlocked?.[GUNDISHAPUR_MONUMENT_ID]);

  const totalEdictImpactBonusRatio =
    Math.round(
      Math.min(
        CTESIPHON_ARCH_MAX_EDICT_IMPACT_BONUS_RATIO,
        Math.max(
          0,
          preset.edictImpactBonusRatio * efficiencyFactor +
            (hasSassanianEmpireSynergy ? 0.2 : 0),
        ),
      ) * 1000,
    ) / 1000;

  const totalEdictCostDiscountRatio =
    Math.round(
      Math.min(
        CTESIPHON_ARCH_MAX_EDICT_COST_DISCOUNT_RATIO,
        Math.max(
          0,
          preset.edictCostDiscountRatio * efficiencyFactor +
            (hasRoyalDiplomacySynergy ? 0.12 : 0),
        ),
      ) * 1000,
    ) / 1000;

  const totalGovernanceStabilityRatio =
    Math.round(
      Math.max(
        0,
        preset.governanceStabilityRatio * efficiencyFactor +
          (hasRoyalDiplomacySynergy ? 0.18 : 0),
      ) * 1000,
    ) / 1000;

  const totalJusticeMoralePoints = Math.round(
    Math.max(
      0,
      preset.justiceMoraleBonusPoints * efficiencyFactor +
        (hasJustScholarsSynergy ? 6 : 0),
    ),
  );

  const totalCouncilWisdomRatio =
    Math.round(
      Math.max(
        0,
        preset.councilWisdomBonusRatio * efficiencyFactor +
          (hasJustScholarsSynergy ? 0.16 : 0),
      ) * 1000,
    ) / 1000;

  const totalCrisisMoraleShieldRatio =
    Math.round(Math.max(0, preset.crisisMoraleShieldRatio * efficiencyFactor) * 1000) /
    1000;

  const wearRate = hasSassanianEmpireSynergy
    ? Math.round(preset.vaultWearRatePerTick * 0.5 * 10) / 10
    : preset.vaultWearRatePerTick;

  out.needsVaultReinforcement = needsVaultReinforcement;
  out.efficiencyFactor = efficiencyFactor;
  out.hasSassanianEmpireSynergy = hasSassanianEmpireSynergy;
  out.hasRoyalDiplomacySynergy = hasRoyalDiplomacySynergy;
  out.hasJustScholarsSynergy = hasJustScholarsSynergy;
  out.edictImpactBonusRatio = totalEdictImpactBonusRatio;
  out.edictImpactBonusPercent = Math.round(totalEdictImpactBonusRatio * 100);
  out.edictCostDiscountRatio = totalEdictCostDiscountRatio;
  out.edictCostDiscountPercent = Math.round(totalEdictCostDiscountRatio * 100);
  out.governanceStabilityRatio = totalGovernanceStabilityRatio;
  out.governanceStabilityPercent = Math.round(totalGovernanceStabilityRatio * 100);
  out.justiceMoraleBonusPoints = totalJusticeMoralePoints;
  out.councilWisdomBonusRatio = totalCouncilWisdomRatio;
  out.councilWisdomBonusPercent = Math.round(totalCouncilWisdomRatio * 100);
  out.crisisMoraleShieldRatio = totalCrisisMoraleShieldRatio;
  out.crisisMoraleShieldPercent = Math.round(totalCrisisMoraleShieldRatio * 100);
  out.vaultWearRatePerTick = wearRate;

  return out;
}

export function computeCtesiphonSnapshot(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: CtesiphonArchOperationalState = CTESIPHON_ARCH_DEFAULT_OPERATIONAL_STATE,
): CtesiphonArchSnapshot {
  const out: CtesiphonArchSnapshot = {
    isConstructed: false,
    archMode: 'chain_of_justice',
    vaultWearPercent: 0,
    needsVaultReinforcement: false,
    efficiencyFactor: 0,
    hasSassanianEmpireSynergy: false,
    hasRoyalDiplomacySynergy: false,
    hasJustScholarsSynergy: false,
    edictImpactBonusRatio: 0,
    edictImpactBonusPercent: 0,
    edictCostDiscountRatio: 0,
    edictCostDiscountPercent: 0,
    governanceStabilityRatio: 0,
    governanceStabilityPercent: 0,
    justiceMoraleBonusPoints: 0,
    councilWisdomBonusRatio: 0,
    councilWisdomBonusPercent: 0,
    crisisMoraleShieldRatio: 0,
    crisisMoraleShieldPercent: 0,
    vaultWearRatePerTick: 0,
  };
  return computeCtesiphonSnapshotInto(out, save, operational);
}

const _ctesiphonScratchSnapshot: CtesiphonArchSnapshot = {
  isConstructed: false,
  archMode: 'chain_of_justice',
  vaultWearPercent: 0,
  needsVaultReinforcement: false,
  efficiencyFactor: 0,
  hasSassanianEmpireSynergy: false,
  hasRoyalDiplomacySynergy: false,
  hasJustScholarsSynergy: false,
  edictImpactBonusRatio: 0,
  edictImpactBonusPercent: 0,
  edictCostDiscountRatio: 0,
  edictCostDiscountPercent: 0,
  governanceStabilityRatio: 0,
  governanceStabilityPercent: 0,
  justiceMoraleBonusPoints: 0,
  councilWisdomBonusRatio: 0,
  councilWisdomBonusPercent: 0,
  crisisMoraleShieldRatio: 0,
  crisisMoraleShieldPercent: 0,
  vaultWearRatePerTick: 0,
};

/**
 * اعمال تقویت تأثیر احکام عدالت و سیاست تالار شورا (با سقف منطقی کل تا ۱۳۵٪).
 * ایمن در برابر NaN، بی‌نهایت و مقادیر منفی.
 */
export function applyCtesiphonEdictImpactBonus(
  baseEdictEffect: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: CtesiphonArchOperationalState = CTESIPHON_ARCH_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(baseEdictEffect);
  if (safeBase === 0 || !isCtesiphonArchConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeCtesiphonSnapshotInto(
    _ctesiphonScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.edictImpactBonusRatio <= 0) {
    return safeBase;
  }
  return (
    Math.round(
      Math.min(Number.MAX_SAFE_INTEGER, safeBase * (1 + snapshot.edictImpactBonusRatio)) *
        1000,
    ) / 1000
  );
}

/**
 * اعمال تخفیف هزینه صدور احکام و سیاست‌ها (با سقف تخفیف کل ۴۵٪ و کف هزینه منطقی ۱ برای هزینه‌های مثبت).
 */
export function applyCtesiphonEdictCostDiscount(
  baseCost: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: CtesiphonArchOperationalState = CTESIPHON_ARCH_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(baseCost);
  if (safeBase === 0 || !isCtesiphonArchConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeCtesiphonSnapshotInto(
    _ctesiphonScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.edictCostDiscountRatio <= 0) {
    return safeBase;
  }
  const discounted = Math.round(safeBase * (1 - snapshot.edictCostDiscountRatio));
  return safeBase >= 1 ? Math.max(1, discounted) : Math.max(0, discounted);
}

/**
 * اعمال امتیاز رضایت و عدالت طاق کسری بر روحیه شهر (با سقف ۱۰۰).
 */
export function applyCtesiphonJusticeMoraleBonus(
  baseMoralePct: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: CtesiphonArchOperationalState = CTESIPHON_ARCH_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseMoralePct, 0, CTESIPHON_ARCH_MAX_MORALE_SCORE, 0);
  if (!isCtesiphonArchConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeCtesiphonSnapshotInto(
    _ctesiphonScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.justiceMoraleBonusPoints <= 0) {
    return safeBase;
  }
  return clampFinite(
    safeBase + snapshot.justiceMoraleBonusPoints,
    0,
    CTESIPHON_ARCH_MAX_MORALE_SCORE,
    safeBase,
  );
}

/**
 * اعمال افزایش تولید خرد و مدیریت تالار شورا (در حالت پیمان خرد یا هم‌افزایی با جندی‌شاپور).
 */
export function applyCtesiphonWisdomBonus(
  baseWisdomRate: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: CtesiphonArchOperationalState = CTESIPHON_ARCH_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(baseWisdomRate);
  if (safeBase === 0 || !isCtesiphonArchConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeCtesiphonSnapshotInto(
    _ctesiphonScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.councilWisdomBonusRatio <= 0) {
    return safeBase;
  }
  return (
    Math.round(
      Math.min(Number.MAX_SAFE_INTEGER, safeBase * (1 + snapshot.councilWisdomBonusRatio)) *
        1000,
    ) / 1000
  );
}

/**
 * اعمال سپر کاهش افت روحیه در بحران‌ها (در حالت پیمان خرد و دادگری).
 */
export function applyCtesiphonCrisisMoraleShield(
  baseMoralePenalty: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: CtesiphonArchOperationalState = CTESIPHON_ARCH_DEFAULT_OPERATIONAL_STATE,
): number {
  const safePenalty = sanitizeNonNegativeFinite(baseMoralePenalty);
  if (safePenalty === 0 || !isCtesiphonArchConstructed(save)) {
    return safePenalty;
  }
  const snapshot = computeCtesiphonSnapshotInto(
    _ctesiphonScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.crisisMoraleShieldRatio <= 0) {
    return safePenalty;
  }
  return Math.round(safePenalty * (1 - snapshot.crisisMoraleShieldRatio) * 1000) / 1000;
}

/**
 * پیشروی یک تیک فرسایش طاق خشتی ایوان مدائن (نصف شدن نرخ در هم‌افزایی با آتشکده آذرگشسب).
 */
export function advanceCtesiphonWearTick(
  operational: CtesiphonArchOperationalState,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): CtesiphonArchOperationalState {
  const safeMode = isCtesiphonArchMode(operational?.archMode)
    ? operational.archMode
    : 'chain_of_justice';
  const currentWear =
    Math.round(clampFinite(Number(operational?.vaultWearPercent), 0, 100, 0) * 10) / 10;

  if (!isCtesiphonArchConstructed(save)) {
    return {
      archMode: safeMode,
      vaultWearPercent: currentWear,
    };
  }

  const preset = CTESIPHON_ARCH_MODE_PRESETS[safeMode];
  const hasSassanianEmpireSynergy = Boolean(save?.unlockedMonuments?.[ADUR_GUSHNASP_MONUMENT_ID]);
  const delta = hasSassanianEmpireSynergy
    ? Math.round(preset.vaultWearRatePerTick * 0.5 * 10) / 10
    : preset.vaultWearRatePerTick;
  const nextWear = Math.round(clampFinite(currentWear + delta, 0, 100, 0) * 10) / 10;

  return {
    archMode: preset.id,
    vaultWearPercent: nextWear,
  };
}

/**
 * احداث اتمیک طاق کسری (ایوان مدائن) در فایل ذخیره ایران‌شهر با کسر واقعی هزینه رجیستری.
 */
export function constructCtesiphonArch(
  save: IranShahrSaveData,
): IranShahrMonumentBuildResult {
  const spec = getIranShahrMonumentById(CTESIPHON_ARCH_MONUMENT_ID);
  const cost = spec?.baseCost ?? { gold: 450, energy: 220, stone: 750 };
  return buildIranShahrMonumentInSave(save, CTESIPHON_ARCH_MONUMENT_ID, cost);
}
