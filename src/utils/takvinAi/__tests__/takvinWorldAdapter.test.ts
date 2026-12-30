import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  clearSaveLocalCaches,
} from '../../../services/gameService';
import {
  completeHuntContract,
  createDefaultHunterGuildProgress,
  startEndlessHunterDispatch,
} from '../../hunterGuildEngine';
import {
  IRAN_SHAHR_PHYSICS_PROFILE,
  generatePlanetBlueprint,
} from '../planetaryPhysicsAndWorldFactory';
import { DeterministicPrng } from '../prngAndSecurity';
import {
  TERRAIN_TYPE_MAGMA,
  TERRAIN_TYPE_WATER,
  createTacticalSpatialMap,
  generateHunterContract,
  generatePromotionExam,
} from '../tacticalEnemyAndHunterEngine';
import {
  translateBuildingBenefitFa,
  translateBuildingPartFa,
  translateBuildingReasonFa,
  translateBuildingTradeoffFa,
  translateConstraintFa,
  translateCreatureArchetypeFa,
  translateFailureReasonFa,
  translateJobFa,
  translateJobHazardFa,
  translateJobNeedFa,
  translateJobOutputFa,
  translateProposalForPlayerFa,
  translateRankFa,
  translateSchoolFa,
  translateTacticFa,
} from '../takvinAiNarrativeDictionary';
import {
  ARCHITECT_PROPOSAL_DECISIONS_PREFIX,
  DEFAULT_PLANET3D_RADIUS,
  SPATIAL_CH_HAZARD,
  SPATIAL_CH_IMPASSABLE,
  SPATIAL_CH_MOISTURE,
  adaptAiContractToGuildContract,
  adaptPromotionExamToGuildChallenge,
  buildArchitectDecisionsStorageKey,
  createGridCellOut,
  createWorldPosOut,
  enqueueHitlProposalIfEligible,
  isSpatialCellPassable,
  loadArchitectProposalDecisions,
  readSpatialCellHazard,
  recordArchitectProposalDecision,
  resolveArchitectProposalEconomyEffect,
  spatialGridToWorld,
  syncTerrainHazardToGrid,
  worldToSpatialGrid,
} from '../takvinWorldAdapter';
import {
  SPATIAL_BUFFER_LEN,
  SPATIAL_CHANNELS,
  SPATIAL_GRID_SIZE,
  type AiActionProposal,
  type CosmicSchoolId,
} from '../types';

const LATIN_LETTER_RE = /[A-Za-z]/;

function assertPurePersian(text: string, label: string): void {
  expect(text.trim().length, `${label} must not be empty`).toBeGreaterThan(0);
  expect(LATIN_LETTER_RE.test(text), `${label} must not contain Latin letters: "${text}"`).toBe(false);
}

describe('takvinWorldAdapter & Phase 3 AI Integration', () => {
  let prevWindow: unknown;
  let store: Map<string, string>;

  beforeEach(() => {
    store = new Map<string, string>();
    const fakeLocalStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => {
        store.clear();
      },
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() {
        return store.size;
      },
    };
    prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = { localStorage: fakeLocalStorage };
  });

  afterEach(() => {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  });

  it('round-trips worldToSpatialGrid and spatialGridToWorld across poles, equator, and all 1024 cells with zero allocation', () => {
    const cellOut = createGridCellOut();
    const posOut = createWorldPosOut();

    // Every cell center in 32x32 must map back strictly to itself and reuse `out`
    for (let gy = 0; gy < SPATIAL_GRID_SIZE; gy += 1) {
      for (let gx = 0; gx < SPATIAL_GRID_SIZE; gx += 1) {
        const pRet = spatialGridToWorld(gx, gy, DEFAULT_PLANET3D_RADIUS, posOut);
        expect(pRet).toBe(posOut);
        expect(Number.isFinite(posOut.x)).toBe(true);
        expect(Number.isFinite(posOut.y)).toBe(true);
        expect(Number.isFinite(posOut.z)).toBe(true);

        const len = Math.hypot(posOut.x, posOut.y, posOut.z);
        expect(Math.abs(len - DEFAULT_PLANET3D_RADIUS)).toBeLessThan(0.05);

        const cRet = worldToSpatialGrid(
          posOut.x,
          posOut.y,
          posOut.z,
          DEFAULT_PLANET3D_RADIUS,
          cellOut,
        );
        expect(cRet).toBe(cellOut);
        expect(cellOut.gx).toBe(gx);
        expect(cellOut.gy).toBe(gy);
      }
    }

    // Explicit pole checks
    worldToSpatialGrid(0, DEFAULT_PLANET3D_RADIUS, 0, DEFAULT_PLANET3D_RADIUS, cellOut);
    expect(cellOut.gy).toBe(0);
    expect(cellOut.gx).toBeGreaterThanOrEqual(0);
    expect(cellOut.gx).toBeLessThanOrEqual(31);

    worldToSpatialGrid(0, -DEFAULT_PLANET3D_RADIUS, 0, DEFAULT_PLANET3D_RADIUS, cellOut);
    expect(cellOut.gy).toBe(31);
    expect(cellOut.gx).toBeGreaterThanOrEqual(0);
    expect(cellOut.gx).toBeLessThanOrEqual(31);

    // Explicit equator check
    worldToSpatialGrid(DEFAULT_PLANET3D_RADIUS, 0, 0, DEFAULT_PLANET3D_RADIUS, cellOut);
    expect(cellOut.gy).toBe(16);
    expect(cellOut.gx).toBe(16);
  });

  it('guards NaN, Infinity, -Infinity, and degenerate origin inputs without leaving 0..31 bounds', () => {
    const cellOut = createGridCellOut();
    const posOut = createWorldPosOut();

    worldToSpatialGrid(Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NaN, cellOut);
    expect(Number.isFinite(cellOut.gx)).toBe(true);
    expect(Number.isFinite(cellOut.gy)).toBe(true);
    expect(cellOut.gx).toBeGreaterThanOrEqual(0);
    expect(cellOut.gx).toBeLessThanOrEqual(31);
    expect(cellOut.gy).toBeGreaterThanOrEqual(0);
    expect(cellOut.gy).toBeLessThanOrEqual(31);

    // Degenerate origin
    worldToSpatialGrid(0, 0, 0, DEFAULT_PLANET3D_RADIUS, cellOut);
    expect(cellOut.gx).toBe(16);
    expect(cellOut.gy).toBe(16);

    spatialGridToWorld(Number.NaN, 999, Number.NEGATIVE_INFINITY, posOut);
    expect(Number.isFinite(posOut.x)).toBe(true);
    expect(Number.isFinite(posOut.y)).toBe(true);
    expect(Number.isFinite(posOut.z)).toBe(true);
  });

  it('syncs magma, steep slopes, and moisture accurately onto both Float32Array and TacticalSpatialMap grids', () => {
    const buffer = new Float32Array(SPATIAL_BUFFER_LEN);

    // Flat walkable wet cell
    const calmHazard = syncTerrainHazardToGrid(buffer, 5, 7, 0.8, false, 12, 36);
    expect(calmHazard).toBeLessThan(0.5);
    expect(isSpatialCellPassable(buffer, 5, 7, 36)).toBe(true);
    const wetBase = (7 * SPATIAL_GRID_SIZE + 5) * SPATIAL_CHANNELS;
    expect(buffer[wetBase + SPATIAL_CH_MOISTURE]).toBeCloseTo(0.8, 3);
    expect(buffer[wetBase + SPATIAL_CH_IMPASSABLE]).toBe(0);

    // Magma cell blocks passage immediately
    const magmaHazard = syncTerrainHazardToGrid(buffer, 10, 12, 0.1, true, 5, 36);
    expect(magmaHazard).toBe(1);
    expect(readSpatialCellHazard(buffer, 10, 12, 36)).toBe(1);
    expect(isSpatialCellPassable(buffer, 10, 12, 36)).toBe(false);
    const magmaBase = (12 * SPATIAL_GRID_SIZE + 10) * SPATIAL_CHANNELS;
    expect(buffer[magmaBase + SPATIAL_CH_HAZARD]).toBe(1);
    expect(buffer[magmaBase + SPATIAL_CH_IMPASSABLE]).toBe(1);

    // Steep slope exceeding maxWalkableSlopeDeg blocks passage
    const slopeHazard = syncTerrainHazardToGrid(buffer, 20, 4, 0.2, false, 48, 36);
    expect(slopeHazard).toBeGreaterThanOrEqual(0.85);
    expect(isSpatialCellPassable(buffer, 20, 4, 36)).toBe(false);

    // TacticalSpatialMap mirror sync
    const tacMap = createTacticalSpatialMap(32, 32, 1.0);
    syncTerrainHazardToGrid(tacMap, 3, 4, 0.9, false, 10, 36);
    expect(tacMap.terrainTypes[4 * 32 + 3]).toBe(TERRAIN_TYPE_WATER);
    expect(isSpatialCellPassable(tacMap, 3, 4, 36)).toBe(true);

    syncTerrainHazardToGrid(tacMap, 8, 9, 0.0, true, 5, 36);
    expect(tacMap.terrainTypes[9 * 32 + 8]).toBe(TERRAIN_TYPE_MAGMA);
    expect(isSpatialCellPassable(tacMap, 8, 9, 36)).toBe(false);
    expect(readSpatialCellHazard(tacMap, 8, 9, 36)).toBe(1);

    syncTerrainHazardToGrid(tacMap, 15, 15, 0.0, false, 52, 36);
    expect(isSpatialCellPassable(tacMap, 15, 15, 36)).toBe(false);
  });

  it('adapts AI contracts and promotion exams to exact hunterGuildEngine.ts structures', () => {
    const prng = new DeterministicPrng(424242);
    const volcanicPlanet = generatePlanetBlueprint(1, 0x7a4b9c23);

    const aiContract = generateHunterContract('C', volcanicPlanet.physics, 0, prng);
    const adaptedContract = adaptAiContractToGuildContract(aiContract, volcanicPlanet.physics);

    expect(adaptedContract.id.startsWith('ai_')).toBe(true);
    expect(adaptedContract.requiredRank).toBe('C');
    expect(adaptedContract.difficultyPower).toBeGreaterThan(0);
    expect(adaptedContract.goldReward).toBeGreaterThan(0);
    expect(adaptedContract.manaStoneReward).toBeGreaterThan(0);
    expect(adaptedContract.hunterXpReward).toBeGreaterThan(0);
    expect(adaptedContract.energyCost).toBeGreaterThanOrEqual(8);
    assertPurePersian(adaptedContract.titleFa, 'contract.titleFa');
    assertPurePersian(adaptedContract.targetCreatureFa, 'contract.targetCreatureFa');

    // Verify real compatibility with hunterGuildEngine.completeHuntContract
    const guildProgress = {
      ...createDefaultHunterGuildProgress(),
      hunterXp: 700, // Rank C
    };
    const completion = completeHuntContract(
      guildProgress,
      adaptedContract,
      adaptedContract.difficultyPower + 50,
    );
    expect(completion.ok).toBe(true);
    expect(completion.goldGained).toBe(adaptedContract.goldReward);

    // Promotion exam bridge
    const exam = generatePromotionExam('B', IRAN_SHAHR_PHYSICS_PROFILE, 1, prng);
    const challenge = adaptPromotionExamToGuildChallenge(exam, IRAN_SHAHR_PHYSICS_PROFILE);
    expect(challenge.currentRank).toBe('B');
    expect(challenge.targetRank).toBe('A');
    expect(challenge.isCounterSchoolBoss).toBe(true);
    expect(challenge.mission.rank).toBe('A');
    expect(challenge.contract.requiredRank).toBe('B');
    assertPurePersian(challenge.titleFa, 'challenge.titleFa');
    assertPurePersian(challenge.summaryFa, 'challenge.summaryFa');
    assertPurePersian(challenge.constraintTitleFa, 'challenge.constraintTitleFa');
    assertPurePersian(challenge.constraintDescriptionFa, 'challenge.constraintDescriptionFa');
    assertPurePersian(challenge.bossSchoolLabelFa, 'challenge.bossSchoolLabelFa');

    // Verify real compatibility with hunterGuildEngine.startEndlessHunterDispatch
    const dispatch = startEndlessHunterDispatch(
      guildProgress,
      challenge.mission,
      'balanced_assault',
      challenge.mission.recommendedPower,
      1_700_000_000_000,
    );
    expect(dispatch.ok).toBe(true);
    expect(dispatch.nextProgress.activeDispatch?.mission.missionId).toBe(challenge.mission.missionId);
  });

  it('covers every dictionary category in pure Persian with zero raw keys or Latin letters', () => {
    const schools: readonly CosmicSchoolId[] = [0, 1, 2, 3];
    schools.forEach((s) => assertPurePersian(translateSchoolFa(s), `school_${s}`));

    const ranks = ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'UNKNOWN'];
    ranks.forEach((r) => assertPurePersian(translateRankFa(r), `rank_${r}`));

    const constraints = [
      'constraint_high_gravity',
      'constraint_low_gravity',
      'constraint_thin_atmosphere',
      'constraint_extreme_heat',
      'constraint_extreme_cold',
      'constraint_viscous_fluid',
      'constraint_seismic_instability',
      'constraint_origin_surge',
      'constraint_unknown_key',
    ];
    constraints.forEach((k) => {
      const c = translateConstraintFa(k);
      assertPurePersian(c.titleFa, `constraint_title_${k}`);
      assertPurePersian(c.descriptionFa, `constraint_desc_${k}`);
    });

    const creatures = [
      'creature_arch_strider',
      'creature_arch_bastion_shell',
      'creature_arch_prism_stalker',
      'creature_arch_cinder_drake',
      'creature_arch_glacier_hound',
      'creature_arch_reed_glider',
      'creature_arch_monolith_stag',
      'creature_arch_aether_moth',
      'unknown_creature',
    ];
    creatures.forEach((k) => assertPurePersian(translateCreatureArchetypeFa(k), `creature_${k}`));

    const tactics = [
      'tactic_rank_f_direct_charge',
      'tactic_rank_c_school_counter',
      'tactic_rank_s_apex_doctrine',
      'exam_tactic_rank_a_adaptive_matrix',
      'unknown_tactic',
    ];
    tactics.forEach((k) => assertPurePersian(translateTacticFa(k), `tactic_${k}`));

    const reasons = [
      'reason_city_organic_growth',
      'reason_seismic_reinforcement',
      'reason_high_gravity_habitation',
      'reason_thermal_shielding',
      'reason_housing_pressure',
      'reason_border_security',
      'reason_trade_revitalization',
    ];
    reasons.forEach((k) => {
      const r = translateBuildingReasonFa(k);
      assertPurePersian(r.titleFa, `bldg_reason_title_${k}`);
      assertPurePersian(r.descriptionFa, `bldg_reason_desc_${k}`);
    });

    assertPurePersian(translateBuildingBenefitFa('benefit_quake_resilience'), 'benefit');
    assertPurePersian(translateBuildingTradeoffFa('tradeoff_material_density'), 'tradeoff');
    assertPurePersian(translateBuildingPartFa('roof_ribbed_turquoise_dome'), 'part');
    assertPurePersian(translateJobFa('job_thermal_vent_keeper').titleFa, 'job_title');
    assertPurePersian(translateJobNeedFa('need_magma_climate'), 'job_need');
    assertPurePersian(translateJobOutputFa('output_dao_essence'), 'job_output');
    assertPurePersian(translateJobHazardFa('hazard_extreme_heat'), 'job_hazard');
    assertPurePersian(translateFailureReasonFa('fail_constraint_violated'), 'fail_reason');

    const bldgProposal: AiActionProposal = {
      action: 'PROPOSE_EMERGENT_BUILDING',
      timestampMs: 12345,
      messageFa: '',
      cityProposalId: 'city_0_bldg_12345',
      cityProposalReasonKey: 'reason_thermal_shielding',
      requiresHumanApproval: true,
    };
    const bldgCard = translateProposalForPlayerFa(bldgProposal);
    assertPurePersian(bldgCard.kindLabelFa, 'bldgCard.kindLabelFa');
    assertPurePersian(bldgCard.titleFa, 'bldgCard.titleFa');
    assertPurePersian(bldgCard.bodyFa, 'bldgCard.bodyFa');
    assertPurePersian(bldgCard.benefitFa, 'bldgCard.benefitFa');
    assertPurePersian(bldgCard.upkeepFa, 'bldgCard.upkeepFa');
  });

  it('enforces HITL unlockLayer >= 2 queue gating, records approved/rejected decisions per saveId+realmId, and cleans up in clearSaveLocalCaches', () => {
    const proposalA: AiActionProposal = {
      action: 'PROPOSE_EMERGENT_BUILDING',
      timestampMs: 1000,
      messageFa: '',
      cityProposalId: 'city_0_bldg_1000',
      cityProposalReasonKey: 'reason_seismic_reinforcement',
      requiresHumanApproval: true,
    };
    const proposalB: AiActionProposal = {
      action: 'PROPOSE_REACTIVE_JOB',
      timestampMs: 2000,
      messageFa: '',
      cityProposalId: 'city_0_job_2000',
      cityProposalReasonKey: 'need_magma_climate',
      requiresHumanApproval: true,
    };

    const decided = new Set<string>();
    // Layer < 2 must block queue
    expect(enqueueHitlProposalIfEligible([], decided, proposalA, 1)).toHaveLength(0);

    // Layer >= 2 enqueues once (deduplicated)
    let queue = enqueueHitlProposalIfEligible([], decided, proposalA, 2);
    expect(queue).toHaveLength(1);
    queue = enqueueHitlProposalIfEligible(queue, decided, proposalA, 2);
    expect(queue).toHaveLength(1);
    queue = enqueueHitlProposalIfEligible(queue, decided, proposalB, 3);
    expect(queue).toHaveLength(2);

    // Persist decisions scoped to save_alpha / planet_1 and separate save_beta / planet_1
    recordArchitectProposalDecision('save_alpha', 'planet_1', proposalA, 'approved', 5000);
    recordArchitectProposalDecision('save_alpha', 'planet_1', proposalB, 'rejected', 6000);
    recordArchitectProposalDecision('save_beta', 'planet_1', proposalA, 'rejected', 7000);

    const alphaRecords = loadArchitectProposalDecisions('save_alpha', 'planet_1');
    expect(alphaRecords).toHaveLength(2);
    expect(alphaRecords[0].decision).toBe('approved');
    expect(alphaRecords[1].decision).toBe('rejected');

    // Already-decided proposal cannot be re-enqueued
    const alphaDecidedSet = new Set(alphaRecords.map((r) => r.proposalId));
    expect(enqueueHitlProposalIfEligible([], alphaDecidedSet, proposalA, 3)).toHaveLength(0);

    // Key format sanity check
    expect(buildArchitectDecisionsStorageKey('save_alpha', 'planet_1')).toBe(
      `${ARCHITECT_PROPOSAL_DECISIONS_PREFIX}save_alpha_planet_1`,
    );

    // Clearing save_alpha via gameService.clearSaveLocalCaches must NOT touch save_beta
    clearSaveLocalCaches('save_alpha');
    expect(loadArchitectProposalDecisions('save_alpha', 'planet_1')).toHaveLength(0);
    expect(loadArchitectProposalDecisions('save_beta', 'planet_1')).toHaveLength(1);
  });

  it('computes concrete bounded economy/treasury effects for approved HITL buildings and reactive jobs', () => {
    const bldg = resolveArchitectProposalEconomyEffect({
      action: 'PROPOSE_EMERGENT_BUILDING',
      timestampMs: 1,
      messageFa: '',
      cityProposalReasonKey: 'reason_seismic_reinforcement',
    });
    expect(bldg.goldCost).toBeGreaterThan(0);
    expect(bldg.energyCost).toBeGreaterThan(0);
    expect(bldg.stabilityDelta).toBeGreaterThan(0);
    expect(bldg.populationCapDelta).toBeGreaterThan(0);
    assertPurePersian(bldg.summaryBenefitFa, 'bldg.summaryBenefitFa');
    assertPurePersian(bldg.summaryCostFa, 'bldg.summaryCostFa');

    const job = resolveArchitectProposalEconomyEffect({
      action: 'PROPOSE_REACTIVE_JOB',
      timestampMs: 2,
      messageFa: '',
      cityProposalReasonKey: 'need_magma_climate',
    });
    expect(job.goldCost).toBeGreaterThan(0);
    expect(job.energyRateDelta).toBeGreaterThan(0);
    assertPurePersian(job.summaryBenefitFa, 'job.summaryBenefitFa');
    assertPurePersian(job.summaryCostFa, 'job.summaryCostFa');
  });
});
