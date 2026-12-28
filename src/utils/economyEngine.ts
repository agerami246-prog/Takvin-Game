/**
 * Deterministic Circular Economy & Resource Production/Consumption Chain Engine.
 *
 * Pure, side-effect-free calculations aligned with the game's actual resource keys
 * (`energy`, `population`, `power`, `wisdom`, and `gold`) plus village plots,
 * workshop devices, colonies, domestic livestock, heroes, native cities, race
 * bonuses, and Dao multipliers.
 */

import {
  getPopulationEnergyUpkeep,
  getRequiredEnergyForPopulation,
} from '../data/crisisDeck';
import { ALL_DAO_LAWS, type DaoLawBuffType } from '../data/daoLaws';
import { calculateArmyRoleContributions, getSeedPrimaryRace } from '../data/heroes';
import { getNativeCityIncome, getPlanetEcosystem } from '../data/planetLore';
import {
  calculateWorkshopBonuses,
  getDeviceLevel,
  UPGRADE_LOCATIONS,
} from '../data/planetUpgrades';
import { resolveRaceBonus } from '../data/raceData';
import {
  COW_ENERGY_PER_TICK,
  FARM_LIVESTOCK_SYNERGY_PER_FARM,
  VILLAGE_COW_COUNT,
} from '../data/wildlifeEconomy';
import type {
  Colony,
  ConcreteSeedId,
  Hero,
  NativeCityRelationStatus,
  PlanetResources,
  PlanetUpgradesState,
  ResourceKey,
  VillagePlotState,
} from '../types/game';
import {
  calculateWorkforceMultipliers,
  NEUTRAL_WORKFORCE_MULTIPLIERS,
  POPULATION_ENGINE_CONFIG,
  type WorkforceAllocation,
  type WorkforceMultipliers,
} from './populationEngine';
import {
  calculatePoliticsEconomyModifiers,
  NEUTRAL_POLITICS_ECONOMY_MODIFIERS,
  SOCIETY_POLITICS_CONFIG,
  type GovernmentType,
  type PoliticsEconomyModifiers,
  type TaxPolicy,
} from './societyPoliticsEngine';
import {
  getLawSeedMechanicalSummary,
  LAW_SEED_ENGINE_CONFIG,
  NEUTRAL_LAW_SEED_MODIFIERS,
  type LawSeedEffectiveModifiers,
  type LawSeedMechanicalSummary,
} from './lawSeedEngine';
import {
  calculateEcologyEconomyModifiers,
  ECOLOGY_ENGINE_CONFIG,
  NEUTRAL_ECOLOGY_ECONOMY_MODIFIERS,
  type BiomeWeatherResolution,
  type EcologyEconomyModifiers,
  type HydrologyState,
} from './ecologyEngine';
import {
  CIVILIZATION_PROGRESSION_CONFIG,
  evaluateTechTreeModifiers,
  NEUTRAL_TECH_TREE_MODIFIERS,
  type RaceMechanicalProfile,
  type TechTreeModifiers,
} from './civilizationProgressionEngine';
import {
  summarizeWaterMillsFromPlots,
  WATER_MILL_ECONOMY_CONFIG,
} from './waterMillEconomyEngine';

export type EconomyResourceKey = ResourceKey | 'gold';

export type EconomyResourceMap = Record<EconomyResourceKey, number>;

export const ECONOMY_RESOURCE_KEYS: readonly EconomyResourceKey[] = [
  'energy',
  'population',
  'power',
  'wisdom',
  'gold',
] as const;

export const ECONOMY_RESOURCE_LABELS_FA: Record<EconomyResourceKey, string> = {
  energy: 'انرژی',
  population: 'جمعیت',
  power: 'قدرت',
  wisdom: 'خرد',
  gold: 'سکه طلا',
};

export const ECONOMY_CHAIN_CONFIG = {
  energyUpkeepPerLab: 2,
  energyUpkeepPerBarracks: 2,
  energyUpkeepPerWorkshopLevel: 1,
  soldiersPerEnergyUpkeep: 15,
  soldiersPerGoldUpkeep: 20,
  barracksBasePowerOutput: 2,
  citizensPerGoldTax: 10,
  minScarcityTaxEfficiency: 0.25,
  boomingMinPositiveResources: 3,
  boomingMinTotalNetRate: 10,
} as const;

export interface ResourceRateBreakdown {
  grossProduction: number;
  consumption: number;
  netRate: number;
}

export type ProductionChainId =
  | 'sustenance_growth'
  | 'research_refinement'
  | 'military_foundry'
  | 'civic_taxation';

export interface ProductionChainStatus {
  id: ProductionChainId;
  labelFa: string;
  inputResource: EconomyResourceKey;
  outputResource: EconomyResourceKey;
  requiredInput: number;
  availableInput: number;
  efficiency: number;
  throttled: boolean;
}

export interface CivilizationEconomyModifiers {
  raceEconomyMultiplier: number;
  raceCombatMultiplier: number;
  raceResearchMultiplier: number;
  racePopulationMultiplier: number;
  techModifiers: TechTreeModifiers;
  combinedEconomyMultiplier: number;
  combinedEnergyMultiplier: number;
  combinedCombatMultiplier: number;
  combinedResearchMultiplier: number;
  combinedPopulationMultiplier: number;
}

export const NEUTRAL_CIVILIZATION_ECONOMY_MODIFIERS: CivilizationEconomyModifiers = {
  raceEconomyMultiplier: 1,
  raceCombatMultiplier: 1,
  raceResearchMultiplier: 1,
  racePopulationMultiplier: 1,
  techModifiers: NEUTRAL_TECH_TREE_MODIFIERS,
  combinedEconomyMultiplier: 1,
  combinedEnergyMultiplier: 1,
  combinedCombatMultiplier: 1,
  combinedResearchMultiplier: 1,
  combinedPopulationMultiplier: 1,
};

export interface EconomyResourceRates {
  grossProduction: EconomyResourceMap;
  consumption: EconomyResourceMap;
  netRate: EconomyResourceMap;
  byResource: Record<EconomyResourceKey, ResourceRateBreakdown>;
  chains: ProductionChainStatus[];
  overallEfficiency: number;
  energyRequiredForPopulation: number;
  isEnergyScarce: boolean;
  famineLossPerTick: number;
  workforceMultipliers: WorkforceMultipliers;
  politicsModifiers: PoliticsEconomyModifiers;
  lawSeedModifiers: LawSeedEffectiveModifiers;
  lawSeedSummary: LawSeedMechanicalSummary | null;
  ecologyModifiers: EcologyEconomyModifiers;
  civilizationModifiers: CivilizationEconomyModifiers;
}

export interface NativeCityIncomeSummary {
  goldPerYear: number;
  populationPerYear: number;
  energyPerYear: number;
  wisdomPerYear: number;
}

export interface EconomyChainInput {
  resources: Partial<EconomyResourceMap>;
  resourceCaps?: Partial<PlanetResources>;
  generationRates?: Partial<PlanetResources>;
  villagePlots?: readonly VillagePlotState[];
  villageSoldiers?: number;
  houseUpgradeLevel?: number;
  colonies?: readonly Colony[];
  planetUpgrades?: PlanetUpgradesState;
  isHomePlanet?: boolean;
  race?: string;
  seedId?: ConcreteSeedId;
  comprehendedDaos?: Record<string, number>;
  heroes?: readonly Hero[];
  citiesStatus?: Record<string, NativeCityRelationStatus>;
  /** Include domestic village cows (+8 energy/tick). Enabled by GamePage for active villages. */
  includeDomesticLivestock?: boolean;
  /** Optional precomputed native city income to avoid redundant lookups. */
  nativeCityIncome?: Partial<NativeCityIncomeSummary>;
  /** Optional precomputed hero role contributions to avoid redundant scans. */
  heroContributions?: Partial<PlanetResources>;
  /** Optional workforce sector allocation; defaults to neutral 1x multipliers when omitted. */
  workforceAllocation?: Partial<WorkforceAllocation>;
  /** Optional precomputed workforce multipliers; takes precedence over workforceAllocation. */
  workforceMultipliers?: Partial<WorkforceMultipliers>;
  /** Optional governance, taxation, happiness, and stability state; defaults to neutral 1x modifiers when omitted. */
  politics?: {
    government?: GovernmentType;
    taxPolicy?: TaxPolicy;
    happiness?: number;
    stability?: number;
  };
  /** Optional precomputed politics economy modifiers; takes precedence over `politics`. */
  politicsModifiers?: Partial<PoliticsEconomyModifiers>;
  /** Optional precomputed Law Seed & Dao Synergy modifiers; defaults to neutral 1x when seedId & comprehendedDaos are omitted. */
  lawSeedModifiers?: Partial<LawSeedEffectiveModifiers>;
  /** Optional resolved biome weather modifiers; defaults to neutral 1x when omitted. */
  ecologyWeather?: Partial<BiomeWeatherResolution>;
  /** Optional evaluated hydrology state; defaults to neutral 1x when omitted. */
  hydrologyState?: Partial<HydrologyState>;
  /** Optional precomputed ecology/weather/hydrology modifiers; takes precedence over ecologyWeather/hydrologyState. */
  ecologyModifiers?: Partial<EcologyEconomyModifiers>;
  /** Optional standardized race mechanical profile (from `deriveRaceMechanicalProfile`); defaults to neutral 1x when omitted. */
  raceProfile?: Partial<RaceMechanicalProfile>;
  /** Optional unlocked tech node IDs (from `civilizationProgressionEngine.ts`); defaults to neutral 1x when omitted. */
  unlockedTechIds?: readonly string[];
}

export interface EconomyDeficit {
  resource: EconomyResourceKey;
  labelFa: string;
  netRate: number;
  shortfall: number;
  depleted: boolean;
}

export interface EconomySurplusHighlight {
  resource: EconomyResourceKey;
  labelFa: string;
  netRate: number;
  gained: number;
}

export interface EconomyTickResult {
  nextResources: EconomyResourceMap;
  deltas: EconomyResourceMap;
  deficits: EconomyDeficit[];
  surplusHighlights: EconomySurplusHighlight[];
}

export type EconomyHealthStatus = 'booming' | 'stable' | 'strained' | 'crisis';

export interface EconomyHealthSummary {
  status: EconomyHealthStatus;
  labelFa: string;
  shortLabelFa: string;
  descriptionFa: string;
  bottleneckResource: EconomyResourceKey | null;
  bottleneckLabelFa: string | null;
  deficitCount: number;
  overallEfficiencyPercent: number;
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

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function sanitizeResourceMap(raw?: Partial<EconomyResourceMap>): EconomyResourceMap {
  return {
    energy: Math.round(toSafeNonNegative(raw?.energy, 0)),
    population: Math.round(toSafeNonNegative(raw?.population, 0)),
    power: Math.round(toSafeNonNegative(raw?.power, 0)),
    wisdom: Math.round(toSafeNonNegative(raw?.wisdom, 0)),
    gold: Math.round(toSafeNonNegative(raw?.gold, 0)),
  };
}

export function calculateEconomyDaoMultipliers(
  comprehendedDaos?: Record<string, number>,
): Record<DaoLawBuffType, number> {
  const bonuses: Record<DaoLawBuffType, number> = {
    gold: 0,
    energy: 0,
    population: 0,
    wisdom: 0,
    power: 0,
  };

  if (!comprehendedDaos) {
    return {
      gold: 1,
      energy: 1,
      population: 1,
      wisdom: 1,
      power: 1,
    };
  }

  for (const law of ALL_DAO_LAWS) {
    const rawPct = comprehendedDaos[law.id];
    if (typeof rawPct !== 'number' || !Number.isFinite(rawPct) || rawPct <= 0) {
      continue;
    }
    const clampedPct = Math.min(100, Math.max(0, rawPct));
    bonuses[law.buffType] += law.buffValue * (clampedPct / 100);
  }

  return {
    gold: 1 + bonuses.gold / 100,
    energy: 1 + bonuses.energy / 100,
    population: 1 + bonuses.population / 100,
    wisdom: 1 + bonuses.wisdom / 100,
    power: 1 + bonuses.power / 100,
  };
}

function applyEconomyDaoMultiplier(baseValue: number, multiplier: number): number {
  const safeBase = toSafeNonNegative(baseValue, 0);
  if (safeBase <= 0) return 0;
  const safeMult = toSafeFinite(multiplier, 1);
  if (safeMult <= 1) return Math.round(safeBase);
  const scaled = safeBase * safeMult;
  const rounded = Math.round(scaled);
  return rounded > safeBase ? rounded : Math.ceil(scaled);
}

function resolveNativeCityIncome(state: EconomyChainInput): NativeCityIncomeSummary {
  if (state.nativeCityIncome) {
    return {
      goldPerYear: Math.round(toSafeNonNegative(state.nativeCityIncome.goldPerYear, 0)),
      populationPerYear: Math.round(
        toSafeNonNegative(state.nativeCityIncome.populationPerYear, 0),
      ),
      energyPerYear: Math.round(toSafeNonNegative(state.nativeCityIncome.energyPerYear, 0)),
      wisdomPerYear: Math.round(toSafeNonNegative(state.nativeCityIncome.wisdomPerYear, 0)),
    };
  }

  if (!state.seedId || !state.citiesStatus) {
    return {
      goldPerYear: 0,
      populationPerYear: 0,
      energyPerYear: 0,
      wisdomPerYear: 0,
    };
  }

  const ecosystemCities = getPlanetEcosystem(state.seedId).nativeCities;
  let goldPerYear = 0;
  let populationPerYear = 0;
  let energyPerYear = 0;
  let wisdomPerYear = 0;

  for (const city of ecosystemCities) {
    const status = state.citiesStatus[city.id];
    if (status === 'allied' || status === 'conquered') {
      const inc = getNativeCityIncome(city, status);
      goldPerYear += inc.goldPerYear;
      populationPerYear += inc.populationPerYear;
      energyPerYear += inc.energyPerYear;
      wisdomPerYear += inc.wisdomPerYear;
    }
  }

  return {
    goldPerYear,
    populationPerYear,
    energyPerYear,
    wisdomPerYear,
  };
}

function countWorkshopDeviceLevels(
  upgrades: PlanetUpgradesState | undefined,
  deviceId: 'research_nexus' | 'orbital_foundry',
): number {
  if (!upgrades) return 0;
  let total = 0;
  for (const loc of UPGRADE_LOCATIONS) {
    total += getDeviceLevel(upgrades, loc.id, deviceId);
  }
  return total;
}

function clampWorkforceMultiplier(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 1;
  }
  return Math.min(
    POPULATION_ENGINE_CONFIG.maxWorkforceMultiplier,
    Math.max(POPULATION_ENGINE_CONFIG.minWorkforceMultiplier, value),
  );
}

function resolveWorkforceMultipliers(
  state: EconomyChainInput,
  population: number,
): WorkforceMultipliers {
  if (state.workforceMultipliers) {
    const fallback = state.workforceAllocation
      ? calculateWorkforceMultipliers(state.workforceAllocation, population)
      : NEUTRAL_WORKFORCE_MULTIPLIERS;
    return {
      ...fallback,
      agriculture: clampWorkforceMultiplier(state.workforceMultipliers.agriculture),
      industry: clampWorkforceMultiplier(state.workforceMultipliers.industry),
      research: clampWorkforceMultiplier(state.workforceMultipliers.research),
      defense: clampWorkforceMultiplier(state.workforceMultipliers.defense),
    };
  }
  if (state.workforceAllocation) {
    return calculateWorkforceMultipliers(state.workforceAllocation, population);
  }
  return NEUTRAL_WORKFORCE_MULTIPLIERS;
}

function clampPoliticsValue(value: unknown, min: number, max: number, fallback = 1): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

function resolvePoliticsModifiers(state: EconomyChainInput): PoliticsEconomyModifiers {
  if (state.politicsModifiers) {
    const fallback = state.politics
      ? calculatePoliticsEconomyModifiers(
          state.politics.government,
          state.politics.taxPolicy,
          state.politics.happiness ?? 65,
          state.politics.stability ?? 65,
        )
      : NEUTRAL_POLITICS_ECONOMY_MODIFIERS;
    const productionMultiplier = clampPoliticsValue(
      state.politicsModifiers.productionMultiplier,
      SOCIETY_POLITICS_CONFIG.minProductionMultiplier,
      SOCIETY_POLITICS_CONFIG.maxProductionMultiplier,
      fallback.productionMultiplier,
    );
    const energyMultiplier = clampPoliticsValue(
      state.politicsModifiers.energyMultiplier,
      SOCIETY_POLITICS_CONFIG.minProductionMultiplier,
      SOCIETY_POLITICS_CONFIG.maxProductionMultiplier,
      state.politicsModifiers.productionMultiplier !== undefined
        ? productionMultiplier
        : fallback.energyMultiplier,
    );
    return {
      ...fallback,
      productionMultiplier,
      energyMultiplier,
      taxMultiplier: clampPoliticsValue(
        state.politicsModifiers.taxMultiplier,
        SOCIETY_POLITICS_CONFIG.minTaxMultiplier,
        SOCIETY_POLITICS_CONFIG.maxTaxMultiplier,
        fallback.taxMultiplier,
      ),
      researchMultiplier: clampPoliticsValue(
        state.politicsModifiers.researchMultiplier,
        SOCIETY_POLITICS_CONFIG.minResearchMultiplier,
        SOCIETY_POLITICS_CONFIG.maxResearchMultiplier,
        fallback.researchMultiplier,
      ),
      militaryMultiplier: clampPoliticsValue(
        state.politicsModifiers.militaryMultiplier,
        SOCIETY_POLITICS_CONFIG.minMilitaryMultiplier,
        SOCIETY_POLITICS_CONFIG.maxMilitaryMultiplier,
        fallback.militaryMultiplier,
      ),
      unrestRisk: clampPoliticsValue(state.politicsModifiers.unrestRisk, 0, 1, fallback.unrestRisk),
    };
  }
  if (state.politics) {
    return calculatePoliticsEconomyModifiers(
      state.politics.government,
      state.politics.taxPolicy,
      state.politics.happiness ?? 65,
      state.politics.stability ?? 65,
    );
  }
  return NEUTRAL_POLITICS_ECONOMY_MODIFIERS;
}

function hasActiveComprehendedDaos(daos?: Record<string, number>): boolean {
  if (!daos) return false;
  for (const val of Object.values(daos)) {
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      return true;
    }
  }
  return false;
}

function resolveLawSeedModifiers(state: EconomyChainInput): {
  modifiers: LawSeedEffectiveModifiers;
  summary: LawSeedMechanicalSummary | null;
} {
  const hasSeedOrDao =
    (typeof state.seedId === 'string' && state.seedId.trim().length > 0) ||
    hasActiveComprehendedDaos(state.comprehendedDaos);
  const summary = hasSeedOrDao
    ? getLawSeedMechanicalSummary(state.seedId, state.comprehendedDaos)
    : null;

  if (state.lawSeedModifiers) {
    const base = summary ? summary.effectiveModifiers : NEUTRAL_LAW_SEED_MODIFIERS;
    return {
      summary,
      modifiers: {
        economyMultiplier: clampPoliticsValue(
          state.lawSeedModifiers.economyMultiplier,
          LAW_SEED_ENGINE_CONFIG.minEffectiveMultiplier,
          LAW_SEED_ENGINE_CONFIG.maxEffectiveEconomyMultiplier,
          base.economyMultiplier,
        ),
        researchMultiplier: clampPoliticsValue(
          state.lawSeedModifiers.researchMultiplier,
          LAW_SEED_ENGINE_CONFIG.minEffectiveMultiplier,
          LAW_SEED_ENGINE_CONFIG.maxEffectiveResearchMultiplier,
          base.researchMultiplier,
        ),
        militaryMultiplier: clampPoliticsValue(
          state.lawSeedModifiers.militaryMultiplier,
          LAW_SEED_ENGINE_CONFIG.minEffectiveMultiplier,
          LAW_SEED_ENGINE_CONFIG.maxEffectiveMilitaryMultiplier,
          base.militaryMultiplier,
        ),
        originEnergyMultiplier: clampPoliticsValue(
          state.lawSeedModifiers.originEnergyMultiplier,
          LAW_SEED_ENGINE_CONFIG.minEffectiveMultiplier,
          LAW_SEED_ENGINE_CONFIG.maxEffectiveOriginEnergyMultiplier,
          base.originEnergyMultiplier,
        ),
        populationMultiplier: clampPoliticsValue(
          state.lawSeedModifiers.populationMultiplier,
          LAW_SEED_ENGINE_CONFIG.minEffectiveMultiplier,
          LAW_SEED_ENGINE_CONFIG.maxEffectivePopulationMultiplier,
          base.populationMultiplier,
        ),
      },
    };
  }

  if (summary) {
    return {
      summary,
      modifiers: summary.effectiveModifiers,
    };
  }

  return {
    summary: null,
    modifiers: NEUTRAL_LAW_SEED_MODIFIERS,
  };
}

function resolveEcologyModifiers(state: EconomyChainInput): EcologyEconomyModifiers {
  if (state.ecologyModifiers) {
    const base =
      state.ecologyWeather || state.hydrologyState
        ? calculateEcologyEconomyModifiers(state.ecologyWeather, state.hydrologyState)
        : NEUTRAL_ECOLOGY_ECONOMY_MODIFIERS;
    return {
      farmingMultiplier: clampPoliticsValue(
        state.ecologyModifiers.farmingMultiplier,
        ECOLOGY_ENGINE_CONFIG.minFarmingMultiplier,
        ECOLOGY_ENGINE_CONFIG.maxFarmingMultiplier,
        base.farmingMultiplier,
      ),
      fishingMultiplier: clampPoliticsValue(
        state.ecologyModifiers.fishingMultiplier,
        ECOLOGY_ENGINE_CONFIG.minFishingMultiplier,
        ECOLOGY_ENGINE_CONFIG.maxFishingMultiplier,
        base.fishingMultiplier,
      ),
      farmingWaterBonus: clampPoliticsValue(
        state.ecologyModifiers.farmingWaterBonus,
        ECOLOGY_ENGINE_CONFIG.minFarmingWaterBonus,
        ECOLOGY_ENGINE_CONFIG.maxFarmingWaterBonus,
        base.farmingWaterBonus,
      ),
      energyMultiplier: clampPoliticsValue(
        state.ecologyModifiers.energyMultiplier,
        ECOLOGY_ENGINE_CONFIG.minEnergyMultiplier,
        ECOLOGY_ENGINE_CONFIG.maxEnergyMultiplier,
        base.energyMultiplier,
      ),
      populationMultiplier: clampPoliticsValue(
        state.ecologyModifiers.populationMultiplier,
        ECOLOGY_ENGINE_CONFIG.minPopulationMultiplier,
        ECOLOGY_ENGINE_CONFIG.maxPopulationMultiplier,
        base.populationMultiplier,
      ),
      goldMultiplier: clampPoliticsValue(
        state.ecologyModifiers.goldMultiplier,
        ECOLOGY_ENGINE_CONFIG.minGoldMultiplier,
        ECOLOGY_ENGINE_CONFIG.maxGoldMultiplier,
        base.goldMultiplier,
      ),
      awakeningMultiplier: clampPoliticsValue(
        state.ecologyModifiers.awakeningMultiplier,
        ECOLOGY_ENGINE_CONFIG.minAwakeningMultiplier,
        ECOLOGY_ENGINE_CONFIG.maxAwakeningMultiplier,
        base.awakeningMultiplier,
      ),
      moraleDelta: Math.round(
        clampPoliticsValue(
          state.ecologyModifiers.moraleDelta,
          ECOLOGY_ENGINE_CONFIG.minMoraleDelta,
          ECOLOGY_ENGINE_CONFIG.maxMoraleDelta,
          base.moraleDelta,
        ),
      ),
      depletionRisk: clampPoliticsValue(
        state.ecologyModifiers.depletionRisk,
        0,
        1,
        base.depletionRisk,
      ),
      downstreamWaterTension: clampPoliticsValue(
        state.ecologyModifiers.downstreamWaterTension,
        0,
        1,
        base.downstreamWaterTension,
      ),
    };
  }

  if (state.ecologyWeather || state.hydrologyState) {
    return calculateEcologyEconomyModifiers(state.ecologyWeather, state.hydrologyState);
  }

  return NEUTRAL_ECOLOGY_ECONOMY_MODIFIERS;
}

function resolveCivilizationModifiers(
  state: EconomyChainInput,
): CivilizationEconomyModifiers {
  const hasRaceProfile = Boolean(state.raceProfile);
  const hasTechIds = Array.isArray(state.unlockedTechIds) && state.unlockedTechIds.length > 0;

  if (!hasRaceProfile && !hasTechIds) {
    return NEUTRAL_CIVILIZATION_ECONOMY_MODIFIERS;
  }

  const raceEconomyMultiplier = hasRaceProfile
    ? clampPoliticsValue(
        state.raceProfile?.effectiveEconomyMod ?? state.raceProfile?.economyMod,
        CIVILIZATION_PROGRESSION_CONFIG.race.minEffectiveMod,
        CIVILIZATION_PROGRESSION_CONFIG.race.maxEffectiveMod,
        1,
      )
    : 1;
  const raceCombatMultiplier = hasRaceProfile
    ? clampPoliticsValue(
        state.raceProfile?.effectiveCombatMod ?? state.raceProfile?.combatMod,
        CIVILIZATION_PROGRESSION_CONFIG.race.minEffectiveMod,
        CIVILIZATION_PROGRESSION_CONFIG.race.maxEffectiveMod,
        1,
      )
    : 1;
  const raceResearchMultiplier = hasRaceProfile
    ? clampPoliticsValue(
        state.raceProfile?.effectiveResearchMod ?? state.raceProfile?.researchMod,
        CIVILIZATION_PROGRESSION_CONFIG.race.minEffectiveMod,
        CIVILIZATION_PROGRESSION_CONFIG.race.maxEffectiveMod,
        1,
      )
    : 1;
  const racePopulationMultiplier = hasRaceProfile
    ? clampPoliticsValue(state.raceProfile?.populationGrowthMod, 0.85, 1.3, 1)
    : 1;

  const techModifiers = hasTechIds
    ? evaluateTechTreeModifiers(state.unlockedTechIds)
    : NEUTRAL_TECH_TREE_MODIFIERS;

  return {
    raceEconomyMultiplier,
    raceCombatMultiplier,
    raceResearchMultiplier,
    racePopulationMultiplier,
    techModifiers,
    combinedEconomyMultiplier: clampPoliticsValue(
      raceEconomyMultiplier * techModifiers.economyMultiplier,
      0.5,
      3.0,
      1,
    ),
    combinedEnergyMultiplier: clampPoliticsValue(
      raceEconomyMultiplier * techModifiers.foodMultiplier,
      0.5,
      2.7,
      1,
    ),
    combinedCombatMultiplier: clampPoliticsValue(
      raceCombatMultiplier * techModifiers.combatMultiplier,
      0.5,
      3.0,
      1,
    ),
    combinedResearchMultiplier: clampPoliticsValue(
      raceResearchMultiplier * techModifiers.researchMultiplier,
      0.5,
      3.0,
      1,
    ),
    combinedPopulationMultiplier: clampPoliticsValue(
      racePopulationMultiplier,
      0.85,
      1.3,
      1,
    ),
  };
}

function applyWorkforceScale(baseValue: number, multiplier: number): number {
  const safeBase = toSafeNonNegative(baseValue, 0);
  if (safeBase <= 0 || multiplier === 1) return Math.round(safeBase);
  return Math.round(safeBase * multiplier);
}

/**
 * Computes deterministic circular production & consumption chains for a planet/empire state.
 *
 * Models 4 linked chains:
 * 1. `sustenance_growth` (energy -> population): farms/reactors/colonies supply energy;
 *    population consumes energy upkeep and requires reserve sustenance or suffers famine.
 * 2. `research_refinement` (energy -> wisdom): labs & research nexuses consume energy to
 *    refine knowledge; throttles smoothly when upstream energy is insufficient.
 * 3. `military_foundry` (energy -> power): barracks, orbital foundries & standing troops
 *    consume energy upkeep to forge military power; throttles cleanly under energy deficit.
 * 4. `civic_taxation` (population -> gold): citizens generate tax income (throttled during
 *    sustenance famine or zero population) minus standing army gold wages.
 */
export function calculateProductionChains(
  state: EconomyChainInput,
): EconomyResourceRates {
  const resources = sanitizeResourceMap(state.resources);
  const genRates = {
    energy: toSafeNonNegative(state.generationRates?.energy, 0),
    population: toSafeNonNegative(state.generationRates?.population, 0),
    power: toSafeNonNegative(state.generationRates?.power, 0),
    wisdom: toSafeNonNegative(state.generationRates?.wisdom, 0),
  };

  const plots = Array.isArray(state.villagePlots) ? state.villagePlots : [];
  let farmCount = 0;
  let labCount = 0;
  let barracksCount = 0;
  for (const plot of plots) {
    if (plot.kind === 'farm') farmCount += 1;
    else if (plot.kind === 'lab') labCount += 1;
    else if (plot.kind === 'barracks') barracksCount += 1;
  }

  const villageSoldiers = Math.floor(toSafeNonNegative(state.villageSoldiers, 0));
  const isHomePlanet = state.isHomePlanet ?? true;
  const colonies = isHomePlanet && Array.isArray(state.colonies) ? state.colonies : [];
  const colonyEnergyRate = colonies.reduce(
    (sum, c) => sum + toSafeNonNegative(c.energyRateBonus, 0),
    0,
  );
  const colonyPopRate = colonies.reduce(
    (sum, c) => sum + toSafeNonNegative(c.populationRateBonus, 0),
    0,
  );

  const workshopBonuses = isHomePlanet
    ? calculateWorkshopBonuses(state.planetUpgrades)
    : {
        rates: { energy: 0, population: 0, power: 0, wisdom: 0 },
        caps: { energy: 0, population: 0, power: 0, wisdom: 0 },
        totalDevicesLevel: 0,
      };
  const researchNexusLevels = isHomePlanet
    ? countWorkshopDeviceLevels(state.planetUpgrades, 'research_nexus')
    : 0;
  const orbitalFoundryLevels = isHomePlanet
    ? countWorkshopDeviceLevels(state.planetUpgrades, 'orbital_foundry')
    : 0;

  const daoMultipliers = calculateEconomyDaoMultipliers(state.comprehendedDaos);
  const resolvedRace =
    state.race || (state.seedId ? getSeedPrimaryRace(state.seedId) : undefined);
  const raceBonus = resolvedRace ? resolveRaceBonus(resolvedRace) : null;

  const heroContrib: PlanetResources = state.heroContributions
    ? {
        energy: toSafeNonNegative(state.heroContributions.energy, 0),
        population: toSafeNonNegative(state.heroContributions.population, 0),
        power: toSafeNonNegative(state.heroContributions.power, 0),
        wisdom: toSafeNonNegative(state.heroContributions.wisdom, 0),
      }
    : Array.isArray(state.heroes) && state.heroes.length > 0
      ? calculateArmyRoleContributions(state.heroes)
      : { energy: 0, population: 0, power: 0, wisdom: 0 };

  const nativeCity = resolveNativeCityIncome(state);
  const workforceMultipliers = resolveWorkforceMultipliers(state, resources.population);
  const politicsModifiers = resolvePoliticsModifiers(state);
  const { modifiers: lawSeedModifiers, summary: lawSeedSummary } = resolveLawSeedModifiers(state);
  const ecologyModifiers = resolveEcologyModifiers(state);
  const civilizationModifiers = resolveCivilizationModifiers(state);

  // 1. Primary Energy Production (farms, water mills, domestic livestock, colonies, reactors, heroes, cities)
  const waterMillSummary = summarizeWaterMillsFromPlots(plots);
  const waterMillSynergyEnergy =
    waterMillSummary.count > 0
      ? Math.round(
          waterMillSummary.totalWaterOutput *
            WATER_MILL_ECONOMY_CONFIG.energySynergyPerOutputUnit,
        )
      : 0;
  const farmSynergyEnergy = farmCount * FARM_LIVESTOCK_SYNERGY_PER_FARM;
  const cowBaseEnergy = state.includeDomesticLivestock
    ? VILLAGE_COW_COUNT * COW_ENERGY_PER_TICK
    : 0;
  const baseEnergyGain =
    genRates.energy +
    colonyEnergyRate +
    workshopBonuses.rates.energy +
    farmSynergyEnergy +
    waterMillSynergyEnergy +
    cowBaseEnergy;
  const raceAdjustedEnergy =
    raceBonus && raceBonus.targetResource === 'energy'
      ? Math.round(baseEnergyGain * raceBonus.multiplier) + raceBonus.flatTickBonus
      : baseEnergyGain;
  const rawGrossEnergy =
    applyEconomyDaoMultiplier(raceAdjustedEnergy, daoMultipliers.energy) +
    applyEconomyDaoMultiplier(
      heroContrib.energy + nativeCity.energyPerYear,
      daoMultipliers.energy,
    );
  const grossEnergy = applyWorkforceScale(
    rawGrossEnergy,
    workforceMultipliers.agriculture *
      politicsModifiers.energyMultiplier *
      lawSeedModifiers.originEnergyMultiplier *
      ecologyModifiers.energyMultiplier *
      civilizationModifiers.combinedEnergyMultiplier,
  );

  // 2. Energy Demand & Upkeep Pool
  const popEnergyUpkeep = getPopulationEnergyUpkeep(resources.population);
  const researchEnergyDemand =
    labCount * ECONOMY_CHAIN_CONFIG.energyUpkeepPerLab +
    researchNexusLevels * ECONOMY_CHAIN_CONFIG.energyUpkeepPerWorkshopLevel;
  const soldierEnergyUpkeep = Math.floor(
    villageSoldiers / ECONOMY_CHAIN_CONFIG.soldiersPerEnergyUpkeep,
  );
  const militaryEnergyDemand =
    barracksCount * ECONOMY_CHAIN_CONFIG.energyUpkeepPerBarracks +
    orbitalFoundryLevels * ECONOMY_CHAIN_CONFIG.energyUpkeepPerWorkshopLevel +
    soldierEnergyUpkeep;

  const totalEnergyConsumption =
    popEnergyUpkeep + researchEnergyDemand + militaryEnergyDemand;

  // 3. Chain 1: Sustenance & Population Growth (energy -> population)
  const requiredEnergyForPop =
    resources.population > 0 ? getRequiredEnergyForPopulation(resources.population) : 0;
  const energyAfterPopUpkeep = resources.energy + grossEnergy - popEnergyUpkeep;
  const isEnergyScarce =
    resources.population > 0 && energyAfterPopUpkeep < requiredEnergyForPop;

  let sustenanceEfficiency = 1;
  let famineLossPerTick = 0;
  let grossPopulation = 0;

  if (isEnergyScarce) {
    const clampedPostUpkeep = Math.max(0, energyAfterPopUpkeep);
    sustenanceEfficiency = clampUnit(
      clampedPostUpkeep / Math.max(1, requiredEnergyForPop),
    );
    const deficitRatio = Math.min(
      0.35,
      (requiredEnergyForPop - clampedPostUpkeep) / Math.max(20, requiredEnergyForPop),
    );
    famineLossPerTick = Math.max(
      2,
      Math.round(resources.population * (0.06 + deficitRatio * 0.25)),
    );
    const externalPop = applyEconomyDaoMultiplier(
      heroContrib.population + nativeCity.populationPerYear,
      daoMultipliers.population,
    );
    grossPopulation = Math.round(externalPop * sustenanceEfficiency);
  } else {
    const surplusBonus =
      requiredEnergyForPop > 0
        ? energyAfterPopUpkeep >= requiredEnergyForPop * 2
          ? 3
          : energyAfterPopUpkeep >= requiredEnergyForPop + 20
            ? 2
            : 1
        : genRates.population > 0 || colonyPopRate > 0 || workshopBonuses.rates.population > 0
          ? 1
          : 0;
    const rawOrganicPop =
      genRates.population + surplusBonus + colonyPopRate + workshopBonuses.rates.population;
    const basePopGain =
      resources.population > 0 || rawOrganicPop > 0 ? Math.max(1, rawOrganicPop) : 0;
    const raceAdjustedPop =
      raceBonus && raceBonus.targetResource === 'population' && basePopGain > 0
        ? Math.round(basePopGain * raceBonus.multiplier) + raceBonus.flatTickBonus
        : basePopGain;
    const rawGrossPop =
      applyEconomyDaoMultiplier(raceAdjustedPop, daoMultipliers.population) +
      applyEconomyDaoMultiplier(
        heroContrib.population + nativeCity.populationPerYear,
        daoMultipliers.population,
      );
    grossPopulation =
      rawGrossPop > 0
        ? Math.max(
            1,
            applyWorkforceScale(
              rawGrossPop,
              lawSeedModifiers.populationMultiplier *
                ecologyModifiers.populationMultiplier *
                civilizationModifiers.combinedPopulationMultiplier,
            ),
          )
        : 0;
  }

  // 4. Shared Downstream Industrial Efficiency (energy -> wisdom & power)
  const availableEnergyForIndustry = Math.max(0, energyAfterPopUpkeep);
  const totalIndustryEnergyDemand = researchEnergyDemand + militaryEnergyDemand;

  let rawIndustryEfficiency = 1;
  if (totalIndustryEnergyDemand > 0) {
    rawIndustryEfficiency = clampUnit(
      availableEnergyForIndustry / totalIndustryEnergyDemand,
    );
  }
  const industryEfficiency = isEnergyScarce
    ? Math.min(rawIndustryEfficiency, sustenanceEfficiency)
    : rawIndustryEfficiency;

  const researchEfficiency =
    researchEnergyDemand > 0 || isEnergyScarce ? industryEfficiency : 1;
  const militaryEfficiency =
    militaryEnergyDemand > 0 || isEnergyScarce ? industryEfficiency : 1;

  // Chain 2: Research & Knowledge Refinement (energy -> wisdom)
  const labWisdomMultiplier = 1 + labCount;
  const baseWisdomGain =
    (genRates.wisdom + workshopBonuses.rates.wisdom) * labWisdomMultiplier;
  const raceAdjustedWisdom =
    raceBonus && raceBonus.targetResource === 'wisdom' && baseWisdomGain > 0
      ? Math.max(1, Math.round(baseWisdomGain * raceBonus.multiplier))
      : baseWisdomGain;
  const unthrottledWisdom =
    applyEconomyDaoMultiplier(raceAdjustedWisdom, daoMultipliers.wisdom) +
    applyEconomyDaoMultiplier(
      heroContrib.wisdom + nativeCity.wisdomPerYear,
      daoMultipliers.wisdom,
    );
  const grossWisdom = Math.round(
    unthrottledWisdom *
      researchEfficiency *
      workforceMultipliers.research *
      politicsModifiers.researchMultiplier *
      lawSeedModifiers.researchMultiplier *
      civilizationModifiers.combinedResearchMultiplier,
  );

  // Chain 3: Military & Planetary Foundry (energy -> power)
  const barracksPowerBonus = barracksCount * ECONOMY_CHAIN_CONFIG.barracksBasePowerOutput;
  const basePowerGain =
    genRates.power + workshopBonuses.rates.power + barracksPowerBonus;
  const raceAdjustedPower =
    raceBonus && raceBonus.targetResource === 'power' && basePowerGain > 0
      ? basePowerGain + raceBonus.flatTickBonus
      : basePowerGain;
  const unthrottledPower =
    applyEconomyDaoMultiplier(raceAdjustedPower, daoMultipliers.power) +
    applyEconomyDaoMultiplier(heroContrib.power, daoMultipliers.power);
  const grossPower = Math.round(
    unthrottledPower *
      militaryEfficiency *
      workforceMultipliers.defense *
      politicsModifiers.militaryMultiplier *
      lawSeedModifiers.militaryMultiplier *
      civilizationModifiers.combinedCombatMultiplier,
  );

  // Chain 4: Civic Taxation & Treasury (population -> gold)
  const projectedPopForTax = Math.max(
    0,
    resources.population + grossPopulation - famineLossPerTick,
  );
  const hasTaxBase = resources.population > 0 || projectedPopForTax > 0;
  const civicEfficiency = !hasTaxBase
    ? 0
    : isEnergyScarce
      ? Math.max(ECONOMY_CHAIN_CONFIG.minScarcityTaxEfficiency, sustenanceEfficiency)
      : 1;
  const rawTaxGold = Math.floor(
    projectedPopForTax / ECONOMY_CHAIN_CONFIG.citizensPerGoldTax,
  );
  const throttledTaxGold = Math.round(rawTaxGold * civicEfficiency);
  const rawGrossGold = applyEconomyDaoMultiplier(
    throttledTaxGold + nativeCity.goldPerYear,
    daoMultipliers.gold,
  );
  const grossGold = applyWorkforceScale(
    rawGrossGold,
    workforceMultipliers.industry *
      politicsModifiers.taxMultiplier *
      lawSeedModifiers.economyMultiplier *
      ecologyModifiers.goldMultiplier *
      civilizationModifiers.combinedEconomyMultiplier,
  );
  const soldierGoldUpkeep = Math.floor(
    villageSoldiers / ECONOMY_CHAIN_CONFIG.soldiersPerGoldUpkeep,
  );

  // Assemble structured rate breakdown
  const grossProduction: EconomyResourceMap = {
    energy: grossEnergy,
    population: grossPopulation,
    power: grossPower,
    wisdom: grossWisdom,
    gold: grossGold,
  };

  const consumption: EconomyResourceMap = {
    energy: totalEnergyConsumption,
    population: famineLossPerTick,
    power: 0,
    wisdom: 0,
    gold: soldierGoldUpkeep,
  };

  const netRate: EconomyResourceMap = {
    energy: grossProduction.energy - consumption.energy,
    population: grossProduction.population - consumption.population,
    power: grossProduction.power - consumption.power,
    wisdom: grossProduction.wisdom - consumption.wisdom,
    gold: grossProduction.gold - consumption.gold,
  };

  const byResource: Record<EconomyResourceKey, ResourceRateBreakdown> = {
    energy: {
      grossProduction: grossProduction.energy,
      consumption: consumption.energy,
      netRate: netRate.energy,
    },
    population: {
      grossProduction: grossProduction.population,
      consumption: consumption.population,
      netRate: netRate.population,
    },
    power: {
      grossProduction: grossProduction.power,
      consumption: consumption.power,
      netRate: netRate.power,
    },
    wisdom: {
      grossProduction: grossProduction.wisdom,
      consumption: consumption.wisdom,
      netRate: netRate.wisdom,
    },
    gold: {
      grossProduction: grossProduction.gold,
      consumption: consumption.gold,
      netRate: netRate.gold,
    },
  };

  const chains: ProductionChainStatus[] = [
    {
      id: 'sustenance_growth',
      labelFa: 'زنجیره تأمین و رشد جمعیت',
      inputResource: 'energy',
      outputResource: 'population',
      requiredInput: requiredEnergyForPop + popEnergyUpkeep,
      availableInput: Math.max(0, resources.energy + grossEnergy),
      efficiency: Number(sustenanceEfficiency.toFixed(3)),
      throttled: isEnergyScarce,
    },
    {
      id: 'research_refinement',
      labelFa: 'زنجیره پژوهش و تولید خرد',
      inputResource: 'energy',
      outputResource: 'wisdom',
      requiredInput: researchEnergyDemand,
      availableInput: availableEnergyForIndustry,
      efficiency: Number(researchEfficiency.toFixed(3)),
      throttled: researchEfficiency < 0.999,
    },
    {
      id: 'military_foundry',
      labelFa: 'زنجیره پادگان و تسلیحات',
      inputResource: 'energy',
      outputResource: 'power',
      requiredInput: militaryEnergyDemand,
      availableInput: availableEnergyForIndustry,
      efficiency: Number(militaryEfficiency.toFixed(3)),
      throttled: militaryEfficiency < 0.999,
    },
    {
      id: 'civic_taxation',
      labelFa: 'زنجیره مالیات و خزانه',
      inputResource: 'population',
      outputResource: 'gold',
      requiredInput: ECONOMY_CHAIN_CONFIG.citizensPerGoldTax,
      availableInput: projectedPopForTax,
      efficiency: Number(civicEfficiency.toFixed(3)),
      throttled: hasTaxBase && civicEfficiency < 0.999,
    },
  ];

  // Overall efficiency averages active chains (exclude civic_taxation if zero population & zero gold expected)
  const relevantChains = chains.filter(
    (c) => c.requiredInput > 0 || c.throttled || c.id === 'sustenance_growth',
  );
  const overallEfficiency =
    relevantChains.length > 0
      ? Number(
          (
            relevantChains.reduce((sum, c) => sum + c.efficiency, 0) /
            relevantChains.length
          ).toFixed(3),
        )
      : 1;

  return {
    grossProduction,
    consumption,
    netRate,
    byResource,
    chains,
    overallEfficiency,
    energyRequiredForPopulation: requiredEnergyForPop,
    isEnergyScarce,
    famineLossPerTick,
    workforceMultipliers,
    politicsModifiers,
    lawSeedModifiers,
    lawSeedSummary,
    ecologyModifiers,
    civilizationModifiers,
  };
}

/**
 * Applies `rates.netRate` across `elapsedTicks` to `resources`, clamped safely at `>= 0`
 * (and optional `resourceCaps`), guaranteeing zero `NaN` or `Infinity` outputs.
 */
export function applyEconomyTick(
  resources: Partial<EconomyResourceMap>,
  rates: EconomyResourceRates,
  elapsedTicks = 1,
  resourceCaps?: Partial<EconomyResourceMap>,
): EconomyTickResult {
  const safeCurrent = sanitizeResourceMap(resources);
  const safeTicks =
    typeof elapsedTicks === 'number' && Number.isFinite(elapsedTicks) && elapsedTicks > 0
      ? elapsedTicks
      : 0;

  const nextResources: EconomyResourceMap = { ...safeCurrent };
  const deltas: EconomyResourceMap = {
    energy: 0,
    population: 0,
    power: 0,
    wisdom: 0,
    gold: 0,
  };
  const deficits: EconomyDeficit[] = [];
  const surplusHighlights: EconomySurplusHighlight[] = [];

  if (safeTicks === 0) {
    return {
      nextResources,
      deltas,
      deficits,
      surplusHighlights,
    };
  }

  for (const key of ECONOMY_RESOURCE_KEYS) {
    const rate = toSafeFinite(rates?.netRate?.[key], 0);
    const rawDelta = rate * safeTicks;
    const boundedDelta = Number.isFinite(rawDelta)
      ? Math.max(-Number.MAX_SAFE_INTEGER, Math.min(Number.MAX_SAFE_INTEGER, rawDelta))
      : 0;

    const unclampedNext = safeCurrent[key] + boundedDelta;
    let nextVal = Math.max(0, Math.round(unclampedNext));

    const cap = resourceCaps?.[key];
    if (typeof cap === 'number' && Number.isFinite(cap) && cap >= 0) {
      nextVal = Math.min(Math.round(cap), nextVal);
    }

    nextResources[key] = nextVal;
    deltas[key] = nextVal - safeCurrent[key];

    const depleted = rate < 0 && unclampedNext <= 0;
    if (rate < 0 || depleted) {
      const shortfall = Math.max(
        Math.abs(Math.round(boundedDelta)),
        Math.max(0, Math.round(-unclampedNext)),
      );
      deficits.push({
        resource: key,
        labelFa: ECONOMY_RESOURCE_LABELS_FA[key],
        netRate: Math.round(rate),
        shortfall,
        depleted,
      });
    } else if (rate > 0 && deltas[key] > 0) {
      surplusHighlights.push({
        resource: key,
        labelFa: ECONOMY_RESOURCE_LABELS_FA[key],
        netRate: Math.round(rate),
        gained: deltas[key],
      });
    }
  }

  // Flag energy reserve scarcity even if netRate.energy >= 0 while below population minimum
  if (
    rates?.isEnergyScarce &&
    !deficits.some((d) => d.resource === 'energy')
  ) {
    const shortfall = Math.max(
      1,
      Math.round(
        toSafeNonNegative(rates.energyRequiredForPopulation, 0) - nextResources.energy,
      ),
    );
    deficits.push({
      resource: 'energy',
      labelFa: ECONOMY_RESOURCE_LABELS_FA.energy,
      netRate: Math.round(toSafeFinite(rates.netRate?.energy, 0)),
      shortfall,
      depleted: nextResources.energy === 0,
    });
  }

  deficits.sort((a, b) => {
    if (a.depleted !== b.depleted) return a.depleted ? -1 : 1;
    if (b.shortfall !== a.shortfall) return b.shortfall - a.shortfall;
    return ECONOMY_RESOURCE_KEYS.indexOf(a.resource) - ECONOMY_RESOURCE_KEYS.indexOf(b.resource);
  });

  surplusHighlights.sort((a, b) => {
    if (b.netRate !== a.netRate) return b.netRate - a.netRate;
    return ECONOMY_RESOURCE_KEYS.indexOf(a.resource) - ECONOMY_RESOURCE_KEYS.indexOf(b.resource);
  });

  return {
    nextResources,
    deltas,
    deficits,
    surplusHighlights,
  };
}

/**
 * Produces a compact UI-ready economy health classification (`booming`, `stable`,
 * `strained`, or `crisis`) with natural Persian labels and top bottleneck resource.
 */
export function getEconomyHealthSummary(
  rates: EconomyResourceRates,
  deficits: readonly EconomyDeficit[] = [],
): EconomyHealthSummary {
  const deficitMap = new Map<EconomyResourceKey, EconomyDeficit>();

  for (const d of deficits) {
    if (!d || !ECONOMY_RESOURCE_KEYS.includes(d.resource)) continue;
    const existing = deficitMap.get(d.resource);
    if (!existing || d.shortfall > existing.shortfall || (d.depleted && !existing.depleted)) {
      deficitMap.set(d.resource, d);
    }
  }

  // Also include structural negative net rates from `rates` if caller omitted `deficits`
  for (const key of ECONOMY_RESOURCE_KEYS) {
    const rate = toSafeFinite(rates?.netRate?.[key], 0);
    if (rate < 0 && !deficitMap.has(key)) {
      deficitMap.set(key, {
        resource: key,
        labelFa: ECONOMY_RESOURCE_LABELS_FA[key],
        netRate: Math.round(rate),
        shortfall: Math.abs(Math.round(rate)),
        depleted: false,
      });
    }
  }

  const effectiveDeficits = Array.from(deficitMap.values()).sort((a, b) => {
    if (a.depleted !== b.depleted) return a.depleted ? -1 : 1;
    if (b.shortfall !== a.shortfall) return b.shortfall - a.shortfall;
    return ECONOMY_RESOURCE_KEYS.indexOf(a.resource) - ECONOMY_RESOURCE_KEYS.indexOf(b.resource);
  });

  const overallEfficiency = clampUnit(toSafeFinite(rates?.overallEfficiency, 1));
  const overallEfficiencyPercent = Math.round(overallEfficiency * 100);
  const isEnergyScarce = Boolean(rates?.isEnergyScarce);
  const famineLoss = toSafeNonNegative(rates?.famineLossPerTick, 0);

  const throttledChain = (rates?.chains ?? [])
    .filter((c) => c.throttled)
    .sort((a, b) => a.efficiency - b.efficiency)[0];

  const bottleneckResource: EconomyResourceKey | null =
    effectiveDeficits[0]?.resource ??
    (throttledChain ? throttledChain.inputResource : null) ??
    (isEnergyScarce ? 'energy' : null);

  const bottleneckLabelFa = bottleneckResource
    ? ECONOMY_RESOURCE_LABELS_FA[bottleneckResource]
    : null;

  const hasDepleted = effectiveDeficits.some((d) => d.depleted);

  // 1. Crisis
  if (
    (isEnergyScarce && famineLoss > 0) ||
    overallEfficiency < 0.5 ||
    hasDepleted ||
    effectiveDeficits.length >= 2
  ) {
    const detail = bottleneckLabelFa
      ? `گلوگاه اصلی: کمبود شدید ${bottleneckLabelFa} (بهره‌وری ${overallEfficiencyPercent.toLocaleString('fa-IR')}٪)`
      : `بهره‌وری زنجیره تولید به ${overallEfficiencyPercent.toLocaleString('fa-IR')}٪ افت کرده است.`;
    return {
      status: 'crisis',
      labelFa: 'بحران اقتصادی',
      shortLabelFa: 'بحرانی',
      descriptionFa: detail,
      bottleneckResource,
      bottleneckLabelFa,
      deficitCount: effectiveDeficits.length,
      overallEfficiencyPercent,
    };
  }

  // 2. Strained
  if (
    effectiveDeficits.length === 1 ||
    overallEfficiency < 0.9 ||
    isEnergyScarce
  ) {
    const detail = bottleneckLabelFa
      ? `فشار بر منبع ${bottleneckLabelFa}؛ تولید زنجیره‌ای با بهره‌وری ${overallEfficiencyPercent.toLocaleString('fa-IR')}٪ ادامه دارد.`
      : `تولید در برخی زنجیره‌ها محدود شده است (${overallEfficiencyPercent.toLocaleString('fa-IR')}٪).`;
    return {
      status: 'strained',
      labelFa: 'تحت فشار',
      shortLabelFa: 'تحت فشار',
      descriptionFa: detail,
      bottleneckResource,
      bottleneckLabelFa,
      deficitCount: effectiveDeficits.length,
      overallEfficiencyPercent,
    };
  }

  // 3. Booming
  let positiveCount = 0;
  let totalNetRate = 0;
  for (const key of ECONOMY_RESOURCE_KEYS) {
    const r = toSafeFinite(rates?.netRate?.[key], 0);
    if (r > 0) {
      positiveCount += 1;
      totalNetRate += r;
    }
  }

  if (
    overallEfficiency >= 0.99 &&
    positiveCount >= ECONOMY_CHAIN_CONFIG.boomingMinPositiveResources &&
    totalNetRate >= ECONOMY_CHAIN_CONFIG.boomingMinTotalNetRate
  ) {
    return {
      status: 'booming',
      labelFa: 'اقتصاد شکوفا',
      shortLabelFa: 'شکوفا',
      descriptionFa: 'تمام زنجیره‌های تولید با بهره‌وری کامل و مازاد پایدار در حال رشد هستند.',
      bottleneckResource: null,
      bottleneckLabelFa: null,
      deficitCount: 0,
      overallEfficiencyPercent,
    };
  }

  // 4. Stable
  return {
    status: 'stable',
    labelFa: 'اقتصاد پایدار',
    shortLabelFa: 'پایدار',
    descriptionFa: 'توازن میان تولید و مصرف منابع برقرار است.',
    bottleneckResource: null,
    bottleneckLabelFa: null,
    deficitCount: 0,
    overallEfficiencyPercent,
  };
}
