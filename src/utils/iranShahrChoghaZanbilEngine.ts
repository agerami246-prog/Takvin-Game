/**
 * @file iranShahrChoghaZanbilEngine.ts
 * @description Pure deterministic engine for Chogha Zanbil Ziggurat (زیگورات چغازنبیل)
 * (Iran-Shahr Planet, Roadmap 3, Phase 15 — Wave 3: Glory & Defense).
 * Features:
 * - Atomic construction with exact registry cost (gold: 400, energy: 200, stone: 700).
 * - 3-mode tactical defense dilemma ('ziggurat_bastion', 'sacred_ward', 'elamite_archive'):
 *   1) 'ziggurat_bastion' (دژ خشتی متعادل): +28% city defense, -22% crisis damage reduction, +10% live crisis mitigation boost, +2%/tick glazed-brick wear.
 *   2) 'sacred_ward' (سپر آیینی خوزستان): +38% city defense, -36% crisis damage reduction, +20% live crisis mitigation boost, +5 morale during crisis, +5%/tick glazed-brick wear.
 *   3) 'elamite_archive' (بایگانی کتیبه‌های ایلامی): +18% city defense, -14% crisis damage reduction, +16% ancient wisdom & origin energy, 0%/tick glazed-brick wear.
 * - Glazed-brick inscription wear management (0-100%, restoration warning >= 65%, efficiency floor >= 0.6 to prevent soft-locks).
 * - Real synergies with prior monuments:
 *   - Shushtar Watermills + Chogha Zanbil (hasKhuzestanAncientSynergy): +10% extra city defense and halved brick wear rate per tick.
 *   - Persepolis + Chogha Zanbil (hasImperialSanctuarySynergy): -10% extra crisis damage reduction (capped at 60% total reduction) and +12% extra live crisis mitigation boost.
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
import { PERSEPOLIS_MONUMENT_ID } from './iranShahrPersepolisEngine';

export const CHOGHA_ZANBIL_MONUMENT_ID = 'chogha_zanbil' as const;
export const CHOGHA_ZANBIL_STORAGE_KEY = 'takvin_iranshahr_chogha_zanbil_op_v1';
export const CHOGHA_ZANBIL_MIN_EFFICIENCY_FLOOR = 0.6;
export const CHOGHA_ZANBIL_RESTORATION_THRESHOLD_PERCENT = 65;
export const CHOGHA_ZANBIL_MAX_CRISIS_DAMAGE_REDUCTION_RATIO = 0.6;

export type ChoghaZanbilMode =
  | 'ziggurat_bastion'
  | 'sacred_ward'
  | 'elamite_archive';

export interface ChoghaZanbilModePreset {
  readonly id: ChoghaZanbilMode;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly cityDefenseBonusRatio: number;
  readonly crisisDamageReductionRatio: number;
  readonly crisisMitigationBoostRatio: number;
  readonly wisdomBonusRatio: number;
  readonly crisisMoraleBonus: number;
  readonly brickWearRatePerTick: number;
}

export interface ChoghaZanbilOperationalState {
  zigguratMode: ChoghaZanbilMode;
  glazedBrickWearPercent: number; // 0 تا 100، پیش‌فرض 0
}

export interface ChoghaZanbilSnapshot {
  isConstructed: boolean;
  zigguratMode: ChoghaZanbilMode;
  glazedBrickWearPercent: number;
  needsBrickRestoration: boolean;
  efficiencyFactor: number; // 0.6 تا 1.0 (هنگام ساخته‌نشدن 0)
  hasKhuzestanAncientSynergy: boolean; // سازه‌های آبی شوشتر + زیگورات چغازنبیل
  hasImperialSanctuarySynergy: boolean; // تخت جمشید + زیگورات چغازنبیل
  cityDefenseBonusRatio: number;
  cityDefenseBonusPercent: number;
  crisisDamageReductionRatio: number;
  crisisDamageReductionPercent: number;
  crisisMitigationBoostRatio: number;
  crisisMitigationBoostPercent: number;
  wisdomBonusRatio: number;
  wisdomBonusPercent: number;
  crisisMoraleBonus: number;
  brickWearRatePerTick: number;
}

export const CHOGHA_ZANBIL_MODE_PRESETS: Readonly<
  Record<ChoghaZanbilMode, ChoghaZanbilModePreset>
> = {
  ziggurat_bastion: {
    id: 'ziggurat_bastion',
    titleFa: 'دژ خشتی متعادل',
    subtitleFa:
      'آرایش کلاسیک طبقات زیگورات؛ توازن میان استحکام دفاعی شهر، کاهش خسارت بحران و مهار پایدار',
    cityDefenseBonusRatio: 0.28,
    crisisDamageReductionRatio: 0.22,
    crisisMitigationBoostRatio: 0.1,
    wisdomBonusRatio: 0,
    crisisMoraleBonus: 0,
    brickWearRatePerTick: 2,
  },
  sacred_ward: {
    id: 'sacred_ward',
    titleFa: 'سپر آیینی خوزستان',
    subtitleFa:
      'افروختن تمام آتشدان‌های نیایشگاه برای بیشترین دفاع شهر، مهار سریع بحران و آرامش دل مردم در خطر',
    cityDefenseBonusRatio: 0.38,
    crisisDamageReductionRatio: 0.36,
    crisisMitigationBoostRatio: 0.2,
    wisdomBonusRatio: 0,
    crisisMoraleBonus: 5,
    brickWearRatePerTick: 5,
  },
  elamite_archive: {
    id: 'elamite_archive',
    titleFa: 'بایگانی کتیبه‌های ایلامی',
    subtitleFa:
      'تمرکز بر آجرهای کتیبه‌دار خط میخی برای تولید خرد باستانی و انرژی مبدأ بدون فرسایش سازه',
    cityDefenseBonusRatio: 0.18,
    crisisDamageReductionRatio: 0.14,
    crisisMitigationBoostRatio: 0,
    wisdomBonusRatio: 0.16,
    crisisMoraleBonus: 0,
    brickWearRatePerTick: 0,
  },
};

export const CHOGHA_ZANBIL_DEFAULT_OPERATIONAL_STATE: Readonly<ChoghaZanbilOperationalState> = {
  zigguratMode: 'ziggurat_bastion',
  glazedBrickWearPercent: 0,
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

export function isChoghaZanbilMode(value: unknown): value is ChoghaZanbilMode {
  return (
    value === 'ziggurat_bastion' ||
    value === 'sacred_ward' ||
    value === 'elamite_archive'
  );
}

export function isChoghaZanbilConstructed(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): boolean {
  return Boolean(save?.unlockedMonuments?.[CHOGHA_ZANBIL_MONUMENT_ID]);
}

export function getChoghaZanbilStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(CHOGHA_ZANBIL_STORAGE_KEY, saveId);
}

export function sanitizeChoghaZanbilOperationalState(
  raw: unknown,
): ChoghaZanbilOperationalState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...CHOGHA_ZANBIL_DEFAULT_OPERATIONAL_STATE };
  }
  const parsed = raw as Partial<ChoghaZanbilOperationalState>;
  return {
    zigguratMode: isChoghaZanbilMode(parsed.zigguratMode)
      ? parsed.zigguratMode
      : 'ziggurat_bastion',
    glazedBrickWearPercent:
      Math.round(clampFinite(Number(parsed.glazedBrickWearPercent), 0, 100, 0) * 10) / 10,
  };
}

export function loadChoghaZanbilOperationalState(
  saveId?: string | null,
): ChoghaZanbilOperationalState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(getChoghaZanbilStorageKey(saveId));
      if (raw) {
        return sanitizeChoghaZanbilOperationalState(JSON.parse(raw));
      }
    }
  } catch {
    // fallback to safe default
  }
  return { ...CHOGHA_ZANBIL_DEFAULT_OPERATIONAL_STATE };
}

export function saveChoghaZanbilOperationalState(
  state: ChoghaZanbilOperationalState,
  saveId?: string | null,
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const clean = sanitizeChoghaZanbilOperationalState(state);
      window.localStorage.setItem(getChoghaZanbilStorageKey(saveId), JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT, { detail: clean }));
    }
  } catch {
    // ignore storage write errors
  }
}

/**
 * مرمت آجرهای لعاب‌دار و کتیبه‌دار زیگورات چغازنبیل (بازگرداندن فرسایش به صفر درصد).
 */
export function restoreChoghaZanbilBricks(
  operational: ChoghaZanbilOperationalState,
): ChoghaZanbilOperationalState {
  return {
    zigguratMode: isChoghaZanbilMode(operational?.zigguratMode)
      ? operational.zigguratMode
      : 'ziggurat_bastion',
    glazedBrickWearPercent: 0,
  };
}

/**
 * Zero-allocation mutator for hot paths (writes directly into a pre-allocated snapshot object).
 */
export function computeChoghaZanbilSnapshotInto(
  out: ChoghaZanbilSnapshot,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: ChoghaZanbilOperationalState = CHOGHA_ZANBIL_DEFAULT_OPERATIONAL_STATE,
): ChoghaZanbilSnapshot {
  const constructed = isChoghaZanbilConstructed(save);
  const mode: ChoghaZanbilMode = isChoghaZanbilMode(operational?.zigguratMode)
    ? operational.zigguratMode
    : 'ziggurat_bastion';
  const wear =
    Math.round(clampFinite(Number(operational?.glazedBrickWearPercent), 0, 100, 0) * 10) / 10;

  out.isConstructed = constructed;
  out.zigguratMode = mode;
  out.glazedBrickWearPercent = constructed ? wear : 0;

  if (!constructed) {
    out.needsBrickRestoration = false;
    out.efficiencyFactor = 0;
    out.hasKhuzestanAncientSynergy = false;
    out.hasImperialSanctuarySynergy = false;
    out.cityDefenseBonusRatio = 0;
    out.cityDefenseBonusPercent = 0;
    out.crisisDamageReductionRatio = 0;
    out.crisisDamageReductionPercent = 0;
    out.crisisMitigationBoostRatio = 0;
    out.crisisMitigationBoostPercent = 0;
    out.wisdomBonusRatio = 0;
    out.wisdomBonusPercent = 0;
    out.crisisMoraleBonus = 0;
    out.brickWearRatePerTick = 0;
    return out;
  }

  const preset = CHOGHA_ZANBIL_MODE_PRESETS[mode];
  const needsBrickRestoration = wear >= CHOGHA_ZANBIL_RESTORATION_THRESHOLD_PERCENT;

  // ضریب بازدهی با افزایش فرسایش کاهش می‌یابد اما هرگز از ۰.۶ کمتر نمی‌شود (جلوگیری از Soft-Lock)
  const efficiencyFactor = Number(
    Math.max(
      CHOGHA_ZANBIL_MIN_EFFICIENCY_FLOOR,
      Math.min(1.0, 1.0 - 0.4 * (wear / 100)),
    ).toFixed(3),
  );

  // هم‌افزایی تمدن کهن خوزستان: سازه‌های آبی شوشتر + زیگورات چغازنبیل
  const hasKhuzestanAncientSynergy = Boolean(
    save?.unlockedMonuments?.[SHUSHTAR_MONUMENT_ID] &&
      save?.unlockedMonuments?.[CHOGHA_ZANBIL_MONUMENT_ID],
  );

  // هم‌افزایی تخت و نیایشگاه: تخت جمشید + زیگورات چغازنبیل
  const hasImperialSanctuarySynergy = Boolean(
    save?.unlockedMonuments?.[PERSEPOLIS_MONUMENT_ID] &&
      save?.unlockedMonuments?.[CHOGHA_ZANBIL_MONUMENT_ID],
  );

  const totalCityDefenseRatio = Number(
    (
      preset.cityDefenseBonusRatio * efficiencyFactor +
      (hasKhuzestanAncientSynergy ? 0.1 : 0)
    ).toFixed(3),
  );

  const totalCrisisDamageReductionRatio = Number(
    Math.min(
      CHOGHA_ZANBIL_MAX_CRISIS_DAMAGE_REDUCTION_RATIO,
      Math.max(
        0,
        preset.crisisDamageReductionRatio * efficiencyFactor +
          (hasImperialSanctuarySynergy ? 0.1 : 0),
      ),
    ).toFixed(3),
  );

  const totalCrisisMitigationBoostRatio = Number(
    (
      preset.crisisMitigationBoostRatio * efficiencyFactor +
      (hasImperialSanctuarySynergy ? 0.12 : 0)
    ).toFixed(3),
  );

  const totalWisdomBonusRatio = Number(
    (preset.wisdomBonusRatio * efficiencyFactor).toFixed(3),
  );

  const totalCrisisMoraleBonus = Math.round(preset.crisisMoraleBonus * efficiencyFactor);

  const wearRatePerTick = hasKhuzestanAncientSynergy
    ? Number((preset.brickWearRatePerTick * 0.5).toFixed(1))
    : preset.brickWearRatePerTick;

  out.needsBrickRestoration = needsBrickRestoration;
  out.efficiencyFactor = efficiencyFactor;
  out.hasKhuzestanAncientSynergy = hasKhuzestanAncientSynergy;
  out.hasImperialSanctuarySynergy = hasImperialSanctuarySynergy;
  out.cityDefenseBonusRatio = totalCityDefenseRatio;
  out.cityDefenseBonusPercent = Math.round(totalCityDefenseRatio * 100);
  out.crisisDamageReductionRatio = totalCrisisDamageReductionRatio;
  out.crisisDamageReductionPercent = Math.round(totalCrisisDamageReductionRatio * 100);
  out.crisisMitigationBoostRatio = totalCrisisMitigationBoostRatio;
  out.crisisMitigationBoostPercent = Math.round(totalCrisisMitigationBoostRatio * 100);
  out.wisdomBonusRatio = totalWisdomBonusRatio;
  out.wisdomBonusPercent = Math.round(totalWisdomBonusRatio * 100);
  out.crisisMoraleBonus = totalCrisisMoraleBonus;
  out.brickWearRatePerTick = wearRatePerTick;

  return out;
}

export function computeChoghaZanbilSnapshot(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: ChoghaZanbilOperationalState = CHOGHA_ZANBIL_DEFAULT_OPERATIONAL_STATE,
): ChoghaZanbilSnapshot {
  const out: ChoghaZanbilSnapshot = {
    isConstructed: false,
    zigguratMode: 'ziggurat_bastion',
    glazedBrickWearPercent: 0,
    needsBrickRestoration: false,
    efficiencyFactor: 0,
    hasKhuzestanAncientSynergy: false,
    hasImperialSanctuarySynergy: false,
    cityDefenseBonusRatio: 0,
    cityDefenseBonusPercent: 0,
    crisisDamageReductionRatio: 0,
    crisisDamageReductionPercent: 0,
    crisisMitigationBoostRatio: 0,
    crisisMitigationBoostPercent: 0,
    wisdomBonusRatio: 0,
    wisdomBonusPercent: 0,
    crisisMoraleBonus: 0,
    brickWearRatePerTick: 0,
  };
  return computeChoghaZanbilSnapshotInto(out, save, operational);
}

const _choghaZanbilScratchSnapshot: ChoghaZanbilSnapshot = {
  isConstructed: false,
  zigguratMode: 'ziggurat_bastion',
  glazedBrickWearPercent: 0,
  needsBrickRestoration: false,
  efficiencyFactor: 0,
  hasKhuzestanAncientSynergy: false,
  hasImperialSanctuarySynergy: false,
  cityDefenseBonusRatio: 0,
  cityDefenseBonusPercent: 0,
  crisisDamageReductionRatio: 0,
  crisisDamageReductionPercent: 0,
  crisisMitigationBoostRatio: 0,
  crisisMitigationBoostPercent: 0,
  wisdomBonusRatio: 0,
  wisdomBonusPercent: 0,
  crisisMoraleBonus: 0,
  brickWearRatePerTick: 0,
};

/**
 * اعمال افزایش قدرت دفاعی شهر و سیاره از طریق استحکامات زیگورات چغازنبیل.
 * کاملاً ایمن در برابر NaN، Infinity و مقادیر منفی.
 */
export function applyChoghaZanbilDefenseBonus(
  baseDefensePower: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: ChoghaZanbilOperationalState = CHOGHA_ZANBIL_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseDefensePower, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isChoghaZanbilConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeChoghaZanbilSnapshotInto(
    _choghaZanbilScratchSnapshot,
    save,
    operational,
  );
  return Number((safeBase * (1 + snapshot.cityDefenseBonusRatio)).toFixed(3));
}

/**
 * کاهش خسارت بحران‌ها و هجوم‌ها بر شهر و سیاره با سقف منطقی ۶۰٪.
 * کاملاً ایمن در برابر NaN، Infinity و مقادیر منفی.
 */
export function applyChoghaZanbilCrisisDamageReduction(
  basePenalty: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: ChoghaZanbilOperationalState = CHOGHA_ZANBIL_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(basePenalty, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isChoghaZanbilConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeChoghaZanbilSnapshotInto(
    _choghaZanbilScratchSnapshot,
    save,
    operational,
  );
  return Number((safeBase * (1 - snapshot.crisisDamageReductionRatio)).toFixed(3));
}

/**
 * تقویت پیشرفت مهار بحران زنده در موتور بحران ۳مرحله‌ای هنگام اقدامات بازیکن.
 */
export function applyChoghaZanbilCrisisMitigationBoost(
  baseMitigationDelta: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: ChoghaZanbilOperationalState = CHOGHA_ZANBIL_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseMitigationDelta, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isChoghaZanbilConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeChoghaZanbilSnapshotInto(
    _choghaZanbilScratchSnapshot,
    save,
    operational,
  );
  return Number((safeBase * (1 + snapshot.crisisMitigationBoostRatio)).toFixed(3));
}

/**
 * اعمال بونوس تولید خرد باستانی و انرژی مبدأ در حالت «بایگانی کتیبه‌های ایلامی».
 */
export function applyChoghaZanbilWisdomBonus(
  baseWisdomRate: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: ChoghaZanbilOperationalState = CHOGHA_ZANBIL_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseWisdomRate, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isChoghaZanbilConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeChoghaZanbilSnapshotInto(
    _choghaZanbilScratchSnapshot,
    save,
    operational,
  );
  return Number((safeBase * (1 + snapshot.wisdomBonusRatio)).toFixed(3));
}

/**
 * اعمال بونوس رضایت شهروندان در زمان بحران فعال (حالت سپر آیینی خوزستان) با سقف ۱۰۰.
 */
export function applyChoghaZanbilCrisisMoraleBonus(
  baseMoralePct: number,
  hasActiveCrisis: boolean,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: ChoghaZanbilOperationalState = CHOGHA_ZANBIL_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = Math.max(
    0,
    Math.min(100, Math.round(clampFinite(baseMoralePct, 0, 100, 75))),
  );
  if (!hasActiveCrisis || !isChoghaZanbilConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeChoghaZanbilSnapshotInto(
    _choghaZanbilScratchSnapshot,
    save,
    operational,
  );
  return Math.min(100, safeBase + snapshot.crisisMoraleBonus);
}

/**
 * پیشروی یک تیک فرسایش آجرهای لعاب‌دار زیگورات چغازنبیل (نصف شدن نرخ فرسایش در هم‌افزایی با شوشتر).
 */
export function advanceChoghaZanbilWearTick(
  operational: ChoghaZanbilOperationalState,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): ChoghaZanbilOperationalState {
  const safeMode = isChoghaZanbilMode(operational?.zigguratMode)
    ? operational.zigguratMode
    : 'ziggurat_bastion';
  const currentWear =
    Math.round(clampFinite(Number(operational?.glazedBrickWearPercent), 0, 100, 0) * 10) / 10;

  if (!isChoghaZanbilConstructed(save)) {
    return {
      zigguratMode: safeMode,
      glazedBrickWearPercent: currentWear,
    };
  }

  const preset = CHOGHA_ZANBIL_MODE_PRESETS[safeMode];
  const hasKhuzestanAncientSynergy = Boolean(
    save?.unlockedMonuments?.[SHUSHTAR_MONUMENT_ID] &&
      save?.unlockedMonuments?.[CHOGHA_ZANBIL_MONUMENT_ID],
  );
  const delta = hasKhuzestanAncientSynergy
    ? Number((preset.brickWearRatePerTick * 0.5).toFixed(1))
    : preset.brickWearRatePerTick;
  const nextWear = Math.round(clampFinite(currentWear + delta, 0, 100, 0) * 10) / 10;

  return {
    zigguratMode: preset.id,
    glazedBrickWearPercent: nextWear,
  };
}

/**
 * احداث اتمیک زیگورات چغازنبیل در فایل ذخیره ایران‌شهر با کسر واقعی طلا، انرژی و سنگ مطابق رجیستری.
 */
export function constructChoghaZanbil(
  save: IranShahrSaveData,
): IranShahrMonumentBuildResult {
  const spec = getIranShahrMonumentById(CHOGHA_ZANBIL_MONUMENT_ID);
  const cost = spec?.baseCost ?? { gold: 400, energy: 200, stone: 700 };
  return buildIranShahrMonumentInSave(save, CHOGHA_ZANBIL_MONUMENT_ID, cost);
}
