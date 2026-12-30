import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createLivingTerrainGrid } from '../livingTerrainGridEngine';
import { gridToWorldCoords } from '../livingTerrainMeshEngine';
import { createLivingWaterFlowState, stepLivingWaterFlow } from '../livingWaterFlowEngine';
import { createLivingSoilMoistureState, stepLivingSoilMoisture } from '../livingSoilMoistureEngine';
import {
  createLivingAtmosphereState,
  disposeLivingAtmosphereState,
} from '../livingAtmosphereLightingEngine';
import {
  applyDayNightPaletteToAtmosphere,
  createLivingDayNightPaletteState,
  disposeLivingDayNightPaletteState,
  setDayNightStage,
  stepLivingDayNightPalette,
} from '../livingDayNightPaletteEngine';
import { createLivingSpringPlacementState, plantLivingSpring } from '../livingSpringPlacementEngine';
import {
  createLivingSettlementWindowsState,
  disposeLivingSettlementWindowsState,
  stepLivingSettlementWindows,
} from '../livingSettlementWindowsEngine';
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
  applyValleyMistPreset,
  createLivingValleyMistAndGlowState,
  createValleyMistAndGlowSnapshot,
  disposeLivingValleyMistAndGlowResources,
  disposeLivingValleyMistAndGlowState,
  GLOW_HALO_KIND_HEARTH,
  GLOW_HALO_KIND_SPRING,
  GLOW_HALO_KIND_WATERFALL,
  LIVING_VALLEY_MIST_GLOW_SCHEMA_VERSION,
  MAX_SELECTIVE_GLOW_HALOS,
  MAX_VALLEY_MIST_BANKS,
  resetLivingValleyMistAndGlowState,
  restoreValleyMistAndGlowSnapshot,
  sampleLivingValleyMistAndGlowSummary,
  sanitizeValleyMistPresetId,
  setSelectiveGlowEnabled,
  setSelectiveGlowIntensity01,
  setValleyMistDensity01,
  setValleyMistEnabled,
  stepLivingValleyMistAndGlow,
  VALLEY_MIST_PRESETS,
  writeSelectiveGlowSpriteData,
  writeValleyMistSpriteData,
} from '../livingValleyMistAndGlowEngine';
import {
  createSelectiveGlowHaloTexture,
  createValleyMistSpriteTexture,
} from '../../components/LivingValleyMistAndGlow3D';

function createCuratedMistWorld() {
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
  const moisture = createLivingSoilMoistureState(grid);
  const placementState = createLivingSpringPlacementState(grid);
  const springCoords = gridToWorldCoords(grid, 11, 10);
  plantLivingSpring(grid, flow, placementState, springCoords.worldX, springCoords.worldZ, {
    waterRate: 0.38,
    minimumElevation: 1,
    minimumRise: 0.05,
  });

  for (let i = 0; i < 8; i += 1) {
    stepLivingWaterFlow(grid, flow, 0.08);
  }
  for (let i = 0; i < 2; i += 1) {
    stepLivingSoilMoisture(grid, flow, moisture, 0.2, {
      waterLevel: PREVIEW_LAKE_WATER_LEVEL,
      minTerrainAboveWaterMargin: PREVIEW_FLORA_WATER_CLEARANCE,
    });
  }

  const atmosphere = createLivingAtmosphereState(grid, 'amber_sunset');
  const dayNight = createLivingDayNightPaletteState('pink_orange_sunset');
  applyDayNightPaletteToAtmosphere(atmosphere, dayNight.palette, 1);

  const settlementWindows = createLivingSettlementWindowsState(grid, {
    enabled: true,
    flow,
    waterLevel: PREVIEW_LAKE_WATER_LEVEL,
    minTerrainAboveWaterMargin: PREVIEW_FLORA_WATER_CLEARANCE,
    initialDuskGlow01: dayNight.palette.windowWarmGlow01,
  });

  return {
    grid,
    flow,
    moisture,
    atmosphere,
    dayNight,
    placementState,
    settlementWindows,
  };
}

describe('livingValleyMistAndGlowEngine (Phase 42)', () => {
  it('places valley mist banks deterministically in low basins and plunge hollows', () => {
    const worldA = createCuratedMistWorld();
    const worldB = createCuratedMistWorld();

    const stateA = createLivingValleyMistAndGlowState(worldA.grid, {
      flow: worldA.flow,
      moisture: worldA.moisture,
      atmosphere: worldA.atmosphere,
      dayNight: worldA.dayNight,
      settlementWindows: worldA.settlementWindows,
      placementState: worldA.placementState,
      waterLevel: PREVIEW_LAKE_WATER_LEVEL,
    });
    const stateB = createLivingValleyMistAndGlowState(worldB.grid, {
      flow: worldB.flow,
      moisture: worldB.moisture,
      atmosphere: worldB.atmosphere,
      dayNight: worldB.dayNight,
      settlementWindows: worldB.settlementWindows,
      placementState: worldB.placementState,
      waterLevel: PREVIEW_LAKE_WATER_LEVEL,
    });

    expect(stateA.activeMistBankCount).toBeGreaterThan(6);
    expect(stateA.activeMistBankCount).toBeLessThanOrEqual(MAX_VALLEY_MIST_BANKS);
    expect(Array.from(stateA.mistCellX)).toEqual(Array.from(stateB.mistCellX));
    expect(Array.from(stateA.mistCellZ)).toEqual(Array.from(stateB.mistCellZ));
    expect(Array.from(stateA.mistBaseY)).toEqual(Array.from(stateB.mistBaseY));

    // Average mist bank elevation must stay in the low/mid valleys, well below high peaks (~9.6)
    let sumElev = 0;
    for (let i = 0; i < stateA.activeMistBankCount; i += 1) {
      const idx = stateA.mistCellZ[i] * worldA.grid.width + stateA.mistCellX[i];
      sumElev += worldA.grid.heights[idx];
      expect(Number.isFinite(stateA.mistComputedOpacity[i])).toBe(true);
      expect(stateA.mistComputedOpacity[i]).toBeGreaterThan(0);
    }
    const meanMistElev = sumElev / stateA.activeMistBankCount;
    expect(meanMistElev).toBeLessThan(3.5);

    disposeLivingValleyMistAndGlowState(stateA);
    disposeLivingValleyMistAndGlowState(stateB);
    disposeLivingSettlementWindowsState(worldA.settlementWindows);
    disposeLivingSettlementWindowsState(worldB.settlementWindows);
    disposeLivingDayNightPaletteState(worldA.dayNight);
    disposeLivingDayNightPaletteState(worldB.dayNight);
    disposeLivingAtmosphereState(worldA.atmosphere);
    disposeLivingAtmosphereState(worldB.atmosphere);
  });

  it('calibrates horizon-matched linear fog across 24h stages and restores base fog when mist is off', () => {
    const world = createCuratedMistWorld();
    const state = createLivingValleyMistAndGlowState(world.grid, {
      flow: world.flow,
      moisture: world.moisture,
      atmosphere: world.atmosphere,
      dayNight: world.dayNight,
      settlementWindows: world.settlementWindows,
      placementState: world.placementState,
    });

    // Warm day -> mist hue tracks cool sunlit horizon
    setDayNightStage(world.dayNight, 'warm_day', { immediate: true });
    stepLivingDayNightPalette(world.grid, world.dayNight, 0.05, { atmosphere: world.atmosphere });
    stepLivingValleyMistAndGlow(world.grid, state, 0.05, {
      flow: world.flow,
      moisture: world.moisture,
      atmosphere: world.atmosphere,
      dayNight: world.dayNight,
      settlementWindows: world.settlementWindows,
      placementState: world.placementState,
      applyToAtmosphereFog: true,
    });

    const dayMistR = state.horizonMistRgb[0];
    const dayMistB = state.horizonMistRgb[2];
    expect(state.calibratedFogFar).toBeGreaterThanOrEqual(state.calibratedFogNear + 12);
    expect(state.calibratedFogNear).toBeLessThan(state.baseFogNear);

    // Pink-orange sunset -> horizon mist warms toward sunset fog
    setDayNightStage(world.dayNight, 'pink_orange_sunset', { immediate: true });
    stepLivingDayNightPalette(world.grid, world.dayNight, 0.05, { atmosphere: world.atmosphere });
    stepLivingValleyMistAndGlow(world.grid, state, 0.05, {
      flow: world.flow,
      moisture: world.moisture,
      atmosphere: world.atmosphere,
      dayNight: world.dayNight,
      settlementWindows: world.settlementWindows,
      placementState: world.placementState,
      applyToAtmosphereFog: true,
    });

    expect(state.horizonMistRgb[0]).toBeGreaterThan(dayMistR);
    expect(state.horizonMistRgb[0]).toBeGreaterThan(state.horizonMistRgb[1]);

    // Deep night -> horizon mist shifts to deep indigo-blue
    setDayNightStage(world.dayNight, 'deep_night', { immediate: true });
    stepLivingDayNightPalette(world.grid, world.dayNight, 0.05, { atmosphere: world.atmosphere });
    stepLivingValleyMistAndGlow(world.grid, state, 0.05, {
      flow: world.flow,
      moisture: world.moisture,
      atmosphere: world.atmosphere,
      dayNight: world.dayNight,
      settlementWindows: world.settlementWindows,
      placementState: world.placementState,
      applyToAtmosphereFog: true,
    });
    expect(state.horizonMistRgb[2]).toBeGreaterThan(state.horizonMistRgb[0]);
    expect(state.horizonMistRgb[2]).toBeLessThan(dayMistB + 0.12);

    // Disabling valley mist cleanly restores base linear fog bounds
    setValleyMistEnabled(state, false);
    stepLivingValleyMistAndGlow(world.grid, state, 0.05, {
      atmosphere: world.atmosphere,
      dayNight: world.dayNight,
      applyToAtmosphereFog: true,
    });
    expect(state.calibratedFogNear).toBeCloseTo(state.baseFogNear, 4);
    expect(state.calibratedFogFar).toBeCloseTo(state.baseFogFar, 4);

    disposeLivingValleyMistAndGlowState(state);
    disposeLivingSettlementWindowsState(world.settlementWindows);
    disposeLivingDayNightPaletteState(world.dayNight);
    disposeLivingAtmosphereState(world.atmosphere);
  });

  it('emits selective Sprite glow halos for springs, waterfall plunges, and lit night hearths', () => {
    const world = createCuratedMistWorld();
    const state = createLivingValleyMistAndGlowState(world.grid, {
      flow: world.flow,
      moisture: world.moisture,
      atmosphere: world.atmosphere,
      dayNight: world.dayNight,
      settlementWindows: world.settlementWindows,
      placementState: world.placementState,
    });

    // Midday: springs and waterfalls glow subtly, hearths are off
    setDayNightStage(world.dayNight, 'warm_day', { immediate: true });
    stepLivingDayNightPalette(world.grid, world.dayNight, 0.05, { atmosphere: world.atmosphere });
    stepLivingSettlementWindows(world.grid, world.settlementWindows, 0.05, {
      dayNight: world.dayNight,
      atmosphere: world.atmosphere,
      immediate: true,
    });
    stepLivingValleyMistAndGlow(world.grid, state, 0.05, {
      flow: world.flow,
      moisture: world.moisture,
      atmosphere: world.atmosphere,
      dayNight: world.dayNight,
      settlementWindows: world.settlementWindows,
      placementState: world.placementState,
    });

    expect(state.springHaloCount).toBe(1);
    expect(state.waterfallHaloCount).toBeGreaterThan(0);
    expect(state.hearthHaloCount).toBe(0);

    // Deep night: settlement windows ignite -> warm amber hearth halos join the pool
    setDayNightStage(world.dayNight, 'deep_night', { immediate: true });
    stepLivingDayNightPalette(world.grid, world.dayNight, 0.05, { atmosphere: world.atmosphere });
    stepLivingSettlementWindows(world.grid, world.settlementWindows, 0.05, {
      dayNight: world.dayNight,
      atmosphere: world.atmosphere,
      immediate: true,
    });
    stepLivingValleyMistAndGlow(world.grid, state, 0.05, {
      flow: world.flow,
      moisture: world.moisture,
      atmosphere: world.atmosphere,
      dayNight: world.dayNight,
      settlementWindows: world.settlementWindows,
      placementState: world.placementState,
    });

    expect(state.hearthHaloCount).toBe(world.settlementWindows.activeBuildingCount);
    expect(state.activeGlowHaloCount).toBeLessThanOrEqual(MAX_SELECTIVE_GLOW_HALOS);

    let sawSpring = false;
    let sawWaterfall = false;
    let sawHearth = false;
    for (let i = 0; i < state.activeGlowHaloCount; i += 1) {
      if (state.haloKind[i] === GLOW_HALO_KIND_SPRING) {
        sawSpring = true;
        expect(state.haloComputedRgb[i * 3 + 1]).toBeGreaterThan(state.haloComputedRgb[i * 3]);
      } else if (state.haloKind[i] === GLOW_HALO_KIND_WATERFALL) {
        sawWaterfall = true;
      } else if (state.haloKind[i] === GLOW_HALO_KIND_HEARTH) {
        sawHearth = true;
        expect(state.haloComputedRgb[i * 3]).toBeGreaterThan(state.haloComputedRgb[i * 3 + 2]);
      }
      expect(state.haloComputedOpacity[i]).toBeGreaterThan(0);
    }
    expect(sawSpring && sawWaterfall && sawHearth).toBe(true);

    disposeLivingValleyMistAndGlowState(state);
    disposeLivingSettlementWindowsState(world.settlementWindows);
    disposeLivingDayNightPaletteState(world.dayNight);
    disposeLivingAtmosphereState(world.atmosphere);
  });

  it('honors prefersReducedMotion and writes zero-allocation mist/glow buffers safely', () => {
    const world = createCuratedMistWorld();
    const state = createLivingValleyMistAndGlowState(world.grid, {
      flow: world.flow,
      moisture: world.moisture,
      atmosphere: world.atmosphere,
      dayNight: world.dayNight,
      settlementWindows: world.settlementWindows,
      placementState: world.placementState,
    });

    const mistBufA = new Float32Array(MAX_VALLEY_MIST_BANKS * 7);
    const mistColA = new Float32Array(MAX_VALLEY_MIST_BANKS * 3);
    const mistBufB = new Float32Array(MAX_VALLEY_MIST_BANKS * 7);
    const glowBufA = new Float32Array(MAX_SELECTIVE_GLOW_HALOS * 5);
    const glowColA = new Float32Array(MAX_SELECTIVE_GLOW_HALOS * 3);
    const glowBufB = new Float32Array(MAX_SELECTIVE_GLOW_HALOS * 5);

    stepLivingValleyMistAndGlow(world.grid, state, 0.2, {
      flow: world.flow,
      moisture: world.moisture,
      atmosphere: world.atmosphere,
      dayNight: world.dayNight,
      settlementWindows: world.settlementWindows,
      placementState: world.placementState,
      prefersReducedMotion: true,
    });
    const mCountA = writeValleyMistSpriteData(state, mistBufA, mistColA);
    const gCountA = writeSelectiveGlowSpriteData(state, glowBufA, glowColA);

    stepLivingValleyMistAndGlow(world.grid, state, 0.25, {
      flow: world.flow,
      moisture: world.moisture,
      atmosphere: world.atmosphere,
      dayNight: world.dayNight,
      settlementWindows: world.settlementWindows,
      placementState: world.placementState,
      prefersReducedMotion: true,
    });
    const mCountB = writeValleyMistSpriteData(state, mistBufB);
    const gCountB = writeSelectiveGlowSpriteData(state, glowBufB);

    expect(mCountA).toBeGreaterThan(0);
    expect(gCountA).toBeGreaterThan(0);
    expect(mCountA).toBe(mCountB);
    expect(gCountA).toBe(gCountB);
    expect(Array.from(mistBufA)).toEqual(Array.from(mistBufB));
    expect(Array.from(glowBufA)).toEqual(Array.from(glowBufB));

    // Undersized / disabled buffer guards
    expect(writeValleyMistSpriteData(state, new Float32Array(3))).toBe(0);
    expect(writeSelectiveGlowSpriteData(state, new Float32Array(2))).toBe(0);
    setSelectiveGlowEnabled(state, false);
    expect(writeSelectiveGlowSpriteData(state, glowBufA)).toBe(0);

    // Non-finite / negative input guards
    expect(stepLivingValleyMistAndGlow(world.grid, state, Number.NaN)).toBe(false);
    expect(stepLivingValleyMistAndGlow(world.grid, state, -0.1)).toBe(false);
    expect(stepLivingValleyMistAndGlow(world.grid, state, Number.POSITIVE_INFINITY)).toBe(false);
    const prevDensity = state.mistDensity01;
    setValleyMistDensity01(state, Number.NaN);
    expect(state.mistDensity01).toBe(prevDensity);
    setValleyMistDensity01(state, 5);
    expect(state.mistDensity01).toBe(1);
    setSelectiveGlowIntensity01(state, -4);
    expect(state.selectiveGlowIntensity01).toBe(0);
    expect(sanitizeValleyMistPresetId(' DAWN_VEIL ')).toBe('dawn_veil');
    expect(sanitizeValleyMistPresetId('unknown_preset')).toBe('gentle_valley');
    expect(sampleLivingValleyMistAndGlowSummary(null).enabled).toBe(false);

    disposeLivingValleyMistAndGlowState(state);
    disposeLivingSettlementWindowsState(world.settlementWindows);
    disposeLivingDayNightPaletteState(world.dayNight);
    disposeLivingAtmosphereState(world.atmosphere);
  });

  it('preserves schemaVersion: 2 snapshots and creates/disposes Sprite DataTextures cleanly', () => {
    const world = createCuratedMistWorld();
    const state = createLivingValleyMistAndGlowState(world.grid, {
      flow: world.flow,
      moisture: world.moisture,
      atmosphere: world.atmosphere,
      dayNight: world.dayNight,
      settlementWindows: world.settlementWindows,
      placementState: world.placementState,
    });

    applyValleyMistPreset(state, 'dawn_veil');
    expect(state.mistDensity01).toBeCloseTo(VALLEY_MIST_PRESETS.dawn_veil.mistDensity01, 5);

    const snapshot = createValleyMistAndGlowSnapshot(state);
    expect(snapshot.schemaVersion).toBe(LIVING_VALLEY_MIST_GLOW_SCHEMA_VERSION);
    expect(snapshot.schemaVersion).toBe(2);

    const restored = createLivingValleyMistAndGlowState(world.grid);
    expect(restoreValleyMistAndGlowSnapshot(restored, snapshot)).toBe(true);
    expect(restored.presetId).toBe('dawn_veil');
    expect(restored.mistDensity01).toBeCloseTo(VALLEY_MIST_PRESETS.dawn_veil.mistDensity01, 5);
    expect(restoreValleyMistAndGlowSnapshot(restored, { schemaVersion: 1 })).toBe(false);
    expect(restoreValleyMistAndGlowSnapshot(restored, null)).toBe(false);

    // Terrain schemaVersion: 2 storage remains intact
    const compressed = compressLivingTerrainGrid(world.grid);
    expect(compressed.schemaVersion).toBe(2);
    expect(decompressLivingTerrainGrid(compressed).ok).toBe(true);

    // Reset works deterministically
    resetLivingValleyMistAndGlowState(world.grid, restored, {
      presetId: 'nocturne_bloom',
      flow: world.flow,
      moisture: world.moisture,
    });
    expect(restored.presetId).toBe('nocturne_bloom');
    expect(restored.tick).toBe(0);

    // Procedural DataTextures & SpriteMaterials dispose deterministically
    const mistTex = createValleyMistSpriteTexture(64);
    const glowTex = createSelectiveGlowHaloTexture(64);
    expect(mistTex.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(glowTex.colorSpace).toBe(THREE.SRGBColorSpace);
    expect(mistTex.image.width).toBe(64);
    expect(glowTex.image.height).toBe(64);

    const mistMat = new THREE.SpriteMaterial({ map: mistTex, transparent: true });
    const glowMat = new THREE.SpriteMaterial({ map: glowTex, transparent: true });

    const spies = [mistTex, glowTex, mistMat, glowMat].map((res) => vi.spyOn(res, 'dispose'));
    disposeLivingValleyMistAndGlowResources(mistTex, glowTex, mistMat, glowMat, null);
    for (const spy of spies) {
      expect(spy).toHaveBeenCalledTimes(1);
    }

    disposeLivingValleyMistAndGlowState(state);
    disposeLivingValleyMistAndGlowState(restored);
    disposeLivingSettlementWindowsState(world.settlementWindows);
    disposeLivingDayNightPaletteState(world.dayNight);
    disposeLivingAtmosphereState(world.atmosphere);
  });
});
