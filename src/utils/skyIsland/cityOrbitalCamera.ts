/**
 * @file cityOrbitalCamera.ts
 * @description Pure, deterministic, Zero-Allocation engine for Roadmap 4
 * «شهر جزیره شناور / Sky Island Civilization» — Phase 5/50 (Global Phase 135/200, 67.5% — Wave 1 Finale).
 *
 * Aligns 100% with `docs/roadmaps/04-floating-city.md` (Wave 1, Phase 5: `cityOrbitalCamera.ts`):
 * «دوربین مداری هوشمند شهر» — چرخش روان ۳۶۰ درجه، زوم محدودشده از نمای کلی تا نزدیک سازه‌ها
 * و فوکوس نرم روی سازه انتخابی.
 *
 * Architectural Guarantees:
 * - Zero side effects on import; zero mandatory window/document/WebGL dependencies.
 * - Isolated under `src/utils/skyIsland/` (lazy `feature-sky-island` chunk; 0 impact on `index-*.js`).
 * - Strict `schemaVersion: 2` preservation and `saveId`-scoped storage isolation.
 * - Backward-compatible with Phases 131–134 saves (missing camera state hydrates cleanly as unbuilt).
 * - Requires Phases 131 (`aether_citadel_core`), 132 (`satellite_islets_cluster`),
 *   133 (`city_daylight_rig`), and 134 (`stylized_sky_clouds`).
 * - Quintuple Wave-1 synergy coupling across all 5 Wave-1 layers:
 *   1 match = ×1.10 (`double`), 2 matches = ×1.20 (`triple`),
 *   3 matches = ×1.32 (`quadruple`), 4 matches = ×1.45 (`quintuple`).
 * - Anti soft-lock guarantee: efficiency factor never drops below `0.6` when constructed.
 * - Strict Zero-Allocation hot paths via `computeCityOrbitalCameraSnapshotInto`,
 *   `computeOrbitalCameraPoseInto`, and `computeOrbitalBeaconTransformInto`.
 */

import {
  SKY_ISLAND_CORE_DISTRICT_ID,
  SKY_ISLAND_MIN_EFFICIENCY_FLOOR,
  SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
  SKY_ISLAND_STABILITY_WARNING_THRESHOLD,
  SKY_ISLAND_STATE_CHANGE_EVENT,
  sanitizeSkyIslandCoreState,
  type SkyIslandAltitudeMode,
  type SkyIslandCoreState,
  type SkyIslandResourceCost,
  type SkyIslandSaveLike,
} from './skyIslandCoreEngine';
import {
  SKY_ISLAND_SATELLITE_DISTRICT_ID,
  sanitizeSatelliteIsletsState,
  type SatelliteIsletsMode,
  type SatelliteIsletsState,
} from './satelliteIsletsInstancer';
import {
  SKY_ISLAND_DAYLIGHT_DISTRICT_ID,
  sanitizeCityDaylightState,
  type CityDaylightMode,
  type CityDaylightState,
} from './cityDaylightEngine';
import {
  SKY_ISLAND_CLOUDS_DISTRICT_ID,
  sanitizeStylizedSkyCloudsState,
  type StylizedSkyCloudsMode,
  type StylizedSkyCloudsState,
} from './stylizedSkyClouds';

export const SKY_ISLAND_ORBITAL_CAMERA_DISTRICT_ID = 'city_orbital_camera' as const;
export const SKY_ISLAND_ORBITAL_CAMERA_STORAGE_PREFIX = 'takvin_sky_island_orbital_camera_v1_' as const;
export const SKY_ISLAND_ORBITAL_CAMERA_MIN_MAIN_HOUSE_LEVEL = SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL;
export const SKY_ISLAND_ORBITAL_CAMERA_MIN_EFFICIENCY_FLOOR = SKY_ISLAND_MIN_EFFICIENCY_FLOOR;

export const SKY_ISLAND_ORBITAL_DOUBLE_SYNERGY_MULTIPLIER = 1.1 as const;
export const SKY_ISLAND_ORBITAL_TRIPLE_SYNERGY_MULTIPLIER = 1.2 as const;
export const SKY_ISLAND_ORBITAL_QUADRUPLE_SYNERGY_MULTIPLIER = 1.32 as const;
export const SKY_ISLAND_ORBITAL_QUINTUPLE_SYNERGY_MULTIPLIER = 1.45 as const;

export type CityOrbitalCameraMode =
  | 'panoramic_trade_orbit'
  | 'survey_zenith_focus'
  | 'serene_glide_overview';

export type CityOrbitalFocusTargetId =
  | 'sky_trade_ring'
  | 'aether_citadel_spire'
  | 'horizon_sanctuary';

export type CityOrbitalSynergyTier =
  | 'none'
  | 'double'
  | 'triple'
  | 'quadruple'
  | 'quintuple';

export const SKY_ISLAND_ORBITAL_CAMERA_COST: Readonly<SkyIslandResourceCost> = Object.freeze({
  gold: 340,
  energy: 200,
  manaStones: 3,
});

export interface CityOrbitalCameraModePreset {
  readonly id: CityOrbitalCameraMode;
  readonly titleFa: string;
  readonly shortLabelFa: string;
  readonly descriptionFa: string;
  readonly synergyAltitudeMode: SkyIslandAltitudeMode;
  readonly synergySatelliteMode: SatelliteIsletsMode;
  readonly synergyDaylightMode: CityDaylightMode;
  readonly synergyCloudsMode: StylizedSkyCloudsMode;
  readonly fullSynergyLabelFa: string;
  readonly focusTargetId: CityOrbitalFocusTargetId;
  readonly focusTargetLabelFa: string;
  readonly energyBonusRatio: number;
  readonly tradeBonusRatio: number;
  readonly wisdomBonusRatio: number;
  readonly resilienceBonusRatio: number;
  /** Signed lens calibration delta per tick (negative = drift/wear, positive = auto-stabilization). */
  readonly calibrationDeltaPerTick: number;
  readonly orbitRadiusMeters: number;
  readonly zoomMinMeters: number;
  readonly zoomMaxMeters: number;
  readonly elevationDeg: number;
  readonly fovDeg: number;
  readonly orbitSpeedRadPerSec: number;
  readonly beaconTintHex: string;
  readonly beaconEmissiveHex: string;
}

export const CITY_ORBITAL_CAMERA_MODE_PRESETS: Readonly<
  Record<CityOrbitalCameraMode, CityOrbitalCameraModePreset>
> = Object.freeze({
  panoramic_trade_orbit: Object.freeze({
    id: 'panoramic_trade_orbit',
    titleFa: 'مدار بازرگانی ۳۶۰ درجه (متعادل)',
    shortLabelFa: 'مدار بازرگانی',
    descriptionFa:
      'چرخش پیوسته روی حلقه کاروان‌ها با دید متوازن از تمام جزایر و فرسایش آرام لنزهای مداری.',
    synergyAltitudeMode: 'cloud_trade_lane',
    synergySatelliteMode: 'anchor_quarry_drift',
    synergyDaylightMode: 'golden_meridian',
    synergyCloudsMode: 'cirrus_trade_veil',
    fullSynergyLabelFa: 'هم‌افزایی پنج‌گانه موج نخست جزیره',
    focusTargetId: 'sky_trade_ring',
    focusTargetLabelFa: 'حلقه کاروان‌ها',
    energyBonusRatio: 0.08,
    tradeBonusRatio: 0.24,
    wisdomBonusRatio: 0.12,
    resilienceBonusRatio: 0,
    calibrationDeltaPerTick: -2,
    orbitRadiusMeters: 62,
    zoomMinMeters: 34,
    zoomMaxMeters: 96,
    elevationDeg: 28,
    fovDeg: 46,
    orbitSpeedRadPerSec: 0.14,
    beaconTintHex: '#a5f3fc',
    beaconEmissiveHex: '#22d3ee',
  }),
  survey_zenith_focus: Object.freeze({
    id: 'survey_zenith_focus',
    titleFa: 'پایش دقیق فراز سیتادل',
    shortLabelFa: 'پایش دقیق',
    descriptionFa:
      'زوم متمرکز روی منشور اوج و برج مرکزی برای جهش انرژی و خرد با مصرف سریع‌تر کالیبراسیون لنز.',
    synergyAltitudeMode: 'high_aether_harvest',
    synergySatelliteMode: 'solar_relay_array',
    synergyDaylightMode: 'radiant_zenith',
    synergyCloudsMode: 'prism_mist_canopy',
    fullSynergyLabelFa: 'هم‌افزایی پنج‌گانه پایش اوج',
    focusTargetId: 'aether_citadel_spire',
    focusTargetLabelFa: 'برج لنگرگاه اتر',
    energyBonusRatio: 0.28,
    tradeBonusRatio: 0,
    wisdomBonusRatio: 0.24,
    resilienceBonusRatio: 0,
    calibrationDeltaPerTick: -5,
    orbitRadiusMeters: 44,
    zoomMinMeters: 26,
    zoomMaxMeters: 78,
    elevationDeg: 42,
    fovDeg: 40,
    orbitSpeedRadPerSec: 0.21,
    beaconTintHex: '#fde68a',
    beaconEmissiveHex: '#f59e0b',
  }),
  serene_glide_overview: Object.freeze({
    id: 'serene_glide_overview',
    titleFa: 'پویش آرام و تثبیت لنز',
    shortLabelFa: 'پویش آرام',
    descriptionFa:
      'نمای گسترده و نرم پیرامون افق با بازیابی مداوم دقت عدسی‌ها و افزایش آرامش شهروندان.',
    synergyAltitudeMode: 'low_canopy_shelter',
    synergySatelliteMode: 'statue_sanctuary_ring',
    synergyDaylightMode: 'amber_dawn_calm',
    synergyCloudsMode: 'velvet_horizon_calm',
    fullSynergyLabelFa: 'هم‌افزایی پنج‌گانه پویش آرام',
    focusTargetId: 'horizon_sanctuary',
    focusTargetLabelFa: 'حریم آرام افق',
    energyBonusRatio: 0,
    tradeBonusRatio: 0.1,
    wisdomBonusRatio: 0.12,
    resilienceBonusRatio: 0.2,
    calibrationDeltaPerTick: 4,
    orbitRadiusMeters: 76,
    zoomMinMeters: 42,
    zoomMaxMeters: 112,
    elevationDeg: 20,
    fovDeg: 50,
    orbitSpeedRadPerSec: 0.06,
    beaconTintHex: '#bbf7d0',
    beaconEmissiveHex: '#34d399',
  }),
});

export const CITY_ORBITAL_CAMERA_MODE_ORDER: readonly CityOrbitalCameraMode[] = Object.freeze([
  'panoramic_trade_orbit',
  'survey_zenith_focus',
  'serene_glide_overview',
]);

export interface OrbitalBeaconAnchorSpec {
  readonly index: number;
  readonly baseAngleRad: number;
  readonly orbitRadius: number;
  readonly elevationOffset: number;
  readonly bobAmplitude: number;
  readonly bobFrequency: number;
  readonly baseScale: number;
}

/**
 * Deterministic 360-degree orbital camera tracking beacons & aperture lenses framing the island.
 * Rendered in a SINGLE `InstancedMesh` -> strictly +1 Draw Call max when Phase 135 is constructed.
 */
export const CITY_ORBITAL_BEACON_ANCHORS: readonly OrbitalBeaconAnchorSpec[] = Object.freeze([
  Object.freeze({ index: 0, baseAngleRad: 0.0, orbitRadius: 31.5, elevationOffset: 14.0, bobAmplitude: 0.55, bobFrequency: 0.9, baseScale: 1.15 }),
  Object.freeze({ index: 1, baseAngleRad: Math.PI * 0.25, orbitRadius: 32.5, elevationOffset: 15.2, bobAmplitude: 0.45, bobFrequency: 0.78, baseScale: 0.85 }),
  Object.freeze({ index: 2, baseAngleRad: Math.PI * 0.5, orbitRadius: 31.5, elevationOffset: 14.0, bobAmplitude: 0.55, bobFrequency: 0.88, baseScale: 1.15 }),
  Object.freeze({ index: 3, baseAngleRad: Math.PI * 0.75, orbitRadius: 32.5, elevationOffset: 15.2, bobAmplitude: 0.45, bobFrequency: 0.76, baseScale: 0.85 }),
  Object.freeze({ index: 4, baseAngleRad: Math.PI, orbitRadius: 31.5, elevationOffset: 14.0, bobAmplitude: 0.55, bobFrequency: 0.92, baseScale: 1.15 }),
  Object.freeze({ index: 5, baseAngleRad: Math.PI * 1.25, orbitRadius: 32.5, elevationOffset: 15.2, bobAmplitude: 0.45, bobFrequency: 0.8, baseScale: 0.85 }),
  Object.freeze({ index: 6, baseAngleRad: Math.PI * 1.5, orbitRadius: 31.5, elevationOffset: 14.0, bobAmplitude: 0.55, bobFrequency: 0.86, baseScale: 1.15 }),
  Object.freeze({ index: 7, baseAngleRad: Math.PI * 1.75, orbitRadius: 32.5, elevationOffset: 15.2, bobAmplitude: 0.45, bobFrequency: 0.74, baseScale: 0.85 }),
]);

export interface OrbitalBeaconTransformOut {
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scale: number;
}

export function createOrbitalBeaconTransformBuffer(): OrbitalBeaconTransformOut {
  return { x: 0, y: 0, z: 0, rotX: 0, rotY: 0, rotZ: 0, scale: 1 };
}

/**
 * STRICT Zero-Allocation transform computation for an orbital camera tracking beacon node.
 */
export function computeOrbitalBeaconTransformInto(
  out: OrbitalBeaconTransformOut,
  anchorIndex: number,
  elapsedTimeSeconds: number,
  mode?: CityOrbitalCameraMode | null,
  reducedMotion = false,
): OrbitalBeaconTransformOut {
  const safeIdx =
    Number.isFinite(anchorIndex) && anchorIndex >= 0
      ? Math.floor(anchorIndex) % CITY_ORBITAL_BEACON_ANCHORS.length
      : 0;
  const spec = CITY_ORBITAL_BEACON_ANCHORS[safeIdx];
  const preset = CITY_ORBITAL_CAMERA_MODE_PRESETS[resolveOrbitalCameraMode(mode)];
  const t =
    !reducedMotion && Number.isFinite(elapsedTimeSeconds) && elapsedTimeSeconds >= 0
      ? elapsedTimeSeconds
      : 0;

  const angle = spec.baseAngleRad + t * preset.orbitSpeedRadPerSec;
  const bob = reducedMotion
    ? 0
    : Math.sin(t * spec.bobFrequency + spec.index * 0.785) * spec.bobAmplitude;
  const elevScale = preset.elevationDeg / 28;
  const radius = spec.orbitRadius + (preset.orbitRadiusMeters - 62) * 0.14;

  out.x = Math.cos(angle) * radius;
  out.y = spec.elevationOffset * (0.85 + Math.min(0.45, elevScale * 0.18)) + bob;
  out.z = Math.sin(angle) * radius;
  out.rotX = reducedMotion ? 0 : Math.sin(t * 0.65 + spec.index) * 0.12;
  out.rotY = -angle + Math.PI / 2;
  out.rotZ = 0;
  out.scale = spec.baseScale;
  return out;
}

export function getOrbitalBeaconCountForQuality(
  graphicsQuality: 'low' | 'medium' | 'high' | undefined,
  thermalPresetId: 'ultra_cool' | 'balanced' | 'high_quality' | undefined,
): number {
  if (thermalPresetId === 'ultra_cool' || graphicsQuality === 'low') {
    return 4;
  }
  if (graphicsQuality === 'medium') {
    return 6;
  }
  return CITY_ORBITAL_BEACON_ANCHORS.length;
}

export interface OrbitalCameraPoseOut {
  x: number;
  y: number;
  z: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  azimuthRad: number;
  elevationRad: number;
  distanceMeters: number;
  fovDeg: number;
}

export function createOrbitalCameraPoseBuffer(): OrbitalCameraPoseOut {
  const def = CITY_ORBITAL_CAMERA_MODE_PRESETS.panoramic_trade_orbit;
  return {
    x: def.orbitRadiusMeters,
    y: 26,
    z: 0,
    targetX: 0,
    targetY: 8,
    targetZ: 0,
    azimuthRad: 0,
    elevationRad: (def.elevationDeg * Math.PI) / 180,
    distanceMeters: def.orbitRadiusMeters,
    fovDeg: def.fovDeg,
  };
}

/**
 * STRICT Zero-Allocation 360-degree orbital camera pose calculator with bounded zoom
 * and soft target focus offset per mode.
 */
export function computeOrbitalCameraPoseInto(
  out: OrbitalCameraPoseOut,
  mode: CityOrbitalCameraMode | null | undefined,
  requestedDistanceMeters: number,
  elapsedTimeSeconds: number,
  reducedMotion = false,
): OrbitalCameraPoseOut {
  const preset = CITY_ORBITAL_CAMERA_MODE_PRESETS[resolveOrbitalCameraMode(mode)];
  const safeDist = clampFinite(
    requestedDistanceMeters,
    preset.zoomMinMeters,
    preset.zoomMaxMeters,
    preset.orbitRadiusMeters,
  );
  const t =
    !reducedMotion && Number.isFinite(elapsedTimeSeconds) && elapsedTimeSeconds >= 0
      ? elapsedTimeSeconds
      : 0;
  const twoPi = Math.PI * 2;
  const rawAzimuth = (t * preset.orbitSpeedRadPerSec) % twoPi;
  const azimuthRad = rawAzimuth < 0 ? rawAzimuth + twoPi : rawAzimuth;
  const elevationRad = clampFinite((preset.elevationDeg * Math.PI) / 180, 0.15, 1.25, 0.48);

  const horizDist = Math.cos(elevationRad) * safeDist;
  const focusY =
    preset.focusTargetId === 'aether_citadel_spire'
      ? 14
      : preset.focusTargetId === 'horizon_sanctuary'
        ? 4
        : 8;

  out.targetX = 0;
  out.targetY = focusY;
  out.targetZ = 0;
  out.x = Math.cos(azimuthRad) * horizDist;
  out.y = focusY + Math.sin(elevationRad) * safeDist;
  out.z = Math.sin(azimuthRad) * horizDist;
  out.azimuthRad = azimuthRad;
  out.elevationRad = elevationRad;
  out.distanceMeters = safeDist;
  out.fovDeg = preset.fovDeg;
  return out;
}

export interface CityOrbitalCameraState {
  isConstructed: boolean;
  cameraMode: CityOrbitalCameraMode;
  /** Lens calibration / gyro precision integrity from 0 to 100 (default 100). */
  lensCalibrationPercent: number;
  constructedAtIso: string | null;
  lastCalibratedAtIso: string | null;
  totalCalibrations: number;
  ticksElapsed: number;
}

export interface CityOrbitalCameraSnapshot {
  isConstructed: boolean;
  isCoreReady: boolean;
  isSatellitesReady: boolean;
  isDaylightReady: boolean;
  isCloudsReady: boolean;
  isUnlockedByLevel: boolean;
  canConstructNow: boolean;
  cameraMode: CityOrbitalCameraMode;
  modeTitleFa: string;
  modeShortLabelFa: string;
  focusTargetId: CityOrbitalFocusTargetId;
  focusTargetLabelFa: string;
  lensCalibrationPercent: number;
  needsCalibration: boolean;
  isCriticalCalibration: boolean;
  synergyTier: CityOrbitalSynergyTier;
  synergyActive: boolean;
  synergyMatchCount: number;
  synergyWithCore: boolean;
  synergyWithSatellites: boolean;
  synergyWithDaylight: boolean;
  synergyWithClouds: boolean;
  synergyLabelFa: string;
  synergyMultiplier: number;
  /** Always 0 before construction; guaranteed >= 0.6 when constructed (anti soft-lock). */
  efficiencyFactor: number;
  calibrationEfficiencyFactor: number;
  coreStabilityCouplingFactor: number;
  satelliteTetherCouplingFactor: number;
  daylightClarityCouplingFactor: number;
  cloudsHarmonyCouplingFactor: number;
  energyBonusRatio: number;
  energyBonusPercent: number;
  tradeBonusRatio: number;
  tradeBonusPercent: number;
  wisdomBonusRatio: number;
  wisdomBonusPercent: number;
  resilienceBonusRatio: number;
  resilienceBonusPercent: number;
  calibrationDeltaPerTick: number;
  orbitRadiusMeters: number;
  zoomMinMeters: number;
  zoomMaxMeters: number;
  elevationDeg: number;
  fovDeg: number;
  orbitSpeedRadPerSec: number;
  activeBeaconCount: number;
}

export interface CityOrbitalCameraConstructionResult<
  TSave extends SkyIslandSaveLike = SkyIslandSaveLike,
> {
  readonly ok: boolean;
  readonly reason:
    | 'constructed'
    | 'already_constructed'
    | 'core_required'
    | 'satellites_required'
    | 'daylight_required'
    | 'clouds_required'
    | 'level_locked'
    | 'insufficient_gold'
    | 'insufficient_energy'
    | 'insufficient_mana_stones';
  readonly messageFa: string;
  readonly save: TSave;
  readonly coreState: SkyIslandCoreState;
  readonly orbitalCameraState: CityOrbitalCameraState;
  readonly deducted: Readonly<SkyIslandResourceCost>;
}

const VALID_CAMERA_MODES: ReadonlySet<CityOrbitalCameraMode> = new Set(
  CITY_ORBITAL_CAMERA_MODE_ORDER,
);
const SAFE_SAVE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function safeNonNegativeInt(value: unknown, fallback = 0): number {
  return Math.floor(clampFinite(value, 0, Number.MAX_SAFE_INTEGER, fallback));
}

function safeNonNegativeFinite(value: unknown, fallback = 0): number {
  return clampFinite(value, 0, Number.MAX_SAFE_INTEGER, fallback);
}

function sanitizeSaveId(saveId: unknown): string {
  if (typeof saveId !== 'string') return 'default';
  const cleaned = saveId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  return SAFE_SAVE_ID_REGEX.test(cleaned) ? cleaned : 'default';
}

function resolveMainHouseLevel(save: SkyIslandSaveLike | null | undefined): number {
  const raw = save?.houseUpgradeLevel ?? save?.planet?.level ?? 1;
  return Math.max(1, Math.floor(clampFinite(raw, 1, 999, 1)));
}

function resolveGold(save: SkyIslandSaveLike | null | undefined): number {
  return safeNonNegativeFinite(save?.gold, 0);
}

function resolveEnergy(save: SkyIslandSaveLike | null | undefined): number {
  return safeNonNegativeFinite(save?.planet?.resources?.energy, 0);
}

function resolveManaStones(save: SkyIslandSaveLike | null | undefined): number {
  const fromInventory = save?.shopInventory?.manaStones;
  if (typeof fromInventory === 'number' && Number.isFinite(fromInventory)) {
    return Math.max(0, Math.floor(fromInventory));
  }
  return safeNonNegativeInt(save?.manaStones, 0);
}

function resolveOrbitalCameraMode(raw: unknown): CityOrbitalCameraMode {
  if (typeof raw === 'string' && VALID_CAMERA_MODES.has(raw as CityOrbitalCameraMode)) {
    return raw as CityOrbitalCameraMode;
  }
  return 'panoramic_trade_orbit';
}

export function getCityOrbitalCameraStorageKey(saveId: string | null | undefined): string {
  return `${SKY_ISLAND_ORBITAL_CAMERA_STORAGE_PREFIX}${sanitizeSaveId(saveId)}`;
}

export function createDefaultCityOrbitalCameraState(): CityOrbitalCameraState {
  return {
    isConstructed: false,
    cameraMode: 'panoramic_trade_orbit',
    lensCalibrationPercent: 100,
    constructedAtIso: null,
    lastCalibratedAtIso: null,
    totalCalibrations: 0,
    ticksElapsed: 0,
  };
}

export function sanitizeCityOrbitalCameraState(raw: unknown): CityOrbitalCameraState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultCityOrbitalCameraState();
  }
  const src = raw as Partial<CityOrbitalCameraState>;
  return {
    isConstructed: Boolean(src.isConstructed),
    cameraMode: resolveOrbitalCameraMode(src.cameraMode),
    lensCalibrationPercent: Math.round(clampFinite(src.lensCalibrationPercent, 0, 100, 100)),
    constructedAtIso:
      typeof src.constructedAtIso === 'string' && src.constructedAtIso.trim().length > 0
        ? src.constructedAtIso.trim().slice(0, 64)
        : null,
    lastCalibratedAtIso:
      typeof src.lastCalibratedAtIso === 'string' && src.lastCalibratedAtIso.trim().length > 0
        ? src.lastCalibratedAtIso.trim().slice(0, 64)
        : null,
    totalCalibrations: safeNonNegativeInt(src.totalCalibrations, 0),
    ticksElapsed: safeNonNegativeInt(src.ticksElapsed, 0),
  };
}

function getSafeStorage(storageOverride?: Storage | null): Storage | null {
  if (storageOverride !== undefined) return storageOverride;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // SSR / private storage restriction
  }
  return null;
}

export function loadCityOrbitalCameraState(
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
): CityOrbitalCameraState {
  const storage = getSafeStorage(storageOverride);
  if (!storage) {
    return createDefaultCityOrbitalCameraState();
  }
  try {
    const raw = storage.getItem(getCityOrbitalCameraStorageKey(saveId));
    if (!raw) {
      return createDefaultCityOrbitalCameraState();
    }
    return sanitizeCityOrbitalCameraState(JSON.parse(raw));
  } catch {
    return createDefaultCityOrbitalCameraState();
  }
}

export function saveCityOrbitalCameraState(
  state: CityOrbitalCameraState,
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
  options?: { readonly emitEvent?: boolean },
): CityOrbitalCameraState {
  const clean = sanitizeCityOrbitalCameraState(state);
  const storage = getSafeStorage(storageOverride);
  if (storage) {
    try {
      storage.setItem(getCityOrbitalCameraStorageKey(saveId), JSON.stringify(clean));
    } catch {
      // Ignore quota errors gracefully
    }
  }
  if (options?.emitEvent !== false && typeof window !== 'undefined') {
    try {
      window.dispatchEvent(
        new CustomEvent(SKY_ISLAND_STATE_CHANGE_EVENT, {
          detail: {
            saveId: sanitizeSaveId(saveId),
            districtId: SKY_ISLAND_ORBITAL_CAMERA_DISTRICT_ID,
          },
        }),
      );
    } catch {
      // Ignore event dispatch failures in non-DOM runtimes
    }
  }
  return clean;
}

export function clearCityOrbitalCameraState(
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
): void {
  const storage = getSafeStorage(storageOverride);
  if (!storage) return;
  try {
    storage.removeItem(getCityOrbitalCameraStorageKey(saveId));
  } catch {
    // Ignore storage removal errors
  }
}

/**
 * Atomic construction of «دوربین مداری هوشمند شهر» (`city_orbital_camera`).
 * - Requires Phases 131–134 + Lv.4 main house.
 * - Preserves `schemaVersion: 2` and all unrelated save fields.
 * - Rejects duplicate builds, prerequisite/level locks, or insufficient resources with ZERO partial mutation.
 */
export function constructCityOrbitalCamera<TSave extends SkyIslandSaveLike>(
  save: TSave,
  existingCoreState?: SkyIslandCoreState | null,
  existingSatelliteState?: SatelliteIsletsState | null,
  existingDaylightState?: CityDaylightState | null,
  existingCloudsState?: StylizedSkyCloudsState | null,
  existingCameraState?: CityOrbitalCameraState | null,
  options?: { readonly nowIso?: string },
): CityOrbitalCameraConstructionResult<TSave> {
  const coreState = sanitizeSkyIslandCoreState(existingCoreState ?? save?.skyIslandCore);
  const satState = sanitizeSatelliteIsletsState(existingSatelliteState);
  const daylightState = sanitizeCityDaylightState(existingDaylightState);
  const cloudsState = sanitizeStylizedSkyCloudsState(existingCloudsState);
  const cameraState = sanitizeCityOrbitalCameraState(existingCameraState);
  const zeroCost: SkyIslandResourceCost = Object.freeze({ gold: 0, energy: 0, manaStones: 0 });

  const hasSatBuilt =
    satState.isConstructed || coreState.builtDistrictIds.includes(SKY_ISLAND_SATELLITE_DISTRICT_ID);
  const hasDaylightBuilt =
    daylightState.isConstructed ||
    coreState.builtDistrictIds.includes(SKY_ISLAND_DAYLIGHT_DISTRICT_ID);
  const hasCloudsBuilt =
    cloudsState.isConstructed || coreState.builtDistrictIds.includes(SKY_ISLAND_CLOUDS_DISTRICT_ID);

  if (
    cameraState.isConstructed ||
    coreState.builtDistrictIds.includes(SKY_ISLAND_ORBITAL_CAMERA_DISTRICT_ID)
  ) {
    const syncedCamera: CityOrbitalCameraState = cameraState.isConstructed
      ? cameraState
      : { ...cameraState, isConstructed: true };
    return {
      ok: false,
      reason: 'already_constructed',
      messageFa: 'دوربین مداری هوشمند شهر پیش‌تر پیرامون جزیره شناور فعال شده است.',
      save,
      coreState,
      orbitalCameraState: syncedCamera,
      deducted: zeroCost,
    };
  }

  if (!coreState.isConstructed) {
    return {
      ok: false,
      reason: 'core_required',
      messageFa: 'ابتدا باید لنگرگاه اتر و سیتادل معلق (مرحله ۱) را احداث کنید.',
      save,
      coreState,
      orbitalCameraState: cameraState,
      deducted: zeroCost,
    };
  }

  if (!hasSatBuilt) {
    return {
      ok: false,
      reason: 'satellites_required',
      messageFa: 'ابتدا باید جزایر اقماری و صخره‌های معلق (مرحله ۲) را مستقر کنید.',
      save,
      coreState,
      orbitalCameraState: cameraState,
      deducted: zeroCost,
    };
  }

  if (!hasDaylightBuilt) {
    return {
      ok: false,
      reason: 'daylight_required',
      messageFa: 'ابتدا باید نورپردازی روز روشن و گرم (مرحله ۳) را برپا کنید.',
      save,
      coreState,
      orbitalCameraState: cameraState,
      deducted: zeroCost,
    };
  }

  if (!hasCloudsBuilt) {
    return {
      ok: false,
      reason: 'clouds_required',
      messageFa:
        'برای فعال‌سازی دوربین مداری هوشمند شهر، ابتدا ابرهای استایلیزه و پس‌زمینه افق (مرحله ۴) را بگسترانید.',
      save,
      coreState,
      orbitalCameraState: cameraState,
      deducted: zeroCost,
    };
  }

  const mainHouseLevel = resolveMainHouseLevel(save);
  if (mainHouseLevel < SKY_ISLAND_ORBITAL_CAMERA_MIN_MAIN_HOUSE_LEVEL) {
    return {
      ok: false,
      reason: 'level_locked',
      messageFa: `برای فعال‌سازی دوربین مداری شهر، خانه اصلی باید دست‌کم در سطح ${SKY_ISLAND_ORBITAL_CAMERA_MIN_MAIN_HOUSE_LEVEL.toLocaleString('fa-IR')} باشد.`,
      save,
      coreState,
      orbitalCameraState: cameraState,
      deducted: zeroCost,
    };
  }

  const availableGold = resolveGold(save);
  if (availableGold < SKY_ISLAND_ORBITAL_CAMERA_COST.gold) {
    return {
      ok: false,
      reason: 'insufficient_gold',
      messageFa: `طلای خزانه کافی نیست (نیاز: ${SKY_ISLAND_ORBITAL_CAMERA_COST.gold.toLocaleString('fa-IR')} طلا).`,
      save,
      coreState,
      orbitalCameraState: cameraState,
      deducted: zeroCost,
    };
  }

  const availableEnergy = resolveEnergy(save);
  if (availableEnergy < SKY_ISLAND_ORBITAL_CAMERA_COST.energy) {
    return {
      ok: false,
      reason: 'insufficient_energy',
      messageFa: `انرژی سیاره کافی نیست (نیاز: ${SKY_ISLAND_ORBITAL_CAMERA_COST.energy.toLocaleString('fa-IR')} انرژی).`,
      save,
      coreState,
      orbitalCameraState: cameraState,
      deducted: zeroCost,
    };
  }

  const availableManaStones = resolveManaStones(save);
  if (availableManaStones < SKY_ISLAND_ORBITAL_CAMERA_COST.manaStones) {
    return {
      ok: false,
      reason: 'insufficient_mana_stones',
      messageFa: `سنگ مانا کافی نیست (نیاز: ${SKY_ISLAND_ORBITAL_CAMERA_COST.manaStones.toLocaleString('fa-IR')} سنگ مانا).`,
      save,
      coreState,
      orbitalCameraState: cameraState,
      deducted: zeroCost,
    };
  }

  const nowIso =
    typeof options?.nowIso === 'string' && options.nowIso.trim().length > 0
      ? options.nowIso.trim()
      : new Date().toISOString();

  const nextBuiltSet = new Set(coreState.builtDistrictIds);
  nextBuiltSet.add(SKY_ISLAND_CORE_DISTRICT_ID);
  nextBuiltSet.add(SKY_ISLAND_SATELLITE_DISTRICT_ID);
  nextBuiltSet.add(SKY_ISLAND_DAYLIGHT_DISTRICT_ID);
  nextBuiltSet.add(SKY_ISLAND_CLOUDS_DISTRICT_ID);
  nextBuiltSet.add(SKY_ISLAND_ORBITAL_CAMERA_DISTRICT_ID);

  const nextCoreState: SkyIslandCoreState = {
    ...coreState,
    builtDistrictIds: Array.from(nextBuiltSet),
  };

  const nextCameraState: CityOrbitalCameraState = {
    ...cameraState,
    isConstructed: true,
    lensCalibrationPercent: 100,
    constructedAtIso: nowIso,
  };

  const nextGold = Math.max(0, availableGold - SKY_ISLAND_ORBITAL_CAMERA_COST.gold);
  const nextEnergy = Math.max(0, availableEnergy - SKY_ISLAND_ORBITAL_CAMERA_COST.energy);
  const nextManaStones = Math.max(
    0,
    availableManaStones - SKY_ISLAND_ORBITAL_CAMERA_COST.manaStones,
  );

  const nextSave: TSave = {
    ...save,
    schemaVersion: save.schemaVersion === 2 ? 2 : (save.schemaVersion ?? 2),
    gold: nextGold,
    ...(typeof save.manaStones === 'number' ? { manaStones: nextManaStones } : {}),
    shopInventory: save.shopInventory
      ? { ...save.shopInventory, manaStones: nextManaStones }
      : { manaStones: nextManaStones },
    ...(save.planet
      ? {
          planet: {
            ...save.planet,
            resources: {
              ...(save.planet.resources ?? {}),
              energy: nextEnergy,
            },
          },
        }
      : {}),
    skyIslandCore: nextCoreState,
  };

  return {
    ok: true,
    reason: 'constructed',
    messageFa: 'دوربین مداری هوشمند شهر فعال شد و موج نخست جزیره شناور به کمال رسید!',
    save: nextSave,
    coreState: nextCoreState,
    orbitalCameraState: nextCameraState,
    deducted: SKY_ISLAND_ORBITAL_CAMERA_COST,
  };
}

export function setCityOrbitalCameraMode(
  state: CityOrbitalCameraState | null | undefined,
  mode: CityOrbitalCameraMode,
): CityOrbitalCameraState {
  const clean = sanitizeCityOrbitalCameraState(state);
  const safeMode = resolveOrbitalCameraMode(mode);
  if (clean.cameraMode === safeMode) {
    return clean;
  }
  return {
    ...clean,
    cameraMode: safeMode,
  };
}

export function calibrateCityOrbitalCamera(
  state: CityOrbitalCameraState | null | undefined,
  options?: { readonly nowIso?: string },
): CityOrbitalCameraState {
  const clean = sanitizeCityOrbitalCameraState(state);
  if (!clean.isConstructed) {
    return clean;
  }
  const nowIso =
    typeof options?.nowIso === 'string' && options.nowIso.trim().length > 0
      ? options.nowIso.trim()
      : new Date().toISOString();
  return {
    ...clean,
    lensCalibrationPercent: 100,
    lastCalibratedAtIso: nowIso,
    totalCalibrations: clean.totalCalibrations + 1,
  };
}

export function advanceCityOrbitalCameraTick(
  state: CityOrbitalCameraState | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
): CityOrbitalCameraState {
  const clean = sanitizeCityOrbitalCameraState(state);
  if (!clean.isConstructed) {
    return clean;
  }
  const safeCore = coreState ? sanitizeSkyIslandCoreState(coreState) : null;
  if (safeCore && !safeCore.isConstructed) {
    return clean;
  }
  const safeSat = satelliteState ? sanitizeSatelliteIsletsState(satelliteState) : null;
  const hasSatInCore = Boolean(
    safeCore?.builtDistrictIds.includes(SKY_ISLAND_SATELLITE_DISTRICT_ID),
  );
  if (safeSat && !safeSat.isConstructed && !hasSatInCore) {
    return clean;
  }
  const safeDaylight = daylightState ? sanitizeCityDaylightState(daylightState) : null;
  const hasDaylightInCore = Boolean(
    safeCore?.builtDistrictIds.includes(SKY_ISLAND_DAYLIGHT_DISTRICT_ID),
  );
  if (safeDaylight && !safeDaylight.isConstructed && !hasDaylightInCore) {
    return clean;
  }
  const safeClouds = cloudsState ? sanitizeStylizedSkyCloudsState(cloudsState) : null;
  const hasCloudsInCore = Boolean(
    safeCore?.builtDistrictIds.includes(SKY_ISLAND_CLOUDS_DISTRICT_ID),
  );
  if (safeClouds && !safeClouds.isConstructed && !hasCloudsInCore) {
    return clean;
  }

  const preset = CITY_ORBITAL_CAMERA_MODE_PRESETS[clean.cameraMode];
  const nextCalibration = Math.round(
    clampFinite(clean.lensCalibrationPercent + preset.calibrationDeltaPerTick, 0, 100, 100),
  );
  return {
    ...clean,
    lensCalibrationPercent: nextCalibration,
    ticksElapsed: clean.ticksElapsed + 1,
  };
}

export function createCityOrbitalCameraSnapshotBuffer(): CityOrbitalCameraSnapshot {
  const def = CITY_ORBITAL_CAMERA_MODE_PRESETS.panoramic_trade_orbit;
  return {
    isConstructed: false,
    isCoreReady: false,
    isSatellitesReady: false,
    isDaylightReady: false,
    isCloudsReady: false,
    isUnlockedByLevel: false,
    canConstructNow: false,
    cameraMode: def.id,
    modeTitleFa: def.titleFa,
    modeShortLabelFa: def.shortLabelFa,
    focusTargetId: def.focusTargetId,
    focusTargetLabelFa: def.focusTargetLabelFa,
    lensCalibrationPercent: 100,
    needsCalibration: false,
    isCriticalCalibration: false,
    synergyTier: 'none',
    synergyActive: false,
    synergyMatchCount: 0,
    synergyWithCore: false,
    synergyWithSatellites: false,
    synergyWithDaylight: false,
    synergyWithClouds: false,
    synergyLabelFa: def.fullSynergyLabelFa,
    synergyMultiplier: 1,
    efficiencyFactor: 0,
    calibrationEfficiencyFactor: 1,
    coreStabilityCouplingFactor: 1,
    satelliteTetherCouplingFactor: 1,
    daylightClarityCouplingFactor: 1,
    cloudsHarmonyCouplingFactor: 1,
    energyBonusRatio: 0,
    energyBonusPercent: 0,
    tradeBonusRatio: 0,
    tradeBonusPercent: 0,
    wisdomBonusRatio: 0,
    wisdomBonusPercent: 0,
    resilienceBonusRatio: 0,
    resilienceBonusPercent: 0,
    calibrationDeltaPerTick: 0,
    orbitRadiusMeters: def.orbitRadiusMeters,
    zoomMinMeters: def.zoomMinMeters,
    zoomMaxMeters: def.zoomMaxMeters,
    elevationDeg: def.elevationDeg,
    fovDeg: def.fovDeg,
    orbitSpeedRadPerSec: def.orbitSpeedRadPerSec,
    activeBeaconCount: 0,
  };
}

/**
 * STRICT Zero-Allocation snapshot computation for Phase 135.
 * Mutates `out` in place with zero heap allocations.
 */
export function computeCityOrbitalCameraSnapshotInto(
  out: CityOrbitalCameraSnapshot,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
): CityOrbitalCameraSnapshot {
  const mainHouseLevel = resolveMainHouseLevel(save);
  const srcCore = coreState ?? save?.skyIslandCore ?? null;

  let isCoreReady = false;
  let coreAltitude: SkyIslandAltitudeMode = 'cloud_trade_lane';
  let coreStability = 100;
  let hasSatInCoreList = false;
  let hasDaylightInCoreList = false;
  let hasCloudsInCoreList = false;
  let hasCameraInCoreList = false;

  if (srcCore && typeof srcCore === 'object') {
    const rawBuilt = srcCore.builtDistrictIds;
    let hasCoreInList = false;
    if (Array.isArray(rawBuilt)) {
      for (let i = 0; i < rawBuilt.length; i += 1) {
        const entry = rawBuilt[i];
        if (entry === SKY_ISLAND_CORE_DISTRICT_ID) {
          hasCoreInList = true;
        } else if (entry === SKY_ISLAND_SATELLITE_DISTRICT_ID) {
          hasSatInCoreList = true;
        } else if (entry === SKY_ISLAND_DAYLIGHT_DISTRICT_ID) {
          hasDaylightInCoreList = true;
        } else if (entry === SKY_ISLAND_CLOUDS_DISTRICT_ID) {
          hasCloudsInCoreList = true;
        } else if (entry === SKY_ISLAND_ORBITAL_CAMERA_DISTRICT_ID) {
          hasCameraInCoreList = true;
        }
      }
    }
    isCoreReady = Boolean(srcCore.isConstructed || hasCoreInList);
    const rawAlt = srcCore.altitudeMode;
    if (
      rawAlt === 'cloud_trade_lane' ||
      rawAlt === 'high_aether_harvest' ||
      rawAlt === 'low_canopy_shelter'
    ) {
      coreAltitude = rawAlt;
    }
    coreStability = Math.round(clampFinite(srcCore.aetherStabilityPercent, 0, 100, 100));
  }

  let isSatellitesReady = hasSatInCoreList;
  let satMode: SatelliteIsletsMode = 'solar_relay_array';
  let satTether = 100;
  if (satelliteState && typeof satelliteState === 'object') {
    if (satelliteState.isConstructed) {
      isSatellitesReady = true;
    }
    const rawSatMode = satelliteState.clusterMode;
    if (
      rawSatMode === 'solar_relay_array' ||
      rawSatMode === 'statue_sanctuary_ring' ||
      rawSatMode === 'anchor_quarry_drift'
    ) {
      satMode = rawSatMode;
    }
    satTether = Math.round(clampFinite(satelliteState.tetherIntegrityPercent, 0, 100, 100));
  }
  isSatellitesReady = isSatellitesReady && isCoreReady;

  let isDaylightReady = hasDaylightInCoreList;
  let daylightMode: CityDaylightMode = 'golden_meridian';
  let daylightClarity = 100;
  if (daylightState && typeof daylightState === 'object') {
    if (daylightState.isConstructed) {
      isDaylightReady = true;
    }
    const rawDayMode = daylightState.daylightMode;
    if (
      rawDayMode === 'golden_meridian' ||
      rawDayMode === 'radiant_zenith' ||
      rawDayMode === 'amber_dawn_calm'
    ) {
      daylightMode = rawDayMode;
    }
    daylightClarity = Math.round(clampFinite(daylightState.mirrorClarityPercent, 0, 100, 100));
  }
  isDaylightReady = isDaylightReady && isCoreReady && isSatellitesReady;

  let isCloudsReady = hasCloudsInCoreList;
  let cloudsMode: StylizedSkyCloudsMode = 'cirrus_trade_veil';
  let cloudsHarmony = 100;
  if (cloudsState && typeof cloudsState === 'object') {
    if (cloudsState.isConstructed) {
      isCloudsReady = true;
    }
    const rawCloudsMode = cloudsState.cloudsMode;
    if (
      rawCloudsMode === 'cirrus_trade_veil' ||
      rawCloudsMode === 'prism_mist_canopy' ||
      rawCloudsMode === 'velvet_horizon_calm'
    ) {
      cloudsMode = rawCloudsMode;
    }
    cloudsHarmony = Math.round(clampFinite(cloudsState.cloudHarmonyPercent, 0, 100, 100));
  }
  isCloudsReady = isCloudsReady && isCoreReady && isSatellitesReady && isDaylightReady;

  let isConstructed = hasCameraInCoreList;
  let cameraMode: CityOrbitalCameraMode = 'panoramic_trade_orbit';
  let calibration = 100;
  if (cameraState && typeof cameraState === 'object') {
    if (cameraState.isConstructed) {
      isConstructed = true;
    }
    cameraMode = resolveOrbitalCameraMode(cameraState.cameraMode);
    calibration = Math.round(clampFinite(cameraState.lensCalibrationPercent, 0, 100, 100));
  }

  const preset = CITY_ORBITAL_CAMERA_MODE_PRESETS[cameraMode];
  const isUnlockedByLevel = mainHouseLevel >= SKY_ISLAND_ORBITAL_CAMERA_MIN_MAIN_HOUSE_LEVEL;
  const hasResources =
    resolveGold(save) >= SKY_ISLAND_ORBITAL_CAMERA_COST.gold &&
    resolveEnergy(save) >= SKY_ISLAND_ORBITAL_CAMERA_COST.energy &&
    resolveManaStones(save) >= SKY_ISLAND_ORBITAL_CAMERA_COST.manaStones;

  out.isConstructed =
    isConstructed && isCoreReady && isSatellitesReady && isDaylightReady && isCloudsReady;
  out.isCoreReady = isCoreReady;
  out.isSatellitesReady = isSatellitesReady;
  out.isDaylightReady = isDaylightReady;
  out.isCloudsReady = isCloudsReady;
  out.isUnlockedByLevel = isUnlockedByLevel;
  out.canConstructNow =
    !out.isConstructed &&
    isCoreReady &&
    isSatellitesReady &&
    isDaylightReady &&
    isCloudsReady &&
    isUnlockedByLevel &&
    hasResources;
  out.cameraMode = cameraMode;
  out.modeTitleFa = preset.titleFa;
  out.modeShortLabelFa = preset.shortLabelFa;
  out.focusTargetId = preset.focusTargetId;
  out.focusTargetLabelFa = preset.focusTargetLabelFa;
  out.lensCalibrationPercent = calibration;
  out.orbitRadiusMeters = preset.orbitRadiusMeters;
  out.zoomMinMeters = preset.zoomMinMeters;
  out.zoomMaxMeters = preset.zoomMaxMeters;
  out.elevationDeg = preset.elevationDeg;
  out.fovDeg = preset.fovDeg;
  out.orbitSpeedRadPerSec = preset.orbitSpeedRadPerSec;

  if (!out.isConstructed) {
    out.needsCalibration = false;
    out.isCriticalCalibration = false;
    out.synergyTier = 'none';
    out.synergyActive = false;
    out.synergyMatchCount = 0;
    out.synergyWithCore = false;
    out.synergyWithSatellites = false;
    out.synergyWithDaylight = false;
    out.synergyWithClouds = false;
    out.synergyLabelFa = preset.fullSynergyLabelFa;
    out.synergyMultiplier = 1;
    out.efficiencyFactor = 0;
    out.calibrationEfficiencyFactor = 1;
    out.coreStabilityCouplingFactor = 1;
    out.satelliteTetherCouplingFactor = 1;
    out.daylightClarityCouplingFactor = 1;
    out.cloudsHarmonyCouplingFactor = 1;
    out.energyBonusRatio = 0;
    out.energyBonusPercent = 0;
    out.tradeBonusRatio = 0;
    out.tradeBonusPercent = 0;
    out.wisdomBonusRatio = 0;
    out.wisdomBonusPercent = 0;
    out.resilienceBonusRatio = 0;
    out.resilienceBonusPercent = 0;
    out.calibrationDeltaPerTick = 0;
    out.activeBeaconCount = 0;
    return out;
  }

  const floor = SKY_ISLAND_ORBITAL_CAMERA_MIN_EFFICIENCY_FLOOR;
  const calEff = clampFinite(floor + (1 - floor) * (calibration * 0.01), floor, 1, 1);
  const coreCoupling = clampFinite(floor + (1 - floor) * (coreStability * 0.01), floor, 1, 1);
  const satCoupling = clampFinite(floor + (1 - floor) * (satTether * 0.01), floor, 1, 1);
  const dayCoupling = clampFinite(floor + (1 - floor) * (daylightClarity * 0.01), floor, 1, 1);
  const cloudsCoupling = clampFinite(floor + (1 - floor) * (cloudsHarmony * 0.01), floor, 1, 1);
  // Weighted 5-layer coupling strictly clamped to [0.6, 1.0] (zero soft-lock even at 0% everywhere)
  const combinedEff = clampFinite(
    calEff * 0.4 +
      coreCoupling * 0.16 +
      satCoupling * 0.15 +
      dayCoupling * 0.15 +
      cloudsCoupling * 0.14,
    floor,
    1,
    1,
  );

  const synergyWithCore = coreAltitude === preset.synergyAltitudeMode;
  const synergyWithSatellites = satMode === preset.synergySatelliteMode;
  const synergyWithDaylight = daylightMode === preset.synergyDaylightMode;
  const synergyWithClouds = cloudsMode === preset.synergyCloudsMode;
  const matchCount =
    (synergyWithCore ? 1 : 0) +
    (synergyWithSatellites ? 1 : 0) +
    (synergyWithDaylight ? 1 : 0) +
    (synergyWithClouds ? 1 : 0);

  let synergyTier: CityOrbitalSynergyTier = 'none';
  let synergyMultiplier = 1;
  let synergyLabelFa = preset.fullSynergyLabelFa;

  if (matchCount === 4) {
    synergyTier = 'quintuple';
    synergyMultiplier = SKY_ISLAND_ORBITAL_QUINTUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = preset.fullSynergyLabelFa;
  } else if (matchCount === 3) {
    synergyTier = 'quadruple';
    synergyMultiplier = SKY_ISLAND_ORBITAL_QUADRUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی چهارگانه مدار جزیره';
  } else if (matchCount === 2) {
    synergyTier = 'triple';
    synergyMultiplier = SKY_ISLAND_ORBITAL_TRIPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی سه‌گانه پایش هوایی';
  } else if (matchCount === 1) {
    synergyTier = 'double';
    synergyMultiplier = SKY_ISLAND_ORBITAL_DOUBLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = synergyWithClouds
      ? 'هم‌افزایی دوگانه با ابرهای افق'
      : synergyWithDaylight
        ? 'هم‌افزایی دوگانه با نورپردازی روز'
        : synergyWithSatellites
          ? 'هم‌افزایی دوگانه با جزایر اقماری'
          : 'هم‌افزایی دوگانه با لنگرگاه اتر';
  }

  const totalFactor = combinedEff * synergyMultiplier;
  const energyRatio = preset.energyBonusRatio * totalFactor;
  const tradeRatio = preset.tradeBonusRatio * totalFactor;
  const wisdomRatio = preset.wisdomBonusRatio * totalFactor;
  const resilienceRatio = preset.resilienceBonusRatio * totalFactor;

  out.needsCalibration = calibration < 100;
  out.isCriticalCalibration = calibration <= SKY_ISLAND_STABILITY_WARNING_THRESHOLD;
  out.synergyTier = synergyTier;
  out.synergyActive = synergyTier !== 'none';
  out.synergyMatchCount = matchCount;
  out.synergyWithCore = synergyWithCore;
  out.synergyWithSatellites = synergyWithSatellites;
  out.synergyWithDaylight = synergyWithDaylight;
  out.synergyWithClouds = synergyWithClouds;
  out.synergyLabelFa = synergyLabelFa;
  out.synergyMultiplier = synergyMultiplier;
  out.efficiencyFactor = combinedEff;
  out.calibrationEfficiencyFactor = calEff;
  out.coreStabilityCouplingFactor = coreCoupling;
  out.satelliteTetherCouplingFactor = satCoupling;
  out.daylightClarityCouplingFactor = dayCoupling;
  out.cloudsHarmonyCouplingFactor = cloudsCoupling;
  out.energyBonusRatio = energyRatio;
  out.energyBonusPercent = Math.round(energyRatio * 100);
  out.tradeBonusRatio = tradeRatio;
  out.tradeBonusPercent = Math.round(tradeRatio * 100);
  out.wisdomBonusRatio = wisdomRatio;
  out.wisdomBonusPercent = Math.round(wisdomRatio * 100);
  out.resilienceBonusRatio = resilienceRatio;
  out.resilienceBonusPercent = Math.round(resilienceRatio * 100);
  out.calibrationDeltaPerTick = preset.calibrationDeltaPerTick;
  out.activeBeaconCount = CITY_ORBITAL_BEACON_ANCHORS.length;
  return out;
}

export function computeCityOrbitalCameraSnapshot(
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
): CityOrbitalCameraSnapshot {
  return computeCityOrbitalCameraSnapshotInto(
    createCityOrbitalCameraSnapshotBuffer(),
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
    cameraState,
  );
}

// Reusable scratch buffer for synchronous scalar bonus helpers (zero per-call alloc)
const _orbitalBonusScratch = createCityOrbitalCameraSnapshotBuffer();

function applyRatioBonusSafely(baseValue: number, ratio: number): number {
  const safeBase = safeNonNegativeFinite(baseValue, 0);
  if (safeBase === 0) return 0;
  const safeRatio = clampFinite(ratio, 0, 2, 0);
  return safeBase * (1 + safeRatio);
}

export function applyCityOrbitalCameraEnergyBonus(
  baseEnergy: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
): number {
  const snap = computeCityOrbitalCameraSnapshotInto(
    _orbitalBonusScratch,
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
    cameraState,
  );
  return applyRatioBonusSafely(baseEnergy, snap.isConstructed ? snap.energyBonusRatio : 0);
}

export function applyCityOrbitalCameraTradeBonus(
  baseTradeGold: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
): number {
  const snap = computeCityOrbitalCameraSnapshotInto(
    _orbitalBonusScratch,
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
    cameraState,
  );
  return applyRatioBonusSafely(baseTradeGold, snap.isConstructed ? snap.tradeBonusRatio : 0);
}

export function applyCityOrbitalCameraWisdomBonus(
  baseWisdom: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
): number {
  const snap = computeCityOrbitalCameraSnapshotInto(
    _orbitalBonusScratch,
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
    cameraState,
  );
  return applyRatioBonusSafely(baseWisdom, snap.isConstructed ? snap.wisdomBonusRatio : 0);
}

export interface CityOrbitalCameraRenderGuardInput {
  readonly isCoreConstructed: boolean;
  readonly isSatellitesConstructed: boolean;
  readonly isDaylightConstructed: boolean;
  readonly isCloudsConstructed: boolean;
  readonly isOrbitalCameraConstructed: boolean;
  readonly mainHouseLevel?: number | null;
  readonly isHellModeActive?: boolean;
  readonly isUnderwater?: boolean;
}

/**
 * Ensures 0 extra Draw Calls before Phases 131–135 are constructed, at Lv.1, or in Hell / Underwater.
 */
export function shouldRenderCityOrbitalCamera3D(
  input: CityOrbitalCameraRenderGuardInput,
): boolean {
  if (
    !input ||
    !input.isCoreConstructed ||
    !input.isSatellitesConstructed ||
    !input.isDaylightConstructed ||
    !input.isCloudsConstructed ||
    !input.isOrbitalCameraConstructed
  ) {
    return false;
  }
  if (input.isHellModeActive || input.isUnderwater) return false;
  const safeLevel = clampFinite(input.mainHouseLevel, 1, 999, 1);
  return safeLevel >= SKY_ISLAND_ORBITAL_CAMERA_MIN_MAIN_HOUSE_LEVEL;
}
