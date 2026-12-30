/**
 * @file cityDaylightEngine.ts
 * @description Pure, deterministic, Zero-Allocation engine for Roadmap 4
 * «شهر جزیره شناور / Sky Island Civilization» — Phase 3/50 (Global Phase 133/200, 66.5%).
 *
 * Aligns 100% with `docs/roadmaps/04-floating-city.md` (Wave 1, Phase 3: `cityDaylightEngine.ts`):
 * «نورپردازی روز روشن و گرم» — ترکیب نور خورشید مایل، نور محیطی دوقطبی آسمان و بازتاب گرم زمین
 * با سایه‌های نرم.
 *
 * Architectural Guarantees:
 * - Zero side effects on import; zero mandatory window/document/WebGL dependencies.
 * - Isolated under `src/utils/skyIsland/` (lazy `feature-sky-island` chunk; 0 impact on `index-*.js`).
 * - Strict `schemaVersion: 2` preservation and `saveId`-scoped storage isolation.
 * - Backward-compatible with Phase 131 & 132 saves (missing daylight state hydrates cleanly as unbuilt).
 * - Requires both Phase 131 (`aether_citadel_core`) and Phase 132 (`satellite_islets_cluster`).
 * - Triple synergy coupling with Phase 131 altitude mode and Phase 132 satellite cluster mode:
 *   partial match = ×1.15, full triple match = ×1.35.
 * - Anti soft-lock guarantee: efficiency factor never drops below `0.6` when constructed.
 * - Strict Zero-Allocation hot paths via `computeCityDaylightSnapshotInto` and
 *   `computeCityDaylightRigInto`.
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

export const SKY_ISLAND_DAYLIGHT_DISTRICT_ID = 'city_daylight_rig' as const;
export const SKY_ISLAND_DAYLIGHT_STORAGE_PREFIX = 'takvin_sky_island_daylight_v1_' as const;
export const SKY_ISLAND_DAYLIGHT_MIN_MAIN_HOUSE_LEVEL = SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL;
export const SKY_ISLAND_DAYLIGHT_MIN_EFFICIENCY_FLOOR = SKY_ISLAND_MIN_EFFICIENCY_FLOOR;
export const SKY_ISLAND_DAYLIGHT_PARTIAL_SYNERGY_MULTIPLIER = 1.15 as const;
export const SKY_ISLAND_DAYLIGHT_FULL_SYNERGY_MULTIPLIER = 1.35 as const;

export type CityDaylightMode =
  | 'golden_meridian'
  | 'radiant_zenith'
  | 'amber_dawn_calm';

export type CityDaylightSynergyTier = 'none' | 'partial' | 'full';

export const SKY_ISLAND_DAYLIGHT_COST: Readonly<SkyIslandResourceCost> = Object.freeze({
  gold: 320,
  energy: 190,
  manaStones: 3,
});

export interface CityDaylightModePreset {
  readonly id: CityDaylightMode;
  readonly titleFa: string;
  readonly shortLabelFa: string;
  readonly descriptionFa: string;
  readonly synergyAltitudeMode: SkyIslandAltitudeMode;
  readonly synergySatelliteMode: SatelliteIsletsMode;
  readonly fullSynergyLabelFa: string;
  readonly energyBonusRatio: number;
  readonly tradeBonusRatio: number;
  readonly wisdomBonusRatio: number;
  readonly resilienceBonusRatio: number;
  /** Signed mirror/prism clarity delta per tick (negative = wear, positive = recovery). */
  readonly mirrorClarityDeltaPerTick: number;
  /** Sun elevation angle in degrees (diagonal warm sunlight). */
  readonly sunElevationDeg: number;
  /** Sun azimuth angle in degrees around the citadel spire. */
  readonly sunAzimuthDeg: number;
  readonly sunIntensity: number;
  readonly hemiIntensity: number;
  readonly shadowSoftness: number;
  readonly groundBounceStrength: number;
  readonly sunColorHex: string;
  readonly skyColorHex: string;
  readonly groundBounceHex: string;
  readonly beaconTintHex: string;
}

export const CITY_DAYLIGHT_MODE_PRESETS: Readonly<
  Record<CityDaylightMode, CityDaylightModePreset>
> = Object.freeze({
  golden_meridian: Object.freeze({
    id: 'golden_meridian',
    titleFa: 'نیمروز طلایی و بازتاب گرم',
    shortLabelFa: 'نیمروز طلایی',
    descriptionFa: 'تعادل میان نور مایل خورشید، روشنایی دوقطبی آسمان و بازتاب گرم سنگفرش‌ها با فرسایش آرام منشورها.',
    synergyAltitudeMode: 'cloud_trade_lane',
    synergySatelliteMode: 'anchor_quarry_drift',
    fullSynergyLabelFa: 'هم‌افزایی سه‌گانه کاروان طلایی',
    energyBonusRatio: 0.16,
    tradeBonusRatio: 0.14,
    wisdomBonusRatio: 0.06,
    resilienceBonusRatio: 0,
    mirrorClarityDeltaPerTick: -2,
    sunElevationDeg: 46,
    sunAzimuthDeg: 38,
    sunIntensity: 1.15,
    hemiIntensity: 0.68,
    shadowSoftness: 0.62,
    groundBounceStrength: 0.48,
    sunColorHex: '#fff3d6',
    skyColorHex: '#87ceeb',
    groundBounceHex: '#d9b382',
    beaconTintHex: '#fde68a',
  }),
  radiant_zenith: Object.freeze({
    id: 'radiant_zenith',
    titleFa: 'تابش اوج خورشید (آفتاب‌تپش)',
    shortLabelFa: 'اوج خورشید',
    descriptionFa: 'اوج انرژی خورشیدی و روشنایی رصدگاه با بیشترین گرمای منشورها و نیاز بیشتر به پاک‌سازی.',
    synergyAltitudeMode: 'high_aether_harvest',
    synergySatelliteMode: 'solar_relay_array',
    fullSynergyLabelFa: 'هم‌افزایی سه‌گانه خورشید و اتر',
    energyBonusRatio: 0.28,
    tradeBonusRatio: 0,
    wisdomBonusRatio: 0.16,
    resilienceBonusRatio: 0,
    mirrorClarityDeltaPerTick: -5,
    sunElevationDeg: 64,
    sunAzimuthDeg: 18,
    sunIntensity: 1.38,
    hemiIntensity: 0.74,
    shadowSoftness: 0.78,
    groundBounceStrength: 0.56,
    sunColorHex: '#fffbeb',
    skyColorHex: '#7dd3fc',
    groundBounceHex: '#eab308',
    beaconTintHex: '#fef08a',
  }),
  amber_dawn_calm: Object.freeze({
    id: 'amber_dawn_calm',
    titleFa: 'سپیده عنبری و سایه نرم',
    shortLabelFa: 'سپیده عنبری',
    descriptionFa: 'پرتوهای آرام عنبری، سایه‌های بلند و نرم، خنک‌سازی و بازیابی مداوم منشورهای نوری با تقویت آرامش شهر.',
    synergyAltitudeMode: 'low_canopy_shelter',
    synergySatelliteMode: 'statue_sanctuary_ring',
    fullSynergyLabelFa: 'هم‌افزایی سه‌گانه آرامش سپیده',
    energyBonusRatio: 0,
    tradeBonusRatio: 0.1,
    wisdomBonusRatio: 0.08,
    resilienceBonusRatio: 0.16,
    mirrorClarityDeltaPerTick: 4,
    sunElevationDeg: 24,
    sunAzimuthDeg: 68,
    sunIntensity: 0.92,
    hemiIntensity: 0.58,
    shadowSoftness: 0.42,
    groundBounceStrength: 0.4,
    sunColorHex: '#fed7aa',
    skyColorHex: '#93c5fd',
    groundBounceHex: '#c2885c',
    beaconTintHex: '#fdba74',
  }),
});

export const CITY_DAYLIGHT_MODE_ORDER: readonly CityDaylightMode[] = Object.freeze([
  'golden_meridian',
  'radiant_zenith',
  'amber_dawn_calm',
]);

export interface CityDaylightRigOut {
  sunX: number;
  sunY: number;
  sunZ: number;
  sunIntensity: number;
  hemiIntensity: number;
  shadowSoftness: number;
  groundBounceStrength: number;
  sunColorHex: string;
  skyColorHex: string;
  groundBounceHex: string;
  beaconTintHex: string;
  prismSpinRad: number;
  warmGlowFactor: number;
}

export function createCityDaylightRigBuffer(): CityDaylightRigOut {
  const def = CITY_DAYLIGHT_MODE_PRESETS.golden_meridian;
  return {
    sunX: 20,
    sunY: 28,
    sunZ: 16,
    sunIntensity: def.sunIntensity,
    hemiIntensity: def.hemiIntensity,
    shadowSoftness: def.shadowSoftness,
    groundBounceStrength: def.groundBounceStrength,
    sunColorHex: def.sunColorHex,
    skyColorHex: def.skyColorHex,
    groundBounceHex: def.groundBounceHex,
    beaconTintHex: def.beaconTintHex,
    prismSpinRad: 0,
    warmGlowFactor: 0.5,
  };
}

const DEG_TO_RAD = Math.PI / 180;

/**
 * STRICT Zero-Allocation daylight lighting & heliostat kinematics calculation.
 * Mutates `out` in place with zero heap allocations.
 */
export function computeCityDaylightRigInto(
  out: CityDaylightRigOut,
  mode: CityDaylightMode | null | undefined,
  mirrorClarityPercent: number,
  nightIntensity = 0,
  elapsedTimeSeconds = 0,
  reducedMotion = false,
): CityDaylightRigOut {
  const safeMode = resolveDaylightMode(mode);
  const preset = CITY_DAYLIGHT_MODE_PRESETS[safeMode];
  const clarity = clampFinite(mirrorClarityPercent, 0, 100, 100) * 0.01;
  const night = clampFinite(nightIntensity, 0, 1, 0);
  const t = !reducedMotion && Number.isFinite(elapsedTimeSeconds) && elapsedTimeSeconds >= 0
    ? elapsedTimeSeconds
    : 0;

  const driftDeg = reducedMotion ? 0 : Math.sin(t * 0.14) * 5.5;
  const elevRad = preset.sunElevationDeg * DEG_TO_RAD;
  const azimRad = (preset.sunAzimuthDeg + driftDeg) * DEG_TO_RAD;
  const dist = 42;
  const horiz = Math.cos(elevRad) * dist;

  const clarityScale = 0.65 + 0.35 * clarity;
  const duskAttenuation = 1 - night * 0.42;

  out.sunX = Math.cos(azimRad) * horiz;
  out.sunY = Math.sin(elevRad) * dist;
  out.sunZ = Math.sin(azimRad) * horiz;
  out.sunIntensity = preset.sunIntensity * clarityScale * duskAttenuation;
  out.hemiIntensity = preset.hemiIntensity * (0.75 + 0.25 * clarity) * (1 - night * 0.28);
  out.shadowSoftness = preset.shadowSoftness;
  out.groundBounceStrength = preset.groundBounceStrength * clarityScale;
  out.sunColorHex = preset.sunColorHex;
  out.skyColorHex = preset.skyColorHex;
  out.groundBounceHex = preset.groundBounceHex;
  out.beaconTintHex = preset.beaconTintHex;
  out.prismSpinRad = reducedMotion ? 0 : t * 0.16;
  const pulse = reducedMotion ? 0 : Math.sin(t * 0.9) * 0.06;
  out.warmGlowFactor = clampFinite(
    (0.32 + preset.groundBounceStrength * 0.45 + night * 0.24 + pulse) * clarityScale,
    0.15,
    1.25,
    0.5,
  );
  return out;
}

export interface CityDaylightState {
  isConstructed: boolean;
  daylightMode: CityDaylightMode;
  /** Heliostat prism/mirror clarity from 0 to 100 (default 100). */
  mirrorClarityPercent: number;
  constructedAtIso: string | null;
  lastCleanedAtIso: string | null;
  totalCleanings: number;
  ticksElapsed: number;
}

export interface CityDaylightSnapshot {
  isConstructed: boolean;
  isCoreReady: boolean;
  isSatellitesReady: boolean;
  isUnlockedByLevel: boolean;
  canConstructNow: boolean;
  daylightMode: CityDaylightMode;
  modeTitleFa: string;
  modeShortLabelFa: string;
  mirrorClarityPercent: number;
  needsMirrorCleaning: boolean;
  isCriticalClarity: boolean;
  synergyTier: CityDaylightSynergyTier;
  synergyActive: boolean;
  synergyWithCore: boolean;
  synergyWithSatellites: boolean;
  synergyLabelFa: string;
  synergyMultiplier: number;
  /** Always 0 before construction; guaranteed >= 0.6 when constructed (anti soft-lock). */
  efficiencyFactor: number;
  clarityEfficiencyFactor: number;
  coreStabilityCouplingFactor: number;
  satelliteTetherCouplingFactor: number;
  energyBonusRatio: number;
  energyBonusPercent: number;
  tradeBonusRatio: number;
  tradeBonusPercent: number;
  wisdomBonusRatio: number;
  wisdomBonusPercent: number;
  resilienceBonusRatio: number;
  resilienceBonusPercent: number;
  mirrorClarityDeltaPerTick: number;
  sunElevationDeg: number;
  shadowSoftness: number;
  groundBounceStrength: number;
}

export interface CityDaylightConstructionResult<
  TSave extends SkyIslandSaveLike = SkyIslandSaveLike,
> {
  readonly ok: boolean;
  readonly reason:
    | 'constructed'
    | 'already_constructed'
    | 'core_required'
    | 'satellites_required'
    | 'level_locked'
    | 'insufficient_gold'
    | 'insufficient_energy'
    | 'insufficient_mana_stones';
  readonly messageFa: string;
  readonly save: TSave;
  readonly coreState: SkyIslandCoreState;
  readonly daylightState: CityDaylightState;
  readonly deducted: Readonly<SkyIslandResourceCost>;
}

const VALID_DAYLIGHT_MODES: ReadonlySet<CityDaylightMode> = new Set(CITY_DAYLIGHT_MODE_ORDER);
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

function resolveDaylightMode(raw: unknown): CityDaylightMode {
  if (typeof raw === 'string' && VALID_DAYLIGHT_MODES.has(raw as CityDaylightMode)) {
    return raw as CityDaylightMode;
  }
  return 'golden_meridian';
}

export function getCityDaylightStorageKey(saveId: string | null | undefined): string {
  return `${SKY_ISLAND_DAYLIGHT_STORAGE_PREFIX}${sanitizeSaveId(saveId)}`;
}

export function createDefaultCityDaylightState(): CityDaylightState {
  return {
    isConstructed: false,
    daylightMode: 'golden_meridian',
    mirrorClarityPercent: 100,
    constructedAtIso: null,
    lastCleanedAtIso: null,
    totalCleanings: 0,
    ticksElapsed: 0,
  };
}

export function sanitizeCityDaylightState(raw: unknown): CityDaylightState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultCityDaylightState();
  }
  const src = raw as Partial<CityDaylightState>;
  return {
    isConstructed: Boolean(src.isConstructed),
    daylightMode: resolveDaylightMode(src.daylightMode),
    mirrorClarityPercent: Math.round(clampFinite(src.mirrorClarityPercent, 0, 100, 100)),
    constructedAtIso:
      typeof src.constructedAtIso === 'string' && src.constructedAtIso.trim().length > 0
        ? src.constructedAtIso.trim().slice(0, 64)
        : null,
    lastCleanedAtIso:
      typeof src.lastCleanedAtIso === 'string' && src.lastCleanedAtIso.trim().length > 0
        ? src.lastCleanedAtIso.trim().slice(0, 64)
        : null,
    totalCleanings: safeNonNegativeInt(src.totalCleanings, 0),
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

export function loadCityDaylightState(
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
): CityDaylightState {
  const storage = getSafeStorage(storageOverride);
  if (!storage) {
    return createDefaultCityDaylightState();
  }
  try {
    const raw = storage.getItem(getCityDaylightStorageKey(saveId));
    if (!raw) {
      return createDefaultCityDaylightState();
    }
    return sanitizeCityDaylightState(JSON.parse(raw));
  } catch {
    return createDefaultCityDaylightState();
  }
}

export function saveCityDaylightState(
  state: CityDaylightState,
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
  options?: { readonly emitEvent?: boolean },
): CityDaylightState {
  const clean = sanitizeCityDaylightState(state);
  const storage = getSafeStorage(storageOverride);
  if (storage) {
    try {
      storage.setItem(getCityDaylightStorageKey(saveId), JSON.stringify(clean));
    } catch {
      // Ignore quota errors gracefully
    }
  }
  if (options?.emitEvent !== false && typeof window !== 'undefined') {
    try {
      window.dispatchEvent(
        new CustomEvent(SKY_ISLAND_STATE_CHANGE_EVENT, {
          detail: { saveId: sanitizeSaveId(saveId), districtId: SKY_ISLAND_DAYLIGHT_DISTRICT_ID },
        }),
      );
    } catch {
      // Ignore event dispatch failures in non-DOM runtimes
    }
  }
  return clean;
}

export function clearCityDaylightState(
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
): void {
  const storage = getSafeStorage(storageOverride);
  if (!storage) return;
  try {
    storage.removeItem(getCityDaylightStorageKey(saveId));
  } catch {
    // Ignore storage removal errors
  }
}

/**
 * Atomic construction of «نورپردازی روز روشن و گرم» (`city_daylight_rig`).
 * - Requires BOTH Phase 131 core (`aether_citadel_core`) AND Phase 132 (`satellite_islets_cluster`).
 * - Preserves `schemaVersion: 2` and all unrelated save fields.
 * - Rejects duplicate builds, prerequisite/level locks, or insufficient resources with ZERO partial mutation.
 */
export function constructCityDaylight<TSave extends SkyIslandSaveLike>(
  save: TSave,
  existingCoreState?: SkyIslandCoreState | null,
  existingSatelliteState?: SatelliteIsletsState | null,
  existingDaylightState?: CityDaylightState | null,
  options?: { readonly nowIso?: string },
): CityDaylightConstructionResult<TSave> {
  const coreState = sanitizeSkyIslandCoreState(existingCoreState ?? save?.skyIslandCore);
  const satState = sanitizeSatelliteIsletsState(existingSatelliteState);
  const daylightState = sanitizeCityDaylightState(existingDaylightState);
  const zeroCost: SkyIslandResourceCost = Object.freeze({ gold: 0, energy: 0, manaStones: 0 });

  const hasSatBuilt =
    satState.isConstructed || coreState.builtDistrictIds.includes(SKY_ISLAND_SATELLITE_DISTRICT_ID);

  if (
    daylightState.isConstructed ||
    coreState.builtDistrictIds.includes(SKY_ISLAND_DAYLIGHT_DISTRICT_ID)
  ) {
    const syncedDaylight: CityDaylightState = daylightState.isConstructed
      ? daylightState
      : { ...daylightState, isConstructed: true };
    return {
      ok: false,
      reason: 'already_constructed',
      messageFa: 'سامانه نورپردازی روز روشن و گرم پیش‌تر بر فراز سیتادل فعال شده است.',
      save,
      coreState,
      daylightState: syncedDaylight,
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
      daylightState,
      deducted: zeroCost,
    };
  }

  if (!hasSatBuilt) {
    return {
      ok: false,
      reason: 'satellites_required',
      messageFa: 'برای برپایی نورپردازی روز روشن، ابتدا جزایر اقماری و صخره‌های معلق (مرحله ۲) را مستقر کنید.',
      save,
      coreState,
      daylightState,
      deducted: zeroCost,
    };
  }

  const mainHouseLevel = resolveMainHouseLevel(save);
  if (mainHouseLevel < SKY_ISLAND_DAYLIGHT_MIN_MAIN_HOUSE_LEVEL) {
    return {
      ok: false,
      reason: 'level_locked',
      messageFa: `برای فعال‌سازی نورپردازی روز روشن، خانه اصلی باید دست‌کم در سطح ${SKY_ISLAND_DAYLIGHT_MIN_MAIN_HOUSE_LEVEL.toLocaleString('fa-IR')} باشد.`,
      save,
      coreState,
      daylightState,
      deducted: zeroCost,
    };
  }

  const availableGold = resolveGold(save);
  if (availableGold < SKY_ISLAND_DAYLIGHT_COST.gold) {
    return {
      ok: false,
      reason: 'insufficient_gold',
      messageFa: `طلای خزانه کافی نیست (نیاز: ${SKY_ISLAND_DAYLIGHT_COST.gold.toLocaleString('fa-IR')} طلا).`,
      save,
      coreState,
      daylightState,
      deducted: zeroCost,
    };
  }

  const availableEnergy = resolveEnergy(save);
  if (availableEnergy < SKY_ISLAND_DAYLIGHT_COST.energy) {
    return {
      ok: false,
      reason: 'insufficient_energy',
      messageFa: `انرژی سیاره کافی نیست (نیاز: ${SKY_ISLAND_DAYLIGHT_COST.energy.toLocaleString('fa-IR')} انرژی).`,
      save,
      coreState,
      daylightState,
      deducted: zeroCost,
    };
  }

  const availableManaStones = resolveManaStones(save);
  if (availableManaStones < SKY_ISLAND_DAYLIGHT_COST.manaStones) {
    return {
      ok: false,
      reason: 'insufficient_mana_stones',
      messageFa: `سنگ مانا کافی نیست (نیاز: ${SKY_ISLAND_DAYLIGHT_COST.manaStones.toLocaleString('fa-IR')} سنگ مانا).`,
      save,
      coreState,
      daylightState,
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

  const nextCoreState: SkyIslandCoreState = {
    ...coreState,
    builtDistrictIds: Array.from(nextBuiltSet),
  };

  const nextDaylightState: CityDaylightState = {
    ...daylightState,
    isConstructed: true,
    mirrorClarityPercent: 100,
    constructedAtIso: nowIso,
  };

  const nextGold = Math.max(0, availableGold - SKY_ISLAND_DAYLIGHT_COST.gold);
  const nextEnergy = Math.max(0, availableEnergy - SKY_ISLAND_DAYLIGHT_COST.energy);
  const nextManaStones = Math.max(0, availableManaStones - SKY_ISLAND_DAYLIGHT_COST.manaStones);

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
    messageFa: 'سامانه نورپردازی روز روشن و گرم با موفقیت بر فراز سیتادل روشن شد!',
    save: nextSave,
    coreState: nextCoreState,
    daylightState: nextDaylightState,
    deducted: SKY_ISLAND_DAYLIGHT_COST,
  };
}

export function setCityDaylightMode(
  state: CityDaylightState | null | undefined,
  mode: CityDaylightMode,
): CityDaylightState {
  const clean = sanitizeCityDaylightState(state);
  const safeMode = resolveDaylightMode(mode);
  if (clean.daylightMode === safeMode) {
    return clean;
  }
  return {
    ...clean,
    daylightMode: safeMode,
  };
}

export function cleanDaylightMirrors(
  state: CityDaylightState | null | undefined,
  options?: { readonly nowIso?: string },
): CityDaylightState {
  const clean = sanitizeCityDaylightState(state);
  if (!clean.isConstructed) {
    return clean;
  }
  const nowIso =
    typeof options?.nowIso === 'string' && options.nowIso.trim().length > 0
      ? options.nowIso.trim()
      : new Date().toISOString();
  return {
    ...clean,
    mirrorClarityPercent: 100,
    lastCleanedAtIso: nowIso,
    totalCleanings: clean.totalCleanings + 1,
  };
}

export function advanceCityDaylightTick(
  state: CityDaylightState | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
): CityDaylightState {
  const clean = sanitizeCityDaylightState(state);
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
  const preset = CITY_DAYLIGHT_MODE_PRESETS[clean.daylightMode];
  const nextClarity = Math.round(
    clampFinite(clean.mirrorClarityPercent + preset.mirrorClarityDeltaPerTick, 0, 100, 100),
  );
  return {
    ...clean,
    mirrorClarityPercent: nextClarity,
    ticksElapsed: clean.ticksElapsed + 1,
  };
}

export function createCityDaylightSnapshotBuffer(): CityDaylightSnapshot {
  const def = CITY_DAYLIGHT_MODE_PRESETS.golden_meridian;
  return {
    isConstructed: false,
    isCoreReady: false,
    isSatellitesReady: false,
    isUnlockedByLevel: false,
    canConstructNow: false,
    daylightMode: def.id,
    modeTitleFa: def.titleFa,
    modeShortLabelFa: def.shortLabelFa,
    mirrorClarityPercent: 100,
    needsMirrorCleaning: false,
    isCriticalClarity: false,
    synergyTier: 'none',
    synergyActive: false,
    synergyWithCore: false,
    synergyWithSatellites: false,
    synergyLabelFa: def.fullSynergyLabelFa,
    synergyMultiplier: 1,
    efficiencyFactor: 0,
    clarityEfficiencyFactor: 1,
    coreStabilityCouplingFactor: 1,
    satelliteTetherCouplingFactor: 1,
    energyBonusRatio: 0,
    energyBonusPercent: 0,
    tradeBonusRatio: 0,
    tradeBonusPercent: 0,
    wisdomBonusRatio: 0,
    wisdomBonusPercent: 0,
    resilienceBonusRatio: 0,
    resilienceBonusPercent: 0,
    mirrorClarityDeltaPerTick: 0,
    sunElevationDeg: def.sunElevationDeg,
    shadowSoftness: def.shadowSoftness,
    groundBounceStrength: def.groundBounceStrength,
  };
}

/**
 * STRICT Zero-Allocation snapshot computation for Phase 133.
 * Mutates `out` in place with zero heap allocations.
 */
export function computeCityDaylightSnapshotInto(
  out: CityDaylightSnapshot,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
): CityDaylightSnapshot {
  const mainHouseLevel = resolveMainHouseLevel(save);
  const srcCore = coreState ?? save?.skyIslandCore ?? null;

  let isCoreReady = false;
  let coreAltitude: SkyIslandAltitudeMode = 'cloud_trade_lane';
  let coreStability = 100;
  let hasSatInCoreList = false;
  let hasDaylightInCoreList = false;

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

  let isConstructed = hasDaylightInCoreList;
  let daylightMode: CityDaylightMode = 'golden_meridian';
  let clarity = 100;

  if (daylightState && typeof daylightState === 'object') {
    if (daylightState.isConstructed) {
      isConstructed = true;
    }
    daylightMode = resolveDaylightMode(daylightState.daylightMode);
    clarity = Math.round(clampFinite(daylightState.mirrorClarityPercent, 0, 100, 100));
  }

  const preset = CITY_DAYLIGHT_MODE_PRESETS[daylightMode];
  const isUnlockedByLevel = mainHouseLevel >= SKY_ISLAND_DAYLIGHT_MIN_MAIN_HOUSE_LEVEL;
  const hasResources =
    resolveGold(save) >= SKY_ISLAND_DAYLIGHT_COST.gold &&
    resolveEnergy(save) >= SKY_ISLAND_DAYLIGHT_COST.energy &&
    resolveManaStones(save) >= SKY_ISLAND_DAYLIGHT_COST.manaStones;

  out.isConstructed = isConstructed && isCoreReady && isSatellitesReady;
  out.isCoreReady = isCoreReady;
  out.isSatellitesReady = isSatellitesReady;
  out.isUnlockedByLevel = isUnlockedByLevel;
  out.canConstructNow =
    !out.isConstructed && isCoreReady && isSatellitesReady && isUnlockedByLevel && hasResources;
  out.daylightMode = daylightMode;
  out.modeTitleFa = preset.titleFa;
  out.modeShortLabelFa = preset.shortLabelFa;
  out.mirrorClarityPercent = clarity;
  out.sunElevationDeg = preset.sunElevationDeg;
  out.shadowSoftness = preset.shadowSoftness;
  out.groundBounceStrength = preset.groundBounceStrength;

  if (!out.isConstructed) {
    out.needsMirrorCleaning = false;
    out.isCriticalClarity = false;
    out.synergyTier = 'none';
    out.synergyActive = false;
    out.synergyWithCore = false;
    out.synergyWithSatellites = false;
    out.synergyLabelFa = preset.fullSynergyLabelFa;
    out.synergyMultiplier = 1;
    out.efficiencyFactor = 0;
    out.clarityEfficiencyFactor = 1;
    out.coreStabilityCouplingFactor = 1;
    out.satelliteTetherCouplingFactor = 1;
    out.energyBonusRatio = 0;
    out.energyBonusPercent = 0;
    out.tradeBonusRatio = 0;
    out.tradeBonusPercent = 0;
    out.wisdomBonusRatio = 0;
    out.wisdomBonusPercent = 0;
    out.resilienceBonusRatio = 0;
    out.resilienceBonusPercent = 0;
    out.mirrorClarityDeltaPerTick = 0;
    return out;
  }

  const floor = SKY_ISLAND_DAYLIGHT_MIN_EFFICIENCY_FLOOR;
  const clarityEff = clampFinite(floor + (1 - floor) * (clarity * 0.01), floor, 1, 1);
  const coreCoupling = clampFinite(floor + (1 - floor) * (coreStability * 0.01), floor, 1, 1);
  const satCoupling = clampFinite(floor + (1 - floor) * (satTether * 0.01), floor, 1, 1);
  // Weighted triple coupling strictly clamped to [0.6, 1.0] (zero soft-lock even at 0%/0%/0%)
  const combinedEff = clampFinite(
    clarityEff * 0.55 + coreCoupling * 0.25 + satCoupling * 0.2,
    floor,
    1,
    1,
  );

  const synergyWithCore = coreAltitude === preset.synergyAltitudeMode;
  const synergyWithSatellites = satMode === preset.synergySatelliteMode;

  let synergyTier: CityDaylightSynergyTier = 'none';
  let synergyMultiplier = 1;
  let synergyLabelFa = preset.fullSynergyLabelFa;

  if (synergyWithCore && synergyWithSatellites) {
    synergyTier = 'full';
    synergyMultiplier = SKY_ISLAND_DAYLIGHT_FULL_SYNERGY_MULTIPLIER;
    synergyLabelFa = preset.fullSynergyLabelFa;
  } else if (synergyWithCore) {
    synergyTier = 'partial';
    synergyMultiplier = SKY_ISLAND_DAYLIGHT_PARTIAL_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی دوگانه با لنگرگاه اتر';
  } else if (synergyWithSatellites) {
    synergyTier = 'partial';
    synergyMultiplier = SKY_ISLAND_DAYLIGHT_PARTIAL_SYNERGY_MULTIPLIER;
    synergyLabelFa = 'هم‌افزایی دوگانه با جزایر اقماری';
  }

  const totalFactor = combinedEff * synergyMultiplier;
  const energyRatio = preset.energyBonusRatio * totalFactor;
  const tradeRatio = preset.tradeBonusRatio * totalFactor;
  const wisdomRatio = preset.wisdomBonusRatio * totalFactor;
  const resilienceRatio = preset.resilienceBonusRatio * totalFactor;

  out.needsMirrorCleaning = clarity < 100;
  out.isCriticalClarity = clarity <= SKY_ISLAND_STABILITY_WARNING_THRESHOLD;
  out.synergyTier = synergyTier;
  out.synergyActive = synergyTier !== 'none';
  out.synergyWithCore = synergyWithCore;
  out.synergyWithSatellites = synergyWithSatellites;
  out.synergyLabelFa = synergyLabelFa;
  out.synergyMultiplier = synergyMultiplier;
  out.efficiencyFactor = combinedEff;
  out.clarityEfficiencyFactor = clarityEff;
  out.coreStabilityCouplingFactor = coreCoupling;
  out.satelliteTetherCouplingFactor = satCoupling;
  out.energyBonusRatio = energyRatio;
  out.energyBonusPercent = Math.round(energyRatio * 100);
  out.tradeBonusRatio = tradeRatio;
  out.tradeBonusPercent = Math.round(tradeRatio * 100);
  out.wisdomBonusRatio = wisdomRatio;
  out.wisdomBonusPercent = Math.round(wisdomRatio * 100);
  out.resilienceBonusRatio = resilienceRatio;
  out.resilienceBonusPercent = Math.round(resilienceRatio * 100);
  out.mirrorClarityDeltaPerTick = preset.mirrorClarityDeltaPerTick;
  return out;
}

export function computeCityDaylightSnapshot(
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
): CityDaylightSnapshot {
  return computeCityDaylightSnapshotInto(
    createCityDaylightSnapshotBuffer(),
    save,
    coreState,
    satelliteState,
    daylightState,
  );
}

// Reusable scratch buffer for synchronous scalar bonus helpers (zero per-call alloc)
const _daylightBonusScratch = createCityDaylightSnapshotBuffer();

function applyRatioBonusSafely(baseValue: number, ratio: number): number {
  const safeBase = safeNonNegativeFinite(baseValue, 0);
  if (safeBase === 0) return 0;
  const safeRatio = clampFinite(ratio, 0, 2, 0);
  return safeBase * (1 + safeRatio);
}

export function applyCityDaylightEnergyBonus(
  baseEnergy: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
): number {
  const snap = computeCityDaylightSnapshotInto(
    _daylightBonusScratch,
    save,
    coreState,
    satelliteState,
    daylightState,
  );
  return applyRatioBonusSafely(baseEnergy, snap.isConstructed ? snap.energyBonusRatio : 0);
}

export function applyCityDaylightTradeBonus(
  baseTradeGold: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
): number {
  const snap = computeCityDaylightSnapshotInto(
    _daylightBonusScratch,
    save,
    coreState,
    satelliteState,
    daylightState,
  );
  return applyRatioBonusSafely(baseTradeGold, snap.isConstructed ? snap.tradeBonusRatio : 0);
}

export function applyCityDaylightWisdomBonus(
  baseWisdom: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
  daylightState?: CityDaylightState | null,
): number {
  const snap = computeCityDaylightSnapshotInto(
    _daylightBonusScratch,
    save,
    coreState,
    satelliteState,
    daylightState,
  );
  return applyRatioBonusSafely(baseWisdom, snap.isConstructed ? snap.wisdomBonusRatio : 0);
}

export interface CityDaylightRenderGuardInput {
  readonly isCoreConstructed: boolean;
  readonly isSatellitesConstructed: boolean;
  readonly isDaylightConstructed: boolean;
  readonly mainHouseLevel?: number | null;
  readonly isHellModeActive?: boolean;
  readonly isUnderwater?: boolean;
}

/**
 * Ensures 0 extra Draw Calls before Phases 131/132/133 are constructed, at Lv.1, or in Hell / Underwater.
 */
export function shouldRenderCityDaylight3D(input: CityDaylightRenderGuardInput): boolean {
  if (
    !input ||
    !input.isCoreConstructed ||
    !input.isSatellitesConstructed ||
    !input.isDaylightConstructed
  ) {
    return false;
  }
  if (input.isHellModeActive || input.isUnderwater) return false;
  const safeLevel = clampFinite(input.mainHouseLevel, 1, 999, 1);
  return safeLevel >= SKY_ISLAND_DAYLIGHT_MIN_MAIN_HOUSE_LEVEL;
}
