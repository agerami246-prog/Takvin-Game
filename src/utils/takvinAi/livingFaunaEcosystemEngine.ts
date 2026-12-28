/**
 * TakvinGenesisAI (Pack 6-A) — Living 3-Layer Fauna Ecosystem Engine
 *
 * - 100% pure, deterministic TypeScript; zero DOM/WebGL/eval dependencies.
 * - Isolated Sub-Seed PRNG: `(seed ^ 0x6c8e9cf5) >>> 0` so core TakvinGenesisAI PRNG
 *   sequences and all prior deterministic tests remain 100% untouched.
 * - Zero `Map` or per-tick allocations inside `stepZeroAlloc()`.
 * - Manages 3 distinct ecological layers per planet:
 *   1. Domestic (`domestic`): daily cycle, city symbiosis, base resource yields
 *      (wool, milk, haul capacity), hard Anti-Extinction Floor.
 *   2. Wild (`wild`): damped Lotka-Volterra predator-prey dynamics with carrying
 *      capacity, climate/magma migration, and territorial pressure.
 *   3. Mythical (`mythical`): 1-2 rare signature species tied to `originEnergyDensity`
 *      and Dao laws; progresses `dormant -> stirring -> awakened` and emits
 *      rare `mythicalCatalystKey` reagents for mythic weapon forging.
 * - Hard Anti-Soft-Lock & Canon Guard: wild and mythical creatures NEVER attack
 *   player cities while `economyHealth < 0.25` or `mainStoryBeatActive === true`,
 *   and NEVER eliminate `storyProtected` factions.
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
  DOMESTIC_ANTI_EXTINCTION_FLOOR,
  FAUNA_BEHAVIOR_STATES,
  FAUNA_DOMESTIC_RESOURCE_KEYS,
  FAUNA_DOMESTIC_SPECIES_KEYS,
  FAUNA_MYTHICAL_SPECIES_KEYS,
  FAUNA_SUB_SEED_MASK,
  FAUNA_WILD_PREDATOR_KEYS,
  FAUNA_WILD_PREY_KEYS,
  MAX_MYTHICAL_SPECIES,
  MYTHICAL_CATALYST_KEYS,
  MYTHICAL_STATES,
  type CompactFaunaState,
  type FaunaBehaviorState,
  type FaunaEcosystemSummary,
  type KoppenClimateId,
  type MythicalState,
  type ThermalTier,
} from './types';

export const FAUNA_CADENCE_NORMAL_TICKS = 3 as const;
export const FAUNA_CADENCE_HOT_TICKS = 6 as const;
export const WILD_PREY_MIN_FLOOR = 4 as const;
export const WILD_PREDATOR_MIN_FLOOR = 2 as const;
export const MAX_DOMESTIC_POP = 600 as const;
export const MAX_WILD_PREY_POP = 320 as const;
export const MAX_WILD_PREDATOR_POP = 110 as const;
export const FAUNA_SOFT_LOCK_ECONOMY_THRESHOLD = 0.25 as const;

export const MYTHICAL_STIRRING_THRESHOLD = 0.35 as const;
export const MYTHICAL_AWAKENED_THRESHOLD = 0.72 as const;

const BEHAVIOR_GRAZING = 0 as const;
const BEHAVIOR_MIGRATING = 1 as const;
const BEHAVIOR_HUNTING = 2 as const;
const BEHAVIOR_NESTING = 3 as const;
const BEHAVIOR_DORMANT = 4 as const;
const BEHAVIOR_AWAKENED = 5 as const;
const BEHAVIOR_SHELTERING = 6 as const;

const MYTH_STATE_DORMANT = 0 as const;
const MYTH_STATE_STIRRING = 1 as const;
const MYTH_STATE_AWAKENED = 2 as const;

export interface FaunaEcosystemInitOptions {
  readonly seed: number;
  readonly realmId: string;
  readonly physics?: PlanetaryPhysicsProfile;
  readonly dominantClimateId?: KoppenClimateId;
  readonly isIranShahr?: boolean;
}

export interface FaunaStepInput {
  readonly tick: number;
  readonly nowMs: number;
  readonly thermalTier: ThermalTier;
  readonly economyHealth: number;
  readonly cityCount: number;
  readonly population: number;
  readonly dominantClimateId: KoppenClimateId;
  readonly physics?: PlanetaryPhysicsProfile;
  readonly magmaHazardRatio?: number;
  readonly nesyanPresence?: number;
  readonly daoLawFactor?: number;
  readonly mainStoryBeatActive?: boolean;
  readonly predatorPressureOverride?: number;
}

export interface FaunaLayerDescriptor {
  readonly layer: 'domestic' | 'wild' | 'mythical';
  readonly speciesKey: string;
  readonly count: number;
  readonly behavior: FaunaBehaviorState;
  readonly resourceOrCatalystKey: string;
}

function behaviorCodeToString(code: number): FaunaBehaviorState {
  if (code >= 0 && code < FAUNA_BEHAVIOR_STATES.length) {
    return FAUNA_BEHAVIOR_STATES[code];
  }
  return 'grazing';
}

function sanitizeBehaviorCode(code: unknown, fallback: number): number {
  if (typeof code === 'number' && Number.isFinite(code)) {
    const idx = Math.floor(code);
    if (idx >= 0 && idx < FAUNA_BEHAVIOR_STATES.length) return idx;
  }
  return fallback;
}

function mythStateCodeToString(code: number): MythicalState {
  if (code >= 0 && code < MYTHICAL_STATES.length) {
    return MYTHICAL_STATES[code];
  }
  return 'dormant';
}

function sanitizeMythStateCode(code: unknown, fallback: number): number {
  if (typeof code === 'number' && Number.isFinite(code)) {
    const idx = Math.floor(code);
    if (idx >= 0 && idx < MYTHICAL_STATES.length) return idx;
  }
  return fallback;
}

function round3(value: number): number {
  return Math.round(clampFinite(value, -10000, 10000, 0) * 1000) / 1000;
}

function round2(value: number): number {
  return Math.round(clampFinite(value, 0, 10000, 0) * 100) / 100;
}

export class LivingFaunaEcosystemEngine {
  public readonly baseSeed: number;
  public readonly subSeed: number;
  public readonly realmId: string;
  public readonly isIranShahr: boolean;

  private readonly prng: DeterministicPrng;
  private readonly basePhysics: PlanetaryPhysicsProfile;

  // Fixed species selections (deterministic per planet & sub-seed)
  private readonly domesticSpeciesKey: string;
  private readonly domesticResourceKey: string;
  private readonly wildPreySpeciesKey: string;
  private readonly wildPredatorSpeciesKey: string;
  private readonly mythicalCount: number;
  private readonly mythicalSpeciesKeys: [string, string];
  private readonly mythicalCatalystKeys: [string, string];

  // Pre-allocated typed buffers (ZERO per-tick allocations)
  private readonly layerBehaviorCodes = new Uint8Array(3);
  private readonly mythicalAwakening = new Float32Array(MAX_MYTHICAL_SPECIES);
  private readonly mythicalStateCodes = new Uint8Array(MAX_MYTHICAL_SPECIES);
  private readonly mythicalCatalystReady = new Uint8Array(MAX_MYTHICAL_SPECIES);

  private domesticPop: number;
  private domesticResourceYield = 0;
  private wildPreyPop: number;
  private wildPredatorPop: number;
  private wildCityAttackThisTick = false;
  private mythicalCityAttackThisTick = false;
  private blockedAttacksByGuard = 0;
  private lastTick = 0;

  // Pre-allocated summary object (read via getSummary() to return immutable copy if needed)
  private readonly summaryScratch = {
    domesticPop: 0,
    domesticSpeciesKey: '',
    domesticResourceKey: '',
    domesticResourceYield: 0,
    domesticBehavior: 'grazing' as FaunaBehaviorState,
    wildPreyPop: 0,
    wildPredatorPop: 0,
    wildPreySpeciesKey: '',
    wildPredatorSpeciesKey: '',
    wildBehavior: 'grazing' as FaunaBehaviorState,
    mythicalCount: 1,
    mythicalPrimarySpeciesKey: '',
    mythicalState: 'dormant' as MythicalState,
    mythicalAwakeningProgress: 0,
    mythicalBehavior: 'dormant' as FaunaBehaviorState,
    awakenedMythicalCount: 0,
    activeCatalystKey: null as string | null,
    wildCityAttackThisTick: false,
    mythicalCityAttackThisTick: false,
    blockedAttacksByGuard: 0,
  };

  constructor(options: FaunaEcosystemInitOptions) {
    this.baseSeed = sanitizeNonNegativeInt(options.seed, 0xffffffff, 1337);
    this.subSeed = (this.baseSeed ^ FAUNA_SUB_SEED_MASK) >>> 0;
    this.realmId =
      typeof options.realmId === 'string' && options.realmId.trim().length > 0
        ? options.realmId.trim()
        : 'home';
    const normalizedRealm = this.realmId.toLowerCase();
    this.isIranShahr =
      Boolean(options.isIranShahr) ||
      normalizedRealm === 'seed_23' ||
      normalizedRealm === 'iran_shahr' ||
      normalizedRealm === 'home';

    this.prng = new DeterministicPrng(this.subSeed);
    this.basePhysics = sanitizePhysicsProfile(options.physics ?? IRAN_SHAHR_PHYSICS_PROFILE);
    const climateId = options.dominantClimateId ?? (this.isIranShahr ? 7 : 13);
    const climateGroup = getClimateProfile(climateId).group;

    // 1. Select Domestic species matched to climate & physics
    let domIdx = this.prng.nextInt(0, FAUNA_DOMESTIC_SPECIES_KEYS.length);
    if (this.basePhysics.surfaceTempC > 55 || climateGroup === 'X') {
      domIdx = 4; // ember_goat
    } else if (this.basePhysics.surfaceTempC < -10 || climateGroup === 'E' || climateGroup === 'D') {
      domIdx = 3; // frost_yak
    } else if (climateGroup === 'B') {
      domIdx = 2; // pack_camel
    } else if (climateGroup === 'A') {
      domIdx = 5; // reed_buffalo
    } else if (this.isIranShahr) {
      domIdx = this.prng.next() < 0.5 ? 0 : 1; // wool_ram or milk_aurochs
    }
    this.domesticSpeciesKey = FAUNA_DOMESTIC_SPECIES_KEYS[domIdx];
    this.domesticResourceKey =
      FAUNA_DOMESTIC_RESOURCE_KEYS[domIdx % FAUNA_DOMESTIC_RESOURCE_KEYS.length];

    // 2. Select Wild Prey & Predator species matched to climate & physics
    let preyIdx = this.prng.nextInt(0, FAUNA_WILD_PREY_KEYS.length);
    let predIdx = this.prng.nextInt(0, FAUNA_WILD_PREDATOR_KEYS.length);
    if (this.basePhysics.surfaceTempC > 55 || climateGroup === 'X') {
      preyIdx = 2; // ash_hare
      predIdx = 1; // magma_jackal
    } else if (this.basePhysics.surfaceTempC < -10 || climateGroup === 'E') {
      preyIdx = 3; // tundra_stag
      predIdx = 2; // glacier_lynx
    } else if (climateGroup === 'A') {
      preyIdx = 0; // steppe_gazelle
      predIdx = 3; // marsh_stalker
    } else if (this.basePhysics.gravityG > 1.45) {
      preyIdx = 1; // ridge_ibex
      predIdx = 0; // canyon_wolf
    }
    this.wildPreySpeciesKey = FAUNA_WILD_PREY_KEYS[preyIdx];
    this.wildPredatorSpeciesKey = FAUNA_WILD_PREDATOR_KEYS[predIdx];

    // 3. Select 1 or 2 rare Mythical species tied to originEnergyDensity & climate
    this.mythicalCount =
      this.basePhysics.originEnergyDensity >= 1.35 || this.isIranShahr ? MAX_MYTHICAL_SPECIES : 1;

    let myth0Idx = this.prng.nextInt(0, FAUNA_MYTHICAL_SPECIES_KEYS.length);
    if (this.isIranShahr) {
      myth0Idx = 0; // simorgh_ember heritage affinity
    } else if (this.basePhysics.surfaceTempC > 55) {
      myth0Idx = 1; // azhdeha_basalt
    } else if (this.basePhysics.surfaceTempC < -15) {
      myth0Idx = 2; // frost_leviathan
    } else if (this.basePhysics.originEnergyDensity >= 1.75) {
      myth0Idx = 3; // origin_stag
    } else if (this.basePhysics.gravityG < 0.78) {
      myth0Idx = 4; // zephyr_griffin
    }
    const myth1Idx = (myth0Idx + 1 + this.prng.nextInt(0, FAUNA_MYTHICAL_SPECIES_KEYS.length - 1)) % FAUNA_MYTHICAL_SPECIES_KEYS.length;

    this.mythicalSpeciesKeys = [
      FAUNA_MYTHICAL_SPECIES_KEYS[myth0Idx],
      FAUNA_MYTHICAL_SPECIES_KEYS[myth1Idx],
    ];
    this.mythicalCatalystKeys = [
      MYTHICAL_CATALYST_KEYS[myth0Idx],
      MYTHICAL_CATALYST_KEYS[myth1Idx],
    ];

    // Initial balanced populations
    this.domesticPop = clampFinite(
      Math.round(52 + this.prng.nextRange(0, 32)),
      DOMESTIC_ANTI_EXTINCTION_FLOOR,
      MAX_DOMESTIC_POP,
      64,
    );
    this.wildPreyPop = clampFinite(
      Math.round(78 + this.prng.nextRange(0, 44)),
      WILD_PREY_MIN_FLOOR,
      MAX_WILD_PREY_POP,
      96,
    );
    this.wildPredatorPop = clampFinite(
      Math.round(14 + this.prng.nextRange(0, 10)),
      WILD_PREDATOR_MIN_FLOOR,
      MAX_WILD_PREDATOR_POP,
      18,
    );

    // Initial behaviors
    this.layerBehaviorCodes[0] = BEHAVIOR_GRAZING;
    this.layerBehaviorCodes[1] = BEHAVIOR_MIGRATING;
    this.layerBehaviorCodes[2] = BEHAVIOR_DORMANT;

    // Initial mythical dormancy scaled gently by originEnergyDensity
    const initAwake0 = clampFinite(
      (this.basePhysics.originEnergyDensity - 0.5) * 0.14 + this.prng.nextRange(0, 0.08),
      0,
      0.32,
      0.08,
    );
    const initAwake1 = clampFinite(
      (this.basePhysics.originEnergyDensity - 0.65) * 0.1 + this.prng.nextRange(0, 0.05),
      0,
      0.24,
      0.04,
    );
    this.mythicalAwakening[0] = initAwake0;
    this.mythicalAwakening[1] = initAwake1;
    this.mythicalStateCodes[0] = MYTH_STATE_DORMANT;
    this.mythicalStateCodes[1] = MYTH_STATE_DORMANT;
    this.mythicalCatalystReady[0] = 0;
    this.mythicalCatalystReady[1] = 0;

    this.domesticResourceYield = this.computeDomesticYield(1, 0.5);
    this.syncSummaryScratch();
  }

  private computeDomesticYield(cityCount: number, econHealth: number): number {
    const safeCities = clampFinite(cityCount, 1, 500, 1);
    const safeEcon = clampFinite(econHealth, 0, 1, 0.5);
    const symbiosisBonus = clampFinite(1 + Math.log10(1 + safeCities) * 0.25, 1, 1.8, 1);
    const yieldVal = (this.domesticPop / 20) * (0.65 + safeEcon * 0.5) * symbiosisBonus;
    return round2(clampFinite(yieldVal, 0.5, 120, 2));
  }

  private resolveActiveCatalystKey(): string | null {
    for (let i = 0; i < this.mythicalCount; i += 1) {
      if (this.mythicalCatalystReady[i] === 1 && this.mythicalStateCodes[i] === MYTH_STATE_AWAKENED) {
        return this.mythicalCatalystKeys[i];
      }
    }
    return null;
  }

  private syncSummaryScratch(): void {
    let awakenedCount = 0;
    let maxAwake = 0;
    let primaryState: number = MYTH_STATE_DORMANT;
    for (let i = 0; i < this.mythicalCount; i += 1) {
      const aw = this.mythicalAwakening[i];
      if (aw > maxAwake) maxAwake = aw;
      const st = this.mythicalStateCodes[i];
      if (st > primaryState) primaryState = st;
      if (st === MYTH_STATE_AWAKENED) awakenedCount += 1;
    }

    this.summaryScratch.domesticPop = Math.round(this.domesticPop);
    this.summaryScratch.domesticSpeciesKey = this.domesticSpeciesKey;
    this.summaryScratch.domesticResourceKey = this.domesticResourceKey;
    this.summaryScratch.domesticResourceYield = this.domesticResourceYield;
    this.summaryScratch.domesticBehavior = behaviorCodeToString(this.layerBehaviorCodes[0]);
    this.summaryScratch.wildPreyPop = Math.round(this.wildPreyPop);
    this.summaryScratch.wildPredatorPop = Math.round(this.wildPredatorPop);
    this.summaryScratch.wildPreySpeciesKey = this.wildPreySpeciesKey;
    this.summaryScratch.wildPredatorSpeciesKey = this.wildPredatorSpeciesKey;
    this.summaryScratch.wildBehavior = behaviorCodeToString(this.layerBehaviorCodes[1]);
    this.summaryScratch.mythicalCount = this.mythicalCount;
    this.summaryScratch.mythicalPrimarySpeciesKey = this.mythicalSpeciesKeys[0];
    this.summaryScratch.mythicalState = mythStateCodeToString(primaryState);
    this.summaryScratch.mythicalAwakeningProgress = round3(maxAwake);
    this.summaryScratch.mythicalBehavior = behaviorCodeToString(this.layerBehaviorCodes[2]);
    this.summaryScratch.awakenedMythicalCount = awakenedCount;
    this.summaryScratch.activeCatalystKey = this.resolveActiveCatalystKey();
    this.summaryScratch.wildCityAttackThisTick = this.wildCityAttackThisTick;
    this.summaryScratch.mythicalCityAttackThisTick = this.mythicalCityAttackThisTick;
    this.summaryScratch.blockedAttacksByGuard = this.blockedAttacksByGuard;
  }

  /**
   * Zero-allocation ecological tick. Executes cleanly on staggered cadence
   * (every 3 ticks normally, every 6 ticks when `thermalTier === 'hot'`).
   */
  public stepZeroAlloc(input: FaunaStepInput): FaunaEcosystemSummary {
    const tick = sanitizeNonNegativeInt(input.tick, Number.MAX_SAFE_INTEGER, this.lastTick + 1);
    const econ = clampFinite(input.economyHealth, 0, 1, 0.5);
    const cities = sanitizeNonNegativeInt(input.cityCount, 500, 1);
    const pop = clampFinite(input.population, 0, 10_000_000, 0);
    const magma = clampFinite(input.magmaHazardRatio, 0, 1, 0);
    const nesyan = clampFinite(input.nesyanPresence, 0, 1, 0);
    const daoLawFactor = clampFinite(input.daoLawFactor, 0, 2, 1.0);
    const mainStoryBeatActive = Boolean(input.mainStoryBeatActive);
    const thermalScale = input.thermalTier === 'hot' ? 1.5 : 1.0;

    const phys = input.physics ? sanitizePhysicsProfile(input.physics) : this.basePhysics;
    const climateId = sanitizeNonNegativeInt(input.dominantClimateId, 32, 7);
    const harshClimate =
      phys.surfaceTempC > 60 ||
      phys.surfaceTempC < -25 ||
      climateId === 30 ||
      climateId === 29 ||
      climateId === 31 ||
      magma > 0.45;

    this.lastTick = tick;
    this.wildCityAttackThisTick = false;
    this.mythicalCityAttackThisTick = false;

    // ------------------------------------------------------------------
    // 1. Wild Layer — Damped Lotka-Volterra predator-prey with caps
    // ------------------------------------------------------------------
    const preyCap = clampFinite(
      harshClimate ? 180 : 280,
      80,
      MAX_WILD_PREY_POP,
      240,
    );
    const preyGrowthRate = clampFinite((harshClimate ? 0.08 : 0.14) * thermalScale, 0.02, 0.28, 0.12);
    const predationRate = clampFinite(0.0042 + (input.predatorPressureOverride !== undefined ? clampFinite(input.predatorPressureOverride, 0, 1, 0) * 0.0045 : 0), 0.002, 0.012, 0.0042);
    const predConversion = 0.0021;
    const predMortality = clampFinite(harshClimate ? 0.13 : 0.11, 0.05, 0.25, 0.11);

    const preyNow = clampFinite(this.wildPreyPop, WILD_PREY_MIN_FLOOR, MAX_WILD_PREY_POP, 80);
    const predNow = clampFinite(this.wildPredatorPop, WILD_PREDATOR_MIN_FLOOR, MAX_WILD_PREDATOR_POP, 16);

    const envNoise = (this.prng.next() - 0.5) * 0.04;
    const dPrey =
      preyGrowthRate * preyNow * (1 - preyNow / preyCap) -
      predationRate * preyNow * predNow +
      preyNow * envNoise;
    const dPred =
      predConversion * preyNow * predNow -
      predMortality * predNow -
      (predNow * predNow) / 900;

    this.wildPreyPop = clampFinite(
      preyNow + dPrey,
      WILD_PREY_MIN_FLOOR,
      MAX_WILD_PREY_POP,
      WILD_PREY_MIN_FLOOR,
    );
    this.wildPredatorPop = clampFinite(
      predNow + dPred,
      WILD_PREDATOR_MIN_FLOOR,
      MAX_WILD_PREDATOR_POP,
      WILD_PREDATOR_MIN_FLOOR,
    );

    // Wild behavior state
    if (harshClimate || magma > 0.35) {
      this.layerBehaviorCodes[1] = BEHAVIOR_MIGRATING;
    } else if (this.wildPredatorPop >= 26 || this.wildPreyPop < 36) {
      this.layerBehaviorCodes[1] = BEHAVIOR_HUNTING;
    } else if (tick % 12 < 3) {
      this.layerBehaviorCodes[1] = BEHAVIOR_NESTING;
    } else {
      this.layerBehaviorCodes[1] = BEHAVIOR_GRAZING;
    }

    // ------------------------------------------------------------------
    // 2. Domestic Layer — Daily cycle, city symbiosis & Anti-Extinction Floor
    // ------------------------------------------------------------------
    const domCap = clampFinite(
      Math.min(MAX_DOMESTIC_POP, 120 + cities * 18 + Math.log10(1 + pop) * 14),
      60,
      MAX_DOMESTIC_POP,
      160,
    );
    const predatorShortage = clampFinite((32 - this.wildPreyPop) / 32, 0, 1, 0);
    const spilloverLoss =
      (predatorShortage * (this.wildPredatorPop * 0.14)) +
      (input.predatorPressureOverride !== undefined
        ? clampFinite(input.predatorPressureOverride, 0, 1, 0) * (this.domesticPop * 0.18 + 6)
        : 0);
    const domesticGrowth =
      (0.065 + econ * 0.045) *
      this.domesticPop *
      (1 - this.domesticPop / domCap) *
      (harshClimate ? 0.72 : 1.0);

    // Hard Anti-Extinction Floor: domesticPop can NEVER fall below DOMESTIC_ANTI_EXTINCTION_FLOOR
    this.domesticPop = clampFinite(
      this.domesticPop + domesticGrowth - spilloverLoss,
      DOMESTIC_ANTI_EXTINCTION_FLOOR,
      MAX_DOMESTIC_POP,
      DOMESTIC_ANTI_EXTINCTION_FLOOR,
    );
    this.domesticResourceYield = this.computeDomesticYield(cities, econ);

    // Daily cycle (24-phase clock)
    const phase = tick % 24;
    if (harshClimate || magma > 0.35 || this.wildPredatorPop > 45) {
      this.layerBehaviorCodes[0] = BEHAVIOR_SHELTERING;
    } else if (phase >= 18 || phase < 5) {
      this.layerBehaviorCodes[0] = BEHAVIOR_NESTING;
    } else if (phase >= 13 && phase < 18) {
      this.layerBehaviorCodes[0] = BEHAVIOR_MIGRATING;
    } else {
      this.layerBehaviorCodes[0] = BEHAVIOR_GRAZING;
    }

    // ------------------------------------------------------------------
    // 3. Mythical Layer — Awakening cycle tied to originEnergyDensity & Dao
    // ------------------------------------------------------------------
    const energyDrive = clampFinite((phys.originEnergyDensity - 0.55) * 0.032, -0.008, 0.085, 0.015);
    const daoDrive = clampFinite((daoLawFactor - 0.8) * 0.018, -0.005, 0.035, 0.005);
    const nesyanStir = nesyan * 0.022;
    let anyAwakened = false;

    for (let i = 0; i < this.mythicalCount; i += 1) {
      const slotFactor = i === 0 ? 1.0 : 0.72;
      const jitter = (this.prng.next() - 0.48) * 0.012;
      const nextAw = clampFinite(
        this.mythicalAwakening[i] + (energyDrive + daoDrive + nesyanStir + jitter) * slotFactor * thermalScale,
        0,
        1,
        0,
      );
      this.mythicalAwakening[i] = nextAw;

      if (nextAw >= MYTHICAL_AWAKENED_THRESHOLD) {
        this.mythicalStateCodes[i] = MYTH_STATE_AWAKENED;
        this.mythicalCatalystReady[i] = 1;
        anyAwakened = true;
      } else if (nextAw >= MYTHICAL_STIRRING_THRESHOLD) {
        this.mythicalStateCodes[i] = MYTH_STATE_STIRRING;
      } else {
        this.mythicalStateCodes[i] = MYTH_STATE_DORMANT;
      }
    }

    if (anyAwakened) {
      this.layerBehaviorCodes[2] = BEHAVIOR_AWAKENED;
    } else if (this.mythicalStateCodes[0] === MYTH_STATE_STIRRING || this.mythicalStateCodes[1] === MYTH_STATE_STIRRING) {
      this.layerBehaviorCodes[2] = BEHAVIOR_MIGRATING;
    } else {
      this.layerBehaviorCodes[2] = BEHAVIOR_DORMANT;
    }

    // ------------------------------------------------------------------
    // 4. Hard Anti-Soft-Lock & Canon Guard on city attacks
    // ------------------------------------------------------------------
    const guardActive = econ < FAUNA_SOFT_LOCK_ECONOMY_THRESHOLD || mainStoryBeatActive;
    const wildThreatTrigger =
      this.wildPredatorPop >= 32 &&
      (this.wildPreyPop <= 28 || (input.predatorPressureOverride ?? 0) >= 0.7) &&
      this.prng.next() < 0.25;
    const mythicThreatTrigger =
      anyAwakened && phys.originEnergyDensity >= 1.55 && nesyan >= 0.35 && this.prng.next() < 0.14;

    if (guardActive) {
      this.wildCityAttackThisTick = false;
      this.mythicalCityAttackThisTick = false;
      if (wildThreatTrigger || mythicThreatTrigger) {
        this.blockedAttacksByGuard += 1;
      }
    } else {
      this.wildCityAttackThisTick = wildThreatTrigger;
      this.mythicalCityAttackThisTick = mythicThreatTrigger;
    }

    this.syncSummaryScratch();
    return this.summaryScratch;
  }

  public getSummary(): FaunaEcosystemSummary {
    return { ...this.summaryScratch };
  }

  public getLayerDescriptors(): readonly FaunaLayerDescriptor[] {
    return [
      {
        layer: 'domestic',
        speciesKey: this.domesticSpeciesKey,
        count: Math.round(this.domesticPop),
        behavior: behaviorCodeToString(this.layerBehaviorCodes[0]),
        resourceOrCatalystKey: this.domesticResourceKey,
      },
      {
        layer: 'wild',
        speciesKey: this.wildPredatorSpeciesKey,
        count: Math.round(this.wildPreyPop + this.wildPredatorPop),
        behavior: behaviorCodeToString(this.layerBehaviorCodes[1]),
        resourceOrCatalystKey: this.wildPreySpeciesKey,
      },
      {
        layer: 'mythical',
        speciesKey: this.mythicalSpeciesKeys[0],
        count: this.mythicalCount,
        behavior: behaviorCodeToString(this.layerBehaviorCodes[2]),
        resourceOrCatalystKey: this.resolveActiveCatalystKey() ?? this.mythicalCatalystKeys[0],
      },
    ];
  }

  public getDomesticPop(): number {
    return Math.round(this.domesticPop);
  }

  public getWildPreyPop(): number {
    return Math.round(this.wildPreyPop);
  }

  public getWildPredatorPop(): number {
    return Math.round(this.wildPredatorPop);
  }

  public getMythicalSpeciesKeys(): readonly string[] {
    return this.mythicalCount >= 2
      ? [this.mythicalSpeciesKeys[0], this.mythicalSpeciesKeys[1]]
      : [this.mythicalSpeciesKeys[0]];
  }

  public getActiveCatalystKey(): string | null {
    return this.resolveActiveCatalystKey();
  }

  /**
   * Zero-alloc guard clearing transient city attack flags on non-cadence ticks.
   */
  public clearCityAttackFlags(): void {
    this.wildCityAttackThisTick = false;
    this.mythicalCityAttackThisTick = false;
    this.summaryScratch.wildCityAttackThisTick = false;
    this.summaryScratch.mythicalCityAttackThisTick = false;
  }

  /**
   * Compact persistence payload: stores strictly summary numbers & state flags.
   */
  public exportCompactState(): CompactFaunaState {
    return {
      prngState: this.prng.getState(),
      domesticPop: Math.round(clampFinite(this.domesticPop, DOMESTIC_ANTI_EXTINCTION_FLOOR, MAX_DOMESTIC_POP, 64)),
      wildPreyPop: Math.round(clampFinite(this.wildPreyPop, WILD_PREY_MIN_FLOOR, MAX_WILD_PREY_POP, 96)),
      wildPredatorPop: Math.round(clampFinite(this.wildPredatorPop, WILD_PREDATOR_MIN_FLOOR, MAX_WILD_PREDATOR_POP, 18)),
      domesticBehaviorCode: this.layerBehaviorCodes[0],
      wildBehaviorCode: this.layerBehaviorCodes[1],
      mythicalBehaviorCode: this.layerBehaviorCodes[2],
      mythicalCount: this.mythicalCount,
      myth0Awakening: round3(this.mythicalAwakening[0]),
      myth1Awakening: round3(this.mythicalAwakening[1]),
      myth0StateCode: this.mythicalStateCodes[0],
      myth1StateCode: this.mythicalStateCodes[1],
      myth0CatalystReady: this.mythicalCatalystReady[0] === 1,
      myth1CatalystReady: this.mythicalCatalystReady[1] === 1,
      blockedAttacksByGuard: sanitizeNonNegativeInt(this.blockedAttacksByGuard, Number.MAX_SAFE_INTEGER, 0),
      lastTick: sanitizeNonNegativeInt(this.lastTick, Number.MAX_SAFE_INTEGER, 0),
    };
  }

  public importCompactState(raw: CompactFaunaState | null | undefined): boolean {
    if (!raw || typeof raw !== 'object') return false;

    this.prng.setState(sanitizeNonNegativeInt(raw.prngState, 0xffffffff, this.subSeed));
    this.domesticPop = clampFinite(
      raw.domesticPop,
      DOMESTIC_ANTI_EXTINCTION_FLOOR,
      MAX_DOMESTIC_POP,
      64,
    );
    this.wildPreyPop = clampFinite(
      raw.wildPreyPop,
      WILD_PREY_MIN_FLOOR,
      MAX_WILD_PREY_POP,
      96,
    );
    this.wildPredatorPop = clampFinite(
      raw.wildPredatorPop,
      WILD_PREDATOR_MIN_FLOOR,
      MAX_WILD_PREDATOR_POP,
      18,
    );
    this.layerBehaviorCodes[0] = sanitizeBehaviorCode(raw.domesticBehaviorCode, BEHAVIOR_GRAZING);
    this.layerBehaviorCodes[1] = sanitizeBehaviorCode(raw.wildBehaviorCode, BEHAVIOR_MIGRATING);
    this.layerBehaviorCodes[2] = sanitizeBehaviorCode(raw.mythicalBehaviorCode, BEHAVIOR_DORMANT);

    this.mythicalAwakening[0] = clampFinite(raw.myth0Awakening, 0, 1, 0.08);
    this.mythicalAwakening[1] = clampFinite(raw.myth1Awakening, 0, 1, 0.04);
    this.mythicalStateCodes[0] = sanitizeMythStateCode(
      raw.myth0StateCode,
      this.mythicalAwakening[0] >= MYTHICAL_AWAKENED_THRESHOLD
        ? MYTH_STATE_AWAKENED
        : this.mythicalAwakening[0] >= MYTHICAL_STIRRING_THRESHOLD
          ? MYTH_STATE_STIRRING
          : MYTH_STATE_DORMANT,
    );
    this.mythicalStateCodes[1] = sanitizeMythStateCode(
      raw.myth1StateCode,
      this.mythicalAwakening[1] >= MYTHICAL_AWAKENED_THRESHOLD
        ? MYTH_STATE_AWAKENED
        : this.mythicalAwakening[1] >= MYTHICAL_STIRRING_THRESHOLD
          ? MYTH_STATE_STIRRING
          : MYTH_STATE_DORMANT,
    );
    this.mythicalCatalystReady[0] =
      raw.myth0CatalystReady && this.mythicalStateCodes[0] === MYTH_STATE_AWAKENED ? 1 : 0;
    this.mythicalCatalystReady[1] =
      raw.myth1CatalystReady && this.mythicalStateCodes[1] === MYTH_STATE_AWAKENED ? 1 : 0;

    this.blockedAttacksByGuard = sanitizeNonNegativeInt(
      raw.blockedAttacksByGuard,
      Number.MAX_SAFE_INTEGER,
      0,
    );
    this.lastTick = sanitizeNonNegativeInt(raw.lastTick, Number.MAX_SAFE_INTEGER, 0);
    this.domesticResourceYield = this.computeDomesticYield(1, 0.5);
    this.wildCityAttackThisTick = false;
    this.mythicalCityAttackThisTick = false;
    this.syncSummaryScratch();
    return true;
  }
}
