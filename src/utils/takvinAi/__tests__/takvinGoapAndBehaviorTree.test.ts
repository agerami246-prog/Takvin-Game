import { describe, expect, it } from 'vitest';
import { resolveEnemyTacticalDecision } from '../../battleTacticsEngine';
import {
  stepDungeonCombatAiInPlace,
  type DungeonCombatUnitLike,
} from '../../dungeonCombatAiEngine';
import {
  createHunterPatrolPool,
  evaluateCityGuardDefenseState,
  stepPatrollingHuntersInPlace,
} from '../../portalRaidAndHunterPatrolEngine';
import { TakvinGenesisAI, migrateAiBrainState } from '../takvinAiCoreEngine';
import { translateChronicleEventFa } from '../takvinAiNarrativeDictionary';
import {
  GOAP_MAX_DEPTH,
  GOAP_MAX_EXPANSIONS,
  buildGoapProposalHint,
  mapFactionSummaryToGoapWorldState,
  planFactionGoapStrategy,
  type FactionGoapWorldState,
} from '../takvinGoapPlanner';
import {
  BOSS_ENRAGE_HP_THRESHOLD,
  HUNTER_RESUME_HP_THRESHOLD,
  HUNTER_RETREAT_HP_THRESHOLD,
  createCityGuardBlackboard,
  createDungeonBossBlackboard,
  createHunterPatrolBlackboard,
  evaluateCityGuardBehaviorInPlace,
  evaluateDungeonBossBehaviorInPlace,
  evaluateHunterPatrolBehaviorInPlace,
  type SeededRngState,
} from '../takvinTacticalBehaviorTree';
import type { PlanetTelemetrySnapshot } from '../types';

const LATIN_LETTER_RE = /[A-Za-z]/;

function makeSnapshot(overrides?: Partial<PlanetTelemetrySnapshot>): PlanetTelemetrySnapshot {
  return {
    nowMs: 1_700_000_000_000,
    saveId: 'save_goap_bt',
    realmId: 'home',
    unlockLayer: 2,
    economyHealth: 0.72,
    population: 1200,
    happiness: 0.7,
    security: 0.65,
    warCount: 1,
    alliedCount: 2,
    tradeCount: 3,
    cityCount: 12,
    dominantPlayerSchool: 0,
    thermalTier: 'cool',
    isPaused: false,
    ...overrides,
  };
}

function makeUnit(overrides: Partial<DungeonCombatUnitLike>): DungeonCombatUnitLike {
  return {
    id: overrides.id ?? 'u1',
    team: overrides.team ?? 'player',
    kind: overrides.kind ?? 'hero',
    weaponRole: overrides.weaponRole ?? 'melee',
    x: overrides.x ?? 0,
    z: overrides.z ?? 0,
    facingYaw: overrides.facingYaw ?? 0,
    radius: overrides.radius ?? 0.5,
    hp: overrides.hp ?? 100,
    maxHp: overrides.maxHp ?? 100,
    damage: overrides.damage ?? 20,
    attackRange: overrides.attackRange ?? 3.5,
    attackCooldown: overrides.attackCooldown ?? 0.5,
    cooldownTimer: overrides.cooldownTimer ?? 0,
    moveSpeed: overrides.moveSpeed ?? 4,
    alive: overrides.alive ?? true,
    deathTimer: overrides.deathTimer ?? 0,
    attackAnimTimer: overrides.attackAnimTimer ?? 0,
    hitFlashTimer: overrides.hitFlashTimer ?? 0,
    walkPhase: overrides.walkPhase ?? 0,
    formationRow: overrides.formationRow,
  };
}

describe('TakvinGenesisAI v1.1 — Bounded A* GOAP Planner', () => {
  it('plans multi-step chains for 4+ distinct faction scenarios with pure Persian copy', () => {
    const scenarios: Array<{
      name: string;
      state: FactionGoapWorldState;
      expectedGoal: string;
      expectedSteps: readonly string[];
    }> = [
      {
        name: 'food crisis + low tension -> trade caravan chain',
        state: {
          factionId: 'f_food',
          foodLevel: 0.2,
          goldLevel: 0.55,
          militaryStrength: 0.4,
          threatLevel: 0.2,
          tensionWithPlayer: 0.25,
          climateStress: 0.15,
        },
        expectedGoal: 'resolve_food_shortage',
        expectedSteps: ['draft_trade_manifest', 'propose_trade_caravan'],
      },
      {
        name: 'low gold + high threat -> mobilize garrison -> fortify border',
        state: {
          factionId: 'f_border',
          foodLevel: 0.65,
          goldLevel: 0.25,
          militaryStrength: 0.45,
          threatLevel: 0.8,
          tensionWithPlayer: 0.4,
          climateStress: 0.2,
        },
        expectedGoal: 'fortify_threatened_border',
        expectedSteps: ['mobilize_garrison', 'fortify_border'],
      },
      {
        name: 'peaceful surplus -> open market accord -> expand caravan network',
        state: {
          factionId: 'f_peace',
          foodLevel: 0.82,
          goldLevel: 0.78,
          militaryStrength: 0.45,
          threatLevel: 0.15,
          tensionWithPlayer: 0.18,
          climateStress: 0.1,
        },
        expectedGoal: 'expand_peaceful_trade',
        expectedSteps: ['open_market_accord', 'expand_caravan_network'],
      },
      {
        name: 'climate stress -> survey aqueduct -> propose climate relief',
        state: {
          factionId: 'f_climate',
          foodLevel: 0.55,
          goldLevel: 0.5,
          militaryStrength: 0.4,
          threatLevel: 0.25,
          tensionWithPlayer: 0.35,
          climateStress: 0.78,
        },
        expectedGoal: 'mitigate_climate_stress',
        expectedSteps: ['survey_aqueduct_damage', 'propose_climate_relief'],
      },
      {
        name: 'high military + critical tension (allowed) -> diplomatic warning -> planned raid',
        state: {
          factionId: 'f_war',
          foodLevel: 0.6,
          goldLevel: 0.6,
          militaryStrength: 0.85,
          threatLevel: 0.5,
          tensionWithPlayer: 0.88,
          climateStress: 0.2,
          economyHealth: 0.75,
          crisesInLast24h: 0,
        },
        expectedGoal: 'project_military_deterrence',
        expectedSteps: ['dispatch_diplomatic_warning', 'stage_planned_raid'],
      },
    ];

    for (const sc of scenarios) {
      const plan = planFactionGoapStrategy(sc.state);
      expect(plan.goalId, sc.name).toBe(sc.expectedGoal);
      expect(
        plan.steps.map((s) => s.id),
        sc.name,
      ).toEqual(sc.expectedSteps);
      expect(plan.depthUsed).toBeLessThanOrEqual(GOAP_MAX_DEPTH);
      expect(plan.nodesExpanded).toBeLessThanOrEqual(GOAP_MAX_EXPANSIONS);
      expect(plan.durationMs).toBeLessThan(1.0);
      expect(plan.isFallback).toBe(false);

      // Verify determinism
      const repeat = planFactionGoapStrategy(sc.state);
      expect(repeat.goalId).toBe(plan.goalId);
      expect(repeat.steps).toEqual(plan.steps);
      expect(repeat.totalCost).toBe(plan.totalCost);

      // Verify pure Persian strings (zero Latin letters)
      expect(LATIN_LETTER_RE.test(plan.goalLabelFa)).toBe(false);
      expect(LATIN_LETTER_RE.test(plan.chronicleSummaryFa)).toBe(false);
      expect(LATIN_LETTER_RE.test(plan.proposalTitleFa)).toBe(false);
      expect(LATIN_LETTER_RE.test(plan.proposalBodyFa)).toBe(false);
      for (const step of plan.steps) {
        expect(LATIN_LETTER_RE.test(step.labelFa)).toBe(false);
      }

      const hint = buildGoapProposalHint(plan);
      expect(hint).not.toBeNull();
      if (hint) {
        expect(LATIN_LETTER_RE.test(hint.titleFa)).toBe(false);
        expect(LATIN_LETTER_RE.test(hint.summaryFa)).toBe(false);
      }
    }
  });

  it('blocks raids under Canon Guard, main story beat, soft-lock economy, and 24h crisis cap', () => {
    const baseAggressive: FactionGoapWorldState = {
      factionId: 'f_guard',
      foodLevel: 0.7,
      goldLevel: 0.7,
      militaryStrength: 0.9,
      threatLevel: 0.6,
      tensionWithPlayer: 0.9,
      climateStress: 0.2,
      economyHealth: 0.8,
      crisesInLast24h: 0,
    };

    const cases: Array<{ label: string; override: Partial<FactionGoapWorldState> }> = [
      { label: 'storyProtected', override: { storyProtected: true } },
      { label: 'mainStoryBeatActive', override: { mainStoryBeatActive: true } },
      { label: 'economyHealth < 0.25', override: { economyHealth: 0.18 } },
      { label: 'crisesInLast24h >= 4', override: { crisesInLast24h: 4 } },
    ];

    for (const c of cases) {
      const plan = planFactionGoapStrategy({ ...baseAggressive, ...c.override });
      expect(plan.goalId, c.label).toBe('deescalate_frontier_watch');
      expect(plan.blockedByCanonGuard, c.label).toBe(true);
      expect(plan.steps.some((s) => s.id === 'stage_planned_raid')).toBe(false);
      expect(plan.steps[0].id).toBe('issue_truce_envoy');
      expect(plan.blockedReasonFa).toBeTruthy();
      expect(LATIN_LETTER_RE.test(plan.blockedReasonFa!)).toBe(false);
    }
  });

  it('runs well under 1ms (avg < 0.15ms) and handles NaN/Infinity without loops', () => {
    const t0 = performance.now();
    for (let i = 0; i < 200; i += 1) {
      planFactionGoapStrategy({
        factionId: `bench_${i % 5}`,
        foodLevel: (i % 10) / 10,
        goldLevel: ((i + 3) % 10) / 10,
        militaryStrength: ((i + 6) % 10) / 10,
        threatLevel: ((i + 2) % 10) / 10,
        tensionWithPlayer: ((i + 4) % 10) / 10,
        climateStress: ((i + 7) % 10) / 10,
      });
    }
    const elapsedMs = performance.now() - t0;
    const avgMs = elapsedMs / 200;
    expect(avgMs).toBeLessThan(0.15);

    const poisoned = planFactionGoapStrategy({
      factionId: '',
      foodLevel: Number.NaN,
      goldLevel: Number.POSITIVE_INFINITY,
      militaryStrength: Number.NEGATIVE_INFINITY,
      threatLevel: Number.NaN,
      tensionWithPlayer: Number.POSITIVE_INFINITY,
      climateStress: Number.NaN,
      economyHealth: Number.NaN,
      crisesInLast24h: Number.POSITIVE_INFINITY,
      maxDepth: 9999,
    });
    expect(Number.isFinite(poisoned.totalCost)).toBe(true);
    expect(poisoned.depthUsed).toBeLessThanOrEqual(GOAP_MAX_DEPTH);
    expect(poisoned.nodesExpanded).toBeLessThanOrEqual(GOAP_MAX_EXPANSIONS);
    expect(poisoned.steps.length).toBeGreaterThanOrEqual(1);
    expect(poisoned.factionId).toBe('faction_default');

    const mapped = mapFactionSummaryToGoapWorldState(
      {
        factionId: 'fac_nan',
        raceIndex: 0,
        raceId: 'race_test',
        archetypeKey: 'merchant',
        climateAdaptKey: 'temperate',
        preferredSchool: 0,
        culturalAffinity: 'maritime_trade',
        power: Number.NaN,
        stability: Number.POSITIVE_INFINITY,
        warExhaustion: 0,
        playerAffinity: Number.NEGATIVE_INFINITY,
        playerStance: 'neutral',
        storyProtected: false,
        eliminated: false,
        rebuildingMediation: false,
        defeatCount: 0,
      },
      {
        economyHealth: Number.NaN,
        security: Number.NaN,
        threatLevel: Number.POSITIVE_INFINITY,
        climateStress: Number.NEGATIVE_INFINITY,
        crisesInLast24h: Number.NaN,
      },
    );
    expect(Number.isFinite(mapped.foodLevel)).toBe(true);
    expect(Number.isFinite(mapped.goldLevel)).toBe(true);
    expect(Number.isFinite(mapped.tensionWithPlayer)).toBe(true);
    expect(Number.isFinite(mapped.militaryStrength)).toBe(true);
  });

  it('integrates with TakvinGenesisAI without altering schemaVersion: 2 checksums or Story Yield', () => {
    const chronicleText = translateChronicleEventFa('chronicle_faction_plan');
    expect(chronicleText.titleFa.length).toBeGreaterThan(0);
    expect(chronicleText.descriptionFa.length).toBeGreaterThan(0);
    expect(LATIN_LETTER_RE.test(chronicleText.titleFa)).toBe(false);
    expect(LATIN_LETTER_RE.test(chronicleText.descriptionFa)).toBe(false);

    const brainUntraced = new TakvinGenesisAI({
      saveId: 'save_goap_bt',
      realmId: 'home',
      seed: 0x7a4b9c23,
    });
    const brainTraced = new TakvinGenesisAI({
      saveId: 'save_goap_bt',
      realmId: 'home',
      seed: 0x7a4b9c23,
    });
    brainTraced.setDevTraceEnabled(true);

    const snap = makeSnapshot({ mainStoryBeatActive: false });
    for (let i = 0; i < 60; i += 1) {
      const s = { ...snap, nowMs: snap.nowMs + i * 2_000 };
      brainUntraced.tick(s);
      brainTraced.tick(s);
    }

    const plans = brainUntraced.getFactionGoapPlans();
    expect(plans.length).toBeGreaterThanOrEqual(1);
    expect(brainUntraced.getLatestGoapPlan()).not.toBeNull();

    const serUntraced = brainUntraced.serialize();
    const serTraced = brainTraced.serialize();
    expect(serTraced.checksum).toBe(serUntraced.checksum);
    expect(serUntraced.schemaVersion).toBe(2);
    const mig = migrateAiBrainState(serUntraced);
    expect(mig.brain.schemaVersion).toBe(2);
    expect(mig.migrated).toBe(false);
  });
});

describe('TakvinGenesisAI v1.1 — Deterministic Tactical Behavior Trees', () => {
  it('Dungeon Boss BT reacts deterministically to HP < 35%, frontline collapse, and strong frontline', () => {
    const bb = createDungeonBossBlackboard();
    const rngA: SeededRngState = { state: 0x7a4b9c23 };
    const rngB: SeededRngState = { state: 0x7a4b9c23 };

    // 1) Low HP crisis (< 35%) triggers enrage or summon deterministically
    expect(BOSS_ENRAGE_HP_THRESHOLD).toBe(0.35);
    const lowHpA = resolveEnemyTacticalDecision({
      enemyHp: 30,
      enemyMaxHp: 100,
      frontlineCount: 2,
      midlineCount: 1,
      backlineCount: 1,
      frontlineHpRatio: 0.8,
      hasShieldedFrontline: true,
      seed: 0x7a4b9c23,
    });
    const lowHpB = resolveEnemyTacticalDecision({
      enemyHp: 30,
      enemyMaxHp: 100,
      frontlineCount: 2,
      midlineCount: 1,
      backlineCount: 1,
      frontlineHpRatio: 0.8,
      hasShieldedFrontline: true,
      seed: 0x7a4b9c23,
    });
    expect(lowHpA).toEqual(lowHpB);
    expect(['enrage_berserk', 'summon_reinforcements']).toContain(lowHpA.decision);
    expect(lowHpA.isEnraged).toBe(true);
    expect(LATIN_LETTER_RE.test(lowHpA.labelFa)).toBe(false);

    // Confirm summon branch is reachable under low roll
    bb.hpRatio = 0.25;
    bb.enragedTriggered = false;
    bb.summonAvailable = true;
    bb.rngRoll = 0.1;
    evaluateDungeonBossBehaviorInPlace(bb);
    expect(bb.decision).toBe('summon_reinforcements');
    expect(bb.shouldSummon).toBe(true);
    expect(bb.summonAvailable).toBe(false);
    expect(bb.enragedTriggered).toBe(true);

    // 2) Frontline collapsed -> focus_backline
    const collapsed = resolveEnemyTacticalDecision({
      enemyHp: 80,
      enemyMaxHp: 100,
      frontlineCount: 0,
      midlineCount: 1,
      backlineCount: 2,
      frontlineHpRatio: 0,
      seed: 0x11223344,
    });
    expect(collapsed.decision).toBe('focus_backline');
    expect(collapsed.targetRow).toBe('backline');

    // 3) Strong shielded frontline -> shield_breaker
    const strongShield = resolveEnemyTacticalDecision({
      enemyHp: 90,
      enemyMaxHp: 100,
      frontlineCount: 3,
      midlineCount: 1,
      backlineCount: 1,
      frontlineHpRatio: 0.9,
      hasShieldedFrontline: true,
      seed: 0x55667788,
    });
    expect(strongShield.decision).toBe('shield_breaker');
    expect(strongShield.targetRow).toBe('frontline');

    // 4) Strong unshielded frontline with high roll -> aoe_cleave
    const aoeBb = createDungeonBossBlackboard();
    aoeBb.hpRatio = 0.85;
    aoeBb.enragedTriggered = false;
    aoeBb.frontlineCount = 3;
    aoeBb.frontlineHpRatio = 0.85;
    aoeBb.hasShieldedFrontline = false;
    aoeBb.rngRoll = 0.92;
    evaluateDungeonBossBehaviorInPlace(aoeBb);
    expect(aoeBb.decision).toBe('aoe_cleave');
    expect(aoeBb.targetRow).toBe('all');

    // Deterministic seeded rolls match between two independent RNG holders
    const bbA = createDungeonBossBlackboard();
    const bbB = createDungeonBossBlackboard();
    bbA.hpRatio = 0.9;
    bbB.hpRatio = 0.9;
    bbA.frontlineCount = 2;
    bbB.frontlineCount = 2;
    evaluateDungeonBossBehaviorInPlace(bbA, rngA);
    evaluateDungeonBossBehaviorInPlace(bbB, rngB);
    expect(bbA.decision).toBe(bbB.decision);
    expect(rngA.state).toBe(rngB.state);

    // 5) Wiring into stepDungeonCombatAiInPlace prioritizes backline when focus_backline is active
    const boss = makeUnit({
      id: 'boss_1',
      team: 'enemy',
      kind: 'boss',
      x: 0,
      z: 0,
      attackRange: 20,
      attackCooldown: 0.5,
      cooldownTimer: 0,
    });
    const midUnit = makeUnit({
      id: 'mid_1',
      team: 'player',
      kind: 'soldier',
      formationRow: 'midline',
      x: 0,
      z: 2,
    });
    const backUnit = makeUnit({
      id: 'back_1',
      team: 'player',
      kind: 'hero',
      weaponRole: 'magic',
      formationRow: 'backline',
      x: 0,
      z: 8,
    });
    const focusBb = createDungeonBossBlackboard();
    focusBb.hpRatio = 0.8;
    focusBb.frontlineCount = 0;
    focusBb.midlineCount = 1;
    focusBb.backlineCount = 1;
    evaluateDungeonBossBehaviorInPlace(focusBb);
    expect(focusBb.targetRow).toBe('backline');

    const bossHitTargetIds: string[] = [];
    stepDungeonCombatAiInPlace([boss, midUnit, backUnit], 0.05, {
      bossBehavior: focusBb,
      rng: () => 0.9,
      onAttack: (atk, tgt) => {
        if (atk.id === 'boss_1') {
          bossHitTargetIds.push(tgt.id);
        }
      },
    });
    expect(bossHitTargetIds).toEqual(['back_1']);
  });

  it('Hunter Patrol BT transitions patrol -> intercept -> low-HP retreat & heals back above threshold', () => {
    const bb = createHunterPatrolBlackboard();
    // Patrol
    bb.hpRatio = 0.9;
    bb.monsterDetected = false;
    evaluateHunterPatrolBehaviorInPlace(bb);
    expect(bb.state).toBe('patrol_route');
    expect(LATIN_LETTER_RE.test(bb.labelFa)).toBe(false);

    // Intercept
    bb.monsterDetected = true;
    evaluateHunterPatrolBehaviorInPlace(bb);
    expect(bb.state).toBe('intercept_and_engage');
    expect(LATIN_LETTER_RE.test(bb.labelFa)).toBe(false);

    // Retreat below threshold
    bb.hpRatio = HUNTER_RETREAT_HP_THRESHOLD - 0.05;
    evaluateHunterPatrolBehaviorInPlace(bb);
    expect(bb.state).toBe('retreat_to_guild');
    expect(bb.retreating).toBe(true);
    expect(bb.shouldHealAtGuild).toBe(true);
    expect(LATIN_LETTER_RE.test(bb.labelFa)).toBe(false);

    // Hysteresis holds retreat until >= 0.72
    bb.hpRatio = HUNTER_RESUME_HP_THRESHOLD - 0.1;
    evaluateHunterPatrolBehaviorInPlace(bb);
    expect(bb.state).toBe('retreat_to_guild');

    // Resume after healing above 0.72
    bb.hpRatio = HUNTER_RESUME_HP_THRESHOLD + 0.05;
    bb.monsterDetected = false;
    evaluateHunterPatrolBehaviorInPlace(bb);
    expect(bb.state).toBe('patrol_route');
    expect(bb.retreating).toBe(false);

    // Live pool integration with healing near guild
    const pool = createHunterPatrolPool(2, 0, 100, 0, -100);
    pool[0].x = 2;
    pool[0].z = 100;
    pool[0].hpRatio = 0.2;
    pool[0].retreating = true;
    stepPatrollingHuntersInPlace(pool, 0.05, 1.0, [{ x: 10, z: 95 }]);
    expect(pool[0].btState).toBe('retreat_to_guild');
    expect(pool[0].hpRatio!).toBeGreaterThan(0.2);
    expect(pool[0].engagedIndex).toBe(-1);
  });

  it('City Guard BT defends gate with barracks, holds without barracks, and returns to patrol', () => {
    const defend = evaluateCityGuardDefenseState({
      barracksCount: 1,
      activeRaidersCount: 3,
      distFromPatrolPost: 15,
    });
    expect(defend.state).toBe('defend_gate');
    expect(defend.canRepelRaid).toBe(true);
    expect(LATIN_LETTER_RE.test(defend.labelFa)).toBe(false);

    const noBarracks = evaluateCityGuardDefenseState({
      barracksCount: 0,
      activeRaidersCount: 2,
      distFromPatrolPost: 0,
    });
    expect(noBarracks.state).toBe('alert_militia_hold');
    expect(noBarracks.canRepelRaid).toBe(false);
    expect(LATIN_LETTER_RE.test(noBarracks.labelFa)).toBe(false);

    const returning = evaluateCityGuardDefenseState({
      barracksCount: 1,
      activeRaidersCount: 0,
      distFromPatrolPost: 12,
    });
    expect(returning.state).toBe('return_to_patrol');
    expect(LATIN_LETTER_RE.test(returning.labelFa)).toBe(false);

    const patrol = evaluateCityGuardDefenseState({
      barracksCount: 1,
      activeRaidersCount: 0,
      distFromPatrolPost: 0.5,
    });
    expect(patrol.state).toBe('patrol_wall');
    expect(LATIN_LETTER_RE.test(patrol.labelFa)).toBe(false);
  });

  it('guards all 3 Behavior Trees against NaN / Infinity inputs', () => {
    const bossBb = createDungeonBossBlackboard();
    bossBb.hpRatio = Number.NaN;
    bossBb.frontlineCount = Number.POSITIVE_INFINITY;
    bossBb.midlineCount = Number.NEGATIVE_INFINITY;
    bossBb.backlineCount = Number.NaN;
    bossBb.frontlineHpRatio = Number.NaN;
    bossBb.rngRoll = Number.NaN;
    evaluateDungeonBossBehaviorInPlace(bossBb);
    expect(Number.isFinite(bossBb.hpRatio)).toBe(true);
    expect(Number.isFinite(bossBb.damageMult)).toBe(true);
    expect(Number.isFinite(bossBb.speedMult)).toBe(true);

    const hunterBb = createHunterPatrolBlackboard();
    hunterBb.hpRatio = Number.NaN;
    evaluateHunterPatrolBehaviorInPlace(hunterBb);
    expect(Number.isFinite(hunterBb.hpRatio)).toBe(true);
    expect(Number.isFinite(hunterBb.moveSpeed)).toBe(true);

    const guardBb = createCityGuardBlackboard();
    guardBb.activeRaidersCount = Number.NaN;
    guardBb.distFromPatrolPost = Number.POSITIVE_INFINITY;
    evaluateCityGuardBehaviorInPlace(guardBb);
    expect(Number.isFinite(guardBb.activeRaidersCount)).toBe(true);
    expect(Number.isFinite(guardBb.distFromPatrolPost)).toBe(true);
    expect(Number.isFinite(guardBb.moveSpeed)).toBe(true);
  });
});
