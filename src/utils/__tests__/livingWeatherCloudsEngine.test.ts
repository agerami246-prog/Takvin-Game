import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  createLivingTerrainGrid,
  recomputeTerrainSlopesAndSoil,
  setTerrainHeight,
} from '../livingTerrainGridEngine';
import { createDynamicTerrainGeometry } from '../livingTerrainMeshEngine';
import { syncTerrainNormalsAndColors } from '../livingTerrainShadingEngine';
import {
  compressLivingTerrainGrid,
  decompressLivingTerrainGrid,
} from '../livingTerrainStorageEngine';
import {
  createLivingWaterFlowState,
  setLivingWaterDepth,
  setLivingWaterSource,
} from '../livingWaterFlowEngine';
import { createLivingSoilMoistureState } from '../livingSoilMoistureEngine';
import {
  createLivingAtmosphereState,
  setLivingAtmospherePreset,
} from '../livingAtmosphereLightingEngine';
import { createLivingSnowAccumulationState } from '../livingSnowAccumulationEngine';
import { createLivingGeothermalVentsState } from '../livingGeothermalVentsEngine';
import {
  createLivingAeolianWindState,
  rotateLivingWindHeading,
  stepLivingAeolianWind,
} from '../livingAeolianWindEngine';
import {
  applyWeatherToTerrainColors,
  clearLivingWeatherClouds,
  createLivingWeatherCloudsSnapshot,
  createLivingWeatherCloudsState,
  disposeLivingWeatherCloudsState,
  disposeLivingWeatherResources,
  LIVING_WEATHER_CLOUDS_SCHEMA_VERSION,
  MAX_LIVING_RAIN_RIPPLES,
  MAX_LIVING_RAIN_SHAFTS,
  MAX_LIVING_WEATHER_CLOUDS,
  resetLivingWeatherCloudsState,
  restoreLivingWeatherCloudsSnapshot,
  sampleLivingWeatherSummary,
  setLivingWeatherEnabled,
  stepLivingWeatherClouds,
  triggerWeatherCloudburst,
  writeLivingRainRippleMatrices,
  writeLivingRainShaftMatrices,
  writeLivingWeatherCloudMatrices,
} from '../livingWeatherCloudsEngine';
import {
  createOrographicCloudClusterGeometry,
  createRainShaftStreakGeometry,
  createRainSplashRippleGeometry,
} from '../../components/LivingWeatherClouds3D';

function buildOrographicWeatherWorld() {
  const grid = createLivingTerrainGrid({
    width: 16,
    height: 16,
    cellSize: 1.15,
    minHeight: 0,
    maxHeight: 12,
    initialHeight: 1.5,
  });

  // High central mountain massif flanked by a water basin for orographic lift
  for (let z = 0; z < grid.height; z += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      const dist = Math.hypot(x - 8, z - 8);
      const ridge = Math.max(0.6, 8.8 - dist * 0.92);
      setTerrainHeight(grid, x, z, ridge);
    }
  }
  recomputeTerrainSlopesAndSoil(grid);

  const flow = createLivingWaterFlowState(grid);
  for (let z = 5; z <= 10; z += 1) {
    for (let x = 2; x <= 5; x += 1) {
      setLivingWaterDepth(flow, x, z, 0.36);
    }
  }
  setLivingWaterSource(flow, 3, 7, 0.75);

  const moisture = createLivingSoilMoistureState(grid);
  const atmosphere = createLivingAtmosphereState(grid, 'amber_sunset');
  const snow = createLivingSnowAccumulationState(grid, { seedAlpineCaps: false });
  const geothermal = createLivingGeothermalVentsState(grid, {
    enabled: true,
    seedVents: true,
    flow,
    targetVentCount: 3,
  });
  geothermal.heatField01[7 * grid.width + 7] = 0.92;

  const aeolian = createLivingAeolianWindState(grid, {
    enabled: true,
    seedDunes: false,
    windHeadingDeg: 25,
    baseWindSpeed01: 0.62,
  });
  stepLivingAeolianWind(grid, aeolian, 0.06, { flow, moisture, atmosphere, snow, geothermal });

  return { grid, flow, moisture, atmosphere, snow, geothermal, aeolian };
}

describe('livingWeatherCloudsEngine (Phase 29)', () => {
  it('evaporates water/geothermal vapor, condenses wind-drifted orographic clouds, delivers rainfall to soil/water & switches to snow in freezing night', () => {
    const { grid, flow, moisture, atmosphere, snow, geothermal, aeolian } =
      buildOrographicWeatherWorld();
    const weather = createLivingWeatherCloudsState(grid, {
      enabled: true,
      seedClouds: true,
      flow,
      geothermal,
      aeolian,
      targetSeedCloudCount: 6,
    });

    expect(weather.seedCloudCount).toBeGreaterThan(0);

    let initialMoistureSum = 0;
    for (let i = 0; i < moisture.moisture.length; i += 1) {
      initialMoistureSum += moisture.moisture[i];
    }

    for (let step = 0; step < 30; step += 1) {
      stepLivingWeatherClouds(grid, weather, 0.08, {
        flow,
        moisture,
        atmosphere,
        snow,
        geothermal,
        aeolian,
      });
    }

    let afterMoistureSum = 0;
    for (let i = 0; i < moisture.moisture.length; i += 1) {
      afterMoistureSum += moisture.moisture[i];
    }
    expect(afterMoistureSum).toBeGreaterThan(initialMoistureSum);

    const summary = sampleLivingWeatherSummary(weather);
    expect(summary.enabled).toBe(true);
    expect(summary.activeCloudCount).toBeGreaterThan(0);
    expect(summary.activeRainShaftCount).toBeGreaterThan(0);
    expect(summary.activeRippleCount).toBeGreaterThan(0);
    expect(summary.cloudCoveragePercent).toBeGreaterThan(0);
    expect(summary.totalRainfallDelivered).toBeGreaterThan(0.05);
    expect(summary.weatherStatusFa.length).toBeGreaterThan(0);

    // Every cell array value must remain finite and strictly bounded
    for (let i = 0; i < weather.cellCount; i += 1) {
      expect(Number.isFinite(weather.vaporDensity[i])).toBe(true);
      expect(weather.vaporDensity[i]).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(weather.cloudMass01[i])).toBe(true);
      expect(weather.cloudMass01[i]).toBeGreaterThanOrEqual(0);
      expect(weather.cloudMass01[i]).toBeLessThanOrEqual(1);
      expect(Number.isFinite(weather.rainRate01[i])).toBe(true);
      expect(weather.rainRate01[i]).toBeGreaterThanOrEqual(0);
      expect(weather.rainRate01[i]).toBeLessThanOrEqual(1);
      expect(Number.isFinite(weather.wetSheen01[i])).toBe(true);
      expect(weather.wetSheen01[i]).toBeGreaterThanOrEqual(0);
      expect(weather.wetSheen01[i]).toBeLessThanOrEqual(1);
    }

    // Switch atmosphere to snowy_night -> freezing precipitation feeds snowpack
    setLivingAtmospherePreset(atmosphere, 'snowy_night', { disableAutoCycle: true });
    atmosphere.snowIntensity01 = 0.85;
    let initialSnowSum = 0;
    for (let i = 0; i < snow.snowDepth.length; i += 1) {
      initialSnowSum += snow.snowDepth[i];
    }
    triggerWeatherCloudburst(grid, weather, 0.9, {
      flow,
      moisture,
      atmosphere,
      snow,
      geothermal,
      aeolian,
    });
    let afterSnowSum = 0;
    for (let i = 0; i < snow.snowDepth.length; i += 1) {
      afterSnowSum += snow.snowDepth[i];
    }
    expect(weather.isFreezingPrecipitation).toBe(true);
    expect(afterSnowSum).toBeGreaterThan(initialSnowSum);
  });

  it('triggers cloudbursts while preserving paused flag, responds to wind heading rotation & clears cleanly without altering terrain', () => {
    const { grid, flow, moisture, atmosphere, snow, geothermal, aeolian } =
      buildOrographicWeatherWorld();
    const weather = createLivingWeatherCloudsState(grid, {
      enabled: false,
      seedClouds: true,
      flow,
      geothermal,
      aeolian,
      targetSeedCloudCount: 5,
    });

    const originalHeights = Float32Array.from(grid.heights);

    // While paused, no rain shafts or splash ripples are emitted
    stepLivingWeatherClouds(grid, weather, 0.08, {
      flow,
      moisture,
      atmosphere,
      snow,
      geothermal,
      aeolian,
    });
    expect(weather.activeRainShaftCount).toBe(0);
    expect(weather.activeRippleCount).toBe(0);
    expect(sampleLivingWeatherSummary(weather).weatherStatusFa).toBe('بارش متوقف');

    // Cloudburst executes rainfall while restoring paused enabled flag afterwards
    expect(
      triggerWeatherCloudburst(grid, weather, 0.92, {
        flow,
        moisture,
        atmosphere,
        snow,
        geothermal,
        aeolian,
      }),
    ).toBe(true);
    expect(weather.enabled).toBe(false);
    expect(weather.totalCloudbursts).toBe(1);
    expect(weather.totalRainfallDelivered).toBeGreaterThan(0);
    expect(weather.activeRainShaftCount).toBe(0);

    // Enable weather and verify wind rotation changes rain-shaft slant direction
    expect(setLivingWeatherEnabled(weather, true)).toBe(true);
    stepLivingWeatherClouds(grid, weather, 0.08, {
      flow,
      moisture,
      atmosphere,
      snow,
      geothermal,
      aeolian,
    });
    const slantBefore = weather.rainShaftSlantX[0];
    expect(Array.from(grid.heights)).toEqual(Array.from(originalHeights));

    rotateLivingWindHeading(aeolian, 180);
    stepLivingAeolianWind(grid, aeolian, 0.08, { flow, moisture, atmosphere, snow, geothermal });
    const heightsBeforeClear = Float32Array.from(grid.heights);
    stepLivingWeatherClouds(grid, weather, 0.08, {
      flow,
      moisture,
      atmosphere,
      snow,
      geothermal,
      aeolian,
    });
    expect(weather.rainShaftSlantX[0]).not.toBeCloseTo(slantBefore, 2);

    // Clear weather restores fair-weather sky & preserves terrain heights untouched
    expect(clearLivingWeatherClouds(grid, weather, aeolian)).toBe(true);
    expect(weather.totalCloudbursts).toBe(0);
    expect(weather.totalRainfallDelivered).toBe(0);
    expect(weather.wetSheen01.every((v) => v === 0)).toBe(true);
    expect(Array.from(grid.heights)).toEqual(Array.from(heightsBeforeClear));
  });

  it('produces bit-identical deterministic weather fields & instanced matrices across independent runs', () => {
    const worldA = buildOrographicWeatherWorld();
    const worldB = buildOrographicWeatherWorld();

    const weatherA = createLivingWeatherCloudsState(worldA.grid, {
      flow: worldA.flow,
      geothermal: worldA.geothermal,
      aeolian: worldA.aeolian,
      targetSeedCloudCount: 6,
    });
    const weatherB = createLivingWeatherCloudsState(worldB.grid, {
      flow: worldB.flow,
      geothermal: worldB.geothermal,
      aeolian: worldB.aeolian,
      targetSeedCloudCount: 6,
    });

    for (let i = 0; i < 20; i += 1) {
      stepLivingWeatherClouds(worldA.grid, weatherA, 0.07, {
        flow: worldA.flow,
        moisture: worldA.moisture,
        atmosphere: worldA.atmosphere,
        snow: worldA.snow,
        geothermal: worldA.geothermal,
        aeolian: worldA.aeolian,
      });
      stepLivingWeatherClouds(worldB.grid, weatherB, 0.07, {
        flow: worldB.flow,
        moisture: worldB.moisture,
        atmosphere: worldB.atmosphere,
        snow: worldB.snow,
        geothermal: worldB.geothermal,
        aeolian: worldB.aeolian,
      });
    }

    expect(Array.from(weatherA.vaporDensity)).toEqual(Array.from(weatherB.vaporDensity));
    expect(Array.from(weatherA.cloudMass01)).toEqual(Array.from(weatherB.cloudMass01));
    expect(Array.from(weatherA.rainRate01)).toEqual(Array.from(weatherB.rainRate01));

    const cloudMatA = new Float32Array(MAX_LIVING_WEATHER_CLOUDS * 16);
    const cloudMatB = new Float32Array(MAX_LIVING_WEATHER_CLOUDS * 16);
    const cA = writeLivingWeatherCloudMatrices(worldA.grid, weatherA, cloudMatA);
    const cB = writeLivingWeatherCloudMatrices(worldB.grid, weatherB, cloudMatB);
    expect(cA).toBe(cB);
    expect(cA).toBeGreaterThan(0);
    expect(Array.from(cloudMatA)).toEqual(Array.from(cloudMatB));

    const shaftMatA = new Float32Array(MAX_LIVING_RAIN_SHAFTS * 16);
    const shaftMatB = new Float32Array(MAX_LIVING_RAIN_SHAFTS * 16);
    const sA = writeLivingRainShaftMatrices(weatherA, shaftMatA);
    const sB = writeLivingRainShaftMatrices(weatherB, shaftMatB);
    expect(sA).toBe(sB);
    expect(sA).toBeGreaterThan(0);
    expect(Array.from(shaftMatA)).toEqual(Array.from(shaftMatB));

    const rippleMatA = new Float32Array(MAX_LIVING_RAIN_RIPPLES * 16);
    const rippleMatB = new Float32Array(MAX_LIVING_RAIN_RIPPLES * 16);
    const rA = writeLivingRainRippleMatrices(weatherA, rippleMatA);
    const rB = writeLivingRainRippleMatrices(weatherB, rippleMatB);
    expect(rA).toBe(rB);
    expect(rA).toBeGreaterThan(0);
    expect(Array.from(rippleMatA)).toEqual(Array.from(rippleMatB));
  });

  it('honors prefersReducedMotion with zero spring velocity overshoot and static transforms', () => {
    const { grid, flow, moisture, atmosphere, snow, geothermal, aeolian } =
      buildOrographicWeatherWorld();
    const weather = createLivingWeatherCloudsState(grid, {
      flow,
      geothermal,
      aeolian,
      targetSeedCloudCount: 6,
    });

    for (let i = 0; i < 18; i += 1) {
      stepLivingWeatherClouds(grid, weather, 0.07, {
        flow,
        moisture,
        atmosphere,
        snow,
        geothermal,
        aeolian,
        prefersReducedMotion: true,
      });
    }

    expect(weather.cloudVelocity.every((v) => v === 0)).toBe(true);
    expect(weather.elapsedSimTime).toBe(0);

    const cloudMat1 = new Float32Array(MAX_LIVING_WEATHER_CLOUDS * 16);
    const cloudMat2 = new Float32Array(MAX_LIVING_WEATHER_CLOUDS * 16);
    const shaftMat1 = new Float32Array(MAX_LIVING_RAIN_SHAFTS * 16);
    const shaftMat2 = new Float32Array(MAX_LIVING_RAIN_SHAFTS * 16);
    const rippleMat1 = new Float32Array(MAX_LIVING_RAIN_RIPPLES * 16);
    const rippleMat2 = new Float32Array(MAX_LIVING_RAIN_RIPPLES * 16);

    const c1 = writeLivingWeatherCloudMatrices(grid, weather, cloudMat1, {
      prefersReducedMotion: true,
    });
    const s1 = writeLivingRainShaftMatrices(weather, shaftMat1, { prefersReducedMotion: true });
    const r1 = writeLivingRainRippleMatrices(weather, rippleMat1, { prefersReducedMotion: true });

    weather.elapsedSimTime += 9.2;

    const c2 = writeLivingWeatherCloudMatrices(grid, weather, cloudMat2, {
      prefersReducedMotion: true,
    });
    const s2 = writeLivingRainShaftMatrices(weather, shaftMat2, { prefersReducedMotion: true });
    const r2 = writeLivingRainRippleMatrices(weather, rippleMat2, { prefersReducedMotion: true });

    expect(c1).toBe(c2);
    expect(s1).toBe(s2);
    expect(r1).toBe(r2);
    expect(c1).toBeGreaterThan(0);
    expect(Array.from(cloudMat1)).toEqual(Array.from(cloudMat2));
    expect(Array.from(shaftMat1)).toEqual(Array.from(shaftMat2));
    expect(Array.from(rippleMat1)).toEqual(Array.from(rippleMat2));
  });

  it('tints terrain vertex colors in-place for cloud shadows & rain-drenched earth without NaN', () => {
    const { grid, flow, moisture, atmosphere, snow, geothermal, aeolian } =
      buildOrographicWeatherWorld();
    const weather = createLivingWeatherCloudsState(grid, {
      flow,
      geothermal,
      aeolian,
      targetSeedCloudCount: 6,
    });
    triggerWeatherCloudburst(grid, weather, 0.9, {
      flow,
      moisture,
      atmosphere,
      snow,
      geothermal,
      aeolian,
    });

    const geometry = createDynamicTerrainGeometry(grid);
    syncTerrainNormalsAndColors({ geometry, grid, moistureGrid: moisture.moisture });

    const tinted = applyWeatherToTerrainColors({ geometry, grid, weather });
    expect(tinted).toBeGreaterThan(0);

    const colorAttr = geometry.getAttribute('color') as THREE.BufferAttribute;
    const arr = colorAttr.array as Float32Array;
    for (let i = 0; i < arr.length; i += 1) {
      expect(Number.isFinite(arr[i])).toBe(true);
      expect(arr[i]).toBeGreaterThanOrEqual(0);
      expect(arr[i]).toBeLessThanOrEqual(1);
    }

    geometry.dispose();
  });

  it('preserves schemaVersion 2 snapshot round-trip, terrain storage compatibility & rejects corrupt payloads', () => {
    const { grid, flow, moisture, atmosphere, snow, geothermal, aeolian } =
      buildOrographicWeatherWorld();
    const weather = createLivingWeatherCloudsState(grid, {
      flow,
      geothermal,
      aeolian,
      targetSeedCloudCount: 6,
    });
    triggerWeatherCloudburst(grid, weather, 0.88, {
      flow,
      moisture,
      atmosphere,
      snow,
      geothermal,
      aeolian,
    });

    const snapshot = createLivingWeatherCloudsSnapshot(weather);
    expect(snapshot.schemaVersion).toBe(LIVING_WEATHER_CLOUDS_SCHEMA_VERSION);
    expect(snapshot.schemaVersion).toBe(2);
    expect(snapshot.totalCloudbursts).toBe(1);
    expect(snapshot.totalRainfallDelivered).toBeGreaterThan(0);

    const restored = createLivingWeatherCloudsState(grid, { seedClouds: false });
    expect(restoreLivingWeatherCloudsSnapshot(grid, restored, snapshot)).toBe(true);
    expect(restored.totalCloudbursts).toBe(1);
    expect(restored.activeCloudCount).toBeGreaterThan(0);

    // Reject invalid schema versions, mismatched dimensions & malformed base64
    expect(restoreLivingWeatherCloudsSnapshot(grid, restored, { ...snapshot, schemaVersion: 1 })).toBe(
      false,
    );
    expect(restoreLivingWeatherCloudsSnapshot(grid, restored, { ...snapshot, width: 99 })).toBe(false);
    expect(
      restoreLivingWeatherCloudsSnapshot(grid, restored, { ...snapshot, vaporDensityB64: '!!!' }),
    ).toBe(false);

    // Verify terrain storage schemaVersion 2 round-trip stays completely intact
    const compressed = compressLivingTerrainGrid(grid);
    expect(compressed.schemaVersion).toBe(2);
    const decompressed = decompressLivingTerrainGrid(compressed);
    expect(decompressed.ok).toBe(true);
    expect(decompressed.grid?.width).toBe(grid.width);
  });

  it('guards non-finite inputs, builds grounded composite geometries & disposes all Three.js resources cleanly', () => {
    const { grid, flow, geothermal, aeolian } = buildOrographicWeatherWorld();
    const weather = createLivingWeatherCloudsState(grid, {
      flow,
      geothermal,
      aeolian,
      targetSeedCloudCount: 5,
    });

    expect(stepLivingWeatherClouds(grid, weather, Number.NaN)).toBe(false);
    expect(stepLivingWeatherClouds(grid, weather, -0.5)).toBe(false);
    expect(stepLivingWeatherClouds(grid, weather, Number.POSITIVE_INFINITY)).toBe(false);
    expect(writeLivingWeatherCloudMatrices(grid, weather, new Float32Array(4))).toBe(0);
    expect(writeLivingRainShaftMatrices(weather, new Float32Array(4))).toBe(0);
    expect(writeLivingRainRippleMatrices(weather, new Float32Array(4))).toBe(0);

    // Verify composite 3D geometries are valid, finite & grounded
    const cloudGeo = createOrographicCloudClusterGeometry();
    const shaftGeo = createRainShaftStreakGeometry();
    const rippleGeo = createRainSplashRippleGeometry();

    for (const geo of [cloudGeo, shaftGeo, rippleGeo]) {
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      const col = geo.getAttribute('color') as THREE.BufferAttribute;
      const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
      expect(pos.count).toBeGreaterThan(24);
      expect(col.count).toBe(pos.count);
      expect(norm.count).toBe(pos.count);
      for (let i = 0; i < pos.array.length; i += 1) {
        expect(Number.isFinite(pos.array[i])).toBe(true);
      }
      // Rain splash ripples sit flush at y >= 0
      if (geo === rippleGeo) {
        for (let i = 1; i < pos.array.length; i += 3) {
          expect(pos.array[i]).toBeGreaterThanOrEqual(-1e-6);
        }
      }
    }

    const cloudSpy = vi.spyOn(cloudGeo, 'dispose');
    const shaftSpy = vi.spyOn(shaftGeo, 'dispose');
    const rippleSpy = vi.spyOn(rippleGeo, 'dispose');
    disposeLivingWeatherResources(cloudGeo, shaftGeo, rippleGeo, null, undefined);
    expect(cloudSpy).toHaveBeenCalledTimes(1);
    expect(shaftSpy).toHaveBeenCalledTimes(1);
    expect(rippleSpy).toHaveBeenCalledTimes(1);

    resetLivingWeatherCloudsState(weather);
    expect(weather.activeCloudCount).toBe(0);
    expect(weather.activeRainShaftCount).toBe(0);
    expect(weather.activeRippleCount).toBe(0);

    disposeLivingWeatherCloudsState(weather);
    expect(sampleLivingWeatherSummary(weather).activeCloudCount).toBe(0);
    expect(sampleLivingWeatherSummary(null).activeCloudCount).toBe(0);
  });
});
