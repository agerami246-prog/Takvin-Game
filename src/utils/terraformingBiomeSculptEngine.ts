/**
 * Pure, deterministic "آفرینش اقلیم از صفر" (Biome & Terrain Creation Kit) Engine.
 *
 * - 11 deterministic tools across 3 categories (`terrain` | `nature` | `elements`)
 * - 3 brush sizes (`small` | `medium` | `large`)
 * - Compact delta Undo stack (up to 5 steps on pre-captured changed cell slices)
 * - Village Safe-Zone Anti-Soft-Lock guard (`حریم دهکده محفوظ است`)
 * - Real wiring into existing LivingTerrainGrid, LivingWaterFlowState,
 *   LivingSoilMoistureState, LivingSnowAccumulationState, LivingSpringPlacementState,
 *   FluidHazardHeightfieldState, and TakvinGenesisAI (33 climates + sensorySignal).
 *
 * Strict engineering guarantees:
 * - ZERO side effects on import, ZERO window/document/WebGL dependencies.
 * - Strict Number.isFinite guards & clamped outputs (never produces NaN/Infinity).
 * - Zero heap allocations in `syncBiomeStrokeToTakvinAiZeroAlloc` hot path.
 * - Backward compatible with `schemaVersion: 2` saves and legacy `SculptToolId`.
 */

import {
  CLIMATE_PROFILES,
  KOPPEN_CLIMATE_CODES,
  KOPPEN_CLIMATE_IDS,
  MAX_ATMOSPHERE_TINT_BLEND,
  classifyKoppenClimate,
  getClimateProfile,
  sanitizeClimateId,
  type KoppenClimateCode,
} from './takvinAi/koppenClimateEngine';
import {
  IRAN_SHAHR_PHYSICS_PROFILE,
  type PlanetaryPhysicsProfile,
} from './takvinAi/planetaryPhysicsAndWorldFactory';
import {
  createGridCellOut,
  syncTerrainHazardToGrid,
  worldToSpatialGrid,
  type GridCellOut,
  type SpatialGridTarget,
} from './takvinAi/takvinWorldAdapter';
import {
  SPATIAL_BUFFER_LEN,
  SPATIAL_GRID_SIZE,
  type KoppenClimateId,
  type SensoryFeedbackSignal,
} from './takvinAi/types';
import {
  TERRAIN_SOIL_TYPE,
  recomputeTerrainSlopesAndSoil,
  type LivingTerrainGrid,
} from './livingTerrainGridEngine';
import {
  setLivingWaterDepth,
  stepLivingWaterFlow,
  type LivingWaterFlowState,
} from './livingWaterFlowEngine';
import {
  setLivingSoilMoisture,
  stepLivingSoilMoisture,
  type LivingSoilMoistureState,
} from './livingSoilMoistureEngine';
import {
  applySnowfallBurst,
  type LivingSnowAccumulationState,
} from './livingSnowAccumulationEngine';
import {
  plantLivingSpring,
  type LivingSpring,
  type LivingSpringPlacementState,
} from './livingSpringPlacementEngine';
import {
  DEFAULT_FLUID_HAZARD_CONFIG,
  injectFluidSourceInPlace,
  setMagmaVentSourceInPlace,
  type FluidHazardHeightfieldState,
} from './fluidHazardHeightfieldEngine';
import { applyRaiseMountainBrush } from './terraformingRaiseBrushEngine';
import { applyDigChannelBrush } from './terraformingDigChannelEngine';
import {
  applyHydraulicErosionBrush,
  type HydraulicErosionScratch,
} from './hydraulicErosionBrushEngine';
import type { SculptToolId } from './terraformingMinimalToolbarEngine';
import type { PlanetBrushSizePresetId } from './planetTerraformingProjectionEngine';

export const BIOME_SCULPT_SCHEMA_VERSION = 2 as const;
export const MAX_BIOME_UNDO_STEPS = 5 as const;
export const VILLAGE_SAFE_ZONE_FEEDBACK_FA = 'حریم دهکده محفوظ است' as const;

export type BiomeSculptCategoryId = 'terrain' | 'nature' | 'elements';

export type BiomeSculptToolId =
  | 'mountain'
  | 'canyon'
  | 'flatten_plain'
  | 'lake_river'
  | 'hydraulic_erosion'
  | 'spring'
  | 'forest'
  | 'tropical'
  | 'desert'
  | 'volcano'
  | 'snow'
  | 'origin_crystal';

export type BiomeBrushSizeId = PlanetBrushSizePresetId; // 'small' | 'medium' | 'large'

export interface BiomeSculptCategorySpec {
  readonly id: BiomeSculptCategoryId;
  readonly labelFa: string;
  readonly toolIds: readonly BiomeSculptToolId[];
}

export interface BiomeSculptToolSpec {
  readonly id: BiomeSculptToolId;
  readonly category: BiomeSculptCategoryId;
  readonly labelFa: string;
  readonly shortLabelFa: string;
  readonly ariaLabelFa: string;
  readonly legacySculptTool: SculptToolId;
  readonly targetClimateCode: KoppenClimateCode;
  readonly primaryHex: string;
  readonly haloHex: string;
  readonly isSingleTap: boolean;
  readonly blockedInVillageCore: boolean;
  readonly hintTouchFa: string;
  readonly hintDesktopFa: string;
}

export interface BiomeBrushSizeSpec {
  readonly id: BiomeBrushSizeId;
  readonly shortLabelFa: string;
  readonly labelFa: string;
  readonly radiusSim: number;
}

export const BIOME_BRUSH_SIZES: readonly BiomeBrushSizeSpec[] = Object.freeze([
  Object.freeze({ id: 'small', shortLabelFa: 'ک', labelFa: 'کوچک', radiusSim: 1.2 }),
  Object.freeze({ id: 'medium', shortLabelFa: 'م', labelFa: 'متوسط', radiusSim: 1.8 }),
  Object.freeze({ id: 'large', shortLabelFa: 'ب', labelFa: 'بزرگ', radiusSim: 3.0 }),
]);

export const BIOME_SCULPT_CATEGORIES: readonly BiomeSculptCategorySpec[] = Object.freeze([
  Object.freeze({
    id: 'terrain',
    labelFa: 'زمین',
    toolIds: Object.freeze([
      'mountain',
      'canyon',
      'flatten_plain',
      'lake_river',
      'hydraulic_erosion',
    ] as const),
  }),
  Object.freeze({
    id: 'nature',
    labelFa: 'طبیعت',
    toolIds: Object.freeze(['spring', 'forest', 'tropical', 'desert'] as const),
  }),
  Object.freeze({
    id: 'elements',
    labelFa: 'عناصر',
    toolIds: Object.freeze(['volcano', 'snow', 'origin_crystal'] as const),
  }),
]);

export const BIOME_SCULPT_TOOL_IDS: readonly BiomeSculptToolId[] = Object.freeze([
  'mountain',
  'canyon',
  'flatten_plain',
  'lake_river',
  'hydraulic_erosion',
  'spring',
  'forest',
  'tropical',
  'desert',
  'volcano',
  'snow',
  'origin_crystal',
]);

export const BIOME_SCULPT_TOOLS: Readonly<Record<BiomeSculptToolId, BiomeSculptToolSpec>> =
  Object.freeze({
    mountain: Object.freeze({
      id: 'mountain',
      category: 'terrain',
      labelFa: 'کوه‌سازی',
      shortLabelFa: 'کوه',
      ariaLabelFa: 'ابزار کوه‌سازی و صخره‌سازی با قله برفی',
      legacySculptTool: 'raise',
      targetClimateCode: 'ET',
      primaryHex: '#f59e0b',
      haloHex: '#fde68a',
      isSingleTap: false,
      blockedInVillageCore: true,
      hintTouchFa: 'کوه: انگشت را بکش تا ارتفاع صخره‌ای و قله برفی بسازی',
      hintDesktopFa: 'کوه: کلیک و درگ کن تا ارتفاع صخره‌ای و قله برفی بسازی',
    }),
    canyon: Object.freeze({
      id: 'canyon',
      category: 'terrain',
      labelFa: 'حفر دره',
      shortLabelFa: 'دره',
      ariaLabelFa: 'ابزار حفر دره و تنگه خشک بدون تزریق آب',
      legacySculptTool: 'dig',
      targetClimateCode: 'BSh',
      primaryHex: '#a8a29e',
      haloHex: '#d6d3d1',
      isSingleTap: false,
      blockedInVillageCore: true,
      hintTouchFa: 'دره: برای ساخت تنگه و کانال خشک روی زمین بکش',
      hintDesktopFa: 'دره: برای ساخت تنگه و کانال خشک کلیک و درگ کن',
    }),
    flatten_plain: Object.freeze({
      id: 'flatten_plain',
      category: 'terrain',
      labelFa: 'دشت هموار',
      shortLabelFa: 'دشت',
      ariaLabelFa: 'ابزار هموارسازی زمین و ساخت دشت حاصلخیز',
      legacySculptTool: 'raise',
      targetClimateCode: 'Cfb',
      primaryHex: '#84cc16',
      haloHex: '#bef264',
      isSingleTap: false,
      blockedInVillageCore: false,
      hintTouchFa: 'دشت: زمین را به سطح هموار و خاک حاصلخیز تبدیل کن',
      hintDesktopFa: 'دشت: کلیک و درگ کن تا دشت هموار و حاصلخیز بسازی',
    }),
    lake_river: Object.freeze({
      id: 'lake_river',
      category: 'terrain',
      labelFa: 'دریاچه و رود',
      shortLabelFa: 'دریاچه',
      ariaLabelFa: 'ابزار حفر بستر زیر سطح آب و پر کردن با آب زنده',
      legacySculptTool: 'dig',
      targetClimateCode: 'Cfa',
      primaryHex: '#0ea5e9',
      haloHex: '#7dd3fc',
      isSingleTap: false,
      blockedInVillageCore: true,
      hintTouchFa: 'دریاچه: بستر را حفر کن و با آب زنده و ساحل مرجانی پر کن',
      hintDesktopFa: 'دریاچه: کلیک و درگ کن تا دریاچه و رود زنده بسازی',
    }),
    hydraulic_erosion: Object.freeze({
      id: 'hydraulic_erosion',
      category: 'terrain',
      labelFa: 'فرسایش آبی',
      shortLabelFa: 'فرسایش',
      ariaLabelFa: 'ابزار فرسایش آبی طبیعی برای حفر شیار آبراهه و دره‌های فرسایشی',
      legacySculptTool: 'dig',
      targetClimateCode: 'Cwb',
      primaryHex: '#38bdf8',
      haloHex: '#bae6fd',
      isSingleTap: false,
      blockedInVillageCore: true,
      hintTouchFa: 'فرسایش آبی: روی شیب بکش تا شیار آبراهه و دره طبیعی بسازی',
      hintDesktopFa: 'فرسایش آبی: روی شیب کلیک و درگ کن تا آبراهه طبیعی بتراشی',
    }),
    spring: Object.freeze({
      id: 'spring',
      category: 'nature',
      labelFa: 'چشمه آب',
      shortLabelFa: 'چشمه',
      ariaLabelFa: 'ابزار کاشت چشمه آب زنده و آبشار',
      legacySculptTool: 'spring',
      targetClimateCode: 'Cfb',
      primaryHex: '#22d3ee',
      haloHex: '#a5f3fc',
      isSingleTap: true,
      blockedInVillageCore: false,
      hintTouchFa: 'چشمه: ضربه بزن تا آب زنده جاری شود و خاک را مرطوب کند',
      hintDesktopFa: 'چشمه: کلیک کن تا چشمه زنده و آبشار جاری شود',
    }),
    forest: Object.freeze({
      id: 'forest',
      category: 'nature',
      labelFa: 'جنگل',
      shortLabelFa: 'جنگل',
      ariaLabelFa: 'ابزار افزایش رطوبت و رویش درختان جنگل معتدل',
      legacySculptTool: 'raise',
      targetClimateCode: 'Cfb',
      primaryHex: '#10b981',
      haloHex: '#6ee7b7',
      isSingleTap: false,
      blockedInVillageCore: false,
      hintTouchFa: 'جنگل: روی زمین بکش تا درختان معتدل و علفزار برویند',
      hintDesktopFa: 'جنگل: کلیک و درگ کن تا جنگل معتدل بسازی',
    }),
    tropical: Object.freeze({
      id: 'tropical',
      category: 'nature',
      labelFa: 'استوایی و واحه',
      shortLabelFa: 'استوایی',
      ariaLabelFa: 'ابزار گذار به اقلیم استوایی بارانی و واحه',
      legacySculptTool: 'spring',
      targetClimateCode: 'Af',
      primaryHex: '#14b8a6',
      haloHex: '#5eead4',
      isSingleTap: false,
      blockedInVillageCore: false,
      hintTouchFa: 'استوایی: گرما و رطوبت را بالا ببر تا واحه و حرا شکل گیرد',
      hintDesktopFa: 'استوایی: کلیک و درگ کن تا اقلیم استوایی و واحه بسازی',
    }),
    desert: Object.freeze({
      id: 'desert',
      category: 'nature',
      labelFa: 'بیابان',
      shortLabelFa: 'بیابان',
      ariaLabelFa: 'ابزار کاهش رطوبت و شکل‌دهی تپه‌شنی و اقلیم خشک',
      legacySculptTool: 'dig',
      targetClimateCode: 'BWh',
      primaryHex: '#eab308',
      haloHex: '#fef08a',
      isSingleTap: false,
      blockedInVillageCore: false,
      hintTouchFa: 'بیابان: رطوبت را بگیر و تپه‌شنی گرم و خشک بساز',
      hintDesktopFa: 'بیابان: کلیک و درگ کن تا کویر و تپه‌شنی بسازی',
    }),
    volcano: Object.freeze({
      id: 'volcano',
      category: 'elements',
      labelFa: 'آتشفشان',
      shortLabelFa: 'آتشفشان',
      ariaLabelFa: 'ابزار ساخت مخروط آتشفشانی و تزریق ماگمای فعال',
      legacySculptTool: 'raise',
      targetClimateCode: 'X_MAGMA',
      primaryHex: '#f97316',
      haloHex: '#fdba74',
      isSingleTap: false,
      blockedInVillageCore: true,
      hintTouchFa: 'آتشفشان: مخروط و مذاب بساز؛ برخورد با آب چشمه سنگ می‌سازد',
      hintDesktopFa: 'آتشفشان: کلیک و درگ کن تا آتشفشان و جریان مذاب بسازی',
    }),
    snow: Object.freeze({
      id: 'snow',
      category: 'elements',
      labelFa: 'یخبندان',
      shortLabelFa: 'یخبندان',
      ariaLabelFa: 'ابزار کاهش شدید دما و ایجاد پوشش برف و یخچال',
      legacySculptTool: 'raise',
      targetClimateCode: 'ET',
      primaryHex: '#93c5fd',
      haloHex: '#e0f2fe',
      isSingleTap: false,
      blockedInVillageCore: false,
      hintTouchFa: 'یخبندان: دما را پایین بیاور و برف و یخچال قطبی بگستران',
      hintDesktopFa: 'یخبندان: کلیک و درگ کن تا اقلیم برفی و قطبی بسازی',
    }),
    origin_crystal: Object.freeze({
      id: 'origin_crystal',
      category: 'elements',
      labelFa: 'انرژی مبدأ',
      shortLabelFa: 'مبدأ',
      ariaLabelFa: 'ابزار تزریق چگالی انرژی مبدأ و اقلیم بلورین زیست‌تاب',
      legacySculptTool: 'spring',
      targetClimateCode: 'X_ORIGIN_CRYSTAL',
      primaryHex: '#2dd4bf',
      haloHex: '#99f6e4',
      isSingleTap: false,
      blockedInVillageCore: false,
      hintTouchFa: 'مبدأ: انرژی کیهانی تزریق کن تا درخشش زیست‌تاب زنده شود',
      hintDesktopFa: 'مبدأ: کلیک و درگ کن تا اقلیم بلورین مبدأ بسازی',
    }),
  });

/**
 * Concise, natural Persian names for all 33 climates (0..32) so the toolbar badge
 * stays lightweight without dragging the full narrative dictionary into index-*.js.
 */
export const BIOME_CLIMATE_LABEL_FA_BY_ID: readonly string[] = Object.freeze([
  'جنگل بارانی استوایی', // 0 Af
  'موسمی استوایی', // 1 Am
  'ساوانای گرم', // 2 Aw
  'بیابان گرم', // 3 BWh
  'بیابان سرد', // 4 BWk
  'استپ گرم', // 5 BSh
  'استپ سرد', // 6 BSk
  'مدیترانه‌ای گرم', // 7 Csa
  'مدیترانه‌ای معتدل', // 8 Csb
  'ساحلی خنک', // 9 Csc
  'نیمه‌گرمسیری مرطوب', // 10 Cwa
  'کوهپایه مه‌آلود', // 11 Cwb
  'مرتفع خنک', // 12 Cwc
  'معتدل مرطوب', // 13 Cfa
  'جنگل معتدل', // 14 Cfb
  'ساحلی سرد', // 15 Cfc
  'قاره‌ای تابستان‌خشک', // 16 Dsa
  'کاجستان سرد', // 17 Dsb
  'زیرقطبی خشک', // 18 Dsc
  'زیرقطبی سخت', // 19 Dsd
  'قاره‌ای موسمی', // 20 Dwa
  'شمالی مرطوب', // 21 Dwb
  'یخبندان شمالی', // 22 Dwc
  'زمستان ژرف', // 23 Dwd
  'چمنزار قاره‌ای', // 24 Dfa
  'جنگل شمالی', // 25 Dfb
  'تایگای برفی', // 26 Dfc
  'توفان سرد سیبری', // 27 Dfd
  'توندرای آلپی', // 28 ET
  'یخچال قطبی', // 29 EF
  'آتشفشان مذاب', // 30 X_MAGMA
  'یخ پوچ کیهانی', // 31 X_VOID_ICE
  'بلور انرژی مبدأ', // 32 X_ORIGIN_CRYSTAL
]);

export function isBiomeSculptToolId(value: unknown): value is BiomeSculptToolId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(BIOME_SCULPT_TOOLS, value);
}

export function sanitizeBiomeSculptToolId(
  value: unknown,
  fallback: BiomeSculptToolId = 'mountain',
): BiomeSculptToolId {
  return isBiomeSculptToolId(value) ? value : fallback;
}

export function mapBiomeToolToLegacySculptTool(tool: BiomeSculptToolId): SculptToolId {
  return BIOME_SCULPT_TOOLS[sanitizeBiomeSculptToolId(tool)].legacySculptTool;
}

export function getBiomeToolSpec(tool: BiomeSculptToolId): BiomeSculptToolSpec {
  return BIOME_SCULPT_TOOLS[sanitizeBiomeSculptToolId(tool)];
}

export function getBiomeToolsForCategory(
  category: BiomeSculptCategoryId,
): readonly BiomeSculptToolSpec[] {
  const spec =
    BIOME_SCULPT_CATEGORIES.find((c) => c.id === category) ?? BIOME_SCULPT_CATEGORIES[0];
  return spec.toolIds.map((id) => BIOME_SCULPT_TOOLS[id]);
}

export function getBiomeBrushRadiusForSize(sizeId: BiomeBrushSizeId): number {
  const found = BIOME_BRUSH_SIZES.find((s) => s.id === sizeId);
  return found ? found.radiusSim : 1.8;
}

export function resolveBiomeClimateLabelFa(climateId: KoppenClimateId): string {
  const safeId = sanitizeClimateId(climateId, KOPPEN_CLIMATE_IDS.Cfb);
  return BIOME_CLIMATE_LABEL_FA_BY_ID[safeId] ?? 'معتدل مرطوب';
}

export function resolveBiomeClimateCode(climateId: KoppenClimateId): KoppenClimateCode {
  const safeId = sanitizeClimateId(climateId, KOPPEN_CLIMATE_IDS.Cfb);
  return KOPPEN_CLIMATE_CODES[safeId] ?? 'Cfb';
}

export interface ProtectedBuildingFootprint {
  readonly simX: number;
  readonly simZ: number;
  readonly radiusSim: number;
}

export interface BiomeSafeZoneConfig {
  readonly villageCenterSimX: number;
  readonly villageCenterSimZ: number;
  readonly villageCoreRadiusSim: number;
  readonly buildings?: ReadonlyArray<ProtectedBuildingFootprint>;
}

/**
 * Compact per-cell delta snapshot stored on the Undo ring stack (max 5 steps).
 * Captures ONLY the cells modified by a single stroke or burst.
 */
export interface BiomeSculptUndoEntry {
  readonly tool: BiomeSculptToolId;
  readonly cellIndices: Int32Array;
  readonly prevHeights: Float32Array;
  readonly prevSoilTypes: Uint8Array;
  readonly prevWaterDepth: Float32Array;
  readonly prevMoisture: Float32Array;
  readonly prevSnowDepth: Float32Array;
  readonly prevFluidWaterDepth: Float32Array;
  readonly prevFluidMagmaDepth: Float32Array;
  readonly prevFluidMagmaSource: Float32Array;
  readonly prevFluidBasalt: Float32Array;
  readonly prevTempC: Float32Array;
  readonly prevOriginEnergy: Float32Array;
  readonly prevClimateId: Uint8Array;
  readonly prevCoralEligible: Uint8Array;
  readonly prevMangroveEligible: Uint8Array;
  readonly prevSprings: readonly LivingSpring[];
}

export interface BiomeSculptFieldState {
  readonly schemaVersion: typeof BIOME_SCULPT_SCHEMA_VERSION;
  readonly width: number;
  readonly height: number;
  readonly cellCount: number;
  readonly temperatureC: Float32Array;
  readonly originEnergyDensity: Float32Array;
  readonly climateId: Uint8Array;
  readonly coralReefEligible: Uint8Array;
  readonly mangroveEligible: Uint8Array;
  readonly undoStack: BiomeSculptUndoEntry[];
  readonly maxUndoSteps: number;
  /** Pre-allocated scratch structs for zero-allocation AI/grid sync. */
  readonly spatialGridOut: GridCellOut;
  readonly scratchSensory: MutableSensoryFeedbackSignal;
  /** Reusable 32×32×4 Float32Array perception grid aligned with takvinWorldAdapter. */
  readonly spatialPerceptionGrid: Float32Array;
  lastClimateId: KoppenClimateId;
  lastSafeZoneBlockedCount: number;
}

export interface BiomeSculptHazardBatchCell {
  readonly gx: number;
  readonly gy: number;
  readonly moisture: number;
  readonly isMagma: boolean;
  readonly slopeDeg: number;
}

export interface EcosystemCellSyncTarget {
  applyTerrainCellInput(
    gx: number,
    gy: number,
    moisture: number,
    isMagma: boolean,
    slopeDeg?: number,
  ): void;
  setCellClimateAndMoisture(
    gx: number,
    gy: number,
    climateId: KoppenClimateId,
    moisture: number,
    options?: {
      readonly isMagma?: boolean;
      readonly tempC?: number;
      readonly markAsBaseline?: boolean;
    },
  ): void;
  getSensorySignal?(): SensoryFeedbackSignal;
}

export interface ApplyBiomeSculptParams {
  readonly grid: LivingTerrainGrid;
  readonly flow: LivingWaterFlowState;
  readonly moisture: LivingSoilMoistureState;
  readonly snow: LivingSnowAccumulationState;
  readonly placementState: LivingSpringPlacementState;
  readonly fluidState?: FluidHazardHeightfieldState | null;
  readonly biomeField: BiomeSculptFieldState;
  readonly tool: BiomeSculptToolId;
  readonly brushSize: BiomeBrushSizeId;
  readonly simX: number;
  readonly simZ: number;
  readonly strength?: number;
  readonly deltaSec?: number;
  readonly baselineHeight?: number;
  readonly safeZone?: BiomeSafeZoneConfig | null;
  readonly physics?: PlanetaryPhysicsProfile;
  readonly recordUndo?: boolean;
  readonly isLowQuality?: boolean;
  readonly prefersReducedMotion?: boolean;
  readonly seed?: number;
}

export interface ApplyBiomeSculptResult {
  readonly modified: boolean;
  readonly springPlanted: boolean;
  readonly blockedBySafeZone: boolean;
  readonly feedbackFa: string | null;
  readonly affectedCells: number;
  readonly climateId: KoppenClimateId;
  readonly climateCode: KoppenClimateCode;
  readonly climateLabelFa: string;
  readonly undoCount: number;
  readonly coralEligibleCount: number;
  readonly mangroveEligibleCount: number;
  readonly magmaInjected: boolean;
  readonly originEnergyInjected: boolean;
  readonly centerGx: number;
  readonly centerGz: number;
}

export interface BiomeUndoResult {
  readonly undone: boolean;
  readonly restoredTool: BiomeSculptToolId | null;
  readonly restoredCells: number;
  readonly remainingUndoCount: number;
}

export type MutableSensoryFeedbackSignal = {
  -readonly [K in keyof SensoryFeedbackSignal]: SensoryFeedbackSignal[K];
};

export interface SyncBiomeStrokeToTakvinAiParams {
  readonly worldX: number;
  readonly worldY: number;
  readonly worldZ: number;
  readonly planetRadius: number;
  readonly tool: BiomeSculptToolId;
  readonly moisture01: number;
  readonly tempC: number;
  readonly elevationNorm01: number;
  readonly slopeDeg: number;
  readonly originEnergyDensity: number;
  readonly isMagma: boolean;
  readonly maxWalkableSlopeDeg?: number;
  readonly spatialTarget: SpatialGridTarget;
  readonly ecosystemTarget?: EcosystemCellSyncTarget | null;
  readonly physics?: PlanetaryPhysicsProfile;
  readonly outCell: GridCellOut;
  readonly outSensory: MutableSensoryFeedbackSignal;
}

export interface SyncBiomeStrokeToTakvinAiResult {
  readonly gx: number;
  readonly gy: number;
  readonly climateId: KoppenClimateId;
  readonly climateCode: KoppenClimateCode;
  readonly climateLabelFa: string;
  readonly hazardScore: number;
  readonly sensorySignal: SensoryFeedbackSignal;
}

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function clamp01(value: unknown): number {
  return clampFinite(value, 0, 1, 0);
}

function makeDefaultSensorySignal(): MutableSensoryFeedbackSignal {
  return {
    tensionLevel: 0.1,
    biomeShiftRatio: 0,
    nesyanPresence: 0,
    dominantClimateId: KOPPEN_CLIMATE_IDS.Cfb,
    fogDensity: 0.18,
    precipType: 'rain',
    precipIntensity: 0.2,
    atmosphereTintHex: '#9bc7db',
    atmosphereTintBlendWeight: 0.15,
    audioAmbienceKey: 'ambience_oceanic_meadow',
  };
}

/**
 * Allocates the compact per-cell biome sculpting state aligned with a `LivingTerrainGrid`.
 */
export function createBiomeSculptFieldState(
  grid: LivingTerrainGrid,
  options?: {
    readonly baseTempC?: number;
    readonly baseClimateId?: KoppenClimateId;
    readonly maxUndoSteps?: number;
  },
): BiomeSculptFieldState {
  const width = Math.max(1, Math.floor(clampFinite(grid?.width, 1, 64, 24)));
  const height = Math.max(1, Math.floor(clampFinite(grid?.height, 1, 64, 24)));
  const cellCount = width * height;
  const baseTemp = clampFinite(options?.baseTempC, -60, 120, 18);
  const baseClimate = sanitizeClimateId(options?.baseClimateId, KOPPEN_CLIMATE_IDS.Cfb);
  const maxUndo = Math.floor(clampFinite(options?.maxUndoSteps, 1, 10, MAX_BIOME_UNDO_STEPS));

  const temperatureC = new Float32Array(cellCount);
  temperatureC.fill(baseTemp);

  const climateId = new Uint8Array(cellCount);
  climateId.fill(baseClimate);

  return {
    schemaVersion: BIOME_SCULPT_SCHEMA_VERSION,
    width,
    height,
    cellCount,
    temperatureC,
    originEnergyDensity: new Float32Array(cellCount),
    climateId,
    coralReefEligible: new Uint8Array(cellCount),
    mangroveEligible: new Uint8Array(cellCount),
    undoStack: [],
    maxUndoSteps: maxUndo,
    spatialGridOut: createGridCellOut(),
    scratchSensory: makeDefaultSensorySignal(),
    spatialPerceptionGrid: new Float32Array(SPATIAL_BUFFER_LEN),
    lastClimateId: baseClimate,
    lastSafeZoneBlockedCount: 0,
  };
}

export function clearBiomeSculptUndoStack(state: BiomeSculptFieldState | null | undefined): void {
  if (!state) return;
  state.undoStack.length = 0;
}

export function disposeBiomeSculptFieldState(state: BiomeSculptFieldState | null | undefined): void {
  if (!state) return;
  state.undoStack.length = 0;
  state.originEnergyDensity.fill(0);
  state.coralReefEligible.fill(0);
  state.mangroveEligible.fill(0);
  state.spatialPerceptionGrid.fill(0);
  state.lastSafeZoneBlockedCount = 0;
}

/**
 * Checks whether a simulation point (simX, simZ) lies inside the village safe zone
 * or any player-constructed building footprint.
 */
export function isPointInsideVillageSafeZone(
  simX: number,
  simZ: number,
  safeZone?: BiomeSafeZoneConfig | null,
): boolean {
  if (!safeZone || !Number.isFinite(simX) || !Number.isFinite(simZ)) return false;

  const coreR = clampFinite(safeZone.villageCoreRadiusSim, 0, 20, 0);
  if (coreR > 0) {
    const cx = clampFinite(safeZone.villageCenterSimX, -1000, 1000, 0);
    const cz = clampFinite(safeZone.villageCenterSimZ, -1000, 1000, 0);
    if (Math.hypot(simX - cx, simZ - cz) <= coreR) {
      return true;
    }
  }

  if (safeZone.buildings && safeZone.buildings.length > 0) {
    for (let i = 0; i < safeZone.buildings.length; i += 1) {
      const b = safeZone.buildings[i];
      if (!b || !Number.isFinite(b.simX) || !Number.isFinite(b.simZ)) continue;
      const br = clampFinite(b.radiusSim, 0, 12, 0);
      if (br > 0 && Math.hypot(simX - b.simX, simZ - b.simZ) <= br) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Classifies a single cell into one of the 33 TakvinGenesisAI climates (0..32).
 */
export function classifyBiomeSculptCellClimate(
  tempC: number,
  moisture01: number,
  elevationNorm01: number,
  isMagma: boolean,
  originEnergyDensity: number,
  physics: PlanetaryPhysicsProfile = IRAN_SHAHR_PHYSICS_PROFILE,
): KoppenClimateId {
  const safeTemp = clampFinite(tempC, -80, 160, 18);
  const safeMoisture = clamp01(moisture01);
  const safeElev = clamp01(elevationNorm01);
  const safeOrigin = clampFinite(originEnergyDensity, 0, 4, 0);

  if (isMagma || safeTemp >= 62) {
    return KOPPEN_CLIMATE_IDS.X_MAGMA;
  }
  if (safeOrigin >= 1.95) {
    return KOPPEN_CLIMATE_IDS.X_ORIGIN_CRYSTAL;
  }
  if (safeTemp <= -42) {
    return KOPPEN_CLIMATE_IDS.X_VOID_ICE;
  }
  if (safeTemp <= -16) {
    return KOPPEN_CLIMATE_IDS.EF;
  }
  if (safeTemp <= 0) {
    return KOPPEN_CLIMATE_IDS.ET;
  }

  const effectivePhysics: PlanetaryPhysicsProfile =
    safeOrigin > 0
      ? { ...physics, originEnergyDensity: Math.max(physics.originEnergyDensity, safeOrigin) }
      : physics;

  // Tropical high heat & moisture yields clean Af/Am/Aw
  const seasonalityC = safeTemp >= 25 ? 2.5 : safeMoisture <= 0.14 ? 5 : 8;
  const drySummerRatio = safeMoisture >= 0.7 ? 0.5 : 0.45;
  return classifyKoppenClimate(
    safeTemp,
    seasonalityC,
    safeMoisture,
    drySummerRatio,
    safeElev,
    effectivePhysics,
    0.5,
  );
}

/**
 * Captures a compact delta snapshot of the cells inside a brush circle before mutation.
 */
function captureUndoEntryForIndices(
  tool: BiomeSculptToolId,
  cellIndices: number[],
  grid: LivingTerrainGrid,
  flow: LivingWaterFlowState,
  moisture: LivingSoilMoistureState,
  snow: LivingSnowAccumulationState,
  placementState: LivingSpringPlacementState,
  fluidState: FluidHazardHeightfieldState | null | undefined,
  biomeField: BiomeSculptFieldState,
  erosionScratch?: HydraulicErosionScratch | null,
): BiomeSculptUndoEntry {
  const n = cellIndices.length;
  const idxArr = new Int32Array(n);
  const prevHeights = new Float32Array(n);
  const prevSoilTypes = new Uint8Array(n);
  const prevWaterDepth = new Float32Array(n);
  const prevMoisture = new Float32Array(n);
  const prevSnowDepth = new Float32Array(n);
  const prevFluidWaterDepth = new Float32Array(n);
  const prevFluidMagmaDepth = new Float32Array(n);
  const prevFluidMagmaSource = new Float32Array(n);
  const prevFluidBasalt = new Float32Array(n);
  const prevTempC = new Float32Array(n);
  const prevOriginEnergy = new Float32Array(n);
  const prevClimateId = new Uint8Array(n);
  const prevCoralEligible = new Uint8Array(n);
  const prevMangroveEligible = new Uint8Array(n);
  const erosionStamp = erosionScratch ? erosionScratch.stamp : -1;

  for (let i = 0; i < n; i += 1) {
    const idx = cellIndices[i];
    const fromErosion =
      erosionScratch != null &&
      idx < erosionScratch.capacity &&
      erosionScratch.touchedStamp[idx] === erosionStamp;
    idxArr[i] = idx;
    prevHeights[i] = fromErosion
      ? erosionScratch.prevHeights[idx]
      : idx < grid.heights.length
        ? grid.heights[idx]
        : 0;
    prevSoilTypes[i] = idx < grid.soilTypes.length ? grid.soilTypes[idx] : 0;
    prevWaterDepth[i] = idx < flow.waterDepth.length ? flow.waterDepth[idx] : 0;
    prevMoisture[i] = fromErosion
      ? erosionScratch.prevMoisture[idx]
      : idx < moisture.moisture.length
        ? moisture.moisture[idx]
        : 0;
    prevSnowDepth[i] = idx < snow.snowDepth.length ? snow.snowDepth[idx] : 0;
    if (fluidState && idx < fluidState.cellCount) {
      prevFluidWaterDepth[i] = fluidState.waterDepth[idx];
      prevFluidMagmaDepth[i] = fluidState.magmaDepth[idx];
      prevFluidMagmaSource[i] = fluidState.magmaSourceRate[idx];
      prevFluidBasalt[i] = fluidState.basaltHeight[idx];
    }
    prevTempC[i] = idx < biomeField.temperatureC.length ? biomeField.temperatureC[idx] : 18;
    prevOriginEnergy[i] =
      idx < biomeField.originEnergyDensity.length ? biomeField.originEnergyDensity[idx] : 0;
    prevClimateId[i] = idx < biomeField.climateId.length ? biomeField.climateId[idx] : 14;
    prevCoralEligible[i] =
      idx < biomeField.coralReefEligible.length ? biomeField.coralReefEligible[idx] : 0;
    prevMangroveEligible[i] =
      idx < biomeField.mangroveEligible.length ? biomeField.mangroveEligible[idx] : 0;
  }

  return {
    tool,
    cellIndices: idxArr,
    prevHeights,
    prevSoilTypes,
    prevWaterDepth,
    prevMoisture,
    prevSnowDepth,
    prevFluidWaterDepth,
    prevFluidMagmaDepth,
    prevFluidMagmaSource,
    prevFluidBasalt,
    prevTempC,
    prevOriginEnergy,
    prevClimateId,
    prevCoralEligible,
    prevMangroveEligible,
    prevSprings: placementState.springs.map((sp) => ({ ...sp })),
  };
}

function pushUndoEntry(biomeField: BiomeSculptFieldState, entry: BiomeSculptUndoEntry): void {
  biomeField.undoStack.push(entry);
  while (biomeField.undoStack.length > biomeField.maxUndoSteps) {
    biomeField.undoStack.shift();
  }
}

/**
 * Restores the last sculpted stroke/burst delta (up to 5 steps back).
 */
export function undoLastBiomeSculpt(params: {
  readonly grid: LivingTerrainGrid;
  readonly flow: LivingWaterFlowState;
  readonly moisture: LivingSoilMoistureState;
  readonly snow: LivingSnowAccumulationState;
  readonly placementState: LivingSpringPlacementState;
  readonly fluidState?: FluidHazardHeightfieldState | null;
  readonly biomeField: BiomeSculptFieldState;
}): BiomeUndoResult {
  const { grid, flow, moisture, snow, placementState, fluidState, biomeField } = params;
  const entry = biomeField.undoStack.pop();
  if (!entry) {
    return {
      undone: false,
      restoredTool: null,
      restoredCells: 0,
      remainingUndoCount: 0,
    };
  }

  const n = entry.cellIndices.length;
  for (let i = 0; i < n; i += 1) {
    const idx = entry.cellIndices[i];
    if (idx < 0 || idx >= grid.heights.length) continue;

    grid.heights[idx] = entry.prevHeights[i];
    if (idx < grid.soilTypes.length) grid.soilTypes[idx] = entry.prevSoilTypes[i];
    if (idx < flow.waterDepth.length) flow.waterDepth[idx] = entry.prevWaterDepth[i];
    if (idx < moisture.moisture.length) moisture.moisture[idx] = entry.prevMoisture[i];
    if (idx < snow.snowDepth.length) snow.snowDepth[idx] = entry.prevSnowDepth[i];
    if (fluidState && idx < fluidState.cellCount) {
      fluidState.terrainHeight[idx] = entry.prevHeights[i];
      fluidState.waterDepth[idx] = entry.prevFluidWaterDepth[i];
      fluidState.magmaDepth[idx] = entry.prevFluidMagmaDepth[i];
      fluidState.magmaSourceRate[idx] = entry.prevFluidMagmaSource[i];
      fluidState.basaltHeight[idx] = entry.prevFluidBasalt[i];
    }
    if (idx < biomeField.temperatureC.length) {
      biomeField.temperatureC[idx] = entry.prevTempC[i];
    }
    if (idx < biomeField.originEnergyDensity.length) {
      biomeField.originEnergyDensity[idx] = entry.prevOriginEnergy[i];
    }
    if (idx < biomeField.climateId.length) {
      biomeField.climateId[idx] = entry.prevClimateId[i];
    }
    if (idx < biomeField.coralReefEligible.length) {
      biomeField.coralReefEligible[idx] = entry.prevCoralEligible[i];
    }
    if (idx < biomeField.mangroveEligible.length) {
      biomeField.mangroveEligible[idx] = entry.prevMangroveEligible[i];
    }
  }

  if (fluidState) {
    let hasMagma = false;
    let hasBasalt = false;
    for (let i = 0; i < fluidState.cellCount; i += 1) {
      if (fluidState.magmaDepth[i] > DEFAULT_FLUID_HAZARD_CONFIG.magmaMinThreshold || fluidState.magmaSourceRate[i] > 0) {
        hasMagma = true;
      }
      if (fluidState.basaltHeight[i] > 1e-4) {
        hasBasalt = true;
      }
      if (hasMagma && hasBasalt) break;
    }
    fluidState.hasActiveMagma = hasMagma;
    fluidState.hasActiveBasalt = hasBasalt;
  }

  // Restore springs list and source masks
  placementState.springs.length = 0;
  flow.sourceMask.fill(0);
  flow.sourceRate.fill(0);
  for (let i = 0; i < entry.prevSprings.length; i += 1) {
    const sp = entry.prevSprings[i];
    placementState.springs.push({ ...sp });
    const spIdx = sp.z * flow.width + sp.x;
    if (spIdx >= 0 && spIdx < flow.sourceMask.length) {
      flow.sourceMask[spIdx] = 1;
      flow.sourceRate[spIdx] = sp.waterRate;
    }
  }

  recomputeTerrainSlopesAndSoil(grid);
  // Restore exact pre-stroke soilTypes after recomputing slopes so authored rock/sand/snow/grass are preserved
  for (let i = 0; i < n; i += 1) {
    const idx = entry.cellIndices[i];
    if (idx >= 0 && idx < grid.soilTypes.length) {
      grid.soilTypes[idx] = entry.prevSoilTypes[i];
    }
  }
  if (n > 0) {
    const firstIdx = entry.cellIndices[0];
    if (firstIdx >= 0 && firstIdx < biomeField.climateId.length) {
      biomeField.lastClimateId = biomeField.climateId[firstIdx];
    }
  }

  return {
    undone: true,
    restoredTool: entry.tool,
    restoredCells: n,
    remainingUndoCount: biomeField.undoStack.length,
  };
}

/**
 * Deterministic hash-based micro-dune helper (zero allocations).
 */
function duneRipple(gx: number, gz: number): number {
  const s = Math.sin(gx * 0.85 + gz * 0.55) * 0.5 + 0.5;
  return 0.08 + s * 0.14;
}

/**
 * Applies any of the 11 "آفرینش اقلیم از صفر" tools deterministically to the live world
 * engines, honoring brush size, undo stack, and village safe-zone protection.
 */
export function applyBiomeSculptTool(params: ApplyBiomeSculptParams): ApplyBiomeSculptResult {
  const {
    grid,
    flow,
    moisture,
    snow,
    placementState,
    fluidState = null,
    biomeField,
    safeZone = null,
    physics = IRAN_SHAHR_PHYSICS_PROFILE,
  } = params;

  const tool = sanitizeBiomeSculptToolId(params.tool, 'mountain');
  const spec = BIOME_SCULPT_TOOLS[tool];
  const radiusSim = clampFinite(getBiomeBrushRadiusForSize(params.brushSize), 0.9, 5.0, 1.8);
  const strength = clampFinite(params.strength, 0.25, 3.2, 1.8);
  const dtSec = clampFinite(params.deltaSec, 0.016, 0.25, 0.14);
  const baselineHeight = clampFinite(params.baselineHeight, -12, 24, 2.0);
  const safeSimX = clampFinite(params.simX, -500, 500, 0);
  const safeSimZ = clampFinite(params.simZ, -500, 500, 0);

  const cellSize = grid.cellSize > 0 && Number.isFinite(grid.cellSize) ? grid.cellSize : 1;
  const halfSpanX = (grid.width - 1) * cellSize * 0.5;
  const halfSpanZ = (grid.height - 1) * cellSize * 0.5;
  const centerGx = Math.max(
    0,
    Math.min(grid.width - 1, Math.round((safeSimX + halfSpanX) / cellSize)),
  );
  const centerGz = Math.max(
    0,
    Math.min(grid.height - 1, Math.round((safeSimZ + halfSpanZ) / cellSize)),
  );
  const centerIdx = centerGz * grid.width + centerGx;

  // Village Safe-Zone Anti-Soft-Lock Guard
  if (spec.blockedInVillageCore && isPointInsideVillageSafeZone(safeSimX, safeSimZ, safeZone)) {
    biomeField.lastSafeZoneBlockedCount += 1;
    const currentClimate = biomeField.climateId[centerIdx] ?? KOPPEN_CLIMATE_IDS.Cfb;
    return {
      modified: false,
      springPlanted: false,
      blockedBySafeZone: true,
      feedbackFa: VILLAGE_SAFE_ZONE_FEEDBACK_FA,
      affectedCells: 0,
      climateId: currentClimate,
      climateCode: resolveBiomeClimateCode(currentClimate),
      climateLabelFa: resolveBiomeClimateLabelFa(currentClimate),
      undoCount: biomeField.undoStack.length,
      coralEligibleCount: 0,
      mangroveEligibleCount: 0,
      magmaInjected: false,
      originEnergyInjected: false,
      centerGx,
      centerGz,
    };
  }

  // Gather impacted cell indices inside brush circle (excluding safe-zone cells for dangerous tools)
  const radiusSq = radiusSim * radiusSim;
  const minGx = Math.max(0, Math.floor((safeSimX - radiusSim + halfSpanX) / cellSize));
  const maxGx = Math.min(grid.width - 1, Math.ceil((safeSimX + radiusSim + halfSpanX) / cellSize));
  const minGz = Math.max(0, Math.floor((safeSimZ - radiusSim + halfSpanZ) / cellSize));
  const maxGz = Math.min(grid.height - 1, Math.ceil((safeSimZ + radiusSim + halfSpanZ) / cellSize));

  const affectedIndices: number[] = [];
  for (let gz = minGz; gz <= maxGz; gz += 1) {
    const wz = gz * cellSize - halfSpanZ;
    for (let gx = minGx; gx <= maxGx; gx += 1) {
      const wx = gx * cellSize - halfSpanX;
      const dx = wx - safeSimX;
      const dz = wz - safeSimZ;
      if (dx * dx + dz * dz <= radiusSq) {
        if (spec.blockedInVillageCore && isPointInsideVillageSafeZone(wx, wz, safeZone)) {
          continue;
        }
        affectedIndices.push(gz * grid.width + gx);
      }
    }
  }
  if (affectedIndices.length === 0) {
    affectedIndices.push(centerIdx);
  }

  // Push compact undo snapshot BEFORE mutating buffers.
  // For `hydraulic_erosion`, we run the zero-alloc droplet pass first so we capture
  // EVERY single modified cell (including downhill gullies/fans outside brush radius).
  let erosionResult: ReturnType<typeof applyHydraulicErosionBrush> | null = null;
  if (tool === 'hydraulic_erosion') {
    erosionResult = applyHydraulicErosionBrush({
      grid,
      moisture,
      simX: safeSimX,
      simZ: safeSimZ,
      radiusSim,
      brushSize: params.brushSize,
      strength,
      deltaSec: dtSec,
      isLowQuality: params.isLowQuality,
      prefersReducedMotion: params.prefersReducedMotion,
      seed: params.seed,
      isProtectedVillageCore: safeZone
        ? (wx, wz) => isPointInsideVillageSafeZone(wx, wz, safeZone)
        : undefined,
    });
    if (erosionResult.blockedBySafeZone) {
      biomeField.lastSafeZoneBlockedCount += 1;
      const currentClimate = biomeField.climateId[centerIdx] ?? KOPPEN_CLIMATE_IDS.Cfb;
      return {
        modified: false,
        springPlanted: false,
        blockedBySafeZone: true,
        feedbackFa: VILLAGE_SAFE_ZONE_FEEDBACK_FA,
        affectedCells: 0,
        climateId: currentClimate,
        climateCode: resolveBiomeClimateCode(currentClimate),
        climateLabelFa: resolveBiomeClimateLabelFa(currentClimate),
        undoCount: biomeField.undoStack.length,
        coralEligibleCount: 0,
        mangroveEligibleCount: 0,
        magmaInjected: false,
        originEnergyInjected: false,
        centerGx,
        centerGz,
      };
    }

    // Include every downhill droplet-touched cell in affectedIndices for fluid/climate sync & undo
    const seen = new Set<number>(affectedIndices);
    const tCount = erosionResult.touchedCellCount;
    const tIdxArr = erosionResult.scratch.touchedIndices;
    for (let i = 0; i < tCount; i += 1) {
      const idx = tIdxArr[i];
      if (!seen.has(idx)) {
        seen.add(idx);
        affectedIndices.push(idx);
      }
    }

    if (params.recordUndo !== false && erosionResult.modified) {
      pushUndoEntry(
        biomeField,
        captureUndoEntryForIndices(
          tool,
          affectedIndices,
          grid,
          flow,
          moisture,
          snow,
          placementState,
          fluidState,
          biomeField,
          erosionResult.scratch,
        ),
      );
    }
  } else if (params.recordUndo !== false) {
    // Flow/moisture stepping tools diffuse 2-3 cells outward, so include a padded halo to undo cleanly.
    const diffusesOutward =
      tool === 'spring' || tool === 'lake_river' || tool === 'forest' || tool === 'tropical';
    let undoIndices: number[] = affectedIndices;
    if (diffusesOutward) {
      const undoRadius = radiusSim + cellSize * 4;
      const undoRadiusSq = undoRadius * undoRadius;
      const uMinGx = Math.max(0, Math.floor((safeSimX - undoRadius + halfSpanX) / cellSize));
      const uMaxGx = Math.min(grid.width - 1, Math.ceil((safeSimX + undoRadius + halfSpanX) / cellSize));
      const uMinGz = Math.max(0, Math.floor((safeSimZ - undoRadius + halfSpanZ) / cellSize));
      const uMaxGz = Math.min(grid.height - 1, Math.ceil((safeSimZ + undoRadius + halfSpanZ) / cellSize));
      undoIndices = [];
      for (let gz = uMinGz; gz <= uMaxGz; gz += 1) {
        const wz = gz * cellSize - halfSpanZ;
        for (let gx = uMinGx; gx <= uMaxGx; gx += 1) {
          const wx = gx * cellSize - halfSpanX;
          const dx = wx - safeSimX;
          const dz = wz - safeSimZ;
          if (dx * dx + dz * dz <= undoRadiusSq) {
            undoIndices.push(gz * grid.width + gx);
          }
        }
      }
    }
    pushUndoEntry(
      biomeField,
      captureUndoEntryForIndices(
        tool,
        undoIndices,
        grid,
        flow,
        moisture,
        snow,
        placementState,
        fluidState,
        biomeField,
      ),
    );
  }

  let modified = false;
  let springPlanted = false;
  let coralEligibleCount = 0;
  let mangroveEligibleCount = 0;
  let magmaInjected = false;
  let originEnergyInjected = false;
  const heightSpan = Math.max(1, grid.maxHeight - grid.minHeight);

  if (tool === 'mountain') {
    const res = applyRaiseMountainBrush({
      grid,
      worldX: safeSimX,
      worldZ: safeSimZ,
      radiusWorld: radiusSim,
      strength: strength * 2.6,
      deltaSec: dtSec,
    });
    modified = res.affectedCellCount > 0;
    for (let i = 0; i < affectedIndices.length; i += 1) {
      const idx = affectedIndices[i];
      const h = grid.heights[idx];
      const elevDelta = h - baselineHeight;
      if (elevDelta > 3.6) {
        grid.soilTypes[idx] = TERRAIN_SOIL_TYPE.SNOW;
        if (idx < snow.snowDepth.length) {
          snow.snowDepth[idx] = Math.min(1, Math.max(snow.snowDepth[idx], (elevDelta - 3.2) * 0.28));
        }
        biomeField.temperatureC[idx] = Math.min(biomeField.temperatureC[idx], -4);
      } else if (elevDelta > 1.2) {
        grid.soilTypes[idx] = TERRAIN_SOIL_TYPE.ROCK;
        biomeField.temperatureC[idx] = Math.min(biomeField.temperatureC[idx], 8);
      }
      if (fluidState && idx < fluidState.cellCount) {
        fluidState.terrainHeight[idx] = h;
      }
    }
  } else if (tool === 'canyon') {
    const res = applyDigChannelBrush({
      grid,
      worldX: safeSimX,
      worldZ: safeSimZ,
      radiusWorld: radiusSim,
      strength: strength * 2.4,
      deltaSec: dtSec,
    });
    modified = res.affectedCellCount > 0;
    // Dry canyon: NEVER injects water
    for (let i = 0; i < affectedIndices.length; i += 1) {
      const idx = affectedIndices[i];
      grid.soilTypes[idx] = TERRAIN_SOIL_TYPE.ROCK;
      if (fluidState && idx < fluidState.cellCount) {
        fluidState.terrainHeight[idx] = grid.heights[idx];
      }
    }
  } else if (tool === 'flatten_plain') {
    const blend = Math.min(0.85, 0.35 + strength * 0.16);
    for (let i = 0; i < affectedIndices.length; i += 1) {
      const idx = affectedIndices[i];
      const prevH = grid.heights[idx];
      grid.heights[idx] = prevH + (baselineHeight - prevH) * blend;
      grid.soilTypes[idx] = TERRAIN_SOIL_TYPE.GRASS;
      if (idx < moisture.moisture.length) {
        moisture.moisture[idx] = Math.max(0.45, moisture.moisture[idx]);
      }
      biomeField.temperatureC[idx] = 17;
      biomeField.originEnergyDensity[idx] = Math.max(0, biomeField.originEnergyDensity[idx] - 0.35);
      if (idx < snow.snowDepth.length) {
        snow.snowDepth[idx] = Math.max(0, snow.snowDepth[idx] - 0.45);
      }
      if (fluidState && idx < fluidState.cellCount) {
        fluidState.terrainHeight[idx] = grid.heights[idx];
        fluidState.magmaSourceRate[idx] = 0;
      }
    }
    modified = affectedIndices.length > 0;
  } else if (tool === 'lake_river') {
    const targetBedY = Math.max(grid.minHeight + 0.1, baselineHeight - 1.35);
    for (let i = 0; i < affectedIndices.length; i += 1) {
      const idx = affectedIndices[i];
      const gz = Math.floor(idx / grid.width);
      const gx = idx - gz * grid.width;
      const wx = gx * cellSize - halfSpanX;
      const wz = gz * cellSize - halfSpanZ;
      const distNorm = Math.min(1, Math.hypot(wx - safeSimX, wz - safeSimZ) / Math.max(0.1, radiusSim));
      const carveFactor = 1 - distNorm * distNorm;
      const desiredY = baselineHeight + (targetBedY - baselineHeight) * Math.max(0.25, carveFactor);
      grid.heights[idx] = Math.min(grid.heights[idx], desiredY);
      const waterDepth = Math.max(0.18, 0.35 + carveFactor * 0.9);
      setLivingWaterDepth(flow, gx, gz, waterDepth);
      setLivingSoilMoisture(moisture, gx, gz, 0.85);
      grid.soilTypes[idx] = distNorm > 0.62 ? TERRAIN_SOIL_TYPE.SAND : TERRAIN_SOIL_TYPE.DRY_SOIL;

      if (fluidState && idx < fluidState.cellCount) {
        fluidState.terrainHeight[idx] = grid.heights[idx];
        injectFluidSourceInPlace(fluidState, 'water', gx, gz, waterDepth * 0.55);
      }
      // Shallow shoreline enables Coral / Mangrove eligibility
      if (distNorm >= 0.45 || waterDepth <= 0.65) {
        biomeField.coralReefEligible[idx] = 1;
        biomeField.mangroveEligible[idx] = 1;
        coralEligibleCount += 1;
        mangroveEligibleCount += 1;
      }
      if (idx < snow.snowDepth.length) {
        snow.snowDepth[idx] = Math.max(0, snow.snowDepth[idx] - 0.5);
      }
      biomeField.temperatureC[idx] = Math.max(biomeField.temperatureC[idx], 16);
    }
    stepLivingWaterFlow(grid, flow, 0.08);
    stepLivingSoilMoisture(grid, flow, moisture, 0.08);
    modified = affectedIndices.length > 0;
  } else if (tool === 'hydraulic_erosion') {
    modified = Boolean(erosionResult && erosionResult.modified);
    if (fluidState && modified) {
      for (let i = 0; i < affectedIndices.length; i += 1) {
        const idx = affectedIndices[i];
        if (idx < fluidState.cellCount) {
          fluidState.terrainHeight[idx] = grid.heights[idx];
        }
      }
    }
  } else if (tool === 'spring') {
    applyRaiseMountainBrush({
      grid,
      worldX: safeSimX,
      worldZ: safeSimZ,
      radiusWorld: Math.max(1.5, radiusSim * 0.85),
      strength: 2.1,
      deltaSec: 0.14,
    });
    const res = plantLivingSpring(grid, flow, placementState, safeSimX, safeSimZ, {
      waterRate: 0.52,
      minimumElevation: baselineHeight + 0.05,
      minimumRise: 0.02,
    });
    springPlanted = res.ok;
    modified = res.ok;
    if (res.ok && res.spring) {
      if (fluidState) {
        fluidState.terrainHeight[centerIdx] = grid.heights[centerIdx];
        injectFluidSourceInPlace(fluidState, 'water', res.spring.x, res.spring.z, 1.35);
      }
      for (let step = 0; step < 3; step += 1) {
        stepLivingWaterFlow(grid, flow, 0.075);
        stepLivingSoilMoisture(grid, flow, moisture, 0.075);
      }
      for (let i = 0; i < affectedIndices.length; i += 1) {
        const idx = affectedIndices[i];
        const gz = Math.floor(idx / grid.width);
        const gx = idx - gz * grid.width;
        setLivingSoilMoisture(moisture, gx, gz, Math.max(moisture.moisture[idx], 0.72));
        if (fluidState && idx < fluidState.cellCount) {
          fluidState.terrainHeight[idx] = grid.heights[idx];
          injectFluidSourceInPlace(fluidState, 'water', gx, gz, 0.45);
        }
      }
    }
  } else if (tool === 'forest') {
    for (let i = 0; i < affectedIndices.length; i += 1) {
      const idx = affectedIndices[i];
      const gz = Math.floor(idx / grid.width);
      const gx = idx - gz * grid.width;
      setLivingSoilMoisture(moisture, gx, gz, Math.max(moisture.moisture[idx], 0.76));
      if (idx < moisture.sproutProgress.length) {
        moisture.sproutProgress[idx] = Math.min(1, Math.max(moisture.sproutProgress[idx], 0.72));
      }
      grid.soilTypes[idx] = TERRAIN_SOIL_TYPE.GRASS;
      biomeField.temperatureC[idx] = 15;
      biomeField.originEnergyDensity[idx] = Math.max(0, biomeField.originEnergyDensity[idx] - 0.25);
      if (idx < snow.snowDepth.length) {
        snow.snowDepth[idx] = Math.max(0, snow.snowDepth[idx] - 0.35);
      }
      if (fluidState && idx < fluidState.cellCount) {
        fluidState.magmaSourceRate[idx] = 0;
      }
    }
    stepLivingSoilMoisture(grid, flow, moisture, 0.1);
    modified = affectedIndices.length > 0;
  } else if (tool === 'tropical') {
    for (let i = 0; i < affectedIndices.length; i += 1) {
      const idx = affectedIndices[i];
      const gz = Math.floor(idx / grid.width);
      const gx = idx - gz * grid.width;
      setLivingSoilMoisture(moisture, gx, gz, 0.92);
      if (idx < moisture.sproutProgress.length) {
        moisture.sproutProgress[idx] = 1.0;
      }
      grid.soilTypes[idx] = TERRAIN_SOIL_TYPE.GRASS;
      biomeField.temperatureC[idx] = 28;
      biomeField.mangroveEligible[idx] = 1;
      mangroveEligibleCount += 1;
      if (idx < snow.snowDepth.length) {
        snow.snowDepth[idx] = 0;
      }
      if (fluidState && idx < fluidState.cellCount) {
        fluidState.magmaSourceRate[idx] = 0;
      }
    }
    stepLivingSoilMoisture(grid, flow, moisture, 0.1);
    modified = affectedIndices.length > 0;
  } else if (tool === 'desert') {
    for (let i = 0; i < affectedIndices.length; i += 1) {
      const idx = affectedIndices[i];
      const gz = Math.floor(idx / grid.width);
      const gx = idx - gz * grid.width;
      // Drain moisture & surface water and build soft sand dunes
      setLivingSoilMoisture(moisture, gx, gz, 0.04);
      if (idx < moisture.sproutProgress.length) {
        moisture.sproutProgress[idx] = 0;
      }
      setLivingWaterDepth(flow, gx, gz, 0);
      grid.heights[idx] = Math.min(grid.maxHeight, grid.heights[idx] + duneRipple(gx, gz) * 0.5);
      grid.soilTypes[idx] = TERRAIN_SOIL_TYPE.SAND;
      biomeField.temperatureC[idx] = 34;
      biomeField.coralReefEligible[idx] = 0;
      biomeField.mangroveEligible[idx] = 0;
      if (idx < snow.snowDepth.length) {
        snow.snowDepth[idx] = 0;
      }
      if (fluidState && idx < fluidState.cellCount) {
        fluidState.terrainHeight[idx] = grid.heights[idx];
        fluidState.waterDepth[idx] = 0;
        fluidState.magmaSourceRate[idx] = 0;
      }
    }
    modified = affectedIndices.length > 0;
  } else if (tool === 'volcano') {
    const res = applyRaiseMountainBrush({
      grid,
      worldX: safeSimX,
      worldZ: safeSimZ,
      radiusWorld: Math.max(1.2, radiusSim * 0.95),
      strength: strength * 2.8,
      deltaSec: dtSec,
    });
    modified = res.affectedCellCount > 0 || affectedIndices.length > 0;
    for (let i = 0; i < affectedIndices.length; i += 1) {
      const idx = affectedIndices[i];
      const gz = Math.floor(idx / grid.width);
      const gx = idx - gz * grid.width;
      grid.soilTypes[idx] = TERRAIN_SOIL_TYPE.ROCK;
      setLivingSoilMoisture(moisture, gx, gz, Math.min(moisture.moisture[idx], 0.12));
      biomeField.temperatureC[idx] = 88;
      if (idx < snow.snowDepth.length) {
        snow.snowDepth[idx] = 0;
      }
      if (fluidState && idx < fluidState.cellCount) {
        fluidState.terrainHeight[idx] = grid.heights[idx];
        const isCenter = idx === centerIdx || Math.hypot(gx - centerGx, gz - centerGz) <= 1.25;
        if (isCenter) {
          setMagmaVentSourceInPlace(fluidState, gx, gz, 0.55);
          injectFluidSourceInPlace(fluidState, 'magma', gx, gz, 1.15);
          magmaInjected = true;
        } else {
          injectFluidSourceInPlace(fluidState, 'magma', gx, gz, 0.45);
          magmaInjected = true;
        }
      }
    }
    magmaInjected = magmaInjected || affectedIndices.length > 0;
  } else if (tool === 'snow') {
    for (let i = 0; i < affectedIndices.length; i += 1) {
      const idx = affectedIndices[i];
      grid.soilTypes[idx] = TERRAIN_SOIL_TYPE.SNOW;
      biomeField.temperatureC[idx] = -14;
      if (idx < snow.snowDepth.length) {
        snow.snowDepth[idx] = Math.min(1, snow.snowDepth[idx] + 0.55);
      }
      if (fluidState && idx < fluidState.cellCount) {
        fluidState.magmaSourceRate[idx] = 0;
      }
    }
    applySnowfallBurst(grid, snow, 0.22, flow);
    modified = affectedIndices.length > 0;
  } else if (tool === 'origin_crystal') {
    originEnergyInjected = true;
    for (let i = 0; i < affectedIndices.length; i += 1) {
      const idx = affectedIndices[i];
      const gz = Math.floor(idx / grid.width);
      const gx = idx - gz * grid.width;
      biomeField.originEnergyDensity[idx] = Math.min(
        3.0,
        Math.max(2.05, biomeField.originEnergyDensity[idx] + 0.85),
      );
      setLivingSoilMoisture(moisture, gx, gz, Math.max(moisture.moisture[idx], 0.58));
      biomeField.temperatureC[idx] = 16;
      if (fluidState && idx < fluidState.cellCount) {
        fluidState.magmaSourceRate[idx] = 0;
      }
    }
    modified = affectedIndices.length > 0;
  }

  const preservedSoilTypes = new Uint8Array(affectedIndices.length);
  for (let i = 0; i < affectedIndices.length; i += 1) {
    preservedSoilTypes[i] = grid.soilTypes[affectedIndices[i]];
  }
  recomputeTerrainSlopesAndSoil(grid);
  // Preserve explicit tool-authored soil assignments (canyon rock, desert sand, snow, forest grass, volcano rock)
  if (
    tool === 'canyon' ||
    tool === 'flatten_plain' ||
    tool === 'forest' ||
    tool === 'tropical' ||
    tool === 'desert' ||
    tool === 'volcano' ||
    tool === 'snow' ||
    tool === 'mountain'
  ) {
    for (let i = 0; i < affectedIndices.length; i += 1) {
      grid.soilTypes[affectedIndices[i]] = preservedSoilTypes[i];
    }
  }

  // Reclassify every touched cell into the 33-climate table
  for (let i = 0; i < affectedIndices.length; i += 1) {
    const idx = affectedIndices[i];
    const hNorm = clamp01((grid.heights[idx] - grid.minHeight) / heightSpan);
    const hasMagma =
      tool === 'volcano' ||
      Boolean(
        fluidState &&
          idx < fluidState.cellCount &&
          (fluidState.magmaDepth[idx] > 0.04 || fluidState.magmaSourceRate[idx] > 0),
      );
    const nextClimate = classifyBiomeSculptCellClimate(
      biomeField.temperatureC[idx],
      moisture.moisture[idx],
      hNorm,
      hasMagma,
      biomeField.originEnergyDensity[idx],
      physics,
    );
    biomeField.climateId[idx] = nextClimate;
  }

  const centerClimateId = biomeField.climateId[centerIdx] ?? KOPPEN_CLIMATE_IDS.Cfb;
  biomeField.lastClimateId = centerClimateId;

  return {
    modified,
    springPlanted,
    blockedBySafeZone: false,
    feedbackFa: null,
    affectedCells: modified ? affectedIndices.length : 0,
    climateId: centerClimateId,
    climateCode: resolveBiomeClimateCode(centerClimateId),
    climateLabelFa: resolveBiomeClimateLabelFa(centerClimateId),
    undoCount: biomeField.undoStack.length,
    coralEligibleCount,
    mangroveEligibleCount,
    magmaInjected,
    originEnergyInjected,
    centerGx,
    centerGz,
  };
}

/**
 * Zero-Allocation bridge pushing a sculpted world point into the `32×32`
 * TakvinGenesisAI perception grid (`worldToSpatialGrid` + `syncTerrainHazardToGrid`),
 * optional `EcosystemMetabolismEngine`, and smoothed `SensoryFeedbackSignal`.
 */
export function syncBiomeStrokeToTakvinAiZeroAlloc(
  params: SyncBiomeStrokeToTakvinAiParams,
): SyncBiomeStrokeToTakvinAiResult {
  const cell = worldToSpatialGrid(
    params.worldX,
    params.worldY,
    params.worldZ,
    params.planetRadius,
    params.outCell,
  );
  const safeMoisture = clamp01(params.moisture01);
  const safeTemp = clampFinite(params.tempC, -80, 160, 18);
  const safeElev = clamp01(params.elevationNorm01);
  const safeSlope = clampFinite(params.slopeDeg, 0, 90, 8);
  const safeOrigin = clampFinite(params.originEnergyDensity, 0, 4, 0);
  const magmaFlag = Boolean(params.isMagma) || params.tool === 'volcano';
  const maxSlope = clampFinite(params.maxWalkableSlopeDeg, 15, 55, 36);

  const hazardScore = syncTerrainHazardToGrid(
    params.spatialTarget,
    cell.gx,
    cell.gy,
    safeMoisture,
    magmaFlag,
    safeSlope,
    maxSlope,
  );

  const climateId = classifyBiomeSculptCellClimate(
    safeTemp,
    safeMoisture,
    safeElev,
    magmaFlag,
    safeOrigin,
    params.physics ?? IRAN_SHAHR_PHYSICS_PROFILE,
  );

  if (params.ecosystemTarget) {
    params.ecosystemTarget.applyTerrainCellInput(cell.gx, cell.gy, safeMoisture, magmaFlag, safeSlope);
    params.ecosystemTarget.setCellClimateAndMoisture(cell.gx, cell.gy, climateId, safeMoisture, {
      isMagma: magmaFlag,
      tempC: safeTemp,
    });
  }

  const profile = getClimateProfile(climateId) ?? CLIMATE_PROFILES[KOPPEN_CLIMATE_IDS.Cfb];
  const outSensory = params.outSensory;
  outSensory.dominantClimateId = climateId;
  outSensory.tensionLevel = magmaFlag
    ? Math.max(outSensory.tensionLevel, 0.72)
    : params.tool === 'origin_crystal'
      ? Math.max(0.25, Math.min(0.65, outSensory.tensionLevel))
      : Math.max(0.08, outSensory.tensionLevel * 0.9 + hazardScore * 0.1);
  outSensory.fogDensity = profile.fogDensity;
  outSensory.precipType = profile.precipType;
  outSensory.precipIntensity = profile.precipIntensity;
  outSensory.atmosphereTintHex = profile.atmosphereTintHex;
  outSensory.atmosphereTintBlendWeight = Math.min(
    MAX_ATMOSPHERE_TINT_BLEND,
    profile.atmosphereTintBlendMax,
  );
  outSensory.audioAmbienceKey = profile.audioAmbienceKey;

  return {
    gx: cell.gx,
    gy: cell.gy,
    climateId,
    climateCode: resolveBiomeClimateCode(climateId),
    climateLabelFa: resolveBiomeClimateLabelFa(climateId),
    hazardScore,
    sensorySignal: outSensory,
  };
}

/**
 * Resolves a concise Persian 1-line live hint for the active biome creation tool.
 */
export function resolveBiomeSculptHintFa(
  tool: BiomeSculptToolId,
  interactionMode: 'brush' | 'camera',
  inputMode: 'desktop' | 'touch',
): string {
  const isTouch = inputMode === 'touch';
  if (interactionMode === 'camera') {
    return isTouch
      ? 'با یک انگشت دوربین را بچرخان • برای شکل‌دهی «قلم‌مو» را بزن'
      : 'با ماوس دوربین را بچرخان • برای شکل‌دهی «قلم‌مو» را بزن';
  }
  const spec = getBiomeToolSpec(tool);
  return isTouch ? spec.hintTouchFa : spec.hintDesktopFa;
}

/**
 * Optional, strictly additive `schemaVersion: 2`-safe metadata builder for biome state.
 * Never mutates or removes existing `LivingTerraformingSaveData` fields.
 */
export interface BiomeSculptSaveMetaV2 {
  readonly schemaVersion: 2;
  readonly dominantClimateId: KoppenClimateId;
  readonly dominantClimateCode: KoppenClimateCode;
  readonly originCellCount: number;
  readonly coralEligibleCount: number;
  readonly mangroveEligibleCount: number;
}

export function buildBiomeSculptSaveMetaV2(
  biomeField: BiomeSculptFieldState,
): BiomeSculptSaveMetaV2 {
  let originCellCount = 0;
  let coralEligibleCount = 0;
  let mangroveEligibleCount = 0;
  for (let i = 0; i < biomeField.cellCount; i += 1) {
    if (biomeField.originEnergyDensity[i] >= 1.95) originCellCount += 1;
    if (biomeField.coralReefEligible[i] > 0) coralEligibleCount += 1;
    if (biomeField.mangroveEligible[i] > 0) mangroveEligibleCount += 1;
  }
  const domId = sanitizeClimateId(biomeField.lastClimateId, KOPPEN_CLIMATE_IDS.Cfb);
  return {
    schemaVersion: 2,
    dominantClimateId: domId,
    dominantClimateCode: resolveBiomeClimateCode(domId),
    originCellCount,
    coralEligibleCount,
    mangroveEligibleCount,
  };
}
