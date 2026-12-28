/**
 * @file iranShahrArgBamEngine.ts
 * @description Pure deterministic engine for Arg-e Bam Citadel (ارگ بم)
 * (Iran-Shahr Planet, Roadmap 3, Phase 16 — Wave 3: Glory & Defense).
 * Features:
 * - Atomic construction with exact registry cost (gold: 300, energy: 100, stone: 600).
 * - 3-mode tactical defense dilemma ('clay_ramparts', 'garrison_bastion', 'caravan_citadel'):
 *   1) 'clay_ramparts' (حصارهای خشتی متعادل): +32% fortification/defense, +18% garrison resilience, +10% caravan gold, +2%/tick kahgel erosion.
 *   2) 'garrison_bastion' (پادگان و برج‌های دیده‌بانی): +45% fortification/defense, +30% garrison resilience, -18% crisis/raid damage reduction, +5%/tick kahgel erosion.
 *   3) 'caravan_citadel' (دژ کاروانی و بازار خشتی): +20% fortification/defense, +10% garrison resilience, +26% caravan gold, +4 citizen morale, 0%/tick kahgel erosion.
 * - Kahgel plaster erosion management (0-100%, restoration warning >= 65%, efficiency floor >= 0.6 to prevent soft-locks).
 * - Real synergies with prior monuments:
 *   - Qanat System + Arg-e Bam (hasOasisFortressSynergy): +12% extra fortification and halved kahgel erosion rate per tick.
 *   - Chogha Zanbil Ziggurat + Arg-e Bam (hasTwinFortressSynergy): +14% extra defense power and -12% extra raid/crisis damage reduction (total cap 60%).
 *   - Yazd Windcatchers + Traditional Icehouse + Arg-e Bam (hasDesertCitadelTriadSynergy): +15% extra garrison resilience and +6 citizen morale.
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
import { QANAT_MONUMENT_ID } from './iranShahrQanatEngine';
import { CHOGHA_ZANBIL_MONUMENT_ID } from './iranShahrChoghaZanbilEngine';
import { WINDCATCHERS_MONUMENT_ID } from './iranShahrWindcatchersEngine';
import { ICEHOUSE_MONUMENT_ID } from './iranShahrIcehouseEngine';

export const ARG_BAM_MONUMENT_ID = 'bam_citadel' as const;
export const ARG_BAM_STORAGE_KEY = 'takvin_iranshahr_arg_bam_op_v1';
export const ARG_BAM_MIN_EFFICIENCY_FLOOR = 0.6;
export const ARG_BAM_RESTORATION_THRESHOLD_PERCENT = 65;
export const ARG_BAM_MAX_CRISIS_DAMAGE_REDUCTION_RATIO = 0.6;

export type ArgBamCitadelMode =
  | 'clay_ramparts'
  | 'garrison_bastion'
  | 'caravan_citadel';

export interface ArgBamModePreset {
  readonly id: ArgBamCitadelMode;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly fortificationBonusRatio: number;
  readonly garrisonResilienceRatio: number;
  readonly caravanGoldBonusRatio: number;
  readonly raidDamageReductionRatio: number;
  readonly moraleBonus: number;
  readonly kahgelErosionRatePerTick: number;
}

export interface ArgBamOperationalState {
  citadelMode: ArgBamCitadelMode;
  kahgelErosionPercent: number; // 0 تا 100، پیش‌فرض 0
}

export interface ArgBamSnapshot {
  isConstructed: boolean;
  citadelMode: ArgBamCitadelMode;
  kahgelErosionPercent: number;
  needsKahgelRepair: boolean;
  efficiencyFactor: number; // 0.6 تا 1.0 (هنگام ساخته‌نشدن 0)
  hasOasisFortressSynergy: boolean; // قنات و کاریز باستانی + ارگ بم
  hasTwinFortressSynergy: boolean; // زیگورات چغازنبیل + ارگ بم
  hasDesertCitadelTriadSynergy: boolean; // بادگیرهای یزد + یخچال خشتی + ارگ بم
  fortificationBonusRatio: number;
  fortificationBonusPercent: number;
  garrisonResilienceRatio: number;
  garrisonResiliencePercent: number;
  caravanGoldBonusRatio: number;
  caravanGoldBonusPercent: number;
  raidDamageReductionRatio: number;
  raidDamageReductionPercent: number;
  moraleBonus: number;
  kahgelErosionRatePerTick: number;
}

export const ARG_BAM_MODE_PRESETS: Readonly<
  Record<ArgBamCitadelMode, ArgBamModePreset>
> = {
  clay_ramparts: {
    id: 'clay_ramparts',
    titleFa: 'حصارهای خشتی متعادل',
    subtitleFa:
      'دیوارهای قطور کاه‌گلی با بافت سنتی کرمان؛ توازن پایدار میان استحکامات شهر، تاب‌آوری پادگان و درآمد کاروان‌ها',
    fortificationBonusRatio: 0.32,
    garrisonResilienceRatio: 0.18,
    caravanGoldBonusRatio: 0.10,
    raidDamageReductionRatio: 0,
    moraleBonus: 0,
    kahgelErosionRatePerTick: 2,
  },
  garrison_bastion: {
    id: 'garrison_bastion',
    titleFa: 'پادگان و برج‌های دیده‌بانی',
    subtitleFa:
      'استقرار سربازان خبره در ۴ برج مدور استوانه‌ای؛ بیشترین قدرت دفاعی شهر، تاب‌آوری قهرمانان و مهار هجوم',
    fortificationBonusRatio: 0.45,
    garrisonResilienceRatio: 0.30,
    caravanGoldBonusRatio: 0,
    raidDamageReductionRatio: 0.18,
    moraleBonus: 0,
    kahgelErosionRatePerTick: 5,
  },
  caravan_citadel: {
    id: 'caravan_citadel',
    titleFa: 'دژ کاروانی و بازار خشتی',
    subtitleFa:
      'گشایش کاروان‌سراهای درون ارگ و حجره‌های بازرگانی؛ جهش درآمد طلای کاروان‌ها، آرامش مردم و حفظ اندود کاهگل',
    fortificationBonusRatio: 0.20,
    garrisonResilienceRatio: 0.10,
    caravanGoldBonusRatio: 0.26,
    raidDamageReductionRatio: 0,
    moraleBonus: 4,
    kahgelErosionRatePerTick: 0,
  },
};

export const ARG_BAM_DEFAULT_OPERATIONAL_STATE: Readonly<ArgBamOperationalState> = {
  citadelMode: 'clay_ramparts',
  kahgelErosionPercent: 0,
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

export function isArgBamCitadelMode(value: unknown): value is ArgBamCitadelMode {
  return (
    value === 'clay_ramparts' ||
    value === 'garrison_bastion' ||
    value === 'caravan_citadel'
  );
}

export function isArgBamConstructed(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): boolean {
  return Boolean(save?.unlockedMonuments?.[ARG_BAM_MONUMENT_ID]);
}

export function getArgBamStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(ARG_BAM_STORAGE_KEY, saveId);
}

export function sanitizeArgBamOperationalState(
  raw: unknown,
): ArgBamOperationalState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...ARG_BAM_DEFAULT_OPERATIONAL_STATE };
  }
  const parsed = raw as Partial<ArgBamOperationalState>;
  return {
    citadelMode: isArgBamCitadelMode(parsed.citadelMode)
      ? parsed.citadelMode
      : 'clay_ramparts',
    kahgelErosionPercent:
      Math.round(clampFinite(Number(parsed.kahgelErosionPercent), 0, 100, 0) * 10) / 10,
  };
}

export function loadArgBamOperationalState(
  saveId?: string | null,
): ArgBamOperationalState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(getArgBamStorageKey(saveId));
      if (raw) {
        return sanitizeArgBamOperationalState(JSON.parse(raw));
      }
    }
  } catch {
    // fallback to safe default
  }
  return { ...ARG_BAM_DEFAULT_OPERATIONAL_STATE };
}

export function saveArgBamOperationalState(
  state: ArgBamOperationalState,
  saveId?: string | null,
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const clean = sanitizeArgBamOperationalState(state);
      window.localStorage.setItem(getArgBamStorageKey(saveId), JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT, { detail: clean }));
    }
  } catch {
    // ignore storage write errors
  }
}

/**
 * مرمت اندود کاهگل ارگ بم (بازگرداندن فرسایش به صفر درصد).
 */
export function repairArgBamKahgel(
  operational: ArgBamOperationalState,
): ArgBamOperationalState {
  return {
    citadelMode: isArgBamCitadelMode(operational?.citadelMode)
      ? operational.citadelMode
      : 'clay_ramparts',
    kahgelErosionPercent: 0,
  };
}

/**
 * Zero-allocation mutator for hot paths (writes directly into a pre-allocated snapshot object).
 */
export function computeArgBamSnapshotInto(
  out: ArgBamSnapshot,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: ArgBamOperationalState = ARG_BAM_DEFAULT_OPERATIONAL_STATE,
): ArgBamSnapshot {
  const constructed = isArgBamConstructed(save);
  const mode: ArgBamCitadelMode = isArgBamCitadelMode(operational?.citadelMode)
    ? operational.citadelMode
    : 'clay_ramparts';
  const erosion =
    Math.round(clampFinite(Number(operational?.kahgelErosionPercent), 0, 100, 0) * 10) / 10;

  out.isConstructed = constructed;
  out.citadelMode = mode;
  out.kahgelErosionPercent = constructed ? erosion : 0;

  if (!constructed) {
    out.needsKahgelRepair = false;
    out.efficiencyFactor = 0;
    out.hasOasisFortressSynergy = false;
    out.hasTwinFortressSynergy = false;
    out.hasDesertCitadelTriadSynergy = false;
    out.fortificationBonusRatio = 0;
    out.fortificationBonusPercent = 0;
    out.garrisonResilienceRatio = 0;
    out.garrisonResiliencePercent = 0;
    out.caravanGoldBonusRatio = 0;
    out.caravanGoldBonusPercent = 0;
    out.raidDamageReductionRatio = 0;
    out.raidDamageReductionPercent = 0;
    out.moraleBonus = 0;
    out.kahgelErosionRatePerTick = 0;
    return out;
  }

  const preset = ARG_BAM_MODE_PRESETS[mode];
  const needsKahgelRepair = erosion >= ARG_BAM_RESTORATION_THRESHOLD_PERCENT;

  // ضریب بازدهی با افزایش فرسایش کاهش می‌یابد اما هرگز از ۰.۶ کمتر نمی‌شود (جلوگیری از Soft-Lock)
  const efficiencyFactor = Number(
    Math.max(
      ARG_BAM_MIN_EFFICIENCY_FLOOR,
      Math.min(1.0, 1.0 - 0.4 * (erosion / 100)),
    ).toFixed(3),
  );

  // هم‌افزایی دژ کویری: قنات و کاریز باستانی + ارگ بم
  const hasOasisFortressSynergy = Boolean(
    save?.unlockedMonuments?.[QANAT_MONUMENT_ID] &&
      save?.unlockedMonuments?.[ARG_BAM_MONUMENT_ID],
  );

  // هم‌افزایی دژ دوقلو: زیگورات چغازنبیل + ارگ بم
  const hasTwinFortressSynergy = Boolean(
    save?.unlockedMonuments?.[CHOGHA_ZANBIL_MONUMENT_ID] &&
      save?.unlockedMonuments?.[ARG_BAM_MONUMENT_ID],
  );

  // هم‌افزایی سه‌گانه دژ کویری: بادگیرهای یزد + یخچال خشتی باستانی + ارگ بم
  const hasDesertCitadelTriadSynergy = Boolean(
    save?.unlockedMonuments?.[WINDCATCHERS_MONUMENT_ID] &&
      save?.unlockedMonuments?.[ICEHOUSE_MONUMENT_ID] &&
      save?.unlockedMonuments?.[ARG_BAM_MONUMENT_ID],
  );

  const totalFortificationRatio = Number(
    (
      preset.fortificationBonusRatio * efficiencyFactor +
      (hasOasisFortressSynergy ? 0.12 : 0) +
      (hasTwinFortressSynergy ? 0.14 : 0)
    ).toFixed(3),
  );

  const totalGarrisonRatio = Number(
    (
      preset.garrisonResilienceRatio * efficiencyFactor +
      (hasDesertCitadelTriadSynergy ? 0.15 : 0)
    ).toFixed(3),
  );

  const totalCaravanGoldRatio = Number(
    (preset.caravanGoldBonusRatio * efficiencyFactor).toFixed(3),
  );

  const totalRaidDamageReductionRatio = Number(
    Math.min(
      ARG_BAM_MAX_CRISIS_DAMAGE_REDUCTION_RATIO,
      Math.max(
        0,
        preset.raidDamageReductionRatio * efficiencyFactor +
          (hasTwinFortressSynergy ? 0.12 : 0),
      ),
    ).toFixed(3),
  );

  const totalMoraleBonus = Math.round(
    (preset.moraleBonus + (hasDesertCitadelTriadSynergy ? 6 : 0)) * efficiencyFactor,
  );

  const erosionRatePerTick = hasOasisFortressSynergy
    ? Number((preset.kahgelErosionRatePerTick * 0.5).toFixed(1))
    : preset.kahgelErosionRatePerTick;

  out.needsKahgelRepair = needsKahgelRepair;
  out.efficiencyFactor = efficiencyFactor;
  out.hasOasisFortressSynergy = hasOasisFortressSynergy;
  out.hasTwinFortressSynergy = hasTwinFortressSynergy;
  out.hasDesertCitadelTriadSynergy = hasDesertCitadelTriadSynergy;
  out.fortificationBonusRatio = totalFortificationRatio;
  out.fortificationBonusPercent = Math.round(totalFortificationRatio * 100);
  out.garrisonResilienceRatio = totalGarrisonRatio;
  out.garrisonResiliencePercent = Math.round(totalGarrisonRatio * 100);
  out.caravanGoldBonusRatio = totalCaravanGoldRatio;
  out.caravanGoldBonusPercent = Math.round(totalCaravanGoldRatio * 100);
  out.raidDamageReductionRatio = totalRaidDamageReductionRatio;
  out.raidDamageReductionPercent = Math.round(totalRaidDamageReductionRatio * 100);
  out.moraleBonus = totalMoraleBonus;
  out.kahgelErosionRatePerTick = erosionRatePerTick;

  return out;
}

export function computeArgBamSnapshot(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: ArgBamOperationalState = ARG_BAM_DEFAULT_OPERATIONAL_STATE,
): ArgBamSnapshot {
  const out: ArgBamSnapshot = {
    isConstructed: false,
    citadelMode: 'clay_ramparts',
    kahgelErosionPercent: 0,
    needsKahgelRepair: false,
    efficiencyFactor: 0,
    hasOasisFortressSynergy: false,
    hasTwinFortressSynergy: false,
    hasDesertCitadelTriadSynergy: false,
    fortificationBonusRatio: 0,
    fortificationBonusPercent: 0,
    garrisonResilienceRatio: 0,
    garrisonResiliencePercent: 0,
    caravanGoldBonusRatio: 0,
    caravanGoldBonusPercent: 0,
    raidDamageReductionRatio: 0,
    raidDamageReductionPercent: 0,
    moraleBonus: 0,
    kahgelErosionRatePerTick: 0,
  };
  return computeArgBamSnapshotInto(out, save, operational);
}

const _argBamScratchSnapshot: ArgBamSnapshot = {
  isConstructed: false,
  citadelMode: 'clay_ramparts',
  kahgelErosionPercent: 0,
  needsKahgelRepair: false,
  efficiencyFactor: 0,
  hasOasisFortressSynergy: false,
  hasTwinFortressSynergy: false,
  hasDesertCitadelTriadSynergy: false,
  fortificationBonusRatio: 0,
  fortificationBonusPercent: 0,
  garrisonResilienceRatio: 0,
  garrisonResiliencePercent: 0,
  caravanGoldBonusRatio: 0,
  caravanGoldBonusPercent: 0,
  raidDamageReductionRatio: 0,
  raidDamageReductionPercent: 0,
  moraleBonus: 0,
  kahgelErosionRatePerTick: 0,
};

/**
 * اعمال بونوس استحکامات دفاعی شهر و ارتش از طریق ارگ بم.
 * کاملاً ایمن در برابر NaN، Infinity و مقادیر منفی.
 */
export function applyArgBamFortificationBonus(
  baseDefensePower: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: ArgBamOperationalState = ARG_BAM_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseDefensePower, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isArgBamConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeArgBamSnapshotInto(
    _argBamScratchSnapshot,
    save,
    operational,
  );
  return Number((safeBase * (1 + snapshot.fortificationBonusRatio)).toFixed(3));
}

/**
 * اعمال بونوس تاب‌آوری پادگان و قهرمانان از طریق ارگ بم.
 */
export function applyArgBamGarrisonResilienceBonus(
  baseResilienceOrPower: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: ArgBamOperationalState = ARG_BAM_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseResilienceOrPower, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isArgBamConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeArgBamSnapshotInto(
    _argBamScratchSnapshot,
    save,
    operational,
  );
  return Number((safeBase * (1 + snapshot.garrisonResilienceRatio)).toFixed(3));
}

/**
 * اعمال بونوس درآمد طلای کاروان‌های تجاری از طریق ارگ بم.
 */
export function applyArgBamCaravanGoldBonus(
  baseGoldIncome: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: ArgBamOperationalState = ARG_BAM_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(baseGoldIncome, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isArgBamConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeArgBamSnapshotInto(
    _argBamScratchSnapshot,
    save,
    operational,
  );
  return Number((safeBase * (1 + snapshot.caravanGoldBonusRatio)).toFixed(3));
}

/**
 * کاهش خسارت بحران‌ها و هجوم‌ها بر شهر از طریق ارگ بم با سقف کلی ۶۰٪.
 */
export function applyArgBamRaidDamageReduction(
  basePenalty: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: ArgBamOperationalState = ARG_BAM_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = clampFinite(basePenalty, 0, Number.MAX_SAFE_INTEGER, 0);
  if (safeBase === 0 || !isArgBamConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeArgBamSnapshotInto(
    _argBamScratchSnapshot,
    save,
    operational,
  );
  return Number((safeBase * (1 - snapshot.raidDamageReductionRatio)).toFixed(3));
}

/**
 * اعمال بونوس رضایت شهروندان از طریق ارگ بم با سقف ۱۰۰.
 */
export function applyArgBamMoraleBonus(
  baseMoralePct: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: ArgBamOperationalState = ARG_BAM_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = Math.max(
    0,
    Math.min(100, Math.round(clampFinite(baseMoralePct, 0, 100, 75))),
  );
  if (!isArgBamConstructed(save)) {
    return safeBase;
  }
  const snapshot = computeArgBamSnapshotInto(
    _argBamScratchSnapshot,
    save,
    operational,
  );
  return Math.min(100, safeBase + snapshot.moraleBonus);
}

/**
 * پیشروی یک تیک فرسایش اندود کاهگل ارگ بم (نصف شدن نرخ فرسایش در هم‌افزایی با قنات).
 */
export function advanceArgBamErosionTick(
  operational: ArgBamOperationalState,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): ArgBamOperationalState {
  const safeMode = isArgBamCitadelMode(operational?.citadelMode)
    ? operational.citadelMode
    : 'clay_ramparts';
  const currentErosion =
    Math.round(clampFinite(Number(operational?.kahgelErosionPercent), 0, 100, 0) * 10) / 10;

  if (!isArgBamConstructed(save)) {
    return {
      citadelMode: safeMode,
      kahgelErosionPercent: currentErosion,
    };
  }

  const preset = ARG_BAM_MODE_PRESETS[safeMode];
  const hasOasisFortressSynergy = Boolean(
    save?.unlockedMonuments?.[QANAT_MONUMENT_ID] &&
      save?.unlockedMonuments?.[ARG_BAM_MONUMENT_ID],
  );
  const delta = hasOasisFortressSynergy
    ? Number((preset.kahgelErosionRatePerTick * 0.5).toFixed(1))
    : preset.kahgelErosionRatePerTick;
  const nextErosion = Math.round(clampFinite(currentErosion + delta, 0, 100, 0) * 10) / 10;

  return {
    citadelMode: preset.id,
    kahgelErosionPercent: nextErosion,
  };
}

/**
 * احداث اتمیک ارگ بم در فایل ذخیره ایران‌شهر با کسر واقعی طلا، انرژی و سنگ مطابق رجیستری.
 */
export function constructArgBam(
  save: IranShahrSaveData,
): IranShahrMonumentBuildResult {
  const spec = getIranShahrMonumentById(ARG_BAM_MONUMENT_ID);
  const cost = spec?.baseCost ?? { gold: 300, energy: 100, stone: 600 };
  return buildIranShahrMonumentInSave(save, ARG_BAM_MONUMENT_ID, cost);
}
