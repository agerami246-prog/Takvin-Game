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
  setLivingWaterSource,
  stepLivingWaterFlow,
} from '../livingWaterFlowEngine';
import {
  createLivingSoilMoistureState,
  setLivingSoilMoisture,
  stepLivingSoilMoisture,
} from '../livingSoilMoistureEngine';
import {
  createLivingAtmosphereSnapshot,
  createLivingAtmosphereState,
  disposeLivingAtmosphereResources,
  disposeLivingAtmosphereState,
  getLivingAtmospherePresetSpec,
  isLivingAtmospherePresetId,
  LIVING_ATMOSPHERE_PRESETS,
  LIVING_ATMOSPHERE_SCHEMA_VERSION,
  MAX_ATMOSPHERE_PARTICLES,
  MAX_TWILIGHT_FIREFLIES,
  resetLivingAtmosphereState,
  restoreLivingAtmosphereSnapshot,
  sampleLivingAtmosphereSummary,
  sanitizeLivingAtmospherePresetId,
  setLivingAtmosphereAutoCycle,
  setLivingAtmospherePreset,
  stepLivingAtmosphere,
  writeAtmosphereWeatherParticleMatrices,
  writeTwilightFireflyMatrices,
} from '../livingAtmosphereLightingEngine';
import {
  createAtmosphereCrystalGeometry,
  createCelestialOrbGeometry,
  createFireflyLanternGeometry,
} from '../../components/LivingAtmosphereLighting3D';

function buildTestTerrainAndMoisture() {
  const grid = createLivingTerrainGrid({
    width: 16,
    height: 16,
    cellSize: 1.15,
    minHeight: 0,
    maxHeight: 12,
    initialHeight: 2.0,
  });

  for (let z = 0; z < 16; z += 1) {
    for (let x = 10; x < 16; x += 1) {
      setTerrainHeight(grid, x, z, 6.0);
    }
  }
  recomputeTerrainSlopesAndSoil(grid);

  const flow = createLivingWaterFlowState(grid);
  setLivingWaterSource(flow, 10, 8, 0.5);
  const moisture = createLivingSoilMoistureState(grid);
  for (let z = 4; z <= 11; z += 1) {
    for (let x = 6; x <= 12; x += 1) {
      setLivingSoilMoisture(moisture, x, z, 0.85);
    }
  }

  for (let step = 0; step < 25; step += 1) {
    stepLivingWaterFlow(grid, flow, 0.08);
    stepLivingSoilMoisture(grid, flow, moisture, 0.08);
  }

  return { grid, flow, moisture };
}

describe('livingAtmosphereLightingEngine (Phase 24)', () => {
  it('validates and sanitizes preset IDs with Persian labels and safe fallbacks', () => {
    expect(isLivingAtmospherePresetId('golden_day')).toBe(true);
    expect(isLivingAtmospherePresetId('amber_sunset')).toBe(true);
    expect(isLivingAtmospherePresetId('snowy_night')).toBe(true);
    expect(isLivingAtmospherePresetId('midnight_lava')).toBe(false);

    expect(sanitizeLivingAtmospherePresetId('  AMBER_SUNSET ')).toBe('amber_sunset');
    expect(sanitizeLivingAtmospherePresetId(null)).toBe('golden_day');
    expect(sanitizeLivingAtmospherePresetId(undefined, 'snowy_night')).toBe('snowy_night');
    expect(sanitizeLivingAtmospherePresetId(12345)).toBe('golden_day');

    expect(getLivingAtmospherePresetSpec('amber_sunset').labelFa).toBe('غروب کهربایی');
    expect(getLivingAtmospherePresetSpec('snowy_night').labelFa).toBe('شب برفی');
    expect(getLivingAtmospherePresetSpec('unknown').id).toBe('golden_day');
  });

  it('transitions smoothly from golden_day to amber_sunset and snowy_night with snow and fireflies', () => {
    const { grid, moisture } = buildTestTerrainAndMoisture();
    const state = createLivingAtmosphereState(grid, 'golden_day');

    stepLivingAtmosphere(grid, state, 0.05, { moisture });
    const daySummary = sampleLivingAtmosphereSummary(state);
    expect(daySummary.targetPreset).toBe('golden_day');
    expect(daySummary.snowIntensity01).toBe(0);
    expect(daySummary.fireflyGlow01).toBe(0);
    expect(daySummary.activeFireflyCount).toBe(0);
    expect(daySummary.activeWeatherParticleCount).toBeGreaterThan(0);

    // Transition to amber sunset
    setLivingAtmospherePreset(state, 'amber_sunset');
    for (let i = 0; i < 40; i += 1) {
      stepLivingAtmosphere(grid, state, 0.06, { moisture });
    }
    const sunsetSummary = sampleLivingAtmosphereSummary(state);
    expect(sunsetSummary.targetPreset).toBe('amber_sunset');
    expect(sunsetSummary.keyLightElevationDeg).toBeLessThan(daySummary.keyLightElevationDeg);
    expect(sunsetSummary.fireflyGlow01).toBeGreaterThan(0.5);
    expect(sunsetSummary.activeFireflyCount).toBeGreaterThan(0);
    expect(state.keyLightRgb[0]).toBeGreaterThan(state.keyLightRgb[2]);

    // Transition to snowy night
    setLivingAtmospherePreset(state, 'snowy_night');
    for (let i = 0; i < 50; i += 1) {
      stepLivingAtmosphere(grid, state, 0.06, { moisture });
    }
    const nightSummary = sampleLivingAtmosphereSummary(state);
    expect(nightSummary.targetPreset).toBe('snowy_night');
    expect(nightSummary.snowIntensity01).toBeGreaterThan(0.85);
    expect(nightSummary.fireflyGlow01).toBeGreaterThan(0.85);
    expect(nightSummary.activeWeatherParticleCount).toBeGreaterThan(40);
    expect(nightSummary.activeFireflyCount).toBeGreaterThan(10);
    expect(state.springGlowIntensity).toBeGreaterThan(
      LIVING_ATMOSPHERE_PRESETS.golden_day.springGlowIntensity,
    );
  });

  it('produces bit-identical deterministic results across independent runs', () => {
    const worldA = buildTestTerrainAndMoisture();
    const worldB = buildTestTerrainAndMoisture();

    const stateA = createLivingAtmosphereState(worldA.grid, 'amber_sunset');
    const stateB = createLivingAtmosphereState(worldB.grid, 'amber_sunset');

    setLivingAtmospherePreset(stateA, 'snowy_night');
    setLivingAtmospherePreset(stateB, 'snowy_night');

    for (let i = 0; i < 35; i += 1) {
      stepLivingAtmosphere(worldA.grid, stateA, 0.05, { moisture: worldA.moisture });
      stepLivingAtmosphere(worldB.grid, stateB, 0.05, { moisture: worldB.moisture });
    }

    const weatherMatA = new Float32Array(MAX_ATMOSPHERE_PARTICLES * 16);
    const weatherMatB = new Float32Array(MAX_ATMOSPHERE_PARTICLES * 16);
    const countA = writeAtmosphereWeatherParticleMatrices(stateA, weatherMatA);
    const countB = writeAtmosphereWeatherParticleMatrices(stateB, weatherMatB);

    expect(countA).toBe(countB);
    expect(countA).toBeGreaterThan(0);
    expect(Array.from(weatherMatA)).toEqual(Array.from(weatherMatB));

    const fireflyMatA = new Float32Array(MAX_TWILIGHT_FIREFLIES * 16);
    const fireflyMatB = new Float32Array(MAX_TWILIGHT_FIREFLIES * 16);
    const ffCountA = writeTwilightFireflyMatrices(stateA, fireflyMatA);
    const ffCountB = writeTwilightFireflyMatrices(stateB, fireflyMatB);

    expect(ffCountA).toBe(ffCountB);
    expect(ffCountA).toBeGreaterThan(0);
    expect(Array.from(fireflyMatA)).toEqual(Array.from(fireflyMatB));
  });

  it('advances smoothly through autoCycle when enabled and stays calm under prefersReducedMotion', () => {
    const { grid, moisture } = buildTestTerrainAndMoisture();
    const cycleState = createLivingAtmosphereState(grid, 'golden_day');
    setLivingAtmosphereAutoCycle(cycleState, true);

    const startPhase = cycleState.cyclePhase01;
    for (let i = 0; i < 120; i += 1) {
      stepLivingAtmosphere(grid, cycleState, 0.12, { moisture });
    }
    expect(cycleState.cyclePhase01).not.toBe(startPhase);
    expect(Number.isFinite(cycleState.skyRgb[0])).toBe(true);
    expect(Number.isFinite(cycleState.fogNear)).toBe(true);
    expect(Number.isFinite(cycleState.fogFar)).toBe(true);

    // prefersReducedMotion keeps particles stationary and pauses autoCycle drift
    const reducedState = createLivingAtmosphereState(grid, 'snowy_night');
    setLivingAtmosphereAutoCycle(reducedState, true);
    stepLivingAtmosphere(grid, reducedState, 0.08, {
      prefersReducedMotion: true,
      moisture,
    });
    const ySnapshot = Float32Array.from(reducedState.particleY);
    const phaseSnapshot = reducedState.cyclePhase01;

    for (let i = 0; i < 20; i += 1) {
      stepLivingAtmosphere(grid, reducedState, 0.08, {
        prefersReducedMotion: true,
        moisture,
      });
    }

    expect(reducedState.cyclePhase01).toBe(phaseSnapshot);
    expect(Array.from(reducedState.particleY)).toEqual(Array.from(ySnapshot));

    const weatherMatrices = new Float32Array(MAX_ATMOSPHERE_PARTICLES * 16);
    const fireflyMatrices = new Float32Array(MAX_TWILIGHT_FIREFLIES * 16);
    const writtenWeather = writeAtmosphereWeatherParticleMatrices(
      reducedState,
      weatherMatrices,
      { prefersReducedMotion: true },
    );
    const writtenFireflies = writeTwilightFireflyMatrices(reducedState, fireflyMatrices, {
      prefersReducedMotion: true,
    });
    expect(writtenWeather).toBeGreaterThan(0);
    expect(writtenFireflies).toBeGreaterThan(0);

    for (let i = 0; i < writtenWeather * 16; i += 1) {
      expect(Number.isFinite(weatherMatrices[i])).toBe(true);
    }
    for (let i = 0; i < writtenFireflies * 16; i += 1) {
      expect(Number.isFinite(fireflyMatrices[i])).toBe(true);
    }
  });

  it('guards non-finite deltas, mismatched grids, null summaries, and undersized buffers', () => {
    const { grid } = buildTestTerrainAndMoisture();
    const otherGrid = createLivingTerrainGrid({ width: 8, height: 8 });
    const state = createLivingAtmosphereState(grid, 'snowy_night');

    expect(stepLivingAtmosphere(grid, state, Number.NaN)).toBe(false);
    expect(stepLivingAtmosphere(grid, state, -0.1)).toBe(false);
    expect(stepLivingAtmosphere(grid, state, 0)).toBe(false);
    expect(stepLivingAtmosphere(grid, state, Number.POSITIVE_INFINITY)).toBe(false);
    expect(stepLivingAtmosphere(otherGrid, state, 0.05)).toBe(false);

    expect(sampleLivingAtmosphereSummary(null).activeWeatherParticleCount).toBe(0);
    expect(writeAtmosphereWeatherParticleMatrices(state, new Float32Array(8))).toBe(0);
    expect(writeTwilightFireflyMatrices(state, new Float32Array(4))).toBe(0);
  });

  it('preserves schemaVersion 2 snapshots with safe defaults and leaves terrain storage untouched', () => {
    const { grid } = buildTestTerrainAndMoisture();
    const state = createLivingAtmosphereState(grid, 'amber_sunset');
    setLivingAtmosphereAutoCycle(state, true);
    state.cyclePhase01 = 0.42;

    const snapshot = createLivingAtmosphereSnapshot(state);
    expect(snapshot.schemaVersion).toBe(LIVING_ATMOSPHERE_SCHEMA_VERSION);
    expect(snapshot.schemaVersion).toBe(2);
    expect(snapshot.presetId).toBe('amber_sunset');
    expect(snapshot.autoCycle).toBe(true);
    expect(snapshot.cyclePhase01).toBeCloseTo(0.42, 5);

    const restored = createLivingAtmosphereState(grid, 'golden_day');
    expect(restoreLivingAtmosphereSnapshot(restored, snapshot)).toBe(true);
    expect(restored.targetPreset).toBe('amber_sunset');
    expect(restored.autoCycle).toBe(true);
    expect(restored.cyclePhase01).toBeCloseTo(0.42, 5);

    // Corrupted / partial snapshot falls back safely
    expect(
      restoreLivingAtmosphereSnapshot(restored, {
        presetId: 'corrupted_value',
        cyclePhase01: Number.NaN,
      }),
    ).toBe(true);
    expect(restored.targetPreset).toBe('golden_day');
    expect(Number.isFinite(restored.cyclePhase01)).toBe(true);
    expect(restoreLivingAtmosphereSnapshot(restored, null)).toBe(false);

    // Terrain storage schemaVersion: 2 compatibility check
    const compressed = compressLivingTerrainGrid(grid);
    expect(compressed.schemaVersion).toBe(2);
    const decompressed = decompressLivingTerrainGrid(compressed);
    expect(decompressed.ok).toBe(true);
    expect(decompressed.grid?.width).toBe(grid.width);
  });

  it('builds valid procedural 3D geometries and disposes all Three.js resources and state deterministically', () => {
    const { grid, moisture } = buildTestTerrainAndMoisture();
    const crystalGeo = createAtmosphereCrystalGeometry();
    const fireflyGeo = createFireflyLanternGeometry();
    const orbGeo = createCelestialOrbGeometry();

    for (const geo of [crystalGeo, fireflyGeo, orbGeo]) {
      const posAttr = geo.getAttribute('position');
      expect(posAttr).toBeDefined();
      expect(posAttr.count).toBeGreaterThan(0);
      expect(geo.boundingSphere).not.toBeNull();
      expect(Number.isFinite(geo.boundingSphere?.radius)).toBe(true);
    }

    const matA = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const matB = new THREE.MeshBasicMaterial({ color: '#ffd166' });

    const disposeSpies = [
      vi.spyOn(crystalGeo, 'dispose'),
      vi.spyOn(fireflyGeo, 'dispose'),
      vi.spyOn(orbGeo, 'dispose'),
      vi.spyOn(matA, 'dispose'),
      vi.spyOn(matB, 'dispose'),
    ];

    disposeLivingAtmosphereResources(
      crystalGeo,
      fireflyGeo,
      orbGeo,
      matA,
      matB,
      null,
      undefined,
    );

    for (const spy of disposeSpies) {
      expect(spy).toHaveBeenCalledTimes(1);
    }

    const state = createLivingAtmosphereState(grid, 'snowy_night');
    stepLivingAtmosphere(grid, state, 0.08, { moisture });
    expect(state.activeWeatherParticleCount).toBeGreaterThan(0);
    expect(state.activeFireflyCount).toBeGreaterThan(0);

    resetLivingAtmosphereState(state, 'golden_day');
    expect(state.targetPreset).toBe('golden_day');
    expect(state.tick).toBe(0);
    expect(state.activeWeatherParticleCount).toBe(0);

    disposeLivingAtmosphereState(state);
    expect(state.activeWeatherParticleCount).toBe(0);
    expect(state.activeFireflyCount).toBe(0);
    expect(state.fireflyActiveMask.every((v) => v === 0)).toBe(true);
  });
});
