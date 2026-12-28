/**
 * Pure, Deterministic Main House (Town Hall) Progression & Profession Unlock Engine.
 *
 * Connects every citizen profession (`CitizenRoutineRole`, `CityAgentRole`, and
 * `JobBranchId`) to a dedicated Low-Poly 3D workplace building and gates unlocks
 * step-by-step by Main House / Town Hall Level (Lv.1 -> Lv.5).
 *
 * Guarantees:
 * - Zero side effects on import, SSR/Vitest safe (no `window`, `document`, or WebGL).
 * - All numeric inputs guarded with `Number.isFinite` and clamped cleanly.
 * - Zero soft-locks against `townHallUpgradeRequirementsEngine`:
 *   - Lv.1 -> Lv.2 requires `house`, `farm`, `water_mill` (all unlocked at Lv.1).
 *   - Lv.2 -> Lv.3 requires `barracks` (unlocked at Lv.2).
 *   - Lv.3 -> Lv.4 requires `lab` (unlocked at Lv.3).
 * - 100% `schemaVersion: 2` backward compatibility: previously built structures
 *   are never locked, hidden, or removed even if Town Hall level is lower.
 */

import type { JobBranchId } from './civilizationProgressionEngine';
import type { CitizenRoutineRole } from './livingWorldRoutines';
import { MAX_BUILDING_LEVEL } from './buildingUpgrade5TierConfig';

export const MAIN_HOUSE_MIN_LEVEL = 1;
export const MAIN_HOUSE_MAX_LEVEL = MAX_BUILDING_LEVEL;

export type ProfessionSourceKind =
  | 'citizen_routine'
  | 'city_agent'
  | 'job_branch'
  | 'economy_building';

export type ProfessionBuildingKey =
  | 'house'
  | 'farm'
  | 'bakery'
  | 'water_mill'
  | 'barracks'
  | 'blacksmith'
  | 'market'
  | 'fishing_dock'
  | 'mine_shaft'
  | 'school'
  | 'lab'
  | 'craftsman_workshop'
  | 'hunter_guild'
  | 'university'
  | 'healing_house'
  | 'arts_pavilion';

export type NewWorkplaceBuildingKey =
  | 'market'
  | 'fishing_dock'
  | 'mine_shaft'
  | 'craftsman_workshop'
  | 'hunter_guild'
  | 'healing_house'
  | 'arts_pavilion';

export interface ProfessionUnlockEntry {
  readonly id: string;
  readonly source: ProfessionSourceKind;
  readonly citizenRole?: CitizenRoutineRole;
  readonly titleFa: string;
  readonly buildingKey: ProfessionBuildingKey;
  readonly buildingTitleFa: string;
  readonly meshComponentName: string;
  readonly isExistingMesh: boolean;
  readonly unlockMainHouseLevel: 1 | 2 | 3 | 4 | 5;
  readonly linkedJobBranchIds: readonly JobBranchId[];
  readonly linkedBuildOptionIds: readonly string[];
}

export interface MainHouseUnlockDiff {
  readonly previousLevel: number;
  readonly nextLevel: number;
  readonly unlockedProfessions: readonly ProfessionUnlockEntry[];
  readonly unlockedBuildingTitlesFa: readonly string[];
  readonly unlockedProfessionTitlesFa: readonly string[];
}

export interface ProfessionWorkplacePlacementSpec {
  readonly id: string;
  readonly buildingKey: NewWorkplaceBuildingKey;
  readonly titleFa: string;
  readonly x: number;
  readonly z: number;
  readonly rotationY: number;
  readonly scale: number;
  readonly footprintRadius: number;
  readonly unlockMainHouseLevel: 1 | 2 | 3 | 4 | 5;
}

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const;

export function toPersianDigits(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  return String(safe).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

/**
 * Clamps any Main House / Town Hall level safely to [1, MAIN_HOUSE_MAX_LEVEL].
 */
export function sanitizeMainHouseLevel(level?: number): number {
  if (typeof level !== 'number' || !Number.isFinite(level)) {
    return MAIN_HOUSE_MIN_LEVEL;
  }
  const floored = Math.floor(level);
  if (floored < MAIN_HOUSE_MIN_LEVEL) return MAIN_HOUSE_MIN_LEVEL;
  if (floored > MAIN_HOUSE_MAX_LEVEL) return MAIN_HOUSE_MAX_LEVEL;
  return floored;
}

/**
 * Complete unified registry connecting EVERY profession/role discovered in the codebase:
 * - All 11 `CitizenRoutineRole` values from `livingWorldRoutines.ts`
 * - `merchant` from `cityDailyRoutineRouter.ts`
 * - `water_miller` (`water_mill` economy building)
 * - Remaining `JobBranchId` specializations (`medicine`, `arts_media`)
 *
 * Every entry maps to exactly one dedicated 3D building (`StaticMergedGroup`).
 */
export const PROFESSION_UNLOCK_REGISTRY: readonly ProfessionUnlockEntry[] = Object.freeze([
  // ─── Level 1: Core Survival, Settlement & Governance ─────────────────────────
  Object.freeze({
    id: 'citizen',
    source: 'citizen_routine',
    citizenRole: 'citizen',
    titleFa: 'شهروند و کارگزار محلی',
    buildingKey: 'house',
    buildingTitleFa: 'خانه مسکونی',
    meshComponentName: 'ProceduralHouseMesh',
    isExistingMesh: true,
    unlockMainHouseLevel: 1,
    linkedJobBranchIds: Object.freeze(['governance'] as const),
    linkedBuildOptionIds: Object.freeze(['house'] as const),
  }),
  Object.freeze({
    id: 'farmer',
    source: 'citizen_routine',
    citizenRole: 'farmer',
    titleFa: 'کشاورز',
    buildingKey: 'farm',
    buildingTitleFa: 'مزرعه انرژی',
    meshComponentName: 'ProceduralFarmMesh',
    isExistingMesh: true,
    unlockMainHouseLevel: 1,
    linkedJobBranchIds: Object.freeze(['nature_food'] as const),
    linkedBuildOptionIds: Object.freeze(['farm'] as const),
  }),
  Object.freeze({
    id: 'baker',
    source: 'citizen_routine',
    citizenRole: 'baker',
    titleFa: 'نانوا',
    buildingKey: 'bakery',
    buildingTitleFa: 'نانوایی و غله‌خانه',
    meshComponentName: 'BakeryBuildingMesh',
    isExistingMesh: true,
    unlockMainHouseLevel: 1,
    linkedJobBranchIds: Object.freeze([] as const),
    linkedBuildOptionIds: Object.freeze(['bakery'] as const),
  }),
  Object.freeze({
    id: 'water_miller',
    source: 'economy_building',
    titleFa: 'آسیاب‌بان و مسئول آب',
    buildingKey: 'water_mill',
    buildingTitleFa: 'آسیاب آب',
    meshComponentName: 'ProceduralWaterMillMesh',
    isExistingMesh: true,
    unlockMainHouseLevel: 1,
    linkedJobBranchIds: Object.freeze(['mining_water'] as const),
    linkedBuildOptionIds: Object.freeze(['water_mill', 'watermill'] as const),
  }),

  // ─── Level 2: Defense, Forge, Trade & Coastal/Mining Expansion ───────────────
  Object.freeze({
    id: 'soldier',
    source: 'citizen_routine',
    citizenRole: 'soldier',
    titleFa: 'سرباز نگهبان دهکده',
    buildingKey: 'barracks',
    buildingTitleFa: 'سربازخانه',
    meshComponentName: 'ProceduralBarracksMesh',
    isExistingMesh: true,
    unlockMainHouseLevel: 2,
    linkedJobBranchIds: Object.freeze(['military'] as const),
    linkedBuildOptionIds: Object.freeze(['barracks'] as const),
  }),
  Object.freeze({
    id: 'blacksmith',
    source: 'citizen_routine',
    citizenRole: 'blacksmith',
    titleFa: 'آهنگر',
    buildingKey: 'blacksmith',
    buildingTitleFa: 'آهنگری و زرادخانه',
    meshComponentName: 'BlacksmithForgeMesh',
    isExistingMesh: true,
    unlockMainHouseLevel: 2,
    linkedJobBranchIds: Object.freeze(['industry'] as const),
    linkedBuildOptionIds: Object.freeze(['blacksmith'] as const),
  }),
  Object.freeze({
    id: 'merchant',
    source: 'city_agent',
    titleFa: 'بازرگان و انباردار',
    buildingKey: 'market',
    buildingTitleFa: 'بازارچه و انبار تجاری',
    meshComponentName: 'MarketWarehouseMesh',
    isExistingMesh: false,
    unlockMainHouseLevel: 2,
    linkedJobBranchIds: Object.freeze(['trade'] as const),
    linkedBuildOptionIds: Object.freeze(['market'] as const),
  }),
  Object.freeze({
    id: 'fisher',
    source: 'citizen_routine',
    citizenRole: 'fisher',
    titleFa: 'صیاد و ماهیگیر',
    buildingKey: 'fishing_dock',
    buildingTitleFa: 'اسکله و کلبه صیادی',
    meshComponentName: 'FishingDockMesh',
    isExistingMesh: false,
    unlockMainHouseLevel: 2,
    linkedJobBranchIds: Object.freeze([] as const),
    linkedBuildOptionIds: Object.freeze([] as const),
  }),
  Object.freeze({
    id: 'miner',
    source: 'citizen_routine',
    citizenRole: 'miner',
    titleFa: 'معدن‌چی',
    buildingKey: 'mine_shaft',
    buildingTitleFa: 'کارگاه معدن و استخراج',
    meshComponentName: 'MineShaftMesh',
    isExistingMesh: false,
    unlockMainHouseLevel: 2,
    linkedJobBranchIds: Object.freeze(['mining_water'] as const),
    linkedBuildOptionIds: Object.freeze([] as const),
  }),

  // ─── Level 3: Education, Craftsmanship & Laboratory Research ─────────────────
  Object.freeze({
    id: 'child_student',
    source: 'citizen_routine',
    citizenRole: 'child_student',
    titleFa: 'کودک و دانش‌آموز',
    buildingKey: 'school',
    buildingTitleFa: 'مدرسه',
    meshComponentName: 'SchoolBuildingMesh',
    isExistingMesh: true,
    unlockMainHouseLevel: 3,
    linkedJobBranchIds: Object.freeze([] as const),
    linkedBuildOptionIds: Object.freeze(['school'] as const),
  }),
  Object.freeze({
    id: 'lab_researcher',
    source: 'economy_building',
    titleFa: 'پژوهشگر آزمایشگاه',
    buildingKey: 'lab',
    buildingTitleFa: 'آزمایشگاه دانش',
    meshComponentName: 'ProceduralLabMesh',
    isExistingMesh: true,
    unlockMainHouseLevel: 3,
    linkedJobBranchIds: Object.freeze(['science_edu'] as const),
    linkedBuildOptionIds: Object.freeze(['lab', 'laboratory'] as const),
  }),
  Object.freeze({
    id: 'craftsman',
    source: 'citizen_routine',
    citizenRole: 'craftsman',
    titleFa: 'صنعتگر کارگاه',
    buildingKey: 'craftsman_workshop',
    buildingTitleFa: 'کارگاه صنعتگری و پیشه‌وری',
    meshComponentName: 'CraftsmanWorkshopMesh',
    isExistingMesh: false,
    unlockMainHouseLevel: 3,
    linkedJobBranchIds: Object.freeze(['industry'] as const),
    linkedBuildOptionIds: Object.freeze([] as const),
  }),

  // ─── Level 4: Higher Academy, Hunter Guild & Medicine ────────────────────────
  Object.freeze({
    id: 'scholar',
    source: 'citizen_routine',
    citizenRole: 'scholar',
    titleFa: 'استاد و دانش‌پژوه',
    buildingKey: 'university',
    buildingTitleFa: 'دانشگاه و آکادمی',
    meshComponentName: 'UniversityAcademyMesh',
    isExistingMesh: true,
    unlockMainHouseLevel: 4,
    linkedJobBranchIds: Object.freeze(['science_edu'] as const),
    linkedBuildOptionIds: Object.freeze(['academy', 'university'] as const),
  }),
  Object.freeze({
    id: 'hunter_guild',
    source: 'citizen_routine',
    citizenRole: 'hunter_guild',
    titleFa: 'شکارچی صنف',
    buildingKey: 'hunter_guild',
    buildingTitleFa: 'انجمن شکارچیان',
    meshComponentName: 'HunterGuildOutpostMesh',
    isExistingMesh: false,
    unlockMainHouseLevel: 4,
    linkedJobBranchIds: Object.freeze(['hunter_guild'] as const),
    linkedBuildOptionIds: Object.freeze([] as const),
  }),
  Object.freeze({
    id: 'medicine',
    source: 'job_branch',
    titleFa: 'پزشک و کیمیاگر زیستی',
    buildingKey: 'healing_house',
    buildingTitleFa: 'درمانگاه و داروخانه',
    meshComponentName: 'HealingHouseMesh',
    isExistingMesh: false,
    unlockMainHouseLevel: 4,
    linkedJobBranchIds: Object.freeze(['medicine'] as const),
    linkedBuildOptionIds: Object.freeze([] as const),
  }),

  // ─── Level 5: Grand Culture, Arts & Media ───────────────────────────────────
  Object.freeze({
    id: 'arts_media',
    source: 'job_branch',
    titleFa: 'هنرمند و خنیاگر',
    buildingKey: 'arts_pavilion',
    buildingTitleFa: 'تالار هنر و فرهنگ',
    meshComponentName: 'ArtsPavilionMesh',
    isExistingMesh: false,
    unlockMainHouseLevel: 5,
    linkedJobBranchIds: Object.freeze(['arts_media'] as const),
    linkedBuildOptionIds: Object.freeze([] as const),
  }),
]);

/**
 * Deterministic non-overlapping placement ring for the 7 new lightweight
 * `StaticMergedGroup` workplace buildings around the player's village outskirts
 * (spaced outside the inner starter ring `VILLAGE_BUILDINGS` radius ~6.2 so zero
 * collisions occur with existing houses, forge, bakery, school, or barracks).
 */
export const PROFESSION_WORKPLACE_SPECS: readonly ProfessionWorkplacePlacementSpec[] = Object.freeze([
  Object.freeze({
    id: 'workplace_market_warehouse',
    buildingKey: 'market',
    titleFa: 'بازارچه و انبار تجاری',
    x: 0.0,
    z: 8.65,
    rotationY: Math.PI,
    scale: 1.04,
    footprintRadius: 0.85,
    unlockMainHouseLevel: 2,
  }),
  Object.freeze({
    id: 'workplace_fishing_dock',
    buildingKey: 'fishing_dock',
    titleFa: 'اسکله و کلبه صیادی',
    x: 7.45,
    z: 5.85,
    rotationY: -2.2,
    scale: 1.02,
    footprintRadius: 0.82,
    unlockMainHouseLevel: 2,
  }),
  Object.freeze({
    id: 'workplace_mine_shaft',
    buildingKey: 'mine_shaft',
    titleFa: 'کارگاه معدن و استخراج',
    x: -7.95,
    z: -4.65,
    rotationY: 1.05,
    scale: 1.04,
    footprintRadius: 0.86,
    unlockMainHouseLevel: 2,
  }),
  Object.freeze({
    id: 'workplace_craftsman_workshop',
    buildingKey: 'craftsman_workshop',
    titleFa: 'کارگاه صنعتگری و پیشه‌وری',
    x: -7.65,
    z: 5.35,
    rotationY: 2.15,
    scale: 1.0,
    footprintRadius: 0.8,
    unlockMainHouseLevel: 3,
  }),
  Object.freeze({
    id: 'workplace_hunter_guild',
    buildingKey: 'hunter_guild',
    titleFa: 'انجمن شکارچیان',
    x: 1.65,
    z: -8.95,
    rotationY: -0.18,
    scale: 1.04,
    footprintRadius: 0.86,
    unlockMainHouseLevel: 4,
  }),
  Object.freeze({
    id: 'workplace_healing_house',
    buildingKey: 'healing_house',
    titleFa: 'درمانگاه و داروخانه',
    x: 8.65,
    z: -2.35,
    rotationY: -1.32,
    scale: 1.0,
    footprintRadius: 0.82,
    unlockMainHouseLevel: 4,
  }),
  Object.freeze({
    id: 'workplace_arts_pavilion',
    buildingKey: 'arts_pavilion',
    titleFa: 'تالار هنر و فرهنگ',
    x: -3.85,
    z: -8.75,
    rotationY: 0.42,
    scale: 1.08,
    footprintRadius: 0.92,
    unlockMainHouseLevel: 5,
  }),
]);

const BUILDING_UNLOCK_LEVEL_MAP: Readonly<Record<string, 1 | 2 | 3 | 4 | 5>> = Object.freeze({
  // Always available starter structures
  town_hall: 1,
  temple: 1,
  house: 1,
  residential: 1,
  farm: 1,
  bakery: 1,
  water_mill: 1,
  watermill: 1,

  // Level 2 unlocks
  barracks: 2,
  blacksmith: 2,
  forge: 2,
  market: 2,
  warehouse: 2,
  fishing_dock: 2,
  fisher: 2,
  mine_shaft: 2,
  miner: 2,

  // Level 3 unlocks
  school: 3,
  lab: 3,
  laboratory: 3,
  craftsman_workshop: 3,
  craftsman: 3,

  // Level 4 unlocks
  university: 4,
  academy: 4,
  scholar: 4,
  hunter_guild: 4,
  healing_house: 4,
  medicine: 4,

  // Level 5 unlocks
  arts_pavilion: 5,
  arts_media: 5,
});

function normalizeBuildingKey(rawKey?: string | null): string {
  if (typeof rawKey !== 'string') return '';
  return rawKey.trim().toLowerCase().replace(/[\s-]+/g, '_');
}

/**
 * Returns the Main House / Town Hall level required to unlock a given building
 * or build-option ID. Defaults safely to `1` for unknown/legacy keys.
 */
export function getRequiredMainHouseLevelForBuilding(buildingKey?: string | null): 1 | 2 | 3 | 4 | 5 {
  const normalized = normalizeBuildingKey(buildingKey);
  if (!normalized) return 1;
  return BUILDING_UNLOCK_LEVEL_MAP[normalized] ?? 1;
}

/**
 * Checks whether a building is unlocked for construction at `mainHouseLevel`.
 * Preserves 100% `schemaVersion: 2` backward compatibility: if `alreadyBuiltCount > 0`,
 * the structure is never treated as locked.
 */
export function isBuildingUnlockedAtMainHouseLevel(
  buildingKey: string | null | undefined,
  mainHouseLevel: number,
  alreadyBuiltCount = 0,
): boolean {
  const safeBuilt =
    typeof alreadyBuiltCount === 'number' && Number.isFinite(alreadyBuiltCount)
      ? Math.max(0, Math.floor(alreadyBuiltCount))
      : 0;
  if (safeBuilt > 0) return true;
  const safeLevel = sanitizeMainHouseLevel(mainHouseLevel);
  return safeLevel >= getRequiredMainHouseLevelForBuilding(buildingKey);
}

/**
 * Returns whether a 3D profession/workplace building should be visible in the village.
 * Respects `schemaVersion: 2`: if `alreadyBuilt === true`, always remains visible.
 */
export function shouldShowProfessionBuilding3D(
  buildingKey: string | null | undefined,
  mainHouseLevel: number,
  alreadyBuilt = false,
): boolean {
  return isBuildingUnlockedAtMainHouseLevel(buildingKey, mainHouseLevel, alreadyBuilt ? 1 : 0);
}

/**
 * Returns a transparent Persian lock label (e.g. `بازگشایی در سطح ۳ خانه اصلی`)
 * while locked, or `null` when unlocked.
 */
export function getBuildingLockBadgeFa(
  buildingKey: string | null | undefined,
  mainHouseLevel: number,
  alreadyBuiltCount = 0,
): string | null {
  if (isBuildingUnlockedAtMainHouseLevel(buildingKey, mainHouseLevel, alreadyBuiltCount)) {
    return null;
  }
  const reqLevel = getRequiredMainHouseLevelForBuilding(buildingKey);
  return `بازگشایی در سطح ${toPersianDigits(reqLevel)} خانه اصلی`;
}

/**
 * Returns all professions unlocked at or below `mainHouseLevel`.
 */
export function getUnlockedProfessionsForMainHouseLevel(
  mainHouseLevel: number,
): ProfessionUnlockEntry[] {
  const safeLevel = sanitizeMainHouseLevel(mainHouseLevel);
  return PROFESSION_UNLOCK_REGISTRY.filter((entry) => entry.unlockMainHouseLevel <= safeLevel);
}

/**
 * Computes the exact professions and buildings newly unlocked when upgrading
 * the Main House from `previousLevel` to `nextLevel`.
 */
export function getNewlyUnlockedContentAtLevel(
  previousLevel: number,
  nextLevel: number,
): MainHouseUnlockDiff {
  const safePrev = sanitizeMainHouseLevel(previousLevel);
  const safeNext = sanitizeMainHouseLevel(nextLevel);
  if (safeNext <= safePrev) {
    return {
      previousLevel: safePrev,
      nextLevel: safeNext,
      unlockedProfessions: [],
      unlockedBuildingTitlesFa: [],
      unlockedProfessionTitlesFa: [],
    };
  }

  const unlockedProfessions = PROFESSION_UNLOCK_REGISTRY.filter(
    (entry) => entry.unlockMainHouseLevel > safePrev && entry.unlockMainHouseLevel <= safeNext,
  );
  const unlockedBuildingTitlesFa = Array.from(
    new Set(unlockedProfessions.map((entry) => entry.buildingTitleFa)),
  );
  const unlockedProfessionTitlesFa = Array.from(
    new Set(unlockedProfessions.map((entry) => entry.titleFa)),
  );

  return {
    previousLevel: safePrev,
    nextLevel: safeNext,
    unlockedProfessions,
    unlockedBuildingTitlesFa,
    unlockedProfessionTitlesFa,
  };
}

/**
 * Formats a concise, motivating Persian notification announcing newly unlocked
 * professions and dedicated buildings after a Main House upgrade.
 */
export function formatMainHouseUnlockNotificationFa(
  previousLevel: number,
  nextLevel: number,
): string | null {
  const diff = getNewlyUnlockedContentAtLevel(previousLevel, nextLevel);
  if (diff.unlockedProfessions.length === 0) {
    return null;
  }
  const items = diff.unlockedProfessions.map(
    (entry) => `${entry.titleFa} (${entry.buildingTitleFa})`,
  );
  return `آفرین! با ارتقا به سطح ${toPersianDigits(diff.nextLevel)} خانه اصلی باز شدند: ${items.join('، ')}`;
}

/**
 * Finds the placement spec for one of the new outer workplace buildings.
 */
export function getProfessionWorkplaceSpec(
  buildingKey: NewWorkplaceBuildingKey,
): ProfessionWorkplacePlacementSpec | undefined {
  return PROFESSION_WORKPLACE_SPECS.find((spec) => spec.buildingKey === buildingKey);
}

// ─── Player-Buildable Profession Workplaces (Save-Scoped, Atomic) ────────────

export interface ProfessionWorkplaceBuildCost {
  readonly gold: number;
  readonly energy: number;
  readonly descriptionFa: string;
}

/**
 * Balanced, anti-soft-lock costs to construct each profession workplace from
 * `PROFESSION_UNLOCK_REGISTRY` in the construction menu.
 */
export const PROFESSION_WORKPLACE_BUILD_COSTS: Readonly<
  Record<string, ProfessionWorkplaceBuildCost>
> = Object.freeze({
  bakery: Object.freeze({
    gold: 70,
    energy: 10,
    descriptionFa: 'تأمین نان و خوراک · +۴ انرژی، +۲ رشد جمعیت و +۱ طلا در هر چرخه',
  }),
  blacksmith: Object.freeze({
    gold: 120,
    energy: 20,
    descriptionFa: 'آهنگری و ساخت ابزار · +۳ توان رزمی و +۲ طلا در هر چرخه',
  }),
  market: Object.freeze({
    gold: 145,
    energy: 22,
    descriptionFa: 'بازرگانی و انبار · +۶ طلا و +۲ انرژی در هر چرخه',
  }),
  fishing_dock: Object.freeze({
    gold: 125,
    energy: 18,
    descriptionFa: 'صید و تأمین آب · +۴ انرژی، +۱٫۵٪ آب و +۲ طلا در هر چرخه',
  }),
  mine_shaft: Object.freeze({
    gold: 135,
    energy: 22,
    descriptionFa: 'استخراج سنگ و کانی · +۵ طلا و +۲ توان رزمی در هر چرخه',
  }),
  school: Object.freeze({
    gold: 210,
    energy: 32,
    descriptionFa: 'آموزش کودکان · +۳ دانش و +۱ طلا در هر چرخه',
  }),
  craftsman_workshop: Object.freeze({
    gold: 240,
    energy: 36,
    descriptionFa: 'تولید ابزار ظریف · +۴ طلا و +۲ انرژی در هر چرخه',
  }),
  university: Object.freeze({
    gold: 400,
    energy: 60,
    descriptionFa: 'پژوهش پیشرفته · +۵ دانش و +۲ طلا در هر چرخه',
  }),
  hunter_guild: Object.freeze({
    gold: 360,
    energy: 55,
    descriptionFa: 'شکار و غنایم · +۴ توان رزمی و +۴ طلا در هر چرخه',
  }),
  healing_house: Object.freeze({
    gold: 340,
    energy: 50,
    descriptionFa: 'درمان و تندرستی · +۳ انرژی، +۲ رشد جمعیت و +۲ طلا در هر چرخه',
  }),
  arts_pavilion: Object.freeze({
    gold: 540,
    energy: 80,
    descriptionFa: 'هنر و فرهنگ · +۳ دانش، +۴ طلا و +۲ رشد جمعیت در هر چرخه',
  }),
});

export interface ProfessionWorkplaceCycleYield {
  readonly goldPerCycle: number;
  readonly energyRate: number;
  readonly powerRate: number;
  readonly wisdomRate: number;
  readonly populationRate: number;
  readonly waterCoveragePerCycle: number;
}

const ZERO_WORKPLACE_CYCLE_YIELD: ProfessionWorkplaceCycleYield = Object.freeze({
  goldPerCycle: 0,
  energyRate: 0,
  powerRate: 0,
  wisdomRate: 0,
  populationRate: 0,
  waterCoveragePerCycle: 0,
});

/**
 * Deterministic, real per-cycle economic bonuses granted when each guild
 * workplace is built so players experience tangible gold/energy/water/food/wisdom
 * returns every cycle.
 */
export const PROFESSION_WORKPLACE_CYCLE_YIELDS: Readonly<
  Record<string, ProfessionWorkplaceCycleYield>
> = Object.freeze({
  bakery: Object.freeze({
    goldPerCycle: 1,
    energyRate: 4,
    powerRate: 0,
    wisdomRate: 0,
    populationRate: 2,
    waterCoveragePerCycle: 0,
  }),
  blacksmith: Object.freeze({
    goldPerCycle: 2,
    energyRate: 0,
    powerRate: 3,
    wisdomRate: 0,
    populationRate: 0,
    waterCoveragePerCycle: 0,
  }),
  market: Object.freeze({
    goldPerCycle: 6,
    energyRate: 2,
    powerRate: 0,
    wisdomRate: 0,
    populationRate: 0,
    waterCoveragePerCycle: 0,
  }),
  fishing_dock: Object.freeze({
    goldPerCycle: 2,
    energyRate: 4,
    powerRate: 0,
    wisdomRate: 0,
    populationRate: 0,
    waterCoveragePerCycle: 1.5,
  }),
  mine_shaft: Object.freeze({
    goldPerCycle: 5,
    energyRate: 0,
    powerRate: 2,
    wisdomRate: 0,
    populationRate: 0,
    waterCoveragePerCycle: 0,
  }),
  school: Object.freeze({
    goldPerCycle: 1,
    energyRate: 0,
    powerRate: 0,
    wisdomRate: 3,
    populationRate: 0,
    waterCoveragePerCycle: 0,
  }),
  craftsman_workshop: Object.freeze({
    goldPerCycle: 4,
    energyRate: 2,
    powerRate: 0,
    wisdomRate: 0,
    populationRate: 0,
    waterCoveragePerCycle: 0,
  }),
  university: Object.freeze({
    goldPerCycle: 2,
    energyRate: 0,
    powerRate: 0,
    wisdomRate: 5,
    populationRate: 0,
    waterCoveragePerCycle: 0,
  }),
  hunter_guild: Object.freeze({
    goldPerCycle: 4,
    energyRate: 0,
    powerRate: 4,
    wisdomRate: 0,
    populationRate: 0,
    waterCoveragePerCycle: 0,
  }),
  healing_house: Object.freeze({
    goldPerCycle: 2,
    energyRate: 3,
    powerRate: 0,
    wisdomRate: 0,
    populationRate: 2,
    waterCoveragePerCycle: 0,
  }),
  arts_pavilion: Object.freeze({
    goldPerCycle: 4,
    energyRate: 0,
    powerRate: 0,
    wisdomRate: 3,
    populationRate: 2,
    waterCoveragePerCycle: 0,
  }),
});

export const WORKSHOP_MIN_LEVEL = 1 as const;
export const WORKSHOP_MAX_LEVEL = 5 as const;
export const PROFESSION_WORKPLACE_LEVELS_STORAGE_PREFIX = 'takvin_profession_workplace_levels_';

export type ProfessionWorkplaceLevelsMap = Record<string, number>;

export function sanitizeWorkshopLevel(raw: unknown): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num)) return WORKSHOP_MIN_LEVEL;
  const rounded = Math.floor(num);
  if (rounded < WORKSHOP_MIN_LEVEL) return WORKSHOP_MIN_LEVEL;
  if (rounded > WORKSHOP_MAX_LEVEL) return WORKSHOP_MAX_LEVEL;
  return rounded;
}

export function getProfessionWorkplaceLevelMultiplier(level: number): number {
  const safeLvl = sanitizeWorkshopLevel(level);
  switch (safeLvl) {
    case 1:
      return 1.0;
    case 2:
      return 1.35;
    case 3:
      return 1.75;
    case 4:
      return 2.2;
    case 5:
      return 2.75;
    default:
      return 1.0;
  }
}

export function getProfessionWorkplaceCycleYield(
  buildingKey: string | null | undefined,
): ProfessionWorkplaceCycleYield {
  const normalized = normalizeBuildingKey(buildingKey);
  if (!normalized) return ZERO_WORKPLACE_CYCLE_YIELD;
  return PROFESSION_WORKPLACE_CYCLE_YIELDS[normalized] ?? ZERO_WORKPLACE_CYCLE_YIELD;
}

export function getProfessionWorkplaceCycleYieldAtLevel(
  buildingKey: string | null | undefined,
  level: number,
): ProfessionWorkplaceCycleYield {
  const base = getProfessionWorkplaceCycleYield(buildingKey);
  const mult = getProfessionWorkplaceLevelMultiplier(level);
  return {
    goldPerCycle: Math.max(0, Math.round(base.goldPerCycle * mult)),
    energyRate: Math.max(0, Math.round(base.energyRate * mult)),
    powerRate: Math.max(0, Math.round(base.powerRate * mult)),
    wisdomRate: Math.max(0, Math.round(base.wisdomRate * mult)),
    populationRate: Math.max(0, Math.round(base.populationRate * mult)),
    waterCoveragePerCycle: Math.max(0, Math.round(base.waterCoveragePerCycle * mult * 10) / 10),
  };
}

export function getProfessionWorkplaceUpgradeCost(
  buildingKey: string | null | undefined,
  currentLevel: number,
): { gold: number; energy: number; isMaxLevel: boolean } {
  const safeLvl = sanitizeWorkshopLevel(currentLevel);
  if (safeLvl >= WORKSHOP_MAX_LEVEL) {
    return { gold: 0, energy: 0, isMaxLevel: true };
  }
  const baseCost = getProfessionWorkplaceBuildCost(buildingKey);
  const scale = 0.7 + safeLvl * 0.45;
  return {
    gold: Math.max(40, Math.round((baseCost.gold * scale) / 10) * 10),
    energy: Math.max(10, Math.round((baseCost.energy * scale) / 5) * 5),
    isMaxLevel: false,
  };
}

export function computeBuiltWorkplacesCycleBonuses(
  builtKeys: readonly string[] | null | undefined,
  levelsMap?: Readonly<Record<string, number>> | null,
): ProfessionWorkplaceCycleYield {
  const safeKeys = sanitizeBuiltProfessionWorkplaces(builtKeys);
  if (safeKeys.length === 0) {
    return ZERO_WORKPLACE_CYCLE_YIELD;
  }
  let goldPerCycle = 0;
  let energyRate = 0;
  let powerRate = 0;
  let wisdomRate = 0;
  let populationRate = 0;
  let waterCoveragePerCycle = 0;

  for (let i = 0; i < safeKeys.length; i += 1) {
    const key = safeKeys[i];
    const lvl = levelsMap && typeof levelsMap === 'object' ? sanitizeWorkshopLevel(levelsMap[key]) : 1;
    const y = getProfessionWorkplaceCycleYieldAtLevel(key, lvl);
    goldPerCycle += y.goldPerCycle;
    energyRate += y.energyRate;
    powerRate += y.powerRate;
    wisdomRate += y.wisdomRate;
    populationRate += y.populationRate;
    waterCoveragePerCycle += y.waterCoveragePerCycle;
  }

  return {
    goldPerCycle: Number.isFinite(goldPerCycle) ? Math.max(0, Math.round(goldPerCycle)) : 0,
    energyRate: Number.isFinite(energyRate) ? Math.max(0, Math.round(energyRate)) : 0,
    powerRate: Number.isFinite(powerRate) ? Math.max(0, Math.round(powerRate)) : 0,
    wisdomRate: Number.isFinite(wisdomRate) ? Math.max(0, Math.round(wisdomRate)) : 0,
    populationRate: Number.isFinite(populationRate) ? Math.max(0, Math.round(populationRate)) : 0,
    waterCoveragePerCycle: Number.isFinite(waterCoveragePerCycle)
      ? Math.max(0, Math.round(waterCoveragePerCycle * 10) / 10)
      : 0,
  };
}

/**
 * Unique list of profession workplaces displayed in the player construction tab
 * «کارگاه‌های شغلی و اصناف» (excludes base plot essentials `house`, `farm`,
 * `water_mill`, `barracks`, `lab` which are built directly on village plots).
 */
export const BUILDABLE_PROFESSION_WORKPLACE_KEYS: readonly ProfessionBuildingKey[] = Object.freeze([
  'bakery',
  'blacksmith',
  'market',
  'fishing_dock',
  'mine_shaft',
  'school',
  'craftsman_workshop',
  'university',
  'hunter_guild',
  'healing_house',
  'arts_pavilion',
]);

export const BUILT_PROFESSION_WORKPLACES_STORAGE_PREFIX = 'takvin_profession_workplaces_';
export const PROFESSION_WORKPLACES_CHANGE_EVENT = 'takvin:profession-workplaces-changed';

const VALID_WORKPLACE_KEYS_SET: ReadonlySet<string> = new Set(
  PROFESSION_UNLOCK_REGISTRY.map((entry) => entry.buildingKey),
);

function mapBuildingAliasToWorkplaceKey(rawKey?: string | null): string | null {
  const normalized = normalizeBuildingKey(rawKey);
  if (!normalized) return null;
  if (normalized === 'academy') return 'university';
  if (normalized === 'forge') return 'blacksmith';
  if (normalized === 'warehouse') return 'market';
  if (normalized === 'laboratory') return 'lab';
  if (normalized === 'watermill') return 'water_mill';
  if (normalized === 'residential') return 'house';
  return VALID_WORKPLACE_KEYS_SET.has(normalized) ? normalized : null;
}

/**
 * Merges explicitly built guild workplace keys with plot-built buildings
 * (`villagePlots` via `subKind`/`kind`) and `cityBuildingLevels` so structures
 * like `bakery` built from either tab are immediately recognized everywhere.
 */
export function mergeBuiltProfessionWorkplacesWithCityData(params: {
  readonly explicitWorkplaces?: readonly string[] | null;
  readonly villagePlots?: ReadonlyArray<{
    readonly kind?: string | null;
    readonly subKind?: string | null;
  }> | null;
  readonly cityBuildingLevels?: Readonly<Record<string, number>> | null;
  readonly mainHouseLevel?: number;
}): string[] {
  const safeLevel = sanitizeMainHouseLevel(params.mainHouseLevel ?? 1);
  const baseKeys = Array.isArray(params.explicitWorkplaces)
    ? sanitizeBuiltProfessionWorkplaces(params.explicitWorkplaces)
    : migrateLegacyBuiltProfessionWorkplaces(safeLevel, null);

  const merged = new Set<string>(baseKeys);

  if (Array.isArray(params.villagePlots)) {
    for (let i = 0; i < params.villagePlots.length; i += 1) {
      const plot = params.villagePlots[i];
      if (!plot) continue;
      const subMapped = mapBuildingAliasToWorkplaceKey(plot.subKind);
      if (subMapped) merged.add(subMapped);
      const kindMapped = mapBuildingAliasToWorkplaceKey(plot.kind);
      if (kindMapped) merged.add(kindMapped);
    }
  }

  if (params.cityBuildingLevels && typeof params.cityBuildingLevels === 'object') {
    for (const [rawKey, rawLvl] of Object.entries(params.cityBuildingLevels)) {
      if (typeof rawLvl !== 'number' || !Number.isFinite(rawLvl) || rawLvl < 1) continue;
      const stripped = rawKey
        .replace(/^kind_/, '')
        .replace(/^hub_/, '');
      const mapped = mapBuildingAliasToWorkplaceKey(stripped);
      if (mapped) merged.add(mapped);
    }
  }

  return Array.from(merged);
}

export function getProfessionWorkplaceBuildCost(
  buildingKey: string | null | undefined,
): ProfessionWorkplaceBuildCost {
  const normalized = normalizeBuildingKey(buildingKey);
  return (
    PROFESSION_WORKPLACE_BUILD_COSTS[normalized] ?? {
      gold: 200,
      energy: 30,
      descriptionFa: 'گسترش کارگاه‌های تخصصی و اصناف شهر',
    }
  );
}

/**
 * Builds the `saveId`-scoped `localStorage` key for player-built profession workplaces.
 */
export function getBuiltProfessionWorkplacesStorageKey(
  saveId: string,
  planetId?: string,
): string {
  const cleanSave =
    typeof saveId === 'string'
      ? saveId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80)
      : 'default';
  const safeSave = cleanSave || 'default';
  const cleanPlanet =
    typeof planetId === 'string'
      ? planetId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
      : '';
  return cleanPlanet
    ? `${BUILT_PROFESSION_WORKPLACES_STORAGE_PREFIX}${safeSave}_${cleanPlanet}`
    : `${BUILT_PROFESSION_WORKPLACES_STORAGE_PREFIX}${safeSave}`;
}

/**
 * Sanitizes a raw list of built workplace keys, deduplicating and filtering invalid entries.
 */
export function sanitizeBuiltProfessionWorkplaces(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const key = normalizeBuildingKey(item);
    if (!key || !VALID_WORKPLACE_KEYS_SET.has(key) || seen.has(key)) continue;
    seen.add(key);
    result.push(key);
  }
  return result;
}

/**
 * Safe `schemaVersion: 2` legacy migration:
 * - For brand-new `Lv.1` saves (`mainHouseLevel <= 1`), returns `[]` so nothing is pre-built.
 * - For legacy saves that already reached `mainHouseLevel >= 2` with no explicit stored list,
 *   migrates workplaces unlocked at or below that level so existing cities never lose structures.
 */
export function migrateLegacyBuiltProfessionWorkplaces(
  mainHouseLevel: number,
  explicitBuiltKeys?: readonly string[] | null,
): string[] {
  if (Array.isArray(explicitBuiltKeys)) {
    return sanitizeBuiltProfessionWorkplaces(explicitBuiltKeys);
  }
  const safeLevel = sanitizeMainHouseLevel(mainHouseLevel);
  if (safeLevel < 2) {
    return [];
  }
  return PROFESSION_UNLOCK_REGISTRY.filter(
    (entry) => entry.unlockMainHouseLevel <= safeLevel,
  ).map((entry) => entry.buildingKey);
}

/**
 * Loads `builtProfessionWorkplaces` from `saveId`-scoped storage (SSR/test-safe).
 * Returns `null` when no record has ever been persisted for that key so callers
 * can distinguish a brand-new save from an intentionally empty array `[]`.
 */
export function loadBuiltProfessionWorkplaces(
  saveId: string,
  planetId?: string,
): string[] | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(
      getBuiltProfessionWorkplacesStorageKey(saveId, planetId),
    );
    if (raw === null) return null;
    const parsed = JSON.parse(raw);
    return sanitizeBuiltProfessionWorkplaces(parsed);
  } catch {
    return null;
  }
}

/**
 * Persists `builtProfessionWorkplaces` to `saveId`-scoped storage (SSR/test-safe)
 * and notifies live subscribers cleanly.
 */
export function saveBuiltProfessionWorkplaces(
  saveId: string,
  planetId: string | undefined,
  keys: readonly string[],
): string[] {
  const sanitized = sanitizeBuiltProfessionWorkplaces(keys);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        getBuiltProfessionWorkplacesStorageKey(saveId, planetId),
        JSON.stringify(sanitized),
      );
      if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        window.dispatchEvent(
          new CustomEvent(PROFESSION_WORKPLACES_CHANGE_EVENT, {
            detail: { saveId, planetId, keys: sanitized },
          }),
        );
      }
    }
  } catch {
    // Ignore storage quota or restricted-mode errors
  }
  return sanitized;
}

/**
 * Clears all `builtProfessionWorkplaces` cache entries belonging to `saveId`.
 */
export function clearBuiltProfessionWorkplacesStorage(saveId: string): void {
  const cleanSave =
    typeof saveId === 'string'
      ? saveId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80)
      : '';
  if (!cleanSave) return;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const exactKey = `${BUILT_PROFESSION_WORKPLACES_STORAGE_PREFIX}${cleanSave}`;
    const prefix = `${exactKey}_`;
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && (k === exactKey || k.startsWith(prefix))) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignore cleanup errors
  }
}

export interface BuildProfessionWorkplaceInput {
  readonly buildingKey: string;
  readonly mainHouseLevel: number;
  readonly builtKeys: readonly string[];
  readonly gold: number;
  readonly energy: number;
  /** Anti-soft-lock floor kept untouched for the player (defaults to 0). */
  readonly minGoldFloor?: number;
  readonly minEnergyFloor?: number;
}

export interface BuildProfessionWorkplaceResult {
  readonly ok: boolean;
  readonly errorFa: string | null;
  readonly buildingKey: string;
  readonly nextBuiltKeys: string[];
  readonly deductedGold: number;
  readonly deductedEnergy: number;
  readonly nextGold: number;
  readonly nextEnergy: number;
}

/**
 * Pure, atomic constructor for player-built profession workplaces.
 * Guards against invalid keys, insufficient Main House level, double construction,
 * NaN/negative resources, and anti-soft-lock resource depletion.
 */
export function buildProfessionWorkplaceAtomic(
  input: BuildProfessionWorkplaceInput,
): BuildProfessionWorkplaceResult {
  const safeGold =
    typeof input?.gold === 'number' && Number.isFinite(input.gold)
      ? Math.max(0, input.gold)
      : 0;
  const safeEnergy =
    typeof input?.energy === 'number' && Number.isFinite(input.energy)
      ? Math.max(0, input.energy)
      : 0;
  const safeGoldFloor =
    typeof input?.minGoldFloor === 'number' && Number.isFinite(input.minGoldFloor)
      ? Math.max(0, input.minGoldFloor)
      : 0;
  const safeEnergyFloor =
    typeof input?.minEnergyFloor === 'number' && Number.isFinite(input.minEnergyFloor)
      ? Math.max(0, input.minEnergyFloor)
      : 0;
  const currentBuilt = sanitizeBuiltProfessionWorkplaces(input?.builtKeys);
  const key = normalizeBuildingKey(input?.buildingKey);

  if (!key || !VALID_WORKPLACE_KEYS_SET.has(key)) {
    return {
      ok: false,
      errorFa: 'این کارگاه شغلی در فهرست ساخت‌وساز موجود نیست.',
      buildingKey: key,
      nextBuiltKeys: currentBuilt,
      deductedGold: 0,
      deductedEnergy: 0,
      nextGold: safeGold,
      nextEnergy: safeEnergy,
    };
  }

  if (currentBuilt.includes(key)) {
    return {
      ok: false,
      errorFa: 'این کارگاه قبلاً ساخته شده است.',
      buildingKey: key,
      nextBuiltKeys: currentBuilt,
      deductedGold: 0,
      deductedEnergy: 0,
      nextGold: safeGold,
      nextEnergy: safeEnergy,
    };
  }

  const safeLevel = sanitizeMainHouseLevel(input?.mainHouseLevel);
  const requiredLevel = getRequiredMainHouseLevelForBuilding(key);
  if (safeLevel < requiredLevel) {
    return {
      ok: false,
      errorFa: `بازگشایی در سطح ${toPersianDigits(requiredLevel)} خانه اصلی`,
      buildingKey: key,
      nextBuiltKeys: currentBuilt,
      deductedGold: 0,
      deductedEnergy: 0,
      nextGold: safeGold,
      nextEnergy: safeEnergy,
    };
  }

  const cost = getProfessionWorkplaceBuildCost(key);
  const goldAfter = safeGold - cost.gold;
  const energyAfter = safeEnergy - cost.energy;

  if (goldAfter < safeGoldFloor) {
    return {
      ok: false,
      errorFa: `طلای کافی برای ساخت این کارگاه ندارید (نیاز به ${toPersianDigits(cost.gold)} طلا).`,
      buildingKey: key,
      nextBuiltKeys: currentBuilt,
      deductedGold: 0,
      deductedEnergy: 0,
      nextGold: safeGold,
      nextEnergy: safeEnergy,
    };
  }

  if (energyAfter < safeEnergyFloor) {
    return {
      ok: false,
      errorFa: `انرژی کافی برای ساخت این کارگاه ندارید (نیاز به ${toPersianDigits(cost.energy)} انرژی).`,
      buildingKey: key,
      nextBuiltKeys: currentBuilt,
      deductedGold: 0,
      deductedEnergy: 0,
      nextGold: safeGold,
      nextEnergy: safeEnergy,
    };
  }

  return {
    ok: true,
    errorFa: null,
    buildingKey: key,
    nextBuiltKeys: [...currentBuilt, key],
    deductedGold: cost.gold,
    deductedEnergy: cost.energy,
    nextGold: Math.max(safeGoldFloor, goldAfter),
    nextEnergy: Math.max(safeEnergyFloor, energyAfter),
  };
}

export function getProfessionWorkplaceLevelsStorageKey(
  saveId: string,
  planetId?: string,
): string {
  const cleanSave =
    typeof saveId === 'string'
      ? saveId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80)
      : 'default';
  const safeSave = cleanSave || 'default';
  const cleanPlanet =
    typeof planetId === 'string'
      ? planetId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
      : '';
  return cleanPlanet
    ? `${PROFESSION_WORKPLACE_LEVELS_STORAGE_PREFIX}${safeSave}_${cleanPlanet}`
    : `${PROFESSION_WORKPLACE_LEVELS_STORAGE_PREFIX}${safeSave}`;
}

export function sanitizeProfessionWorkplaceLevels(raw: unknown): ProfessionWorkplaceLevelsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: ProfessionWorkplaceLevelsMap = {};
  for (const [rawKey, rawVal] of Object.entries(raw as Record<string, unknown>)) {
    const key = normalizeBuildingKey(rawKey);
    if (!key || !VALID_WORKPLACE_KEYS_SET.has(key)) continue;
    const lvl = sanitizeWorkshopLevel(rawVal);
    if (lvl > WORKSHOP_MIN_LEVEL) {
      result[key] = lvl;
    }
  }
  return result;
}

export function loadProfessionWorkplaceLevels(
  saveId: string,
  planetId?: string,
): ProfessionWorkplaceLevelsMap {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(
      getProfessionWorkplaceLevelsStorageKey(saveId, planetId),
    );
    if (!raw) return {};
    return sanitizeProfessionWorkplaceLevels(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function saveProfessionWorkplaceLevels(
  saveId: string,
  planetId: string | undefined,
  levels: Readonly<Record<string, number>>,
): ProfessionWorkplaceLevelsMap {
  const sanitized = sanitizeProfessionWorkplaceLevels(levels);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        getProfessionWorkplaceLevelsStorageKey(saveId, planetId),
        JSON.stringify(sanitized),
      );
    }
  } catch {
    // Ignore storage quota or restricted-mode errors
  }
  return sanitized;
}

export function clearProfessionWorkplaceLevelsStorage(saveId: string): void {
  const cleanSave =
    typeof saveId === 'string'
      ? saveId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80)
      : '';
  if (!cleanSave) return;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const exactKey = `${PROFESSION_WORKPLACE_LEVELS_STORAGE_PREFIX}${cleanSave}`;
    const prefix = `${exactKey}_`;
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && (k === exactKey || k.startsWith(prefix))) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignore cleanup errors
  }
}

export interface UpgradeProfessionWorkplaceInput {
  readonly buildingKey: string;
  readonly builtKeys: readonly string[];
  readonly levels?: Readonly<Record<string, number>> | null;
  readonly gold: number;
  readonly energy: number;
  readonly minGoldFloor?: number;
  readonly minEnergyFloor?: number;
}

export interface UpgradeProfessionWorkplaceResult {
  readonly ok: boolean;
  readonly errorFa: string | null;
  readonly buildingKey: string;
  readonly previousLevel: number;
  readonly nextLevel: number;
  readonly nextLevels: ProfessionWorkplaceLevelsMap;
  readonly deductedGold: number;
  readonly deductedEnergy: number;
  readonly nextGold: number;
  readonly nextEnergy: number;
  readonly yieldDelta: ProfessionWorkplaceCycleYield;
}

/**
 * Pure atomic upgrader for player-built profession workplaces (`Lv.1 → Lv.5`).
 */
export function upgradeProfessionWorkplaceAtomic(
  input: UpgradeProfessionWorkplaceInput,
): UpgradeProfessionWorkplaceResult {
  const safeGold =
    typeof input?.gold === 'number' && Number.isFinite(input.gold) ? Math.max(0, input.gold) : 0;
  const safeEnergy =
    typeof input?.energy === 'number' && Number.isFinite(input.energy)
      ? Math.max(0, input.energy)
      : 0;
  const safeGoldFloor =
    typeof input?.minGoldFloor === 'number' && Number.isFinite(input.minGoldFloor)
      ? Math.max(0, input.minGoldFloor)
      : 0;
  const safeEnergyFloor =
    typeof input?.minEnergyFloor === 'number' && Number.isFinite(input.minEnergyFloor)
      ? Math.max(0, input.minEnergyFloor)
      : 0;

  const key = normalizeBuildingKey(input?.buildingKey);
  const currentLevels = sanitizeProfessionWorkplaceLevels(input?.levels);
  const built = sanitizeBuiltProfessionWorkplaces(input?.builtKeys);
  const previousLevel = sanitizeWorkshopLevel(currentLevels[key] ?? 1);

  if (!key || !VALID_WORKPLACE_KEYS_SET.has(key)) {
    return {
      ok: false,
      errorFa: 'این کارگاه در فهرست کارگاه‌های شغلی معتبر نیست.',
      buildingKey: key,
      previousLevel,
      nextLevel: previousLevel,
      nextLevels: currentLevels,
      deductedGold: 0,
      deductedEnergy: 0,
      nextGold: safeGold,
      nextEnergy: safeEnergy,
      yieldDelta: ZERO_WORKPLACE_CYCLE_YIELD,
    };
  }

  if (!built.includes(key)) {
    return {
      ok: false,
      errorFa: 'ابتدا این کارگاه را بسازید، سپس ارتقا دهید.',
      buildingKey: key,
      previousLevel,
      nextLevel: previousLevel,
      nextLevels: currentLevels,
      deductedGold: 0,
      deductedEnergy: 0,
      nextGold: safeGold,
      nextEnergy: safeEnergy,
      yieldDelta: ZERO_WORKPLACE_CYCLE_YIELD,
    };
  }

  if (previousLevel >= WORKSHOP_MAX_LEVEL) {
    return {
      ok: false,
      errorFa: 'این کارگاه به حداکثر سطح (سطح ۵) رسیده است.',
      buildingKey: key,
      previousLevel,
      nextLevel: WORKSHOP_MAX_LEVEL,
      nextLevels: currentLevels,
      deductedGold: 0,
      deductedEnergy: 0,
      nextGold: safeGold,
      nextEnergy: safeEnergy,
      yieldDelta: ZERO_WORKPLACE_CYCLE_YIELD,
    };
  }

  const cost = getProfessionWorkplaceUpgradeCost(key, previousLevel);
  if (safeGold - cost.gold < safeGoldFloor) {
    return {
      ok: false,
      errorFa: `طلای کافی برای ارتقا ندارید (نیاز به ${toPersianDigits(cost.gold)} طلا).`,
      buildingKey: key,
      previousLevel,
      nextLevel: previousLevel,
      nextLevels: currentLevels,
      deductedGold: 0,
      deductedEnergy: 0,
      nextGold: safeGold,
      nextEnergy: safeEnergy,
      yieldDelta: ZERO_WORKPLACE_CYCLE_YIELD,
    };
  }

  if (safeEnergy - cost.energy < safeEnergyFloor) {
    return {
      ok: false,
      errorFa: `انرژی کافی برای ارتقا ندارید (نیاز به ${toPersianDigits(cost.energy)} انرژی).`,
      buildingKey: key,
      previousLevel,
      nextLevel: previousLevel,
      nextLevels: currentLevels,
      deductedGold: 0,
      deductedEnergy: 0,
      nextGold: safeGold,
      nextEnergy: safeEnergy,
      yieldDelta: ZERO_WORKPLACE_CYCLE_YIELD,
    };
  }

  const nextLevel = previousLevel + 1;
  const prevYield = getProfessionWorkplaceCycleYieldAtLevel(key, previousLevel);
  const nextYield = getProfessionWorkplaceCycleYieldAtLevel(key, nextLevel);

  return {
    ok: true,
    errorFa: null,
    buildingKey: key,
    previousLevel,
    nextLevel,
    nextLevels: {
      ...currentLevels,
      [key]: nextLevel,
    },
    deductedGold: cost.gold,
    deductedEnergy: cost.energy,
    nextGold: Math.max(safeGoldFloor, safeGold - cost.gold),
    nextEnergy: Math.max(safeEnergyFloor, safeEnergy - cost.energy),
    yieldDelta: {
      goldPerCycle: Math.max(0, nextYield.goldPerCycle - prevYield.goldPerCycle),
      energyRate: Math.max(0, nextYield.energyRate - prevYield.energyRate),
      powerRate: Math.max(0, nextYield.powerRate - prevYield.powerRate),
      wisdomRate: Math.max(0, nextYield.wisdomRate - prevYield.wisdomRate),
      populationRate: Math.max(0, nextYield.populationRate - prevYield.populationRate),
      waterCoveragePerCycle: Math.max(
        0,
        Math.round((nextYield.waterCoveragePerCycle - prevYield.waterCoveragePerCycle) * 10) / 10,
      ),
    },
  };
}

export function getProfessionWorkplaceMetaFa(buildingKey: string | null | undefined): {
  titleFa: string;
  jobTitleFa: string;
} {
  const key = normalizeBuildingKey(buildingKey);
  const entry = PROFESSION_UNLOCK_REGISTRY.find((r) => r.buildingKey === key);
  return {
    titleFa: entry?.buildingTitleFa ?? 'کارگاه تخصصی',
    jobTitleFa: entry?.titleFa ?? 'استادکار',
  };
}


