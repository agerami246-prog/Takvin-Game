/**
 * @file satelliteIsletsInstancer.ts
 * @description Pure, deterministic, Zero-Allocation engine for Roadmap 4
 * «شهر جزیره شناور / Sky Island Civilization» — Phase 2/50 (Global Phase 132/200, 66.0%).
 *
 * Aligns 100% with `docs/roadmaps/04-floating-city.md` (Wave 1, Phase 2: `satelliteIsletsInstancer.ts`):
 * «جزایر اقماری و صخره‌های معلق» — تولید جزایر کوچک اطراف شهر (محل پنل‌های خورشیدی و مجسمه‌ها)
 * و سنگ‌های شناور با نوسان ملایم.
 *
 * Architectural Guarantees:
 * - Zero side effects on import; zero mandatory window/document/WebGL dependencies.
 * - Isolated under `src/utils/skyIsland/` (lazy `feature-sky-island` chunk; 0 impact on `index-*.js`).
 * - Strict `schemaVersion: 2` preservation and `saveId`-scoped storage isolation.
 * - Backward-compatible with Phase 131 saves (missing satellite state hydrates cleanly as unbuilt).
 * - Anti soft-lock guarantee: efficiency factor never drops below `0.6` when constructed.
 * - Strict Zero-Allocation hot path via `computeSatelliteIsletsSnapshotInto` and
 *   `computeSatelliteIsletTransformInto`.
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

export const SKY_ISLAND_SATELLITE_DISTRICT_ID = 'satellite_islets_cluster' as const;
export const SKY_ISLAND_SATELLITE_STORAGE_PREFIX = 'takvin_sky_island_satellites_v1_' as const;
export const SKY_ISLAND_SATELLITE_MIN_MAIN_HOUSE_LEVEL = SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL;
export const SKY_ISLAND_SATELLITE_MIN_EFFICIENCY_FLOOR = SKY_ISLAND_MIN_EFFICIENCY_FLOOR;
export const SKY_ISLAND_SATELLITE_SYNERGY_MULTIPLIER = 1.3 as const;

export type SatelliteIsletsMode =
  | 'solar_relay_array'
  | 'statue_sanctuary_ring'
  | 'anchor_quarry_drift';

export const SKY_ISLAND_SATELLITE_COST: Readonly<SkyIslandResourceCost> = Object.freeze({
  gold: 360,
  energy: 210,
  manaStones: 3,
});

export interface SatelliteIsletsModePreset {
  readonly id: SatelliteIsletsMode;
  readonly titleFa: string;
  readonly shortLabelFa: string;
  readonly descriptionFa: string;
  readonly synergyAltitudeMode: SkyIslandAltitudeMode;
  readonly synergyLabelFa: string;
  readonly energyBonusRatio: number;
  readonly tradeBonusRatio: number;
  readonly wisdomBonusRatio: number;
  readonly resilienceBonusRatio: number;
  /** Signed tether integrity delta per tick (negative = wear, positive = recovery). */
  readonly tetherDeltaPerTick: number;
  readonly tintHex: string;
}

export const SATELLITE_ISLETS_MODE_PRESETS: Readonly<
  Record<SatelliteIsletsMode, SatelliteIsletsModePreset>
> = Object.freeze({
  solar_relay_array: Object.freeze({
    id: 'solar_relay_array',
    titleFa: 'آرایه پنل‌های خورشیدی جزایر',
    shortLabelFa: 'آرایه خورشیدی',
    descriptionFa: 'تمرکز روی جذب نور خورشید و تقویت انرژی شهر با فرسایش گرمایی آرام لنگرها.',
    synergyAltitudeMode: 'high_aether_harvest',
    synergyLabelFa: 'هم‌افزایی خورشید و اتر',
    energyBonusRatio: 0.2,
    tradeBonusRatio: 0,
    wisdomBonusRatio: 0.06,
    resilienceBonusRatio: 0,
    tetherDeltaPerTick: -3,
    tintHex: '#e0f2fe',
  }),
  statue_sanctuary_ring: Object.freeze({
    id: 'statue_sanctuary_ring',
    titleFa: 'حلقه تندیس‌ها و آرامش آسمان',
    shortLabelFa: 'تالار تندیس‌ها',
    descriptionFa: 'تقویت آرامش، شکوه فرهنگی و بازیابی پیوسته مهار سنگ‌های معلق بدون فشار بر شبکه.',
    synergyAltitudeMode: 'low_canopy_shelter',
    synergyLabelFa: 'هم‌افزایی پناهگاه و تندیس',
    energyBonusRatio: 0,
    tradeBonusRatio: 0,
    wisdomBonusRatio: 0.12,
    resilienceBonusRatio: 0.14,
    tetherDeltaPerTick: 3,
    tintHex: '#ecfdf5',
  }),
  anchor_quarry_drift: Object.freeze({
    id: 'anchor_quarry_drift',
    titleFa: 'معدن صخره‌های معلق و ترابری',
    shortLabelFa: 'ترابری صخره‌ای',
    descriptionFa: 'شتاب‌دهی به دادوستد آسمانی و انتقال سریع مصالح میان جزایر با فرسایش بیشتر مهارها.',
    synergyAltitudeMode: 'cloud_trade_lane',
    synergyLabelFa: 'هم‌افزایی کاروان و اقماری',
    energyBonusRatio: 0.08,
    tradeBonusRatio: 0.22,
    wisdomBonusRatio: 0,
    resilienceBonusRatio: 0,
    tetherDeltaPerTick: -4,
    tintHex: '#fef3c7',
  }),
});

export const SATELLITE_ISLETS_MODE_ORDER: readonly SatelliteIsletsMode[] = Object.freeze([
  'solar_relay_array',
  'statue_sanctuary_ring',
  'anchor_quarry_drift',
]);

export interface SatelliteIsletAnchorSpec {
  readonly index: number;
  readonly baseAngleRad: number;
  readonly orbitRadius: number;
  readonly baseElevationOffset: number;
  readonly scale: number;
  readonly bobAmplitude: number;
  readonly bobFrequency: number;
  readonly orbitSpeedRadPerSec: number;
  readonly propKind: 'solar' | 'statue' | 'quarry';
}

/**
 * Deterministic low-poly orbiting satellite islets surrounding the main floating citadel.
 * Used identically by `SkyIslandCitadel3D.tsx` InstancedMesh and headless unit tests.
 */
export const SATELLITE_ISLET_ANCHORS: readonly SatelliteIsletAnchorSpec[] = Object.freeze([
  Object.freeze({
    index: 0,
    baseAngleRad: 0.25,
    orbitRadius: 34.0,
    baseElevationOffset: 3.2,
    scale: 1.05,
    bobAmplitude: 1.15,
    bobFrequency: 0.62,
    orbitSpeedRadPerSec: 0.032,
    propKind: 'solar',
  }),
  Object.freeze({
    index: 1,
    baseAngleRad: 1.32,
    orbitRadius: 38.5,
    baseElevationOffset: -2.4,
    scale: 0.92,
    bobAmplitude: 1.35,
    bobFrequency: 0.54,
    orbitSpeedRadPerSec: 0.028,
    propKind: 'statue',
  }),
  Object.freeze({
    index: 2,
    baseAngleRad: 2.38,
    orbitRadius: 35.5,
    baseElevationOffset: 5.0,
    scale: 1.12,
    bobAmplitude: 0.95,
    bobFrequency: 0.71,
    orbitSpeedRadPerSec: 0.035,
    propKind: 'quarry',
  }),
  Object.freeze({
    index: 3,
    baseAngleRad: 3.42,
    orbitRadius: 40.0,
    baseElevationOffset: -0.8,
    scale: 0.88,
    bobAmplitude: 1.25,
    bobFrequency: 0.58,
    orbitSpeedRadPerSec: 0.03,
    propKind: 'solar',
  }),
  Object.freeze({
    index: 4,
    baseAngleRad: 4.46,
    orbitRadius: 36.2,
    baseElevationOffset: 4.1,
    scale: 0.98,
    bobAmplitude: 1.08,
    bobFrequency: 0.67,
    orbitSpeedRadPerSec: 0.033,
    propKind: 'statue',
  }),
  Object.freeze({
    index: 5,
    baseAngleRad: 5.51,
    orbitRadius: 39.2,
    baseElevationOffset: -3.1,
    scale: 0.84,
    bobAmplitude: 1.4,
    bobFrequency: 0.51,
    orbitSpeedRadPerSec: 0.027,
    propKind: 'quarry',
  }),
]);

export interface SatelliteIsletTransformOut {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
}

export function createSatelliteIsletTransformBuffer(): SatelliteIsletTransformOut {
  return { x: 0, y: 0, z: 0, rotY: 0, scale: 1 };
}

/**
 * STRICT Zero-Allocation transform computation for a single orbiting satellite islet.
 */
export function computeSatelliteIsletTransformInto(
  out: SatelliteIsletTransformOut,
  anchorIndex: number,
  elapsedTimeSeconds: number,
  reducedMotion = false,
): SatelliteIsletTransformOut {
  const safeIdx =
    Number.isFinite(anchorIndex) && anchorIndex >= 0
      ? Math.floor(anchorIndex) % SATELLITE_ISLET_ANCHORS.length
      : 0;
  const spec = SATELLITE_ISLET_ANCHORS[safeIdx];
  const t = !reducedMotion && Number.isFinite(elapsedTimeSeconds) && elapsedTimeSeconds >= 0
    ? elapsedTimeSeconds
    : 0;

  const angle = spec.baseAngleRad + t * spec.orbitSpeedRadPerSec;
  const bobY = reducedMotion ? 0 : Math.sin(t * spec.bobFrequency + spec.index * 1.17) * spec.bobAmplitude;

  out.x = Math.cos(angle) * spec.orbitRadius;
  out.y = spec.baseElevationOffset + bobY;
  out.z = Math.sin(angle) * spec.orbitRadius;
  out.rotY = -angle + 0.5;
  out.scale = spec.scale;
  return out;
}

export function getSatelliteIsletCountForQuality(
  graphicsQuality: 'low' | 'medium' | 'high' | undefined,
  thermalPresetId: 'ultra_cool' | 'balanced' | 'high_quality' | undefined,
): number {
  if (thermalPresetId === 'ultra_cool' || graphicsQuality === 'low') {
    return 4;
  }
  if (graphicsQuality === 'medium') {
    return 5;
  }
  return SATELLITE_ISLET_ANCHORS.length;
}

export interface SatelliteIsletsState {
  isConstructed: boolean;
  clusterMode: SatelliteIsletsMode;
  /** Anchor tether integrity from 0 to 100 (default 100). */
  tetherIntegrityPercent: number;
  constructedAtIso: string | null;
  lastTetherRestoredAtIso: string | null;
  totalRestorations: number;
  ticksElapsed: number;
}

export interface SatelliteIsletsSnapshot {
  isConstructed: boolean;
  isCoreReady: boolean;
  isUnlockedByLevel: boolean;
  canConstructNow: boolean;
  clusterMode: SatelliteIsletsMode;
  modeTitleFa: string;
  modeShortLabelFa: string;
  tetherIntegrityPercent: number;
  needsTetherMaintenance: boolean;
  isCriticalTether: boolean;
  /** True when `clusterMode` matches its harmonious Phase 131 `altitudeMode`. */
  synergyActive: boolean;
  synergyLabelFa: string;
  synergyMultiplier: number;
  /** Always 0 before construction; guaranteed >= 0.6 when constructed (anti soft-lock). */
  efficiencyFactor: number;
  coreStabilityCouplingFactor: number;
  tetherEfficiencyFactor: number;
  energyBonusRatio: number;
  energyBonusPercent: number;
  tradeBonusRatio: number;
  tradeBonusPercent: number;
  wisdomBonusRatio: number;
  wisdomBonusPercent: number;
  resilienceBonusRatio: number;
  resilienceBonusPercent: number;
  tetherDeltaPerTick: number;
  activeIsletCount: number;
}

export interface SatelliteIsletsConstructionResult<
  TSave extends SkyIslandSaveLike = SkyIslandSaveLike,
> {
  readonly ok: boolean;
  readonly reason:
    | 'constructed'
    | 'already_constructed'
    | 'core_required'
    | 'level_locked'
    | 'insufficient_gold'
    | 'insufficient_energy'
    | 'insufficient_mana_stones';
  readonly messageFa: string;
  readonly save: TSave;
  readonly coreState: SkyIslandCoreState;
  readonly satelliteState: SatelliteIsletsState;
  readonly deducted: Readonly<SkyIslandResourceCost>;
}

const VALID_CLUSTER_MODES: ReadonlySet<SatelliteIsletsMode> = new Set(
  SATELLITE_ISLETS_MODE_ORDER,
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

function resolveClusterMode(raw: unknown): SatelliteIsletsMode {
  if (typeof raw === 'string' && VALID_CLUSTER_MODES.has(raw as SatelliteIsletsMode)) {
    return raw as SatelliteIsletsMode;
  }
  return 'solar_relay_array';
}

export function getSatelliteIsletsStorageKey(saveId: string | null | undefined): string {
  return `${SKY_ISLAND_SATELLITE_STORAGE_PREFIX}${sanitizeSaveId(saveId)}`;
}

export function createDefaultSatelliteIsletsState(): SatelliteIsletsState {
  return {
    isConstructed: false,
    clusterMode: 'solar_relay_array',
    tetherIntegrityPercent: 100,
    constructedAtIso: null,
    lastTetherRestoredAtIso: null,
    totalRestorations: 0,
    ticksElapsed: 0,
  };
}

export function sanitizeSatelliteIsletsState(raw: unknown): SatelliteIsletsState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultSatelliteIsletsState();
  }
  const src = raw as Partial<SatelliteIsletsState>;
  return {
    isConstructed: Boolean(src.isConstructed),
    clusterMode: resolveClusterMode(src.clusterMode),
    tetherIntegrityPercent: Math.round(clampFinite(src.tetherIntegrityPercent, 0, 100, 100)),
    constructedAtIso:
      typeof src.constructedAtIso === 'string' && src.constructedAtIso.trim().length > 0
        ? src.constructedAtIso.trim().slice(0, 64)
        : null,
    lastTetherRestoredAtIso:
      typeof src.lastTetherRestoredAtIso === 'string' && src.lastTetherRestoredAtIso.trim().length > 0
        ? src.lastTetherRestoredAtIso.trim().slice(0, 64)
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

export function loadSatelliteIsletsState(
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
): SatelliteIsletsState {
  const storage = getSafeStorage(storageOverride);
  if (!storage) {
    return createDefaultSatelliteIsletsState();
  }
  try {
    const raw = storage.getItem(getSatelliteIsletsStorageKey(saveId));
    if (!raw) {
      return createDefaultSatelliteIsletsState();
    }
    return sanitizeSatelliteIsletsState(JSON.parse(raw));
  } catch {
    return createDefaultSatelliteIsletsState();
  }
}

export function saveSatelliteIsletsState(
  state: SatelliteIsletsState,
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
  options?: { readonly emitEvent?: boolean },
): SatelliteIsletsState {
  const clean = sanitizeSatelliteIsletsState(state);
  const storage = getSafeStorage(storageOverride);
  if (storage) {
    try {
      storage.setItem(getSatelliteIsletsStorageKey(saveId), JSON.stringify(clean));
    } catch {
      // Ignore quota errors gracefully
    }
  }
  if (options?.emitEvent !== false && typeof window !== 'undefined') {
    try {
      window.dispatchEvent(
        new CustomEvent(SKY_ISLAND_STATE_CHANGE_EVENT, {
          detail: { saveId: sanitizeSaveId(saveId), districtId: SKY_ISLAND_SATELLITE_DISTRICT_ID },
        }),
      );
    } catch {
      // Ignore event dispatch failures in non-DOM runtimes
    }
  }
  return clean;
}

export function clearSatelliteIsletsState(
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
): void {
  const storage = getSafeStorage(storageOverride);
  if (!storage) return;
  try {
    storage.removeItem(getSatelliteIsletsStorageKey(saveId));
  } catch {
    // Ignore storage removal errors
  }
}

/**
 * Atomic construction of «جزایر اقماری و صخره‌های معلق» (`satellite_islets_cluster`).
 * - Requires Phase 131 core (`aether_citadel_core`) to be constructed first.
 * - Preserves `schemaVersion: 2` and all unrelated save fields.
 * - Rejects duplicate builds, level locks, or insufficient resources with ZERO partial mutation.
 */
export function constructSatelliteIslets<TSave extends SkyIslandSaveLike>(
  save: TSave,
  existingCoreState?: SkyIslandCoreState | null,
  existingSatelliteState?: SatelliteIsletsState | null,
  options?: { readonly nowIso?: string },
): SatelliteIsletsConstructionResult<TSave> {
  const coreState = sanitizeSkyIslandCoreState(existingCoreState ?? save?.skyIslandCore);
  const satState = sanitizeSatelliteIsletsState(existingSatelliteState);
  const zeroCost: SkyIslandResourceCost = Object.freeze({ gold: 0, energy: 0, manaStones: 0 });

  if (satState.isConstructed || coreState.builtDistrictIds.includes(SKY_ISLAND_SATELLITE_DISTRICT_ID)) {
    const syncedSat: SatelliteIsletsState = satState.isConstructed
      ? satState
      : { ...satState, isConstructed: true };
    return {
      ok: false,
      reason: 'already_constructed',
      messageFa: 'جزایر اقماری و صخره‌های معلق پیش‌تر پیرامون سیتادل مستقر شده‌اند.',
      save,
      coreState,
      satelliteState: syncedSat,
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
      satelliteState: satState,
      deducted: zeroCost,
    };
  }

  const mainHouseLevel = resolveMainHouseLevel(save);
  if (mainHouseLevel < SKY_ISLAND_SATELLITE_MIN_MAIN_HOUSE_LEVEL) {
    return {
      ok: false,
      reason: 'level_locked',
      messageFa: `برای استقرار جزایر اقماری، خانه اصلی باید دست‌کم در سطح ${SKY_ISLAND_SATELLITE_MIN_MAIN_HOUSE_LEVEL.toLocaleString('fa-IR')} باشد.`,
      save,
      coreState,
      satelliteState: satState,
      deducted: zeroCost,
    };
  }

  const availableGold = resolveGold(save);
  if (availableGold < SKY_ISLAND_SATELLITE_COST.gold) {
    return {
      ok: false,
      reason: 'insufficient_gold',
      messageFa: `طلای خزانه کافی نیست (نیاز: ${SKY_ISLAND_SATELLITE_COST.gold.toLocaleString('fa-IR')} طلا).`,
      save,
      coreState,
      satelliteState: satState,
      deducted: zeroCost,
    };
  }

  const availableEnergy = resolveEnergy(save);
  if (availableEnergy < SKY_ISLAND_SATELLITE_COST.energy) {
    return {
      ok: false,
      reason: 'insufficient_energy',
      messageFa: `انرژی سیاره کافی نیست (نیاز: ${SKY_ISLAND_SATELLITE_COST.energy.toLocaleString('fa-IR')} انرژی).`,
      save,
      coreState,
      satelliteState: satState,
      deducted: zeroCost,
    };
  }

  const availableManaStones = resolveManaStones(save);
  if (availableManaStones < SKY_ISLAND_SATELLITE_COST.manaStones) {
    return {
      ok: false,
      reason: 'insufficient_mana_stones',
      messageFa: `سنگ مانا کافی نیست (نیاز: ${SKY_ISLAND_SATELLITE_COST.manaStones.toLocaleString('fa-IR')} سنگ مانا).`,
      save,
      coreState,
      satelliteState: satState,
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

  const nextCoreState: SkyIslandCoreState = {
    ...coreState,
    builtDistrictIds: Array.from(nextBuiltSet),
  };

  const nextSatelliteState: SatelliteIsletsState = {
    ...satState,
    isConstructed: true,
    tetherIntegrityPercent: 100,
    constructedAtIso: nowIso,
  };

  const nextGold = Math.max(0, availableGold - SKY_ISLAND_SATELLITE_COST.gold);
  const nextEnergy = Math.max(0, availableEnergy - SKY_ISLAND_SATELLITE_COST.energy);
  const nextManaStones = Math.max(0, availableManaStones - SKY_ISLAND_SATELLITE_COST.manaStones);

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
    messageFa: 'جزایر اقماری و صخره‌های معلق با موفقیت پیرامون سیتادل مستقر شدند!',
    save: nextSave,
    coreState: nextCoreState,
    satelliteState: nextSatelliteState,
    deducted: SKY_ISLAND_SATELLITE_COST,
  };
}

export function setSatelliteIsletsMode(
  state: SatelliteIsletsState | null | undefined,
  mode: SatelliteIsletsMode,
): SatelliteIsletsState {
  const clean = sanitizeSatelliteIsletsState(state);
  const safeMode = resolveClusterMode(mode);
  if (clean.clusterMode === safeMode) {
    return clean;
  }
  return {
    ...clean,
    clusterMode: safeMode,
  };
}

export function stabilizeSatelliteTethers(
  state: SatelliteIsletsState | null | undefined,
  options?: { readonly nowIso?: string },
): SatelliteIsletsState {
  const clean = sanitizeSatelliteIsletsState(state);
  if (!clean.isConstructed) {
    return clean;
  }
  const nowIso =
    typeof options?.nowIso === 'string' && options.nowIso.trim().length > 0
      ? options.nowIso.trim()
      : new Date().toISOString();
  return {
    ...clean,
    tetherIntegrityPercent: 100,
    lastTetherRestoredAtIso: nowIso,
    totalRestorations: clean.totalRestorations + 1,
  };
}

export function advanceSatelliteIsletsTick(
  state: SatelliteIsletsState | null | undefined,
  coreState?: SkyIslandCoreState | null,
): SatelliteIsletsState {
  const clean = sanitizeSatelliteIsletsState(state);
  if (!clean.isConstructed) {
    return clean;
  }
  const safeCore = coreState ? sanitizeSkyIslandCoreState(coreState) : null;
  if (safeCore && !safeCore.isConstructed) {
    return clean;
  }
  const preset = SATELLITE_ISLETS_MODE_PRESETS[clean.clusterMode];
  const nextIntegrity = Math.round(
    clampFinite(clean.tetherIntegrityPercent + preset.tetherDeltaPerTick, 0, 100, 100),
  );
  return {
    ...clean,
    tetherIntegrityPercent: nextIntegrity,
    ticksElapsed: clean.ticksElapsed + 1,
  };
}

export function createSatelliteIsletsSnapshotBuffer(): SatelliteIsletsSnapshot {
  const defPreset = SATELLITE_ISLETS_MODE_PRESETS.solar_relay_array;
  return {
    isConstructed: false,
    isCoreReady: false,
    isUnlockedByLevel: false,
    canConstructNow: false,
    clusterMode: defPreset.id,
    modeTitleFa: defPreset.titleFa,
    modeShortLabelFa: defPreset.shortLabelFa,
    tetherIntegrityPercent: 100,
    needsTetherMaintenance: false,
    isCriticalTether: false,
    synergyActive: false,
    synergyLabelFa: defPreset.synergyLabelFa,
    synergyMultiplier: 1,
    efficiencyFactor: 0,
    coreStabilityCouplingFactor: 1,
    tetherEfficiencyFactor: 1,
    energyBonusRatio: 0,
    energyBonusPercent: 0,
    tradeBonusRatio: 0,
    tradeBonusPercent: 0,
    wisdomBonusRatio: 0,
    wisdomBonusPercent: 0,
    resilienceBonusRatio: 0,
    resilienceBonusPercent: 0,
    tetherDeltaPerTick: 0,
    activeIsletCount: 0,
  };
}

/**
 * STRICT Zero-Allocation snapshot computation for Phase 132.
 * Mutates `out` in place with zero heap allocations.
 */
export function computeSatelliteIsletsSnapshotInto(
  out: SatelliteIsletsSnapshot,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
): SatelliteIsletsSnapshot {
  const mainHouseLevel = resolveMainHouseLevel(save);
  const srcCore = coreState ?? save?.skyIslandCore ?? null;

  let isCoreReady = false;
  let coreAltitude: SkyIslandAltitudeMode = 'cloud_trade_lane';
  let coreStability = 100;
  let hasSatelliteInCoreList = false;

  if (srcCore && typeof srcCore === 'object') {
    const rawBuilt = srcCore.builtDistrictIds;
    let hasCoreInList = false;
    if (Array.isArray(rawBuilt)) {
      for (let i = 0; i < rawBuilt.length; i += 1) {
        const entry = rawBuilt[i];
        if (entry === SKY_ISLAND_CORE_DISTRICT_ID) {
          hasCoreInList = true;
        } else if (entry === SKY_ISLAND_SATELLITE_DISTRICT_ID) {
          hasSatelliteInCoreList = true;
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

  let isConstructed = hasSatelliteInCoreList;
  let clusterMode: SatelliteIsletsMode = 'solar_relay_array';
  let tetherIntegrity = 100;

  if (satelliteState && typeof satelliteState === 'object') {
    if (satelliteState.isConstructed) {
      isConstructed = true;
    }
    clusterMode = resolveClusterMode(satelliteState.clusterMode);
    tetherIntegrity = Math.round(clampFinite(satelliteState.tetherIntegrityPercent, 0, 100, 100));
  }

  const preset = SATELLITE_ISLETS_MODE_PRESETS[clusterMode];
  const isUnlockedByLevel = mainHouseLevel >= SKY_ISLAND_SATELLITE_MIN_MAIN_HOUSE_LEVEL;
  const hasResources =
    resolveGold(save) >= SKY_ISLAND_SATELLITE_COST.gold &&
    resolveEnergy(save) >= SKY_ISLAND_SATELLITE_COST.energy &&
    resolveManaStones(save) >= SKY_ISLAND_SATELLITE_COST.manaStones;

  out.isConstructed = isConstructed && isCoreReady;
  out.isCoreReady = isCoreReady;
  out.isUnlockedByLevel = isUnlockedByLevel;
  out.canConstructNow = !out.isConstructed && isCoreReady && isUnlockedByLevel && hasResources;
  out.clusterMode = clusterMode;
  out.modeTitleFa = preset.titleFa;
  out.modeShortLabelFa = preset.shortLabelFa;
  out.tetherIntegrityPercent = tetherIntegrity;
  out.synergyLabelFa = preset.synergyLabelFa;

  if (!out.isConstructed) {
    out.needsTetherMaintenance = false;
    out.isCriticalTether = false;
    out.synergyActive = false;
    out.synergyMultiplier = 1;
    out.efficiencyFactor = 0;
    out.coreStabilityCouplingFactor = 1;
    out.tetherEfficiencyFactor = 1;
    out.energyBonusRatio = 0;
    out.energyBonusPercent = 0;
    out.tradeBonusRatio = 0;
    out.tradeBonusPercent = 0;
    out.wisdomBonusRatio = 0;
    out.wisdomBonusPercent = 0;
    out.resilienceBonusRatio = 0;
    out.resilienceBonusPercent = 0;
    out.tetherDeltaPerTick = 0;
    out.activeIsletCount = 0;
    return out;
  }

  const floor = SKY_ISLAND_SATELLITE_MIN_EFFICIENCY_FLOOR;
  const tetherEff = clampFinite(floor + (1 - floor) * (tetherIntegrity * 0.01), floor, 1, 1);
  const coreCoupling = clampFinite(floor + (1 - floor) * (coreStability * 0.01), floor, 1, 1);
  // Weighted coupling clamped strictly to [0.6, 1.0] to guarantee zero soft-lock even at 0%/0%
  const combinedEff = clampFinite(tetherEff * 0.65 + coreCoupling * 0.35, floor, 1, 1);

  const synergyActive = coreAltitude === preset.synergyAltitudeMode;
  const synergyMultiplier = synergyActive ? SKY_ISLAND_SATELLITE_SYNERGY_MULTIPLIER : 1;
  const totalFactor = combinedEff * synergyMultiplier;

  const energyRatio = preset.energyBonusRatio * totalFactor;
  const tradeRatio = preset.tradeBonusRatio * totalFactor;
  const wisdomRatio = preset.wisdomBonusRatio * totalFactor;
  const resilienceRatio = preset.resilienceBonusRatio * totalFactor;

  out.needsTetherMaintenance = tetherIntegrity < 100;
  out.isCriticalTether = tetherIntegrity <= SKY_ISLAND_STABILITY_WARNING_THRESHOLD;
  out.synergyActive = synergyActive;
  out.synergyMultiplier = synergyMultiplier;
  out.efficiencyFactor = combinedEff;
  out.coreStabilityCouplingFactor = coreCoupling;
  out.tetherEfficiencyFactor = tetherEff;
  out.energyBonusRatio = energyRatio;
  out.energyBonusPercent = Math.round(energyRatio * 100);
  out.tradeBonusRatio = tradeRatio;
  out.tradeBonusPercent = Math.round(tradeRatio * 100);
  out.wisdomBonusRatio = wisdomRatio;
  out.wisdomBonusPercent = Math.round(wisdomRatio * 100);
  out.resilienceBonusRatio = resilienceRatio;
  out.resilienceBonusPercent = Math.round(resilienceRatio * 100);
  out.tetherDeltaPerTick = preset.tetherDeltaPerTick;
  out.activeIsletCount = SATELLITE_ISLET_ANCHORS.length;
  return out;
}

export function computeSatelliteIsletsSnapshot(
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
): SatelliteIsletsSnapshot {
  return computeSatelliteIsletsSnapshotInto(
    createSatelliteIsletsSnapshotBuffer(),
    save,
    coreState,
    satelliteState,
  );
}

// Reusable scratch buffer for synchronous scalar bonus helpers (zero per-call alloc)
const _satBonusScratch = createSatelliteIsletsSnapshotBuffer();

function applyRatioBonusSafely(baseValue: number, ratio: number): number {
  const safeBase = safeNonNegativeFinite(baseValue, 0);
  if (safeBase === 0) return 0;
  const safeRatio = clampFinite(ratio, 0, 2, 0);
  return safeBase * (1 + safeRatio);
}

export function applySatelliteIsletsEnergyBonus(
  baseEnergy: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
): number {
  const snap = computeSatelliteIsletsSnapshotInto(_satBonusScratch, save, coreState, satelliteState);
  return applyRatioBonusSafely(baseEnergy, snap.isConstructed ? snap.energyBonusRatio : 0);
}

export function applySatelliteIsletsTradeBonus(
  baseTradeGold: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
): number {
  const snap = computeSatelliteIsletsSnapshotInto(_satBonusScratch, save, coreState, satelliteState);
  return applyRatioBonusSafely(baseTradeGold, snap.isConstructed ? snap.tradeBonusRatio : 0);
}

export function applySatelliteIsletsWisdomBonus(
  baseWisdom: number,
  save: SkyIslandSaveLike | null | undefined,
  coreState?: SkyIslandCoreState | null,
  satelliteState?: SatelliteIsletsState | null,
): number {
  const snap = computeSatelliteIsletsSnapshotInto(_satBonusScratch, save, coreState, satelliteState);
  return applyRatioBonusSafely(baseWisdom, snap.isConstructed ? snap.wisdomBonusRatio : 0);
}

export interface SatelliteIsletsRenderGuardInput {
  readonly isCoreConstructed: boolean;
  readonly isSatellitesConstructed: boolean;
  readonly mainHouseLevel?: number | null;
  readonly isHellModeActive?: boolean;
  readonly isUnderwater?: boolean;
}

/**
 * Ensures 0 extra Draw Calls before Phase 131/132 are constructed, at Lv.1, or in Hell / Underwater.
 */
export function shouldRenderSatelliteIslets3D(input: SatelliteIsletsRenderGuardInput): boolean {
  if (!input || !input.isCoreConstructed || !input.isSatellitesConstructed) return false;
  if (input.isHellModeActive || input.isUnderwater) return false;
  const safeLevel = clampFinite(input.mainHouseLevel, 1, 999, 1);
  return safeLevel >= SKY_ISLAND_SATELLITE_MIN_MAIN_HOUSE_LEVEL;
}
