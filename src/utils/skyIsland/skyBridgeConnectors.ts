/**
 * @file skyBridgeConnectors.ts
 * @description Pure, deterministic, Zero-Allocation engine for Roadmap 4
 * «شهر جزیره شناور / Sky Island Civilization» — Phase 9/50 (Global Phase 139/200, 69.5% — Wave 2).
 *
 * Aligns 100% with `docs/roadmaps/04-floating-city.md` (Wave 2, Phase 9: `skyBridgeConnectors.ts`):
 * «پل‌های معلق جزایر اقماری» — پل‌های نورانی و سنگی با نرده فیروزه‌ای متصل‌کننده جزیره اصلی به جزیره‌های کوچک اطراف.
 *
 * Architectural Guarantees:
 * - Zero side effects on import; zero mandatory window/document/WebGL dependencies.
 * - Isolated under `src/utils/skyIsland/` (lazy `feature-sky-island` chunk; 0 impact on `index-*.js`).
 * - Strict `schemaVersion: 2` preservation and `saveId`-scoped storage isolation.
 * - Backward-compatible with Phases 131–138 saves without sky bridge connectors state (hydrates cleanly as unbuilt).
 * - Requires all 8 previous phases (`aether_citadel_core` through `arched_canal_bridges`) + Lv.4 main house.
 * - Nonuple Wave-2↔Wave-1 synergy coupling across all 9 active layers:
 *   1 match = ×1.07 (`double`), 2 matches = ×1.15 (`triple`),
 *   3 matches = ×1.24 (`quadruple`), 4 matches = ×1.34 (`quintuple`),
 *   5 matches = ×1.44 (`sextuple`), 6 matches = ×1.55 (`septuple`),
 *   7 matches = ×1.66 (`octuple`), 8 matches = ×1.78 (`nonuple`).
 * - Anti soft-lock guarantee: efficiency factor never drops below `0.6` when constructed
 *   (rounded cleanly to avoid IEEE-754 floating-point drift).
 * - Strict Zero-Allocation hot paths via `computeSkyBridgeConnectorsSnapshotInto`,
 *   `computeSkyBridgeGlowInto`, and `computeSkyBridgeSpanTransformInto`.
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
  SATELLITE_ISLET_ANCHORS,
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
import {
  SKY_ISLAND_ARCHED_BRIDGES_DISTRICT_ID,
  sanitizeArchedBridgesState,
  type ArchedBridgesMode,
  type ArchedBridgesState,
} from './archedCanalBridges';

export const SKY_ISLAND_SKY_BRIDGES_DISTRICT_ID = 'sky_bridge_connectors' as const;
export const SKY_ISLAND_SKY_BRIDGES_STORAGE_PREFIX =
  'takvin_sky_island_sky_bridges_v1_' as const;
export const SKY_ISLAND_SKY_BRIDGES_MIN_MAIN_HOUSE_LEVEL = SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL;
export const SKY_ISLAND_SKY_BRIDGES_MIN_EFFICIENCY_FLOOR = SKY_ISLAND_MIN_EFFICIENCY_FLOOR;

export const SKY_ISLAND_SKY_BRIDGES_DOUBLE_SYNERGY_MULTIPLIER = 1.07 as const;
export const SKY_ISLAND_SKY_BRIDGES_TRIPLE_SYNERGY_MULTIPLIER = 1.15 as const;
export const SKY_ISLAND_SKY_BRIDGES_QUADRUPLE_SYNERGY_MULTIPLIER = 1.24 as const;
export const SKY_ISLAND_SKY_BRIDGES_QUINTUPLE_SYNERGY_MULTIPLIER = 1.34 as const;
export const SKY_ISLAND_SKY_BRIDGES_SEXTUPLE_SYNERGY_MULTIPLIER = 1.44 as const;
export const SKY_ISLAND_SKY_BRIDGES_SEPTUPLE_SYNERGY_MULTIPLIER = 1.55 as const;
export const SKY_ISLAND_SKY_BRIDGES_OCTUPLE_SYNERGY_MULTIPLIER = 1.66 as const;
export const SKY_ISLAND_SKY_BRIDGES_NONUPLE_SYNERGY_MULTIPLIER = 1.78 as const;

export const SKY_BRIDGE_ANCHOR_INNER_RADIUS_METERS = 15.8 as const;
export const SKY_BRIDGE_ANCHOR_INNER_Y_METERS = 1.65 as const;
export const SKY_BRIDGE_MAX_COUNT = SATELLITE_ISLET_ANCHORS.length;

export type SkyBridgeConnectorsMode =
  | 'luminous_trade_causeway'
  | 'aether_conduit_span'
  | 'turquoise_pilgrim_walkway';

export type SkyBridgeConnectorsSynergyTier =
  | 'none'
  | 'double'
  | 'triple'
  | 'quadruple'
  | 'quintuple'
  | 'sextuple'
  | 'septuple'
  | 'octuple'
  | 'nonuple';

export const SKY_ISLAND_SKY_BRIDGES_COST: Readonly<SkyIslandResourceCost> = Object.freeze({
  gold: 470,
  energy: 280,
  manaStones: 4,
});

export interface SkyBridgeConnectorsModePreset {
  readonly id: SkyBridgeConnectorsMode;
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
  readonly synergyArchedBridgesMode: ArchedBridgesMode;
  readonly fullSynergyLabelFa: string;
  readonly energyBonusRatio: number;
  readonly tradeBonusRatio: number;
  readonly wisdomBonusRatio: number;
  readonly resilienceBonusRatio: number;
  /** Signed suspension cable tension delta per tick (negative = wind load wear, positive = recovery). */
  readonly tensionDeltaPerTick: number;
  readonly railGlowHex: string;
  readonly stoneTrimHex: string;
}

export const SKY_BRIDGE_CONNECTORS_MODE_PRESETS: Readonly<
  Record<SkyBridgeConnectorsMode, SkyBridgeConnectorsModePreset>
> = Object.freeze({
  luminous_trade_causeway: Object.freeze({
    id: 'luminous_trade_causeway',
    titleFa: 'شاهراه نورانی تجارت (متعادل)',
    shortLabelFa: 'شاهراه نورانی',
    descriptionFa:
      'اتصال سنگی و نورانی جزیره اصلی به جزایر اقماری برای جابه‌جایی سریع کالا و رشد تجارت با فرسایش آرام مهارها.',
    synergyAltitudeMode: 'cloud_trade_lane',
    synergySatelliteMode: 'anchor_quarry_drift',
    synergyDaylightMode: 'golden_meridian',
    synergyCloudsMode: 'cirrus_trade_veil',
    synergyCameraMode: 'panoramic_trade_orbit',
    synergyCanalMode: 'azure_ring_circulation',
    synergyWaterMode: 'turquoise_foam_flow',
    synergyArchedBridgesMode: 'grand_trade_span',
    fullSynergyLabelFa: 'هم‌افزایی نه‌گانه شاهراه نورانی',
    energyBonusRatio: 0.12,
    tradeBonusRatio: 0.3,
    wisdomBonusRatio: 0.12,
    resilienceBonusRatio: 0.06,
    tensionDeltaPerTick: -2,
    railGlowHex: '#22d3ee',
    stoneTrimHex: '#e2e8f0',
  }),
  aether_conduit_span: Object.freeze({
    id: 'aether_conduit_span',
    titleFa: 'پل انتقال اتر و انرژی',
    shortLabelFa: 'پل انرژی',
    descriptionFa:
      'تبدیل نرده‌های فیروزه‌ای به هادی پرقدرت انرژی و دانش میان جزایر خورشیدی و سیتادل با کشش و فرسایش بیشتر.',
    synergyAltitudeMode: 'high_aether_harvest',
    synergySatelliteMode: 'solar_relay_array',
    synergyDaylightMode: 'radiant_zenith',
    synergyCloudsMode: 'prism_mist_canopy',
    synergyCameraMode: 'survey_zenith_focus',
    synergyCanalMode: 'deep_basin_turbine',
    synergyWaterMode: 'deep_cobalt_tide',
    synergyArchedBridgesMode: 'scholar_arch_passage',
    fullSynergyLabelFa: 'هم‌افزایی نه‌گانه پل‌های اتر',
    energyBonusRatio: 0.32,
    tradeBonusRatio: 0.06,
    wisdomBonusRatio: 0.28,
    resilienceBonusRatio: 0,
    tensionDeltaPerTick: -5,
    railGlowHex: '#38bdf8',
    stoneTrimHex: '#cbd5e1',
  }),
  turquoise_pilgrim_walkway: Object.freeze({
    id: 'turquoise_pilgrim_walkway',
    titleFa: 'گذرگاه آرامش و نرده فیروزه‌ای',
    shortLabelFa: 'گذرگاه فیروزه‌ای',
    descriptionFa:
      'کاهش تنش باد، تنظیم خودکار کشش کابل‌ها و تقویت پیوسته آرامش و حکمت در رفت‌وآمد میان جزایر معلق.',
    synergyAltitudeMode: 'low_canopy_shelter',
    synergySatelliteMode: 'statue_sanctuary_ring',
    synergyDaylightMode: 'amber_dawn_calm',
    synergyCloudsMode: 'velvet_horizon_calm',
    synergyCameraMode: 'serene_glide_overview',
    synergyCanalMode: 'tranquil_mirror_moat',
    synergyWaterMode: 'crystal_shore_calm',
    synergyArchedBridgesMode: 'ceremonial_stone_haven',
    fullSynergyLabelFa: 'هم‌افزایی نه‌گانه گذرگاه فیروزه‌ای',
    energyBonusRatio: 0,
    tradeBonusRatio: 0.08,
    wisdomBonusRatio: 0.18,
    resilienceBonusRatio: 0.32,
    tensionDeltaPerTick: 4,
    railGlowHex: '#2dd4bf',
    stoneTrimHex: '#f1f5f9',
  }),
});

export const SKY_BRIDGE_CONNECTORS_MODE_ORDER: readonly SkyBridgeConnectorsMode[] = Object.freeze([
  'luminous_trade_causeway',
  'aether_conduit_span',
  'turquoise_pilgrim_walkway',
]);

export interface SkyBridgeGlowOut {
  emissiveIntensity: number;
  pulseOffset: number;
  railGlowHex: string;
  stoneTrimHex: string;
  tensionFactor: number;
  nightFactor: number;
}

export function createSkyBridgeGlowBuffer(): SkyBridgeGlowOut {
  const def = SKY_BRIDGE_CONNECTORS_MODE_PRESETS.luminous_trade_causeway;
  return {
    emissiveIntensity: 0.42,
    pulseOffset: 0,
    railGlowHex: def.railGlowHex,
    stoneTrimHex: def.stoneTrimHex,
    tensionFactor: 1,
    nightFactor: 0,
  };
}

/**
 * STRICT Zero-Allocation per-frame turquoise railing glow computation for Phase 139.
 * Halts oscillation completely when `reducedMotion` is true.
 */
export function computeSkyBridgeGlowInto(
  out: SkyBridgeGlowOut,
  mode: SkyBridgeConnectorsMode | null | undefined,
  cableTensionPercent: number,
  nightIntensity: number,
  elapsedTimeSeconds: number,
  reducedMotion = false,
): SkyBridgeGlowOut {
  const preset = SKY_BRIDGE_CONNECTORS_MODE_PRESETS[resolveSkyBridgeConnectorsMode(mode)];
  const safeTension = clampFinite(cableTensionPercent, 0, 100, 100) * 0.01;
  const safeNight = clampFinite(nightIntensity, 0, 1, 0);
  const t =
    !reducedMotion && Number.isFinite(elapsedTimeSeconds) && elapsedTimeSeconds >= 0
      ? elapsedTimeSeconds
      : 0;
  const pulse = reducedMotion ? 0 : Math.sin(t * 1.75) * 0.08;
  const baseGlow = 0.28 + safeNight * 0.46;
  out.pulseOffset = pulse;
  out.tensionFactor = safeTension;
  out.nightFactor = safeNight;
  out.railGlowHex = preset.railGlowHex;
  out.stoneTrimHex = preset.stoneTrimHex;
  out.emissiveIntensity = clampFinite(
    (baseGlow + pulse) * (0.62 + 0.38 * safeTension),
    0.18,
    1.05,
    0.42,
  );
  return out;
}

export interface SkyBridgeSpanTransformOut {
  midX: number;
  midY: number;
  midZ: number;
  length: number;
  yawRad: number;
  pitchRad: number;
}

export function createSkyBridgeSpanTransformBuffer(): SkyBridgeSpanTransformOut {
  return { midX: 0, midY: 0, midZ: 0, length: 1, yawRad: 0, pitchRad: 0 };
}

/**
 * STRICT Zero-Allocation span orientation solver connecting a point on the main island rim
 * to a satellite islet anchor. Guards non-finite inputs and clamps span length safely.
 */
export function computeSkyBridgeSpanTransformInto(
  out: SkyBridgeSpanTransformOut,
  startX: number,
  startY: number,
  startZ: number,
  endX: number,
  endY: number,
  endZ: number,
): SkyBridgeSpanTransformOut {
  const sx = Number.isFinite(startX) ? startX : 0;
  const sy = Number.isFinite(startY) ? startY : 0;
  const sz = Number.isFinite(startZ) ? startZ : 0;
  const ex = Number.isFinite(endX) ? endX : 1;
  const ey = Number.isFinite(endY) ? endY : 0;
  const ez = Number.isFinite(endZ) ? endZ : 0;

  const dx = ex - sx;
  const dy = ey - sy;
  const dz = ez - sz;
  const horizLen = Math.hypot(dx, dz);
  const totalLen = Math.hypot(dx, dy, dz);

  out.midX = (sx + ex) * 0.5;
  out.midY = (sy + ey) * 0.5;
  out.midZ = (sz + ez) * 0.5;
  out.length = clampFinite(totalLen, 0.5, 120, 1);
  out.yawRad = Math.atan2(dx, dz);
  out.pitchRad = -Math.atan2(dy, Math.max(0.001, horizLen));
  return out;
}

export interface SkyBridgeConnectorsState {
  isConstructed: boolean;
  skyBridgesMode: SkyBridgeConnectorsMode;
  /** Suspension cable & turquoise railing tension integrity from 0 to 100 (default 100). */
  cableTensionPercent: number;
  constructedAtIso: string | null;
  lastRetensionedAtIso: string | null;
  totalRetensions: number;
  ticksElapsed: number;
}

export interface SkyBridgeConnectorsSnapshot {
  isConstructed: boolean;
  isPrerequisitesComplete: boolean;
  isCoreReady: boolean;
  isSatellitesReady: boolean;
  isDaylightReady: boolean;
  isCloudsReady: boolean;
  isOrbitalCameraReady: boolean;
  isCentralCanalReady: boolean;
  isWaterShaderReady: boolean;
  isArchedBridgesReady: boolean;
  isUnlockedByLevel: boolean;
  canConstructNow: boolean;
  skyBridgesMode: SkyBridgeConnectorsMode;
  modeTitleFa: string;
  modeShortLabelFa: string;
  cableTensionPercent: number;
  needsRetension: boolean;
  isCriticalTension: boolean;
  synergyTier: SkyBridgeConnectorsSynergyTier;
  synergyActive: boolean;
  synergyMatchCount: number;
  synergyWithCore: boolean;
  synergyWithSatellites: boolean;
  synergyWithDaylight: boolean;
  synergyWithClouds: boolean;
  synergyWithCamera: boolean;
  synergyWithCanal: boolean;
  synergyWithWater: boolean;
  synergyWithArchedBridges: boolean;
  synergyLabelFa: string;
  synergyMultiplier: number;
  /** Always 0 before construction; guaranteed >= 0.6 when constructed (anti soft-lock). */
  efficiencyFactor: number;
  tensionEfficiencyFactor: number;
  archedBridgesCouplingFactor: number;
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
  tensionDeltaPerTick: number;
  connectedIsletCount: number;
}

export interface SkyBridgeConnectorsConstructionResult<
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
    | 'arched_bridges_required'
    | 'level_locked'
    | 'insufficient_gold'
    | 'insufficient_energy'
    | 'insufficient_mana_stones';
  readonly messageFa: string;
  readonly save: TSave;
  readonly coreState: SkyIslandCoreState;
  readonly skyBridgesState: SkyBridgeConnectorsState;
  readonly deducted: Readonly<SkyIslandResourceCost>;
}

const VALID_SKY_BRIDGES_MODES: ReadonlySet<SkyBridgeConnectorsMode> = new Set(
  SKY_BRIDGE_CONNECTORS_MODE_ORDER,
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

function resolveSkyBridgeConnectorsMode(raw: unknown): SkyBridgeConnectorsMode {
  if (typeof raw === 'string' && VALID_SKY_BRIDGES_MODES.has(raw as SkyBridgeConnectorsMode)) {
    return raw as SkyBridgeConnectorsMode;
  }
  return 'luminous_trade_causeway';
}

export function getSkyBridgeConnectorsStorageKey(saveId: string | null | undefined): string {
  return `${SKY_ISLAND_SKY_BRIDGES_STORAGE_PREFIX}${sanitizeSaveId(saveId)}`;
}

export function createDefaultSkyBridgeConnectorsState(): SkyBridgeConnectorsState {
  return {
    isConstructed: false,
    skyBridgesMode: 'luminous_trade_causeway',
    cableTensionPercent: 100,
    constructedAtIso: null,
    lastRetensionedAtIso: null,
    totalRetensions: 0,
    ticksElapsed: 0,
  };
}

export function sanitizeSkyBridgeConnectorsState(raw: unknown): SkyBridgeConnectorsState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultSkyBridgeConnectorsState();
  }
  const src = raw as Partial<SkyBridgeConnectorsState>;
  return {
    isConstructed: Boolean(src.isConstructed),
    skyBridgesMode: resolveSkyBridgeConnectorsMode(src.skyBridgesMode),
    cableTensionPercent: Math.round(clampFinite(src.cableTensionPercent, 0, 100, 100)),
    constructedAtIso:
      typeof src.constructedAtIso === 'string' && src.constructedAtIso.trim().length > 0
        ? src.constructedAtIso.trim().slice(0, 64)
        : null,
    lastRetensionedAtIso:
      typeof src.lastRetensionedAtIso === 'string' && src.lastRetensionedAtIso.trim().length > 0
        ? src.lastRetensionedAtIso.trim().slice(0, 64)
        : null,
    totalRetensions: safeNonNegativeInt(src.totalRetensions, 0),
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

export function loadSkyBridgeConnectorsState(
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
): SkyBridgeConnectorsState {
  const storage = getSafeStorage(storageOverride);
  if (!storage) {
    return createDefaultSkyBridgeConnectorsState();
  }
  try {
    const raw = storage.getItem(getSkyBridgeConnectorsStorageKey(saveId));
    if (!raw) {
      return createDefaultSkyBridgeConnectorsState();
    }
    return sanitizeSkyBridgeConnectorsState(JSON.parse(raw));
  } catch {
    return createDefaultSkyBridgeConnectorsState();
  }
}

export function saveSkyBridgeConnectorsState(
  state: SkyBridgeConnectorsState,
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
  options?: { readonly emitEvent?: boolean },
): SkyBridgeConnectorsState {
  const clean = sanitizeSkyBridgeConnectorsState(state);
  const storage = getSafeStorage(storageOverride);
  if (storage) {
    try {
      storage.setItem(getSkyBridgeConnectorsStorageKey(saveId), JSON.stringify(clean));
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
            districtId: SKY_ISLAND_SKY_BRIDGES_DISTRICT_ID,
          },
        }),
      );
    } catch {
      // Ignore event dispatch failures in non-DOM runtimes
    }
  }
  return clean;
}

export function clearSkyBridgeConnectorsState(
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
): void {
  const storage = getSafeStorage(storageOverride);
  if (!storage) return;
  try {
    storage.removeItem(getSkyBridgeConnectorsStorageKey(saveId));
  } catch {
    // Ignore storage removal errors
  }
}

/**
 * Atomic construction of «پل‌های معلق جزایر اقماری» (`sky_bridge_connectors`).
 * - Requires all 8 previous phases (131–138) + Lv.4 main house.
 * - Preserves `schemaVersion: 2` and all unrelated save fields.
 * - Rejects duplicate builds, prerequisite/level locks, or insufficient resources with ZERO partial mutation.
 */
export function constructSkyBridgeConnectors<TSave extends SkyIslandSaveLike>(
  save: TSave,
  existingCoreState?: SkyIslandCoreState | null,
  existingSatelliteState?: SatelliteIsletsState | null,
  existingDaylightState?: CityDaylightState | null,
  existingCloudsState?: StylizedSkyCloudsState | null,
  existingCameraState?: CityOrbitalCameraState | null,
  existingCanalState?: CentralCanalState | null,
  existingWaterState?: StylizedWaterState | null,
  existingArchedBridgesState?: ArchedBridgesState | null,
  existingSkyBridgesState?: SkyBridgeConnectorsState | null,
  options?: { readonly nowIso?: string },
): SkyBridgeConnectorsConstructionResult<TSave> {
  const coreState = sanitizeSkyIslandCoreState(existingCoreState ?? save?.skyIslandCore);
  const satState = sanitizeSatelliteIsletsState(existingSatelliteState);
  const daylightState = sanitizeCityDaylightState(existingDaylightState);
  const cloudsState = sanitizeStylizedSkyCloudsState(existingCloudsState);
  const cameraState = sanitizeCityOrbitalCameraState(existingCameraState);
  const canalState = sanitizeCentralCanalState(existingCanalState);
  const waterState = sanitizeStylizedWaterState(existingWaterState);
  const archedBridgesState = sanitizeArchedBridgesState(existingArchedBridgesState);
  const skyBridgesState = sanitizeSkyBridgeConnectorsState(existingSkyBridgesState);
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
  const hasArchedBridgesBuilt =
    archedBridgesState.isConstructed ||
    coreState.builtDistrictIds.includes(SKY_ISLAND_ARCHED_BRIDGES_DISTRICT_ID);

  if (
    skyBridgesState.isConstructed ||
    coreState.builtDistrictIds.includes(SKY_ISLAND_SKY_BRIDGES_DISTRICT_ID)
  ) {
    const synced: SkyBridgeConnectorsState = skyBridgesState.isConstructed
      ? skyBridgesState
      : { ...skyBridgesState, isConstructed: true };
    return {
      ok: false,
      reason: 'already_constructed',
      messageFa: 'پل‌های معلق جزایر اقماری پیش‌تر احداث شده‌اند و جزیره اصلی را به اطراف متصل می‌کنند.',
      save,
      coreState,
      skyBridgesState: synced,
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
      skyBridgesState,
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
      skyBridgesState,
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
      skyBridgesState,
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
      skyBridgesState,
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
      skyBridgesState,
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
      skyBridgesState,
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
      skyBridgesState,
      deducted: zeroCost,
    };
  }

  if (!hasArchedBridgesBuilt) {
    return {
      ok: false,
      reason: 'arched_bridges_required',
      messageFa: 'ابتدا باید پل‌های قوسی روی کانال (مرحله ۸) را احداث کنید.',
      save,
      coreState,
      skyBridgesState,
      deducted: zeroCost,
    };
  }

  const mainHouseLevel = resolveMainHouseLevel(save);
  if (mainHouseLevel < SKY_ISLAND_SKY_BRIDGES_MIN_MAIN_HOUSE_LEVEL) {
    return {
      ok: false,
      reason: 'level_locked',
      messageFa: `برای ساخت پل‌های معلق جزایر اقماری، خانه اصلی باید دست‌کم در سطح ${SKY_ISLAND_SKY_BRIDGES_MIN_MAIN_HOUSE_LEVEL.toLocaleString('fa-IR')} باشد.`,
      save,
      coreState,
      skyBridgesState,
      deducted: zeroCost,
    };
  }

  const availableGold = resolveGold(save);
  if (availableGold < SKY_ISLAND_SKY_BRIDGES_COST.gold) {
    return {
      ok: false,
      reason: 'insufficient_gold',
      messageFa: `طلای خزانه کافی نیست (نیاز: ${SKY_ISLAND_SKY_BRIDGES_COST.gold.toLocaleString('fa-IR')} طلا).`,
      save,
      coreState,
      skyBridgesState,
      deducted: zeroCost,
    };
  }

  const availableEnergy = resolveEnergy(save);
  if (availableEnergy < SKY_ISLAND_SKY_BRIDGES_COST.energy) {
    return {
      ok: false,
      reason: 'insufficient_energy',
      messageFa: `انرژی سیاره کافی نیست (نیاز: ${SKY_ISLAND_SKY_BRIDGES_COST.energy.toLocaleString('fa-IR')} انرژی).`,
      save,
      coreState,
      skyBridgesState,
      deducted: zeroCost,
    };
  }

  const availableManaStones = resolveManaStones(save);
  if (availableManaStones < SKY_ISLAND_SKY_BRIDGES_COST.manaStones) {
    return {
      ok: false,
      reason: 'insufficient_mana_stones',
      messageFa: `سنگ مانا کافی نیست (نیاز: ${SKY_ISLAND_SKY_BRIDGES_COST.manaStones.toLocaleString('fa-IR')} سنگ مانا).`,
      save,
      coreState,
      skyBridgesState,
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
  nextBuiltSet.add(SKY_ISLAND_SKY_BRIDGES_DISTRICT_ID);

  const nextCoreState: SkyIslandCoreState = {
    ...coreState,
    builtDistrictIds: Array.from(nextBuiltSet),
  };

  const nextSkyBridgesState: SkyBridgeConnectorsState = {
    ...skyBridgesState,
    isConstructed: true,
    cableTensionPercent: 100,
    constructedAtIso: nowIso,
  };

  const nextGold = Math.max(0, availableGold - SKY_ISLAND_SKY_BRIDGES_COST.gold);
  const nextEnergy = Math.max(0, availableEnergy - SKY_ISLAND_SKY_BRIDGES_COST.energy);
  const nextManaStones = Math.max(0, availableManaStones - SKY_ISLAND_SKY_BRIDGES_COST.manaStones);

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
    messageFa: 'پل‌های معلق نورانی و سنگی با نرده فیروزه‌ای به جزایر اقماری متصل شدند!',
    save: nextSave,
    coreState: nextCoreState,
    skyBridgesState: nextSkyBridgesState,
    deducted: SKY_ISLAND_SKY_BRIDGES_COST,
  };
}

export function setSkyBridgeConnectorsMode(
  state: SkyBridgeConnectorsState | null | undefined,
  mode: SkyBridgeConnectorsMode,
): SkyBridgeConnectorsState {
  const clean = sanitizeSkyBridgeConnectorsState(state);
  const safeMode = resolveSkyBridgeConnectorsMode(mode);
  if (clean.skyBridgesMode === safeMode) {
    return clean;
  }
  return {
    ...clean,
    skyBridgesMode: safeMode,
  };
}

export function repairSkyBridgeConnectors(
  state: SkyBridgeConnectorsState | null | undefined,
  options?: { readonly nowIso?: string },
): SkyBridgeConnectorsState {
  const clean = sanitizeSkyBridgeConnectorsState(state);
  if (!clean.isConstructed) {
    return clean;
  }
  const nowIso =
    typeof options?.nowIso === 'string' && options.nowIso.trim().length > 0
      ? options.nowIso.trim()
      : new Date().toISOString();
  return {
    ...clean,
    cableTensionPercent: 100,
    lastRetensionedAtIso: nowIso,
    totalRetensions: clean.totalRetensions + 1,
  };
}

export function advanceSkyBridgeConnectorsTick(
  state: SkyBridgeConnectorsState | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
  waterState?: StylizedWaterState | null,
  archedBridgesState?: ArchedBridgesState | null,
): SkyBridgeConnectorsState {
  const clean = sanitizeSkyBridgeConnectorsState(state);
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
  const safeArched = archedBridgesState ? sanitizeArchedBridgesState(archedBridgesState) : null;
  if (
    safeArched &&
    !safeArched.isConstructed &&
    !safeCore?.builtDistrictIds.includes(SKY_ISLAND_ARCHED_BRIDGES_DISTRICT_ID)
  ) {
    return clean;
  }

  const preset = SKY_BRIDGE_CONNECTORS_MODE_PRESETS[clean.skyBridgesMode];
  const nextTension = Math.round(
    clampFinite(clean.cableTensionPercent + preset.tensionDeltaPerTick, 0, 100, 100),
  );
  return {
    ...clean,
    cableTensionPercent: nextTension,
    ticksElapsed: clean.ticksElapsed + 1,
  };
}

export function createSkyBridgeConnectorsSnapshotBuffer(): SkyBridgeConnectorsSnapshot {
  const def = SKY_BRIDGE_CONNECTORS_MODE_PRESETS.luminous_trade_causeway;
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
    isArchedBridgesReady: false,
    isUnlockedByLevel: false,
    canConstructNow: false,
    skyBridgesMode: def.id,
    modeTitleFa: def.titleFa,
    modeShortLabelFa: def.shortLabelFa,
    cableTensionPercent: 100,
    needsRetension: false,
    isCriticalTension: false,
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
    synergyWithArchedBridges: false,
    synergyLabelFa: def.fullSynergyLabelFa,
    synergyMultiplier: 1,
    efficiencyFactor: 0,
    tensionEfficiencyFactor: 1,
    archedBridgesCouplingFactor: 1,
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
    tensionDeltaPerTick: 0,
    connectedIsletCount: SKY_BRIDGE_MAX_COUNT,
  };
}

/**
 * STRICT Zero-Allocation snapshot computation for Phase 139.
 * Mutates `out` in place with zero heap allocations.
 */
export function computeSkyBridgeConnectorsSnapshotInto(
  out: SkyBridgeConnectorsSnapshot,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
  waterState?: StylizedWaterState | null,
  archedBridgesState?: ArchedBridgesState | null,
  skyBridgesState?: SkyBridgeConnectorsState | null,
): SkyBridgeConnectorsSnapshot {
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
  let hasArchedInCoreList = false;
  let hasSkyBridgesInCoreList = false;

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
          hasArchedInCoreList = true;
        } else if (entry === SKY_ISLAND_SKY_BRIDGES_DISTRICT_ID) {
          hasSkyBridgesInCoreList = true;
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

  let isArchedBridgesReady = hasArchedInCoreList;
  let archedBridgesMode: ArchedBridgesMode = 'grand_trade_span';
  let archedMasonry = 100;
  if (archedBridgesState && typeof archedBridgesState === 'object') {
    if (archedBridgesState.isConstructed) isArchedBridgesReady = true;
    const rawArchedMode = archedBridgesState.bridgesMode;
    if (
      rawArchedMode === 'grand_trade_span' ||
      rawArchedMode === 'scholar_arch_passage' ||
      rawArchedMode === 'ceremonial_stone_haven'
    ) {
      archedBridgesMode = rawArchedMode;
    }
    archedMasonry = Math.round(
      clampFinite(archedBridgesState.masonryIntegrityPercent, 0, 100, 100),
    );
  }
  isArchedBridgesReady =
    isArchedBridgesReady &&
    isCoreReady &&
    isSatellitesReady &&
    isDaylightReady &&
    isCloudsReady &&
    isOrbitalCameraReady &&
    isCentralCanalReady &&
    isWaterShaderReady;

  let isConstructed = hasSkyBridgesInCoreList;
  let skyBridgesMode: SkyBridgeConnectorsMode = 'luminous_trade_causeway';
  let cableTension = 100;
  if (skyBridgesState && typeof skyBridgesState === 'object') {
    if (skyBridgesState.isConstructed) isConstructed = true;
    skyBridgesMode = resolveSkyBridgeConnectorsMode(skyBridgesState.skyBridgesMode);
    cableTension = Math.round(clampFinite(skyBridgesState.cableTensionPercent, 0, 100, 100));
  }

  const preset = SKY_BRIDGE_CONNECTORS_MODE_PRESETS[skyBridgesMode];
  const isPrerequisitesComplete =
    isCoreReady &&
    isSatellitesReady &&
    isDaylightReady &&
    isCloudsReady &&
    isOrbitalCameraReady &&
    isCentralCanalReady &&
    isWaterShaderReady &&
    isArchedBridgesReady;
  const isUnlockedByLevel = mainHouseLevel >= SKY_ISLAND_SKY_BRIDGES_MIN_MAIN_HOUSE_LEVEL;
  const hasResources =
    resolveGold(save) >= SKY_ISLAND_SKY_BRIDGES_COST.gold &&
    resolveEnergy(save) >= SKY_ISLAND_SKY_BRIDGES_COST.energy &&
    resolveManaStones(save) >= SKY_ISLAND_SKY_BRIDGES_COST.manaStones;

  out.isConstructed = isConstructed && isPrerequisitesComplete;
  out.isPrerequisitesComplete = isPrerequisitesComplete;
  out.isCoreReady = isCoreReady;
  out.isSatellitesReady = isSatellitesReady;
  out.isDaylightReady = isDaylightReady;
  out.isCloudsReady = isCloudsReady;
  out.isOrbitalCameraReady = isOrbitalCameraReady;
  out.isCentralCanalReady = isCentralCanalReady;
  out.isWaterShaderReady = isWaterShaderReady;
  out.isArchedBridgesReady = isArchedBridgesReady;
  out.isUnlockedByLevel = isUnlockedByLevel;
  out.canConstructNow =
    !out.isConstructed && isPrerequisitesComplete && isUnlockedByLevel && hasResources;
  out.skyBridgesMode = skyBridgesMode;
  out.modeTitleFa = preset.titleFa;
  out.modeShortLabelFa = preset.shortLabelFa;
  out.cableTensionPercent = cableTension;
  out.connectedIsletCount = SKY_BRIDGE_MAX_COUNT;

  if (!out.isConstructed) {
    out.needsRetension = false;
    out.isCriticalTension = false;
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
    out.synergyWithArchedBridges = false;
    out.synergyLabelFa = preset.fullSynergyLabelFa;
    out.synergyMultiplier = 1;
    out.efficiencyFactor = 0;
    out.tensionEfficiencyFactor = 1;
    out.archedBridgesCouplingFactor = 1;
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
    out.tensionDeltaPerTick = 0;
    return out;
  }

  const floor = SKY_ISLAND_SKY_BRIDGES_MIN_EFFICIENCY_FLOOR;
  const tensionEff = clampFinite(floor + (1 - floor) * (cableTension * 0.01), floor, 1, 1);
  const archedCoupling = clampFinite(floor + (1 - floor) * (archedMasonry * 0.01), floor, 1, 1);
  const waterCoupling = clampFinite(floor + (1 - floor) * (waterClarity * 0.01), floor, 1, 1);
  const canalCoupling = clampFinite(floor + (1 - floor) * (canalSeal * 0.01), floor, 1, 1);
  const coreCoupling = clampFinite(floor + (1 - floor) * (coreStability * 0.01), floor, 1, 1);
  const satCoupling = clampFinite(floor + (1 - floor) * (satTether * 0.01), floor, 1, 1);
  const dayCoupling = clampFinite(floor + (1 - floor) * (daylightClarity * 0.01), floor, 1, 1);
  const cloudsCoupling = clampFinite(floor + (1 - floor) * (cloudsHarmony * 0.01), floor, 1, 1);
  const camCoupling = clampFinite(floor + (1 - floor) * (cameraCalibration * 0.01), floor, 1, 1);

  // Weighted 9-layer coupling strictly clamped to [0.6, 1.0] (weights sum to 1.0; IEEE-754 drift-safe)
  const rawCombinedEff =
    tensionEff * 0.28 +
    archedCoupling * 0.09 +
    waterCoupling * 0.09 +
    canalCoupling * 0.09 +
    coreCoupling * 0.09 +
    satCoupling * 0.09 +
    dayCoupling * 0.09 +
    cloudsCoupling * 0.09 +
    camCoupling * 0.09;
  const combinedEff = clampFinite(Math.round(rawCombinedEff * 1_000_000) / 1_000_000, floor, 1, 1);

  const synergyWithCore = coreAltitude === preset.synergyAltitudeMode;
  const synergyWithSatellites = satMode === preset.synergySatelliteMode;
  const synergyWithDaylight = daylightMode === preset.synergyDaylightMode;
  const synergyWithClouds = cloudsMode === preset.synergyCloudsMode;
  const synergyWithCamera = cameraMode === preset.synergyCameraMode;
  const synergyWithCanal = canalMode === preset.synergyCanalMode;
  const synergyWithWater = waterMode === preset.synergyWaterMode;
  const synergyWithArchedBridges = archedBridgesMode === preset.synergyArchedBridgesMode;

  const matchCount =
    (synergyWithCore ? 1 : 0) +
    (synergyWithSatellites ? 1 : 0) +
    (synergyWithDaylight ? 1 : 0) +
    (synergyWithClouds ? 1 : 0) +
    (synergyWithCamera ? 1 : 0) +
    (synergyWithCanal ? 1 : 0) +
    (synergyWithWater ? 1 : 0) +
    (synergyWithArchedBridges ? 1 : 0);

  let synergyTier: SkyBridgeConnectorsSynergyTier = 'none';
  let synergyMultiplier = 1;
  let synergyLabelFa = preset.fullSynergyLabelFa;

  if (matchCount === 8) {
    synergyTier = 'nonuple';
    synergyMultiplier = SKY_ISLAND_SKY_BRIDGES_NONUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = preset.fullSynergyLabelFa;
  } else if (matchCount === 7) {
    synergyTier = 'octuple';
    synergyMultiplier = SKY_ISLAND_SKY_BRIDGES_OCTUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی هشت‌گانه پل و اقماری';
  } else if (matchCount === 6) {
    synergyTier = 'septuple';
    synergyMultiplier = SKY_ISLAND_SKY_BRIDGES_SEPTUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی هفت‌گانه کابل فیروزه‌ای';
  } else if (matchCount === 5) {
    synergyTier = 'sextuple';
    synergyMultiplier = SKY_ISLAND_SKY_BRIDGES_SEXTUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی شش‌گانه مسیر معلق';
  } else if (matchCount === 4) {
    synergyTier = 'quintuple';
    synergyMultiplier = SKY_ISLAND_SKY_BRIDGES_QUINTUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی پنج‌گانه پیوند آسمان';
  } else if (matchCount === 3) {
    synergyTier = 'quadruple';
    synergyMultiplier = SKY_ISLAND_SKY_BRIDGES_QUADRUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی چهارگانه نرده‌های نورانی';
  } else if (matchCount === 2) {
    synergyTier = 'triple';
    synergyMultiplier = SKY_ISLAND_SKY_BRIDGES_TRIPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی سه‌گانه گذرگاه اقماری';
  } else if (matchCount === 1) {
    synergyTier = 'double';
    synergyMultiplier = SKY_ISLAND_SKY_BRIDGES_DOUBLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = synergyWithArchedBridges
      ? 'هم‌افزایی دوگانه با پل‌های قوسی'
      : synergyWithWater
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

  out.needsRetension = cableTension < 100;
  out.isCriticalTension = cableTension <= SKY_ISLAND_STABILITY_WARNING_THRESHOLD;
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
  out.synergyWithArchedBridges = synergyWithArchedBridges;
  out.synergyLabelFa = synergyLabelFa;
  out.synergyMultiplier = synergyMultiplier;
  out.efficiencyFactor = combinedEff;
  out.tensionEfficiencyFactor = tensionEff;
  out.archedBridgesCouplingFactor = archedCoupling;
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
  out.tensionDeltaPerTick = preset.tensionDeltaPerTick;
  return out;
}

export function computeSkyBridgeConnectorsSnapshot(
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
  waterState?: StylizedWaterState | null,
  archedBridgesState?: ArchedBridgesState | null,
  skyBridgesState?: SkyBridgeConnectorsState | null,
): SkyBridgeConnectorsSnapshot {
  return computeSkyBridgeConnectorsSnapshotInto(
    createSkyBridgeConnectorsSnapshotBuffer(),
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
    cameraState,
    canalState,
    waterState,
    archedBridgesState,
    skyBridgesState,
  );
}

// Reusable scratch buffer for synchronous scalar bonus helpers (zero per-call alloc)
const _skyBridgesBonusScratch = createSkyBridgeConnectorsSnapshotBuffer();

function applyRatioBonusSafely(baseValue: number, ratio: number): number {
  const safeBase = safeNonNegativeFinite(baseValue, 0);
  if (safeBase === 0) return 0;
  const safeRatio = clampFinite(ratio, 0, 2, 0);
  return safeBase * (1 + safeRatio);
}

export function applySkyBridgeConnectorsEnergyBonus(
  baseEnergy: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
  waterState?: StylizedWaterState | null,
  archedBridgesState?: ArchedBridgesState | null,
  skyBridgesState?: SkyBridgeConnectorsState | null,
): number {
  const snap = computeSkyBridgeConnectorsSnapshotInto(
    _skyBridgesBonusScratch,
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
    cameraState,
    canalState,
    waterState,
    archedBridgesState,
    skyBridgesState,
  );
  return applyRatioBonusSafely(baseEnergy, snap.isConstructed ? snap.energyBonusRatio : 0);
}

export function applySkyBridgeConnectorsTradeBonus(
  baseTradeGold: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
  waterState?: StylizedWaterState | null,
  archedBridgesState?: ArchedBridgesState | null,
  skyBridgesState?: SkyBridgeConnectorsState | null,
): number {
  const snap = computeSkyBridgeConnectorsSnapshotInto(
    _skyBridgesBonusScratch,
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
    cameraState,
    canalState,
    waterState,
    archedBridgesState,
    skyBridgesState,
  );
  return applyRatioBonusSafely(baseTradeGold, snap.isConstructed ? snap.tradeBonusRatio : 0);
}

export function applySkyBridgeConnectorsWisdomBonus(
  baseWisdom: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
  waterState?: StylizedWaterState | null,
  archedBridgesState?: ArchedBridgesState | null,
  skyBridgesState?: SkyBridgeConnectorsState | null,
): number {
  const snap = computeSkyBridgeConnectorsSnapshotInto(
    _skyBridgesBonusScratch,
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
    cameraState,
    canalState,
    waterState,
    archedBridgesState,
    skyBridgesState,
  );
  return applyRatioBonusSafely(baseWisdom, snap.isConstructed ? snap.wisdomBonusRatio : 0);
}

export interface SkyBridgeConnectorsRenderGuardInput {
  readonly isCoreConstructed: boolean;
  readonly isSatellitesConstructed: boolean;
  readonly isDaylightConstructed: boolean;
  readonly isCloudsConstructed: boolean;
  readonly isOrbitalCameraConstructed: boolean;
  readonly isCentralCanalConstructed: boolean;
  readonly isWaterShaderConstructed: boolean;
  readonly isArchedBridgesConstructed: boolean;
  readonly isSkyBridgesConstructed: boolean;
  readonly mainHouseLevel?: number | null;
  readonly isHellModeActive?: boolean;
  readonly isUnderwater?: boolean;
}

/**
 * Ensures 0 extra Draw Calls before Phases 131–139 are constructed, at Lv.1, or in Hell / Underwater.
 */
export function shouldRenderSkyBridgeConnectors3D(
  input: SkyBridgeConnectorsRenderGuardInput,
): boolean {
  if (
    !input ||
    !input.isCoreConstructed ||
    !input.isSatellitesConstructed ||
    !input.isDaylightConstructed ||
    !input.isCloudsConstructed ||
    !input.isOrbitalCameraConstructed ||
    !input.isCentralCanalConstructed ||
    !input.isWaterShaderConstructed ||
    !input.isArchedBridgesConstructed ||
    !input.isSkyBridgesConstructed
  ) {
    return false;
  }
  if (input.isHellModeActive || input.isUnderwater) return false;
  const safeLevel = clampFinite(input.mainHouseLevel, 1, 999, 1);
  return safeLevel >= SKY_ISLAND_SKY_BRIDGES_MIN_MAIN_HOUSE_LEVEL;
}
