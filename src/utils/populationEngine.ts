/**
 * Deterministic Population Dynamics, Housing Capacity & Workforce Allocation Engine.
 *
 * Pure, side-effect-free calculations with zero floating-point drift on allocations,
 * safe clamping against NaN/Infinity/negative values, and full compatibility with
 * existing schemaVersion: 2 saves (deriving deterministic defaults when optional
 * fields are omitted).
 */

import { calculateWorkshopBonuses } from '../data/planetUpgrades';
import { getSolarBodyConfig } from '../data/solarSystem';
import type {
  Colony,
  NativeCityRelationStatus,
  PlanetUpgradesState,
  VillagePlotState,
} from '../types/game';

export type WorkforceSector = 'agriculture' | 'industry' | 'research' | 'defense';

export const WORKFORCE_SECTORS: readonly WorkforceSector[] = [
  'agriculture',
  'industry',
  'research',
  'defense',
] as const;

export const WORKFORCE_SECTOR_LABELS_FA: Record<WorkforceSector, string> = {
  agriculture: 'کشاورزی و تأمین',
  industry: 'صنعت و خزانه',
  research: 'پژوهش و دانش',
  defense: 'دفاع و پادگان',
};

export const WORKFORCE_SECTOR_SHORT_LABELS_FA: Record<WorkforceSector, string> = {
  agriculture: 'کشاورزی',
  industry: 'صنعت',
  research: 'پژوهش',
  defense: 'دفاع',
};

export type WorkforceAllocation = Record<WorkforceSector, number>;

export const DEFAULT_WORKFORCE_ALLOCATION: WorkforceAllocation = {
  agriculture: 25,
  industry: 25,
  research: 25,
  defense: 25,
};

export type WorkforcePresetId =
  | 'balanced'
  | 'agriculture'
  | 'industry'
  | 'research'
  | 'defense';

export interface WorkforcePreset {
  id: WorkforcePresetId;
  labelFa: string;
  shortLabelFa: string;
  allocation: WorkforceAllocation;
}

export const WORKFORCE_PRESETS: readonly WorkforcePreset[] = [
  {
    id: 'balanced',
    labelFa: 'متعادل',
    shortLabelFa: 'متعادل',
    allocation: { agriculture: 25, industry: 25, research: 25, defense: 25 },
  },
  {
    id: 'agriculture',
    labelFa: 'تمرکز کشاورزی',
    shortLabelFa: 'کشاورزی',
    allocation: { agriculture: 45, industry: 20, research: 20, defense: 15 },
  },
  {
    id: 'industry',
    labelFa: 'تمرکز صنعتی',
    shortLabelFa: 'صنعتی',
    allocation: { agriculture: 20, industry: 45, research: 20, defense: 15 },
  },
  {
    id: 'research',
    labelFa: 'تمرکز پژوهشی',
    shortLabelFa: 'پژوهشی',
    allocation: { agriculture: 20, industry: 20, research: 45, defense: 15 },
  },
  {
    id: 'defense',
    labelFa: 'تمرکز دفاعی',
    shortLabelFa: 'دفاعی',
    allocation: { agriculture: 20, industry: 20, research: 15, defense: 45 },
  },
] as const;

export const POPULATION_ENGINE_CONFIG = {
  baseSettlementCapacity: 150,
  capacityPerHousePlot: 50,
  capacityPerHouseUpgradeLevel: 300,
  capacityPerAlliedSettlement: 120,
  defaultColonyCapacity: 300,
  overcrowdingStartRatio: 0.85,
  overcrowdedStatusRatio: 0.95,
  minimumViablePopulation: 10,
  baseFamineDeclineRate: 0.06,
  maxFamineDeclineRate: 0.22,
  minWorkforceMultiplier: 0.75,
  maxWorkforceMultiplier: 1.45,
  neutralWorkforceShare: 25,
  fullMobilizationPopulation: 40,
} as const;

export interface WorkforceMultipliers {
  agriculture: number;
  industry: number;
  research: number;
  defense: number;
  allocation: WorkforceAllocation;
  workers: Record<WorkforceSector, number>;
  activePopulation: number;
}

export const NEUTRAL_WORKFORCE_MULTIPLIERS: WorkforceMultipliers = {
  agriculture: 1,
  industry: 1,
  research: 1,
  defense: 1,
  allocation: { ...DEFAULT_WORKFORCE_ALLOCATION },
  workers: { agriculture: 0, industry: 0, research: 0, defense: 0 },
  activePopulation: 0,
};

export interface HousingCapacityInput {
  villagePlots?: readonly VillagePlotState[];
  houseUpgradeLevel?: number;
  colonies?: readonly Colony[];
  planetUpgrades?: PlanetUpgradesState;
  isHomePlanet?: boolean;
  citiesStatus?: Record<string, NativeCityRelationStatus>;
  /** Optional explicit count of residential houses in addition to villagePlots. */
  houseCount?: number;
  /** Optional explicit count of settlements/towns in addition to allied/conquered cities. */
  settlementCount?: number;
  /** Optional planet evolution stage population ceiling multiplier (defaults to 1). */
  stagePopulationMultiplier?: number;
}

export interface HousingCapacityBreakdown {
  baseSettlement: number;
  houses: number;
  houseUpgrades: number;
  settlements: number;
  colonies: number;
  bioDomes: number;
}

export interface HousingCapacityResult {
  totalCapacity: number;
  breakdown: HousingCapacityBreakdown;
}

export type PopulationStatus =
  | 'thriving'
  | 'growing'
  | 'stagnant'
  | 'overcrowded'
  | 'famine';

export interface PopulationStatusSummary {
  status: PopulationStatus;
  labelFa: string;
  shortLabelFa: string;
  descriptionFa: string;
  utilizationPercent: number;
  headroom: number;
  isOvercrowded: boolean;
  isFamine: boolean;
}

export interface PopulationTickParams {
  currentPopulation: number;
  housingCapacity: number;
  /** Positive for food/energy surplus, negative for deficit. */
  foodBalance: number;
  /** Explicit food deficit magnitude (>= 0). When > 0, famine decline triggers. */
  foodDeficit?: number;
  /** Explicit sustenance scarcity flag (maps to economyRates.isEnergyScarce). */
  isFoodScarce?: boolean;
  /** Optional base organic growth from economyEngine (buildings, colonies, heroes, race, Dao). */
  baseGrowth?: number;
  /** Optional hard upper cap (e.g. planet.resourceCaps.population). */
  hardPopulationCap?: number;
  /** Optional minimum viable floor during famine (defaults to 10). */
  minPopulationFloor?: number;
  /** Elapsed yearly ticks (defaults to 1). */
  elapsedTicks?: number;
}

export interface PopulationTickResult {
  previousPopulation: number;
  nextPopulation: number;
  delta: number;
  housingCapacity: number;
  utilizationPercent: number;
  headroom: number;
  overcrowdingMultiplier: number;
  isOvercrowded: boolean;
  isFamine: boolean;
  famineLoss: number;
  status: PopulationStatusSummary;
}

function toSafeNonNegative(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, value);
}

function toSafeFinite(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return value;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function roundToThree(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * Normalizes any partial or raw workforce allocation into integer percentages
 * guaranteed to be non-negative and sum to exactly 100 (using largest-remainder rounding).
 */
export function normalizeWorkforceAllocation(
  allocation?: Partial<WorkforceAllocation> | null,
): WorkforceAllocation {
  if (!allocation || typeof allocation !== 'object') {
    return { ...DEFAULT_WORKFORCE_ALLOCATION };
  }

  const rawValues: Record<WorkforceSector, number> = {
    agriculture: toSafeNonNegative(allocation.agriculture, 0),
    industry: toSafeNonNegative(allocation.industry, 0),
    research: toSafeNonNegative(allocation.research, 0),
    defense: toSafeNonNegative(allocation.defense, 0),
  };

  const total =
    rawValues.agriculture +
    rawValues.industry +
    rawValues.research +
    rawValues.defense;

  if (total <= 0) {
    return { ...DEFAULT_WORKFORCE_ALLOCATION };
  }

  const exactShares = WORKFORCE_SECTORS.map((sector, index) => {
    const exact = (rawValues[sector] / total) * 100;
    const floored = Math.floor(exact);
    return {
      sector,
      index,
      floored,
      remainder: exact - floored,
    };
  });

  let remaining = 100 - exactShares.reduce((sum, entry) => sum + entry.floored, 0);

  const ranked = [...exactShares].sort((a, b) => {
    if (b.remainder !== a.remainder) return b.remainder - a.remainder;
    return a.index - b.index;
  });

  const normalized: WorkforceAllocation = {
    agriculture: 0,
    industry: 0,
    research: 0,
    defense: 0,
  };

  for (const entry of exactShares) {
    normalized[entry.sector] = entry.floored;
  }

  let cursor = 0;
  while (remaining > 0 && ranked.length > 0) {
    normalized[ranked[cursor % ranked.length].sector] += 1;
    remaining -= 1;
    cursor += 1;
  }

  return normalized;
}

/**
 * Deterministically derives a sensible default workforce allocation from existing
 * village infrastructure when a save does not carry explicit allocation settings.
 */
export function deriveDefaultWorkforceAllocation(state?: {
  villagePlots?: readonly VillagePlotState[];
  villageSoldiers?: number;
} | null): WorkforceAllocation {
  if (!state) {
    return { ...DEFAULT_WORKFORCE_ALLOCATION };
  }

  const plots = Array.isArray(state.villagePlots) ? state.villagePlots : [];
  const soldiers = Math.floor(toSafeNonNegative(state.villageSoldiers, 0));

  let farmCount = 0;
  let waterMillCount = 0;
  let houseCount = 0;
  let labCount = 0;
  let barracksCount = 0;

  for (const plot of plots) {
    if (plot.kind === 'farm') farmCount += 1;
    else if (plot.kind === 'water_mill') waterMillCount += 1;
    else if (plot.kind === 'house') houseCount += 1;
    else if (plot.kind === 'lab') labCount += 1;
    else if (plot.kind === 'barracks') barracksCount += 1;
  }

  if (
    farmCount === 0 &&
    waterMillCount === 0 &&
    houseCount === 0 &&
    labCount === 0 &&
    barracksCount === 0 &&
    soldiers === 0
  ) {
    return { ...DEFAULT_WORKFORCE_ALLOCATION };
  }

  const weights: WorkforceAllocation = {
    agriculture: 25 + farmCount * 6 + waterMillCount * 5,
    industry: 25 + houseCount * 4,
    research: 25 + labCount * 6,
    defense: 25 + barracksCount * 6 + Math.min(12, Math.floor(soldiers / 10) * 2),
  };

  return normalizeWorkforceAllocation(weights);
}

/**
 * Identifies whether a workforce allocation matches one of the built-in presets.
 */
export function resolveWorkforcePresetId(
  allocation?: Partial<WorkforceAllocation> | null,
): WorkforcePresetId | 'custom' {
  const normalized = normalizeWorkforceAllocation(allocation);
  for (const preset of WORKFORCE_PRESETS) {
    const matches = WORKFORCE_SECTORS.every(
      (sector) => normalized[sector] === preset.allocation[sector],
    );
    if (matches) {
      return preset.id;
    }
  }
  return 'custom';
}

/**
 * Computes total sustainable population housing capacity from base village shelter,
 * built house plots, house upgrade levels, allied/conquered settlements, colonies,
 * and bio-dome workshop devices.
 */
export function calculateHousingCapacity(
  state?: HousingCapacityInput | null,
): HousingCapacityResult {
  const baseSettlement = POPULATION_ENGINE_CONFIG.baseSettlementCapacity;

  if (!state) {
    return {
      totalCapacity: baseSettlement,
      breakdown: {
        baseSettlement,
        houses: 0,
        houseUpgrades: 0,
        settlements: 0,
        colonies: 0,
        bioDomes: 0,
      },
    };
  }

  const plots = Array.isArray(state.villagePlots) ? state.villagePlots : [];
  let plotHouseCount = 0;
  for (const plot of plots) {
    if (plot.kind === 'house') {
      plotHouseCount += 1;
    }
  }
  const extraHouseCount = Math.floor(toSafeNonNegative(state.houseCount, 0));
  const houses =
    (plotHouseCount + extraHouseCount) * POPULATION_ENGINE_CONFIG.capacityPerHousePlot;

  const rawUpgradeLevel = Math.floor(toSafeNonNegative(state.houseUpgradeLevel, 1));
  const upgradeLevelsAboveBase = Math.max(0, rawUpgradeLevel - 1);
  const houseUpgrades =
    upgradeLevelsAboveBase * POPULATION_ENGINE_CONFIG.capacityPerHouseUpgradeLevel;

  let citySettlements = 0;
  if (state.citiesStatus && typeof state.citiesStatus === 'object') {
    for (const status of Object.values(state.citiesStatus)) {
      if (status === 'allied' || status === 'conquered') {
        citySettlements += 1;
      }
    }
  }
  const extraSettlements = Math.floor(toSafeNonNegative(state.settlementCount, 0));
  const settlements =
    (citySettlements + extraSettlements) *
    POPULATION_ENGINE_CONFIG.capacityPerAlliedSettlement;

  const isHomePlanet = state.isHomePlanet ?? true;
  const activeColonies = isHomePlanet && Array.isArray(state.colonies) ? state.colonies : [];
  const colonies = activeColonies.reduce((sum, colony) => {
    const config = getSolarBodyConfig(colony.id);
    return sum + (config?.populationCapBonus ?? POPULATION_ENGINE_CONFIG.defaultColonyCapacity);
  }, 0);

  const bioDomes = isHomePlanet
    ? Math.round(toSafeNonNegative(calculateWorkshopBonuses(state.planetUpgrades).caps.population, 0))
    : 0;

  const rawTotalCapacity =
    baseSettlement + houses + houseUpgrades + settlements + colonies + bioDomes;
  const stageMultiplier =
    state.stagePopulationMultiplier !== undefined
      ? clamp(toSafeNonNegative(state.stagePopulationMultiplier, 1) || 1, 1, 10)
      : 1;
  const totalCapacity = Math.max(
    baseSettlement,
    Math.round(rawTotalCapacity * stageMultiplier),
  );

  return {
    totalCapacity,
    breakdown: {
      baseSettlement,
      houses,
      houseUpgrades,
      settlements,
      colonies,
      bioDomes,
    },
  };
}

/**
 * Converts workforce distribution and active population into bounded, deterministic
 * production multipliers for `economyEngine.ts`.
 *
 * - Balanced 25/25/25/25 allocation always yields exact neutral `1.0` multipliers.
 * - Specialization bonuses scale smoothly with mobilized population and are strictly
 *   clamped to `[0.75, 1.45]`.
 */
export function calculateWorkforceMultipliers(
  allocation: Partial<WorkforceAllocation> | null | undefined,
  population: number,
): WorkforceMultipliers {
  const normalized = normalizeWorkforceAllocation(allocation);
  const safePop = Math.floor(toSafeNonNegative(population, 0));

  const mobilization =
    safePop <= 0
      ? 0
      : clamp(
          Math.sqrt(safePop / POPULATION_ENGINE_CONFIG.fullMobilizationPopulation),
          0,
          1,
        );
  const scaleBonus =
    safePop <= 0 ? 0 : clamp(Math.log10(1 + safePop / 200) * 0.08, 0, 0.1);

  const computeSectorMultiplier = (share: number): number => {
    const delta = (share - POPULATION_ENGINE_CONFIG.neutralWorkforceShare) / 100;
    if (delta === 0 || mobilization === 0) {
      return 1;
    }
    const raw =
      delta > 0
        ? 1 + delta * (1 + scaleBonus) * mobilization
        : 1 + delta * mobilization;
    return roundToThree(
      clamp(
        raw,
        POPULATION_ENGINE_CONFIG.minWorkforceMultiplier,
        POPULATION_ENGINE_CONFIG.maxWorkforceMultiplier,
      ),
    );
  };

  // Partition integer worker headcounts deterministically summing to safePop
  const workers: Record<WorkforceSector, number> = {
    agriculture: 0,
    industry: 0,
    research: 0,
    defense: 0,
  };
  if (safePop > 0) {
    const rawWorkers = WORKFORCE_SECTORS.map((sector, index) => {
      const exact = (safePop * normalized[sector]) / 100;
      const floored = Math.floor(exact);
      return { sector, index, floored, remainder: exact - floored };
    });
    let leftover = safePop - rawWorkers.reduce((sum, w) => sum + w.floored, 0);
    for (const w of rawWorkers) {
      workers[w.sector] = w.floored;
    }
    const ranked = [...rawWorkers].sort((a, b) => {
      if (b.remainder !== a.remainder) return b.remainder - a.remainder;
      return a.index - b.index;
    });
    let idx = 0;
    while (leftover > 0 && ranked.length > 0) {
      workers[ranked[idx % ranked.length].sector] += 1;
      leftover -= 1;
      idx += 1;
    }
  }

  return {
    agriculture: computeSectorMultiplier(normalized.agriculture),
    industry: computeSectorMultiplier(normalized.industry),
    research: computeSectorMultiplier(normalized.research),
    defense: computeSectorMultiplier(normalized.defense),
    allocation: normalized,
    workers,
    activePopulation: safePop,
  };
}

/**
 * Produces a compact UI-ready population status classification with Persian labels
 * and housing utilization percentage across all 5 states:
 * `'thriving' | 'growing' | 'stagnant' | 'overcrowded' | 'famine'`.
 */
export function getPopulationStatusSummary(
  population: number,
  capacity: number,
  netGrowth: number,
  foodDeficit: number,
): PopulationStatusSummary {
  const safePop = Math.round(toSafeNonNegative(population, 0));
  const safeCap = Math.round(toSafeNonNegative(capacity, 0));
  const safeGrowth = Math.round(toSafeFinite(netGrowth, 0));
  const safeDeficit = toSafeNonNegative(foodDeficit, 0);

  const utilizationRatio =
    safeCap > 0 ? safePop / safeCap : safePop > 0 ? 1 : 0;
  const utilizationPercent = Math.round(
    clamp(utilizationRatio * 100, 0, 999),
  );
  const headroom = Math.max(0, safeCap - safePop);
  const isFamine = safeDeficit > 0;
  const isOvercrowded =
    safePop > 0 &&
    (safeCap <= 0 || utilizationRatio >= POPULATION_ENGINE_CONFIG.overcrowdedStatusRatio);

  if (isFamine) {
    return {
      status: 'famine',
      labelFa: 'قحطی جمعیتی',
      shortLabelFa: 'قحطی',
      descriptionFa: 'کمبود انرژی و آذوقه باعث کاهش تدریجی جمعیت شده است.',
      utilizationPercent,
      headroom,
      isOvercrowded,
      isFamine: true,
    };
  }

  if (isOvercrowded) {
    return {
      status: 'overcrowded',
      labelFa: 'ازدحام مسکن',
      shortLabelFa: 'ازدحام',
      descriptionFa: 'ظرفیت سکونتگاه‌ها پر شده؛ برای رشد بیشتر خانه بسازید یا مسکن را ارتقا دهید.',
      utilizationPercent,
      headroom,
      isOvercrowded: true,
      isFamine: false,
    };
  }

  const thrivingThreshold = Math.max(3, Math.round(safePop * 0.04));
  if (
    safeGrowth >= thrivingThreshold &&
    utilizationRatio < POPULATION_ENGINE_CONFIG.overcrowdingStartRatio
  ) {
    return {
      status: 'thriving',
      labelFa: 'جمعیت شکوفا',
      shortLabelFa: 'شکوفا',
      descriptionFa: 'مازاد منابع و ظرفیت آزاد مسکن، رشد سریع و پایدار جمعیت را تضمین کرده است.',
      utilizationPercent,
      headroom,
      isOvercrowded: false,
      isFamine: false,
    };
  }

  if (safeGrowth > 0) {
    return {
      status: 'growing',
      labelFa: 'در حال رشد',
      shortLabelFa: 'رشد',
      descriptionFa:
        utilizationRatio >= POPULATION_ENGINE_CONFIG.overcrowdingStartRatio
          ? 'جمعیت در حال رشد است اما نزدیکی به سقف مسکن سرعت رشد را کاهش داده است.'
          : 'جمعیت با آهنگ متعادل و پایدار در حال افزایش است.',
      utilizationPercent,
      headroom,
      isOvercrowded: false,
      isFamine: false,
    };
  }

  return {
    status: 'stagnant',
    labelFa: 'جمعیت راکد',
    shortLabelFa: 'راکد',
    descriptionFa: 'بدون مازاد آذوقه یا رشد پایه، جمعیت در وضعیت ثابت باقی می‌ماند.',
    utilizationPercent,
    headroom,
    isOvercrowded: false,
    isFamine: false,
  };
}

/**
 * Computes deterministic yearly population change based on food surplus/deficit,
 * housing headroom (overcrowding slowdown near cap), and minimum viable floor
 * protection during famine.
 */
export function calculatePopulationTick(
  params: PopulationTickParams,
): PopulationTickResult {
  const previousPopulation = Math.round(toSafeNonNegative(params.currentPopulation, 0));
  const housingCapacity = Math.round(toSafeNonNegative(params.housingCapacity, 0));
  const elapsedTicks = toSafeNonNegative(params.elapsedTicks ?? 1, 0);
  const foodBalance = toSafeFinite(params.foodBalance, 0);
  const effectiveFoodDeficit =
    params.foodDeficit !== undefined
      ? toSafeNonNegative(params.foodDeficit, 0)
      : foodBalance < 0
        ? -foodBalance
        : 0;
  const isFamine = Boolean(params.isFoodScarce) || effectiveFoodDeficit > 0;

  const utilizationRatio =
    housingCapacity > 0
      ? previousPopulation / housingCapacity
      : previousPopulation > 0
        ? 1
        : 0;
  const headroom = Math.max(0, housingCapacity - previousPopulation);

  let overcrowdingMultiplier = 1;
  if (housingCapacity <= 0 || previousPopulation >= housingCapacity) {
    overcrowdingMultiplier = 0;
  } else if (utilizationRatio > POPULATION_ENGINE_CONFIG.overcrowdingStartRatio) {
    const remainingBand = 1 - POPULATION_ENGINE_CONFIG.overcrowdingStartRatio;
    const rawTaper = (1 - utilizationRatio) / remainingBand;
    overcrowdingMultiplier = roundToThree(clamp(rawTaper, 0.1, 1));
  }

  if (elapsedTicks === 0) {
    const status = getPopulationStatusSummary(
      previousPopulation,
      housingCapacity,
      0,
      isFamine ? Math.max(1, effectiveFoodDeficit) : 0,
    );
    return {
      previousPopulation,
      nextPopulation: previousPopulation,
      delta: 0,
      housingCapacity,
      utilizationPercent: status.utilizationPercent,
      headroom,
      overcrowdingMultiplier,
      isOvercrowded: status.isOvercrowded,
      isFamine,
      famineLoss: 0,
      status,
    };
  }

  let nextPopulation = previousPopulation;
  let famineLoss = 0;

  if (isFamine) {
    if (previousPopulation > 0) {
      const deficitMagnitude = Math.max(1, effectiveFoodDeficit);
      const severity = clamp(
        deficitMagnitude / Math.max(20, previousPopulation * 0.25),
        0.15,
        1,
      );
      const declineRate =
        POPULATION_ENGINE_CONFIG.baseFamineDeclineRate +
        severity *
          (POPULATION_ENGINE_CONFIG.maxFamineDeclineRate -
            POPULATION_ENGINE_CONFIG.baseFamineDeclineRate);
      const lossPerTick = Math.max(1, Math.round(previousPopulation * declineRate));
      const totalLoss = Math.round(lossPerTick * elapsedTicks);

      const requestedFloor = Math.round(
        toSafeNonNegative(
          params.minPopulationFloor ?? POPULATION_ENGINE_CONFIG.minimumViablePopulation,
          POPULATION_ENGINE_CONFIG.minimumViablePopulation,
        ),
      );
      const effectiveFloor = Math.min(previousPopulation, requestedFloor);

      nextPopulation = Math.max(effectiveFloor, previousPopulation - totalLoss);
      famineLoss = Math.max(0, previousPopulation - nextPopulation);
    }
  } else {
    let rawGrowthPerTick = 0;
    if (params.baseGrowth !== undefined) {
      rawGrowthPerTick = toSafeNonNegative(params.baseGrowth, 0);
    } else if (foodBalance > 0) {
      const surplusBoost = Math.min(
        8,
        Math.max(1, Math.round(Math.sqrt(foodBalance) * 0.8)),
      );
      const naturalBirths =
        previousPopulation > 0 ? Math.max(1, Math.round(previousPopulation * 0.03)) : 0;
      rawGrowthPerTick = naturalBirths + surplusBoost;
    }

    const adjustedGrowthPerTick =
      rawGrowthPerTick > 0 && overcrowdingMultiplier > 0
        ? Math.max(1, Math.round(rawGrowthPerTick * overcrowdingMultiplier))
        : 0;
    const totalGrowth = Math.round(adjustedGrowthPerTick * elapsedTicks);

    // Overcrowding caps upward growth cleanly without retroactively deleting saved population
    const housingBound = Math.max(previousPopulation, housingCapacity);
    const hardCapBound =
      params.hardPopulationCap !== undefined
        ? Math.max(
            previousPopulation,
            Math.round(toSafeNonNegative(params.hardPopulationCap, housingBound)),
          )
        : housingBound;
    const effectiveUpperBound = Math.min(housingBound, hardCapBound);

    nextPopulation = Math.min(effectiveUpperBound, previousPopulation + totalGrowth);
  }

  const delta = nextPopulation - previousPopulation;
  const nextHeadroom = Math.max(0, housingCapacity - nextPopulation);
  const status = getPopulationStatusSummary(
    nextPopulation,
    housingCapacity,
    delta,
    isFamine ? Math.max(1, effectiveFoodDeficit) : 0,
  );

  return {
    previousPopulation,
    nextPopulation,
    delta,
    housingCapacity,
    utilizationPercent: status.utilizationPercent,
    headroom: nextHeadroom,
    overcrowdingMultiplier,
    isOvercrowded: status.isOvercrowded,
    isFamine,
    famineLoss,
    status,
  };
}
