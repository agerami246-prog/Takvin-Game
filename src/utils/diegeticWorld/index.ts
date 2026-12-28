export {
  DIEGETIC_LANDMARK_REGISTRY,
  DIEGETIC_WORLD_SCHEMA_VERSION,
  DIEGETIC_WORLD_STORAGE_PREFIX,
  computeTotalDiegeticDrawCallBudget,
  createDefaultDiegeticWorldState,
  getDiegeticLandmarkById,
  getDiegeticLandmarksForBatch,
  loadDiegeticWorldState,
  markDiegeticLandmarkVisited,
  resolveDiegeticLandmarkWorldPosition,
  type DiegeticLandmarkActionId,
  type DiegeticLandmarkId,
  type DiegeticLandmarkSpec,
  type DiegeticLandmarkWorldPosition,
  type DiegeticLandmarkZone,
  type DiegeticWorldPersistedState,
} from './diegeticLandmarkRegistry';

export {
  MAIN_MENU_DECLUTTER_POLICY,
  auditMainMenuDeclutter,
  isEntryAllowedInMainMenu,
  resolveMenuEntryLandmarkRedirect,
  type MainMenuDeclutterAudit,
  type MainMenuEntryId,
  type MenuDeclutterRule,
  type MenuEntryClassification,
} from './diegeticMenuDeclutterPolicy';

export {
  DIEGETIC_CAMERA_FLY_TO_EVENT,
  computeDiegeticCameraFlyToInPlace,
  createFlyToBufferScratch,
  dispatchDiegeticCameraFlyTo,
  type DiegeticCameraFlyToPayload,
  type FlyToBufferScratch,
} from './diegeticCameraFlyToEngine';

export {
  computeSkyIslandAnchorRenderState,
  fillSkyIslandCrystalRingInstances,
  fillSkyIslandPylonInstances,
  type SkyIslandAnchorInput,
  type SkyIslandAnchorRenderState,
} from './skyIslandWorldAnchor3D';

export {
  computeTacticalSiegeCampRenderState,
  fillPalisadeTowerInstances,
  fillSiegeCampBannerInstances,
  fillSiegeCampTentInstances,
  fillSiegeEngineInstances,
  type TacticalSiegeCampInput,
  type TacticalSiegeCampRenderState,
} from './tacticalSiegeCampWorld3D';

export {
  DIEGETIC_LANDMARK_ACTION_EVENT,
  DIEGETIC_LANDMARK_SELECT_EVENT,
  clearDiegeticLandmarkSelection,
  getDiegeticInteractionRingSnapshot,
  selectDiegeticLandmark,
  subscribeDiegeticInteractionRing,
  triggerDiegeticLandmarkPrimaryAction,
  type DiegeticInteractionRingSnapshot,
  type DiegeticLandmarkActionPayload,
} from './diegeticInteractionRingEngine';

export {
  computeBatch2DistrictsRenderState,
  fillBazaarCanopyInstances,
  fillCemeteryLanternInstances,
  fillCouncilPillarInstances,
  fillOrbitalDockInstances,
  fillRingInstancesInPlace,
  fillTerraformingCrystalInstances,
  type Batch2DistrictLandmarkId,
  type Batch2DistrictsInput,
  type Batch2DistrictsRenderState,
} from './diegeticWorldDistricts3D';

export {
  buildDiegeticCompassEntries,
  flyCameraToCompassLandmark,
  type CompassZoneFilter,
  type DiegeticCompassEntry,
} from './diegeticWorldCompassEngine';

export {
  auditDiegeticViewportClearance,
  auditDiegeticWorldDrawCalls,
  type DiegeticDrawCallAuditReport,
  type DiegeticViewportClearanceInput,
  type DiegeticViewportClearanceReport,
} from './diegeticWorldAuditEngine';
