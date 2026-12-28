/**
 * TakvinGenesisAI (Phase 2 — Track B)
 * Planetary Physics Profile & Lazy Seeded World Factory
 *
 * - Pure TypeScript, SSR-safe, zero eval, zero WebGL/DOM dependencies.
 * - Deterministic generation via `DeterministicPrng` and `fnv1a32Uint`.
 * - Every numeric input and output is guarded with `clampFinite`.
 * - Lazy Seeded Generation: never materializes all 100 planets or 3,000 laws
 *   in RAM or localStorage simultaneously; only ID/Seed + approved deltas live in state.
 * - Zero hardcoded player-facing Persian/English sentences (structural keys only).
 */

import {
  DeterministicPrng,
  clampFinite,
  fnv1a32Uint,
  sanitizeNonNegativeInt,
} from './prngAndSecurity';
import {
  COSMIC_SCHOOL_IDS,
  sanitizeCosmicSchoolId,
  type CosmicSchoolId,
} from './types';

export type CosmicSchool = CosmicSchoolId;

export const TOTAL_PLANETS = 100 as const;
export const TOTAL_RACES = 100 as const;
export const DAO_DOMAINS_COUNT = 10 as const;
export const DAO_LAWS_PER_DOMAIN = 300 as const;
export const TOTAL_DAO_LAWS = 3000 as const;
export const IRAN_SHAHR_PLANET_INDEX = 23 as const;
export const IRAN_SHAHR_PLANET_ID = 'seed_23' as const;
export const DEFAULT_WORLD_SEED = 0x7a4b9c23 as const;

export const PHYSICS_BOUNDS = Object.freeze({
  gravityG: Object.freeze({ min: 0.3, max: 2.8, defaultValue: 1.0 }),
  atmosphereDensity: Object.freeze({ min: 0.1, max: 2.5, defaultValue: 1.0 }),
  surfaceTempC: Object.freeze({ min: -120, max: 180, defaultValue: 18 }),
  maxWalkableSlopeDeg: Object.freeze({ min: 15, max: 55, defaultValue: 36 }),
  fluidViscosity: Object.freeze({ min: 0.2, max: 3.0, defaultValue: 1.0 }),
  tectonicStability: Object.freeze({ min: 0.0, max: 1.0, defaultValue: 0.72 }),
  originEnergyDensity: Object.freeze({ min: 0.2, max: 2.5, defaultValue: 1.0 }),
});

/**
 * Exactly 7 physical parameters defining a planet's environmental & Dao law baseline.
 */
export interface PlanetaryPhysicsProfile {
  readonly gravityG: number;
  readonly atmosphereDensity: number;
  readonly surfaceTempC: number;
  readonly maxWalkableSlopeDeg: number;
  readonly fluidViscosity: number;
  readonly tectonicStability: number;
  readonly originEnergyDensity: number;
}

export const IRAN_SHAHR_PHYSICS_PROFILE: PlanetaryPhysicsProfile = Object.freeze({
  gravityG: 1.0,
  atmosphereDensity: 1.08,
  surfaceTempC: 22,
  maxWalkableSlopeDeg: 38,
  fluidViscosity: 1.0,
  tectonicStability: 0.82,
  originEnergyDensity: 1.45,
});

export interface PlanetBlueprint {
  readonly planetIndex: number;
  readonly planetId: string;
  readonly worldSeed: number;
  readonly planetSeed: number;
  readonly isIranShahr: boolean;
  readonly archetypeKey: string;
  readonly biomeKey: string;
  readonly paletteKey: string;
  readonly terrainProfileKey: string;
  readonly dominantSchool: CosmicSchoolId;
  readonly physics: PlanetaryPhysicsProfile;
  /** Origin-energy adjusted multipliers for [science, myth, mysticism, arcana]. */
  readonly schoolEnergyMultipliers: readonly [number, number, number, number];
  readonly hazardRating: number;
  readonly habitabilityScore: number;
  readonly axialTiltFactor: number;
}

export interface RaceBlueprint {
  readonly raceIndex: number;
  readonly raceId: string;
  readonly seed: number;
  readonly archetypeKey: string;
  readonly morphologyKey: string;
  readonly socialStructureKey: string;
  readonly signatureTraitKey: string;
  readonly tradeoffTraitKey: string;
  readonly preferredSchool: CosmicSchoolId;
  readonly climateAdaptKey: string;
  readonly statureFactor: number;
  readonly leapFactor: number;
  readonly boneDensityRating: number;
  readonly lungEfficiencyRating: number;
  readonly thermalResilienceC: number;
  readonly aquaticDragFactor: number;
  readonly seismicSenseRating: number;
  readonly daoAttunementMultiplier: number;
  readonly baseHealth: number;
  readonly stamina: number;
  readonly mobility: number;
  readonly craftsmanship: number;
  readonly diplomacy: number;
  readonly daoResonance: number;
  readonly upkeepCost: number;
}

export interface DaoLawBenefit {
  readonly effectKey: string;
  readonly baseMagnitude: number;
  readonly effectiveMagnitude: number;
  readonly pointCost: number;
}

export interface DaoLawTradeoff {
  readonly costKey: string;
  readonly baseSeverity: number;
  readonly effectiveSeverity: number;
  readonly pointOffset: number;
}

export interface DaoLawBlueprint {
  readonly lawIndex: number;
  readonly lawId: string;
  readonly seed: number;
  readonly domainIndex: number;
  readonly lawWithinDomain: number;
  readonly domainKey: string;
  readonly tier: 1 | 2 | 3 | 4 | 5;
  readonly archetypeKey: string;
  readonly schoolAffinity: CosmicSchoolId;
  readonly prerequisiteKey: string;
  readonly environmentalTensionKey: string;
  readonly pointBuyBudget: number;
  readonly benefitPoints: number;
  readonly tradeoffPoints: number;
  readonly netBalanceScore: number;
  readonly originEnergyScale: number;
  readonly backlashRisk: number;
  readonly benefits: readonly DaoLawBenefit[];
  readonly tradeoffs: readonly DaoLawTradeoff[];
}

export interface DaoLawBalanceReport {
  readonly pointBuyBudget: number;
  readonly benefitPoints: number;
  readonly tradeoffPoints: number;
  readonly netBalanceScore: number;
  readonly balanceRatio: number;
  readonly hasTwoWayFeedback: boolean;
  readonly isBalanced: boolean;
}

/**
 * Compact lazy-seeded delta record — stores ONLY ID/Seed and approved overrides.
 */
export interface WorldSeedDeltaRecord {
  readonly worldSeed: number;
  readonly visitedPlanetIds: readonly string[];
  readonly approvedLawIds: readonly number[];
  readonly evolvedRaceOverrides: Readonly<Record<string, number>>;
}

const PLANET_ARCHETYPE_KEYS: readonly string[] = Object.freeze([
  'planet_arch_verdant_basin',
  'planet_arch_volcanic_forge',
  'planet_arch_cryo_monolith',
  'planet_arch_high_gravity_bastion',
  'planet_arch_low_g_archipelago',
  'planet_arch_thin_air_spire',
  'planet_arch_dense_amber_sea',
  'planet_arch_tectonic_rift',
  'planet_arch_origin_sanctuary',
  'planet_arch_arid_windcatcher',
]);

const PLANET_BIOME_KEYS: readonly string[] = Object.freeze([
  'biome_temperate_steppe',
  'biome_magma_caldera',
  'biome_glacial_ridge',
  'biome_basalt_plateau',
  'biome_floating_reef',
  'biome_stratospheric_mesa',
  'biome_viscous_mire',
  'biome_fractured_canyon',
  'biome_luminous_grove',
  'biome_obsidian_dune',
]);

const PLANET_PALETTE_KEYS: readonly string[] = Object.freeze([
  'palette_turquoise_sand',
  'palette_ember_slate',
  'palette_cobalt_frost',
  'palette_ochre_iron',
  'palette_jade_cloud',
  'palette_ivory_twilight',
  'palette_amber_moss',
  'palette_crimson_ash',
  'palette_gold_lapis',
  'palette_terracotta_sky',
]);

const PLANET_TERRAIN_KEYS: readonly string[] = Object.freeze([
  'terrain_terraced_valley',
  'terrain_crater_chain',
  'terrain_razor_glacier',
  'terrain_dense_monolith',
  'terrain_spindle_isles',
  'terrain_needle_pillars',
  'terrain_silt_channels',
  'terrain_fault_scarps',
  'terrain_concentric_ring',
  'terrain_sweep_dunes',
]);

const RACE_ARCHETYPE_KEYS: readonly string[] = Object.freeze([
  'race_arch_stone_wardens',
  'race_arch_wind_nomads',
  'race_arch_mirror_scholars',
  'race_arch_ember_smiths',
  'race_arch_frost_seers',
  'race_arch_tide_navigators',
  'race_arch_star_cartographers',
  'race_arch_reed_weavers',
  'race_arch_bronze_sentinels',
  'race_arch_ash_chroniclers',
  'race_arch_dune_alchemists',
  'race_arch_grove_keepers',
  'race_arch_sky_lanterners',
  'race_arch_deep_delvers',
  'race_arch_silk_diplomats',
  'race_arch_sun_architects',
  'race_arch_night_listeners',
  'race_arch_salt_merchants',
  'race_arch_cliff_sculptors',
  'race_arch_origin_cantors',
]);

const RACE_MORPHOLOGY_KEYS: readonly string[] = Object.freeze([
  'morph_biped_stocky',
  'morph_biped_slender',
  'morph_quad_sentinel',
  'morph_carapace_scholar',
  'morph_crest_strider',
]);

const RACE_SOCIAL_KEYS: readonly string[] = Object.freeze([
  'social_guild_federation',
  'social_astronomer_council',
  'social_clan_caravans',
  'social_citadel_houses',
  'social_hermit_academies',
]);

const RACE_SIGNATURE_KEYS: readonly string[] = Object.freeze([
  'trait_sig_foundry_mastery',
  'trait_sig_sky_navigation',
  'trait_sig_archival_memory',
  'trait_sig_thermal_forging',
  'trait_sig_quake_prediction',
  'trait_sig_canal_hydraulics',
  'trait_sig_pact_brokerage',
  'trait_sig_siege_endurance',
  'trait_sig_origin_channeling',
  'trait_sig_rapid_adaptation',
]);

const RACE_TRADEOFF_KEYS: readonly string[] = Object.freeze([
  'trait_cost_slow_migration',
  'trait_cost_fragile_frame',
  'trait_cost_high_water_need',
  'trait_cost_cold_sensitivity',
  'trait_cost_heat_sensitivity',
  'trait_cost_strict_hierarchy',
  'trait_cost_sparse_fertility',
  'trait_cost_heavy_upkeep',
  'trait_cost_low_stealth',
  'trait_cost_ritual_dependency',
]);

const DAO_DOMAIN_KEYS: readonly string[] = Object.freeze([
  'dao_domain_physics_order',
  'dao_domain_ecology_vitality',
  'dao_domain_economy_exchange',
  'dao_domain_architecture_stone',
  'dao_domain_diplomacy_pact',
  'dao_domain_warfare_strategy',
  'dao_domain_knowledge_science',
  'dao_domain_myth_destiny',
  'dao_domain_mysticism_soul',
  'dao_domain_arcana_aether',
]);

const DAO_BENEFIT_KEYS: readonly string[] = Object.freeze([
  'dao_eff_production_surge',
  'dao_eff_structural_resilience',
  'dao_eff_energy_resonance',
  'dao_eff_trade_velocity',
  'dao_eff_civic_harmony',
  'dao_eff_tactical_precision',
  'dao_eff_recovery_rate',
  'dao_eff_climate_buffer',
]);

const DAO_TRADEOFF_KEYS: readonly string[] = Object.freeze([
  'dao_cost_maintenance_tax',
  'dao_cost_thermal_drift',
  'dao_cost_social_friction',
  'dao_cost_resource_drain',
  'dao_cost_seismic_stress',
  'dao_cost_diplomatic_envy',
  'dao_cost_stamina_fatigue',
  'dao_cost_origin_depletion',
]);

const DAO_PREREQUISITE_KEYS: readonly string[] = Object.freeze([
  'dao_prereq_civic_stability',
  'dao_prereq_energy_conduit',
  'dao_prereq_artisan_quorum',
  'dao_prereq_thermal_archive',
  'dao_prereq_boundary_survey',
  'dao_prereq_school_alignment',
]);

const DAO_TENSION_KEYS: readonly string[] = Object.freeze([
  'dao_tension_gravity_shear',
  'dao_tension_atmosphere_thin',
  'dao_tension_thermal_excess',
  'dao_tension_fluid_drag',
  'dao_tension_tectonic_echo',
  'dao_tension_origin_overflow',
]);

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function normalizeSeed(worldSeed: unknown): number {
  if (typeof worldSeed === 'number' && Number.isFinite(worldSeed)) {
    return Math.floor(worldSeed) >>> 0;
  }
  return DEFAULT_WORLD_SEED;
}

function deriveEntitySeed(tag: string, worldSeed: number, index: number): number {
  return fnv1a32Uint(`takvin_p2:${tag}:${worldSeed >>> 0}:${index}`);
}

/**
 * Sanitizes and clamps all 7 fields of a PlanetaryPhysicsProfile.
 */
export function sanitizePhysicsProfile(
  raw?: Partial<PlanetaryPhysicsProfile>,
): PlanetaryPhysicsProfile {
  return {
    gravityG: round3(
      clampFinite(
        raw?.gravityG,
        PHYSICS_BOUNDS.gravityG.min,
        PHYSICS_BOUNDS.gravityG.max,
        PHYSICS_BOUNDS.gravityG.defaultValue,
      ),
    ),
    atmosphereDensity: round3(
      clampFinite(
        raw?.atmosphereDensity,
        PHYSICS_BOUNDS.atmosphereDensity.min,
        PHYSICS_BOUNDS.atmosphereDensity.max,
        PHYSICS_BOUNDS.atmosphereDensity.defaultValue,
      ),
    ),
    surfaceTempC: round2(
      clampFinite(
        raw?.surfaceTempC,
        PHYSICS_BOUNDS.surfaceTempC.min,
        PHYSICS_BOUNDS.surfaceTempC.max,
        PHYSICS_BOUNDS.surfaceTempC.defaultValue,
      ),
    ),
    maxWalkableSlopeDeg: round2(
      clampFinite(
        raw?.maxWalkableSlopeDeg,
        PHYSICS_BOUNDS.maxWalkableSlopeDeg.min,
        PHYSICS_BOUNDS.maxWalkableSlopeDeg.max,
        PHYSICS_BOUNDS.maxWalkableSlopeDeg.defaultValue,
      ),
    ),
    fluidViscosity: round3(
      clampFinite(
        raw?.fluidViscosity,
        PHYSICS_BOUNDS.fluidViscosity.min,
        PHYSICS_BOUNDS.fluidViscosity.max,
        PHYSICS_BOUNDS.fluidViscosity.defaultValue,
      ),
    ),
    tectonicStability: round3(
      clampFinite(
        raw?.tectonicStability,
        PHYSICS_BOUNDS.tectonicStability.min,
        PHYSICS_BOUNDS.tectonicStability.max,
        PHYSICS_BOUNDS.tectonicStability.defaultValue,
      ),
    ),
    originEnergyDensity: round3(
      clampFinite(
        raw?.originEnergyDensity,
        PHYSICS_BOUNDS.originEnergyDensity.min,
        PHYSICS_BOUNDS.originEnergyDensity.max,
        PHYSICS_BOUNDS.originEnergyDensity.defaultValue,
      ),
    ),
  };
}

/**
 * Computes a deterministic 32-bit hash signature for any PlanetaryPhysicsProfile.
 */
export function hashPhysicsProfile(physics: PlanetaryPhysicsProfile): number {
  const p = sanitizePhysicsProfile(physics);
  return fnv1a32Uint(
    `phys:${p.gravityG}:${p.atmosphereDensity}:${p.surfaceTempC}:${p.maxWalkableSlopeDeg}:${p.fluidViscosity}:${p.tectonicStability}:${p.originEnergyDensity}`,
  );
}

/**
 * Computes per-school cosmic energy multipliers directly governed by `originEnergyDensity`.
 */
export function computeSchoolEnergyMultipliers(
  physics: PlanetaryPhysicsProfile,
): readonly [number, number, number, number] {
  const p = sanitizePhysicsProfile(physics);
  const baseOrigin = p.originEnergyDensity;
  const scienceMod = clampFinite(
    baseOrigin * (0.88 + p.tectonicStability * 0.22),
    0.2,
    3.0,
    1.0,
  );
  const mythMod = clampFinite(
    baseOrigin * (0.85 + Math.abs(p.gravityG - 1.0) * 0.18 + (1 - p.tectonicStability) * 0.12),
    0.2,
    3.0,
    1.0,
  );
  const mysticismMod = clampFinite(
    baseOrigin * (0.86 + clampFinite(p.atmosphereDensity / 2.5, 0, 1, 0.4) * 0.25),
    0.2,
    3.0,
    1.0,
  );
  const arcanaMod = clampFinite(
    baseOrigin * (0.9 + clampFinite((p.surfaceTempC + 120) / 300, 0, 1, 0.5) * 0.2),
    0.2,
    3.0,
    1.0,
  );
  return [round3(scienceMod), round3(mythMod), round3(mysticismMod), round3(arcanaMod)];
}

/**
 * Lazy deterministic generator for planets `0..99`.
 * Planet index `23` (`seed_23` / Iran-Shahr) always carries its dedicated temperate profile.
 */
export function generatePlanetBlueprint(
  planetIndex: number,
  worldSeed: number = DEFAULT_WORLD_SEED,
): PlanetBlueprint {
  const safeIndex = sanitizeNonNegativeInt(planetIndex, TOTAL_PLANETS - 1, 0);
  const safeWorldSeed = normalizeSeed(worldSeed);
  const planetSeed = deriveEntitySeed('planet', safeWorldSeed, safeIndex);
  const prng = new DeterministicPrng(planetSeed);

  if (safeIndex === IRAN_SHAHR_PLANET_INDEX) {
    const physics = { ...IRAN_SHAHR_PHYSICS_PROFILE };
    const schoolEnergyMultipliers = computeSchoolEnergyMultipliers(physics);
    return {
      planetIndex: safeIndex,
      planetId: IRAN_SHAHR_PLANET_ID,
      worldSeed: safeWorldSeed,
      planetSeed,
      isIranShahr: true,
      archetypeKey: 'planet_arch_iran_shahr',
      biomeKey: 'biome_iran_shahr_temperate',
      paletteKey: 'palette_iran_shahr_lapis_turquoise',
      terrainProfileKey: 'terrain_iran_shahr_oasis_plateau',
      dominantSchool: 1, // myth heritage affinity
      physics,
      schoolEnergyMultipliers,
      hazardRating: 0.22,
      habitabilityScore: 0.94,
      axialTiltFactor: 0.48,
    };
  }

  const archIdx = (safeIndex + prng.nextInt(0, 3)) % PLANET_ARCHETYPE_KEYS.length;
  const archetypeKey = PLANET_ARCHETYPE_KEYS[archIdx];
  const biomeKey = PLANET_BIOME_KEYS[archIdx];
  const paletteKey = PLANET_PALETTE_KEYS[(archIdx + prng.nextInt(0, 4)) % PLANET_PALETTE_KEYS.length];
  const terrainProfileKey =
    PLANET_TERRAIN_KEYS[(archIdx + prng.nextInt(0, 3)) % PLANET_TERRAIN_KEYS.length];

  let gravityG = prng.nextRange(0.45, 2.45);
  let atmosphereDensity = prng.nextRange(0.2, 2.2);
  let surfaceTempC = prng.nextRange(-90, 145);
  let maxWalkableSlopeDeg = prng.nextRange(18, 52);
  let fluidViscosity = prng.nextRange(0.3, 2.7);
  let tectonicStability = prng.nextRange(0.12, 0.96);
  let originEnergyDensity = prng.nextRange(0.3, 2.4);

  // Bias physics strongly by archetype so each planet feels materially distinct
  switch (archIdx) {
    case 1: // volcanic_forge
      surfaceTempC = prng.nextRange(68, 175);
      tectonicStability = prng.nextRange(0.05, 0.42);
      fluidViscosity = prng.nextRange(1.6, 2.95);
      break;
    case 2: // cryo_monolith
      surfaceTempC = prng.nextRange(-118, -28);
      atmosphereDensity = prng.nextRange(0.35, 1.45);
      tectonicStability = prng.nextRange(0.55, 0.96);
      break;
    case 3: // high_gravity_bastion
      gravityG = prng.nextRange(1.75, 2.78);
      maxWalkableSlopeDeg = prng.nextRange(16, 32);
      break;
    case 4: // low_g_archipelago
      gravityG = prng.nextRange(0.32, 0.72);
      maxWalkableSlopeDeg = prng.nextRange(36, 54);
      break;
    case 5: // thin_air_spire
      atmosphereDensity = prng.nextRange(0.12, 0.39);
      maxWalkableSlopeDeg = prng.nextRange(24, 48);
      break;
    case 6: // dense_amber_sea
      atmosphereDensity = prng.nextRange(1.55, 2.48);
      fluidViscosity = prng.nextRange(1.5, 2.95);
      break;
    case 7: // tectonic_rift
      tectonicStability = prng.nextRange(0.04, 0.35);
      maxWalkableSlopeDeg = prng.nextRange(20, 42);
      break;
    case 8: // origin_sanctuary
      originEnergyDensity = prng.nextRange(1.65, 2.48);
      tectonicStability = prng.nextRange(0.55, 0.92);
      break;
    case 9: // arid_windcatcher
      surfaceTempC = prng.nextRange(28, 86);
      atmosphereDensity = prng.nextRange(0.55, 1.35);
      fluidViscosity = prng.nextRange(0.35, 1.1);
      break;
    default: // verdant_basin
      gravityG = prng.nextRange(0.75, 1.35);
      atmosphereDensity = prng.nextRange(0.85, 1.55);
      surfaceTempC = prng.nextRange(4, 34);
      tectonicStability = prng.nextRange(0.6, 0.95);
      break;
  }

  const physics = sanitizePhysicsProfile({
    gravityG,
    atmosphereDensity,
    surfaceTempC,
    maxWalkableSlopeDeg,
    fluidViscosity,
    tectonicStability,
    originEnergyDensity,
  });

  const tempStress = clampFinite(Math.abs(physics.surfaceTempC - 18) / 140, 0, 1, 0);
  const gravStress = clampFinite(Math.abs(physics.gravityG - 1.0) / 1.8, 0, 1, 0);
  const airStress = clampFinite(Math.abs(physics.atmosphereDensity - 1.05) / 1.4, 0, 1, 0);
  const quakeStress = clampFinite(1 - physics.tectonicStability, 0, 1, 0);

  const hazardRating = round3(
    clampFinite(tempStress * 0.34 + gravStress * 0.24 + airStress * 0.2 + quakeStress * 0.22, 0.05, 0.98, 0.3),
  );
  const habitabilityScore = round3(clampFinite(1 - hazardRating * 0.85, 0.08, 0.98, 0.5));
  const dominantSchool = sanitizeCosmicSchoolId(
    (safeIndex + prng.nextInt(0, COSMIC_SCHOOL_IDS.length)) % COSMIC_SCHOOL_IDS.length,
    0,
  );
  const axialTiltFactor = round3(clampFinite(prng.nextRange(0.1, 1.0), 0.1, 1.0, 0.5));

  return {
    planetIndex: safeIndex,
    planetId: `seed_${safeIndex}`,
    worldSeed: safeWorldSeed,
    planetSeed,
    isIranShahr: false,
    archetypeKey,
    biomeKey,
    paletteKey,
    terrainProfileKey,
    dominantSchool,
    physics,
    schoolEnergyMultipliers: computeSchoolEnergyMultipliers(physics),
    hazardRating,
    habitabilityScore,
    axialTiltFactor,
  };
}

/**
 * Lazy deterministic generator for races `0..99` with distinct archetypes
 * and real physical adaptation to the host planet's 7 parameters.
 */
export function generateRaceBlueprint(
  raceIndex: number,
  physics: PlanetaryPhysicsProfile,
  worldSeed: number = DEFAULT_WORLD_SEED,
): RaceBlueprint {
  const safeIndex = sanitizeNonNegativeInt(raceIndex, TOTAL_RACES - 1, 0);
  const safeWorldSeed = normalizeSeed(worldSeed);
  const p = sanitizePhysicsProfile(physics);
  const physHash = hashPhysicsProfile(p);
  const seed = deriveEntitySeed('race', safeWorldSeed ^ physHash, safeIndex);
  const prng = new DeterministicPrng(seed);

  const archIdx = safeIndex % RACE_ARCHETYPE_KEYS.length;
  const branchIdx = Math.floor(safeIndex / RACE_ARCHETYPE_KEYS.length) % 5;

  const archetypeKey = RACE_ARCHETYPE_KEYS[archIdx];
  const morphologyKey = RACE_MORPHOLOGY_KEYS[(archIdx + branchIdx) % RACE_MORPHOLOGY_KEYS.length];
  const socialStructureKey = RACE_SOCIAL_KEYS[(branchIdx + prng.nextInt(0, 5)) % RACE_SOCIAL_KEYS.length];
  const signatureTraitKey = RACE_SIGNATURE_KEYS[archIdx % RACE_SIGNATURE_KEYS.length];
  const tradeoffTraitKey = RACE_TRADEOFF_KEYS[(archIdx + branchIdx * 2 + 1) % RACE_TRADEOFF_KEYS.length];
  const preferredSchool = sanitizeCosmicSchoolId((archIdx + branchIdx) % 4, 0);

  const climateAdaptKey =
    p.surfaceTempC > 60
      ? 'adapt_climate_thermal_forge'
      : p.surfaceTempC < -20
        ? 'adapt_climate_cryo_ward'
        : p.atmosphereDensity < 0.4
          ? 'adapt_climate_thin_air'
          : p.gravityG > 1.5
            ? 'adapt_climate_high_gravity'
            : p.fluidViscosity > 1.8
              ? 'adapt_climate_dense_fluid'
              : 'adapt_climate_temperate';

  // Physical adaptation: high gravity -> shorter, sturdier, higher stamina, lower leap
  const rawStature = (1.16 - (p.gravityG - 1.0) * 0.27) * prng.nextRange(0.92, 1.08);
  const statureFactor = round3(clampFinite(rawStature, 0.56, 1.55, 1.0));
  const leapFactor = round3(clampFinite((1.0 / Math.max(0.45, p.gravityG)) * prng.nextRange(0.9, 1.12), 0.28, 2.2, 1.0));
  const boneDensityRating = round3(clampFinite(0.42 + (p.gravityG - 0.3) * 0.21 + prng.nextRange(-0.04, 0.08), 0.2, 1.0, 0.6));
  const lungEfficiencyRating = round3(
    clampFinite(0.5 + (1.2 - p.atmosphereDensity) * 0.28 + prng.nextRange(-0.05, 0.07), 0.25, 1.0, 0.6),
  );
  const thermalResilienceC = round2(clampFinite(p.surfaceTempC + prng.nextRange(-10, 10), -130, 190, 20));
  const aquaticDragFactor = round3(clampFinite(1.18 - (p.fluidViscosity - 1.0) * 0.2, 0.45, 1.45, 1.0));
  const seismicSenseRating = round3(
    clampFinite(0.25 + (1 - p.tectonicStability) * 0.62 + prng.nextRange(-0.05, 0.08), 0.1, 1.0, 0.45),
  );
  const daoAttunementMultiplier = round3(
    clampFinite(0.55 + p.originEnergyDensity * 0.42 + (branchIdx - 2) * 0.06 + prng.nextRange(-0.04, 0.06), 0.35, 2.1, 1.0),
  );

  // Distinct stat spreads driven by archetype + branch (not flat +2% variations)
  const focus = archIdx % 5;
  const gravityStaminaBonus = Math.round(clampFinite((p.gravityG - 1.0) * 18, -10, 32, 0));
  const baseHealth = Math.round(
    clampFinite(80 + (focus === 0 ? 46 : focus === 1 ? -14 : 8) + branchIdx * 7 + gravityStaminaBonus + prng.nextRange(-6, 8), 48, 220, 100),
  );
  const stamina = Math.round(
    clampFinite(65 + (focus === 0 ? 32 : focus === 3 ? 20 : -6) + gravityStaminaBonus + prng.nextRange(-5, 9), 35, 180, 75),
  );
  const mobility = Math.round(
    clampFinite(72 + (focus === 1 ? 38 : focus === 0 ? -18 : 6) + (leapFactor - 1.0) * 20 + prng.nextRange(-5, 7), 30, 165, 70),
  );
  const craftsmanship = Math.round(
    clampFinite(58 + (focus === 2 ? 40 : focus === 4 ? 14 : -4) + branchIdx * 5 + prng.nextRange(-6, 10), 25, 150, 65),
  );
  const diplomacy = Math.round(
    clampFinite(55 + (focus === 3 ? 42 : focus === 1 ? 15 : -8) + (4 - branchIdx) * 4 + prng.nextRange(-6, 10), 20, 145, 60),
  );
  const daoResonance = Math.round(
    clampFinite((50 + (focus === 4 ? 44 : 10) + prng.nextRange(-6, 10)) * (0.7 + p.originEnergyDensity * 0.25), 25, 190, 60),
  );
  const upkeepCost = round2(
    clampFinite(
      0.85 +
        (baseHealth + stamina + daoResonance) / 420 +
        (p.surfaceTempC > 60 || p.surfaceTempC < -20 ? 0.18 : 0) +
        prng.nextRange(-0.08, 0.12),
      0.55,
      2.6,
      1.1,
    ),
  );

  return {
    raceIndex: safeIndex,
    raceId: `race_${safeIndex}`,
    seed,
    archetypeKey,
    morphologyKey,
    socialStructureKey,
    signatureTraitKey,
    tradeoffTraitKey,
    preferredSchool,
    climateAdaptKey,
    statureFactor,
    leapFactor,
    boneDensityRating,
    lungEfficiencyRating,
    thermalResilienceC,
    aquaticDragFactor,
    seismicSenseRating,
    daoAttunementMultiplier,
    baseHealth,
    stamina,
    mobility,
    craftsmanship,
    diplomacy,
    daoResonance,
    upkeepCost,
  };
}

/**
 * Evaluates a Dao law's Point-Buy fairness and mandatory two-way feedback.
 */
export function evaluateDaoLawBalance(law: DaoLawBlueprint): DaoLawBalanceReport {
  const budget = clampFinite(law.pointBuyBudget, 10, 500, 80);
  const benefitPts = clampFinite(law.benefitPoints, 0, 1000, 0);
  const tradeoffPts = clampFinite(law.tradeoffPoints, 0, 1000, 0);
  const net = round2(benefitPts - tradeoffPts);
  const ratio = tradeoffPts > 0 ? round3(benefitPts / tradeoffPts) : 999;
  const hasTwoWayFeedback = law.tradeoffs.length > 0 && tradeoffPts > 0;
  const isBalanced =
    hasTwoWayFeedback &&
    benefitPts <= budget + 0.01 &&
    Math.abs(net) <= Math.max(8, budget * 0.12) &&
    ratio >= 0.85 &&
    ratio <= 1.18;

  return {
    pointBuyBudget: budget,
    benefitPoints: benefitPts,
    tradeoffPoints: tradeoffPts,
    netBalanceScore: net,
    balanceRatio: ratio,
    hasTwoWayFeedback,
    isBalanced,
  };
}

/**
 * Lazy deterministic generator for 3,000 Dao laws (`0..2999`, 10 domains × 300 laws).
 * Enforces Point-Buy Budget, mandatory two-way feedback, and `originEnergyDensity` scaling.
 */
export function generateDaoLawBlueprint(
  lawIndex: number,
  physics: PlanetaryPhysicsProfile,
  worldSeed: number = DEFAULT_WORLD_SEED,
): DaoLawBlueprint {
  const safeIndex = sanitizeNonNegativeInt(lawIndex, TOTAL_DAO_LAWS - 1, 0);
  const safeWorldSeed = normalizeSeed(worldSeed);
  const p = sanitizePhysicsProfile(physics);

  const domainIndex = Math.floor(safeIndex / DAO_LAWS_PER_DOMAIN);
  const lawWithinDomain = safeIndex % DAO_LAWS_PER_DOMAIN;
  const seed = deriveEntitySeed('dao_law', safeWorldSeed ^ hashPhysicsProfile(p), safeIndex);
  const prng = new DeterministicPrng(seed);

  const domainKey = DAO_DOMAIN_KEYS[domainIndex] ?? DAO_DOMAIN_KEYS[0];
  const tier = (Math.min(5, Math.max(1, Math.floor(lawWithinDomain / 60) + 1)) as 1 | 2 | 3 | 4 | 5);
  const schoolAffinity = sanitizeCosmicSchoolId(
    domainIndex >= 6 ? domainIndex - 6 : (domainIndex + tier) % 4,
    0,
  );

  // Origin energy density directly scales both power and backlash tension
  const originEnergyScale = round3(clampFinite(0.45 + p.originEnergyDensity * 0.55, 0.4, 2.1, 1.0));
  const pointBuyBudget = Math.round(clampFinite(40 + tier * 18, 40, 140, 80));

  // Allocate benefit points strictly inside [0.65 * budget, 0.98 * budget]
  const targetBenefitTotal = Math.round(clampFinite(pointBuyBudget * prng.nextRange(0.68, 0.96), 24, pointBuyBudget, 48));
  const benefitCount = tier >= 4 ? 2 : 1;
  const benefits: DaoLawBenefit[] = [];
  let benefitPoints = 0;

  for (let i = 0; i < benefitCount; i += 1) {
    const remaining = targetBenefitTotal - benefitPoints;
    const pts = i === benefitCount - 1
      ? Math.max(8, remaining)
      : Math.max(8, Math.round(remaining * prng.nextRange(0.45, 0.65)));
    const safePts = Math.min(pts, pointBuyBudget - benefitPoints);
    const baseMag = round3(clampFinite(0.06 + safePts * 0.0045, 0.04, 0.85, 0.15));
    const effMag = round3(clampFinite(baseMag * originEnergyScale, 0.03, 1.65, baseMag));
    const effectKey = DAO_BENEFIT_KEYS[(domainIndex + lawWithinDomain + i * 3) % DAO_BENEFIT_KEYS.length];
    benefits.push({
      effectKey,
      baseMagnitude: baseMag,
      effectiveMagnitude: effMag,
      pointCost: safePts,
    });
    benefitPoints += safePts;
  }

  // Mandatory two-way feedback: tradeoff points strictly match benefit points within ±6%
  const deltaPoints = prng.nextInt(-3, 4);
  const targetTradeoffTotal = Math.max(
    Math.ceil(benefitPoints * 0.9),
    Math.min(Math.floor(benefitPoints * 1.12), benefitPoints + deltaPoints),
  );
  const tradeoffCount = tier >= 3 ? 2 : 1;
  const tradeoffs: DaoLawTradeoff[] = [];
  let tradeoffPoints = 0;
  const tensionEnergyScale = round3(clampFinite(0.7 + 0.3 * originEnergyScale, 0.6, 1.85, 1.0));

  for (let i = 0; i < tradeoffCount; i += 1) {
    const remaining = targetTradeoffTotal - tradeoffPoints;
    const pts = i === tradeoffCount - 1
      ? Math.max(6, remaining)
      : Math.max(6, Math.round(remaining * prng.nextRange(0.45, 0.62)));
    const baseSev = round3(clampFinite(0.05 + pts * 0.0042, 0.04, 0.8, 0.14));
    const effSev = round3(clampFinite(baseSev * tensionEnergyScale, 0.03, 1.45, baseSev));
    const costKey = DAO_TRADEOFF_KEYS[(domainIndex * 2 + lawWithinDomain + i * 5) % DAO_TRADEOFF_KEYS.length];
    tradeoffs.push({
      costKey,
      baseSeverity: baseSev,
      effectiveSeverity: effSev,
      pointOffset: pts,
    });
    tradeoffPoints += pts;
  }

  const netBalanceScore = round2(benefitPoints - tradeoffPoints);
  const backlashRisk = round3(
    clampFinite(
      0.08 + tier * 0.065 + (1 - p.tectonicStability) * 0.14 + Math.max(0, originEnergyScale - 1) * 0.12,
      0.05,
      0.85,
      0.22,
    ),
  );

  // Pick environmental tension aligned with the planet's most extreme physical property
  let environmentalTensionKey = DAO_TENSION_KEYS[domainIndex % DAO_TENSION_KEYS.length];
  if (p.gravityG > 1.7) environmentalTensionKey = 'dao_tension_gravity_shear';
  else if (p.atmosphereDensity < 0.4) environmentalTensionKey = 'dao_tension_atmosphere_thin';
  else if (p.surfaceTempC > 60) environmentalTensionKey = 'dao_tension_thermal_excess';
  else if (p.fluidViscosity > 1.8) environmentalTensionKey = 'dao_tension_fluid_drag';
  else if (p.tectonicStability < 0.4) environmentalTensionKey = 'dao_tension_tectonic_echo';
  else if (p.originEnergyDensity > 1.65) environmentalTensionKey = 'dao_tension_origin_overflow';

  const prerequisiteKey =
    DAO_PREREQUISITE_KEYS[(domainIndex + tier + (lawWithinDomain % 3)) % DAO_PREREQUISITE_KEYS.length];

  return {
    lawIndex: safeIndex,
    lawId: `dao_${domainIndex}_${lawWithinDomain}`,
    seed,
    domainIndex,
    lawWithinDomain,
    domainKey,
    tier,
    archetypeKey: `dao_arch_d${domainIndex}_t${tier}_v${lawWithinDomain % 12}`,
    schoolAffinity,
    prerequisiteKey,
    environmentalTensionKey,
    pointBuyBudget,
    benefitPoints,
    tradeoffPoints,
    netBalanceScore,
    originEnergyScale,
    backlashRisk,
    benefits,
    tradeoffs,
  };
}

/**
 * Creates an empty compact delta registry for lazy-seeded world persistence.
 */
export function createEmptyWorldSeedDeltaRecord(
  worldSeed: number = DEFAULT_WORLD_SEED,
): WorldSeedDeltaRecord {
  return {
    worldSeed: normalizeSeed(worldSeed),
    visitedPlanetIds: [],
    approvedLawIds: [],
    evolvedRaceOverrides: {},
  };
}
