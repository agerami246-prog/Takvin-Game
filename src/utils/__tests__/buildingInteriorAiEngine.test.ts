import { describe, expect, it } from 'vitest';
import {
  AGENT_YAW_UPDATE_MIN_SPEED,
  ALL_CANONICAL_INTERIOR_KEYS,
  BASE_BUILDING_INTERIOR_KEYS,
  WORKSHOP_INTERIOR_KEYS,
  buildBuildingInteriorProfile,
  computeVisibleCitizenCount,
  createInteriorLiveSimState,
  lerpAgentAngle,
  resolveCanonicalInteriorKey,
  resolveDistinctSoldierPatrolAnchor,
  sanitizeInteriorLevel,
  shouldUpdateAgentFacingYaw,
  stepBuildingInteriorProgressInPlace,
} from '../buildingInteriorAiEngine';

describe('buildingInteriorAiEngine', () => {
  it('generates distinct 3D profiles with 5 unique Persian workflow stages for all 7 base + 11 workshops', () => {
    expect(BASE_BUILDING_INTERIOR_KEYS).toHaveLength(7);
    expect(WORKSHOP_INTERIOR_KEYS).toHaveLength(11);
    expect(ALL_CANONICAL_INTERIOR_KEYS).toHaveLength(18);

    const seenTitles = new Set<string>();
    const seenFirstStageLabels = new Set<string>();

    for (const key of ALL_CANONICAL_INTERIOR_KEYS) {
      const profile = buildBuildingInteriorProfile(key, 3, {
        gold: 950,
        energy: 420,
        wisdom: 210,
        population: 680,
        soldiers: 12,
        moralePct: 86,
      });

      expect(profile.canonicalKey).toBe(key);
      expect(profile.stages).toHaveLength(5);
      expect(profile.stations).toHaveLength(5);
      expect(profile.props.length).toBeGreaterThanOrEqual(4);
      expect(profile.titleFa.trim().length).toBeGreaterThan(2);
      expect(profile.aiReportFa.trim().length).toBeGreaterThan(10);
      expect(Number.isFinite(profile.aiEfficiencyPct)).toBe(true);
      expect(profile.aiEfficiencyPct).toBeGreaterThanOrEqual(35);
      expect(profile.aiEfficiencyPct).toBeLessThanOrEqual(100);

      // Unique stages inside each building (zero duplicates)
      const stageLabels = new Set(profile.stages.map((s) => s.labelFa));
      expect(stageLabels.size).toBe(5);
      const stageKeys = new Set(profile.stages.map((s) => s.key));
      expect(stageKeys.size).toBe(5);

      // Distinct across buildings
      expect(seenTitles.has(profile.titleFa)).toBe(false);
      seenTitles.add(profile.titleFa);
      expect(seenFirstStageLabels.has(profile.stages[0].labelFa)).toBe(false);
      seenFirstStageLabels.add(profile.stages[0].labelFa);

      // All prop coords finite and bounded
      for (const prop of profile.props) {
        expect(Number.isFinite(prop.x)).toBe(true);
        expect(Number.isFinite(prop.y)).toBe(true);
        expect(Number.isFinite(prop.z)).toBe(true);
        expect(Number.isFinite(prop.scale)).toBe(true);
        expect(prop.scale).toBeGreaterThan(0);
      }
    }
  });

  it('produces a deterministic smart fallback with 5 unique stages for unknown future buildings', () => {
    const a = buildBuildingInteriorProfile('celestial_observatory_v9', 2, { moralePct: 75 });
    const b = buildBuildingInteriorProfile('celestial_observatory_v9', 2, { moralePct: 75 });

    expect(a.category).toBe('fallback');
    expect(a.stages).toHaveLength(5);
    expect(new Set(a.stages.map((s) => s.labelFa)).size).toBe(5);
    expect(a.palette).toEqual(b.palette);
    expect(a.titleFa).toBe(b.titleFa);
    expect(resolveCanonicalInteriorKey('storage')).toBe('warehouse');
    expect(resolveCanonicalInteriorKey('main_house')).toBe('town_hall');
    expect(resolveCanonicalInteriorKey('water_mill')).toBe('farm');
    expect(resolveCanonicalInteriorKey('mine')).toBe('mine_shaft');
  });

  it('reacts dynamically to real warehouse resources and safely guards NaN/Infinity/negatives', () => {
    const lowStock = buildBuildingInteriorProfile('warehouse', 1, {
      gold: 0,
      energy: 0,
      wisdom: 0,
      moralePct: 70,
    });
    const highStock = buildBuildingInteriorProfile('warehouse', 5, {
      gold: 4500,
      energy: 2800,
      wisdom: 1600,
      moralePct: 90,
    });

    expect(highStock.dynamicStockCount).toBeGreaterThan(lowStock.dynamicStockCount);
    const lowChests = lowStock.props.filter((p) => p.kind === 'gold_chest').length;
    const highChests = highStock.props.filter((p) => p.kind === 'gold_chest').length;
    expect(highChests).toBeGreaterThan(lowChests);

    const lowSacks = lowStock.props.filter((p) => p.kind === 'grain_sack').length;
    const highSacks = highStock.props.filter((p) => p.kind === 'grain_sack').length;
    expect(highSacks).toBeGreaterThan(lowSacks);

    // Non-finite & negative input resilience
    const corrupt = buildBuildingInteriorProfile('warehouse', Number.NaN, {
      gold: Number.NaN,
      energy: Number.POSITIVE_INFINITY,
      wisdom: -500,
      moralePct: Number.NEGATIVE_INFINITY,
      soldiers: Number.NaN,
    });
    expect(corrupt.level).toBe(1);
    expect(Number.isFinite(corrupt.dynamicStockCount)).toBe(true);
    expect(corrupt.dynamicStockCount).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(corrupt.aiEfficiencyPct)).toBe(true);
    expect(sanitizeInteriorLevel(-9)).toBe(1);
    expect(sanitizeInteriorLevel(99)).toBe(5);
    expect(sanitizeInteriorLevel(Number.NaN)).toBe(1);
  });

  it('scales barracks training soldiers and town hall prestige props with real state', () => {
    const emptyBarracks = buildBuildingInteriorProfile('barracks', 1, { soldiers: 0 });
    const fullBarracks = buildBuildingInteriorProfile('barracks', 4, { soldiers: 18 });
    expect(fullBarracks.activeSoldiersInside).toBeGreaterThan(emptyBarracks.activeSoldiersInside);

    const th1 = buildBuildingInteriorProfile('town_hall', 1);
    const th5 = buildBuildingInteriorProfile('town_hall', 5);
    expect(th5.prestigePropCount).toBeGreaterThan(th1.prestigePropCount);

    const crisisProfile = buildBuildingInteriorProfile('bakery', 2, {
      crisisActive: true,
      crisisTitleFa: 'قحطی بزرگ',
      moralePct: 75,
    });
    expect(crisisProfile.aiMoodBadgeFa).toBe('اولویت اضطراری');
    expect(crisisProfile.aiReportFa).toContain('قحطی بزرگ');
  });

  it('advances live simulation progress smoothly past 0% across all stages without NaN', () => {
    const profile = buildBuildingInteriorProfile('mine_shaft', 2, { moralePct: 85 });
    expect(profile.isCaveInterior).toBe(true);
    const dockProfile = buildBuildingInteriorProfile('fishing_dock', 2);
    expect(dockProfile.hasWaterSurface).toBe(true);

    const sim = createInteriorLiveSimState(profile, 85);
    expect(sim.stageProgress).toBeGreaterThan(0);
    expect(sim.overallProgress).toBeGreaterThan(0);

    const initialOverall = sim.overallProgress;
    let sawStageTransition = false;
    let lastStage = sim.stageIndex;

    for (let tick = 0; tick < 240; tick += 1) {
      stepBuildingInteriorProgressInPlace(sim, profile, 0.1);
      expect(Number.isFinite(sim.workerX)).toBe(true);
      expect(Number.isFinite(sim.workerZ)).toBe(true);
      expect(Number.isFinite(sim.workerYaw)).toBe(true);
      expect(Number.isFinite(sim.stageProgress)).toBe(true);
      expect(Number.isFinite(sim.overallProgress)).toBe(true);
      if (sim.stageIndex !== lastStage) {
        sawStageTransition = true;
        lastStage = sim.stageIndex;
      }
    }

    expect(sawStageTransition).toBe(true);
    expect(sim.overallProgress).not.toBe(initialOverall);
    expect(sim.completedItemsCount).toBeGreaterThanOrEqual(1);
  });

  it('separates soldier patrol anchors so soldiers never clump at one coordinate', () => {
    const barracksPos: readonly [number, number] = [3.6, 2.2];
    const total = 6;
    const anchors = Array.from({ length: total }, (_, idx) =>
      resolveDistinctSoldierPatrolAnchor(idx, total, barracksPos, 3.1, 8.2),
    );

    for (let i = 0; i < anchors.length; i += 1) {
      expect(Number.isFinite(anchors[i].x)).toBe(true);
      expect(Number.isFinite(anchors[i].z)).toBe(true);
      // Avoid stacking directly on top of the barracks wall
      expect(Math.hypot(anchors[i].x - barracksPos[0], anchors[i].z - barracksPos[1])).toBeGreaterThanOrEqual(1.85);
      for (let j = i + 1; j < anchors.length; j += 1) {
        const dist = Math.hypot(anchors[i].x - anchors[j].x, anchors[i].z - anchors[j].z);
        expect(dist).toBeGreaterThan(1.4);
      }
    }
  });

  it('locks agent facing yaw when stopped or micro-jittering to eliminate spinning in place', () => {
    expect(AGENT_YAW_UPDATE_MIN_SPEED).toBe(0.05);
    expect(shouldUpdateAgentFacingYaw(0)).toBe(false);
    expect(shouldUpdateAgentFacingYaw(0.02)).toBe(false);
    expect(shouldUpdateAgentFacingYaw(0.05)).toBe(false);
    expect(shouldUpdateAgentFacingYaw(Number.NaN)).toBe(false);
    expect(shouldUpdateAgentFacingYaw(0.18)).toBe(true);

    // Shortest-arc angle wraparound without NaN or spin-jumps
    const next = lerpAgentAngle(Math.PI - 0.1, -Math.PI + 0.1, 0.5);
    expect(Number.isFinite(next)).toBe(true);
    expect(Math.abs(Math.abs(next) - Math.PI)).toBeLessThan(0.12);
    expect(lerpAgentAngle(Number.NaN, 1.2, 0.5)).toBeCloseTo(0.6, 5);
    expect(lerpAgentAngle(0.7, Number.NaN, 0.5)).toBe(0.7);
  });

  it('keeps visible village citizens alive at Lv.1+ and clamps cleanly to mobile cap', () => {
    const lv1Zero = computeVisibleCitizenCount(0, 14, 1);
    const lv1Low = computeVisibleCitizenCount(40, 14, 1);
    expect(lv1Zero).toBeGreaterThanOrEqual(4);
    expect(lv1Zero).toBeLessThanOrEqual(6);
    expect(lv1Low).toBeGreaterThanOrEqual(4);
    expect(lv1Low).toBeLessThanOrEqual(6);

    const lv5High = computeVisibleCitizenCount(5000, 14, 5);
    expect(lv5High).toBe(14);
    expect(computeVisibleCitizenCount(500, 0, 3)).toBe(0);
    expect(computeVisibleCitizenCount(Number.NaN, 10, Number.NaN)).toBeGreaterThanOrEqual(4);
  });
});
