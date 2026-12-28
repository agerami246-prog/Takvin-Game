/**
 * @file iranShahrPersepolisEngine.ts
 * @description Pure deterministic engine for Persepolis (تخت جمشید / پارسه)
 * (Iran-Shahr Planet, Roadmap 3, Phase 14 — Opener of Wave 3: Glory & Defense).
 * Features:
 * - Atomic construction with registry cost (gold: 500, energy: 250, stone: 800).
 * - 3-state Apadana Hall tactical dilemma ('nowruz_tribute', 'imperial_congress', 'sacred_hearth_focus'):
 *   1) 'nowruz_tribute' (بارعام و پیشکش ملل — متعادل): +30% origin energy, +15 diplomacy standing across 50 cities, -20% diplomacy cost discount, +2%/tick fatigue.
 *   2) 'imperial_congress' (کنگره ۵۰ شهر): +20% origin energy, +28 diplomacy standing across 50 cities, -35% diplomacy cost discount, +6 morale, +5%/tick fatigue.
 *   3) 'sacred_hearth_focus' (تمرکز انرژی مبدأ آپادانا): +48% origin energy, +8 diplomacy standing, -10% diplomacy cost discount, 0%/tick fatigue.
 * - Court protocol fatigue management (0-100%, renewal warning >= 65%, efficiency floor >= 0.6 to prevent soft-locks).
 * - Real Wave 2 Synergies:
 *   - Pasargadae + Persepolis (hasAchaemenidLegacySynergy): +10% extra origin energy bonus and halved protocol fatigue rate per tick.
 *   - Persepolis + Maragheh + Gundishapur (hasImperialEnlightenmentSynergy): +10 extra diplomacy standing bonus and +12% extra origin energy bonus.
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
import { PASARGADAE_MONUMENT_ID } from './iranShahrPasargadaeEngine';
import { MARAGHEH_MONUMENT_ID } from './iranShahrMaraghehEngine';
import { GUNDISHAPUR_MONUMENT_ID } from './iranShahrGundishapurEngine';

export const PERSEPOLIS_MONUMENT_ID = 'persepolis' as const;
export const PERSEPOLIS_STORAGE_KEY = 'takvin_iranshahr_persepolis_op_v1';
export const PERSEPOLIS_MIN_EFFICIENCY_FLOOR = 0.6;
export const PERSEPOLIS_RENEWAL_THRESHOLD_PERCENT = 65;

export type PersepolisCeremonyMode =
  | 'nowruz_tribute'
  | 'imperial_congress'
  | 'sacred_hearth_focus';

export interface PersepolisCeremonyPreset {
  readonly id: PersepolisCeremonyMode;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly originEnergyBonusRatio: number;
  readonly diplomacyStandingBonus: number;
  readonly diplomacyCostDiscountRatio: number;
  readonly moraleBonus: number;
  readonly protocolFatigueRatePerTick: number;
}

export interface PersepolisOperationalState {
  ceremonyMode: PersepolisCeremonyMode;
  protocolFatiguePercent: number; // 0 تا 100، پیش‌فرض 0
}

export interface PersepolisSnapshot {
  isConstructed: boolean;
  ceremonyMode: PersepolisCeremonyMode;
  protocolFatiguePercent: number;
  needsProtocolRenewal: boolean;
  efficiencyFactor: number; // 0.6 تا 1.0 (هنگام ساخته‌نشدن 0)
  hasAchaemenidLegacySynergy: boolean; // پاسارگاد + تخت جمشید
  hasImperialEnlightenmentSynergy: boolean; // تخت جمشید + مراغه + جندی‌شاپور
  originEnergyBonusRatio: number;
  originEnergyBonusPercent: number;
  diplomacyStandingBonus: number;
  diplomacyCostDiscountRatio: number;
  diplomacyCostDiscountPercent: number;
  moraleBonus: number;
  protocolFatigueRatePerTick: number;
}

export const PERSEPOLIS_CEREMONY_PRESETS: Readonly<
  Record<PersepolisCeremonyMode, PersepolisCeremonyPreset>
> = {
  nowruz_tribute: {
    id: 'nowruz_tribute',
    titleFa: 'بارعام و پیشکش ملل',
    subtitleFa:
      'آیین باشکوه نوروز در تالار آپادانا؛ توازن میان جهش انرژی مبدأ، اعتبار دیپلماتیک و هزینه سفیران',
    originEnergyBonusRatio: 0.3,
    diplomacyStandingBonus: 15,
    diplomacyCostDiscountRatio: 0.2,
    moraleBonus: 0,
    protocolFatigueRatePerTick: 2,
  },
  imperial_congress: {
    id: 'imperial_congress',
    titleFa: 'کنگره ۵۰ شهر',
    subtitleFa:
      'گردهمایی نمایندگان پنجاه شهر سیاره؛ جهش چشمگیر روابط، تخفیف ۳۵٪ سفیر و اتحاد و رضایت شهروندان',
    originEnergyBonusRatio: 0.2,
    diplomacyStandingBonus: 28,
    diplomacyCostDiscountRatio: 0.35,
    moraleBonus: 6,
    protocolFatigueRatePerTick: 5,
  },
  sacred_hearth_focus: {
    id: 'sacred_hearth_focus',
    titleFa: 'تمرکز انرژی مبدأ آپادانا',
    subtitleFa:
      'هم‌سوسازی ستون‌های سنگی و آتشدان‌های تشریفاتی برای بیشترین تولید انرژی مبدأ بدون فرسایش دربار',
    originEnergyBonusRatio: 0.48,
    diplomacyStandingBonus: 8,
    diplomacyCostDiscountRatio: 0.1,
    moraleBonus: 0,
    protocolFatigueRatePerTick: 0,
  },
};

export const PERSEPOLIS_DEFAULT_OPERATIONAL_STATE: Readonly<PersepolisOperationalState> = {
  ceremonyMode: 'nowruz_tribute',
  protocolFatiguePercent: 0,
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

export function isPersepolisCeremonyMode(value: unknown): value is PersepolisCeremonyMode {
  return (
    value === 'nowruz_tribute' ||
    value === 'imperial_congress' ||
    value === 'sacred_hearth_focus'
  );
}

export function isPersepolisConstructed(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): boolean {
  return Boolean(save?.unlockedMonuments?.[PERSEPOLIS_MONUMENT_ID]);
}

export function getPersepolisStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(PERSEPOLIS_STORAGE_KEY, saveId);
}

export function sanitizePersepolisOperationalState(raw: unknown): PersepolisOperationalState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...PERSEPOLIS_DEFAULT_OPERATIONAL_STATE };
  }
  const parsed = raw as Partial<PersepolisOperationalState>;
  return {
    ceremonyMode: isPersepolisCeremonyMode(parsed.ceremonyMode)
      ? parsed.ceremonyMode
      : 'nowruz_tribute',
    protocolFatiguePercent:
      Math.round(clampFinite(Number(parsed.protocolFatiguePercent), 0, 100, 0) * 10) / 10,
  };
}

export function loadPersepolisOperationalState(
  saveId?: string | null,
): PersepolisOperationalState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(getPersepolisStorageKey(saveId));
      if (raw) {
        return sanitizePersepolisOperationalState(JSON.parse(raw));
      }
    }
  } catch {
    // fallback to safe default
  }
  return { ...PERSEPOLIS_DEFAULT_OPERATIONAL_STATE };
}

export function savePersepolisOperationalState(
  state: PersepolisOperationalState,
  saveId?: string | null,
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const clean = sanitizePersepolisOperationalState(state);
      window.localStorage.setItem(getPersepolisStorageKey(saveId), JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT, { detail: clean }));
    }
  } catch {
    // ignore storage write errors
  }
}

/**
 * تجدید تشریفات و نوسازی آیین دربار آپادانا (بازگرداندن فرسایش تشریفات به صفر درصد).
 */
export function renewPersepolisProtocols(
  operational: PersepolisOperationalState,
): PersepolisOperationalState {
  return {
    ceremonyMode: isPersepolisCeremonyMode(operational?.ceremonyMode)
      ? operational.ceremonyMode
      : 'nowruz_tribute',
    protocolFatiguePercent: 0,
  };
}

/**
 * Zero-allocation mutator for hot paths (writes directly into a pre-allocated snapshot object).
 */
export function computePersepolisSnapshotInto(
  out: PersepolisSnapshot,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: PersepolisOperationalState = PERSEPOLIS_DEFAULT_OPERATIONAL_STATE,
): PersepolisSnapshot {
  const constructed = isPersepolisConstructed(save);
  const mode: PersepolisCeremonyMode = isPersepolisCeremonyMode(operational?.ceremonyMode)
    ? operational.ceremonyMode
    : 'nowruz_tribute';
  const fatigue =
    Math.round(clampFinite(Number(operational?.protocolFatiguePercent), 0, 100, 0) * 10) / 10;

  out.isConstructed = constructed;
  out.ceremonyMode = mode;
  out.protocolFatiguePercent = constructed ? fatigue : 0;

  if (!constructed) {
    out.needsProtocolRenewal = false;
    out.efficiencyFactor = 0;
    out.hasAchaemenidLegacySynergy = false;
    out.hasImperialEnlightenmentSynergy = false;
    out.originEnergyBonusRatio = 0;
    out.originEnergyBonusPercent = 0;
    out.diplomacyStandingBonus = 0;
    out.diplomacyCostDiscountRatio = 0;
    out.diplomacyCostDiscountPercent = 0;
    out.moraleBonus = 0;
    out.protocolFatigueRatePerTick = 0;
    return out;
  }

  const preset = PERSEPOLIS_CEREMONY_PRESETS[mode];
  const needsProtocolRenewal = fatigue >= PERSEPOLIS_RENEWAL_THRESHOLD_PERCENT;

  // ضریب بازدهی با افزایش فرسایش تشریفات کاهش می‌یابد اما هرگز از ۰.۶ کمتر نمی‌شود (جلوگیری از Soft-Lock)
  const efficiencyFactor = Number(
    Math.max(
      PERSEPOLIS_MIN_EFFICIENCY_FLOOR,
      Math.min(1.0, 1.0 - 0.4 * (fatigue / 100)),
    ).toFixed(3),
  );

  // هم‌افزایی میراث هخامنشی: پاسارگاد + تخت جمشید
  const hasAchaemenidLegacySynergy = Boolean(
    save?.unlockedMonuments?.[PASARGADAE_MONUMENT_ID] &&
      save?.unlockedMonuments?.[PERSEPOLIS_MONUMENT_ID],
  );

  // هم‌افزایی شکوه خرد و اقتدار: تخت جمشید + مراغه + جندی‌شاپور
  const hasImperialEnlightenmentSynergy = Boolean(
    save?.unlockedMonuments?.[PERSEPOLIS_MONUMENT_ID] &&
      save?.unlockedMonuments?.[MARAGHEH_MONUMENT_ID] &&
      save?.unlockedMonuments?.[GUNDISHAPUR_MONUMENT_ID],
  );

  const totalOriginEnergyRatio = Number(
    (
      preset.originEnergyBonusRatio * efficiencyFactor +
      (hasAchaemenidLegacySynergy ? 0.1 : 0) +
      (hasImperialEnlightenmentSynergy ? 0.12 : 0)
    ).toFixed(3),
  );

  const totalDiplomacyStanding = Math.round(
    preset.diplomacyStandingBonus * efficiencyFactor +
      (hasImperialEnlightenmentSynergy ? 10 : 0),
  );

  const totalDiplomacyDiscountRatio = Number(
    Math.min(0.95, Math.max(0, preset.diplomacyCostDiscountRatio * efficiencyFactor)).toFixed(3),
  );

  const totalMoraleBonus = Math.round(preset.moraleBonus * efficiencyFactor);

  const fatigueRatePerTick = hasAchaemenidLegacySynergy
    ? Number((preset.protocolFatigueRatePerTick * 0.5).toFixed(1))
    : preset.protocolFatigueRatePerTick;

  out.needsProtocolRenewal = needsProtocolRenewal;
  out.efficiencyFactor = efficiencyFactor;
  out.hasAchaemenidLegacySynergy = hasAchaemenidLegacySynergy;
  out.hasImperialEnlightenmentSynergy = hasImperialEnlightenmentSynergy;
  out.originEnergyBonusRatio = totalOriginEnergyRatio;
  out.originEnergyBonusPercent = Math.round(totalOriginEnergyRatio * 100);
  out.diplomacyStandingBonus = totalDiplomacyStanding;
  out.diplomacyCostDiscountRatio = totalDiplomacyDiscountRatio;
  out.diplomacyCostDiscountPercent = Math.round(totalDiplomacyDiscountRatio * 100);
  out.moraleBonus = totalMoraleBonus;
  out.protocolFatigueRatePerTick = fatigueRatePerTick;

  return out;
}

export function computePersepolisSnapshot(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: PersepolisOperationalState = PERSEPOLIS_DEFAULT_OPERATIONAL_STATE,
): PersepolisSnapshot {
  const out: PersepolisSnapshot = {
    isConstructed: false,
    ceremonyMode: 'nowruz_tribute',
    protocolFatiguePercent: 0,
    needsProtocolRenewal: false,
    efficiencyFactor: 0,
    hasAchaemenidLegacySynergy: false,
    hasImperialEnlightenmentSynergy: false,
    originEnergyBonusRatio: 0,
    originEnergyBonusPercent: 0,
    diplomacyStandingBonus: 0,
    diplomacyCostDiscountRatio: 0,
    diplomacyCostDiscountPercent: 0,
    moraleBonus: 0,
    protocolFatigueRatePerTick: 0,
  };
  return computePersepolisSnapshotInto(out, save, operational);
}

const _persepolisScratchSnapshot: PersepolisSnapshot = {
  isConstructed: false,
  ceremonyMode: 'nowruz_tribute',
  protocolFatiguePercent: 0,
  needsProtocolRenewal: false,
  efficiencyFactor: 0,
  hasAchaemenidLegacySynergy: false,
  hasImperialEnlightenmentSynergy: false,
  originEnergyBonusRatio: 0,
  originEnergyBonusPercent: 0,
  diplomacyStandingBonus: 0,
  diplomacyCostDiscountRatio: 0,
  diplomacyCostDiscountPercent: 0,
  moraleBonus: 0,
  protocolFatigueRatePerTick: 0,
};

/**
 * اعمال افزایش تولید انرژی مبدأ سیاره ناشی از تالار آپادانا و هم‌افزایی‌های تخت جمشید.
 * کاملاً ایمن در برابر NaN، Infinity و مقادیر منفی.
 */
export function applyPersepolisOriginEnergyBonus(
  baseOriginEnergyRate: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: PersepolisOperationalState = PERSEPOLIS_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseOriginEnergyRate, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isPersepolisConstructed(save)) {
    return safeBase;
  }
  const snapshot = computePersepolisSnapshotInto(_persepolisScratchSnapshot, save, operational);
  return Number((safeBase * (1 + snapshot.originEnergyBonusRatio)).toFixed(3));
}

/**
 * اعمال امتیاز اعتبار دیپلماتیک تخت جمشید روی روابط ۵۰ شهر سیاره با سقف منطقی ۱۰۰.
 */
export function applyPersepolisDiplomacyStandingBonus(
  baseRelationScore: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: PersepolisOperationalState = PERSEPOLIS_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = Math.max(
    0,
    Math.min(100, Math.round(clampFinite(baseRelationScore, 0, 100, 0))),
  );
  if (!isPersepolisConstructed(save)) {
    return safeBase;
  }
  const snapshot = computePersepolisSnapshotInto(_persepolisScratchSnapshot, save, operational);
  return Math.min(100, safeBase + snapshot.diplomacyStandingBonus);
}

/**
 * اعمال تخفیف هزینه طلای اقدامات دیپلماتیک (ارسال سفیر و پیمان اتحاد)، حداقل ۱ سکه برای هزینه‌های مثبت.
 */
export function applyPersepolisDiplomacyCostDiscount(
  baseGoldCost: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: PersepolisOperationalState = PERSEPOLIS_DEFAULT_OPERATIONAL_STATE,
): number {
  if (!Number.isFinite(baseGoldCost) || baseGoldCost <= 0) {
    return 0;
  }
  const safeBase = Math.max(0, Math.round(baseGoldCost));
  if (safeBase === 0 || !isPersepolisConstructed(save)) {
    return safeBase;
  }
  const snapshot = computePersepolisSnapshotInto(_persepolisScratchSnapshot, save, operational);
  return Math.max(1, Math.round(safeBase * (1 - snapshot.diplomacyCostDiscountRatio)));
}

/**
 * اعمال پاداش رضایت شهروندان در حالت «کنگره ۵۰ شهر» تخت جمشید، با سقف ۱۰۰.
 */
export function applyPersepolisMoraleBonus(
  baseMoralePct: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: PersepolisOperationalState = PERSEPOLIS_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = Math.max(
    0,
    Math.min(100, Math.round(clampFinite(baseMoralePct, 0, 100, 75))),
  );
  if (!isPersepolisConstructed(save)) {
    return safeBase;
  }
  const snapshot = computePersepolisSnapshotInto(_persepolisScratchSnapshot, save, operational);
  return Math.min(100, safeBase + snapshot.moraleBonus);
}

/**
 * پیشروی یک تیک فرسایش تشریفات دربار تخت جمشید (نصف شدن نرخ فرسایش در هم‌افزایی میراث هخامنشی).
 */
export function advancePersepolisProtocolTick(
  operational: PersepolisOperationalState,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): PersepolisOperationalState {
  const safeMode = isPersepolisCeremonyMode(operational?.ceremonyMode)
    ? operational.ceremonyMode
    : 'nowruz_tribute';
  const currentFatigue =
    Math.round(clampFinite(Number(operational?.protocolFatiguePercent), 0, 100, 0) * 10) / 10;

  if (!isPersepolisConstructed(save)) {
    return {
      ceremonyMode: safeMode,
      protocolFatiguePercent: currentFatigue,
    };
  }

  const preset = PERSEPOLIS_CEREMONY_PRESETS[safeMode];
  const hasAchaemenidLegacySynergy = Boolean(
    save?.unlockedMonuments?.[PASARGADAE_MONUMENT_ID] &&
      save?.unlockedMonuments?.[PERSEPOLIS_MONUMENT_ID],
  );
  const delta = hasAchaemenidLegacySynergy
    ? Number((preset.protocolFatigueRatePerTick * 0.5).toFixed(1))
    : preset.protocolFatigueRatePerTick;
  const nextFatigue =
    Math.round(clampFinite(currentFatigue + delta, 0, 100, 0) * 10) / 10;

  return {
    ceremonyMode: preset.id,
    protocolFatiguePercent: nextFatigue,
  };
}

/**
 * احداث اتمیک تخت جمشید (پارسه) در فایل ذخیره ایران‌شهر با کسر واقعی طلا، انرژی و سنگ.
 */
export function constructPersepolis(
  save: IranShahrSaveData,
): IranShahrMonumentBuildResult {
  const spec = getIranShahrMonumentById(PERSEPOLIS_MONUMENT_ID);
  const cost = spec?.baseCost ?? { gold: 500, energy: 250, stone: 800 };
  return buildIranShahrMonumentInSave(save, PERSEPOLIS_MONUMENT_ID, cost);
}
