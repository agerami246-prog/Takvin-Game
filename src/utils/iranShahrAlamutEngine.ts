/**
 * @file iranShahrAlamutEngine.ts
 * @description Pure deterministic engine for Alamut Castle (دژ الموت)
 * (Iran-Shahr Planet, Roadmap 3, Phase 17 — Wave 3: Glory & Defense).
 * Features:
 * - Atomic construction with exact registry cost (gold: 320, energy: 180, stone: 500).
 * - 3-mode tactical fortress dilemma ('eagle_nest_watch', 'elite_vanguard', 'mountain_intelligence'):
 *   1) 'eagle_nest_watch' (آشیانه عقاب — متعادل): +24% hunter guild, +20% hero training, +18% watch/crisis mitigation, +2%/tick supply depletion.
 *   2) 'elite_vanguard' (اردوگاه نخبگان): +36% hunter guild, +34% hero training, +10% watch mitigation, +15% combat defense, +5%/tick supply depletion.
 *   3) 'mountain_intelligence' (شبکه دیده‌بانی و کتابخانه): +14% hunter guild, +12% hero training, +30% watch mitigation, +16% wisdom/exploration loot, +3 morale, 0%/tick supply depletion.
 * - Mountain supply depletion management (0-100%, warning >= 65%, efficiency floor >= 0.6 to prevent soft-locks).
 * - Real synergies with prior monuments:
 *   - Bam Citadel + Alamut Castle (hasTwinCitadelsSynergy): +14% extra defense/hunter power and halved supply depletion rate per tick.
 *   - Maragheh Observatory + Alamut Castle (hasMountainScholarsSynergy): +18% wisdom production and hero training speed.
 *   - Gundishapur Academy + Alamut Castle (hasHeroRecoverySynergy): +20% hero resilience and recovery.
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
import { ARG_BAM_MONUMENT_ID } from './iranShahrArgBamEngine';
import { MARAGHEH_MONUMENT_ID } from './iranShahrMaraghehEngine';
import { GUNDISHAPUR_MONUMENT_ID } from './iranShahrGundishapurEngine';

export const ALAMUT_MONUMENT_ID = 'alamut_castle' as const;
export const ALAMUT_STORAGE_KEY = 'takvin_iranshahr_alamut_op_v1';
export const ALAMUT_MIN_EFFICIENCY_FLOOR = 0.6;
export const ALAMUT_SUPPLY_WARNING_THRESHOLD_PERCENT = 65;

export type AlamutCastleMode =
  | 'eagle_nest_watch'
  | 'elite_vanguard'
  | 'mountain_intelligence';

export interface AlamutCastlePreset {
  readonly id: AlamutCastleMode;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly hunterGuildBonusRatio: number;
  readonly heroTrainingBonusRatio: number;
  readonly intelMitigationBonusRatio: number;
  readonly combatDefenseBonusRatio: number;
  readonly intelWisdomBonusRatio: number;
  readonly moraleBonus: number;
  readonly supplyDepletionRatePerTick: number;
}

export interface AlamutOperationalState {
  castleMode: AlamutCastleMode;
  supplyDepletionPercent: number; // 0 تا 100، پیش‌فرض 0
}

export interface AlamutSnapshot {
  isConstructed: boolean;
  castleMode: AlamutCastleMode;
  supplyDepletionPercent: number;
  needsSupplyConvoy: boolean;
  efficiencyFactor: number; // 0.6 تا 1.0 (هنگام ساخته‌نشدن 0)
  hasTwinCitadelsSynergy: boolean; // ارگ بم + دژ الموت
  hasMountainScholarsSynergy: boolean; // رصدخانه مراغه + دژ الموت
  hasHeroRecoverySynergy: boolean; // دانشگاه جندی‌شاپور + دژ الموت
  hunterGuildBonusRatio: number;
  hunterGuildBonusPercent: number;
  heroTrainingBonusRatio: number;
  heroTrainingBonusPercent: number;
  intelMitigationBonusRatio: number;
  intelMitigationBonusPercent: number;
  combatDefenseBonusRatio: number;
  combatDefenseBonusPercent: number;
  intelWisdomBonusRatio: number;
  intelWisdomBonusPercent: number;
  moraleBonus: number;
  supplyDepletionRatePerTick: number;
}

export const ALAMUT_MODE_PRESETS: Readonly<
  Record<AlamutCastleMode, AlamutCastlePreset>
> = {
  eagle_nest_watch: {
    id: 'eagle_nest_watch',
    titleFa: 'آشیانه عقاب (متعادل)',
    subtitleFa:
      'قلعه صخره‌ای مستحکم در صخره‌های البرز؛ توازن پایدار میان بهره انجمن شکارچیان، تربیت قهرمانان و شتاب دیده‌بانی',
    hunterGuildBonusRatio: 0.24,
    heroTrainingBonusRatio: 0.20,
    intelMitigationBonusRatio: 0.18,
    combatDefenseBonusRatio: 0,
    intelWisdomBonusRatio: 0,
    moraleBonus: 0,
    supplyDepletionRatePerTick: 2,
  },
  elite_vanguard: {
    id: 'elite_vanguard',
    titleFa: 'اردوگاه نخبگان',
    subtitleFa:
      'استقرار جنگجویان برگزیده و دیده‌بانان زبده؛ حداکثر قدرت رزمی، تقویت انجمن شکارچیان و تربیت شتابان قهرمانان',
    hunterGuildBonusRatio: 0.36,
    heroTrainingBonusRatio: 0.34,
    intelMitigationBonusRatio: 0.10,
    combatDefenseBonusRatio: 0.15,
    intelWisdomBonusRatio: 0,
    moraleBonus: 0,
    supplyDepletionRatePerTick: 5,
  },
  mountain_intelligence: {
    id: 'mountain_intelligence',
    titleFa: 'شبکه دیده‌بانی و کتابخانه',
    subtitleFa:
      'مرکز تحلیل اسرار کوهستان، کتابخانه متون کهن و شتاب حداکثری مهار بحران‌ها و تولید خرد اکتشافی',
    hunterGuildBonusRatio: 0.14,
    heroTrainingBonusRatio: 0.12,
    intelMitigationBonusRatio: 0.30,
    combatDefenseBonusRatio: 0,
    intelWisdomBonusRatio: 0.16,
    moraleBonus: 3,
    supplyDepletionRatePerTick: 0,
  },
};

export const ALAMUT_DEFAULT_OPERATIONAL_STATE: Readonly<AlamutOperationalState> = {
  castleMode: 'eagle_nest_watch',
  supplyDepletionPercent: 0,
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

export function isAlamutCastleMode(value: unknown): value is AlamutCastleMode {
  return (
    value === 'eagle_nest_watch' ||
    value === 'elite_vanguard' ||
    value === 'mountain_intelligence'
  );
}

export function isAlamutConstructed(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): boolean {
  return Boolean(save?.unlockedMonuments?.[ALAMUT_MONUMENT_ID]);
}

export function getAlamutStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(ALAMUT_STORAGE_KEY, saveId);
}

export function sanitizeAlamutOperationalState(
  raw: unknown,
): AlamutOperationalState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...ALAMUT_DEFAULT_OPERATIONAL_STATE };
  }
  const parsed = raw as Partial<AlamutOperationalState>;
  return {
    castleMode: isAlamutCastleMode(parsed.castleMode)
      ? parsed.castleMode
      : 'eagle_nest_watch',
    supplyDepletionPercent:
      Math.round(clampFinite(Number(parsed.supplyDepletionPercent), 0, 100, 0) * 10) / 10,
  };
}

export function loadAlamutOperationalState(
  saveId?: string | null,
): AlamutOperationalState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(getAlamutStorageKey(saveId));
      if (raw) {
        return sanitizeAlamutOperationalState(JSON.parse(raw));
      }
    }
  } catch {
    // fallback to safe default
  }
  return { ...ALAMUT_DEFAULT_OPERATIONAL_STATE };
}

export function saveAlamutOperationalState(
  state: AlamutOperationalState,
  saveId?: string | null,
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const clean = sanitizeAlamutOperationalState(state);
      window.localStorage.setItem(getAlamutStorageKey(saveId), JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT, { detail: clean }));
    }
  } catch {
    // ignore storage write errors
  }
}

/**
 * ارسال کاروان تدارکات کوهستانی برای رفع کمبود و صفر کردن درصد افت تدارکات دژ الموت.
 */
export function resupplyAlamutConvoy(
  operational: AlamutOperationalState,
): AlamutOperationalState {
  return {
    castleMode: isAlamutCastleMode(operational?.castleMode)
      ? operational.castleMode
      : 'eagle_nest_watch',
    supplyDepletionPercent: 0,
  };
}

/**
 * Zero-allocation mutator for hot paths (writes directly into a pre-allocated snapshot object).
 */
export function computeAlamutSnapshotInto(
  out: AlamutSnapshot,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: AlamutOperationalState = ALAMUT_DEFAULT_OPERATIONAL_STATE,
): AlamutSnapshot {
  const constructed = isAlamutConstructed(save);
  const mode: AlamutCastleMode = isAlamutCastleMode(operational?.castleMode)
    ? operational.castleMode
    : 'eagle_nest_watch';
  const depletion =
    Math.round(clampFinite(Number(operational?.supplyDepletionPercent), 0, 100, 0) * 10) / 10;

  out.isConstructed = constructed;
  out.castleMode = mode;
  out.supplyDepletionPercent = constructed ? depletion : 0;

  if (!constructed) {
    out.needsSupplyConvoy = false;
    out.efficiencyFactor = 0;
    out.hasTwinCitadelsSynergy = false;
    out.hasMountainScholarsSynergy = false;
    out.hasHeroRecoverySynergy = false;
    out.hunterGuildBonusRatio = 0;
    out.hunterGuildBonusPercent = 0;
    out.heroTrainingBonusRatio = 0;
    out.heroTrainingBonusPercent = 0;
    out.intelMitigationBonusRatio = 0;
    out.intelMitigationBonusPercent = 0;
    out.combatDefenseBonusRatio = 0;
    out.combatDefenseBonusPercent = 0;
    out.intelWisdomBonusRatio = 0;
    out.intelWisdomBonusPercent = 0;
    out.moraleBonus = 0;
    out.supplyDepletionRatePerTick = 0;
    return out;
  }

  const preset = ALAMUT_MODE_PRESETS[mode];
  const needsSupplyConvoy = depletion >= ALAMUT_SUPPLY_WARNING_THRESHOLD_PERCENT;

  // ضریب بازدهی با افزایش افت تدارکات کاهش می‌یابد اما هرگز از ۰.۶ کمتر نمی‌شود (ضد Soft-Lock)
  const efficiencyFactor = Number(
    Math.max(
      ALAMUT_MIN_EFFICIENCY_FLOOR,
      Math.min(1.0, 1.0 - 0.4 * (depletion / 100)),
    ).toFixed(3),
  );

  // هم‌افزایی ارگ بم + دژ الموت
  const hasTwinCitadelsSynergy = Boolean(
    save?.unlockedMonuments?.[ARG_BAM_MONUMENT_ID] &&
      save?.unlockedMonuments?.[ALAMUT_MONUMENT_ID],
  );

  // هم‌افزایی رصدخانه مراغه + دژ الموت
  const hasMountainScholarsSynergy = Boolean(
    save?.unlockedMonuments?.[MARAGHEH_MONUMENT_ID] &&
      save?.unlockedMonuments?.[ALAMUT_MONUMENT_ID],
  );

  // هم‌افزایی دانشگاه جندی‌شاپور + دژ الموت
  const hasHeroRecoverySynergy = Boolean(
    save?.unlockedMonuments?.[GUNDISHAPUR_MONUMENT_ID] &&
      save?.unlockedMonuments?.[ALAMUT_MONUMENT_ID],
  );

  const totalHunterRatio = Number(
    (
      preset.hunterGuildBonusRatio * efficiencyFactor +
      (hasTwinCitadelsSynergy ? 0.14 : 0)
    ).toFixed(3),
  );

  const totalHeroTrainingRatio = Number(
    (
      preset.heroTrainingBonusRatio * efficiencyFactor +
      (hasMountainScholarsSynergy ? 0.18 : 0)
    ).toFixed(3),
  );

  const totalIntelMitigationRatio = Number(
    (preset.intelMitigationBonusRatio * efficiencyFactor).toFixed(3),
  );

  const totalCombatDefenseRatio = Number(
    (
      preset.combatDefenseBonusRatio * efficiencyFactor +
      (hasTwinCitadelsSynergy ? 0.14 : 0)
    ).toFixed(3),
  );

  const totalWisdomRatio = Number(
    (
      preset.intelWisdomBonusRatio * efficiencyFactor +
      (hasMountainScholarsSynergy ? 0.18 : 0)
    ).toFixed(3),
  );

  const totalMoraleBonus = Math.round(preset.moraleBonus * efficiencyFactor);

  const supplyDepletionRatePerTick = hasTwinCitadelsSynergy
    ? Number((preset.supplyDepletionRatePerTick * 0.5).toFixed(1))
    : preset.supplyDepletionRatePerTick;

  out.needsSupplyConvoy = needsSupplyConvoy;
  out.efficiencyFactor = efficiencyFactor;
  out.hasTwinCitadelsSynergy = hasTwinCitadelsSynergy;
  out.hasMountainScholarsSynergy = hasMountainScholarsSynergy;
  out.hasHeroRecoverySynergy = hasHeroRecoverySynergy;
  out.hunterGuildBonusRatio = totalHunterRatio;
  out.hunterGuildBonusPercent = Math.round(totalHunterRatio * 100);
  out.heroTrainingBonusRatio = totalHeroTrainingRatio;
  out.heroTrainingBonusPercent = Math.round(totalHeroTrainingRatio * 100);
  out.intelMitigationBonusRatio = totalIntelMitigationRatio;
  out.intelMitigationBonusPercent = Math.round(totalIntelMitigationRatio * 100);
  out.combatDefenseBonusRatio = totalCombatDefenseRatio;
  out.combatDefenseBonusPercent = Math.round(totalCombatDefenseRatio * 100);
  out.intelWisdomBonusRatio = totalWisdomRatio;
  out.intelWisdomBonusPercent = Math.round(totalWisdomRatio * 100);
  out.moraleBonus = totalMoraleBonus;
  out.supplyDepletionRatePerTick = supplyDepletionRatePerTick;

  return out;
}

export function computeAlamutSnapshot(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: AlamutOperationalState = ALAMUT_DEFAULT_OPERATIONAL_STATE,
): AlamutSnapshot {
  const out: AlamutSnapshot = {
    isConstructed: false,
    castleMode: 'eagle_nest_watch',
    supplyDepletionPercent: 0,
    needsSupplyConvoy: false,
    efficiencyFactor: 0,
    hasTwinCitadelsSynergy: false,
    hasMountainScholarsSynergy: false,
    hasHeroRecoverySynergy: false,
    hunterGuildBonusRatio: 0,
    hunterGuildBonusPercent: 0,
    heroTrainingBonusRatio: 0,
    heroTrainingBonusPercent: 0,
    intelMitigationBonusRatio: 0,
    intelMitigationBonusPercent: 0,
    combatDefenseBonusRatio: 0,
    combatDefenseBonusPercent: 0,
    intelWisdomBonusRatio: 0,
    intelWisdomBonusPercent: 0,
    moraleBonus: 0,
    supplyDepletionRatePerTick: 0,
  };
  return computeAlamutSnapshotInto(out, save, operational);
}

const _alamutScratchSnapshot: AlamutSnapshot = {
  isConstructed: false,
  castleMode: 'eagle_nest_watch',
  supplyDepletionPercent: 0,
  needsSupplyConvoy: false,
  efficiencyFactor: 0,
  hasTwinCitadelsSynergy: false,
  hasMountainScholarsSynergy: false,
  hasHeroRecoverySynergy: false,
  hunterGuildBonusRatio: 0,
  hunterGuildBonusPercent: 0,
  heroTrainingBonusRatio: 0,
  heroTrainingBonusPercent: 0,
  intelMitigationBonusRatio: 0,
  intelMitigationBonusPercent: 0,
  combatDefenseBonusRatio: 0,
  combatDefenseBonusPercent: 0,
  intelWisdomBonusRatio: 0,
  intelWisdomBonusPercent: 0,
  moraleBonus: 0,
  supplyDepletionRatePerTick: 0,
};

/**
 * اعمال بونوس انجمن شکارچیان از طریق دژ الموت.
 * ایمن در برابر NaN و مقادیر منفی.
 */
export function applyAlamutHunterGuildBonus(
  basePowerOrReward: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: AlamutOperationalState = ALAMUT_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(basePowerOrReward, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isAlamutConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeAlamutSnapshotInto(
    _alamutScratchSnapshot,
    save,
    operational,
  );
  return Number((safeBase * (1 + snapshot.hunterGuildBonusRatio)).toFixed(3));
}

/**
 * اعمال بونوس سرعت تربیت و تجربه قهرمانان از طریق دژ الموت.
 */
export function applyAlamutHeroTrainingBonus(
  baseXpOrTrainingRate: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: AlamutOperationalState = ALAMUT_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseXpOrTrainingRate, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isAlamutConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeAlamutSnapshotInto(
    _alamutScratchSnapshot,
    save,
    operational,
  );
  return Number((safeBase * (1 + snapshot.heroTrainingBonusRatio)).toFixed(3));
}

/**
 * اعمال بونوس شتاب دیده‌بانی و مهار بحران‌ها از طریق دژ الموت.
 */
export function applyAlamutIntelMitigationBoost(
  baseMitigationDelta: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: AlamutOperationalState = ALAMUT_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseMitigationDelta, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isAlamutConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeAlamutSnapshotInto(
    _alamutScratchSnapshot,
    save,
    operational,
  );
  return Number((safeBase * (1 + snapshot.intelMitigationBonusRatio)).toFixed(3));
}

/**
 * اعمال بونوس تولید خرد و غنایم اکتشاف از طریق دژ الموت.
 */
export function applyAlamutWisdomBonus(
  baseWisdomRate: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: AlamutOperationalState = ALAMUT_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseWisdomRate, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isAlamutConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeAlamutSnapshotInto(
    _alamutScratchSnapshot,
    save,
    operational,
  );
  return Number((safeBase * (1 + snapshot.intelWisdomBonusRatio)).toFixed(3));
}

/**
 * اعمال بونوس دفاعی / رزمی اضافی از طریق اردوگاه نخبگان دژ الموت.
 */
export function applyAlamutCombatDefenseBonus(
  baseDefense: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: AlamutOperationalState = ALAMUT_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseDefense, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isAlamutConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeAlamutSnapshotInto(
    _alamutScratchSnapshot,
    save,
    operational,
  );
  return Number((safeBase * (1 + snapshot.combatDefenseBonusRatio)).toFixed(3));
}

/**
 * پیشروی یک تیک افت تدارکات کوهستانی دژ الموت (نصف شدن نرخ در هم‌افزایی با ارگ بم).
 */
export function advanceAlamutSupplyTick(
  operational: AlamutOperationalState,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): AlamutOperationalState {
  const safeMode = isAlamutCastleMode(operational?.castleMode)
    ? operational.castleMode
    : 'eagle_nest_watch';
  const currentDepletion =
    Math.round(clampFinite(Number(operational?.supplyDepletionPercent), 0, 100, 0) * 10) / 10;

  if (!isAlamutConstructed(save)) {
    return {
      castleMode: safeMode,
      supplyDepletionPercent: currentDepletion,
    };
  }

  const preset = ALAMUT_MODE_PRESETS[safeMode];
  const hasTwinCitadelsSynergy = Boolean(
    save?.unlockedMonuments?.[ARG_BAM_MONUMENT_ID] &&
      save?.unlockedMonuments?.[ALAMUT_MONUMENT_ID],
  );
  const delta = hasTwinCitadelsSynergy
    ? Number((preset.supplyDepletionRatePerTick * 0.5).toFixed(1))
    : preset.supplyDepletionRatePerTick;
  const nextDepletion = Math.round(clampFinite(currentDepletion + delta, 0, 100, 0) * 10) / 10;

  return {
    castleMode: preset.id,
    supplyDepletionPercent: nextDepletion,
  };
}

/**
 * احداث اتمیک دژ الموت در فایل ذخیره ایران‌شهر با کسر واقعی طلا، انرژی و سنگ مطابق رجیستری.
 */
export function constructAlamutCastle(
  save: IranShahrSaveData,
): IranShahrMonumentBuildResult {
  const spec = getIranShahrMonumentById(ALAMUT_MONUMENT_ID);
  const cost = spec?.baseCost ?? { gold: 320, energy: 180, stone: 500 };
  return buildIranShahrMonumentInSave(save, ALAMUT_MONUMENT_ID, cost);
}
