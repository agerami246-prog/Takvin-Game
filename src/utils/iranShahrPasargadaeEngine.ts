/**
 * @file iranShahrPasargadaeEngine.ts
 * @description Pure deterministic engine for Pasargadae and Persian Garden
 * (Iran-Shahr Planet, Roadmap 3, Phase 9 — [جشنواره]).
 * Zero-allocation helpers, offline-first, garden vitality dynamics,
 * triad synergy with Shushtar & Qanat, and 100% schemaVersion: 2 compatible.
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
import { QANAT_MONUMENT_ID } from './iranShahrQanatEngine';

export const PASARGADAE_MONUMENT_ID = 'pasargadae_garden' as const;
export const PASARGADAE_STORAGE_KEY = 'takvin_iranshahr_pasargadae_op_v1';
export const PASARGADAE_MIN_EFFICIENCY_FLOOR = 0.6;
export const PASARGADAE_LOW_VITALITY_THRESHOLD_PERCENT = 50;

export type PasargadaeGardenMode = 'harmony_sanctuary' | 'royal_banquet' | 'cypress_nursery';

export interface PasargadaeGardenPreset {
  readonly id: PasargadaeGardenMode;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly moraleBonus: number;
  readonly generationGrowthBonusRatio: number;
  readonly centralPlateauFertilityBonus: number;
  readonly culturalWisdomBonusRatio: number;
  readonly serenityRadius: number;
  readonly vitalityDeltaPerTick: number;
}

export interface PasargadaeOperationalState {
  gardenMode: PasargadaeGardenMode;
  gardenVitalityPercent: number; // 0 تا 100، پیش‌فرض 100
}

export interface PasargadaeSnapshot {
  isConstructed: boolean;
  gardenMode: PasargadaeGardenMode;
  gardenVitalityPercent: number;
  isVitalityLow: boolean;
  efficiencyFactor: number; // 0.6 (در صفر درصد سرزندگی) تا 1.0 (در ۱۰۰ درصد سرزندگی)
  hasQanatGardenSynergy: boolean; // هم‌افزایی قنات + پاسارگاد (+۵ رضایت و +۶٪ رشد نسل)
  hasParadiseTriadSynergy: boolean; // هم‌افزایی شوشتر + قنات + پاسارگاد (+۴ رضایت دیگر و مصونیت کامل سرزندگی)
  moraleBonus: number;
  generationGrowthBonusRatio: number;
  generationGrowthBonusPercent: number;
  centralPlateauFertilityBonus: number;
  culturalWisdomBonusRatio: number;
  serenityRadius: number;
  vitalityDeltaPerTick: number;
}

export const PASARGADAE_GARDEN_PRESETS: Readonly<Record<PasargadaeGardenMode, PasargadaeGardenPreset>> = {
  harmony_sanctuary: {
    id: 'harmony_sanctuary',
    titleFa: 'آرامش چهارباغ',
    subtitleFa: 'تقارن چهارگانه، جوی‌های آب فیروزه‌ای، اعتلای روح و پایداری نسل‌ها',
    moraleBonus: 12,
    generationGrowthBonusRatio: 0.18,
    centralPlateauFertilityBonus: 0.16,
    culturalWisdomBonusRatio: 0,
    serenityRadius: 175,
    vitalityDeltaPerTick: 0,
  },
  royal_banquet: {
    id: 'royal_banquet',
    titleFa: 'جشن و بارعام شاهی',
    subtitleFa: 'گردهمایی باکوه اقوام، بارعام درباری و رشد پرشتاب خرد فرهنگی',
    moraleBonus: 20,
    generationGrowthBonusRatio: 0.12,
    centralPlateauFertilityBonus: 0,
    culturalWisdomBonusRatio: 0.10,
    serenityRadius: 210,
    vitalityDeltaPerTick: -3,
  },
  cypress_nursery: {
    id: 'cypress_nursery',
    titleFa: 'نهالستان و پیوند نسل‌ها',
    subtitleFa: 'پرورش سروهای جوان، شتاب در زادوولد و پیوند ریشه‌دار نسل‌های نوین',
    moraleBonus: 8,
    generationGrowthBonusRatio: 0.28,
    centralPlateauFertilityBonus: 0.26,
    culturalWisdomBonusRatio: 0,
    serenityRadius: 160,
    vitalityDeltaPerTick: 4,
  },
};

export const PASARGADAE_DEFAULT_OPERATIONAL_STATE: Readonly<PasargadaeOperationalState> = {
  gardenMode: 'harmony_sanctuary',
  gardenVitalityPercent: 100,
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

export function isPasargadaeGardenMode(value: unknown): value is PasargadaeGardenMode {
  return value === 'harmony_sanctuary' || value === 'royal_banquet' || value === 'cypress_nursery';
}

export function isPasargadaeConstructed(save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null): boolean {
  return Boolean(save?.unlockedMonuments?.[PASARGADAE_MONUMENT_ID]);
}

export function getPasargadaeStorageKey(saveId?: string | null): string {
  return resolveIranShahrScopedStorageKey(PASARGADAE_STORAGE_KEY, saveId);
}

export function sanitizePasargadaeOperationalState(raw: unknown): PasargadaeOperationalState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...PASARGADAE_DEFAULT_OPERATIONAL_STATE };
  }
  const parsed = raw as Partial<PasargadaeOperationalState>;
  return {
    gardenMode: isPasargadaeGardenMode(parsed.gardenMode)
      ? parsed.gardenMode
      : 'harmony_sanctuary',
    gardenVitalityPercent: Math.round(
      clampFinite(Number(parsed.gardenVitalityPercent), 0, 100, 100),
    ),
  };
}

export function loadPasargadaeOperationalState(
  saveId?: string | null,
): PasargadaeOperationalState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(getPasargadaeStorageKey(saveId));
      if (raw) {
        return sanitizePasargadaeOperationalState(JSON.parse(raw));
      }
    }
  } catch {
    // fallback to safe default
  }
  return { ...PASARGADAE_DEFAULT_OPERATIONAL_STATE };
}

export function savePasargadaeOperationalState(
  state: PasargadaeOperationalState,
  saveId?: string | null,
): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const clean = sanitizePasargadaeOperationalState(state);
      window.localStorage.setItem(getPasargadaeStorageKey(saveId), JSON.stringify(clean));
      window.dispatchEvent(new CustomEvent(IRANSHAHR_STATE_CHANGE_EVENT, { detail: clean }));
    }
  } catch {
    // ignore storage write errors
  }
}

/**
 * هرس، آبیاری و رسیدگی به باغ پاسارگاد (بازگرداندن سرزندگی به ۱۰۰٪).
 */
export function tendPasargadaeGarden(operational: PasargadaeOperationalState): PasargadaeOperationalState {
  return {
    gardenMode: isPasargadaeGardenMode(operational?.gardenMode) ? operational.gardenMode : 'harmony_sanctuary',
    gardenVitalityPercent: 100,
  };
}

/**
 * Zero-allocation mutator for hot paths (writes directly into a pre-allocated snapshot object).
 */
export function computePasargadaeSnapshotInto(
  out: PasargadaeSnapshot,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: PasargadaeOperationalState = PASARGADAE_DEFAULT_OPERATIONAL_STATE,
): PasargadaeSnapshot {
  const constructed = isPasargadaeConstructed(save);
  const mode: PasargadaeGardenMode = isPasargadaeGardenMode(operational.gardenMode)
    ? operational.gardenMode
    : 'harmony_sanctuary';
  const vitality = Math.round(clampFinite(operational.gardenVitalityPercent, 0, 100, 100));

  out.isConstructed = constructed;
  out.gardenMode = mode;
  out.gardenVitalityPercent = constructed ? vitality : 0;

  if (!constructed) {
    out.isVitalityLow = false;
    out.efficiencyFactor = 0;
    out.hasQanatGardenSynergy = false;
    out.hasParadiseTriadSynergy = false;
    out.moraleBonus = 0;
    out.generationGrowthBonusRatio = 0;
    out.generationGrowthBonusPercent = 0;
    out.centralPlateauFertilityBonus = 0;
    out.culturalWisdomBonusRatio = 0;
    out.serenityRadius = 0;
    out.vitalityDeltaPerTick = 0;
    return out;
  }

  const preset = PASARGADAE_GARDEN_PRESETS[mode];
  const isVitalityLow = vitality < PASARGADAE_LOW_VITALITY_THRESHOLD_PERCENT;

  // ضریب بازدهی با کاهش سرزندگی کم می‌شود اما هرگز از ۰.۶ کمتر نمی‌شود (جلوگیری از Soft-Lock)
  const efficiencyFactor = Number(
    Math.max(
      PASARGADAE_MIN_EFFICIENCY_FLOOR,
      Math.min(1.0, 0.6 + 0.4 * (vitality / 100)),
    ).toFixed(3),
  );

  const hasQanatGardenSynergy = Boolean(
    save?.unlockedMonuments?.[QANAT_MONUMENT_ID] && save?.unlockedMonuments?.[PASARGADAE_MONUMENT_ID],
  );

  const hasParadiseTriadSynergy = Boolean(
    save?.unlockedMonuments?.[SHUSHTAR_MONUMENT_ID] &&
      save?.unlockedMonuments?.[QANAT_MONUMENT_ID] &&
      save?.unlockedMonuments?.[PASARGADAE_MONUMENT_ID],
  );

  // محاسبه پاداش رضایت دائمی (هم‌افزایی قنات: +۵، هم‌افزایی سه‌گانه: +۴ اضافه)
  const baseMorale = Math.round(preset.moraleBonus * efficiencyFactor);
  const synergyMorale = (hasQanatGardenSynergy ? 5 : 0) + (hasParadiseTriadSynergy ? 4 : 0);
  const totalMoraleBonus = baseMorale + synergyMorale;

  // نرخ رشد نسل‌ها (هم‌افزایی قنات: +۰.۰۶ اضافه)
  const baseGrowthRatio = preset.generationGrowthBonusRatio * efficiencyFactor;
  const synergyGrowthRatio = hasQanatGardenSynergy ? 0.06 : 0;
  const totalGrowthRatio = Number((baseGrowthRatio + synergyGrowthRatio).toFixed(3));

  const centralPlateauFertility = Number((preset.centralPlateauFertilityBonus * efficiencyFactor).toFixed(3));
  const culturalWisdomRatio = Number((preset.culturalWisdomBonusRatio * efficiencyFactor).toFixed(3));
  const serenityRadius = Math.round(preset.serenityRadius * efficiencyFactor);

  // در صورت هم‌افزایی سه‌گانه، حالت جشن و بارعام از افت سرزندگی مصون می‌شود
  const vitalityDeltaPerTick =
    mode === 'royal_banquet' && hasParadiseTriadSynergy ? 0 : preset.vitalityDeltaPerTick;

  out.isVitalityLow = isVitalityLow;
  out.efficiencyFactor = efficiencyFactor;
  out.hasQanatGardenSynergy = hasQanatGardenSynergy;
  out.hasParadiseTriadSynergy = hasParadiseTriadSynergy;
  out.moraleBonus = totalMoraleBonus;
  out.generationGrowthBonusRatio = totalGrowthRatio;
  out.generationGrowthBonusPercent = Math.round(totalGrowthRatio * 100);
  out.centralPlateauFertilityBonus = centralPlateauFertility;
  out.culturalWisdomBonusRatio = culturalWisdomRatio;
  out.serenityRadius = serenityRadius;
  out.vitalityDeltaPerTick = vitalityDeltaPerTick;

  return out;
}

export function computePasargadaeSnapshot(
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: PasargadaeOperationalState = PASARGADAE_DEFAULT_OPERATIONAL_STATE,
): PasargadaeSnapshot {
  const out: PasargadaeSnapshot = {
    isConstructed: false,
    gardenMode: 'harmony_sanctuary',
    gardenVitalityPercent: 0,
    isVitalityLow: false,
    efficiencyFactor: 0,
    hasQanatGardenSynergy: false,
    hasParadiseTriadSynergy: false,
    moraleBonus: 0,
    generationGrowthBonusRatio: 0,
    generationGrowthBonusPercent: 0,
    centralPlateauFertilityBonus: 0,
    culturalWisdomBonusRatio: 0,
    serenityRadius: 0,
    vitalityDeltaPerTick: 0,
  };
  return computePasargadaeSnapshotInto(out, save, operational);
}

/**
 * اعمال پاداش رضایت دائمی شهروندان ناشی از پاسارگاد و باغ ایرانی بر شاخص روحیه پایه (سقف ۱۰۰).
 */
export function applyPasargadaeMoraleBonus(
  baseMoralePct: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: PasargadaeOperationalState = PASARGADAE_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = Math.max(0, Math.min(100, Math.round(clampFinite(baseMoralePct, 0, 100, 75))));
  if (!isPasargadaeConstructed(save)) {
    return safeBase;
  }
  const snapshot = computePasargadaeSnapshot(save, operational);
  return Math.min(100, safeBase + snapshot.moraleBonus);
}

/**
 * اعمال پاداش نرخ رشد زادوولد نسل‌های تمدن ناشی از چهارباغ ایرانی پاسارگاد بر نرخ پایه رشد جمعیت.
 */
export function applyPasargadaeGenerationGrowthBonus(
  baseGrowth: number,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
  operational: PasargadaeOperationalState = PASARGADAE_DEFAULT_OPERATIONAL_STATE,
): number {
  const safeBase = Math.max(0, clampFinite(baseGrowth, 0, Number.MAX_SAFE_INTEGER, 0));
  if (safeBase === 0 || !isPasargadaeConstructed(save)) {
    return safeBase;
  }
  const snapshot = computePasargadaeSnapshot(save, operational);
  const factor = 1 + snapshot.generationGrowthBonusRatio;
  return Math.max(0, Math.round(safeBase * factor));
}

/**
 * محاسبه ضریب هاله آرامش چهارباغ پیرامون پاسارگاد برای هر نقطه جغرافیایی (x, z).
 */
export function computePasargadaeSerenityFactor(
  pointX: number,
  pointZ: number,
  gardenX: number,
  gardenZ: number,
  snapshot: Pick<PasargadaeSnapshot, 'isConstructed' | 'serenityRadius' | 'efficiencyFactor'>,
): number {
  if (!snapshot.isConstructed || snapshot.serenityRadius <= 0) return 0;
  if (
    !Number.isFinite(pointX) ||
    !Number.isFinite(pointZ) ||
    !Number.isFinite(gardenX) ||
    !Number.isFinite(gardenZ)
  ) {
    return 0;
  }
  const dx = pointX - gardenX;
  const dz = pointZ - gardenZ;
  const distSq = dx * dx + dz * dz;
  const maxR = snapshot.serenityRadius;
  if (distSq >= maxR * maxR) return 0;
  const dist = Math.sqrt(distSq);
  const falloff = 1 - dist / maxR;
  return Number(Math.max(0, Math.min(1, falloff * snapshot.efficiencyFactor)).toFixed(3));
}

/**
 * احداث اتمیک پاسارگاد و باغ ایرانی در فایل ذخیره ایران‌شهر با کسر واقعی طلا، انرژی و سنگ.
 */
export function constructPasargadaeGarden(save: IranShahrSaveData): IranShahrMonumentBuildResult {
  const spec = getIranShahrMonumentById(PASARGADAE_MONUMENT_ID);
  const cost = spec?.baseCost ?? { gold: 200, energy: 80, stone: 250 };
  return buildIranShahrMonumentInSave(save, PASARGADAE_MONUMENT_ID, cost);
}

/**
 * پیشروی یک تیک سرزندگی باغ پاسارگاد بر اساس حالت انتخابی اداره باغ و هم‌افزایی سه‌گانه بهشت‌آباد.
 */
export function advancePasargadaeVitalityTick(
  operational: PasargadaeOperationalState,
  save?: Pick<IranShahrSaveData, 'unlockedMonuments'> | null,
): PasargadaeOperationalState {
  const safeMode = isPasargadaeGardenMode(operational?.gardenMode)
    ? operational.gardenMode
    : 'harmony_sanctuary';
  const constructed = isPasargadaeConstructed(save);
  if (!constructed) {
    return {
      gardenMode: safeMode,
      gardenVitalityPercent: Math.round(clampFinite(Number(operational?.gardenVitalityPercent), 0, 100, 100)),
    };
  }

  const preset = PASARGADAE_GARDEN_PRESETS[safeMode];
  const hasParadiseTriadSynergy = Boolean(
    save?.unlockedMonuments?.[SHUSHTAR_MONUMENT_ID] &&
      save?.unlockedMonuments?.[QANAT_MONUMENT_ID] &&
      save?.unlockedMonuments?.[PASARGADAE_MONUMENT_ID],
  );

  const delta = safeMode === 'royal_banquet' && hasParadiseTriadSynergy ? 0 : preset.vitalityDeltaPerTick;
  const currentLevel = clampFinite(Number(operational?.gardenVitalityPercent), 0, 100, 100);
  const nextLevel = Math.round(clampFinite(currentLevel + delta, 0, 100, 100));

  return {
    gardenMode: preset.id,
    gardenVitalityPercent: nextLevel,
  };
}
