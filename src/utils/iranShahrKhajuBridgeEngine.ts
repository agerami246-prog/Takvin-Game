/**
 * @file iranShahrKhajuBridgeEngine.ts
 * @description Pure deterministic engine for Khaju Bridge / Si-o-se-pol (پل خواجو / سی‌وسه‌پل)
 * (Iran-Shahr Planet, Roadmap 3, Phase 20 — Wave 3: Glory & Defense Finale, Milestone 100/200).
 * Features:
 * - Atomic construction with exact registry cost (id: 'khaju_bridge', gold: 240, energy: 90, stone: 400).
 * - 3-mode tactical hydraulic & urban dilemma ('sluice_balance', 'floodgate_barrier', 'lantern_promenade'):
 *   1) 'sluice_balance' (تنظیم دریچه‌ها — متعادل): +24% flood mitigation, +18% district mobility & productivity, +8 citizen happiness, +2%/tick sluice silt.
 *   2) 'floodgate_barrier' (بند سیل‌گیر): +40% flood mitigation, +22% live crisis mitigation boost, +10% district mobility, +4 citizen happiness, +5%/tick sluice silt.
 *   3) 'lantern_promenade' (تفرجگاه و آوای شبانه): +12% flood mitigation, +14% district mobility, +14 citizen happiness, +12% promenade gold bonus, 0%/tick sluice silt.
 * - Sluice silt accumulation management (0-100%, dredging warning >= 65%, efficiency floor >= 0.6 to prevent soft-locks).
 * - Real synergies with prior monuments (exact IDs from iranplanetRegistry.ts):
 *   - Shushtar Watermills ('shushtar_watermills'): River Mastery (+12% flood mitigation capped at 60% & halved silt accumulation rate).
 *   - Pasargadae Garden ('pasargadae_garden'): Riverside Garden (+6 citizen happiness capped at 100 & +10% crisis welfare stability).
 *   - Grand Bazaar ('grand_bazaar') + Shah Abbasi Caravanserai ('shah_abbasi_caravanserai'): Safavid Capital (+14% local gold prosperity & +10% district mobility/productivity).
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
import { BAZAAR_TIMCHEH_MONUMENT_ID } from './iranShahrBazaarTimchehEngine';
import { CARAVANSERAI_MONUMENT_ID } from './iranShahrCaravanseraiEngine';

export const KHAJU_BRIDGE_MONUMENT_ID = 'khaju_bridge' as const;
export const KHAJU_BRIDGE_STORAGE_KEY = 'takvin_iranshahr_khaju_bridge_op_v1';
export const KHAJU_BRIDGE_MIN_EFFICIENCY_FLOOR = 0.6;
export const KHAJU_BRIDGE_DREDGE_THRESHOLD_PERCENT = 65;
export const KHAJU_BRIDGE_MAX_FLOOD_MITIGATION_RATIO = 0.6;

export type KhajuBridgeMode =
  | 'sluice_balance'
  | 'floodgate_barrier'
  | 'lantern_promenade';

export interface KhajuBridgeModePreset {
  readonly id: KhajuBridgeMode;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly floodMitigationRatio: number;
  readonly crisisMitigationBoostRatio: number;
  readonly districtMobilityBonusRatio: number;
  readonly happinessBonusPoints: number;
  readonly promenadeGoldBonusRatio: number;
  readonly siltAccumulationRatePerTick: number;
}

export interface KhajuBridgeOperationalState {
  bridgeMode: KhajuBridgeMode;
  sluiceSiltPercent: number; // 0 تا 100، پیش‌فرض 0
}

export interface KhajuBridgeSnapshot {
  isConstructed: boolean;
  bridgeMode: KhajuBridgeMode;
  sluiceSiltPercent: number;
  needsSluiceDredging: boolean;
  efficiencyFactor: number; // 0.6 تا 1.0 (هنگام ساخته‌نشدن 0)
  hasRiverMasterySynergy: boolean; // سازه‌های آبی شوشتر + پل خواجو
  hasRiversideGardenSynergy: boolean; // پاسارگاد و باغ ایرانی + پل خواجو
  hasSafavidCapitalSynergy: boolean; // بازار سرپوشیده + کاروانسرای شاه‌عباسی + پل خواجو
  floodMitigationRatio: number;
  floodMitigationPercent: number;
  crisisMitigationBoostRatio: number;
  crisisMitigationBoostPercent: number;
  districtMobilityBonusRatio: number;
  districtMobilityBonusPercent: number;
  happinessBonusPoints: number;
  welfareStabilityBonusRatio: number;
  welfareStabilityBonusPercent: number;
  promenadeGoldBonusRatio: number;
  promenadeGoldBonusPercent: number;
  siltAccumulationRatePerTick: number;
}

export const KHAJU_BRIDGE_MODE_PRESETS: Readonly<
  Record<KhajuBridgeMode, KhajuBridgeModePreset>
> = {
  sluice_balance: {
    id: 'sluice_balance',
    titleFa: 'تنظیم دریچه‌ها (متعادل)',
    subtitleFa:
      'تراز هوشمند دریچه‌های طبقه پایین؛ مهار متعادل سیلاب، اتصال روان محله‌ها و نشاط پایدار شهروندان',
    floodMitigationRatio: 0.24,
    crisisMitigationBoostRatio: 0,
    districtMobilityBonusRatio: 0.18,
    happinessBonusPoints: 8,
    promenadeGoldBonusRatio: 0,
    siltAccumulationRatePerTick: 2,
  },
  floodgate_barrier: {
    id: 'floodgate_barrier',
    titleFa: 'بند سیل‌گیر',
    subtitleFa:
      'بستن نسبی دهانه‌ها و تقویت آب‌شکن‌ها؛ بیشترین مهار سیلاب، کاهش خسارت بحران‌های آبی و شتاب مهار بحران',
    floodMitigationRatio: 0.4,
    crisisMitigationBoostRatio: 0.22,
    districtMobilityBonusRatio: 0.1,
    happinessBonusPoints: 4,
    promenadeGoldBonusRatio: 0,
    siltAccumulationRatePerTick: 5,
  },
  lantern_promenade: {
    id: 'lantern_promenade',
    titleFa: 'تفرجگاه و آوای شبانه',
    subtitleFa:
      'گشودن رواق‌های طبقه بالا و شاه‌نشین با فانوس‌های شبانه؛ جهش نشاط عمومی و رونق درآمد محلی بدون رسوب دریچه',
    floodMitigationRatio: 0.12,
    crisisMitigationBoostRatio: 0,
    districtMobilityBonusRatio: 0.14,
    happinessBonusPoints: 14,
    promenadeGoldBonusRatio: 0.12,
    siltAccumulationRatePerTick: 0,
  },
};

export const KHAJU_BRIDGE_DEFAULT_OPERATIONAL_STATE: Readonly<KhajuBridgeOperationalState> = {
  bridgeMode: 'sluice_balance',
  sluiceSiltPercent: 0,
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

export function isKhajuBridgeMode(value: unknown): value is KhajuBridgeMode {
  return (
    value === 'sluice_balance' ||
    value === 'floodgate_barrier' ||
    value === 'lantern_promenade'
  );
}

export function isKhajuBridgeConstructed(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): boolean {
  return Boolean(save?.unlockedMonuments?.[KHAJU_BRIDGE_MONUMENT_ID]);
}

export function getKhajuBridgeStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(KHAJU_BRIDGE_STORAGE_KEY, saveId);
}

export function sanitizeKhajuBridgeOperationalState(
  raw: unknown,
): KhajuBridgeOperationalState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      bridgeMode: KHAJU_BRIDGE_DEFAULT_OPERATIONAL_STATE.bridgeMode,
      sluiceSiltPercent: KHAJU_BRIDGE_DEFAULT_OPERATIONAL_STATE.sluiceSiltPercent,
    };
  }
  const parsed = raw as Partial<KhajuBridgeOperationalState>;
  return {
    bridgeMode: isKhajuBridgeMode(parsed.bridgeMode)
      ? parsed.bridgeMode
      : 'sluice_balance',
    sluiceSiltPercent:
      Math.round(clampFinite(Number(parsed.sluiceSiltPercent), 0, 100, 0) * 10) / 10,
  };
}

export function loadKhajuBridgeOperationalState(
  saveId?: string | null,
): KhajuBridgeOperationalState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(getKhajuBridgeStorageKey(saveId));
      if (raw) {
        return sanitizeKhajuBridgeOperationalState(JSON.parse(raw));
      }
    }
  } catch {
    // fallback to safe default
  }
  return {
    bridgeMode: KHAJU_BRIDGE_DEFAULT_OPERATIONAL_STATE.bridgeMode,
    sluiceSiltPercent: KHAJU_BRIDGE_DEFAULT_OPERATIONAL_STATE.sluiceSiltPercent,
  };
}

export function saveKhajuBridgeOperationalState(
  state: KhajuBridgeOperationalState,
  saveId?: string | null,
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const clean = sanitizeKhajuBridgeOperationalState(state);
      window.localStorage.setItem(getKhajuBridgeStorageKey(saveId), JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT, { detail: clean }));
    }
  } catch {
    // ignore storage write errors
  }
}

/**
 * لایروبی دریچه‌های پل خواجو و بازگرداندن رسوب به صفر درصد.
 */
export function dredgeKhajuSluices(
  operational: KhajuBridgeOperationalState,
): KhajuBridgeOperationalState {
  return {
    bridgeMode: isKhajuBridgeMode(operational?.bridgeMode)
      ? operational.bridgeMode
      : 'sluice_balance',
    sluiceSiltPercent: 0,
  };
}

/**
 * Zero-allocation mutator for hot paths (writes directly into a pre-allocated snapshot object).
 */
export function computeKhajuBridgeSnapshotInto(
  out: KhajuBridgeSnapshot,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: KhajuBridgeOperationalState = KHAJU_BRIDGE_DEFAULT_OPERATIONAL_STATE,
): KhajuBridgeSnapshot {
  const unlocked = save?.unlockedMonuments;
  const constructed = Boolean(unlocked?.[KHAJU_BRIDGE_MONUMENT_ID]);
  const mode: KhajuBridgeMode = isKhajuBridgeMode(operational?.bridgeMode)
    ? operational.bridgeMode
    : 'sluice_balance';
  const rawSilt = clampFinite(Number(operational?.sluiceSiltPercent), 0, 100, 0);
  const silt = Math.round(rawSilt * 10) / 10;

  out.isConstructed = constructed;
  out.bridgeMode = mode;
  out.sluiceSiltPercent = constructed ? silt : 0;

  if (!constructed) {
    out.needsSluiceDredging = false;
    out.efficiencyFactor = 0;
    out.hasRiverMasterySynergy = false;
    out.hasRiversideGardenSynergy = false;
    out.hasSafavidCapitalSynergy = false;
    out.floodMitigationRatio = 0;
    out.floodMitigationPercent = 0;
    out.crisisMitigationBoostRatio = 0;
    out.crisisMitigationBoostPercent = 0;
    out.districtMobilityBonusRatio = 0;
    out.districtMobilityBonusPercent = 0;
    out.happinessBonusPoints = 0;
    out.welfareStabilityBonusRatio = 0;
    out.welfareStabilityBonusPercent = 0;
    out.promenadeGoldBonusRatio = 0;
    out.promenadeGoldBonusPercent = 0;
    out.siltAccumulationRatePerTick = 0;
    return out;
  }

  const preset = KHAJU_BRIDGE_MODE_PRESETS[mode];
  const needsSluiceDredging = silt >= KHAJU_BRIDGE_DREDGE_THRESHOLD_PERCENT;

  // ضریب بازدهی با افزایش رسوب کاهش می‌یابد اما هرگز از ۰.۶ کمتر نمی‌شود (ضد Soft-Lock)
  const rawEfficiency = 1.0 - 0.4 * (silt / 100);
  const efficiencyFactor =
    Math.round(
      Math.max(KHAJU_BRIDGE_MIN_EFFICIENCY_FLOOR, Math.min(1.0, rawEfficiency)) * 1000,
    ) / 1000;

  // هم‌افزایی‌های واقعی با بناهای پیشین
  const hasRiverMasterySynergy = Boolean(unlocked?.[SHUSHTAR_MONUMENT_ID]);
  const hasRiversideGardenSynergy = Boolean(unlocked?.[PASARGADAE_MONUMENT_ID]);
  const hasSafavidCapitalSynergy = Boolean(
    unlocked?.[BAZAAR_TIMCHEH_MONUMENT_ID] && unlocked?.[CARAVANSERAI_MONUMENT_ID],
  );

  const totalFloodMitigationRatio =
    Math.round(
      Math.min(
        KHAJU_BRIDGE_MAX_FLOOD_MITIGATION_RATIO,
        Math.max(
          0,
          preset.floodMitigationRatio * efficiencyFactor +
            (hasRiverMasterySynergy ? 0.12 : 0),
        ),
      ) * 1000,
    ) / 1000;

  const totalCrisisMitigationBoostRatio =
    Math.round(
      Math.max(0, preset.crisisMitigationBoostRatio * efficiencyFactor) * 1000,
    ) / 1000;

  const totalDistrictMobilityRatio =
    Math.round(
      Math.max(
        0,
        preset.districtMobilityBonusRatio * efficiencyFactor +
          (hasSafavidCapitalSynergy ? 0.1 : 0),
      ) * 1000,
    ) / 1000;

  const totalHappinessBonusPoints =
    Math.round(preset.happinessBonusPoints * efficiencyFactor) +
    (hasRiversideGardenSynergy ? 6 : 0);

  const welfareStabilityBonusRatio = hasRiversideGardenSynergy ? 0.1 : 0;

  const totalPromenadeGoldRatio =
    Math.round(
      Math.max(
        0,
        preset.promenadeGoldBonusRatio * efficiencyFactor +
          (hasSafavidCapitalSynergy ? 0.14 : 0),
      ) * 1000,
    ) / 1000;

  const siltRate = hasRiverMasterySynergy
    ? Math.round(preset.siltAccumulationRatePerTick * 0.5 * 10) / 10
    : preset.siltAccumulationRatePerTick;

  out.needsSluiceDredging = needsSluiceDredging;
  out.efficiencyFactor = efficiencyFactor;
  out.hasRiverMasterySynergy = hasRiverMasterySynergy;
  out.hasRiversideGardenSynergy = hasRiversideGardenSynergy;
  out.hasSafavidCapitalSynergy = hasSafavidCapitalSynergy;
  out.floodMitigationRatio = totalFloodMitigationRatio;
  out.floodMitigationPercent = Math.round(totalFloodMitigationRatio * 100);
  out.crisisMitigationBoostRatio = totalCrisisMitigationBoostRatio;
  out.crisisMitigationBoostPercent = Math.round(totalCrisisMitigationBoostRatio * 100);
  out.districtMobilityBonusRatio = totalDistrictMobilityRatio;
  out.districtMobilityBonusPercent = Math.round(totalDistrictMobilityRatio * 100);
  out.happinessBonusPoints = totalHappinessBonusPoints;
  out.welfareStabilityBonusRatio = welfareStabilityBonusRatio;
  out.welfareStabilityBonusPercent = Math.round(welfareStabilityBonusRatio * 100);
  out.promenadeGoldBonusRatio = totalPromenadeGoldRatio;
  out.promenadeGoldBonusPercent = Math.round(totalPromenadeGoldRatio * 100);
  out.siltAccumulationRatePerTick = siltRate;

  return out;
}

export function computeKhajuBridgeSnapshot(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: KhajuBridgeOperationalState = KHAJU_BRIDGE_DEFAULT_OPERATIONAL_STATE,
): KhajuBridgeSnapshot {
  const out: KhajuBridgeSnapshot = {
    isConstructed: false,
    bridgeMode: 'sluice_balance',
    sluiceSiltPercent: 0,
    needsSluiceDredging: false,
    efficiencyFactor: 0,
    hasRiverMasterySynergy: false,
    hasRiversideGardenSynergy: false,
    hasSafavidCapitalSynergy: false,
    floodMitigationRatio: 0,
    floodMitigationPercent: 0,
    crisisMitigationBoostRatio: 0,
    crisisMitigationBoostPercent: 0,
    districtMobilityBonusRatio: 0,
    districtMobilityBonusPercent: 0,
    happinessBonusPoints: 0,
    welfareStabilityBonusRatio: 0,
    welfareStabilityBonusPercent: 0,
    promenadeGoldBonusRatio: 0,
    promenadeGoldBonusPercent: 0,
    siltAccumulationRatePerTick: 0,
  };
  return computeKhajuBridgeSnapshotInto(out, save, operational);
}

const _khajuBridgeScratchSnapshot: KhajuBridgeSnapshot = {
  isConstructed: false,
  bridgeMode: 'sluice_balance',
  sluiceSiltPercent: 0,
  needsSluiceDredging: false,
  efficiencyFactor: 0,
  hasRiverMasterySynergy: false,
  hasRiversideGardenSynergy: false,
  hasSafavidCapitalSynergy: false,
  floodMitigationRatio: 0,
  floodMitigationPercent: 0,
  crisisMitigationBoostRatio: 0,
  crisisMitigationBoostPercent: 0,
  districtMobilityBonusRatio: 0,
  districtMobilityBonusPercent: 0,
  happinessBonusPoints: 0,
  welfareStabilityBonusRatio: 0,
  welfareStabilityBonusPercent: 0,
  promenadeGoldBonusRatio: 0,
  promenadeGoldBonusPercent: 0,
  siltAccumulationRatePerTick: 0,
};

/**
 * کاهش خسارت سیلاب و بحران‌های آبی از طریق پل خواجو (با سقف منطقی ۶۰٪).
 * ایمن در برابر NaN، بی‌نهایت و مقادیر منفی.
 */
export function applyKhajuBridgeFloodDamageReduction(
  baseDamage: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: KhajuBridgeOperationalState = KHAJU_BRIDGE_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(baseDamage);
  if (safeBase === 0 || !isKhajuBridgeConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeKhajuBridgeSnapshotInto(
    _khajuBridgeScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.floodMitigationRatio <= 0) {
    return safeBase;
  }
  return Math.max(
    0,
    Math.round(safeBase * (1 - snapshot.floodMitigationRatio) * 1000) / 1000,
  );
}

/**
 * شتاب مهار بحران زنده در حالت «بند سیل‌گیر» پل خواجو.
 */
export function applyKhajuBridgeCrisisMitigationBoost(
  baseProgressBoost: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: KhajuBridgeOperationalState = KHAJU_BRIDGE_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(baseProgressBoost);
  if (safeBase === 0 || !isKhajuBridgeConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeKhajuBridgeSnapshotInto(
    _khajuBridgeScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.crisisMitigationBoostRatio <= 0) {
    return safeBase;
  }
  return Math.round(
    Math.min(Number.MAX_SAFE_INTEGER, safeBase * (1 + snapshot.crisisMitigationBoostRatio)) * 1000,
  ) / 1000;
}

/**
 * اعمال شتاب اتصال و بهره‌وری محله‌ها از طریق پل خواجو.
 */
export function applyKhajuBridgeMobilityBonus(
  baseProductionOrSpeed: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: KhajuBridgeOperationalState = KHAJU_BRIDGE_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(baseProductionOrSpeed);
  if (safeBase === 0 || !isKhajuBridgeConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeKhajuBridgeSnapshotInto(
    _khajuBridgeScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.districtMobilityBonusRatio <= 0) {
    return safeBase;
  }
  return Math.round(
    Math.min(Number.MAX_SAFE_INTEGER, safeBase * (1 + snapshot.districtMobilityBonusRatio)) * 1000,
  ) / 1000;
}

/**
 * اعمال امتیاز نشاط شهروندان پل خواجو (با سقف کل نشاط ۱۰۰).
 */
export function applyKhajuBridgeHappinessBonus(
  baseHappinessPct: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: KhajuBridgeOperationalState = KHAJU_BRIDGE_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = Math.max(
    0,
    Math.min(100, Math.round(clampFinite(baseHappinessPct, 0, 100, 0))),
  );
  if (!isKhajuBridgeConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeKhajuBridgeSnapshotInto(
    _khajuBridgeScratchSnapshot,
    save,
    operational,
  );
  return Math.min(100, Math.max(0, safeBase + snapshot.happinessBonusPoints));
}

/**
 * کاهش افت رفاه و روحیه در بحران هنگام هم‌افزایی «چهارباغ و زاینده‌رود» (پاسارگاد + پل خواجو).
 */
export function applyKhajuBridgeWelfareCrisisStability(
  baseMoralePenalty: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: KhajuBridgeOperationalState = KHAJU_BRIDGE_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(baseMoralePenalty);
  if (safeBase === 0 || !isKhajuBridgeConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeKhajuBridgeSnapshotInto(
    _khajuBridgeScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.welfareStabilityBonusRatio <= 0) {
    return safeBase;
  }
  return Math.max(
    0,
    Math.round(safeBase * (1 - snapshot.welfareStabilityBonusRatio) * 1000) / 1000,
  );
}

/**
 * اعمال رونق محلی و درآمد طلای تفرجگاه و آوای شبانه (و هم‌افزایی نگین صفوی).
 */
export function applyKhajuBridgePromenadeGoldBonus(
  baseGoldRate: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: KhajuBridgeOperationalState = KHAJU_BRIDGE_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = sanitizeNonNegativeFinite(baseGoldRate);
  if (safeBase === 0 || !isKhajuBridgeConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeKhajuBridgeSnapshotInto(
    _khajuBridgeScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.promenadeGoldBonusRatio <= 0) {
    return safeBase;
  }
  return Math.round(
    Math.min(Number.MAX_SAFE_INTEGER, safeBase * (1 + snapshot.promenadeGoldBonusRatio)) * 1000,
  ) / 1000;
}

/**
 * پیشروی یک تیک رسوب‌گیری دریچه‌های پل خواجو (نصف شدن نرخ در هم‌افزایی با سازه‌های آبی شوشتر).
 */
export function advanceKhajuBridgeSiltTick(
  operational: KhajuBridgeOperationalState,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): KhajuBridgeOperationalState {
  const safeMode = isKhajuBridgeMode(operational?.bridgeMode)
    ? operational.bridgeMode
    : 'sluice_balance';
  const currentSilt =
    Math.round(clampFinite(Number(operational?.sluiceSiltPercent), 0, 100, 0) * 10) / 10;

  if (!isKhajuBridgeConstructed(save)) {
    return {
      bridgeMode: safeMode,
      sluiceSiltPercent: currentSilt,
    };
  }

  const preset = KHAJU_BRIDGE_MODE_PRESETS[safeMode];
  const hasRiverMasterySynergy = Boolean(save?.unlockedMonuments?.[SHUSHTAR_MONUMENT_ID]);
  const delta = hasRiverMasterySynergy
    ? Math.round(preset.siltAccumulationRatePerTick * 0.5 * 10) / 10
    : preset.siltAccumulationRatePerTick;
  const nextSilt =
    Math.round(clampFinite(currentSilt + delta, 0, 100, 0) * 10) / 10;

  return {
    bridgeMode: preset.id,
    sluiceSiltPercent: nextSilt,
  };
}

/**
 * احداث اتمیک پل خواجو / سی‌وسه‌پل در فایل ذخیره ایران‌شهر با کسر واقعی هزینه رجیستری.
 */
export function constructKhajuBridge(
  save: IranShahrSaveData,
): IranShahrMonumentBuildResult {
  const spec = getIranShahrMonumentById(KHAJU_BRIDGE_MONUMENT_ID);
  const cost = spec?.baseCost ?? { gold: 240, energy: 90, stone: 400 };
  return buildIranShahrMonumentInSave(save, KHAJU_BRIDGE_MONUMENT_ID, cost);
}
