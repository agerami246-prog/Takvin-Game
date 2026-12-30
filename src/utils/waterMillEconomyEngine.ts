/**
 * Canonical Water Mill Building Data & Deterministic City Water Economy Engine.
 *
 * Pure, side-effect-free calculations (zero side effects on import, all numeric
 * inputs guarded by `Number.isFinite`) compatible with `schemaVersion: 2` saves.
 */

import type { VillageBuildingKind, VillagePlotState } from '../types/game';
import { MAX_BUILDING_LEVEL } from './buildingUpgrade5TierConfig';

export interface CanonicalVillageBuildingDefinition {
  readonly kind: VillageBuildingKind;
  readonly nameFa: string;
  readonly descriptionFa: string;
  readonly goldCost: number;
  readonly energyCost: number;
  readonly diamondCost: number;
  readonly maxLevel: number;
  readonly baseWaterOutputPerTick: number;
}

export const WATER_MILL_ECONOMY_CONFIG = {
  baseWaterOutputPerMill: 15,
  defaultBaseWaterSupply: 12,
  waterDemandPerCitizen: 0.25,
  maxLevel: MAX_BUILDING_LEVEL,
  /** Coverage percent gained per climate/year tick per unit of water mill output. */
  waterCoverageGainPerOutputUnit: 0.22,
  /** Maximum water coverage percentage boost per tick from Water Mills. */
  maxWaterCoverageGainPerTick: 8,
  /** Hydro-mechanical irrigation synergy contributing to energy/food sustenance per unit of water output. */
  energySynergyPerOutputUnit: 0.35,
  /** Level multipliers aligned with 5-tier building progression (Lv.1 -> Lv.5). */
  levelOutputMultipliers: {
    1: 1.0,
    2: 1.6,
    3: 2.4,
    4: 3.5,
    5: 5.0,
  } as Readonly<Record<1 | 2 | 3 | 4 | 5, number>>,
} as const;

export const WATER_MILL_BUILDING_DEFINITION: CanonicalVillageBuildingDefinition = {
  kind: 'water_mill',
  nameFa: 'آسیاب آب (Water Mill)',
  descriptionFa: 'تأمین آب پایدار شهر، رفع بحران کم‌آبی و تقویت رشد جمعیت',
  goldCost: 160,
  energyCost: 30,
  diamondCost: 0,
  maxLevel: WATER_MILL_ECONOMY_CONFIG.maxLevel,
  baseWaterOutputPerTick: WATER_MILL_ECONOMY_CONFIG.baseWaterOutputPerMill,
} as const;

export const CANONICAL_VILLAGE_BUILDINGS: Readonly<
  Record<VillageBuildingKind, CanonicalVillageBuildingDefinition>
> = {
  house: {
    kind: 'house',
    nameFa: 'خانه (House)',
    descriptionFa: 'اقامتگاه شهروندان و افزایش ۵۰ واحدی سقف جمعیت شهر',
    goldCost: 100,
    energyCost: 0,
    diamondCost: 0,
    maxLevel: MAX_BUILDING_LEVEL,
    baseWaterOutputPerTick: 0,
  },
  barracks: {
    kind: 'barracks',
    nameFa: 'سربازخانه (Barracks)',
    descriptionFa: 'مرکز آموزش و تجهیز نیروهای نگهبان و ارتش سیاره',
    goldCost: 200,
    energyCost: 100,
    diamondCost: 0,
    maxLevel: MAX_BUILDING_LEVEL,
    baseWaterOutputPerTick: 0,
  },
  lab: {
    kind: 'lab',
    nameFa: 'آزمایشگاه (Lab)',
    descriptionFa: 'پژوهشکده پیشرفته و دو برابر شدن سرعت تولید دانش',
    goldCost: 300,
    energyCost: 0,
    diamondCost: 50,
    maxLevel: MAX_BUILDING_LEVEL,
    baseWaterOutputPerTick: 0,
  },
  farm: {
    kind: 'farm',
    nameFa: 'مزرعه انرژی (Farm)',
    descriptionFa: 'مولد زیستی و تأمین انرژی پایدار سالانه برای رشد جمعیت',
    goldCost: 150,
    energyCost: 0,
    diamondCost: 0,
    maxLevel: MAX_BUILDING_LEVEL,
    baseWaterOutputPerTick: 0,
  },
  water_mill: WATER_MILL_BUILDING_DEFINITION,
} as const;

export interface CityWaterBalanceEvaluation {
  readonly supply: number;
  readonly demand: number;
  readonly netBalance: number;
  readonly isCrisis: boolean;
  readonly recommendedMills: number;
}

export interface VillageWaterMillSummary {
  readonly count: number;
  readonly avgLevel: number;
  readonly totalWaterOutput: number;
}

function roundToTwoDecimals(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

function sanitizeNonNegativeFinite(value: number | undefined, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, value);
}

function sanitizeMillCount(waterMillCount: number): number {
  if (typeof waterMillCount !== 'number' || !Number.isFinite(waterMillCount)) {
    return 0;
  }
  return Math.max(0, Math.floor(waterMillCount));
}

function sanitizeAvgLevel(avgLevel?: number): number {
  if (typeof avgLevel !== 'number' || !Number.isFinite(avgLevel)) {
    return 1;
  }
  return Math.min(WATER_MILL_ECONOMY_CONFIG.maxLevel, Math.max(1, avgLevel));
}

/**
 * Resolves the Water Mill output multiplier for any finite level in [1, 5],
 * matching the exact 5-tier multipliers at integer levels and smoothly
 * interpolating between tiers for fractional average levels.
 */
export function resolveWaterMillLevelMultiplier(avgLevel = 1): number {
  const clamped = sanitizeAvgLevel(avgLevel);
  const lowTier = Math.floor(clamped) as 1 | 2 | 3 | 4 | 5;
  const highTier = Math.ceil(clamped) as 1 | 2 | 3 | 4 | 5;
  const lowMult = WATER_MILL_ECONOMY_CONFIG.levelOutputMultipliers[lowTier];
  const highMult = WATER_MILL_ECONOMY_CONFIG.levelOutputMultipliers[highTier];
  if (lowTier === highTier) {
    return lowMult;
  }
  const fraction = clamped - lowTier;
  return lowMult + (highMult - lowMult) * fraction;
}

/**
 * Computes total deterministic water output per tick/year produced by
 * `waterMillCount` Water Mills operating at `avgLevel` (clamped to Lv.1..Lv.5).
 */
export function computeWaterMillOutput(waterMillCount: number, avgLevel = 1): number {
  const safeCount = sanitizeMillCount(waterMillCount);
  if (safeCount === 0) {
    return 0;
  }
  const multiplier = resolveWaterMillLevelMultiplier(avgLevel);
  return roundToTwoDecimals(
    safeCount * WATER_MILL_ECONOMY_CONFIG.baseWaterOutputPerMill * multiplier,
  );
}

/**
 * Evaluates a city's deterministic water supply/demand balance, crisis flag,
 * and recommended additional Water Mills needed to resolve any deficit.
 */
export function evaluateCityWaterBalance(
  population: number,
  waterMillCount: number,
  avgLevel = 1,
  baseWaterSupply: number = WATER_MILL_ECONOMY_CONFIG.defaultBaseWaterSupply,
): CityWaterBalanceEvaluation {
  const safePopulation = sanitizeNonNegativeFinite(population, 0);
  const safeMillCount = sanitizeMillCount(waterMillCount);
  const safeAvgLevel = sanitizeAvgLevel(avgLevel);
  const safeBaseSupply = sanitizeNonNegativeFinite(
    baseWaterSupply,
    WATER_MILL_ECONOMY_CONFIG.defaultBaseWaterSupply,
  );

  const millOutput = computeWaterMillOutput(safeMillCount, safeAvgLevel);
  const supply = roundToTwoDecimals(safeBaseSupply + millOutput);
  const demand = roundToTwoDecimals(
    safePopulation * WATER_MILL_ECONOMY_CONFIG.waterDemandPerCitizen,
  );
  const netBalance = roundToTwoDecimals(supply - demand);
  const isCrisis = demand > supply;

  let recommendedMills = 0;
  if (isCrisis) {
    const shortfall = demand - supply;
    const referenceLevel = safeMillCount > 0 ? safeAvgLevel : 1;
    const outputPerMill = computeWaterMillOutput(1, referenceLevel);
    recommendedMills = outputPerMill > 0 ? Math.ceil(shortfall / outputPerMill) : 0;
  }

  return {
    supply,
    demand,
    netBalance,
    isCrisis,
    recommendedMills,
  };
}

/**
 * Computes the bounded water-coverage percentage gain per climate/year tick
 * contributed by built Water Mills.
 */
export function computeWaterCoverageGainPerTick(
  waterMillCount: number,
  avgLevel = 1,
): number {
  const output = computeWaterMillOutput(waterMillCount, avgLevel);
  if (output <= 0) return 0;
  const rawGain = output * WATER_MILL_ECONOMY_CONFIG.waterCoverageGainPerOutputUnit;
  return Math.round(
    Math.min(WATER_MILL_ECONOMY_CONFIG.maxWaterCoverageGainPerTick, rawGain) * 10,
  ) / 10;
}

/**
 * Extracts Water Mill count, average level, and total water output from a
 * `schemaVersion: 2` village plots array (backward-compatible with saves that
 * have `undefined`, empty, or zero `'water_mill'` entries).
 */
export function summarizeWaterMillsFromPlots(
  villagePlots?: readonly (VillagePlotState & { level?: number })[] | null,
  levelLookup?: Readonly<Record<string, number>> | null,
): VillageWaterMillSummary {
  if (!Array.isArray(villagePlots) || villagePlots.length === 0) {
    return {
      count: 0,
      avgLevel: 1,
      totalWaterOutput: 0,
    };
  }

  let count = 0;
  let totalLevel = 0;

  for (const plot of villagePlots) {
    if (!plot || plot.kind !== 'water_mill') continue;
    count += 1;
    const fromPlot =
      typeof plot.level === 'number' && Number.isFinite(plot.level) ? plot.level : undefined;
    const fromLookupById =
      levelLookup &&
      typeof plot.plotId === 'string' &&
      typeof levelLookup[plot.plotId] === 'number' &&
      Number.isFinite(levelLookup[plot.plotId])
        ? levelLookup[plot.plotId]
        : undefined;
    const fromLookupByKind =
      levelLookup &&
      typeof levelLookup.kind_water_mill === 'number' &&
      Number.isFinite(levelLookup.kind_water_mill)
        ? levelLookup.kind_water_mill
        : levelLookup &&
            typeof levelLookup.kind_watermill === 'number' &&
            Number.isFinite(levelLookup.kind_watermill)
          ? levelLookup.kind_watermill
          : undefined;

    const resolvedLevel = sanitizeAvgLevel(fromPlot ?? fromLookupById ?? fromLookupByKind ?? 1);
    totalLevel += resolvedLevel;
  }

  if (count === 0) {
    return {
      count: 0,
      avgLevel: 1,
      totalWaterOutput: 0,
    };
  }

  const avgLevel = roundToTwoDecimals(totalLevel / count);
  return {
    count,
    avgLevel,
    totalWaterOutput: computeWaterMillOutput(count, avgLevel),
  };
}
