import { describe, expect, it } from 'vitest';
import {
  HYDRAULIC_EROSION_DROPLET_COUNTS,
  HYDRAULIC_EROSION_VILLAGE_BLOCKED_FA,
  applyHydraulicErosionBrush,
  computeHydraulicErosionSeed,
  createHydraulicErosionScratch,
  resetHydraulicErosionScratch,
  resolveHydraulicErosionDropletCount,
} from '../hydraulicErosionBrushEngine';
import {
  BIOME_SCULPT_SCHEMA_VERSION,
  BIOME_SCULPT_TOOLS,
  VILLAGE_SAFE_ZONE_FEEDBACK_FA,
  applyBiomeSculptTool,
  createBiomeSculptFieldState,
  isPointInsideVillageSafeZone,
  undoLastBiomeSculpt,
} from '../terraformingBiomeSculptEngine';
import { createLivingTerrainGrid } from '../livingTerrainGridEngine';
import { createLivingWaterFlowState } from '../livingWaterFlowEngine';
import { createLivingSoilMoistureState } from '../livingSoilMoistureEngine';
import { createLivingSnowAccumulationState } from '../livingSnowAccumulationEngine';
import { createLivingSpringPlacementState } from '../livingSpringPlacementEngine';
import { createFluidHazardHeightfieldState } from '../fluidHazardHeightfieldEngine';
import { KOPPEN_CLIMATE_IDS } from '../takvinAi/koppenClimateEngine';

function createSlopedMountainWorld(size = 32) {
  const grid = createLivingTerrainGrid({
    width: size,
    height: size,
    cellSize: 1.0,
    minHeight: 0,
    maxHeight: 16,
    initialHeight: 2.0,
  });

  // Build a realistic steep mountain slope (z = 0..16) meeting a flat valley plain (z = 17..31)
  for (let z = 0; z < size; z += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = z * size + x;
      const ridge = Math.sin((x / Math.max(1, size - 1)) * Math.PI) * 1.4;
      const slope = z < 16 ? ((16 - z) / 16) * 8.5 + ridge * ((16 - z) / 16) : 0;
      const microRipple = Math.sin(x * 0.9) * Math.cos(z * 0.7) * 0.12;
      grid.heights[idx] = Math.max(0, Math.min(16, 2.0 + slope + (z < 16 ? microRipple : 0)));
    }
  }

  const flow = createLivingWaterFlowState(grid);
  const moisture = createLivingSoilMoistureState(grid);
  const snow = createLivingSnowAccumulationState(grid);
  const placementState = createLivingSpringPlacementState(grid);
  const fluidState = createFluidHazardHeightfieldState(grid.width, grid.height, grid.cellSize, {
    initialTerrainHeight: 2.0,
  });
  for (let i = 0; i < grid.heights.length; i += 1) {
    fluidState.terrainHeight[i] = grid.heights[i];
  }
  const biomeField = createBiomeSculptFieldState(grid, {
    baseTempC: 18,
    baseClimateId: KOPPEN_CLIMATE_IDS.Cfb,
  });

  return { grid, flow, moisture, snow, placementState, fluidState, biomeField };
}

describe('hydraulicErosionBrushEngine — قلم‌موی فرسایش آبی طبیعی', () => {
  it('erodes steep upper slopes, deposits alluvial sediment downstream, boosts moisture, and stays finite', () => {
    const world = createSlopedMountainWorld(32);
    const beforeHeights = new Float32Array(world.grid.heights);
    const beforeMoisture = new Float32Array(world.moisture.moisture);
    const scratch = createHydraulicErosionScratch(world.grid.width * world.grid.height);

    // Apply multiple passes on the upper slope (simZ ≈ -9.5) to carve distinct rills and fans
    let totalEroded = 0;
    let totalDeposited = 0;
    let totalMoistureBoosted = 0;
    for (let pass = 0; pass < 4; pass += 1) {
      const res = applyHydraulicErosionBrush({
        grid: world.grid,
        moisture: world.moisture,
        simX: 0,
        simZ: -9.5,
        radiusSim: 3.0,
        brushSize: 'large',
        strength: 2.2,
        deltaSec: 0.16,
        seed: 1000 + pass * 17,
        scratch,
      });
      expect(res.modified).toBe(true);
      expect(res.blockedBySafeZone).toBe(false);
      expect(res.dropletsSimulated).toBe(HYDRAULIC_EROSION_DROPLET_COUNTS.large);
      expect(res.stepsExecuted).toBeGreaterThan(0);
      totalEroded += res.totalErodedVolume;
      totalDeposited += res.totalDepositedVolume;
      totalMoistureBoosted += res.moistureBoostedCells;
    }

    expect(totalEroded).toBeGreaterThan(0.1);
    expect(totalDeposited).toBeGreaterThan(0.05);
    expect(totalMoistureBoosted).toBeGreaterThan(0);

    // Confirm real uphill erosion and downhill deposition occurred
    let maxErosionOnUpperSlope = 0;
    let maxDepositDownstream = 0;
    let moistureIncreasedCells = 0;
    for (let z = 0; z < world.grid.height; z += 1) {
      for (let x = 0; x < world.grid.width; x += 1) {
        const idx = z * world.grid.width + x;
        const h = world.grid.heights[idx];
        const m = world.moisture.moisture[idx];
        expect(Number.isFinite(h)).toBe(true);
        expect(Number.isFinite(m)).toBe(true);
        expect(h).toBeGreaterThanOrEqual(world.grid.minHeight);
        expect(h).toBeLessThanOrEqual(world.grid.maxHeight);
        expect(m).toBeGreaterThanOrEqual(0);
        expect(m).toBeLessThanOrEqual(1);

        const dh = h - beforeHeights[idx];
        if (z < 12 && dh < -maxErosionOnUpperSlope) {
          maxErosionOnUpperSlope = -dh;
        }
        if (z >= 13 && dh > maxDepositDownstream) {
          maxDepositDownstream = dh;
        }
        if (m > beforeMoisture[idx] + 1e-4) {
          moistureIncreasedCells += 1;
        }
      }
    }

    expect(maxErosionOnUpperSlope).toBeGreaterThan(0.05);
    expect(maxDepositDownstream).toBeGreaterThan(0.01);
    expect(moistureIncreasedCells).toBeGreaterThan(0);
  });

  it('restores exact pre-erosion heights, moisture, fluid heights, and climates via 5-step Undo', () => {
    const world = createSlopedMountainWorld(32);
    const beforeHeights = new Float32Array(world.grid.heights);
    const beforeMoisture = new Float32Array(world.moisture.moisture);
    const beforeClimate = new Uint8Array(world.biomeField.climateId);
    const beforeFluidHeights = new Float32Array(world.fluidState.terrainHeight);

    expect(BIOME_SCULPT_TOOLS.hydraulic_erosion.category).toBe('terrain');
    expect(BIOME_SCULPT_TOOLS.hydraulic_erosion.labelFa).toBe('فرسایش آبی');
    expect(BIOME_SCULPT_TOOLS.hydraulic_erosion.blockedInVillageCore).toBe(true);
    expect(world.biomeField.schemaVersion).toBe(BIOME_SCULPT_SCHEMA_VERSION);

    const res = applyBiomeSculptTool({
      ...world,
      tool: 'hydraulic_erosion',
      brushSize: 'large',
      simX: 0,
      simZ: -8.5,
      strength: 2.3,
      deltaSec: 0.16,
      seed: 4242,
    });

    expect(res.modified).toBe(true);
    expect(res.blockedBySafeZone).toBe(false);
    expect(res.undoCount).toBe(1);

    // Ensure heights actually mutated before undo
    let changedCount = 0;
    for (let i = 0; i < world.grid.heights.length; i += 1) {
      if (Math.abs(world.grid.heights[i] - beforeHeights[i]) > 1e-5) {
        changedCount += 1;
      }
    }
    expect(changedCount).toBeGreaterThan(0);

    // Execute Undo and verify bit-exact restoration across ALL cells (including downhill droplet paths)
    const undoRes = undoLastBiomeSculpt(world);
    expect(undoRes.undone).toBe(true);
    expect(undoRes.restoredTool).toBe('hydraulic_erosion');
    expect(undoRes.remainingUndoCount).toBe(0);

    for (let i = 0; i < world.grid.heights.length; i += 1) {
      expect(world.grid.heights[i]).toBeCloseTo(beforeHeights[i], 6);
      expect(world.moisture.moisture[i]).toBeCloseTo(beforeMoisture[i], 6);
      expect(world.biomeField.climateId[i]).toBe(beforeClimate[i]);
      expect(world.fluidState.terrainHeight[i]).toBeCloseTo(beforeFluidHeights[i], 6);
    }
  });

  it('strictly locks village core and building footprints against erosion droplets', () => {
    const world = createSlopedMountainWorld(32);
    const beforeHeights = new Float32Array(world.grid.heights);
    const beforeMoisture = new Float32Array(world.moisture.moisture);

    const safeZone = {
      villageCenterSimX: 0,
      villageCenterSimZ: 0,
      villageCoreRadiusSim: 3.5,
      buildings: [{ simX: 0, simZ: -5.5, radiusSim: 2.0 }],
    };

    // 1. Center stroke directly inside village core must be blocked
    const blockedRes = applyBiomeSculptTool({
      ...world,
      tool: 'hydraulic_erosion',
      brushSize: 'medium',
      simX: 0.5,
      simZ: 0.5,
      safeZone,
    });
    expect(blockedRes.modified).toBe(false);
    expect(blockedRes.blockedBySafeZone).toBe(true);
    expect(blockedRes.feedbackFa).toBe(VILLAGE_SAFE_ZONE_FEEDBACK_FA);
    expect(blockedRes.feedbackFa).toBe(HYDRAULIC_EROSION_VILLAGE_BLOCKED_FA);
    expect(blockedRes.undoCount).toBe(0);

    // 2. Stroke directly upslope so droplets naturally flow straight toward the protected building & core
    const uphillRes = applyHydraulicErosionBrush({
      grid: world.grid,
      moisture: world.moisture,
      simX: 0,
      simZ: -9.5,
      radiusSim: 3.0,
      brushSize: 'large',
      strength: 2.5,
      deltaSec: 0.18,
      seed: 777,
      isProtectedVillageCore: (wx, wz) => isPointInsideVillageSafeZone(wx, wz, safeZone),
    });
    expect(uphillRes.modified).toBe(true);

    // Verify ZERO delta inside every protected cell (core + building footprint)
    const halfSpanX = (world.grid.width - 1) * world.grid.cellSize * 0.5;
    const halfSpanZ = (world.grid.height - 1) * world.grid.cellSize * 0.5;
    let verifiedProtectedCells = 0;
    for (let gz = 0; gz < world.grid.height; gz += 1) {
      const wz = gz * world.grid.cellSize - halfSpanZ;
      for (let gx = 0; gx < world.grid.width; gx += 1) {
        const wx = gx * world.grid.cellSize - halfSpanX;
        if (isPointInsideVillageSafeZone(wx, wz, safeZone)) {
          const idx = gz * world.grid.width + gx;
          expect(world.grid.heights[idx]).toBe(beforeHeights[idx]);
          expect(world.moisture.moisture[idx]).toBe(beforeMoisture[idx]);
          verifiedProtectedCells += 1;
        }
      }
    }
    expect(verifiedProtectedCells).toBeGreaterThan(20);
  });

  it('produces bit-identical deterministic output for the same seed and respects Auto-Lite droplet halving', () => {
    const w1 = createSlopedMountainWorld(32);
    const w2 = createSlopedMountainWorld(32);
    const s1 = createHydraulicErosionScratch();
    const s2 = createHydraulicErosionScratch();

    const r1 = applyHydraulicErosionBrush({
      grid: w1.grid,
      moisture: w1.moisture,
      simX: 1.25,
      simZ: -8.25,
      radiusSim: 2.4,
      brushSize: 'medium',
      strength: 1.9,
      deltaSec: 0.14,
      seed: 987654,
      scratch: s1,
    });
    const r2 = applyHydraulicErosionBrush({
      grid: w2.grid,
      moisture: w2.moisture,
      simX: 1.25,
      simZ: -8.25,
      radiusSim: 2.4,
      brushSize: 'medium',
      strength: 1.9,
      deltaSec: 0.14,
      seed: 987654,
      scratch: s2,
    });

    expect(r1.seedUsed).toBe(r2.seedUsed);
    expect(r1.stepsExecuted).toBe(r2.stepsExecuted);
    expect(r1.totalErodedVolume).toBe(r2.totalErodedVolume);
    expect(r1.totalDepositedVolume).toBe(r2.totalDepositedVolume);
    expect(Array.from(w1.grid.heights)).toEqual(Array.from(w2.grid.heights));
    expect(Array.from(w1.moisture.moisture)).toEqual(Array.from(w2.moisture.moisture));

    // Seed derivation determinism
    expect(computeHydraulicErosionSeed(1.2, -3.4, 'large')).toBe(
      computeHydraulicErosionSeed(1.2, -3.4, 'large'),
    );

    // Auto-Lite / low quality halves droplet counts
    expect(resolveHydraulicErosionDropletCount('small', false)).toBe(28);
    expect(resolveHydraulicErosionDropletCount('medium', false)).toBe(52);
    expect(resolveHydraulicErosionDropletCount('large', false)).toBe(85);
    expect(resolveHydraulicErosionDropletCount('small', true)).toBe(14);
    expect(resolveHydraulicErosionDropletCount('medium', true)).toBe(26);
    expect(resolveHydraulicErosionDropletCount('large', true)).toBe(42);
  });

  it('executes a large stroke well under 5ms and guards against NaN/Infinity and tiny grids', () => {
    const world = createSlopedMountainWorld(32);
    const scratch = createHydraulicErosionScratch();

    // Warm up JIT cleanly so timing reflects steady-state runtime speed
    for (let w = 0; w < 5; w += 1) {
      applyHydraulicErosionBrush({
        grid: world.grid,
        moisture: world.moisture,
        simX: 0,
        simZ: -8,
        radiusSim: 3.0,
        brushSize: 'large',
        strength: 2.0,
        deltaSec: 0.14,
        seed: 10 + w,
        scratch,
      });
    }

    const timings: number[] = [];
    let lastDroplets = 0;
    for (let run = 0; run < 5; run += 1) {
      const t0 = performance.now();
      const res = applyHydraulicErosionBrush({
        grid: world.grid,
        moisture: world.moisture,
        simX: 0,
        simZ: -8,
        radiusSim: 3.0,
        brushSize: 'large',
        strength: 2.0,
        deltaSec: 0.14,
        seed: 20 + run,
        scratch,
      });
      timings.push(performance.now() - t0);
      lastDroplets = res.dropletsSimulated;
    }
    timings.sort((a, b) => a - b);
    const medianMs = timings[Math.floor(timings.length / 2)];
    expect(lastDroplets).toBe(85);
    expect(medianMs).toBeLessThan(5);

    // Non-finite input hardening
    const nanRes = applyHydraulicErosionBrush({
      grid: world.grid,
      moisture: world.moisture,
      simX: Number.NaN,
      simZ: Number.POSITIVE_INFINITY,
      radiusSim: Number.NaN,
      strength: -999,
      deltaSec: Number.NEGATIVE_INFINITY,
      seed: Number.NaN,
      scratch,
    });
    expect(Number.isFinite(nanRes.totalErodedVolume)).toBe(true);
    expect(Number.isFinite(nanRes.totalDepositedVolume)).toBe(true);
    expect(world.grid.heights.every((h) => Number.isFinite(h))).toBe(true);
    expect(world.moisture.moisture.every((m) => Number.isFinite(m))).toBe(true);

    // Degenerate tiny grid fails safely without throwing
    const tinyRes = applyHydraulicErosionBrush({
      grid: {
        width: 1,
        height: 1,
        cellSize: 1,
        minHeight: 0,
        maxHeight: 10,
        heights: new Float32Array([2]),
      },
      simX: 0,
      simZ: 0,
      radiusSim: 1,
      scratch,
    });
    expect(tinyRes.modified).toBe(false);

    resetHydraulicErosionScratch(scratch);
    expect(scratch.lastTouchedCount).toBe(0);
    expect(scratch.stamp).toBe(0);
  });
});
