import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  CloudFog,
  CloudRain,
  Compass,
  Droplets,
  Eye,
  Flame,
  Gauge,
  Gem,
  MoonStar,
  Mountain,
  MountainSnow,
  Play,
  Pause,
  RotateCcw,
  Snowflake,
  Sparkles,
  Sprout,
  Sun,
  Sunset,
  Trees,
  Volume2,
  VolumeX,
  Waves,
  Wind,
  Zap,
} from 'lucide-react';
import { GlowingSpringPlacementTool3D } from './GlowingSpringPlacementTool3D';
import { TerraformingBrushRing3D } from './TerraformingBrushRing3D';
import { TerraformingMinimalToolbar } from './TerraformingMinimalToolbar';
import { LivingAtmosphereLighting3D } from './LivingAtmosphereLighting3D';
import { LivingSnowAccumulation3D } from './LivingSnowAccumulation3D';
import { LivingHydraulicErosion3D } from './LivingHydraulicErosion3D';
import { LivingGeothermalVents3D } from './LivingGeothermalVents3D';
import { LivingAeolianWind3D } from './LivingAeolianWind3D';
import { LivingWeatherClouds3D } from './LivingWeatherClouds3D';
import { LivingStormAurora3D } from './LivingStormAurora3D';
import { LivingTectonicVolcanism3D } from './LivingTectonicVolcanism3D';
import { LivingCrystalGeode3D } from './LivingCrystalGeode3D';
import { LivingBioluminescentFlora3D } from './LivingBioluminescentFlora3D';
import { LivingCoralReef3D } from './LivingCoralReef3D';
import { LivingMangroveEstuary3D } from './LivingMangroveEstuary3D';
import { LivingGlacierIcefield3D } from './LivingGlacierIcefield3D';
import { LivingSettlementWindows3D } from './LivingSettlementWindows3D';
import { LivingValleyMistAndGlow3D } from './LivingValleyMistAndGlow3D';
import { TerraformingZenCamera3D } from './TerraformingZenCamera3D';
import { TerraformingZenOverlay } from './TerraformingZenOverlay';
import { TerraformingGpuAuditor3D } from './TerraformingGpuAuditor3D';
import { useHardwareBackDismiss } from '../hooks/useHardwareBackDismiss';
import { navigateBackToGame } from '../utils/terraformingPreviewNavigation';
import { buildZenScreenshotFilename } from '../utils/terraformingZenCameraEngine';
import {
  applyLivingTerraformingSaveToWorld,
  loadPersistedTerraformingState,
  savePersistedTerraformingState,
  serializeLivingTerraformingState,
  type LivingTerraformingSaveData,
} from '../utils/livingTerraformingSaveEngine';
import {
  advanceDayNightStageId,
  type SculptToolId,
} from '../utils/terraformingMinimalToolbarEngine';
import { applyRaiseMountainBrush } from '../utils/terraformingRaiseBrushEngine';
import { applyDigChannelBrush } from '../utils/terraformingDigChannelEngine';
import {
  createLivingTerrainGrid,
} from '../utils/livingTerrainGridEngine';
import {
  createDynamicTerrainGeometry,
  createTerrainSkirtGeometry,
  disposeDynamicTerrainGeometry,
  gridToWorldCoords,
  syncTerrainMeshRegion,
  syncTerrainSkirtTopEdge,
  type TerrainSyncResult,
} from '../utils/livingTerrainMeshEngine';
import {
  syncTerrainNormalsAndColors,
  type TerrainShadingOptions,
  type TerrainShadingSyncResult,
} from '../utils/livingTerrainShadingEngine';
import {
  createLivingWaterFlowState,
  setLivingWaterSource,
  stepLivingWaterFlow,
} from '../utils/livingWaterFlowEngine';
import {
  createLivingWaterSurfaceState,
} from '../utils/livingWaterSurfaceEngine';
import {
  createLivingSpringPlacementState,
  plantLivingSpring,
} from '../utils/livingSpringPlacementEngine';
import {
  createLivingSoilMoistureState,
  disposeLivingSoilMoistureState,
  stepLivingSoilMoisture,
} from '../utils/livingSoilMoistureEngine';
import {
  createLivingForestGroveState,
  disposeLivingForestGroveState,
  stepLivingForestGrove,
} from '../utils/livingForestGroveEngine';
import {
  createLivingBiomeFaunaState,
  disposeLivingBiomeFaunaState,
  stepLivingBiomeFauna,
} from '../utils/livingBiomeFaunaEngine';
import {
  createLivingAtmosphereState,
  disposeLivingAtmosphereState,
  stepLivingAtmosphere,
} from '../utils/livingAtmosphereLightingEngine';
import {
  applyDayNightPaletteToAtmosphere,
  createLivingDayNightPaletteState,
  DAY_NIGHT_STAGE_ORDER,
  DAY_NIGHT_STAGES,
  type DayNightStageId,
  disposeLivingDayNightPaletteState,
  type LivingDayNightPaletteSummary,
  sampleLivingDayNightPaletteSummary,
  setDayNightAutoCycle,
  setDayNightStage,
  setDayNightTargetHour,
  stepLivingDayNightPalette,
} from '../utils/livingDayNightPaletteEngine';
import {
  applySnowfallBurst,
  applySnowpackToTerrainColors,
  createLivingSnowAccumulationState,
  disposeLivingSnowAccumulationState,
  type LivingSnowAccumulationSummary,
  sampleLivingSnowAccumulationSummary,
  stepLivingSnowAccumulation,
  triggerWarmThawBurst,
} from '../utils/livingSnowAccumulationEngine';
import {
  applyErosionToTerrainColors,
  applyFlashFloodErosionBurst,
  createLivingHydraulicErosionState,
  disposeLivingHydraulicErosionState,
  type LivingHydraulicErosionSummary,
  restoreOriginalTerrainRelief,
  sampleLivingHydraulicErosionSummary,
  setLivingHydraulicErosionEnabled,
  stepLivingHydraulicErosion,
} from '../utils/livingHydraulicErosionEngine';
import {
  applyGeothermalToTerrainColors,
  createLivingGeothermalVentsState,
  disposeLivingGeothermalVentsState,
  type LivingGeothermalVentsSummary,
  resetLivingGeothermalVentsToSeed,
  sampleLivingGeothermalSummary,
  setLivingGeothermalEnabled,
  stepLivingGeothermalVents,
  triggerGeothermalGeyserPulse,
} from '../utils/livingGeothermalVentsEngine';
import {
  applyAeolianToTerrainColors,
  createLivingAeolianWindState,
  disposeLivingAeolianWindState,
  type LivingAeolianWindSummary,
  resetLivingAeolianWind,
  rotateLivingWindHeading,
  sampleLivingAeolianSummary,
  setLivingAeolianEnabled,
  stepLivingAeolianWind,
  triggerAeolianGustBurst,
} from '../utils/livingAeolianWindEngine';
import {
  applyWeatherToTerrainColors,
  clearLivingWeatherClouds,
  createLivingWeatherCloudsState,
  disposeLivingWeatherCloudsState,
  type LivingWeatherCloudsSummary,
  sampleLivingWeatherSummary,
  setLivingWeatherEnabled,
  stepLivingWeatherClouds,
  triggerWeatherCloudburst,
} from '../utils/livingWeatherCloudsEngine';
import {
  applyStormAuroraToTerrainColors,
  createLivingStormAuroraState,
  disposeLivingStormAuroraState,
  type LivingStormAuroraSummary,
  resetLivingStormAurora,
  sampleLivingStormAuroraSummary,
  setLivingStormAuroraEnabled,
  stepLivingStormAurora,
  triggerAuroraSurge,
  triggerLightningStrikeBurst,
} from '../utils/livingStormAuroraEngine';
import {
  applyVolcanismToTerrainColors,
  createLivingTectonicVolcanismState,
  disposeLivingVolcanismState,
  type LivingTectonicVolcanismSummary,
  quenchVolcanicLavaToBasalt,
  resetLivingTectonicVolcanism,
  sampleLivingTectonicVolcanismSummary,
  setLivingTectonicVolcanismEnabled,
  stepLivingTectonicVolcanism,
  triggerVolcanicEruptionBurst,
} from '../utils/livingTectonicVolcanismEngine';
import {
  applyCrystalGeodesToTerrainColors,
  createLivingCrystalGeodeState,
  disposeLivingCrystalGeodeState,
  type LivingCrystalGeodeSummary,
  pruneCrystalGrowth,
  resetLivingCrystalGeodes,
  sampleLivingCrystalGeodeSummary,
  setLivingCrystalGeodesEnabled,
  stepLivingCrystalGeodes,
  triggerCrystalResonanceSurge,
} from '../utils/livingCrystalGeodeEngine';
import {
  applyBioluminescentFloraToTerrainColors,
  createLivingBioluminescentFloraState,
  disposeLivingBioluminescentFloraState,
  type LivingBioluminescentFloraSummary,
  pruneBioluminescentCaps,
  resetLivingBioluminescentFlora,
  sampleLivingBioluminescentFloraSummary,
  setLivingBioluminescentFloraEnabled,
  stepLivingBioluminescentFlora,
  triggerBioluminescentSporeBloom,
} from '../utils/livingBioluminescentFloraEngine';
import {
  applyCoralReefToTerrainColors,
  createLivingCoralReefState,
  disposeLivingCoralReefState,
  type LivingCoralReefSummary,
  pruneCoralAndKelp,
  resetLivingCoralReef,
  sampleLivingCoralReefSummary,
  stepLivingCoralReef,
  triggerCoralReefSpawningBurst,
} from '../utils/livingCoralReefEngine';
import {
  applyMangroveEstuaryToTerrainColors,
  createLivingMangroveEstuaryState,
  disposeLivingMangroveEstuaryState,
  type LivingMangroveEstuarySummary,
  pruneMangroveRootsAndCanopy,
  resetLivingMangroveEstuary,
  sampleLivingMangroveEstuarySummary,
  stepLivingMangroveEstuary,
  triggerMangroveTidalSurgeBurst,
} from '../utils/livingMangroveEstuaryEngine';
import {
  applyGlacierIcefieldToTerrainColors,
  createLivingGlacierIcefieldState,
  disposeLivingGlacierIcefieldState,
  type LivingGlacierIcefieldSummary,
  resetLivingGlacierIcefield,
  sampleLivingGlacierIcefieldSummary,
  stepLivingGlacierIcefield,
  triggerGlacierAdvanceSurge,
  triggerGlacierCalvingMelt,
} from '../utils/livingGlacierIcefieldEngine';
import {
  createLivingSettlementWindowsState,
  disposeLivingSettlementWindowsState,
  type LivingSettlementWindowsSummary,
  sampleLivingSettlementWindowsSummary,
  setLivingSettlementWindowsEnabled,
  stepLivingSettlementWindows,
} from '../utils/livingSettlementWindowsEngine';
import {
  applyValleyMistPreset,
  createLivingValleyMistAndGlowState,
  disposeLivingValleyMistAndGlowState,
  type LivingValleyMistAndGlowSummary,
  sampleLivingValleyMistAndGlowSummary,
  setSelectiveGlowEnabled,
  setSelectiveGlowIntensity01,
  setValleyMistDensity01,
  setValleyMistEnabled,
  stepLivingValleyMistAndGlow,
  VALLEY_MIST_PRESET_ORDER,
  VALLEY_MIST_PRESETS,
  type ValleyMistPresetId,
} from '../utils/livingValleyMistAndGlowEngine';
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
  PREVIEW_MAX_WATERFALL_SPOUTS,
  sculptCuratedPreviewTerrain,
} from '../utils/terraformingPreviewZoning';
import {
  createTerraformingAudioObserverOutput,
  createTerraformingAudioObserverState,
  disposeTerraformingTactileAudioEngine,
  ensureTerraformingAudioBusContext,
  getTerraformingAudioPreferences,
  playTerraformingTactileSfx,
  setTerraformingAudioPreferences,
  stepTerraformingAudioObserverInPlace,
} from '../utils/terraformingTactileAudioEngine';
import {
  createTerraformingAmbientAudioOutput,
  createTerraformingAmbientAudioState,
  createTerraformingAmbientSyncResult,
  disposeTerraformingAmbientAudio,
  stepTerraformingAmbientAudioInPlace,
  syncTerraformingAmbientAudioRuntime,
} from '../utils/terraformingAmbientAudioEngine';
import {
  getThermalProfile,
  loadSavedThermalPreset,
  recommendDefaultThermalPreset,
  saveThermalPreset,
  type ThermalPresetId,
  type ThermalProfileConfig,
} from '../utils/thermalPerformanceEngine';
import {
  createFramePacerState,
  shouldRenderFrameInPlace,
  type FramePacerContext,
} from '../utils/framePacerEngine';
import {
  createTerraformingGpuBudgetState,
  disposeTerraformingGpuBudgetState,
  recordTerraformingGpuSkippedFrameInPlace,
  resetTerraformingGpuBudgetPeaksInPlace,
  sampleTerraformingGpuBudgetSummary,
  setTerraformingGpuBudgetPresetInPlace,
  type TerraformingGpuBudgetState,
  type TerraformingGpuBudgetSummary,
} from '../utils/terraformingGpuBudgetEngine';
import {
  createAdaptiveMobileQualityState,
  disposeAdaptiveMobileQualityState,
  loadSavedAdaptiveQualityPreferences,
  sampleAdaptiveMobileQualitySummary,
  saveAdaptiveQualityPreferences,
  serializeAdaptiveMobileQualityPreferences,
  setAdaptiveQualityModeInPlace,
  setManualThermalPresetInPlace,
  type AdaptiveMobileQualityState,
  type AdaptiveMobileQualitySummary,
} from '../utils/adaptiveMobileQualityEngine';

function resolveInitialPreviewThermalPreset(): ThermalPresetId {
  const saved = loadSavedThermalPreset();
  if (saved) return saved;
  if (typeof window === 'undefined') return 'balanced';
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const deviceMemoryRaw =
    nav && 'deviceMemory' in nav
      ? (nav as Navigator & { deviceMemory?: number }).deviceMemory
      : null;
  return recommendDefaultThermalPreset({
    isMobileViewport: window.innerWidth <= 768,
    isCapacitorNative: Boolean(
      (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor
        ?.isNativePlatform?.(),
    ),
    devicePixelRatio: Number.isFinite(window.devicePixelRatio) ? window.devicePixelRatio : 1,
    hardwareConcurrency:
      nav && Number.isFinite(nav.hardwareConcurrency) ? nav.hardwareConcurrency : 4,
    deviceMemoryGb:
      typeof deviceMemoryRaw === 'number' && Number.isFinite(deviceMemoryRaw)
        ? deviceMemoryRaw
        : null,
  });
}

const THERMAL_PRESET_BUTTONS: ReadonlyArray<{
  readonly id: ThermalPresetId;
  readonly labelFa: string;
}> = Object.freeze([
  Object.freeze({ id: 'ultra_cool', labelFa: 'فوق‌خنک ۳۰' }),
  Object.freeze({ id: 'balanced', labelFa: 'متعادل ۴۵' }),
  Object.freeze({ id: 'high_quality', labelFa: 'کیفیت بالا ۶۰' }),
]);

const PREVIEW_REDUCED_MOTION_FAUNA_OPTIONS = { prefersReducedMotion: true } as const;
const PREVIEW_FLORA_WATER_OPTIONS = {
  waterLevel: PREVIEW_LAKE_WATER_LEVEL,
  minTerrainAboveWaterMargin: PREVIEW_FLORA_WATER_CLEARANCE,
} as const;

const PREVIEW_TERRAIN_SHADING_OPTIONS: TerrainShadingOptions = {
  rockSlopeStart: 0.42,
  rockSlopeFull: 0.85,
  palette: {
    drySoil: [0.49, 0.44, 0.34],
    grass: [0.24, 0.61, 0.29],
    rock: [0.36, 0.41, 0.43],
    sand: [0.64, 0.56, 0.42],
    snow: [0.92, 0.96, 0.98],
    cliffShadowTint: 0.16,
  },
};

interface PreviewWorld {
  grid: ReturnType<typeof createLivingTerrainGrid>;
  flow: ReturnType<typeof createLivingWaterFlowState>;
  surface: ReturnType<typeof createLivingWaterSurfaceState>;
  moisture: ReturnType<typeof createLivingSoilMoistureState>;
  forest: ReturnType<typeof createLivingForestGroveState>;
  fauna: ReturnType<typeof createLivingBiomeFaunaState>;
  atmosphere: ReturnType<typeof createLivingAtmosphereState>;
  dayNight: ReturnType<typeof createLivingDayNightPaletteState>;
  snow: ReturnType<typeof createLivingSnowAccumulationState>;
  erosion: ReturnType<typeof createLivingHydraulicErosionState>;
  geothermal: ReturnType<typeof createLivingGeothermalVentsState>;
  aeolian: ReturnType<typeof createLivingAeolianWindState>;
  weather: ReturnType<typeof createLivingWeatherCloudsState>;
  stormAurora: ReturnType<typeof createLivingStormAuroraState>;
  volcanism: ReturnType<typeof createLivingTectonicVolcanismState>;
  crystalGeode: ReturnType<typeof createLivingCrystalGeodeState>;
  bioluminescentFlora: ReturnType<typeof createLivingBioluminescentFloraState>;
  coralReef: ReturnType<typeof createLivingCoralReefState>;
  mangroveEstuary: ReturnType<typeof createLivingMangroveEstuaryState>;
  glacierIcefield: ReturnType<typeof createLivingGlacierIcefieldState>;
  settlementWindows: ReturnType<typeof createLivingSettlementWindowsState>;
  valleyMistGlow: ReturnType<typeof createLivingValleyMistAndGlowState>;
  placementState: ReturnType<typeof createLivingSpringPlacementState>;
}

function createPreviewWorld(initialSaveData?: LivingTerraformingSaveData | null): PreviewWorld {
  const grid = createLivingTerrainGrid({
    width: initialSaveData?.gridWidth ?? 24,
    height: initialSaveData?.gridHeight ?? 24,
    cellSize: initialSaveData?.cellSize ?? 1.15,
    minHeight: 0,
    maxHeight: 12,
    initialHeight: 0,
  });

  const flow = createLivingWaterFlowState(grid);

  if (initialSaveData && initialSaveData.heights && initialSaveData.heights.length > 0) {
    applyLivingTerraformingSaveToWorld({
      saveData: initialSaveData,
      grid,
      flow,
    });
  } else {
    sculptCuratedPreviewTerrain(grid, flow);
  }

  const surface = createLivingWaterSurfaceState(grid);
  const moisture = createLivingSoilMoistureState(grid);
  const forest = createLivingForestGroveState(grid);
  const fauna = createLivingBiomeFaunaState(grid);
  const atmosphere = createLivingAtmosphereState(grid, 'amber_sunset');
  const dayNight = createLivingDayNightPaletteState(
    initialSaveData?.dayNight?.stageId ?? 'pink_orange_sunset',
  );
  if (initialSaveData?.dayNight?.isSnowyNight !== undefined) {
    dayNight.snowStormOverride01 = initialSaveData.dayNight.isSnowyNight ? 1 : 0;
  }
  applyDayNightPaletteToAtmosphere(atmosphere, dayNight.palette, 1);
  const snow = createLivingSnowAccumulationState(grid, { seedAlpineCaps: true });
  const placementState = createLivingSpringPlacementState(grid);

  if (initialSaveData && initialSaveData.springs && initialSaveData.springs.length > 0) {
    for (const record of initialSaveData.springs) {
      if (record.x >= 0 && record.x < grid.width && record.z >= 0 && record.z < grid.height) {
        const spring = {
          id: placementState.nextId++,
          x: record.x,
          z: record.z,
          waterRate: record.waterRate,
        };
        placementState.springs.push(spring);
        setLivingWaterSource(flow, spring.x, spring.z, spring.waterRate);
      }
    }
  } else {
    const springWorld = gridToWorldCoords(grid, 11, 10);
    plantLivingSpring(grid, flow, placementState, springWorld.worldX, springWorld.worldZ, {
      waterRate: 0.38,
      minimumElevation: 1,
      minimumRise: 0.05,
    });
  }

  // Prime the 3 waterfall notches and lower lagoon gently before frame 0
  for (let i = 0; i < 8; i += 1) {
    stepLivingWaterFlow(grid, flow, 0.08);
  }
  for (let i = 0; i < 2; i += 1) {
    stepLivingSoilMoisture(grid, flow, moisture, 0.2, PREVIEW_FLORA_WATER_OPTIONS);
  }

  const savedToggles = initialSaveData?.systemToggles;
  const erosion = createLivingHydraulicErosionState(grid, {
    enabled: savedToggles?.erosion ?? DEFAULT_PREVIEW_SYSTEM_TOGGLES.erosion,
  });
  const geothermal = createLivingGeothermalVentsState(grid, {
    enabled: savedToggles?.geothermal ?? DEFAULT_PREVIEW_SYSTEM_TOGGLES.geothermal,
    seedVents: true,
    flow,
    targetVentCount: 2,
  });
  constrainGeothermalToPreviewZone(grid, geothermal, flow);

  const aeolian = createLivingAeolianWindState(grid, {
    enabled: savedToggles?.aeolian ?? DEFAULT_PREVIEW_SYSTEM_TOGGLES.aeolian,
    seedDunes: true,
    flow,
    targetSeedDuneCount: 7,
  });
  constrainAeolianToPreviewZone(grid, aeolian, flow);

  const weather = createLivingWeatherCloudsState(grid, {
    enabled: savedToggles?.weather ?? DEFAULT_PREVIEW_SYSTEM_TOGGLES.weather,
    seedClouds: true,
    flow,
    geothermal,
    aeolian,
    targetSeedCloudCount: 6,
  });
  const stormAurora = createLivingStormAuroraState(grid, {
    enabled: savedToggles?.stormAurora ?? DEFAULT_PREVIEW_SYSTEM_TOGGLES.stormAurora,
    seedEffects: true,
    atmosphere,
    weather,
    aeolian,
    geothermal,
    snow,
  });
  const volcanism = createLivingTectonicVolcanismState(grid, {
    enabled: savedToggles?.volcanism ?? DEFAULT_PREVIEW_SYSTEM_TOGGLES.volcanism,
    seedVents: true,
    flow,
    geothermal,
    targetVentCount: 2,
  });
  constrainVolcanismToPreviewZone(grid, volcanism);

  const crystalGeode = createLivingCrystalGeodeState(grid, {
    enabled: savedToggles?.crystalGeode ?? DEFAULT_PREVIEW_SYSTEM_TOGGLES.crystalGeode,
    seedGeodes: true,
    erosion,
    geothermal,
    stormAurora,
    volcanism,
    targetGeodeCount: 3,
  });
  constrainCrystalGeodesToPreviewZone(grid, crystalGeode);

  const bioluminescentFlora = createLivingBioluminescentFloraState(grid, {
    enabled: savedToggles?.bioluminescentFlora ?? DEFAULT_PREVIEW_SYSTEM_TOGGLES.bioluminescentFlora,
    seedGroves: true,
    moisture,
    forest,
    crystalGeode,
    volcanism,
    targetLanternCount: 4,
  });
  const coralReef = createLivingCoralReefState(grid, {
    enabled: savedToggles?.coralReef ?? DEFAULT_PREVIEW_SYSTEM_TOGGLES.coralReef,
    seedReefs: true,
    flow,
    moisture,
    crystalGeode,
    volcanism,
  });
  constrainCoralReefToPreviewZone(grid, coralReef, flow);

  const mangroveEstuary = createLivingMangroveEstuaryState(grid, {
    enabled: savedToggles?.mangroveEstuary ?? DEFAULT_PREVIEW_SYSTEM_TOGGLES.mangroveEstuary,
    seedTrees: true,
    flow,
    moisture,
    coralReef,
  });
  constrainMangrovesToPreviewZone(grid, mangroveEstuary, flow);

  const glacierIcefield = createLivingGlacierIcefieldState(grid, {
    enabled: savedToggles?.glacierIcefield ?? DEFAULT_PREVIEW_SYSTEM_TOGGLES.glacierIcefield,
    seedFormations: true,
    snow,
    erosion,
    geothermal,
    volcanism,
  });
  constrainGlacierToPreviewZone(grid, glacierIcefield);

  const settlementWindows = createLivingSettlementWindowsState(grid, {
    enabled: true,
    flow,
    waterLevel: PREVIEW_LAKE_WATER_LEVEL,
    minTerrainAboveWaterMargin: PREVIEW_FLORA_WATER_CLEARANCE,
    initialDuskGlow01: dayNight.palette.windowWarmGlow01,
  });

  const valleyMistGlow = createLivingValleyMistAndGlowState(grid, {
    enabled: true,
    mistEnabled: true,
    selectiveGlowEnabled: true,
    presetId: 'gentle_valley',
    flow,
    moisture,
    atmosphere,
    dayNight,
    settlementWindows,
    placementState,
    bioluminescentFlora,
    crystalGeode,
    volcanism,
    waterLevel: PREVIEW_LAKE_WATER_LEVEL,
  });

  return {
    grid,
    flow,
    surface,
    moisture,
    forest,
    fauna,
    atmosphere,
    dayNight,
    snow,
    erosion,
    geothermal,
    aeolian,
    weather,
    stormAurora,
    volcanism,
    crystalGeode,
    bioluminescentFlora,
    coralReef,
    mangroveEstuary,
    glacierIcefield,
    settlementWindows,
    valleyMistGlow,
    placementState,
  };
}

interface PreviewWaterSimulationProps
  extends Pick<
    PreviewWorld,
    | 'grid'
    | 'flow'
    | 'moisture'
    | 'forest'
    | 'fauna'
    | 'atmosphere'
    | 'dayNight'
    | 'snow'
    | 'erosion'
    | 'geothermal'
    | 'aeolian'
    | 'weather'
    | 'stormAurora'
    | 'volcanism'
    | 'crystalGeode'
    | 'bioluminescentFlora'
    | 'coralReef'
    | 'mangroveEstuary'
    | 'glacierIcefield'
    | 'settlementWindows'
    | 'valleyMistGlow'
    | 'placementState'
  > {
  prefersReducedMotion: boolean;
  isAudioMuted: boolean;
  thermalProfile: ThermalProfileConfig;
  gpuBudget: TerraformingGpuBudgetState;
  isDrawerOpen: boolean;
}

const PreviewWaterSimulation: React.FC<PreviewWaterSimulationProps> = ({
  grid,
  flow,
  moisture,
  forest,
  fauna,
  atmosphere,
  dayNight,
  snow,
  erosion,
  geothermal,
  aeolian,
  weather,
  stormAurora,
  volcanism,
  crystalGeode,
  bioluminescentFlora,
  coralReef,
  mangroveEstuary,
  glacierIcefield,
  settlementWindows,
  valleyMistGlow,
  placementState,
  prefersReducedMotion,
  isAudioMuted,
  thermalProfile,
  gpuBudget,
  isDrawerOpen,
}) => {
  const framePacerRef = useRef(createFramePacerState(0));
  const framePacerContextRef = useRef<{
    profile: ThermalProfileConfig;
    isDocumentHidden: boolean;
    isModalOverlayOpen: boolean;
  }>({
    profile: thermalProfile,
    isDocumentHidden: false,
    isModalOverlayOpen: isDrawerOpen,
  });
  framePacerContextRef.current.profile = thermalProfile;
  framePacerContextRef.current.isModalOverlayOpen = isDrawerOpen;

  const audioObserverRef = useRef(createTerraformingAudioObserverState(6));
  const audioObserverOutRef = useRef(createTerraformingAudioObserverOutput());
  const audioMutedRef = useRef<boolean>(isAudioMuted);
  audioMutedRef.current = isAudioMuted;
  const ambientAudioStateRef = useRef(createTerraformingAmbientAudioState());
  const ambientAudioOutRef = useRef(createTerraformingAmbientAudioOutput());
  const ambientSyncOutRef = useRef(createTerraformingAmbientSyncResult());
  const ambientAudioOptionsRef = useRef({
    placementState,
    prefersReducedMotion,
    mutedOverride: isAudioMuted,
    isDocumentHidden: false,
  });
  ambientAudioOptionsRef.current.placementState = placementState;
  ambientAudioOptionsRef.current.prefersReducedMotion = prefersReducedMotion;
  ambientAudioOptionsRef.current.mutedOverride = isAudioMuted;
  const audioSampleRef = useRef({
    treeCount: 0,
    saplingCount: 0,
    buildingCount: 0,
    litWindowCount: 0,
    wateredCellCount: 0,
    waterfallSpoutCount: 0,
    nowMs: 0,
    prefersReducedMotion: false,
  });
  audioSampleRef.current.prefersReducedMotion = prefersReducedMotion;

  const audioPlayOpts0Ref = useRef({
    intensity: 0.72,
    variantIndex: 0,
    prefersReducedMotion: false,
    mutedOverride: false as const,
  });
  audioPlayOpts0Ref.current.prefersReducedMotion = prefersReducedMotion;

  const audioPlayOpts1Ref = useRef({
    intensity: 0.64,
    variantIndex: 0,
    prefersReducedMotion: false,
    mutedOverride: false as const,
  });
  audioPlayOpts1Ref.current.prefersReducedMotion = prefersReducedMotion;
  // Reusable options structs to guarantee zero per-frame allocations in useFrame
  const atmosphereOptionsRef = useRef({
    prefersReducedMotion,
    moisture,
  });
  atmosphereOptionsRef.current.prefersReducedMotion = prefersReducedMotion;
  atmosphereOptionsRef.current.moisture = moisture;

  const dayNightOptionsRef = useRef({
    prefersReducedMotion,
    atmosphere,
  });
  dayNightOptionsRef.current.prefersReducedMotion = prefersReducedMotion;
  dayNightOptionsRef.current.atmosphere = atmosphere;

  const snowOptionsRef = useRef({
    flow,
    moisture,
    prefersReducedMotion,
  });
  snowOptionsRef.current.flow = flow;
  snowOptionsRef.current.moisture = moisture;
  snowOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  const erosionOptionsRef = useRef({
    snow,
    prefersReducedMotion,
  });
  erosionOptionsRef.current.snow = snow;
  erosionOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  const geothermalOptionsRef = useRef({
    flow,
    snow,
    moisture,
    atmosphere,
    erosion,
    prefersReducedMotion,
  });
  geothermalOptionsRef.current.flow = flow;
  geothermalOptionsRef.current.snow = snow;
  geothermalOptionsRef.current.moisture = moisture;
  geothermalOptionsRef.current.atmosphere = atmosphere;
  geothermalOptionsRef.current.erosion = erosion;
  geothermalOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  const aeolianOptionsRef = useRef({
    flow,
    moisture,
    forest,
    atmosphere,
    snow,
    geothermal,
    prefersReducedMotion,
  });
  aeolianOptionsRef.current.flow = flow;
  aeolianOptionsRef.current.moisture = moisture;
  aeolianOptionsRef.current.forest = forest;
  aeolianOptionsRef.current.atmosphere = atmosphere;
  aeolianOptionsRef.current.snow = snow;
  aeolianOptionsRef.current.geothermal = geothermal;
  aeolianOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  const weatherOptionsRef = useRef({
    flow,
    moisture,
    atmosphere,
    snow,
    geothermal,
    aeolian,
    prefersReducedMotion,
  });
  weatherOptionsRef.current.flow = flow;
  weatherOptionsRef.current.moisture = moisture;
  weatherOptionsRef.current.atmosphere = atmosphere;
  weatherOptionsRef.current.snow = snow;
  weatherOptionsRef.current.geothermal = geothermal;
  weatherOptionsRef.current.aeolian = aeolian;
  weatherOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  const stormAuroraOptionsRef = useRef({
    atmosphere,
    weather,
    aeolian,
    geothermal,
    snow,
    prefersReducedMotion,
  });
  stormAuroraOptionsRef.current.atmosphere = atmosphere;
  stormAuroraOptionsRef.current.weather = weather;
  stormAuroraOptionsRef.current.aeolian = aeolian;
  stormAuroraOptionsRef.current.geothermal = geothermal;
  stormAuroraOptionsRef.current.snow = snow;
  stormAuroraOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  const volcanismOptionsRef = useRef({
    flow,
    moisture,
    snow,
    geothermal,
    stormAurora,
    prefersReducedMotion,
  });
  volcanismOptionsRef.current.flow = flow;
  volcanismOptionsRef.current.moisture = moisture;
  volcanismOptionsRef.current.snow = snow;
  volcanismOptionsRef.current.geothermal = geothermal;
  volcanismOptionsRef.current.stormAurora = stormAurora;
  volcanismOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  const crystalGeodeOptionsRef = useRef({
    moisture,
    atmosphere,
    erosion,
    geothermal,
    stormAurora,
    volcanism,
    prefersReducedMotion,
  });
  crystalGeodeOptionsRef.current.moisture = moisture;
  crystalGeodeOptionsRef.current.atmosphere = atmosphere;
  crystalGeodeOptionsRef.current.erosion = erosion;
  crystalGeodeOptionsRef.current.geothermal = geothermal;
  crystalGeodeOptionsRef.current.stormAurora = stormAurora;
  crystalGeodeOptionsRef.current.volcanism = volcanism;
  crystalGeodeOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  const bioluminescentFloraOptionsRef = useRef({
    moisture,
    forest,
    atmosphere,
    weather,
    geothermal,
    volcanism,
    crystalGeode,
    prefersReducedMotion,
  });
  bioluminescentFloraOptionsRef.current.moisture = moisture;
  bioluminescentFloraOptionsRef.current.forest = forest;
  bioluminescentFloraOptionsRef.current.atmosphere = atmosphere;
  bioluminescentFloraOptionsRef.current.weather = weather;
  bioluminescentFloraOptionsRef.current.geothermal = geothermal;
  bioluminescentFloraOptionsRef.current.volcanism = volcanism;
  bioluminescentFloraOptionsRef.current.crystalGeode = crystalGeode;
  bioluminescentFloraOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  const coralReefOptionsRef = useRef({
    flow,
    moisture,
    atmosphere,
    weather,
    geothermal,
    volcanism,
    crystalGeode,
    prefersReducedMotion,
  });
  coralReefOptionsRef.current.flow = flow;
  coralReefOptionsRef.current.moisture = moisture;
  coralReefOptionsRef.current.atmosphere = atmosphere;
  coralReefOptionsRef.current.weather = weather;
  coralReefOptionsRef.current.geothermal = geothermal;
  coralReefOptionsRef.current.volcanism = volcanism;
  coralReefOptionsRef.current.crystalGeode = crystalGeode;
  coralReefOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  const mangroveEstuaryOptionsRef = useRef({
    flow,
    moisture,
    atmosphere,
    weather,
    geothermal,
    volcanism,
    crystalGeode,
    coralReef,
    prefersReducedMotion,
  });
  mangroveEstuaryOptionsRef.current.flow = flow;
  mangroveEstuaryOptionsRef.current.moisture = moisture;
  mangroveEstuaryOptionsRef.current.atmosphere = atmosphere;
  mangroveEstuaryOptionsRef.current.weather = weather;
  mangroveEstuaryOptionsRef.current.geothermal = geothermal;
  mangroveEstuaryOptionsRef.current.volcanism = volcanism;
  mangroveEstuaryOptionsRef.current.crystalGeode = crystalGeode;
  mangroveEstuaryOptionsRef.current.coralReef = coralReef;
  mangroveEstuaryOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  const glacierIcefieldOptionsRef = useRef({
    flow,
    moisture,
    atmosphere,
    snow,
    erosion,
    geothermal,
    aeolian,
    weather,
    volcanism,
    prefersReducedMotion,
  });
  glacierIcefieldOptionsRef.current.flow = flow;
  glacierIcefieldOptionsRef.current.moisture = moisture;
  glacierIcefieldOptionsRef.current.atmosphere = atmosphere;
  glacierIcefieldOptionsRef.current.snow = snow;
  glacierIcefieldOptionsRef.current.erosion = erosion;
  glacierIcefieldOptionsRef.current.geothermal = geothermal;
  glacierIcefieldOptionsRef.current.aeolian = aeolian;
  glacierIcefieldOptionsRef.current.weather = weather;
  glacierIcefieldOptionsRef.current.volcanism = volcanism;
  glacierIcefieldOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  const settlementWindowsOptionsRef = useRef({
    dayNight,
    atmosphere,
    prefersReducedMotion,
  });
  settlementWindowsOptionsRef.current.dayNight = dayNight;
  settlementWindowsOptionsRef.current.atmosphere = atmosphere;
  settlementWindowsOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  const valleyMistGlowOptionsRef = useRef({
    flow,
    moisture,
    atmosphere,
    dayNight,
    settlementWindows,
    placementState,
    bioluminescentFlora,
    crystalGeode,
    volcanism,
    waterLevel: PREVIEW_LAKE_WATER_LEVEL,
    applyToAtmosphereFog: true,
    prefersReducedMotion,
  });
  valleyMistGlowOptionsRef.current.flow = flow;
  valleyMistGlowOptionsRef.current.moisture = moisture;
  valleyMistGlowOptionsRef.current.atmosphere = atmosphere;
  valleyMistGlowOptionsRef.current.dayNight = dayNight;
  valleyMistGlowOptionsRef.current.settlementWindows = settlementWindows;
  valleyMistGlowOptionsRef.current.placementState = placementState;
  valleyMistGlowOptionsRef.current.bioluminescentFlora = bioluminescentFlora;
  valleyMistGlowOptionsRef.current.crystalGeode = crystalGeode;
  valleyMistGlowOptionsRef.current.volcanism = volcanism;
  valleyMistGlowOptionsRef.current.prefersReducedMotion = prefersReducedMotion;

  useFrame(({ clock, camera }, delta) => {
    const nowMs = clock.elapsedTime * 1000;
    const isHidden = typeof document !== 'undefined' && document.hidden;
    const pacerCtx = framePacerContextRef.current;
    pacerCtx.isDocumentHidden = isHidden;
    if (
      !shouldRenderFrameInPlace(
        framePacerRef.current,
        nowMs,
        pacerCtx as FramePacerContext,
      )
    ) {
      recordTerraformingGpuSkippedFrameInPlace(gpuBudget);
      return;
    }

    const simDelta =
      framePacerRef.current.lastDeltaSec > 0 ? framePacerRef.current.lastDeltaSec : delta;

    stepLivingWaterFlow(grid, flow, simDelta);
    stepLivingSoilMoisture(grid, flow, moisture, simDelta, PREVIEW_FLORA_WATER_OPTIONS);
    stepLivingForestGrove(grid, flow, moisture, forest, simDelta, PREVIEW_FLORA_WATER_OPTIONS);
    stepLivingBiomeFauna(
      grid,
      flow,
      moisture,
      forest,
      fauna,
      simDelta,
      prefersReducedMotion ? PREVIEW_REDUCED_MOTION_FAUNA_OPTIONS : undefined,
    );
    stepLivingAtmosphere(grid, atmosphere, simDelta, atmosphereOptionsRef.current);
    stepLivingDayNightPalette(grid, dayNight, simDelta, dayNightOptionsRef.current);
    stepLivingSnowAccumulation(grid, atmosphere, snow, simDelta, snowOptionsRef.current);
    if (settlementWindows.enabled) {
      stepLivingSettlementWindows(
        grid,
        settlementWindows,
        simDelta,
        settlementWindowsOptionsRef.current,
      );
    }
    if (erosion.enabled) {
      stepLivingHydraulicErosion(grid, flow, erosion, simDelta, erosionOptionsRef.current);
    }
    if (geothermal.enabled) {
      stepLivingGeothermalVents(grid, geothermal, simDelta, geothermalOptionsRef.current);
    }
    if (aeolian.enabled) {
      stepLivingAeolianWind(grid, aeolian, simDelta, aeolianOptionsRef.current);
    }
    if (weather.enabled) {
      stepLivingWeatherClouds(grid, weather, simDelta, weatherOptionsRef.current);
    }
    if (stormAurora.enabled) {
      stepLivingStormAurora(grid, stormAurora, simDelta, stormAuroraOptionsRef.current);
    }
    if (volcanism.enabled) {
      stepLivingTectonicVolcanism(grid, volcanism, simDelta, volcanismOptionsRef.current);
    }
    if (crystalGeode.enabled) {
      stepLivingCrystalGeodes(grid, crystalGeode, simDelta, crystalGeodeOptionsRef.current);
    }
    if (bioluminescentFlora.enabled) {
      stepLivingBioluminescentFlora(
        grid,
        bioluminescentFlora,
        simDelta,
        bioluminescentFloraOptionsRef.current,
      );
    }
    if (coralReef.enabled) {
      stepLivingCoralReef(
        grid,
        flow,
        coralReef,
        simDelta,
        coralReefOptionsRef.current,
      );
    }
    if (mangroveEstuary.enabled) {
      stepLivingMangroveEstuary(
        grid,
        mangroveEstuary,
        simDelta,
        mangroveEstuaryOptionsRef.current,
      );
    }
    if (glacierIcefield.enabled) {
      stepLivingGlacierIcefield(
        grid,
        glacierIcefield,
        simDelta,
        glacierIcefieldOptionsRef.current,
      );
    }
    stepLivingValleyMistAndGlow(
      grid,
      valleyMistGlow,
      simDelta,
      valleyMistGlowOptionsRef.current,
    );

    const audioSample = audioSampleRef.current;
    audioSample.treeCount = forest.activeCount;
    audioSample.saplingCount = forest.saplingCount;
    audioSample.buildingCount = settlementWindows.activeBuildingCount;
    audioSample.litWindowCount = settlementWindows.litWindowCount;
    audioSample.wateredCellCount = moisture.wetCellCount;
    audioSample.waterfallSpoutCount = flow.waterfallCrownCount;
    audioSample.nowMs = nowMs;

    const audioOut = stepTerraformingAudioObserverInPlace(
      audioObserverRef.current,
      audioSample,
      audioObserverOutRef.current,
    );
    if (!audioMutedRef.current && audioOut.emittedCueCount > 0) {
      if (audioOut.cueKind0) {
        audioPlayOpts0Ref.current.variantIndex = audioOut.cueVariant0;
        playTerraformingTactileSfx(audioOut.cueKind0, audioPlayOpts0Ref.current);
      }
      if (audioOut.cueKind1) {
        audioPlayOpts1Ref.current.variantIndex = audioOut.cueVariant1;
        playTerraformingTactileSfx(audioOut.cueKind1, audioPlayOpts1Ref.current);
      }
    }

    const ambientOptions = ambientAudioOptionsRef.current;
    ambientOptions.isDocumentHidden = isHidden;
    stepTerraformingAmbientAudioInPlace(
      ambientAudioStateRef.current,
      grid,
      flow,
      moisture,
      forest,
      fauna,
      dayNight,
      camera.position.x,
      camera.position.y,
      camera.position.z,
      nowMs,
      simDelta,
      ambientAudioOutRef.current,
      ambientOptions,
    );
    syncTerraformingAmbientAudioRuntime(
      ambientAudioOutRef.current,
      ambientOptions,
      ambientSyncOutRef.current,
    );
  });
  return <group name="preview_water_simulation" visible={false} />;
};

const PreviewTerrain: React.FC<
  Pick<
    PreviewWorld,
    | 'grid'
    | 'moisture'
    | 'snow'
    | 'erosion'
    | 'geothermal'
    | 'aeolian'
    | 'weather'
    | 'stormAurora'
    | 'volcanism'
    | 'crystalGeode'
    | 'bioluminescentFlora'
    | 'coralReef'
    | 'mangroveEstuary'
    | 'glacierIcefield'
  > & { enableShadows?: boolean }
> = ({
  grid,
  moisture,
  snow,
  erosion,
  geothermal,
  aeolian,
  weather,
  stormAurora,
  volcanism,
  crystalGeode,
  bioluminescentFlora,
  coralReef,
  mangroveEstuary,
  glacierIcefield,
  enableShadows = true,
}) => {
  const lastSyncedTickRef = useRef(-1);
  const lastSnowTickRef = useRef(-1);
  const lastHeightRevisionRef = useRef(-1);
  const lastAeolianHeightRevisionRef = useRef(-1);
  const lastVolcanismHeightRevisionRef = useRef(-1);
  const lastErosionTickRef = useRef(-1);
  const lastGeothermalTickRef = useRef(-1);
  const lastAeolianTickRef = useRef(-1);
  const lastWeatherTickRef = useRef(-1);
  const lastStormAuroraTickRef = useRef(-1);
  const lastVolcanismTickRef = useRef(-1);
  const lastCrystalGeodeTickRef = useRef(-1);
  const lastBioluminescentFloraTickRef = useRef(-1);
  const lastCoralReefTickRef = useRef(-1);
  const lastMangroveEstuaryTickRef = useRef(-1);
  const lastGlacierIcefieldTickRef = useRef(-1);
  const lastEnabledMaskRef = useRef(-1);
  const meshSyncResultRef = useRef<TerrainSyncResult>({
    updatedVertexCount: 0,
    minX: 0,
    maxX: 0,
    minZ: 0,
    maxZ: 0,
  });
  const shadingSyncResultRef = useRef<TerrainShadingSyncResult>({
    updatedVertexCount: 0,
    rockVertexCount: 0,
  });
  const meshSyncParamsRef = useRef<{
    geometry: THREE.BufferGeometry;
    grid: PreviewWorld['grid'];
  } | null>(null);
  const syncParamsRef = useRef<{
    geometry: THREE.BufferGeometry;
    grid: PreviewWorld['grid'];
    moistureGrid: Float32Array;
    options: TerrainShadingOptions;
  } | null>(null);
  const erosionColorParamsRef = useRef<{
    geometry: THREE.BufferGeometry;
    grid: PreviewWorld['grid'];
    erosion: PreviewWorld['erosion'];
  } | null>(null);
  const aeolianColorParamsRef = useRef<{
    geometry: THREE.BufferGeometry;
    grid: PreviewWorld['grid'];
    aeolian: PreviewWorld['aeolian'];
  } | null>(null);
  const geothermalColorParamsRef = useRef<{
    geometry: THREE.BufferGeometry;
    grid: PreviewWorld['grid'];
    geothermal: PreviewWorld['geothermal'];
  } | null>(null);
  const weatherColorParamsRef = useRef<{
    geometry: THREE.BufferGeometry;
    grid: PreviewWorld['grid'];
    weather: PreviewWorld['weather'];
  } | null>(null);
  const stormAuroraColorParamsRef = useRef<{
    geometry: THREE.BufferGeometry;
    grid: PreviewWorld['grid'];
    stormAurora: PreviewWorld['stormAurora'];
  } | null>(null);
  const volcanismColorParamsRef = useRef<{
    geometry: THREE.BufferGeometry;
    grid: PreviewWorld['grid'];
    volcanism: PreviewWorld['volcanism'];
  } | null>(null);
  const crystalGeodeColorParamsRef = useRef<{
    geometry: THREE.BufferGeometry;
    grid: PreviewWorld['grid'];
    crystalGeode: PreviewWorld['crystalGeode'];
  } | null>(null);
  const bioluminescentFloraColorParamsRef = useRef<{
    geometry: THREE.BufferGeometry;
    grid: PreviewWorld['grid'];
    bioluminescentFlora: PreviewWorld['bioluminescentFlora'];
  } | null>(null);
  const coralReefColorParamsRef = useRef<{
    geometry: THREE.BufferGeometry;
    grid: PreviewWorld['grid'];
    coralReef: PreviewWorld['coralReef'];
  } | null>(null);
  const mangroveEstuaryColorParamsRef = useRef<{
    geometry: THREE.BufferGeometry;
    grid: PreviewWorld['grid'];
    estuary: PreviewWorld['mangroveEstuary'];
  } | null>(null);
  const glacierIcefieldColorParamsRef = useRef<{
    geometry: THREE.BufferGeometry;
    grid: PreviewWorld['grid'];
    glacier: PreviewWorld['glacierIcefield'];
  } | null>(null);
  const snowColorParamsRef = useRef<{
    geometry: THREE.BufferGeometry;
    grid: PreviewWorld['grid'];
    snow: PreviewWorld['snow'];
  } | null>(null);

  const geometry = useMemo(() => {
    const terrainGeometry = createDynamicTerrainGeometry(grid);
    syncTerrainNormalsAndColors({
      geometry: terrainGeometry,
      grid,
      moistureGrid: moisture.moisture,
      options: PREVIEW_TERRAIN_SHADING_OPTIONS,
    });
    if (erosion.enabled) {
      applyErosionToTerrainColors({
        geometry: terrainGeometry,
        grid,
        erosion,
      });
    }
    if (aeolian.enabled) {
      applyAeolianToTerrainColors({
        geometry: terrainGeometry,
        grid,
        aeolian,
      });
    }
    if (geothermal.enabled) {
      applyGeothermalToTerrainColors({
        geometry: terrainGeometry,
        grid,
        geothermal,
      });
    }
    if (volcanism.enabled) {
      applyVolcanismToTerrainColors({
        geometry: terrainGeometry,
        grid,
        volcanism,
      });
    }
    if (crystalGeode.enabled) {
      applyCrystalGeodesToTerrainColors({
        geometry: terrainGeometry,
        grid,
        crystalGeode,
      });
    }
    if (bioluminescentFlora.enabled) {
      applyBioluminescentFloraToTerrainColors({
        geometry: terrainGeometry,
        grid,
        bioluminescentFlora,
      });
    }
    if (coralReef.enabled) {
      applyCoralReefToTerrainColors({
        geometry: terrainGeometry,
        grid,
        coralReef,
      });
    }
    if (mangroveEstuary.enabled) {
      applyMangroveEstuaryToTerrainColors({
        geometry: terrainGeometry,
        grid,
        estuary: mangroveEstuary,
      });
    }
    if (glacierIcefield.enabled) {
      applyGlacierIcefieldToTerrainColors({
        geometry: terrainGeometry,
        grid,
        glacier: glacierIcefield,
      });
    }
    if (weather.enabled) {
      applyWeatherToTerrainColors({
        geometry: terrainGeometry,
        grid,
        weather,
      });
    }
    if (stormAurora.enabled) {
      applyStormAuroraToTerrainColors({
        geometry: terrainGeometry,
        grid,
        stormAurora,
      });
    }
    applySnowpackToTerrainColors({
      geometry: terrainGeometry,
      grid,
      snow,
    });
    return terrainGeometry;
  }, [
    grid,
    moisture,
    snow,
    erosion,
    geothermal,
    aeolian,
    weather,
    stormAurora,
    volcanism,
    crystalGeode,
    bioluminescentFlora,
    coralReef,
    mangroveEstuary,
    glacierIcefield,
  ]);

  const skirtGeometry = useMemo(() => createTerrainSkirtGeometry(grid), [grid]);
  const terrainMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.9,
        metalness: 0.02,
        flatShading: true,
      }),
    [],
  );
  const skirtMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.02,
        flatShading: true,
      }),
    [],
  );

  useEffect(
    () => () => {
      disposeDynamicTerrainGeometry(skirtGeometry);
      terrainMaterial.dispose();
      skirtMaterial.dispose();
    },
    [skirtGeometry, terrainMaterial, skirtMaterial],
  );

  useEffect(() => {
    meshSyncParamsRef.current = {
      geometry,
      grid,
    };
    syncParamsRef.current = {
      geometry,
      grid,
      moistureGrid: moisture.moisture,
      options: PREVIEW_TERRAIN_SHADING_OPTIONS,
    };
    erosionColorParamsRef.current = {
      geometry,
      grid,
      erosion,
    };
    aeolianColorParamsRef.current = {
      geometry,
      grid,
      aeolian,
    };
    geothermalColorParamsRef.current = {
      geometry,
      grid,
      geothermal,
    };
    weatherColorParamsRef.current = {
      geometry,
      grid,
      weather,
    };
    stormAuroraColorParamsRef.current = {
      geometry,
      grid,
      stormAurora,
    };
    volcanismColorParamsRef.current = {
      geometry,
      grid,
      volcanism,
    };
    crystalGeodeColorParamsRef.current = {
      geometry,
      grid,
      crystalGeode,
    };
    bioluminescentFloraColorParamsRef.current = {
      geometry,
      grid,
      bioluminescentFlora,
    };
    coralReefColorParamsRef.current = {
      geometry,
      grid,
      coralReef,
    };
    mangroveEstuaryColorParamsRef.current = {
      geometry,
      grid,
      estuary: mangroveEstuary,
    };
    glacierIcefieldColorParamsRef.current = {
      geometry,
      grid,
      glacier: glacierIcefield,
    };
    snowColorParamsRef.current = {
      geometry,
      grid,
      snow,
    };
    lastSyncedTickRef.current = moisture.tick;
    lastSnowTickRef.current = snow.tick;
    lastHeightRevisionRef.current = erosion.heightRevision;
    lastAeolianHeightRevisionRef.current = aeolian.heightRevision;
    lastVolcanismHeightRevisionRef.current = volcanism.heightRevision;
    lastErosionTickRef.current = erosion.tick;
    lastGeothermalTickRef.current = geothermal.tick;
    lastAeolianTickRef.current = aeolian.tick;
    lastWeatherTickRef.current = weather.tick;
    lastStormAuroraTickRef.current = stormAurora.tick;
    lastVolcanismTickRef.current = volcanism.tick;
    lastCrystalGeodeTickRef.current = crystalGeode.tick;
    lastBioluminescentFloraTickRef.current = bioluminescentFlora.tick;
    lastCoralReefTickRef.current = coralReef.tick;
    lastMangroveEstuaryTickRef.current = mangroveEstuary.tick;
    lastGlacierIcefieldTickRef.current = glacierIcefield.tick;
    return () => {
      meshSyncParamsRef.current = null;
      syncParamsRef.current = null;
      erosionColorParamsRef.current = null;
      aeolianColorParamsRef.current = null;
      geothermalColorParamsRef.current = null;
      weatherColorParamsRef.current = null;
      stormAuroraColorParamsRef.current = null;
      volcanismColorParamsRef.current = null;
      crystalGeodeColorParamsRef.current = null;
      bioluminescentFloraColorParamsRef.current = null;
      coralReefColorParamsRef.current = null;
      mangroveEstuaryColorParamsRef.current = null;
      glacierIcefieldColorParamsRef.current = null;
      snowColorParamsRef.current = null;
      geometry.dispose();
    };
  }, [
    geometry,
    grid,
    moisture,
    snow,
    erosion,
    geothermal,
    aeolian,
    weather,
    stormAurora,
    volcanism,
    crystalGeode,
    bioluminescentFlora,
    coralReef,
    mangroveEstuary,
    glacierIcefield,
  ]);

  useFrame(() => {
    if (
      !meshSyncParamsRef.current ||
      !syncParamsRef.current ||
      !erosionColorParamsRef.current ||
      !aeolianColorParamsRef.current ||
      !geothermalColorParamsRef.current ||
      !weatherColorParamsRef.current ||
      !stormAuroraColorParamsRef.current ||
      !volcanismColorParamsRef.current ||
      !crystalGeodeColorParamsRef.current ||
      !bioluminescentFloraColorParamsRef.current ||
      !coralReefColorParamsRef.current ||
      !mangroveEstuaryColorParamsRef.current ||
      !glacierIcefieldColorParamsRef.current ||
      !snowColorParamsRef.current
    ) {
      return;
    }
    const enabledMask =
      (erosion.enabled ? 1 : 0) |
      (geothermal.enabled ? 2 : 0) |
      (aeolian.enabled ? 4 : 0) |
      (weather.enabled ? 8 : 0) |
      (stormAurora.enabled ? 16 : 0) |
      (volcanism.enabled ? 32 : 0) |
      (crystalGeode.enabled ? 64 : 0) |
      (bioluminescentFlora.enabled ? 128 : 0) |
      (coralReef.enabled ? 256 : 0) |
      (mangroveEstuary.enabled ? 512 : 0) |
      (glacierIcefield.enabled ? 1024 : 0);
    const enabledChanged = enabledMask !== lastEnabledMaskRef.current;

    const heightChanged =
      erosion.heightRevision !== lastHeightRevisionRef.current ||
      aeolian.heightRevision !== lastAeolianHeightRevisionRef.current ||
      volcanism.heightRevision !== lastVolcanismHeightRevisionRef.current;
    const moistureChanged = moisture.tick !== lastSyncedTickRef.current;
    const snowChanged =
      snow.tick < lastSnowTickRef.current || snow.tick - lastSnowTickRef.current >= 3;
    const erosionChanged =
      erosion.enabled &&
      (erosion.tick < lastErosionTickRef.current || erosion.tick - lastErosionTickRef.current >= 4);
    const geothermalChanged =
      geothermal.enabled &&
      (geothermal.tick < lastGeothermalTickRef.current ||
        geothermal.tick - lastGeothermalTickRef.current >= 4);
    const aeolianChanged =
      aeolian.enabled &&
      (aeolian.tick < lastAeolianTickRef.current ||
        aeolian.tick - lastAeolianTickRef.current >= 4);
    const weatherChanged =
      weather.enabled &&
      (weather.tick < lastWeatherTickRef.current ||
        weather.tick - lastWeatherTickRef.current >= 4);
    const stormAuroraChanged =
      stormAurora.enabled &&
      (stormAurora.tick < lastStormAuroraTickRef.current ||
        stormAurora.tick - lastStormAuroraTickRef.current >= 4);
    const volcanismChanged =
      volcanism.enabled &&
      (volcanism.tick < lastVolcanismTickRef.current ||
        volcanism.tick - lastVolcanismTickRef.current >= 4);
    const crystalGeodeChanged =
      crystalGeode.enabled &&
      (crystalGeode.tick < lastCrystalGeodeTickRef.current ||
        crystalGeode.tick - lastCrystalGeodeTickRef.current >= 4);
    const bioluminescentFloraChanged =
      bioluminescentFlora.enabled &&
      (bioluminescentFlora.tick < lastBioluminescentFloraTickRef.current ||
        bioluminescentFlora.tick - lastBioluminescentFloraTickRef.current >= 4);
    const coralReefChanged =
      coralReef.enabled &&
      (coralReef.tick < lastCoralReefTickRef.current ||
        coralReef.tick - lastCoralReefTickRef.current >= 4);
    const mangroveEstuaryChanged =
      mangroveEstuary.enabled &&
      (mangroveEstuary.tick < lastMangroveEstuaryTickRef.current ||
        mangroveEstuary.tick - lastMangroveEstuaryTickRef.current >= 4);
    const glacierIcefieldChanged =
      glacierIcefield.enabled &&
      (glacierIcefield.tick < lastGlacierIcefieldTickRef.current ||
        glacierIcefield.tick - lastGlacierIcefieldTickRef.current >= 4);
    if (
      !enabledChanged &&
      !heightChanged &&
      !moistureChanged &&
      !snowChanged &&
      !erosionChanged &&
      !geothermalChanged &&
      !aeolianChanged &&
      !weatherChanged &&
      !stormAuroraChanged &&
      !volcanismChanged &&
      !crystalGeodeChanged &&
      !bioluminescentFloraChanged &&
      !coralReefChanged &&
      !mangroveEstuaryChanged &&
      !glacierIcefieldChanged
    ) {
      return;
    }

    if (heightChanged) {
      lastHeightRevisionRef.current = erosion.heightRevision;
      lastAeolianHeightRevisionRef.current = aeolian.heightRevision;
      lastVolcanismHeightRevisionRef.current = volcanism.heightRevision;
      syncTerrainMeshRegion(meshSyncParamsRef.current, meshSyncResultRef.current);
      syncTerrainSkirtTopEdge(skirtGeometry, grid);
    }
    lastEnabledMaskRef.current = enabledMask;
    lastSyncedTickRef.current = moisture.tick;
    lastSnowTickRef.current = snow.tick;
    lastErosionTickRef.current = erosion.tick;
    lastGeothermalTickRef.current = geothermal.tick;
    lastAeolianTickRef.current = aeolian.tick;
    lastWeatherTickRef.current = weather.tick;
    lastStormAuroraTickRef.current = stormAurora.tick;
    lastVolcanismTickRef.current = volcanism.tick;
    lastCrystalGeodeTickRef.current = crystalGeode.tick;
    lastBioluminescentFloraTickRef.current = bioluminescentFlora.tick;
    lastCoralReefTickRef.current = coralReef.tick;
    lastMangroveEstuaryTickRef.current = mangroveEstuary.tick;
    lastGlacierIcefieldTickRef.current = glacierIcefield.tick;
    syncTerrainNormalsAndColors(syncParamsRef.current, shadingSyncResultRef.current);
    if (erosion.enabled) {
      applyErosionToTerrainColors(erosionColorParamsRef.current);
    }
    if (aeolian.enabled) {
      applyAeolianToTerrainColors(aeolianColorParamsRef.current);
    }
    if (geothermal.enabled) {
      applyGeothermalToTerrainColors(geothermalColorParamsRef.current);
    }
    if (volcanism.enabled) {
      applyVolcanismToTerrainColors(volcanismColorParamsRef.current);
    }
    if (crystalGeode.enabled) {
      applyCrystalGeodesToTerrainColors(crystalGeodeColorParamsRef.current);
    }
    if (bioluminescentFlora.enabled) {
      applyBioluminescentFloraToTerrainColors(bioluminescentFloraColorParamsRef.current);
    }
    if (coralReef.enabled) {
      applyCoralReefToTerrainColors(coralReefColorParamsRef.current);
    }
    if (mangroveEstuary.enabled) {
      applyMangroveEstuaryToTerrainColors(mangroveEstuaryColorParamsRef.current);
    }
    if (glacierIcefield.enabled) {
      applyGlacierIcefieldToTerrainColors(glacierIcefieldColorParamsRef.current);
    }
    if (weather.enabled) {
      applyWeatherToTerrainColors(weatherColorParamsRef.current);
    }
    if (stormAurora.enabled) {
      applyStormAuroraToTerrainColors(stormAuroraColorParamsRef.current);
    }
    applySnowpackToTerrainColors(snowColorParamsRef.current);
  });

  return (
    <group name="preview_terrain_with_skirt">
      <mesh
        geometry={geometry}
        material={terrainMaterial}
        receiveShadow={enableShadows}
        castShadow={enableShadows}
      />
      <mesh
        geometry={skirtGeometry}
        material={skirtMaterial}
        receiveShadow={enableShadows}
        castShadow={enableShadows}
      />
    </group>
  );
};


function renderDayNightStageIcon(stageId: DayNightStageId): React.ReactNode {
  if (stageId === 'warm_day') {
    return <Sun className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
  if (stageId === 'pink_orange_sunset') {
    return <Sunset className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
  if (stageId === 'violet_twilight') {
    return <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
  return <MoonStar className="h-4 w-4 shrink-0" aria-hidden="true" />;
}

type PreviewDrawerTab =
  | 'atmosphere'
  | 'valley_mist'
  | 'gpu_audit'
  | 'erosion'
  | 'geothermal'
  | 'aeolian'
  | 'weather'
  | 'storm_aurora'
  | 'volcanism'
  | 'crystal_geode'
  | 'bioluminescence'
  | 'coral_reef'
  | 'mangrove_estuary'
  | 'glacier_icefield';

export interface TerraformingPreviewProps {
  readonly onBackToGame?: () => void;
  readonly initialSaveData?: LivingTerraformingSaveData | null;
  readonly onSaveTerraforming?: (saveData: LivingTerraformingSaveData) => void;
  readonly planetName?: string;
  readonly planetId?: string;
  readonly seedId?: string;
  readonly isEmbeddedInGame?: boolean;
}

export const TerraformingPreview: React.FC<TerraformingPreviewProps> = ({
  onBackToGame,
  initialSaveData,
  onSaveTerraforming,
  planetName,
  planetId = 'home_planet',
  seedId,
  isEmbeddedInGame = false,
}) => {
  const effectiveInitialSave = useMemo(() => {
    if (initialSaveData) return initialSaveData;
    return loadPersistedTerraformingState(planetId);
  }, [initialSaveData, planetId]);

  const [world] = useState(() => createPreviewWorld(effectiveInitialSave));
  const [placementRevision, setPlacementRevision] = useState(0);
  const [thermalPresetId, setThermalPresetId] = useState<ThermalPresetId>(
    resolveInitialPreviewThermalPreset,
  );
  const thermalProfile = useMemo(() => getThermalProfile(thermalPresetId), [thermalPresetId]);
  const [gpuBudget] = useState<TerraformingGpuBudgetState>(() =>
    createTerraformingGpuBudgetState(thermalPresetId),
  );
  const [gpuBudgetSummary, setGpuBudgetSummary] = useState<TerraformingGpuBudgetSummary>(() =>
    sampleTerraformingGpuBudgetSummary(gpuBudget),
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [adaptiveQuality] = useState<AdaptiveMobileQualityState>(() => {
    const saved = loadSavedAdaptiveQualityPreferences();
    return createAdaptiveMobileQualityState({
      mode: saved?.mode ?? 'auto',
      initialTier: saved?.manualPresetId ?? thermalPresetId,
      prefersReducedMotion,
    });
  });
  const [adaptiveQualitySummary, setAdaptiveQualitySummary] = useState<AdaptiveMobileQualitySummary>(() =>
    sampleAdaptiveMobileQualitySummary(adaptiveQuality),
  );
  const [dayNightSummary, setDayNightSummary] = useState<LivingDayNightPaletteSummary>(() =>
    sampleLivingDayNightPaletteSummary(world.dayNight),
  );
  const [autoCycle, setAutoCycle] = useState<boolean>(false);
  const [isAtmospherePanelOpen, setIsAtmospherePanelOpen] = useState<boolean>(false);
  const [drawerTab, setDrawerTab] = useState<PreviewDrawerTab>('atmosphere');
  const [erosionEnabled, setErosionEnabled] = useState<boolean>(
    () => effectiveInitialSave?.systemToggles?.erosion ?? DEFAULT_PREVIEW_SYSTEM_TOGGLES.erosion,
  );
  const [geothermalEnabled, setGeothermalEnabled] = useState<boolean>(
    () => effectiveInitialSave?.systemToggles?.geothermal ?? DEFAULT_PREVIEW_SYSTEM_TOGGLES.geothermal,
  );
  const [aeolianEnabled, setAeolianEnabled] = useState<boolean>(
    () => effectiveInitialSave?.systemToggles?.aeolian ?? DEFAULT_PREVIEW_SYSTEM_TOGGLES.aeolian,
  );
  const [weatherEnabled, setWeatherEnabled] = useState<boolean>(
    () => effectiveInitialSave?.systemToggles?.weather ?? DEFAULT_PREVIEW_SYSTEM_TOGGLES.weather,
  );
  const [stormAuroraEnabled, setStormAuroraEnabled] = useState<boolean>(
    () => effectiveInitialSave?.systemToggles?.stormAurora ?? DEFAULT_PREVIEW_SYSTEM_TOGGLES.stormAurora,
  );
  const [volcanismEnabled, setVolcanismEnabled] = useState<boolean>(
    () => effectiveInitialSave?.systemToggles?.volcanism ?? DEFAULT_PREVIEW_SYSTEM_TOGGLES.volcanism,
  );
  const [crystalGeodeEnabled, setCrystalGeodeEnabled] = useState<boolean>(
    () => effectiveInitialSave?.systemToggles?.crystalGeode ?? DEFAULT_PREVIEW_SYSTEM_TOGGLES.crystalGeode,
  );
  const [bioluminescentFloraEnabled, setBioluminescentFloraEnabled] = useState<boolean>(
    () => effectiveInitialSave?.systemToggles?.bioluminescentFlora ?? DEFAULT_PREVIEW_SYSTEM_TOGGLES.bioluminescentFlora,
  );
  const [coralReefEnabled, setCoralReefEnabled] = useState<boolean>(
    () => effectiveInitialSave?.systemToggles?.coralReef ?? DEFAULT_PREVIEW_SYSTEM_TOGGLES.coralReef,
  );
  const [mangroveEstuaryEnabled, setMangroveEstuaryEnabled] = useState<boolean>(
    () => effectiveInitialSave?.systemToggles?.mangroveEstuary ?? DEFAULT_PREVIEW_SYSTEM_TOGGLES.mangroveEstuary,
  );
  const [glacierIcefieldEnabled, setGlacierIcefieldEnabled] = useState<boolean>(
    () => effectiveInitialSave?.systemToggles?.glacierIcefield ?? DEFAULT_PREVIEW_SYSTEM_TOGGLES.glacierIcefield,
  );
  const [snowSummary, setSnowSummary] = useState<LivingSnowAccumulationSummary>(() =>
    sampleLivingSnowAccumulationSummary(world.snow),
  );
  const [erosionSummary, setErosionSummary] = useState<LivingHydraulicErosionSummary>(() =>
    sampleLivingHydraulicErosionSummary(world.erosion),
  );
  const [geothermalSummary, setGeothermalSummary] = useState<LivingGeothermalVentsSummary>(() =>
    sampleLivingGeothermalSummary(world.geothermal),
  );
  const [aeolianSummary, setAeolianSummary] = useState<LivingAeolianWindSummary>(() =>
    sampleLivingAeolianSummary(world.aeolian),
  );
  const [weatherSummary, setWeatherSummary] = useState<LivingWeatherCloudsSummary>(() =>
    sampleLivingWeatherSummary(world.weather),
  );
  const [stormAuroraSummary, setStormAuroraSummary] = useState<LivingStormAuroraSummary>(() =>
    sampleLivingStormAuroraSummary(world.stormAurora),
  );
  const [volcanismSummary, setVolcanismSummary] = useState<LivingTectonicVolcanismSummary>(() =>
    sampleLivingTectonicVolcanismSummary(world.volcanism),
  );
  const [crystalGeodeSummary, setCrystalGeodeSummary] = useState<LivingCrystalGeodeSummary>(() =>
    sampleLivingCrystalGeodeSummary(world.crystalGeode),
  );
  const [bioluminescentFloraSummary, setBioluminescentFloraSummary] =
    useState<LivingBioluminescentFloraSummary>(() =>
      sampleLivingBioluminescentFloraSummary(world.bioluminescentFlora),
    );
  const [coralReefSummary, setCoralReefSummary] = useState<LivingCoralReefSummary>(() =>
    sampleLivingCoralReefSummary(world.coralReef),
  );
  const [mangroveEstuarySummary, setMangroveEstuarySummary] = useState<LivingMangroveEstuarySummary>(() =>
    sampleLivingMangroveEstuarySummary(world.mangroveEstuary),
  );
  const [glacierIcefieldSummary, setGlacierIcefieldSummary] = useState<LivingGlacierIcefieldSummary>(() =>
    sampleLivingGlacierIcefieldSummary(world.glacierIcefield),
  );
  const [settlementWindowsEnabled, setSettlementWindowsEnabled] = useState<boolean>(
    () => world.settlementWindows.enabled,
  );
  const [settlementWindowsSummary, setSettlementWindowsSummary] =
    useState<LivingSettlementWindowsSummary>(() =>
      sampleLivingSettlementWindowsSummary(world.settlementWindows),
    );
  const [valleyMistSummary, setValleyMistSummary] = useState<LivingValleyMistAndGlowSummary>(() =>
    sampleLivingValleyMistAndGlowSummary(world.valleyMistGlow),
  );
  const [isAudioMuted, setIsAudioMuted] = useState<boolean>(
    () => getTerraformingAudioPreferences().muted,
  );
  const impactWorld = useMemo(() => gridToWorldCoords(world.grid, 16, 12), [world.grid]);
  const springImpactPos = useMemo<readonly [number, number, number]>(
    () => [impactWorld.worldX, 2.5, impactWorld.worldZ],
    [impactWorld.worldX, impactWorld.worldZ],
  );
  const [activeSculptTool, setActiveSculptTool] = useState<SculptToolId>('raise');
  const [isZenMode, setIsZenMode] = useState<boolean>(false);
  const [isZenOrbitPaused, setIsZenOrbitPaused] = useState<boolean>(false);
  const [zenScreenshotStatus, setZenScreenshotStatus] = useState<'idle' | 'captured' | 'error'>(
    'idle',
  );
  const captureScreenshotRef = useRef<(() => string | null) | null>(null);
  const screenshotResetTimerRef = useRef<number | null>(null);
  const brushPosRef = useRef<{ x: number; z: number; visible: boolean }>({
    x: impactWorld.worldX,
    z: impactWorld.worldZ,
    visible: false,
  });

  const sculptRaycastGeo = useMemo(
    () =>
      new THREE.PlaneGeometry(
        world.grid.width * world.grid.cellSize,
        world.grid.height * world.grid.cellSize,
      ),
    [world.grid.cellSize, world.grid.height, world.grid.width],
  );
  const sculptRaycastMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        colorWrite: false,
        depthWrite: false,
      }),
    [],
  );

  useEffect(
    () => () => {
      sculptRaycastGeo.dispose();
      sculptRaycastMat.dispose();
    },
    [sculptRaycastGeo, sculptRaycastMat],
  );

  const activeLayerCount = useMemo(() => {
    let count = 5; // Terrain, Atmosphere, Water/Springs, Snow, ValleyMist
    if (settlementWindowsEnabled) count += 1;
    if (erosionEnabled) count += 1;
    if (geothermalEnabled) count += 1;
    if (aeolianEnabled) count += 1;
    if (weatherEnabled) count += 1;
    if (stormAuroraEnabled) count += 1;
    if (volcanismEnabled) count += 1;
    if (crystalGeodeEnabled) count += 1;
    if (bioluminescentFloraEnabled) count += 1;
    if (coralReefEnabled) count += 1;
    if (mangroveEstuaryEnabled) count += 1;
    if (glacierIcefieldEnabled) count += 1;
    return count;
  }, [
    aeolianEnabled,
    bioluminescentFloraEnabled,
    coralReefEnabled,
    crystalGeodeEnabled,
    erosionEnabled,
    geothermalEnabled,
    glacierIcefieldEnabled,
    mangroveEstuaryEnabled,
    settlementWindowsEnabled,
    stormAuroraEnabled,
    volcanismEnabled,
    weatherEnabled,
  ]);

  const activePointLightCount = useMemo(() => {
    void placementRevision;
    let lights = 1 + world.placementState.springs.length; // Atmosphere springLight + planted springs
    if (settlementWindowsEnabled) lights += 1;
    if (volcanismEnabled) lights += 1;
    if (crystalGeodeEnabled) lights += 1;
    if (bioluminescentFloraEnabled) lights += 1;
    if (mangroveEstuaryEnabled) lights += 1;
    if (glacierIcefieldEnabled) lights += 1;
    if (stormAuroraEnabled) lights += 1;
    return lights;
  }, [
    bioluminescentFloraEnabled,
    crystalGeodeEnabled,
    glacierIcefieldEnabled,
    mangroveEstuaryEnabled,
    placementRevision,
    settlementWindowsEnabled,
    stormAuroraEnabled,
    volcanismEnabled,
    world.placementState.springs.length,
  ]);

  const handleSelectAutoQuality = useCallback(() => {
    const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio : 1;
    setAdaptiveQualityModeInPlace(adaptiveQuality, 'auto', rawDpr);
    saveAdaptiveQualityPreferences(serializeAdaptiveMobileQualityPreferences(adaptiveQuality));
    setAdaptiveQualitySummary(sampleAdaptiveMobileQualitySummary(adaptiveQuality));
    setThermalPresetId(adaptiveQuality.currentTier);
    setTerraformingGpuBudgetPresetInPlace(gpuBudget, adaptiveQuality.currentTier);
    setGpuBudgetSummary(sampleTerraformingGpuBudgetSummary(gpuBudget));
  }, [adaptiveQuality, gpuBudget]);

  const handleSelectThermalPreset = useCallback(
    (presetId: ThermalPresetId) => {
      const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio : 1;
      setAdaptiveQualityModeInPlace(adaptiveQuality, 'manual', rawDpr);
      setManualThermalPresetInPlace(adaptiveQuality, presetId, rawDpr);
      saveAdaptiveQualityPreferences(serializeAdaptiveMobileQualityPreferences(adaptiveQuality));
      saveThermalPreset(presetId);
      setThermalPresetId(presetId);
      setAdaptiveQualitySummary(sampleAdaptiveMobileQualitySummary(adaptiveQuality));
      setTerraformingGpuBudgetPresetInPlace(gpuBudget, presetId);
      setGpuBudgetSummary(sampleTerraformingGpuBudgetSummary(gpuBudget));
    },
    [adaptiveQuality, gpuBudget],
  );

  const handleResetGpuPeaks = useCallback(() => {
    resetTerraformingGpuBudgetPeaksInPlace(gpuBudget);
    setGpuBudgetSummary(sampleTerraformingGpuBudgetSummary(gpuBudget));
  }, [gpuBudget]);

  const collapseAtmospherePanel = useCallback(() => {
    setIsAtmospherePanelOpen(false);
  }, []);

  const handleEnterZenMode = useCallback(
    (event?: React.MouseEvent<HTMLButtonElement>) => {
      event?.stopPropagation();
      setIsAtmospherePanelOpen(false);
      setIsZenOrbitPaused(prefersReducedMotion);
      setZenScreenshotStatus('idle');
      setIsZenMode(true);
      playTerraformingTactileSfx('wood_pop_in', {
        intensity: 0.62,
        prefersReducedMotion,
      });
    },
    [prefersReducedMotion],
  );

  const handleExitZenMode = useCallback(() => {
    setIsZenMode(false);
    setIsZenOrbitPaused(false);
    setZenScreenshotStatus('idle');
    playTerraformingTactileSfx('wood_pop_in', {
      intensity: 0.52,
      prefersReducedMotion,
    });
  }, [prefersReducedMotion]);

  const handleToggleZenOrbitPause = useCallback(() => {
    if (prefersReducedMotion) return;
    setIsZenOrbitPaused((paused) => !paused);
  }, [prefersReducedMotion]);

  const handleUserPausedZenOrbit = useCallback(() => {
    setIsZenOrbitPaused(true);
  }, []);

  const handleCaptureZenScreenshot = useCallback(() => {
    const dataUrl = captureScreenshotRef.current?.() ?? null;
    if (!dataUrl || typeof document === 'undefined') {
      setZenScreenshotStatus('error');
      return;
    }

    try {
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = buildZenScreenshotFilename(world.dayNight.palette.stageId);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setZenScreenshotStatus('captured');
      playTerraformingTactileSfx('wood_pop_in', {
        intensity: 0.85,
        prefersReducedMotion,
      });
    } catch {
      setZenScreenshotStatus('error');
      return;
    }

    if (typeof window !== 'undefined') {
      if (screenshotResetTimerRef.current !== null) {
        window.clearTimeout(screenshotResetTimerRef.current);
      }
      screenshotResetTimerRef.current = window.setTimeout(() => {
        setZenScreenshotStatus('idle');
        screenshotResetTimerRef.current = null;
      }, 1400);
    }
  }, [prefersReducedMotion, world.dayNight]);

  useEffect(
    () => () => {
      if (typeof window !== 'undefined' && screenshotResetTimerRef.current !== null) {
        window.clearTimeout(screenshotResetTimerRef.current);
        screenshotResetTimerRef.current = null;
      }
    },
    [],
  );

  const saveRevisionRef = useRef<number>(
    effectiveInitialSave && Number.isFinite(effectiveInitialSave.revision)
      ? Math.max(0, Math.trunc(effectiveInitialSave.revision))
      : 0,
  );
  const hasSavedOnExitRef = useRef<boolean>(false);

  const handleSaveCurrentState = useCallback(() => {
    const nextRevision = saveRevisionRef.current + 1;
    saveRevisionRef.current = nextRevision;
    const saved = serializeLivingTerraformingState({
      grid: world.grid,
      springs: world.placementState.springs,
      dayNight: world.dayNight,
      systemToggles: {
        erosion: erosionEnabled,
        geothermal: geothermalEnabled,
        aeolian: aeolianEnabled,
        weather: weatherEnabled,
        stormAurora: stormAuroraEnabled,
        volcanism: volcanismEnabled,
        crystalGeode: crystalGeodeEnabled,
        bioluminescentFlora: bioluminescentFloraEnabled,
        coralReef: coralReefEnabled,
        mangroveEstuary: mangroveEstuaryEnabled,
        glacierIcefield: glacierIcefieldEnabled,
      },
      planetId,
      seedId,
      revision: nextRevision,
    });
    savePersistedTerraformingState(saved);
    onSaveTerraforming?.(saved);
    return saved;
  }, [
    world,
    erosionEnabled,
    geothermalEnabled,
    aeolianEnabled,
    weatherEnabled,
    stormAuroraEnabled,
    volcanismEnabled,
    crystalGeodeEnabled,
    bioluminescentFloraEnabled,
    coralReefEnabled,
    mangroveEstuaryEnabled,
    glacierIcefieldEnabled,
    planetId,
    seedId,
    onSaveTerraforming,
  ]);

  const saveCurrentStateRef = useRef(handleSaveCurrentState);
  saveCurrentStateRef.current = handleSaveCurrentState;

  const handleBackToGameClick = useCallback(
    (event?: React.MouseEvent<HTMLButtonElement>) => {
      event?.stopPropagation();
      if (!hasSavedOnExitRef.current) {
        hasSavedOnExitRef.current = true;
        saveCurrentStateRef.current();
      }
      if (onBackToGame) {
        onBackToGame();
      } else {
        navigateBackToGame();
      }
    },
    [onBackToGame],
  );

  useHardwareBackDismiss(isZenMode, handleExitZenMode, {
    id: 'terraforming_preview_zen_mode',
    priority: 40,
    labelFa: 'خروج از حالت تماشا',
  });

  useHardwareBackDismiss(isAtmospherePanelOpen, collapseAtmospherePanel, {
    id: 'terraforming_preview_atmosphere_drawer',
    priority: 20,
    labelFa: 'بستن پنل اقلیم و زمین‌ساخت',
  });

  useHardwareBackDismiss(!isZenMode && !isAtmospherePanelOpen, () => handleBackToGameClick(), {
    id: 'terraforming_preview_root_exit',
    priority: 10,
    labelFa: 'بازگشت به بازی اصلی',
  });

  useEffect(() => {
    if (!isZenMode || typeof window === 'undefined') {
      return undefined;
    }
    const handleZenKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.code !== 'Space') return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'BUTTON' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (prefersReducedMotion) return;
      event.preventDefault();
      setIsZenOrbitPaused((paused) => !paused);
    };
    window.addEventListener('keydown', handleZenKeyDown);
    return () => {
      window.removeEventListener('keydown', handleZenKeyDown);
    };
  }, [isZenMode, prefersReducedMotion]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
    };
    media.addEventListener('change', onChange);
    return () => {
      media.removeEventListener('change', onChange);
    };
  }, []);

  // Poll living planet summaries gently while drawer or 24h auto-cycle is active (never inside useFrame)
  useEffect(() => {
    if (!isAtmospherePanelOpen && !autoCycle) return undefined;
    setDayNightSummary(sampleLivingDayNightPaletteSummary(world.dayNight));
    if (isAtmospherePanelOpen) {
      setSnowSummary(sampleLivingSnowAccumulationSummary(world.snow));
      setErosionSummary(sampleLivingHydraulicErosionSummary(world.erosion));
      setGeothermalSummary(sampleLivingGeothermalSummary(world.geothermal));
      setAeolianSummary(sampleLivingAeolianSummary(world.aeolian));
      setWeatherSummary(sampleLivingWeatherSummary(world.weather));
      setStormAuroraSummary(sampleLivingStormAuroraSummary(world.stormAurora));
      setVolcanismSummary(sampleLivingTectonicVolcanismSummary(world.volcanism));
      setCrystalGeodeSummary(sampleLivingCrystalGeodeSummary(world.crystalGeode));
      setBioluminescentFloraSummary(
        sampleLivingBioluminescentFloraSummary(world.bioluminescentFlora),
      );
      setCoralReefSummary(sampleLivingCoralReefSummary(world.coralReef));
      setMangroveEstuarySummary(sampleLivingMangroveEstuarySummary(world.mangroveEstuary));
      setGlacierIcefieldSummary(sampleLivingGlacierIcefieldSummary(world.glacierIcefield));
      setSettlementWindowsSummary(sampleLivingSettlementWindowsSummary(world.settlementWindows));
      setValleyMistSummary(sampleLivingValleyMistAndGlowSummary(world.valleyMistGlow));
      setGpuBudgetSummary(sampleTerraformingGpuBudgetSummary(gpuBudget));
      setAdaptiveQualitySummary(sampleAdaptiveMobileQualitySummary(adaptiveQuality));
    }
    const timer = window.setInterval(() => {
      setDayNightSummary(sampleLivingDayNightPaletteSummary(world.dayNight));
      if (!isAtmospherePanelOpen) return;
      setSnowSummary(sampleLivingSnowAccumulationSummary(world.snow));
      setErosionSummary(sampleLivingHydraulicErosionSummary(world.erosion));
      setGeothermalSummary(sampleLivingGeothermalSummary(world.geothermal));
      setAeolianSummary(sampleLivingAeolianSummary(world.aeolian));
      setWeatherSummary(sampleLivingWeatherSummary(world.weather));
      setStormAuroraSummary(sampleLivingStormAuroraSummary(world.stormAurora));
      setVolcanismSummary(sampleLivingTectonicVolcanismSummary(world.volcanism));
      setCrystalGeodeSummary(sampleLivingCrystalGeodeSummary(world.crystalGeode));
      setBioluminescentFloraSummary(
        sampleLivingBioluminescentFloraSummary(world.bioluminescentFlora),
      );
      setCoralReefSummary(sampleLivingCoralReefSummary(world.coralReef));
      setMangroveEstuarySummary(sampleLivingMangroveEstuarySummary(world.mangroveEstuary));
      setGlacierIcefieldSummary(sampleLivingGlacierIcefieldSummary(world.glacierIcefield));
      setSettlementWindowsSummary(sampleLivingSettlementWindowsSummary(world.settlementWindows));
      setValleyMistSummary(sampleLivingValleyMistAndGlowSummary(world.valleyMistGlow));
      setGpuBudgetSummary(sampleTerraformingGpuBudgetSummary(gpuBudget));
      setAdaptiveQualitySummary(sampleAdaptiveMobileQualitySummary(adaptiveQuality));
    }, 500);
    return () => {
      window.clearInterval(timer);
    };
  }, [
    adaptiveQuality,
    autoCycle,
    gpuBudget,
    isAtmospherePanelOpen,
    world.aeolian,
    world.bioluminescentFlora,
    world.coralReef,
    world.crystalGeode,
    world.dayNight,
    world.erosion,
    world.geothermal,
    world.glacierIcefield,
    world.mangroveEstuary,
    world.settlementWindows,
    world.snow,
    world.stormAurora,
    world.valleyMistGlow,
    world.volcanism,
    world.weather,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined' || isAudioMuted) {
      return undefined;
    }
    const wakeSharedBus = () => {
      ensureTerraformingAudioBusContext();
    };
    window.addEventListener('pointerdown', wakeSharedBus, { once: true, passive: true });
    window.addEventListener('keydown', wakeSharedBus, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', wakeSharedBus);
      window.removeEventListener('keydown', wakeSharedBus);
    };
  }, [isAudioMuted]);

  useEffect(() => () => {
    if (!hasSavedOnExitRef.current) {
      hasSavedOnExitRef.current = true;
      saveCurrentStateRef.current();
    }
    disposeAdaptiveMobileQualityState(adaptiveQuality);
    disposeTerraformingGpuBudgetState(gpuBudget);
    disposeLivingValleyMistAndGlowState(world.valleyMistGlow);
    disposeLivingSettlementWindowsState(world.settlementWindows);
    disposeLivingGlacierIcefieldState(world.glacierIcefield);
    disposeLivingMangroveEstuaryState(world.mangroveEstuary);
    disposeLivingCoralReefState(world.coralReef);
    disposeLivingBioluminescentFloraState(world.bioluminescentFlora);
    disposeLivingCrystalGeodeState(world.crystalGeode);
    disposeLivingVolcanismState(world.volcanism);
    disposeLivingStormAuroraState(world.stormAurora);
    disposeLivingWeatherCloudsState(world.weather);
    disposeLivingAeolianWindState(world.aeolian);
    disposeLivingGeothermalVentsState(world.geothermal);
    disposeLivingHydraulicErosionState(world.erosion);
    disposeLivingSnowAccumulationState(world.snow);
    disposeLivingDayNightPaletteState(world.dayNight);
    disposeLivingAtmosphereState(world.atmosphere);
    disposeLivingBiomeFaunaState(world.fauna);
    disposeLivingForestGroveState(world.forest);
    disposeLivingSoilMoistureState(world.moisture);
    disposeTerraformingAmbientAudio();
    disposeTerraformingTactileAudioEngine();
  }, [adaptiveQuality, gpuBudget, world]);

  const handleSelectDayNightStage = useCallback(
    (stageId: DayNightStageId) => {
      setDayNightStage(world.dayNight, stageId, {
        immediate: prefersReducedMotion,
        disableAutoCycle: true,
      });
      if (prefersReducedMotion) {
        applyDayNightPaletteToAtmosphere(world.atmosphere, world.dayNight.palette, 1);
        stepLivingSettlementWindows(world.grid, world.settlementWindows, 0.05, {
          dayNight: world.dayNight,
          atmosphere: world.atmosphere,
          prefersReducedMotion: true,
          immediate: true,
        });
      }
      setAutoCycle(false);
      setDayNightSummary(sampleLivingDayNightPaletteSummary(world.dayNight));
      setSettlementWindowsSummary(sampleLivingSettlementWindowsSummary(world.settlementWindows));
    },
    [prefersReducedMotion, world],
  );

  const handleScrubHourOfDay = useCallback(
    (hour: number) => {
      setDayNightTargetHour(world.dayNight, hour, {
        immediate: true,
        disableAutoCycle: true,
      });
      applyDayNightPaletteToAtmosphere(world.atmosphere, world.dayNight.palette, 1);
      stepLivingSettlementWindows(world.grid, world.settlementWindows, 0.05, {
        dayNight: world.dayNight,
        atmosphere: world.atmosphere,
        prefersReducedMotion,
        immediate: true,
      });
      setAutoCycle(false);
      setDayNightSummary(sampleLivingDayNightPaletteSummary(world.dayNight));
      setSettlementWindowsSummary(sampleLivingSettlementWindowsSummary(world.settlementWindows));
    },
    [prefersReducedMotion, world],
  );

  const handleSnowfallBurst = useCallback(() => {
    setDayNightTargetHour(world.dayNight, DAY_NIGHT_STAGES.deep_night.anchorHour, {
      immediate: prefersReducedMotion,
      disableAutoCycle: true,
      snowStormOverride01: 1.0,
    });
    applyDayNightPaletteToAtmosphere(
      world.atmosphere,
      world.dayNight.palette,
      prefersReducedMotion ? 1 : 0.45,
    );
    if (prefersReducedMotion) {
      stepLivingSettlementWindows(world.grid, world.settlementWindows, 0.05, {
        dayNight: world.dayNight,
        atmosphere: world.atmosphere,
        prefersReducedMotion: true,
        immediate: true,
      });
    }
    setAutoCycle(false);
    setDayNightSummary(sampleLivingDayNightPaletteSummary(world.dayNight));
    applySnowfallBurst(world.grid, world.snow, 0.88, world.flow);
    stepLivingSnowAccumulation(world.grid, world.atmosphere, world.snow, 0.05, {
      flow: world.flow,
      moisture: world.moisture,
      prefersReducedMotion,
    });
    setSnowSummary(sampleLivingSnowAccumulationSummary(world.snow));
    setSettlementWindowsSummary(sampleLivingSettlementWindowsSummary(world.settlementWindows));
    playTerraformingTactileSfx('soil_rustle', { intensity: 0.65, height01: 0.85, prefersReducedMotion });
  }, [prefersReducedMotion, world]);

  const handleWarmThawBurst = useCallback(() => {
    setDayNightStage(world.dayNight, 'warm_day', {
      immediate: prefersReducedMotion,
      disableAutoCycle: true,
    });
    applyDayNightPaletteToAtmosphere(
      world.atmosphere,
      world.dayNight.palette,
      prefersReducedMotion ? 1 : 0.45,
    );
    if (prefersReducedMotion) {
      stepLivingSettlementWindows(world.grid, world.settlementWindows, 0.05, {
        dayNight: world.dayNight,
        atmosphere: world.atmosphere,
        prefersReducedMotion: true,
        immediate: true,
      });
    }
    setAutoCycle(false);
    setDayNightSummary(sampleLivingDayNightPaletteSummary(world.dayNight));
    triggerWarmThawBurst(world.snow, 0.6, {
      moisture: world.moisture,
      flow: world.flow,
    });
    stepLivingSnowAccumulation(world.grid, world.atmosphere, world.snow, 0.05, {
      flow: world.flow,
      moisture: world.moisture,
      prefersReducedMotion,
    });
    setSnowSummary(sampleLivingSnowAccumulationSummary(world.snow));
    setSettlementWindowsSummary(sampleLivingSettlementWindowsSummary(world.settlementWindows));
    playTerraformingTactileSfx('water_trickle', { intensity: 0.82, prefersReducedMotion });
  }, [prefersReducedMotion, world]);

  const handleToggleSettlementWindows = useCallback(() => {
    setSettlementWindowsEnabled((prev) => {
      const next = !prev;
      setLivingSettlementWindowsEnabled(world.settlementWindows, next);
      stepLivingSettlementWindows(world.grid, world.settlementWindows, 0.05, {
        dayNight: world.dayNight,
        atmosphere: world.atmosphere,
        prefersReducedMotion,
        immediate: prefersReducedMotion,
      });
      setSettlementWindowsSummary(sampleLivingSettlementWindowsSummary(world.settlementWindows));
      playTerraformingTactileSfx(next ? 'house_pop_in' : 'wood_pop_in', {
        intensity: next ? 0.9 : 0.55,
        prefersReducedMotion,
      });
      return next;
    });
  }, [prefersReducedMotion, world]);

  const handlePreviewWarmWindowsAtDusk = useCallback(() => {
    if (!world.settlementWindows.enabled) {
      setLivingSettlementWindowsEnabled(world.settlementWindows, true);
      setSettlementWindowsEnabled(true);
    }
    setDayNightTargetHour(world.dayNight, 18.35, {
      immediate: prefersReducedMotion,
      disableAutoCycle: true,
    });
    if (prefersReducedMotion) {
      applyDayNightPaletteToAtmosphere(world.atmosphere, world.dayNight.palette, 1);
      stepLivingSettlementWindows(world.grid, world.settlementWindows, 0.05, {
        dayNight: world.dayNight,
        atmosphere: world.atmosphere,
        prefersReducedMotion: true,
        immediate: true,
      });
    }
    setAutoCycle(false);
    setDayNightSummary(sampleLivingDayNightPaletteSummary(world.dayNight));
    setSettlementWindowsSummary(sampleLivingSettlementWindowsSummary(world.settlementWindows));
    playTerraformingTactileSfx('house_pop_in', { intensity: 0.85, prefersReducedMotion });
  }, [prefersReducedMotion, world]);

  const handleToggleAutoCycle = useCallback(() => {
    if (prefersReducedMotion) return;
    setAutoCycle((prev) => {
      const next = !prev;
      setDayNightAutoCycle(world.dayNight, next);
      return next;
    });
  }, [prefersReducedMotion, world.dayNight]);

  const handleToggleErosion = useCallback(() => {
    setErosionEnabled((prev) => {
      const next = !prev;
      setLivingHydraulicErosionEnabled(world.erosion, next);
      setErosionSummary(sampleLivingHydraulicErosionSummary(world.erosion));
      return next;
    });
  }, [world.erosion]);

  const handleFlashFloodBurst = useCallback(() => {
    if (!world.erosion.enabled) {
      setLivingHydraulicErosionEnabled(world.erosion, true);
      setErosionEnabled(true);
    }
    applyFlashFloodErosionBurst(world.grid, world.flow, world.erosion, 0.9, {
      snow: world.snow,
      prefersReducedMotion,
    });
    setErosionSummary(sampleLivingHydraulicErosionSummary(world.erosion));
    playTerraformingTactileSfx('water_splash', { intensity: 1.0, prefersReducedMotion });
  }, [prefersReducedMotion, world]);

  const handleRestoreRelief = useCallback(() => {
    restoreOriginalTerrainRelief(world.grid, world.erosion, world.flow);
    setErosionSummary(sampleLivingHydraulicErosionSummary(world.erosion));
    playTerraformingTactileSfx('soil_raise', { intensity: 0.9, height01: 0.55, prefersReducedMotion });
  }, [prefersReducedMotion, world]);

  const handleToggleGeothermal = useCallback(() => {
    setGeothermalEnabled((prev) => {
      const next = !prev;
      setLivingGeothermalEnabled(world.geothermal, next);
      setGeothermalSummary(sampleLivingGeothermalSummary(world.geothermal));
      return next;
    });
  }, [world.geothermal]);

  const handleGeyserPulse = useCallback(() => {
    if (!world.geothermal.enabled) {
      setLivingGeothermalEnabled(world.geothermal, true);
      setGeothermalEnabled(true);
    }
    triggerGeothermalGeyserPulse(world.grid, world.geothermal, 0.92, {
      flow: world.flow,
      snow: world.snow,
      moisture: world.moisture,
      atmosphere: world.atmosphere,
      erosion: world.erosion,
      prefersReducedMotion,
    });
    setGeothermalSummary(sampleLivingGeothermalSummary(world.geothermal));
    setSnowSummary(sampleLivingSnowAccumulationSummary(world.snow));
    playTerraformingTactileSfx('water_spring', { intensity: 1.0, prefersReducedMotion });
  }, [prefersReducedMotion, world]);

  const handleResetGeothermal = useCallback(() => {
    resetLivingGeothermalVentsToSeed(world.grid, world.geothermal);
    constrainGeothermalToPreviewZone(world.grid, world.geothermal, world.flow);
    setGeothermalSummary(sampleLivingGeothermalSummary(world.geothermal));
  }, [world]);

  const handleToggleAeolian = useCallback(() => {
    setAeolianEnabled((prev) => {
      const next = !prev;
      setLivingAeolianEnabled(world.aeolian, next);
      setAeolianSummary(sampleLivingAeolianSummary(world.aeolian));
      return next;
    });
  }, [world.aeolian]);

  const handleAeolianGustBurst = useCallback(() => {
    if (!world.aeolian.enabled) {
      setLivingAeolianEnabled(world.aeolian, true);
      setAeolianEnabled(true);
    }
    triggerAeolianGustBurst(world.grid, world.aeolian, 0.92, {
      flow: world.flow,
      moisture: world.moisture,
      forest: world.forest,
      atmosphere: world.atmosphere,
      snow: world.snow,
      geothermal: world.geothermal,
      prefersReducedMotion,
    });
    setAeolianSummary(sampleLivingAeolianSummary(world.aeolian));
    playTerraformingTactileSfx('soil_rustle', { intensity: 0.95, height01: 0.4, prefersReducedMotion });
  }, [prefersReducedMotion, world]);

  const handleRotateWindHeading = useCallback(() => {
    rotateLivingWindHeading(world.aeolian, 45);
    if (world.aeolian.enabled) {
      stepLivingAeolianWind(world.grid, world.aeolian, 0.05, {
        flow: world.flow,
        moisture: world.moisture,
        forest: world.forest,
        atmosphere: world.atmosphere,
        snow: world.snow,
        geothermal: world.geothermal,
        prefersReducedMotion,
      });
    }
    setAeolianSummary(sampleLivingAeolianSummary(world.aeolian));
  }, [prefersReducedMotion, world]);

  const handleResetAeolian = useCallback(() => {
    resetLivingAeolianWind(world.grid, world.aeolian);
    constrainAeolianToPreviewZone(world.grid, world.aeolian, world.flow);
    setAeolianSummary(sampleLivingAeolianSummary(world.aeolian));
  }, [world]);

  const handleToggleWeather = useCallback(() => {
    setWeatherEnabled((prev) => {
      const next = !prev;
      setLivingWeatherEnabled(world.weather, next);
      setWeatherSummary(sampleLivingWeatherSummary(world.weather));
      return next;
    });
  }, [world.weather]);

  const handleWeatherCloudburst = useCallback(() => {
    if (!world.weather.enabled) {
      setLivingWeatherEnabled(world.weather, true);
      setWeatherEnabled(true);
    }
    triggerWeatherCloudburst(world.grid, world.weather, 0.92, {
      flow: world.flow,
      moisture: world.moisture,
      atmosphere: world.atmosphere,
      snow: world.snow,
      geothermal: world.geothermal,
      aeolian: world.aeolian,
      prefersReducedMotion,
    });
    setWeatherSummary(sampleLivingWeatherSummary(world.weather));
    setSnowSummary(sampleLivingSnowAccumulationSummary(world.snow));
    playTerraformingTactileSfx('water_splash', { intensity: 0.92, prefersReducedMotion });
  }, [prefersReducedMotion, world]);

  const handleClearWeatherClouds = useCallback(() => {
    clearLivingWeatherClouds(world.grid, world.weather, world.aeolian);
    setWeatherSummary(sampleLivingWeatherSummary(world.weather));
  }, [world]);

  const handleToggleStormAurora = useCallback(() => {
    setStormAuroraEnabled((prev) => {
      const next = !prev;
      setLivingStormAuroraEnabled(world.stormAurora, next);
      setStormAuroraSummary(sampleLivingStormAuroraSummary(world.stormAurora));
      return next;
    });
  }, [world.stormAurora]);

  const handleTriggerLightningStrike = useCallback(() => {
    if (!world.stormAurora.enabled) {
      setLivingStormAuroraEnabled(world.stormAurora, true);
      setStormAuroraEnabled(true);
    }
    triggerLightningStrikeBurst(world.grid, world.stormAurora, 0.94, {
      atmosphere: world.atmosphere,
      weather: world.weather,
      aeolian: world.aeolian,
      geothermal: world.geothermal,
      snow: world.snow,
      prefersReducedMotion,
    });
    setStormAuroraSummary(sampleLivingStormAuroraSummary(world.stormAurora));
    setWeatherSummary(sampleLivingWeatherSummary(world.weather));
  }, [prefersReducedMotion, world]);

  const handleTriggerAuroraSurge = useCallback(() => {
    if (!world.stormAurora.enabled) {
      setLivingStormAuroraEnabled(world.stormAurora, true);
      setStormAuroraEnabled(true);
    }
    if (world.dayNight.palette.stageId === 'warm_day') {
      setDayNightStage(world.dayNight, 'deep_night', {
        immediate: prefersReducedMotion,
        disableAutoCycle: true,
      });
      applyDayNightPaletteToAtmosphere(
        world.atmosphere,
        world.dayNight.palette,
        prefersReducedMotion ? 1 : 0.6,
      );
      setAutoCycle(false);
      setDayNightSummary(sampleLivingDayNightPaletteSummary(world.dayNight));
    }
    triggerAuroraSurge(world.grid, world.stormAurora, 0.94, {
      atmosphere: world.atmosphere,
      weather: world.weather,
      aeolian: world.aeolian,
      geothermal: world.geothermal,
      snow: world.snow,
      prefersReducedMotion,
    });
    setStormAuroraSummary(sampleLivingStormAuroraSummary(world.stormAurora));
  }, [prefersReducedMotion, world]);

  const handleResetStormAurora = useCallback(() => {
    resetLivingStormAurora(world.grid, world.stormAurora, {
      seedEffects: false,
      atmosphere: world.atmosphere,
      weather: world.weather,
      aeolian: world.aeolian,
      geothermal: world.geothermal,
      snow: world.snow,
    });
    setStormAuroraSummary(sampleLivingStormAuroraSummary(world.stormAurora));
  }, [world]);

  const handleToggleVolcanism = useCallback(() => {
    setVolcanismEnabled((prev) => {
      const next = !prev;
      setLivingTectonicVolcanismEnabled(world.volcanism, next);
      setVolcanismSummary(sampleLivingTectonicVolcanismSummary(world.volcanism));
      return next;
    });
  }, [world.volcanism]);

  const handleTriggerVolcanicEruption = useCallback(() => {
    if (!world.volcanism.enabled) {
      setLivingTectonicVolcanismEnabled(world.volcanism, true);
      setVolcanismEnabled(true);
    }
    triggerVolcanicEruptionBurst(world.grid, world.volcanism, 0.94, {
      flow: world.flow,
      moisture: world.moisture,
      snow: world.snow,
      geothermal: world.geothermal,
      stormAurora: world.stormAurora,
      prefersReducedMotion,
    });
    setVolcanismSummary(sampleLivingTectonicVolcanismSummary(world.volcanism));
    setGeothermalSummary(sampleLivingGeothermalSummary(world.geothermal));
    setSnowSummary(sampleLivingSnowAccumulationSummary(world.snow));
    playTerraformingTactileSfx('soil_dig', { intensity: 1.05, height01: 0.9, prefersReducedMotion });
  }, [prefersReducedMotion, world]);

  const handleQuenchVolcanicBasalt = useCallback(() => {
    quenchVolcanicLavaToBasalt(world.grid, world.volcanism);
    setVolcanismSummary(sampleLivingTectonicVolcanismSummary(world.volcanism));
    playTerraformingTactileSfx('water_splash', { intensity: 0.78, prefersReducedMotion });
  }, [prefersReducedMotion, world]);

  const handleResetVolcanism = useCallback(() => {
    resetLivingTectonicVolcanism(world.grid, world.volcanism, {
      seedVents: true,
      flow: world.flow,
      geothermal: world.geothermal,
      targetVentCount: 2,
    });
    constrainVolcanismToPreviewZone(world.grid, world.volcanism);
    setVolcanismSummary(sampleLivingTectonicVolcanismSummary(world.volcanism));
  }, [world]);

  const handleToggleCrystalGeode = useCallback(() => {
    setCrystalGeodeEnabled((prev) => {
      const next = !prev;
      setLivingCrystalGeodesEnabled(world.crystalGeode, next);
      setCrystalGeodeSummary(sampleLivingCrystalGeodeSummary(world.crystalGeode));
      return next;
    });
  }, [world.crystalGeode]);

  const handleTriggerCrystalResonance = useCallback(() => {
    if (!world.crystalGeode.enabled) {
      setLivingCrystalGeodesEnabled(world.crystalGeode, true);
      setCrystalGeodeEnabled(true);
    }
    triggerCrystalResonanceSurge(world.grid, world.crystalGeode, 0.94, {
      moisture: world.moisture,
      atmosphere: world.atmosphere,
      erosion: world.erosion,
      geothermal: world.geothermal,
      stormAurora: world.stormAurora,
      volcanism: world.volcanism,
      prefersReducedMotion,
    });
    setCrystalGeodeSummary(sampleLivingCrystalGeodeSummary(world.crystalGeode));
  }, [prefersReducedMotion, world]);

  const handlePruneCrystals = useCallback(() => {
    pruneCrystalGrowth(world.grid, world.crystalGeode);
    setCrystalGeodeSummary(sampleLivingCrystalGeodeSummary(world.crystalGeode));
  }, [world]);

  const handleResetCrystalGeode = useCallback(() => {
    resetLivingCrystalGeodes(world.grid, world.crystalGeode, {
      seedGeodes: true,
      erosion: world.erosion,
      geothermal: world.geothermal,
      stormAurora: world.stormAurora,
      volcanism: world.volcanism,
      targetGeodeCount: 3,
    });
    constrainCrystalGeodesToPreviewZone(world.grid, world.crystalGeode);
    setCrystalGeodeSummary(sampleLivingCrystalGeodeSummary(world.crystalGeode));
  }, [world]);

  const handleToggleBioluminescentFlora = useCallback(() => {
    setBioluminescentFloraEnabled((prev) => {
      const next = !prev;
      setLivingBioluminescentFloraEnabled(world.bioluminescentFlora, next);
      setBioluminescentFloraSummary(
        sampleLivingBioluminescentFloraSummary(world.bioluminescentFlora),
      );
      return next;
    });
  }, [world.bioluminescentFlora]);

  const handleTriggerSporeBloom = useCallback(() => {
    if (!world.bioluminescentFlora.enabled) {
      setLivingBioluminescentFloraEnabled(world.bioluminescentFlora, true);
      setBioluminescentFloraEnabled(true);
    }
    if (world.dayNight.palette.stageId === 'warm_day') {
      setDayNightStage(world.dayNight, 'deep_night', {
        immediate: prefersReducedMotion,
        disableAutoCycle: true,
      });
      applyDayNightPaletteToAtmosphere(
        world.atmosphere,
        world.dayNight.palette,
        prefersReducedMotion ? 1 : 0.6,
      );
      setAutoCycle(false);
      setDayNightSummary(sampleLivingDayNightPaletteSummary(world.dayNight));
    }
    triggerBioluminescentSporeBloom(world.grid, world.bioluminescentFlora, 0.94, {
      moisture: world.moisture,
      forest: world.forest,
      atmosphere: world.atmosphere,
      weather: world.weather,
      geothermal: world.geothermal,
      volcanism: world.volcanism,
      crystalGeode: world.crystalGeode,
      prefersReducedMotion,
    });
    setBioluminescentFloraSummary(
      sampleLivingBioluminescentFloraSummary(world.bioluminescentFlora),
    );
  }, [prefersReducedMotion, world]);

  const handlePruneBioluminescentCaps = useCallback(() => {
    pruneBioluminescentCaps(world.grid, world.bioluminescentFlora);
    setBioluminescentFloraSummary(
      sampleLivingBioluminescentFloraSummary(world.bioluminescentFlora),
    );
  }, [world]);

  const handleResetBioluminescentFlora = useCallback(() => {
    resetLivingBioluminescentFlora(world.grid, world.bioluminescentFlora, {
      seedGroves: true,
      moisture: world.moisture,
      forest: world.forest,
      crystalGeode: world.crystalGeode,
      volcanism: world.volcanism,
      targetLanternCount: 4,
    });
    setBioluminescentFloraSummary(
      sampleLivingBioluminescentFloraSummary(world.bioluminescentFlora),
    );
  }, [world]);

  const handleToggleCoralReef = useCallback(() => {
    setCoralReefEnabled((prev) => {
      const next = !prev;
      world.coralReef.enabled = next;
      setCoralReefSummary(sampleLivingCoralReefSummary(world.coralReef));
      return next;
    });
  }, [world.coralReef]);

  const handleTriggerCoralSpawning = useCallback(() => {
    if (!world.coralReef.enabled) {
      world.coralReef.enabled = true;
      setCoralReefEnabled(true);
    }
    triggerCoralReefSpawningBurst(world.coralReef, 0.95);
    setCoralReefSummary(sampleLivingCoralReefSummary(world.coralReef));
    playTerraformingTactileSfx('water_trickle', { intensity: 0.78, prefersReducedMotion });
  }, [prefersReducedMotion, world.coralReef]);

  const handlePruneCoralKelp = useCallback(() => {
    pruneCoralAndKelp(world.coralReef);
    setCoralReefSummary(sampleLivingCoralReefSummary(world.coralReef));
  }, [world.coralReef]);

  const handleResetCoralReef = useCallback(() => {
    resetLivingCoralReef(world.grid, world.coralReef);
    constrainCoralReefToPreviewZone(world.grid, world.coralReef, world.flow);
    setCoralReefSummary(sampleLivingCoralReefSummary(world.coralReef));
  }, [world]);

  const handleToggleMangroveEstuary = useCallback(() => {
    setMangroveEstuaryEnabled((prev) => {
      const next = !prev;
      world.mangroveEstuary.enabled = next;
      setMangroveEstuarySummary(sampleLivingMangroveEstuarySummary(world.mangroveEstuary));
      return next;
    });
  }, [world.mangroveEstuary]);

  const handleTriggerMangroveSurge = useCallback(() => {
    if (!world.mangroveEstuary.enabled) {
      world.mangroveEstuary.enabled = true;
      setMangroveEstuaryEnabled(true);
    }
    triggerMangroveTidalSurgeBurst(world.mangroveEstuary, 0.95);
    setMangroveEstuarySummary(sampleLivingMangroveEstuarySummary(world.mangroveEstuary));
    playTerraformingTactileSfx('water_trickle', { intensity: 0.85, prefersReducedMotion });
  }, [prefersReducedMotion, world.mangroveEstuary]);

  const handlePruneMangrove = useCallback(() => {
    pruneMangroveRootsAndCanopy(world.mangroveEstuary);
    setMangroveEstuarySummary(sampleLivingMangroveEstuarySummary(world.mangroveEstuary));
  }, [world.mangroveEstuary]);

  const handleResetMangroveEstuary = useCallback(() => {
    resetLivingMangroveEstuary(world.grid, world.mangroveEstuary, {
      flow: world.flow,
      moisture: world.moisture,
      coralReef: world.coralReef,
    });
    constrainMangrovesToPreviewZone(world.grid, world.mangroveEstuary, world.flow);
    setMangroveEstuarySummary(sampleLivingMangroveEstuarySummary(world.mangroveEstuary));
  }, [world]);

  const handleToggleGlacierIcefield = useCallback(() => {
    setGlacierIcefieldEnabled((prev) => {
      const next = !prev;
      world.glacierIcefield.enabled = next;
      setGlacierIcefieldSummary(sampleLivingGlacierIcefieldSummary(world.glacierIcefield));
      return next;
    });
  }, [world.glacierIcefield]);

  const handleTriggerGlacierAdvance = useCallback(() => {
    if (!world.glacierIcefield.enabled) {
      world.glacierIcefield.enabled = true;
      setGlacierIcefieldEnabled(true);
    }
    triggerGlacierAdvanceSurge(world.glacierIcefield, 0.95);
    setGlacierIcefieldSummary(sampleLivingGlacierIcefieldSummary(world.glacierIcefield));
    playTerraformingTactileSfx('soil_rustle', { intensity: 0.72, height01: 0.95, prefersReducedMotion });
  }, [prefersReducedMotion, world.glacierIcefield]);

  const handleTriggerGlacierCalving = useCallback(() => {
    if (!world.glacierIcefield.enabled) {
      world.glacierIcefield.enabled = true;
      setGlacierIcefieldEnabled(true);
    }
    triggerGlacierCalvingMelt(world.glacierIcefield, 0.85, {
      flow: world.flow,
      moisture: world.moisture,
    });
    setGlacierIcefieldSummary(sampleLivingGlacierIcefieldSummary(world.glacierIcefield));
    playTerraformingTactileSfx('water_splash', { intensity: 0.9, prefersReducedMotion });
  }, [prefersReducedMotion, world]);

  const handleResetGlacierIcefield = useCallback(() => {
    resetLivingGlacierIcefield(world.grid, world.glacierIcefield, {
      snow: world.snow,
      erosion: world.erosion,
      geothermal: world.geothermal,
      volcanism: world.volcanism,
    });
    constrainGlacierToPreviewZone(world.grid, world.glacierIcefield);
    setGlacierIcefieldSummary(sampleLivingGlacierIcefieldSummary(world.glacierIcefield));
  }, [world]);

  const syncValleyMistPreviewNow = useCallback(() => {
    stepLivingValleyMistAndGlow(world.grid, world.valleyMistGlow, 0, {
      flow: world.flow,
      moisture: world.moisture,
      atmosphere: world.atmosphere,
      dayNight: world.dayNight,
      settlementWindows: world.settlementWindows,
      placementState: world.placementState,
      bioluminescentFlora: world.bioluminescentFlora,
      crystalGeode: world.crystalGeode,
      volcanism: world.volcanism,
      waterLevel: PREVIEW_LAKE_WATER_LEVEL,
      applyToAtmosphereFog: true,
      prefersReducedMotion,
    });
    setValleyMistSummary(sampleLivingValleyMistAndGlowSummary(world.valleyMistGlow));
  }, [prefersReducedMotion, world]);

  const handleSelectValleyMistPreset = useCallback(
    (presetId: ValleyMistPresetId) => {
      applyValleyMistPreset(world.valleyMistGlow, presetId);
      if (presetId === 'nocturne_bloom' && world.dayNight.palette.stageId === 'warm_day') {
        setDayNightStage(world.dayNight, 'violet_twilight', {
          immediate: prefersReducedMotion,
          disableAutoCycle: true,
        });
        applyDayNightPaletteToAtmosphere(
          world.atmosphere,
          world.dayNight.palette,
          prefersReducedMotion ? 1 : 0.65,
        );
        stepLivingSettlementWindows(world.grid, world.settlementWindows, 0.05, {
          dayNight: world.dayNight,
          atmosphere: world.atmosphere,
          prefersReducedMotion,
          immediate: prefersReducedMotion,
        });
        setAutoCycle(false);
        setDayNightSummary(sampleLivingDayNightPaletteSummary(world.dayNight));
        setSettlementWindowsSummary(sampleLivingSettlementWindowsSummary(world.settlementWindows));
      }
      syncValleyMistPreviewNow();
    },
    [prefersReducedMotion, syncValleyMistPreviewNow, world],
  );

  const handleToggleValleyMist = useCallback(() => {
    setValleyMistEnabled(world.valleyMistGlow, !world.valleyMistGlow.mistEnabled);
    syncValleyMistPreviewNow();
  }, [syncValleyMistPreviewNow, world.valleyMistGlow]);

  const handleToggleSelectiveGlow = useCallback(() => {
    setSelectiveGlowEnabled(world.valleyMistGlow, !world.valleyMistGlow.selectiveGlowEnabled);
    syncValleyMistPreviewNow();
  }, [syncValleyMistPreviewNow, world.valleyMistGlow]);

  const handleValleyMistDensityChange = useCallback(
    (density01: number) => {
      setValleyMistDensity01(world.valleyMistGlow, density01);
      syncValleyMistPreviewNow();
    },
    [syncValleyMistPreviewNow, world.valleyMistGlow],
  );

  const handleSelectiveGlowIntensityChange = useCallback(
    (intensity01: number) => {
      setSelectiveGlowIntensity01(world.valleyMistGlow, intensity01);
      syncValleyMistPreviewNow();
    },
    [syncValleyMistPreviewNow, world.valleyMistGlow],
  );

  const stopCanvasEvent = useCallback((event: React.SyntheticEvent) => {
    event.stopPropagation();
  }, []);

  const handleToggleTactileAudio = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      const next = setTerraformingAudioPreferences({ muted: !isAudioMuted });
      setIsAudioMuted(next.muted);
      if (!next.muted) {
        playTerraformingTactileSfx('wood_pop_in', {
          intensity: 0.78,
          prefersReducedMotion,
          mutedOverride: false,
        });
      }
    },
    [isAudioMuted, prefersReducedMotion],
  );

  const handleSelectSculptTool = useCallback(
    (tool: SculptToolId) => {
      setActiveSculptTool(tool);
      brushPosRef.current.visible = true;
      if (tool === 'raise') {
        playTerraformingTactileSfx('soil_raise', {
          intensity: 0.8,
          height01: 0.5,
          prefersReducedMotion,
        });
      } else if (tool === 'dig') {
        playTerraformingTactileSfx('soil_dig', {
          intensity: 0.8,
          height01: 0.5,
          prefersReducedMotion,
        });
      } else if (tool === 'spring') {
        playTerraformingTactileSfx('water_spring', {
          intensity: 0.85,
          prefersReducedMotion,
        });
      }
    },
    [prefersReducedMotion],
  );

  const handleAdvanceDayNight = useCallback(() => {
    const nextStage = advanceDayNightStageId(dayNightSummary.stageId);
    handleSelectDayNightStage(nextStage);
    playTerraformingTactileSfx('wood_pop_in', {
      intensity: 0.72,
      prefersReducedMotion,
    });
  }, [dayNightSummary.stageId, handleSelectDayNightStage, prefersReducedMotion]);

  const handleTerrainPointerDown = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      if (event.button !== 0) return;
      const hitX = event.point.x;
      const hitZ = event.point.z;
      brushPosRef.current.x = hitX;
      brushPosRef.current.z = hitZ;
      brushPosRef.current.visible = true;

      if (activeSculptTool === 'raise') {
        event.stopPropagation();
        applyRaiseMountainBrush({
          grid: world.grid,
          worldX: hitX,
          worldZ: hitZ,
          radiusWorld: 2.8,
          strength: 0.75,
          deltaSec: 0.08,
          enforceSafeRim: true,
        });
        world.erosion.heightRevision += 1;
        playTerraformingTactileSfx('soil_raise', {
          intensity: 0.85,
          height01: 0.6,
          prefersReducedMotion,
        });
      } else if (activeSculptTool === 'dig') {
        event.stopPropagation();
        applyDigChannelBrush({
          grid: world.grid,
          worldX: hitX,
          worldZ: hitZ,
          radiusWorld: 2.4,
          strength: 0.75,
          deltaSec: 0.08,
          enforceSafeRim: true,
        });
        world.erosion.heightRevision += 1;
        playTerraformingTactileSfx('soil_dig', {
          intensity: 0.9,
          height01: 0.4,
          prefersReducedMotion,
        });
      }
    },
    [activeSculptTool, prefersReducedMotion, world.erosion, world.grid],
  );

  const handleTerrainPointerMove = useCallback((event: ThreeEvent<PointerEvent>) => {
    brushPosRef.current.x = event.point.x;
    brushPosRef.current.z = event.point.z;
    brushPosRef.current.visible = true;
  }, []);

  const handleTerrainPointerLeave = useCallback(() => {
    brushPosRef.current.visible = false;
  }, []);

  const canvasCleanupRef = useRef<(() => void) | null>(null);
  const handleCanvasCreated = useCallback(
    ({ gl }: { gl: THREE.WebGLRenderer }) => {
      canvasCleanupRef.current?.();
      const canvas = gl.domElement;
      const handleContextLost = (event: Event) => {
        event.preventDefault();
      };
      canvas.addEventListener('webglcontextlost', handleContextLost);
      canvasCleanupRef.current = () => {
        canvas.removeEventListener('webglcontextlost', handleContextLost);
      };
    },
    [],
  );

  useEffect(
    () => () => {
      canvasCleanupRef.current?.();
      canvasCleanupRef.current = null;
    },
    [],
  );

  const activeStageSpec = DAY_NIGHT_STAGES[dayNightSummary.stageId];

  return (
    <main
      dir="rtl"
      className="fixed inset-0 overflow-hidden bg-[#101a1d] text-[#edf4f0]"
      style={{ fontFamily: 'Vazirmatn, sans-serif' }}
    >
      <Canvas
        dpr={[1, thermalProfile.maxDpr]}
        camera={{ position: [19, 15.5, 13], fov: 40, near: 0.1, far: 100 }}
        gl={{
          antialias: thermalProfile.enableAntialias,
          powerPreference: thermalProfile.powerPreference,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 0.96,
        }}
        shadows={thermalProfile.enableShadows}
        onCreated={handleCanvasCreated}
        className="absolute inset-0 h-full w-full"
      >
        <TerraformingGpuAuditor3D
          budgetState={gpuBudget}
          thermalProfile={thermalProfile}
          activeLayerCount={activeLayerCount}
          activePointLightCount={activePointLightCount}
          prefersReducedMotion={prefersReducedMotion}
          adaptiveQualityState={adaptiveQuality}
        />
        <LivingAtmosphereLighting3D
          grid={world.grid}
          atmosphere={world.atmosphere}
          dayNight={world.dayNight}
          moisture={world.moisture}
          springImpactPos={springImpactPos}
          prefersReducedMotion={prefersReducedMotion}
          enableShadows={
            adaptiveQualitySummary.mode === 'auto'
              ? adaptiveQualitySummary.enableShadows
              : thermalProfile.enableShadows
          }
          shadowMapSize={
            adaptiveQualitySummary.mode === 'auto'
              ? adaptiveQualitySummary.shadowMapSize
              : thermalProfile.shadowMapSize
          }
          particleMultiplier={adaptiveQualitySummary.particleMultiplier}
          fireflyMultiplier={adaptiveQualitySummary.fireflyMultiplier}
        />
        <PreviewWaterSimulation
          grid={world.grid}
          flow={world.flow}
          moisture={world.moisture}
          forest={world.forest}
          fauna={world.fauna}
          atmosphere={world.atmosphere}
          dayNight={world.dayNight}
          snow={world.snow}
          erosion={world.erosion}
          geothermal={world.geothermal}
          aeolian={world.aeolian}
          weather={world.weather}
          stormAurora={world.stormAurora}
          volcanism={world.volcanism}
          crystalGeode={world.crystalGeode}
          bioluminescentFlora={world.bioluminescentFlora}
          coralReef={world.coralReef}
          mangroveEstuary={world.mangroveEstuary}
          glacierIcefield={world.glacierIcefield}
          settlementWindows={world.settlementWindows}
          valleyMistGlow={world.valleyMistGlow}
          placementState={world.placementState}
          prefersReducedMotion={prefersReducedMotion}
          isAudioMuted={isAudioMuted}
          thermalProfile={thermalProfile}
          gpuBudget={gpuBudget}
          isDrawerOpen={isAtmospherePanelOpen}
        />
        <PreviewTerrain
          grid={world.grid}
          moisture={world.moisture}
          snow={world.snow}
          erosion={world.erosion}
          geothermal={world.geothermal}
          aeolian={world.aeolian}
          weather={world.weather}
          stormAurora={world.stormAurora}
          volcanism={world.volcanism}
          crystalGeode={world.crystalGeode}
          bioluminescentFlora={world.bioluminescentFlora}
          coralReef={world.coralReef}
          mangroveEstuary={world.mangroveEstuary}
          glacierIcefield={world.glacierIcefield}
          enableShadows={
            adaptiveQualitySummary.mode === 'auto'
              ? adaptiveQualitySummary.enableShadows
              : thermalProfile.enableShadows
          }
        />
        {erosionEnabled && (
          <LivingHydraulicErosion3D
            grid={world.grid}
            erosion={world.erosion}
            prefersReducedMotion={prefersReducedMotion}
          />
        )}
        {geothermalEnabled && (
          <LivingGeothermalVents3D
            grid={world.grid}
            geothermal={world.geothermal}
            prefersReducedMotion={prefersReducedMotion}
          />
        )}
        {volcanismEnabled && (
          <LivingTectonicVolcanism3D
            grid={world.grid}
            volcanism={world.volcanism}
            scaleMultiplier={getPreviewLayerScaleMultiplier('volcanism')}
            prefersReducedMotion={prefersReducedMotion}
          />
        )}
        {crystalGeodeEnabled && (
          <LivingCrystalGeode3D
            grid={world.grid}
            crystalGeode={world.crystalGeode}
            enabled={crystalGeodeEnabled}
            scaleMultiplier={getPreviewLayerScaleMultiplier('crystalGeode')}
            prefersReducedMotion={prefersReducedMotion}
          />
        )}
        {bioluminescentFloraEnabled && (
          <LivingBioluminescentFlora3D
            grid={world.grid}
            bioluminescentFlora={world.bioluminescentFlora}
            prefersReducedMotion={prefersReducedMotion}
          />
        )}
        {coralReefEnabled && (
          <LivingCoralReef3D
            grid={world.grid}
            flow={world.flow}
            coralReef={world.coralReef}
            atmosphere={world.atmosphere}
            scaleMultiplier={getPreviewLayerScaleMultiplier('coralReef')}
            prefersReducedMotion={prefersReducedMotion}
          />
        )}
        {mangroveEstuaryEnabled && (
          <LivingMangroveEstuary3D
            grid={world.grid}
            flow={world.flow}
            moisture={world.moisture}
            estuary={world.mangroveEstuary}
            atmosphere={world.atmosphere}
            weather={world.weather}
            geothermal={world.geothermal}
            volcanism={world.volcanism}
            crystalGeode={world.crystalGeode}
            coralReef={world.coralReef}
            scaleMultiplier={getPreviewLayerScaleMultiplier('mangroveEstuary')}
            stepSimulation={false}
            prefersReducedMotion={prefersReducedMotion}
          />
        )}
        {glacierIcefieldEnabled && (
          <LivingGlacierIcefield3D
            grid={world.grid}
            glacier={world.glacierIcefield}
            flow={world.flow}
            moisture={world.moisture}
            atmosphere={world.atmosphere}
            snow={world.snow}
            erosion={world.erosion}
            geothermal={world.geothermal}
            aeolian={world.aeolian}
            weather={world.weather}
            volcanism={world.volcanism}
            stepSimulation={false}
            prefersReducedMotion={prefersReducedMotion}
          />
        )}
        {aeolianEnabled && (
          <LivingAeolianWind3D
            grid={world.grid}
            aeolian={world.aeolian}
            scaleMultiplier={getPreviewLayerScaleMultiplier('aeolian')}
            prefersReducedMotion={prefersReducedMotion}
          />
        )}
        {weatherEnabled && (
          <LivingWeatherClouds3D
            grid={world.grid}
            weather={world.weather}
            prefersReducedMotion={prefersReducedMotion}
          />
        )}
        {stormAuroraEnabled && (
          <LivingStormAurora3D
            grid={world.grid}
            stormAurora={world.stormAurora}
            prefersReducedMotion={prefersReducedMotion}
          />
        )}
        <LivingSnowAccumulation3D
          grid={world.grid}
          snow={world.snow}
          prefersReducedMotion={prefersReducedMotion}
          enableShadows={
            adaptiveQualitySummary.mode === 'auto'
              ? adaptiveQualitySummary.enableShadows
              : thermalProfile.enableShadows
          }
          snowMultiplier={adaptiveQualitySummary.snowParticleMultiplier}
        />
        {settlementWindowsEnabled && (
          <LivingSettlementWindows3D
            grid={world.grid}
            settlementWindows={world.settlementWindows}
            dayNight={world.dayNight}
            atmosphere={world.atmosphere}
            stepSimulation={false}
            prefersReducedMotion={prefersReducedMotion}
            enableShadows={
              adaptiveQualitySummary.mode === 'auto'
                ? adaptiveQualitySummary.enableShadows
                : thermalProfile.enableShadows
            }
          />
        )}
        <LivingValleyMistAndGlow3D
          grid={world.grid}
          valleyMistGlow={world.valleyMistGlow}
          flow={world.flow}
          moisture={world.moisture}
          atmosphere={world.atmosphere}
          dayNight={world.dayNight}
          settlementWindows={world.settlementWindows}
          placementState={world.placementState}
          bioluminescentFlora={world.bioluminescentFlora}
          crystalGeode={world.crystalGeode}
          volcanism={world.volcanism}
          stepSimulation={false}
          prefersReducedMotion={prefersReducedMotion}
        />
        <TerraformingBrushRing3D
          grid={world.grid}
          worldX={impactWorld.worldX}
          worldZ={impactWorld.worldZ}
          positionRef={brushPosRef}
          toolId={activeSculptTool}
          visible={!isZenMode}
          prefersReducedMotion={prefersReducedMotion}
        />
        {!isZenMode && (activeSculptTool === 'raise' || activeSculptTool === 'dig') && (
          <mesh
            position={[0, world.grid.maxHeight + Math.max(0.1, world.grid.cellSize * 0.1), 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            geometry={sculptRaycastGeo}
            material={sculptRaycastMat}
            onPointerDown={handleTerrainPointerDown}
            onPointerMove={handleTerrainPointerMove}
            onPointerLeave={handleTerrainPointerLeave}
          />
        )}
        <GlowingSpringPlacementTool3D
          grid={world.grid}
          flow={world.flow}
          surface={world.surface}
          moisture={world.moisture}
          forest={world.forest}
          fauna={world.fauna}
          atmosphere={world.atmosphere}
          placementState={world.placementState}
          maxWaterfallSpouts={PREVIEW_MAX_WATERFALL_SPOUTS}
          minWaterfallSpoutSpacingCells={2}
          waterfallRibbonWidthScale={0.78}
          floraWaterLevel={PREVIEW_LAKE_WATER_LEVEL}
          enabled={!isZenMode && activeSculptTool === 'spring'}
          prefersReducedMotion={prefersReducedMotion}
          enableShadows={thermalProfile.enableShadows}
          onPlacement={(result) => {
            if (result.ok) {
              setPlacementRevision((revision) => revision + 1);
              playTerraformingTactileSfx('water_spring', {
                intensity: 1.0,
                variantIndex: world.placementState.springs.length,
                prefersReducedMotion,
              });
            } else {
              playTerraformingTactileSfx('soil_rustle', {
                intensity: 0.55,
                height01: 0.5,
                prefersReducedMotion,
              });
            }
          }}
        />
        <TerraformingZenCamera3D
          isZenMode={isZenMode}
          isOrbitPaused={isZenOrbitPaused}
          prefersReducedMotion={prefersReducedMotion}
          onUserPausedOrbit={handleUserPausedZenOrbit}
          captureScreenshotRef={captureScreenshotRef}
        />
      </Canvas>

      {isZenMode && (
        <TerraformingZenOverlay
          isOrbitPaused={isZenOrbitPaused}
          prefersReducedMotion={prefersReducedMotion}
          screenshotStatus={zenScreenshotStatus}
          onExitZen={handleExitZenMode}
          onToggleOrbitPause={handleToggleZenOrbitPause}
          onCaptureScreenshot={handleCaptureZenScreenshot}
        />
      )}

      {!isZenMode && (
        <div
          className="pointer-events-none absolute inset-x-0 z-10 flex items-start justify-between gap-2"
          style={{
            top: 'max(14px, env(safe-area-inset-top))',
            paddingRight: 'max(14px, env(safe-area-inset-right))',
            paddingLeft: 'max(14px, env(safe-area-inset-left))',
          }}
        >
          <header className="grid min-w-0 max-w-[min(300px,calc(100vw-220px))] overflow-hidden gap-0.5 rounded-xl border border-white/15 bg-[#0b1415]/90 px-3 py-2">
            <strong className="truncate text-sm font-bold leading-snug text-[#f3f8f6]">
              {planetName ? `شکل‌دهی زمین · ${planetName}` : 'شکل‌دهی زمین زنده'}
            </strong>
            <span className="truncate text-xs leading-snug text-[#bdd0ca] tabular-nums">
              {activeStageSpec.labelFa} · {dayNightSummary.formattedTimeFa}
            </span>
          </header>

          <div className="pointer-events-none flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleEnterZenMode}
              onPointerDown={stopCanvasEvent}
              onPointerMove={stopCanvasEvent}
              onTouchStart={stopCanvasEvent}
              onTouchMove={stopCanvasEvent}
              onWheel={stopCanvasEvent}
              aria-label="ورود به حالت تماشا و دوربین سینمایی"
              title="حالت تماشا (Zen)"
              className="pointer-events-auto flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#0b1415]/90 px-2.5 py-2 text-xs font-semibold whitespace-nowrap text-[#dcfbf6] transition-colors hover:border-[#7adfd5]/60 hover:bg-[#12292c]/95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
            >
              <Eye className="h-4 w-4 shrink-0 text-[#7adfd5]" aria-hidden="true" />
              <span className="hidden sm:inline">تماشا</span>
            </button>

            <button
              type="button"
              aria-pressed={!isAudioMuted}
              onClick={handleToggleTactileAudio}
              onPointerDown={stopCanvasEvent}
              onPointerMove={stopCanvasEvent}
              onTouchStart={stopCanvasEvent}
              onTouchMove={stopCanvasEvent}
              onWheel={stopCanvasEvent}
              aria-label={isAudioMuted ? 'روشن کردن صدای محیطی و لمسی' : 'بی‌صدا کردن صدای محیطی و لمسی'}
              title={isAudioMuted ? 'بی‌صدا' : 'صدا فعال'}
              className={`pointer-events-auto flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                isAudioMuted
                  ? 'border-white/15 bg-[#0b1415]/90 text-[#9cb2ac] hover:border-white/30 hover:text-[#e6f2ee]'
                  : 'border-[#7adfd5]/40 bg-[#0d2224]/92 text-[#dcfbf6] hover:border-[#7adfd5]/70 hover:bg-[#133033]/95'
              }`}
            >
              {isAudioMuted ? (
                <VolumeX className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4 shrink-0 text-[#7adfd5]" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{isAudioMuted ? 'بی‌صدا' : 'صدا فعال'}</span>
            </button>

            <button
              type="button"
              onClick={handleBackToGameClick}
              onPointerDown={stopCanvasEvent}
              onPointerMove={stopCanvasEvent}
              onTouchStart={stopCanvasEvent}
              onTouchMove={stopCanvasEvent}
              onWheel={stopCanvasEvent}
              aria-label={isEmbeddedInGame ? 'ذخیره و بازگشت به نمای سیاره' : 'بازگشت به بازی'}
              className="pointer-events-auto flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#0b1415]/90 px-2.5 sm:px-3 py-2 text-xs font-semibold whitespace-nowrap text-[#e6f2ee] transition-colors hover:border-[#7adfd5]/55 hover:bg-[#132326]/95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
            >
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#7adfd5]" aria-hidden="true" />
              <span className="sm:hidden">بازگشت</span>
              <span className="hidden sm:inline">
                {isEmbeddedInGame ? 'بازگشت به سیاره' : 'بازگشت به بازی'}
              </span>
            </button>
          </div>
        </div>
      )}

      {!isZenMode && (
        <section
          aria-label="تنظیمات اتمسفر، فرسایش، آب‌گرم، باد، باران، شفق، آتشفشان، بلورها، زیست‌تابی، مرجان‌ها، جنگل‌های حرا و یخچال طبیعی"
          className="pointer-events-none absolute inset-x-0 z-20 mx-auto flex w-full max-w-[min(520px,calc(100vw-24px))] flex-col items-center gap-2 px-0"
          style={{
            bottom: 'max(14px, env(safe-area-inset-bottom))',
          }}
        >
        {isAtmospherePanelOpen && (
          <div
            role="region"
            aria-label="پنل کنترل اقلیم، فرسایش، آب‌گرم، باد، باران، شفق، آتشفشان، بلورها، زیست‌تابی، مرجان‌ها، جنگل‌های حرا و یخچال طبیعی"
            onPointerDown={stopCanvasEvent}
            onPointerMove={stopCanvasEvent}
            onTouchStart={stopCanvasEvent}
            onTouchMove={stopCanvasEvent}
            onWheel={stopCanvasEvent}
            onClick={stopCanvasEvent}
            className="pointer-events-auto w-full max-h-[min(56dvh,calc(100dvh-140px))] overflow-y-auto overscroll-contain rounded-xl border border-white/15 bg-[#0b1415]/95 p-3 shadow-lg"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="min-w-0 truncate text-xs font-bold text-[#edf6f3]">
                کنترل سیاره زنده
              </span>
              <button
                type="button"
                onClick={collapseAtmospherePanel}
                aria-label="بستن پنل تنظیمات"
                className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-[#e6f2ee] transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
              >
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div
              role="tablist"
              aria-label="بخش‌های کنترل سیاره زنده"
              className="mb-2.5 flex w-full items-center gap-1 overflow-x-auto overscroll-x-contain rounded-lg border border-white/10 bg-white/5 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'atmosphere'}
                onClick={() => setDrawerTab('atmosphere')}
                className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                  drawerTab === 'atmosphere'
                    ? 'bg-[#1a3a3d] text-[#f5fffd]'
                    : 'text-[#bdd0ca] hover:bg-white/10 hover:text-white'
                }`}
              >
                <Snowflake className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>اتمسفر</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'valley_mist'}
                onClick={() => setDrawerTab('valley_mist')}
                className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                  drawerTab === 'valley_mist'
                    ? 'bg-[#183842] text-[#e8fbff]'
                    : 'text-[#bdd0ca] hover:bg-white/10 hover:text-white'
                }`}
              >
                <CloudFog className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>مه و درخشش</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'gpu_audit'}
                onClick={() => setDrawerTab('gpu_audit')}
                className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                  drawerTab === 'gpu_audit'
                    ? 'bg-[#12382f] text-[#d9fff4]'
                    : 'text-[#bdd0ca] hover:bg-white/10 hover:text-white'
                }`}
              >
                <Gauge className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>ممیزی GPU</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'erosion'}
                onClick={() => setDrawerTab('erosion')}
                className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                  drawerTab === 'erosion'
                    ? 'bg-[#362a19] text-[#fff6e3]'
                    : 'text-[#bdd0ca] hover:bg-white/10 hover:text-white'
                }`}
              >
                <Mountain className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>فرسایش</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'geothermal'}
                onClick={() => setDrawerTab('geothermal')}
                className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                  drawerTab === 'geothermal'
                    ? 'bg-[#382319] text-[#ffeedd]'
                    : 'text-[#bdd0ca] hover:bg-white/10 hover:text-white'
                }`}
              >
                <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>آب‌گرم</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'aeolian'}
                onClick={() => setDrawerTab('aeolian')}
                className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                  drawerTab === 'aeolian'
                    ? 'bg-[#352b17] text-[#fff4d4]'
                    : 'text-[#bdd0ca] hover:bg-white/10 hover:text-white'
                }`}
              >
                <Wind className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>باد</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'weather'}
                onClick={() => setDrawerTab('weather')}
                className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                  drawerTab === 'weather'
                    ? 'bg-[#173042] text-[#e6f6ff]'
                    : 'text-[#bdd0ca] hover:bg-white/10 hover:text-white'
                }`}
              >
                <CloudRain className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>باران</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'storm_aurora'}
                onClick={() => setDrawerTab('storm_aurora')}
                className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                  drawerTab === 'storm_aurora'
                    ? 'bg-[#153538] text-[#dffef6]'
                    : 'text-[#bdd0ca] hover:bg-white/10 hover:text-white'
                }`}
              >
                <Zap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>شفق و رعد</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'volcanism'}
                onClick={() => setDrawerTab('volcanism')}
                className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                  drawerTab === 'volcanism'
                    ? 'bg-[#3b1d17] text-[#ffe8df]'
                    : 'text-[#bdd0ca] hover:bg-white/10 hover:text-white'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>آتشفشان</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'crystal_geode'}
                onClick={() => setDrawerTab('crystal_geode')}
                className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                  drawerTab === 'crystal_geode'
                    ? 'bg-[#2a1d42] text-[#f3e8ff]'
                    : 'text-[#bdd0ca] hover:bg-white/10 hover:text-white'
                }`}
              >
                <Gem className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>بلورها</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'bioluminescence'}
                onClick={() => setDrawerTab('bioluminescence')}
                className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                  drawerTab === 'bioluminescence'
                    ? 'bg-[#123836] text-[#d9fff7]'
                    : 'text-[#bdd0ca] hover:bg-white/10 hover:text-white'
                }`}
              >
                <Sprout className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>زیست‌تابی</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'coral_reef'}
                onClick={() => setDrawerTab('coral_reef')}
                className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                  drawerTab === 'coral_reef'
                    ? 'bg-[#0e3b43] text-[#e0fbff]'
                    : 'text-[#bdd0ca] hover:bg-white/10 hover:text-white'
                }`}
              >
                <Waves className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>مرجان‌ها</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'mangrove_estuary'}
                onClick={() => setDrawerTab('mangrove_estuary')}
                className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                  drawerTab === 'mangrove_estuary'
                    ? 'bg-[#153e28] text-[#e2fced]'
                    : 'text-[#bdd0ca] hover:bg-white/10 hover:text-white'
                }`}
              >
                <Trees className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>جنگل‌های حرا</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={drawerTab === 'glacier_icefield'}
                onClick={() => setDrawerTab('glacier_icefield')}
                className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                  drawerTab === 'glacier_icefield'
                    ? 'bg-[#14374a] text-[#e6f7ff]'
                    : 'text-[#bdd0ca] hover:bg-white/10 hover:text-white'
                }`}
              >
                <MountainSnow className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>یخچال طبیعی</span>
              </button>
            </div>

            {drawerTab === 'gpu_audit' ? (
              <div role="tabpanel" aria-label="ممیزی GPU و بودجه حافظه شکل‌دهی زمین">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                    <span
                      className={`inline-flex items-center rounded-md px-2 py-0.5 font-semibold ${
                        gpuBudgetSummary.status === 'over_budget'
                          ? 'bg-[#451a1a] text-[#fecaca]'
                          : gpuBudgetSummary.status === 'caution'
                            ? 'bg-[#3f2e12] text-[#fde68a]'
                            : 'bg-[#12382b] text-[#a7f3d0]'
                      }`}
                    >
                      {gpuBudgetSummary.statusFa}
                    </span>
                    <span className="text-[#dcf5ee]">
                      {gpuBudgetSummary.currentFps.toLocaleString('fa-IR')} FPS
                    </span>
                    <span aria-hidden="true" className="text-white/30">
                      ·
                    </span>
                    <span className="text-[#b8d0c8]">
                      {gpuBudgetSummary.avgFrameTimeMs.toLocaleString('fa-IR')} ms
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetGpuPeaks}
                    className="flex min-h-[44px] shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 text-[11px] font-medium whitespace-nowrap text-[#e5efec] transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>بازنشانی اوج</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-[11px] tabular-nums">
                  <div className="rounded-lg border border-white/10 bg-white/5 p-2">
                    <div className="mb-1 flex items-center justify-between gap-1 text-[#cfe2dc]">
                      <span>Draw Call</span>
                      <span className="font-semibold text-[#f3faf7]">
                        {gpuBudgetSummary.drawCalls.toLocaleString('fa-IR')} /{' '}
                        {gpuBudgetSummary.maxDrawCalls.toLocaleString('fa-IR')}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full ${
                          gpuBudgetSummary.drawCallPercent > 100
                            ? 'bg-[#f87171]'
                            : gpuBudgetSummary.drawCallPercent >= 80
                              ? 'bg-[#fbbf24]'
                              : 'bg-[#34d399]'
                        }`}
                        style={{ width: `${Math.min(100, gpuBudgetSummary.drawCallPercent)}%` }}
                      />
                    </div>
                  </div>

                  <div className="rounded-lg border border-white/10 bg-white/5 p-2">
                    <div className="mb-1 flex items-center justify-between gap-1 text-[#cfe2dc]">
                      <span>مثلث‌ها</span>
                      <span className="font-semibold text-[#f3faf7]">
                        {Math.round(gpuBudgetSummary.triangles / 1000).toLocaleString('fa-IR')}k /{' '}
                        {Math.round(gpuBudgetSummary.maxTriangles / 1000).toLocaleString('fa-IR')}k
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full ${
                          gpuBudgetSummary.trianglePercent > 100
                            ? 'bg-[#f87171]'
                            : gpuBudgetSummary.trianglePercent >= 80
                              ? 'bg-[#fbbf24]'
                              : 'bg-[#38bdf8]'
                        }`}
                        style={{ width: `${Math.min(100, gpuBudgetSummary.trianglePercent)}%` }}
                      />
                    </div>
                  </div>

                  <div className="rounded-lg border border-white/10 bg-white/5 p-2">
                    <div className="flex items-center justify-between gap-1 text-[#cfe2dc]">
                      <span>هندسه / تکسچر</span>
                      <span className="font-semibold text-[#f3faf7]">
                        {gpuBudgetSummary.geometries.toLocaleString('fa-IR')} ·{' '}
                        {gpuBudgetSummary.textures.toLocaleString('fa-IR')}
                      </span>
                    </div>
                    <div className="mt-1 truncate text-[10px] text-[#9ec2b8]">
                      نشت:{' '}
                      {gpuBudgetSummary.geometryDeltaFromBaseline === 0 &&
                      gpuBudgetSummary.textureDeltaFromBaseline === 0
                        ? '۰ (پایدار)'
                        : `${gpuBudgetSummary.geometryDeltaFromBaseline > 0 ? '+' : ''}${gpuBudgetSummary.geometryDeltaFromBaseline.toLocaleString('fa-IR')} / ${gpuBudgetSummary.textureDeltaFromBaseline > 0 ? '+' : ''}${gpuBudgetSummary.textureDeltaFromBaseline.toLocaleString('fa-IR')}`}
                    </div>
                  </div>

                  <div className="rounded-lg border border-white/10 bg-white/5 p-2">
                    <div className="flex items-center justify-between gap-1 text-[#cfe2dc]">
                      <span>نور نقطه‌ای</span>
                      <span className="font-semibold text-[#f3faf7]">
                        {gpuBudgetSummary.activePointLightCount.toLocaleString('fa-IR')} /{' '}
                        {gpuBudgetSummary.maxActivePointLights.toLocaleString('fa-IR')}
                      </span>
                    </div>
                    <div className="mt-1 truncate text-[10px] text-[#9ec2b8]">
                      لایه فعال: {gpuBudgetSummary.activeLayerCount.toLocaleString('fa-IR')} · اوج DC:{' '}
                      {gpuBudgetSummary.peakDrawCalls.toLocaleString('fa-IR')}
                    </div>
                  </div>
                </div>

                <div
                  className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4"
                  role="group"
                  aria-label="پروفایل حرارتی و تنظیم خودکار کیفیت"
                >
                  <button
                    type="button"
                    aria-pressed={adaptiveQuality.mode === 'auto'}
                    onClick={handleSelectAutoQuality}
                    className={`flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                      adaptiveQuality.mode === 'auto'
                        ? 'border-[#38bdf8] bg-[#0c2f3d] text-[#e0f7ff]'
                        : 'border-white/10 bg-white/5 text-[#c7d9d3] hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">خودکار (هوشمند)</span>
                  </button>
                  {THERMAL_PRESET_BUTTONS.map((preset) => {
                    const isSelected =
                      adaptiveQuality.mode === 'manual' && thermalPresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleSelectThermalPreset(preset.id)}
                        className={`flex min-h-[44px] min-w-0 items-center justify-center rounded-lg border px-2 py-2 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                          isSelected
                            ? 'border-[#34d399] bg-[#12382f] text-[#e6fff7]'
                            : 'border-white/10 bg-white/5 text-[#c7d9d3] hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <span className="truncate">{preset.labelFa}</span>
                      </button>
                    );
                  })}
                </div>

                <p className="mt-2 truncate border-t border-white/10 pt-2 text-[11px] text-[#b5c8c3]">
                  {prefersReducedMotion
                    ? 'کاهش حرکت فعال · نوسان ذرات قفل و تخصیص فریم صفر'
                    : adaptiveQualitySummary.mode === 'auto'
                      ? `خودکار: ${adaptiveQualitySummary.currentTierFa} (DPR ${adaptiveQualitySummary.effectiveDprText}) · سایه ${adaptiveQualitySummary.enableShadows ? 'فعال' : 'خاموش'} · ذرات ${Math.round(adaptiveQualitySummary.particleMultiplier * 100).toLocaleString('fa-IR')}٪ · ${adaptiveQualitySummary.lodLabelFa}`
                      : `دستی: ${adaptiveQualitySummary.manualPresetFa} · سقف DPR ${thermalProfile.maxDpr.toLocaleString('fa-IR')} · سایه ${thermalProfile.enableShadows ? 'فعال' : 'خاموش'} · تخصیص فریم صفر`}
                </p>
              </div>
            ) : drawerTab === 'valley_mist' ? (
              <div role="tabpanel" aria-label="مه لطیف دره‌ها و درخشش انتخابی">
                <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#d6f3f8] tabular-nums">
                  <span>بانک مه: {valleyMistSummary.activeMistBankCount.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>هاله نورانی: {valleyMistSummary.activeGlowHaloCount.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    افق: {valleyMistSummary.horizonFogNear.toLocaleString('fa-IR')} تا{' '}
                    {valleyMistSummary.horizonFogFar.toLocaleString('fa-IR')}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{valleyMistSummary.statusFa}</span>
                </div>

                <div
                  className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
                  role="group"
                  aria-label="حالت‌های مه و درخشش"
                >
                  {VALLEY_MIST_PRESET_ORDER.map((presetId) => {
                    const spec = VALLEY_MIST_PRESETS[presetId];
                    const isSelected = valleyMistSummary.presetId === presetId;
                    return (
                      <button
                        key={presetId}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleSelectValleyMistPreset(presetId)}
                        className={`flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border px-2 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                          isSelected
                            ? 'border-[#7adfd5] bg-[#163942] text-[#f0fdff]'
                            : 'border-white/10 bg-white/5 text-[#c7d9d3] hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <CloudFog className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{spec.labelFa}</span>
                      </button>
                    );
                  })}
                </div>

                <div
                  className="mt-2 grid gap-1.5 sm:grid-cols-2"
                  onPointerDown={stopCanvasEvent}
                  onPointerMove={stopCanvasEvent}
                  onTouchStart={stopCanvasEvent}
                  onTouchMove={stopCanvasEvent}
                  onWheel={stopCanvasEvent}
                >
                  <div className="flex min-h-[44px] items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5">
                    <label
                      htmlFor="valley-mist-density-slider"
                      className="shrink-0 text-[11px] font-medium whitespace-nowrap text-[#cfe2dc]"
                    >
                      تراکم مه
                    </label>
                    <input
                      id="valley-mist-density-slider"
                      type="range"
                      min={0}
                      max={100}
                      step={2}
                      value={valleyMistSummary.mistDensityPercent}
                      onChange={(event) => {
                        const val = Number(event.target.value);
                        if (Number.isFinite(val)) {
                          handleValleyMistDensityChange(val / 100);
                        }
                      }}
                      aria-label="تنظیم تراکم مه دره‌ها"
                      className="h-2 min-w-0 flex-1 cursor-pointer accent-[#7adfd5]"
                    />
                    <span className="w-9 shrink-0 text-left text-xs font-semibold text-[#eef8f5] tabular-nums">
                      {valleyMistSummary.mistDensityPercent.toLocaleString('fa-IR')}٪
                    </span>
                  </div>

                  <div className="flex min-h-[44px] items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5">
                    <label
                      htmlFor="selective-glow-slider"
                      className="shrink-0 text-[11px] font-medium whitespace-nowrap text-[#f7e2be]"
                    >
                      شدت هاله
                    </label>
                    <input
                      id="selective-glow-slider"
                      type="range"
                      min={0}
                      max={100}
                      step={2}
                      value={valleyMistSummary.selectiveGlowPercent}
                      onChange={(event) => {
                        const val = Number(event.target.value);
                        if (Number.isFinite(val)) {
                          handleSelectiveGlowIntensityChange(val / 100);
                        }
                      }}
                      aria-label="تنظیم شدت درخشش انتخابی"
                      className="h-2 min-w-0 flex-1 cursor-pointer accent-[#fbbf24]"
                    />
                    <span className="w-9 shrink-0 text-left text-xs font-semibold text-[#fef3c7] tabular-nums">
                      {valleyMistSummary.selectiveGlowPercent.toLocaleString('fa-IR')}٪
                    </span>
                  </div>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-1.5" role="group" aria-label="کنترل مه و هاله‌ها">
                  <button
                    type="button"
                    aria-pressed={valleyMistSummary.mistEnabled}
                    onClick={handleToggleValleyMist}
                    className={`flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                      valleyMistSummary.mistEnabled
                        ? 'border-[#7adfd5]/60 bg-[#15363b] text-[#e6fcff]'
                        : 'border-white/15 bg-white/5 text-[#dceae5] hover:bg-white/10'
                    }`}
                  >
                    <CloudFog className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {valleyMistSummary.mistEnabled ? 'مه دره‌ها فعال' : 'مه دره‌ها خاموش'}
                    </span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={valleyMistSummary.selectiveGlowEnabled}
                    onClick={handleToggleSelectiveGlow}
                    className={`flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                      valleyMistSummary.selectiveGlowEnabled
                        ? 'border-[#fbbf24]/60 bg-[#362712] text-[#fef3c7]'
                        : 'border-white/15 bg-white/5 text-[#dceae5] hover:bg-white/10'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {valleyMistSummary.selectiveGlowEnabled ? 'هاله نورانی فعال' : 'هاله نورانی خاموش'}
                    </span>
                  </button>
                </div>

                <div className="mt-2 truncate border-t border-white/10 pt-2 text-[11px] text-[#b5c8c3]">
                  {prefersReducedMotion
                    ? 'کاهش حرکت فعال است: مه و هاله‌ها بدون موج شناور نمایش داده می‌شوند.'
                    : 'مه خطی هم‌رنگ افق با هاله‌های سبک چشمه، آبشار و پنجره‌ها جایگزین پردازش سنگین است.'}
                </div>
              </div>
            ) : drawerTab === 'atmosphere' ? (
              <div role="tabpanel" aria-label="نورپردازی ۲۴ ساعته و برف‌نشینی">
                <p className="mb-2 text-[11px] leading-relaxed text-[#b7cbc4]">
                  {activeStageSpec.shortHintFa}
                </p>

                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="group" aria-label="پالت‌های شبانه‌روز">
                  {DAY_NIGHT_STAGE_ORDER.map((stageId) => {
                    const spec = DAY_NIGHT_STAGES[stageId];
                    const isSelected = dayNightSummary.stageId === stageId && !autoCycle;
                    return (
                      <button
                        key={stageId}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleSelectDayNightStage(stageId)}
                        className={`flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border px-2 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                          isSelected
                            ? 'border-[#85d9d3] bg-[#1a3a3d] text-[#f5fffd]'
                            : 'border-white/10 bg-white/5 text-[#c7d9d3] hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {renderDayNightStageIcon(stageId)}
                        <span className="truncate">{spec.shortLabelFa}</span>
                      </button>
                    );
                  })}
                </div>

                <div
                  className="mt-2.5 flex min-h-[44px] items-center gap-2.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5"
                  onPointerDown={stopCanvasEvent}
                  onPointerMove={stopCanvasEvent}
                  onTouchStart={stopCanvasEvent}
                  onTouchMove={stopCanvasEvent}
                  onWheel={stopCanvasEvent}
                >
                  <label
                    htmlFor="day-night-hour-slider"
                    className="shrink-0 text-[11px] font-medium whitespace-nowrap text-[#cfe2dc]"
                  >
                    ساعت ۲۴گانه
                  </label>
                  <input
                    id="day-night-hour-slider"
                    type="range"
                    min={0}
                    max={23.95}
                    step={0.05}
                    value={dayNightSummary.hourOfDay}
                    onChange={(event) => {
                      const val = Number(event.target.value);
                      if (Number.isFinite(val)) {
                        handleScrubHourOfDay(val);
                      }
                    }}
                    aria-label="تنظیم ساعت شبانه‌روز"
                    className="h-2 min-w-0 flex-1 cursor-pointer accent-[#7adfd5]"
                  />
                  <span className="w-11 shrink-0 text-left text-xs font-semibold text-[#eef8f5] tabular-nums">
                    {dayNightSummary.formattedTimeFa}
                  </span>
                </div>

                <div className="mt-2.5 border-t border-white/10 pt-2.5">
                  <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#bfd4ce] tabular-nums">
                    <span>پوشش برف: {snowSummary.snowCoveragePercent.toLocaleString('fa-IR')}٪</span>
                    <span aria-hidden="true">·</span>
                    <span>توده‌ها: {snowSummary.activeDriftCount.toLocaleString('fa-IR')}</span>
                    <span aria-hidden="true">·</span>
                    <span>بلور یخ: {snowSummary.activeCrystalCount.toLocaleString('fa-IR')}</span>
                    <span aria-hidden="true">·</span>
                    <span>{snowSummary.isMelting ? 'ذوب آبی فعال' : 'پایدار'}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="عملیات برف‌نشینی و ذوب">
                    <button
                      type="button"
                      onClick={handleSnowfallBurst}
                      className="flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-lg border border-[#7dd3fc]/40 bg-[#122a36] px-2.5 py-2 text-xs font-medium text-[#e0f2fe] whitespace-nowrap transition-colors hover:bg-[#193b4c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                    >
                      <Snowflake className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">بارش برف آنی</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleWarmThawBurst}
                      className="flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-lg border border-[#fcd34d]/40 bg-[#322714] px-2.5 py-2 text-xs font-medium text-[#fef3c7] whitespace-nowrap transition-colors hover:bg-[#42341b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                    >
                      <Droplets className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">ذوب بهاری</span>
                    </button>
                  </div>
                </div>

                <div className="mt-2.5 border-t border-white/10 pt-2.5">
                  <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#f2d8bf] tabular-nums">
                    <span>
                      آبادی: {settlementWindowsSummary.cottageCount.toLocaleString('fa-IR')} کلبه ·{' '}
                      {settlementWindowsSummary.hallCount.toLocaleString('fa-IR')} تالار
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      پنجره روشن: {settlementWindowsSummary.litWindowCount.toLocaleString('fa-IR')}/
                      {settlementWindowsSummary.activeWindowCount.toLocaleString('fa-IR')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      درخشش گرم: {settlementWindowsSummary.averageWindowGlowPercent.toLocaleString('fa-IR')}٪ ({settlementWindowsSummary.statusFa})
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="نور پنجره‌های کلبه‌ها و تالارها">
                    <button
                      type="button"
                      onClick={handlePreviewWarmWindowsAtDusk}
                      className="flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-lg border border-[#fb923c]/45 bg-[#3b2214] px-2.5 py-2 text-xs font-medium text-[#ffedd5] whitespace-nowrap transition-colors hover:bg-[#4f2d1b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                    >
                      <Sunset className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">چراغانی سرشب</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={settlementWindowsEnabled}
                      onClick={handleToggleSettlementWindows}
                      className={`flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                        settlementWindowsEnabled
                          ? 'border-[#f59e0b]/55 bg-[#2e2112] text-[#fef3c7] hover:bg-[#3d2b18]'
                          : 'border-white/15 bg-white/5 text-[#dceae5] hover:bg-white/10'
                      }`}
                    >
                      <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {settlementWindowsEnabled ? 'خاموشی کلبه‌ها' : 'روشن‌سازی کلبه‌ها'}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                  <span className="min-w-0 truncate text-[11px] text-[#b5c8c3]">
                    {prefersReducedMotion
                      ? 'کاهش حرکت سیستم فعال است (حالت ایستا)'
                      : autoCycle
                        ? 'گذار پیوسته ۲۴ ساعته از روز گرم تا شب آبی عمیق'
                        : 'با لغزنده یا چرخه خودکار گذار ۲۴ ساعته را ببینید'}
                  </span>
                  <button
                    type="button"
                    disabled={prefersReducedMotion}
                    aria-pressed={autoCycle}
                    onClick={handleToggleAutoCycle}
                    className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] disabled:cursor-not-allowed disabled:opacity-50 ${
                      autoCycle
                        ? 'border-[#ffd166] bg-[#3b2f16] text-[#fff4d2]'
                        : 'border-white/15 bg-white/5 text-[#dceae5] hover:bg-white/10'
                    }`}
                  >
                    {autoCycle ? (
                      <Pause className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{autoCycle ? 'توقف چرخه' : 'چرخه ۲۴ ساعته'}</span>
                  </button>
                </div>
              </div>
            ) : drawerTab === 'erosion' ? (
              <div role="tabpanel" aria-label="فرسایش آبی و رسوب آبرفتی">
                <p className="mb-2 text-[11px] leading-relaxed text-[#c9c3b4]">
                  جریان آب و ذوب برف بستر رودخانه را حفر می‌کنند، تخته‌سنگ‌ها را آشکار می‌سازند و رسوب آبرفتی را در دلتای پایین‌دست می‌نشانند.
                </p>

                <div className="mb-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#d8cfc0] tabular-nums">
                  <span>بستر حفرشده: {erosionSummary.carvedCellCount.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>آبرفت: {erosionSummary.depositionCoveragePercent.toLocaleString('fa-IR')}٪</span>
                  <span aria-hidden="true">·</span>
                  <span>سنگ بستر: {erosionSummary.activeBoulderCount.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>پشته رسوب: {erosionSummary.activeShoalCount.toLocaleString('fa-IR')}</span>
                </div>

                <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="عملیات فرسایش و رسوب">
                  <button
                    type="button"
                    onClick={handleFlashFloodBurst}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-lg border border-[#e6b97a]/45 bg-[#362714] px-2.5 py-2 text-xs font-medium text-[#fff1d6] whitespace-nowrap transition-colors hover:bg-[#47331a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <Waves className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">سیلاب فرساینده</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRestoreRelief}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-lg border border-white/20 bg-white/5 px-2.5 py-2 text-xs font-medium text-[#e5efec] whitespace-nowrap transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">بازنشانی زمین</span>
                  </button>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                  <span className="min-w-0 truncate text-[11px] text-[#b5c8c3]">
                    {erosionEnabled
                      ? 'فرسایش تدریجی همراه با جریان آب فعال است'
                      : 'فرسایش متوقف است؛ شکل فعلی بستر حفظ می‌شود'}
                  </span>
                  <button
                    type="button"
                    aria-pressed={erosionEnabled}
                    onClick={handleToggleErosion}
                    className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                      erosionEnabled
                        ? 'border-[#85d9d3] bg-[#1a3a3d] text-[#f5fffd]'
                        : 'border-white/15 bg-white/5 text-[#dceae5] hover:bg-white/10'
                    }`}
                  >
                    {erosionEnabled ? (
                      <Pause className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{erosionEnabled ? 'توقف فرسایش' : 'شروع فرسایش'}</span>
                  </button>
                </div>
              </div>
            ) : drawerTab === 'geothermal' ? (
              <div role="tabpanel" aria-label="چشمه‌های آب‌گرم و بخار زمین‌گرمایی">
                <p className="mb-2 text-[11px] leading-relaxed text-[#d9c8b8]">
                  چشمه‌های آب‌گرم زمین‌گرمایی تراس‌های معدنی تراورتن می‌سازند، برف پیرامون را به روان‌آب ذوب می‌کنند و ستون‌های بخار زنده برمی‌انگیزند.
                </p>

                <div className="mb-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#e5d4c2] tabular-nums">
                  <span>منافذ: {geothermalSummary.activeVentCount.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>گرمای زمین: {geothermalSummary.warmCoveragePercent.toLocaleString('fa-IR')}٪</span>
                  <span aria-hidden="true">·</span>
                  <span>بخار زنده: {geothermalSummary.activeSteamCount.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>{geothermalSummary.isSurging ? 'فوران فعال' : 'آرام'}</span>
                </div>

                <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="عملیات زمین‌گرمایی">
                  <button
                    type="button"
                    onClick={handleGeyserPulse}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-lg border border-[#f5a962]/45 bg-[#3b2214] px-2.5 py-2 text-xs font-medium text-[#ffeedd] whitespace-nowrap transition-colors hover:bg-[#4e2d1a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">پالس آب‌فشان</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetGeothermal}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-lg border border-white/20 bg-white/5 px-2.5 py-2 text-xs font-medium text-[#e5efec] whitespace-nowrap transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">بازنشانی منافذ</span>
                  </button>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                  <span className="min-w-0 truncate text-[11px] text-[#b5c8c3]">
                    {geothermalEnabled
                      ? 'گرمایش بستر، ذوب برف پیرامون و بخار فعال است'
                      : 'گرمایش متوقف است؛ تراس‌های معدنی پایدار می‌مانند'}
                  </span>
                  <button
                    type="button"
                    aria-pressed={geothermalEnabled}
                    onClick={handleToggleGeothermal}
                    className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                      geothermalEnabled
                        ? 'border-[#f5a962] bg-[#3b2214] text-[#ffeedd]'
                        : 'border-white/15 bg-white/5 text-[#dceae5] hover:bg-white/10'
                    }`}
                  >
                    {geothermalEnabled ? (
                      <Pause className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{geothermalEnabled ? 'توقف گرمایش' : 'شروع گرمایش'}</span>
                  </button>
                </div>
              </div>
            ) : drawerTab === 'aeolian' ? (
              <div role="tabpanel" aria-label="جریان باد، تپه‌های شنی و کلوت‌ها">
                <p className="mb-2 text-[11px] leading-relaxed text-[#dfd3b8]">
                  جریان باد بر فراز صخره‌ها منحرف می‌شود، تپه‌های شنی هلالی و کلوت‌های ماسه‌سنگی می‌تراشد و روی چشمه‌های آب‌گرم اوج می‌گیرد.
                </p>

                <div className="mb-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#ede2c8] tabular-nums">
                  <span>جهت: {aeolianSummary.compassLabelFa}</span>
                  <span aria-hidden="true">·</span>
                  <span>تپه شنی: {aeolianSummary.activeDuneCount.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>پوشش شن: {aeolianSummary.duneCoveragePercent.toLocaleString('fa-IR')}٪</span>
                  <span aria-hidden="true">·</span>
                  <span>{aeolianSummary.isGusting ? 'تندباد فعال' : 'نسیم پایدار'}</span>
                </div>

                <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="عملیات باد و شن‌روبی">
                  <button
                    type="button"
                    onClick={handleAeolianGustBurst}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-[#e9c46a]/45 bg-[#362b14] px-2 py-2 text-xs font-medium text-[#fff4d4] whitespace-nowrap transition-colors hover:bg-[#493a1a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <Wind className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">تندباد شنی</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRotateWindHeading}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-[#94d2bd]/40 bg-[#152d2a] px-2 py-2 text-xs font-medium text-[#e0f7f2] whitespace-nowrap transition-colors hover:bg-[#1e3d39] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">چرخش باد</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetAeolian}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-white/20 bg-white/5 px-2 py-2 text-xs font-medium text-[#e5efec] whitespace-nowrap transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">بازنشانی شن</span>
                  </button>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                  <span className="min-w-0 truncate text-[11px] text-[#b5c8c3]">
                    {aeolianEnabled
                      ? 'جریان باد، جابه‌جایی شن و شکل‌گیری کلوت فعال است'
                      : 'وزش باد متوقف است؛ تپه‌های شنی در جای خود ثابت می‌مانند'}
                  </span>
                  <button
                    type="button"
                    aria-pressed={aeolianEnabled}
                    onClick={handleToggleAeolian}
                    className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                      aeolianEnabled
                        ? 'border-[#e9c46a] bg-[#362b14] text-[#fff4d4]'
                        : 'border-white/15 bg-white/5 text-[#dceae5] hover:bg-white/10'
                    }`}
                  >
                    {aeolianEnabled ? (
                      <Pause className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{aeolianEnabled ? 'توقف باد' : 'شروع باد'}</span>
                  </button>
                </div>
              </div>
            ) : drawerTab === 'weather' ? (
              <div role="tabpanel" aria-label="ابرهای کوهستانی و رگبار باران">
                <p className="mb-2 text-[11px] leading-relaxed text-[#c6dce8]">
                  تبخیر آب و چشمه‌های آب‌گرم با جریان باد بر فراز قله‌ها متراکم می‌شود و رگبار باران یا برف را به رطوبت خاک و آبگیرها بازمی‌گرداند.
                </p>

                <div className="mb-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#d9edf8] tabular-nums">
                  <span>توده ابر: {weatherSummary.activeCloudCount.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>پوشش بارش: {weatherSummary.rainCoveragePercent.toLocaleString('fa-IR')}٪</span>
                  <span aria-hidden="true">·</span>
                  <span>رگبارها: {weatherSummary.totalCloudbursts.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>{weatherSummary.weatherStatusFa}</span>
                </div>

                <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="عملیات ابر و بارش">
                  <button
                    type="button"
                    onClick={handleWeatherCloudburst}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-lg border border-[#7dd3fc]/45 bg-[#122b3d] px-2.5 py-2 text-xs font-medium text-[#e6f6ff] whitespace-nowrap transition-colors hover:bg-[#193c54] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <CloudRain className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">رگبار ناگهانی</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearWeatherClouds}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1.5 rounded-lg border border-white/20 bg-white/5 px-2.5 py-2 text-xs font-medium text-[#e5efec] whitespace-nowrap transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">پاکسازی آسمان</span>
                  </button>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                  <span className="min-w-0 truncate text-[11px] text-[#b5c8c3]">
                    {weatherEnabled
                      ? weatherSummary.isFreezingPrecipitation
                        ? 'ابرهای سرد شب برفی در حال تغذیه برف ارتفاعات هستند'
                        : 'تبخیر، حرکت ابرها با باد و بارش زنده فعال است'
                      : 'سامانه بارش متوقف است؛ آسمان در حالت ایستا می‌ماند'}
                  </span>
                  <button
                    type="button"
                    aria-pressed={weatherEnabled}
                    onClick={handleToggleWeather}
                    className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                      weatherEnabled
                        ? 'border-[#7dd3fc] bg-[#122b3d] text-[#e6f6ff]'
                        : 'border-white/15 bg-white/5 text-[#dceae5] hover:bg-white/10'
                    }`}
                  >
                    {weatherEnabled ? (
                      <Pause className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{weatherEnabled ? 'توقف بارش' : 'شروع بارش'}</span>
                  </button>
                </div>
              </div>
            ) : drawerTab === 'storm_aurora' ? (
              <div role="tabpanel" aria-label="رعدوبرق طوفان و شفق قطبی">
                <p className="mb-2 text-[11px] leading-relaxed text-[#c6ece5]">
                  بار الکتریکی ابرها و تنوره‌های زمین‌گرمایی بر قله‌ها تخلیه می‌شود و شیشه‌سنگ فولگوریت می‌سازد؛ در شب و گرگ‌ومیش نیز پرده‌های شفق قطبی می‌درخشند.
                </p>

                <div className="mb-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#d9f7f0] tabular-nums">
                  <span>بار طوفان: {stormAuroraSummary.peakChargePercent.toLocaleString('fa-IR')}٪</span>
                  <span aria-hidden="true">·</span>
                  <span>آذرخش: {stormAuroraSummary.totalLightningStrikes.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>پرده شفق: {stormAuroraSummary.activeAuroraCount.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>{stormAuroraSummary.statusFa}</span>
                </div>

                <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="عملیات آذرخش و شفق">
                  <button
                    type="button"
                    onClick={handleTriggerLightningStrike}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-[#7dd3fc]/45 bg-[#152d44] px-2 py-2 text-[11px] font-medium text-[#e6f6ff] whitespace-nowrap transition-colors hover:bg-[#1e3e5c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <Zap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">فرود آذرخش</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleTriggerAuroraSurge}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-[#5eead4]/45 bg-[#123632] px-2 py-2 text-[11px] font-medium text-[#dcfef8] whitespace-nowrap transition-colors hover:bg-[#194a44] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <MoonStar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">فوران شفق</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetStormAurora}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-white/20 bg-white/5 px-2 py-2 text-[11px] font-medium text-[#e5efec] whitespace-nowrap transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">بازنشانی</span>
                  </button>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                  <span className="min-w-0 truncate text-[11px] text-[#b5c8c3]">
                    {prefersReducedMotion
                      ? 'حالت کاهش حرکت فعال است (بدون درخشش سریع)'
                      : stormAuroraEnabled
                        ? 'تخلیه آذرخش قله‌ها و موج شفق قطبی فعال است'
                        : 'سامانه آذرخش و شفق متوقف است'}
                  </span>
                  <button
                    type="button"
                    aria-pressed={stormAuroraEnabled}
                    onClick={handleToggleStormAurora}
                    className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                      stormAuroraEnabled
                        ? 'border-[#5eead4] bg-[#123632] text-[#dcfef8]'
                        : 'border-white/15 bg-white/5 text-[#dceae5] hover:bg-white/10'
                    }`}
                  >
                    {stormAuroraEnabled ? (
                      <Pause className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{stormAuroraEnabled ? 'توقف آذرخش' : 'شروع آذرخش'}</span>
                  </button>
                </div>
              </div>
            ) : drawerTab === 'volcanism' ? (
              <div role="tabpanel" aria-label="تکتونیک آتشفشانی، جریان گدازه و پوسته بازالت">
                <p className="mb-2 text-[11px] leading-relaxed text-[#f1cec2]">
                  دهانه‌های آتشفشانی مخروط ماگمایی را برافراشته می‌کنند، گدازه‌های مذاب را در شیب زمین سرازیر می‌سازند و در برخورد با آب به پوسته بازالتی سرد می‌شوند.
                </p>

                <div className="mb-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#ffdfd4] tabular-nums">
                  <span>دهانه فعال: {volcanismSummary.activeVentCount.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>گدازه مذاب: {volcanismSummary.lavaCoveragePercent.toLocaleString('fa-IR')}٪</span>
                  <span aria-hidden="true">·</span>
                  <span>پوسته بازالت: {volcanismSummary.basaltCoveragePercent.toLocaleString('fa-IR')}٪</span>
                  <span aria-hidden="true">·</span>
                  <span>{volcanismSummary.statusFa}</span>
                </div>

                <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="عملیات آتشفشان و بازالت">
                  <button
                    type="button"
                    onClick={handleTriggerVolcanicEruption}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-[#fb7185]/45 bg-[#3d1915] px-2 py-2 text-[11px] font-medium text-[#ffe9e2] whitespace-nowrap transition-colors hover:bg-[#52221c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">فوران ماگما</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleQuenchVolcanicBasalt}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-[#94a3b8]/40 bg-[#1e262e] px-2 py-2 text-[11px] font-medium text-[#e2e8f0] whitespace-nowrap transition-colors hover:bg-[#2a3642] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <Snowflake className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">سردسازی بازالت</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetVolcanism}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-white/20 bg-white/5 px-2 py-2 text-[11px] font-medium text-[#e5efec] whitespace-nowrap transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">بازنشانی</span>
                  </button>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                  <span className="min-w-0 truncate text-[11px] text-[#b5c8c3]">
                    {prefersReducedMotion
                      ? 'حالت کاهش حرکت فعال است (بدون تپش سریع ماگما)'
                      : volcanismEnabled
                        ? 'فوران مخروط‌ها، جریان گدازه و سردسازی آب‌شوی فعال است'
                        : 'فعالیت تکتونیکی آتشفشان متوقف است'}
                  </span>
                  <button
                    type="button"
                    aria-pressed={volcanismEnabled}
                    onClick={handleToggleVolcanism}
                    className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                      volcanismEnabled
                        ? 'border-[#fb7185] bg-[#3d1915] text-[#ffe9e2]'
                        : 'border-white/15 bg-white/5 text-[#dceae5] hover:bg-white/10'
                    }`}
                  >
                    {volcanismEnabled ? (
                      <Pause className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{volcanismEnabled ? 'خاموشی آتشفشان' : 'فعال‌سازی آتشفشان'}</span>
                  </button>
                </div>
              </div>
            ) : drawerTab === 'crystal_geode' ? (
              <div role="tabpanel" aria-label="رگه‌های بلورین و ژئودهای معدنی">
                <p className="mb-2 text-[11px] leading-relaxed text-[#dfd3f4]">
                  بر فراز بازالت سرد، فولگوریت آذرخش و رسوب‌های زمین‌گرمایی، رگه‌های معدنی شکل می‌گیرند و منشورهای بلورین و ژئودهای زیست‌تاب می‌رویند.
                </p>

                <div className="mb-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#ede4ff] tabular-nums">
                  <span>ژئود فعال: {crystalGeodeSummary.activeGeodeCount.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>توده بلور: {crystalGeodeSummary.activeClusterCount.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>کانی‌زایی: {crystalGeodeSummary.mineralCoveragePercent.toLocaleString('fa-IR')}٪</span>
                  <span aria-hidden="true">·</span>
                  <span>{crystalGeodeSummary.statusFa}</span>
                </div>

                <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="عملیات بلورها و ژئودها">
                  <button
                    type="button"
                    onClick={handleTriggerCrystalResonance}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-[#c084fc]/45 bg-[#2a1a42] px-2 py-2 text-[11px] font-medium text-[#f3e8ff] whitespace-nowrap transition-colors hover:bg-[#382358] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <Gem className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">شکوفایی بلور</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePruneCrystals}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-[#5eead4]/40 bg-[#143033] px-2 py-2 text-[11px] font-medium text-[#dffef8] whitespace-nowrap transition-colors hover:bg-[#1b4246] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">برداشت کانی</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetCrystalGeode}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-white/20 bg-white/5 px-2 py-2 text-[11px] font-medium text-[#e5efec] whitespace-nowrap transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">بازنشانی</span>
                  </button>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                  <span className="min-w-0 truncate text-[11px] text-[#b5c8c3]">
                    {prefersReducedMotion
                      ? 'حالت کاهش حرکت فعال است (بدون تپش بلورین)'
                      : crystalGeodeEnabled
                        ? 'رویش بلورهای آمیتیست، فیروزه‌ای و غبار تشدید فعال است'
                        : 'رشد بلورها متوقف است؛ سازندهای معدنی ثابت می‌مانند'}
                  </span>
                  <button
                    type="button"
                    aria-pressed={crystalGeodeEnabled}
                    onClick={handleToggleCrystalGeode}
                    className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                      crystalGeodeEnabled
                        ? 'border-[#c084fc] bg-[#2a1a42] text-[#f3e8ff]'
                        : 'border-white/15 bg-white/5 text-[#dceae5] hover:bg-white/10'
                    }`}
                  >
                    {crystalGeodeEnabled ? (
                      <Pause className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{crystalGeodeEnabled ? 'توقف بلورها' : 'شروع بلورها'}</span>
                  </button>
                </div>
              </div>
            ) : drawerTab === 'bioluminescence' ? (
              <div role="tabpanel" aria-label="زیست‌تابی قارچی و شکوفایی هاگ شبانه">
                <p className="mb-2 text-[11px] leading-relaxed text-[#c6ece5]">
                  در خاک مرطوب، سایه جنگل و هم‌جواری رگه‌های بلورین، شبکه قارچی ریشه می‌دواند و در غروب و شب برفی قارچ‌های زیست‌تاب و هاگ‌های درخشان می‌شکفند.
                </p>

                <div className="mb-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#d9fff7] tabular-nums">
                  <span>چراغ هاگ: {bioluminescentFloraSummary.activeLanternCount.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>توده قارچ: {bioluminescentFloraSummary.activeClusterCount.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>شبکه میسلیوم: {bioluminescentFloraSummary.myceliumCoveragePercent.toLocaleString('fa-IR')}٪</span>
                  <span aria-hidden="true">·</span>
                  <span>{bioluminescentFloraSummary.statusFa}</span>
                </div>

                <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="عملیات زیست‌تابی و هاگ">
                  <button
                    type="button"
                    onClick={handleTriggerSporeBloom}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-[#2dd4bf]/45 bg-[#113634] px-2 py-2 text-[11px] font-medium text-[#d9fff7] whitespace-nowrap transition-colors hover:bg-[#174845] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <Sprout className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">شکوفایی هاگ</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePruneBioluminescentCaps}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-[#34d399]/40 bg-[#133128] px-2 py-2 text-[11px] font-medium text-[#dffef1] whitespace-nowrap transition-colors hover:bg-[#1a4337] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">برداشت قارچ</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetBioluminescentFlora}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-white/20 bg-white/5 px-2 py-2 text-[11px] font-medium text-[#e5efec] whitespace-nowrap transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">بازنشانی</span>
                  </button>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                  <span className="min-w-0 truncate text-[11px] text-[#b5c8c3]">
                    {prefersReducedMotion
                      ? 'حالت کاهش حرکت فعال است (بدون تپش هاگ شبانه)'
                      : bioluminescentFloraEnabled
                        ? 'تکثیر قارچ‌های فیروزه‌تاب، نیلی‌تاب و غبار هاگ فعال است'
                        : 'زیست‌تابی متوقف است؛ شبکه قارچی خفته می‌ماند'}
                  </span>
                  <button
                    type="button"
                    aria-pressed={bioluminescentFloraEnabled}
                    onClick={handleToggleBioluminescentFlora}
                    className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                      bioluminescentFloraEnabled
                        ? 'border-[#2dd4bf] bg-[#113634] text-[#d9fff7]'
                        : 'border-white/15 bg-white/5 text-[#dceae5] hover:bg-white/10'
                    }`}
                  >
                    {bioluminescentFloraEnabled ? (
                      <Pause className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{bioluminescentFloraEnabled ? 'توقف زیست‌تابی' : 'شروع زیست‌تابی'}</span>
                  </button>
                </div>
              </div>
            ) : drawerTab === 'coral_reef' ? (
              <div role="tabpanel" aria-label="آبسنگ‌های مرجانی و اکوسیستم کم‌عمق دریایی">
                <p className="mb-2 text-[11px] leading-relaxed text-[#c7f4ea]">
                  در آب‌های کم‌عمق و بستر تالاب‌های سیاره، کلونی‌های مرجان شاخ‌گوزنی، شقایق‌های زیست‌تاب و کتانجک‌های مواج شکل می‌گیرند و با تپش کشندی و تخم‌ریزی شبانه رسوبات آهکی می‌سازند.
                </p>

                <div className="mb-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#e0fbff] tabular-nums">
                  <span>صخره مرجانی: {coralReefSummary.activeClusterCount.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>خوشه کتانجک: {coralReefSummary.activeKelpCount.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>پلانکتون: {coralReefSummary.activePlanktonCount.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>رسوب آهکی: {coralReefSummary.calcareousCoveragePercent.toLocaleString('fa-IR')}٪</span>
                  <span aria-hidden="true">·</span>
                  <span>{coralReefSummary.statusFa}</span>
                </div>

                <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="عملیات آبسنگ‌های مرجانی">
                  <button
                    type="button"
                    onClick={handleTriggerCoralSpawning}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-[#2dd4bf]/45 bg-[#0e3b43] px-2 py-2 text-[11px] font-medium text-[#e0fbff] whitespace-nowrap transition-colors hover:bg-[#134d58] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <Waves className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">شکوفایی و تخم‌ریزی</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePruneCoralKelp}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-[#f43f5e]/40 bg-[#3b151e] px-2 py-2 text-[11px] font-medium text-[#ffe4e9] whitespace-nowrap transition-colors hover:bg-[#4d1c28] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">برداشت آهک و جلبک</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetCoralReef}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-white/20 bg-white/5 px-2 py-2 text-[11px] font-medium text-[#e5efec] whitespace-nowrap transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">بازنشانی</span>
                  </button>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                  <span className="min-w-0 truncate text-[11px] text-[#b5c8c3]">
                    {prefersReducedMotion
                      ? 'حالت کاهش حرکت فعال است (موج کتانجک ایستا)'
                      : coralReefEnabled
                        ? 'رشد کلونی‌های مرجانی، مواج بودن کتانجک و شناوری پلانکتون فعال است'
                        : 'اکوسیستم مرجانی متوقف است؛ ساختارهای آهکی ثابت می‌مانند'}
                  </span>
                  <button
                    type="button"
                    aria-pressed={coralReefEnabled}
                    onClick={handleToggleCoralReef}
                    className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                      coralReefEnabled
                        ? 'border-[#2dd4bf] bg-[#0e3b43] text-[#e0fbff]'
                        : 'border-white/15 bg-white/5 text-[#dceae5] hover:bg-white/10'
                    }`}
                  >
                    {coralReefEnabled ? (
                      <Pause className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{coralReefEnabled ? 'توقف رشد مرجان‌ها' : 'شروع حیات مرجانی'}</span>
                  </button>
                </div>
              </div>
            ) : drawerTab === 'mangrove_estuary' ? (
              <div role="tabpanel" aria-label="جنگل‌های حرا و اکوسیستم تالاب جزرومدی">
                <p className="mb-2 text-[11px] leading-relaxed text-[#cdecd7]">
                  در کرانه‌های کم‌عمق و مصب تالاب، درختان حرا و چندل با ریشه‌های پایه‌دار و ریشه‌های تنفسی رسوبات لب‌شور را مهار می‌کنند و در غروب و شب زیستگاه شب‌تاب‌های تالابی می‌شوند.
                </p>

                <div className="mb-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#e2fced] tabular-nums">
                  <span>درخت حرا: {mangroveEstuarySummary.activeTreeCount.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>ریشه تنفسی: {mangroveEstuarySummary.activePneumatophoreCount.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>شب‌تاب تالاب: {mangroveEstuarySummary.activeMoteCount.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>لجن لب‌شور: {mangroveEstuarySummary.siltCoveragePercent.toLocaleString('fa-IR')}٪</span>
                  <span aria-hidden="true">·</span>
                  <span>{mangroveEstuarySummary.statusFa}</span>
                </div>

                <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="عملیات جنگل‌های حرا و تالاب">
                  <button
                    type="button"
                    onClick={handleTriggerMangroveSurge}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-[#34d399]/45 bg-[#123c26] px-2 py-2 text-[11px] font-medium text-[#e2fced] whitespace-nowrap transition-colors hover:bg-[#195134] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <Waves className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">جهش جزرومدی</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePruneMangrove}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-[#a3e635]/40 bg-[#273815] px-2 py-2 text-[11px] font-medium text-[#effcd4] whitespace-nowrap transition-colors hover:bg-[#354c1c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <Trees className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">هرس ریشه و شاخه</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetMangroveEstuary}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-white/20 bg-white/5 px-2 py-2 text-[11px] font-medium text-[#e5efec] whitespace-nowrap transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">بازنشانی</span>
                  </button>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                  <span className="min-w-0 truncate text-[11px] text-[#b5c8c3]">
                    {prefersReducedMotion
                      ? 'حالت کاهش حرکت فعال است (ریشه‌ها و سایه‌سار ایستا)'
                      : mangroveEstuaryEnabled
                        ? 'رسوب‌گذاری لب‌شور، نوسان ریشه‌های تنفسی و شب‌تاب‌ها فعال است'
                        : 'رشد جنگل‌های حرا متوقف است؛ ساختار تالاب ثابت می‌ماند'}
                  </span>
                  <button
                    type="button"
                    aria-pressed={mangroveEstuaryEnabled}
                    onClick={handleToggleMangroveEstuary}
                    className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                      mangroveEstuaryEnabled
                        ? 'border-[#34d399] bg-[#123c26] text-[#e2fced]'
                        : 'border-white/15 bg-white/5 text-[#dceae5] hover:bg-white/10'
                    }`}
                  >
                    {mangroveEstuaryEnabled ? (
                      <Pause className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{mangroveEstuaryEnabled ? 'توقف حرا' : 'شروع حرا'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div role="tabpanel" aria-label="یخچال طبیعی، تیغه‌های یخی و پشته‌های مورن">
                <p className="mb-2 text-[11px] leading-relaxed text-[#cce9f7]">
                  در ارتفاعات سرد و پربرف، برف فشرده به تیغه‌ها و سکوهای یخی آبی‌رنگ تبدیل می‌شود، پشته‌های سنگی مورن می‌سازد و هنگام ذوب یا ریزش، روان‌آب خنک به رودها می‌رساند.
                </p>

                <div className="mb-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#e6f7ff] tabular-nums">
                  <span>تیغه یخی: {glacierIcefieldSummary.activeFormationCount.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>پشته مورن: {glacierIcefieldSummary.activeMoraineCount.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>ذرات برف‌باد: {glacierIcefieldSummary.activeMoteCount.toLocaleString('fa-IR')}</span>
                  <span aria-hidden="true">·</span>
                  <span>پوشش یخچال: {glacierIcefieldSummary.iceCoveragePercent.toLocaleString('fa-IR')}٪</span>
                  <span aria-hidden="true">·</span>
                  <span>{glacierIcefieldSummary.statusFa}</span>
                </div>

                <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="عملیات یخچال طبیعی">
                  <button
                    type="button"
                    onClick={handleTriggerGlacierAdvance}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-[#38bdf8]/45 bg-[#123347] px-2 py-2 text-[11px] font-medium text-[#e6f7ff] whitespace-nowrap transition-colors hover:bg-[#194661] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <MountainSnow className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">پیشروی یخبندان</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleTriggerGlacierCalving}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-[#7dd3fc]/40 bg-[#1a2e3d] px-2 py-2 text-[11px] font-medium text-[#dff4ff] whitespace-nowrap transition-colors hover:bg-[#233f54] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <Droplets className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">ریزش و ذوب یخی</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetGlacierIcefield}
                    className="flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-lg border border-white/20 bg-white/5 px-2 py-2 text-[11px] font-medium text-[#e5efec] whitespace-nowrap transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5]"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">بازنشانی</span>
                  </button>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2">
                  <span className="min-w-0 truncate text-[11px] text-[#b5c8c3]">
                    {prefersReducedMotion
                      ? 'حالت کاهش حرکت فعال است (تیغه‌ها و برف‌باد ایستا)'
                      : glacierIcefieldEnabled
                        ? 'فشرده‌سازی برف، رشد تیغه‌های یخی و برف‌باد کوهستان فعال است'
                        : 'پویایی یخچال متوقف است؛ توده‌های یخی ثابت می‌مانند'}
                  </span>
                  <button
                    type="button"
                    aria-pressed={glacierIcefieldEnabled}
                    onClick={handleToggleGlacierIcefield}
                    className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7adfd5] ${
                      glacierIcefieldEnabled
                        ? 'border-[#38bdf8] bg-[#123347] text-[#e6f7ff]'
                        : 'border-white/15 bg-white/5 text-[#dceae5] hover:bg-white/10'
                    }`}
                  >
                    {glacierIcefieldEnabled ? (
                      <Pause className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{glacierIcefieldEnabled ? 'توقف یخچال' : 'شروع یخچال'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <TerraformingMinimalToolbar
          activeSculptTool={activeSculptTool}
          currentDayNightStage={dayNightSummary.stageId}
          onSelectSculptTool={handleSelectSculptTool}
          onAdvanceDayNight={handleAdvanceDayNight}
          onBackToGame={() => handleBackToGameClick()}
          isDrawerOpen={isAtmospherePanelOpen}
          onToggleDrawer={() => setIsAtmospherePanelOpen((open) => !open)}
          drawerToggleLabel={
            autoCycle
              ? `اقلیم و زمین‌ساخت: ۲۴ ساعته · ${dayNightSummary.formattedTimeFa}`
              : `اقلیم و زمین‌ساخت: ${activeStageSpec.labelFa} · ${dayNightSummary.formattedTimeFa}`
          }
          prefersReducedMotion={prefersReducedMotion}
        />
      </section>
      )}
    </main>
  );
};

export default TerraformingPreview;