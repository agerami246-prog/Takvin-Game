/**
 * @file iranShahrHistoricWatchtowersEngine.ts
 * @description Pure deterministic engine for Historic Watchtowers & Minarets (برج‌های دیده‌بانی و مناره)
 * (Iran-Shahr Planet, Roadmap 3, Phase 25 — Wave 4: Ancient Ritual & Culture, Milestone 105/200 / 52.5%,
 * 19th of 20 registry monuments, half of Iran-Shahr package completed 25/50).
 * Features:
 * - Atomic construction with exact registry cost (id: 'historic_watchtowers', gold: 130, energy: 60, stone: 220).
 * - 3-mode tactical urban security & early-warning dilemma
 *   ('beacon_patrol', 'high_alert_signal_chain', 'night_lantern_ward'):
 *   1) 'beacon_patrol' (دیده‌بانی مشعل‌دار — متعادل):
 *      +28% urban security, +24% early warning damage reduction, +22% conspiracy neutralization,
 *      +16% defense integrity, +4 morale, +2%/tick masonry weathering.
 *   2) 'high_alert_signal_chain' (زنجیره پیام نوری آماده‌باش — حداکثر بهره‌وری):
 *      +46% urban security, +44% early warning damage reduction, +36% conspiracy neutralization,
 *      +28% defense integrity, +2 morale, +5%/tick masonry weathering.
 *   3) 'night_lantern_ward' (نگهبانی فانوس شبانه و آیین‌محور — پایدار):
 *      +20% urban security, +18% early warning damage reduction, +30% conspiracy neutralization,
 *      +12% defense integrity, +8 morale, 0%/tick masonry weathering.
 * - Brick masonry & brazier weathering management (0-100%, restoration warning >= 65%,
 *   efficiency floor >= 0.6 to prevent soft-locks).
 * - 3 real synergies with prior monuments (exact IDs from iranplanetRegistry.ts):
 *   - Soltaniyeh Dome ('soltaniyeh_dome', Wave 4): Minaret & Dome Horizon (+14% early warning,
 *     +8% urban security & halved masonry weathering rate).
 *   - Arg-e Bam ('bam_citadel'): Citadel Watchtower Ring (+14% defense integrity & +12% urban security).
 *   - Alamut Castle ('alamut_castle'): Eagle Watch & Counterespionage (+16% conspiracy neutralization & +5 morale).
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
import { SOLTANIYEH_DOME_MONUMENT_ID } from './iranShahrSoltaniyehEngine';
import { ARG_BAM_MONUMENT_ID } from './iranShahrArgBamEngine';
import { ALAMUT_MONUMENT_ID } from './iranShahrAlamutEngine';

export const HISTORIC_WATCHTOWERS_MONUMENT_ID = 'historic_watchtowers' as const;
export const HISTORIC_WATCHTOWERS_STORAGE_KEY = 'takvin_iranshahr_historic_watchtowers_op_v1';
export const HISTORIC_WATCHTOWERS_MIN_EFFICIENCY_FLOOR = 0.6;
export const HISTORIC_WATCHTOWERS_RESTORATION_THRESHOLD_PERCENT = 65;
export const HISTORIC_WATCHTOWERS_MAX_SECURITY_BONUS_RATIO = 0.65;
export const HISTORIC_WATCHTOWERS_MAX_EARLY_WARNING_BONUS_RATIO = 0.6;
export const HISTORIC_WATCHTOWERS_MAX_CONSPIRACY_NEUTRALIZATION_RATIO = 0.55;
export const HISTORIC_WATCHTOWERS_MAX_DEFENSE_BONUS_RATIO = 0.45;
export const HISTORIC_WATCHTOWERS_MAX_MORALE_SCORE = 100;

export type HistoricWatchtowersMode =
  | 'beacon_patrol'
  | 'high_alert_signal_chain'
  | 'night_lantern_ward';

export interface HistoricWatchtowersModePreset {
  readonly id: HistoricWatchtowersMode;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly urbanSecurityBonusRatio: number;
  readonly earlyWarningBonusRatio: number;
  readonly conspiracyNeutralizationRatio: number;
  readonly defenseIntegrityBonusRatio: number;
  readonly publicMoraleBonusPoints: number;
  readonly masonryWeatheringRatePerTick: number;
}

export interface HistoricWatchtowersOperationalState {
  watchMode: HistoricWatchtowersMode;
  masonryWeatheringPercent: number; // 0 تا 100، پیش‌فرض 0
}

export interface HistoricWatchtowersSnapshot {
  isConstructed: boolean;
  watchMode: HistoricWatchtowersMode;
  masonryWeatheringPercent: number;
  needsMasonryRestoration: boolean;
  efficiencyFactor: number; // 0.6 تا 1.0 (هنگام ساخته‌نشدن 0)
  hasDomeMinaretHorizonSynergy: boolean; // گنبد سلطانیه + برج‌های دیده‌بانی (موج ۴ — نصف شدن فرسایش)
  hasCitadelWatchtowerRingSynergy: boolean; // ارگ بم + برج‌های دیده‌بانی
  hasEagleCounterespionageSynergy: boolean; // دژ الموت + برج‌های دیده‌بانی
  urbanSecurityBonusRatio: number;
  urbanSecurityBonusPercent: number;
  earlyWarningBonusRatio: number;
  earlyWarningBonusPercent: number;
  conspiracyNeutralizationRatio: number;
  conspiracyNeutralizationPercent: number;
  defenseIntegrityBonusRatio: number;
  defenseIntegrityBonusPercent: number;
  publicMoraleBonusPoints: number;
  masonryWeatheringRatePerTick: number;
}

export const HISTORIC_WATCHTOWERS_MODE_PRESETS: Readonly<
  Record<HistoricWatchtowersMode, HistoricWatchtowersModePreset>
> = {
  beacon_patrol: {
    id: 'beacon_patrol',
    titleFa: 'دیده‌بانی مشعل‌دار (متعادل)',
    subtitleFa:
      'گشت منظم برج‌های چهارگوشه شهر با مشعل‌های راهنما؛ تعادل امنیت شهری، هشدار زودهنگام و خنثی‌سازی توطئه‌های داخلی با فرسایش ملایم آجرکاری',
    urbanSecurityBonusRatio: 0.28,
    earlyWarningBonusRatio: 0.24,
    conspiracyNeutralizationRatio: 0.22,
    defenseIntegrityBonusRatio: 0.16,
    publicMoraleBonusPoints: 4,
    masonryWeatheringRatePerTick: 2,
  },
  high_alert_signal_chain: {
    id: 'high_alert_signal_chain',
    titleFa: 'زنجیره پیام نوری آماده‌باش',
    subtitleFa:
      'افروختن تمام مناره‌ها و آتشدان‌های دیده‌بانی؛ اوج هشدار زودهنگام مرزها، امنیت شهری و مهار تهدیدها با فرسایش سریع‌تر ملات و منجنیق‌های مشعل',
    urbanSecurityBonusRatio: 0.46,
    earlyWarningBonusRatio: 0.44,
    conspiracyNeutralizationRatio: 0.36,
    defenseIntegrityBonusRatio: 0.28,
    publicMoraleBonusPoints: 2,
    masonryWeatheringRatePerTick: 5,
  },
  night_lantern_ward: {
    id: 'night_lantern_ward',
    titleFa: 'نگهبانی فانوس شبانه و آیین‌محور',
    subtitleFa:
      'روشنایی آرام معابر و رصد دقیق توطئه‌های پنهان با تکیه بر معتمدین محله‌ها؛ روحیه بالاتر، آرامش پایدار و صفر درصد فرسایش سازه',
    urbanSecurityBonusRatio: 0.2,
    earlyWarningBonusRatio: 0.18,
    conspiracyNeutralizationRatio: 0.3,
    defenseIntegrityBonusRatio: 0.12,
    publicMoraleBonusPoints: 8,
    masonryWeatheringRatePerTick: 0,
  },
};

export const HISTORIC_WATCHTOWERS_DEFAULT_OPERATIONAL_STATE: Readonly<HistoricWatchtowersOperationalState> =
  {
    watchMode: 'beacon_patrol',
    masonryWeatheringPercent: 0,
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

export function isHistoricWatchtowersMode(value: unknown): value is HistoricWatchtowersMode {
  return (
    value === 'beacon_patrol' ||
    value === 'high_alert_signal_chain' ||
    value === 'night_lantern_ward'
  );
}

export function isHistoricWatchtowersConstructed(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): boolean {
  return Boolean(save?.unlockedMonuments?.[HISTORIC_WATCHTOWERS_MONUMENT_ID]);
}

export function getHistoricWatchtowersStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(HISTORIC_WATCHTOWERS_STORAGE_KEY, saveId);
}

export function sanitizeHistoricWatchtowersOperationalState(
  raw: unknown,
): HistoricWatchtowersOperationalState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      watchMode: HISTORIC_WATCHTOWERS_DEFAULT_OPERATIONAL_STATE.watchMode,
      masonryWeatheringPercent:
        HISTORIC_WATCHTOWERS_DEFAULT_OPERATIONAL_STATE.masonryWeatheringPercent,
    };
  }
  const parsed = raw as Partial<HistoricWatchtowersOperationalState>;
  return {
    watchMode: isHistoricWatchtowersMode(parsed.watchMode)
      ? parsed.watchMode
      : 'beacon_patrol',
    masonryWeatheringPercent:
      Math.round(clampFinite(Number(parsed.masonryWeatheringPercent), 0, 100, 0) * 10) / 10,
  };
}

export function loadHistoricWatchtowersOperationalState(
  saveId?: string | null,
): HistoricWatchtowersOperationalState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(getHistoricWatchtowersStorageKey(saveId));
      if (raw) {
        return sanitizeHistoricWatchtowersOperationalState(JSON.parse(raw));
      }
    }
  } catch {
    // fallback to safe default
  }
  return {
    watchMode: HISTORIC_WATCHTOWERS_DEFAULT_OPERATIONAL_STATE.watchMode,
    masonryWeatheringPercent:
      HISTORIC_WATCHTOWERS_DEFAULT_OPERATIONAL_STATE.masonryWeatheringPercent,
  };
}

export function saveHistoricWatchtowersOperationalState(
  state: HistoricWatchtowersOperationalState,
  saveId?: string | null,
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const clean = sanitizeHistoricWatchtowersOperationalState(state);
      window.localStorage.setItem(
        getHistoricWatchtowersStorageKey(saveId),
        JSON.stringify(clean),
      );
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT, { detail: clean }));
    }
  } catch {
    // ignore storage write errors
  }
}

/**
 * مرمت و استحکام‌بخشی آجرکاری برج‌ها و مناره‌های دیده‌بانی (بازگرداندن فرسایش به صفر درصد).
 */
export function restoreHistoricWatchtowersMasonry(
  operational: HistoricWatchtowersOperationalState,
): HistoricWatchtowersOperationalState {
  return {
    watchMode: isHistoricWatchtowersMode(operational?.watchMode)
      ? operational.watchMode
      : 'beacon_patrol',
    masonryWeatheringPercent: 0,
  };
}

/**
 * Zero-allocation mutator for hot paths (writes directly into a pre-allocated snapshot object).
 */
export function computeHistoricWatchtowersSnapshotInto(
  out: HistoricWatchtowersSnapshot,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: HistoricWatchtowersOperationalState = HISTORIC_WATCHTOWERS_DEFAULT_OPERATIONAL_STATE,
): HistoricWatchtowersSnapshot {
  const unlocked = save?.unlockedMonuments;
  const constructed = Boolean(unlocked?.[HISTORIC_WATCHTOWERS_MONUMENT_ID]);
  const mode: HistoricWatchtowersMode = isHistoricWatchtowersMode(operational?.watchMode)
    ? operational.watchMode
    : 'beacon_patrol';
  const rawWeathering = clampFinite(Number(operational?.masonryWeatheringPercent), 0, 100, 0);
  const weathering = Math.round(rawWeathering * 10) / 10;

  out.isConstructed = constructed;
  out.watchMode = mode;
  out.masonryWeatheringPercent = constructed ? weathering : 0;

  if (!constructed) {
    out.needsMasonryRestoration = false;
    out.efficiencyFactor = 0;
    out.hasDomeMinaretHorizonSynergy = false;
    out.hasCitadelWatchtowerRingSynergy = false;
    out.hasEagleCounterespionageSynergy = false;
    out.urbanSecurityBonusRatio = 0;
    out.urbanSecurityBonusPercent = 0;
    out.earlyWarningBonusRatio = 0;
    out.earlyWarningBonusPercent = 0;
    out.conspiracyNeutralizationRatio = 0;
    out.conspiracyNeutralizationPercent = 0;
    out.defenseIntegrityBonusRatio = 0;
    out.defenseIntegrityBonusPercent = 0;
    out.publicMoraleBonusPoints = 0;
    out.masonryWeatheringRatePerTick = 0;
    return out;
  }

  const preset = HISTORIC_WATCHTOWERS_MODE_PRESETS[mode];
  const needsMasonryRestoration =
    weathering >= HISTORIC_WATCHTOWERS_RESTORATION_THRESHOLD_PERCENT;

  // ضریب بازدهی با فرسایش سازه کاهش می‌یابد اما هرگز از ۰.۶ کمتر نمی‌شود (ضد Soft-Lock)
  const rawEfficiency = 1.0 - 0.4 * (weathering / 100);
  const efficiencyFactor =
    Math.round(
      Math.max(HISTORIC_WATCHTOWERS_MIN_EFFICIENCY_FLOOR, Math.min(1.0, rawEfficiency)) * 1000,
    ) / 1000;

  // ۳ هم‌افزایی واقعی با بناهای پیشین ایران‌شهر
  const hasDomeMinaretHorizonSynergy = Boolean(unlocked?.[SOLTANIYEH_DOME_MONUMENT_ID]);
  const hasCitadelWatchtowerRingSynergy = Boolean(unlocked?.[ARG_BAM_MONUMENT_ID]);
  const hasEagleCounterespionageSynergy = Boolean(unlocked?.[ALAMUT_MONUMENT_ID]);

  const totalUrbanSecurityBonusRatio =
    Math.round(
      Math.min(
        HISTORIC_WATCHTOWERS_MAX_SECURITY_BONUS_RATIO,
        Math.max(
          0,
          preset.urbanSecurityBonusRatio * efficiencyFactor +
            (hasDomeMinaretHorizonSynergy ? 0.08 : 0) +
            (hasCitadelWatchtowerRingSynergy ? 0.12 : 0),
        ),
      ) * 1000,
    ) / 1000;

  const totalEarlyWarningBonusRatio =
    Math.round(
      Math.min(
        HISTORIC_WATCHTOWERS_MAX_EARLY_WARNING_BONUS_RATIO,
        Math.max(
          0,
          preset.earlyWarningBonusRatio * efficiencyFactor +
            (hasDomeMinaretHorizonSynergy ? 0.14 : 0),
        ),
      ) * 1000,
    ) / 1000;

  const totalConspiracyNeutralizationRatio =
    Math.round(
      Math.min(
        HISTORIC_WATCHTOWERS_MAX_CONSPIRACY_NEUTRALIZATION_RATIO,
        Math.max(
          0,
          preset.conspiracyNeutralizationRatio * efficiencyFactor +
            (hasEagleCounterespionageSynergy ? 0.16 : 0),
        ),
      ) * 1000,
    ) / 1000;

  const totalDefenseIntegrityBonusRatio =
    Math.round(
      Math.min(
        HISTORIC_WATCHTOWERS_MAX_DEFENSE_BONUS_RATIO,
        Math.max(
          0,
          preset.defenseIntegrityBonusRatio * efficiencyFactor +
            (hasCitadelWatchtowerRingSynergy ? 0.14 : 0),
        ),
      ) * 1000,
    ) / 1000;

  const totalPublicMoralePoints = Math.round(
    Math.max(
      0,
      preset.publicMoraleBonusPoints * efficiencyFactor +
        (hasEagleCounterespionageSynergy ? 5 : 0),
    ),
  );

  // هم‌افزایی موج ۴ (گنبد سلطانیه + برج‌های دیده‌بانی) نرخ فرسایش آجرکاری را نصف می‌کند
  const weatheringRate = hasDomeMinaretHorizonSynergy
    ? Math.round(preset.masonryWeatheringRatePerTick * 0.5 * 10) / 10
    : preset.masonryWeatheringRatePerTick;

  out.needsMasonryRestoration = needsMasonryRestoration;
  out.efficiencyFactor = efficiencyFactor;
  out.hasDomeMinaretHorizonSynergy = hasDomeMinaretHorizonSynergy;
  out.hasCitadelWatchtowerRingSynergy = hasCitadelWatchtowerRingSynergy;
  out.hasEagleCounterespionageSynergy = hasEagleCounterespionageSynergy;
  out.urbanSecurityBonusRatio = totalUrbanSecurityBonusRatio;
  out.urbanSecurityBonusPercent = Math.round(totalUrbanSecurityBonusRatio * 100);
  out.earlyWarningBonusRatio = totalEarlyWarningBonusRatio;
  out.earlyWarningBonusPercent = Math.round(totalEarlyWarningBonusRatio * 100);
  out.conspiracyNeutralizationRatio = totalConspiracyNeutralizationRatio;
  out.conspiracyNeutralizationPercent = Math.round(totalConspiracyNeutralizationRatio * 100);
  out.defenseIntegrityBonusRatio = totalDefenseIntegrityBonusRatio;
  out.defenseIntegrityBonusPercent = Math.round(totalDefenseIntegrityBonusRatio * 100);
  out.publicMoraleBonusPoints = totalPublicMoralePoints;
  out.masonryWeatheringRatePerTick = weatheringRate;

  return out;
}

export function computeHistoricWatchtowersSnapshot(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: HistoricWatchtowersOperationalState = HISTORIC_WATCHTOWERS_DEFAULT_OPERATIONAL_STATE,
): HistoricWatchtowersSnapshot {
  const out: HistoricWatchtowersSnapshot = {
    isConstructed: false,
    watchMode: 'beacon_patrol',
    masonryWeatheringPercent: 0,
    needsMasonryRestoration: false,
    efficiencyFactor: 0,
    hasDomeMinaretHorizonSynergy: false,
    hasCitadelWatchtowerRingSynergy: false,
    hasEagleCounterespionageSynergy: false,
    urbanSecurityBonusRatio: 0,
    urbanSecurityBonusPercent: 0,
    earlyWarningBonusRatio: 0,
    earlyWarningBonusPercent: 0,
    conspiracyNeutralizationRatio: 0,
    conspiracyNeutralizationPercent: 0,
    defenseIntegrityBonusRatio: 0,
    defenseIntegrityBonusPercent: 0,
    publicMoraleBonusPoints: 0,
    masonryWeatheringRatePerTick: 0,
  };
  return computeHistoricWatchtowersSnapshotInto(out, save, operational);
}

const _watchtowersScratchSnapshot: HistoricWatchtowersSnapshot = {
  isConstructed: false,
  watchMode: 'beacon_patrol',
  masonryWeatheringPercent: 0,
  needsMasonryRestoration: false,
  efficiencyFactor: 0,
  hasDomeMinaretHorizonSynergy: false,
  hasCitadelWatchtowerRingSynergy: false,
  hasEagleCounterespionageSynergy: false,
  urbanSecurityBonusRatio: 0,
  urbanSecurityBonusPercent: 0,
  earlyWarningBonusRatio: 0,
  earlyWarningBonusPercent: 0,
  conspiracyNeutralizationRatio: 0,
  conspiracyNeutralizationPercent: 0,
  defenseIntegrityBonusRatio: 0,
  defenseIntegrityBonusPercent: 0,
  publicMoraleBonusPoints: 0,
  masonryWeatheringRatePerTick: 0,
};

/**
 * اعمال افزایش استحکام دفاعی شهر توسط برج‌های دیده‌بانی و مناره (با سقف نسبت ۴۵٪).
 */
export function applyHistoricWatchtowersDefenseBonus(
  baseDefensePower: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: HistoricWatchtowersOperationalState = HISTORIC_WATCHTOWERS_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(baseDefensePower);
  if (safeBase === 0 || !isHistoricWatchtowersConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeHistoricWatchtowersSnapshotInto(
    _watchtowersScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.defenseIntegrityBonusRatio <= 0) {
    return safeBase;
  }
  return (
    Math.round(
      Math.min(
        Number.MAX_SAFE_INTEGER,
        safeBase * (1 + snapshot.defenseIntegrityBonusRatio),
      ) * 1000,
    ) / 1000
  );
}

/**
 * کاهش خسارت غافلگیری و حملات دشمن با شبکه هشدار زودهنگام پیام نوری (با سقف کاهش ۶۰٪).
 */
export function applyHistoricWatchtowersEarlyWarningDamageReduction(
  incomingDamage: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: HistoricWatchtowersOperationalState = HISTORIC_WATCHTOWERS_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(incomingDamage);
  if (safeBase === 0 || !isHistoricWatchtowersConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeHistoricWatchtowersSnapshotInto(
    _watchtowersScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.earlyWarningBonusRatio <= 0) {
    return safeBase;
  }
  const multiplier = Math.max(0.4, 1 - snapshot.earlyWarningBonusRatio);
  return Math.round(safeBase * multiplier * 1000) / 1000;
}

/**
 * کاهش اثر توطئه‌های داخلی و افت بحران/نارضایتی شهری (با سقف مهار ۵۵٪).
 */
export function applyHistoricWatchtowersConspiracyShield(
  baseUnrestOrPenalty: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: HistoricWatchtowersOperationalState = HISTORIC_WATCHTOWERS_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(baseUnrestOrPenalty);
  if (safeBase === 0 || !isHistoricWatchtowersConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeHistoricWatchtowersSnapshotInto(
    _watchtowersScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.conspiracyNeutralizationRatio <= 0) {
    return safeBase;
  }
  const multiplier = Math.max(0.45, 1 - snapshot.conspiracyNeutralizationRatio);
  return Math.round(safeBase * multiplier * 1000) / 1000;
}

/**
 * اعمال افزایش امتیاز امنیت شهری (با سقف ۱۰۰).
 */
export function applyHistoricWatchtowersSecurityBonus(
  baseSecurityPct: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: HistoricWatchtowersOperationalState = HISTORIC_WATCHTOWERS_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseSecurityPct, 0, HISTORIC_WATCHTOWERS_MAX_MORALE_SCORE, 0);
  if (!isHistoricWatchtowersConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeHistoricWatchtowersSnapshotInto(
    _watchtowersScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.urbanSecurityBonusRatio <= 0) {
    return safeBase;
  }
  return clampFinite(
    safeBase * (1 + snapshot.urbanSecurityBonusRatio),
    0,
    HISTORIC_WATCHTOWERS_MAX_MORALE_SCORE,
    safeBase,
  );
}

/**
 * اعمال امتیاز روحیه امنیت شهری برج‌های دیده‌بانی و مناره (با سقف ۱۰۰).
 */
export function applyHistoricWatchtowersMoraleBonus(
  baseMoralePct: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: HistoricWatchtowersOperationalState = HISTORIC_WATCHTOWERS_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseMoralePct, 0, HISTORIC_WATCHTOWERS_MAX_MORALE_SCORE, 0);
  if (!isHistoricWatchtowersConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeHistoricWatchtowersSnapshotInto(
    _watchtowersScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.publicMoraleBonusPoints <= 0) {
    return safeBase;
  }
  return clampFinite(
    safeBase + snapshot.publicMoraleBonusPoints,
    0,
    HISTORIC_WATCHTOWERS_MAX_MORALE_SCORE,
    safeBase,
  );
}

/**
 * پیشروی یک تیک فرسایش آجرکاری برج‌های دیده‌بانی و مناره (نصف شدن نرخ در هم‌افزایی با گنبد سلطانیه).
 */
export function advanceHistoricWatchtowersWeatheringTick(
  operational: HistoricWatchtowersOperationalState,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): HistoricWatchtowersOperationalState {
  const safeMode = isHistoricWatchtowersMode(operational?.watchMode)
    ? operational.watchMode
    : 'beacon_patrol';
  const currentWeathering =
    Math.round(clampFinite(Number(operational?.masonryWeatheringPercent), 0, 100, 0) * 10) / 10;

  if (!isHistoricWatchtowersConstructed(save)) {
    return {
      watchMode: safeMode,
      masonryWeatheringPercent: currentWeathering,
    };
  }

  const preset = HISTORIC_WATCHTOWERS_MODE_PRESETS[safeMode];
  const hasDomeMinaretHorizonSynergy = Boolean(
    save?.unlockedMonuments?.[SOLTANIYEH_DOME_MONUMENT_ID],
  );
  const delta = hasDomeMinaretHorizonSynergy
    ? Math.round(preset.masonryWeatheringRatePerTick * 0.5 * 10) / 10
    : preset.masonryWeatheringRatePerTick;
  const nextWeathering =
    Math.round(clampFinite(currentWeathering + delta, 0, 100, 0) * 10) / 10;

  return {
    watchMode: preset.id,
    masonryWeatheringPercent: nextWeathering,
  };
}

/**
 * احداث اتمیک برج‌های دیده‌بانی و مناره در فایل ذخیره ایران‌شهر با کسر واقعی هزینه رجیستری.
 */
export function constructHistoricWatchtowers(
  save: IranShahrSaveData,
): IranShahrMonumentBuildResult {
  const spec = getIranShahrMonumentById(HISTORIC_WATCHTOWERS_MONUMENT_ID);
  const cost = spec?.baseCost ?? { gold: 130, energy: 60, stone: 220 };
  return buildIranShahrMonumentInSave(save, HISTORIC_WATCHTOWERS_MONUMENT_ID, cost);
}
