import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  applyTerraformingToOrbitalSphereGeometryInPlace,
  applyTerraformingToVastTerrainGeometryInPlace,
  areLiveTerraformingClimateMetricsEqual,
  computeArenaHorizontalScale,
  computeBrushWorldRadius,
  computeLiveTerraformingClimateMetrics,
  DEFAULT_ORBITAL_SPHERE_HEIGHT_SCALE,
  gridCoordsToUvInPlace,
  gridUvToSphericalNormalInPlace,
  sampleTerraformingFieldAtUvInPlace,
  stepPlanetTerraformingRuntimeInPlace,
  syncVisualGridToVastTerrainInPlace,
  type GeometryBaselineSnapshot,
  type LiveTerraformingClimateMetrics,
  type PlanetTerraformingArenaConfig,
  type PlanetTerraformingRuntime,
  type TerraformingFieldSample,
  type UvCoord2D,
  type Vec3Out,
} from '../utils/planetTerraformingProjectionEngine';
import { refitTerrainBoundsTree } from '../utils/terrainBvhAccelerator';
import type { SculptToolId } from '../utils/terraformingMinimalToolbarEngine';
import {
  BIOME_SCULPT_TOOLS,
  type BiomeSculptToolId,
} from '../utils/terraformingBiomeSculptEngine';
import type { ThermalPresetId } from '../utils/thermalPerformanceEngine';
import type { GraphicsQuality } from '../utils/graphicsProfile';
import { resolveLivingWorldLayerBudget } from '../utils/deviceTierEngine';
import {
  setManualThermalPresetInPlace,
  stepAdaptiveMobileQualityInPlace,
} from '../utils/adaptiveMobileQualityEngine';
import {
  MAX_ATMOSPHERE_PARTICLES,
  MAX_TWILIGHT_FIREFLIES,
  writeAtmosphereWeatherParticleMatrices,
  writeTwilightFireflyMatrices,
} from '../utils/livingAtmosphereLightingEngine';
import {
  playTerraformingTactileSfx,
  stepTerraformingAudioObserverInPlace,
  type TerraformingAudioObserverSample,
} from '../utils/terraformingTactileAudioEngine';
import {
  disposeTerraformingAmbientAudio,
  stepTerraformingAmbientAudioInPlace,
  syncTerraformingAmbientAudioRuntime,
  type StepTerraformingAmbientOptions,
} from '../utils/terraformingAmbientAudioEngine';
import {
  enterTerraformingZenMode,
  exitTerraformingZenMode,
  stepTerraformingZenCameraInPlace,
  toggleZenCameraOrbitPause,
} from '../utils/terraformingZenCameraEngine';
import { LivingWaterSurface3D } from './LivingWaterSurface3D';
import { WaterfallRibbonInstanced3D } from './WaterfallRibbonInstanced3D';
import { WaterfallImpactParticles3D } from './WaterfallImpactParticles3D';
import { LivingSoilMoistureFlora3D } from './LivingSoilMoistureFlora3D';
import { LivingForestGrove3D } from './LivingForestGrove3D';
import { LivingBiomeFauna3D } from './LivingBiomeFauna3D';
import { LivingSnowAccumulation3D } from './LivingSnowAccumulation3D';
import { LivingValleyMistAndGlow3D } from './LivingValleyMistAndGlow3D';
import { LivingWaterRewards3D } from './LivingWaterRewards3D';
import {
  evaluateHealthyWaterReward,
  evaluateVillageFloodHazard,
  resolveWaterVsLavaVisualMode,
  type FloodSeverity,
  type SurfaceLiquidVisualMode,
} from '../utils/livingWaterHazardAndRewardEngine';
import {
  computeFluidHazardSnapshotInto,
  createEmptyFluidHazardSnapshot,
  createFluidHazardHeightfieldState,
  resetFluidHazardHeightfieldStateInPlace,
  resolveFluidHazardVisualBudget,
  stepFluidHeightfieldInto,
  syncFluidTerrainFromLivingGridInPlace,
  updateVolcanicDeepExcavationVentInPlace,
} from '../utils/fluidHazardHeightfieldEngine';
import { FluidHazardEffects3D } from './FluidHazardEffects3D';

export type PlanetTerraformingInteractionMode = 'brush' | 'camera';

export interface PlanetBrushHoverState {
  visible: boolean;
  mode: 'city' | 'planet';
  worldX: number;
  worldY: number;
  worldZ: number;
  normalX: number;
  normalY: number;
  normalZ: number;
  isSculpting: boolean;
}

export interface Planet3DTerraformingLayerProps {
  runtimeRef: React.MutableRefObject<PlanetTerraformingRuntime>;
  isTerraformingActive: boolean;
  activeTool: SculptToolId;
  activeBiomeTool?: BiomeSculptToolId;
  externalFluidHazardStateRef?: React.MutableRefObject<ReturnType<typeof createFluidHazardHeightfieldState>>;
  interactionMode: PlanetTerraformingInteractionMode;
  brushRadius: number;
  isZenMode: boolean;
  isZenOrbitPaused: boolean;
  isAudioMuted: boolean;
  isOrbitalPlanetMode: boolean;
  isHellMode: boolean;
  isVolcanicBiome?: boolean;
  worldSize: number;
  surfaceArena: PlanetTerraformingArenaConfig;
  orbitalPlanetCenterY: number;
  orbitalPlanetBaseRadius: number;
  playerVillagePos: { x: number; y: number; z: number };
  prefersReducedMotion: boolean;
  thermalPresetId: ThermalPresetId;
  graphicsQuality?: GraphicsQuality;
  vastTerrainGeoRef: React.MutableRefObject<THREE.BufferGeometry | null>;
  vastTerrainBaselineRef: React.MutableRefObject<GeometryBaselineSnapshot | null>;
  orbitalLandGeoRef: React.MutableRefObject<THREE.BufferGeometry | null>;
  orbitalLandBaselineRef: React.MutableRefObject<GeometryBaselineSnapshot | null>;
  orbitalGlobeGroupRef: React.MutableRefObject<THREE.Group | null>;
  sunLightRef: React.MutableRefObject<THREE.DirectionalLight | null>;
  hemiLightRef: React.MutableRefObject<THREE.HemisphereLight | null>;
  fillLightRef: React.MutableRefObject<THREE.DirectionalLight | null>;
  fogRef: React.MutableRefObject<THREE.Fog | null>;
  timeOfDayRef: React.MutableRefObject<number>;
  controlsRef: React.MutableRefObject<{
    target: THREE.Vector3;
    enabled: boolean;
    update: () => void;
  } | null>;
  brushHoverRef: React.MutableRefObject<PlanetBrushHoverState>;
  getBaseGroundY: (x: number, z: number) => number;
  onClimateMetricsUpdate?: (metrics: LiveTerraformingClimateMetrics) => void;
  onTerrainGeometrySynced?: (version: number) => void;
}

const MAX_SPRING_INSTANCES = 48;

const REDUCED_MOTION_WRITE_OPTIONS = { prefersReducedMotion: true } as const;

const FIREFLY_TINT_PALETTE = [
  '#f6f8a8',
  '#b4f8c8',
  '#ffe599',
  '#9ef7d4',
] as const;

// Pre-allocated zero-GC scratch objects shared across frames
const _dummyObj = new THREE.Object3D();
const _ringUpAxis = new THREE.Vector3(0, 0, 1);
const _normalVec = new THREE.Vector3(0, 1, 0);
const _quatScratch = new THREE.Quaternion();
const _sunColorScratch = new THREE.Color();
const _ambientColorScratch = new THREE.Color();
const _groundColorScratch = new THREE.Color();
const _fogColorScratch = new THREE.Color();
const _skyColorScratch = new THREE.Color();
const _uvScratch: UvCoord2D = { u: 0.5, v: 0.5 };
const _sphereNormalScratch: Vec3Out = { x: 0, y: 1, z: 0 };
const _fieldScratch: TerraformingFieldSample = {
  rawHeight: 2,
  heightDelta: 0,
  waterDepth: 0,
  moisture01: 0,
  snowDepth01: 0,
  slope: 0,
};

const TOOL_RING_HEX: Record<SculptToolId, string> = {
  raise: '#fbbf24',
  dig: '#38bdf8',
  spring: '#22d3ee',
};

const TOOL_HALO_HEX: Record<SculptToolId, string> = {
  raise: '#fde68a',
  dig: '#7dd3fc',
  spring: '#67e8f9',
};

function resolveSimIntervalSec(preset: ThermalPresetId): number {
  if (preset === 'ultra_cool') return 0.14;
  if (preset === 'balanced') return 0.085;
  return 0.055;
}

function resolveMaxWaterfallSpouts(preset: ThermalPresetId): number {
  if (preset === 'ultra_cool') return 4;
  if (preset === 'balanced') return 7;
  return 10;
}

export const Planet3DTerraformingLayer: React.FC<Planet3DTerraformingLayerProps> = ({
  runtimeRef,
  isTerraformingActive,
  activeTool,
  activeBiomeTool,
  externalFluidHazardStateRef,
  interactionMode,
  brushRadius,
  isZenMode,
  isZenOrbitPaused,
  isAudioMuted,
  isOrbitalPlanetMode,
  isHellMode,
  isVolcanicBiome = false,
  worldSize,
  surfaceArena,
  orbitalPlanetCenterY,
  orbitalPlanetBaseRadius,
  playerVillagePos,
  prefersReducedMotion,
  thermalPresetId,
  graphicsQuality = 'high',
  vastTerrainGeoRef,
  vastTerrainBaselineRef,
  orbitalLandGeoRef,
  orbitalLandBaselineRef,
  orbitalGlobeGroupRef,
  sunLightRef,
  hemiLightRef,
  fillLightRef,
  fogRef,
  timeOfDayRef,
  controlsRef,
  brushHoverRef,
  getBaseGroundY,
  onClimateMetricsUpdate,
  onTerrainGeometrySynced,
}) => {
  const { camera, scene } = useThree();
  const runtime = runtimeRef.current;

  const arenaGroupRef = useRef<THREE.Group | null>(null);
  const surfaceSpringPoolMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const surfaceSpringRingMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const orbitalSpringMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const weatherParticleMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const fireflyMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const brushGroupRef = useRef<THREE.Group | null>(null);
  const brushRingMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const brushHaloMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const brushCenterMatRef = useRef<THREE.MeshBasicMaterial | null>(null);

  const lastMetricsEmitMsRef = useRef<number>(0);
  const lastEmittedMetricsRef = useRef<LiveTerraformingClimateMetrics | null>(null);
  const lastSyncedVersionRef = useRef<number>(-1);
  const waterHazardStateRef = useRef<{
    visualMode: SurfaceLiquidVisualMode;
    isDeepLavaWarning: boolean;
    floodSeverity: FloodSeverity;
  }>({
    visualMode: isHellMode ? 'hell_lava' : 'water',
    isDeepLavaWarning: isHellMode,
    floodSeverity: 'none',
  });
  const internalFluidHazardStateRef = useRef(
    createFluidHazardHeightfieldState(runtime.grid.width, runtime.grid.height, runtime.grid.cellSize, {
      initialTerrainHeight: runtime.baselineHeight,
    }),
  );
  const fluidHazardStateRef = externalFluidHazardStateRef ?? internalFluidHazardStateRef;
  const fluidHazardSnapshotRef = useRef(createEmptyFluidHazardSnapshot());
  const fluidSimAccumulatorSecRef = useRef<number>(0);
  const fluidSyncOptionsRef = useRef({ syncWaterDepth: true });
  const onClimateMetricsUpdateRef = useRef(onClimateMetricsUpdate);
  onClimateMetricsUpdateRef.current = onClimateMetricsUpdate;
  const onTerrainGeometrySyncedRef = useRef(onTerrainGeometrySynced);
  onTerrainGeometrySyncedRef.current = onTerrainGeometrySynced;
  const prevZenActiveRef = useRef<boolean>(false);
  const prevWeatherCountRef = useRef<number>(-1);
  const prevFireflyCountRef = useRef<number>(-1);
  const zenBaseRadiusRef = useRef<number>(210);
  const zenBaseTargetRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const zenSavedCamPosRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const zenSavedTargetRef = useRef<THREE.Vector3>(new THREE.Vector3());

  // Reusable zero-alloc option objects for hot loop
  const stepRuntimeOptionsRef = useRef({
    isTerraformingActive,
    simStepIntervalSec: resolveSimIntervalSec(thermalPresetId),
    prefersReducedMotion,
    useVisualGridForVisualEngines: true,
  });
  const vastApplyOptionsRef = useRef<{
    baselineHeight: number;
    isHellMode: boolean;
    snowBoost01: number;
    arena: PlanetTerraformingArenaConfig;
  }>({
    baselineHeight: runtime.baselineHeight,
    isHellMode,
    snowBoost01: 0,
    arena: surfaceArena,
  });
  const orbitalApplyOptionsRef = useRef({
    baselineHeight: runtime.baselineHeight,
    heightScale: DEFAULT_ORBITAL_SPHERE_HEIGHT_SCALE,
    isHellMode,
    snowBoost01: 0,
  });
  const audioSampleRef = useRef<TerraformingAudioObserverSample>({
    treeCount: 0,
    saplingCount: 0,
    buildingCount: 0,
    litWindowCount: 0,
    wateredCellCount: 0,
    waterfallSpoutCount: 0,
    nowMs: 0,
    prefersReducedMotion: false,
  });
  const ambientOptionsRef = useRef<StepTerraformingAmbientOptions>({
    placementState: null,
    prefersReducedMotion: false,
    mutedOverride: false,
    isDocumentHidden: false,
    thermalPresetOverride: thermalPresetId,
  });

  // Keep adaptive quality state aligned with user's selected thermal preset and reduced motion preference
  useEffect(() => {
    const aq = runtimeRef.current.adaptiveQuality;
    aq.prefersReducedMotion = prefersReducedMotion;
    setManualThermalPresetInPlace(aq, thermalPresetId);
  }, [prefersReducedMotion, runtimeRef, thermalPresetId]);

  // Shared lightweight Low-Poly geometries & materials with deterministic cleanup
  const sharedResources = useMemo(() => {
    // Glowing springhead pool + stone collar inside visualGrid space
    const springPoolGeo = new THREE.CylinderGeometry(0.42, 0.56, 0.16, 10);
    const springPoolMat = new THREE.MeshStandardMaterial({
      color: '#4de4f4',
      emissive: '#0891b2',
      emissiveIntensity: 1.35,
      roughness: 0.18,
      metalness: 0.12,
      flatShading: true,
    });

    const springRingGeo = new THREE.RingGeometry(0.48, 0.72, 18);
    springRingGeo.rotateX(-Math.PI / 2);
    const springRingMat = new THREE.MeshBasicMaterial({
      color: '#a5f3fc',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    // Orbital globe spring marker
    const orbitalSpringGeo = new THREE.SphereGeometry(5.5, 8, 6);
    const orbitalSpringMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.92,
      fog: false,
    });

    // Falling snow / golden sunset motes (instanced in visualGrid space)
    const weatherCrystalGeo = new THREE.OctahedronGeometry(0.085, 0);
    const weatherMat = new THREE.MeshBasicMaterial({
      color: '#e8f5ff',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    // Twinkling twilight & night fireflies (instanced in visualGrid space)
    const fireflyGeo = new THREE.OctahedronGeometry(0.095, 0);
    const fireflyMat = new THREE.MeshBasicMaterial({
      color: '#f8f9b8',
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    // Surgical double-ring + center dot 3D brush cursor
    const brushRingGeo = new THREE.RingGeometry(0.88, 1.0, 44);
    const brushHaloGeo = new THREE.RingGeometry(0.45, 0.54, 32);
    const brushCenterGeo = new THREE.CircleGeometry(0.11, 18);

    return {
      springPoolGeo,
      springPoolMat,
      springRingGeo,
      springRingMat,
      orbitalSpringGeo,
      orbitalSpringMat,
      weatherCrystalGeo,
      weatherMat,
      fireflyGeo,
      fireflyMat,
      brushRingGeo,
      brushHaloGeo,
      brushCenterGeo,
    };
  }, []);

  // Seed per-instance twilight firefly tint palette once
  useEffect(() => {
    const fireflies = fireflyMeshRef.current;
    if (!fireflies) return;
    const tint = new THREE.Color();
    for (let i = 0; i < MAX_TWILIGHT_FIREFLIES; i += 1) {
      tint.set(FIREFLY_TINT_PALETTE[i % FIREFLY_TINT_PALETTE.length]);
      fireflies.setColorAt(i, tint);
    }
    if (fireflies.instanceColor) {
      fireflies.instanceColor.needsUpdate = true;
    }
  }, []);

  // Deterministic disposal of all WebGL geometries, materials & ambient audio on unmount
  useEffect(() => {
    return () => {
      sharedResources.springPoolGeo.dispose();
      sharedResources.springPoolMat.dispose();
      sharedResources.springRingGeo.dispose();
      sharedResources.springRingMat.dispose();
      sharedResources.orbitalSpringGeo.dispose();
      sharedResources.orbitalSpringMat.dispose();
      sharedResources.weatherCrystalGeo.dispose();
      sharedResources.weatherMat.dispose();
      sharedResources.fireflyGeo.dispose();
      sharedResources.fireflyMat.dispose();
      sharedResources.brushRingGeo.dispose();
      sharedResources.brushHaloGeo.dispose();
      sharedResources.brushCenterGeo.dispose();
      resetFluidHazardHeightfieldStateInPlace(fluidHazardStateRef.current);
      disposeTerraformingAmbientAudio();
    };
  }, [sharedResources]);

  // Update brush ring colors when active sculpt or biome tool changes
  useEffect(() => {
    const primaryHex = activeBiomeTool
      ? (BIOME_SCULPT_TOOLS[activeBiomeTool]?.primaryHex ?? TOOL_RING_HEX[activeTool])
      : TOOL_RING_HEX[activeTool];
    const haloHex = activeBiomeTool
      ? (BIOME_SCULPT_TOOLS[activeBiomeTool]?.haloHex ?? TOOL_HALO_HEX[activeTool])
      : TOOL_HALO_HEX[activeTool];
    if (brushRingMatRef.current) {
      brushRingMatRef.current.color.set(primaryHex);
    }
    if (brushHaloMatRef.current) {
      brushHaloMatRef.current.color.set(haloHex);
    }
    if (brushCenterMatRef.current) {
      brushCenterMatRef.current.color.set(primaryHex);
    }
  }, [activeBiomeTool, activeTool]);

  // Re-trigger visualGrid & geometry sync whenever arena center/span or hell mode changes
  useEffect(() => {
    runtimeRef.current.geometryDirty = true;
    runtimeRef.current.visualGridSyncedVersion = -1;
  }, [
    isHellMode,
    runtimeRef,
    surfaceArena.arenaSpan,
    surfaceArena.centerX,
    surfaceArena.centerZ,
    surfaceArena.heightScale,
  ]);

  // Enter / exit Zen cinematic orbit cleanly on Planet3D's camera & MapControls
  useEffect(() => {
    const rt = runtimeRef.current;
    const zen = rt.zenCameraState;
    const wasZen = prevZenActiveRef.current;
    prevZenActiveRef.current = isZenMode;

    if (isZenMode && !wasZen) {
      const targetX = isOrbitalPlanetMode ? 0 : playerVillagePos.x;
      const targetY = isOrbitalPlanetMode ? orbitalPlanetCenterY : playerVillagePos.y + 8;
      const targetZ = isOrbitalPlanetMode ? 0 : playerVillagePos.z;
      zenBaseTargetRef.current.set(targetX, targetY, targetZ);

      zenSavedCamPosRef.current.copy(camera.position);
      if (controlsRef.current) {
        zenSavedTargetRef.current.copy(controlsRef.current.target);
      } else {
        zenSavedTargetRef.current.set(targetX, targetY, targetZ);
      }

      const currentDist = camera.position.distanceTo(zenBaseTargetRef.current);
      const orbitRadius = isOrbitalPlanetMode
        ? Math.max(orbitalPlanetBaseRadius * 1.9, Math.min(1300, currentDist))
        : Math.max(155, Math.min(340, currentDist));
      zenBaseRadiusRef.current = orbitRadius;

      zen.minDistance = Math.max(40, orbitRadius * 0.45);
      zen.maxDistance = Math.max(orbitRadius * 1.6, 400);
      zen.scenicRadiusCenter = orbitRadius;
      zen.scenicRadiusAmplitude = orbitRadius * 0.08;
      zen.scenicPolarCenterRad = isOrbitalPlanetMode ? 1.15 : 0.96;
      zen.baseTargetX = targetX;
      zen.baseTargetY = targetY;
      zen.baseTargetZ = targetZ;

      enterTerraformingZenMode(zen, {
        prefersReducedMotion,
        cameraX: camera.position.x,
        cameraY: camera.position.y,
        cameraZ: camera.position.z,
        targetX: zenSavedTargetRef.current.x,
        targetY: zenSavedTargetRef.current.y,
        targetZ: zenSavedTargetRef.current.z,
      });
      if (controlsRef.current) {
        controlsRef.current.enabled = false;
      }
    } else if (!isZenMode && wasZen) {
      exitTerraformingZenMode(zen);
      camera.position.copy(zenSavedCamPosRef.current);
      if (controlsRef.current) {
        controlsRef.current.target.copy(zenSavedTargetRef.current);
        controlsRef.current.enabled = true;
        controlsRef.current.update();
      }
    }
  }, [
    camera,
    controlsRef,
    isOrbitalPlanetMode,
    isZenMode,
    orbitalPlanetBaseRadius,
    orbitalPlanetCenterY,
    playerVillagePos.x,
    playerVillagePos.y,
    playerVillagePos.z,
    prefersReducedMotion,
    runtimeRef,
  ]);

  // Sync Zen orbit pause state
  useEffect(() => {
    const zen = runtimeRef.current.zenCameraState;
    if (zen.isZenActive && zen.isUserPaused !== isZenOrbitPaused) {
      toggleZenCameraOrbitPause(zen);
    }
  }, [isZenOrbitPaused, runtimeRef]);

  // Derived adaptive quality / thermal budgets (reactive for declarative sub-component props)
  const effectiveThermalTier: ThermalPresetId = runtime.adaptiveQuality.currentTier ?? thermalPresetId;
  const terraformingBudget = useMemo(
    () => resolveLivingWorldLayerBudget(graphicsQuality, effectiveThermalTier),
    [graphicsQuality, effectiveThermalTier],
  );
  const maxWaterfallSpouts = Math.min(
    resolveMaxWaterfallSpouts(effectiveThermalTier),
    terraformingBudget.maxTerraformingWaterfallSpouts,
  );
  const snowMultiplier = prefersReducedMotion
    ? 0.35
    : terraformingBudget.isLowSafeMode
      ? Math.min(0.4, runtime.adaptiveQuality.snowParticleMultiplier)
      : runtime.adaptiveQuality.snowParticleMultiplier;
  const enableLivingShadows = !prefersReducedMotion && terraformingBudget.enableShadows;
  const arenaScaleXZ = useMemo(
    () => computeArenaHorizontalScale(runtime.grid, surfaceArena),
    [runtime.grid, surfaceArena],
  );

  // Sync visualGrid once immediately before first paint if needed
  useEffect(() => {
    const originY = syncVisualGridToVastTerrainInPlace(runtimeRef.current, surfaceArena, getBaseGroundY);
    if (arenaGroupRef.current) {
      arenaGroupRef.current.position.set(surfaceArena.centerX, originY, surfaceArena.centerZ);
    }
  }, [getBaseGroundY, runtimeRef, surfaceArena]);

  useFrame(({ clock }, rawDelta) => {
    const rt = runtimeRef.current;
    if (!rt || rt.disposed) return;

    const dt = Number.isFinite(rawDelta) ? Math.min(0.1, Math.max(0.001, rawDelta)) : 0.016;
    const elapsed = clock.elapsedTime;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();

    // 0. Step Phase 48 adaptive mobile quality telemetry (Zero-Allocation)
    stepAdaptiveMobileQualityInPlace(rt.adaptiveQuality, dt);
    const activeTier = rt.adaptiveQuality.currentTier;

    // 1. Keep visualGrid synced to VastTerrain elevation BEFORE stepping visual sub-engines
    if (rt.visualGridSyncedVersion !== rt.version || rt.geometryDirty) {
      const originY = syncVisualGridToVastTerrainInPlace(rt, surfaceArena, getBaseGroundY);
      if (arenaGroupRef.current) {
        arenaGroupRef.current.position.set(surfaceArena.centerX, originY, surfaceArena.centerZ);
      }
    }

    // 2. Step full 50-phase simulation engines in-place (Zero-Allocation)
    const stepOpts = stepRuntimeOptionsRef.current;
    stepOpts.isTerraformingActive = isTerraformingActive;
    stepOpts.simStepIntervalSec = resolveSimIntervalSec(activeTier);
    stepOpts.prefersReducedMotion = prefersReducedMotion;
    stepOpts.useVisualGridForVisualEngines = !isOrbitalPlanetMode;

    const needsGeometrySync = stepPlanetTerraformingRuntimeInPlace(rt, dt, stepOpts);

    // 2b. Step dual-fluid heightfield hazard engine (water vs viscous magma + basalt cooling, Zero-Allocation)
    const fluidBudget = resolveFluidHazardVisualBudget(
      activeTier,
      graphicsQuality,
      prefersReducedMotion,
    );
    const fluidState = fluidHazardStateRef.current;
    if (
      !isOrbitalPlanetMode &&
      !isHellMode &&
      (isVolcanicBiome || fluidState.hasActiveMagma || fluidState.hasActiveBasalt || fluidState.steamActiveCount > 0)
    ) {
      fluidSimAccumulatorSecRef.current += dt;
      if (fluidSimAccumulatorSecRef.current >= fluidBudget.simIntervalSec) {
        const fluidDt = Math.min(0.15, fluidSimAccumulatorSecRef.current);
        fluidSimAccumulatorSecRef.current = 0;
        syncFluidTerrainFromLivingGridInPlace(
          fluidState,
          rt.grid,
          rt.flow,
          fluidSyncOptionsRef.current,
        );
        if (isVolcanicBiome) {
          updateVolcanicDeepExcavationVentInPlace(
            fluidState,
            isVolcanicBiome,
            rt.baselineHeight,
          );
        }
        if (fluidState.hasActiveMagma || fluidState.steamActiveCount > 0 || isVolcanicBiome) {
          stepFluidHeightfieldInto(fluidState, fluidDt);
        }
      }
    }

    // 3. Apply live vertex heights & rich Low-Poly biome colors onto VastTerrain & Orbital Sphere
    if (needsGeometrySync) {
      const snowBoost = rt.dayNight.palette.snowFactor01;

      const vastGeo = vastTerrainGeoRef.current;
      const vastBase = vastTerrainBaselineRef.current;
      if (vastGeo && vastBase) {
        const vastOpts = vastApplyOptionsRef.current;
        vastOpts.baselineHeight = rt.baselineHeight;
        vastOpts.isHellMode = isHellMode;
        vastOpts.snowBoost01 = snowBoost;
        vastOpts.arena = surfaceArena;

        applyTerraformingToVastTerrainGeometryInPlace(
          vastGeo,
          vastBase,
          worldSize,
          rt.grid,
          rt.flow,
          rt.moisture,
          rt.snow,
          vastOpts,
        );
        refitTerrainBoundsTree(vastGeo);
      }

      const orbitalGeo = orbitalLandGeoRef.current;
      const orbitalBase = orbitalLandBaselineRef.current;
      if (orbitalGeo && orbitalBase) {
        const orbOpts = orbitalApplyOptionsRef.current;
        orbOpts.baselineHeight = rt.baselineHeight;
        orbOpts.heightScale = DEFAULT_ORBITAL_SPHERE_HEIGHT_SCALE;
        orbOpts.isHellMode = isHellMode;
        orbOpts.snowBoost01 = snowBoost;

        applyTerraformingToOrbitalSphereGeometryInPlace(
          orbitalGeo,
          orbitalBase,
          rt.grid,
          rt.flow,
          rt.moisture,
          rt.snow,
          orbOpts,
        );
      }

      // Update glowing spring pools on both surface (in visualGrid space) and orbital globe
      const springs = rt.placementState.springs;
      const springCount = Math.min(springs.length, MAX_SPRING_INSTANCES);
      const surfacePools = surfaceSpringPoolMeshRef.current;
      const surfaceRings = surfaceSpringRingMeshRef.current;
      const orbitalSprings = orbitalSpringMeshRef.current;
      const gridW = rt.grid.width;
      const gridH = rt.grid.height;
      const cellSize = rt.grid.cellSize;
      const halfSpanX = (gridW - 1) * cellSize * 0.5;
      const halfSpanZ = (gridH - 1) * cellSize * 0.5;

      for (let i = 0; i < springCount; i += 1) {
        const sp = springs[i];
        const cellIdx = sp.z * gridW + sp.x;
        const simX = sp.x * cellSize - halfSpanX;
        const simZ = sp.z * cellSize - halfSpanZ;
        const visY =
          cellIdx >= 0 && cellIdx < rt.visualGrid.heights.length && Number.isFinite(rt.visualGrid.heights[cellIdx])
            ? rt.visualGrid.heights[cellIdx]
            : 0;

        if (surfacePools) {
          _dummyObj.position.set(simX, visY + 0.08, simZ);
          _dummyObj.rotation.set(0, sp.id * 0.7, 0);
          _dummyObj.scale.set(1, 1, 1);
          _dummyObj.updateMatrix();
          surfacePools.setMatrixAt(i, _dummyObj.matrix);
        }

        if (surfaceRings) {
          const pulse = prefersReducedMotion ? 1.0 : 0.92 + ((elapsed * 0.8 + i * 0.27) % 1) * 0.65;
          _dummyObj.position.set(simX, visY + 0.16, simZ);
          _dummyObj.rotation.set(0, 0, 0);
          _dummyObj.scale.set(pulse, 1, pulse);
          _dummyObj.updateMatrix();
          surfaceRings.setMatrixAt(i, _dummyObj.matrix);
        }

        if (orbitalSprings) {
          gridCoordsToUvInPlace(sp.x, sp.z, gridW, gridH, _uvScratch);
          sampleTerraformingFieldAtUvInPlace(
            rt.grid,
            rt.flow,
            rt.moisture,
            rt.snow,
            _uvScratch.u,
            _uvScratch.v,
            _fieldScratch,
            rt.baselineHeight,
          );
          gridUvToSphericalNormalInPlace(_uvScratch.u, _uvScratch.v, _sphereNormalScratch);
          const radial =
            orbitalPlanetBaseRadius +
            _fieldScratch.heightDelta * DEFAULT_ORBITAL_SPHERE_HEIGHT_SCALE +
            2.4;
          _dummyObj.position.set(
            _sphereNormalScratch.x * radial,
            _sphereNormalScratch.y * radial,
            _sphereNormalScratch.z * radial,
          );
          _dummyObj.rotation.set(0, 0, 0);
          _dummyObj.scale.set(1, 1, 1);
          _dummyObj.updateMatrix();
          orbitalSprings.setMatrixAt(i, _dummyObj.matrix);
        }
      }

      if (surfacePools) {
        surfacePools.count = isHellMode ? 0 : springCount;
        surfacePools.instanceMatrix.needsUpdate = true;
      }
      if (surfaceRings) {
        surfaceRings.count = isHellMode ? 0 : springCount;
        surfaceRings.instanceMatrix.needsUpdate = true;
      }
      if (orbitalSprings) {
        orbitalSprings.count = isHellMode ? 0 : springCount;
        orbitalSprings.instanceMatrix.needsUpdate = true;
      }

      rt.geometryDirty = false;

      if (rt.version !== lastSyncedVersionRef.current) {
        lastSyncedVersionRef.current = rt.version;
        onTerrainGeometrySyncedRef.current?.(rt.version);
      }

      if (nowMs - lastMetricsEmitMsRef.current >= 420) {
        lastMetricsEmitMsRef.current = nowMs;
        const baseMetrics = computeLiveTerraformingClimateMetrics(
          rt.grid,
          rt.flow,
          rt.moisture,
          rt.snow,
          rt.placementState.springs.length,
          rt.baselineHeight,
        );
        const visualModeResult = resolveWaterVsLavaVisualMode({
          isHellMode,
          isVolcanicBiome,
          minCarvedDelta: baseMetrics.valleyDelta,
        });
        const floodEval = evaluateVillageFloodHazard(rt.grid, rt.flow);
        const fluidSnap = computeFluidHazardSnapshotInto(
          fluidHazardStateRef.current,
          fluidHazardSnapshotRef.current,
        );
        const rewardEval = evaluateHealthyWaterReward({
          grid: rt.grid,
          flow: rt.flow,
          placementState: rt.placementState,
          isHellMode,
          isDeepLavaWarning: visualModeResult.isDeepLavaWarning || fluidSnap.magmaRisk !== 'none',
          floodSeverity: floodEval.severity,
          thermalPresetId: activeTier,
          graphicsQuality,
          prefersReducedMotion,
        });

        waterHazardStateRef.current.visualMode = visualModeResult.mode;
        waterHazardStateRef.current.isDeepLavaWarning =
          visualModeResult.isDeepLavaWarning || fluidSnap.magmaRisk !== 'none';
        waterHazardStateRef.current.floodSeverity = floodEval.severity;

        if (onClimateMetricsUpdateRef.current) {
          const nextMetrics: LiveTerraformingClimateMetrics = {
            ...baseMetrics,
            isVillageFlooded: floodEval.isVillageFlooded,
            floodSeverity: floodEval.severity,
            floodedVillageCells: floodEval.floodedVillageCells,
            maxVillageWaterDepth: floodEval.maxVillageWaterDepth,
            floodWarningFa: floodEval.warningLabelFa ?? fluidSnap.floodWarningFa,
            floodHintFa: floodEval.hintFa ?? fluidSnap.floodHintFa,
            isDeepLavaWarning:
              visualModeResult.isDeepLavaWarning || fluidSnap.magmaRisk !== 'none',
            lavaWarningFa: fluidSnap.magmaWarningFa ?? visualModeResult.warningLabelFa,
            healthyWaterRewardActive: rewardEval.active,
            boatRewardCount: rewardEval.boatCount,
            simurghRewardCount: rewardEval.simurghCount,
            waterRewardBadgeFa: rewardEval.badgeLabelFa,
            floodRisk: fluidSnap.floodRisk,
            magmaRisk: fluidSnap.magmaRisk,
            magmaVillageCells: fluidSnap.magmaVillageCells,
            maxVillageMagmaDepth: fluidSnap.maxVillageMagmaDepth,
            magmaWarningFa: fluidSnap.magmaWarningFa,
            magmaHintFa: fluidSnap.magmaHintFa,
            coolingEventCount: fluidSnap.coolingEventCount,
            totalBasaltCells: fluidSnap.totalBasaltCells,
            activeSteamCount: fluidSnap.activeSteamCount,
            coolingNoteFa: fluidSnap.coolingNoteFa,
          };
          if (!areLiveTerraformingClimateMetricsEqual(lastEmittedMetricsRef.current, nextMetrics)) {
            lastEmittedMetricsRef.current = nextMetrics;
            onClimateMetricsUpdateRef.current(nextMetrics);
          }
        }
      }
    }

    // Keep spring ripple rings softly pulsing even between geometry dirty ticks
    const surfaceRings = surfaceSpringRingMeshRef.current;
    if (
      surfaceRings &&
      !isHellMode &&
      !isOrbitalPlanetMode &&
      !prefersReducedMotion &&
      rt.placementState.springs.length > 0
    ) {
      const springs = rt.placementState.springs;
      const springCount = Math.min(springs.length, MAX_SPRING_INSTANCES);
      const gridW = rt.grid.width;
      const gridH = rt.grid.height;
      const cellSize = rt.grid.cellSize;
      const halfSpanX = (gridW - 1) * cellSize * 0.5;
      const halfSpanZ = (gridH - 1) * cellSize * 0.5;
      for (let i = 0; i < springCount; i += 1) {
        const sp = springs[i];
        const cellIdx = sp.z * gridW + sp.x;
        const simX = sp.x * cellSize - halfSpanX;
        const simZ = sp.z * cellSize - halfSpanZ;
        const visY =
          cellIdx >= 0 && cellIdx < rt.visualGrid.heights.length && Number.isFinite(rt.visualGrid.heights[cellIdx])
            ? rt.visualGrid.heights[cellIdx]
            : 0;
        const pulse = 0.88 + ((elapsed * 0.72 + i * 0.31) % 1) * 0.85;
        _dummyObj.position.set(simX, visY + 0.16, simZ);
        _dummyObj.rotation.set(0, 0, 0);
        _dummyObj.scale.set(pulse, 1, pulse);
        _dummyObj.updateMatrix();
        surfaceRings.setMatrixAt(i, _dummyObj.matrix);
      }
      surfaceRings.count = springCount;
      surfaceRings.instanceMatrix.needsUpdate = true;
    }

    // 4. Update 50-phase atmospheric weather particles (snow / sunset motes) & twilight fireflies (Zero-Alloc)
    const showSurfaceParticles = !isOrbitalPlanetMode && !isHellMode && (isTerraformingActive || rt.hasUserEdits || rt.lightingOverrideActive);
    const weatherMesh = weatherParticleMeshRef.current;
    if (weatherMesh) {
      if (showSurfaceParticles) {
        const atm = rt.atmosphere;
        const strength = Math.max(atm.snowIntensity01, atm.moteIntensity01);
        sharedResources.weatherMat.opacity = 0.22 + strength * 0.68;
        sharedResources.weatherMat.color.setRGB(
          atm.snowIntensity01 > 0.25 ? 0.92 : 1.0,
          atm.snowIntensity01 > 0.25 ? 0.96 : 0.88,
          atm.snowIntensity01 > 0.25 ? 1.0 : 0.68,
        );
        const nextCount = writeAtmosphereWeatherParticleMatrices(
          atm,
          weatherMesh.instanceMatrix.array as Float32Array,
          prefersReducedMotion ? REDUCED_MOTION_WRITE_OPTIONS : undefined,
        );
        const mul = prefersReducedMotion ? 0.35 : rt.adaptiveQuality.particleMultiplier;
        const targetCount = Math.min(
          terraformingBudget.maxTerraformingAtmosphereParticles,
          nextCount,
          Math.max(0, Math.round(nextCount * mul)),
        );
        weatherMesh.count = targetCount;
        if (targetCount > 0 || prevWeatherCountRef.current > 0) {
          weatherMesh.instanceMatrix.needsUpdate = true;
          prevWeatherCountRef.current = targetCount;
        }
      } else if (prevWeatherCountRef.current !== 0) {
        weatherMesh.count = 0;
        weatherMesh.instanceMatrix.needsUpdate = true;
        prevWeatherCountRef.current = 0;
      }
    }

    const fireflyMesh = fireflyMeshRef.current;
    if (fireflyMesh) {
      if (showSurfaceParticles) {
        sharedResources.fireflyMat.opacity = 0.18 + rt.atmosphere.fireflyGlow01 * 0.8;
        const nextCount = writeTwilightFireflyMatrices(
          rt.atmosphere,
          fireflyMesh.instanceMatrix.array as Float32Array,
          prefersReducedMotion ? REDUCED_MOTION_WRITE_OPTIONS : undefined,
        );
        const mul = prefersReducedMotion ? 0.35 : rt.adaptiveQuality.fireflyMultiplier;
        const targetCount = Math.min(
          terraformingBudget.maxNightFireflies,
          nextCount,
          Math.max(0, Math.round(nextCount * mul)),
        );
        fireflyMesh.count = targetCount;
        if (targetCount > 0 || prevFireflyCountRef.current > 0) {
          fireflyMesh.instanceMatrix.needsUpdate = true;
          prevFireflyCountRef.current = targetCount;
        }
      } else if (prevFireflyCountRef.current !== 0) {
        fireflyMesh.count = 0;
        fireflyMesh.instanceMatrix.needsUpdate = true;
        prevFireflyCountRef.current = 0;
      }
    }

    // 5. Sync 24h Day/Night Lighting Palette onto Planet3D scene lights & fog (Zero-Alloc Float32Array RGB)
    if (!isHellMode && (isTerraformingActive || rt.lightingOverrideActive)) {
      const pal = rt.dayNight.palette;
      timeOfDayRef.current = pal.hourOfDay;

      if (sunLightRef.current) {
        _sunColorScratch.setRGB(pal.keyLightRgb[0], pal.keyLightRgb[1], pal.keyLightRgb[2]);
        sunLightRef.current.color.lerp(_sunColorScratch, 0.25);
        sunLightRef.current.intensity = THREE.MathUtils.lerp(
          sunLightRef.current.intensity,
          Math.max(0.42, pal.keyLightIntensity * 0.88),
          0.2,
        );
      }
      if (hemiLightRef.current) {
        _ambientColorScratch.setRGB(pal.hemiSkyRgb[0], pal.hemiSkyRgb[1], pal.hemiSkyRgb[2]);
        hemiLightRef.current.color.lerp(_ambientColorScratch, 0.22);
        _groundColorScratch.setRGB(pal.hemiGroundRgb[0], pal.hemiGroundRgb[1], pal.hemiGroundRgb[2]);
        hemiLightRef.current.groundColor.lerp(_groundColorScratch, 0.22);
        hemiLightRef.current.intensity = THREE.MathUtils.lerp(
          hemiLightRef.current.intensity,
          Math.max(0.36, pal.hemiIntensity * 0.88),
          0.2,
        );
      }
      if (fillLightRef.current) {
        _skyColorScratch.setRGB(pal.rimLightRgb[0], pal.rimLightRgb[1], pal.rimLightRgb[2]);
        fillLightRef.current.color.lerp(_skyColorScratch, 0.18);
      }
      if (fogRef.current && !isOrbitalPlanetMode) {
        _fogColorScratch.setRGB(pal.fogRgb[0], pal.fogRgb[1], pal.fogRgb[2]);
        fogRef.current.color.lerp(_fogColorScratch, 0.2);
        if (scene.background instanceof THREE.Color) {
          _skyColorScratch.setRGB(pal.skyRgb[0], pal.skyRgb[1], pal.skyRgb[2]);
          scene.background.lerp(_skyColorScratch, 0.2);
        }
      }
    }

    // 6. Position & orient city-proportioned WYSIWYG 3D Brush Ring flush against terrain/sphere
    const brushGroup = brushGroupRef.current;
    const hover = brushHoverRef.current;
    if (brushGroup) {
      const showBrush =
        isTerraformingActive &&
        interactionMode === 'brush' &&
        !isZenMode &&
        !isHellMode &&
        hover.visible &&
        ((hover.mode === 'planet' && isOrbitalPlanetMode) ||
          (hover.mode === 'city' && !isOrbitalPlanetMode));
      brushGroup.visible = showBrush;

      if (showBrush) {
        _normalVec.set(hover.normalX, hover.normalY, hover.normalZ);
        if (_normalVec.lengthSq() < 1e-6) {
          _normalVec.set(0, 1, 0);
        } else {
          _normalVec.normalize();
        }
        const lift = hover.mode === 'planet' ? 2.4 : 1.1;
        brushGroup.position.set(
          hover.worldX + _normalVec.x * lift,
          hover.worldY + _normalVec.y * lift,
          hover.worldZ + _normalVec.z * lift,
        );
        _quatScratch.setFromUnitVectors(_ringUpAxis, _normalVec);
        brushGroup.quaternion.copy(_quatScratch);

        const baseScale = computeBrushWorldRadius(
          brushRadius,
          rt.grid,
          hover.mode,
          hover.mode === 'city' ? surfaceArena : null,
        );
        const pulse = prefersReducedMotion
          ? 1
          : 1 +
            Math.sin(elapsed * (hover.isSculpting ? 8.5 : 3.4)) *
              (hover.isSculpting ? 0.06 : 0.03);
        brushGroup.scale.set(baseScale * pulse, baseScale * pulse, 1);
      }
    }

    // 7. Step Zen Cinematic Camera directly on Planet3D camera & MapControls
    if (isTerraformingActive && isZenMode && !isHellMode) {
      const out = stepTerraformingZenCameraInPlace(
        rt.zenCameraState,
        dt,
        prefersReducedMotion,
        rt.zenCameraOut,
      );
      if (out.shouldApplyCameraPose) {
        camera.position.set(out.cameraX, out.cameraY, out.cameraZ);
        if (controlsRef.current) {
          controlsRef.current.target.set(out.targetX, out.targetY, out.targetZ);
          controlsRef.current.update();
        } else {
          camera.lookAt(out.targetX, out.targetY, out.targetZ);
        }
      }
    }

    // 8. Tactile Audio Observer & Living Ambient Soundscape (Zero-Alloc, active only in terraforming mode)
    if (isTerraformingActive && !isHellMode) {
      const sample = audioSampleRef.current as {
        treeCount: number;
        saplingCount: number;
        buildingCount: number;
        litWindowCount: number;
        wateredCellCount: number;
        waterfallSpoutCount: number;
        nowMs: number;
        prefersReducedMotion: boolean;
      };
      sample.treeCount = rt.forest.activeCount;
      sample.saplingCount = 0;
      sample.buildingCount = 0;
      sample.litWindowCount = rt.valleyMistGlow.activeGlowHaloCount;
      sample.wateredCellCount = rt.placementState.springs.length * 6;
      sample.waterfallSpoutCount = Math.max(
        rt.placementState.springs.length,
        rt.flow.waterfallCrownCount,
      );
      sample.nowMs = nowMs;
      sample.prefersReducedMotion = prefersReducedMotion;

      const obsOut = stepTerraformingAudioObserverInPlace(
        rt.audioObserverState,
        sample,
        rt.audioObserverOut,
      );
      if (!isAudioMuted && obsOut.emittedCueCount > 0 && obsOut.cueKind0) {
        playTerraformingTactileSfx(obsOut.cueKind0, {
          intensity: 0.72,
          variantIndex: obsOut.cueVariant0,
          nowMs,
          prefersReducedMotion,
          mutedOverride: isAudioMuted,
        });
      }

      const ambOpts = ambientOptionsRef.current as {
        placementState: typeof rt.placementState;
        prefersReducedMotion: boolean;
        mutedOverride: boolean;
        isDocumentHidden: boolean;
        thermalPresetOverride: ThermalPresetId;
      };
      ambOpts.placementState = rt.placementState;
      ambOpts.prefersReducedMotion = prefersReducedMotion;
      ambOpts.mutedOverride = isAudioMuted;
      ambOpts.isDocumentHidden = typeof document !== 'undefined' ? Boolean(document.hidden) : false;
      ambOpts.thermalPresetOverride = activeTier;

      stepTerraformingAmbientAudioInPlace(
        rt.ambientAudioState,
        rt.grid,
        rt.flow,
        rt.moisture,
        rt.forest,
        null,
        rt.dayNight,
        camera.position.x * 0.04,
        camera.position.y * 0.04,
        camera.position.z * 0.04,
        nowMs,
        dt,
        rt.ambientAudioOut,
        ambOpts,
      );
      syncTerraformingAmbientAudioRuntime(
        rt.ambientAudioOut,
        ambOpts,
        rt.ambientSyncOut,
      );
    }

    // Keep orbital spring markers synchronized with orbital globe transform
    if (orbitalSpringMeshRef.current && orbitalGlobeGroupRef.current) {
      orbitalSpringMeshRef.current.position.copy(orbitalGlobeGroupRef.current.position);
      orbitalSpringMeshRef.current.rotation.copy(orbitalGlobeGroupRef.current.rotation);
    }
  });

  return (
    <group name="planet3d_inline_terraforming_layer">
      {/* Full 50-Phase Living Terraforming Visual Layers aligned 1:1 with Planet3D surface terrain */}
      <group
        ref={arenaGroupRef}
        name="planet3d_living_terraforming_50phase_arena"
        position={[surfaceArena.centerX, runtime.arenaOriginY, surfaceArena.centerZ]}
        scale={[arenaScaleXZ, surfaceArena.heightScale, arenaScaleXZ]}
        visible={!isOrbitalPlanetMode && !isHellMode}
      >
        {/* Phase 18: Flowing turquoise rivers & pools with shimmer */}
        <LivingWaterSurface3D
          grid={runtime.visualGrid}
          flow={runtime.flow}
          surface={runtime.waterSurface}
          atmosphere={runtime.atmosphere}
          visualMode={isHellMode ? 'hell_lava' : 'water'}
          hazardStateRef={waterHazardStateRef}
          prefersReducedMotion={prefersReducedMotion}
        />

        {/* Dual-fluid magma flows, cooled basalt rock & short-lived steam puffs (max 2 Draw Calls) */}
        <FluidHazardEffects3D
          fluidStateRef={fluidHazardStateRef}
          renderTerrainHeights={runtime.visualGrid.heights}
          thermalPresetId={effectiveThermalTier}
          graphicsQuality={graphicsQuality}
          prefersReducedMotion={prefersReducedMotion}
          visible={!isOrbitalPlanetMode && !isHellMode}
        />

        {/* Living Reward: Instanced boats on healthy water basins & Simurgh soaring over springs (2 Draw Calls max) */}
        <LivingWaterRewards3D
          grid={runtime.visualGrid}
          flow={runtime.flow}
          placementState={runtime.placementState}
          isHellMode={isHellMode}
          floodSeverity="none"
          hazardStateRef={waterHazardStateRef}
          thermalPresetId={effectiveThermalTier}
          graphicsQuality={graphicsQuality}
          prefersReducedMotion={prefersReducedMotion}
        />

        {/* Phase 19: Translucent curved turquoise waterfall cascades with scrolling foam */}
        <WaterfallRibbonInstanced3D
          grid={runtime.visualGrid}
          flow={runtime.flow}
          atmosphere={runtime.atmosphere}
          maxSpouts={maxWaterfallSpouts}
          prefersReducedMotion={prefersReducedMotion}
        />

        {/* Phase 20: Waterfall plunge foam bursts, mist clouds & expanding splash rings */}
        <WaterfallImpactParticles3D
          grid={runtime.visualGrid}
          flow={runtime.flow}
          atmosphere={runtime.atmosphere}
          maxSpouts={maxWaterfallSpouts}
          prefersReducedMotion={prefersReducedMotion}
        />

        {/* Phase 21: Lush emerald grass tufts & shoreline blossoms */}
        <LivingSoilMoistureFlora3D
          grid={runtime.visualGrid}
          moisture={runtime.moisture}
          flow={runtime.flow}
          stepSimulation={false}
          prefersReducedMotion={prefersReducedMotion}
          enableShadows={enableLivingShadows}
        />

        {/* Phase 22: Spring-pop Low-Poly broadleaf & pine forest groves */}
        <LivingForestGrove3D
          grid={runtime.visualGrid}
          forest={runtime.forest}
          flow={runtime.flow}
          moisture={runtime.moisture}
          stepSimulation={false}
          prefersReducedMotion={prefersReducedMotion}
          enableShadows={enableLivingShadows}
        />

        {/* Phase 27: Living biome fauna (butterflies, dragonflies, songbirds) */}
        <LivingBiomeFauna3D
          grid={runtime.visualGrid}
          fauna={runtime.fauna}
          flow={runtime.flow}
          moisture={runtime.moisture}
          forest={runtime.forest}
          stepSimulation={false}
          prefersReducedMotion={prefersReducedMotion}
        />

        {/* Phase 29/48: Dynamic snowdrifts & sparkling alpine frost crystals */}
        <LivingSnowAccumulation3D
          grid={runtime.visualGrid}
          snow={runtime.snow}
          atmosphere={runtime.atmosphere}
          flow={runtime.flow}
          moisture={runtime.moisture}
          stepSimulation={false}
          snowMultiplier={snowMultiplier}
          enableShadows={enableLivingShadows}
          prefersReducedMotion={prefersReducedMotion}
        />

        {/* Phase 34: Horizon-matched valley mist banks & selective glow halos (disabled in Low/Safe mode to prevent additive overdraw) */}
        {terraformingBudget.enableSelectiveGlowOverlays && (
          <LivingValleyMistAndGlow3D
            grid={runtime.visualGrid}
            valleyMistGlow={runtime.valleyMistGlow}
            flow={runtime.flow}
            moisture={runtime.moisture}
            atmosphere={runtime.atmosphere}
            dayNight={runtime.dayNight}
            placementState={runtime.placementState}
            stepSimulation={false}
            syncSceneFog={false}
            prefersReducedMotion={prefersReducedMotion}
          />
        )}

        {/* Glowing turquoise springhead pools & pulsing ripple rings */}
        <instancedMesh
          ref={surfaceSpringPoolMeshRef}
          args={[sharedResources.springPoolGeo, sharedResources.springPoolMat, MAX_SPRING_INSTANCES]}
          frustumCulled={false}
        />
        <instancedMesh
          ref={surfaceSpringRingMeshRef}
          args={[sharedResources.springRingGeo, sharedResources.springRingMat, MAX_SPRING_INSTANCES]}
          frustumCulled={false}
        />

        {/* Phase 24/25: Atmospheric snowfall / sunset dust motes & twilight fireflies */}
        <instancedMesh
          ref={weatherParticleMeshRef}
          args={[
            sharedResources.weatherCrystalGeo,
            sharedResources.weatherMat,
            MAX_ATMOSPHERE_PARTICLES,
          ]}
          frustumCulled={false}
        />
        <instancedMesh
          ref={fireflyMeshRef}
          args={[sharedResources.fireflyGeo, sharedResources.fireflyMat, MAX_TWILIGHT_FIREFLIES]}
          frustumCulled={false}
        />
      </group>

      {/* Orbital glowing spring beacons attached to spherical planet ('planet' mode) */}
      <instancedMesh
        ref={orbitalSpringMeshRef}
        args={[
          sharedResources.orbitalSpringGeo,
          sharedResources.orbitalSpringMat,
          MAX_SPRING_INSTANCES,
        ]}
        visible={isOrbitalPlanetMode && !isHellMode}
        frustumCulled={false}
      />

      {/* City-proportioned WYSIWYG 3D Brush Ring directly on Planet3D surface (city terrain & orbital sphere) */}
      <group ref={brushGroupRef} visible={false}>
        <mesh geometry={sharedResources.brushRingGeo} renderOrder={24}>
          <meshBasicMaterial
            ref={brushRingMatRef}
            color={TOOL_RING_HEX[activeTool]}
            transparent
            opacity={0.94}
            side={THREE.DoubleSide}
            depthWrite={false}
            fog={false}
          />
        </mesh>
        <mesh geometry={sharedResources.brushHaloGeo} renderOrder={23}>
          <meshBasicMaterial
            ref={brushHaloMatRef}
            color={TOOL_HALO_HEX[activeTool]}
            transparent
            opacity={0.44}
            side={THREE.DoubleSide}
            depthWrite={false}
            fog={false}
          />
        </mesh>
        <mesh geometry={sharedResources.brushCenterGeo} renderOrder={25}>
          <meshBasicMaterial
            ref={brushCenterMatRef}
            color={TOOL_RING_HEX[activeTool]}
            transparent
            opacity={0.85}
            side={THREE.DoubleSide}
            depthWrite={false}
            fog={false}
          />
        </mesh>
      </group>
    </group>
  );
};
