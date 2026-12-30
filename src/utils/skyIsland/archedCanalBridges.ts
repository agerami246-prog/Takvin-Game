/**
 * @file archedCanalBridges.ts
 * @description Pure, deterministic, Zero-Allocation engine for Roadmap 4
 * «شهر جزیره شناور / Sky Island Civilization» — Phase 8/50 (Global Phase 138/200, 69.0% — Wave 2).
 *
 * Aligns 100% with `docs/roadmaps/04-floating-city.md` (Wave 2, Phase 8: `archedCanalBridges.ts`):
 * «پل‌های قوسی روی کانال» — ساخت ۴ پل اصلی و پل‌های فرعی با نرده‌های سنگی و پله‌های ورودی متصل‌کننده مرکز به رینگ بیرونی.
 *
 * Architectural Guarantees:
 * - Zero side effects on import; zero mandatory window/document/WebGL dependencies.
 * - Isolated under `src/utils/skyIsland/` (lazy `feature-sky-island` chunk; 0 impact on `index-*.js`).
 * - Strict `schemaVersion: 2` preservation and `saveId`-scoped storage isolation.
 * - Backward-compatible with Phases 131–137 saves without bridges state (hydrates cleanly as unbuilt).
 * - Requires all 7 previous phases (`aether_citadel_core` through `stylized_water_shader`) + Lv.4 main house.
 * - Octuple Wave-2↔Wave-1 synergy coupling across all 8 active layers:
 *   1 match = ×1.07 (`double`), 2 matches = ×1.16 (`triple`),
 *   3 matches = ×1.25 (`quadruple`), 4 matches = ×1.35 (`quintuple`),
 *   5 matches = ×1.45 (`sextuple`), 6 matches = ×1.56 (`septuple`),
 *   7 matches = ×1.68 (`octuple`).
 * - Anti soft-lock guarantee: efficiency factor never drops below `0.6` when constructed
 *   (rounded cleanly to avoid IEEE-754 floating-point drift).
 * - Strict Zero-Allocation hot paths via `computeArchedBridgesSnapshotInto` and
 *   `computeArchedBridgesLanternGlowInto`.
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
import {
  CENTRAL_CANAL_BASE_RADIUS_METERS,
  SKY_ISLAND_CENTRAL_CANAL_DISTRICT_ID,
  sanitizeCentralCanalState,
  type CentralCanalMode,
  type CentralCanalState,
} from './centralCanalMesh';
import {
  SKY_ISLAND_WATER_SHADER_DISTRICT_ID,
  sanitizeStylizedWaterState,
  type StylizedWaterMode,
  type StylizedWaterState,
} from './stylizedWaterShader';

export const SKY_ISLAND_ARCHED_BRIDGES_DISTRICT_ID = 'arched_canal_bridges' as const;
export const SKY_ISLAND_ARCHED_BRIDGES_STORAGE_PREFIX =
  'takvin_sky_island_arched_bridges_v1_' as const;
export const SKY_ISLAND_ARCHED_BRIDGES_MIN_MAIN_HOUSE_LEVEL = SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL;
export const SKY_ISLAND_ARCHED_BRIDGES_MIN_EFFICIENCY_FLOOR = SKY_ISLAND_MIN_EFFICIENCY_FLOOR;

export const SKY_ISLAND_BRIDGES_DOUBLE_SYNERGY_MULTIPLIER = 1.07 as const;
export const SKY_ISLAND_BRIDGES_TRIPLE_SYNERGY_MULTIPLIER = 1.16 as const;
export const SKY_ISLAND_BRIDGES_QUADRUPLE_SYNERGY_MULTIPLIER = 1.25 as const;
export const SKY_ISLAND_BRIDGES_QUINTUPLE_SYNERGY_MULTIPLIER = 1.35 as const;
export const SKY_ISLAND_BRIDGES_SEXTUPLE_SYNERGY_MULTIPLIER = 1.45 as const;
export const SKY_ISLAND_BRIDGES_SEPTUPLE_SYNERGY_MULTIPLIER = 1.56 as const;
export const SKY_ISLAND_BRIDGES_OCTUPLE_SYNERGY_MULTIPLIER = 1.68 as const;

export const ARCHED_BRIDGES_MAIN_COUNT = 4 as const;
export const ARCHED_BRIDGES_SECONDARY_COUNT = 4 as const;
export const ARCHED_BRIDGES_TOTAL_COUNT =
  ARCHED_BRIDGES_MAIN_COUNT + ARCHED_BRIDGES_SECONDARY_COUNT;
export const ARCHED_BRIDGES_SPAN_RADIUS_METERS = CENTRAL_CANAL_BASE_RADIUS_METERS;
export const ARCHED_BRIDGES_ARCH_HEIGHT_METERS = 0.85 as const;
export const ARCHED_BRIDGES_DECK_BASE_Y = 2.24 as const;

export type ArchedBridgesMode =
  | 'grand_trade_span'
  | 'scholar_arch_passage'
  | 'ceremonial_stone_haven';

export type ArchedBridgesSynergyTier =
  | 'none'
  | 'double'
  | 'triple'
  | 'quadruple'
  | 'quintuple'
  | 'sextuple'
  | 'septuple'
  | 'octuple';

export const SKY_ISLAND_ARCHED_BRIDGES_COST: Readonly<SkyIslandResourceCost> = Object.freeze({
  gold: 440,
  energy: 260,
  manaStones: 4,
});

export interface ArchedBridgesModePreset {
  readonly id: ArchedBridgesMode;
  readonly titleFa: string;
  readonly shortLabelFa: string;
  readonly descriptionFa: string;
  readonly synergyAltitudeMode: SkyIslandAltitudeMode;
  readonly synergySatelliteMode: SatelliteIsletsMode;
  readonly synergyDaylightMode: CityDaylightMode;
  readonly synergyCloudsMode: StylizedSkyCloudsMode;
  readonly synergyCameraMode: CityOrbitalCameraMode;
  readonly synergyCanalMode: CentralCanalMode;
  readonly synergyWaterMode: StylizedWaterMode;
  readonly fullSynergyLabelFa: string;
  readonly energyBonusRatio: number;
  readonly tradeBonusRatio: number;
  readonly wisdomBonusRatio: number;
  readonly resilienceBonusRatio: number;
  /** Signed masonry integrity delta per tick (negative = traffic wear, positive = restoration). */
  readonly masonryDeltaPerTick: number;
  readonly lanternEmissiveHex: string;
  readonly stoneTrimHex: string;
}

export const ARCHED_BRIDGES_MODE_PRESETS: Readonly<
  Record<ArchedBridgesMode, ArchedBridgesModePreset>
> = Object.freeze({
  grand_trade_span: Object.freeze({
    id: 'grand_trade_span',
    titleFa: 'پل‌های کاروانی بزرگ (متعادل)',
    shortLabelFa: 'پل کاروانی',
    descriptionFa:
      'گشایش مسیرهای پهن سنگی با نرده طلایی برای اتصال سریع مرکز به رینگ بیرونی و رشد تجارت با فرسایش آرام سنگ‌ها.',
    synergyAltitudeMode: 'cloud_trade_lane',
    synergySatelliteMode: 'anchor_quarry_drift',
    synergyDaylightMode: 'golden_meridian',
    synergyCloudsMode: 'cirrus_trade_veil',
    synergyCameraMode: 'panoramic_trade_orbit',
    synergyCanalMode: 'azure_ring_circulation',
    synergyWaterMode: 'turquoise_foam_flow',
    fullSynergyLabelFa: 'هم‌افزایی هشت‌گانه پل‌های کاروانی',
    energyBonusRatio: 0.1,
    tradeBonusRatio: 0.28,
    wisdomBonusRatio: 0.12,
    resilienceBonusRatio: 0.06,
    masonryDeltaPerTick: -2,
    lanternEmissiveHex: '#f59e0b',
    stoneTrimHex: '#e2e8f0',
  }),
  scholar_arch_passage: Object.freeze({
    id: 'scholar_arch_passage',
    titleFa: 'گذرگاه قوسی فرزانگان',
    shortLabelFa: 'گذرگاه قوسی',
    descriptionFa:
      'مجرای انتقال انرژی درون طاق‌های مرتفع و پل‌های فرعی فیروزه‌ای برای اوج خرد و انرژی با فرسایش سریع‌تر سنگفرش.',
    synergyAltitudeMode: 'high_aether_harvest',
    synergySatelliteMode: 'solar_relay_array',
    synergyDaylightMode: 'radiant_zenith',
    synergyCloudsMode: 'prism_mist_canopy',
    synergyCameraMode: 'survey_zenith_focus',
    synergyCanalMode: 'deep_basin_turbine',
    synergyWaterMode: 'deep_cobalt_tide',
    fullSynergyLabelFa: 'هم‌افزایی هشت‌گانه گذرگاه فرزانگان',
    energyBonusRatio: 0.28,
    tradeBonusRatio: 0.08,
    wisdomBonusRatio: 0.26,
    resilienceBonusRatio: 0,
    masonryDeltaPerTick: -5,
    lanternEmissiveHex: '#38bdf8',
    stoneTrimHex: '#cbd5e1',
  }),
  ceremonial_stone_haven: Object.freeze({
    id: 'ceremonial_stone_haven',
    titleFa: 'پل‌های تشریفاتی و مرمت سنگی',
    shortLabelFa: 'پل تشریفاتی',
    descriptionFa:
      'نگهداری و بازسازی خودکار پله‌ها و نرده‌های سنگی، آرامش رفت‌وآمد پیاده و افزایش پیوسته تاب‌آوری شهر.',
    synergyAltitudeMode: 'low_canopy_shelter',
    synergySatelliteMode: 'statue_sanctuary_ring',
    synergyDaylightMode: 'amber_dawn_calm',
    synergyCloudsMode: 'velvet_horizon_calm',
    synergyCameraMode: 'serene_glide_overview',
    synergyCanalMode: 'tranquil_mirror_moat',
    synergyWaterMode: 'crystal_shore_calm',
    fullSynergyLabelFa: 'هم‌افزایی هشت‌گانه پل‌های تشریفاتی',
    energyBonusRatio: 0,
    tradeBonusRatio: 0.08,
    wisdomBonusRatio: 0.16,
    resilienceBonusRatio: 0.3,
    masonryDeltaPerTick: 4,
    lanternEmissiveHex: '#34d399',
    stoneTrimHex: '#f1f5f9',
  }),
});

export const ARCHED_BRIDGES_MODE_ORDER: readonly ArchedBridgesMode[] = Object.freeze([
  'grand_trade_span',
  'scholar_arch_passage',
  'ceremonial_stone_haven',
]);

export interface ArchedBridgesLanternGlowOut {
  emissiveIntensity: number;
  pulseOffset: number;
  lanternHex: string;
  integrityFactor: number;
  nightFactor: number;
}

export function createArchedBridgesLanternGlowBuffer(): ArchedBridgesLanternGlowOut {
  return {
    emissiveIntensity: 0.35,
    pulseOffset: 0,
    lanternHex: ARCHED_BRIDGES_MODE_PRESETS.grand_trade_span.lanternEmissiveHex,
    integrityFactor: 1,
    nightFactor: 0,
  };
}

/**
 * STRICT Zero-Allocation per-frame lantern glow computation for Phase 138 bridges.
 * Halts oscillation completely when `reducedMotion` is true.
 */
export function computeArchedBridgesLanternGlowInto(
  out: ArchedBridgesLanternGlowOut,
  mode: ArchedBridgesMode | null | undefined,
  masonryIntegrityPercent: number,
  nightIntensity: number,
  elapsedTimeSeconds: number,
  reducedMotion = false,
): ArchedBridgesLanternGlowOut {
  const preset = ARCHED_BRIDGES_MODE_PRESETS[resolveArchedBridgesMode(mode)];
  const safeIntegrity = clampFinite(masonryIntegrityPercent, 0, 100, 100) * 0.01;
  const safeNight = clampFinite(nightIntensity, 0, 1, 0);
  const t =
    !reducedMotion && Number.isFinite(elapsedTimeSeconds) && elapsedTimeSeconds >= 0
      ? elapsedTimeSeconds
      : 0;
  const pulse = reducedMotion ? 0 : Math.sin(t * 1.45) * 0.06;
  const baseGlow = 0.24 + safeNight * 0.42;
  out.pulseOffset = pulse;
  out.integrityFactor = safeIntegrity;
  out.nightFactor = safeNight;
  out.lanternHex = preset.lanternEmissiveHex;
  out.emissiveIntensity = clampFinite(
    (baseGlow + pulse) * (0.65 + 0.35 * safeIntegrity),
    0.15,
    0.95,
    0.35,
  );
  return out;
}

export interface ArchedBridgesState {
  isConstructed: boolean;
  bridgesMode: ArchedBridgesMode;
  /** Carved stone parapet & arch masonry integrity from 0 to 100 (default 100). */
  masonryIntegrityPercent: number;
  constructedAtIso: string | null;
  lastRepairedAtIso: string | null;
  totalRepairs: number;
  ticksElapsed: number;
}

export interface ArchedBridgesSnapshot {
  isConstructed: boolean;
  isPrerequisitesComplete: boolean;
  isCoreReady: boolean;
  isSatellitesReady: boolean;
  isDaylightReady: boolean;
  isCloudsReady: boolean;
  isOrbitalCameraReady: boolean;
  isCentralCanalReady: boolean;
  isWaterShaderReady: boolean;
  isUnlockedByLevel: boolean;
  canConstructNow: boolean;
  bridgesMode: ArchedBridgesMode;
  modeTitleFa: string;
  modeShortLabelFa: string;
  masonryIntegrityPercent: number;
  needsRepair: boolean;
  isCriticalMasonry: boolean;
  synergyTier: ArchedBridgesSynergyTier;
  synergyActive: boolean;
  synergyMatchCount: number;
  synergyWithCore: boolean;
  synergyWithSatellites: boolean;
  synergyWithDaylight: boolean;
  synergyWithClouds: boolean;
  synergyWithCamera: boolean;
  synergyWithCanal: boolean;
  synergyWithWater: boolean;
  synergyLabelFa: string;
  synergyMultiplier: number;
  /** Always 0 before construction; guaranteed >= 0.6 when constructed (anti soft-lock). */
  efficiencyFactor: number;
  masonryEfficiencyFactor: number;
  waterClarityCouplingFactor: number;
  canalSealCouplingFactor: number;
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
  masonryDeltaPerTick: number;
  mainBridgeCount: number;
  secondaryBridgeCount: number;
}

export interface ArchedBridgesConstructionResult<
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
    | 'central_canal_required'
    | 'water_shader_required'
    | 'level_locked'
    | 'insufficient_gold'
    | 'insufficient_energy'
    | 'insufficient_mana_stones';
  readonly messageFa: string;
  readonly save: TSave;
  readonly coreState: SkyIslandCoreState;
  readonly bridgesState: ArchedBridgesState;
  readonly deducted: Readonly<SkyIslandResourceCost>;
}

const VALID_BRIDGES_MODES: ReadonlySet<ArchedBridgesMode> = new Set(ARCHED_BRIDGES_MODE_ORDER);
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

function resolveArchedBridgesMode(raw: unknown): ArchedBridgesMode {
  if (typeof raw === 'string' && VALID_BRIDGES_MODES.has(raw as ArchedBridgesMode)) {
    return raw as ArchedBridgesMode;
  }
  return 'grand_trade_span';
}

export function getArchedBridgesStorageKey(saveId: string | null | undefined): string {
  return `${SKY_ISLAND_ARCHED_BRIDGES_STORAGE_PREFIX}${sanitizeSaveId(saveId)}`;
}

export function createDefaultArchedBridgesState(): ArchedBridgesState {
  return {
    isConstructed: false,
    bridgesMode: 'grand_trade_span',
    masonryIntegrityPercent: 100,
    constructedAtIso: null,
    lastRepairedAtIso: null,
    totalRepairs: 0,
    ticksElapsed: 0,
  };
}

export function sanitizeArchedBridgesState(raw: unknown): ArchedBridgesState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultArchedBridgesState();
  }
  const src = raw as Partial<ArchedBridgesState>;
  return {
    isConstructed: Boolean(src.isConstructed),
    bridgesMode: resolveArchedBridgesMode(src.bridgesMode),
    masonryIntegrityPercent: Math.round(clampFinite(src.masonryIntegrityPercent, 0, 100, 100)),
    constructedAtIso:
      typeof src.constructedAtIso === 'string' && src.constructedAtIso.trim().length > 0
        ? src.constructedAtIso.trim().slice(0, 64)
        : null,
    lastRepairedAtIso:
      typeof src.lastRepairedAtIso === 'string' && src.lastRepairedAtIso.trim().length > 0
        ? src.lastRepairedAtIso.trim().slice(0, 64)
        : null,
    totalRepairs: safeNonNegativeInt(src.totalRepairs, 0),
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

export function loadArchedBridgesState(
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
): ArchedBridgesState {
  const storage = getSafeStorage(storageOverride);
  if (!storage) {
    return createDefaultArchedBridgesState();
  }
  try {
    const raw = storage.getItem(getArchedBridgesStorageKey(saveId));
    if (!raw) {
      return createDefaultArchedBridgesState();
    }
    return sanitizeArchedBridgesState(JSON.parse(raw));
  } catch {
    return createDefaultArchedBridgesState();
  }
}

export function saveArchedBridgesState(
  state: ArchedBridgesState,
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
  options?: { readonly emitEvent?: boolean },
): ArchedBridgesState {
  const clean = sanitizeArchedBridgesState(state);
  const storage = getSafeStorage(storageOverride);
  if (storage) {
    try {
      storage.setItem(getArchedBridgesStorageKey(saveId), JSON.stringify(clean));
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
            districtId: SKY_ISLAND_ARCHED_BRIDGES_DISTRICT_ID,
          },
        }),
      );
    } catch {
      // Ignore event dispatch failures in non-DOM runtimes
    }
  }
  return clean;
}

export function clearArchedBridgesState(
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
): void {
  const storage = getSafeStorage(storageOverride);
  if (!storage) return;
  try {
    storage.removeItem(getArchedBridgesStorageKey(saveId));
  } catch {
    // Ignore storage removal errors
  }
}

/**
 * Atomic construction of «پل‌های قوسی روی کانال» (`arched_canal_bridges`).
 * - Requires all 7 previous phases (131–137) + Lv.4 main house.
 * - Preserves `schemaVersion: 2` and all unrelated save fields.
 * - Rejects duplicate builds, prerequisite/level locks, or insufficient resources with ZERO partial mutation.
 */
export function constructArchedBridges<TSave extends SkyIslandSaveLike>(
  save: TSave,
  existingCoreState?: SkyIslandCoreState | null,
  existingSatelliteState?: SatelliteIsletsState | null,
  existingDaylightState?: CityDaylightState | null,
  existingCloudsState?: StylizedSkyCloudsState | null,
  existingCameraState?: CityOrbitalCameraState | null,
  existingCanalState?: CentralCanalState | null,
  existingWaterState?: StylizedWaterState | null,
  existingBridgesState?: ArchedBridgesState | null,
  options?: { readonly nowIso?: string },
): ArchedBridgesConstructionResult<TSave> {
  const coreState = sanitizeSkyIslandCoreState(existingCoreState ?? save?.skyIslandCore);
  const satState = sanitizeSatelliteIsletsState(existingSatelliteState);
  const daylightState = sanitizeCityDaylightState(existingDaylightState);
  const cloudsState = sanitizeStylizedSkyCloudsState(existingCloudsState);
  const cameraState = sanitizeCityOrbitalCameraState(existingCameraState);
  const canalState = sanitizeCentralCanalState(existingCanalState);
  const waterState = sanitizeStylizedWaterState(existingWaterState);
  const bridgesState = sanitizeArchedBridgesState(existingBridgesState);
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
  const hasCanalBuilt =
    canalState.isConstructed ||
    coreState.builtDistrictIds.includes(SKY_ISLAND_CENTRAL_CANAL_DISTRICT_ID);
  const hasWaterBuilt =
    waterState.isConstructed ||
    coreState.builtDistrictIds.includes(SKY_ISLAND_WATER_SHADER_DISTRICT_ID);

  if (
    bridgesState.isConstructed ||
    coreState.builtDistrictIds.includes(SKY_ISLAND_ARCHED_BRIDGES_DISTRICT_ID)
  ) {
    const syncedBridges: ArchedBridgesState = bridgesState.isConstructed
      ? bridgesState
      : { ...bridgesState, isConstructed: true };
    return {
      ok: false,
      reason: 'already_constructed',
      messageFa: 'پل‌های قوسی روی کانال پیش‌تر احداث شده‌اند و مرکز را به رینگ بیرونی متصل می‌کنند.',
      save,
      coreState,
      bridgesState: syncedBridges,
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
      bridgesState,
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
      bridgesState,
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
      bridgesState,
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
      bridgesState,
      deducted: zeroCost,
    };
  }

  if (!hasCameraBuilt) {
    return {
      ok: false,
      reason: 'orbital_camera_required',
      messageFa: 'ابتدا باید دوربین مداری هوشمند شهر (مرحله ۵) را فعال کنید.',
      save,
      coreState,
      bridgesState,
      deducted: zeroCost,
    };
  }

  if (!hasCanalBuilt) {
    return {
      ok: false,
      reason: 'central_canal_required',
      messageFa: 'ابتدا باید هندسه کانال حلقوی مرکزی (مرحله ۶) را حفر و پرآب کنید.',
      save,
      coreState,
      bridgesState,
      deducted: zeroCost,
    };
  }

  if (!hasWaterBuilt) {
    return {
      ok: false,
      reason: 'water_shader_required',
      messageFa: 'ابتدا باید شیدر آب استایلیزه سبک (مرحله ۷) را روی کانال مرکزی فعال کنید.',
      save,
      coreState,
      bridgesState,
      deducted: zeroCost,
    };
  }

  const mainHouseLevel = resolveMainHouseLevel(save);
  if (mainHouseLevel < SKY_ISLAND_ARCHED_BRIDGES_MIN_MAIN_HOUSE_LEVEL) {
    return {
      ok: false,
      reason: 'level_locked',
      messageFa: `برای ساخت پل‌های قوسی روی کانال، خانه اصلی باید دست‌کم در سطح ${SKY_ISLAND_ARCHED_BRIDGES_MIN_MAIN_HOUSE_LEVEL.toLocaleString('fa-IR')} باشد.`,
      save,
      coreState,
      bridgesState,
      deducted: zeroCost,
    };
  }

  const availableGold = resolveGold(save);
  if (availableGold < SKY_ISLAND_ARCHED_BRIDGES_COST.gold) {
    return {
      ok: false,
      reason: 'insufficient_gold',
      messageFa: `طلای خزانه کافی نیست (نیاز: ${SKY_ISLAND_ARCHED_BRIDGES_COST.gold.toLocaleString('fa-IR')} طلا).`,
      save,
      coreState,
      bridgesState,
      deducted: zeroCost,
    };
  }

  const availableEnergy = resolveEnergy(save);
  if (availableEnergy < SKY_ISLAND_ARCHED_BRIDGES_COST.energy) {
    return {
      ok: false,
      reason: 'insufficient_energy',
      messageFa: `انرژی سیاره کافی نیست (نیاز: ${SKY_ISLAND_ARCHED_BRIDGES_COST.energy.toLocaleString('fa-IR')} انرژی).`,
      save,
      coreState,
      bridgesState,
      deducted: zeroCost,
    };
  }

  const availableManaStones = resolveManaStones(save);
  if (availableManaStones < SKY_ISLAND_ARCHED_BRIDGES_COST.manaStones) {
    return {
      ok: false,
      reason: 'insufficient_mana_stones',
      messageFa: `سنگ مانا کافی نیست (نیاز: ${SKY_ISLAND_ARCHED_BRIDGES_COST.manaStones.toLocaleString('fa-IR')} سنگ مانا).`,
      save,
      coreState,
      bridgesState,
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
  nextBuiltSet.add(SKY_ISLAND_WATER_SHADER_DISTRICT_ID);
  nextBuiltSet.add(SKY_ISLAND_ARCHED_BRIDGES_DISTRICT_ID);

  const nextCoreState: SkyIslandCoreState = {
    ...coreState,
    builtDistrictIds: Array.from(nextBuiltSet),
  };

  const nextBridgesState: ArchedBridgesState = {
    ...bridgesState,
    isConstructed: true,
    masonryIntegrityPercent: 100,
    constructedAtIso: nowIso,
  };

  const nextGold = Math.max(0, availableGold - SKY_ISLAND_ARCHED_BRIDGES_COST.gold);
  const nextEnergy = Math.max(0, availableEnergy - SKY_ISLAND_ARCHED_BRIDGES_COST.energy);
  const nextManaStones = Math.max(0, availableManaStones - SKY_ISLAND_ARCHED_BRIDGES_COST.manaStones);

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
    messageFa: '۴ پل قوسی اصلی و ۴ پل فرعی با نرده‌های سنگی بر روی کانال مرکزی احداث شدند!',
    save: nextSave,
    coreState: nextCoreState,
    bridgesState: nextBridgesState,
    deducted: SKY_ISLAND_ARCHED_BRIDGES_COST,
  };
}

export function setArchedBridgesMode(
  state: ArchedBridgesState | null | undefined,
  mode: ArchedBridgesMode,
): ArchedBridgesState {
  const clean = sanitizeArchedBridgesState(state);
  const safeMode = resolveArchedBridgesMode(mode);
  if (clean.bridgesMode === safeMode) {
    return clean;
  }
  return {
    ...clean,
    bridgesMode: safeMode,
  };
}

export function repairArchedBridgesMasonry(
  state: ArchedBridgesState | null | undefined,
  options?: { readonly nowIso?: string },
): ArchedBridgesState {
  const clean = sanitizeArchedBridgesState(state);
  if (!clean.isConstructed) {
    return clean;
  }
  const nowIso =
    typeof options?.nowIso === 'string' && options.nowIso.trim().length > 0
      ? options.nowIso.trim()
      : new Date().toISOString();
  return {
    ...clean,
    masonryIntegrityPercent: 100,
    lastRepairedAtIso: nowIso,
    totalRepairs: clean.totalRepairs + 1,
  };
}

export function advanceArchedBridgesTick(
  state: ArchedBridgesState | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
  waterState?: StylizedWaterState | null,
): ArchedBridgesState {
  const clean = sanitizeArchedBridgesState(state);
  if (!clean.isConstructed) {
    return clean;
  }
  const safeCore = coreState ? sanitizeSkyIslandCoreState(coreState) : null;
  if (safeCore && !safeCore.isConstructed) return clean;

  const safeSat = satelliteState ? sanitizeSatelliteIsletsState(satelliteState) : null;
  if (
    safeSat &&
    !safeSat.isConstructed &&
    !safeCore?.builtDistrictIds.includes(SKY_ISLAND_SATELLITE_DISTRICT_ID)
  ) {
    return clean;
  }
  const safeDay = daylightState ? sanitizeCityDaylightState(daylightState) : null;
  if (
    safeDay &&
    !safeDay.isConstructed &&
    !safeCore?.builtDistrictIds.includes(SKY_ISLAND_DAYLIGHT_DISTRICT_ID)
  ) {
    return clean;
  }
  const safeClouds = cloudsState ? sanitizeStylizedSkyCloudsState(cloudsState) : null;
  if (
    safeClouds &&
    !safeClouds.isConstructed &&
    !safeCore?.builtDistrictIds.includes(SKY_ISLAND_CLOUDS_DISTRICT_ID)
  ) {
    return clean;
  }
  const safeCam = cameraState ? sanitizeCityOrbitalCameraState(cameraState) : null;
  if (
    safeCam &&
    !safeCam.isConstructed &&
    !safeCore?.builtDistrictIds.includes(SKY_ISLAND_ORBITAL_CAMERA_DISTRICT_ID)
  ) {
    return clean;
  }
  const safeCanal = canalState ? sanitizeCentralCanalState(canalState) : null;
  if (
    safeCanal &&
    !safeCanal.isConstructed &&
    !safeCore?.builtDistrictIds.includes(SKY_ISLAND_CENTRAL_CANAL_DISTRICT_ID)
  ) {
    return clean;
  }
  const safeWater = waterState ? sanitizeStylizedWaterState(waterState) : null;
  if (
    safeWater &&
    !safeWater.isConstructed &&
    !safeCore?.builtDistrictIds.includes(SKY_ISLAND_WATER_SHADER_DISTRICT_ID)
  ) {
    return clean;
  }

  const preset = ARCHED_BRIDGES_MODE_PRESETS[clean.bridgesMode];
  const nextIntegrity = Math.round(
    clampFinite(clean.masonryIntegrityPercent + preset.masonryDeltaPerTick, 0, 100, 100),
  );
  return {
    ...clean,
    masonryIntegrityPercent: nextIntegrity,
    ticksElapsed: clean.ticksElapsed + 1,
  };
}

export function createArchedBridgesSnapshotBuffer(): ArchedBridgesSnapshot {
  const def = ARCHED_BRIDGES_MODE_PRESETS.grand_trade_span;
  return {
    isConstructed: false,
    isPrerequisitesComplete: false,
    isCoreReady: false,
    isSatellitesReady: false,
    isDaylightReady: false,
    isCloudsReady: false,
    isOrbitalCameraReady: false,
    isCentralCanalReady: false,
    isWaterShaderReady: false,
    isUnlockedByLevel: false,
    canConstructNow: false,
    bridgesMode: def.id,
    modeTitleFa: def.titleFa,
    modeShortLabelFa: def.shortLabelFa,
    masonryIntegrityPercent: 100,
    needsRepair: false,
    isCriticalMasonry: false,
    synergyTier: 'none',
    synergyActive: false,
    synergyMatchCount: 0,
    synergyWithCore: false,
    synergyWithSatellites: false,
    synergyWithDaylight: false,
    synergyWithClouds: false,
    synergyWithCamera: false,
    synergyWithCanal: false,
    synergyWithWater: false,
    synergyLabelFa: def.fullSynergyLabelFa,
    synergyMultiplier: 1,
    efficiencyFactor: 0,
    masonryEfficiencyFactor: 1,
    waterClarityCouplingFactor: 1,
    canalSealCouplingFactor: 1,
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
    masonryDeltaPerTick: 0,
    mainBridgeCount: ARCHED_BRIDGES_MAIN_COUNT,
    secondaryBridgeCount: ARCHED_BRIDGES_SECONDARY_COUNT,
  };
}

/**
 * STRICT Zero-Allocation snapshot computation for Phase 138.
 * Mutates `out` in place with zero heap allocations.
 */
export function computeArchedBridgesSnapshotInto(
  out: ArchedBridgesSnapshot,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
  waterState?: StylizedWaterState | null,
  bridgesState?: ArchedBridgesState | null,
): ArchedBridgesSnapshot {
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
  let hasWaterInCoreList = false;
  let hasBridgesInCoreList = false;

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
        } else if (entry === SKY_ISLAND_WATER_SHADER_DISTRICT_ID) {
          hasWaterInCoreList = true;
        } else if (entry === SKY_ISLAND_ARCHED_BRIDGES_DISTRICT_ID) {
          hasBridgesInCoreList = true;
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
    if (satelliteState.isConstructed) isSatellitesReady = true;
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
    if (daylightState.isConstructed) isDaylightReady = true;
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
    if (cloudsState.isConstructed) isCloudsReady = true;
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
    if (cameraState.isConstructed) isOrbitalCameraReady = true;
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

  let isCentralCanalReady = hasCanalInCoreList;
  let canalMode: CentralCanalMode = 'azure_ring_circulation';
  let canalSeal = 100;
  if (canalState && typeof canalState === 'object') {
    if (canalState.isConstructed) isCentralCanalReady = true;
    const rawCanalMode = canalState.canalMode;
    if (
      rawCanalMode === 'azure_ring_circulation' ||
      rawCanalMode === 'deep_basin_turbine' ||
      rawCanalMode === 'tranquil_mirror_moat'
    ) {
      canalMode = rawCanalMode;
    }
    canalSeal = Math.round(clampFinite(canalState.stoneSealPercent, 0, 100, 100));
  }
  isCentralCanalReady =
    isCentralCanalReady &&
    isCoreReady &&
    isSatellitesReady &&
    isDaylightReady &&
    isCloudsReady &&
    isOrbitalCameraReady;

  let isWaterShaderReady = hasWaterInCoreList;
  let waterMode: StylizedWaterMode = 'turquoise_foam_flow';
  let waterClarity = 100;
  if (waterState && typeof waterState === 'object') {
    if (waterState.isConstructed) isWaterShaderReady = true;
    const rawWaterMode = waterState.waterMode;
    if (
      rawWaterMode === 'turquoise_foam_flow' ||
      rawWaterMode === 'deep_cobalt_tide' ||
      rawWaterMode === 'crystal_shore_calm'
    ) {
      waterMode = rawWaterMode;
    }
    waterClarity = Math.round(clampFinite(waterState.surfaceClarityPercent, 0, 100, 100));
  }
  isWaterShaderReady =
    isWaterShaderReady &&
    isCoreReady &&
    isSatellitesReady &&
    isDaylightReady &&
    isCloudsReady &&
    isOrbitalCameraReady &&
    isCentralCanalReady;

  let isConstructed = hasBridgesInCoreList;
  let bridgesMode: ArchedBridgesMode = 'grand_trade_span';
  let masonryIntegrity = 100;
  if (bridgesState && typeof bridgesState === 'object') {
    if (bridgesState.isConstructed) isConstructed = true;
    bridgesMode = resolveArchedBridgesMode(bridgesState.bridgesMode);
    masonryIntegrity = Math.round(clampFinite(bridgesState.masonryIntegrityPercent, 0, 100, 100));
  }

  const preset = ARCHED_BRIDGES_MODE_PRESETS[bridgesMode];
  const isPrerequisitesComplete =
    isCoreReady &&
    isSatellitesReady &&
    isDaylightReady &&
    isCloudsReady &&
    isOrbitalCameraReady &&
    isCentralCanalReady &&
    isWaterShaderReady;
  const isUnlockedByLevel = mainHouseLevel >= SKY_ISLAND_ARCHED_BRIDGES_MIN_MAIN_HOUSE_LEVEL;
  const hasResources =
    resolveGold(save) >= SKY_ISLAND_ARCHED_BRIDGES_COST.gold &&
    resolveEnergy(save) >= SKY_ISLAND_ARCHED_BRIDGES_COST.energy &&
    resolveManaStones(save) >= SKY_ISLAND_ARCHED_BRIDGES_COST.manaStones;

  out.isConstructed = isConstructed && isPrerequisitesComplete;
  out.isPrerequisitesComplete = isPrerequisitesComplete;
  out.isCoreReady = isCoreReady;
  out.isSatellitesReady = isSatellitesReady;
  out.isDaylightReady = isDaylightReady;
  out.isCloudsReady = isCloudsReady;
  out.isOrbitalCameraReady = isOrbitalCameraReady;
  out.isCentralCanalReady = isCentralCanalReady;
  out.isWaterShaderReady = isWaterShaderReady;
  out.isUnlockedByLevel = isUnlockedByLevel;
  out.canConstructNow =
    !out.isConstructed && isPrerequisitesComplete && isUnlockedByLevel && hasResources;
  out.bridgesMode = bridgesMode;
  out.modeTitleFa = preset.titleFa;
  out.modeShortLabelFa = preset.shortLabelFa;
  out.masonryIntegrityPercent = masonryIntegrity;
  out.mainBridgeCount = ARCHED_BRIDGES_MAIN_COUNT;
  out.secondaryBridgeCount = ARCHED_BRIDGES_SECONDARY_COUNT;

  if (!out.isConstructed) {
    out.needsRepair = false;
    out.isCriticalMasonry = false;
    out.synergyTier = 'none';
    out.synergyActive = false;
    out.synergyMatchCount = 0;
    out.synergyWithCore = false;
    out.synergyWithSatellites = false;
    out.synergyWithDaylight = false;
    out.synergyWithClouds = false;
    out.synergyWithCamera = false;
    out.synergyWithCanal = false;
    out.synergyWithWater = false;
    out.synergyLabelFa = preset.fullSynergyLabelFa;
    out.synergyMultiplier = 1;
    out.efficiencyFactor = 0;
    out.masonryEfficiencyFactor = 1;
    out.waterClarityCouplingFactor = 1;
    out.canalSealCouplingFactor = 1;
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
    out.masonryDeltaPerTick = 0;
    return out;
  }

  const floor = SKY_ISLAND_ARCHED_BRIDGES_MIN_EFFICIENCY_FLOOR;
  const masonryEff = clampFinite(floor + (1 - floor) * (masonryIntegrity * 0.01), floor, 1, 1);
  const waterCoupling = clampFinite(floor + (1 - floor) * (waterClarity * 0.01), floor, 1, 1);
  const canalCoupling = clampFinite(floor + (1 - floor) * (canalSeal * 0.01), floor, 1, 1);
  const coreCoupling = clampFinite(floor + (1 - floor) * (coreStability * 0.01), floor, 1, 1);
  const satCoupling = clampFinite(floor + (1 - floor) * (satTether * 0.01), floor, 1, 1);
  const dayCoupling = clampFinite(floor + (1 - floor) * (daylightClarity * 0.01), floor, 1, 1);
  const cloudsCoupling = clampFinite(floor + (1 - floor) * (cloudsHarmony * 0.01), floor, 1, 1);
  const camCoupling = clampFinite(floor + (1 - floor) * (cameraCalibration * 0.01), floor, 1, 1);

  // Weighted 8-layer coupling strictly clamped to [0.6, 1.0] (IEEE-754 drift-safe anti soft-lock)
  const rawCombinedEff =
    masonryEff * 0.3 +
    waterCoupling * 0.1 +
    canalCoupling * 0.1 +
    coreCoupling * 0.1 +
    satCoupling * 0.1 +
    dayCoupling * 0.1 +
    cloudsCoupling * 0.1 +
    camCoupling * 0.1;
  const combinedEff = clampFinite(Math.round(rawCombinedEff * 1_000_000) / 1_000_000, floor, 1, 1);

  const synergyWithCore = coreAltitude === preset.synergyAltitudeMode;
  const synergyWithSatellites = satMode === preset.synergySatelliteMode;
  const synergyWithDaylight = daylightMode === preset.synergyDaylightMode;
  const synergyWithClouds = cloudsMode === preset.synergyCloudsMode;
  const synergyWithCamera = cameraMode === preset.synergyCameraMode;
  const synergyWithCanal = canalMode === preset.synergyCanalMode;
  const synergyWithWater = waterMode === preset.synergyWaterMode;
  const matchCount =
    (synergyWithCore ? 1 : 0) +
    (synergyWithSatellites ? 1 : 0) +
    (synergyWithDaylight ? 1 : 0) +
    (synergyWithClouds ? 1 : 0) +
    (synergyWithCamera ? 1 : 0) +
    (synergyWithCanal ? 1 : 0) +
    (synergyWithWater ? 1 : 0);

  let synergyTier: ArchedBridgesSynergyTier = 'none';
  let synergyMultiplier = 1;
  let synergyLabelFa = preset.fullSynergyLabelFa;

  if (matchCount === 7) {
    synergyTier = 'octuple';
    synergyMultiplier = SKY_ISLAND_BRIDGES_OCTUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = preset.fullSynergyLabelFa;
  } else if (matchCount === 6) {
    synergyTier = 'septuple';
    synergyMultiplier = SKY_ISLAND_BRIDGES_SEPTUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی هفت‌گانه پل و آبراه';
  } else if (matchCount === 5) {
    synergyTier = 'sextuple';
    synergyMultiplier = SKY_ISLAND_BRIDGES_SEXTUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی شش‌گانه طاق و جریان';
  } else if (matchCount === 4) {
    synergyTier = 'quintuple';
    synergyMultiplier = SKY_ISLAND_BRIDGES_QUINTUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی پنج‌گانه معابر قوسی';
  } else if (matchCount === 3) {
    synergyTier = 'quadruple';
    synergyMultiplier = SKY_ISLAND_BRIDGES_QUADRUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی چهارگانه نرده‌های سنگی';
  } else if (matchCount === 2) {
    synergyTier = 'triple';
    synergyMultiplier = SKY_ISLAND_BRIDGES_TRIPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی سه‌گانه پلکان ورودی';
  } else if (matchCount === 1) {
    synergyTier = 'double';
    synergyMultiplier = SKY_ISLAND_BRIDGES_DOUBLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = synergyWithWater
      ? 'هم‌افزایی دوگانه با امواج کانال'
      : synergyWithCanal
        ? 'هم‌افزایی دوگانه با کانال مرکزی'
        : synergyWithCamera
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

  out.needsRepair = masonryIntegrity < 100;
  out.isCriticalMasonry = masonryIntegrity <= SKY_ISLAND_STABILITY_WARNING_THRESHOLD;
  out.synergyTier = synergyTier;
  out.synergyActive = synergyTier !== 'none';
  out.synergyMatchCount = matchCount;
  out.synergyWithCore = synergyWithCore;
  out.synergyWithSatellites = synergyWithSatellites;
  out.synergyWithDaylight = synergyWithDaylight;
  out.synergyWithClouds = synergyWithClouds;
  out.synergyWithCamera = synergyWithCamera;
  out.synergyWithCanal = synergyWithCanal;
  out.synergyWithWater = synergyWithWater;
  out.synergyLabelFa = synergyLabelFa;
  out.synergyMultiplier = synergyMultiplier;
  out.efficiencyFactor = combinedEff;
  out.masonryEfficiencyFactor = masonryEff;
  out.waterClarityCouplingFactor = waterCoupling;
  out.canalSealCouplingFactor = canalCoupling;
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
  out.masonryDeltaPerTick = preset.masonryDeltaPerTick;
  return out;
}

export function computeArchedBridgesSnapshot(
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
  waterState?: StylizedWaterState | null,
  bridgesState?: ArchedBridgesState | null,
): ArchedBridgesSnapshot {
  return computeArchedBridgesSnapshotInto(
    createArchedBridgesSnapshotBuffer(),
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
    cameraState,
    canalState,
    waterState,
    bridgesState,
  );
}

// Reusable scratch buffer for synchronous scalar bonus helpers (zero per-call alloc)
const _bridgesBonusScratch = createArchedBridgesSnapshotBuffer();

function applyRatioBonusSafely(baseValue: number, ratio: number): number {
  const safeBase = safeNonNegativeFinite(baseValue, 0);
  if (safeBase === 0) return 0;
  const safeRatio = clampFinite(ratio, 0, 2, 0);
  return safeBase * (1 + safeRatio);
}

export function applyArchedBridgesEnergyBonus(
  baseEnergy: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
  waterState?: StylizedWaterState | null,
  bridgesState?: ArchedBridgesState | null,
): number {
  const snap = computeArchedBridgesSnapshotInto(
    _bridgesBonusScratch,
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
    cameraState,
    canalState,
    waterState,
    bridgesState,
  );
  return applyRatioBonusSafely(baseEnergy, snap.isConstructed ? snap.energyBonusRatio : 0);
}

export function applyArchedBridgesTradeBonus(
  baseTradeGold: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
  waterState?: StylizedWaterState | null,
  bridgesState?: ArchedBridgesState | null,
): number {
  const snap = computeArchedBridgesSnapshotInto(
    _bridgesBonusScratch,
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
    cameraState,
    canalState,
    waterState,
    bridgesState,
  );
  return applyRatioBonusSafely(baseTradeGold, snap.isConstructed ? snap.tradeBonusRatio : 0);
}

export function applyArchedBridgesWisdomBonus(
  baseWisdom: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
  waterState?: StylizedWaterState | null,
  bridgesState?: ArchedBridgesState | null,
): number {
  const snap = computeArchedBridgesSnapshotInto(
    _bridgesBonusScratch,
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
    cameraState,
    canalState,
    waterState,
    bridgesState,
  );
  return applyRatioBonusSafely(baseWisdom, snap.isConstructed ? snap.wisdomBonusRatio : 0);
}

export interface ArchedBridgesRenderGuardInput {
  readonly isCoreConstructed: boolean;
  readonly isSatellitesConstructed: boolean;
  readonly isDaylightConstructed: boolean;
  readonly isCloudsConstructed: boolean;
  readonly isOrbitalCameraConstructed: boolean;
  readonly isCentralCanalConstructed: boolean;
  readonly isWaterShaderConstructed: boolean;
  readonly isArchedBridgesConstructed: boolean;
  readonly mainHouseLevel?: number | null;
  readonly isHellModeActive?: boolean;
  readonly isUnderwater?: boolean;
}

/**
 * Ensures 0 extra Draw Calls before Phases 131–138 are constructed, at Lv.1, or in Hell / Underwater.
 */
export function shouldRenderArchedBridges3D(input: ArchedBridgesRenderGuardInput): boolean {
  if (
    !input ||
    !input.isCoreConstructed ||
    !input.isSatellitesConstructed ||
    !input.isDaylightConstructed ||
    !input.isCloudsConstructed ||
    !input.isOrbitalCameraConstructed ||
    !input.isCentralCanalConstructed ||
    !input.isWaterShaderConstructed ||
    !input.isArchedBridgesConstructed
  ) {
    return false;
  }
  if (input.isHellModeActive || input.isUnderwater) return false;
  const safeLevel = clampFinite(input.mainHouseLevel, 1, 999, 1);
  return safeLevel >= SKY_ISLAND_ARCHED_BRIDGES_MIN_MAIN_HOUSE_LEVEL;
}
