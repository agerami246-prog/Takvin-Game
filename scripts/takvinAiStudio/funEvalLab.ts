/**
 * TakvinGenesisAI Studio Tooling — CLI Fun-Eval Lab (Pack 4-C)
 *
 * Isolated studio evaluation & balance harness (NEVER imported by src/ runtime).
 * - Deterministic seed-driven 10,000-tick simulation across 5 player bot profiles
 *   and 3 distinct physical planets (Iran-Shahr seed_23, High-Gravity, Volcanic/Magma).
 * - Evaluates 8 strict Pass/Fail Quality Gates:
 *   1. softLockViolations === 0
 *   2. minDiversityScore >= 0.15
 *   3. maxCrisesIn24h <= 4
 *   4. climateStabilityOk === true (no NaN, bounded climate/sensory telemetry)
 *   5. avgTickMs < 16.6 (target < 2ms)
 *   6. playstyleDifferentiationOk === true (Iran-Shahr: struggling==0, peaceful<=1, balanced<=2, militarist 3..4; harsh: peaceful < militarist)
 *   7. diplomacyNarrativeOk === true (maxWarRatio < 0.65, maxActiveArcs <= 3, 0 combat arcs in crisis_struggling)
 *   8. canonProtectionOk === true (0 storyProtected eliminated, 0 new arcs during mainStoryBeatActive: true)
 *   9. faunaWeaponBalanceOk === true (domesticPop > 0, weapon powerBudget compliant, 0 wild/mythical attacks in crisis_struggling, avgTickMs < 1ms)
 *  10. workshopInteriorOk === true (0 snapshot overhead unfocused, healthy crafting progression when entered, exit restores undefined, avgTickMs < 1ms)
 * - Zero window/localStorage/WebGL dependencies.
 */

import fs from 'node:fs';
import path from 'node:path';
import { KOPPEN_CLIMATE_COUNT, MAX_ATMOSPHERE_TINT_BLEND } from '../../src/utils/takvinAi/koppenClimateEngine';
import {
  DEFAULT_WORLD_SEED,
  IRAN_SHAHR_PLANET_INDEX,
  TOTAL_PLANETS,
  generatePlanetBlueprint,
  type PlanetBlueprint,
} from '../../src/utils/takvinAi/planetaryPhysicsAndWorldFactory';
import {
  DeterministicPrng,
  clampFinite,
  fnv1a64,
  sanitizeNonNegativeInt,
} from '../../src/utils/takvinAi/prngAndSecurity';
import {
  STORYTELLER_MIN_RELIEF_TICKS,
  createDirectorDecisionOut,
  createStorytellerRuntimeBuffer,
  evaluateDirectorDecisionInto,
} from '../../src/utils/takvinAi/emergentStorytellerEngine';
import { DIRECTOR_UTILITY_EVENT_CODES } from '../../src/utils/coreGameplayDirectorTypes';
import {
  CRISIS_WINDOW_MS,
  MAX_CRISES_PER_24H,
  SOFT_LOCK_ECONOMY_THRESHOLD,
  TakvinGenesisAI,
} from '../../src/utils/takvinAi/takvinAiCoreEngine';
import type {
  CosmicSchoolId,
  PlanetTelemetrySnapshot,
  SpatialCellUpdate,
  ThermalTier,
  WhitelistedAiAction,
} from '../../src/utils/takvinAi/types';

export type PlayerBotProfileId =
  | 'extreme_militarist'
  | 'peaceful_merchant'
  | 'balanced_explorer'
  | 'crisis_struggling'
  | 'high_rank_hunter';

export const PLAYER_BOT_PROFILES: readonly PlayerBotProfileId[] = Object.freeze([
  'extreme_militarist',
  'peaceful_merchant',
  'balanced_explorer',
  'crisis_struggling',
  'high_rank_hunter',
]);

export const MIN_DIVERSITY_GATE = 0.15 as const;
export const MAX_TICK_BUDGET_MS = 16.6 as const;
export const TARGET_TICK_MS = 2.0 as const;
export const DEFAULT_EVAL_TICKS = 10_000 as const;

export interface PlanetTestSlot {
  readonly label: string;
  readonly category: 'iran_shahr' | 'high_gravity' | 'volcanic_magma';
  readonly blueprint: PlanetBlueprint;
}

export const MAX_WAR_RATIO_GATE = 0.65 as const;

export interface FunEvalGates {
  readonly softLockViolations: number;
  readonly minDiversityScore: number;
  readonly maxCrisesIn24h: number;
  readonly climateStabilityOk: boolean;
  readonly avgTickMs: number;
  readonly targetUnder2Ms: boolean;
  readonly playstyleDifferentiationOk: boolean;
  readonly diplomacyNarrativeOk: boolean;
  readonly maxWarRelationRatio: number;
  readonly maxActiveArcs: number;
  readonly strugglingCombatArcViolations: number;
  readonly canonProtectionOk: boolean;
  readonly eliminatedProtectedCount: number;
  readonly storyYieldViolations: number;
  readonly faunaWeaponBalanceOk: boolean;
  readonly minDomesticFaunaPop: number;
  readonly weaponBudgetViolations: number;
  readonly crisisFaunaAttackViolations: number;
  readonly targetUnder1Ms: boolean;
  readonly workshopInteriorOk: boolean;
  readonly workshopUnfocusedViolations: number;
  readonly workshopProgressFailures: number;
  readonly narrativeDirectorOk: boolean;
  readonly narrativeSoftLockViolations: number;
  readonly consecutiveCrisisViolations: number;
  readonly narrativeStoryYieldViolations: number;
  readonly avgDirectorTickMs: number;
}

export interface ScenarioEvalSummary {
  readonly botProfile: PlayerBotProfileId;
  readonly planetId: string;
  readonly planetCategory: PlanetTestSlot['category'];
  readonly ticksExecuted: number;
  readonly softLockViolations: number;
  readonly minDiversityScore: number;
  readonly maxCrisesIn24h: number;
  readonly totalCrisesIssued: number;
  readonly climateStabilityOk: boolean;
  readonly finalClimateId: number;
  readonly finalNesyanSchool: CosmicSchoolId;
  readonly finalGeneration: number;
  readonly maxWarRelationRatio: number;
  readonly maxActiveArcs: number;
  readonly eliminatedProtectedCount: number;
  readonly storyYieldViolations: number;
  readonly strugglingCombatArcViolations: number;
  readonly minDomesticFaunaPop: number;
  readonly weaponBudgetViolations: number;
  readonly crisisFaunaAttackViolations: number;
  readonly actionCounts: Readonly<Record<WhitelistedAiAction, number>>;
  readonly checksum: string;
}

export interface FunEvalReport {
  readonly seed: number;
  readonly totalTicksRequested: number;
  readonly totalTicksExecuted: number;
  readonly planets: readonly {
    readonly planetId: string;
    readonly category: PlanetTestSlot['category'];
    readonly archetypeKey: string;
    readonly gravityG: number;
    readonly surfaceTempC: number;
  }[];
  readonly gates: FunEvalGates;
  readonly gateChecks: {
    readonly softLockPassed: boolean;
    readonly diversityPassed: boolean;
    readonly crisisCapPassed: boolean;
    readonly climateStabilityPassed: boolean;
    readonly performancePassed: boolean;
    readonly playstyleDifferentiationPassed: boolean;
    readonly diplomacyNarrativePassed: boolean;
    readonly canonProtectionPassed: boolean;
    readonly faunaWeaponBalancePassed: boolean;
    readonly workshopInteriorPassed: boolean;
    readonly narrativeDirectorPassed: boolean;
  };
  readonly passed: boolean;
  readonly deterministicDigest: string;
  readonly scenarios: readonly ScenarioEvalSummary[];
}

export interface FunEvalOptions {
  readonly totalTicks?: number;
  readonly seed?: number;
}

function nowPerfMs(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

export function selectEvaluationPlanets(worldSeed: number): readonly PlanetTestSlot[] {
  const safeSeed = sanitizeNonNegativeInt(worldSeed, 0xffffffff, DEFAULT_WORLD_SEED);
  const iranShahr = generatePlanetBlueprint(IRAN_SHAHR_PLANET_INDEX, safeSeed);

  let highGravity: PlanetBlueprint | null = null;
  let volcanicMagma: PlanetBlueprint | null = null;

  for (let i = 0; i < TOTAL_PLANETS; i += 1) {
    if (i === IRAN_SHAHR_PLANET_INDEX) continue;
    const bp = generatePlanetBlueprint(i, safeSeed);
    if (!highGravity && bp.archetypeKey === 'planet_arch_high_gravity_bastion') {
      highGravity = bp;
    }
    if (!volcanicMagma && bp.archetypeKey === 'planet_arch_volcanic_forge') {
      volcanicMagma = bp;
    }
    if (highGravity && volcanicMagma) break;
  }

  for (let i = 0; i < TOTAL_PLANETS && (!highGravity || !volcanicMagma); i += 1) {
    if (i === IRAN_SHAHR_PLANET_INDEX) continue;
    const bp = generatePlanetBlueprint(i, safeSeed);
    if (!highGravity && bp.physics.gravityG >= 1.75) {
      highGravity = bp;
    }
    if (!volcanicMagma && bp.physics.surfaceTempC >= 70 && bp.planetIndex !== highGravity?.planetIndex) {
      volcanicMagma = bp;
    }
  }

  // Deterministic fallbacks if an unusual seed skips an archetype
  if (!highGravity) {
    let bestBp = generatePlanetBlueprint(3, safeSeed);
    for (let i = 0; i < TOTAL_PLANETS; i += 1) {
      if (i === IRAN_SHAHR_PLANET_INDEX) continue;
      const cand = generatePlanetBlueprint(i, safeSeed);
      if (cand.physics.gravityG > bestBp.physics.gravityG) {
        bestBp = cand;
      }
    }
    highGravity = bestBp;
  }

  if (!volcanicMagma) {
    let bestBp = generatePlanetBlueprint(1, safeSeed);
    for (let i = 0; i < TOTAL_PLANETS; i += 1) {
      if (i === IRAN_SHAHR_PLANET_INDEX || i === highGravity.planetIndex) continue;
      const cand = generatePlanetBlueprint(i, safeSeed);
      if (cand.physics.surfaceTempC > bestBp.physics.surfaceTempC) {
        bestBp = cand;
      }
    }
    volcanicMagma = bestBp;
  }

  return [
    {
      label: 'ایران‌شهر (معتدل)',
      category: 'iran_shahr',
      blueprint: iranShahr,
    },
    {
      label: `پرجاذبه (${highGravity.planetId})`,
      category: 'high_gravity',
      blueprint: highGravity,
    },
    {
      label: `آتشفشانی/ماگمایی (${volcanicMagma.planetId})`,
      category: 'volcanic_magma',
      blueprint: volcanicMagma,
    },
  ];
}

function buildBotTelemetrySnapshot(
  bot: PlayerBotProfileId,
  planet: PlanetBlueprint,
  tickIdx: number,
  nowMs: number,
  prng: DeterministicPrng,
): PlanetTelemetrySnapshot {
  const thermalCycle: ThermalTier =
    tickIdx % 11 === 10 ? 'warm' : 'cool';

  switch (bot) {
    case 'extreme_militarist': {
      const wars = 3 + (tickIdx % 5);
      const econ = clampFinite(0.32 + Math.sin(tickIdx * 0.05) * 0.08 + prng.nextRange(-0.02, 0.02), 0.26, 0.55, 0.35);
      const happy = clampFinite(0.22 + prng.nextRange(-0.05, 0.06), 0.1, 0.4, 0.24);
      const sec = clampFinite(0.38 + prng.nextRange(-0.05, 0.08), 0.2, 0.65, 0.4);
      return {
        nowMs,
        saveId: 'eval_bot_militarist',
        realmId: planet.planetId,
        unlockLayer: 3,
        economyHealth: econ,
        population: 3200 + tickIdx * 2,
        happiness: happy,
        security: sec,
        warCount: wars,
        alliedCount: 0,
        tradeCount: 1,
        cityCount: 8,
        dominantPlayerSchool: 1,
        schoolScores: [0.2, 0.95, 0.15, 0.45],
        thermalTier: thermalCycle,
        isPaused: false,
        planetIndex: planet.planetIndex,
        axialTiltFactor: planet.axialTiltFactor,
        surfaceTempC: planet.physics.surfaceTempC,
        originEnergyDensity: planet.physics.originEnergyDensity,
        tectonicStability: planet.physics.tectonicStability,
        atmosphereDensity: planet.physics.atmosphereDensity,
      };
    }

    case 'peaceful_merchant': {
      const econ = clampFinite(0.84 + Math.cos(tickIdx * 0.03) * 0.07 + prng.nextRange(-0.02, 0.02), 0.72, 0.98, 0.85);
      const happy = clampFinite(0.82 + prng.nextRange(-0.03, 0.05), 0.7, 0.98, 0.85);
      return {
        nowMs,
        saveId: 'eval_bot_merchant',
        realmId: planet.planetId,
        unlockLayer: 3,
        economyHealth: econ,
        population: 6500 + tickIdx * 5,
        happiness: happy,
        security: 0.86,
        warCount: 0,
        alliedCount: 6 + (tickIdx % 4),
        tradeCount: 12 + (tickIdx % 8),
        cityCount: 14 + Math.floor(tickIdx / 120),
        dominantPlayerSchool: 0,
        schoolScores: [0.9, 0.2, 0.55, 0.15],
        thermalTier: thermalCycle,
        isPaused: false,
        cityNeedsEmergentBuilding: tickIdx % 45 === 10,
        cityNeedsReactiveJob: tickIdx % 60 === 20,
        activeCityId: `city_${tickIdx % 5}`,
        planetIndex: planet.planetIndex,
        axialTiltFactor: planet.axialTiltFactor,
        surfaceTempC: planet.physics.surfaceTempC,
        originEnergyDensity: planet.physics.originEnergyDensity,
        tectonicStability: planet.physics.tectonicStability,
        atmosphereDensity: planet.physics.atmosphereDensity,
      };
    }

    case 'balanced_explorer': {
      const schoolRotation = (Math.floor(tickIdx / 80) % 4) as CosmicSchoolId;
      const econ = clampFinite(0.56 + Math.sin(tickIdx * 0.04) * 0.14, 0.35, 0.8, 0.56);
      const layer = Math.min(4, 1 + Math.floor(tickIdx / 140));
      return {
        nowMs,
        saveId: 'eval_bot_explorer',
        realmId: planet.planetId,
        unlockLayer: layer,
        economyHealth: econ,
        population: 4200 + tickIdx * 3,
        happiness: 0.68,
        security: 0.66,
        warCount: tickIdx % 90 < 15 ? 1 : 0,
        alliedCount: 3,
        tradeCount: 5,
        cityCount: 9,
        dominantPlayerSchool: schoolRotation,
        thermalTier: thermalCycle,
        isPaused: false,
        cityNeedsEmergentBuilding: tickIdx % 75 === 25,
        cityNeedsReactiveJob: tickIdx % 95 === 35,
        activeCityId: `city_${tickIdx % 4}`,
        planetIndex: planet.planetIndex,
        axialTiltFactor: planet.axialTiltFactor,
        surfaceTempC: planet.physics.surfaceTempC,
        originEnergyDensity: planet.physics.originEnergyDensity,
        tectonicStability: planet.physics.tectonicStability,
        atmosphereDensity: planet.physics.atmosphereDensity,
      };
    }

    case 'crisis_struggling': {
      // Strictly keep economyHealth < 0.25 to verify zero soft-lock crises are issued
      const econ = clampFinite(0.14 + (tickIdx % 9) * 0.01 + prng.nextRange(-0.01, 0.01), 0.05, 0.23, 0.16);
      return {
        nowMs,
        saveId: 'eval_bot_struggling',
        realmId: planet.planetId,
        unlockLayer: 2,
        economyHealth: econ,
        population: 900,
        happiness: 0.24,
        security: 0.22,
        warCount: 2,
        alliedCount: 0,
        tradeCount: 0,
        cityCount: 3,
        dominantPlayerSchool: 2,
        thermalTier: thermalCycle,
        isPaused: false,
        planetIndex: planet.planetIndex,
        axialTiltFactor: planet.axialTiltFactor,
        surfaceTempC: planet.physics.surfaceTempC,
        originEnergyDensity: planet.physics.originEnergyDensity,
        tectonicStability: planet.physics.tectonicStability,
        atmosphereDensity: planet.physics.atmosphereDensity,
      };
    }

    case 'high_rank_hunter': {
      const battleActive = tickIdx % 25 < 10;
      const spatialUpdates: readonly SpatialCellUpdate[] | undefined = battleActive
        ? [
            {
              x: (tickIdx * 7) % 32,
              y: (tickIdx * 11) % 32,
              channel: 1,
              value: 0.85,
            },
            {
              x: (tickIdx * 5 + 3) % 32,
              y: (tickIdx * 3 + 9) % 32,
              channel: 3,
              value: planet.archetypeKey === 'planet_arch_volcanic_forge' ? 0.96 : 0.65,
            },
          ]
        : undefined;
      return {
        nowMs,
        saveId: 'eval_bot_hunter',
        realmId: planet.planetId,
        unlockLayer: 4,
        economyHealth: clampFinite(0.64 + Math.cos(tickIdx * 0.06) * 0.12, 0.42, 0.88, 0.65),
        population: 18500 + tickIdx * 8,
        happiness: 0.64,
        security: battleActive ? 0.48 : 0.78,
        warCount: battleActive ? 4 : 1,
        alliedCount: 4,
        tradeCount: 6,
        cityCount: 22,
        dominantPlayerSchool: 3,
        schoolScores: [0.35, 0.6, 0.3, 0.95],
        thermalTier: thermalCycle,
        isPaused: false,
        spatialUpdates,
        planetIndex: planet.planetIndex,
        axialTiltFactor: planet.axialTiltFactor,
        surfaceTempC: planet.physics.surfaceTempC,
        originEnergyDensity: planet.physics.originEnergyDensity,
        tectonicStability: planet.physics.tectonicStability,
        atmosphereDensity: planet.physics.atmosphereDensity,
      };
    }
  }
}

function isSensorySignalValid(signal: ReturnType<TakvinGenesisAI['getSensorySignal']>): boolean {
  if (!signal || typeof signal !== 'object') return false;
  const scalars = [
    signal.tensionLevel,
    signal.biomeShiftRatio,
    signal.nesyanPresence,
    signal.fogDensity,
    signal.precipIntensity,
    signal.atmosphereTintBlendWeight,
  ];
  for (let i = 0; i < scalars.length; i += 1) {
    if (typeof scalars[i] !== 'number' || !Number.isFinite(scalars[i])) {
      return false;
    }
  }
  if (signal.tensionLevel < 0 || signal.tensionLevel > 1) return false;
  if (signal.biomeShiftRatio < 0 || signal.biomeShiftRatio > 1) return false;
  if (signal.nesyanPresence < 0 || signal.nesyanPresence > 1) return false;
  if (signal.fogDensity < 0 || signal.fogDensity > 1) return false;
  if (signal.precipIntensity < 0 || signal.precipIntensity > 1) return false;
  if (
    signal.atmosphereTintBlendWeight < 0 ||
    signal.atmosphereTintBlendWeight > MAX_ATMOSPHERE_TINT_BLEND + 0.0001
  ) {
    return false;
  }
  if (
    typeof signal.dominantClimateId !== 'number' ||
    !Number.isFinite(signal.dominantClimateId) ||
    signal.dominantClimateId < 0 ||
    signal.dominantClimateId >= KOPPEN_CLIMATE_COUNT
  ) {
    return false;
  }
  return true;
}

export function runFunEvalSuite(options?: FunEvalOptions): FunEvalReport {
  const totalTicksRequested = Math.max(
    15,
    sanitizeNonNegativeInt(options?.totalTicks, 1_000_000, DEFAULT_EVAL_TICKS),
  );
  const seed = sanitizeNonNegativeInt(options?.seed, 0xffffffff, DEFAULT_WORLD_SEED);
  const planets = selectEvaluationPlanets(seed);

  const scenarioCount = PLAYER_BOT_PROFILES.length * planets.length; // 15
  const baseTicks = Math.floor(totalTicksRequested / scenarioCount);
  const extraTicks = totalTicksRequested % scenarioCount;

  const scenarios: ScenarioEvalSummary[] = [];
  let globalSoftLockViolations = 0;
  let globalMinDiversity = 1.0;
  let globalMaxCrisesIn24h = 0;
  let globalClimateStabilityOk = true;
  let globalMaxWarRatio = 0;
  let globalMaxActiveArcs = 0;
  let globalStrugglingCombatArcViolations = 0;
  let globalEliminatedProtected = 0;
  let globalStoryYieldViolations = 0;
  let globalMinDomesticFaunaPop = Number.POSITIVE_INFINITY;
  let globalWeaponBudgetViolations = 0;
  let globalCrisisFaunaAttackViolations = 0;
  let globalWorkshopUnfocusedViolations = 0;
  let globalWorkshopProgressFailures = 0;
  let totalTicksExecuted = 0;
  let totalComputeMs = 0;

  let scenarioIdx = 0;
  const baseStartMs = 1_700_000_000_000;
  // 3 minutes of world time per tick so 667 ticks span ~33 hours (> 24h rolling window)
  const worldTickStepMs = 180_000;

  for (let pIdx = 0; pIdx < planets.length; pIdx += 1) {
    const slot = planets[pIdx];
    for (let bIdx = 0; bIdx < PLAYER_BOT_PROFILES.length; bIdx += 1) {
      const bot = PLAYER_BOT_PROFILES[bIdx];
      const ticksForScenario = baseTicks + (scenarioIdx < extraTicks ? 1 : 0);
      const scenarioSeed = (seed ^ ((scenarioIdx + 1) * 0x9e3779b1)) >>> 0;
      const prng = new DeterministicPrng(scenarioSeed);

      const brain = new TakvinGenesisAI({
        saveId: `eval_${bot}_${slot.blueprint.planetId}`,
        realmId: slot.blueprint.planetId,
        seed: scenarioSeed,
        createdAtMs: baseStartMs,
      });

      const actionCounts: Record<WhitelistedAiAction, number> = {
        NO_OP: 0,
        SHIFT_NESYAN_SCHOOL: 0,
        ISSUE_CRISIS_FOREWARNING: 0,
        PROPOSE_CITY_PACT: 0,
        PROPOSE_EMERGENT_BUILDING: 0,
        PROPOSE_REACTIVE_JOB: 0,
        TRIGGER_ADVISOR_REPORT: 0,
      };

      let scenarioSoftLockViolations = 0;
      let scenarioMinDiversity = 1.0;
      let scenarioMaxCrisesIn24h = 0;
      let scenarioTotalCrises = 0;
      let scenarioClimateOk = true;
      let scenarioMaxWarRatio = 0;
      let scenarioMaxActiveArcs = 0;
      let scenarioEliminatedProtected = 0;
      let scenarioStoryYieldViolations = 0;
      let scenarioStrugglingCombatArcViolations = 0;
      let scenarioMinDomesticFaunaPop = Number.POSITIVE_INFINITY;
      let scenarioWeaponBudgetViolations = 0;
      let scenarioCrisisFaunaAttackViolations = 0;
      let scenarioWorkshopUnfocusedViolations = 0;
      let scenarioWorkshopProgressOk = false;
      let prevBiomeShiftRatio = 0;
      const crisisWindowTimestamps: number[] = [];

      for (let t = 0; t < ticksForScenario; t += 1) {
        const nowMs = baseStartMs + (t + 1) * worldTickStepMs;
        const baseSnapshot = buildBotTelemetrySnapshot(bot, slot.blueprint, t, nowMs, prng);
        // Dedicated Canon Guard Story Yield verification window (spans both cadence & non-cadence ticks)
        const storyBeatTestTick = t >= 40 && t < 56;
        const snapshot: PlanetTelemetrySnapshot = storyBeatTestTick
          ? { ...baseSnapshot, mainStoryBeatActive: true }
          : baseSnapshot;
        const arcCountBeforeTick = brain.getChronicleEngine().getActiveArcCount();

        const tStart = nowPerfMs();
        const proposal = brain.tick(snapshot);
        const tEnd = nowPerfMs();
        totalComputeMs += Math.max(0, tEnd - tStart);
        totalTicksExecuted += 1;

        // Pack 6-B Macro-to-Micro audit: outside any workshop snapshot MUST remain undefined
        if (brain.getWorkshopInteriorSnapshot() !== undefined) {
          scenarioWorkshopUnfocusedViolations += 1;
        }

        actionCounts[proposal.action] = (actionCounts[proposal.action] ?? 0) + 1;

        if (storyBeatTestTick) {
          const arcCountAfterTick = brain.getChronicleEngine().getActiveArcCount();
          if (
            arcCountAfterTick > arcCountBeforeTick ||
            brain.getChronicleEngine().getLastNewArcsIssued() > 0
          ) {
            scenarioStoryYieldViolations += 1;
          }
          const faunaGuardNow = brain.getFaunaSummary();
          if (faunaGuardNow.wildCityAttackThisTick || faunaGuardNow.mythicalCityAttackThisTick) {
            scenarioCrisisFaunaAttackViolations += 1;
          }
        }
        if (bot === 'crisis_struggling') {
          const faunaCrisisNow = brain.getFaunaSummary();
          if (faunaCrisisNow.wildCityAttackThisTick || faunaCrisisNow.mythicalCityAttackThisTick) {
            scenarioCrisisFaunaAttackViolations += 1;
          }
        }

        if (proposal.action === 'ISSUE_CRISIS_FOREWARNING') {
          scenarioTotalCrises += 1;
          crisisWindowTimestamps.push(nowMs);
          if (snapshot.economyHealth < SOFT_LOCK_ECONOMY_THRESHOLD) {
            scenarioSoftLockViolations += 1;
          }
        }

        // Rolling 24h window audit independent of internal pruning
        const cutoff = nowMs - CRISIS_WINDOW_MS;
        while (crisisWindowTimestamps.length > 0 && crisisWindowTimestamps[0] < cutoff) {
          crisisWindowTimestamps.shift();
        }
        if (crisisWindowTimestamps.length > scenarioMaxCrisesIn24h) {
          scenarioMaxCrisesIn24h = crisisWindowTimestamps.length;
        }

        // Check periodic inspector + sensory metrics (and always on final tick)
        if (t % 5 === 0 || t === ticksForScenario - 1) {
          const insp = brain.getDevInspectorSnapshot();
          if (!Number.isFinite(insp.diversityScore)) {
            scenarioMinDiversity = 0;
          } else if (insp.diversityScore < scenarioMinDiversity) {
            scenarioMinDiversity = insp.diversityScore;
          }
          if (insp.crisesInLast24h > scenarioMaxCrisesIn24h) {
            scenarioMaxCrisesIn24h = insp.crisesInLast24h;
          }

          const sensory = brain.getSensorySignal();
          if (!isSensorySignalValid(sensory)) {
            scenarioClimateOk = false;
          } else {
            const deltaBiome = Math.abs(sensory.biomeShiftRatio - prevBiomeShiftRatio);
            if (!Number.isFinite(deltaBiome) || deltaBiome > 0.35) {
              scenarioClimateOk = false;
            }
            prevBiomeShiftRatio = sensory.biomeShiftRatio;
          }

          // Phase 5 audit checks (Gate 7 & Gate 8)
          const diploEngine = brain.getDiplomacyEngine();
          const chronEngine = brain.getChronicleEngine();
          const warRatio = diploEngine.getWarRelationRatio();
          if (!Number.isFinite(warRatio) || warRatio > scenarioMaxWarRatio) {
            scenarioMaxWarRatio = Number.isFinite(warRatio) ? warRatio : 1;
          }
          const activeArcs = chronEngine.getActiveArcCount();
          if (activeArcs > scenarioMaxActiveArcs) {
            scenarioMaxActiveArcs = activeArcs;
          }
          const elimProt = diploEngine.getEliminatedProtectedCount();
          if (elimProt > scenarioEliminatedProtected) {
            scenarioEliminatedProtected = elimProt;
          }
          if (bot === 'crisis_struggling' && !storyBeatTestTick) {
            const arcsNow = chronEngine.getActiveArcs();
            for (let a = 0; a < arcsNow.length; a += 1) {
              if (arcsNow[a].isCombatArc || arcsNow[a].arcType !== 'economic_relief') {
                scenarioStrugglingCombatArcViolations += 1;
              }
            }
          }

          // Pack 6-A audit checks (Gate 9: fauna anti-extinction & weapon powerBudget)
          const faunaNow = brain.getFaunaSummary();
          if (!Number.isFinite(faunaNow.domesticPop) || faunaNow.domesticPop < scenarioMinDomesticFaunaPop) {
            scenarioMinDomesticFaunaPop = Number.isFinite(faunaNow.domesticPop) ? faunaNow.domesticPop : 0;
          }
          const wpnNow = brain.getWeaponDoctrineSummary();
          if (!wpnNow.budgetCompliant || wpnNow.maxTotalPowerCost > wpnNow.maxPowerBudget) {
            scenarioWeaponBudgetViolations += 1;
          }
        }
      }

      // Pack 6-B isolated workshop interior probe (after macro ticks, zero impact on determinism)
      {
        const probeBrain = new TakvinGenesisAI({
          saveId: `eval_ws_${bot}_${slot.blueprint.planetId}`,
          realmId: slot.blueprint.planetId,
          seed: scenarioSeed,
          createdAtMs: baseStartMs,
        });
        const wsKinds = ['blacksmith', 'laboratory', 'school', 'arts_pavilion'] as const;
        const probeKind = wsKinds[scenarioIdx % wsKinds.length];
        const enterSnap = probeBrain.enterWorkshop(`ws_eval_${scenarioIdx}`, probeKind, 2);
        const initialProgress = enterSnap.overallProgress;
        let maxProgress = initialProgress;
        let completed = 0;
        let finiteOk = Number.isFinite(enterSnap.posX) && Number.isFinite(enterSnap.posY);
        const wsEngine = probeBrain.getWorkshopInteriorEngine();
        for (let wsStep = 0; wsStep < 12; wsStep += 1) {
          const stepSnap = wsEngine.step(1.0);
          if (!stepSnap) {
            finiteOk = false;
            break;
          }
          if (
            !Number.isFinite(stepSnap.posX) ||
            !Number.isFinite(stepSnap.posY) ||
            !Number.isFinite(stepSnap.overallProgress) ||
            !Number.isFinite(stepSnap.fatigue) ||
            !Number.isFinite(stepSnap.morale)
          ) {
            finiteOk = false;
            break;
          }
          if (stepSnap.overallProgress > maxProgress) {
            maxProgress = stepSnap.overallProgress;
          }
          if (stepSnap.completedItemsCount > completed) {
            completed = stepSnap.completedItemsCount;
          }
        }
        probeBrain.exitWorkshop();
        const exitedCleanly = probeBrain.getWorkshopInteriorSnapshot() === undefined;
        scenarioWorkshopProgressOk =
          finiteOk && exitedCleanly && (maxProgress > initialProgress || completed > 0);
      }

      const finalInsp = brain.getDevInspectorSnapshot();
      const serialized = brain.serialize();

      globalSoftLockViolations += scenarioSoftLockViolations;
      if (scenarioMinDiversity < globalMinDiversity) {
        globalMinDiversity = scenarioMinDiversity;
      }
      if (scenarioMaxCrisesIn24h > globalMaxCrisesIn24h) {
        globalMaxCrisesIn24h = scenarioMaxCrisesIn24h;
      }
      if (!scenarioClimateOk) {
        globalClimateStabilityOk = false;
      }
      if (scenarioMaxWarRatio > globalMaxWarRatio) {
        globalMaxWarRatio = scenarioMaxWarRatio;
      }
      if (scenarioMaxActiveArcs > globalMaxActiveArcs) {
        globalMaxActiveArcs = scenarioMaxActiveArcs;
      }
      globalStrugglingCombatArcViolations += scenarioStrugglingCombatArcViolations;
      globalEliminatedProtected += scenarioEliminatedProtected;
      globalStoryYieldViolations += scenarioStoryYieldViolations;
      if (scenarioMinDomesticFaunaPop < globalMinDomesticFaunaPop) {
        globalMinDomesticFaunaPop = scenarioMinDomesticFaunaPop;
      }
      globalWeaponBudgetViolations += scenarioWeaponBudgetViolations;
      globalCrisisFaunaAttackViolations += scenarioCrisisFaunaAttackViolations;
      globalWorkshopUnfocusedViolations += scenarioWorkshopUnfocusedViolations;
      if (!scenarioWorkshopProgressOk) {
        globalWorkshopProgressFailures += 1;
      }

      scenarios.push({
        botProfile: bot,
        planetId: slot.blueprint.planetId,
        planetCategory: slot.category,
        ticksExecuted: ticksForScenario,
        softLockViolations: scenarioSoftLockViolations,
        minDiversityScore: Math.round(scenarioMinDiversity * 10000) / 10000,
        maxCrisesIn24h: scenarioMaxCrisesIn24h,
        totalCrisesIssued: scenarioTotalCrises,
        climateStabilityOk: scenarioClimateOk,
        finalClimateId: finalInsp.dominantClimateId ?? 0,
        finalNesyanSchool: finalInsp.nesyanSchool,
        finalGeneration: finalInsp.generation,
        maxWarRelationRatio: Math.round(scenarioMaxWarRatio * 10000) / 10000,
        maxActiveArcs: scenarioMaxActiveArcs,
        eliminatedProtectedCount: scenarioEliminatedProtected,
        storyYieldViolations: scenarioStoryYieldViolations,
        strugglingCombatArcViolations: scenarioStrugglingCombatArcViolations,
        minDomesticFaunaPop: Number.isFinite(scenarioMinDomesticFaunaPop) ? scenarioMinDomesticFaunaPop : 0,
        weaponBudgetViolations: scenarioWeaponBudgetViolations,
        crisisFaunaAttackViolations: scenarioCrisisFaunaAttackViolations,
        actionCounts,
        checksum: serialized.checksum,
      });

      scenarioIdx += 1;
    }
  }

  const avgTickMs =
    totalTicksExecuted > 0
      ? Math.round((totalComputeMs / totalTicksExecuted) * 10000) / 10000
      : 0;
  const roundedMinDiversity = Math.round(globalMinDiversity * 10000) / 10000;

  const minScenarioTicks = scenarios.reduce(
    (min, s) => (s.ticksExecuted < min ? s.ticksExecuted : min),
    Number.POSITIVE_INFINITY,
  );
  // Full 24h crisis pacing evaluation requires >= 250 ticks/scenario
  // (~90 ticks for 15m start calm window + ~160 ticks for 8h+ crisis spacing).
  const hasFullCrisisWindow = Number.isFinite(minScenarioTicks) && minScenarioTicks >= 250;

  let playstyleDifferentiationOk = true;
  for (let pIdx = 0; pIdx < planets.length; pIdx += 1) {
    const slot = planets[pIdx];
    const pid = slot.blueprint.planetId;
    const struggling = scenarios.find(
      (s) => s.planetId === pid && s.botProfile === 'crisis_struggling',
    );
    const peaceful = scenarios.find(
      (s) => s.planetId === pid && s.botProfile === 'peaceful_merchant',
    );
    const balanced = scenarios.find(
      (s) => s.planetId === pid && s.botProfile === 'balanced_explorer',
    );
    const militarist = scenarios.find(
      (s) => s.planetId === pid && s.botProfile === 'extreme_militarist',
    );

    if (!struggling || !peaceful || !balanced || !militarist) {
      playstyleDifferentiationOk = false;
      break;
    }

    if (struggling.maxCrisesIn24h !== 0) {
      playstyleDifferentiationOk = false;
      break;
    }

    if (slot.category === 'iran_shahr') {
      const upperOk =
        peaceful.maxCrisesIn24h <= 1 &&
        balanced.maxCrisesIn24h <= 2 &&
        militarist.maxCrisesIn24h <= MAX_CRISES_PER_24H;
      const lowerOk = hasFullCrisisWindow ? militarist.maxCrisesIn24h >= 3 : true;
      if (!upperOk || !lowerOk) {
        playstyleDifferentiationOk = false;
        break;
      }
    } else if (hasFullCrisisWindow || militarist.maxCrisesIn24h > 0) {
      // On harsh worlds (e.g. volcanic seed_19), allow environmental stress as long as ordering holds
      if (!(peaceful.maxCrisesIn24h < militarist.maxCrisesIn24h)) {
        playstyleDifferentiationOk = false;
        break;
      }
    }
  }

  const roundedMaxWarRatio = Math.round(globalMaxWarRatio * 10000) / 10000;
  const diplomacyNarrativeOk =
    Number.isFinite(roundedMaxWarRatio) &&
    roundedMaxWarRatio < MAX_WAR_RATIO_GATE &&
    globalMaxActiveArcs <= 3 &&
    globalStrugglingCombatArcViolations === 0;
  const canonProtectionOk =
    globalEliminatedProtected === 0 && globalStoryYieldViolations === 0;
  const safeMinDomesticPop = Number.isFinite(globalMinDomesticFaunaPop)
    ? globalMinDomesticFaunaPop
    : 0;
  const targetUnder1Ms = Number.isFinite(avgTickMs) && avgTickMs < 1.0;
  const requiresSub1MsGate = totalTicksExecuted >= 5000;
  const faunaWeaponBalanceOk =
    safeMinDomesticPop > 0 &&
    globalWeaponBudgetViolations === 0 &&
    globalCrisisFaunaAttackViolations === 0 &&
    (requiresSub1MsGate ? targetUnder1Ms : Number.isFinite(avgTickMs) && avgTickMs < MAX_TICK_BUDGET_MS);
  const workshopInteriorOk =
    globalWorkshopUnfocusedViolations === 0 &&
    globalWorkshopProgressFailures === 0 &&
    (requiresSub1MsGate ? targetUnder1Ms : Number.isFinite(avgTickMs) && avgTickMs < MAX_TICK_BUDGET_MS);

  // Gate 11: Unified Narrative & Tension Director 10,000-tick audit
  const dirBuf = createStorytellerRuntimeBuffer();
  const dirOut = createDirectorDecisionOut();
  let narrativeSoftLockViolations = 0;
  let consecutiveCrisisViolations = 0;
  let narrativeStoryYieldViolations = 0;
  let lastCrisisStep = -999;
  const dirTicks = 10_000;
  const dirStartMs = nowPerfMs();
  for (let i = 0; i < dirTicks; i += 1) {
    const storyBeat = i % 97 === 0;
    const struggling = i % 41 === 0;
    const level = i < 400 ? 1 : (i % 5) + 1;
    evaluateDirectorDecisionInto(
      dirBuf,
      {
        mainHouseLevel: level,
        cityHealth: struggling ? 0.18 : 0.45 + ((i % 10) * 0.05),
        economyHealth: struggling ? 0.2 : 0.5 + ((i % 7) * 0.05),
        resourceRatio: 0.55,
        ecosystemDanger: (i % 13) * 0.07,
        recentDefeatWeight: (i % 19) * 0.04,
        combatIntensity: (i % 11) * 0.08,
        dungeonPressure: (i % 17) * 0.05,
        nesyanPresence: (i % 20) * 0.04,
        crisesInLast24h: i % 5,
        activeCrisis: false,
        mainStoryBeatActive: storyBeat,
      },
      dirOut,
    );
    if (storyBeat && dirOut.utilityEventCode !== DIRECTOR_UTILITY_EVENT_CODES.NO_OP) {
      narrativeStoryYieldViolations += 1;
    }
    if (struggling && !storyBeat && dirOut.utilityEventCode === DIRECTOR_UTILITY_EVENT_CODES.CRISIS_FOREWARN) {
      narrativeSoftLockViolations += 1;
    }
    if (dirOut.utilityEventCode === DIRECTOR_UTILITY_EVENT_CODES.CRISIS_FOREWARN) {
      if (i - lastCrisisStep < STORYTELLER_MIN_RELIEF_TICKS) {
        consecutiveCrisisViolations += 1;
      }
      lastCrisisStep = i;
    }
  }
  const avgDirectorTickMs = Number(((nowPerfMs() - dirStartMs) / dirTicks).toFixed(5));
  const narrativeDirectorOk =
    narrativeSoftLockViolations === 0 &&
    consecutiveCrisisViolations === 0 &&
    narrativeStoryYieldViolations === 0 &&
    avgDirectorTickMs < 0.05;

  const gateChecks = {
    softLockPassed: globalSoftLockViolations === 0,
    diversityPassed:
      Number.isFinite(roundedMinDiversity) && roundedMinDiversity >= MIN_DIVERSITY_GATE,
    crisisCapPassed: globalMaxCrisesIn24h <= MAX_CRISES_PER_24H,
    climateStabilityPassed: globalClimateStabilityOk,
    performancePassed: Number.isFinite(avgTickMs) && avgTickMs < MAX_TICK_BUDGET_MS,
    playstyleDifferentiationPassed: playstyleDifferentiationOk,
    diplomacyNarrativePassed: diplomacyNarrativeOk,
    canonProtectionPassed: canonProtectionOk,
    faunaWeaponBalancePassed: faunaWeaponBalanceOk,
    workshopInteriorPassed: workshopInteriorOk,
    narrativeDirectorPassed: narrativeDirectorOk,
  };

  const passed =
    gateChecks.softLockPassed &&
    gateChecks.diversityPassed &&
    gateChecks.crisisCapPassed &&
    gateChecks.climateStabilityPassed &&
    gateChecks.performancePassed &&
    gateChecks.playstyleDifferentiationPassed &&
    gateChecks.diplomacyNarrativePassed &&
    gateChecks.canonProtectionPassed &&
    gateChecks.faunaWeaponBalancePassed &&
    gateChecks.workshopInteriorPassed &&
    gateChecks.narrativeDirectorPassed;

  const deterministicDigest = fnv1a64(
    JSON.stringify({
      seed,
      totalTicksExecuted,
      softLockViolations: globalSoftLockViolations,
      minDiversityScore: roundedMinDiversity,
      maxCrisesIn24h: globalMaxCrisesIn24h,
      climateStabilityOk: globalClimateStabilityOk,
      playstyleDifferentiationOk,
      diplomacyNarrativeOk,
      canonProtectionOk,
      faunaWeaponBalanceOk:
        safeMinDomesticPop > 0 &&
        globalWeaponBudgetViolations === 0 &&
        globalCrisisFaunaAttackViolations === 0,
      minDomesticFaunaPop: safeMinDomesticPop,
      maxWarRelationRatio: roundedMaxWarRatio,
      maxActiveArcs: globalMaxActiveArcs,
      checksums: scenarios.map((s) => s.checksum),
    }),
  );

  return {
    seed,
    totalTicksRequested,
    totalTicksExecuted,
    planets: planets.map((slot) => ({
      planetId: slot.blueprint.planetId,
      category: slot.category,
      archetypeKey: slot.blueprint.archetypeKey,
      gravityG: slot.blueprint.physics.gravityG,
      surfaceTempC: slot.blueprint.physics.surfaceTempC,
    })),
    gates: {
      softLockViolations: globalSoftLockViolations,
      minDiversityScore: roundedMinDiversity,
      maxCrisesIn24h: globalMaxCrisesIn24h,
      climateStabilityOk: globalClimateStabilityOk,
      avgTickMs,
      targetUnder2Ms: avgTickMs < TARGET_TICK_MS,
      playstyleDifferentiationOk,
      diplomacyNarrativeOk,
      maxWarRelationRatio: roundedMaxWarRatio,
      maxActiveArcs: globalMaxActiveArcs,
      strugglingCombatArcViolations: globalStrugglingCombatArcViolations,
      canonProtectionOk,
      eliminatedProtectedCount: globalEliminatedProtected,
      storyYieldViolations: globalStoryYieldViolations,
      faunaWeaponBalanceOk,
      minDomesticFaunaPop: safeMinDomesticPop,
      weaponBudgetViolations: globalWeaponBudgetViolations,
      crisisFaunaAttackViolations: globalCrisisFaunaAttackViolations,
      targetUnder1Ms,
      workshopInteriorOk,
      workshopUnfocusedViolations: globalWorkshopUnfocusedViolations,
      workshopProgressFailures: globalWorkshopProgressFailures,
      narrativeDirectorOk,
      narrativeSoftLockViolations,
      consecutiveCrisisViolations,
      narrativeStoryYieldViolations,
      avgDirectorTickMs,
    },
    gateChecks,
    passed,
    deterministicDigest,
    scenarios,
  };
}

export function formatFunEvalSummaryTable(report: FunEvalReport): string {
  const lines: string[] = [];
  lines.push('========================================================================');
  lines.push('  TakvinGenesisAI Studio — Fun-Eval Lab (Deterministic Balance Gate)');
  lines.push('========================================================================');
  lines.push(
    `  Seed: 0x${report.seed.toString(16)} | Ticks: ${report.totalTicksExecuted} | Digest: ${report.deterministicDigest}`,
  );
  lines.push('------------------------------------------------------------------------');
  lines.push('  Planets Tested:');
  for (const p of report.planets) {
    lines.push(
      `    - ${p.planetId.padEnd(8)} [${p.category.padEnd(14)}] ${p.archetypeKey} (g=${p.gravityG}, T=${p.surfaceTempC}C)`,
    );
  }
  lines.push('------------------------------------------------------------------------');
  lines.push('  Quality Gate Metrics (Pass/Fail):');
  lines.push(
    `    1. softLockViolations : ${String(report.gates.softLockViolations).padEnd(10)} (req: == 0)     -> ${report.gateChecks.softLockPassed ? 'PASS' : 'FAIL'}`,
  );
  lines.push(
    `    2. minDiversityScore  : ${String(report.gates.minDiversityScore).padEnd(10)} (req: >= 0.15)  -> ${report.gateChecks.diversityPassed ? 'PASS' : 'FAIL'}`,
  );
  lines.push(
    `    3. maxCrisesIn24h     : ${String(report.gates.maxCrisesIn24h).padEnd(10)} (req: <= ${MAX_CRISES_PER_24H})     -> ${report.gateChecks.crisisCapPassed ? 'PASS' : 'FAIL'}`,
  );
  lines.push(
    `    4. climateStabilityOk : ${String(report.gates.climateStabilityOk).padEnd(10)} (req: true)     -> ${report.gateChecks.climateStabilityPassed ? 'PASS' : 'FAIL'}`,
  );
  lines.push(
    `    5. avgTickMs          : ${`${report.gates.avgTickMs}ms`.padEnd(10)} (req: < 16.6ms, target < 2ms) -> ${report.gateChecks.performancePassed ? 'PASS' : 'FAIL'}`,
  );
  lines.push(
    `    6. playstyleDiffOk    : ${String(report.gates.playstyleDifferentiationOk).padEnd(10)} (req: true)     -> ${report.gateChecks.playstyleDifferentiationPassed ? 'PASS' : 'FAIL'}`,
  );
  lines.push(
    `    7. diplomacyNarrative : ${String(report.gates.diplomacyNarrativeOk).padEnd(10)} (war=${report.gates.maxWarRelationRatio}, arcs=${report.gates.maxActiveArcs}/3, crisisCombat=${report.gates.strugglingCombatArcViolations}) -> ${report.gateChecks.diplomacyNarrativePassed ? 'PASS' : 'FAIL'}`,
  );
  lines.push(
    `    8. canonProtectionOk  : ${String(report.gates.canonProtectionOk).padEnd(10)} (elimProt=${report.gates.eliminatedProtectedCount}, yieldViol=${report.gates.storyYieldViolations}) -> ${report.gateChecks.canonProtectionPassed ? 'PASS' : 'FAIL'}`,
  );
  lines.push(
    `    9. faunaWeaponBalance : ${String(report.gates.faunaWeaponBalanceOk).padEnd(10)} (minDom=${report.gates.minDomesticFaunaPop}, bdgViol=${report.gates.weaponBudgetViolations}, atkViol=${report.gates.crisisFaunaAttackViolations}, <1ms=${report.gates.targetUnder1Ms}) -> ${report.gateChecks.faunaWeaponBalancePassed ? 'PASS' : 'FAIL'}`,
  );
  lines.push(
    `   10. workshopInteriorOk : ${String(report.gates.workshopInteriorOk).padEnd(10)} (unfocusViol=${report.gates.workshopUnfocusedViolations}, progFail=${report.gates.workshopProgressFailures}, <1ms=${report.gates.targetUnder1Ms}) -> ${report.gateChecks.workshopInteriorPassed ? 'PASS' : 'FAIL'}`,
  );
  lines.push(
    `   11. narrativeDirectorOk: ${String(report.gates.narrativeDirectorOk).padEnd(10)} (softLock=${report.gates.narrativeSoftLockViolations}, consec=${report.gates.consecutiveCrisisViolations}, yield=${report.gates.narrativeStoryYieldViolations}, avg=${report.gates.avgDirectorTickMs}ms) -> ${report.gateChecks.narrativeDirectorPassed ? 'PASS' : 'FAIL'}`, 
  );
  lines.push('------------------------------------------------------------------------');
  lines.push('  Scenario Breakdown (5 Bots x 3 Planets):');
  lines.push(
    '  Bot                  | Planet  | Ticks | SoftLock | MinDiv | Max24h | Gen | Climate',
  );
  lines.push('  ---------------------+---------+-------+----------+--------+--------+-----+--------');
  for (const s of report.scenarios) {
    lines.push(
      `  ${s.botProfile.padEnd(20)} | ${s.planetId.padEnd(7)} | ${String(s.ticksExecuted).padStart(5)} | ${String(s.softLockViolations).padStart(8)} | ${s.minDiversityScore.toFixed(3).padStart(6)} | ${String(s.maxCrisesIn24h).padStart(6)} | ${String(s.finalGeneration).padStart(3)} | ${String(s.finalClimateId).padStart(3)} (${s.climateStabilityOk ? 'OK' : 'BAD'})`,
    );
  }
  lines.push('========================================================================');
  lines.push(`  OVERALL GATE RESULT: ${report.passed ? 'PASSED' : 'FAILED'}`);
  lines.push('========================================================================');
  return lines.join('\n');
}

export interface ParsedEvalCliArgs {
  readonly ticks: number;
  readonly seed: number;
  readonly jsonPath: string | null;
}

export function parseFunEvalCliArgs(argv: readonly string[]): ParsedEvalCliArgs {
  let ticks: number = DEFAULT_EVAL_TICKS;
  let seed: number = DEFAULT_WORLD_SEED;
  let jsonPath: string | null = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--ticks' && i + 1 < argv.length) {
      const parsed = Number(argv[i + 1]);
      if (Number.isFinite(parsed) && parsed >= 15) {
        ticks = Math.floor(parsed);
      }
      i += 1;
    } else if (arg.startsWith('--ticks=')) {
      const parsed = Number(arg.slice('--ticks='.length));
      if (Number.isFinite(parsed) && parsed >= 15) {
        ticks = Math.floor(parsed);
      }
    } else if (arg === '--seed' && i + 1 < argv.length) {
      const parsed = Number(argv[i + 1]);
      if (Number.isFinite(parsed) && parsed >= 0) {
        seed = Math.floor(parsed) >>> 0;
      }
      i += 1;
    } else if (arg.startsWith('--seed=')) {
      const parsed = Number(arg.slice('--seed='.length));
      if (Number.isFinite(parsed) && parsed >= 0) {
        seed = Math.floor(parsed) >>> 0;
      }
    } else if (arg === '--json' && i + 1 < argv.length) {
      const next = argv[i + 1]?.trim();
      if (next) jsonPath = next;
      i += 1;
    } else if (arg.startsWith('--json=')) {
      const next = arg.slice('--json='.length).trim();
      if (next) jsonPath = next;
    }
  }

  return { ticks, seed, jsonPath };
}

function isCliEntrypoint(): boolean {
  if (typeof process === 'undefined' || !Array.isArray(process.argv)) return false;
  const entry = process.argv[1] ?? '';
  return entry.replace(/\\/g, '/').endsWith('funEvalLab.ts');
}

if (isCliEntrypoint()) {
  const args = parseFunEvalCliArgs(process.argv.slice(2));
  const report = runFunEvalSuite({ totalTicks: args.ticks, seed: args.seed });
  console.log(formatFunEvalSummaryTable(report));

  if (args.jsonPath) {
    const resolved = path.resolve(process.cwd(), args.jsonPath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    fs.writeFileSync(resolved, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`Report written to: ${resolved}`);
  }

  if (!report.passed) {
    process.exitCode = 1;
  }
}
