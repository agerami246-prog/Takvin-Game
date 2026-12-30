import { describe, expect, it } from 'vitest';
import { createLivingTerrainGrid } from '../livingTerrainGridEngine';
import { createLivingWaterFlowState } from '../livingWaterFlowEngine';
import {
  applyVillageFloodPenalty,
  createRewardTransformScratch,
  evaluateHealthyWaterReward,
  evaluateVillageFloodHazard,
  MAX_REWARD_BOATS,
  MAX_REWARD_SIMURGHS,
  resolveWaterRewardBudgets,
  resolveWaterVsLavaVisualMode,
  syncWaterRewardAnchorsInPlace,
  VILLAGE_FLOOD_CONFIG,
  VOLCANIC_MAGMA_CARVE_THRESHOLD,
  writeBoatRewardMatricesInPlace,
  writeSimurghRewardMatricesInPlace,
} from '../livingWaterHazardAndRewardEngine';

// Helper to build a minimal LivingSpringPlacementState without side effects
function makeSpringState(points: Array<{ x: number; z: number }>) {
  return {
    springs: points.map((pt, idx) => ({
      id: idx + 1,
      x: pt.x,
      z: pt.z,
      flowStrength: 1,
      createdAtSec: idx,
    })),
    activeSpringCount: points.length,
    lastPlacedAtSec: 0,
    totalPlacedCount: points.length,
  } as unknown as Parameters<typeof evaluateHealthyWaterReward>[0]['placementState'];
}

describe('livingWaterHazardAndRewardEngine', () => {
  it('renders normal dug terrain as cool water, reserving magma strictly for Hell or deep volcanic carving', () => {
    const normalDig = resolveWaterVsLavaVisualMode({
      isHellMode: false,
      isVolcanicBiome: false,
      minCarvedDelta: -4.0,
    });
    expect(normalDig.mode).toBe('water');
    expect(normalDig.isDeepLavaWarning).toBe(false);
    expect(normalDig.warningLabelFa).toBeNull();
    expect(normalDig.surfaceColorHex).toBe('#1fa7c9');

    const shallowVolcanicDig = resolveWaterVsLavaVisualMode({
      isHellMode: false,
      isVolcanicBiome: true,
      minCarvedDelta: -1.1,
    });
    expect(shallowVolcanicDig.mode).toBe('water');
    expect(shallowVolcanicDig.isDeepLavaWarning).toBe(false);

    const deepVolcanicDig = resolveWaterVsLavaVisualMode({
      isHellMode: false,
      isVolcanicBiome: true,
      minCarvedDelta: VOLCANIC_MAGMA_CARVE_THRESHOLD - 0.5,
    });
    expect(deepVolcanicDig.mode).toBe('deep_magma_warning');
    expect(deepVolcanicDig.isDeepLavaWarning).toBe(true);
    expect(deepVolcanicDig.warningLabelFa).toContain('ماگما');

    const hellMode = resolveWaterVsLavaVisualMode({
      isHellMode: true,
      isVolcanicBiome: false,
      minCarvedDelta: 0,
    });
    expect(hellMode.mode).toBe('hell_lava');
    expect(hellMode.isDeepLavaWarning).toBe(true);
  });

  it('detects village flooding progression, clears when terrain is drained/raised, and enforces anti-Soft-Lock floors', () => {
    const grid = createLivingTerrainGrid({ width: 17, height: 17, cellSize: 1.15, initialHeight: 2 });
    const flow = createLivingWaterFlowState(grid);

    // Dry village -> no flood
    expect(evaluateVillageFloodHazard(grid, flow).severity).toBe('none');

    const cx = 8;
    const cz = 8;

    // 2 shallow wet cells in village -> warning
    flow.waterDepth[cz * grid.width + cx] = 0.2;
    flow.waterDepth[cz * grid.width + (cx + 1)] = 0.2;
    const warnEval = evaluateVillageFloodHazard(grid, flow);
    expect(warnEval.severity).toBe('warning');
    expect(warnEval.isVillageFlooded).toBe(false);

    // 5 deep flooded cells in village -> active flood
    for (let dx = -1; dx <= 1; dx += 1) {
      flow.waterDepth[cz * grid.width + (cx + dx)] = 0.45;
      flow.waterDepth[(cz + 1) * grid.width + (cx + dx)] = 0.42;
    }
    const activeEval = evaluateVillageFloodHazard(grid, flow);
    expect(activeEval.severity).toBe('active');
    expect(activeEval.isVillageFlooded).toBe(true);
    expect(activeEval.populationPenalty).toBeGreaterThan(0);
    expect(activeEval.stabilityPenalty).toBeGreaterThan(0);
    expect(activeEval.warningLabelFa).toContain('سیلاب');

    // Penalty reduces stats normally when above floor
    const normalPenalty = applyVillageFloodPenalty({
      evaluation: activeEval,
      population: 60,
      morale: 70,
      stability: 68,
    });
    expect(normalPenalty.nextPopulation).toBeLessThan(60);
    expect(normalPenalty.nextMorale).toBeLessThan(70);
    expect(normalPenalty.nextStability).toBeLessThan(68);
    expect(normalPenalty.antiSoftLockClamped).toBe(false);

    // Penalty respects anti-Soft-Lock floors when village is fragile
    const clampedPenalty = applyVillageFloodPenalty({
      evaluation: activeEval,
      population: VILLAGE_FLOOD_CONFIG.minPopulationFloor + 1,
      morale: VILLAGE_FLOOD_CONFIG.minMoraleFloor + 1,
      stability: VILLAGE_FLOOD_CONFIG.minStabilityFloor,
    });
    expect(clampedPenalty.antiSoftLockClamped).toBe(true);
    expect(clampedPenalty.nextPopulation).toBeGreaterThanOrEqual(VILLAGE_FLOOD_CONFIG.minPopulationFloor);
    expect(clampedPenalty.nextMorale).toBeGreaterThanOrEqual(VILLAGE_FLOOD_CONFIG.minMoraleFloor);
    expect(clampedPenalty.nextStability).toBeGreaterThanOrEqual(VILLAGE_FLOOD_CONFIG.minStabilityFloor);

    // Raising/draining water clears the flood cleanly
    flow.waterDepth.fill(0);
    const clearedEval = evaluateVillageFloodHazard(grid, flow);
    expect(clearedEval.severity).toBe('none');
    expect(clearedEval.isVillageFlooded).toBe(false);
  });

  it('activates boats & Simurgh visual rewards only on healthy non-flooded non-lava water bodies and respects Auto Lite budgets', () => {
    const grid = createLivingTerrainGrid({ width: 17, height: 17, cellSize: 1.15, initialHeight: 2 });
    const flow = createLivingWaterFlowState(grid);

    // Small puddle -> no reward
    flow.waterDepth[0] = 0.25;
    flow.waterDepth[1] = 0.25;
    expect(
      evaluateHealthyWaterReward({
        grid,
        flow,
        isHellMode: false,
        floodSeverity: 'none',
      }).active,
    ).toBe(false);

    // Create a large healthy lake away from village center
    for (let z = 1; z <= 4; z += 1) {
      for (let x = 1; x <= 6; x += 1) {
        flow.waterDepth[z * grid.width + x] = 0.35;
      }
    }
    const springs = makeSpringState([
      { x: 2, z: 2 },
      { x: 5, z: 2 },
      { x: 3, z: 4 },
    ]);

    const highReward = evaluateHealthyWaterReward({
      grid,
      flow,
      placementState: springs,
      isHellMode: false,
      floodSeverity: 'none',
      thermalPresetId: 'high_quality',
      graphicsQuality: 'high',
    });
    expect(highReward.active).toBe(true);
    expect(highReward.boatCount).toBeGreaterThan(0);
    expect(highReward.simurghCount).toBeGreaterThan(0);
    expect(highReward.badgeLabelFa).toContain('سیمرغ');

    // Auto Lite / ultra_cool respects reduced instance budget
    const ultraCoolBudgets = resolveWaterRewardBudgets('ultra_cool', 'medium', false);
    expect(ultraCoolBudgets.maxBoats).toBeLessThan(MAX_REWARD_BOATS);
    expect(ultraCoolBudgets.maxSimurghs).toBeLessThanOrEqual(MAX_REWARD_SIMURGHS);

    const lowReward = evaluateHealthyWaterReward({
      grid,
      flow,
      placementState: springs,
      isHellMode: false,
      floodSeverity: 'none',
      thermalPresetId: 'ultra_cool',
      graphicsQuality: 'medium',
    });
    expect(lowReward.boatCount).toBeLessThanOrEqual(ultraCoolBudgets.maxBoats);
    expect(lowReward.simurghCount).toBeLessThanOrEqual(ultraCoolBudgets.maxSimurghs);

    // Suppressed during active flood, Hell mode, or deep lava warning
    expect(
      evaluateHealthyWaterReward({
        grid,
        flow,
        placementState: springs,
        isHellMode: false,
        floodSeverity: 'active',
      }).active,
    ).toBe(false);
    expect(
      evaluateHealthyWaterReward({
        grid,
        flow,
        placementState: springs,
        isHellMode: true,
        floodSeverity: 'none',
      }).active,
    ).toBe(false);
    expect(
      evaluateHealthyWaterReward({
        grid,
        flow,
        placementState: springs,
        isHellMode: false,
        isDeepLavaWarning: true,
        floodSeverity: 'none',
      }).active,
    ).toBe(false);
  });

  it('writes finite Zero-Allocation InstancedMesh matrices for boats and Simurghs', () => {
    const grid = createLivingTerrainGrid({ width: 17, height: 17, cellSize: 1.15, initialHeight: 2 });
    const flow = createLivingWaterFlowState(grid);
    for (let z = 1; z <= 5; z += 1) {
      for (let x = 1; x <= 6; x += 1) {
        flow.waterDepth[z * grid.width + x] = 0.4;
      }
    }
    const evalRes = evaluateHealthyWaterReward({
      grid,
      flow,
      placementState: makeSpringState([{ x: 3, z: 3 }]),
      isHellMode: false,
      floodSeverity: 'none',
      thermalPresetId: 'high_quality',
    });

    const scratch = createRewardTransformScratch();
    syncWaterRewardAnchorsInPlace(scratch, grid, flow, evalRes);

    const boatMatrices = new Float32Array(MAX_REWARD_BOATS * 16);
    const simurghMatrices = new Float32Array(MAX_REWARD_SIMURGHS * 16);

    const boatCount = writeBoatRewardMatricesInPlace(scratch, boatMatrices, 1.5, false);
    const simurghCount = writeSimurghRewardMatricesInPlace(scratch, simurghMatrices, 1.5, false);

    expect(boatCount).toBeGreaterThan(0);
    expect(simurghCount).toBeGreaterThan(0);

    for (let i = 0; i < boatCount * 16; i += 1) {
      expect(Number.isFinite(boatMatrices[i])).toBe(true);
    }
    for (let i = 0; i < simurghCount * 16; i += 1) {
      expect(Number.isFinite(simurghMatrices[i])).toBe(true);
    }
  });

  it('handles null grids and non-finite inputs safely without NaN or Infinity', () => {
    expect(evaluateVillageFloodHazard(null, null).severity).toBe('none');
    const safePenalty = applyVillageFloodPenalty({
      evaluation: {
        severity: 'active',
        isVillageFlooded: true,
        floodedVillageCells: 4,
        maxVillageWaterDepth: 0.4,
        populationPenalty: Number.NaN,
        moralePenalty: Number.POSITIVE_INFINITY,
        stabilityPenalty: Number.NaN,
        warningLabelFa: null,
        hintFa: null,
      },
      population: Number.NaN,
      morale: Number.NaN,
      stability: Number.NaN,
    });
    expect(Number.isFinite(safePenalty.nextPopulation)).toBe(true);
    expect(Number.isFinite(safePenalty.nextMorale)).toBe(true);
    expect(Number.isFinite(safePenalty.nextStability)).toBe(true);

    const scratch = createRewardTransformScratch();
    scratch.boatCount = 1;
    scratch.simurghCount = 1;
    const boatMats = new Float32Array(16);
    const simMats = new Float32Array(16);
    expect(writeBoatRewardMatricesInPlace(scratch, boatMats, Number.NaN, false)).toBe(1);
    expect(writeSimurghRewardMatricesInPlace(scratch, simMats, Number.POSITIVE_INFINITY, false)).toBe(1);
    expect(Number.isFinite(boatMats[12])).toBe(true);
    expect(Number.isFinite(simMats[12])).toBe(true);
  });
});
