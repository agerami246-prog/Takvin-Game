/**
 * @file iranShahrBazaarTimchehEngine.ts
 * @description Pure deterministic engine for Grand Bazaar & Timcheh (بازار سرپوشیده و تیمچه)
 * (Iran-Shahr Planet, Roadmap 3, Phase 18 — Wave 3: Glory & Defense).
 * Features:
 * - Atomic construction with exact registry cost (id: 'grand_bazaar', gold: 220, energy: 70, stone: 350).
 * - 3-mode tactical trade dilemma ('guild_balance', 'silk_caravan_boom', 'artisan_reserve'):
 *   1) 'guild_balance' (تعادل اصناف — متعادل): +26% trade/gold income, +12% build/repair cost discount, +8% crisis resilience, +3 morale, +2%/tick congestion.
 *   2) 'silk_caravan_boom' (رونق کاروان ابریشم): +42% trade/gold income, +5% build/repair cost discount, +0% crisis resilience, +1 morale, +5%/tick congestion.
 *   3) 'artisan_reserve' (انبار و تاب‌آوری اصناف): +14% trade/gold income, +24% build/repair cost discount, +20% crisis resilience, +4 morale, 0%/tick congestion.
 * - Congestion & corridor maintenance management (0-100%, warning >= 65%, efficiency floor >= 0.6 to prevent soft-locks).
 * - Real synergies with prior monuments (exact IDs from iranplanetRegistry.ts):
 *   - Bam Citadel ('bam_citadel'): Caravan route security (+15% extra trade/gold profit, halved congestion rate per tick).
 *   - Persepolis ('persepolis') / Yazd Windcatchers ('yazd_windcatchers'): Timcheh glory & ventilation (+6% cost discount & +6% trade/gold each, capped safely).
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
import { PERSEPOLIS_MONUMENT_ID } from './iranShahrPersepolisEngine';
import { WINDCATCHERS_MONUMENT_ID } from './iranShahrWindcatchersEngine';

export const BAZAAR_TIMCHEH_MONUMENT_ID = 'grand_bazaar' as const;
export const BAZAAR_TIMCHEH_STORAGE_KEY = 'takvin_iranshahr_bazaar_timcheh_op_v1';
export const BAZAAR_TIMCHEH_MIN_EFFICIENCY_FLOOR = 0.6;
export const BAZAAR_TIMCHEH_CONGESTION_WARNING_PERCENT = 65;
export const BAZAAR_TIMCHEH_MAX_TRADE_BONUS_RATIO = 0.85;
export const BAZAAR_TIMCHEH_MAX_COST_DISCOUNT_RATIO = 0.4;
export const BAZAAR_TIMCHEH_MAX_CRISIS_RESILIENCE_RATIO = 0.4;

export type BazaarTimchehMode =
  | 'guild_balance'
  | 'silk_caravan_boom'
  | 'artisan_reserve';

export interface BazaarTimchehPreset {
  readonly id: BazaarTimchehMode;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly tradeGoldBonusRatio: number;
  readonly constructionDiscountRatio: number;
  readonly crisisResilienceRatio: number;
  readonly moraleBonus: number;
  readonly congestionRatePerTick: number;
}

export interface BazaarTimchehOperationalState {
  bazaarMode: BazaarTimchehMode;
  congestionPercent: number; // 0 تا 100، پیش‌فرض 0
}

export interface BazaarTimchehSnapshot {
  isConstructed: boolean;
  bazaarMode: BazaarTimchehMode;
  congestionPercent: number;
  needsGuildAudit: boolean;
  efficiencyFactor: number; // 0.6 تا 1.0 (هنگام ساخته‌نشدن 0)
  hasCaravanSecuritySynergy: boolean; // ارگ بم + بازار سرپوشیده
  hasPersepolisGlorySynergy: boolean; // تخت جمشید + بازار سرپوشیده
  hasYazdVentilationSynergy: boolean; // بادگیرهای یزد + بازار سرپوشیده
  hasVentilationGlorySynergy: boolean; // تخت جمشید یا بادگیرهای یزد + بازار سرپوشیده
  tradeGoldBonusRatio: number;
  tradeGoldBonusPercent: number;
  constructionDiscountRatio: number;
  constructionDiscountPercent: number;
  crisisResilienceRatio: number;
  crisisResiliencePercent: number;
  moraleBonus: number;
  congestionRatePerTick: number;
}

export const BAZAAR_TIMCHEH_MODE_PRESETS: Readonly<
  Record<BazaarTimchehMode, BazaarTimchehPreset>
> = {
  guild_balance: {
    id: 'guild_balance',
    titleFa: 'تعادل اصناف (متعادل)',
    subtitleFa:
      'هماهنگی منظم میان پیشه‌وران و کاروان‌ها؛ رشد پایدار درآمد طلا، تخفیف مناسب هزینه ساخت‌وساز و حفظ آرامش راسته‌ها',
    tradeGoldBonusRatio: 0.26,
    constructionDiscountRatio: 0.12,
    crisisResilienceRatio: 0.08,
    moraleBonus: 3,
    congestionRatePerTick: 2,
  },
  silk_caravan_boom: {
    id: 'silk_caravan_boom',
    titleFa: 'رونق کاروان ابریشم',
    subtitleFa:
      'گشایش حداکثری حجره‌های ابریشم و کاروان‌های دوردست؛ بیشترین جهش درآمد طلا و سود مبادلات با افزایش سریع‌تر ازدحام',
    tradeGoldBonusRatio: 0.42,
    constructionDiscountRatio: 0.05,
    crisisResilienceRatio: 0,
    moraleBonus: 1,
    congestionRatePerTick: 5,
  },
  artisan_reserve: {
    id: 'artisan_reserve',
    titleFa: 'انبار و تاب‌آوری اصناف',
    subtitleFa:
      'تمرکز بر ذخیره مواد اولیه و پشتیبانی پیشه‌وران؛ بیشترین تخفیف ساخت‌وساز و مرمت و پایداری در بحران‌ها بدون افزایش ازدحام',
    tradeGoldBonusRatio: 0.14,
    constructionDiscountRatio: 0.24,
    crisisResilienceRatio: 0.2,
    moraleBonus: 4,
    congestionRatePerTick: 0,
  },
};

export const BAZAAR_TIMCHEH_DEFAULT_OPERATIONAL_STATE: Readonly<BazaarTimchehOperationalState> = {
  bazaarMode: 'guild_balance',
  congestionPercent: 0,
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

export function isBazaarTimchehMode(value: unknown): value is BazaarTimchehMode {
  return (
    value === 'guild_balance' ||
    value === 'silk_caravan_boom' ||
    value === 'artisan_reserve'
  );
}

export function isBazaarTimchehConstructed(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): boolean {
  return Boolean(save?.unlockedMonuments?.[BAZAAR_TIMCHEH_MONUMENT_ID]);
}

export function getBazaarTimchehStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(BAZAAR_TIMCHEH_STORAGE_KEY, saveId);
}

export function sanitizeBazaarTimchehOperationalState(
  raw: unknown,
): BazaarTimchehOperationalState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      bazaarMode: BAZAAR_TIMCHEH_DEFAULT_OPERATIONAL_STATE.bazaarMode,
      congestionPercent: BAZAAR_TIMCHEH_DEFAULT_OPERATIONAL_STATE.congestionPercent,
    };
  }
  const parsed = raw as Partial<BazaarTimchehOperationalState>;
  return {
    bazaarMode: isBazaarTimchehMode(parsed.bazaarMode)
      ? parsed.bazaarMode
      : 'guild_balance',
    congestionPercent:
      Math.round(clampFinite(Number(parsed.congestionPercent), 0, 100, 0) * 10) / 10,
  };
}

export function loadBazaarTimchehOperationalState(
  saveId?: string | null,
): BazaarTimchehOperationalState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(getBazaarTimchehStorageKey(saveId));
      if (raw) {
        return sanitizeBazaarTimchehOperationalState(JSON.parse(raw));
      }
    }
  } catch {
    // fallback to safe default
  }
  return {
    bazaarMode: BAZAAR_TIMCHEH_DEFAULT_OPERATIONAL_STATE.bazaarMode,
    congestionPercent: BAZAAR_TIMCHEH_DEFAULT_OPERATIONAL_STATE.congestionPercent,
  };
}

export function saveBazaarTimchehOperationalState(
  state: BazaarTimchehOperationalState,
  saveId?: string | null,
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const clean = sanitizeBazaarTimchehOperationalState(state);
      window.localStorage.setItem(getBazaarTimchehStorageKey(saveId), JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT, { detail: clean }));
    }
  } catch {
    // ignore storage write errors
  }
}

/**
 * ساماندهی اصناف و بازگشایی راسته‌های مسدود بازار برای صفر کردن درصد ازدحام.
 */
export function reorganizeBazaarGuilds(
  operational: BazaarTimchehOperationalState,
): BazaarTimchehOperationalState {
  return {
    bazaarMode: isBazaarTimchehMode(operational?.bazaarMode)
      ? operational.bazaarMode
      : 'guild_balance',
    congestionPercent: 0,
  };
}

/**
 * Zero-allocation mutator for hot paths (writes directly into a pre-allocated snapshot object).
 */
export function computeBazaarTimchehSnapshotInto(
  out: BazaarTimchehSnapshot,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: BazaarTimchehOperationalState = BAZAAR_TIMCHEH_DEFAULT_OPERATIONAL_STATE,
): BazaarTimchehSnapshot {
  const unlocked = save?.unlockedMonuments;
  const constructed = Boolean(unlocked?.[BAZAAR_TIMCHEH_MONUMENT_ID]);
  const mode: BazaarTimchehMode = isBazaarTimchehMode(operational?.bazaarMode)
    ? operational.bazaarMode
    : 'guild_balance';
  const rawCongestion = clampFinite(Number(operational?.congestionPercent), 0, 100, 0);
  const congestion = Math.round(rawCongestion * 10) / 10;

  out.isConstructed = constructed;
  out.bazaarMode = mode;
  out.congestionPercent = constructed ? congestion : 0;

  if (!constructed) {
    out.needsGuildAudit = false;
    out.efficiencyFactor = 0;
    out.hasCaravanSecuritySynergy = false;
    out.hasPersepolisGlorySynergy = false;
    out.hasYazdVentilationSynergy = false;
    out.hasVentilationGlorySynergy = false;
    out.tradeGoldBonusRatio = 0;
    out.tradeGoldBonusPercent = 0;
    out.constructionDiscountRatio = 0;
    out.constructionDiscountPercent = 0;
    out.crisisResilienceRatio = 0;
    out.crisisResiliencePercent = 0;
    out.moraleBonus = 0;
    out.congestionRatePerTick = 0;
    return out;
  }

  const preset = BAZAAR_TIMCHEH_MODE_PRESETS[mode];
  const needsGuildAudit = congestion >= BAZAAR_TIMCHEH_CONGESTION_WARNING_PERCENT;

  // ضریب بازدهی با افزایش ازدحام کاهش می‌یابد اما هرگز از ۰.۶ کمتر نمی‌شود (ضد Soft-Lock)
  const rawEfficiency = 1.0 - 0.4 * (congestion / 100);
  const efficiencyFactor =
    Math.round(Math.max(BAZAAR_TIMCHEH_MIN_EFFICIENCY_FLOOR, Math.min(1.0, rawEfficiency)) * 1000) /
    1000;

  // هم‌افزایی با ارگ بم: امنیت مسیر کاروان‌ها
  const hasCaravanSecuritySynergy = Boolean(unlocked?.[ARG_BAM_MONUMENT_ID]);
  // هم‌افزایی با تخت جمشید و بادگیرهای یزد: شکوه و تهویه تیمچه
  const hasPersepolisGlorySynergy = Boolean(unlocked?.[PERSEPOLIS_MONUMENT_ID]);
  const hasYazdVentilationSynergy = Boolean(unlocked?.[WINDCATCHERS_MONUMENT_ID]);
  const hasVentilationGlorySynergy = hasPersepolisGlorySynergy || hasYazdVentilationSynergy;

  const synergyTradeBonus =
    (hasCaravanSecuritySynergy ? 0.15 : 0) +
    (hasPersepolisGlorySynergy ? 0.06 : 0) +
    (hasYazdVentilationSynergy ? 0.04 : 0);

  const synergyDiscountBonus =
    (hasPersepolisGlorySynergy ? 0.06 : 0) +
    (hasYazdVentilationSynergy ? 0.06 : 0);

  const tradeRatioUnclamped = preset.tradeGoldBonusRatio * efficiencyFactor + synergyTradeBonus;
  const totalTradeRatio =
    Math.round(Math.min(BAZAAR_TIMCHEH_MAX_TRADE_BONUS_RATIO, Math.max(0, tradeRatioUnclamped)) * 1000) /
    1000;

  const discountRatioUnclamped =
    preset.constructionDiscountRatio * efficiencyFactor + synergyDiscountBonus;
  const totalDiscountRatio =
    Math.round(
      Math.min(BAZAAR_TIMCHEH_MAX_COST_DISCOUNT_RATIO, Math.max(0, discountRatioUnclamped)) * 1000,
    ) / 1000;

  const resilienceRatioUnclamped = preset.crisisResilienceRatio * efficiencyFactor;
  const totalResilienceRatio =
    Math.round(
      Math.min(BAZAAR_TIMCHEH_MAX_CRISIS_RESILIENCE_RATIO, Math.max(0, resilienceRatioUnclamped)) *
        1000,
    ) / 1000;

  const totalMoraleBonus = Math.round(preset.moraleBonus * efficiencyFactor);
  const congestionRatePerTick = hasCaravanSecuritySynergy
    ? Math.round(preset.congestionRatePerTick * 0.5 * 10) / 10
    : preset.congestionRatePerTick;

  out.needsGuildAudit = needsGuildAudit;
  out.efficiencyFactor = efficiencyFactor;
  out.hasCaravanSecuritySynergy = hasCaravanSecuritySynergy;
  out.hasPersepolisGlorySynergy = hasPersepolisGlorySynergy;
  out.hasYazdVentilationSynergy = hasYazdVentilationSynergy;
  out.hasVentilationGlorySynergy = hasVentilationGlorySynergy;
  out.tradeGoldBonusRatio = totalTradeRatio;
  out.tradeGoldBonusPercent = Math.round(totalTradeRatio * 100);
  out.constructionDiscountRatio = totalDiscountRatio;
  out.constructionDiscountPercent = Math.round(totalDiscountRatio * 100);
  out.crisisResilienceRatio = totalResilienceRatio;
  out.crisisResiliencePercent = Math.round(totalResilienceRatio * 100);
  out.moraleBonus = totalMoraleBonus;
  out.congestionRatePerTick = congestionRatePerTick;

  return out;
}

export function computeBazaarTimchehSnapshot(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: BazaarTimchehOperationalState = BAZAAR_TIMCHEH_DEFAULT_OPERATIONAL_STATE,
): BazaarTimchehSnapshot {
  const out: BazaarTimchehSnapshot = {
    isConstructed: false,
    bazaarMode: 'guild_balance',
    congestionPercent: 0,
    needsGuildAudit: false,
    efficiencyFactor: 0,
    hasCaravanSecuritySynergy: false,
    hasPersepolisGlorySynergy: false,
    hasYazdVentilationSynergy: false,
    hasVentilationGlorySynergy: false,
    tradeGoldBonusRatio: 0,
    tradeGoldBonusPercent: 0,
    constructionDiscountRatio: 0,
    constructionDiscountPercent: 0,
    crisisResilienceRatio: 0,
    crisisResiliencePercent: 0,
    moraleBonus: 0,
    congestionRatePerTick: 0,
  };
  return computeBazaarTimchehSnapshotInto(out, save, operational);
}

const _bazaarScratchSnapshot: BazaarTimchehSnapshot = {
  isConstructed: false,
  bazaarMode: 'guild_balance',
  congestionPercent: 0,
  needsGuildAudit: false,
  efficiencyFactor: 0,
  hasCaravanSecuritySynergy: false,
  hasPersepolisGlorySynergy: false,
  hasYazdVentilationSynergy: false,
  hasVentilationGlorySynergy: false,
  tradeGoldBonusRatio: 0,
  tradeGoldBonusPercent: 0,
  constructionDiscountRatio: 0,
  constructionDiscountPercent: 0,
  crisisResilienceRatio: 0,
  crisisResiliencePercent: 0,
  moraleBonus: 0,
  congestionRatePerTick: 0,
};

/**
 * اعمال بونوس درآمد طلا و سود مبادلات تجاری بازار سرپوشیده و تیمچه.
 * ایمن در برابر NaN، بی‌نهایت و مقادیر منفی.
 */
export function applyBazaarTimchehGoldBonus(
  baseGoldIncome: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: BazaarTimchehOperationalState = BAZAAR_TIMCHEH_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseGoldIncome, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isBazaarTimchehConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeBazaarTimchehSnapshotInto(_bazaarScratchSnapshot, save, operational);
  const multiplied = safeBase * (1 + snapshot.tradeGoldBonusRatio);
  return Math.round(Math.min(Number.MAX_SAFE_INTEGER, multiplied) * 1000) / 1000;
}

/**
 * اعمال تخفیف هزینه ساخت‌وساز و مرمت از طریق اصناف بازار سرپوشیده و تیمچه.
 * با سقف تجمعی ایمن تا هزینه هرگز منفی یا صفر کاذب نشود.
 */
export function applyBazaarTimchehConstructionCostDiscount(
  baseCost: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: BazaarTimchehOperationalState = BAZAAR_TIMCHEH_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseCost, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isBazaarTimchehConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeBazaarTimchehSnapshotInto(_bazaarScratchSnapshot, save, operational);
  const discounted = safeBase * (1 - snapshot.constructionDiscountRatio);
  return Math.max(0, Math.round(discounted));
}

/**
 * اعمال تاب‌آوری اقتصادی در بحران‌ها (کاهش خسارت طلای ناشی از بحران).
 */
export function applyBazaarTimchehCrisisLossReduction(
  baseLoss: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: BazaarTimchehOperationalState = BAZAAR_TIMCHEH_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseLoss, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isBazaarTimchehConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeBazaarTimchehSnapshotInto(_bazaarScratchSnapshot, save, operational);
  if (snapshot.crisisResilienceRatio <= 0) {
    return safeBase;
  }
  return Math.max(0, Math.round(safeBase * (1 - snapshot.crisisResilienceRatio) * 1000) / 1000);
}

/**
 * اعمال بونوس آرامش و رضایت عمومی ناشی از رونق بازار سرپوشیده و تیمچه.
 */
export function applyBazaarTimchehMoraleBonus(
  baseMorale: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: BazaarTimchehOperationalState = BAZAAR_TIMCHEH_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseMorale, 0, 100, 0);
  if (!isBazaarTimchehConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeBazaarTimchehSnapshotInto(_bazaarScratchSnapshot, save, operational);
  return Math.min(100, Math.max(0, Math.round(safeBase + snapshot.moraleBonus)));
}

/**
 * پیشروی یک تیک ازدحام راسته‌های بازار سرپوشیده و تیمچه (نصف شدن نرخ در هم‌افزایی با ارگ بم).
 */
export function advanceBazaarCongestionTick(
  operational: BazaarTimchehOperationalState,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): BazaarTimchehOperationalState {
  const safeMode = isBazaarTimchehMode(operational?.bazaarMode)
    ? operational.bazaarMode
    : 'guild_balance';
  const currentCongestion =
    Math.round(clampFinite(Number(operational?.congestionPercent), 0, 100, 0) * 10) / 10;

  if (!isBazaarTimchehConstructed(save)) {
    return {
      bazaarMode: safeMode,
      congestionPercent: currentCongestion,
    };
  }

  const preset = BAZAAR_TIMCHEH_MODE_PRESETS[safeMode];
  const hasCaravanSecuritySynergy = Boolean(save?.unlockedMonuments?.[ARG_BAM_MONUMENT_ID]);
  const delta = hasCaravanSecuritySynergy
    ? Math.round(preset.congestionRatePerTick * 0.5 * 10) / 10
    : preset.congestionRatePerTick;
  const nextCongestion = Math.round(clampFinite(currentCongestion + delta, 0, 100, 0) * 10) / 10;

  return {
    bazaarMode: preset.id,
    congestionPercent: nextCongestion,
  };
}

/**
 * احداث اتمیک بازار سرپوشیده و تیمچه در فایل ذخیره ایران‌شهر با کسر واقعی هزینه رجیستری.
 */
export function constructBazaarTimcheh(
  save: IranShahrSaveData,
): IranShahrMonumentBuildResult {
  const spec = getIranShahrMonumentById(BAZAAR_TIMCHEH_MONUMENT_ID);
  const cost = spec?.baseCost ?? { gold: 220, energy: 70, stone: 350 };
  return buildIranShahrMonumentInSave(save, BAZAAR_TIMCHEH_MONUMENT_ID, cost);
}
