import {
  DEFAULT_MAX_TERRAIN_HEIGHT,
  DEFAULT_MIN_TERRAIN_HEIGHT,
  DEFAULT_ROCK_SLOPE_THRESHOLD,
  DEFAULT_TERRAIN_CELL_SIZE,
  DEFAULT_TERRAIN_GRID_SIZE,
  LivingTerrainGrid,
  MIN_TERRAIN_GRID_SIZE,
  MAX_TERRAIN_GRID_SIZE,
  createLivingTerrainGrid,
  recomputeTerrainSlopesAndSoil,
} from './livingTerrainGridEngine';
import { applyRaiseMountainBrush } from './terraformingRaiseBrushEngine';
import { applyDigChannelBrush } from './terraformingDigChannelEngine';
import { applyFlattenPlateauBrush } from './terraformingFlattenPlateauEngine';
import {
  createLivingWaterFlowState,
  stepLivingWaterFlow,
  type LivingWaterFlowState,
} from './livingWaterFlowEngine';
import {
  createLivingSpringPlacementState,
  plantLivingSpring,
  type LivingSpringPlacementState,
} from './livingSpringPlacementEngine';
import {
  createLivingSoilMoistureState,
  disposeLivingSoilMoistureState,
  stepLivingSoilMoisture,
  type LivingSoilMoistureState,
} from './livingSoilMoistureEngine';
import {
  createLivingForestGroveState,
  disposeLivingForestGroveState,
  stepLivingForestGrove,
  type LivingForestGroveState,
} from './livingForestGroveEngine';
import {
  createLivingSettlementWindowsState,
  disposeLivingSettlementWindowsState,
  stepLivingSettlementWindows,
  type LivingSettlementWindowsState,
} from './livingSettlementWindowsEngine';
import {
  createLivingAtmosphereState,
  disposeLivingAtmosphereState,
  type LivingAtmosphereState,
} from './livingAtmosphereLightingEngine';
import {
  applyDayNightPaletteToAtmosphere,
  createLivingDayNightPaletteState,
  type DayNightStageId,
  disposeLivingDayNightPaletteState,
  setDayNightStage,
  stepLivingDayNightPalette,
  type LivingDayNightPaletteState,
} from './livingDayNightPaletteEngine';
import {
  createLivingSnowAccumulationState,
  disposeLivingSnowAccumulationState,
  stepLivingSnowAccumulation,
  type LivingSnowAccumulationState,
} from './livingSnowAccumulationEngine';
import {
  createLivingInstancedSnowState,
  stepLivingInstancedSnow,
  type LivingInstancedSnowState,
} from './livingInstancedSnowEngine';
import {
  createTerraformingAudioObserverOutput,
  createTerraformingAudioObserverState,
  stepTerraformingAudioObserverInPlace,
  type TerraformingAudioObserverOutput,
  type TerraformingAudioObserverState,
} from './terraformingTactileAudioEngine';
import {
  createTerraformingAmbientAudioOutput,
  createTerraformingAmbientAudioState,
  disposeTerraformingAmbientAudio,
  stepTerraformingAmbientAudioInPlace,
  type TerraformingAmbientAudioOutput,
  type TerraformingAmbientAudioState,
} from './terraformingAmbientAudioEngine';
import {
  advanceDayNightStageId,
  createInitialMinimalToolbarState,
  transitionMinimalToolbarState,
  type MinimalToolbarState,
  type SculptToolId,
} from './terraformingMinimalToolbarEngine';
import {
  createTerraformingZenCameraState,
  disposeTerraformingZenCameraState,
  enterTerraformingZenMode,
  exitTerraformingZenMode,
  stepTerraformingZenCameraInPlace,
  type TerraformingZenCameraState,
  type TerraformingZenCameraStepOutput,
} from './terraformingZenCameraEngine';
import {
  createTerraformingGpuBudgetState,
  disposeTerraformingGpuBudgetState,
  recordTerraformingGpuFrameInPlace,
  sampleTerraformingGpuBudgetSummary,
  type TerraformingGpuBudgetState,
  type TerraformingGpuBudgetStatus,
} from './terraformingGpuBudgetEngine';
import {
  createAdaptiveMobileQualityState,
  disposeAdaptiveMobileQualityState,
  sampleAdaptiveMobileQualitySummary,
  stepAdaptiveMobileQualityInPlace,
  type AdaptiveMobileQualityState,
} from './adaptiveMobileQualityEngine';
import {
  compressLivingTerrainGrid,
  decompressLivingTerrainGrid,
  type CompressedLivingTerrainSnapshot,
} from './livingTerrainStorageEngine';
import type { ThermalPresetId } from './thermalPerformanceEngine';

export const TERRAFORMING_PIPELINE_SCHEMA_VERSION = 2 as const;

export interface TerraformingPipelineConfig {
  gridWidth: number;
  gridHeight: number;
  cellSize: number;
  thermalPreset: ThermalPresetId;
  prefersReducedMotion: boolean;
  autoCycleDayNight: boolean;
  enableSettlement: boolean;
}

export interface TerraformingPipelineSession {
  readonly schemaVersion: typeof TERRAFORMING_PIPELINE_SCHEMA_VERSION;
  config: TerraformingPipelineConfig;
  grid: LivingTerrainGrid;
  waterFlow: LivingWaterFlowState;
  springPlacement: LivingSpringPlacementState;
  soilMoisture: LivingSoilMoistureState;
  forestGrove: LivingForestGroveState;
  settlementWindows: LivingSettlementWindowsState;
  dayNight: LivingDayNightPaletteState;
  atmosphere: LivingAtmosphereState;
  snowAccumulation: LivingSnowAccumulationState;
  instancedSnow: LivingInstancedSnowState;
  audioObserver: TerraformingAudioObserverState;
  audioObserverOut: TerraformingAudioObserverOutput;
  ambientAudio: TerraformingAmbientAudioState;
  ambientAudioOut: TerraformingAmbientAudioOutput;
  minimalToolbar: MinimalToolbarState;
  zenCamera: TerraformingZenCameraState;
  zenCameraOut: TerraformingZenCameraStepOutput;
  gpuBudget: TerraformingGpuBudgetState;
  adaptiveQuality: AdaptiveMobileQualityState;
  tick: number;
  elapsedSimTime: number;
  isDisposed: boolean;
}

export interface TerraformingPipelineStepResult {
  tick: number;
  elapsedSimTime: number;
  waterfallCount: number;
  waterCoverage01: number;
  wetCellCount: number;
  lushCellCount: number;
  activeTreeCount: number;
  litWindowCount: number;
  brightWindowCount: number;
  dayNightStage: DayNightStageId;
  dayNightHour: number;
  snowCoverage01: number;
  waterfallAudioVolume: number;
  birdsongAudioVolume: number;
  gpuBudgetStatus: TerraformingGpuBudgetStatus;
  effectiveDpr: number;
  qualityTier: ThermalPresetId;
  activeSculptTool: SculptToolId;
  zenActive: boolean;
  audioObserverCues: number;
}

export interface StepLivingPipelineOptions {
  cameraPosition?: readonly [number, number, number];
  nowMs?: number;
  frameDeltaMs?: number;
  drawCalls?: number;
  triangles?: number;
  geometries?: number;
  textures?: number;
}

function clampGridDimension(dim: unknown, fallback: number): number {
  if (typeof dim !== 'number' || !Number.isFinite(dim)) return fallback;
  const rounded = Math.round(dim);
  if (rounded < MIN_TERRAIN_GRID_SIZE) return MIN_TERRAIN_GRID_SIZE;
  if (rounded > MAX_TERRAIN_GRID_SIZE) return MAX_TERRAIN_GRID_SIZE;
  return rounded;
}

function sanitizeNumber(value: unknown, fallback: number, min = -Infinity, max = Infinity): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function createTerraformingPipelineSession(
  config?: Partial<TerraformingPipelineConfig>,
): TerraformingPipelineSession {
  const safeWidth = clampGridDimension(config?.gridWidth, DEFAULT_TERRAIN_GRID_SIZE);
  const safeHeight = clampGridDimension(config?.gridHeight, DEFAULT_TERRAIN_GRID_SIZE);
  const safeCellSize = sanitizeNumber(config?.cellSize, DEFAULT_TERRAIN_CELL_SIZE, 0.25, 4.0);
  const safePreset: ThermalPresetId =
    config?.thermalPreset === 'ultra_cool' || config?.thermalPreset === 'high_quality'
      ? config.thermalPreset
      : 'balanced';
  const safeReducedMotion = Boolean(config?.prefersReducedMotion);
  const safeAutoCycle = config?.autoCycleDayNight !== false;
  const safeSettlement = config?.enableSettlement !== false;

  const resolvedConfig: TerraformingPipelineConfig = {
    gridWidth: safeWidth,
    gridHeight: safeHeight,
    cellSize: safeCellSize,
    thermalPreset: safePreset,
    prefersReducedMotion: safeReducedMotion,
    autoCycleDayNight: safeAutoCycle,
    enableSettlement: safeSettlement,
  };

  const grid = createLivingTerrainGrid({
    width: safeWidth,
    height: safeHeight,
    cellSize: safeCellSize,
    minHeight: DEFAULT_MIN_TERRAIN_HEIGHT,
    maxHeight: DEFAULT_MAX_TERRAIN_HEIGHT,
    initialHeight: 1.2,
  });

  const waterFlow = createLivingWaterFlowState(grid);
  const springPlacement = createLivingSpringPlacementState(grid);
  const soilMoisture = createLivingSoilMoistureState(grid);
  const forestGrove = createLivingForestGroveState(grid);
  const settlementWindows = createLivingSettlementWindowsState(grid, {
    enabled: safeSettlement,
    flow: waterFlow,
  });
  const dayNight = createLivingDayNightPaletteState('warm_day');
  dayNight.autoCycle = safeAutoCycle;

  const atmosphere = createLivingAtmosphereState(grid, 'golden_day');
  applyDayNightPaletteToAtmosphere(atmosphere, dayNight.palette);

  const snowAccumulation = createLivingSnowAccumulationState(grid);
  const instancedSnow = createLivingInstancedSnowState(48, 14, 12);

  const audioObserver = createTerraformingAudioObserverState(0);
  const audioObserverOut = createTerraformingAudioObserverOutput();
  const ambientAudio = createTerraformingAmbientAudioState();
  const ambientAudioOut = createTerraformingAmbientAudioOutput();

  const minimalToolbar = createInitialMinimalToolbarState({
    initialTool: 'raise',
    initialDayNightStage: 'warm_day',
  });
  const zenCamera = createTerraformingZenCameraState({
    preferAutoOrbitInZen: !safeReducedMotion,
  });
  const zenCameraOut: TerraformingZenCameraStepOutput = {
    shouldApplyCameraPose: false,
    shouldApplyFov: false,
    cameraX: 0,
    cameraY: 0,
    cameraZ: 0,
    targetX: 0,
    targetY: 0,
    targetZ: 0,
    fov: 40,
    orbitStatus: 'idle',
    hudVisible: true,
  };

  const gpuBudget = createTerraformingGpuBudgetState(safePreset);
  const adaptiveQuality = createAdaptiveMobileQualityState({
    initialTier: safePreset,
    mode: 'auto',
    prefersReducedMotion: safeReducedMotion,
  });

  return {
    schemaVersion: TERRAFORMING_PIPELINE_SCHEMA_VERSION,
    config: resolvedConfig,
    grid,
    waterFlow,
    springPlacement,
    soilMoisture,
    forestGrove,
    settlementWindows,
    dayNight,
    atmosphere,
    snowAccumulation,
    instancedSnow,
    audioObserver,
    audioObserverOut,
    ambientAudio,
    ambientAudioOut,
    minimalToolbar,
    zenCamera,
    zenCameraOut,
    gpuBudget,
    adaptiveQuality,
    tick: 0,
    elapsedSimTime: 0,
    isDisposed: false,
  };
}

/**
 * Deterministically steps the entire living planet terraforming pipeline in-place.
 * Zero heap allocations during normal step cycles.
 */
export function stepTerraformingPipelineSession(
  session: TerraformingPipelineSession,
  deltaSec: number,
  options?: StepLivingPipelineOptions,
): TerraformingPipelineStepResult {
  if (!session || session.isDisposed) {
    throw new Error('Cannot step a disposed or null TerraformingPipelineSession.');
  }

  const dt = sanitizeNumber(deltaSec, 0.016, 0.001, 0.25);
  session.tick += 1;
  session.elapsedSimTime += dt;

  const grid = session.grid;
  const flow = session.waterFlow;
  const springs = session.springPlacement;
  const moisture = session.soilMoisture;
  const forest = session.forestGrove;
  const settlement = session.settlementWindows;
  const dayNight = session.dayNight;
  const atmosphere = session.atmosphere;
  const snow = session.snowAccumulation;
  const instancedSnow = session.instancedSnow;
  const reducedMotion = session.config.prefersReducedMotion;

  // 1. Water Flow & Springs
  stepLivingWaterFlow(grid, flow, dt);

  // 2. Soil Moisture & Shoreline Flora
  stepLivingSoilMoisture(grid, flow, moisture, dt, {
    maxDeltaSec: dt,
  });

  // 3. Forest Grove Canopies
  stepLivingForestGrove(grid, flow, moisture, forest, dt, {
    maxDeltaSec: dt,
  });

  // 4. Day / Night Palette Cycle & Lighting Atmosphere
  stepLivingDayNightPalette(grid, dayNight, dt, {
    prefersReducedMotion: reducedMotion,
  });
  applyDayNightPaletteToAtmosphere(atmosphere, dayNight.palette);

  // 5. Settlement Windows & Night Hearth Glow
  stepLivingSettlementWindows(grid, settlement, dt, {
    dayNight,
    atmosphere,
    prefersReducedMotion: reducedMotion,
  });

  // 6. Snow Accumulation & Instanced Snow
  stepLivingSnowAccumulation(grid, atmosphere, snow, dt, {
    flow,
    moisture,
    maxDeltaSec: dt,
    prefersReducedMotion: reducedMotion,
  });

  stepLivingInstancedSnow(instancedSnow, dt, {
    prefersReducedMotion: reducedMotion,
  });

  // 7. Tactile Audio Observer & Ambient Audio Evaluation
  const nowMs = sanitizeNumber(options?.nowMs, session.elapsedSimTime * 1000, 0);
  stepTerraformingAudioObserverInPlace(
    session.audioObserver,
    {
      nowMs,
      treeCount: forest.activeCount,
      saplingCount: forest.saplingCount,
      buildingCount: settlement.activeBuildingCount,
      litWindowCount: settlement.litWindowCount,
      wateredCellCount: moisture.wetCellCount,
      waterfallSpoutCount: flow.waterfallCrownCount,
    },
    session.audioObserverOut,
  );

  const camPos = options?.cameraPosition ?? [0, 12, 14];
  stepTerraformingAmbientAudioInPlace(
    session.ambientAudio,
    grid,
    flow,
    moisture,
    forest,
    null,
    dayNight,
    camPos[0],
    camPos[1],
    camPos[2],
    nowMs,
    dt,
    session.ambientAudioOut,
    {
      placementState: springs,
      prefersReducedMotion: reducedMotion,
    },
  );

  // 8. Zen Mode Orbit Camera Tracking
  stepTerraformingZenCameraInPlace(
    session.zenCamera,
    dt,
    reducedMotion,
    session.zenCameraOut,
  );

  // 9. GPU Budget Metrics & Adaptive Mobile Quality Hysteresis
  const drawCalls = sanitizeNumber(options?.drawCalls, 28, 0, 1000);
  const triangles = sanitizeNumber(options?.triangles, 22000, 0, 500000);
  const geometries = sanitizeNumber(options?.geometries, 24, 0, 500);
  const textures = sanitizeNumber(options?.textures, 6, 0, 100);

  recordTerraformingGpuFrameInPlace(session.gpuBudget, {
    frameDeltaSec: dt,
    drawCalls,
    triangles,
    geometries,
    textures,
    activeLayerCount: 1,
    activePointLightCount: 2,
    prefersReducedMotion: reducedMotion,
  });

  stepAdaptiveMobileQualityInPlace(
    session.adaptiveQuality,
    dt,
    session.gpuBudget.status,
  );

  const gpuSummary = sampleTerraformingGpuBudgetSummary(session.gpuBudget);
  const qualitySummary = sampleAdaptiveMobileQualitySummary(session.adaptiveQuality);

  // Calculate overall water coverage
  let totalWet = 0;
  const cellCount = grid.width * grid.height;
  for (let i = 0; i < cellCount; i += 1) {
    if (flow.waterDepth[i] > 0.005) {
      totalWet += 1;
    }
  }
  const waterCoverage01 = cellCount > 0 ? totalWet / cellCount : 0;
  const snowCoverage01 = cellCount > 0 ? snow.snowCoveredCellCount / cellCount : 0;

  return {
    tick: session.tick,
    elapsedSimTime: session.elapsedSimTime,
    waterfallCount: flow.waterfallCrownCount,
    waterCoverage01,
    wetCellCount: moisture.wetCellCount,
    lushCellCount: moisture.lushCellCount,
    activeTreeCount: forest.activeCount,
    litWindowCount: settlement.litWindowCount,
    brightWindowCount: settlement.brightWindowCount,
    dayNightStage: dayNight.palette.stageId,
    dayNightHour: dayNight.hourOfDay,
    snowCoverage01,
    waterfallAudioVolume: session.ambientAudioOut.waterfallGain,
    birdsongAudioVolume: session.ambientAudioOut.birdGain,
    gpuBudgetStatus: gpuSummary.status,
    effectiveDpr: qualitySummary.effectiveDpr,
    qualityTier: qualitySummary.currentTier,
    activeSculptTool: session.minimalToolbar.activeSculptTool,
    zenActive: session.zenCamera.isZenActive,
    audioObserverCues: session.audioObserverOut.emittedCueCount,
  };
}

/**
 * Applies a terrain sculpting brush stroke (raise mountain, dig channel, or flatten).
 */
export function applyPipelineSculpt(
  session: TerraformingPipelineSession,
  params: {
    mode: 'raise' | 'dig' | 'flatten';
    worldX: number;
    worldZ: number;
    radiusWorld?: number;
    strength?: number;
    deltaSec?: number;
  },
): boolean {
  if (!session || session.isDisposed) return false;
  const { mode, worldX, worldZ, radiusWorld, strength, deltaSec } = params;
  if (!Number.isFinite(worldX) || !Number.isFinite(worldZ)) return false;

  const grid = session.grid;
  let affected = 0;

  if (mode === 'raise') {
    const res = applyRaiseMountainBrush({
      grid,
      worldX,
      worldZ,
      radiusWorld: radiusWorld ?? 2.8,
      strength: strength ?? 1.5,
      deltaSec: deltaSec ?? 0.1,
    });
    affected = res.affectedCellCount;
  } else if (mode === 'dig') {
    const res = applyDigChannelBrush({
      grid,
      worldX,
      worldZ,
      radiusWorld: radiusWorld ?? 2.2,
      strength: strength ?? 1.6,
      deltaSec: deltaSec ?? 0.1,
    });
    affected = res.affectedCellCount;
  } else if (mode === 'flatten') {
    const res = applyFlattenPlateauBrush({
      grid,
      worldX,
      worldZ,
      radiusWorld: radiusWorld ?? 3.0,
      strength: strength ?? 1.4,
      deltaSec: deltaSec ?? 0.1,
    });
    affected = res.affectedCellCount;
  }

  if (affected > 0) {
    recomputeTerrainSlopesAndSoil(grid, DEFAULT_ROCK_SLOPE_THRESHOLD);
  }

  return affected > 0;
}

/**
 * Plants a living water spring at world coordinates and connects it to cellular water flow.
 */
export function plantPipelineSpring(
  session: TerraformingPipelineSession,
  worldX: number,
  worldZ: number,
  options?: { waterRate?: number },
): boolean {
  if (!session || session.isDisposed) return false;
  if (!Number.isFinite(worldX) || !Number.isFinite(worldZ)) return false;

  const result = plantLivingSpring(
    session.grid,
    session.waterFlow,
    session.springPlacement,
    worldX,
    worldZ,
    options,
  );

  return result.ok;
}

/**
 * Advances the day/night cycle to the next cinematic palette stage.
 */
export function advancePipelineDayNight(
  session: TerraformingPipelineSession,
  options?: { immediate?: boolean },
): DayNightStageId {
  if (!session || session.isDisposed) return 'warm_day';

  const nextStage = advanceDayNightStageId(session.dayNight.palette.stageId);
  const immediate = options?.immediate ?? true;
  setDayNightStage(session.dayNight, nextStage, {
    immediate,
    disableAutoCycle: true,
  });
  applyDayNightPaletteToAtmosphere(session.atmosphere, session.dayNight.palette);

  const transition = transitionMinimalToolbarState(
    session.minimalToolbar,
    'day_night',
    session.elapsedSimTime * 1000,
  );
  session.minimalToolbar = transition.nextState;
  return nextStage;
}

/**
 * Selects an active sculpt tool in the minimal toolbar.
 */
export function setPipelineSculptTool(
  session: TerraformingPipelineSession,
  toolId: SculptToolId,
): void {
  if (!session || session.isDisposed) return;
  const transition = transitionMinimalToolbarState(
    session.minimalToolbar,
    toolId,
    session.elapsedSimTime * 1000,
  );
  session.minimalToolbar = transition.nextState;
}

/**
 * Toggles Zen mode (hiding UI & enabling cinematic orbital camera).
 */
export function togglePipelineZen(
  session: TerraformingPipelineSession,
  targetState?: boolean,
): boolean {
  if (!session || session.isDisposed) return false;

  const shouldBeZen = targetState ?? !session.zenCamera.isZenActive;
  if (shouldBeZen) {
    enterTerraformingZenMode(session.zenCamera, {
      prefersReducedMotion: session.config.prefersReducedMotion,
    });
  } else {
    exitTerraformingZenMode(session.zenCamera, session.config.prefersReducedMotion);
  }

  return session.zenCamera.isZenActive;
}

/**
 * Compresses the current terrain into a backward-compatible schemaVersion: 2 snapshot.
 */
export function serializePipelineSession(
  session: TerraformingPipelineSession,
): CompressedLivingTerrainSnapshot {
  if (!session || session.isDisposed) {
    throw new Error('Cannot serialize a disposed session.');
  }
  return compressLivingTerrainGrid(session.grid);
}

/**
 * Restores a pipeline session from a snapshot with strict validation.
 */
export function restorePipelineSession(
  snapshot: unknown,
  baseConfig?: Partial<TerraformingPipelineConfig>,
): {
  ok: boolean;
  session: TerraformingPipelineSession | null;
  reasonFa: string;
} {
  const decompressResult = decompressLivingTerrainGrid(snapshot);
  if (!decompressResult.ok || !decompressResult.grid) {
    return {
      ok: false,
      session: null,
      reasonFa: decompressResult.reasonFa || 'داده‌های ذخیره نامعتبر هستند.',
    };
  }

  const restoredGrid = decompressResult.grid;
  const session = createTerraformingPipelineSession({
    ...baseConfig,
    gridWidth: restoredGrid.width,
    gridHeight: restoredGrid.height,
    cellSize: restoredGrid.cellSize,
  });

  // Swap in restored grid
  session.grid.heights.set(restoredGrid.heights);
  session.grid.slopes.set(restoredGrid.slopes);
  session.grid.soilTypes.set(restoredGrid.soilTypes);

  return {
    ok: true,
    session,
    reasonFa: 'جلسه شکل‌دهی زمین با موفقیت بازیابی شد.',
  };
}

/**
 * Disposes all allocated typed arrays, audio nodes, and sub-engines without memory leaks.
 */
export function disposeTerraformingPipelineSession(
  session: TerraformingPipelineSession,
): void {
  if (!session || session.isDisposed) return;

  session.isDisposed = true;
  disposeLivingSoilMoistureState(session.soilMoisture);
  disposeLivingForestGroveState(session.forestGrove);
  disposeLivingSettlementWindowsState(session.settlementWindows);
  disposeLivingAtmosphereState(session.atmosphere);
  disposeLivingDayNightPaletteState(session.dayNight);
  disposeLivingSnowAccumulationState(session.snowAccumulation);
  disposeTerraformingAmbientAudio();
  disposeTerraformingGpuBudgetState(session.gpuBudget);
  disposeAdaptiveMobileQualityState(session.adaptiveQuality);
  disposeTerraformingZenCameraState(session.zenCamera);
}
