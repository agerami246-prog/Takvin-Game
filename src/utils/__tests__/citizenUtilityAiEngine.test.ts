import { describe, expect, it } from 'vitest';
import {
  CITIZEN_ACTION_COUNT,
  CITIZEN_DANGER_SHELTER_THRESHOLD,
  CITIZEN_UTILITY_ACTIONS,
  CITIZEN_UTILITY_ACTION_LABELS_FA,
  CITIZEN_UTILITY_SPEED_MULTIPLIERS,
  configureCitizenUtilityAgentAnchorsInPlace,
  createCitizenUtilityEvalOut,
  createCitizenUtilityPool,
  evaluateCitizenUtilityActionInto,
  getCitizenUtilityActionFromPool,
  resolveCitizenActionLabelFa,
  resolveCitizenActionSpeedMultiplier,
  stepCitizenUtilityPoolInPlace,
} from '../takvinAi/citizenUtilityAiEngine';
import {
  createSpatialInfluenceMapBuffer,
  diffuseInfluenceMapInPlace,
  resetAndStampInfluenceMapInPlace,
} from '../takvinAi/spatialInfluenceMapEngine';

describe('citizenUtilityAiEngine (TakvinGenesisAI v1.2)', () => {
  it('selects seek_shelter_danger with 1.35x speed when danger exceeds threshold at Lv.2+', () => {
    const out = createCitizenUtilityEvalOut();
    evaluateCitizenUtilityActionInto(
      {
        mainHouseLevel: 2,
        localDanger: CITIZEN_DANGER_SHELTER_THRESHOLD + 0.5,
        nightIntensity: 0.1,
        weatherMode: 'clear',
        moralePct: 80,
        hasWorkplaces: true,
        workplaceCount: 4,
      },
      'work_commute',
      out,
    );

    expect(out.action).toBe('seek_shelter_danger');
    expect(out.speedMultiplier).toBeCloseTo(1.35, 5);
    expect(out.switched).toBe(true);
    expect(out.scoreShelterDanger).toBeGreaterThan(out.scoreShelterWeather);
    expect(out.scoreShelterDanger).toBeGreaterThan(out.scoreMarket);
    expect(resolveCitizenActionLabelFa(out.action)).toBe(
      CITIZEN_UTILITY_ACTION_LABELS_FA.seek_shelter_danger,
    );
  });

  it('strictly enforces the Lv.1 Calm Rule (never triggers seek_shelter_danger at Lv.1)', () => {
    const out = createCitizenUtilityEvalOut();
    evaluateCitizenUtilityActionInto(
      {
        mainHouseLevel: 1,
        localDanger: 10.0,
        nightIntensity: 0.1,
        weatherMode: 'clear',
        moralePct: 50,
        hasWorkplaces: true,
        workplaceCount: 2,
      },
      'seek_shelter_danger',
      out,
    );

    expect(out.scoreShelterDanger).toBe(0);
    expect(out.action).not.toBe('seek_shelter_danger');
    expect(out.action).toBe('work_commute');
  });

  it('prioritizes seek_shelter_weather for storm_lightning, sandstorm, and rainWeight > 0.6', () => {
    const out = createCitizenUtilityEvalOut();

    evaluateCitizenUtilityActionInto(
      {
        mainHouseLevel: 2,
        weatherMode: 'storm_lightning',
        stormWeight: 0.85,
        rainWeight: 0.9,
        nightIntensity: 0.15,
        moralePct: 80,
        hasWorkplaces: true,
      },
      'work_commute',
      out,
    );
    expect(out.action).toBe('seek_shelter_weather');
    expect(out.speedMultiplier).toBeCloseTo(CITIZEN_UTILITY_SPEED_MULTIPLIERS.seek_shelter_weather, 5);

    evaluateCitizenUtilityActionInto(
      {
        mainHouseLevel: 2,
        weatherMode: 'sandstorm',
        sandstormWeight: 0.9,
        nightIntensity: 0.2,
        moralePct: 75,
        hasWorkplaces: true,
      },
      'market_socialize',
      out,
    );
    expect(out.action).toBe('seek_shelter_weather');

    evaluateCitizenUtilityActionInto(
      {
        mainHouseLevel: 2,
        weatherMode: 'rain',
        rainWeight: 0.72,
        nightIntensity: 0.1,
        moralePct: 50,
        hasWorkplaces: true,
      },
      'work_commute',
      out,
    );
    expect(out.action).toBe('seek_shelter_weather');
  });

  it('selects work_commute during calm daytime with built workshops and neutral morale', () => {
    const out = createCitizenUtilityEvalOut();
    evaluateCitizenUtilityActionInto(
      {
        mainHouseLevel: 2,
        nightIntensity: 0.1,
        weatherMode: 'clear',
        rainWeight: 0.05,
        moralePct: 55,
        hasWorkplaces: true,
        workplaceCount: 3,
      },
      null,
      out,
    );
    expect(out.action).toBe('work_commute');
    expect(out.speedMultiplier).toBeCloseTo(1.0, 5);
  });

  it('selects market_socialize in day/evening with high morale (>= 65) and clear weather', () => {
    const out = createCitizenUtilityEvalOut();
    evaluateCitizenUtilityActionInto(
      {
        mainHouseLevel: 2,
        nightIntensity: 0.25,
        weatherMode: 'clear',
        rainWeight: 0,
        moralePct: 82,
        isFestivalActive: true,
        hasWorkplaces: true,
        workplaceCount: 2,
      },
      null,
      out,
    );
    expect(out.action).toBe('market_socialize');
    expect(out.scoreMarket).toBeGreaterThan(out.scoreWork);
  });

  it('selects rest_home_night with calm 0.75x speed when nightIntensity > 0.55', () => {
    const out = createCitizenUtilityEvalOut();
    evaluateCitizenUtilityActionInto(
      {
        mainHouseLevel: 2,
        nightIntensity: 0.85,
        weatherMode: 'clear',
        rainWeight: 0,
        moralePct: 80,
        hasWorkplaces: true,
        workplaceCount: 3,
      },
      'work_commute',
      out,
    );
    expect(out.action).toBe('rest_home_night');
    expect(out.speedMultiplier).toBeCloseTo(0.75, 5);
  });

  it('prevents flip-flop jitter using hysteresis bonus and minDwellSec, while allowing urgent overrides', () => {
    const out = createCitizenUtilityEvalOut();

    // Near-tied daytime: market slightly beats work (0.77 vs ~0.72), but hysteresis (0.10) keeps work_commute
    evaluateCitizenUtilityActionInto(
      {
        mainHouseLevel: 2,
        nightIntensity: 0.1,
        weatherMode: 'clear',
        moralePct: 65,
        hasWorkplaces: true,
        workplaceCount: 3,
        timeInPrevActionSec: 5.0,
        minDwellSec: 2.0,
        hysteresisBonus: 0.1,
      },
      'work_commute',
      out,
    );
    expect(out.scoreMarket).toBeGreaterThan(out.scoreWork);
    expect(out.action).toBe('work_commute');
    expect(out.switched).toBe(false);

    // minDwellSec blocks non-emergency switch from work_commute to rest_home_night
    evaluateCitizenUtilityActionInto(
      {
        mainHouseLevel: 2,
        nightIntensity: 0.9,
        weatherMode: 'clear',
        moralePct: 50,
        hasWorkplaces: true,
        timeInPrevActionSec: 0.5,
        minDwellSec: 2.0,
        hysteresisBonus: 0.0,
      },
      'work_commute',
      out,
    );
    expect(out.action).toBe('work_commute');
    expect(out.switched).toBe(false);

    // Urgent danger override breaks minDwellSec immediately at Lv.2+
    evaluateCitizenUtilityActionInto(
      {
        mainHouseLevel: 2,
        localDanger: 0.9,
        nightIntensity: 0.1,
        weatherMode: 'clear',
        moralePct: 80,
        hasWorkplaces: true,
        timeInPrevActionSec: 0.2,
        minDwellSec: 5.0,
      },
      'market_socialize',
      out,
    );
    expect(out.action).toBe('seek_shelter_danger');
    expect(out.switched).toBe(true);
  });

  it('integrates cleanly with SpatialInfluenceMapBuffer and suppresses danger at Lv.1', () => {
    const infMap = createSpatialInfluenceMapBuffer({ halfWorldExtent: 640, originX: 0, originZ: 0 });
    resetAndStampInfluenceMapInPlace(infMap, [
      { x: 0, z: 0, strength: 1.5, kind: 'main_house', radius: 60 },
      { x: 20, z: 10, strength: 2.8, kind: 'raid_monster', radius: 140 },
    ]);
    diffuseInfluenceMapInPlace(infMap, 0.35, 0.94);

    const pool = createCitizenUtilityPool(4);
    pool.activeCount = 2;
    configureCitizenUtilityAgentAnchorsInPlace(pool, 0, {
      homeX: -4,
      homeZ: -4,
      workX: 5,
      workZ: 5,
      marketX: 0,
      marketZ: 3,
      posX: 2,
      posZ: 1,
    });
    configureCitizenUtilityAgentAnchorsInPlace(pool, 1, {
      homeX: -5,
      homeZ: 2,
      workX: 6,
      workZ: -3,
      marketX: 1,
      marketZ: -2,
      posX: 1,
      posZ: 0,
    });

    // At Lv.1, danger is strictly ignored
    stepCitizenUtilityPoolInPlace(
      pool,
      {
        mainHouseLevel: 1,
        nightIntensity: 0.1,
        weatherMode: 'clear',
        moralePct: 50,
        hasWorkplaces: true,
        workplaceCount: 2,
        influenceMap: infMap,
        worldOriginX: 0,
        worldOriginZ: 0,
        worldScale: 10,
        forceReevaluate: true,
      },
      0.016,
    );
    expect(getCitizenUtilityActionFromPool(pool, 0)).not.toBe('seek_shelter_danger');
    expect(getCitizenUtilityActionFromPool(pool, 1)).not.toBe('seek_shelter_danger');

    // At Lv.2+, citizens inside danger zone flee to retreat anchor at 1.35x speed
    stepCitizenUtilityPoolInPlace(
      pool,
      {
        mainHouseLevel: 2,
        nightIntensity: 0.1,
        weatherMode: 'clear',
        moralePct: 50,
        hasWorkplaces: true,
        workplaceCount: 2,
        influenceMap: infMap,
        worldOriginX: 0,
        worldOriginZ: 0,
        worldScale: 10,
        retreatWorldX: -40,
        retreatWorldZ: -40,
        forceReevaluate: true,
      },
      0.016,
    );
    expect(getCitizenUtilityActionFromPool(pool, 0)).toBe('seek_shelter_danger');
    expect(pool.speedMultiplier[0]).toBeCloseTo(1.35, 5);
    expect(pool.targetX[0]).toBeCloseTo(-4, 5);
    expect(pool.targetZ[0]).toBeCloseTo(-4, 5);
  });

  it('uses staggered evaluation, stretches interval in low/Auto-Lite, and pauses on modal overlay', () => {
    const pool = createCitizenUtilityPool(24);
    pool.activeCount = 24;
    for (let i = 0; i < 24; i += 1) {
      configureCitizenUtilityAgentAnchorsInPlace(pool, i, {
        homeX: -3,
        homeZ: 3,
        workX: 4,
        workZ: 4,
        marketX: 0,
        marketZ: 3,
        posX: 0,
        posZ: 0,
      });
    }

    // Modal overlay completely freezes evaluation & movement
    const modalEvalCount = stepCitizenUtilityPoolInPlace(
      pool,
      {
        mainHouseLevel: 2,
        isModalOverlayOpen: true,
        forceReevaluate: true,
      },
      0.5,
    );
    expect(modalEvalCount).toBe(0);

    // One small frame should evaluate only a rotating subset, never all 24
    const singleFrameEvals = stepCitizenUtilityPoolInPlace(
      pool,
      {
        mainHouseLevel: 2,
        nightIntensity: 0.1,
        moralePct: 50,
        hasWorkplaces: true,
      },
      0.05,
    );
    expect(singleFrameEvals).toBeLessThan(24);

    // Low / Auto-Lite multiplies cooldown interval by 1.75x
    const prevTimer = pool.evalTimer[0];
    pool.evalTimer[0] = 0.001;
    stepCitizenUtilityPoolInPlace(
      pool,
      {
        mainHouseLevel: 2,
        graphicsQuality: 'low',
        isAutoLite: true,
      },
      0.016,
    );
    expect(pool.evalTimer[0]).toBeGreaterThan(pool.evalInterval[0]);
    expect(Number.isFinite(prevTimer)).toBe(true);
  });

  it('respects prefersReducedMotion by capping urgent speed and avoiding rapid yaw spin', () => {
    expect(resolveCitizenActionSpeedMultiplier('seek_shelter_danger', false)).toBeCloseTo(1.35, 5);
    expect(resolveCitizenActionSpeedMultiplier('seek_shelter_danger', true)).toBeLessThanOrEqual(1.0);

    const pool = createCitizenUtilityPool(2);
    pool.activeCount = 1;
    configureCitizenUtilityAgentAnchorsInPlace(pool, 0, {
      homeX: 0,
      homeZ: 5,
      workX: 5,
      workZ: 0,
      marketX: 0,
      marketZ: 3,
      posX: 0,
      posZ: 0,
      yaw: 0.25,
    });
    stepCitizenUtilityPoolInPlace(
      pool,
      {
        mainHouseLevel: 2,
        localDangerOverride: 1.5,
        prefersReducedMotion: true,
        forceReevaluate: true,
      },
      0.1,
    );
    expect(pool.speedMultiplier[0]).toBeLessThanOrEqual(1.0);
    expect(pool.yaw[0]).toBeCloseTo(0.25, 5);
  });

  it('is deterministic, NaN/Infinity/negative-dt safe, and steps 100 citizens under 0.5ms', () => {
    const out = createCitizenUtilityEvalOut();
    evaluateCitizenUtilityActionInto(
      {
        mainHouseLevel: Number.NaN,
        nightIntensity: Number.POSITIVE_INFINITY,
        rainWeight: Number.NEGATIVE_INFINITY,
        stormWeight: Number.NaN,
        sandstormWeight: Number.NaN,
        snowWeight: Number.NaN,
        localDanger: Number.POSITIVE_INFINITY,
        moralePct: Number.NaN,
        workplaceCount: -5,
        traitBias: Number.POSITIVE_INFINITY,
        timeInPrevActionSec: -10,
      },
      'seek_shelter_danger',
      out,
    );
    expect(CITIZEN_UTILITY_ACTIONS).toContain(out.action);
    expect(Number.isFinite(out.score)).toBe(true);
    expect(Number.isFinite(out.speedMultiplier)).toBe(true);
    expect(out.scoreShelterDanger).toBe(0);

    const pool = createCitizenUtilityPool(100);
    pool.activeCount = 100;
    for (let i = 0; i < 100; i += 1) {
      const ang = (i / 100) * Math.PI * 2;
      configureCitizenUtilityAgentAnchorsInPlace(pool, i, {
        homeX: Math.cos(ang) * 5,
        homeZ: Math.sin(ang) * 5,
        workX: Math.cos(ang + 1.2) * 6,
        workZ: Math.sin(ang + 1.2) * 6,
        marketX: Math.cos(ang + 0.5) * 3.5,
        marketZ: Math.sin(ang + 0.5) * 3.5,
        posX: Math.cos(ang) * 4,
        posZ: Math.sin(ang) * 4,
      });
    }

    // Negative and NaN dt must never corrupt positions or scores
    stepCitizenUtilityPoolInPlace(pool, { mainHouseLevel: 2, forceReevaluate: true }, -0.5);
    stepCitizenUtilityPoolInPlace(pool, { mainHouseLevel: 2 }, Number.NaN);
    expect(pool.scores.length).toBe(100 * CITIZEN_ACTION_COUNT);
    for (let i = 0; i < 100; i += 1) {
      expect(Number.isFinite(pool.posX[i])).toBe(true);
      expect(Number.isFinite(pool.posZ[i])).toBe(true);
      expect(Number.isFinite(pool.yaw[i])).toBe(true);
    }

    // Performance budget: 100 citizens must average strictly < 0.5ms per tick
    const ctx = {
      mainHouseLevel: 3,
      nightIntensity: 0.2,
      weatherMode: 'rain',
      rainWeight: 0.75,
      moralePct: 72,
      hasWorkplaces: true,
      workplaceCount: 6,
      forceReevaluate: true,
    };
    const iterations = 200;
    const t0 = performance.now();
    for (let t = 0; t < iterations; t += 1) {
      stepCitizenUtilityPoolInPlace(pool, ctx, 0.016);
    }
    const avgMs = (performance.now() - t0) / iterations;
    expect(avgMs).toBeLessThan(0.5);
  });

  it('produces identical outcomes for identical inputs (strict determinism)', () => {
    const outA = createCitizenUtilityEvalOut();
    const outB = createCitizenUtilityEvalOut();
    const input = {
      mainHouseLevel: 3,
      nightIntensity: 0.3,
      weatherMode: 'clear' as const,
      rainWeight: 0.1,
      moralePct: 78,
      hasWorkplaces: true,
      workplaceCount: 5,
      roleCode: 1,
      traitBias: 0.03,
      timeInPrevActionSec: 4,
    };
    evaluateCitizenUtilityActionInto(input, 'work_commute', outA);
    evaluateCitizenUtilityActionInto(input, 'work_commute', outB);
    expect(outA).toEqual(outB);
  });
});
