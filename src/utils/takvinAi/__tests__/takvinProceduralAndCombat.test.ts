import { describe, expect, it } from 'vitest';
import { clearSaveLocalCaches } from '../../../services/gameService';
import {
  DEFAULT_WORLD_SEED,
  IRAN_SHAHR_PLANET_ID,
  IRAN_SHAHR_PLANET_INDEX,
  TOTAL_DAO_LAWS,
  TOTAL_PLANETS,
  TOTAL_RACES,
  evaluateDaoLawBalance,
  generateDaoLawBlueprint,
  generatePlanetBlueprint,
  generateRaceBlueprint,
  sanitizePhysicsProfile,
  type PlanetaryPhysicsProfile,
} from '../planetaryPhysicsAndWorldFactory';
import { DeterministicPrng } from '../prngAndSecurity';
import {
  applyBuildingProposalDecision,
  applyJobProposalDecision,
  buildCityHitlStorageKey,
  loadCityHitlStateFromStorage,
  proposeEmergentBuilding,
  proposeReactiveJob,
  saveCityHitlStateToStorage,
  synthesizeModularCreature,
  type CityTelemetryInput,
} from '../proceduralLifeAndCityFactory';
import {
  HUNTER_RANKS,
  TERRAIN_TYPE_MAGMA,
  TERRAIN_TYPE_WATER,
  TacticalEnemySquadAI,
  buildHunterGuildStorageKey,
  createTacticalSpatialMap,
  evaluatePromotionResult,
  generateHunterContract,
  generatePromotionExam,
  loadHunterGuildStateFromStorage,
  saveHunterGuildStateToStorage,
} from '../tacticalEnemyAndHunterEngine';
import { TakvinGenesisAI } from '../takvinAiCoreEngine';
import { getCounterSchool } from '../types';

const HIGH_GRAVITY_PHYSICS: PlanetaryPhysicsProfile = {
  gravityG: 2.4,
  atmosphereDensity: 1.2,
  surfaceTempC: 35,
  maxWalkableSlopeDeg: 28,
  fluidViscosity: 1.3,
  tectonicStability: 0.35,
  originEnergyDensity: 1.2,
};

const LOW_GRAVITY_PHYSICS: PlanetaryPhysicsProfile = {
  gravityG: 0.5,
  atmosphereDensity: 1.2,
  surfaceTempC: 18,
  maxWalkableSlopeDeg: 45,
  fluidViscosity: 0.9,
  tectonicStability: 0.85,
  originEnergyDensity: 1.0,
};

const THIN_AIR_HOT_PHYSICS: PlanetaryPhysicsProfile = {
  gravityG: 1.0,
  atmosphereDensity: 0.25,
  surfaceTempC: 88,
  maxWalkableSlopeDeg: 35,
  fluidViscosity: 1.1,
  tectonicStability: 0.6,
  originEnergyDensity: 1.8,
};

function makeCityTelemetry(overrides?: Partial<CityTelemetryInput>): CityTelemetryInput {
  return {
    cityId: 'city_parsa',
    saveId: 'save_p2',
    realmId: 'seed_23',
    population: 1800,
    economyHealth: 0.68,
    happiness: 0.72,
    security: 0.62,
    humidity: 0.45,
    magmaProximity: 0.1,
    housingDeficit: 0.3,
    workforceShortage: 0.2,
    dominantSchool: 1,
    existingBuildingsCount: 14,
    existingJobsCount: 9,
    nowMs: 1_700_000_000_000,
    ...overrides,
  };
}

describe('TakvinGenesisAI Phase 2 — Physics, Procedural Factory, Tactical Combat & Hunter Guild', () => {
  it('1. deterministically generates 100 unique planets (with dedicated seed_23 Iran-Shahr), 100 adapted races, and 3,000 balanced Dao laws scaled by originEnergyDensity', () => {
    const planetIds = new Set<string>();
    const planetSeeds = new Set<number>();
    for (let i = 0; i < TOTAL_PLANETS; i += 1) {
      const p1 = generatePlanetBlueprint(i, DEFAULT_WORLD_SEED);
      const p2 = generatePlanetBlueprint(i, DEFAULT_WORLD_SEED);
      expect(p1).toEqual(p2);
      planetIds.add(p1.planetId);
      planetSeeds.add(p1.planetSeed);

      // All 7 physical parameters must stay finite within bounds
      expect(p1.physics.gravityG).toBeGreaterThanOrEqual(0.3);
      expect(p1.physics.gravityG).toBeLessThanOrEqual(2.8);
      expect(p1.physics.atmosphereDensity).toBeGreaterThanOrEqual(0.1);
      expect(p1.physics.atmosphereDensity).toBeLessThanOrEqual(2.5);
      expect(p1.physics.surfaceTempC).toBeGreaterThanOrEqual(-120);
      expect(p1.physics.surfaceTempC).toBeLessThanOrEqual(180);
      expect(p1.physics.maxWalkableSlopeDeg).toBeGreaterThanOrEqual(15);
      expect(p1.physics.maxWalkableSlopeDeg).toBeLessThanOrEqual(55);
      expect(p1.physics.fluidViscosity).toBeGreaterThanOrEqual(0.2);
      expect(p1.physics.fluidViscosity).toBeLessThanOrEqual(3.0);
      expect(p1.physics.tectonicStability).toBeGreaterThanOrEqual(0);
      expect(p1.physics.tectonicStability).toBeLessThanOrEqual(1);
      expect(p1.physics.originEnergyDensity).toBeGreaterThanOrEqual(0.2);
      expect(p1.physics.originEnergyDensity).toBeLessThanOrEqual(2.5);
    }
    expect(planetIds.size).toBe(100);
    expect(planetSeeds.size).toBe(100);

    // Special temperate profile for seed_23 (Iran-Shahr)
    const iranShahr = generatePlanetBlueprint(IRAN_SHAHR_PLANET_INDEX, DEFAULT_WORLD_SEED);
    expect(iranShahr.planetId).toBe(IRAN_SHAHR_PLANET_ID);
    expect(iranShahr.isIranShahr).toBe(true);
    expect(iranShahr.physics.gravityG).toBe(1.0);
    expect(iranShahr.physics.surfaceTempC).toBeGreaterThanOrEqual(15);
    expect(iranShahr.physics.surfaceTempC).toBeLessThanOrEqual(28);
    expect(iranShahr.habitabilityScore).toBeGreaterThan(0.85);

    // 100 unique races adapted physically to gravity
    const raceIds = new Set<string>();
    const raceArchetypes = new Set<string>();
    for (let i = 0; i < TOTAL_RACES; i += 1) {
      const rLow = generateRaceBlueprint(i, LOW_GRAVITY_PHYSICS);
      const rHigh = generateRaceBlueprint(i, HIGH_GRAVITY_PHYSICS);
      expect(rLow.raceId).toBe(rHigh.raceId);
      expect(rHigh.statureFactor).toBeLessThan(rLow.statureFactor);
      expect(rHigh.leapFactor).toBeLessThan(rLow.leapFactor);
      expect(rHigh.stamina).toBeGreaterThanOrEqual(rLow.stamina);
      raceIds.add(rLow.raceId);
      raceArchetypes.add(rLow.archetypeKey);
    }
    expect(raceIds.size).toBe(100);
    expect(raceArchetypes.size).toBeGreaterThanOrEqual(20);

    // 3,000 balanced Dao laws across 10 domains with mandatory two-way feedback
    const lawIds = new Set<string>();
    const domains = new Set<number>();
    const lowOrigin = { ...LOW_GRAVITY_PHYSICS, originEnergyDensity: 0.4 };
    const highOrigin = { ...LOW_GRAVITY_PHYSICS, originEnergyDensity: 2.3 };
    for (let i = 0; i < TOTAL_DAO_LAWS; i += 1) {
      const law = generateDaoLawBlueprint(i, iranShahr.physics);
      const balance = evaluateDaoLawBalance(law);
      expect(balance.hasTwoWayFeedback).toBe(true);
      expect(balance.isBalanced).toBe(true);
      expect(law.benefitPoints).toBeLessThanOrEqual(law.pointBuyBudget);
      expect(Number.isFinite(law.backlashRisk)).toBe(true);
      lawIds.add(law.lawId);
      domains.add(law.domainIndex);
    }
    expect(lawIds.size).toBe(3000);
    expect(domains.size).toBe(10);

    // originEnergyDensity directly scales Dao law power and tension
    const lawLowE = generateDaoLawBlueprint(42, lowOrigin);
    const lawHighE = generateDaoLawBlueprint(42, highOrigin);
    expect(lawHighE.originEnergyScale).toBeGreaterThan(lawLowE.originEnergyScale);
    expect(lawHighE.benefits[0].effectiveMagnitude).toBeGreaterThan(
      lawLowE.benefits[0].effectiveMagnitude,
    );
    expect(lawHighE.tradeoffs[0].effectiveSeverity).toBeGreaterThan(
      lawLowE.tradeoffs[0].effectiveSeverity,
    );

    // Non-finite input shielding
    const sanitized = sanitizePhysicsProfile({
      gravityG: Number.NaN,
      atmosphereDensity: Number.POSITIVE_INFINITY,
      surfaceTempC: Number.NEGATIVE_INFINITY,
      maxWalkableSlopeDeg: 999,
      fluidViscosity: -5,
      tectonicStability: 4,
      originEnergyDensity: Number.NaN,
    });
    expect(Object.values(sanitized).every((v) => Number.isFinite(v))).toBe(true);
  });

  it('2. adapts creature anatomy and building foundations across 2.4G vs 0.5G, forbids wings in thin air, and adds thermal skin above 60C', () => {
    const highGCreature = synthesizeModularCreature(777, HIGH_GRAVITY_PHYSICS, 0);
    const lowGCreature = synthesizeModularCreature(777, LOW_GRAVITY_PHYSICS, 0);

    // High gravity compresses body height, shortens limbs, widens stance, lowers jump speed
    expect(highGCreature.heightMeters).toBeLessThan(lowGCreature.heightMeters);
    expect(highGCreature.limbLengthMeters).toBeLessThan(lowGCreature.limbLengthMeters);
    expect(highGCreature.scaleXYZ.x).toBeGreaterThan(lowGCreature.scaleXYZ.x);
    expect(highGCreature.jumpSpeedMps).toBeLessThan(lowGCreature.jumpSpeedMps);

    // Determinism check
    expect(synthesizeModularCreature(777, HIGH_GRAVITY_PHYSICS, 0)).toEqual(highGCreature);

    // Thin atmosphere MUST eliminate flight wings across many seeds; hot planet (> 60C) MUST grant heat-resistant skin
    for (let seed = 1; seed <= 50; seed += 1) {
      const thinHot = synthesizeModularCreature(seed, THIN_AIR_HOT_PHYSICS, (seed % 4) as 0 | 1 | 2 | 3);
      expect(thinHot.hasFlightWings).toBe(false);
      expect(thinHot.wingSpanMeters).toBe(0);
      expect(thinHot.parts.appendageKey.includes('wing')).toBe(false);
      expect(thinHot.parts.appendageKey.includes('glider')).toBe(false);
      expect(thinHot.heatResistantSkin).toBe(true);
      expect(thinHot.thermalArmorRating).toBeGreaterThanOrEqual(0.75);
    }

    // Emergent building foundation: 2.4G + low stability => wider base, lower height, seismic bracing
    const highGBldg = proposeEmergentBuilding(
      makeCityTelemetry(),
      HIGH_GRAVITY_PHYSICS,
      new DeterministicPrng(555),
    );
    const lowGBldg = proposeEmergentBuilding(
      makeCityTelemetry(),
      LOW_GRAVITY_PHYSICS,
      new DeterministicPrng(555),
    );
    expect(highGBldg.grammar.foundationWidthFactor).toBeGreaterThan(
      lowGBldg.grammar.foundationWidthFactor,
    );
    expect(highGBldg.grammar.maxHeightMeters).toBeLessThan(lowGBldg.grammar.maxHeightMeters);
    expect(highGBldg.grammar.seismicBraceCount).toBeGreaterThanOrEqual(2);
  });

  it('3. enforces HITL proposal -> approve/reject lifecycle for emergent buildings and reactive jobs with pure structural keys', () => {
    const prng = new DeterministicPrng(2025);
    const bldgProposal = proposeEmergentBuilding(
      makeCityTelemetry({ magmaProximity: 0.72 }),
      THIN_AIR_HOT_PHYSICS,
      prng,
    );
    expect(bldgProposal.status).toBe('proposed');
    expect(bldgProposal.decidedAtMs).toBe(0);
    expect(bldgProposal.grammar.roofKey).toBe('roof_thermal_shield_cap');

    // Structural keys only (no Persian or spaces)
    expect(bldgProposal.archetypeKey).not.toMatch(/[\s\u0600-\u06FF]/);
    expect(bldgProposal.narrativeKey).not.toMatch(/[\s\u0600-\u06FF]/);

    const approvedBldg = applyBuildingProposalDecision(bldgProposal, 'approved', 1_700_000_010_000);
    expect(bldgProposal.status).toBe('proposed'); // immutable
    expect(approvedBldg.status).toBe('approved');
    expect(approvedBldg.decidedAtMs).toBe(1_700_000_010_000);

    const jobProposal = proposeReactiveJob(
      makeCityTelemetry({ magmaProximity: 0.8 }),
      THIN_AIR_HOT_PHYSICS,
      prng,
    );
    expect(jobProposal.status).toBe('proposed');
    expect(jobProposal.jobKey).toBe('job_thermal_vent_keeper');
    expect(jobProposal.triggerNeedKey).toBe('need_magma_climate');
    expect(jobProposal.narrativeKey).not.toMatch(/[\s\u0600-\u06FF]/);

    const rejectedJob = applyJobProposalDecision(jobProposal, 'rejected', 1_700_000_020_000);
    expect(jobProposal.status).toBe('proposed'); // immutable
    expect(rejectedJob.status).toBe('rejected');

    // Humidity-triggered reactive job
    const humidJob = proposeReactiveJob(
      makeCityTelemetry({ magmaProximity: 0.05, humidity: 0.85 }),
      LOW_GRAVITY_PHYSICS,
      prng,
    );
    expect(humidJob.jobKey).toBe('job_canal_sluice_warden');
  });

  it('4. prevents ground enemy units from entering magma or steep slopes and scales speed/jump by gravity & viscosity', () => {
    const map = createTacticalSpatialMap(12, 12, 1.0);
    // Block cell (4, 5) with magma and cell (5, 5) with steep slope > 28deg
    map.terrainTypes[5 * map.width + 4] = TERRAIN_TYPE_MAGMA;
    map.slopesDeg[5 * map.width + 5] = 48;
    // Water cell at (2, 2)
    map.terrainTypes[2 * map.width + 2] = TERRAIN_TYPE_WATER;

    const ai = new TacticalEnemySquadAI(8);
    ai.resetSquad([
      { x: 3.5, y: 5.5, maxHp: 100, speedBase: 5, jumpRangeBase: 4, role: 'vanguard', rank: 'F', school: 0 },
      { x: 2.5, y: 2.5, maxHp: 100, speedBase: 5, jumpRangeBase: 4, role: 'vanguard', rank: 'F', school: 0 },
    ]);

    for (let step = 0; step < 30; step += 1) {
      ai.stepSquadZeroAlloc(0.05, 8.5, 5.5, 1, HIGH_GRAVITY_PHYSICS, map);
      const u0 = ai.getUnitSnapshot(0);
      const gx = Math.floor(u0.x);
      const gy = Math.floor(u0.y);
      const cellIdx = gy * map.width + gx;
      expect(map.terrainTypes[cellIdx]).not.toBe(TERRAIN_TYPE_MAGMA);
      expect(map.slopesDeg[cellIdx]).toBeLessThanOrEqual(HIGH_GRAVITY_PHYSICS.maxWalkableSlopeDeg);
    }

    // Compare effective speed & jump between low-G and high-G viscous water
    const waterLow = new TacticalEnemySquadAI(2);
    waterLow.resetSquad([
      { x: 2.5, y: 2.5, maxHp: 100, speedBase: 5, jumpRangeBase: 4, role: 'vanguard', rank: 'F', school: 0 },
    ]);
    waterLow.stepSquadZeroAlloc(0.05, 8, 2.5, 0, LOW_GRAVITY_PHYSICS, map);

    const waterHigh = new TacticalEnemySquadAI(2);
    waterHigh.resetSquad([
      { x: 2.5, y: 2.5, maxHp: 100, speedBase: 5, jumpRangeBase: 4, role: 'vanguard', rank: 'F', school: 0 },
    ]);
    waterHigh.stepSquadZeroAlloc(
      0.05,
      8,
      2.5,
      0,
      { ...HIGH_GRAVITY_PHYSICS, fluidViscosity: 2.8 },
      map,
    );

    expect(waterHigh.getUnitSnapshot(0).effectiveSpeed).toBeLessThan(
      waterLow.getUnitSnapshot(0).effectiveSpeed,
    );
    expect(waterHigh.getUnitSnapshot(0).effectiveJumpRange).toBeLessThan(
      waterLow.getUnitSnapshot(0).effectiveJumpRange,
    );
  });

  it('5. differentiates F-rank vs S-rank enemy tactics (flanking, low-HP retreat, school matchup, and aggressionTimer commit)', () => {
    const map = createTacticalSpatialMap(20, 20, 1.0);
    const ai = new TacticalEnemySquadAI(4);
    ai.resetSquad([
      // Unit 0: Rank F vanguard at low HP -> still charges directly
      { x: 5, y: 10, maxHp: 100, hp: 20, maxAggressionTime: 3.0, role: 'vanguard', rank: 'F', school: 1 },
      // Unit 1: Rank S flanker at full HP -> flanks around player
      { x: 5, y: 10, maxHp: 100, hp: 100, maxAggressionTime: 3.0, role: 'flanker', rank: 'S', school: 0 },
      // Unit 2: Rank S vanguard at low HP -> retreats
      { x: 5, y: 10, maxHp: 100, hp: 25, maxAggressionTime: 3.0, role: 'vanguard', rank: 'S', school: 3 },
    ]);

    // Player at (10, 10) with school 1 (myth): science (0) beats myth (1), arcana (3) loses to mysticism (2)
    ai.stepSquadZeroAlloc(0.05, 10, 10, 1, LOW_GRAVITY_PHYSICS, map);
    const rankF = ai.getUnitSnapshot(0);
    const rankSFlank = ai.getUnitSnapshot(1);
    const rankSRetreat = ai.getUnitSnapshot(2);

    expect(rankF.order).toBe('ADVANCE');
    expect(rankSFlank.order).toBe('FLANK');
    expect(rankSFlank.schoolMatchupMul).toBeGreaterThan(1.0);
    expect(rankSRetreat.order).toBe('RETREAT');

    // Advance past aggressionTimer -> retreating S-rank MUST commit to attack (anti-attrition)
    for (let k = 0; k < 70; k += 1) {
      ai.stepSquadZeroAlloc(0.05, 10, 10, 1, LOW_GRAVITY_PHYSICS, map);
    }
    const afterTimer = ai.getUnitSnapshot(2);
    expect(afterTimer.order).toBe('COMMIT_RUSH');
  });

  it('6. runs full F -> S Hunter Guild lifecycle with contracts, counter-school bosses from rank C+, and planetary physical constraints', () => {
    const prng = new DeterministicPrng(9001);
    const playerSchool = 0 as const; // science -> countered by 3 (arcana)
    const expectedCounter = getCounterSchool(playerSchool);
    let currentRank = HUNTER_RANKS[0];
    let totalScore = 0;
    let prevDanger = 0;

    for (let i = 0; i < HUNTER_RANKS.length - 1; i += 1) {
      const rank = HUNTER_RANKS[i];
      expect(currentRank).toBe(rank);

      const contract = generateHunterContract(rank, HIGH_GRAVITY_PHYSICS, playerSchool, prng);
      expect(contract.rank).toBe(rank);
      expect(contract.monsterBlueprint.heightMeters).toBeGreaterThan(0);
      expect(contract.dangerMultiplier).toBeGreaterThan(prevDanger * 0.9);
      prevDanger = contract.dangerMultiplier;

      const exam = generatePromotionExam(rank, HIGH_GRAVITY_PHYSICS, playerSchool, prng);
      expect(exam.currentRank).toBe(rank);
      expect(exam.targetRank).toBe(HUNTER_RANKS[i + 1]);
      expect(exam.physicalConstraintKey.length).toBeGreaterThan(0);

      // Rank C and above MUST spawn an evolved boss countering player's school
      if (i >= 3) {
        expect(exam.isCounterSchoolBoss).toBe(true);
        expect(exam.bossSchool).toBe(expectedCounter);
      }

      // Insufficient score fails promotion
      const failRes = evaluatePromotionResult(exam, {
        currentScore: exam.requiredPoints - 1,
        bossDefeated: true,
        constraintRespected: true,
        elapsedSec: 60,
      });
      expect(failRes.passed).toBe(false);
      expect(failRes.promoted).toBe(false);
      expect(failRes.failureReasonKeys).toContain('fail_insufficient_points');

      // Satisfying points + boss + constraint passes and promotes safely
      totalScore = Math.max(totalScore, exam.requiredPoints);
      const passRes = evaluatePromotionResult(exam, {
        currentScore: totalScore,
        bossDefeated: true,
        constraintRespected: true,
        elapsedSec: 95,
      });
      expect(passRes.passed).toBe(true);
      expect(passRes.promoted).toBe(true);
      expect(passRes.nextRank).toBe(HUNTER_RANKS[i + 1]);
      currentRank = passRes.nextRank;
    }

    expect(currentRank).toBe('S');

    // S mastery exam stays safely at S without returning null
    const mastery = generatePromotionExam('S', THIN_AIR_HOT_PHYSICS, playerSchool, prng);
    expect(mastery.isMaxRank).toBe(true);
    expect(mastery.targetRank).toBe('S');
    expect(mastery.isCounterSchoolBoss).toBe(true);
    expect(mastery.bossSchool).toBe(expectedCounter);
  });

  it('7. meets high-speed batch generation and 60 FPS Zero-Alloc combat budgets without NaN', () => {
    const t0 = performance.now();
    for (let i = 0; i < TOTAL_PLANETS; i += 1) {
      const p = generatePlanetBlueprint(i);
      if (!Number.isFinite(p.hazardRating)) throw new Error('NaN hazardRating');
    }
    for (let i = 0; i < TOTAL_RACES; i += 1) {
      const r = generateRaceBlueprint(i, HIGH_GRAVITY_PHYSICS);
      if (!Number.isFinite(r.baseHealth)) throw new Error('NaN baseHealth');
    }
    for (let i = 0; i < TOTAL_DAO_LAWS; i += 1) {
      const l = generateDaoLawBlueprint(i, LOW_GRAVITY_PHYSICS);
      if (!Number.isFinite(l.netBalanceScore)) throw new Error('NaN netBalanceScore');
    }
    const genDurationMs = performance.now() - t0;
    expect(genDurationMs).toBeLessThan(250);

    // 256-unit tactical step must run far below 16.6ms frame budget
    const map = createTacticalSpatialMap(32, 32, 1.0);
    const squad = new TacticalEnemySquadAI(256);
    const init = Array.from({ length: 256 }, (_, idx) => ({
      x: (idx % 16) * 1.8 + 1,
      y: Math.floor(idx / 16) * 1.8 + 1,
      maxHp: 120,
      role: (['vanguard', 'ranged', 'flanker', 'support'] as const)[idx % 4],
      rank: HUNTER_RANKS[idx % HUNTER_RANKS.length],
      school: (idx % 4) as 0 | 1 | 2 | 3,
    }));
    squad.resetSquad(init);

    const stepStart = performance.now();
    squad.stepSquadZeroAlloc(1 / 60, 16, 16, 2, HIGH_GRAVITY_PHYSICS, map);
    const stepMs = performance.now() - stepStart;
    expect(stepMs).toBeLessThan(16.6);
  });

  it('8. emits HITL building/job actions from TakvinGenesisAI core and cleans saveId+realmId scoped caches via clearSaveLocalCaches', () => {
    const t0 = 1_700_000_000_000;
    const ai = new TakvinGenesisAI({ saveId: 'save_hitl', realmId: 'seed_23', seed: 123, createdAtMs: t0 });

    const bldgAction = ai.tick({
      nowMs: t0 + 1000,
      saveId: 'save_hitl',
      realmId: 'seed_23',
      unlockLayer: 1,
      economyHealth: 0.6,
      population: 500,
      happiness: 0.65,
      security: 0.7,
      warCount: 0,
      alliedCount: 1,
      tradeCount: 2,
      cityCount: 2,
      dominantPlayerSchool: 1,
      thermalTier: 'cool',
      cityNeedsEmergentBuilding: true,
      activeCityId: 'city_isfahan',
    });
    expect(bldgAction.action).toBe('PROPOSE_EMERGENT_BUILDING');
    expect(bldgAction.requiresHumanApproval).toBe(true);
    expect(bldgAction.messageFa.length).toBeGreaterThan(0);

    const jobAction = ai.tick({
      nowMs: t0 + 2000,
      saveId: 'save_hitl',
      realmId: 'seed_23',
      unlockLayer: 1,
      economyHealth: 0.6,
      population: 500,
      happiness: 0.65,
      security: 0.7,
      warCount: 0,
      alliedCount: 1,
      tradeCount: 2,
      cityCount: 2,
      dominantPlayerSchool: 1,
      thermalTier: 'cool',
      cityNeedsEmergentBuilding: true, // cooling down
      cityNeedsReactiveJob: true,
      activeCityId: 'city_isfahan',
    });
    expect(jobAction.action).toBe('PROPOSE_REACTIVE_JOB');
    expect(jobAction.requiresHumanApproval).toBe(true);

    // Scoped localStorage persistence & clearSaveLocalCaches integration
    const store = new Map<string, string>();
    const fakeLocalStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() { return store.size; },
    };
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = { localStorage: fakeLocalStorage };

    try {
      const prng = new DeterministicPrng(321);
      const bProp = proposeEmergentBuilding(makeCityTelemetry({ saveId: 'save_hitl' }), LOW_GRAVITY_PHYSICS, prng);
      saveCityHitlStateToStorage({ saveId: 'save_hitl', realmId: 'seed_23', buildings: [bProp], jobs: [] });
      saveCityHitlStateToStorage({ saveId: 'save_other', realmId: 'seed_23', buildings: [bProp], jobs: [] });
      saveHunterGuildStateToStorage({
        saveId: 'save_hitl',
        realmId: 'seed_23',
        currentRank: 'C',
        totalPoints: 500,
        reputation: 120,
        completedContracts: 8,
        examsPassed: 3,
      });
      saveHunterGuildStateToStorage({
        saveId: 'save_other',
        realmId: 'seed_23',
        currentRank: 'B',
        totalPoints: 900,
        reputation: 220,
        completedContracts: 14,
        examsPassed: 4,
      });

      expect(loadCityHitlStateFromStorage('save_hitl', 'seed_23').buildings).toHaveLength(1);
      expect(loadHunterGuildStateFromStorage('save_hitl', 'seed_23').currentRank).toBe('C');
      expect(store.has(buildCityHitlStorageKey('save_hitl', 'seed_23'))).toBe(true);
      expect(store.has(buildHunterGuildStorageKey('save_hitl', 'seed_23'))).toBe(true);

      clearSaveLocalCaches('save_hitl');

      expect(store.has(buildCityHitlStorageKey('save_hitl', 'seed_23'))).toBe(false);
      expect(store.has(buildHunterGuildStorageKey('save_hitl', 'seed_23'))).toBe(false);
      expect(store.has(buildCityHitlStorageKey('save_other', 'seed_23'))).toBe(true);
      expect(store.has(buildHunterGuildStorageKey('save_other', 'seed_23'))).toBe(true);
    } finally {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  });
});
