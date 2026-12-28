/**
 * @file waterFeatureParticles.ts
 * @description Pure, deterministic, Zero-Allocation engine for Roadmap 4
 * «شهر جزیره شناور / Sky Island Civilization» — Phase 10/50 (Global Phase 140/200, 70.0% — Wave 2 Finale).
 *
 * Aligns 100% with `docs/roadmaps/04-floating-city.md` (Wave 2, Phase 10: `waterFeatureParticles.ts`):
 * «فواره‌ها و آبشارهای تزئینی» — فواره‌های میدان مرکزی و جریان آب ریزش‌دار با سیستم ذرات سبک و استخر حافظه ثابت.
 *
 * Architectural Guarantees:
 * - Zero side effects on import; zero mandatory window/document/WebGL dependencies.
 * - Isolated under `src/utils/skyIsland/` (lazy `feature-sky-island` chunk; 0 impact on `index-*.js`).
 * - Strict `schemaVersion: 2` preservation and `saveId`-scoped storage isolation.
 * - Backward-compatible with Phases 131–139 saves without water feature particles state (hydrates cleanly as unbuilt).
 * - Requires all 9 previous phases (`aether_citadel_core` through `sky_bridge_connectors`) + Lv.4 main house.
 * - Decuple Wave-2 finale synergy coupling across all 10 active layers:
 *   1 match = ×1.07 (`double`), 2 matches = ×1.14 (`triple`),
 *   3 matches = ×1.22 (`quadruple`), 4 matches = ×1.31 (`quintuple`),
 *   5 matches = ×1.40 (`sextuple`), 6 matches = ×1.50 (`septuple`),
 *   7 matches = ×1.60 (`octuple`), 8 matches = ×1.72 (`nonuple`),
 *   9 matches = ×1.88 (`decuple`).
 * - Anti soft-lock guarantee: efficiency factor never drops below `0.6` when constructed
 *   (rounded cleanly to avoid IEEE-754 floating-point drift).
 * - Fixed-memory pre-allocated particle pool (`fillWaterFeatureParticlesInto`) with strict
 *   Zero-Allocation per frame and full `reducedMotion` freeze support.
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
import {
  SKY_ISLAND_SKY_BRIDGES_DISTRICT_ID,
  sanitizeSkyBridgeConnectorsState,
  type SkyBridgeConnectorsMode,
  type SkyBridgeConnectorsState,
} from './skyBridgeConnectors';

export const SKY_ISLAND_WATER_PARTICLES_DISTRICT_ID = 'water_feature_particles' as const;
export const SKY_ISLAND_WATER_PARTICLES_STORAGE_PREFIX =
  'takvin_sky_island_water_particles_v1_' as const;
export const SKY_ISLAND_WATER_PARTICLES_MIN_MAIN_HOUSE_LEVEL = SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL;
export const SKY_ISLAND_WATER_PARTICLES_MIN_EFFICIENCY_FLOOR = SKY_ISLAND_MIN_EFFICIENCY_FLOOR;

export const SKY_ISLAND_WATER_PARTICLES_DOUBLE_SYNERGY_MULTIPLIER = 1.07 as const;
export const SKY_ISLAND_WATER_PARTICLES_TRIPLE_SYNERGY_MULTIPLIER = 1.14 as const;
export const SKY_ISLAND_WATER_PARTICLES_QUADRUPLE_SYNERGY_MULTIPLIER = 1.22 as const;
export const SKY_ISLAND_WATER_PARTICLES_QUINTUPLE_SYNERGY_MULTIPLIER = 1.31 as const;
export const SKY_ISLAND_WATER_PARTICLES_SEXTUPLE_SYNERGY_MULTIPLIER = 1.4 as const;
export const SKY_ISLAND_WATER_PARTICLES_SEPTUPLE_SYNERGY_MULTIPLIER = 1.5 as const;
export const SKY_ISLAND_WATER_PARTICLES_OCTUPLE_SYNERGY_MULTIPLIER = 1.6 as const;
export const SKY_ISLAND_WATER_PARTICLES_NONUPLE_SYNERGY_MULTIPLIER = 1.72 as const;
export const SKY_ISLAND_WATER_PARTICLES_DECUPLE_SYNERGY_MULTIPLIER = 1.88 as const;

export const WATER_FEATURE_FOUNTAIN_JET_COUNT = 4 as const;
export const WATER_FEATURE_WATERFALL_STREAM_COUNT = 4 as const;
export const WATER_FEATURE_RIM_RADIUS_METERS = 16.35 as const;
export const WATER_FEATURE_RIM_START_Y_METERS = 1.85 as const;
export const WATER_FEATURE_WATERFALL_DROP_METERS = 15.5 as const;

export type WaterFeatureParticlesMode =
  | 'central_plaza_fountains'
  | 'cascade_aether_falls'
  | 'mist_garden_veil';

export type WaterFeatureParticlesSynergyTier =
  | 'none'
  | 'double'
  | 'triple'
  | 'quadruple'
  | 'quintuple'
  | 'sextuple'
  | 'septuple'
  | 'octuple'
  | 'nonuple'
  | 'decuple';

export const SKY_ISLAND_WATER_PARTICLES_COST: Readonly<SkyIslandResourceCost> = Object.freeze({
  gold: 500,
  energy: 300,
  manaStones: 5,
});

export interface WaterFeatureParticlesModePreset {
  readonly id: WaterFeatureParticlesMode;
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
  readonly synergySkyBridgesMode: SkyBridgeConnectorsMode;
  readonly fullSynergyLabelFa: string;
  readonly energyBonusRatio: number;
  readonly tradeBonusRatio: number;
  readonly wisdomBonusRatio: number;
  readonly resilienceBonusRatio: number;
  /** Signed nozzle & cascade clarity delta per tick (negative = sediment wear, positive = self-clearing). */
  readonly nozzleDeltaPerTick: number;
  readonly particleHex: string;
  readonly mistHex: string;
  readonly fountainArcHeight: number;
  readonly waterfallDropSpeed: number;
  readonly particleSize: number;
  readonly mistSpread: number;
}

export const WATER_FEATURE_PARTICLES_MODE_PRESETS: Readonly<
  Record<WaterFeatureParticlesMode, WaterFeatureParticlesModePreset>
> = Object.freeze({
  central_plaza_fountains: Object.freeze({
    id: 'central_plaza_fountains',
    titleFa: 'فواره‌های میدان مرکزی (متعادل)',
    shortLabelFa: 'فواره مرکزی',
    descriptionFa:
      'قوس‌های متوازن فواره‌های چهارگانه میدان مرکزی و آبشارهای لبه جزیره با رونق تجارت و فرسایش ملایم نازل‌ها.',
    synergyAltitudeMode: 'cloud_trade_lane',
    synergySatelliteMode: 'anchor_quarry_drift',
    synergyDaylightMode: 'golden_meridian',
    synergyCloudsMode: 'cirrus_trade_veil',
    synergyCameraMode: 'panoramic_trade_orbit',
    synergyCanalMode: 'azure_ring_circulation',
    synergyWaterMode: 'turquoise_foam_flow',
    synergyArchedBridgesMode: 'grand_trade_span',
    synergySkyBridgesMode: 'luminous_trade_causeway',
    fullSynergyLabelFa: 'هم‌افزایی ده‌گانه موج دوم (فواره‌های مرکزی)',
    energyBonusRatio: 0.14,
    tradeBonusRatio: 0.28,
    wisdomBonusRatio: 0.16,
    resilienceBonusRatio: 0.14,
    nozzleDeltaPerTick: -2,
    particleHex: '#67e8f9',
    mistHex: '#e0f2fe',
    fountainArcHeight: 4.8,
    waterfallDropSpeed: 6.2,
    particleSize: 0.62,
    mistSpread: 1.0,
  }),
  cascade_aether_falls: Object.freeze({
    id: 'cascade_aether_falls',
    titleFa: 'آبشارهای اوج اتر و ریزش پرفشار',
    shortLabelFa: 'آبشار اتر',
    descriptionFa:
      'پرتاب بلند فواره‌ها و ریزش پرشتاب آبشارهای پیرامونی برای برداشت اوج انرژی و خرد با رسوب‌گیری سریع‌تر نازل‌ها.',
    synergyAltitudeMode: 'high_aether_harvest',
    synergySatelliteMode: 'solar_relay_array',
    synergyDaylightMode: 'radiant_zenith',
    synergyCloudsMode: 'prism_mist_canopy',
    synergyCameraMode: 'survey_zenith_focus',
    synergyCanalMode: 'deep_basin_turbine',
    synergyWaterMode: 'deep_cobalt_tide',
    synergyArchedBridgesMode: 'scholar_arch_passage',
    synergySkyBridgesMode: 'aether_conduit_span',
    fullSynergyLabelFa: 'هم‌افزایی ده‌گانه موج دوم (آبشارهای اتر)',
    energyBonusRatio: 0.36,
    tradeBonusRatio: 0.08,
    wisdomBonusRatio: 0.26,
    resilienceBonusRatio: 0,
    nozzleDeltaPerTick: -5,
    particleHex: '#38bdf8',
    mistHex: '#bae6fd',
    fountainArcHeight: 6.4,
    waterfallDropSpeed: 8.8,
    particleSize: 0.72,
    mistSpread: 1.35,
  }),
  mist_garden_veil: Object.freeze({
    id: 'mist_garden_veil',
    titleFa: 'مه‌پاشی آرام و حوضچه‌های شبنم',
    shortLabelFa: 'مه‌پاش شبنم',
    descriptionFa:
      'کاهش فشار ریزش و پاک‌سازی پیوسته نازل‌ها همراه با غبار لطیف و افزایش چشمگیر آرامش و حکمت شهروندان.',
    synergyAltitudeMode: 'low_canopy_shelter',
    synergySatelliteMode: 'statue_sanctuary_ring',
    synergyDaylightMode: 'amber_dawn_calm',
    synergyCloudsMode: 'velvet_horizon_calm',
    synergyCameraMode: 'serene_glide_overview',
    synergyCanalMode: 'tranquil_mirror_moat',
    synergyWaterMode: 'crystal_shore_calm',
    synergyArchedBridgesMode: 'ceremonial_stone_haven',
    synergySkyBridgesMode: 'turquoise_pilgrim_walkway',
    fullSynergyLabelFa: 'هم‌افزایی ده‌گانه موج دوم (مه‌پاش شبنم)',
    energyBonusRatio: 0,
    tradeBonusRatio: 0.1,
    wisdomBonusRatio: 0.22,
    resilienceBonusRatio: 0.34,
    nozzleDeltaPerTick: 4,
    particleHex: '#5eead4',
    mistHex: '#f0fdfa',
    fountainArcHeight: 3.2,
    waterfallDropSpeed: 4.1,
    particleSize: 0.56,
    mistSpread: 1.25,
  }),
});

export const WATER_FEATURE_PARTICLES_MODE_ORDER: readonly WaterFeatureParticlesMode[] =
  Object.freeze(['central_plaza_fountains', 'cascade_aether_falls', 'mist_garden_veil']);

export function getWaterFeatureParticleCountForQuality(
  graphicsQuality?: string | null,
  thermalPresetId?: string | null,
): number {
  if (thermalPresetId === 'ultra_cool') return 48;
  if (graphicsQuality === 'low') return 64;
  if (graphicsQuality === 'medium') return 128;
  return 192;
}

export interface WaterFeatureVisualParamsOut {
  particleSize: number;
  opacity: number;
  fountainArcHeight: number;
  waterfallDropSpeed: number;
  mistSpread: number;
  particleHex: string;
  mistHex: string;
  nozzleFactor: number;
  nightFactor: number;
}

export function createWaterFeatureVisualParamsBuffer(): WaterFeatureVisualParamsOut {
  const def = WATER_FEATURE_PARTICLES_MODE_PRESETS.central_plaza_fountains;
  return {
    particleSize: def.particleSize,
    opacity: 0.82,
    fountainArcHeight: def.fountainArcHeight,
    waterfallDropSpeed: def.waterfallDropSpeed,
    mistSpread: def.mistSpread,
    particleHex: def.particleHex,
    mistHex: def.mistHex,
    nozzleFactor: 1,
    nightFactor: 0,
  };
}

/**
 * STRICT Zero-Allocation visual parameter computation for Phase 140 particle material.
 */
export function computeWaterFeatureVisualParamsInto(
  out: WaterFeatureVisualParamsOut,
  mode: WaterFeatureParticlesMode | null | undefined,
  nozzleClarityPercent: number,
  nightIntensity: number,
  elapsedTimeSeconds: number,
  reducedMotion = false,
): WaterFeatureVisualParamsOut {
  const preset = WATER_FEATURE_PARTICLES_MODE_PRESETS[resolveWaterFeatureParticlesMode(mode)];
  const safeNozzle = clampFinite(nozzleClarityPercent, 0, 100, 100) * 0.01;
  const safeNight = clampFinite(nightIntensity, 0, 1, 0);
  const t =
    !reducedMotion && Number.isFinite(elapsedTimeSeconds) && elapsedTimeSeconds >= 0
      ? elapsedTimeSeconds
      : 0;
  const shimmer = reducedMotion ? 0 : Math.sin(t * 2.1) * 0.05;
  const effScale = 0.62 + 0.38 * safeNozzle;

  out.nozzleFactor = safeNozzle;
  out.nightFactor = safeNight;
  out.particleHex = preset.particleHex;
  out.mistHex = preset.mistHex;
  out.fountainArcHeight = preset.fountainArcHeight * effScale;
  out.waterfallDropSpeed = preset.waterfallDropSpeed * (0.72 + 0.28 * safeNozzle);
  out.mistSpread = preset.mistSpread;
  out.particleSize = clampFinite(preset.particleSize * (0.85 + 0.25 * safeNozzle), 0.32, 1.1, 0.62);
  out.opacity = clampFinite((0.68 + safeNight * 0.16 + shimmer) * effScale, 0.32, 0.94, 0.8);
  return out;
}

// Pre-computed hex RGB unpack helper (zero allocation)
function hexToRgbScalar(hex: string, outR: 0 | 1 | 2): number {
  const clean = hex.charCodeAt(0) === 35 ? hex.slice(1) : hex;
  if (clean.length !== 6) return 1;
  const shift = outR === 0 ? 16 : outR === 1 ? 8 : 0;
  const parsed = parseInt(clean, 16);
  if (!Number.isFinite(parsed)) return 1;
  return ((parsed >> shift) & 0xff) / 255;
}

/**
 * STRICT Zero-Allocation fixed-memory particle pool updater for `<points>`.
 * Mutates pre-allocated `positions` and `colors` Float32Arrays in place.
 *
 * Layout:
 * - First 40% of particles: 4 arching central plaza fountain jets pouring into the turquoise canal.
 * - Remaining 60%: 4 decorative rim waterfalls cascading off the island edge with bottom mist flare.
 */
export function fillWaterFeatureParticlesInto(
  positions: Float32Array,
  colors: Float32Array | null,
  particleCount: number,
  mode: WaterFeatureParticlesMode | null | undefined,
  nozzleClarityPercent: number,
  elapsedTimeSeconds: number,
  reducedMotion = false,
): number {
  const maxByPos = Math.floor(positions.length / 3);
  const maxByCol = colors ? Math.floor(colors.length / 3) : maxByPos;
  const safeCount = Math.max(
    0,
    Math.min(
      maxByPos,
      maxByCol,
      Number.isFinite(particleCount) ? Math.floor(particleCount) : 0,
    ),
  );
  if (safeCount === 0) return 0;

  const preset = WATER_FEATURE_PARTICLES_MODE_PRESETS[resolveWaterFeatureParticlesMode(mode)];
  const safeNozzle = clampFinite(nozzleClarityPercent, 0, 100, 100) * 0.01;
  const t =
    !reducedMotion && Number.isFinite(elapsedTimeSeconds) && elapsedTimeSeconds >= 0
      ? elapsedTimeSeconds
      : 0;
  const effScale = 0.62 + 0.38 * safeNozzle;
  const arcH = preset.fountainArcHeight * effScale;
  const fallSpeedNorm = (preset.waterfallDropSpeed / WATER_FEATURE_WATERFALL_DROP_METERS) * (0.72 + 0.28 * safeNozzle);

  const pR = hexToRgbScalar(preset.particleHex, 0);
  const pG = hexToRgbScalar(preset.particleHex, 1);
  const pB = hexToRgbScalar(preset.particleHex, 2);
  const mR = hexToRgbScalar(preset.mistHex, 0);
  const mG = hexToRgbScalar(preset.mistHex, 1);
  const mB = hexToRgbScalar(preset.mistHex, 2);

  const fountainCount = Math.floor(safeCount * 0.4);
  const fallCount = safeCount - fountainCount;

  // 1. Central plaza arching fountain jets (4 streams positioned between the cardinal sluice pillars)
  for (let i = 0; i < fountainCount; i += 1) {
    const streamIdx = i % WATER_FEATURE_FOUNTAIN_JET_COUNT;
    const baseAngle = (streamIdx / WATER_FEATURE_FOUNTAIN_JET_COUNT) * Math.PI * 2 + Math.PI / 4;
    const seed = (i * 0.61803398875) % 1;
    const phase = (seed + t * (0.58 + 0.14 * safeNozzle)) % 1;
    const radial = 4.9 + phase * 3.25;
    const lateralJitter = ((i % 7) - 3) * 0.08 * preset.mistSpread;
    const cosA = Math.cos(baseAngle);
    const sinA = Math.sin(baseAngle);

    const idx = i * 3;
    positions[idx] = cosA * radial - sinA * lateralJitter;
    positions[idx + 1] = 3.05 + 4 * arcH * phase * (1 - phase) - phase * 0.95;
    positions[idx + 2] = sinA * radial + cosA * lateralJitter;

    if (colors) {
      const mistMix = phase * phase;
      colors[idx] = pR + (mR - pR) * mistMix;
      colors[idx + 1] = pG + (mG - pG) * mistMix;
      colors[idx + 2] = pB + (mB - pB) * mistMix;
    }
  }

  // 2. Four decorative rim waterfalls cascading off the rocky edge with mist spray at the bottom
  for (let j = 0; j < fallCount; j += 1) {
    const fallIdx = j % WATER_FEATURE_WATERFALL_STREAM_COUNT;
    const baseAngle = (fallIdx / WATER_FEATURE_WATERFALL_STREAM_COUNT) * Math.PI * 2;
    const seed = ((j + 13) * 0.38196601125) % 1;
    const phase = (seed + t * fallSpeedNorm) % 1;
    const cosA = Math.cos(baseAngle);
    const sinA = Math.sin(baseAngle);
    const spreadBase = (((j * 3) % 11) - 5) * 0.14 * preset.mistSpread;
    const flare = 1 + phase * phase * 0.85;
    const lateral = spreadBase * flare;
    const outward = WATER_FEATURE_RIM_RADIUS_METERS + phase * 1.15 * preset.mistSpread;

    const idx = (fountainCount + j) * 3;
    positions[idx] = cosA * outward - sinA * lateral;
    positions[idx + 1] =
      WATER_FEATURE_RIM_START_Y_METERS - phase * phase * WATER_FEATURE_WATERFALL_DROP_METERS;
    positions[idx + 2] = sinA * outward + cosA * lateral;

    if (colors) {
      const mistMix = phase;
      colors[idx] = pR + (mR - pR) * mistMix;
      colors[idx + 1] = pG + (mG - pG) * mistMix;
      colors[idx + 2] = pB + (mB - pB) * mistMix;
    }
  }

  return safeCount;
}

export interface WaterFeatureParticlesState {
  isConstructed: boolean;
  particlesMode: WaterFeatureParticlesMode;
  /** Nozzle, basin & cascade clarity integrity from 0 to 100 (default 100). */
  nozzleClarityPercent: number;
  constructedAtIso: string | null;
  lastServicedAtIso: string | null;
  totalServices: number;
  ticksElapsed: number;
}

export interface WaterFeatureParticlesSnapshot {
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
  isSkyBridgesReady: boolean;
  isUnlockedByLevel: boolean;
  canConstructNow: boolean;
  particlesMode: WaterFeatureParticlesMode;
  modeTitleFa: string;
  modeShortLabelFa: string;
  nozzleClarityPercent: number;
  needsService: boolean;
  isCriticalNozzle: boolean;
  synergyTier: WaterFeatureParticlesSynergyTier;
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
  synergyWithSkyBridges: boolean;
  synergyLabelFa: string;
  synergyMultiplier: number;
  /** Always 0 before construction; guaranteed >= 0.6 when constructed (anti soft-lock). */
  efficiencyFactor: number;
  nozzleEfficiencyFactor: number;
  skyBridgesCouplingFactor: number;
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
  nozzleDeltaPerTick: number;
  fountainJetCount: number;
  waterfallStreamCount: number;
}

export interface WaterFeatureParticlesConstructionResult<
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
    | 'sky_bridges_required'
    | 'level_locked'
    | 'insufficient_gold'
    | 'insufficient_energy'
    | 'insufficient_mana_stones';
  readonly messageFa: string;
  readonly save: TSave;
  readonly coreState: SkyIslandCoreState;
  readonly waterParticlesState: WaterFeatureParticlesState;
  readonly deducted: Readonly<SkyIslandResourceCost>;
}

const VALID_WATER_PARTICLES_MODES: ReadonlySet<WaterFeatureParticlesMode> = new Set(
  WATER_FEATURE_PARTICLES_MODE_ORDER,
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

function resolveWaterFeatureParticlesMode(raw: unknown): WaterFeatureParticlesMode {
  if (typeof raw === 'string' && VALID_WATER_PARTICLES_MODES.has(raw as WaterFeatureParticlesMode)) {
    return raw as WaterFeatureParticlesMode;
  }
  return 'central_plaza_fountains';
}

export function getWaterFeatureParticlesStorageKey(saveId: string | null | undefined): string {
  return `${SKY_ISLAND_WATER_PARTICLES_STORAGE_PREFIX}${sanitizeSaveId(saveId)}`;
}

export function createDefaultWaterFeatureParticlesState(): WaterFeatureParticlesState {
  return {
    isConstructed: false,
    particlesMode: 'central_plaza_fountains',
    nozzleClarityPercent: 100,
    constructedAtIso: null,
    lastServicedAtIso: null,
    totalServices: 0,
    ticksElapsed: 0,
  };
}

export function sanitizeWaterFeatureParticlesState(raw: unknown): WaterFeatureParticlesState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultWaterFeatureParticlesState();
  }
  const src = raw as Partial<WaterFeatureParticlesState>;
  return {
    isConstructed: Boolean(src.isConstructed),
    particlesMode: resolveWaterFeatureParticlesMode(src.particlesMode),
    nozzleClarityPercent: Math.round(clampFinite(src.nozzleClarityPercent, 0, 100, 100)),
    constructedAtIso:
      typeof src.constructedAtIso === 'string' && src.constructedAtIso.trim().length > 0
        ? src.constructedAtIso.trim().slice(0, 64)
        : null,
    lastServicedAtIso:
      typeof src.lastServicedAtIso === 'string' && src.lastServicedAtIso.trim().length > 0
        ? src.lastServicedAtIso.trim().slice(0, 64)
        : null,
    totalServices: safeNonNegativeInt(src.totalServices, 0),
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

export function loadWaterFeatureParticlesState(
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
): WaterFeatureParticlesState {
  const storage = getSafeStorage(storageOverride);
  if (!storage) {
    return createDefaultWaterFeatureParticlesState();
  }
  try {
    const raw = storage.getItem(getWaterFeatureParticlesStorageKey(saveId));
    if (!raw) {
      return createDefaultWaterFeatureParticlesState();
    }
    return sanitizeWaterFeatureParticlesState(JSON.parse(raw));
  } catch {
    return createDefaultWaterFeatureParticlesState();
  }
}

export function saveWaterFeatureParticlesState(
  state: WaterFeatureParticlesState,
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
  options?: { readonly emitEvent?: boolean },
): WaterFeatureParticlesState {
  const clean = sanitizeWaterFeatureParticlesState(state);
  const storage = getSafeStorage(storageOverride);
  if (storage) {
    try {
      storage.setItem(getWaterFeatureParticlesStorageKey(saveId), JSON.stringify(clean));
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
            districtId: SKY_ISLAND_WATER_PARTICLES_DISTRICT_ID,
          },
        }),
      );
    } catch {
      // Ignore event dispatch failures in non-DOM runtimes
    }
  }
  return clean;
}

export function clearWaterFeatureParticlesState(
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
): void {
  const storage = getSafeStorage(storageOverride);
  if (!storage) return;
  try {
    storage.removeItem(getWaterFeatureParticlesStorageKey(saveId));
  } catch {
    // Ignore storage removal errors
  }
}

/**
 * Atomic construction of «فواره‌ها و آبشارهای تزئینی» (`water_feature_particles`).
 * - Requires all 9 previous phases (131–139) + Lv.4 main house.
 * - Preserves `schemaVersion: 2` and all unrelated save fields.
 * - Rejects duplicate builds, prerequisite/level locks, or insufficient resources with ZERO partial mutation.
 */
export function constructWaterFeatureParticles<TSave extends SkyIslandSaveLike>(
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
  existingWaterParticlesState?: WaterFeatureParticlesState | null,
  options?: { readonly nowIso?: string },
): WaterFeatureParticlesConstructionResult<TSave> {
  const coreState = sanitizeSkyIslandCoreState(existingCoreState ?? save?.skyIslandCore);
  const satState = sanitizeSatelliteIsletsState(existingSatelliteState);
  const daylightState = sanitizeCityDaylightState(existingDaylightState);
  const cloudsState = sanitizeStylizedSkyCloudsState(existingCloudsState);
  const cameraState = sanitizeCityOrbitalCameraState(existingCameraState);
  const canalState = sanitizeCentralCanalState(existingCanalState);
  const waterState = sanitizeStylizedWaterState(existingWaterState);
  const archedBridgesState = sanitizeArchedBridgesState(existingArchedBridgesState);
  const skyBridgesState = sanitizeSkyBridgeConnectorsState(existingSkyBridgesState);
  const waterParticlesState = sanitizeWaterFeatureParticlesState(existingWaterParticlesState);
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
  const hasSkyBridgesBuilt =
    skyBridgesState.isConstructed ||
    coreState.builtDistrictIds.includes(SKY_ISLAND_SKY_BRIDGES_DISTRICT_ID);

  if (
    waterParticlesState.isConstructed ||
    coreState.builtDistrictIds.includes(SKY_ISLAND_WATER_PARTICLES_DISTRICT_ID)
  ) {
    const synced: WaterFeatureParticlesState = waterParticlesState.isConstructed
      ? waterParticlesState
      : { ...waterParticlesState, isConstructed: true };
    return {
      ok: false,
      reason: 'already_constructed',
      messageFa: 'فواره‌ها و آبشارهای تزئینی پیش‌تر احداث شده‌اند و موج دوم تکمیل شده است.',
      save,
      coreState,
      waterParticlesState: synced,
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
      waterParticlesState,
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
      waterParticlesState,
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
      waterParticlesState,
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
      waterParticlesState,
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
      waterParticlesState,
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
      waterParticlesState,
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
      waterParticlesState,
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
      waterParticlesState,
      deducted: zeroCost,
    };
  }

  if (!hasSkyBridgesBuilt) {
    return {
      ok: false,
      reason: 'sky_bridges_required',
      messageFa: 'ابتدا باید پل‌های معلق جزایر اقماری (مرحله ۹) را احداث کنید.',
      save,
      coreState,
      waterParticlesState,
      deducted: zeroCost,
    };
  }

  const mainHouseLevel = resolveMainHouseLevel(save);
  if (mainHouseLevel < SKY_ISLAND_WATER_PARTICLES_MIN_MAIN_HOUSE_LEVEL) {
    return {
      ok: false,
      reason: 'level_locked',
      messageFa: `برای ساخت فواره‌ها و آبشارهای تزئینی، خانه اصلی باید دست‌کم در سطح ${SKY_ISLAND_WATER_PARTICLES_MIN_MAIN_HOUSE_LEVEL.toLocaleString('fa-IR')} باشد.`,
      save,
      coreState,
      waterParticlesState,
      deducted: zeroCost,
    };
  }

  const availableGold = resolveGold(save);
  if (availableGold < SKY_ISLAND_WATER_PARTICLES_COST.gold) {
    return {
      ok: false,
      reason: 'insufficient_gold',
      messageFa: `طلای خزانه کافی نیست (نیاز: ${SKY_ISLAND_WATER_PARTICLES_COST.gold.toLocaleString('fa-IR')} طلا).`,
      save,
      coreState,
      waterParticlesState,
      deducted: zeroCost,
    };
  }

  const availableEnergy = resolveEnergy(save);
  if (availableEnergy < SKY_ISLAND_WATER_PARTICLES_COST.energy) {
    return {
      ok: false,
      reason: 'insufficient_energy',
      messageFa: `انرژی سیاره کافی نیست (نیاز: ${SKY_ISLAND_WATER_PARTICLES_COST.energy.toLocaleString('fa-IR')} انرژی).`,
      save,
      coreState,
      waterParticlesState,
      deducted: zeroCost,
    };
  }

  const availableManaStones = resolveManaStones(save);
  if (availableManaStones < SKY_ISLAND_WATER_PARTICLES_COST.manaStones) {
    return {
      ok: false,
      reason: 'insufficient_mana_stones',
      messageFa: `سنگ مانا کافی نیست (نیاز: ${SKY_ISLAND_WATER_PARTICLES_COST.manaStones.toLocaleString('fa-IR')} سنگ مانا).`,
      save,
      coreState,
      waterParticlesState,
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
  nextBuiltSet.add(SKY_ISLAND_WATER_PARTICLES_DISTRICT_ID);

  const nextCoreState: SkyIslandCoreState = {
    ...coreState,
    builtDistrictIds: Array.from(nextBuiltSet),
  };

  const nextWaterParticlesState: WaterFeatureParticlesState = {
    ...waterParticlesState,
    isConstructed: true,
    nozzleClarityPercent: 100,
    constructedAtIso: nowIso,
  };

  const nextGold = Math.max(0, availableGold - SKY_ISLAND_WATER_PARTICLES_COST.gold);
  const nextEnergy = Math.max(0, availableEnergy - SKY_ISLAND_WATER_PARTICLES_COST.energy);
  const nextManaStones = Math.max(0, availableManaStones - SKY_ISLAND_WATER_PARTICLES_COST.manaStones);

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
    messageFa: 'فواره‌ها و آبشارهای تزئینی فعال شدند و موج دوم جزیره شناور به پایان رسید!',
    save: nextSave,
    coreState: nextCoreState,
    waterParticlesState: nextWaterParticlesState,
    deducted: SKY_ISLAND_WATER_PARTICLES_COST,
  };
}

export function setWaterFeatureParticlesMode(
  state: WaterFeatureParticlesState | null | undefined,
  mode: WaterFeatureParticlesMode,
): WaterFeatureParticlesState {
  const clean = sanitizeWaterFeatureParticlesState(state);
  const safeMode = resolveWaterFeatureParticlesMode(mode);
  if (clean.particlesMode === safeMode) {
    return clean;
  }
  return {
    ...clean,
    particlesMode: safeMode,
  };
}

export function serviceWaterFeatureNozzles(
  state: WaterFeatureParticlesState | null | undefined,
  options?: { readonly nowIso?: string },
): WaterFeatureParticlesState {
  const clean = sanitizeWaterFeatureParticlesState(state);
  if (!clean.isConstructed) {
    return clean;
  }
  const nowIso =
    typeof options?.nowIso === 'string' && options.nowIso.trim().length > 0
      ? options.nowIso.trim()
      : new Date().toISOString();
  return {
    ...clean,
    nozzleClarityPercent: 100,
    lastServicedAtIso: nowIso,
    totalServices: clean.totalServices + 1,
  };
}

export function advanceWaterFeatureParticlesTick(
  state: WaterFeatureParticlesState | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
  waterState?: StylizedWaterState | null,
  archedBridgesState?: ArchedBridgesState | null,
  skyBridgesState?: SkyBridgeConnectorsState | null,
): WaterFeatureParticlesState {
  const clean = sanitizeWaterFeatureParticlesState(state);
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
  const safeSky = skyBridgesState ? sanitizeSkyBridgeConnectorsState(skyBridgesState) : null;
  if (
    safeSky &&
    !safeSky.isConstructed &&
    !safeCore?.builtDistrictIds.includes(SKY_ISLAND_SKY_BRIDGES_DISTRICT_ID)
  ) {
    return clean;
  }

  const preset = WATER_FEATURE_PARTICLES_MODE_PRESETS[clean.particlesMode];
  const nextClarity = Math.round(
    clampFinite(clean.nozzleClarityPercent + preset.nozzleDeltaPerTick, 0, 100, 100),
  );
  return {
    ...clean,
    nozzleClarityPercent: nextClarity,
    ticksElapsed: clean.ticksElapsed + 1,
  };
}

export function createWaterFeatureParticlesSnapshotBuffer(): WaterFeatureParticlesSnapshot {
  const def = WATER_FEATURE_PARTICLES_MODE_PRESETS.central_plaza_fountains;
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
    isSkyBridgesReady: false,
    isUnlockedByLevel: false,
    canConstructNow: false,
    particlesMode: def.id,
    modeTitleFa: def.titleFa,
    modeShortLabelFa: def.shortLabelFa,
    nozzleClarityPercent: 100,
    needsService: false,
    isCriticalNozzle: false,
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
    synergyWithSkyBridges: false,
    synergyLabelFa: def.fullSynergyLabelFa,
    synergyMultiplier: 1,
    efficiencyFactor: 0,
    nozzleEfficiencyFactor: 1,
    skyBridgesCouplingFactor: 1,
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
    nozzleDeltaPerTick: 0,
    fountainJetCount: WATER_FEATURE_FOUNTAIN_JET_COUNT,
    waterfallStreamCount: WATER_FEATURE_WATERFALL_STREAM_COUNT,
  };
}

/**
 * STRICT Zero-Allocation snapshot computation for Phase 140.
 * Mutates `out` in place with zero heap allocations.
 */
export function computeWaterFeatureParticlesSnapshotInto(
  out: WaterFeatureParticlesSnapshot,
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
  waterParticlesState?: WaterFeatureParticlesState | null,
): WaterFeatureParticlesSnapshot {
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
  let hasParticlesInCoreList = false;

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
        } else if (entry === SKY_ISLAND_WATER_PARTICLES_DISTRICT_ID) {
          hasParticlesInCoreList = true;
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

  let isSkyBridgesReady = hasSkyBridgesInCoreList;
  let skyBridgesMode: SkyBridgeConnectorsMode = 'luminous_trade_causeway';
  let skyBridgeTension = 100;
  if (skyBridgesState && typeof skyBridgesState === 'object') {
    if (skyBridgesState.isConstructed) isSkyBridgesReady = true;
    const rawSkyMode = skyBridgesState.skyBridgesMode;
    if (
      rawSkyMode === 'luminous_trade_causeway' ||
      rawSkyMode === 'aether_conduit_span' ||
      rawSkyMode === 'turquoise_pilgrim_walkway'
    ) {
      skyBridgesMode = rawSkyMode;
    }
    skyBridgeTension = Math.round(
      clampFinite(skyBridgesState.cableTensionPercent, 0, 100, 100),
    );
  }
  isSkyBridgesReady =
    isSkyBridgesReady &&
    isCoreReady &&
    isSatellitesReady &&
    isDaylightReady &&
    isCloudsReady &&
    isOrbitalCameraReady &&
    isCentralCanalReady &&
    isWaterShaderReady &&
    isArchedBridgesReady;

  let isConstructed = hasParticlesInCoreList;
  let particlesMode: WaterFeatureParticlesMode = 'central_plaza_fountains';
  let nozzleClarity = 100;
  if (waterParticlesState && typeof waterParticlesState === 'object') {
    if (waterParticlesState.isConstructed) isConstructed = true;
    particlesMode = resolveWaterFeatureParticlesMode(waterParticlesState.particlesMode);
    nozzleClarity = Math.round(
      clampFinite(waterParticlesState.nozzleClarityPercent, 0, 100, 100),
    );
  }

  const preset = WATER_FEATURE_PARTICLES_MODE_PRESETS[particlesMode];
  const isPrerequisitesComplete =
    isCoreReady &&
    isSatellitesReady &&
    isDaylightReady &&
    isCloudsReady &&
    isOrbitalCameraReady &&
    isCentralCanalReady &&
    isWaterShaderReady &&
    isArchedBridgesReady &&
    isSkyBridgesReady;
  const isUnlockedByLevel = mainHouseLevel >= SKY_ISLAND_WATER_PARTICLES_MIN_MAIN_HOUSE_LEVEL;
  const hasResources =
    resolveGold(save) >= SKY_ISLAND_WATER_PARTICLES_COST.gold &&
    resolveEnergy(save) >= SKY_ISLAND_WATER_PARTICLES_COST.energy &&
    resolveManaStones(save) >= SKY_ISLAND_WATER_PARTICLES_COST.manaStones;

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
  out.isSkyBridgesReady = isSkyBridgesReady;
  out.isUnlockedByLevel = isUnlockedByLevel;
  out.canConstructNow =
    !out.isConstructed && isPrerequisitesComplete && isUnlockedByLevel && hasResources;
  out.particlesMode = particlesMode;
  out.modeTitleFa = preset.titleFa;
  out.modeShortLabelFa = preset.shortLabelFa;
  out.nozzleClarityPercent = nozzleClarity;
  out.fountainJetCount = WATER_FEATURE_FOUNTAIN_JET_COUNT;
  out.waterfallStreamCount = WATER_FEATURE_WATERFALL_STREAM_COUNT;

  if (!out.isConstructed) {
    out.needsService = false;
    out.isCriticalNozzle = false;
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
    out.synergyWithSkyBridges = false;
    out.synergyLabelFa = preset.fullSynergyLabelFa;
    out.synergyMultiplier = 1;
    out.efficiencyFactor = 0;
    out.nozzleEfficiencyFactor = 1;
    out.skyBridgesCouplingFactor = 1;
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
    out.nozzleDeltaPerTick = 0;
    return out;
  }

  const floor = SKY_ISLAND_WATER_PARTICLES_MIN_EFFICIENCY_FLOOR;
  const nozzleEff = clampFinite(floor + (1 - floor) * (nozzleClarity * 0.01), floor, 1, 1);
  const skyCoupling = clampFinite(floor + (1 - floor) * (skyBridgeTension * 0.01), floor, 1, 1);
  const archedCoupling = clampFinite(floor + (1 - floor) * (archedMasonry * 0.01), floor, 1, 1);
  const waterCoupling = clampFinite(floor + (1 - floor) * (waterClarity * 0.01), floor, 1, 1);
  const canalCoupling = clampFinite(floor + (1 - floor) * (canalSeal * 0.01), floor, 1, 1);
  const coreCoupling = clampFinite(floor + (1 - floor) * (coreStability * 0.01), floor, 1, 1);
  const satCoupling = clampFinite(floor + (1 - floor) * (satTether * 0.01), floor, 1, 1);
  const dayCoupling = clampFinite(floor + (1 - floor) * (daylightClarity * 0.01), floor, 1, 1);
  const cloudsCoupling = clampFinite(floor + (1 - floor) * (cloudsHarmony * 0.01), floor, 1, 1);
  const camCoupling = clampFinite(floor + (1 - floor) * (cameraCalibration * 0.01), floor, 1, 1);

  // Weighted 10-layer coupling strictly clamped to [0.6, 1.0] (0.28 + 9*0.08 = 1.00; IEEE-754 drift-safe)
  const rawCombinedEff =
    nozzleEff * 0.28 +
    skyCoupling * 0.08 +
    archedCoupling * 0.08 +
    waterCoupling * 0.08 +
    canalCoupling * 0.08 +
    coreCoupling * 0.08 +
    satCoupling * 0.08 +
    dayCoupling * 0.08 +
    cloudsCoupling * 0.08 +
    camCoupling * 0.08;
  const combinedEff = clampFinite(Math.round(rawCombinedEff * 1_000_000) / 1_000_000, floor, 1, 1);

  const synergyWithCore = coreAltitude === preset.synergyAltitudeMode;
  const synergyWithSatellites = satMode === preset.synergySatelliteMode;
  const synergyWithDaylight = daylightMode === preset.synergyDaylightMode;
  const synergyWithClouds = cloudsMode === preset.synergyCloudsMode;
  const synergyWithCamera = cameraMode === preset.synergyCameraMode;
  const synergyWithCanal = canalMode === preset.synergyCanalMode;
  const synergyWithWater = waterMode === preset.synergyWaterMode;
  const synergyWithArchedBridges = archedBridgesMode === preset.synergyArchedBridgesMode;
  const synergyWithSkyBridges = skyBridgesMode === preset.synergySkyBridgesMode;

  const matchCount =
    (synergyWithCore ? 1 : 0) +
    (synergyWithSatellites ? 1 : 0) +
    (synergyWithDaylight ? 1 : 0) +
    (synergyWithClouds ? 1 : 0) +
    (synergyWithCamera ? 1 : 0) +
    (synergyWithCanal ? 1 : 0) +
    (synergyWithWater ? 1 : 0) +
    (synergyWithArchedBridges ? 1 : 0) +
    (synergyWithSkyBridges ? 1 : 0);

  let synergyTier: WaterFeatureParticlesSynergyTier = 'none';
  let synergyMultiplier = 1;
  let synergyLabelFa = preset.fullSynergyLabelFa;

  if (matchCount === 9) {
    synergyTier = 'decuple';
    synergyMultiplier = SKY_ISLAND_WATER_PARTICLES_DECUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = preset.fullSynergyLabelFa;
  } else if (matchCount === 8) {
    synergyTier = 'nonuple';
    synergyMultiplier = SKY_ISLAND_WATER_PARTICLES_NONUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی نه‌گانه آبشار و پل‌ها';
  } else if (matchCount === 7) {
    synergyTier = 'octuple';
    synergyMultiplier = SKY_ISLAND_WATER_PARTICLES_OCTUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی هشت‌گانه فواره‌ها';
  } else if (matchCount === 6) {
    synergyTier = 'septuple';
    synergyMultiplier = SKY_ISLAND_WATER_PARTICLES_SEPTUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی هفت‌گانه غبار فیروزه‌ای';
  } else if (matchCount === 5) {
    synergyTier = 'sextuple';
    synergyMultiplier = SKY_ISLAND_WATER_PARTICLES_SEXTUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی شش‌گانه چرخه آب';
  } else if (matchCount === 4) {
    synergyTier = 'quintuple';
    synergyMultiplier = SKY_ISLAND_WATER_PARTICLES_QUINTUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی پنج‌گانه ریزش آسمان';
  } else if (matchCount === 3) {
    synergyTier = 'quadruple';
    synergyMultiplier = SKY_ISLAND_WATER_PARTICLES_QUADRUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی چهارگانه مه‌پاش';
  } else if (matchCount === 2) {
    synergyTier = 'triple';
    synergyMultiplier = SKY_ISLAND_WATER_PARTICLES_TRIPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی سه‌گانه فواره و کانال';
  } else if (matchCount === 1) {
    synergyTier = 'double';
    synergyMultiplier = SKY_ISLAND_WATER_PARTICLES_DOUBLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = synergyWithSkyBridges
      ? 'هم‌افزایی دوگانه با پل‌های معلق'
      : synergyWithArchedBridges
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

  out.needsService = nozzleClarity < 100;
  out.isCriticalNozzle = nozzleClarity <= SKY_ISLAND_STABILITY_WARNING_THRESHOLD;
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
  out.synergyWithSkyBridges = synergyWithSkyBridges;
  out.synergyLabelFa = synergyLabelFa;
  out.synergyMultiplier = synergyMultiplier;
  out.efficiencyFactor = combinedEff;
  out.nozzleEfficiencyFactor = nozzleEff;
  out.skyBridgesCouplingFactor = skyCoupling;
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
  out.nozzleDeltaPerTick = preset.nozzleDeltaPerTick;
  return out;
}

export function computeWaterFeatureParticlesSnapshot(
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
  waterParticlesState?: WaterFeatureParticlesState | null,
): WaterFeatureParticlesSnapshot {
  return computeWaterFeatureParticlesSnapshotInto(
    createWaterFeatureParticlesSnapshotBuffer(),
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
    waterParticlesState,
  );
}

// Reusable scratch buffer for synchronous scalar bonus helpers (zero per-call alloc)
const _waterParticlesBonusScratch = createWaterFeatureParticlesSnapshotBuffer();

function applyRatioBonusSafely(baseValue: number, ratio: number): number {
  const safeBase = safeNonNegativeFinite(baseValue, 0);
  if (safeBase === 0) return 0;
  const safeRatio = clampFinite(ratio, 0, 2.5, 0);
  return safeBase * (1 + safeRatio);
}

export function applyWaterFeatureParticlesEnergyBonus(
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
  waterParticlesState?: WaterFeatureParticlesState | null,
): number {
  const snap = computeWaterFeatureParticlesSnapshotInto(
    _waterParticlesBonusScratch,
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
    waterParticlesState,
  );
  return applyRatioBonusSafely(baseEnergy, snap.isConstructed ? snap.energyBonusRatio : 0);
}

export function applyWaterFeatureParticlesTradeBonus(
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
  waterParticlesState?: WaterFeatureParticlesState | null,
): number {
  const snap = computeWaterFeatureParticlesSnapshotInto(
    _waterParticlesBonusScratch,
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
    waterParticlesState,
  );
  return applyRatioBonusSafely(baseTradeGold, snap.isConstructed ? snap.tradeBonusRatio : 0);
}

export function applyWaterFeatureParticlesWisdomBonus(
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
  waterParticlesState?: WaterFeatureParticlesState | null,
): number {
  const snap = computeWaterFeatureParticlesSnapshotInto(
    _waterParticlesBonusScratch,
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
    waterParticlesState,
  );
  return applyRatioBonusSafely(baseWisdom, snap.isConstructed ? snap.wisdomBonusRatio : 0);
}

export interface WaterFeatureParticlesRenderGuardInput {
  readonly isCoreConstructed: boolean;
  readonly isSatellitesConstructed: boolean;
  readonly isDaylightConstructed: boolean;
  readonly isCloudsConstructed: boolean;
  readonly isOrbitalCameraConstructed: boolean;
  readonly isCentralCanalConstructed: boolean;
  readonly isWaterShaderConstructed: boolean;
  readonly isArchedBridgesConstructed: boolean;
  readonly isSkyBridgesConstructed: boolean;
  readonly isWaterParticlesConstructed: boolean;
  readonly mainHouseLevel?: number | null;
  readonly isHellModeActive?: boolean;
  readonly isUnderwater?: boolean;
}

/**
 * Ensures 0 extra Draw Calls before Phases 131–140 are constructed, at Lv.1, or in Hell / Underwater.
 */
export function shouldRenderWaterFeatureParticles3D(
  input: WaterFeatureParticlesRenderGuardInput,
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
    !input.isSkyBridgesConstructed ||
    !input.isWaterParticlesConstructed
  ) {
    return false;
  }
  if (input.isHellModeActive || input.isUnderwater) return false;
  const safeLevel = clampFinite(input.mainHouseLevel, 1, 999, 1);
  return safeLevel >= SKY_ISLAND_WATER_PARTICLES_MIN_MAIN_HOUSE_LEVEL;
}
