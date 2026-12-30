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
  stepLivingAeolianWind,
} from '../livingAeolianWindEngine';
import {
  createLivingWeatherCloudsState,
  triggerWeatherCloudburst,
} from '../livingWeatherCloudsEngine';
import {
  applyStormAuroraToTerrainColors,
  createLivingStormAuroraSnapshot,
  createLivingStormAuroraState,
  disposeLivingStormAuroraResources,
  disposeLivingStormAuroraState,
  LIVING_STORM_AURORA_SCHEMA_VERSION,
  MAX_LIVING_AURORA_CURTAINS,
  MAX_LIVING_LIGHTNING_BOLTS,
  MAX_LIVING_STRIKE_RINGS,
  resetLivingStormAurora,
  resetLivingStormAuroraState,
  restoreLivingStormAuroraSnapshot,
  sampleLivingStormAuroraSummary,
  setLivingStormAuroraEnabled,
  stepLivingStormAurora,
  triggerAuroraSurge,
  triggerLightningStrikeBurst,
  writeLivingAuroraCurtainMatrices,
  writeLivingLightningBoltMatrices,
  writeLivingStrikeRingMatrices,
} from '../livingStormAuroraEngine';
import {
  createAuroraRibbonCurtainGeometry,
  createLightningGroundRingGeometry,
  createStormLightningBoltGeometry,
} from '../../components/LivingStormAurora3D';

function buildStormAuroraWorld() {
  const grid = createLivingTerrainGrid({
    width: 16,
    height: 16,
    cellSize: 1.15,
    minHeight: 0,
    maxHeight: 12,
    initialHeight: 1.4,
  });

  // High central ridge massif for lightning targeting & northern sky aurora alignment
  for (let z = 0; z < grid.height; z += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      const dist = Math.hypot(x - 8, z - 7);
      const ridge = Math.max(0.8, 9.4 - dist * 0.95);
      setTerrainHeight(grid, x, z, ridge);
    }
  }
  recomputeTerrainSlopesAndSoil(grid);

  const flow = createLivingWaterFlowState(grid);
  for (let z = 4; z <= 10; z += 1) {
    for (let x = 2; x <= 5; x += 1) {
      setLivingWaterDepth(flow, x, z, 0.34);
    }
  }
  setLivingWaterSource(flow, 3, 6, 0.72);

  const moisture = createLivingSoilMoistureState(grid);
  const atmosphere = createLivingAtmosphereState(grid, 'snowy_night');
  atmosphere.snowIntensity01 = 0.9;
  const snow = createLivingSnowAccumulationState(grid, { seedAlpineCaps: true });
  const geothermal = createLivingGeothermalVentsState(grid, {
    enabled: true,
    seedVents: true,
    flow,
    targetVentCount: 3,
  });
  geothermal.heatField01[7 * grid.width + 8] = 0.88;

  const aeolian = createLivingAeolianWindState(grid, {
    enabled: true,
    seedDunes: false,
    windHeadingDeg: 35,
    baseWindSpeed01: 0.65,
  });
  stepLivingAeolianWind(grid, aeolian, 0.06, { flow, moisture, atmosphere, snow, geothermal });

  const weather = createLivingWeatherCloudsState(grid, {
    enabled: true,
    seedClouds: true,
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

  return { grid, flow, moisture, atmosphere, snow, geothermal, aeolian, weather };
}

describe('livingStormAuroraEngine (Phase 30)', () => {
  it('builds electrostatic charge from storms & geothermal heat, discharges ridge lightning with fulgurite & snowmelt, and renders snowy-night aurora curtains', () => {
    const { grid, atmosphere, snow, geothermal, aeolian, weather } = buildStormAuroraWorld();
    const stormAurora = createLivingStormAuroraState(grid, {
      enabled: true,
      seedEffects: true,
      atmosphere,
      weather,
      aeolian,
      geothermal,
      snow,
    });

    expect(stormAurora.activeAuroraCount).toBeGreaterThan(0);

    // Step enough frames so storm charge builds and triggers an automatic ridge discharge
    for (let step = 0; step < 36; step += 1) {
      stepLivingStormAurora(grid, stormAurora, 0.1, {
        atmosphere,
        weather,
        aeolian,
        geothermal,
        snow,
      });
    }

    const summary = sampleLivingStormAuroraSummary(stormAurora);
    expect(summary.enabled).toBe(true);
    expect(summary.totalLightningStrikes).toBeGreaterThan(0);
    expect(summary.fulguriteCellCount).toBeGreaterThan(0);
    expect(summary.activeAuroraCount).toBeGreaterThan(0);
    expect(summary.isAuroraVisible).toBe(true);
    expect(summary.statusFa.length).toBeGreaterThan(0);

    // Every cell buffer remains strictly finite and within [0, 1]
    for (let i = 0; i < stormAurora.cellCount; i += 1) {
      expect(Number.isFinite(stormAurora.stormCharge01[i])).toBe(true);
      expect(stormAurora.stormCharge01[i]).toBeGreaterThanOrEqual(0);
      expect(stormAurora.stormCharge01[i]).toBeLessThanOrEqual(1);
      expect(Number.isFinite(stormAurora.fulguriteCrust01[i])).toBe(true);
      expect(stormAurora.fulguriteCrust01[i]).toBeGreaterThanOrEqual(0);
      expect(stormAurora.fulguriteCrust01[i]).toBeLessThanOrEqual(1);
      expect(Number.isFinite(stormAurora.auroraGlow01[i])).toBe(true);
      expect(stormAurora.auroraGlow01[i]).toBeGreaterThanOrEqual(0);
      expect(stormAurora.auroraGlow01[i]).toBeLessThanOrEqual(1);
    }

    // Switching to golden_day gently dims aurora luminosity over time
    setLivingAtmospherePreset(atmosphere, 'golden_day', { disableAutoCycle: true });
    atmosphere.snowIntensity01 = 0;
    atmosphere.fireflyGlow01 = 0;
    const peakAuroraNight = stormAurora.peakAurora01;
    for (let step = 0; step < 24; step += 1) {
      stepLivingStormAurora(grid, stormAurora, 0.12, {
        atmosphere,
        weather,
        aeolian,
        geothermal,
        snow,
      });
    }
    expect(stormAurora.peakAurora01).toBeLessThan(peakAuroraNight);
  });

  it('triggers manual lightning strikes & aurora surges, toggles enabled cleanly, and resets without altering terrain heights', () => {
    const { grid, atmosphere, snow, geothermal, aeolian, weather } = buildStormAuroraWorld();
    const stormAurora = createLivingStormAuroraState(grid, {
      enabled: false,
      seedEffects: false,
      atmosphere,
      weather,
      aeolian,
      geothermal,
      snow,
    });

    const originalHeights = Float32Array.from(grid.heights);

    // While disabled, aurora curtains remain hidden
    stepLivingStormAurora(grid, stormAurora, 0.1, {
      atmosphere,
      weather,
      aeolian,
      geothermal,
      snow,
    });
    expect(stormAurora.activeAuroraCount).toBe(0);
    expect(sampleLivingStormAuroraSummary(stormAurora).statusFa).toBe('سامانه متوقف');

    // Triggering aurora surge preserves caller's paused `enabled` flag
    expect(
      triggerAuroraSurge(grid, stormAurora, 0.92, {
        atmosphere,
        weather,
        aeolian,
        geothermal,
        snow,
      }),
    ).toBe(true);
    expect(stormAurora.enabled).toBe(false);
    expect(stormAurora.totalAuroraSurges).toBe(1);
    expect(stormAurora.activeAuroraCount).toBe(0);

    // Enable system and trigger manual lightning discharge
    expect(setLivingStormAuroraEnabled(stormAurora, true)).toBe(true);
    expect(
      triggerLightningStrikeBurst(grid, stormAurora, 0.94, {
        atmosphere,
        weather,
        aeolian,
        geothermal,
        snow,
      }),
    ).toBe(true);
    expect(stormAurora.totalLightningStrikes).toBe(1);
    expect(stormAurora.activeBoltCount).toBeGreaterThan(0);
    expect(stormAurora.activeRingCount).toBeGreaterThan(0);
    expect(stormAurora.flashIntensity01).toBeGreaterThan(0);

    // Reset clears strikes, fulgurite & surge counts without modifying terrain relief
    expect(
      resetLivingStormAurora(grid, stormAurora, {
        seedEffects: false,
        atmosphere,
        weather,
        aeolian,
        geothermal,
        snow,
      }),
    ).toBe(true);
    expect(stormAurora.totalLightningStrikes).toBe(0);
    expect(stormAurora.totalAuroraSurges).toBe(0);
    expect(stormAurora.activeBoltCount).toBe(0);
    expect(stormAurora.activeRingCount).toBe(0);
    expect(stormAurora.fulguriteCrust01.every((v) => v === 0)).toBe(true);
    expect(Array.from(grid.heights)).toEqual(Array.from(originalHeights));
  });

  it('produces bit-identical deterministic charge/aurora fields & instanced matrices across independent runs', () => {
    const worldA = buildStormAuroraWorld();
    const worldB = buildStormAuroraWorld();

    const stateA = createLivingStormAuroraState(worldA.grid, {
      atmosphere: worldA.atmosphere,
      weather: worldA.weather,
      aeolian: worldA.aeolian,
      geothermal: worldA.geothermal,
      snow: worldA.snow,
    });
    const stateB = createLivingStormAuroraState(worldB.grid, {
      atmosphere: worldB.atmosphere,
      weather: worldB.weather,
      aeolian: worldB.aeolian,
      geothermal: worldB.geothermal,
      snow: worldB.snow,
    });

    for (let i = 0; i < 24; i += 1) {
      stepLivingStormAurora(worldA.grid, stateA, 0.08, {
        atmosphere: worldA.atmosphere,
        weather: worldA.weather,
        aeolian: worldA.aeolian,
        geothermal: worldA.geothermal,
        snow: worldA.snow,
      });
      stepLivingStormAurora(worldB.grid, stateB, 0.08, {
        atmosphere: worldB.atmosphere,
        weather: worldB.weather,
        aeolian: worldB.aeolian,
        geothermal: worldB.geothermal,
        snow: worldB.snow,
      });
    }

    triggerLightningStrikeBurst(worldA.grid, stateA, 0.9, {
      atmosphere: worldA.atmosphere,
      weather: worldA.weather,
      aeolian: worldA.aeolian,
      geothermal: worldA.geothermal,
      snow: worldA.snow,
    });
    triggerLightningStrikeBurst(worldB.grid, stateB, 0.9, {
      atmosphere: worldB.atmosphere,
      weather: worldB.weather,
      aeolian: worldB.aeolian,
      geothermal: worldB.geothermal,
      snow: worldB.snow,
    });

    expect(Array.from(stateA.stormCharge01)).toEqual(Array.from(stateB.stormCharge01));
    expect(Array.from(stateA.fulguriteCrust01)).toEqual(Array.from(stateB.fulguriteCrust01));
    expect(Array.from(stateA.auroraGlow01)).toEqual(Array.from(stateB.auroraGlow01));

    const boltMatA = new Float32Array(MAX_LIVING_LIGHTNING_BOLTS * 16);
    const boltMatB = new Float32Array(MAX_LIVING_LIGHTNING_BOLTS * 16);
    const bA = writeLivingLightningBoltMatrices(stateA, boltMatA);
    const bB = writeLivingLightningBoltMatrices(stateB, boltMatB);
    expect(bA).toBe(bB);
    expect(bA).toBeGreaterThan(0);
    expect(Array.from(boltMatA)).toEqual(Array.from(boltMatB));

    const ringMatA = new Float32Array(MAX_LIVING_STRIKE_RINGS * 16);
    const ringMatB = new Float32Array(MAX_LIVING_STRIKE_RINGS * 16);
    const rA = writeLivingStrikeRingMatrices(stateA, ringMatA);
    const rB = writeLivingStrikeRingMatrices(stateB, ringMatB);
    expect(rA).toBe(rB);
    expect(rA).toBeGreaterThan(0);
    expect(Array.from(ringMatA)).toEqual(Array.from(ringMatB));

    const auroraMatA = new Float32Array(MAX_LIVING_AURORA_CURTAINS * 16);
    const auroraMatB = new Float32Array(MAX_LIVING_AURORA_CURTAINS * 16);
    const aA = writeLivingAuroraCurtainMatrices(worldA.grid, stateA, auroraMatA);
    const aB = writeLivingAuroraCurtainMatrices(worldB.grid, stateB, auroraMatB);
    expect(aA).toBe(aB);
    expect(aA).toBeGreaterThan(0);
    expect(Array.from(auroraMatA)).toEqual(Array.from(auroraMatB));
  });

  it('honors prefersReducedMotion with zero strobe flash, zero spring overshoot & static transforms', () => {
    const { grid, atmosphere, snow, geothermal, aeolian, weather } = buildStormAuroraWorld();
    const stormAurora = createLivingStormAuroraState(grid, {
      atmosphere,
      weather,
      aeolian,
      geothermal,
      snow,
    });

    triggerLightningStrikeBurst(grid, stormAurora, 0.94, {
      atmosphere,
      weather,
      aeolian,
      geothermal,
      snow,
      prefersReducedMotion: true,
    });

    for (let i = 0; i < 16; i += 1) {
      stepLivingStormAurora(grid, stormAurora, 0.08, {
        atmosphere,
        weather,
        aeolian,
        geothermal,
        snow,
        prefersReducedMotion: true,
      });
    }

    expect(stormAurora.flashIntensity01).toBe(0);
    expect(stormAurora.auroraVelocity.every((v) => v === 0)).toBe(true);
    expect(stormAurora.elapsedSimTime).toBe(0);

    const boltMat1 = new Float32Array(MAX_LIVING_LIGHTNING_BOLTS * 16);
    const boltMat2 = new Float32Array(MAX_LIVING_LIGHTNING_BOLTS * 16);
    const ringMat1 = new Float32Array(MAX_LIVING_STRIKE_RINGS * 16);
    const ringMat2 = new Float32Array(MAX_LIVING_STRIKE_RINGS * 16);
    const auroraMat1 = new Float32Array(MAX_LIVING_AURORA_CURTAINS * 16);
    const auroraMat2 = new Float32Array(MAX_LIVING_AURORA_CURTAINS * 16);

    const b1 = writeLivingLightningBoltMatrices(stormAurora, boltMat1, {
      prefersReducedMotion: true,
    });
    const r1 = writeLivingStrikeRingMatrices(stormAurora, ringMat1, {
      prefersReducedMotion: true,
    });
    const a1 = writeLivingAuroraCurtainMatrices(grid, stormAurora, auroraMat1, {
      prefersReducedMotion: true,
    });

    stormAurora.elapsedSimTime += 7.5;

    const b2 = writeLivingLightningBoltMatrices(stormAurora, boltMat2, {
      prefersReducedMotion: true,
    });
    const r2 = writeLivingStrikeRingMatrices(stormAurora, ringMat2, {
      prefersReducedMotion: true,
    });
    const a2 = writeLivingAuroraCurtainMatrices(grid, stormAurora, auroraMat2, {
      prefersReducedMotion: true,
    });

    expect(b1).toBe(b2);
    expect(r1).toBe(r2);
    expect(a1).toBe(a2);
    expect(b1).toBeGreaterThan(0);
    expect(a1).toBeGreaterThan(0);
    expect(Array.from(boltMat1)).toEqual(Array.from(boltMat2));
    expect(Array.from(ringMat1)).toEqual(Array.from(ringMat2));
    expect(Array.from(auroraMat1)).toEqual(Array.from(auroraMat2));
  });

  it('tints terrain vertex colors in-place for fulgurite crust & aurora ground glow without NaN', () => {
    const { grid, moisture, atmosphere, snow, geothermal, aeolian, weather } =
      buildStormAuroraWorld();
    const stormAurora = createLivingStormAuroraState(grid, {
      atmosphere,
      weather,
      aeolian,
      geothermal,
      snow,
    });
    triggerLightningStrikeBurst(grid, stormAurora, 0.95, {
      atmosphere,
      weather,
      aeolian,
      geothermal,
      snow,
    });

    const geometry = createDynamicTerrainGeometry(grid);
    syncTerrainNormalsAndColors({ geometry, grid, moistureGrid: moisture.moisture });

    const tinted = applyStormAuroraToTerrainColors({ geometry, grid, stormAurora });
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
    const { grid, atmosphere, snow, geothermal, aeolian, weather } = buildStormAuroraWorld();
    const stormAurora = createLivingStormAuroraState(grid, {
      atmosphere,
      weather,
      aeolian,
      geothermal,
      snow,
    });
    triggerLightningStrikeBurst(grid, stormAurora, 0.9, {
      atmosphere,
      weather,
      aeolian,
      geothermal,
      snow,
    });
    triggerAuroraSurge(grid, stormAurora, 0.88, {
      atmosphere,
      weather,
      aeolian,
      geothermal,
      snow,
    });

    const snapshot = createLivingStormAuroraSnapshot(stormAurora);
    expect(snapshot.schemaVersion).toBe(LIVING_STORM_AURORA_SCHEMA_VERSION);
    expect(snapshot.schemaVersion).toBe(2);
    expect(snapshot.totalLightningStrikes).toBe(1);
    expect(snapshot.totalAuroraSurges).toBe(1);

    const restored = createLivingStormAuroraState(grid, { seedEffects: false });
    expect(restoreLivingStormAuroraSnapshot(grid, restored, snapshot)).toBe(true);
    expect(restored.totalLightningStrikes).toBe(1);
    expect(restored.totalAuroraSurges).toBe(1);
    expect(restored.activeAuroraCount).toBeGreaterThan(0);
    expect(restored.fulguriteCellCount).toBeGreaterThan(0);

    // Reject invalid schema versions, mismatched dimensions & malformed base64
    expect(
      restoreLivingStormAuroraSnapshot(grid, restored, { ...snapshot, schemaVersion: 1 }),
    ).toBe(false);
    expect(restoreLivingStormAuroraSnapshot(grid, restored, { ...snapshot, width: 99 })).toBe(
      false,
    );
    expect(
      restoreLivingStormAuroraSnapshot(grid, restored, {
        ...snapshot,
        stormChargeB64: '!!!invalid',
      }),
    ).toBe(false);

    // Verify terrain storage schemaVersion 2 round-trip stays completely intact
    const compressed = compressLivingTerrainGrid(grid);
    expect(compressed.schemaVersion).toBe(2);
    const decompressed = decompressLivingTerrainGrid(compressed);
    expect(decompressed.ok).toBe(true);
    expect(decompressed.grid?.width).toBe(grid.width);
  });

  it('guards non-finite inputs, builds grounded composite geometries & disposes all Three.js resources cleanly', () => {
    const { grid, atmosphere, weather, aeolian, geothermal, snow } = buildStormAuroraWorld();
    const stormAurora = createLivingStormAuroraState(grid, {
      atmosphere,
      weather,
      aeolian,
      geothermal,
      snow,
    });

    expect(stepLivingStormAurora(grid, stormAurora, Number.NaN)).toBe(false);
    expect(stepLivingStormAurora(grid, stormAurora, -0.5)).toBe(false);
    expect(stepLivingStormAurora(grid, stormAurora, Number.POSITIVE_INFINITY)).toBe(false);
    expect(writeLivingLightningBoltMatrices(stormAurora, new Float32Array(4))).toBe(0);
    expect(writeLivingStrikeRingMatrices(stormAurora, new Float32Array(4))).toBe(0);
    expect(writeLivingAuroraCurtainMatrices(grid, stormAurora, new Float32Array(4))).toBe(0);

    const boltGeo = createStormLightningBoltGeometry();
    const ringGeo = createLightningGroundRingGeometry();
    const auroraGeo = createAuroraRibbonCurtainGeometry();

    for (const geo of [boltGeo, ringGeo, auroraGeo]) {
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      const col = geo.getAttribute('color') as THREE.BufferAttribute;
      const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
      expect(pos.count).toBeGreaterThan(24);
      expect(col.count).toBe(pos.count);
      expect(norm.count).toBe(pos.count);
      for (let i = 0; i < pos.array.length; i += 1) {
        expect(Number.isFinite(pos.array[i])).toBe(true);
      }
      // Lightning bolts & ground rings sit cleanly at y >= 0
      if (geo === boltGeo || geo === ringGeo) {
        for (let i = 1; i < pos.array.length; i += 3) {
          expect(pos.array[i]).toBeGreaterThanOrEqual(-1e-6);
        }
      }
    }

    const boltSpy = vi.spyOn(boltGeo, 'dispose');
    const ringSpy = vi.spyOn(ringGeo, 'dispose');
    const auroraSpy = vi.spyOn(auroraGeo, 'dispose');
    disposeLivingStormAuroraResources(boltGeo, ringGeo, auroraGeo, null, undefined);
    expect(boltSpy).toHaveBeenCalledTimes(1);
    expect(ringSpy).toHaveBeenCalledTimes(1);
    expect(auroraSpy).toHaveBeenCalledTimes(1);

    resetLivingStormAuroraState(stormAurora);
    expect(stormAurora.activeBoltCount).toBe(0);
    expect(stormAurora.activeRingCount).toBe(0);
    expect(stormAurora.activeAuroraCount).toBe(0);

    disposeLivingStormAuroraState(stormAurora);
    expect(sampleLivingStormAuroraSummary(stormAurora).activeAuroraCount).toBe(0);
    expect(sampleLivingStormAuroraSummary(null).activeAuroraCount).toBe(0);
  });
});
