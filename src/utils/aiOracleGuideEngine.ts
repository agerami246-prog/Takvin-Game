/**
 * Pure, Deterministic, 100% Offline «دستیار هوشمند و خودکشف‌گر معمار» (Takvin AI Oracle Guide) Engine.
 *
 * Architectural Guarantees:
 * - Zero network / external API calls; 100% offline analytical & heuristic prioritization.
 * - Auto-Registry Discovery: dynamically builds encyclopedia entries and roadmaps from live
 *   repository registries (`PROFESSION_UNLOCK_REGISTRY`, `BUILD_PLOT_CATALOG`,
 *   `BIOME_SCULPT_TOOLS`, `BIOME_CLIMATE_LABEL_FA_BY_ID`, `CIVILIZATION_CYCLE_SPECS`,
 *   `IRANSHAHR_MONUMENTS`, `IRANSHAHR_LITERARY_PIECES`) + declarative `registerDynamicGuideModule`.
 * - Zero side effects on import, SSR/Vitest safe (no mandatory `window`/`document`/`WebGL`).
 * - All numeric inputs guarded with `Number.isFinite` and safely clamped.
 * - Preserves `schemaVersion: 2` save compatibility and `saveId`-scoped storage isolation.
 */

import {
  BUILDABLE_PROFESSION_WORKPLACE_KEYS,
  PROFESSION_UNLOCK_REGISTRY,
  getProfessionWorkplaceBuildCost,
  getProfessionWorkplaceCycleYield,
  getRequiredMainHouseLevelForBuilding,
  sanitizeMainHouseLevel,
  toPersianDigits,
} from './mainHouseProgressionEngine';
import {
  CIVILIZATION_CYCLE_ORDER,
  CIVILIZATION_CYCLE_SPECS,
  FAITH_TEMPLE_KEEPER_ROLE,
  getCivilizationCycleRemedyFa,
  type CivilizationCycleHealth,
  type CivilizationCycleId,
  type CivilizationCyclesSnapshot,
} from './civilizationCyclesEngine';
import {
  BIOME_CLIMATE_LABEL_FA_BY_ID,
  BIOME_SCULPT_CATEGORIES,
  BIOME_SCULPT_TOOL_IDS,
  BIOME_SCULPT_TOOLS,
} from './terraformingBiomeSculptEngine';
import {
  IRANSHAHR_LITERARY_PIECES,
  IRANSHAHR_MONUMENTS,
} from './iranplanetRegistry';
import { BUILD_PLOT_CATALOG } from './waterMillVisualConfig';
import {
  computePlayerGuidanceState,
  type PlayerGuidanceInput,
  type PlayerGuidanceState,
} from './playerGuidanceEngine';
import {
  computePlanetaryStrategyForecast,
  type PlanetaryStrategyForecastResult,
  type PredictedCosmicCrisis,
} from './planetaryStrategyForecastEngine';
import type { TacticalSectorSummaryOut } from './takvinAi/spatialInfluenceMapEngine';
import type { StorytellerPulseSummaryOut } from './takvinAi/emergentStorytellerEngine';
import {
  SKY_ISLAND_CORE_COST,
  SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
} from './skyIsland/skyIslandCoreEngine';
import { SKY_ISLAND_SATELLITE_COST } from './skyIsland/satelliteIsletsInstancer';
import { SKY_ISLAND_DAYLIGHT_COST } from './skyIsland/cityDaylightEngine';
import { SKY_ISLAND_CLOUDS_COST } from './skyIsland/stylizedSkyClouds';
import { SKY_ISLAND_ORBITAL_CAMERA_COST } from './skyIsland/cityOrbitalCamera';
import { SKY_ISLAND_CENTRAL_CANAL_COST } from './skyIsland/centralCanalMesh';
import { SKY_ISLAND_WATER_SHADER_COST } from './skyIsland/stylizedWaterShader';
import { SKY_ISLAND_ARCHED_BRIDGES_COST } from './skyIsland/archedCanalBridges';
import { SKY_ISLAND_SKY_BRIDGES_COST } from './skyIsland/skyBridgeConnectors';
import { SKY_ISLAND_WATER_PARTICLES_COST } from './skyIsland/waterFeatureParticles';

export const ORACLE_CAPSULE_STORAGE_PREFIX = 'takvin_oracle_capsule_v1_';

export type OracleGuideCategoryId =
  | 'all'
  | 'buildings'
  | 'cycles'
  | 'terraforming'
  | 'combat_dungeon'
  | 'cemetery'
  | 'iranshahr'
  | 'dynamic';

export type OracleActionTarget =
  | 'open_build_plots'
  | 'open_build_workplaces'
  | 'open_town_hall'
  | 'open_mana_source'
  | 'open_crisis'
  | 'open_cemetery'
  | 'open_council_hall'
  | 'open_terraforming'
  | 'open_dungeon'
  | 'open_hunter_guild'
  | 'open_battle'
  | 'open_iranshahr'
  | 'open_sky_island'
  | 'open_roadmap';

export interface OracleDynamicModuleItemDef {
  readonly id: string;
  readonly titleFa: string;
  readonly summaryFa: string;
  readonly benefitFa?: string;
  readonly unlockLevel?: number;
  readonly costSummaryFa?: string;
  readonly actionTarget?: OracleActionTarget;
  readonly actionLabelFa?: string;
  readonly keywordsFa?: readonly string[];
  readonly badgeFa?: string;
}

export interface OracleDynamicModuleDef {
  readonly moduleId: string;
  readonly titleFa: string;
  readonly category?: Exclude<OracleGuideCategoryId, 'all'>;
  readonly categoryLabelFa?: string;
  readonly summaryFa: string;
  readonly benefitFa?: string;
  readonly minMainHouseLevel?: number;
  readonly actionTarget?: OracleActionTarget;
  readonly actionLabelFa?: string;
  readonly priorityHint?: number;
  readonly whyNowFa?: string;
  readonly keywordsFa?: readonly string[];
  readonly isCompleted?: (input: SmartOracleInput) => boolean;
  readonly items?: readonly OracleDynamicModuleItemDef[];
}

export interface OracleCatalogCategoryMeta {
  readonly id: OracleGuideCategoryId;
  readonly labelFa: string;
  readonly count: number;
}

export interface OracleCatalogEntry {
  readonly id: string;
  readonly sourceKind:
    | 'base_plot'
    | 'workplace'
    | 'cycle'
    | 'terraforming_tool'
    | 'climate'
    | 'combat'
    | 'cemetery'
    | 'iranshahr_monument'
    | 'iranshahr_story'
    | 'dynamic_module';
  readonly category: Exclude<OracleGuideCategoryId, 'all'>;
  readonly categoryLabelFa: string;
  readonly titleFa: string;
  readonly subtitleFa: string;
  readonly summaryFa: string;
  readonly benefitFa: string;
  readonly costSummaryFa: string | null;
  readonly unlockLevel: number;
  readonly badgeFa: string | null;
  readonly actionTarget: OracleActionTarget;
  readonly actionLabelFa: string;
  readonly keywordsFa: readonly string[];
  readonly searchBlobNormalized: string;
  readonly isDynamic: boolean;
}

export interface OracleAutoGuideCatalog {
  readonly generatedFromRegistryCount: number;
  readonly dynamicModuleCount: number;
  readonly totalClimateCount: number;
  readonly categories: readonly OracleCatalogCategoryMeta[];
  readonly entries: readonly OracleCatalogEntry[];
}

export interface OracleRecommendation {
  readonly id: string;
  readonly priority: 'urgent' | 'high' | 'recommended';
  readonly badgeFa: string;
  readonly titleFa: string;
  readonly whyNowFa: string;
  readonly benefitFa: string;
  readonly ctaLabelFa: string;
  readonly actionTarget: OracleActionTarget;
  readonly sourceCategory: Exclude<OracleGuideCategoryId, 'all'>;
  readonly isDynamicModule?: boolean;
}

export interface SmartOracleInput extends PlayerGuidanceInput {
  readonly gold?: number | null;
  readonly goldRate?: number | null;
  readonly energy?: number | null;
  readonly energyCap?: number | null;
  readonly energyRate?: number | null;
  readonly population?: number | null;
  readonly populationCap?: number | null;
  readonly waterCoveragePercent?: number | null;
  readonly waterRate?: number | null;
  readonly foodBalance?: number | null;
  readonly foodRate?: number | null;
  readonly wisdom?: number | null;
  readonly wisdomRate?: number | null;
  readonly manaStoneRate?: number | null;
  readonly power?: number | null;
  readonly powerRate?: number | null;
  readonly waterMillCount?: number | null;
  readonly schoolCount?: number | null;
  readonly labCount?: number | null;
  readonly barracksCount?: number | null;
  readonly hunterGuildCount?: number | null;
  readonly fallenSoulsCount?: number | null;
  readonly hasSavedTerraforming?: boolean | null;
  readonly isIranShahrActive?: boolean | null;
  readonly constructedIranShahrMonumentsCount?: number | null;
  readonly dungeonClearedCount?: number | null;
  readonly cyclesSnapshot?: CivilizationCyclesSnapshot | null;
  readonly activeCrisisPhase?: 'forewarning' | 'active' | 'resolved' | null;
  readonly activeCrisisMitigationProgress?: number | null;
  readonly crisisPressurePct?: number | null;
  readonly dominantClimateId?: number | null;
  readonly tensionLevel?: number | null;
  readonly nesyanPresence?: number | null;
  readonly biomeShiftRatio?: number | null;
  readonly planetNameFa?: string | null;
  readonly forecastResult?: PlanetaryStrategyForecastResult | null;
  readonly spatialInfluenceSummary?: TacticalSectorSummaryOut | null;
  readonly storytellerPulse?: StorytellerPulseSummaryOut | null;
}

export interface SmartOracleRecommendationsResult {
  readonly activeStep: PlayerGuidanceState;
  readonly primaryUrgent: OracleRecommendation;
  readonly nextSuggestions: readonly OracleRecommendation[];
  readonly criticalCyclesCount: number;
  readonly warningCyclesCount: number;
  readonly weakestCycleId: Exclude<CivilizationCycleId, 'crisis'> | null;
  readonly nextLevelNumber: number | null;
  readonly nextLevelUnlockSummaryFa: string;
  readonly strategyForecast: PlanetaryStrategyForecastResult;
}

export interface OracleRoadmapStage {
  readonly level: 1 | 2 | 3 | 4 | 5;
  readonly titleFa: string;
  readonly eraSubtitleFa: string;
  readonly status: 'completed' | 'current' | 'upcoming';
  readonly unlocksFa: readonly string[];
  readonly cycleFocusFa: string;
  readonly keyGoalFa: string;
}

// ---------------------------------------------------------------------------
// Offline Persian Normalization & Sanitization Helpers
// ---------------------------------------------------------------------------

const PERSIAN_DIGIT_REGEX = /[۰-۹]/g;
const ARABIC_DIGIT_REGEX = /[٠-٩]/g;

export function normalizePersianSearchText(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/\u200c/g, ' ')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[يی]/g, 'ی')
    .replace(/[كک]/g, 'ک')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(PERSIAN_DIGIT_REGEX, (ch) => String(ch.charCodeAt(0) - 0x06f0))
    .replace(ARABIC_DIGIT_REGEX, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/\s+/g, ' ');
}

function safeNonNegNumber(value: number | null | undefined, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return value;
}

function safeNonNegInt(value: number | null | undefined, fallback = 0): number {
  return Math.floor(safeNonNegNumber(value, fallback));
}

function safeClampedLevel(value: number | null | undefined, min = 1, max = 5): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return min;
  const floored = Math.floor(value);
  if (floored < min) return min;
  if (floored > max) return max;
  return floored;
}

function cleanPersianText(raw: string | null | undefined, fallback: string, maxLen = 220): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.replace(/\s+/g, ' ').trim();
  return trimmed.length > 0 ? trimmed.slice(0, maxLen) : fallback;
}

const VALID_ORACLE_CATEGORIES: ReadonlySet<Exclude<OracleGuideCategoryId, 'all'>> = new Set([
  'buildings',
  'cycles',
  'terraforming',
  'combat_dungeon',
  'cemetery',
  'iranshahr',
  'dynamic',
]);

const VALID_ORACLE_ACTION_TARGETS: ReadonlySet<OracleActionTarget> = new Set([
  'open_build_plots',
  'open_build_workplaces',
  'open_town_hall',
  'open_mana_source',
  'open_crisis',
  'open_cemetery',
  'open_council_hall',
  'open_terraforming',
  'open_dungeon',
  'open_hunter_guild',
  'open_battle',
  'open_iranshahr',
  'open_sky_island',
  'open_roadmap',
]);

function sanitizeOracleCategory(
  raw: string | undefined,
): Exclude<OracleGuideCategoryId, 'all'> {
  if (raw && VALID_ORACLE_CATEGORIES.has(raw as Exclude<OracleGuideCategoryId, 'all'>)) {
    return raw as Exclude<OracleGuideCategoryId, 'all'>;
  }
  return 'dynamic';
}

function sanitizeActionTarget(raw: string | undefined): OracleActionTarget {
  if (raw && VALID_ORACLE_ACTION_TARGETS.has(raw as OracleActionTarget)) {
    return raw as OracleActionTarget;
  }
  return 'open_town_hall';
}

export const ORACLE_CATEGORY_LABELS_FA: Readonly<Record<OracleGuideCategoryId, string>> =
  Object.freeze({
    all: 'همه بخش‌ها',
    buildings: 'بناها و کارگاه‌ها',
    cycles: '۶ چرخه تمدن',
    terraforming: 'آفرینش اقلیم',
    combat_dungeon: 'نبرد و دانجن',
    cemetery: 'آرامستان و تناسخ',
    iranshahr: 'ایران‌شهر',
    dynamic: 'قابلیت‌های تازه',
  });

const ORACLE_CATEGORY_DISPLAY_ORDER: readonly OracleGuideCategoryId[] = Object.freeze([
  'all',
  'buildings',
  'cycles',
  'terraforming',
  'combat_dungeon',
  'cemetery',
  'iranshahr',
  'dynamic',
]);

// ---------------------------------------------------------------------------
// Declarative Future-Proof Dynamic Module Registry
// ---------------------------------------------------------------------------

const dynamicGuideModulesMap = new Map<string, OracleDynamicModuleDef>();

function sanitizeDynamicItem(
  moduleId: string,
  index: number,
  raw: OracleDynamicModuleItemDef,
  parentActionTarget: OracleActionTarget,
  parentActionLabelFa: string,
  parentLevel: number,
): OracleDynamicModuleItemDef | null {
  if (!raw || typeof raw !== 'object') return null;
  const cleanId = cleanPersianText(raw.id, `${moduleId}_item_${index}`, 80);
  const titleFa = cleanPersianText(raw.titleFa, '', 80);
  const summaryFa = cleanPersianText(raw.summaryFa, '', 260);
  if (!titleFa || !summaryFa) return null;
  const unlockLevel = safeClampedLevel(raw.unlockLevel ?? parentLevel, 1, 10);
  const keywords = Array.isArray(raw.keywordsFa)
    ? raw.keywordsFa
        .filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
        .map((k) => k.trim())
    : [];

  return Object.freeze({
    id: cleanId,
    titleFa,
    summaryFa,
    benefitFa: cleanPersianText(raw.benefitFa, summaryFa, 180),
    unlockLevel,
    costSummaryFa: raw.costSummaryFa ? cleanPersianText(raw.costSummaryFa, '', 120) : undefined,
    actionTarget: sanitizeActionTarget(raw.actionTarget ?? parentActionTarget),
    actionLabelFa: cleanPersianText(raw.actionLabelFa, parentActionLabelFa, 32),
    keywordsFa: Object.freeze(keywords),
    badgeFa: raw.badgeFa ? cleanPersianText(raw.badgeFa, 'ویژگی تازه', 36) : undefined,
  });
}

/**
 * Registers a future gameplay module or update declaratively so it appears
 * automatically in the Oracle Encyclopedia, Persian offline search, and smart
 * priority recommendations with zero UI code changes.
 */
export function registerDynamicGuideModule(
  moduleDef: OracleDynamicModuleDef,
): OracleDynamicModuleDef | null {
  if (!moduleDef || typeof moduleDef !== 'object') return null;
  const moduleId = cleanPersianText(moduleDef.moduleId, '', 80);
  const titleFa = cleanPersianText(moduleDef.titleFa, '', 80);
  const summaryFa = cleanPersianText(moduleDef.summaryFa, '', 280);
  if (!moduleId || !titleFa || !summaryFa) return null;

  const category = sanitizeOracleCategory(moduleDef.category);
  const actionTarget = sanitizeActionTarget(moduleDef.actionTarget);
  const actionLabelFa = cleanPersianText(moduleDef.actionLabelFa, 'مشاهده و اجرا', 32);
  const minMainHouseLevel = safeClampedLevel(moduleDef.minMainHouseLevel ?? 1, 1, 10);
  const priorityHintRaw =
    typeof moduleDef.priorityHint === 'number' && Number.isFinite(moduleDef.priorityHint)
      ? Math.max(0, Math.min(100, Math.round(moduleDef.priorityHint)))
      : 55;

  const sanitizedItems: OracleDynamicModuleItemDef[] = [];
  if (Array.isArray(moduleDef.items)) {
    for (let i = 0; i < moduleDef.items.length; i += 1) {
      const cleanItem = sanitizeDynamicItem(
        moduleId,
        i,
        moduleDef.items[i],
        actionTarget,
        actionLabelFa,
        minMainHouseLevel,
      );
      if (cleanItem) sanitizedItems.push(cleanItem);
    }
  }

  const normalizedDef: OracleDynamicModuleDef = Object.freeze({
    moduleId,
    titleFa,
    category,
    categoryLabelFa: cleanPersianText(
      moduleDef.categoryLabelFa,
      ORACLE_CATEGORY_LABELS_FA[category],
      48,
    ),
    summaryFa,
    benefitFa: cleanPersianText(moduleDef.benefitFa, summaryFa, 180),
    minMainHouseLevel,
    actionTarget,
    actionLabelFa,
    priorityHint: priorityHintRaw,
    whyNowFa: cleanPersianText(
      moduleDef.whyNowFa,
      `${titleFa} در سطح ${toPersianDigits(minMainHouseLevel)} برای رشد شهر در دسترس است.`,
      180,
    ),
    keywordsFa: Object.freeze(
      Array.isArray(moduleDef.keywordsFa)
        ? moduleDef.keywordsFa
            .filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
            .map((k) => k.trim())
        : [],
    ),
    isCompleted: typeof moduleDef.isCompleted === 'function' ? moduleDef.isCompleted : undefined,
    items: Object.freeze(sanitizedItems),
  });

  dynamicGuideModulesMap.set(moduleId, normalizedDef);
  return normalizedDef;
}

export function unregisterDynamicGuideModule(moduleId: string): boolean {
  if (typeof moduleId !== 'string') return false;
  return dynamicGuideModulesMap.delete(moduleId.trim());
}

export function clearDynamicGuideModules(): void {
  dynamicGuideModulesMap.clear();
}

export function getRegisteredDynamicGuideModules(): readonly OracleDynamicModuleDef[] {
  return Array.from(dynamicGuideModulesMap.values());
}

// ---------------------------------------------------------------------------
// Auto-Registry Catalog Builder
// ---------------------------------------------------------------------------

function makeCatalogEntry(
  raw: Omit<OracleCatalogEntry, 'searchBlobNormalized'>,
): OracleCatalogEntry {
  const blobSource = [
    raw.titleFa,
    raw.subtitleFa,
    raw.summaryFa,
    raw.benefitFa,
    raw.categoryLabelFa,
    raw.badgeFa ?? '',
    raw.costSummaryFa ?? '',
    ...raw.keywordsFa,
  ].join(' ');

  return Object.freeze({
    ...raw,
    keywordsFa: Object.freeze([...raw.keywordsFa]),
    searchBlobNormalized: normalizePersianSearchText(blobSource),
  });
}

function formatYieldBenefitFa(buildingKey: string): string {
  const y = getProfessionWorkplaceCycleYield(buildingKey);
  const parts: string[] = [];
  if (y.goldPerCycle > 0) parts.push(`+${toPersianDigits(y.goldPerCycle)} طلا`);
  if (y.energyRate > 0) parts.push(`+${toPersianDigits(y.energyRate)} انرژی`);
  if (y.powerRate > 0) parts.push(`+${toPersianDigits(y.powerRate)} توان رزمی`);
  if (y.wisdomRate > 0) parts.push(`+${toPersianDigits(y.wisdomRate)} دانش`);
  if (y.populationRate > 0) parts.push(`+${toPersianDigits(y.populationRate)} رشد جمعیت`);
  if (y.waterCoveragePerCycle > 0) {
    parts.push(`+${y.waterCoveragePerCycle.toLocaleString('fa-IR')}٪ آب`);
  }
  return parts.length > 0 ? `${parts.join('، ')} در هر چرخه` : 'تقویت زیرساخت شهر';
}

function buildCoreSystemEntries(): OracleCatalogEntry[] {
  const entries: OracleCatalogEntry[] = [];

  // 1. Main House & Mana Stone essentials
  entries.push(
    makeCatalogEntry({
      id: 'core_town_hall',
      sourceKind: 'base_plot',
      category: 'buildings',
      categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.buildings,
      titleFa: 'خانه اصلی و تالار فرماندهی',
      subtitleFa: 'قلب پیشرفت ۵ سطحی شهر و مشاغل',
      summaryFa:
        'ارتقای خانه اصلی از سطح ۱ تا ۵ مشاغل تازه، بناهای تخصصی، زمین‌های بیشتر و چرخه‌های تمدن را باز می‌کند.',
      benefitFa: 'بازگشایی کارگاه‌ها، افزایش سقف جمعیت و پیشرفت در عصرها',
      costSummaryFa: 'نیازمند تکمیل پیش‌نیازهای بنا و منابع هر سطح',
      unlockLevel: 1,
      badgeFa: 'ستون اصلی',
      actionTarget: 'open_town_hall',
      actionLabelFa: 'خانه اصلی',
      keywordsFa: ['خانه اصلی', 'تالار شهر', 'ارتقا', 'سطح ۲', 'سطح ۳', 'سطح ۴', 'سطح ۵'],
      isDynamic: false,
    }),
  );

  entries.push(
    makeCatalogEntry({
      id: 'core_mana_stone',
      sourceKind: 'combat',
      category: 'combat_dungeon',
      categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.combat_dungeon,
      titleFa: 'سنگ مانا و منبع کیمیایی',
      subtitleFa: 'گوهر حیاتی برای سطح ۳ به بالا و آیین‌ها',
      summaryFa:
        'سنگ مانا از پاکسازی اتاق‌های دانجن یا خرید و مبادله در بازارچه به دست می‌آید و برای ارتقای سطح ۳ به ۴ ضروری است.',
      benefitFa: 'تأمین پیش‌نیاز ارتقای تمدن، کیمیاگری و بازگشایی فناوری‌ها',
      costSummaryFa: 'دریافت از نبرد دانجن یا بازارچه شهر',
      unlockLevel: 3,
      badgeFa: 'منبع کمیاب',
      actionTarget: 'open_mana_source',
      actionLabelFa: 'دانجن/بازار',
      keywordsFa: ['سنگ مانا', 'مانا', 'کیمیا', 'بازارچه', 'دانجن'],
      isDynamic: false,
    }),
  );

  // 2. Auto-discover from BUILD_PLOT_CATALOG (base plot structures)
  const plotKeysAdded = new Set<string>();
  for (let i = 0; i < BUILD_PLOT_CATALOG.length; i += 1) {
    const plot = BUILD_PLOT_CATALOG[i];
    if (!plot || plotKeysAdded.has(plot.kind)) continue;
    plotKeysAdded.add(plot.kind);
    const reqLevel = getRequiredMainHouseLevelForBuilding(plot.kind);
    const costParts: string[] = [];
    if (plot.goldCost > 0) costParts.push(`${toPersianDigits(plot.goldCost)} طلا`);
    if (plot.energyCost > 0) costParts.push(`${toPersianDigits(plot.energyCost)} انرژی`);
    if (plot.diamondCost > 0) costParts.push(`${toPersianDigits(plot.diamondCost)} الماس`);

    entries.push(
      makeCatalogEntry({
        id: `plot_${plot.kind}`,
        sourceKind: 'base_plot',
        category: 'buildings',
        categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.buildings,
        titleFa: plot.title,
        subtitleFa: `${plot.subtitle} · پلات پایه`,
        summaryFa: plot.effectText,
        benefitFa: plot.tooltipBenefit,
        costSummaryFa: costParts.length > 0 ? costParts.join(' · ') : 'رایگان',
        unlockLevel: reqLevel,
        badgeFa: `سطح ${toPersianDigits(reqLevel)}`,
        actionTarget: 'open_build_plots',
        actionLabelFa: 'ساخت بنا',
        keywordsFa: [
          plot.title,
          plot.subtitle,
          plot.kind === 'water_mill' ? 'آب آسیاب آبیاری خشکسالی' : '',
          plot.kind === 'farm' ? 'مزرعه انرژی خوراک' : '',
          plot.kind === 'house' ? 'خانه جمعیت مسکن' : '',
          plot.kind === 'barracks' ? 'سربازخانه سرباز دفاع' : '',
          plot.kind === 'lab' ? 'آزمایشگاه دانش فناوری' : '',
        ].filter(Boolean),
        isDynamic: false,
      }),
    );
  }

  // 3. Auto-discover ALL workplaces from PROFESSION_UNLOCK_REGISTRY (including future additions!)
  const workplaceSeen = new Set<string>();
  const buildableSet = new Set<string>(BUILDABLE_PROFESSION_WORKPLACE_KEYS);
  for (let i = 0; i < PROFESSION_UNLOCK_REGISTRY.length; i += 1) {
    const entry = PROFESSION_UNLOCK_REGISTRY[i];
    if (!entry || workplaceSeen.has(entry.buildingKey)) continue;
    workplaceSeen.add(entry.buildingKey);
    // Avoid duplicating base plot entries already covered above unless they are guild workplaces
    if (plotKeysAdded.has(entry.buildingKey) && !buildableSet.has(entry.buildingKey)) {
      continue;
    }
    const cost = getProfessionWorkplaceBuildCost(entry.buildingKey);
    const reqLevel = getRequiredMainHouseLevelForBuilding(entry.buildingKey);
    const isGuildWorkplace = buildableSet.has(entry.buildingKey);
    const yieldSummary = formatYieldBenefitFa(entry.buildingKey);

    entries.push(
      makeCatalogEntry({
        id: `workplace_${entry.buildingKey}`,
        sourceKind: 'workplace',
        category: 'buildings',
        categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.buildings,
        titleFa: entry.buildingTitleFa,
        subtitleFa: `شغل فعال: ${entry.titleFa}`,
        summaryFa: cost.descriptionFa,
        benefitFa: yieldSummary,
        costSummaryFa: `${toPersianDigits(cost.gold)} طلا · ${toPersianDigits(cost.energy)} انرژی`,
        unlockLevel: reqLevel,
        badgeFa: `سطح ${toPersianDigits(reqLevel)}`,
        actionTarget: isGuildWorkplace ? 'open_build_workplaces' : 'open_build_plots',
        actionLabelFa: isGuildWorkplace ? 'کارگاه‌ها' : 'ساخت بنا',
        keywordsFa: [
          entry.buildingTitleFa,
          entry.titleFa,
          yieldSummary,
          entry.buildingKey === 'bakery' ? 'نانوایی نان خوراک گام دوم' : '',
          entry.buildingKey === 'fishing_dock' ? 'اسکله ماهی صیاد آب' : '',
          entry.buildingKey === 'blacksmith' ? 'آهنگری سلاح شمشیر زرادخانه' : '',
          entry.buildingKey === 'market' ? 'بازارچه طلا تجارت انبار' : '',
          entry.buildingKey === 'school' ? 'مدرسه کودک دانش آموزش' : '',
          entry.buildingKey === 'university' ? 'دانشگاه استاد آکادمی تحقیق' : '',
        ].filter(Boolean),
        isDynamic: false,
      }),
    );
  }

  // 4. Auto-discover ALL 6 cycles from CIVILIZATION_CYCLE_SPECS
  for (let i = 0; i < CIVILIZATION_CYCLE_ORDER.length; i += 1) {
    const cycleId = CIVILIZATION_CYCLE_ORDER[i];
    const spec = CIVILIZATION_CYCLE_SPECS[cycleId];
    if (!spec) continue;
    const actionTarget: OracleActionTarget =
      cycleId === 'food' || cycleId === 'economy' || cycleId === 'weapons' || cycleId === 'knowledge'
        ? 'open_build_workplaces'
        : cycleId === 'faith'
          ? 'open_cemetery'
          : 'open_crisis';
    const remedyHint =
      cycleId === 'crisis'
        ? 'تقویت ضعیف‌ترین چرخه و مهار بحران از خانه اصلی'
        : getCivilizationCycleRemedyFa(cycleId, 'warning');

    entries.push(
      makeCatalogEntry({
        id: `cycle_${spec.id}`,
        sourceKind: 'cycle',
        category: 'cycles',
        categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.cycles,
        titleFa: `چرخه ${spec.labelFa}`,
        subtitleFa: `زنجیره تولید: ${spec.chainSummaryFa}`,
        summaryFa: `${spec.impactSummaryFa}. ${remedyHint ? `راهکار تقویت: ${remedyHint}.` : ''}`,
        benefitFa: spec.impactSummaryFa,
        costSummaryFa: `بازگشایی از سطح ${toPersianDigits(spec.unlockLevel)}`,
        unlockLevel: spec.unlockLevel,
        badgeFa: `سطح ${toPersianDigits(spec.unlockLevel)}`,
        actionTarget,
        actionLabelFa:
          cycleId === 'faith' ? 'آرامستان' : cycleId === 'crisis' ? 'مهار بحران' : 'کارگاه‌ها',
        keywordsFa: [
          'چرخه',
          '۶ چرخه',
          spec.labelFa,
          spec.chainSummaryFa,
          spec.impactSummaryFa,
          cycleId === 'faith' ? FAITH_TEMPLE_KEEPER_ROLE.titleFa : '',
        ].filter(Boolean),
        isDynamic: false,
      }),
    );
  }

  // 5. Auto-discover ALL 11 biome sculpt tools + 33 climates overview
  for (let i = 0; i < BIOME_SCULPT_TOOL_IDS.length; i += 1) {
    const toolId = BIOME_SCULPT_TOOL_IDS[i];
    const tool = BIOME_SCULPT_TOOLS[toolId];
    if (!tool) continue;
    const catMeta = BIOME_SCULPT_CATEGORIES.find((c) => c.id === tool.category);
    entries.push(
      makeCatalogEntry({
        id: `terra_tool_${tool.id}`,
        sourceKind: 'terraforming_tool',
        category: 'terraforming',
        categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.terraforming,
        titleFa: `قلم‌موی ${tool.labelFa}`,
        subtitleFa: `دسته ${catMeta?.labelFa ?? 'اقلیم'} · ترافرمینگ زنده`,
        summaryFa: tool.hintTouchFa,
        benefitFa: tool.ariaLabelFa,
        costSummaryFa: tool.blockedInVillageCore ? 'بیرون از حریم مرکزی دهکده' : 'قابل اجرا در سراسر سطح',
        unlockLevel: 1,
        badgeFa: catMeta?.labelFa ?? 'اقلیم',
        actionTarget: 'open_terraforming',
        actionLabelFa: 'آفرینش اقلیم',
        keywordsFa: [
          'ترافرمینگ',
          'آفرینش اقلیم',
          'زمین',
          tool.labelFa,
          tool.shortLabelFa,
          tool.id === 'lake_river' || tool.id === 'spring' ? 'آب دریاچه رود چشمه' : '',
          tool.id === 'volcano' ? 'آتشفشان مذاب ماگما' : '',
        ].filter(Boolean),
        isDynamic: false,
      }),
    );
  }

  const climatePreviewList = BIOME_CLIMATE_LABEL_FA_BY_ID.slice(0, 8).join('، ');
  entries.push(
    makeCatalogEntry({
      id: 'terra_33_climates',
      sourceKind: 'climate',
      category: 'terraforming',
      categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.terraforming,
      titleFa: `منظومه ${toPersianDigits(BIOME_CLIMATE_LABEL_FA_BY_ID.length)} اقلیم زنده سیاره`,
      subtitleFa: 'پویایی دما، رطوبت، آبراهه و رویش خودکار',
      summaryFa: `بوم سیاره از ${toPersianDigits(BIOME_CLIMATE_LABEL_FA_BY_ID.length)} اقلیم واقعی پشتیبانی می‌کند؛ از جمله: ${climatePreviewList} و اقلیم‌های قطبی و بلورین.`,
      benefitFa: 'تنظیم رطوبت، دشت‌های سرسبز، چرخه‌ آب و رویش درختان بومی',
      costSummaryFa: 'پس از شکل‌دهی، ذخیره تغییرات را لمس کنید',
      unlockLevel: 1,
      badgeFa: `${toPersianDigits(BIOME_CLIMATE_LABEL_FA_BY_ID.length)} اقلیم`,
      actionTarget: 'open_terraforming',
      actionLabelFa: 'آفرینش اقلیم',
      keywordsFa: ['اقلیم', 'آب', 'برف', 'جنگل', 'بیابان', ...BIOME_CLIMATE_LABEL_FA_BY_ID],
      isDynamic: false,
    }),
  );

  // 6. Combat, Dungeon, Guild & Council pillars
  entries.push(
    makeCatalogEntry({
      id: 'pillar_dungeon_exploration',
      sourceKind: 'combat',
      category: 'combat_dungeon',
      categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.combat_dungeon,
      titleFa: 'فتح دانجن‌ها و غنایم سنگ مانا',
      subtitleFa: 'نبردهای زیرزمینی، اتاق‌های گنج و پاداش نادر',
      summaryFa:
        'با گروه قهرمانان وارد سیاه‌چال‌های سیاره شوید و پس از پاکسازی اتاق‌ها، طلا و سنگ مانا به دست آورید.',
      benefitFa: 'کسب سنگ مانا، طلا و تجربه قهرمانان',
      costSummaryFa: 'همراهی تیم قهرمانان و انرژی نبرد',
      unlockLevel: 2,
      badgeFa: 'نبرد و غنیمت',
      actionTarget: 'open_dungeon',
      actionLabelFa: 'ورود به دانجن',
      keywordsFa: ['دانجن', 'سیاهچال', 'سنگ مانا', 'قهرمان', 'هیولا', 'نبرد'],
      isDynamic: false,
    }),
    makeCatalogEntry({
      id: 'pillar_hunter_guild',
      sourceKind: 'combat',
      category: 'combat_dungeon',
      categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.combat_dungeon,
      titleFa: 'انجمن شکارچیان و قراردادهای ردیابی',
      subtitleFa: 'آموزش مهارت شکار و پیمان‌های شکار هیولا',
      summaryFa:
        'در انجمن شکارچیان قراردادهای ردیابی بپذیرید و مهارت رزمی قهرمانان را برای مأموریت‌های سطح بالا ارتقا دهید.',
      benefitFa: 'تقویت قدرت شکار، دریافت غنایم و اعتبار انجمن',
      costSummaryFa: 'در دسترس با گسترش شهر و خانه اصلی',
      unlockLevel: 3,
      badgeFa: 'شکارچیان',
      actionTarget: 'open_hunter_guild',
      actionLabelFa: 'انجمن شکارچیان',
      keywordsFa: ['انجمن شکارچیان', 'شکار', 'قرارداد', 'پاداش', 'مهارت'],
      isDynamic: false,
    }),
    makeCatalogEntry({
      id: 'pillar_council_hall',
      sourceKind: 'combat',
      category: 'combat_dungeon',
      categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.combat_dungeon,
      titleFa: 'تالار شورا و احکام حکمرانی',
      subtitleFa: 'تصویب فرمان‌های شهر و تعادل مکتب‌ها',
      summaryFa:
        'در تالار شورا احکام شهری را برای بهبود تولید، امنیت یا نظم تصویب کنید تا روند پیشرفت به سطح ۴ و ۵ هموار شود.',
      benefitFa: 'افزایش راندمان کل شهر و مدیریت سیاست‌های تمدن',
      costSummaryFa: 'بازگشایی احکام اصلی در سطوح میانی و بالا',
      unlockLevel: 3,
      badgeFa: 'حکمرانی',
      actionTarget: 'open_council_hall',
      actionLabelFa: 'تالار شورا',
      keywordsFa: ['شورا', 'تالار شورا', 'حکم', 'قانون', 'سیاست', 'دائو'],
      isDynamic: false,
    }),
    makeCatalogEntry({
      id: 'pillar_crisis_defense',
      sourceKind: 'combat',
      category: 'combat_dungeon',
      categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.combat_dungeon,
      titleFa: 'مهار بحران‌های سه‌مرحله‌ای و دفاع شهر',
      subtitleFa: 'پایش هشدار چرخه‌ها و خنثی‌سازی فاجعه',
      summaryFa:
        'هرگاه یکی از چرخه‌ها سرخ یا بحرانی شود، فشار بحران بالا می‌رود؛ با رفع کمبود یا اقدام در پنجره بحران شهر را نجات دهید.',
      benefitFa: 'جلوگیری از افت پایداری و کسب پاداش مدیریت بحران',
      costSummaryFa: 'تأمین منابع یا انجام مأموریت مهار',
      unlockLevel: 3,
      badgeFa: 'دفاع شهر',
      actionTarget: 'open_crisis',
      actionLabelFa: 'مهار بحران',
      keywordsFa: ['بحران', 'قحطی', 'شورش', 'شراره', 'آلودگی', 'دفاع'],
      isDynamic: false,
    }),
  );

  // 7. Cemetery & Reincarnation
  entries.push(
    makeCatalogEntry({
      id: 'pillar_cemetery_3d',
      sourceKind: 'cemetery',
      category: 'cemetery',
      categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.cemetery,
      titleFa: 'آرامستان سه‌بعدی و آیین یادبود',
      subtitleFa: 'تدفین باوقار درگذشتگان و استخراج جوهر روح',
      summaryFa:
        'با اجرای آیین تدفین در آرامستان سه‌بعدی، آرامش شهر و چرخه دین و آیین پایدار می‌ماند و جوهر روح ذخیره می‌شود.',
      benefitFa: 'افزایش روحیه، حفظ تعادل چرخه دین و تولید جوهر روح',
      costSummaryFa: 'در دسترس در منوی شهر و آرامستان',
      unlockLevel: 4,
      badgeFa: 'جوهر روح',
      actionTarget: 'open_cemetery',
      actionLabelFa: 'آرامستان',
      keywordsFa: ['آرامستان', 'قبرستان', 'تدفین', 'جوهر روح', 'تناسخ', 'مزار', 'دین'],
      isDynamic: false,
    }),
    makeCatalogEntry({
      id: 'pillar_temple_keeper',
      sourceKind: 'cemetery',
      category: 'cemetery',
      categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.cemetery,
      titleFa: `${FAITH_TEMPLE_KEEPER_ROLE.titleFa} و تالار باززایی`,
      subtitleFa: 'نگهبانی از میراث روحانی و تناسخ قهرمانان',
      summaryFa: FAITH_TEMPLE_KEEPER_ROLE.effectSummaryFa,
      benefitFa: 'مهار نسیان، شکوفایی روحیه و بازگرداندن ارواح در جهان تناسخ',
      costSummaryFa: 'پیشنهاد ویژه از سطح ۴ خانه اصلی',
      unlockLevel: FAITH_TEMPLE_KEEPER_ROLE.unlockMainHouseLevel,
      badgeFa: `سطح ${toPersianDigits(FAITH_TEMPLE_KEEPER_ROLE.unlockMainHouseLevel)}`,
      actionTarget: 'open_cemetery',
      actionLabelFa: 'آرامستان',
      keywordsFa: ['خادم معبد', 'معبد', 'تناسخ', 'نسیان', 'ارواح', 'باززایی'],
      isDynamic: false,
    }),
  );

  // 8. Auto-discover ALL 20 Iran-Shahr Monuments from IRANSHAHR_MONUMENTS
  for (let i = 0; i < IRANSHAHR_MONUMENTS.length; i += 1) {
    const m = IRANSHAHR_MONUMENTS[i];
    if (!m) continue;
    entries.push(
      makeCatalogEntry({
        id: `iranshahr_monument_${m.id}`,
        sourceKind: 'iranshahr_monument',
        category: 'iranshahr',
        categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.iranshahr,
        titleFa: m.name,
        subtitleFa: `بنای تاریخی ایران‌شهر · ${m.era}`,
        summaryFa: m.description,
        benefitFa: m.mechanicalEffect,
        costSummaryFa: `${toPersianDigits(m.baseCost.gold)} طلا · ${toPersianDigits(m.baseCost.energy)} انرژی · ${toPersianDigits(m.baseCost.stone)} سنگ`,
        unlockLevel: m.festivalPriority ? 1 : 2,
        badgeFa: m.festivalPriority ? 'نگین ایران‌شهر' : m.era,
        actionTarget: 'open_iranshahr',
        actionLabelFa: 'ایران‌شهر',
        keywordsFa: [
          'ایران شهر',
          'ایران‌شهر',
          'تاریخی',
          m.name,
          m.era,
          m.description,
          m.mechanicalEffect,
        ],
        isDynamic: false,
      }),
    );
  }

  // 9. Auto-discover featured Literary Chronicles from IRANSHAHR_LITERARY_PIECES
  for (let i = 0; i < IRANSHAHR_LITERARY_PIECES.length; i += 1) {
    const piece = IRANSHAHR_LITERARY_PIECES[i];
    if (!piece) continue;
    entries.push(
      makeCatalogEntry({
        id: `iranshahr_story_${piece.id}`,
        sourceKind: 'iranshahr_story',
        category: 'iranshahr',
        categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.iranshahr,
        titleFa: piece.title,
        subtitleFa: `رویداد ادبی · ${piece.authorOrSource}`,
        summaryFa: piece.gameplayChoice,
        benefitFa: `سرود ماندگار: ${piece.snippet}`,
        costSummaryFa: 'گشودنی در جغرافیا و سرگذشت ایران‌شهر',
        unlockLevel: 1,
        badgeFa: piece.festivalPriority ? 'حماسه برگزیده' : 'حکمت ادبی',
        actionTarget: 'open_iranshahr',
        actionLabelFa: 'ایران‌شهر',
        keywordsFa: [
          'ایران شهر',
          'ادبی',
          'شاهنامه',
          'حماسه',
          piece.title,
          piece.authorOrSource,
          piece.gameplayChoice,
        ],
        isDynamic: false,
      }),
    );
  }

  // 10. Sky Island Civilization (Roadmap 4 — Phase 1/50: Aether Citadel Core)
  entries.push(
    makeCatalogEntry({
      id: 'pillar_sky_island_core',
      sourceKind: 'base_plot',
      category: 'buildings',
      categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.buildings,
      titleFa: 'جزیره شناور — لنگرگاه اتر و سیتادل معلق',
      subtitleFa: 'فاز ۱ از ۵۰ شهر جزیره شناور · مدیریت ارتفاع آسمان',
      summaryFa:
        'پس از رساندن خانه اصلی به سطح ۴ می‌توانید هسته جزیره شناور را بر فراز ابرها برپا کنید و میان مسیر کاروان ابرها، برداشت اتر ارتفاع بالا یا فرود امن جابه‌جا شوید.',
      benefitFa:
        'تا +۳۲٪ انرژی اتر، +۱۸٪ تجارت آسمانی و +۱۸٪ خرد یا +۱۰٪ آرامش شهر با مصونیت از طوفان',
      costSummaryFa: `${toPersianDigits(SKY_ISLAND_CORE_COST.gold)} طلا · ${toPersianDigits(SKY_ISLAND_CORE_COST.energy)} انرژی · ${toPersianDigits(SKY_ISLAND_CORE_COST.manaStones)} سنگ مانا`,
      unlockLevel: SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
      badgeFa: `سطح ${toPersianDigits(SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL)}+`,
      actionTarget: 'open_sky_island',
      actionLabelFa: 'جزیره شناور',
      keywordsFa: [
        'جزیره شناور',
        'لنگرگاه اتر',
        'سیتادل معلق',
        'کاروان ابرها',
        'اتر',
        'شهر آسمانی',
        'بلور',
        'ارتفاع',
      ],
      isDynamic: false,
    }),
  );

  // 11. Sky Island Civilization (Roadmap 4 — Phase 2/50: Satellite Islets & Floating Rocks)
  entries.push(
    makeCatalogEntry({
      id: 'pillar_sky_island_satellites',
      sourceKind: 'base_plot',
      category: 'buildings',
      categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.buildings,
      titleFa: 'جزایر اقماری و صخره‌های معلق',
      subtitleFa: 'فاز ۲ از ۵۰ شهر جزیره شناور · مدار پیرامونی لنگرگاه اتر',
      summaryFa:
        'پس از ساخت لنگرگاه اتر، می‌توانید جزایر اقماری را پیرامون سیتادل مستقر کنید و میان آرایه پنل‌های خورشیدی، حلقه تندیس‌ها یا معدن صخره‌های معلق جابه‌جا شوید.',
      benefitFa:
        'تا +۲۰٪ انرژی، +۲۲٪ تجارت یا +۱۴٪ آرامش و +۱۲٪ خرد؛ با هم‌افزایی ×۱٫۳ هنگام هماهنگی با ارتفاع سیتادل',
      costSummaryFa: `${toPersianDigits(SKY_ISLAND_SATELLITE_COST.gold)} طلا · ${toPersianDigits(SKY_ISLAND_SATELLITE_COST.energy)} انرژی · ${toPersianDigits(SKY_ISLAND_SATELLITE_COST.manaStones)} سنگ مانا`,
      unlockLevel: SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
      badgeFa: `سطح ${toPersianDigits(SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL)}+`,
      actionTarget: 'open_sky_island',
      actionLabelFa: 'جزیره شناور',
      keywordsFa: [
        'جزایر اقماری',
        'صخره‌های معلق',
        'پنل خورشیدی',
        'تندیس',
        'جزیره شناور',
        'هم‌افزایی',
        'آرایه خورشیدی',
        'سنگ شناور',
      ],
      isDynamic: false,
    }),
  );

  // 12. Sky Island Civilization (Roadmap 4 — Phase 3/50: Warm Daylight Lighting Rig)
  entries.push(
    makeCatalogEntry({
      id: 'pillar_sky_island_daylight',
      sourceKind: 'base_plot',
      category: 'buildings',
      categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.buildings,
      titleFa: 'نورپردازی روز روشن و گرم',
      subtitleFa: 'فاز ۳ از ۵۰ شهر جزیره شناور · نور خورشید مایل و بازتاب گرم',
      summaryFa:
        'پس از احداث لنگرگاه اتر و استقرار جزایر اقماری، سامانه نورپردازی روز روشن و گرم را فعال کنید و میان نیمروز طلایی، تابش اوج خورشید یا سپیده عنبری جابه‌جا شوید.',
      benefitFa:
        'تا +۲۸٪ انرژی، +۱۶٪ خرد، +۱۴٪ تجارت یا +۱۶٪ آرامش؛ با هم‌افزایی سه‌گانه ×۱٫۳۵ هنگام هم‌ترازی با ارتفاع سیتادل و جزایر اقماری',
      costSummaryFa: `${toPersianDigits(SKY_ISLAND_DAYLIGHT_COST.gold)} طلا · ${toPersianDigits(SKY_ISLAND_DAYLIGHT_COST.energy)} انرژی · ${toPersianDigits(SKY_ISLAND_DAYLIGHT_COST.manaStones)} سنگ مانا`,
      unlockLevel: SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
      badgeFa: `سطح ${toPersianDigits(SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL)}+`,
      actionTarget: 'open_sky_island',
      actionLabelFa: 'جزیره شناور',
      keywordsFa: [
        'نورپردازی روز',
        'نور گرم',
        'نیمروز طلایی',
        'تابش خورشید',
        'سپیده عنبری',
        'منشور نوری',
        'هم‌افزایی سه‌گانه',
        'جزیره شناور',
        'بازتاب گرم',
      ],
      isDynamic: false,
    }),
  );

  // 13. Sky Island Civilization (Roadmap 4 — Phase 4/50: Stylized Sky Clouds & Horizon)
  entries.push(
    makeCatalogEntry({
      id: 'pillar_sky_island_clouds',
      sourceKind: 'base_plot',
      category: 'buildings',
      categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.buildings,
      titleFa: 'ابرهای استایلیزه و پس‌زمینه افق',
      subtitleFa: 'فاز ۴ از ۵۰ شهر جزیره شناور · ابرهای نرم کم‌پولیگون و گرادیان آسمان',
      summaryFa:
        'پس از فعال‌سازی نورپردازی روز روشن و گرم، حلقه ابرهای استایلیزه و پس‌زمینه افق را پیرامون جزیره بگسترانید و میان حجاب ابرهای کاروانی، مه منشوری یا افق مخملی جابه‌جا شوید.',
      benefitFa:
        'تا +۲۶٪ انرژی، +۲۲٪ تجارت، +۲۰٪ خرد یا +۱۸٪ آرامش؛ با هم‌افزایی چهارگانه ×۱٫۴ هنگام هم‌ترازی با ارتفاع، جزایر اقماری و نورپردازی روز',
      costSummaryFa: `${toPersianDigits(SKY_ISLAND_CLOUDS_COST.gold)} طلا · ${toPersianDigits(SKY_ISLAND_CLOUDS_COST.energy)} انرژی · ${toPersianDigits(SKY_ISLAND_CLOUDS_COST.manaStones)} سنگ مانا`,
      unlockLevel: SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
      badgeFa: `سطح ${toPersianDigits(SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL)}+`,
      actionTarget: 'open_sky_island',
      actionLabelFa: 'جزیره شناور',
      keywordsFa: [
        'ابرهای استایلیزه',
        'پس‌زمینه افق',
        'گرادیان آسمان',
        'حجاب کاروانی',
        'مه منشوری',
        'افق مخملی',
        'هم‌افزایی چهارگانه',
        'جزیره شناور',
        'ابر نرم',
      ],
      isDynamic: false,
    }),
  );

  // 14. Sky Island Civilization (Roadmap 4 — Phase 5/50: Smart Orbital City Camera)
  entries.push(
    makeCatalogEntry({
      id: 'pillar_sky_island_orbital_camera',
      sourceKind: 'base_plot',
      category: 'buildings',
      categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.buildings,
      titleFa: 'دوربین مداری هوشمند شهر',
      subtitleFa: 'فاز ۵ از ۵۰ شهر جزیره شناور · پایان موج نخست با مدار ۳۶۰ درجه',
      summaryFa:
        'پس از گسترش ابرهای استایلیزه و پس‌زمینه افق، سامانه دوربین مداری هوشمند شهر را فعال کنید و میان مدار بازرگانی ۳۶۰ درجه، پایش دقیق فراز سیتادل یا پویش آرام جابه‌جا شوید.',
      benefitFa:
        'تا +۲۸٪ انرژی، +۲۴٪ تجارت، +۲۴٪ خرد یا +۲۰٪ آرامش؛ با هم‌افزایی پنج‌گانه ×۱٫۴۵ هنگام هم‌ترازی تمام لایه‌های موج نخست',
      costSummaryFa: `${toPersianDigits(SKY_ISLAND_ORBITAL_CAMERA_COST.gold)} طلا · ${toPersianDigits(SKY_ISLAND_ORBITAL_CAMERA_COST.energy)} انرژی · ${toPersianDigits(SKY_ISLAND_ORBITAL_CAMERA_COST.manaStones)} سنگ مانا`,
      unlockLevel: SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
      badgeFa: `سطح ${toPersianDigits(SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL)}+`,
      actionTarget: 'open_sky_island',
      actionLabelFa: 'جزیره شناور',
      keywordsFa: [
        'دوربین مداری',
        'دوربین هوشمند',
        'مدار ۳۶۰ درجه',
        'مدار بازرگانی',
        'پایش دقیق',
        'پویش آرام',
        'هم‌افزایی پنج‌گانه',
        'جزیره شناور',
        'زوم',
      ],
      isDynamic: false,
    }),
  );

  // 15. Sky Island Civilization (Roadmap 4 — Phase 6/50: Central Ring Canal Geometry — Wave 2 Launch)
  entries.push(
    makeCatalogEntry({
      id: 'pillar_sky_island_central_canal',
      sourceKind: 'base_plot',
      category: 'buildings',
      categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.buildings,
      titleFa: 'هندسه کانال حلقوی مرکزی',
      subtitleFa: 'فاز ۶ از ۵۰ شهر جزیره شناور · آغاز موج دوم با آبراه فیروزه‌ای',
      summaryFa:
        'پس از تکمیل موج نخست و فعال‌سازی دوربین مداری هوشمند شهر، کانال آب فیروزه‌ای را با لبه‌های سنگی تراش‌خورده دور میدان مرکزی حفر کنید و میان گردش فیروزه‌ای، آبراه نیرو یا خندق آینه‌ای جابه‌جا شوید.',
      benefitFa:
        'تا +۳۰٪ انرژی آبی، +۲۲٪ تجارت، +۲۰٪ خرد یا +۲۴٪ آرامش؛ با هم‌افزایی شش‌گانه ×۱٫۵۲ هنگام هم‌ترازی با تمام ۵ لایه موج نخست',
      costSummaryFa: `${toPersianDigits(SKY_ISLAND_CENTRAL_CANAL_COST.gold)} طلا · ${toPersianDigits(SKY_ISLAND_CENTRAL_CANAL_COST.energy)} انرژی · ${toPersianDigits(SKY_ISLAND_CENTRAL_CANAL_COST.manaStones)} سنگ مانا`,
      unlockLevel: SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
      badgeFa: `سطح ${toPersianDigits(SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL)}+`,
      actionTarget: 'open_sky_island',
      actionLabelFa: 'جزیره شناور',
      keywordsFa: [
        'کانال حلقوی',
        'کانال مرکزی',
        'آبراه فیروزه‌ای',
        'خندق آینه‌ای',
        'گردش فیروزه‌ای',
        'آبراه نیرو',
        'هم‌افزایی شش‌گانه',
        'موج دوم',
        'جزیره شناور',
      ],
      isDynamic: false,
    }),
  );

  // 16. Sky Island Civilization (Roadmap 4 — Phase 7/50: Stylized Water Shader — Wave 2)
  entries.push(
    makeCatalogEntry({
      id: 'pillar_sky_island_water_shader',
      sourceKind: 'base_plot',
      category: 'buildings',
      categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.buildings,
      titleFa: 'شیدر آب استایلیزه سبک',
      subtitleFa: 'فاز ۷ از ۵۰ شهر جزیره شناور · موج دوم با امواج نرم و کف ساحل سفید',
      summaryFa:
        'پس از حفر کانال حلقوی مرکزی، سطح آب فیروزه‌ای را با امواج نرم، گرادیان عمق آبی-فیروزه‌ای و خط کف سفید در لبه‌های ساحل فعال کنید و میان جریان فیروزه‌ای، جزر و مد لاجوردی یا ساحل بلورین انتخاب کنید.',
      benefitFa:
        'تا +۳۲٪ انرژی آبی، +۲۴٪ تجارت، +۲۲٪ خرد یا +۲۶٪ آرامش؛ با هم‌افزایی هفت‌گانه ×۱٫۶ هنگام هم‌ترازی با تمام ۶ لایه پیشین',
      costSummaryFa: `${toPersianDigits(SKY_ISLAND_WATER_SHADER_COST.gold)} طلا · ${toPersianDigits(SKY_ISLAND_WATER_SHADER_COST.energy)} انرژی · ${toPersianDigits(SKY_ISLAND_WATER_SHADER_COST.manaStones)} سنگ مانا`,
      unlockLevel: SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
      badgeFa: `سطح ${toPersianDigits(SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL)}+`,
      actionTarget: 'open_sky_island',
      actionLabelFa: 'جزیره شناور',
      keywordsFa: [
        'شیدر آب',
        'آب استایلیزه',
        'امواج نرم',
        'گرادیان عمق',
        'کف سفید',
        'ساحل بلورین',
        'جزر و مد لاجوردی',
        'جریان فیروزه‌ای',
        'هم‌افزایی هفت‌گانه',
        'موج دوم',
        'جزیره شناور',
      ],
      isDynamic: false,
    }),
  );

  // 17. Sky Island Civilization (Roadmap 4 — Phase 8/50: Arched Canal Bridges — Wave 2)
  entries.push(
    makeCatalogEntry({
      id: 'pillar_sky_island_arched_bridges',
      sourceKind: 'base_plot',
      category: 'buildings',
      categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.buildings,
      titleFa: 'پل‌های قوسی روی کانال',
      subtitleFa: 'فاز ۸ از ۵۰ شهر جزیره شناور · موج دوم با ۴ پل اصلی و ۴ پل فرعی سنگی',
      summaryFa:
        'پس از فعال‌سازی شیدر آب استایلیزه، ۴ پل قوسی اصلی و ۴ پل فرعی با نرده‌های سنگی و پله‌های ورودی بسازید تا میدان مرکزی به رینگ بیرونی متصل شود و میان پل کاروانی، گذرگاه فرزانگان یا پل تشریفاتی انتخاب کنید.',
      benefitFa:
        'تا +۲۸٪ تجارت، +۲۸٪ انرژی، +۲۶٪ خرد یا +۳۰٪ آرامش؛ با هم‌افزایی هشت‌گانه ×۱٫۶۸ هنگام هم‌ترازی با تمام ۷ لایه پیشین',
      costSummaryFa: `${toPersianDigits(SKY_ISLAND_ARCHED_BRIDGES_COST.gold)} طلا · ${toPersianDigits(SKY_ISLAND_ARCHED_BRIDGES_COST.energy)} انرژی · ${toPersianDigits(SKY_ISLAND_ARCHED_BRIDGES_COST.manaStones)} سنگ مانا`,
      unlockLevel: SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
      badgeFa: `سطح ${toPersianDigits(SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL)}+`,
      actionTarget: 'open_sky_island',
      actionLabelFa: 'جزیره شناور',
      keywordsFa: [
        'پل قوسی',
        'پل‌های قوسی',
        'پل روی کانال',
        'نرده سنگی',
        'پله ورودی',
        'پل کاروانی',
        'گذرگاه فرزانگان',
        'پل تشریفاتی',
        'هم‌افزایی هشت‌گانه',
        'موج دوم',
        'جزیره شناور',
      ],
      isDynamic: false,
    }),
  );

  // 18. Sky Island Civilization (Roadmap 4 — Phase 9/50: Sky Bridge Connectors — Wave 2)
  entries.push(
    makeCatalogEntry({
      id: 'pillar_sky_island_sky_bridges',
      sourceKind: 'base_plot',
      category: 'buildings',
      categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.buildings,
      titleFa: 'پل‌های معلق جزایر اقماری',
      subtitleFa: 'فاز ۹ از ۵۰ شهر جزیره شناور · موج دوم با پل‌های نورانی و نرده فیروزه‌ای',
      summaryFa:
        'پس از ساخت پل‌های قوسی روی کانال، ۶ پل معلق سنگی و نورانی با نرده‌های فیروزه‌ای احداث کنید تا جزیره اصلی به جزیره‌های اقماری اطراف متصل شود و میان شاهراه نورانی، پل انتقال اتر یا گذرگاه فیروزه‌ای انتخاب کنید.',
      benefitFa:
        'تا +۳۰٪ تجارت، +۳۲٪ انرژی، +۲۸٪ خرد یا +۳۲٪ آرامش؛ با هم‌افزایی نه‌گانه ×۱٫۷۸ هنگام هم‌ترازی با تمام ۸ لایه پیشین',
      costSummaryFa: `${toPersianDigits(SKY_ISLAND_SKY_BRIDGES_COST.gold)} طلا · ${toPersianDigits(SKY_ISLAND_SKY_BRIDGES_COST.energy)} انرژی · ${toPersianDigits(SKY_ISLAND_SKY_BRIDGES_COST.manaStones)} سنگ مانا`,
      unlockLevel: SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
      badgeFa: `سطح ${toPersianDigits(SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL)}+`,
      actionTarget: 'open_sky_island',
      actionLabelFa: 'جزیره شناور',
      keywordsFa: [
        'پل‌های معلق',
        'پل معلق',
        'جزایر اقماری',
        'نرده فیروزه‌ای',
        'شاهراه نورانی',
        'پل انتقال اتر',
        'گذرگاه فیروزه‌ای',
        'هم‌افزایی نه‌گانه',
        'موج دوم',
        'جزیره شناور',
      ],
      isDynamic: false,
    }),
  );

  // 19. Sky Island Civilization (Roadmap 4 — Phase 10/50: Water Feature Particles — Wave 2 Finale)
  entries.push(
    makeCatalogEntry({
      id: 'pillar_sky_island_water_particles',
      sourceKind: 'base_plot',
      category: 'buildings',
      categoryLabelFa: ORACLE_CATEGORY_LABELS_FA.buildings,
      titleFa: 'فواره‌ها و آبشارهای تزئینی',
      subtitleFa: 'فاز ۱۰ از ۵۰ شهر جزیره شناور · پایان موج دوم با سیستم ذرات سبک',
      summaryFa:
        'پس از تکمیل پل‌های معلق، چهار فواره قوسی میدان مرکزی و چهار آبشار پیرامونی لبه جزیره را با سیستم ذرات سبک فعال کنید و میان فواره‌های متعادل، آبشارهای اوج اتر یا مه‌پاش شبنم انتخاب کنید تا موج دوم جزیره شناور کامل شود.',
      benefitFa:
        'تا +۲۸٪ تجارت، +۳۶٪ انرژی، +۲۶٪ خرد یا +۳۴٪ آرامش؛ با هم‌افزایی ده‌گانه ×۱٫۸۸ هنگام هم‌ترازی با تمام ۹ لایه پیشین',
      costSummaryFa: `${toPersianDigits(SKY_ISLAND_WATER_PARTICLES_COST.gold)} طلا · ${toPersianDigits(SKY_ISLAND_WATER_PARTICLES_COST.energy)} انرژی · ${toPersianDigits(SKY_ISLAND_WATER_PARTICLES_COST.manaStones)} سنگ مانا`,
      unlockLevel: SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL,
      badgeFa: `سطح ${toPersianDigits(SKY_ISLAND_MIN_MAIN_HOUSE_LEVEL)}+`,
      actionTarget: 'open_sky_island',
      actionLabelFa: 'جزیره شناور',
      keywordsFa: [
        'فواره‌ها و آبشارهای تزئینی',
        'فواره مرکزی',
        'آبشار اتر',
        'مه‌پاش شبنم',
        'ذرات آب',
        'پایان موج دوم',
        'هم‌افزایی ده‌گانه',
        'نازل‌ها',
        'موج دوم',
        'جزیره شناور',
      ],
      isDynamic: false,
    }),
  );

  return entries;
}

function buildDynamicEntries(): OracleCatalogEntry[] {
  const entries: OracleCatalogEntry[] = [];
  for (const mod of dynamicGuideModulesMap.values()) {
    const cat = sanitizeOracleCategory(mod.category);
    const catLabel = mod.categoryLabelFa ?? ORACLE_CATEGORY_LABELS_FA[cat];
    const modKeywords = mod.keywordsFa ?? [];

    entries.push(
      makeCatalogEntry({
        id: `dyn_mod_${mod.moduleId}`,
        sourceKind: 'dynamic_module',
        category: cat,
        categoryLabelFa: catLabel,
        titleFa: mod.titleFa,
        subtitleFa: `ماژول خودکشف‌گر · ${catLabel}`,
        summaryFa: mod.summaryFa,
        benefitFa: mod.benefitFa ?? mod.summaryFa,
        costSummaryFa: `بازگشایی از سطح ${toPersianDigits(mod.minMainHouseLevel ?? 1)}`,
        unlockLevel: mod.minMainHouseLevel ?? 1,
        badgeFa: 'بخش جدید',
        actionTarget: mod.actionTarget ?? 'open_town_hall',
        actionLabelFa: mod.actionLabelFa ?? 'اجرا / رفتن',
        keywordsFa: [mod.titleFa, mod.summaryFa, catLabel, ...modKeywords],
        isDynamic: true,
      }),
    );

    if (Array.isArray(mod.items)) {
      for (let i = 0; i < mod.items.length; i += 1) {
        const item = mod.items[i];
        entries.push(
          makeCatalogEntry({
            id: `dyn_item_${mod.moduleId}_${item.id}`,
            sourceKind: 'dynamic_module',
            category: cat,
            categoryLabelFa: catLabel,
            titleFa: item.titleFa,
            subtitleFa: `${mod.titleFa} · ${catLabel}`,
            summaryFa: item.summaryFa,
            benefitFa: item.benefitFa ?? item.summaryFa,
            costSummaryFa: item.costSummaryFa ?? null,
            unlockLevel: item.unlockLevel ?? mod.minMainHouseLevel ?? 1,
            badgeFa: item.badgeFa ?? 'بروزرسانی جدید',
            actionTarget: item.actionTarget ?? mod.actionTarget ?? 'open_town_hall',
            actionLabelFa: item.actionLabelFa ?? mod.actionLabelFa ?? 'اجرا / رفتن',
            keywordsFa: [
              item.titleFa,
              item.summaryFa,
              mod.titleFa,
              catLabel,
              ...(item.keywordsFa ?? []),
              ...modKeywords,
            ],
            isDynamic: true,
          }),
        );
      }
    }
  }
  return entries;
}

/**
 * Builds the complete self-discovering Oracle Guide Catalog from all live
 * game registries plus any modules registered via `registerDynamicGuideModule`.
 */
export function buildAutoGuideCatalog(): OracleAutoGuideCatalog {
  const staticEntries = buildCoreSystemEntries();
  const dynamicEntries = buildDynamicEntries();
  const allEntries = [...staticEntries, ...dynamicEntries];

  const countsByCategory: Record<OracleGuideCategoryId, number> = {
    all: allEntries.length,
    buildings: 0,
    cycles: 0,
    terraforming: 0,
    combat_dungeon: 0,
    cemetery: 0,
    iranshahr: 0,
    dynamic: 0,
  };

  for (let i = 0; i < allEntries.length; i += 1) {
    countsByCategory[allEntries[i].category] += 1;
  }

  const categories: OracleCatalogCategoryMeta[] = [];
  for (let i = 0; i < ORACLE_CATEGORY_DISPLAY_ORDER.length; i += 1) {
    const catId = ORACLE_CATEGORY_DISPLAY_ORDER[i];
    const count = countsByCategory[catId];
    if (catId !== 'all' && count === 0) continue;
    categories.push(
      Object.freeze({
        id: catId,
        labelFa: ORACLE_CATEGORY_LABELS_FA[catId],
        count,
      }),
    );
  }

  return Object.freeze({
    generatedFromRegistryCount: staticEntries.length,
    dynamicModuleCount: dynamicGuideModulesMap.size,
    totalClimateCount: BIOME_CLIMATE_LABEL_FA_BY_ID.length,
    categories: Object.freeze(categories),
    entries: Object.freeze(allEntries),
  });
}

// ---------------------------------------------------------------------------
// Offline Persian Smart Search
// ---------------------------------------------------------------------------

export function searchOracleGuideCatalog(
  catalog: OracleAutoGuideCatalog,
  queryFa: string | null | undefined,
  categoryFilter: OracleGuideCategoryId = 'all',
): readonly OracleCatalogEntry[] {
  const normalizedQuery = normalizePersianSearchText(queryFa);
  const tokens = normalizedQuery ? normalizedQuery.split(' ').filter(Boolean) : [];

  const filtered =
    categoryFilter === 'all'
      ? catalog.entries
      : catalog.entries.filter((entry) => entry.category === categoryFilter);

  if (tokens.length === 0) {
    return filtered;
  }

  const scored: Array<{ entry: OracleCatalogEntry; score: number; index: number }> = [];

  for (let i = 0; i < filtered.length; i += 1) {
    const entry = filtered[i];
    const normTitle = normalizePersianSearchText(entry.titleFa);
    let matchesAll = true;
    let score = 0;

    for (let t = 0; t < tokens.length; t += 1) {
      const token = tokens[t];
      if (!entry.searchBlobNormalized.includes(token)) {
        matchesAll = false;
        break;
      }
      if (normTitle === token) score += 40;
      else if (normTitle.startsWith(token)) score += 24;
      else if (normTitle.includes(token)) score += 16;
      else score += 6;
    }

    if (matchesAll) {
      if (entry.isDynamic) score += 2;
      scored.push({ entry, score, index: i });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.entry.unlockLevel !== b.entry.unlockLevel) {
      return a.entry.unlockLevel - b.entry.unlockLevel;
    }
    return a.index - b.index;
  });

  return scored.map((s) => s.entry);
}

// ---------------------------------------------------------------------------
// Real-Time Smart Prioritization Engine (`computeSmartOracleRecommendations`)
// ---------------------------------------------------------------------------

function mapGuidanceActionToOracleAction(
  action: PlayerGuidanceState['targetAction'],
): OracleActionTarget {
  return action;
}

function buildStepRationaleFa(step: PlayerGuidanceState, level: number): {
  readonly whyNowFa: string;
  readonly benefitFa: string;
} {
  switch (step.stepId) {
    case 'lv1_build_farm':
      return {
        whyNowFa: 'اولین گام تمدن، تأمین پایدار انرژی و پایه چرخه غذا برای شهروندان است.',
        benefitFa: 'تولید خودکار انرژی و آماده شدن برای ساخت نانوایی',
      };
    case 'lv1_build_bakery':
      return {
        whyNowFa: 'گندم مزرعه بدون نانوایی به خوراک تبدیل نمی‌شود؛ با نانوایی جمعیت جان می‌گیرد.',
        benefitFa: '+۴ انرژی، +۲ رشد جمعیت و +۱ طلا در هر چرخه',
      };
    case 'lv1_upgrade_lv2':
      return {
        whyNowFa: 'مزرعه و نانوایی آماده‌اند؛ ارتقا به سطح ۲ قفل مشاغل دفاعی و بازار را باز می‌کند.',
        benefitFa: 'بازگشایی آهنگری، بازارچه، صیاد، معدن و سربازخانه',
      };
    case 'lv2_forge_or_market':
      return {
        whyNowFa: 'در سطح ۲ باید چرخه اقتصاد یا سلاح را روشن کنید تا درآمد و دفاع شهر نلنگد.',
        benefitFa: 'درآمد مستمر طلا از بازارچه یا تقویت توان رزمی با آهنگری',
      };
    case 'lv2_livestock_upgrade_lv3':
      return {
        whyNowFa: 'با آماده شدن دامداری و پایگاه سطح ۲، وقت گشودن دروازه علم در سطح ۳ است.',
        benefitFa: 'بازگشایی مدرسه، آزمایشگاه دانش و کارگاه صنعتگری',
      };
    case 'lv3_mana_stone':
      return {
        whyNowFa: 'ارتقای سطح ۳ به ۴ نیازمند سنگ مانا است؛ آن را از دانجن یا بازارچه فراهم کنید.',
        benefitFa: 'تأمین پیش‌نیاز حیاتی ارتقای تمدن به سطح ۴',
      };
    case 'lv3_crisis_or_lv4':
      return {
        whyNowFa: 'مهار بحران نخست و ارتقا به سطح ۴، آرامستان و دانشگاه را وارد چرخه می‌کند.',
        benefitFa: 'بازگشایی دانشگاه، انجمن شکارچیان، درمانگاه و آرامستان',
      };
    case 'lv4_cemetery_ritual':
      return {
        whyNowFa: 'اجرای آیین تدفین، روحیه مردم را بالا می‌برد و چرخه دین را از افت نگه می‌دارد.',
        benefitFa: 'استخراج جوهر روح و مهار فشار بحران مذهبی',
      };
    case 'lv4_university_or_council':
      return {
        whyNowFa:
          level >= 5
            ? 'شهر به عصر پنجم رسیده؛ تمرکز بر شکوفایی فرهنگ، شورا و آفرینش اقلیم است.'
            : 'با ساخت دانشگاه یا تصویب حکم در شورا، ریل‌گذاری صعود به سطح ۵ کامل می‌شود.',
        benefitFa: '+۵ دانش در هر چرخه و تسریع فناوری‌های سطح بالا',
      };
  }
}

function mapCycleToRecommendation(
  cycleId: Exclude<CivilizationCycleId, 'crisis'>,
  health: CivilizationCycleHealth,
): OracleRecommendation {
  const spec = CIVILIZATION_CYCLE_SPECS[cycleId];
  const remedy = getCivilizationCycleRemedyFa(cycleId, health);
  const isCritical = health === 'critical';

  switch (cycleId) {
    case 'food':
      return {
        id: `cycle_alert_${cycleId}`,
        priority: isCritical ? 'urgent' : 'high',
        badgeFa: isCritical ? 'چرخه بحرانی' : 'نیاز به توجه',
        titleFa: `تقویت فوری ${spec.labelFa}`,
        whyNowFa: isCritical
          ? 'چرخه غذا در وضعیت قرمز است و رشد جمعیت را تهدید می‌کند.'
          : 'ذخیره و جریان چرخه غذا رو به کاهش است.',
        benefitFa: remedy || spec.impactSummaryFa,
        ctaLabelFa: 'کارگاه‌ها',
        actionTarget: 'open_build_workplaces',
        sourceCategory: 'cycles',
      };
    case 'economy':
      return {
        id: `cycle_alert_${cycleId}`,
        priority: isCritical ? 'urgent' : 'high',
        badgeFa: isCritical ? 'چرخه بحرانی' : 'نیاز به توجه',
        titleFa: `احیای ${spec.labelFa} و خزانه`,
        whyNowFa: isCritical
          ? 'چرخه اقتصاد دچار افت شدید شده و ساخت‌وسازها را کند می‌کند.'
          : 'بازارچه و استخراج به تقویت نیاز دارند.',
        benefitFa: remedy || spec.impactSummaryFa,
        ctaLabelFa: 'کارگاه‌ها',
        actionTarget: 'open_build_workplaces',
        sourceCategory: 'cycles',
      };
    case 'weapons':
      return {
        id: `cycle_alert_${cycleId}`,
        priority: isCritical ? 'urgent' : 'high',
        badgeFa: isCritical ? 'چرخه بحرانی' : 'نیاز به توجه',
        titleFa: `تقویت ${spec.labelFa}`,
        whyNowFa: isCritical
          ? 'امنیت شهر در وضعیت قرمز است؛ آهنگری و پادگان را فوراً تقویت کنید.'
          : 'قدرت دفاعی شهر نیاز به تجهیز بیشتر دارد.',
        benefitFa: remedy || spec.impactSummaryFa,
        ctaLabelFa: 'کارگاه‌ها',
        actionTarget: 'open_build_workplaces',
        sourceCategory: 'cycles',
      };
    case 'knowledge':
      return {
        id: `cycle_alert_${cycleId}`,
        priority: isCritical ? 'urgent' : 'high',
        badgeFa: isCritical ? 'چرخه بحرانی' : 'نیاز به توجه',
        titleFa: `شتاب‌بخشی به ${spec.labelFa}`,
        whyNowFa: isCritical
          ? 'تولید خرد و پژوهش عقب افتاده و سرعت پیشرفت علمی پایین آمده است.'
          : 'مدرسه یا آزمایشگاه کارایی علمی شهر را پایدار می‌کند.',
        benefitFa: remedy || spec.impactSummaryFa,
        ctaLabelFa: 'کارگاه‌ها',
        actionTarget: 'open_build_workplaces',
        sourceCategory: 'cycles',
      };
    case 'faith':
      return {
        id: `cycle_alert_${cycleId}`,
        priority: isCritical ? 'urgent' : 'high',
        badgeFa: isCritical ? 'چرخه بحرانی' : 'نیاز به توجه',
        titleFa: `آرامش‌بخشی به ${spec.labelFa}`,
        whyNowFa: isCritical
          ? 'بی‌توجهی به آیین و یادبود، روحیه شهر را به مرز بحران رسانده است.'
          : 'اجرای آیین آرامستان به پایداری روحیه کمک می‌کند.',
        benefitFa: remedy || spec.impactSummaryFa,
        ctaLabelFa: 'آرامستان',
        actionTarget: 'open_cemetery',
        sourceCategory: 'cemetery',
      };
  }
}

function mapPredictedCrisisToRecommendation(
  crisis: PredictedCosmicCrisis,
): OracleRecommendation {
  return {
    id: `forecast_crisis_${crisis.id}`,
    priority: 'high',
    badgeFa: `پیش‌بینی بحران · ${toPersianDigits(crisis.probabilityPct)}٪`,
    titleFa: `پیشگیری از ${crisis.titleFa}`,
    whyNowFa: crisis.causeFa,
    benefitFa: `اقدام زودهنگام (${crisis.horizonLabelFa}) از بروز بحران جلوگیری می‌کند`,
    ctaLabelFa: crisis.preventiveActionLabelFa,
    actionTarget: crisis.preventiveActionTarget,
    sourceCategory:
      crisis.preventiveActionTarget === 'open_terraforming'
        ? 'terraforming'
        : crisis.preventiveActionTarget === 'open_cemetery'
          ? 'cemetery'
          : crisis.preventiveActionTarget === 'open_crisis'
            ? 'combat_dungeon'
            : 'buildings',
  };
}

export function getNextLevelUnlockSummaryFa(mainHouseLevel: number): {
  readonly nextLevelNumber: number | null;
  readonly summaryFa: string;
} {
  const safeLvl = safeClampedLevel(mainHouseLevel, 1, 5);
  if (safeLvl >= 5) {
    return {
      nextLevelNumber: null,
      summaryFa: 'تمامی ۵ سطح خانه اصلی گشوده شده‌اند؛ عصر شکوفایی و اکتشاف کهکشانی پیش روی شماست.',
    };
  }
  const nextLvl = safeLvl + 1;
  const unlockedHere = PROFESSION_UNLOCK_REGISTRY.filter(
    (entry) => entry.unlockMainHouseLevel === nextLvl,
  );
  const titles = Array.from(new Set(unlockedHere.map((e) => e.buildingTitleFa)));
  const preview = titles.length > 0 ? titles.join('، ') : 'ساختمان‌ها و چرخه‌های نو';
  return {
    nextLevelNumber: nextLvl,
    summaryFa: `در سطح ${toPersianDigits(nextLvl)} باز می‌شوند: ${preview}`,
  };
}

/**
 * Computes real-time, 100% offline smart guidance recommendations tailored to the
 * player's exact live city state, 6-cycle health, unlocked workshops, and dynamic modules.
 */
export function computeSmartOracleRecommendations(
  input: SmartOracleInput | null | undefined,
): SmartOracleRecommendationsResult {
  const safeLevel = safeClampedLevel(input?.mainHouseLevel, 1, 5);
  const builtSet = new Set<string>(
    Array.isArray(input?.builtWorkplaces)
      ? input.builtWorkplaces
          .filter((k): k is string => typeof k === 'string')
          .map((k) => k.trim().toLowerCase())
      : [],
  );

  const bakeryCount = Math.max(
    safeNonNegInt(input?.bakeryCount),
    builtSet.has('bakery') ? 1 : 0,
  );
  const blacksmithCount = Math.max(
    safeNonNegInt(input?.blacksmithCount),
    builtSet.has('blacksmith') ? 1 : 0,
  );
  const marketCount = Math.max(
    safeNonNegInt(input?.marketCount),
    builtSet.has('market') ? 1 : 0,
  );
  const universityCount = Math.max(
    safeNonNegInt(input?.universityCount),
    builtSet.has('university') ? 1 : 0,
  );

  const activeStep = computePlayerGuidanceState({
    mainHouseLevel: safeLevel,
    farmCount: input?.farmCount,
    bakeryCount,
    blacksmithCount,
    marketCount,
    domesticLivestockCount: input?.domesticLivestockCount,
    manaStones: input?.manaStones,
    hasActiveCrisis: input?.hasActiveCrisis,
    resolvedCrisesCount: input?.resolvedCrisesCount,
    cemeteryCeremonyCount: input?.cemeteryCeremonyCount,
    universityCount,
    hasCouncilActivity: input?.hasCouncilActivity,
    builtWorkplaces: input?.builtWorkplaces,
    dismissed: input?.dismissed,
  });

  const candidates: OracleRecommendation[] = [];
  const seenIds = new Set<string>();
  const pushCandidate = (rec: OracleRecommendation) => {
    if (seenIds.has(rec.id)) return;
    seenIds.add(rec.id);
    candidates.push(rec);
  };

  // 1. Inspect 6-cycle health for red (critical) & yellow (warning) signals
  let criticalCyclesCount = 0;
  let warningCyclesCount = 0;
  const criticalRecs: OracleRecommendation[] = [];
  const warningRecs: OracleRecommendation[] = [];
  const cycles = input?.cyclesSnapshot?.cycles ?? [];

  for (let i = 0; i < cycles.length; i += 1) {
    const c = cycles[i];
    if (!c || c.id === 'crisis') continue;
    if (c.health === 'critical') {
      criticalCyclesCount += 1;
      criticalRecs.push(mapCycleToRecommendation(c.id, 'critical'));
    } else if (c.health === 'warning') {
      warningCyclesCount += 1;
      warningRecs.push(mapCycleToRecommendation(c.id, 'warning'));
    }
  }

  // 2. Active Crisis takes highest immediate emergency priority
  if (Boolean(input?.hasActiveCrisis)) {
    pushCandidate({
      id: 'urgent_active_crisis',
      priority: 'urgent',
      badgeFa: 'اقدام فوری',
      titleFa: 'مهار فوری بحران فعال شهر',
      whyNowFa: 'بحران فعال در حال فرسایش منابع و روحیه مردم است و باید پیش از گسترش مهار شود.',
      benefitFa: 'بازگشت پایداری شهر و دریافت پاداش عبور از بحران',
      ctaLabelFa: 'مهار بحران',
      actionTarget: 'open_crisis',
      sourceCategory: 'combat_dungeon',
    });
  }

  // 3. Critical red cycles come right after active crisis
  for (let i = 0; i < criticalRecs.length; i += 1) {
    pushCandidate(criticalRecs[i]);
  }

  // 4. Current progression step from Never-Stuck Player Guidance Engine
  if (!activeStep.completedAll) {
    const rationale = buildStepRationaleFa(activeStep, safeLevel);
    pushCandidate({
      id: `step_${activeStep.stepId}`,
      priority: criticalRecs.length === 0 && !input?.hasActiveCrisis ? 'urgent' : 'high',
      badgeFa: `قدم ${toPersianDigits(activeStep.currentStepNumber)} از ${toPersianDigits(activeStep.totalSteps)}`,
      titleFa: activeStep.titleFa,
      whyNowFa: rationale.whyNowFa,
      benefitFa: rationale.benefitFa,
      ctaLabelFa: activeStep.ctaLabelFa,
      actionTarget: mapGuidanceActionToOracleAction(activeStep.targetAction),
      sourceCategory:
        activeStep.targetAction === 'open_cemetery'
          ? 'cemetery'
          : activeStep.targetAction === 'open_mana_source' || activeStep.targetAction === 'open_crisis'
            ? 'combat_dungeon'
            : 'buildings',
    });
  }

  // 4b. High-probability predicted crises from Planetary Strategy Forecast Engine
  // Placed after activeStep so tutorial steps never lock, and promoted to top when completedAll.
  const strategyForecast =
    input?.forecastResult ??
    computePlanetaryStrategyForecast({
      mainHouseLevel: safeLevel,
      gold: input?.gold,
      goldRate: input?.goldRate,
      energy: input?.energy,
      energyCap: input?.energyCap,
      energyRate: input?.energyRate,
      waterCoveragePercent: input?.waterCoveragePercent,
      waterRate: input?.waterRate,
      foodBalance: input?.foodBalance,
      foodRate: input?.foodRate,
      wisdom: input?.wisdom,
      wisdomRate: input?.wisdomRate,
      manaStones: input?.manaStones,
      manaStoneRate: input?.manaStoneRate,
      power: input?.power,
      powerRate: input?.powerRate,
      population: input?.population,
      populationCap: input?.populationCap,
      cyclesSnapshot: input?.cyclesSnapshot,
      hasActiveCrisis: input?.hasActiveCrisis,
      activeCrisisPhase: input?.activeCrisisPhase,
      activeCrisisMitigationProgress: input?.activeCrisisMitigationProgress,
      crisisPressurePct: input?.crisisPressurePct,
      dominantClimateId: input?.dominantClimateId,
      tensionLevel: input?.tensionLevel,
      nesyanPresence: input?.nesyanPresence,
      biomeShiftRatio: input?.biomeShiftRatio,
      planetNameFa: input?.planetNameFa,
      isIranShahrActive: input?.isIranShahrActive,
      farmCount: input?.farmCount,
      bakeryCount,
      waterMillCount: input?.waterMillCount,
      barracksCount: input?.barracksCount,
      spatialInfluenceSummary: input?.spatialInfluenceSummary,
      storytellerPulse: input?.storytellerPulse,
    });

  for (let i = 0; i < strategyForecast.predictedCrises.length; i += 1) {
    const predicted = strategyForecast.predictedCrises[i];
    if (predicted.riskLevel === 'high') {
      pushCandidate(mapPredictedCrisisToRecommendation(predicted));
    }
  }

  // 4c. Lv.2+ Spatial Influence Defense Gap Advisory (strictly silent at Lv.1)
  if (safeLevel >= 2 && strategyForecast.spatialDefenseInsightFa) {
    const spatialSummary = input?.spatialInfluenceSummary;
    const vulnScore = spatialSummary?.maxVulnerability ?? 0;
    const dirFa = spatialSummary?.vulnerableDirectionFa ?? 'مرکزی';
    pushCandidate({
      id: 'rec_spatial_defense_gap',
      priority: vulnScore >= 0.75 ? 'high' : 'recommended',
      badgeFa: 'پایش دفاعی شهر',
      titleFa: `تقویت پوشش دفاعی بخش ${dirFa}`,
      whyNowFa: strategyForecast.spatialDefenseInsightFa,
      benefitFa: 'کاهش آسیب‌پذیری نقاط پررونق و پوشش بهتر مرزهای شهر',
      ctaLabelFa: 'ساخت بنا',
      actionTarget: 'open_build_plots',
      sourceCategory: 'combat_dungeon',
    });
  }

  // 4d. Lv.2+ Emergent Storyteller Pacing & Faction Narrative Memory Advisory (strictly silent at Lv.1)
  if (safeLevel >= 2 && strategyForecast.storytellerInsightFa) {
    const pulse = input?.storytellerPulse;
    const phaseLabelFa = pulse?.phaseLabelFa ?? 'آهنگ جهان';
    pushCandidate({
      id: 'rec_storyteller_pulse',
      priority: 'recommended',
      badgeFa: 'ریتم جهان',
      titleFa: phaseLabelFa,
      whyNowFa: strategyForecast.storytellerInsightFa,
      benefitFa:
        pulse?.pacingPhase === 'recovery_boon'
          ? 'بهره‌برداری از دوره آرامش برای بازسازی، تجارت و تقویت روحیه'
          : 'هماهنگی تصمیم‌های شهر با ریتم دراماتیک و خاطره جناح‌ها',
      ctaLabelFa: pulse?.pacingPhase === 'dramatic_peak' ? 'بررسی شهر' : 'تالار شورا',
      actionTarget: pulse?.pacingPhase === 'dramatic_peak' ? 'open_town_hall' : 'open_council_hall',
      sourceCategory: 'combat_dungeon',
    });
  }

  // 5. Yellow warning cycles
  for (let i = 0; i < warningRecs.length; i += 1) {
    pushCandidate(warningRecs[i]);
  }

  // 6. Water balance / Water Mill check
  const waterPct = safeNonNegNumber(input?.waterCoveragePercent, 35);
  const waterMillCount = safeNonNegInt(input?.waterMillCount, 0);
  if (waterPct < 24 && waterMillCount < 1) {
    pushCandidate({
      id: 'rec_water_mill',
      priority: 'high',
      badgeFa: 'تأمین آب',
      titleFa: 'ساخت آسیاب آب برای آب‌رسانی پایدار',
      whyNowFa: 'پوشش آب شهر پایین است و آسیاب آب جلوی بحران خشکسالی را می‌گیرد.',
      benefitFa: 'تولید مداوم آب و جلوگیری از افت جمعیت',
      ctaLabelFa: 'ساخت بنا',
      actionTarget: 'open_build_plots',
      sourceCategory: 'buildings',
    });
  }

  // 7. Newly unlocked & unbuilt guild workshops for current level
  for (let i = 0; i < BUILDABLE_PROFESSION_WORKPLACE_KEYS.length; i += 1) {
    const wpKey = BUILDABLE_PROFESSION_WORKPLACE_KEYS[i];
    if (builtSet.has(wpKey)) continue;
    const reqLevel = getRequiredMainHouseLevelForBuilding(wpKey);
    if (reqLevel > safeLevel) continue;
    if (wpKey === 'bakery' && bakeryCount > 0) continue;
    if (wpKey === 'blacksmith' && blacksmithCount > 0) continue;
    if (wpKey === 'market' && marketCount > 0) continue;
    if (wpKey === 'university' && universityCount > 0) continue;

    const entry = PROFESSION_UNLOCK_REGISTRY.find((r) => r.buildingKey === wpKey);
    if (!entry) continue;
    pushCandidate({
      id: `rec_unbuilt_wp_${wpKey}`,
      priority: 'recommended',
      badgeFa: `پیشنهاد سطح ${toPersianDigits(reqLevel)}`,
      titleFa: `ساخت ${entry.buildingTitleFa}`,
      whyNowFa: `این کارگاه در سطح ${toPersianDigits(reqLevel)} آزاد شده و هنوز در شهر بنا نشده است.`,
      benefitFa: formatYieldBenefitFa(wpKey),
      ctaLabelFa: 'کارگاه‌ها',
      actionTarget: 'open_build_workplaces',
      sourceCategory: 'buildings',
    });
  }

  // 8. Cemetery ritual when souls await or Lv.4+ unlocked
  const fallenSoulsCount = safeNonNegInt(input?.fallenSoulsCount, 0);
  const ceremonyCount = safeNonNegInt(input?.cemeteryCeremonyCount, 0);
  if ((safeLevel >= 4 && ceremonyCount === 0) || fallenSoulsCount > 0) {
    pushCandidate({
      id: 'rec_cemetery_memorial',
      priority: 'recommended',
      badgeFa: 'دین و آرامش',
      titleFa: 'بازدید از آرامستان و آیین یادبود',
      whyNowFa:
        fallenSoulsCount > 0
          ? 'یادبود درگذشتگان در آرامستان روحیه مردم را تازه و جوهر روح تولید می‌کند.'
          : 'آیین آرامستان پیوند معنوی شهر را تقویت می‌کند.',
      benefitFa: '+جوهر روح و تعادل چرخه دین و آیین',
      ctaLabelFa: 'آرامستان',
      actionTarget: 'open_cemetery',
      sourceCategory: 'cemetery',
    });
  }

  // 9. Terraforming living biome
  if (!input?.hasSavedTerraforming) {
    pushCandidate({
      id: 'rec_terraforming',
      priority: 'recommended',
      badgeFa: 'زیست‌بوم زنده',
      titleFa: 'شکل‌دهی اقلیم و حفر دریاچه یا چشمه',
      whyNowFa: 'با ابزارهای آفرینش اقلیم می‌توانید پوشش آب و سرسبزی سیاره را شکل دهید.',
      benefitFa: 'پیدایش اقلیم معتدل، آبشار و رویش جنگل بومی',
      ctaLabelFa: 'آفرینش اقلیم',
      actionTarget: 'open_terraforming',
      sourceCategory: 'terraforming',
    });
  }

  // 10. Iran-Shahr Monument / Literary Exploration when active
  if (input?.isIranShahrActive) {
    const builtMonuments = safeNonNegInt(input?.constructedIranShahrMonumentsCount, 0);
    if (builtMonuments < IRANSHAHR_MONUMENTS.length) {
      pushCandidate({
        id: 'rec_iranshahr_monument',
        priority: 'recommended',
        badgeFa: 'ایران‌شهر',
        titleFa: 'ساخت یادمان تاریخی در ایران‌شهر',
        whyNowFa: 'بناهای تاریخی ایران‌شهر پاداش‌های ماندگار آبیاری، دانش و دیپلماسی می‌آورند.',
        benefitFa: 'افزایش شکوه تمدن و آزادسازی رویدادهای ادبی',
        ctaLabelFa: 'ایران‌شهر',
        actionTarget: 'open_iranshahr',
        sourceCategory: 'iranshahr',
      });
    }
  }

  // 11. Dynamic future modules registered via `registerDynamicGuideModule`
  const safeInput: SmartOracleInput = input ?? {};
  for (const mod of dynamicGuideModulesMap.values()) {
    const reqLvl = mod.minMainHouseLevel ?? 1;
    if (reqLvl > safeLevel) continue;
    if (mod.isCompleted && mod.isCompleted(safeInput)) continue;
    pushCandidate({
      id: `rec_dyn_${mod.moduleId}`,
      priority: (mod.priorityHint ?? 55) >= 80 ? 'high' : 'recommended',
      badgeFa: 'بخش جدید',
      titleFa: mod.titleFa,
      whyNowFa: mod.whyNowFa ?? mod.summaryFa,
      benefitFa: mod.benefitFa ?? mod.summaryFa,
      ctaLabelFa: mod.actionLabelFa ?? 'اجرا / رفتن',
      actionTarget: mod.actionTarget ?? 'open_town_hall',
      sourceCategory: mod.category ?? 'dynamic',
      isDynamicModule: true,
    });
  }

  // 12. Guaranteed fallback for maxed/endgame towns so Primary Urgent is never empty
  if (candidates.length === 0) {
    pushCandidate({
      id: 'rec_endgame_mastery',
      priority: 'recommended',
      badgeFa: 'عصر شکوفایی',
      titleFa: 'مدیریت قوانین شورا و آفرینش اقلیم',
      whyNowFa: 'تمام کارگاه‌های پایه برپا شده‌اند؛ وقت اوج‌گیری فرهنگ، دانجن و اقلیم‌سازی است.',
      benefitFa: 'ارتقای پایداری بلندمدت و فتح دستاوردهای برتر',
      ctaLabelFa: 'تالار شورا',
      actionTarget: 'open_council_hall',
      sourceCategory: 'combat_dungeon',
    });
  }

  if (candidates.length === 1) {
    pushCandidate({
      id: 'rec_dungeon_mana_hunt',
      priority: 'recommended',
      badgeFa: 'سفر قهرمانان',
      titleFa: 'پاکسازی دانجن و شکار غنایم',
      whyNowFa: 'فتح اتاق‌های دانجن ذخیره طلا، سنگ مانا و تجربه قهرمانان را افزایش می‌دهد.',
      benefitFa: 'تأمین منابع کمیاب و رشد رزمندگان',
      ctaLabelFa: 'ورود به دانجن',
      actionTarget: 'open_dungeon',
      sourceCategory: 'combat_dungeon',
    });
  }

  const [primaryUrgent, ...rest] = candidates;
  const nextSuggestions = rest.slice(0, 3);
  const nextLevelInfo = getNextLevelUnlockSummaryFa(safeLevel);

  return {
    activeStep,
    primaryUrgent,
    nextSuggestions,
    criticalCyclesCount,
    warningCyclesCount,
    weakestCycleId: input?.cyclesSnapshot?.weakestCycleId ?? null,
    nextLevelNumber: nextLevelInfo.nextLevelNumber,
    nextLevelUnlockSummaryFa: nextLevelInfo.summaryFa,
    strategyForecast,
  };
}

// ---------------------------------------------------------------------------
// Civilization Roadmap Stages (Tab 3: Lv.1 -> Era of Stars)
// ---------------------------------------------------------------------------

export function getCivilizationRoadmapStages(
  mainHouseLevel: number | null | undefined,
): readonly OracleRoadmapStage[] {
  const safeLvl = safeClampedLevel(mainHouseLevel, 1, 5);

  const stageMeta: ReadonlyArray<{
    readonly level: 1 | 2 | 3 | 4 | 5;
    readonly titleFa: string;
    readonly eraSubtitleFa: string;
    readonly extraUnlocksFa: readonly string[];
    readonly cycleFocusFa: string;
    readonly keyGoalFa: string;
  }> = [
    {
      level: 1,
      titleFa: 'سطح ۱ · نخستین دهکده',
      eraSubtitleFa: 'پایه‌گذاری خوراک، سرپناه و آب',
      extraUnlocksFa: ['آفرینش اقلیم زنده', 'ساخت مزرعه، خانه و آسیاب آب'],
      cycleFocusFa: 'چرخه غذا',
      keyGoalFa: 'ساخت مزرعه و نانوایی و ارتقای خانه اصلی به سطح ۲',
    },
    {
      level: 2,
      titleFa: 'سطح ۲ · عصر دادوستد و سپر',
      eraSubtitleFa: 'تجارت، آهنگری و دفاع مرزها',
      extraUnlocksFa: ['کلسیوم و نبردها', 'سربازخانه و بازارچه تجاری'],
      cycleFocusFa: 'چرخه‌های اقتصاد و سلاح و دفاع',
      keyGoalFa: 'ساخت آهنگری یا بازارچه، تقویت دامداری و آمادگی برای سطح ۳',
    },
    {
      level: 3,
      titleFa: 'سطح ۳ · عصر دانایی و کیمیا',
      eraSubtitleFa: 'پژوهش، سنگ مانا و مهار بحران‌ها',
      extraUnlocksFa: ['دانجن‌های سنگ مانا', 'تالار شورا و احکام شهر'],
      cycleFocusFa: 'چرخه دانش و تحقیق + مهار فشار بحران',
      keyGoalFa: 'کسب سنگ مانا، مهار اولین بحران و ساخت مدرسه و آزمایشگاه',
    },
    {
      level: 4,
      titleFa: 'سطح ۴ · عصر آیین و آکادمی',
      eraSubtitleFa: 'روحیه معنوی، دانشگاه و شکارچیان',
      extraUnlocksFa: ['آرامستان سه‌بعدی و تناسخ', 'انجمن شکارچیان و درمانگاه'],
      cycleFocusFa: 'چرخه دین و آیین و شکوفایی علمی',
      keyGoalFa: 'برگزاری آیین تدفین و برپایی دانشگاه یا حکم شورا',
    },
    {
      level: 5,
      titleFa: 'سطح ۵+ · عصر فرهنگ و ستارگان',
      eraSubtitleFa: 'شکوه هنر، امپراتوری کهکشانی و ایران‌شهر',
      extraUnlocksFa: ['تالار هنر و فرهنگ', 'فتح کهکشانی، ناوگان و مستعمره‌سازی'],
      cycleFocusFa: 'هم‌افزایی کامل ۶ چرخه تمدن',
      keyGoalFa: 'تکمیل بناهای باشکوه و گسترش تمدن در میان ستارگان',
    },
  ];

  return stageMeta.map((meta) => {
    const registryBuildings = PROFESSION_UNLOCK_REGISTRY.filter(
      (r) => r.unlockMainHouseLevel === meta.level,
    ).map((r) => `${r.buildingTitleFa} (${r.titleFa})`);

    const combinedUnlocks = Array.from(new Set([...registryBuildings, ...meta.extraUnlocksFa]));
    const status: OracleRoadmapStage['status'] =
      safeLvl > meta.level ? 'completed' : safeLvl === meta.level ? 'current' : 'upcoming';

    return Object.freeze({
      level: meta.level,
      titleFa: meta.titleFa,
      eraSubtitleFa: meta.eraSubtitleFa,
      status,
      unlocksFa: Object.freeze(combinedUnlocks),
      cycleFocusFa: meta.cycleFocusFa,
      keyGoalFa: meta.keyGoalFa,
    });
  });
}

// ---------------------------------------------------------------------------
// saveId-Scoped Oracle Capsule Preferences & Cleanup
// ---------------------------------------------------------------------------

function sanitizeSaveId(saveId: string | null | undefined): string {
  if (typeof saveId !== 'string') return 'default';
  const cleaned = saveId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100);
  return cleaned.length > 0 ? cleaned : 'default';
}

export function getOracleCapsuleStorageKey(saveId: string | null | undefined): string {
  return `${ORACLE_CAPSULE_STORAGE_PREFIX}${sanitizeSaveId(saveId)}`;
}

export function loadOracleCapsuleCollapsed(saveId: string | null | undefined): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(getOracleCapsuleStorageKey(saveId)) === '1';
  } catch {
    return false;
  }
}

export function saveOracleCapsuleCollapsed(
  saveId: string | null | undefined,
  collapsed: boolean,
): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const key = getOracleCapsuleStorageKey(saveId);
    if (collapsed) {
      window.localStorage.setItem(key, '1');
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage quota or restricted-mode errors
  }
}

export function clearOracleGuideStorage(saveId: string | null | undefined): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(getOracleCapsuleStorageKey(saveId));
  } catch {
    // Ignore cleanup errors
  }
}
