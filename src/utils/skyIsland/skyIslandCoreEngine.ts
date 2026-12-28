/**
 * @file skyIslandCoreEngine.ts
 * @description Pure, deterministic, Zero-Allocation core engine for Roadmap 4
 * «شهر جزیره شناور / Sky Island Civilization» — Phase 1/50 (Global Phase 131/200, 65.5%).
 *
 * Aligns 100% with `docs/roadmaps/04-floating-city.md` (Wave 1, Phase 1: `floatingIslandBaseMesh.ts`)
 * and introduces the first core structure: «لنگرگاه اتر و سیتادل معلق» (`aether_citadel_core`).
 *
 * Architectural Guarantees:
 * - Zero side effects on import; zero mandatory window/document/WebGL dependencies.
 * - Zero cross-chunk circular imports (isolated under `src/utils/skyIsland/`).
 * - Strict `schemaVersion: 2` preservation and `saveId`-scoped storage isolation.
 * - All numeric inputs guarded with `Number.isFinite` and safely clamped (NaN/Infinity/negative safe).
 * - Anti soft-lock guarantee: efficiency factor never drops below `0.6` when constructed.
 * - Strict Zero-Allocation hot path via `computeSkyIslandSnapshotInto(out, save, state)`.
 */

export const SKY_ISLAND_CORE_DISTRICT_ID = 'aether_citadel_core' as const;
export const SKY_ISLAND_STORAGE_PREFIX = 'takvin_sky_island_core_v1_' as const;
export const SKY_ISLAND_STATE_CHANGE_EVENT = 'takvin:sky-island-state-changed' as const;
export const SKY_ISLAND_OPEN_EVENT = 'takvin:open-sky-island-hub' as const;

export const SKY_ISLAND_ROADMAP_TOTAL_PHASES = 50 as const;
export const SKY_ISLAND_ROADMAP_CURRENT_PHASE = 50 as const;
export const SKY_ISLAND_GLOBAL_PHASE_NUMBER = 180 as const;
export const SKY_ISLAND_GLOBAL_TOTAL_PHASES = 200 as const;

export const SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL = 4 as const;
export const SKY_ISLAND_MIN_EFFICIENCY_FLOOR = 0.6 as const;
export const SKY_ISLAND_STABILITY_WARNING_THRESHOLD = 40 as const;

export type SkyIslandAltitudeMode =
  | 'cloud_trade_lane'
  | 'high_aether_harvest'
  | 'low_canopy_shelter';

export interface SkyIslandResourceCost {
  readonly gold: number;
  readonly energy: number;
  readonly manaStones: number;
}

export const SKY_ISLAND_CORE_COST: Readonly<SkyIslandResourceCost> = Object.freeze({
  gold: 420,
  energy: 260,
  manaStones: 4,
});

export interface SkyIslandAltitudePreset {
  readonly id: SkyIslandAltitudeMode;
  readonly titleFa: string;
  readonly shortLabelFa: string;
  readonly descriptionFa: string;
  readonly tradeBonusRatio: number;
  readonly energyBonusRatio: number;
  readonly wisdomBonusRatio: number;
  readonly resilienceBonusRatio: number;
  /** Signed stability delta per tick (negative = wear, positive = recovery). */
  readonly stabilityDeltaPerTick: number;
  readonly stormImmune: boolean;
  readonly hoverHeightMeters: number;
}

export const SKY_ISLAND_ALTITUDE_PRESETS: Readonly<
  Record<SkyIslandAltitudeMode, SkyIslandAltitudePreset>
> = Object.freeze({
  cloud_trade_lane: Object.freeze({
    id: 'cloud_trade_lane',
    titleFa: 'مسیر کاروان ابرها (متعادل)',
    shortLabelFa: 'کاروان ابرها',
    descriptionFa: 'تعادل میان تجارت آسمانی، انرژی اتر و فرسایش آرام بلورهای لنگرگاه.',
    tradeBonusRatio: 0.18,
    energyBonusRatio: 0.12,
    wisdomBonusRatio: 0,
    resilienceBonusRatio: 0,
    stabilityDeltaPerTick: -2,
    stormImmune: false,
    hoverHeightMeters: 165,
  }),
  high_aether_harvest: Object.freeze({
    id: 'high_aether_harvest',
    titleFa: 'برداشت اتر ارتفاع بالا',
    shortLabelFa: 'اوج اتر',
    descriptionFa: 'اوج تولید انرژی و خرد آسمانی در فراز ابرها با فرسایش سریع‌تر بلورها.',
    tradeBonusRatio: 0,
    energyBonusRatio: 0.32,
    wisdomBonusRatio: 0.18,
    resilienceBonusRatio: 0,
    stabilityDeltaPerTick: -5,
    stormImmune: false,
    hoverHeightMeters: 215,
  }),
  low_canopy_shelter: Object.freeze({
    id: 'low_canopy_shelter',
    titleFa: 'فرود امن زیر ابرها',
    shortLabelFa: 'فرود امن',
    descriptionFa: 'بازیابی مداوم بلورها، افزایش آرامش شهر و مصونیت کامل از تلاطم طوفان.',
    tradeBonusRatio: 0,
    energyBonusRatio: 0,
    wisdomBonusRatio: 0,
    resilienceBonusRatio: 0.1,
    stabilityDeltaPerTick: 4,
    stormImmune: true,
    hoverHeightMeters: 118,
  }),
});

export const SKY_ISLAND_ALTITUDE_MODE_ORDER: readonly SkyIslandAltitudeMode[] = Object.freeze([
  'cloud_trade_lane',
  'high_aether_harvest',
  'low_canopy_shelter',
]);

export interface SkyIslandDistrictSpec {
  readonly id: string;
  readonly waveNumber: number;
  readonly phaseStart: number;
  readonly phaseEnd: number;
  readonly roadmapFileRef: string;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly minMainHouseLevel: number;
  readonly isActiveInCurrentBuild: boolean;
  readonly cost?: Readonly<SkyIslandResourceCost>;
}

/**
 * Extensible data-driven registry covering Phase 1 (`aether_citadel_core` /
 * `floatingIslandBaseMesh.ts`) and all remaining waves of the 50-phase Sky Island roadmap.
 */
export const SKY_ISLAND_DISTRICT_REGISTRY: readonly SkyIslandDistrictSpec[] = Object.freeze([
  Object.freeze({
    id: SKY_ISLAND_CORE_DISTRICT_ID,
    waveNumber: 1,
    phaseStart: 1,
    phaseEnd: 1,
    roadmapFileRef: 'floatingIslandBaseMesh.ts',
    titleFa: 'لنگرگاه اتر و سیتادل معلق',
    subtitleFa: 'هسته نخستین جزیره شناور، حلقه‌های بلورین و سکوی معلق آسمان',
    minMainHouseLevel: SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
    isActiveInCurrentBuild: true,
    cost: SKY_ISLAND_CORE_COST,
  }),
  Object.freeze({
    id: 'satellite_islets_cluster',
    waveNumber: 1,
    phaseStart: 2,
    phaseEnd: 2,
    roadmapFileRef: 'satelliteIsletsInstancer.ts',
    titleFa: 'جزایر اقماری و صخره‌های معلق',
    subtitleFa: 'جزایر پیرامونی پنل‌های خورشیدی، تندیس‌ها و سنگ‌های شناور با نوسان ملایم',
    minMainHouseLevel: SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
    isActiveInCurrentBuild: true,
    cost: Object.freeze({ gold: 360, energy: 210, manaStones: 3 }),
  }),
  Object.freeze({
    id: 'city_daylight_rig',
    waveNumber: 1,
    phaseStart: 3,
    phaseEnd: 3,
    roadmapFileRef: 'cityDaylightEngine.ts',
    titleFa: 'نورپردازی روز روشن و گرم',
    subtitleFa: 'ترکیب نور خورشید مایل، نور محیطی دوقطبی آسمان و بازتاب گرم زمین با سایه‌های نرم',
    minMainHouseLevel: SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
    isActiveInCurrentBuild: true,
    cost: Object.freeze({ gold: 320, energy: 190, manaStones: 3 }),
  }),
  Object.freeze({
    id: 'stylized_sky_clouds',
    waveNumber: 1,
    phaseStart: 4,
    phaseEnd: 4,
    roadmapFileRef: 'stylizedSkyClouds.ts',
    titleFa: 'ابرهای استایلیزه و پس‌زمینه افق',
    subtitleFa: 'ابرهای کم‌پولیگون نرم و گرادیان آسمان اطراف جزیره با حرکت آرام و هزینه GPU نزدیک به صفر',
    minMainHouseLevel: SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
    isActiveInCurrentBuild: true,
    cost: Object.freeze({ gold: 290, energy: 170, manaStones: 2 }),
  }),
  Object.freeze({
    id: 'city_orbital_camera',
    waveNumber: 1,
    phaseStart: 5,
    phaseEnd: 5,
    roadmapFileRef: 'cityOrbitalCamera.ts',
    titleFa: 'دوربین مداری هوشمند شهر',
    subtitleFa: 'چرخش روان ۳۶۰ درجه، زوم محدودشده و فوکوس نرم روی سازه انتخابی',
    minMainHouseLevel: SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
    isActiveInCurrentBuild: true,
    cost: Object.freeze({ gold: 340, energy: 200, manaStones: 3 }),
  }),
  Object.freeze({
    id: 'central_turquoise_canal',
    waveNumber: 2,
    phaseStart: 6,
    phaseEnd: 6,
    roadmapFileRef: 'centralCanalMesh.ts',
    titleFa: 'هندسه کانال حلقوی مرکزی',
    subtitleFa: 'حفر و شکل‌دهی کانال آب فیروزه‌ای دور میدان مرکزی با لبه‌های سنگی تراش‌خورده',
    minMainHouseLevel: SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
    isActiveInCurrentBuild: true,
    cost: Object.freeze({ gold: 380, energy: 230, manaStones: 3 }),
  }),
  Object.freeze({
    id: 'stylized_water_shader',
    waveNumber: 2,
    phaseStart: 7,
    phaseEnd: 7,
    roadmapFileRef: 'stylizedWaterShader.ts',
    titleFa: 'شیدر آب استایلیزه سبک',
    subtitleFa: 'امواج نرم، گرادیان عمق آبی-فیروزه‌ای و خط کف سفید در لبه‌های ساحل',
    minMainHouseLevel: SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
    isActiveInCurrentBuild: true,
    cost: Object.freeze({ gold: 410, energy: 245, manaStones: 3 }),
  }),
  Object.freeze({
    id: 'arched_canal_bridges',
    waveNumber: 2,
    phaseStart: 8,
    phaseEnd: 8,
    roadmapFileRef: 'archedCanalBridges.ts',
    titleFa: 'پل‌های قوسی روی کانال',
    subtitleFa: 'ساخت ۴ پل اصلی و ۴ پل فرعی با نرده‌های سنگی و پله‌های ورودی متصل‌کننده مرکز به رینگ بیرونی',
    minMainHouseLevel: SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
    isActiveInCurrentBuild: true,
    cost: Object.freeze({ gold: 440, energy: 260, manaStones: 4 }),
  }),
  Object.freeze({
    id: 'sky_bridge_connectors',
    waveNumber: 2,
    phaseStart: 9,
    phaseEnd: 9,
    roadmapFileRef: 'skyBridgeConnectors.ts',
    titleFa: 'پل‌های معلق جزایر اقماری',
    subtitleFa: 'پل‌های نورانی و سنگی با نرده فیروزه‌ای متصل‌کننده جزیره اصلی به جزیره‌های کوچک اطراف',
    minMainHouseLevel: SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
    isActiveInCurrentBuild: true,
    cost: Object.freeze({ gold: 470, energy: 280, manaStones: 4 }),
  }),
  Object.freeze({
    id: 'water_feature_particles',
    waveNumber: 2,
    phaseStart: 10,
    phaseEnd: 10,
    roadmapFileRef: 'waterFeatureParticles.ts',
    titleFa: 'فواره‌ها و آبشارهای تزئینی',
    subtitleFa: 'فواره‌های میدان مرکزی و جریان آب ریزش‌دار با سیستم ذرات سبک و استخر حافظه ثابت',
    minMainHouseLevel: SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
    isActiveInCurrentBuild: true,
    cost: Object.freeze({ gold: 500, energy: 300, manaStones: 5 }),
  }),
  Object.freeze({
    id: 'radial_plaza_citizens',
    waveNumber: 3,
    phaseStart: 11,
    phaseEnd: 15,
    roadmapFileRef: 'radialRoadNetwork.ts',
    titleFa: 'خیابان‌های شعاعی و شهروندان زنده',
    subtitleFa: 'میدان مرمری، شبکه زمین‌های ساخت و تردد زنده در معابر',
    minMainHouseLevel: 4,
    isActiveInCurrentBuild: true,
  }),
  Object.freeze({
    id: 'grand_town_hall_golden_quarter',
    waveNumber: 4,
    phaseStart: 16,
    phaseEnd: 20,
    roadmapFileRef: 'grandTownHallMesh.ts',
    titleFa: 'عمارت مرکزی و محله گنبدهای طلایی',
    subtitleFa: 'رشد بصری خانه‌ها، سقف‌های سفالی و تالارهای فرهنگی',
    minMainHouseLevel: 4,
    isActiveInCurrentBuild: true,
  }),
  Object.freeze({
    id: 'observatory_quantum_defense',
    waveNumber: 5,
    phaseStart: 21,
    phaseEnd: 25,
    roadmapFileRef: 'observatoryBuildingMesh.ts',
    titleFa: 'رصدخانه کیهانی و سپر سیاره‌ای',
    subtitleFa: 'راکتور کوانتومی، مزارع خورشیدی و کارگاه‌های سطح بالا',
    minMainHouseLevel: 5,
    isActiveInCurrentBuild: true,
  }),
  Object.freeze({
    id: 'bio_dome_spaceport',
    waveNumber: 6,
    phaseStart: 26,
    phaseEnd: 30,
    roadmapFileRef: 'bioDomeShellMesh.ts',
    titleFa: 'گنبد زیستگاه و سکوی پرتاب سفینه',
    subtitleFa: 'باغ شیشه‌ای درونی، برجک پرتاب و سفینه کهکشانی',
    minMainHouseLevel: 5,
    isActiveInCurrentBuild: true,
  }),
  Object.freeze({
    id: 'sky_gardens_and_decor',
    waveNumber: 7,
    phaseStart: 31,
    phaseEnd: 35,
    roadmapFileRef: 'cityFoliageInstancer.ts',
    titleFa: 'فضای سبز، سروها و آرایه‌های جشن',
    subtitleFa: 'گل‌کاری حاشیه کانال، مجسمه‌ها و چیدمان امن تزئینات',
    minMainHouseLevel: 5,
    isActiveInCurrentBuild: true,
  }),
  Object.freeze({
    id: 'seasonal_atmosphere_beauty',
    waveNumber: 8,
    phaseStart: 36,
    phaseEnd: 40,
    roadmapFileRef: 'citySeasonPaletteEngine.ts',
    titleFa: 'پالت فصل‌ها و درخشش شبانه',
    subtitleFa: 'تغییر رنگ فصلی، چراغ‌های غروب و پرندگان آسمان',
    minMainHouseLevel: 5,
    isActiveInCurrentBuild: true,
  }),
  Object.freeze({
    id: 'glass_hud_and_optimization',
    waveNumber: 10,
    phaseStart: 41,
    phaseEnd: 50,
    roadmapFileRef: 'cityDrawCallBatcher.ts',
    titleFa: 'نوار شیشه‌ای، GLB و بهینه‌سازی نهایی',
    subtitleFa: 'یکپارچه‌سازی HUD، کنترل حرارتی و ذخیره‌سازی آفلاین کامل',
    minMainHouseLevel: 5,
    isActiveInCurrentBuild: true,
  }),
]);

export interface SkyIslandCoreState {
  isConstructed: boolean;
  altitudeMode: SkyIslandAltitudeMode;
  /** Crystal / buoyancy stability from 0 to 100 (default 100). */
  aetherStabilityPercent: number;
  builtDistrictIds: readonly string[];
  constructedAtIso: string | null;
  lastStabilizedAtIso: string | null;
  totalStabilizations: number;
  ticksElapsed: number;
}

export interface SkyIslandSnapshot {
  isConstructed: boolean;
  isUnlockedByLevel: boolean;
  mainHouseLevel: number;
  altitudeMode: SkyIslandAltitudeMode;
  altitudeTitleFa: string;
  altitudeShortLabelFa: string;
  aetherStabilityPercent: number;
  needsStabilization: boolean;
  isCriticalStability: boolean;
  /** Always 0 before construction; guaranteed >= 0.6 when constructed (anti soft-lock). */
  efficiencyFactor: number;
  energyBonusRatio: number;
  energyBonusPercent: number;
  tradeBonusRatio: number;
  tradeBonusPercent: number;
  wisdomBonusRatio: number;
  wisdomBonusPercent: number;
  resilienceBonusRatio: number;
  resilienceBonusPercent: number;
  stabilityDeltaPerTick: number;
  stormImmune: boolean;
  hoverHeightMeters: number;
  activeDistrictCount: number;
  totalRoadmapPhases: number;
  completedRoadmapPhases: number;
}

export interface SkyIslandSaveLike {
  readonly schemaVersion?: number;
  readonly id?: string;
  readonly gold?: number;
  readonly houseUpgradeLevel?: number;
  readonly manaStones?: number;
  readonly shopInventory?: {
    readonly manaStones?: number;
  } | null;
  readonly planet?: {
    readonly level?: number;
    readonly resources?: {
      readonly energy?: number;
    } | null;
  } | null;
  readonly skyIslandCore?: Partial<SkyIslandCoreState> | null;
}

export interface SkyIslandConstructionResult<TSave extends SkyIslandSaveLike = SkyIslandSaveLike> {
  readonly ok: boolean;
  readonly reason:
    | 'constructed'
    | 'already_constructed'
    | 'level_locked'
    | 'insufficient_gold'
    | 'insufficient_energy'
    | 'insufficient_mana_stones';
  readonly messageFa: string;
  readonly save: TSave;
  readonly state: SkyIslandCoreState;
  readonly deducted: Readonly<SkyIslandResourceCost>;
}

const VALID_ALTITUDE_MODES: ReadonlySet<SkyIslandAltitudeMode> = new Set(
  SKY_ISLAND_ALTITUDE_MODE_ORDER,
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
  const num = clampFinite(value, 0, Number.MAX_SAFE_INTEGER, fallback);
  return Math.floor(num);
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

function resolveAltitudeMode(raw: unknown): SkyIslandAltitudeMode {
  if (typeof raw === 'string' && VALID_ALTITUDE_MODES.has(raw as SkyIslandAltitudeMode)) {
    return raw as SkyIslandAltitudeMode;
  }
  return 'cloud_trade_lane';
}

export function getSkyIslandStorageKey(saveId: string | null | undefined): string {
  return `${SKY_ISLAND_STORAGE_PREFIX}${sanitizeSaveId(saveId)}`;
}

export function createDefaultSkyIslandCoreState(): SkyIslandCoreState {
  return {
    isConstructed: false,
    altitudeMode: 'cloud_trade_lane',
    aetherStabilityPercent: 100,
    builtDistrictIds: [],
    constructedAtIso: null,
    lastStabilizedAtIso: null,
    totalStabilizations: 0,
    ticksElapsed: 0,
  };
}

export function sanitizeSkyIslandCoreState(raw: unknown): SkyIslandCoreState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultSkyIslandCoreState();
  }
  const src = raw as Partial<SkyIslandCoreState>;
  const builtSet = new Set<string>();
  if (Array.isArray(src.builtDistrictIds)) {
    for (let i = 0; i < src.builtDistrictIds.length; i += 1) {
      const id = src.builtDistrictIds[i];
      if (typeof id === 'string' && id.trim().length > 0) {
        builtSet.add(id.trim().slice(0, 64));
      }
    }
  }
  const isConstructed = Boolean(src.isConstructed || builtSet.has(SKY_ISLAND_CORE_DISTRICT_ID));
  if (isConstructed) {
    builtSet.add(SKY_ISLAND_CORE_DISTRICT_ID);
  }
  return {
    isConstructed,
    altitudeMode: resolveAltitudeMode(src.altitudeMode),
    aetherStabilityPercent: Math.round(clampFinite(src.aetherStabilityPercent, 0, 100, 100)),
    builtDistrictIds: Array.from(builtSet),
    constructedAtIso:
      typeof src.constructedAtIso === 'string' && src.constructedAtIso.trim().length > 0
        ? src.constructedAtIso.trim().slice(0, 64)
        : null,
    lastStabilizedAtIso:
      typeof src.lastStabilizedAtIso === 'string' && src.lastStabilizedAtIso.trim().length > 0
        ? src.lastStabilizedAtIso.trim().slice(0, 64)
        : null,
    totalStabilizations: safeNonNegativeInt(src.totalStabilizations, 0),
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

export function loadSkyIslandCoreState(
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
): SkyIslandCoreState {
  const storage = getSafeStorage(storageOverride);
  if (!storage) {
    return createDefaultSkyIslandCoreState();
  }
  try {
    const raw = storage.getItem(getSkyIslandStorageKey(saveId));
    if (!raw) {
      return createDefaultSkyIslandCoreState();
    }
    return sanitizeSkyIslandCoreState(JSON.parse(raw));
  } catch {
    return createDefaultSkyIslandCoreState();
  }
}

export function saveSkyIslandCoreState(
  state: SkyIslandCoreState,
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
  options?: { readonly emitEvent?: boolean },
): SkyIslandCoreState {
  const clean = sanitizeSkyIslandCoreState(state);
  const storage = getSafeStorage(storageOverride);
  if (storage) {
    try {
      storage.setItem(getSkyIslandStorageKey(saveId), JSON.stringify(clean));
    } catch {
      // Ignore quota errors gracefully
    }
  }
  if (options?.emitEvent !== false && typeof window !== 'undefined') {
    try {
      window.dispatchEvent(
        new CustomEvent(SKY_ISLAND_STATE_CHANGE_EVENT, {
          detail: { saveId: sanitizeSaveId(saveId) },
        }),
      );
    } catch {
      // Ignore custom event dispatch failures in non-DOM runtimes
    }
  }
  return clean;
}

export function clearSkyIslandCoreState(
  saveId: string | null | undefined,
  storageOverride?: Storage | null,
): void {
  const storage = getSafeStorage(storageOverride);
  if (!storage) return;
  try {
    storage.removeItem(getSkyIslandStorageKey(saveId));
  } catch {
    // Ignore storage removal errors
  }
}

/**
 * Atomic construction of «لنگرگاه اتر و سیتادل معلق» (`aether_citadel_core`).
 * - Preserves `schemaVersion: 2` and all unrelated fields of `save`.
 * - Rejects duplicate builds, level-locked towns (< Lv.4), or insufficient resources with zero partial mutation.
 */
export function constructSkyIslandCore<TSave extends SkyIslandSaveLike>(
  save: TSave,
  existingState?: SkyIslandCoreState | null,
  options?: { readonly nowIso?: string },
): SkyIslandConstructionResult<TSave> {
  const currentState = sanitizeSkyIslandCoreState(existingState ?? save?.skyIslandCore);
  const zeroCost: SkyIslandResourceCost = Object.freeze({ gold: 0, energy: 0, manaStones: 0 });

  if (currentState.isConstructed) {
    return {
      ok: false,
      reason: 'already_constructed',
      messageFa: 'لنگرگاه اتر و سیتادل معلق پیش‌تر بر فراز سیاره احداث شده است.',
      save,
      state: currentState,
      deducted: zeroCost,
    };
  }

  const mainHouseLevel = resolveMainHouseLevel(save);
  if (mainHouseLevel < SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL) {
    return {
      ok: false,
      reason: 'level_locked',
      messageFa: `برای احداث جزیره شناور، خانه اصلی باید دست‌کم به سطح ${SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL.toLocaleString('fa-IR')} برسد.`,
      save,
      state: currentState,
      deducted: zeroCost,
    };
  }

  const availableGold = resolveGold(save);
  if (availableGold < SKY_ISLAND_CORE_COST.gold) {
    return {
      ok: false,
      reason: 'insufficient_gold',
      messageFa: `طلای خزانه کافی نیست (نیاز: ${SKY_ISLAND_CORE_COST.gold.toLocaleString('fa-IR')} طلا).`,
      save,
      state: currentState,
      deducted: zeroCost,
    };
  }

  const availableEnergy = resolveEnergy(save);
  if (availableEnergy < SKY_ISLAND_CORE_COST.energy) {
    return {
      ok: false,
      reason: 'insufficient_energy',
      messageFa: `انرژی سیاره کافی نیست (نیاز: ${SKY_ISLAND_CORE_COST.energy.toLocaleString('fa-IR')} انرژی).`,
      save,
      state: currentState,
      deducted: zeroCost,
    };
  }

  const availableManaStones = resolveManaStones(save);
  if (availableManaStones < SKY_ISLAND_CORE_COST.manaStones) {
    return {
      ok: false,
      reason: 'insufficient_mana_stones',
      messageFa: `سنگ مانا کافی نیست (نیاز: ${SKY_ISLAND_CORE_COST.manaStones.toLocaleString('fa-IR')} سنگ مانا).`,
      save,
      state: currentState,
      deducted: zeroCost,
    };
  }

  const nowIso =
    typeof options?.nowIso === 'string' && options.nowIso.trim().length > 0
      ? options.nowIso.trim()
      : new Date().toISOString();

  const nextBuiltIds = currentState.builtDistrictIds.includes(SKY_ISLAND_CORE_DISTRICT_ID)
    ? [...currentState.builtDistrictIds]
    : [...currentState.builtDistrictIds, SKY_ISLAND_CORE_DISTRICT_ID];

  const nextState: SkyIslandCoreState = {
    ...currentState,
    isConstructed: true,
    aetherStabilityPercent: 100,
    builtDistrictIds: nextBuiltIds,
    constructedAtIso: nowIso,
  };

  const nextGold = Math.max(0, availableGold - SKY_ISLAND_CORE_COST.gold);
  const nextEnergy = Math.max(0, availableEnergy - SKY_ISLAND_CORE_COST.energy);
  const nextManaStones = Math.max(0, availableManaStones - SKY_ISLAND_CORE_COST.manaStones);

  const nextSave: TSave = {
    ...save,
    schemaVersion: save.schemaVersion === 2 ? 2 : (save.schemaVersion ?? 2),
    gold: nextGold,
    ...(typeof save.manaStones === 'number' ? { manaStones: nextManaStones } : {}),
    ...(save.shopInventory
      ? {
          shopInventory: {
            ...save.shopInventory,
            manaStones: nextManaStones,
          },
        }
      : {
          shopInventory: {
            manaStones: nextManaStones,
          },
        }),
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
    skyIslandCore: nextState,
  };

  return {
    ok: true,
    reason: 'constructed',
    messageFa: 'لنگرگاه اتر و سیتادل معلق با موفقیت در فراز ابرها برپا شد!',
    save: nextSave,
    state: nextState,
    deducted: SKY_ISLAND_CORE_COST,
  };
}

export function setSkyIslandAltitudeMode(
  state: SkyIslandCoreState | null | undefined,
  mode: SkyIslandAltitudeMode,
): SkyIslandCoreState {
  const clean = sanitizeSkyIslandCoreState(state);
  const safeMode = resolveAltitudeMode(mode);
  if (clean.altitudeMode === safeMode) {
    return clean;
  }
  return {
    ...clean,
    altitudeMode: safeMode,
  };
}

export function stabilizeSkyIslandAether(
  state: SkyIslandCoreState | null | undefined,
  options?: { readonly nowIso?: string },
): SkyIslandCoreState {
  const clean = sanitizeSkyIslandCoreState(state);
  if (!clean.isConstructed) {
    return clean;
  }
  const nowIso =
    typeof options?.nowIso === 'string' && options.nowIso.trim().length > 0
      ? options.nowIso.trim()
      : new Date().toISOString();
  return {
    ...clean,
    aetherStabilityPercent: 100,
    lastStabilizedAtIso: nowIso,
    totalStabilizations: clean.totalStabilizations + 1,
  };
}

export function advanceSkyIslandTick(
  state: SkyIslandCoreState | null | undefined,
  _save?: SkyIslandSaveLike | null,
): SkyIslandCoreState {
  const clean = sanitizeSkyIslandCoreState(state);
  if (!clean.isConstructed) {
    return clean;
  }
  const preset = SKY_ISLAND_ALTITUDE_PRESETS[clean.altitudeMode];
  const nextStability = Math.round(
    clampFinite(clean.aetherStabilityPercent + preset.stabilityDeltaPerTick, 0, 100, 100),
  );
  return {
    ...clean,
    aetherStabilityPercent: nextStability,
    ticksElapsed: clean.ticksElapsed + 1,
  };
}

export function createSkyIslandSnapshotBuffer(): SkyIslandSnapshot {
  return {
    isConstructed: false,
    isUnlockedByLevel: false,
    mainHouseLevel: 1,
    altitudeMode: 'cloud_trade_lane',
    altitudeTitleFa: SKY_ISLAND_ALTITUDE_PRESETS.cloud_trade_lane.titleFa,
    altitudeShortLabelFa: SKY_ISLAND_ALTITUDE_PRESETS.cloud_trade_lane.shortLabelFa,
    aetherStabilityPercent: 100,
    needsStabilization: false,
    isCriticalStability: false,
    efficiencyFactor: 0,
    energyBonusRatio: 0,
    energyBonusPercent: 0,
    tradeBonusRatio: 0,
    tradeBonusPercent: 0,
    wisdomBonusRatio: 0,
    wisdomBonusPercent: 0,
    resilienceBonusRatio: 0,
    resilienceBonusPercent: 0,
    stabilityDeltaPerTick: 0,
    stormImmune: false,
    hoverHeightMeters: SKY_ISLAND_ALTITUDE_PRESETS.cloud_trade_lane.hoverHeightMeters,
    activeDistrictCount: 0,
    totalRoadmapPhases: SKY_ISLAND_ROADMAP_TOTAL_PHASES,
    completedRoadmapPhases: 0,
  };
}

/**
 * STRICT Zero-Allocation snapshot computation.
 * Mutates `out` in place with zero heap allocations.
 */
export function computeSkyIslandSnapshotInto(
  out: SkyIslandSnapshot,
  save: SkyIslandSaveLike | null | undefined,
  state?: SkyIslandCoreState | null,
): SkyIslandSnapshot {
  const mainHouseLevel = resolveMainHouseLevel(save);
  const srcState = state ?? save?.skyIslandCore ?? null;

  let isConstructed = false;
  let altitudeMode: SkyIslandAltitudeMode = 'cloud_trade_lane';
  let stability = 100;
  let districtCount = 0;

  if (srcState && typeof srcState === 'object') {
    const rawBuilt = srcState.builtDistrictIds;
    let hasCoreInList = false;
    if (Array.isArray(rawBuilt)) {
      districtCount = rawBuilt.length;
      for (let i = 0; i < rawBuilt.length; i += 1) {
        if (rawBuilt[i] === SKY_ISLAND_CORE_DISTRICT_ID) {
          hasCoreInList = true;
          break;
        }
      }
    }
    isConstructed = Boolean(srcState.isConstructed || hasCoreInList);
    if (isConstructed && districtCount === 0) {
      districtCount = 1;
    }
    altitudeMode = resolveAltitudeMode(srcState.altitudeMode);
    stability = Math.round(clampFinite(srcState.aetherStabilityPercent, 0, 100, 100));
  }

  const preset = SKY_ISLAND_ALTITUDE_PRESETS[altitudeMode];
  const isUnlockedByLevel = mainHouseLevel >= SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL;

  out.isConstructed = isConstructed;
  out.isUnlockedByLevel = isUnlockedByLevel;
  out.mainHouseLevel = mainHouseLevel;
  out.altitudeMode = altitudeMode;
  out.altitudeTitleFa = preset.titleFa;
  out.altitudeShortLabelFa = preset.shortLabelFa;
  out.aetherStabilityPercent = stability;
  out.hoverHeightMeters = preset.hoverHeightMeters;
  out.totalRoadmapPhases = SKY_ISLAND_ROADMAP_TOTAL_PHASES;

  if (!isConstructed) {
    out.needsStabilization = false;
    out.isCriticalStability = false;
    out.efficiencyFactor = 0;
    out.energyBonusRatio = 0;
    out.energyBonusPercent = 0;
    out.tradeBonusRatio = 0;
    out.tradeBonusPercent = 0;
    out.wisdomBonusRatio = 0;
    out.wisdomBonusPercent = 0;
    out.resilienceBonusRatio = 0;
    out.resilienceBonusPercent = 0;
    out.stabilityDeltaPerTick = 0;
    out.stormImmune = false;
    out.activeDistrictCount = 0;
    out.completedRoadmapPhases = 0;
    return out;
  }

  // Linearly scale efficiency from 1.0 (at 100% stability) down to guaranteed floor 0.6 (at 0% stability)
  const rawEff =
    SKY_ISLAND_MIN_EFFICIENCY_FLOOR +
    (1 - SKY_ISLAND_MIN_EFFICIENCY_FLOOR) * (stability * 0.01);
  const efficiencyFactor = clampFinite(rawEff, SKY_ISLAND_MIN_EFFICIENCY_FLOOR, 1, 1);

  const energyRatio = preset.energyBonusRatio * efficiencyFactor;
  const tradeRatio = preset.tradeBonusRatio * efficiencyFactor;
  const wisdomRatio = preset.wisdomBonusRatio * efficiencyFactor;
  const resilienceRatio = preset.resilienceBonusRatio * efficiencyFactor;

  out.needsStabilization = stability < 100;
  out.isCriticalStability = stability <= SKY_ISLAND_STABILITY_WARNING_THRESHOLD;
  out.efficiencyFactor = efficiencyFactor;
  out.energyBonusRatio = energyRatio;
  out.energyBonusPercent = Math.round(energyRatio * 100);
  out.tradeBonusRatio = tradeRatio;
  out.tradeBonusPercent = Math.round(tradeRatio * 100);
  out.wisdomBonusRatio = wisdomRatio;
  out.wisdomBonusPercent = Math.round(wisdomRatio * 100);
  out.resilienceBonusRatio = resilienceRatio;
  out.resilienceBonusPercent = Math.round(resilienceRatio * 100);
  out.stabilityDeltaPerTick = preset.stabilityDeltaPerTick;
  out.stormImmune = preset.stormImmune;
  out.activeDistrictCount = districtCount;
  out.completedRoadmapPhases = SKY_ISLAND_ROADMAP_CURRENT_PHASE;
  return out;
}

export function computeSkyIslandSnapshot(
  save: SkyIslandSaveLike | null | undefined,
  state?: SkyIslandCoreState | null,
): SkyIslandSnapshot {
  return computeSkyIslandSnapshotInto(createSkyIslandSnapshotBuffer(), save, state);
}

// Reusable scratch buffer strictly for synchronous scalar bonus helpers (zero per-call alloc).
const _bonusScratchSnapshot = createSkyIslandSnapshotBuffer();

function applyRatioBonusSafely(baseValue: number, ratio: number): number {
  const safeBase = safeNonNegativeFinite(baseValue, 0);
  if (safeBase === 0) return 0;
  const safeRatio = clampFinite(ratio, 0, 2, 0);
  return safeBase * (1 + safeRatio);
}

export function applySkyIslandEnergyBonus(
  baseEnergy: number,
  save: SkyIslandSaveLike | null | undefined,
  state?: SkyIslandCoreState | null,
): number {
  const snap = computeSkyIslandSnapshotInto(_bonusScratchSnapshot, save, state);
  return applyRatioBonusSafely(baseEnergy, snap.isConstructed ? snap.energyBonusRatio : 0);
}

export function applySkyIslandTradeBonus(
  baseTradeGold: number,
  save: SkyIslandSaveLike | null | undefined,
  state?: SkyIslandCoreState | null,
): number {
  const snap = computeSkyIslandSnapshotInto(_bonusScratchSnapshot, save, state);
  return applyRatioBonusSafely(baseTradeGold, snap.isConstructed ? snap.tradeBonusRatio : 0);
}

export function applySkyIslandWisdomBonus(
  baseWisdom: number,
  save: SkyIslandSaveLike | null | undefined,
  state?: SkyIslandCoreState | null,
): number {
  const snap = computeSkyIslandSnapshotInto(_bonusScratchSnapshot, save, state);
  return applyRatioBonusSafely(baseWisdom, snap.isConstructed ? snap.wisdomBonusRatio : 0);
}

export interface SkyIslandRenderGuardInput {
  readonly isConstructed: boolean;
  readonly mainHouseLevel?: number | null;
  readonly isHellModeActive?: boolean;
  readonly isUnderwater?: boolean;
}

/**
 * Enforces the Lv.1 serenity rule and suppresses the floating island in Hell / Underwater scenes.
 */
export function shouldRenderSkyIsland3D(input: SkyIslandRenderGuardInput): boolean {
  if (!input || !input.isConstructed) return false;
  if (input.isHellModeActive) return false;
  if (input.isUnderwater) return false;
  const safeLevel = clampFinite(input.mainHouseLevel, 1, 999, 1);
  return safeLevel >= SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL;
}

export function shouldShowSkyIslandMenuEntry(input: {
  readonly mainHouseLevel?: number | null;
  readonly isConstructed?: boolean;
}): boolean {
  if (input?.isConstructed) return true;
  const safeLevel = clampFinite(input?.mainHouseLevel, 1, 999, 1);
  return safeLevel >= SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL;
}
