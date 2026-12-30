/**
 * TakvinGenesisAI (Phase 2 — Track B)
 * Procedural Life, Modular Creature Synthesis & HITL Emergent City Factory
 *
 * - Pure TypeScript, SSR-safe, zero eval, zero WebGL/DOM dependencies.
 * - Deterministic generation via `DeterministicPrng` and `clampFinite`.
 * - ZERO hardcoded Persian or English sentences/labels in engine outputs:
 *   all descriptors are pure structural Narrative/Archetype keys.
 * - InstancedMesh-ready assembly codes, numeric hex palettes, and HITL state machines.
 */

import {
  hashPhysicsProfile,
  sanitizePhysicsProfile,
  type CosmicSchool,
  type PlanetaryPhysicsProfile,
} from './planetaryPhysicsAndWorldFactory';
import {
  DeterministicPrng,
  clampFinite,
  fnv1a32Uint,
  sanitizeNonNegativeInt,
} from './prngAndSecurity';
import { sanitizeCosmicSchoolId, type CosmicSchoolId } from './types';

export const CITY_HITL_STORAGE_PREFIX = 'takvin_ai_city_hitl_v1_' as const;
export const MAX_HITL_PROPOSALS_PER_SCOPE = 64 as const;

export type ProposalStatus = 'proposed' | 'approved' | 'rejected';

export interface CreatureAssemblyParts {
  readonly torsoCode: number;
  readonly headCode: number;
  readonly limbCode: number;
  readonly appendageCode: number;
  readonly locomotionCode: number;
  readonly skinMaterialCode: number;
  readonly torsoKey: string;
  readonly headKey: string;
  readonly limbKey: string;
  readonly appendageKey: string;
  readonly locomotionKey: string;
  readonly skinMaterialKey: string;
}

export interface CreatureColorPalette {
  readonly paletteKey: string;
  readonly primaryHex: number;
  readonly secondaryHex: number;
  readonly accentHex: number;
  readonly emissiveHex: number;
}

export interface CreatureBehaviorGenome {
  readonly aggression: number;
  readonly curiosity: number;
  readonly packCohesion: number;
  readonly retreatThreshold: number;
  readonly preferredRangeFactor: number;
  readonly schoolAffinityVector: readonly [number, number, number, number];
}

export interface CreatureAssemblyBlueprint {
  readonly blueprintId: string;
  readonly seed: number;
  readonly targetSchool: CosmicSchoolId;
  readonly archetypeKey: string;
  readonly parts: CreatureAssemblyParts;
  readonly scaleXYZ: {
    readonly x: number;
    readonly y: number;
    readonly z: number;
  };
  readonly hasFlightWings: boolean;
  readonly heatResistantSkin: boolean;
  readonly cryoInsulatedCoat: boolean;
  readonly heightMeters: number;
  readonly limbLengthMeters: number;
  readonly jumpSpeedMps: number;
  readonly moveSpeedMps: number;
  readonly staminaRating: number;
  readonly thermalArmorRating: number;
  readonly wingSpanMeters: number;
  readonly palette: CreatureColorPalette;
  readonly genome: CreatureBehaviorGenome;
}

export interface CityTelemetryInput {
  readonly cityId: string;
  readonly saveId?: string;
  readonly realmId?: string;
  readonly population: number;
  readonly economyHealth: number;
  readonly happiness: number;
  readonly security: number;
  readonly humidity: number;
  readonly magmaProximity: number;
  readonly housingDeficit: number;
  readonly workforceShortage: number;
  readonly dominantSchool: CosmicSchool;
  readonly existingBuildingsCount: number;
  readonly existingJobsCount: number;
  readonly nowMs: number;
}

export interface BuildingArchitecturalGrammar {
  readonly foundationCode: number;
  readonly foundationKey: string;
  readonly bodyCode: number;
  readonly bodyKey: string;
  readonly roofCode: number;
  readonly roofKey: string;
  readonly foundationWidthFactor: number;
  readonly maxHeightMeters: number;
  readonly floorCount: number;
  readonly seismicBraceCount: number;
}

export interface EmergentBuildingProposal {
  readonly proposalId: string;
  readonly cityId: string;
  readonly archetypeKey: string;
  readonly narrativeKey: string;
  readonly reasonKey: string;
  readonly grammar: BuildingArchitecturalGrammar;
  readonly benefitKey: string;
  readonly benefitValue: number;
  readonly tradeoffKey: string;
  readonly tradeoffValue: number;
  readonly upkeepCost: number;
  readonly energyDemand: number;
  readonly schoolAffinity: CosmicSchoolId;
  readonly status: ProposalStatus;
  readonly createdAtMs: number;
  readonly decidedAtMs: number;
}

export interface ReactiveJobProposal {
  readonly proposalId: string;
  readonly cityId: string;
  readonly jobKey: string;
  readonly categoryKey: string;
  readonly archetypeKey: string;
  readonly triggerNeedKey: string;
  readonly narrativeKey: string;
  readonly hazardKey: string;
  readonly outputKey: string;
  readonly outputValue: number;
  readonly hazardLevel: number;
  readonly upkeepWage: number;
  readonly recommendedHeadcount: number;
  readonly schoolAffinity: CosmicSchoolId;
  readonly status: ProposalStatus;
  readonly createdAtMs: number;
  readonly decidedAtMs: number;
}

export interface ScopedCityHitlState {
  readonly saveId: string;
  readonly realmId: string;
  readonly buildings: readonly EmergentBuildingProposal[];
  readonly jobs: readonly ReactiveJobProposal[];
}

const CREATURE_ARCHETYPE_KEYS: readonly string[] = Object.freeze([
  'creature_arch_strider',
  'creature_arch_bastion_shell',
  'creature_arch_prism_stalker',
  'creature_arch_cinder_drake',
  'creature_arch_glacier_hound',
  'creature_arch_reed_glider',
  'creature_arch_monolith_stag',
  'creature_arch_aether_moth',
]);

const TORSO_KEYS: readonly string[] = Object.freeze([
  'torso_compact_barrel',
  'torso_streamline_rib',
  'torso_segmented_carapace',
  'torso_broad_shield',
  'torso_slender_coil',
]);

const HEAD_KEYS: readonly string[] = Object.freeze([
  'head_crested_sensor',
  'head_armored_dome',
  'head_tapered_visor',
  'head_tri_horn_crown',
  'head_wide_mandible',
]);

const LIMB_KEYS: readonly string[] = Object.freeze([
  'limb_pillar_quad',
  'limb_digitigrade_pair',
  'limb_arachnid_brace',
  'limb_fin_paddle',
  'limb_hoof_sprinter',
]);

// Non-wing appendages (0..3) and wing appendages (4..5) cleanly separated
const NON_WING_APPENDAGE_KEYS: readonly string[] = Object.freeze([
  'appendage_twin_horns',
  'appendage_thermal_plates',
  'appendage_counter_tail',
  'appendage_acoustic_crest',
]);

const WING_APPENDAGE_KEYS: readonly string[] = Object.freeze([
  'appendage_membrane_wings',
  'appendage_feather_gliders',
]);

const LOCOMOTION_KEYS: readonly string[] = Object.freeze([
  'loco_heavy_stride',
  'loco_agile_bound',
  'loco_gliding_sweep',
  'loco_amphibious_crawl',
]);

const FOUNDATION_KEYS: readonly string[] = Object.freeze([
  'foundation_wide_hex_anchor',
  'foundation_terraced_basalt',
  'foundation_deep_pile_plinth',
  'foundation_floating_pontoon',
]);

const BODY_KEYS: readonly string[] = Object.freeze([
  'body_low_arch_gallery',
  'body_buttressed_vault',
  'body_modular_arcade',
  'body_spiral_atrium',
]);

const ROOF_KEYS: readonly string[] = Object.freeze([
  'roof_windcatcher_crown',
  'roof_ribbed_turquoise_dome',
  'roof_thermal_shield_cap',
  'roof_cryo_solar_vault',
  'roof_rain_drain_lantern',
]);

const SCHOOL_ACCENT_HEX: readonly number[] = Object.freeze([
  0x38bdf8, // science
  0xf59e0b, // myth
  0x2dd4bf, // mysticism
  0xc084fc, // arcana
]);

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function sanitizeCityTelemetry(raw: Partial<CityTelemetryInput> | undefined): CityTelemetryInput {
  return {
    cityId: typeof raw?.cityId === 'string' && raw.cityId.trim().length > 0 ? raw.cityId.trim() : 'city_0',
    saveId: typeof raw?.saveId === 'string' ? raw.saveId.trim() : undefined,
    realmId: typeof raw?.realmId === 'string' ? raw.realmId.trim() : undefined,
    population: clampFinite(raw?.population, 0, 10_000_000, 100),
    economyHealth: clampFinite(raw?.economyHealth, 0, 1, 0.6),
    happiness: clampFinite(raw?.happiness, 0, 1, 0.6),
    security: clampFinite(raw?.security, 0, 1, 0.6),
    humidity: clampFinite(raw?.humidity, 0, 1, 0.45),
    magmaProximity: clampFinite(raw?.magmaProximity, 0, 1, 0.1),
    housingDeficit: clampFinite(raw?.housingDeficit, 0, 1, 0.2),
    workforceShortage: clampFinite(raw?.workforceShortage, 0, 1, 0.15),
    dominantSchool: sanitizeCosmicSchoolId(raw?.dominantSchool, 0),
    existingBuildingsCount: sanitizeNonNegativeInt(raw?.existingBuildingsCount, 50_000, 0),
    existingJobsCount: sanitizeNonNegativeInt(raw?.existingJobsCount, 50_000, 0),
    nowMs: sanitizeNonNegativeInt(raw?.nowMs, Number.MAX_SAFE_INTEGER, 0),
  };
}

function selectClimatePalette(
  physics: PlanetaryPhysicsProfile,
  school: CosmicSchoolId,
  prng: DeterministicPrng,
): CreatureColorPalette {
  const accentHex = SCHOOL_ACCENT_HEX[school] ?? 0x38bdf8;
  if (physics.surfaceTempC > 60) {
    return {
      paletteKey: 'palette_creature_thermal_basalt',
      primaryHex: prng.next() < 0.5 ? 0x4b2e26 : 0x3a2a2a,
      secondaryHex: 0x9a3412,
      accentHex: 0xf97316,
      emissiveHex: 0xff6b2b,
    };
  }
  if (physics.surfaceTempC < -20) {
    return {
      paletteKey: 'palette_creature_cryo_glacier',
      primaryHex: prng.next() < 0.5 ? 0xcbe4f4 : 0x9dbcd4,
      secondaryHex: 0x334155,
      accentHex: 0x67e8f9,
      emissiveHex: 0x0ea5e9,
    };
  }
  if (physics.atmosphereDensity < 0.4) {
    return {
      paletteKey: 'palette_creature_thin_air_slate',
      primaryHex: prng.next() < 0.5 ? 0x64748b : 0x52525b,
      secondaryHex: 0xcbd5e1,
      accentHex,
      emissiveHex: 0x14b8a6,
    };
  }
  return {
    paletteKey: 'palette_creature_temperate_jade',
    primaryHex: prng.next() < 0.5 ? 0x2d6a6a : 0x8b6f4e,
    secondaryHex: 0xd9c29c,
    accentHex,
    emissiveHex: 0x0d9488,
  };
}

/**
 * Synthesizes a deterministic, physics-compliant, InstancedMesh-ready creature assembly blueprint.
 * - `gravityG > 1.5`: shorter, wider compact body, shorter limbs, lower jump speed.
 * - `atmosphereDensity < 0.4`: strictly NO flight wings (`hasFlightWings === false`, `wingSpanMeters === 0`).
 * - `surfaceTempC > 60`: strictly heat-resistant skin (`heatResistantSkin === true`).
 */
export function synthesizeModularCreature(
  creatureSeed: number,
  physics: PlanetaryPhysicsProfile,
  targetSchool: CosmicSchool,
): CreatureAssemblyBlueprint {
  const safeSeed = Number.isFinite(creatureSeed) ? Math.floor(creatureSeed) >>> 0 : 101;
  const p = sanitizePhysicsProfile(physics);
  const school = sanitizeCosmicSchoolId(targetSchool, 0);
  const combinedSeed = fnv1a32Uint(`creature:${safeSeed}:${hashPhysicsProfile(p)}:${school}`);
  const prng = new DeterministicPrng(combinedSeed);

  const highGravity = p.gravityG > 1.5;
  const lowGravity = p.gravityG < 0.7;
  const thinAtmosphere = p.atmosphereDensity < 0.4;
  const extremeHeat = p.surfaceTempC > 60;
  const cryoCold = p.surfaceTempC < -20;

  const hasFlightWings = !thinAtmosphere && (p.atmosphereDensity >= 0.85 ? prng.next() < 0.52 : prng.next() < 0.24);
  const heatResistantSkin = extremeHeat;
  const cryoInsulatedCoat = !extremeHeat && cryoCold;

  const torsoCode = highGravity ? (prng.next() < 0.7 ? 3 : 0) : prng.nextInt(0, TORSO_KEYS.length);
  const headCode = prng.nextInt(0, HEAD_KEYS.length);
  const limbCode = highGravity
    ? (prng.next() < 0.75 ? 0 : 2)
    : p.fluidViscosity > 1.8 && prng.next() < 0.45
      ? 3
      : prng.nextInt(0, LIMB_KEYS.length);

  const appendageCode = hasFlightWings
    ? 4 + prng.nextInt(0, WING_APPENDAGE_KEYS.length)
    : prng.nextInt(0, NON_WING_APPENDAGE_KEYS.length);
  const appendageKey = hasFlightWings
    ? WING_APPENDAGE_KEYS[(appendageCode - 4) % WING_APPENDAGE_KEYS.length]
    : NON_WING_APPENDAGE_KEYS[appendageCode % NON_WING_APPENDAGE_KEYS.length];

  const locomotionCode = hasFlightWings
    ? 2
    : highGravity
      ? 0
      : p.fluidViscosity > 1.9
        ? 3
        : 1;

  const skinMaterialCode = extremeHeat ? 2 : cryoInsulatedCoat ? 3 : thinAtmosphere ? 1 : 0;
  const skinMaterialKey = extremeHeat
    ? 'skin_mat_thermal_ceramic'
    : cryoInsulatedCoat
      ? 'skin_mat_cryo_pelt'
      : thinAtmosphere
        ? 'skin_mat_sealed_chitin'
        : 'skin_mat_organic_matte';

  // Physical scaling: high gravity compresses Y height and widens X/Z base
  const gravityHeightScale = clampFinite(1.18 - (p.gravityG - 0.8) * 0.28, 0.5, 1.48, 1.0);
  const gravityWidthScale = clampFinite(0.92 + Math.max(0, p.gravityG - 1.0) * 0.22, 0.82, 1.52, 1.0);
  const scaleX = round3(clampFinite(gravityWidthScale * prng.nextRange(0.94, 1.06), 0.55, 1.9, 1.0));
  const scaleY = round3(clampFinite(gravityHeightScale * prng.nextRange(0.94, 1.06), 0.42, 1.8, 1.0));
  const scaleZ = round3(clampFinite(gravityWidthScale * prng.nextRange(0.95, 1.08), 0.55, 1.9, 1.0));

  const heightMeters = round3(clampFinite(1.8 * scaleY, 0.65, 3.6, 1.6));
  const limbLengthMeters = round3(
    clampFinite((highGravity ? 0.62 : lowGravity ? 1.28 : 0.92) * scaleY * prng.nextRange(0.92, 1.08), 0.32, 2.4, 0.9),
  );
  const jumpSpeedMps = round3(
    clampFinite((6.8 / Math.pow(p.gravityG, 0.65)) * prng.nextRange(0.92, 1.08), 2.0, 16.0, 6.0),
  );
  const moveSpeedMps = round3(
    clampFinite(
      (5.2 / (0.65 + p.gravityG * 0.35)) / (0.85 + p.fluidViscosity * 0.15) * prng.nextRange(0.92, 1.08),
      1.6,
      11.5,
      4.5,
    ),
  );
  const staminaRating = round3(
    clampFinite(0.45 + (p.gravityG - 0.3) * 0.2 + prng.nextRange(-0.04, 0.08), 0.2, 1.0, 0.6),
  );
  const thermalArmorRating = round3(
    clampFinite(
      extremeHeat
        ? 0.78 + (p.surfaceTempC - 60) / 500 + prng.nextRange(0, 0.08)
        : cryoInsulatedCoat
          ? 0.68 + Math.abs(p.surfaceTempC + 20) / 450
          : 0.28 + prng.nextRange(0, 0.14),
      0.15,
      1.0,
      0.35,
    ),
  );
  const wingSpanMeters = hasFlightWings
    ? round3(clampFinite(heightMeters * (1.85 + p.atmosphereDensity * 0.28) * prng.nextRange(0.9, 1.12), 1.4, 8.5, 3.0))
    : 0;

  const affinityBase: [number, number, number, number] = [0.22, 0.22, 0.22, 0.22];
  affinityBase[school] = round3(clampFinite(0.68 + p.originEnergyDensity * 0.12, 0.6, 1.0, 0.8));

  const archetypeKey = CREATURE_ARCHETYPE_KEYS[(safeSeed + school * 2 + (extremeHeat ? 3 : cryoCold ? 4 : 0)) % CREATURE_ARCHETYPE_KEYS.length];

  return {
    blueprintId: `crt_${combinedSeed.toString(16).padStart(8, '0')}`,
    seed: combinedSeed,
    targetSchool: school,
    archetypeKey,
    parts: {
      torsoCode,
      headCode,
      limbCode,
      appendageCode,
      locomotionCode,
      skinMaterialCode,
      torsoKey: TORSO_KEYS[torsoCode],
      headKey: HEAD_KEYS[headCode],
      limbKey: LIMB_KEYS[limbCode],
      appendageKey,
      locomotionKey: LOCOMOTION_KEYS[locomotionCode],
      skinMaterialKey,
    },
    scaleXYZ: { x: scaleX, y: scaleY, z: scaleZ },
    hasFlightWings,
    heatResistantSkin,
    cryoInsulatedCoat,
    heightMeters,
    limbLengthMeters,
    jumpSpeedMps,
    moveSpeedMps,
    staminaRating,
    thermalArmorRating,
    wingSpanMeters,
    palette: selectClimatePalette(p, school, prng),
    genome: {
      aggression: round3(clampFinite(0.25 + prng.next() * 0.65, 0.05, 1.0, 0.5)),
      curiosity: round3(clampFinite(0.2 + prng.next() * 0.7, 0.05, 1.0, 0.5)),
      packCohesion: round3(clampFinite(0.2 + prng.next() * 0.7, 0.05, 1.0, 0.5)),
      retreatThreshold: round3(clampFinite(0.18 + prng.next() * 0.34, 0.1, 0.65, 0.28)),
      preferredRangeFactor: round3(clampFinite(hasFlightWings ? 0.65 + prng.next() * 0.3 : 0.2 + prng.next() * 0.55, 0.1, 1.0, 0.4)),
      schoolAffinityVector: affinityBase,
    },
  };
}

/**
 * HITL Architect Proposal: generates an emergent climate-aware building
 * using modular architectural grammar (foundation / body / roof).
 */
export function proposeEmergentBuilding(
  cityTelemetry: CityTelemetryInput,
  physics: PlanetaryPhysicsProfile,
  prng: DeterministicPrng,
): EmergentBuildingProposal {
  const city = sanitizeCityTelemetry(cityTelemetry);
  const p = sanitizePhysicsProfile(physics);
  const token = prng.nextUint32();

  const heavyGravity = p.gravityG > 1.4;
  const unstableTectonics = p.tectonicStability < 0.45;
  const requiresReinforcedBase = heavyGravity || unstableTectonics;

  const foundationCode = requiresReinforcedBase
    ? (unstableTectonics ? 2 : 0)
    : city.humidity > 0.7
      ? 3
      : prng.nextInt(0, FOUNDATION_KEYS.length);
  const bodyCode = requiresReinforcedBase
    ? (token % 2) // low_arch_gallery or buttressed_vault
    : prng.nextInt(0, BODY_KEYS.length);
  const roofCode =
    p.surfaceTempC > 60 || city.magmaProximity > 0.5
      ? 2 // thermal_shield_cap
      : p.surfaceTempC > 34
        ? 0 // windcatcher_crown
        : p.surfaceTempC < -10
          ? 3 // cryo_solar_vault
          : city.humidity > 0.65
            ? 4 // rain_drain_lantern
            : 1; // ribbed_turquoise_dome

  const foundationWidthFactor = round3(
    clampFinite(
      1.0 +
        (heavyGravity ? (p.gravityG - 1.0) * 0.34 : 0) +
        (unstableTectonics ? (0.6 - p.tectonicStability) * 0.55 : 0) +
        prng.nextRange(0.0, 0.08),
      0.95,
      2.15,
      1.1,
    ),
  );

  const maxHeightMeters = round2(
    clampFinite(
      requiresReinforcedBase
        ? 11.5 - Math.max(0, p.gravityG - 1.4) * 2.8 - Math.max(0, 0.45 - p.tectonicStability) * 6.5
        : 22.0 + Math.max(0, 1.0 - p.gravityG) * 14.0 - Math.max(0, p.gravityG - 1.0) * 6.0,
      5.5,
      38.0,
      14.0,
    ),
  );

  const floorCount = Math.max(1, Math.min(8, Math.floor(maxHeightMeters / 3.8)));
  const seismicBraceCount = requiresReinforcedBase
    ? Math.max(2, Math.round(2 + (1 - p.tectonicStability) * 4 + Math.max(0, p.gravityG - 1.4) * 2))
    : Math.max(0, Math.round((1 - p.tectonicStability) * 2));

  let reasonKey = 'reason_city_organic_growth';
  let benefitKey = 'benefit_civic_prosperity';
  let tradeoffKey = 'tradeoff_upkeep_stone';
  if (unstableTectonics) {
    reasonKey = 'reason_seismic_reinforcement';
    benefitKey = 'benefit_quake_resilience';
    tradeoffKey = 'tradeoff_material_density';
  } else if (heavyGravity) {
    reasonKey = 'reason_high_gravity_habitation';
    benefitKey = 'benefit_structural_stability';
    tradeoffKey = 'tradeoff_compact_footprint';
  } else if (city.magmaProximity > 0.5 || p.surfaceTempC > 60) {
    reasonKey = 'reason_thermal_shielding';
    benefitKey = 'benefit_heat_mitigation';
    tradeoffKey = 'tradeoff_ventilation_demand';
  } else if (city.housingDeficit > 0.45) {
    reasonKey = 'reason_housing_pressure';
    benefitKey = 'benefit_population_capacity';
    tradeoffKey = 'tradeoff_civic_density';
  } else if (city.security < 0.45) {
    reasonKey = 'reason_border_security';
    benefitKey = 'benefit_district_defense';
    tradeoffKey = 'tradeoff_garrison_wage';
  } else if (city.economyHealth < 0.45) {
    reasonKey = 'reason_trade_revitalization';
    benefitKey = 'benefit_artisan_output';
    tradeoffKey = 'tradeoff_storage_upkeep';
  }

  const originFactor = clampFinite(0.65 + p.originEnergyDensity * 0.3, 0.5, 1.5, 1.0);
  const benefitValue = round3(clampFinite((0.12 + prng.nextRange(0.03, 0.14)) * originFactor, 0.08, 0.45, 0.18));
  const tradeoffValue = round3(clampFinite(benefitValue * prng.nextRange(0.75, 1.05), 0.06, 0.42, 0.14));
  const upkeepCost = round2(
    clampFinite(
      8 + floorCount * 2.5 + foundationWidthFactor * 4.2 + seismicBraceCount * 1.8,
      6,
      85,
      18,
    ),
  );
  const energyDemand = round2(
    clampFinite(
      4 + floorCount * 1.4 + (p.surfaceTempC > 60 || p.surfaceTempC < -20 ? 3.5 : 0.8),
      2,
      45,
      8,
    ),
  );

  return {
    proposalId: `bld_prop_${fnv1a32Uint(`${city.cityId}:${city.nowMs}:${token}`).toString(16).padStart(8, '0')}`,
    cityId: city.cityId,
    archetypeKey: `bldg_arch_f${foundationCode}_b${bodyCode}_r${roofCode}`,
    narrativeKey: `narrative_bldg_${reasonKey}`,
    reasonKey,
    grammar: {
      foundationCode,
      foundationKey: FOUNDATION_KEYS[foundationCode],
      bodyCode,
      bodyKey: BODY_KEYS[bodyCode],
      roofCode,
      roofKey: ROOF_KEYS[roofCode],
      foundationWidthFactor,
      maxHeightMeters,
      floorCount,
      seismicBraceCount,
    },
    benefitKey,
    benefitValue,
    tradeoffKey,
    tradeoffValue,
    upkeepCost,
    energyDemand,
    schoolAffinity: city.dominantSchool,
    status: 'proposed',
    createdAtMs: city.nowMs,
    decidedAtMs: 0,
  };
}

/**
 * HITL Architect Proposal: creates a reactive job tailored to live city needs
 * or harsh planetary climate/energy conditions.
 */
export function proposeReactiveJob(
  cityTelemetry: CityTelemetryInput,
  physics: PlanetaryPhysicsProfile,
  prng: DeterministicPrng,
): ReactiveJobProposal {
  const city = sanitizeCityTelemetry(cityTelemetry);
  const p = sanitizePhysicsProfile(physics);
  const token = prng.nextUint32();

  let jobKey = 'job_civic_steward';
  let categoryKey = 'job_cat_civic';
  let triggerNeedKey = 'need_balanced_growth';
  let hazardKey = 'hazard_low_routine';
  let outputKey = 'output_civic_efficiency';
  let hazardLevel = 0.18;

  if (city.magmaProximity >= 0.45 || p.surfaceTempC > 60) {
    jobKey = 'job_thermal_vent_keeper';
    categoryKey = 'job_cat_thermal_industry';
    triggerNeedKey = 'need_magma_climate';
    hazardKey = 'hazard_extreme_heat';
    outputKey = 'output_geothermal_alloy';
    hazardLevel = clampFinite(0.55 + Math.max(city.magmaProximity, (p.surfaceTempC - 60) / 140) * 0.35, 0.45, 0.96, 0.72);
  } else if (city.humidity >= 0.65 || p.fluidViscosity >= 1.8) {
    jobKey = 'job_canal_sluice_warden';
    categoryKey = 'job_cat_hydrology';
    triggerNeedKey = 'need_high_humidity_fluid';
    hazardKey = 'hazard_dense_moisture';
    outputKey = 'output_purified_water_energy';
    hazardLevel = clampFinite(0.32 + city.humidity * 0.28, 0.25, 0.78, 0.45);
  } else if (p.originEnergyDensity >= 1.5) {
    jobKey = 'job_origin_conduit_tuner';
    categoryKey = 'job_cat_dao_engineering';
    triggerNeedKey = 'need_dense_origin_energy';
    hazardKey = 'hazard_energy_feedback';
    outputKey = 'output_dao_essence';
    hazardLevel = clampFinite(0.4 + (p.originEnergyDensity - 1.3) * 0.28, 0.3, 0.88, 0.55);
  } else if (p.tectonicStability < 0.45) {
    jobKey = 'job_seismic_damper_mason';
    categoryKey = 'job_cat_structural';
    triggerNeedKey = 'need_tectonic_instability';
    hazardKey = 'hazard_ground_tremor';
    outputKey = 'output_quake_buffer';
    hazardLevel = clampFinite(0.48 + (0.45 - p.tectonicStability) * 0.65, 0.4, 0.92, 0.62);
  } else if (p.atmosphereDensity < 0.45) {
    jobKey = 'job_pressure_seal_artificer';
    categoryKey = 'job_cat_life_support';
    triggerNeedKey = 'need_thin_atmosphere';
    hazardKey = 'hazard_low_pressure';
    outputKey = 'output_sealed_air_reserve';
    hazardLevel = clampFinite(0.42 + (0.45 - p.atmosphereDensity) * 0.6, 0.35, 0.88, 0.56);
  } else if (city.economyHealth < 0.45) {
    jobKey = 'job_caravan_recovery_broker';
    categoryKey = 'job_cat_economy';
    triggerNeedKey = 'need_economy_recovery';
    hazardKey = 'hazard_market_volatility';
    outputKey = 'output_trade_surplus';
    hazardLevel = 0.24;
  } else if (city.security < 0.45) {
    jobKey = 'job_frontier_signal_scout';
    categoryKey = 'job_cat_security';
    triggerNeedKey = 'need_border_vigilance';
    hazardKey = 'hazard_raider_patrol';
    outputKey = 'output_early_warning';
    hazardLevel = 0.46;
  }

  const originMul = clampFinite(0.65 + p.originEnergyDensity * 0.3, 0.5, 1.5, 1.0);
  const outputValue = round3(clampFinite((0.14 + hazardLevel * 0.22) * originMul, 0.1, 0.72, 0.22));
  const upkeepWage = round2(clampFinite(6 + hazardLevel * 18 + prng.nextRange(-1.5, 3.0), 4, 40, 12));
  const recommendedHeadcount = Math.max(
    2,
    Math.min(48, Math.round(clampFinite(city.population / 120 + hazardLevel * 6, 2, 48, 4))),
  );

  return {
    proposalId: `job_prop_${fnv1a32Uint(`${city.cityId}:${jobKey}:${city.nowMs}:${token}`).toString(16).padStart(8, '0')}`,
    cityId: city.cityId,
    jobKey,
    categoryKey,
    archetypeKey: `job_arch_${jobKey}`,
    triggerNeedKey,
    narrativeKey: `narrative_${jobKey}_${triggerNeedKey}`,
    hazardKey,
    outputKey,
    outputValue,
    hazardLevel: round3(hazardLevel),
    upkeepWage,
    recommendedHeadcount,
    schoolAffinity: city.dominantSchool,
    status: 'proposed',
    createdAtMs: city.nowMs,
    decidedAtMs: 0,
  };
}

/**
 * Immutable HITL approval/rejection transition for emergent building proposals.
 */
export function applyBuildingProposalDecision(
  proposal: EmergentBuildingProposal,
  decision: 'approved' | 'rejected',
  decidedAtMs: number,
): EmergentBuildingProposal {
  return {
    ...proposal,
    status: decision === 'approved' ? 'approved' : 'rejected',
    decidedAtMs: sanitizeNonNegativeInt(decidedAtMs, Number.MAX_SAFE_INTEGER, proposal.createdAtMs),
  };
}

/**
 * Immutable HITL approval/rejection transition for reactive job proposals.
 */
export function applyJobProposalDecision(
  proposal: ReactiveJobProposal,
  decision: 'approved' | 'rejected',
  decidedAtMs: number,
): ReactiveJobProposal {
  return {
    ...proposal,
    status: decision === 'approved' ? 'approved' : 'rejected',
    decidedAtMs: sanitizeNonNegativeInt(decidedAtMs, Number.MAX_SAFE_INTEGER, proposal.createdAtMs),
  };
}

export function buildCityHitlStorageKey(saveId: string, realmId: string): string {
  const safeSave = typeof saveId === 'string' && saveId.trim().length > 0 ? saveId.trim() : 'default';
  const safeRealm = typeof realmId === 'string' && realmId.trim().length > 0 ? realmId.trim() : 'home';
  return `${CITY_HITL_STORAGE_PREFIX}${safeSave}_${safeRealm}`;
}

export function saveCityHitlStateToStorage(state: ScopedCityHitlState): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const key = buildCityHitlStorageKey(state.saveId, state.realmId);
      const compact: ScopedCityHitlState = {
        saveId: state.saveId,
        realmId: state.realmId,
        buildings: state.buildings.slice(-MAX_HITL_PROPOSALS_PER_SCOPE),
        jobs: state.jobs.slice(-MAX_HITL_PROPOSALS_PER_SCOPE),
      };
      window.localStorage.setItem(key, JSON.stringify(compact));
      return true;
    }
  } catch {
    // Ignore storage quota errors
  }
  return false;
}

export function loadCityHitlStateFromStorage(saveId: string, realmId: string): ScopedCityHitlState {
  const safeSave = typeof saveId === 'string' && saveId.trim().length > 0 ? saveId.trim() : 'default';
  const safeRealm = typeof realmId === 'string' && realmId.trim().length > 0 ? realmId.trim() : 'home';
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(buildCityHitlStorageKey(safeSave, safeRealm));
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ScopedCityHitlState>;
        return {
          saveId: safeSave,
          realmId: safeRealm,
          buildings: Array.isArray(parsed.buildings)
            ? parsed.buildings.slice(-MAX_HITL_PROPOSALS_PER_SCOPE)
            : [],
          jobs: Array.isArray(parsed.jobs)
            ? parsed.jobs.slice(-MAX_HITL_PROPOSALS_PER_SCOPE)
            : [],
        };
      }
    }
  } catch {
    // Recover cleanly with empty state
  }
  return { saveId: safeSave, realmId: safeRealm, buildings: [], jobs: [] };
}

export function clearCityHitlStorageForSave(saveId: string): number {
  const cleanSaveId = typeof saveId === 'string' ? saveId.trim() : '';
  if (!cleanSaveId) return 0;
  let removed = 0;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const prefix = `${CITY_HITL_STORAGE_PREFIX}${cleanSaveId}_`;
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(prefix)) keysToRemove.push(k);
      }
      for (let i = 0; i < keysToRemove.length; i += 1) {
        window.localStorage.removeItem(keysToRemove[i]);
        removed += 1;
      }
    }
  } catch {
    // Ignore storage cleanup errors
  }
  return removed;
}
