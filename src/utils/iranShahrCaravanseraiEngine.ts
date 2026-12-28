/**
 * @file iranShahrCaravanseraiEngine.ts
 * @description Pure deterministic engine for Shah Abbasi Caravanserai (کاروانسرای شاه‌عباسی)
 * (Iran-Shahr Planet, Roadmap 3, Phase 19 — Wave 3: Glory & Defense).
 * Features:
 * - Atomic construction with exact registry cost (id: 'shah_abbasi_caravanserai', gold: 180, energy: 60, stone: 300).
 * - 3-mode tactical hospitality dilemma ('silk_road_inn', 'merchant_caravan_hub', 'travelers_rumor_court'):
 *   1) 'silk_road_inn' (رباط راه ابریشم — متعادل): +18% trade discount, +22% rare travelers & rumors, +12% transit gold, +2%/tick depletion.
 *   2) 'merchant_caravan_hub' (توقفگاه بازرگانان): +28% trade discount, +12% rare travelers, +26% transit gold, +5%/tick depletion.
 *   3) 'travelers_rumor_court' (محفل مسافران و راویان): +10% trade discount, +34% rare travelers & dungeon rumors, +14% rumor wisdom, 0%/tick depletion.
 * - Provisions depletion management (0-100%, warning >= 65%, efficiency floor >= 0.6 to prevent soft-locks).
 * - Real synergies with prior monuments (exact IDs from iranplanetRegistry.ts):
 *   - Grand Bazaar ('grand_bazaar'): Silk Road Network (+10% trade discount capped at 45%, +14% transit gold, halved depletion rate).
 *   - Bam Citadel ('bam_citadel'): Safe Desert Route (+15% transit gold stability & reduced negative crisis effect on trade).
 *   - Alamut Castle ('alamut_castle'): Rumor Intel Network (+18% rare travelers & dungeon rumor/exploration bonus).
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
import { BAZAAR_TIMCHEH_MONUMENT_ID } from './iranShahrBazaarTimchehEngine';
import { ARG_BAM_MONUMENT_ID } from './iranShahrArgBamEngine';
import { ALAMUT_MONUMENT_ID } from './iranShahrAlamutEngine';

export const CARAVANSERAI_MONUMENT_ID = 'shah_abbasi_caravanserai' as const;
export const CARAVANSERAI_STORAGE_KEY = 'takvin_iranshahr_caravanserai_op_v1';
export const CARAVANSERAI_MIN_EFFICIENCY_FLOOR = 0.6;
export const CARAVANSERAI_PROVISIONS_WARNING_PERCENT = 65;
export const CARAVANSERAI_MAX_TRADE_DISCOUNT_RATIO = 0.45;
export const CARAVANSERAI_MAX_RARE_TRAVELER_BONUS_RATIO = 0.75;
export const CARAVANSERAI_MAX_TRANSIT_GOLD_BONUS_RATIO = 0.75;
export const CARAVANSERAI_MAX_RUMOR_WISDOM_BONUS_RATIO = 0.35;
export const CARAVANSERAI_MAX_CRISIS_TRADE_PROTECTION_RATIO = 0.3;

export type CaravanseraiMode =
  | 'silk_road_inn'
  | 'merchant_caravan_hub'
  | 'travelers_rumor_court';

export interface CaravanseraiPreset {
  readonly id: CaravanseraiMode;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly tradeDiscountRatio: number;
  readonly rareTravelerBonusRatio: number;
  readonly transitGoldBonusRatio: number;
  readonly rumorWisdomBonusRatio: number;
  readonly provisionsDepletionRatePerTick: number;
}

export interface CaravanseraiOperationalState {
  caravanseraiMode: CaravanseraiMode;
  provisionsDepletionPercent: number; // 0 تا 100، پیش‌فرض 0
}

export interface CaravanseraiSnapshot {
  isConstructed: boolean;
  caravanseraiMode: CaravanseraiMode;
  provisionsDepletionPercent: number;
  needsProvisionsRestock: boolean;
  efficiencyFactor: number; // 0.6 تا 1.0 (هنگام ساخته‌نشدن 0)
  hasSilkRoadNetworkSynergy: boolean; // بازار سرپوشیده + کاروانسرا
  hasSafeDesertRouteSynergy: boolean; // ارگ بم + کاروانسرا
  hasRumorIntelSynergy: boolean; // دژ الموت + کاروانسرا
  tradeDiscountRatio: number;
  tradeDiscountPercent: number;
  rareTravelerBonusRatio: number;
  rareTravelerBonusPercent: number;
  transitGoldBonusRatio: number;
  transitGoldBonusPercent: number;
  rumorWisdomBonusRatio: number;
  rumorWisdomBonusPercent: number;
  crisisTradeProtectionRatio: number;
  crisisTradeProtectionPercent: number;
  provisionsDepletionRatePerTick: number;
}

export const CARAVANSERAI_MODE_PRESETS: Readonly<
  Record<CaravanseraiMode, CaravanseraiPreset>
> = {
  silk_road_inn: {
    id: 'silk_road_inn',
    titleFa: 'رباط راه ابریشم (متعادل)',
    subtitleFa:
      'پذیرایی منظم از کاروان‌ها و مسافران؛ تخفیف متعادل در مبادلات، جذب مسافران نادر و درآمد پایدار از گذر کاروان‌ها',
    tradeDiscountRatio: 0.18,
    rareTravelerBonusRatio: 0.22,
    transitGoldBonusRatio: 0.12,
    rumorWisdomBonusRatio: 0,
    provisionsDepletionRatePerTick: 2,
  },
  merchant_caravan_hub: {
    id: 'merchant_caravan_hub',
    titleFa: 'توقفگاه بازرگانان',
    subtitleFa:
      'تمرکز بر باراندازها و قراردادهای عمده؛ بیشترین تخفیف تجاری و درآمد کاروان‌های گذری با مصرف سریع‌تر تدارکات',
    tradeDiscountRatio: 0.28,
    rareTravelerBonusRatio: 0.12,
    transitGoldBonusRatio: 0.26,
    rumorWisdomBonusRatio: 0,
    provisionsDepletionRatePerTick: 5,
  },
  travelers_rumor_court: {
    id: 'travelers_rumor_court',
    titleFa: 'محفل مسافران و راویان',
    subtitleFa:
      'گردهمایی داستان‌گویان و جویندگان اسرار؛ بیشترین شانس مسافران نادر، شایعات اکتشاف و تولید خرد بدون افت تدارکات',
    tradeDiscountRatio: 0.1,
    rareTravelerBonusRatio: 0.34,
    transitGoldBonusRatio: 0,
    rumorWisdomBonusRatio: 0.14,
    provisionsDepletionRatePerTick: 0,
  },
};

export const CARAVANSERAI_DEFAULT_OPERATIONAL_STATE: Readonly<CaravanseraiOperationalState> = {
  caravanseraiMode: 'silk_road_inn',
  provisionsDepletionPercent: 0,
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

export function isCaravanseraiMode(value: unknown): value is CaravanseraiMode {
  return (
    value === 'silk_road_inn' ||
    value === 'merchant_caravan_hub' ||
    value === 'travelers_rumor_court'
  );
}

export function isCaravanseraiConstructed(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): boolean {
  return Boolean(save?.unlockedMonuments?.[CARAVANSERAI_MONUMENT_ID]);
}

export function getCaravanseraiStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(CARAVANSERAI_STORAGE_KEY, saveId);
}

export function sanitizeCaravanseraiOperationalState(
  raw: unknown,
): CaravanseraiOperationalState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      caravanseraiMode: CARAVANSERAI_DEFAULT_OPERATIONAL_STATE.caravanseraiMode,
      provisionsDepletionPercent:
        CARAVANSERAI_DEFAULT_OPERATIONAL_STATE.provisionsDepletionPercent,
    };
  }
  const parsed = raw as Partial<CaravanseraiOperationalState>;
  return {
    caravanseraiMode: isCaravanseraiMode(parsed.caravanseraiMode)
      ? parsed.caravanseraiMode
      : 'silk_road_inn',
    provisionsDepletionPercent:
      Math.round(clampFinite(Number(parsed.provisionsDepletionPercent), 0, 100, 0) * 10) / 10,
  };
}

export function loadCaravanseraiOperationalState(
  saveId?: string | null,
): CaravanseraiOperationalState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(getCaravanseraiStorageKey(saveId));
      if (raw) {
        return sanitizeCaravanseraiOperationalState(JSON.parse(raw));
      }
    }
  } catch {
    // fallback to safe default
  }
  return {
    caravanseraiMode: CARAVANSERAI_DEFAULT_OPERATIONAL_STATE.caravanseraiMode,
    provisionsDepletionPercent:
      CARAVANSERAI_DEFAULT_OPERATIONAL_STATE.provisionsDepletionPercent,
  };
}

export function saveCaravanseraiOperationalState(
  state: CaravanseraiOperationalState,
  saveId?: string | null,
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const clean = sanitizeCaravanseraiOperationalState(state);
      window.localStorage.setItem(getCaravanseraiStorageKey(saveId), JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT, { detail: clean }));
    }
  } catch {
    // ignore storage write errors
  }
}

/**
 * تأمین مجدد تدارکات مهمان‌سرا و صفر کردن درصد افت تدارکات کاروانسرا.
 */
export function restockCaravanseraiProvisions(
  operational: CaravanseraiOperationalState,
): CaravanseraiOperationalState {
  return {
    caravanseraiMode: isCaravanseraiMode(operational?.caravanseraiMode)
      ? operational.caravanseraiMode
      : 'silk_road_inn',
    provisionsDepletionPercent: 0,
  };
}

/**
 * Zero-allocation mutator for hot paths (writes directly into a pre-allocated snapshot object).
 */
export function computeCaravanseraiSnapshotInto(
  out: CaravanseraiSnapshot,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: CaravanseraiOperationalState = CARAVANSERAI_DEFAULT_OPERATIONAL_STATE,
): CaravanseraiSnapshot {
  const unlocked = save?.unlockedMonuments;
  const constructed = Boolean(unlocked?.[CARAVANSERAI_MONUMENT_ID]);
  const mode: CaravanseraiMode = isCaravanseraiMode(operational?.caravanseraiMode)
    ? operational.caravanseraiMode
    : 'silk_road_inn';
  const rawDepletion = clampFinite(Number(operational?.provisionsDepletionPercent), 0, 100, 0);
  const depletion = Math.round(rawDepletion * 10) / 10;

  out.isConstructed = constructed;
  out.caravanseraiMode = mode;
  out.provisionsDepletionPercent = constructed ? depletion : 0;

  if (!constructed) {
    out.needsProvisionsRestock = false;
    out.efficiencyFactor = 0;
    out.hasSilkRoadNetworkSynergy = false;
    out.hasSafeDesertRouteSynergy = false;
    out.hasRumorIntelSynergy = false;
    out.tradeDiscountRatio = 0;
    out.tradeDiscountPercent = 0;
    out.rareTravelerBonusRatio = 0;
    out.rareTravelerBonusPercent = 0;
    out.transitGoldBonusRatio = 0;
    out.transitGoldBonusPercent = 0;
    out.rumorWisdomBonusRatio = 0;
    out.rumorWisdomBonusPercent = 0;
    out.crisisTradeProtectionRatio = 0;
    out.crisisTradeProtectionPercent = 0;
    out.provisionsDepletionRatePerTick = 0;
    return out;
  }

  const preset = CARAVANSERAI_MODE_PRESETS[mode];
  const needsProvisionsRestock = depletion >= CARAVANSERAI_PROVISIONS_WARNING_PERCENT;

  // ضریب بازدهی با افزایش افت تدارکات کاهش می‌یابد اما هرگز از ۰.۶ کمتر نمی‌شود (ضد Soft-Lock)
  const rawEfficiency = 1.0 - 0.4 * (depletion / 100);
  const efficiencyFactor =
    Math.round(Math.max(CARAVANSERAI_MIN_EFFICIENCY_FLOOR, Math.min(1.0, rawEfficiency)) * 1000) /
    1000;

  // هم‌افزایی‌های واقعی با بناهای پیشین
  const hasSilkRoadNetworkSynergy = Boolean(unlocked?.[BAZAAR_TIMCHEH_MONUMENT_ID]);
  const hasSafeDesertRouteSynergy = Boolean(unlocked?.[ARG_BAM_MONUMENT_ID]);
  const hasRumorIntelSynergy = Boolean(unlocked?.[ALAMUT_MONUMENT_ID]);

  const synergyDiscountBonus = hasSilkRoadNetworkSynergy ? 0.1 : 0;
  const synergyTransitGoldBonus =
    (hasSilkRoadNetworkSynergy ? 0.14 : 0) + (hasSafeDesertRouteSynergy ? 0.15 : 0);
  const synergyRareTravelerBonus = hasRumorIntelSynergy ? 0.18 : 0;
  const crisisTradeProtectionRatio = hasSafeDesertRouteSynergy
    ? Math.min(CARAVANSERAI_MAX_CRISIS_TRADE_PROTECTION_RATIO, 0.15)
    : 0;

  const totalDiscountRatio =
    Math.round(
      Math.min(
        CARAVANSERAI_MAX_TRADE_DISCOUNT_RATIO,
        Math.max(0, preset.tradeDiscountRatio * efficiencyFactor + synergyDiscountBonus),
      ) * 1000,
    ) / 1000;

  const totalRareTravelerRatio =
    Math.round(
      Math.min(
        CARAVANSERAI_MAX_RARE_TRAVELER_BONUS_RATIO,
        Math.max(0, preset.rareTravelerBonusRatio * efficiencyFactor + synergyRareTravelerBonus),
      ) * 1000,
    ) / 1000;

  const totalTransitGoldRatio =
    Math.round(
      Math.min(
        CARAVANSERAI_MAX_TRANSIT_GOLD_BONUS_RATIO,
        Math.max(0, preset.transitGoldBonusRatio * efficiencyFactor + synergyTransitGoldBonus),
      ) * 1000,
    ) / 1000;

  const totalRumorWisdomRatio =
    Math.round(
      Math.min(
        CARAVANSERAI_MAX_RUMOR_WISDOM_BONUS_RATIO,
        Math.max(0, preset.rumorWisdomBonusRatio * efficiencyFactor),
      ) * 1000,
    ) / 1000;

  const provisionsDepletionRatePerTick = hasSilkRoadNetworkSynergy
    ? Math.round(preset.provisionsDepletionRatePerTick * 0.5 * 10) / 10
    : preset.provisionsDepletionRatePerTick;

  out.needsProvisionsRestock = needsProvisionsRestock;
  out.efficiencyFactor = efficiencyFactor;
  out.hasSilkRoadNetworkSynergy = hasSilkRoadNetworkSynergy;
  out.hasSafeDesertRouteSynergy = hasSafeDesertRouteSynergy;
  out.hasRumorIntelSynergy = hasRumorIntelSynergy;
  out.tradeDiscountRatio = totalDiscountRatio;
  out.tradeDiscountPercent = Math.round(totalDiscountRatio * 100);
  out.rareTravelerBonusRatio = totalRareTravelerRatio;
  out.rareTravelerBonusPercent = Math.round(totalRareTravelerRatio * 100);
  out.transitGoldBonusRatio = totalTransitGoldRatio;
  out.transitGoldBonusPercent = Math.round(totalTransitGoldRatio * 100);
  out.rumorWisdomBonusRatio = totalRumorWisdomRatio;
  out.rumorWisdomBonusPercent = Math.round(totalRumorWisdomRatio * 100);
  out.crisisTradeProtectionRatio = crisisTradeProtectionRatio;
  out.crisisTradeProtectionPercent = Math.round(crisisTradeProtectionRatio * 100);
  out.provisionsDepletionRatePerTick = provisionsDepletionRatePerTick;

  return out;
}

export function computeCaravanseraiSnapshot(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: CaravanseraiOperationalState = CARAVANSERAI_DEFAULT_OPERATIONAL_STATE,
): CaravanseraiSnapshot {
  const out: CaravanseraiSnapshot = {
    isConstructed: false,
    caravanseraiMode: 'silk_road_inn',
    provisionsDepletionPercent: 0,
    needsProvisionsRestock: false,
    efficiencyFactor: 0,
    hasSilkRoadNetworkSynergy: false,
    hasSafeDesertRouteSynergy: false,
    hasRumorIntelSynergy: false,
    tradeDiscountRatio: 0,
    tradeDiscountPercent: 0,
    rareTravelerBonusRatio: 0,
    rareTravelerBonusPercent: 0,
    transitGoldBonusRatio: 0,
    transitGoldBonusPercent: 0,
    rumorWisdomBonusRatio: 0,
    rumorWisdomBonusPercent: 0,
    crisisTradeProtectionRatio: 0,
    crisisTradeProtectionPercent: 0,
    provisionsDepletionRatePerTick: 0,
  };
  return computeCaravanseraiSnapshotInto(out, save, operational);
}

const _caravanseraiScratchSnapshot: CaravanseraiSnapshot = {
  isConstructed: false,
  caravanseraiMode: 'silk_road_inn',
  provisionsDepletionPercent: 0,
  needsProvisionsRestock: false,
  efficiencyFactor: 0,
  hasSilkRoadNetworkSynergy: false,
  hasSafeDesertRouteSynergy: false,
  hasRumorIntelSynergy: false,
  tradeDiscountRatio: 0,
  tradeDiscountPercent: 0,
  rareTravelerBonusRatio: 0,
  rareTravelerBonusPercent: 0,
  transitGoldBonusRatio: 0,
  transitGoldBonusPercent: 0,
  rumorWisdomBonusRatio: 0,
  rumorWisdomBonusPercent: 0,
  crisisTradeProtectionRatio: 0,
  crisisTradeProtectionPercent: 0,
  provisionsDepletionRatePerTick: 0,
};

/**
 * اعمال تخفیف مبادلات تجاری کاروانسرای شاه‌عباسی با سقف منطقی ۴۵٪ و کف قیمت ایمن.
 * ایمن در برابر NaN، بی‌نهایت و مقادیر منفی.
 */
export function applyCaravanseraiTradeDiscount(
  basePrice: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: CaravanseraiOperationalState = CARAVANSERAI_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(basePrice, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isCaravanseraiConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeCaravanseraiSnapshotInto(
    _caravanseraiScratchSnapshot,
    save,
    operational,
  );
  const discounted = safeBase * (1 - snapshot.tradeDiscountRatio);
  if (safeBase >= 1) {
    return Math.max(1, Math.round(discounted));
  }
  return Math.max(0, Math.round(discounted * 1000) / 1000);
}

/**
 * اعمال بونوس شانس جذب مسافران نادر و پاداش اکتشاف/شایعات دانجن.
 */
export function applyCaravanseraiRareTravelerBonus(
  baseChanceOrReward: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: CaravanseraiOperationalState = CARAVANSERAI_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseChanceOrReward, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isCaravanseraiConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeCaravanseraiSnapshotInto(
    _caravanseraiScratchSnapshot,
    save,
    operational,
  );
  const boosted = safeBase * (1 + snapshot.rareTravelerBonusRatio);
  return Math.round(Math.min(Number.MAX_SAFE_INTEGER, boosted) * 1000) / 1000;
}

/**
 * اعمال بونوس درآمد طلای کاروان‌های گذری.
 */
export function applyCaravanseraiTransitGoldBonus(
  baseGoldRate: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: CaravanseraiOperationalState = CARAVANSERAI_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseGoldRate, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isCaravanseraiConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeCaravanseraiSnapshotInto(
    _caravanseraiScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.transitGoldBonusRatio <= 0) {
    return safeBase;
  }
  const boosted = safeBase * (1 + snapshot.transitGoldBonusRatio);
  return Math.round(Math.min(Number.MAX_SAFE_INTEGER, boosted) * 1000) / 1000;
}

/**
 * اعمال بونوس تولید خرد و تجربه اکتشاف ناشی از محفل مسافران و راویان.
 */
export function applyCaravanseraiRumorWisdomBonus(
  baseWisdomRate: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: CaravanseraiOperationalState = CARAVANSERAI_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseWisdomRate, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isCaravanseraiConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeCaravanseraiSnapshotInto(
    _caravanseraiScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.rumorWisdomBonusRatio <= 0) {
    return safeBase;
  }
  const boosted = safeBase * (1 + snapshot.rumorWisdomBonusRatio);
  return Math.round(Math.min(Number.MAX_SAFE_INTEGER, boosted) * 1000) / 1000;
}

/**
 * کاهش اثر منفی بحران بر خسارت‌های تجاری در هم‌افزایی کاروان امن کویر (ارگ بم + کاروانسرا).
 */
export function applyCaravanseraiCrisisTradeLossReduction(
  baseLoss: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: CaravanseraiOperationalState = CARAVANSERAI_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseLoss, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isCaravanseraiConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeCaravanseraiSnapshotInto(
    _caravanseraiScratchSnapshot,
    save,
    operational,
  );
  if (snapshot.crisisTradeProtectionRatio <= 0) {
    return safeBase;
  }
  return Math.max(
    0,
    Math.round(safeBase * (1 - snapshot.crisisTradeProtectionRatio) * 1000) / 1000,
  );
}

/**
 * پیشروی یک تیک افت تدارکات مهمان‌سرای کاروانسرا (نصف شدن نرخ در هم‌افزایی با بازار سرپوشیده و تیمچه).
 */
export function advanceCaravanseraiProvisionsTick(
  operational: CaravanseraiOperationalState,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): CaravanseraiOperationalState {
  const safeMode = isCaravanseraiMode(operational?.caravanseraiMode)
    ? operational.caravanseraiMode
    : 'silk_road_inn';
  const currentDepletion =
    Math.round(clampFinite(Number(operational?.provisionsDepletionPercent), 0, 100, 0) * 10) / 10;

  if (!isCaravanseraiConstructed(save)) {
    return {
      caravanseraiMode: safeMode,
      provisionsDepletionPercent: currentDepletion,
    };
  }

  const preset = CARAVANSERAI_MODE_PRESETS[safeMode];
  const hasSilkRoadNetworkSynergy = Boolean(
    save?.unlockedMonuments?.[BAZAAR_TIMCHEH_MONUMENT_ID],
  );
  const delta = hasSilkRoadNetworkSynergy
    ? Math.round(preset.provisionsDepletionRatePerTick * 0.5 * 10) / 10
    : preset.provisionsDepletionRatePerTick;
  const nextDepletion =
    Math.round(clampFinite(currentDepletion + delta, 0, 100, 0) * 10) / 10;

  return {
    caravanseraiMode: preset.id,
    provisionsDepletionPercent: nextDepletion,
  };
}

/**
 * احداث اتمیک کاروانسرای شاه‌عباسی در فایل ذخیره ایران‌شهر با کسر واقعی هزینه رجیستری.
 */
export function constructShahAbbasiCaravanserai(
  save: IranShahrSaveData,
): IranShahrMonumentBuildResult {
  const spec = getIranShahrMonumentById(CARAVANSERAI_MONUMENT_ID);
  const cost = spec?.baseCost ?? { gold: 180, energy: 60, stone: 300 };
  return buildIranShahrMonumentInSave(save, CARAVANSERAI_MONUMENT_ID, cost);
}
