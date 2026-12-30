/**
 * @file stylizedWaterShader.ts
 * @description Pure, deterministic, Zero-Allocation engine for Roadmap 4
 * «شهر جزیره شناور / Sky Island Civilization» — Phase 7/50 (Global Phase 137/200, 68.5% — Wave 2).
 *
 * Aligns 100% with `docs/roadmaps/04-floating-city.md` (Wave 2, Phase 7: `stylizedWaterShader.ts`):
 * «شیدر آب استایلیزه سبک» — امواج نرم، گرادیان عمق آبی-فیروزه‌ای و خط کف سفید در لبه‌های ساحل بدون فشار به GPU موبایل.
 *
 * Architectural Guarantees:
 * - Zero side effects on import; zero mandatory window/document/WebGL dependencies.
 * - Isolated under `src/utils/skyIsland/` (lazy `feature-sky-island` chunk; 0 impact on `index-*.js`).
 * - Strict `schemaVersion: 2` preservation and `saveId`-scoped storage isolation.
 * - Backward-compatible with Phases 131–136 saves without water-shader state (hydrates cleanly as unbuilt).
 * - Requires all 6 previous phases (`aether_citadel_core` through `central_turquoise_canal`) + Lv.4 main house.
 * - Septuple Wave-2↔Wave-1 synergy coupling across all 7 active layers:
 *   1 match = ×1.08 (`double`), 2 matches = ×1.18 (`triple`),
 *   3 matches = ×1.28 (`quadruple`), 4 matches = ×1.38 (`quintuple`),
 *   5 matches = ×1.48 (`sextuple`), 6 matches = ×1.60 (`septuple`).
 * - Anti soft-lock guarantee: efficiency factor never drops below `0.6` when constructed.
 * - Strict Zero-Allocation hot paths via `computeStylizedWaterSnapshotInto` and
 *   `computeStylizedWaterUniformsInto`.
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

export const SKY_ISLAND_WATER_SHADER_DISTRICT_ID = 'stylized_water_shader' as const;
export const SKY_ISLAND_WATER_SHADER_STORAGE_PREFIX =
  'takvin_sky_island_water_shader_v1_' as const;
export const SKY_ISLAND_WATER_SHADER_MIN_MAIN_HOUSE_LEVEL = SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL;
export const SKY_ISLAND_WATER_SHADER_MIN_EFFICIENCY_FLOOR = SKY_ISLAND_MIN_EFFICIENCY_FLOOR;

export const SKY_ISLAND_WATER_DOUBLE_SYNERGY_MULTIPLIER = 1.08 as const;
export const SKY_ISLAND_WATER_TRIPLE_SYNERGY_MULTIPLIER = 1.18 as const;
export const SKY_ISLAND_WATER_QUADRUPLE_SYNERGY_MULTIPLIER = 1.28 as const;
export const SKY_ISLAND_WATER_QUINTUPLE_SYNERGY_MULTIPLIER = 1.38 as const;
export const SKY_ISLAND_WATER_SEXTUPLE_SYNERGY_MULTIPLIER = 1.48 as const;
export const SKY_ISLAND_WATER_SEPTUPLE_SYNERGY_MULTIPLIER = 1.6 as const;

export const STYLIZED_WATER_RING_INNER_RADIUS = CENTRAL_CANAL_BASE_RADIUS_METERS - 0.72;
export const STYLIZED_WATER_RING_OUTER_RADIUS = CENTRAL_CANAL_BASE_RADIUS_METERS + 0.72;
export const STYLIZED_WATER_RING_SURFACE_Y = 2.13 as const;

export type StylizedWaterMode =
  | 'turquoise_foam_flow'
  | 'deep_cobalt_tide'
  | 'crystal_shore_calm';

export type StylizedWaterSynergyTier =
  | 'none'
  | 'double'
  | 'triple'
  | 'quadruple'
  | 'quintuple'
  | 'sextuple'
  | 'septuple';

export const SKY_ISLAND_WATER_SHADER_COST: Readonly<SkyIslandResourceCost> = Object.freeze({
  gold: 410,
  energy: 245,
  manaStones: 3,
});

export interface StylizedWaterModePreset {
  readonly id: StylizedWaterMode;
  readonly titleFa: string;
  readonly shortLabelFa: string;
  readonly descriptionFa: string;
  readonly synergyAltitudeMode: SkyIslandAltitudeMode;
  readonly synergySatelliteMode: SatelliteIsletsMode;
  readonly synergyDaylightMode: CityDaylightMode;
  readonly synergyCloudsMode: StylizedSkyCloudsMode;
  readonly synergyCameraMode: CityOrbitalCameraMode;
  readonly synergyCanalMode: CentralCanalMode;
  readonly fullSynergyLabelFa: string;
  readonly energyBonusRatio: number;
  readonly tradeBonusRatio: number;
  readonly wisdomBonusRatio: number;
  readonly resilienceBonusRatio: number;
  /** Signed surface clarity delta per tick (negative = algae/foam wear, positive = purification). */
  readonly surfaceClarityDeltaPerTick: number;
  readonly waveAmplitude: number;
  readonly waveFrequency: number;
  readonly waveSpeed: number;
  readonly foamWidth: number;
  readonly depthContrast: number;
  readonly shallowHex: string;
  readonly deepHex: string;
  readonly foamHex: string;
}

export const STYLIZED_WATER_MODE_PRESETS: Readonly<
  Record<StylizedWaterMode, StylizedWaterModePreset>
> = Object.freeze({
  turquoise_foam_flow: Object.freeze({
    id: 'turquoise_foam_flow',
    titleFa: 'جریان فیروزه‌ای و کف ساحل',
    shortLabelFa: 'کف فیروزه‌ای',
    descriptionFa:
      'امواج نرم با گرادیان آبی-فیروزه‌ای و خط کف سفید شفاف در لبه‌ها؛ رشد متعادل بازرگانی، خرد و فرسایش آرام شفافیت آب.',
    synergyAltitudeMode: 'cloud_trade_lane',
    synergySatelliteMode: 'anchor_quarry_drift',
    synergyDaylightMode: 'golden_meridian',
    synergyCloudsMode: 'cirrus_trade_veil',
    synergyCameraMode: 'panoramic_trade_orbit',
    synergyCanalMode: 'azure_ring_circulation',
    fullSynergyLabelFa: 'هم‌افزایی هفت‌گانه فیروزه‌ای و کف ساحل',
    energyBonusRatio: 0.12,
    tradeBonusRatio: 0.24,
    wisdomBonusRatio: 0.14,
    resilienceBonusRatio: 0.04,
    surfaceClarityDeltaPerTick: -2,
    waveAmplitude: 0.032,
    waveFrequency: 2.8,
    waveSpeed: 1.05,
    foamWidth: 0.18,
    depthContrast: 0.72,
    shallowHex: '#5eead4',
    deepHex: '#0284c7',
    foamHex: '#f0f9ff',
  }),
  deep_cobalt_tide: Object.freeze({
    id: 'deep_cobalt_tide',
    titleFa: 'جزر و مد لاجوردی پرانرژی',
    shortLabelFa: 'موج لاجوردی',
    descriptionFa:
      'موج‌های پرتوان با کنتراست عمق آبی-لاجوردی برای جهش انرژی آبی و دانش مهندسی با افت سریع‌تر شفافیت سطح.',
    synergyAltitudeMode: 'high_aether_harvest',
    synergySatelliteMode: 'solar_relay_array',
    synergyDaylightMode: 'radiant_zenith',
    synergyCloudsMode: 'prism_mist_canopy',
    synergyCameraMode: 'survey_zenith_focus',
    synergyCanalMode: 'deep_basin_turbine',
    fullSynergyLabelFa: 'هم‌افزایی هفت‌گانه جزر و مد لاجوردی',
    energyBonusRatio: 0.32,
    tradeBonusRatio: 0.06,
    wisdomBonusRatio: 0.22,
    resilienceBonusRatio: 0,
    surfaceClarityDeltaPerTick: -5,
    waveAmplitude: 0.052,
    waveFrequency: 4.1,
    waveSpeed: 1.65,
    foamWidth: 0.24,
    depthContrast: 0.94,
    shallowHex: '#22d3ee',
    deepHex: '#0369a1',
    foamHex: '#e0f2fe',
  }),
  crystal_shore_calm: Object.freeze({
    id: 'crystal_shore_calm',
    titleFa: 'ساحل بلورین و پالایش آرام',
    shortLabelFa: 'ساحل بلورین',
    descriptionFa:
      'آرام‌سازی امواج و پالایش پیوسته سطح برای درخشش ساحل سفید، بازیابی خودکار شفافیت و افزایش آرامش شهر.',
    synergyAltitudeMode: 'low_canopy_shelter',
    synergySatelliteMode: 'statue_sanctuary_ring',
    synergyDaylightMode: 'amber_dawn_calm',
    synergyCloudsMode: 'velvet_horizon_calm',
    synergyCameraMode: 'serene_glide_overview',
    synergyCanalMode: 'tranquil_mirror_moat',
    fullSynergyLabelFa: 'هم‌افزایی هفت‌گانه ساحل بلورین',
    energyBonusRatio: 0,
    tradeBonusRatio: 0.08,
    wisdomBonusRatio: 0.18,
    resilienceBonusRatio: 0.26,
    surfaceClarityDeltaPerTick: 4,
    waveAmplitude: 0.015,
    waveFrequency: 1.7,
    waveSpeed: 0.5,
    foamWidth: 0.12,
    depthContrast: 0.58,
    shallowHex: '#99f6e4',
    deepHex: '#0f766e',
    foamHex: '#ffffff',
  }),
});

export const STYLIZED_WATER_MODE_ORDER: readonly StylizedWaterMode[] = Object.freeze([
  'turquoise_foam_flow',
  'deep_cobalt_tide',
  'crystal_shore_calm',
]);

/**
 * Lightweight, zero-texture mobile-safe GLSL vertex shader for the ring canal surface.
 * Produces soft traveling sine waves along the horizontal ring plane.
 */
export const STYLIZED_WATER_VERTEX_SHADER = /* glsl */ `
uniform float uTime;
uniform float uWaveAmp;
uniform float uWaveFreq;
uniform float uInnerRadius;
uniform float uOuterRadius;

varying float vDepthFactor;
varying float vWaveCrest;
varying float vAngle;

void main() {
  vec3 pos = position;
  float r = length(pos.xy);
  float span = max(0.001, uOuterRadius - uInnerRadius);
  float t = clamp((r - uInnerRadius) / span, 0.0, 1.0);
  // 0.0 at inner/outer shoreline edges, 1.0 at deepest centerline of the canal
  float depth = sin(t * 3.14159265);
  float ang = atan(pos.y, pos.x);
  float waveA = sin(ang * 8.0 + uTime * uWaveFreq);
  float waveB = cos(ang * 14.0 - uTime * (uWaveFreq * 0.72) + r * 2.5);
  float disp = (waveA * 0.6 + waveB * 0.4) * uWaveAmp * (0.35 + 0.65 * depth);
  pos.z += disp;
  vDepthFactor = depth;
  vWaveCrest = (waveA * 0.5 + 0.5);
  vAngle = ang;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

/**
 * Lightweight, zero-texture mobile-safe GLSL fragment shader for the ring canal surface.
 * Blends shallow turquoise to deep blue based on distance from shoreline, and renders crisp
 * animated white shoreline foam bands on both inner and outer carved-stone edges.
 */
export const STYLIZED_WATER_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uShallowColor;
uniform vec3 uDeepColor;
uniform vec3 uFoamColor;
uniform float uTime;
uniform float uFoamWidth;
uniform float uDepthContrast;
uniform float uClarity;
uniform float uNight;
uniform float uWaveFreq;

varying float vDepthFactor;
varying float vWaveCrest;
varying float vAngle;

void main() {
  float d = clamp(pow(vDepthFactor, max(0.4, uDepthContrast)), 0.0, 1.0);
  vec3 waterColor = mix(uShallowColor, uDeepColor, d);

  // Subtle flowing crest highlight without texture sampling
  float shimmer = 0.08 * vWaveCrest * (0.4 + 0.6 * uClarity);
  waterColor += vec3(shimmer * 0.55, shimmer * 0.85, shimmer);

  // Animated shoreline foam ribbon hugging both inner and outer edges
  float shoreDist = 1.0 - clamp(vDepthFactor, 0.0, 1.0);
  float foamRipple = sin(vAngle * 18.0 + uTime * (uWaveFreq * 0.85)) * 0.045;
  float foamThreshold = 1.0 - clamp(uFoamWidth, 0.06, 0.38);
  float foamMask = smoothstep(foamThreshold - 0.06, foamThreshold + 0.05, shoreDist + foamRipple);

  // Dim murky saturation slightly if clarity degrades, never fully dark
  float clarityMix = 0.65 + 0.35 * clamp(uClarity, 0.0, 1.0);
  vec3 finalRgb = mix(waterColor * clarityMix, uFoamColor, foamMask * (0.72 + 0.28 * uClarity));

  // Gentle night bioluminescent turquoise sheen
  finalRgb += uShallowColor * (uNight * 0.16 * (0.35 + 0.65 * vWaveCrest));

  float alpha = mix(0.84, 0.96, foamMask);
  gl_FragColor = vec4(finalRgb, alpha);
}
`;

export interface StylizedWaterUniformsOut {
  waveAmp: number;
  waveFreq: number;
  waveSpeed: number;
  wavePhaseRad: number;
  waveOffsetY: number;
  foamWidth: number;
  foamPulse: number;
  depthContrast: number;
  clarityFactor: number;
  nightFactor: number;
  shallowHex: string;
  deepHex: string;
  foamHex: string;
}

export function createStylizedWaterUniformsBuffer(): StylizedWaterUniformsOut {
  const def = STYLIZED_WATER_MODE_PRESETS.turquoise_foam_flow;
  return {
    waveAmp: def.waveAmplitude,
    waveFreq: def.waveFrequency,
    waveSpeed: def.waveSpeed,
    wavePhaseRad: 0,
    waveOffsetY: 0,
    foamWidth: def.foamWidth,
    foamPulse: 0,
    depthContrast: def.depthContrast,
    clarityFactor: 1,
    nightFactor: 0,
    shallowHex: def.shallowHex,
    deepHex: def.deepHex,
    foamHex: def.foamHex,
  };
}

/**
 * STRICT Zero-Allocation per-frame shader uniform computation.
 * Completely halted (`wavePhaseRad = 0`, `waveOffsetY = 0`, `foamPulse = 0`) when `reducedMotion` is true.
 */
export function computeStylizedWaterUniformsInto(
  out: StylizedWaterUniformsOut,
  mode: StylizedWaterMode | null | undefined,
  surfaceClarityPercent: number,
  nightIntensity: number,
  elapsedTimeSeconds: number,
  reducedMotion = false,
): StylizedWaterUniformsOut {
  const preset = STYLIZED_WATER_MODE_PRESETS[resolveStylizedWaterMode(mode)];
  const safeClarity = clampFinite(surfaceClarityPercent, 0, 100, 100) * 0.01;
  const safeNight = clampFinite(nightIntensity, 0, 1, 0);
  const t =
    !reducedMotion && Number.isFinite(elapsedTimeSeconds) && elapsedTimeSeconds >= 0
      ? elapsedTimeSeconds
      : 0;

  const twoPi = Math.PI * 2;
  const rawPhase = (t * preset.waveSpeed) % twoPi;
  out.wavePhaseRad = rawPhase < 0 ? rawPhase + twoPi : rawPhase;
  out.waveAmp = reducedMotion ? 0 : preset.waveAmplitude * (0.55 + 0.45 * safeClarity);
  out.waveFreq = preset.waveFrequency;
  out.waveSpeed = preset.waveSpeed;
  out.waveOffsetY = reducedMotion ? 0 : Math.sin(t * preset.waveSpeed * 1.15) * 0.018;
  out.foamPulse = reducedMotion ? 0 : Math.sin(t * preset.waveSpeed * 1.8) * 0.025;
  out.foamWidth = clampFinite(preset.foamWidth + out.foamPulse, 0.06, 0.38, preset.foamWidth);
  out.depthContrast = preset.depthContrast;
  out.clarityFactor = safeClarity;
  out.nightFactor = safeNight;
  out.shallowHex = preset.shallowHex;
  out.deepHex = preset.deepHex;
  out.foamHex = preset.foamHex;
  return out;
}

export interface StylizedWaterState {
  isConstructed: boolean;
  waterMode: StylizedWaterMode;
  /** Surface clarity & shoreline foam purity from 0 to 100 (default 100). */
  surfaceClarityPercent: number;
  constructedAtIso: string | null;
  lastClarifiedAtIso: string | null;
  totalClarifications: number;
  ticksElapsed: number;
}

export interface StylizedWaterSnapshot {
  isConstructed: boolean;
  isPrerequisitesComplete: boolean;
  isCoreReady: boolean;
  isSatellitesReady: boolean;
  isDaylightReady: boolean;
  isCloudsReady: boolean;
  isOrbitalCameraReady: boolean;
  isCentralCanalReady: boolean;
  isUnlockedByLevel: boolean;
  canConstructNow: boolean;
  waterMode: StylizedWaterMode;
  modeTitleFa: string;
  modeShortLabelFa: string;
  surfaceClarityPercent: number;
  needsClarification: boolean;
  isCriticalClarity: boolean;
  synergyTier: StylizedWaterSynergyTier;
  synergyActive: boolean;
  synergyMatchCount: number;
  synergyWithCore: boolean;
  synergyWithSatellites: boolean;
  synergyWithDaylight: boolean;
  synergyWithClouds: boolean;
  synergyWithCamera: boolean;
  synergyWithCanal: boolean;
  synergyLabelFa: string;
  synergyMultiplier: number;
  /** Always 0 before construction; guaranteed >= 0.6 when constructed (anti soft-lock). */
  efficiencyFactor: number;
  clarityEfficiencyFactor: number;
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
  surfaceClarityDeltaPerTick: number;
  waveAmplitude: number;
  foamWidth: number;
  waveSpeed: number;
}

export interface StylizedWaterConstructionResult<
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
    | 'level_locked'
    | 'insufficient_gold'
    | 'insufficient_energy'
    | 'insufficient_mana_stones';
  readonly messageFa: string;
  readonly save: TSave;
  readonly coreState: SkyIslandCoreState;
  readonly waterState: StylizedWaterState;
  readonly deducted: Readonly<SkyIslandResourceCost>;
}

const VALID_WATER_MODES: ReadonlySet<StylizedWaterMode> = new Set(STYLIZED_WATER_MODE_ORDER);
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

function resolveStylizedWaterMode(raw: unknown): StylizedWaterMode {
  if (typeof raw === 'string' && VALID_WATER_MODES.has(raw as StylizedWaterMode)) {
    return raw as StylizedWaterMode;
  }
  return 'turquoise_foam_flow';
}

export function getStylizedWaterStorageKey(saveId: string | null | undefined): string {
  return `${SKY_ISLAND_WATER_SHADER_STORAGE_PREFIX}${sanitizeSaveId(saveId)}`;
}

export function createDefaultStylizedWaterState(): StylizedWaterState {
  return {
    isConstructed: false,
    waterMode: 'turquoise_foam_flow',
    surfaceClarityPercent: 100,
    constructedAtIso: null,
    lastClarifiedAtIso: null,
    totalClarifications: 0,
    ticksElapsed: 0,
  };
}

export function sanitizeStylizedWaterState(raw: unknown): StylizedWaterState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultStylizedWaterState();
  }
  const src = raw as Partial<StylizedWaterState>;
  return {
    isConstructed: Boolean(src.isConstructed),
    waterMode: resolveStylizedWaterMode(src.waterMode),
    surfaceClarityPercent: Math.round(clampFinite(src.surfaceClarityPercent, 0, 100, 100)),
    constructedAtIso:
      typeof src.constructedAtIso === 'string' && src.constructedAtIso.trim().length > 0
        ? src.constructedAtIso.trim().slice(0, 64)
        : null,
    lastClarifiedAtIso:
      typeof src.lastClarifiedAtIso === 'string' && src.lastClarifiedAtIso.trim().length > 0
        ? src.lastClarifiedAtIso.trim().slice(0, 64)
        : null,
    totalClarifications: safeNonNegativeInt(src.totalClarifications, 0),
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

export function loadStylizedWaterState(
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
): StylizedWaterState {
  const storage = getSafeStorage(storageOverride);
  if (!storage) {
    return createDefaultStylizedWaterState();
  }
  try {
    const raw = storage.getItem(getStylizedWaterStorageKey(saveId));
    if (!raw) {
      return createDefaultStylizedWaterState();
    }
    return sanitizeStylizedWaterState(JSON.parse(raw));
  } catch {
    return createDefaultStylizedWaterState();
  }
}

export function saveStylizedWaterState(
  state: StylizedWaterState,
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
  options?: { readonly emitEvent?: boolean },
): StylizedWaterState {
  const clean = sanitizeStylizedWaterState(state);
  const storage = getSafeStorage(storageOverride);
  if (storage) {
    try {
      storage.setItem(getStylizedWaterStorageKey(saveId), JSON.stringify(clean));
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
            districtId: SKY_ISLAND_WATER_SHADER_DISTRICT_ID,
          },
        }),
      );
    } catch {
      // Ignore event dispatch failures in non-DOM runtimes
    }
  }
  return clean;
}

export function clearStylizedWaterState(
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
): void {
  const storage = getSafeStorage(storageOverride);
  if (!storage) return;
  try {
    storage.removeItem(getStylizedWaterStorageKey(saveId));
  } catch {
    // Ignore storage removal errors
  }
}

/**
 * Atomic construction of «شیدر آب استایلیزه سبک» (`stylized_water_shader`).
 * - Requires all 6 previous phases (131–136) + Lv.4 main house.
 * - Preserves `schemaVersion: 2` and all unrelated save fields.
 * - Rejects duplicate builds, prerequisite/level locks, or insufficient resources with ZERO partial mutation.
 */
export function constructStylizedWater<TSave extends SkyIslandSaveLike>(
  save: TSave,
  existingCoreState?: SkyIslandCoreState | null,
  existingSatelliteState?: SatelliteIsletsState | null,
  existingDaylightState?: CityDaylightState | null,
  existingCloudsState?: StylizedSkyCloudsState | null,
  existingCameraState?: CityOrbitalCameraState | null,
  existingCanalState?: CentralCanalState | null,
  existingWaterState?: StylizedWaterState | null,
  options?: { readonly nowIso?: string },
): StylizedWaterConstructionResult<TSave> {
  const coreState = sanitizeSkyIslandCoreState(existingCoreState ?? save?.skyIslandCore);
  const satState = sanitizeSatelliteIsletsState(existingSatelliteState);
  const daylightState = sanitizeCityDaylightState(existingDaylightState);
  const cloudsState = sanitizeStylizedSkyCloudsState(existingCloudsState);
  const cameraState = sanitizeCityOrbitalCameraState(existingCameraState);
  const canalState = sanitizeCentralCanalState(existingCanalState);
  const waterState = sanitizeStylizedWaterState(existingWaterState);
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

  if (
    waterState.isConstructed ||
    coreState.builtDistrictIds.includes(SKY_ISLAND_WATER_SHADER_DISTRICT_ID)
  ) {
    const syncedWater: StylizedWaterState = waterState.isConstructed
      ? waterState
      : { ...waterState, isConstructed: true };
    return {
      ok: false,
      reason: 'already_constructed',
      messageFa: 'شیدر آب استایلیزه سبک پیش‌تر روی کانال حلقوی مرکزی فعال شده است.',
      save,
      coreState,
      waterState: syncedWater,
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
      waterState,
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
      waterState,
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
      waterState,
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
      waterState,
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
      waterState,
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
      waterState,
      deducted: zeroCost,
    };
  }

  const mainHouseLevel = resolveMainHouseLevel(save);
  if (mainHouseLevel < SKY_ISLAND_WATER_SHADER_MIN_MAIN_HOUSE_LEVEL) {
    return {
      ok: false,
      reason: 'level_locked',
      messageFa: `برای فعال‌سازی شیدر آب استایلیزه، خانه اصلی باید دست‌کم در سطح ${SKY_ISLAND_WATER_SHADER_MIN_MAIN_HOUSE_LEVEL.toLocaleString('fa-IR')} باشد.`,
      save,
      coreState,
      waterState,
      deducted: zeroCost,
    };
  }

  const availableGold = resolveGold(save);
  if (availableGold < SKY_ISLAND_WATER_SHADER_COST.gold) {
    return {
      ok: false,
      reason: 'insufficient_gold',
      messageFa: `طلای خزانه کافی نیست (نیاز: ${SKY_ISLAND_WATER_SHADER_COST.gold.toLocaleString('fa-IR')} طلا).`,
      save,
      coreState,
      waterState,
      deducted: zeroCost,
    };
  }

  const availableEnergy = resolveEnergy(save);
  if (availableEnergy < SKY_ISLAND_WATER_SHADER_COST.energy) {
    return {
      ok: false,
      reason: 'insufficient_energy',
      messageFa: `انرژی سیاره کافی نیست (نیاز: ${SKY_ISLAND_WATER_SHADER_COST.energy.toLocaleString('fa-IR')} انرژی).`,
      save,
      coreState,
      waterState,
      deducted: zeroCost,
    };
  }

  const availableManaStones = resolveManaStones(save);
  if (availableManaStones < SKY_ISLAND_WATER_SHADER_COST.manaStones) {
    return {
      ok: false,
      reason: 'insufficient_mana_stones',
      messageFa: `سنگ مانا کافی نیست (نیاز: ${SKY_ISLAND_WATER_SHADER_COST.manaStones.toLocaleString('fa-IR')} سنگ مانا).`,
      save,
      coreState,
      waterState,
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

  const nextCoreState: SkyIslandCoreState = {
    ...coreState,
    builtDistrictIds: Array.from(nextBuiltSet),
  };

  const nextWaterState: StylizedWaterState = {
    ...waterState,
    isConstructed: true,
    surfaceClarityPercent: 100,
    constructedAtIso: nowIso,
  };

  const nextGold = Math.max(0, availableGold - SKY_ISLAND_WATER_SHADER_COST.gold);
  const nextEnergy = Math.max(0, availableEnergy - SKY_ISLAND_WATER_SHADER_COST.energy);
  const nextManaStones = Math.max(0, availableManaStones - SKY_ISLAND_WATER_SHADER_COST.manaStones);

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
    messageFa: 'شیدر آب استایلیزه سبک فعال شد و امواج فیروزه‌ای با کف سفید بر سطح کانال جاری گشت!',
    save: nextSave,
    coreState: nextCoreState,
    waterState: nextWaterState,
    deducted: SKY_ISLAND_WATER_SHADER_COST,
  };
}

export function setStylizedWaterMode(
  state: StylizedWaterState | null | undefined,
  mode: StylizedWaterMode,
): StylizedWaterState {
  const clean = sanitizeStylizedWaterState(state);
  const safeMode = resolveStylizedWaterMode(mode);
  if (clean.waterMode === safeMode) {
    return clean;
  }
  return {
    ...clean,
    waterMode: safeMode,
  };
}

export function clarifyStylizedWaterSurface(
  state: StylizedWaterState | null | undefined,
  options?: { readonly nowIso?: string },
): StylizedWaterState {
  const clean = sanitizeStylizedWaterState(state);
  if (!clean.isConstructed) {
    return clean;
  }
  const nowIso =
    typeof options?.nowIso === 'string' && options.nowIso.trim().length > 0
      ? options.nowIso.trim()
      : new Date().toISOString();
  return {
    ...clean,
    surfaceClarityPercent: 100,
    lastClarifiedAtIso: nowIso,
    totalClarifications: clean.totalClarifications + 1,
  };
}

export function advanceStylizedWaterTick(
  state: StylizedWaterState | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
): StylizedWaterState {
  const clean = sanitizeStylizedWaterState(state);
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

  const preset = STYLIZED_WATER_MODE_PRESETS[clean.waterMode];
  const nextClarity = Math.round(
    clampFinite(clean.surfaceClarityPercent + preset.surfaceClarityDeltaPerTick, 0, 100, 100),
  );
  return {
    ...clean,
    surfaceClarityPercent: nextClarity,
    ticksElapsed: clean.ticksElapsed + 1,
  };
}

export function createStylizedWaterSnapshotBuffer(): StylizedWaterSnapshot {
  const def = STYLIZED_WATER_MODE_PRESETS.turquoise_foam_flow;
  return {
    isConstructed: false,
    isPrerequisitesComplete: false,
    isCoreReady: false,
    isSatellitesReady: false,
    isDaylightReady: false,
    isCloudsReady: false,
    isOrbitalCameraReady: false,
    isCentralCanalReady: false,
    isUnlockedByLevel: false,
    canConstructNow: false,
    waterMode: def.id,
    modeTitleFa: def.titleFa,
    modeShortLabelFa: def.shortLabelFa,
    surfaceClarityPercent: 100,
    needsClarification: false,
    isCriticalClarity: false,
    synergyTier: 'none',
    synergyActive: false,
    synergyMatchCount: 0,
    synergyWithCore: false,
    synergyWithSatellites: false,
    synergyWithDaylight: false,
    synergyWithClouds: false,
    synergyWithCamera: false,
    synergyWithCanal: false,
    synergyLabelFa: def.fullSynergyLabelFa,
    synergyMultiplier: 1,
    efficiencyFactor: 0,
    clarityEfficiencyFactor: 1,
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
    surfaceClarityDeltaPerTick: 0,
    waveAmplitude: def.waveAmplitude,
    foamWidth: def.foamWidth,
    waveSpeed: def.waveSpeed,
  };
}

/**
 * STRICT Zero-Allocation snapshot computation for Phase 137.
 * Mutates `out` in place with zero heap allocations.
 */
export function computeStylizedWaterSnapshotInto(
  out: StylizedWaterSnapshot,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
  waterState?: StylizedWaterState | null,
): StylizedWaterSnapshot {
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

  let isConstructed = hasWaterInCoreList;
  let waterMode: StylizedWaterMode = 'turquoise_foam_flow';
  let surfaceClarity = 100;
  if (waterState && typeof waterState === 'object') {
    if (waterState.isConstructed) isConstructed = true;
    waterMode = resolveStylizedWaterMode(waterState.waterMode);
    surfaceClarity = Math.round(clampFinite(waterState.surfaceClarityPercent, 0, 100, 100));
  }

  const preset = STYLIZED_WATER_MODE_PRESETS[waterMode];
  const isPrerequisitesComplete =
    isCoreReady &&
    isSatellitesReady &&
    isDaylightReady &&
    isCloudsReady &&
    isOrbitalCameraReady &&
    isCentralCanalReady;
  const isUnlockedByLevel = mainHouseLevel >= SKY_ISLAND_WATER_SHADER_MIN_MAIN_HOUSE_LEVEL;
  const hasResources =
    resolveGold(save) >= SKY_ISLAND_WATER_SHADER_COST.gold &&
    resolveEnergy(save) >= SKY_ISLAND_WATER_SHADER_COST.energy &&
    resolveManaStones(save) >= SKY_ISLAND_WATER_SHADER_COST.manaStones;

  out.isConstructed = isConstructed && isPrerequisitesComplete;
  out.isPrerequisitesComplete = isPrerequisitesComplete;
  out.isCoreReady = isCoreReady;
  out.isSatellitesReady = isSatellitesReady;
  out.isDaylightReady = isDaylightReady;
  out.isCloudsReady = isCloudsReady;
  out.isOrbitalCameraReady = isOrbitalCameraReady;
  out.isCentralCanalReady = isCentralCanalReady;
  out.isUnlockedByLevel = isUnlockedByLevel;
  out.canConstructNow =
    !out.isConstructed && isPrerequisitesComplete && isUnlockedByLevel && hasResources;
  out.waterMode = waterMode;
  out.modeTitleFa = preset.titleFa;
  out.modeShortLabelFa = preset.shortLabelFa;
  out.surfaceClarityPercent = surfaceClarity;
  out.waveAmplitude = preset.waveAmplitude;
  out.foamWidth = preset.foamWidth;
  out.waveSpeed = preset.waveSpeed;

  if (!out.isConstructed) {
    out.needsClarification = false;
    out.isCriticalClarity = false;
    out.synergyTier = 'none';
    out.synergyActive = false;
    out.synergyMatchCount = 0;
    out.synergyWithCore = false;
    out.synergyWithSatellites = false;
    out.synergyWithDaylight = false;
    out.synergyWithClouds = false;
    out.synergyWithCamera = false;
    out.synergyWithCanal = false;
    out.synergyLabelFa = preset.fullSynergyLabelFa;
    out.synergyMultiplier = 1;
    out.efficiencyFactor = 0;
    out.clarityEfficiencyFactor = 1;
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
    out.surfaceClarityDeltaPerTick = 0;
    return out;
  }

  const floor = SKY_ISLAND_WATER_SHADER_MIN_EFFICIENCY_FLOOR;
  const clarityEff = clampFinite(floor + (1 - floor) * (surfaceClarity * 0.01), floor, 1, 1);
  const canalCoupling = clampFinite(floor + (1 - floor) * (canalSeal * 0.01), floor, 1, 1);
  const coreCoupling = clampFinite(floor + (1 - floor) * (coreStability * 0.01), floor, 1, 1);
  const satCoupling = clampFinite(floor + (1 - floor) * (satTether * 0.01), floor, 1, 1);
  const dayCoupling = clampFinite(floor + (1 - floor) * (daylightClarity * 0.01), floor, 1, 1);
  const cloudsCoupling = clampFinite(floor + (1 - floor) * (cloudsHarmony * 0.01), floor, 1, 1);
  const camCoupling = clampFinite(floor + (1 - floor) * (cameraCalibration * 0.01), floor, 1, 1);

  // Weighted 7-layer coupling strictly clamped to [0.6, 1.0] (anti soft-lock even at 0% everywhere)
  const rawCombinedEff =
    clarityEff * 0.34 +
    canalCoupling * 0.14 +
    coreCoupling * 0.12 +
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
  const matchCount =
    (synergyWithCore ? 1 : 0) +
    (synergyWithSatellites ? 1 : 0) +
    (synergyWithDaylight ? 1 : 0) +
    (synergyWithClouds ? 1 : 0) +
    (synergyWithCamera ? 1 : 0) +
    (synergyWithCanal ? 1 : 0);

  let synergyTier: StylizedWaterSynergyTier = 'none';
  let synergyMultiplier = 1;
  let synergyLabelFa = preset.fullSynergyLabelFa;

  if (matchCount === 6) {
    synergyTier = 'septuple';
    synergyMultiplier = SKY_ISLAND_WATER_SEPTUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = preset.fullSynergyLabelFa;
  } else if (matchCount === 5) {
    synergyTier = 'sextuple';
    synergyMultiplier = SKY_ISLAND_WATER_SEXTUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی شش‌گانه امواج و آسمان';
  } else if (matchCount === 4) {
    synergyTier = 'quintuple';
    synergyMultiplier = SKY_ISLAND_WATER_QUINTUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی پنج‌گانه آبراه استایلیزه';
  } else if (matchCount === 3) {
    synergyTier = 'quadruple';
    synergyMultiplier = SKY_ISLAND_WATER_QUADRUPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی چهارگانه کف سفید';
  } else if (matchCount === 2) {
    synergyTier = 'triple';
    synergyMultiplier = SKY_ISLAND_WATER_TRIPLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی سه‌گانه موج ساحلی';
  } else if (matchCount === 1) {
    synergyTier = 'double';
    synergyMultiplier = SKY_ISLAND_WATER_DOUBLE_SYNERGY_MULTIPLIER;
    synergyLabelFa = synergyWithCanal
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

  out.needsClarification = surfaceClarity < 100;
  out.isCriticalClarity = surfaceClarity <= SKY_ISLAND_STABILITY_WARNING_THRESHOLD;
  out.synergyTier = synergyTier;
  out.synergyActive = synergyTier !== 'none';
  out.synergyMatchCount = matchCount;
  out.synergyWithCore = synergyWithCore;
  out.synergyWithSatellites = synergyWithSatellites;
  out.synergyWithDaylight = synergyWithDaylight;
  out.synergyWithClouds = synergyWithClouds;
  out.synergyWithCamera = synergyWithCamera;
  out.synergyWithCanal = synergyWithCanal;
  out.synergyLabelFa = synergyLabelFa;
  out.synergyMultiplier = synergyMultiplier;
  out.efficiencyFactor = combinedEff;
  out.clarityEfficiencyFactor = clarityEff;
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
  out.surfaceClarityDeltaPerTick = preset.surfaceClarityDeltaPerTick;
  return out;
}

export function computeStylizedWaterSnapshot(
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
  waterState?: StylizedWaterState | null,
): StylizedWaterSnapshot {
  return computeStylizedWaterSnapshotInto(
    createStylizedWaterSnapshotBuffer(),
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
    cameraState,
    canalState,
    waterState,
  );
}

// Reusable scratch buffer for synchronous scalar bonus helpers (zero per-call alloc)
const _waterBonusScratch = createStylizedWaterSnapshotBuffer();

function applyRatioBonusSafely(baseValue: number, ratio: number): number {
  const safeBase = safeNonNegativeFinite(baseValue, 0);
  if (safeBase === 0) return 0;
  const safeRatio = clampFinite(ratio, 0, 2, 0);
  return safeBase * (1 + safeRatio);
}

export function applyStylizedWaterEnergyBonus(
  baseEnergy: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
  waterState?: StylizedWaterState | null,
): number {
  const snap = computeStylizedWaterSnapshotInto(
    _waterBonusScratch,
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
    cameraState,
    canalState,
    waterState,
  );
  return applyRatioBonusSafely(baseEnergy, snap.isConstructed ? snap.energyBonusRatio : 0);
}

export function applyStylizedWaterTradeBonus(
  baseTradeGold: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
  waterState?: StylizedWaterState | null,
): number {
  const snap = computeStylizedWaterSnapshotInto(
    _waterBonusScratch,
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
    cameraState,
    canalState,
    waterState,
  );
  return applyRatioBonusSafely(baseTradeGold, snap.isConstructed ? snap.tradeBonusRatio : 0);
}

export function applyStylizedWaterWisdomBonus(
  baseWisdom: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
  cloudsState?: StylizedSkyCloudsState | null,
  cameraState?: CityOrbitalCameraState | null,
  canalState?: CentralCanalState | null,
  waterState?: StylizedWaterState | null,
): number {
  const snap = computeStylizedWaterSnapshotInto(
    _waterBonusScratch,
    save,
    coreState,
    satelliteState,
    daylightState,
    cloudsState,
    cameraState,
    canalState,
    waterState,
  );
  return applyRatioBonusSafely(baseWisdom, snap.isConstructed ? snap.wisdomBonusRatio : 0);
}

export interface StylizedWaterRenderGuardInput {
  readonly isCoreConstructed: boolean;
  readonly isSatellitesConstructed: boolean;
  readonly isDaylightConstructed: boolean;
  readonly isCloudsConstructed: boolean;
  readonly isOrbitalCameraConstructed: boolean;
  readonly isCentralCanalConstructed: boolean;
  readonly isWaterShaderConstructed: boolean;
  readonly mainHouseLevel?: number | null;
  readonly isHellModeActive?: boolean;
  readonly isUnderwater?: boolean;
}

/**
 * Ensures 0 extra Draw Calls before Phases 131–137 are constructed, at Lv.1, or in Hell / Underwater.
 */
export function shouldRenderStylizedWater3D(input: StylizedWaterRenderGuardInput): boolean {
  if (
    !input ||
    !input.isCoreConstructed ||
    !input.isSatellitesConstructed ||
    !input.isDaylightConstructed ||
    !input.isCloudsConstructed ||
    !input.isOrbitalCameraConstructed ||
    !input.isCentralCanalConstructed ||
    !input.isWaterShaderConstructed
  ) {
    return false;
  }
  if (input.isHellModeActive || input.isUnderwater) return false;
  const safeLevel = clampFinite(input.mainHouseLevel, 1, 999, 1);
  return safeLevel >= SKY_ISLAND_WATER_SHADER_MIN_MAIN_HOUSE_LEVEL;
}
