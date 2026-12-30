import { describe, expect, it } from 'vitest';
import {
  createLivingTerrainGrid,
  recomputeTerrainSlopesAndSoil,
  setTerrainHeight,
} from '../livingTerrainGridEngine';
import {
  createLivingWaterFlowState,
  setLivingWaterDepth,
  stepLivingWaterFlow,
} from '../livingWaterFlowEngine';
import {
  selectDistinctWaterfallSpoutIndices,
  writeWaterfallRibbonMatrices,
} from '../waterfallRibbonEngine';
import {
  FALLING_STREAKS_PER_WATERFALL,
  FOAM_PARTICLES_PER_WATERFALL,
  MIST_PARTICLES_PER_WATERFALL,
  writeWaterfallFallingStreakMatrices,
  writeWaterfallFoamMatrices,
  writeWaterfallMistMatrices,
} from '../waterfallImpactParticlesEngine';
import {
  createLivingWeatherCloudsState,
  disposeLivingWeatherCloudsState,
  stepLivingWeatherClouds,
  triggerWeatherCloudburst,
} from '../livingWeatherCloudsEngine';
import {
  createLivingTectonicVolcanismState,
  disposeLivingVolcanismState,
} from '../livingTectonicVolcanismEngine';
import {
  createLivingCrystalGeodeState,
  disposeLivingCrystalGeodeState,
  writeLivingCrystalClusterMatrices,
  writeLivingCrystalMoteMatrices,
  writeLivingGeodeBowlMatrices,
} from '../livingCrystalGeodeEngine';
import {
  createLivingAeolianWindState,
  disposeLivingAeolianWindState,
} from '../livingAeolianWindEngine';
import {
  createLivingMangroveEstuaryState,
  disposeLivingMangroveEstuaryState,
} from '../livingMangroveEstuaryEngine';
import {
  createLivingCoralReefState,
  disposeLivingCoralReefState,
} from '../livingCoralReefEngine';
import {
  createLivingGlacierIcefieldState,
  disposeLivingGlacierIcefieldState,
} from '../livingGlacierIcefieldEngine';
import {
  createLivingGeothermalVentsState,
  disposeLivingGeothermalVentsState,
} from '../livingGeothermalVentsEngine';
import {
  createLivingSoilMoistureState,
  disposeLivingSoilMoistureState,
  GRASS_TUFTS_PER_CELL,
  MAX_SHORELINE_FLORA_CELLS,
  setLivingSoilMoisture,
  stepLivingSoilMoisture,
  writeLushGrassTuftMatrices,
  writeShorelineBlossomMatrices,
} from '../livingSoilMoistureEngine';
import {
  createLivingForestGroveState,
  disposeLivingForestGroveState,
  MAX_LIVING_FOREST_TREES,
  stepLivingForestGrove,
  writeLivingForestBroadleafCanopyMatrices,
  writeLivingForestTrunkMatrices,
} from '../livingForestGroveEngine';
import { createLivingSnowAccumulationState, disposeLivingSnowAccumulationState } from '../livingSnowAccumulationEngine';
import { createLivingHydraulicErosionState, disposeLivingHydraulicErosionState } from '../livingHydraulicErosionEngine';
import {
  createLivingAtmosphereState,
  disposeLivingAtmosphereState,
  LIVING_ATMOSPHERE_PRESETS,
} from '../livingAtmosphereLightingEngine';
import { createLivingStormAuroraState, disposeLivingStormAuroraState } from '../livingStormAuroraEngine';
import {
  constrainAeolianToPreviewZone,
  constrainCoralReefToPreviewZone,
  constrainCrystalGeodesToPreviewZone,
  constrainGeothermalToPreviewZone,
  constrainGlacierToPreviewZone,
  constrainMangrovesToPreviewZone,
  constrainVolcanismToPreviewZone,
  DEFAULT_PREVIEW_SYSTEM_TOGGLES,
  getPreviewLayerScaleMultiplier,
  PREVIEW_FLORA_WATER_CLEARANCE,
  PREVIEW_LAKE_WATER_LEVEL,
  PREVIEW_LAYER_ZONES,
  PREVIEW_MAX_WATERFALL_SPOUTS,
  PREVIEW_WATERFALL_SPOUT_CELLS,
  sampleBilinearTerrainHeight,
  sampleBilinearWaterSurfaceY,
  sampleCellMaxNeighborDrop,
  sculptCuratedPreviewTerrain,
} from '../terraformingPreviewZoning';
import {
  createTerrainSkirtGeometry,
  disposeDynamicTerrainGeometry,
  syncTerrainSkirtTopEdge,
} from '../livingTerrainMeshEngine';
import {
  compressLivingTerrainGrid,
  decompressLivingTerrainGrid,
} from '../livingTerrainStorageEngine';

function createBasePreviewGridAndFlow() {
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
  return { grid, flow };
}

describe('terraformingPreviewZoning & visual layout safeguards', () => {
  it('sculpts deterministic curated terrain with 3 cliff spillway notches and primed lagoon', () => {
    const a = createBasePreviewGridAndFlow();
    const b = createBasePreviewGridAndFlow();

    expect(Array.from(a.grid.heights)).toEqual(Array.from(b.grid.heights));
    expect(Array.from(a.flow.waterDepth)).toEqual(Array.from(b.flow.waterDepth));

    for (let i = 0; i < a.grid.heights.length; i += 1) {
      expect(Number.isFinite(a.grid.heights[i])).toBe(true);
      expect(a.grid.heights[i]).toBeGreaterThanOrEqual(0);
    }

    // All 3 designated waterfall spillway notches have steep cliff drops into lower plunge cells
    for (const [nx, nz] of PREVIEW_WATERFALL_SPOUT_CELLS) {
      expect(sampleCellMaxNeighborDrop(a.grid, nx, nz)).toBeGreaterThan(3.0);
    }

    // Non-notch rim cells between notches remain higher than notch rims (preventing a curtain wall)
    expect(a.grid.heights[10 * 24 + 14]).toBeGreaterThan(a.grid.heights[9 * 24 + 14] + 1.0);
    expect(a.grid.heights[11 * 24 + 14]).toBeGreaterThan(a.grid.heights[12 * 24 + 14] + 1.0);

    // Lower eastern lagoon has positive primed water depth
    expect(a.flow.waterDepth[13 * 24 + 18]).toBeGreaterThan(0.15);
  });

  it('caps continuous cliff waterfalls to at most 2–3 distinct spaced spouts without breaking default mode', () => {
    const grid = createLivingTerrainGrid({
      width: 24,
      height: 24,
      cellSize: 1.15,
      minHeight: 0,
      maxHeight: 12,
      initialHeight: 0,
    });
    const flow = createLivingWaterFlowState(grid);

    // Construct an artificial 10-cell continuous cliff wall of waterfall crowns
    for (let z = 6; z <= 15; z += 1) {
      setTerrainHeight(grid, 12, z, 6.0);
      setTerrainHeight(grid, 13, z, 1.0);
      setLivingWaterDepth(flow, 12, z, 0.25 + (z % 3) * 0.08);
      const idx = z - 6;
      flow.waterfallCrownX[idx] = 12;
      flow.waterfallCrownZ[idx] = z;
      flow.waterfallLowerCellX[idx] = 13;
      flow.waterfallLowerCellZ[idx] = z;
    }
    flow.waterfallCrownCount = 10;
    recomputeTerrainSlopesAndSoil(grid);

    const out = new Int32Array(10);
    const selected = selectDistinctWaterfallSpoutIndices(grid, flow, out, PREVIEW_MAX_WATERFALL_SPOUTS, 2);
    expect(selected).toBeGreaterThanOrEqual(2);
    expect(selected).toBeLessThanOrEqual(PREVIEW_MAX_WATERFALL_SPOUTS);

    // Every pair of selected spouts respects min spacing >= 2 cells
    for (let i = 0; i < selected; i += 1) {
      for (let j = i + 1; j < selected; j += 1) {
        const dx = flow.waterfallCrownX[out[i]] - flow.waterfallCrownX[out[j]];
        const dz = flow.waterfallCrownZ[out[i]] - flow.waterfallCrownZ[out[j]];
        expect(Math.hypot(dx, dz)).toBeGreaterThanOrEqual(2);
      }
    }

    // Ribbon & impact writers honor maxSpouts cap and emit finite matrices
    const ribbonBuf = new Float32Array(24 * 16);
    const cappedRibbons = writeWaterfallRibbonMatrices(grid, flow, ribbonBuf, {
      maxSpouts: PREVIEW_MAX_WATERFALL_SPOUTS,
      minSpoutSpacingCells: 2,
      ribbonWidthScale: 0.78,
    });
    expect(cappedRibbons).toBe(selected);
    for (let i = 0; i < cappedRibbons * 16; i += 1) {
      expect(Number.isFinite(ribbonBuf[i])).toBe(true);
    }

    // Default behavior (without maxSpouts) remains backwards-compatible
    const uncappedRibbons = writeWaterfallRibbonMatrices(grid, flow, ribbonBuf);
    expect(uncappedRibbons).toBe(10);

    const foamBuf = new Float32Array(24 * FOAM_PARTICLES_PER_WATERFALL * 16);
    const mistBuf = new Float32Array(24 * MIST_PARTICLES_PER_WATERFALL * 16);
    const streakBuf = new Float32Array(24 * FALLING_STREAKS_PER_WATERFALL * 16);
    const impactOpts = { maxSpouts: PREVIEW_MAX_WATERFALL_SPOUTS, minSpoutSpacingCells: 2 };

    const foamCount = writeWaterfallFoamMatrices(grid, flow, foamBuf, 1.2, impactOpts);
    const mistCount = writeWaterfallMistMatrices(grid, flow, mistBuf, 1.2, impactOpts);
    const streakCount = writeWaterfallFallingStreakMatrices(grid, flow, streakBuf, 1.2, impactOpts);

    expect(foamCount).toBe(selected * FOAM_PARTICLES_PER_WATERFALL);
    expect(mistCount).toBe(selected * MIST_PARTICLES_PER_WATERFALL);
    expect(streakCount).toBe(selected * FALLING_STREAKS_PER_WATERFALL);
  });

  it('computes accurate bilinear terrain height & water surface Y with non-finite guards', () => {
    const grid = createLivingTerrainGrid({
      width: 8,
      height: 8,
      cellSize: 1,
      minHeight: 0,
      maxHeight: 10,
      initialHeight: 0,
    });
    const flow = createLivingWaterFlowState(grid);

    // Ramp along X: height(x, z) = x
    for (let z = 0; z < 8; z += 1) {
      for (let x = 0; x < 8; x += 1) {
        setTerrainHeight(grid, x, z, x);
        setLivingWaterDepth(flow, x, z, 0.5);
      }
    }

    // Midpoint between cell x=3 (worldX=-0.5) and cell x=4 (worldX=+0.5) is worldX=0 -> height = 3.5
    const midTerrainY = sampleBilinearTerrainHeight(grid, 0, 0);
    expect(midTerrainY).toBeCloseTo(3.5, 4);

    const midWaterY = sampleBilinearWaterSurfaceY(grid, flow, 0, 0);
    expect(midWaterY).toBeCloseTo(4.0, 4);

    // Non-finite inputs return safe finite fallbacks (never NaN/Infinity)
    expect(sampleBilinearTerrainHeight(grid, Number.NaN, 0)).toBe(0);
    expect(sampleBilinearTerrainHeight(grid, Number.POSITIVE_INFINITY, -1)).toBe(0);
    expect(sampleBilinearWaterSurfaceY(grid, flow, Number.NaN, Number.NEGATIVE_INFINITY)).toBe(0);
    expect(sampleCellMaxNeighborDrop(grid, Number.NaN, 2)).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(sampleCellMaxNeighborDrop(grid, 999, -999))).toBe(true);
  });

  it('seats weather rain ripples strictly on surface height and suppresses cliff-edge floating discs', () => {
    const { grid, flow } = createBasePreviewGridAndFlow();
    const moisture = createLivingSoilMoistureState(grid);
    const atmosphere = createLivingAtmosphereState(grid, 'amber_sunset');
    const snow = createLivingSnowAccumulationState(grid);
    const geothermal = createLivingGeothermalVentsState(grid, { enabled: false });
    const aeolian = createLivingAeolianWindState(grid, { enabled: false });
    const weather = createLivingWeatherCloudsState(grid, {
      enabled: true,
      seedClouds: true,
      flow,
      geothermal,
      aeolian,
    });

    triggerWeatherCloudburst(grid, weather, 0.95, {
      flow,
      moisture,
      atmosphere,
      snow,
      geothermal,
      aeolian,
    });
    stepLivingWeatherClouds(grid, weather, 0.25, {
      flow,
      moisture,
      atmosphere,
      snow,
      geothermal,
      aeolian,
    });

    for (let i = 0; i < weather.activeRippleCount; i += 1) {
      const rx = weather.rippleX[i];
      const ry = weather.rippleY[i];
      const rz = weather.rippleZ[i];
      const expectedSurface = sampleBilinearWaterSurfaceY(grid, flow, rx, rz);
      expect(Number.isFinite(ry)).toBe(true);
      // Every ripple sits flush (within ~0.04 units) on the true terrain/water surface
      expect(Math.abs(ry - expectedSurface)).toBeLessThan(0.06);
    }

    disposeLivingWeatherCloudsState(weather);
    disposeLivingAeolianWindState(aeolian);
    disposeLivingGeothermalVentsState(geothermal);
    disposeLivingSnowAccumulationState(snow);
    disposeLivingAtmosphereState(atmosphere);
    disposeLivingSoilMoistureState(moisture);
  });

  it('enforces non-overlapping spatial zones and realistic 0.4–0.6x scale for volcanism & crystal geodes', () => {
    const volcanismScale = getPreviewLayerScaleMultiplier('volcanism');
    const geodeScale = getPreviewLayerScaleMultiplier('crystalGeode');
    expect(volcanismScale).toBeGreaterThanOrEqual(0.4);
    expect(volcanismScale).toBeLessThanOrEqual(0.6);
    expect(geodeScale).toBeGreaterThanOrEqual(0.4);
    expect(geodeScale).toBeLessThanOrEqual(0.6);

    // Distinct upland & dry zones must not overlap in X/Z bounding boxes
    const disjointZones = [
      PREVIEW_LAYER_ZONES.volcanism,
      PREVIEW_LAYER_ZONES.crystalGeode,
      PREVIEW_LAYER_ZONES.glacierIcefield,
      PREVIEW_LAYER_ZONES.geothermal,
      PREVIEW_LAYER_ZONES.aeolian,
      PREVIEW_LAYER_ZONES.coralReef,
    ];
    for (let i = 0; i < disjointZones.length; i += 1) {
      for (let j = i + 1; j < disjointZones.length; j += 1) {
        const a = disjointZones[i];
        const b = disjointZones[j];
        const overlapsX = a.minX <= b.maxX && b.minX <= a.maxX;
        const overlapsZ = a.minZ <= b.maxZ && b.minZ <= a.maxZ;
        expect(overlapsX && overlapsZ).toBe(false);
      }
    }

    const { grid, flow } = createBasePreviewGridAndFlow();
    for (let i = 0; i < 6; i += 1) {
      stepLivingWaterFlow(grid, flow, 0.08);
    }

    const moisture = createLivingSoilMoistureState(grid);
    const snow = createLivingSnowAccumulationState(grid);
    const erosion = createLivingHydraulicErosionState(grid);
    const atmosphere = createLivingAtmosphereState(grid, 'amber_sunset');
    const geothermal = createLivingGeothermalVentsState(grid, { enabled: false, flow });
    const aeolian = createLivingAeolianWindState(grid, { enabled: false, flow });
    const weather = createLivingWeatherCloudsState(grid, { enabled: false, flow, geothermal, aeolian });
    const stormAurora = createLivingStormAuroraState(grid, { enabled: false, atmosphere, weather, aeolian, geothermal, snow });
    const volcanism = createLivingTectonicVolcanismState(grid, { enabled: false, flow, geothermal });
    const crystalGeode = createLivingCrystalGeodeState(grid, { enabled: false, erosion, geothermal, stormAurora, volcanism });
    const coralReef = createLivingCoralReefState(grid, { enabled: false, flow, moisture, crystalGeode, volcanism });
    const mangrove = createLivingMangroveEstuaryState(grid, { enabled: true, flow, moisture, coralReef });
    const glacier = createLivingGlacierIcefieldState(grid, { enabled: false, snow, erosion, geothermal, volcanism });

    constrainVolcanismToPreviewZone(grid, volcanism);
    constrainCrystalGeodesToPreviewZone(grid, crystalGeode);
    constrainAeolianToPreviewZone(grid, aeolian, flow);
    constrainMangrovesToPreviewZone(grid, mangrove, flow);
    constrainCoralReefToPreviewZone(grid, coralReef, flow);
    constrainGlacierToPreviewZone(grid, glacier);
    constrainGeothermalToPreviewZone(grid, geothermal, flow);

    // Every active feature lies strictly inside its zone bounds
    expect(volcanism.activeVentCount).toBeGreaterThan(0);
    for (let i = 0; i < volcanism.activeVentCount; i += 1) {
      expect(volcanism.ventCellX[i]).toBeGreaterThanOrEqual(PREVIEW_LAYER_ZONES.volcanism.minX);
      expect(volcanism.ventCellX[i]).toBeLessThanOrEqual(PREVIEW_LAYER_ZONES.volcanism.maxX);
      expect(volcanism.ventCellZ[i]).toBeGreaterThanOrEqual(PREVIEW_LAYER_ZONES.volcanism.minZ);
      expect(volcanism.ventCellZ[i]).toBeLessThanOrEqual(PREVIEW_LAYER_ZONES.volcanism.maxZ);
    }

    expect(crystalGeode.activeGeodeCount).toBeGreaterThan(0);
    for (let i = 0; i < crystalGeode.activeGeodeCount; i += 1) {
      expect(crystalGeode.geodeCellX[i]).toBeGreaterThanOrEqual(PREVIEW_LAYER_ZONES.crystalGeode.minX);
      expect(crystalGeode.geodeCellX[i]).toBeLessThanOrEqual(PREVIEW_LAYER_ZONES.crystalGeode.maxX);
      expect(crystalGeode.geodeCellZ[i]).toBeGreaterThanOrEqual(PREVIEW_LAYER_ZONES.crystalGeode.minZ);
      expect(crystalGeode.geodeCellZ[i]).toBeLessThanOrEqual(PREVIEW_LAYER_ZONES.crystalGeode.maxZ);
    }

    expect(aeolian.activeDuneCount).toBeGreaterThan(0);
    for (let i = 0; i < aeolian.activeDuneCount; i += 1) {
      expect(aeolian.activeDuneCellX[i]).toBeGreaterThanOrEqual(PREVIEW_LAYER_ZONES.aeolian.minX);
      expect(aeolian.activeDuneCellX[i]).toBeLessThanOrEqual(PREVIEW_LAYER_ZONES.aeolian.maxX);
      expect(aeolian.activeDuneCellZ[i]).toBeGreaterThanOrEqual(PREVIEW_LAYER_ZONES.aeolian.minZ);
      expect(aeolian.activeDuneCellZ[i]).toBeLessThanOrEqual(PREVIEW_LAYER_ZONES.aeolian.maxZ);
    }

    expect(mangrove.activeTreeCount).toBeGreaterThan(0);
    for (let i = 0; i < mangrove.activeTreeCount; i += 1) {
      expect(mangrove.treeCellX[i]).toBeGreaterThanOrEqual(PREVIEW_LAYER_ZONES.mangroveEstuary.minX);
      expect(mangrove.treeCellX[i]).toBeLessThanOrEqual(PREVIEW_LAYER_ZONES.mangroveEstuary.maxX);
      expect(mangrove.treeCellZ[i]).toBeGreaterThanOrEqual(PREVIEW_LAYER_ZONES.mangroveEstuary.minZ);
      expect(mangrove.treeCellZ[i]).toBeLessThanOrEqual(PREVIEW_LAYER_ZONES.mangroveEstuary.maxZ);
    }

    expect(coralReef.activeClusterCount).toBeGreaterThan(0);
    for (let i = 0; i < coralReef.activeClusterCount; i += 1) {
      const cx = coralReef.clusterCellX[i];
      const cz = coralReef.clusterCellZ[i];
      expect(cx).toBeGreaterThanOrEqual(PREVIEW_LAYER_ZONES.coralReef.minX);
      expect(cx).toBeLessThanOrEqual(PREVIEW_LAYER_ZONES.coralReef.maxX);
      expect(cz).toBeGreaterThanOrEqual(PREVIEW_LAYER_ZONES.coralReef.minZ);
      expect(cz).toBeLessThanOrEqual(PREVIEW_LAYER_ZONES.coralReef.maxZ);
      expect(flow.waterDepth[cz * grid.width + cx]).toBeGreaterThanOrEqual(0.08);
    }

    expect(glacier.activeFormationCount).toBeGreaterThan(0);
    expect(geothermal.activeVentCount).toBeGreaterThan(0);

    disposeLivingGlacierIcefieldState(glacier);
    disposeLivingMangroveEstuaryState(mangrove);
    disposeLivingCoralReefState(coralReef);
    disposeLivingCrystalGeodeState(crystalGeode);
    disposeLivingVolcanismState(volcanism);
    disposeLivingStormAuroraState(stormAurora);
    disposeLivingWeatherCloudsState(weather);
    disposeLivingAeolianWindState(aeolian);
    disposeLivingGeothermalVentsState(geothermal);
    disposeLivingAtmosphereState(atmosphere);
    disposeLivingHydraulicErosionState(erosion);
    disposeLivingSnowAccumulationState(snow);
    disposeLivingSoilMoistureState(moisture);
  });

  it('starts preview in a clean, uncluttered default state rather than enabling all 12 systems', () => {
    const enabledKeys = Object.entries(DEFAULT_PREVIEW_SYSTEM_TOGGLES)
      .filter(([, isOn]) => isOn)
      .map(([key]) => key);

    expect(enabledKeys.length).toBeLessThanOrEqual(3);
    expect(DEFAULT_PREVIEW_SYSTEM_TOGGLES.erosion).toBe(true);
    expect(DEFAULT_PREVIEW_SYSTEM_TOGGLES.mangroveEstuary).toBe(true);
    expect(DEFAULT_PREVIEW_SYSTEM_TOGGLES.volcanism).toBe(false);
    expect(DEFAULT_PREVIEW_SYSTEM_TOGGLES.crystalGeode).toBe(false);
    expect(DEFAULT_PREVIEW_SYSTEM_TOGGLES.glacierIcefield).toBe(false);
    expect(DEFAULT_PREVIEW_SYSTEM_TOGGLES.stormAurora).toBe(false);
    expect(DEFAULT_PREVIEW_SYSTEM_TOGGLES.weather).toBe(false);
  });

  it('preserves schemaVersion: 2 terrain persistence round-trip on sculpted preview terrain', () => {
    const { grid } = createBasePreviewGridAndFlow();
    const compressed = compressLivingTerrainGrid(grid);
    expect(compressed.schemaVersion).toBe(2);
    const restored = decompressLivingTerrainGrid(compressed);
    expect(restored.ok).toBe(true);
    expect(restored.grid).not.toBeNull();
    expect(restored.grid!.width).toBe(grid.width);
    expect(restored.grid!.height).toBe(grid.height);
    for (let i = 0; i < grid.heights.length; i += 1) {
      expect(restored.grid!.heights[i]).toBeCloseTo(grid.heights[i], 1);
    }
  });

  it('prevents burned-out waterfall base hotspot lighting and offsets waterfall ribbons cleanly clear of cliff rock', () => {
    // Soft waterfall base light prevents blown-out white glare while preserving night > sunset > day ordering
    expect(LIVING_ATMOSPHERE_PRESETS.golden_day.springGlowIntensity).toBeLessThan(2);
    expect(LIVING_ATMOSPHERE_PRESETS.amber_sunset.springGlowIntensity).toBeLessThan(2);
    expect(LIVING_ATMOSPHERE_PRESETS.snowy_night.springGlowIntensity).toBeLessThan(2);
    expect(LIVING_ATMOSPHERE_PRESETS.snowy_night.springGlowIntensity).toBeGreaterThan(
      LIVING_ATMOSPHERE_PRESETS.amber_sunset.springGlowIntensity,
    );
    expect(LIVING_ATMOSPHERE_PRESETS.amber_sunset.springGlowIntensity).toBeGreaterThan(
      LIVING_ATMOSPHERE_PRESETS.golden_day.springGlowIntensity,
    );

    const { grid, flow } = createBasePreviewGridAndFlow();
    for (let i = 0; i < 6; i += 1) {
      stepLivingWaterFlow(grid, flow, 0.08);
    }
    const baseBuf = new Float32Array(16 * 8);
    const offsetBuf = new Float32Array(16 * 8);
    const baseCount = writeWaterfallRibbonMatrices(grid, flow, baseBuf, {
      maxSpouts: PREVIEW_MAX_WATERFALL_SPOUTS,
      minSpoutSpacingCells: 2,
      ribbonWidthScale: 0.78,
    });
    const offsetCount = writeWaterfallRibbonMatrices(grid, flow, offsetBuf, {
      maxSpouts: PREVIEW_MAX_WATERFALL_SPOUTS,
      minSpoutSpacingCells: 2,
      ribbonWidthScale: 0.78,
      cliffForwardOffset: 0.16,
      verticalOverlap: 0.24,
    });

    expect(baseCount).toBeGreaterThan(0);
    expect(offsetCount).toBe(baseCount);
    // Outward offset moves ribbon clear of cliff face and increases vertical overlap
    expect(offsetBuf[5]).toBeGreaterThan(baseBuf[5]);
    const dx = offsetBuf[12] - baseBuf[12];
    const dz = offsetBuf[14] - baseBuf[14];
    expect(Math.hypot(dx, dz)).toBeGreaterThan(0.1);
    for (let i = 0; i < offsetCount * 16; i += 1) {
      expect(Number.isFinite(offsetBuf[i])).toBe(true);
    }
  });

  it('strictly enforces terrainHeight > waterLevel + 0.15 across shoreline grass, blossoms, forest groves, and mangroves', () => {
    const { grid, flow } = createBasePreviewGridAndFlow();
    for (let i = 0; i < 6; i += 1) {
      stepLivingWaterFlow(grid, flow, 0.08);
    }

    const moisture = createLivingSoilMoistureState(grid);
    const forest = createLivingForestGroveState(grid);
    // Saturate the entire grid to stress-test underwater exclusion
    for (let z = 0; z < grid.height; z += 1) {
      for (let x = 0; x < grid.width; x += 1) {
        setLivingSoilMoisture(moisture, x, z, 0.95);
      }
    }

    const floraOpts = {
      waterLevel: PREVIEW_LAKE_WATER_LEVEL,
      minTerrainAboveWaterMargin: PREVIEW_FLORA_WATER_CLEARANCE,
    };
    for (let i = 0; i < 35; i += 1) {
      stepLivingSoilMoisture(grid, flow, moisture, 0.08, floraOpts);
      stepLivingForestGrove(grid, flow, moisture, forest, 0.08, floraOpts);
    }

    const minDryY = PREVIEW_LAKE_WATER_LEVEL + PREVIEW_FLORA_WATER_CLEARANCE;
    expect(moisture.floraCount).toBeGreaterThan(0);
    for (let i = 0; i < moisture.floraCount; i += 1) {
      const fx = moisture.floraCellX[i];
      const fz = moisture.floraCellZ[i];
      const idx = fz * grid.width + fx;
      expect(grid.heights[idx]).toBeGreaterThan(minDryY);
      expect(flow.waterDepth[idx]).toBeLessThanOrEqual(0.005);
    }

    // Verify jittered grass tufts, blossoms, and trees also stay strictly above waterLevel + 0.15
    const grassBuf = new Float32Array(MAX_SHORELINE_FLORA_CELLS * GRASS_TUFTS_PER_CELL * 16);
    const blossomBuf = new Float32Array(MAX_SHORELINE_FLORA_CELLS * 16);
    const trunkBuf = new Float32Array(MAX_LIVING_FOREST_TREES * 16);
    const canopyBuf = new Float32Array(MAX_LIVING_FOREST_TREES * 16);
    const writeOpts = {
      flow,
      waterLevel: PREVIEW_LAKE_WATER_LEVEL,
      minTerrainAboveWaterMargin: PREVIEW_FLORA_WATER_CLEARANCE,
      prefersReducedMotion: true,
    };

    const grassCount = writeLushGrassTuftMatrices(grid, moisture, grassBuf, 1.0, writeOpts);
    const blossomCount = writeShorelineBlossomMatrices(grid, moisture, blossomBuf, 1.0, writeOpts);
    const trunkCount = writeLivingForestTrunkMatrices(grid, forest, trunkBuf, 1.0, writeOpts);
    const canopyCount = writeLivingForestBroadleafCanopyMatrices(grid, forest, canopyBuf, 1.0, writeOpts);

    expect(grassCount).toBeGreaterThan(0);
    for (let i = 0; i < grassCount; i += 1) {
      const wx = grassBuf[i * 16 + 12];
      const wz = grassBuf[i * 16 + 14];
      const groundY = sampleBilinearTerrainHeight(grid, wx, wz);
      expect(groundY).toBeGreaterThan(minDryY);
    }
    for (let i = 0; i < blossomCount; i += 1) {
      const wx = blossomBuf[i * 16 + 12];
      const wz = blossomBuf[i * 16 + 14];
      const groundY = sampleBilinearTerrainHeight(grid, wx, wz);
      expect(groundY).toBeGreaterThan(minDryY);
    }
    for (let i = 0; i < trunkCount; i += 1) {
      const wx = trunkBuf[i * 16 + 12];
      const wz = trunkBuf[i * 16 + 14];
      const groundY = sampleBilinearTerrainHeight(grid, wx, wz);
      expect(groundY).toBeGreaterThan(minDryY);
    }
    expect(canopyCount).toBeLessThanOrEqual(trunkCount);

    // Coastal mangroves also stay strictly above waterLevel + 0.15
    const mangrove = createLivingMangroveEstuaryState(grid, { enabled: true, flow, moisture });
    constrainMangrovesToPreviewZone(grid, mangrove, flow);
    expect(mangrove.activeTreeCount).toBeGreaterThan(0);
    for (let i = 0; i < mangrove.activeTreeCount; i += 1) {
      const idx = mangrove.treeCellZ[i] * grid.width + mangrove.treeCellX[i];
      expect(grid.heights[idx]).toBeGreaterThan(minDryY);
      expect(flow.waterDepth[idx]).toBeLessThanOrEqual(0.005);
    }

    disposeLivingMangroveEstuaryState(mangrove);
    disposeLivingForestGroveState(forest);
    disposeLivingSoilMoistureState(moisture);
  });

  it('tightly contains the upper pool rim and builds a finite, syncable, disposable rocky Terrain Skirt', () => {
    const { grid } = createBasePreviewGridAndFlow();

    // West & North rock rim walls around the compacted upper spring pool are solidly raised (>= 6.0)
    expect(grid.heights[10 * 24 + 10]).toBeGreaterThanOrEqual(6.0);
    expect(grid.heights[8 * 24 + 11]).toBeGreaterThanOrEqual(6.0);
    expect(grid.heights[8 * 24 + 12]).toBeGreaterThanOrEqual(6.0);

    const skirtGeo = createTerrainSkirtGeometry(grid, -4.0);
    const posAttr = skirtGeo.getAttribute('position');
    const colAttr = skirtGeo.getAttribute('color');
    expect(posAttr).toBeDefined();
    expect(colAttr).toBeDefined();
    expect(posAttr.count).toBe((grid.width * 2 + grid.height * 2) * 2 + 4);
    expect((posAttr.array as Float32Array).every(Number.isFinite)).toBe(true);
    expect(skirtGeo.boundingBox?.min.y).toBeCloseTo(-4.0, 4);

    // Top-edge sync updates perimeter height deterministically with zero NaN
    setTerrainHeight(grid, 0, 0, 3.25);
    const synced = syncTerrainSkirtTopEdge(skirtGeo, grid);
    expect(synced).toBe(grid.width * 2 + grid.height * 2);
    expect((posAttr.array as Float32Array)[1]).toBeCloseTo(3.25, 4);

    // Non-finite bottomY guard
    const guardedSkirt = createTerrainSkirtGeometry(grid, Number.NaN);
    expect((guardedSkirt.getAttribute('position').array as Float32Array).every(Number.isFinite)).toBe(true);

    disposeDynamicTerrainGeometry(skirtGeo);
    disposeDynamicTerrainGeometry(guardedSkirt);
  });

  it('emits zero crystal geode matrices when disabled in default preview state', () => {
    const { grid } = createBasePreviewGridAndFlow();
    const crystalGeode = createLivingCrystalGeodeState(grid, {
      enabled: DEFAULT_PREVIEW_SYSTEM_TOGGLES.crystalGeode,
      seedGeodes: true,
    });
    constrainCrystalGeodesToPreviewZone(grid, crystalGeode);

    expect(crystalGeode.enabled).toBe(false);
    const buf = new Float32Array(16 * 32);
    expect(writeLivingCrystalClusterMatrices(grid, crystalGeode, buf)).toBe(0);
    expect(writeLivingGeodeBowlMatrices(grid, crystalGeode, buf)).toBe(0);
    expect(writeLivingCrystalMoteMatrices(crystalGeode, buf)).toBe(0);

    disposeLivingCrystalGeodeState(crystalGeode);
  });
});
