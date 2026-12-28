/**
 * @file centralCanalMesh.ts
 * @description Pure, deterministic, Zero-Allocation engine for Roadmap 4
 * «شهر جزیره شناور / Sky Island Civilization» — Phase 6/50 (Global Phase 136/200, 68.0% — Wave 2 Launch).
 *
 * Aligns 100% with `docs/roadmaps/04-floating-city.md` (Wave 2, Phase 6: `centralCanalMesh.ts`):
 * «هندسه کانال حلقوی مرکزی» — حفر و شکل‌دهی کانال آب فیروزه‌ای دور میدان مرکزی با لبه‌های سنگی تراش‌خورده.
 *
 * Architectural Guarantees:
 * - Zero side effects on import; zero mandatory window/document/WebGL dependencies.
 * - Isolated under `src/utils/skyIsland/` (lazy `feature-sky-island` chunk; 0 impact on `index-*.js`).
 * - Strict `schemaVersion: 2` preservation and `saveId`-scoped storage isolation.
 * - Backward-compatible with Wave 1 saves (Phases 131–135 without canal state hydrate cleanly as unbuilt).
 * - Requires all 5 Wave-1 phases (`aether_citadel_core`, `satellite_islets_cluster`,
 *   `city_daylight_rig`, `stylized_sky_clouds`, `city_orbital_camera`) + Lv.4 main house.
 * - Sextuple Wave-2↔Wave-1 synergy coupling across all 6 active layers:
 *   1 match = ×1.10 (`double`), 2 matches = ×1.20 (`triple`),
 *   3 matches = ×1.30 (`quadruple`), 4 matches = ×1.40 (`quintuple`),
 *   5 matches = ×1.52 (`sextuple`).
 * - Anti soft-lock guarantee: efficiency factor never drops below `0.6` when constructed.
 * - Strict Zero-Allocation hot paths via `computeCentralCanalSnapshotInto`,
 *   `computeCentralCanalGeometrySpecInto`, and `computeCentralCanalShimmerInto`.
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
import {
  SKY_ISLAND_ORBITAL_CAMERA_DISTRICT_ID,
  sanitizeCityOrbitalCameraState,
  type CityOrbitalCameraMode,
  type CityOrbitalCameraState,
} from './cityOrbitalCamera';

export const SKY_ISLAND_CENTRAL_CANAL_DISTRICT_ID = 'central_turquoise_canal' as const;
export const SKY_ISLAND_CENTRAL_CANAL_STORAGE_PREFIX = 'takvin_sky_island_central_canal_v1_' as const;
export const SKY_ISLAND_CENTRAL_CANAL_MIN_MAIN_HOUSE_LEVEL = SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL;
export const SKY_ISLAND_CENTRAL_CANAL_MIN_EFFICIENCY_FLOOR = SKY_ISLAND_MIN_EFFICIENCY_FLOOR;

export const SKY_ISLAND_CANAL_DOUBLE_SYNERGY_MULTIPLIER = 1.1 as const;
export const SKY_ISLAND_CANAL_TRIPLE_SYNERGY_MULTIPLIER = 1.2 as const;
export const SKY_ISLAND_CANAL_QUADRUPLE_SYNERGY_MULTIPLIER = 1.3 as const;
export const SKY_ISLAND_CANAL_QUINTUPLE_SYNERGY_MULTIPLIER = 1.4 as const;
export const SKY_ISLAND_CANAL_SEXTUPLE_SYNERGY_MULTIPLIER = 1.52 as const;

export const CENTRAL_CANAL_BASE_RADIUS_METERS = 10.6 as const;
export const CENTRAL_CANAL_COPING_SEGMENT_COUNT = 12 as const;
export const CENTRAL_CANAL_SLUICE_GATE_COUNT = 4 as const;

export type CentralCanalMode =
  | 'azure_ring_circulation'
  | 'deep_basin_turbine'
  | 'tranquil_mirror_moat';

export type CentralCanalSynergyTier =
  | 'none'
  | 'double'
  | 'triple'
  | 'quadruple'
  | 'quintuple'
  | 'sextuple';

export const SKY_ISLAND_CENTRAL_CANAL_COST: Readonly<SkyIslandResourceCost> = Object.freeze({
  gold: 380,
  energy: 230,
  manaStones: 3,
});

export interface CentralCanalModePreset {
  readonly id: CentralCanalMode;
  readonly titleFa: string;
  readonly shortLabelFa: string;
  readonly descriptionFa: string;
  readonly synergyAltitudeMode: SkyIslandAltitudeMode;
  readonly synergySatelliteMode: SatelliteIsletsMode;
  readonly synergyDaylightMode: CityDaylightMode;
  readonly synergyCloudsMode: StylizedSkyCloudsMode;
  readonly synergyCameraMode: CityOrbitalCameraMode;
  readonly fullSynergyLabelFa: string;
  readonly energyBonusRatio: number;
  readonly tradeBonusRatio: number;
  readonly wisdomBonusRatio: number;
  readonly resilienceBonusRatio: number;
  /** Signed carved-stone canal seal delta per tick (negative = seepage/wear, positive = restoration). */
  readonly stoneSealDeltaPerTick: number;
  readonly canalWidthMeters: number;
  readonly basinDepthMeters: number;
  readonly rimHeightMeters: number;
  readonly waterFlowSpeed: number;
  readonly waterTintHex: string;
  readonly rimStoneTintHex: string;
  readonly glowEmissiveHex: string;
}

export const CENTRAL_CANAL_MODE_PRESETS: Readonly<
  Record<CentralCanalMode, CentralCanalModePreset>
> = Object.freeze({
  azure_ring_circulation: Object.freeze({
    id: 'azure_ring_circulation',
    titleFa: 'گردش فیروزه‌ای متعادل',
    shortLabelFa: 'گردش فیروزه‌ای',
    descriptionFa:
      'جریان پیوسته آب فیروزه‌ای گرد میدان مرکزی با رشد متوازن بازرگانی، خرد و فرسایش آرام بندکشی سنگی.',
    synergyAltitudeMode: 'cloud_trade_lane',
    synergySatelliteMode: 'anchor_quarry_drift',
    synergyDaylightMode: 'golden_meridian',
    synergyCloudsMode: 'cirrus_trade_veil',
    synergyCameraMode: 'panoramic_trade_orbit',
    fullSynergyLabelFa: 'هم‌افزایی شش‌گانه کانال و موج نخست',
    energyBonusRatio: 0.1,
    tradeBonusRatio: 0.22,
    wisdomBonusRatio: 0.14,
    resilienceBonusRatio: 0.04,
    stoneSealDeltaPerTick: -2,
    canalWidthMeters: 1.75,
    basinDepthMeters: 0.62,
    rimHeightMeters: 0.34,
    waterFlowSpeed: 0.9,
    waterTintHex: '#06b6d4',
    rimStoneTintHex: '#e2e8f0',
    glowEmissiveHex: '#22d3ee',
  }),
  deep_basin_turbine: Object.freeze({
    id: 'deep_basin_turbine',
    titleFa: 'آبراه عمیق و گرداب نیرو',
    shortLabelFa: 'آبراه نیرو',
    descriptionFa:
      'تعمیر بستر و تعمیق آبراه حلقوی برای جهش انرژی آبی و دانش مهندسی با فشار بیشتر بر دیواره‌های سنگی.',
    synergyAltitudeMode: 'high_aether_harvest',
    synergySatelliteMode: 'solar_relay_array',
    synergyDaylightMode: 'radiant_zenith',
    synergyCloudsMode: 'prism_mist_canopy',
    synergyCameraMode: 'survey_zenith_focus',
    fullSynergyLabelFa: 'هم‌افزایی شش‌گانه توربین فیروزه‌ای',
    energyBonusRatio: 0.3,
    tradeBonusRatio: 0.08,
    wisdomBonusRatio: 0.2,
    resilienceBonusRatio: 0,
    stoneSealDeltaPerTick: -5,
    canalWidthMeters: 2.05,
    basinDepthMeters: 0.85,
    rimHeightMeters: 0.42,
    waterFlowSpeed: 1.55,
    waterTintHex: '#0284c7',
    rimStoneTintHex: '#cbd5e1',
    glowEmissiveHex: '#38bdf8',
  }),
  tranquil_mirror_moat: Object.freeze({
    id: 'tranquil_mirror_moat',
    titleFa: 'خندق آینه‌ای و ترمیم سنگ‌فرش',
    shortLabelFa: 'خندق آینه‌ای',
    descriptionFa:
      'آرام‌سازی جریان آب برای درخشش آینه‌ای، بازیابی خودکار بندکشی سنگی و افزایش آرامش شهروندان.',
    synergyAltitudeMode: 'low_canopy_shelter',
    synergySatelliteMode: 'statue_sanctuary_ring',
    synergyDaylightMode: 'amber_dawn_calm',
    synergyCloudsMode: 'velvet_horizon_calm',
    synergyCameraMode: 'serene_glide_overview',
    fullSynergyLabelFa: 'هم‌افزایی شش‌گانه حریم آینه‌ای',
    energyBonusRatio: 0,
    tradeBonusRatio: 0.08,
    wisdomBonusRatio: 0.16,
    resilienceBonusRatio: 0.24,
    stoneSealDeltaPerTick: 4,
    canalWidthMeters: 1.55,
    basinDepthMeters: 0.48,
    rimHeightMeters: 0.3,
    waterFlowSpeed: 0.45,
    waterTintHex: '#14b8a6',
    rimStoneTintHex: '#f1f5f9',
    glowEmissiveHex: '#5eead4',
  }),
});

export const CENTRAL_CANAL_MODE_ORDER: readonly CentralCanalMode[] = Object.freeze([
  'azure_ring_circulation',
  'deep_basin_turbine',
  'tranquil_mirror_moat',
]);

export interface CentralCanalGeometrySpecOut {
  centerRadiusMeters: number;
  innerRimRadiusMeters: number;
  outerRimRadiusMeters: number;
  canalWidthMeters: number;
  basinDepthMeters: number;
  rimHeightMeters: number;
  waterSurfaceY: number;
  basinFloorY: number;
  copingSegments: number;
  sluiceGates: number;
}

export function createCentralCanalGeometrySpecBuffer(): CentralCanalGeometrySpecOut {
  const def = CENTRAL_CANAL_MODE_PRESETS.azure_ring_circulation;
  return {
    centerRadiusMeters: CENTRAL_CANAL_BASE_RADIUS_METERS,
    innerRimRadiusMeters: CENTRAL_CANAL_BASE_RADIUS_METERS - def.canalWidthMeters * 0.5,
    outerRimRadiusMeters: CENTRAL_CANAL_BASE_RADIUS_METERS + def.canalWidthMeters * 0.5,
    canalWidthMeters: def.canalWidthMeters,
    basinDepthMeters: def.basinDepthMeters,
    rimHeightMeters: def.rimHeightMeters,
    waterSurfaceY: 2.04,
    basinFloorY: 1.84,
    copingSegments: CENTRAL_CANAL_COPING_SEGMENT_COUNT,
    sluiceGates: CENTRAL_CANAL_SLUICE_GATE_COUNT,
  };
}

/**
 * STRICT Zero-Allocation carved canal ring geometry dimensions per active mode.
 */
export function computeCentralCanalGeometrySpecInto(
  out: CentralCanalGeometrySpecOut,
  mode: CentralCanalMode | null | undefined,
): CentralCanalGeometrySpecOut {
  const preset = CENTRAL_CANAL_MODE_PRESETS[resolveCentralCanalMode(mode)];
  const halfWidth = preset.canalWidthMeters * 0.5;
  out.centerRadiusMeters = CENTRAL_CANAL_BASE_RADIUS_METERS;
  out.innerRimRadiusMeters = CENTRAL_CANAL_BASE_RADIUS_METERS - halfWidth;
  out.outerRimRadiusMeters = CENTRAL_CANAL_BASE_RADIUS_METERS + halfWidth;
  out.canalWidthMeters = preset.canalWidthMeters;
  out.basinDepthMeters = preset.basinDepthMeters;
  out.rimHeightMeters = preset.rimHeightMeters;
  // Keeps water surface strictly above emerald plateau top (y = 1.80) for zero Z-fighting
  out.basinFloorY = 1.84;
  out.waterSurfaceY = 1.84 + preset.basinDepthMeters * 0.34;
  out.copingSegments = CENTRAL_CANAL_COPING_SEGMENT_COUNT;
  out.sluiceGates = CENTRAL_CANAL_SLUICE_GATE_COUNT;
  return out;
}

export interface CentralCanalShimmerOut {
  waterOffsetY: number;
  emissiveIntensity: number;
  flowPhaseRad: number;
}

export function createCentralCanalShimmerBuffer(): CentralCanalShimmerOut {
  return { waterOffsetY: 0, emissiveIntensity: 0.22, flowPhaseRad: 0 };
}

/**
 * STRICT Zero-Allocation per-frame shimmer & seal-clarity modulation for the canal mesh.
 * Completely halted (offset = 0, flowPhase = 0) when `reducedMotion` is true.
 */
export function computeCentralCanalShimmerInto(
  out: CentralCanalShimmerOut,
  mode: CentralCanalMode | null | undefined,
  stoneSealPercent: number,
  nightIntensity: number,
  elapsedTimeSeconds: number,
  reducedMotion = false,
): CentralCanalShimmerOut {
  const preset = CENTRAL_CANAL_MODE_PRESETS[resolveCentralCanalMode(mode)];
  const safeSeal = clampFinite(stoneSealPercent, 0, 100, 100) * 0.01;
  const safeNight = clampFinite(nightIntensity, 0, 1, 0);
  const t =
    !reducedMotion && Number.isFinite(elapsedTimeSeconds) && elapsedTimeSeconds >= 0
      ? elapsedTimeSeconds
      : 0;

  const twoPi = Math.PI * 2;
  const rawPhase = (t * preset.waterFlowSpeed) % twoPi;
  out.flowPhaseRad = rawPhase < 0 ? rawPhase + twoPi : rawPhase;
  out.waterOffsetY = reducedMotion ? 0 : Math.sin(t * preset.waterFlowSpeed * 1.4) * 0.025;
  const baseGlow = 0.16 + safeNight * 0.36;
  const pulse = reducedMotion ? 0 : (Math.sin(t * preset.waterFlowSpeed * 2.1) * 0.5 + 0.5) * 0.08;
  out.emissiveIntensity = clampFinite((baseGlow + pulse) * (0.45 + 0.55 * safeSeal), 0.08, 0.72, 0.2);
  return out;
}

export interface CentralCanalState {
  isConstructed: boolean;
  canalMode: CentralCanalMode;
  /** Carved-stone masonry & water-seal integrity from 0 to 100 (default 100). */
  stoneSealPercent: number;
  constructedAtIso: string | null;
  lastRestoredAtIso: string | null;
  totalRestorations: number;
  ticksElapsed: number;
}

export interface CentralCanalSnapshot {
  isConstructed: boolean;
  isWave1Complete: boolean;
  isCoreReady: boolean;
  isSatellitesReady: boolean;
  isDaylightReady: boolean;
  isCloudsReady: boolean;
  isOrbitalCameraReady: boolean;
  isUnlockedByLevel: boolean;
  canConstructNow: boolean;
  canalMode: CentralCanalMode;
  modeTitleFa: string;
  modeShortLabelFa: string;
  stoneSealPercent: number;
  needsSealRepair: boolean;
  isCriticalSeal: boolean;
  synergyTier: CentralCanalSynergyTier;
  synergyActive: boolean;
  synergyMatchCount: number;
  synergyWithCore: boolean;
  synergyWithSatellites: boolean;
  synergyWithDaylight: boolean;
  synergyWithClouds: boolean;
  synergyWithCamera: boolean;
  synergyLabelFa: string;
  synergyMultiplier: number;
  /** Always 0 before construction; guaranteed >= 0.6 when constructed (anti soft-lock). */
  efficiencyFactor: number;
  sealEfficiencyFactor: number;
  coreStabilityCouplingFactor: number;
  satelliteTetherCouplingFactor: number;
  daylightClarityCouplingFactor: number;
  cloudsHarmonyCouplingFactor: number;
  cameraCalibrationCouplingFactor: number;
  energyBonusRatio: number;
  energyBonusPercent: number;
  tradeBonusRatio: number;
  tradeBonusPercent: number;
  wisdomBonusRatio: number;
  wisdomBonusPercent: number;
  resilienceBonusRatio: number;
  resilienceBonusPercent: number;
  stoneSealDeltaPerTick: number;
  canalWidthMeters: number;
  basinDepthMeters: number;
  waterFlowSpeed: number;
}

export interface CentralCanalConstructionResult<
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
    | 'orbital_camera_required'
    | 'level_locked'
    | 'insufficient_gold'
    | 'insufficient_energy'
    | 'insufficient_mana_stones';
  readonly messageFa: string;
  readonly save: TSave;
  readonly coreState: SkyIslandCoreState;
  readonly canalState: CentralCanalState;
  readonly deducted: Readonly<SkyIslandResourceCost>;
}

const VALID_CANAL_MODES: ReadonlySet<CentralCanalMode> = new Set(CENTRAL_CANAL_MODE_ORDER);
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

function resolveCentralCanalMode(raw: unknown): CentralCanalMode {
  if (typeof raw === 'string' && VALID_CANAL_MODES.has(raw as CentralCanalMode)) {
    return raw as CentralCanalMode;
  }
  return 'azure_ring_circulation';
}

export function getCentralCanalStorageKey(saveId: string | null | undefined): string {
  return `${SKY_ISLAND_CENTRAL_CANAL_STORAGE_PREFIX}${sanitizeSaveId(saveId)}`;
}

export function createDefaultCentralCanalState(): CentralCanalState {
  return {
    isConstructed: false,
    canalMode: 'azure_ring_circulation',
    stoneSealPercent: 100,
    constructedAtIso: null,
    lastRestoredAtIso: null,
    totalRestorations: 0,
    ticksElapsed: 0,
  };
}

export function sanitizeCentralCanalState(raw: unknown): CentralCanalState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultCentralCanalState();
  }
  const src = raw as Partial<CentralCanalState>;
  return {
    isConstructed: Boolean(src.isConstructed),
    canalMode: resolveCentralCanalMode(src.canalMode),
    stoneSealPercent: Math.round(clampFinite(src.stoneSealPercent, 0, 100, 100)),
    constructedAtIso:
      typeof src.constructedAtIso === 'string' && src.constructedAtIso.trim().length > 0
        ? src.constructedAtIso.trim().slice(0, 64)
        : null,
    lastRestoredAtIso:
      typeof src.lastRestoredAtIso === 'string' && src.lastRestoredAtIso.trim().length > 0
        ? src.lastRestoredAtIso.trim().slice(0, 64)
        : null,
    totalRestorations: safeNonNegativeInt(src.totalRestorations, 0),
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

export function loadCentralCanalState(
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
): CentralCanalState {
  const storage = getSafeStorage(storageOverride);
  if (!storage) {
    return createDefaultCentralCanalState();
  }
  try {
    const raw = storage.getItem(getCentralCanalStorageKey(saveId));
    if (!raw) {
      return createDefaultCentralCanalState();
    }
    return sanitizeCentralCanalState(JSON.parse(raw));
  } catch {
    return createDefaultCentralCanalState();
  }
}

export function saveCentralCanalState(
  state: CentralCanalState,
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
  options?: { readonly emitEvent?: boolean },
): CentralCanalState {
  const clean = sanitizeCentralCanalState(state);
  const storage = getSafeStorage(storageOverride);
  if (storage) {
    try {
      storage.setItem(getCentralCanalStorageKey(saveId), JSON.stringify(clean));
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
            districtId: SKY_ISLAND_CENTRAL_CANAL_DISTRICT_ID,
          },
        }),
      );
    } catch {
      // Ignore event dispatch failures in non-DOM runtimes
    }
  }
  return clean;
}

export function clearCentralCanalState(
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
): void {
  const storage = getSafeStorage(storageOverride);
  if (!storage) return;
  try {
    storage.removeItem(getCentralCanalStorageKey(saveId));
  } catch {
    // Ignore storage removal errors
  }
}

/**
 * Atomic construction of «هندسه کانال حلقوی مرکزی» (`central_turquoise_canal`).
 * - Requires all 5 Wave-1 phases (131–135) + Lv.4 main house.
 * - Preserves `schemaVersion: 2` and all unrelated save fields.
 * - Rejects duplicate builds, prerequisite/level locks, or insufficient resources with ZERO partial mutation.
 */
export function constructCentralCanal<TSave extends SkyIslandSaveLike>(
  save: TSave,
  existingCoreState?: SkyIslandCoreState | null,
  existingSatelliteState?: SatelliteIsletsState | null,
  existingDaylightState?: CityDaylightState | null,
  existingCloudsState?: StylizedSkyCloudsState | null,
  existingCameraState?: CityOrbitalCameraState | null,
  existingCanalState?: CentralCanalState | null,
  options?: { readonly nowIso?: string },
): CentralCanalConstructionResult<TSave> {
  const coreState = sanitizeSkyIslandCoreState(existingCoreState ?? save?.skyIslandCore);
  const satState = sanitizeSatelliteIsletsState(existingSatelliteState);
  const daylightState = sanitizeCityDaylightState(existingDaylightState);
  const cloudsState = sanitizeStylizedSkyCloudsState(existingCloudsState);
  const cameraState = sanitizeCityOrbitalCameraState(existingCameraState);
  const canalState = sanitizeCentralCanalState(existingCanalState);
  const zeroCost: SkyIslandResourceCost = Object.freeze({ gold: 0, energy: 0, manaStones: 0 });

  const hasSatBuilt =
    satState.isConstructed || coreState.builtDistrictIds.includes(SKY_ISLAND_SATELLITE_DISTRICT_ID);
  const hasDaylightBuilt =
    daylightState.isConstructed ||
    coreState.builtDistrictIds.includes(SKY_ISLAND_DAYLIGHT_DISTRICT_ID);
  const hasCloudsBuilt =
    cloudsState.isConstructed || coreState.builtDistrictIds.includes(SKY_ISLAND_CLOUDS_DISTRICT_ID);
  const hasCameraBuilt =
    cameraState.isConstructed ||
    coreState.builtDistrictIds.includes(SKY_ISLAND_ORBITAL_CAMERA_DISTRICT_ID);

  if (
    canalState.isConstructed ||
    coreState.builtDistrictIds.includes(SKY_ISLAND_CENTRAL_CANAL_DISTRICT_ID)
  ) {
    const syncedCanal: CentralCanalState = canalState.isConstructed
      ? canalState
      : { ...canalState, isConstructed: true };
    return {
      ok: false,
      reason: 'already_constructed',
      messageFa: 'کانال حلقوی مرکزی پیش‌تر پیرامون میدان سیتادل حفر و پرآب شده است.',
      save,
      coreState,
      canalState: syncedCanal,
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
      canalState,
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
      canalState,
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
      canalState,
      deducted: zeroCost,
    };
  }

  if (!hasCloudsBuilt) {
    return {
      ok: false,
      reason: 'clouds_required',
      messageFa: 'ابتدا باید ابرهای استایلیزه و پس‌زمینه افق (مرحله ۴) را بگسترانید.',
      save,
      coreState,
      canalState,
      deducted: zeroCost,
    };
  }

  if (!hasCameraBuilt) {
    return {
      ok: false,
      reason: 'orbital_camera_required',
      messageFa:
        'برای آغاز موج دوم و حفر کانال حلقوی مرکزی، ابتدا دوربین مداری هوشمند شهر (مرحله ۵) را فعال کنید.',
      save,
      coreState,
      canalState,
      deducted: zeroCost,
    };
  }

  const mainHouseLevel = resolveMainHouseLevel(save);
  if (mainHouseLevel < SKY_ISLAND_CENTRAL_CANAL_MIN_MAIN_HOUSE_LEVEL) {
    return {
      ok: false,
      reason: 'level_locked',
      messageFa: `برای احداث کانال حلقوی مرکزی، خانه اصلی باید دست‌کم در سطح ${SKY_ISLAND_CENTRAL_CANAL_MIN_MAIN_HOUSE_LEVEL.toLocaleString('fa-IR')} باشد.`,
      save,
      coreState,
      canalState,
      deducted: zeroCost,
    };
  }

  const availableGold = resolveGold(save);
  if (availableGold < SKY_ISLAND_CENTRAL_CANAL_COST.gold) {
    return {
      ok: false,
      reason: 'insufficient_gold',
      messageFa: `طلای خزانه کافی نیست (نیاز: ${SKY_ISLAND_CENTRAL_CANAL_COST.gold.toLocaleString('fa-IR')} طلا).`,
      save,
      coreState,
      canalState,
      deducted: zeroCost,
    };
  }

  const availableEnergy = resolveEnergy(save);
  if (availableEnergy < SKY_ISLAND_CENTRAL_CANAL_COST.energy) {
    return {
      ok: false,
      reason: 'insufficient_energy',
      messageFa: `انرژی سیاره کافی نیست (نیاز: ${SKY_ISLAND_CENTRAL_CANAL_COST.energy.toLocaleString('fa-IR')} انرژی).`,
      save,
      coreState,
      canalState,
      deducted: zeroCost,
    };
  }

  const availableManaStones = resolveManaStones(save);
  if (availableManaStones < SKY_ISLAND_CENTRAL_CANAL_COST.manaStones) {
    return {
      ok: false,
      reason: 'insufficient_mana_stones',
      messageFa: `سنگ مانا کافی نیست (نیاز: ${SKY_ISLAND_CENTRAL_CANAL_COST.manaStones.toLocaleString('fa-IR')} سنگ مانا).`,
      save,
      coreState,
      canalState,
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
  nextBuiltSet.add(SKY_ISLAND_CENTRAL_CANAL_DISTRICT_ID);

  const nextCoreState: SkyIslandCoreState = {
    ...coreState,
    builtDistrictIds: Array.from(nextBuiltSet),
  };

  const nextCanalState: CentralCanalState = {
    ...canalState,
    isConstructed: true,
    stoneSealPercent: 100,
    constructedAtIso: nowIso,
  };

  const nextGold = Math.max(0, availableGold - SKY_ISLAND_CENTRAL_CANAL_COST.gold);
  const nextEnergy = Math.max(0, availableEnergy - SKY_ISLAND_CENTRAL_CANAL_COST.energy);
  const nextManaStones = Math.max(0, availableManaStones - SKY_ISLAND_CENTRAL_CANAL_COST.manaStones);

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
    messageFa: 'کانال حلقوی مرکزی حفر و آب فیروزه‌ای گرد میدان سیتادل جاری شد!',
    save: nextSave,
    coreState: nextCoreState,
    canalState: nextCanalState,
    deducted: SKY_ISLAND_CENTRAL_CANAL_COST,
  };
}

export function setCentralCanalMode(
  state: CentralCanalState | null | undefined,
  mode: CentralCanalMode,
): CentralCanalState {
  const clean = sanitizeCentralCanalState(state);
  const safeMode = resolveCentralCanalMode(mode);
  if (clean.canalMode === safeMode) {
    return clean;
  }
  return {
    ...clean,
    canalMode: safeMode,
  };
}

export function repairCentralCanalSeal(
  state: CentralCanalState | null | undefined,
  options?: { readonly nowIso?: string },
): CentralCanalState {
  const clean = sanitizeCentralCanalState(state);
  if (!clean.isConstructed) {
    return clean;
  }
  const nowIso =
    typeof options?.nowIso === 'string' && options.nowIso.trim().length > 0
      ? options.nowIso.trim()
      : new Date().toISOString();
  return {
    ...clean,
    stoneSealPercent: 100,
    lastRestoredAtIso: nowIso,
    totalRestorations: clean.totalRestorations + 1,
  };
}

export function advanceCentralCanalTick(
  state: CentralCanalState | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
): CentralCanalState {
  const clean = sanitizeCentralCanalState(state);
  if (!clean.isConstructed) {
    return clean;
  }
  const safeCore = coreState ? sanitizeSkyIslandCoreState(coreState) : null;
  if (safeCore && !safeCore.isConstructed) {
    return clean;
  }
  const safeSat = satelliteState ? sanitizeSatelliteIsletsState(satelliteState) : null;
  const hasSatInCore = Boolean(safeCore?.builtDistrictIds.includes(SKY_ISLAND_SATELLITE_DISTRICT_ID));
  if (safeSat && !safeSat.isConstructed && !hasSatInCore) {
    return clean;
  }
  const safeDay = daylightState ? sanitizeCityDaylightState(daylightState) : null;
  const hasDayInCore = Boolean(safeCore?.builtDistrictIds.includes(SKY_ISLAND_DAYLIGHT_DISTRICT_ID));
  if (safeDay && !safeDay.isConstructed && !hasDayInCore) {
    return clean;
  }
  const safeClouds = cloudsState ? sanitizeStylizedSkyCloudsState(cloudsState) : null;
  const hasCloudsInCore = Boolean(safeCore?.builtDistrictIds.includes(SKY_ISLAND_CLOUDS_DISTRICT_ID));
  if (safeClouds && !safeClouds.isConstructed && !hasCloudsInCore) {
    return clean;
  }
  const safeCam = cameraState ? sanitizeCityOrbitalCameraState(cameraState) : null;
  const hasCamInCore = Boolean(
    safeCore?.builtDistrictIds.includes(SKY_ISLAND_ORBITAL_CAMERA_DISTRICT_ID),
  );
  if (safeCam && !safeCam.isConstructed && !hasCamInCore) {
    return clean;
  }

  const preset = CENTRAL_CANAL_MODE_PRESETS[clean.canalMode];
  const nextSeal = Math.round(
    clampFinite(clean.stoneSealPercent + preset.stoneSealDeltaPerTick, 0, 100, 100),
  );
  return {
    ...clean,
    stoneSealPercent: nextSeal,
    ticksElapsed: clean.ticksElapsed + 1,
  };
}

export function createCentralCanalSnapshotBuffer(): CentralCanalSnapshot {
  const def = CENTRAL_CANAL_MODE_PRESETS.azure_ring_circulation;
  return {
    isConstructed: false,
    isWave1Complete: false,
    isCoreReady: false,
    isSatellitesReady: false,
    isDaylightReady: false,
    isCloudsReady: false,
    isOrbitalCameraReady: false,
    isUnlockedByLevel: false,
    canConstructNow: false,
    canalMode: def.id,
    modeTitleFa: def.titleFa,
    modeShortLabelFa: def.shortLabelFa,
    stoneSealPercent: 100,
    needsSealRepair: false,
    isCriticalSeal: false,
    synergyTier: 'none',
    synergyActive: false,
    synergyMatchCount: 0,
    synergyWithCore: false,
    synergyWithSatellites: false,
    synergyWithDaylight: false,
    synergyWithClouds: false,
    synergyWithCamera: false,
    synergyLabelFa: def.fullSynergyLabelFa,
    synergyMultiplier: 1,
    efficiencyFactor: 0,
    sealEfficiencyFactor: 1,
    coreStabilityCouplingFactor: 1,
    satelliteTetherCouplingFactor: 1,
    daylightClarityCouplingFactor: 1,
    cloudsHarmonyCouplingFactor: 1,
    cameraCalibrationCouplingFactor: 1,
    energyBonusRatio: 0,
    energyBonusPercent: 0,
    tradeBonusRatio: 0,
    tradeBonusPercent: 0,
    wisdomBonusRatio: 0,
    wisdomBonusPercent: 0,
    resilienceBonusRatio: 0,
    resilienceBonusPercent: 0,
    stoneSealDeltaPerTick: 0,
    canalWidthMeters: def.canalWidthMeters,
    basinDepthMeters: def.basinDepthMeters,
    waterFlowSpeed: def.waterFlowSpeed,
  };
}

/**
 * STRICT Zero-Allocation snapshot computation for Phase 136.
 * Mutates `out` in place with zero heap allocations.
 */
export function computeCentralCanalSnapshotInto(
  out: CentralCanalSnapshot,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
): CentralCanalSnapshot {
  const mainHouseLevel = resolveMainHouseLevel(save);
  const srcCore = coreState ?? save?.skyIslandCore ?? null;

  let isCoreReady = false;
  let coreAltitude: SkyIslandAltitudeMode = 'cloud_trade_lane';
  let coreStability = 100;
  let hasSatInCoreList = false;
  let hasDaylightInCoreList = false;
  let hasCloudsInCoreList = false;
  let hasCameraInCoreList = false;
  let hasCanalInCoreList = false;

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
        } else if (entry === SKY_ISLAND_CENTRAL_CANAL_DISTRICT_ID) {
          hasCanalInCoreList = true;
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

  let isOrbitalCameraReady = hasCameraInCoreList;
  let cameraMode: CityOrbitalCameraMode = 'panoramic_trade_orbit';
  let cameraCalibration = 100;
  if (cameraState && typeof cameraState === 'object') {
    if (cameraState.isConstructed) {
      isOrbitalCameraReady = true;
    }
    const rawCamMode = cameraState.cameraMode;
    if (
      rawCamMode === 'panoramic_trade_orbit' ||
      rawCamMode === 'survey_zenith_focus' ||
      rawCamMode === 'serene_glide_overview'
    ) {
      cameraMode = rawCamMode;
    }
    cameraCalibration = Math.round(clampFinite(cameraState.lensCalibrationPercent, 0, 100, 100));
  }
  isOrbitalCameraReady =
    isOrbitalCameraReady && isCoreReady && isSatellitesReady && isDaylightReady && isCloudsReady;

  let isConstructed = hasCanalInCoreList;
  let canalMode: CentralCanalMode = 'azure_ring_circulation';
  let stoneSeal = 100;
  if (canalState && typeof canalState === 'object') {
    if (canalState.isConstructed) {
      isConstructed = true;
    }
    canalMode = resolveCentralCanalMode(canalState.canalMode);
    stoneSeal = Math.round(clampFinite(canalState.stoneSealPercent, 0, 100, 100));
  }

  const preset = CENTRAL_CANAL_MODE_PRESETS[canalMode];
  const isWave1Complete =
    isCoreReady && isSatellitesReady && isDaylightReady && isCloudsReady && isOrbitalCameraReady;
  const isUnlockedByLevel = mainHouseLevel >= SKY_ISLAND_CENTRAL_CANAL_MIN_MAIN_HOUSE_LEVEL;
  const hasResources =
    resolveGold(save) >= SKY_ISLAND_CENTRAL_CANAL_COST.gold &&
    resolveEnergy(save) >= SKY_ISLAND_CENTRAL_CANAL_COST.energy &&
    resolveManaStones(save) >= SKY_ISLAND_CENTRAL_CANAL_COST.manaStones;

  out.isConstructed = isConstructed && isWave1Complete;
  out.isWave1Complete = isWave1Complete;
  out.isCoreReady = isCoreReady;
  out.isSatellitesReady = isSatellitesReady;
  out.isDaylightReady = isDaylightReady;
  out.isCloudsReady = isCloudsReady;
  out.isOrbitalCameraReady = isOrbitalCameraReady;
  out.isUnlockedByLevel = isUnlockedByLevel;
  out.canConstructNow = !out.isConstructed && isWave1Complete && isUnlockedByLevel && hasResources;
  out.canalMode = canalMode;
  out.modeTitleFa = preset.titleFa;
  out.modeShortLabelFa = preset.shortLabelFa;
  out.stoneSealPercent = stoneSeal;
  out.canalWidthMeters = preset.canalWidthMeters;
  out.basinDepthMeters = preset.basinDepthMeters;
  out.waterFlowSpeed = preset.waterFlowSpeed;

  if (!out.isConstructed) {
    out.needsSealRepair = false;
    out.isCriticalSeal = false;
    out.synergyTier = 'none';
    out.synergyActive = false;
    out.synergyMatchCount = 0;
    out.synergyWithCore = false;
    out.synergyWithSatellites = false;
    out.synergyWithDaylight = false;
    out.synergyWithClouds = false;
    out.synergyWithCamera = false;
    out.synergyLabelFa = preset.fullSynergyLabelFa;
    out.synergyMultiplier = 1;
    out.efficiencyFactor = 0;
    out.sealEfficiencyFactor = 1;
    out.coreStabilityCouplingFactor = 1;
    out.satelliteTetherCouplingFactor = 1;
    out.daylightClarityCouplingFactor = 1;
    out.cloudsHarmonyCouplingFactor = 1;
    out.cameraCalibrationCouplingFactor = 1;
    out.energyBonusRatio = 0;
    out.energyBonusPercent = 0;
    out.tradeBonusRatio = 0;
    out.tradeBonusPercent = 0;
    out.wisdomBonusRatio = 0;
    out.wisdomBonusPercent = 0;
    out.resilienceBonusRatio = 0;
    out.resilienceBonusPercent = 0;
    out.stoneSealDeltaPerTick = 0;
    return out;
  }

  const floor = SKY_ISLAND_CENTRAL_CANAL_MIN_EFFICIENCY_FLOOR;
  const sealEff = clampFinite(floor + (1 - floor) * (stoneSeal * 0.01), floor, 1, 1);
  const coreCoupling = clampFinite(floor + (1 - floor) * (coreStability * 0.01), floor, 1, 1);
  const satCoupling = clampFinite(floor + (1 - floor) * (satTether * 0.01), floor, 1, 1);
  const dayCoupling = clampFinite(floor + (1 - floor) * (daylightClarity * 0.01), floor, 1, 1);
  const cloudsCoupling = clampFinite(floor + (1 - floor) * (cloudsHarmony * 0.01), floor, 1, 1);
  const camCoupling = clampFinite(floor + (1 - floor) * (cameraCalibration * 0.01), floor, 1, 1);

  // Weighted 6-layer coupling strictly clamped to [0.6, 1.0] (anti soft-lock even at 0% everywhere)
  const combinedEff = clampFinite(
    sealEff * 0.36 +
      coreCoupling * 0.14 +
      satCoupling * 0.13 +
      dayCoupling * 0.13 +
      cloudsCoupling * 0.12 +
      camCoupling * 0.12,
    floor,
    1,
    1,
  );

  const synergyWithCore = coreAltitude === preset.synergyAltitudeMode;
  const synergyWithSatellites = satMode === preset.synergySatelliteMode;
  const synergyWithDaylight = daylightMode === preset.synergyDaylightMode;
  const synergyWithClouds = cloudsMode === preset.synergyCloudsMode;
  const synergyWithCamera = cameraMode === preset.synergyCameraMode;
  const matchCount =
    (synergyWithCore ? 1 : 0) +
    (synergyWithSatellites ? 1 : 0) +
    (synergyWithDaylight ? 1 : 0) +
    (synergyWithClouds ? 1 : 0) +
    (synergyWithCamera ? 1 : 0);

  let synergyTier: CentralCanalSynergyTier = 'none';
  let synergyMultiplier = 1;
  let synergyLabelFa = preset.fullSynergyLabelFa;

  if (matchCount === 5) {
    synergyTier = 'sextuple';
    synergyMultiplier = SKY_ISLAND_CANAL_SEXTUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = preset.fullSynergyLabelFa;
  } else if (matchCount === 4) {
    synergyTier = 'quintuple';
    synergyMultiplier = SKY_ISLAND_CANAL_QUINTUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی پنج‌گانه آبراه و آسمان';
  } else if (matchCount === 3) {
    synergyTier = 'quadruple';
    synergyMultiplier = SKY_ISLAND_CANAL_QUADRUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی چهارگانه شبکه فیروزه‌ای';
  } else if (matchCount === 2) {
    synergyTier = 'triple';
    synergyMultiplier = SKY_ISLAND_CANAL_TRIPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی سه‌گانه حاشیه میدان';
  } else if (matchCount === 1) {
    synergyTier = 'double';
    synergyMultiplier = SKY_ISLAND_CANAL_DOUBLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = synergyWithCamera
      ? 'هم‌افزایی دوگانه با دوربین مداری'
      : synergyWithClouds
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

  out.needsSealRepair = stoneSeal < 100;
  out.isCriticalSeal = stoneSeal <= SKY_ISLAND_STABILITY_WARNING_THRESHOLD;
  out.synergyTier = synergyTier;
  out.synergyActive = synergyTier !== 'none';
  out.synergyMatchCount = matchCount;
  out.synergyWithCore = synergyWithCore;
  out.synergyWithSatellites = synergyWithSatellites;
  out.synergyWithDaylight = synergyWithDaylight;
  out.synergyWithClouds = synergyWithClouds;
  out.synergyWithCamera = synergyWithCamera;
  out.synergyLabelFa = synergyLabelFa;
  out.synergyMultiplier = synergyMultiplier;
  out.efficiencyFactor = combinedEff;
  out.sealEfficiencyFactor = sealEff;
  out.coreStabilityCouplingFactor = coreCoupling;
  out.satelliteTetherCouplingFactor = satCoupling;
  out.daylightClarityCouplingFactor = dayCoupling;
  out.cloudsHarmonyCouplingFactor = cloudsCoupling;
  out.cameraCalibrationCouplingFactor = camCoupling;
  out.energyBonusRatio = energyRatio;
  out.energyBonusPercent = Math.round(energyRatio * 100);
  out.tradeBonusRatio = tradeRatio;
  out.tradeBonusPercent = Math.round(tradeRatio * 100);
  out.wisdomBonusRatio = wisdomRatio;
  out.wisdomBonusPercent = Math.round(wisdomRatio * 100);
  out.resilienceBonusRatio = resilienceRatio;
  out.resilienceBonusPercent = Math.round(resilienceRatio * 100);
  out.stoneSealDeltaPerTick = preset.stoneSealDeltaPerTick;
  return out;
}

export function computeCentralCanalSnapshot(
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
): CentralCanalSnapshot {
  return computeCentralCanalSnapshotInto(
    createCentralCanalSnapshotBuffer(),
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
    cameraState,
    canalState,
  );
}

// Reusable scratch buffer for synchronous scalar bonus helpers (zero per-call alloc)
const _canalBonusScratch = createCentralCanalSnapshotBuffer();

function applyRatioBonusSafely(baseValue: number, ratio: number): number {
  const safeBase = safeNonNegativeFinite(baseValue, 0);
  if (safeBase === 0) return 0;
  const safeRatio = clampFinite(ratio, 0, 2, 0);
  return safeBase * (1 + safeRatio);
}

export function applyCentralCanalEnergyBonus(
  baseEnergy: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
): number {
  const snap = computeCentralCanalSnapshotInto(
    _canalBonusScratch,
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
    cameraState,
    canalState,
  );
  return applyRatioBonusSafely(baseEnergy, snap.isConstructed ? snap.energyBonusRatio : 0);
}

export function applyCentralCanalTradeBonus(
  baseTradeGold: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
): number {
  const snap = computeCentralCanalSnapshotInto(
    _canalBonusScratch,
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
    cameraState,
    canalState,
  );
  return applyRatioBonusSafely(baseTradeGold, snap.isConstructed ? snap.tradeBonusRatio : 0);
}

export function applyCentralCanalWisdomBonus(
  baseWisdom: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
): number {
  const snap = computeCentralCanalSnapshotInto(
    _canalBonusScratch,
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
    cameraState,
    canalState,
  );
  return applyRatioBonusSafely(baseWisdom, snap.isConstructed ? snap.wisdomBonusRatio : 0);
}

export interface CentralCanalRenderGuardInput {
  readonly isCoreConstructed: boolean;
  readonly isSatellitesConstructed: boolean;
  readonly isDaylightConstructed: boolean;
  readonly isCloudsConstructed: boolean;
  readonly isOrbitalCameraConstructed: boolean;
  readonly isCentralCanalConstructed: boolean;
  readonly mainHouseLevel?: number | null;
  readonly isHellModeActive?: boolean;
  readonly isUnderwater?: boolean;
}

/**
 * Ensures 0 extra Draw Calls before Phases 131–136 are constructed, at Lv.1, or in Hell / Underwater.
 */
export function shouldRenderCentralCanal3D(input: CentralCanalRenderGuardInput): boolean {
  if (
    !input ||
    !input.isCoreConstructed ||
    !input.isSatellitesConstructed ||
    !input.isDaylightConstructed ||
    !input.isCloudsConstructed ||
    !input.isOrbitalCameraConstructed ||
    !input.isCentralCanalConstructed
  ) {
    return false;
  }
  if (input.isHellModeActive || input.isUnderwater) return false;
  const safeLevel = clampFinite(input.mainHouseLevel, 1, 999, 1);
  return safeLevel >= SKY_ISLAND_CENTRAL_CANAL_MIN_MAIN_HOUSE_LEVEL;
}
