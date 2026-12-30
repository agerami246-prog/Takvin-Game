import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  createLivingTerrainGrid,
  recomputeTerrainSlopesAndSoil,
  setTerrainHeight,
} from '../livingTerrainGridEngine';
import {
  compressLivingTerrainGrid,
  decompressLivingTerrainGrid,
} from '../livingTerrainStorageEngine';
import {
  createLivingWaterFlowState,
  setLivingWaterDepth,
  setLivingWaterSource,
  stepLivingWaterFlow,
} from '../livingWaterFlowEngine';
import {
  createLivingSoilMoistureState,
  resetLivingSoilMoistureState,
  setLivingSoilMoisture,
  stepLivingSoilMoisture,
} from '../livingSoilMoistureEngine';
import {
  createLivingForestGroveState,
  resetLivingForestGroveState,
  stepLivingForestGrove,
} from '../livingForestGroveEngine';
import {
  createLivingBiomeFaunaState,
  disposeLivingBiomeFaunaResources,
  disposeLivingBiomeFaunaState,
  LIVING_FAUNA_ARCHETYPE,
  MAX_LIVING_BUTTERFLIES,
  MAX_LIVING_DRAGONFLIES,
  MAX_LIVING_FAUNA_COUNT,
  MAX_LIVING_SONGBIRDS,
  resetLivingBiomeFaunaState,
  sampleLivingBiomeFaunaSummary,
  stepLivingBiomeFauna,
  writeButterflyBodyMatrices,
  writeButterflyWingMatrices,
  writeDragonflyBodyMatrices,
  writeDragonflyWingMatrices,
  writeSongbirdBodyMatrices,
  writeSongbirdWingMatrices,
} from '../livingBiomeFaunaEngine';
import {
  createButterflyBodyGeometry,
  createButterflyWingGeometry,
  createDragonflyBodyGeometry,
  createDragonflyWingGeometry,
  createSongbirdBodyGeometry,
  createSongbirdWingGeometry,
} from '../../components/LivingBiomeFauna3D';

function buildLivingOasisWorld() {
  const grid = createLivingTerrainGrid({
    width: 16,
    height: 16,
    cellSize: 1.15,
    minHeight: 0,
    maxHeight: 12,
    initialHeight: 2.0,
  });

  // Raise highland plateau on the right and carve a shallow pool basin on the left
  for (let z = 0; z < 16; z += 1) {
    for (let x = 9; x < 16; x += 1) {
      setTerrainHeight(grid, x, z, 6.2);
    }
    for (let x = 1; x <= 4; x += 1) {
      if (z >= 5 && z <= 10) {
        setTerrainHeight(grid, x, z, 0.4);
      }
    }
  }
  recomputeTerrainSlopesAndSoil(grid);

  const flow = createLivingWaterFlowState(grid);
  setLivingWaterSource(flow, 9, 7, 0.5);
  for (let z = 5; z <= 10; z += 1) {
    for (let x = 1; x <= 4; x += 1) {
      setLivingWaterDepth(flow, x, z, 0.35);
    }
  }

  const moisture = createLivingSoilMoistureState(grid);
  for (let z = 2; z <= 13; z += 1) {
    for (let x = 5; x <= 14; x += 1) {
      setLivingSoilMoisture(moisture, x, z, 0.86);
    }
  }

  const forest = createLivingForestGroveState(grid);

  // Warm up water, shoreline flora, and forest groves
  for (let step = 0; step < 50; step += 1) {
    stepLivingWaterFlow(grid, flow, 0.08);
    stepLivingSoilMoisture(grid, flow, moisture, 0.08);
    stepLivingForestGrove(grid, flow, moisture, forest, 0.08, { siteDensity: 0.9 });
  }

  return { grid, flow, moisture, forest };
}

describe('livingBiomeFaunaEngine (Phase 23)', () => {
  it('initializes clean zeroed typed-array buffers and empty summary without NaN', () => {
    const grid = createLivingTerrainGrid({ width: 12, height: 12, cellSize: 1, initialHeight: 1 });
    const state = createLivingBiomeFaunaState(grid);

    expect(state.width).toBe(12);
    expect(state.height).toBe(12);
    expect(state.capacity).toBe(MAX_LIVING_FAUNA_COUNT);
    expect(state.maxButterflies).toBe(MAX_LIVING_BUTTERFLIES);
    expect(state.maxDragonflies).toBe(MAX_LIVING_DRAGONFLIES);
    expect(state.maxSongbirds).toBe(MAX_LIVING_SONGBIRDS);
    expect(state.emergence01.every((v) => v === 0)).toBe(true);
    expect(state.activeMask.every((v) => v === 0)).toBe(true);
    expect(state.activeCount).toBe(0);
    expect(state.tick).toBe(0);
    expect(sampleLivingBiomeFaunaSummary(state)).toEqual({
      activeCount: 0,
      butterflyCount: 0,
      dragonflyCount: 0,
      songbirdCount: 0,
      averageEmergence01: 0,
    });
  });

  it('deterministically spawns butterflies, dragonflies, and songbirds coupled to flora, water, and forest', () => {
    const { grid, flow, moisture, forest } = buildLivingOasisWorld();
    const stateA = createLivingBiomeFaunaState(grid);
    const stateB = createLivingBiomeFaunaState(grid);

    for (let step = 0; step < 45; step += 1) {
      expect(stepLivingBiomeFauna(grid, flow, moisture, forest, stateA, 0.06)).toBe(true);
      expect(stepLivingBiomeFauna(grid, flow, moisture, forest, stateB, 0.06)).toBe(true);
    }

    expect(stateA.butterflyCount).toBeGreaterThan(0);
    expect(stateA.dragonflyCount).toBeGreaterThan(0);
    expect(stateA.songbirdCount).toBeGreaterThan(0);
    expect(stateA.butterflyCount + stateA.dragonflyCount + stateA.songbirdCount).toBe(
      stateA.activeCount,
    );

    const summary = sampleLivingBiomeFaunaSummary(stateA);
    expect(summary.activeCount).toBe(stateA.activeCount);
    expect(summary.averageEmergence01).toBeGreaterThan(0.5);
    expect(summary.averageEmergence01).toBeLessThanOrEqual(1);

    // Bit-exact determinism verification
    expect(stateA.activeCount).toBe(stateB.activeCount);
    expect(stateA.butterflyCount).toBe(stateB.butterflyCount);
    expect(stateA.dragonflyCount).toBe(stateB.dragonflyCount);
    expect(stateA.songbirdCount).toBe(stateB.songbirdCount);
    for (let i = 0; i < stateA.capacity; i += 1) {
      expect(stateA.posX[i]).toBe(stateB.posX[i]);
      expect(stateA.posY[i]).toBe(stateB.posY[i]);
      expect(stateA.posZ[i]).toBe(stateB.posZ[i]);
      expect(stateA.emergence01[i]).toBe(stateB.emergence01[i]);
    }
  });

  it('keeps every active creature safely above local terrain elevation and water surface', () => {
    const { grid, flow, moisture, forest } = buildLivingOasisWorld();
    const state = createLivingBiomeFaunaState(grid);

    for (let step = 0; step < 60; step += 1) {
      stepLivingBiomeFauna(grid, flow, moisture, forest, state, 0.05);
    }

    const halfSpanX = (grid.width - 1) * grid.cellSize * 0.5;
    const halfSpanZ = (grid.height - 1) * grid.cellSize * 0.5;

    for (let i = 0; i < state.capacity; i += 1) {
      if (state.emergence01[i] <= 0.02) continue;
      const cx = Math.max(0, Math.min(grid.width - 1, Math.round((state.posX[i] + halfSpanX) / grid.cellSize)));
      const cz = Math.max(0, Math.min(grid.height - 1, Math.round((state.posZ[i] + halfSpanZ) / grid.cellSize)));
      const idx = cz * grid.width + cx;
      const surfaceY = grid.heights[idx] + Math.max(0, flow.waterDepth[idx]);

      expect(Number.isFinite(state.posX[i])).toBe(true);
      expect(Number.isFinite(state.posY[i])).toBe(true);
      expect(Number.isFinite(state.posZ[i])).toBe(true);
      expect(state.posY[i]).toBeGreaterThan(surfaceY + 0.15);
    }
  });

  it('gracefully retreats fauna back to zero when habitat dries up and clears', () => {
    const { grid, flow, moisture, forest } = buildLivingOasisWorld();
    const state = createLivingBiomeFaunaState(grid);

    for (let step = 0; step < 35; step += 1) {
      stepLivingBiomeFauna(grid, flow, moisture, forest, state, 0.06);
    }
    expect(state.activeCount).toBeGreaterThan(0);

    // Clear all water, flora, and forest habitats
    flow.waterDepth.fill(0);
    flow.waterfallCrownCount = 0;
    resetLivingSoilMoistureState(moisture);
    resetLivingForestGroveState(forest);

    for (let step = 0; step < 65; step += 1) {
      stepLivingBiomeFauna(grid, flow, moisture, forest, state, 0.08);
    }

    expect(state.activeCount).toBe(0);
    expect(state.butterflyCount).toBe(0);
    expect(state.dragonflyCount).toBe(0);
    expect(state.songbirdCount).toBe(0);
  });

  it('honors prefersReducedMotion by halting orbit/wing phase oscillation and preventing overshoot', () => {
    const { grid, flow, moisture, forest } = buildLivingOasisWorld();
    const state = createLivingBiomeFaunaState(grid);

    const initialOrbitPhase = new Float32Array(state.orbitPhase);
    const initialWingPhase = new Float32Array(state.wingPhase);

    for (let step = 0; step < 30; step += 1) {
      stepLivingBiomeFauna(grid, flow, moisture, forest, state, 0.05, {
        prefersReducedMotion: true,
      });
    }

    expect(state.activeCount).toBeGreaterThan(0);
    expect(state.elapsedSimTime).toBe(0);
    for (let i = 0; i < state.capacity; i += 1) {
      expect(state.orbitPhase[i]).toBe(initialOrbitPhase[i]);
      expect(state.wingPhase[i]).toBe(initialWingPhase[i]);
      expect(state.emergence01[i]).toBeLessThanOrEqual(1);
    }

    // Verify wing matrices remain stable across consecutive reduced-motion writes
    const leftA = new Float32Array(MAX_LIVING_BUTTERFLIES * 16);
    const leftB = new Float32Array(MAX_LIVING_BUTTERFLIES * 16);
    const countA = writeButterflyWingMatrices(state, -1, leftA, { prefersReducedMotion: true });
    state.wingPhase[0] += 1.25; // Even if phase were altered, reduced motion ignores flap oscillation
    const countB = writeButterflyWingMatrices(state, -1, leftB, { prefersReducedMotion: true });

    expect(countA).toBe(state.butterflyCount);
    expect(countB).toBe(countA);
    expect(Array.from(leftA)).toEqual(Array.from(leftB));
  });

  it('writes valid zero-allocation body and symmetrically articulated left/right wing matrices', () => {
    const { grid, flow, moisture, forest } = buildLivingOasisWorld();
    const state = createLivingBiomeFaunaState(grid);

    for (let step = 0; step < 40; step += 1) {
      stepLivingBiomeFauna(grid, flow, moisture, forest, state, 0.06);
    }

    const bfBody = new Float32Array(MAX_LIVING_BUTTERFLIES * 16);
    const bfLeft = new Float32Array(MAX_LIVING_BUTTERFLIES * 16);
    const bfRight = new Float32Array(MAX_LIVING_BUTTERFLIES * 16);

    const dfBody = new Float32Array(MAX_LIVING_DRAGONFLIES * 16);
    const dfLeft = new Float32Array(MAX_LIVING_DRAGONFLIES * 16);
    const dfRight = new Float32Array(MAX_LIVING_DRAGONFLIES * 16);

    const birdBody = new Float32Array(MAX_LIVING_SONGBIRDS * 16);
    const birdLeft = new Float32Array(MAX_LIVING_SONGBIRDS * 16);
    const birdRight = new Float32Array(MAX_LIVING_SONGBIRDS * 16);

    const bfBodyCount = writeButterflyBodyMatrices(state, bfBody);
    const bfLeftCount = writeButterflyWingMatrices(state, -1, bfLeft);
    const bfRightCount = writeButterflyWingMatrices(state, 1, bfRight);

    const dfBodyCount = writeDragonflyBodyMatrices(state, dfBody);
    const dfLeftCount = writeDragonflyWingMatrices(state, -1, dfLeft);
    const dfRightCount = writeDragonflyWingMatrices(state, 1, dfRight);

    const birdBodyCount = writeSongbirdBodyMatrices(state, birdBody);
    const birdLeftCount = writeSongbirdWingMatrices(state, -1, birdLeft);
    const birdRightCount = writeSongbirdWingMatrices(state, 1, birdRight);

    expect(bfBodyCount).toBe(state.butterflyCount);
    expect(bfLeftCount).toBe(bfBodyCount);
    expect(bfRightCount).toBe(bfBodyCount);

    expect(dfBodyCount).toBe(state.dragonflyCount);
    expect(dfLeftCount).toBe(dfBodyCount);
    expect(dfRightCount).toBe(dfBodyCount);

    expect(birdBodyCount).toBe(state.songbirdCount);
    expect(birdLeftCount).toBe(birdBodyCount);
    expect(birdRightCount).toBe(birdBodyCount);

    const verifyMatrices = (buf: Float32Array, count: number) => {
      for (let i = 0; i < count; i += 1) {
        const base = i * 16;
        for (let k = 0; k < 16; k += 1) {
          expect(Number.isFinite(buf[base + k])).toBe(true);
        }
        expect(buf[base + 3]).toBe(0);
        expect(buf[base + 7]).toBe(0);
        expect(buf[base + 11]).toBe(0);
        expect(buf[base + 15]).toBe(1);
      }
    };

    verifyMatrices(bfBody, bfBodyCount);
    verifyMatrices(bfLeft, bfLeftCount);
    verifyMatrices(bfRight, bfRightCount);
    verifyMatrices(dfBody, dfBodyCount);
    verifyMatrices(dfLeft, dfLeftCount);
    verifyMatrices(dfRight, dfRightCount);
    verifyMatrices(birdBody, birdBodyCount);
    verifyMatrices(birdLeft, birdLeftCount);
    verifyMatrices(birdRight, birdRightCount);

    // Every wing must share the exact translation (pivot) of its parent body
    for (let i = 0; i < bfBodyCount; i += 1) {
      const base = i * 16;
      expect(bfLeft[base + 12]).toBe(bfBody[base + 12]);
      expect(bfLeft[base + 13]).toBe(bfBody[base + 13]);
      expect(bfLeft[base + 14]).toBe(bfBody[base + 14]);
      expect(bfRight[base + 12]).toBe(bfBody[base + 12]);
      expect(bfRight[base + 13]).toBe(bfBody[base + 13]);
      expect(bfRight[base + 14]).toBe(bfBody[base + 14]);
    }
  });

  it('safely rejects non-finite deltas and mismatched grid dimensions', () => {
    const { grid, flow, moisture, forest } = buildLivingOasisWorld();
    const otherGrid = createLivingTerrainGrid({ width: 10, height: 10 });
    const state = createLivingBiomeFaunaState(grid);

    expect(stepLivingBiomeFauna(grid, flow, moisture, forest, state, Number.NaN)).toBe(false);
    expect(stepLivingBiomeFauna(grid, flow, moisture, forest, state, -0.2)).toBe(false);
    expect(stepLivingBiomeFauna(grid, flow, moisture, forest, state, 0)).toBe(false);
    expect(stepLivingBiomeFauna(grid, flow, moisture, forest, state, Number.POSITIVE_INFINITY)).toBe(
      false,
    );
    expect(stepLivingBiomeFauna(otherGrid, flow, moisture, forest, state, 0.1)).toBe(false);
    expect(state.tick).toBe(0);
    expect(sampleLivingBiomeFaunaSummary(null).activeCount).toBe(0);
  });

  it('builds valid multi-part low-poly procedural geometries and disposes all GPU resources cleanly', () => {
    const geometries = [
      createButterflyBodyGeometry(),
      createButterflyWingGeometry(-1),
      createButterflyWingGeometry(1),
      createDragonflyBodyGeometry(),
      createDragonflyWingGeometry(-1),
      createDragonflyWingGeometry(1),
      createSongbirdBodyGeometry(),
      createSongbirdWingGeometry(-1),
      createSongbirdWingGeometry(1),
    ];

    const materials = [
      new THREE.MeshStandardMaterial({ vertexColors: true }),
      new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    ];

    const disposeSpies = [
      ...geometries.map((g) => vi.spyOn(g, 'dispose')),
      ...materials.map((m) => vi.spyOn(m, 'dispose')),
    ];

    for (const geo of geometries) {
      const pos = geo.getAttribute('position');
      const norm = geo.getAttribute('normal');
      const col = geo.getAttribute('color');
      expect(pos).toBeDefined();
      expect(norm).toBeDefined();
      expect(col).toBeDefined();
      expect(pos.count).toBeGreaterThan(0);
      expect(pos.count % 3).toBe(0);
      for (let i = 0; i < pos.array.length; i += 1) {
        expect(Number.isFinite(pos.array[i])).toBe(true);
      }
    }

    disposeLivingBiomeFaunaResources(...geometries, ...materials, null, undefined);
    for (const spy of disposeSpies) {
      expect(spy).toHaveBeenCalledTimes(1);
    }

    const { grid, flow, moisture, forest } = buildLivingOasisWorld();
    const state = createLivingBiomeFaunaState(grid);
    for (let step = 0; step < 25; step += 1) {
      stepLivingBiomeFauna(grid, flow, moisture, forest, state, 0.06);
    }
    expect(state.activeCount).toBeGreaterThan(0);

    resetLivingBiomeFaunaState(state);
    expect(state.activeCount).toBe(0);
    expect(state.tick).toBe(0);
    expect(state.archetype[0]).toBe(LIVING_FAUNA_ARCHETYPE.BUTTERFLY);

    disposeLivingBiomeFaunaState(state);
    expect(state.emergence01.every((v) => v === 0)).toBe(true);
  });

  it('preserves schemaVersion: 2 terrain save compatibility alongside fauna simulation', () => {
    const { grid, flow, moisture, forest } = buildLivingOasisWorld();
    const state = createLivingBiomeFaunaState(grid);

    for (let step = 0; step < 30; step += 1) {
      stepLivingBiomeFauna(grid, flow, moisture, forest, state, 0.06);
    }

    const snapshot = compressLivingTerrainGrid(grid);
    expect(snapshot.schemaVersion).toBe(2);

    const restored = decompressLivingTerrainGrid(snapshot);
    expect(restored.ok).toBe(true);
    expect(restored.grid).not.toBeNull();
    expect(restored.grid?.width).toBe(grid.width);
    expect(restored.grid?.height).toBe(grid.height);
  });
});
