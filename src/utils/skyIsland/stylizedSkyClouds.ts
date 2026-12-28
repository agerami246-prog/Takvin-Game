/**
 * @file stylizedSkyClouds.ts
 * @description Pure, deterministic, Zero-Allocation engine for Roadmap 4
 * «شهر جزیره شناور / Sky Island Civilization» — Phase 4/50 (Global Phase 134/200, 67.0%).
 *
 * Aligns 100% with `docs/roadmaps/04-floating-city.md` (Wave 1, Phase 4: `stylizedSkyClouds.ts`):
 * «ابرهای استایلیزه و پس‌زمینه افق» — ابرهای کم‌پولیگون نرم و گرادیان آسمان اطراف جزیره با حرکت آرام
 * و هزینه GPU نزدیک به صفر.
 *
 * Architectural Guarantees:
 * - Zero side effects on import; zero mandatory window/document/WebGL dependencies.
 * - Isolated under `src/utils/skyIsland/` (lazy `feature-sky-island` chunk; 0 impact on `index-*.js`).
 * - Strict `schemaVersion: 2` preservation and `saveId`-scoped storage isolation.
 * - Backward-compatible with Phases 131–133 saves (missing clouds state hydrates cleanly as unbuilt).
 * - Requires Phases 131 (`aether_citadel_core`), 132 (`satellite_islets_cluster`), and
 *   133 (`city_daylight_rig`).
 * - Quadruple synergy coupling across all 4 Wave-1 layers:
 *   1 match = ×1.12 (`double`), 2 matches = ×1.25 (`triple`), 3 matches = ×1.40 (`quadruple`).
 * - Anti soft-lock guarantee: efficiency factor never drops below `0.6` when constructed.
 * - Strict Zero-Allocation hot paths via `computeStylizedSkyCloudsSnapshotInto`,
 *   `computeStylizedCloudTransformInto`, and `computeSkyHorizonPaletteInto`.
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

export const SKY_ISLAND_CLOUDS_DISTRICT_ID = 'stylized_sky_clouds' as const;
export const SKY_ISLAND_CLOUDS_STORAGE_PREFIX = 'takvin_sky_island_clouds_v1_' as const;
export const SKY_ISLAND_CLOUDS_MIN_MAIN_HOUSE_LEVEL = SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL;
export const SKY_ISLAND_CLOUDS_MIN_EFFICIENCY_FLOOR = SKY_ISLAND_MIN_EFFICIENCY_FLOOR;
export const SKY_ISLAND_CLOUDS_DOUBLE_SYNERGY_MULTIPLIER = 1.12 as const;
export const SKY_ISLAND_CLOUDS_TRIPLE_SYNERGY_MULTIPLIER = 1.25 as const;
export const SKY_ISLAND_CLOUDS_QUADRUPLE_SYNERGY_MULTIPLIER = 1.4 as const;

export type StylizedSkyCloudsMode =
  | 'cirrus_trade_veil'
  | 'prism_mist_canopy'
  | 'velvet_horizon_calm';

export type StylizedSkyCloudsSynergyTier = 'none' | 'double' | 'triple' | 'quadruple';

export const SKY_ISLAND_CLOUDS_COST: Readonly<SkyIslandResourceCost> = Object.freeze({
  gold: 290,
  energy: 170,
  manaStones: 2,
});

export interface StylizedSkyCloudsModePreset {
  readonly id: StylizedSkyCloudsMode;
  readonly titleFa: string;
  readonly shortLabelFa: string;
  readonly descriptionFa: string;
  readonly synergyAltitudeMode: SkyIslandAltitudeMode;
  readonly synergySatelliteMode: SatelliteIsletsMode;
  readonly synergyDaylightMode: CityDaylightMode;
  readonly fullSynergyLabelFa: string;
  readonly energyBonusRatio: number;
  readonly tradeBonusRatio: number;
  readonly wisdomBonusRatio: number;
  readonly resilienceBonusRatio: number;
  /** Signed cloud harmony delta per tick (negative = dispersal wear, positive = replenishment). */
  readonly cloudHarmonyDeltaPerTick: number;
  readonly driftSpeedMultiplier: number;
  readonly cloudTintHex: string;
  readonly horizonTopHex: string;
  readonly horizonBandHex: string;
  readonly cloudEmissiveHex: string;
}

export const STYLIZED_SKY_CLOUDS_MODE_PRESETS: Readonly<
  Record<StylizedSkyCloudsMode, StylizedSkyCloudsModePreset>
> = Object.freeze({
  cirrus_trade_veil: Object.freeze({
    id: 'cirrus_trade_veil',
    titleFa: 'حجاب ابرهای کاروانی (متعادل)',
    shortLabelFa: 'ابرهای کاروانی',
    descriptionFa: 'جریان نرم ابرهای بلند که مسیر تجارت آسمانی و دید افق را با فرسایش آرام هم‌نوا می‌سازد.',
    synergyAltitudeMode: 'cloud_trade_lane',
    synergySatelliteMode: 'anchor_quarry_drift',
    synergyDaylightMode: 'golden_meridian',
    fullSynergyLabelFa: 'هم‌افزایی چهارگانه ابرهای کاروانی',
    energyBonusRatio: 0.08,
    tradeBonusRatio: 0.22,
    wisdomBonusRatio: 0.1,
    resilienceBonusRatio: 0,
    cloudHarmonyDeltaPerTick: -2,
    driftSpeedMultiplier: 1.0,
    cloudTintHex: '#f8fafc',
    horizonTopHex: '#38bdf8',
    horizonBandHex: '#bae6fd',
    cloudEmissiveHex: '#e0f2fe',
  }),
  prism_mist_canopy: Object.freeze({
    id: 'prism_mist_canopy',
    titleFa: 'مه منشوری فراز ابرها',
    shortLabelFa: 'مه منشوری',
    descriptionFa: 'بازتاب نور خورشید درون بخارهای کم‌پولیگون برای جهش انرژی و خرد با پراکندگی سریع‌تر ابرها.',
    synergyAltitudeMode: 'high_aether_harvest',
    synergySatelliteMode: 'solar_relay_array',
    synergyDaylightMode: 'radiant_zenith',
    fullSynergyLabelFa: 'هم‌افزایی چهارگانه مه منشوری',
    energyBonusRatio: 0.26,
    tradeBonusRatio: 0,
    wisdomBonusRatio: 0.2,
    resilienceBonusRatio: 0,
    cloudHarmonyDeltaPerTick: -5,
    driftSpeedMultiplier: 1.45,
    cloudTintHex: '#e0f2fe',
    horizonTopHex: '#0ea5e9',
    horizonBandHex: '#fef08a',
    cloudEmissiveHex: '#bae6fd',
  }),
  velvet_horizon_calm: Object.freeze({
    id: 'velvet_horizon_calm',
    titleFa: 'افق مخملی و آرامش سپیده',
    shortLabelFa: 'افق مخملی',
    descriptionFa: 'لایه لطیف ابرهای کم‌ارتفاع با ترمیم پیوسته هم‌آهنگی آسمان و تقویت چشمگیر آرامش شهر.',
    synergyAltitudeMode: 'low_canopy_shelter',
    synergySatelliteMode: 'statue_sanctuary_ring',
    synergyDaylightMode: 'amber_dawn_calm',
    fullSynergyLabelFa: 'هم‌افزایی چهارگانه افق آرام',
    energyBonusRatio: 0,
    tradeBonusRatio: 0.08,
    wisdomBonusRatio: 0.1,
    resilienceBonusRatio: 0.18,
    cloudHarmonyDeltaPerTick: 4,
    driftSpeedMultiplier: 0.65,
    cloudTintHex: '#ffedd5',
    horizonTopHex: '#60a5fa',
    horizonBandHex: '#fed7aa',
    cloudEmissiveHex: '#fdba74',
  }),
});

export const STYLIZED_SKY_CLOUDS_MODE_ORDER: readonly StylizedSkyCloudsMode[] = Object.freeze([
  'cirrus_trade_veil',
  'prism_mist_canopy',
  'velvet_horizon_calm',
]);

export interface StylizedCloudAnchorSpec {
  readonly index: number;
  readonly baseAngleRad: number;
  readonly orbitRadius: number;
  readonly baseElevationOffset: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly scaleZ: number;
  readonly driftSpeedRadPerSec: number;
  readonly bobAmplitude: number;
  readonly bobFrequency: number;
}

/**
 * Deterministic low-poly soft cloud clusters forming the horizon ring around the floating city.
 * Rendered in a SINGLE `InstancedMesh` -> strictly +1 Draw Call max when Phase 134 is constructed.
 */
export const STYLIZED_CLOUD_ANCHORS: readonly StylizedCloudAnchorSpec[] = Object.freeze([
  Object.freeze({ index: 0, baseAngleRad: 0.1, orbitRadius: 50.0, baseElevationOffset: -7.5, scaleX: 1.35, scaleY: 0.85, scaleZ: 1.15, driftSpeedRadPerSec: 0.021, bobAmplitude: 0.85, bobFrequency: 0.38 }),
  Object.freeze({ index: 1, baseAngleRad: 0.72, orbitRadius: 56.5, baseElevationOffset: 8.5, scaleX: 1.05, scaleY: 0.72, scaleZ: 0.95, driftSpeedRadPerSec: 0.017, bobAmplitude: 0.95, bobFrequency: 0.34 }),
  Object.freeze({ index: 2, baseAngleRad: 1.36, orbitRadius: 48.0, baseElevationOffset: -12.0, scaleX: 1.5, scaleY: 0.92, scaleZ: 1.2, driftSpeedRadPerSec: 0.024, bobAmplitude: 0.75, bobFrequency: 0.42 }),
  Object.freeze({ index: 3, baseAngleRad: 1.98, orbitRadius: 58.0, baseElevationOffset: 3.0, scaleX: 1.2, scaleY: 0.78, scaleZ: 1.05, driftSpeedRadPerSec: 0.019, bobAmplitude: 1.0, bobFrequency: 0.36 }),
  Object.freeze({ index: 4, baseAngleRad: 2.62, orbitRadius: 52.5, baseElevationOffset: -9.5, scaleX: 1.4, scaleY: 0.88, scaleZ: 1.25, driftSpeedRadPerSec: 0.022, bobAmplitude: 0.8, bobFrequency: 0.4 }),
  Object.freeze({ index: 5, baseAngleRad: 3.24, orbitRadius: 59.5, baseElevationOffset: 11.0, scaleX: 1.1, scaleY: 0.7, scaleZ: 0.9, driftSpeedRadPerSec: 0.016, bobAmplitude: 1.05, bobFrequency: 0.31 }),
  Object.freeze({ index: 6, baseAngleRad: 3.88, orbitRadius: 49.0, baseElevationOffset: -5.0, scaleX: 1.28, scaleY: 0.82, scaleZ: 1.12, driftSpeedRadPerSec: 0.023, bobAmplitude: 0.9, bobFrequency: 0.39 }),
  Object.freeze({ index: 7, baseAngleRad: 4.5, orbitRadius: 55.0, baseElevationOffset: 6.0, scaleX: 1.18, scaleY: 0.76, scaleZ: 1.0, driftSpeedRadPerSec: 0.018, bobAmplitude: 0.88, bobFrequency: 0.35 }),
  Object.freeze({ index: 8, baseAngleRad: 5.14, orbitRadius: 51.5, baseElevationOffset: -13.5, scaleX: 1.46, scaleY: 0.94, scaleZ: 1.28, driftSpeedRadPerSec: 0.025, bobAmplitude: 0.72, bobFrequency: 0.44 }),
  Object.freeze({ index: 9, baseAngleRad: 5.76, orbitRadius: 57.5, baseElevationOffset: 1.5, scaleX: 1.12, scaleY: 0.74, scaleZ: 0.98, driftSpeedRadPerSec: 0.02, bobAmplitude: 0.92, bobFrequency: 0.33 }),
]);

export interface StylizedCloudTransformOut {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
}

export function createStylizedCloudTransformBuffer(): StylizedCloudTransformOut {
  return { x: 0, y: 0, z: 0, rotY: 0, scaleX: 1, scaleY: 1, scaleZ: 1 };
}

/**
 * STRICT Zero-Allocation transform computation for a single stylized horizon cloud cluster.
 */
export function computeStylizedCloudTransformInto(
  out: StylizedCloudTransformOut,
  anchorIndex: number,
  elapsedTimeSeconds: number,
  mode?: StylizedSkyCloudsMode | null,
  reducedMotion = false,
): StylizedCloudTransformOut {
  const safeIdx =
    Number.isFinite(anchorIndex) && anchorIndex >= 0
      ? Math.floor(anchorIndex) % STYLIZED_CLOUD_ANCHORS.length
      : 0;
  const spec = STYLIZED_CLOUD_ANCHORS[safeIdx];
  const preset = STYLIZED_SKY_CLOUDS_MODE_PRESETS[resolveCloudsMode(mode)];
  const t =
    !reducedMotion && Number.isFinite(elapsedTimeSeconds) && elapsedTimeSeconds >= 0
      ? elapsedTimeSeconds
      : 0;

  const angle = spec.baseAngleRad + t * spec.driftSpeedRadPerSec * preset.driftSpeedMultiplier;
  const bobY = reducedMotion
    ? 0
    : Math.sin(t * spec.bobFrequency + spec.index * 0.93) * spec.bobAmplitude;
  const breathScale = reducedMotion ? 1 : 1 + Math.sin(t * 0.28 + spec.index * 1.4) * 0.04;

  out.x = Math.cos(angle) * spec.orbitRadius;
  out.y = spec.baseElevationOffset + bobY;
  out.z = Math.sin(angle) * spec.orbitRadius;
  out.rotY = -angle + Math.PI / 2;
  out.scaleX = spec.scaleX * breathScale;
  out.scaleY = spec.scaleY;
  out.scaleZ = spec.scaleZ * breathScale;
  return out;
}

export function getStylizedCloudCountForQuality(
  graphicsQuality: 'low' | 'medium' | 'high' | undefined,
  thermalPresetId: 'ultra_cool' | 'balanced' | 'high_quality' | undefined,
): number {
  if (thermalPresetId === 'ultra_cool' || graphicsQuality === 'low') {
    return 6;
  }
  if (graphicsQuality === 'medium') {
    return 8;
  }
  return STYLIZED_CLOUD_ANCHORS.length;
}

export interface SkyHorizonPaletteOut {
  cloudTintHex: string;
  horizonTopHex: string;
  horizonBandHex: string;
  cloudEmissiveHex: string;
  emissiveIntensity: number;
  driftSpeedMultiplier: number;
  softnessFactor: number;
}

export function createSkyHorizonPaletteBuffer(): SkyHorizonPaletteOut {
  const def = STYLIZED_SKY_CLOUDS_MODE_PRESETS.cirrus_trade_veil;
  return {
    cloudTintHex: def.cloudTintHex,
    horizonTopHex: def.horizonTopHex,
    horizonBandHex: def.horizonBandHex,
    cloudEmissiveHex: def.cloudEmissiveHex,
    emissiveIntensity: 0.28,
    driftSpeedMultiplier: def.driftSpeedMultiplier,
    softnessFactor: 0.85,
  };
}

/**
 * STRICT Zero-Allocation sky horizon gradient & cloud glow computation.
 */
export function computeSkyHorizonPaletteInto(
  out: SkyHorizonPaletteOut,
  mode: StylizedSkyCloudsMode | null | undefined,
  cloudHarmonyPercent: number,
  nightIntensity = 0,
  elapsedTimeSeconds = 0,
  reducedMotion = false,
): SkyHorizonPaletteOut {
  const preset = STYLIZED_SKY_CLOUDS_MODE_PRESETS[resolveCloudsMode(mode)];
  const harmony = clampFinite(cloudHarmonyPercent, 0, 100, 100) * 0.01;
  const night = clampFinite(nightIntensity, 0, 1, 0);
  const t =
    !reducedMotion && Number.isFinite(elapsedTimeSeconds) && elapsedTimeSeconds >= 0
      ? elapsedTimeSeconds
      : 0;
  const shimmer = reducedMotion ? 0 : Math.sin(t * 0.55) * 0.04;
  const baseGlow = (0.2 + harmony * 0.22 + night * 0.16 + shimmer) * (1 - night * 0.22);

  out.cloudTintHex = preset.cloudTintHex;
  out.horizonTopHex = preset.horizonTopHex;
  out.horizonBandHex = preset.horizonBandHex;
  out.cloudEmissiveHex = preset.cloudEmissiveHex;
  out.emissiveIntensity = clampFinite(baseGlow, 0.08, 0.72, 0.28);
  out.driftSpeedMultiplier = preset.driftSpeedMultiplier;
  out.softnessFactor = clampFinite(0.65 + harmony * 0.35, 0.65, 1, 0.85);
  return out;
}

export interface StylizedSkyCloudsState {
  isConstructed: boolean;
  cloudsMode: StylizedSkyCloudsMode;
  /** Atmospheric cloud harmony/density integrity from 0 to 100 (default 100). */
  cloudHarmonyPercent: number;
  constructedAtIso: string | null;
  lastHarmonizedAtIso: string | null;
  totalHarmonizations: number;
  ticksElapsed: number;
}

export interface StylizedSkyCloudsSnapshot {
  isConstructed: boolean;
  isCoreReady: boolean;
  isSatellitesReady: boolean;
  isDaylightReady: boolean;
  isUnlockedByLevel: boolean;
  canConstructNow: boolean;
  cloudsMode: StylizedSkyCloudsMode;
  modeTitleFa: string;
  modeShortLabelFa: string;
  cloudHarmonyPercent: number;
  needsHarmonization: boolean;
  isCriticalHarmony: boolean;
  synergyTier: StylizedSkyCloudsSynergyTier;
  synergyActive: boolean;
  synergyMatchCount: number;
  synergyWithCore: boolean;
  synergyWithSatellites: boolean;
  synergyWithDaylight: boolean;
  synergyLabelFa: string;
  synergyMultiplier: number;
  /** Always 0 before construction; guaranteed >= 0.6 when constructed (anti soft-lock). */
  efficiencyFactor: number;
  harmonyEfficiencyFactor: number;
  coreStabilityCouplingFactor: number;
  satelliteTetherCouplingFactor: number;
  daylightClarityCouplingFactor: number;
  energyBonusRatio: number;
  energyBonusPercent: number;
  tradeBonusRatio: number;
  tradeBonusPercent: number;
  wisdomBonusRatio: number;
  wisdomBonusPercent: number;
  resilienceBonusRatio: number;
  resilienceBonusPercent: number;
  cloudHarmonyDeltaPerTick: number;
  driftSpeedMultiplier: number;
  activeCloudCount: number;
}

export interface StylizedSkyCloudsConstructionResult<
  TSave extends SkyIslandSaveLike = SkyIslandSaveLike,
> {
  readonly ok: boolean;
  readonly reason:
    | 'constructed'
    | 'already_constructed'
    | 'core_required'
    | 'satellites_required'
    | 'daylight_required'
    | 'level_locked'
    | 'insufficient_gold'
    | 'insufficient_energy'
    | 'insufficient_mana_stones';
  readonly messageFa: string;
  readonly save: TSave;
  readonly coreState: SkyIslandCoreState;
  readonly cloudsState: StylizedSkyCloudsState;
  readonly deducted: Readonly<SkyIslandResourceCost>;
}

const VALID_CLOUDS_MODES: ReadonlySet<StylizedSkyCloudsMode> = new Set(
  STYLIZED_SKY_CLOUDS_MODE_ORDER,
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

function resolveCloudsMode(raw: unknown): StylizedSkyCloudsMode {
  if (typeof raw === 'string' && VALID_CLOUDS_MODES.has(raw as StylizedSkyCloudsMode)) {
    return raw as StylizedSkyCloudsMode;
  }
  return 'cirrus_trade_veil';
}

export function getStylizedSkyCloudsStorageKey(saveId: string | null | undefined): string {
  return `${SKY_ISLAND_CLOUDS_STORAGE_PREFIX}${sanitizeSaveId(saveId)}`;
}

export function createDefaultStylizedSkyCloudsState(): StylizedSkyCloudsState {
  return {
    isConstructed: false,
    cloudsMode: 'cirrus_trade_veil',
    cloudHarmonyPercent: 100,
    constructedAtIso: null,
    lastHarmonizedAtIso: null,
    totalHarmonizations: 0,
    ticksElapsed: 0,
  };
}

export function sanitizeStylizedSkyCloudsState(raw: unknown): StylizedSkyCloudsState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultStylizedSkyCloudsState();
  }
  const src = raw as Partial<StylizedSkyCloudsState>;
  return {
    isConstructed: Boolean(src.isConstructed),
    cloudsMode: resolveCloudsMode(src.cloudsMode),
    cloudHarmonyPercent: Math.round(clampFinite(src.cloudHarmonyPercent, 0, 100, 100)),
    constructedAtIso:
      typeof src.constructedAtIso === 'string' && src.constructedAtIso.trim().length > 0
        ? src.constructedAtIso.trim().slice(0, 64)
        : null,
    lastHarmonizedAtIso:
      typeof src.lastHarmonizedAtIso === 'string' && src.lastHarmonizedAtIso.trim().length > 0
        ? src.lastHarmonizedAtIso.trim().slice(0, 64)
        : null,
    totalHarmonizations: safeNonNegativeInt(src.totalHarmonizations, 0),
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

export function loadStylizedSkyCloudsState(
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
): StylizedSkyCloudsState {
  const storage = getSafeStorage(storageOverride);
  if (!storage) {
    return createDefaultStylizedSkyCloudsState();
  }
  try {
    const raw = storage.getItem(getStylizedSkyCloudsStorageKey(saveId));
    if (!raw) {
      return createDefaultStylizedSkyCloudsState();
    }
    return sanitizeStylizedSkyCloudsState(JSON.parse(raw));
  } catch {
    return createDefaultStylizedSkyCloudsState();
  }
}

export function saveStylizedSkyCloudsState(
  state: StylizedSkyCloudsState,
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
  options?: { readonly emitEvent?: boolean },
): StylizedSkyCloudsState {
  const clean = sanitizeStylizedSkyCloudsState(state);
  const storage = getSafeStorage(storageOverride);
  if (storage) {
    try {
      storage.setItem(getStylizedSkyCloudsStorageKey(saveId), JSON.stringify(clean));
    } catch {
      // Ignore quota errors gracefully
    }
  }
  if (options?.emitEvent !== false && typeof window !== 'undefined') {
    try {
      window.dispatchEvent(
        new CustomEvent(SKY_ISLAND_STATE_CHANGE_EVENT, {
          detail: { saveId: sanitizeSaveId(saveId), districtId: SKY_ISLAND_CLOUDS_DISTRICT_ID },
        }),
      );
    } catch {
      // Ignore event dispatch failures in non-DOM runtimes
    }
  }
  return clean;
}

export function clearStylizedSkyCloudsState(
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
): void {
  const storage = getSafeStorage(storageOverride);
  if (!storage) return;
  try {
    storage.removeItem(getStylizedSkyCloudsStorageKey(saveId));
  } catch {
    // Ignore storage removal errors
  }
}

/**
 * Atomic construction of «ابرهای استایلیزه و پس‌زمینه افق» (`stylized_sky_clouds`).
 * - Requires Phases 131 (`aether_citadel_core`), 132 (`satellite_islets_cluster`), and
 *   133 (`city_daylight_rig`).
 * - Preserves `schemaVersion: 2` and all unrelated save fields.
 * - Rejects duplicate builds, prerequisite/level locks, or insufficient resources with ZERO partial mutation.
 */
export function constructStylizedSkyClouds<TSave extends SkyIslandSaveLike>(
  save: TSave,
  existingCoreState?: SkyIslandCoreState | null,
  existingSatelliteState?: SatelliteIsletsState | null,
  existingDaylightState?: CityDaylightState | null,
  existingCloudsState?: StylizedSkyCloudsState | null,
  options?: { readonly nowIso?: string },
): StylizedSkyCloudsConstructionResult<TSave> {
  const coreState = sanitizeSkyIslandCoreState(existingCoreState ?? save?.skyIslandCore);
  const satState = sanitizeSatelliteIsletsState(existingSatelliteState);
  const daylightState = sanitizeCityDaylightState(existingDaylightState);
  const cloudsState = sanitizeStylizedSkyCloudsState(existingCloudsState);
  const zeroCost: SkyIslandResourceCost = Object.freeze({ gold: 0, energy: 0, manaStones: 0 });

  const hasSatBuilt =
    satState.isConstructed || coreState.builtDistrictIds.includes(SKY_ISLAND_SATELLITE_DISTRICT_ID);
  const hasDaylightBuilt =
    daylightState.isConstructed ||
    coreState.builtDistrictIds.includes(SKY_ISLAND_DAYLIGHT_DISTRICT_ID);

  if (
    cloudsState.isConstructed ||
    coreState.builtDistrictIds.includes(SKY_ISLAND_CLOUDS_DISTRICT_ID)
  ) {
    const syncedClouds: StylizedSkyCloudsState = cloudsState.isConstructed
      ? cloudsState
      : { ...cloudsState, isConstructed: true };
    return {
      ok: false,
      reason: 'already_constructed',
      messageFa: 'حلقه ابرهای استایلیزه و پس‌زمینه افق پیش‌تر پیرامون جزیره فعال شده است.',
      save,
      coreState,
      cloudsState: syncedClouds,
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
      cloudsState,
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
      cloudsState,
      deducted: zeroCost,
    };
  }

  if (!hasDaylightBuilt) {
    return {
      ok: false,
      reason: 'daylight_required',
      messageFa: 'برای شکل‌دهی ابرهای استایلیزه و پس‌زمینه افق، ابتدا نورپردازی روز روشن و گرم (مرحله ۳) را برپا کنید.',
      save,
      coreState,
      cloudsState,
      deducted: zeroCost,
    };
  }

  const mainHouseLevel = resolveMainHouseLevel(save);
  if (mainHouseLevel < SKY_ISLAND_CLOUDS_MIN_MAIN_HOUSE_LEVEL) {
    return {
      ok: false,
      reason: 'level_locked',
      messageFa: `برای فعال‌سازی ابرهای استایلیزه و افق، خانه اصلی باید دست‌کم در سطح ${SKY_ISLAND_CLOUDS_MIN_MAIN_HOUSE_LEVEL.toLocaleString('fa-IR')} باشد.`,
      save,
      coreState,
      cloudsState,
      deducted: zeroCost,
    };
  }

  const availableGold = resolveGold(save);
  if (availableGold < SKY_ISLAND_CLOUDS_COST.gold) {
    return {
      ok: false,
      reason: 'insufficient_gold',
      messageFa: `طلای خزانه کافی نیست (نیاز: ${SKY_ISLAND_CLOUDS_COST.gold.toLocaleString('fa-IR')} طلا).`,
      save,
      coreState,
      cloudsState,
      deducted: zeroCost,
    };
  }

  const availableEnergy = resolveEnergy(save);
  if (availableEnergy < SKY_ISLAND_CLOUDS_COST.energy) {
    return {
      ok: false,
      reason: 'insufficient_energy',
      messageFa: `انرژی سیاره کافی نیست (نیاز: ${SKY_ISLAND_CLOUDS_COST.energy.toLocaleString('fa-IR')} انرژی).`,
      save,
      coreState,
      cloudsState,
      deducted: zeroCost,
    };
  }

  const availableManaStones = resolveManaStones(save);
  if (availableManaStones < SKY_ISLAND_CLOUDS_COST.manaStones) {
    return {
      ok: false,
      reason: 'insufficient_mana_stones',
      messageFa: `سنگ مانا کافی نیست (نیاز: ${SKY_ISLAND_CLOUDS_COST.manaStones.toLocaleString('fa-IR')} سنگ مانا).`,
      save,
      coreState,
      cloudsState,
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

  const nextCoreState: SkyIslandCoreState = {
    ...coreState,
    builtDistrictIds: Array.from(nextBuiltSet),
  };

  const nextCloudsState: StylizedSkyCloudsState = {
    ...cloudsState,
    isConstructed: true,
    cloudHarmonyPercent: 100,
    constructedAtIso: nowIso,
  };

  const nextGold = Math.max(0, availableGold - SKY_ISLAND_CLOUDS_COST.gold);
  const nextEnergy = Math.max(0, availableEnergy - SKY_ISLAND_CLOUDS_COST.energy);
  const nextManaStones = Math.max(0, availableManaStones - SKY_ISLAND_CLOUDS_COST.manaStones);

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
    messageFa: 'ابرهای استایلیزه و پس‌زمینه افق با شکوه بر گرد جزیره شناور گسترده شدند!',
    save: nextSave,
    coreState: nextCoreState,
    cloudsState: nextCloudsState,
    deducted: SKY_ISLAND_CLOUDS_COST,
  };
}

export function setStylizedSkyCloudsMode(
  state: StylizedSkyCloudsState | null | undefined,
  mode: StylizedSkyCloudsMode,
): StylizedSkyCloudsState {
  const clean = sanitizeStylizedSkyCloudsState(state);
  const safeMode = resolveCloudsMode(mode);
  if (clean.cloudsMode === safeMode) {
    return clean;
  }
  return {
    ...clean,
    cloudsMode: safeMode,
  };
}

export function harmonizeSkyClouds(
  state: StylizedSkyCloudsState | null | undefined,
  options?: { readonly nowIso?: string },
): StylizedSkyCloudsState {
  const clean = sanitizeStylizedSkyCloudsState(state);
  if (!clean.isConstructed) {
    return clean;
  }
  const nowIso =
    typeof options?.nowIso === 'string' && options.nowIso.trim().length > 0
      ? options.nowIso.trim()
      : new Date().toISOString();
  return {
    ...clean,
    cloudHarmonyPercent: 100,
    lastHarmonizedAtIso: nowIso,
    totalHarmonizations: clean.totalHarmonizations + 1,
  };
}

export function advanceStylizedSkyCloudsTick(
  state: StylizedSkyCloudsState | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
): StylizedSkyCloudsState {
  const clean = sanitizeStylizedSkyCloudsState(state);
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
  const preset = STYLIZED_SKY_CLOUDS_MODE_PRESETS[clean.cloudsMode];
  const nextHarmony = Math.round(
    clampFinite(clean.cloudHarmonyPercent + preset.cloudHarmonyDeltaPerTick, 0, 100, 100),
  );
  return {
    ...clean,
    cloudHarmonyPercent: nextHarmony,
    ticksElapsed: clean.ticksElapsed + 1,
  };
}

export function createStylizedSkyCloudsSnapshotBuffer(): StylizedSkyCloudsSnapshot {
  const def = STYLIZED_SKY_CLOUDS_MODE_PRESETS.cirrus_trade_veil;
  return {
    isConstructed: false,
    isCoreReady: false,
    isSatellitesReady: false,
    isDaylightReady: false,
    isUnlockedByLevel: false,
    canConstructNow: false,
    cloudsMode: def.id,
    modeTitleFa: def.titleFa,
    modeShortLabelFa: def.shortLabelFa,
    cloudHarmonyPercent: 100,
    needsHarmonization: false,
    isCriticalHarmony: false,
    synergyTier: 'none',
    synergyActive: false,
    synergyMatchCount: 0,
    synergyWithCore: false,
    synergyWithSatellites: false,
    synergyWithDaylight: false,
    synergyLabelFa: def.fullSynergyLabelFa,
    synergyMultiplier: 1,
    efficiencyFactor: 0,
    harmonyEfficiencyFactor: 1,
    coreStabilityCouplingFactor: 1,
    satelliteTetherCouplingFactor: 1,
    daylightClarityCouplingFactor: 1,
    energyBonusRatio: 0,
    energyBonusPercent: 0,
    tradeBonusRatio: 0,
    tradeBonusPercent: 0,
    wisdomBonusRatio: 0,
    wisdomBonusPercent: 0,
    resilienceBonusRatio: 0,
    resilienceBonusPercent: 0,
    cloudHarmonyDeltaPerTick: 0,
    driftSpeedMultiplier: def.driftSpeedMultiplier,
    activeCloudCount: 0,
  };
}

/**
 * STRICT Zero-Allocation snapshot computation for Phase 134.
 * Mutates `out` in place with zero heap allocations.
 */
export function computeStylizedSkyCloudsSnapshotInto(
  out: StylizedSkyCloudsSnapshot,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
): StylizedSkyCloudsSnapshot {
  const mainHouseLevel = resolveMainHouseLevel(save);
  const srcCore = coreState ?? save?.skyIslandCore ?? null;

  let isCoreReady = false;
  let coreAltitude: SkyIslandAltitudeMode = 'cloud_trade_lane';
  let coreStability = 100;
  let hasSatInCoreList = false;
  let hasDaylightInCoreList = false;
  let hasCloudsInCoreList = false;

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

  let isConstructed = hasCloudsInCoreList;
  let cloudsMode: StylizedSkyCloudsMode = 'cirrus_trade_veil';
  let harmony = 100;

  if (cloudsState && typeof cloudsState === 'object') {
    if (cloudsState.isConstructed) {
      isConstructed = true;
    }
    cloudsMode = resolveCloudsMode(cloudsState.cloudsMode);
    harmony = Math.round(clampFinite(cloudsState.cloudHarmonyPercent, 0, 100, 100));
  }

  const preset = STYLIZED_SKY_CLOUDS_MODE_PRESETS[cloudsMode];
  const isUnlockedByLevel = mainHouseLevel >= SKY_ISLAND_CLOUDS_MIN_MAIN_HOUSE_LEVEL;
  const hasResources =
    resolveGold(save) >= SKY_ISLAND_CLOUDS_COST.gold &&
    resolveEnergy(save) >= SKY_ISLAND_CLOUDS_COST.energy &&
    resolveManaStones(save) >= SKY_ISLAND_CLOUDS_COST.manaStones;

  out.isConstructed = isConstructed && isCoreReady && isSatellitesReady && isDaylightReady;
  out.isCoreReady = isCoreReady;
  out.isSatellitesReady = isSatellitesReady;
  out.isDaylightReady = isDaylightReady;
  out.isUnlockedByLevel = isUnlockedByLevel;
  out.canConstructNow =
    !out.isConstructed &&
    isCoreReady &&
    isSatellitesReady &&
    isDaylightReady &&
    isUnlockedByLevel &&
    hasResources;
  out.cloudsMode = cloudsMode;
  out.modeTitleFa = preset.titleFa;
  out.modeShortLabelFa = preset.shortLabelFa;
  out.cloudHarmonyPercent = harmony;
  out.driftSpeedMultiplier = preset.driftSpeedMultiplier;

  if (!out.isConstructed) {
    out.needsHarmonization = false;
    out.isCriticalHarmony = false;
    out.synergyTier = 'none';
    out.synergyActive = false;
    out.synergyMatchCount = 0;
    out.synergyWithCore = false;
    out.synergyWithSatellites = false;
    out.synergyWithDaylight = false;
    out.synergyLabelFa = preset.fullSynergyLabelFa;
    out.synergyMultiplier = 1;
    out.efficiencyFactor = 0;
    out.harmonyEfficiencyFactor = 1;
    out.coreStabilityCouplingFactor = 1;
    out.satelliteTetherCouplingFactor = 1;
    out.daylightClarityCouplingFactor = 1;
    out.energyBonusRatio = 0;
    out.energyBonusPercent = 0;
    out.tradeBonusRatio = 0;
    out.tradeBonusPercent = 0;
    out.wisdomBonusRatio = 0;
    out.wisdomBonusPercent = 0;
    out.resilienceBonusRatio = 0;
    out.resilienceBonusPercent = 0;
    out.cloudHarmonyDeltaPerTick = 0;
    out.activeCloudCount = 0;
    return out;
  }

  const floor = SKY_ISLAND_CLOUDS_MIN_EFFICIENCY_FLOOR;
  const harmonyEff = clampFinite(floor + (1 - floor) * (harmony * 0.01), floor, 1, 1);
  const coreCoupling = clampFinite(floor + (1 - floor) * (coreStability * 0.01), floor, 1, 1);
  const satCoupling = clampFinite(floor + (1 - floor) * (satTether * 0.01), floor, 1, 1);
  const dayCoupling = clampFinite(floor + (1 - floor) * (daylightClarity * 0.01), floor, 1, 1);
  // Weighted 4-layer coupling strictly clamped to [0.6, 1.0] (zero soft-lock even at 0%/0%/0%/0%)
  const combinedEff = clampFinite(
    harmonyEff * 0.45 + coreCoupling * 0.2 + satCoupling * 0.18 + dayCoupling * 0.17,
    floor,
    1,
    1,
  );

  const synergyWithCore = coreAltitude === preset.synergyAltitudeMode;
  const synergyWithSatellites = satMode === preset.synergySatelliteMode;
  const synergyWithDaylight = daylightMode === preset.synergyDaylightMode;
  const matchCount =
    (synergyWithCore ? 1 : 0) +
    (synergyWithSatellites ? 1 : 0) +
    (synergyWithDaylight ? 1 : 0);

  let synergyTier: StylizedSkyCloudsSynergyTier = 'none';
  let synergyMultiplier = 1;
  let synergyLabelFa = preset.fullSynergyLabelFa;

  if (matchCount === 3) {
    synergyTier = 'quadruple';
    synergyMultiplier = SKY_ISLAND_CLOUDS_QUADRUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = preset.fullSynergyLabelFa;
  } else if (matchCount === 2) {
    synergyTier = 'triple';
    synergyMultiplier = SKY_ISLAND_CLOUDS_TRIPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی سه‌گانه ابر و آسمان';
  } else if (matchCount === 1) {
    synergyTier = 'double';
    synergyMultiplier = SKY_ISLAND_CLOUDS_DOUBLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = synergyWithDaylight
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

  out.needsHarmonization = harmony < 100;
  out.isCriticalHarmony = harmony <= SKY_ISLAND_STABILITY_WARNING_THRESHOLD;
  out.synergyTier = synergyTier;
  out.synergyActive = synergyTier !== 'none';
  out.synergyMatchCount = matchCount;
  out.synergyWithCore = synergyWithCore;
  out.synergyWithSatellites = synergyWithSatellites;
  out.synergyWithDaylight = synergyWithDaylight;
  out.synergyLabelFa = synergyLabelFa;
  out.synergyMultiplier = synergyMultiplier;
  out.efficiencyFactor = combinedEff;
  out.harmonyEfficiencyFactor = harmonyEff;
  out.coreStabilityCouplingFactor = coreCoupling;
  out.satelliteTetherCouplingFactor = satCoupling;
  out.daylightClarityCouplingFactor = dayCoupling;
  out.energyBonusRatio = energyRatio;
  out.energyBonusPercent = Math.round(energyRatio * 100);
  out.tradeBonusRatio = tradeRatio;
  out.tradeBonusPercent = Math.round(tradeRatio * 100);
  out.wisdomBonusRatio = wisdomRatio;
  out.wisdomBonusPercent = Math.round(wisdomRatio * 100);
  out.resilienceBonusRatio = resilienceRatio;
  out.resilienceBonusPercent = Math.round(resilienceRatio * 100);
  out.cloudHarmonyDeltaPerTick = preset.cloudHarmonyDeltaPerTick;
  out.activeCloudCount = STYLIZED_CLOUD_ANCHORS.length;
  return out;
}

export function computeStylizedSkyCloudsSnapshot(
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
): StylizedSkyCloudsSnapshot {
  return computeStylizedSkyCloudsSnapshotInto(
    createStylizedSkyCloudsSnapshotBuffer(),
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
  );
}

// Reusable scratch buffer for synchronous scalar bonus helpers (zero per-call alloc)
const _cloudsBonusScratch = createStylizedSkyCloudsSnapshotBuffer();

function applyRatioBonusSafely(baseValue: number, ratio: number): number {
  const safeBase = safeNonNegativeFinite(baseValue, 0);
  if (safeBase === 0) return 0;
  const safeRatio = clampFinite(ratio, 0, 2, 0);
  return safeBase * (1 + safeRatio);
}

export function applyStylizedSkyCloudsEnergyBonus(
  baseEnergy: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
): number {
  const snap = computeStylizedSkyCloudsSnapshotInto(
    _cloudsBonusScratch,
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
  );
  return applyRatioBonusSafely(baseEnergy, snap.isConstructed ? snap.energyBonusRatio : 0);
}

export function applyStylizedSkyCloudsTradeBonus(
  baseTradeGold: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
): number {
  const snap = computeStylizedSkyCloudsSnapshotInto(
    _cloudsBonusScratch,
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
  );
  return applyRatioBonusSafely(baseTradeGold, snap.isConstructed ? snap.tradeBonusRatio : 0);
}

export function applyStylizedSkyCloudsWisdomBonus(
  baseWisdom: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
): number {
  const snap = computeStylizedSkyCloudsSnapshotInto(
    _cloudsBonusScratch,
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
  );
  return applyRatioBonusSafely(baseWisdom, snap.isConstructed ? snap.wisdomBonusRatio : 0);
}

export interface StylizedSkyCloudsRenderGuardInput {
  readonly isCoreConstructed: boolean;
  readonly isSatellitesConstructed: boolean;
  readonly isDaylightConstructed: boolean;
  readonly isCloudsConstructed: boolean;
  readonly mainHouseLevel?: number | null;
  readonly isHellModeActive?: boolean;
  readonly isUnderwater?: boolean;
}

/**
 * Ensures 0 extra Draw Calls before Phases 131–134 are constructed, at Lv.1, or in Hell / Underwater.
 */
export function shouldRenderStylizedSkyClouds3D(
  input: StylizedSkyCloudsRenderGuardInput,
): boolean {
  if (
    !input ||
    !input.isCoreConstructed ||
    !input.isSatellitesConstructed ||
    !input.isDaylightConstructed ||
    !input.isCloudsConstructed
  ) {
    return false;
  }
  if (input.isHellModeActive || input.isUnderwater) return false;
  const safeLevel = clampFinite(input.mainHouseLevel, 1, 999, 1);
  return safeLevel >= SKY_ISLAND_CLOUDS_MIN_MAIN_HOUSE_LEVEL;
}
