/**
 * TakvinGenesisAI (Pack 6-A) — Race Weapon Doctrine & Workshop Blueprint Engine
 *
 * - 100% pure, deterministic TypeScript; zero DOM/WebGL/eval dependencies.
 * - Isolated Sub-Seed PRNG: `(seed ^ 0xa53a9b1d) >>> 0` so core TakvinGenesisAI PRNG
 *   sequences and all prior deterministic tests remain 100% untouched.
 * - Zero `Map` or per-tick allocations inside `stepZeroAlloc()`.
 * - Evolves up to 6 active faction/race weapon doctrines driven by 4 real factors:
 *   1. 7-parameter planetary physics (`gravityG`, `atmosphereDensity`, `surfaceTempC`, `originEnergyDensity`, ...).
 *   2. Dominant Köppen climate & 5-axis generational cultural memory.
 *   3. Awakened mythical creature catalysts (`mythic_forged` upgrade tier).
 *   4. Hard numeric `powerBudget` lock (standard/masterwork <= 100, mythic_forged <= 130)
 *      with matching `upkeepCost` and explicit `weaknessKey`.
 * - Pack 6-B workshop readiness: every `RaceWeaponBlueprint` emits structured
 *   `workshopType` (`smithy | alchemy_lab | dao_atelier | arcane_loom`) and fixed
 *   3–5 `craftingStages` for autonomous workshop crafting execution.
 */

import { getClimateProfile } from './koppenClimateEngine';
import {
  IRAN_SHAHR_PHYSICS_PROFILE,
  sanitizePhysicsProfile,
  type PlanetaryPhysicsProfile,
} from './planetaryPhysicsAndWorldFactory';
import {
  DeterministicPrng,
  clampFinite,
  sanitizeNonNegativeInt,
} from './prngAndSecurity';
import {
  DEFAULT_WEAPON_POWER_BUDGET,
  MAX_WEAPON_DOCTRINES,
  MYTHIC_WEAPON_POWER_BUDGET,
  WEAPON_DOCTRINE_SUB_SEED_MASK,
  sanitizeCosmicSchoolId,
  type CompactWeaponDoctrineState,
  type CosmicSchoolId,
  type CulturalMemoryState,
  type CulturalTendencyKey,
  type FactionSummary,
  type KoppenClimateId,
  type RaceWeaponBlueprint,
  type ThermalTier,
  type WeaponArchetypeKey,
  type WeaponDoctrineSummary,
  type WeaponMaterialKey,
  type WeaponTier,
  type WeaponWeaknessKey,
  type WorkshopType,
  type CraftingStageKey,
} from './types';

export const WEAPON_DOCTRINE_CADENCE_NORMAL_TICKS = 3 as const;
export const WEAPON_DOCTRINE_CADENCE_HOT_TICKS = 6 as const;

const SMITHY_STAGES: readonly CraftingStageKey[] = Object.freeze([
  'fetch_ore',
  'smelt_furnace',
  'hammer_anvil',
  'quench_blade',
  'inspect_finish',
]);

const ALCHEMY_LAB_STAGES: readonly CraftingStageKey[] = Object.freeze([
  'gather_reagent',
  'distill_essence',
  'infuse_crucible',
  'stabilize_vial',
  'seal_finish',
]);

const DAO_ATELIER_STAGES: readonly CraftingStageKey[] = Object.freeze([
  'align_node',
  'carve_sigil',
  'channel_origin',
  'harmonize_core',
  'inspect_finish',
]);

const ARCANE_LOOM_STAGES: readonly CraftingStageKey[] = Object.freeze([
  'spin_filament',
  'weave_matrix',
  'imbue_catalyst',
  'temper_frame',
  'inspect_finish',
]);

const WORKSHOP_STAGES_BY_TYPE: Readonly<Record<WorkshopType, readonly CraftingStageKey[]>> =
  Object.freeze({
    smithy: SMITHY_STAGES,
    alchemy_lab: ALCHEMY_LAB_STAGES,
    dao_atelier: DAO_ATELIER_STAGES,
    arcane_loom: ARCANE_LOOM_STAGES,
  });

const DEFAULT_CULTURAL_MEMORY: CulturalMemoryState = Object.freeze({
  desert_engineering: 0.2,
  maritime_trade: 0.2,
  alpine_resilience: 0.2,
  volcanic_forging: 0.15,
  origin_mysticism: 0.15,
  generationCount: 1,
  survivedCrisesCount: 0,
  dominantTendency: 'maritime_trade',
});

export interface RaceWeaponDoctrineInitOptions {
  readonly seed: number;
  readonly realmId: string;
  readonly physics?: PlanetaryPhysicsProfile;
  readonly dominantClimateId?: KoppenClimateId;
  readonly factions?: readonly FactionSummary[];
}

export interface WeaponDoctrineStepInput {
  readonly tick: number;
  readonly thermalTier: ThermalTier;
  readonly dominantClimateId: KoppenClimateId;
  readonly culturalMemory: CulturalMemoryState;
  readonly physics?: PlanetaryPhysicsProfile;
  readonly activeCatalystKey: string | null;
  readonly factions?: readonly FactionSummary[];
}

function round2(value: number): number {
  return Math.round(clampFinite(value, 0, 1000, 0) * 100) / 100;
}

function pickArchetype(
  physics: PlanetaryPhysicsProfile,
  climateId: KoppenClimateId,
  culturalAffinity: CulturalTendencyKey,
  preferredSchool: CosmicSchoolId,
  factionIdx: number,
  roll: number,
): WeaponArchetypeKey {
  // 1. Extreme planetary physics dominate survival doctrine
  if (physics.gravityG > 1.4) {
    return 'heavy_kinetic';
  }
  if (physics.surfaceTempC > 55 || climateId === 30) {
    return 'volcanic_blade';
  }
  if (physics.atmosphereDensity < 0.45 || physics.gravityG < 0.78) {
    return 'precision_ranged';
  }

  // 2. Culture & climate specialization on temperate / moderate worlds
  if (culturalAffinity === 'volcanic_forging') {
    return 'volcanic_blade';
  }
  if (culturalAffinity === 'desert_engineering' || (climateId >= 3 && climateId <= 6)) {
    return 'mechanical_light';
  }
  if (
    physics.originEnergyDensity >= 1.65 ||
    (physics.originEnergyDensity >= 1.35 && culturalAffinity === 'origin_mysticism') ||
    (physics.originEnergyDensity >= 1.35 && (preferredSchool === 2 || preferredSchool === 3) && factionIdx % 2 === 1)
  ) {
    return 'dao_resonance';
  }

  // 3. Controlled temperate diversity
  if (factionIdx % 3 === 1 && roll > 0.45) {
    return 'mechanical_light';
  }
  if (factionIdx % 3 === 2 && roll > 0.5 && physics.originEnergyDensity >= 1.2) {
    return 'dao_resonance';
  }
  return 'balanced_martial';
}

function pickWeaponItemKey(archetype: WeaponArchetypeKey, variantBit: number): string {
  const b = variantBit & 1;
  switch (archetype) {
    case 'heavy_kinetic':
      return b === 0 ? 'wpn_granite_maul' : 'wpn_iron_halberd';
    case 'precision_ranged':
      return b === 0 ? 'wpn_zephyr_arbalest' : 'wpn_horizon_lance';
    case 'dao_resonance':
      return b === 0 ? 'wpn_origin_staff' : 'wpn_dao_saber';
    case 'volcanic_blade':
      return b === 0 ? 'wpn_basalt_scimitar' : 'wpn_ember_glaive';
    case 'mechanical_light':
      return b === 0 ? 'wpn_dune_repeater' : 'wpn_clockwork_chakram';
    case 'balanced_martial':
    default:
      return b === 0 ? 'wpn_iran_shamshir' : 'wpn_composite_bow';
  }
}

function pickWorkshopType(
  archetype: WeaponArchetypeKey,
  mythicForged: boolean,
  preferredSchool: CosmicSchoolId,
): WorkshopType {
  if (archetype === 'dao_resonance') return 'dao_atelier';
  if (archetype === 'mechanical_light') return 'alchemy_lab';
  if (mythicForged && (preferredSchool === 2 || preferredSchool === 3)) return 'arcane_loom';
  if (archetype === 'precision_ranged' && preferredSchool === 3) return 'arcane_loom';
  return 'smithy';
}

function pickMaterialKey(
  archetype: WeaponArchetypeKey,
  physics: PlanetaryPhysicsProfile,
  climateId: KoppenClimateId,
  mythicForged: boolean,
): WeaponMaterialKey {
  if (mythicForged) return 'mat_mythic_catalyst_alloy';
  if (archetype === 'volcanic_blade' || physics.surfaceTempC > 55 || climateId === 30) {
    return 'mat_basalt_obsidian';
  }
  if (physics.surfaceTempC < -15 || climateId === 28 || climateId === 29) {
    return 'mat_cryo_steel';
  }
  if (archetype === 'dao_resonance') {
    return 'mat_origin_crystal';
  }
  if (archetype === 'precision_ranged') {
    return 'mat_feather_composite';
  }
  if (archetype === 'heavy_kinetic') {
    return 'mat_compressed_alloy';
  }
  return 'mat_tempered_bronze';
}

function pickWeaknessKey(archetype: WeaponArchetypeKey, mythicForged: boolean): WeaponWeaknessKey {
  if (mythicForged && archetype === 'dao_resonance') return 'weak_energy_backlash';
  switch (archetype) {
    case 'heavy_kinetic':
      return 'weak_high_stamina_cost';
    case 'precision_ranged':
      return 'weak_wind_interference';
    case 'dao_resonance':
      return 'weak_energy_backlash';
    case 'volcanic_blade':
      return 'weak_cold_brittleness';
    case 'mechanical_light':
      return 'weak_fragile_maintenance';
    case 'balanced_martial':
    default:
      return 'weak_balanced_upkeep';
  }
}

/**
 * Computes integer ratings strictly summing to <= `budget`.
 */
function allocateBudgetRatings(
  archetype: WeaponArchetypeKey,
  budget: number,
  originEnergyDensity: number,
): {
  readonly damageRating: number;
  readonly rangeRating: number;
  readonly precisionRating: number;
  readonly resonanceRating: number;
  readonly totalPowerCost: number;
} {
  let wDmg = 0.3;
  let wRng = 0.2;
  let wPrc = 0.25;
  let wRes = 0.25;

  switch (archetype) {
    case 'heavy_kinetic':
      wDmg = 0.5;
      wRng = 0.12;
      wPrc = 0.2;
      wRes = 0.18;
      break;
    case 'precision_ranged':
      wDmg = 0.22;
      wRng = 0.38;
      wPrc = 0.28;
      wRes = 0.12;
      break;
    case 'dao_resonance':
      wDmg = 0.22;
      wRng = 0.2;
      wPrc = 0.18;
      wRes = 0.4;
      break;
    case 'volcanic_blade':
      wDmg = 0.44;
      wRng = 0.14;
      wPrc = 0.2;
      wRes = 0.22;
      break;
    case 'mechanical_light':
      wDmg = 0.24;
      wRng = 0.3;
      wPrc = 0.32;
      wRes = 0.14;
      break;
    case 'balanced_martial':
    default:
      wDmg = 0.32;
      wRng = 0.22;
      wPrc = 0.26;
      wRes = 0.2;
      break;
  }

  // Slight deterministic tilt from origin energy density, clamped inside budget
  const energyTilt = clampFinite((originEnergyDensity - 1.0) * 0.04, -0.04, 0.06, 0);
  const targetTotal = Math.max(
    40,
    Math.min(budget, Math.floor(budget * clampFinite(0.9 + energyTilt * 0.5, 0.82, 0.99, 0.92))),
  );

  const damageRating = Math.max(5, Math.floor(targetTotal * wDmg));
  const rangeRating = Math.max(5, Math.floor(targetTotal * wRng));
  const precisionRating = Math.max(5, Math.floor(targetTotal * wPrc));
  let resonanceRating = Math.max(5, Math.floor(targetTotal * wRes));

  // Hard cap clamp so exact sum is guaranteed <= budget
  let total = damageRating + rangeRating + precisionRating + resonanceRating;
  if (total > budget) {
    resonanceRating = Math.max(0, resonanceRating - (total - budget));
    total = damageRating + rangeRating + precisionRating + resonanceRating;
  }

  return {
    damageRating,
    rangeRating,
    precisionRating,
    resonanceRating,
    totalPowerCost: total,
  };
}

export class RaceWeaponDoctrineEngine {
  public readonly baseSeed: number;
  public readonly subSeed: number;
  public readonly realmId: string;

  private readonly prng: DeterministicPrng;
  private readonly basePhysics: PlanetaryPhysicsProfile;
  private readonly blueprints: RaceWeaponBlueprint[] = [];
  private readonly archetypeRolls = new Float32Array(MAX_WEAPON_DOCTRINES);
  private readonly variantBits = new Uint8Array(MAX_WEAPON_DOCTRINES);

  private activeCount = 0;
  private mythicMask = 0;
  private evolutionVersion = 1;
  private lastCatalystKey: string | null = null;
  private lastTick = 0;

  private readonly summaryScratch: {
    activeDoctrineCount: number;
    dominantArchetype: WeaponArchetypeKey;
    dominantWorkshop: WorkshopType;
    mythicForgedCount: number;
    maxTotalPowerCost: number;
    maxPowerBudget: number;
    budgetCompliant: boolean;
    lastCatalystKey: string | null;
  } = {
    activeDoctrineCount: 0,
    dominantArchetype: 'balanced_martial',
    dominantWorkshop: 'smithy',
    mythicForgedCount: 0,
    maxTotalPowerCost: 0,
    maxPowerBudget: DEFAULT_WEAPON_POWER_BUDGET,
    budgetCompliant: true,
    lastCatalystKey: null,
  };

  constructor(options: RaceWeaponDoctrineInitOptions) {
    this.baseSeed = sanitizeNonNegativeInt(options.seed, 0xffffffff, 1337);
    this.subSeed = (this.baseSeed ^ WEAPON_DOCTRINE_SUB_SEED_MASK) >>> 0;
    this.realmId =
      typeof options.realmId === 'string' && options.realmId.trim().length > 0
        ? options.realmId.trim()
        : 'home';
    this.prng = new DeterministicPrng(this.subSeed);
    this.basePhysics = sanitizePhysicsProfile(options.physics ?? IRAN_SHAHR_PHYSICS_PROFILE);

    for (let i = 0; i < MAX_WEAPON_DOCTRINES; i += 1) {
      this.archetypeRolls[i] = this.prng.next();
      this.variantBits[i] = this.prng.nextInt(0, 2);
    }

    const climateId = sanitizeNonNegativeInt(options.dominantClimateId, 32, 7);
    this.rebuildDoctrines(
      this.basePhysics,
      climateId,
      DEFAULT_CULTURAL_MEMORY,
      null,
      options.factions,
    );
  }

  private buildFallbackFactions(count: number): readonly FactionSummary[] {
    const safeCount = Math.max(1, Math.min(MAX_WEAPON_DOCTRINES, count));
    const cultKeys: readonly CulturalTendencyKey[] = [
      'maritime_trade',
      'volcanic_forging',
      'desert_engineering',
      'origin_mysticism',
      'alpine_resilience',
      'maritime_trade',
    ];
    const out: FactionSummary[] = new Array<FactionSummary>(safeCount);
    for (let i = 0; i < safeCount; i += 1) {
      out[i] = {
        factionId: `faction_${this.realmId}_${i}`,
        raceIndex: i,
        raceId: `race_${i}`,
        archetypeKey: 'race_arch_stone_wardens',
        climateAdaptKey: 'adapt_climate_temperate',
        preferredSchool: sanitizeCosmicSchoolId(i % 4, 0),
        culturalAffinity: cultKeys[i % cultKeys.length],
        storyProtected: i === 0,
        power: 0.6,
        stability: 0.7,
        warExhaustion: 0,
        playerAffinity: 0.2,
        playerStance: 'neutral',
        eliminated: false,
        rebuildingMediation: false,
        defeatCount: 0,
      };
    }
    return out;
  }

  private rebuildDoctrines(
    physics: PlanetaryPhysicsProfile,
    climateId: KoppenClimateId,
    culturalMemory: CulturalMemoryState,
    catalystKey: string | null,
    factions?: readonly FactionSummary[],
  ): void {
    const safeFactions =
      Array.isArray(factions) && factions.length > 0
        ? factions
        : this.buildFallbackFactions(MAX_WEAPON_DOCTRINES);
    const count = Math.min(MAX_WEAPON_DOCTRINES, safeFactions.length);
    const hasCatalyst = typeof catalystKey === 'string' && catalystKey.trim().length > 0;
    const cleanCatalyst = hasCatalyst ? catalystKey!.trim() : null;
    const domCulture = culturalMemory?.dominantTendency ?? 'maritime_trade';
    const climateGroup = getClimateProfile(climateId).group;

    this.blueprints.length = 0;
    let nextMythicMask = 0;

    for (let i = 0; i < count; i += 1) {
      const f = safeFactions[i];
      const culture =
        i === 0 && domCulture ? domCulture : (f.culturalAffinity ?? domCulture);
      const school = sanitizeCosmicSchoolId(f.preferredSchool, 0);

      const archetypeKey = pickArchetype(
        physics,
        climateId,
        culture,
        school,
        i,
        this.archetypeRolls[i],
      );

      // Unlock mythic_forged tier when awakened mythical catalyst is available
      const isMythicSlot = hasCatalyst && (i < 2 || (this.mythicMask & (1 << i)) !== 0);
      const mythicForged = isMythicSlot;
      if (mythicForged) {
        nextMythicMask |= 1 << i;
      }

      const tier: WeaponTier = mythicForged
        ? 'mythic_forged'
        : culturalMemory.generationCount >= 3 || climateGroup === 'X'
          ? 'masterwork'
          : 'standard';

      const powerBudget = mythicForged
        ? MYTHIC_WEAPON_POWER_BUDGET
        : DEFAULT_WEAPON_POWER_BUDGET;

      const ratings = allocateBudgetRatings(archetypeKey, powerBudget, physics.originEnergyDensity);
      const workshopType = pickWorkshopType(archetypeKey, mythicForged, school);
      const craftingStages = WORKSHOP_STAGES_BY_TYPE[workshopType];
      const materialKey = pickMaterialKey(archetypeKey, physics, climateId, mythicForged);
      const weaknessKey = pickWeaknessKey(archetypeKey, mythicForged);
      const weaponKey = pickWeaponItemKey(archetypeKey, this.variantBits[i]);
      const upkeepCost = round2(
        clampFinite(
          2.0 + ratings.totalPowerCost * 0.065 + (mythicForged ? 3.5 : 0) + (physics.gravityG > 1.4 ? 0.8 : 0),
          1.5,
          20,
          6,
        ),
      );

      this.blueprints.push({
        doctrineId: `wpn_doc_${this.realmId}_${i}`,
        factionId: f.factionId,
        raceIndex: sanitizeNonNegativeInt(f.raceIndex, 99, i),
        weaponKey,
        archetypeKey,
        materialKey,
        preferredSchool: school,
        culturalAffinity: culture,
        tier,
        mythicForged,
        catalystKey: mythicForged ? cleanCatalyst : null,
        workshopType,
        craftingStages,
        powerBudget,
        damageRating: ratings.damageRating,
        rangeRating: ratings.rangeRating,
        precisionRating: ratings.precisionRating,
        resonanceRating: ratings.resonanceRating,
        totalPowerCost: ratings.totalPowerCost,
        upkeepCost,
        weaknessKey,
      });
    }

    this.activeCount = count;
    this.mythicMask = nextMythicMask;
    this.lastCatalystKey = cleanCatalyst;
    this.syncSummaryScratch();
  }

  private syncSummaryScratch(): void {
    let mythicCount = 0;
    let maxCost = 0;
    let maxBudget: number = DEFAULT_WEAPON_POWER_BUDGET;
    let budgetOk = true;

    // Tally dominant archetype & workshop without allocating Maps (fixed index counters)
    let arch0 = 0, arch1 = 0, arch2 = 0, arch3 = 0, arch4 = 0, arch5 = 0;
    let ws0 = 0, ws1 = 0, ws2 = 0, ws3 = 0;

    for (let i = 0; i < this.blueprints.length; i += 1) {
      const bp = this.blueprints[i];
      if (bp.mythicForged) mythicCount += 1;
      if (bp.totalPowerCost > maxCost) maxCost = bp.totalPowerCost;
      if (bp.powerBudget > maxBudget) maxBudget = bp.powerBudget;
      if (
        !Number.isFinite(bp.totalPowerCost) ||
        bp.totalPowerCost > bp.powerBudget ||
        bp.powerBudget > MYTHIC_WEAPON_POWER_BUDGET
      ) {
        budgetOk = false;
      }

      switch (bp.archetypeKey) {
        case 'heavy_kinetic': arch0 += 1; break;
        case 'precision_ranged': arch1 += 1; break;
        case 'dao_resonance': arch2 += 1; break;
        case 'volcanic_blade': arch3 += 1; break;
        case 'mechanical_light': arch4 += 1; break;
        default: arch5 += 1; break;
      }

      switch (bp.workshopType) {
        case 'smithy': ws0 += 1; break;
        case 'alchemy_lab': ws1 += 1; break;
        case 'dao_atelier': ws2 += 1; break;
        default: ws3 += 1; break;
      }
    }

    const archCounts = [arch0, arch1, arch2, arch3, arch4, arch5];
    const archKeys: readonly WeaponArchetypeKey[] = [
      'heavy_kinetic',
      'precision_ranged',
      'dao_resonance',
      'volcanic_blade',
      'mechanical_light',
      'balanced_martial',
    ];
    let bestArchIdx = 0;
    for (let i = 1; i < archCounts.length; i += 1) {
      if (archCounts[i] > archCounts[bestArchIdx]) bestArchIdx = i;
    }

    const wsCounts = [ws0, ws1, ws2, ws3];
    const wsKeys: readonly WorkshopType[] = ['smithy', 'alchemy_lab', 'dao_atelier', 'arcane_loom'];
    let bestWsIdx = 0;
    for (let i = 1; i < wsCounts.length; i += 1) {
      if (wsCounts[i] > wsCounts[bestWsIdx]) bestWsIdx = i;
    }

    this.summaryScratch.activeDoctrineCount = this.blueprints.length;
    this.summaryScratch.dominantArchetype = archKeys[bestArchIdx];
    this.summaryScratch.dominantWorkshop = wsKeys[bestWsIdx];
    this.summaryScratch.mythicForgedCount = mythicCount;
    this.summaryScratch.maxTotalPowerCost = maxCost;
    this.summaryScratch.maxPowerBudget = maxBudget;
    this.summaryScratch.budgetCompliant = budgetOk;
    this.summaryScratch.lastCatalystKey = this.lastCatalystKey;
  }

  /**
   * Zero-allocation doctrine check/evolution. Only rebuilds blueprint array when
   * catalyst unlocks or generation/evolution cadence genuinely shifts.
   */
  public stepZeroAlloc(input: WeaponDoctrineStepInput): WeaponDoctrineSummary {
    const tick = sanitizeNonNegativeInt(input.tick, Number.MAX_SAFE_INTEGER, this.lastTick + 1);
    this.lastTick = tick;

    const cleanCatalyst =
      typeof input.activeCatalystKey === 'string' && input.activeCatalystKey.trim().length > 0
        ? input.activeCatalystKey.trim()
        : null;

    const catalystChanged = cleanCatalyst !== this.lastCatalystKey;
    const evolveInterval = input.thermalTier === 'hot' ? 48 : 24;
    const shouldEvolve =
      catalystChanged || (tick > 0 && tick % evolveInterval === 0);

    if (shouldEvolve) {
      const phys = input.physics ? sanitizePhysicsProfile(input.physics) : this.basePhysics;
      const climateId = sanitizeNonNegativeInt(input.dominantClimateId, 32, 7);
      this.evolutionVersion += 1;
      this.rebuildDoctrines(
        phys,
        climateId,
        input.culturalMemory ?? DEFAULT_CULTURAL_MEMORY,
        cleanCatalyst,
        input.factions,
      );
    }

    return this.summaryScratch;
  }

  public getDoctrines(): readonly RaceWeaponBlueprint[] {
    return this.blueprints.map((bp) => ({
      ...bp,
      craftingStages: [...bp.craftingStages],
    }));
  }

  public getDoctrineForFaction(factionIdOrIndex: string | number): RaceWeaponBlueprint | null {
    if (typeof factionIdOrIndex === 'number' && Number.isFinite(factionIdOrIndex)) {
      const idx = Math.floor(factionIdOrIndex);
      if (idx >= 0 && idx < this.blueprints.length) {
        const bp = this.blueprints[idx];
        return { ...bp, craftingStages: [...bp.craftingStages] };
      }
      return null;
    }
    if (typeof factionIdOrIndex === 'string') {
      for (let i = 0; i < this.blueprints.length; i += 1) {
        if (this.blueprints[i].factionId === factionIdOrIndex) {
          const bp = this.blueprints[i];
          return { ...bp, craftingStages: [...bp.craftingStages] };
        }
      }
    }
    return null;
  }

  /**
   * Returns cloned weapon blueprints matched to `workshopType` (Pack 6-B).
   * If the current planet has no primary faction doctrine assigned to `workshopType`,
   * adapts real faction doctrine(s) deterministically without consuming PRNG.
   */
  public getBlueprintsForWorkshop(workshopType: WorkshopType): readonly RaceWeaponBlueprint[] {
    const targetStages = WORKSHOP_STAGES_BY_TYPE[workshopType] ?? SMITHY_STAGES;
    const matched: RaceWeaponBlueprint[] = [];
    for (let i = 0; i < this.blueprints.length; i += 1) {
      const bp = this.blueprints[i];
      if (bp.workshopType === workshopType) {
        matched.push({
          ...bp,
          craftingStages: [...bp.craftingStages],
        });
      }
    }
    if (matched.length > 0) {
      return matched;
    }
    if (this.blueprints.length > 0) {
      const base = this.blueprints[0];
      return [
        {
          ...base,
          workshopType,
          craftingStages: [...targetStages],
        },
      ];
    }
    return [];
  }

  public getSummary(): WeaponDoctrineSummary {
    return { ...this.summaryScratch };
  }

  public getEvolutionVersion(): number {
    return this.evolutionVersion;
  }

  public exportCompactState(): CompactWeaponDoctrineState {
    return {
      prngState: this.prng.getState(),
      activeCount: this.activeCount,
      mythicMask: this.mythicMask,
      evolutionVersion: this.evolutionVersion,
      lastCatalystKey: this.lastCatalystKey,
      lastTick: this.lastTick,
    };
  }

  public importCompactState(
    raw: CompactWeaponDoctrineState | null | undefined,
    factions?: readonly FactionSummary[],
    dominantClimateId: KoppenClimateId = 7,
  ): boolean {
    if (!raw || typeof raw !== 'object') return false;
    this.prng.setState(sanitizeNonNegativeInt(raw.prngState, 0xffffffff, this.subSeed));
    this.mythicMask = sanitizeNonNegativeInt(raw.mythicMask, 0x3f, 0);
    this.evolutionVersion = Math.max(1, sanitizeNonNegativeInt(raw.evolutionVersion, 1_000_000, 1));
    this.lastTick = sanitizeNonNegativeInt(raw.lastTick, Number.MAX_SAFE_INTEGER, 0);
    const cat =
      typeof raw.lastCatalystKey === 'string' && raw.lastCatalystKey.trim().length > 0
        ? raw.lastCatalystKey.trim()
        : null;
    this.rebuildDoctrines(
      this.basePhysics,
      sanitizeNonNegativeInt(dominantClimateId, 32, 7),
      DEFAULT_CULTURAL_MEMORY,
      cat,
      factions,
    );
    return true;
  }
}
