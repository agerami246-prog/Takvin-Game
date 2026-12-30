/**
 * @file iranShahrBistoonEngine.ts
 * @description Pure deterministic engine for Bistoon Inscription (کتیبه بیستون)
 * (Iran-Shahr Planet, Roadmap 3, Phase 23 — Wave 4: Ancient Ritual & Culture, Milestone 103/200 / 51.5%).
 * Features:
 * - Atomic construction with exact registry cost (id: 'bistoon_inscription', gold: 160, energy: 80, stone: 300).
 * - 3-mode tactical diplomacy, wisdom & archive dilemma ('trilingual_chronicle', 'royal_proclamation', 'eternal_stone_archive'):
 *   1) 'trilingual_chronicle' (سنگ‌نبشته سه‌زبانه — متعادل): +24% diplomatic standing, +22% wisdom production, +18% law/tech discovery speed, +2%/tick cliff weathering.
 *   2) 'royal_proclamation' (فرمان شاهنشاهی حقیقت): +42% diplomatic standing, +16% edict stability, +10 trust morale points, +5%/tick cliff weathering.
 *   3) 'eternal_stone_archive' (بایگانی جاودان سنگ): +16% diplomatic standing, +34% wisdom production, +28% law/tech discovery speed, 0%/tick cliff weathering.
 * - Cliff weathering management (0-100%, conservation warning >= 65%, efficiency floor >= 0.6 to prevent soft-locks).
 * - 3 real synergies with prior monuments (exact IDs from iranplanetRegistry.ts):
 *   - Persepolis ('persepolis'): Achaemenid Heritage (+14% diplomatic standing, +10% edict stability & halved weathering rate).
 *   - Ctesiphon Arch ('ctesiphon_arch'): Stone and Law (+14% edict stability & +6 trust morale points).
 *   - Chogha Zanbil ('chogha_zanbil'): Cuneiform and Knowledge (+16% wisdom production & +14% law/tech discovery speed).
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
import { CTESIPHON_ARCH_MONUMENT_ID } from './iranShahrCtesiphonEngine';
import { CHOGHA_ZANBIL_MONUMENT_ID } from './iranShahrChoghaZanbilEngine';

export const BISTOON_MONUMENT_ID = 'bistoon_inscription' as const;
export const BISTOON_STORAGE_KEY = 'takvin_iranshahr_bistoon_inscription_op_v1';
export const BISTOON_MIN_EFFICIENCY_FLOOR = 0.6;
export const BISTOON_CONSERVATION_THRESHOLD_PERCENT = 65;
export const BISTOON_MAX_DIPLOMACY_BONUS_RATIO = 0.65;
export const BISTOON_MAX_WISDOM_BONUS_RATIO = 0.6;
export const BISTOON_MAX_LAW_DISCOVERY_BONUS_RATIO = 0.55;
export const BISTOON_MAX_EDICT_STABILITY_BONUS_RATIO = 0.45;
export const BISTOON_MAX_MORALE_SCORE = 100;

export type BistoonInscriptionMode =
  | 'trilingual_chronicle'
  | 'royal_proclamation'
  | 'eternal_stone_archive';

export interface BistoonModePreset {
  readonly id: BistoonInscriptionMode;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly diplomaticStandingBonusRatio: number;
  readonly wisdomBonusRatio: number;
  readonly lawDiscoverySpeedBonusRatio: number;
  readonly edictStabilityBonusRatio: number;
  readonly trustMoraleBonusPoints: number;
  readonly cliffWeatheringRatePerTick: number;
}

export interface BistoonOperationalState {
  inscriptionMode: BistoonInscriptionMode;
  cliffWeatheringPercent: number; // 0 تا 100، پیش‌فرض 0
}

export interface BistoonSnapshot {
  isConstructed: boolean;
  inscriptionMode: BistoonInscriptionMode;
  cliffWeatheringPercent: number;
  needsReliefConservation: boolean;
  efficiencyFactor: number; // 0.6 تا 1.0 (هنگام ساخته‌نشدن 0)
  hasAchaemenidHeritageSynergy: boolean; // تخت جمشید + کتیبه بیستون
  hasStoneAndLawSynergy: boolean; // طاق کسری + کتیبه بیستون
  hasCuneiformKnowledgeSynergy: boolean; // زیگورات چغازنبیل + کتیبه بیستون
  diplomaticStandingBonusRatio: number;
  diplomaticStandingBonusPercent: number;
  wisdomBonusRatio: number;
  wisdomBonusPercent: number;
  lawDiscoverySpeedBonusRatio: number;
  lawDiscoverySpeedBonusPercent: number;
  edictStabilityBonusRatio: number;
  edictStabilityBonusPercent: number;
  trustMoraleBonusPoints: number;
  cliffWeatheringRatePerTick: number;
}

export const BISTOON_MODE_PRESETS: Readonly<
  Record<BistoonInscriptionMode, BistoonModePreset>
> = {
  trilingual_chronicle: {
    id: 'trilingual_chronicle',
    titleFa: 'سنگ‌نبشته سه‌زبانه (متعادل)',
    subtitleFa:
      'جاودانه‌سازی تاریخ به پارسی باستان، ایلامی و بابلی؛ تعادل اعتبار دیپلماتیک، تولید خرد و شتاب کشف قوانین با فرسایش ملایم صخره',
    diplomaticStandingBonusRatio: 0.24,
    wisdomBonusRatio: 0.22,
    lawDiscoverySpeedBonusRatio: 0.18,
    edictStabilityBonusRatio: 0,
    trustMoraleBonusPoints: 0,
    cliffWeatheringRatePerTick: 2,
  },
  royal_proclamation: {
    id: 'royal_proclamation',
    titleFa: 'فرمان شاهنشاهی حقیقت',
    subtitleFa:
      'اعلام پیروزی و دادگری بر فراز کوه بیستون؛ جهش چشمگیر اعتبار دیپلماتیک، پایداری احکام و روحیه اعتماد با فرسایش سریع‌تر سنگ‌نبشته',
    diplomaticStandingBonusRatio: 0.42,
    wisdomBonusRatio: 0,
    lawDiscoverySpeedBonusRatio: 0,
    edictStabilityBonusRatio: 0.16,
    trustMoraleBonusPoints: 10,
    cliffWeatheringRatePerTick: 5,
  },
  eternal_stone_archive: {
    id: 'eternal_stone_archive',
    titleFa: 'بایگانی جاودان سنگ',
    subtitleFa:
      'پژوهش و حفاظت مستمر از خطوط کهن؛ اوج تولید خرد، شتاب کشف قوانین و فناوری بدون هیچ‌گونه فرسایش صخره',
    diplomaticStandingBonusRatio: 0.16,
    wisdomBonusRatio: 0.34,
    lawDiscoverySpeedBonusRatio: 0.28,
    edictStabilityBonusRatio: 0,
    trustMoraleBonusPoints: 0,
    cliffWeatheringRatePerTick: 0,
  },
};

export const BISTOON_DEFAULT_OPERATIONAL_STATE: Readonly<BistoonOperationalState> = {
  inscriptionMode: 'trilingual_chronicle',
  cliffWeatheringPercent: 0,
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

export function isBistoonInscriptionMode(value: unknown): value is BistoonInscriptionMode {
  return (
    value === 'trilingual_chronicle' ||
    value === 'royal_proclamation' ||
    value === 'eternal_stone_archive'
  );
}

export function isBistoonConstructed(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): boolean {
  return Boolean(save?.unlockedMonuments?.[BISTOON_MONUMENT_ID]);
}

export function getBistoonStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(BISTOON_STORAGE_KEY, saveId);
}

export function sanitizeBistoonOperationalState(raw: unknown): BistoonOperationalState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      inscriptionMode: BISTOON_DEFAULT_OPERATIONAL_STATE.inscriptionMode,
      cliffWeatheringPercent: BISTOON_DEFAULT_OPERATIONAL_STATE.cliffWeatheringPercent,
    };
  }
  const parsed = raw as Partial<BistoonOperationalState>;
  return {
    inscriptionMode: isBistoonInscriptionMode(parsed.inscriptionMode)
      ? parsed.inscriptionMode
      : 'trilingual_chronicle',
    cliffWeatheringPercent:
      Math.round(clampFinite(Number(parsed.cliffWeatheringPercent), 0, 100, 0) * 10) / 10,
  };
}

export function loadBistoonOperationalState(saveId?: string | null): BistoonOperationalState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(getBistoonStorageKey(saveId));
      if (raw) {
        return sanitizeBistoonOperationalState(JSON.parse(raw));
      }
    }
  } catch {
    // fallback to safe default
  }
  return {
    inscriptionMode: BISTOON_DEFAULT_OPERATIONAL_STATE.inscriptionMode,
    cliffWeatheringPercent: BISTOON_DEFAULT_OPERATIONAL_STATE.cliffWeatheringPercent,
  };
}

export function saveBistoonOperationalState(
  state: BistoonOperationalState,
  saveId?: string | null,
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const clean = sanitizeBistoonOperationalState(state);
      window.localStorage.setItem(getBistoonStorageKey(saveId), JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT, { detail: clean }));
    }
  } catch {
    // ignore storage write errors
  }
}

/**
 * حفاظت و مرمت نقش‌برجسته و خطوط میخی بیستون و بازگرداندن فرسایش صخره به صفر درصد.
 */
export function conserveBistoonRelief(
  operational: BistoonOperationalState,
): BistoonOperationalState {
  return {
    inscriptionMode: isBistoonInscriptionMode(operational?.inscriptionMode)
      ? operational.inscriptionMode
      : 'trilingual_chronicle',
    cliffWeatheringPercent: 0,
  };
}

/**
 * Zero-allocation mutator for hot paths (writes directly into a pre-allocated snapshot object).
 */
export function computeBistoonSnapshotInto(
  out: BistoonSnapshot,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: BistoonOperationalState = BISTOON_DEFAULT_OPERATIONAL_STATE,
): BistoonSnapshot {
  const unlocked = save?.unlockedMonuments;
  const constructed = Boolean(unlocked?.[BISTOON_MONUMENT_ID]);
  const mode: BistoonInscriptionMode = isBistoonInscriptionMode(operational?.inscriptionMode)
    ? operational.inscriptionMode
    : 'trilingual_chronicle';
  const rawWeathering = clampFinite(Number(operational?.cliffWeatheringPercent), 0, 100, 0);
  const weathering = Math.round(rawWeathering * 10) / 10;

  out.isConstructed = constructed;
  out.inscriptionMode = mode;
  out.cliffWeatheringPercent = constructed ? weathering : 0;

  if (!constructed) {
    out.needsReliefConservation = false;
    out.efficiencyFactor = 0;
    out.hasAchaemenidHeritageSynergy = false;
    out.hasStoneAndLawSynergy = false;
    out.hasCuneiformKnowledgeSynergy = false;
    out.diplomaticStandingBonusRatio = 0;
    out.diplomaticStandingBonusPercent = 0;
    out.wisdomBonusRatio = 0;
    out.wisdomBonusPercent = 0;
    out.lawDiscoverySpeedBonusRatio = 0;
    out.lawDiscoverySpeedBonusPercent = 0;
    out.edictStabilityBonusRatio = 0;
    out.edictStabilityBonusPercent = 0;
    out.trustMoraleBonusPoints = 0;
    out.cliffWeatheringRatePerTick = 0;
    return out;
  }

  const preset = BISTOON_MODE_PRESETS[mode];
  const needsReliefConservation = weathering >= BISTOON_CONSERVATION_THRESHOLD_PERCENT;

  // ضریب بازدهی با افزایش فرسایش صخره کاهش می‌یابد اما هرگز از ۰.۶ کمتر نمی‌شود (ضد Soft-Lock)
  const rawEfficiency = 1.0 - 0.4 * (weathering / 100);
  const efficiencyFactor =
    Math.round(
      Math.max(BISTOON_MIN_EFFICIENCY_FLOOR, Math.min(1.0, rawEfficiency)) * 1000,
    ) / 1000;

  // ۳ هم‌افزایی واقعی با بناهای پیشین
  const hasAchaemenidHeritageSynergy = Boolean(unlocked?.[PERSEPOLIS_MONUMENT_ID]);
  const hasStoneAndLawSynergy = Boolean(unlocked?.[CTESIPHON_ARCH_MONUMENT_ID]);
  const hasCuneiformKnowledgeSynergy = Boolean(unlocked?.[CHOGHA_ZANBIL_MONUMENT_ID]);

  const totalDiplomacyBonusRatio =
    Math.round(
      Math.min(
        BISTOON_MAX_DIPLOMACY_BONUS_RATIO,
        Math.max(
          0,
          preset.diplomaticStandingBonusRatio * efficiencyFactor +
            (hasAchaemenidHeritageSynergy ? 0.14 : 0),
        ),
      ) * 1000,
    ) / 1000;

  const totalWisdomBonusRatio =
    Math.round(
      Math.min(
        BISTOON_MAX_WISDOM_BONUS_RATIO,
        Math.max(
          0,
          preset.wisdomBonusRatio * efficiencyFactor +
            (hasCuneiformKnowledgeSynergy ? 0.16 : 0),
        ),
      ) * 1000,
    ) / 1000;

  const totalLawDiscoveryBonusRatio =
    Math.round(
      Math.min(
        BISTOON_MAX_LAW_DISCOVERY_BONUS_RATIO,
        Math.max(
          0,
          preset.lawDiscoverySpeedBonusRatio * efficiencyFactor +
            (hasCuneiformKnowledgeSynergy ? 0.14 : 0),
        ),
      ) * 1000,
    ) / 1000;

  const totalEdictStabilityBonusRatio =
    Math.round(
      Math.min(
        BISTOON_MAX_EDICT_STABILITY_BONUS_RATIO,
        Math.max(
          0,
          preset.edictStabilityBonusRatio * efficiencyFactor +
            (hasAchaemenidHeritageSynergy ? 0.1 : 0) +
            (hasStoneAndLawSynergy ? 0.14 : 0),
        ),
      ) * 1000,
    ) / 1000;

  const totalTrustMoralePoints = Math.round(
    Math.max(
      0,
      preset.trustMoraleBonusPoints * efficiencyFactor +
        (hasStoneAndLawSynergy ? 6 : 0),
    ),
  );

  const weatheringRate = hasAchaemenidHeritageSynergy
    ? Math.round(preset.cliffWeatheringRatePerTick * 0.5 * 10) / 10
    : preset.cliffWeatheringRatePerTick;

  out.needsReliefConservation = needsReliefConservation;
  out.efficiencyFactor = efficiencyFactor;
  out.hasAchaemenidHeritageSynergy = hasAchaemenidHeritageSynergy;
  out.hasStoneAndLawSynergy = hasStoneAndLawSynergy;
  out.hasCuneiformKnowledgeSynergy = hasCuneiformKnowledgeSynergy;
  out.diplomaticStandingBonusRatio = totalDiplomacyBonusRatio;
  out.diplomaticStandingBonusPercent = Math.round(totalDiplomacyBonusRatio * 100);
  out.wisdomBonusRatio = totalWisdomBonusRatio;
  out.wisdomBonusPercent = Math.round(totalWisdomBonusRatio * 100);
  out.lawDiscoverySpeedBonusRatio = totalLawDiscoveryBonusRatio;
  out.lawDiscoverySpeedBonusPercent = Math.round(totalLawDiscoveryBonusRatio * 100);
  out.edictStabilityBonusRatio = totalEdictStabilityBonusRatio;
  out.edictStabilityBonusPercent = Math.round(totalEdictStabilityBonusRatio * 100);
  out.trustMoraleBonusPoints = totalTrustMoralePoints;
  out.cliffWeatheringRatePerTick = weatheringRate;

  return out;
}

export function computeBistoonSnapshot(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: BistoonOperationalState = BISTOON_DEFAULT_OPERATIONAL_STATE,
): BistoonSnapshot {
  const out: BistoonSnapshot = {
    isConstructed: false,
    inscriptionMode: 'trilingual_chronicle',
    cliffWeatheringPercent: 0,
    needsReliefConservation: false,
    efficiencyFactor: 0,
    hasAchaemenidHeritageSynergy: false,
    hasStoneAndLawSynergy: false,
    hasCuneiformKnowledgeSynergy: false,
    diplomaticStandingBonusRatio: 0,
    diplomaticStandingBonusPercent: 0,
    wisdomBonusRatio: 0,
    wisdomBonusPercent: 0,
    lawDiscoverySpeedBonusRatio: 0,
    lawDiscoverySpeedBonusPercent: 0,
    edictStabilityBonusRatio: 0,
    edictStabilityBonusPercent: 0,
    trustMoraleBonusPoints: 0,
    cliffWeatheringRatePerTick: 0,
  };
  return computeBistoonSnapshotInto(out, save, operational);
}

const _bistoonScratchSnapshot: BistoonSnapshot = {
  isConstructed: false,
  inscriptionMode: 'trilingual_chronicle',
  cliffWeatheringPercent: 0,
  needsReliefConservation: false,
  efficiencyFactor: 0,
  hasAchaemenidHeritageSynergy: false,
  hasStoneAndLawSynergy: false,
  hasCuneiformKnowledgeSynergy: false,
  diplomaticStandingBonusRatio: 0,
  diplomaticStandingBonusPercent: 0,
  wisdomBonusRatio: 0,
  wisdomBonusPercent: 0,
  lawDiscoverySpeedBonusRatio: 0,
  lawDiscoverySpeedBonusPercent: 0,
  edictStabilityBonusRatio: 0,
  edictStabilityBonusPercent: 0,
  trustMoraleBonusPoints: 0,
  cliffWeatheringRatePerTick: 0,
};

/**
 * اعمال تقویت اعتبار دیپلماتیک (در بازه -۱۰۰ تا +۱۰۰)؛ در صورت ساخته‌نشدن یا ورودی نامعتبر ایمن است.
 */
export function applyBistoonDiplomaticStandingBonus(
  baseRelationScore: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: BistoonOperationalState = BISTOON_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseRelationScore, -100, 100, 0);
  if (!isBistoonConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeBistoonSnapshotInto(_bistoonScratchSnapshot, save, operational);
  if (snapshot.diplomaticStandingBonusRatio <= 0) {
    return safeBase;
  }
  // اعمال بونوس هم‌افزا بر اساس اعتبار دیپلماتیک (بهبود روابط حتی اگر پایه صفر باشد)
  const flatBoost = Math.round(snapshot.diplomaticStandingBonusRatio * 20);
  const multBoost = safeBase > 0 ? Math.round(safeBase * snapshot.diplomaticStandingBonusRatio) : 0;
  return clampFinite(safeBase + Math.max(flatBoost, multBoost), -100, 100, safeBase);
}

/**
 * اعمال افزایش تولید خرد کتیبه بیستون (با سقف نسبت تا ۶۰٪).
 */
export function applyBistoonWisdomBonus(
  baseWisdomRate: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: BistoonOperationalState = BISTOON_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(baseWisdomRate);
  if (safeBase === 0 || !isBistoonConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeBistoonSnapshotInto(_bistoonScratchSnapshot, save, operational);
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
 * اعمال شتاب کشف قوانین و فناوری (با سقف نسبت تا ۵۵٪).
 */
export function applyBistoonLawDiscoverySpeedBonus(
  baseDiscoveryRate: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: BistoonOperationalState = BISTOON_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(baseDiscoveryRate);
  if (safeBase === 0 || !isBistoonConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeBistoonSnapshotInto(_bistoonScratchSnapshot, save, operational);
  if (snapshot.lawDiscoverySpeedBonusRatio <= 0) {
    return safeBase;
  }
  return (
    Math.round(
      Math.min(
        Number.MAX_SAFE_INTEGER,
        safeBase * (1 + snapshot.lawDiscoverySpeedBonusRatio),
      ) * 1000,
    ) / 1000
  );
}

/**
 * اعمال پایداری احکام و فرمان‌های شورا (با سقف نسبت تا ۴۵٪).
 */
export function applyBistoonEdictStabilityBonus(
  baseStability: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: BistoonOperationalState = BISTOON_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(baseStability);
  if (safeBase === 0 || !isBistoonConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeBistoonSnapshotInto(_bistoonScratchSnapshot, save, operational);
  if (snapshot.edictStabilityBonusRatio <= 0) {
    return safeBase;
  }
  return (
    Math.round(
      Math.min(
        Number.MAX_SAFE_INTEGER,
        safeBase * (1 + snapshot.edictStabilityBonusRatio),
      ) * 1000,
    ) / 1000
  );
}

/**
 * اعمال امتیاز روحیه اعتماد و حقیقت بیستون (با سقف ۱۰۰).
 */
export function applyBistoonTrustMoraleBonus(
  baseMoralePct: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: BistoonOperationalState = BISTOON_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseMoralePct, 0, BISTOON_MAX_MORALE_SCORE, 0);
  if (!isBistoonConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeBistoonSnapshotInto(_bistoonScratchSnapshot, save, operational);
  if (snapshot.trustMoraleBonusPoints <= 0) {
    return safeBase;
  }
  return clampFinite(
    safeBase + snapshot.trustMoraleBonusPoints,
    0,
    BISTOON_MAX_MORALE_SCORE,
    safeBase,
  );
}

/**
 * پیشروی یک تیک فرسایش صخره کتیبه بیستون (نصف شدن نرخ در هم‌افزایی با تخت جمشید).
 */
export function advanceBistoonWeatheringTick(
  operational: BistoonOperationalState,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): BistoonOperationalState {
  const safeMode = isBistoonInscriptionMode(operational?.inscriptionMode)
    ? operational.inscriptionMode
    : 'trilingual_chronicle';
  const currentWeathering =
    Math.round(clampFinite(Number(operational?.cliffWeatheringPercent), 0, 100, 0) * 10) / 10;

  if (!isBistoonConstructed(save)) {
    return {
      inscriptionMode: safeMode,
      cliffWeatheringPercent: currentWeathering,
    };
  }

  const preset = BISTOON_MODE_PRESETS[safeMode];
  const hasAchaemenidHeritageSynergy = Boolean(save?.unlockedMonuments?.[PERSEPOLIS_MONUMENT_ID]);
  const delta = hasAchaemenidHeritageSynergy
    ? Math.round(preset.cliffWeatheringRatePerTick * 0.5 * 10) / 10
    : preset.cliffWeatheringRatePerTick;
  const nextWeathering =
    Math.round(clampFinite(currentWeathering + delta, 0, 100, 0) * 10) / 10;

  return {
    inscriptionMode: preset.id,
    cliffWeatheringPercent: nextWeathering,
  };
}

/**
 * احداث اتمیک کتیبه بیستون در فایل ذخیره ایران‌شهر با کسر واقعی هزینه رجیستری.
 */
export function constructBistoonInscription(
  save: IranShahrSaveData,
): IranShahrMonumentBuildResult {
  const spec = getIranShahrMonumentById(BISTOON_MONUMENT_ID);
  const cost = spec?.baseCost ?? { gold: 160, energy: 80, stone: 300 };
  return buildIranShahrMonumentInSave(save, BISTOON_MONUMENT_ID, cost);
}
