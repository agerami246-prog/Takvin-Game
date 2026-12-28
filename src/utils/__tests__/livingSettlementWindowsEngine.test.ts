import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createLivingTerrainGrid } from '../livingTerrainGridEngine';
import { createLivingWaterFlowState, stepLivingWaterFlow } from '../livingWaterFlowEngine';
import { createLivingAtmosphereState, disposeLivingAtmosphereState } from '../livingAtmosphereLightingEngine';
import {
  createLivingDayNightPaletteState,
  disposeLivingDayNightPaletteState,
  setDayNightStage,
} from '../livingDayNightPaletteEngine';
import {
  compressLivingTerrainGrid,
  decompressLivingTerrainGrid,
} from '../livingTerrainStorageEngine';
import {
  PREVIEW_FLORA_WATER_CLEARANCE,
  PREVIEW_LAKE_WATER_LEVEL,
  sculptCuratedPreviewTerrain,
} from '../terraformingPreviewZoning';
import {
  computeWindowTargetGlow01,
  createLivingSettlementWindowsState,
  createSettlementWindowsSnapshot,
  DEFAULT_SETTLEMENT_PLACEMENTS,
  disposeLivingSettlementWindowsResources,
  disposeLivingSettlementWindowsState,
  LIVING_SETTLEMENT_WINDOWS_SCHEMA_VERSION,
  MAX_SETTLEMENT_STRUCTURES,
  MAX_SETTLEMENT_WINDOWS,
  restoreSettlementWindowsSnapshot,
  sampleLivingSettlementWindowsSummary,
  setLivingSettlementWindowsEnabled,
  stepLivingSettlementWindows,
  triggerSettlementHearthWarmthBoost,
  writeSettlementCottageMatrices,
  writeSettlementHallMatrices,
  writeSettlementWindowGlowColors,
  writeSettlementWindowHaloMatrices,
  writeSettlementWindowPaneMatrices,
  applySnowToSettlementRoofs,
} from '../livingSettlementWindowsEngine';
import {
  createSettlementCottageGeometry,
  createSettlementHallGeometry,
  createSettlementWindowHaloGeometry,
  createSettlementWindowPaneGeometry,
} from '../../components/LivingSettlementWindows3D';

function createCuratedWorldForSettlement() {
  const grid = createLivingTerrainGrid({
    width: 24,
    height: 24,
    cellSize: 1.15,
    minHeight: 0,
    maxHeight: 12,
    initialHeight: 0,
  });
  const flow = createLivingWaterFlowState(grid);
  sculptCuratedPreviewTerrain(grid, flow);
  for (let i = 0; i < 8; i += 1) {
    stepLivingWaterFlow(grid, flow, 0.08);
  }
  const atmosphere = createLivingAtmosphereState(grid, 'amber_sunset');
  const dayNight = createLivingDayNightPaletteState('warm_day');
  return { grid, flow, atmosphere, dayNight };
}

describe('livingSettlementWindowsEngine (Phase 38)', () => {
  it('places halls and red-roofed cottages deterministically on dry gentle-slope curated terrain', () => {
    const worldA = createCuratedWorldForSettlement();
    const worldB = createCuratedWorldForSettlement();

    const stateA = createLivingSettlementWindowsState(worldA.grid, {
      flow: worldA.flow,
      waterLevel: PREVIEW_LAKE_WATER_LEVEL,
      minTerrainAboveWaterMargin: PREVIEW_FLORA_WATER_CLEARANCE,
      initialDuskGlow01: 0,
    });
    const stateB = createLivingSettlementWindowsState(worldB.grid, {
      flow: worldB.flow,
      waterLevel: PREVIEW_LAKE_WATER_LEVEL,
      minTerrainAboveWaterMargin: PREVIEW_FLORA_WATER_CLEARANCE,
      initialDuskGlow01: 0,
    });

    expect(stateA.activeBuildingCount).toBe(DEFAULT_SETTLEMENT_PLACEMENTS.length);
    expect(stateA.hallCount).toBe(2);
    expect(stateA.cottageCount).toBe(9);
    expect(stateA.activeWindowCount).toBe(2 * 6 + 9 * 4);
    expect(Array.from(stateA.buildingWorldX)).toEqual(Array.from(stateB.buildingWorldX));
    expect(Array.from(stateA.buildingWorldY)).toEqual(Array.from(stateB.buildingWorldY));
    expect(Array.from(stateA.windowDelay01)).toEqual(Array.from(stateB.windowDelay01));

    const minDryY = PREVIEW_LAKE_WATER_LEVEL + PREVIEW_FLORA_WATER_CLEARANCE;
    for (let i = 0; i < stateA.activeBuildingCount; i += 1) {
      const cx = stateA.buildingCellX[i];
      const cz = stateA.buildingCellZ[i];
      const idx = cz * worldA.grid.width + cx;
      expect(worldA.grid.heights[idx]).toBeGreaterThan(minDryY);
      expect(worldA.flow.waterDepth[idx]).toBeLessThanOrEqual(0.01);
      expect(Number.isFinite(stateA.buildingWorldX[i])).toBe(true);
      expect(Number.isFinite(stateA.buildingWorldY[i])).toBe(true);
      expect(Number.isFinite(stateA.buildingWorldZ[i])).toBe(true);
    }

    disposeLivingSettlementWindowsState(stateA);
    disposeLivingSettlementWindowsState(stateB);
    disposeLivingDayNightPaletteState(worldA.dayNight);
    disposeLivingDayNightPaletteState(worldB.dayNight);
    disposeLivingAtmosphereState(worldA.atmosphere);
    disposeLivingAtmosphereState(worldB.atmosphere);
  });

  it('lights windows gradually with staggered random delays from day to sunset and full warm orange glow at night', () => {
    const { grid, flow, atmosphere, dayNight } = createCuratedWorldForSettlement();
    const state = createLivingSettlementWindowsState(grid, {
      flow,
      waterLevel: PREVIEW_LAKE_WATER_LEVEL,
      minTerrainAboveWaterMargin: PREVIEW_FLORA_WATER_CLEARANCE,
      initialDuskGlow01: 0,
    });

    const colorBuf = new Float32Array(MAX_SETTLEMENT_WINDOWS * 3);
    const haloBuf = new Float32Array(MAX_SETTLEMENT_WINDOWS * 16);

    // 1. Midday: 0 lit windows, cool daytime slate window panes, 0 halos
    setDayNightStage(dayNight, 'warm_day', { immediate: true });
    stepLivingSettlementWindows(grid, state, 0.1, { dayNight, atmosphere, immediate: true });
    expect(state.litWindowCount).toBe(0);
    expect(state.averageWindowGlow01).toBe(0);

    const dayWritten = writeSettlementWindowGlowColors(state, colorBuf);
    expect(dayWritten).toBe(state.activeWindowCount);
    // Cool slate daytime glass (B > G > R)
    expect(colorBuf[2]).toBeGreaterThan(colorBuf[0]);
    expect(writeSettlementWindowHaloMatrices(state, haloBuf)).toBe(0);

    // 2. Sunset (17:45): staggered spread where low-delay rooms brighten ahead of late-delay rooms
    setDayNightStage(dayNight, 'pink_orange_sunset', { immediate: true });
    // Advance gradually (~0.45s) to verify staggered response without snapping
    for (let s = 0; s < 5; s += 1) {
      stepLivingSettlementWindows(grid, state, 0.1, { dayNight, atmosphere });
    }
    let minSunsetGlow = 1;
    let maxSunsetGlow = 0;
    let earlyDelayIdx = 0;
    let lateDelayIdx = 0;
    for (let w = 0; w < state.activeWindowCount; w += 1) {
      const g = state.windowGlow01[w];
      if (g < minSunsetGlow) minSunsetGlow = g;
      if (g > maxSunsetGlow) maxSunsetGlow = g;
      if (state.windowDelay01[w] < state.windowDelay01[earlyDelayIdx]) earlyDelayIdx = w;
      if (state.windowDelay01[w] > state.windowDelay01[lateDelayIdx]) lateDelayIdx = w;
    }
    expect(maxSunsetGlow - minSunsetGlow).toBeGreaterThan(0.15);
    expect(
      computeWindowTargetGlow01(dayNight.palette.windowWarmGlow01, state.windowDelay01[earlyDelayIdx]),
    ).toBeGreaterThan(
      computeWindowTargetGlow01(dayNight.palette.windowWarmGlow01, state.windowDelay01[lateDelayIdx]),
    );

    // 3. Deep night: every window glows warm orange/amber with active soft halos
    setDayNightStage(dayNight, 'deep_night', { immediate: true });
    for (let s = 0; s < 40; s += 1) {
      stepLivingSettlementWindows(grid, state, 0.1, { dayNight, atmosphere });
    }
    expect(state.litWindowCount).toBe(state.activeWindowCount);
    expect(state.brightWindowCount).toBe(state.activeWindowCount);
    expect(state.averageWindowGlow01).toBeGreaterThan(0.95);

    writeSettlementWindowGlowColors(state, colorBuf);
    for (let w = 0; w < state.activeWindowCount; w += 1) {
      const r = colorBuf[w * 3];
      const g = colorBuf[w * 3 + 1];
      const b = colorBuf[w * 3 + 2];
      expect(Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)).toBe(true);
      // Warm orange/amber glow: R > G > B
      expect(r).toBeGreaterThan(1.0);
      expect(r).toBeGreaterThan(g);
      expect(g).toBeGreaterThan(b);
    }

    const nightHalos = writeSettlementWindowHaloMatrices(state, haloBuf);
    expect(nightHalos).toBe(state.activeWindowCount);
    for (let i = 0; i < nightHalos * 16; i += 1) {
      expect(Number.isFinite(haloBuf[i])).toBe(true);
    }

    disposeLivingSettlementWindowsState(state);
    disposeLivingDayNightPaletteState(dayNight);
    disposeLivingAtmosphereState(atmosphere);
  });

  it('respects prefersReducedMotion by snapping cleanly with zero hearth flicker', () => {
    const { grid, flow, atmosphere, dayNight } = createCuratedWorldForSettlement();
    const state = createLivingSettlementWindowsState(grid, {
      flow,
      waterLevel: PREVIEW_LAKE_WATER_LEVEL,
      minTerrainAboveWaterMargin: PREVIEW_FLORA_WATER_CLEARANCE,
      initialDuskGlow01: 0,
    });

    setDayNightStage(dayNight, 'deep_night', { immediate: true });
    // Single small step with prefersReducedMotion immediately reaches full target without lag
    stepLivingSettlementWindows(grid, state, 0.016, {
      dayNight,
      atmosphere,
      prefersReducedMotion: true,
    });
    expect(state.averageWindowGlow01).toBeCloseTo(1.0, 5);

    const colorsA = new Float32Array(MAX_SETTLEMENT_WINDOWS * 3);
    const colorsB = new Float32Array(MAX_SETTLEMENT_WINDOWS * 3);
    writeSettlementWindowGlowColors(state, colorsA, { prefersReducedMotion: true });
    stepLivingSettlementWindows(grid, state, 0.25, {
      dayNight,
      atmosphere,
      prefersReducedMotion: true,
    });
    writeSettlementWindowGlowColors(state, colorsB, { prefersReducedMotion: true });

    expect(Array.from(colorsA)).toEqual(Array.from(colorsB));

    disposeLivingSettlementWindowsState(state);
    disposeLivingDayNightPaletteState(dayNight);
    disposeLivingAtmosphereState(atmosphere);
  });

  it('writes valid cottage/hall/pane matrices, guards undersized/disabled buffers, and rejects non-finite deltas', () => {
    const { grid, flow } = createCuratedWorldForSettlement();
    const state = createLivingSettlementWindowsState(grid, {
      flow,
      waterLevel: PREVIEW_LAKE_WATER_LEVEL,
      minTerrainAboveWaterMargin: PREVIEW_FLORA_WATER_CLEARANCE,
      initialDuskGlow01: 0.75,
    });

    const cottageBuf = new Float32Array(MAX_SETTLEMENT_STRUCTURES * 16);
    const hallBuf = new Float32Array(MAX_SETTLEMENT_STRUCTURES * 16);
    const paneBuf = new Float32Array(MAX_SETTLEMENT_WINDOWS * 16);

    expect(writeSettlementCottageMatrices(state, cottageBuf)).toBe(9);
    expect(writeSettlementHallMatrices(state, hallBuf)).toBe(2);
    expect(writeSettlementWindowPaneMatrices(state, paneBuf)).toBe(state.activeWindowCount);

    for (let i = 0; i < 9 * 16; i += 1) expect(Number.isFinite(cottageBuf[i])).toBe(true);
    for (let i = 0; i < 2 * 16; i += 1) expect(Number.isFinite(hallBuf[i])).toBe(true);
    for (let i = 0; i < state.activeWindowCount * 16; i += 1) {
      expect(Number.isFinite(paneBuf[i])).toBe(true);
    }

    // Undersized buffers safely emit 0 without throwing
    expect(writeSettlementCottageMatrices(state, new Float32Array(4))).toBe(0);
    expect(writeSettlementHallMatrices(state, new Float32Array(8))).toBe(0);
    expect(writeSettlementWindowPaneMatrices(state, new Float32Array(2))).toBe(0);
    expect(writeSettlementWindowGlowColors(state, new Float32Array(2))).toBe(0);
    expect(writeSettlementWindowHaloMatrices(state, new Float32Array(4))).toBe(0);

    // Non-finite / negative delta guards
    expect(stepLivingSettlementWindows(grid, state, Number.NaN)).toBe(false);
    expect(stepLivingSettlementWindows(grid, state, -0.5)).toBe(false);
    expect(computeWindowTargetGlow01(Number.NaN, Number.POSITIVE_INFINITY)).toBe(0);
    expect(sampleLivingSettlementWindowsSummary(null).enabled).toBe(false);

    // Warm boost & disable toggle behavior
    triggerSettlementHearthWarmthBoost(state, Number.NaN);
    expect(state.manualWarmBoost01).toBe(0);
    expect(triggerSettlementHearthWarmthBoost(state, 0.9)).toBeCloseTo(0.9, 5);
    expect(setLivingSettlementWindowsEnabled(state, false)).toBe(false);
    expect(writeSettlementCottageMatrices(state, cottageBuf)).toBe(0);
    expect(writeSettlementHallMatrices(state, hallBuf)).toBe(0);
    expect(writeSettlementWindowPaneMatrices(state, paneBuf)).toBe(0);
    expect(writeSettlementWindowHaloMatrices(state, paneBuf)).toBe(0);

    disposeLivingSettlementWindowsState(state);
  });

  it('preserves schemaVersion: 2 snapshot round-trip and terrain persistence compatibility', () => {
    const { grid, flow } = createCuratedWorldForSettlement();
    const state = createLivingSettlementWindowsState(grid, {
      flow,
      waterLevel: PREVIEW_LAKE_WATER_LEVEL,
      minTerrainAboveWaterMargin: PREVIEW_FLORA_WATER_CLEARANCE,
      initialDuskGlow01: 0.64,
    });

    setLivingSettlementWindowsEnabled(state, true);
    triggerSettlementHearthWarmthBoost(state, 0.72);
    const snapshot = createSettlementWindowsSnapshot(state);
    expect(snapshot.schemaVersion).toBe(LIVING_SETTLEMENT_WINDOWS_SCHEMA_VERSION);
    expect(snapshot.schemaVersion).toBe(2);

    const restoredState = createLivingSettlementWindowsState(grid, {
      flow,
      waterLevel: PREVIEW_LAKE_WATER_LEVEL,
      minTerrainAboveWaterMargin: PREVIEW_FLORA_WATER_CLEARANCE,
      initialDuskGlow01: 0,
    });
    expect(restoreSettlementWindowsSnapshot(restoredState, snapshot, true)).toBe(true);
    expect(restoredState.enabled).toBe(true);
    expect(restoredState.manualWarmBoost01).toBeCloseTo(0.72, 4);
    expect(restoredState.litWindowCount).toBe(restoredState.activeWindowCount);

    // Corrupted / null snapshot guard
    expect(restoreSettlementWindowsSnapshot(restoredState, null)).toBe(false);

    // Terrain storage schemaVersion: 2 round-trip stays untouched
    const compressedTerrain = compressLivingTerrainGrid(grid);
    expect(compressedTerrain.schemaVersion).toBe(2);
    const decompressed = decompressLivingTerrainGrid(compressedTerrain);
    expect(decompressed.ok).toBe(true);

    disposeLivingSettlementWindowsState(state);
    disposeLivingSettlementWindowsState(restoredState);
  });

  it('builds finite Three.js cottage/hall/pane/halo geometries and calls dispose() cleanly', () => {
    const cottageGeo = createSettlementCottageGeometry();
    const hallGeo = createSettlementHallGeometry();
    const paneGeo = createSettlementWindowPaneGeometry();
    const haloGeo = createSettlementWindowHaloGeometry();
    const mat = new THREE.MeshStandardMaterial();

    for (const geo of [cottageGeo, hallGeo, paneGeo, haloGeo]) {
      const pos = geo.getAttribute('position');
      const col = geo.getAttribute('color');
      expect(pos).toBeDefined();
      expect(col).toBeDefined();
      expect(pos.count).toBeGreaterThan(0);
      expect((pos.array as Float32Array).every(Number.isFinite)).toBe(true);
      expect((col.array as Float32Array).every(Number.isFinite)).toBe(true);
    }

    const spies = [cottageGeo, hallGeo, paneGeo, haloGeo, mat].map((res) =>
      vi.spyOn(res, 'dispose'),
    );
    disposeLivingSettlementWindowsResources(cottageGeo, hallGeo, paneGeo, haloGeo, mat, null);
    for (const spy of spies) {
      expect(spy).toHaveBeenCalledTimes(1);
    }
  });

  it('applies white snow tint to settlement roofs under winter/snowy night conditions while preserving window glow contrast (Phase 40)', () => {
    const cottageGeo = createSettlementCottageGeometry();
    const hallGeo = createSettlementHallGeometry();
    const tintedCount = applySnowToSettlementRoofs(cottageGeo, hallGeo, 0.95);
    expect(tintedCount).toBeGreaterThan(0);

    const roofCol = cottageGeo.getAttribute('color') as THREE.BufferAttribute;
    const pos = cottageGeo.getAttribute('position') as THREE.BufferAttribute;
    let foundWhiteRoofVertex = false;
    for (let i = 0; i < pos.count; i += 1) {
      if (pos.getY(i) > 0.44) {
        const r = roofCol.getX(i);
        const g = roofCol.getY(i);
        const b = roofCol.getZ(i);
        if (r > 0.7 && g > 0.7 && b > 0.7) {
          foundWhiteRoofVertex = true;
          break;
        }
      }
    }
    expect(foundWhiteRoofVertex).toBe(true);
  });
});
