import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DIFFUSION_DECAY,
  DEFAULT_DIFFUSION_SPREAD,
  INFLUENCE_CELL_COUNT,
  INFLUENCE_GRID_SIZE,
  computeInfluenceSteerBiasInto,
  computeVulnerabilityScore,
  configureSpatialInfluenceWorldBoundsInPlace,
  createInfluenceTargetPointOut,
  createSpatialInfluenceMapBuffer,
  createSpatialInfluenceSampleOut,
  createTacticalSectorSummaryOut,
  diffuseInfluenceMapInPlace,
  findBestVulnerablePatrolTargetInto,
  findTacticalSectorSummaryInto,
  resetAndStampInfluenceMapInPlace,
  resolveSpatialDefenseInsightFa,
  sampleInfluenceAtSphericalInto,
  sampleInfluenceAtWorldInto,
  type SpatialInfluenceSource,
} from '../takvinAi/spatialInfluenceMapEngine';
import {
  createHunterPatrolPool,
  resolveRaidMonsterInfluenceTargetInto,
  stepPatrollingHuntersInPlace,
} from '../portalRaidAndHunterPatrolEngine';
import { resolveRaidMonsterNavStep } from '../tacticalCrowdNavigationEngine';
import { computePlanetaryStrategyForecast } from '../planetaryStrategyForecastEngine';
import { computeSmartOracleRecommendations } from '../aiOracleGuideEngine';
import { DEFAULT_PLANET3D_RADIUS } from '../takvinAi/takvinWorldAdapter';

describe('spatialInfluenceMapEngine (TakvinGenesisAI v1.2)', () => {
  it('stamps all 3 layers (security, danger, prosperity), diffuses smoothly to 4 neighbors, and computes exact vulnerability', () => {
    const buffer = createSpatialInfluenceMapBuffer({ halfWorldExtent: 640 });
    expect(buffer.size).toBe(INFLUENCE_GRID_SIZE);
    expect(buffer.cellCount).toBe(INFLUENCE_CELL_COUNT);
    expect(buffer.securityLayer).toBeInstanceOf(Float32Array);
    expect(buffer.dangerLayer).toBeInstanceOf(Float32Array);
    expect(buffer.prosperityLayer).toBeInstanceOf(Float32Array);
    expect(buffer.scratchLayer).toBeInstanceOf(Float32Array);
    expect(buffer.securityLayer.length).toBe(1024);

    const sources: SpatialInfluenceSource[] = [
      { kind: 'main_house', x: 0, z: 0, strength: 1.0 },
      { kind: 'alamut_citadel', x: -240, z: -200, strength: 1.6 },
      { kind: 'barracks', x: -200, z: -200, strength: 1.2 },
      { kind: 'defense_tower', x: -200, z: 0, strength: 1.4 },
      { kind: 'hunter', x: -160, z: 40, strength: 0.9 },
      { kind: 'dungeon_gate', x: 420, z: 0, strength: 2.0 },
      { kind: 'raid_monster', x: 380, z: 0, strength: 1.0 },
      { kind: 'nesyan_tension', x: 420, z: 40, strength: 0.8 },
      { kind: 'market', x: 0, z: 360, strength: 1.8 },
      { kind: 'workshop', x: 40, z: 360, strength: 1.2 },
      { kind: 'farm', x: -40, z: 360, strength: 1.0 },
      { kind: 'resource_node', x: 420, z: 0, strength: 1.0 },
    ];

    resetAndStampInfluenceMapInPlace(buffer, sources);

    const sample = createSpatialInfluenceSampleOut();
    sampleInfluenceAtWorldInto(buffer, 420, 0, sample);
    expect(sample.danger).toBeCloseTo(2.0, 5);
    expect(sample.prosperity).toBeCloseTo(1.0, 5);
    expect(sample.security).toBeCloseTo(0, 5);
    expect(sample.vulnerability).toBeCloseTo(
      computeVulnerabilityScore(sample.security, sample.danger, sample.prosperity),
      6,
    );
    expect(sample.vulnerability).toBeCloseTo(2.5, 5);

    // Adjacent cell should be zero before diffusion
    const cellSize = (buffer.halfWorldExtent * 2) / INFLUENCE_GRID_SIZE; // 40
    const beforeNeighbor = createSpatialInfluenceSampleOut();
    sampleInfluenceAtWorldInto(buffer, 420, -cellSize, beforeNeighbor);
    expect(beforeNeighbor.danger).toBe(0);

    // Single 4-neighbor diffusion pass should bleed energy smoothly into neighbors and decay peak
    diffuseInfluenceMapInPlace(buffer, DEFAULT_DIFFUSION_SPREAD, DEFAULT_DIFFUSION_DECAY);

    const afterPeak = createSpatialInfluenceSampleOut();
    const afterNeighbor = createSpatialInfluenceSampleOut();
    sampleInfluenceAtWorldInto(buffer, 420, 0, afterPeak);
    sampleInfluenceAtWorldInto(buffer, 420, -cellSize, afterNeighbor);

    expect(afterPeak.danger).toBeLessThan(sample.danger);
    expect(afterPeak.danger).toBeGreaterThan(0);
    expect(afterNeighbor.danger).toBeGreaterThan(0);
    expect(afterNeighbor.prosperity).toBeGreaterThan(0);

    // Security peak around Alamut Citadel spreads into neighbor
    const afterSec = createSpatialInfluenceSampleOut();
    sampleInfluenceAtWorldInto(buffer, -240, -200 + cellSize, afterSec);
    expect(afterSec.security).toBeGreaterThan(0);
  });

  it('supports spherical Planet3D stamping and sampling aligned with worldToSpatialGrid', () => {
    const buffer = createSpatialInfluenceMapBuffer();
    const r = DEFAULT_PLANET3D_RADIUS;
    resetAndStampInfluenceMapInPlace(buffer, [
      { kind: 'alamut_citadel', x: r, y: 0, z: 0, planetRadius: r, strength: 2.2 },
      { kind: 'dungeon_gate', x: -r, y: 0, z: 0, planetRadius: r, strength: 1.9 },
    ]);

    const outA = createSpatialInfluenceSampleOut();
    const outB = createSpatialInfluenceSampleOut();
    sampleInfluenceAtSphericalInto(buffer, r, 0, 0, r, outA);
    sampleInfluenceAtSphericalInto(buffer, -r, 0, 0, r, outB);

    expect(outA.security).toBeCloseTo(2.2, 5);
    expect(outA.danger).toBe(0);
    expect(outB.danger).toBeCloseTo(1.9, 5);
    expect(outB.vulnerability).toBeGreaterThan(1.5);
  });

  it('identifies vulnerable cardinal direction (north/south/east/west) and safest retreat point accurately', () => {
    const buffer = createSpatialInfluenceMapBuffer({ halfWorldExtent: 640 });
    const summary = createTacticalSectorSummaryOut();

    const cases: ReadonlyArray<{
      readonly vulnX: number;
      readonly vulnZ: number;
      readonly expectedVulnDir: 'north' | 'south' | 'east' | 'west';
      readonly expectedVulnFa: string;
      readonly safeX: number;
      readonly safeZ: number;
      readonly expectedSafeDir: 'north' | 'south' | 'east' | 'west';
    }> = [
      {
        vulnX: 480,
        vulnZ: 0,
        expectedVulnDir: 'east',
        expectedVulnFa: 'شرقی',
        safeX: -480,
        safeZ: 0,
        expectedSafeDir: 'west',
      },
      {
        vulnX: -480,
        vulnZ: 0,
        expectedVulnDir: 'west',
        expectedVulnFa: 'غربی',
        safeX: 480,
        safeZ: 0,
        expectedSafeDir: 'east',
      },
      {
        vulnX: 0,
        vulnZ: -480,
        expectedVulnDir: 'north',
        expectedVulnFa: 'شمالی',
        safeX: 0,
        safeZ: 480,
        expectedSafeDir: 'south',
      },
      {
        vulnX: 0,
        vulnZ: 480,
        expectedVulnDir: 'south',
        expectedVulnFa: 'جنوبی',
        safeX: 0,
        safeZ: -480,
        expectedSafeDir: 'north',
      },
    ];

    for (const tc of cases) {
      resetAndStampInfluenceMapInPlace(buffer, [
        { kind: 'market', x: tc.vulnX, z: tc.vulnZ, strength: 2.4, radius: 60 },
        { kind: 'workshop', x: tc.vulnX, z: tc.vulnZ, strength: 1.5, radius: 40 },
        { kind: 'barracks', x: tc.safeX, z: tc.safeZ, strength: 2.8, radius: 60 },
        { kind: 'defense_tower', x: tc.safeX, z: tc.safeZ, strength: 2.0, radius: 60 },
      ]);
      diffuseInfluenceMapInPlace(buffer);
      findTacticalSectorSummaryInto(buffer, summary);

      expect(summary.hasThreatOrGap).toBe(true);
      expect(summary.vulnerableDirection).toBe(tc.expectedVulnDir);
      expect(summary.vulnerableDirectionFa).toBe(tc.expectedVulnFa);
      expect(summary.safeDirection).toBe(tc.expectedSafeDir);
      expect(summary.maxVulnerability).toBeGreaterThan(0.5);
      expect(summary.maxSafetyScore).toBeGreaterThan(1.0);
      expect(summary.advisoryFa).toContain(tc.expectedVulnFa);
      expect(summary.advisoryFa).toContain('رونق بالا');
      expect(summary.advisoryFa).toContain('برج یا سربازخانه');
    }
  });

  it('guards NaN, Infinity, negative strengths, empty sources, and out-of-bounds world coordinates', () => {
    const buffer = createSpatialInfluenceMapBuffer({ halfWorldExtent: 640 });
    const sample = createSpatialInfluenceSampleOut();
    const summary = createTacticalSectorSummaryOut();

    // Empty map produces calm zero summary
    resetAndStampInfluenceMapInPlace(buffer, []);
    findTacticalSectorSummaryInto(buffer, summary);
    expect(summary.hasThreatOrGap).toBe(false);
    expect(summary.maxVulnerability).toBe(0);
    expect(summary.advisoryFa).toBe('');

    // Corrupted inputs must never poison any Float32Array cell
    resetAndStampInfluenceMapInPlace(buffer, [
      { kind: 'dungeon_gate', x: Number.NaN, z: 0, strength: 5 },
      { kind: 'raid_monster', x: 0, z: Number.POSITIVE_INFINITY, strength: 5 },
      { kind: 'market', x: 10, z: 10, strength: Number.NaN },
      { kind: 'workshop', x: 10, z: 10, strength: Number.POSITIVE_INFINITY },
      { kind: 'barracks', x: 10, z: 10, strength: -99 },
      { kind: 'defense_tower', x: 999_999, z: -999_999, strength: 2.0, radius: Number.NaN },
    ]);
    diffuseInfluenceMapInPlace(buffer, Number.NaN, Number.POSITIVE_INFINITY);

    for (let i = 0; i < buffer.cellCount; i += 1) {
      expect(Number.isFinite(buffer.securityLayer[i])).toBe(true);
      expect(Number.isFinite(buffer.dangerLayer[i])).toBe(true);
      expect(Number.isFinite(buffer.prosperityLayer[i])).toBe(true);
    }

    // Out-of-bounds clamped read
    sampleInfluenceAtWorldInto(buffer, 999_999, -999_999, sample);
    expect(sample.gx).toBe(31);
    expect(sample.gz).toBe(0);
    expect(sample.security).toBeGreaterThan(0);

    // NaN query coordinates remain finite
    sampleInfluenceAtWorldInto(buffer, Number.NaN, Number.NEGATIVE_INFINITY, sample);
    expect(Number.isFinite(sample.security)).toBe(true);
    expect(Number.isFinite(sample.danger)).toBe(true);
    expect(Number.isFinite(sample.prosperity)).toBe(true);
    expect(Number.isFinite(sample.vulnerability)).toBe(true);

    // Out-of-bounds configure bounds guard
    configureSpatialInfluenceWorldBoundsInPlace(buffer, Number.NaN, Number.POSITIVE_INFINITY, Number.NaN);
    expect(Number.isFinite(buffer.halfWorldExtent)).toBe(true);
    expect(Number.isFinite(buffer.originX)).toBe(true);
    expect(Number.isFinite(buffer.originZ)).toBe(true);
  });

  it('runs deterministically with strict in-place buffer reuse and completes a full pass in < 0.5ms', () => {
    const buffer = createSpatialInfluenceMapBuffer({ halfWorldExtent: 960 });
    const secRef = buffer.securityLayer;
    const dngRef = buffer.dangerLayer;
    const prpRef = buffer.prosperityLayer;
    const scrRef = buffer.scratchLayer;
    const summary = createTacticalSectorSummaryOut();
    const targetOut = createInfluenceTargetPointOut();

    const sources: SpatialInfluenceSource[] = [
      { kind: 'main_house', x: 0, z: 0, strength: 1.5, radius: 120 },
      { kind: 'barracks', x: -240, z: 100, strength: 1.8, radius: 140 },
      { kind: 'defense_tower', x: -120, z: -260, strength: 1.4, radius: 120 },
      { kind: 'alamut_citadel', x: -300, z: -180, strength: 2.0, radius: 150 },
      { kind: 'dungeon_gate', x: 460, z: -320, strength: 2.2, radius: 120 },
      { kind: 'raid_monster', x: 390, z: -240, strength: 1.2, radius: 80 },
      { kind: 'market', x: 320, z: 180, strength: 1.7, radius: 110 },
      { kind: 'farm', x: 260, z: 260, strength: 1.2, radius: 110 },
      { kind: 'workshop', x: 380, z: 140, strength: 1.5, radius: 100 },
    ];

    // Warm-up JIT
    for (let i = 0; i < 20; i += 1) {
      resetAndStampInfluenceMapInPlace(buffer, sources);
      diffuseInfluenceMapInPlace(buffer);
      findTacticalSectorSummaryInto(buffer, summary);
      findBestVulnerablePatrolTargetInto(buffer, 0, 0, targetOut);
    }

    const firstVuln = summary.maxVulnerability;
    const firstSafeDir = summary.safeDirection;
    const firstVulnDir = summary.vulnerableDirection;

    const iterations = 120;
    const t0 = performance.now();
    for (let i = 0; i < iterations; i += 1) {
      resetAndStampInfluenceMapInPlace(buffer, sources);
      diffuseInfluenceMapInPlace(buffer);
      findTacticalSectorSummaryInto(buffer, summary);
    }
    const avgPassMs = (performance.now() - t0) / iterations;

    expect(avgPassMs).toBeLessThan(0.5);
    expect(buffer.securityLayer).toBe(secRef);
    expect(buffer.dangerLayer).toBe(dngRef);
    expect(buffer.prosperityLayer).toBe(prpRef);
    expect(buffer.scratchLayer).toBe(scrRef);
    expect(summary.maxVulnerability).toBeCloseTo(firstVuln, 6);
    expect(summary.safeDirection).toBe(firstSafeDir);
    expect(summary.vulnerableDirection).toBe(firstVulnDir);
  });

  it('strictly honors Lv.1 Calm Rule and surfaces Persian spatial defense insight at Lv.2+', () => {
    const buffer = createSpatialInfluenceMapBuffer({ halfWorldExtent: 640 });
    const summary = createTacticalSectorSummaryOut();
    resetAndStampInfluenceMapInPlace(buffer, [
      { kind: 'market', x: 460, z: 0, strength: 2.2, radius: 80 },
      { kind: 'workshop', x: 460, z: 40, strength: 1.4, radius: 60 },
      { kind: 'barracks', x: -460, z: 0, strength: 2.2, radius: 80 },
    ]);
    diffuseInfluenceMapInPlace(buffer);
    findTacticalSectorSummaryInto(buffer, summary);
    expect(summary.vulnerableDirection).toBe('east');

    // Strictly silent at Lv.1
    expect(resolveSpatialDefenseInsightFa(summary, 1)).toBeNull();
    const lv1Forecast = computePlanetaryStrategyForecast({
      mainHouseLevel: 1,
      spatialInfluenceSummary: summary,
    });
    expect(lv1Forecast.spatialDefenseInsightFa).toBeNull();
    expect(lv1Forecast.axes[3].noteFa).not.toContain('شرقی');

    const lv1Oracle = computeSmartOracleRecommendations({
      mainHouseLevel: 1,
      spatialInfluenceSummary: summary,
    });
    const lv1AllIds = [lv1Oracle.primaryUrgent.id, ...lv1Oracle.nextSuggestions.map((s) => s.id)];
    expect(lv1AllIds).not.toContain('rec_spatial_defense_gap');

    // Active and purely Persian at Lv.2+
    const lv2Insight = resolveSpatialDefenseInsightFa(summary, 2);
    expect(lv2Insight).toContain('بخش شرقی شهر');
    expect(lv2Insight).not.toMatch(/[A-Za-z]/);

    const lv2Forecast = computePlanetaryStrategyForecast({
      mainHouseLevel: 2,
      spatialInfluenceSummary: summary,
    });
    expect(lv2Forecast.spatialDefenseInsightFa).toBe(lv2Insight);
    expect(lv2Forecast.axes[3].noteFa).toBe(lv2Insight);

    const lv2Oracle = computeSmartOracleRecommendations({
      mainHouseLevel: 2,
      farmCount: 1,
      bakeryCount: 1,
      blacksmithCount: 1,
      marketCount: 1,
      spatialInfluenceSummary: summary,
    });
    const rec = [lv2Oracle.primaryUrgent, ...lv2Oracle.nextSuggestions].find(
      (s) => s.id === 'rec_spatial_defense_gap',
    );
    expect(rec).toBeDefined();
    expect(rec?.titleFa).toContain('شرقی');
    expect(rec?.whyNowFa).toBe(lv2Insight);
    expect(rec?.whyNowFa).not.toMatch(/[A-Za-z]/);
  });

  it('steers idle patrolling hunters toward vulnerable sectors and gently biases raid monsters away from towers toward prosperous lanes', () => {
    const buffer = createSpatialInfluenceMapBuffer({ halfWorldExtent: 640 });
    resetAndStampInfluenceMapInPlace(buffer, [
      // Strong fortified west flank
      { kind: 'defense_tower', x: -240, z: 0, strength: 3.0, radius: 140 },
      { kind: 'barracks', x: -220, z: 40, strength: 2.5, radius: 120 },
      // Prosperous but undefended east flank
      { kind: 'market', x: 240, z: 0, strength: 2.6, radius: 140 },
      { kind: 'workshop', x: 220, z: 20, strength: 2.0, radius: 120 },
      { kind: 'dungeon_gate', x: 260, z: 0, strength: 1.4, radius: 90 },
    ]);
    diffuseInfluenceMapInPlace(buffer);

    // 1) Patrolling hunters gravitate east toward the vulnerable market sector
    const pool = createHunterPatrolPool(2, 0, 0, 0, 0);
    pool[0].x = 0;
    pool[0].z = 0;
    pool[0].centerX = 0;
    pool[0].centerZ = 0;
    pool[0].orbitRadius = 60;
    pool[1].x = -20;
    pool[1].z = 10;
    pool[1].centerX = 0;
    pool[1].centerZ = 0;
    pool[1].orbitRadius = 60;

    for (let i = 0; i < 60; i += 1) {
      stepPatrollingHuntersInPlace(pool, 0.05, i * 0.05, [], 210, {
        influenceMap: buffer,
        influencePatrolWeight: 0.85,
      });
    }
    expect(pool[0].x).toBeGreaterThan(25);
    expect(pool[1].x).toBeGreaterThan(15);

    // 2) Raid monster approaching from north toward center bends gently toward the prosperous undefended east (+x)
    const biasOut = createInfluenceTargetPointOut();
    computeInfluenceSteerBiasInto(buffer, 0, -100, 220, 'raid_monster', biasOut);
    expect(biasOut.found).toBe(true);
    expect(biasOut.x).toBeGreaterThan(0);

    const raidTargetOut = { x: 0, z: 0, biased: false };
    resolveRaidMonsterInfluenceTargetInto(0, -100, 0, 0, buffer, raidTargetOut, 0.4, 220);
    expect(raidTargetOut.biased).toBe(true);
    expect(raidTargetOut.x).toBeGreaterThan(0);

    const baseStep = resolveRaidMonsterNavStep({
      x: 0,
      z: -160,
      targetX: 0,
      targetZ: 100,
      stepSize: 20,
      monsterIndex: 0,
    });
    const influencedStep = resolveRaidMonsterNavStep({
      x: 0,
      z: -160,
      targetX: 0,
      targetZ: 100,
      stepSize: 20,
      monsterIndex: 0,
      influenceMap: buffer,
      influenceWeight: 0.4,
    });
    // Still moves steadily forward (+z) toward city while leaning toward undefended prosperous east (+x)
    expect(influencedStep.z).toBeGreaterThan(-160);
    expect(influencedStep.x).toBeGreaterThan(baseStep.x);
  });
});
