import { describe, expect, it } from 'vitest';
import {
  BIOME_BRUSH_SIZES,
  BIOME_CLIMATE_LABEL_FA_BY_ID,
  BIOME_SCULPT_CATEGORIES,
  BIOME_SCULPT_SCHEMA_VERSION,
  BIOME_SCULPT_TOOL_IDS,
  BIOME_SCULPT_TOOLS,
  MAX_BIOME_UNDO_STEPS,
  VILLAGE_SAFE_ZONE_FEEDBACK_FA,
  applyBiomeSculptTool,
  buildBiomeSculptSaveMetaV2,
  classifyBiomeSculptCellClimate,
  clearBiomeSculptUndoStack,
  createBiomeSculptFieldState,
  disposeBiomeSculptFieldState,
  getBiomeBrushRadiusForSize,
  getBiomeToolsForCategory,
  isPointInsideVillageSafeZone,
  mapBiomeToolToLegacySculptTool,
  resolveBiomeClimateCode,
  resolveBiomeClimateLabelFa,
  resolveBiomeSculptHintFa,
  sanitizeBiomeSculptToolId,
  syncBiomeStrokeToTakvinAiZeroAlloc,
  undoLastBiomeSculpt,
  type BiomeSculptToolId,
  type EcosystemCellSyncTarget,
} from '../terraformingBiomeSculptEngine';
import { createLivingTerrainGrid, TERRAIN_SOIL_TYPE } from '../livingTerrainGridEngine';
import { createLivingWaterFlowState } from '../livingWaterFlowEngine';
import { createLivingSoilMoistureState } from '../livingSoilMoistureEngine';
import { createLivingSnowAccumulationState } from '../livingSnowAccumulationEngine';
import { createLivingSpringPlacementState } from '../livingSpringPlacementEngine';
import {
  createFluidHazardHeightfieldState,
  stepFluidHeightfieldInto,
} from '../fluidHazardHeightfieldEngine';
import { KOPPEN_CLIMATE_IDS } from '../takvinAi/koppenClimateEngine';
import { createGridCellOut } from '../takvinAi/takvinWorldAdapter';
import { SPATIAL_BUFFER_LEN, type SensoryFeedbackSignal } from '../takvinAi/types';

function createTestWorld(size = 24, baseHeight = 2.0) {
  const grid = createLivingTerrainGrid({
    width: size,
    height: size,
    cellSize: 1.0,
    minHeight: 0,
    maxHeight: 12,
    initialHeight: baseHeight,
  });
  const flow = createLivingWaterFlowState(grid);
  const moisture = createLivingSoilMoistureState(grid);
  const snow = createLivingSnowAccumulationState(grid);
  const placementState = createLivingSpringPlacementState(grid);
  const fluidState = createFluidHazardHeightfieldState(grid.width, grid.height, grid.cellSize, {
    initialTerrainHeight: baseHeight,
  });
  const biomeField = createBiomeSculptFieldState(grid, {
    baseTempC: 18,
    baseClimateId: KOPPEN_CLIMATE_IDS.Cfb,
  });
  return { grid, flow, moisture, snow, placementState, fluidState, biomeField };
}

function makeSensory(): SensoryFeedbackSignal {
  return {
    tensionLevel: 0.1,
    biomeShiftRatio: 0,
    nesyanPresence: 0,
    dominantClimateId: KOPPEN_CLIMATE_IDS.Cfb,
    fogDensity: 0.15,
    precipType: 'rain',
    precipIntensity: 0.2,
    atmosphereTintHex: '#9bc7db',
    atmosphereTintBlendWeight: 0.12,
    audioAmbienceKey: 'ambience_oceanic_meadow',
  };
}

describe('terraformingBiomeSculptEngine — آفرینش اقلیم از صفر', () => {
  it('defines all 12 deterministic tools across 3 categories and 33 Persian climate names', () => {
    expect(BIOME_SCULPT_TOOL_IDS).toHaveLength(12);
    expect(BIOME_SCULPT_CATEGORIES).toHaveLength(3);
    expect(BIOME_BRUSH_SIZES).toHaveLength(3);
    expect(BIOME_CLIMATE_LABEL_FA_BY_ID).toHaveLength(33);

    const terrainTools = getBiomeToolsForCategory('terrain');
    const natureTools = getBiomeToolsForCategory('nature');
    const elementTools = getBiomeToolsForCategory('elements');
    expect(terrainTools).toHaveLength(5);
    expect(natureTools).toHaveLength(4);
    expect(elementTools).toHaveLength(3);

    for (const id of BIOME_SCULPT_TOOL_IDS) {
      const spec = BIOME_SCULPT_TOOLS[id];
      expect(spec.labelFa.length).toBeGreaterThan(0);
      expect(spec.hintTouchFa.length).toBeGreaterThan(0);
      expect(spec.hintDesktopFa.length).toBeGreaterThan(0);
      expect(['raise', 'dig', 'spring']).toContain(mapBiomeToolToLegacySculptTool(id));
    }

    expect(sanitizeBiomeSculptToolId('invalid_tool', 'mountain')).toBe('mountain');
    expect(resolveBiomeSculptHintFa('volcano', 'camera', 'touch')).toContain('دوربین');
    expect(resolveBiomeSculptHintFa('spring', 'brush', 'desktop')).toContain('چشمه');
  });

  it('applies all 11 tools deterministically with expected terrain, water, fluid, and climate effects', () => {
    const tools: readonly BiomeSculptToolId[] = BIOME_SCULPT_TOOL_IDS;
    for (const tool of tools) {
      const world = createTestWorld();
      const res = applyBiomeSculptTool({
        ...world,
        tool,
        brushSize: 'medium',
        simX: 4,
        simZ: 4,
        baselineHeight: 2.0,
      });
      expect(res.blockedBySafeZone).toBe(false);
      expect(res.modified).toBe(true);
      expect(res.affectedCells).toBeGreaterThan(0);
      expect(res.undoCount).toBe(1);
      const centerIdx = res.centerGz * world.grid.width + res.centerGx;

      if (tool === 'mountain') {
        expect(world.grid.heights[centerIdx]).toBeGreaterThan(2.0);
      } else if (tool === 'canyon') {
        expect(world.grid.heights[centerIdx]).toBeLessThan(2.0);
        // Dry canyon NEVER injects water
        expect(world.flow.waterDepth[centerIdx]).toBe(0);
        expect(world.grid.soilTypes[centerIdx]).toBe(TERRAIN_SOIL_TYPE.ROCK);
      } else if (tool === 'flatten_plain') {
        expect(world.grid.soilTypes[centerIdx]).toBe(TERRAIN_SOIL_TYPE.GRASS);
        expect(world.moisture.moisture[centerIdx]).toBeGreaterThanOrEqual(0.449);
      } else if (tool === 'lake_river') {
        expect(world.grid.heights[centerIdx]).toBeLessThan(2.0);
        expect(world.flow.waterDepth[centerIdx]).toBeGreaterThan(0.1);
        expect(res.coralEligibleCount).toBeGreaterThan(0);
        expect(res.mangroveEligibleCount).toBeGreaterThan(0);
      } else if (tool === 'spring') {
        expect(res.springPlanted).toBe(true);
        expect(world.placementState.springs.length).toBeGreaterThan(0);
        expect(world.moisture.moisture[centerIdx]).toBeGreaterThan(0.6);
      } else if (tool === 'forest') {
        expect(world.grid.soilTypes[centerIdx]).toBe(TERRAIN_SOIL_TYPE.GRASS);
        expect(world.moisture.moisture[centerIdx]).toBeGreaterThan(0.6);
        expect(res.climateCode).toBe('Cfb');
      } else if (tool === 'tropical') {
        expect(world.biomeField.temperatureC[centerIdx]).toBe(28);
        expect(world.moisture.moisture[centerIdx]).toBeGreaterThanOrEqual(0.85);
        expect(res.mangroveEligibleCount).toBeGreaterThan(0);
        expect(res.climateCode).toBe('Af');
      } else if (tool === 'desert') {
        expect(world.grid.soilTypes[centerIdx]).toBe(TERRAIN_SOIL_TYPE.SAND);
        expect(world.moisture.moisture[centerIdx]).toBeLessThanOrEqual(0.1);
        expect(world.flow.waterDepth[centerIdx]).toBe(0);
        expect(res.climateCode).toBe('BWh');
      } else if (tool === 'volcano') {
        expect(res.magmaInjected).toBe(true);
        expect(world.fluidState.magmaSourceRate[centerIdx]).toBeGreaterThan(0);
        expect(world.fluidState.magmaDepth[centerIdx]).toBeGreaterThan(0);
        expect(res.climateId).toBe(KOPPEN_CLIMATE_IDS.X_MAGMA);
      } else if (tool === 'snow') {
        expect(world.grid.soilTypes[centerIdx]).toBe(TERRAIN_SOIL_TYPE.SNOW);
        expect(world.snow.snowDepth[centerIdx]).toBeGreaterThan(0);
        expect(res.climateId).toBe(KOPPEN_CLIMATE_IDS.ET);
      } else if (tool === 'origin_crystal') {
        expect(res.originEnergyInjected).toBe(true);
        expect(world.biomeField.originEnergyDensity[centerIdx]).toBeGreaterThanOrEqual(2.0);
        expect(res.climateId).toBe(KOPPEN_CLIMATE_IDS.X_ORIGIN_CRYSTAL);
      } else if (tool === 'hydraulic_erosion') {
        expect(world.grid.heights.every((h) => Number.isFinite(h))).toBe(true);
        expect(world.moisture.moisture[centerIdx]).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('produces strictly increasing radii and affected cell counts for small, medium, and large brushes', () => {
    const rSmall = getBiomeBrushRadiusForSize('small');
    const rMed = getBiomeBrushRadiusForSize('medium');
    const rLarge = getBiomeBrushRadiusForSize('large');
    expect(rSmall).toBeLessThan(rMed);
    expect(rMed).toBeLessThan(rLarge);

    const wSmall = createTestWorld();
    const wMed = createTestWorld();
    const wLarge = createTestWorld();
    const cSmall = applyBiomeSculptTool({ ...wSmall, tool: 'mountain', brushSize: 'small', simX: 0, simZ: 0 }).affectedCells;
    const cMed = applyBiomeSculptTool({ ...wMed, tool: 'mountain', brushSize: 'medium', simX: 0, simZ: 0 }).affectedCells;
    const cLarge = applyBiomeSculptTool({ ...wLarge, tool: 'mountain', brushSize: 'large', simX: 0, simZ: 0 }).affectedCells;

    expect(cSmall).toBeLessThan(cMed);
    expect(cMed).toBeLessThan(cLarge);
  });

  it('restores exact previous buffers via LIFO undo stack capped at 5 steps', () => {
    const world = createTestWorld();
    const initialHeights = new Float32Array(world.grid.heights);
    const initialMoisture = new Float32Array(world.moisture.moisture);

    // Apply 7 distinct actions to verify cap = 5
    const sequence: BiomeSculptToolId[] = [
      'mountain',
      'desert',
      'forest',
      'lake_river',
      'snow',
      'volcano',
      'origin_crystal',
    ];
    const snapshots: Float32Array[] = [];
    for (let i = 0; i < sequence.length; i += 1) {
      snapshots.push(new Float32Array(world.grid.heights));
      applyBiomeSculptTool({
        ...world,
        tool: sequence[i],
        brushSize: 'medium',
        simX: 3,
        simZ: 3,
      });
    }
    expect(world.biomeField.undoStack.length).toBe(MAX_BIOME_UNDO_STEPS);

    // Undo all 5 retained steps
    for (let step = 0; step < MAX_BIOME_UNDO_STEPS; step += 1) {
      const undoRes = undoLastBiomeSculpt(world);
      expect(undoRes.undone).toBe(true);
      expect(undoRes.remainingUndoCount).toBe(MAX_BIOME_UNDO_STEPS - 1 - step);
    }
    // 6th undo returns false cleanly
    const extraUndo = undoLastBiomeSculpt(world);
    expect(extraUndo.undone).toBe(false);
    expect(extraUndo.restoredTool).toBeNull();

    // After undoing last 5 (forest..origin_crystal), heights match snapshot before step index 2
    expect(Array.from(world.grid.heights)).toEqual(Array.from(snapshots[2]));
    expect(world.biomeField.originEnergyDensity.every((v) => v === 0)).toBe(true);

    // Verify single-step full restoration including springs and moisture
    const w2 = createTestWorld();
    const beforeH = new Float32Array(w2.grid.heights);
    const beforeM = new Float32Array(w2.moisture.moisture);
    applyBiomeSculptTool({ ...w2, tool: 'spring', brushSize: 'small', simX: 4, simZ: 4 });
    expect(w2.placementState.springs.length).toBe(1);
    const undoneSpring = undoLastBiomeSculpt(w2);
    expect(undoneSpring.undone).toBe(true);
    expect(w2.placementState.springs.length).toBe(0);
    expect(Array.from(w2.grid.heights)).toEqual(Array.from(beforeH));
    expect(Array.from(w2.moisture.moisture)).toEqual(Array.from(beforeM));
    expect(Array.from(initialHeights).length).toBe(Array.from(initialMoisture).length);
  });

  it('protects village core and built structures against destructive sculpting (anti Soft-Lock)', () => {
    const world = createTestWorld();
    const safeZone = {
      villageCenterSimX: 0,
      villageCenterSimZ: 0,
      villageCoreRadiusSim: 2.5,
      buildings: [{ simX: -6, simZ: 5, radiusSim: 1.5 }],
    };

    expect(isPointInsideVillageSafeZone(0, 0, safeZone)).toBe(true);
    expect(isPointInsideVillageSafeZone(-6, 5, safeZone)).toBe(true);
    expect(isPointInsideVillageSafeZone(8, 8, safeZone)).toBe(false);

    for (const blockedTool of ['volcano', 'canyon', 'lake_river', 'mountain'] as const) {
      const res = applyBiomeSculptTool({
        ...world,
        tool: blockedTool,
        brushSize: 'medium',
        simX: 0.5,
        simZ: 0.5,
        safeZone,
      });
      expect(res.modified).toBe(false);
      expect(res.blockedBySafeZone).toBe(true);
      expect(res.feedbackFa).toBe(VILLAGE_SAFE_ZONE_FEEDBACK_FA);
      expect(res.undoCount).toBe(0);
    }

    // Building footprint is also protected
    const bRes = applyBiomeSculptTool({
      ...world,
      tool: 'volcano',
      brushSize: 'small',
      simX: -6,
      simZ: 5,
      safeZone,
    });
    expect(bRes.blockedBySafeZone).toBe(true);
    expect(bRes.feedbackFa).toBe('حریم دهکده محفوظ است');

    // Non-destructive tools remain allowed inside the safe zone
    const safeRes = applyBiomeSculptTool({
      ...world,
      tool: 'forest',
      brushSize: 'small',
      simX: 0,
      simZ: 0,
      safeZone,
    });
    expect(safeRes.blockedBySafeZone).toBe(false);
    expect(safeRes.modified).toBe(true);
  });

  it('cools volcano magma on contact with spring water to form basalt rock and steam', () => {
    const world = createTestWorld();
    applyBiomeSculptTool({
      ...world,
      tool: 'spring',
      brushSize: 'medium',
      simX: 4,
      simZ: 4,
      baselineHeight: 2.0,
    });
    applyBiomeSculptTool({
      ...world,
      tool: 'volcano',
      brushSize: 'medium',
      simX: 6,
      simZ: 4,
      baselineHeight: 2.0,
    });

    let totalBasalt = 0;
    let coolingEvents = 0;
    for (let i = 0; i < 40; i += 1) {
      coolingEvents += stepFluidHeightfieldInto(world.fluidState, 0.08);
    }
    for (let i = 0; i < world.fluidState.cellCount; i += 1) {
      totalBasalt += world.fluidState.basaltHeight[i];
    }
    expect(totalBasalt).toBeGreaterThan(0);
    expect(coolingEvents).toBeGreaterThan(0);
    expect(world.fluidState.hasActiveBasalt).toBe(true);
  });

  it('syncs sculpted strokes zero-allocation into 32×32 TakvinGenesisAI grid, ecosystem, and sensorySignal', () => {
    const spatialTarget = new Float32Array(SPATIAL_BUFFER_LEN);
    const outCell = createGridCellOut();
    const outSensory = makeSensory();
    const recorded: Array<{ gx: number; gy: number; climateId: number; isMagma: boolean }> = [];
    const mockEcosystem: EcosystemCellSyncTarget = {
      applyTerrainCellInput() {},
      setCellClimateAndMoisture(gx, gy, climateId, _moisture, opts) {
        recorded.push({ gx, gy, climateId, isMagma: Boolean(opts?.isMagma) });
      },
    };

    const cases: Array<{
      tool: BiomeSculptToolId;
      tempC: number;
      moisture01: number;
      origin: number;
      isMagma: boolean;
      expectedId: number;
    }> = [
      { tool: 'tropical', tempC: 29, moisture01: 0.92, origin: 0, isMagma: false, expectedId: KOPPEN_CLIMATE_IDS.Af },
      { tool: 'desert', tempC: 35, moisture01: 0.04, origin: 0, isMagma: false, expectedId: KOPPEN_CLIMATE_IDS.BWh },
      { tool: 'snow', tempC: -10, moisture01: 0.4, origin: 0, isMagma: false, expectedId: KOPPEN_CLIMATE_IDS.ET },
      { tool: 'volcano', tempC: 90, moisture01: 0.05, origin: 0, isMagma: true, expectedId: KOPPEN_CLIMATE_IDS.X_MAGMA },
      { tool: 'origin_crystal', tempC: 16, moisture01: 0.6, origin: 2.3, isMagma: false, expectedId: KOPPEN_CLIMATE_IDS.X_ORIGIN_CRYSTAL },
    ];

    for (const c of cases) {
      const res = syncBiomeStrokeToTakvinAiZeroAlloc({
        worldX: 120,
        worldY: 80,
        worldZ: -200,
        planetRadius: 420,
        tool: c.tool,
        moisture01: c.moisture01,
        tempC: c.tempC,
        elevationNorm01: 0.45,
        slopeDeg: 14,
        originEnergyDensity: c.origin,
        isMagma: c.isMagma,
        spatialTarget,
        ecosystemTarget: mockEcosystem,
        outCell,
        outSensory,
      });
      expect(res.gx).toBeGreaterThanOrEqual(0);
      expect(res.gx).toBeLessThan(32);
      expect(res.gy).toBeGreaterThanOrEqual(0);
      expect(res.gy).toBeLessThan(32);
      expect(res.climateId).toBe(c.expectedId);
      expect(res.sensorySignal).toBe(outSensory);
      expect(outSensory.dominantClimateId).toBe(c.expectedId);
      expect(outSensory.atmosphereTintBlendWeight).toBeLessThanOrEqual(0.22);
    }
    expect(recorded).toHaveLength(cases.length);
  });

  it('guards against NaN, Infinity, and negative inputs and preserves schemaVersion 2 metadata', () => {
    const world = createTestWorld();
    const res = applyBiomeSculptTool({
      ...world,
      tool: 'mountain',
      brushSize: 'medium',
      simX: Number.NaN,
      simZ: Number.POSITIVE_INFINITY,
      strength: -999,
      deltaSec: Number.NaN,
      baselineHeight: Number.NEGATIVE_INFINITY,
    });
    expect(Number.isFinite(res.centerGx)).toBe(true);
    expect(Number.isFinite(res.centerGz)).toBe(true);
    expect(world.grid.heights.every((h) => Number.isFinite(h))).toBe(true);

    expect(
      Number.isFinite(
        classifyBiomeSculptCellClimate(Number.NaN, Number.POSITIVE_INFINITY, -5, false, Number.NaN),
      ),
    ).toBe(true);

    applyBiomeSculptTool({
      ...world,
      tool: 'origin_crystal',
      brushSize: 'small',
      simX: 5,
      simZ: 5,
    });
    const meta = buildBiomeSculptSaveMetaV2(world.biomeField);
    expect(meta.schemaVersion).toBe(BIOME_SCULPT_SCHEMA_VERSION);
    expect(meta.schemaVersion).toBe(2);
    expect(meta.originCellCount).toBeGreaterThan(0);
    expect(resolveBiomeClimateCode(meta.dominantClimateId)).toBe('X_ORIGIN_CRYSTAL');
    expect(resolveBiomeClimateLabelFa(meta.dominantClimateId)).toBe('بلور انرژی مبدأ');

    clearBiomeSculptUndoStack(world.biomeField);
    expect(world.biomeField.undoStack).toHaveLength(0);
    disposeBiomeSculptFieldState(world.biomeField);
    expect(world.biomeField.originEnergyDensity.every((v) => v === 0)).toBe(true);
  });
});
