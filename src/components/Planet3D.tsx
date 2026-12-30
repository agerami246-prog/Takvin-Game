import React, { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  DIEGETIC_CAMERA_FLY_TO_EVENT,
  type DiegeticCameraFlyToPayload,
} from '../utils/diegeticWorld/diegeticCameraFlyToEngine';
import { shouldStepDecorativeFrame } from '../utils/takvinLivingAppealEngine';
import {
  computeDualPlatformRenderBudget,
  createRuntimeFpsScalerState,
  detectRuntimePlatform,
  recordFrameDeltaInPlace,
  TAKVIN_DESKTOP_CAMERA_NUDGE_EVENT,
  TAKVIN_RUNTIME_FPS_SNAPSHOT_EVENT,
  type DesktopCameraNudgeDetail,
  type RuntimeFpsScaleLevel,
  type RuntimeFpsSnapshotDetail,
} from '../utils/platformRuntime';
import { selectDiegeticLandmark } from '../utils/diegeticWorld/diegeticInteractionRingEngine';
import { createPortal } from 'react-dom';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { MapControls, PerspectiveCamera } from '@react-three/drei';
import { WebGLSceneLifecycleGuard } from './WebGLSceneLifecycleGuard';
import * as THREE from 'three';
import {
  createBlackHoleAiSnapshot,
  evaluateBlackHoleAiSnapshotInPlace,
  evaluateCosmicMissionOutcome,
  loadPersistedBlackHoleCooldowns,
  persistBlackHoleCooldowns,
} from '../utils/blackHoleAiEngine';
import {
  disposeProceduralIblForRenderer,
  getProceduralIblEnvironment,
  resolveIblPhaseFromAtmosphere,
  type ProceduralIblPhase,
} from '../utils/proceduralIblEnvironment';
import { getProceduralPbrTextureSet } from '../utils/proceduralPbrTextureCache';
import { resolveMobileCrispRenderConfig } from '../utils/visualPolishPassHelpers';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  computeVisibleCitizenCount,
  lerpAgentAngle,
  resolveDistinctSoldierPatrolAnchor,
  shouldUpdateAgentFacingYaw,
} from '../utils/buildingInteriorAiEngine';
import { evaluatePeriodicGateRaid } from '../utils/portalRaidAndHunterPatrolEngine';
import {
  attachTerrainBvhToMesh,
  disposeTerrainBoundsTree,
  ensureTerrainBvhRaycaster,
} from '../utils/terrainBvhAccelerator';
import { resolveRaidMonsterNavStep } from '../utils/tacticalCrowdNavigationEngine';
import {
  BARRACKS_SOLDIER_ENERGY_COST,
  BARRACKS_SOLDIER_GOLD_COST,
  computeBarracksTrainQuote,
  type BarracksTrainRequest,
} from '../utils/dungeonSquadPrepEngine';
import {
  LAND_DRY_CLEARANCE,
  computeRiverCrossAlpha,
  computeRiverMouthFade,
  computeUnderwaterWaterOpacity,
  computeWingedHoverAltitude,
  isWingedOrAerialRaceId,
  shouldAcceptLandStep,
} from '../utils/worldWaterBehaviorHelpers';
import {
  AlertTriangle,
  Droplets,
  Flame,
  FlaskConical,
  ArrowUpCircle,
  Footprints,
  Hammer,
  Home,
  Lock,
  RefreshCw,
  Shield,
  Skull,
  Sprout,
  Swords,
  Users,
  X,
  Zap,
  Compass,
  Rocket,
  Sparkles,
  Waves,
} from 'lucide-react';
import type {
  DungeonDeploymentConfig,
  GraphicsQualityMode,
  Hero,
  NativeCityRelationStatus,
  RecentCardChoice,
  SeedSkin,
  TamedBeastItem,
  VillageBuildingKind,
  VillagePlotState,
} from '../types/game';
import {
  computeReactivePlanetProfile,
  PlanetAtmosphereFresnel3D,
  PlanetReactiveEffects3D,
  WAR_CRATER_RAW_SPOTS,
  type ReactiveCityPlacement,
} from './PlanetReactiveEffects3D';
import type { GameSeasonId } from '../utils/gameCalendarTimeEngine';
import type { CityPolicyDecreeId } from '../utils/cityPolicyVisualEngine';
import {
  createSensoryRenderState,
  mapSensorySignalToRenderStateInto,
  MAX_SENSORY_ATMOSPHERE_TINT_BLEND,
  MAX_SENSORY_WIND_GAIN,
  type SensoryBridgeOptions,
} from '../utils/takvinAiSensoryBridge';
import type { SensoryFeedbackSignal, ThermalTier } from '../utils/takvinAi/types';
import {
  createDynamicWeatherState,
  normalizeSensoryWindToWeatherGain,
  stepDynamicWeatherInPlace,
  type DynamicWeatherStepInput,
  type MutableDynamicWeatherState,
} from '../utils/dynamicWeatherStateEngine';
import {
  CITIZEN_ACTION_CODE_REST_HOME_NIGHT,
  CITIZEN_ACTION_CODE_SEEK_SHELTER_DANGER,
  CITIZEN_ACTION_CODE_SEEK_SHELTER_WEATHER,
  CITIZEN_ACTION_CODE_WORK_COMMUTE,
  codeToCitizenUtilityAction,
  configureCitizenUtilityAgentAnchorsInPlace,
  createCitizenUtilityPool,
  resolveCitizenActionLabelFa,
  resolveCitizenRoleCodeFromRoutineRole,
  stepCitizenUtilityPoolInPlace,
  type CitizenUtilityAction,
  type CitizenUtilityPool,
  type CitizenUtilityStepContext,
} from '../utils/takvinAi/citizenUtilityAiEngine';
import {
  configureSpatialInfluenceWorldBoundsInPlace,
  createSpatialInfluenceMapBuffer,
  createTacticalSectorSummaryOut,
  diffuseInfluenceMapInPlace,
  findTacticalSectorSummaryInto,
  resetAndStampInfluenceMapInPlace,
  type SpatialInfluenceMapBuffer,
  type SpatialInfluenceSource,
  type TacticalSectorSummaryOut,
} from '../utils/takvinAi/spatialInfluenceMapEngine';
import { DynamicWeatherAtmosphere3D } from './DynamicWeatherAtmosphere3D';
import { VolumetricCloudsAndLightning3D } from './VolumetricCloudsAndLightning3D';
import { shouldResetBuildModeOnModalTransition } from '../utils/modalBuildModeGuard';
import {
  RESIDENTIAL_HOUSE_MAX_LEVEL,
  resolveHouseUpgradeState,
} from '../utils/offlineStateIntegrityEngine';
import {
  computeMoodParticleOffset,
  resolveCitizenMoodVisuals,
  type CitizenMoodVisualDirective,
} from '../utils/citizenMoodVisualEngine';
import {
  computeGuardPatrolTransform,
  resolveCitySecurityVisuals,
  type CitySecurityVisualDirective,
} from '../utils/citySecurityVisualEngine';
import { PlanetDiplomacyAndSects3D } from './PlanetDiplomacyAndSects3D';
import type { WorldDiplomacySnapshot } from '../utils/worldDiplomacyAndSectsEngine';
import {
  resolveRaceArchetype,
  type AvatarActivityMode,
  type RaceArchetype,
} from './RaceAvatar3D';
import { ContextTooltip } from './ContextTooltip';
import { PlayerSettlement3D, type SettlementBuildingAnchor } from './PlayerSettlement3D';
import { CapitalModelSlot3D } from './CapitalModelSlot3D';
import {
  resolveCapitalAssetSpec,
  type CapitalBlenderAssetSpec,
} from '../utils/capitalBlenderAssetEngine';
import {
  buildPlayerSettlementLocalObstacles,
  computeObstacleAvoidanceSteer,
  getFlutedPillarGeometry,
  getGabledRoofGeometry,
  getGateArchGeometry,
  getGrandDomeGeometry,
  getMerlonGeometry,
  computeBuildingTerraceFoundation,
  resolveCircleCollisions,
  sampleSlopedFoundation,
  type CollisionCircle,
} from '../utils/worldPhysics3D';
import {
  evaluateBuildingPlacement,
  generateBuildableSlots,
  getPlacementRejectionMessageFa,
  type ExistingBuildingFootprint,
  type PlacementCandidateSlot,
  type PlacementEvaluationResult,
} from '../utils/buildingPlacementSnapEngine';
import {
  BakeryBuildingMesh,
  BlacksmithForgeMesh,
  CityFarmsAndWorkers,
  DUNGEON_FIXED_LAND_COORDS,
  FLOATING_SKY_CITIES,
  HELL_GATE_WORLD_X,
  HELL_GATE_WORLD_Z,
  isMythicOrAngelicSeed,
  LANDMARK_WORLD_X,
  LANDMARK_WORLD_Z,
  resolveCityStyleFromRace,
  SchoolBuildingMesh,
  UniversityAcademyMesh,
  WorldLandmarks3D,
  type DungeonThreatSnapshot,
  type MarchingArmySpec,
  type WorldCityPlacement,
  type WorldDungeonPlacement,
  type WorldRaidMonster,
  COSMIC_BLACK_HOLE_OFFSET,
} from './WorldLandmarks3D';
import { ProfessionWorkplaces3D } from './ProfessionWorkplaces3D';
import {
  BUILDABLE_PROFESSION_WORKPLACE_KEYS,
  PROFESSION_WORKPLACE_SPECS,
  PROFESSION_UNLOCK_REGISTRY,
  getBuildingLockBadgeFa,
  getProfessionWorkplaceBuildCost,
  getProfessionWorkplaceSpec,
  getRequiredMainHouseLevelForBuilding,
  isBuildingUnlockedAtMainHouseLevel,
  sanitizeMainHouseLevel,
  shouldShowProfessionBuilding3D,
  toPersianDigits,
} from '../utils/mainHouseProgressionEngine';
import { WorldHtmlOverlay } from './WorldHtml';
import { StaticMergedGroup } from './StaticMergedGroup';
import { CoastalBuoyantBoats3D } from './CoastalBuoyantBoats3D';
import {
  getNativeHeroRecruitCost,
  getNativeRaceUnitSpec,
  getPlanetDungeons,
  getPlanetEcosystem,
  type DungeonSpec,
  type NativeCitySpec,
} from '../data/planetLore';
import type { DungeonFloorClearOutcome } from '../utils/dungeonTreasureEngine';
import { toArchetypeSeedId } from '../config/seedSkins';
import { WorldHtml } from './WorldHtml';
import {
  PlanetWildlife3D,
  type MercenarySquadInfo,
  type SelectedCreatureInfo,
  type UnderwaterHubPlacement,
} from './PlanetWildlife3D';
import { LivingBoidsEcosystem3D } from './LivingBoidsEcosystem3D';
import { OceanAndBiomeEcosystem3D } from './OceanAndBiomeEcosystem3D';
import {
  resolveRaceDailyLifeProfile,
  type PlanetaryBiomeAiState,
} from '../utils/biomeEcosystemAiEngine';
import { computeCitizenUpgradeCost } from '../utils/unifiedUpgradeEngine';
import { resolveRaceVisualProfile } from '../utils/raceArchetypeVisuals';
import {
  CelestialNightSky3D,
  createCelestialNightSkyRuntime,
} from './CelestialNightSky3D';
import {
  buildBeastKey,
  calculateDomesticLivestockBonus,
  createIceTitanTameTarget,
  createPhoenixTameTarget,
  type TameableBeastTarget,
} from '../data/wildlifeEconomy';
import {
  HELL_LAYERS,
  HELL_RIFT_X,
  HELL_RIFT_Z,
  getHellLayerByNumber,
  isHellSeedSkin,
  type HellLayerSpec,
} from '../data/hellLayers';
const HellWorld3D = React.lazy(() =>
  import('./HellWorld3D').then((m) => ({ default: m.HellWorld3D })),
);
const CityInteractionModal = React.lazy(() =>
  import('./CityInteractionModal').then((m) => ({ default: m.CityInteractionModal })),
);
const DungeonModal = React.lazy(() =>
  import('./DungeonModal').then((m) => ({ default: m.DungeonModal })),
);
const BeastTameModal = React.lazy(() =>
  import('./BeastTameModal').then((m) => ({ default: m.BeastTameModal })),
);
const HellLayersModal = React.lazy(() =>
  import('./HellLayersModal').then((m) => ({ default: m.HellLayersModal })),
);

class PlanetOverlayModalErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }
  render(): React.ReactNode {
    return this.state.hasError ? null : this.props.children;
  }
}
import {
  WorldMinimap,
  type MinimapCameraTelemetry,
  type MinimapTerrainSample,
  type MinimapWonderItem,
} from './WorldMinimap';
import { isIranShahrPlanetActive } from '../utils/iranShahrLiterarySealEngine';
import {
  IRANSHAHR_STATE_CHANGE_EVENT,
  loadIranShahrSaveFromStorage,
} from '../utils/iranShahrSaveEngine';
import {
  resolveWorldMapMonumentPins,
  type LiveMonumentPlacement,
  type WorldMapMonumentPin,
} from '../utils/worldMapMonumentsEngine';
import { getGraphicsProfile, type GraphicsQuality } from '../utils/graphicsProfile';
import {
  isLowEndOrSoftwareWebGLRenderer,
  probeWebGLRendererInfo,
  resolveAutoLiteCanvasConfig,
  resolveLivingWorldLayerBudget,
  stepDownQualityOnContextLost,
} from '../utils/deviceTierEngine';
import {
  buildWaterShoreDepthTexture,
  computeAtmosphericFogBoundsInPlace,
  computeCinematicExposure,
  createAdaptiveWaterPlaneGeometry,
  createStylizedWaterShaderMaterial,
  disposeStylizedWaterMaterial,
  resolveRendererToneMappingMode,
  resolveStylizedWaterPalette,
  shouldEnablePostProcessing,
  supportsAgxToneMapping,
  updateStylizedWaterUniforms,
  type AtmosphericFogBounds,
  type StylizedWaterShaderMaterial,
} from '../utils/stylizedWaterShader';
import {
  WEATHER_SURFACE_GLSL_UNIFORMS,
  buildWeatherSurfaceColorGlsl,
  buildWeatherSurfaceRoughnessGlsl,
  getSharedWeatherSurfaceUniforms,
  updateSharedWeatherSurfaceUniforms,
} from '../utils/waterBuoyancyAndWetnessEngine';
import {
  HEIGHT_FOG_CACHE_VERSION,
  createFinalToneMappingCalibrationOut,
  getSharedHeightFogUniforms,
  patchHeightFogIntoShader,
  resolveFinalToneMappingCalibration,
  updateSharedHeightFogUniforms,
  type AtmosphereRuntimeCalibrationRef,
} from '../utils/cinematicAtmosphereAndStormEngine';
import {
  TREE_SPECIES_PROFILES,
  acquireAlphaCutFoliageDataTexture,
  createTreeArchetypeGeometrySet,
  releaseAlphaCutFoliageDataTexture,
  resolveTreeLodLevel,
  resolveTreeSpeciesForPlacement,
  type TreeArchetypeGeometrySet,
} from '../utils/proceduralTreeArchetypeEngine';
import {
  STYLIZED_FOLIAGE_ALPHA_TEST,
  displaceMountainConeVerticesInPlace,
  generateStylizedWildflowerPlacements,
  resolveFoliageTextureSize,
} from '../utils/stylizedNatureEngine';
import {
  applyLivingWindShaderToMaterial,
  createLivingWindController,
  disposeLivingWindMaterial,
  resolveWindStrengthFromSensory,
  shouldEnableLivingWindShader,
  type LivingWindController,
} from '../utils/livingWindShader';
import {
  createTramplePointBuffer,
  resolveLivingPhysicsQualityConfig,
  writeTramplePointInPlace,
  type TramplePointBuffer,
} from '../utils/livingPhysicsAndIkEngine';
import {
  CLOUD_SHADOW_GLSL_UNIFORMS,
  buildCloudShadowFragmentGlsl,
  computeGodRaysExposure,
  createCloudShadowController,
  createMeadowResourceBundle,
  generateMeadowAndWildflowerTransforms,
  type CloudShadowController,
  type GodRaysRuntimeRef,
} from '../utils/stylizedMeadowAndCloudShadowEngine';
import {
  createCinematicFlightState,
  createTexelSnapScratch,
  resolveCameraDampingConfig,
  resolveShadowFrustumConfig,
  startCinematicFlightInPlace,
  stepCinematicFlightInPlace,
  updateTexelSnappedShadowFrustumInPlace,
  type CinematicFlightState,
} from '../utils/cinematicCameraAndCsmEngine';
import { getPlanetStageVisualProfile } from '../utils/planetEvolutionEngine';
import {
  createInstancedCullingLayer,
  type FrustumCullingOptions,
  type InstancedCullingLayerHandle,
  type ShadowLodConfig,
} from '../utils/instancedCullingAndLodEngine';
import {
  computeTexelSnappedShadowCenter,
  resolveShadowQualityConfig,
  type TexelSnappedCenterOut,
} from '../utils/shadowAndContactAoEngine';
import {
  ContactAoAndDecalsLayer3D,
  type ContactAoAnchorInput,
  type ContactAoRaidPoint,
} from './ContactAoAndDecalsLayer3D';

const _TREE_CULL_OPTS: FrustumCullingOptions = {
  updateIntervalFrames: 2,
  cameraMoveEpsilon: 2.0,
  cameraRotEpsilon: 0.0004,
  frustumPadding: 30,
};
const _MEADOW_CULL_OPTS: FrustumCullingOptions = {
  updateIntervalFrames: 3,
  cameraMoveEpsilon: 2.5,
  cameraRotEpsilon: 0.0006,
  frustumPadding: 18,
};
const _TREE_SHADOW_LOD_HIGH: ShadowLodConfig = {
  baseCastShadow: true,
  maxShadowDistance: 520,
  hysteresis: 48,
};
const _TREE_SHADOW_LOD_OFF: ShadowLodConfig = {
  baseCastShadow: false,
  maxShadowDistance: 0,
  hysteresis: 0,
};

const LazyPlanetPostProcessing = React.lazy(() => import('./PlanetPostProcessing'));
import {
  CITIZEN_ROLE_LABELS_FA,
  SPOTLIGHT_CITIZEN_ROLES,
  computeCitizenAnimationPose,
  createCitizenRoutineState,
  dampAngle,
  formatCitizenRoutineStatusFa,
  getLivingWorldAgentCaps,
  stepCitizenRoutineInPlace,
  type CitizenRoutineAgentState,
  type CitizenRoutineAnchors,
  type CitizenRoutineRole,
  type CitizenRoutineState,
} from '../utils/livingWorldRoutines';
import type { DaoLawDefinition } from '../utils/threeThousandDaosEngine';
import {
  buildDaoManifestationGroup,
  disposeDaoManifestationGroup,
  updateDaoManifestationGroup,
} from '../utils/daoManifestation3DBuilder';
import {
  computeDaoAtmosphereProfile,
  evaluateAtmosphericPulseOffset,
} from '../utils/daoAtmospherePhysicsEngine';
import { computeVisualEvolution3DProfile } from '../utils/visualEvolution3DEngine';
import {
  buildVisualEvolutionGroup,
  disposeVisualEvolutionGroup,
  updateVisualEvolutionGroup,
} from '../utils/visualEvolution3DBuilder';
import {
  computeRivalCityLivingProfile,
  disposeClonedKitInstance,
  loadCityModelKitAsset,
  type CityArchStyle,
  type CityModelBuildingKey,
} from '../utils/cityModelKitLoader';
import {
  buildRivalCityLayoutPlan,
  computeRivalCityGrowthState,
  evaluateRivalCityLodInPlace,
  type RivalCityLodResult,
  type RivalCityStructureSlot,
  type RivalCityTierLevel,
} from '../utils/rivalCityGrowthEngine';
import {
  computeAvatarDomainProfile,
  resolveDaoFusionProfile,
} from '../utils/daoDomainFusionEngine';
import {
  buildDomainAndFusion3DGroup,
  disposeDomainAndFusion3DGroup,
  updateDomainAndFusion3DGroup,
} from '../utils/daoDomainFusion3DBuilder';
import { computeDaoEcosystemReactionProfile } from '../utils/daoEcosystemReactionEngine';
import {
  buildDaoEcosystemReactionGroup,
  disposeDaoEcosystemReactionGroup,
  updateDaoEcosystemReactionGroup,
} from '../utils/daoEcosystemReaction3DBuilder';
import {
  computeDao3DLodDirective,
  updateSmoothedFrameDelta,
  type Dao3DLodDirective,
  type LodEvaluationInput,
} from '../utils/daoLodPerformanceEngine';
import {
  formatEmptyPlotPrompt,
  formatTrainSoldierLabel,
  getHudText,
} from '../utils/hudLocalizationEngine';
import {
  formatLocalizedNumber,
  getLanguageDirection,
  pickLocalizedText,
  type AppLanguage,
} from '../utils/i18nEngine';
import {
  computeCityLodMap,
  type CityLodTier,
  type CitySpatialNode,
} from '../utils/worldChunkLodManager';
import { getMobileGraphicsBudget } from '../utils/mobilePerformanceManager';
import { computeLivingCityProfile } from '../utils/livingCityDynamicsEngine';
import {
  buildLivingCityDynamicsGroup,
  disposeLivingCityDynamicsGroup,
  updateLivingCityDynamicsGroup,
} from '../utils/livingCityDynamics3DBuilder';
import {
  computeCaravanArcPosition,
  resolveCitySchoolTemple,
  resolveDiplomaticBorderDirective,
  type DiplomaticRelationState,
} from '../utils/worldDiplomacyVisualEngine';
import {
  computeRoleBobOffset,
  resolveRaceSilhouetteSpec,
  type RaceSilhouetteSpec,
} from '../utils/raceSilhouetteVisualEngine';
import {
  blendHexColors,
  createAtmosphereLightingScratch,
  evaluateAtmosphereLightingInPlace,
  evaluateNightSunsetSnowAtmosphere,
  resolveArchitecturalStylePalette,
  type ArchitecturalStylePalette,
} from '../utils/architecturalStyleAtmosphereEngine';
import {
  NightWindowAndAtmosphereLayer3D,
  type NightWindowAnchor,
} from './NightWindowAndAtmosphereLayer3D';
import {
  getThermalProfile,
  isThermalPresetId,
  type ThermalPresetId,
  type ThermalProfileConfig,
} from '../utils/thermalPerformanceEngine';
import {
  createFramePacerState,
  markFramePacerInteraction,
  shouldRenderFrameInPlace,
  type FramePacerState,
} from '../utils/framePacerEngine';
import { startVisibilityAwareAnimationLoop } from '../utils/visibilityAwareAnimationLoop';
import {
  THERMAL_PROFILE_CHANGE_EVENT,
  applyThermalProfileToRenderer,
  resolveInitialThermalProfile,
} from '../utils/planetThermalRuntimeBridge';
import {
  WATER_MILL_BUILDING_DEFINITION,
  computeWaterMillOutput,
  evaluateCityWaterBalance,
} from '../utils/waterMillEconomyEngine';
import {
  BUILD_PLOT_CATALOG,
  formatWaterMillSupplyBonusFa,
} from '../utils/waterMillVisualConfig';
import { ProceduralWaterMillMesh } from './ProceduralWaterMillMesh';
import {
  Planet3DTerraformingLayer,
  type PlanetBrushHoverState,
  type PlanetTerraformingInteractionMode,
} from './Planet3DTerraformingLayer';
import { Planet3DTerraformingHud } from './Planet3DTerraformingHud';
import {
  applyPlanetSurfaceSculptAtUv,
  applyTerraformingMetricsToBiomeState,
  areLiveTerraformingClimateMetricsEqual,
  captureGeometryBaselineSnapshot,
  clampPlanetBrushRadius,
  computeBuildingFoundationElevation,
  computeLiveTerraformingClimateMetrics,
  createPlanetSurfaceTerraformingArenaConfig,
  createPlanetTerraformingRuntime,
  DEFAULT_PLANET_TERRAFORMING_BRUSH_RADIUS,
  disposePlanetTerraformingRuntime,
  samplePlanetTerrainHeightOffset,
  serializePlanetTerraformingRuntime,
  setPlanetTerraformingDayNightStageInPlace,
  setPlanetTerraformingSnowyNightInPlace,
  sphericalNormalToGridUvInPlace,
  syncPlanetTerraformingRuntimeFromSave,
  worldXZToArenaUvInPlace,
  type GeometryBaselineSnapshot,
  type LiveTerraformingClimateMetrics,
  type PlanetTerraformingRuntime,
  type UvCoord2D,
} from '../utils/planetTerraformingProjectionEngine';
import {
  advanceDayNightStageId,
  type SculptToolId,
} from '../utils/terraformingMinimalToolbarEngine';
import {
  setDayNightAutoCycle,
  type DayNightStageId,
} from '../utils/livingDayNightPaletteEngine';
import {
  savePersistedTerraformingState,
  type LivingTerraformingSaveData,
} from '../utils/livingTerraformingSaveEngine';
import {
  disposeTerraformingTactileAudioEngine,
  ensureTerraformingAudioBusContext,
  playTerraformingTactileSfx,
} from '../utils/terraformingTactileAudioEngine';
import {
  applyBiomeSculptTool,
  BIOME_SCULPT_TOOLS,
  createBiomeSculptFieldState,
  disposeBiomeSculptFieldState,
  mapBiomeToolToLegacySculptTool,
  resolveBiomeClimateLabelFa,
  syncBiomeStrokeToTakvinAiZeroAlloc,
  undoLastBiomeSculpt,
  type BiomeBrushSizeId,
  type BiomeSculptFieldState,
  type BiomeSculptHazardBatchCell,
  type BiomeSculptToolId,
} from '../utils/terraformingBiomeSculptEngine';
import {
  createFluidHazardHeightfieldState,
  resetFluidHazardHeightfieldStateInPlace,
  type FluidHazardHeightfieldState,
} from '../utils/fluidHazardHeightfieldEngine';

// Zero-allocation scratch helpers for direct raycast sculpting on Planet3D surfaces
const _sculptInvMat4 = new THREE.Matrix4();
const _sculptLocalPoint = new THREE.Vector3();
const _sculptWorldNormal = new THREE.Vector3();
const _sculptUvScratch: UvCoord2D = { u: 0.5, v: 0.5 };

export interface CosmicMissionReward {
  missionId: string;
  missionTitle: string;
  energyCost: number;
  goldReward: number;
  diamondReward: number;
  wisdomReward: number;
  xpReward: number;
}

interface CosmicBlackHoleMissionSpec {
  id: string;
  title: string;
  subtitle: string;
  riskLabel: string;
  energyCost: number;
  minLevel: number;
  minPower: number;
  goldReward: number;
  diamondReward: number;
  wisdomReward: number;
  xpReward: number;
  cooldownSec: number;
  accentClass: string;
}

const COSMIC_BLACK_HOLE_MISSIONS: readonly CosmicBlackHoleMissionSpec[] = [
  {
    id: 'bh_horizon_scan',
    title: 'اسکن افق رویداد',
    subtitle: 'ارسال امواج تلسکوپی به لبه افق رویداد برای ثبت داده‌های گرانشی و نقشه‌برداری کوانتومی.',
    riskLabel: 'کم‌خطر',
    energyCost: 15,
    minLevel: 1,
    minPower: 0,
    goldReward: 85,
    diamondReward: 2,
    wisdomReward: 14,
    xpReward: 40,
    cooldownSec: 25,
    accentClass: 'border-sky-400/45 bg-sky-950/35 text-sky-200',
  },
  {
    id: 'bh_hawking_harvest',
    title: 'برداشت تابش هاوکینگ',
    subtitle: 'استقرار کلکتورهای پلاسما در لبه بیرونی حلقه برافزایشی برای جمع‌آوری انرژی و ذرات کمیاب.',
    riskLabel: 'متوسط',
    energyCost: 30,
    minLevel: 2,
    minPower: 45,
    goldReward: 165,
    diamondReward: 5,
    wisdomReward: 26,
    xpReward: 75,
    cooldownSec: 40,
    accentClass: 'border-amber-400/45 bg-amber-950/35 text-amber-200',
  },
  {
    id: 'bh_accretion_probe',
    title: 'کاوشگر دیسک برافزایشی',
    subtitle: 'اعزام ناوچه سپردار به دل گرداب نارنجی-بنفش برای استخراج کریستال‌های فشرده کیهانی.',
    riskLabel: 'پرخطر',
    energyCost: 50,
    minLevel: 3,
    minPower: 110,
    goldReward: 290,
    diamondReward: 10,
    wisdomReward: 44,
    xpReward: 120,
    cooldownSec: 60,
    accentClass: 'border-orange-400/50 bg-orange-950/35 text-orange-200',
  },
  {
    id: 'bh_singularity_dive',
    title: 'عبور از کرم‌چاله تکینگی',
    subtitle: 'مأموریت افسانه‌ای ورود به حلقه فوتونی با هدایت قهرمانان برای دستیابی به دانش باستانی کهکشان.',
    riskLabel: 'افسانه‌ای',
    energyCost: 75,
    minLevel: 5,
    minPower: 220,
    goldReward: 480,
    diamondReward: 18,
    wisdomReward: 78,
    xpReward: 200,
    cooldownSec: 90,
    accentClass: 'border-purple-400/55 bg-purple-950/40 text-purple-200',
  },
] as const;

export interface Planet3DProps {
  saveId?: string;
  planetId?: string;
  seedSkin: SeedSkin;
  population: number;
  heroes: Hero[];
  race?: string;
  planetRaceId?: string;
  playerLevel?: number;
  gameYear?: number;
  planetName?: string;
  energy?: number;
  wisdom?: number;
  knowledgeLevel?: number;
  gold?: number;
  diamonds?: number;
  armyPower?: number;
  populationCap?: number;
  populationRate?: number;
  villageSoldiers?: number;
  houseUpgradeLevel?: number;
  builtPlots?: VillagePlotState[];
  nativeCityStatuses?: Record<string, NativeCityRelationStatus>;
  nativeRaceSoldiers?: Record<string, number>;
  clearedDungeons?: string[];
  dungeonProgress?: Record<string, number>;
  unlockedHellLayer?: number;
  currentHellLayer?: number;
  clearedHellLayers?: number[];
  tamedBeasts?: TamedBeastItem[];
  onSignCityTreaty?: (city: NativeCitySpec) => boolean;
  onAttackNativeCity?: (city: NativeCitySpec) => void;
  onClearDungeonFloor?: (
    dungeon: DungeonSpec,
    floorNumber: number,
    deployment: DungeonDeploymentConfig,
  ) => DungeonFloorClearOutcome;
  onEnterDungeon?: (dungeon: DungeonSpec, deployment?: DungeonDeploymentConfig) => void;
  onDungeonMonsterRaidHit?: (
    dungeonName: string,
    monsterName: string,
    targetLabel: string,
  ) => void;
  onDestroyRaidMonsters?: (
    defeatedCount: number,
    totalMonsterPower: number,
    dungeonNames: string[],
  ) => { ok: boolean; goldReward: number; xpReward: number; message?: string };
  onChallengeHellLayer?: (layer: HellLayerSpec) => void;
  onSelectHellLayer?: (layerNumber: number) => void;
  onTameBeast?: (
    target: TameableBeastTarget,
    heroId: string,
  ) => { ok: boolean; error?: string };
  onTrainSoldier?: () => boolean | void;
  onTrainSoldiersBatch?: (
    requestedCount: BarracksTrainRequest,
  ) => { ok: boolean; trainedCount?: number; messageFa?: string; errorFa?: string };
  onTrainNativeSoldier?: (city: NativeCitySpec) => { ok: boolean; error?: string };
  onRecruitNativeHero?: (city: NativeCitySpec) => { ok: boolean; error?: string };
  onUpgradeHouse?: () => boolean | void;
  onInspectCityBuilding?: (buildingId: string) => void;
  citizenLevels?: Record<string, number>;
  onUpgradeCitizen?: (
    agentId: string,
    name: string,
    kind: 'citizen' | 'soldier',
    currentLevel: number,
  ) => { ok: boolean; newLevel?: number; message?: string; error?: string };
  onBiomeAiSnapshot?: (snapshot: PlanetaryBiomeAiState) => void;
  onBuildPlotBuilding?: (
    plotId: string,
    kind: VillageBuildingKind,
  ) => { ok: boolean; error?: string };
  graphicsQuality?: GraphicsQuality;
  planetStage?: number;
  hellToggleNonce?: number;
  recentCardHistory?: RecentCardChoice[];
  activeDaoManifestations?: DaoLawDefinition[];
  heroAvatarDaoLaw?: DaoLawDefinition | null;
  totalAvatarsManifested?: number;
  worldViewportMode?: 'city' | 'planet';
  onWorldViewportModeChange?: (mode: 'city' | 'planet') => void;
  onHellModeActiveChange?: (isActive: boolean) => void;
  onBiomeStateChange?: (biomeState: Planet3DBiomeState) => void;
  onTimeOfDayChange?: (timeOfDay: number, nightIntensity: number) => void;
  onCompleteCosmicMission?: (
    reward: CosmicMissionReward,
  ) => { ok: boolean; error?: string } | void;
  onHireMercenary?: (
    squad: MercenarySquadInfo,
  ) => { ok: boolean; error?: string; message?: string };
  onWorldNotification?: (notice: { text: string; tone: 'danger' | 'victory' }) => void;
  language?: AppLanguage;
  season?: GameSeasonId;
  moralePct?: number;
  activeDecreeId?: CityPolicyDecreeId;
  happiness?: number;
  taxRate?: number;
  martialLawActive?: boolean;
  festivalActive?: boolean;
  securityLevel?: number;
  guardPatrolCount?: number;
  watchtowerCount?: number;
  activeGangCount?: number;
  diplomacySnapshot?: WorldDiplomacySnapshot;
  focusTargetRequest?: {
    targetPos: readonly [number, number, number];
    zoomDistance?: number;
    nonce: number;
  } | null;
  onIranShahrMonumentPlacementsReady?: (
    placements: Partial<Record<string, { x: number; y: number; z: number }>>,
  ) => void;
  thermalPresetId?: ThermalPresetId;
  isModalOverlayOpen?: boolean;
  isBuildPlacementMode?: boolean;
  onBuildPlacementModeChange?: (active: boolean) => void;
  onPlacementFeedback?: (feedback: {
    messageFa: string;
    tone: 'info' | 'success' | 'warning';
    haptic: 'tap' | 'confirm' | 'warning';
  }) => void;
  showInspectorCard?: boolean;
  onActiveInspectorChange?: (hasActiveInspector: boolean) => void;
  /** Optional external request (e.g. from water-crisis alert CTA or quest strip) to open an available build plot modal and highlight a target building kind or initial tab. */
  openBuildPlotRequest?: {
    readonly nonce: number;
    readonly highlightKind?: VillageBuildingKind | null;
    readonly initialTab?: 'plots' | 'workplaces';
  } | null;
  /** Optional external request (e.g. from DungeonPrepModal or dungeon casualty screen) to open Barracks modal directly. */
  openBarracksRequest?: { readonly nonce: number } | null;
  /** سطح فعلی خانه اصلی / تالار شهر */
  townHallLevel?: number;
  /** کلید کارگاه‌های شغلی ساخته‌شده توسط بازیکن */
  builtProfessionWorkplaces?: readonly string[];
  /** ساخت کارگاه شغلی / صنف از داخل مودال ساخت‌وساز یکپارچه */
  onBuildProfessionWorkplace?: (buildingKey: string) => { ok: boolean; error?: string };
  /** کلیک روی خانه اصلی مرکزی در نمای سه‌بعدی شهر */
  onSelectTownHall?: () => void;
  /** کلیک مستقیم روی یکی از ۱۱ کارگاه شغلی ساخته‌شده در صحنه سه‌بعدی */
  onSelectWorkplace?: (buildingKey: string) => void;
  /** ورود به محیط داخلی سه‌بعدی هر بنای پایه شهر یا کارگاه */
  onEnterBuildingInterior?: (target: {
    workshopId: string;
    buildingKind: string;
    workshopLevel: number;
    titleFa?: string;
  }) => void;
  /** وضعیت جمع‌شدگی رادار نقشه جهان (به‌طور پیش‌فرض در موبایل جمع‌شده) */
  isMinimapCollapsed?: boolean;
  /** تغییر حالت جمع/باز رادار نقشه جهان */
  onToggleMinimapCollapsed?: () => void;
  /** همگام‌سازی تغییر وضعیت جمع‌شدگی رادار با چیدمان HUD */
  onMinimapCollapsedChange?: (collapsed: boolean) => void;
  /** فعال‌سازی حالت مهندسی اقلیم (ترافرمینگ زنده) مستقیم روی خود سیاره Planet3D */
  isTerraformingActive?: boolean;
  /** داده ذخیره‌شده ترافرمینگ زنده سیاره (schemaVersion: 2) */
  terraformingSaveData?: LivingTerraformingSaveData | null;
  /** ذخیره تغییرات زنده ترافرمینگ در ذخیره اصلی بازی */
  onSaveTerraforming?: (data: LivingTerraformingSaveData) => void;
  /** خروج از حالت مهندسی اقلیم و بازگشت به بازی اصلی بدون unmount شدن Planet3D */
  onExitTerraforming?: () => void;
  /** کاهش خودکار کیفیت و پروفایل حرارتی هنگام وقوع WebGL Context Lost */
  onRequestGraphicsDowngrade?: (
    nextQuality: GraphicsQuality,
    nextThermalPreset: ThermalPresetId,
    messageFa: string,
  ) => void;
  /** مخفی‌سازی نوار دکمه‌های شناور روز/شگفتی‌ها/دهکده در بالا-راست بوم سه‌بعدی */
  hideFloatingTopControls?: boolean;
  /** مخفی‌سازی چیپ کوچک نقشه جهان داخل بوم سه‌بعدی (وقتی دکمه نقشه جهان در HUD بالایی است) */
  hideMinimapChip?: boolean;
  /** شمارنده بازکردن نقشه کامل جهان از دکمه HUD بالایی */
  openFullMapNonce?: number;
  /** سیگنال حسی اقلیم/نسیان (رف بدون بازرندر برای هموارسازی در useFrame) */
  sensorySignalRef?: React.MutableRefObject<SensoryFeedbackSignal | null>;
  /** سیگنال حسی اختیاری به‌صورت prop (در صورت نبود sensorySignalRef) */
  sensorySignal?: SensoryFeedbackSignal | null;
  /** ارسال دسته‌ای تغییرات اقلیم و خطر (ماگما/شیب/رطوبت) به موتور ۳۳ اقلیم TakvinGenesisAI */
  onTerraformingHazardBatch?: (cells: ReadonlyArray<BiomeSculptHazardBatchCell>) => void;
}

export const WORLD_SCALE = 10;
export const WORLD_SIZE = 2400;
const WORLD_HORIZON_SKIRT_SIZE = WORLD_SIZE * 5.5;
const WORLD_PAN_LIMIT = 960;
export const WATER_LEVEL = -8.5;
export const OCEAN_DEPTH_MULTIPLIER = 10;
export const SNOW_LINE_HEIGHT = 64;

const PLAYER_VILLAGE_BASE_X = 0;
const PLAYER_VILLAGE_BASE_Z = 600;
const HOME_CITY_CAMERA_OFFSET = { x: 96, y: 112, z: 108 } as const;
const HOME_CITY_ENTRY_OFFSET = { x: 158, y: 184, z: 172 } as const;
const WORLD_BASE_MAX_DISTANCE = 1650;
const CITY_TO_PLANET_ZOOM_THRESHOLD = 780;
const PLANET_TO_CITY_ZOOM_THRESHOLD = 620;
const ORBITAL_PLANET_CENTER_Y = 340;
const ORBITAL_PLANET_CAMERA_OFFSET = { x: 540, y: 380, z: 720 } as const;

const VILLAGE_RADIUS = 8.4;
const CENTER_PLAZA_RADIUS = 2.75;
const MAX_VILLAGE_CITIZENS = 18;
const MAX_VISIBLE_SOLDIERS = 12;
const CITIZEN_WALK_MIN_R = 3.15;
const CITIZEN_WALK_MAX_R = VILLAGE_RADIUS - 0.65;
const BARRACKS_ENERGY_COST = BARRACKS_SOLDIER_ENERGY_COST;

const DAY_NIGHT_CYCLE_SECONDS = 120;
const HOURS_PER_SECOND = 24 / DAY_NIGHT_CYCLE_SECONDS;
const INITIAL_TIME_OF_DAY = 9.5;
const LIGHT_ORBIT_RADIUS = 440;
const SKY_CELESTIAL_RADIUS = 1320;
const DAO_MANIFESTATION_PLANET_RADIUS = 420;

// چرخه طولانی نوار خطر دانجن‌ها: هر ۱۲ تا ۱۵ دقیقه واقعی (۷۲۰ تا ۹۰۰ ثانیه)
const DUNGEON_THREAT_DURATIONS_SEC = [720, 780, 840, 900] as const;
const DUNGEON_INITIAL_THREAT_PERCENTS = [8, 5, 3, 1] as const;

type DayNightPhase = 'dawn' | 'day' | 'sunset' | 'night';

interface DayNightHudState {
  isDay: boolean;
  phase: DayNightPhase;
  nightIntensity: number;
  timeOfDay: number;
}

const _sunTargetOffset = new THREE.Vector3();
const _tempObj = new THREE.Object3D();
const _tempColor = new THREE.Color();
const _followDesiredTarget = new THREE.Vector3();
const _followDesiredCam = new THREE.Vector3();
const _followPrevTarget = new THREE.Vector3();
const _followDelta = new THREE.Vector3();

const _skyScratch = new THREE.Color();
const _sunColorScratch = new THREE.Color();
const _hemiSkyScratch = new THREE.Color();
const _hemiGroundScratch = new THREE.Color();
const _fillColorScratch = new THREE.Color();
const _daoAmbientScratch = new THREE.Color();
const _phase12AtmoScratch = createAtmosphereLightingScratch();
const _phase12SkyColor = new THREE.Color();
const _phase12SunColor = new THREE.Color();
const _phase12AmbientColor = new THREE.Color();
const _sensoryTintColorScratch = new THREE.Color();
const _sensoryBridgeOptionsScratch: SensoryBridgeOptions = {
  dtSeconds: 1 / 60,
  lerpRate: 2.6,
  prefersReducedMotion: false,
  thermalTier: 'warm',
  isModalOverlayOpen: false,
  effectiveMainHouseLevel: 2,
  isOrbitalSpace: false,
  isHellMode: false,
  isUnderwater: false,
};
const _dynamicWeatherInputScratch: DynamicWeatherStepInput = {
  dtSeconds: 1 / 60,
  climateCode: null,
  dominantClimateId: 7,
  nightIntensity: 0,
  windGain: 0,
  precipIntensity: 0,
  precipType: 'none',
  tensionLevel: 0,
  mainHouseLevel: 2,
  graphicsQuality: 'medium',
  isAutoLite: false,
  prefersReducedMotion: false,
  isModalOverlayOpen: false,
  isHellModeActive: false,
  isUnderwater: false,
  isOrbitalSpace: false,
};
const _lightningSkyTint = new THREE.Color('#dbeafe');
const _daoLodInput: LodEvaluationInput = {
  cameraDistance: DAO_MANIFESTATION_PLANET_RADIUS * 2,
  planetRadius: DAO_MANIFESTATION_PLANET_RADIUS,
  smoothedDeltaSeconds: 1 / 60,
  maxPilgrimInstances: 0,
  maxSwarmInstances: 0,
  isMobileViewport: false,
};
const _daoLodDirective: Dao3DLodDirective = {
  distanceBand: 'near',
  qualityTier: 'high',
  showManifestations: true,
  showAvatarAndDomain: true,
  showEcosystemAndPilgrims: true,
  showFusionArcs: true,
  activePilgrimCount: 0,
  activeSwarmCount: 0,
  animationStride: 1,
  estimatedDrawCallBudget: 11,
};

const _dawnDuskSkyColor = new THREE.Color('#ea580c').lerp(new THREE.Color('#f59e0b'), 0.42);
const _nightSkyColor = new THREE.Color('#090d16');
const _noonSunColor = new THREE.Color('#ffe4b5');
const _horizonSunColor = new THREE.Color('#f59e0b');
const _moonLightColor = new THREE.Color('#93c5fd');
const _dayHemiSkyColor = new THREE.Color('#9ad0ff');
const _duskHemiSkyColor = new THREE.Color('#fdba74');
const _nightHemiSkyColor = new THREE.Color('#3b4c7a');
const _dayHemiGroundColor = new THREE.Color('#5d4d3a');
const _nightHemiGroundColor = new THREE.Color('#090d16');
const _dayFillColor = new THREE.Color('#9ad0ff');
const _duskFillColor = new THREE.Color('#c084fc');
const _nightFillColor = new THREE.Color('#1e293b');
const _sunDiscNoonColor = new THREE.Color('#fef08a');
const _sunDiscHorizonColor = new THREE.Color('#fb923c');
const _warmHorizonFogColor = new THREE.Color('#e6d2b5');
const _fogColorScratch = new THREE.Color();
const _hellSkyColor = new THREE.Color();
const _hellFogColor = new THREE.Color();
const _hellLightColor = new THREE.Color();
const _underwaterFogColor = new THREE.Color('#04243a');
const _waterFogBoundsScratch: AtmosphericFogBounds = { near: 420, far: 1680 };
const _waterSunColorScratch = new THREE.Color('#ffe4b5');
const _waterDeepScratch = new THREE.Color('#0c3354');
const _waterShallowScratch = new THREE.Color('#22cbd4');
const _waterSkyReflectScratch = new THREE.Color('#86d6f7');
const _texelSnapScratch = createTexelSnapScratch();
const _shadowCenterSnapScratch: TexelSnappedCenterOut = { x: 0, z: 0, texelSize: 0 };
const _finalTmCalibScratch = createFinalToneMappingCalibrationOut();

interface WaterAtmosphereRuntimeRef {
  nightIntensity: number;
  twilightPeak: number;
  sunDirX: number;
  sunDirY: number;
  sunDirZ: number;
  sunColor: THREE.Color;
  fogNear: number;
  fogFar: number;
  fogColor: THREE.Color;
  windGain: number;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

const VOLCANO_POS_X = 580;
const VOLCANO_POS_Z = -80;

export type BiomeTheme = 'arctic' | 'volcanic' | 'desert' | 'oceanic' | 'balanced';

export interface Planet3DBiomeState {
  theme: BiomeTheme;
  themeLabelFa: string;
  forestCoveragePercent: number;
  oceanLevelPercent: number;
  oceanCoveragePercent: number;
  oceanElevation: number;
  oceanColor: string;
  isLavaOcean: boolean;
  hasVolcano: boolean;
  volcanoActivityPercent: number;
  volcanoStatusLabel: string;
  volcanoTone: 'dormant' | 'moderate' | 'active' | 'extreme';
  isHellModeActive: boolean;
  hellLayerNumber: number | null;
  terraformingClimate?: LiveTerraformingClimateMetrics;
}

const EMPTY_BUILT_PLOTS: VillagePlotState[] = [];
const EMPTY_NATIVE_CITY_STATUSES: Record<string, NativeCityRelationStatus> = {};
const EMPTY_NATIVE_RACE_SOLDIERS: Record<string, number> = {};
const EMPTY_STRING_LIST: string[] = [];
const EMPTY_NUMBER_LIST: number[] = [];
const EMPTY_DUNGEON_PROGRESS: Record<string, number> = {};
const EMPTY_TAMED_BEASTS: TamedBeastItem[] = [];
const EMPTY_CARD_HISTORY: RecentCardChoice[] = [];
const EMPTY_DAO_MANIFESTATIONS: DaoLawDefinition[] = [];
const WAREHOUSE_LOCAL_POS_TUPLE: [number, number, number] = [78, 0, 68];

function areCollisionCirclesEqual(
  prev: CollisionCircle[],
  next: CollisionCircle[],
): boolean {
  if (prev === next) return true;
  if (prev.length !== next.length) return false;
  for (let i = 0; i < prev.length; i += 1) {
    const a = prev[i];
    const b = next[i];
    if (a.id !== b.id || a.x !== b.x || a.z !== b.z || a.radius !== b.radius) {
      return false;
    }
  }
  return true;
}

function areCityPlacementsEqual(
  prev: WorldCityPlacement[],
  next: WorldCityPlacement[],
): boolean {
  if (prev === next) return true;
  if (prev.length !== next.length) return false;
  for (let i = 0; i < prev.length; i += 1) {
    const a = prev[i];
    const b = next[i];
    if (
      a.id !== b.id ||
      a.x !== b.x ||
      a.y !== b.y ||
      a.z !== b.z ||
      a.isPlayerCity !== b.isPlayerCity ||
      a.guardPower !== b.guardPower
    ) {
      return false;
    }
  }
  return true;
}

function areUnderwaterHubsEqual(
  prev: ReadonlyArray<UnderwaterHubPlacement>,
  next: ReadonlyArray<UnderwaterHubPlacement>,
): boolean {
  if (prev === next) return true;
  if (prev.length !== next.length) return false;
  for (let i = 0; i < prev.length; i += 1) {
    const a = prev[i];
    const b = next[i];
    if (a.id !== b.id || a.x !== b.x || a.y !== b.y || a.z !== b.z) {
      return false;
    }
  }
  return true;
}

function areDungeonPlacementsEqual(
  prev: WorldDungeonPlacement[],
  next: WorldDungeonPlacement[],
): boolean {
  if (prev === next) return true;
  if (prev.length !== next.length) return false;
  for (let i = 0; i < prev.length; i += 1) {
    const a = prev[i];
    const b = next[i];
    if (a.dungeon.id !== b.dungeon.id || a.x !== b.x || a.y !== b.y || a.z !== b.z) {
      return false;
    }
  }
  return true;
}

function arePlanetBiomeStatesEqual(
  prev: Planet3DBiomeState | null,
  next: Planet3DBiomeState,
): boolean {
  if (prev === next) return true;
  if (!prev) return false;
  return (
    prev.theme === next.theme &&
    prev.themeLabelFa === next.themeLabelFa &&
    prev.forestCoveragePercent === next.forestCoveragePercent &&
    prev.oceanLevelPercent === next.oceanLevelPercent &&
    prev.oceanCoveragePercent === next.oceanCoveragePercent &&
    prev.oceanElevation === next.oceanElevation &&
    prev.oceanColor === next.oceanColor &&
    prev.isLavaOcean === next.isLavaOcean &&
    prev.hasVolcano === next.hasVolcano &&
    prev.volcanoActivityPercent === next.volcanoActivityPercent &&
    prev.volcanoStatusLabel === next.volcanoStatusLabel &&
    prev.volcanoTone === next.volcanoTone &&
    prev.isHellModeActive === next.isHellModeActive &&
    prev.hellLayerNumber === next.hellLayerNumber &&
    areLiveTerraformingClimateMetricsEqual(prev.terraformingClimate, next.terraformingClimate)
  );
}

export interface BiomeProfile {
  theme: BiomeTheme;
  oceanLevel: number;
  oceanColor: string;
  oceanDepthBoost: number;
  arcticThresholdZ: number;
  arcticStrength: number;
  desertBias: number;
  forestBias: number;
  volcanicBias: number;
  hasVolcano: boolean;
  isVolcanicShowcase: boolean;
  iceTitanCount: number;
}

interface AlpinePeakSpec {
  id: string;
  x: number;
  z: number;
  radius: number;
  peakHeight: number;
  ridgeFreq: number;
}

/**
 * رشته‌کوه‌های مرتفع سیاره با قله‌های برفی (Snow Caps) که سرچشمه رودخانه‌ها هستند
 */
const ALPINE_PEAKS: readonly AlpinePeakSpec[] = [
  { id: 'north_glacial', x: -245, z: -475, radius: 220, peakHeight: 136, ridgeFreq: 0.017 },
  { id: 'ne_summit', x: 345, z: -420, radius: 215, peakHeight: 130, ridgeFreq: 0.019 },
  { id: 'west_alpine', x: -640, z: 45, radius: 195, peakHeight: 116, ridgeFreq: 0.018 },
  { id: 'east_ridge', x: 470, z: 205, radius: 185, peakHeight: 108, ridgeFreq: 0.02 },
];

/**
 * حوضچه‌های اصلی دریا و اقیانوس و دریاچه‌های داخلی تغذیه‌شده از رودخانه‌ها
 */
const OCEAN_BASINS: ReadonlyArray<{ x: number; z: number; radius: number; depth: number }> = [
  { x: 545, z: 585, radius: 315, depth: 36 },
  { x: -630, z: -260, radius: 315, depth: 38 },
  { x: -685, z: 585, radius: 275, depth: 34 },
  { x: 750, z: -520, radius: 265, depth: 32 },
];

const INLAND_LAKES: ReadonlyArray<{ x: number; z: number; radius: number; depth: number }> = [
  { x: 245, z: -65, radius: 94, depth: 20 },
  { x: -375, z: 225, radius: 86, depth: 19 },
];

interface RiverSpec {
  id: string;
  startWidth: number;
  endWidth: number;
  controlPoints: ReadonlyArray<[number, number]>;
}

/**
 * مسیر رودخانه‌های طبیعی از دامنه کوه‌های برفی به سمت دریاچه‌های داخلی و دریای اصلی
 */
const RIVER_SPECS: readonly RiverSpec[] = [
  {
    id: 'nw_glacial_river',
    startWidth: 11,
    endWidth: 34,
    controlPoints: [
      [-292, -412],
      [-352, -352],
      [-430, -305],
      [-515, -278],
      [-595, -262],
    ],
  },
  {
    id: 'emerald_valley_river',
    startWidth: 12,
    endWidth: 38,
    controlPoints: [
      [325, -342],
      [292, -238],
      [252, -142],
      [245, -65],
      [258, 72],
      [308, 222],
      [388, 368],
      [475, 488],
      [535, 565],
    ],
  },
  {
    id: 'silver_highland_river',
    startWidth: 11,
    endWidth: 34,
    controlPoints: [
      [-555, 82],
      [-482, 138],
      [-418, 186],
      [-375, 225],
      [-425, 342],
      [-512, 448],
      [-602, 526],
      [-665, 575],
    ],
  },
  {
    id: 'eastern_cascade_river',
    startWidth: 10,
    endWidth: 30,
    controlPoints: [
      [496, 268],
      [518, 348],
      [528, 438],
      [538, 525],
      [545, 575],
    ],
  },
];

interface SampledRiverPoint {
  x: number;
  z: number;
  t: number;
  halfWidth: number;
}

interface SampledRiverData {
  id: string;
  points: SampledRiverPoint[];
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const SAMPLED_RIVERS: readonly SampledRiverData[] = RIVER_SPECS.map((spec) => {
  const curve = new THREE.CatmullRomCurve3(
    spec.controlPoints.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'catmullrom',
    0.5,
  );
  const steps = 36;
  const points: SampledRiverPoint[] = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const p = curve.getPoint(t);
    const halfWidth = (spec.startWidth + (spec.endWidth - spec.startWidth) * Math.pow(t, 0.85)) * 0.5;
    points.push({ x: p.x, z: p.z, t, halfWidth });
    if (p.x - halfWidth < minX) minX = p.x - halfWidth;
    if (p.x + halfWidth > maxX) maxX = p.x + halfWidth;
    if (p.z - halfWidth < minZ) minZ = p.z - halfWidth;
    if (p.z + halfWidth > maxZ) maxZ = p.z + halfWidth;
  }

  return {
    id: spec.id,
    points,
    minX: minX - 48,
    maxX: maxX + 48,
    minZ: minZ - 48,
    maxZ: maxZ + 48,
  };
});

interface RiverSampleResult {
  dist: number;
  halfWidth: number;
  t: number;
  inChannel: boolean;
  bankBlend: number;
}

function getRiverInfluenceAt(x: number, z: number): RiverSampleResult {
  let bestDist = Infinity;
  let bestHalfWidth = 10;
  let bestT = 0;

  for (let r = 0; r < SAMPLED_RIVERS.length; r += 1) {
    const river = SAMPLED_RIVERS[r];
    if (x < river.minX || x > river.maxX || z < river.minZ || z > river.maxZ) {
      continue;
    }
    const pts = river.points;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      const abx = b.x - a.x;
      const abz = b.z - a.z;
      const lenSq = abx * abx + abz * abz;
      const u = lenSq > 0.0001 ? Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / lenSq)) : 0;
      const px = a.x + abx * u;
      const pz = a.z + abz * u;
      const d = Math.hypot(x - px, z - pz);
      if (d < bestDist) {
        bestDist = d;
        bestHalfWidth = a.halfWidth + (b.halfWidth - a.halfWidth) * u;
        bestT = a.t + (b.t - a.t) * u;
      }
    }
  }

  const inChannel = bestDist < bestHalfWidth;
  const bankBlend =
    bestDist < bestHalfWidth * 2.4
      ? 1 - smoothstep(bestHalfWidth * 0.75, bestHalfWidth * 2.4, bestDist)
      : 0;

  return {
    dist: bestDist,
    halfWidth: bestHalfWidth,
    t: bestT,
    inChannel,
    bankBlend,
  };
}

function resolveBiomeProfile(seedSkin: SeedSkin): BiomeProfile {
  const archetype = toArchetypeSeedId(seedSkin.id);
  const text = `${seedSkin.id} ${seedSkin.title} ${seedSkin.category} ${seedSkin.description}`.toLowerCase();

  const isArctic =
    archetype === 'norse' ||
    text.includes('یخ') ||
    text.includes('برف') ||
    text.includes('قطب') ||
    text.includes('سرما') ||
    text.includes('زمستان') ||
    text.includes('یخبندان');

  const isVolcanicOrDragon =
    archetype === 'mythic' ||
    archetype === 'magic' ||
    archetype === 'apocalyptic' ||
    text.includes('آتش') ||
    text.includes('آتشفشان') ||
    text.includes('گدازه') ||
    text.includes('ماگما') ||
    text.includes('اژدها') ||
    text.includes('جهنم') ||
    text.includes('خاکستر') ||
    text.includes('جادو');

  const isDesert =
    archetype === 'egyptian' ||
    archetype === 'steampunk' ||
    text.includes('صحرا') ||
    text.includes('بیابان') ||
    text.includes('شن') ||
    text.includes('مصر') ||
    text.includes('کویر') ||
    text.includes('طلا');

  const isOceanic =
    archetype === 'atlantis' ||
    archetype === 'cthulhu' ||
    text.includes('اقیانوس') ||
    text.includes('دریا') ||
    text.includes('آتلانتیس') ||
    text.includes('مرجان') ||
    text.includes('آب');

  if (isArctic && !isVolcanicOrDragon) {
    return {
      theme: 'arctic',
      oceanLevel: -9.5,
      oceanColor: '#347696',
      oceanDepthBoost: 1.0,
      arcticThresholdZ: 280,
      arcticStrength: 1.0,
      desertBias: 0.04,
      forestBias: 0.22,
      volcanicBias: 0.0,
      hasVolcano: false,
      isVolcanicShowcase: false,
      iceTitanCount: 3,
    };
  }

  if (isVolcanicOrDragon) {
    return {
      theme: 'volcanic',
      oceanLevel: -11.0,
      oceanColor: '#2a5f78',
      oceanDepthBoost: 0.78,
      arcticThresholdZ: -560,
      arcticStrength: 0.55,
      desertBias: 0.48,
      forestBias: 0.34,
      volcanicBias: 1.0,
      hasVolcano: true,
      isVolcanicShowcase: true,
      iceTitanCount: 1,
    };
  }

  if (isDesert) {
    return {
      theme: 'desert',
      oceanLevel: -10.5,
      oceanColor: '#2d6e8e',
      oceanDepthBoost: 0.82,
      arcticThresholdZ: -520,
      arcticStrength: 0.68,
      desertBias: 0.92,
      forestBias: 0.36,
      volcanicBias: 0.52,
      hasVolcano: true,
      isVolcanicShowcase: false,
      iceTitanCount: 1,
    };
  }

  if (isOceanic) {
    return {
      theme: 'oceanic',
      oceanLevel: -5.5,
      oceanColor: '#2d6e8e',
      oceanDepthBoost: 1.32,
      arcticThresholdZ: -400,
      arcticStrength: 0.82,
      desertBias: 0.24,
      forestBias: 0.74,
      volcanicBias: 0.45,
      hasVolcano: true,
      isVolcanicShowcase: false,
      iceTitanCount: 2,
    };
  }

  return {
    theme: 'balanced',
    oceanLevel: WATER_LEVEL,
    oceanColor: '#2d6e8e',
    oceanDepthBoost: 1.05,
    arcticThresholdZ: -340,
    arcticStrength: 0.92,
    desertBias: 0.48,
    forestBias: 0.82,
    volcanicBias: 0.62,
    hasVolcano: true,
    isVolcanicShowcase: false,
    iceTitanCount: 2,
  };
}

interface BiomeWeights {
  arctic: number;
  desert: number;
  volcanic: number;
  forest: number;
}

function getBiomeWeightsAt(x: number, z: number, profile: BiomeProfile): BiomeWeights {
  // قطب یخی در شمالی‌ترین بخش نقشه (و گسترش بیشتر در سیارات یخی)
  const arcticZone =
    smoothstep(profile.arcticThresholdZ + 180, profile.arcticThresholdZ - 140, z) *
    profile.arcticStrength;

  // منطقه آتشفشانی پیرامون کوه آتشفشان شرقی
  const distVolcano = Math.hypot(x - VOLCANO_POS_X, z - VOLCANO_POS_Z);
  const volcanoRadius = profile.isVolcanicShowcase ? 540 : 340;
  const eastVolcanicSlope = profile.isVolcanicShowcase
    ? smoothstep(60, 520, x) * smoothstep(380, -280, z) * 0.72
    : 0;
  const volcanicZone = profile.hasVolcano
    ? Math.min(
        1,
        Math.max(smoothstep(volcanoRadius, 120, distVolcano), eastVolcanicSlope) *
          (0.65 + profile.volcanicBias * 0.35),
      )
    : 0;

  // منطقه بیابان شنی در غرب / جنوب‌غربی
  const desertXCutoff = profile.desertBias > 0.75 ? 100 : -140;
  const desertCore =
    smoothstep(desertXCutoff + 160, desertXCutoff - 180, x) *
    smoothstep(-280, 100, z) *
    (0.4 + profile.desertBias * 0.6);

  // دشت و جنگل معتدل در سایر مناطق خشکی
  const suppressors = Math.min(1, arcticZone * 0.95 + volcanicZone * 0.9 + desertCore * 0.88);
  const forestZone = Math.max(0, (1 - suppressors) * (0.45 + profile.forestBias * 0.55));

  return {
    arctic: arcticZone,
    desert: desertCore * (1 - arcticZone * 0.85),
    volcanic: volcanicZone * (1 - arcticZone * 0.65),
    forest: forestZone,
  };
}

function safeLandMaskAt(x: number, z: number): number {
  const distToSouthVillage = Math.hypot(x - PLAYER_VILLAGE_BASE_X, z - PLAYER_VILLAGE_BASE_Z);
  const southMask = smoothstep(98, 225, distToSouthVillage);

  const distToCenter = Math.hypot(x, z);
  const centerMask = smoothstep(55, 175, distToCenter);

  const distToNorthLandmark = Math.hypot(x - LANDMARK_WORLD_X, z - LANDMARK_WORLD_Z);
  const landmarkMask = smoothstep(95, 210, distToNorthLandmark);

  const distToVolcano = Math.hypot(x - VOLCANO_POS_X, z - VOLCANO_POS_Z);
  const volcanoMask = smoothstep(105, 225, distToVolcano);

  const distToHellGate = Math.hypot(x - HELL_GATE_WORLD_X, z - HELL_GATE_WORLD_Z);
  const hellGateMask = smoothstep(82, 185, distToHellGate);

  const onRoad =
    Math.abs(x) < 42 && z >= 40 && z <= 580
      ? smoothstep(22, 48, Math.abs(x))
      : 1;

  return southMask * centerMask * landmarkMask * volcanoMask * hellGateMask * onRoad;
}

/**
 * ارتفاع پایه زمین بدون حفر بستر رودخانه (مورد استفاده در ساخت شیب پیوسته سطح رودخانه و اعتبارسنجی ارتفاع)
 */
function getBaseTerrainHeightWithoutRiver(x: number, z: number, profile?: BiomeProfile): number {
  // دشت‌ها و تپه‌های طبیعی با مقیاس ۱۰ برابری (۲۴۰۰×۲۴۰۰)
  const rawHills =
    Math.sin(x * 0.0042) * Math.cos(z * 0.0042) * 19.5 +
    Math.sin((x + z) * 0.0078) * 8.6 +
    Math.cos(x * 0.0135 - z * 0.0098) * 3.8 +
    Math.sin(x * 0.024 + z * 0.019) * 1.4 +
    4.2;

  const landMask = safeLandMaskAt(x, z);

  // رشته‌کوه‌های مرتفع با قله‌های برفی (بالاتر از SNOW_LINE_HEIGHT)
  let alpineElevation = 0;
  for (let i = 0; i < ALPINE_PEAKS.length; i += 1) {
    const peak = ALPINE_PEAKS[i];
    const d = Math.hypot(x - peak.x, z - peak.z);
    if (d < peak.radius) {
      const falloff = 1 - d / peak.radius;
      const ridgeNoise =
        1 - Math.abs(Math.sin(x * peak.ridgeFreq + z * 0.012) * Math.cos(z * peak.ridgeFreq - x * 0.01));
      const shoulder = Math.pow(falloff, 1.48);
      alpineElevation += shoulder * peak.peakHeight * (0.72 + ridgeNoise * 0.32);
    }
  }

  // حوضچه‌های دریای اصلی
  const depthScale = profile?.oceanDepthBoost ?? 1.0;
  let seaBasin = 0;
  for (let i = 0; i < OCEAN_BASINS.length; i += 1) {
    const b = OCEAN_BASINS[i];
    const k = Math.max(0, 1 - Math.hypot(x - b.x, z - b.z) / b.radius);
    seaBasin += k * k * b.depth;
  }

  // دریاچه‌های داخلی تغذیه‌شده توسط رودخانه‌ها
  let lakeBasin = 0;
  for (let i = 0; i < INLAND_LAKES.length; i += 1) {
    const lk = INLAND_LAKES[i];
    const k = Math.max(0, 1 - Math.hypot(x - lk.x, z - lk.z) / lk.radius);
    lakeBasin += k * k * lk.depth;
  }

  // تپه‌های شنی بیابانی و فلات برفی قطبی
  let duneBoost = 0;
  let arcticLift = 0;
  if (profile) {
    const weights = getBiomeWeightsAt(x, z, profile);
    duneBoost =
      weights.desert *
      (Math.sin(x * 0.014 + z * 0.007) * 5.8 + Math.cos(z * 0.012 - x * 0.005) * 3.4);
    arcticLift = weights.arctic * 8.5;
  }

  // دیواره‌های کوهستانی بسیار دور در مرز بیرونی دنیای ۲۴۰۰×۲۴۰۰
  const edgeDist = Math.max(Math.abs(x), Math.abs(z));
  const rimLift = smoothstep(980, 1185, edgeDist) * 44;

  const basePlainHeight = 2.6;
  return (
    basePlainHeight +
    (rawHills + duneBoost + arcticLift + alpineElevation - seaBasin * depthScale - lakeBasin) *
      landMask +
    rimLift
  );
}

/**
 * تابع دقیق ارتفاع زمین سیاره ۲۴۰۰×۲۴۰۰ در مختصات (x, z)
 * شامل دشت‌های حاصلخیز، کوه‌های مرتفع با قله‌های برفی، حفره بستر رودخانه‌ها، دریاچه‌های داخلی و دریای اصلی
 */
export function getTerrainHeight(x: number, z: number, profile?: BiomeProfile): number {
  const baseH = getBaseTerrainHeightWithoutRiver(x, z, profile);
  const river = getRiverInfluenceAt(x, z);
  const oceanLvl = profile?.oceanLevel ?? WATER_LEVEL;

  let h = baseH;
  if (river.dist < river.halfWidth * 1.9) {
    const carveMask = 1 - smoothstep(river.halfWidth * 0.25, river.halfWidth * 1.85, river.dist);
    const carveDepth = 5.2 + river.t * 4.8;
    h = baseH - carveMask * carveDepth;
  }

  // عمق ۱۰ برابری بستر دریا و اقیانوس (بدون تغییر در خشکی، ساحل، شهرها و کوه‌ها)
  if (h < oceanLvl) {
    const rawDepth = oceanLvl - h;
    return oceanLvl - rawDepth * OCEAN_DEPTH_MULTIPLIER;
  }

  return h;
}

function terrainHeightAt(x: number, z: number, profile?: BiomeProfile): number {
  return getTerrainHeight(x, z, profile);
}

export interface SafeDryLandOptions {
  footprintRadius?: number;
  minClearance?: number;
  maxHeight?: number;
  maxSlopeDelta?: number;
  waterLevelOverride?: number;
  avoidPoints?: ReadonlyArray<{ x: number; z: number; minDistance: number }>;
}

/**
 * اعتبارسنجی دقیق ارتفاع زمین برای جانمایی شهرها، دهکده بازیکن، دانجن‌ها و بناها:
 * اگر مختصات هدف داخل آب دریا/دریاچه، بستر رودخانه یا روی صخره شیب‌دار باشد،
 * نزدیک‌ترین دشت مرتفع، هموار و کاملاً خشک را پیدا و برمی‌گرداند.
 */
export function findSafeDryLandPosition(
  targetX: number,
  targetZ: number,
  profile: BiomeProfile,
  options: SafeDryLandOptions = {},
): { x: number; y: number; z: number } {
  const footprintRadius = options.footprintRadius ?? 62;
  const minClearance = options.minClearance ?? 5.5;
  const maxHeight = options.maxHeight ?? SNOW_LINE_HEIGHT - 14;
  const maxSlopeDelta = options.maxSlopeDelta ?? 12.5;
  const effectiveWater = options.waterLevelOverride ?? profile.oceanLevel;
  const avoidPoints = options.avoidPoints ?? [];
  const maxCoord = WORLD_PAN_LIMIT - footprintRadius - 18;

  const isSpotValid = (
    cx: number,
    cz: number,
    clearance: number,
    slopeLimit: number,
    checkRivers: boolean,
  ): { ok: boolean; centerY: number } => {
    if (Math.abs(cx) > maxCoord || Math.abs(cz) > maxCoord) {
      return { ok: false, centerY: effectiveWater };
    }

    for (let i = 0; i < avoidPoints.length; i += 1) {
      const ap = avoidPoints[i];
      if (Math.hypot(cx - ap.x, cz - ap.z) < ap.minDistance) {
        return { ok: false, centerY: effectiveWater };
      }
    }

    const centerY = getTerrainHeight(cx, cz, profile);
    if (centerY < effectiveWater + clearance || centerY > maxHeight) {
      return { ok: false, centerY };
    }

    if (checkRivers) {
      const river = getRiverInfluenceAt(cx, cz);
      if (river.dist < river.halfWidth + footprintRadius * 0.65) {
        return { ok: false, centerY };
      }
    }

    // بررسی ۸ نقطه روی محیط شهر و ۴ نقطه میانی تا هیچ بخشی از محوطه شهر داخل آب نیفتد
    let minRingY = centerY;
    let maxRingY = centerY;
    for (let i = 0; i < 8; i += 1) {
      const ang = (i / 8) * Math.PI * 2;
      const rx = cx + Math.cos(ang) * footprintRadius;
      const rz = cz + Math.sin(ang) * footprintRadius;
      const ry = getTerrainHeight(rx, rz, profile);
      if (ry < effectiveWater + clearance * 0.65 || ry > maxHeight + 8) {
        return { ok: false, centerY };
      }
      if (ry < minRingY) minRingY = ry;
      if (ry > maxRingY) maxRingY = ry;
    }

    if (maxRingY - minRingY > slopeLimit) {
      return { ok: false, centerY };
    }

    return { ok: true, centerY };
  };

  const clampedStartX = Math.max(-maxCoord, Math.min(maxCoord, targetX));
  const clampedStartZ = Math.max(-maxCoord, Math.min(maxCoord, targetZ));

  const direct = isSpotValid(clampedStartX, clampedStartZ, minClearance, maxSlopeDelta, true);
  if (direct.ok) {
    return { x: clampedStartX, y: direct.centerY, z: clampedStartZ };
  }

  // جستجوی مارپیچی برای یافتن نزدیک‌ترین دشت مرتفع و خشک
  for (let radius = 32; radius <= 820; radius += 34) {
    const steps = 24;
    for (let s = 0; s < steps; s += 1) {
      const ang = (s / steps) * Math.PI * 2;
      const cx = clampedStartX + Math.cos(ang) * radius;
      const cz = clampedStartZ + Math.sin(ang) * radius;
      const check = isSpotValid(cx, cz, minClearance, maxSlopeDelta, true);
      if (check.ok) {
        return { x: cx, y: check.centerY, z: cz };
      }
    }
  }

  // گذر دوم با سخت‌گیری کمتر روی شیب اما همچنان تضمین قطعی خشکی بالای WATER_LEVEL
  for (let radius = 24; radius <= 880; radius += 36) {
    for (let s = 0; s < 20; s += 1) {
      const ang = (s / 20) * Math.PI * 2;
      const cx = clampedStartX + Math.cos(ang) * radius;
      const cz = clampedStartZ + Math.sin(ang) * radius;
      const check = isSpotValid(cx, cz, 3.0, 26, false);
      if (check.ok) {
        return { x: cx, y: check.centerY, z: cz };
      }
    }
  }

  const fallbackY = Math.max(effectiveWater + 4.5, getTerrainHeight(clampedStartX, clampedStartZ, profile));
  return { x: clampedStartX, y: fallbackY, z: clampedStartZ };
}

const BIOME_THEME_LABELS_FA: Record<BiomeTheme, string> = {
  arctic: 'قطبی و یخستانی',
  volcanic: 'آتشفشانی و ماگمایی',
  desert: 'بیابانی و شن‌زار',
  oceanic: 'اقیانوسی و مرجانی',
  balanced: 'معتدل و جنگلی',
};

export function computePlanet3DBiomeState(
  seedSkin: SeedSkin,
  activeHellLayer?: HellLayerSpec | null,
): Planet3DBiomeState {
  const profile = resolveBiomeProfile(seedSkin);
  const isHell = Boolean(activeHellLayer);
  const effectiveOceanLevel =
    profile.oceanLevel + (activeHellLayer ? (activeHellLayer.layerNumber === 8 ? 2.4 : 1.1) : 0);

  const gridSteps = 24;
  const span = 1880;
  const step = span / (gridSteps - 1);
  let totalCells = 0;
  let waterCells = 0;
  let landCells = 0;
  let forestCells = 0;

  for (let gx = 0; gx < gridSteps; gx += 1) {
    const x = -span / 2 + gx * step;
    for (let gz = 0; gz < gridSteps; gz += 1) {
      const z = -span / 2 + gz * step;
      totalCells += 1;
      const h = getTerrainHeight(x, z, profile);
      if (h < effectiveOceanLevel) {
        waterCells += 1;
      } else {
        landCells += 1;
        const weights = getBiomeWeightsAt(x, z, profile);
        if (h >= effectiveOceanLevel + 2.5 && h < SNOW_LINE_HEIGHT - 8 && weights.forest > 0.35) {
          forestCells += 1;
        }
      }
    }
  }

  const rawForestPct = landCells > 0 ? Math.round((forestCells / landCells) * 100) : 0;
  const forestCoveragePercent = isHell
    ? Math.max(0, Math.round(rawForestPct * 0.18))
    : Math.min(100, Math.max(0, rawForestPct));

  const oceanCoveragePercent =
    totalCells > 0 ? Math.min(100, Math.max(0, Math.round((waterCells / totalCells) * 100))) : 0;
  const normalizedOceanLevel = Math.round(
    Math.min(100, Math.max(10, ((effectiveOceanLevel + 13.5) / 10.5) * 100)),
  );

  let volcanoActivityPercent = 0;
  let volcanoStatusLabel = 'خاموش (بدون دهانه فعال)';
  let volcanoTone: Planet3DBiomeState['volcanoTone'] = 'dormant';

  if (activeHellLayer) {
    volcanoActivityPercent = Math.min(100, 82 + activeHellLayer.layerNumber * 2);
    volcanoStatusLabel = `فوران جهنمی (طبقه ${activeHellLayer.layerNumber.toLocaleString('fa-IR')})`;
    volcanoTone = 'extreme';
  } else if (profile.hasVolcano) {
    if (profile.isVolcanicShowcase) {
      volcanoActivityPercent = Math.min(100, Math.round(78 + profile.volcanicBias * 18));
      volcanoStatusLabel = 'فوران شدید و فعال';
      volcanoTone = 'extreme';
    } else if (profile.volcanicBias >= 0.55) {
      volcanoActivityPercent = Math.min(100, Math.round(45 + profile.volcanicBias * 35));
      volcanoStatusLabel = 'فعال (گدازه پایدار)';
      volcanoTone = 'active';
    } else {
      volcanoActivityPercent = Math.min(100, Math.round(28 + profile.volcanicBias * 40));
      volcanoStatusLabel = 'نیمه‌فعال (دود و بخار)';
      volcanoTone = 'moderate';
    }
  }

  return {
    theme: profile.theme,
    themeLabelFa: isHell ? 'جهنم سوزان (گدازه‌ای)' : BIOME_THEME_LABELS_FA[profile.theme],
    forestCoveragePercent,
    oceanLevelPercent: normalizedOceanLevel,
    oceanCoveragePercent,
    oceanElevation: Number(effectiveOceanLevel.toFixed(2)),
    oceanColor: activeHellLayer ? activeHellLayer.lavaColor : profile.oceanColor,
    isLavaOcean: isHell,
    hasVolcano: profile.hasVolcano || isHell,
    volcanoActivityPercent,
    volcanoStatusLabel,
    volcanoTone,
    isHellModeActive: isHell,
    hellLayerNumber: activeHellLayer?.layerNumber ?? null,
  };
}

interface RaceHousePalette {
  walls: string[];
  roofs: string[];
  door: string;
  trim: string;
  stone: string;
  banner: string;
  lantern: string;
}

const RACE_HOUSE_PALETTES: Record<RaceArchetype, RaceHousePalette> = {
  angel: {
    walls: ['#f7f3ea', '#efeae0', '#faf5e8'],
    roofs: ['#35587c', '#b47b2b', '#41688c'],
    door: '#54361d',
    trim: '#6b533b',
    stone: '#8b95a5',
    banner: '#d97706',
    lantern: '#fde047',
  },
  dragon: {
    walls: ['#d8cfc2', '#cabfae', '#dfd7ca'],
    roofs: ['#9e3d24', '#3d4f63', '#8a341e'],
    door: '#3b2416',
    trim: '#4a3525',
    stone: '#57534e',
    banner: '#b91c1c',
    lantern: '#fb923c',
  },
  cyborg: {
    walls: ['#dde3ea', '#cfd8e3', '#e6ebf0'],
    roofs: ['#2b4c7e', '#3b5d85', '#1e4068'],
    door: '#1e293b',
    trim: '#475569',
    stone: '#64748b',
    banner: '#0284c7',
    lantern: '#38bdf8',
  },
  alien: {
    walls: ['#e3ebe7', '#d5e2dc', '#ebe9df'],
    roofs: ['#2c5e63', '#44507a', '#1f5a5c'],
    door: '#29383b',
    trim: '#46585c',
    stone: '#5c6b73',
    banner: '#0d9488',
    lantern: '#5eead4',
  },
  orc: {
    walls: ['#ded3c1', '#d1c3ae', '#e6dccb'],
    roofs: ['#9c4221', '#4a5568', '#8c3b1e'],
    door: '#3c2415',
    trim: '#543924',
    stone: '#6b655e',
    banner: '#c2410c',
    lantern: '#f59e0b',
  },
  elf: {
    walls: ['#f4f1e6', '#eae7da', '#f7f5ec'],
    roofs: ['#2b5f5c', '#3c6378', '#2f6b56'],
    door: '#5c3a21',
    trim: '#664c34',
    stone: '#849099',
    banner: '#0f766e',
    lantern: '#fde68a',
  },
  human: {
    walls: ['#f2eadc', '#e8decb', '#f6f0e4'],
    roofs: ['#385475', '#a64b2a', '#446282'],
    door: '#4a2c18',
    trim: '#5a3d28',
    stone: '#737d8c',
    banner: '#b45309',
    lantern: '#fbbf24',
  },
};

interface EmptyPlotSpec {
  id: string;
  label: string;
  position: [number, number, number];
  rotationY: number;
}

const LEGACY_BUILD_PLOTS: EmptyPlotSpec[] = [
  { id: 'plot_ne', label: 'زمین شمال‌شرقی', position: [3.55, 0, -2.55], rotationY: -Math.PI / 3 },
  { id: 'plot_nw', label: 'زمین شمال‌غربی', position: [-3.55, 0, -2.55], rotationY: Math.PI / 3 },
  { id: 'plot_se', label: 'زمین جنوب‌شرقی', position: [3.55, 0, 2.55], rotationY: -Math.PI * 0.65 },
  { id: 'plot_sw', label: 'زمین جنوب‌غربی', position: [-3.55, 0, 2.55], rotationY: Math.PI * 0.65 },
  { id: 'plot_n', label: 'زمین شمالی', position: [1.55, 0, -4.25], rotationY: 0 },
  { id: 'plot_s', label: 'زمین جنوبی', position: [-1.55, 0, 4.25], rotationY: Math.PI },
];

const EXPANDED_RADIAL_BUILD_PLOTS: EmptyPlotSpec[] = generateBuildableSlots({
  centerRadiusMin: 7.4,
  centerRadiusMax: 12.6,
  ringCount: 3,
  slotsPerRing: 10,
  existingBuildings: [],
  minClearance: 1.4,
}).map((slot, index) => {
  const ringNum = Math.floor(index / 10) + 1;
  const sectorNum = (index % 10) + 1;
  return {
    id: slot.id,
    label: `پلات حلقه ${ringNum.toLocaleString('fa-IR')} — بخش ${sectorNum.toLocaleString('fa-IR')}`,
    position: [slot.x, 0, slot.z],
    rotationY: Math.atan2(-slot.x, -slot.z),
  };
});

const BUILD_PLOTS: EmptyPlotSpec[] = [...LEGACY_BUILD_PLOTS, ...EXPANDED_RADIAL_BUILD_PLOTS];

const BUILD_CATALOG = BUILD_PLOT_CATALOG;

function stripEnglishParenthesesFa(text: string): string {
  return text
    .replace(/\s*\([A-Za-z0-9+\-/.:,\s]+\)/g, '')
    .replace(/\s+\./g, '.')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const WATER_MILL_CAPITAL_SLOT_SPEC: CapitalBlenderAssetSpec = Object.freeze({
  slotId: 'farm',
  labelFa: WATER_MILL_BUILDING_DEFINITION.nameFa,
  glbPath: '',
  scale: 1.0,
  yOffset: 0,
  rotationY: 0,
  ringRadius: 0.78,
  ringHex: '#22d3ee',
});

function tintColor(hex: string, targetHex: string, amount: number): string {
  try {
    return `#${new THREE.Color(hex).lerp(new THREE.Color(targetHex), amount).getHexString()}`;
  } catch {
    return targetHex;
  }
}

function seededRandom(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Procedural Sky IBL Environment Map (Zero external HDRI/network requests).
 * Generates and caches lightweight PMREM maps for day / sunset / night phases.
 */
interface ProceduralEnvironmentProps {
  graphicsQuality: GraphicsQuality;
  isAutoLite: boolean;
  waterAtmosphereRef?: React.MutableRefObject<WaterAtmosphereRuntimeRef>;
}

const ProceduralEnvironment: React.FC<ProceduralEnvironmentProps> = ({
  graphicsQuality,
  isAutoLite,
  waterAtmosphereRef,
}) => {
  const { gl, scene } = useThree();
  const activePhaseRef = useRef<ProceduralIblPhase | null>(null);
  const pollAccumRef = useRef(0);

  const isIblBypassed = graphicsQuality === 'low' || isAutoLite;

  useEffect(() => {
    if (isIblBypassed) {
      scene.environment = null;
      activePhaseRef.current = null;
      return;
    }
    const initialAtmo = waterAtmosphereRef?.current;
    const initialPhase = resolveIblPhaseFromAtmosphere(
      initialAtmo ? initialAtmo.nightIntensity : 0,
      initialAtmo ? initialAtmo.twilightPeak : 0,
    );
    const entry = getProceduralIblEnvironment(gl, initialPhase, graphicsQuality, isAutoLite);
    if (entry) {
      scene.environment = entry.texture;
      activePhaseRef.current = initialPhase;
    }

    return () => {
      scene.environment = null;
      activePhaseRef.current = null;
    };
  }, [gl, scene, graphicsQuality, isAutoLite, waterAtmosphereRef]);

  // Deterministic disposal of renderer PMREM targets on Canvas unmount
  useEffect(() => {
    return () => {
      scene.environment = null;
      disposeProceduralIblForRenderer(gl);
    };
  }, [gl, scene]);

  // Lightweight phase check every 0.75s (zero allocations; skipped completely on low/auto-lite)
  useFrame((_, delta) => {
    if (isIblBypassed) return;
    pollAccumRef.current += Math.min(delta, 0.1);
    if (pollAccumRef.current < 0.75) return;
    pollAccumRef.current = 0;

    const atmo = waterAtmosphereRef?.current;
    const nextPhase = resolveIblPhaseFromAtmosphere(
      atmo ? atmo.nightIntensity : 0,
      atmo ? atmo.twilightPeak : 0,
    );
    if (nextPhase === activePhaseRef.current) return;

    const entry = getProceduralIblEnvironment(gl, nextPhase, graphicsQuality, isAutoLite);
    if (entry) {
      scene.environment = entry.texture;
      activePhaseRef.current = nextPhase;
    }
  });

  return null;
};

interface RiverSystem3DProps {
  biomeProfile: BiomeProfile;
  activeHellLayer: HellLayerSpec | null;
  baseLiquidLevel: number;
  prefersReducedMotion: boolean;
}

/**
 * سیستم رودخانه‌های درخشان و روان که از دامنه کوه‌های برفی سرچشمه می‌گیرند،
 * در دره‌ها جریان می‌یابند و به دریاچه‌های داخلی و دریای اصلی متصل می‌شوند.
 */
const RiverSystem3D: React.FC<RiverSystem3DProps> = ({
  biomeProfile,
  activeHellLayer,
  baseLiquidLevel,
  prefersReducedMotion,
}) => {
  const isLavaRiver = Boolean(activeHellLayer);
  const hellLavaHex = activeHellLayer?.lavaColor ?? '#ea580c';
  const hellFireHex = activeHellLayer?.fireColor ?? '#fb923c';
  const hellAccentHex = activeHellLayer?.accentColor ?? '#fef08a';

  const waterPalette = useMemo(
    () =>
      resolveStylizedWaterPalette({
        oceanColor: biomeProfile.oceanColor,
        biomeTheme: biomeProfile.theme,
        nightIntensity: 0,
      }),
    [biomeProfile.oceanColor, biomeProfile.theme],
  );

  const riverTexture = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const grad = ctx.createLinearGradient(0, 0, 256, 0);
    if (isLavaRiver) {
      const edgeHex = activeHellLayer ? tintColor(hellLavaHex, '#1c0907', 0.48) : '#9a3412';
      const midHex = activeHellLayer ? hellLavaHex : '#ea580c';
      const coreHex = activeHellLayer ? hellFireHex : '#fb923c';
      grad.addColorStop(0, edgeHex);
      grad.addColorStop(0.24, midHex);
      grad.addColorStop(0.5, coreHex);
      grad.addColorStop(0.76, midHex);
      grad.addColorStop(1, edgeHex);
    } else {
      const bankHex = tintColor(waterPalette.deepColorHex, waterPalette.shallowColorHex, 0.25);
      const midHex = tintColor(waterPalette.deepColorHex, waterPalette.shallowColorHex, 0.58);
      const coreHex = tintColor(waterPalette.shallowColorHex, waterPalette.skyReflectHex, 0.32);
      grad.addColorStop(0, bankHex);
      grad.addColorStop(0.22, midHex);
      grad.addColorStop(0.5, coreHex);
      grad.addColorStop(0.78, midHex);
      grad.addColorStop(1, bankHex);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 512);

    // رگه‌های جریان آب یا گدازه مذاب درخشان
    for (let i = 0; i < 56; i += 1) {
      const rx = 20 + seededRandom(i * 17 + 3) * 216;
      const ry = seededRandom(i * 29 + 7) * 512;
      const w = 3 + seededRandom(i * 11 + 5) * 10;
      const h = 42 + seededRandom(i * 23 + 2) * 92;
      ctx.fillStyle = isLavaRiver
        ? activeHellLayer
          ? `${hellAccentHex}88`
          : 'rgba(254, 240, 138, 0.48)'
        : 'rgba(224, 242, 254, 0.34)';
      ctx.fillRect(rx, ry, w, h);
      if (ry + h > 512) {
        ctx.fillRect(rx, ry - 512, w, h);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 10);
    tex.needsUpdate = true;
    return tex;
  }, [
    isLavaRiver,
    activeHellLayer,
    hellLavaHex,
    hellFireHex,
    hellAccentHex,
    waterPalette.deepColorHex,
    waterPalette.shallowColorHex,
    waterPalette.skyReflectHex,
  ]);

  useEffect(() => {
    return () => {
      riverTexture?.dispose();
    };
  }, [riverTexture]);

  const handleRiverBeforeCompile = useCallback((shader: THREE.WebGLProgramParametersWithUniforms) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float aRiverAlpha;
varying float vRiverAlpha;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vRiverAlpha = aRiverAlpha;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vRiverAlpha;`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
diffuseColor.a *= clamp(vRiverAlpha, 0.0, 1.0);`,
      );
  }, []);

  const riverGeometries = useMemo(() => {
    const geos: THREE.BufferGeometry[] = [];
    const springHeads: Array<{ x: number; y: number; z: number; radius: number }> = [];

    for (let r = 0; r < RIVER_SPECS.length; r += 1) {
      const spec = RIVER_SPECS[r];
      const curve = new THREE.CatmullRomCurve3(
        spec.controlPoints.map(([x, z]) => new THREE.Vector3(x, 0, z)),
        false,
        'catmullrom',
        0.5,
      );
      const segs = 72;
      const positions: number[] = [];
      const uvs: number[] = [];
      const riverAlphas: number[] = [];
      const indices: number[] = [];

      const rawHeights: number[] = [];
      const bedHeights: number[] = [];
      const pts: THREE.Vector3[] = [];
      const tans: THREE.Vector3[] = [];

      for (let i = 0; i <= segs; i += 1) {
        const t = i / segs;
        const p = curve.getPoint(t);
        const tan = curve.getTangent(t);
        pts.push(p);
        tans.push(tan);
        const hBed = getTerrainHeight(p.x, p.z, biomeProfile);
        bedHeights.push(hBed);
        const surfaceY = Math.max(baseLiquidLevel + 0.16, hBed + 2.15);
        rawHeights.push(surfaceY);
      }

      // هموارسازی شیب نزولی رودخانه از قله برفی به دریا (بدون سربالایی غیرطبیعی)
      for (let i = 1; i < rawHeights.length; i += 1) {
        if (rawHeights[i] > rawHeights[i - 1] - 0.05) {
          rawHeights[i] = Math.max(baseLiquidLevel + 0.12, rawHeights[i - 1] - 0.04);
        }
      }

      // محوشدگی نرم ارتفاع و شفافیت دهانه رودخانه پیش از رسیدن به سطح دریا (حذف لبه مستطیلی و Z-fighting)
      const mouthAlphas: number[] = [];
      for (let i = 0; i <= segs; i += 1) {
        const t = i / segs;
        if (isLavaRiver) {
          const lavaFade = computeRiverMouthFade(rawHeights[i], bedHeights[i], baseLiquidLevel, t);
          rawHeights[i] = Math.max(baseLiquidLevel - 0.14, lavaFade.y);
          mouthAlphas.push(lavaFade.alpha);
        } else {
          const fade = computeRiverMouthFade(rawHeights[i], bedHeights[i], baseLiquidLevel, t);
          rawHeights[i] = fade.y;
          mouthAlphas.push(fade.alpha);
        }
      }

      if (rawHeights[0] > baseLiquidLevel + 0.15) {
        springHeads.push({
          x: pts[0].x,
          y: rawHeights[0] + 0.35,
          z: pts[0].z,
          radius: spec.startWidth * 0.68,
        });
      }

      let accumLen = 0;
      const crossEdgeAlpha = computeRiverCrossAlpha(0.18);
      for (let i = 0; i <= segs; i += 1) {
        const t = i / segs;
        const p = pts[i];
        if (i > 0) {
          accumLen += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
        }
        const tan = tans[i];
        const tLen = Math.hypot(tan.x, tan.z) || 1;
        const nx = -tan.z / tLen;
        const nz = tan.x / tLen;
        const halfW =
          (spec.startWidth + (spec.endWidth - spec.startWidth) * Math.pow(t, 0.85)) * 0.56;
        const y = rawHeights[i];
        const centerAlpha = mouthAlphas[i];
        const bankAlpha = centerAlpha * crossEdgeAlpha;

        positions.push(p.x - nx * halfW, y, p.z - nz * halfW);
        positions.push(p.x, y + (centerAlpha > 0.05 ? 0.04 : 0), p.z);
        positions.push(p.x + nx * halfW, y, p.z + nz * halfW);

        const vCoord = accumLen / 95;
        uvs.push(0, vCoord);
        uvs.push(0.5, vCoord);
        uvs.push(1, vCoord);

        riverAlphas.push(bankAlpha * 0.12);
        riverAlphas.push(centerAlpha);
        riverAlphas.push(bankAlpha * 0.12);

        if (i < segs) {
          const base = i * 3;
          indices.push(base, base + 1, base + 3);
          indices.push(base + 1, base + 4, base + 3);
          indices.push(base + 1, base + 2, base + 4);
          indices.push(base + 2, base + 5, base + 4);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setAttribute('aRiverAlpha', new THREE.Float32BufferAttribute(riverAlphas, 1));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      geos.push(geo);
    }

    return { geos, springHeads };
  }, [biomeProfile, baseLiquidLevel, isLavaRiver]);

  useEffect(() => {
    return () => {
      riverGeometries.geos.forEach((g) => g.dispose());
    };
  }, [riverGeometries]);

  useFrame((_, delta) => {
    if (prefersReducedMotion || !riverTexture) return;
    riverTexture.offset.y -= Math.min(delta, 0.05) * (isLavaRiver ? 0.45 : 0.78);
  });

  const riverColor = activeHellLayer
    ? activeHellLayer.lavaColor
    : isLavaRiver
      ? '#f97316'
      : waterPalette.shallowColorHex;
  const riverEmissive = activeHellLayer
    ? activeHellLayer.fireColor
    : isLavaRiver
      ? '#ea580c'
      : waterPalette.deepColorHex;

  return (
    <group name="planet_rivers_3d">
      {riverGeometries.geos.map((geo, idx) => (
        <mesh key={RIVER_SPECS[idx].id} geometry={geo} renderOrder={1}>
          <meshStandardMaterial
            map={riverTexture ?? undefined}
            color={riverColor}
            emissive={riverEmissive}
            emissiveIntensity={activeHellLayer ? 1.65 : isLavaRiver ? 1.2 : 0.24}
            roughness={isLavaRiver ? 0.25 : 0.16}
            metalness={isLavaRiver ? 0.12 : 0.35}
            transparent
            depthWrite={false}
            opacity={isLavaRiver ? 0.94 : 0.78}
            side={THREE.DoubleSide}
            onBeforeCompile={handleRiverBeforeCompile}
            customProgramCacheKey={() => 'takvin-river-mouth-alpha-v1'}
          />
        </mesh>
      ))}

      {/* چشمه‌های ذوب برف در دامنه قله‌های برفی (مبدأ رودخانه‌ها) یا دهانه‌های گدازه‌ای در جهنم */}
      {!isLavaRiver
        ? riverGeometries.springHeads.map((head, idx) => (
            <mesh
              key={`spring_${idx}`}
              position={[head.x, head.y, head.z]}
              rotation={[-Math.PI / 2, 0, 0]}
              renderOrder={1}
            >
              <circleGeometry args={[head.radius, 14]} />
              <meshStandardMaterial
                color={waterPalette.foamColorHex}
                emissive={waterPalette.shallowColorHex}
                emissiveIntensity={0.42}
                transparent
                depthWrite={false}
                opacity={0.76}
                roughness={0.2}
              />
            </mesh>
          ))
        : activeHellLayer &&
          riverGeometries.springHeads.map((head, idx) => (
            <mesh
              key={`hell_spring_${idx}`}
              position={[head.x, head.y, head.z]}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <circleGeometry args={[head.radius * 1.15, 16]} />
              <meshStandardMaterial
                color={activeHellLayer.lavaColor}
                emissive={activeHellLayer.fireColor}
                emissiveIntensity={1.8}
                roughness={0.25}
              />
            </mesh>
          ))}
    </group>
  );
};

interface VastTerrainProps {
  seedSkin: SeedSkin;
  biomeProfile: BiomeProfile;
  activeHellLayer: HellLayerSpec | null;
  playerVillagePos: { x: number; z: number };
  rivalCityCenters?: ReadonlyArray<{ x: number; z: number }>;
  natureIntensity: number;
  warIntensity: number;
  energyFactor: number;
  prefersReducedMotion: boolean;
  graphicsQuality: GraphicsQuality;
  thermalPresetId?: ThermalPresetId;
  onScatterObstaclesReady?: (obstacles: CollisionCircle[]) => void;
  onTerrainGeometryReady?: (
    geo: THREE.BufferGeometry | null,
    baseline: GeometryBaselineSnapshot | null,
  ) => void;
  onTerrainPointerDown?: (event: ThreeEvent<PointerEvent>) => void;
  onTerrainPointerMove?: (event: ThreeEvent<PointerEvent>) => void;
  onTerrainPointerUp?: (event: ThreeEvent<PointerEvent>) => void;
  onTerrainPointerLeave?: () => void;
  /** Enables crisp Low-Poly flatShading & dense terrain subdivisions when terraforming is active or sculpted. */
  useLowPolyFlatShading?: boolean;
  /** Activates Iran-Shahr turquoise-lapis water palette when viewing Iran-Shahr. */
  isIranShahr?: boolean;
  /** Respects starter Lv.1 serenity halo around player village. */
  isTownHallLv1?: boolean;
  /** Mutable zero-allocation atmosphere state synced from VillageScene useFrame. */
  waterAtmosphereRef?: React.MutableRefObject<WaterAtmosphereRuntimeRef>;
  /** Mutable zero-allocation dynamic weather state synced from VillageScene useFrame. */
  dynamicWeatherStateRef?: React.MutableRefObject<MutableDynamicWeatherState>;
  /** Shared zero-allocation world-space `(x, z, radius, strength)` trample buffer for foliage bending. */
  livingTramplePointsRef?: React.MutableRefObject<TramplePointBuffer>;
  /** Active thermal tier for Level 4 physics/SSS scaling. */
  thermalTier?: ThermalTier;
}

/**
 * زمین عظیم ۲۴۰۰ در ۲۴۰۰ با زیست‌بوم‌های متنوع، کوه‌های برفی (Snow Caps)، رودخانه‌های روان،
 * دریاچه‌های داخلی، اقیانوس شفاف و پوشش گیاهی و صخره‌ای در مقیاس ۱۰ برابری
 */
const VastTerrain: React.FC<VastTerrainProps> = ({
  seedSkin,
  biomeProfile,
  activeHellLayer,
  playerVillagePos,
  rivalCityCenters,
  natureIntensity,
  warIntensity,
  energyFactor,
  prefersReducedMotion,
  graphicsQuality,
  thermalPresetId,
  onScatterObstaclesReady,
  onTerrainGeometryReady,
  onTerrainPointerDown,
  onTerrainPointerMove,
  onTerrainPointerUp,
  onTerrainPointerLeave,
  useLowPolyFlatShading = false,
  isIranShahr = false,
  isTownHallLv1 = false,
  waterAtmosphereRef,
  dynamicWeatherStateRef,
  livingTramplePointsRef,
  thermalTier = null,
}) => {
  const graphicsProfile = useMemo(
    () => getGraphicsProfile(graphicsQuality),
    [graphicsQuality],
  );
  const layerBudget = useMemo(
    () => resolveLivingWorldLayerBudget(graphicsQuality, thermalPresetId),
    [graphicsQuality, thermalPresetId],
  );
  const isHighQuality = graphicsProfile.shadows && layerBudget.enableShadows;
  const cappedBaseSegments = Math.min(graphicsProfile.terrainSegments, layerBudget.terrainSegments);
  const terrainSegments = useLowPolyFlatShading
    ? Math.max(cappedBaseSegments, layerBudget.terrainLowPolyCapSegments)
    : cappedBaseSegments;
  const rockMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const crystalMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const temperateTrunkRef = useRef<THREE.InstancedMesh | null>(null);
  const temperateCanopyRef = useRef<THREE.InstancedMesh | null>(null);
  const alpinePineTrunkRef = useRef<THREE.InstancedMesh | null>(null);
  const alpinePineCanopyRef = useRef<THREE.InstancedMesh | null>(null);
  const tropicalPalmTrunkRef = useRef<THREE.InstancedMesh | null>(null);
  const tropicalPalmCanopyRef = useRef<THREE.InstancedMesh | null>(null);
  const meadowBushRef = useRef<THREE.InstancedMesh | null>(null);
  const meadowGrassRef = useRef<THREE.InstancedMesh | null>(null);
  const meadowFlowerRef = useRef<THREE.InstancedMesh | null>(null);
  const stylizedWildflowerRef = useRef<THREE.InstancedMesh | null>(null);
  const icePeakRef = useRef<THREE.InstancedMesh | null>(null);
  const alpineBaseRef = useRef<THREE.InstancedMesh | null>(null);
  const alpineSnowCapRef = useRef<THREE.InstancedMesh | null>(null);
  const waterMeshRef = useRef<THREE.Mesh | null>(null);
  const terrainMeshRef = useRef<THREE.Mesh | null>(null);
  const terrainMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const natureAnimRef = useRef(natureIntensity);
  const warAnimRef = useRef(warIntensity);
  const energyAnimRef = useRef(energyFactor);
  const lastForestScaleAppliedRef = useRef(-1);
  const temperateCullRef = useRef<InstancedCullingLayerHandle | null>(null);
  const alpinePineCullRef = useRef<InstancedCullingLayerHandle | null>(null);
  const tropicalPalmCullRef = useRef<InstancedCullingLayerHandle | null>(null);
  const meadowBushCullRef = useRef<InstancedCullingLayerHandle | null>(null);
  const meadowGrassCullRef = useRef<InstancedCullingLayerHandle | null>(null);
  const meadowFlowerCullRef = useRef<InstancedCullingLayerHandle | null>(null);
  if (!temperateCullRef.current) {
    temperateCullRef.current = createInstancedCullingLayer(32, {
      defaultLocalRadius: 2.8,
      defaultFrustumPadding: 30,
    });
  }
  if (!alpinePineCullRef.current) {
    alpinePineCullRef.current = createInstancedCullingLayer(32, {
      defaultLocalRadius: 2.8,
      defaultFrustumPadding: 30,
    });
  }
  if (!tropicalPalmCullRef.current) {
    tropicalPalmCullRef.current = createInstancedCullingLayer(32, {
      defaultLocalRadius: 2.8,
      defaultFrustumPadding: 30,
    });
  }
  if (!meadowBushCullRef.current) {
    meadowBushCullRef.current = createInstancedCullingLayer(64, {
      defaultLocalRadius: 1.0,
      defaultFrustumPadding: 18,
    });
  }
  if (!meadowGrassCullRef.current) {
    meadowGrassCullRef.current = createInstancedCullingLayer(64, {
      defaultLocalRadius: 1.2,
      defaultFrustumPadding: 18,
    });
  }
  if (!meadowFlowerCullRef.current) {
    meadowFlowerCullRef.current = createInstancedCullingLayer(64, {
      defaultLocalRadius: 1.0,
      defaultFrustumPadding: 18,
    });
  }

  useEffect(() => {
    return () => {
      temperateCullRef.current?.dispose();
      alpinePineCullRef.current?.dispose();
      tropicalPalmCullRef.current?.dispose();
      meadowBushCullRef.current?.dispose();
      meadowGrassCullRef.current?.dispose();
      meadowFlowerCullRef.current?.dispose();
      temperateCullRef.current = null;
      alpinePineCullRef.current = null;
      tropicalPalmCullRef.current = null;
      meadowBushCullRef.current = null;
      meadowGrassCullRef.current = null;
      meadowFlowerCullRef.current = null;
    };
  }, []);

  const activeTreeLod = resolveTreeLodLevel(graphicsQuality, layerBudget.isLowSafeMode);
  const isWindShaderEnabled = shouldEnableLivingWindShader(
    graphicsQuality,
    layerBudget.isLowSafeMode,
    prefersReducedMotion,
  );
  const livingPhysicsCfg = useMemo(
    () =>
      resolveLivingPhysicsQualityConfig(
        graphicsQuality,
        layerBudget.isLowSafeMode,
        thermalTier,
        prefersReducedMotion,
      ),
    [graphicsQuality, layerBudget.isLowSafeMode, thermalTier, prefersReducedMotion],
  );
  const livingWindControllerRef = useRef<LivingWindController | null>(null);
  if (!livingWindControllerRef.current) {
    livingWindControllerRef.current = createLivingWindController(0.32);
  }
  const cloudShadowControllerRef = useRef<CloudShadowController | null>(null);
  if (!cloudShadowControllerRef.current) {
    cloudShadowControllerRef.current = createCloudShadowController();
  }

  const treeArchetypeSet = useMemo<TreeArchetypeGeometrySet>(
    () => createTreeArchetypeGeometrySet(activeTreeLod),
    [activeTreeLod],
  );

  useEffect(() => {
    return () => {
      treeArchetypeSet.dispose();
    };
  }, [treeArchetypeSet]);

  // لول ۶: هندسه‌های تراش‌خورده کوه‌ها، صخره‌ها و قله‌های یخی با نویز چندلایه ریج و رنگ‌بندی ارتفاع/شیب (۰ Draw Call اضافه)
  const stylizedTerrainGeos = useMemo(() => {
    const carveCone = (
      radius: number,
      height: number,
      radialSegs: number,
      heightSegs: number,
      seed: number,
      ridgeStrength: number,
      mode: 'alpine' | 'volcano' | 'rock',
    ) => {
      const geo = new THREE.ConeGeometry(radius, height, radialSegs, heightSegs);
      const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
      const colorArr = new Float32Array(posAttr.count * 3);
      displaceMountainConeVerticesInPlace(
        posAttr.array as Float32Array,
        colorArr,
        radius,
        height,
        seed,
        ridgeStrength,
        { mode },
      );
      posAttr.needsUpdate = true;
      geo.setAttribute('color', new THREE.BufferAttribute(colorArr, 3));
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      return geo;
    };

    const alpineBaseGeo = carveCone(1, 1, 14, 6, 41, 0.34, activeHellLayer ? 'volcano' : 'alpine');
    const alpineCapGeo = carveCone(1, 1, 10, 4, 97, 0.28, 'volcano');
    const icePeakGeo = carveCone(1.15, 2.2, 10, 4, 151, 0.26, 'alpine');

    const rockGeo = new THREE.IcosahedronGeometry(0.76, 1);
    const rockPos = rockGeo.getAttribute('position') as THREE.BufferAttribute;
    const rockCols = new Float32Array(rockPos.count * 3);
    displaceMountainConeVerticesInPlace(
      rockPos.array as Float32Array,
      rockCols,
      0.76,
      1.52,
      211,
      0.28,
      { mode: 'rock' },
    );
    rockPos.needsUpdate = true;
    rockGeo.setAttribute('color', new THREE.BufferAttribute(rockCols, 3));
    rockGeo.computeVertexNormals();
    rockGeo.computeBoundingSphere();

    return { alpineBaseGeo, alpineCapGeo, icePeakGeo, rockGeo };
  }, [activeHellLayer]);

  useEffect(() => {
    return () => {
      stylizedTerrainGeos.alpineBaseGeo.dispose();
      stylizedTerrainGeos.alpineCapGeo.dispose();
      stylizedTerrainGeos.icePeakGeo.dispose();
      stylizedTerrainGeos.rockGeo.dispose();
    };
  }, [stylizedTerrainGeos]);

  const foliageTexSize = resolveFoliageTextureSize(graphicsQuality, layerBudget.isLowSafeMode);

  const forestMaterials = useMemo(() => {
    const ctrl = livingWindControllerRef.current ?? createLivingWindController(0.32);
    livingWindControllerRef.current = ctrl;

    const temperateProfile = TREE_SPECIES_PROFILES.temperate_cypress_plane;
    const alpineProfile = TREE_SPECIES_PROFILES.alpine_pine;
    const palmProfile = TREE_SPECIES_PROFILES.tropical_palm;

    // بافت‌های رویه‌ای کش‌شده برگ استایلیزه با برش آلفا (۰ Draw Call اضافه)
    const cypressAlphaMap = acquireAlphaCutFoliageDataTexture(foliageTexSize, 'cypress');
    const broadleafAlphaMap = acquireAlphaCutFoliageDataTexture(foliageTexSize, 'broadleaf');

    const temperateTrunk = new THREE.MeshStandardMaterial({
      color: temperateProfile.trunkColorHex,
      roughness: temperateProfile.trunkRoughness,
      metalness: 0.02,
      flatShading: true,
    });
    const alpineTrunk = new THREE.MeshStandardMaterial({
      color: alpineProfile.trunkColorHex,
      roughness: alpineProfile.trunkRoughness,
      metalness: 0.02,
      flatShading: true,
    });
    const palmTrunk = new THREE.MeshStandardMaterial({
      color: palmProfile.trunkColorHex,
      roughness: palmProfile.trunkRoughness,
      metalness: 0.02,
      flatShading: true,
    });

    const temperateCanopy = applyLivingWindShaderToMaterial(
      new THREE.MeshStandardMaterial({
        roughness: temperateProfile.canopyRoughness,
        metalness: 0.02,
        vertexColors: true,
        flatShading: true,
        alphaMap: cypressAlphaMap,
        alphaTest: STYLIZED_FOLIAGE_ALPHA_TEST,
        side: THREE.DoubleSide,
      }),
      ctrl,
      {
        mode: 'foliage',
        enabled: isWindShaderEnabled,
        enableSss: livingPhysicsCfg.enableSss,
        baseOffset: temperateProfile.windBaseY,
        topOffset: temperateProfile.windTopY,
        amplitude: temperateProfile.windAmplitude,
      },
    );
    const alpineCanopy = applyLivingWindShaderToMaterial(
      new THREE.MeshStandardMaterial({
        roughness: alpineProfile.canopyRoughness,
        metalness: 0.02,
        vertexColors: true,
        flatShading: true,
        alphaMap: cypressAlphaMap,
        alphaTest: STYLIZED_FOLIAGE_ALPHA_TEST,
        side: THREE.DoubleSide,
      }),
      ctrl,
      {
        mode: 'foliage',
        enabled: isWindShaderEnabled,
        enableSss: livingPhysicsCfg.enableSss,
        baseOffset: alpineProfile.windBaseY,
        topOffset: alpineProfile.windTopY,
        amplitude: alpineProfile.windAmplitude,
      },
    );
    const palmCanopy = applyLivingWindShaderToMaterial(
      new THREE.MeshStandardMaterial({
        roughness: palmProfile.canopyRoughness,
        metalness: 0.02,
        vertexColors: true,
        flatShading: true,
        alphaMap: broadleafAlphaMap,
        alphaTest: STYLIZED_FOLIAGE_ALPHA_TEST,
        side: THREE.DoubleSide,
      }),
      ctrl,
      {
        mode: 'foliage',
        enabled: isWindShaderEnabled,
        enableSss: livingPhysicsCfg.enableSss,
        baseOffset: palmProfile.windBaseY,
        topOffset: palmProfile.windTopY,
        amplitude: palmProfile.windAmplitude,
      },
    );
    const meadowBush = applyLivingWindShaderToMaterial(
      new THREE.MeshStandardMaterial({
        roughness: 0.82,
        metalness: 0.02,
        flatShading: true,
      }),
      ctrl,
      {
        mode: 'grass',
        enabled: isWindShaderEnabled,
        enableFoliageBend: livingPhysicsCfg.enableFoliageBend,
        baseOffset: -0.32,
        topOffset: 0.56,
        amplitude: 0.09,
        maxBend: 1.15,
      },
    );

    return {
      cypressAlphaMap,
      broadleafAlphaMap,
      temperateTrunk,
      alpineTrunk,
      palmTrunk,
      temperateCanopy,
      alpineCanopy,
      palmCanopy,
      meadowBush,
    };
  }, [
    foliageTexSize,
    isWindShaderEnabled,
    livingPhysicsCfg.enableSss,
    livingPhysicsCfg.enableFoliageBend,
  ]);

  useEffect(() => {
    return () => {
      disposeLivingWindMaterial(forestMaterials.temperateTrunk);
      disposeLivingWindMaterial(forestMaterials.alpineTrunk);
      disposeLivingWindMaterial(forestMaterials.palmTrunk);
      disposeLivingWindMaterial(forestMaterials.temperateCanopy);
      disposeLivingWindMaterial(forestMaterials.alpineCanopy);
      disposeLivingWindMaterial(forestMaterials.palmCanopy);
      disposeLivingWindMaterial(forestMaterials.meadowBush);
      releaseAlphaCutFoliageDataTexture(forestMaterials.cypressAlphaMap);
      releaseAlphaCutFoliageDataTexture(forestMaterials.broadleafAlphaMap);
    };
  }, [forestMaterials]);

  // چمنزار و گل‌های وحشی استایلایزد متصل به شیدر باد PBR (حداکثر ۲ InstancedMesh، پاک‌سازی قطعی)
  const meadowResourceBundle = useMemo(() => {
    const ctrl = livingWindControllerRef.current ?? createLivingWindController(0.32);
    livingWindControllerRef.current = ctrl;
    return createMeadowResourceBundle(ctrl, { windEnabled: isWindShaderEnabled });
  }, [isWindShaderEnabled]);

  useEffect(() => {
    return () => {
      meadowResourceBundle.dispose();
    };
  }, [meadowResourceBundle]);

  const meadowScatter = useMemo(() => {
    const exclusions: Array<{ x: number; z: number; radius: number }> = [
      { x: 0, z: 0, radius: 105 },
      { x: LANDMARK_WORLD_X, z: LANDMARK_WORLD_Z, radius: 145 },
      { x: HELL_RIFT_X, z: HELL_RIFT_Z, radius: 95 },
      { x: HELL_GATE_WORLD_X, z: HELL_GATE_WORLD_Z, radius: 130 },
      { x: 240, z: -420, radius: 110 },
    ];
    if (biomeProfile.hasVolcano) {
      exclusions.push({ x: VOLCANO_POS_X, z: VOLCANO_POS_Z, radius: 170 });
    }
    const rivals = rivalCityCenters ?? [];
    for (let i = 0; i < rivals.length; i += 1) {
      exclusions.push({ x: rivals[i].x, z: rivals[i].z, radius: 152 });
    }
    return generateMeadowAndWildflowerTransforms({
      seedKey: seedSkin.id,
      graphicsQuality,
      isLowSafeMode: layerBudget.isLowSafeMode,
      isHellMode: Boolean(activeHellLayer),
      isIranShahr,
      isTownHallLv1,
      biomeTheme: biomeProfile.theme,
      worldSize: WORLD_SIZE,
      waterLevel: biomeProfile.oceanLevel,
      snowLineY: SNOW_LINE_HEIGHT,
      playerVillageX: playerVillagePos.x,
      playerVillageZ: playerVillagePos.z,
      villageClearRadius: 285,
      exclusionCircles: exclusions,
      getGroundY: (vx, vz) => getTerrainHeight(vx, vz, biomeProfile),
      isOnRoad: (vx, vz) => Math.abs(vx) < 38 && vz >= 40 && vz <= 580,
      isInRiver: (vx, vz) => {
        const rv = getRiverInfluenceAt(vx, vz);
        return rv.dist < rv.halfWidth + 14;
      },
      getForestAffinity: (vx, vz) => {
        const bw = getBiomeWeightsAt(vx, vz, biomeProfile);
        return Math.max(bw.forest, 0.25 * (1 - bw.arctic) * (1 - bw.volcanic));
      },
    });
  }, [
    seedSkin.id,
    graphicsQuality,
    layerBudget.isLowSafeMode,
    activeHellLayer,
    isIranShahr,
    isTownHallLv1,
    biomeProfile,
    playerVillagePos.x,
    playerVillagePos.z,
    rivalCityCenters,
  ]);

  useEffect(() => {
    const grassMesh = meadowGrassRef.current;
    if (grassMesh) {
      const items = meadowScatter.grass;
      for (let i = 0; i < items.length; i += 1) {
        const it = items[i];
        _tempObj.position.set(it.x, it.y, it.z);
        _tempObj.rotation.set(0, it.rotationY, 0);
        _tempObj.scale.set(it.scaleX, it.scaleY, it.scaleZ);
        _tempObj.updateMatrix();
        grassMesh.setMatrixAt(i, _tempObj.matrix);
        grassMesh.setColorAt(i, _tempColor.set(it.colorHex));
      }
      grassMesh.count = items.length;
      grassMesh.instanceMatrix.needsUpdate = true;
      if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
      grassMesh.computeBoundingSphere();
      meadowGrassCullRef.current?.captureFromMesh(grassMesh, null, 1.2);
    }

    const flowerMesh = meadowFlowerRef.current;
    if (flowerMesh) {
      const items = meadowScatter.flowers;
      for (let i = 0; i < items.length; i += 1) {
        const it = items[i];
        _tempObj.position.set(it.x, it.y, it.z);
        _tempObj.rotation.set(0, it.rotationY, 0);
        _tempObj.scale.set(it.scaleX, it.scaleY, it.scaleZ);
        _tempObj.updateMatrix();
        flowerMesh.setMatrixAt(i, _tempObj.matrix);
        flowerMesh.setColorAt(i, _tempColor.set(it.colorHex));
      }
      flowerMesh.count = items.length;
      flowerMesh.instanceMatrix.needsUpdate = true;
      if (flowerMesh.instanceColor) flowerMesh.instanceColor.needsUpdate = true;
      flowerMesh.computeBoundingSphere();
      meadowFlowerCullRef.current?.captureFromMesh(flowerMesh, null, 1.0);
    }
  }, [meadowScatter]);

  // لول ۶: دشت گل‌های وحشی استایلیزه با پالت گرم زعفرانی، شقایقی، بنفش و فیروزه‌ای (حداکثر +1 Draw Call)
  const stylizedWildflowers = useMemo(() => {
    const exclusions: Array<{ x: number; z: number; radius: number }> = [
      { x: 0, z: 0, radius: 105 },
      { x: LANDMARK_WORLD_X, z: LANDMARK_WORLD_Z, radius: 145 },
      { x: HELL_RIFT_X, z: HELL_RIFT_Z, radius: 95 },
      { x: HELL_GATE_WORLD_X, z: HELL_GATE_WORLD_Z, radius: 130 },
      { x: 240, z: -420, radius: 110 },
    ];
    if (biomeProfile.hasVolcano) {
      exclusions.push({ x: VOLCANO_POS_X, z: VOLCANO_POS_Z, radius: 170 });
    }
    const rivals = rivalCityCenters ?? [];
    for (let i = 0; i < rivals.length; i += 1) {
      exclusions.push({ x: rivals[i].x, z: rivals[i].z, radius: 152 });
    }
    return generateStylizedWildflowerPlacements({
      seedKey: seedSkin.id,
      graphicsQuality,
      isAutoLite: layerBudget.isLowSafeMode,
      thermalTier,
      isHellMode: Boolean(activeHellLayer),
      isTownHallLv1,
      worldSize: WORLD_SIZE,
      waterLevel: biomeProfile.oceanLevel,
      snowLineY: SNOW_LINE_HEIGHT,
      playerVillageX: playerVillagePos.x,
      playerVillageZ: playerVillagePos.z,
      villageClearRadius: 285,
      exclusionCircles: exclusions,
      getGroundY: (vx, vz) => getTerrainHeight(vx, vz, biomeProfile),
      isOnRoad: (vx, vz) => Math.abs(vx) < 42 && vz >= 40 && vz <= 580,
      isInRiver: (vx, vz) => {
        const rv = getRiverInfluenceAt(vx, vz);
        return rv.dist < rv.halfWidth + 16;
      },
    });
  }, [
    seedSkin.id,
    graphicsQuality,
    layerBudget.isLowSafeMode,
    thermalTier,
    activeHellLayer,
    isTownHallLv1,
    biomeProfile,
    playerVillagePos.x,
    playerVillagePos.z,
    rivalCityCenters,
  ]);

  useEffect(() => {
    const wfMesh = stylizedWildflowerRef.current;
    if (!wfMesh) return;
    for (let i = 0; i < stylizedWildflowers.length; i += 1) {
      const it = stylizedWildflowers[i];
      _tempObj.position.set(it.x, it.y, it.z);
      _tempObj.rotation.set(0, it.rotationY, 0);
      _tempObj.scale.set(it.scaleX, it.scaleY, it.scaleZ);
      _tempObj.updateMatrix();
      wfMesh.setMatrixAt(i, _tempObj.matrix);
      wfMesh.setColorAt(i, _tempColor.set(it.colorHex));
    }
    wfMesh.count = stylizedWildflowers.length;
    wfMesh.instanceMatrix.needsUpdate = true;
    if (wfMesh.instanceColor) wfMesh.instanceColor.needsUpdate = true;
    wfMesh.computeBoundingSphere();
  }, [stylizedWildflowers]);

  // Cached singleton Procedural PBR surface maps (terrain + steep cliff rock for slope splatting)
  const terrainPbrKind =
    biomeProfile.theme === 'desert' ? 'terrain_sand_desert' : 'terrain_earth_grass';
  const terrainPbrSet = useMemo(
    () =>
      getProceduralPbrTextureSet(terrainPbrKind, graphicsQuality, {
        isAutoLite: layerBudget.isLowSafeMode,
      }),
    [terrainPbrKind, graphicsQuality, layerBudget.isLowSafeMode],
  );
  const cliffRockPbrSet = useMemo(
    () =>
      getProceduralPbrTextureSet('terrain_rock_cliff', graphicsQuality, {
        isAutoLite: layerBudget.isLowSafeMode,
      }),
    [graphicsQuality, layerBudget.isLowSafeMode],
  );
  const terrainNormalScale = useMemo(
    () => new THREE.Vector2(terrainPbrSet.normalScale, terrainPbrSet.normalScale),
    [terrainPbrSet.normalScale],
  );
  const terrainSlopeSplatMode = activeHellLayer
    ? 0
    : layerBudget.isLowSafeMode || graphicsQuality === 'low' || graphicsQuality === 'medium'
      ? 1
      : 2;

  const terrainGeometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(
      WORLD_SIZE,
      WORLD_SIZE,
      terrainSegments,
      terrainSegments,
    );
    geo.rotateX(-Math.PI / 2);

    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    const count = posAttr.count;
    const colors = new Float32Array(count * 3);

    const meadowSunlit = new THREE.Color('#6e9846').lerp(new THREE.Color(seedSkin.primaryColor), 0.08);
    const meadowRich = new THREE.Color('#517a36').lerp(new THREE.Color(seedSkin.primaryColor), 0.08);
    const woodlandHill = new THREE.Color('#3c5e2c').lerp(new THREE.Color(seedSkin.accentColor), 0.08);
    const riverLush = new THREE.Color('#4a7c38');
    const riverBedColor = new THREE.Color('#2d6e8e');

    const desertLow = new THREE.Color('#b8763e');
    const desertHigh = new THREE.Color('#d99b4e').lerp(new THREE.Color('#c88a42'), 0.35);

    const arcticValley = new THREE.Color('#809499');
    const arcticSnow = new THREE.Color('#dce6ec');
    const alpineRock = new THREE.Color('#7a756b');
    const alpineSnowCap = new THREE.Color('#eef2f6');

    const volcanicAsh = new THREE.Color('#2a2523');
    const volcanicGlow = new THREE.Color('#8c3a1a');

    const beachSand = new THREE.Color('#c8b07a').lerp(new THREE.Color('#a68f5c'), 0.2);
    const deepSeaFloor = new THREE.Color('#2d6e8e').lerp(new THREE.Color('#163c52'), 0.45);
    const roadColor = new THREE.Color('#9c8460');

    const desertTmp = new THREE.Color();
    const arcticTmp = new THREE.Color();
    const volcanicTmp = new THREE.Color();
    const hellLow = activeHellLayer ? new THREE.Color(activeHellLayer.groundLowColor) : null;
    const hellHigh = activeHellLayer ? new THREE.Color(activeHellLayer.groundHighColor) : null;
    const hellLava = activeHellLayer ? new THREE.Color(activeHellLayer.lavaColor) : null;
    const hellShore = activeHellLayer ? new THREE.Color(activeHellLayer.fireColor) : null;

    for (let i = 0; i < count; i += 1) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const rawH = getTerrainHeight(vx, vz, biomeProfile);
      const edgeChebyshev = Math.max(Math.abs(vx), Math.abs(vz));
      const edgeTaper = smoothstep(WORLD_SIZE * 0.43, WORLD_SIZE * 0.495, edgeChebyshev);
      const h = THREE.MathUtils.lerp(rawH, biomeProfile.oceanLevel - 4.5, edgeTaper);
      posAttr.setY(i, h);

      const weights = getBiomeWeightsAt(vx, vz, biomeProfile);
      const riverInfo = getRiverInfluenceAt(vx, vz);
      const hNorm = Math.max(0, Math.min(1, (h + 14) / 48));
      const organicPatch =
        (Math.sin(vx * 0.032 + vz * 0.021) * Math.cos(vz * 0.029 - vx * 0.018) + 1) * 0.5;

      if (hellLow && hellHigh && hellLava && hellShore) {
        const crackWave =
          (Math.sin(vx * 0.034 + vz * 0.012) * Math.cos(vz * 0.031 - vx * 0.014) + 1) * 0.5;
        _tempColor.copy(hellLow).lerp(hellHigh, hNorm);
        if (crackWave > 0.72) {
          _tempColor.lerp(hellLava, (crackWave - 0.72) * 1.45);
        }
        if (h < biomeProfile.oceanLevel + 4.5) {
          const shoreRatio = Math.max(0, Math.min(1, (biomeProfile.oceanLevel + 4.5 - h) / 11));
          _tempColor.lerp(hellShore, shoreRatio * 0.65);
        }
      } else {
        // پایه رنگ چمن‌زار آفتاب‌خورده و تپه‌های جنگلی زیتونی در کل سیاره
        if (hNorm < 0.48) {
          _tempColor.copy(meadowRich).lerp(meadowSunlit, Math.min(1, hNorm / 0.48 * 0.72 + organicPatch * 0.28));
        } else {
          _tempColor.copy(meadowSunlit).lerp(woodlandHill, Math.min(1, (hNorm - 0.48) / 0.52 * 0.82 + organicPatch * 0.18));
        }

        // ترکیب رنگ شن گرم بیابان
        if (weights.desert > 0.01) {
          desertTmp.copy(desertLow).lerp(desertHigh, Math.min(1, hNorm * 0.9 + organicPatch * 0.22));
          _tempColor.lerp(desertTmp, Math.min(1, weights.desert));
        }

        // ترکیب رنگ خاکستر و سنگ‌های گدازه‌ای آتشفشان
        if (weights.volcanic > 0.01) {
          const fissure = (Math.sin(vx * 0.028) * Math.cos(vz * 0.028) + 1) * 0.5;
          volcanicTmp
            .copy(volcanicAsh)
            .lerp(volcanicGlow, fissure * (0.28 + biomeProfile.volcanicBias * 0.34));
          _tempColor.lerp(volcanicTmp, Math.min(1, weights.volcanic));
        }

        // ترکیب رنگ توندرا و برف طبیعی قطب شمال بدون سفیدی خیره‌کننده
        if (weights.arctic > 0.01) {
          arcticTmp.copy(arcticValley).lerp(arcticSnow, Math.min(1, 0.28 + hNorm * 0.58 + organicPatch * 0.14));
          _tempColor.lerp(arcticTmp, Math.min(1, weights.arctic));
        }

        // صخره فرسوده‌شده کوهستانی در ارتفاعات میانی و پوشش برف طبیعی روی قله‌های مرتفع
        if (h > 28) {
          const rockFactor = smoothstep(28, 52, h);
          _tempColor.lerp(alpineRock, rockFactor * 0.84);
        }
        const localSnowLine = SNOW_LINE_HEIGHT - weights.arctic * 20;
        if (h > localSnowLine - 12) {
          const snowFactor = smoothstep(localSnowLine - 12, localSnowLine + 10, h);
          _tempColor.lerp(alpineSnowCap, snowFactor * 0.92);
        }

        // سرسبزی سواحل رودخانه و بستر عمیق طبیعی رود
        if (riverInfo.bankBlend > 0.02 && h < localSnowLine - 6) {
          _tempColor.lerp(riverLush, riverInfo.bankBlend * 0.48);
          if (riverInfo.inChannel) {
            _tempColor.lerp(riverBedColor, 0.72);
          }
        }

        // ساحل شنی گرم و بستر عمیق دریا در بخش‌های کم‌ارتفاع
        if (h < biomeProfile.oceanLevel + 4.8) {
          const shoreRatio = Math.max(0, Math.min(1, (biomeProfile.oceanLevel + 4.8 - h) / 12));
          if (h > biomeProfile.oceanLevel - 1.8) {
            _tempColor.lerp(beachSand, shoreRatio * 0.75);
          } else {
            _tempColor.lerp(deepSeaFloor, Math.min(1, 0.52 + shoreRatio * 0.48));
          }
        }
      }

      // جاده خاکی گرم بین دهکده جنوبی و مرکز نقشه
      if (!hellLow && Math.abs(vx) < 22 && vz >= 80 && vz <= 560 && h > biomeProfile.oceanLevel + 2.5) {
        const roadBlend = (1 - Math.abs(vx) / 22) * 0.52;
        _tempColor.lerp(roadColor, roadBlend);
      }

      colors[i * 3] = _tempColor.r;
      colors[i * 3 + 1] = _tempColor.g;
      colors[i * 3 + 2] = _tempColor.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    posAttr.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();

    return geo;
  }, [
    terrainSegments,
    seedSkin.primaryColor,
    seedSkin.accentColor,
    biomeProfile,
    activeHellLayer?.layerNumber,
    activeHellLayer?.groundLowColor,
    activeHellLayer?.groundHighColor,
    activeHellLayer?.lavaColor,
    activeHellLayer?.fireColor,
  ]);

  const terrainBaselineSnapshot = useMemo(
    () => captureGeometryBaselineSnapshot(terrainGeometry),
    [terrainGeometry],
  );

  useEffect(() => {
    const terrainMesh = terrainMeshRef.current;
    // Scale BVH leaf size to mobile graphics quality for fast build/refit without lag
    const maxLeafTris = graphicsQuality === 'low' ? 16 : graphicsQuality === 'high' ? 10 : 12;
    attachTerrainBvhToMesh(terrainMesh, terrainGeometry, { maxLeafTris });
    onTerrainGeometryReady?.(terrainGeometry, terrainBaselineSnapshot);
    return () => {
      disposeTerrainBoundsTree(terrainGeometry, terrainMesh);
      onTerrainGeometryReady?.(null, null);
      terrainGeometry.dispose();
    };
  }, [graphicsQuality, onTerrainGeometryReady, terrainBaselineSnapshot, terrainGeometry]);

  const scatterTransforms = useMemo(() => {
    const rocks: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; ry: number; color: string }> = [];
    const crystals: Array<{ x: number; y: number; z: number; s: number; ry: number; color: string }> = [];
    type TreeScatterItem = {
      x: number;
      y: number;
      z: number;
      s: number;
      maxScale: number;
      ry: number;
      color: string;
      threshold: number;
    };
    const temperateTrees: TreeScatterItem[] = [];
    const alpinePineTrees: TreeScatterItem[] = [];
    const tropicalPalmTrees: TreeScatterItem[] = [];
    const meadowBushes: Array<{ x: number; y: number; z: number; s: number; ry: number; color: string; threshold: number }> = [];
    const icePeaks: Array<{ x: number; y: number; z: number; sx: number; sy: number; ry: number; color: string }> = [];
    const alpineCrags: Array<{ x: number; y: number; z: number; sx: number; sy: number; ry: number }> = [];

    const neutralRockBase = tintColor(seedSkin.primaryColor, '#475569', 0.78);
    const desertRockPalette = ['#ea580c', '#f97316', '#d97706'];
    const temperatePalette = TREE_SPECIES_PROFILES.temperate_cypress_plane.canopyPalette;
    const alpinePalette = TREE_SPECIES_PROFILES.alpine_pine.canopyPalette;
    const palmPalette = TREE_SPECIES_PROFILES.tropical_palm.canopyPalette;
    const meadowPalette = ['#22c55e', '#4ade80', '#84cc16', '#10b981', '#a3e635'];
    const icePalette = ['#e0f2fe', '#bae6fd', '#7dd3fc'];
    const scatterScale = layerBudget.terrainScatterBudgetScale;
    const baseTemperateCap = Math.max(18, Math.round((130 * biomeProfile.forestBias + 32) * scatterScale));
    const maxTemperateCap = baseTemperateCap + Math.round(150 * scatterScale);
    const baseAlpineCap = Math.max(20, Math.round((155 * biomeProfile.forestBias + 34) * scatterScale));
    const maxAlpineCap = baseAlpineCap + Math.round(170 * scatterScale);
    const basePalmCap = Math.max(12, Math.round((65 * biomeProfile.forestBias + 22) * scatterScale));
    const maxPalmCap = basePalmCap + Math.round(90 * scatterScale);
    const rockCap = Math.max(32, Math.round(150 * scatterScale));
    const bushCap = Math.max(48, Math.round(320 * scatterScale));
    const crystalCap = Math.max(16, Math.round(64 * scatterScale));
    const icePeakCap = Math.max(18, Math.round((biomeProfile.theme === 'arctic' ? 88 : 50) * scatterScale));

    const nativeCities = getPlanetEcosystem(seedSkin.id).nativeCities;
    const effectiveRivalCities: Array<{ x: number; z: number }> =
      rivalCityCenters && rivalCityCenters.length > 0
        ? rivalCityCenters.map((c) => ({ x: c.x, z: c.z }))
        : nativeCities.map((city) => ({ x: city.position.x * 24, z: city.position.z * 21 }));

    // صخره‌ها و قله‌های سه‌بعدی برفی روی رشته‌کوه‌های مرتفع (Snow-Capped Alpine Crags)
    const cragsPerPeak = layerBudget.isLowSafeMode ? 3 : 7;
    ALPINE_PEAKS.forEach((peak, pIdx) => {
      for (let k = 0; k < cragsPerPeak; k += 1) {
        const ang = (k / cragsPerPeak) * Math.PI * 2 + pIdx * 0.9;
        const dist = k === 0 ? 0 : 28 + seededRandom(pIdx * 31 + k * 13) * (peak.radius * 0.36);
        const cx = peak.x + Math.cos(ang) * dist;
        const cz = peak.z + Math.sin(ang) * dist;
        const cy = getTerrainHeight(cx, cz, biomeProfile);
        if (cy < SNOW_LINE_HEIGHT - 16) continue;
        const sx = (k === 0 ? 48 : 26 + seededRandom(pIdx * 19 + k * 7) * 20);
        const sy = (k === 0 ? 64 : 34 + seededRandom(pIdx * 23 + k * 11) * 26);
        alpineCrags.push({
          x: cx,
          y: cy - 8,
          z: cz,
          sx,
          sy,
          ry: seededRandom(pIdx * 41 + k * 5) * Math.PI * 2,
        });
      }
    });

    const maxScatterLoops = layerBudget.terrainScatterLoopCount;
    for (let i = 0; i < maxScatterLoops; i += 1) {
      const rx = (seededRandom(i * 19 + 3) - 0.5) * 2040;
      const rz = (seededRandom(i * 37 + 9) - 0.5) * 2040;

      const distSouth = Math.hypot(rx - playerVillagePos.x, rz - playerVillagePos.z);
      const distCenter = Math.hypot(rx, rz);
      const distLandmark = Math.hypot(rx - LANDMARK_WORLD_X, rz - LANDMARK_WORLD_Z);
      const distVolcano = Math.hypot(rx - VOLCANO_POS_X, rz - VOLCANO_POS_Z);
      const distHellRift = Math.hypot(rx - HELL_RIFT_X, rz - HELL_RIFT_Z);
      const distHellGate = Math.hypot(rx - HELL_GATE_WORLD_X, rz - HELL_GATE_WORLD_Z);
      const distHellThrone = Math.hypot(rx - 240, rz + 420);
      let minRivalCityDist = Infinity;
      for (let cIdx = 0; cIdx < effectiveRivalCities.length; cIdx += 1) {
        const rc = effectiveRivalCities[cIdx];
        const d = Math.hypot(rx - rc.x, rz - rc.z);
        if (d < minRivalCityDist) minRivalCityDist = d;
      }
      const nearNativeCity = minRivalCityDist < 148;
      const onRoad = Math.abs(rx) < 36 && rz >= 40 && rz <= 580;
      const riverInfo = getRiverInfluenceAt(rx, rz);

      if (
        distSouth < 275 ||
        distCenter < 95 ||
        distLandmark < 145 ||
        distHellRift < 85 ||
        distHellGate < 125 ||
        distHellThrone < 105 ||
        (biomeProfile.hasVolcano && distVolcano < 165) ||
        nearNativeCity ||
        onRoad ||
        riverInfo.dist < riverInfo.halfWidth + 16
      ) {
        continue;
      }

      const ry = getTerrainHeight(rx, rz, biomeProfile);
      // قرار ندادن درخت و صخره زیر سطح آب اقیانوس/دریاچه یا روی قله‌های برفی بسیار بلند
      if (ry < biomeProfile.oceanLevel + 3.2 || ry > SNOW_LINE_HEIGHT + 4) continue;

      // نرمال‌سازی و مهار مقیاس درختان و صخره‌ها در حاشیه شهرهای رقیب و دهکده بازیکن
      // تا هیچ تک‌درخت کاج یا صخره‌ای هرگز از قلعه، معبد یا دیوار شهر بزرگ‌تر دیده نشود
      const rivalHaloFactor = smoothstep(148, 360, minRivalCityDist);
      const villageHaloFactor = smoothstep(275, 430, distSouth);
      const proximityBlend = Math.min(rivalHaloFactor, villageHaloFactor);
      const settlementPropScaleClamp = 0.46 + 0.54 * proximityBlend;

      const w = getBiomeWeightsAt(rx, rz, biomeProfile);

      // ۱. کوه‌های یخی کریستالی در قطب شمال
      if (w.arctic > 0.45 && icePeaks.length < icePeakCap) {
        const sc = Math.min(14.5, (0.85 + seededRandom(i * 17 + 4) * 1.45) * 7.2 * settlementPropScaleClamp);
        icePeaks.push({
          x: rx,
          y: ry,
          z: rz,
          sx: sc * (0.75 + seededRandom(i + 8) * 0.45),
          sy: sc * (1.2 + seededRandom(i + 12) * 0.85),
          ry: seededRandom(i * 31 + 3) * Math.PI * 2,
          color: icePalette[i % icePalette.length],
        });
        continue;
      }

      // ۲. صخره‌های نارنجی بیابانی در بیابان (مهارشده در پیرامون شهرها؛ واحه‌های کنار رودخانه آزاد می‌مانند)
      if (w.desert > 0.42 && riverInfo.bankBlend <= 0.12 && rocks.length < rockCap) {
        const sc = Math.min(9.2, (0.55 + seededRandom(i * 23 + 5) * 0.95) * 5.8 * settlementPropScaleClamp);
        rocks.push({
          x: rx,
          y: ry,
          z: rz,
          sx: sc * (0.85 + seededRandom(i + 2) * 0.4),
          sy: Math.min(9.5, sc * (0.65 + seededRandom(i + 4) * 0.55)),
          sz: sc * (0.85 + seededRandom(i + 6) * 0.4),
          ry: seededRandom(i * 41 + 11) * Math.PI * 2,
          color: desertRockPalette[i % desertRockPalette.length],
        });
        continue;
      }

      // ۳. درختان سه‌بعدی شاخه‌دار (سرو-چنار ایران‌شهر، کاج کوهستانی سردسیری، نخل واحه گرمسیری) و بوته‌های دشت
      if (
        (w.forest > 0.22 || riverInfo.bankBlend > 0.12) &&
        ry > biomeProfile.oceanLevel + 3.8 &&
        ry < SNOW_LINE_HEIGHT - 10
      ) {
        const maxTreeScale = 4.9 + 3.1 * proximityBlend;
        const rawTreeScale = (0.62 + seededRandom(i * 29 + 2) * 0.46) * 6.4;
        const treeScale = Math.min(maxTreeScale, rawTreeScale * settlementPropScaleClamp);
        const yaw = seededRandom(i * 43 + 7) * Math.PI * 2;
        const species = resolveTreeSpeciesForPlacement({
          isIranShahr,
          biomeTheme: biomeProfile.theme,
          elevationY: ry,
          oceanLevel: biomeProfile.oceanLevel,
          snowLineY: SNOW_LINE_HEIGHT,
          arcticWeight: w.arctic,
          desertWeight: w.desert,
          forestWeight: w.forest,
          riverBankBlend: riverInfo.bankBlend,
          sampleIndex: i,
        });

        if (species === 'temperate_cypress_plane' && temperateTrees.length < maxTemperateCap) {
          const isExtra = temperateTrees.length >= baseTemperateCap;
          const extraRatio = isExtra
            ? (temperateTrees.length - baseTemperateCap) / Math.max(1, maxTemperateCap - baseTemperateCap)
            : 0;
          temperateTrees.push({
            x: rx,
            y: ry,
            z: rz,
            s: treeScale * 0.96,
            maxScale: maxTreeScale * 0.96,
            ry: yaw,
            color: temperatePalette[i % temperatePalette.length],
            threshold: isExtra ? 0.12 + extraRatio * 0.85 : 0,
          });
          continue;
        }
        if (species === 'alpine_pine' && alpinePineTrees.length < maxAlpineCap) {
          const isExtra = alpinePineTrees.length >= baseAlpineCap;
          const extraRatio = isExtra
            ? (alpinePineTrees.length - baseAlpineCap) / Math.max(1, maxAlpineCap - baseAlpineCap)
            : 0;
          alpinePineTrees.push({
            x: rx,
            y: ry,
            z: rz,
            s: treeScale,
            maxScale: maxTreeScale,
            ry: yaw,
            color: alpinePalette[i % alpinePalette.length],
            threshold: isExtra ? 0.12 + extraRatio * 0.85 : 0,
          });
          continue;
        }
        if (species === 'tropical_palm' && tropicalPalmTrees.length < maxPalmCap) {
          const isExtra = tropicalPalmTrees.length >= basePalmCap;
          const extraRatio = isExtra
            ? (tropicalPalmTrees.length - basePalmCap) / Math.max(1, maxPalmCap - basePalmCap)
            : 0;
          tropicalPalmTrees.push({
            x: rx,
            y: ry,
            z: rz,
            s: treeScale * 0.95,
            maxScale: maxTreeScale * 0.96,
            ry: yaw,
            color: palmPalette[i % palmPalette.length],
            threshold: isExtra ? 0.12 + extraRatio * 0.85 : 0,
          });
          continue;
        }
        if (meadowBushes.length < bushCap) {
          meadowBushes.push({
            x: rx,
            y: ry,
            z: rz,
            s: Math.min(5.2, (0.58 + seededRandom(i * 31 + 5) * 0.62) * 5.2 * settlementPropScaleClamp),
            ry: yaw,
            color: meadowPalette[i % meadowPalette.length],
            threshold: 0.1 + (meadowBushes.length / bushCap) * 0.9,
          });
          continue;
        }
      }

      // ۴. کریستال‌ها و صخره‌های عمومی (مقیاس نرمال‌سازی‌شده در کنار شهرها)
      if ((i % 5 === 0 || w.volcanic > 0.45) && crystals.length < crystalCap) {
        crystals.push({
          x: rx,
          y: ry,
          z: rz,
          s: Math.min(7.8, (0.65 + seededRandom(i * 13 + 7) * 0.95) * 6.4 * settlementPropScaleClamp),
          ry: seededRandom(i * 29 + 1) * Math.PI * 2,
          color: w.volcanic > 0.45 ? '#f97316' : i % 2 === 0 ? seedSkin.primaryColor : seedSkin.accentColor,
        });
      } else if (rocks.length < rockCap) {
        const baseScale = Math.min(8.4, (0.52 + seededRandom(i * 23 + 5) * 0.88) * 5.8 * settlementPropScaleClamp);
        rocks.push({
          x: rx,
          y: ry,
          z: rz,
          sx: baseScale * (0.85 + seededRandom(i + 2) * 0.4),
          sy: Math.min(8.6, baseScale * (0.52 + seededRandom(i + 4) * 0.48)),
          sz: baseScale * (0.85 + seededRandom(i + 6) * 0.4),
          ry: seededRandom(i * 41 + 11) * Math.PI * 2,
          color: w.volcanic > 0.45 ? '#292524' : neutralRockBase,
        });
      }
    }

    return {
      rocks,
      crystals,
      temperateTrees,
      alpinePineTrees,
      tropicalPalmTrees,
      meadowBushes,
      icePeaks,
      alpineCrags,
    };
  }, [
    seedSkin.id,
    seedSkin.primaryColor,
    seedSkin.accentColor,
    biomeProfile,
    isIranShahr,
    playerVillagePos.x,
    playerVillagePos.z,
    rivalCityCenters,
    layerBudget.isLowSafeMode,
    layerBudget.terrainScatterBudgetScale,
    layerBudget.terrainScatterLoopCount,
  ]);

  const scatterObstacles = useMemo<CollisionCircle[]>(() => {
    const list: CollisionCircle[] = [];
    scatterTransforms.rocks.forEach((r, idx) => {
      list.push({
        id: `sc_rock_${idx}`,
        x: r.x,
        z: r.z,
        radius: Math.max(r.sx, r.sz) * 0.56,
      });
    });
    scatterTransforms.crystals.forEach((c, idx) => {
      list.push({
        id: `sc_crys_${idx}`,
        x: c.x,
        z: c.z,
        radius: c.s * 0.44,
      });
    });
    scatterTransforms.icePeaks.forEach((p, idx) => {
      list.push({
        id: `sc_ice_${idx}`,
        x: p.x,
        z: p.z,
        radius: p.sx * 0.85,
      });
    });
    scatterTransforms.temperateTrees.forEach((t, idx) => {
      if (t.threshold <= 0) {
        list.push({
          id: `sc_temp_${idx}`,
          x: t.x,
          z: t.z,
          radius: t.s * 0.3,
        });
      }
    });
    scatterTransforms.alpinePineTrees.forEach((t, idx) => {
      if (t.threshold <= 0) {
        list.push({
          id: `sc_pine_${idx}`,
          x: t.x,
          z: t.z,
          radius: t.s * 0.3,
        });
      }
    });
    scatterTransforms.tropicalPalmTrees.forEach((t, idx) => {
      if (t.threshold <= 0) {
        list.push({
          id: `sc_palm_${idx}`,
          x: t.x,
          z: t.z,
          radius: t.s * 0.28,
        });
      }
    });
    return list;
  }, [scatterTransforms]);

  useEffect(() => {
    onScatterObstaclesReady?.(scatterObstacles);
  }, [onScatterObstaclesReady, scatterObstacles]);

  useEffect(() => {
    const rockMesh = rockMeshRef.current;
    if (rockMesh) {
      scatterTransforms.rocks.forEach((item, idx) => {
        _tempObj.position.set(item.x, item.y + item.sy * 0.28, item.z);
        _tempObj.rotation.set(0.15, item.ry, 0.1);
        _tempObj.scale.set(item.sx, item.sy, item.sz);
        _tempObj.updateMatrix();
        rockMesh.setMatrixAt(idx, _tempObj.matrix);
        rockMesh.setColorAt(idx, _tempColor.set(item.color));
      });
      rockMesh.count = scatterTransforms.rocks.length;
      rockMesh.instanceMatrix.needsUpdate = true;
      if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
      rockMesh.computeBoundingSphere();
    }

    const crystalMesh = crystalMeshRef.current;
    if (crystalMesh) {
      scatterTransforms.crystals.forEach((item, idx) => {
        _tempObj.position.set(item.x, item.y + item.s * 0.72, item.z);
        _tempObj.rotation.set(0.08, item.ry, -0.06);
        _tempObj.scale.set(item.s * 0.42, item.s * 1.5, item.s * 0.42);
        _tempObj.updateMatrix();
        crystalMesh.setMatrixAt(idx, _tempObj.matrix);
        crystalMesh.setColorAt(idx, _tempColor.set(item.color));
      });
      crystalMesh.count = scatterTransforms.crystals.length;
      crystalMesh.instanceMatrix.needsUpdate = true;
      if (crystalMesh.instanceColor) crystalMesh.instanceColor.needsUpdate = true;
      crystalMesh.computeBoundingSphere();
    }

    const applySpeciesInstances = (
      items: ReadonlyArray<{
        x: number;
        y: number;
        z: number;
        s: number;
        maxScale: number;
        ry: number;
        color: string;
        threshold: number;
      }>,
      trunkMesh: THREE.InstancedMesh | null,
      canopyMesh: THREE.InstancedMesh | null,
      cullHandle: InstancedCullingLayerHandle | null,
      natureLevel: number,
      baseScaleBoost: number,
      assignColors: boolean,
    ) => {
      if (!trunkMesh || !canopyMesh) return;
      for (let idx = 0; idx < items.length; idx += 1) {
        const t = items[idx];
        const factor =
          t.threshold <= 0
            ? baseScaleBoost
            : smoothstep(t.threshold - 0.08, t.threshold + 0.16, natureLevel) *
              (0.92 + natureLevel * 0.22);
        const s = factor > 0.01 ? Math.min(t.maxScale, t.s * factor) : 0.0001;
        const yPos = factor > 0.01 ? t.y - 0.04 * s : -400;
        _tempObj.position.set(t.x, yPos, t.z);
        _tempObj.rotation.set(0, t.ry, 0);
        _tempObj.scale.set(s, s, s);
        _tempObj.updateMatrix();
        trunkMesh.setMatrixAt(idx, _tempObj.matrix);
        canopyMesh.setMatrixAt(idx, _tempObj.matrix);
        if (assignColors) {
          canopyMesh.setColorAt(idx, _tempColor.set(t.color));
        }
      }
      trunkMesh.count = items.length;
      canopyMesh.count = items.length;
      trunkMesh.instanceMatrix.needsUpdate = true;
      canopyMesh.instanceMatrix.needsUpdate = true;
      if (assignColors && canopyMesh.instanceColor) canopyMesh.instanceColor.needsUpdate = true;
      if (assignColors) {
        trunkMesh.computeBoundingSphere();
        canopyMesh.computeBoundingSphere();
      }
      cullHandle?.captureFromMesh(trunkMesh, canopyMesh, 2.8);
    };

    const applyForestInstances = (natureLevel: number) => {
      const baseScaleBoost = 1 + natureLevel * 0.25;
      applySpeciesInstances(
        scatterTransforms.temperateTrees,
        temperateTrunkRef.current,
        temperateCanopyRef.current,
        temperateCullRef.current,
        natureLevel,
        baseScaleBoost,
        true,
      );
      applySpeciesInstances(
        scatterTransforms.alpinePineTrees,
        alpinePineTrunkRef.current,
        alpinePineCanopyRef.current,
        alpinePineCullRef.current,
        natureLevel,
        baseScaleBoost,
        true,
      );
      applySpeciesInstances(
        scatterTransforms.tropicalPalmTrees,
        tropicalPalmTrunkRef.current,
        tropicalPalmCanopyRef.current,
        tropicalPalmCullRef.current,
        natureLevel,
        baseScaleBoost,
        true,
      );

      const meadow = meadowBushRef.current;
      if (meadow) {
        scatterTransforms.meadowBushes.forEach((b, idx) => {
          const factor = smoothstep(b.threshold - 0.08, b.threshold + 0.16, natureLevel);
          const s = factor > 0.01 ? b.s * factor * (0.9 + natureLevel * 0.25) : 0.0001;
          const yPos = factor > 0.01 ? b.y + s * 0.28 : -400;
          _tempObj.position.set(b.x, yPos, b.z);
          _tempObj.rotation.set(0, b.ry, 0);
          _tempObj.scale.set(s * 1.15, s * 0.72, s * 1.15);
          _tempObj.updateMatrix();
          meadow.setMatrixAt(idx, _tempObj.matrix);
          meadow.setColorAt(idx, _tempColor.set(b.color));
        });
        meadow.count = scatterTransforms.meadowBushes.length;
        meadow.instanceMatrix.needsUpdate = true;
        if (meadow.instanceColor) meadow.instanceColor.needsUpdate = true;
        meadow.computeBoundingSphere();
        meadowBushCullRef.current?.captureFromMesh(meadow, null, 1.0);
      }
    };

    applyForestInstances(natureAnimRef.current);
    lastForestScaleAppliedRef.current = natureAnimRef.current;

    const iceMesh = icePeakRef.current;
    if (iceMesh) {
      scatterTransforms.icePeaks.forEach((peak, idx) => {
        _tempObj.position.set(peak.x, peak.y + peak.sy * 0.9, peak.z);
        _tempObj.rotation.set(0.05, peak.ry, -0.04);
        _tempObj.scale.set(peak.sx, peak.sy, peak.sx);
        _tempObj.updateMatrix();
        iceMesh.setMatrixAt(idx, _tempObj.matrix);
        iceMesh.setColorAt(idx, _tempColor.set(peak.color));
      });
      iceMesh.count = scatterTransforms.icePeaks.length;
      iceMesh.instanceMatrix.needsUpdate = true;
      if (iceMesh.instanceColor) iceMesh.instanceColor.needsUpdate = true;
      iceMesh.computeBoundingSphere();
    }

    const alpineBase = alpineBaseRef.current;
    const alpineSnow = alpineSnowCapRef.current;
    if (alpineBase && alpineSnow) {
      scatterTransforms.alpineCrags.forEach((crag, idx) => {
        // بدنه صخره‌ای کوه
        _tempObj.position.set(crag.x, crag.y + crag.sy * 0.46, crag.z);
        _tempObj.rotation.set(0, crag.ry, 0);
        _tempObj.scale.set(crag.sx, crag.sy, crag.sx);
        _tempObj.updateMatrix();
        alpineBase.setMatrixAt(idx, _tempObj.matrix);

        // کلاهک سفید برفی روی نوک قله (Snow Cap)
        _tempObj.position.set(crag.x, crag.y + crag.sy * 0.78, crag.z);
        _tempObj.rotation.set(0, crag.ry, 0);
        _tempObj.scale.set(crag.sx * 0.48, crag.sy * 0.44, crag.sx * 0.48);
        _tempObj.updateMatrix();
        alpineSnow.setMatrixAt(idx, _tempObj.matrix);
      });
      alpineBase.count = scatterTransforms.alpineCrags.length;
      alpineSnow.count = scatterTransforms.alpineCrags.length;
      alpineBase.instanceMatrix.needsUpdate = true;
      alpineSnow.instanceMatrix.needsUpdate = true;
      alpineBase.computeBoundingSphere();
      alpineSnow.computeBoundingSphere();
    }
  }, [scatterTransforms]);

  const waterMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const hellLavaTexture = useMemo(() => {
    if (!activeHellLayer || typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = tintColor(activeHellLayer.lavaColor, '#160607', 0.55);
    ctx.fillRect(0, 0, 256, 256);

    // رگه‌ها و حوضچه‌های گدازه مذاب درخشان روی سطح دریاچه جهنم
    for (let i = 0; i < 42; i += 1) {
      const cx = seededRandom(i * 19 + 5) * 256;
      const cy = seededRandom(i * 31 + 11) * 256;
      const r = 16 + seededRandom(i * 13 + 7) * 34;
      const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
      grad.addColorStop(0, activeHellLayer.accentColor);
      grad.addColorStop(0.42, activeHellLayer.fireColor);
      grad.addColorStop(0.78, `${activeHellLayer.lavaColor}88`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 16);
    tex.needsUpdate = true;
    return tex;
  }, [activeHellLayer]);

  useEffect(() => {
    return () => {
      hellLavaTexture?.dispose();
    };
  }, [hellLavaTexture]);

  const baseLiquidLevel =
    biomeProfile.oceanLevel + (activeHellLayer ? (activeHellLayer.layerNumber === 8 ? 2.4 : 1.1) : 0);

  // Stylized WebGL/GLSL water material + compact 128x128 coastline depth/foam map (0 extra draw calls)
  const waterQualityTier = layerBudget.isLowSafeMode ? 'low' : graphicsQuality;
  const adaptiveWaterGeo = useMemo<THREE.BufferGeometry | null>(() => {
    if (activeHellLayer) return null;
    const segs =
      waterQualityTier === 'high' ? 80 : waterQualityTier === 'medium' ? 56 : 32;
    return createAdaptiveWaterPlaneGeometry(WORLD_SIZE, WORLD_HORIZON_SKIRT_SIZE, segs);
  }, [activeHellLayer, waterQualityTier]);

  useEffect(() => {
    return () => {
      adaptiveWaterGeo?.dispose();
    };
  }, [adaptiveWaterGeo]);

  const waterShoreDepthTex = useMemo(() => {
    if (activeHellLayer || waterQualityTier === 'low') return null;
    return buildWaterShoreDepthTexture(
      (vx, vz) => getTerrainHeight(vx, vz, biomeProfile),
      {
        worldSize: WORLD_SIZE,
        waterLevel: baseLiquidLevel,
        resolution: 128,
      },
    );
  }, [activeHellLayer, baseLiquidLevel, biomeProfile, waterQualityTier]);

  const stylizedWaterMat = useMemo<StylizedWaterShaderMaterial | null>(() => {
    if (activeHellLayer) return null;
    return createStylizedWaterShaderMaterial({
      quality: waterQualityTier,
      oceanColor: biomeProfile.oceanColor,
      biomeTheme: biomeProfile.theme,
      isIranShahr,
      worldSize: WORLD_SIZE,
      shoreMap: waterShoreDepthTex,
      fogNear: 420,
      fogFar: 1680,
      opacity: 0.72,
    });
  }, [
    activeHellLayer,
    biomeProfile.oceanColor,
    biomeProfile.theme,
    isIranShahr,
    waterQualityTier,
    waterShoreDepthTex,
  ]);

  const stylizedWaterDayPalette = useMemo(
    () =>
      resolveStylizedWaterPalette({
        oceanColor: biomeProfile.oceanColor,
        biomeTheme: biomeProfile.theme,
        isIranShahr,
        nightIntensity: 0,
      }),
    [biomeProfile.oceanColor, biomeProfile.theme, isIranShahr],
  );
  const stylizedWaterNightPalette = useMemo(
    () =>
      resolveStylizedWaterPalette({
        oceanColor: biomeProfile.oceanColor,
        biomeTheme: biomeProfile.theme,
        isIranShahr,
        nightIntensity: 1,
      }),
    [biomeProfile.oceanColor, biomeProfile.theme, isIranShahr],
  );

  const waterDayDeepCol = useMemo(() => new THREE.Color(stylizedWaterDayPalette.deepColorHex), [stylizedWaterDayPalette.deepColorHex]);
  const waterNightDeepCol = useMemo(() => new THREE.Color(stylizedWaterNightPalette.deepColorHex), [stylizedWaterNightPalette.deepColorHex]);
  const waterDayShallowCol = useMemo(() => new THREE.Color(stylizedWaterDayPalette.shallowColorHex), [stylizedWaterDayPalette.shallowColorHex]);
  const waterNightShallowCol = useMemo(() => new THREE.Color(stylizedWaterNightPalette.shallowColorHex), [stylizedWaterNightPalette.shallowColorHex]);
  const waterDaySkyCol = useMemo(() => new THREE.Color(stylizedWaterDayPalette.skyReflectHex), [stylizedWaterDayPalette.skyReflectHex]);
  const waterNightSkyCol = useMemo(() => new THREE.Color(stylizedWaterNightPalette.skyReflectHex), [stylizedWaterNightPalette.skyReflectHex]);
  const waterOpacitySmoothRef = useRef<number>(0.48);

  const horizonSkirtGeo = useMemo(() => {
    const outer = WORLD_HORIZON_SKIRT_SIZE * 0.5;
    const inner = WORLD_SIZE * 0.5 - 2;
    const shape = new THREE.Shape();
    shape.moveTo(-outer, -outer);
    shape.lineTo(outer, -outer);
    shape.lineTo(outer, outer);
    shape.lineTo(-outer, outer);
    shape.closePath();

    const hole = new THREE.Path();
    hole.moveTo(-inner, -inner);
    hole.lineTo(-inner, inner);
    hole.lineTo(inner, inner);
    hole.lineTo(inner, -inner);
    hole.closePath();
    shape.holes.push(hole);

    return new THREE.ShapeGeometry(shape, 1);
  }, []);

  useEffect(() => {
    return () => {
      horizonSkirtGeo.dispose();
    };
  }, [horizonSkirtGeo]);

  useEffect(() => {
    return () => {
      disposeStylizedWaterMaterial(stylizedWaterMat, waterShoreDepthTex);
    };
  }, [stylizedWaterMat, waterShoreDepthTex]);

  const warSpotsUniform = useMemo(
    () =>
      WAR_CRATER_RAW_SPOTS.map(
        (s) => new THREE.Vector3(s.x, s.z, s.radius * 1.45),
      ),
    [],
  );

  const handleTerrainBeforeCompile = useCallback(
    (shader: THREE.WebGLProgramParametersWithUniforms) => {
      const cloudUniforms = cloudShadowControllerRef.current?.uniforms;
      const sharedWx = getSharedWeatherSurfaceUniforms();
      shader.uniforms.uNatureLush = { value: natureAnimRef.current };
      shader.uniforms.uWarScorch = { value: warAnimRef.current };
      shader.uniforms.uEnergyGlow = { value: energyAnimRef.current };
      shader.uniforms.uTime = { value: 0 };
      shader.uniforms.uWarSpots = { value: warSpotsUniform };
      shader.uniforms.uSlopeSplatMode = { value: terrainSlopeSplatMode };
      shader.uniforms.uRockAlbedoMap = { value: cliffRockPbrSet.albedoMap };
      shader.uniforms.uRockRoughnessMap = { value: cliffRockPbrSet.roughnessMap };
      shader.uniforms.uCloudShadowTime = cloudUniforms ? cloudUniforms.uCloudShadowTime : { value: 0 };
      shader.uniforms.uCloudShadowOpacity = cloudUniforms ? cloudUniforms.uCloudShadowOpacity : { value: 0 };
      shader.uniforms.uCloudShadowScale = cloudUniforms ? cloudUniforms.uCloudShadowScale : { value: 0.0046 };
      shader.uniforms.uCloudShadowDirX = cloudUniforms ? cloudUniforms.uCloudShadowDirX : { value: 0.84 };
      shader.uniforms.uCloudShadowDirZ = cloudUniforms ? cloudUniforms.uCloudShadowDirZ : { value: 0.54 };
      shader.uniforms.uRainWetness = sharedWx.uRainWetness;
      shader.uniforms.uSnowCover = sharedWx.uSnowCover;
      shader.uniforms.uWeatherTime = sharedWx.uWeatherTime;
      shader.uniforms.uRainRippleStrength = sharedWx.uRainRippleStrength;

      if (terrainMatRef.current) {
        terrainMatRef.current.userData.shader = shader;
      }

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vTerrainWorldPos;
varying vec3 vTerrainWorldNormal;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vTerrainWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float uNatureLush;
uniform float uWarScorch;
uniform float uEnergyGlow;
uniform float uTime;
uniform vec3 uWarSpots[7];
uniform float uSlopeSplatMode;
uniform sampler2D uRockAlbedoMap;
uniform sampler2D uRockRoughnessMap;
${CLOUD_SHADOW_GLSL_UNIFORMS}
${WEATHER_SURFACE_GLSL_UNIFORMS}
varying vec3 vTerrainWorldPos;
varying vec3 vTerrainWorldNormal;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
// سرسبزی دشت‌ها با کارت‌های طبیعت و زندگی
if (uNatureLush > 0.005) {
  float plainMask = smoothstep(-6.0, 2.5, vTerrainWorldPos.y) * (1.0 - smoothstep(34.0, 56.0, vTerrainWorldPos.y));
  float greenAffinity = smoothstep(0.0, 0.25, diffuseColor.g - diffuseColor.b * 0.72);
  vec3 lushEmerald = vec3(0.28, 0.48, 0.20);
  float lushBlend = clamp(uNatureLush * 0.38 * plainMask * (0.35 + 0.65 * greenAffinity), 0.0, 0.45);
  diffuseColor.rgb = mix(diffuseColor.rgb, lushEmerald, lushBlend);
}
// زمین‌های سوخته اطراف دهانه‌های شهاب‌سنگ با کارت‌های جنگ
if (uWarScorch > 0.005) {
  float scorchMask = 0.0;
  for (int wi = 0; wi < 7; wi++) {
    float threshold = 0.16 + float(wi) * 0.14;
    float siteActive = smoothstep(threshold - 0.12, threshold + 0.16, uWarScorch);
    float d = length(vTerrainWorldPos.xz - uWarSpots[wi].xy);
    float zone = (1.0 - smoothstep(uWarSpots[wi].z * 0.45, uWarSpots[wi].z * 1.25, d)) * siteActive;
    scorchMask = max(scorchMask, zone);
  }
  vec3 charredEarth = vec3(0.09, 0.08, 0.08);
  float crack = smoothstep(0.65, 0.95, sin(vTerrainWorldPos.x * 0.14) * cos(vTerrainWorldPos.z * 0.14));
  vec3 scorchColor = mix(charredEarth, vec3(0.55, 0.19, 0.05), crack * 0.45);
  diffuseColor.rgb = mix(diffuseColor.rgb, scorchColor, clamp(scorchMask * 0.88, 0.0, 0.92));
}
// بافت‌دهی شیب‌محور صخره (Slope-Based Terrain Splatting) برای حذف UV Stretching در کوهستان و ترافرمینگ
float vTerrainSlopeRock = 0.0;
if (uSlopeSplatMode > 0.5) {
  vec3 wn = normalize(vTerrainWorldNormal);
  vTerrainSlopeRock = 1.0 - smoothstep(0.56, 0.78, clamp(abs(wn.y), 0.0, 1.0));
  if (vTerrainSlopeRock > 0.01) {
    float rockTex = 1.0;
    if (uSlopeSplatMode > 1.5) {
      vec3 blendW = pow(abs(wn), vec3(4.0));
      blendW /= max(0.0001, blendW.x + blendW.y + blendW.z);
      float rx = texture2D(uRockAlbedoMap, vTerrainWorldPos.zy * 0.011).r;
      float ry = texture2D(uRockAlbedoMap, vTerrainWorldPos.xz * 0.011).r;
      float rz = texture2D(uRockAlbedoMap, vTerrainWorldPos.xy * 0.011).r;
      rockTex = rx * blendW.x + ry * blendW.y + rz * blendW.z;
    } else {
      vec2 rockUv = vec2(vTerrainWorldPos.x * 0.01 + vTerrainWorldPos.z * 0.007, vTerrainWorldPos.y * 0.032);
      rockTex = texture2D(uRockAlbedoMap, rockUv).r;
    }
    float strata = 0.9 + 0.1 * sin(vTerrainWorldPos.y * 0.42 + sin(vTerrainWorldPos.x * 0.06 + vTerrainWorldPos.z * 0.05) * 1.6);
    vec3 cliffBase = mix(vec3(0.24, 0.23, 0.22), vec3(0.46, 0.42, 0.37), clamp(strata * 0.65 + rockTex * 0.35, 0.0, 1.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, cliffBase * (0.85 + 0.28 * rockTex), vTerrainSlopeRock * 0.78);
  }
}
// رگه‌های ملایم انرژی هنگام انرژی بالای سیاره
if (uEnergyGlow > 0.45) {
  float leyWave = smoothstep(0.86, 0.99, sin(vTerrainWorldPos.x * 0.022 + uTime * 0.5) * cos(vTerrainWorldPos.z * 0.022 - uTime * 0.35));
  float energyAmt = (uEnergyGlow - 0.45) * 0.14 * leyWave;
  diffuseColor.rgb += vec3(0.14, 0.48, 0.62) * energyAmt;
}
// سایه نرم و متحرک ابرها هماهنگ با باد (۰ Draw Call اضافه)
${buildCloudShadowFragmentGlsl('vTerrainWorldPos.xz', 'diffuseColor.rgb')}
// واکنش زنده سطوح زمین به باران (تیرگی و موجک) و برف‌نشینی روی دشت‌ها
${buildWeatherSurfaceColorGlsl('vTerrainWorldNormal.y', 'vTerrainWorldPos.xz', 'diffuseColor.rgb', true)}`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
if (uSlopeSplatMode > 0.5 && vTerrainSlopeRock > 0.01) {
  float rockRoughSample = texture2D(uRockRoughnessMap, vTerrainWorldPos.xy * 0.012 + vTerrainWorldPos.zy * 0.008).g;
  roughnessFactor = mix(roughnessFactor, clamp(rockRoughSample, 0.65, 0.92), vTerrainSlopeRock * 0.85);
}
${buildWeatherSurfaceRoughnessGlsl('vTerrainWorldNormal.y', 'vTerrainWorldPos.xz', 'roughnessFactor', true)}`,
        );
      patchHeightFogIntoShader(
        shader as unknown as {
          uniforms: Record<string, { value: unknown }>;
          vertexShader: string;
          fragmentShader: string;
        },
        getSharedHeightFogUniforms(),
      );
    },
    [warSpotsUniform, terrainSlopeSplatMode, cliffRockPbrSet.albedoMap, cliffRockPbrSet.roughnessMap],
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    natureAnimRef.current = THREE.MathUtils.damp(
      natureAnimRef.current,
      natureIntensity,
      3.4,
      dt,
    );
    warAnimRef.current = THREE.MathUtils.damp(
      warAnimRef.current,
      warIntensity,
      3.4,
      dt,
    );
    energyAnimRef.current = THREE.MathUtils.damp(
      energyAnimRef.current,
      energyFactor,
      2.8,
      dt,
    );

    const terrainShader = terrainMatRef.current?.userData?.shader;
    if (terrainShader) {
      terrainShader.uniforms.uNatureLush.value = activeHellLayer ? 0 : natureAnimRef.current;
      terrainShader.uniforms.uWarScorch.value = activeHellLayer ? 0 : warAnimRef.current;
      terrainShader.uniforms.uEnergyGlow.value = activeHellLayer ? 0 : energyAnimRef.current;
      terrainShader.uniforms.uTime.value = prefersReducedMotion ? 0 : t;
      terrainShader.uniforms.uSlopeSplatMode.value = terrainSlopeSplatMode;
      terrainShader.uniforms.uRockAlbedoMap.value = cliffRockPbrSet.albedoMap;
      terrainShader.uniforms.uRockRoughnessMap.value = cliffRockPbrSet.roughnessMap;
    }

    // به‌روزرسانی صفر-تخصیص موج باد زنده، خم‌شدن تعاملی چمن، SSS جهت خورشید و سایه ابرها
    const windCtrl = livingWindControllerRef.current;
    if (windCtrl) {
      const atmoWind = waterAtmosphereRef?.current;
      const sensoryWindGain = atmoWind ? atmoWind.windGain : 0;
      const trampleBuf = livingTramplePointsRef?.current;
      const activeTrampleCap =
        livingPhysicsCfg.enableFoliageBend && !prefersReducedMotion
          ? livingPhysicsCfg.maxTramplePoints
          : 0;
      const uploadCount =
        trampleBuf && activeTrampleCap > 0
          ? Math.min(activeTrampleCap, trampleBuf.count)
          : 0;
      for (let ti = 0; ti < uploadCount; ti += 1) {
        const base = ti * 4;
        windCtrl.setTramplePointInPlace(
          ti,
          trampleBuf!.data[base],
          trampleBuf!.data[base + 1],
          trampleBuf!.data[base + 2],
          trampleBuf!.data[base + 3],
        );
      }
      const nightValSss = atmoWind ? atmoWind.nightIntensity : 0;
      const sssVal = livingPhysicsCfg.enableSss
        ? Math.max(0.08, (livingPhysicsCfg.sssFullSunDir ? 0.44 : 0.24) * (1 - nightValSss * 0.78))
        : 0;
      windCtrl.update(dt, {
        prefersReducedMotion,
        enabled: isWindShaderEnabled,
        windStrength: resolveWindStrengthFromSensory(sensoryWindGain),
        sunDirX: atmoWind ? atmoWind.sunDirX : 0.55,
        sunDirY: atmoWind ? atmoWind.sunDirY : 0.65,
        sunDirZ: atmoWind ? atmoWind.sunDirZ : 0.52,
        sssStrength: sssVal,
        trampleCount: uploadCount,
      });
    }
    const cloudCtrl = cloudShadowControllerRef.current;
    if (cloudCtrl) {
      const atmoCs = waterAtmosphereRef?.current;
      cloudCtrl.update({
        dtSeconds: dt,
        nightIntensity: atmoCs ? atmoCs.nightIntensity : 0,
        twilightPeak: atmoCs ? atmoCs.twilightPeak : 0,
        isHellMode: Boolean(activeHellLayer),
        isUnderwater: state.camera.position.y < baseLiquidLevel - 0.35,
        prefersReducedMotion,
        graphicsQuality,
        isLowSafeMode: layerBudget.isLowSafeMode,
      });
    }

    // به‌روزرسانی نرم تراکم و مقیاس درختان جنگل هنگام تغییر کارت‌های طبیعت (بدون تخصیص حافظه)
    if (Math.abs(natureAnimRef.current - lastForestScaleAppliedRef.current) > 0.008) {
      const nl = natureAnimRef.current;
      lastForestScaleAppliedRef.current = nl;
      const baseScaleBoost = 1 + nl * 0.25;

      const updatePair = (
        items: ReadonlyArray<{
          x: number;
          y: number;
          z: number;
          s: number;
          maxScale: number;
          ry: number;
          threshold: number;
        }>,
        trunkMesh: THREE.InstancedMesh | null,
        canopyMesh: THREE.InstancedMesh | null,
        cullHandle: InstancedCullingLayerHandle | null,
      ) => {
        if (!trunkMesh || !canopyMesh) return;
        cullHandle?.restoreAll(trunkMesh, canopyMesh);
        for (let idx = 0; idx < items.length; idx += 1) {
          const tr = items[idx];
          const factor =
            tr.threshold <= 0
              ? baseScaleBoost
              : smoothstep(tr.threshold - 0.08, tr.threshold + 0.16, nl) * (0.92 + nl * 0.22);
          const s = factor > 0.01 ? Math.min(tr.maxScale, tr.s * factor) : 0.0001;
          const yPos = factor > 0.01 ? tr.y - 0.04 * s : -400;
          _tempObj.position.set(tr.x, yPos, tr.z);
          _tempObj.rotation.set(0, tr.ry, 0);
          _tempObj.scale.set(s, s, s);
          _tempObj.updateMatrix();
          trunkMesh.setMatrixAt(idx, _tempObj.matrix);
          canopyMesh.setMatrixAt(idx, _tempObj.matrix);
        }
        trunkMesh.count = items.length;
        canopyMesh.count = items.length;
        trunkMesh.instanceMatrix.needsUpdate = true;
        canopyMesh.instanceMatrix.needsUpdate = true;
        cullHandle?.captureFromMesh(trunkMesh, canopyMesh, 2.8);
      };

      updatePair(
        scatterTransforms.temperateTrees,
        temperateTrunkRef.current,
        temperateCanopyRef.current,
        temperateCullRef.current,
      );
      updatePair(
        scatterTransforms.alpinePineTrees,
        alpinePineTrunkRef.current,
        alpinePineCanopyRef.current,
        alpinePineCullRef.current,
      );
      updatePair(
        scatterTransforms.tropicalPalmTrees,
        tropicalPalmTrunkRef.current,
        tropicalPalmCanopyRef.current,
        tropicalPalmCullRef.current,
      );

      const meadow = meadowBushRef.current;
      if (meadow) {
        meadowBushCullRef.current?.restoreAll(meadow);
        for (let idx = 0; idx < scatterTransforms.meadowBushes.length; idx += 1) {
          const b = scatterTransforms.meadowBushes[idx];
          const factor = smoothstep(b.threshold - 0.08, b.threshold + 0.16, nl);
          const s = factor > 0.01 ? b.s * factor * (0.9 + nl * 0.25) : 0.0001;
          const yPos = factor > 0.01 ? b.y + s * 0.28 : -400;
          _tempObj.position.set(b.x, yPos, b.z);
          _tempObj.rotation.set(0, b.ry, 0);
          _tempObj.scale.set(s * 1.15, s * 0.72, s * 1.15);
          _tempObj.updateMatrix();
          meadow.setMatrixAt(idx, _tempObj.matrix);
        }
        meadow.count = scatterTransforms.meadowBushes.length;
        meadow.instanceMatrix.needsUpdate = true;
        meadowBushCullRef.current?.captureFromMesh(meadow, null, 1.0);
      }
    }

    // Per-Instance Frustum Culling & Distance Shadow LOD (zero-allocation, throttled)
    if (!activeHellLayer) {
      const treeShadowCfg = isHighQuality ? _TREE_SHADOW_LOD_HIGH : _TREE_SHADOW_LOD_OFF;
      temperateCullRef.current?.update(
        state.camera,
        temperateTrunkRef.current,
        temperateCanopyRef.current,
        _TREE_CULL_OPTS,
        treeShadowCfg,
        treeShadowCfg,
      );
      alpinePineCullRef.current?.update(
        state.camera,
        alpinePineTrunkRef.current,
        alpinePineCanopyRef.current,
        _TREE_CULL_OPTS,
        treeShadowCfg,
        treeShadowCfg,
      );
      tropicalPalmCullRef.current?.update(
        state.camera,
        tropicalPalmTrunkRef.current,
        tropicalPalmCanopyRef.current,
        _TREE_CULL_OPTS,
        treeShadowCfg,
        treeShadowCfg,
      );
      meadowBushCullRef.current?.update(
        state.camera,
        meadowBushRef.current,
        null,
        _MEADOW_CULL_OPTS,
      );
      meadowGrassCullRef.current?.update(
        state.camera,
        meadowGrassRef.current,
        null,
        _MEADOW_CULL_OPTS,
      );
      meadowFlowerCullRef.current?.update(
        state.camera,
        meadowFlowerRef.current,
        null,
        _MEADOW_CULL_OPTS,
      );
    }

    if (!activeHellLayer && stylizedWaterMat) {
      const camAboveWater = state.camera.position.y - baseLiquidLevel;
      const targetOpacity = computeUnderwaterWaterOpacity(camAboveWater);
      waterOpacitySmoothRef.current = THREE.MathUtils.lerp(
        waterOpacitySmoothRef.current,
        targetOpacity,
        Math.min(1, dt * 6),
      );
      const atmo = waterAtmosphereRef?.current;
      const nightVal = atmo ? atmo.nightIntensity : 0;
      _waterDeepScratch.copy(waterDayDeepCol).lerp(waterNightDeepCol, nightVal);
      _waterShallowScratch.copy(waterDayShallowCol).lerp(waterNightShallowCol, nightVal);
      _waterSkyReflectScratch.copy(waterDaySkyCol).lerp(waterNightSkyCol, nightVal);
      const dw = dynamicWeatherStateRef?.current;
      const stormIntensity = dw
        ? Math.min(1, Math.max(dw.stormWeight, dw.rainWeight * 0.45))
        : 0;
      updateStylizedWaterUniforms(stylizedWaterMat, {
        elapsedSeconds: t,
        reducedMotion: prefersReducedMotion,
        nightIntensity: nightVal,
        twilightPeak: atmo ? atmo.twilightPeak : 0,
        opacity: waterOpacitySmoothRef.current,
        sunDirX: atmo ? atmo.sunDirX : 0.55,
        sunDirY: atmo ? atmo.sunDirY : 0.65,
        sunDirZ: atmo ? atmo.sunDirZ : 0.52,
        sunColor: atmo ? atmo.sunColor : _waterSunColorScratch,
        deepColor: _waterDeepScratch,
        shallowColor: _waterShallowScratch,
        skyReflectColor: _waterSkyReflectScratch,
        fogColor: atmo ? atmo.fogColor : undefined,
        fogNear: atmo ? atmo.fogNear : undefined,
        fogFar: atmo ? atmo.fogFar : undefined,
        isIranShahr,
        stormIntensity,
        cloudShadowTime: cloudCtrl ? cloudCtrl.uniforms.uCloudShadowTime.value : 0,
        cloudShadowOpacity: cloudCtrl ? cloudCtrl.uniforms.uCloudShadowOpacity.value : 0,
        cloudShadowScale: cloudCtrl ? cloudCtrl.uniforms.uCloudShadowScale.value : 0.0046,
        cloudShadowDirX: cloudCtrl ? cloudCtrl.uniforms.uCloudShadowDirX.value : 0.84,
        cloudShadowDirZ: cloudCtrl ? cloudCtrl.uniforms.uCloudShadowDirZ.value : 0.54,
      });
    } else if (!activeHellLayer && waterMatRef.current) {
      const camAboveWater = state.camera.position.y - baseLiquidLevel;
      const targetOpacity =
        camAboveWater < 1.5
          ? 0.22
          : THREE.MathUtils.lerp(0.32, 0.68, smoothstep(14, 170, camAboveWater));
      waterMatRef.current.opacity = THREE.MathUtils.lerp(
        waterMatRef.current.opacity,
        targetOpacity,
        Math.min(1, dt * 6),
      );
    }

    if (waterMeshRef.current) {
      if (!activeHellLayer && stylizedWaterMat) {
        // Keep base ocean mesh locked at baseLiquidLevel so CPU buoyancy matches Gerstner vertex waves 1:1
        waterMeshRef.current.position.y = baseLiquidLevel;
      } else if (!prefersReducedMotion) {
        waterMeshRef.current.position.y = baseLiquidLevel + Math.sin(t * 0.85) * 0.16;
      }
    }
    if (prefersReducedMotion) return;
    if (activeHellLayer) {
      if (hellLavaTexture) {
        hellLavaTexture.offset.x += dt * 0.032;
        hellLavaTexture.offset.y += dt * 0.022;
      }
      if (waterMatRef.current) {
        waterMatRef.current.emissiveIntensity = 1.35 + Math.sin(t * 2.1) * 0.25;
      }
    }
  });

  const temperateMax = Math.max(1, scatterTransforms.temperateTrees.length);
  const alpineMax = Math.max(1, scatterTransforms.alpinePineTrees.length);
  const palmMax = Math.max(1, scatterTransforms.tropicalPalmTrees.length);
  const meadowMax = Math.max(1, scatterTransforms.meadowBushes.length);
  const iceMax = Math.max(1, scatterTransforms.icePeaks.length);
  const cragMax = Math.max(1, scatterTransforms.alpineCrags.length);
  const isHellTerrain = Boolean(activeHellLayer);

  return (
    <group>
      {/* زمین عظیم ۲۴۰۰ در ۲۴۰۰ با قله‌های برفی یا آتشفشانی، دره‌های رودخانه، سواحل، سرسبزی طبیعت و زمین سوخته جنگ */}
      <mesh
        ref={terrainMeshRef}
        geometry={terrainGeometry}
        receiveShadow={isHighQuality}
        onPointerDown={onTerrainPointerDown}
        onPointerMove={onTerrainPointerMove}
        onPointerUp={onTerrainPointerUp}
        onPointerOut={onTerrainPointerLeave}
      >
        <meshStandardMaterial
          key={`terrain-smooth-${terrainPbrSet.key}`}
          ref={terrainMatRef}
          vertexColors
          flatShading={false}
          map={activeHellLayer ? undefined : terrainPbrSet.albedoMap}
          roughnessMap={activeHellLayer ? undefined : terrainPbrSet.roughnessMap}
          normalMap={activeHellLayer ? undefined : terrainPbrSet.normalMap ?? undefined}
          normalScale={terrainNormalScale}
          envMapIntensity={activeHellLayer ? 0.35 : terrainPbrSet.envMapIntensity}
          emissive={activeHellLayer ? activeHellLayer.groundLowColor : '#000000'}
          emissiveIntensity={activeHellLayer ? 0.22 : 0}
          roughness={activeHellLayer ? 0.96 : 1.0}
          metalness={activeHellLayer ? 0.08 : 0.03}
          onBeforeCompile={handleTerrainBeforeCompile}
          customProgramCacheKey={() =>
            `takvin-reactive-terrain-v6-smooth-cs-splat-wx-${terrainSlopeSplatMode}-${HEIGHT_FOG_CACHE_VERSION}`
          }
        />
      </mesh>

      {/* دامن بستر اقیانوس و افق گسترده پیرامون WORLD_SIZE (با حفره داخلی برای دیده شدن کامل حوضچه‌های دریا و شهر زیرآبی) */}
      <mesh
        position={[0, baseLiquidLevel - 4.6, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        geometry={horizonSkirtGeo}
        receiveShadow={false}
      >
        <meshStandardMaterial
          color={
            activeHellLayer
              ? activeHellLayer.groundLowColor
              : tintColor(biomeProfile.oceanColor, '#163c52', 0.45)
          }
          emissive={activeHellLayer ? activeHellLayer.groundLowColor : '#000000'}
          emissiveIntensity={activeHellLayer ? 0.22 : 0}
          roughness={0.96}
          metalness={0.04}
        />
      </mesh>

      {/* سطح آب دریا و اقیانوس و دریاچه‌های داخلی با شیدر گرستنر استایلایزد WebGL/GLSL (یا دریاچه گدازه درخشان در طبقات جهنم) */}
      <mesh
        ref={waterMeshRef}
        position={[0, baseLiquidLevel, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={3}
        receiveShadow={Boolean(activeHellLayer) && isHighQuality}
        geometry={!activeHellLayer && adaptiveWaterGeo ? adaptiveWaterGeo : undefined}
      >
        {(activeHellLayer || !adaptiveWaterGeo) && (
          <planeGeometry args={[WORLD_HORIZON_SKIRT_SIZE, WORLD_HORIZON_SKIRT_SIZE, 1, 1]} />
        )}
        {!activeHellLayer && stylizedWaterMat ? (
          <primitive object={stylizedWaterMat} attach="material" />
        ) : (
          <meshStandardMaterial
            ref={waterMatRef}
            map={hellLavaTexture ?? undefined}
            color={activeHellLayer ? activeHellLayer.lavaColor : biomeProfile.oceanColor}
            emissive={
              activeHellLayer
                ? activeHellLayer.fireColor
                : tintColor(biomeProfile.oceanColor, '#0c4a6e', 0.45)
            }
            emissiveIntensity={activeHellLayer ? 1.4 : 0.16}
            transparent
            opacity={activeHellLayer ? 0.96 : 0.64}
            depthWrite={Boolean(activeHellLayer)}
            side={activeHellLayer ? THREE.FrontSide : THREE.DoubleSide}
            roughness={activeHellLayer ? 0.28 : 0.14}
            metalness={activeHellLayer ? 0.12 : 0.72}
            envMapIntensity={activeHellLayer ? 0.45 : 1.45}
          />
        )}
      </mesh>

      {/* رودخانه‌های درخشان روان از دامنه کوه‌ها به دریاچه‌ها و دریای اصلی (در جهنم: رودخانه‌های گدازه) */}
      <RiverSystem3D
        biomeProfile={biomeProfile}
        activeHellLayer={activeHellLayer}
        baseLiquidLevel={baseLiquidLevel}
        prefersReducedMotion={prefersReducedMotion}
      />

      {/* قله‌های سنگی تراش‌خورده با نویز ریج و کلاهک برفی نامنظم طبیعی (یا قله‌های ابسیدین آتشفشانی در جهنم) */}
      <instancedMesh
        ref={alpineBaseRef}
        args={[stylizedTerrainGeos.alpineBaseGeo, undefined, cragMax]}
        castShadow={isHighQuality}
        receiveShadow={isHighQuality}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color={activeHellLayer ? '#e2c9c4' : '#ffffff'}
          emissive={activeHellLayer ? activeHellLayer.groundHighColor : '#000000'}
          emissiveIntensity={activeHellLayer ? 0.16 : 0}
          vertexColors
          roughness={activeHellLayer ? 0.88 : 0.82}
          metalness={0.07}
        />
      </instancedMesh>
      <instancedMesh
        ref={alpineSnowCapRef}
        args={[stylizedTerrainGeos.alpineCapGeo, undefined, cragMax]}
        visible={Boolean(activeHellLayer)}
        castShadow={isHighQuality}
        receiveShadow={isHighQuality}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color={activeHellLayer ? '#291719' : '#f8fafc'}
          emissive={activeHellLayer ? activeHellLayer.lavaColor : '#e0f2fe'}
          emissiveIntensity={activeHellLayer ? 0.52 : 0.18}
          vertexColors={Boolean(activeHellLayer)}
          roughness={activeHellLayer ? 0.65 : 0.42}
          metalness={0.08}
        />
      </instancedMesh>

      {/* ۱. درختان معتدل / سرو-چنار ایران‌شهر (InstancedMesh با تنه شاخه‌دار و شیدر باد PBR) */}
      <instancedMesh
        ref={temperateTrunkRef}
        args={[undefined, undefined, temperateMax]}
        geometry={treeArchetypeSet.archetypes.temperate_cypress_plane.trunkGeometry}
        material={forestMaterials.temperateTrunk}
        visible={!isHellTerrain}
        castShadow={isHighQuality}
        frustumCulled={false}
      />
      <instancedMesh
        ref={temperateCanopyRef}
        args={[undefined, undefined, temperateMax]}
        geometry={treeArchetypeSet.archetypes.temperate_cypress_plane.canopyGeometry}
        material={forestMaterials.temperateCanopy}
        visible={!isHellTerrain}
        castShadow={isHighQuality}
        receiveShadow={isHighQuality}
        frustumCulled={false}
      />

      {/* ۲. درختان کاج کوهستانی / سردسیری (InstancedMesh با تاج لایه‌لایه و شیدر باد PBR) */}
      <instancedMesh
        ref={alpinePineTrunkRef}
        args={[undefined, undefined, alpineMax]}
        geometry={treeArchetypeSet.archetypes.alpine_pine.trunkGeometry}
        material={forestMaterials.alpineTrunk}
        visible={!isHellTerrain}
        castShadow={isHighQuality}
        frustumCulled={false}
      />
      <instancedMesh
        ref={alpinePineCanopyRef}
        args={[undefined, undefined, alpineMax]}
        geometry={treeArchetypeSet.archetypes.alpine_pine.canopyGeometry}
        material={forestMaterials.alpineCanopy}
        visible={!isHellTerrain}
        castShadow={isHighQuality}
        receiveShadow={isHighQuality}
        frustumCulled={false}
      />

      {/* ۳. درختان گرمسیری / نخل واحه (InstancedMesh با تنه منحنی، برگ‌های قوسی و شیدر باد PBR) */}
      <instancedMesh
        ref={tropicalPalmTrunkRef}
        args={[undefined, undefined, palmMax]}
        geometry={treeArchetypeSet.archetypes.tropical_palm.trunkGeometry}
        material={forestMaterials.palmTrunk}
        visible={!isHellTerrain}
        castShadow={isHighQuality}
        frustumCulled={false}
      />
      <instancedMesh
        ref={tropicalPalmCanopyRef}
        args={[undefined, undefined, palmMax]}
        geometry={treeArchetypeSet.archetypes.tropical_palm.canopyGeometry}
        material={forestMaterials.palmCanopy}
        visible={!isHellTerrain}
        castShadow={isHighQuality}
        receiveShadow={isHighQuality}
        frustumCulled={false}
      />

      {/* پوشش سرسبز دشت و بوته‌های گل‌دار واکنش‌گرا به کارت‌های طبیعت و موج باد PBR */}
      <instancedMesh
        ref={meadowBushRef}
        args={[undefined, undefined, meadowMax]}
        material={forestMaterials.meadowBush}
        visible={!isHellTerrain}
        receiveShadow={isHighQuality}
        frustumCulled={false}
      >
        <dodecahedronGeometry args={[0.55, 0]} />
      </instancedMesh>

      {/* چمنزار و گل‌های وحشی استایلایزد متصل به شیدر باد PBR (موج ۶: حداکثر ۲ Draw Call اضافه) */}
      {meadowScatter.caps.enabled && meadowScatter.grass.length > 0 && (
        <instancedMesh
          ref={meadowGrassRef}
          args={[
            meadowResourceBundle.grassGeometry,
            meadowResourceBundle.grassMaterial,
            Math.max(1, meadowScatter.grass.length),
          ]}
          visible={!isHellTerrain}
          castShadow={false}
          receiveShadow={isHighQuality}
          frustumCulled={false}
        />
      )}
      {meadowScatter.caps.enabled && meadowScatter.flowers.length > 0 && (
        <instancedMesh
          ref={meadowFlowerRef}
          args={[
            meadowResourceBundle.flowerGeometry,
            meadowResourceBundle.flowerMaterial,
            Math.max(1, meadowScatter.flowers.length),
          ]}
          visible={!isHellTerrain}
          castShadow={false}
          receiveShadow={false}
          frustumCulled={false}
        />
      )}
      {!isHellTerrain && stylizedWildflowers.length > 0 && (
        <instancedMesh
          ref={stylizedWildflowerRef}
          args={[
            meadowResourceBundle.flowerGeometry,
            meadowResourceBundle.flowerMaterial,
            Math.max(1, stylizedWildflowers.length),
          ]}
          castShadow={false}
          receiveShadow={false}
          frustumCulled={false}
        />
      )}

      {/* کوه‌های یخی کریستالی تراش‌خورده قطب شمال (در حالت جهنم مخفی می‌شوند) */}
      <instancedMesh
        ref={icePeakRef}
        args={[stylizedTerrainGeos.icePeakGeo, undefined, iceMax]}
        visible={!isHellTerrain}
        castShadow={isHighQuality}
        receiveShadow={isHighQuality}
        frustumCulled={false}
      >
        <meshStandardMaterial
          roughness={0.24}
          metalness={0.26}
          emissive="#38bdf8"
          emissiveIntensity={0.18}
        />
      </instancedMesh>

      {/* صخره‌های تراش‌خورده با رنگ‌بندی گرم (در جهنم: بازالت سوخته تیره) */}
      <instancedMesh
        ref={rockMeshRef}
        args={[stylizedTerrainGeos.rockGeo, undefined, Math.max(1, scatterTransforms.rocks.length)]}
        castShadow={isHighQuality}
        receiveShadow={isHighQuality}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color={activeHellLayer ? '#3d2a28' : '#ffffff'}
          emissive={activeHellLayer ? activeHellLayer.groundHighColor : '#000000'}
          emissiveIntensity={activeHellLayer ? 0.16 : 0}
          vertexColors={!activeHellLayer}
          roughness={0.86}
          metalness={0.07}
        />
      </instancedMesh>

      {/* کریستال‌های معدنی و گدازه‌ای متناسب با بذر یا طبقه جهنم */}
      <instancedMesh
        ref={crystalMeshRef}
        args={[undefined, undefined, Math.max(1, scatterTransforms.crystals.length)]}
        castShadow={isHighQuality}
        frustumCulled={false}
      >
        <octahedronGeometry args={[0.6, 0]} />
        <meshStandardMaterial
          color={activeHellLayer ? activeHellLayer.lavaColor : '#ffffff'}
          roughness={0.26}
          metalness={0.32}
          emissive={
            activeHellLayer
              ? activeHellLayer.fireColor
              : biomeProfile.isVolcanicShowcase
                ? '#f97316'
                : seedSkin.accentColor
          }
          emissiveIntensity={activeHellLayer ? 1.25 : 0.45}
        />
      </instancedMesh>
    </group>
  );
};

const CLOUD_CLUSTER_COUNT = 20;
const CLOUD_PUFFS_PER_CLUSTER = 3;
const CLOUD_TOTAL_INSTANCES = CLOUD_CLUSTER_COUNT * CLOUD_PUFFS_PER_CLUSTER;
const CLOUD_WRAP_BOUND = 1120;

interface CloudClusterState {
  x: number;
  y: number;
  z: number;
  speedX: number;
  speedZ: number;
  baseScale: number;
  puffs: Array<{
    dx: number;
    dy: number;
    dz: number;
    sx: number;
    sy: number;
    sz: number;
  }>;
}

/**
 * لایه ابرهای رویه‌ای متحرک و بهینه برای GPU موبایل با InstancedMesh و MeshBasicMaterial سبک
 */
const ProceduralClouds: React.FC<{
  isHighQuality: boolean;
  prefersReducedMotion: boolean;
  nightIntensity: number;
  activeHellLayer: HellLayerSpec | null;
  seedSkin: SeedSkin;
  cloudSpeedMultiplier?: number;
  maxInstances?: number;
}> = ({
  isHighQuality,
  prefersReducedMotion,
  nightIntensity,
  activeHellLayer,
  seedSkin,
  cloudSpeedMultiplier = 1,
  maxInstances,
}) => {
  const cloudMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const cloudMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const dayColor = useMemo(
    () => new THREE.Color('#ffffff').lerp(new THREE.Color(seedSkin.accentColor), 0.08),
    [seedSkin.accentColor],
  );
  const nightCloudColor = useMemo(() => new THREE.Color('#475569'), []);
  const hellCloudColor = useMemo(
    () =>
      activeHellLayer
        ? new THREE.Color(activeHellLayer.fogColor).lerp(new THREE.Color('#57534e'), 0.45)
        : new THREE.Color('#57534e'),
    [activeHellLayer],
  );

  const clusters = useMemo<CloudClusterState[]>(() => {
    const items: CloudClusterState[] = [];
    for (let c = 0; c < CLOUD_CLUSTER_COUNT; c += 1) {
      const x = (seededRandom(c * 29 + 5) - 0.5) * (CLOUD_WRAP_BOUND * 2);
      const z = (seededRandom(c * 43 + 11) - 0.5) * (CLOUD_WRAP_BOUND * 2);
      const y = 215 + seededRandom(c * 17 + 3) * 52;
      const baseScale = (0.85 + seededRandom(c * 31 + 7) * 0.75) * 9.5;
      const puffs = [];
      for (let p = 0; p < CLOUD_PUFFS_PER_CLUSTER; p += 1) {
        const angle = (p / CLOUD_PUFFS_PER_CLUSTER) * Math.PI * 2 + c * 0.7;
        const spread = p === 0 ? 0.2 : 1.75 + seededRandom(c * 13 + p * 7) * 1.1;
        puffs.push({
          dx: Math.cos(angle) * spread * baseScale,
          dy: (p === 0 ? 0.35 : -0.05) * baseScale,
          dz: Math.sin(angle) * spread * 0.65 * baseScale,
          sx: (p === 0 ? 3.4 : 2.3 + seededRandom(c + p * 5) * 0.8) * baseScale,
          sy: (p === 0 ? 0.95 : 0.72 + seededRandom(c + p * 9) * 0.25) * baseScale,
          sz: (p === 0 ? 2.4 : 1.85 + seededRandom(c + p * 3) * 0.65) * baseScale,
        });
      }
      items.push({
        x,
        y,
        z,
        speedX: (0.75 + seededRandom(c * 19 + 2) * 0.65) * 7.5,
        speedZ: (seededRandom(c * 23 + 9) - 0.5) * 1.8,
        baseScale,
        puffs,
      });
    }
    return items;
  }, []);

  const fallbackCap = isHighQuality ? CLOUD_TOTAL_INSTANCES : Math.min(CLOUD_TOTAL_INSTANCES, 24);
  const activeInstanceCount = Math.max(
    1,
    Math.min(CLOUD_TOTAL_INSTANCES, maxInstances ?? fallbackCap),
  );

  useEffect(() => {
    const mesh = cloudMeshRef.current;
    if (!mesh) return;
    mesh.count = activeInstanceCount;
    let idx = 0;
    for (let c = 0; c < CLOUD_CLUSTER_COUNT && idx < activeInstanceCount; c += 1) {
      const cluster = clusters[c];
      for (let p = 0; p < cluster.puffs.length && idx < activeInstanceCount; p += 1) {
        const puff = cluster.puffs[p];
        _tempObj.position.set(
          cluster.x + puff.dx,
          cluster.y + puff.dy,
          cluster.z + puff.dz,
        );
        _tempObj.rotation.set(0, c * 0.4 + p * 0.3, 0);
        _tempObj.scale.set(puff.sx, puff.sy, puff.sz);
        _tempObj.updateMatrix();
        mesh.setMatrixAt(idx, _tempObj.matrix);
        idx += 1;
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [activeInstanceCount, clusters]);

  const cloudFrameCounterRef = useRef(0);
  const cloudAccumDeltaRef = useRef(0);

  useFrame((state, delta) => {
    const mesh = cloudMeshRef.current;
    if (!mesh) return;
    cloudFrameCounterRef.current += 1;
    cloudAccumDeltaRef.current += Math.min(delta, 0.05);
    if (!shouldStepDecorativeFrame(cloudFrameCounterRef.current, activeInstanceCount <= 36 ? 'low' : 'high', Boolean(prefersReducedMotion))) {
      return;
    }
    const steppedDelta = cloudAccumDeltaRef.current;
    cloudAccumDeltaRef.current = 0;

    if (cloudMatRef.current) {
      if (activeHellLayer) {
        cloudMatRef.current.color.copy(hellCloudColor);
        cloudMatRef.current.opacity = 0.36;
      } else {
        cloudMatRef.current.color
          .copy(dayColor)
          .lerp(nightCloudColor, nightIntensity * 0.72);
        cloudMatRef.current.opacity = 0.45 - nightIntensity * 0.14;
      }
    }

    if (prefersReducedMotion) return;

    const safeDelta = Math.min(steppedDelta, 0.12);
    const effectiveCloudSpeed =
      typeof cloudSpeedMultiplier === 'number' && Number.isFinite(cloudSpeedMultiplier)
        ? cloudSpeedMultiplier
        : 1;
    const cloudDelta = safeDelta * effectiveCloudSpeed;
    const t = state.clock.elapsedTime;
    let idx = 0;
    for (let c = 0; c < CLOUD_CLUSTER_COUNT && idx < activeInstanceCount; c += 1) {
      const cluster = clusters[c];
      cluster.x += cluster.speedX * cloudDelta;
      cluster.z += cluster.speedZ * cloudDelta;
      if (cluster.x > CLOUD_WRAP_BOUND) cluster.x = -CLOUD_WRAP_BOUND;
      if (cluster.x < -CLOUD_WRAP_BOUND) cluster.x = CLOUD_WRAP_BOUND;
      if (cluster.z > CLOUD_WRAP_BOUND) cluster.z = -CLOUD_WRAP_BOUND;
      if (cluster.z < -CLOUD_WRAP_BOUND) cluster.z = CLOUD_WRAP_BOUND;

      const bobY = Math.sin(t * 0.45 + c * 1.1) * 1.4;
      for (let p = 0; p < cluster.puffs.length && idx < activeInstanceCount; p += 1) {
        const puff = cluster.puffs[p];
        _tempObj.position.set(
          cluster.x + puff.dx,
          cluster.y + puff.dy + bobY,
          cluster.z + puff.dz,
        );
        _tempObj.rotation.set(0, c * 0.4 + p * 0.3, 0);
        _tempObj.scale.set(puff.sx, puff.sy, puff.sz);
        _tempObj.updateMatrix();
        mesh.setMatrixAt(idx, _tempObj.matrix);
        idx += 1;
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={cloudMeshRef}
      args={[undefined, undefined, CLOUD_TOTAL_INSTANCES]}
      castShadow={false}
      frustumCulled={false}
    >
      <icosahedronGeometry args={[1, 1]} />
      <meshBasicMaterial
        ref={cloudMatRef}
        color="#ffffff"
        transparent
        opacity={0.45}
        depthWrite={false}
      />
    </instancedMesh>
  );
};

type WeatherKind = 'rain' | 'sand' | 'ash' | 'snow';

const MIN_WEATHER_PARTICLES = 500;
const MAX_WEATHER_PARTICLES = 2500;
const WEATHER_SPAN = 640;
const WEATHER_HALF_SPAN = WEATHER_SPAN * 0.5;
const WEATHER_MIN_Y = 6.0;
const WEATHER_MAX_Y = 240.0;
const WEATHER_HEIGHT_SPAN = WEATHER_MAX_Y - WEATHER_MIN_Y;

/**
 * تعیین پویای سقف ذرات آب‌وهوا (۵۰۰ تا ۲۵۰۰ ذره) بر اساس قدرت پردازنده دستگاه و تنظیمات کیفیت گرافیک
 */
function resolveWeatherParticleLimit(
  graphicsQuality: GraphicsQuality,
  maxParticlesCap?: number,
): number {
  const rawCap = getGraphicsProfile(graphicsQuality).maxWeatherParticles;
  const profileCap =
    typeof maxParticlesCap === 'number' && Number.isFinite(maxParticlesCap) && maxParticlesCap > 0
      ? Math.min(rawCap, Math.floor(maxParticlesCap))
      : rawCap;
  const rawCores =
    typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
      ? navigator.hardwareConcurrency
      : 4;
  const cores = Math.max(2, Math.min(16, Math.floor(rawCores)));

  let desired: number;
  if (graphicsQuality === 'low') {
    desired = cores <= 2 ? Math.round(profileCap * 0.65) : profileCap;
  } else if (graphicsQuality === 'medium') {
    if (cores <= 2) desired = MIN_WEATHER_PARTICLES;
    else if (cores <= 4) desired = 650;
    else if (cores <= 6) desired = 800;
    else desired = 950;
  } else {
    if (cores <= 2) desired = 750;
    else if (cores <= 4) desired = 1350;
    else if (cores <= 6) desired = 1900;
    else desired = MAX_WEATHER_PARTICLES;
  }

  return Math.max(1, Math.min(profileCap, desired));
}

/**
 * سیستم ذرات آب‌وهوای پویا با <points> بر اساس بذر فعلی سیاره، طبقات جهنم و قدرت دستگاه
 */
const DynamicWeatherParticles: React.FC<{
  biomeProfile: BiomeProfile;
  activeHellLayer: HellLayerSpec | null;
  focusTargetRef: React.MutableRefObject<{ x: number; z: number }>;
  prefersReducedMotion: boolean;
  graphicsQuality: GraphicsQuality;
  maxParticlesCap?: number;
}> = ({
  biomeProfile,
  activeHellLayer,
  focusTargetRef,
  prefersReducedMotion,
  graphicsQuality,
  maxParticlesCap,
}) => {
  const weatherSpec = useMemo<{
    kind: WeatherKind;
    intensity: number;
    size: number;
    opacity: number;
    palette: string[];
  }>(() => {
    if (activeHellLayer || biomeProfile.theme === 'volcanic') {
      return {
        kind: 'ash',
        intensity: activeHellLayer ? 1.0 : 0.78,
        size: activeHellLayer ? 3.4 : 2.9,
        opacity: activeHellLayer ? 0.78 : 0.66,
        palette: activeHellLayer
          ? [activeHellLayer.fireColor, activeHellLayer.lavaColor, '#a8a29e', '#fde047']
          : ['#fb923c', '#f97316', '#d6d3d1', '#fde047'],
      };
    }
    if (biomeProfile.theme === 'desert') {
      return {
        kind: 'sand',
        intensity: 0.82,
        size: 2.8,
        opacity: 0.56,
        palette: ['#fde68a', '#fbbf24', '#d97706', '#fef3c7'],
      };
    }
    if (biomeProfile.theme === 'arctic') {
      return {
        kind: 'snow',
        intensity: 0.85,
        size: 3.1,
        opacity: 0.74,
        palette: ['#f8fafc', '#e0f2fe', '#bae6fd'],
      };
    }
    if (biomeProfile.theme === 'oceanic') {
      return {
        kind: 'rain',
        intensity: 0.92,
        size: 2.3,
        opacity: 0.68,
        palette: ['#7dd3fc', '#bae6fd', '#38bdf8'],
      };
    }
    return {
      kind: 'rain',
      intensity: 0.62,
      size: 2.1,
      opacity: 0.54,
      palette: ['#bae6fd', '#7dd3fc', '#e0f2fe'],
    };
  }, [activeHellLayer, biomeProfile.theme]);

  const softParticleTexture = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const grad = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.75)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 32);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, []);

  useEffect(() => {
    return () => {
      softParticleTexture?.dispose();
    };
  }, [softParticleTexture]);

  const deviceParticleLimit = useMemo(
    () => resolveWeatherParticleLimit(graphicsQuality, maxParticlesCap),
    [graphicsQuality, maxParticlesCap],
  );

  const weatherData = useMemo(() => {
    const capacity = deviceParticleLimit;
    const positions = new Float32Array(capacity * 3);
    const colors = new Float32Array(capacity * 3);
    const velocities = new Float32Array(capacity * 3);
    const phases = new Float32Array(capacity);
    const tint = new THREE.Color();

    for (let i = 0; i < capacity; i += 1) {
      const rx = (seededRandom(i * 13 + 1) - 0.5) * WEATHER_SPAN;
      const ry = WEATHER_MIN_Y + seededRandom(i * 19 + 3) * WEATHER_HEIGHT_SPAN;
      const rz = (seededRandom(i * 29 + 7) - 0.5) * WEATHER_SPAN;
      positions[i * 3] = PLAYER_VILLAGE_BASE_X + rx;
      positions[i * 3 + 1] = ry;
      positions[i * 3 + 2] = PLAYER_VILLAGE_BASE_Z + rz;
      phases[i] = seededRandom(i * 41 + 9) * Math.PI * 2;

      if (weatherSpec.kind === 'rain') {
        velocities[i * 3] = (1.8 + seededRandom(i * 7 + 2) * 0.9) * 7;
        velocities[i * 3 + 1] = -(14.5 + seededRandom(i * 11 + 4) * 5.0) * 6.5;
        velocities[i * 3 + 2] = (0.6 + seededRandom(i * 17 + 6) * 0.5) * 7;
      } else if (weatherSpec.kind === 'sand') {
        velocities[i * 3] = (6.2 + seededRandom(i * 7 + 2) * 3.8) * 7;
        velocities[i * 3 + 1] = (seededRandom(i * 11 + 4) - 0.5) * 4.5;
        velocities[i * 3 + 2] = (1.6 + (seededRandom(i * 17 + 6) - 0.5) * 1.4) * 7;
      } else if (weatherSpec.kind === 'ash') {
        velocities[i * 3] = (seededRandom(i * 7 + 2) - 0.5) * 11;
        velocities[i * 3 + 1] = (1.3 + seededRandom(i * 11 + 4) * 1.9) * 6.5;
        velocities[i * 3 + 2] = (seededRandom(i * 17 + 6) - 0.5) * 11;
      } else {
        velocities[i * 3] = (seededRandom(i * 7 + 2) - 0.5) * 8;
        velocities[i * 3 + 1] = -(2.2 + seededRandom(i * 11 + 4) * 1.5) * 6.5;
        velocities[i * 3 + 2] = (seededRandom(i * 17 + 6) - 0.5) * 8;
      }

      tint.set(weatherSpec.palette[i % weatherSpec.palette.length]);
      colors[i * 3] = tint.r;
      colors[i * 3 + 1] = tint.g;
      colors[i * 3 + 2] = tint.b;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.computeBoundingSphere();

    return { geometry, positions, velocities, phases, capacity };
  }, [deviceParticleLimit, weatherSpec]);

  useEffect(() => {
    return () => {
      weatherData.geometry.dispose();
    };
  }, [weatherData]);

  const activeCount = useMemo(() => {
    const stormRatio = 0.65 + weatherSpec.intensity * 0.35;
    const minActive = Math.min(
      MIN_WEATHER_PARTICLES,
      Math.max(1, Math.round(weatherData.capacity * 0.65)),
    );
    return Math.max(
      minActive,
      Math.min(
        weatherData.capacity,
        Math.round(weatherData.capacity * stormRatio),
      ),
    );
  }, [weatherData.capacity, weatherSpec.intensity]);

  useEffect(() => {
    weatherData.geometry.setDrawRange(0, activeCount);
  }, [activeCount, weatherData]);

  useFrame((state, delta) => {
    if (prefersReducedMotion) return;
    const safeDelta = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const fx = focusTargetRef.current.x;
    const fz = focusTargetRef.current.z;
    const pos = weatherData.positions;
    const vel = weatherData.velocities;
    const phases = weatherData.phases;
    const swayBoost =
      weatherSpec.kind === 'rain' ? 0.15 : weatherSpec.kind === 'sand' ? 0.85 : 1.25;

    for (let i = 0; i < activeCount; i += 1) {
      const i3 = i * 3;
      const sway = Math.sin(t * 1.6 + phases[i]) * swayBoost;
      let nx = pos[i3] + (vel[i3] + sway) * safeDelta;
      let ny = pos[i3 + 1] + vel[i3 + 1] * safeDelta;
      let nz = pos[i3 + 2] + (vel[i3 + 2] + Math.cos(t * 1.3 + phases[i]) * swayBoost * 0.6) * safeDelta;

      const relX =
        ((((nx - fx + WEATHER_HALF_SPAN) % WEATHER_SPAN) + WEATHER_SPAN) % WEATHER_SPAN) -
        WEATHER_HALF_SPAN;
      const relZ =
        ((((nz - fz + WEATHER_HALF_SPAN) % WEATHER_SPAN) + WEATHER_SPAN) % WEATHER_SPAN) -
        WEATHER_HALF_SPAN;
      const relY =
        ((((ny - WEATHER_MIN_Y) % WEATHER_HEIGHT_SPAN) + WEATHER_HEIGHT_SPAN) %
          WEATHER_HEIGHT_SPAN) +
        WEATHER_MIN_Y;

      pos[i3] = fx + relX;
      pos[i3 + 1] = relY;
      pos[i3 + 2] = fz + relZ;
    }

    const posAttr = weatherData.geometry.attributes.position as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
  });

  return (
    <points geometry={weatherData.geometry} frustumCulled={false}>
      <pointsMaterial
        size={weatherSpec.size}
        map={softParticleTexture ?? undefined}
        alphaTest={0.01}
        sizeAttenuation
        vertexColors
        transparent
        opacity={weatherSpec.opacity}
        depthWrite={false}
      />
    </points>
  );
};

const PHOENIX_EMBER_COUNT = 36;
const PHOENIX_EMBER_COUNT_MEDIUM = 10;

const VOLCANO_LAVA_VERTEX_SHADER = /* glsl */ `
  varying vec2 vLocalUv;
  void main() {
    vLocalUv = uv * 2.0 - 1.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const VOLCANO_LAVA_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec2 vLocalUv;

  float lavaHash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float lavaNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(lavaHash(i), lavaHash(i + vec2(1.0, 0.0)), u.x),
      mix(lavaHash(i + vec2(0.0, 1.0)), lavaHash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    float r = clamp(length(vLocalUv), 0.0, 1.0);
    float pulse = 0.5 + 0.5 * sin(uTime * 1.45 - r * 3.1);
    vec2 flowUv = vLocalUv * 3.2 + vec2(uTime * 0.14, -uTime * 0.11);
    float n1 = lavaNoise(flowUv);
    float n2 = lavaNoise(flowUv * 2.15 + vec2(3.7, -2.4) + n1 * 0.85);
    float ridge = 1.0 - abs(n2 * 2.0 - 1.0);
    float coreHeat = 1.0 - smoothstep(0.12, 0.96, r);
    float veinHeat = smoothstep(0.38, 0.92, ridge) * (1.0 - smoothstep(0.68, 1.0, r));
    float thermal = clamp(coreHeat * 0.72 + veinHeat * 0.44 + pulse * 0.12 * coreHeat, 0.0, 1.0);

    vec3 basaltCrust = vec3(0.14, 0.055, 0.06);
    vec3 crimsonMagma = vec3(0.46, 0.09, 0.04);
    vec3 orangeFlow = vec3(0.86, 0.31, 0.06);
    vec3 goldCore = vec3(0.98, 0.72, 0.24);

    vec3 col = mix(basaltCrust, crimsonMagma, smoothstep(0.0, 0.35, thermal));
    col = mix(col, orangeFlow, smoothstep(0.32, 0.72, thermal));
    col = mix(col, goldCore, smoothstep(0.7, 1.0, thermal) * 0.88);
    // Soft AgX/ACES-safe intensity to avoid flat yellow/white burnout under Bloom
    float edgeFade = 1.0 - smoothstep(0.88, 1.0, r);
    col *= (0.9 + pulse * 0.14) * mix(0.62, 1.18, edgeFade);
    gl_FragColor = vec4(col, 1.0);
  }
`;

/**
 * کوه آتشفشان فعال با دهانه گدازه‌ای درخشان و ققنوس آتشین (Phoenix) در حال پرواز مداری + ذرات آتش
 */
const ActiveVolcanoAndPhoenix: React.FC<{
  position: [number, number, number];
  scaleMultiplier: number;
  prefersReducedMotion: boolean;
  isPhoenixTamed?: boolean;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality: GraphicsQuality;
  onSelectPhoenix?: () => void;
}> = ({
  position,
  scaleMultiplier,
  prefersReducedMotion,
  isPhoenixTamed = false,
  focusTargetRef,
  graphicsQuality,
  onSelectPhoenix,
}) => {
  const fineEffectsRef = useRef<THREE.Group | null>(null);
  const phoenixGroupRef = useRef<THREE.Group | null>(null);
  const leftWingRef = useRef<THREE.Group | null>(null);
  const rightWingRef = useRef<THREE.Group | null>(null);
  const lavaPoolRef = useRef<THREE.Mesh | null>(null);
  const smokeGroupRef = useRef<THREE.Group | null>(null);
  const emberMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const activeEmberCount =
    graphicsQuality !== 'high' ? PHOENIX_EMBER_COUNT_MEDIUM : PHOENIX_EMBER_COUNT;

  const basaltPbrSet = useMemo(
    () =>
      getProceduralPbrTextureSet('terrain_rock_cliff', graphicsQuality, {
        isAutoLite: graphicsQuality === 'low',
      }),
    [graphicsQuality],
  );
  const basaltNormalScale = useMemo(
    () => new THREE.Vector2(basaltPbrSet.normalScale * 0.9, basaltPbrSet.normalScale * 0.9),
    [basaltPbrSet.normalScale],
  );
  const volcanoLavaMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
        },
        vertexShader: VOLCANO_LAVA_VERTEX_SHADER,
        fragmentShader: VOLCANO_LAVA_FRAGMENT_SHADER,
        toneMapped: true,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      volcanoLavaMaterial.dispose();
    };
  }, [volcanoLavaMaterial]);

  const emberPool = useMemo(() => {
    const pos = new Float32Array(PHOENIX_EMBER_COUNT * 3);
    const vel = new Float32Array(PHOENIX_EMBER_COUNT * 3);
    const age = new Float32Array(PHOENIX_EMBER_COUNT);
    const life = new Float32Array(PHOENIX_EMBER_COUNT);

    for (let i = 0; i < PHOENIX_EMBER_COUNT; i += 1) {
      const a = (i / PHOENIX_EMBER_COUNT) * Math.PI * 2;
      pos[i * 3] = Math.cos(a) * 6.8;
      pos[i * 3 + 1] = 14.5 + seededRandom(i * 13 + 1) * 2.5;
      pos[i * 3 + 2] = Math.sin(a) * 6.8;
      vel[i * 3] = (seededRandom(i * 7 + 2) - 0.5) * 0.9;
      vel[i * 3 + 1] = -(1.8 + seededRandom(i * 11 + 3) * 1.4);
      vel[i * 3 + 2] = (seededRandom(i * 17 + 5) - 0.5) * 0.9;
      life[i] = 1.1 + seededRandom(i * 19 + 4) * 0.8;
      age[i] = seededRandom(i * 23 + 6) * life[i];
    }
    return { pos, vel, age, life };
  }, []);

  const orbitCursorRef = useRef(0);

  useEffect(() => {
    const emberMesh = emberMeshRef.current;
    if (!emberMesh) return;
    emberMesh.count = activeEmberCount;
    for (let i = 0; i < PHOENIX_EMBER_COUNT; i += 1) {
      emberMesh.setColorAt(i, _tempColor.set(i % 2 === 0 ? '#fde047' : '#f97316'));
    }
    if (emberMesh.instanceColor) {
      emberMesh.instanceColor.needsUpdate = true;
    }
  }, [activeEmberCount]);

  useFrame((state, delta) => {
    const fx = focusTargetRef ? focusTargetRef.current.x : state.camera.position.x;
    const fz = focusTargetRef ? focusTargetRef.current.z : state.camera.position.z;
    const distSq = (position[0] - fx) ** 2 + (position[2] - fz) ** 2;
    const maxVolcanoEffectDistSq = graphicsQuality !== 'high' ? 520 * 520 : 720 * 720;
    const showEffects = distSq <= maxVolcanoEffectDistSq;

    if (fineEffectsRef.current && fineEffectsRef.current.visible !== showEffects) {
      fineEffectsRef.current.visible = showEffects;
    }
    if (!showEffects) return;

    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);

    volcanoLavaMaterial.uniforms.uTime.value = prefersReducedMotion ? 0 : t;

    if (smokeGroupRef.current && !prefersReducedMotion) {
      smokeGroupRef.current.position.y = 14.2 + ((t * 1.1) % 3.2);
      smokeGroupRef.current.rotation.y = t * 0.25;
    }

    const orbitRadius = 7.4;
    const baseFlightY = 16.4;

    if (!prefersReducedMotion) {
      orbitCursorRef.current += dt * 0.72;
    }
    const angle = orbitCursorRef.current;
    const px = Math.cos(angle) * orbitRadius;
    const pz = Math.sin(angle) * orbitRadius;
    const py = baseFlightY + Math.sin(t * 2.4) * 0.65;

    if (phoenixGroupRef.current) {
      phoenixGroupRef.current.position.set(px, py, pz);
      // رو به جهت حرکت مماسی مدار با کمی خم شدن به داخل پیچ
      const tangentYaw = -angle;
      phoenixGroupRef.current.rotation.set(0.08, tangentYaw, 0.24);
    }

    if (leftWingRef.current && rightWingRef.current && !prefersReducedMotion) {
      const flap = Math.sin(t * 8.2) * 0.58;
      leftWingRef.current.rotation.z = flap;
      rightWingRef.current.rotation.z = -flap;
    }

    const emberMesh = emberMeshRef.current;
    if (emberMesh) {
      emberMesh.count = activeEmberCount;
      for (let i = 0; i < activeEmberCount; i += 1) {
        if (!prefersReducedMotion) {
          emberPool.age[i] += dt;
        }
        if (emberPool.age[i] >= emberPool.life[i]) {
          emberPool.age[i] = 0;
          emberPool.pos[i * 3] = px + (seededRandom(i * 3 + t) - 0.5) * 0.7;
          emberPool.pos[i * 3 + 1] = py - 0.15;
          emberPool.pos[i * 3 + 2] = pz + (seededRandom(i * 5 + t) - 0.5) * 0.7;
        } else if (!prefersReducedMotion) {
          emberPool.pos[i * 3] += emberPool.vel[i * 3] * dt;
          emberPool.pos[i * 3 + 1] += emberPool.vel[i * 3 + 1] * dt;
          emberPool.pos[i * 3 + 2] += emberPool.vel[i * 3 + 2] * dt;
        }

        const progress = emberPool.age[i] / emberPool.life[i];
        const scale = Math.max(0.02, (1 - progress) * 1.15);
        _tempObj.position.set(
          emberPool.pos[i * 3],
          emberPool.pos[i * 3 + 1],
          emberPool.pos[i * 3 + 2],
        );
        _tempObj.rotation.set(progress * 3, progress * 2, 0);
        _tempObj.scale.set(scale, scale, scale);
        _tempObj.updateMatrix();
        emberMesh.setMatrixAt(i, _tempObj.matrix);
        emberMesh.setColorAt(
          i,
          _tempColor.set(progress < 0.45 ? '#fde047' : '#f97316'),
        );
      }
      emberMesh.instanceMatrix.needsUpdate = true;
      if (emberMesh.instanceColor) emberMesh.instanceColor.needsUpdate = true;
    }
  });

  return (
    <group position={position} scale={scaleMultiplier}>
      {/* برچسب شناور آتشفشان و ققنوس */}
      <WorldHtml
        position={[0, 19.6, 0]}
        center
        distanceFactor={320}
        zIndexRange={[10, 1]}
        style={{ pointerEvents: 'none' }}
      >
        <div
          dir="rtl"
          className={`pointer-events-none select-none whitespace-nowrap rounded-xl px-2.5 py-1 shadow-[0_6px_22px_rgba(249,115,22,0.4)] text-center border ${
            isPhoenixTamed
              ? 'bg-[#091d14]/95 border-emerald-400/80'
              : 'bg-[#180b07]/95 border-orange-400/75'
          }`}
        >
          <span className="text-[11px] font-extrabold text-amber-200">
            {isPhoenixTamed
              ? '🌋 آتشفشان گدازان · 🔥 ققنوس رام‌شده 🏅'
              : '🌋 آتشفشان گدازان · 🔥 ققنوس آتشین (کلیک برای رام کردن)'}
          </span>
        </div>
      </WorldHtml>

      {/* مخروط اصلی آتشفشان (سنگ بازالت تیره با بافت صخره و درخشش حرارتی ملایم) */}
      <mesh position={[0, 6.4, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[4.15, 15.2, 12.8, 24, 3]} />
        <meshStandardMaterial
          color="#322c36"
          map={basaltPbrSet.albedoMap}
          roughnessMap={basaltPbrSet.roughnessMap}
          normalMap={basaltPbrSet.normalMap ?? undefined}
          normalScale={basaltNormalScale}
          emissive="#4a1810"
          emissiveIntensity={0.28}
          roughness={1.0}
          metalness={0.08}
        />
      </mesh>

      {/* لبه‌های صخره‌ای پیرامون دهانه و دامنه آتشفشان */}
      {[0, 1, 2, 3, 4].map((idx) => {
        const ang = (idx / 5) * Math.PI * 2 + 0.3;
        return (
          <mesh
            key={idx}
            position={[Math.cos(ang) * 9.2, 2.9, Math.sin(ang) * 9.2]}
            rotation={[0, ang, 0]}
            castShadow
            receiveShadow
          >
            <coneGeometry args={[4.6, 6.2, 10]} />
            <meshStandardMaterial
              color="#28232d"
              map={basaltPbrSet.albedoMap}
              roughnessMap={basaltPbrSet.roughnessMap}
              normalMap={basaltPbrSet.normalMap ?? undefined}
              normalScale={basaltNormalScale}
              emissive="#2b120e"
              emissiveIntensity={0.14}
              roughness={1.0}
              metalness={0.06}
            />
          </mesh>
        );
      })}

      {/* دریاچه گدازه مذاب زنده درون دهانه آتشفشان (گرادیان حرارتی با شیدر، هماهنگ با AgX/ACES و Bloom) */}
      <mesh
        ref={lavaPoolRef}
        position={[0, 12.82, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={volcanoLavaMaterial}
      >
        <circleGeometry args={[3.9, 28]} />
      </mesh>

      {/* جویبارهای گدازه خنک‌شونده در شیب کوه */}
      {[0.4, 2.2, 4.1].map((ang, idx) => (
        <mesh
          key={idx}
          position={[Math.cos(ang) * 6.8, 7.6, Math.sin(ang) * 6.8]}
          rotation={[0, -ang + Math.PI / 2, -0.68]}
        >
          <boxGeometry args={[0.62, 8.6, 0.2]} />
          <meshStandardMaterial
            color="#5c170f"
            emissive="#c2410c"
            emissiveIntensity={1.15}
            roughness={0.62}
            toneMapped
          />
        </mesh>
      ))}

      {/* نور گرم دهانه آتشفشان (در حالت متوسط موبایل برای سبک‌تر شدن غیرفعال می‌شود) */}
      {graphicsQuality === 'high' && (
        <pointLight position={[0, 14.5, 0]} color="#fb923c" intensity={4.8} distance={380} />
      )}

      {/* دود، ققنوس و ذرات آتش (در فاصله دور از دید دوربین مخفی می‌شوند) */}
      <group ref={fineEffectsRef}>
        {/* ابر دود خاکستری ملایم بالای دهانه */}
        <group ref={smokeGroupRef} position={[0, 14.2, 0]}>
          <mesh position={[0, 0, 0]}>
            <sphereGeometry args={[1.45, 8, 8]} />
            <meshStandardMaterial color="#44403c" transparent opacity={0.42} roughness={1} />
          </mesh>
          <mesh position={[0.9, 1.1, -0.6]}>
            <sphereGeometry args={[1.15, 8, 8]} />
            <meshStandardMaterial color="#57534e" transparent opacity={0.32} roughness={1} />
          </mesh>
        </group>

      {/* ققنوس آتشین (Phoenix) در حال پرواز دایره‌ای بالای دهانه (قابل کلیک برای رام کردن) */}
      <group
        ref={phoenixGroupRef}
        position={[7.4, 16.4, 0]}
        onClick={(e) => {
          if (!onSelectPhoenix) return;
          e.stopPropagation();
          onSelectPhoenix();
        }}
        onPointerOver={(e) => {
          if (!onSelectPhoenix) return;
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto';
        }}
      >
        {/* ناحیه کلیک نامرئی سخاوتمندانه پیرامون ققنوس برای کلیک راحت روی موبایل و دسکتاپ */}
        <mesh visible={false}>
          <sphereGeometry args={[2.3, 8, 8]} />
          <meshBasicMaterial transparent opacity={0} />
        </mesh>

        {/* بدن کشیده طلایی-نارنجی */}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <capsuleGeometry args={[0.36, 1.05, 6, 10]} />
          <meshStandardMaterial
            color="#fb923c"
            emissive="#f97316"
            emissiveIntensity={1.9}
            toneMapped={false}
          />
        </mesh>
        {/* سر و تاج آتشین ققنوس */}
        <mesh position={[0, 0.24, 0.85]}>
          <sphereGeometry args={[0.28, 10, 8]} />
          <meshStandardMaterial
            color="#fde047"
            emissive="#f59e0b"
            emissiveIntensity={2.1}
            toneMapped={false}
          />
        </mesh>
        <mesh position={[0, 0.2, 1.18]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.1, 0.34, 6]} />
          <meshStandardMaterial color="#fef08a" emissive="#fbbf24" emissiveIntensity={2.0} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.56, 0.72]} rotation={[-0.45, 0, 0]}>
          <coneGeometry args={[0.12, 0.45, 5]} />
          <meshStandardMaterial color="#ef4444" emissive="#f97316" emissiveIntensity={2.2} toneMapped={false} />
        </mesh>
        {/* پرهای بلند دم ققنوس */}
        {[-0.22, 0, 0.22].map((ox, idx) => (
          <mesh
            key={idx}
            position={[ox, -0.05, -1.28]}
            rotation={[-Math.PI / 2 + 0.14, ox * 0.4, 0]}
          >
            <coneGeometry args={[0.14, 1.35, 5]} />
            <meshStandardMaterial
              color={idx === 1 ? '#fde047' : '#f97316'}
              emissive="#fb923c"
              emissiveIntensity={2.15}
              toneMapped={false}
            />
          </mesh>
        ))}

        {/* بال چپ */}
        <group ref={leftWingRef} position={[-0.32, 0.12, 0.1]}>
          <mesh position={[-1.05, 0, 0]} rotation={[0, 0, 0.08]}>
            <boxGeometry args={[1.95, 0.08, 0.72]} />
            <meshStandardMaterial
              color="#fb923c"
              emissive="#f97316"
              emissiveIntensity={2.0}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[-2.1, 0.04, -0.15]} rotation={[0, 0.25, Math.PI / 2]}>
            <coneGeometry args={[0.3, 0.95, 5]} />
            <meshStandardMaterial
              color="#fde047"
              emissive="#fbbf24"
              emissiveIntensity={2.25}
              toneMapped={false}
            />
          </mesh>
        </group>

        {/* بال راست */}
        <group ref={rightWingRef} position={[0.32, 0.12, 0.1]}>
          <mesh position={[1.05, 0, 0]} rotation={[0, 0, -0.08]}>
            <boxGeometry args={[1.95, 0.08, 0.72]} />
            <meshStandardMaterial
              color="#fb923c"
              emissive="#f97316"
              emissiveIntensity={2.0}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[2.1, 0.04, -0.15]} rotation={[0, -0.25, -Math.PI / 2]}>
            <coneGeometry args={[0.3, 0.95, 5]} />
            <meshStandardMaterial
              color="#fde047"
              emissive="#fbbf24"
              emissiveIntensity={2.25}
              toneMapped={false}
            />
          </mesh>
        </group>
      </group>

      {/* ذرات آتش ریزان از ققنوس در حال پرواز (InstancedMesh) */}
        <instancedMesh
          ref={emberMeshRef}
          args={[undefined, undefined, PHOENIX_EMBER_COUNT]}
          frustumCulled={false}
        >
          <octahedronGeometry args={[0.17, 0]} />
          <meshStandardMaterial
            emissive="#fb923c"
            emissiveIntensity={2.3}
            toneMapped={false}
          />
        </instancedMesh>
      </group>
    </group>
  );
};

/**
 * تایتان یخی بزرگ (Ice Titan) نگهبان منطقه قطب شمال
 */
const IceTitanCreature: React.FC<{
  position: [number, number, number];
  rotationY: number;
  phaseOffset: number;
  prefersReducedMotion: boolean;
  isTamed?: boolean;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality: GraphicsQuality;
  onSelectTitan?: () => void;
}> = ({
  position,
  rotationY,
  phaseOffset,
  prefersReducedMotion,
  isTamed = false,
  focusTargetRef,
  graphicsQuality,
  onSelectTitan,
}) => {
  const rootRef = useRef<THREE.Group | null>(null);
  const torsoRef = useRef<THREE.Group | null>(null);
  const headRef = useRef<THREE.Group | null>(null);
  const leftArmRef = useRef<THREE.Group | null>(null);
  const rightArmRef = useRef<THREE.Group | null>(null);

  useFrame((state) => {
    const root = rootRef.current;
    if (root) {
      const fx = focusTargetRef ? focusTargetRef.current.x : state.camera.position.x;
      const fz = focusTargetRef ? focusTargetRef.current.z : state.camera.position.z;
      const distSq = (position[0] - fx) ** 2 + (position[2] - fz) ** 2;
      const maxDistSq = graphicsQuality !== 'high' ? 520 * 520 : 700 * 700;
      const isVisible = distSq <= maxDistSq;
      if (root.visible !== isVisible) root.visible = isVisible;
      if (!isVisible) return;
    }

    if (prefersReducedMotion) return;
    const t = state.clock.elapsedTime + phaseOffset;
    if (torsoRef.current) {
      torsoRef.current.position.y = Math.sin(t * 1.4) * 0.1;
    }
    if (headRef.current) {
      headRef.current.rotation.y = Math.sin(t * 0.8) * 0.28;
    }
    if (leftArmRef.current && rightArmRef.current) {
      leftArmRef.current.rotation.x = Math.sin(t * 1.2) * 0.16;
      rightArmRef.current.rotation.x = -Math.sin(t * 1.2) * 0.16;
    }
  });

  return (
    <group
      ref={rootRef}
      position={position}
      rotation={[0, rotationY, 0]}
      scale={8.5}
      onClick={(e) => {
        if (!onSelectTitan) return;
        e.stopPropagation();
        onSelectTitan();
      }}
      onPointerOver={(e) => {
        if (!onSelectTitan) return;
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'auto';
      }}
    >
      <WorldHtml
        position={[0, 6.4, 0]}
        center
        distanceFactor={300}
        zIndexRange={[10, 1]}
        style={{ pointerEvents: 'none' }}
      >
        <div
          dir="rtl"
          className={`pointer-events-none select-none whitespace-nowrap rounded-lg px-2 py-0.5 text-[10px] font-extrabold shadow-lg border ${
            isTamed
              ? 'bg-[#082218]/92 border-emerald-400/80 text-emerald-100'
              : 'bg-[#081528]/90 border-sky-300/70 text-sky-100'
          }`}
        >
          {isTamed ? '🧊 تایتان یخی رام‌شده 🏅' : '🧊 تایتان یخی (کلیک برای رام کردن)'}
        </div>
      </WorldHtml>

      <group ref={torsoRef}>
        {/* پاهای ستبر یخی */}
        <mesh position={[-0.72, 1.05, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.82, 2.1, 0.92]} />
          <meshStandardMaterial color="#bae6fd" roughness={0.32} metalness={0.22} />
        </mesh>
        <mesh position={[0.72, 1.05, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.82, 2.1, 0.92]} />
          <meshStandardMaterial color="#bae6fd" roughness={0.32} metalness={0.22} />
        </mesh>

        {/* تنه عظیم بلورین */}
        <mesh position={[0, 3.05, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.35, 2.1, 1.45]} />
          <meshStandardMaterial color="#e0f2fe" roughness={0.26} metalness={0.28} />
        </mesh>

        {/* قلب بلورین درخشان سینه */}
        <mesh position={[0, 3.15, 0.76]}>
          <octahedronGeometry args={[0.42, 0]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#0ea5e9"
            emissiveIntensity={2.0}
            toneMapped={false}
          />
        </mesh>

        {/* سر و تاج کریستالی یخ */}
        <group ref={headRef} position={[0, 4.45, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.92, 0.88, 0.88]} />
            <meshStandardMaterial color="#f0f9ff" roughness={0.25} metalness={0.3} />
          </mesh>
          {/* چشم‌های آبی نورانی */}
          <mesh position={[-0.2, 0.08, 0.45]}>
            <boxGeometry args={[0.16, 0.1, 0.05]} />
            <meshStandardMaterial color="#7dd3fc" emissive="#38bdf8" emissiveIntensity={2.2} toneMapped={false} />
          </mesh>
          <mesh position={[0.2, 0.08, 0.45]}>
            <boxGeometry args={[0.16, 0.1, 0.05]} />
            <meshStandardMaterial color="#7dd3fc" emissive="#38bdf8" emissiveIntensity={2.2} toneMapped={false} />
          </mesh>
          {/* شاخ‌ها / قله‌های کریستالی سر */}
          <mesh position={[-0.32, 0.72, 0]} rotation={[0, 0, 0.2]}>
            <coneGeometry args={[0.18, 0.75, 5]} />
            <meshStandardMaterial color="#7dd3fc" emissive="#0284c7" emissiveIntensity={0.7} roughness={0.2} />
          </mesh>
          <mesh position={[0.32, 0.72, 0]} rotation={[0, 0, -0.2]}>
            <coneGeometry args={[0.18, 0.75, 5]} />
            <meshStandardMaterial color="#7dd3fc" emissive="#0284c7" emissiveIntensity={0.7} roughness={0.2} />
          </mesh>
        </group>

        {/* بازوهای سنگی-یخی عظیم */}
        <group ref={leftArmRef} position={[-1.55, 3.7, 0]}>
          <mesh position={[0, 0.15, 0]} castShadow>
            <coneGeometry args={[0.52, 0.9, 5]} />
            <meshStandardMaterial color="#7dd3fc" roughness={0.24} metalness={0.28} />
          </mesh>
          <mesh position={[-0.12, -0.95, 0]} castShadow>
            <boxGeometry args={[0.72, 1.85, 0.78]} />
            <meshStandardMaterial color="#bae6fd" roughness={0.3} metalness={0.24} />
          </mesh>
        </group>
        <group ref={rightArmRef} position={[1.55, 3.7, 0]}>
          <mesh position={[0, 0.15, 0]} castShadow>
            <coneGeometry args={[0.52, 0.9, 5]} />
            <meshStandardMaterial color="#7dd3fc" roughness={0.24} metalness={0.28} />
          </mesh>
          <mesh position={[0.12, -0.95, 0]} castShadow>
            <boxGeometry args={[0.72, 1.85, 0.78]} />
            <meshStandardMaterial color="#bae6fd" roughness={0.3} metalness={0.24} />
          </mesh>
        </group>
      </group>
    </group>
  );
};

interface ProceduralHouseMeshProps {
  seedSkin: SeedSkin;
  raceArchetype: RaceArchetype;
  variantIndex: number;
  isHighlighted: boolean;
  nightIntensity?: number;
  archStylePalette?: ArchitecturalStylePalette;
  snowRoofBlend01?: number;
  allowDecorShadows?: boolean;
}

/**
 * مدل چندبخشی خانه هم‌سبک ارگ مرکزی (پالت سنگ گرم/کرم، سقف شیروانی آبی‌سربی/سفالی با لبه‌های پیش‌آمده،
 * پایه سنگی پله‌ای، تیرک‌های چوبی گوشه، درب قوسی، پنجره‌های گرم نورانی و دودکش/پرچم)
 */
const ProceduralHouseMesh: React.FC<ProceduralHouseMeshProps> = ({
  seedSkin,
  raceArchetype,
  variantIndex,
  isHighlighted,
  nightIntensity = 0,
  archStylePalette,
  snowRoofBlend01 = 0,
  allowDecorShadows = true,
}) => {
  const palette = RACE_HOUSE_PALETTES[raceArchetype] ?? RACE_HOUSE_PALETTES.human;
  const roofGeo = useMemo(
    () => getGabledRoofGeometry(variantIndex % 3 === 1),
    [variantIndex],
  );
  const archGeo = useMemo(() => getGateArchGeometry(), []);

  const wallColor = useMemo(() => {
    const base = palette.walls[variantIndex % palette.walls.length];
    const styled = archStylePalette ? blendHexColors(base, archStylePalette.wallHex, 0.58) : base;
    return tintColor(styled, seedSkin.primaryColor, 0.06);
  }, [palette.walls, variantIndex, seedSkin.primaryColor, archStylePalette]);
  const upperWallColor = useMemo(
    () => tintColor(wallColor, '#fffbeb', 0.22),
    [wallColor],
  );
  const roofColor = useMemo(() => {
    const base = palette.roofs[variantIndex % palette.roofs.length];
    const styled = archStylePalette ? blendHexColors(base, archStylePalette.roofHex, 0.62) : base;
    const tinted = tintColor(styled, seedSkin.accentColor, 0.08);
    return snowRoofBlend01 > 0 ? blendHexColors(tinted, '#eef6ff', snowRoofBlend01 * 0.62) : tinted;
  }, [palette.roofs, variantIndex, seedSkin.accentColor, archStylePalette, snowRoofBlend01]);
  const bannerColor = useMemo(() => {
    const base = archStylePalette ? archStylePalette.accentHex : palette.banner;
    return tintColor(base, seedSkin.accentColor, 0.25);
  }, [palette.banner, seedSkin.accentColor, archStylePalette]);
  const trimColor = useMemo(
    () => (archStylePalette ? blendHexColors(palette.trim, archStylePalette.trimHex, 0.55) : palette.trim),
    [palette.trim, archStylePalette],
  );

  // 5 distinct residential silhouettes so neighboring plots never repeat:
  // 0: classic half-timbered cottage + flowerbox, 1: tall two-story jettied townhouse + dormer,
  // 2: L-wing artisan courtyard residence, 3: hip-roof villa + corner stair turret,
  // 4: terraced stepped residence + wooden roof pergola
  const styleVariant = variantIndex % 5;
  const windowGlow = 0.22 + nightIntensity * 2.15;
  const lanternGlow = (isHighlighted ? 1.65 : 0.65) + nightIntensity * 1.75;
  const windowColor =
    nightIntensity > 0.14 ? (archStylePalette?.windowGlowHex ?? '#fef08a') : '#fed7aa';
  const bodyH = styleVariant === 1 ? 0.52 : styleVariant === 3 ? 0.45 : styleVariant === 4 ? 0.38 : 0.42;
  const wallTopY = 0.12 + bodyH;

  const houseBatchKey = `house_${raceArchetype}_${styleVariant}_${wallColor}_${roofColor}_${bannerColor}_${Math.round(nightIntensity * 4)}_${Math.round(snowRoofBlend01 * 4)}_${isHighlighted ? 1 : 0}`;

  return (
    <StaticMergedGroup
      batchKey={houseBatchKey}
      castShadow={allowDecorShadows}
      receiveShadow={allowDecorShadows}
    >
      {/* حلقه انتخاب/هاور روی زمین فقط هنگام هاور یا انتخاب */}
      {isHighlighted && (
        <mesh position={[0, 0.018, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.58, 0.67, 24]} />
          <meshBasicMaterial color="#fbbf24" transparent opacity={0.92} depthWrite={false} />
        </mesh>
      )}

      {/* پایه سنگی پله‌ای هماهنگ با سکوی ارگ مرکزی */}
      <mesh position={[0, 0.045, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.92, 0.09, 0.84]} />
        <meshStandardMaterial color={palette.stone} roughness={0.9} metalness={0.08} />
      </mesh>
      <mesh position={[0, 0.105, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.84, 0.04, 0.76]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.82} metalness={0.12} />
      </mesh>
      {/* پله سنگی جلوی درب */}
      <mesh position={[0, 0.04, 0.43]} castShadow receiveShadow>
        <boxGeometry args={[0.3, 0.07, 0.12]} />
        <meshStandardMaterial color={palette.stone} roughness={0.88} metalness={0.1} />
      </mesh>

      {/* بدنه اصلی خانه با دیوار سنگ/گچ گرم */}
      <mesh position={[0, 0.12 + bodyH * 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[styleVariant === 3 ? 0.72 : 0.76, bodyH, 0.68]} />
        <meshStandardMaterial color={wallColor} roughness={0.82} metalness={0.04} />
      </mesh>

      {/* قاب‌بندی و تیرک‌های چوبی گوشه‌های دیوار (Timber Corner Trim) */}
      {[
        [-0.38, -0.34],
        [0.38, -0.34],
        [-0.38, 0.34],
        [0.38, 0.34],
      ].map(([cx, cz], idx) => (
        <mesh key={`corner_${idx}`} position={[cx, 0.12 + bodyH * 0.5, cz]} castShadow>
          <boxGeometry args={[0.055, bodyH + 0.02, 0.055]} />
          <meshStandardMaterial color={trimColor} roughness={0.68} metalness={0.12} />
        </mesh>
      ))}

      {/* کمربند و قرنیز چوبی زیر لبه سقف */}
      <mesh position={[0, wallTopY + 0.015, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.84, 0.045, 0.76]} />
        <meshStandardMaterial color={trimColor} roughness={0.64} metalness={0.16} />
      </mesh>

      {/* جزئیات تیپ ۰: جعبه‌گل چوبی زیر پنجره جلو */}
      {styleVariant === 0 && (
        <group position={[-0.23, 0.24, 0.37]}>
          <mesh castShadow>
            <boxGeometry args={[0.16, 0.045, 0.06]} />
            <meshStandardMaterial color={palette.trim} roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.032, 0]}>
            <boxGeometry args={[0.14, 0.03, 0.045]} />
            <meshStandardMaterial color="#16a34a" roughness={0.85} />
          </mesh>
        </group>
      )}

      {/* پیش‌آمدگی طبقه بالا و پنجره سقفی (Dormer) در تیپ ۱ */}
      {styleVariant === 1 && (
        <group>
          <mesh position={[0, 0.12 + bodyH * 0.52, 0]} castShadow>
            <boxGeometry args={[0.82, 0.04, 0.74]} />
            <meshStandardMaterial color={palette.trim} roughness={0.68} metalness={0.12} />
          </mesh>
          <group position={[0, wallTopY + 0.2, 0.28]}>
            <mesh castShadow>
              <boxGeometry args={[0.2, 0.16, 0.18]} />
              <meshStandardMaterial color={upperWallColor} roughness={0.78} />
            </mesh>
            <mesh position={[0, 0, 0.095]}>
              <boxGeometry args={[0.11, 0.1, 0.02]} />
              <meshStandardMaterial
                color={windowColor}
                emissive="#f59e0b"
                emissiveIntensity={windowGlow}
                toneMapped={nightIntensity < 0.25}
              />
            </mesh>
            <mesh position={[0, 0.12, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
              <coneGeometry args={[0.16, 0.11, 4]} />
              <meshStandardMaterial color={roofColor} roughness={0.55} />
            </mesh>
          </group>
        </group>
      )}

      {/* بال جانبی کارگاهی-مسکونی با سقف متقاطع در تیپ ۲ */}
      {styleVariant === 2 && (
        <group position={[0.42, 0.12, -0.04]}>
          <mesh position={[0, 0.15, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.26, 0.3, 0.44]} />
            <meshStandardMaterial color={upperWallColor} roughness={0.8} metalness={0.05} />
          </mesh>
          <mesh
            geometry={roofGeo}
            position={[0, 0.3, 0]}
            rotation={[0, Math.PI / 2, 0]}
            scale={[0.48, 0.36, 0.34]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial color={roofColor} roughness={0.56} metalness={0.16} />
          </mesh>
        </group>
      )}

      {/* برجک پلکان استوانه‌ای گوشه برای ویلای سقف هرمی در تیپ ۳ */}
      {styleVariant === 3 && (
        <group position={[-0.36, 0.12, 0.26]}>
          <mesh position={[0, 0.32, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.145, 0.16, 0.64, 9]} />
            <meshStandardMaterial color={upperWallColor} roughness={0.78} metalness={0.06} />
          </mesh>
          <mesh position={[0, 0.76, 0]} castShadow>
            <coneGeometry args={[0.19, 0.26, 9]} />
            <meshStandardMaterial color={roofColor} roughness={0.5} metalness={0.18} />
          </mesh>
        </group>
      )}

      {/* سقف متنوع براساس تیپ معماری (شیروانی، هرمی ۴ضلعی، یا تراس پلکانی با آلاچیق چوبی) */}
      {styleVariant === 3 ? (
        <group position={[0, wallTopY + 0.02, 0]}>
          <mesh position={[0, 0.19, 0]} rotation={[0, Math.PI / 4, 0]} castShadow receiveShadow>
            <coneGeometry args={[0.62, 0.38, 4]} />
            <meshStandardMaterial color={roofColor} roughness={0.5} metalness={0.18} />
          </mesh>
          <mesh position={[0, 0.4, 0]}>
            <octahedronGeometry args={[0.045, 0]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.35} metalness={0.7} />
          </mesh>
        </group>
      ) : styleVariant === 4 ? (
        <group position={[0, wallTopY + 0.02, 0]}>
          {/* جان‌پناه تراس بام + طبقه دوم عقب‌نشسته */}
          <mesh position={[0, 0.04, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.8, 0.08, 0.72]} />
            <meshStandardMaterial color={palette.stone} roughness={0.85} />
          </mesh>
          <mesh position={[-0.1, 0.18, -0.08]} castShadow receiveShadow>
            <boxGeometry args={[0.48, 0.24, 0.46]} />
            <meshStandardMaterial color={upperWallColor} roughness={0.78} />
          </mesh>
          <mesh position={[-0.1, 0.32, -0.08]} castShadow>
            <boxGeometry args={[0.54, 0.05, 0.52]} />
            <meshStandardMaterial color={roofColor} roughness={0.55} />
          </mesh>
          {/* سایبان چوبی (Pergola) روی تراس جلویی */}
          {[0.18, 0.32].map((px, i) => (
            <mesh key={`perg_p_${i}`} position={[px, 0.18, 0.22]} castShadow>
              <cylinderGeometry args={[0.018, 0.02, 0.24, 5]} />
              <meshStandardMaterial color={palette.trim} roughness={0.76} />
            </mesh>
          ))}
          <mesh position={[0.24, 0.3, 0.12]} castShadow>
            <boxGeometry args={[0.24, 0.025, 0.32]} />
            <meshStandardMaterial color={palette.trim} roughness={0.72} />
          </mesh>
        </group>
      ) : (
        <>
          {/* سقف شیروانی با لبه‌های پیش‌آمده (Sloped Gabled Roof with Overhanging Eaves) */}
          <mesh
            geometry={roofGeo}
            position={[0, wallTopY + 0.02, 0]}
            scale={[0.88, styleVariant === 1 ? 0.62 : 0.72, 0.78]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial color={roofColor} roughness={0.52} metalness={0.18} />
          </mesh>

          {/* مثلثی گچ‌کاری نمای شیروانی جلو */}
          <mesh position={[0, wallTopY + 0.16, 0.34]} castShadow>
            <coneGeometry args={[0.37, 0.3, 3]} />
            <meshStandardMaterial color={upperWallColor} roughness={0.82} metalness={0.04} />
          </mesh>
          {/* تیرک خط‌الرأس بام */}
          <mesh position={[0, wallTopY + (styleVariant === 1 ? 0.44 : 0.37), 0]} castShadow>
            <boxGeometry args={[0.055, 0.055, 0.88]} />
            <meshStandardMaterial color={palette.trim} roughness={0.58} metalness={0.22} />
          </mesh>

          {/* دودکش سنگی با کلاهک روی شیب سقف */}
          <group position={[-0.22, wallTopY + 0.2, -0.15]}>
            <mesh position={[0, 0.11, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.12, 0.26, 0.12]} />
              <meshStandardMaterial color={palette.stone} roughness={0.88} metalness={0.1} />
            </mesh>
            <mesh position={[0, 0.25, 0]} castShadow>
              <boxGeometry args={[0.16, 0.04, 0.16]} />
              <meshStandardMaterial color="#475569" roughness={0.8} metalness={0.18} />
            </mesh>
          </group>
        </>
      )}

      {/* درب ورودی قوسی (Arched Stone Surround + Recessed Wooden Door) */}
      <group position={[0, 0.12, 0.345]}>
        <mesh geometry={archGeo} scale={[0.115, 0.21, 0.12]} castShadow>
          <meshStandardMaterial color={palette.stone} roughness={0.84} metalness={0.12} />
        </mesh>
        <mesh position={[0, 0.11, -0.005]} castShadow>
          <boxGeometry args={[0.15, 0.21, 0.032]} />
          <meshStandardMaterial color={palette.door} roughness={0.76} metalness={0.12} />
        </mesh>
        {/* سایبان کوچک چوبی بالای درب */}
        <mesh position={[0, 0.27, 0.055]} rotation={[0.32, 0, 0]} castShadow>
          <boxGeometry args={[0.26, 0.025, 0.12]} />
          <meshStandardMaterial color={roofColor} roughness={0.58} metalness={0.16} />
        </mesh>
        {/* فانوس گرم ورودی */}
        <mesh position={[0.145, 0.22, 0.045]}>
          <octahedronGeometry args={[0.036, 0]} />
          <meshStandardMaterial
            color={palette.lantern}
            emissive="#fbbf24"
            emissiveIntensity={lanternGlow}
            roughness={0.22}
            toneMapped={nightIntensity < 0.25}
          />
        </mesh>
      </group>

      {/* پنجره‌های گرم نورانی با قاب چوبی در نما و دیوارهای جانبی */}
      {[
        { pos: [-0.23, 0.33, 0.348] as [number, number, number], size: [0.11, 0.12, 0.025] as [number, number, number], frame: [0.145, 0.155, 0.018] as [number, number, number] },
        { pos: [0.23, 0.33, 0.348] as [number, number, number], size: [0.11, 0.12, 0.025] as [number, number, number], frame: [0.145, 0.155, 0.018] as [number, number, number] },
      ].map((win, idx) => (
        <group key={`fwin_${idx}`} position={win.pos}>
          <mesh castShadow>
            <boxGeometry args={win.frame} />
            <meshStandardMaterial color={palette.trim} roughness={0.7} metalness={0.1} />
          </mesh>
          <mesh position={[0, 0, 0.008]}>
            <boxGeometry args={win.size} />
            <meshStandardMaterial
              color={windowColor}
              emissive="#f59e0b"
              emissiveIntensity={windowGlow}
              roughness={0.22}
              toneMapped={nightIntensity < 0.25}
            />
          </mesh>
        </group>
      ))}
      <group position={[-0.388, 0.34, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.02, 0.15, 0.2]} />
          <meshStandardMaterial color={palette.trim} roughness={0.7} metalness={0.1} />
        </mesh>
        <mesh position={[-0.008, 0, 0]}>
          <boxGeometry args={[0.018, 0.115, 0.16]} />
          <meshStandardMaterial
            color={windowColor}
            emissive="#fb923c"
            emissiveIntensity={windowGlow}
            roughness={0.22}
            toneMapped={nightIntensity < 0.25}
          />
        </mesh>
      </group>
      {styleVariant !== 2 && (
        <group position={[0.388, 0.34, 0]}>
          <mesh castShadow>
            <boxGeometry args={[0.02, 0.15, 0.2]} />
            <meshStandardMaterial color={palette.trim} roughness={0.7} metalness={0.1} />
          </mesh>
          <mesh position={[0.008, 0, 0]}>
            <boxGeometry args={[0.018, 0.115, 0.16]} />
            <meshStandardMaterial
              color={windowColor}
              emissive="#fbbf24"
              emissiveIntensity={windowGlow}
              roughness={0.22}
              toneMapped={nightIntensity < 0.25}
            />
          </mesh>
        </group>
      )}

      {/* پرچم کوچک دیواری برای هماهنگی با تزیینات ارگ مرکزی در تیپ ۱ */}
      {styleVariant === 1 && (
        <group position={[0.24, wallTopY - 0.04, 0.365]}>
          <mesh position={[0, 0.06, 0]}>
            <boxGeometry args={[0.13, 0.018, 0.02]} />
            <meshStandardMaterial color="#d97706" roughness={0.35} metalness={0.72} />
          </mesh>
          <mesh position={[0, -0.02, 0]}>
            <boxGeometry args={[0.1, 0.15, 0.014]} />
            <meshStandardMaterial color={bannerColor} roughness={0.55} metalness={0.14} />
          </mesh>
        </group>
      )}
    </StaticMergedGroup>
  );
};

interface ProceduralBarracksMeshProps {
  isHighlighted: boolean;
  nightIntensity?: number;
  archStylePalette?: ArchitecturalStylePalette;
  snowRoofBlend01?: number;
  allowDecorShadows?: boolean;
}

/**
 * سربازخانه و تالار نگهبانی هم‌سبک ارگ مرکزی (دیوارهای سنگی گرم، برجک‌های کناری با بام سربی/سفالی،
 * دروازه قوسی، کنگره‌های سنگی و بیرق صنف نگهبانان)
 */
const ProceduralBarracksMesh: React.FC<ProceduralBarracksMeshProps> = ({
  isHighlighted,
  nightIntensity = 0,
  archStylePalette,
  snowRoofBlend01 = 0,
  allowDecorShadows = true,
}) => {
  const roofGeo = useMemo(() => getGabledRoofGeometry(false), []);
  const archGeo = useMemo(() => getGateArchGeometry(), []);
  const merlonGeo = useMemo(() => getMerlonGeometry(), []);
  const glow = (isHighlighted ? 1.55 : 0.55) + nightIntensity * 1.75;
  const barracksWallColor = archStylePalette
    ? blendHexColors('#e7dfd1', archStylePalette.wallHex, 0.62)
    : '#e7dfd1';
  const barracksRoofBase = archStylePalette
    ? blendHexColors('#355070', archStylePalette.roofHex, 0.68)
    : '#355070';
  const barracksRoofColor =
    snowRoofBlend01 > 0
      ? blendHexColors(barracksRoofBase, '#eef6ff', snowRoofBlend01 * 0.6)
      : barracksRoofBase;
  const barracksTrimColor = archStylePalette?.trimHex ?? '#543822';
  const barracksAccentColor = archStylePalette?.accentHex ?? '#b91c1c';
  const turretRoofColor =
    snowRoofBlend01 > 0
      ? blendHexColors(archStylePalette?.roofHex ?? '#9e3d24', '#eef6ff', snowRoofBlend01 * 0.58)
      : (archStylePalette?.roofHex ?? '#9e3d24');

  const barracksBatchKey = `barracks_${barracksWallColor}_${barracksRoofColor}_${barracksAccentColor}_${Math.round(nightIntensity * 4)}_${Math.round(snowRoofBlend01 * 4)}_${isHighlighted ? 1 : 0}`;

  return (
    <StaticMergedGroup
      batchKey={barracksBatchKey}
      castShadow={allowDecorShadows}
      receiveShadow={allowDecorShadows}
    >
      {isHighlighted && (
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.88, 0.98, 28]} />
          <meshBasicMaterial color="#fbbf24" transparent opacity={0.95} depthWrite={false} />
        </mesh>
      )}
      {/* سکوی سنگی دوطبقه */}
      <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.42, 0.12, 1.24]} />
        <meshStandardMaterial color="#57534e" roughness={0.9} metalness={0.1} />
      </mesh>
      <mesh position={[0, 0.14, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.28, 0.05, 1.1]} />
        <meshStandardMaterial color="#78716c" roughness={0.82} metalness={0.14} />
      </mesh>

      {/* تالار اصلی سنگی-چوبی سربازخانه */}
      <mesh position={[0, 0.4, -0.06]} castShadow receiveShadow>
        <boxGeometry args={[1.08, 0.48, 0.84]} />
        <meshStandardMaterial color={barracksWallColor} roughness={0.8} metalness={0.06} />
      </mesh>
      {/* نوار سنگ تراش‌خورده پایین دیوار */}
      <mesh position={[0, 0.24, -0.06]} castShadow receiveShadow>
        <boxGeometry args={[1.12, 0.16, 0.88]} />
        <meshStandardMaterial color="#64748b" roughness={0.86} metalness={0.14} />
      </mesh>
      {/* تیرک‌های چوبی قرنیز */}
      <mesh position={[0, 0.65, -0.06]} castShadow>
        <boxGeometry args={[1.16, 0.055, 0.92]} />
        <meshStandardMaterial color={barracksTrimColor} roughness={0.68} metalness={0.14} />
      </mesh>

      {/* سقف شیروانی آبی‌سربی-زرشکی تالار */}
      <mesh
        geometry={roofGeo}
        position={[0, 0.67, -0.06]}
        scale={[1.18, 0.68, 0.88]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color={barracksRoofColor} roughness={0.5} metalness={0.22} />
      </mesh>

      {/* دروازه قوسی ورودی با درب دو لنگه چوبی-آهنی */}
      <group position={[0, 0.16, 0.37]}>
        <mesh geometry={archGeo} scale={[0.2, 0.34, 0.18]} castShadow>
          <meshStandardMaterial color="#64748b" roughness={0.82} metalness={0.16} />
        </mesh>
        <mesh position={[0, 0.18, -0.01]} castShadow>
          <boxGeometry args={[0.25, 0.32, 0.04]} />
          <meshStandardMaterial color="#4a2c18" roughness={0.74} metalness={0.2} />
        </mesh>
        {/* مشعل‌های دیواری کنار دروازه */}
        {[-0.22, 0.22].map((sx, idx) => (
          <mesh key={`sconce_${idx}`} position={[sx, 0.3, 0.04]}>
            <octahedronGeometry args={[0.045, 0]} />
            <meshStandardMaterial
              color="#fde047"
              emissive="#f59e0b"
              emissiveIntensity={glow}
              toneMapped={nightIntensity < 0.25}
            />
          </mesh>
        ))}
      </group>

      {/* چهار برجک دیده‌بانی گوشه با کنگره سنگی و بام مخروطی سفالی */}
      {[
        [-0.56, -0.44],
        [0.56, -0.44],
        [-0.56, 0.34],
        [0.56, 0.34],
      ].map(([tx, tz], idx) => (
        <group key={idx} position={[tx, 0.15, tz]}>
          <mesh position={[0, 0.34, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.13, 0.16, 0.68, 8]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.78} metalness={0.12} />
          </mesh>
          <mesh position={[0, 0.68, 0]} castShadow>
            <cylinderGeometry args={[0.17, 0.14, 0.08, 8]} />
            <meshStandardMaterial color="#64748b" roughness={0.82} metalness={0.16} />
          </mesh>
          <mesh geometry={merlonGeo} position={[0, 0.74, 0.12]} scale={[0.06, 0.07, 0.06]} castShadow>
            <meshStandardMaterial color="#94a3b8" roughness={0.82} metalness={0.14} />
          </mesh>
          <mesh position={[0, 0.86, 0]} castShadow>
            <coneGeometry args={[0.19, 0.28, 8]} />
            <meshStandardMaterial color={turretRoofColor} roughness={0.5} metalness={0.2} />
          </mesh>
        </group>
      ))}

      {/* پنجره‌های گرم جانبی تالار */}
      {[-0.55, 0.55].map((wx, idx) => (
        <mesh key={`bwin_${idx}`} position={[wx, 0.45, -0.06]}>
          <boxGeometry args={[0.025, 0.15, 0.26]} />
          <meshStandardMaterial
            color="#fef08a"
            emissive="#f59e0b"
            emissiveIntensity={0.22 + nightIntensity * 1.95}
            toneMapped={nightIntensity < 0.25}
          />
        </mesh>
      ))}

      {/* میله پرچم و بیرق طلایی-زرشکی نگهبانان */}
      <mesh position={[0, 1.15, -0.06]} castShadow>
        <cylinderGeometry args={[0.024, 0.032, 0.58, 8]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.32} metalness={0.75} />
      </mesh>
      <mesh position={[0.16, 1.26, -0.06]} castShadow>
        <boxGeometry args={[0.28, 0.16, 0.024]} />
        <meshStandardMaterial
          color={barracksAccentColor}
          emissive={barracksAccentColor}
          emissiveIntensity={0.3 + nightIntensity * 0.45}
          roughness={0.48}
        />
      </mesh>
      <mesh position={[0, 1.48, -0.06]}>
        <octahedronGeometry args={[0.09, 0]} />
        <meshStandardMaterial
          color="#fbbf24"
          emissive="#f59e0b"
          emissiveIntensity={0.9 + nightIntensity * 1.0}
          roughness={0.22}
          metalness={0.7}
          toneMapped={false}
        />
      </mesh>
    </StaticMergedGroup>
  );
};

interface ProceduralLabMeshProps {
  isHighlighted: boolean;
  prefersReducedMotion: boolean;
  allowDecorShadows?: boolean;
}

/**
 * کارگاه پژوهشی و رصدخانه هم‌سبک ارگ مرکزی (پایه هشت‌ضلعی سنگی، ستون‌های شیاردار،
 * گنبد مس/سربی رصدخانه، دودکش کیمیاگری و حلقه اسطرلاب برنجی چرخان)
 */
const ProceduralLabMesh: React.FC<ProceduralLabMeshProps> = ({
  isHighlighted,
  prefersReducedMotion,
  allowDecorShadows = true,
}) => {
  const ringRef = useRef<THREE.Mesh | null>(null);
  const domeGeo = useMemo(() => getGrandDomeGeometry(false), []);
  const archGeo = useMemo(() => getGateArchGeometry(), []);
  const pillarGeo = useMemo(() => getFlutedPillarGeometry(), []);

  useFrame((_, delta) => {
    if (prefersReducedMotion || !ringRef.current) return;
    ringRef.current.rotation.z += Math.min(delta, 0.05) * 1.25;
    ringRef.current.rotation.x += Math.min(delta, 0.05) * 0.55;
  });

  return (
    <StaticMergedGroup
      batchKey={`lab_${isHighlighted ? 1 : 0}`}
      castShadow={allowDecorShadows}
      receiveShadow={allowDecorShadows}
    >
      {isHighlighted && (
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.64, 0.74, 24]} />
          <meshBasicMaterial color="#fbbf24" transparent opacity={0.95} depthWrite={false} />
        </mesh>
      )}
      {/* سکوی هشت‌ضلعی سنگ‌تراش */}
      <mesh position={[0, 0.065, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.6, 0.68, 0.13, 8]} />
        <meshStandardMaterial color="#64748b" roughness={0.88} metalness={0.12} />
      </mesh>
      {/* بدنه اصلی سنگ کرم کارگاه و رصدخانه */}
      <mesh position={[0, 0.35, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.46, 0.5, 0.44, 8]} />
        <meshStandardMaterial color="#f1eadb" roughness={0.78} metalness={0.06} />
      </mesh>
      {/* ستون‌های شیاردار پیرامون کارگاه */}
      {[0, 1, 2, 3, 4, 5].map((idx) => {
        const ang = (idx / 6) * Math.PI * 2 + Math.PI / 6;
        return (
          <mesh
            key={`lab_p_${idx}`}
            geometry={pillarGeo}
            position={[Math.cos(ang) * 0.48, 0.13, Math.sin(ang) * 0.48]}
            scale={[0.09, 0.44, 0.09]}
            castShadow
          >
            <meshStandardMaterial color="#cbd5e1" roughness={0.62} metalness={0.18} />
          </mesh>
        );
      })}
      {/* قرنیز سنگی زیر گنبد */}
      <mesh position={[0, 0.585, 0]} castShadow>
        <cylinderGeometry args={[0.53, 0.49, 0.06, 8]} />
        <meshStandardMaterial color="#475569" roughness={0.72} metalness={0.22} />
      </mesh>
      {/* گنبد رصدخانه سربی-فیروزه‌ای با رگه‌های برنجی */}
      <mesh geometry={domeGeo} position={[0, 0.61, 0]} scale={[0.42, 0.36, 0.42]} castShadow>
        <meshStandardMaterial color="#2c5e78" roughness={0.34} metalness={0.56} />
      </mesh>
      {/* دودکش جانبی کارگاه کیمیاگری */}
      <mesh position={[-0.44, 0.46, -0.22]} castShadow>
        <cylinderGeometry args={[0.05, 0.068, 0.56, 6]} />
        <meshStandardMaterial color="#57534e" roughness={0.86} metalness={0.16} />
      </mesh>
      {/* درب قوسی ورودی */}
      <group position={[0, 0.13, 0.46]}>
        <mesh geometry={archGeo} scale={[0.13, 0.24, 0.13]} castShadow>
          <meshStandardMaterial color="#64748b" roughness={0.8} metalness={0.16} />
        </mesh>
        <mesh position={[0, 0.13, -0.005]}>
          <boxGeometry args={[0.17, 0.24, 0.035]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#0ea5e9"
            emissiveIntensity={1.15}
            roughness={0.22}
          />
        </mesh>
      </group>
      {/* پنجره‌های بلند و نورانی کارگاه */}
      {[-0.45, 0.45].map((wx, idx) => (
        <mesh key={`lwin_${idx}`} position={[wx, 0.36, 0.14]}>
          <boxGeometry args={[0.03, 0.2, 0.11]} />
          <meshStandardMaterial
            color="#fef08a"
            emissive="#f59e0b"
            emissiveIntensity={0.85}
            roughness={0.22}
          />
        </mesh>
      ))}
      {/* حلقه اسطرلاب برنجی و کریستال دانش در اوج گنبد */}
      <mesh
        ref={ringRef}
        position={[0, 1.18, 0]}
        rotation={[0.55, 0.2, 0]}
        userData={{ noBatch: true }}
      >
        <torusGeometry args={[0.24, 0.026, 8, 24]} />
        <meshStandardMaterial
          color="#eab308"
          emissive="#d97706"
          emissiveIntensity={0.65}
          roughness={0.24}
          metalness={0.84}
        />
      </mesh>
      <mesh position={[0, 1.18, 0]}>
        <octahedronGeometry args={[0.095, 0]} />
        <meshStandardMaterial
          color="#67e8f9"
          emissive="#22d3ee"
          emissiveIntensity={1.55}
          toneMapped={false}
        />
      </mesh>
    </StaticMergedGroup>
  );
};

interface ProceduralFarmMeshProps {
  isHighlighted: boolean;
  prefersReducedMotion: boolean;
  allowDecorShadows?: boolean;
}

/**
 * بازارچه، انبار غلات و آسیاب انرژی هم‌سبک ارگ مرکزی (سکو و سنگفرش، غرفه چوبی بازار با سایبان
 * راه‌راه سفالی-کرم، جعبه‌های کالا، برج آسیاب سنگی با بام سربی و کرت‌های محصول نورانی)
 */
const ProceduralFarmMesh: React.FC<ProceduralFarmMeshProps> = ({
  isHighlighted,
  prefersReducedMotion,
  allowDecorShadows = true,
}) => {
  const rotorRef = useRef<THREE.Group | null>(null);

  useFrame((_, delta) => {
    if (prefersReducedMotion || !rotorRef.current) return;
    rotorRef.current.rotation.z += Math.min(delta, 0.05) * 1.9;
  });

  return (
    <StaticMergedGroup
      batchKey={`farm_${isHighlighted ? 1 : 0}`}
      castShadow={allowDecorShadows}
      receiveShadow={allowDecorShadows}
    >
      {isHighlighted && (
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.66, 0.76, 24]} />
          <meshBasicMaterial color="#fbbf24" transparent opacity={0.95} depthWrite={false} />
        </mesh>
      )}
      {/* سکوی سنگی محوطه بازارچه و مزرعه */}
      <mesh position={[0, 0.055, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.14, 0.11, 1.02]} />
        <meshStandardMaterial color="#6b7280" roughness={0.9} metalness={0.08} />
      </mesh>

      {/* غرفه بازارچه چوبی در جلوی چپ با سایبان شیبدار سفالی-کرم */}
      <group position={[-0.26, 0.11, 0.22]}>
        {[
          [-0.2, -0.14],
          [0.2, -0.14],
          [-0.2, 0.14],
          [0.2, 0.14],
        ].map(([px, pz], idx) => (
          <mesh key={`stall_p_${idx}`} position={[px, 0.17, pz]} castShadow>
            <boxGeometry args={[0.036, 0.34, 0.036]} />
            <meshStandardMaterial color="#5c3a21" roughness={0.78} metalness={0.08} />
          </mesh>
        ))}
        {/* میز فروش و جعبه‌های کالا */}
        <mesh position={[0, 0.1, 0.06]} castShadow receiveShadow>
          <boxGeometry args={[0.42, 0.12, 0.18]} />
          <meshStandardMaterial color="#854d0e" roughness={0.8} metalness={0.06} />
        </mesh>
        <mesh position={[-0.1, 0.19, 0.06]} castShadow>
          <boxGeometry args={[0.11, 0.08, 0.11]} />
          <meshStandardMaterial color="#eab308" roughness={0.7} />
        </mesh>
        <mesh position={[0.09, 0.19, 0.06]} castShadow>
          <sphereGeometry args={[0.055, 8, 8]} />
          <meshStandardMaterial color="#4ade80" emissive="#10b981" emissiveIntensity={0.85} roughness={0.3} />
        </mesh>
        {/* سایبان شیبدار راه‌راه بازارچه */}
        <group position={[0, 0.36, 0]} rotation={[0.24, 0, 0]}>
          {[-0.15, 0, 0.15].map((sx, idx) => (
            <mesh key={`awn_${idx}`} position={[sx, 0, 0]} castShadow>
              <boxGeometry args={[0.15, 0.03, 0.38]} />
              <meshStandardMaterial
                color={idx % 2 === 0 ? '#a64b2a' : '#f5efe2'}
                roughness={0.68}
                metalness={0.06}
              />
            </mesh>
          ))}
        </group>
      </group>

      {/* کرت‌های محصول انرژی زیستی در سمت راست */}
      <group position={[0.28, 0.11, 0.22]}>
        <mesh position={[0, 0.04, 0]} receiveShadow>
          <boxGeometry args={[0.42, 0.08, 0.44]} />
          <meshStandardMaterial color="#4a3525" roughness={0.94} />
        </mesh>
        {[-0.1, 0.1].map((rx, idx) => (
          <group key={`row_${idx}`} position={[rx, 0.09, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.12, 0.05, 0.36]} />
              <meshStandardMaterial color="#166534" roughness={0.85} />
            </mesh>
            {[-0.1, 0.1].map((rz, j) => (
              <mesh key={`orb_${j}`} position={[0, 0.075, rz]}>
                <dodecahedronGeometry args={[0.052, 0]} />
                <meshStandardMaterial
                  color="#4ade80"
                  emissive="#10b981"
                  emissiveIntensity={1.05}
                  roughness={0.25}
                />
              </mesh>
            ))}
          </group>
        ))}
      </group>

      {/* برج آسیاب و سیلوی سنگی-کرم با بام مخروطی سربی و پره‌های چرخان */}
      <group position={[0.04, 0.11, -0.24]}>
        <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.19, 0.24, 0.56, 8]} />
          <meshStandardMaterial color="#eee6d8" roughness={0.8} metalness={0.06} />
        </mesh>
        <mesh position={[0, 0.57, 0]} castShadow>
          <cylinderGeometry args={[0.24, 0.21, 0.05, 8]} />
          <meshStandardMaterial color="#5c3a21" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.72, 0]} castShadow>
          <coneGeometry args={[0.26, 0.26, 8]} />
          <meshStandardMaterial color="#385475" roughness={0.52} metalness={0.2} />
        </mesh>
        {/* پره‌های آسیاب بادی-انرژی */}
        <group ref={rotorRef} position={[0, 0.44, 0.21]} userData={{ noBatch: true }}>
          <mesh>
            <boxGeometry args={[0.52, 0.055, 0.025]} />
            <meshStandardMaterial color="#78350f" roughness={0.72} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <boxGeometry args={[0.52, 0.055, 0.025]} />
            <meshStandardMaterial color="#78350f" roughness={0.72} />
          </mesh>
          <mesh position={[0, 0, 0.015]}>
            <boxGeometry args={[0.44, 0.032, 0.014]} />
            <meshStandardMaterial color="#fde047" emissive="#eab308" emissiveIntensity={0.65} />
          </mesh>
          <mesh position={[0, 0, 0.015]} rotation={[0, 0, Math.PI / 2]}>
            <boxGeometry args={[0.44, 0.032, 0.014]} />
            <meshStandardMaterial color="#fde047" emissive="#eab308" emissiveIntensity={0.65} />
          </mesh>
        </group>
      </group>
    </StaticMergedGroup>
  );
};

interface AnimatedDropBuildingProps {
  isFreshBuild: boolean;
  prefersReducedMotion: boolean;
  children: React.ReactNode;
}

/**
 * انیمیشن افتادن ساختمان از آسمان هنگام ساخت روی زمین خالی
 */
const AnimatedDropBuilding: React.FC<AnimatedDropBuildingProps> = ({
  isFreshBuild,
  prefersReducedMotion,
  children,
}) => {
  const dropGroupRef = useRef<THREE.Group | null>(null);
  const shockwaveRef = useRef<THREE.Mesh | null>(null);
  const animStateRef = useRef({
    active: isFreshBuild && !prefersReducedMotion,
    elapsed: 0,
    landed: !isFreshBuild || prefersReducedMotion,
  });

  useEffect(() => {
    if (isFreshBuild && !prefersReducedMotion) {
      animStateRef.current = { active: true, elapsed: 0, landed: false };
      if (dropGroupRef.current) {
        dropGroupRef.current.position.y = 3.8;
        dropGroupRef.current.scale.set(0.85, 1.15, 0.85);
      }
    }
  }, [isFreshBuild, prefersReducedMotion]);

  useFrame((_, delta) => {
    const st = animStateRef.current;
    if (!st.active || !dropGroupRef.current) return;

    st.elapsed += Math.min(delta, 0.05);
    const dropDur = 0.42;
    const settleDur = 0.35;

    if (st.elapsed < dropDur) {
      const p = st.elapsed / dropDur;
      const eased = 1 - p * p; // accelerating gravity fall
      dropGroupRef.current.position.y = 3.8 * eased;
      dropGroupRef.current.scale.set(0.9 + 0.1 * p, 1.12 - 0.12 * p, 0.9 + 0.1 * p);
    } else if (st.elapsed < dropDur + settleDur) {
      const sp = (st.elapsed - dropDur) / settleDur;
      const bounce = Math.sin(sp * Math.PI) * 0.22 * (1 - sp);
      dropGroupRef.current.position.y = Math.max(0, bounce);
      const squash = Math.sin(sp * Math.PI) * 0.12 * (1 - sp);
      dropGroupRef.current.scale.set(1 + squash, 1 - squash * 0.8, 1 + squash);

      if (shockwaveRef.current) {
        shockwaveRef.current.visible = true;
        const ringScale = 0.7 + sp * 1.35;
        shockwaveRef.current.scale.set(ringScale, ringScale, 1);
        const mat = shockwaveRef.current.material as THREE.MeshBasicMaterial;
        mat.opacity = Math.max(0, (1 - sp) * 0.85);
      }
    } else {
      dropGroupRef.current.position.y = 0;
      dropGroupRef.current.scale.set(1, 1, 1);
      if (shockwaveRef.current) {
        shockwaveRef.current.visible = false;
      }
      st.active = false;
      st.landed = true;
    }
  });

  return (
    <group>
      <group
        ref={dropGroupRef}
        position={[0, isFreshBuild && !prefersReducedMotion ? 3.8 : 0, 0]}
      >
        {children}
      </group>
      <mesh
        ref={shockwaveRef}
        visible={false}
        position={[0, 0.04, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry args={[0.55, 0.82, 24]} />
        <meshBasicMaterial color="#fde047" transparent opacity={0.8} depthWrite={false} />
      </mesh>
    </group>
  );
};

interface BuildingSpec {
  id: string;
  kind:
    | 'house'
    | 'temple'
    | 'barracks'
    | 'lab'
    | 'farm'
    | 'water_mill'
    | 'blacksmith'
    | 'bakery'
    | 'school'
    | 'university';
  position: [number, number, number];
  rotationY: number;
  scale: number;
  isPlotBuilding?: boolean;
}

const VILLAGE_BUILDINGS: BuildingSpec[] = [
  // Core starter ring: specialized craft/education buildings + barracks + 5 varied residential houses
  { id: 'barracks_main', kind: 'barracks', position: [4.85, 0, 3.85], rotationY: -2.35, scale: 1.04 },
  { id: 'blacksmith_forge', kind: 'blacksmith', position: [-4.75, 0, 3.65], rotationY: 2.35, scale: 1.02 },
  { id: 'bakery_shop', kind: 'bakery', position: [4.65, 0, -3.65], rotationY: -0.7, scale: 1.02 },
  { id: 'village_school', kind: 'school', position: [-1.95, 0, -5.65], rotationY: 0.18, scale: 1.02 },
  { id: 'village_university', kind: 'university', position: [-4.85, 0, -3.85], rotationY: 0.45, scale: 1.04 },
  { id: 'house_e1', kind: 'house', position: [5.85, 0, -1.65], rotationY: -Math.PI / 2, scale: 0.96 },
  { id: 'house_w1', kind: 'house', position: [-5.85, 0, 1.65], rotationY: Math.PI / 2, scale: 0.94 },
  { id: 'house_s1', kind: 'house', position: [1.85, 0, 5.65], rotationY: Math.PI, scale: 1.0 },
  { id: 'house_nw2', kind: 'house', position: [-6.15, 0, -1.65], rotationY: Math.PI / 2, scale: 0.92 },
  { id: 'house_se2', kind: 'house', position: [6.15, 0, 1.65], rotationY: -Math.PI / 2, scale: 0.94 },
  // Additional buildings unlocked as population grows
  { id: 'temple_ne', kind: 'temple', position: [4.25, 0, -5.65], rotationY: -0.65, scale: 0.92 },
  { id: 'house_n2', kind: 'house', position: [1.85, 0, -6.15], rotationY: -0.15, scale: 0.9 },
  { id: 'barracks_sw', kind: 'barracks', position: [-4.15, 0, 5.75], rotationY: 2.35, scale: 0.95 },
  { id: 'house_s2', kind: 'house', position: [-1.85, 0, 6.15], rotationY: Math.PI, scale: 0.94 },
];

interface VillageBuildingsProps {
  planetId?: string;
  playerLevel?: number;
  houseUpgradeLevel?: number;
  townHallLevel?: number;
  builtProfessionWorkplaces?: readonly string[];
  population: number;
  seedSkin: SeedSkin;
  race?: string;
  builtPlots: VillagePlotState[];
  freshPlotIds: ReadonlySet<string>;
  prefersReducedMotion: boolean;
  nightIntensity: number;
  graphicsQuality?: GraphicsQuality;
  thermalPresetId?: ThermalPresetId;
  selectedBuildingId: string | null;
  selectedPlotId: string | null;
  villageOrigin?: [number, number];
  villageGroundY?: number;
  getGroundY?: (x: number, z: number) => number;
  archStylePalette?: ArchitecturalStylePalette;
  snowRoofBlend01?: number;
  waterLevel?: number;
  isBuildPlacementMode?: boolean;
  hasEnoughResourcesForBuild?: boolean;
  onSelectBuilding: (building: BuildingSpec) => void;
  onSelectEmptyPlot: (plot: EmptyPlotSpec) => void;
  onSelectWorkplace?: (buildingKey: string) => void;
  onEnterBuildingInterior?: (target: {
    workshopId: string;
    buildingKind: string;
    workshopLevel: number;
    titleFa?: string;
  }) => void;
  onPlacementFeedback?: (feedback: {
    messageFa: string;
    tone: 'info' | 'success' | 'warning';
    haptic: 'tap' | 'confirm' | 'warning';
  }) => void;
}

const EmptyBuildPlotMesh: React.FC<{
  plot: EmptyPlotSpec;
  isSelected: boolean;
  isHovered: boolean;
  isBuildMode?: boolean;
  prefersReducedMotion: boolean;
  onSelect: () => void;
  onHoverChange: (hovered: boolean) => void;
}> = ({
  plot,
  isSelected,
  isHovered,
  isBuildMode = false,
  prefersReducedMotion,
  onSelect,
  onHoverChange,
}) => {
  const ringRef = useRef<THREE.Mesh | null>(null);
  const beaconRef = useRef<THREE.Mesh | null>(null);
  const isHighlighted = isSelected || isHovered;
  const isVisibleIndicator = isHighlighted || isBuildMode;
  const padColor = isSelected ? '#fbbf24' : isBuildMode ? '#22c55e' : '#fbbf24';
  const ringColor = isSelected ? '#fde047' : isHovered ? '#86efac' : isBuildMode ? '#4ade80' : '#fde047';

  useFrame((state) => {
    if (prefersReducedMotion || !isVisibleIndicator) return;
    const t = state.clock.elapsedTime;
    if (ringRef.current && ringRef.current.visible) {
      const pulseAmp = isHighlighted ? 0.055 : 0.03;
      const pulse = 1 + Math.sin(t * 2.8) * pulseAmp;
      ringRef.current.scale.set(pulse, pulse, 1);
    }
    if (beaconRef.current && beaconRef.current.visible) {
      beaconRef.current.position.y = 0.22 + Math.sin(t * 3.1) * 0.04;
      beaconRef.current.rotation.y = t * 1.4;
    }
  });

  if (!isVisibleIndicator) {
    return null;
  }

  return (
    <group position={plot.position}>
      {/* پد و حلقه ناحیه قابل ساخت (در حالت ساخت‌وساز همیشه سبز و واضح نمایش داده می‌شوند) */}
      <mesh position={[0, 0.018, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.48, 24]} />
        <meshBasicMaterial
          color={padColor}
          transparent
          opacity={isHighlighted ? 0.34 : 0.2}
          depthWrite={false}
        />
      </mesh>

      <mesh
        ref={ringRef}
        position={[0, 0.026, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry args={[0.41, 0.5, 28]} />
        <meshBasicMaterial
          color={ringColor}
          transparent
          opacity={isHighlighted ? 0.95 : 0.78}
          depthWrite={false}
        />
      </mesh>

      {isHighlighted && (
        <mesh ref={beaconRef} position={[0, 0.22, 0]}>
          <octahedronGeometry args={[0.085, 0]} />
          <meshStandardMaterial
            color={isBuildMode && !isSelected ? '#86efac' : '#fde047'}
            emissive={isBuildMode && !isSelected ? '#22c55e' : '#f59e0b'}
            emissiveIntensity={1.45}
            roughness={0.25}
            toneMapped={false}
          />
        </mesh>
      )}
    </group>
  );
};

const VillageBuildings: React.FC<VillageBuildingsProps> = ({
  planetId,
  playerLevel = 1,
  houseUpgradeLevel = 1,
  townHallLevel,
  builtProfessionWorkplaces,
  population,
  seedSkin,
  race,
  builtPlots,
  freshPlotIds,
  prefersReducedMotion,
  nightIntensity,
  graphicsQuality = 'high',
  thermalPresetId = 'balanced',
  selectedBuildingId,
  selectedPlotId,
  villageOrigin = [PLAYER_VILLAGE_BASE_X, PLAYER_VILLAGE_BASE_Z],
  villageGroundY = 0,
  getGroundY,
  archStylePalette,
  snowRoofBlend01 = 0,
  waterLevel = -10,
  isBuildPlacementMode = false,
  hasEnoughResourcesForBuild = true,
  onSelectBuilding,
  onSelectEmptyPlot,
  onSelectWorkplace,
  onEnterBuildingInterior,
  onPlacementFeedback,
}) => {
  const [hoveredBuildingId, setHoveredBuildingId] = useState<string | null>(null);
  const [hoveredPlotId, setHoveredPlotId] = useState<string | null>(null);
  const [ghostPreview, setGhostPreview] = useState<PlacementEvaluationResult | null>(null);

  const safeLevel = Math.max(1, Math.floor(playerLevel || 1));
  const safeHouseLevel = Math.max(1, Math.floor(houseUpgradeLevel || 1));
  const targetMaturity = 1 + Math.min(0.08, (safeLevel - 1) * 0.008 + (safeHouseLevel - 1) * 0.004);

  const buildingGrowthRefs = useRef<Record<string, THREE.Group | null>>({});
  const buildingCoordsRef = useRef<Record<string, { x: number; z: number }>>({});
  const prevPlanetIdRef = useRef<string | undefined>(planetId);
  const prevLevelRef = useRef<number>(safeLevel);
  const prevHouseLevelRef = useRef<number>(safeHouseLevel);
  const currentMaturityRef = useRef<number>(targetMaturity);
  const levelAnimRef = useRef({
    active: false,
    elapsed: 0,
    duration: 2.4,
    isMajor: true,
    fromMaturity: targetMaturity,
    toMaturity: targetMaturity,
  });

  useEffect(() => {
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, []);

  useLayoutEffect(() => {
    if (planetId !== prevPlanetIdRef.current) {
      prevPlanetIdRef.current = planetId;
      prevLevelRef.current = safeLevel;
      prevHouseLevelRef.current = safeHouseLevel;
      currentMaturityRef.current = targetMaturity;
      levelAnimRef.current.active = false;
      Object.values(buildingGrowthRefs.current).forEach((grp) => {
        grp?.scale.setScalar(targetMaturity);
      });
      return;
    }

    const levelUp = safeLevel > prevLevelRef.current;
    const houseUp = safeHouseLevel > prevHouseLevelRef.current;

    if (levelUp || houseUp) {
      levelAnimRef.current = {
        active: true,
        elapsed: 0,
        duration: levelUp ? 2.45 : 1.95,
        isMajor: levelUp,
        fromMaturity: currentMaturityRef.current,
        toMaturity: targetMaturity,
      };
    } else if (safeLevel < prevLevelRef.current || safeHouseLevel < prevHouseLevelRef.current) {
      currentMaturityRef.current = targetMaturity;
      levelAnimRef.current.active = false;
      Object.values(buildingGrowthRefs.current).forEach((grp) => {
        grp?.scale.setScalar(targetMaturity);
      });
    }

    prevLevelRef.current = safeLevel;
    prevHouseLevelRef.current = safeHouseLevel;
  }, [planetId, safeLevel, safeHouseLevel, targetMaturity]);

  useLayoutEffect(() => {
    if (levelAnimRef.current.active) return;
    const mat = currentMaturityRef.current;
    Object.values(buildingGrowthRefs.current).forEach((grp) => {
      grp?.scale.setScalar(mat);
    });
  }, [population, builtPlots.length]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const anim = levelAnimRef.current;

    if (!anim.active) {
      const nextMat = THREE.MathUtils.damp(currentMaturityRef.current, targetMaturity, 6, dt);
      if (Math.abs(nextMat - currentMaturityRef.current) > 0.0002) {
        currentMaturityRef.current = nextMat;
        const refs = buildingGrowthRefs.current;
        for (const id in refs) {
          refs[id]?.scale.setScalar(nextMat);
        }
      }
      return;
    }

    anim.elapsed += dt;
    const refs = buildingGrowthRefs.current;
    const coords = buildingCoordsRef.current;

    if (prefersReducedMotion) {
      currentMaturityRef.current = THREE.MathUtils.damp(
        currentMaturityRef.current,
        anim.toMaturity,
        5.5,
        dt,
      );
      for (const id in refs) {
        refs[id]?.scale.setScalar(currentMaturityRef.current);
      }
    } else {
      const overallP = Math.min(1, anim.elapsed / 1.35);
      const overallEase = 1 - Math.pow(1 - overallP, 3);
      currentMaturityRef.current = THREE.MathUtils.lerp(
        anim.fromMaturity,
        anim.toMaturity,
        overallEase,
      );

      for (const id in refs) {
        const grp = refs[id];
        if (!grp) continue;
        const pt = coords[id];
        const dist = pt ? Math.hypot(pt.x, pt.z) : 4.5;
        const delay = Math.min(0.65, dist * 0.055);
        const localT = anim.elapsed - delay;

        if (localT <= 0) {
          grp.scale.setScalar(anim.fromMaturity);
          continue;
        }

        const p = Math.min(1, localT / 1.2);
        const easeP = 1 - Math.pow(1 - p, 3);
        const mat = THREE.MathUtils.lerp(anim.fromMaturity, anim.toMaturity, easeP);
        const pulse = Math.sin(p * Math.PI) * Math.exp(-p * 1.35);
        const amp = anim.isMajor ? 1.0 : 0.85;
        const sxz = mat * (1 + pulse * 0.058 * amp);
        const sy = mat * (1 + pulse * 0.118 * amp);
        grp.scale.set(sxz, sy, sxz);
      }
    }

    if (anim.elapsed >= anim.duration) {
      anim.active = false;
      currentMaturityRef.current = anim.toMaturity;
      for (const id in refs) {
        refs[id]?.scale.setScalar(anim.toMaturity);
      }
    }
  });

  const raceArchetype = useMemo(() => resolveRaceArchetype(race), [race]);

  const visibleCount = Math.min(
    VILLAGE_BUILDINGS.length,
    Math.max(10, 8 + Math.floor(population / 120)),
  );

  const wallBaseColor = useMemo(() => {
    const base = archStylePalette ? archStylePalette.wallHex : '#e2e8f0';
    return tintColor(seedSkin.primaryColor, base, 0.72);
  }, [seedSkin.primaryColor, archStylePalette]);
  const templeDomeColor = useMemo(() => {
    const base = archStylePalette
      ? blendHexColors('#355475', archStylePalette.roofHex, 0.72)
      : tintColor('#355475', seedSkin.primaryColor, 0.24);
    return snowRoofBlend01 > 0 ? blendHexColors(base, '#eef6ff', snowRoofBlend01 * 0.55) : base;
  }, [seedSkin.primaryColor, archStylePalette, snowRoofBlend01]);
  const templeStoneColor = useMemo(
    () => tintColor(seedSkin.primaryColor, '#1e1b4b', 0.55),
    [seedSkin.primaryColor],
  );

  const builtPlotMap = useMemo(() => {
    const map = new Map<string, VillagePlotState>();
    builtPlots.forEach((p) => map.set(p.plotId, p));
    return map;
  }, [builtPlots]);

  const effectiveMainHouseLevel = sanitizeMainHouseLevel(
    townHallLevel ?? houseUpgradeLevel ?? playerLevel ?? 1,
  );

  const builtKindsSet = useMemo(() => {
    const set = new Set<string>();
    for (const p of builtPlots) {
      if (p?.kind) set.add(p.kind);
      const subKind = (p as { subKind?: string } | undefined)?.subKind;
      if (typeof subKind === 'string' && subKind) set.add(subKind);
    }
    return set;
  }, [builtPlots]);

  const builtWorkplacesSet = useMemo<ReadonlySet<string> | undefined>(() => {
    if (!Array.isArray(builtProfessionWorkplaces)) return undefined;
    return new Set(builtProfessionWorkplaces);
  }, [builtProfessionWorkplaces]);

  const resolveBuildingElevation = useCallback(
    (lx: number, lz: number, localFootprint: number) => {
      if (!getGroundY) return { floorY: 0, plinthHeight: 0.45 };
      const wx = villageOrigin[0] + lx * WORLD_SCALE;
      const wz = villageOrigin[1] + lz * WORLD_SCALE;
      const sample = computeBuildingTerraceFoundation(
        getGroundY,
        wx,
        wz,
        Math.max(0.4, localFootprint) * WORLD_SCALE,
        {
          floorMargin: 0.08,
          plinthDepthMargin: 0.45,
          sampleCount: 8,
          referenceWorldY: villageGroundY,
          localScale: WORLD_SCALE,
        },
      );
      const floorY = Math.max(0, sample.floorY);
      const plinthHeight = Math.max(
        0.45,
        sample.plinthHeight + Math.max(0, floorY - sample.floorY),
      );
      return { floorY, plinthHeight };
    },
    [getGroundY, villageGroundY, villageOrigin],
  );

  useEffect(() => {
    if (!isBuildPlacementMode) {
      setGhostPreview(null);
    }
  }, [isBuildPlacementMode]);

  const existingFootprints = useMemo<ReadonlyArray<ExistingBuildingFootprint>>(() => {
    const footprints: ExistingBuildingFootprint[] = [];
    VILLAGE_BUILDINGS.slice(0, visibleCount).forEach((b) => {
      footprints.push({
        id: b.id,
        x: b.position[0],
        z: b.position[2],
        radius: 1.15 * b.scale,
      });
    });
    BUILD_PLOTS.forEach((plot) => {
      if (builtPlotMap.has(plot.id)) {
        footprints.push({
          id: plot.id,
          x: plot.position[0],
          z: plot.position[2],
          radius: 1.15,
        });
      }
    });
    return footprints;
  }, [visibleCount, builtPlotMap]);

  const candidateSlots = useMemo<ReadonlyArray<PlacementCandidateSlot>>(
    () =>
      BUILD_PLOTS.map((plot) => ({
        id: plot.id,
        x: plot.position[0],
        z: plot.position[2],
        isOccupied: builtPlotMap.has(plot.id),
      })),
    [builtPlotMap],
  );

  const evaluateLocalCursor = useCallback(
    (localX: number, localZ: number): PlacementEvaluationResult => {
      let isWaterOrHazard = false;
      let slopeAngleDeg = 0;

      if (getGroundY) {
        const wx = villageOrigin[0] + localX * WORLD_SCALE;
        const wz = villageOrigin[1] + localZ * WORLD_SCALE;
        const centerY = getGroundY(wx, wz);
        if (centerY <= waterLevel + 0.6) {
          isWaterOrHazard = true;
        }
        const sampleDelta = 6;
        const hx = getGroundY(wx + sampleDelta, wz);
        const hz = getGroundY(wx, wz + sampleDelta);
        const maxRise = Math.max(Math.abs(hx - centerY), Math.abs(hz - centerY));
        slopeAngleDeg = (Math.atan2(maxRise, sampleDelta) * 180) / Math.PI;
      }

      return evaluateBuildingPlacement(
        { x: localX, z: localZ },
        {
          existingBuildings: existingFootprints,
          slots: candidateSlots,
          snapRadius: 2.25,
          minClearance: 1.35,
          maxRadius: 14.2,
          isWaterOrHazard,
          slopeAngleDeg,
          maxSlopeDeg: 32,
          hasEnoughResources: hasEnoughResourcesForBuild,
        },
      );
    },
    [
      candidateSlots,
      existingFootprints,
      getGroundY,
      hasEnoughResourcesForBuild,
      villageOrigin,
      waterLevel,
    ],
  );

  const allowDecorShadows = graphicsQuality === 'high';

  const findNearestEmptyPlot = useCallback(
    (localX: number, localZ: number): EmptyPlotSpec | null => {
      let best: EmptyPlotSpec | null = null;
      let bestDistSq = 0.68 * 0.68;
      for (let i = 0; i < BUILD_PLOTS.length; i += 1) {
        const plot = BUILD_PLOTS[i];
        if (builtPlotMap.has(plot.id)) continue;
        const dx = localX - plot.position[0];
        const dz = localZ - plot.position[2];
        const dSq = dx * dx + dz * dz;
        if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          best = plot;
        }
      }
      return best;
    },
    [builtPlotMap],
  );

  return (
    <group>
      {/* یک صفحه کلیک‌پذیر مشترک به‌جای ۳۶ استوانه نامرئی جداگانه برای کاهش Draw Call */}
      {!isBuildPlacementMode && (
        <mesh
          position={[0, 0.02, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          onPointerMove={(e) => {
            const lx = (e.point.x - villageOrigin[0]) / WORLD_SCALE;
            const lz = (e.point.z - villageOrigin[1]) / WORLD_SCALE;
            const match = findNearestEmptyPlot(lx, lz);
            const nextId = match ? match.id : null;
            setHoveredPlotId((prev) => (prev === nextId ? prev : nextId));
            if (match) {
              document.body.style.cursor = 'pointer';
            }
          }}
          onPointerOut={() => {
            setHoveredPlotId((prev) => (prev === null ? prev : null));
            document.body.style.cursor = 'auto';
          }}
          onClick={(e) => {
            const lx = (e.point.x - villageOrigin[0]) / WORLD_SCALE;
            const lz = (e.point.z - villageOrigin[1]) / WORLD_SCALE;
            const match = findNearestEmptyPlot(lx, lz);
            if (!match) return;
            e.stopPropagation();
            onSelectEmptyPlot(match);
          }}
        >
          <circleGeometry args={[15.5, 24]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      )}
      {/* ساختمان‌های پایه دهکده (در سطح ۱ کاملاً خلوت؛ فقط بناهای ساخته‌شده توسط بازیکن) */}
      {VILLAGE_BUILDINGS.slice(0, visibleCount).map((b, idx) => {
        if (b.kind === 'temple' && effectiveMainHouseLevel < 3) {
          return null;
        }
        const isProfessionRingBuilding =
          b.kind === 'bakery' ||
          b.kind === 'blacksmith' ||
          b.kind === 'school' ||
          b.kind === 'university';
        const isBuiltByPlayer =
          builtKindsSet.has(b.kind) ||
          (b.kind === 'university' && builtKindsSet.has('lab')) ||
          (builtWorkplacesSet?.has(b.kind) ?? false);

        if (effectiveMainHouseLevel <= 1) {
          // در سطح ۱ هیچ خانه، کارگاه یا معبد پیش‌ساخته‌ای نمایش داده نمی‌شود تا شهر از صفر ساخته شود
          if (!isBuiltByPlayer) {
            return null;
          }
        } else if (isProfessionRingBuilding && builtWorkplacesSet !== undefined) {
          if (!isBuiltByPlayer) {
            return null;
          }
        } else if (
          b.kind !== 'house' &&
          b.kind !== 'temple' &&
          !shouldShowProfessionBuilding3D(
            b.kind,
            effectiveMainHouseLevel,
            isBuiltByPlayer,
          )
        ) {
          return null;
        }
        const isInteractive = b.kind === 'barracks' || b.kind === 'house';
        const isHighlighted =
          hoveredBuildingId === b.id || selectedBuildingId === b.id;
        const { floorY, plinthHeight } = resolveBuildingElevation(
          b.position[0],
          b.position[2],
          0.65 * b.scale,
        );
        const anchoredPos: [number, number, number] = [b.position[0], floorY, b.position[2]];

        if (b.kind === 'barracks') {
          buildingCoordsRef.current[b.id] = { x: b.position[0], z: b.position[2] };
          return (
            <group
              key={b.id}
              position={anchoredPos}
              rotation={[0, b.rotationY, 0]}
              scale={b.scale}
              onClick={(e) => {
                e.stopPropagation();
                onSelectBuilding(b);
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                setHoveredBuildingId(b.id);
                document.body.style.cursor = 'pointer';
              }}
              onPointerOut={() => {
                setHoveredBuildingId((prev) => (prev === b.id ? null : prev));
                document.body.style.cursor = 'auto';
              }}
            >
              {plinthHeight > 0 && (
                <mesh position={[0, -plinthHeight * 0.5 + 0.02, 0]} receiveShadow>
                  <cylinderGeometry args={[0.78, 0.9, plinthHeight, 8]} />
                  <meshStandardMaterial color="#334155" roughness={0.9} metalness={0.1} />
                </mesh>
              )}
              <group
                ref={(el) => {
                  buildingGrowthRefs.current[b.id] = el;
                }}
              >
                <CapitalModelSlot3D
                  spec={resolveCapitalAssetSpec({ buildingType: b.kind, tier: playerLevel })}
                  isSelected={selectedBuildingId === b.id}
                  prefersReducedMotion={prefersReducedMotion}
                >
                  <ProceduralBarracksMesh
                    isHighlighted={isHighlighted}
                    nightIntensity={nightIntensity}
                    archStylePalette={archStylePalette}
                    snowRoofBlend01={snowRoofBlend01}
                    allowDecorShadows={allowDecorShadows}
                  />
                </CapitalModelSlot3D>
              </group>
            </group>
          );
        }

        if (b.kind === 'temple') {
          buildingCoordsRef.current[b.id] = { x: b.position[0], z: b.position[2] };
          const templePillarGeo = getFlutedPillarGeometry();
          const templeDomeGeo = getGrandDomeGeometry(false);
          const templeArchGeo = getGateArchGeometry();
          const templeWindowGlow = 0.25 + nightIntensity * 2.0;
          return (
            <group
              key={b.id}
              position={anchoredPos}
              rotation={[0, b.rotationY, 0]}
              scale={b.scale}
              onClick={
                onEnterBuildingInterior
                  ? (e) => {
                      e.stopPropagation();
                      onEnterBuildingInterior({
                        workshopId: b.id,
                        buildingKind: 'temple',
                        workshopLevel: Math.max(1, townHallLevel ?? 1),
                        titleFa: 'معبد فیروزه‌ای و محراب نیایش',
                      });
                    }
                  : undefined
              }
              onPointerOver={
                onEnterBuildingInterior
                  ? () => {
                      if (typeof document !== 'undefined') document.body.style.cursor = 'pointer';
                    }
                  : undefined
              }
              onPointerOut={
                onEnterBuildingInterior
                  ? () => {
                      if (typeof document !== 'undefined') document.body.style.cursor = 'auto';
                    }
                  : undefined
              }
            >
              {plinthHeight > 0 && (
                <mesh position={[0, -plinthHeight * 0.5 + 0.02, 0]} receiveShadow>
                  <cylinderGeometry args={[0.76, 0.88, plinthHeight, 8]} />
                  <meshStandardMaterial color="#475569" roughness={0.88} metalness={0.12} />
                </mesh>
              )}
              <group
                ref={(el) => {
                  buildingGrowthRefs.current[b.id] = el;
                }}
              >
                <StaticMergedGroup
                  batchKey={`temple_${wallBaseColor}_${templeDomeColor}_${archStylePalette?.accentHex ?? seedSkin.accentColor}_${Math.round(nightIntensity * 4)}`}
                  castShadow={allowDecorShadows}
                  receiveShadow={allowDecorShadows}
                >
                {/* سکوی پله‌ای مرمر و سنگ گرم */}
                <mesh position={[0, 0.08, 0]} castShadow receiveShadow>
                  <boxGeometry args={[1.34, 0.16, 1.34]} />
                  <meshStandardMaterial color="#64748b" roughness={0.86} metalness={0.12} />
                </mesh>
                <mesh position={[0, 0.2, 0]} castShadow receiveShadow>
                  <boxGeometry args={[1.1, 0.1, 1.1]} />
                  <meshStandardMaterial color="#cbd5e1" roughness={0.72} metalness={0.16} />
                </mesh>
                {/* تالار اصلی معبد/تالار اصناف */}
                <mesh position={[0, 0.54, 0]} castShadow receiveShadow>
                  <boxGeometry args={[0.78, 0.58, 0.78]} />
                  <meshStandardMaterial color={wallBaseColor} roughness={0.72} metalness={0.08} />
                </mesh>
                {/* رواق ستون‌های شیاردار */}
                {[
                  [-0.45, -0.45],
                  [0.45, -0.45],
                  [-0.45, 0.45],
                  [0.45, 0.45],
                ].map(([px, pz], pidx) => (
                  <mesh
                    key={pidx}
                    geometry={templePillarGeo}
                    position={[px, 0.25, pz]}
                    scale={[0.11, 0.58, 0.11]}
                    castShadow
                    receiveShadow
                  >
                    <meshStandardMaterial color="#e2e8f0" roughness={0.55} metalness={0.22} />
                  </mesh>
                ))}
                {/* سردر قوسی ورودی */}
                <mesh geometry={templeArchGeo} position={[0, 0.25, 0.4]} scale={[0.17, 0.3, 0.14]} castShadow>
                  <meshStandardMaterial color="#94a3b8" roughness={0.7} metalness={0.18} />
                </mesh>
                <mesh position={[0, 0.4, 0.395]}>
                  <boxGeometry args={[0.2, 0.26, 0.03]} />
                  <meshStandardMaterial
                    color="#fef08a"
                    emissive="#f59e0b"
                    emissiveIntensity={templeWindowGlow}
                    toneMapped={nightIntensity < 0.25}
                  />
                </mesh>
                {/* قرنیز بام */}
                <mesh position={[0, 0.87, 0]} castShadow receiveShadow>
                  <boxGeometry args={[1.04, 0.1, 1.04]} />
                  <meshStandardMaterial color="#475569" roughness={0.62} metalness={0.24} />
                </mesh>
                {/* گنبد رگه‌دار هماهنگ با ارگ مرکزی */}
                <mesh geometry={templeDomeGeo} position={[0, 0.92, 0]} scale={[0.42, 0.4, 0.42]} castShadow>
                  <meshStandardMaterial
                    color={templeDomeColor}
                    roughness={0.34}
                    metalness={0.52}
                  />
                </mesh>
                {/* گوی زرین بر فراز گنبد */}
                <mesh position={[0, 1.5, 0]} castShadow>
                  <octahedronGeometry args={[0.11, 0]} />
                  <meshStandardMaterial
                    color={archStylePalette?.accentHex ?? seedSkin.accentColor}
                    emissive={archStylePalette?.accentHex ?? seedSkin.accentColor}
                    emissiveIntensity={1.25 + nightIntensity * 0.9}
                    roughness={0.18}
                    metalness={0.65}
                    toneMapped={false}
                  />
                </mesh>
                </StaticMergedGroup>
              </group>
            </group>
          );
        }

        if (
          b.kind === 'blacksmith' ||
          b.kind === 'bakery' ||
          b.kind === 'school' ||
          b.kind === 'university'
        ) {
          buildingCoordsRef.current[b.id] = { x: b.position[0], z: b.position[2] };
          const plinthR = b.kind === 'university' ? 0.78 : b.kind === 'school' ? 0.72 : 0.68;
          const workplaceKey = b.kind;
          return (
            <group
              key={b.id}
              position={anchoredPos}
              rotation={[0, b.rotationY, 0]}
              scale={b.scale}
              onClick={(e) => {
                if (!onSelectWorkplace) return;
                e.stopPropagation();
                onSelectWorkplace(workplaceKey);
              }}
              onPointerOver={(e) => {
                if (!onSelectWorkplace) return;
                e.stopPropagation();
                setHoveredBuildingId(b.id);
                document.body.style.cursor = 'pointer';
              }}
              onPointerOut={() => {
                if (!onSelectWorkplace) return;
                setHoveredBuildingId((prev) => (prev === b.id ? null : prev));
                document.body.style.cursor = 'auto';
              }}
            >
              {/* Hitbox لمسی نامرئی برای لمس دقیق‌تر کارگاه‌های حلقه داخلی روی موبایل */}
              <mesh position={[0, 0.68, 0]}>
                <boxGeometry args={[1.45, 1.35, 1.45]} />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} />
              </mesh>
              {plinthHeight > 0 && (
                <mesh position={[0, -plinthHeight * 0.5 + 0.02, 0]} receiveShadow>
                  <cylinderGeometry args={[plinthR, plinthR + 0.12, plinthHeight, 8]} />
                  <meshStandardMaterial color="#334155" roughness={0.9} metalness={0.1} />
                </mesh>
              )}
              <group
                ref={(el) => {
                  buildingGrowthRefs.current[b.id] = el;
                }}
              >
                <CapitalModelSlot3D
                  spec={resolveCapitalAssetSpec({ buildingType: b.kind, tier: playerLevel })}
                  isSelected={selectedBuildingId === b.id}
                  prefersReducedMotion={prefersReducedMotion}
                >
                  {b.kind === 'blacksmith' && (
                    <BlacksmithForgeMesh
                      accentColor={seedSkin.accentColor}
                      nightIntensity={nightIntensity}
                      prefersReducedMotion={prefersReducedMotion}
                      graphicsQuality={graphicsQuality}
                      isHighlighted={isHighlighted}
                    />
                  )}
                  {b.kind === 'bakery' && (
                    <BakeryBuildingMesh
                      accentColor={seedSkin.accentColor}
                      nightIntensity={nightIntensity}
                      prefersReducedMotion={prefersReducedMotion}
                      graphicsQuality={graphicsQuality}
                      isHighlighted={isHighlighted}
                    />
                  )}
                  {b.kind === 'school' && (
                    <SchoolBuildingMesh
                      accentColor={seedSkin.accentColor}
                      nightIntensity={nightIntensity}
                      prefersReducedMotion={prefersReducedMotion}
                      graphicsQuality={graphicsQuality}
                      isHighlighted={isHighlighted}
                    />
                  )}
                  {b.kind === 'university' && (
                    <UniversityAcademyMesh
                      accentColor={seedSkin.accentColor}
                      nightIntensity={nightIntensity}
                      prefersReducedMotion={prefersReducedMotion}
                      graphicsQuality={graphicsQuality}
                      isHighlighted={isHighlighted}
                    />
                  )}
                </CapitalModelSlot3D>
              </group>
            </group>
          );
        }

        // خانه ارتقایافته چندبخشی با ۵ تیپ معماری متمایز
        buildingCoordsRef.current[b.id] = { x: b.position[0], z: b.position[2] };
        return (
          <group
            key={b.id}
            position={anchoredPos}
            rotation={[0, b.rotationY, 0]}
            scale={b.scale}
            onClick={(e) => {
              if (!isInteractive) return;
              e.stopPropagation();
              onSelectBuilding(b);
            }}
            onPointerOver={(e) => {
              if (!isInteractive) return;
              e.stopPropagation();
              setHoveredBuildingId(b.id);
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={() => {
              setHoveredBuildingId((prev) => (prev === b.id ? null : prev));
              document.body.style.cursor = 'auto';
            }}
          >
            {plinthHeight > 0 && (
              <mesh position={[0, -plinthHeight * 0.5 + 0.02, 0]} receiveShadow>
                <cylinderGeometry args={[0.58, 0.7, plinthHeight, 8]} />
                <meshStandardMaterial color="#334155" roughness={0.9} metalness={0.1} />
              </mesh>
            )}
            <group
              ref={(el) => {
                buildingGrowthRefs.current[b.id] = el;
              }}
            >
              <CapitalModelSlot3D
                spec={resolveCapitalAssetSpec({ buildingType: b.kind, tier: playerLevel })}
                isSelected={selectedBuildingId === b.id}
                prefersReducedMotion={prefersReducedMotion}
              >
                <ProceduralHouseMesh
                  seedSkin={seedSkin}
                  raceArchetype={raceArchetype}
                  variantIndex={idx}
                  isHighlighted={isHighlighted}
                  nightIntensity={nightIntensity}
                  archStylePalette={archStylePalette}
                  snowRoofBlend01={snowRoofBlend01}
                  allowDecorShadows={allowDecorShadows}
                />
              </CapitalModelSlot3D>
            </group>
          </group>
        );
      })}

      {/* سطح تعاملی و پیش‌نمایش شبح اسنپ در حالت ساخت‌وساز (Phase 10) */}
      {isBuildPlacementMode && (
        <group>
          <mesh
            position={[0, 0.012, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            onPointerMove={(e) => {
              e.stopPropagation();
              const lx = (e.point.x - villageOrigin[0]) / WORLD_SCALE;
              const lz = (e.point.z - villageOrigin[1]) / WORLD_SCALE;
              setGhostPreview(evaluateLocalCursor(lx, lz));
            }}
            onPointerOut={() => setGhostPreview(null)}
            onClick={(e) => {
              e.stopPropagation();
              const lx = (e.point.x - villageOrigin[0]) / WORLD_SCALE;
              const lz = (e.point.z - villageOrigin[1]) / WORLD_SCALE;
              const evalResult = evaluateLocalCursor(lx, lz);
              setGhostPreview(evalResult);
              if (!evalResult.isValid) {
                onPlacementFeedback?.({
                  messageFa: evalResult.reasonFa,
                  tone: 'warning',
                  haptic: 'warning',
                });
                return;
              }
              const matchedPlot =
                (evalResult.matchedSlotId
                  ? BUILD_PLOTS.find((p) => p.id === evalResult.matchedSlotId)
                  : undefined) ??
                BUILD_PLOTS.find((p) => !builtPlotMap.has(p.id));
              if (matchedPlot) {
                onSelectEmptyPlot(matchedPlot);
                onPlacementFeedback?.({
                  messageFa: evalResult.reasonFa,
                  tone: 'info',
                  haptic: 'tap',
                });
              } else {
                onPlacementFeedback?.({
                  messageFa: getPlacementRejectionMessageFa('MAX_CAPACITY'),
                  tone: 'warning',
                  haptic: 'warning',
                });
              }
            }}
          >
            <circleGeometry args={[15.5, 32]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>

          {ghostPreview && (
            <group
              position={[
                ghostPreview.snappedPoint.x,
                resolveBuildingElevation(
                  ghostPreview.snappedPoint.x,
                  ghostPreview.snappedPoint.z,
                  0.6,
                ).floorY + 0.03,
                ghostPreview.snappedPoint.z,
              ]}
            >
              <mesh rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.46, 0.58, 28]} />
                <meshBasicMaterial
                  color={ghostPreview.isValid ? '#4ade80' : '#f43f5e'}
                  transparent
                  opacity={0.92}
                  depthWrite={false}
                />
              </mesh>
              <mesh position={[0, 0.28, 0]}>
                <boxGeometry args={[0.62, 0.56, 0.62]} />
                <meshBasicMaterial
                  color={ghostPreview.isValid ? '#22c55e' : '#e11d48'}
                  transparent
                  opacity={0.34}
                  wireframe={!ghostPreview.isValid}
                  depthWrite={false}
                />
              </mesh>
            </group>
          )}
        </group>
      )}

      {/* زمین‌های خالی (Plots) و ساختمان‌های ساخته‌شده روی آن‌ها با انیمیشن افتادن از بالا */}
      {BUILD_PLOTS.map((plot, idx) => {
        const built = builtPlotMap.get(plot.id);
        const plotElev = resolveBuildingElevation(plot.position[0], plot.position[2], 0.6);
        const anchoredPlot: EmptyPlotSpec = {
          ...plot,
          position: [plot.position[0], plotElev.floorY, plot.position[2]],
        };
        if (!built) {
          return (
            <EmptyBuildPlotMesh
              key={plot.id}
              plot={anchoredPlot}
              isSelected={selectedPlotId === plot.id}
              isHovered={hoveredPlotId === plot.id}
              isBuildMode={isBuildPlacementMode}
              prefersReducedMotion={prefersReducedMotion}
              onSelect={() => onSelectEmptyPlot(plot)}
              onHoverChange={(hovered) =>
                setHoveredPlotId((prev) =>
                  hovered ? plot.id : prev === plot.id ? null : prev,
                )
              }
            />
          );
        }

        const buildingSpec: BuildingSpec = {
          id: plot.id,
          kind: built.kind,
          position: anchoredPlot.position,
          rotationY: plot.rotationY,
          scale: built.kind === 'barracks' ? 0.72 : 0.96,
          isPlotBuilding: true,
        };
        const isHighlighted =
          hoveredBuildingId === plot.id || selectedBuildingId === plot.id;
        const isFreshBuild = freshPlotIds.has(plot.id);

        buildingCoordsRef.current[plot.id] = { x: plot.position[0], z: plot.position[2] };
        return (
          <group
            key={plot.id}
            position={anchoredPlot.position}
            rotation={[0, plot.rotationY, 0]}
            scale={buildingSpec.scale}
            onClick={(e) => {
              e.stopPropagation();
              onSelectBuilding(buildingSpec);
            }}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHoveredBuildingId(plot.id);
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={() => {
              setHoveredBuildingId((prev) => (prev === plot.id ? null : prev));
              document.body.style.cursor = 'auto';
            }}
          >
            {plotElev.plinthHeight > 0 && (
              <mesh position={[0, -plotElev.plinthHeight * 0.5 + 0.02, 0]} receiveShadow>
                <cylinderGeometry args={[0.68, 0.8, plotElev.plinthHeight, 8]} />
                <meshStandardMaterial color="#334155" roughness={0.9} metalness={0.1} />
              </mesh>
            )}
            <group
              ref={(el) => {
                buildingGrowthRefs.current[plot.id] = el;
              }}
            >
              <AnimatedDropBuilding
                isFreshBuild={isFreshBuild}
                prefersReducedMotion={prefersReducedMotion}
              >
                <CapitalModelSlot3D
                  spec={
                    built.kind === 'water_mill'
                      ? WATER_MILL_CAPITAL_SLOT_SPEC
                      : resolveCapitalAssetSpec({ buildingType: built.kind, tier: playerLevel })
                  }
                  isNewlyBuilt={isFreshBuild}
                  isSelected={selectedBuildingId === plot.id}
                  prefersReducedMotion={prefersReducedMotion}
                >
                  {built.kind === 'house' ? (
                    <ProceduralHouseMesh
                      seedSkin={seedSkin}
                      raceArchetype={raceArchetype}
                      variantIndex={idx + 3}
                      isHighlighted={isHighlighted}
                      nightIntensity={nightIntensity}
                      archStylePalette={archStylePalette}
                      snowRoofBlend01={snowRoofBlend01}
                      allowDecorShadows={allowDecorShadows}
                    />
                  ) : built.kind === 'barracks' ? (
                    <ProceduralBarracksMesh
                      isHighlighted={isHighlighted}
                      nightIntensity={nightIntensity}
                      archStylePalette={archStylePalette}
                      snowRoofBlend01={snowRoofBlend01}
                      allowDecorShadows={allowDecorShadows}
                    />
                  ) : built.kind === 'lab' ? (
                    <ProceduralLabMesh
                      isHighlighted={isHighlighted}
                      prefersReducedMotion={prefersReducedMotion}
                      allowDecorShadows={allowDecorShadows}
                    />
                  ) : built.kind === 'water_mill' ? (
                    <ProceduralWaterMillMesh
                      isHighlighted={isHighlighted}
                      prefersReducedMotion={prefersReducedMotion}
                      nightIntensity={nightIntensity}
                      thermalPresetId={thermalPresetId}
                    />
                  ) : (
                    <ProceduralFarmMesh
                      isHighlighted={isHighlighted}
                      prefersReducedMotion={prefersReducedMotion}
                      allowDecorShadows={allowDecorShadows}
                    />
                  )}
                </CapitalModelSlot3D>
              </AnimatedDropBuilding>
            </group>
          </group>
        );
      })}
    </group>
  );
};

export interface SelectedCitizenInfo {
  id: string;
  kind: 'citizen' | 'soldier';
  name: string;
  roleLabel: string;
  level: number;
  status: string;
}

const _citizenTargetQuat = new THREE.Quaternion();
const _citizenEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _moodTmpObj = new THREE.Object3D();
const _moodOffset: [number, number, number] = [0, 0, 0];
const _moodColorTmp = new THREE.Color();
const MOOD_PARTICLE_CAPACITY = 20;
const MOOD_LANTERN_PALETTE: readonly string[] = [
  '#fbbf24',
  '#fb7185',
  '#34d399',
  '#38bdf8',
  '#f472b6',
  '#facc15',
];

const _secTmpObj = new THREE.Object3D();
const _secPos: [number, number, number] = [0, 0, 0];
const SEC_MAX_GUARDS = 16;
const SEC_MAX_WATCHTOWERS = 6;
const SEC_MAX_GANG_CLUSTERS = 8;
const SEC_GANG_FIGURES_PER_CLUSTER = 3;
const SEC_MAX_GANG_FIGURES = SEC_MAX_GANG_CLUSTERS * SEC_GANG_FIGURES_PER_CLUSTER;
const SEC_TWO_PI = Math.PI * 2;

const _dipTmpObj = new THREE.Object3D();
const _dipTmpColor = new THREE.Color();
const _dipPos: [number, number, number] = [0, 0, 0];
const _dipNextPos: [number, number, number] = [0, 0, 0];
const _dipLookVec = new THREE.Vector3();
const DIP_MAX_CITIES = 12;
const DIP_MAX_CARAVANS = 16;

const _raceTmpObj = new THREE.Object3D();
const _raceTmpColor = new THREE.Color();
const RACE_SILHOUETTE_INSTANCE_CAP = MAX_VILLAGE_CITIZENS + MAX_VISIBLE_SOLDIERS;

const CITIZEN_INITIAL_STATES: ReadonlyArray<CitizenRoutineState> = [
  'commute_work',
  'working',
  'market_social',
  'commute_home',
  'home',
];

interface CitizenAgent {
  id: string;
  index: number;
  kind: 'citizen' | 'soldier';
  name: string;
  role: CitizenRoutineRole;
  roleLabel: string;
  level: number;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  velocityX: number;
  velocityZ: number;
  smoothedSpeed: number;
  laneBias: number;
  personalOffsetX: number;
  personalOffsetZ: number;
  pauseTimer: number;
  yaw: number;
  speed: number;
  phase: number;
  color: string;
  waitTimer: number;
  isResting: boolean;
  forcedMove: boolean;
  activity: AvatarActivityMode;
  routineState: CitizenRoutineState;
  utilityAction: CitizenUtilityAction;
  routine: CitizenRoutineAgentState;
  anchors: CitizenRoutineAnchors;
}

function clampVillageAnchorPoint(
  rawX: number,
  rawZ: number,
  obstacles?: ReadonlyArray<CollisionCircle>,
): { x: number; y: number; z: number } {
  let x = Number.isFinite(rawX) ? rawX : CITIZEN_WALK_MIN_R + 0.5;
  let z = Number.isFinite(rawZ) ? rawZ : 0;
  const dist = Math.hypot(x, z);
  if (dist < CITIZEN_WALK_MIN_R) {
    const angle = dist > 0.001 ? Math.atan2(z, x) : 0;
    x = Math.cos(angle) * (CITIZEN_WALK_MIN_R + 0.15);
    z = Math.sin(angle) * (CITIZEN_WALK_MIN_R + 0.15);
  } else if (dist > CITIZEN_WALK_MAX_R) {
    x = (x / dist) * (CITIZEN_WALK_MAX_R - 0.12);
    z = (z / dist) * (CITIZEN_WALK_MAX_R - 0.12);
  }
  if (obstacles && obstacles.length > 0) {
    const resolved = resolveCircleCollisions(x, z, 0.3, obstacles, 2);
    x = resolved.x;
    z = resolved.z;
  }
  return { x, y: 0, z };
}

/**
 * توزیع هدفمند نقاط مسیر شهروندان در خیابان‌ها، جلوی خانه‌ها، میدان و قطعات کارگاه
 * با آفست شخصی منحصربه‌فرد برای جلوگیری از تجمع (anti-clumping).
 */
function buildCitizenRoutineAnchors(
  index: number,
  role: CitizenRoutineRole,
  buildingAnchors?: ReadonlyArray<SettlementBuildingAnchor>,
  builtPlots?: ReadonlyArray<VillagePlotState>,
  obstacles?: ReadonlyArray<CollisionCircle>,
  soldierTotalCount: number = 6,
): CitizenRoutineAnchors {
  const goldenAngle = ((index * 0.61803398875) % 1) * Math.PI * 2;
  const personalJitterR = 0.45 + seededRandom(index * 41 + 9) * 0.95;
  const personalAngle = seededRandom(index * 73 + 5) * Math.PI * 2;
  const offX = Math.cos(personalAngle) * personalJitterR;
  const offZ = Math.sin(personalAngle) * personalJitterR;

  const findPlotPos = (kind: VillageBuildingKind): [number, number] | null => {
    if (!builtPlots || builtPlots.length === 0) return null;
    const matched = builtPlots.filter((bp) => bp.kind === kind);
    if (matched.length === 0) return null;
    const picked = matched[index % matched.length];
    const spec = BUILD_PLOTS.find((p) => p.id === picked.plotId);
    return spec ? [spec.position[0], spec.position[2]] : null;
  };

  // Distinct residential / house-front doorways distributed around the town ring
  let homeRawX = Math.cos(goldenAngle) * (CITIZEN_WALK_MIN_R + 1.45 + (index % 3) * 0.72);
  let homeRawZ = Math.sin(goldenAngle) * (CITIZEN_WALK_MIN_R + 1.45 + (index % 3) * 0.72);
  if (buildingAnchors && buildingAnchors.length > 0) {
    const anchor = buildingAnchors[(index * 3 + 1) % buildingAnchors.length];
    const dirLen = Math.hypot(anchor.x, anchor.z) || 1;
    const tangentX = -anchor.z / dirLen;
    const tangentZ = anchor.x / dirLen;
    const sideShift = ((index % 3) - 1) * 0.62;
    homeRawX = anchor.x - (anchor.x / dirLen) * 0.85 + tangentX * sideShift;
    homeRawZ = anchor.z - (anchor.z / dirLen) * 0.85 + tangentZ * sideShift;
  } else {
    const houseSpec = VILLAGE_BUILDINGS[index % VILLAGE_BUILDINGS.length];
    const dirLen = Math.hypot(houseSpec.position[0], houseSpec.position[2]) || 1;
    homeRawX = houseSpec.position[0] - (houseSpec.position[0] / dirLen) * 0.95 + offX * 0.35;
    homeRawZ = houseSpec.position[2] - (houseSpec.position[2] / dirLen) * 0.95 + offZ * 0.35;
  }
  const home = clampVillageAnchorPoint(homeRawX, homeRawZ, obstacles);

  // Distinct plaza & crossroad promenade waypoints (spread across 4 cardinal avenues + ring)
  const plazaSlot = index % 12;
  const marketAngle = (plazaSlot / 12) * Math.PI * 2 + 0.22;
  const marketRadius = CITIZEN_WALK_MIN_R + 0.35 + (index % 3) * 0.58;
  const market = clampVillageAnchorPoint(
    Math.cos(marketAngle) * marketRadius + offX * 0.28,
    Math.sin(marketAngle) * marketRadius + offZ * 0.28,
    obstacles,
  );

  const farmPlot = findPlotPos('farm');
  const labPlot = findPlotPos('lab');
  const barracksPlot = findPlotPos('barracks');
  const spreadAngle = ((index * 2.39996) % (Math.PI * 2));
  const spreadR = 0.75 + (index % 4) * 0.36;
  const sx = Math.cos(spreadAngle) * spreadR;
  const sz = Math.sin(spreadAngle) * spreadR;

  const resolveBuildingDoorAnchor = (
    kind: BuildingSpec['kind'],
    fallbackX: number,
    fallbackZ: number,
  ) => {
    const spec = VILLAGE_BUILDINGS.find((b) => b.kind === kind);
    if (!spec) {
      return clampVillageAnchorPoint(fallbackX + sx * 0.55, fallbackZ + sz * 0.55, obstacles);
    }
    const bx = spec.position[0];
    const bz = spec.position[2];
    const len = Math.hypot(bx, bz) || 1;
    // Step slightly toward the inner avenue from the building facade + small personal offset
    const approachX = bx - (bx / len) * 1.12 + sx * 0.38;
    const approachZ = bz - (bz / len) * 1.12 + sz * 0.38;
    return clampVillageAnchorPoint(approachX, approachZ, obstacles);
  };

  const forgeWork = resolveBuildingDoorAnchor('blacksmith', -4.2, 3.1);
  const bakeryWork = resolveBuildingDoorAnchor('bakery', 4.1, -3.1);
  const schoolWork = resolveBuildingDoorAnchor('school', -1.8, -4.6);
  const universityWork = resolveBuildingDoorAnchor('university', -4.2, -3.2);
  const plazaPlayAngle = ((index * 1.37 + 0.5) % (Math.PI * 2));
  const plazaPlayR = CITIZEN_WALK_MIN_R + 0.25 + (index % 3) * 0.42;
  const plaza = clampVillageAnchorPoint(
    Math.cos(plazaPlayAngle) * plazaPlayR,
    Math.sin(plazaPlayAngle) * plazaPlayR,
    obstacles,
  );

  const farmerWork = clampVillageAnchorPoint(
    farmPlot ? farmPlot[0] + sx * 0.7 : CITIZEN_WALK_MAX_R * 0.78 + sx * 0.6,
    farmPlot ? farmPlot[1] + sz * 0.7 : -1.8 + sz * 0.9,
    obstacles,
  );
  const fisherSpec = getProfessionWorkplaceSpec('fishing_dock');
  const fisherWork = clampVillageAnchorPoint(
    fisherSpec ? fisherSpec.x - 0.8 + sx * 0.42 : CITIZEN_WALK_MAX_R * 0.74 + sx * 0.7,
    fisherSpec ? fisherSpec.z - 0.8 + sz * 0.42 : CITIZEN_WALK_MAX_R * 0.44 + sz * 0.7,
    obstacles,
  );
  const minerSpec = getProfessionWorkplaceSpec('mine_shaft');
  const minerWork = clampVillageAnchorPoint(
    minerSpec ? minerSpec.x + 0.9 + sx * 0.4 : -CITIZEN_WALK_MAX_R * 0.76 + sx * 0.65,
    minerSpec ? minerSpec.z + 0.8 + sz * 0.4 : -CITIZEN_WALK_MAX_R * 0.42 + sz * 0.7,
    obstacles,
  );
  const craftsmanSpec = getProfessionWorkplaceSpec('craftsman_workshop');
  const craftsmanWork = clampVillageAnchorPoint(
    labPlot
      ? labPlot[0] + sx * 0.7
      : craftsmanSpec
        ? craftsmanSpec.x + 0.9 + sx * 0.4
        : forgeWork.x + sx * 0.35,
    labPlot
      ? labPlot[1] + sz * 0.7
      : craftsmanSpec
        ? craftsmanSpec.z - 0.8 + sz * 0.4
        : forgeWork.z + sz * 0.35,
    obstacles,
  );
  const hunterSpec = getProfessionWorkplaceSpec('hunter_guild');
  const hunterWork = clampVillageAnchorPoint(
    hunterSpec ? hunterSpec.x + sx * 0.55 : 1.1 + sx * 1.15,
    hunterSpec ? hunterSpec.z + 1.15 + sz * 0.4 : -CITIZEN_WALK_MAX_R * 0.8 + sz * 0.55,
    obstacles,
  );
  const distinctSoldierAnchor = resolveDistinctSoldierPatrolAnchor(
    index,
    Math.max(4, soldierTotalCount),
    barracksPlot,
    CITIZEN_WALK_MIN_R + 0.45,
    CITIZEN_WALK_MAX_R * 0.9,
  );
  const soldierWork = clampVillageAnchorPoint(
    distinctSoldierAnchor.x,
    distinctSoldierAnchor.z,
    obstacles,
  );

  return {
    home,
    market,
    forge: forgeWork,
    bakery: bakeryWork,
    school: schoolWork,
    university: universityWork,
    plaza,
    workByRole: {
      farmer: farmerWork,
      fisher: fisherWork,
      miner: minerWork,
      craftsman: craftsmanWork,
      blacksmith: forgeWork,
      baker: bakeryWork,
      scholar: universityWork,
      child_student: schoolWork,
      hunter_guild: hunterWork,
      soldier: soldierWork,
    },
    workFallback: role === 'soldier' ? soldierWork : market,
  };
}

function pickRandomWalkPoint(
  minDistFrom?: [number, number],
  obstacles?: ReadonlyArray<CollisionCircle>,
): [number, number] {
  for (let attempt = 0; attempt < 18; attempt += 1) {
    const angle = Math.random() * Math.PI * 2;
    const r =
      CITIZEN_WALK_MIN_R + Math.random() * (CITIZEN_WALK_MAX_R - CITIZEN_WALK_MIN_R);
    const nx = Math.cos(angle) * r;
    const nz = Math.sin(angle) * r;
    if (minDistFrom && Math.hypot(nx - minDistFrom[0], nz - minDistFrom[1]) < 2.2) {
      continue;
    }
    if (
      obstacles &&
      obstacles.some((o) => Math.hypot(nx - o.x, nz - o.z) < o.radius + 0.3)
    ) {
      continue;
    }
    return [nx, nz];
  }
  const fallbackAngle = Math.random() * Math.PI * 2;
  return [
    Math.cos(fallbackAngle) * (CITIZEN_WALK_MAX_R - 0.2),
    Math.sin(fallbackAngle) * (CITIZEN_WALK_MAX_R - 0.2),
  ];
}

function formatAgentStatus(agent: CitizenAgent): string {
  if (agent.forcedMove) return 'در حال حرکت به نقطه جدید';
  if (agent.utilityAction === 'seek_shelter_danger') {
    return resolveCitizenActionLabelFa('seek_shelter_danger');
  }
  if (agent.utilityAction === 'seek_shelter_weather') {
    return resolveCitizenActionLabelFa('seek_shelter_weather');
  }
  if (agent.kind === 'soldier' && agent.routineState === 'working') {
    return 'در حال گشت‌زنی و نگهبانی';
  }
  if (agent.utilityAction === 'rest_home_night') {
    return resolveCitizenActionLabelFa('rest_home_night');
  }
  if (agent.utilityAction === 'market_socialize') {
    return resolveCitizenActionLabelFa('market_socialize');
  }
  return formatCitizenRoutineStatusFa(agent.routineState, agent.role);
}

interface MoveCommand {
  agentId: string;
  nonce: number;
}

interface VillageCitizensProps {
  population: number;
  soldierCount: number;
  seedSkin: SeedSkin;
  race?: string;
  planetRaceId?: string;
  prefersReducedMotion: boolean;
  selectedCitizenId: string | null;
  moveCommand: MoveCommand | null;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  villageOrigin?: [number, number];
  villageGroundY?: number;
  getGroundY?: (x: number, z: number) => number;
  waterLevel?: number;
  graphicsQuality?: GraphicsQuality;
  obstacles?: ReadonlyArray<CollisionCircle>;
  buildingAnchors?: ReadonlyArray<SettlementBuildingAnchor>;
  builtPlots?: ReadonlyArray<VillagePlotState>;
  timeOfDayRef?: React.MutableRefObject<number>;
  nightIntensityRef?: React.MutableRefObject<number>;
  weatherStateRef?: React.MutableRefObject<MutableDynamicWeatherState>;
  influenceMapRef?: React.MutableRefObject<SpatialInfluenceMapBuffer>;
  influenceSummaryRef?: React.MutableRefObject<TacticalSectorSummaryOut>;
  moralePct?: number;
  festivalActive?: boolean;
  isAutoLite?: boolean;
  isModalOverlayOpen?: boolean;
  moodVisual?: CitizenMoodVisualDirective;
  townHallLevel?: number;
  livingTramplePointsRef?: React.MutableRefObject<TramplePointBuffer>;
  citizenLevels?: Record<string, number>;
  onSelectCitizen: (info: SelectedCitizenInfo) => void;
  onCitizenStatusSync: (id: string, status: string) => void;
}

const VillageCitizens: React.FC<VillageCitizensProps> = ({
  population,
  soldierCount,
  seedSkin,
  race,
  planetRaceId,
  prefersReducedMotion,
  selectedCitizenId,
  moveCommand,
  focusTargetRef,
  villageOrigin = [PLAYER_VILLAGE_BASE_X, PLAYER_VILLAGE_BASE_Z],
  villageGroundY = 0,
  getGroundY,
  waterLevel = WATER_LEVEL,
  graphicsQuality = 'high',
  obstacles,
  buildingAnchors,
  builtPlots,
  timeOfDayRef,
  nightIntensityRef,
  weatherStateRef,
  influenceMapRef,
  influenceSummaryRef,
  moralePct = 70,
  festivalActive = false,
  isAutoLite = false,
  isModalOverlayOpen = false,
  moodVisual,
  townHallLevel = 1,
  livingTramplePointsRef,
  citizenLevels,
  onSelectCitizen,
  onCitizenStatusSync,
}) => {
  const agentCaps = getLivingWorldAgentCaps(graphicsQuality);
  const citizenCount = computeVisibleCitizenCount(
    population,
    Math.min(MAX_VILLAGE_CITIZENS, agentCaps.maxVillageCitizens),
    townHallLevel,
  );
  const visibleSoldiers = Math.min(
    MAX_VISIBLE_SOLDIERS,
    agentCaps.maxVillageSoldiers,
    Math.max(0, soldierCount),
  );

  const archetype = useMemo(() => resolveRaceArchetype(planetRaceId ?? race), [planetRaceId, race]);
  const isAerialRace = useMemo(
    () => archetype === 'angel' || isWingedOrAerialRaceId(planetRaceId ?? race),
    [archetype, planetRaceId, race],
  );

  const activeRaceCategory =
    typeof seedSkin?.category === 'string' && seedSkin.category.trim().length > 0
      ? seedSkin.category
      : 'humanoid';
  const activeRaceId =
    typeof planetRaceId === 'string' && planetRaceId.trim().length > 0
      ? planetRaceId
      : typeof race === 'string' && race.trim().length > 0
        ? race
        : typeof seedSkin?.id === 'string' && seedSkin.id.trim().length > 0
          ? seedSkin.id
          : 'human';

  const civilianSpec = useMemo(
    () =>
      resolveRaceSilhouetteSpec({
        raceCategory: activeRaceCategory,
        raceId: activeRaceId,
        role: 'civilian',
      }),
    [activeRaceCategory, activeRaceId],
  );
  const workerSpec = useMemo(
    () =>
      resolveRaceSilhouetteSpec({
        raceCategory: activeRaceCategory,
        raceId: activeRaceId,
        role: 'worker',
      }),
    [activeRaceCategory, activeRaceId],
  );
  const scholarSpec = useMemo(
    () =>
      resolveRaceSilhouetteSpec({
        raceCategory: activeRaceCategory,
        raceId: activeRaceId,
        role: 'scholar',
      }),
    [activeRaceCategory, activeRaceId],
  );
  const soldierSpec = useMemo(
    () =>
      resolveRaceSilhouetteSpec({
        raceCategory: activeRaceCategory,
        raceId: activeRaceId,
        role: 'soldier',
      }),
    [activeRaceCategory, activeRaceId],
  );

  const resolveAgentRoleSpec = useCallback(
    (agent: CitizenAgent): RaceSilhouetteSpec => {
      if (agent.kind === 'soldier' || agent.role === 'soldier') {
        return soldierSpec;
      }
      if (agent.role === 'scholar' || agent.role === 'child_student') {
        return scholarSpec;
      }
      if (agent.role === 'citizen' || agent.index % 4 === 0) {
        return civilianSpec;
      }
      return workerSpec;
    },
    [civilianSpec, scholarSpec, soldierSpec, workerSpec],
  );

  const raceBodyMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const raceHeadMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const raceToolMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const raceCrestMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const raceBackMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const raceDailyLife = useMemo(() => {
    const archKey = resolveRaceVisualProfile(race || planetRaceId || 'human').archetype;
    const isAerial =
      archKey === 'elven_celestial' ||
      archKey === 'elemental_spirit' ||
      archKey === 'insectoid_chitin';
    return resolveRaceDailyLifeProfile(archKey, 12, isAerial, false);
  }, [race, planetRaceId]);

  const raceSilhouetteResources = useMemo(() => {
    const bodyGeo = new THREE.CylinderGeometry(0.105, 0.185, 0.46, 10);
    bodyGeo.translate(0, 0.23, 0);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.74,
      metalness: 0.14,
    });
    const headGeo = new THREE.SphereGeometry(0.1, 10, 8);
    const headMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.58,
      metalness: 0.08,
    });
    const toolGeo = new THREE.CylinderGeometry(0.022, 0.032, 0.28, 6);
    const toolMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.4,
      metalness: 0.55,
    });
    const crestGeo =
      raceDailyLife.headCrest === 'tall_ears_halo'
        ? new THREE.TorusGeometry(0.11, 0.02, 6, 14)
        : raceDailyLife.headCrest === 'horned_helm'
          ? new THREE.ConeGeometry(0.09, 0.18, 6)
          : raceDailyLife.headCrest === 'floating_orb'
            ? new THREE.OctahedronGeometry(0.075, 0)
            : raceDailyLife.headCrest === 'beast_mane'
              ? new THREE.DodecahedronGeometry(0.125, 0)
              : raceDailyLife.headCrest === 'chitin_antennae'
                ? new THREE.ConeGeometry(0.04, 0.2, 5)
                : new THREE.CylinderGeometry(0.085, 0.105, 0.09, 8);
    const crestMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.36,
      metalness: 0.45,
      emissive: new THREE.Color(raceDailyLife.robeAccentHex),
      emissiveIntensity:
        raceDailyLife.headCrest === 'floating_orb' || raceDailyLife.headCrest === 'tall_ears_halo'
          ? 0.55
          : 0.14,
    });
    const backGeo =
      raceDailyLife.backAppendage === 'wings'
        ? new THREE.BoxGeometry(0.36, 0.24, 0.03)
        : raceDailyLife.backAppendage === 'tail'
          ? new THREE.ConeGeometry(0.055, 0.34, 6)
          : new THREE.BoxGeometry(0.22, 0.34, 0.045);
    const backMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.62,
      metalness: 0.22,
    });
    return {
      bodyGeo,
      bodyMat,
      headGeo,
      headMat,
      toolGeo,
      toolMat,
      crestGeo,
      crestMat,
      backGeo,
      backMat,
    };
  }, [raceDailyLife.headCrest, raceDailyLife.backAppendage, raceDailyLife.robeAccentHex]);

  useEffect(() => {
    return () => {
      raceSilhouetteResources.bodyGeo.dispose();
      raceSilhouetteResources.bodyMat.dispose();
      raceSilhouetteResources.headGeo.dispose();
      raceSilhouetteResources.headMat.dispose();
      raceSilhouetteResources.toolGeo.dispose();
      raceSilhouetteResources.toolMat.dispose();
      raceSilhouetteResources.crestGeo.dispose();
      raceSilhouetteResources.crestMat.dispose();
      raceSilhouetteResources.backGeo.dispose();
      raceSilhouetteResources.backMat.dispose();
    };
  }, [raceSilhouetteResources]);

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const agentsPoolRef = useRef<Map<string, CitizenAgent>>(new Map());
  const utilityPoolRef = useRef<CitizenUtilityPool | null>(null);
  if (!utilityPoolRef.current) {
    utilityPoolRef.current = createCitizenUtilityPool(RACE_SILHOUETTE_INSTANCE_CAP);
  }
  const utilityContextScratchRef = useRef<{
    mainHouseLevel: number;
    nightIntensity: number;
    weatherMode: string;
    rainWeight: number;
    stormWeight: number;
    snowWeight: number;
    sandstormWeight: number;
    moralePct: number;
    isFestivalActive: boolean;
    hasWorkplaces: boolean;
    workplaceCount: number;
    influenceMap: SpatialInfluenceMapBuffer | null;
    worldOriginX: number;
    worldOriginZ: number;
    worldScale: number;
    retreatWorldX: number | undefined;
    retreatWorldZ: number | undefined;
    prefersReducedMotion: boolean;
    isAutoLite: boolean;
    graphicsQuality: GraphicsQuality;
    isModalOverlayOpen: boolean;
    integratePositions: boolean;
    forceReevaluate: boolean;
  }>({
    mainHouseLevel: 1,
    nightIntensity: 0,
    weatherMode: 'clear',
    rainWeight: 0,
    stormWeight: 0,
    snowWeight: 0,
    sandstormWeight: 0,
    moralePct: 70,
    isFestivalActive: false,
    hasWorkplaces: false,
    workplaceCount: 0,
    influenceMap: null,
    worldOriginX: PLAYER_VILLAGE_BASE_X,
    worldOriginZ: PLAYER_VILLAGE_BASE_Z,
    worldScale: WORLD_SCALE,
    retreatWorldX: undefined,
    retreatWorldZ: undefined,
    prefersReducedMotion: false,
    isAutoLite: false,
    graphicsQuality: 'high',
    isModalOverlayOpen: false,
    integratePositions: false,
    forceReevaluate: false,
  });
  const groupRefs = useRef<Record<string, THREE.Group | null>>({});
  const waterRippleRefs = useRef<Record<string, THREE.Mesh | null>>({});
  const waterRippleMatRefs = useRef<Record<string, THREE.MeshBasicMaterial | null>>({});
  const citizensRootRef = useRef<THREE.Group | null>(null);
  const obstaclesRef = useRef<ReadonlyArray<CollisionCircle> | undefined>(obstacles);
  obstaclesRef.current = obstacles;

  useEffect(() => {
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, []);

  const agents = useMemo<CitizenAgent[]>(() => {
    const palette = [
      seedSkin.accentColor,
      seedSkin.primaryColor,
      '#fbbf24',
      '#38bdf8',
      '#e2e8f0',
    ];
    const pool = agentsPoolRef.current;
    const activeIds = new Set<string>();
    const list: CitizenAgent[] = [];

    for (let i = 0; i < citizenCount; i += 1) {
      const id = `citizen_${i}`;
      activeIds.add(id);
      const role = SPOTLIGHT_CITIZEN_ROLES[i % SPOTLIGHT_CITIZEN_ROLES.length];
      const anchors = buildCitizenRoutineAnchors(
        i,
        role,
        buildingAnchors,
        builtPlots,
        obstaclesRef.current,
      );
      let existing = pool.get(id);
      if (!existing) {
        const initialState = CITIZEN_INITIAL_STATES[i % CITIZEN_INITIAL_STATES.length];
        const isChildRole = role === 'child_student';
        const speed = isChildRole
          ? 0.78 + seededRandom(i * 19 + 1) * 0.28
          : 0.54 + seededRandom(i * 19 + 1) * 0.32;
        const routine = createCitizenRoutineState({
          id,
          role,
          anchors,
          speed,
          initialState,
        });
        routine.stateElapsed = seededRandom(i * 37 + 13) * 4.5;
        // Scatter initial positions cleanly along road/plaza rings so nobody starts clumped
        const initAngle = ((i * 0.61803398875) % 1) * Math.PI * 2;
        const initRing = CITIZEN_WALK_MIN_R + 0.55 + ((i * 0.37) % 1) * (CITIZEN_WALK_MAX_R - CITIZEN_WALK_MIN_R - 1.1);
        const seedX = (routine.position.x + Math.cos(initAngle) * initRing) * 0.5;
        const seedZ = (routine.position.z + Math.sin(initAngle) * initRing) * 0.5;
        const initPos =
          obstaclesRef.current && obstaclesRef.current.length > 0
            ? resolveCircleCollisions(seedX, seedZ, 0.28, obstaclesRef.current, 2)
            : { x: seedX, z: seedZ };
        routine.position.x = initPos.x;
        routine.position.z = initPos.z;
        const initialPose = computeCitizenAnimationPose(
          routine.state,
          routine.role,
          0,
          routine.phase,
          0.72,
          prefersReducedMotion,
        );
        const personalAngle = seededRandom(i * 53 + 17) * Math.PI * 2;
        const personalRadius = 0.22 + seededRandom(i * 61 + 3) * 0.34;

        existing = {
          id,
          index: i,
          kind: 'citizen',
          name: isChildRole
            ? `دانش‌آموز #${(i + 1).toLocaleString('fa-IR')}`
            : `شهروند #${(i + 1).toLocaleString('fa-IR')}`,
          role,
          roleLabel: CITIZEN_ROLE_LABELS_FA[role],
          level: 1,
          x: initPos.x,
          z: initPos.z,
          targetX: routine.target.x,
          targetZ: routine.target.z,
          velocityX: 0,
          velocityZ: 0,
          smoothedSpeed: 0,
          laneBias: (i % 2 === 0 ? 1 : -1) * (0.28 + seededRandom(i * 23 + 7) * 0.35),
          personalOffsetX: Math.cos(personalAngle) * personalRadius,
          personalOffsetZ: Math.sin(personalAngle) * personalRadius,
          pauseTimer: initialState === 'home' || initialState === 'market_social' ? 1.2 + seededRandom(i * 31 + 5) * 2.4 : 0,
          yaw: routine.facingYaw,
          speed,
          phase: routine.phase,
          color: palette[i % palette.length],
          waitTimer: 0,
          isResting: initialState === 'home' || initialState === 'market_social',
          forcedMove: false,
          activity: initialPose.activityMode,
          routineState: initialState,
          utilityAction: 'work_commute',
          routine,
          anchors,
        };
        pool.set(id, existing);
      } else {
        existing.color = palette[i % palette.length];
        existing.anchors = anchors;
      }
      list.push(existing);
    }

    for (let s = 0; s < visibleSoldiers; s += 1) {
      const id = `soldier_${s}`;
      activeIds.add(id);
      const anchors = buildCitizenRoutineAnchors(
        s + 32,
        'soldier',
        buildingAnchors,
        builtPlots,
        obstaclesRef.current,
        visibleSoldiers,
      );
      let existing = pool.get(id);
      if (!existing) {
        const distinctInit = resolveDistinctSoldierPatrolAnchor(
          s,
          Math.max(1, visibleSoldiers),
          null,
          CITIZEN_WALK_MIN_R + 0.65,
          CITIZEN_WALK_MAX_R * 0.88,
        );
        const initPos =
          obstaclesRef.current && obstaclesRef.current.length > 0
            ? resolveCircleCollisions(distinctInit.x, distinctInit.z, 0.34, obstaclesRef.current, 2)
            : { x: distinctInit.x, z: distinctInit.z };
        const speed = 0.68 + seededRandom(s * 29 + 11) * 0.22;
        const routine = createCitizenRoutineState({
          id,
          role: 'soldier',
          anchors,
          speed,
          initialState: s % 2 === 0 ? 'commute_work' : 'working',
        });
        routine.stateElapsed = seededRandom(s * 43 + 7) * 2.5;
        routine.position.x = initPos.x;
        routine.position.z = initPos.z;
        const initialPose = computeCitizenAnimationPose(
          routine.state,
          routine.role,
          0,
          routine.phase,
          0.78,
          prefersReducedMotion,
        );
        const personalAngle = seededRandom(s * 83 + 11) * Math.PI * 2;

        existing = {
          id,
          index: s,
          kind: 'soldier',
          name: `سرباز #${(s + 1).toLocaleString('fa-IR')}`,
          role: 'soldier',
          roleLabel: CITIZEN_ROLE_LABELS_FA.soldier,
          level: 1,
          x: initPos.x,
          z: initPos.z,
          targetX: routine.target.x,
          targetZ: routine.target.z,
          velocityX: 0,
          velocityZ: 0,
          smoothedSpeed: 0,
          laneBias: (s % 2 === 0 ? 1 : -1) * 0.42,
          personalOffsetX: Math.cos(personalAngle) * 0.35,
          personalOffsetZ: Math.sin(personalAngle) * 0.35,
          pauseTimer: seededRandom(s * 17 + 3) * 1.4,
          yaw: routine.facingYaw,
          speed,
          phase: routine.phase,
          color: '#dc2626',
          waitTimer: 0,
          isResting: false,
          forcedMove: false,
          activity: initialPose.activityMode,
          routineState: routine.state,
          utilityAction: 'work_commute',
          routine,
          anchors,
        };
        pool.set(id, existing);
      } else {
        existing.anchors = anchors;
      }
      list.push(existing);
    }

    for (const key of pool.keys()) {
      if (!activeIds.has(key)) {
        pool.delete(key);
      }
    }

    return list;
  }, [
    citizenCount,
    visibleSoldiers,
    seedSkin.accentColor,
    seedSkin.primaryColor,
    buildingAnchors,
    builtPlots,
  ]);

  // Synchronize pre-allocated SoA CitizenUtilityPool anchors whenever agents/anchors rebuild
  useEffect(() => {
    const uPool = utilityPoolRef.current;
    if (!uPool) return;
    const activeCount = Math.min(agents.length, uPool.capacity);
    uPool.activeCount = activeCount;
    for (let i = 0; i < activeCount; i += 1) {
      const a = agents[i];
      const workAnchor =
        a.anchors.workByRole?.[a.role] ?? a.anchors.workFallback ?? a.anchors.market;
      const homeAnchor = a.anchors.home;
      const marketAnchor = a.anchors.market ?? a.anchors.plaza ?? homeAnchor;
      const hLen = Math.hypot(homeAnchor.x, homeAnchor.z) || 1;
      const retreatDist = Math.max(CITIZEN_WALK_MIN_R + 0.15, Math.min(hLen, CITIZEN_WALK_MIN_R + 1.1));
      configureCitizenUtilityAgentAnchorsInPlace(uPool, i, {
        homeX: homeAnchor.x + a.personalOffsetX * 0.45,
        homeZ: homeAnchor.z + a.personalOffsetZ * 0.45,
        workX: workAnchor.x + a.personalOffsetX * 0.65,
        workZ: workAnchor.z + a.personalOffsetZ * 0.65,
        marketX: marketAnchor.x + a.personalOffsetX * 0.7,
        marketZ: marketAnchor.z + a.personalOffsetZ * 0.7,
        retreatX: (homeAnchor.x / hLen) * retreatDist,
        retreatZ: (homeAnchor.z / hLen) * retreatDist,
        roleCode: resolveCitizenRoleCodeFromRoutineRole(a.role),
        posX: a.x,
        posZ: a.z,
        yaw: a.yaw,
      });
    }
  }, [agents]);

  // Trigger manual move command from the Citizen Modal ("حرکت دادن")
  useEffect(() => {
    if (!moveCommand) return;
    const target = agentsPoolRef.current.get(moveCommand.agentId);
    if (!target) return;

    const [nx, nz] = pickRandomWalkPoint([target.x, target.z], obstaclesRef.current);
    target.targetX = nx;
    target.targetZ = nz;
    target.waitTimer = 0;
    target.pauseTimer = 0;
    target.isResting = false;
    target.forcedMove = true;
    target.activity = target.kind === 'soldier' ? 'patrol' : 'walk';
    onCitizenStatusSync(target.id, formatAgentStatus(target));
  }, [moveCommand, onCitizenStatusSync]);

  useFrame((state, delta) => {
    if (citizensRootRef.current && focusTargetRef) {
      const fdx = villageOrigin[0] - focusTargetRef.current.x;
      const fdz = villageOrigin[1] - focusTargetRef.current.z;
      const maxDistSq = graphicsQuality !== 'high' ? 380 * 380 : 540 * 540;
      const isVisible = fdx * fdx + fdz * fdz <= maxDistSq;
      if (citizensRootRef.current.visible !== isVisible) {
        citizensRootRef.current.visible = isVisible;
      }
      if (!isVisible) return;
    }

    if (agents.length === 0) return;
    if (isModalOverlayOpen) return;
    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.elapsedTime;
    const activeObstacles = obstaclesRef.current;
    const timeOfDay = timeOfDayRef ? timeOfDayRef.current : undefined;
    const separationRadius = 0.88;
    const moodSpeedMult = moodVisual ? moodVisual.crowdMotionSpeed : 1.0;
    const isProtestUnrest =
      moodVisual?.state === 'protest_unrest' && moodVisual.protestClusterRadius > 0;
    const protestClusterR = isProtestUnrest
      ? Math.max(CITIZEN_WALK_MIN_R + 0.25, Math.min(CITIZEN_WALK_MAX_R, moodVisual.protestClusterRadius))
      : CITIZEN_WALK_MAX_R;

    // TakvinGenesisAI v1.2 — Zero-Allocation staggered Citizens Utility AI evaluation
    const uPool = utilityPoolRef.current;
    const uCtx = utilityContextScratchRef.current;
    if (uPool) {
      const activeCount = Math.min(agents.length, uPool.capacity);
      uPool.activeCount = activeCount;
      for (let i = 0; i < activeCount; i += 1) {
        uPool.posX[i] = agents[i].x;
        uPool.posZ[i] = agents[i].z;
      }
      const wState = weatherStateRef?.current;
      const infSummary = influenceSummaryRef?.current;
      const workplaceCount =
        (builtPlots ? builtPlots.length : 0) + (buildingAnchors ? buildingAnchors.length : 0);
      uCtx.mainHouseLevel = townHallLevel;
      uCtx.nightIntensity = nightIntensityRef ? nightIntensityRef.current : 0;
      uCtx.weatherMode = wState ? wState.targetMode : 'clear';
      uCtx.rainWeight = wState ? wState.rainWeight : 0;
      uCtx.stormWeight = wState ? wState.stormWeight : 0;
      uCtx.snowWeight = wState ? wState.snowWeight : 0;
      uCtx.sandstormWeight = wState ? wState.sandstormWeight : 0;
      uCtx.moralePct = moralePct;
      uCtx.isFestivalActive = festivalActive;
      uCtx.workplaceCount = workplaceCount;
      uCtx.hasWorkplaces = workplaceCount > 0;
      uCtx.influenceMap = townHallLevel >= 2 && influenceMapRef ? influenceMapRef.current : null;
      uCtx.worldOriginX = villageOrigin[0];
      uCtx.worldOriginZ = villageOrigin[1];
      uCtx.worldScale = WORLD_SCALE;
      uCtx.retreatWorldX =
        townHallLevel >= 2 && infSummary && infSummary.maxSafetyScore > 0
          ? infSummary.safeWorldX
          : undefined;
      uCtx.retreatWorldZ =
        townHallLevel >= 2 && infSummary && infSummary.maxSafetyScore > 0
          ? infSummary.safeWorldZ
          : undefined;
      uCtx.prefersReducedMotion = prefersReducedMotion;
      uCtx.isAutoLite = isAutoLite;
      uCtx.graphicsQuality = graphicsQuality;
      uCtx.isModalOverlayOpen = isModalOverlayOpen;
      uCtx.integratePositions = false;
      uCtx.forceReevaluate = false;
      stepCitizenUtilityPoolInPlace(uPool, uCtx as CitizenUtilityStepContext, dt);
    }

    const trampleBufOut = livingTramplePointsRef?.current;
    let trampleWriteIdx = 0;
    if (trampleBufOut) {
      trampleBufOut.count = 0;
    }

    for (let i = 0; i < agents.length; i += 1) {
      const a = agents[i];
      const grp = groupRefs.current[a.id];
      if (!grp) continue;

      const worldX = villageOrigin[0] + a.x * WORLD_SCALE;
      const worldZ = villageOrigin[1] + a.z * WORLD_SCALE;
      if (trampleBufOut && !prefersReducedMotion && trampleWriteIdx < 6) {
        const fx = focusTargetRef ? focusTargetRef.current.x : villageOrigin[0];
        const fz = focusTargetRef ? focusTargetRef.current.z : villageOrigin[1];
        const dSq = (worldX - fx) * (worldX - fx) + (worldZ - fz) * (worldZ - fz);
        if (dSq < 260 * 260) {
          writeTramplePointInPlace(
            trampleBufOut,
            trampleWriteIdx,
            worldX,
            worldZ,
            a.kind === 'soldier' ? 12.5 : 10.5,
            a.kind === 'soldier' ? 1.15 : 0.9,
          );
          trampleWriteIdx += 1;
          trampleBufOut.count = trampleWriteIdx;
        }
      }
      const groundWorldY = getGroundY ? getGroundY(worldX, worldZ) : villageGroundY;
      const waterSpeedMult = 1.0;

      let targetYaw = a.yaw;
      let poseBobY = 0;

      if (!prefersReducedMotion) {
        // Lightweight O(N) inter-citizen soft separation force (zero allocations, prevents clumping)
        let sepX = 0;
        let sepZ = 0;
        for (let j = 0; j < agents.length; j += 1) {
          if (i === j) continue;
          const other = agents[j];
          const sdx = a.x - other.x;
          const sdz = a.z - other.z;
          const sDistSq = sdx * sdx + sdz * sdz;
          if (sDistSq > 1e-5 && sDistSq < separationRadius * separationRadius) {
            const sDist = Math.sqrt(sDistSq);
            const push = (separationRadius - sDist) / separationRadius;
            sepX += (sdx / sDist) * push * 1.45;
            sepZ += (sdz / sDist) * push * 1.45;
          }
        }

        if (a.forcedMove) {
          const dx = a.targetX - a.x;
          const dz = a.targetZ - a.z;
          const dist = Math.hypot(dx, dz);

          if (dist < 0.24) {
            a.forcedMove = false;
            a.pauseTimer = 1.6 + seededRandom(a.index * 19 + Math.floor(elapsed)) * 2.2;
            a.smoothedSpeed = THREE.MathUtils.damp(a.smoothedSpeed, 0, 7.5, dt);
            a.routine.position.x = a.x;
            a.routine.position.z = a.z;
            a.velocityX = 0;
            a.velocityZ = 0;
            a.isResting = true;
          } else {
            // Smooth ease-in acceleration & ease-out braking near destination
            const approachEase = smoothstep(0.08, 0.95, dist);
            const desiredSpeed = a.speed * 1.45 * waterSpeedMult * approachEase;
            a.smoothedSpeed = THREE.MathUtils.damp(a.smoothedSpeed, desiredSpeed, 4.8, dt);

            const dirX = dx / dist;
            const dirZ = dz / dist;
            let moveDirX = dirX + sepX * 0.45;
            let moveDirZ = dirZ + sepZ * 0.45;

            if (activeObstacles && activeObstacles.length > 0) {
              const avoid = computeObstacleAvoidanceSteer(
                a.x,
                a.z,
                dirX,
                dirZ,
                0.24,
                activeObstacles,
                0.95,
                2.15,
                i % 2 === 0 ? 1 : -1,
              );
              moveDirX += avoid.steerX;
              moveDirZ += avoid.steerZ;
            }
            const steerLen = Math.hypot(moveDirX, moveDirZ);
            if (steerLen > 0.001) {
              moveDirX /= steerLen;
              moveDirZ /= steerLen;
            }

            const step = Math.min(dist, a.smoothedSpeed * dt);
            let nextX = a.x + moveDirX * step;
            let nextZ = a.z + moveDirZ * step;

            if (activeObstacles && activeObstacles.length > 0) {
              const resolved = resolveCircleCollisions(nextX, nextZ, 0.22, activeObstacles, 2);
              nextX = resolved.x;
              nextZ = resolved.z;
            }

            const centerDist = Math.hypot(nextX, nextZ);
            if (centerDist < CITIZEN_WALK_MIN_R && centerDist > 0.001) {
              nextX = (nextX / centerDist) * CITIZEN_WALK_MIN_R;
              nextZ = (nextZ / centerDist) * CITIZEN_WALK_MIN_R;
            } else if (centerDist > CITIZEN_WALK_MAX_R + 0.25) {
              nextX = (nextX / centerDist) * (CITIZEN_WALK_MAX_R + 0.25);
              nextZ = (nextZ / centerDist) * (CITIZEN_WALK_MAX_R + 0.25);
            }

            // منع ورود شهروندان و سربازان خشکی‌زی به داخل آب (حفظ حرکت روی خشکی > waterLevel + 0.25)
            if (!isAerialRace && getGroundY) {
              const nwx = villageOrigin[0] + nextX * WORLD_SCALE;
              const nwz = villageOrigin[1] + nextZ * WORLD_SCALE;
              const nextGroundWorldY = getGroundY(nwx, nwz);
              if (!shouldAcceptLandStep(nextGroundWorldY, waterLevel, groundWorldY, LAND_DRY_CLEARANCE)) {
                nextX = a.x;
                nextZ = a.z;
                a.forcedMove = false;
                a.smoothedSpeed = 0;
              }
            }

            const movedDx = nextX - a.x;
            const movedDz = nextZ - a.z;
            const forcedMovedLen = Math.hypot(movedDx, movedDz);
            a.x = nextX;
            a.z = nextZ;
            a.routine.position.x = nextX;
            a.routine.position.z = nextZ;
            a.velocityX = dt > 1e-5 ? movedDx / dt : 0;
            a.velocityZ = dt > 1e-5 ? movedDz / dt : 0;
            targetYaw =
              forcedMovedLen > 0.0015
                ? Math.atan2(movedDx, movedDz)
                : Math.atan2(dx, dz);
            a.activity = a.kind === 'soldier' ? 'patrol' : 'walk';
            a.isResting = false;
            const forcedSpeed = dt > 1e-5 ? forcedMovedLen / dt : 0;
            poseBobY =
              forcedSpeed > 0.06
                ? Math.abs(Math.sin(elapsed * 7.4 + a.phase)) * 0.026
                : 0;
          }
        } else {
          // Autonomous daily routine state machine with smooth ease-in/out & personal offsets
          const prevX = a.x;
          const prevZ = a.z;
          const prevState = a.routine.state;
          a.routine.position.x = prevX;
          a.routine.position.z = prevZ;

          stepCitizenRoutineInPlace(a.routine, a.anchors, {
            dt: dt * waterSpeedMult,
            elapsed,
            timeOfDay,
            arrivalThreshold: 0.36,
            boundsRadius: CITIZEN_WALK_MAX_R,
            boundsMinRadius: CITIZEN_WALK_MIN_R,
          });

          // Trigger a natural varied pause whenever transitioning into a new state
          if (a.routine.state !== prevState) {
            const isStayState =
              a.routine.state === 'home' ||
              a.routine.state === 'market_social' ||
              a.routine.state === 'working';
            if (isStayState) {
              a.pauseTimer = 1.8 + seededRandom(a.index * 29 + Math.floor(elapsed * 0.5)) * 2.8;
            }
          }

          if (a.pauseTimer > 0) {
            a.pauseTimer = Math.max(0, a.pauseTimer - dt);
          }

          // Compute Utility AI + personal waypoint target with slight per-citizen path offset
          const uActionCode =
            uPool && i < uPool.capacity
              ? uPool.actionCode[i]
              : CITIZEN_ACTION_CODE_WORK_COMMUTE;
          const uSpeedMult =
            uPool && i < uPool.capacity ? uPool.speedMultiplier[i] : 1.0;
          a.utilityAction = codeToCitizenUtilityAction(uActionCode);
          const isUtilityUrgent =
            uActionCode === CITIZEN_ACTION_CODE_SEEK_SHELTER_DANGER ||
            uActionCode === CITIZEN_ACTION_CODE_SEEK_SHELTER_WEATHER;
          const isUtilityOverrideTarget =
            uPool !== null &&
            i < uPool.capacity &&
            (uActionCode === CITIZEN_ACTION_CODE_SEEK_SHELTER_DANGER ||
              uActionCode === CITIZEN_ACTION_CODE_SEEK_SHELTER_WEATHER ||
              uActionCode === CITIZEN_ACTION_CODE_REST_HOME_NIGHT ||
              uActionCode !== CITIZEN_ACTION_CODE_WORK_COMMUTE);

          let goalX = isUtilityOverrideTarget && uPool
            ? uPool.targetX[i]
            : a.routine.target.x + a.personalOffsetX;
          let goalZ = isUtilityOverrideTarget && uPool
            ? uPool.targetZ[i]
            : a.routine.target.z + a.personalOffsetZ;
          if (isProtestUnrest && a.kind === 'citizen' && uActionCode !== CITIZEN_ACTION_CODE_SEEK_SHELTER_DANGER) {
            const protestAngle =
              a.index * 2.399963229728653 + Math.sin(elapsed * 0.45 + a.phase) * 0.18;
            goalX = Math.cos(protestAngle) * protestClusterR + a.personalOffsetX * 0.55;
            goalZ = Math.sin(protestAngle) * protestClusterR + a.personalOffsetZ * 0.55;
          }
          const toGoalX = goalX - prevX;
          const toGoalZ = goalZ - prevZ;
          const distToGoal = Math.hypot(toGoalX, toGoalZ);

          const wantsTravel =
            (isUtilityUrgent && distToGoal > 0.34) ||
            (isProtestUnrest && a.kind === 'citizen' && distToGoal > 0.32) ||
            (uActionCode === CITIZEN_ACTION_CODE_REST_HOME_NIGHT && distToGoal > 0.45) ||
            (a.pauseTimer <= 0 &&
              (a.routine.state === 'commute_work' ||
                a.routine.state === 'commute_home' ||
                distToGoal > 0.62));

          // Ease-in when departing, ease-out smoothly as approaching waypoint
          const approachBrake = smoothstep(0.14, 0.95, distToGoal);
          const targetSpeed = wantsTravel
            ? a.speed * waterSpeedMult * moodSpeedMult * uSpeedMult * approachBrake
            : 0;
          a.smoothedSpeed = THREE.MathUtils.damp(
            a.smoothedSpeed,
            targetSpeed,
            isUtilityUrgent ? 6.2 : wantsTravel ? 4.2 : 6.5,
            dt,
          );

          let nextX = prevX;
          let nextZ = prevZ;
          let isTraveling = false;

          if (a.smoothedSpeed > 0.015 && distToGoal > 0.08) {
            isTraveling = true;
            const dirX = toGoalX / distToGoal;
            const dirZ = toGoalZ / distToGoal;
            // Subtle curved personal lane offset perpendicular to travel vector
            const laneFactor = Math.min(1, distToGoal * 0.45) * a.laneBias * 0.22;
            let moveDirX = dirX - dirZ * laneFactor + sepX * 0.55;
            let moveDirZ = dirZ + dirX * laneFactor + sepZ * 0.55;

            if (activeObstacles && activeObstacles.length > 0) {
              const avoid = computeObstacleAvoidanceSteer(
                prevX,
                prevZ,
                dirX,
                dirZ,
                0.24,
                activeObstacles,
                0.95,
                2.15,
                i % 2 === 0 ? 1 : -1,
              );
              moveDirX += avoid.steerX;
              moveDirZ += avoid.steerZ;
            }

            const steerLen = Math.hypot(moveDirX, moveDirZ);
            if (steerLen > 0.001) {
              moveDirX /= steerLen;
              moveDirZ /= steerLen;
            }

            const step = Math.min(distToGoal, a.smoothedSpeed * dt);
            nextX = prevX + moveDirX * step;
            nextZ = prevZ + moveDirZ * step;
          } else if (Math.hypot(sepX, sepZ) > 0.25) {
            // Gentle personal-space sidestep when paused — NEVER updates facing yaw so agents never spin in place
            nextX = prevX + sepX * 0.26 * dt;
            nextZ = prevZ + sepZ * 0.26 * dt;
          }

          if (activeObstacles && activeObstacles.length > 0) {
            const resolved = resolveCircleCollisions(nextX, nextZ, 0.22, activeObstacles, 2);
            nextX = resolved.x;
            nextZ = resolved.z;
          }

          const centerDist = Math.hypot(nextX, nextZ);
          const effectiveMaxR =
            isProtestUnrest && a.kind === 'citizen'
              ? Math.min(CITIZEN_WALK_MAX_R + 0.25, protestClusterR + 0.85)
              : CITIZEN_WALK_MAX_R + 0.25;
          if (centerDist < CITIZEN_WALK_MIN_R && centerDist > 0.001) {
            nextX = (nextX / centerDist) * CITIZEN_WALK_MIN_R;
            nextZ = (nextZ / centerDist) * CITIZEN_WALK_MIN_R;
          } else if (centerDist > effectiveMaxR) {
            nextX = (nextX / centerDist) * effectiveMaxR;
            nextZ = (nextZ / centerDist) * effectiveMaxR;
          }

          // منع ورود شهروندان و سربازان خشکی‌زی به داخل آب (حفظ مسیر روی خشکی > waterLevel + 0.25)
          if (!isAerialRace && getGroundY) {
            const nwx = villageOrigin[0] + nextX * WORLD_SCALE;
            const nwz = villageOrigin[1] + nextZ * WORLD_SCALE;
            const nextGroundWorldY = getGroundY(nwx, nwz);
            if (!shouldAcceptLandStep(nextGroundWorldY, waterLevel, groundWorldY, LAND_DRY_CLEARANCE)) {
              nextX = prevX;
              nextZ = prevZ;
              a.smoothedSpeed = 0;
            }
          }

          const movedDx = nextX - prevX;
          const movedDz = nextZ - prevZ;
          const movedLen = Math.hypot(movedDx, movedDz);

          a.x = nextX;
          a.z = nextZ;
          a.routine.position.x = nextX;
          a.routine.position.z = nextZ;
          a.targetX = goalX;
          a.targetZ = goalZ;
          a.routineState = a.routine.state;
          a.velocityX = dt > 1e-5 ? movedDx / dt : 0;
          a.velocityZ = dt > 1e-5 ? movedDz / dt : 0;
          a.routine.velocity.x = a.velocityX;
          a.routine.velocity.z = a.velocityZ;

          const actualSpeed = dt > 1e-5 ? movedLen / dt : 0;
          if (isTraveling && shouldUpdateAgentFacingYaw(actualSpeed)) {
            const headingYaw = Math.atan2(movedDx, movedDz);
            a.routine.facingYaw = lerpAgentAngle(a.routine.facingYaw, headingYaw, Math.min(1, dt * 7.5));
          }
          targetYaw = a.routine.facingYaw;

          const pose = computeCitizenAnimationPose(
            a.routine.state,
            a.routine.role,
            elapsed,
            a.routine.phase,
            0.72,
            prefersReducedMotion,
          );
          a.activity = actualSpeed > 0.08 ? (a.kind === 'soldier' ? 'patrol' : 'walk') : pose.activityMode;
          a.isResting = actualSpeed <= 0.08;
          // Subtle natural walk bob synchronized with citizen stride speed
          poseBobY =
            actualSpeed > 0.06
              ? Math.abs(Math.sin(elapsed * 7.2 + a.phase)) * 0.024
              : 0;
        }
      }

      a.yaw = dampAngle(a.yaw, targetYaw, 6.8, dt);

      const resolvedWorldX = villageOrigin[0] + a.x * WORLD_SCALE;
      const resolvedWorldZ = villageOrigin[1] + a.z * WORLD_SCALE;
      const resolvedGroundWorldY = getGroundY ? getGroundY(resolvedWorldX, resolvedWorldZ) : villageGroundY;
      const resolvedInWater = !isAerialRace && resolvedGroundWorldY <= waterLevel;
      const onPlateau = Math.hypot(a.x, a.z) <= VILLAGE_RADIUS - 0.12;
      const surfaceWorldY = onPlateau
        ? Math.max(villageGroundY, resolvedGroundWorldY)
        : resolvedGroundWorldY;
      const dryLocalY = (surfaceWorldY - villageGroundY) / WORLD_SCALE;

      const roleSpec = resolveAgentRoleSpec(a);
      const roleBobOffset = prefersReducedMotion
        ? 0
        : computeRoleBobOffset(
            state.clock.elapsedTime,
            roleSpec.strideFrequency,
            roleSpec.hoverOffsetY,
            a.phase,
          );
      const bob = prefersReducedMotion
        ? 0
        : roleBobOffset + (isAerialRace ? 0 : poseBobY * 0.35);
      const localY = isAerialRace
        ? (computeWingedHoverAltitude(
            surfaceWorldY,
            waterLevel,
            Math.max(1.8, roleSpec.hoverOffsetY * WORLD_SCALE + 1.4),
            prefersReducedMotion ? 0 : Math.sin(elapsed * 2.8 + a.phase) * 0.45,
          ) -
            villageGroundY) /
          WORLD_SCALE
        : resolvedInWater
          ? (waterLevel - villageGroundY) / WORLD_SCALE + 0.08
          : dryLocalY + bob;

      grp.position.set(a.x, localY, a.z);
      _citizenEuler.set(0, a.yaw, 0);
      _citizenTargetQuat.setFromEuler(_citizenEuler);
      grp.quaternion.slerp(_citizenTargetQuat, Math.min(1, dt * 8.5));

      const isChildAgent = a.role === 'child_student';
      const isSoldierAgent = a.kind === 'soldier';
      const persistedLvl = citizenLevels?.[a.id] ?? a.level ?? 1;
      if (a.level !== persistedLvl) a.level = persistedLvl;
      const levelScaleBonus = 1 + Math.min(0.28, (persistedLvl - 1) * 0.032);
      const unitScale = (isChildAgent ? 0.94 : isSoldierAgent ? 1.2 : 1.12) * levelScaleBonus;
      const bodyMesh = raceBodyMeshRef.current;
      const headMesh = raceHeadMeshRef.current;
      const toolMesh = raceToolMeshRef.current;
      const crestMesh = raceCrestMeshRef.current;
      const backMesh = raceBackMeshRef.current;
      if (bodyMesh && headMesh && toolMesh && i < RACE_SILHOUETTE_INSTANCE_CAP) {
        const bx = roleSpec.bodyScale[0] * unitScale;
        const by = roleSpec.bodyScale[1] * unitScale;
        const bz = roleSpec.bodyScale[2] * unitScale;
        const hx = roleSpec.headScale[0] * unitScale;
        const hy = roleSpec.headScale[1] * unitScale;
        const hz = roleSpec.headScale[2] * unitScale;

        _raceTmpObj.position.set(a.x, localY, a.z);
        _raceTmpObj.rotation.set(0, a.yaw, 0);
        _raceTmpObj.scale.set(bx, by, bz);
        _raceTmpObj.updateMatrix();
        bodyMesh.setMatrixAt(i, _raceTmpObj.matrix);
        const tunicHex = isSoldierAgent
          ? i % 2 === 0
            ? '#b91c1c'
            : '#991b1b'
          : a.color || roleSpec.primaryTunicHex;
        _raceTmpColor.set(tunicHex);
        bodyMesh.setColorAt(i, _raceTmpColor);

        const headY = localY + 0.5 * by + 0.04 * hy;
        _raceTmpObj.position.set(a.x, headY, a.z);
        _raceTmpObj.rotation.set(0, a.yaw, 0);
        _raceTmpObj.scale.set(hx, hy, hz);
        _raceTmpObj.updateMatrix();
        headMesh.setMatrixAt(i, _raceTmpObj.matrix);
        _raceTmpColor.set(isSoldierAgent ? '#cbd5e1' : raceDailyLife.skinToneHex);
        headMesh.setColorAt(i, _raceTmpColor);

        const sinY = Math.sin(a.yaw);
        const cosY = Math.cos(a.yaw);
        const flankOffset = 0.17 * bx;
        _raceTmpObj.position.set(
          a.x + cosY * flankOffset,
          localY + 0.31 * by,
          a.z - sinY * flankOffset,
        );
        _raceTmpObj.rotation.set(0.14 * Math.sin(elapsed * 4.2 + i), a.yaw, 0.22);
        _raceTmpObj.scale.set(unitScale, unitScale, unitScale);
        _raceTmpObj.updateMatrix();
        toolMesh.setMatrixAt(i, _raceTmpObj.matrix);
        _raceTmpColor.set(
          persistedLvl >= 3 ? '#fbbf24' : isSoldierAgent ? '#e2e8f0' : roleSpec.toolColorHex,
        );
        toolMesh.setColorAt(i, _raceTmpColor);

        if (crestMesh) {
          const isHalo = raceDailyLife.headCrest === 'tall_ears_halo';
          const isOrb = raceDailyLife.headCrest === 'floating_orb';
          _raceTmpObj.position.set(
            a.x,
            headY +
              (isOrb ? 0.19 : 0.11) * hy +
              (isOrb ? Math.sin(elapsed * 3.1 + i) * 0.025 : 0),
            a.z,
          );
          _raceTmpObj.rotation.set(isHalo ? Math.PI / 2 : 0, a.yaw + (isOrb ? elapsed * 1.4 : 0), 0);
          _raceTmpObj.scale.setScalar(unitScale * (persistedLvl >= 2 ? 1.15 : 1.0));
          _raceTmpObj.updateMatrix();
          crestMesh.setMatrixAt(i, _raceTmpObj.matrix);
          _raceTmpColor.set(persistedLvl >= 2 ? '#fbbf24' : raceDailyLife.robeAccentHex);
          crestMesh.setColorAt(i, _raceTmpColor);
        }

        if (backMesh) {
          const backDist = 0.14 * bz;
          const isWings = raceDailyLife.backAppendage === 'wings';
          const isTail = raceDailyLife.backAppendage === 'tail';
          const wingFlap = isWings ? Math.sin(elapsed * 7.2 + i) * 0.28 : 0;
          _raceTmpObj.position.set(
            a.x - sinY * backDist,
            localY + (isTail ? 0.14 : 0.32) * by,
            a.z - cosY * backDist,
          );
          _raceTmpObj.rotation.set(isTail ? -0.95 : 0.22 + wingFlap, a.yaw, wingFlap * 0.5);
          _raceTmpObj.scale.setScalar(unitScale);
          _raceTmpObj.updateMatrix();
          backMesh.setMatrixAt(i, _raceTmpObj.matrix);
          _raceTmpColor.set(
            isSoldierAgent ? '#d97706' : roleSpec.accentArmorHex || raceDailyLife.robeAccentHex,
          );
          backMesh.setColorAt(i, _raceTmpColor);
        }
      }

      const rippleMesh = waterRippleRefs.current[a.id];
      const rippleMat = waterRippleMatRefs.current[a.id];
      if (rippleMesh && rippleMat) {
        if (resolvedInWater) {
          const wavePhase = prefersReducedMotion ? 0.35 : (elapsed * 0.78 + a.phase * 0.3) % 1;
          const waveScale = 0.75 + wavePhase * 2.1;
          rippleMesh.visible = true;
          rippleMesh.position.y = (waterLevel + 0.22 - villageGroundY) / WORLD_SCALE - localY;
          rippleMesh.scale.set(waveScale, waveScale, 1);
          rippleMat.opacity = (1 - wavePhase) * (1 - wavePhase) * 0.85;
        } else if (rippleMesh.visible) {
          rippleMesh.visible = false;
        }
      }
    }

    const activeInstCount = Math.min(agents.length, RACE_SILHOUETTE_INSTANCE_CAP);
    const bodyMesh = raceBodyMeshRef.current;
    const headMesh = raceHeadMeshRef.current;
    const toolMesh = raceToolMeshRef.current;
    if (bodyMesh && headMesh && toolMesh) {
      if (bodyMesh.count !== activeInstCount) bodyMesh.count = activeInstCount;
      if (headMesh.count !== activeInstCount) headMesh.count = activeInstCount;
      if (toolMesh.count !== activeInstCount) toolMesh.count = activeInstCount;
      bodyMesh.instanceMatrix.needsUpdate = true;
      headMesh.instanceMatrix.needsUpdate = true;
      toolMesh.instanceMatrix.needsUpdate = true;
      if (bodyMesh.instanceColor) bodyMesh.instanceColor.needsUpdate = true;
      if (headMesh.instanceColor) headMesh.instanceColor.needsUpdate = true;
      if (toolMesh.instanceColor) toolMesh.instanceColor.needsUpdate = true;
    }
    const crestMesh = raceCrestMeshRef.current;
    const backMesh = raceBackMeshRef.current;
    if (crestMesh) {
      if (crestMesh.count !== activeInstCount) crestMesh.count = activeInstCount;
      crestMesh.instanceMatrix.needsUpdate = true;
      if (crestMesh.instanceColor) crestMesh.instanceColor.needsUpdate = true;
    }
    if (backMesh) {
      if (backMesh.count !== activeInstCount) backMesh.count = activeInstCount;
      backMesh.instanceMatrix.needsUpdate = true;
      if (backMesh.instanceColor) backMesh.instanceColor.needsUpdate = true;
    }
  });

  if (agents.length === 0) return null;

  const villagerSkinColors = ['#f3cfb3', '#e8be9e', '#f5d0b5', '#ecc5a8'];

  return (
    <group ref={citizensRootRef} userData={{ schemaVersion: 2 }}>
      <instancedMesh
        ref={raceBodyMeshRef}
        args={[
          raceSilhouetteResources.bodyGeo,
          raceSilhouetteResources.bodyMat,
          RACE_SILHOUETTE_INSTANCE_CAP,
        ]}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={raceHeadMeshRef}
        args={[
          raceSilhouetteResources.headGeo,
          raceSilhouetteResources.headMat,
          RACE_SILHOUETTE_INSTANCE_CAP,
        ]}
        frustumCulled={false}
        castShadow
      />
      <instancedMesh
        ref={raceToolMeshRef}
        args={[
          raceSilhouetteResources.toolGeo,
          raceSilhouetteResources.toolMat,
          RACE_SILHOUETTE_INSTANCE_CAP,
        ]}
        frustumCulled={false}
        castShadow
      />
      <instancedMesh
        ref={raceCrestMeshRef}
        args={[
          raceSilhouetteResources.crestGeo,
          raceSilhouetteResources.crestMat,
          RACE_SILHOUETTE_INSTANCE_CAP,
        ]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={raceBackMeshRef}
        args={[
          raceSilhouetteResources.backGeo,
          raceSilhouetteResources.backMat,
          RACE_SILHOUETTE_INSTANCE_CAP,
        ]}
        frustumCulled={false}
      />
      {agents.map((agent) => {
        const isSelected = selectedCitizenId === agent.id;
        const isHovered = hoveredId === agent.id;
        const isSoldier = agent.kind === 'soldier';
        const isChild = agent.role === 'child_student';
        const roleSpec = resolveAgentRoleSpec(agent);
        const tunicHex = roleSpec.primaryTunicHex;
        const cloakHex = roleSpec.accentArmorHex;
        const toolHex = roleSpec.toolColorHex;
        const skinHex = villagerSkinColors[agent.index % villagerSkinColors.length];

        return (
          <group
            key={agent.id}
            ref={(el) => {
              groupRefs.current[agent.id] = el;
            }}
            position={[agent.x, 0, agent.z]}
            onClick={(e) => {
              e.stopPropagation();
              onSelectCitizen({
                id: agent.id,
                kind: agent.kind,
                name: agent.name,
                roleLabel: agent.roleLabel,
                level: agent.level,
                status: formatAgentStatus(agent),
              });
            }}
            onPointerOver={(e) => {
              e.stopPropagation();
              setHoveredId(agent.id);
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={() => {
              setHoveredId((prev) => (prev === agent.id ? null : prev));
              document.body.style.cursor = 'auto';
            }}
          >
            {/* Invisible generous hit cylinder for smooth clicking on mobile & desktop */}
            <mesh position={[0, 0.36, 0]}>
              <cylinderGeometry args={[0.28, 0.28, 0.72, 10]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>

            {/* Soft dark ground shadow disc beneath each instanced villager for crisp ground contact */}
            <mesh position={[0, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[isSoldier ? 0.18 : isChild ? 0.13 : 0.155, 12]} />
              <meshBasicMaterial
                color="#090d16"
                transparent
                opacity={0.42}
                depthWrite={false}
              />
            </mesh>

            {/* Body, head, and role accent are rendered exclusively in the single InstancedMesh batch above */}

            {/* Expanding glowing blue water ripple when character wades into water */}
            <mesh
              ref={(el) => {
                waterRippleRefs.current[agent.id] = el;
              }}
              position={[0, 0.08, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
              visible={false}
              renderOrder={4}
            >
              <ringGeometry args={[0.15, 0.21, 20]} />
              <meshBasicMaterial
                ref={(el) => {
                  waterRippleMatRefs.current[agent.id] = el;
                }}
                color="#38bdf8"
                transparent
                opacity={0}
                depthWrite={false}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
              />
            </mesh>

            {/* Selection / Hover ground aura ring (only when hovered or selected) */}
            {(isSelected || isHovered) && (
              <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.17, 0.23, 20]} />
                <meshBasicMaterial
                  color={isSelected ? '#fde047' : '#38bdf8'}
                  transparent
                  opacity={0.92}
                  depthWrite={false}
                />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
};

interface CentralSquareMoodParticles3DProps {
  moodVisual: CitizenMoodVisualDirective;
  prefersReducedMotion: boolean;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  villageOrigin: [number, number];
  graphicsQuality?: GraphicsQuality;
  mainHouseLevel?: number;
}

const CentralSquareMoodParticles3D: React.FC<CentralSquareMoodParticles3DProps> = ({
  moodVisual,
  prefersReducedMotion,
  focusTargetRef,
  villageOrigin,
  graphicsQuality = 'high',
  mainHouseLevel = 1,
}) => {
  const lanternMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const smokeMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const resources = useMemo(() => {
    const lanternGeometry = new THREE.SphereGeometry(0.16, 10, 8);
    const lanternMaterial = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const smokeGeometry = new THREE.DodecahedronGeometry(0.28, 0);
    const smokeMaterial = new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.96,
      metalness: 0.0,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    return { lanternGeometry, lanternMaterial, smokeGeometry, smokeMaterial };
  }, []);

  useEffect(() => {
    return () => {
      resources.lanternGeometry.dispose();
      resources.lanternMaterial.dispose();
      resources.smokeGeometry.dispose();
      resources.smokeMaterial.dispose();
    };
  }, [resources]);

  useEffect(() => {
    const lanternMesh = lanternMeshRef.current;
    const smokeMesh = smokeMeshRef.current;
    resources.smokeMaterial.color.set(moodVisual.smokeColorHex);

    const isCelebration = false;
    const isProtest = moodVisual.state === 'protest_unrest' && mainHouseLevel >= 2;
    const lanternActive = 0;
    const smokeActive = isProtest
      ? Math.min(MOOD_PARTICLE_CAPACITY, Math.max(0, Math.floor(moodVisual.smokePuffCount)))
      : 0;

    if (lanternMesh) {
      lanternMesh.visible = lanternActive > 0;
      lanternMesh.count = lanternActive;
      for (let i = 0; i < MOOD_PARTICLE_CAPACITY; i += 1) {
        if (i < lanternActive) {
          _moodColorTmp.set(
            i % 3 === 0
              ? moodVisual.lanternColorHex
              : MOOD_LANTERN_PALETTE[i % MOOD_LANTERN_PALETTE.length],
          );
          lanternMesh.setColorAt(i, _moodColorTmp);
          computeMoodParticleOffset(i, 0, 'celebration', _moodOffset);
          _moodTmpObj.position.set(_moodOffset[0], _moodOffset[1], _moodOffset[2]);
          _moodTmpObj.rotation.set(0, i * 0.7, 0);
          _moodTmpObj.scale.set(0.85, 1.25, 0.85);
        } else {
          _moodTmpObj.position.set(0, -100, 0);
          _moodTmpObj.rotation.set(0, 0, 0);
          _moodTmpObj.scale.set(0, 0, 0);
        }
        _moodTmpObj.updateMatrix();
        lanternMesh.setMatrixAt(i, _moodTmpObj.matrix);
      }
      lanternMesh.instanceMatrix.needsUpdate = true;
      if (lanternMesh.instanceColor) {
        lanternMesh.instanceColor.needsUpdate = true;
      }
    }

    if (smokeMesh) {
      smokeMesh.visible = smokeActive > 0;
      smokeMesh.count = smokeActive;
      for (let i = 0; i < MOOD_PARTICLE_CAPACITY; i += 1) {
        if (i < smokeActive) {
          computeMoodParticleOffset(i, 0, 'protest_unrest', _moodOffset);
          const h01 = Math.max(0, Math.min(1, (_moodOffset[1] - 0.6) / 7.8));
          const s = (0.55 + h01 * 1.15) * (1 - h01 * h01 * 0.65);
          _moodTmpObj.position.set(_moodOffset[0], _moodOffset[1], _moodOffset[2]);
          _moodTmpObj.rotation.set(i * 0.9, i * 0.6, 0);
          _moodTmpObj.scale.set(s, s * 0.85, s);
        } else {
          _moodTmpObj.position.set(0, -100, 0);
          _moodTmpObj.rotation.set(0, 0, 0);
          _moodTmpObj.scale.set(0, 0, 0);
        }
        _moodTmpObj.updateMatrix();
        smokeMesh.setMatrixAt(i, _moodTmpObj.matrix);
      }
      smokeMesh.instanceMatrix.needsUpdate = true;
    }
  }, [moodVisual, resources, mainHouseLevel]);

  useFrame((state) => {
    const lanternMesh = lanternMeshRef.current;
    const smokeMesh = smokeMeshRef.current;
    const isCelebration = false;
    const isProtest = moodVisual.state === 'protest_unrest' && mainHouseLevel >= 2;

    if (!isCelebration && !isProtest) {
      if (lanternMesh && lanternMesh.visible) {
        lanternMesh.visible = false;
        lanternMesh.count = 0;
      }
      if (smokeMesh && smokeMesh.visible) {
        smokeMesh.visible = false;
        smokeMesh.count = 0;
      }
      return;
    }

    if (focusTargetRef) {
      const fdx = villageOrigin[0] - focusTargetRef.current.x;
      const fdz = villageOrigin[1] - focusTargetRef.current.z;
      const maxDistSq = graphicsQuality !== 'high' ? 420 * 420 : 620 * 620;
      const inRange = fdx * fdx + fdz * fdz <= maxDistSq;
      if (!inRange) {
        if (lanternMesh && lanternMesh.visible) lanternMesh.visible = false;
        if (smokeMesh && smokeMesh.visible) smokeMesh.visible = false;
        return;
      }
    }

    if (prefersReducedMotion) return;

    const t = state.clock.elapsedTime;

    if (isCelebration) {
      if (smokeMesh && smokeMesh.visible) {
        smokeMesh.visible = false;
        smokeMesh.count = 0;
      }
      if (!lanternMesh) return;
      const activeCount = Math.min(
        10,
        MOOD_PARTICLE_CAPACITY,
        Math.max(0, Math.floor(moodVisual.lanternCount)),
      );
      if (activeCount <= 0) {
        if (lanternMesh.visible) {
          lanternMesh.visible = false;
          lanternMesh.count = 0;
        }
        return;
      }
      if (!lanternMesh.visible) lanternMesh.visible = true;
      if (lanternMesh.count !== activeCount) lanternMesh.count = activeCount;

      for (let i = 0; i < activeCount; i += 1) {
        computeMoodParticleOffset(i, t, 'celebration', _moodOffset);
        const pulse = 0.88 + 0.16 * Math.sin(t * 2.6 + i * 1.13);
        _moodTmpObj.position.set(_moodOffset[0], _moodOffset[1], _moodOffset[2]);
        _moodTmpObj.rotation.set(0, t * 0.35 + i * 0.7, Math.sin(t * 1.4 + i) * 0.08);
        _moodTmpObj.scale.set(0.85 * pulse, 1.25 * pulse, 0.85 * pulse);
        _moodTmpObj.updateMatrix();
        lanternMesh.setMatrixAt(i, _moodTmpObj.matrix);
      }
      lanternMesh.instanceMatrix.needsUpdate = true;
      return;
    }

    if (isProtest) {
      if (lanternMesh && lanternMesh.visible) {
        lanternMesh.visible = false;
        lanternMesh.count = 0;
      }
      if (!smokeMesh) return;
      const activeCount = Math.min(
        MOOD_PARTICLE_CAPACITY,
        Math.max(0, Math.floor(moodVisual.smokePuffCount)),
      );
      if (activeCount <= 0) {
        if (smokeMesh.visible) {
          smokeMesh.visible = false;
          smokeMesh.count = 0;
        }
        return;
      }
      if (!smokeMesh.visible) smokeMesh.visible = true;
      if (smokeMesh.count !== activeCount) smokeMesh.count = activeCount;

      for (let i = 0; i < activeCount; i += 1) {
        computeMoodParticleOffset(i, t, 'protest_unrest', _moodOffset);
        const h01 = Math.max(0, Math.min(1, (_moodOffset[1] - 0.6) / 7.8));
        const puffScale = (0.55 + h01 * 1.15) * (1 - h01 * h01 * 0.65);
        _moodTmpObj.position.set(_moodOffset[0], _moodOffset[1], _moodOffset[2]);
        _moodTmpObj.rotation.set(t * 0.25 + i * 0.9, t * 0.32 + i * 0.6, 0);
        _moodTmpObj.scale.set(puffScale, puffScale * 0.85, puffScale);
        _moodTmpObj.updateMatrix();
        smokeMesh.setMatrixAt(i, _moodTmpObj.matrix);
      }
      smokeMesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="central_square_mood_particles">
      <instancedMesh
        ref={lanternMeshRef}
        args={[resources.lanternGeometry, resources.lanternMaterial, MOOD_PARTICLE_CAPACITY]}
        frustumCulled={false}
        visible={false}
        renderOrder={6}
      />
      <instancedMesh
        ref={smokeMeshRef}
        args={[resources.smokeGeometry, resources.smokeMaterial, MOOD_PARTICLE_CAPACITY]}
        frustumCulled={false}
        visible={false}
        renderOrder={5}
      />
    </group>
  );
};

interface CitySecurityVisuals3DProps {
  securityVisual: CitySecurityVisualDirective;
  prefersReducedMotion: boolean;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  villageOrigin: [number, number];
  villageGroundY: number;
  getGroundY?: (x: number, z: number) => number;
  graphicsQuality?: GraphicsQuality;
  mainHouseLevel?: number;
}

const CitySecurityVisuals3D: React.FC<CitySecurityVisuals3DProps> = ({
  securityVisual,
  prefersReducedMotion,
  focusTargetRef,
  villageOrigin,
  villageGroundY,
  getGroundY,
  graphicsQuality = 'high',
  mainHouseLevel = 1,
}) => {
  const guardBodyMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const guardShieldMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const guardTorchMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const towerBodyMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const towerRoofMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const towerBeaconMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const gangClusterMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const resources = useMemo(() => {
    const rawParts: THREE.BufferGeometry[] = [];
    const pushPart = (raw: THREE.BufferGeometry) => {
      const g = raw.index ? raw.toNonIndexed() : raw.clone();
      if (!g.attributes.normal) g.computeVertexNormals();
      if (g.attributes.uv) g.deleteAttribute('uv');
      raw.dispose();
      rawParts.push(g);
    };
    const legL = new THREE.BoxGeometry(0.08, 0.24, 0.09);
    legL.translate(-0.06, 0.12, 0);
    pushPart(legL);
    const legR = new THREE.BoxGeometry(0.08, 0.24, 0.09);
    legR.translate(0.06, 0.12, 0);
    pushPart(legR);
    const torso = new THREE.CylinderGeometry(0.13, 0.11, 0.3, 7);
    torso.translate(0, 0.39, 0);
    pushPart(torso);
    const shoulders = new THREE.BoxGeometry(0.32, 0.09, 0.16);
    shoulders.translate(0, 0.5, 0);
    pushPart(shoulders);
    const head = new THREE.SphereGeometry(0.088, 8, 6);
    head.translate(0, 0.62, 0);
    pushPart(head);
    const helmet = new THREE.ConeGeometry(0.105, 0.14, 7);
    helmet.translate(0, 0.72, 0);
    pushPart(helmet);
    const mergedGuard = mergeGeometries(rawParts, false);
    for (let i = 0; i < rawParts.length; i += 1) rawParts[i].dispose();
    const guardBodyGeo =
      mergedGuard ??
      (() => {
        const fb = new THREE.CylinderGeometry(0.11, 0.14, 0.44, 7);
        fb.translate(0, 0.22, 0);
        return fb;
      })();
    guardBodyGeo.computeVertexNormals();
    const guardBodyMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.52,
      metalness: 0.48,
    });

    const guardShieldGeo = new THREE.BoxGeometry(0.05, 0.24, 0.22);
    const guardShieldMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      roughness: 0.34,
      metalness: 0.62,
    });

    const guardTorchGeo = new THREE.ConeGeometry(0.06, 0.15, 6);
    const guardTorchMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      toneMapped: false,
    });

    const towerBodyGeo = new THREE.CylinderGeometry(0.28, 0.36, 1.35, 6);
    towerBodyGeo.translate(0, 0.675, 0);
    const towerBodyMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.86,
      metalness: 0.1,
    });

    const towerRoofGeo = new THREE.ConeGeometry(0.46, 0.48, 6);
    const towerRoofMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      roughness: 0.54,
      metalness: 0.28,
    });

    const towerBeaconGeo = new THREE.SphereGeometry(0.11, 8, 6);
    const towerBeaconMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      toneMapped: false,
    });

    const gangShadowGeo = new THREE.CylinderGeometry(0.075, 0.155, 0.42, 6);
    gangShadowGeo.translate(0, 0.21, 0);
    const gangShadowMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.94,
      metalness: 0.04,
      transparent: true,
      opacity: 0.9,
    });

    return {
      guardBodyGeo,
      guardBodyMat,
      guardShieldGeo,
      guardShieldMat,
      guardTorchGeo,
      guardTorchMat,
      towerBodyGeo,
      towerBodyMat,
      towerRoofGeo,
      towerRoofMat,
      towerBeaconGeo,
      towerBeaconMat,
      gangShadowGeo,
      gangShadowMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      resources.guardBodyGeo.dispose();
      resources.guardBodyMat.dispose();
      resources.guardShieldGeo.dispose();
      resources.guardShieldMat.dispose();
      resources.guardTorchGeo.dispose();
      resources.guardTorchMat.dispose();
      resources.towerBodyGeo.dispose();
      resources.towerBodyMat.dispose();
      resources.towerRoofGeo.dispose();
      resources.towerRoofMat.dispose();
      resources.towerBeaconGeo.dispose();
      resources.towerBeaconMat.dispose();
      resources.gangShadowGeo.dispose();
      resources.gangShadowMat.dispose();
    };
  }, [resources]);

  const sampleLocalGroundY = useCallback(
    (lx: number, lz: number): number => {
      const worldX = villageOrigin[0] + lx * WORLD_SCALE;
      const worldZ = villageOrigin[1] + lz * WORLD_SCALE;
      const rawWorldY = getGroundY ? getGroundY(worldX, worldZ) : villageGroundY;
      const onPlateau = Math.hypot(lx, lz) <= VILLAGE_RADIUS - 0.12;
      const surfaceWorldY = onPlateau ? Math.max(villageGroundY, rawWorldY) : rawWorldY;
      return (surfaceWorldY - villageGroundY) / WORLD_SCALE;
    },
    [getGroundY, villageGroundY, villageOrigin],
  );

  useEffect(() => {
    resources.guardShieldMat.color.set(securityVisual.shieldColorHex);
    resources.towerRoofMat.color.set(securityVisual.shieldColorHex);
    resources.guardTorchMat.color.set(securityVisual.torchFlameHex);
    resources.towerBeaconMat.color.set(securityVisual.torchFlameHex);
    resources.gangShadowMat.color.set(securityVisual.gangShadowHex);

    const isLv1CleanStart = mainHouseLevel < 2;
    const guardCount = isLv1CleanStart
      ? 0
      : Math.min(
          SEC_MAX_GUARDS,
          Math.max(0, Math.floor(securityVisual.guardPatrolCount)),
        );
    const towerCount = isLv1CleanStart
      ? 0
      : Math.min(
          SEC_MAX_WATCHTOWERS,
          Math.max(0, Math.floor(securityVisual.watchtowerCount)),
        );
    const gangClusterCount = isLv1CleanStart
      ? 0
      : Math.min(
          SEC_MAX_GANG_CLUSTERS,
          Math.max(0, Math.floor(securityVisual.gangClusterCount)),
        );
    const activeGangFigures = gangClusterCount * SEC_GANG_FIGURES_PER_CLUSTER;

    const patrolRadius = VILLAGE_RADIUS - 0.55;
    const guardBodyMesh = guardBodyMeshRef.current;
    const guardShieldMesh = guardShieldMeshRef.current;
    const guardTorchMesh = guardTorchMeshRef.current;

    if (guardBodyMesh && guardShieldMesh && guardTorchMesh) {
      const visibleGuards = guardCount > 0;
      guardBodyMesh.visible = visibleGuards;
      guardShieldMesh.visible = visibleGuards;
      guardTorchMesh.visible = visibleGuards;
      guardBodyMesh.count = guardCount;
      guardShieldMesh.count = guardCount;
      guardTorchMesh.count = guardCount;

      for (let i = 0; i < SEC_MAX_GUARDS; i += 1) {
        if (i < guardCount) {
          const yaw = computeGuardPatrolTransform(
            i,
            guardCount,
            0,
            patrolRadius,
            securityVisual.patrolSpeed,
            _secPos,
          );
          const groundY = sampleLocalGroundY(_secPos[0], _secPos[2]);
          const baseY = groundY + _secPos[1];
          const sinY = Math.sin(yaw);
          const cosY = Math.cos(yaw);

          _secTmpObj.position.set(_secPos[0], baseY, _secPos[2]);
          _secTmpObj.rotation.set(0, yaw, 0);
          _secTmpObj.scale.set(1, 1, 1);
          _secTmpObj.updateMatrix();
          guardBodyMesh.setMatrixAt(i, _secTmpObj.matrix);

          _secTmpObj.position.set(
            _secPos[0] + (-0.15 * cosY + 0.06 * sinY),
            baseY + 0.26,
            _secPos[2] + (0.15 * sinY + 0.06 * cosY),
          );
          _secTmpObj.rotation.set(0, yaw, 0);
          _secTmpObj.scale.set(1, 1, 1);
          _secTmpObj.updateMatrix();
          guardShieldMesh.setMatrixAt(i, _secTmpObj.matrix);

          _secTmpObj.position.set(
            _secPos[0] + (0.15 * cosY + 0.12 * sinY),
            baseY + 0.44,
            _secPos[2] + (-0.15 * sinY + 0.12 * cosY),
          );
          _secTmpObj.rotation.set(0, yaw, 0);
          _secTmpObj.scale.set(1, 1.3, 1);
          _secTmpObj.updateMatrix();
          guardTorchMesh.setMatrixAt(i, _secTmpObj.matrix);
        } else {
          _secTmpObj.position.set(0, -100, 0);
          _secTmpObj.rotation.set(0, 0, 0);
          _secTmpObj.scale.set(0, 0, 0);
          _secTmpObj.updateMatrix();
          guardBodyMesh.setMatrixAt(i, _secTmpObj.matrix);
          guardShieldMesh.setMatrixAt(i, _secTmpObj.matrix);
          guardTorchMesh.setMatrixAt(i, _secTmpObj.matrix);
        }
      }
      guardBodyMesh.instanceMatrix.needsUpdate = true;
      guardShieldMesh.instanceMatrix.needsUpdate = true;
      guardTorchMesh.instanceMatrix.needsUpdate = true;
    }

    const towerBodyMesh = towerBodyMeshRef.current;
    const towerRoofMesh = towerRoofMeshRef.current;
    const towerBeaconMesh = towerBeaconMeshRef.current;
    const towerRadius = VILLAGE_RADIUS + 0.35;

    if (towerBodyMesh && towerRoofMesh && towerBeaconMesh) {
      const visibleTowers = towerCount > 0;
      towerBodyMesh.visible = visibleTowers;
      towerRoofMesh.visible = visibleTowers;
      towerBeaconMesh.visible = visibleTowers;
      towerBodyMesh.count = towerCount;
      towerRoofMesh.count = towerCount;
      towerBeaconMesh.count = towerCount;

      for (let i = 0; i < SEC_MAX_WATCHTOWERS; i += 1) {
        if (i < towerCount) {
          const angle = (i / towerCount) * SEC_TWO_PI + Math.PI * 0.25;
          const tx = Math.cos(angle) * towerRadius;
          const tz = Math.sin(angle) * towerRadius;
          const groundY = sampleLocalGroundY(tx, tz);

          _secTmpObj.position.set(tx, groundY, tz);
          _secTmpObj.rotation.set(0, -angle, 0);
          _secTmpObj.scale.set(1, 1, 1);
          _secTmpObj.updateMatrix();
          towerBodyMesh.setMatrixAt(i, _secTmpObj.matrix);

          _secTmpObj.position.set(tx, groundY + 1.56, tz);
          _secTmpObj.rotation.set(0, -angle, 0);
          _secTmpObj.scale.set(1, 1, 1);
          _secTmpObj.updateMatrix();
          towerRoofMesh.setMatrixAt(i, _secTmpObj.matrix);

          _secTmpObj.position.set(tx, groundY + 1.24, tz);
          _secTmpObj.rotation.set(0, 0, 0);
          _secTmpObj.scale.set(1, 1, 1);
          _secTmpObj.updateMatrix();
          towerBeaconMesh.setMatrixAt(i, _secTmpObj.matrix);
        } else {
          _secTmpObj.position.set(0, -100, 0);
          _secTmpObj.rotation.set(0, 0, 0);
          _secTmpObj.scale.set(0, 0, 0);
          _secTmpObj.updateMatrix();
          towerBodyMesh.setMatrixAt(i, _secTmpObj.matrix);
          towerRoofMesh.setMatrixAt(i, _secTmpObj.matrix);
          towerBeaconMesh.setMatrixAt(i, _secTmpObj.matrix);
        }
      }
      towerBodyMesh.instanceMatrix.needsUpdate = true;
      towerRoofMesh.instanceMatrix.needsUpdate = true;
      towerBeaconMesh.instanceMatrix.needsUpdate = true;
    }

    const gangMesh = gangClusterMeshRef.current;
    if (gangMesh) {
      const visibleGangs = activeGangFigures > 0;
      gangMesh.visible = visibleGangs;
      gangMesh.count = activeGangFigures;

      for (let i = 0; i < SEC_MAX_GANG_FIGURES; i += 1) {
        if (i < activeGangFigures) {
          const clusterIdx = Math.floor(i / SEC_GANG_FIGURES_PER_CLUSTER);
          const memberIdx = i % SEC_GANG_FIGURES_PER_CLUSTER;
          const clusterAngle = (clusterIdx / gangClusterCount) * SEC_TWO_PI + 0.62;
          const alleyRadius = VILLAGE_RADIUS + 1.15 + (clusterIdx % 2) * 0.65;
          const subAngle = clusterAngle + (memberIdx - 1) * 0.95;
          const subDist = 0.24 + memberIdx * 0.08;
          const gx = Math.cos(clusterAngle) * alleyRadius + Math.cos(subAngle) * subDist;
          const gz = Math.sin(clusterAngle) * alleyRadius + Math.sin(subAngle) * subDist;
          const groundY = sampleLocalGroundY(gx, gz);
          const figScale = 0.88 + (memberIdx % 2) * 0.16;

          _secTmpObj.position.set(gx, groundY, gz);
          _secTmpObj.rotation.set(0.08, clusterAngle + Math.PI, 0);
          _secTmpObj.scale.set(figScale, figScale, figScale);
          _secTmpObj.updateMatrix();
          gangMesh.setMatrixAt(i, _secTmpObj.matrix);
        } else {
          _secTmpObj.position.set(0, -100, 0);
          _secTmpObj.rotation.set(0, 0, 0);
          _secTmpObj.scale.set(0, 0, 0);
          _secTmpObj.updateMatrix();
          gangMesh.setMatrixAt(i, _secTmpObj.matrix);
        }
      }
      gangMesh.instanceMatrix.needsUpdate = true;
    }
  }, [securityVisual, resources, sampleLocalGroundY, mainHouseLevel]);

  useFrame((state) => {
    const guardBodyMesh = guardBodyMeshRef.current;
    const guardShieldMesh = guardShieldMeshRef.current;
    const guardTorchMesh = guardTorchMeshRef.current;
    const towerBeaconMesh = towerBeaconMeshRef.current;
    const gangMesh = gangClusterMeshRef.current;

    if (focusTargetRef) {
      const fdx = villageOrigin[0] - focusTargetRef.current.x;
      const fdz = villageOrigin[1] - focusTargetRef.current.z;
      const maxDistSq = graphicsQuality !== 'high' ? 420 * 420 : 620 * 620;
      if (fdx * fdx + fdz * fdz > maxDistSq) {
        return;
      }
    }

    if (prefersReducedMotion || mainHouseLevel < 2) return;

    const t = state.clock.elapsedTime;
    const guardCount = Math.min(
      SEC_MAX_GUARDS,
      Math.max(0, Math.floor(securityVisual.guardPatrolCount)),
    );

    if (guardCount > 0 && guardBodyMesh && guardShieldMesh && guardTorchMesh) {
      const patrolRadius = VILLAGE_RADIUS - 0.55;
      for (let i = 0; i < guardCount; i += 1) {
        const yaw = computeGuardPatrolTransform(
          i,
          guardCount,
          t,
          patrolRadius,
          securityVisual.patrolSpeed,
          _secPos,
        );
        const groundY = sampleLocalGroundY(_secPos[0], _secPos[2]);
        const baseY = groundY + _secPos[1];
        const sinY = Math.sin(yaw);
        const cosY = Math.cos(yaw);

        _secTmpObj.position.set(_secPos[0], baseY, _secPos[2]);
        _secTmpObj.rotation.set(0, yaw, 0);
        _secTmpObj.scale.set(1, 1, 1);
        _secTmpObj.updateMatrix();
        guardBodyMesh.setMatrixAt(i, _secTmpObj.matrix);

        _secTmpObj.position.set(
          _secPos[0] + (-0.15 * cosY + 0.06 * sinY),
          baseY + 0.26,
          _secPos[2] + (0.15 * sinY + 0.06 * cosY),
        );
        _secTmpObj.rotation.set(0, yaw, 0);
        _secTmpObj.scale.set(1, 1, 1);
        _secTmpObj.updateMatrix();
        guardShieldMesh.setMatrixAt(i, _secTmpObj.matrix);

        const flicker = 0.86 + 0.22 * Math.sin(t * 9.5 + i * 2.1);
        _secTmpObj.position.set(
          _secPos[0] + (0.15 * cosY + 0.12 * sinY),
          baseY + 0.44,
          _secPos[2] + (-0.15 * sinY + 0.12 * cosY),
        );
        _secTmpObj.rotation.set(0, yaw, 0);
        _secTmpObj.scale.set(flicker, flicker * 1.32, flicker);
        _secTmpObj.updateMatrix();
        guardTorchMesh.setMatrixAt(i, _secTmpObj.matrix);
      }
      guardBodyMesh.instanceMatrix.needsUpdate = true;
      guardShieldMesh.instanceMatrix.needsUpdate = true;
      guardTorchMesh.instanceMatrix.needsUpdate = true;
    }

    const towerCount =
      mainHouseLevel < 2
        ? 0
        : Math.min(
            SEC_MAX_WATCHTOWERS,
            Math.max(0, Math.floor(securityVisual.watchtowerCount)),
          );
    if (towerCount > 0 && towerBeaconMesh) {
      const towerRadius = VILLAGE_RADIUS + 0.35;
      for (let i = 0; i < towerCount; i += 1) {
        const angle = (i / towerCount) * SEC_TWO_PI + Math.PI * 0.25;
        const tx = Math.cos(angle) * towerRadius;
        const tz = Math.sin(angle) * towerRadius;
        const groundY = sampleLocalGroundY(tx, tz);
        const beaconPulse = 0.9 + 0.18 * Math.sin(t * 5.2 + i * 1.7);

        _secTmpObj.position.set(tx, groundY + 1.24, tz);
        _secTmpObj.rotation.set(0, 0, 0);
        _secTmpObj.scale.set(beaconPulse, beaconPulse * 1.15, beaconPulse);
        _secTmpObj.updateMatrix();
        towerBeaconMesh.setMatrixAt(i, _secTmpObj.matrix);
      }
      towerBeaconMesh.instanceMatrix.needsUpdate = true;
    }

    const gangClusterCount = Math.min(
      SEC_MAX_GANG_CLUSTERS,
      Math.max(0, Math.floor(securityVisual.gangClusterCount)),
    );
    if (gangClusterCount > 0 && gangMesh) {
      const activeGangFigures = gangClusterCount * SEC_GANG_FIGURES_PER_CLUSTER;
      for (let i = 0; i < activeGangFigures; i += 1) {
        const clusterIdx = Math.floor(i / SEC_GANG_FIGURES_PER_CLUSTER);
        const memberIdx = i % SEC_GANG_FIGURES_PER_CLUSTER;
        const clusterAngle = (clusterIdx / gangClusterCount) * SEC_TWO_PI + 0.62;
        const alleyRadius = VILLAGE_RADIUS + 1.15 + (clusterIdx % 2) * 0.65;
        const subAngle = clusterAngle + (memberIdx - 1) * 0.95;
        const subDist = 0.24 + memberIdx * 0.08;
        const sway = Math.sin(t * 2.1 + i * 1.37) * 0.05;
        const gx = Math.cos(clusterAngle) * alleyRadius + Math.cos(subAngle) * subDist + sway;
        const gz = Math.sin(clusterAngle) * alleyRadius + Math.sin(subAngle) * subDist - sway * 0.6;
        const groundY = sampleLocalGroundY(gx, gz);
        const figScale = 0.88 + (memberIdx % 2) * 0.16;

        _secTmpObj.position.set(gx, groundY, gz);
        _secTmpObj.rotation.set(0.08, clusterAngle + Math.PI + sway * 1.8, 0);
        _secTmpObj.scale.set(figScale, figScale * (0.97 + 0.05 * Math.sin(t * 3.1 + i)), figScale);
        _secTmpObj.updateMatrix();
        gangMesh.setMatrixAt(i, _secTmpObj.matrix);
      }
      gangMesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="city_security_visuals_3d" visible={mainHouseLevel >= 2}>
      <instancedMesh
        ref={guardBodyMeshRef}
        args={[resources.guardBodyGeo, resources.guardBodyMat, SEC_MAX_GUARDS]}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={guardShieldMeshRef}
        args={[resources.guardShieldGeo, resources.guardShieldMat, SEC_MAX_GUARDS]}
        frustumCulled={false}
        castShadow
      />
      <instancedMesh
        ref={guardTorchMeshRef}
        args={[resources.guardTorchGeo, resources.guardTorchMat, SEC_MAX_GUARDS]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={towerBodyMeshRef}
        args={[resources.towerBodyGeo, resources.towerBodyMat, SEC_MAX_WATCHTOWERS]}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={towerRoofMeshRef}
        args={[resources.towerRoofGeo, resources.towerRoofMat, SEC_MAX_WATCHTOWERS]}
        frustumCulled={false}
        castShadow
      />
      <instancedMesh
        ref={towerBeaconMeshRef}
        args={[resources.towerBeaconGeo, resources.towerBeaconMat, SEC_MAX_WATCHTOWERS]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={gangClusterMeshRef}
        args={[resources.gangShadowGeo, resources.gangShadowMat, SEC_MAX_GANG_FIGURES]}
        frustumCulled={false}
        visible={false}
      />
    </group>
  );
};

interface WorldDiplomacyCityVisualNode {
  cityId: string;
  cityIndex: number;
  x: number;
  y: number;
  z: number;
  isPlayerCapital: boolean;
  relation: DiplomaticRelationState;
  borderColorHex: string;
  caravanColorHex: string;
  caravanSpeed: number;
  borderPulseSpeed: number;
  roofColorHex: string;
  glowColorHex: string;
}

interface WorldDiplomacyCaravanRoute {
  start: readonly [number, number, number];
  end: readonly [number, number, number];
  arcHeight: number;
  speed: number;
  phaseOffset: number;
  caravanColorHex: string;
}

export interface WorldDiplomacyVisuals3DProps {
  cityPlacements?: ReadonlyArray<WorldCityPlacement>;
  playerVillagePos?: { x: number; y?: number; z: number };
  nativeCityStatuses?: Record<string, NativeCityRelationStatus>;
  diplomacySnapshot?: WorldDiplomacySnapshot;
  activeDecreeId?: CityPolicyDecreeId;
  dominantDaoHint?: string;
  getGroundY?: (x: number, z: number) => number;
  prefersReducedMotion?: boolean;
  visible?: boolean;
  hidePlayerCapitalTemple?: boolean;
}

export const WorldDiplomacyVisuals3D: React.FC<WorldDiplomacyVisuals3DProps> = ({
  cityPlacements = [],
  playerVillagePos = { x: PLAYER_VILLAGE_BASE_X, y: 0, z: PLAYER_VILLAGE_BASE_Z },
  nativeCityStatuses = {},
  diplomacySnapshot,
  activeDecreeId = 'balanced_tax',
  dominantDaoHint,
  getGroundY,
  prefersReducedMotion = false,
  visible = true,
  hidePlayerCapitalTemple = false,
}) => {
  const borderRingMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const caravanMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const templePlinthMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const templeRoofMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const templeGlowSpireMeshRef = useRef<THREE.InstancedMesh | null>(null);

  const resources = useMemo(() => {
    const borderRingGeo = new THREE.RingGeometry(44, 49.5, 36);
    borderRingGeo.rotateX(-Math.PI / 2);
    const borderRingMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const caravanGeo = new THREE.OctahedronGeometry(2.6, 0);
    caravanGeo.scale(0.85, 0.75, 1.55);
    const caravanMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#fbbf24',
      emissiveIntensity: 0.75,
      roughness: 0.24,
      metalness: 0.52,
    });

    const templePlinthGeo = new THREE.CylinderGeometry(3.2, 4.1, 2.6, 6);
    templePlinthGeo.translate(0, 1.3, 0);
    const templePlinthMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.85,
      metalness: 0.14,
      flatShading: true,
    });

    const templeRoofGeo = new THREE.ConeGeometry(4.6, 3.8, 6);
    templeRoofGeo.translate(0, 4.4, 0);
    const templeRoofMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.34,
      metalness: 0.45,
      flatShading: true,
    });

    const templeGlowSpireGeo = new THREE.OctahedronGeometry(1.45, 0);
    const templeGlowSpireMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    return {
      borderRingGeo,
      borderRingMat,
      caravanGeo,
      caravanMat,
      templePlinthGeo,
      templePlinthMat,
      templeRoofGeo,
      templeRoofMat,
      templeGlowSpireGeo,
      templeGlowSpireMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      resources.borderRingGeo.dispose();
      resources.borderRingMat.dispose();
      resources.caravanGeo.dispose();
      resources.caravanMat.dispose();
      resources.templePlinthGeo.dispose();
      resources.templePlinthMat.dispose();
      resources.templeRoofGeo.dispose();
      resources.templeRoofMat.dispose();
      resources.templeGlowSpireGeo.dispose();
      resources.templeGlowSpireMat.dispose();
    };
  }, [resources]);

  const { cityNodes, caravanRoutes } = useMemo(() => {
    const nodes: WorldDiplomacyCityVisualNode[] = [];
    const snapshotMap = new Map<string, DiplomaticRelationState>();
    if (diplomacySnapshot?.entries) {
      for (let i = 0; i < diplomacySnapshot.entries.length; i += 1) {
        const entry = diplomacySnapshot.entries[i];
        snapshotMap.set(entry.cityId, entry.stance);
      }
    }

    const resolveRelationForCity = (
      cityId: string,
      isPlayerCapital: boolean,
      idx: number,
    ): DiplomaticRelationState => {
      if (isPlayerCapital) return 'allied';
      const snapStance = snapshotMap.get(cityId);
      if (snapStance) return snapStance;
      const nativeStatus = nativeCityStatuses?.[cityId];
      if (nativeStatus === 'allied') return 'allied';
      if (nativeStatus === 'conquered') return 'trade_pact';
      if (activeDecreeId === 'free_trade') return idx % 2 === 0 ? 'trade_pact' : 'neutral';
      if (activeDecreeId === 'martial_law') return idx % 2 === 0 ? 'rivalry' : 'war';
      return idx === 0 ? 'trade_pact' : idx % 3 === 1 ? 'neutral' : 'rivalry';
    };

    const capX = Number.isFinite(playerVillagePos.x) ? playerVillagePos.x : PLAYER_VILLAGE_BASE_X;
    const capZ = Number.isFinite(playerVillagePos.z) ? playerVillagePos.z : PLAYER_VILLAGE_BASE_Z;
    const capY =
      typeof playerVillagePos.y === 'number' && Number.isFinite(playerVillagePos.y)
        ? playerVillagePos.y
        : getGroundY
          ? getGroundY(capX, capZ)
          : 0;

    const capBorder = resolveDiplomaticBorderDirective('allied');
    const capTemple = resolveCitySchoolTemple(0, dominantDaoHint);
    nodes.push({
      cityId: 'player_capital',
      cityIndex: 0,
      x: capX,
      y: capY,
      z: capZ,
      isPlayerCapital: true,
      relation: capBorder.relation,
      borderColorHex: capBorder.borderColorHex,
      caravanColorHex: capBorder.caravanColorHex,
      caravanSpeed: capBorder.caravanSpeed,
      borderPulseSpeed: capBorder.borderPulseSpeed,
      roofColorHex: capTemple.roofColorHex,
      glowColorHex: capTemple.glowColorHex,
    });

    for (let i = 0; i < cityPlacements.length && nodes.length < DIP_MAX_CITIES; i += 1) {
      const city = cityPlacements[i];
      if (!city || city.isPlayerCity) continue;
      const cityIdx = nodes.length;
      const rel = resolveRelationForCity(city.id, false, cityIdx);
      const borderDir = resolveDiplomaticBorderDirective(rel);
      const templeMarker = resolveCitySchoolTemple(
        cityIdx,
        dominantDaoHint || city.raceName || city.name,
      );
      const cx = Number.isFinite(city.x) ? city.x : 0;
      const cz = Number.isFinite(city.z) ? city.z : 0;
      const cy = Number.isFinite(city.y) ? city.y : getGroundY ? getGroundY(cx, cz) : 0;

      nodes.push({
        cityId: city.id,
        cityIndex: cityIdx,
        x: cx,
        y: cy,
        z: cz,
        isPlayerCapital: false,
        relation: borderDir.relation,
        borderColorHex: borderDir.borderColorHex,
        caravanColorHex: borderDir.caravanColorHex,
        caravanSpeed: borderDir.caravanSpeed,
        borderPulseSpeed: borderDir.borderPulseSpeed,
        roofColorHex: templeMarker.roofColorHex,
        glowColorHex: templeMarker.glowColorHex,
      });
    }

    const routes: WorldDiplomacyCaravanRoute[] = [];
    if (nodes.length >= 2) {
      const capitalNode = nodes[0];
      for (let i = 1; i < nodes.length && routes.length < DIP_MAX_CARAVANS; i += 1) {
        const peer = nodes[i];
        const dist = Math.hypot(peer.x - capitalNode.x, peer.z - capitalNode.z);
        const arcHeight = Math.max(16, Math.min(72, dist * 0.12));
        const startTuple: readonly [number, number, number] = [
          capitalNode.x,
          capitalNode.y + 3.2,
          capitalNode.z,
        ];
        const endTuple: readonly [number, number, number] = [
          peer.x,
          peer.y + 3.2,
          peer.z,
        ];

        routes.push({
          start: startTuple,
          end: endTuple,
          arcHeight,
          speed: peer.caravanSpeed,
          phaseOffset: (i * 0.27) % 1,
          caravanColorHex: peer.caravanColorHex,
        });

        if (
          (peer.relation === 'allied' || peer.relation === 'trade_pact') &&
          routes.length < DIP_MAX_CARAVANS
        ) {
          routes.push({
            start: endTuple,
            end: startTuple,
            arcHeight: arcHeight * 0.92,
            speed: peer.caravanSpeed * 0.94,
            phaseOffset: (i * 0.27 + 0.48) % 1,
            caravanColorHex: peer.caravanColorHex,
          });
        }
      }
    }

    return { cityNodes: nodes, caravanRoutes: routes };
  }, [
    activeDecreeId,
    cityPlacements,
    diplomacySnapshot,
    dominantDaoHint,
    getGroundY,
    nativeCityStatuses,
    playerVillagePos.x,
    playerVillagePos.y,
    playerVillagePos.z,
  ]);

  useEffect(() => {
    const ringMesh = borderRingMeshRef.current;
    const plinthMesh = templePlinthMeshRef.current;
    const roofMesh = templeRoofMeshRef.current;
    const glowMesh = templeGlowSpireMeshRef.current;
    const caravanMesh = caravanMeshRef.current;

    const activeCities = visible ? Math.min(DIP_MAX_CITIES, cityNodes.length) : 0;
    const activeCaravans =
      visible && !hidePlayerCapitalTemple
        ? Math.min(DIP_MAX_CARAVANS, caravanRoutes.length)
        : 0;

    if (ringMesh) {
      ringMesh.visible = activeCities > 0;
      ringMesh.count = activeCities;
      for (let i = 0; i < DIP_MAX_CITIES; i += 1) {
        if (i < activeCities && !(cityNodes[i].isPlayerCapital && hidePlayerCapitalTemple)) {
          const node = cityNodes[i];
          const baseScale = node.isPlayerCapital ? 1.28 : 1.0;
          _dipTmpObj.position.set(node.x, node.y + 0.45, node.z);
          _dipTmpObj.rotation.set(0, 0, 0);
          _dipTmpObj.scale.set(baseScale, 1, baseScale);
          _dipTmpObj.updateMatrix();
          ringMesh.setMatrixAt(i, _dipTmpObj.matrix);

          _dipTmpColor.set(node.borderColorHex);
          ringMesh.setColorAt(i, _dipTmpColor);
        } else {
          _dipTmpObj.position.set(0, -200, 0);
          _dipTmpObj.scale.set(0, 0, 0);
          _dipTmpObj.updateMatrix();
          ringMesh.setMatrixAt(i, _dipTmpObj.matrix);
        }
      }
      ringMesh.instanceMatrix.needsUpdate = true;
      if (ringMesh.instanceColor) ringMesh.instanceColor.needsUpdate = true;
    }

    if (plinthMesh && roofMesh && glowMesh) {
      const showTemples = activeCities > 0;
      plinthMesh.visible = showTemples;
      roofMesh.visible = showTemples;
      glowMesh.visible = showTemples;
      plinthMesh.count = activeCities;
      roofMesh.count = activeCities;
      glowMesh.count = activeCities;

      for (let i = 0; i < DIP_MAX_CITIES; i += 1) {
        if (i < activeCities && !(cityNodes[i].isPlayerCapital && hidePlayerCapitalTemple)) {
          const node = cityNodes[i];
          const templeAngle = (i * 1.35 + 0.42) % (Math.PI * 2);
          const templeOffsetR = node.isPlayerCapital ? 52 : 38;
          const tx = node.x + Math.cos(templeAngle) * templeOffsetR;
          const tz = node.z + Math.sin(templeAngle) * templeOffsetR;
          const ty = getGroundY ? Math.max(node.y - 2, getGroundY(tx, tz)) : node.y;

          _dipTmpObj.position.set(tx, ty, tz);
          _dipTmpObj.rotation.set(0, -templeAngle, 0);
          _dipTmpObj.scale.set(1, 1, 1);
          _dipTmpObj.updateMatrix();
          plinthMesh.setMatrixAt(i, _dipTmpObj.matrix);
          roofMesh.setMatrixAt(i, _dipTmpObj.matrix);

          _dipTmpColor.set(node.roofColorHex);
          roofMesh.setColorAt(i, _dipTmpColor);

          _dipTmpObj.position.set(tx, ty + 7.2, tz);
          _dipTmpObj.rotation.set(0, templeAngle, 0);
          _dipTmpObj.scale.set(1, 1.35, 1);
          _dipTmpObj.updateMatrix();
          glowMesh.setMatrixAt(i, _dipTmpObj.matrix);

          _dipTmpColor.set(node.glowColorHex);
          glowMesh.setColorAt(i, _dipTmpColor);
        } else {
          _dipTmpObj.position.set(0, -200, 0);
          _dipTmpObj.scale.set(0, 0, 0);
          _dipTmpObj.updateMatrix();
          plinthMesh.setMatrixAt(i, _dipTmpObj.matrix);
          roofMesh.setMatrixAt(i, _dipTmpObj.matrix);
          glowMesh.setMatrixAt(i, _dipTmpObj.matrix);
        }
      }
      plinthMesh.instanceMatrix.needsUpdate = true;
      roofMesh.instanceMatrix.needsUpdate = true;
      glowMesh.instanceMatrix.needsUpdate = true;
      if (roofMesh.instanceColor) roofMesh.instanceColor.needsUpdate = true;
      if (glowMesh.instanceColor) glowMesh.instanceColor.needsUpdate = true;
    }

    if (caravanMesh) {
      caravanMesh.visible = activeCaravans > 0;
      caravanMesh.count = activeCaravans;
      for (let i = 0; i < DIP_MAX_CARAVANS; i += 1) {
        if (i < activeCaravans) {
          const route = caravanRoutes[i];
          computeCaravanArcPosition(
            route.start,
            route.end,
            route.phaseOffset,
            route.arcHeight,
            _dipPos,
          );
          _dipTmpObj.position.set(_dipPos[0], _dipPos[1], _dipPos[2]);
          _dipTmpObj.rotation.set(0, 0, 0);
          _dipTmpObj.scale.set(1, 1, 1);
          _dipTmpObj.updateMatrix();
          caravanMesh.setMatrixAt(i, _dipTmpObj.matrix);

          _dipTmpColor.set(route.caravanColorHex);
          caravanMesh.setColorAt(i, _dipTmpColor);
        } else {
          _dipTmpObj.position.set(0, -200, 0);
          _dipTmpObj.scale.set(0, 0, 0);
          _dipTmpObj.updateMatrix();
          caravanMesh.setMatrixAt(i, _dipTmpObj.matrix);
        }
      }
      caravanMesh.instanceMatrix.needsUpdate = true;
      if (caravanMesh.instanceColor) caravanMesh.instanceColor.needsUpdate = true;
    }
  }, [caravanRoutes, cityNodes, getGroundY, hidePlayerCapitalTemple, visible]);

  useFrame((state) => {
    if (!visible || prefersReducedMotion) return;

    const elapsed = state.clock.elapsedTime;
    const activeCities = Math.min(DIP_MAX_CITIES, cityNodes.length);
    const activeCaravans = Math.min(DIP_MAX_CARAVANS, caravanRoutes.length);

    const ringMesh = borderRingMeshRef.current;
    const glowMesh = templeGlowSpireMeshRef.current;
    if (activeCities > 0 && (ringMesh || glowMesh)) {
      for (let i = 0; i < activeCities; i += 1) {
        const node = cityNodes[i];
        if (ringMesh && !(node.isPlayerCapital && hidePlayerCapitalTemple)) {
          const baseScale = node.isPlayerCapital ? 1.28 : 1.0;
          const pulseAmp = node.relation === 'war' ? 0.065 : node.relation === 'neutral' ? 0.018 : 0.038;
          const pulse = baseScale + Math.sin(elapsed * node.borderPulseSpeed + i * 0.9) * pulseAmp;
          _dipTmpObj.position.set(node.x, node.y + 0.45, node.z);
          _dipTmpObj.rotation.set(0, elapsed * 0.12 * (i % 2 === 0 ? 1 : -1), 0);
          _dipTmpObj.scale.set(pulse, 1, pulse);
          _dipTmpObj.updateMatrix();
          ringMesh.setMatrixAt(i, _dipTmpObj.matrix);
        }

        if (glowMesh && !(node.isPlayerCapital && hidePlayerCapitalTemple)) {
          const templeAngle = (i * 1.35 + 0.42) % (Math.PI * 2);
          const templeOffsetR = node.isPlayerCapital ? 52 : 38;
          const tx = node.x + Math.cos(templeAngle) * templeOffsetR;
          const tz = node.z + Math.sin(templeAngle) * templeOffsetR;
          const ty = getGroundY ? Math.max(node.y - 2, getGroundY(tx, tz)) : node.y;
          const bob = Math.sin(elapsed * 2.1 + i * 1.1) * 0.42;
          const spirePulse = 0.92 + Math.sin(elapsed * 2.8 + i) * 0.12;

          _dipTmpObj.position.set(tx, ty + 7.2 + bob, tz);
          _dipTmpObj.rotation.set(0, elapsed * 1.15 + i, 0);
          _dipTmpObj.scale.set(spirePulse, spirePulse * 1.35, spirePulse);
          _dipTmpObj.updateMatrix();
          glowMesh.setMatrixAt(i, _dipTmpObj.matrix);
        }
      }
      if (ringMesh) ringMesh.instanceMatrix.needsUpdate = true;
      if (glowMesh) glowMesh.instanceMatrix.needsUpdate = true;
    }

    const caravanMesh = caravanMeshRef.current;
    if (caravanMesh && activeCaravans > 0 && !hidePlayerCapitalTemple) {
      for (let i = 0; i < activeCaravans; i += 1) {
        const route = caravanRoutes[i];
        const rawProgress = (elapsed * route.speed * 0.22 + route.phaseOffset) % 1;
        const progress01 = rawProgress < 0 ? rawProgress + 1 : rawProgress;
        const nextProgress01 = Math.min(1, progress01 + 0.015);

        computeCaravanArcPosition(
          route.start,
          route.end,
          progress01,
          route.arcHeight,
          _dipPos,
        );
        computeCaravanArcPosition(
          route.start,
          route.end,
          nextProgress01,
          route.arcHeight,
          _dipNextPos,
        );

        _dipTmpObj.position.set(_dipPos[0], _dipPos[1], _dipPos[2]);
        _dipLookVec.set(_dipNextPos[0], _dipNextPos[1], _dipNextPos[2]);
        _dipTmpObj.lookAt(_dipLookVec);
        const arcScale = 0.88 + Math.sin(progress01 * Math.PI) * 0.24;
        _dipTmpObj.scale.set(arcScale, arcScale, arcScale);
        _dipTmpObj.updateMatrix();
        caravanMesh.setMatrixAt(i, _dipTmpObj.matrix);
      }
      caravanMesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group name="world_diplomacy_visuals_3d" userData={{ schemaVersion: 2 }}>
      <instancedMesh
        ref={borderRingMeshRef}
        args={[resources.borderRingGeo, resources.borderRingMat, DIP_MAX_CITIES]}
        frustumCulled={false}
        renderOrder={3}
      />
      <instancedMesh
        ref={caravanMeshRef}
        args={[resources.caravanGeo, resources.caravanMat, DIP_MAX_CARAVANS]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={templePlinthMeshRef}
        args={[resources.templePlinthGeo, resources.templePlinthMat, DIP_MAX_CITIES]}
        frustumCulled={false}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={templeRoofMeshRef}
        args={[resources.templeRoofGeo, resources.templeRoofMat, DIP_MAX_CITIES]}
        frustumCulled={false}
        castShadow
      />
      <instancedMesh
        ref={templeGlowSpireMeshRef}
        args={[resources.templeGlowSpireGeo, resources.templeGlowSpireMat, DIP_MAX_CITIES]}
        frustumCulled={false}
      />
    </group>
  );
};

interface HellLavaLakeSpec {
  id: string;
  x: number;
  z: number;
  radius: number;
  isMain?: boolean;
}

const HELL_ARENA_LAVA_LAKES: readonly HellLavaLakeSpec[] = [
  { id: 'central_caldera', x: 0, z: -25, radius: 64, isMain: true },
  { id: 'west_magma_pool', x: -155, z: 75, radius: 36 },
  { id: 'east_magma_pool', x: 155, z: 58, radius: 38 },
];

const HELL_ARENA_FIRE_PILLARS: ReadonlyArray<{ x: number; z: number; hasLight?: boolean }> = [
  { x: -82, z: -68, hasLight: true },
  { x: 82, z: -68, hasLight: true },
  { x: -92, z: 18 },
  { x: 92, z: 18 },
  { x: -46, z: 78, hasLight: true },
  { x: 46, z: 78 },
  { x: -195, z: 120 },
  { x: 195, z: 112 },
  { x: -125, z: -150 },
  { x: 125, z: -150 },
];

interface HellDemonPatrolSpec {
  id: string;
  centerX: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  speed: number;
  phase: number;
  scaleMult: number;
  isCaptain?: boolean;
}

const HELL_DEMON_PATROL_ROUTES: readonly HellDemonPatrolSpec[] = [
  { id: 'patrol_n', centerX: 0, centerZ: -25, radiusX: 84, radiusZ: 74, speed: 0.24, phase: 0.0, scaleMult: 1.15, isCaptain: true },
  { id: 'patrol_s', centerX: 0, centerZ: -25, radiusX: 88, radiusZ: 78, speed: -0.21, phase: 3.1, scaleMult: 1.0 },
  { id: 'patrol_e', centerX: 112, centerZ: 32, radiusX: 46, radiusZ: 38, speed: 0.28, phase: 1.2, scaleMult: 0.96 },
  { id: 'patrol_w', centerX: -112, centerZ: 40, radiusX: 48, radiusZ: 36, speed: -0.26, phase: 2.4, scaleMult: 0.98 },
  { id: 'patrol_ne', centerX: 135, centerZ: -125, radiusX: 52, radiusZ: 42, speed: 0.23, phase: 0.8, scaleMult: 1.05 },
  { id: 'patrol_nw', centerX: -135, centerZ: -120, radiusX: 54, radiusZ: 44, speed: -0.22, phase: 4.1, scaleMult: 1.02 },
  { id: 'patrol_se', centerX: 62, centerZ: 125, radiusX: 44, radiusZ: 34, speed: 0.3, phase: 1.9, scaleMult: 0.94 },
  { id: 'patrol_sw', centerX: -68, centerZ: 128, radiusX: 44, radiusZ: 34, speed: -0.29, phase: 5.0, scaleMult: 0.94 },
];

const HellArenaFirePillar: React.FC<{
  position: [number, number, number];
  layer: HellLayerSpec;
  hasLight?: boolean;
  phaseOffset: number;
  prefersReducedMotion: boolean;
  isHighQuality: boolean;
}> = ({ position, layer, hasLight, phaseOffset, prefersReducedMotion, isHighQuality }) => {
  const outerFlameRef = useRef<THREE.Mesh | null>(null);
  const innerFlameRef = useRef<THREE.Mesh | null>(null);
  const lightRef = useRef<THREE.PointLight | null>(null);

  useFrame((state) => {
    if (prefersReducedMotion) return;
    const t = state.clock.elapsedTime + phaseOffset;
    if (outerFlameRef.current) {
      const sy = 1 + Math.sin(t * 5.6) * 0.18;
      const sx = 1 + Math.cos(t * 4.5) * 0.09;
      outerFlameRef.current.scale.set(sx, sy, sx);
      outerFlameRef.current.rotation.y = t * 1.5;
    }
    if (innerFlameRef.current) {
      const sy = 1 + Math.cos(t * 6.8) * 0.2;
      innerFlameRef.current.scale.set(1, sy, 1);
    }
    if (lightRef.current) {
      lightRef.current.intensity = 3.6 + Math.sin(t * 6.2) * 0.65;
    }
  });

  return (
    <group position={position} scale={5.2}>
      {/* پایه ابسیدین چندطبقه */}
      <mesh position={[0, 0.45, 0]} castShadow={isHighQuality} receiveShadow={isHighQuality}>
        <cylinderGeometry args={[1.05, 1.45, 0.9, 6]} />
        <meshStandardMaterial color="#140c0f" roughness={0.94} metalness={0.14} flatShading />
      </mesh>
      <mesh position={[0, 1.45, 0]} castShadow={isHighQuality}>
        <cylinderGeometry args={[0.78, 1.0, 1.15, 6]} />
        <meshStandardMaterial color="#1e1518" roughness={0.86} metalness={0.22} flatShading />
      </mesh>
      {/* حلقه طلسم گداخته */}
      <mesh position={[0, 1.95, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.92, 0.11, 6, 16]} />
        <meshStandardMaterial
          color={layer.lavaColor}
          emissive={layer.lavaColor}
          emissiveIntensity={1.4}
          roughness={0.35}
        />
      </mesh>
      {/* آتشدان گدازه‌ای */}
      <mesh position={[0, 2.22, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.88, 14]} />
        <meshStandardMaterial
          color={layer.lavaColor}
          emissive={layer.fireColor}
          emissiveIntensity={1.85}
          roughness={0.22}
        />
      </mesh>
      {/* شعله بیرونی و هسته درونی آتش */}
      <mesh ref={outerFlameRef} position={[0, 3.85, 0]}>
        <coneGeometry args={[0.92, 3.4, 7]} />
        <meshStandardMaterial
          color={layer.fireColor}
          emissive={layer.fireColor}
          emissiveIntensity={1.85}
          transparent
          opacity={0.86}
          roughness={0.28}
        />
      </mesh>
      <mesh ref={innerFlameRef} position={[0, 3.45, 0]}>
        <coneGeometry args={[0.48, 2.4, 6]} />
        <meshStandardMaterial
          color="#fef08a"
          emissive="#fef08a"
          emissiveIntensity={2.2}
          transparent
          opacity={0.94}
        />
      </mesh>
      {hasLight && isHighQuality && (
        <pointLight
          ref={lightRef}
          position={[0, 4.4, 0]}
          color={layer.fireColor}
          intensity={3.6}
          distance={220}
          decay={2}
        />
      )}
    </group>
  );
};

const PatrollingHellDemon: React.FC<{
  route: HellDemonPatrolSpec;
  layer: HellLayerSpec;
  getGroundY: (x: number, z: number) => number;
  lavaFloorY: number;
  prefersReducedMotion: boolean;
  isHighQuality: boolean;
  onChallenge: () => void;
}> = ({
  route,
  layer,
  getGroundY,
  lavaFloorY,
  prefersReducedMotion,
  isHighQuality,
  onChallenge,
}) => {
  const rootRef = useRef<THREE.Group | null>(null);
  const leftLegRef = useRef<THREE.Mesh | null>(null);
  const rightLegRef = useRef<THREE.Mesh | null>(null);
  const rightArmRef = useRef<THREE.Group | null>(null);
  const leftWingRef = useRef<THREE.Mesh | null>(null);
  const rightWingRef = useRef<THREE.Mesh | null>(null);
  const orbitRingRef = useRef<THREE.Mesh | null>(null);

  const demonType = layer.demonType;
  const baseScale = useMemo(() => {
    const typeScale =
      demonType === 'chained_giant' ? 5.6 : demonType === 'shadow_demon' ? 4.8 : 5.0;
    return typeScale * route.scaleMult;
  }, [demonType, route.scaleMult]);

  const primaryBodyColor =
    demonType === 'fire_demon'
      ? '#6b1414'
      : demonType === 'shadow_demon'
        ? '#1b143c'
        : '#222126';

  const initialPos = useMemo<[number, number, number]>(() => {
    const ix = route.centerX + Math.cos(route.phase) * route.radiusX;
    const iz = route.centerZ + Math.sin(route.phase) * route.radiusZ;
    const iy = Math.max(lavaFloorY + 0.3, getGroundY(ix, iz));
    return [ix, iy, iz];
  }, [route.centerX, route.centerZ, route.phase, route.radiusX, route.radiusZ, getGroundY, lavaFloorY]);

  useFrame((state) => {
    const root = rootRef.current;
    if (!root) return;

    const t = prefersReducedMotion ? 0 : state.clock.elapsedTime;
    const angle = route.phase + t * route.speed;
    const px = route.centerX + Math.cos(angle) * route.radiusX;
    const pz = route.centerZ + Math.sin(angle) * route.radiusZ;
    const groundY = Math.max(lavaFloorY + 0.3, getGroundY(px, pz));

    // جهت حرکت مماس بر مسیر گشت‌زنی
    const vx = -Math.sin(angle) * route.radiusX * route.speed;
    const vz = Math.cos(angle) * route.radiusZ * route.speed;
    const heading = Math.atan2(vx, vz);

    const bob =
      demonType === 'shadow_demon'
        ? 2.2 + Math.sin(t * 2.5 + route.phase) * 1.15
        : Math.abs(Math.sin(t * 4.4 + route.phase)) * 0.45;

    root.position.set(px, groundY + bob, pz);
    root.rotation.y = heading;

    if (prefersReducedMotion) return;

    const stride = Math.sin(t * 4.4 + route.phase) * 0.42;
    if (leftLegRef.current && rightLegRef.current) {
      leftLegRef.current.rotation.x = stride;
      rightLegRef.current.rotation.x = -stride;
    }
    if (rightArmRef.current) {
      rightArmRef.current.rotation.x = -0.3 + Math.sin(t * 3.1 + route.phase) * 0.28;
    }
    if (leftWingRef.current && rightWingRef.current) {
      const flap = Math.sin(t * 3.8 + route.phase) * 0.28;
      leftWingRef.current.rotation.y = 0.42 + flap;
      rightWingRef.current.rotation.y = -0.42 - flap;
    }
    if (orbitRingRef.current) {
      orbitRingRef.current.rotation.z = t * 1.6 + route.phase;
    }
  });

  return (
    <group
      ref={rootRef}
      position={initialPos}
      scale={[baseScale, baseScale, baseScale]}
      onClick={(e) => {
        e.stopPropagation();
        onChallenge();
      }}
    >
      {/* هاله آتشین زیر پای شیطان گشت‌زن */}
      <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.74, 1.05, 20]} />
        <meshBasicMaterial
          color={route.isCaptain ? layer.fireColor : layer.lavaColor}
          transparent
          opacity={0.72}
        />
      </mesh>

      {/* پاها یا شنل شبح‌وار */}
      {demonType === 'shadow_demon' ? (
        <mesh position={[0, 0.72, 0]} castShadow={isHighQuality}>
          <coneGeometry args={[0.58, 1.45, 7]} />
          <meshStandardMaterial
            color="#0e0620"
            emissive={layer.lavaColor}
            emissiveIntensity={0.45}
            roughness={0.75}
            flatShading
          />
        </mesh>
      ) : (
        <>
          <mesh ref={leftLegRef} position={[-0.22, 0.45, 0]} castShadow={isHighQuality}>
            <boxGeometry args={[0.25, 0.9, 0.27]} />
            <meshStandardMaterial color={primaryBodyColor} roughness={0.82} />
          </mesh>
          <mesh ref={rightLegRef} position={[0.22, 0.45, 0]} castShadow={isHighQuality}>
            <boxGeometry args={[0.25, 0.9, 0.27]} />
            <meshStandardMaterial color={primaryBodyColor} roughness={0.82} />
          </mesh>
        </>
      )}

      {/* تنه زره‌پوش شیطان */}
      <mesh position={[0, 1.32, 0]} castShadow={isHighQuality}>
        <boxGeometry
          args={demonType === 'chained_giant' ? [1.04, 1.04, 0.62] : [0.76, 0.92, 0.46]}
        />
        <meshStandardMaterial
          color={primaryBodyColor}
          emissive={layer.lavaColor}
          emissiveIntensity={demonType === 'fire_demon' ? 0.42 : 0.26}
          roughness={0.6}
          metalness={demonType === 'chained_giant' ? 0.52 : 0.24}
        />
      </mesh>

      {/* هسته گدازه‌ای درخشان سینه */}
      <mesh position={[0, 1.38, demonType === 'chained_giant' ? 0.34 : 0.25]}>
        <octahedronGeometry args={[0.19, 0]} />
        <meshStandardMaterial
          color={layer.fireColor}
          emissive={layer.fireColor}
          emissiveIntensity={1.85}
          roughness={0.2}
        />
      </mesh>

      {/* سر، چشمان درخشان و شاخ‌های شیطانی */}
      <mesh position={[0, 2.04, 0]} castShadow={isHighQuality}>
        <sphereGeometry args={[0.29, 10, 10]} />
        <meshStandardMaterial color={primaryBodyColor} roughness={0.58} />
      </mesh>
      <mesh position={[-0.1, 2.08, 0.25]}>
        <sphereGeometry args={[0.058, 6, 6]} />
        <meshBasicMaterial color={layer.fireColor} />
      </mesh>
      <mesh position={[0.1, 2.08, 0.25]}>
        <sphereGeometry args={[0.058, 6, 6]} />
        <meshBasicMaterial color={layer.fireColor} />
      </mesh>
      <mesh position={[-0.22, 2.34, 0]} rotation={[0.15, 0, 0.44]} castShadow={isHighQuality}>
        <coneGeometry args={[0.085, 0.48, 5]} />
        <meshStandardMaterial
          color="#09090b"
          emissive={layer.lavaColor}
          emissiveIntensity={0.5}
        />
      </mesh>
      <mesh position={[0.22, 2.34, 0]} rotation={[0.15, 0, -0.44]} castShadow={isHighQuality}>
        <coneGeometry args={[0.085, 0.48, 5]} />
        <meshStandardMaterial
          color="#09090b"
          emissive={layer.lavaColor}
          emissiveIntensity={0.5}
        />
      </mesh>

      {/* بال آتشین، حلقه سایه یا زنجیرهای گداخته */}
      {demonType === 'fire_demon' && (
        <>
          <mesh ref={leftWingRef} position={[-0.56, 1.55, -0.25]} rotation={[0.1, 0.42, 0.35]}>
            <boxGeometry args={[0.88, 0.56, 0.08]} />
            <meshStandardMaterial
              color={layer.lavaColor}
              emissive={layer.fireColor}
              emissiveIntensity={1.25}
              transparent
              opacity={0.88}
            />
          </mesh>
          <mesh ref={rightWingRef} position={[0.56, 1.55, -0.25]} rotation={[0.1, -0.42, -0.35]}>
            <boxGeometry args={[0.88, 0.56, 0.08]} />
            <meshStandardMaterial
              color={layer.lavaColor}
              emissive={layer.fireColor}
              emissiveIntensity={1.25}
              transparent
              opacity={0.88}
            />
          </mesh>
        </>
      )}

      {demonType === 'shadow_demon' && (
        <mesh ref={orbitRingRef} position={[0, 1.32, 0]} rotation={[Math.PI / 2.4, 0.25, 0]}>
          <torusGeometry args={[0.82, 0.05, 6, 20]} />
          <meshStandardMaterial
            color={layer.accentColor}
            emissive={layer.fireColor}
            emissiveIntensity={1.55}
          />
        </mesh>
      )}

      {demonType === 'chained_giant' && (
        <mesh position={[0, 1.82, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.45, 0.07, 6, 16]} />
          <meshStandardMaterial
            color="#94a3b8"
            emissive={layer.lavaColor}
            emissiveIntensity={0.75}
            metalness={0.82}
            roughness={0.28}
          />
        </mesh>
      )}

      {/* بازوها و سلاح گداخته */}
      <mesh
        position={[demonType === 'chained_giant' ? -0.68 : -0.52, 1.35, 0]}
        rotation={[0, 0, 0.22]}
        castShadow={isHighQuality}
      >
        <boxGeometry args={[0.22, 0.72, 0.22]} />
        <meshStandardMaterial color={primaryBodyColor} roughness={0.75} />
      </mesh>
      <group
        ref={rightArmRef}
        position={[demonType === 'chained_giant' ? 0.68 : 0.52, 1.55, 0]}
      >
        <mesh position={[0, -0.28, 0]} castShadow={isHighQuality}>
          <boxGeometry args={[0.22, 0.68, 0.22]} />
          <meshStandardMaterial color={primaryBodyColor} roughness={0.75} />
        </mesh>
        {demonType === 'chained_giant' ? (
          <group position={[0, -0.55, 0.34]} rotation={[Math.PI / 3, 0, 0]}>
            <mesh position={[0, 0.45, 0]}>
              <cylinderGeometry args={[0.055, 0.055, 1.25, 6]} />
              <meshStandardMaterial color="#3f3f46" metalness={0.65} />
            </mesh>
            <mesh position={[0, 1.08, 0]}>
              <boxGeometry args={[0.44, 0.36, 0.56]} />
              <meshStandardMaterial
                color="#18181b"
                emissive={layer.fireColor}
                emissiveIntensity={1.35}
                metalness={0.55}
              />
            </mesh>
          </group>
        ) : (
          <mesh position={[0, -0.52, 0.44]} rotation={[Math.PI / 2.8, 0, 0]}>
            <boxGeometry args={[0.085, 1.2, 0.16]} />
            <meshStandardMaterial
              color={layer.accentColor}
              emissive={layer.fireColor}
              emissiveIntensity={1.75}
            />
          </mesh>
        )}
      </group>
    </group>
  );
};

/**
 * محیط زنده سه‌بعدی اختصاصی هر طبقه جهنم:
 * دریاچه‌های گدازه درخشان (emissive)، ستون‌های آتش فروزان، صخره‌های ابسیدین و شیاطین نگهبان در حال گشت‌زنی
 */
const HellLayerLiveEnvironment3D: React.FC<{
  layer: HellLayerSpec;
  getGroundY: (x: number, z: number) => number;
  lavaFloorY: number;
  prefersReducedMotion: boolean;
  graphicsQuality: GraphicsQuality;
  onChallengeHellLayer: (layer: HellLayerSpec) => void;
}> = ({
  layer,
  getGroundY,
  lavaFloorY,
  prefersReducedMotion,
  graphicsQuality,
  onChallengeHellLayer,
}) => {
  const isHighQuality = graphicsQuality === 'high';
  const lakeMatRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const spiresRef = useRef<THREE.InstancedMesh | null>(null);

  const magmaLakeTexture = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const bgGrad = ctx.createRadialGradient(128, 128, 14, 128, 128, 128);
    bgGrad.addColorStop(0, layer.accentColor);
    bgGrad.addColorStop(0.35, layer.fireColor);
    bgGrad.addColorStop(0.75, layer.lavaColor);
    bgGrad.addColorStop(1, tintColor(layer.lavaColor, '#160607', 0.65));
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 256, 256);

    // تکه‌های پوسته بازالت تیره شناور روی دریاچه گدازه
    for (let i = 0; i < 24; i += 1) {
      const a = seededRandom(i * 19 + layer.layerNumber) * Math.PI * 2;
      const d = 22 + seededRandom(i * 31 + 3) * 86;
      const rx = 128 + Math.cos(a) * d;
      const ry = 128 + Math.sin(a) * d;
      const rad = 7 + seededRandom(i * 17 + 7) * 15;
      ctx.fillStyle = 'rgba(20, 10, 12, 0.62)';
      ctx.beginPath();
      ctx.arc(rx, ry, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  }, [layer.layerNumber, layer.lavaColor, layer.fireColor, layer.accentColor]);

  useEffect(() => {
    return () => {
      magmaLakeTexture?.dispose();
    };
  }, [magmaLakeTexture]);

  const lakePlacements = useMemo(
    () =>
      HELL_ARENA_LAVA_LAKES.map((lake) => ({
        ...lake,
        y: Math.max(lavaFloorY + 0.65, getGroundY(lake.x, lake.z) + 0.55),
      })),
    [getGroundY, lavaFloorY],
  );

  const pillarPlacements = useMemo(
    () =>
      HELL_ARENA_FIRE_PILLARS.map((p) => ({
        ...p,
        y: Math.max(lavaFloorY + 0.25, getGroundY(p.x, p.z)),
      })),
    [getGroundY, lavaFloorY],
  );

  const spireSpecs = useMemo(() => {
    const items: Array<{ x: number; y: number; z: number; sx: number; sy: number; ry: number }> = [];
    for (let i = 0; i < 36; i += 1) {
      const ang = (i / 36) * Math.PI * 2 + layer.layerNumber * 0.17;
      const ringDist = i % 2 === 0 ? 115 + seededRandom(i * 13 + 2) * 85 : 210 + seededRandom(i * 29 + 5) * 115;
      const sxPos = Math.cos(ang) * ringDist;
      const szPos = -25 + Math.sin(ang) * ringDist;
      const syPos = Math.max(lavaFloorY, getGroundY(sxPos, szPos));
      items.push({
        x: sxPos,
        y: syPos,
        z: szPos,
        sx: 7 + seededRandom(i * 17 + 9) * 11,
        sy: 24 + seededRandom(i * 23 + 4) * 34,
        ry: seededRandom(i * 41 + 1) * Math.PI * 2,
      });
    }
    return items;
  }, [getGroundY, lavaFloorY, layer.layerNumber]);

  useEffect(() => {
    const mesh = spiresRef.current;
    if (!mesh) return;
    spireSpecs.forEach((s, idx) => {
      _tempObj.position.set(s.x, s.y + s.sy * 0.42, s.z);
      _tempObj.rotation.set(
        (seededRandom(idx * 7 + 1) - 0.5) * 0.24,
        s.ry,
        (seededRandom(idx * 11 + 3) - 0.5) * 0.24,
      );
      _tempObj.scale.set(s.sx, s.sy, s.sx);
      _tempObj.updateMatrix();
      mesh.setMatrixAt(idx, _tempObj.matrix);
    });
    mesh.count = spireSpecs.length;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [spireSpecs]);

  useFrame((state, delta) => {
    if (prefersReducedMotion) return;
    const t = state.clock.elapsedTime;
    if (magmaLakeTexture) {
      magmaLakeTexture.rotation = t * 0.06;
      magmaLakeTexture.center.set(0.5, 0.5);
    }
    const pulse = 1.55 + Math.sin(t * 2.4) * 0.32;
    for (let i = 0; i < lakeMatRefs.current.length; i += 1) {
      const mat = lakeMatRefs.current[i];
      if (mat) {
        mat.emissiveIntensity = pulse + (i % 2) * 0.14;
      }
    }
    void delta;
  });

  return (
    <group name={`hell_live_env_layer_${layer.layerNumber}`}>
      {/* دریاچه‌های گدازه درخشان (emissive) با لبه‌های ابسیدین آتشفشانی */}
      {lakePlacements.map((lake, idx) => (
        <group key={lake.id} position={[lake.x, lake.y, lake.z]}>
          {/* لبه صخره‌ای ابسیدین دور دریاچه گدازه */}
          <mesh position={[0, -0.35, 0]} receiveShadow={isHighQuality}>
            <cylinderGeometry args={[lake.radius * 1.12, lake.radius * 1.24, 1.5, 24]} />
            <meshStandardMaterial
              color="#140b0e"
              emissive={layer.groundHighColor}
              emissiveIntensity={0.22}
              roughness={0.94}
              metalness={0.12}
              flatShading
            />
          </mesh>
          {/* سطح گدازه مذاب درخشان emissive */}
          <mesh position={[0, 0.48, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[lake.radius, 32]} />
            <meshStandardMaterial
              ref={(el) => {
                lakeMatRefs.current[idx] = el;
              }}
              map={magmaLakeTexture ?? undefined}
              color={layer.lavaColor}
              emissive={layer.fireColor}
              emissiveIntensity={1.65}
              roughness={0.24}
              metalness={0.08}
            />
          </mesh>
          {/* حلقه درخشان حرارتی پیرامون دریاچه گدازه */}
          <mesh position={[0, 0.62, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[lake.radius * 0.92, lake.radius * 1.04, 32]} />
            <meshStandardMaterial
              color={layer.accentColor}
              emissive={layer.fireColor}
              emissiveIntensity={1.75}
              transparent
              opacity={0.78}
              roughness={0.2}
            />
          </mesh>
        </group>
      ))}

      {/* صخره‌ها و شاخک‌های آتشفشانی ابسیدین پیرامون طبقه جهنم */}
      <instancedMesh
        ref={spiresRef}
        args={[undefined, undefined, spireSpecs.length]}
        castShadow={isHighQuality}
        receiveShadow={isHighQuality}
        frustumCulled={false}
      >
        <coneGeometry args={[1, 1, 5]} />
        <meshStandardMaterial
          color="#130b0e"
          emissive={layer.lavaColor}
          emissiveIntensity={0.26}
          roughness={0.88}
          metalness={0.16}
          flatShading
        />
      </instancedMesh>

      {/* ستون‌های آتش فروزان پیرامون دریاچه گدازه و گذرگاه‌های جهنم */}
      {pillarPlacements.map((p, idx) => (
        <HellArenaFirePillar
          key={`hell_arena_pillar_${layer.layerNumber}_${idx}`}
          position={[p.x, p.y, p.z]}
          layer={layer}
          hasLight={p.hasLight}
          phaseOffset={idx * 0.75}
          prefersReducedMotion={prefersReducedMotion}
          isHighQuality={isHighQuality}
        />
      ))}

      {/* شیاطین نگهبان در حال گشت‌زنی زنده در سراسر طبقه جهنم */}
      {HELL_DEMON_PATROL_ROUTES.map((route) => (
        <PatrollingHellDemon
          key={`${route.id}_layer_${layer.layerNumber}`}
          route={route}
          layer={layer}
          getGroundY={getGroundY}
          lavaFloorY={lavaFloorY}
          prefersReducedMotion={prefersReducedMotion}
          isHighQuality={isHighQuality}
          onChallenge={() => onChallengeHellLayer(layer)}
        />
      ))}
    </group>
  );
};

interface RivalCityCitizenOrbitSeed {
  orbitRadius: number;
  baseAngle: number;
  angularSpeed: number;
  radialWobbleAmp: number;
  radialWobbleFreq: number;
  phaseOffset: number;
  isPatrol: boolean;
}

interface RivalCityAmbientMoteSeed {
  baseX: number;
  baseZ: number;
  baseY: number;
  riseSpan: number;
  driftAmp: number;
  speed: number;
  phase: number;
  scale: number;
}

const RIVAL_CITY_WORLD_SCALE = WORLD_SCALE * 1.45;
const RIVAL_CITY_SHADOW_DISC_GEO = new THREE.CircleGeometry(1.45, 14);
const RIVAL_CITY_CITIZEN_SKIRT_GEO = new THREE.CylinderGeometry(0.76, 1.08, 1.6, 10);
const RIVAL_CITY_CITIZEN_TUNIC_GEO = new THREE.CylinderGeometry(0.92, 0.82, 1.38, 10);
const RIVAL_CITY_CITIZEN_MANTLE_GEO = new THREE.CylinderGeometry(0.74, 1.05, 0.56, 10);
const RIVAL_CITY_CITIZEN_HEAD_GEO = new THREE.SphereGeometry(0.66, 10, 8);
const RIVAL_CITY_CITIZEN_CAP_GEO = new THREE.SphereGeometry(0.69, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.58);
const RIVAL_CITY_PATROL_SHIELD_GEO = new THREE.CylinderGeometry(0.66, 0.66, 0.22, 10);
const RIVAL_CITY_BRAZIER_BASE_GEO = new THREE.CylinderGeometry(0.62, 0.82, 1.15, 6);
const RIVAL_CITY_LANTERN_ORB_GEO = new THREE.OctahedronGeometry(0.46, 0);
const RIVAL_CITY_MOTE_GEO = new THREE.OctahedronGeometry(0.42, 0);

// Shared lightweight fallback geometries for growing rival city structures (zero per-render geometry allocations)
const RIVAL_UNIT_BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
const RIVAL_PYRAMID_ROOF_GEO = new THREE.ConeGeometry(0.78, 0.68, 4);
const RIVAL_DOME_ROOF_GEO = new THREE.SphereGeometry(0.55, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
const RIVAL_TOWER_CYL_GEO = new THREE.CylinderGeometry(0.46, 0.54, 1, 8);
const RIVAL_TREE_TRUNK_GEO = new THREE.CylinderGeometry(0.24, 0.36, 1.8, 6);
const RIVAL_TREE_CANOPY_GEO = new THREE.DodecahedronGeometry(1.25, 0);

const _rivalLodScratch: RivalCityLodResult = {
  band: 'near',
  showCity: true,
  showDistricts: true,
  showMinorProps: true,
  showCitizens: true,
  animateCitizens: true,
  animateMotes: true,
};

/**
 * جایگاه یک بنای بومی شهر رقیب که کیت `.glb` متناسب با `archStyle + buildingKey` را به‌صورت غیرهمگام
 * بارگذاری می‌کند و در نبود فایل `.glb` یا پیش از بارگذاری، ساختار معماری چندجزئی بومی متناسب با سطح شهر نمایش می‌دهد.
 */
const RivalCityKitStructureSlot: React.FC<{
  archStyle: Exclude<CityArchStyle, 'architect_citadel'>;
  slot: RivalCityStructureSlot;
  biomeTintHex: string;
  nightLanternHex: string;
  nightIntensity: number;
  snowRoofBlend01?: number;
}> = React.memo(({ archStyle, slot, biomeTintHex, nightLanternHex, nightIntensity, snowRoofBlend01 = 0 }) => {
  const glbHostRef = useRef<THREE.Group | null>(null);
  const [hasLoadedGlb, setHasLoadedGlb] = useState(false);

  useEffect(() => {
    const host = glbHostRef.current;
    if (!host) return;
    let cancelled = false;
    let mountedClone: THREE.Group | null = null;
    setHasLoadedGlb(false);

    void loadCityModelKitAsset(archStyle, slot.buildingKey).then((loadedClone) => {
      if (cancelled) {
        if (loadedClone) disposeClonedKitInstance(loadedClone);
        return;
      }
      if (!loadedClone || !glbHostRef.current) return;
      loadedClone.position.set(0, 0, 0);
      glbHostRef.current.add(loadedClone);
      mountedClone = loadedClone;
      setHasLoadedGlb(true);
    });

    return () => {
      cancelled = true;
      if (mountedClone) {
        host.remove(mountedClone);
        disposeClonedKitInstance(mountedClone);
        mountedClone = null;
      }
    };
  }, [archStyle, slot.buildingKey]);

  const nativePalette = useMemo(
    () => resolveArchitecturalStylePalette({ styleId: archStyle, biome: biomeTintHex }),
    [archStyle, biomeTintHex],
  );
  const wallColor = useMemo(
    () => blendHexColors(tintColor(biomeTintHex, '#e5dcc8', 0.42), nativePalette.wallHex, 0.55),
    [biomeTintHex, nativePalette.wallHex],
  );
  const roofColor = useMemo(() => {
    const base = blendHexColors(
      tintColor(biomeTintHex, '#2c3e50', 0.32),
      nativePalette.roofHex,
      0.62,
    );
    return snowRoofBlend01 > 0 ? blendHexColors(base, '#eef6ff', snowRoofBlend01 * 0.6) : base;
  }, [biomeTintHex, nativePalette.roofHex, snowRoofBlend01]);
  const stoneColor = useMemo(() => tintColor(biomeTintHex, '#64748b', 0.45), [biomeTintHex]);
  const foliageColor = useMemo(() => tintColor(biomeTintHex, '#2f7a4b', 0.55), [biomeTintHex]);
  const kitScale = RIVAL_CITY_WORLD_SCALE * 0.46 * slot.scale;
  const glowIntensity = 0.25 + nightIntensity * 1.15;

  const renderFallbackStructure = () => {
    const key: CityModelBuildingKey = slot.buildingKey;
    if (key === 'tree') {
      return (
        <group scale={slot.scale * 2.1}>
          <mesh geometry={RIVAL_TREE_TRUNK_GEO} position={[0, 0.9, 0]} castShadow>
            <meshStandardMaterial color="#5c4028" roughness={0.92} metalness={0.04} />
          </mesh>
          <mesh geometry={RIVAL_TREE_CANOPY_GEO} position={[0, 2.55, 0]} castShadow receiveShadow>
            <meshStandardMaterial color={foliageColor} roughness={0.86} metalness={0.02} />
          </mesh>
        </group>
      );
    }

    if (key === 'house') {
      return (
        <group scale={slot.scale}>
          <mesh geometry={RIVAL_UNIT_BOX_GEO} position={[0, 2.2, 0]} scale={[6.4, 4.4, 5.4]} castShadow receiveShadow>
            <meshStandardMaterial color={wallColor} roughness={0.86} metalness={0.04} />
          </mesh>
          <mesh
            geometry={RIVAL_PYRAMID_ROOF_GEO}
            position={[0, 5.7, 0]}
            rotation={[0, Math.PI * 0.25, 0]}
            scale={[6.5, 4.2, 5.8]}
            castShadow
          >
            <meshStandardMaterial color={roofColor} roughness={0.72} metalness={0.12} />
          </mesh>
        </group>
      );
    }

    if (key === 'wall_tower') {
      return (
        <group scale={slot.scale}>
          <mesh geometry={RIVAL_TOWER_CYL_GEO} position={[0, 5.2, 0]} scale={[5.6, 10.4, 5.6]} castShadow receiveShadow>
            <meshStandardMaterial color={stoneColor} roughness={0.85} metalness={0.1} />
          </mesh>
          <mesh geometry={RIVAL_PYRAMID_ROOF_GEO} position={[0, 12.1, 0]} scale={[4.4, 5.2, 4.4]} castShadow>
            <meshStandardMaterial color={roofColor} roughness={0.68} metalness={0.16} />
          </mesh>
          <mesh geometry={RIVAL_CITY_LANTERN_ORB_GEO} position={[0, 10.6, 2.3]} scale={0.75}>
            <meshStandardMaterial
              color={nightLanternHex}
              emissive={nightLanternHex}
              emissiveIntensity={glowIntensity}
              roughness={0.25}
              toneMapped={false}
            />
          </mesh>
        </group>
      );
    }

    if (key === 'market' || key === 'blacksmith') {
      const isForge = key === 'blacksmith';
      return (
        <group scale={slot.scale}>
          <mesh geometry={RIVAL_UNIT_BOX_GEO} position={[0, 2.7, 0]} scale={[9.2, 5.4, 7.6]} castShadow receiveShadow>
            <meshStandardMaterial color={isForge ? stoneColor : wallColor} roughness={0.84} metalness={isForge ? 0.22 : 0.06} />
          </mesh>
          <mesh
            geometry={RIVAL_PYRAMID_ROOF_GEO}
            position={[0, 6.9, 0]}
            rotation={[0, Math.PI * 0.25, 0]}
            scale={[9.6, 4.4, 8.2]}
            castShadow
          >
            <meshStandardMaterial color={isForge ? '#7c2d12' : nightLanternHex} roughness={0.68} metalness={0.15} />
          </mesh>
          {isForge && (
            <mesh geometry={RIVAL_TOWER_CYL_GEO} position={[2.8, 7.5, -1.8]} scale={[1.8, 5.2, 1.8]} castShadow>
              <meshStandardMaterial color="#334155" roughness={0.75} metalness={0.35} />
            </mesh>
          )}
        </group>
      );
    }

    if (key === 'barracks' || key === 'academy') {
      const isAcademy = key === 'academy';
      return (
        <group scale={slot.scale}>
          <mesh geometry={RIVAL_UNIT_BOX_GEO} position={[0, 3.6, 0]} scale={[10.8, 7.2, 8.8]} castShadow receiveShadow>
            <meshStandardMaterial color={isAcademy ? wallColor : stoneColor} roughness={0.82} metalness={0.14} />
          </mesh>
          <mesh
            geometry={isAcademy ? RIVAL_DOME_ROOF_GEO : RIVAL_PYRAMID_ROOF_GEO}
            position={[0, isAcademy ? 7.2 : 9.1, 0]}
            rotation={[0, Math.PI * 0.25, 0]}
            scale={isAcademy ? [8.4, 7.6, 8.4] : [10.4, 5.6, 9.2]}
            castShadow
          >
            <meshStandardMaterial color={isAcademy ? nightLanternHex : roofColor} roughness={0.55} metalness={0.28} />
          </mesh>
        </group>
      );
    }

    if (key === 'landmark') {
      return (
        <group scale={slot.scale}>
          <mesh geometry={RIVAL_TOWER_CYL_GEO} position={[0, 1.6, 0]} scale={[10.5, 3.2, 10.5]} receiveShadow>
            <meshStandardMaterial color={stoneColor} roughness={0.84} metalness={0.12} />
          </mesh>
          <mesh geometry={RIVAL_TOWER_CYL_GEO} position={[0, 9.5, 0]} scale={[5.2, 14.5, 5.2]} castShadow>
            <meshStandardMaterial color={wallColor} roughness={0.62} metalness={0.25} />
          </mesh>
          <mesh geometry={RIVAL_CITY_LANTERN_ORB_GEO} position={[0, 18.2, 0]} scale={3.6}>
            <meshStandardMaterial
              color={nightLanternHex}
              emissive={nightLanternHex}
              emissiveIntensity={0.65 + nightIntensity * 1.6}
              roughness={0.2}
              metalness={0.35}
              toneMapped={false}
            />
          </mesh>
        </group>
      );
    }

    // town_hall_lv1 .. town_hall_lv5 (distinct stepped architectural growth per tier)
    const hallTier = Number(key.replace('town_hall_lv', '')) || 1;
    const baseW = 10.5 + hallTier * 1.9;
    const baseH = 6.2 + hallTier * 1.75;
    return (
      <group scale={slot.scale}>
        {/* Stepped stone plinth */}
        <mesh geometry={RIVAL_UNIT_BOX_GEO} position={[0, 0.75, 0]} scale={[baseW + 2.4, 1.5, baseW + 2.4]} receiveShadow>
          <meshStandardMaterial color={stoneColor} roughness={0.9} metalness={0.08} />
        </mesh>
        {/* Main keep body */}
        <mesh geometry={RIVAL_UNIT_BOX_GEO} position={[0, 1.5 + baseH * 0.5, 0]} scale={[baseW, baseH, baseW * 0.88]} castShadow receiveShadow>
          <meshStandardMaterial color={wallColor} roughness={0.78} metalness={0.12} />
        </mesh>
        {/* Upper tier hall at Lv.3+ */}
        {hallTier >= 3 && (
          <mesh geometry={RIVAL_UNIT_BOX_GEO} position={[0, 1.5 + baseH + 2.4, 0]} scale={[baseW * 0.62, 4.8, baseW * 0.58]} castShadow>
            <meshStandardMaterial color={stoneColor} roughness={0.74} metalness={0.18} />
          </mesh>
        )}
        {/* Roof / Spire */}
        <mesh
          geometry={hallTier >= 4 ? RIVAL_DOME_ROOF_GEO : RIVAL_PYRAMID_ROOF_GEO}
          position={[0, 1.5 + baseH + (hallTier >= 3 ? 4.8 : 2.6), 0]}
          rotation={[0, Math.PI * 0.25, 0]}
          scale={hallTier >= 4 ? [baseW * 0.58, 7.2 + hallTier * 0.8, baseW * 0.58] : [baseW * 0.82, 5.8 + hallTier * 0.8, baseW * 0.78]}
          castShadow
        >
          <meshStandardMaterial color={roofColor} roughness={0.58} metalness={0.22} />
        </mesh>
        {/* Crown beacon orb at Lv.4-5 */}
        {hallTier >= 4 && (
          <mesh geometry={RIVAL_CITY_LANTERN_ORB_GEO} position={[0, 1.5 + baseH + 10.6 + hallTier * 0.7, 0]} scale={2.2}>
            <meshStandardMaterial
              color={nightLanternHex}
              emissive={nightLanternHex}
              emissiveIntensity={0.6 + nightIntensity * 1.4}
              roughness={0.2}
              toneMapped={false}
            />
          </mesh>
        )}
      </group>
    );
  };

  return (
    <group position={[slot.x, 0, slot.z]} rotation={[0, slot.rotationY, 0]}>
      <group ref={glbHostRef} scale={kitScale} />
      {!hasLoadedGlb && renderFallbackStructure()}
    </group>
  );
});

/**
 * لایه زنده، مستقل و تکامل‌یابنده هر شهر رقیب/بومی روی سیاره (سطح ۱ تا ۵ بر اساس سال بازی):
 * - گسترش خودکار معماری در ۵ سطح با استفاده از `cityModelKitLoader` (`archStyle` + `buildingKey`) و `RivalCityLivingProfile`
 * - سیستم LOD مبتنی بر فاصله دوربین برای موبایل با صفر تخصیص حافظه در `useFrame` (پنهان‌سازی جزئیات و شهروندان در فواصل دور)
 * - شهروندان و نگهبانان استایلایز بدون تیرک‌های باریک + دیوارهای تدافعی در سطوح ۳ تا ۵
 */
const RivalCityLivingAura: React.FC<{
  speciesId: string;
  planetBiome: string;
  cityLevel: RivalCityTierLevel;
  population: number;
  seed: number;
  radius: number;
  position?: [number, number, number];
  nightIntensity?: number;
  prefersReducedMotion?: boolean;
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  graphicsQuality?: GraphicsQuality;
  lodTier?: CityLodTier;
  snowRoofBlend01?: number;
}> = ({
  speciesId,
  planetBiome,
  cityLevel,
  population,
  seed,
  radius,
  position = [0, 0, 0],
  nightIntensity = 0,
  prefersReducedMotion = false,
  focusTargetRef,
  graphicsQuality = 'high',
  lodTier = 'detailed',
  snowRoofBlend01 = 0,
}) => {
  const rootGroupRef = useRef<THREE.Group | null>(null);
  const districtGroupRef = useRef<THREE.Group | null>(null);
  const minorPropsGroupRef = useRef<THREE.Group | null>(null);
  const citizensGroupRef = useRef<THREE.Group | null>(null);
  const citizenRefs = useRef<Array<THREE.Group | null>>([]);
  const moteRefs = useRef<Array<THREE.Mesh | null>>([]);
  const lanternOrbMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const livingProfile = useMemo(
    () =>
      computeRivalCityLivingProfile({
        speciesId,
        planetBiome,
        cityLevel,
        population,
        seed,
      }),
    [speciesId, planetBiome, cityLevel, population, seed],
  );

  const layoutPlan = useMemo(
    () =>
      buildRivalCityLayoutPlan({
        level: cityLevel,
        radius,
        seed,
        archStyle: livingProfile.archStyle,
      }),
    [cityLevel, radius, seed, livingProfile.archStyle],
  );

  const coreStructures = useMemo(
    () => layoutPlan.structures.filter((s) => s.lodLayer === 'core'),
    [layoutPlan.structures],
  );
  const districtStructures = useMemo(
    () => layoutPlan.structures.filter((s) => s.lodLayer === 'district'),
    [layoutPlan.structures],
  );
  const detailStructures = useMemo(
    () => layoutPlan.structures.filter((s) => s.lodLayer === 'detail'),
    [layoutPlan.structures],
  );

  const citizenCap = graphicsQuality === 'low' ? 6 : 10;
  const citizenCount = Math.min(livingProfile.activeCitizenCount, citizenCap);
  const moteCount = graphicsQuality === 'low' ? 4 : 7;

  const citizenSeeds = useMemo<RivalCityCitizenOrbitSeed[]>(() => {
    const list: RivalCityCitizenOrbitSeed[] = [];
    const safeRadius = Math.max(46, layoutPlan.footprintRadius);
    for (let i = 0; i < citizenCount; i += 1) {
      const s1 = seededRandom(seed + i * 37 + 11);
      const s2 = seededRandom(seed + i * 53 + 29);
      const s3 = seededRandom(seed + i * 71 + 43);
      const isPatrol = i < livingProfile.patrolDensity;
      const ringRatio = isPatrol ? 0.74 + s1 * 0.16 : 0.36 + s1 * 0.28;
      list.push({
        orbitRadius: safeRadius * ringRatio,
        baseAngle: (i / Math.max(1, citizenCount)) * Math.PI * 2 + s2 * 0.5,
        angularSpeed: (s3 > 0.5 ? 1 : -1) * (isPatrol ? 0.2 + s1 * 0.11 : 0.14 + s2 * 0.11),
        radialWobbleAmp: safeRadius * (isPatrol ? 0.03 : 0.05),
        radialWobbleFreq: 0.7 + s3 * 0.8,
        phaseOffset: s2 * Math.PI * 2,
        isPatrol,
      });
    }
    return list;
  }, [citizenCount, livingProfile.patrolDensity, layoutPlan.footprintRadius, seed]);

  const moteSeeds = useMemo<RivalCityAmbientMoteSeed[]>(() => {
    const list: RivalCityAmbientMoteSeed[] = [];
    const safeRadius = Math.max(46, layoutPlan.footprintRadius);
    const isRisingSmokeOrFire =
      livingProfile.ambientActivity === 'forge_smoke' ||
      livingProfile.ambientActivity === 'tribal_fires' ||
      livingProfile.ambientActivity === 'frost_braziers';
    for (let i = 0; i < moteCount; i += 1) {
      const r1 = seededRandom(seed + i * 41 + 103);
      const r2 = seededRandom(seed + i * 67 + 149);
      const r3 = seededRandom(seed + i * 89 + 197);
      const angle = (i / Math.max(1, moteCount)) * Math.PI * 2 + r1 * 0.7;
      const dist = safeRadius * (isRisingSmokeOrFire ? 0.24 + r2 * 0.42 : 0.32 + r2 * 0.52);
      list.push({
        baseX: Math.cos(angle) * dist,
        baseZ: Math.sin(angle) * dist,
        baseY: isRisingSmokeOrFire ? 4.2 + r3 * 4.5 : 5.5 + r3 * 7.5,
        riseSpan: isRisingSmokeOrFire ? 18 + r1 * 10 : 7.5 + r1 * 6.0,
        driftAmp: isRisingSmokeOrFire ? 2.6 + r2 * 2.2 : 4.2 + r2 * 3.0,
        speed: isRisingSmokeOrFire ? 0.42 + r3 * 0.28 : 0.65 + r3 * 0.45,
        phase: r1 * Math.PI * 2,
        scale: isRisingSmokeOrFire ? 1.25 + r2 * 0.85 : 0.9 + r2 * 0.6,
      });
    }
    return list;
  }, [livingProfile.ambientActivity, moteCount, layoutPlan.footprintRadius, seed]);

  const lanternPositions = useMemo<ReadonlyArray<[number, number, number]>>(() => {
    const safeRadius = Math.max(46, layoutPlan.footprintRadius);
    const ringR = safeRadius * 0.42;
    const count = 4;
    const spots: Array<[number, number, number]> = [];
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + Math.PI * 0.25;
      spots.push([Math.cos(a) * ringR, 0, Math.sin(a) * ringR]);
    }
    return spots;
  }, [layoutPlan.footprintRadius]);

  const curtainWallColor = useMemo(
    () => tintColor(livingProfile.biomeTintHex, '#78716c', 0.48),
    [livingProfile.biomeTintHex],
  );

  useFrame((state) => {
    const root = rootGroupRef.current;
    if (!root) return;

    if (lodTier === 'culled') {
      if (root.visible) root.visible = false;
      return;
    }
    if (lodTier === 'summary') {
      if (!root.visible) root.visible = true;
      return;
    }

    // Zero-allocation camera distance LOD evaluation (supports both panning and mobile zoom-out)
    const camPos = state.camera.position;
    const camDx = position[0] - camPos.x;
    const camDy = position[1] - camPos.y;
    const camDz = position[2] - camPos.z;
    const camDistSq = camDx * camDx + camDy * camDy + camDz * camDz;

    let effectiveDistSq = camDistSq;
    if (focusTargetRef) {
      const fdx = position[0] - focusTargetRef.current.x;
      const fdz = position[2] - focusTargetRef.current.z;
      const focusDistSq = fdx * fdx + fdz * fdz;
      // Blend toward camera distance so zooming far out still triggers LOD culling even if target is nearby
      if (focusDistSq > effectiveDistSq) {
        effectiveDistSq = focusDistSq;
      }
    }

    evaluateRivalCityLodInPlace(effectiveDistSq, graphicsQuality, _rivalLodScratch);

    if (root.visible !== _rivalLodScratch.showCity) {
      root.visible = _rivalLodScratch.showCity;
    }
    if (!_rivalLodScratch.showCity) return;

    if (districtGroupRef.current && districtGroupRef.current.visible !== _rivalLodScratch.showDistricts) {
      districtGroupRef.current.visible = _rivalLodScratch.showDistricts;
    }
    if (minorPropsGroupRef.current && minorPropsGroupRef.current.visible !== _rivalLodScratch.showMinorProps) {
      minorPropsGroupRef.current.visible = _rivalLodScratch.showMinorProps;
    }
    if (citizensGroupRef.current && citizensGroupRef.current.visible !== _rivalLodScratch.showCitizens) {
      citizensGroupRef.current.visible = _rivalLodScratch.showCitizens;
    }

    const elapsed = prefersReducedMotion ? 0 : state.clock.getElapsedTime();

    // ۱. حرکت بدون تخصیص حافظه شهروندان و گشت‌های بومی (تنها در فاصله نزدیک/متوسط فعال است)
    if (_rivalLodScratch.animateCitizens) {
      const citizens = citizenRefs.current;
      for (let i = 0; i < citizenSeeds.length; i += 1) {
        const node = citizens[i];
        if (!node) continue;
        const spec = citizenSeeds[i];
        const angle = spec.baseAngle + elapsed * spec.angularSpeed;
        const radialOffset = Math.sin(elapsed * spec.radialWobbleFreq + spec.phaseOffset) * spec.radialWobbleAmp;
        const r = spec.orbitRadius + radialOffset;
        const nextX = Math.cos(angle) * r;
        const nextZ = Math.sin(angle) * r;
        const bobY = prefersReducedMotion
          ? 0
          : Math.abs(Math.sin(elapsed * 5.2 + spec.phaseOffset)) * 0.28;

        node.position.set(nextX, bobY, nextZ);
        const tangentHeading = angle + (spec.angularSpeed >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
        node.rotation.y = tangentHeading;
      }
    }

    // ۲. ذرات و جلوه‌های محیطی زیست‌بوم (تنها در فاصله نزدیک فعال است)
    if (_rivalLodScratch.animateMotes) {
      const motes = moteRefs.current;
      const isRisingMode =
        livingProfile.ambientActivity === 'forge_smoke' ||
        livingProfile.ambientActivity === 'tribal_fires' ||
        livingProfile.ambientActivity === 'frost_braziers';

      for (let i = 0; i < moteSeeds.length; i += 1) {
        const mesh = motes[i];
        if (!mesh) continue;
        const m = moteSeeds[i];
        if (isRisingMode) {
          const cycle = (elapsed * m.speed + m.phase) % 1;
          const safeCycle = cycle < 0 ? cycle + 1 : cycle;
          const swayX = Math.sin(elapsed * 1.4 + m.phase) * m.driftAmp * safeCycle;
          const swayZ = Math.cos(elapsed * 1.2 + m.phase) * m.driftAmp * safeCycle;
          mesh.position.set(m.baseX + swayX, m.baseY + safeCycle * m.riseSpan, m.baseZ + swayZ);
          const pulseScale = m.scale * (0.45 + Math.sin(safeCycle * Math.PI) * 0.85);
          mesh.scale.setScalar(Math.max(0.15, pulseScale));
        } else {
          const waveA = elapsed * m.speed + m.phase;
          const offsetX = Math.cos(waveA) * m.driftAmp;
          const offsetZ = Math.sin(waveA * 0.85) * m.driftAmp;
          const offsetY = Math.sin(waveA * 1.35) * (m.riseSpan * 0.35);
          mesh.position.set(m.baseX + offsetX, m.baseY + offsetY, m.baseZ + offsetZ);
          const pulseScale = m.scale * (0.72 + 0.28 * Math.sin(waveA * 2.1));
          mesh.scale.setScalar(Math.max(0.15, pulseScale));
        }
      }
    }

    if (_rivalLodScratch.showMinorProps && lanternOrbMatRef.current) {
      const shimmer = prefersReducedMotion ? 1 : 0.88 + 0.18 * Math.sin(elapsed * 3.1 + seed);
      lanternOrbMatRef.current.emissiveIntensity = (0.42 + nightIntensity * 2.1) * shimmer;
    }
  });

  const isSmokeActivity = livingProfile.ambientActivity === 'forge_smoke';
  const moteColorHex = isSmokeActivity ? livingProfile.biomeTintHex : livingProfile.nightLanternHex;
  const cloakToneHex = useMemo(
    () => tintColor(livingProfile.biomeTintHex, '#1e293b', 0.4),
    [livingProfile.biomeTintHex],
  );
  const keepWallToneHex = useMemo(
    () => tintColor(livingProfile.biomeTintHex, '#e2d9c5', 0.42),
    [livingProfile.biomeTintHex],
  );
  const keepRoofToneHex = useMemo(
    () => tintColor(livingProfile.biomeTintHex, '#2c3e50', 0.34),
    [livingProfile.biomeTintHex],
  );

  if (lodTier === 'culled') {
    return null;
  }

  if (lodTier === 'summary') {
    const keepWidth = 11.5 + cityLevel * 2.2;
    const keepHeight = 7.5 + cityLevel * 2.1;
    return (
      <group
        ref={rootGroupRef}
        position={position}
        name={`rival_city_summary_lod_${livingProfile.archStyle}_lv${cityLevel}`}
      >
        <mesh
          geometry={RIVAL_UNIT_BOX_GEO}
          position={[0, 1.1, 0]}
          scale={[keepWidth + 4, 2.2, keepWidth + 4]}
          receiveShadow
        >
          <meshStandardMaterial color={curtainWallColor} roughness={0.9} metalness={0.08} />
        </mesh>
        <mesh
          geometry={RIVAL_UNIT_BOX_GEO}
          position={[0, 2.2 + keepHeight * 0.5, 0]}
          scale={[keepWidth, keepHeight, keepWidth * 0.88]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color={keepWallToneHex} roughness={0.82} metalness={0.1} />
        </mesh>
        <mesh
          geometry={RIVAL_PYRAMID_ROOF_GEO}
          position={[0, 2.2 + keepHeight + 3.4, 0]}
          rotation={[0, Math.PI * 0.25, 0]}
          scale={[keepWidth * 0.85, 6.8 + cityLevel * 0.9, keepWidth * 0.85]}
          castShadow
        >
          <meshStandardMaterial color={keepRoofToneHex} roughness={0.64} metalness={0.18} />
        </mesh>
        {layoutPlan.wallSegments.map((seg) => (
          <mesh
            key={seg.id}
            geometry={RIVAL_UNIT_BOX_GEO}
            position={[seg.x, seg.height * 0.5, seg.z]}
            rotation={[0, seg.rotationY, 0]}
            scale={[2.1, seg.height, seg.length]}
          >
            <meshStandardMaterial color={curtainWallColor} roughness={0.9} metalness={0.06} />
          </mesh>
        ))}
      </group>
    );
  }

  return (
    <group ref={rootGroupRef} position={position} name={`rival_city_living_aura_${livingProfile.archStyle}_lv${cityLevel}`}>
      {/* لایه هسته (Core LOD): تالار مرکزی Lv.1-5، بناهای مدنی، برج‌های دفاعی، بنای نمادین و دیوارهای حائل */}
      <group name="rival_city_core_layer">
        {coreStructures.map((slot) => (
          <RivalCityKitStructureSlot
            key={slot.id}
            archStyle={livingProfile.archStyle}
            slot={slot}
            biomeTintHex={livingProfile.biomeTintHex}
            nightLanternHex={livingProfile.nightLanternHex}
            nightIntensity={nightIntensity}
            snowRoofBlend01={snowRoofBlend01}
          />
        ))}
        {layoutPlan.wallSegments.map((seg) => (
          <mesh
            key={seg.id}
            geometry={RIVAL_UNIT_BOX_GEO}
            position={[seg.x, seg.height * 0.5, seg.z]}
            rotation={[0, seg.rotationY, 0]}
            scale={[2.1, seg.height, seg.length]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial color={curtainWallColor} roughness={0.88} metalness={0.08} />
          </mesh>
        ))}
      </group>

      {/* لایه محلات مسکونی (District LOD): حلقه‌های منازل شهر رقیب که از Lv.1 تا Lv.5 گسترش می‌یابند */}
      <group ref={districtGroupRef} name="rival_city_district_layer">
        {districtStructures.map((slot) => (
          <RivalCityKitStructureSlot
            key={slot.id}
            archStyle={livingProfile.archStyle}
            slot={slot}
            biomeTintHex={livingProfile.biomeTintHex}
            nightLanternHex={livingProfile.nightLanternHex}
            nightIntensity={nightIntensity}
            snowRoofBlend01={snowRoofBlend01}
          />
        ))}
      </group>

      {/* لایه جزئیات محیطی (Detail LOD - در فواصل دور پنهان می‌شود): درختان، مشعل‌های سنگی کم‌ارتفاع و ذرات زیست‌بوم */}
      <group ref={minorPropsGroupRef} name="rival_city_minor_props_layer">
        {detailStructures.map((slot) => (
          <RivalCityKitStructureSlot
            key={slot.id}
            archStyle={livingProfile.archStyle}
            slot={slot}
            biomeTintHex={livingProfile.biomeTintHex}
            nightLanternHex={livingProfile.nightLanternHex}
            nightIntensity={nightIntensity}
            snowRoofBlend01={snowRoofBlend01}
          />
        ))}

        {/* مشعل‌ها و فانوس‌های سنگی کوتاه و مستحکم پیرامون میدان شهر */}
        {lanternPositions.map((lPos, idx) => (
          <group key={`rival_lantern_${idx}`} position={lPos}>
            <mesh geometry={RIVAL_CITY_BRAZIER_BASE_GEO} position={[0, 0.58, 0]} castShadow receiveShadow>
              <meshStandardMaterial color={curtainWallColor} roughness={0.86} metalness={0.12} />
            </mesh>
            <mesh geometry={RIVAL_CITY_LANTERN_ORB_GEO} position={[0, 1.48, 0]}>
              <meshStandardMaterial
                ref={idx === 0 ? lanternOrbMatRef : undefined}
                color={livingProfile.nightLanternHex}
                emissive={livingProfile.nightLanternHex}
                emissiveIntensity={0.42 + nightIntensity * 2.1}
                roughness={0.25}
                toneMapped={false}
              />
            </mesh>
          </group>
        ))}

        {/* ذرات و جلوه‌های محیطی ویژه زیست‌بوم و فعالیت شهر بومی */}
        {moteSeeds.map((m, idx) => (
          <mesh
            key={`rival_mote_${idx}`}
            ref={(el) => {
              moteRefs.current[idx] = el;
            }}
            geometry={RIVAL_CITY_MOTE_GEO}
            position={[m.baseX, m.baseY, m.baseZ]}
            scale={m.scale}
          >
            <meshBasicMaterial
              color={moteColorHex}
              transparent
              opacity={isSmokeActivity ? 0.45 : 0.78}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>

      {/* لایه شهروندان و نگهبانان استایلایز (Citizens LOD - در فواصل دور پنهان می‌شود) */}
      <group ref={citizensGroupRef} name="rival_city_citizens_layer">
        {citizenSeeds.map((spec, idx) => (
          <group
            key={`rival_citizen_${idx}`}
            ref={(el) => {
              citizenRefs.current[idx] = el;
            }}
            position={[spec.orbitRadius, 0, 0]}
          >
            {/* سایه دیسکی نرم زیر پای شهروند */}
            <mesh geometry={RIVAL_CITY_SHADOW_DISC_GEO} position={[0, 0.14, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <meshBasicMaterial color="#090d16" transparent opacity={0.42} depthWrite={false} />
            </mesh>
            {/* دامن تنپوش پهن */}
            <mesh geometry={RIVAL_CITY_CITIZEN_SKIRT_GEO} position={[0, 0.85, 0]} castShadow>
              <meshStandardMaterial color={cloakToneHex} roughness={0.84} metalness={0.06} />
            </mesh>
            {/* بالاتنه تنپوش رنگارنگ */}
            <mesh geometry={RIVAL_CITY_CITIZEN_TUNIC_GEO} position={[0, 1.85, 0]} castShadow>
              <meshStandardMaterial
                color={spec.isPatrol ? livingProfile.nightLanternHex : livingProfile.biomeTintHex}
                roughness={0.74}
                metalness={spec.isPatrol ? 0.25 : 0.08}
              />
            </mesh>
            {/* ردای شانه */}
            <mesh geometry={RIVAL_CITY_CITIZEN_MANTLE_GEO} position={[0, 2.4, 0]} castShadow>
              <meshStandardMaterial color={cloakToneHex} roughness={0.8} metalness={spec.isPatrol ? 0.3 : 0.06} />
            </mesh>
            {/* سر با رنگ پوست گرم */}
            <mesh geometry={RIVAL_CITY_CITIZEN_HEAD_GEO} position={[0, 3.18, 0]} castShadow>
              <meshStandardMaterial color="#f1d5b8" roughness={0.62} />
            </mesh>
            {/* کلاه / کلاه‌خود نگهبان */}
            <mesh geometry={RIVAL_CITY_CITIZEN_CAP_GEO} position={[0, 3.42, -0.05]} castShadow>
              <meshStandardMaterial
                color={spec.isPatrol ? '#94a3b8' : '#3f2e21'}
                roughness={spec.isPatrol ? 0.38 : 0.86}
                metalness={spec.isPatrol ? 0.6 : 0.04}
              />
            </mesh>
            {/* سپر گرد کوچک برای نگهبان گشت‌زن (جایگزین نیزه بلند عمودی) */}
            {spec.isPatrol && (
              <mesh
                geometry={RIVAL_CITY_PATROL_SHIELD_GEO}
                position={[-1.05, 1.85, 0.35]}
                rotation={[0, -0.45, Math.PI / 2]}
                castShadow
              >
                <meshStandardMaterial
                  color={livingProfile.nightLanternHex}
                  metalness={0.48}
                  roughness={0.36}
                />
              </mesh>
            )}
          </group>
        ))}
      </group>
    </group>
  );
};

interface VillageSceneProps {
  saveId?: string;
  planetId: string;
  seedSkin: SeedSkin;
  population: number;
  soldierCount: number;
  race?: string;
  planetRaceId?: string;
  playerLevel: number;
  gameYear?: number;
  houseUpgradeLevel: number;
  planetName: string;
  energy: number;
  wisdom: number;
  recentCardHistory: RecentCardChoice[];
  builtPlots: VillagePlotState[];
  freshPlotIds: ReadonlySet<string>;
  nativeCityStatuses?: Record<string, NativeCityRelationStatus>;
  clearedDungeons: string[];
  dungeonProgress: Record<string, number>;
  dungeonThreatStates: Record<string, DungeonThreatSnapshot>;
  raidMonsters: WorldRaidMonster[];
  marchingArmies: MarchingArmySpec[];
  nearestCityNameByDungeonId: Record<string, string>;
  tamedBeastKeys: ReadonlySet<string>;
  prefersReducedMotion: boolean;
  nightIntensity: number;
  selectedBuildingId: string | null;
  selectedPlotId: string | null;
  selectedCitizenId: string | null;
  selectedCreature: SelectedCreatureInfo | null;
  selectedCreaturePosRef: React.MutableRefObject<THREE.Vector3 | null>;
  moveCommand: MoveCommand | null;
  resetCameraNonce: number;
  focusHellGateNonce: number;
  focusWorldPoint: { x: number; z: number; nonce: number } | null;
  focusTargetRequest?: {
    targetPos: readonly [number, number, number];
    zoomDistance?: number;
    nonce: number;
  } | null;
  isHellModeActive: boolean;
  activeHellLayer: HellLayerSpec | null;
  previewHellLayer: HellLayerSpec;
  unlockedHellLayer: number;
  clearedHellLayers: number[];
  graphicsQuality: GraphicsQuality;
  planetStage: number;
  activeDaoManifestations: DaoLawDefinition[];
  heroAvatarDaoLaw?: DaoLawDefinition | null;
  totalAvatarsManifested?: number;
  worldViewportMode?: 'city' | 'planet';
  onWorldViewportModeChange?: (mode: 'city' | 'planet') => void;
  onSelectBuilding: (building: BuildingSpec) => void;
  onSelectEmptyPlot: (plot: EmptyPlotSpec) => void;
  onSelectWorkplace?: (buildingKey: string) => void;
  onEnterBuildingInterior?: (target: {
    workshopId: string;
    buildingKind: string;
    workshopLevel: number;
    titleFa?: string;
  }) => void;
  citizenLevels?: Record<string, number>;
  onBiomeAiSnapshot?: (snapshot: PlanetaryBiomeAiState) => void;
  onSelectCitizen: (info: SelectedCitizenInfo) => void;
  onCitizenStatusSync: (id: string, status: string) => void;
  onSelectCreature: (creature: SelectedCreatureInfo | null) => void;
  onSelectNativeCity: (city: NativeCitySpec) => void;
  onSelectDungeon: (dungeon: DungeonSpec) => void;
  onSelectRaidMonster: (monster: WorldRaidMonster) => void;
  onMarchingArmyPhaseComplete: (armyId: string, phase: MarchingArmySpec['phase']) => void;
  onSelectMarchingArmy: (army: MarchingArmySpec, pos: { x: number; z: number }) => void;
  onDungeonPlacementsReady: (placements: WorldDungeonPlacement[]) => void;
  onNativeCityPlacementsReady: (placements: WorldCityPlacement[]) => void;
  onIranShahrMonumentPlacementsReady?: (
    placements: Partial<Record<string, { x: number; y: number; z: number }>>,
  ) => void;
  onOpenTameModal: (target: TameableBeastTarget) => void;
  onActivateHellRift: () => void;
  onChallengeHellLayer: (layer: HellLayerSpec) => void;
  onDayNightHudSync: (state: DayNightHudState) => void;
  focusSkyWonderNonce: number;
  focusUnderwaterNonce: number;
  hiredMercenaryIds: ReadonlySet<string>;
  onOpenBlackHoleMission: () => void;
  onSelectSkyCity: (cityName: string) => void;
  onSelectMercenary: (squad: MercenarySquadInfo) => void;
  onUnderwaterHubsReady: (hubs: ReadonlyArray<UnderwaterHubPlacement>) => void;
  cameraTelemetryRef: React.MutableRefObject<MinimapCameraTelemetry>;
  language?: AppLanguage;
  season?: GameSeasonId;
  moralePct?: number;
  activeDecreeId?: CityPolicyDecreeId;
  happiness?: number;
  taxRate?: number;
  martialLawActive?: boolean;
  festivalActive?: boolean;
  securityLevel?: number;
  guardPatrolCount?: number;
  watchtowerCount?: number;
  activeGangCount?: number;
  diplomacySnapshot?: WorldDiplomacySnapshot;
  thermalProfile: ThermalProfileConfig;
  shadowLightsRef: React.MutableRefObject<THREE.DirectionalLight[]>;
  godRaysRuntimeRef?: React.MutableRefObject<GodRaysRuntimeRef>;
  atmosphereRuntimeRef?: React.MutableRefObject<AtmosphereRuntimeCalibrationRef>;
  isPostProcessingActive?: boolean;
  preferAgx?: boolean;
  isModalOverlayOpen?: boolean;
  isIranShahrActive?: boolean;
  worldObstaclesRef?: React.MutableRefObject<ReadonlyArray<CollisionCircle>>;
  sensorySignalRef?: React.MutableRefObject<SensoryFeedbackSignal | null>;
  sensorySignal?: SensoryFeedbackSignal | null;
  isBuildPlacementMode?: boolean;
  hasEnoughResourcesForBuild?: boolean;
  onPlacementFeedback?: (feedback: {
    messageFa: string;
    tone: 'info' | 'success' | 'warning';
    haptic: 'tap' | 'confirm' | 'warning';
  }) => void;
  townHallLevel?: number;
  builtProfessionWorkplaces?: readonly string[];
  onSelectTownHall?: () => void;
  isTerraformingActive: boolean;
  terraformingRuntimeRef: React.MutableRefObject<PlanetTerraformingRuntime>;
  terraformingActiveTool: SculptToolId;
  terraformingBiomeTool: BiomeSculptToolId;
  terraformingFluidStateRef: React.MutableRefObject<FluidHazardHeightfieldState>;
  terraformingBiomeFieldRef: React.MutableRefObject<BiomeSculptFieldState>;
  terraformingInteractionMode: PlanetTerraformingInteractionMode;
  terraformingBrushRadius: number;
  terraformingBrushStrength: number;
  terraformingZenMode: boolean;
  terraformingZenOrbitPaused: boolean;
  terraformingAudioMuted: boolean;
  terraformingTerrainVersion: number;
  onTerraformingSculpted: () => void;
  onTerraformingBiomeSculptResult: (result: {
    readonly modified: boolean;
    readonly blockedBySafeZone: boolean;
    readonly feedbackFa: string | null;
    readonly climateLabelFa: string;
    readonly undoCount: number;
  }) => void;
  onTerraformingHazardBatch?: (cells: ReadonlyArray<BiomeSculptHazardBatchCell>) => void;
  onTerraformingClimateMetricsUpdate: (metrics: LiveTerraformingClimateMetrics) => void;
  onTerraformingTerrainSynced: (version: number) => void;
}

const VillageScene: React.FC<VillageSceneProps> = ({
  saveId,
  planetId,
  seedSkin,
  population,
  soldierCount,
  race,
  planetRaceId,
  playerLevel,
  gameYear,
  houseUpgradeLevel,
  planetName,
  energy,
  wisdom,
  recentCardHistory,
  builtPlots,
  freshPlotIds,
  nativeCityStatuses,
  clearedDungeons,
  dungeonProgress,
  dungeonThreatStates,
  raidMonsters,
  marchingArmies,
  nearestCityNameByDungeonId,
  tamedBeastKeys,
  prefersReducedMotion,
  nightIntensity,
  selectedBuildingId,
  selectedPlotId,
  selectedCitizenId,
  selectedCreature,
  selectedCreaturePosRef,
  moveCommand,
  resetCameraNonce,
  focusHellGateNonce,
  focusWorldPoint,
  focusTargetRequest = null,
  isHellModeActive,
  activeHellLayer,
  previewHellLayer,
  unlockedHellLayer,
  clearedHellLayers,
  graphicsQuality,
  planetStage,
  activeDaoManifestations,
  heroAvatarDaoLaw = null,
  totalAvatarsManifested = 0,
  worldViewportMode = 'city',
  onWorldViewportModeChange,
  onSelectBuilding,
  onSelectEmptyPlot,
  onSelectWorkplace,
  onEnterBuildingInterior,
  citizenLevels,
  onBiomeAiSnapshot,
  onSelectCitizen,
  onCitizenStatusSync,
  onSelectCreature,
  onSelectNativeCity,
  onSelectDungeon,
  onSelectRaidMonster,
  onMarchingArmyPhaseComplete,
  onSelectMarchingArmy,
  onDungeonPlacementsReady,
  onNativeCityPlacementsReady,
  onIranShahrMonumentPlacementsReady,
  onOpenTameModal,
  onActivateHellRift,
  onChallengeHellLayer,
  onDayNightHudSync,
  focusSkyWonderNonce,
  focusUnderwaterNonce,
  hiredMercenaryIds,
  onOpenBlackHoleMission,
  onSelectSkyCity,
  onSelectMercenary,
  onUnderwaterHubsReady,
  cameraTelemetryRef,
  language = 'fa',
  season = 'spring',
  moralePct = 70,
  activeDecreeId = 'balanced_tax',
  happiness,
  taxRate,
  martialLawActive,
  festivalActive,
  securityLevel,
  guardPatrolCount = 6,
  watchtowerCount = 2,
  activeGangCount = 0,
  diplomacySnapshot,
  thermalProfile,
  shadowLightsRef,
  godRaysRuntimeRef,
  atmosphereRuntimeRef,
  isPostProcessingActive = false,
  preferAgx = false,
  isModalOverlayOpen = false,
  isIranShahrActive = false,
  worldObstaclesRef,
  sensorySignalRef,
  sensorySignal = null,
  isBuildPlacementMode = false,
  hasEnoughResourcesForBuild = true,
  onPlacementFeedback,
  townHallLevel,
  builtProfessionWorkplaces,
  onSelectTownHall,
  isTerraformingActive,
  terraformingRuntimeRef,
  terraformingActiveTool,
  terraformingBiomeTool,
  terraformingFluidStateRef,
  terraformingBiomeFieldRef,
  terraformingInteractionMode,
  terraformingBrushRadius,
  terraformingBrushStrength,
  terraformingZenMode,
  terraformingZenOrbitPaused,
  terraformingAudioMuted,
  terraformingTerrainVersion,
  onTerraformingSculpted,
  onTerraformingBiomeSculptResult,
  onTerraformingHazardBatch,
  onTerraformingClimateMetricsUpdate,
  onTerraformingTerrainSynced,
}) => {
  const effectiveHappiness = happiness ?? moralePct;
  const effectiveTaxRate =
    taxRate ??
    (activeDecreeId === 'heavy_tax'
      ? 75
      : activeDecreeId === 'martial_law'
        ? 50
        : activeDecreeId === 'light_tax'
          ? 10
          : activeDecreeId === 'free_trade'
            ? 20
            : activeDecreeId === 'science_subsidy'
              ? 25
              : 30);
  const effectiveMartialLaw = martialLawActive ?? activeDecreeId === 'martial_law';
  const effectiveFestival = festivalActive ?? activeDecreeId === 'light_tax';
  const moodVisual = useMemo(
    () =>
      resolveCitizenMoodVisuals({
        happiness: effectiveHappiness,
        taxRate: effectiveTaxRate,
        martialLawActive: effectiveMartialLaw,
        festivalActive: effectiveFestival,
      }),
    [effectiveHappiness, effectiveTaxRate, effectiveMartialLaw, effectiveFestival],
  );
  const effectiveSecurityLevel =
    typeof securityLevel === 'number' && Number.isFinite(securityLevel)
      ? securityLevel
      : activeGangCount >= 2
        ? 25
        : activeGangCount === 1
          ? 45
          : effectiveMartialLaw
            ? 85
            : Math.max(
                0,
                Math.min(100, Math.round(62 + (moralePct - 60) * 0.4 + (guardPatrolCount - 6) * 4)),
              );
  const effectiveCityLevel = Math.max(1, Math.floor(houseUpgradeLevel || playerLevel || 1));
  const isNightActive = nightIntensity >= 0.35;
  const securityVisual = useMemo(
    () =>
      resolveCitySecurityVisuals({
        securityLevel: effectiveSecurityLevel,
        martialLawActive: effectiveMartialLaw,
        cityLevel: effectiveCityLevel,
        isNight: isNightActive,
      }),
    [effectiveSecurityLevel, effectiveMartialLaw, effectiveCityLevel, isNightActive],
  );
  const reactiveProfile = useMemo(
    () => computeReactivePlanetProfile(energy, wisdom, population, recentCardHistory),
    [energy, wisdom, population, recentCardHistory],
  );
  const stageVisualProfile = useMemo(
    () => getPlanetStageVisualProfile(planetStage, graphicsQuality),
    [planetStage, graphicsQuality],
  );
  const [cityPlacements, setCityPlacements] = useState<WorldCityPlacement[]>([]);
  const onNativeCityPlacementsReadyRef = useRef(onNativeCityPlacementsReady);
  onNativeCityPlacementsReadyRef.current = onNativeCityPlacementsReady;
  const lastForwardedCitiesRef = useRef<WorldCityPlacement[]>([]);
  const rivalCityCenters = useMemo(
    () =>
      cityPlacements
        .filter((c) => !c.isPlayerCity)
        .map((c) => ({ x: c.x, z: c.z })),
    [cityPlacements],
  );
  const handleCityPlacementsReady = useCallback((cities: WorldCityPlacement[]) => {
    setCityPlacements((prev) => (areCityPlacementsEqual(prev, cities) ? prev : cities));
    if (!areCityPlacementsEqual(lastForwardedCitiesRef.current, cities)) {
      lastForwardedCitiesRef.current = cities;
      onNativeCityPlacementsReadyRef.current(cities);
    }
  }, []);
  const [landmarkObstacles, setLandmarkObstacles] = useState<CollisionCircle[]>([]);
  const handleLandmarkObstaclesReady = useCallback((obs: CollisionCircle[]) => {
    setLandmarkObstacles((prev) => (areCollisionCirclesEqual(prev, obs) ? prev : obs));
  }, []);
  const [scatterObstacles, setScatterObstacles] = useState<CollisionCircle[]>([]);
  const handleScatterObstaclesReady = useCallback((obs: CollisionCircle[]) => {
    setScatterObstacles((prev) => (areCollisionCirclesEqual(prev, obs) ? prev : obs));
  }, []);
  const biomeProfile = useMemo(() => resolveBiomeProfile(seedSkin), [seedSkin]);
  const archStylePalette = useMemo(
    () =>
      resolveArchitecturalStylePalette({
        biome: `${biomeProfile.theme}_${seedSkin.id}_${seedSkin.category || ''}`,
        raceId: planetRaceId || race,
      }),
    [biomeProfile.theme, seedSkin.id, seedSkin.category, planetRaceId, race],
  );
  const seasonAtmosphereSnapshot = useMemo(
    () => evaluateNightSunsetSnowAtmosphere({ timeOfDay01: 0.5, season }),
    [season],
  );
  const effectiveOceanLevel =
    biomeProfile.oceanLevel + (activeHellLayer ? (activeHellLayer.layerNumber === 8 ? 2.4 : 1.1) : 0);

  // اعتبارسنجی ارتفاع زمین برای دهکده بازیکن، کوه آتشفشان، دروازه جهنم و تایتان‌های یخی (جلوگیری کامل از ساخت در آب)
  const basePlayerVillagePos = useMemo(
    () =>
      findSafeDryLandPosition(PLAYER_VILLAGE_BASE_X, PLAYER_VILLAGE_BASE_Z, biomeProfile, {
        footprintRadius: 72,
        minClearance: 6.5,
        maxSlopeDelta: 11,
        waterLevelOverride: effectiveOceanLevel,
      }),
    [biomeProfile, effectiveOceanLevel],
  );

  // پهنه‌ی زنده ۵۰ فاز ترافرمینگ متمرکز بر پیرامون شهر بازیکن (با ناحیه امن مرکزی برای حفظ بنای مرکز)
  const surfaceTerraformingArena = useMemo(
    () =>
      createPlanetSurfaceTerraformingArenaConfig(
        basePlayerVillagePos.x,
        basePlayerVillagePos.z,
      ),
    [basePlayerVillagePos.x, basePlayerVillagePos.z],
  );

  const getBaseBiomeGroundY = useCallback(
    (x: number, z: number) => getTerrainHeight(x, z, biomeProfile),
    [biomeProfile],
  );

  const getBiomeGroundY = useCallback(
    (x: number, z: number) => {
      const baseY = getTerrainHeight(x, z, biomeProfile);
      if (isHellModeActive) return baseY;
      const deltaY = samplePlanetTerrainHeightOffset(
        terraformingRuntimeRef.current.grid,
        x,
        z,
        WORLD_SIZE,
        undefined,
        undefined,
        surfaceTerraformingArena,
      );
      return computeBuildingFoundationElevation(baseY, deltaY);
    },
    // Re-evaluate foundation elevation cleanly whenever live terraforming updates terrain height
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      biomeProfile,
      isHellModeActive,
      surfaceTerraformingArena,
      terraformingRuntimeRef,
      terraformingTerrainVersion,
    ],
  );
  const getBiomeWeights = useCallback(
    (x: number, z: number) => getBiomeWeightsAt(x, z, biomeProfile),
    [biomeProfile],
  );

  const findSafeDryLand = useCallback(
    (
      targetX: number,
      targetZ: number,
      footprintRadius: number,
      avoidPoints?: ReadonlyArray<{ x: number; z: number; minDistance: number }>,
    ) => {
      const spot = findSafeDryLandPosition(targetX, targetZ, biomeProfile, {
        footprintRadius,
        minClearance: 6.0,
        waterLevelOverride: effectiveOceanLevel,
        avoidPoints,
      });
      if (isHellModeActive) return spot;
      const deltaY = samplePlanetTerrainHeightOffset(
        terraformingRuntimeRef.current.grid,
        spot.x,
        spot.z,
        WORLD_SIZE,
        undefined,
        undefined,
        surfaceTerraformingArena,
      );
      return {
        x: spot.x,
        y: computeBuildingFoundationElevation(spot.y, deltaY),
        z: spot.z,
      };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      biomeProfile,
      effectiveOceanLevel,
      isHellModeActive,
      surfaceTerraformingArena,
      terraformingRuntimeRef,
      terraformingTerrainVersion,
    ],
  );

  const playerVillagePos = useMemo(() => {
    if (isHellModeActive) return basePlayerVillagePos;
    const deltaY = samplePlanetTerrainHeightOffset(
      terraformingRuntimeRef.current.grid,
      basePlayerVillagePos.x,
      basePlayerVillagePos.z,
      WORLD_SIZE,
      undefined,
      undefined,
      surfaceTerraformingArena,
    );
    return {
      x: basePlayerVillagePos.x,
      y: computeBuildingFoundationElevation(basePlayerVillagePos.y, deltaY),
      z: basePlayerVillagePos.z,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    basePlayerVillagePos,
    isHellModeActive,
    surfaceTerraformingArena,
    terraformingRuntimeRef,
    terraformingTerrainVersion,
  ]);

  const volcanoPos = useMemo(
    () =>
      findSafeDryLandPosition(VOLCANO_POS_X, VOLCANO_POS_Z, biomeProfile, {
        footprintRadius: 110,
        minClearance: 5.0,
        maxHeight: SNOW_LINE_HEIGHT + 24,
        maxSlopeDelta: 24,
        waterLevelOverride: effectiveOceanLevel,
        avoidPoints: [{ x: playerVillagePos.x, z: playerVillagePos.z, minDistance: 280 }],
      }),
    [biomeProfile, effectiveOceanLevel, playerVillagePos.x, playerVillagePos.z],
  );

  const hellGateFocusPos = useMemo(
    () =>
      findSafeDryLandPosition(HELL_GATE_WORLD_X, HELL_GATE_WORLD_Z, biomeProfile, {
        footprintRadius: 60,
        minClearance: 6.0,
        waterLevelOverride: effectiveOceanLevel,
        avoidPoints: [{ x: playerVillagePos.x, z: playerVillagePos.z, minDistance: 240 }],
      }),
    [biomeProfile, effectiveOceanLevel, playerVillagePos.x, playerVillagePos.z],
  );

  const isHellMode = isHellModeActive;
  const isOrbitalPlanetMode = !isHellMode && worldViewportMode === 'planet';
  const viewportModeRef = useRef<'city' | 'planet'>(worldViewportMode);
  const onWorldViewportModeChangeRef = useRef(onWorldViewportModeChange);
  onWorldViewportModeChangeRef.current = onWorldViewportModeChange;
  const orbitalPlanetGlobeGroupRef = useRef<THREE.Group | null>(null);
  const orbitalPlanetCloudMeshRef = useRef<THREE.Mesh | null>(null);
  const controlsRef = useRef<React.ComponentRef<typeof MapControls> | null>(null);
  const initializedCameraUuidRef = useRef<string | null>(null);
  const flyToRef = useRef<CinematicFlightState>(createCinematicFlightState());


  const prevIsHellModeRef = useRef(isHellMode);
  const focusTargetRef = useRef<{ x: number; z: number }>({
    x: isHellMode ? 0 : playerVillagePos.x,
    z: isHellMode ? -25 : playerVillagePos.z,
  });
  const isFollowingCreature = Boolean(selectedCreature);
  const isCreatureLocked = !isHellMode && isFollowingCreature;
  const isApproachingCreatureRef = useRef(false);
  const isReturningOverviewRef = useRef(false);
  const lastFollowedCreatureIdRef = useRef<string | null>(null);
  const returnOverviewTargetRef = useRef(new THREE.Vector3());
  const returnOverviewCamRef = useRef(new THREE.Vector3());
  const sunLightRef = useRef<THREE.DirectionalLight | null>(null);
  const fillLightRef = useRef<THREE.DirectionalLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const villagePointLightRef = useRef<THREE.PointLight | null>(null);
  const fogRef = useRef<THREE.Fog | null>(null);
  const waterAtmosphereRef = useRef<WaterAtmosphereRuntimeRef>({
    nightIntensity: 0,
    twilightPeak: 0,
    sunDirX: 0.55,
    sunDirY: 0.65,
    sunDirZ: 0.52,
    sunColor: new THREE.Color('#ffe4b5'),
    fogNear: 420,
    fogFar: 1680,
    fogColor: new THREE.Color('#9cc9e8'),
    windGain: 0,
  });
  const sensoryRenderStateRef = useRef(createSensoryRenderState());
  const dynamicWeatherStateRef = useRef(createDynamicWeatherState());
  const rawNightRef = useRef(0);
  const citizenInfluenceMapRef = useRef<SpatialInfluenceMapBuffer>(
    createSpatialInfluenceMapBuffer({ halfWorldExtent: 640, originX: 0, originZ: 0 }),
  );
  const citizenInfluenceSummaryRef = useRef<TacticalSectorSummaryOut>(
    createTacticalSectorSummaryOut(),
  );
  const livingTramplePointsRef = useRef<TramplePointBuffer>(createTramplePointBuffer());
  const citizenInfluenceSourcesScratchRef = useRef<SpatialInfluenceSource[]>([]);
  const sensorySignalPropRef = useRef<SensoryFeedbackSignal | null>(sensorySignal);
  sensorySignalPropRef.current = sensorySignal;
  const sensoryThermalTier: ThermalTier =
    thermalProfile.presetId === 'ultra_cool'
      ? 'hot'
      : thermalProfile.presetId === 'balanced'
        ? 'warm'
        : 'cool';
  const skyDomeGroupRef = useRef<THREE.Group | null>(null);
  const celestialSkyRuntimeRef = useRef(createCelestialNightSkyRuntime());
  const sunDiscRef = useRef<THREE.Mesh | null>(null);
  const sunDiscMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const orbitalRingGroupRef = useRef<THREE.Group | null>(null);
  const daoManifestationHostRef = useRef<THREE.Group | null>(null);
  const daoManifestationGroupRef = useRef<THREE.Group | null>(null);
  const daoAtmosphereShellRef = useRef<THREE.Mesh | null>(null);
  const daoAtmosphereShellMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const activeDaoManifestationsRef = useRef<DaoLawDefinition[]>(activeDaoManifestations);
  activeDaoManifestationsRef.current = activeDaoManifestations;

  const daoAtmosphereProfile = useMemo(
    () => computeDaoAtmosphereProfile(activeDaoManifestations),
    [activeDaoManifestations],
  );

  const daoAtmosphereShellGeo = useMemo(
    () => new THREE.SphereGeometry(DAO_MANIFESTATION_PLANET_RADIUS * 1.12, 24, 18),
    [],
  );

  // هندسه کره سه‌بعدی سیاره برای نمای مداری ('planet') با قاره‌ها، اقیانوس‌ها، کوهستان‌ها و کلاهک قطبی
  const orbitalPlanetGeometries = useMemo(() => {
    const segW = graphicsQuality === 'low' ? 32 : graphicsQuality === 'medium' ? 44 : 56;
    const segH = graphicsQuality === 'low' ? 24 : graphicsQuality === 'medium' ? 32 : 42;
    const baseRadius = DAO_MANIFESTATION_PLANET_RADIUS * 0.985;
    const landGeo = new THREE.SphereGeometry(baseRadius, segW, segH);
    const pos = landGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    const deepOceanCol = new THREE.Color(biomeProfile.oceanColor).lerp(new THREE.Color('#0c2d48'), 0.45);
    const shallowCol = new THREE.Color(biomeProfile.oceanColor).lerp(new THREE.Color('#38bdf8'), 0.25);
    const beachCol = new THREE.Color('#d6bc8b');
    const lowlandCol = new THREE.Color('#4d7c38').lerp(new THREE.Color(seedSkin.primaryColor), 0.16);
    const highlandCol = new THREE.Color('#3b5e2b').lerp(new THREE.Color(seedSkin.accentColor), 0.18);
    const desertCol = new THREE.Color('#c88a42');
    const rockCol = new THREE.Color('#6b7280');
    const snowCol = new THREE.Color('#f1f5f9');
    const cScratch = new THREE.Color();

    for (let i = 0; i < pos.count; i += 1) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const len = Math.max(0.0001, Math.hypot(vx, vy, vz));
      const nx = vx / len;
      const ny = vy / len;
      const nz = vz / len;

      const lat = Math.abs(ny);
      const sampleX = nx * 780 + nz * 260;
      const sampleZ = nz * 780 - nx * 260;
      const h = getTerrainHeight(sampleX, sampleZ, biomeProfile);
      const relH = h - biomeProfile.oceanLevel;
      const polarFactor = smoothstep(0.68, 0.9, lat);

      let disp = 0;
      if (polarFactor > 0.45) {
        disp = 4.5 + polarFactor * 4.0;
        cScratch.copy(rockCol).lerp(snowCol, smoothstep(0.45, 0.82, polarFactor));
      } else if (relH < -2.0) {
        disp = -3.2;
        cScratch.copy(deepOceanCol);
      } else if (relH < 1.2) {
        disp = -1.2;
        cScratch.copy(shallowCol);
      } else if (relH < 4.5) {
        disp = 1.4;
        cScratch.copy(beachCol).lerp(lowlandCol, smoothstep(1.2, 4.5, relH));
      } else if (relH < 24) {
        disp = 3.2 + (relH / 24) * 7.5;
        const desertBias = smoothstep(0.15, 0.65, biomeProfile.desertBias) * (1 - lat);
        cScratch
          .copy(lowlandCol)
          .lerp(highlandCol, smoothstep(4.5, 24, relH))
          .lerp(desertCol, desertBias * 0.55);
      } else {
        disp = 10.7 + Math.min(12, (relH - 24) * 0.32);
        cScratch.copy(rockCol).lerp(snowCol, smoothstep(26, 46, relH));
      }

      const finalR = baseRadius + disp;
      pos.setXYZ(i, nx * finalR, ny * finalR, nz * finalR);
      colors[i * 3] = cScratch.r;
      colors[i * 3 + 1] = cScratch.g;
      colors[i * 3 + 2] = cScratch.b;
    }

    landGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    pos.needsUpdate = true;
    landGeo.computeVertexNormals();

    const oceanGeo = new THREE.SphereGeometry(baseRadius + 0.6, segW, segH);
    const cloudGeo = new THREE.SphereGeometry(baseRadius + 16, Math.max(24, segW - 8), Math.max(18, segH - 6));
    const landBaseline = captureGeometryBaselineSnapshot(landGeo);
    return { landGeo, oceanGeo, cloudGeo, landBaseline, baseRadius };
  }, [biomeProfile, graphicsQuality, seedSkin.accentColor, seedSkin.primaryColor]);

  const vastTerrainGeoRef = useRef<THREE.BufferGeometry | null>(null);
  const vastTerrainBaselineRef = useRef<GeometryBaselineSnapshot | null>(null);
  const orbitalLandGeoRef = useRef<THREE.BufferGeometry | null>(null);
  const orbitalLandBaselineRef = useRef<GeometryBaselineSnapshot | null>(null);
  const isSculptDraggingRef = useRef<boolean>(false);
  const lastSculptStrokeMsRef = useRef<number>(0);
  const brushHoverRef = useRef<PlanetBrushHoverState>({
    visible: false,
    mode: 'city',
    worldX: 0,
    worldY: 0,
    worldZ: 0,
    normalX: 0,
    normalY: 1,
    normalZ: 0,
    isSculpting: false,
  });

  const handleVastTerrainGeometryReady = useCallback(
    (geo: THREE.BufferGeometry | null, baseline: GeometryBaselineSnapshot | null) => {
      vastTerrainGeoRef.current = geo;
      vastTerrainBaselineRef.current = baseline;
      if (geo && baseline) {
        terraformingRuntimeRef.current.geometryDirty = true;
      }
    },
    [terraformingRuntimeRef],
  );

  useEffect(() => {
    orbitalLandGeoRef.current = orbitalPlanetGeometries.landGeo;
    orbitalLandBaselineRef.current = orbitalPlanetGeometries.landBaseline;
    terraformingRuntimeRef.current.geometryDirty = true;
    return () => {
      orbitalLandGeoRef.current = null;
      orbitalLandBaselineRef.current = null;
      daoAtmosphereShellGeo.dispose();
      daoAtmosphereShellMatRef.current?.dispose();
      orbitalPlanetGeometries.landGeo.dispose();
      orbitalPlanetGeometries.oceanGeo.dispose();
      orbitalPlanetGeometries.cloudGeo.dispose();
    };
  }, [daoAtmosphereShellGeo, orbitalPlanetGeometries, terraformingRuntimeRef]);

  // Track active touch/pointer IDs so 2-finger pinch/rotate cleanly cancels single-finger brush strokes
  const activeSculptPointersRef = useRef<Set<number>>(new Set());
  const isBrushSculptActive =
    isTerraformingActive &&
    !terraformingZenMode &&
    !isHellMode &&
    terraformingInteractionMode === 'brush';

  // Declarative MapControls touch/mouse bindings so 1-finger sculpt & 2-finger rotate NEVER conflict
  const mapControlsTouches = useMemo(
    () =>
      isBrushSculptActive
        ? {
            ONE: -1 as unknown as THREE.TOUCH,
            TWO: THREE.TOUCH.DOLLY_ROTATE,
          }
        : {
            ONE: THREE.TOUCH.PAN,
            TWO: THREE.TOUCH.DOLLY_ROTATE,
          },
    [isBrushSculptActive],
  );
  const mapControlsMouseButtons = useMemo(
    () =>
      isBrushSculptActive
        ? {
            LEFT: -1 as unknown as THREE.MOUSE,
            MIDDLE: THREE.MOUSE.DOLLY,
            RIGHT: THREE.MOUSE.ROTATE,
          }
        : {
            LEFT: THREE.MOUSE.PAN,
            MIDDLE: THREE.MOUSE.DOLLY,
            RIGHT: THREE.MOUSE.ROTATE,
          },
    [isBrushSculptActive],
  );

  // Sync MapControls touch/mouse bindings imperatively as well for immediate mode transitions
  useEffect(() => {
    const controls = controlsRef.current as
      | (THREE.EventDispatcher & {
          enabled: boolean;
          touches?: { ONE: THREE.TOUCH; TWO: THREE.TOUCH };
          mouseButtons?: {
            LEFT: THREE.MOUSE;
            MIDDLE: THREE.MOUSE;
            RIGHT: THREE.MOUSE;
          };
        })
      | null;
    if (!controls) return;

    if (controls.touches) {
      controls.touches.ONE = mapControlsTouches.ONE;
      controls.touches.TWO = mapControlsTouches.TWO;
    }
    if (controls.mouseButtons) {
      controls.mouseButtons.LEFT = mapControlsMouseButtons.LEFT;
      controls.mouseButtons.MIDDLE = mapControlsMouseButtons.MIDDLE;
      controls.mouseButtons.RIGHT = mapControlsMouseButtons.RIGHT;
    }
  }, [mapControlsMouseButtons, mapControlsTouches]);

  // Track multi-touch pointer count & release sculpting reliably on pointerup/cancel or mode switch
  useEffect(() => {
    if (!isBrushSculptActive) {
      activeSculptPointersRef.current.clear();
      isSculptDraggingRef.current = false;
      brushHoverRef.current.visible = false;
      brushHoverRef.current.isSculpting = false;
      return;
    }
    const handleWindowDown = (e: PointerEvent) => {
      activeSculptPointersRef.current.add(e.pointerId);
      if (activeSculptPointersRef.current.size >= 2) {
        // 2-finger camera gesture detected -> cancel active single-finger sculpt immediately
        isSculptDraggingRef.current = false;
        brushHoverRef.current.isSculpting = false;
      }
    };
    const handleWindowRelease = (e: PointerEvent) => {
      activeSculptPointersRef.current.delete(e.pointerId);
      if (activeSculptPointersRef.current.size === 0 && isSculptDraggingRef.current) {
        isSculptDraggingRef.current = false;
        brushHoverRef.current.isSculpting = false;
      }
    };
    window.addEventListener('pointerdown', handleWindowDown, { passive: true });
    window.addEventListener('pointerup', handleWindowRelease, { passive: true });
    window.addEventListener('pointercancel', handleWindowRelease, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleWindowDown);
      window.removeEventListener('pointerup', handleWindowRelease);
      window.removeEventListener('pointercancel', handleWindowRelease);
    };
  }, [isBrushSculptActive]);

  const lastHazardSyncMsRef = useRef<number>(0);

  const applySculptAtUv = useCallback(
    (u: number, v: number, dtSec: number) => {
      const runtime = terraformingRuntimeRef.current;
      const fluidState = terraformingFluidStateRef.current;
      const biomeField = terraformingBiomeFieldRef.current;
      const grid = runtime.grid;
      const simSpanX = (grid.width - 1) * grid.cellSize;
      const simSpanZ = (grid.height - 1) * grid.cellSize;
      const simX = (Math.max(0, Math.min(1, u)) - 0.5) * simSpanX;
      const simZ = (Math.max(0, Math.min(1, v)) - 0.5) * simSpanZ;
      const brushSizeId: BiomeBrushSizeId =
        terraformingBrushRadius <= 1.45
          ? 'small'
          : terraformingBrushRadius <= 2.35
            ? 'medium'
            : 'large';
      const worldSpan = surfaceTerraformingArena.arenaSpan > 0 ? surfaceTerraformingArena.arenaSpan : 480;
      const villageCoreRadiusSim = surfaceTerraformingArena.safeZoneInnerRadius * (simSpanX / worldSpan);
      const sculptResult = applyBiomeSculptTool({
        grid,
        flow: runtime.flow,
        moisture: runtime.moisture,
        snow: runtime.snow,
        placementState: runtime.placementState,
        fluidState,
        biomeField,
        tool: terraformingBiomeTool,
        brushSize: brushSizeId,
        simX,
        simZ,
        strength: terraformingBrushStrength,
        deltaSec: dtSec,
        baselineHeight: runtime.baselineHeight,
        isLowQuality:
          graphicsQuality === 'low' || runtime.adaptiveQuality.currentTier === 'ultra_cool',
        prefersReducedMotion,
        safeZone: isOrbitalPlanetMode
          ? null
          : {
              villageCenterSimX: 0,
              villageCenterSimZ: 0,
              villageCoreRadiusSim,
            },
      });

      onTerraformingBiomeSculptResult({
        modified: sculptResult.modified,
        blockedBySafeZone: sculptResult.blockedBySafeZone,
        feedbackFa: sculptResult.feedbackFa,
        climateLabelFa: sculptResult.climateLabelFa,
        undoCount: sculptResult.undoCount,
      });

      if (sculptResult.modified) {
        runtime.geometryDirty = true;
        runtime.version += 1;
        const centerIdx = sculptResult.centerGz * grid.width + sculptResult.centerGx;
        const heightSpan = Math.max(1, grid.maxHeight - grid.minHeight);
        const elevNorm = Math.max(
          0,
          Math.min(1, (grid.heights[centerIdx] - grid.minHeight) / heightSpan),
        );
        const moisture01 = runtime.moisture.moisture[centerIdx] ?? 0.5;
        const tempC = biomeField.temperatureC[centerIdx] ?? 18;
        const slopeRaw = grid.slopes[centerIdx] ?? 0;
        const slopeDeg = Math.min(89, Math.max(0, Math.atan(Math.abs(slopeRaw)) * (180 / Math.PI)));
        const originEnergy = biomeField.originEnergyDensity[centerIdx] ?? 0;
        const isMagmaCell =
          terraformingBiomeTool === 'volcano' ||
          fluidState.magmaDepth[centerIdx] > 0.04 ||
          fluidState.magmaSourceRate[centerIdx] > 0;
        const hover = brushHoverRef.current;
        const outSensory = biomeField.scratchSensory;

        const aiSync = syncBiomeStrokeToTakvinAiZeroAlloc({
          worldX: hover.worldX,
          worldY: hover.worldY,
          worldZ: hover.worldZ,
          planetRadius: isOrbitalPlanetMode ? orbitalPlanetGeometries.baseRadius : 420,
          tool: terraformingBiomeTool,
          moisture01,
          tempC,
          elevationNorm01: elevNorm,
          slopeDeg,
          originEnergyDensity: originEnergy,
          isMagma: isMagmaCell,
          spatialTarget: biomeField.spatialPerceptionGrid,
          outCell: biomeField.spatialGridOut,
          outSensory,
        });
        if (sensorySignalRef && sensorySignalRef.current !== outSensory) {
          sensorySignalRef.current = outSensory;
        }
        const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (onTerraformingHazardBatch && nowMs - lastHazardSyncMsRef.current >= 90) {
          lastHazardSyncMsRef.current = nowMs;
          onTerraformingHazardBatch([
            {
              gx: aiSync.gx,
              gy: aiSync.gy,
              moisture: moisture01,
              isMagma: isMagmaCell,
              slopeDeg,
            },
          ]);
        }

        ensureTerraformingAudioBusContext();
        const cueKind =
          terraformingBiomeTool === 'spring' ||
          terraformingBiomeTool === 'lake_river' ||
          terraformingBiomeTool === 'hydraulic_erosion' ||
          terraformingBiomeTool === 'tropical' ||
          terraformingBiomeTool === 'origin_crystal'
            ? 'water_spring'
            : terraformingBiomeTool === 'canyon' || terraformingBiomeTool === 'desert'
              ? 'soil_dig'
              : 'soil_raise';
        playTerraformingTactileSfx(cueKind, {
          intensity: Math.min(1.4, terraformingBrushStrength * 0.6),
          prefersReducedMotion,
          mutedOverride: terraformingAudioMuted,
        });
        onTerraformingSculpted();
      }
    },
    [
      graphicsQuality,
      isOrbitalPlanetMode,
      onTerraformingBiomeSculptResult,
      onTerraformingHazardBatch,
      onTerraformingSculpted,
      orbitalPlanetGeometries.baseRadius,
      prefersReducedMotion,
      sensorySignalRef,
      surfaceTerraformingArena,
      terraformingAudioMuted,
      terraformingBiomeFieldRef,
      terraformingBiomeTool,
      terraformingBrushRadius,
      terraformingBrushStrength,
      terraformingFluidStateRef,
      terraformingRuntimeRef,
    ],
  );

  const handleCityTerrainPointerDown = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      if (!isBrushSculptActive || isOrbitalPlanetMode) {
        return;
      }
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (activeSculptPointersRef.current.size >= 2) return;

      const pt = event.point;
      const insideArena = worldXZToArenaUvInPlace(
        pt.x,
        pt.z,
        surfaceTerraformingArena,
        _sculptUvScratch,
      );
      if (!insideArena) return;

      event.stopPropagation();

      const hover = brushHoverRef.current;
      hover.visible = true;
      hover.mode = 'city';
      hover.worldX = pt.x;
      hover.worldY = pt.y;
      hover.worldZ = pt.z;
      if (event.face?.normal) {
        hover.normalX = event.face.normal.x;
        hover.normalY = event.face.normal.y;
        hover.normalZ = event.face.normal.z;
      } else {
        hover.normalX = 0;
        hover.normalY = 1;
        hover.normalZ = 0;
      }
      hover.isSculpting = true;
      isSculptDraggingRef.current = true;

      lastSculptStrokeMsRef.current = performance.now();
      // Immediate crisp single-tap sculpt impulse (raise mountain / dig valley / plant glowing spring)
      applySculptAtUv(_sculptUvScratch.u, _sculptUvScratch.v, 0.14);
    },
    [applySculptAtUv, isBrushSculptActive, isOrbitalPlanetMode, surfaceTerraformingArena],
  );

  const handleCityTerrainPointerMove = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      if (!isBrushSculptActive || isOrbitalPlanetMode) {
        return;
      }
      if (activeSculptPointersRef.current.size >= 2) {
        isSculptDraggingRef.current = false;
        brushHoverRef.current.isSculpting = false;
        return;
      }

      const pt = event.point;
      const insideArena = worldXZToArenaUvInPlace(
        pt.x,
        pt.z,
        surfaceTerraformingArena,
        _sculptUvScratch,
      );
      const hover = brushHoverRef.current;
      hover.visible = insideArena;
      hover.mode = 'city';
      hover.worldX = pt.x;
      hover.worldY = pt.y;
      hover.worldZ = pt.z;
      if (event.face?.normal) {
        hover.normalX = event.face.normal.x;
        hover.normalY = event.face.normal.y;
        hover.normalZ = event.face.normal.z;
      }

      if (
        !insideArena ||
        !isSculptDraggingRef.current ||
        BIOME_SCULPT_TOOLS[terraformingBiomeTool].isSingleTap
      ) {
        return;
      }
      event.stopPropagation();
      const nowMs = performance.now();
      const elapsedSec = Math.min(
        0.16,
        Math.max(0.025, (nowMs - lastSculptStrokeMsRef.current) / 1000),
      );
      if (nowMs - lastSculptStrokeMsRef.current < 24) return;
      lastSculptStrokeMsRef.current = nowMs;

      applySculptAtUv(_sculptUvScratch.u, _sculptUvScratch.v, elapsedSec);
    },
    [
      applySculptAtUv,
      isBrushSculptActive,
      isOrbitalPlanetMode,
      surfaceTerraformingArena,
      terraformingBiomeTool,
    ],
  );

  const handleSurfacePointerUp = useCallback(() => {
    if (!isSculptDraggingRef.current) return;
    isSculptDraggingRef.current = false;
    brushHoverRef.current.isSculpting = false;
  }, []);

  const handleSurfacePointerLeave = useCallback(() => {
    if (!isSculptDraggingRef.current) {
      brushHoverRef.current.visible = false;
    }
  }, []);

  const updateOrbitalHitUv = useCallback((event: ThreeEvent<PointerEvent>): boolean => {
    const globe = orbitalPlanetGlobeGroupRef.current;
    if (!globe) return false;
    _sculptInvMat4.copy(globe.matrixWorld).invert();
    _sculptLocalPoint.copy(event.point).applyMatrix4(_sculptInvMat4);
    const len = _sculptLocalPoint.length();
    if (len <= 1e-4) return false;

    const nx = _sculptLocalPoint.x / len;
    const ny = _sculptLocalPoint.y / len;
    const nz = _sculptLocalPoint.z / len;
    sphericalNormalToGridUvInPlace(nx, ny, nz, _sculptUvScratch);

    // Compute world-space outward normal for the 3D brush ring
    _sculptWorldNormal.set(nx, ny, nz).transformDirection(globe.matrixWorld).normalize();
    const hover = brushHoverRef.current;
    hover.visible = true;
    hover.mode = 'planet';
    hover.worldX = event.point.x;
    hover.worldY = event.point.y;
    hover.worldZ = event.point.z;
    hover.normalX = _sculptWorldNormal.x;
    hover.normalY = _sculptWorldNormal.y;
    hover.normalZ = _sculptWorldNormal.z;
    return true;
  }, []);

  const handleOrbitalSpherePointerDown = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      if (!isBrushSculptActive || !isOrbitalPlanetMode) {
        return;
      }
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (activeSculptPointersRef.current.size >= 2) return;
      if (!updateOrbitalHitUv(event)) return;
      event.stopPropagation();

      brushHoverRef.current.isSculpting = true;
      isSculptDraggingRef.current = true;
      lastSculptStrokeMsRef.current = performance.now();
      applySculptAtUv(_sculptUvScratch.u, _sculptUvScratch.v, 0.14);
    },
    [applySculptAtUv, isBrushSculptActive, isOrbitalPlanetMode, updateOrbitalHitUv],
  );

  const handleOrbitalSpherePointerMove = useCallback(
    (event: ThreeEvent<PointerEvent>) => {
      if (!isBrushSculptActive || !isOrbitalPlanetMode) {
        return;
      }
      if (activeSculptPointersRef.current.size >= 2) {
        isSculptDraggingRef.current = false;
        brushHoverRef.current.isSculpting = false;
        return;
      }
      if (!updateOrbitalHitUv(event)) return;
      if (!isSculptDraggingRef.current || BIOME_SCULPT_TOOLS[terraformingBiomeTool].isSingleTap) {
        return;
      }
      event.stopPropagation();

      const nowMs = performance.now();
      const elapsedSec = Math.min(
        0.16,
        Math.max(0.025, (nowMs - lastSculptStrokeMsRef.current) / 1000),
      );
      if (nowMs - lastSculptStrokeMsRef.current < 24) return;
      lastSculptStrokeMsRef.current = nowMs;

      applySculptAtUv(_sculptUvScratch.u, _sculptUvScratch.v, elapsedSec);
    },
    [
      applySculptAtUv,
      isBrushSculptActive,
      isOrbitalPlanetMode,
      terraformingBiomeTool,
      updateOrbitalHitUv,
    ],
  );

  const activeDaoIdsKey = useMemo(
    () => activeDaoManifestations.map((law) => law.id).join(','),
    [activeDaoManifestations],
  );

  useEffect(() => {
    const host = daoManifestationHostRef.current;
    if (!host) return;

    const builtGroup = buildDaoManifestationGroup(
      activeDaoManifestationsRef.current,
      DAO_MANIFESTATION_PLANET_RADIUS,
    );
    host.add(builtGroup);
    daoManifestationGroupRef.current = builtGroup;

    return () => {
      host.remove(builtGroup);
      if (daoManifestationGroupRef.current === builtGroup) {
        daoManifestationGroupRef.current = null;
      }
      disposeDaoManifestationGroup(builtGroup);
    };
  }, [activeDaoIdsKey]);

  const visualEvolutionHostRef = useRef<THREE.Group | null>(null);
  const visualEvolutionGroupRef = useRef<THREE.Group | null>(null);
  const visualEvolutionProfile = useMemo(
    () =>
      computeVisualEvolution3DProfile({
        evolutionStage: planetStage,
        population,
        activeLaws: activeDaoManifestations,
      }),
    [planetStage, population, activeDaoManifestations],
  );
  const visualEvolutionProfileRef = useRef(visualEvolutionProfile);
  visualEvolutionProfileRef.current = visualEvolutionProfile;

  const visualEvolutionSignatureKey = `${visualEvolutionProfile.tier}_${visualEvolutionProfile.settlementCount}_${visualEvolutionProfile.beaconGlowHex}`;

  useEffect(() => {
    const host = visualEvolutionHostRef.current;
    if (!host) return;

    const builtGroup = buildVisualEvolutionGroup(
      visualEvolutionProfileRef.current,
      DAO_MANIFESTATION_PLANET_RADIUS,
    );
    host.add(builtGroup);
    visualEvolutionGroupRef.current = builtGroup;

    return () => {
      host.remove(builtGroup);
      if (visualEvolutionGroupRef.current === builtGroup) {
        visualEvolutionGroupRef.current = null;
      }
      disposeVisualEvolutionGroup(builtGroup);
    };
  }, [visualEvolutionSignatureKey]);

  const daoDomainFusionHostRef = useRef<THREE.Group | null>(null);
  const daoDomainFusionGroupRef = useRef<THREE.Group | null>(null);
  const avatarDomainProfile = useMemo(
    () => computeAvatarDomainProfile(heroAvatarDaoLaw, totalAvatarsManifested),
    [heroAvatarDaoLaw, totalAvatarsManifested],
  );
  const avatarDomainProfileRef = useRef(avatarDomainProfile);
  avatarDomainProfileRef.current = avatarDomainProfile;

  const daoFusionProfile = useMemo(
    () => resolveDaoFusionProfile(activeDaoManifestations),
    [activeDaoManifestations],
  );
  const daoFusionProfileRef = useRef(daoFusionProfile);
  daoFusionProfileRef.current = daoFusionProfile;

  const fusionPairKey = daoFusionProfile.pairLawIds
    ? `${daoFusionProfile.pairLawIds[0]}_${daoFusionProfile.pairLawIds[1]}`
    : 'none';

  useEffect(() => {
    const host = daoDomainFusionHostRef.current;
    if (!host) return;

    const builtGroup = buildDomainAndFusion3DGroup(
      avatarDomainProfileRef.current,
      daoFusionProfileRef.current,
      DAO_MANIFESTATION_PLANET_RADIUS,
    );
    host.add(builtGroup);
    daoDomainFusionGroupRef.current = builtGroup;

    return () => {
      host.remove(builtGroup);
      if (daoDomainFusionGroupRef.current === builtGroup) {
        daoDomainFusionGroupRef.current = null;
      }
      disposeDomainAndFusion3DGroup(builtGroup);
    };
  }, [
    avatarDomainProfile.lawId,
    avatarDomainProfile.domeRadiusScale,
    daoFusionProfile.phenomenonId,
    fusionPairKey,
  ]);

  const daoEcosystemReactionHostRef = useRef<THREE.Group | null>(null);
  const daoEcosystemReactionGroupRef = useRef<THREE.Group | null>(null);
  const ecosystemReactionProfile = useMemo(
    () =>
      computeDaoEcosystemReactionProfile({
        population,
        activeLaws: activeDaoManifestations,
        heroAvatarLaw: heroAvatarDaoLaw,
      }),
    [population, activeDaoManifestations, heroAvatarDaoLaw],
  );
  const ecosystemReactionProfileRef = useRef(ecosystemReactionProfile);
  ecosystemReactionProfileRef.current = ecosystemReactionProfile;

  useEffect(() => {
    const host = daoEcosystemReactionHostRef.current;
    if (!host) return;

    const builtGroup = buildDaoEcosystemReactionGroup(
      ecosystemReactionProfileRef.current,
      DAO_MANIFESTATION_PLANET_RADIUS,
    );
    host.add(builtGroup);
    daoEcosystemReactionGroupRef.current = builtGroup;

    return () => {
      host.remove(builtGroup);
      if (daoEcosystemReactionGroupRef.current === builtGroup) {
        daoEcosystemReactionGroupRef.current = null;
      }
      disposeDaoEcosystemReactionGroup(builtGroup);
    };
  }, [
    ecosystemReactionProfile.mood,
    ecosystemReactionProfile.pilgrimCount,
    ecosystemReactionProfile.swarmCount,
    ecosystemReactionProfile.pilgrimHex,
    ecosystemReactionProfile.swarmHex,
  ]);

  const livingCityDynamicsHostRef = useRef<THREE.Group | null>(null);
  const livingCityDynamicsGroupRef = useRef<THREE.Group | null>(null);
  const livingCityProfile = useMemo(
    () =>
      computeLivingCityProfile({
        population,
        buildingCount: builtPlots.length + houseUpgradeLevel,
        efficiencyPercent: Math.min(100, Math.max(40, 55 + playerLevel * 3)),
        cityRadius: 11,
        daoAccentHex: seedSkin.accentColor,
      }),
    [population, builtPlots.length, houseUpgradeLevel, playerLevel, seedSkin.accentColor],
  );
  const livingCityProfileRef = useRef(livingCityProfile);
  livingCityProfileRef.current = livingCityProfile;
  const resolvedLivingCityRaceId =
    (typeof planetRaceId === 'string' && planetRaceId.trim().length > 0
      ? planetRaceId
      : typeof race === 'string' && race.trim().length > 0
        ? race
        : 'human');
  const livingCitySignatureKey = `${livingCityProfile.walkerCount}_${livingCityProfile.caravanCount}_${livingCityProfile.lanternCount}_${livingCityProfile.lanternAccentHex}_${resolvedLivingCityRaceId}`;

  const isSceneTownHallLv1 =
    sanitizeMainHouseLevel(townHallLevel ?? houseUpgradeLevel ?? playerLevel ?? 1) <= 1;

  useEffect(() => {
    const host = livingCityDynamicsHostRef.current;
    if (!host) return;
    if (isSceneTownHallLv1) {
      if (livingCityDynamicsGroupRef.current) {
        const staleGroup = livingCityDynamicsGroupRef.current;
        host.remove(staleGroup);
        livingCityDynamicsGroupRef.current = null;
        disposeLivingCityDynamicsGroup(staleGroup);
      }
      return;
    }

    const builtGroup = buildLivingCityDynamicsGroup(
      livingCityProfileRef.current,
      resolvedLivingCityRaceId,
    );
    host.add(builtGroup);
    livingCityDynamicsGroupRef.current = builtGroup;

    return () => {
      host.remove(builtGroup);
      if (livingCityDynamicsGroupRef.current === builtGroup) {
        livingCityDynamicsGroupRef.current = null;
      }
      disposeLivingCityDynamicsGroup(builtGroup);
    };
  }, [isSceneTownHallLv1, livingCitySignatureKey, resolvedLivingCityRaceId]);

  const smoothedDeltaRef = useRef<number>(1 / 60);
  const lodFrameCounterRef = useRef<number>(0);

  const timeOfDayRef = useRef<number>(INITIAL_TIME_OF_DAY);
  const lastHudSyncRef = useRef<DayNightHudState>({
    isDay: true,
    phase: 'day',
    nightIntensity: 0,
    timeOfDay: INITIAL_TIME_OF_DAY,
  });

  const sunTargetObj = useMemo(() => {
    const obj = new THREE.Object3D();
    obj.position.set(playerVillagePos.x, playerVillagePos.y, playerVillagePos.z);
    return obj;
  }, [playerVillagePos.x, playerVillagePos.y, playerVillagePos.z]);

  const daySkyColor = useMemo(
    () => new THREE.Color(tintColor(seedSkin.primaryColor, '#60a5fa', 0.72)),
    [seedSkin.primaryColor],
  );

  const iceTitanSpots = useMemo(() => {
    const candidates: Array<{ x: number; z: number; rotY: number }> = [
      { x: -380, z: -610, rotY: 0.45 },
      { x: 400, z: -620, rotY: -0.55 },
      { x: -240, z: -360, rotY: 0.25 },
    ];
    return candidates.slice(0, biomeProfile.iceTitanCount).map((spot, idx) => {
      const safe = findSafeDryLandPosition(spot.x, spot.z, biomeProfile, {
        footprintRadius: 34,
        minClearance: 5.5,
        maxHeight: SNOW_LINE_HEIGHT + 18,
        maxSlopeDelta: 18,
        waterLevelOverride: effectiveOceanLevel,
      });
      return {
        x: safe.x,
        y: safe.y,
        z: safe.z,
        rotY: spot.rotY,
        phaseOffset: idx * 2.1,
      };
    });
  }, [biomeProfile, effectiveOceanLevel]);

  const { camera, scene, gl, size } = useThree();
  const livingWorldBudget = useMemo(
    () => resolveLivingWorldLayerBudget(graphicsQuality, thermalProfile.presetId),
    [graphicsQuality, thermalProfile.presetId],
  );
  const shadowQualityConfig = useMemo(
    () =>
      resolveShadowQualityConfig(
        graphicsQuality,
        livingWorldBudget.isLowSafeMode,
        sensoryThermalTier,
      ),
    [graphicsQuality, livingWorldBudget.isLowSafeMode, sensoryThermalTier],
  );
  const isHighQuality = graphicsQuality === 'high' && livingWorldBudget.enableShadows;
  const childGraphicsQuality: GraphicsQualityMode = isHighQuality ? 'high' : 'medium';
  const isMobileViewport = size.width <= 768;
  const mobileGraphicsBudget = useMemo(
    () => getMobileGraphicsBudget(isMobileViewport, graphicsQuality),
    [isMobileViewport, graphicsQuality],
  );
  const citySpatialNodes = useMemo<CitySpatialNode[]>(() => {
    const nodes: CitySpatialNode[] = [
      {
        id: 'player_capital',
        x: playerVillagePos.x,
        y: playerVillagePos.y,
        z: playerVillagePos.z,
        isCapital: true,
      },
    ];
    for (let i = 0; i < cityPlacements.length; i += 1) {
      const city = cityPlacements[i];
      if (!city.isPlayerCity) {
        nodes.push({
          id: city.id,
          x: city.x,
          y: city.y,
          z: city.z,
          isCapital: false,
        });
      }
    }
    return nodes;
  }, [playerVillagePos.x, playerVillagePos.y, playerVillagePos.z, cityPlacements]);

  const cityLodWorkingMapRef = useRef<Map<string, CityLodTier>>(new Map());
  const cityLodActiveMapRef = useRef<Map<string, CityLodTier>>(new Map());
  const lastCityLodFocusRef = useRef<{
    x: number;
    y: number;
    z: number;
    maxDetailed: number;
    nodeCount: number;
  }>({
    x: Number.NaN,
    y: Number.NaN,
    z: Number.NaN,
    maxDetailed: -1,
    nodeCount: -1,
  });
  const [, setCityLodRevision] = useState(0);

  if (
    lastCityLodFocusRef.current.nodeCount !== citySpatialNodes.length ||
    lastCityLodFocusRef.current.maxDetailed !== mobileGraphicsBudget.maxVisibleDetailedCities
  ) {
    const initX = focusTargetRef.current.x;
    const initY = playerVillagePos.y;
    const initZ = focusTargetRef.current.z;
    computeCityLodMap(
      citySpatialNodes,
      initX,
      initY,
      initZ,
      mobileGraphicsBudget.maxVisibleDetailedCities,
      isOrbitalPlanetMode ? 0 : 620,
      isOrbitalPlanetMode ? 420 : 1320,
      cityLodActiveMapRef.current,
    );
    lastCityLodFocusRef.current.x = initX;
    lastCityLodFocusRef.current.y = initY;
    lastCityLodFocusRef.current.z = initZ;
    lastCityLodFocusRef.current.maxDetailed = mobileGraphicsBudget.maxVisibleDetailedCities;
    lastCityLodFocusRef.current.nodeCount = citySpatialNodes.length;
  }

  // تنظیم لحظه‌ای سایه‌ها و مقیاس پیکسل بر اساس پروفایل حرارتی فعال بدون نیاز به بازسازی بوم
  useEffect(() => {
    const sunLight = sunLightRef.current;
    if (sunLight) {
      shadowLightsRef.current[0] = sunLight;
      shadowLightsRef.current.length = 1;
    } else {
      shadowLightsRef.current.length = 0;
    }

    gl.shadowMap.type = THREE.PCFSoftShadowMap;
    const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio : 1;
    applyThermalProfileToRenderer(gl, thermalProfile, rawDpr, shadowLightsRef.current);
    if (sunLight?.shadow) {
      if (shadowQualityConfig.shadowsEnabled) {
        sunLight.shadow.bias = shadowQualityConfig.bias;
        sunLight.shadow.normalBias = shadowQualityConfig.normalBias;
        sunLight.shadow.radius = shadowQualityConfig.shadowRadius;
      } else {
        sunLight.castShadow = false;
      }
    }

    return () => {
      shadowLightsRef.current.length = 0;
    };
  }, [gl, shadowLightsRef, thermalProfile, shadowQualityConfig]);

  const worldMaxDistance = Math.round(
    WORLD_BASE_MAX_DISTANCE * Math.max(1, stageVisualProfile.planetScale),
  );

  // مقداردهی اولیه یک‌باره دوربین و هدف MapControls روی شهر اصلی بازیکن (حتی پس از جایگزینی دوربین PerspectiveCamera)
  useEffect(() => {
    const ctrl = controlsRef.current;
    if (!ctrl || initializedCameraUuidRef.current === camera.uuid) return;
    initializedCameraUuidRef.current = camera.uuid;

    if (isHellMode) {
      const hellY = Math.max(effectiveOceanLevel + 0.8, getTerrainHeight(0, -25, biomeProfile));
      ctrl.target.set(0, hellY, -25);
      camera.position.set(82, hellY + 72, 92);
      focusTargetRef.current.x = 0;
      focusTargetRef.current.z = -25;
      flyToRef.current.active = false;
    } else {
      ctrl.target.set(playerVillagePos.x, playerVillagePos.y, playerVillagePos.z);
      if (prefersReducedMotion) {
        camera.position.set(
          playerVillagePos.x + HOME_CITY_CAMERA_OFFSET.x,
          playerVillagePos.y + HOME_CITY_CAMERA_OFFSET.y,
          playerVillagePos.z + HOME_CITY_CAMERA_OFFSET.z,
        );
        flyToRef.current.active = false;
      } else {
        camera.position.set(
          playerVillagePos.x + HOME_CITY_ENTRY_OFFSET.x,
          playerVillagePos.y + HOME_CITY_ENTRY_OFFSET.y,
          playerVillagePos.z + HOME_CITY_ENTRY_OFFSET.z,
        );
        startCinematicFlightInPlace(
          flyToRef.current,
          ctrl.target,
          camera.position,
          playerVillagePos.x,
          playerVillagePos.y,
          playerVillagePos.z,
          playerVillagePos.x + HOME_CITY_CAMERA_OFFSET.x,
          playerVillagePos.y + HOME_CITY_CAMERA_OFFSET.y,
          playerVillagePos.z + HOME_CITY_CAMERA_OFFSET.z,
          {
            prefersReducedMotion,
            oceanLevel: effectiveOceanLevel,
            getGroundY: (vx, vz) => getTerrainHeight(vx, vz, biomeProfile),
          },
        );
      }
      focusTargetRef.current.x = playerVillagePos.x;
      focusTargetRef.current.z = playerVillagePos.z;
    }
    ctrl.enabled = true;
    ctrl.update();
  }, [
    isHellMode,
    camera,
    biomeProfile,
    effectiveOceanLevel,
    prefersReducedMotion,
    playerVillagePos.x,
    playerVillagePos.y,
    playerVillagePos.z,
  ]);

  // شنونده پرواز نرم دوربین سه‌بعدی به لندمارک‌های زنده سیاره (نقشه‌راه ۶ — فاز ۲۰۳)
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleDiegeticFlyTo = (ev: Event) => {
      const customEv = ev as CustomEvent<DiegeticCameraFlyToPayload>;
      const detail = customEv.detail;
      const ctrl = controlsRef.current;
      if (!detail || !ctrl || isHellMode) return;
      const tx = playerVillagePos.x + (detail.targetX - 0);
      const tz = playerVillagePos.z + (detail.targetZ - 0);
      const groundY = getTerrainHeight(tx, tz, biomeProfile);
      const ty = Math.max(detail.targetY, groundY + 4, effectiveOceanLevel + 4);
      const cx = tx + (detail.cameraX - detail.targetX);
      const cy = Math.max(ty + (detail.cameraY - detail.targetY), ty + 16);
      const cz = tz + (detail.cameraZ - detail.targetZ);
      if (prefersReducedMotion) {
        ctrl.target.set(tx, ty, tz);
        camera.position.set(cx, cy, cz);
        flyToRef.current.active = false;
        ctrl.update();
      } else {
        startCinematicFlightInPlace(
          flyToRef.current,
          ctrl.target,
          camera.position,
          tx,
          ty,
          tz,
          cx,
          cy,
          cz,
          {
            prefersReducedMotion,
            oceanLevel: effectiveOceanLevel,
            getGroundY: (vx, vz) => getTerrainHeight(vx, vz, biomeProfile),
          },
        );
      }
      focusTargetRef.current.x = tx;
      focusTargetRef.current.z = tz;
      if (detail.openActionRingOnArrive) {
        selectDiegeticLandmark(detail.landmarkId);
      }
    };
    window.addEventListener(DIEGETIC_CAMERA_FLY_TO_EVENT, handleDiegeticFlyTo);
    return () => {
      window.removeEventListener(DIEGETIC_CAMERA_FLY_TO_EVENT, handleDiegeticFlyTo);
    };
  }, [isHellMode, camera, biomeProfile, effectiveOceanLevel, prefersReducedMotion, playerVillagePos, focusTargetRef]);

  // شنونده کنترل دوربین دسکتاپ ویندوز (WASD / فلش‌ها / Q-E) با محاسبه Zero-Allocation
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const handleDesktopNudge = (ev: Event) => {
      const detail = (ev as CustomEvent<DesktopCameraNudgeDetail>).detail;
      const ctrl = controlsRef.current;
      if (!detail || !ctrl) return;
      flyToRef.current.active = false;
      const ox = camera.position.x - ctrl.target.x;
      const oy = camera.position.y - ctrl.target.y;
      const oz = camera.position.z - ctrl.target.z;
      const horizR = Math.hypot(ox, oz) || 1;
      const radius = Math.hypot(horizR, oy) || 1;
      const theta = Math.atan2(ox, oz) + detail.orbitDeltaX;
      const nextPhi = Math.max(0.28, Math.min(1.38, Math.acos(Math.max(-1, Math.min(1, oy / radius))) + detail.orbitDeltaY));
      const zoomFactor = detail.zoomDelta !== 0 ? (detail.zoomDelta > 0 ? 1.12 : 0.89) : 1;
      const nextRadius = Math.max(24, Math.min(420, radius * zoomFactor));
      const sinPhi = Math.sin(nextPhi);
      camera.position.set(
        ctrl.target.x + nextRadius * sinPhi * Math.sin(theta),
        Math.max(ctrl.target.y + 8, ctrl.target.y + nextRadius * Math.cos(nextPhi)),
        ctrl.target.z + nextRadius * sinPhi * Math.cos(theta),
      );
      ctrl.update();
    };
    window.addEventListener(TAKVIN_DESKTOP_CAMERA_NUDGE_EVENT, handleDesktopNudge);
    return () => {
      window.removeEventListener(TAKVIN_DESKTOP_CAMERA_NUDGE_EVENT, handleDesktopNudge);
    };
  }, [camera]);

  // تنظیم فوری رنگ پس‌زمینه و مه هنگام ورود یا تغییر طبقه جهنم
  useEffect(() => {
    if (activeHellLayer) {
      scene.background = new THREE.Color(activeHellLayer.fogColor);
      if (fogRef.current) {
        fogRef.current.color.set(activeHellLayer.fogColor);
        fogRef.current.near = 360;
        fogRef.current.far = 1480;
      }
    } else {
      _fogColorScratch.copy(daySkyColor).lerp(_warmHorizonFogColor, 0.18);
      scene.background = _fogColorScratch.clone();
      if (fogRef.current) {
        fogRef.current.color.copy(_fogColorScratch);
        fogRef.current.near = 420;
        fogRef.current.far = 1680;
      }
    }
  }, [scene, daySkyColor, activeHellLayer]);

  // هماهنگ‌سازی تغییر حالت نمایش ('city' <-> 'planet') از دکمه نوار بالا یا زوم دوربین
  useEffect(() => {
    if (isHellMode) return;
    if (worldViewportMode === viewportModeRef.current) return;
    viewportModeRef.current = worldViewportMode;

    const ctrl = controlsRef.current;
    if (!ctrl) return;

    isApproachingCreatureRef.current = false;
    isReturningOverviewRef.current = false;
    isSkyWonderGlidingRef.current = false;
    isInspectingSkyWonderRef.current = false;
    isInspectingUnderwaterRef.current = false;
    isUnderwaterGlidingRef.current = false;

    if (worldViewportMode === 'planet') {
      startCinematicFlightInPlace(
        flyToRef.current,
        ctrl.target,
        camera.position,
        playerVillagePos.x,
        ORBITAL_PLANET_CENTER_Y,
        playerVillagePos.z,
        playerVillagePos.x + ORBITAL_PLANET_CAMERA_OFFSET.x,
        ORBITAL_PLANET_CENTER_Y + ORBITAL_PLANET_CAMERA_OFFSET.y,
        playerVillagePos.z + ORBITAL_PLANET_CAMERA_OFFSET.z,
        { prefersReducedMotion, maxArcHeight: 45 },
      );
    } else {
      startCinematicFlightInPlace(
        flyToRef.current,
        ctrl.target,
        camera.position,
        playerVillagePos.x,
        playerVillagePos.y,
        playerVillagePos.z,
        playerVillagePos.x + HOME_CITY_CAMERA_OFFSET.x,
        playerVillagePos.y + HOME_CITY_CAMERA_OFFSET.y,
        playerVillagePos.z + HOME_CITY_CAMERA_OFFSET.z,
        {
          prefersReducedMotion,
          oceanLevel: effectiveOceanLevel,
          getGroundY: (vx, vz) => getTerrainHeight(vx, vz, biomeProfile),
        },
      );
    }
  }, [
    worldViewportMode,
    isHellMode,
    playerVillagePos.x,
    playerVillagePos.y,
    playerVillagePos.z,
  ]);

  // جابه‌جایی نرم یک‌باره دوربین هنگام ورود به دنیای جهنم یا بازگشت به سطح سیاره (بدون قفل کردن کنترل کاربر)
  useEffect(() => {
    const wasHell = prevIsHellModeRef.current;
    prevIsHellModeRef.current = isHellMode;
    if (wasHell === isHellMode) return;

    const ctrl = controlsRef.current;
    if (!ctrl) return;

    isApproachingCreatureRef.current = false;
    isReturningOverviewRef.current = false;
    flyToRef.current.active = false;
    ctrl.enabled = true;

    if (isHellMode) {
      const hellY = Math.max(effectiveOceanLevel + 0.8, getTerrainHeight(0, -25, biomeProfile));
      ctrl.target.set(0, hellY, -25);
      camera.position.set(82, hellY + 72, 92);
      focusTargetRef.current.x = 0;
      focusTargetRef.current.z = -25;
      ctrl.update();
    } else {
      ctrl.target.set(playerVillagePos.x, playerVillagePos.y, playerVillagePos.z);
      camera.position.set(
        playerVillagePos.x + HOME_CITY_CAMERA_OFFSET.x,
        playerVillagePos.y + HOME_CITY_CAMERA_OFFSET.y,
        playerVillagePos.z + HOME_CITY_CAMERA_OFFSET.z,
      );
      focusTargetRef.current.x = playerVillagePos.x;
      focusTargetRef.current.z = playerVillagePos.z;
      ctrl.update();
    }
  }, [isHellMode, camera, biomeProfile, effectiveOceanLevel, playerVillagePos.x, playerVillagePos.y, playerVillagePos.z]);

  // تضمین فعال بودن کامل دوربین در دنیای جهنم (Pan / Zoom / Rotate)، نمای مداری سیاره و تنظیم حالت تعقیب موجود روی سطح سیاره
  useEffect(() => {
    const persp = camera as THREE.PerspectiveCamera;
    if (persp && typeof persp.near === 'number') {
      persp.near = isHellMode ? 0.5 : isCreatureLocked ? 0.35 : 2;
      persp.far = 6800;
      persp.updateProjectionMatrix();
    }

    const ctrl = controlsRef.current;
    if (ctrl) {
      ctrl.enabled = true;
      if (isHellMode) {
        ctrl.enablePan = true;
        ctrl.enableZoom = true;
        ctrl.enableRotate = true;
        ctrl.minDistance = 8;
        ctrl.maxDistance = 280;
        ctrl.minPolarAngle = 0.12;
        ctrl.maxPolarAngle = Math.PI / 2 - 0.05;
        ctrl.zoomSpeed = 1.65;
        ctrl.mouseButtons.LEFT = THREE.MOUSE.PAN;
        ctrl.mouseButtons.MIDDLE = THREE.MOUSE.DOLLY;
        ctrl.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
        ctrl.touches.ONE = THREE.TOUCH.PAN;
        ctrl.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
      } else if (isCreatureLocked) {
        ctrl.enablePan = false;
        ctrl.enableZoom = true;
        ctrl.enableRotate = true;
        ctrl.minDistance = 3.5;
        ctrl.maxDistance = 140;
        ctrl.minPolarAngle = 0.22;
        ctrl.maxPolarAngle = Math.PI / 2 - 0.06;
        ctrl.zoomSpeed = 1.35;
        ctrl.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
        ctrl.mouseButtons.MIDDLE = THREE.MOUSE.DOLLY;
        ctrl.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
        ctrl.touches.ONE = THREE.TOUCH.ROTATE;
        ctrl.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
      } else if (isOrbitalPlanetMode) {
        ctrl.enablePan = false;
        ctrl.enableZoom = true;
        ctrl.enableRotate = true;
        ctrl.minDistance = 18;
        ctrl.maxDistance = Math.max(worldMaxDistance, 2200);
        ctrl.minPolarAngle = 0.14;
        ctrl.maxPolarAngle = Math.PI - 0.16;
        ctrl.zoomSpeed = 1.85;
        ctrl.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
        ctrl.mouseButtons.MIDDLE = THREE.MOUSE.DOLLY;
        ctrl.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
        ctrl.touches.ONE = THREE.TOUCH.ROTATE;
        ctrl.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
      } else {
        ctrl.enablePan = true;
        ctrl.enableZoom = true;
        ctrl.enableRotate = true;
        ctrl.minDistance = 18;
        ctrl.maxDistance = worldMaxDistance;
        ctrl.minPolarAngle = 0.14;
        ctrl.maxPolarAngle = Math.PI / 2 - 0.04;
        ctrl.zoomSpeed = 1.85;
        ctrl.mouseButtons.LEFT = THREE.MOUSE.PAN;
        ctrl.mouseButtons.MIDDLE = THREE.MOUSE.DOLLY;
        ctrl.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
        ctrl.touches.ONE = THREE.TOUCH.PAN;
        ctrl.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
      }
      ctrl.update();
    }
  }, [isHellMode, isCreatureLocked, isOrbitalPlanetMode, camera, worldMaxDistance]);

  const isInspectingSkyWonderRef = useRef(false);
  const skyWonderDesiredTargetRef = useRef(new THREE.Vector3());
  const skyWonderDesiredCamRef = useRef(new THREE.Vector3());
  const isSkyWonderGlidingRef = useRef(false);

  const underwaterHubsRef = useRef<ReadonlyArray<UnderwaterHubPlacement>>([]);
  const handleUnderwaterHubsInternal = useCallback(
    (hubs: ReadonlyArray<UnderwaterHubPlacement>) => {
      underwaterHubsRef.current = hubs;
      onUnderwaterHubsReady(hubs);
    },
    [onUnderwaterHubsReady],
  );
  const isInspectingUnderwaterRef = useRef(false);
  const underwaterDesiredTargetRef = useRef(new THREE.Vector3());
  const underwaterDesiredCamRef = useRef(new THREE.Vector3());
  const isUnderwaterGlidingRef = useRef(false);

  // لغو انیمیشن خودکار زوم/پرواز به‌محض اینکه بازیکن خودش دوربین را بچرخاند یا جابه‌جا کند
  useEffect(() => {
    const ctrl = controlsRef.current;
    if (!ctrl) return;
    const handleControlStart = () => {
      isApproachingCreatureRef.current = false;
      isReturningOverviewRef.current = false;
      isSkyWonderGlidingRef.current = false;
      isUnderwaterGlidingRef.current = false;
      flyToRef.current.active = false;
    };
    ctrl.addEventListener('start', handleControlStart);
    return () => {
      ctrl.removeEventListener('start', handleControlStart);
    };
  }, [camera]);

  // آغاز حرکت نرم به سمت موجود جدید یا بازگشت نرم به نمای کلی سیاره هنگام خروج از تعقیب
  const selectedCreatureId = isHellMode ? null : (selectedCreature?.id ?? null);
  useEffect(() => {
    const prevId = lastFollowedCreatureIdRef.current;
    lastFollowedCreatureIdRef.current = selectedCreatureId;

    if (isHellMode) {
      isApproachingCreatureRef.current = false;
      isReturningOverviewRef.current = false;
      isSkyWonderGlidingRef.current = false;
      isInspectingSkyWonderRef.current = false;
      return;
    }

    if (selectedCreatureId) {
      isReturningOverviewRef.current = false;
      isSkyWonderGlidingRef.current = false;
      isInspectingSkyWonderRef.current = false;
      if (prevId !== selectedCreatureId) {
        isApproachingCreatureRef.current = true;
      }
    } else if (prevId !== null) {
      isApproachingCreatureRef.current = false;
      const ctrl = controlsRef.current;
      if (ctrl) {
        const cx = Math.max(-WORLD_PAN_LIMIT, Math.min(WORLD_PAN_LIMIT, ctrl.target.x));
        const cz = Math.max(-WORLD_PAN_LIMIT, Math.min(WORLD_PAN_LIMIT, ctrl.target.z));
        const groundY = Math.max(
          effectiveOceanLevel,
          Math.min(SNOW_LINE_HEIGHT + 24, getTerrainHeight(cx, cz, biomeProfile)),
        );
        returnOverviewTargetRef.current.set(cx, groundY, cz);
        returnOverviewCamRef.current.set(cx + 150, groundY + 205, cz + 150);
        isReturningOverviewRef.current = true;
      }
    }
  }, [isHellMode, selectedCreatureId, biomeProfile, effectiveOceanLevel]);

  // بازگشت نرم دوربین روی دهکده جنوبی بازیکن (مقیاس ۱۰ برابری) هنگام فشردن دکمه تمرکز یا تغییر سیاره
  useEffect(() => {
    if (resetCameraNonce === 0) return;
    isApproachingCreatureRef.current = false;
    isReturningOverviewRef.current = false;
    isSkyWonderGlidingRef.current = false;
    isInspectingSkyWonderRef.current = false;
    isInspectingUnderwaterRef.current = false;
    isUnderwaterGlidingRef.current = false;
    if (viewportModeRef.current !== 'city') {
      viewportModeRef.current = 'city';
      onWorldViewportModeChangeRef.current?.('city');
    }
    const ctrl = controlsRef.current;
    if (ctrl) {
      startCinematicFlightInPlace(
        flyToRef.current,
        ctrl.target,
        camera.position,
        playerVillagePos.x,
        playerVillagePos.y,
        playerVillagePos.z,
        playerVillagePos.x + HOME_CITY_CAMERA_OFFSET.x,
        playerVillagePos.y + HOME_CITY_CAMERA_OFFSET.y,
        playerVillagePos.z + HOME_CITY_CAMERA_OFFSET.z,
        {
          prefersReducedMotion,
          oceanLevel: effectiveOceanLevel,
          getGroundY: (vx, vz) => getTerrainHeight(vx, vz, biomeProfile),
        },
      );
    }
  }, [resetCameraNonce, playerVillagePos.x, playerVillagePos.y, playerVillagePos.z]);

  // حرکت نرم دوربین به سمت شگفتی آسمان (شهرهای معلق مرمرین یا سیاه‌چاله کیهانی)
  useEffect(() => {
    if (focusSkyWonderNonce === 0 || isHellMode) return;
    isApproachingCreatureRef.current = false;
    isReturningOverviewRef.current = false;
    const isMythic = isMythicOrAngelicSeed(seedSkin);
    if (isMythic) {
      const visibleCount = isHighQuality
        ? FLOATING_SKY_CITIES.length
        : Math.min(3, FLOATING_SKY_CITIES.length);
      const targetCity = FLOATING_SKY_CITIES[(focusSkyWonderNonce - 1) % visibleCount];
      skyWonderDesiredTargetRef.current.set(
        targetCity.position[0],
        targetCity.position[1] - 10,
        targetCity.position[2],
      );
      skyWonderDesiredCamRef.current.set(
        targetCity.position[0] + 150,
        targetCity.position[1] + 28,
        targetCity.position[2] + 235,
      );
    } else {
      const bx = focusTargetRef.current.x + COSMIC_BLACK_HOLE_OFFSET[0];
      const by = COSMIC_BLACK_HOLE_OFFSET[1];
      const bz = focusTargetRef.current.z + COSMIC_BLACK_HOLE_OFFSET[2];
      skyWonderDesiredTargetRef.current.set(bx, by, bz);
      skyWonderDesiredCamRef.current.set(bx + 220, by + 40, bz + 340);
    }
    isInspectingSkyWonderRef.current = true;
    isSkyWonderGlidingRef.current = true;
    isInspectingUnderwaterRef.current = false;
    isUnderwaterGlidingRef.current = false;
  }, [focusSkyWonderNonce, isHellMode, isHighQuality, seedSkin]);

  // شیرجه نرم دوربین به اعماق اقیانوس و تمدن گنبدهای نورانی زیرآب
  useEffect(() => {
    if (focusUnderwaterNonce === 0 || isHellMode) return;
    const hubs = underwaterHubsRef.current;
    const fallbackHub: UnderwaterHubPlacement = {
      id: 'fallback_se',
      name: 'تمدن مرجانی جنوب‌شرق',
      x: 545,
      y: getTerrainHeight(545, 585, biomeProfile),
      z: 585,
    };
    const targetHub =
      hubs.length > 0 ? hubs[(focusUnderwaterNonce - 1) % hubs.length] : fallbackHub;
    const diveTargetY = Math.min(effectiveOceanLevel - 14.0, targetHub.y + 10.5);
    const diveCamY = Math.min(effectiveOceanLevel - 4.5, diveTargetY + 22.0);
    underwaterDesiredTargetRef.current.set(targetHub.x, diveTargetY, targetHub.z);
    underwaterDesiredCamRef.current.set(targetHub.x - 32, diveCamY, targetHub.z + 36);
    isApproachingCreatureRef.current = false;
    isReturningOverviewRef.current = false;
    isSkyWonderGlidingRef.current = false;
    isInspectingSkyWonderRef.current = false;
    isInspectingUnderwaterRef.current = true;
    isUnderwaterGlidingRef.current = true;
  }, [focusUnderwaterNonce, isHellMode, biomeProfile, effectiveOceanLevel]);

  // پرواز نرم دوربین به دروازه ۸ طبقه جهنم (مختصات معتبرسنجی‌شده خشک)
  useEffect(() => {
    if (focusHellGateNonce === 0) return;
    isApproachingCreatureRef.current = false;
    isReturningOverviewRef.current = false;
    isSkyWonderGlidingRef.current = false;
    isInspectingSkyWonderRef.current = false;
    isInspectingUnderwaterRef.current = false;
    isUnderwaterGlidingRef.current = false;
    const ctrl = controlsRef.current;
    if (ctrl) {
      startCinematicFlightInPlace(
        flyToRef.current,
        ctrl.target,
        camera.position,
        hellGateFocusPos.x,
        hellGateFocusPos.y,
        hellGateFocusPos.z,
        hellGateFocusPos.x + 175,
        hellGateFocusPos.y + 225,
        hellGateFocusPos.z + 175,
        {
          prefersReducedMotion,
          oceanLevel: effectiveOceanLevel,
          getGroundY: (vx, vz) => getTerrainHeight(vx, vz, biomeProfile),
        },
      );
    }
  }, [focusHellGateNonce, hellGateFocusPos.x, hellGateFocusPos.y, hellGateFocusPos.z]);

  // پرواز نرم (lerp) دوربین به مختصات کلیک‌شده روی نقشه کوچک، نقشه کامل جهان یا رویدادهای سیاره
  useEffect(() => {
    if (!focusWorldPoint) return;
    isApproachingCreatureRef.current = false;
    isReturningOverviewRef.current = false;
    isSkyWonderGlidingRef.current = false;
    isInspectingSkyWonderRef.current = false;
    isInspectingUnderwaterRef.current = false;
    isUnderwaterGlidingRef.current = false;
    if (viewportModeRef.current !== 'city') {
      viewportModeRef.current = 'city';
      onWorldViewportModeChangeRef.current?.('city');
    }
    const ctrl = controlsRef.current;
    if (ctrl) {
      const clampedX = Math.max(-WORLD_PAN_LIMIT, Math.min(WORLD_PAN_LIMIT, focusWorldPoint.x));
      const clampedZ = Math.max(-WORLD_PAN_LIMIT, Math.min(WORLD_PAN_LIMIT, focusWorldPoint.z));
      const targetY = Math.max(
        effectiveOceanLevel + 2,
        getTerrainHeight(clampedX, clampedZ, biomeProfile),
      );
      // حفظ زاویه فعلی دید کاربر با ارتفاع و فاصله بهینه برای نمای استراتژیک واضح
      const currOffX = camera.position.x - ctrl.target.x;
      const currOffZ = camera.position.z - ctrl.target.z;
      const horizLen = Math.hypot(currOffX, currOffZ);
      const desiredHoriz = Math.max(155, Math.min(270, horizLen > 10 ? horizLen : 210));
      const dirX = horizLen > 10 ? currOffX / horizLen : 0.707;
      const dirZ = horizLen > 10 ? currOffZ / horizLen : 0.707;
      const desiredHeight = Math.max(175, Math.min(275, camera.position.y - ctrl.target.y));
      const destCamX = clampedX + dirX * desiredHoriz;
      const destCamZ = clampedZ + dirZ * desiredHoriz;
      const destCamGround = getTerrainHeight(destCamX, destCamZ, biomeProfile);
      const destCamY = Math.max(targetY + desiredHeight, destCamGround + 35);

      startCinematicFlightInPlace(
        flyToRef.current,
        ctrl.target,
        camera.position,
        clampedX,
        targetY,
        clampedZ,
        destCamX,
        destCamY,
        destCamZ,
        {
          prefersReducedMotion,
          oceanLevel: effectiveOceanLevel,
          getGroundY: (vx, vz) => getTerrainHeight(vx, vz, biomeProfile),
        },
      );
    }
  }, [focusWorldPoint, camera, biomeProfile, effectiveOceanLevel]);

  // پرواز نرم (lerp) دوربین به مختصات درخواست‌شده از قطب‌نمای مأموریت‌های هدایت‌شده (بدون تخصیص حافظه در useFrame)
  useEffect(() => {
    if (!focusTargetRequest) return;
    const rawPos = focusTargetRequest.targetPos;
    const rawX = Array.isArray(rawPos) && Number.isFinite(rawPos[0]) ? rawPos[0] : playerVillagePos.x;
    const rawY = Array.isArray(rawPos) && Number.isFinite(rawPos[1]) ? rawPos[1] : playerVillagePos.y;
    const rawZ = Array.isArray(rawPos) && Number.isFinite(rawPos[2]) ? rawPos[2] : playerVillagePos.z;

    isApproachingCreatureRef.current = false;
    isReturningOverviewRef.current = false;
    isSkyWonderGlidingRef.current = false;
    isInspectingSkyWonderRef.current = false;
    isInspectingUnderwaterRef.current = false;
    isUnderwaterGlidingRef.current = false;

    if (viewportModeRef.current !== 'city') {
      viewportModeRef.current = 'city';
      onWorldViewportModeChangeRef.current?.('city');
    }

    const ctrl = controlsRef.current;
    if (ctrl) {
      const clampedX = Math.max(-WORLD_PAN_LIMIT, Math.min(WORLD_PAN_LIMIT, rawX));
      const clampedZ = Math.max(-WORLD_PAN_LIMIT, Math.min(WORLD_PAN_LIMIT, rawZ));
      const groundY = getTerrainHeight(clampedX, clampedZ, biomeProfile);
      const targetY = Math.max(effectiveOceanLevel + 2, groundY, rawY);

      const rawZoom =
        typeof focusTargetRequest.zoomDistance === 'number' &&
        Number.isFinite(focusTargetRequest.zoomDistance)
          ? focusTargetRequest.zoomDistance
          : 185;
      const clampedZoom = Math.max(95, Math.min(420, rawZoom));

      const currOffX = camera.position.x - ctrl.target.x;
      const currOffZ = camera.position.z - ctrl.target.z;
      const horizLen = Math.hypot(currOffX, currOffZ);
      const dirX = horizLen > 10 ? currOffX / horizLen : 0.707;
      const dirZ = horizLen > 10 ? currOffZ / horizLen : 0.707;
      const desiredHoriz = clampedZoom * 0.74;
      const desiredHeight = clampedZoom * 0.72;
      const destCamX = clampedX + dirX * desiredHoriz;
      const destCamZ = clampedZ + dirZ * desiredHoriz;
      const destCamGround = getTerrainHeight(destCamX, destCamZ, biomeProfile);
      const destCamY = Math.max(targetY + desiredHeight, destCamGround + 32);

      startCinematicFlightInPlace(
        flyToRef.current,
        ctrl.target,
        camera.position,
        clampedX,
        targetY,
        clampedZ,
        destCamX,
        destCamY,
        destCamZ,
        {
          prefersReducedMotion,
          oceanLevel: effectiveOceanLevel,
          getGroundY: (vx, vz) => getTerrainHeight(vx, vz, biomeProfile),
        },
      );
      if (prefersReducedMotion) {
        focusTargetRef.current.x = clampedX;
        focusTargetRef.current.z = clampedZ;
        ctrl.update();
      }
    }
  }, [
    focusTargetRequest,
    prefersReducedMotion,
    camera,
    biomeProfile,
    effectiveOceanLevel,
    playerVillagePos.x,
    playerVillagePos.y,
    playerVillagePos.z,
  ]);

  // تعقیب زنده موجود انتخاب‌شده / محدودسازی پیمایش دوربین + چرخه شب و روز، مدار خورشید/ماه، آسمان و مه
  useFrame((state, delta) => {
    const ctrl = controlsRef.current;
    if (!ctrl) return;

    if (isHellMode && !ctrl.enabled) {
      ctrl.enabled = true;
    }

    const dt = Math.min(delta, 0.1);
    const liveCreaturePos = selectedCreaturePosRef.current;

    if (!isHellMode && selectedCreature && liveCreaturePos) {
      _followDesiredTarget.copy(liveCreaturePos);

      if (isApproachingCreatureRef.current) {
        // فاصله نزدیک پیش‌فرض [6, 4, 6] با مقیاس‌دهی ملایم برای غول‌پیکرها (مانند نهنگ و ماموت)
        const sizeMult = Math.max(1, selectedCreature.worldScale / 3.8);
        _followDesiredCam.set(
          _followDesiredTarget.x + 6 * sizeMult,
          _followDesiredTarget.y + 4 * sizeMult,
          _followDesiredTarget.z + 6 * sizeMult,
        );
        if (selectedCreature.habitat === 'land') {
          const camGround = getTerrainHeight(_followDesiredCam.x, _followDesiredCam.z, biomeProfile);
          if (_followDesiredCam.y < camGround + 2.2) {
            _followDesiredCam.y = camGround + 2.2;
          }
        }

        const approachAlpha = prefersReducedMotion ? 1 : 1 - Math.exp(-5.8 * dt);
        ctrl.target.lerp(_followDesiredTarget, approachAlpha);
        camera.position.lerp(_followDesiredCam, approachAlpha);

        if (
          camera.position.distanceTo(_followDesiredCam) < 1.25 &&
          ctrl.target.distanceTo(_followDesiredTarget) < 0.7
        ) {
          isApproachingCreatureRef.current = false;
        }
      } else {
        // قفل نرم روی حرکت لحظه‌ای موجود در حالی که بازیکن آزادانه دور او می‌چرخد یا زوم می‌کند
        _followPrevTarget.copy(ctrl.target);
        const followAlpha = prefersReducedMotion ? 1 : 1 - Math.exp(-9.0 * dt);
        ctrl.target.lerp(_followDesiredTarget, followAlpha);
        _followDelta.subVectors(ctrl.target, _followPrevTarget);
        camera.position.add(_followDelta);

        if (selectedCreature.habitat === 'land') {
          const minCamY = getTerrainHeight(camera.position.x, camera.position.z, biomeProfile) + 1.4;
          if (camera.position.y < minCamY) {
            camera.position.y = THREE.MathUtils.lerp(
              camera.position.y,
              minCamY,
              Math.min(1, dt * 10),
            );
          }
        }
      }

      ctrl.update();
      focusTargetRef.current.x = ctrl.target.x;
      focusTargetRef.current.z = ctrl.target.z;
    } else if (!isHellMode && isReturningOverviewRef.current) {
      const returnAlpha = prefersReducedMotion ? 1 : 1 - Math.exp(-5.2 * dt);
      ctrl.target.lerp(returnOverviewTargetRef.current, returnAlpha);
      camera.position.lerp(returnOverviewCamRef.current, returnAlpha);
      ctrl.update();
      focusTargetRef.current.x = ctrl.target.x;
      focusTargetRef.current.z = ctrl.target.z;

      if (
        camera.position.distanceTo(returnOverviewCamRef.current) < 2.8 &&
        ctrl.target.distanceTo(returnOverviewTargetRef.current) < 1.5
      ) {
        isReturningOverviewRef.current = false;
      }
    } else if (!isHellMode && flyToRef.current.active) {
      stepCinematicFlightInPlace(flyToRef.current, dt, ctrl.target, camera.position, {
        prefersReducedMotion,
        oceanLevel: effectiveOceanLevel,
        minGroundClearance: viewportModeRef.current === 'planet' ? 12 : 14,
        getGroundY:
          viewportModeRef.current === 'planet'
            ? undefined
            : (vx, vz) => getTerrainHeight(vx, vz, biomeProfile),
      });
      ctrl.update();
      focusTargetRef.current.x = Math.max(-WORLD_PAN_LIMIT, Math.min(WORLD_PAN_LIMIT, ctrl.target.x));
      focusTargetRef.current.z = Math.max(-WORLD_PAN_LIMIT, Math.min(WORLD_PAN_LIMIT, ctrl.target.z));
    } else if (!isHellMode && isInspectingSkyWonderRef.current) {
      if (isSkyWonderGlidingRef.current) {
        const glideAlpha = prefersReducedMotion ? 1 : 1 - Math.exp(-4.6 * dt);
        ctrl.target.lerp(skyWonderDesiredTargetRef.current, glideAlpha);
        camera.position.lerp(skyWonderDesiredCamRef.current, glideAlpha);
        ctrl.update();
        if (
          camera.position.distanceTo(skyWonderDesiredCamRef.current) < 3.5 &&
          ctrl.target.distanceTo(skyWonderDesiredTargetRef.current) < 2.0
        ) {
          isSkyWonderGlidingRef.current = false;
        }
      } else {
        const clampedX = Math.max(-WORLD_PAN_LIMIT, Math.min(WORLD_PAN_LIMIT, ctrl.target.x));
        const clampedZ = Math.max(-WORLD_PAN_LIMIT, Math.min(WORLD_PAN_LIMIT, ctrl.target.z));
        const groundY = Math.max(
          effectiveOceanLevel,
          getTerrainHeight(clampedX, clampedZ, biomeProfile),
        );
        const clampedY = Math.max(groundY, Math.min(540, ctrl.target.y));
        const dx = clampedX - ctrl.target.x;
        const dy = clampedY - ctrl.target.y;
        const dz = clampedZ - ctrl.target.z;
        if (Math.abs(dx) > 0.0001 || Math.abs(dy) > 0.001 || Math.abs(dz) > 0.0001) {
          ctrl.target.set(clampedX, clampedY, clampedZ);
          camera.position.x += dx;
          camera.position.y += dy;
          camera.position.z += dz;
        }
        const minCamY = Math.max(
          effectiveOceanLevel + 12,
          getTerrainHeight(camera.position.x, camera.position.z, biomeProfile) + 12,
        );
        if (camera.position.y < minCamY) {
          camera.position.y = minCamY;
        }
      }
      focusTargetRef.current.x = Math.max(-WORLD_PAN_LIMIT, Math.min(WORLD_PAN_LIMIT, ctrl.target.x));
      focusTargetRef.current.z = Math.max(-WORLD_PAN_LIMIT, Math.min(WORLD_PAN_LIMIT, ctrl.target.z));
    } else if (!isHellMode && isInspectingUnderwaterRef.current) {
      if (isUnderwaterGlidingRef.current) {
        const glideAlpha = prefersReducedMotion ? 1 : 1 - Math.exp(-4.5 * dt);
        ctrl.target.lerp(underwaterDesiredTargetRef.current, glideAlpha);
        camera.position.lerp(underwaterDesiredCamRef.current, glideAlpha);
        ctrl.update();
        if (
          camera.position.distanceTo(underwaterDesiredCamRef.current) < 2.2 &&
          ctrl.target.distanceTo(underwaterDesiredTargetRef.current) < 1.5
        ) {
          isUnderwaterGlidingRef.current = false;
        }
      } else {
        const clampedX = Math.max(-WORLD_PAN_LIMIT, Math.min(WORLD_PAN_LIMIT, ctrl.target.x));
        const clampedZ = Math.max(-WORLD_PAN_LIMIT, Math.min(WORLD_PAN_LIMIT, ctrl.target.z));
        const seabedY = getTerrainHeight(clampedX, clampedZ, biomeProfile);
        const camDist = camera.position.distanceTo(ctrl.target);
        if (seabedY >= effectiveOceanLevel - 2.5 || camDist > 165) {
          isInspectingUnderwaterRef.current = false;
        } else {
          const minCamY = getTerrainHeight(camera.position.x, camera.position.z, biomeProfile) + 2.4;
          if (camera.position.y < minCamY) {
            camera.position.y = minCamY;
          }
        }
      }
      focusTargetRef.current.x = Math.max(-WORLD_PAN_LIMIT, Math.min(WORLD_PAN_LIMIT, ctrl.target.x));
      focusTargetRef.current.z = Math.max(-WORLD_PAN_LIMIT, Math.min(WORLD_PAN_LIMIT, ctrl.target.z));
    } else if (!isHellMode && viewportModeRef.current === 'planet') {
      // در نمای کروی سیاره ('planet') مرکز چرخش دوربین روی مرکز کره سه‌بعدی سیاره قفل می‌ماند
      const dx = THREE.MathUtils.lerp(ctrl.target.x, playerVillagePos.x, 0.14) - ctrl.target.x;
      const dy = THREE.MathUtils.lerp(ctrl.target.y, ORBITAL_PLANET_CENTER_Y, 0.14) - ctrl.target.y;
      const dz = THREE.MathUtils.lerp(ctrl.target.z, playerVillagePos.z, 0.14) - ctrl.target.z;
      if (Math.abs(dx) > 0.0001 || Math.abs(dy) > 0.001 || Math.abs(dz) > 0.0001) {
        ctrl.target.x += dx;
        ctrl.target.y += dy;
        ctrl.target.z += dz;
        camera.position.x += dx;
        camera.position.y += dy;
        camera.position.z += dz;
      }
      focusTargetRef.current.x = playerVillagePos.x;
      focusTargetRef.current.z = playerVillagePos.z;
    } else {
      const clampedX = Math.max(-WORLD_PAN_LIMIT, Math.min(WORLD_PAN_LIMIT, ctrl.target.x));
      const clampedZ = Math.max(-WORLD_PAN_LIMIT, Math.min(WORLD_PAN_LIMIT, ctrl.target.z));
      const terrainY = getTerrainHeight(clampedX, clampedZ, biomeProfile);
      const camDist = camera.position.distanceTo(ctrl.target);
      const isDeepWaterZoom = !isHellMode && terrainY < effectiveOceanLevel - 3.8 && camDist < 130;
      const diveBlend = isDeepWaterZoom ? smoothstep(130, 42, camDist) : 0;

      const surfaceTargetY = Math.max(
        effectiveOceanLevel + (isHellMode ? 0.6 : 0),
        Math.min(SNOW_LINE_HEIGHT + 24, terrainY),
      );
      const underwaterTargetY = Math.min(
        effectiveOceanLevel - 4.2,
        Math.max(terrainY + 5.0, effectiveOceanLevel - 20),
      );
      const desiredTargetY = THREE.MathUtils.lerp(surfaceTargetY, underwaterTargetY, diveBlend);
      const nextY = THREE.MathUtils.lerp(ctrl.target.y, desiredTargetY, 0.14);
      const dx = clampedX - ctrl.target.x;
      const dy = nextY - ctrl.target.y;
      const dz = clampedZ - ctrl.target.z;

      if (Math.abs(dx) > 0.0001 || Math.abs(dy) > 0.001 || Math.abs(dz) > 0.0001) {
        ctrl.target.set(clampedX, nextY, clampedZ);
        camera.position.x += dx;
        camera.position.y += dy;
        camera.position.z += dz;
      }

      const camGroundY = getTerrainHeight(camera.position.x, camera.position.z, biomeProfile);
      const minCamClearance = isHellMode ? 2.2 : THREE.MathUtils.lerp(12.0, 2.8, diveBlend);
      const oceanCamFloor =
        diveBlend > 0.15 ? camGroundY + 2.8 : effectiveOceanLevel + minCamClearance;
      const minCamY = Math.max(oceanCamFloor, camGroundY + minCamClearance);
      if (camera.position.y < minCamY) {
        camera.position.y = minCamY;
      }

      focusTargetRef.current.x = clampedX;
      focusTargetRef.current.z = clampedZ;
    }

    // همگام‌سازی لحظه‌ای مختصات و محدوده دید دوربین با نقشه تعاملی سیاره (بدون re-render در React)
    const tel = cameraTelemetryRef.current;
    tel.targetX = ctrl.target.x;
    tel.targetZ = ctrl.target.z;
    tel.camX = camera.position.x;
    tel.camY = camera.position.y;
    tel.camZ = camera.position.z;
    const camToTargetDist = Math.max(25, camera.position.distanceTo(ctrl.target));
    tel.distance = camToTargetDist;
    tel.yaw = Math.atan2(ctrl.target.x - camera.position.x, ctrl.target.z - camera.position.z);
    const perspCam = camera as THREE.PerspectiveCamera;
    const fovRad = THREE.MathUtils.degToRad(perspCam.fov || 46);
    const aspect = perspCam.aspect || 1.33;
    const halfH = Math.tan(fovRad * 0.5) * camToTargetDist * 1.15;
    tel.viewHalfHeight = Math.max(48, Math.min(920, halfH));
    tel.viewHalfWidth = Math.max(54, Math.min(1040, halfH * aspect));

    // سوئیچ خودکار بین نمای شهر ('city') و نمای کروی سیاره ('planet') بر اساس فاصله زوم دوربین
    if (
      !isHellMode &&
      !isCreatureLocked &&
      !(isTerraformingActive && terraformingZenMode) &&
      !flyToRef.current.active &&
      !isReturningOverviewRef.current &&
      !isSkyWonderGlidingRef.current &&
      !isUnderwaterGlidingRef.current
    ) {
      if (
        viewportModeRef.current === 'city' &&
        camToTargetDist > CITY_TO_PLANET_ZOOM_THRESHOLD
      ) {
        viewportModeRef.current = 'planet';
        const offX = camera.position.x - ctrl.target.x;
        const offY = Math.max(220, camera.position.y - ctrl.target.y);
        const offZ = camera.position.z - ctrl.target.z;
        const offLen = Math.max(1, Math.hypot(offX, offY, offZ));
        const orbitalDist = Math.max(960, camToTargetDist * 1.18);
        startCinematicFlightInPlace(
          flyToRef.current,
          ctrl.target,
          camera.position,
          playerVillagePos.x,
          ORBITAL_PLANET_CENTER_Y,
          playerVillagePos.z,
          playerVillagePos.x + (offX / offLen) * orbitalDist,
          ORBITAL_PLANET_CENTER_Y + (offY / offLen) * orbitalDist,
          playerVillagePos.z + (offZ / offLen) * orbitalDist,
          { prefersReducedMotion, maxArcHeight: 45 },
        );
        onWorldViewportModeChangeRef.current?.('planet');
      } else if (
        viewportModeRef.current === 'planet' &&
        camToTargetDist < PLANET_TO_CITY_ZOOM_THRESHOLD
      ) {
        viewportModeRef.current = 'city';
        startCinematicFlightInPlace(
          flyToRef.current,
          ctrl.target,
          camera.position,
          playerVillagePos.x,
          playerVillagePos.y,
          playerVillagePos.z,
          playerVillagePos.x + HOME_CITY_ENTRY_OFFSET.x,
          playerVillagePos.y + HOME_CITY_ENTRY_OFFSET.y,
          playerVillagePos.z + HOME_CITY_ENTRY_OFFSET.z,
          {
            prefersReducedMotion,
            oceanLevel: effectiveOceanLevel,
            getGroundY: (vx, vz) => getTerrainHeight(vx, vz, biomeProfile),
          },
        );
        onWorldViewportModeChangeRef.current?.('city');
      }
    }

    // پیشروی ملایم زمان روز از ۰ تا ۲۴ (با اعمال ضریب انبساط/انقباض زمانی قوانین دائو)
    timeOfDayRef.current =
      (timeOfDayRef.current +
        dt * HOURS_PER_SECOND * daoAtmosphereProfile.timeDilationFactor) %
      24;
    const hour = timeOfDayRef.current;

    // زاویه مداری خورشید: طلوع در ۶، اوج در ۱۲، غروب در ۱۸، نیمه‌شب در ۲۴/۰
    const sunAngle = ((hour - 6) / 24) * Math.PI * 2;
    const sunSin = Math.sin(sunAngle);
    const sunCos = Math.cos(sunAngle);
    const sunUp = sunSin >= 0;

    // محاسبه شدت غروب/طلوع و شب برای انتقال نرم نور و آسمان
    const dawnGlow = Math.exp(-Math.pow((hour - 6.1) / 1.35, 2));
    const sunsetGlow = Math.exp(-Math.pow((hour - 18.0) / 1.35, 2));
    const twilightPeak = Math.min(1, dawnGlow + sunsetGlow);

    let rawNight = 0;
    if (hour >= 16.8 && hour < 19.2) {
      rawNight = smoothstep(16.8, 19.2, hour);
    } else if (hour >= 19.2 || hour < 4.8) {
      rawNight = 1;
    } else if (hour >= 4.8 && hour < 7.2) {
      rawNight = 1 - smoothstep(4.8, 7.2, hour);
    }
    rawNightRef.current = rawNight;

    // رنگ آسمان و مه بر اساس ساعت روز
    if (hour >= 8.0 && hour < 16.0) {
      _skyScratch.copy(daySkyColor);
    } else if (hour >= 16.0 && hour < 18.0) {
      _skyScratch.copy(daySkyColor).lerp(_dawnDuskSkyColor, smoothstep(16.0, 18.0, hour));
    } else if (hour >= 18.0 && hour < 19.6) {
      _skyScratch.copy(_dawnDuskSkyColor).lerp(_nightSkyColor, smoothstep(18.0, 19.6, hour));
    } else if (hour >= 19.6 || hour < 4.5) {
      _skyScratch.copy(_nightSkyColor);
    } else if (hour >= 4.5 && hour < 6.2) {
      _skyScratch.copy(_nightSkyColor).lerp(_dawnDuskSkyColor, smoothstep(4.5, 6.2, hour));
    } else {
      _skyScratch.copy(_dawnDuskSkyColor).lerp(daySkyColor, smoothstep(6.2, 8.0, hour));
    }

    if (activeHellLayer) {
      _dynamicWeatherInputScratch.dtSeconds = dt;
      _dynamicWeatherInputScratch.isHellModeActive = true;
      _dynamicWeatherInputScratch.isModalOverlayOpen = isModalOverlayOpen;
      stepDynamicWeatherInPlace(_dynamicWeatherInputScratch, dynamicWeatherStateRef.current);
      updateSharedWeatherSurfaceUniforms({ isHellMode: true });
      updateSharedHeightFogUniforms({ isHellMode: true });
      _hellSkyColor.set(activeHellLayer.skyColor);
      _hellFogColor.set(activeHellLayer.fogColor);
      _hellLightColor.set(activeHellLayer.lightingColor);

      if (scene.background instanceof THREE.Color) {
        scene.background.copy(_hellFogColor);
      } else {
        scene.background = _hellFogColor.clone();
      }
      if (fogRef.current) {
        fogRef.current.color.copy(_hellFogColor);
        fogRef.current.near = 420;
        fogRef.current.far = 1520;
      }

      _sunTargetOffset.set(ctrl.target.x, ctrl.target.y, ctrl.target.z);
      if (sunLightRef.current) {
        sunTargetObj.position.copy(_sunTargetOffset);
        sunTargetObj.updateMatrixWorld();
        sunLightRef.current.position.set(
          _sunTargetOffset.x + sunCos * LIGHT_ORBIT_RADIUS,
          290,
          _sunTargetOffset.z + 180,
        );
        sunLightRef.current.color.copy(_hellLightColor);
        sunLightRef.current.intensity = 1.85;
      }
      if (hemiLightRef.current) {
        hemiLightRef.current.color.copy(_hellLightColor);
        hemiLightRef.current.groundColor.copy(_hellFogColor);
        hemiLightRef.current.intensity = 0.72;
      }
      if (fillLightRef.current) {
        fillLightRef.current.color.set(activeHellLayer.lavaColor);
        fillLightRef.current.intensity = 0.75;
      }
      if (villagePointLightRef.current) {
        villagePointLightRef.current.intensity = 2.2;
      }
      (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = 0.42;
      gl.toneMappingExposure = THREE.MathUtils.lerp(
        gl.toneMappingExposure,
        computeCinematicExposure({ isHellMode: true }),
        Math.min(1, dt * 3),
      );
    } else {
      const isOrbitalSpace = viewportModeRef.current === 'planet';
      const isCameraUnderwater =
        !isOrbitalSpace && camera.position.y < effectiveOceanLevel - 0.35;
      const phase12Atmo = evaluateAtmosphereLightingInPlace(
        _phase12AtmoScratch,
        hour / 24,
        season,
      );
      _phase12SkyColor.setRGB(phase12Atmo.skyR, phase12Atmo.skyG, phase12Atmo.skyB);
      _phase12SunColor.setRGB(phase12Atmo.sunR, phase12Atmo.sunG, phase12Atmo.sunB);
      _phase12AmbientColor.setRGB(
        phase12Atmo.ambientR,
        phase12Atmo.ambientG,
        phase12Atmo.ambientB,
      );

      const sensorySignalActive = sensorySignalRef?.current ?? sensorySignalPropRef.current;
      _sensoryBridgeOptionsScratch.dtSeconds = dt;
      _sensoryBridgeOptionsScratch.prefersReducedMotion = prefersReducedMotion;
      _sensoryBridgeOptionsScratch.thermalTier = sensoryThermalTier;
      _sensoryBridgeOptionsScratch.isModalOverlayOpen = isModalOverlayOpen;
      _sensoryBridgeOptionsScratch.effectiveMainHouseLevel = effectiveTownHallLevelForScene;
      _sensoryBridgeOptionsScratch.isOrbitalSpace = isOrbitalSpace;
      _sensoryBridgeOptionsScratch.isHellMode = false;
      _sensoryBridgeOptionsScratch.isUnderwater = isCameraUnderwater;
      const sensoryState = mapSensorySignalToRenderStateInto(
        sensorySignalActive,
        _sensoryBridgeOptionsScratch,
        sensoryRenderStateRef.current,
      );

      const fallbackClimateId =
        biomeProfile.theme === 'arctic'
          ? 28
          : biomeProfile.theme === 'desert'
            ? 3
            : biomeProfile.theme === 'oceanic'
              ? 14
              : biomeProfile.theme === 'volcanic'
                ? 30
                : season === 'winter'
                  ? 26
                  : season === 'autumn'
                    ? 14
                    : 7;
      _dynamicWeatherInputScratch.dtSeconds = dt;
      _dynamicWeatherInputScratch.climateCode = null;
      _dynamicWeatherInputScratch.dominantClimateId = sensoryState.hasSignal
        ? sensoryState.dominantClimateId
        : fallbackClimateId;
      _dynamicWeatherInputScratch.nightIntensity = rawNight;
      _dynamicWeatherInputScratch.windGain = sensoryState.hasSignal
        ? normalizeSensoryWindToWeatherGain(sensoryState.windGain, MAX_SENSORY_WIND_GAIN)
        : biomeProfile.theme === 'desert'
          ? 0.68
          : 0.22;
      _dynamicWeatherInputScratch.precipIntensity = sensoryState.hasSignal
        ? sensoryState.precipIntensity
        : biomeProfile.theme === 'oceanic'
          ? 0.65
          : biomeProfile.theme === 'arctic'
            ? 0.55
            : season === 'winter'
              ? 0.5
              : season === 'autumn'
                ? 0.45
                : 0.15;
      _dynamicWeatherInputScratch.precipType = sensoryState.hasSignal
        ? sensoryState.precipType
        : biomeProfile.theme === 'arctic' || season === 'winter'
          ? 'snow'
          : biomeProfile.theme === 'oceanic' || season === 'autumn'
            ? 'rain'
            : 'none';
      _dynamicWeatherInputScratch.tensionLevel = sensoryState.tensionLevel;
      _dynamicWeatherInputScratch.mainHouseLevel = effectiveTownHallLevelForScene;
      _dynamicWeatherInputScratch.graphicsQuality = graphicsQuality;
      _dynamicWeatherInputScratch.isAutoLite = livingWorldBudget.isLowSafeMode;
      _dynamicWeatherInputScratch.prefersReducedMotion = prefersReducedMotion;
      _dynamicWeatherInputScratch.isModalOverlayOpen = isModalOverlayOpen;
      _dynamicWeatherInputScratch.isHellModeActive = false;
      _dynamicWeatherInputScratch.isUnderwater = isCameraUnderwater;
      _dynamicWeatherInputScratch.isOrbitalSpace = isOrbitalSpace;
      const dynWeather = stepDynamicWeatherInPlace(
        _dynamicWeatherInputScratch,
        dynamicWeatherStateRef.current,
      );
      updateSharedWeatherSurfaceUniforms({
        rainWeight: dynWeather.rainWeight,
        stormWeight: dynWeather.stormWeight,
        snowWeight: dynWeather.snowWeight,
        elapsedSeconds: state.clock.elapsedTime,
        prefersReducedMotion,
        isHellMode: false,
        isUnderwater: isCameraUnderwater,
        isOrbitalSpace,
        graphicsQuality,
        isLowSafeMode: livingWorldBudget.isLowSafeMode,
        thermalTier: sensoryThermalTier,
      });

      const sensoryBlend = Math.min(
        MAX_SENSORY_ATMOSPHERE_TINT_BLEND,
        sensoryState.atmosphereTintBlendWeight,
      );
      if (sensoryBlend > 0.001) {
        _sensoryTintColorScratch.setRGB(
          sensoryState.atmosphereTintR,
          sensoryState.atmosphereTintG,
          sensoryState.atmosphereTintB,
        );
      }

      if (isCameraUnderwater) {
        _skyScratch.lerp(_underwaterFogColor, 0.7);
      } else {
        // Phase 12: smoothly blend sunset pink/amber & deep snowy-night sky tints
        _skyScratch.lerp(_phase12SkyColor, 0.34 + phase12Atmo.sunsetWeight01 * 0.26);
      }
      if (isOrbitalSpace) {
        _fogColorScratch.copy(_nightSkyColor).lerp(_skyScratch, 0.14);
      } else if (isCameraUnderwater) {
        _fogColorScratch.copy(_skyScratch);
      } else {
        // همگام‌سازی کامل رنگ مه افق و پس‌زمینه آسمان تا دامن افق زمین/دریا بدون مرز برش‌خورده در آسمان محو شود
        _fogColorScratch.copy(_skyScratch).lerp(_warmHorizonFogColor, (1 - rawNight) * 0.18);
        if (sensoryBlend > 0.001) {
          _fogColorScratch.lerp(_sensoryTintColorScratch, sensoryBlend * 0.85);
        }
        if (dynWeather.lightningFlashIntensity > 0.001) {
          _fogColorScratch.lerp(_lightningSkyTint, dynWeather.lightningFlashIntensity * 0.42);
        }
      }

      if (scene.background instanceof THREE.Color) {
        scene.background.copy(_fogColorScratch);
      } else {
        scene.background = _fogColorScratch.clone();
      }
      if (fogRef.current) {
        fogRef.current.color.copy(_fogColorScratch);
        const zoomFogFactor = smoothstep(240, CITY_TO_PLANET_ZOOM_THRESHOLD, camToTargetDist);
        computeAtmosphericFogBoundsInPlace(
          {
            isCameraUnderwater,
            isOrbitalSpace,
            zoomFogFactor,
            rawNight,
            twilightPeak,
            fogNearMultiplier: sensoryState.fogNearMultiplier * (1 - dynWeather.fogBoost * 0.22),
            fogFarMultiplier: sensoryState.fogFarMultiplier * (1 - dynWeather.fogBoost * 0.36),
          },
          _waterFogBoundsScratch,
        );
        const activeFogNear = isCameraUnderwater
          ? Math.max(58, _waterFogBoundsScratch.near)
          : _waterFogBoundsScratch.near;
        const activeFogFar = isCameraUnderwater
          ? Math.max(460, _waterFogBoundsScratch.far)
          : _waterFogBoundsScratch.far;
        fogRef.current.near = activeFogNear;
        fogRef.current.far = activeFogFar;
        waterAtmosphereRef.current.fogNear = activeFogNear;
        waterAtmosphereRef.current.fogFar = activeFogFar;
        waterAtmosphereRef.current.fogColor.copy(_fogColorScratch);
        updateSharedHeightFogUniforms({
          baseHeight: effectiveOceanLevel + 2.5,
          falloffHeight: 44,
          colorR: _fogColorScratch.r,
          colorG: _fogColorScratch.g,
          colorB: _fogColorScratch.b,
          fogNear: activeFogNear,
          fogFar: activeFogFar,
          isHellMode: false,
          isUnderwater: isCameraUnderwater,
          isOrbitalSpace,
          stormWeight: dynWeather.stormWeight,
          rainWeight: dynWeather.rainWeight,
          nightIntensity: rawNight,
          twilightPeak,
        });
      }

      // چرخش منبع نور اصلی (خورشید ساعت طلایی در روز، مهتاب ملایم در شب) روی مدار بالای دره ۲۴۰۰×۲۴۰۰
      _sunTargetOffset.set(ctrl.target.x, ctrl.target.y, ctrl.target.z);
      if (sunLightRef.current) {
        let sunOffX = 280;
        let sunOffY = 210;
        let sunOffZ = 190;
        if (sunUp) {
          const elev = Math.max(0.18, Math.min(0.68, sunSin * 0.72 + 0.14));
          sunOffX = sunCos * LIGHT_ORBIT_RADIUS;
          sunOffY = elev * LIGHT_ORBIT_RADIUS + 20;
          sunOffZ = 160 + sunSin * 60;
          const horizonFactor = 1 - smoothstep(0.0, 0.45, sunSin);
          _sunColorScratch
            .copy(_noonSunColor)
            .lerp(_horizonSunColor, horizonFactor * 0.65)
            .lerp(_phase12SunColor, 0.42);
          sunLightRef.current.color.copy(_sunColorScratch);
          const legacyDayIntensity = 1.45 + smoothstep(0.0, 0.35, sunSin) * 0.75;
          sunLightRef.current.intensity = THREE.MathUtils.lerp(
            legacyDayIntensity,
            phase12Atmo.sunIntensity,
            0.42,
          );
        } else {
          const moonSin = Math.max(0.2, -sunSin);
          const moonCos = -sunCos;
          sunOffX = moonCos * LIGHT_ORBIT_RADIUS;
          sunOffY = moonSin * LIGHT_ORBIT_RADIUS + 40;
          sunOffZ = 120 - sunSin * 50;
          _sunColorScratch.copy(_moonLightColor).lerp(_phase12SunColor, 0.45);
          sunLightRef.current.color.copy(_sunColorScratch);
          const legacyMoonIntensity = 0.55 + smoothstep(0.0, 0.35, -sunSin) * 0.42;
          sunLightRef.current.intensity = THREE.MathUtils.lerp(
            legacyMoonIntensity,
            phase12Atmo.sunIntensity,
            0.45,
          );
        }

        // سایه‌های شفاف قفل‌شده روی گرید تکسل (Texel-Snapped Camera-Following Shadow Frustum) — صفر تخصیص
        if (thermalProfile.enableShadows && shadowQualityConfig.shadowsEnabled && !isOrbitalSpace) {
          const shadowCfg = resolveShadowFrustumConfig({
            graphicsQuality,
            isLowSafeMode: livingWorldBudget.isLowSafeMode,
            shadowMapSize: thermalProfile.shadowMapSize,
            cameraDistance: camToTargetDist,
          });
          const snappedCenter = computeTexelSnappedShadowCenter(
            _sunTargetOffset.x,
            _sunTargetOffset.z,
            shadowCfg.frustumHalfSize,
            shadowCfg.shadowMapSize,
            _shadowCenterSnapScratch,
          );
          updateTexelSnappedShadowFrustumInPlace(
            sunLightRef.current,
            sunTargetObj,
            snappedCenter.x,
            _sunTargetOffset.y,
            snappedCenter.z,
            sunOffX,
            sunOffY,
            sunOffZ,
            shadowCfg.shadowMapSize,
            shadowCfg.frustumHalfSize,
            _texelSnapScratch,
          );
        } else {
          sunTargetObj.position.copy(_sunTargetOffset);
          sunTargetObj.updateMatrixWorld();
          sunLightRef.current.position.set(
            _sunTargetOffset.x + sunOffX,
            sunOffY,
            _sunTargetOffset.z + sunOffZ,
          );
        }
      }

      // نور محیطی آسمان/زمین (Hemisphere) و نور تکمیلی (Fill)
      if (hemiLightRef.current) {
        _hemiSkyScratch
          .copy(_dayHemiSkyColor)
          .lerp(_duskHemiSkyColor, twilightPeak * 0.85)
          .lerp(_nightHemiSkyColor, rawNight)
          .lerp(_phase12AmbientColor, 0.38);
        if (sensoryBlend > 0.001) {
          _hemiSkyScratch.lerp(_sensoryTintColorScratch, sensoryBlend);
        }
        _hemiGroundScratch
          .copy(_dayHemiGroundColor)
          .lerp(_nightHemiGroundColor, rawNight);
        hemiLightRef.current.color.copy(_hemiSkyScratch);
        hemiLightRef.current.groundColor.copy(_hemiGroundScratch);
        hemiLightRef.current.intensity =
          THREE.MathUtils.lerp(
            0.88 - rawNight * 0.48,
            phase12Atmo.ambientIntensity,
            0.42,
          ) +
          dynWeather.lightningFlashIntensity * 0.85;
      }

      if (fillLightRef.current) {
        _fillColorScratch
          .copy(_dayFillColor)
          .lerp(_duskFillColor, twilightPeak * 0.9)
          .lerp(_nightFillColor, rawNight * 0.78)
          .lerp(_phase12AmbientColor, 0.32);
        if (daoAtmosphereProfile.hasActiveLaws) {
          _daoAmbientScratch.set(daoAtmosphereProfile.ambientTintHex);
          _fillColorScratch.lerp(_daoAmbientScratch, 0.48);
        }
        if (sensoryBlend > 0.001) {
          _fillColorScratch.lerp(_sensoryTintColorScratch, sensoryBlend * 0.72);
        }
        fillLightRef.current.color.copy(_fillColorScratch);
        fillLightRef.current.intensity =
          (0.48 - rawNight * 0.25 + twilightPeak * 0.2 + phase12Atmo.snowRoofBlend01 * 0.08) *
            daoAtmosphereProfile.lightIntensityBoost +
          dynWeather.lightningFlashIntensity * 0.7;
      }

      if (villagePointLightRef.current) {
        const cityLightBoost = 0.72 + stageVisualProfile.cityLightDensity * 0.92;
        villagePointLightRef.current.intensity =
          (0.85 + rawNight * 1.95 + phase12Atmo.windowEmissiveIntensity * 0.14) * cityLightBoost;
      }

      // تنظیم شدت بازتاب محیطی (IBL) و نوردهی سینمایی تک‌پاس AgX/ACESFilmic در شب، غروب و روز
      (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity =
        0.86 - rawNight * 0.48 + twilightPeak * 0.08 + phase12Atmo.snowRoofBlend01 * 0.08;
      const climateWarmth =
        biomeProfile.theme === 'desert'
          ? 0.018
          : biomeProfile.theme === 'arctic'
            ? -0.016
            : biomeProfile.theme === 'volcanic'
              ? 0.012
              : 0;
      const finalCalib = resolveFinalToneMappingCalibration(
        graphicsQuality,
        isPostProcessingActive,
        preferAgx,
        rawNight,
        twilightPeak,
        _finalTmCalibScratch,
      );
      if (atmosphereRuntimeRef) {
        const atmRt = atmosphereRuntimeRef.current;
        atmRt.bloomIntensity = finalCalib.bloomIntensity;
        atmRt.bloomThreshold = finalCalib.bloomThreshold;
        atmRt.toneMappingMode =
          finalCalib.postProcessingMode === 'agx' ? 'agx' : 'aces_filmic';
        atmRt.exposure = finalCalib.exposure;
        atmRt.climateTintStrength = finalCalib.climateTintStrength;
      }
      gl.toneMappingExposure = THREE.MathUtils.lerp(
        gl.toneMappingExposure,
        computeCinematicExposure({
          rawNight,
          twilightPeak,
          isHellMode: false,
          isUnderwater: isCameraUnderwater,
          preferAgx,
          climateWarmth,
        }),
        Math.min(1, dt * 3),
      );

      // به‌روزرسانی state بدون تخصیص برای شیدر آب استایلایزد
      const wAtmo = waterAtmosphereRef.current;
      wAtmo.nightIntensity = rawNight;
      wAtmo.twilightPeak = twilightPeak;
      wAtmo.windGain = sensoryState.windGain;
      if (sunLightRef.current) {
        wAtmo.sunDirX = sunLightRef.current.position.x - _sunTargetOffset.x;
        wAtmo.sunDirY = sunLightRef.current.position.y;
        wAtmo.sunDirZ = sunLightRef.current.position.z - _sunTargetOffset.z;
        wAtmo.sunColor.copy(sunLightRef.current.color);
      }
    }

    // جابه‌جایی گنبد آسمان، ستاره‌ها و قرص خورشید و ماه همراه مرکز دید بازیکن
    if (skyDomeGroupRef.current) {
      skyDomeGroupRef.current.position.set(_sunTargetOffset.x, 0, _sunTargetOffset.z);
    }

    const elapsedSec = state.clock.getElapsedTime();
    const daoPulse = evaluateAtmosphericPulseOffset(daoAtmosphereProfile, elapsedSec);
    const isOrbitalSpaceActive = !isHellMode && viewportModeRef.current === 'planet';

    if (
      orbitalPlanetGlobeGroupRef.current &&
      isOrbitalSpaceActive &&
      !prefersReducedMotion &&
      !isTerraformingActive
    ) {
      orbitalPlanetGlobeGroupRef.current.rotation.y +=
        dt * 0.016 * daoAtmosphereProfile.planetSpinMultiplier;
    }
    if (orbitalPlanetCloudMeshRef.current && isOrbitalSpaceActive && !prefersReducedMotion) {
      orbitalPlanetCloudMeshRef.current.rotation.y +=
        dt * 0.009 * daoAtmosphereProfile.cloudSpeedMultiplier;
    }

    if (orbitalRingGroupRef.current && isOrbitalSpaceActive && !prefersReducedMotion) {
      orbitalRingGroupRef.current.rotation.z +=
        dt * 0.032 * daoAtmosphereProfile.planetSpinMultiplier;
    }

    if (daoManifestationGroupRef.current && isOrbitalSpaceActive && !prefersReducedMotion) {
      updateDaoManifestationGroup(
        daoManifestationGroupRef.current,
        elapsedSec,
        dt * daoAtmosphereProfile.timeDilationFactor,
      );
      daoManifestationGroupRef.current.position.y =
        daoAtmosphereProfile.gravityBobAmplitude > 0
          ? daoPulse.bobY * DAO_MANIFESTATION_PLANET_RADIUS * 0.14
          : 0;
    }

    if (visualEvolutionGroupRef.current && isOrbitalSpaceActive && !prefersReducedMotion) {
      updateVisualEvolutionGroup(visualEvolutionGroupRef.current, elapsedSec);
      if (visualEvolutionHostRef.current) {
        visualEvolutionHostRef.current.rotation.y +=
          dt * 0.016 * daoAtmosphereProfile.planetSpinMultiplier;
      }
    }

    if (
      livingCityDynamicsGroupRef.current &&
      !isSceneTownHallLv1 &&
      !isOrbitalSpaceActive &&
      !isHellModeActive &&
      !prefersReducedMotion
    ) {
      updateLivingCityDynamicsGroup(
        livingCityDynamicsGroupRef.current,
        livingCityProfileRef.current,
        elapsedSec,
        timeOfDayRef.current,
      );
    }

    smoothedDeltaRef.current = updateSmoothedFrameDelta(smoothedDeltaRef.current, delta);
    lodFrameCounterRef.current += 1;

    if (lodFrameCounterRef.current % 10 === 0) {
      const focusX = focusTargetRef.current.x;
      const focusY = ctrl.target.y;
      const focusZ = focusTargetRef.current.z;
      const dfx = focusX - lastCityLodFocusRef.current.x;
      const dfz = focusZ - lastCityLodFocusRef.current.z;
      if (dfx * dfx + dfz * dfz > 256) {
        lastCityLodFocusRef.current.x = focusX;
        lastCityLodFocusRef.current.y = focusY;
        lastCityLodFocusRef.current.z = focusZ;
        computeCityLodMap(
          citySpatialNodes,
          focusX,
          focusY,
          focusZ,
          mobileGraphicsBudget.maxVisibleDetailedCities,
          isOrbitalSpaceActive ? 0 : 620,
          isOrbitalSpaceActive ? 420 : 1320,
          cityLodWorkingMapRef.current,
        );
        const activeMap = cityLodActiveMapRef.current;
        const workingMap = cityLodWorkingMapRef.current;
        let lodMapChanged = activeMap.size !== workingMap.size;
        if (!lodMapChanged) {
          for (let i = 0; i < citySpatialNodes.length; i += 1) {
            const nodeId = citySpatialNodes[i].id;
            if (activeMap.get(nodeId) !== workingMap.get(nodeId)) {
              lodMapChanged = true;
              break;
            }
          }
        }
        if (lodMapChanged) {
          activeMap.clear();
          for (let i = 0; i < citySpatialNodes.length; i += 1) {
            const nodeId = citySpatialNodes[i].id;
            const nextTier = workingMap.get(nodeId);
            if (nextTier) {
              activeMap.set(nodeId, nextTier);
            }
          }
          setCityLodRevision((rev) => rev + 1);
        }
      }
    }

    _daoLodInput.cameraDistance = state.camera.position.length();
    _daoLodInput.planetRadius = DAO_MANIFESTATION_PLANET_RADIUS;
    _daoLodInput.smoothedDeltaSeconds = smoothedDeltaRef.current;
    _daoLodInput.maxPilgrimInstances = ecosystemReactionProfileRef.current.pilgrimCount;
    _daoLodInput.maxSwarmInstances = ecosystemReactionProfileRef.current.swarmCount;
    _daoLodInput.isMobileViewport = state.size.width <= 768;
    const lod = computeDao3DLodDirective(_daoLodInput, _daoLodDirective);

    const daoDomainFusionRoot =
      daoDomainFusionGroupRef.current ??
      daoDomainFusionHostRef.current?.getObjectByName('dao_domain_fusion_root');
    if (daoDomainFusionRoot) {
      daoDomainFusionRoot.visible =
        isOrbitalSpaceActive && (lod.showAvatarAndDomain || lod.showFusionArcs);
    }

    const daoEcosystemRoot =
      daoEcosystemReactionGroupRef.current ??
      daoEcosystemReactionHostRef.current?.getObjectByName('dao_ecosystem_reaction_root');
    if (daoEcosystemRoot) {
      daoEcosystemRoot.visible = isOrbitalSpaceActive && lod.showEcosystemAndPilgrims;
      const pilgrimsChild = daoEcosystemRoot.getObjectByName('citizen_pilgrims_instanced');
      if (pilgrimsChild instanceof THREE.InstancedMesh) {
        pilgrimsChild.count = Math.min(
          lod.activePilgrimCount,
          pilgrimsChild.instanceMatrix.count,
        );
      }
      const swarmChild = daoEcosystemRoot.getObjectByName('ecosystem_swarm_instanced');
      if (swarmChild instanceof THREE.InstancedMesh) {
        swarmChild.count = Math.min(
          lod.activeSwarmCount,
          swarmChild.instanceMatrix.count,
        );
      }
    }

    if (
      daoDomainFusionGroupRef.current &&
      isOrbitalSpaceActive &&
      !prefersReducedMotion &&
      (lod.showAvatarAndDomain || lod.showFusionArcs)
    ) {
      updateDomainAndFusion3DGroup(
        daoDomainFusionGroupRef.current,
        avatarDomainProfileRef.current,
        daoFusionProfileRef.current,
        elapsedSec,
      );
    }

    if (daoEcosystemReactionGroupRef.current && isOrbitalSpaceActive && !prefersReducedMotion) {
      if (
        lod.showEcosystemAndPilgrims &&
        lodFrameCounterRef.current % lod.animationStride === 0
      ) {
        updateDaoEcosystemReactionGroup(
          daoEcosystemReactionGroupRef.current,
          ecosystemReactionProfileRef.current,
          DAO_MANIFESTATION_PLANET_RADIUS,
          elapsedSec,
        );
      }
      if (daoEcosystemReactionHostRef.current && lod.showEcosystemAndPilgrims) {
        daoEcosystemReactionHostRef.current.rotation.y +=
          dt * 0.016 * daoAtmosphereProfile.planetSpinMultiplier;
      }
    }

    if (daoAtmosphereShellRef.current && daoAtmosphereShellMatRef.current) {
      const showAura = isOrbitalSpaceActive && daoAtmosphereProfile.hasActiveLaws;
      daoAtmosphereShellRef.current.visible = showAura;
      if (showAura) {
        daoAtmosphereShellRef.current.scale.setScalar(
          prefersReducedMotion ? 1 : daoPulse.scalePulse,
        );
        daoAtmosphereShellMatRef.current.color.set(
          daoAtmosphereProfile.atmosphereTintHex,
        );
        daoAtmosphereShellMatRef.current.opacity = Math.min(
          0.42,
          daoAtmosphereProfile.atmosphereGlowIntensity *
            0.18 *
            (prefersReducedMotion ? 1 : daoPulse.glowMultiplier),
        );
      }
    }

    const moonSin = -sunSin;
    const moonCos = -sunCos;
    const celestialRt = celestialSkyRuntimeRef.current;
    const isCameraUnderwaterSky =
      !activeHellLayer &&
      viewportModeRef.current !== 'planet' &&
      camera.position.y < effectiveOceanLevel - 0.35;
    celestialRt.nightIntensity = rawNight;
    celestialRt.moonElevationSin = moonSin;
    celestialRt.moonLocalX = moonCos * SKY_CELESTIAL_RADIUS;
    celestialRt.moonLocalY = moonSin * SKY_CELESTIAL_RADIUS + 80;
    celestialRt.moonLocalZ = -240;
    celestialRt.isHellMode = Boolean(activeHellLayer);
    celestialRt.isUnderwater = isCameraUnderwaterSky;
    celestialRt.isOrbitalSpace = !activeHellLayer && viewportModeRef.current === 'planet';
    celestialRt.nesyanPresence = sensoryRenderStateRef.current.nesyanPresence;
    celestialRt.crisisTension = sensoryRenderStateRef.current.tensionLevel;
    celestialRt.spinMultiplier = daoAtmosphereProfile.planetSpinMultiplier;

    if (sunDiscRef.current && sunDiscMatRef.current) {
      const sunLocalX = sunCos * SKY_CELESTIAL_RADIUS;
      const sunLocalY = sunSin * SKY_CELESTIAL_RADIUS + 80;
      const sunLocalZ = -280;
      sunDiscRef.current.visible = !activeHellLayer && sunSin > -0.06;
      sunDiscRef.current.position.set(sunLocalX, sunLocalY, sunLocalZ);
      const horiz = 1 - smoothstep(-0.02, 0.32, sunSin);
      _sunColorScratch.copy(_sunDiscNoonColor).lerp(_sunDiscHorizonColor, horiz);
      sunDiscMatRef.current.color.copy(_sunColorScratch);

      if (godRaysRuntimeRef) {
        const gr = godRaysRuntimeRef.current;
        const grExposure = computeGodRaysExposure({
          sunElevationSin: sunSin,
          rawNight,
          twilightPeak,
          isHellMode: Boolean(activeHellLayer),
          isUnderwater: camera.position.y < effectiveOceanLevel - 0.35,
          isOrbitalSpace: viewportModeRef.current === 'planet',
          prefersReducedMotion,
        });
        gr.visible = grExposure > 0.005;
        gr.exposure = grExposure;
        gr.sunWorldX = _sunTargetOffset.x + sunLocalX;
        gr.sunWorldY = sunLocalY;
        gr.sunWorldZ = _sunTargetOffset.z + sunLocalZ;
        gr.colorHex = `#${_sunColorScratch.getHexString()}`;
      }
    }

    // همگام‌سازی بسیار سبک وضعیت روز/شب برای آیکون گوشه و چراغ‌های پنجره‌ها
    const quantizedNight = Math.round(rawNight * 20) / 20;
    const isDay = hour >= 6 && hour < 18.5;
    let phase: DayNightPhase = 'day';
    if (hour >= 5 && hour < 7.5) {
      phase = 'dawn';
    } else if (hour >= 7.5 && hour < 16.5) {
      phase = 'day';
    } else if (hour >= 16.5 && hour < 19) {
      phase = 'sunset';
    } else {
      phase = 'night';
    }

    const quantizedHour = Math.round(hour * 4) / 4;
    const prevHud = lastHudSyncRef.current;
    if (
      prevHud.isDay !== isDay ||
      prevHud.phase !== phase ||
      prevHud.nightIntensity !== quantizedNight ||
      Math.abs((prevHud.timeOfDay ?? INITIAL_TIME_OF_DAY) - quantizedHour) >= 0.25
    ) {
      const nextHud: DayNightHudState = {
        isDay,
        phase,
        nightIntensity: quantizedNight,
        timeOfDay: quantizedHour,
      };
      lastHudSyncRef.current = nextHud;
      onDayNightHudSync(nextHud);
    }
  });

  const playerVillageRaceStyle = useMemo(
    () => resolveCityStyleFromRace(`${race || ''} ${seedSkin.title}`),
    [race, seedSkin.title],
  );

  const builtWorkplacesSet = useMemo<ReadonlySet<string> | undefined>(() => {
    if (!Array.isArray(builtProfessionWorkplaces)) return undefined;
    return new Set(builtProfessionWorkplaces);
  }, [builtProfessionWorkplaces]);

  const effectiveTownHallLevelForScene = sanitizeMainHouseLevel(
    townHallLevel ?? houseUpgradeLevel ?? playerLevel ?? 1,
  );

  const villageLocalObstacles = useMemo<CollisionCircle[]>(() => {
    const list: CollisionCircle[] = [];
    const builtPlotKinds = new Set<string>();
    builtPlots.forEach((bp) => {
      if (bp?.kind) builtPlotKinds.add(bp.kind);
      const subKind = (bp as { subKind?: string } | undefined)?.subKind;
      if (typeof subKind === 'string' && subKind) builtPlotKinds.add(subKind);
    });
    const visibleVillageBuildings = Math.min(
      VILLAGE_BUILDINGS.length,
      Math.max(10, 8 + Math.floor(population / 120)),
    );
    VILLAGE_BUILDINGS.slice(0, visibleVillageBuildings).forEach((b) => {
      if (b.kind === 'temple' && effectiveTownHallLevelForScene < 3) return;
      const isBuilt =
        builtPlotKinds.has(b.kind) ||
        (b.kind === 'university' && builtPlotKinds.has('lab')) ||
        (builtWorkplacesSet?.has(b.kind) ?? false);
      if (effectiveTownHallLevelForScene <= 1 && !isBuilt) return;
      if (
        (b.kind === 'bakery' ||
          b.kind === 'blacksmith' ||
          b.kind === 'school' ||
          b.kind === 'university') &&
        builtWorkplacesSet !== undefined &&
        !isBuilt
      ) {
        return;
      }
      const r =
        b.kind === 'barracks' || b.kind === 'university'
          ? 0.8
          : b.kind === 'temple' || b.kind === 'school'
            ? 0.74
            : b.kind === 'blacksmith' || b.kind === 'bakery'
              ? 0.68
              : 0.56;
      list.push({
        id: `vb_${b.id}`,
        x: b.position[0],
        z: b.position[2],
        radius: r * b.scale,
      });
    });
    builtPlots.forEach((bp) => {
      const spec = BUILD_PLOTS.find((p) => p.id === bp.plotId);
      if (!spec) return;
      const r = bp.kind === 'barracks' ? 0.56 : 0.62;
      list.push({
        id: `vp_${bp.plotId}`,
        x: spec.position[0],
        z: spec.position[2],
        radius: r,
      });
    });
    PROFESSION_WORKPLACE_SPECS.forEach((wp) => {
      if (builtWorkplacesSet !== undefined) {
        if (!builtWorkplacesSet.has(wp.buildingKey)) return;
      } else if (
        !shouldShowProfessionBuilding3D(wp.buildingKey, effectiveTownHallLevelForScene, false)
      ) {
        return;
      }
      list.push({
        id: wp.id,
        x: wp.x,
        z: wp.z,
        radius: wp.footprintRadius * wp.scale,
      });
    });
    const tier: 1 | 2 | 3 = playerLevel >= 5 ? 3 : playerLevel >= 3 ? 2 : 1;
    list.push(...buildPlayerSettlementLocalObstacles(tier));
    return list;
  }, [population, builtPlots, playerLevel, effectiveTownHallLevelForScene, builtWorkplacesSet]);

  const innerVillageBuildingAnchors = useMemo<SettlementBuildingAnchor[]>(() => {
    const anchors: SettlementBuildingAnchor[] = [];
    const builtPlotKinds = new Set<string>();
    builtPlots.forEach((bp) => {
      if (bp?.kind) builtPlotKinds.add(bp.kind);
      const subKind = (bp as { subKind?: string } | undefined)?.subKind;
      if (typeof subKind === 'string' && subKind) builtPlotKinds.add(subKind);
    });
    const visibleVillageBuildings = Math.min(
      VILLAGE_BUILDINGS.length,
      Math.max(10, 8 + Math.floor(population / 120)),
    );
    const sampleLocalY = (lx: number, lz: number) => {
      const wx = playerVillagePos.x + lx * WORLD_SCALE;
      const wz = playerVillagePos.z + lz * WORLD_SCALE;
      const localY = (getBiomeGroundY(wx, wz) - playerVillagePos.y) / WORLD_SCALE;
      return Math.max(0, localY);
    };
    VILLAGE_BUILDINGS.slice(0, visibleVillageBuildings).forEach((b) => {
      if (b.kind === 'temple' && effectiveTownHallLevelForScene < 3) return;
      const isBuilt =
        builtPlotKinds.has(b.kind) ||
        (b.kind === 'university' && builtPlotKinds.has('lab')) ||
        (builtWorkplacesSet?.has(b.kind) ?? false);
      if (effectiveTownHallLevelForScene <= 1 && !isBuilt) return;
      anchors.push({
        x: b.position[0],
        y: sampleLocalY(b.position[0], b.position[2]),
        z: b.position[2],
      });
    });
    builtPlots.forEach((bp) => {
      const spec = BUILD_PLOTS.find((p) => p.id === bp.plotId);
      if (!spec) return;
      anchors.push({
        x: spec.position[0],
        y: sampleLocalY(spec.position[0], spec.position[2]),
        z: spec.position[2],
      });
    });
    return anchors;
  }, [population, builtPlots, getBiomeGroundY, playerVillagePos.x, playerVillagePos.y, playerVillagePos.z]);

  const capitalNightWindowAnchors = useMemo<NightWindowAnchor[]>(
    () =>
      innerVillageBuildingAnchors.map((a, idx) => ({
        x: a.x,
        y: a.y,
        z: a.z,
        rotationY: (idx * 1.15) % (Math.PI * 2),
        scale: 1,
      })),
    [innerVillageBuildingAnchors],
  );

  const playerVillageWorldObstacles = useMemo<CollisionCircle[]>(
    () =>
      villageLocalObstacles.map((o) => ({
        id: o.id ? `pv_${o.id}` : undefined,
        x: playerVillagePos.x + o.x * WORLD_SCALE,
        z: playerVillagePos.z + o.z * WORLD_SCALE,
        radius: o.radius * WORLD_SCALE,
      })),
    [villageLocalObstacles, playerVillagePos.x, playerVillagePos.z],
  );

  const allWorldObstacles = useMemo<CollisionCircle[]>(
    () => [...landmarkObstacles, ...playerVillageWorldObstacles, ...scatterObstacles],
    [landmarkObstacles, playerVillageWorldObstacles, scatterObstacles],
  );
  if (worldObstaclesRef) {
    worldObstaclesRef.current = allWorldObstacles;
  }

  const playerVillageXZ = useMemo(
    () => ({ x: playerVillagePos.x, z: playerVillagePos.z }),
    [playerVillagePos.x, playerVillagePos.z],
  );
  const playerVillageOriginTuple = useMemo<[number, number]>(
    () => [playerVillagePos.x, playerVillagePos.z],
    [playerVillagePos.x, playerVillagePos.z],
  );

  const skyIslandGroundShadows = useMemo(() => {
    if (!isMythicOrAngelicSeed(seedSkin)) return undefined;
    const count = isHighQuality ? FLOATING_SKY_CITIES.length : Math.min(3, FLOATING_SKY_CITIES.length);
    return FLOATING_SKY_CITIES.slice(0, count).map((city) => ({
      x: city.position[0],
      z: city.position[2],
      radius: 56 * city.scale,
    }));
  }, [seedSkin, isHighQuality]);

  const workplaceDecalAnchors = useMemo<ContactAoAnchorInput[]>(() => {
    const anchors: ContactAoAnchorInput[] = [];
    for (let i = 0; i < PROFESSION_WORKPLACE_SPECS.length; i += 1) {
      const wp = PROFESSION_WORKPLACE_SPECS[i];
      if (builtWorkplacesSet !== undefined) {
        if (!builtWorkplacesSet.has(wp.buildingKey)) continue;
      } else if (
        !shouldShowProfessionBuilding3D(wp.buildingKey, effectiveTownHallLevelForScene, false)
      ) {
        continue;
      }
      anchors.push({
        x: wp.x,
        z: wp.z + 0.72,
        radius: wp.footprintRadius * wp.scale,
        rotY: wp.rotationY,
      });
    }
    return anchors;
  }, [builtWorkplacesSet, effectiveTownHallLevelForScene]);

  const raidDecalPoints = useMemo<ContactAoRaidPoint[]>(() => {
    if (!raidMonsters || raidMonsters.length === 0 || effectiveTownHallLevelForScene <= 1) {
      return [];
    }
    return raidMonsters.map((m) => ({
      x: m.x,
      z: m.z,
      isAttacking: m.state === 'attacking',
    }));
  }, [raidMonsters, effectiveTownHallLevelForScene]);

  // Update Spatial Influence Map on discrete scene changes (zero work inside useFrame)
  useEffect(() => {
    const map = citizenInfluenceMapRef.current;
    const sources = citizenInfluenceSourcesScratchRef.current;
    sources.length = 0;

    configureSpatialInfluenceWorldBoundsInPlace(
      map,
      640,
      playerVillagePos.x,
      playerVillagePos.z,
    );

    sources.push({
      x: playerVillagePos.x,
      z: playerVillagePos.z,
      strength: 1.4,
      kind: 'main_house',
      radius: 90,
    });

    for (let i = 0; i < innerVillageBuildingAnchors.length; i += 1) {
      const a = innerVillageBuildingAnchors[i];
      sources.push({
        x: playerVillagePos.x + a.x * WORLD_SCALE,
        z: playerVillagePos.z + a.z * WORLD_SCALE,
        strength: 0.45,
        kind: 'workshop',
        radius: 60,
      });
    }

    // Strict Lv.1 Calm Rule: never stamp danger sources when main house is Lv.1
    if (effectiveTownHallLevelForScene >= 2) {
      if (raidMonsters && raidMonsters.length > 0) {
        for (let i = 0; i < raidMonsters.length; i += 1) {
          const m = raidMonsters[i];
          if (!m || !Number.isFinite(m.x) || !Number.isFinite(m.z)) continue;
          sources.push({
            x: m.x,
            z: m.z,
            strength: m.state === 'attacking' ? 2.8 : 1.35,
            kind: 'raid_monster',
            radius: 170,
          });
        }
      }
      if (activeGangCount >= 2) {
        sources.push({
          x: playerVillagePos.x + VILLAGE_RADIUS * WORLD_SCALE * 0.72,
          z: playerVillagePos.z + VILLAGE_RADIUS * WORLD_SCALE * 0.72,
          strength: 0.75 + Math.min(1.5, (activeGangCount - 2) * 0.35),
          kind: 'nesyan_tension',
          radius: 110,
        });
      }
    }

    resetAndStampInfluenceMapInPlace(map, sources);
    diffuseInfluenceMapInPlace(map, 0.35, 0.94);
    diffuseInfluenceMapInPlace(map, 0.3, 0.94);
    findTacticalSectorSummaryInto(map, citizenInfluenceSummaryRef.current);
  }, [
    raidMonsters,
    activeGangCount,
    innerVillageBuildingAnchors,
    effectiveTownHallLevelForScene,
    playerVillagePos.x,
    playerVillagePos.z,
  ]);
  const activeDaoLawIds = useMemo(
    () => activeDaoManifestations.map((law) => `${law.id}_${law.primaryPillar}_${law.nameEn}`),
    [activeDaoManifestations],
  );
  const builtFarmsCount = useMemo(
    () => builtPlots.filter((p) => p.kind === 'farm').length,
    [builtPlots],
  );

  return (
    <>
      <color
        attach="background"
        args={[
          activeHellLayer
            ? activeHellLayer.fogColor
            : _fogColorScratch.copy(daySkyColor).lerp(_warmHorizonFogColor, 0.18).getStyle(),
        ]}
      />
      <fog
        ref={fogRef}
        attach="fog"
        args={[
          activeHellLayer
            ? activeHellLayer.fogColor
            : _fogColorScratch.copy(daySkyColor).lerp(_warmHorizonFogColor, 0.18).getStyle(),
          activeHellLayer ? 360 : 420,
          activeHellLayer ? 1480 : 1680,
        ]}
      />

      {/* دوربین پرسپکتیو بدون بازنشانی position در رندرهای مجدد */}
      <PerspectiveCamera
        makeDefault
        fov={44}
        near={isHellMode ? 0.5 : 2}
        far={6800}
      />

      <ProceduralEnvironment
        graphicsQuality={graphicsQuality}
        isAutoLite={livingWorldBudget.isLowSafeMode}
        waterAtmosphereRef={waterAtmosphereRef}
      />

      {/* گنبد آسمان رویه‌ای: ستاره‌های چندلایه، نوار کهکشان راه شیری، شهاب‌سنگ‌ها، قرص ماه با هاله، قرص خورشید و کره سیاره */}
      <group ref={skyDomeGroupRef} position={[playerVillagePos.x, 0, playerVillagePos.z]}>
        <CelestialNightSky3D
          seed={planetId || seedSkin.id}
          graphicsQuality={graphicsQuality}
          isAutoLite={livingWorldBudget.isLowSafeMode}
          prefersReducedMotion={prefersReducedMotion}
          isModalOverlayOpen={isModalOverlayOpen}
          isIranShahrActive={isIranShahrActive}
          runtimeRef={celestialSkyRuntimeRef}
        />
        <mesh ref={sunDiscRef} position={[800, 750, -280]}>
          <sphereGeometry args={[52, 16, 16]} />
          <meshBasicMaterial ref={sunDiscMatRef} color="#fef08a" fog={false} />
        </mesh>

        {/* کره سه‌بعدی سیاره هنگام زوم به بیرون یا انتخاب نمای مداری ('planet') */}
        <group
          ref={orbitalPlanetGlobeGroupRef}
          position={[0, ORBITAL_PLANET_CENTER_Y, 0]}
          visible={isOrbitalPlanetMode}
        >
          <mesh
            geometry={orbitalPlanetGeometries.landGeo}
            castShadow
            receiveShadow
            onPointerDown={handleOrbitalSpherePointerDown}
            onPointerMove={handleOrbitalSpherePointerMove}
            onPointerUp={handleSurfacePointerUp}
            onPointerOut={handleSurfacePointerLeave}
          >
            <meshStandardMaterial
              vertexColors
              roughness={0.86}
              metalness={0.05}
              fog={false}
            />
          </mesh>
          <mesh geometry={orbitalPlanetGeometries.oceanGeo} receiveShadow>
            <meshStandardMaterial
              color={biomeProfile.oceanColor}
              emissive={tintColor(biomeProfile.oceanColor, '#0c4a6e', 0.4)}
              emissiveIntensity={0.14}
              transparent
              opacity={0.78}
              roughness={0.18}
              metalness={0.68}
              fog={false}
            />
          </mesh>
          <mesh ref={orbitalPlanetCloudMeshRef} geometry={orbitalPlanetGeometries.cloudGeo}>
            <meshStandardMaterial
              color="#f8fafc"
              transparent
              opacity={0.16}
              roughness={0.95}
              metalness={0}
              depthWrite={false}
              fog={false}
            />
          </mesh>
        </group>

        {isOrbitalPlanetMode && stageVisualProfile.showOrbitalRing && (
          <group
            ref={orbitalRingGroupRef}
            position={[0, 340, 0]}
            rotation={[Math.PI * 0.44, 0, 0.14]}
            scale={stageVisualProfile.planetScale}
          >
            <mesh>
              <torusGeometry
                args={[
                  620,
                  4.5,
                  8,
                  graphicsQuality === 'low' ? 36 : graphicsQuality === 'medium' ? 56 : 80,
                ]}
              />
              <meshBasicMaterial
                color={seedSkin.accentColor}
                transparent
                opacity={stageVisualProfile.orbitalRingOpacity}
                depthWrite={false}
                fog={false}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
            {stageVisualProfile.stage >= 5 && graphicsQuality !== 'low' && (
              <mesh rotation={[0.16, 0.1, 0]}>
                <torusGeometry args={[520, 2.4, 8, graphicsQuality === 'medium' ? 48 : 72]} />
                <meshBasicMaterial
                  color={seedSkin.primaryColor}
                  transparent
                  opacity={Math.max(0.08, stageVisualProfile.orbitalRingOpacity * 0.72)}
                  depthWrite={false}
                  fog={false}
                  blending={THREE.AdditiveBlending}
                />
              </mesh>
            )}
          </group>
        )}
        <group
          ref={daoManifestationHostRef}
          position={[0, 340, 0]}
          visible={isOrbitalPlanetMode}
        />
        <group
          ref={visualEvolutionHostRef}
          position={[0, 340, 0]}
          visible={isOrbitalPlanetMode}
        />
        <group
          ref={daoDomainFusionHostRef}
          position={[0, 340, 0]}
          visible={
            isOrbitalPlanetMode && (avatarDomainProfile.active || daoFusionProfile.active)
          }
        />
        <group
          ref={daoEcosystemReactionHostRef}
          position={[0, 340, 0]}
          visible={isOrbitalPlanetMode}
        />
        <mesh
          ref={daoAtmosphereShellRef}
          geometry={daoAtmosphereShellGeo}
          position={[0, 340, 0]}
          visible={isOrbitalPlanetMode && daoAtmosphereProfile.hasActiveLaws}
        >
          <meshBasicMaterial
            ref={daoAtmosphereShellMatRef}
            color={daoAtmosphereProfile.atmosphereTintHex}
            transparent
            opacity={daoAtmosphereProfile.atmosphereGlowIntensity * 0.18}
            side={THREE.BackSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            fog={false}
          />
        </mesh>
      </group>

      <group
        ref={livingCityDynamicsHostRef}
        name="planet_living_city_dynamics_host"
        position={[playerVillagePos.x, playerVillagePos.y, playerVillagePos.z]}
        scale={WORLD_SCALE}
        visible={!isHellModeActive && !isOrbitalPlanetMode && !isSceneTownHallLv1}
      />

      {/* نورپردازی ساعت طلایی با سایه‌های نرم در مقیاس ۲۴۰۰×۲۴۰۰ */}
      <primitive object={sunTargetObj} />
      <hemisphereLight ref={hemiLightRef} args={['#9ad0ff', '#5d4d3a', 0.88]} />
      <directionalLight
        ref={sunLightRef}
        target={sunTargetObj}
        position={[playerVillagePos.x + 280, 210, playerVillagePos.z + 190]}
        intensity={2.15}
        color="#ffe4b5"
        castShadow={thermalProfile.enableShadows && shadowQualityConfig.shadowsEnabled}
        shadow-mapSize={[thermalProfile.shadowMapSize, thermalProfile.shadowMapSize]}
        shadow-camera-near={20}
        shadow-camera-far={1650}
        shadow-camera-left={-560}
        shadow-camera-right={560}
        shadow-camera-top={560}
        shadow-camera-bottom={-560}
        shadow-bias={shadowQualityConfig.shadowsEnabled ? shadowQualityConfig.bias : -0.0004}
        shadow-normalBias={shadowQualityConfig.shadowsEnabled ? shadowQualityConfig.normalBias : 0.035}
        shadow-radius={shadowQualityConfig.shadowsEnabled ? shadowQualityConfig.shadowRadius : 2.5}
      />
      <directionalLight
        ref={fillLightRef}
        position={[-360, 180, -340]}
        intensity={0.48}
        color="#9ad0ff"
      />

      {/* هاله جوّی پویا (Atmosphere Fresnel Glow Shader) که در حالت سبک ایمن برای کاهش فشار GPU خاموش می‌شود */}
      {!livingWorldBudget.isLowSafeMode && (
        <PlanetAtmosphereFresnel3D
          seedSkin={seedSkin}
          energyFactor={Math.min(
            1.65,
            reactiveProfile.energyFactor * 0.78 + stageVisualProfile.atmosphereIntensity * 0.62,
          )}
          magicIntensity={reactiveProfile.magicIntensity}
          nightIntensity={nightIntensity}
          isHellModeActive={isHellMode}
          focusTargetRef={focusTargetRef}
          prefersReducedMotion={prefersReducedMotion}
          season={season}
        />
      )}

      {/* سطح مسطح زمین و شهرها؛ در حالت نمای کروی سیاره ('planet') پنهان می‌شود تا فقط کره سه‌بعدی سیاره در مدار دیده شود */}
      <group visible={!isOrbitalPlanetMode}>
        {/* زمین بسیار بزرگ ۲۴۰۰×۲۴۰۰ با کوه‌های برفی، رودخانه‌های روان، دریاچه‌ها، دریا و زیست‌بوم‌ها */}
        <VastTerrain
          seedSkin={seedSkin}
          biomeProfile={biomeProfile}
          activeHellLayer={activeHellLayer}
          playerVillagePos={playerVillageXZ}
          rivalCityCenters={rivalCityCenters}
          natureIntensity={reactiveProfile.natureIntensity}
          warIntensity={reactiveProfile.warIntensity}
          energyFactor={reactiveProfile.energyFactor}
          prefersReducedMotion={prefersReducedMotion}
          graphicsQuality={graphicsQuality}
          thermalPresetId={thermalProfile.presetId}
          onScatterObstaclesReady={handleScatterObstaclesReady}
          onTerrainGeometryReady={handleVastTerrainGeometryReady}
          onTerrainPointerDown={handleCityTerrainPointerDown}
          onTerrainPointerMove={handleCityTerrainPointerMove}
          onTerrainPointerUp={handleSurfacePointerUp}
          onTerrainPointerLeave={handleSurfacePointerLeave}
          useLowPolyFlatShading={
            isTerraformingActive || terraformingRuntimeRef.current.hasUserEdits
          }
          isIranShahr={isIranShahrActive}
          isTownHallLv1={isSceneTownHallLv1}
          waterAtmosphereRef={waterAtmosphereRef}
          dynamicWeatherStateRef={dynamicWeatherStateRef}
          livingTramplePointsRef={livingTramplePointsRef}
          thermalTier={sensoryThermalTier}
        />

        {/* لایه سبک Contact AO + Surface Decals (حداکثر ۲ Draw Call، بدون SSAO سنگین) */}
        <ContactAoAndDecalsLayer3D
          graphicsQuality={graphicsQuality}
          isAutoLite={livingWorldBudget.isLowSafeMode}
          thermalTier={sensoryThermalTier}
          townHallLevel={effectiveTownHallLevelForScene}
          villageOrigin={playerVillageOriginTuple}
          getGroundY={getBiomeGroundY}
          waterLevel={effectiveOceanLevel}
          villageLocalObstacles={villageLocalObstacles}
          landmarkObstacles={landmarkObstacles}
          scatterObstacles={scatterObstacles}
          workplaceLocalAnchors={workplaceDecalAnchors}
          raidPoints={raidDecalPoints}
          worldScale={WORLD_SCALE}
          visible={!isOrbitalPlanetMode && !isHellMode}
          prefersReducedMotion={prefersReducedMotion}
          isModalOverlayOpen={isModalOverlayOpen}
          skyIslandShadows={skyIslandGroundShadows}
        />

        {/* لایه ابرهای رویه‌ای متحرک و سایه‌ساز در آسمان */}
        <ProceduralClouds
          isHighQuality={isHighQuality}
          prefersReducedMotion={prefersReducedMotion}
          nightIntensity={nightIntensity}
          activeHellLayer={activeHellLayer}
          seedSkin={seedSkin}
          cloudSpeedMultiplier={daoAtmosphereProfile.cloudSpeedMultiplier}
          maxInstances={livingWorldBudget.maxCloudInstances}
        />

        {/* سیستم ذرات آب‌وهوای پویا — در طبقات جهنم فعال می‌ماند؛ در رویه سیاره لایه یکپارچه موج 7B جایگزین می‌شود */}
        {Boolean(activeHellLayer) && (
          <DynamicWeatherParticles
            biomeProfile={biomeProfile}
            activeHellLayer={activeHellLayer}
            focusTargetRef={focusTargetRef}
            prefersReducedMotion={prefersReducedMotion}
            graphicsQuality={graphicsQuality}
            maxParticlesCap={livingWorldBudget.maxWeatherParticles}
          />
        )}

        {/* لایه آب‌وهوای پویا و شفق قطبی شبانه متصل به ۳۳ اقلیم (حداکثر ۲ Draw Call، بدون PointLight) */}
        {!isHellMode && (
          <DynamicWeatherAtmosphere3D
            weatherStateRef={dynamicWeatherStateRef}
            focusTargetRef={focusTargetRef}
            prefersReducedMotion={prefersReducedMotion}
            nightIntensityRef={rawNightRef}
            isModalOverlayOpen={isModalOverlayOpen}
            isHellModeActive={isHellMode}
          />
        )}

        {/* لول ۵: سقف ابرهای حجمی‌نما + صاعقه فرکتال سه‌بعدی (حداکثر +2 Draw Call، بدون PointLight) */}
        {!isHellMode && (
          <VolumetricCloudsAndLightning3D
            weatherStateRef={dynamicWeatherStateRef}
            focusTargetRef={focusTargetRef}
            sunDirRef={waterAtmosphereRef}
            graphicsQuality={graphicsQuality}
            isAutoLite={livingWorldBudget.isLowSafeMode}
            thermalTier={sensoryThermalTier}
            mainHouseLevel={effectiveTownHallLevelForScene}
            prefersReducedMotion={prefersReducedMotion}
            isModalOverlayOpen={isModalOverlayOpen}
            isHellModeActive={isHellMode}
            isOrbitalSpace={isOrbitalPlanetMode}
            waterLevel={effectiveOceanLevel}
          />
        )}

        {/* محیط زنده سه‌بعدی اختصاصی طبقه جهنم: دریاچه‌های گدازه درخشان، ستون‌های آتش و شیاطین گشت‌زن */}
        {isHellMode && activeHellLayer && (
          <HellLayerLiveEnvironment3D
            layer={activeHellLayer}
            getGroundY={getBiomeGroundY}
            lavaFloorY={effectiveOceanLevel}
            prefersReducedMotion={prefersReducedMotion}
            graphicsQuality={graphicsQuality}
            onChallengeHellLayer={onChallengeHellLayer}
          />
        )}

        {/* شکاف جهنمی، ستون‌های آتش، تختگاه ارباب تاریکی و شیاطین نگهبان هشت طبقه جهنم */}
        <Suspense fallback={null}>
          <HellWorld3D
            isHellModeActive={isHellMode}
            activeLayer={activeHellLayer}
            previewLayer={previewHellLayer}
            unlockedHellLayer={unlockedHellLayer}
            clearedHellLayers={clearedHellLayers}
            getGroundY={getBiomeGroundY}
            prefersReducedMotion={prefersReducedMotion}
            focusTargetRef={focusTargetRef}
            graphicsQuality={childGraphicsQuality}
            onActivateHellRift={onActivateHellRift}
            onChallengeHellLayer={onChallengeHellLayer}
          />
        </Suspense>

        {/* اجزای سطح سیاره (در حالت ورود به هشت طبقه جهنم پنهان می‌شوند تا اتمسفر کامل طبقه جهنم دیده شود) */}
        {!isHellMode && (
          <>
            {/* کوه آتشفشان فعال با ققنوس آتشین در مختصات خشک معتبرسنجی‌شده */}
            {biomeProfile.hasVolcano && (
              <ActiveVolcanoAndPhoenix
                position={[volcanoPos.x, volcanoPos.y, volcanoPos.z]}
                scaleMultiplier={(biomeProfile.isVolcanicShowcase ? 1.15 : 0.96) * WORLD_SCALE}
                prefersReducedMotion={prefersReducedMotion}
                isPhoenixTamed={tamedBeastKeys.has(buildBeastKey(planetId, 'volcano_phoenix'))}
                focusTargetRef={focusTargetRef}
                graphicsQuality={graphicsQuality}
                onSelectPhoenix={() =>
                  onOpenTameModal(createPhoenixTameTarget(planetId, seedSkin.id))
                }
              />
            )}

            {/* تایتان‌های یخی محافظ منطقه قطبی در شمال نقشه */}
            {iceTitanSpots.map((titan, idx) => (
              <IceTitanCreature
                key={`ice_titan_${idx}`}
                position={[titan.x, titan.y, titan.z]}
                rotationY={titan.rotY}
                phaseOffset={titan.phaseOffset}
                prefersReducedMotion={prefersReducedMotion}
                isTamed={tamedBeastKeys.has(buildBeastKey(planetId, `ice_titan_${idx}`))}
                focusTargetRef={focusTargetRef}
                graphicsQuality={graphicsQuality}
                onSelectTitan={() =>
                  onOpenTameModal(createIceTitanTameTarget(planetId, idx, seedSkin.id))
                }
              />
            ))}

            {/* بنای نمادین بزرگ سیاره، دروازه ۸ طبقه جهنم، ۴ شهر بومی ۱۰ برابری با مزارع و کارگران و ۴ دانجن */}
            <WorldLandmarks3D
              seedSkin={seedSkin}
              playerLevel={playerLevel}
              nativeCityStatuses={nativeCityStatuses}
              clearedDungeons={clearedDungeons}
              dungeonProgress={dungeonProgress}
              dungeonThreatStates={dungeonThreatStates}
              raidMonsters={raidMonsters}
              marchingArmies={marchingArmies}
              nearestCityNameByDungeonId={nearestCityNameByDungeonId}
              onMarchingArmyPhaseComplete={onMarchingArmyPhaseComplete}
              onSelectMarchingArmy={onSelectMarchingArmy}
              onSelectRaidMonster={onSelectRaidMonster}
              onDungeonPlacementsReady={onDungeonPlacementsReady}
              onCityPlacementsReady={handleCityPlacementsReady}
              onIranShahrMonumentPlacementsReady={onIranShahrMonumentPlacementsReady}
              onSelectCity={onSelectNativeCity}
              onSelectDungeon={onSelectDungeon}
              getGroundY={getBiomeGroundY}
              waterLevel={effectiveOceanLevel}
              findSafeDryLand={findSafeDryLand}
              playerVillagePosition={playerVillageXZ}
              prefersReducedMotion={prefersReducedMotion}
              nightIntensity={nightIntensity}
              focusTargetRef={focusTargetRef}
              graphicsQuality={childGraphicsQuality}
              isHellModeActive={isHellMode}
              activeHellLayerNumber={activeHellLayer?.layerNumber}
              onOpenHellGate={onActivateHellRift}
              onObstaclesReady={handleLandmarkObstaclesReady}
              worldObstacles={allWorldObstacles}
              onOpenBlackHoleMission={onOpenBlackHoleMission}
              onSelectSkyCity={onSelectSkyCity}
              saveId={saveId}
              planetId={planetId}
              planetName={planetName}
            />

            {/* لایه مستقل کیت .glb، گسترش خودکار سطح ۱ تا ۵ بر اساس سال بازی، شهروندان گشت‌زن و LOD موبایل برای هر شهر بومی/رقیب */}
            {cityPlacements
              .filter((city) => !city.isPlayerCity)
              .map((city, idx) => {
                const rivalSeed =
                  (idx + 1) * 97 + Math.abs(Math.round(city.x * 3 + city.z * 7));
                const growthState = computeRivalCityGrowthState({
                  cityId: city.id,
                  gameYear,
                  baseGuardPower: city.guardPower || 120,
                  playerLevel,
                  relationStatus: nativeCityStatuses?.[city.id],
                  seed: rivalSeed,
                });
                const cityLodTier: CityLodTier =
                  cityLodActiveMapRef.current.get(city.id) ?? 'summary';
                return (
                  <RivalCityLivingAura
                    key={`rival_city_living_${city.id}`}
                    speciesId={city.raceName || city.id}
                    planetBiome={`${biomeProfile.theme}_${seedSkin.id}_${seedSkin.category || ''}`}
                    cityLevel={growthState.level}
                    population={growthState.estimatedPopulation}
                    seed={rivalSeed}
                    radius={growthState.cityFootprintRadius}
                    position={[city.x, city.y, city.z]}
                    nightIntensity={nightIntensity}
                    prefersReducedMotion={prefersReducedMotion}
                    focusTargetRef={focusTargetRef}
                    graphicsQuality={graphicsQuality}
                    lodTier={cityLodTier}
                    snowRoofBlend01={seasonAtmosphereSnapshot.snowRoofBlend01}
                  />
                );
              })}

            {/* تغییرات بصری پویا بر اساس انرژی و انتخاب کارت‌های اخیر: کریستال‌ها، برج‌های فناوری، دهانه‌های جنگ و ستون‌های رونیک */}
            <PlanetReactiveEffects3D
              seedSkin={seedSkin}
              reactiveProfile={reactiveProfile}
              cityPlacements={cityPlacements}
              playerVillagePos={playerVillageXZ}
              findSafeDryLand={findSafeDryLand}
              prefersReducedMotion={prefersReducedMotion}
              isHighQuality={isHighQuality}
              mainHouseLevel={effectiveTownHallLevelForScene}
              activeLawIds={activeDaoLawIds}
              season={season}
              moralePct={moralePct}
              activeDecreeId={activeDecreeId}
              guardPatrolCount={effectiveTownHallLevelForScene <= 1 ? 0 : guardPatrolCount}
              watchtowerCount={effectiveTownHallLevelForScene <= 1 ? 0 : watchtowerCount}
              activeGangCount={effectiveTownHallLevelForScene <= 1 ? 0 : activeGangCount}
              sensoryStateRef={sensoryRenderStateRef}
              isModalOverlayOpen={isModalOverlayOpen}
              thermalTier={sensoryThermalTier}
              dynamicWeatherStateRef={dynamicWeatherStateRef}
            />

            <WorldDiplomacyVisuals3D
              cityPlacements={cityPlacements}
              playerVillagePos={playerVillagePos}
              nativeCityStatuses={nativeCityStatuses}
              diplomacySnapshot={diplomacySnapshot}
              activeDecreeId={activeDecreeId}
              dominantDaoHint={
                heroAvatarDaoLaw?.nameEn ||
                activeDaoManifestations[0]?.nameEn ||
                diplomacySnapshot?.dominantSect?.id
              }
              getGroundY={getBiomeGroundY}
              prefersReducedMotion={prefersReducedMotion}
              visible={!isHellMode}
              hidePlayerCapitalTemple={effectiveTownHallLevelForScene <= 1}
            />

            {diplomacySnapshot && effectiveTownHallLevelForScene >= 2 && (
              <PlanetDiplomacyAndSects3D
                snapshot={diplomacySnapshot}
                showWorldOverlay={!isHellMode}
              />
            )}

            {/* حیات وحش و حیوانات اهلی سیاره با مقیاس متناسب، رفتار گله‌ای، خواب شبانه و چرخه حیات */}
            <PlanetWildlife3D
              planetId={planetId}
              seedSkin={seedSkin}
              race={race}
              biomeTheme={biomeProfile.theme}
              oceanLevel={effectiveOceanLevel}
              cityPlacements={cityPlacements}
              builtFarmsCount={builtFarmsCount}
              tamedBeastKeys={tamedBeastKeys}
              hiredMercenaryIds={hiredMercenaryIds}
              onOpenTameModal={onOpenTameModal}
              selectedCreatureId={selectedCreature?.id ?? null}
              onSelectCreature={onSelectCreature}
              onSelectMercenary={onSelectMercenary}
              onUnderwaterHubsReady={handleUnderwaterHubsInternal}
              selectedCreaturePosRef={selectedCreaturePosRef}
              getGroundY={getBiomeGroundY}
              getBiomeWeights={getBiomeWeights}
              villageOrigin={playerVillageOriginTuple}
              villageGroundY={playerVillagePos.y}
              prefersReducedMotion={prefersReducedMotion}
              focusTargetRef={focusTargetRef}
              timeOfDayRef={timeOfDayRef}
              graphicsQuality={graphicsQuality}
              obstacles={allWorldObstacles}
            />

            {/* حیات وحش گله‌ای سه‌بعدی Boids (پرندگان آسمان + ماهی‌های آب کم‌عمق — دقیقا ۲ Draw Call) */}
            <LivingBoidsEcosystem3D
              planetId={planetId}
              oceanLevel={effectiveOceanLevel}
              worldLimit={820}
              getGroundY={getBiomeGroundY}
              focusTargetRef={focusTargetRef}
              timeOfDayRef={timeOfDayRef}
              graphicsQuality={graphicsQuality}
              isAutoLite={livingWorldBudget.isLowSafeMode}
              prefersReducedMotion={prefersReducedMotion}
              isHellModeActive={isHellMode}
              isModalOverlayOpen={isModalOverlayOpen}
              isIranShahrActive={isIranShahrActive}
            />

            {/* اکوسیستم زنده دریا (صخره‌های مرجانی، جلبک، آبزیان شناگر) + جنگل و بیوم‌ها با هوش مصنوعی آفلاین */}
            <OceanAndBiomeEcosystem3D
              planetId={planetId}
              oceanLevel={effectiveOceanLevel}
              getGroundY={getBiomeGroundY}
              anchorX={playerVillagePos.x}
              anchorZ={playerVillagePos.z}
              timeOfDayRef={timeOfDayRef}
              graphicsQuality={graphicsQuality}
              isAutoLite={livingWorldBudget.isLowSafeMode}
              prefersReducedMotion={prefersReducedMotion}
              isModalOverlayOpen={isModalOverlayOpen}
              onBiomeAiSnapshot={onBiomeAiSnapshot}
            />

            {/* ناوگان قایق‌های ماهیگیری ساحلی با فیزیک شناوری گرستنر (دقیقا ۱ InstancedMesh، از سطح ۲+) */}
            <CoastalBuoyantBoats3D
              planetId={planetId}
              waterLevel={effectiveOceanLevel}
              getGroundY={getBiomeGroundY}
              anchorX={playerVillagePos.x}
              anchorZ={playerVillagePos.z}
              mainHouseLevel={effectiveTownHallLevelForScene}
              graphicsQuality={graphicsQuality}
              isLowSafeMode={livingWorldBudget.isLowSafeMode}
              thermalTier={sensoryThermalTier}
              prefersReducedMotion={prefersReducedMotion}
              isModalOverlayOpen={isModalOverlayOpen}
              isHellModeActive={isHellMode}
              dynamicWeatherStateRef={dynamicWeatherStateRef}
            />

            {/* قرارگیری کل دهکده ۱۰ برابری بازیکن روی دشت خشک معتبرسنجی‌شده با مدیریت LOD سه‌لایه (detailed / summary / culled) */}
            {(() => {
              const playerCapitalTier: CityLodTier =
                cityLodActiveMapRef.current.get('player_capital') ?? 'detailed';
              if (playerCapitalTier === 'culled') {
                return (
                  <group
                    position={[playerVillagePos.x, playerVillagePos.y, playerVillagePos.z]}
                    name="player_capital_culled_marker"
                  >
                    <mesh geometry={RIVAL_CITY_LANTERN_ORB_GEO} position={[0, 14, 0]} scale={4.2}>
                      <meshBasicMaterial color={seedSkin.accentColor} />
                    </mesh>
                  </group>
                );
              }
              if (playerCapitalTier === 'summary') {
                return (
                  <group
                    position={[playerVillagePos.x, playerVillagePos.y, playerVillagePos.z]}
                    name="player_capital_summary_lod"
                    onClick={(e) => {
                      if (!onSelectTownHall) return;
                      e.stopPropagation();
                      onSelectTownHall();
                    }}
                    onPointerOver={(e) => {
                      if (!onSelectTownHall) return;
                      e.stopPropagation();
                      if (typeof document !== 'undefined') {
                        document.body.style.cursor = 'pointer';
                      }
                    }}
                    onPointerOut={() => {
                      if (typeof document !== 'undefined') {
                        document.body.style.cursor = 'auto';
                      }
                    }}
                  >
                    <mesh
                      geometry={RIVAL_UNIT_BOX_GEO}
                      position={[0, 3.5, 0]}
                      scale={[36, 7, 36]}
                      receiveShadow={livingWorldBudget.enableShadows}
                    >
                      <meshStandardMaterial color="#64748b" roughness={0.88} metalness={0.1} />
                    </mesh>
                    <mesh
                      geometry={RIVAL_UNIT_BOX_GEO}
                      position={[0, 14, 0]}
                      scale={[24, 16, 22]}
                      castShadow={livingWorldBudget.enableShadows}
                      receiveShadow={livingWorldBudget.enableShadows}
                    >
                      <meshStandardMaterial
                        color={blendHexColors(seedSkin.primaryColor, archStylePalette.wallHex, 0.6)}
                        roughness={0.78}
                        metalness={0.15}
                      />
                    </mesh>
                    <mesh
                      geometry={RIVAL_PYRAMID_ROOF_GEO}
                      position={[0, 26, 0]}
                      rotation={[0, Math.PI * 0.25, 0]}
                      scale={[22, 11, 22]}
                      castShadow={livingWorldBudget.enableShadows}
                    >
                      <meshStandardMaterial
                        color={blendHexColors(
                          archStylePalette.roofHex,
                          '#eef6ff',
                          seasonAtmosphereSnapshot.snowRoofBlend01 * 0.6,
                        )}
                        roughness={0.58}
                        metalness={0.24}
                      />
                    </mesh>
                  </group>
                );
              }
              return (
                <group position={[playerVillagePos.x, playerVillagePos.y, playerVillagePos.z]}>
                  <group scale={WORLD_SCALE}>
                    {isHighQuality && (
                      <pointLight
                        ref={villagePointLightRef}
                        position={[0, 3.2, 0]}
                        intensity={0.95 * (0.72 + stageVisualProfile.cityLightDensity * 0.92)}
                        color="#fbbf24"
                        distance={Math.round(145 * stageVisualProfile.planetScale)}
                      />
                    )}
                    <VillageBuildings
                      planetId={planetId}
                      playerLevel={playerLevel}
                      houseUpgradeLevel={houseUpgradeLevel}
                      townHallLevel={townHallLevel}
                      builtProfessionWorkplaces={builtProfessionWorkplaces}
                      population={population}
                      seedSkin={seedSkin}
                      race={race}
                      builtPlots={builtPlots}
                      freshPlotIds={freshPlotIds}
                      prefersReducedMotion={prefersReducedMotion}
                      nightIntensity={nightIntensity}
                      graphicsQuality={graphicsQuality}
                      thermalPresetId={thermalProfile.presetId}
                      selectedBuildingId={selectedBuildingId}
                      selectedPlotId={selectedPlotId}
                      villageOrigin={playerVillageOriginTuple}
                      villageGroundY={playerVillagePos.y}
                      getGroundY={getBiomeGroundY}
                      archStylePalette={archStylePalette}
                      snowRoofBlend01={seasonAtmosphereSnapshot.snowRoofBlend01}
                      waterLevel={effectiveOceanLevel}
                      isBuildPlacementMode={isBuildPlacementMode}
                      hasEnoughResourcesForBuild={hasEnoughResourcesForBuild}
                      onSelectBuilding={onSelectBuilding}
                      onSelectEmptyPlot={onSelectEmptyPlot}
                      onSelectWorkplace={onSelectWorkplace}
                      onEnterBuildingInterior={onEnterBuildingInterior}
                      onPlacementFeedback={onPlacementFeedback}
                    />
                    <ProfessionWorkplaces3D
                      mainHouseLevel={effectiveTownHallLevelForScene}
                      builtWorkplaceKeys={builtWorkplacesSet}
                      accentColor={seedSkin.accentColor}
                      nightIntensity={nightIntensity}
                      villageOrigin={playerVillageOriginTuple}
                      villageGroundY={playerVillagePos.y}
                      getGroundY={getBiomeGroundY}
                      graphicsQuality={graphicsQuality}
                      onSelectWorkplace={onSelectWorkplace}
                    />
                    <VillageCitizens
                      population={population}
                      soldierCount={soldierCount}
                      seedSkin={seedSkin}
                      race={race}
                      planetRaceId={planetRaceId}
                      prefersReducedMotion={prefersReducedMotion}
                      selectedCitizenId={selectedCitizenId}
                      moveCommand={moveCommand}
                      focusTargetRef={focusTargetRef}
                      villageOrigin={playerVillageOriginTuple}
                      villageGroundY={playerVillagePos.y}
                      getGroundY={getBiomeGroundY}
                      waterLevel={effectiveOceanLevel}
                      graphicsQuality={graphicsQuality}
                      obstacles={villageLocalObstacles}
                      buildingAnchors={innerVillageBuildingAnchors}
                      builtPlots={builtPlots}
                      timeOfDayRef={timeOfDayRef}
                      nightIntensityRef={rawNightRef}
                      weatherStateRef={dynamicWeatherStateRef}
                      influenceMapRef={citizenInfluenceMapRef}
                      influenceSummaryRef={citizenInfluenceSummaryRef}
                      moralePct={moralePct}
                      festivalActive={effectiveFestival}
                      isAutoLite={livingWorldBudget.isLowSafeMode}
                      isModalOverlayOpen={isModalOverlayOpen}
                      moodVisual={moodVisual}
                      townHallLevel={effectiveTownHallLevelForScene}
                      livingTramplePointsRef={livingTramplePointsRef}
                      citizenLevels={citizenLevels}
                      onSelectCitizen={onSelectCitizen}
                      onCitizenStatusSync={onCitizenStatusSync}
                    />
                    <CentralSquareMoodParticles3D
                      moodVisual={moodVisual}
                      prefersReducedMotion={prefersReducedMotion}
                      focusTargetRef={focusTargetRef}
                      villageOrigin={playerVillageOriginTuple}
                      graphicsQuality={graphicsQuality}
                      mainHouseLevel={effectiveTownHallLevelForScene}
                    />
                    <CitySecurityVisuals3D
                      securityVisual={securityVisual}
                      prefersReducedMotion={prefersReducedMotion}
                      focusTargetRef={focusTargetRef}
                      villageOrigin={playerVillageOriginTuple}
                      villageGroundY={playerVillagePos.y}
                      getGroundY={getBiomeGroundY}
                      graphicsQuality={graphicsQuality}
                      mainHouseLevel={effectiveTownHallLevelForScene}
                    />
                    <PlayerSettlement3D
                      planetId={planetId}
                      playerLevel={playerLevel}
                      houseUpgradeLevel={houseUpgradeLevel}
                      extraBuildingAnchors={innerVillageBuildingAnchors}
                      civilizationName={planetName}
                      seedSkin={seedSkin}
                      race={race}
                      prefersReducedMotion={prefersReducedMotion}
                      nightIntensity={nightIntensity}
                      focusTargetRef={focusTargetRef}
                      worldOrigin={playerVillageOriginTuple}
                      worldGroundY={playerVillagePos.y}
                      worldScale={WORLD_SCALE}
                      getTerrainHeight={getBiomeGroundY}
                      graphicsQuality={childGraphicsQuality}
                      language={language}
                      townHallLevel={townHallLevel}
                      onSelectTownHall={onSelectTownHall}
                      builtWorkplaceKeys={builtProfessionWorkplaces}
                    />
                    <NightWindowAndAtmosphereLayer3D
                      palette={archStylePalette}
                      timeOfDayRef={timeOfDayRef}
                      season={season}
                      windowAnchors={capitalNightWindowAnchors}
                      fireflyCount={
                        effectiveTownHallLevelForScene <= 1
                          ? 0
                          : livingWorldBudget.maxNightFireflies
                      }
                      fireflyRadius={7.4}
                      prefersReducedMotion={prefersReducedMotion}
                      visible={
                        !isHellMode &&
                        !isOrbitalPlanetMode &&
                        effectiveTownHallLevelForScene >= 2
                      }
                    />
                  </group>

                  {/* مزارع/کارگاه‌های اختصاصی حاشیه روستای بازیکن و کارگران در حال رفت‌وآمد به انبار روستا (از سطح ۲ به بعد) */}
                  {effectiveTownHallLevelForScene >= 2 && (
                    <CityFarmsAndWorkers
                      centerX={playerVillagePos.x}
                      centerZ={playerVillagePos.z}
                      cityGroundY={playerVillagePos.y}
                      style={playerVillageRaceStyle}
                      accentColor={seedSkin.accentColor}
                      primaryColor={seedSkin.primaryColor}
                      farmRadius={122}
                      warehouseLocalPos={WAREHOUSE_LOCAL_POS_TUPLE}
                      getGroundY={getBiomeGroundY}
                      waterLevel={effectiveOceanLevel}
                      prefersReducedMotion={prefersReducedMotion}
                      nightIntensity={nightIntensity}
                      focusTargetRef={focusTargetRef}
                      graphicsQuality={childGraphicsQuality}
                      seedSalt={77}
                      cityObstaclesWorld={playerVillageWorldObstacles}
                      onSelectWarehouse={
                        onEnterBuildingInterior
                          ? () =>
                              onEnterBuildingInterior({
                                workshopId: 'city_warehouse',
                                buildingKind: 'warehouse',
                                workshopLevel: Math.max(1, effectiveTownHallLevelForScene),
                                titleFa: 'انبار مرکزی و خزانه منابع',
                              })
                          : undefined
                      }
                    />
                  )}
                </group>
              );
            })()}
          </>
        )}
      </group>

      {/* کنترل کاملاً آزاد دوربین در دنیای جهنم (Pan / Zoom / Rotate) و کنترل استراتژیک نقشه سیاره */}
      <MapControls
        ref={controlsRef}
        makeDefault
        enabled={!terraformingZenMode}
        enablePan={isHellMode ? true : !isCreatureLocked && !isOrbitalPlanetMode}
        screenSpacePanning={false}
        enableZoom={true}
        enableRotate={true}
        touches={mapControlsTouches}
        mouseButtons={mapControlsMouseButtons}
        minDistance={isHellMode ? 8 : isCreatureLocked ? 3.5 : 18}
        maxDistance={
          isHellMode
            ? 280
            : isCreatureLocked
              ? 140
              : isOrbitalPlanetMode
                ? Math.max(worldMaxDistance, 2200)
                : worldMaxDistance
        }
        minPolarAngle={isHellMode ? 0.12 : isCreatureLocked ? 0.22 : 0.14}
        maxPolarAngle={
          isHellMode
            ? Math.PI / 2 - 0.05
            : isCreatureLocked
              ? Math.PI / 2 - 0.06
              : isOrbitalPlanetMode
                ? Math.PI - 0.16
                : Math.PI / 2 - 0.04
        }
        rotateSpeed={isHellMode ? 0.85 : isCreatureLocked ? 0.85 : 0.58}
        panSpeed={isHellMode ? 1.25 : 1.18}
        zoomSpeed={isHellMode ? 1.65 : isCreatureLocked ? 1.35 : 1.85}
        enableDamping={resolveCameraDampingConfig(prefersReducedMotion).enableDamping}
        dampingFactor={resolveCameraDampingConfig(prefersReducedMotion).dampingFactor}
      />

      {/* لایه ۵۰ فاز زنده ترافرمینگ مستقیم روی خود سیاره Planet3D (آبشار، رودخانه، جنگل، علفزار، موجودات، برف، مه دره، شب‌تاب و نورپردازی ۲۴ ساعته) */}
      <Planet3DTerraformingLayer
        runtimeRef={terraformingRuntimeRef}
        isTerraformingActive={isTerraformingActive}
        activeTool={terraformingActiveTool}
        activeBiomeTool={terraformingBiomeTool}
        externalFluidHazardStateRef={terraformingFluidStateRef}
        interactionMode={terraformingInteractionMode}
        brushRadius={terraformingBrushRadius}
        isZenMode={terraformingZenMode}
        isZenOrbitPaused={terraformingZenOrbitPaused}
        isAudioMuted={terraformingAudioMuted}
        isOrbitalPlanetMode={isOrbitalPlanetMode}
        isHellMode={isHellMode}
        isVolcanicBiome={biomeProfile.theme === 'volcanic'}
        worldSize={WORLD_SIZE}
        surfaceArena={surfaceTerraformingArena}
        orbitalPlanetCenterY={ORBITAL_PLANET_CENTER_Y}
        orbitalPlanetBaseRadius={orbitalPlanetGeometries.baseRadius}
        playerVillagePos={playerVillagePos}
        prefersReducedMotion={prefersReducedMotion}
        thermalPresetId={thermalProfile.presetId}
        graphicsQuality={graphicsQuality}
        vastTerrainGeoRef={vastTerrainGeoRef}
        vastTerrainBaselineRef={vastTerrainBaselineRef}
        orbitalLandGeoRef={orbitalLandGeoRef}
        orbitalLandBaselineRef={orbitalLandBaselineRef}
        orbitalGlobeGroupRef={orbitalPlanetGlobeGroupRef}
        sunLightRef={sunLightRef}
        hemiLightRef={hemiLightRef}
        fillLightRef={fillLightRef}
        fogRef={fogRef}
        timeOfDayRef={timeOfDayRef}
        controlsRef={controlsRef}
        brushHoverRef={brushHoverRef}
        getBaseGroundY={getBaseBiomeGroundY}
        onClimateMetricsUpdate={onTerraformingClimateMetricsUpdate}
        onTerrainGeometrySynced={onTerraformingTerrainSynced}
      />
    </>
  );
};

class WebGLErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export const Planet3D: React.FC<Planet3DProps> = ({
  saveId,
  planetId = 'home_planet',
  seedSkin,
  population,
  heroes,
  race,
  planetRaceId,
  playerLevel = 1,
  gameYear,
  planetName,
  energy = 0,
  wisdom = 0,
  knowledgeLevel,
  gold = 0,
  diamonds = 0,
  armyPower = 0,
  populationCap = 5000,
  populationRate = 1,
  villageSoldiers = 0,
  houseUpgradeLevel = 1,
  builtPlots = EMPTY_BUILT_PLOTS,
  nativeCityStatuses = EMPTY_NATIVE_CITY_STATUSES,
  nativeRaceSoldiers = EMPTY_NATIVE_RACE_SOLDIERS,
  clearedDungeons = EMPTY_STRING_LIST,
  dungeonProgress = EMPTY_DUNGEON_PROGRESS,
  unlockedHellLayer = 1,
  currentHellLayer,
  clearedHellLayers = EMPTY_NUMBER_LIST,
  tamedBeasts = EMPTY_TAMED_BEASTS,
  onSignCityTreaty,
  onAttackNativeCity,
  onClearDungeonFloor,
  onEnterDungeon,
  onDungeonMonsterRaidHit,
  onDestroyRaidMonsters,
  onChallengeHellLayer,
  onSelectHellLayer,
  onTameBeast,
  onTrainSoldier,
  onTrainSoldiersBatch,
  onTrainNativeSoldier,
  onRecruitNativeHero,
  onUpgradeHouse,
  onInspectCityBuilding,
  citizenLevels,
  onUpgradeCitizen,
  onBiomeAiSnapshot,
  onBuildPlotBuilding,
  graphicsQuality = 'high',
  planetStage = 1,
  hellToggleNonce = 0,
  recentCardHistory = EMPTY_CARD_HISTORY,
  activeDaoManifestations = EMPTY_DAO_MANIFESTATIONS,
  heroAvatarDaoLaw = null,
  totalAvatarsManifested = 0,
  onHellModeActiveChange,
  onBiomeStateChange,
  onTimeOfDayChange,
  onCompleteCosmicMission,
  onHireMercenary,
  onWorldNotification,
  worldViewportMode = 'city',
  onWorldViewportModeChange,
  language = 'fa',
  season = 'spring',
  moralePct = 70,
  activeDecreeId = 'balanced_tax',
  happiness,
  taxRate,
  martialLawActive,
  festivalActive,
  securityLevel,
  guardPatrolCount = 6,
  watchtowerCount = 2,
  activeGangCount = 0,
  diplomacySnapshot,
  focusTargetRequest = null,
  onIranShahrMonumentPlacementsReady,
  thermalPresetId,
  isModalOverlayOpen = false,
  isBuildPlacementMode: isBuildPlacementModeProp,
  onBuildPlacementModeChange,
  onPlacementFeedback,
  showInspectorCard = true,
  onActiveInspectorChange,
  openBuildPlotRequest = null,
  openBarracksRequest = null,
  townHallLevel,
  builtProfessionWorkplaces,
  onBuildProfessionWorkplace,
  onSelectTownHall,
  onSelectWorkplace,
  onEnterBuildingInterior,
  isMinimapCollapsed,
  onToggleMinimapCollapsed,
  onMinimapCollapsedChange,
  isTerraformingActive = false,
  terraformingSaveData = null,
  onSaveTerraforming,
  onExitTerraforming,
  onRequestGraphicsDowngrade,
  hideFloatingTopControls = false,
  hideMinimapChip = false,
  openFullMapNonce,
  sensorySignalRef,
  sensorySignal = null,
  onTerraformingHazardBatch,
}) => {
  // موتور ترافرمینگ زنده یکپارچه روی خود Planet3D (بدون محیط جدا و بدون unmount شدن صحنه)
  const terraformingRuntimeRef = useRef<PlanetTerraformingRuntime | null>(null);
  if (!terraformingRuntimeRef.current) {
    terraformingRuntimeRef.current = createPlanetTerraformingRuntime(terraformingSaveData);
  }
  const terraformingActiveRuntimeRef =
    terraformingRuntimeRef as React.MutableRefObject<PlanetTerraformingRuntime>;
  const lastTerraformingSaveStampRef = useRef<string>(
    `${planetId}:${terraformingSaveData?.updatedAt ?? ''}:${terraformingSaveData?.revision ?? 0}`,
  );
  const terraformingSaveTimerRef = useRef<number | null>(null);

  const terraformingFluidStateRef = useRef<FluidHazardHeightfieldState | null>(null);
  if (!terraformingFluidStateRef.current) {
    const rt = terraformingActiveRuntimeRef.current;
    terraformingFluidStateRef.current = createFluidHazardHeightfieldState(
      rt.grid.width,
      rt.grid.height,
      rt.grid.cellSize,
      { initialTerrainHeight: rt.baselineHeight },
    );
  }
  const terraformingActiveFluidStateRef =
    terraformingFluidStateRef as React.MutableRefObject<FluidHazardHeightfieldState>;

  const terraformingBiomeFieldRef = useRef<BiomeSculptFieldState | null>(null);
  if (!terraformingBiomeFieldRef.current) {
    terraformingBiomeFieldRef.current = createBiomeSculptFieldState(
      terraformingActiveRuntimeRef.current.grid,
    );
  }
  const terraformingActiveBiomeFieldRef =
    terraformingBiomeFieldRef as React.MutableRefObject<BiomeSculptFieldState>;

  const safeZoneToastTimerRef = useRef<number | null>(null);
  const [terraformingTool, setTerraformingTool] = useState<SculptToolId>('raise');
  const [terraformingBiomeTool, setTerraformingBiomeTool] = useState<BiomeSculptToolId>('mountain');
  const [terraformingUndoCount, setTerraformingUndoCount] = useState<number>(0);
  const [terraformingBiomeLabelFa, setTerraformingBiomeLabelFa] = useState<string>(() =>
    resolveBiomeClimateLabelFa(terraformingActiveBiomeFieldRef.current.lastClimateId),
  );
  const [terraformingSafeZoneFeedbackFa, setTerraformingSafeZoneFeedbackFa] = useState<string | null>(
    null,
  );
  const [terraformingInteractionMode, setTerraformingInteractionMode] =
    useState<PlanetTerraformingInteractionMode>('brush');
  const [terraformingDayNightStage, setTerraformingDayNightStage] = useState<DayNightStageId>(
    terraformingSaveData?.dayNight?.stageId ?? 'pink_orange_sunset',
  );
  const [terraformingSnowyNight, setTerraformingSnowyNight] = useState<boolean>(
    Boolean(terraformingSaveData?.dayNight?.isSnowyNight),
  );
  const [terraformingAutoCycle, setTerraformingAutoCycle] = useState<boolean>(
    Boolean(terraformingSaveData?.dayNight?.autoCycle),
  );
  const [terraformingBrushRadius, setTerraformingBrushRadius] = useState<number>(
    DEFAULT_PLANET_TERRAFORMING_BRUSH_RADIUS,
  );
  const [terraformingBrushStrength, setTerraformingBrushStrength] = useState<number>(1.85);
  const [terraformingZenMode, setTerraformingZenMode] = useState<boolean>(false);
  const [terraformingZenOrbitPaused, setTerraformingZenOrbitPaused] = useState<boolean>(false);
  const [terraformingAudioMuted, setTerraformingAudioMuted] = useState<boolean>(false);
  const [terraformingTerrainVersion, setTerraformingTerrainVersion] = useState<number>(0);
  const [terraformingClimateMetrics, setTerraformingClimateMetrics] =
    useState<LiveTerraformingClimateMetrics>(() => {
      const rt = terraformingActiveRuntimeRef.current;
      return computeLiveTerraformingClimateMetrics(
        rt.grid,
        rt.flow,
        rt.moisture,
        rt.snow,
        rt.placementState.springs.length,
        rt.baselineHeight,
      );
    });

  const handleSelectTerraformingTool = useCallback((tool: SculptToolId) => {
    setTerraformingTool(tool);
    setTerraformingBiomeTool(
      tool === 'dig' ? 'canyon' : tool === 'spring' ? 'spring' : 'mountain',
    );
    setTerraformingInteractionMode('brush');
  }, []);

  const handleSelectTerraformingBiomeTool = useCallback((tool: BiomeSculptToolId) => {
    setTerraformingBiomeTool(tool);
    setTerraformingTool(mapBiomeToolToLegacySculptTool(tool));
    setTerraformingInteractionMode('brush');
  }, []);

  const handleTerraformingBiomeSculptResult = useCallback(
    (res: {
      readonly modified: boolean;
      readonly blockedBySafeZone: boolean;
      readonly feedbackFa: string | null;
      readonly climateLabelFa: string;
      readonly undoCount: number;
    }) => {
      setTerraformingUndoCount((prev) => (prev === res.undoCount ? prev : res.undoCount));
      setTerraformingBiomeLabelFa((prev) =>
        prev === res.climateLabelFa ? prev : res.climateLabelFa,
      );
      if (res.blockedBySafeZone && res.feedbackFa) {
        setTerraformingSafeZoneFeedbackFa(res.feedbackFa);
        if (typeof window !== 'undefined') {
          if (safeZoneToastTimerRef.current !== null) {
            window.clearTimeout(safeZoneToastTimerRef.current);
          }
          safeZoneToastTimerRef.current = window.setTimeout(() => {
            safeZoneToastTimerRef.current = null;
            setTerraformingSafeZoneFeedbackFa(null);
          }, 1800);
        }
      }
    },
    [],
  );

  const handleChangeTerraformingBrushRadius = useCallback((radius: number) => {
    setTerraformingBrushRadius(clampPlanetBrushRadius(radius));
  }, []);

  const handleTerraformingClimateMetricsUpdate = useCallback(
    (next: LiveTerraformingClimateMetrics) => {
      setTerraformingClimateMetrics((prev) =>
        areLiveTerraformingClimateMetricsEqual(prev, next) ? prev : next,
      );
    },
    [],
  );

  useEffect(() => {
    const nextStamp = `${planetId}:${terraformingSaveData?.updatedAt ?? ''}:${terraformingSaveData?.revision ?? 0}`;
    if (nextStamp === lastTerraformingSaveStampRef.current) return;
    lastTerraformingSaveStampRef.current = nextStamp;
    const rt = terraformingActiveRuntimeRef.current;
    syncPlanetTerraformingRuntimeFromSave(rt, terraformingSaveData);
    setTerraformingDayNightStage(rt.dayNight.palette.stageId);
    setTerraformingSnowyNight(rt.dayNight.snowStormOverride01 >= 0.5);
    setTerraformingAutoCycle(rt.dayNight.autoCycle);
    setTerraformingTerrainVersion(rt.version);
    setTerraformingClimateMetrics(
      computeLiveTerraformingClimateMetrics(
        rt.grid,
        rt.flow,
        rt.moisture,
        rt.snow,
        rt.placementState.springs.length,
        rt.baselineHeight,
      ),
    );
  }, [planetId, terraformingActiveRuntimeRef, terraformingSaveData]);

  useEffect(() => {
    if (!isTerraformingActive) {
      setTerraformingZenMode(false);
    } else {
      setTerraformingInteractionMode('brush');
    }
  }, [isTerraformingActive]);

  useEffect(() => {
    return () => {
      if (terraformingSaveTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(terraformingSaveTimerRef.current);
        terraformingSaveTimerRef.current = null;
      }
      if (safeZoneToastTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(safeZoneToastTimerRef.current);
        safeZoneToastTimerRef.current = null;
      }
      disposeBiomeSculptFieldState(terraformingActiveBiomeFieldRef.current);
      resetFluidHazardHeightfieldStateInPlace(terraformingActiveFluidStateRef.current);
      disposePlanetTerraformingRuntime(terraformingActiveRuntimeRef.current);
      disposeTerraformingTactileAudioEngine();
    };
  }, [terraformingActiveBiomeFieldRef, terraformingActiveFluidStateRef, terraformingActiveRuntimeRef]);

  const commitTerraformingSave = useCallback(() => {
    const rt = terraformingActiveRuntimeRef.current;
    const snapshot = serializePlanetTerraformingRuntime(rt, planetId);
    lastTerraformingSaveStampRef.current = `${planetId}:${snapshot.updatedAt}:${snapshot.revision}`;
    savePersistedTerraformingState(snapshot);
    onSaveTerraforming?.(snapshot);
  }, [onSaveTerraforming, planetId, terraformingActiveRuntimeRef]);

  const handleUndoTerraforming = useCallback(() => {
    const rt = terraformingActiveRuntimeRef.current;
    const undoRes = undoLastBiomeSculpt({
      grid: rt.grid,
      flow: rt.flow,
      moisture: rt.moisture,
      snow: rt.snow,
      placementState: rt.placementState,
      fluidState: terraformingActiveFluidStateRef.current,
      biomeField: terraformingActiveBiomeFieldRef.current,
    });
    if (!undoRes.undone) return;
    rt.geometryDirty = true;
    rt.version += 1;
    setTerraformingUndoCount(undoRes.remainingUndoCount);
    setTerraformingBiomeLabelFa(
      resolveBiomeClimateLabelFa(terraformingActiveBiomeFieldRef.current.lastClimateId),
    );
    setTerraformingTerrainVersion(rt.version);
    setTerraformingClimateMetrics(
      computeLiveTerraformingClimateMetrics(
        rt.grid,
        rt.flow,
        rt.moisture,
        rt.snow,
        rt.placementState.springs.length,
        rt.baselineHeight,
      ),
    );
    commitTerraformingSave();
  }, [commitTerraformingSave, terraformingActiveBiomeFieldRef, terraformingActiveFluidStateRef, terraformingActiveRuntimeRef]);

  const handleTerraformingSculpted = useCallback(() => {
    const pacerState = framePacerStateRef.current;
    if (pacerState) {
      markFramePacerInteraction(
        pacerState,
        typeof performance !== 'undefined' ? performance.now() : Date.now(),
      );
    }
    if (typeof window === 'undefined') {
      commitTerraformingSave();
      return;
    }
    if (terraformingSaveTimerRef.current !== null) {
      window.clearTimeout(terraformingSaveTimerRef.current);
    }
    terraformingSaveTimerRef.current = window.setTimeout(() => {
      terraformingSaveTimerRef.current = null;
      commitTerraformingSave();
    }, 320);
  }, [commitTerraformingSave]);

  const handleAdvanceTerraformingDayNight = useCallback(() => {
    const nextStage = advanceDayNightStageId(terraformingDayNightStage);
    const rt = terraformingActiveRuntimeRef.current;
    setPlanetTerraformingDayNightStageInPlace(rt, nextStage);
    setTerraformingDayNightStage(nextStage);
    setTerraformingSnowyNight(nextStage === 'deep_night');
    commitTerraformingSave();
  }, [commitTerraformingSave, terraformingActiveRuntimeRef, terraformingDayNightStage]);

  const handleToggleTerraformingSnowyNight = useCallback(() => {
    const next = !terraformingSnowyNight;
    const rt = terraformingActiveRuntimeRef.current;
    setPlanetTerraformingSnowyNightInPlace(rt, next);
    setTerraformingSnowyNight(next);
    if (next) {
      setTerraformingDayNightStage('deep_night');
    }
    commitTerraformingSave();
  }, [commitTerraformingSave, terraformingActiveRuntimeRef, terraformingSnowyNight]);

  const handleToggleTerraformingAutoCycle = useCallback(() => {
    const next = !terraformingAutoCycle;
    const rt = terraformingActiveRuntimeRef.current;
    setDayNightAutoCycle(rt.dayNight, next);
    rt.lightingOverrideActive = true;
    setTerraformingAutoCycle(next);
    commitTerraformingSave();
  }, [commitTerraformingSave, terraformingActiveRuntimeRef, terraformingAutoCycle]);

  const handleCaptureTerraformingScreenshot = useCallback((): string | null => {
    try {
      const canvas = rendererRef.current?.domElement;
      if (!canvas) return null;
      return canvas.toDataURL('image/png');
    } catch {
      return null;
    }
  }, []);

  const handleExitTerraformingMode = useCallback(() => {
    if (terraformingSaveTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(terraformingSaveTimerRef.current);
      terraformingSaveTimerRef.current = null;
    }
    commitTerraformingSave();
    setTerraformingZenMode(false);
    onExitTerraforming?.();
  }, [commitTerraformingSave, onExitTerraforming]);
  const [internalBuildPlacementMode, setInternalBuildPlacementMode] = useState(false);
  const isBuildPlacementMode = isBuildPlacementModeProp ?? internalBuildPlacementMode;
  const prevModalOverlayOpenRef = useRef<boolean>(Boolean(isModalOverlayOpen));
  useEffect(() => {
    const prevOpen = prevModalOverlayOpenRef.current;
    const nextOpen = Boolean(isModalOverlayOpen);
    prevModalOverlayOpenRef.current = nextOpen;
    if (
      shouldResetBuildModeOnModalTransition({
        currentBuildMode: internalBuildPlacementMode,
        prevModalOverlayOpen: prevOpen,
        nextModalOverlayOpen: nextOpen,
        isControlled: isBuildPlacementModeProp !== undefined,
      })
    ) {
      setInternalBuildPlacementMode(false);
    }
  }, [internalBuildPlacementMode, isBuildPlacementModeProp, isModalOverlayOpen]);
  const toggleBuildPlacementMode = useCallback(() => {
    const next = !isBuildPlacementMode;
    if (onBuildPlacementModeChange) {
      onBuildPlacementModeChange(next);
    } else {
      setInternalBuildPlacementMode(next);
    }
  }, [isBuildPlacementMode, onBuildPlacementModeChange]);
  const hasEnoughResourcesForAnyBuild = gold >= 100;
  const resolvedPlanetName = planetName?.trim() || seedSkin.title;
  const [contextDowngradedQuality, setContextDowngradedQuality] = useState<GraphicsQuality | null>(
    null,
  );
  const effectiveGraphicsQuality: GraphicsQuality = contextDowngradedQuality ?? graphicsQuality;
  const prevGraphicsQualityPropRef = useRef<GraphicsQuality>(graphicsQuality);
  useEffect(() => {
    if (graphicsQuality !== prevGraphicsQualityPropRef.current) {
      prevGraphicsQualityPropRef.current = graphicsQuality;
      setContextDowngradedQuality(null);
    }
  }, [graphicsQuality]);

  const [activeThermalProfile, setActiveThermalProfile] = useState<ThermalProfileConfig>(() =>
    resolveInitialThermalProfile(thermalPresetId),
  );
  const canvasRenderConfig = useMemo(
    () => resolveAutoLiteCanvasConfig(effectiveGraphicsQuality, activeThermalProfile),
    [effectiveGraphicsQuality, activeThermalProfile],
  );
  const isMobileRuntime = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.innerWidth <= 768 ||
      (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1)
    );
  }, []);
  const crispRenderConfig = useMemo(
    () =>
      resolveMobileCrispRenderConfig(
        effectiveGraphicsQuality,
        canvasRenderConfig.isLowSafeMode,
        contextDowngradedQuality !== null ? 'hot' : activeThermalProfile.presetId === 'high_quality' ? 'cool' : 'warm',
      ),
    [
      effectiveGraphicsQuality,
      canvasRenderConfig.isLowSafeMode,
      contextDowngradedQuality,
      activeThermalProfile.presetId,
    ],
  );
  const [runtimeFpsScaleLevel, setRuntimeFpsScaleLevel] = useState<RuntimeFpsScaleLevel>(0);
  const runtimeFpsScalerRef = useRef(createRuntimeFpsScalerState());
  const lastFpsSnapshotMsRef = useRef<number>(0);
  const runtimePlatform = useMemo(() => detectRuntimePlatform(), []);
  const probedWebGLRendererName = useMemo(() => probeWebGLRendererInfo(), []);
  const dualPlatformBudget = useMemo(
    () =>
      computeDualPlatformRenderBudget({
        platform: runtimePlatform,
        graphicsQuality: effectiveGraphicsQuality,
        thermalPresetId: activeThermalProfile.presetId,
        webglRenderer: probedWebGLRendererName,
        isLowSafeMode: canvasRenderConfig.isLowSafeMode,
        baseMinDpr: crispRenderConfig.minDpr,
        baseMaxDpr: crispRenderConfig.maxDpr,
        baseShadowMapSize: isMobileRuntime
          ? Math.min(512, canvasRenderConfig.shadowMapSize)
          : canvasRenderConfig.shadowMapSize,
        baseEnableShadows: canvasRenderConfig.enableShadows,
        baseAntialias: crispRenderConfig.antialias,
        runtimeFpsScaleLevel,
      }),
    [
      runtimePlatform,
      effectiveGraphicsQuality,
      activeThermalProfile.presetId,
      probedWebGLRendererName,
      canvasRenderConfig.isLowSafeMode,
      canvasRenderConfig.shadowMapSize,
      canvasRenderConfig.enableShadows,
      crispRenderConfig.minDpr,
      crispRenderConfig.maxDpr,
      crispRenderConfig.antialias,
      isMobileRuntime,
      runtimeFpsScaleLevel,
    ],
  );
  const cappedShadowMapSize = dualPlatformBudget.shadowMapSize;
  const cappedMaxDpr = dualPlatformBudget.maxDpr;
  const cappedDprRange = useMemo<[number, number]>(
    () => [dualPlatformBudget.minDpr, dualPlatformBudget.maxDpr],
    [dualPlatformBudget.minDpr, dualPlatformBudget.maxDpr],
  );
  const cappedThermalProfile = useMemo<ThermalProfileConfig>(
    () => ({
      ...activeThermalProfile,
      targetFps: Math.min(activeThermalProfile.targetFps, dualPlatformBudget.recommendedTargetFps),
      maxDpr: cappedMaxDpr,
      enableShadows: dualPlatformBudget.enableShadows,
      shadowMapSize: cappedShadowMapSize,
      enableAntialias: dualPlatformBudget.antialias,
      powerPreference: canvasRenderConfig.powerPreference,
    }),
    [
      activeThermalProfile,
      canvasRenderConfig.powerPreference,
      dualPlatformBudget.recommendedTargetFps,
      dualPlatformBudget.enableShadows,
      dualPlatformBudget.antialias,
      cappedMaxDpr,
      cappedShadowMapSize,
    ],
  );
  const initialGlConfigRef = useRef<{
    antialias: boolean;
    powerPreference: ThermalProfileConfig['powerPreference'];
    toneMapping: THREE.ToneMapping;
    toneMappingExposure: number;
  } | null>(null);
  if (!initialGlConfigRef.current) {
    initialGlConfigRef.current = {
      antialias: dualPlatformBudget.antialias,
      powerPreference: dualPlatformBudget.powerPreference,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: 1.05,
    };
  }
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const advanceRef = useRef<((timestamp: number, runGlobalEffects?: boolean) => void) | null>(null);
  const shadowLightsRef = useRef<THREE.DirectionalLight[]>([]);
  const godRaysRuntimeRef = useRef<GodRaysRuntimeRef>({
    sunWorldX: 800,
    sunWorldY: 520,
    sunWorldZ: -280,
    exposure: 0,
    colorHex: '#fde68a',
    visible: false,
  });
  const atmosphereRuntimeRef = useRef<AtmosphereRuntimeCalibrationRef>({
    bloomIntensity: 0.36,
    bloomThreshold: 0.94,
    toneMappingMode: 'agx',
    exposure: 1.05,
    climateTintStrength: 0.02,
  });
  const contextListenersCleanupRef = useRef<(() => void) | null>(null);
  const contextRetryTimerRef = useRef<number | null>(null);
  const restoredToastTimerRef = useRef<number | null>(null);
  const framePacerStateRef = useRef<FramePacerState | null>(null);
  if (!framePacerStateRef.current) {
    framePacerStateRef.current = createFramePacerState(0);
  }
  const pacerContextRef = useRef<{
    profile: ThermalProfileConfig;
    isDocumentHidden: boolean;
    isModalOverlayOpen: boolean;
  }>({
    profile: cappedThermalProfile,
    isDocumentHidden: typeof document !== 'undefined' ? Boolean(document.hidden) : false,
    isModalOverlayOpen: Boolean(isModalOverlayOpen),
  });
  const accumulatedElapsedSecRef = useRef<number>(0);

  const prevThermalPresetPropRef = useRef<ThermalPresetId | undefined>(thermalPresetId);
  useEffect(() => {
    if (thermalPresetId === prevThermalPresetPropRef.current) return;
    prevThermalPresetPropRef.current = thermalPresetId;
    setActiveThermalProfile(resolveInitialThermalProfile(thermalPresetId));
  }, [thermalPresetId]);

  useEffect(() => {
    pacerContextRef.current.profile = cappedThermalProfile;
    const renderer = rendererRef.current;
    if (renderer) {
      const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio : 1;
      applyThermalProfileToRenderer(renderer, cappedThermalProfile, rawDpr, shadowLightsRef.current);
    }
  }, [cappedThermalProfile]);

  useEffect(() => {
    pacerContextRef.current.isModalOverlayOpen = Boolean(isModalOverlayOpen);
  }, [isModalOverlayOpen]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibilityChange = () => {
      pacerContextRef.current.isDocumentHidden = Boolean(document.hidden);
    };
    handleVisibilityChange();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleThermalProfileChange = (event: Event) => {
      const customEvent = event as CustomEvent<ThermalPresetId | undefined>;
      const detailPreset = customEvent?.detail;
      const nextProfile = isThermalPresetId(detailPreset)
        ? getThermalProfile(detailPreset)
        : resolveInitialThermalProfile(thermalPresetId);
      setActiveThermalProfile(nextProfile);
    };
    window.addEventListener(THERMAL_PROFILE_CHANGE_EVENT, handleThermalProfileChange);
    return () => {
      window.removeEventListener(THERMAL_PROFILE_CHANGE_EVENT, handleThermalProfileChange);
    };
  }, [thermalPresetId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      const renderer = rendererRef.current;
      if (!renderer) return;
      applyThermalProfileToRenderer(
        renderer,
        pacerContextRef.current.profile,
        window.devicePixelRatio,
        shadowLightsRef.current,
      );
    };
    window.addEventListener('resize', handleResize, { passive: true });
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (contextRetryTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(contextRetryTimerRef.current);
        contextRetryTimerRef.current = null;
      }
      if (restoredToastTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(restoredToastTimerRef.current);
        restoredToastTimerRef.current = null;
      }
      contextListenersCleanupRef.current?.();
      contextListenersCleanupRef.current = null;
      rendererRef.current = null;
      advanceRef.current = null;
    };
  }, []);

  const [contextLost, setContextLost] = useState(false);
  const [canvasRecoveryNonce, setCanvasRecoveryNonce] = useState(0);
  const [contextRecoveryState, setContextRecoveryState] = useState<{
    active: boolean;
    noticeTitleFa: string;
    noticeMessageFa: string;
    restoredMessageFa: string;
    retryButtonLabelFa: string;
    showManualRetry: boolean;
    restoredBannerFa: string | null;
  }>({
    active: false,
    noticeTitleFa: 'بازیابی هوشمند صحنه سه‌بعدی',
    noticeMessageFa: '',
    restoredMessageFa: 'صحنه سه‌بعدی با تنظیمات سبک و پایدار بازیابی شد.',
    retryButtonLabelFa: 'بازیابی صحنه سه‌بعدی',
    showManualRetry: false,
    restoredBannerFa: null,
  });
  const effectiveQualityRef = useRef<GraphicsQuality>(effectiveGraphicsQuality);
  effectiveQualityRef.current = effectiveGraphicsQuality;
  const activeThermalPresetRef = useRef<ThermalPresetId>(activeThermalProfile.presetId);
  activeThermalPresetRef.current = activeThermalProfile.presetId;
  const onRequestGraphicsDowngradeRef = useRef(onRequestGraphicsDowngrade);
  onRequestGraphicsDowngradeRef.current = onRequestGraphicsDowngrade;

  const handleManualWebGLRecoveryRetry = useCallback(() => {
    if (contextRetryTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(contextRetryTimerRef.current);
      contextRetryTimerRef.current = null;
    }
    const nextCfg = resolveAutoLiteCanvasConfig(
      effectiveQualityRef.current,
      getThermalProfile(activeThermalPresetRef.current),
    );
    const nextCrispCfg = resolveMobileCrispRenderConfig(
      effectiveQualityRef.current,
      nextCfg.isLowSafeMode,
      activeThermalPresetRef.current === 'high_quality' ? 'cool' : 'warm',
    );
    initialGlConfigRef.current = {
      antialias: nextCrispCfg.antialias,
      powerPreference: nextCfg.powerPreference,
      toneMapping: THREE.ACESFilmicToneMapping,
      toneMappingExposure: 1.05,
    };
    setContextLost(false);
    setContextRecoveryState((prev) => ({
      ...prev,
      active: false,
      showManualRetry: false,
      restoredBannerFa: prev.restoredMessageFa,
    }));
    if (typeof window !== 'undefined') {
      if (restoredToastTimerRef.current !== null) {
        window.clearTimeout(restoredToastTimerRef.current);
      }
      restoredToastTimerRef.current = window.setTimeout(() => {
        restoredToastTimerRef.current = null;
        setContextRecoveryState((prev) => ({ ...prev, restoredBannerFa: null }));
      }, 4200);
    }
    setCanvasRecoveryNonce((n) => n + 1);
  }, []);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const isNativeHellSeed = useMemo(() => isHellSeedSkin(seedSkin), [seedSkin]);
  const [isHellRiftEntered, setIsHellRiftEntered] = useState<boolean>(false);
  const [isHellExitedOverride, setIsHellExitedOverride] = useState<boolean>(false);
  const clampedUnlockedHellLayer = Math.max(1, Math.min(8, unlockedHellLayer));
  const clampedCurrentHellProp = Math.max(
    1,
    Math.min(clampedUnlockedHellLayer, currentHellLayer ?? clampedUnlockedHellLayer),
  );
  const [selectedHellLayerNumber, setSelectedHellLayerNumber] = useState<number>(
    clampedCurrentHellProp,
  );
  const [isHellSelectorModalOpen, setIsHellSelectorModalOpen] = useState<boolean>(false);
  const [hellModalPreviewLayer, setHellModalPreviewLayer] = useState<number>(
    clampedCurrentHellProp,
  );

  const isHellModeActive = isHellRiftEntered || (isNativeHellSeed && !isHellExitedOverride);
  const activeHellLayer = useMemo(
    () => (isHellModeActive ? getHellLayerByNumber(selectedHellLayerNumber) : null),
    [isHellModeActive, selectedHellLayerNumber],
  );
  const isSoftwareWebGLRenderer = useMemo(
    () => isLowEndOrSoftwareWebGLRenderer(probeWebGLRendererInfo()),
    [],
  );
  const isPostProcessingActive = dualPlatformBudget.allowPostProcessing && shouldEnablePostProcessing({
    graphicsQuality: effectiveGraphicsQuality,
    isAutoLite: canvasRenderConfig.isLowSafeMode,
    isLowSafeMode: canvasRenderConfig.isLowSafeMode,
    thermalPresetId: activeThermalProfile.presetId,
    reducedMotion: prefersReducedMotion,
    isModalOverlayOpen: Boolean(isModalOverlayOpen),
    isSoftwareWebGL: isSoftwareWebGLRenderer,
    isContextLost: contextLost,
  });
  const useAgxToneMapping = useMemo(
    () => supportsAgxToneMapping(),
    [],
  );
  const fallbackToneMappingExposure = useMemo(
    () =>
      computeCinematicExposure({
        isHellMode: Boolean(activeHellLayer),
        preferAgx: useAgxToneMapping,
      }),
    [activeHellLayer, useAgxToneMapping],
  );
  useEffect(() => {
    const renderer = rendererRef.current;
    if (renderer) {
      renderer.toneMapping = resolveRendererToneMappingMode(isPostProcessingActive, {
        preferAgx: useAgxToneMapping,
      });
      if (!isPostProcessingActive) {
        renderer.toneMappingExposure = fallbackToneMappingExposure;
      }
    }
    return () => {
      const cleanupRenderer = rendererRef.current;
      if (cleanupRenderer) {
        cleanupRenderer.toneMapping = resolveRendererToneMappingMode(false, {
          preferAgx: useAgxToneMapping,
        });
        cleanupRenderer.toneMappingExposure = fallbackToneMappingExposure;
      }
    };
  }, [isPostProcessingActive, fallbackToneMappingExposure, useAgxToneMapping]);
  const previewHellLayer = useMemo(
    () => getHellLayerByNumber(selectedHellLayerNumber),
    [selectedHellLayerNumber],
  );

  const onHellModeActiveChangeRef = useRef(onHellModeActiveChange);
  onHellModeActiveChangeRef.current = onHellModeActiveChange;
  const lastEmittedHellModeRef = useRef<boolean | null>(null);
  useEffect(() => {
    if (lastEmittedHellModeRef.current === isHellModeActive) return;
    lastEmittedHellModeRef.current = isHellModeActive;
    onHellModeActiveChangeRef.current?.(isHellModeActive);
  }, [isHellModeActive]);

  const liveBiomeState = useMemo(() => {
    const baseState = computePlanet3DBiomeState(seedSkin, activeHellLayer);
    return applyTerraformingMetricsToBiomeState(baseState, terraformingClimateMetrics);
  }, [seedSkin, activeHellLayer, terraformingClimateMetrics]);

  const onBiomeStateChangeRef = useRef(onBiomeStateChange);
  onBiomeStateChangeRef.current = onBiomeStateChange;
  const lastEmittedBiomeStateRef = useRef<Planet3DBiomeState | null>(null);
  useEffect(() => {
    if (arePlanetBiomeStatesEqual(lastEmittedBiomeStateRef.current, liveBiomeState)) return;
    lastEmittedBiomeStateRef.current = liveBiomeState;
    onBiomeStateChangeRef.current?.(liveBiomeState);
  }, [liveBiomeState]);

  const prevHellToggleNonceRef = useRef(hellToggleNonce);
  const selectedHellLayerNumberRef = useRef(selectedHellLayerNumber);
  selectedHellLayerNumberRef.current = selectedHellLayerNumber;
  useEffect(() => {
    if (hellToggleNonce === prevHellToggleNonceRef.current) return;
    prevHellToggleNonceRef.current = hellToggleNonce;
    setHellModalPreviewLayer(selectedHellLayerNumberRef.current);
    setIsHellSelectorModalOpen((prev) => !prev);
  }, [hellToggleNonce]);

  const prevUnlockedHellRef = useRef(clampedUnlockedHellLayer);
  const prevCurrentHellPropRef = useRef(clampedCurrentHellProp);
  const onSelectHellLayerRef = useRef(onSelectHellLayer);
  onSelectHellLayerRef.current = onSelectHellLayer;
  useEffect(() => {
    if (clampedUnlockedHellLayer > prevUnlockedHellRef.current) {
      setSelectedHellLayerNumber(clampedUnlockedHellLayer);
      onSelectHellLayerRef.current?.(clampedUnlockedHellLayer);
    } else if (clampedCurrentHellProp !== prevCurrentHellPropRef.current) {
      setSelectedHellLayerNumber(clampedCurrentHellProp);
    } else if (selectedHellLayerNumberRef.current > clampedUnlockedHellLayer) {
      setSelectedHellLayerNumber(clampedUnlockedHellLayer);
    }
    prevUnlockedHellRef.current = clampedUnlockedHellLayer;
    prevCurrentHellPropRef.current = clampedCurrentHellProp;
  }, [clampedUnlockedHellLayer, clampedCurrentHellProp]);

  const [selectedCitizen, setSelectedCitizen] = useState<SelectedCitizenInfo | null>(null);
  const [selectedBuilding, setSelectedBuilding] = useState<BuildingSpec | null>(null);
  const [selectedPlot, setSelectedPlot] = useState<EmptyPlotSpec | null>(null);
  const [selectedNativeCity, setSelectedNativeCity] = useState<NativeCitySpec | null>(null);
  const [selectedDungeon, setSelectedDungeon] = useState<DungeonSpec | null>(null);
  const [selectedRaidMonsterId, setSelectedRaidMonsterId] = useState<string | null>(null);
  const [selectedBeastToTame, setSelectedBeastToTame] = useState<TameableBeastTarget | null>(
    null,
  );
  const [selectedCreature, setSelectedCreature] = useState<SelectedCreatureInfo | null>(null);
  const selectedCreaturePosRef = useRef<THREE.Vector3 | null>(null);
  const [justSignedTreatyCityId, setJustSignedTreatyCityId] = useState<string | null>(null);
  const [lockedCityWarning, setLockedCityWarning] = useState<string | null>(null);
  const [raidAlertToast, setRaidAlertToast] = useState<{ text: string; tone: 'danger' | 'victory' } | null>(
    null,
  );
  const [freshPlotIds, setFreshPlotIds] = useState<Set<string>>(() => new Set());
  const [moveCommand, setMoveCommand] = useState<MoveCommand | null>(null);
  const [resetCameraNonce, setResetCameraNonce] = useState(0);
  const [focusSkyWonderNonce, setFocusSkyWonderNonce] = useState(0);
  const [focusUnderwaterNonce, setFocusUnderwaterNonce] = useState(0);
  const [underwaterHubs, setUnderwaterHubs] = useState<ReadonlyArray<UnderwaterHubPlacement>>([]);
  const underwaterHubCount = underwaterHubs.length;
  const [isWondersMenuOpen, setIsWondersMenuOpen] = useState(false);
  const [selectedMercenary, setSelectedMercenary] = useState<MercenarySquadInfo | null>(null);
  const [mercenaryHireResult, setMercenaryHireResult] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);
  const [hiredMercenaryIds, setHiredMercenaryIds] = useState<Set<string>>(() => new Set());
  const [isBlackHoleMissionModalOpen, setIsBlackHoleMissionModalOpen] = useState(false);

  const handleUnderwaterHubsReady = useCallback(
    (hubs: ReadonlyArray<UnderwaterHubPlacement>) => {
      setUnderwaterHubs((prev) => (areUnderwaterHubsEqual(prev, hubs) ? prev : hubs));
    },
    [],
  );

  const handleSelectMercenary = useCallback((squad: MercenarySquadInfo) => {
    setSelectedCitizen(null);
    setSelectedBuilding(null);
    setSelectedPlot(null);
    setSelectedNativeCity(null);
    setSelectedDungeon(null);
    setSelectedRaidMonsterId(null);
    setSelectedBeastToTame(null);
    setSelectedCreature(null);
    selectedCreaturePosRef.current = null;
    setMercenaryHireResult(null);
    setSelectedMercenary(squad);
  }, []);

  const handleConfirmHireMercenary = useCallback(() => {
    if (!selectedMercenary) return;
    if (hiredMercenaryIds.has(selectedMercenary.id)) {
      setMercenaryHireResult({
        tone: 'error',
        text: 'این گروه مزدور پیش‌تر به ارتش سیاره شما پیوسته است.',
      });
      return;
    }
    if (onHireMercenary) {
      const outcome = onHireMercenary(selectedMercenary);
      if (!outcome.ok) {
        setMercenaryHireResult({
          tone: 'error',
          text: outcome.error ?? 'طلای کافی برای استخدام این گروه مزدور ندارید.',
        });
        return;
      }
      setHiredMercenaryIds((prev) => {
        const next = new Set(prev);
        next.add(selectedMercenary.id);
        return next;
      });
      setSelectedMercenary((prev) => (prev ? { ...prev, isHired: true } : null));
      setMercenaryHireResult({
        tone: 'success',
        text:
          outcome.message ??
          `${selectedMercenary.guildName} استخدام شد! (+${selectedMercenary.powerBonus.toLocaleString('fa-IR')} قدرت و +${selectedMercenary.soldiersBonus.toLocaleString('fa-IR')} سرباز)`,
      });
      return;
    }
    setHiredMercenaryIds((prev) => {
      const next = new Set(prev);
      next.add(selectedMercenary.id);
      return next;
    });
    setSelectedMercenary((prev) => (prev ? { ...prev, isHired: true } : null));
    setMercenaryHireResult({
      tone: 'success',
      text: `${selectedMercenary.guildName} با افتخار به خدمت سیاره درآمد!`,
    });
  }, [selectedMercenary, hiredMercenaryIds, onHireMercenary]);
  const [activeCosmicMissionId, setActiveCosmicMissionId] = useState<string | null>(null);
  const blackHoleStorageKey = useMemo(() => `${seedSkin.id}_${resolvedPlanetName}`, [seedSkin.id, resolvedPlanetName]);
  const [cosmicMissionCooldowns, setCosmicMissionCooldowns] = useState<Record<string, number>>(() =>
    loadPersistedBlackHoleCooldowns(`${seedSkin.id}_${resolvedPlanetName}`),
  );
  const [blackHoleContainmentBoost, setBlackHoleContainmentBoost] = useState<number>(0);
  const cosmicMissionTimerRef = useRef<number | null>(null);
  const [cosmicCooldownNow, setCosmicCooldownNow] = useState<number>(() => Date.now());
  const blackHoleAiSnapshot = useMemo(() => {
    const snap = createBlackHoleAiSnapshot();
    return evaluateBlackHoleAiSnapshotInPlace(
      {
        planetSeedId: seedSkin.id,
        gameYear: Math.max(1, Math.floor(cosmicCooldownNow / 60000) % 1000),
        playerLevel,
        singularityTechLevel: Math.min(5, Math.floor(playerLevel / 3)),
        containmentBoost: blackHoleContainmentBoost,
        timeSec: Math.floor(cosmicCooldownNow / 1000) % 3600,
      },
      snap,
    );
  }, [seedSkin.id, cosmicCooldownNow, playerLevel, blackHoleContainmentBoost]);

  useEffect(() => {
    return () => {
      if (cosmicMissionTimerRef.current !== null) {
        window.clearTimeout(cosmicMissionTimerRef.current);
        cosmicMissionTimerRef.current = null;
      }
    };
  }, []);
  const [cosmicMissionResult, setCosmicMissionResult] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);
  const [skyCityBanner, setSkyCityBanner] = useState<string | null>(null);
  const isMythicSkyWonder = useMemo(() => isMythicOrAngelicSeed(seedSkin), [seedSkin]);
  const handleExitHellMode = useCallback(() => {
    setIsHellRiftEntered(false);
    setIsHellExitedOverride(true);
    setIsHellSelectorModalOpen(false);
    setSelectedCreature(null);
    selectedCreaturePosRef.current = null;
  }, []);

  useEffect(() => {
    if (!isBlackHoleMissionModalOpen) return;
    setCosmicCooldownNow(Date.now());
    const timer = window.setInterval(() => {
      setCosmicCooldownNow(Date.now());
    }, 1000);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsBlackHoleMissionModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isBlackHoleMissionModalOpen]);

  useEffect(() => {
    if (!skyCityBanner) return;
    const timer = window.setTimeout(() => setSkyCityBanner(null), 4200);
    return () => window.clearTimeout(timer);
  }, [skyCityBanner]);

  const handleOpenBlackHoleMission = useCallback(() => {
    setSelectedCitizen(null);
    setSelectedBuilding(null);
    setSelectedPlot(null);
    setSelectedNativeCity(null);
    setSelectedDungeon(null);
    setSelectedRaidMonsterId(null);
    setSelectedBeastToTame(null);
    setSelectedCreature(null);
    selectedCreaturePosRef.current = null;
    setCosmicMissionResult(null);
    setIsBlackHoleMissionModalOpen(true);
  }, []);

  const handleSelectSkyCity = useCallback((cityName: string) => {
    setSkyCityBanner(
      `${cityName}: ساکنان بال‌نورانی و فرشتگان در ارتفاع بالای ابرها نگهبان این شهر معلق مرمرین هستند.`,
    );
  }, []);

  const handleLaunchCosmicMission = useCallback(
    (mission: CosmicBlackHoleMissionSpec) => {
      const now = Date.now();
      const cooldownUntil = cosmicMissionCooldowns[mission.id] ?? 0;
      if (cooldownUntil > now) {
        const secs = Math.ceil((cooldownUntil - now) / 1000);
        setCosmicMissionResult({
          tone: 'error',
          text: `ناوگان این مأموریت تا ${secs.toLocaleString('fa-IR')} ثانیه دیگر در حال بازیابی سپر گرانشی است.`,
        });
        return;
      }
      if (playerLevel < mission.minLevel) {
        setCosmicMissionResult({
          tone: 'error',
          text: `برای انجام «${mission.title}» حداقل سطح بازیکن ${mission.minLevel.toLocaleString('fa-IR')} نیاز است.`,
        });
        return;
      }
      if (armyPower < mission.minPower) {
        setCosmicMissionResult({
          tone: 'error',
          text: `قدرت ناوگان/ارتش کافی نیست (حداقل ${mission.minPower.toLocaleString('fa-IR')} قدرت نیاز است).`,
        });
        return;
      }
      if (energy < mission.energyCost) {
        setCosmicMissionResult({
          tone: 'error',
          text: `انرژی کافی ندارید (${mission.energyCost.toLocaleString('fa-IR')} انرژی مورد نیاز است).`,
        });
        return;
      }

      setActiveCosmicMissionId(mission.id);
      setCosmicMissionResult(null);

      if (cosmicMissionTimerRef.current !== null) {
        window.clearTimeout(cosmicMissionTimerRef.current);
      }
      const capturedHeroCount = heroes.length;
      const capturedSnapshot = { ...blackHoleAiSnapshot };
      cosmicMissionTimerRef.current = window.setTimeout(() => {
        cosmicMissionTimerRef.current = null;
        const evalRes = evaluateCosmicMissionOutcome({
          missionId: mission.id,
          riskLabel: mission.riskLabel,
          armyPower,
          minPower: mission.minPower,
          heroCount: capturedHeroCount,
          snapshot: capturedSnapshot,
          rollSeed: Date.now(),
        });
        const heroBonusMultiplier = (1 + Math.min(0.45, capturedHeroCount * 0.08)) * evalRes.yieldMultiplier;
        const payload: CosmicMissionReward = {
          missionId: mission.id,
          missionTitle: mission.title,
          energyCost: mission.energyCost,
          goldReward: Math.max(1, Math.round(mission.goldReward * heroBonusMultiplier)),
          diamondReward: Math.max(1, Math.round(mission.diamondReward * (evalRes.succeeded ? 1 : 0.5))),
          wisdomReward: Math.max(1, Math.round(mission.wisdomReward * heroBonusMultiplier)),
          xpReward: Math.max(1, Math.round(mission.xpReward * (evalRes.succeeded ? 1 : 0.6))),
        };

        const outcome = onCompleteCosmicMission?.(payload);
        setActiveCosmicMissionId(null);

        if (outcome && outcome.ok === false) {
          setCosmicMissionResult({
            tone: 'error',
            text: outcome.error ?? 'امکان اجرای مأموریت کیهانی در این لحظه وجود ندارد.',
          });
          return;
        }

        setCosmicMissionCooldowns((prev) => {
          const next = {
            ...prev,
            [mission.id]: Date.now() + mission.cooldownSec * 1000,
          };
          persistBlackHoleCooldowns(blackHoleStorageKey, next);
          return next;
        });
        setCosmicMissionResult({
          tone: evalRes.succeeded ? 'success' : 'error',
          text: `${evalRes.statusNoteFa} (+${payload.goldReward.toLocaleString('fa-IR')} طلا، +${payload.diamondReward.toLocaleString('fa-IR')} الماس، +${payload.wisdomReward.toLocaleString('fa-IR')} حکمت)`,
        });
      }, 750);
    },
    [armyPower, blackHoleAiSnapshot, blackHoleStorageKey, cosmicMissionCooldowns, energy, heroes.length, onCompleteCosmicMission, playerLevel],
  );

  useEffect(() => {
    if (isHellModeActive) {
      setSelectedCreature(null);
      selectedCreaturePosRef.current = null;
      setIsBlackHoleMissionModalOpen(false);
    }
  }, [isHellModeActive]);
  const [focusWorldPoint, setFocusWorldPoint] = useState<{ x: number; z: number; nonce: number } | null>(
    null,
  );
  const [modalFeedback, setModalFeedback] = useState<string | null>(null);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [dayNightHud, setDayNightHud] = useState<DayNightHudState>({
    isDay: true,
    phase: 'day',
    nightIntensity: 0,
    timeOfDay: INITIAL_TIME_OF_DAY,
  });

  const planetEcosystem = useMemo(() => getPlanetEcosystem(seedSkin.id), [seedSkin.id]);
  const planetDungeons = useMemo(() => getPlanetDungeons(seedSkin.id), [seedSkin.id]);
  const rootBiomeProfile = useMemo(() => resolveBiomeProfile(seedSkin), [seedSkin]);
  const rootPlayerVillagePos = useMemo(
    () =>
      findSafeDryLandPosition(PLAYER_VILLAGE_BASE_X, PLAYER_VILLAGE_BASE_Z, rootBiomeProfile, {
        footprintRadius: 72,
        minClearance: 6.5,
        maxSlopeDelta: 11,
        waterLevelOverride: rootBiomeProfile.oceanLevel,
      }),
    [rootBiomeProfile],
  );
  const cameraTelemetryRef = useRef<MinimapCameraTelemetry>({
    targetX: rootPlayerVillagePos.x,
    targetZ: rootPlayerVillagePos.z,
    camX: rootPlayerVillagePos.x + HOME_CITY_CAMERA_OFFSET.x,
    camY: rootPlayerVillagePos.y + HOME_CITY_CAMERA_OFFSET.y,
    camZ: rootPlayerVillagePos.z + HOME_CITY_CAMERA_OFFSET.z,
    distance: 185,
    yaw: -Math.PI * 0.75,
    viewHalfWidth: 150,
    viewHalfHeight: 115,
  });

  const sampleMinimapTerrain = useCallback(
    (x: number, z: number): MinimapTerrainSample => {
      const h = getTerrainHeight(x, z, rootBiomeProfile);
      const w = getBiomeWeightsAt(x, z, rootBiomeProfile);
      const river = getRiverInfluenceAt(x, z);
      return {
        height: h,
        arctic: w.arctic,
        desert: w.desert,
        volcanic: w.volcanic,
        forest: w.forest,
        inRiver: river.inChannel,
      };
    },
    [rootBiomeProfile],
  );

  const minimapWonders = useMemo<MinimapWonderItem[]>(() => {
    const items: MinimapWonderItem[] = [];
    const occupied: Array<{ x: number; z: number; minDistance: number }> = [
      { x: rootPlayerVillagePos.x, z: rootPlayerVillagePos.z, minDistance: 210 },
    ];

    const landmarkPos = findSafeDryLandPosition(
      LANDMARK_WORLD_X,
      LANDMARK_WORLD_Z,
      rootBiomeProfile,
      {
        footprintRadius: 95,
        minClearance: 6.0,
        waterLevelOverride: rootBiomeProfile.oceanLevel,
        avoidPoints: occupied,
      },
    );
    occupied.push({ x: landmarkPos.x, z: landmarkPos.z, minDistance: 210 });
    items.push({
      id: 'wonder_colossal_landmark',
      name: planetEcosystem.landmark.name,
      subtitle: planetEcosystem.landmark.subtitle,
      kind: 'landmark',
      x: landmarkPos.x,
      z: landmarkPos.z,
      color: '#fbbf24',
      actionType: 'fly',
    });

    const hellGatePos = findSafeDryLandPosition(
      HELL_GATE_WORLD_X,
      HELL_GATE_WORLD_Z,
      rootBiomeProfile,
      {
        footprintRadius: 75,
        minClearance: 6.0,
        waterLevelOverride: rootBiomeProfile.oceanLevel,
        avoidPoints: occupied,
      },
    );
    items.push({
      id: 'wonder_hell_gate',
      name: 'دروازه ۸ طبقه جهنم',
      subtitle: 'شکاف زیرزمینی قلمرو آتش و باس‌ها',
      kind: 'hell_gate',
      x: hellGatePos.x,
      z: hellGatePos.z,
      color: '#f43f5e',
      actionType: 'fly',
    });

    if (rootBiomeProfile.hasVolcano) {
      const volcanoPos = findSafeDryLandPosition(VOLCANO_POS_X, VOLCANO_POS_Z, rootBiomeProfile, {
        footprintRadius: 110,
        minClearance: 5.0,
        maxHeight: SNOW_LINE_HEIGHT + 24,
        maxSlopeDelta: 24,
        waterLevelOverride: rootBiomeProfile.oceanLevel,
        avoidPoints: [{ x: rootPlayerVillagePos.x, z: rootPlayerVillagePos.z, minDistance: 280 }],
      });
      items.push({
        id: 'wonder_volcano',
        name: 'آتشفشان بزرگ شرق',
        subtitle: liveBiomeState.volcanoStatusLabel,
        kind: 'volcano',
        x: volcanoPos.x,
        z: volcanoPos.z,
        color: '#fb923c',
        actionType: 'fly',
      });
    }

    if (isMythicSkyWonder && FLOATING_SKY_CITIES.length > 0) {
      const firstSky = FLOATING_SKY_CITIES[0];
      items.push({
        id: 'wonder_sky_cities',
        name: 'شهرهای معلق آسمان',
        subtitle: 'معابد مرمرین بالای ابرها',
        kind: 'sky_city',
        x: firstSky.position[0],
        z: firstSky.position[2],
        color: '#38bdf8',
        actionType: 'sky_wonder',
      });
    } else if (!isMythicSkyWonder) {
      items.push({
        id: 'wonder_black_hole',
        name: 'سیاه‌چاله کیهانی',
        subtitle: `هوش مصنوعی آفلاین: ${blackHoleAiSnapshot.phaseLabelFa}`,
        kind: 'black_hole',
        x: rootPlayerVillagePos.x + COSMIC_BLACK_HOLE_OFFSET[0],
        z: rootPlayerVillagePos.z + COSMIC_BLACK_HOLE_OFFSET[2],
        color: blackHoleAiSnapshot.accentHex,
        actionType: 'black_hole',
      });
    }

    if (underwaterHubs.length > 0) {
      const hub = underwaterHubs[0];
      items.push({
        id: `wonder_underwater_${hub.id}`,
        name: hub.name || 'تمدن اعماق اقیانوس',
        subtitle: 'گنبدهای مرجانی و نژادهای زیرآب',
        kind: 'underwater',
        x: hub.x,
        z: hub.z,
        color: '#22d3ee',
        actionType: 'underwater',
      });
    }

    return items;
  }, [
    isMythicSkyWonder,
    liveBiomeState.volcanoStatusLabel,
    planetEcosystem.landmark.name,
    planetEcosystem.landmark.subtitle,
    rootBiomeProfile,
    rootPlayerVillagePos.x,
    rootPlayerVillagePos.z,
    underwaterHubs,
  ]);

  const [dungeonPlacements, setDungeonPlacements] = useState<WorldDungeonPlacement[]>([]);
  const dungeonPlacementsRef = useRef<WorldDungeonPlacement[]>([]);
  const [nativeCityPlacements, setNativeCityPlacements] = useState<WorldCityPlacement[]>([]);
  const clearedDungeonsRef = useRef<string[]>(clearedDungeons);
  clearedDungeonsRef.current = clearedDungeons;
  const onRaidHitRef = useRef(onDungeonMonsterRaidHit);
  onRaidHitRef.current = onDungeonMonsterRaidHit;
  const onDestroyRaidRef = useRef(onDestroyRaidMonsters);
  onDestroyRaidRef.current = onDestroyRaidMonsters;
  const lastRaidDamageMsRef = useRef<number>(0);

  const buildInitialThreatStates = useCallback((seedId: SeedSkin['id']) => {
    const initial: Record<string, DungeonThreatSnapshot> = {};
    getPlanetDungeons(seedId).forEach((d, idx) => {
      const p = DUNGEON_INITIAL_THREAT_PERCENTS[idx % DUNGEON_INITIAL_THREAT_PERCENTS.length];
      const dur = DUNGEON_THREAT_DURATIONS_SEC[idx % DUNGEON_THREAT_DURATIONS_SEC.length];
      initial[d.id] = {
        progress: p,
        secondsLeft: Math.round(((100 - p) / 100) * dur),
        isBreached: false,
        activeMonsters: 0,
      };
    });
    return initial;
  }, []);

  const [dungeonThreatStates, setDungeonThreatStates] = useState<
    Record<string, DungeonThreatSnapshot>
  >(() => buildInitialThreatStates(seedSkin.id));
  const [raidMonsters, setRaidMonsters] = useState<WorldRaidMonster[]>([]);
  const raidMonstersRef = useRef<WorldRaidMonster[]>(raidMonsters);
  raidMonstersRef.current = raidMonsters;
  const rootWorldObstaclesRef = useRef<ReadonlyArray<CollisionCircle>>([]);

  // فهرست ستون‌های نظامی در حال لشکرکشی زنده روی سطح سه‌بعدی سیاره (`Marching Armies 3D`)
  const [marchingArmies, setMarchingArmies] = useState<MarchingArmySpec[]>([]);
  const marchingArmiesRef = useRef<MarchingArmySpec[]>(marchingArmies);
  marchingArmiesRef.current = marchingArmies;
  const lastCityExpeditionByDungeonRef = useRef<Record<string, number>>({});
  const planetEnteredAtRef = useRef<number>(Date.now());

  const [pendingBattleLaunch, setPendingBattleLaunch] = useState<{
    label: string;
    kind: 'city' | 'dungeon';
    targetCity?: NativeCitySpec;
    targetDungeon?: DungeonSpec;
    deployment?: DungeonDeploymentConfig;
    launchAt: number;
  } | null>(null);

  const handleDungeonPlacementsReady = useCallback((placements: WorldDungeonPlacement[]) => {
    dungeonPlacementsRef.current = placements;
    setDungeonPlacements((prev) =>
      areDungeonPlacementsEqual(prev, placements) ? prev : placements,
    );
  }, []);

  const handleNativeCityPlacementsReady = useCallback((cities: WorldCityPlacement[]) => {
    setNativeCityPlacements((prev) => (areCityPlacementsEqual(prev, cities) ? prev : cities));
  }, []);

  const [isFullWorldMapOpen, setIsFullWorldMapOpen] = useState(false);
  const [iranShahrLivePlacements, setIranShahrLivePlacements] = useState<
    Partial<Record<string, LiveMonumentPlacement>>
  >({});
  const isIranShahrActive = useMemo(
    () =>
      isIranShahrPlanetActive({
        seedId: seedSkin?.id,
        id: planetId,
        name: planetName,
      }),
    [planetId, planetName, seedSkin?.id],
  );
  const [iranShahrUnlockedMonuments, setIranShahrUnlockedMonuments] = useState<
    Record<string, boolean>
  >(() =>
    isIranShahrPlanetActive({ seedId: seedSkin?.id, id: planetId, name: planetName })
      ? { ...loadIranShahrSaveFromStorage(saveId).unlockedMonuments }
      : {},
  );
  useEffect(() => {
    if (!isIranShahrActive) {
      setIranShahrUnlockedMonuments({});
      return;
    }
    const syncMonuments = () => {
      setIranShahrUnlockedMonuments({
        ...loadIranShahrSaveFromStorage(saveId).unlockedMonuments,
      });
    };
    syncMonuments();
    if (typeof window === 'undefined') return;
    window.addEventListener(IRANSHAHR_STATE_CHANGE_EVENT, syncMonuments);
    return () => {
      window.removeEventListener(IRANSHAHR_STATE_CHANGE_EVENT, syncMonuments);
    };
  }, [isIranShahrActive, saveId]);
  const handleIranShahrMonumentPlacementsReady = useCallback(
    (placements: Partial<Record<string, { x: number; y: number; z: number }>>) => {
      setIranShahrLivePlacements(placements ?? {});
      onIranShahrMonumentPlacementsReady?.(placements);
    },
    [onIranShahrMonumentPlacementsReady],
  );
  const worldMapMonuments = useMemo<WorldMapMonumentPin[]>(() => {
    if (!isIranShahrActive) return [];
    return resolveWorldMapMonumentPins({
      unlockedMonuments: iranShahrUnlockedMonuments,
      livePlacements: iranShahrLivePlacements,
      worldPanLimit: WORLD_PAN_LIMIT,
    });
  }, [iranShahrLivePlacements, iranShahrUnlockedMonuments, isIranShahrActive]);

  const totalAvailableSoldiers = useMemo(() => {
    const nativeCount = Object.values(nativeRaceSoldiers).reduce(
      (sum, n) => sum + Math.max(0, n || 0),
      0,
    );
    return Math.max(0, villageSoldiers + nativeCount + Math.floor(population / 12));
  }, [nativeRaceSoldiers, population, villageSoldiers]);

  // تمام شهرهای روی سیاره: شهر بازیکن + تمام شهرهای بومی برای محاسبه دقیق فاصله تا هر دانجن
  const allWorldCities = useMemo<WorldCityPlacement[]>(() => {
    const heroPowerSum = heroes.reduce((sum, h) => sum + Math.max(0, h.power || 0), 0);
    const playerCityPower = Math.max(
      armyPower,
      heroPowerSum + totalAvailableSoldiers * 3,
      90 + playerLevel * 24,
    );
    const playerCity: WorldCityPlacement = {
      id: 'player_city',
      name: resolvedPlanetName,
      raceName: race || seedSkin.title,
      primaryColor: seedSkin.primaryColor,
      accentColor: seedSkin.accentColor,
      guardPower: playerCityPower,
      x: rootPlayerVillagePos.x,
      y: rootPlayerVillagePos.y,
      z: rootPlayerVillagePos.z,
      isPlayerCity: true,
    };
    return [playerCity, ...nativeCityPlacements];
  }, [
    armyPower,
    heroes,
    nativeCityPlacements,
    playerLevel,
    race,
    resolvedPlanetName,
    rootPlayerVillagePos.x,
    rootPlayerVillagePos.y,
    rootPlayerVillagePos.z,
    seedSkin.accentColor,
    seedSkin.primaryColor,
    seedSkin.title,
    totalAvailableSoldiers,
  ]);

  // محاسبه نزدیک‌ترین شهر (بازیکن یا بومی) به هر دانجن بر اساس فاصله اقلیدسی روی سطح سیاره
  const nearestCityByDungeonId = useMemo(() => {
    const map: Record<string, { city: WorldCityPlacement; distance: number }> = {};
    if (allWorldCities.length === 0) return map;
    for (const dp of dungeonPlacements) {
      let bestCity = allWorldCities[0];
      let bestDist = Math.hypot(dp.x - bestCity.x, dp.z - bestCity.z);
      for (let i = 1; i < allWorldCities.length; i += 1) {
        const candidate = allWorldCities[i];
        const dist = Math.hypot(dp.x - candidate.x, dp.z - candidate.z);
        if (dist < bestDist) {
          bestDist = dist;
          bestCity = candidate;
        }
      }
      map[dp.dungeon.id] = { city: bestCity, distance: bestDist };
    }
    return map;
  }, [allWorldCities, dungeonPlacements]);

  const nearestCityByDungeonIdRef = useRef(nearestCityByDungeonId);
  nearestCityByDungeonIdRef.current = nearestCityByDungeonId;

  const nearestCityNameByDungeonId = useMemo(() => {
    const names: Record<string, string> = {};
    Object.entries(nearestCityByDungeonId).forEach(([dungeonId, entry]) => {
      names[dungeonId] = entry.city.name;
    });
    return names;
  }, [nearestCityByDungeonId]);

  const tamedBeastKeys = useMemo(
    () => new Set(tamedBeasts.map((b) => b.beastKey)),
    [tamedBeasts],
  );
  const livestockBonus = useMemo(
    () => calculateDomesticLivestockBonus(builtPlots),
    [builtPlots],
  );

  const handleDayNightHudSync = useCallback((next: DayNightHudState) => {
    setDayNightHud(next);
  }, []);

  const onTimeOfDayChangeRef = useRef(onTimeOfDayChange);
  onTimeOfDayChangeRef.current = onTimeOfDayChange;
  const lastEmittedTimeOfDayRef = useRef<{ timeOfDay: number; nightIntensity: number } | null>(
    null,
  );
  useEffect(() => {
    const last = lastEmittedTimeOfDayRef.current;
    if (
      last &&
      last.timeOfDay === dayNightHud.timeOfDay &&
      last.nightIntensity === dayNightHud.nightIntensity
    ) {
      return;
    }
    lastEmittedTimeOfDayRef.current = {
      timeOfDay: dayNightHud.timeOfDay,
      nightIntensity: dayNightHud.nightIntensity,
    };
    onTimeOfDayChangeRef.current?.(dayNightHud.timeOfDay, dayNightHud.nightIntensity);
  }, [dayNightHud.timeOfDay, dayNightHud.nightIntensity]);

  const prevPlanetRef = useRef(planetId);
  useEffect(() => {
    if (prevPlanetRef.current === planetId) return;
    prevPlanetRef.current = planetId;
    planetEnteredAtRef.current = Date.now();
    lastCityExpeditionByDungeonRef.current = {};
    setSelectedCitizen(null);
    setSelectedBuilding(null);
    setSelectedPlot(null);
    setSelectedNativeCity(null);
    setSelectedDungeon(null);
    setSelectedRaidMonsterId(null);
    setSelectedBeastToTame(null);
    setSelectedCreature(null);
    selectedCreaturePosRef.current = null;
    setJustSignedTreatyCityId(null);
    setLockedCityWarning(null);
    setRaidAlertToast(null);
    setRaidMonsters([]);
    setMarchingArmies([]);
    setPendingBattleLaunch(null);
    setDungeonThreatStates(buildInitialThreatStates(seedSkin.id));
    setIsHellRiftEntered(false);
    setIsHellExitedOverride(false);
    setIsHellSelectorModalOpen(false);
    setFreshPlotIds(new Set());
    setMoveCommand(null);
    setModalFeedback(null);
    setBuildError(null);
    setResetCameraNonce((n) => n + 1);
  }, [buildInitialThreatStates, planetId, seedSkin.id]);

  // پاکسازی خودکار هیولاها و نوار خطر دانجن‌هایی که بازیکن آن‌ها را فتح کرده است
  useEffect(() => {
    if (clearedDungeons.length === 0) return;
    const clearedSet = new Set(clearedDungeons);
    setRaidMonsters((prev) => {
      const next = prev.filter((m) => !clearedSet.has(m.dungeonId));
      return next.length === prev.length ? prev : next;
    });
    setDungeonThreatStates((prev) => {
      let changed = false;
      const next = { ...prev };
      clearedSet.forEach((id) => {
        if (next[id] && (next[id].progress > 0 || next[id].activeMonsters > 0)) {
          next[id] = { progress: 0, secondsLeft: 0, isBreached: false, activeMonsters: 0 };
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [clearedDungeons]);

  useEffect(() => {
    if (!raidAlertToast) return;
    if (onWorldNotification) {
      onWorldNotification(raidAlertToast);
      setRaidAlertToast(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setRaidAlertToast(null);
    }, 5200);
    return () => window.clearTimeout(timer);
  }, [onWorldNotification, raidAlertToast]);

  // اجرای خودکار ورود به صحنه نبرد پس از نمایش کوتاه لشکرکشی زنده روی نقشه سه‌بعدی
  const triggerPendingBattleNow = useCallback(
    (pending: NonNullable<typeof pendingBattleLaunch>) => {
      setPendingBattleLaunch(null);
      if (pending.kind === 'city' && pending.targetCity) {
        onAttackNativeCity?.(pending.targetCity);
      } else if (pending.kind === 'dungeon' && pending.targetDungeon) {
        onEnterDungeon?.(pending.targetDungeon, pending.deployment);
      }
    },
    [onAttackNativeCity, onEnterDungeon],
  );

  useEffect(() => {
    if (!pendingBattleLaunch) return;
    const delayMs = Math.max(150, pendingBattleLaunch.launchAt - Date.now());
    const timer = window.setTimeout(() => {
      triggerPendingBattleNow(pendingBattleLaunch);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [pendingBattleLaunch, triggerPendingBattleNow]);

  // ساخت و اعزام ستون نظامی سه‌بعدی بازیکن به سمت دانجن، شهر بومی یا هیولاهای مهاجم
  const spawnPlayerMarchColumn = useCallback(
    (params: {
      targetX: number;
      targetZ: number;
      targetName: string;
      missionKind: MarchingArmySpec['missionKind'];
      targetDungeonId?: string;
      targetCityId?: string;
      heroIds?: string[];
      soldierCountOverride?: number;
      focusCamera?: boolean;
    }) => {
      const now = Date.now();
      const sortedHeroes = heroes.slice().sort((a, b) => b.power - a.power);
      const chosenHeroes =
        params.heroIds && params.heroIds.length > 0
          ? sortedHeroes.filter((h) => params.heroIds!.includes(h.id))
          : sortedHeroes.slice(0, 3);
      const heroNames =
        chosenHeroes.length > 0
          ? chosenHeroes.slice(0, 3).map((h) => h.name)
          : [`فرمانده ${resolvedPlanetName}`];
      const heroCount = Math.max(1, Math.min(3, heroNames.length));
      const soldierCount = Math.max(
        8,
        Math.min(16, params.soldierCountOverride ?? Math.max(10, totalAvailableSoldiers)),
      );
      const marchArmyPower = Math.max(
        armyPower,
        chosenHeroes.reduce((s, h) => s + h.power, 0) + soldierCount * 4,
        120,
      );

      const newArmy: MarchingArmySpec = {
        id: `march_player_${params.missionKind}_${now}`,
        label: `سپاه ${resolvedPlanetName}`,
        originName: resolvedPlanetName,
        targetName: params.targetName,
        faction: 'player',
        missionKind: params.missionKind,
        raceName: race || seedSkin.title,
        primaryColor: seedSkin.primaryColor,
        accentColor: seedSkin.accentColor,
        bannerColor: '#f59e0b',
        originX: rootPlayerVillagePos.x,
        originZ: rootPlayerVillagePos.z,
        targetX: params.targetX,
        targetZ: params.targetZ,
        heroCount,
        heroNames,
        soldierCount,
        speed: 62,
        startedAt: now,
        phase: 'marching',
        phaseStartedAt: now,
        targetDungeonId: params.targetDungeonId,
        targetCityId: params.targetCityId,
        originCityId: 'player_city',
        isAutoCityExpedition: false,
        armyPower: marchArmyPower,
      };

      setMarchingArmies((prev) => [...prev.slice(-3), newArmy]);

      if (params.focusCamera) {
        const midX = THREE.MathUtils.lerp(rootPlayerVillagePos.x, params.targetX, 0.28);
        const midZ = THREE.MathUtils.lerp(rootPlayerVillagePos.z, params.targetZ, 0.28);
        setFocusWorldPoint({ x: midX, z: midZ, nonce: now });
      }
      return newArmy;
    },
    [
      armyPower,
      heroes,
      race,
      resolvedPlanetName,
      rootPlayerVillagePos.x,
      rootPlayerVillagePos.z,
      seedSkin.accentColor,
      seedSkin.primaryColor,
      seedSkin.title,
      totalAvailableSoldiers,
    ],
  );

  // مدیریت پایان هر فاز لشکرکشی (رسیدن به مقصد -> درگیری -> نتیجه نبرد -> بازگشت یا عقب‌نشینی)
  const handleMarchingArmyPhaseComplete = useCallback(
    (armyId: string, completedPhase: MarchingArmySpec['phase']) => {
      const targetArmy = marchingArmiesRef.current.find((a) => a.id === armyId);
      if (!targetArmy || targetArmy.phase !== completedPhase) return;
      const now = Date.now();

      if (completedPhase === 'marching') {
        setMarchingArmies((prev) =>
          prev.map((a) =>
            a.id === armyId ? { ...a, phase: 'engaging', phaseStartedAt: now } : a,
          ),
        );
        return;
      }

      if (completedPhase === 'engaging') {
        if (targetArmy.isAutoCityExpedition && targetArmy.targetDungeonId) {
          const dungeonIdx = planetDungeons.findIndex((d) => d.id === targetArmy.targetDungeonId);
          const dungeon = dungeonIdx >= 0 ? planetDungeons[dungeonIdx] : null;
          if (dungeon) {
            // محاسبه نتیجه نبرد تیم اعزامی نزدیک‌ترین شهر مقابل نگهبانان دانجن
            const tacticalFactor = 0.86 + Math.random() * 0.34;
            const cityCombatScore = targetArmy.armyPower * tacticalFactor;
            const dungeonDefenseScore = Math.max(70, dungeon.baseEnemyPower * 0.92);
            const cityWon = cityCombatScore >= dungeonDefenseScore;
            const dur =
              DUNGEON_THREAT_DURATIONS_SEC[
                Math.max(0, dungeonIdx) % DUNGEON_THREAT_DURATIONS_SEC.length
              ];

            if (cityWon) {
              // پیروزی شهر: کاهش چشمگیر نوار خطر دانجن و دفع هیولاهای مهاجم آن دانجن
              setDungeonThreatStates((prev) => {
                const cur = prev[dungeon.id];
                if (!cur) return prev;
                const nextProgress = Math.max(0, cur.progress - 48);
                return {
                  ...prev,
                  [dungeon.id]: {
                    progress: nextProgress,
                    secondsLeft: Math.ceil(((100 - nextProgress) / 100) * dur),
                    isBreached: false,
                    activeMonsters: 0,
                  },
                };
              });
              setRaidMonsters((prev) => prev.filter((m) => m.dungeonId !== dungeon.id));
              setRaidAlertToast({
                text: `⚔️ پیروزی شهر «${targetArmy.originName}»! قهرمانان و سربازان به «${dungeon.name}» یورش بردند و هیولاها را عقب راندند.`,
                tone: 'victory',
              });
              setMarchingArmies((prev) =>
                prev.map((a) =>
                  a.id === armyId
                    ? { ...a, phase: 'returning', phaseStartedAt: now, retreating: false }
                    : a,
                ),
              );
            } else {
              // عقب‌نشینی شهر: کاهش جزئی خطر دانجن و بازگشت سریع‌تر به شهر
              setDungeonThreatStates((prev) => {
                const cur = prev[dungeon.id];
                if (!cur || cur.activeMonsters > 0) return prev;
                const nextProgress = Math.max(0, cur.progress - 10);
                return {
                  ...prev,
                  [dungeon.id]: {
                    ...cur,
                    progress: nextProgress,
                    secondsLeft: Math.ceil(((100 - nextProgress) / 100) * dur),
                  },
                };
              });
              setRaidAlertToast({
                text: `🛡️ عقب‌نشینی: قهرمانان و سپاه «${targetArmy.originName}» در برابر هیولاهای «${dungeon.name}» مجبور به عقب‌نشینی شدند.`,
                tone: 'danger',
              });
              setMarchingArmies((prev) =>
                prev.map((a) =>
                  a.id === armyId
                    ? { ...a, phase: 'returning', phaseStartedAt: now, retreating: true }
                    : a,
                ),
              );
            }
            return;
          }
        }

        // ستون‌های غیرخودکار پس از درگیری به پایگاه بازمی‌گردند
        setMarchingArmies((prev) =>
          prev.map((a) =>
            a.id === armyId ? { ...a, phase: 'returning', phaseStartedAt: now } : a,
          ),
        );
        return;
      }

      if (completedPhase === 'returning') {
        setMarchingArmies((prev) => prev.filter((a) => a.id !== armyId));
      }
    },
    [planetDungeons],
  );

  const handleSelectMarchingArmy = useCallback(
    (army: MarchingArmySpec, pos: { x: number; z: number }) => {
      setFocusWorldPoint({ x: pos.x, z: pos.z, nonce: Date.now() });
      setRaidAlertToast({
        text: `🚩 سپاه «${army.originName}» (${army.heroCount.toLocaleString('fa-IR')} قهرمان و ${army.soldierCount.toLocaleString('fa-IR')} سرباز) در مسیر «${army.targetName}»`,
        tone: 'victory',
      });
    },
    [],
  );

  // زمان‌بندی اعزام خودکار دوره‌ای نزدیک‌ترین شهر (بازیکن یا بومی) به هر دانجن فعال روی سیاره
  useEffect(() => {
    if (isHellModeActive || dungeonPlacements.length === 0 || allWorldCities.length === 0) return;

    const timer = window.setInterval(() => {
      const now = Date.now();
      const clearedSet = new Set(clearedDungeonsRef.current);
      const activeMarches = marchingArmiesRef.current;

      // پیشروی پشتیبان در صورتی که تب مرورگر در پس‌زمینه باشد و useFrame متوقف شده باشد
      for (const army of activeMarches) {
        const dist = Math.max(40, Math.hypot(army.targetX - army.originX, army.targetZ - army.originZ));
        const expectedMs =
          army.phase === 'engaging'
            ? 3200
            : Math.max(4500, (dist / Math.max(24, army.speed)) * 1000 + 2500);
        if (now - army.phaseStartedAt > expectedMs) {
          handleMarchingArmyPhaseComplete(army.id, army.phase);
          return;
        }
      }

      // سقف هم‌زمانی ستون‌ها برای حفظ زیبایی و نرخ فریم روان
      if (activeMarches.length >= 3) return;

      // اولین لشکرکشی خودکار ۱۲ ثانیه پس از ورود به سیاره و سپس دوره‌ای هر ۷۵ تا ۱۰۵ ثانیه برای هر دانجن
      if (now - planetEnteredAtRef.current < 12000) return;

      for (let idx = 0; idx < dungeonPlacements.length; idx += 1) {
        const dp = dungeonPlacements[idx];
        const dungeon = dp.dungeon;
        if (clearedSet.has(dungeon.id)) continue;

        const alreadyTargeted = activeMarches.some((m) => m.targetDungeonId === dungeon.id);
        if (alreadyTargeted) continue;

        const nearestEntry = nearestCityByDungeonIdRef.current[dungeon.id];
        if (!nearestEntry) continue;

        const lastSentAt = lastCityExpeditionByDungeonRef.current[dungeon.id] ?? 0;
        const cooldownMs = lastSentAt === 0 ? idx * 24000 : 80000 + idx * 12000;
        if (lastSentAt === 0 && now - planetEnteredAtRef.current < 12000 + cooldownMs) {
          continue;
        }
        if (lastSentAt > 0 && now - lastSentAt < cooldownMs) {
          continue;
        }

        const originCity = nearestEntry.city;
        lastCityExpeditionByDungeonRef.current[dungeon.id] = now;

        const isPlayerOrigin = Boolean(originCity.isPlayerCity);
        const topPlayerHeroes = heroes
          .slice()
          .sort((a, b) => b.power - a.power)
          .slice(0, 2);
        const heroNames = isPlayerOrigin
          ? topPlayerHeroes.length > 0
            ? topPlayerHeroes.map((h) => h.name)
            : [`فرمانده ${originCity.name}`]
          : [`فرمانده ${originCity.raceName}`, `نگهبان ${originCity.name}`];
        const heroCount = Math.max(1, Math.min(3, heroNames.length));
        const soldierCount = isPlayerOrigin
          ? Math.max(9, Math.min(14, Math.max(9, totalAvailableSoldiers)))
          : 10 + (idx % 3) * 2;
        const expeditionPower = isPlayerOrigin
          ? Math.max(originCity.guardPower, dungeon.baseEnemyPower * 0.95)
          : Math.max(originCity.guardPower * 1.15, dungeon.baseEnemyPower * 0.82 + 24);

        const expeditionArmy: MarchingArmySpec = {
          id: `auto_exp_${originCity.id}_${dungeon.id}_${now}`,
          label: `سپاه ${originCity.name}`,
          originName: originCity.name,
          targetName: dungeon.name,
          faction: isPlayerOrigin ? 'player' : 'native',
          missionKind: 'dungeon_raid',
          raceName: originCity.raceName,
          primaryColor: originCity.primaryColor,
          accentColor: originCity.accentColor,
          bannerColor: isPlayerOrigin ? '#f59e0b' : originCity.primaryColor,
          originX: originCity.x,
          originZ: originCity.z,
          targetX: dp.x,
          targetZ: dp.z,
          heroCount,
          heroNames,
          soldierCount,
          speed: 52,
          startedAt: now,
          phase: 'marching',
          phaseStartedAt: now,
          targetDungeonId: dungeon.id,
          originCityId: originCity.id,
          isAutoCityExpedition: true,
          armyPower: expeditionPower,
        };

        setMarchingArmies((prev) => [...prev, expeditionArmy]);
        break;
      }
    }, 3500);

    return () => window.clearInterval(timer);
  }, [
    allWorldCities.length,
    dungeonPlacements,
    handleMarchingArmyPhaseComplete,
    heroes,
    isHellModeActive,
    totalAvailableSoldiers,
  ]);

  // حلقه شمارش نوار خطر طولانی‌مدت (۱۲ تا ۱۵ دقیقه واقعی) برای هر دانجن فعال و خروج هیولاها فقط در ۱۰۰٪
  useEffect(() => {
    if (isHellModeActive) return;
    const timer = window.setInterval(() => {
      const clearedSet = new Set(clearedDungeonsRef.current);
      const currentMonsters = raidMonstersRef.current;
      const spawnsToAdd: WorldRaidMonster[] = [];
      let newestBreachDungeonName: string | null = null;

      setDungeonThreatStates((prev) => {
        const next: Record<string, DungeonThreatSnapshot> = { ...prev };
        planetDungeons.forEach((dungeon, idx) => {
          if (clearedSet.has(dungeon.id)) {
            next[dungeon.id] = {
              progress: 0,
              secondsLeft: 0,
              isBreached: false,
              activeMonsters: 0,
            };
            return;
          }

          const dur = DUNGEON_THREAT_DURATIONS_SEC[idx % DUNGEON_THREAT_DURATIONS_SEC.length];
          const activeForDungeon = currentMonsters.filter((m) => m.dungeonId === dungeon.id).length;
          const prevEntry = prev[dungeon.id] ?? {
            progress: DUNGEON_INITIAL_THREAT_PERCENTS[idx % DUNGEON_INITIAL_THREAT_PERCENTS.length],
            secondsLeft: dur,
            isBreached: false,
            activeMonsters: activeForDungeon,
          };

          if (activeForDungeon > 0) {
            next[dungeon.id] = {
              progress: 100,
              secondsLeft: 0,
              isBreached: true,
              activeMonsters: activeForDungeon,
            };
            return;
          }

          const stepPct = 100 / dur;
          const nextProgress = Math.min(100, prevEntry.progress + stepPct);
          const nextSec = Math.max(0, Math.ceil(((100 - nextProgress) / 100) * dur));

          if (nextProgress >= 100 && currentMonsters.length + spawnsToAdd.length < 9) {
            const placement = dungeonPlacementsRef.current.find(
              (p) => p.dungeon.id === dungeon.id,
            );
            const fixedLand = DUNGEON_FIXED_LAND_COORDS[dungeon.id];
            const originX = placement
              ? placement.x
              : fixedLand
                ? fixedLand.x
                : dungeon.position.x * 15;
            const originZ = placement
              ? placement.z
              : fixedLand
                ? fixedLand.z
                : dungeon.position.z * 14;
            const spawnCount = 3;
            const nowTs = Date.now();

            for (let s = 0; s < spawnCount; s += 1) {
              const ang = (s / spawnCount) * Math.PI * 2 + (idx + 1) * 0.6;
              let startX = originX + Math.cos(ang) * 44;
              let startZ = originZ + Math.sin(ang) * 44;
              if (getTerrainHeight(startX, startZ, rootBiomeProfile) <= rootBiomeProfile.oceanLevel + 1.5) {
                startX = originX;
                startZ = originZ;
              }
              const towardVillage = s === 0;
              const tgtX = towardVillage
                ? rootPlayerVillagePos.x + (s - 1) * 75
                : originX + Math.cos(ang + 0.35) * 195;
              const tgtZ = towardVillage
                ? rootPlayerVillagePos.z - 75
                : originZ + Math.sin(ang + 0.35) * 195;
              const waveName =
                dungeon.floorWaves[s % Math.max(1, dungeon.floorWaves.length)]?.name ??
                dungeon.monsterTypes[0] ??
                'هیولای شکاف';
              const monsterMaxHp = Math.max(80, Math.round(dungeon.baseEnemyPower * 0.75));
              spawnsToAdd.push({
                id: `raid_${dungeon.id}_${nowTs}_${s}`,
                dungeonId: dungeon.id,
                dungeonName: dungeon.name,
                monsterName: waveName,
                portalTheme: dungeon.portalTheme,
                x: startX,
                z: startZ,
                targetX: Math.max(-840, Math.min(840, tgtX)),
                targetZ: Math.max(-840, Math.min(840, tgtZ)),
                hp: monsterMaxHp,
                maxHp: monsterMaxHp,
                power: Math.max(22, Math.round(dungeon.baseEnemyPower * 0.28)),
                state: 'roaming',
                targetLabel: towardVillage ? 'شهروندان دهکده' : 'حیوانات وحشی',
                spawnedAt: nowTs,
              });
            }
            newestBreachDungeonName = dungeon.name;
            next[dungeon.id] = {
              progress: 100,
              secondsLeft: 0,
              isBreached: true,
              activeMonsters: spawnCount,
            };
          } else {
            next[dungeon.id] = {
              progress: nextProgress,
              secondsLeft: nextSec,
              isBreached: false,
              activeMonsters: 0,
            };
          }
        });
        return next;
      });

      if (spawnsToAdd.length > 0) {
        setRaidMonsters((prev) => [...prev, ...spawnsToAdd]);
        if (newestBreachDungeonName) {
          setRaidAlertToast({
            text: `⚠️ نوار خطر «${newestBreachDungeonName}» به ۱۰۰٪ رسید! هیولاها خارج شدند و به اطراف حمله می‌کنند.`,
            tone: 'danger',
          });
        }
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isHellModeActive, planetDungeons, rootBiomeProfile, rootPlayerVillagePos.x, rootPlayerVillagePos.z]);

  // یورش دوره‌ای ملایم از دروازه از سطح ۲ به بعد (در سطح ۱ کاملاً آرام و غیرفعال)
  const periodicRaidLastSecRef = useRef<number>(0);
  const periodicRaidElapsedSecRef = useRef<number>(0);
  useEffect(() => {
    if (isHellModeActive || playerLevel < 2 || planetDungeons.length === 0) return;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      periodicRaidElapsedSecRef.current += 5;
      const clearedSet = new Set(clearedDungeonsRef.current);
      const activeDungeon = planetDungeons.find((d) => !clearedSet.has(d.id));
      if (!activeDungeon) return;

      const decision = evaluatePeriodicGateRaid({
        playerLevel,
        barracksCount: builtPlots.filter((p) => p.kind === 'barracks').length,
        elapsedSec: periodicRaidElapsedSecRef.current,
        lastRaidElapsedSec: periodicRaidLastSecRef.current,
        activeRaidersCount: raidMonstersRef.current.length,
        maxRaiders: 6,
      });
      if (!decision.shouldSpawn) return;

      periodicRaidLastSecRef.current = periodicRaidElapsedSecRef.current;
      const placement = dungeonPlacementsRef.current.find(
        (p) => p.dungeon.id === activeDungeon.id,
      );
      const fixedLand = DUNGEON_FIXED_LAND_COORDS[activeDungeon.id];
      const originX = placement
        ? placement.x
        : fixedLand
          ? fixedLand.x
          : activeDungeon.position.x * 15;
      const originZ = placement
        ? placement.z
        : fixedLand
          ? fixedLand.z
          : activeDungeon.position.z * 14;
      const nowTs = Date.now();
      const waveMonsters: WorldRaidMonster[] = [];
      for (let s = 0; s < decision.spawnCount; s += 1) {
        const ang = (s / Math.max(1, decision.spawnCount)) * Math.PI * 2 + 0.4;
        let sx = originX + Math.cos(ang) * 42;
        let sz = originZ + Math.sin(ang) * 42;
        if (getTerrainHeight(sx, sz, rootBiomeProfile) <= rootBiomeProfile.oceanLevel + 1.5) {
          sx = originX;
          sz = originZ;
        }
        const maxHp = Math.max(65, Math.round(activeDungeon.baseEnemyPower * 0.62));
        waveMonsters.push({
          id: `gate_raid_${activeDungeon.id}_${nowTs}_${s}`,
          dungeonId: activeDungeon.id,
          dungeonName: activeDungeon.name,
          monsterName:
            activeDungeon.floorWaves[s % Math.max(1, activeDungeon.floorWaves.length)]?.name ??
            activeDungeon.monsterTypes[0] ??
            'هیولای دروازه',
          portalTheme: activeDungeon.portalTheme,
          x: sx,
          z: sz,
          targetX: rootPlayerVillagePos.x + (s - 1) * 52,
          targetZ: rootPlayerVillagePos.z - 64,
          hp: maxHp,
          maxHp,
          power: Math.max(18, Math.round(activeDungeon.baseEnemyPower * 0.24)),
          state: 'roaming',
          targetLabel: 'شهروندان دهکده',
          spawnedAt: nowTs,
        });
      }
      setRaidMonsters((prev) => [...prev, ...waveMonsters]);
      setRaidAlertToast({
        text: `⚠️ دسته کوچکی از هیولاها (${decision.spawnCount.toLocaleString('fa-IR')} عدد) از «${activeDungeon.name}» به سمت شهر حرکت کردند!`,
        tone: 'danger',
      });
    }, 5000);
    return () => window.clearInterval(timer);
  }, [
    builtPlots,
    isHellModeActive,
    planetDungeons,
    playerLevel,
    rootBiomeProfile,
    rootPlayerVillagePos.x,
    rootPlayerVillagePos.z,
  ]);

  // حلقه حرکت هیولاهای خارج‌شده در نقشه، حمله به حیوانات/شهروندان و نابودی توسط ارتش بازیکن
  useEffect(() => {
    if (isHellModeActive || raidMonsters.length === 0) return;
    const tickMs = dualPlatformBudget.recommendedSceneQuality === 'low' ? 900 : 450;
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      const defeatedList: WorldRaidMonster[] = [];
      const attackSamples: WorldRaidMonster[] = [];

      setRaidMonsters((prev) => {
        if (prev.length === 0) return prev;
        const nextList: WorldRaidMonster[] = [];

        for (let mIdx = 0; mIdx < prev.length; mIdx += 1) {
          const m = prev[mIdx];
          if (m.state === 'intercepted') {
            const dmg = Math.max(18, Math.round(m.maxHp * 0.24));
            const nextHp = m.hp - dmg;
            if (nextHp <= 0) {
              defeatedList.push(m);
              continue;
            }
            nextList.push({ ...m, hp: nextHp });
            continue;
          }

          const dx = m.targetX - m.x;
          const dz = m.targetZ - m.z;
          const dist = Math.hypot(dx, dz);

          if (dist < 28) {
            if (m.state !== 'attacking') {
              nextList.push({ ...m, state: 'attacking' });
            } else {
              if (attackSamples.length === 0) {
                attackSamples.push(m);
              }
              // پس از مدتی حمله به حیوانات نزدیک، به‌تدریج به سمت دهکده یا گله بعدی حرکت می‌کند
              if (Math.random() < 0.12) {
                const huntVillage = Math.random() < 0.55;
                const candidateX = huntVillage
                  ? rootPlayerVillagePos.x + (Math.random() - 0.5) * 140
                  : Math.max(-760, Math.min(760, m.x + (Math.random() - 0.5) * 320));
                const candidateZ = huntVillage
                  ? rootPlayerVillagePos.z + (Math.random() - 0.5) * 140
                  : Math.max(-760, Math.min(760, m.z + (Math.random() - 0.5) * 320));
                const dryH = getTerrainHeight(candidateX, candidateZ, rootBiomeProfile);
                if (dryH > rootBiomeProfile.oceanLevel + 1.5) {
                  nextList.push({
                    ...m,
                    state: 'roaming',
                    targetX: candidateX,
                    targetZ: candidateZ,
                    targetLabel: huntVillage ? 'شهروندان دهکده' : 'حیوانات وحشی',
                  });
                  continue;
                }
              }
              nextList.push(m);
            }
            continue;
          }

          const navStep = resolveRaidMonsterNavStep({
            x: m.x,
            z: m.z,
            targetX: m.targetX,
            targetZ: m.targetZ,
            stepSize: 14.5,
            monsterIndex: mIdx,
            monsterRadius: 5.2,
            peers: prev,
            obstacles: rootWorldObstaclesRef.current,
            mapRadius: 760,
          });
          const nx = navStep.x;
          const nz = navStep.z;
          const nextGroundH = getTerrainHeight(nx, nz, rootBiomeProfile);
          if (nextGroundH <= rootBiomeProfile.oceanLevel + 1.0) {
            // دور زدن آب دریا و انتخاب مسیر خشکی به سمت دهکده
            const safeX = THREE.MathUtils.lerp(m.x, rootPlayerVillagePos.x, 0.25);
            const safeZ = THREE.MathUtils.lerp(m.z, rootPlayerVillagePos.z, 0.25);
            nextList.push({
              ...m,
              targetX: safeX,
              targetZ: safeZ,
              targetLabel: 'شهروندان دهکده',
            });
          } else {
            nextList.push({
              ...m,
              x: nx,
              z: nz,
              state: 'roaming',
            });
          }
        }
        return nextList;
      });

      const nowMs = Date.now();
      const triggeredAttackSample = attackSamples[0];
      if (triggeredAttackSample && nowMs - lastRaidDamageMsRef.current >= 11500) {
        lastRaidDamageMsRef.current = nowMs;
        onRaidHitRef.current?.(
          triggeredAttackSample.dungeonName,
          triggeredAttackSample.monsterName,
          triggeredAttackSample.targetLabel,
        );
        setRaidAlertToast({
          text: `🔥 ${triggeredAttackSample.monsterName} به ${triggeredAttackSample.targetLabel} حمله کرد! ارتش خود را اعزام کنید.`,
          tone: 'danger',
        });
      }

      if (defeatedList.length > 0) {
        const dungeonIdsClearedOfRaiders = new Set(defeatedList.map((d) => d.dungeonId));
        const dungeonNames = Array.from(new Set(defeatedList.map((d) => d.dungeonName)));
        const totalPower = defeatedList.reduce((sum, d) => sum + d.power, 0);
        const reward = onDestroyRaidRef.current?.(defeatedList.length, totalPower, dungeonNames);
        setSelectedRaidMonsterId((cur) =>
          cur && defeatedList.some((d) => d.id === cur) ? null : cur,
        );
        setDungeonThreatStates((prev) => {
          const next = { ...prev };
          dungeonIdsClearedOfRaiders.forEach((dId) => {
            const remaining = raidMonstersRef.current.filter(
              (m) => m.dungeonId === dId && !defeatedList.some((def) => def.id === m.id),
            ).length;
            if (remaining === 0) {
              const dIdx = Math.max(0, planetDungeons.findIndex((d) => d.id === dId));
              const fullDur =
                DUNGEON_THREAT_DURATIONS_SEC[dIdx % DUNGEON_THREAT_DURATIONS_SEC.length];
              next[dId] = {
                progress: 0,
                secondsLeft: fullDur,
                isBreached: false,
                activeMonsters: 0,
              };
            }
          });
          return next;
        });
        setRaidAlertToast({
          text:
            reward?.message ||
            `⚔️ ارتش شما ${defeatedList.length.toLocaleString('fa-IR')} هیولای مهاجم را نابود کرد! (+${(reward?.goldReward ?? defeatedList.length * 35).toLocaleString('fa-IR')} 🪙 طلا)`,
          tone: 'victory',
        });
      }
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [
    isHellModeActive,
    planetDungeons,
    raidMonsters.length,
    rootBiomeProfile,
    rootPlayerVillagePos.x,
    rootPlayerVillagePos.z,
  ]);

  const handleDispatchArmyAgainstMonsters = useCallback(
    (targetMonsterId?: string) => {
      const effectiveMilitary = Math.max(armyPower, totalAvailableSoldiers * 3 + heroes.length * 25);
      if (effectiveMilitary <= 0) {
        setRaidAlertToast({
          text: 'برای نابودی هیولاهای مهاجم ابتدا سرباز آموزش دهید یا قهرمان جذب کنید.',
          tone: 'danger',
        });
        return;
      }

      const targets = targetMonsterId
        ? raidMonstersRef.current.filter((m) => m.id === targetMonsterId)
        : raidMonstersRef.current;

      if (targets.length === 0) return;

      const firstTarget = targets[0];
      spawnPlayerMarchColumn({
        targetX: firstTarget.x,
        targetZ: firstTarget.z,
        targetName: firstTarget.monsterName,
        missionKind: 'monster_intercept',
        targetDungeonId: firstTarget.dungeonId,
        focusCamera: true,
      });
      setRaidMonsters((prev) =>
        prev.map((m) =>
          !targetMonsterId || m.id === targetMonsterId
            ? { ...m, state: 'intercepted' }
            : m,
        ),
      );
      setRaidAlertToast({
        text: `⚔️ ستون ارتش و قهرمانان شما به سمت ${targets.length.toLocaleString('fa-IR')} هیولای مهاجم لشکرکشی کرد!`,
        tone: 'victory',
      });
    },
    [armyPower, heroes.length, spawnPlayerMarchColumn, totalAvailableSoldiers],
  );

  const selectedRaidMonster = useMemo(
    () => raidMonsters.find((m) => m.id === selectedRaidMonsterId) ?? null,
    [raidMonsters, selectedRaidMonsterId],
  );

  const ecosystemCities = useMemo(
    () => getPlanetEcosystem(seedSkin.id).nativeCities,
    [seedSkin.id],
  );

  useEffect(() => {
    if (!lockedCityWarning) return;
    const timer = window.setTimeout(() => {
      setLockedCityWarning(null);
    }, 3400);
    return () => window.clearTimeout(timer);
  }, [lockedCityWarning]);

  const handleSelectNativeCity = useCallback(
    (city: NativeCitySpec) => {
      const relation = nativeCityStatuses[city.id];
      const isControlled = relation === 'allied' || relation === 'conquered';
      if (!isControlled && playerLevel < city.unlockLevel) {
        setLockedCityWarning(
          `برای تعامل با ${city.raceName} باید به سطح ${city.unlockLevel.toLocaleString('fa-IR')} برسید`,
        );
        return;
      }
      setLockedCityWarning(null);
      if (justSignedTreatyCityId && justSignedTreatyCityId !== city.id) {
        setJustSignedTreatyCityId(null);
      }
      setSelectedCitizen(null);
      setSelectedBuilding(null);
      setSelectedPlot(null);
      setSelectedDungeon(null);
      setSelectedRaidMonsterId(null);
      setSelectedCreature(null);
      selectedCreaturePosRef.current = null;
      setSelectedNativeCity(city);
    },
    [playerLevel, justSignedTreatyCityId, nativeCityStatuses],
  );

  const handleSelectDungeon = useCallback((dungeon: DungeonSpec) => {
    setLockedCityWarning(null);
    setSelectedCitizen(null);
    setSelectedBuilding(null);
    setSelectedPlot(null);
    setSelectedNativeCity(null);
    setSelectedRaidMonsterId(null);
    setSelectedCreature(null);
    selectedCreaturePosRef.current = null;
    setSelectedDungeon(dungeon);
  }, []);

  const handleSelectRaidMonster = useCallback((monster: WorldRaidMonster) => {
    setLockedCityWarning(null);
    setSelectedCitizen(null);
    setSelectedBuilding(null);
    setSelectedPlot(null);
    setSelectedNativeCity(null);
    setSelectedDungeon(null);
    setSelectedCreature(null);
    selectedCreaturePosRef.current = null;
    setSelectedRaidMonsterId(monster.id);
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncReducedMotion = () => {
      let override: boolean | null = null;
      try {
        const raw = window.localStorage?.getItem('takvin_reduced_motion');
        if (raw === '1' || raw === 'true') override = true;
        else if (raw === '0' || raw === 'false') override = false;
      } catch {
        override = null;
      }
      setPrefersReducedMotion(override !== null ? override : media.matches);
    };
    syncReducedMotion();
    media.addEventListener('change', syncReducedMotion);
    window.addEventListener('takvin:reduced-motion-change', syncReducedMotion);
    return () => {
      media.removeEventListener('change', syncReducedMotion);
      window.removeEventListener('takvin:reduced-motion-change', syncReducedMotion);
    };
  }, []);

  const canRenderWebGL = useMemo(() => {
    if (typeof document === 'undefined') return false;
    try {
      const testCanvas = document.createElement('canvas');
      const gl =
        testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
      if (!gl) return false;
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return true;
    } catch {
      return false;
    }
  }, []);

  // Wake frame pacer during active pointer/touch/wheel interaction on the canvas container
  useEffect(() => {
    if (!canRenderWebGL || contextLost) return;
    const container = canvasContainerRef.current;
    if (!container) return;

    const pacerState = framePacerStateRef.current;
    if (!pacerState) return;

    const onInteraction = () => {
      const nowMs =
        typeof performance !== 'undefined' && typeof performance.now === 'function'
          ? performance.now()
          : Date.now();
      markFramePacerInteraction(pacerState, nowMs);
    };

    const passiveOptions: AddEventListenerOptions = { passive: true };
    container.addEventListener('pointerdown', onInteraction, passiveOptions);
    container.addEventListener('pointermove', onInteraction, passiveOptions);
    container.addEventListener('touchstart', onInteraction, passiveOptions);
    container.addEventListener('touchmove', onInteraction, passiveOptions);
    container.addEventListener('wheel', onInteraction, passiveOptions);

    return () => {
      container.removeEventListener('pointerdown', onInteraction);
      container.removeEventListener('pointermove', onInteraction);
      container.removeEventListener('touchstart', onInteraction);
      container.removeEventListener('touchmove', onInteraction);
      container.removeEventListener('wheel', onInteraction);
    };
  }, [canRenderWebGL, contextLost]);

  // Zero-allocation requestAnimationFrame render pacer driving R3F frameloop="never"
  // Completely halts GPU rendering (0% work) when a fullscreen modal/overlay is open.
  useEffect(() => {
    if (!canRenderWebGL || contextLost || isModalOverlayOpen) return;
    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      return;
    }

    const pacerState = framePacerStateRef.current;
    if (!pacerState) return;

    const pacerContext = pacerContextRef.current;
    const stopAnimationLoop = startVisibilityAwareAnimationLoop(
      (nowMs) => {
        const advance = advanceRef.current;
        if (!advance) return;

        if (!shouldRenderFrameInPlace(pacerState, nowMs, pacerContext)) {
          return;
        }

        const nextElapsedSec = accumulatedElapsedSecRef.current + pacerState.lastDeltaSec;
        accumulatedElapsedSecRef.current = nextElapsedSec;
        advance(nextElapsedSec);
        const fpsScaler = runtimeFpsScalerRef.current;
        if (recordFrameDeltaInPlace(fpsScaler, pacerState.lastDeltaSec * 1000)) {
          setRuntimeFpsScaleLevel(fpsScaler.scaleLevel);
        }
        if (nowMs - lastFpsSnapshotMsRef.current >= 2500) {
          lastFpsSnapshotMsRef.current = nowMs;
          window.dispatchEvent(
            new CustomEvent<RuntimeFpsSnapshotDetail>(TAKVIN_RUNTIME_FPS_SNAPSHOT_EVENT, {
              detail: {
                fps: fpsScaler.smoothedFps,
                scaleLevel: fpsScaler.scaleLevel,
                dpr: pacerContext.profile.maxDpr,
              },
            }),
          );
        }
      },
      () => pacerState.effectiveTargetFps || pacerContext.profile.targetFps,
    );

    return () => {
      stopAnimationLoop();
    };
  }, [canRenderWebGL, contextLost, isModalOverlayOpen]);

  const hasBuiltBarracks = useMemo(
    () => builtPlots.some((p) => p.kind === 'barracks'),
    [builtPlots],
  );
  const builtLabsCount = useMemo(
    () => builtPlots.filter((p) => p.kind === 'lab').length,
    [builtPlots],
  );
  const builtFarmsCount = useMemo(
    () => builtPlots.filter((p) => p.kind === 'farm').length,
    [builtPlots],
  );
  const builtWaterMillsCount = useMemo(
    () => builtPlots.filter((p) => p.kind === 'water_mill').length,
    [builtPlots],
  );
  const liveWaterMillOutput = useMemo(
    () => computeWaterMillOutput(builtWaterMillsCount, 1),
    [builtWaterMillsCount],
  );
  const liveCityWaterBalance = useMemo(
    () => evaluateCityWaterBalance(population, builtWaterMillsCount, 1),
    [population, builtWaterMillsCount],
  );
  const remainingEmptyPlotsCount = Math.max(0, BUILD_PLOTS.length - builtPlots.length);
  const [highlightedBuildKind, setHighlightedBuildKind] = useState<VillageBuildingKind | null>(
    null,
  );
  const [buildModalTab, setBuildModalTab] = useState<'plots' | 'workplaces'>('plots');
  const lastOpenBuildPlotNonceRef = useRef<number>(0);

  useEffect(() => {
    if (!openBuildPlotRequest || openBuildPlotRequest.nonce <= lastOpenBuildPlotNonceRef.current) {
      return;
    }
    lastOpenBuildPlotNonceRef.current = openBuildPlotRequest.nonce;
    const requestedTab = openBuildPlotRequest.initialTab ?? 'plots';
    const occupiedIds = new Set(builtPlots.map((p) => p.plotId));
    const availablePlot = BUILD_PLOTS.find((plot) => !occupiedIds.has(plot.id));
    if (!availablePlot && requestedTab !== 'workplaces') {
      onPlacementFeedback?.({
        messageFa: 'تمامی زمین‌های ساخت‌وساز فعلاً پر هستند.',
        tone: 'warning',
        haptic: 'warning',
      });
      return;
    }
    setSelectedCitizen(null);
    setSelectedBuilding(null);
    setSelectedCreature(null);
    selectedCreaturePosRef.current = null;
    setModalFeedback(null);
    setBuildError(null);
    setBuildModalTab(requestedTab);
    setHighlightedBuildKind(openBuildPlotRequest.highlightKind ?? null);
    setSelectedPlot(availablePlot ?? BUILD_PLOTS[0]);
  }, [openBuildPlotRequest, builtPlots, onPlacementFeedback]);

  const lastOpenBarracksNonceRef = useRef<number>(0);
  useEffect(() => {
    if (!openBarracksRequest || openBarracksRequest.nonce <= lastOpenBarracksNonceRef.current) {
      return;
    }
    lastOpenBarracksNonceRef.current = openBarracksRequest.nonce;
    const barracksSpec =
      VILLAGE_BUILDINGS.find((b) => b.kind === 'barracks') ?? VILLAGE_BUILDINGS[0];
    setSelectedPlot(null);
    setSelectedCitizen(null);
    setSelectedCreature(null);
    selectedCreaturePosRef.current = null;
    setModalFeedback(null);
    setBuildError(null);
    setSelectedBuilding(barracksSpec);
  }, [openBarracksRequest]);

  const handleSelectCreature = useCallback((creature: SelectedCreatureInfo | null) => {
    if (creature) {
      setSelectedCitizen(null);
      setSelectedBuilding(null);
      setSelectedPlot(null);
      setSelectedNativeCity(null);
      setSelectedDungeon(null);
      setSelectedRaidMonsterId(null);
      setModalFeedback(null);
      setBuildError(null);
    } else {
      selectedCreaturePosRef.current = null;
    }
    setSelectedCreature(creature);
  }, []);

  const handleExitCreatureFollow = useCallback(() => {
    selectedCreaturePosRef.current = null;
    setSelectedCreature(null);
  }, []);

  const hasActivePlanetInspector = Boolean(
    selectedCreature ||
      selectedCitizen ||
      selectedBuilding ||
      selectedPlot ||
      selectedNativeCity ||
      selectedDungeon ||
      selectedRaidMonster ||
      selectedBeastToTame ||
      selectedMercenary ||
      (isBlackHoleMissionModalOpen && !isHellModeActive) ||
      (skyCityBanner && !isHellModeActive),
  );

  const onActiveInspectorChangeRef = useRef(onActiveInspectorChange);
  onActiveInspectorChangeRef.current = onActiveInspectorChange;
  const lastEmittedInspectorActiveRef = useRef<boolean | null>(null);
  useEffect(() => {
    if (lastEmittedInspectorActiveRef.current === hasActivePlanetInspector) return;
    lastEmittedInspectorActiveRef.current = hasActivePlanetInspector;
    onActiveInspectorChangeRef.current?.(hasActivePlanetInspector);
  }, [hasActivePlanetInspector]);

  useEffect(() => {
    return () => {
      onActiveInspectorChangeRef.current?.(false);
    };
  }, []);

  const handleCanvasPointerMissed = useCallback(() => {
    if (selectedCreature) {
      handleExitCreatureFollow();
    }
    if (skyCityBanner) {
      setSkyCityBanner(null);
    }
    if (isWondersMenuOpen) {
      setIsWondersMenuOpen(false);
    }
  }, [selectedCreature, handleExitCreatureFollow, skyCityBanner, isWondersMenuOpen]);

  // کلید Escape برای خروج سریع از حالت تعقیب حیوان و بازگشت به نمای کلی سیاره
  useEffect(() => {
    if (!selectedCreature) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        handleExitCreatureFollow();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedCreature, handleExitCreatureFollow]);

  const handleSelectBuilding = useCallback((building: BuildingSpec) => {
    setSelectedCitizen(null);
    setSelectedPlot(null);
    setSelectedCreature(null);
    selectedCreaturePosRef.current = null;
    setModalFeedback(null);
    setBuildError(null);
    setSelectedBuilding(building);
  }, []);

  const handleSelectTownHall = useCallback(() => {
    setSelectedCitizen(null);
    setSelectedBuilding(null);
    setSelectedPlot(null);
    setSelectedNativeCity(null);
    setSelectedDungeon(null);
    setSelectedRaidMonsterId(null);
    setSelectedMercenary(null);
    setSkyCityBanner(null);
    setSelectedCreature(null);
    selectedCreaturePosRef.current = null;
    setModalFeedback(null);
    setBuildError(null);
    onSelectTownHall?.();
  }, [onSelectTownHall]);

  const handleSelectEmptyPlot = useCallback((plot: EmptyPlotSpec) => {
    setSelectedCitizen(null);
    setSelectedBuilding(null);
    setSelectedCreature(null);
    selectedCreaturePosRef.current = null;
    setModalFeedback(null);
    setBuildError(null);
    setBuildModalTab('plots');
    setHighlightedBuildKind(null);
    setSelectedPlot(plot);
  }, []);

  const handleSelectCitizen = useCallback((info: SelectedCitizenInfo) => {
    setSelectedBuilding(null);
    setSelectedPlot(null);
    setSelectedCreature(null);
    selectedCreaturePosRef.current = null;
    setModalFeedback(null);
    setBuildError(null);
    setSelectedCitizen(info);
  }, []);

  const handleCitizenStatusSync = useCallback((id: string, status: string) => {
    setSelectedCitizen((prev) => (prev && prev.id === id ? { ...prev, status } : prev));
  }, []);

  const handleCommandMoveCitizen = () => {
    if (!selectedCitizen) return;
    setMoveCommand((prev) => ({
      agentId: selectedCitizen.id,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
    setModalFeedback('دستور حرکت به نقطه جدید صادر شد!');
  };

  const handleTrainSoldierClick = () => {
    if (!onTrainSoldier || !hasBuiltBarracks) return;
    const ok = onTrainSoldier();
    if (ok !== false) {
      setModalFeedback('سرباز جدید ساخته شد و در دهکده مستقر گردید!');
    }
  };

  const handleTrainSoldiersBatchClick = (requestedCount: BarracksTrainRequest) => {
    if (!hasBuiltBarracks) return;
    if (onTrainSoldiersBatch) {
      const res = onTrainSoldiersBatch(requestedCount);
      if (res.ok) {
        setModalFeedback(
          res.messageFa ??
            `${(res.trainedCount ?? 1).toLocaleString('fa-IR')} سرباز جدید آموزش دید و به ارتش افزوده شد.`,
        );
      } else if (res.errorFa) {
        setModalFeedback(res.errorFa);
      }
      return;
    }
    if (requestedCount === 1) {
      handleTrainSoldierClick();
    }
  };

  const handleConstructOnPlot = (kind: VillageBuildingKind) => {
    if (!selectedPlot || !onBuildPlotBuilding) return;
    const effectiveMainHouse = sanitizeMainHouseLevel(
      townHallLevel ?? houseUpgradeLevel ?? playerLevel ?? 1,
    );
    const alreadyBuiltCount = builtPlots.filter((p) => p.kind === kind).length;
    if (!isBuildingUnlockedAtMainHouseLevel(kind, effectiveMainHouse, alreadyBuiltCount)) {
      const lockMsg =
        getBuildingLockBadgeFa(kind, effectiveMainHouse, alreadyBuiltCount) ??
        'ابتدا خانه اصلی را ارتقا دهید';
      setBuildError(lockMsg);
      onPlacementFeedback?.({
        messageFa: lockMsg,
        tone: 'warning',
        haptic: 'warning',
      });
      return;
    }
    const result = onBuildPlotBuilding(selectedPlot.id, kind);
    if (!result.ok) {
      const errorMsg = result.error ?? getPlacementRejectionMessageFa('INSUFFICIENT_RESOURCES');
      setBuildError(errorMsg);
      onPlacementFeedback?.({
        messageFa: errorMsg,
        tone: 'warning',
        haptic: 'warning',
      });
      return;
    }

    const builtId = selectedPlot.id;
    setFreshPlotIds((prev) => {
      const next = new Set(prev);
      next.add(builtId);
      return next;
    });
    setBuildError(null);
    setHighlightedBuildKind(null);
    setSelectedPlot(null);
    onPlacementFeedback?.({
      messageFa: 'ساختمان با موفقیت ساخته شد',
      tone: 'success',
      haptic: 'confirm',
    });
  };

  const houseUpgradeState = resolveHouseUpgradeState(
    houseUpgradeLevel,
    RESIDENTIAL_HOUSE_MAX_LEVEL,
  );
  const houseUpgradeCost = 60 + (houseUpgradeState.safeLevel - 1) * 40;

  const handleUpgradeHouseClick = () => {
    if (!houseUpgradeState.canUpgrade || !onUpgradeHouse) return;
    const ok = onUpgradeHouse();
    if (ok !== false) {
      setModalFeedback('مسکن ارتقا یافت! ظرفیت و رشد جمعیت افزایش پیدا کرد.');
    }
  };

  const fallbackVillage = (
    <div className="w-full max-w-2xl h-72 sm:h-88 rounded-2xl border-2 border-purple-500/40 bg-[#0b0718] flex items-center justify-center p-4">
      <div
        className="w-48 h-48 rounded-2xl border-2 border-amber-400/60 flex flex-col items-center justify-center gap-2 text-center"
        style={{
          background: `radial-gradient(circle at 35% 30%, ${seedSkin.accentColor}44, ${seedSkin.primaryColor}33 60%, #070512 100%)`,
        }}
      >
        <span className="text-2xl" aria-hidden="true">
          🏰
        </span>
        <span className="text-xs font-bold text-amber-200">
          دهکده ایزومتریک {seedSkin.title}
        </span>
        <span className="text-[11px] text-purple-200/80 tabular-nums">
          جمعیت: {population} · قهرمانان: {heroes.length}
        </span>
      </div>
    </div>
  );

  if (!canRenderWebGL) {
    return fallbackVillage;
  }

  return (
    <>
      <WebGLErrorBoundary fallback={fallbackVillage}>
        <div
          ref={canvasContainerRef}
          className={`relative w-full max-w-2xl h-72 sm:h-96 rounded-2xl overflow-hidden border-2 border-purple-500/35 bg-[#090717] shadow-[0_18px_48px_rgba(0,0,0,0.65)] touch-none ${
            isTerraformingActive && !terraformingZenMode
              ? 'cursor-crosshair'
              : 'cursor-grab active:cursor-grabbing'
          }`}
          aria-label="نمای ایزومتریک سه‌بعدی دهکده سیاره"
        >
          <Canvas
            key={canvasRecoveryNonce}
            frameloop="never"
            shadows={dualPlatformBudget.enableShadows}
            dpr={cappedDprRange}
            gl={initialGlConfigRef.current}
            onPointerMissed={handleCanvasPointerMissed}
            onCreated={({ gl, clock, advance, raycaster }) => {
              clock.stop();
              ensureTerrainBvhRaycaster(raycaster);
              gl.outputColorSpace = THREE.SRGBColorSpace;
              gl.shadowMap.type = THREE.PCFSoftShadowMap;
              gl.toneMapping = resolveRendererToneMappingMode(isPostProcessingActive, {
                preferAgx: useAgxToneMapping,
              });
              rendererRef.current = gl;
              advanceRef.current = advance;

              const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio : 1;
              applyThermalProfileToRenderer(
                gl,
                pacerContextRef.current.profile,
                rawDpr,
                shadowLightsRef.current,
              );

              contextListenersCleanupRef.current?.();
              const canvas = gl.domElement;
              const onContextLost = (e: Event) => {
                e.preventDefault();
                setContextLost(true);

                const step = stepDownQualityOnContextLost(
                  effectiveQualityRef.current,
                  activeThermalPresetRef.current,
                );
                setContextDowngradedQuality(step.nextGraphicsQuality);

                const loweredThermal = getThermalProfile(step.nextThermalPreset);
                const loweredCanvasCfg = resolveAutoLiteCanvasConfig(
                  step.nextGraphicsQuality,
                  loweredThermal,
                );
                const loweredCrispCfg = resolveMobileCrispRenderConfig(
                  step.nextGraphicsQuality,
                  loweredCanvasCfg.isLowSafeMode,
                  'hot',
                );
                const cappedLoweredProfile: ThermalProfileConfig = {
                  ...loweredThermal,
                  maxDpr: loweredCrispCfg.maxDpr,
                  enableShadows: loweredCanvasCfg.enableShadows,
                  shadowMapSize: loweredCanvasCfg.shadowMapSize,
                  enableAntialias: loweredCrispCfg.antialias,
                  powerPreference: loweredCanvasCfg.powerPreference,
                };
                pacerContextRef.current.profile = cappedLoweredProfile;
                setActiveThermalProfile(loweredThermal);
                onRequestGraphicsDowngradeRef.current?.(
                  step.nextGraphicsQuality,
                  step.nextThermalPreset,
                  step.noticeMessageFa,
                );

                setContextRecoveryState({
                  active: true,
                  noticeTitleFa: step.noticeTitleFa,
                  noticeMessageFa: step.noticeMessageFa,
                  restoredMessageFa: step.restoredMessageFa,
                  retryButtonLabelFa: step.retryButtonLabelFa,
                  showManualRetry: false,
                  restoredBannerFa: null,
                });

                if (typeof window !== 'undefined') {
                  if (contextRetryTimerRef.current !== null) {
                    window.clearTimeout(contextRetryTimerRef.current);
                  }
                  contextRetryTimerRef.current = window.setTimeout(() => {
                    contextRetryTimerRef.current = null;
                    setContextRecoveryState((prev) =>
                      prev.active ? { ...prev, showManualRetry: true } : prev,
                    );
                  }, 4000);
                }
              };
              const onContextRestored = () => {
                if (contextRetryTimerRef.current !== null && typeof window !== 'undefined') {
                  window.clearTimeout(contextRetryTimerRef.current);
                  contextRetryTimerRef.current = null;
                }
                const restoredRawDpr =
                  typeof window !== 'undefined' ? window.devicePixelRatio : 1;
                applyThermalProfileToRenderer(
                  gl,
                  pacerContextRef.current.profile,
                  restoredRawDpr,
                  shadowLightsRef.current,
                );
                setContextLost(false);
                setContextRecoveryState((prev) => ({
                  ...prev,
                  active: false,
                  showManualRetry: false,
                  restoredBannerFa: prev.restoredMessageFa,
                }));
                if (typeof window !== 'undefined') {
                  if (restoredToastTimerRef.current !== null) {
                    window.clearTimeout(restoredToastTimerRef.current);
                  }
                  restoredToastTimerRef.current = window.setTimeout(() => {
                    restoredToastTimerRef.current = null;
                    setContextRecoveryState((prev) => ({ ...prev, restoredBannerFa: null }));
                  }, 4200);
                }
              };
              canvas.addEventListener('webglcontextlost', onContextLost);
              canvas.addEventListener('webglcontextrestored', onContextRestored);
              contextListenersCleanupRef.current = () => {
                canvas.removeEventListener('webglcontextlost', onContextLost);
                canvas.removeEventListener('webglcontextrestored', onContextRestored);
              };
            }}
          >
            <WebGLSceneLifecycleGuard sceneId="planet" />
            <VillageScene
              saveId={saveId}
              planetId={planetId}
              seedSkin={seedSkin}
              population={population}
              soldierCount={villageSoldiers}
              race={planetRaceId ?? race}
              planetRaceId={planetRaceId ?? race}
              playerLevel={playerLevel}
              gameYear={gameYear}
              houseUpgradeLevel={houseUpgradeLevel}
              planetName={resolvedPlanetName}
              energy={energy}
              wisdom={wisdom}
              recentCardHistory={recentCardHistory}
              builtPlots={builtPlots}
              freshPlotIds={freshPlotIds}
              nativeCityStatuses={nativeCityStatuses}
              clearedDungeons={clearedDungeons}
              dungeonProgress={dungeonProgress}
              dungeonThreatStates={dungeonThreatStates}
              raidMonsters={raidMonsters}
              marchingArmies={marchingArmies}
              nearestCityNameByDungeonId={nearestCityNameByDungeonId}
              tamedBeastKeys={tamedBeastKeys}
              prefersReducedMotion={prefersReducedMotion}
              nightIntensity={dayNightHud.nightIntensity}
              selectedBuildingId={selectedBuilding?.id ?? null}
              selectedPlotId={selectedPlot?.id ?? null}
              selectedCitizenId={selectedCitizen?.id ?? null}
              selectedCreature={selectedCreature}
              selectedCreaturePosRef={selectedCreaturePosRef}
              moveCommand={moveCommand}
              resetCameraNonce={resetCameraNonce}
              focusHellGateNonce={0}
              focusWorldPoint={focusWorldPoint}
              focusTargetRequest={focusTargetRequest}
              isHellModeActive={isHellModeActive}
              activeHellLayer={activeHellLayer}
              previewHellLayer={previewHellLayer}
              unlockedHellLayer={clampedUnlockedHellLayer}
              clearedHellLayers={clearedHellLayers}
              graphicsQuality={dualPlatformBudget.recommendedSceneQuality}
              planetStage={planetStage}
              activeDaoManifestations={activeDaoManifestations}
              heroAvatarDaoLaw={heroAvatarDaoLaw}
              totalAvatarsManifested={totalAvatarsManifested}
              onSelectBuilding={handleSelectBuilding}
              onSelectEmptyPlot={handleSelectEmptyPlot}
              onSelectWorkplace={onSelectWorkplace}
              onEnterBuildingInterior={onEnterBuildingInterior}
              townHallLevel={townHallLevel}
              builtProfessionWorkplaces={builtProfessionWorkplaces}
              onSelectTownHall={onSelectTownHall ? handleSelectTownHall : undefined}
              citizenLevels={citizenLevels}
              onBiomeAiSnapshot={onBiomeAiSnapshot}
              onSelectCitizen={handleSelectCitizen}
              onCitizenStatusSync={handleCitizenStatusSync}
              onSelectCreature={handleSelectCreature}
              onSelectNativeCity={handleSelectNativeCity}
              onSelectDungeon={handleSelectDungeon}
              onSelectRaidMonster={handleSelectRaidMonster}
              onMarchingArmyPhaseComplete={handleMarchingArmyPhaseComplete}
              onSelectMarchingArmy={handleSelectMarchingArmy}
              onDungeonPlacementsReady={handleDungeonPlacementsReady}
              onNativeCityPlacementsReady={handleNativeCityPlacementsReady}
              onIranShahrMonumentPlacementsReady={handleIranShahrMonumentPlacementsReady}
              onOpenTameModal={(beastTarget) => {
                setSelectedCitizen(null);
                setSelectedBuilding(null);
                setSelectedPlot(null);
                setSelectedNativeCity(null);
                setSelectedDungeon(null);
                setSelectedRaidMonsterId(null);
                setSelectedCreature(null);
                selectedCreaturePosRef.current = null;
                setSelectedBeastToTame(beastTarget);
              }}
              onActivateHellRift={() => {
                setHellModalPreviewLayer(selectedHellLayerNumber);
                setIsHellSelectorModalOpen(true);
              }}
              onChallengeHellLayer={(layer) => {
                onChallengeHellLayer?.(layer);
              }}
              onDayNightHudSync={handleDayNightHudSync}
              focusSkyWonderNonce={focusSkyWonderNonce}
              focusUnderwaterNonce={focusUnderwaterNonce}
              hiredMercenaryIds={hiredMercenaryIds}
              onOpenBlackHoleMission={handleOpenBlackHoleMission}
              onSelectSkyCity={handleSelectSkyCity}
              onSelectMercenary={handleSelectMercenary}
              onUnderwaterHubsReady={handleUnderwaterHubsReady}
              cameraTelemetryRef={cameraTelemetryRef}
              worldViewportMode={worldViewportMode}
              onWorldViewportModeChange={onWorldViewportModeChange}
              language={language}
              season={season}
              moralePct={moralePct}
              activeDecreeId={activeDecreeId}
              happiness={happiness}
              taxRate={taxRate}
              martialLawActive={martialLawActive}
              festivalActive={festivalActive}
              securityLevel={securityLevel}
              guardPatrolCount={guardPatrolCount}
              watchtowerCount={watchtowerCount}
              activeGangCount={activeGangCount}
              diplomacySnapshot={diplomacySnapshot}
              thermalProfile={cappedThermalProfile}
              shadowLightsRef={shadowLightsRef}
              godRaysRuntimeRef={godRaysRuntimeRef}
              atmosphereRuntimeRef={atmosphereRuntimeRef}
              isPostProcessingActive={isPostProcessingActive}
              preferAgx={useAgxToneMapping}
              isModalOverlayOpen={isModalOverlayOpen}
              sensorySignalRef={sensorySignalRef}
              sensorySignal={sensorySignal}
              isBuildPlacementMode={isBuildPlacementMode}
              hasEnoughResourcesForBuild={hasEnoughResourcesForAnyBuild}
              onPlacementFeedback={onPlacementFeedback}
              isTerraformingActive={isTerraformingActive}
              terraformingRuntimeRef={terraformingActiveRuntimeRef}
              terraformingActiveTool={terraformingTool}
              terraformingBiomeTool={terraformingBiomeTool}
              terraformingFluidStateRef={terraformingActiveFluidStateRef}
              terraformingBiomeFieldRef={terraformingActiveBiomeFieldRef}
              terraformingInteractionMode={terraformingInteractionMode}
              terraformingBrushRadius={terraformingBrushRadius}
              terraformingBrushStrength={terraformingBrushStrength}
              terraformingZenMode={terraformingZenMode}
              terraformingZenOrbitPaused={terraformingZenOrbitPaused}
              terraformingAudioMuted={terraformingAudioMuted}
              terraformingTerrainVersion={terraformingTerrainVersion}
              onTerraformingSculpted={handleTerraformingSculpted}
              onTerraformingBiomeSculptResult={handleTerraformingBiomeSculptResult}
              onTerraformingHazardBatch={onTerraformingHazardBatch}
              onTerraformingClimateMetricsUpdate={handleTerraformingClimateMetricsUpdate}
              onTerraformingTerrainSynced={setTerraformingTerrainVersion}
              isIranShahrActive={isIranShahrActive}
              worldObstaclesRef={rootWorldObstaclesRef}
            />
            {isPostProcessingActive && (
              <Suspense fallback={null}>
                <LazyPlanetPostProcessing
                  enabled={isPostProcessingActive}
                  bloomIntensity={0.38}
                  luminanceThreshold={0.94}
                  fallbackExposure={fallbackToneMappingExposure}
                  preferAgx={useAgxToneMapping}
                  godRaysRuntimeRef={godRaysRuntimeRef}
                  atmosphereRuntimeRef={atmosphereRuntimeRef}
                />
              </Suspense>
            )}
          </Canvas>

          {(contextLost || contextRecoveryState.active) && (
            <div
              role="status"
              dir="rtl"
              className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-[#070512]/88 backdrop-blur-sm"
            >
              <div className="max-w-sm w-full rounded-2xl border border-amber-400/50 bg-[#0d1226]/95 p-4 text-center shadow-[0_14px_40px_rgba(0,0,0,0.65)] space-y-2.5">
                <div className="flex items-center justify-center gap-2 text-amber-200 font-black text-sm">
                  <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0" aria-hidden="true" />
                  <span>{contextRecoveryState.noticeTitleFa}</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-200">
                  {contextRecoveryState.noticeMessageFa ||
                    'حافظه گرافیکی دستگاه موقتاً آزاد شد؛ صحنه در حال بازیابی با تنظیمات سبک و ایمن است.'}
                </p>
                {contextRecoveryState.showManualRetry && (
                  <button
                    type="button"
                    onClick={handleManualWebGLRecoveryRetry}
                    className="inline-flex items-center justify-center gap-2 min-w-[44px] min-h-[44px] px-4 py-2 rounded-xl border border-sky-400/60 bg-sky-500/20 hover:bg-sky-500/30 text-sky-100 text-xs font-extrabold transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{contextRecoveryState.retryButtonLabelFa}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {!contextLost && contextRecoveryState.restoredBannerFa && (
            <div
              role="status"
              dir="rtl"
              className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-30 max-w-[92%] px-3.5 py-2 rounded-xl border border-emerald-400/50 bg-slate-950/90 text-emerald-200 text-xs font-bold shadow-lg text-center"
            >
              {contextRecoveryState.restoredBannerFa}
            </div>
          )}

          {!isTerraformingActive && (
            <WorldHtmlOverlay hidden={Boolean(isModalOverlayOpen || isFullWorldMapOpen)} />
          )}

          {/* نوار ابزار شناور ۵ آیکونی در پایین صفحه، کنترل اندازه قلم‌مو، سوییچ قلم‌مو/دوربین و حالت تماشا (Zen) */}
          {isTerraformingActive && (
            <Planet3DTerraformingHud
              isTerraformingActive={isTerraformingActive}
              activeTool={terraformingTool}
              activeBiomeTool={terraformingBiomeTool}
              biomeUndoCount={terraformingUndoCount}
              activeBiomeLabelFa={terraformingBiomeLabelFa}
              safeZoneFeedbackFa={terraformingSafeZoneFeedbackFa}
              interactionMode={terraformingInteractionMode}
              dayNightStage={terraformingDayNightStage}
              isSnowyNight={terraformingSnowyNight}
              autoCycleEnabled={terraformingAutoCycle}
              brushRadius={terraformingBrushRadius}
              brushStrength={terraformingBrushStrength}
              isZenMode={terraformingZenMode}
              isZenOrbitPaused={terraformingZenOrbitPaused}
              isAudioMuted={terraformingAudioMuted}
              worldViewportMode={worldViewportMode}
              climateMetrics={terraformingClimateMetrics}
              prefersReducedMotion={prefersReducedMotion}
              onSelectTool={handleSelectTerraformingTool}
              onSelectBiomeTool={handleSelectTerraformingBiomeTool}
              onUndoBiomeSculpt={handleUndoTerraforming}
              onChangeInteractionMode={setTerraformingInteractionMode}
              onAdvanceDayNight={handleAdvanceTerraformingDayNight}
              onToggleSnowyNight={handleToggleTerraformingSnowyNight}
              onToggleAutoCycle={handleToggleTerraformingAutoCycle}
              onChangeBrushRadius={handleChangeTerraformingBrushRadius}
              onChangeBrushStrength={setTerraformingBrushStrength}
              onToggleZenMode={() => setTerraformingZenMode((prev) => !prev)}
              onToggleZenOrbitPause={() => setTerraformingZenOrbitPaused((prev) => !prev)}
              onToggleAudioMuted={() => setTerraformingAudioMuted((prev) => !prev)}
              onToggleViewportMode={() =>
                onWorldViewportModeChange?.(worldViewportMode === 'planet' ? 'city' : 'planet')
              }
              onCaptureScreenshot={handleCaptureTerraformingScreenshot}
              onExitTerraforming={handleExitTerraformingMode}
            />
          )}

          {/* رادار و نقشه تعاملی سیاره در گوشه بالا سمت چپ دنیای سه‌بعدی (۱۱۰×۱۱۰px + نقشه کامل جهان) */}
          {!isHellModeActive && !isTerraformingActive && (
            <div className="pointer-events-none absolute top-2 left-2 z-20">
              <WorldMinimap
                language={language}
                planetName={resolvedPlanetName}
                seedSkin={seedSkin}
                biomeTheme={rootBiomeProfile.theme}
                biomeThemeLabelFa={liveBiomeState.themeLabelFa}
                oceanLevel={rootBiomeProfile.oceanLevel}
                snowLineHeight={SNOW_LINE_HEIGHT}
                worldPanLimit={WORLD_PAN_LIMIT}
                isLavaOcean={liveBiomeState.isLavaOcean}
                hasVolcano={rootBiomeProfile.hasVolcano}
                sampleTerrain={sampleMinimapTerrain}
                playerVillage={{
                  x: rootPlayerVillagePos.x,
                  z: rootPlayerVillagePos.z,
                  name: resolvedPlanetName,
                }}
                cities={allWorldCities}
                nativeCityStatuses={nativeCityStatuses}
                dungeons={dungeonPlacements}
                clearedDungeons={clearedDungeons}
                dungeonThreatStates={dungeonThreatStates}
                wonders={minimapWonders}
                monuments={worldMapMonuments}
                marchingArmies={marchingArmies}
                raidMonsters={raidMonsters}
                cameraTelemetryRef={cameraTelemetryRef}
                onFlyTo={(wx, wz) => {
                  handleExitCreatureFollow();
                  setIsWondersMenuOpen(false);
                  setFocusWorldPoint({ x: wx, z: wz, nonce: Date.now() });
                }}
                isCollapsed={isMinimapCollapsed}
                onToggleCollapsed={onToggleMinimapCollapsed}
                onCollapsedChange={onMinimapCollapsedChange}
                onFullMapOpenChange={setIsFullWorldMapOpen}
                hideCollapsedChip={hideMinimapChip}
                openFullMapNonce={openFullMapNonce}
                onTriggerWonderAction={(wonder) => {
                  handleExitCreatureFollow();
                  setIsWondersMenuOpen(false);
                  if (wonder.actionType === 'sky_wonder') {
                    setFocusSkyWonderNonce((n) => n + 1);
                  } else if (wonder.actionType === 'underwater') {
                    setFocusUnderwaterNonce((n) => n + 1);
                  } else if (wonder.actionType === 'black_hole') {
                    setFocusSkyWonderNonce((n) => n + 1);
                  } else {
                    setFocusWorldPoint({ x: wonder.x, z: wonder.z, nonce: Date.now() });
                  }
                }}
              />
            </div>
          )}

          {/* نوار وضعیت لشکرکشی زنده بازیکن به سمت شهر یا دانجن پیش از شروع نبرد */}
          {!isHellModeActive && pendingBattleLaunch && (
            <div
              role="status"
              dir="rtl"
              className="pointer-events-auto absolute top-12 left-1/2 -translate-x-1/2 z-30 max-w-[94%] flex flex-wrap items-center justify-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#0b172e]/95 border border-amber-400/85 text-amber-100 text-xs font-extrabold shadow-[0_8px_28px_rgba(251,191,36,0.35)]"
            >
              <span>🚩 ستون نظامی شما در حال لشکرکشی به «{pendingBattleLaunch.label}» است...</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerPendingBattleNow(pendingBattleLaunch);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black whitespace-nowrap cursor-pointer"
              >
                <Swords className="w-3 h-3" aria-hidden="true" />
                <span>ورود فوری به نبرد</span>
              </button>
            </div>
          )}

          {/* نشانگر فشرده ستون‌های نظامی فعال روی سطح سیاره برای مشاهده فوری */}
          {!isHellModeActive && !pendingBattleLaunch && raidMonsters.length === 0 && marchingArmies.length > 0 && !raidAlertToast && !lockedCityWarning && (
            <button
              type="button"
              dir="rtl"
              onClick={(e) => {
                e.stopPropagation();
                const first = marchingArmies[0];
                if (first) {
                  handleExitCreatureFollow();
                  const focusX = THREE.MathUtils.lerp(first.originX, first.targetX, 0.45);
                  const focusZ = THREE.MathUtils.lerp(first.originZ, first.targetZ, 0.45);
                  setFocusWorldPoint({ x: focusX, z: focusZ, nonce: Date.now() });
                }
              }}
              className="pointer-events-auto absolute top-12 left-1/2 -translate-x-1/2 z-20 max-w-[92%] hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#0c162b]/92 hover:bg-[#132242] border border-cyan-400/65 text-cyan-100 text-[11px] font-extrabold shadow-lg cursor-pointer"
            >
              <Swords className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              <span className="truncate">
                لشکرکشی فعال ({marchingArmies.length.toLocaleString('fa-IR')} ستون): سپاه «{marchingArmies[0].originName}» ⇠ «{marchingArmies[0].targetName}»
              </span>
            </button>
          )}

          {/* نوار هشدار یورش هیولاهای خارج‌شده از دانجن و دکمه اعزام فوری ارتش */}
          {!isHellModeActive && !pendingBattleLaunch && raidMonsters.length > 0 && (
            <div
              role="alert"
              dir="rtl"
              className="pointer-events-auto absolute top-12 left-1/2 -translate-x-1/2 z-20 max-w-[94%] flex flex-wrap items-center justify-center gap-2 px-3 py-1.5 rounded-xl bg-[#240910]/95 border border-rose-500/80 text-rose-100 text-xs font-extrabold shadow-[0_8px_28px_rgba(244,63,94,0.4)]"
            >
              <div className="inline-flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-300 shrink-0" aria-hidden="true" />
                <span className="tabular-nums">
                  یورش دانجن: {raidMonsters.length.toLocaleString('fa-IR')} هیولا در نقشه فعال است
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const first = raidMonsters[0];
                    if (first) {
                      handleExitCreatureFollow();
                      setFocusWorldPoint({ x: first.x, z: first.z, nonce: Date.now() });
                    }
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-rose-300/40 text-rose-100 text-[11px] font-bold whitespace-nowrap cursor-pointer"
                >
                  مشاهده روی نقشه
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDispatchArmyAgainstMonsters();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black whitespace-nowrap cursor-pointer"
                >
                  <Swords className="w-3 h-3" aria-hidden="true" />
                  <span>اعزام ارتش برای نابودی</span>
                </button>
              </div>
            </div>
          )}

          {/* اعلان کوتاه وضعیت یورش یا پیروزی ارتش علیه هیولاهای دانجن */}
          {raidAlertToast && !lockedCityWarning && !pendingBattleLaunch && (
            <div
              role="status"
              dir="rtl"
              className={`pointer-events-auto absolute ${
                raidMonsters.length > 0 ? 'top-24' : 'top-12'
              } left-1/2 -translate-x-1/2 z-20 max-w-[92%] flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-extrabold shadow-xl ${
                raidAlertToast.tone === 'victory'
                  ? 'bg-emerald-950/95 border-emerald-400/75 text-emerald-100'
                  : 'bg-rose-950/95 border-rose-400/80 text-rose-100'
              }`}
            >
              <span>{raidAlertToast.text}</span>
              <button
                type="button"
                aria-label="بستن اعلان"
                onClick={() => setRaidAlertToast(null)}
                className="relative z-50 w-9 h-9 min-w-9 min-h-9 inline-flex items-center justify-center rounded-lg opacity-85 hover:opacity-100 hover:bg-white/10 shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* پیام هشدار کوتاه هنگام کلیک روی شهر بومی قفل‌شده */}
          {lockedCityWarning && (
            <div
              role="alert"
              dir="rtl"
              className="pointer-events-auto absolute top-12 left-1/2 -translate-x-1/2 z-20 max-w-[92%] flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-950/95 border border-amber-400/75 text-amber-100 text-xs font-extrabold shadow-xl"
            >
              <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              <span>{lockedCityWarning}</span>
              <button
                type="button"
                aria-label="بستن هشدار"
                onClick={() => setLockedCityWarning(null)}
                className="relative z-50 w-9 h-9 min-w-9 min-h-9 inline-flex items-center justify-center rounded-lg text-amber-300 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* کنترل‌های فشرده گوشه بالا سمت راست (بدون همپوشانی با رادار بالا-چپ و برچسب اکتشاف کیهانی) */}
          {!isTerraformingActive && (
          <div className="pointer-events-none absolute top-2.5 right-2.5 z-30 flex flex-col items-end gap-2">
            <div className="pointer-events-none flex items-center gap-2.5">
              {isHellModeActive && activeHellLayer ? (
                <>
                  <div
                    dir={getLanguageDirection(language)}
                    className="pointer-events-auto min-h-[44px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-500/50 bg-[#14050c]/92 text-xs font-extrabold text-amber-100 shadow-lg"
                  >
                    <Flame className="w-4 h-4 text-orange-400 shrink-0" aria-hidden="true" />
                    <span className="truncate max-w-[140px] sm:max-w-[185px]">
                      {language === 'en'
                        ? `Floor ${formatLocalizedNumber(activeHellLayer.layerNumber, language)}`
                        : `طبقه ${formatLocalizedNumber(activeHellLayer.layerNumber, language)}: ${activeHellLayer.name}`}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onChallengeHellLayer?.(activeHellLayer);
                    }}
                    className="pointer-events-auto min-w-[44px] min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 text-xs font-black text-slate-950 shadow-lg transition-transform active:scale-95 cursor-pointer whitespace-nowrap"
                    title={pickLocalizedText(
                      `مبارزه با فرمانروای طبقه: ${activeHellLayer.demonBoss.name}`,
                      `Challenge floor boss`,
                      language,
                    )}
                  >
                    <Swords className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{pickLocalizedText('نبرد باس', 'Boss Battle', language)}</span>
                  </button>
                </>
              ) : hideFloatingTopControls ? null : (
                <>
                  {/* نشانگر فشرده زمان شبانه‌روز */}
                  <div
                    dir={getLanguageDirection(language)}
                    className={`pointer-events-none min-h-[44px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-extrabold shadow-lg ${
                      dayNightHud.isDay
                        ? dayNightHud.phase === 'sunset' || dayNightHud.phase === 'dawn'
                          ? 'bg-[#1a1109]/92 border-orange-400/55 text-amber-200'
                          : 'bg-[#0b1120]/92 border-amber-300/45 text-amber-200'
                        : 'bg-[#090d16]/95 border-indigo-400/50 text-indigo-200'
                    }`}
                    aria-label={
                      dayNightHud.isDay
                        ? pickLocalizedText('زمان فعلی سیاره: روز', 'Current planet time: Day', language)
                        : pickLocalizedText('زمان فعلی سیاره: شب', 'Current planet time: Night', language)
                    }
                  >
                    <span className="text-sm leading-none" aria-hidden="true">
                      {dayNightHud.isDay ? '☀️' : '🌙'}
                    </span>
                    <span className="whitespace-nowrap">
                      {dayNightHud.phase === 'dawn'
                        ? pickLocalizedText('طلوع', 'Dawn', language)
                        : dayNightHud.phase === 'day'
                          ? getHudText('dayLabel', language)
                          : dayNightHud.phase === 'sunset'
                            ? pickLocalizedText('غروب', 'Sunset', language)
                            : pickLocalizedText('شب', 'Night', language)}
                    </span>
                  </div>

                  {/* دکمه جمع‌وجور شگفتی‌ها (آسمان، سیاه‌چاله، اعماق اقیانوس) */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsWondersMenuOpen((prev) => !prev);
                    }}
                    aria-expanded={isWondersMenuOpen}
                    aria-label={pickLocalizedText(
                      'منوی شگفتی‌های آسمان و اقیانوس',
                      'Sky and Ocean Wonders menu',
                      language,
                    )}
                    title={pickLocalizedText(
                      'شگفتی‌های آسمان و اقیانوس',
                      'Sky & Ocean Wonders',
                      language,
                    )}
                    className={`pointer-events-auto min-w-[44px] min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-extrabold shadow-lg transition-colors cursor-pointer whitespace-nowrap active:scale-95 ${
                      isWondersMenuOpen
                        ? 'bg-amber-400 text-slate-950 border-amber-200'
                        : 'bg-[#0b1120]/92 hover:bg-[#14203b] border-amber-400/45 text-amber-200'
                    }`}
                  >
                    <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline">
                      {pickLocalizedText('شگفتی‌ها', 'Wonders', language)}
                    </span>
                  </button>

                  {/* دکمه پرواز نرم به پایتخت بازیکن */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleExitCreatureFollow();
                      setIsWondersMenuOpen(false);
                      setResetCameraNonce((n) => n + 1);
                    }}
                    aria-label={pickLocalizedText(
                      'بازگشت نرم دوربین به دهکده اصلی',
                      'Fly camera back to main village',
                      language,
                    )}
                    title={pickLocalizedText(
                      'بازگشت به دهکده اصلی',
                      'Return to Main Village',
                      language,
                    )}
                    className="pointer-events-auto min-w-[44px] min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#0b1120]/92 hover:bg-[#131d36] border border-sky-400/40 text-[11px] font-extrabold text-sky-200 shadow-lg transition-colors cursor-pointer whitespace-nowrap active:scale-95"
                  >
                    <Compass className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline">
                      {pickLocalizedText('دهکده', 'Village', language)}
                    </span>
                  </button>
                </>
              )}
            </div>

            {/* منوی بازشو و مرتب شگفتی‌ها زیر دکمه بالا-راست (بدون اشغال عرض صفحه) */}
            {!isHellModeActive && isWondersMenuOpen && (
              <div
                dir={getLanguageDirection(language)}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                className="pointer-events-auto flex flex-col gap-1.5 p-2 rounded-2xl bg-[#070d1c]/95 border border-white/15 shadow-2xl min-w-[168px]"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleExitCreatureFollow();
                    setIsWondersMenuOpen(false);
                    setFocusSkyWonderNonce((n) => n + 1);
                  }}
                  className="min-h-[44px] px-3 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-amber-400/35 text-xs font-extrabold text-amber-100 flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                  <span>
                    {isMythicSkyWonder
                      ? pickLocalizedText('شهرهای آسمان', 'Sky Cities', language)
                      : pickLocalizedText('سیاه‌چاله کیهانی', 'Cosmic Black Hole', language)}
                  </span>
                </button>

                {!isMythicSkyWonder && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsWondersMenuOpen(false);
                      handleOpenBlackHoleMission();
                    }}
                    className="min-h-[44px] px-3 py-1.5 rounded-xl bg-gradient-to-r from-orange-500/90 to-purple-600/90 hover:from-orange-400 hover:to-purple-500 border border-amber-300/50 text-xs font-black text-white flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Rocket className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      {pickLocalizedText('اکتشاف کیهانی', 'Cosmic Expedition', language)}
                    </span>
                  </button>
                )}

                {underwaterHubCount > 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleExitCreatureFollow();
                      setIsWondersMenuOpen(false);
                      setFocusUnderwaterNonce((n) => n + 1);
                    }}
                    className="min-h-[44px] px-3 py-1.5 rounded-xl bg-[#04243a]/95 hover:bg-[#073654] border border-cyan-400/45 text-xs font-extrabold text-cyan-100 flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Waves className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
                    <span>{pickLocalizedText('اعماق اقیانوس', 'Ocean Depths', language)}</span>
                  </button>
                )}
              </div>
            )}
          </div>
          )}

          {/* پیام کوتاه اطلاعاتی هنگام کلیک روی شهر معلق آسمانی */}
          {skyCityBanner && !isHellModeActive && (
            <div
              role="status"
              dir="rtl"
              className="pointer-events-auto absolute top-14 left-1/2 -translate-x-1/2 z-20 max-w-[92%] flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0a1628]/95 border border-sky-300/60 text-sky-100 text-xs font-extrabold shadow-xl"
            >
              <span aria-hidden="true">🏛️</span>
              <span>{skyCityBanner}</span>
              <button
                type="button"
                aria-label="بستن اعلان شهر معلق"
                onClick={() => setSkyCityBanner(null)}
                className="relative z-50 w-8 h-8 min-w-8 min-h-8 inline-flex items-center justify-center rounded-lg text-sky-200 hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* نوار عمودی باریک و جمع‌وجور طبقات ۱ تا ۸ جهنم با دکمه بازگشت به سطح سیاره در سمت چپ صفحه */}
          {isHellModeActive && activeHellLayer && (
            <aside
              dir="rtl"
              aria-label="طبقات هشت‌گانه جهنم"
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              className="fixed left-2 top-1/2 -translate-y-1/2 z-30 pointer-events-auto flex flex-col gap-1.5"
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleExitHellMode();
                }}
                title="بازگشت به سطح سیاره"
                className="w-[74px] px-1.5 py-1.5 rounded-xl bg-emerald-950/92 hover:bg-emerald-900/95 border border-emerald-400/60 text-emerald-100 text-[10px] font-black leading-tight text-center shadow-[0_6px_18px_rgba(0,0,0,0.85)] cursor-pointer transition-colors"
              >
                بازگشت به سطح سیاره 🌍
              </button>

              <nav
                aria-label="انتخاب سریع طبقه ۱ تا ۸ جهنم"
                className="flex flex-col items-center gap-1 p-1 rounded-xl bg-[#12050c]/92 border border-rose-500/45 shadow-[0_10px_28px_rgba(0,0,0,0.88)]"
              >
                {HELL_LAYERS.map((layer) => {
                  const isUnlocked = layer.layerNumber <= clampedUnlockedHellLayer;
                  const isActive = layer.layerNumber === activeHellLayer.layerNumber;
                  const isCleared = clearedHellLayers.includes(layer.layerNumber);

                  return (
                    <button
                      key={layer.layerNumber}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isUnlocked) {
                          setSelectedHellLayerNumber(layer.layerNumber);
                          onSelectHellLayer?.(layer.layerNumber);
                        } else {
                          setHellModalPreviewLayer(layer.layerNumber);
                          setIsHellSelectorModalOpen(true);
                        }
                      }}
                      title={
                        isUnlocked
                          ? `طبقه ${layer.layerNumber.toLocaleString('fa-IR')}: ${layer.name}`
                          : `طبقه ${layer.layerNumber.toLocaleString('fa-IR')} قفل است (کلیک برای مشاهده شرایط)`
                      }
                      className={`relative w-9 h-7 rounded-lg text-[11px] font-black tabular-nums flex items-center justify-center transition-all cursor-pointer border ${
                        isActive
                          ? 'text-slate-950 scale-105 shadow-[0_0_12px_rgba(251,146,60,0.75)]'
                          : isUnlocked
                            ? 'bg-slate-900/90 hover:bg-rose-950/85 text-amber-100 border-white/15'
                            : 'bg-slate-950/92 hover:bg-slate-900 text-slate-400 border-slate-800 opacity-80'
                      }`}
                      style={
                        isActive
                          ? {
                              backgroundColor: layer.fireColor,
                              borderColor: layer.accentColor,
                            }
                          : undefined
                      }
                    >
                      {isUnlocked ? (
                        <span>{layer.layerNumber.toLocaleString('fa-IR')}</span>
                      ) : (
                        <Lock className="w-3 h-3 text-slate-400" aria-hidden="true" />
                      )}
                      {isCleared && (
                        <span
                          aria-label="فتح‌شده"
                          className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 border border-slate-950"
                        />
                      )}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setHellModalPreviewLayer(activeHellLayer.layerNumber);
                    setIsHellSelectorModalOpen(true);
                  }}
                  title="داستان کامل طبقات و جزئیات باس جهنم"
                  className="w-9 h-7 mt-0.5 rounded-lg bg-rose-950/90 hover:bg-rose-900/95 border border-rose-400/45 text-amber-300 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </nav>
            </aside>
          )}

          {/* کارت شیشه‌ای نمایش زنده زندگی حیوان (Live Wildlife Cam HUD) هنگام قفل بودن دوربین روی یک موجود */}
          {selectedCreature ? (
            showInspectorCard ? (
              (() => {
                const creatureInspectorCard = (
                  <section
                    dir="rtl"
                    aria-label={`دوربین زنده ${selectedCreature.name}`}
                    onClick={(e) => e.stopPropagation()}
                    onPointerDown={(e) => e.stopPropagation()}
                    onTouchStart={(e) => e.stopPropagation()}
                    onWheel={(e) => e.stopPropagation()}
                    className="pointer-events-auto fixed bottom-[max(0.75rem,env(safe-area-inset-bottom,0px))] left-2 right-2 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[min(540px,calc(100%-1rem))] z-[60] rounded-2xl bg-[#071020]/92 backdrop-blur-md border border-sky-300/40 px-3 py-2.5 text-slate-100 shadow-[0_14px_38px_rgba(0,0,0,0.78)] space-y-2"
                  >
                    {/* ردیف اول: هویت موجود، زیستگاه، رژیم غذایی و دکمه بازگشت به نمای کلی */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-300/30 flex items-center justify-center text-lg leading-none shrink-0"
                          aria-hidden="true"
                        >
                          {selectedCreature.emoji}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 leading-tight">
                            <h3 className="text-xs sm:text-sm font-black text-white truncate">
                              {selectedCreature.name}
                            </h3>
                            {selectedCreature.isBaby && (
                              <span className="text-[10px] font-bold text-emerald-300">
                                (نوزاد)
                              </span>
                            )}
                            <span className="text-[11px] font-medium text-slate-300">
                              — زیستگاه: {selectedCreature.habitatLabel} / {selectedCreature.biomeLabel}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-300">
                            <span>{selectedCreature.dietLabel}</span>
                            <span aria-hidden="true" className="text-slate-500">
                              ·
                            </span>
                            <span
                              className={
                                selectedCreature.isDomestic
                                  ? 'font-bold text-emerald-300'
                                  : selectedCreature.isTamed
                                    ? 'font-bold text-amber-300'
                                    : selectedCreature.isHerdOutcast
                                      ? 'font-bold text-orange-300'
                                      : 'font-semibold text-sky-200'
                              }
                            >
                              وضعیت: {selectedCreature.socialStatusLabel}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        aria-label="بستن کارت موجود و بازگشت به نمای کلی سیاره"
                        onClick={handleExitCreatureFollow}
                        className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-300/45 text-rose-100 text-[11px] font-extrabold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                      >
                        <span>بازگشت به نمای کلی سیاره</span>
                        <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      </button>
                    </div>

                    {/* ردیف دوم: وضعیت زنده لحظه‌ای حیوان + دکمه اختیاری رام کردن برای حیوانات وحشی */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-white/10 text-[11px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-slate-400 shrink-0">وضعیت فعلی:</span>
                        <span className="font-extrabold text-sky-100 truncate">
                          {selectedCreature.stateLabel}
                        </span>
                      </div>

                      {!selectedCreature.isDomestic && selectedCreature.tameTarget && onTameBeast && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = selectedCreature.tameTarget;
                            if (!target) return;
                            handleExitCreatureFollow();
                            setSelectedBeastToTame(target);
                          }}
                          className={`min-h-[28px] px-2.5 py-1 rounded-lg text-[10px] font-black border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            selectedCreature.isTamed
                              ? 'bg-emerald-950/80 hover:bg-emerald-900 border-emerald-400/50 text-emerald-200'
                              : 'bg-amber-400 hover:bg-amber-300 border-amber-200/80 text-slate-950'
                          }`}
                        >
                          {selectedCreature.isTamed ? '🏅 وضعیت همراه قهرمان' : '🐾 رام کردن حیوان'}
                        </button>
                      )}
                    </div>

                    {/* ردیف سوم: نوار سن و میزان سیری/انرژی به صورت زنده */}
                    <div className="grid grid-cols-2 gap-2.5 pt-0.5 text-[10px] tabular-nums">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1 text-slate-300">
                          <span>سن حیوان</span>
                          <span className="font-bold text-sky-200">
                            {selectedCreature.ageYears.toLocaleString('fa-IR')} /{' '}
                            {selectedCreature.maxAgeYears.toLocaleString('fa-IR')} سال
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label="سن حیوان"
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={selectedCreature.agePercent}
                          className="h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden"
                        >
                          <div
                            className="h-full rounded-full bg-sky-400 transition-[width] duration-300"
                            style={{ width: `${selectedCreature.agePercent}%` }}
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-1 text-slate-300">
                          <span>سیری / انرژی</span>
                          <span
                            className={`font-bold ${
                              selectedCreature.satietyPercent >= 60
                                ? 'text-emerald-300'
                                : selectedCreature.satietyPercent >= 30
                                  ? 'text-amber-300'
                                  : 'text-rose-300'
                            }`}
                          >
                            {selectedCreature.satietyPercent.toLocaleString('fa-IR')}٪
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label="میزان سیری و انرژی حیوان"
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={selectedCreature.satietyPercent}
                          className="h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden"
                        >
                          <div
                            className={`h-full rounded-full transition-[width] duration-300 ${
                              selectedCreature.satietyPercent >= 60
                                ? 'bg-emerald-400'
                                : selectedCreature.satietyPercent >= 30
                                  ? 'bg-amber-400'
                                  : 'bg-rose-400'
                            }`}
                            style={{ width: `${selectedCreature.satietyPercent}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </section>
                );

                return typeof document !== 'undefined'
                  ? createPortal(creatureInspectorCard, document.body)
                  : creatureInspectorCard;
              })()
            ) : null
          ) : !hasActivePlanetInspector && !isModalOverlayOpen && !isTerraformingActive ? (
            /* نوار پایین دهکده: وضعیت زمین‌های ساخت‌وساز و دکمه ساخت سرباز */
            <div
              dir={getLanguageDirection(language)}
              className="pointer-events-none absolute bottom-2 left-2 right-2 z-10 flex flex-wrap items-center justify-between gap-1.5"
            >
              <ContextTooltip
                title={pickLocalizedText('وضعیت ساختمان‌های دهکده', 'Village Buildings Status', language)}
                costText={
                  language === 'en'
                    ? `${formatLocalizedNumber(BUILD_PLOTS.length - remainingEmptyPlotsCount, language)}/${formatLocalizedNumber(BUILD_PLOTS.length, language)} plots built`
                    : `${formatLocalizedNumber(BUILD_PLOTS.length - remainingEmptyPlotsCount, language)}/${formatLocalizedNumber(BUILD_PLOTS.length, language)} زمین ساخته‌شده`
                }
                benefitText={pickLocalizedText(
                  'روی حلقه‌های نورانی در دهکده کلیک کنید تا خانه (+۵۰ سقف جمعیت)، سربازخانه، آزمایشگاه یا مزرعه انرژی بسازید.',
                  'Tap glowing rings in the village to build a House (+50 pop cap), Barracks, Lab, or Energy Farm.',
                  language,
                )}
                detailText={
                  language === 'en'
                    ? `${getHudText('knowledge', language)} multiplier: ×${formatLocalizedNumber(1 + builtLabsCount, language)} · Farm energy: +${formatLocalizedNumber(builtFarmsCount * 4, language)}/yr`
                    : `ضریب دانش فعلی: ×${formatLocalizedNumber(1 + builtLabsCount, language)} · انرژی مزارع: +${formatLocalizedNumber(builtFarmsCount * 4, language)}/سال`
                }
                placement="top"
                align="start"
                wrapperClassName="pointer-events-auto inline-flex"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleBuildPlacementMode();
                  }}
                  aria-pressed={isBuildPlacementMode}
                  className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold shadow-lg cursor-pointer transition-colors ${
                    isBuildPlacementMode
                      ? 'bg-emerald-950/95 border-emerald-400/80 text-emerald-100'
                      : 'bg-[#0b1120] border-white/15 text-slate-200 hover:border-emerald-400/50'
                  }`}
                >
                  <Hammer
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isBuildPlacementMode ? 'text-emerald-300' : 'text-sky-300'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="tabular-nums">
                    {isBuildPlacementMode
                      ? pickLocalizedText('حالت ساخت فعال (خروج)', 'Build Mode ON (Exit)', language)
                      : remainingEmptyPlotsCount > 0
                        ? formatEmptyPlotPrompt(remainingEmptyPlotsCount, language)
                        : pickLocalizedText('تمام زمین‌ها ساخته شدند', 'All plots built', language)}
                  </span>
                  {builtLabsCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-cyan-950 border border-cyan-400/50 text-cyan-200 text-[10px] font-extrabold tabular-nums">
                      🧪 {getHudText('knowledge', language)} ×{formatLocalizedNumber(1 + builtLabsCount, language)}
                    </span>
                  )}
                  {builtFarmsCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-950 border border-emerald-400/50 text-emerald-200 text-[10px] font-extrabold tabular-nums">
                      🌾 +{formatLocalizedNumber(builtFarmsCount * 4, language)}⚡
                    </span>
                  )}
                </button>
              </ContextTooltip>

              <ContextTooltip
                title={
                  language === 'en'
                    ? getHudText('trainSoldier', language)
                    : 'آموزش سرباز دهکده (Train Soldier)'
                }
                costText={
                  language === 'en'
                    ? `⚡ ${formatLocalizedNumber(BARRACKS_ENERGY_COST, language)} Energy`
                    : `⚡ ${formatLocalizedNumber(BARRACKS_ENERGY_COST, language)} ${seedSkin.variables.energy.name}`
                }
                benefitText={
                  !hasBuiltBarracks
                    ? pickLocalizedText(
                        'ابتدا یک «سربازخانه» در یکی از زمین‌های خالی دهکده بسازید تا آموزش سرباز فعال شود.',
                        'Build a Barracks on an empty village plot first to unlock soldier training.',
                        language,
                      )
                    : pickLocalizedText(
                        '۱ سرباز مسلح به ارتش دهکده و نبردهای سه‌بعدی اضافه می‌کند (Increases army size by 1).',
                        'Adds 1 armed soldier to your village garrison and 3D battles.',
                        language,
                      )
                }
                detailText={
                  language === 'en'
                    ? `Garrisoned soldiers: ${formatLocalizedNumber(villageSoldiers, language)} / 50`
                    : `سربازان مستقر: ${formatLocalizedNumber(villageSoldiers, language)} / ۵۰ نفر`
                }
                placement="top"
                align="end"
                wrapperClassName="pointer-events-auto inline-flex"
              >
                <button
                  type="button"
                  disabled={
                    !hasBuiltBarracks ||
                    !onTrainSoldier ||
                    energy < BARRACKS_ENERGY_COST ||
                    villageSoldiers >= 50
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    handleTrainSoldierClick();
                  }}
                  className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-extrabold transition-colors shadow-lg ${
                    !hasBuiltBarracks
                      ? 'bg-[#0b1120] border-slate-700 text-slate-400 cursor-not-allowed'
                      : energy >= BARRACKS_ENERGY_COST && villageSoldiers < 50 && onTrainSoldier
                        ? 'bg-rose-600 hover:bg-rose-500 border-rose-300/60 text-white cursor-pointer'
                        : 'bg-[#1a1026] border-rose-500/40 text-rose-200/60 cursor-not-allowed'
                  }`}
                >
                  {!hasBuiltBarracks ? (
                    <>
                      <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                      <span>
                        {getHudText('trainSoldier', language)} (
                        {pickLocalizedText('نیاز به سربازخانه', 'Needs Barracks', language)})
                      </span>
                    </>
                  ) : (
                    <>
                      <Shield className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="tabular-nums">
                        {formatTrainSoldierLabel(BARRACKS_ENERGY_COST, villageSoldiers, language)}
                      </span>
                    </>
                  )}
                </button>
              </ContextTooltip>
            </div>
          ) : null}
        </div>
      </WebGLErrorBoundary>

      {/* مودال اطلاعات و کنترل شهروند / سرباز */}
      {selectedCitizen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="اطلاعات شخصیت دهکده"
          dir="rtl"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain"
          onClick={() => setSelectedCitizen(null)}
        >
          <div
            className="w-full max-w-sm max-h-[88dvh] my-auto overflow-y-auto overscroll-contain rounded-2xl bg-[#110924] border-2 border-sky-400/60 p-4 sm:p-5 space-y-4 shadow-[0_20px_50px_rgba(0,0,0,0.85)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                    selectedCitizen.kind === 'soldier'
                      ? 'bg-rose-500/20 border-rose-400/60 text-rose-300'
                      : 'bg-sky-500/20 border-sky-400/60 text-sky-300'
                  }`}
                >
                  {selectedCitizen.kind === 'soldier' ? (
                    <Shield className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <Users className="w-5 h-5" aria-hidden="true" />
                  )}
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white">
                    {selectedCitizen.name}
                  </h3>
                  <p className="text-xs text-slate-300 tabular-nums">
                    {selectedCitizen.roleLabel} - سطح{' '}
                    {selectedCitizen.level.toLocaleString('fa-IR')} -{' '}
                    <span className="text-amber-300 font-semibold">
                      {selectedCitizen.status}
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="بستن"
                onClick={() => setSelectedCitizen(null)}
                className="relative z-50 w-10 h-10 min-h-9 min-w-9 inline-flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalFeedback && (
              <div className="px-3 py-2 rounded-xl bg-emerald-950/70 border border-emerald-500/50 text-emerald-200 text-xs font-semibold">
                {modalFeedback}
              </div>
            )}

            {(() => {
              const effectiveLvl = citizenLevels?.[selectedCitizen.id] ?? selectedCitizen.level ?? 1;
              const upgCost = computeCitizenUpgradeCost(effectiveLvl, selectedCitizen.kind);
              const lifeInfo = resolveRaceDailyLifeProfile(
                resolveRaceVisualProfile(race || planetRaceId || 'human').archetype,
                12,
                false,
                false,
              );
              const canAffordCitizen =
                !upgCost.isMaxLevel && gold >= upgCost.gold && energy >= upgCost.energy;
              return (
                <div className="space-y-3">
                  <div className="rounded-xl bg-slate-900/80 border border-sky-400/25 p-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between text-sky-200 font-bold">
                      <span>سبک زندگی نژادی:</span>
                      <span className="text-amber-200">{lifeInfo.raceLifestyleTitleFa}</span>
                    </div>
                    <div className="flex items-center justify-between text-slate-300">
                      <span>زندگی روزمره فعلی:</span>
                      <span className="text-emerald-300 font-semibold">{lifeInfo.currentRoutineFa}</span>
                    </div>
                    <div className="flex items-center justify-between text-slate-300">
                      <span>رتبه فعلی:</span>
                      <span className="text-amber-300 font-bold">
                        {upgCost.rankTitleFa} (سطح {effectiveLvl.toLocaleString('fa-IR')} از ۱۰)
                      </span>
                    </div>
                  </div>

                  {onUpgradeCitizen && (
                    <button
                      type="button"
                      disabled={upgCost.isMaxLevel || !canAffordCitizen}
                      onClick={() => {
                        const res = onUpgradeCitizen(
                          selectedCitizen.id,
                          selectedCitizen.name,
                          selectedCitizen.kind,
                          effectiveLvl,
                        );
                        if (res.ok) {
                          const nextL = res.newLevel ?? effectiveLvl + 1;
                          setSelectedCitizen((prev) => (prev ? { ...prev, level: nextL } : prev));
                          setModalFeedback(res.message || `ارتقا به سطح ${nextL} با موفقیت انجام شد!`);
                        } else if (res.error) {
                          setModalFeedback(res.error);
                        }
                      }}
                      className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition cursor-pointer ${
                        upgCost.isMaxLevel
                          ? 'bg-emerald-900/40 border border-emerald-500/40 text-emerald-300 cursor-default'
                          : canAffordCitizen
                            ? 'bg-gradient-to-l from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 shadow-lg'
                            : 'bg-slate-800/80 border border-slate-700 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <ArrowUpCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      {upgCost.isMaxLevel ? (
                        <span>حداکثر سطح فردی تکمیل شد</span>
                      ) : (
                        <span>
                          ارتقا به سطح {upgCost.nextLevel.toLocaleString('fa-IR')} ({upgCost.gold.toLocaleString('fa-IR')} طلا · {upgCost.energy.toLocaleString('fa-IR')} انرژی)
                        </span>
                      )}
                    </button>
                  )}

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleCommandMoveCitizen}
                      className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-extrabold text-sm transition-colors cursor-pointer"
                    >
                      <Footprints className="w-4 h-4" aria-hidden="true" />
                      <span>حرکت دادن</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedCitizen(null)}
                      className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm transition-colors cursor-pointer"
                    >
                      بستن
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* منوی ساخت‌وساز یکپارچه دهکده (۵ بنای پایه + ۱۱ کارگاه اصناف) */}
      {selectedPlot && (() => {
        const effectiveMainHouse = sanitizeMainHouseLevel(
          townHallLevel ?? houseUpgradeLevel ?? playerLevel ?? 1,
        );
        const builtWorkplacesList = builtProfessionWorkplaces ?? EMPTY_STRING_LIST;
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="منوی ساخت‌وساز دهکده"
            dir="rtl"
            className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-4 overflow-y-auto overflow-x-hidden overscroll-contain"
            onClick={() => {
              setHighlightedBuildKind(null);
              setSelectedPlot(null);
            }}
          >
            <div
              className="w-full max-w-lg max-h-[88dvh] overflow-y-auto overflow-x-hidden overscroll-contain rounded-2xl bg-[#110924] border-2 border-sky-400/65 p-4 sm:p-5 space-y-3.5 shadow-[0_20px_50px_rgba(0,0,0,0.9)] my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-400/60 text-sky-300 flex items-center justify-center shrink-0">
                    <Hammer className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-extrabold text-white truncate">
                      {buildModalTab === 'workplaces'
                        ? 'ساخت کارگاه‌های اصناف'
                        : `ساخت‌وساز در ${selectedPlot.label}`}
                    </h3>
                    <p className="text-[11px] sm:text-xs text-slate-300 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                      <span>🪙 {gold.toLocaleString('fa-IR')}</span>
                      <span className="text-sky-200 font-bold" title="انرژی ذخیره سیاره (مجزا از انرژی نبرد)">
                        🔋 انرژی ذخیره: {energy.toLocaleString('fa-IR')}
                      </span>
                      <span>💎 {diamonds.toLocaleString('fa-IR')}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="بستن"
                  onClick={() => {
                    setHighlightedBuildKind(null);
                    setSelectedPlot(null);
                  }}
                  className="relative z-50 min-w-[44px] min-h-[44px] w-11 h-11 inline-flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {buildError && (
                <div
                  role="alert"
                  className="px-3 py-2 rounded-xl bg-rose-950/75 border border-rose-500/60 text-rose-200 text-xs font-bold"
                >
                  {buildError}
                </div>
              )}

              <div
                role="tablist"
                aria-label="بخش‌های ساخت‌وساز"
                className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#0a0616] border border-white/10"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={buildModalTab === 'plots'}
                  onClick={() => {
                    setBuildModalTab('plots');
                    setBuildError(null);
                  }}
                  className={`min-h-[44px] rounded-lg px-2 py-2 text-xs font-extrabold transition-colors cursor-pointer ${
                    buildModalTab === 'plots'
                      ? 'bg-sky-500/25 border border-sky-400/60 text-sky-100'
                      : 'text-slate-300 hover:bg-white/5 border border-transparent'
                  }`}
                >
                  بناهای پایه ({toPersianDigits(BUILD_CATALOG.length)})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={buildModalTab === 'workplaces'}
                  onClick={() => {
                    setBuildModalTab('workplaces');
                    setBuildError(null);
                  }}
                  className={`min-h-[44px] rounded-lg px-2 py-2 text-xs font-extrabold transition-colors cursor-pointer ${
                    buildModalTab === 'workplaces'
                      ? 'bg-amber-500/25 border border-amber-400/60 text-amber-100'
                      : 'text-slate-300 hover:bg-white/5 border border-transparent'
                  }`}
                >
                  کارگاه‌های اصناف ({toPersianDigits(BUILDABLE_PROFESSION_WORKPLACE_KEYS.length)})
                </button>
              </div>

              {buildModalTab === 'workplaces' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {BUILDABLE_PROFESSION_WORKPLACE_KEYS.map((wpKey) => {
                    const entry = PROFESSION_UNLOCK_REGISTRY.find((r) => r.buildingKey === wpKey);
                    if (!entry) return null;
                    const cost = getProfessionWorkplaceBuildCost(wpKey);
                    const reqLevel = getRequiredMainHouseLevelForBuilding(wpKey);
                    const isBuilt = builtWorkplacesList.includes(wpKey);
                    const isUnlocked = isBuilt || effectiveMainHouse >= reqLevel;
                    const lockLabelFa = isUnlocked
                      ? null
                      : `بازگشایی در سطح ${toPersianDigits(reqLevel)} خانه اصلی`;
                    const canAfford =
                      isUnlocked &&
                      !isBuilt &&
                      gold >= cost.gold &&
                      energy >= cost.energy;

                    return (
                      <div
                        key={`wp_${wpKey}`}
                        className={`w-full rounded-xl border-2 p-3 flex flex-col justify-between gap-2.5 ${
                          isBuilt
                            ? 'bg-emerald-950/35 border-emerald-500/50'
                            : !isUnlocked
                              ? 'bg-[#0b0816] border-slate-700/70 opacity-75'
                              : 'bg-[#181030] border-slate-700'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-sm font-extrabold text-white leading-snug">
                              {stripEnglishParenthesesFa(entry.buildingTitleFa)}
                            </span>
                            {isBuilt ? (
                              <span className="shrink-0 rounded-md bg-emerald-500/20 border border-emerald-400/50 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-200">
                                ساخته‌شده ✓
                              </span>
                            ) : !isUnlocked ? (
                              <Lock className="w-4 h-4 shrink-0 text-slate-400 mt-0.5" aria-hidden="true" />
                            ) : null}
                          </div>
                          <p className="text-[11px] font-bold text-amber-200/90">
                            شغل: {stripEnglishParenthesesFa(entry.titleFa)}
                          </p>
                          <p className="text-[11px] text-slate-300 leading-snug">
                            {!isUnlocked ? lockLabelFa : stripEnglishParenthesesFa(cost.descriptionFa)}
                          </p>
                        </div>

                        {!isBuilt ? (
                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-black tabular-nums">
                              <span className={gold >= cost.gold ? 'text-amber-300' : 'text-rose-400'}>
                                🪙 {cost.gold.toLocaleString('fa-IR')}
                              </span>
                              <span
                                title="هزینه از انرژی ذخیره سیاره"
                                className={energy >= cost.energy ? 'text-sky-300' : 'text-rose-400'}
                              >
                                🔋 {cost.energy.toLocaleString('fa-IR')}
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled={!isUnlocked || !onBuildProfessionWorkplace}
                              onClick={() => {
                                if (!isUnlocked) {
                                  const msg = lockLabelFa ?? 'ابتدا خانه اصلی را ارتقا دهید.';
                                  setBuildError(msg);
                                  onPlacementFeedback?.({
                                    messageFa: msg,
                                    tone: 'warning',
                                    haptic: 'warning',
                                  });
                                  return;
                                }
                                if (!onBuildProfessionWorkplace) return;
                                const res = onBuildProfessionWorkplace(wpKey);
                                if (!res.ok) {
                                  const rejectionMsg =
                                    res.error ?? 'منابع کافی برای ساخت این کارگاه ندارید.';
                                  setBuildError(rejectionMsg);
                                  onPlacementFeedback?.({
                                    messageFa: rejectionMsg,
                                    tone: 'warning',
                                    haptic: 'warning',
                                  });
                                  return;
                                }
                                setBuildError(null);
                                onPlacementFeedback?.({
                                  messageFa: `${stripEnglishParenthesesFa(entry.buildingTitleFa)} ساخته شد!`,
                                  tone: 'success',
                                  haptic: 'confirm',
                                });
                              }}
                              className={`min-h-[44px] min-w-[88px] rounded-xl px-3 py-2 text-xs font-extrabold transition-colors ${
                                !isUnlocked
                                  ? 'bg-slate-800/90 text-slate-400 border border-slate-600/60 cursor-not-allowed'
                                  : canAfford
                                    ? 'bg-emerald-500/25 hover:bg-emerald-500/35 text-emerald-100 border border-emerald-400/60 cursor-pointer active:scale-[0.98]'
                                    : 'bg-rose-950/60 text-rose-200 border border-rose-500/50 cursor-pointer'
                              }`}
                            >
                              {!isUnlocked ? 'قفل‌شده' : 'ساخت بنا'}
                            </button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {BUILD_CATALOG.map((item) => {
                    const alreadyBuiltCount = builtPlots.filter((p) => p.kind === item.kind).length;
                    const isUnlocked = isBuildingUnlockedAtMainHouseLevel(
                      item.kind,
                      effectiveMainHouse,
                      alreadyBuiltCount,
                    );
                    const lockBadgeFa = isUnlocked
                      ? null
                      : getBuildingLockBadgeFa(item.kind, effectiveMainHouse, alreadyBuiltCount);
                    const canAfford =
                      isUnlocked &&
                      gold >= item.goldCost &&
                      energy >= item.energyCost &&
                      diamonds >= item.diamondCost;
                    const isRecommendedFocus = isUnlocked && highlightedBuildKind === item.kind;
                    const cleanTitle = stripEnglishParenthesesFa(item.title);
                    const cleanEffect = stripEnglishParenthesesFa(item.effectText);
                    const cleanBenefit = stripEnglishParenthesesFa(item.tooltipBenefit);
                    const cleanDetail = stripEnglishParenthesesFa(item.tooltipDetail);

                    const IconComp =
                      item.kind === 'house'
                        ? Home
                        : item.kind === 'barracks'
                          ? Shield
                          : item.kind === 'lab'
                            ? FlaskConical
                            : item.kind === 'water_mill'
                              ? Droplets
                              : Sprout;

                    const accentClass = !isUnlocked
                      ? 'border-slate-600/60 bg-slate-800/60 text-slate-400'
                      : item.kind === 'house'
                        ? 'border-amber-400/50 bg-amber-500/10 text-amber-300'
                        : item.kind === 'barracks'
                          ? 'border-rose-400/50 bg-rose-500/10 text-rose-300'
                          : item.kind === 'lab'
                            ? 'border-cyan-400/50 bg-cyan-500/10 text-cyan-300'
                            : item.kind === 'water_mill'
                              ? 'border-sky-400/60 bg-cyan-500/15 text-cyan-300'
                              : 'border-emerald-400/50 bg-emerald-500/10 text-emerald-300';

                    const costParts: string[] = [];
                    if (item.goldCost > 0) costParts.push(`🪙 ${item.goldCost.toLocaleString('fa-IR')} طلا`);
                    if (item.energyCost > 0) costParts.push(`🔋 ${item.energyCost.toLocaleString('fa-IR')} انرژی ذخیره`);
                    if (item.diamondCost > 0) costParts.push(`💎 ${item.diamondCost.toLocaleString('fa-IR')} الماس`);

                    return (
                      <ContextTooltip
                        key={item.kind}
                        title={cleanTitle}
                        badgeText={lockBadgeFa ?? (canAfford ? 'قابل ساخت' : 'منابع ناکافی')}
                        costText={costParts.join(' + ')}
                        benefitText={cleanBenefit}
                        detailText={lockBadgeFa ?? cleanDetail}
                        placement="top"
                        wrapperClassName="w-full flex"
                      >
                        <button
                          type="button"
                          disabled={!isUnlocked}
                          onClick={() => handleConstructOnPlot(item.kind)}
                          className={`w-full text-right rounded-xl border-2 p-3 transition-all flex flex-col justify-between gap-2.5 ${
                            !isUnlocked
                              ? 'bg-[#0b0816] border-slate-700/70 opacity-65 cursor-not-allowed'
                              : isRecommendedFocus
                                ? canAfford
                                  ? 'bg-[#102038] border-cyan-400 ring-2 ring-cyan-400/45 shadow-[0_0_24px_rgba(34,211,238,0.22)] cursor-pointer active:scale-[0.98]'
                                  : 'bg-[#0e1629] border-cyan-500/60 opacity-90 cursor-pointer active:scale-[0.98]'
                                : canAfford
                                  ? 'bg-[#181030] border-slate-700 hover:border-amber-400/80 cursor-pointer active:scale-[0.98]'
                                  : 'bg-[#0e091b] border-slate-800/80 opacity-80 cursor-pointer active:scale-[0.98]'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <div
                              className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${accentClass}`}
                            >
                              {isUnlocked ? (
                                <IconComp className="w-4 h-4" aria-hidden="true" />
                              ) : (
                                <Lock className="w-4 h-4" aria-hidden="true" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1.5">
                                <div className="text-sm font-extrabold text-white truncate">
                                  {cleanTitle}
                                </div>
                                {isUnlocked &&
                                  typeof item.waterSupplyBonusPerTick === 'number' &&
                                  item.waterSupplyBonusPerTick > 0 && (
                                    <span className="shrink-0 px-1.5 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 text-[10px] font-extrabold tabular-nums">
                                      💧 {formatWaterMillSupplyBonusFa(item.waterSupplyBonusPerTick)}
                                    </span>
                                  )}
                              </div>
                              <div className="text-[11px] text-slate-300 leading-snug mt-0.5">
                                {lockBadgeFa ?? cleanEffect}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-white/10 text-[11px] font-black tabular-nums">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {item.goldCost > 0 && (
                                <span className={gold >= item.goldCost ? 'text-amber-300' : 'text-rose-400'}>
                                  🪙 {item.goldCost.toLocaleString('fa-IR')}
                                </span>
                              )}
                              {item.energyCost > 0 && (
                                <span
                                  title="هزینه از انرژی ذخیره سیاره"
                                  className={energy >= item.energyCost ? 'text-sky-300' : 'text-rose-400'}
                                >
                                  🔋 {item.energyCost.toLocaleString('fa-IR')}
                                </span>
                              )}
                              {item.diamondCost > 0 && (
                                <span className={diamonds >= item.diamondCost ? 'text-cyan-300' : 'text-rose-400'}>
                                  💎 {item.diamondCost.toLocaleString('fa-IR')}
                                </span>
                              )}
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-md ${
                                !isUnlocked
                                  ? 'bg-slate-800/90 text-slate-300 border border-slate-600/60'
                                  : canAfford
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                                    : 'bg-rose-950/70 text-rose-300 border border-rose-500/40'
                              }`}
                            >
                              {!isUnlocked
                                ? 'قفل‌شده'
                                : canAfford
                                  ? 'ساختن'
                                  : 'منابع ناکافی'}
                            </span>
                          </div>
                        </button>
                      </ContextTooltip>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* مودال سربازخانه (Barracks) */}
      {selectedBuilding?.kind === 'barracks' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="سربازخانه دهکده"
          dir="rtl"
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain"
          onClick={() => setSelectedBuilding(null)}
        >
          <div
            className="w-full max-w-lg max-h-[88dvh] overflow-y-auto overscroll-contain rounded-2xl bg-[#160b24] border-2 border-rose-500/65 p-5 space-y-4 shadow-[0_20px_50px_rgba(0,0,0,0.85)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-400/60 text-rose-300 flex items-center justify-center">
                  <Shield className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white">
                    سربازخانه دهکده و نیروهای بومی
                  </h3>
                  <p className="text-xs text-rose-200/80">
                    آموزش نگهبانان سیاره و استخدام سربازان و قهرمانان نژادهای جذب‌شده
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="بستن"
                onClick={() => setSelectedBuilding(null)}
                className="relative z-50 w-10 h-10 min-h-9 min-w-9 inline-flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {onInspectCityBuilding && (
              <button
                type="button"
                onClick={() => {
                  setSelectedBuilding(null);
                  onInspectCityBuilding('barracks');
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-l from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <ArrowUpCircle className="w-4 h-4" />
                <span>ارتقای ۵-سطحی سربازخانه</span>
              </button>
            )}
            <div className="rounded-xl bg-[#0c0617] border border-rose-500/35 p-3.5 space-y-2 text-xs">
              {!hasBuiltBarracks ? (
                <p className="text-amber-300 font-bold leading-relaxed">
                  برای فعال‌سازی آموزش سرباز، ابتدا روی یکی از زمین‌های نورانی خالی کلیک کرده و یک «سربازخانه» بسازید.
                </p>
              ) : (
                <p className="text-amber-200 font-bold">
                  برای ساخت سرباز نگهبان نیاز به {BARRACKS_SOLDIER_ENERGY_COST.toLocaleString('fa-IR')} انرژی دارید.
                </p>
              )}
              <div className="grid grid-cols-3 gap-2 pt-1 text-center tabular-nums">
                <div className="rounded-lg bg-white/5 border border-white/10 px-2 py-1.5">
                  <div className="text-[10px] text-slate-400">{seedSkin.variables.energy.name}</div>
                  <div className="font-extrabold text-sky-300 mt-0.5">{energy.toLocaleString('fa-IR')} ⚡</div>
                </div>
                <div className="rounded-lg bg-white/5 border border-white/10 px-2 py-1.5">
                  <div className="text-[10px] text-slate-400">طلا</div>
                  <div className="font-extrabold text-amber-300 mt-0.5">{gold.toLocaleString('fa-IR')} 🪙</div>
                </div>
                <div className="rounded-lg bg-white/5 border border-white/10 px-2 py-1.5">
                  <div className="text-[10px] text-slate-400">سربازان دهکده</div>
                  <div className="font-extrabold text-emerald-300 mt-0.5">
                    {villageSoldiers.toLocaleString('fa-IR')} / ۵۰
                  </div>
                </div>
              </div>
            </div>

            {modalFeedback && (
              <div className="px-3 py-2 rounded-xl bg-emerald-950/70 border border-emerald-500/50 text-emerald-200 text-xs font-semibold">
                {modalFeedback}
              </div>
            )}

            <div className="space-y-2">
              <div className="text-[11px] font-bold text-slate-300 tabular-nums">
                هزینه هر سرباز جدید: {BARRACKS_SOLDIER_GOLD_COST.toLocaleString('fa-IR')} طلا +{' '}
                {BARRACKS_SOLDIER_ENERGY_COST.toLocaleString('fa-IR')} انرژی ذخیره
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { req: 1 as const, label: '+۱ سرباز' },
                    { req: 5 as const, label: '+۵ سرباز' },
                    { req: 'fill' as const, label: 'پر کردن ظرفیت' },
                  ] as const
                ).map(({ req, label }) => {
                  const quote = computeBarracksTrainQuote({
                    requestedCount: req,
                    currentSoldiers: villageSoldiers,
                    availableEnergy: energy,
                    availableGold: gold,
                    energyCostPerSoldier: BARRACKS_SOLDIER_ENERGY_COST,
                    goldCostPerSoldier: BARRACKS_SOLDIER_GOLD_COST,
                  });
                  const canRun = hasBuiltBarracks && quote.ok && Boolean(onTrainSoldiersBatch || (req === 1 && onTrainSoldier));
                  return (
                    <button
                      key={`barracks_train_${String(req)}`}
                      type="button"
                      disabled={!canRun}
                      onClick={() => handleTrainSoldiersBatchClick(req)}
                      className={`min-h-[44px] flex flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-[11px] font-black transition-colors tabular-nums ${
                        canRun
                          ? 'bg-rose-500 hover:bg-rose-400 border-rose-300/60 text-white cursor-pointer'
                          : 'bg-slate-800 border-white/10 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <span>{req === 'fill' && quote.ok ? `پر کردن (+${quote.countToTrain.toLocaleString('fa-IR')})` : label}</span>
                      <span className="text-[9px] font-bold opacity-90">
                        {quote.totalGoldCost.toLocaleString('fa-IR')}🪙 · {quote.totalEnergyCost.toLocaleString('fa-IR')}⚡
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* لیست نژادهای بومی بازشده برای استخدام سرباز و قهرمان */}
            <div className="border-t border-rose-500/25 pt-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold text-amber-200">
                  ⚔️ نیروهای نژادهای بومی جذب‌شده
                </h4>
                <span className="text-[10px] text-slate-400">
                  حضور مستقیم در نبردهای آینده
                </span>
              </div>

              <div className="space-y-2">
                {ecosystemCities.map((city) => {
                  const relation = nativeCityStatuses[city.id];
                  const isUnlocked = relation === 'allied' || relation === 'conquered';
                  const unitSpec = getNativeRaceUnitSpec(city);
                  const heroCost = getNativeHeroRecruitCost(city);
                  const recruitedSoldiers = nativeRaceSoldiers[city.id] ?? 0;
                  const canTrainRaceSoldier =
                    isUnlocked &&
                    hasBuiltBarracks &&
                    Boolean(onTrainNativeSoldier) &&
                    gold >= unitSpec.goldCost &&
                    energy >= unitSpec.energyCost &&
                    recruitedSoldiers < 50;
                  const canRecruitRaceHero =
                    isUnlocked &&
                    Boolean(onRecruitNativeHero) &&
                    gold >= heroCost.goldCost &&
                    wisdom >= heroCost.wisdomCost;

                  return (
                    <div
                      key={city.id}
                      className={`rounded-xl border p-3 space-y-2 ${
                        isUnlocked
                          ? 'bg-[#0e1529] border-amber-400/45'
                          : 'bg-[#0c0617]/75 border-slate-700/60 opacity-75'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm shrink-0" aria-hidden="true">
                            {city.icon}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-white truncate">
                              {unitSpec.unitTitle}
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {city.name} · +{unitSpec.powerBonus.toLocaleString('fa-IR')} قدرت
                            </div>
                          </div>
                        </div>

                        {isUnlocked ? (
                          <span className="text-[10px] font-extrabold text-emerald-300 bg-emerald-950/80 border border-emerald-500/40 px-2 py-0.5 rounded-md shrink-0 tabular-nums">
                            استخدام‌شده: {recruitedSoldiers.toLocaleString('fa-IR')}
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-slate-400 bg-slate-900 border border-slate-700 px-2 py-0.5 rounded-md shrink-0">
                            قفل 🔒 (فتح یا تفاهمنامه)
                          </span>
                        )}
                      </div>

                      {isUnlocked && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            disabled={!canTrainRaceSoldier}
                            onClick={() => {
                              if (!onTrainNativeSoldier) return;
                              const res = onTrainNativeSoldier(city);
                              setModalFeedback(
                                res.ok
                                  ? `${unitSpec.unitTitle} به سپاه شما پیوست (+${unitSpec.powerBonus.toLocaleString('fa-IR')} قدرت)!`
                                  : res.error || 'منابع کافی برای استخدام سرباز نیست.',
                              );
                            }}
                            className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold border transition-colors tabular-nums ${
                              canTrainRaceSoldier
                                ? 'bg-amber-400 hover:bg-amber-300 text-[#05030a] border-[#05030a] cursor-pointer'
                                : 'bg-slate-800 text-slate-400 border-slate-700 cursor-not-allowed'
                            }`}
                          >
                            سرباز ({unitSpec.goldCost.toLocaleString('fa-IR')}🪙 + {unitSpec.energyCost.toLocaleString('fa-IR')}⚡)
                          </button>

                          <button
                            type="button"
                            disabled={!canRecruitRaceHero}
                            onClick={() => {
                              if (!onRecruitNativeHero) return;
                              const res = onRecruitNativeHero(city);
                              setModalFeedback(
                                res.ok
                                  ? `قهرمان جدید از نژاد ${city.raceName} در فهرست قهرمانان استخدام شد!`
                                  : res.error || 'منابع کافی برای استخدام قهرمان نیست.',
                              );
                            }}
                            className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold border transition-colors tabular-nums ${
                              canRecruitRaceHero
                                ? 'bg-cyan-400 hover:bg-cyan-300 text-[#05030a] border-[#05030a] cursor-pointer'
                                : 'bg-slate-800 text-slate-400 border-slate-700 cursor-not-allowed'
                            }`}
                          >
                            قهرمان ({heroCost.goldCost.toLocaleString('fa-IR')}🪙 + {heroCost.wisdomCost.toLocaleString('fa-IR')}📚)
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {onEnterBuildingInterior && (
              <button
                type="button"
                onClick={() => {
                  const bId = selectedBuilding?.id ?? 'city_barracks';
                  setSelectedBuilding(null);
                  onEnterBuildingInterior({
                    workshopId: bId,
                    buildingKind: 'barracks',
                    workshopLevel: Math.max(1, townHallLevel ?? 1),
                    titleFa: 'سربازخانه و میدان تمرین سپاه',
                  });
                }}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-rose-400/60 bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 font-extrabold text-sm px-4 py-2.5 transition-colors cursor-pointer"
              >
                <span>🚪 ورود به داخل بنا (سه‌بعدی)</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* مودال آزمایشگاه (Lab) */}
      {selectedBuilding?.kind === 'lab' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="آزمایشگاه دهکده"
          dir="rtl"
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain"
          onClick={() => setSelectedBuilding(null)}
        >
          <div
            className="w-full max-w-sm max-h-[88dvh] my-auto overflow-y-auto overscroll-contain rounded-2xl bg-[#0e1529] border-2 border-cyan-400/65 p-4 sm:p-5 space-y-4 shadow-[0_20px_50px_rgba(0,0,0,0.85)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-400/60 text-cyan-300 flex items-center justify-center shrink-0">
                  <FlaskConical className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-white truncate">
                    آزمایشگاه پژوهشی
                  </h3>
                  <p className="text-xs text-cyan-200/85 truncate">
                    شتاب‌دهنده تولید {seedSkin.variables.wisdom.name}
                  </p>
                </div>
              </div>
              {onInspectCityBuilding && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedBuilding(null);
                    onInspectCityBuilding('hub_laboratory');
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs shrink-0 cursor-pointer"
                >
                  ارتقا ۵-سطحی
                </button>
              )}
              <button
                type="button"
                aria-label="بستن"
                onClick={() => setSelectedBuilding(null)}
                className="relative z-50 w-10 h-10 min-h-9 min-w-9 inline-flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#080d1a] border border-cyan-500/35 p-3.5 space-y-2 text-xs tabular-nums">
              <div className="flex items-center justify-between text-slate-300">
                <span>تعداد آزمایشگاه‌های فعال:</span>
                <span className="font-extrabold text-cyan-300">
                  {builtLabsCount.toLocaleString('fa-IR')}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>ضریب سرعت تولید دانش:</span>
                <span className="font-extrabold text-emerald-300">
                  ×{(1 + builtLabsCount).toLocaleString('fa-IR')}
                </span>
              </div>
            </div>

            {onEnterBuildingInterior && (
              <button
                type="button"
                onClick={() => {
                  const bId = selectedBuilding?.id ?? 'city_lab';
                  setSelectedBuilding(null);
                  onEnterBuildingInterior({
                    workshopId: bId,
                    buildingKind: 'lab',
                    workshopLevel: Math.max(1, townHallLevel ?? 1),
                    titleFa: 'آزمایشگاه کیمیاگری و پژوهش',
                  });
                }}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-400/60 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-100 font-extrabold text-sm px-4 py-2.5 transition-colors cursor-pointer"
              >
                <span>🚪 ورود به داخل بنا (سه‌بعدی)</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* مودال مزرعه غذا و انرژی (Farm) */}
      {selectedBuilding?.kind === 'farm' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="مزرعه غذا و انرژی دهکده"
          dir="rtl"
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain"
          onClick={() => setSelectedBuilding(null)}
        >
          <div
            className="w-full max-w-sm max-h-[88dvh] my-auto overflow-y-auto overscroll-contain rounded-2xl bg-[#0d1c16] border-2 border-emerald-400/65 p-4 sm:p-5 space-y-4 shadow-[0_20px_50px_rgba(0,0,0,0.85)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/60 text-emerald-300 flex items-center justify-center shrink-0">
                  <Sprout className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-white truncate">
                    مزرعه غذا و انرژی
                  </h3>
                  <p className="text-xs text-emerald-200/85 truncate">
                    تولید غذا برای رفع قحطی و {seedSkin.variables.energy.name}
                  </p>
                </div>
              </div>
              {onInspectCityBuilding && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedBuilding(null);
                    onInspectCityBuilding('hub_farm');
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs shrink-0 cursor-pointer"
                >
                  ارتقا ۵-سطحی
                </button>
              )}
              <button
                type="button"
                aria-label="بستن"
                onClick={() => setSelectedBuilding(null)}
                className="relative z-50 w-10 h-10 min-h-9 min-w-9 inline-flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#07110d] border border-emerald-500/35 p-3.5 space-y-2 text-xs tabular-nums">
              <div className="flex items-center justify-between text-slate-300">
                <span>تعداد مزارع فعال:</span>
                <span className="font-extrabold text-emerald-300">
                  {builtFarmsCount.toLocaleString('fa-IR')}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>تولید خودکار مزارع:</span>
                <span className="font-extrabold text-amber-300">
                  +{(builtFarmsCount * 4).toLocaleString('fa-IR')} در سال
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-300 border-t border-emerald-500/20 pt-2">
                <span>🐄 دامداری روستا ({livestockBonus.cowCount.toLocaleString('fa-IR')} گاو اهلی + هم‌افزایی مزارع):</span>
                <span className="font-extrabold text-emerald-300">
                  +{livestockBonus.totalEnergyBonus.toLocaleString('fa-IR')} ⚡/سال
                </span>
              </div>
            </div>

            {onEnterBuildingInterior && (
              <button
                type="button"
                onClick={() => {
                  const bId = selectedBuilding?.id ?? 'city_farm';
                  setSelectedBuilding(null);
                  onEnterBuildingInterior({
                    workshopId: bId,
                    buildingKind: 'farm',
                    workshopLevel: Math.max(1, townHallLevel ?? 1),
                    titleFa: 'مزرعه گندم و انبارک برداشت',
                  });
                }}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-400/60 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-100 font-extrabold text-sm px-4 py-2.5 transition-colors cursor-pointer"
              >
                <span>🚪 ورود به داخل بنا (سه‌بعدی)</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* مودال آسیاب آب (Water Mill) */}
      {selectedBuilding?.kind === 'water_mill' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="آسیاب آب دهکده"
          dir="rtl"
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain"
          onClick={() => setSelectedBuilding(null)}
        >
          <div
            className="w-full max-w-sm max-h-[88dvh] my-auto overflow-y-auto overscroll-contain rounded-2xl bg-[#091926] border-2 border-cyan-400/65 p-4 sm:p-5 space-y-4 shadow-[0_20px_50px_rgba(0,0,0,0.85)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-400/60 text-cyan-300 flex items-center justify-center shrink-0">
                  <Droplets className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-white truncate">
                    {WATER_MILL_BUILDING_DEFINITION.nameFa}
                  </h3>
                  <p className="text-xs text-cyan-200/85 truncate">
                    تأمین آب پایدار شهر و رفع بحران کم‌آبی
                  </p>
                </div>
              </div>
              {onInspectCityBuilding && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedBuilding(null);
                    onInspectCityBuilding('hub_watermill');
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs shrink-0 cursor-pointer"
                >
                  ارتقا ۵-سطحی
                </button>
              )}
              <button
                type="button"
                aria-label="بستن"
                onClick={() => setSelectedBuilding(null)}
                className="relative z-50 w-10 h-10 min-h-9 min-w-9 inline-flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#06111b] border border-cyan-500/35 p-3.5 space-y-2 text-xs tabular-nums">
              <div className="flex items-center justify-between text-slate-300">
                <span>تعداد آسیاب‌های آب فعال:</span>
                <span className="font-extrabold text-cyan-300">
                  {builtWaterMillsCount.toLocaleString('fa-IR')}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>تولید آب آسیاب‌ها:</span>
                <span className="font-extrabold text-emerald-300">
                  +{liveWaterMillOutput.toLocaleString('fa-IR')} آب/سال
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-300 border-t border-cyan-500/20 pt-2">
                <span>تراز آب شهر (عرضه / نیاز):</span>
                <span
                  className={`font-extrabold ${
                    liveCityWaterBalance.isCrisis ? 'text-rose-300' : 'text-cyan-300'
                  }`}
                >
                  {liveCityWaterBalance.supply.toLocaleString('fa-IR')} /{' '}
                  {liveCityWaterBalance.demand.toLocaleString('fa-IR')}
                </span>
              </div>
            </div>

            {onEnterBuildingInterior && (
              <button
                type="button"
                onClick={() => {
                  const bId = selectedBuilding?.id ?? 'city_water_mill';
                  setSelectedBuilding(null);
                  onEnterBuildingInterior({
                    workshopId: bId,
                    buildingKind: 'farm',
                    workshopLevel: Math.max(1, townHallLevel ?? 1),
                    titleFa: 'مزرعه و آسیاب آب',
                  });
                }}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-400/60 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-100 font-extrabold text-sm px-4 py-2.5 transition-colors cursor-pointer"
              >
                <span>🚪 ورود به داخل بنا (سه‌بعدی)</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* مودال خانه مسکونی و ارتقای جمعیت (House) */}
      {selectedBuilding?.kind === 'house' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="خانه مسکونی دهکده"
          dir="rtl"
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 sm:p-4 overflow-y-auto overscroll-contain"
          onClick={() => setSelectedBuilding(null)}
        >
          <div
            className="w-full max-w-sm max-h-[88dvh] my-auto overflow-y-auto overscroll-contain rounded-2xl bg-[#110924] border-2 border-amber-400/60 p-4 sm:p-5 space-y-4 shadow-[0_20px_50px_rgba(0,0,0,0.85)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/60 text-amber-300 flex items-center justify-center shrink-0">
                  <Home className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-white truncate">
                    خانه مسکونی دهکده · سطح {houseUpgradeState.safeLevel.toLocaleString('fa-IR')} از{' '}
                    {RESIDENTIAL_HOUSE_MAX_LEVEL.toLocaleString('fa-IR')}
                  </h3>
                  <p className="text-xs text-slate-300">
                    مدیریت اسکان و رشد جمعیت سیاره
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="بستن"
                onClick={() => setSelectedBuilding(null)}
                className="relative z-50 w-10 h-10 min-h-9 min-w-9 inline-flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#0c0617] border border-amber-500/35 p-3.5 space-y-2 text-xs tabular-nums">
              <div className="flex items-center justify-between text-slate-300">
                <span>{seedSkin.variables.population.name} فعلی / ظرفیت:</span>
                <span className="font-extrabold text-white">
                  {population.toLocaleString('fa-IR')} / {populationCap.toLocaleString('fa-IR')}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>نرخ رشد پایه جمعیت:</span>
                <span className="font-extrabold text-emerald-300">
                  +{populationRate.toLocaleString('fa-IR')} در هر سال
                </span>
              </div>
              {houseUpgradeState.isMaxLevel ? (
                <div className="flex items-center justify-between text-emerald-300">
                  <span>وضعیت ارتقای مسکن:</span>
                  <span className="font-extrabold">{houseUpgradeState.buttonLabelFa}</span>
                </div>
              ) : (
                <div className="flex items-center justify-between text-slate-300">
                  <span>هزینه ارتقای مسکن:</span>
                  <span
                    className={`font-extrabold ${
                      energy >= houseUpgradeCost ? 'text-amber-300' : 'text-rose-300'
                    }`}
                  >
                    {houseUpgradeCost.toLocaleString('fa-IR')} {seedSkin.variables.energy.name}
                  </span>
                </div>
              )}
              <p className="pt-1 text-[11px] text-amber-200/85">
                {houseUpgradeState.isMaxLevel
                  ? 'مسکن دهکده به نهایت شکوفایی و ظرفیت ممکن رسیده است.'
                  : 'با ارتقا: +۳۰۰ سقف جمعیت، +۱ نرخ رشد و +۱۵ شهروند جدید اضافه می‌شود.'}
              </p>
            </div>

            {modalFeedback && (
              <div className="px-3 py-2 rounded-xl bg-emerald-950/70 border border-emerald-500/50 text-emerald-200 text-xs font-semibold">
                {modalFeedback}
              </div>
            )}

            <div className="flex items-center gap-2.5">
              <ContextTooltip
                title={
                  houseUpgradeState.isMaxLevel
                    ? `خانه مسکونی (${houseUpgradeState.buttonLabelFa})`
                    : `ارتقای مسکن دهکده (سطح ${houseUpgradeState.safeLevel.toLocaleString('fa-IR')})`
                }
                costText={
                  houseUpgradeState.isMaxLevel
                    ? houseUpgradeState.buttonLabelFa
                    : `⚡ ${houseUpgradeCost.toLocaleString('fa-IR')} ${seedSkin.variables.energy.name}`
                }
                benefitText={
                  houseUpgradeState.isMaxLevel
                    ? 'خانه مسکونی به حداکثر سطح رسیده است و دیگر نیازی به ارتقا ندارد.'
                    : 'سقف جمعیت را ۳۰۰ واحد افزایش می‌دهد، نرخ رشد سالانه را +۱ بیشتر می‌کند و ۱۵ شهروند جدید اضافه می‌کند.'
                }
                detailText={
                  houseUpgradeState.isMaxLevel
                    ? 'سطح ۵ از ۵ تکمیل شد'
                    : 'پاداش ارتقا: +۵۰ XP بازیکن'
                }
                placement="top"
                wrapperClassName="flex-1 flex"
              >
                <button
                  type="button"
                  disabled={
                    houseUpgradeState.isMaxLevel ||
                    !houseUpgradeState.canUpgrade ||
                    !onUpgradeHouse ||
                    energy < houseUpgradeCost
                  }
                  onClick={handleUpgradeHouseClick}
                  className={`min-h-[44px] w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-extrabold text-sm transition-colors ${
                    houseUpgradeState.isMaxLevel
                      ? 'bg-emerald-950/60 border border-emerald-500/50 text-emerald-300 cursor-not-allowed'
                      : energy >= houseUpgradeCost && houseUpgradeState.canUpgrade && onUpgradeHouse
                        ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                        : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  {!houseUpgradeState.isMaxLevel && (
                    <Users className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>
                    {houseUpgradeState.isMaxLevel
                      ? houseUpgradeState.buttonLabelFa
                      : `${houseUpgradeState.buttonLabelFa} (${houseUpgradeCost.toLocaleString('fa-IR')} انرژی)`}
                  </span>
                </button>
              </ContextTooltip>
            </div>

            {onEnterBuildingInterior && (
              <button
                type="button"
                onClick={() => {
                  const bId = selectedBuilding?.id ?? 'city_house';
                  setSelectedBuilding(null);
                  onEnterBuildingInterior({
                    workshopId: bId,
                    buildingKind: 'house',
                    workshopLevel: Math.max(1, houseUpgradeState.safeLevel),
                    titleFa: 'خانه مسکونی و کاشانه گرم',
                  });
                }}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/60 bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 font-extrabold text-sm px-4 py-2.5 transition-colors cursor-pointer"
              >
                <span>🚪 ورود به داخل بنا (سه‌بعدی)</span>
              </button>
            )}
          </div>
        </div>
      )}
      {/* پنجره تعامل، دیپلماسی و حمله به شهرهای بومی نقشه */}
      {selectedNativeCity && (
        <PlanetOverlayModalErrorBoundary>
          <Suspense fallback={null}>
        <CityInteractionModal
          city={selectedNativeCity}
          status={nativeCityStatuses[selectedNativeCity.id] ?? 'neutral'}
          playerGold={gold}
          playerWisdom={wisdom}
          playerArmyPower={armyPower}
          justSignedTreaty={justSignedTreatyCityId === selectedNativeCity.id}
          onSignTreaty={(city) => {
            if (!onSignCityTreaty) return false;
            const ok = onSignCityTreaty(city);
            if (ok) {
              setJustSignedTreatyCityId(city.id);
            }
            return ok;
          }}
          onAttackCity={(city) => {
            setSelectedNativeCity(null);
            setJustSignedTreatyCityId(null);
            const placement = nativeCityPlacements.find((c) => c.id === city.id);
            const targetX = placement ? placement.x : city.position.x * 24;
            const targetZ = placement ? placement.z : city.position.z * 21;
            spawnPlayerMarchColumn({
              targetX,
              targetZ,
              targetName: city.name,
              missionKind: 'city_assault',
              targetCityId: city.id,
              focusCamera: true,
            });
            setPendingBattleLaunch({
              label: city.name,
              kind: 'city',
              targetCity: city,
              launchAt: Date.now() + 3000,
            });
          }}
          onClose={() => {
            setSelectedNativeCity(null);
            setJustSignedTreatyCityId(null);
          }}
        />
          </Suspense>
        </PlanetOverlayModalErrorBoundary>
      )}

      {/* پنجره تعامل با هیولای مهاجم دانجن روی نقشه و اعزام ارتش */}
      {selectedRaidMonster && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 overflow-y-auto overscroll-contain"
          role="dialog"
          aria-modal="true"
          aria-label={`مقابله با ${selectedRaidMonster.monsterName}`}
          onClick={() => setSelectedRaidMonsterId(null)}
        >
          <div
            className="w-full max-w-sm max-h-[88dvh] my-auto overflow-y-auto overscroll-contain rounded-2xl border border-rose-500/60 bg-[#0d111e] text-slate-100 p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-rose-950/80 border border-rose-500/50 flex items-center justify-center shrink-0">
                  <Skull className="w-5 h-5 text-rose-300" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-black text-white truncate">
                    {selectedRaidMonster.monsterName}
                  </h3>
                  <p className="text-[11px] text-rose-300 truncate">
                    خارج‌شده از پورتال {selectedRaidMonster.dungeonName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRaidMonsterId(null)}
                aria-label="بستن پنجره هیولا"
                className="relative z-50 w-9 h-9 min-w-9 min-h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-xl bg-[#131b30] border border-slate-800 p-3 space-y-1.5 text-xs tabular-nums">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">سلامت هیولا</span>
                <span className="font-black text-rose-300">
                  {selectedRaidMonster.hp.toLocaleString('fa-IR')} /{' '}
                  {selectedRaidMonster.maxHp.toLocaleString('fa-IR')}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">هدف حمله فعلی</span>
                <span className="font-bold text-amber-200">{selectedRaidMonster.targetLabel}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">قدرت ارتش شما</span>
                <span className="font-bold text-emerald-300">
                  {Math.max(armyPower, totalAvailableSoldiers * 3).toLocaleString('fa-IR')} ⚔️
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={selectedRaidMonster.state === 'intercepted'}
                onClick={() => {
                  handleDispatchArmyAgainstMonsters(selectedRaidMonster.id);
                  setSelectedRaidMonsterId(null);
                }}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-black text-xs cursor-pointer"
              >
                <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {selectedRaidMonster.state === 'intercepted'
                    ? 'در حال درگیری...'
                    : 'حمله به این هیولا'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleDispatchArmyAgainstMonsters();
                  setSelectedRaidMonsterId(null);
                }}
                className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-black text-xs cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                <span>نابودی کل مهاجمان</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* پنجره اطلاعات دانجن، فتح طبقات نگهبان و انتخاب نوع نیرو */}
      {selectedDungeon && (
        <PlanetOverlayModalErrorBoundary>
          <Suspense fallback={null}>
        <DungeonModal
          dungeon={selectedDungeon}
          playerLevel={playerLevel}
          heroes={heroes}
          knowledgeLevel={knowledgeLevel ?? Math.max(1, 1 + Math.floor(wisdom / 25))}
          wisdom={wisdom}
          planetPower={armyPower}
          gold={gold}
          availableSoldiers={totalAvailableSoldiers}
          clearedFloorsCount={dungeonProgress[selectedDungeon.id] ?? 0}
          threatPercent={dungeonThreatStates[selectedDungeon.id]?.progress ?? 0}
          activeRaidMonstersCount={dungeonThreatStates[selectedDungeon.id]?.activeMonsters ?? 0}
          seedId={seedSkin.id}
          isCleared={clearedDungeons.includes(selectedDungeon.id)}
          onClearDungeonFloor={(dungeon, floorNumber, deployment) => {
            const placement = dungeonPlacementsRef.current.find(
              (p) => p.dungeon.id === dungeon.id,
            );
            const fixedLand = DUNGEON_FIXED_LAND_COORDS[dungeon.id];
            const targetX = placement
              ? placement.x
              : fixedLand
                ? fixedLand.x
                : dungeon.position.x * 15;
            const targetZ = placement
              ? placement.z
              : fixedLand
                ? fixedLand.z
                : dungeon.position.z * 14;
            spawnPlayerMarchColumn({
              targetX,
              targetZ,
              targetName: dungeon.name,
              missionKind: 'dungeon_raid',
              targetDungeonId: dungeon.id,
              heroIds: deployment.heroIds,
              soldierCountOverride:
                deployment.mode === 'solo_hero'
                  ? 6
                  : Math.max(10, deployment.armySoldiersSent + deployment.mercenaryCount),
              focusCamera: false,
            });
            return (
              onClearDungeonFloor?.(dungeon, floorNumber, deployment) ?? {
                ok: false,
                xpAwarded: 0,
                goldGain: 0,
                wisdomGain: 0,
                error: 'عملیات پاکسازی در دسترس نیست.',
              }
            );
          }}
          onEnterDungeon={(dungeon, deployment) => {
            setSelectedDungeon(null);
            const placement = dungeonPlacementsRef.current.find(
              (p) => p.dungeon.id === dungeon.id,
            );
            const fixedLand = DUNGEON_FIXED_LAND_COORDS[dungeon.id];
            const targetX = placement
              ? placement.x
              : fixedLand
                ? fixedLand.x
                : dungeon.position.x * 15;
            const targetZ = placement
              ? placement.z
              : fixedLand
                ? fixedLand.z
                : dungeon.position.z * 14;
            spawnPlayerMarchColumn({
              targetX,
              targetZ,
              targetName: dungeon.name,
              missionKind: 'dungeon_raid',
              targetDungeonId: dungeon.id,
              heroIds: deployment?.heroIds,
              soldierCountOverride:
                deployment?.mode === 'solo_hero'
                  ? 6
                  : Math.max(
                      10,
                      (deployment?.armySoldiersSent ?? totalAvailableSoldiers) +
                        (deployment?.mercenaryCount ?? 0),
                    ),
              focusCamera: true,
            });
            setPendingBattleLaunch({
              label: dungeon.name,
              kind: 'dungeon',
              targetDungeon: dungeon,
              deployment,
              launchAt: Date.now() + 550,
            });
          }}
          onClose={() => {
            setSelectedDungeon(null);
          }}
        />
          </Suspense>
        </PlanetOverlayModalErrorBoundary>
      )}

      {/* پنجره رام کردن حیوانات وحشی و موجودات خاص به عنوان همراه قهرمان */}
      {selectedBeastToTame && (
        <PlanetOverlayModalErrorBoundary>
          <Suspense fallback={null}>
            <BeastTameModal
              target={selectedBeastToTame}
              seedSkin={seedSkin}
              heroes={heroes}
              gold={gold}
              energy={energy}
              diamonds={diamonds}
              tamedBeasts={tamedBeasts}
              onTameBeast={(target, heroId) => {
                if (!onTameBeast) {
                  return { ok: false, error: 'عملیات رام کردن در دسترس نیست.' };
                }
                return onTameBeast(target, heroId);
              }}
              onClose={() => setSelectedBeastToTame(null)}
            />
          </Suspense>
        </PlanetOverlayModalErrorBoundary>
      )}

      {/* مودال انتخاب طبقات هشت‌گانه جهنم با پیش‌نمایش داستان، محیط و شیاطین هر طبقه */}
      {isHellSelectorModalOpen && (
        <PlanetOverlayModalErrorBoundary>
          <Suspense fallback={null}>
            <HellLayersModal
              isOpen={true}
              isHellModeActive={isHellModeActive}
              isNativeHellSeed={isNativeHellSeed}
              activeLayerNumber={selectedHellLayerNumber}
              initialPreviewLayerNumber={hellModalPreviewLayer}
              unlockedHellLayer={clampedUnlockedHellLayer}
              clearedHellLayers={clearedHellLayers}
              onEnterLayer={(layer) => {
                setSelectedCreature(null);
                selectedCreaturePosRef.current = null;
                setSelectedHellLayerNumber(layer.layerNumber);
                setIsHellExitedOverride(false);
                setIsHellRiftEntered(true);
                setIsHellSelectorModalOpen(false);
                onSelectHellLayer?.(layer.layerNumber);
              }}
              onChallengeLayer={(layer) => {
                setSelectedCreature(null);
                selectedCreaturePosRef.current = null;
                setSelectedHellLayerNumber(layer.layerNumber);
                setIsHellExitedOverride(false);
                setIsHellRiftEntered(true);
                setIsHellSelectorModalOpen(false);
                onSelectHellLayer?.(layer.layerNumber);
                onChallengeHellLayer?.(layer);
              }}
              onExitHell={handleExitHellMode}
              onClose={() => setIsHellSelectorModalOpen(false)}
            />
          </Suspense>
        </PlanetOverlayModalErrorBoundary>
      )}

      {/* مودال مأموریت‌های اکتشاف کیهانی سیاه‌چاله (ویژه بذرهای علمی-تخیلی، کیهانی و غیر اساطیری) */}
      {isBlackHoleMissionModalOpen && !isHellModeActive && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="مأموریت‌های اکتشاف کیهانی سیاه‌چاله"
          dir="rtl"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80"
          onClick={() => setIsBlackHoleMissionModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[88dvh] overflow-y-auto rounded-2xl border border-purple-400/50 bg-[#0d0719] text-slate-100 shadow-[0_24px_70px_rgba(0,0,0,0.92)] p-4 sm:p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-purple-500/25 pb-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 text-amber-200 font-black text-base sm:text-lg">
                  <span aria-hidden="true">🕳️</span>
                  <h2>سیاه‌چاله کیهانی — مأموریت‌های اکتشاف</h2>
                </div>
                <p className="text-xs text-purple-200/80 leading-relaxed">
                  افق رویداد این تکینگی بر فراز آسمان {resolvedPlanetName} ذرات نور و ماده تاریک را می‌بلعد.
                  کاوشگرها و قهرمانان خود را برای برداشت انرژی، الماس کهکشانی و دانش کیهانی اعزام کنید.
                </p>
              </div>
              <button
                type="button"
                aria-label="بستن پنجره مأموریت‌های سیاه‌چاله"
                onClick={() => setIsBlackHoleMissionModalOpen(false)}
                className="relative z-50 w-9 h-9 min-w-9 min-h-9 inline-flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-purple-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl border border-amber-400/30 bg-amber-950/25 px-2.5 py-2">
                <div className="text-[10px] text-amber-200/75 font-bold">انرژی در دسترس</div>
                <div className="font-black text-amber-200 tabular-nums mt-0.5">
                  ⚡ {Math.floor(energy).toLocaleString('fa-IR')}
                </div>
              </div>
              <div className="rounded-xl border border-purple-400/30 bg-purple-950/30 px-2.5 py-2">
                <div className="text-[10px] text-purple-200/75 font-bold">قدرت ناوگان و ارتش</div>
                <div className="font-black text-purple-100 tabular-nums mt-0.5">
                  ⚔️ {Math.floor(armyPower).toLocaleString('fa-IR')}
                </div>
              </div>
              <div className="rounded-xl border border-orange-400/30 bg-orange-950/25 px-2.5 py-2">
                <div className="text-[10px] text-orange-200/75 font-bold">بهره قهرمانان</div>
                <div className="font-black text-orange-200 tabular-nums mt-0.5">
                  +{Math.round(Math.min(45, heroes.length * 8)).toLocaleString('fa-IR')}٪ پاداش
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-cyan-400/35 bg-slate-950/75 p-3 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: blackHoleAiSnapshot.accentHex }}
                  />
                  <span className="font-black text-cyan-200">
                    وضعیت هوش مصنوعی افق رویداد: {blackHoleAiSnapshot.phaseLabelFa}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setBlackHoleContainmentBoost((prev) => Math.min(1, Number((prev + 0.45).toFixed(2))));
                    setCosmicMissionResult({
                      tone: 'success',
                      text: 'پالس مهار گرانشی فعال شد! ناپایداری سیاه‌چاله کاهش یافت و شانس موفقیت ناوگان افزایش پیدا کرد.',
                    });
                  }}
                  className="px-2.5 py-1 rounded-lg bg-cyan-600/30 hover:bg-cyan-500/40 border border-cyan-400/50 text-cyan-100 font-bold text-[11px] cursor-pointer"
                >
                  پالس مهار گرانشی
                </button>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">{blackHoleAiSnapshot.phaseSummaryFa}</p>
              <div className="grid grid-cols-4 gap-1.5 text-[10px] text-center">
                <div className="rounded-lg bg-white/5 px-1.5 py-1">
                  <div className="text-slate-400">جرم</div>
                  <div className="font-bold text-slate-100">{blackHoleAiSnapshot.massSolar.toLocaleString('fa-IR')} خورشید</div>
                </div>
                <div className="rounded-lg bg-white/5 px-1.5 py-1">
                  <div className="text-slate-400">ناپایداری</div>
                  <div className="font-bold text-rose-300">{Math.round(blackHoleAiSnapshot.instability * 100).toLocaleString('fa-IR')}٪</div>
                </div>
                <div className="rounded-lg bg-white/5 px-1.5 py-1">
                  <div className="text-slate-400">تابش هاوکینگ</div>
                  <div className="font-bold text-amber-300">{Math.round(blackHoleAiSnapshot.hawkingCharge * 100).toLocaleString('fa-IR')}٪</div>
                </div>
                <div className="rounded-lg bg-white/5 px-1.5 py-1">
                  <div className="text-slate-400">ضریب پاداش</div>
                  <div className="font-bold text-emerald-300">×{blackHoleAiSnapshot.yieldMultiplier.toFixed(2)}</div>
                </div>
              </div>
            </div>

            {cosmicMissionResult && (
              <div
                role="status"
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-extrabold leading-relaxed ${
                  cosmicMissionResult.tone === 'success'
                    ? 'border-emerald-400/55 bg-emerald-950/55 text-emerald-100'
                    : 'border-rose-400/55 bg-rose-950/55 text-rose-100'
                }`}
              >
                {cosmicMissionResult.text}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {COSMIC_BLACK_HOLE_MISSIONS.map((mission) => {
                const now = cosmicCooldownNow;
                const cooldownUntil = cosmicMissionCooldowns[mission.id] ?? 0;
                const onCooldown = cooldownUntil > now;
                const cooldownLeft = onCooldown ? Math.ceil((cooldownUntil - now) / 1000) : 0;
                const isRunning = activeCosmicMissionId === mission.id;
                const meetsLevel = playerLevel >= mission.minLevel;
                const meetsPower = armyPower >= mission.minPower;
                const meetsEnergy = energy >= mission.energyCost;
                const canLaunch =
                  !activeCosmicMissionId && !onCooldown && meetsLevel && meetsPower && meetsEnergy;

                return (
                  <div
                    key={mission.id}
                    className={`rounded-2xl border p-3.5 flex flex-col justify-between gap-3 ${mission.accentClass}`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-black text-sm text-white">{mission.title}</h3>
                        <span className="px-2 py-0.5 rounded-lg bg-black/45 border border-white/15 text-[10px] font-extrabold">
                          {mission.riskLabel}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-200/85 leading-relaxed">
                        {mission.subtitle}
                      </p>

                      <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10px] font-bold">
                        <span className="px-2 py-0.5 rounded-lg bg-black/40 text-amber-200">
                          🪙 +{mission.goldReward.toLocaleString('fa-IR')}
                        </span>
                        <span className="px-2 py-0.5 rounded-lg bg-black/40 text-cyan-200">
                          💎 +{mission.diamondReward.toLocaleString('fa-IR')}
                        </span>
                        <span className="px-2 py-0.5 rounded-lg bg-black/40 text-purple-200">
                          📘 +{mission.wisdomReward.toLocaleString('fa-IR')} حکمت
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-white/10">
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-bold text-slate-300">
                        <span className={meetsEnergy ? 'text-amber-200' : 'text-rose-300'}>
                          هزینه: ⚡ {mission.energyCost.toLocaleString('fa-IR')}
                        </span>
                        <span className={meetsLevel ? 'text-emerald-200' : 'text-rose-300'}>
                          سطح {mission.minLevel.toLocaleString('fa-IR')}+
                        </span>
                        {mission.minPower > 0 && (
                          <span className={meetsPower ? 'text-emerald-200' : 'text-rose-300'}>
                            قدرت {mission.minPower.toLocaleString('fa-IR')}+
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={!canLaunch}
                        onClick={() => handleLaunchCosmicMission(mission)}
                        className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-purple-600 hover:from-orange-400 hover:to-purple-500 disabled:opacity-45 disabled:cursor-not-allowed text-white font-black text-xs shadow-md transition-transform active:scale-95 cursor-pointer"
                      >
                        <Rocket className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {isRunning
                            ? 'در حال نفوذ به افق رویداد...'
                            : onCooldown
                              ? `بازیابی (${cooldownLeft.toLocaleString('fa-IR')} ثانیه)`
                              : 'آغاز مأموریت اکتشاف'}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* مودال استخدام گروه مزدوران کاروانسرا و شهرها */}
      {selectedMercenary && !isHellModeActive && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`استخدام ${selectedMercenary.guildName}`}
          dir="rtl"
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75"
          onClick={() => setSelectedMercenary(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-amber-400/50 bg-[#120e0a] text-slate-100 shadow-[0_24px_65px_rgba(0,0,0,0.92)] p-4 sm:p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-amber-500/25 pb-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2">
                  <span
                    className="w-3.5 h-3.5 rounded-sm border border-white/40 shrink-0"
                    style={{ backgroundColor: selectedMercenary.bannerColor }}
                    aria-hidden="true"
                  />
                  <h2 className="font-black text-base text-amber-200">
                    {selectedMercenary.guildName}
                  </h2>
                </div>
                <p className="text-xs text-slate-300">
                  {selectedMercenary.raceName} • {selectedMercenary.archetypeLabel}
                </p>
              </div>
              <button
                type="button"
                aria-label="بستن پنجره مزدوران"
                onClick={() => setSelectedMercenary(null)}
                className="w-9 h-9 min-w-9 min-h-9 inline-flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-amber-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-amber-100/90 flex items-center justify-between">
              <span>وضعیت فعلی در جهان زنده:</span>
              <span className="font-extrabold text-amber-300">{selectedMercenary.activityLabel}</span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-xl border border-amber-400/30 bg-amber-950/30 px-2 py-2">
                <div className="text-[10px] text-amber-200/75 font-bold">اعضای جوخه</div>
                <div className="font-black text-amber-100 tabular-nums mt-0.5">
                  🛡️ {selectedMercenary.memberCount.toLocaleString('fa-IR')} نفر
                </div>
              </div>
              <div className="rounded-xl border border-rose-400/30 bg-rose-950/30 px-2 py-2">
                <div className="text-[10px] text-rose-200/75 font-bold">افزایش قدرت</div>
                <div className="font-black text-rose-100 tabular-nums mt-0.5">
                  ⚔️ +{selectedMercenary.powerBonus.toLocaleString('fa-IR')}
                </div>
              </div>
              <div className="rounded-xl border border-emerald-400/30 bg-emerald-950/30 px-2 py-2">
                <div className="text-[10px] text-emerald-200/75 font-bold">افزایش سرباز</div>
                <div className="font-black text-emerald-100 tabular-nums mt-0.5">
                  🪖 +{selectedMercenary.soldiersBonus.toLocaleString('fa-IR')}
                </div>
              </div>
            </div>

            {mercenaryHireResult && (
              <div
                role="status"
                className={`rounded-xl border px-3 py-2 text-xs font-extrabold ${
                  mercenaryHireResult.tone === 'success'
                    ? 'border-emerald-400/60 bg-emerald-950/60 text-emerald-100'
                    : 'border-rose-400/60 bg-rose-950/60 text-rose-100'
                }`}
              >
                {mercenaryHireResult.text}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="text-xs font-bold text-slate-300">
                <div>هزینه قرارداد:</div>
                <div className="text-amber-300 font-black tabular-nums">
                  🪙 {selectedMercenary.goldCost.toLocaleString('fa-IR')} طلا
                  <span className="text-[10px] text-slate-400 font-normal mr-1.5">
                    (دارایی: {Math.floor(gold).toLocaleString('fa-IR')})
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={
                  selectedMercenary.isHired ||
                  hiredMercenaryIds.has(selectedMercenary.id) ||
                  gold < selectedMercenary.goldCost
                }
                onClick={handleConfirmHireMercenary}
                className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:opacity-45 disabled:cursor-not-allowed text-slate-950 font-black text-xs inline-flex items-center gap-1.5 shadow-lg transition-transform active:scale-95 cursor-pointer"
              >
                <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {selectedMercenary.isHired || hiredMercenaryIds.has(selectedMercenary.id)
                    ? 'استخدام شده ✓'
                    : 'استخدام مزدوران'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
