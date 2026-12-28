/**
 * Deterministic Ecology, 8-Biome Coupling, Dynamic Weather & Lightweight Hydrology Engine
 * (Phase 5 · Module 5.3 · TK-30 to TK-34).
 *
 * Pure, side-effect-free simulation module that:
 * - Maps any existing planet type, Law Seed (`seed_1..seed_100` or 14 legacy IDs),
 *   or standalone world ID into an 8-biome `PlanetEnvironmentProfile`.
 * - Enforces strict ecological coupling (`isSpeciesCompatibleWithBiome`,
 *   `filterCompatibleSpecies`) across representative and full `WILDLIFE_SPECIES`
 *   catalogs so mismatched fauna (e.g., temperate livestock on volcanic lava)
 *   can never spawn in incompatible biomes.
 * - Resolves deterministic, biome-valid dynamic weather events with bounded
 *   gameplay modifiers (`farmingMultiplier`, `fishingMultiplier`, `moraleDelta`,
 *   `awakeningMultiplier`, `nameFa`).
 * - Evaluates lightweight hydrology (`groundwater`, `wellsCount`, `canalsCount`,
 *   `riverDiverted`) returning bounded `soilMoisture`, `farmingWaterBonus`,
 *   `depletionRisk`, and `downstreamWaterTension`.
 *
 * Fully backward-compatible with `schemaVersion: 2` saves: when optional ecology
 * or hydrology fields are omitted, deterministic defaults are derived cleanly
 * from existing planet seed/plot data without mutating save schemas.
 */

import { toArchetypeSeedId } from '../config/seedSkins';
import {
  WILDLIFE_SPECIES,
  type WildlifeBiome,
  type WildlifeSpecies,
} from '../data/wildlifeSpecies';
import type { LegacySeedId, SeedId, VillagePlotState } from '../types/game';

export type CoreBiomeId =
  | 'temperate'
  | 'forest'
  | 'ocean'
  | 'polar'
  | 'volcanic'
  | 'desert'
  | 'mountain'
  | 'exotic';

export const CORE_BIOME_IDS: readonly CoreBiomeId[] = [
  'temperate',
  'forest',
  'ocean',
  'polar',
  'volcanic',
  'desert',
  'mountain',
  'exotic',
] as const;

export const CORE_BIOME_LABELS_FA: Record<CoreBiomeId, string> = {
  temperate: 'معتدل و دشت',
  forest: 'جنگل بارانی',
  ocean: 'اقیانوسی',
  polar: 'قطبی و یخ‌بندان',
  volcanic: 'آتشفشانی و گدازه‌ای',
  desert: 'بیابانی و خشک',
  mountain: 'کوهستانی و آلپی',
  exotic: 'فرازمینی و اثیری',
};

export type SurfaceLiquidType = 'water' | 'lava' | 'ice' | 'acid' | 'none';

export const SURFACE_LIQUID_LABELS_FA: Record<SurfaceLiquidType, string> = {
  water: 'آب شیرین و دریا',
  lava: 'گدازه مذاب',
  ice: 'یخ و برف دائمی',
  acid: 'بارش و حوضچه اسیدی',
  none: 'خشک بدون مایع سطحی',
};

export type EcologicalDiet = 'herbivore' | 'carnivore' | 'omnivore' | 'scavenger';

export type EcologicalLocomotion =
  | 'swimmer'
  | 'aquatic'
  | 'amphibious'
  | 'water_averse'
  | 'lava_resistant';

export type BiomeWeatherEventId =
  | 'clear_skies'
  | 'gentle_rain'
  | 'drought'
  | 'thunderstorm'
  | 'canopy_mist'
  | 'pollen_bloom'
  | 'wildfire_smoke'
  | 'calm_seas'
  | 'monsoon_squall'
  | 'tidal_surge'
  | 'bioluminescent_tide'
  | 'crisp_frost'
  | 'blizzard'
  | 'aurora_borealis'
  | 'glacial_thaw'
  | 'ember_haze'
  | 'ashfall'
  | 'heatwave'
  | 'magma_tremor'
  | 'arid_sun'
  | 'sandstorm'
  | 'oasis_breeze'
  | 'alpine_wind'
  | 'snow_squall'
  | 'lightning_front'
  | 'aether_calm'
  | 'mana_storm'
  | 'dimensional_aurora'
  | 'acid_rain';

export type WeatherSeverity = 'beneficial' | 'neutral' | 'harsh';

export const ECOLOGY_ENGINE_CONFIG = {
  minFarmingMultiplier: 0.65,
  maxFarmingMultiplier: 1.35,
  minFishingMultiplier: 0.65,
  maxFishingMultiplier: 1.35,
  minAwakeningMultiplier: 0.75,
  maxAwakeningMultiplier: 1.65,
  minMoraleDelta: -8,
  maxMoraleDelta: 8,
  minMoistureDelta: -25,
  maxMoistureDelta: 25,
  minFarmingWaterBonus: 0.75,
  maxFarmingWaterBonus: 1.35,
  minEnergyMultiplier: 0.7,
  maxEnergyMultiplier: 1.45,
  minPopulationMultiplier: 0.85,
  maxPopulationMultiplier: 1.2,
  minGoldMultiplier: 0.85,
  maxGoldMultiplier: 1.25,
  defaultGroundwater: 60,
} as const;

export interface PlanetEnvironmentProfile {
  sourceId: string;
  dominantBiome: CoreBiomeId;
  dominantBiomeLabelFa: string;
  biomeMix: Record<CoreBiomeId, number>;
  baseTemperatureC: number;
  surfaceLiquid: SurfaceLiquidType;
  surfaceLiquidLabelFa: string;
  weatherWeights: Partial<Record<BiomeWeatherEventId, number>>;
  defaultGroundwater: number;
}

export interface PlanetEnvironmentInputObject {
  seedId?: string | null;
  planetType?: string | null;
  biome?: string | null;
  id?: string | null;
}

export type PlanetEnvironmentInput =
  | string
  | PlanetEnvironmentInputObject
  | null
  | undefined;

export interface EcologicalSpeciesProfile {
  id: string;
  nameFa: string;
  allowedBiomes: readonly CoreBiomeId[];
  diet: EcologicalDiet;
  locomotion: EcologicalLocomotion;
  awakeningChance: number;
  isDomestic?: boolean;
  legacyWildlifeId?: string;
}

export interface BiomeWeatherSpec {
  id: BiomeWeatherEventId;
  nameFa: string;
  allowedBiomes: readonly CoreBiomeId[];
  severity: WeatherSeverity;
  farmingMultiplier: number;
  fishingMultiplier: number;
  moraleDelta: number;
  awakeningMultiplier: number;
  moistureDelta: number;
}

export interface BiomeWeatherResolution extends BiomeWeatherSpec {
  biome: CoreBiomeId;
  seedOrYear: number | string;
}

export interface HydrologyInput {
  groundwater?: number;
  wellsCount?: number;
  canalsCount?: number;
  riverDiverted?: boolean;
  surfaceLiquid?: SurfaceLiquidType;
  weatherMoistureDelta?: number;
}

export interface HydrologyState {
  groundwater: number;
  effectiveGroundwater: number;
  wellsCount: number;
  canalsCount: number;
  riverDiverted: boolean;
  soilMoisture: number;
  farmingWaterBonus: number;
  depletionRisk: number;
  downstreamWaterTension: number;
  statusLabelFa: string;
}

export interface EcologyEconomyModifiers {
  farmingMultiplier: number;
  fishingMultiplier: number;
  farmingWaterBonus: number;
  energyMultiplier: number;
  populationMultiplier: number;
  goldMultiplier: number;
  awakeningMultiplier: number;
  moraleDelta: number;
  depletionRisk: number;
  downstreamWaterTension: number;
}

export const NEUTRAL_ECOLOGY_ECONOMY_MODIFIERS: EcologyEconomyModifiers = {
  farmingMultiplier: 1,
  fishingMultiplier: 1,
  farmingWaterBonus: 1,
  energyMultiplier: 1,
  populationMultiplier: 1,
  goldMultiplier: 1,
  awakeningMultiplier: 1,
  moraleDelta: 0,
  depletionRisk: 0,
  downstreamWaterTension: 0,
};

export interface PlanetEcologySnapshot {
  profile: PlanetEnvironmentProfile;
  weather: BiomeWeatherResolution;
  hydrology: HydrologyState;
  economyModifiers: EcologyEconomyModifiers;
  compatibleSpecies: EcologicalSpeciesProfile[];
  compatibleSpeciesCount: number;
}

// ============================================================================
// Internal numeric & hashing utilities
// ============================================================================

function clamp(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}

function roundToThree(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function toNonNegativeInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, Math.floor(value));
}

function deterministicHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function normalizeBiomeMix(partial: Partial<Record<CoreBiomeId, number>>): Record<CoreBiomeId, number> {
  const raw: Record<CoreBiomeId, number> = {
    temperate: 0,
    forest: 0,
    ocean: 0,
    polar: 0,
    volcanic: 0,
    desert: 0,
    mountain: 0,
    exotic: 0,
  };
  let total = 0;
  for (const biome of CORE_BIOME_IDS) {
    const val = partial[biome];
    const safe = typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : 0;
    raw[biome] = safe;
    total += safe;
  }
  if (total <= 0) {
    return {
      temperate: 1,
      forest: 0,
      ocean: 0,
      polar: 0,
      volcanic: 0,
      desert: 0,
      mountain: 0,
      exotic: 0,
    };
  }
  const normalized: Record<CoreBiomeId, number> = { ...raw };
  let running = 0;
  let dominant: CoreBiomeId = 'temperate';
  let maxVal = -1;
  for (const biome of CORE_BIOME_IDS) {
    const share = roundToThree(raw[biome] / total);
    normalized[biome] = share;
    running += share;
    if (share > maxVal) {
      maxVal = share;
      dominant = biome;
    }
  }
  // Correct rounding residual on dominant biome so sum is strictly 1.000
  const residual = roundToThree(1 - running);
  normalized[dominant] = roundToThree(Math.max(0, normalized[dominant] + residual));
  return normalized;
}

// ============================================================================
// Biome normalization & alias mapping (100% compatible with WildlifeBiome)
// ============================================================================

const CORE_BIOME_ALIASES: Record<string, CoreBiomeId> = {
  temperate: 'temperate',
  grassland: 'temperate',
  plains: 'temperate',
  savanna: 'temperate',
  meadow: 'temperate',
  steppe: 'temperate',
  terran: 'temperate',
  earthlike: 'temperate',
  forest: 'forest',
  jungle: 'forest',
  woods: 'forest',
  woodland: 'forest',
  rainforest: 'forest',
  taiga: 'forest',
  ocean: 'ocean',
  oceanic: 'ocean',
  sea: 'ocean',
  water: 'ocean',
  aquatic: 'ocean',
  archipelago: 'ocean',
  coral: 'ocean',
  polar: 'polar',
  snow: 'polar',
  ice: 'polar',
  icy: 'polar',
  arctic: 'polar',
  tundra: 'polar',
  glacial: 'polar',
  frost: 'polar',
  volcanic: 'volcanic',
  volcano: 'volcanic',
  lava: 'volcanic',
  magma: 'volcanic',
  hell: 'volcanic',
  inferno: 'volcanic',
  molten: 'volcanic',
  ash: 'volcanic',
  desert: 'desert',
  arid: 'desert',
  sand: 'desert',
  dune: 'desert',
  wasteland: 'desert',
  barren: 'desert',
  mountain: 'mountain',
  mountains: 'mountain',
  alpine: 'mountain',
  highland: 'mountain',
  peaks: 'mountain',
  crag: 'mountain',
  exotic: 'exotic',
  arcane: 'exotic',
  aether: 'exotic',
  ethereal: 'exotic',
  void: 'exotic',
  alien: 'exotic',
  crystal: 'exotic',
  cyber: 'exotic',
  acid: 'exotic',
  toxic: 'exotic',
};

export function normalizeCoreBiomeId(raw?: string | null): CoreBiomeId | null {
  if (typeof raw !== 'string') return null;
  const key = raw.trim().toLowerCase();
  if (!key) return null;
  return CORE_BIOME_ALIASES[key] ?? null;
}

// ============================================================================
// Biome-Specific Dynamic Weather Definitions (TK-32)
// ============================================================================

export const BIOME_WEATHER_SPECS: Record<BiomeWeatherEventId, BiomeWeatherSpec> = {
  // Temperate
  clear_skies: {
    id: 'clear_skies',
    nameFa: 'آسمان صاف و معتدل',
    allowedBiomes: ['temperate', 'mountain'],
    severity: 'neutral',
    farmingMultiplier: 1.04,
    fishingMultiplier: 1.02,
    moraleDelta: 2,
    awakeningMultiplier: 1.0,
    moistureDelta: 0,
  },
  gentle_rain: {
    id: 'gentle_rain',
    nameFa: 'باران بهاری ملایم',
    allowedBiomes: ['temperate', 'forest'],
    severity: 'beneficial',
    farmingMultiplier: 1.2,
    fishingMultiplier: 1.06,
    moraleDelta: 3,
    awakeningMultiplier: 1.05,
    moistureDelta: 14,
  },
  drought: {
    id: 'drought',
    nameFa: 'خشکسالی فصلی',
    allowedBiomes: ['temperate'],
    severity: 'harsh',
    farmingMultiplier: 0.72,
    fishingMultiplier: 0.85,
    moraleDelta: -4,
    awakeningMultiplier: 0.95,
    moistureDelta: -18,
  },
  thunderstorm: {
    id: 'thunderstorm',
    nameFa: 'رعدوبرق باران‌زا',
    allowedBiomes: ['temperate'],
    severity: 'neutral',
    farmingMultiplier: 0.95,
    fishingMultiplier: 0.82,
    moraleDelta: -1,
    awakeningMultiplier: 1.18,
    moistureDelta: 12,
  },

  // Forest
  canopy_mist: {
    id: 'canopy_mist',
    nameFa: 'مه مرطوب جنگلی',
    allowedBiomes: ['forest'],
    severity: 'beneficial',
    farmingMultiplier: 1.12,
    fishingMultiplier: 1.08,
    moraleDelta: 2,
    awakeningMultiplier: 1.12,
    moistureDelta: 10,
  },
  pollen_bloom: {
    id: 'pollen_bloom',
    nameFa: 'شکوفایی گرده و حیات',
    allowedBiomes: ['forest'],
    severity: 'beneficial',
    farmingMultiplier: 1.26,
    fishingMultiplier: 1.04,
    moraleDelta: 5,
    awakeningMultiplier: 1.25,
    moistureDelta: 4,
  },
  wildfire_smoke: {
    id: 'wildfire_smoke',
    nameFa: 'دود آتش‌سوزی جنگل',
    allowedBiomes: ['forest'],
    severity: 'harsh',
    farmingMultiplier: 0.76,
    fishingMultiplier: 0.9,
    moraleDelta: -5,
    awakeningMultiplier: 1.05,
    moistureDelta: -14,
  },

  // Ocean
  calm_seas: {
    id: 'calm_seas',
    nameFa: 'دریای آرام و زلال',
    allowedBiomes: ['ocean'],
    severity: 'beneficial',
    farmingMultiplier: 1.05,
    fishingMultiplier: 1.24,
    moraleDelta: 4,
    awakeningMultiplier: 1.0,
    moistureDelta: 6,
  },
  monsoon_squall: {
    id: 'monsoon_squall',
    nameFa: 'باد موسمی اقیانوسی',
    allowedBiomes: ['ocean'],
    severity: 'harsh',
    farmingMultiplier: 0.96,
    fishingMultiplier: 0.72,
    moraleDelta: -3,
    awakeningMultiplier: 1.12,
    moistureDelta: 16,
  },
  tidal_surge: {
    id: 'tidal_surge',
    nameFa: 'خیزش جزرومد بزرگ',
    allowedBiomes: ['ocean'],
    severity: 'neutral',
    farmingMultiplier: 0.9,
    fishingMultiplier: 1.14,
    moraleDelta: -1,
    awakeningMultiplier: 1.16,
    moistureDelta: 12,
  },
  bioluminescent_tide: {
    id: 'bioluminescent_tide',
    nameFa: 'مد درخشنده زیست‌تاب',
    allowedBiomes: ['ocean'],
    severity: 'beneficial',
    farmingMultiplier: 1.08,
    fishingMultiplier: 1.3,
    moraleDelta: 6,
    awakeningMultiplier: 1.32,
    moistureDelta: 8,
  },

  // Polar
  crisp_frost: {
    id: 'crisp_frost',
    nameFa: 'یخبندان آرام و شفاف',
    allowedBiomes: ['polar'],
    severity: 'neutral',
    farmingMultiplier: 0.88,
    fishingMultiplier: 1.04,
    moraleDelta: 0,
    awakeningMultiplier: 1.02,
    moistureDelta: 0,
  },
  blizzard: {
    id: 'blizzard',
    nameFa: 'کولاک سهمگین قطبی',
    allowedBiomes: ['polar'],
    severity: 'harsh',
    farmingMultiplier: 0.68,
    fishingMultiplier: 0.7,
    moraleDelta: -6,
    awakeningMultiplier: 1.08,
    moistureDelta: 6,
  },
  aurora_borealis: {
    id: 'aurora_borealis',
    nameFa: 'شفق قطبی پرنور',
    allowedBiomes: ['polar'],
    severity: 'beneficial',
    farmingMultiplier: 1.02,
    fishingMultiplier: 1.12,
    moraleDelta: 6,
    awakeningMultiplier: 1.38,
    moistureDelta: 2,
  },
  glacial_thaw: {
    id: 'glacial_thaw',
    nameFa: 'ذوب ملایم یخچالی',
    allowedBiomes: ['polar'],
    severity: 'beneficial',
    farmingMultiplier: 1.15,
    fishingMultiplier: 1.18,
    moraleDelta: 3,
    awakeningMultiplier: 1.1,
    moistureDelta: 14,
  },

  // Volcanic
  ember_haze: {
    id: 'ember_haze',
    nameFa: 'مه اخگر و گوگرد',
    allowedBiomes: ['volcanic'],
    severity: 'neutral',
    farmingMultiplier: 0.9,
    fishingMultiplier: 0.85,
    moraleDelta: -1,
    awakeningMultiplier: 1.18,
    moistureDelta: -6,
  },
  ashfall: {
    id: 'ashfall',
    nameFa: 'بارش خاکستر آتشفشانی',
    allowedBiomes: ['volcanic'],
    severity: 'harsh',
    farmingMultiplier: 0.74,
    fishingMultiplier: 0.78,
    moraleDelta: -5,
    awakeningMultiplier: 1.26,
    moistureDelta: -12,
  },
  heatwave: {
    id: 'heatwave',
    nameFa: 'موج گرمای سوزان',
    allowedBiomes: ['volcanic', 'desert'],
    severity: 'harsh',
    farmingMultiplier: 0.7,
    fishingMultiplier: 0.76,
    moraleDelta: -5,
    awakeningMultiplier: 1.1,
    moistureDelta: -20,
  },
  magma_tremor: {
    id: 'magma_tremor',
    nameFa: 'لرزش رگه‌های ماگما',
    allowedBiomes: ['volcanic'],
    severity: 'harsh',
    farmingMultiplier: 0.82,
    fishingMultiplier: 0.8,
    moraleDelta: -4,
    awakeningMultiplier: 1.36,
    moistureDelta: -10,
  },

  // Desert
  arid_sun: {
    id: 'arid_sun',
    nameFa: 'آفتاب خشک کویری',
    allowedBiomes: ['desert'],
    severity: 'neutral',
    farmingMultiplier: 0.92,
    fishingMultiplier: 0.86,
    moraleDelta: 0,
    awakeningMultiplier: 1.0,
    moistureDelta: -8,
  },
  sandstorm: {
    id: 'sandstorm',
    nameFa: 'طوفان شن سهمگین',
    allowedBiomes: ['desert'],
    severity: 'harsh',
    farmingMultiplier: 0.68,
    fishingMultiplier: 0.75,
    moraleDelta: -6,
    awakeningMultiplier: 1.14,
    moistureDelta: -16,
  },
  oasis_breeze: {
    id: 'oasis_breeze',
    nameFa: 'نسیم خنک واحه',
    allowedBiomes: ['desert'],
    severity: 'beneficial',
    farmingMultiplier: 1.18,
    fishingMultiplier: 1.04,
    moraleDelta: 5,
    awakeningMultiplier: 1.08,
    moistureDelta: 12,
  },

  // Mountain
  alpine_wind: {
    id: 'alpine_wind',
    nameFa: 'باد خنک کوهستان',
    allowedBiomes: ['mountain'],
    severity: 'neutral',
    farmingMultiplier: 0.96,
    fishingMultiplier: 1.0,
    moraleDelta: 1,
    awakeningMultiplier: 1.08,
    moistureDelta: 2,
  },
  snow_squall: {
    id: 'snow_squall',
    nameFa: 'بوران قله‌های برفی',
    allowedBiomes: ['mountain'],
    severity: 'harsh',
    farmingMultiplier: 0.74,
    fishingMultiplier: 0.84,
    moraleDelta: -4,
    awakeningMultiplier: 1.12,
    moistureDelta: 8,
  },
  lightning_front: {
    id: 'lightning_front',
    nameFa: 'جبهه آذرخش قله‌ها',
    allowedBiomes: ['mountain'],
    severity: 'neutral',
    farmingMultiplier: 0.92,
    fishingMultiplier: 0.9,
    moraleDelta: -1,
    awakeningMultiplier: 1.32,
    moistureDelta: 10,
  },

  // Exotic
  aether_calm: {
    id: 'aether_calm',
    nameFa: 'آرامش اثیری',
    allowedBiomes: ['exotic'],
    severity: 'beneficial',
    farmingMultiplier: 1.1,
    fishingMultiplier: 1.1,
    moraleDelta: 4,
    awakeningMultiplier: 1.24,
    moistureDelta: 4,
  },
  mana_storm: {
    id: 'mana_storm',
    nameFa: 'طوفان مانای کیهانی',
    allowedBiomes: ['exotic'],
    severity: 'neutral',
    farmingMultiplier: 0.94,
    fishingMultiplier: 0.92,
    moraleDelta: 1,
    awakeningMultiplier: 1.55,
    moistureDelta: 6,
  },
  dimensional_aurora: {
    id: 'dimensional_aurora',
    nameFa: 'شفق ابعادی درخشان',
    allowedBiomes: ['exotic'],
    severity: 'beneficial',
    farmingMultiplier: 1.16,
    fishingMultiplier: 1.14,
    moraleDelta: 6,
    awakeningMultiplier: 1.48,
    moistureDelta: 4,
  },
  acid_rain: {
    id: 'acid_rain',
    nameFa: 'باران اسیدی خورنده',
    allowedBiomes: ['exotic'],
    severity: 'harsh',
    farmingMultiplier: 0.68,
    fishingMultiplier: 0.66,
    moraleDelta: -6,
    awakeningMultiplier: 1.22,
    moistureDelta: -8,
  },
};

export const BIOME_ALLOWED_WEATHER: Record<CoreBiomeId, readonly BiomeWeatherEventId[]> = {
  temperate: ['clear_skies', 'gentle_rain', 'drought', 'thunderstorm'],
  forest: ['canopy_mist', 'gentle_rain', 'pollen_bloom', 'wildfire_smoke'],
  ocean: ['calm_seas', 'monsoon_squall', 'tidal_surge', 'bioluminescent_tide'],
  polar: ['crisp_frost', 'blizzard', 'aurora_borealis', 'glacial_thaw'],
  volcanic: ['ember_haze', 'ashfall', 'heatwave', 'magma_tremor'],
  desert: ['arid_sun', 'sandstorm', 'oasis_breeze', 'heatwave'],
  mountain: ['clear_skies', 'alpine_wind', 'snow_squall', 'lightning_front'],
  exotic: ['aether_calm', 'mana_storm', 'dimensional_aurora', 'acid_rain'],
};

const BIOME_BASE_WEATHER_WEIGHTS: Record<
  CoreBiomeId,
  Partial<Record<BiomeWeatherEventId, number>>
> = {
  temperate: {
    clear_skies: 0.36,
    gentle_rain: 0.32,
    thunderstorm: 0.17,
    drought: 0.15,
  },
  forest: {
    canopy_mist: 0.34,
    gentle_rain: 0.32,
    pollen_bloom: 0.22,
    wildfire_smoke: 0.12,
  },
  ocean: {
    calm_seas: 0.35,
    tidal_surge: 0.24,
    monsoon_squall: 0.23,
    bioluminescent_tide: 0.18,
  },
  polar: {
    crisp_frost: 0.34,
    blizzard: 0.28,
    aurora_borealis: 0.22,
    glacial_thaw: 0.16,
  },
  volcanic: {
    ember_haze: 0.32,
    ashfall: 0.28,
    heatwave: 0.24,
    magma_tremor: 0.16,
  },
  desert: {
    arid_sun: 0.38,
    sandstorm: 0.26,
    heatwave: 0.2,
    oasis_breeze: 0.16,
  },
  mountain: {
    alpine_wind: 0.34,
    clear_skies: 0.26,
    snow_squall: 0.22,
    lightning_front: 0.18,
  },
  exotic: {
    aether_calm: 0.38,
    mana_storm: 0.34,
    dimensional_aurora: 0.28,
  },
};

const ACID_EXOTIC_WEATHER_WEIGHTS: Partial<Record<BiomeWeatherEventId, number>> = {
  acid_rain: 0.42,
  mana_storm: 0.28,
  aether_calm: 0.18,
  dimensional_aurora: 0.12,
};

// ============================================================================
// Planet Environment Profiles (8 Biomes + 100 Seeds + 14 Legacy + Worlds)
// ============================================================================

interface BiomeBlueprint {
  dominantBiome: CoreBiomeId;
  biomeMix: Partial<Record<CoreBiomeId, number>>;
  baseTemperatureC: number;
  surfaceLiquid: SurfaceLiquidType;
  defaultGroundwater: number;
}

const CORE_BIOME_BLUEPRINTS: Record<CoreBiomeId, BiomeBlueprint> = {
  temperate: {
    dominantBiome: 'temperate',
    biomeMix: { temperate: 0.46, forest: 0.22, ocean: 0.18, mountain: 0.14 },
    baseTemperatureC: 18,
    surfaceLiquid: 'water',
    defaultGroundwater: 66,
  },
  forest: {
    dominantBiome: 'forest',
    biomeMix: { forest: 0.52, temperate: 0.24, ocean: 0.14, mountain: 0.1 },
    baseTemperatureC: 20,
    surfaceLiquid: 'water',
    defaultGroundwater: 76,
  },
  ocean: {
    dominantBiome: 'ocean',
    biomeMix: { ocean: 0.68, temperate: 0.16, forest: 0.1, polar: 0.06 },
    baseTemperatureC: 16,
    surfaceLiquid: 'water',
    defaultGroundwater: 88,
  },
  polar: {
    dominantBiome: 'polar',
    biomeMix: { polar: 0.62, mountain: 0.22, ocean: 0.16 },
    baseTemperatureC: -24,
    surfaceLiquid: 'ice',
    defaultGroundwater: 44,
  },
  volcanic: {
    dominantBiome: 'volcanic',
    biomeMix: { volcanic: 0.66, mountain: 0.22, desert: 0.12 },
    baseTemperatureC: 84,
    surfaceLiquid: 'lava',
    defaultGroundwater: 14,
  },
  desert: {
    dominantBiome: 'desert',
    biomeMix: { desert: 0.64, mountain: 0.2, temperate: 0.16 },
    baseTemperatureC: 39,
    surfaceLiquid: 'none',
    defaultGroundwater: 24,
  },
  mountain: {
    dominantBiome: 'mountain',
    biomeMix: { mountain: 0.54, temperate: 0.2, polar: 0.16, forest: 0.1 },
    baseTemperatureC: 6,
    surfaceLiquid: 'water',
    defaultGroundwater: 54,
  },
  exotic: {
    dominantBiome: 'exotic',
    biomeMix: { exotic: 0.58, mountain: 0.16, ocean: 0.14, forest: 0.12 },
    baseTemperatureC: 14,
    surfaceLiquid: 'water',
    defaultGroundwater: 56,
  },
};

const LEGACY_SEED_BIOME_MAP: Record<LegacySeedId, CoreBiomeId> = {
  magic: 'exotic',
  science: 'temperate',
  mystic: 'mountain',
  mythic: 'volcanic',
  steampunk: 'mountain',
  cyberpunk: 'exotic',
  norse: 'polar',
  egyptian: 'desert',
  cthulhu: 'ocean',
  atlantis: 'ocean',
  apocalyptic: 'volcanic',
  dreams: 'exotic',
  celestial: 'exotic',
  shadow: 'volcanic',
};

const SPECIFIC_SEED_OVERRIDES: Record<
  string,
  { biome: CoreBiomeId; surfaceLiquid?: SurfaceLiquidType; baseTemperatureC?: number }
> = {
  // Volcanic / Lava / Ash seeds
  seed_13: { biome: 'volcanic', surfaceLiquid: 'lava', baseTemperatureC: 76 },
  seed_18: { biome: 'volcanic', surfaceLiquid: 'lava', baseTemperatureC: 68 },
  seed_31: { biome: 'volcanic', surfaceLiquid: 'lava', baseTemperatureC: 112 },
  seed_77: { biome: 'volcanic', surfaceLiquid: 'lava', baseTemperatureC: 88 },
  seed_99: { biome: 'volcanic', surfaceLiquid: 'lava', baseTemperatureC: 74 },
  // Polar / Ice seeds
  seed_21: { biome: 'polar', surfaceLiquid: 'ice', baseTemperatureC: -18 },
  seed_25: { biome: 'polar', surfaceLiquid: 'ice', baseTemperatureC: -22 },
  seed_79: { biome: 'polar', surfaceLiquid: 'ice', baseTemperatureC: -28 },
  seed_92: { biome: 'polar', surfaceLiquid: 'ice', baseTemperatureC: -42 },
  // Ocean / Aquatic seeds
  seed_27: { biome: 'ocean', surfaceLiquid: 'water', baseTemperatureC: 17 },
  seed_32: { biome: 'ocean', surfaceLiquid: 'water', baseTemperatureC: 11 },
  seed_48: { biome: 'ocean', surfaceLiquid: 'water', baseTemperatureC: 18 },
  seed_72: { biome: 'ocean', surfaceLiquid: 'water', baseTemperatureC: 22 },
  seed_80: { biome: 'ocean', surfaceLiquid: 'water', baseTemperatureC: 19 },
  seed_88: { biome: 'ocean', surfaceLiquid: 'water', baseTemperatureC: 18 },
  // Forest / Lush seeds
  seed_11: { biome: 'forest', surfaceLiquid: 'water', baseTemperatureC: 21 },
  seed_14: { biome: 'forest', surfaceLiquid: 'water', baseTemperatureC: 19 },
  seed_30: { biome: 'forest', surfaceLiquid: 'water', baseTemperatureC: 25 },
  seed_38: { biome: 'forest', surfaceLiquid: 'water', baseTemperatureC: 14 },
  seed_47: { biome: 'forest', surfaceLiquid: 'water', baseTemperatureC: 22 },
  seed_71: { biome: 'forest', surfaceLiquid: 'water', baseTemperatureC: 17 },
  seed_74: { biome: 'forest', surfaceLiquid: 'water', baseTemperatureC: 18 },
  // Desert / Arid seeds
  seed_24: { biome: 'desert', surfaceLiquid: 'none', baseTemperatureC: 41 },
  seed_28: { biome: 'desert', surfaceLiquid: 'none', baseTemperatureC: 37 },
  seed_75: { biome: 'desert', surfaceLiquid: 'none', baseTemperatureC: 38 },
  seed_82: { biome: 'desert', surfaceLiquid: 'none', baseTemperatureC: 34 },
  seed_87: { biome: 'desert', surfaceLiquid: 'none', baseTemperatureC: 40 },
  seed_91: { biome: 'desert', surfaceLiquid: 'none', baseTemperatureC: 44 },
  seed_96: { biome: 'desert', surfaceLiquid: 'none', baseTemperatureC: 42 },
  // Mountain / Alpine seeds
  seed_22: { biome: 'mountain', surfaceLiquid: 'water', baseTemperatureC: 8 },
  seed_29: { biome: 'mountain', surfaceLiquid: 'water', baseTemperatureC: 7 },
  seed_76: { biome: 'mountain', surfaceLiquid: 'water', baseTemperatureC: 4 },
  seed_86: { biome: 'mountain', surfaceLiquid: 'water', baseTemperatureC: 5 },
  seed_89: { biome: 'mountain', surfaceLiquid: 'water', baseTemperatureC: 9 },
  // Temperate seeds
  seed_1: { biome: 'temperate', surfaceLiquid: 'water', baseTemperatureC: 18 },
  seed_16: { biome: 'temperate', surfaceLiquid: 'water', baseTemperatureC: 17 },
  seed_23: { biome: 'temperate', surfaceLiquid: 'water', baseTemperatureC: 19 },
  seed_41: { biome: 'temperate', surfaceLiquid: 'water', baseTemperatureC: 21 },
  seed_43: { biome: 'temperate', surfaceLiquid: 'water', baseTemperatureC: 20 },
  seed_81: { biome: 'temperate', surfaceLiquid: 'water', baseTemperatureC: 22 },
  seed_83: { biome: 'temperate', surfaceLiquid: 'water', baseTemperatureC: 16 },
  seed_84: { biome: 'temperate', surfaceLiquid: 'water', baseTemperatureC: 20 },
  seed_85: { biome: 'temperate', surfaceLiquid: 'water', baseTemperatureC: 21 },
  seed_90: { biome: 'temperate', surfaceLiquid: 'water', baseTemperatureC: 15 },
  // Acid / Exotic special seeds
  seed_95: { biome: 'exotic', surfaceLiquid: 'acid', baseTemperatureC: 48 },
  // Standalone solar/galaxy planets & continents
  home: { biome: 'temperate', surfaceLiquid: 'water', baseTemperatureC: 18 },
  home_planet: { biome: 'temperate', surfaceLiquid: 'water', baseTemperatureC: 18 },
  moon: { biome: 'desert', surfaceLiquid: 'none', baseTemperatureC: -20 },
  mars: { biome: 'desert', surfaceLiquid: 'none', baseTemperatureC: -48 },
  venus: { biome: 'exotic', surfaceLiquid: 'acid', baseTemperatureC: 92 },
  alpha_centauri: { biome: 'exotic', surfaceLiquid: 'water', baseTemperatureC: 26 },
  kepler_unknown: { biome: 'ocean', surfaceLiquid: 'water', baseTemperatureC: 12 },
  galactic_core: { biome: 'exotic', surfaceLiquid: 'lava', baseTemperatureC: 65 },
  continent_1: { biome: 'temperate', surfaceLiquid: 'water', baseTemperatureC: 21 },
  continent_2: { biome: 'mountain', surfaceLiquid: 'water', baseTemperatureC: 7 },
  continent_3: { biome: 'ocean', surfaceLiquid: 'water', baseTemperatureC: 18 },
  continent_4: { biome: 'polar', surfaceLiquid: 'ice', baseTemperatureC: -26 },
  continent_5: { biome: 'volcanic', surfaceLiquid: 'lava', baseTemperatureC: 86 },
};

function extractPlanetLookupKey(input: PlanetEnvironmentInput): string {
  if (typeof input === 'string') {
    return input.trim().toLowerCase();
  }
  if (input && typeof input === 'object') {
    const candidates = [input.biome, input.planetType, input.seedId, input.id];
    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.trim().length > 0) {
        return candidate.trim().toLowerCase();
      }
    }
  }
  return 'temperate';
}

/**
 * Deterministically maps any planet type, biome alias, standalone world ID,
 * legacy seed ID, or `seed_1..seed_100` ID into a complete `PlanetEnvironmentProfile`.
 */
export function derivePlanetEnvironmentProfile(
  planetTypeOrSeed?: PlanetEnvironmentInput,
): PlanetEnvironmentProfile {
  const sourceKey = extractPlanetLookupKey(planetTypeOrSeed);

  let dominantBiome: CoreBiomeId = 'temperate';
  let liquidOverride: SurfaceLiquidType | undefined;
  let tempOverride: number | undefined;

  const directBiome = normalizeCoreBiomeId(sourceKey);
  if (directBiome) {
    dominantBiome = directBiome;
    if (sourceKey === 'acid' || sourceKey === 'toxic') {
      liquidOverride = 'acid';
      tempOverride = 46;
    }
  } else if (Object.prototype.hasOwnProperty.call(SPECIFIC_SEED_OVERRIDES, sourceKey)) {
    const spec = SPECIFIC_SEED_OVERRIDES[sourceKey];
    dominantBiome = spec.biome;
    liquidOverride = spec.surfaceLiquid;
    tempOverride = spec.baseTemperatureC;
  } else if (Object.prototype.hasOwnProperty.call(LEGACY_SEED_BIOME_MAP, sourceKey)) {
    dominantBiome = LEGACY_SEED_BIOME_MAP[sourceKey as LegacySeedId];
  } else if (/^seed_([1-9]|[1-9]\d|100)$/.test(sourceKey)) {
    const archetype = toArchetypeSeedId(sourceKey as SeedId);
    dominantBiome = LEGACY_SEED_BIOME_MAP[archetype] ?? 'temperate';
  } else if (sourceKey.includes('volcan') || sourceKey.includes('lava') || sourceKey.includes('magma')) {
    dominantBiome = 'volcanic';
  } else if (sourceKey.includes('polar') || sourceKey.includes('ice') || sourceKey.includes('snow') || sourceKey.includes('frost')) {
    dominantBiome = 'polar';
  } else if (sourceKey.includes('ocean') || sourceKey.includes('sea') || sourceKey.includes('aqua')) {
    dominantBiome = 'ocean';
  } else if (sourceKey.includes('desert') || sourceKey.includes('arid') || sourceKey.includes('sand')) {
    dominantBiome = 'desert';
  } else if (sourceKey.includes('forest') || sourceKey.includes('jungle')) {
    dominantBiome = 'forest';
  } else if (sourceKey.includes('mountain') || sourceKey.includes('alpine')) {
    dominantBiome = 'mountain';
  } else if (sourceKey.includes('acid') || sourceKey.includes('toxic')) {
    dominantBiome = 'exotic';
    liquidOverride = 'acid';
    tempOverride = 46;
  } else if (sourceKey.includes('exotic') || sourceKey.includes('void') || sourceKey.includes('mana')) {
    dominantBiome = 'exotic';
  }

  const blueprint = CORE_BIOME_BLUEPRINTS[dominantBiome];
  const surfaceLiquid = liquidOverride ?? blueprint.surfaceLiquid;
  const baseTemperatureC = tempOverride ?? blueprint.baseTemperatureC;
  const weatherWeights =
    dominantBiome === 'exotic' && surfaceLiquid === 'acid'
      ? { ...ACID_EXOTIC_WEATHER_WEIGHTS }
      : { ...BIOME_BASE_WEATHER_WEIGHTS[dominantBiome] };

  let defaultGroundwater = blueprint.defaultGroundwater;
  if (surfaceLiquid === 'lava') defaultGroundwater = Math.min(defaultGroundwater, 14);
  else if (surfaceLiquid === 'none') defaultGroundwater = Math.min(defaultGroundwater, 24);
  else if (surfaceLiquid === 'acid') defaultGroundwater = Math.min(defaultGroundwater, 26);

  return {
    sourceId: sourceKey || 'temperate',
    dominantBiome,
    dominantBiomeLabelFa: CORE_BIOME_LABELS_FA[dominantBiome],
    biomeMix: normalizeBiomeMix(blueprint.biomeMix),
    baseTemperatureC,
    surfaceLiquid,
    surfaceLiquidLabelFa: SURFACE_LIQUID_LABELS_FA[surfaceLiquid],
    weatherWeights,
    defaultGroundwater,
  };
}

// ============================================================================
// Strict Ecological Coupling & Wildlife Traits (TK-30, TK-31, TK-33)
// ============================================================================

/**
 * Representative ecological species profiles spanning all 8 Core Biomes,
 * all 4 diets (`herbivore`, `carnivore`, `omnivore`, `scavenger`), and all 5
 * locomotion/survival traits (`swimmer`, `aquatic`, `amphibious`, `water_averse`,
 * `lava_resistant`). Compatible with existing IDs in `src/data/wildlifeSpecies.ts`
 * and scalable to 100+ species via `buildFullEcologicalSpeciesCatalog`.
 */
export const ECOLOGICAL_SPECIES_PROFILES: readonly EcologicalSpeciesProfile[] = [
  // Temperate (5)
  {
    id: 'wool_sheep',
    nameFa: 'گوسفند پشمالو',
    allowedBiomes: ['temperate'],
    diet: 'herbivore',
    locomotion: 'water_averse',
    awakeningChance: 0.04,
    isDomestic: true,
    legacyWildlifeId: 'wool_sheep',
  },
  {
    id: 'dairy_cow',
    nameFa: 'گاو شیری',
    allowedBiomes: ['temperate'],
    diet: 'herbivore',
    locomotion: 'water_averse',
    awakeningChance: 0.05,
    isDomestic: true,
    legacyWildlifeId: 'dairy_cow',
  },
  {
    id: 'arabian_horse',
    nameFa: 'اسب اصیل',
    allowedBiomes: ['temperate'],
    diet: 'herbivore',
    locomotion: 'water_averse',
    awakeningChance: 0.08,
    isDomestic: true,
    legacyWildlifeId: 'arabian_horse',
  },
  {
    id: 'savanna_lion',
    nameFa: 'شیر دشت',
    allowedBiomes: ['temperate'],
    diet: 'carnivore',
    locomotion: 'water_averse',
    awakeningChance: 0.14,
    legacyWildlifeId: 'savanna_lion',
  },
  {
    id: 'river_crocodile',
    nameFa: 'تمساح رودخانه',
    allowedBiomes: ['temperate', 'forest'],
    diet: 'carnivore',
    locomotion: 'amphibious',
    awakeningChance: 0.12,
    legacyWildlifeId: 'river_crocodile',
  },

  // Forest (5)
  {
    id: 'gray_wolf',
    nameFa: 'گرگ خاکستری',
    allowedBiomes: ['forest', 'mountain'],
    diet: 'carnivore',
    locomotion: 'water_averse',
    awakeningChance: 0.14,
    legacyWildlifeId: 'gray_wolf',
  },
  {
    id: 'brown_bear',
    nameFa: 'خرس قهوه‌ای',
    allowedBiomes: ['forest', 'mountain'],
    diet: 'omnivore',
    locomotion: 'swimmer',
    awakeningChance: 0.15,
    legacyWildlifeId: 'brown_bear',
  },
  {
    id: 'maned_stag',
    nameFa: 'گوزن یالدار',
    allowedBiomes: ['forest', 'temperate'],
    diet: 'herbivore',
    locomotion: 'water_averse',
    awakeningChance: 0.11,
    legacyWildlifeId: 'maned_stag',
  },
  {
    id: 'black_raven',
    nameFa: 'کلاغ سیاه',
    allowedBiomes: ['forest', 'mountain', 'temperate'],
    diet: 'scavenger',
    locomotion: 'water_averse',
    awakeningChance: 0.12,
    legacyWildlifeId: 'black_raven',
  },
  {
    id: 'golden_koi',
    nameFa: 'ماهی کوی طلایی',
    allowedBiomes: ['forest', 'temperate'],
    diet: 'omnivore',
    locomotion: 'aquatic',
    awakeningChance: 0.1,
    isDomestic: true,
    legacyWildlifeId: 'golden_koi',
  },

  // Ocean (5)
  {
    id: 'blue_whale',
    nameFa: 'نهنگ آبی',
    allowedBiomes: ['ocean'],
    diet: 'herbivore',
    locomotion: 'aquatic',
    awakeningChance: 0.2,
    legacyWildlifeId: 'blue_whale',
  },
  {
    id: 'great_white_shark',
    nameFa: 'کوسه سفید بزرگ',
    allowedBiomes: ['ocean'],
    diet: 'carnivore',
    locomotion: 'aquatic',
    awakeningChance: 0.18,
    legacyWildlifeId: 'great_white_shark',
  },
  {
    id: 'sea_turtle',
    nameFa: 'لاک‌پشت دریایی سبز',
    allowedBiomes: ['ocean'],
    diet: 'herbivore',
    locomotion: 'amphibious',
    awakeningChance: 0.12,
    legacyWildlifeId: 'sea_turtle',
  },
  {
    id: 'bottlenose_dolphin',
    nameFa: 'دلفین پوزه‌بطری',
    allowedBiomes: ['ocean'],
    diet: 'carnivore',
    locomotion: 'aquatic',
    awakeningChance: 0.22,
    isDomestic: true,
    legacyWildlifeId: 'bottlenose_dolphin',
  },
  {
    id: 'sea_gull',
    nameFa: 'مرغ دریایی',
    allowedBiomes: ['ocean'],
    diet: 'scavenger',
    locomotion: 'swimmer',
    awakeningChance: 0.06,
    legacyWildlifeId: 'sea_gull',
  },

  // Polar (5)
  {
    id: 'polar_bear',
    nameFa: 'خرس قطبی',
    allowedBiomes: ['polar'],
    diet: 'carnivore',
    locomotion: 'swimmer',
    awakeningChance: 0.18,
    legacyWildlifeId: 'polar_bear',
  },
  {
    id: 'emperor_penguin',
    nameFa: 'پنگوئن امپراتور',
    allowedBiomes: ['polar'],
    diet: 'carnivore',
    locomotion: 'amphibious',
    awakeningChance: 0.09,
    legacyWildlifeId: 'emperor_penguin',
  },
  {
    id: 'snow_yak',
    nameFa: 'یاک برفی',
    allowedBiomes: ['polar', 'mountain'],
    diet: 'herbivore',
    locomotion: 'water_averse',
    awakeningChance: 0.08,
    isDomestic: true,
    legacyWildlifeId: 'snow_yak',
  },
  {
    id: 'arctic_fox',
    nameFa: 'روباه برفی',
    allowedBiomes: ['polar'],
    diet: 'scavenger',
    locomotion: 'water_averse',
    awakeningChance: 0.1,
    legacyWildlifeId: 'arctic_fox',
  },
  {
    id: 'narwhal',
    nameFa: 'نهنگ تک‌شاخ قطبی',
    allowedBiomes: ['polar', 'ocean'],
    diet: 'carnivore',
    locomotion: 'aquatic',
    awakeningChance: 0.19,
    legacyWildlifeId: 'narwhal',
  },

  // Volcanic (5 — strictly lava_resistant)
  {
    id: 'magma_salamander',
    nameFa: 'سمندر آتشفشانی',
    allowedBiomes: ['volcanic'],
    diet: 'omnivore',
    locomotion: 'lava_resistant',
    awakeningChance: 0.22,
    legacyWildlifeId: 'magma_salamander',
  },
  {
    id: 'lava_hound',
    nameFa: 'سگ‌سان گدازه‌ای',
    allowedBiomes: ['volcanic'],
    diet: 'carnivore',
    locomotion: 'lava_resistant',
    awakeningChance: 0.2,
    legacyWildlifeId: 'lava_hound',
  },
  {
    id: 'basalt_tortoise',
    nameFa: 'لاک‌پشت بازالتی',
    allowedBiomes: ['volcanic'],
    diet: 'herbivore',
    locomotion: 'lava_resistant',
    awakeningChance: 0.16,
    legacyWildlifeId: 'basalt_tortoise',
  },
  {
    id: 'obsidian_beetle',
    nameFa: 'سوسک آبسیدین',
    allowedBiomes: ['volcanic'],
    diet: 'scavenger',
    locomotion: 'lava_resistant',
    awakeningChance: 0.12,
    legacyWildlifeId: 'obsidian_beetle',
  },
  {
    id: 'phoenix',
    nameFa: 'ققنوس',
    allowedBiomes: ['volcanic', 'exotic'],
    diet: 'omnivore',
    locomotion: 'lava_resistant',
    awakeningChance: 0.42,
    legacyWildlifeId: 'phoenix',
  },

  // Desert (4)
  {
    id: 'desert_camel',
    nameFa: 'شتر کوهان‌دار',
    allowedBiomes: ['desert'],
    diet: 'herbivore',
    locomotion: 'water_averse',
    awakeningChance: 0.06,
    isDomestic: true,
    legacyWildlifeId: 'desert_camel',
  },
  {
    id: 'desert_vulture',
    nameFa: 'کرکس بیابانی',
    allowedBiomes: ['desert', 'mountain'],
    diet: 'scavenger',
    locomotion: 'water_averse',
    awakeningChance: 0.1,
    legacyWildlifeId: 'desert_vulture',
  },
  {
    id: 'desert_scorpion',
    nameFa: 'عقرب غول‌خاکی',
    allowedBiomes: ['desert'],
    diet: 'carnivore',
    locomotion: 'water_averse',
    awakeningChance: 0.11,
    legacyWildlifeId: 'desert_scorpion',
  },
  {
    id: 'persian_cheetah',
    nameFa: 'یوزپلنگ ایرانی',
    allowedBiomes: ['desert', 'temperate'],
    diet: 'carnivore',
    locomotion: 'water_averse',
    awakeningChance: 0.16,
    legacyWildlifeId: 'persian_cheetah',
  },

  // Mountain (4)
  {
    id: 'mountain_condor',
    nameFa: 'کرکس کوهستانی',
    allowedBiomes: ['mountain'],
    diet: 'scavenger',
    locomotion: 'water_averse',
    awakeningChance: 0.14,
    legacyWildlifeId: 'mountain_condor',
  },
  {
    id: 'snow_leopard',
    nameFa: 'پلنگ برفی',
    allowedBiomes: ['mountain', 'polar'],
    diet: 'carnivore',
    locomotion: 'water_averse',
    awakeningChance: 0.2,
    legacyWildlifeId: 'snow_leopard',
  },
  {
    id: 'domestic_goat',
    nameFa: 'بز کوهی اهلی',
    allowedBiomes: ['mountain', 'temperate'],
    diet: 'herbivore',
    locomotion: 'water_averse',
    awakeningChance: 0.05,
    isDomestic: true,
    legacyWildlifeId: 'domestic_goat',
  },
  {
    id: 'griffin',
    nameFa: 'گریفین',
    allowedBiomes: ['mountain', 'exotic'],
    diet: 'carnivore',
    locomotion: 'water_averse',
    awakeningChance: 0.36,
    legacyWildlifeId: 'griffin',
  },

  // Exotic (4)
  {
    id: 'aether_stag',
    nameFa: 'گوزن اثیری',
    allowedBiomes: ['exotic'],
    diet: 'herbivore',
    locomotion: 'amphibious',
    awakeningChance: 0.34,
  },
  {
    id: 'void_manta',
    nameFa: 'سفره‌ماهی خلأ',
    allowedBiomes: ['exotic'],
    diet: 'omnivore',
    locomotion: 'swimmer',
    awakeningChance: 0.38,
  },
  {
    id: 'crystal_drake',
    nameFa: 'اژدهای بلورین',
    allowedBiomes: ['exotic', 'mountain'],
    diet: 'carnivore',
    locomotion: 'lava_resistant',
    awakeningChance: 0.44,
  },
  {
    id: 'mana_scarab',
    nameFa: 'سوسک ماناخوار',
    allowedBiomes: ['exotic', 'desert'],
    diet: 'scavenger',
    locomotion: 'water_averse',
    awakeningChance: 0.25,
  },
] as const;

const ECOLOGICAL_PROFILE_BY_ID = new Map<string, EcologicalSpeciesProfile>(
  ECOLOGICAL_SPECIES_PROFILES.map((p) => [p.id, p]),
);

const WILDLIFE_BIOME_TO_CORE: Record<WildlifeBiome, CoreBiomeId> = {
  forest: 'forest',
  desert: 'desert',
  snow: 'polar',
  ocean: 'ocean',
  volcano: 'volcanic',
  grassland: 'temperate',
};

function isEcologicalSpeciesProfile(
  species: EcologicalSpeciesProfile | WildlifeSpecies,
): species is EcologicalSpeciesProfile {
  return (
    typeof (species as EcologicalSpeciesProfile).locomotion === 'string' &&
    Array.isArray((species as EcologicalSpeciesProfile).allowedBiomes) &&
    typeof (species as EcologicalSpeciesProfile).awakeningChance === 'number'
  );
}

/**
 * Deterministically adapts any legacy `WildlifeSpecies` from `src/data/wildlifeSpecies.ts`
 * into an `EcologicalSpeciesProfile`, preserving 100% of existing IDs.
 */
export function adaptWildlifeSpeciesToEcologicalProfile(
  species: WildlifeSpecies,
): EcologicalSpeciesProfile {
  const existing = ECOLOGICAL_PROFILE_BY_ID.get(species.id);
  if (existing) return existing;

  const rawBiomes: WildlifeBiome[] =
    Array.isArray(species.allowedBiomes) && species.allowedBiomes.length > 0
      ? species.allowedBiomes
      : [species.biome];
  const allowedSet = new Set<CoreBiomeId>();
  for (const b of rawBiomes) {
    const mapped = WILDLIFE_BIOME_TO_CORE[b] ?? normalizeCoreBiomeId(b);
    if (mapped) allowedSet.add(mapped);
  }
  const allowedBiomes = Array.from(allowedSet);
  const isVolcanic = allowedBiomes.includes('volcanic');

  let locomotion: EcologicalLocomotion = 'water_averse';
  if (isVolcanic) {
    locomotion = 'lava_resistant';
  } else if (species.isAmphibious) {
    locomotion = 'amphibious';
  } else if (species.habitat === 'water') {
    locomotion = 'aquatic';
  } else if (species.biome === 'ocean' || species.coastalPreferred) {
    locomotion = 'swimmer';
  }

  let diet: EcologicalDiet = species.diet;
  if (
    species.id.includes('vulture') ||
    species.id.includes('condor') ||
    species.id.includes('raven') ||
    species.id.includes('crab')
  ) {
    diet = 'scavenger';
  }

  const baseAwakening = isVolcanic
    ? 0.22
    : species.isDomestic
      ? 0.06
      : species.scale >= 1.4
        ? 0.18
        : 0.11;

  return {
    id: species.id,
    nameFa: species.name,
    allowedBiomes: allowedBiomes.length > 0 ? allowedBiomes : ['temperate'],
    diet,
    locomotion,
    awakeningChance: roundToThree(clamp(baseAwakening, 0.01, 1, 0.1)),
    isDomestic: species.isDomestic,
    legacyWildlifeId: species.id,
  };
}

/**
 * Returns the unified ecological species catalog combining representative 8-biome
 * profiles with all 80+ legacy `WILDLIFE_SPECIES` (scalable cleanly to 100+ species).
 */
export function buildFullEcologicalSpeciesCatalog(): EcologicalSpeciesProfile[] {
  const seen = new Set<string>();
  const catalog: EcologicalSpeciesProfile[] = [];

  for (const profile of ECOLOGICAL_SPECIES_PROFILES) {
    seen.add(profile.id);
    catalog.push(profile);
  }
  for (const legacy of WILDLIFE_SPECIES) {
    if (seen.has(legacy.id)) continue;
    seen.add(legacy.id);
    catalog.push(adaptWildlifeSpeciesToEcologicalProfile(legacy));
  }

  return catalog;
}

/**
 * Strict Ecological Filter (TK-30, TK-31, TK-33):
 * Guarantees that incompatible fauna (e.g., temperate sheep/cows on volcanic lava,
 * water-averse land animals on pure ocean biomes, or aquatic fish on arid deserts)
 * can NEVER pass ecological validation for a mismatched biome.
 */
export function isSpeciesCompatibleWithBiome(
  species: EcologicalSpeciesProfile | WildlifeSpecies | null | undefined,
  biomeId: CoreBiomeId | string | null | undefined,
  surfaceLiquid?: SurfaceLiquidType,
): boolean {
  if (!species) return false;
  const normalizedBiome = normalizeCoreBiomeId(biomeId);
  if (!normalizedBiome) return false;

  const profile = isEcologicalSpeciesProfile(species)
    ? species
    : adaptWildlifeSpeciesToEcologicalProfile(species);

  if (!Array.isArray(profile.allowedBiomes) || profile.allowedBiomes.length === 0) {
    return false;
  }
  if (!profile.allowedBiomes.includes(normalizedBiome)) {
    return false;
  }

  // Hard physical coupling constraints
  if (normalizedBiome === 'volcanic' || surfaceLiquid === 'lava') {
    if (profile.locomotion !== 'lava_resistant') {
      return false;
    }
  }

  if (normalizedBiome === 'ocean') {
    if (profile.locomotion === 'water_averse') {
      return false;
    }
  }

  if (
    normalizedBiome === 'desert' ||
    surfaceLiquid === 'none' ||
    surfaceLiquid === 'acid'
  ) {
    if (profile.locomotion === 'aquatic') {
      return false;
    }
  }

  return true;
}

/**
 * Filters a species list strictly to fauna ecologically valid for `biomeId`.
 * Defaults to `ECOLOGICAL_SPECIES_PROFILES` when `speciesList` is omitted.
 */
export function filterCompatibleSpecies<
  T extends EcologicalSpeciesProfile | WildlifeSpecies = EcologicalSpeciesProfile,
>(
  biomeId: CoreBiomeId | string,
  speciesList?: readonly T[],
  surfaceLiquid?: SurfaceLiquidType,
): T[] {
  const source = (speciesList ?? ECOLOGICAL_SPECIES_PROFILES) as readonly T[];
  return source.filter((species) =>
    isSpeciesCompatibleWithBiome(species, biomeId, surfaceLiquid),
  );
}

// ============================================================================
// Biome-Specific Dynamic Weather Resolver (TK-32)
// ============================================================================

/**
 * Deterministically selects a biome-valid weather event for a planet profile
 * and seed/year, returning bounded gameplay modifiers (`farmingMultiplier`,
 * `fishingMultiplier`, `moraleDelta`, `awakeningMultiplier`, `nameFa`).
 */
export function resolveBiomeWeather(
  profileOrBiome: PlanetEnvironmentProfile | CoreBiomeId | string,
  seedOrYear: number | string = 1,
): BiomeWeatherResolution {
  const profile =
    typeof profileOrBiome === 'string'
      ? derivePlanetEnvironmentProfile(profileOrBiome)
      : profileOrBiome ?? derivePlanetEnvironmentProfile('temperate');

  const biome = profile.dominantBiome;
  const allowedIds = BIOME_ALLOWED_WEATHER[biome];

  // Collect strictly biome-valid weighted candidates
  const candidates: Array<{ id: BiomeWeatherEventId; weight: number }> = [];
  let totalWeight = 0;

  for (const weatherId of allowedIds) {
    // Acid rain only appears on acid-liquid exotic planets
    if (weatherId === 'acid_rain' && profile.surfaceLiquid !== 'acid') {
      continue;
    }
    const rawWeight = profile.weatherWeights?.[weatherId];
    const fallbackWeight = BIOME_BASE_WEATHER_WEIGHTS[biome]?.[weatherId] ?? 0.25;
    const weight =
      typeof rawWeight === 'number' && Number.isFinite(rawWeight) && rawWeight > 0
        ? rawWeight
        : fallbackWeight;
    if (weight > 0) {
      candidates.push({ id: weatherId, weight });
      totalWeight += weight;
    }
  }

  // Fallback safeguard if caller passed custom empty weights
  if (candidates.length === 0 || totalWeight <= 0) {
    const fallbackId = allowedIds[0] ?? 'clear_skies';
    candidates.push({ id: fallbackId, weight: 1 });
    totalWeight = 1;
  }

  const normalizedSeed =
    typeof seedOrYear === 'number'
      ? Number.isFinite(seedOrYear)
        ? Math.floor(seedOrYear)
        : 1
      : String(seedOrYear ?? '1').trim() || '1';

  const hash = deterministicHash(`${biome}|${profile.surfaceLiquid}|${normalizedSeed}`);
  const roll = (hash % 100000) / 100000;

  let chosenId = candidates[0].id;
  let cumulative = 0;
  for (const item of candidates) {
    cumulative += item.weight / totalWeight;
    if (roll < cumulative) {
      chosenId = item.id;
      break;
    }
  }

  const spec = BIOME_WEATHER_SPECS[chosenId];

  return {
    id: spec.id,
    nameFa: spec.nameFa,
    allowedBiomes: spec.allowedBiomes,
    severity: spec.severity,
    biome,
    seedOrYear: normalizedSeed,
    farmingMultiplier: roundToThree(
      clamp(
        spec.farmingMultiplier,
        ECOLOGY_ENGINE_CONFIG.minFarmingMultiplier,
        ECOLOGY_ENGINE_CONFIG.maxFarmingMultiplier,
        1,
      ),
    ),
    fishingMultiplier: roundToThree(
      clamp(
        spec.fishingMultiplier,
        ECOLOGY_ENGINE_CONFIG.minFishingMultiplier,
        ECOLOGY_ENGINE_CONFIG.maxFishingMultiplier,
        1,
      ),
    ),
    moraleDelta: Math.round(
      clamp(
        spec.moraleDelta,
        ECOLOGY_ENGINE_CONFIG.minMoraleDelta,
        ECOLOGY_ENGINE_CONFIG.maxMoraleDelta,
        0,
      ),
    ),
    awakeningMultiplier: roundToThree(
      clamp(
        spec.awakeningMultiplier,
        ECOLOGY_ENGINE_CONFIG.minAwakeningMultiplier,
        ECOLOGY_ENGINE_CONFIG.maxAwakeningMultiplier,
        1,
      ),
    ),
    moistureDelta: Math.round(
      clamp(
        spec.moistureDelta,
        ECOLOGY_ENGINE_CONFIG.minMoistureDelta,
        ECOLOGY_ENGINE_CONFIG.maxMoistureDelta,
        0,
      ),
    ),
  };
}

// ============================================================================
// Lightweight Hydrology Engine (TK-34)
// ============================================================================

const LIQUID_MOISTURE_FACTOR: Record<SurfaceLiquidType, number> = {
  water: 1.0,
  ice: 0.65,
  none: 0.45,
  acid: 0.35,
  lava: 0.2,
};

/**
 * Evaluates lightweight planetary hydrology (`groundwater`, `wellsCount`,
 * `canalsCount`, `riverDiverted`), returning bounded `soilMoisture` (0–100),
 * `farmingWaterBonus`, `depletionRisk` (0–1), and `downstreamWaterTension` (0–1).
 */
export function evaluateHydrologyState(params?: HydrologyInput | null): HydrologyState {
  const groundwater = Math.round(
    clamp(params?.groundwater ?? ECOLOGY_ENGINE_CONFIG.defaultGroundwater, 0, 100, ECOLOGY_ENGINE_CONFIG.defaultGroundwater),
  );
  const wellsCount = toNonNegativeInt(params?.wellsCount, 0);
  const canalsCount = toNonNegativeInt(params?.canalsCount, 0);
  const riverDiverted = Boolean(params?.riverDiverted);
  const surfaceLiquid: SurfaceLiquidType =
    params?.surfaceLiquid && params.surfaceLiquid in LIQUID_MOISTURE_FACTOR
      ? params.surfaceLiquid
      : 'water';
  const weatherMoistureDelta = clamp(
    params?.weatherMoistureDelta ?? 0,
    ECOLOGY_ENGINE_CONFIG.minMoistureDelta,
    ECOLOGY_ENGINE_CONFIG.maxMoistureDelta,
    0,
  );

  const liquidFactor = LIQUID_MOISTURE_FACTOR[surfaceLiquid];

  // Sustainable wells scale with aquifer capacity; over-pumping raises depletionRisk smoothly
  const sustainableWells = Math.max(1, Math.floor(groundwater / 18));
  const overdrawWells = Math.max(0, wellsCount - sustainableWells);
  const extractionPressure =
    wellsCount > 0 ? (wellsCount * 7.5) / Math.max(20, groundwater) : 0;
  const lowAquiferBaseline = groundwater < 20 ? (20 - groundwater) / 80 : 0;
  const rawDepletionRisk =
    wellsCount > 0
      ? extractionPressure * 0.45 + overdrawWells * 0.14 + lowAquiferBaseline * 0.5
      : lowAquiferBaseline;
  const depletionRisk = roundToThree(clamp(rawDepletionRisk, 0, 1, 0));

  const effectiveGroundwater = Math.round(
    clamp(groundwater - wellsCount * 3.5 + weatherMoistureDelta * 0.35, 0, 100, groundwater),
  );

  // Soil moisture rises with groundwater, wells, canals, and optional river diversion
  const baseMoisture =
    groundwater * 0.55 * liquidFactor + (surfaceLiquid === 'water' ? 12 : 0);
  const wellMoistureBoost = Math.min(28, wellsCount * 5.5) * (1 - depletionRisk * 0.45);
  const canalEfficiency = surfaceLiquid === 'lava' ? 0.35 : 1.0;
  const canalMoistureBoost = Math.min(34, canalsCount * 7.5) * canalEfficiency;
  const riverDiversionBoost = riverDiverted ? 10 : 0;

  const soilMoisture = Math.round(
    clamp(
      baseMoisture +
        wellMoistureBoost +
        canalMoistureBoost +
        riverDiversionBoost +
        weatherMoistureDelta * 0.65,
      0,
      100,
      50,
    ),
  );

  // Farming water bonus centered around soilMoisture = 50 -> 1.0
  const moistureOffset =
    soilMoisture >= 50
      ? ((soilMoisture - 50) / 50) * 0.35
      : -((50 - soilMoisture) / 50) * 0.25;
  const depletionPenalty = depletionRisk > 0.7 ? (depletionRisk - 0.7) * 0.25 : 0;
  const farmingWaterBonus = roundToThree(
    clamp(
      1 + moistureOffset - depletionPenalty,
      ECOLOGY_ENGINE_CONFIG.minFarmingWaterBonus,
      ECOLOGY_ENGINE_CONFIG.maxFarmingWaterBonus,
      1,
    ),
  );

  // River diversion creates significant downstream geopolitical/ecological tension
  const baseDiversionTension = riverDiverted
    ? 0.48 + Math.min(0.32, canalsCount * 0.06) + depletionRisk * 0.2
    : Math.min(0.24, Math.max(0, canalsCount - 3) * 0.05) +
      (depletionRisk > 0.6 ? (depletionRisk - 0.6) * 0.2 : 0);
  const downstreamWaterTension = roundToThree(clamp(baseDiversionTension, 0, 1, 0));

  let statusLabelFa = 'آب‌رسانی متعادل';
  if (downstreamWaterTension >= 0.45) {
    statusLabelFa = 'تنش آبی پایین‌دست';
  } else if (depletionRisk >= 0.65) {
    statusLabelFa = 'خطر افت سفره زیرزمینی';
  } else if (soilMoisture >= 70) {
    statusLabelFa = 'خاک پرآب و حاصلخیز';
  } else if (soilMoisture <= 30) {
    statusLabelFa = 'کم‌آبی و خشکی خاک';
  }

  return {
    groundwater,
    effectiveGroundwater,
    wellsCount,
    canalsCount,
    riverDiverted,
    soilMoisture,
    farmingWaterBonus,
    depletionRisk,
    downstreamWaterTension,
    statusLabelFa,
  };
}

// ============================================================================
// Economy Integration & Backward-Compatible Planet Snapshot Helpers
// ============================================================================

/**
 * Combines resolved biome weather and hydrology state into strictly bounded,
 * finite economy modifiers safe for `economyEngine.calculateProductionChains`.
 */
export function calculateEcologyEconomyModifiers(
  weather?: Partial<BiomeWeatherResolution> | null,
  hydrology?: Partial<HydrologyState> | null,
): EcologyEconomyModifiers {
  const farmingMultiplier = roundToThree(
    clamp(
      weather?.farmingMultiplier ?? 1,
      ECOLOGY_ENGINE_CONFIG.minFarmingMultiplier,
      ECOLOGY_ENGINE_CONFIG.maxFarmingMultiplier,
      1,
    ),
  );
  const fishingMultiplier = roundToThree(
    clamp(
      weather?.fishingMultiplier ?? 1,
      ECOLOGY_ENGINE_CONFIG.minFishingMultiplier,
      ECOLOGY_ENGINE_CONFIG.maxFishingMultiplier,
      1,
    ),
  );
  const farmingWaterBonus = roundToThree(
    clamp(
      hydrology?.farmingWaterBonus ?? 1,
      ECOLOGY_ENGINE_CONFIG.minFarmingWaterBonus,
      ECOLOGY_ENGINE_CONFIG.maxFarmingWaterBonus,
      1,
    ),
  );
  const awakeningMultiplier = roundToThree(
    clamp(
      weather?.awakeningMultiplier ?? 1,
      ECOLOGY_ENGINE_CONFIG.minAwakeningMultiplier,
      ECOLOGY_ENGINE_CONFIG.maxAwakeningMultiplier,
      1,
    ),
  );
  const moraleDelta = Math.round(
    clamp(
      weather?.moraleDelta ?? 0,
      ECOLOGY_ENGINE_CONFIG.minMoraleDelta,
      ECOLOGY_ENGINE_CONFIG.maxMoraleDelta,
      0,
    ),
  );
  const depletionRisk = roundToThree(clamp(hydrology?.depletionRisk ?? 0, 0, 1, 0));
  const downstreamWaterTension = roundToThree(
    clamp(hydrology?.downstreamWaterTension ?? 0, 0, 1, 0),
  );

  const rawEnergyMult =
    farmingMultiplier * 0.45 + fishingMultiplier * 0.15 + farmingWaterBonus * 0.4;
  const energyMultiplier = roundToThree(
    clamp(
      rawEnergyMult,
      ECOLOGY_ENGINE_CONFIG.minEnergyMultiplier,
      ECOLOGY_ENGINE_CONFIG.maxEnergyMultiplier,
      1,
    ),
  );

  const rawPopMult = 1 + moraleDelta * 0.01 - depletionRisk * 0.06;
  const populationMultiplier = roundToThree(
    clamp(
      rawPopMult,
      ECOLOGY_ENGINE_CONFIG.minPopulationMultiplier,
      ECOLOGY_ENGINE_CONFIG.maxPopulationMultiplier,
      1,
    ),
  );

  const rawGoldMult =
    1 + (fishingMultiplier - 1) * 0.35 - downstreamWaterTension * 0.12;
  const goldMultiplier = roundToThree(
    clamp(
      rawGoldMult,
      ECOLOGY_ENGINE_CONFIG.minGoldMultiplier,
      ECOLOGY_ENGINE_CONFIG.maxGoldMultiplier,
      1,
    ),
  );

  return {
    farmingMultiplier,
    fishingMultiplier,
    farmingWaterBonus,
    energyMultiplier,
    populationMultiplier,
    goldMultiplier,
    awakeningMultiplier,
    moraleDelta,
    depletionRisk,
    downstreamWaterTension,
  };
}

/**
 * Derives default hydrology parameters from existing `schemaVersion: 2` planet
 * profile and village plots when explicit hydrology fields are absent.
 */
export function deriveDefaultHydrologyInput(
  profile: PlanetEnvironmentProfile,
  villagePlots?: readonly VillagePlotState[],
  weatherMoistureDelta = 0,
): HydrologyInput {
  const farmCount = Array.isArray(villagePlots)
    ? villagePlots.filter((plot) => plot.kind === 'farm').length
    : 0;
  const waterMillCount = Array.isArray(villagePlots)
    ? villagePlots.filter((plot) => plot.kind === 'water_mill').length
    : 0;
  return {
    groundwater:
      waterMillCount > 0
        ? Math.min(100, profile.defaultGroundwater + waterMillCount * 8)
        : profile.defaultGroundwater,
    wellsCount:
      waterMillCount > 0
        ? Math.min(8, Math.min(4, farmCount) + waterMillCount)
        : Math.min(4, farmCount),
    canalsCount: Math.floor(farmCount / 2) + waterMillCount,
    riverDiverted: false,
    surfaceLiquid: profile.surfaceLiquid,
    weatherMoistureDelta,
  };
}

/**
 * Single pure convenience entry point computing the full deterministic ecology,
 * weather, hydrology, compatible wildlife list, and economy modifiers for a planet.
 */
export function evaluatePlanetEcologySnapshot(params: {
  planetTypeOrSeed?: PlanetEnvironmentInput;
  year?: number | string;
  villagePlots?: readonly VillagePlotState[];
  hydrologyOverrides?: Partial<HydrologyInput>;
}): PlanetEcologySnapshot {
  const profile = derivePlanetEnvironmentProfile(params.planetTypeOrSeed);
  const weather = resolveBiomeWeather(profile, params.year ?? 1);
  const defaultHydro = deriveDefaultHydrologyInput(
    profile,
    params.villagePlots,
    weather.moistureDelta,
  );
  const hydrology = evaluateHydrologyState({
    ...defaultHydro,
    ...params.hydrologyOverrides,
    surfaceLiquid: params.hydrologyOverrides?.surfaceLiquid ?? profile.surfaceLiquid,
    weatherMoistureDelta:
      params.hydrologyOverrides?.weatherMoistureDelta ?? weather.moistureDelta,
  });
  const economyModifiers = calculateEcologyEconomyModifiers(weather, hydrology);
  const compatibleSpecies = filterCompatibleSpecies(
    profile.dominantBiome,
    ECOLOGICAL_SPECIES_PROFILES,
    profile.surfaceLiquid,
  );

  return {
    profile,
    weather,
    hydrology,
    economyModifiers,
    compatibleSpecies,
    compatibleSpeciesCount: compatibleSpecies.length,
  };
}
