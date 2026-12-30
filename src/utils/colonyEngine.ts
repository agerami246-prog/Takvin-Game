/**
 * Pure Independent Colony Simulation Engine (Phase 6 · Module 6.1a).
 *
 * Pure, deterministic, side-effect-free simulation module for managing
 * independent colonized planets: local production/consumption ticks,
 * population growth/famine/housing bounds, stability & defense updates,
 * bounded cargo transfers, infrastructure upgrades, and empire-wide rollups.
 */

export type ColonyResourceKey = 'food' | 'materials' | 'energy' | 'gold';

export const COLONY_RESOURCE_KEYS: readonly ColonyResourceKey[] = [
  'food',
  'materials',
  'energy',
  'gold',
] as const;

export interface ColonyResources {
  food: number;
  materials: number;
  energy: number;
  gold: number;
}

export interface ColonyState {
  id: string;
  name: string;
  biomeId: string;
  population: number;
  housingCapacity: number;
  buildingsLevel: number;
  defenseRating: number;
  storageCap: number;
  storedResources: ColonyResources;
  stability: number;
  autonomyLevel: number;
}

export interface CreateInitialColonyInput {
  id: string;
  name: string;
  biomeId: string;
}

export interface ColonyBiomeProfile {
  biomeId: string;
  foodMultiplier: number;
  materialsMultiplier: number;
  energyMultiplier: number;
  goldMultiplier: number;
  startingStability: number;
  startingDefense: number;
}

export type ColonyAlertType =
  | 'storage_full'
  | 'famine'
  | 'low_defense'
  | 'energy_shortage'
  | 'low_stability'
  | 'housing_full';

export type ColonyAlertSeverity = 'info' | 'warning' | 'critical';

export interface ColonyAlert {
  type: ColonyAlertType;
  severity: ColonyAlertSeverity;
  message: string;
  resource?: ColonyResourceKey;
}

export interface ColonyTickResult {
  nextColony: ColonyState;
  netRates: ColonyResources;
  grossProduction: ColonyResources;
  consumption: ColonyResources;
  populationDelta: number;
  alerts: ColonyAlert[];
}

export type ColonyTransferRequest = Partial<ColonyResources>;

export interface ColonyTransferResult {
  nextColony: ColonyState;
  transferred: ColonyResources;
  totalTransferred: number;
  remainingCargoCapacity: number;
}

export type ColonyInfrastructureTarget =
  | 'housing'
  | 'production'
  | 'defense'
  | 'storage';

export interface ColonyUpgradeResult {
  nextColony: ColonyState;
  costPaid: ColonyResources;
  upgraded: boolean;
  remainingResources: ColonyResources;
}

export interface EmpireColonyAlert extends ColonyAlert {
  colonyId: string;
  colonyName: string;
}

export interface EmpireColoniesSummary {
  colonyCount: number;
  totalPopulation: number;
  totalHousingCapacity: number;
  totalStoredResources: ColonyResources;
  totalNetOutput: ColonyResources;
  averageStability: number;
  averageDefenseRating: number;
  defenseAlerts: EmpireColonyAlert[];
  alerts: EmpireColonyAlert[];
}

export const COLONY_ENGINE_CONFIG = {
  initialPopulation: 40,
  initialHousingCapacity: 100,
  initialBuildingsLevel: 1,
  initialStorageCap: 500,
  initialAutonomyLevel: 1,
  baseFoodOutput: 14,
  baseMaterialsOutput: 10,
  baseEnergyOutput: 12,
  baseGoldOutput: 8,
  foodConsumptionPerPop: 0.25,
  energyConsumptionPerBuildingLevel: 3,
  energyConsumptionPerPop: 0.08,
  materialsMaintenancePerBuildingLevel: 1.5,
  goldUpkeepPerDefensePoint: 0.1,
  goldUpkeepPerBuildingLevel: 1,
  minSafeDefenseRating: 15,
  lowStabilityThreshold: 40,
  criticalStabilityThreshold: 25,
  maxAutonomyBonusLevel: 10,
  autonomyBonusPerLevel: 0.03,
  housingUpgradeGain: 50,
  defenseUpgradeGain: 15,
  storageUpgradeGain: 250,
  maxSteppedTicks: 100,
  maxElapsedTicks: 10_000,
} as const;

export const COLONY_BIOME_PROFILES: Readonly<Record<string, ColonyBiomeProfile>> = {
  temperate: {
    biomeId: 'temperate',
    foodMultiplier: 1.2,
    materialsMultiplier: 1.0,
    energyMultiplier: 1.0,
    goldMultiplier: 1.1,
    startingStability: 72,
    startingDefense: 18,
  },
  forest: {
    biomeId: 'forest',
    foodMultiplier: 1.35,
    materialsMultiplier: 1.2,
    energyMultiplier: 0.85,
    goldMultiplier: 1.0,
    startingStability: 70,
    startingDefense: 20,
  },
  ocean: {
    biomeId: 'ocean',
    foodMultiplier: 1.3,
    materialsMultiplier: 0.85,
    energyMultiplier: 1.1,
    goldMultiplier: 1.15,
    startingStability: 68,
    startingDefense: 16,
  },
  polar: {
    biomeId: 'polar',
    foodMultiplier: 0.75,
    materialsMultiplier: 1.1,
    energyMultiplier: 1.25,
    goldMultiplier: 0.95,
    startingStability: 62,
    startingDefense: 22,
  },
  volcanic: {
    biomeId: 'volcanic',
    foodMultiplier: 0.65,
    materialsMultiplier: 1.4,
    energyMultiplier: 1.45,
    goldMultiplier: 1.05,
    startingStability: 58,
    startingDefense: 25,
  },
  desert: {
    biomeId: 'desert',
    foodMultiplier: 0.7,
    materialsMultiplier: 1.15,
    energyMultiplier: 1.35,
    goldMultiplier: 1.1,
    startingStability: 64,
    startingDefense: 19,
  },
  mountain: {
    biomeId: 'mountain',
    foodMultiplier: 0.85,
    materialsMultiplier: 1.45,
    energyMultiplier: 1.0,
    goldMultiplier: 1.15,
    startingStability: 66,
    startingDefense: 28,
  },
  exotic: {
    biomeId: 'exotic',
    foodMultiplier: 0.9,
    materialsMultiplier: 1.1,
    energyMultiplier: 1.5,
    goldMultiplier: 1.3,
    startingStability: 60,
    startingDefense: 22,
  },
  moon: {
    biomeId: 'moon',
    foodMultiplier: 0.7,
    materialsMultiplier: 1.25,
    energyMultiplier: 1.4,
    goldMultiplier: 1.05,
    startingStability: 64,
    startingDefense: 20,
  },
  mars: {
    biomeId: 'mars',
    foodMultiplier: 0.8,
    materialsMultiplier: 1.35,
    energyMultiplier: 1.15,
    goldMultiplier: 1.0,
    startingStability: 65,
    startingDefense: 24,
  },
  venus: {
    biomeId: 'venus',
    foodMultiplier: 0.65,
    materialsMultiplier: 1.1,
    energyMultiplier: 1.55,
    goldMultiplier: 1.2,
    startingStability: 58,
    startingDefense: 21,
  },
};

const BIOME_ALIASES: Readonly<Record<string, string>> = {
  lunar: 'moon',
  martian: 'mars',
  venusian: 'venus',
  tundra: 'polar',
  icy: 'polar',
  oceanic: 'ocean',
  alpine: 'mountain',
};

function createZeroResources(): ColonyResources {
  return { food: 0, materials: 0, energy: 0, gold: 0 };
}

function toSafeFinite(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return value;
}

function toSafeNonNegative(value: unknown, fallback = 0): number {
  return Math.max(0, toSafeFinite(value, fallback));
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function sanitizeResources(
  raw?: Partial<ColonyResources>,
  maxCap?: number,
): ColonyResources {
  const cap =
    typeof maxCap === 'number' && Number.isFinite(maxCap) && maxCap >= 0
      ? Math.round(maxCap)
      : Number.POSITIVE_INFINITY;

  const clampRes = (val: unknown): number => {
    const safe = Math.round(toSafeNonNegative(val, 0));
    return Number.isFinite(cap) ? Math.min(cap, safe) : safe;
  };

  return {
    food: clampRes(raw?.food),
    materials: clampRes(raw?.materials),
    energy: clampRes(raw?.energy),
    gold: clampRes(raw?.gold),
  };
}

function sanitizeColonyState(colony: ColonyState): ColonyState {
  const id =
    typeof colony?.id === 'string' && colony.id.trim().length > 0
      ? colony.id.trim()
      : 'colony_unknown';
  const name =
    typeof colony?.name === 'string' && colony.name.trim().length > 0
      ? colony.name.trim()
      : id;
  const biomeId =
    typeof colony?.biomeId === 'string' && colony.biomeId.trim().length > 0
      ? colony.biomeId.trim().toLowerCase()
      : 'temperate';
  const storageCap = Math.round(toSafeNonNegative(colony?.storageCap, 0));
  const housingCapacity = Math.round(toSafeNonNegative(colony?.housingCapacity, 0));
  const population = Math.round(toSafeNonNegative(colony?.population, 0));
  const buildingsLevel = Math.round(toSafeNonNegative(colony?.buildingsLevel, 0));
  const defenseRating = Math.round(toSafeNonNegative(colony?.defenseRating, 0));
  const stability = Math.round(clamp(toSafeFinite(colony?.stability, 50), 0, 100));
  const autonomyLevel = Math.round(clamp(toSafeFinite(colony?.autonomyLevel, 1), 0, 100));

  return {
    id,
    name,
    biomeId,
    population,
    housingCapacity,
    buildingsLevel,
    defenseRating,
    storageCap,
    storedResources: sanitizeResources(colony?.storedResources, storageCap),
    stability,
    autonomyLevel,
  };
}

/**
 * Resolves the deterministic production and environmental profile for a biome ID.
 * Unknown biome IDs safely fall back to the balanced `temperate` profile.
 */
export function getColonyBiomeProfile(biomeId: string): ColonyBiomeProfile {
  const normalized =
    typeof biomeId === 'string' ? biomeId.trim().toLowerCase() : '';
  const canonical = BIOME_ALIASES[normalized] ?? normalized;
  return COLONY_BIOME_PROFILES[canonical] ?? COLONY_BIOME_PROFILES.temperate;
}

/**
 * Deterministically initializes a new independent colony with safe starting
 * capacities, resources, stability, defense, and biome-appropriate traits.
 */
export function createInitialColony({
  id,
  name,
  biomeId,
}: CreateInitialColonyInput): ColonyState {
  const safeId =
    typeof id === 'string' && id.trim().length > 0 ? id.trim() : 'colony_1';
  const safeName =
    typeof name === 'string' && name.trim().length > 0 ? name.trim() : safeId;
  const normalizedBiome =
    typeof biomeId === 'string' && biomeId.trim().length > 0
      ? biomeId.trim().toLowerCase()
      : 'temperate';

  const profile = getColonyBiomeProfile(normalizedBiome);
  const storageCap = COLONY_ENGINE_CONFIG.initialStorageCap;

  const storedResources: ColonyResources = {
    food: Math.min(storageCap, Math.round(60 * profile.foodMultiplier)),
    materials: Math.min(storageCap, Math.round(50 * profile.materialsMultiplier)),
    energy: Math.min(storageCap, Math.round(50 * profile.energyMultiplier)),
    gold: Math.min(storageCap, Math.round(40 * profile.goldMultiplier)),
  };

  return {
    id: safeId,
    name: safeName,
    biomeId: normalizedBiome,
    population: COLONY_ENGINE_CONFIG.initialPopulation,
    housingCapacity: COLONY_ENGINE_CONFIG.initialHousingCapacity,
    buildingsLevel: COLONY_ENGINE_CONFIG.initialBuildingsLevel,
    defenseRating: profile.startingDefense,
    storageCap,
    storedResources,
    stability: profile.startingStability,
    autonomyLevel: COLONY_ENGINE_CONFIG.initialAutonomyLevel,
  };
}

interface SingleTickSnapshot {
  grossProduction: ColonyResources;
  consumption: ColonyResources;
  netRates: ColonyResources;
}

function computeInstantaneousRates(colony: ColonyState): SingleTickSnapshot {
  const profile = getColonyBiomeProfile(colony.biomeId);

  const workforceFactor =
    colony.population <= 0
      ? 0
      : Math.sqrt(colony.population / COLONY_ENGINE_CONFIG.initialPopulation);

  const buildingFactor =
    colony.buildingsLevel <= 0
      ? 0.5
      : 1 + (colony.buildingsLevel - 1) * 0.35;

  const stabilityFactor = 0.65 + (colony.stability / 100) * 0.5;
  const autonomyFactor =
    1 +
    Math.min(COLONY_ENGINE_CONFIG.maxAutonomyBonusLevel, colony.autonomyLevel) *
      COLONY_ENGINE_CONFIG.autonomyBonusPerLevel;

  const combinedMultiplier =
    workforceFactor * buildingFactor * stabilityFactor * autonomyFactor;

  const grossProduction: ColonyResources = {
    food: Math.round(
      COLONY_ENGINE_CONFIG.baseFoodOutput *
        profile.foodMultiplier *
        combinedMultiplier,
    ),
    materials: Math.round(
      COLONY_ENGINE_CONFIG.baseMaterialsOutput *
        profile.materialsMultiplier *
        combinedMultiplier,
    ),
    energy: Math.round(
      COLONY_ENGINE_CONFIG.baseEnergyOutput *
        profile.energyMultiplier *
        combinedMultiplier,
    ),
    gold: Math.round(
      COLONY_ENGINE_CONFIG.baseGoldOutput *
        profile.goldMultiplier *
        combinedMultiplier,
    ),
  };

  const consumption: ColonyResources = {
    food: Math.round(
      colony.population * COLONY_ENGINE_CONFIG.foodConsumptionPerPop,
    ),
    materials: Math.round(
      colony.buildingsLevel *
        COLONY_ENGINE_CONFIG.materialsMaintenancePerBuildingLevel,
    ),
    energy: Math.round(
      colony.buildingsLevel *
        COLONY_ENGINE_CONFIG.energyConsumptionPerBuildingLevel +
        colony.population * COLONY_ENGINE_CONFIG.energyConsumptionPerPop,
    ),
    gold: Math.round(
      colony.defenseRating * COLONY_ENGINE_CONFIG.goldUpkeepPerDefensePoint +
        colony.buildingsLevel * COLONY_ENGINE_CONFIG.goldUpkeepPerBuildingLevel,
    ),
  };

  const netRates: ColonyResources = {
    food: grossProduction.food - consumption.food,
    materials: grossProduction.materials - consumption.materials,
    energy: grossProduction.energy - consumption.energy,
    gold: grossProduction.gold - consumption.gold,
  };

  return { grossProduction, consumption, netRates };
}

function buildColonyAlerts(
  colony: ColonyState,
  netRates: ColonyResources,
  inFamine: boolean,
  energyDepleted: boolean,
): ColonyAlert[] {
  const alerts: ColonyAlert[] = [];

  if (inFamine) {
    alerts.push({
      type: 'famine',
      severity: 'critical',
      resource: 'food',
      message: `Colony ${colony.name} is experiencing famine due to insufficient food reserves.`,
    });
  }

  if (energyDepleted) {
    alerts.push({
      type: 'energy_shortage',
      severity: 'warning',
      resource: 'energy',
      message: `Colony ${colony.name} has depleted its energy reserves.`,
    });
  }

  if (colony.storageCap > 0) {
    const cappedResource = COLONY_RESOURCE_KEYS.find(
      (key) => colony.storedResources[key] >= colony.storageCap,
    );
    if (cappedResource) {
      alerts.push({
        type: 'storage_full',
        severity: 'warning',
        resource: cappedResource,
        message: `Colony ${colony.name} storage is full (${cappedResource}).`,
      });
    }
  }

  const minSafeDefense = Math.max(
    COLONY_ENGINE_CONFIG.minSafeDefenseRating,
    Math.round(colony.population * 0.2),
  );
  if (colony.defenseRating < minSafeDefense) {
    alerts.push({
      type: 'low_defense',
      severity: colony.defenseRating < Math.floor(minSafeDefense / 2) ? 'critical' : 'warning',
      message: `Colony ${colony.name} defense rating (${colony.defenseRating}) is below safe threshold (${minSafeDefense}).`,
    });
  }

  if (colony.stability < COLONY_ENGINE_CONFIG.lowStabilityThreshold) {
    alerts.push({
      type: 'low_stability',
      severity:
        colony.stability < COLONY_ENGINE_CONFIG.criticalStabilityThreshold
          ? 'critical'
          : 'warning',
      message: `Colony ${colony.name} stability is critically low (${colony.stability}%).`,
    });
  }

  if (colony.housingCapacity > 0 && colony.population >= colony.housingCapacity) {
    alerts.push({
      type: 'housing_full',
      severity: 'info',
      message: `Colony ${colony.name} has reached its housing capacity (${colony.housingCapacity}).`,
    });
  }

  return alerts;
}

function stepSingleColonyTick(
  colony: ColonyState,
  tickWeight: number,
): {
  nextColony: ColonyState;
  snapshot: SingleTickSnapshot;
  inFamine: boolean;
  energyDepleted: boolean;
} {
  const snapshot = computeInstantaneousRates(colony);
  const { netRates } = snapshot;

  const unclampedFood = colony.storedResources.food + netRates.food * tickWeight;
  const unclampedMaterials =
    colony.storedResources.materials + netRates.materials * tickWeight;
  const unclampedEnergy =
    colony.storedResources.energy + netRates.energy * tickWeight;
  const unclampedGold = colony.storedResources.gold + netRates.gold * tickWeight;

  const nextStored: ColonyResources = {
    food: Math.round(clamp(unclampedFood, 0, colony.storageCap)),
    materials: Math.round(clamp(unclampedMaterials, 0, colony.storageCap)),
    energy: Math.round(clamp(unclampedEnergy, 0, colony.storageCap)),
    gold: Math.round(clamp(unclampedGold, 0, colony.storageCap)),
  };

  const inFamine =
    colony.population > 0 &&
    (unclampedFood < 0 || (nextStored.food === 0 && netRates.food <= 0));
  const energyDepleted =
    unclampedEnergy < 0 || (nextStored.energy === 0 && netRates.energy < 0);
  const goldDepleted =
    unclampedGold < 0 || (nextStored.gold === 0 && netRates.gold < 0);

  // Update population based on food surplus/deficit and housingCapacity
  let nextPopulation = colony.population;
  if (colony.population > 0) {
    if (inFamine) {
      const deficitSeverity = Math.abs(Math.min(0, netRates.food));
      const famineLoss = Math.max(
        1,
        Math.round(
          Math.max(colony.population * 0.08, deficitSeverity * 0.5) * tickWeight,
        ),
      );
      nextPopulation = Math.max(0, colony.population - famineLoss);
    } else if (netRates.food > 0 && colony.population < colony.housingCapacity) {
      const availableHousing = colony.housingCapacity - colony.population;
      const growth = Math.max(
        1,
        Math.round(
          Math.min(netRates.food * 0.4, availableHousing * 0.2 + 1) * tickWeight,
        ),
      );
      nextPopulation = Math.min(
        colony.housingCapacity,
        colony.population + growth,
      );
    }
  }
  nextPopulation = Math.round(clamp(nextPopulation, 0, colony.housingCapacity));

  // Update stability (0–100)
  const minSafeDefense = Math.max(
    COLONY_ENGINE_CONFIG.minSafeDefenseRating,
    Math.round(nextPopulation * 0.2),
  );
  const overcrowded =
    colony.housingCapacity > 0 && colony.population > colony.housingCapacity;
  const lowDefense = colony.defenseRating < minSafeDefense;

  let stabilityDelta = 0;
  if (inFamine) stabilityDelta -= 8;
  if (energyDepleted) stabilityDelta -= 5;
  if (overcrowded) stabilityDelta -= 3;
  if (lowDefense) stabilityDelta -= 2;

  if (!inFamine && !energyDepleted && !overcrowded && !lowDefense) {
    stabilityDelta += colony.autonomyLevel >= 3 ? 3 : 2;
  }

  const nextStability = Math.round(
    clamp(colony.stability + stabilityDelta * tickWeight, 0, 100),
  );

  // Update defenseRating
  const profile = getColonyBiomeProfile(colony.biomeId);
  const baselineDefenseCap =
    profile.startingDefense +
    colony.buildingsLevel * 8 +
    Math.floor(nextPopulation / 20);

  let defenseDelta = 0;
  if (energyDepleted || goldDepleted || inFamine) {
    defenseDelta -= 2;
  } else if (
    nextStability >= 60 &&
    nextStored.materials > 0 &&
    nextStored.energy > 0 &&
    colony.defenseRating < baselineDefenseCap
  ) {
    defenseDelta += 1;
  }

  const nextDefenseRating = Math.max(
    0,
    Math.round(colony.defenseRating + defenseDelta * tickWeight),
  );

  return {
    nextColony: {
      ...colony,
      population: nextPopulation,
      storedResources: nextStored,
      stability: nextStability,
      defenseRating: nextDefenseRating,
    },
    snapshot,
    inFamine,
    energyDepleted,
  };
}

/**
 * Simulates an independent yearly/periodic tick (or multiple ticks) for a single colony.
 * Never mutates the input colony and guarantees finite, non-negative bounded outputs.
 */
export function calculateColonyTick(
  colony: ColonyState,
  elapsedTicks = 1,
): ColonyTickResult {
  const safeColony = sanitizeColonyState(colony);
  const rawTicks = toSafeFinite(elapsedTicks, 0);
  const safeTicks =
    rawTicks > 0
      ? Math.min(COLONY_ENGINE_CONFIG.maxElapsedTicks, rawTicks)
      : 0;

  if (safeTicks === 0) {
    const snapshot = computeInstantaneousRates(safeColony);
    const inFamine =
      safeColony.population > 0 &&
      safeColony.storedResources.food === 0 &&
      snapshot.netRates.food <= 0;
    const energyDepleted =
      safeColony.storedResources.energy === 0 && snapshot.netRates.energy < 0;
    return {
      nextColony: safeColony,
      netRates: snapshot.netRates,
      grossProduction: snapshot.grossProduction,
      consumption: snapshot.consumption,
      populationDelta: 0,
      alerts: buildColonyAlerts(
        safeColony,
        snapshot.netRates,
        inFamine,
        energyDepleted,
      ),
    };
  }

  let current = safeColony;
  let lastSnapshot = computeInstantaneousRates(current);
  let lastFamine = false;
  let lastEnergyDepleted = false;

  if (safeTicks <= COLONY_ENGINE_CONFIG.maxSteppedTicks) {
    const wholeSteps = Math.floor(safeTicks);
    const remainder = safeTicks - wholeSteps;

    for (let i = 0; i < wholeSteps; i += 1) {
      const step = stepSingleColonyTick(current, 1);
      current = step.nextColony;
      lastSnapshot = step.snapshot;
      lastFamine = step.inFamine;
      lastEnergyDepleted = step.energyDepleted;
    }

    if (remainder > 1e-6) {
      const step = stepSingleColonyTick(current, remainder);
      current = step.nextColony;
      lastSnapshot = step.snapshot;
      lastFamine = step.inFamine;
      lastEnergyDepleted = step.energyDepleted;
    }
  } else {
    // Batch large tick counts into fixed bounded steps for O(1) performance
    const stepSize = safeTicks / COLONY_ENGINE_CONFIG.maxSteppedTicks;
    for (let i = 0; i < COLONY_ENGINE_CONFIG.maxSteppedTicks; i += 1) {
      const step = stepSingleColonyTick(current, stepSize);
      current = step.nextColony;
      lastSnapshot = step.snapshot;
      lastFamine = step.inFamine;
      lastEnergyDepleted = step.energyDepleted;
    }
  }

  const alerts = buildColonyAlerts(
    current,
    lastSnapshot.netRates,
    lastFamine,
    lastEnergyDepleted,
  );

  return {
    nextColony: current,
    netRates: lastSnapshot.netRates,
    grossProduction: lastSnapshot.grossProduction,
    consumption: lastSnapshot.consumption,
    populationDelta: current.population - safeColony.population,
    alerts,
  };
}

/**
 * Safely extracts resources from a colony's storage to transfer to the home
 * planet or another colony, strictly bounded by both available colony stock
 * and total `cargoCapacity`.
 */
export function transferColonyResources(
  colony: ColonyState,
  requestedTransfer: ColonyTransferRequest,
  cargoCapacity: number,
): ColonyTransferResult {
  const safeColony = sanitizeColonyState(colony);
  const safeCargo = Math.floor(toSafeNonNegative(cargoCapacity, 0));

  const boundedByStock: ColonyResources = {
    food: Math.min(
      Math.floor(toSafeNonNegative(requestedTransfer?.food, 0)),
      safeColony.storedResources.food,
    ),
    materials: Math.min(
      Math.floor(toSafeNonNegative(requestedTransfer?.materials, 0)),
      safeColony.storedResources.materials,
    ),
    energy: Math.min(
      Math.floor(toSafeNonNegative(requestedTransfer?.energy, 0)),
      safeColony.storedResources.energy,
    ),
    gold: Math.min(
      Math.floor(toSafeNonNegative(requestedTransfer?.gold, 0)),
      safeColony.storedResources.gold,
    ),
  };

  const totalBounded =
    boundedByStock.food +
    boundedByStock.materials +
    boundedByStock.energy +
    boundedByStock.gold;

  const transferred = createZeroResources();

  if (safeCargo > 0 && totalBounded > 0) {
    if (totalBounded <= safeCargo) {
      for (const key of COLONY_RESOURCE_KEYS) {
        transferred[key] = boundedByStock[key];
      }
    } else {
      // Proportional allocation with deterministic largest-remainder rounding
      const scale = safeCargo / totalBounded;
      const remainders: Array<{ key: ColonyResourceKey; fraction: number }> = [];
      let allocated = 0;

      for (const key of COLONY_RESOURCE_KEYS) {
        const exact = boundedByStock[key] * scale;
        const floored = Math.min(boundedByStock[key], Math.floor(exact));
        transferred[key] = floored;
        allocated += floored;
        remainders.push({ key, fraction: exact - floored });
      }

      remainders.sort((a, b) => b.fraction - a.fraction);
      let leftover = safeCargo - allocated;
      for (const entry of remainders) {
        if (leftover <= 0) break;
        if (transferred[entry.key] < boundedByStock[entry.key]) {
          transferred[entry.key] += 1;
          leftover -= 1;
        }
      }
    }
  }

  const nextStored: ColonyResources = {
    food: Math.max(0, safeColony.storedResources.food - transferred.food),
    materials: Math.max(
      0,
      safeColony.storedResources.materials - transferred.materials,
    ),
    energy: Math.max(0, safeColony.storedResources.energy - transferred.energy),
    gold: Math.max(0, safeColony.storedResources.gold - transferred.gold),
  };

  const totalTransferred =
    transferred.food +
    transferred.materials +
    transferred.energy +
    transferred.gold;

  return {
    nextColony: {
      ...safeColony,
      storedResources: nextStored,
    },
    transferred,
    totalTransferred,
    remainingCargoCapacity: Math.max(0, safeCargo - totalTransferred),
  };
}

/**
 * Deterministically computes the resource cost for upgrading a colony
 * infrastructure target based on its current capacity/level.
 */
export function getColonyUpgradeCost(
  colony: ColonyState,
  target: ColonyInfrastructureTarget,
): ColonyResources {
  const safeColony = sanitizeColonyState(colony);

  switch (target) {
    case 'housing': {
      const tier = Math.max(1, Math.floor(safeColony.housingCapacity / 50));
      return {
        food: 0,
        materials: 30 * tier,
        energy: 15 * tier,
        gold: 20 * tier,
      };
    }
    case 'production': {
      const tier = Math.max(1, safeColony.buildingsLevel);
      return {
        food: 0,
        materials: 45 * tier,
        energy: 30 * tier,
        gold: 35 * tier,
      };
    }
    case 'defense': {
      const tier = Math.max(1, Math.floor(safeColony.defenseRating / 15) + 1);
      return {
        food: 0,
        materials: 35 * tier,
        energy: 25 * tier,
        gold: 30 * tier,
      };
    }
    case 'storage': {
      const tier = Math.max(1, Math.floor(safeColony.storageCap / 250));
      return {
        food: 0,
        materials: 40 * tier,
        energy: 20 * tier,
        gold: 25 * tier,
      };
    }
  }
}

/**
 * Validates upgrade cost against `availableResources` and applies the upgrade
 * to a cloned colony state if affordable.
 */
export function upgradeColonyInfrastructure(
  colony: ColonyState,
  target: ColonyInfrastructureTarget,
  availableResources: Partial<ColonyResources>,
): ColonyUpgradeResult {
  const safeColony = sanitizeColonyState(colony);
  const safeAvailable = sanitizeResources(availableResources);
  const cost = getColonyUpgradeCost(safeColony, target);

  const canAfford = COLONY_RESOURCE_KEYS.every(
    (key) => safeAvailable[key] >= cost[key],
  );

  if (!canAfford) {
    return {
      nextColony: safeColony,
      costPaid: createZeroResources(),
      upgraded: false,
      remainingResources: safeAvailable,
    };
  }

  const nextColony: ColonyState = {
    ...safeColony,
    storedResources: { ...safeColony.storedResources },
  };

  switch (target) {
    case 'housing':
      nextColony.housingCapacity += COLONY_ENGINE_CONFIG.housingUpgradeGain;
      nextColony.stability = Math.round(clamp(nextColony.stability + 2, 0, 100));
      break;
    case 'production':
      nextColony.buildingsLevel += 1;
      break;
    case 'defense':
      nextColony.defenseRating += COLONY_ENGINE_CONFIG.defenseUpgradeGain;
      nextColony.stability = Math.round(clamp(nextColony.stability + 3, 0, 100));
      break;
    case 'storage':
      nextColony.storageCap += COLONY_ENGINE_CONFIG.storageUpgradeGain;
      break;
  }

  const remainingResources: ColonyResources = {
    food: Math.max(0, safeAvailable.food - cost.food),
    materials: Math.max(0, safeAvailable.materials - cost.materials),
    energy: Math.max(0, safeAvailable.energy - cost.energy),
    gold: Math.max(0, safeAvailable.gold - cost.gold),
  };

  return {
    nextColony,
    costPaid: cost,
    upgraded: true,
    remainingResources,
  };
}

/**
 * Aggregates empire-wide colony metrics (population, net resource output,
 * average stability, defense rating, and defense/system alerts) for HUD and
 * System Overview consumption.
 */
export function getEmpireColoniesSummary(
  colonies: readonly ColonyState[],
): EmpireColoniesSummary {
  const safeList = Array.isArray(colonies) ? colonies : [];

  if (safeList.length === 0) {
    return {
      colonyCount: 0,
      totalPopulation: 0,
      totalHousingCapacity: 0,
      totalStoredResources: createZeroResources(),
      totalNetOutput: createZeroResources(),
      averageStability: 0,
      averageDefenseRating: 0,
      defenseAlerts: [],
      alerts: [],
    };
  }

  let totalPopulation = 0;
  let totalHousingCapacity = 0;
  let stabilitySum = 0;
  let defenseSum = 0;

  const totalStoredResources = createZeroResources();
  const totalNetOutput = createZeroResources();
  const alerts: EmpireColonyAlert[] = [];
  const defenseAlerts: EmpireColonyAlert[] = [];

  for (const rawColony of safeList) {
    const safeColony = sanitizeColonyState(rawColony);
    const tickPreview = calculateColonyTick(safeColony, 0);

    totalPopulation += safeColony.population;
    totalHousingCapacity += safeColony.housingCapacity;
    stabilitySum += safeColony.stability;
    defenseSum += safeColony.defenseRating;

    for (const key of COLONY_RESOURCE_KEYS) {
      totalStoredResources[key] += safeColony.storedResources[key];
      totalNetOutput[key] += tickPreview.netRates[key];
    }

    for (const alert of tickPreview.alerts) {
      const tagged: EmpireColonyAlert = {
        ...alert,
        colonyId: safeColony.id,
        colonyName: safeColony.name,
      };
      alerts.push(tagged);
      if (alert.type === 'low_defense') {
        defenseAlerts.push(tagged);
      }
    }
  }

  const colonyCount = safeList.length;

  return {
    colonyCount,
    totalPopulation,
    totalHousingCapacity,
    totalStoredResources,
    totalNetOutput,
    averageStability: Number((stabilitySum / colonyCount).toFixed(1)),
    averageDefenseRating: Number((defenseSum / colonyCount).toFixed(1)),
    defenseAlerts,
    alerts,
  };
}
