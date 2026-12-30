import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { WorldHtml } from './WorldHtml';
import { toArchetypeSeedId } from '../config/seedSkins';
import { formatCityBannerTitle } from '../utils/hudLocalizationEngine';
import { getLanguageDirection, type AppLanguage } from '../utils/i18nEngine';
import {
  computeLivingCityProfile,
  type LivingCityProfile,
} from '../utils/livingCityDynamicsEngine';
import {
  buildLivingCityDynamicsGroup,
  disposeLivingCityDynamicsGroup,
  updateLivingCityDynamicsGroup,
} from '../utils/livingCityDynamics3DBuilder';
import {
  computeBuildingVisualTierProfile,
  computeScalableCityDistrictLayout,
  type BuildingVisualTierProfile,
  type ScalableCityDistrictLayout,
} from '../utils/scalableCityArchitectureEngine';
import {
  buildScalableCityDistrictsGroup,
  buildTieredBuilding3DGroup,
  computeRoadOrPlazaFacingYaw,
  DEFAULT_URBAN_LAYOUT_CONSTRAINTS,
  disposeScalableCityArchitectureGroup,
  extractWallGeometryInfo,
  URBAN_FOOTPRINT_SPECS,
  UrbanSpatialOccupancyRegistry,
  updateScalableCityArchitectureGroup,
  type OccupiedFootprint,
  type UrbanFootprintType,
  type UrbanLayoutConstraints,
} from '../utils/scalableCityArchitecture3DBuilder';
import {
  disposeClonedKitInstance,
  loadCityModelKitAsset,
  resolveCityModelBuildingKey,
  resolvePlayerArchStyle,
} from '../utils/cityModelKitLoader';
import type { GraphicsQualityMode, SeedSkin } from '../types/game';
import { applyProceduralPbrMapsToMaterial } from '../utils/proceduralPbrTextureCache';
import {
  applyGroupInstancedShadowLodInPlace,
  createInstancedCullingLayer,
  type FrustumCullingOptions,
  type InstancedCullingLayerHandle,
  type ShadowLodConfig,
} from '../utils/instancedCullingAndLodEngine';
import {
  getBuildingTierSpec,
  MAX_BUILDING_LEVEL,
  type BuildingTierSpec,
} from '../utils/buildingUpgrade5TierConfig';
import { CapitalModelSlot3D } from './CapitalModelSlot3D';
import { resolveCapitalAssetSpec } from '../utils/capitalBlenderAssetEngine';
import {
  resolveInitialThermalProfile,
  THERMAL_PROFILE_CHANGE_EVENT,
} from '../utils/planetThermalRuntimeBridge';
import {
  createWorldChunkStreamingController,
  worldPosToChunkCoord,
  type WorldChunkStreamingController,
} from '../utils/worldChunkStreamingLodEngine';
import { isThermalPresetId, type ThermalPresetId } from '../utils/thermalPerformanceEngine';
import { computeBuildingTerraceFoundation } from '../utils/worldPhysics3D';
import {
  computeSettlementRoadNetworkLayout,
  sampleRoadTileSurfaceY,
} from '../utils/settlementRoadNetworkEngine';

const _CITY_DISTRICT_CULL_OPTS: FrustumCullingOptions = {
  updateIntervalFrames: 3,
  cameraMoveEpsilon: 2.5,
  cameraRotEpsilon: 0.0006,
  frustumPadding: 28,
};
const _CITY_SHADOW_LOD_HIGH: ShadowLodConfig = {
  baseCastShadow: true,
  maxShadowDistance: 460,
  hysteresis: 40,
};
const _CITY_SHADOW_LOD_OFF: ShadowLodConfig = {
  baseCastShadow: false,
  maxShadowDistance: 0,
  hysteresis: 0,
};

export interface SettlementBuildingAnchor {
  x: number;
  y: number;
  z: number;
}

export interface PlayerSettlement3DProps {
  /** شناسه سیاره برای جلوگیری از اجرای انیمیشن ارتقا هنگام جابه‌جایی بین سیاره‌ها */
  planetId?: string;
  /** سطح فعلی بازیکن برای تعیین مرحله تکامل پایگاه */
  playerLevel: number;
  /** سطح ارتقای مسکن دهکده (اختیاری - برای هماهنگی موج رشد با ارتقای خانه‌ها) */
  houseUpgradeLevel?: number;
  /** مختصات محلی ساختمان‌های داخلی دهکده جهت انتشار هماهنگ ذرات نوری هنگام ارتقا */
  extraBuildingAnchors?: ReadonlyArray<SettlementBuildingAnchor>;
  /** نام انتخابی سیاره / تمدن بازیکن */
  civilizationName: string;
  /** پوسته و رنگ‌بندی بذر سیاره */
  seedSkin: SeedSkin;
  /** نژاد اصلی تمدن */
  race?: string;
  /** کاهش حرکت برای دسترسی‌پذیری */
  prefersReducedMotion?: boolean;
  /** شدت نور شبانه (۰ در روز تا ۱ در شب) برای روشن شدن چراغ‌ها */
  nightIntensity?: number;
  /** مختصات مرجع مرکز دید دوربین برای سیستم نمایش بر اساس فاصله */
  focusTargetRef?: React.MutableRefObject<{ x: number; z: number }>;
  /** مختصات جهانی پایگاه بازیکن روی نقشه */
  worldOrigin?: [number, number];
  /** ارتفاع مرجع سطح زمین پایگاه در مختصات جهانی */
  worldGroundY?: number;
  /** مقیاس جهانی پایگاه (پیش‌فرض ۱۰) */
  worldScale?: number;
  /** تابع ارتفاع دقیق زمین برای چسباندن کف مدل به سطح زمین */
  getTerrainHeight?: (x: number, z: number) => number;
  /** کیفیت گرافیک: بالا / متوسط (مخصوص گوشی) */
  graphicsQuality?: GraphicsQualityMode;
  /** زبان رابط کاربری */
  language?: AppLanguage;
  /** سطح فعلی خانه اصلی / تالار شهر برای نمایش ۵-مرحله‌ای */
  townHallLevel?: number;
  /** کلیک روی خانه اصلی / تالار مرکزی شهر */
  onSelectTownHall?: () => void;
  /** کلید کارگاه‌های شغلی ساخته‌شده جهت اتصال دقیق کوچه‌های فرعی */
  builtWorkplaceKeys?: ReadonlyArray<string>;
}

type SettlementTier = 1 | 2 | 3;

/**
 * مقیاس دقیق ارگ مرکزی دهکده (حدود ۰.۲۸ تا ۰.۳۵ اندازه قبلی ۱۱۵–۲۱۰)
 * در سطح ۱ جمع‌وجور است و با بالا رفتن سطح دهکده به صورت ملایم رشد می‌کند
 * بدون آنکه هرگز محوطه دهکده یا ساختمان‌های اطراف را ببلعد.
 */
export function getCitadelTargetWorldSpan(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level || 1));
  const growthSteps = Math.min(safeLevel - 1, 10);
  // سطح ۱: ۳۳ واحد جهانی (۰.۲۸۷ اندازه قبلی ۱۱۵) -> تا سقف ۴۸ واحد در سطوح بالا
  return Math.min(48, 33 + growthSteps * 1.5);
}

/** شعاع محلی تقریبی پیرامون دیوارهای ارگ مرکزی برای فاصله‌گذاری ایمن */
export function getCitadelLocalFootprintRadius(level: number, worldScale = 10): number {
  const spanLocal = getCitadelTargetWorldSpan(level) / Math.max(0.001, worldScale);
  return spanLocal * 0.56;
}

/**
 * سقف کاملاً تدریجی کلبه‌های پیرامونی بر اساس سطح واقعی خانه اصلی و تعداد بناهای ساخته‌شده توسط بازیکن
 * تا در Lv.2 و Lv.3 ناگهان ده‌ها کلبه پیش‌ساخته وسط نقشه نریزند و بناهای خود بازیکن به چشم بیایند.
 */
export function resolveGradualAmbientDistrictHouseCap(
  townHallLevel: number,
  builtPlayerStructuresCount: number,
): number {
  const safeLevel =
    typeof townHallLevel === 'number' && Number.isFinite(townHallLevel)
      ? Math.max(1, Math.floor(townHallLevel))
      : 1;
  const safeBuilt =
    typeof builtPlayerStructuresCount === 'number' && Number.isFinite(builtPlayerStructuresCount)
      ? Math.max(0, Math.floor(builtPlayerStructuresCount))
      : 0;

  if (safeLevel <= 1) return 0;
  if (safeLevel === 2) return Math.min(4, Math.max(2, 1 + Math.floor(safeBuilt * 0.5)));
  if (safeLevel === 3) return Math.min(8, Math.max(4, 2 + safeBuilt));
  if (safeLevel === 4) return Math.min(20, Math.max(10, 6 + safeBuilt * 2));
  return Math.min(120, Math.max(24, 20 + (safeLevel - 5) * 16 + safeBuilt * 2));
}

function selectEvenlyDistributedItems<T>(items: readonly T[], cap: number): T[] {
  const safeCap = Number.isFinite(cap) ? Math.max(0, Math.floor(cap)) : 0;
  if (safeCap <= 0 || items.length === 0) return [];
  if (items.length <= safeCap) return items.slice();
  const result: T[] = [];
  const step = items.length / safeCap;
  for (let i = 0; i < safeCap; i += 1) {
    const idx = Math.min(items.length - 1, Math.floor(i * step));
    result.push(items[idx]);
  }
  return result;
}

interface RingPropSpec {
  id: string;
  x: number;
  z: number;
  rotationY: number;
  scale: number;
  minTier: SettlementTier;
  buildingType?: UrbanFootprintType;
  tierBuildingType?: string;
}

/**
 * خانه‌های مسکونی بدون سقف محدود ۶ پلات در چهار ربع شهر
 * (خارج از کریدورهای چهارگانه خیابان‌های اصلی N/S/E/W و با جهت‌گیری درب ورودی به سمت خیابان یا میدان مرکزی)
 */
export const SETTLEMENT_OUTER_COTTAGES: readonly RingPropSpec[] = [
  {
    id: 'cottage_se_1',
    x: 4.25,
    z: 2.05,
    rotationY: computeRoadOrPlazaFacingYaw(4.25, 2.05),
    scale: 0.94,
    minTier: 1,
    buildingType: 'house',
    tierBuildingType: 'house',
  },
  {
    id: 'cottage_sw_1',
    x: -4.25,
    z: 2.05,
    rotationY: computeRoadOrPlazaFacingYaw(-4.25, 2.05),
    scale: 0.92,
    minTier: 1,
    buildingType: 'house',
    tierBuildingType: 'house',
  },
  {
    id: 'cottage_ne_1',
    x: 4.55,
    z: -4.55,
    rotationY: computeRoadOrPlazaFacingYaw(4.55, -4.55),
    scale: 0.94,
    minTier: 1,
    buildingType: 'house',
    tierBuildingType: 'house',
  },
  {
    id: 'cottage_nw_1',
    x: -4.55,
    z: -4.55,
    rotationY: computeRoadOrPlazaFacingYaw(-4.55, -4.55),
    scale: 0.95,
    minTier: 1,
    buildingType: 'house',
    tierBuildingType: 'house',
  },
  {
    id: 'cottage_se_2',
    x: 4.45,
    z: 4.45,
    rotationY: computeRoadOrPlazaFacingYaw(4.45, 4.45),
    scale: 0.92,
    minTier: 1,
    buildingType: 'house',
    tierBuildingType: 'house',
  },
  {
    id: 'cottage_nw_2',
    x: -6.45,
    z: -2.05,
    rotationY: computeRoadOrPlazaFacingYaw(-6.45, -2.05),
    scale: 0.92,
    minTier: 1,
    buildingType: 'house',
    tierBuildingType: 'house',
  },
  {
    id: 'cottage_ne_2',
    x: 6.45,
    z: -2.05,
    rotationY: computeRoadOrPlazaFacingYaw(6.45, -2.05),
    scale: 0.95,
    minTier: 1,
    buildingType: 'house',
    tierBuildingType: 'house',
  },
  {
    id: 'cottage_sw_2',
    x: -4.45,
    z: 4.45,
    rotationY: computeRoadOrPlazaFacingYaw(-4.45, 4.45),
    scale: 0.94,
    minTier: 1,
    buildingType: 'house',
    tierBuildingType: 'house',
  },
  {
    id: 'cottage_se_3',
    x: 6.35,
    z: 2.15,
    rotationY: computeRoadOrPlazaFacingYaw(6.35, 2.15),
    scale: 0.93,
    minTier: 2,
    buildingType: 'house',
    tierBuildingType: 'residential',
  },
  {
    id: 'cottage_sw_3',
    x: -6.35,
    z: 2.15,
    rotationY: computeRoadOrPlazaFacingYaw(-6.35, 2.15),
    scale: 0.93,
    minTier: 2,
    buildingType: 'house',
    tierBuildingType: 'residential',
  },
  {
    id: 'cottage_ne_3',
    x: 6.25,
    z: -4.45,
    rotationY: computeRoadOrPlazaFacingYaw(6.25, -4.45),
    scale: 0.94,
    minTier: 2,
    buildingType: 'house',
    tierBuildingType: 'house',
  },
  {
    id: 'cottage_nw_3',
    x: -6.25,
    z: -4.45,
    rotationY: computeRoadOrPlazaFacingYaw(-6.25, -4.45),
    scale: 0.94,
    minTier: 2,
    buildingType: 'house',
    tierBuildingType: 'house',
  },
  {
    id: 'cottage_se_4',
    x: 4.55,
    z: 6.35,
    rotationY: computeRoadOrPlazaFacingYaw(4.55, 6.35),
    scale: 0.92,
    minTier: 3,
    buildingType: 'house',
    tierBuildingType: 'residential',
  },
  {
    id: 'cottage_sw_4',
    x: -4.55,
    z: 6.35,
    rotationY: computeRoadOrPlazaFacingYaw(-4.55, 6.35),
    scale: 0.92,
    minTier: 3,
    buildingType: 'house',
    tierBuildingType: 'residential',
  },
  {
    id: 'cottage_ne_4',
    x: 5.75,
    z: -6.15,
    rotationY: computeRoadOrPlazaFacingYaw(5.75, -6.15),
    scale: 0.91,
    minTier: 3,
    buildingType: 'house',
    tierBuildingType: 'house',
  },
  {
    id: 'cottage_nw_4',
    x: -5.75,
    z: -6.15,
    rotationY: computeRoadOrPlazaFacingYaw(-5.75, -6.15),
    scale: 0.91,
    minTier: 3,
    buildingType: 'house',
    tierBuildingType: 'house',
  },
];

/**
 * پهنه‌بندی برنامه‌ریزی‌شده بناهای عملکردی شهر (بدون محدودیت ۶ پلات):
 * بازار و نانوایی در جنوب، آهنگری در غرب، آکادمی، مدرسه و آزمایشگاه در شرق، و پادگان‌ها در شمال
 */
export const SETTLEMENT_OUTER_WAREHOUSES: readonly RingPropSpec[] = [
  {
    id: 'market_south_east',
    x: 2.25,
    z: 3.95,
    rotationY: computeRoadOrPlazaFacingYaw(2.25, 3.95),
    scale: 1.0,
    minTier: 1,
    buildingType: 'market',
    tierBuildingType: 'market',
  },
  {
    id: 'blacksmith_west',
    x: -4.05,
    z: -2.15,
    rotationY: computeRoadOrPlazaFacingYaw(-4.05, -2.15),
    scale: 0.98,
    minTier: 1,
    buildingType: 'blacksmith',
    tierBuildingType: 'blacksmith',
  },
  {
    id: 'academy_east',
    x: 4.05,
    z: -2.15,
    rotationY: computeRoadOrPlazaFacingYaw(4.05, -2.15),
    scale: 1.02,
    minTier: 1,
    buildingType: 'academy',
    tierBuildingType: 'academy',
  },
  {
    id: 'barracks_north',
    x: -2.25,
    z: -4.15,
    rotationY: computeRoadOrPlazaFacingYaw(-2.25, -4.15),
    scale: 1.0,
    minTier: 1,
    buildingType: 'barracks',
    tierBuildingType: 'barracks',
  },
  {
    id: 'market_south_west',
    x: -2.25,
    z: 3.95,
    rotationY: computeRoadOrPlazaFacingYaw(-2.25, 3.95),
    scale: 1.0,
    minTier: 1,
    buildingType: 'market',
    tierBuildingType: 'bakery',
  },
  {
    id: 'barracks_north_east',
    x: 2.25,
    z: -4.15,
    rotationY: computeRoadOrPlazaFacingYaw(2.25, -4.15),
    scale: 1.02,
    minTier: 2,
    buildingType: 'barracks',
    tierBuildingType: 'barracks',
  },
  {
    id: 'school_east_outer',
    x: 5.35,
    z: -3.35,
    rotationY: computeRoadOrPlazaFacingYaw(5.35, -3.35),
    scale: 0.96,
    minTier: 2,
    buildingType: 'academy',
    tierBuildingType: 'school',
  },
  {
    id: 'laboratory_east_north',
    x: 3.85,
    z: -5.65,
    rotationY: computeRoadOrPlazaFacingYaw(3.85, -5.65),
    scale: 0.98,
    minTier: 2,
    buildingType: 'academy',
    tierBuildingType: 'laboratory',
  },
  {
    id: 'forge_west_south',
    x: -5.45,
    z: 3.35,
    rotationY: computeRoadOrPlazaFacingYaw(-5.45, 3.35),
    scale: 0.96,
    minTier: 2,
    buildingType: 'blacksmith',
    tierBuildingType: 'forge',
  },
  {
    id: 'market_grand_south_east',
    x: 2.45,
    z: 6.15,
    rotationY: computeRoadOrPlazaFacingYaw(2.45, 6.15),
    scale: 0.98,
    minTier: 3,
    buildingType: 'market',
    tierBuildingType: 'market',
  },
  {
    id: 'bakery_south_west_outer',
    x: -2.45,
    z: 6.15,
    rotationY: computeRoadOrPlazaFacingYaw(-2.45, 6.15),
    scale: 0.96,
    minTier: 3,
    buildingType: 'market',
    tierBuildingType: 'bakery',
  },
  {
    id: 'laboratory_west_north',
    x: -3.85,
    z: -5.65,
    rotationY: computeRoadOrPlazaFacingYaw(-3.85, -5.65),
    scale: 0.98,
    minTier: 3,
    buildingType: 'academy',
    tierBuildingType: 'laboratory',
  },
];

/**
 * مزارع کوچک و باغچه‌های روستایی نزدیک حاشیه بیرونی شهر (درون دیوار پیرامونی و بیرون از گذرگاه‌ها)
 */
export const SETTLEMENT_OUTER_FARMS: readonly RingPropSpec[] = [
  {
    id: 'village_farm_ne',
    x: 3.35,
    z: -6.95,
    rotationY: computeRoadOrPlazaFacingYaw(3.35, -6.95),
    scale: 1.0,
    minTier: 1,
    buildingType: 'farm',
    tierBuildingType: 'farm',
  },
  {
    id: 'village_farm_nw',
    x: -3.35,
    z: -6.95,
    rotationY: computeRoadOrPlazaFacingYaw(-3.35, -6.95),
    scale: 1.0,
    minTier: 1,
    buildingType: 'farm',
    tierBuildingType: 'farm',
  },
  {
    id: 'village_farm_se',
    x: 6.55,
    z: 4.15,
    rotationY: computeRoadOrPlazaFacingYaw(6.55, 4.15),
    scale: 1.0,
    minTier: 1,
    buildingType: 'farm',
    tierBuildingType: 'farm',
  },
  {
    id: 'village_farm_sw',
    x: -6.55,
    z: 4.15,
    rotationY: computeRoadOrPlazaFacingYaw(-6.55, 4.15),
    scale: 1.0,
    minTier: 1,
    buildingType: 'farm',
    tierBuildingType: 'farm',
  },
];

/**
 * فانوس‌های روستایی در دو حلقه منظم: حاشیه میدان مرکزی و طرفین گذرگاه‌های چهارجهته (خارج از مسیر عبور)
 */
export const SETTLEMENT_LANTERN_SPOTS: ReadonlyArray<{ id: string; x: number; z: number; ring: 'inner' | 'outer' }> = [
  // حلقه داخلی فانوس‌ها دقیقاً در لبه‌های گذرگاه اطراف میدان مرکزی
  { id: 'lantern_in_n1', x: -0.96, z: -3.05, ring: 'inner' },
  { id: 'lantern_in_n2', x: 0.96, z: -3.05, ring: 'inner' },
  { id: 'lantern_in_s1', x: -0.96, z: 3.05, ring: 'inner' },
  { id: 'lantern_in_s2', x: 0.96, z: 3.05, ring: 'inner' },
  { id: 'lantern_in_e1', x: 3.05, z: -0.96, ring: 'inner' },
  { id: 'lantern_in_e2', x: 3.05, z: 0.96, ring: 'inner' },
  { id: 'lantern_in_w1', x: -3.05, z: -0.96, ring: 'inner' },
  { id: 'lantern_in_w2', x: -3.05, z: 0.96, ring: 'inner' },
  // حلقه بیرونی فانوس‌ها در طرفین گذرگاه‌های چهارجهته دهکده
  { id: 'lantern_out_n1', x: -0.96, z: -7.25, ring: 'outer' },
  { id: 'lantern_out_n2', x: 0.96, z: -7.25, ring: 'outer' },
  { id: 'lantern_out_s1', x: -0.96, z: 7.25, ring: 'outer' },
  { id: 'lantern_out_s2', x: 0.96, z: 7.25, ring: 'outer' },
  { id: 'lantern_out_e1', x: 7.25, z: -0.96, ring: 'outer' },
  { id: 'lantern_out_e2', x: 7.25, z: 0.96, ring: 'outer' },
  { id: 'lantern_out_w1', x: -7.25, z: -0.96, ring: 'outer' },
  { id: 'lantern_out_w2', x: -7.25, z: 0.96, ring: 'outer' },
];

const SCIFI_KEYWORDS = [
  'علمی',
  'سایبر',
  'سایبورگ',
  'کوانتوم',
  'آندروئید',
  'ربات',
  'ترابشر',
  'نت‌رانر',
  'تکینگی',
  'هوش مصنوعی',
  'پلاسما',
  'فضایی',
  'بیگانه',
  'مکانیک',
  'سایبرنتیک',
  'science',
  'scifi',
  'sci-fi',
  'cyber',
  'cyborg',
  'android',
  'robot',
  'quantum',
  'alien',
  'mech',
  'tech',
  'futur',
];

function isSciFiCivilization(seedSkin: SeedSkin, race?: string): boolean {
  const archetype = toArchetypeSeedId(seedSkin.id);
  if (archetype === 'science' || archetype === 'cyberpunk') {
    return true;
  }

  const category = (seedSkin.category || '').toLowerCase();
  if (category.includes('علمی-تخیلی') || category.includes('سایبرنتیک')) {
    return true;
  }

  const combinedText = `${race || ''} ${seedSkin.title || ''} ${seedSkin.subtitle || ''}`.toLowerCase();
  return SCIFI_KEYWORDS.some((kw) => combinedText.includes(kw));
}

function resolveSettlementTier(level: number): SettlementTier {
  if (level >= 5) return 3;
  if (level >= 3) return 2;
  return 1;
}

function computeSettlementNatureSeed(planetId?: string, seedSkinId?: string): number {
  const key = `${planetId || 'home_planet'}:${seedSkinId || 'default'}`;
  let hash = 42;
  for (let i = 0; i < key.length; i += 1) {
    hash = (Math.imul(hash, 31) + key.charCodeAt(i)) | 0;
  }
  return hash === 0 ? 42 : Math.abs(hash);
}

function formatSettlementBadgeTitle(
  tier: SettlementTier,
  name: string,
  level: number,
  language: AppLanguage = 'fa',
): string {
  const cleanName = name.trim() || (language === 'en' ? 'Cosmos' : 'کیهان');
  if (language === 'en') {
    const prefix = tier === 1 ? 'Village' : tier === 2 ? 'Settlement' : 'Metropolis';
    return formatCityBannerTitle(`${prefix} ${cleanName}`, level, 'en');
  }
  const prefix = tier === 1 ? 'روستای' : tier === 2 ? 'شهرک' : 'کلانشهر';
  return formatCityBannerTitle(`${prefix} ${cleanName}`, level, 'fa');
}

const _tieredBuildingBox = new THREE.Box3();
const _tieredBuildingSize = new THREE.Vector3();

function applyTierAccentMaterialUpgrade(root: THREE.Object3D, tierSpec: BuildingTierSpec): void {
  const targetColor = new THREE.Color(tierSpec.accentTrimHex);
  const tierMetalness = Math.min(0.88, 0.08 + (tierSpec.level - 1) * 0.19);
  const tierRoughness = Math.max(0.22, 0.85 - (tierSpec.level - 1) * 0.15);

  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh || !mesh.isMesh || !mesh.material) return;
    const nameLower = (mesh.name || '').toLowerCase();
    const isTrimOrAccent =
      nameLower.includes('trim') ||
      nameLower.includes('accent') ||
      nameLower.includes('roof') ||
      nameLower.includes('spire') ||
      nameLower.includes('banner') ||
      nameLower.includes('arch') ||
      nameLower.includes('crest');

    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (let i = 0; i < materials.length; i += 1) {
      const mat = materials[i] as THREE.MeshStandardMaterial;
      if (!mat || !('color' in mat)) continue;
      if (isTrimOrAccent || (mat.metalness !== undefined && mat.metalness >= 0.35)) {
        mat.color.lerp(targetColor, 0.65);
        if (typeof mat.metalness === 'number') {
          mat.metalness = Math.max(mat.metalness, tierMetalness);
        }
        if (typeof mat.roughness === 'number') {
          mat.roughness = Math.min(mat.roughness, tierRoughness);
        }
      }
    }
  });
}

/**
 * نمایشگر پنج‌مرحله‌ای ساختمان‌های شهر (از تالار چوبی/خشتی سطح ۱ تا ارگ و عمارت امپراتوری سطح ۵)
 * با اعمال مقیاس ارتفاع/سیلوئت و ارتقای متریال حاشیه ۵ سطحی از getBuildingTierSpec
 */
const TieredBuildingVisual: React.FC<{
  buildingType: string;
  level: number;
  scale?: number;
  prefersReducedMotion?: boolean;
  onHeightComputed?: (height: number) => void;
}> = ({
  buildingType,
  level,
  scale = 1,
  prefersReducedMotion = false,
  onHeightComputed,
}) => {
  const hostRef = useRef<THREE.Group | null>(null);
  const builtGroupRef = useRef<THREE.Group | null>(null);
  const isGlbKitActiveRef = useRef<boolean>(false);
  const onHeightComputedRef = useRef(onHeightComputed);
  onHeightComputedRef.current = onHeightComputed;

  const clampedLevel = Math.min(MAX_BUILDING_LEVEL, Math.max(1, Math.round(level || 1)));
  const tierSpec = useMemo<BuildingTierSpec>(
    () => getBuildingTierSpec(buildingType, clampedLevel),
    [buildingType, clampedLevel],
  );

  const profile = useMemo<BuildingVisualTierProfile>(
    () => computeBuildingVisualTierProfile(buildingType, tierSpec.level),
    [buildingType, tierSpec.level],
  );

  const footprintScale = scale * tierSpec.visualFootprintScale;
  const heightScale = scale * tierSpec.visualHeightScale;
  const trimMetalness = Math.min(0.88, 0.08 + (tierSpec.level - 1) * 0.19);
  const trimRoughness = Math.max(0.22, 0.85 - (tierSpec.level - 1) * 0.15);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;

    const notifyComputedHeight = (targetGroup: THREE.Object3D) => {
      if (!onHeightComputedRef.current) return;
      _tieredBuildingBox.setFromObject(targetGroup);
      _tieredBuildingBox.getSize(_tieredBuildingSize);
      const computedHeight =
        Number.isFinite(_tieredBuildingSize.y) && _tieredBuildingSize.y > 0.1
          ? _tieredBuildingSize.y * heightScale
          : 1.4 * heightScale;
      onHeightComputedRef.current(computedHeight);
    };

    const proceduralGroup = buildTieredBuilding3DGroup(profile);
    applyTierAccentMaterialUpgrade(proceduralGroup, tierSpec);
    host.add(proceduralGroup);
    builtGroupRef.current = proceduralGroup;
    isGlbKitActiveRef.current = false;
    notifyComputedHeight(proceduralGroup);

    let activeGroup: THREE.Group = proceduralGroup;
    let activeIsGlb = false;

    const playerArchStyle = resolvePlayerArchStyle();
    const buildingKey = resolveCityModelBuildingKey(buildingType, tierSpec.level);

    void loadCityModelKitAsset(playerArchStyle, buildingKey).then((loadedClone) => {
      if (cancelled) {
        if (loadedClone) {
          disposeClonedKitInstance(loadedClone);
        }
        return;
      }
      if (!loadedClone || !hostRef.current) return;

      hostRef.current.remove(proceduralGroup);
      disposeScalableCityArchitectureGroup(proceduralGroup);

      applyTierAccentMaterialUpgrade(loadedClone, tierSpec);
      hostRef.current.add(loadedClone);
      activeGroup = loadedClone;
      activeIsGlb = true;
      builtGroupRef.current = loadedClone;
      isGlbKitActiveRef.current = true;
      notifyComputedHeight(loadedClone);
    });

    return () => {
      cancelled = true;
      host.remove(activeGroup);
      if (builtGroupRef.current === activeGroup) {
        builtGroupRef.current = null;
      }
      isGlbKitActiveRef.current = false;
      if (activeIsGlb) {
        disposeClonedKitInstance(activeGroup);
      } else {
        disposeScalableCityArchitectureGroup(activeGroup);
      }
    };
  }, [buildingType, tierSpec, profile, heightScale]);

  useFrame((state) => {
    if (!builtGroupRef.current || isGlbKitActiveRef.current || !profile.hasGildedSpireAndAura) return;
    const elapsed = prefersReducedMotion ? 0 : state.clock.getElapsedTime();
    updateScalableCityArchitectureGroup(builtGroupRef.current, elapsed);
  });

  return (
    <group scale={[footprintScale, heightScale, footprintScale]}>
      <group ref={hostRef} />
      {/* حلقه و ازاره معماری ۵-سطحی (چوب -> سنگ -> برنز -> نقره -> طلا) متناسب با ارتقای سطح بنا */}
      <mesh position={[0, 0.025, 0]} receiveShadow castShadow>
        <cylinderGeometry
          args={[
            0.52 + (tierSpec.level - 1) * 0.03,
            0.58 + (tierSpec.level - 1) * 0.035,
            0.05 + (tierSpec.level - 1) * 0.012,
            8,
          ]}
        />
        <meshStandardMaterial
          color={tierSpec.accentTrimHex}
          metalness={trimMetalness}
          roughness={trimRoughness}
        />
      </mesh>
      {tierSpec.level >= 3 && (
        <mesh position={[0, 0.065 + (tierSpec.level - 3) * 0.015, 0]} castShadow>
          <cylinderGeometry args={[0.46, 0.5, 0.028, 8]} />
          <meshStandardMaterial
            color={tierSpec.accentTrimHex}
            metalness={Math.min(0.95, trimMetalness + 0.12)}
            roughness={Math.max(0.15, trimRoughness - 0.1)}
            emissive={tierSpec.level === 5 ? tierSpec.accentTrimHex : '#000000'}
            emissiveIntensity={tierSpec.level === 5 ? 0.18 : 0}
          />
        </mesh>
      )}
    </group>
  );
};

/**
 * مزرعه و کرت کشاورزی روستایی در حاشیه دهکده با ارتقای ۵-سطحی از getBuildingTierSpec
 */
const VillageCropPatchMesh: React.FC<{
  position: [number, number, number];
  rotationY: number;
  scale: number;
  level: number;
  isSciFi: boolean;
  accentColor: string;
}> = ({ position, rotationY, scale, level, isSciFi, accentColor }) => {
  const tierSpec = useMemo(
    () => getBuildingTierSpec('farm', Math.min(MAX_BUILDING_LEVEL, Math.max(1, level))),
    [level],
  );
  const sxz = scale * tierSpec.visualFootprintScale;
  const sy = scale * tierSpec.visualHeightScale;
  const trimMetalness = Math.min(0.85, 0.06 + (tierSpec.level - 1) * 0.18);
  const trimRoughness = Math.max(0.25, 0.85 - (tierSpec.level - 1) * 0.14);

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={[sxz, sy, sxz]}>
      {/* بستر خاک کشت‌شده یا سکوی هیدروپونیک */}
      <mesh position={[0, 0.03, 0]} receiveShadow>
        <boxGeometry args={[1.38, 0.12, 0.96]} />
        <meshStandardMaterial
          color={isSciFi ? '#1e293b' : '#4a3525'}
          roughness={isSciFi ? 0.5 : 0.95}
          metalness={isSciFi ? 0.4 : 0.04}
        />
      </mesh>
      {/* نرده و حاشیه پیرامون مزرعه با متریال ارتقایافته tierSpec.accentTrimHex */}
      {[-0.45, 0.45].map((fz, idx) => (
        <mesh key={`fence_z_${idx}`} position={[0, 0.13, fz]} castShadow>
          <boxGeometry args={[1.34, 0.055, 0.045]} />
          <meshStandardMaterial
            color={tierSpec.accentTrimHex}
            roughness={trimRoughness}
            metalness={trimMetalness}
          />
        </mesh>
      ))}
      {/* ۳ ردیف محصول گندم/سبزیجات یا کپسول‌های زیستی */}
      {[-0.36, 0, 0.36].map((rx, idx) => (
        <group key={`crop_row_${idx}`} position={[rx, 0.12, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.22, 0.1, 0.72]} />
            <meshStandardMaterial
              color={isSciFi ? '#0f766e' : idx === 1 ? '#65a30d' : '#ca8a04'}
              roughness={0.85}
            />
          </mesh>
          {[-0.22, 0, 0.22].map((cz, cIdx) => (
            <mesh key={`crop_tuft_${cIdx}`} position={[0, 0.09, cz]} castShadow>
              <dodecahedronGeometry args={[0.085, 0]} />
              <meshStandardMaterial
                color={isSciFi ? accentColor || '#34d399' : idx === 1 ? '#4ade80' : '#eab308'}
                emissive={isSciFi ? '#10b981' : '#000000'}
                emissiveIntensity={isSciFi ? 0.45 : 0}
                roughness={0.7}
              />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
};

/**
 * پایه فانوس سنگی کوتاه و گرم حیاط دهکده (بدون تیرک عمودی بلند و تیره روی چمن)
 */
const VillageLanternPostMesh: React.FC<{
  position: [number, number, number];
  isSciFi: boolean;
  nightIntensity: number;
}> = ({ position, isSciFi, nightIntensity }) => {
  const glow = 0.28 + nightIntensity * 2.15;
  return (
    <group position={position}>
      {/* پایه سنگی کم‌ارتفاع و مستحکم هم‌رنگ سنگفرش حیاط */}
      <mesh position={[0, 0.055, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.08, 0.105, 0.11, 6]} />
        <meshStandardMaterial
          color={isSciFi ? '#94a3b8' : '#a89a84'}
          roughness={0.88}
          metalness={isSciFi ? 0.25 : 0.06}
        />
      </mesh>
      {/* طوق برنزی کوتاه */}
      <mesh position={[0, 0.125, 0]} castShadow>
        <cylinderGeometry args={[0.064, 0.076, 0.036, 6]} />
        <meshStandardMaterial
          color={isSciFi ? '#64748b' : '#7c6348'}
          roughness={0.62}
          metalness={0.35}
        />
      </mesh>
      {/* بلور نورانی گرم روی پایه کوتاه */}
      <mesh position={[0, 0.18, 0]}>
        <octahedronGeometry args={[0.062, 0]} />
        <meshStandardMaterial
          color={isSciFi ? '#7dd3fc' : '#fef08a'}
          emissive={isSciFi ? '#38bdf8' : '#f59e0b'}
          emissiveIntensity={glow}
          roughness={0.22}
          toneMapped={false}
        />
      </mesh>
      {/* کلاهک سنگی کوچک */}
      <mesh position={[0, 0.235, 0]} castShadow>
        <coneGeometry args={[0.082, 0.045, 6]} />
        <meshStandardMaterial
          color={isSciFi ? '#64748b' : '#8c7e6a'}
          roughness={0.8}
          metalness={0.14}
        />
      </mesh>
    </group>
  );
};

/**
 * تولید بافت رویه‌ای سنگفرش گرم و کم‌کنتراست (Cobblestone Plaza) با حاشیه نرم هم‌سطح چمن
 */
function createWarmCobblestonePlazaTexture(isSciFi: boolean): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = size * 0.5;
  const cy = size * 0.5;
  const maxR = size * 0.49;

  ctx.clearRect(0, 0, size, size);

  // بستر پایه ملایم سنگفرش با گرادیان لبه‌نرم جهت ادغام طبیعی با چمن
  const baseGrad = ctx.createRadialGradient(cx, cy, maxR * 0.12, cx, cy, maxR);
  if (isSciFi) {
    baseGrad.addColorStop(0, 'rgba(164, 174, 186, 0.94)');
    baseGrad.addColorStop(0.74, 'rgba(148, 158, 170, 0.86)');
    baseGrad.addColorStop(0.92, 'rgba(136, 146, 156, 0.38)');
    baseGrad.addColorStop(1, 'rgba(136, 146, 156, 0.0)');
  } else {
    baseGrad.addColorStop(0, 'rgba(184, 173, 152, 0.94)');
    baseGrad.addColorStop(0.74, 'rgba(168, 157, 136, 0.86)');
    baseGrad.addColorStop(0.92, 'rgba(154, 144, 124, 0.36)');
    baseGrad.addColorStop(1, 'rgba(154, 144, 124, 0.0)');
  }
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
  ctx.fill();

  // حلقه‌های سنگفرش منظم و کم‌کنتراست
  const stonePalette = isSciFi
    ? ['#aeb8c4', '#9aa6b4', '#b8c2cd', '#8f9ba9']
    : ['#c5baa4', '#b5a992', '#cfc4ae', '#a99d86', '#bdb19b'];
  const mortarStroke = isSciFi ? 'rgba(92, 102, 114, 0.28)' : 'rgba(118, 108, 90, 0.26)';

  const rings = 6;
  for (let ring = 1; ring <= rings; ring += 1) {
    const rInner = ((ring - 1) / rings) * maxR * 0.9;
    const rOuter = (ring / rings) * maxR * 0.9;
    const segs = Math.max(8, ring * 7);
    const fadeAlpha = ring === rings ? 0.58 : 0.84;

    for (let s = 0; s < segs; s += 1) {
      const a0 = (s / segs) * Math.PI * 2 + ring * 0.19;
      const a1 = ((s + 1) / segs) * Math.PI * 2 + ring * 0.19;
      const tone = stonePalette[(ring * 13 + s * 7) % stonePalette.length];

      ctx.save();
      ctx.globalAlpha = fadeAlpha;
      ctx.fillStyle = tone;
      ctx.strokeStyle = mortarStroke;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, rOuter - 1, a0 + 0.012, a1 - 0.012);
      ctx.arc(cx, cy, Math.max(4, rInner + 1), a1 - 0.012, a0 + 0.012, true);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // بافت ریزدانه‌ی طبیعی سنگ برای حذف حالت پلاستیکی
  for (let i = 0; i < 340; i += 1) {
    const ang = ((i * 137.508) % 360) * (Math.PI / 180);
    const rad = Math.sqrt((i + 0.5) / 340) * maxR * 0.88;
    const px = cx + Math.cos(ang) * rad;
    const py = cy + Math.sin(ang) * rad;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 250, 238, 0.11)' : 'rgba(92, 82, 66, 0.1)';
    ctx.fillRect(px, py, 2.2, 2.2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

interface UpgradeParticleSeed {
  originX: number;
  originY: number;
  originZ: number;
  orbitRadius: number;
  orbitAngle: number;
  orbitSpeed: number;
  radialDrift: number;
  riseHeight: number;
  delay: number;
  life: number;
  baseSize: number;
  shimmerPhase: number;
  colorVariant: number;
}

interface SettlementUpgradeAnimState {
  active: boolean;
  elapsed: number;
  duration: number;
  isMajor: boolean;
  fromCitadelRatio: number;
  toCitadelRatio: number;
  fromMaturity: number;
  toMaturity: number;
  newlyUnlockedIds: Set<string>;
}

const _particleColorA = new THREE.Color();
const _particleColorB = new THREE.Color();
const _particleColorC = new THREE.Color();
const _particleScratchColor = new THREE.Color();

function seededUnit(seed: number): number {
  const v = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return v - Math.floor(v);
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function easeOutBackGentle(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const c1 = 1.25;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

function getBuildingMaturityScale(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level || 1));
  // رشد بسیار ملایم و متناسب (حداکثر +۸٪) تا ساختمان‌های اطراف هرگز با جاده‌ها تداخل نداشته باشند
  return 1 + Math.min(0.08, (safeLevel - 1) * 0.01);
}

/**
 * تابع کمکی بدون تخصیص حافظه برای انیمیشن رشد موجی ساختمان‌های پیرامون دهکده در `useFrame`
 */
function applySettlementBuildingGrowth(
  id: string,
  group: THREE.Group | null,
  lx: number,
  lz: number,
  baseScale: number,
  applyMaturity: boolean,
  anim: SettlementUpgradeAnimState,
  currentMaturity: number,
  prefersReducedMotion: boolean,
): void {
  if (!group) return;
  const targetMat = applyMaturity ? currentMaturity : 1;

  if (!anim.active || prefersReducedMotion) {
    const settled = baseScale * targetMat;
    group.scale.set(settled, settled, settled);
    return;
  }

  const dist = Math.hypot(lx, lz);
  const delay = Math.min(0.65, dist * 0.055);
  const localT = anim.elapsed - delay;
  const isNewlyUnlocked = anim.newlyUnlockedIds.has(id);

  if (isNewlyUnlocked) {
    if (localT <= 0) {
      group.scale.setScalar(0.01);
    } else {
      const p = Math.min(1, localT / 1.12);
      const emerge = Math.max(0.01, easeOutBackGentle(p));
      const finalS = baseScale * (applyMaturity ? anim.toMaturity : 1);
      group.scale.set(finalS * emerge, finalS * emerge * (1 + (1 - p) * 0.08), finalS * emerge);
    }
    return;
  }

  if (localT <= 0) {
    const pre = baseScale * (applyMaturity ? anim.fromMaturity : 1);
    group.scale.set(pre, pre, pre);
    return;
  }

  const pulseDur = 1.25;
  const p = Math.min(1, localT / pulseDur);
  const matScale = applyMaturity
    ? THREE.MathUtils.lerp(anim.fromMaturity, anim.toMaturity, easeOutCubic(p))
    : 1;
  const pulse = Math.sin(p * Math.PI) * Math.exp(-p * 1.35);
  const amp = anim.isMajor ? 1.0 : 0.78;
  const sxz = baseScale * matScale * (1 + pulse * 0.058 * amp);
  const sy = baseScale * matScale * (1 + pulse * 0.118 * amp);
  group.scale.set(sxz, sy, sxz);
}

/**
 * افکت ذرات نوری صعودی، موج نورانی کف دهکده و هاله درخشان ارگ مرکزی هنگام ارتقای سطح دهکده
 */
const SettlementUpgradeEffects3D: React.FC<{
  animStateRef: React.MutableRefObject<SettlementUpgradeAnimState>;
  triggerVersion: number;
  groundLocalY: number;
  citadelRadius: number;
  citadelHeight: number;
  buildingAnchors: ReadonlyArray<SettlementBuildingAnchor>;
  isSciFi: boolean;
  accentColor: string;
  worldScale: number;
  prefersReducedMotion: boolean;
  graphicsQuality: GraphicsQualityMode;
}> = ({
  animStateRef,
  triggerVersion,
  groundLocalY,
  citadelRadius,
  citadelHeight,
  buildingAnchors,
  isSciFi,
  accentColor,
  worldScale,
  prefersReducedMotion,
  graphicsQuality,
}) => {
  const { gl } = useThree();
  const particleCount = graphicsQuality === 'medium' ? 92 : 184;

  const pointsRef = useRef<THREE.Points | null>(null);
  const groundWaveMeshRef = useRef<THREE.Mesh | null>(null);
  const auraVeilMeshRef = useRef<THREE.Mesh | null>(null);
  const upgradeLightRef = useRef<THREE.PointLight | null>(null);
  const seedsRef = useRef<UpgradeParticleSeed[]>([]);

  // هندسه و بافرهای از پیش تخصیص‌یافته برای ذرات نوری (بدون ایجاد GC در حلقه رندر)
  const particleData = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const sizes = new Float32Array(particleCount);
    const alphas = new Float32Array(particleCount);
    const colors = new Float32Array(particleCount * 3);

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
        uScaleFactor: { value: worldScale * 175 },
      },
      vertexShader: `
        attribute float aSize;
        attribute float aAlpha;
        attribute vec3 aColor;

        uniform float uPixelRatio;
        uniform float uScaleFactor;

        varying float vAlpha;
        varying vec3 vColor;

        void main() {
          vAlpha = aAlpha;
          vColor = aColor;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          float dist = max(1.0, -mvPosition.z);
          gl_PointSize = clamp(aSize * uPixelRatio * uScaleFactor / dist, 1.5, 44.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        varying vec3 vColor;

        void main() {
          if (vAlpha <= 0.005) discard;
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          if (d > 0.5) discard;

          float core = exp(-d * d * 28.0);
          float halo = pow(max(0.0, 1.0 - d * 2.0), 2.15);
          float crossGlint = exp(-abs(uv.x) * 30.0) * exp(-abs(uv.y) * 5.8)
                           + exp(-abs(uv.y) * 30.0) * exp(-abs(uv.x) * 5.8);
          float shape = clamp(core * 1.12 + halo * 0.68 + crossGlint * 0.34, 0.0, 1.35);

          vec3 finalColor = mix(vColor, vec3(1.0, 0.99, 0.92), core * 0.74);
          gl_FragColor = vec4(finalColor * (1.05 + core * 0.45), shape * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });

    return { geometry, material, positions, sizes, alphas, colors };
  }, [gl, particleCount, worldScale]);

  // متریال موج نورانی دایره‌ای روی سطح زمین دهکده
  const groundWaveMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uProgress: { value: 0 },
        uOpacity: { value: 0 },
        uColor: { value: new THREE.Color('#fbbf24') },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uProgress;
        uniform float uOpacity;
        uniform vec3 uColor;
        varying vec2 vUv;

        void main() {
          if (uOpacity <= 0.004) discard;
          vec2 centered = (vUv - 0.5) * 2.0;
          float r = length(centered);
          if (r > 1.0) discard;

          float waveR = mix(0.14, 0.94, 1.0 - pow(1.0 - clamp(uProgress, 0.0, 1.0), 2.2));
          float ring = exp(-pow((r - waveR) / 0.068, 2.0));
          float softTrail = smoothstep(waveR - 0.24, waveR, r) * (1.0 - smoothstep(waveR, waveR + 0.05, r)) * 0.38;
          float edgeFade = 1.0 - smoothstep(0.84, 1.0, r);
          float intensity = (ring + softTrail) * edgeFade * uOpacity;

          vec3 col = mix(uColor, vec3(1.0, 0.98, 0.88), ring * 0.55);
          gl_FragColor = vec4(col * 1.25, clamp(intensity, 0.0, 0.88));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      fog: false,
    });
  }, []);

  // متریال هاله صعودی ملایم پیرامون ارگ مرکزی
  const auraVeilMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uColor: { value: new THREE.Color('#fde047') },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        uniform vec3 uColor;
        varying vec2 vUv;

        void main() {
          if (uOpacity <= 0.004) discard;
          float verticalFade = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
          float ribbons = 0.62 + 0.38 * sin(vUv.x * 37.699 + uTime * 2.4 - vUv.y * 5.0);
          float shimmer = 0.78 + 0.22 * sin(vUv.y * 14.0 - uTime * 4.5);
          float alpha = verticalFade * ribbons * shimmer * uOpacity;
          vec3 col = mix(uColor, vec3(1.0, 0.99, 0.92), 0.35 * verticalFade);
          gl_FragColor = vec4(col * 1.15, clamp(alpha, 0.0, 0.65));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    });
  }, []);

  useEffect(() => {
    return () => {
      particleData.geometry.dispose();
      particleData.material.dispose();
      groundWaveMaterial.dispose();
      auraVeilMaterial.dispose();
    };
  }, [particleData, groundWaveMaterial, auraVeilMaterial]);

  // بازتولید بذر ذرات نوری هنگام هر بار ارتقای سطح دهکده
  useEffect(() => {
    if (triggerVersion <= 0) return;

    const citadelShare = Math.floor(particleCount * 0.44);
    const anchors = buildingAnchors;
    const anchorCount = anchors.length;
    const nextSeeds: UpgradeParticleSeed[] = new Array(particleCount);
    const salt = triggerVersion * 97.3;

    _particleColorA.set(isSciFi ? '#38bdf8' : '#fbbf24');
    _particleColorB.set(accentColor || (isSciFi ? '#7dd3fc' : '#fde68a'));
    _particleColorC.set(isSciFi ? '#e0f2fe' : '#fffbeb');

    const { colors } = particleData;

    for (let i = 0; i < particleCount; i += 1) {
      const r1 = seededUnit(i * 1.13 + salt);
      const r2 = seededUnit(i * 2.37 + salt + 11.7);
      const r3 = seededUnit(i * 3.71 + salt + 29.3);
      const r4 = seededUnit(i * 5.19 + salt + 43.1);
      const r5 = seededUnit(i * 7.03 + salt + 61.9);

      if (i < citadelShare || anchorCount === 0) {
        // ذرات نوری صعودی و مارپیچی پیرامون ارگ مرکزی
        const ringR = citadelRadius * (0.35 + r1 * 0.92);
        nextSeeds[i] = {
          originX: 0,
          originY: groundLocalY + 0.14 + r2 * 0.45,
          originZ: 0,
          orbitRadius: ringR,
          orbitAngle: r3 * Math.PI * 2,
          orbitSpeed: (r4 > 0.5 ? 1 : -1) * (0.45 + r4 * 0.85),
          radialDrift: 0.18 + r5 * 0.45,
          riseHeight: Math.max(2.6, citadelHeight * (0.85 + r2 * 0.85)),
          delay: r1 * 0.48,
          life: 1.45 + r3 * 0.85,
          baseSize: 0.62 + r4 * 0.72,
          shimmerPhase: r5 * Math.PI * 2,
          colorVariant: r2,
        };
      } else {
        // ذرات نوری ملایم پیرامون تک‌تک ساختمان‌های اطراف، هماهنگ با موج رشد شعاعی
        const anchor = anchors[(i - citadelShare) % anchorCount];
        const distFromCenter = Math.hypot(anchor.x, anchor.z);
        const waveDelay = Math.min(0.68, distFromCenter * 0.055);
        nextSeeds[i] = {
          originX: anchor.x,
          originY: anchor.y + 0.12 + r2 * 0.25,
          originZ: anchor.z,
          orbitRadius: 0.22 + r1 * 0.56,
          orbitAngle: r3 * Math.PI * 2,
          orbitSpeed: (r4 > 0.5 ? 1 : -1) * (0.35 + r4 * 0.65),
          radialDrift: 0.12 + r5 * 0.28,
          riseHeight: 1.15 + r2 * 1.45,
          delay: waveDelay + r1 * 0.34,
          life: 1.15 + r3 * 0.75,
          baseSize: 0.48 + r4 * 0.58,
          shimmerPhase: r5 * Math.PI * 2,
          colorVariant: r2,
        };
      }

      if (r2 < 0.45) {
        _particleScratchColor.copy(_particleColorA).lerp(_particleColorB, r5 * 0.6);
      } else if (r2 < 0.8) {
        _particleScratchColor.copy(_particleColorB).lerp(_particleColorC, r4 * 0.55);
      } else {
        _particleScratchColor.copy(_particleColorC);
      }
      colors[i * 3] = _particleScratchColor.r;
      colors[i * 3 + 1] = _particleScratchColor.g;
      colors[i * 3 + 2] = _particleScratchColor.b;
    }

    seedsRef.current = nextSeeds;
    const colorAttr = particleData.geometry.getAttribute('aColor') as THREE.BufferAttribute;
    colorAttr.needsUpdate = true;

    groundWaveMaterial.uniforms.uColor.value.copy(_particleColorA).lerp(_particleColorB, 0.35);
    auraVeilMaterial.uniforms.uColor.value.copy(_particleColorA).lerp(_particleColorC, 0.25);
  }, [
    triggerVersion,
    particleCount,
    buildingAnchors,
    citadelRadius,
    citadelHeight,
    groundLocalY,
    isSciFi,
    accentColor,
    particleData,
    groundWaveMaterial,
    auraVeilMaterial,
  ]);

  useFrame((state) => {
    const anim = animStateRef.current;
    const pts = pointsRef.current;
    const waveMesh = groundWaveMeshRef.current;
    const auraMesh = auraVeilMeshRef.current;
    const light = upgradeLightRef.current;

    if (!anim.active) {
      if (pts && pts.visible) pts.visible = false;
      if (waveMesh && waveMesh.visible) waveMesh.visible = false;
      if (auraMesh && auraMesh.visible) auraMesh.visible = false;
      if (light && light.intensity > 0.001) light.intensity = 0;
      return;
    }

    const elapsed = anim.elapsed;
    const intensityScale = anim.isMajor ? 1.0 : 0.72;

    // 1. موج نورانی دایره‌ای روی سطح زمین دهکده
    if (waveMesh) {
      const waveDur = 1.65;
      const wp = elapsed / waveDur;
      if (wp >= 0 && wp <= 1) {
        waveMesh.visible = true;
        groundWaveMaterial.uniforms.uProgress.value = wp;
        const fade = Math.sin(Math.min(1, wp) * Math.PI) * (1 - wp * 0.35);
        groundWaveMaterial.uniforms.uOpacity.value = fade * 0.68 * intensityScale;
      } else {
        waveMesh.visible = false;
      }
    }

    // 2. هاله نوری ملایم پیرامون ارگ مرکزی
    if (auraMesh) {
      const auraDur = 1.85;
      const ap = elapsed / auraDur;
      if (ap >= 0 && ap <= 1) {
        auraMesh.visible = true;
        const easeUp = easeOutCubic(Math.min(1, ap * 1.45));
        const rScale = citadelRadius * (0.94 + easeUp * 0.22);
        const hScale = Math.max(2.2, citadelHeight * (0.75 + easeUp * 0.52));
        auraMesh.scale.set(rScale, hScale, rScale);
        auraMesh.position.y = groundLocalY + hScale * 0.5 + 0.06;
        auraVeilMaterial.uniforms.uTime.value = prefersReducedMotion ? 0 : state.clock.elapsedTime;
        const env = Math.sin(ap * Math.PI) * Math.pow(1 - ap, 0.55);
        auraVeilMaterial.uniforms.uOpacity.value = env * 0.42 * intensityScale;
      } else {
        auraMesh.visible = false;
      }
    }

    // 3. نور پویا در لحظه ارتقا برای روشن کردن ارگ و سقف ساختمان‌های اطراف
    if (light) {
      const lp = Math.min(1, elapsed / 1.9);
      const glowEnv = Math.sin(lp * Math.PI) * Math.exp(-lp * 0.85);
      light.intensity = glowEnv * (anim.isMajor ? 4.2 : 2.6);
    }

    // 4. به‌روزرسانی ذرات نوری صعودی بدون تخصیص حافظه اضافی
    if (pts) {
      const seeds = seedsRef.current;
      if (prefersReducedMotion || seeds.length === 0) {
        pts.visible = false;
        return;
      }

      const { positions, sizes, alphas, geometry } = particleData;
      let anyVisible = false;
      const clockT = state.clock.elapsedTime;

      for (let i = 0; i < seeds.length; i += 1) {
        const s = seeds[i];
        const localT = elapsed - s.delay;
        if (localT <= 0 || localT >= s.life) {
          alphas[i] = 0;
          sizes[i] = 0;
          positions[i * 3 + 1] = -200;
          continue;
        }

        anyVisible = true;
        const p = localT / s.life;
        const riseProgress = easeOutCubic(p);
        const angle = s.orbitAngle + localT * s.orbitSpeed;
        const radius = s.orbitRadius + riseProgress * s.radialDrift;

        positions[i * 3] = s.originX + Math.cos(angle) * radius;
        positions[i * 3 + 1] = s.originY + riseProgress * s.riseHeight;
        positions[i * 3 + 2] = s.originZ + Math.sin(angle) * radius;

        const fadeIn = Math.min(1, p * 4.5);
        const fadeOut = Math.pow(Math.max(0, 1 - p), 1.35);
        const twinkle = 0.78 + 0.22 * Math.sin(clockT * 7.5 + s.shimmerPhase);

        alphas[i] = fadeIn * fadeOut * twinkle * 0.92 * intensityScale;
        sizes[i] = s.baseSize * (0.55 + 0.55 * Math.sin(p * Math.PI));
      }

      pts.visible = anyVisible;
      if (anyVisible) {
        (geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
        (geometry.getAttribute('aSize') as THREE.BufferAttribute).needsUpdate = true;
        (geometry.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true;
      }
    }
  });

  return (
    <group>
      {/* ذرات نوری صعودی پیرامون ارگ و ساختمان‌های اطراف */}
      <points
        ref={pointsRef}
        geometry={particleData.geometry}
        material={particleData.material}
        visible={false}
        frustumCulled={false}
        renderOrder={6}
      />

      {/* موج نورانی گسترش‌یابنده از ارگ به سمت ساختمان‌های اطراف */}
      <mesh
        ref={groundWaveMeshRef}
        position={[0, groundLocalY + 0.09, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={groundWaveMaterial}
        visible={false}
        renderOrder={4}
      >
        <planeGeometry args={[19.2, 19.2]} />
      </mesh>

      {/* هاله استوانه‌ای درخشان و ملایم پیرامون ارگ مرکزی */}
      <mesh
        ref={auraVeilMeshRef}
        position={[0, groundLocalY + 1.2, 0]}
        material={auraVeilMaterial}
        visible={false}
        renderOrder={5}
      >
        <cylinderGeometry args={[0.92, 1.12, 1, 28, 1, true]} />
      </mesh>

      {/* نور گرم/تخصصی موقت برای درخشش سطح ارگ و بام ساختمان‌ها هنگام ارتقا */}
      {graphicsQuality === 'high' && (
        <pointLight
          ref={upgradeLightRef}
          position={[0, groundLocalY + Math.max(1.8, citadelHeight * 0.72), 0]}
          color={isSciFi ? '#7dd3fc' : accentColor || '#fde047'}
          intensity={0}
          distance={96}
        />
      )}
    </group>
  );
};

const _roadTmpObj = new THREE.Object3D();
const _roadTmpColor = new THREE.Color();

interface SettlementRoadNetwork3DProps {
  townHallLevel: number;
  plazaRadius: number;
  builtWorkplaceKeys?: ReadonlyArray<string>;
  extraBuildingAnchors?: ReadonlyArray<SettlementBuildingAnchor>;
  isSciFi: boolean;
  worldOrigin: [number, number];
  worldGroundY: number;
  worldScale: number;
  getTerrainHeight?: (x: number, z: number) => number;
  graphicsQuality?: GraphicsQualityMode;
}

/**
 * شبکه واقعی جاده، چهار خیابان اصلی شعاعی، حلقه کوچه پیرامونی سنگ‌فرش با جدول سنگی
 * و کوچه‌های فرعی متصل به کارگاه‌ها در قالب حداکثر ۲ InstancedMesh (کاملاً بهینه برای موبایل).
 */
const SettlementRoadNetwork3D: React.FC<SettlementRoadNetwork3DProps> = React.memo(
  ({
    townHallLevel,
    plazaRadius,
    builtWorkplaceKeys,
    extraBuildingAnchors,
    isSciFi,
    worldOrigin,
    worldGroundY,
    worldScale,
    getTerrainHeight,
    graphicsQuality = 'high',
  }) => {
    const roadMeshRef = useRef<THREE.InstancedMesh | null>(null);
    const curbMeshRef = useRef<THREE.InstancedMesh | null>(null);

    const layout = useMemo(
      () =>
        computeSettlementRoadNetworkLayout(townHallLevel, {
          plazaRadius,
          builtWorkplaceKeys,
          extraAnchors: extraBuildingAnchors?.map((a, idx) => ({
            id: `b_${idx}`,
            x: a.x,
            z: a.z,
          })),
          maxSegmentLength: 1.15,
          surfaceOffset: 0.06,
        }),
      [townHallLevel, plazaRadius, builtWorkplaceKeys, extraBuildingAnchors],
    );

    const resources = useMemo(() => {
      const roadGeo = new THREE.BoxGeometry(1, 0.04, 1);
      const curbGeo = new THREE.BoxGeometry(1, 1, 1);
      const roadMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: isSciFi ? 0.8 : 0.96,
        metalness: isSciFi ? 0.1 : 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const curbMat = new THREE.MeshStandardMaterial({
        color: isSciFi ? '#64748b' : '#8b8378',
        roughness: 0.94,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      return { roadGeo, curbGeo, roadMat, curbMat };
    }, [isSciFi]);

    useEffect(() => {
      applyProceduralPbrMapsToMaterial(resources.roadMat, 'road_cobblestone', graphicsQuality, {
        applyAlbedoMap: true,
        applyRoughnessMap: true,
        applyNormalMap: true,
      });
      applyProceduralPbrMapsToMaterial(resources.curbMat, 'building_adobe_stone', graphicsQuality, {
        applyAlbedoMap: true,
        applyRoughnessMap: true,
        applyNormalMap: true,
      });
    }, [resources, graphicsQuality]);

    useEffect(() => {
      return () => {
        resources.roadGeo.dispose();
        resources.curbGeo.dispose();
        resources.roadMat.dispose();
        resources.curbMat.dispose();
      };
    }, [resources]);

    useLayoutEffect(() => {
      const roadMesh = roadMeshRef.current;
      if (roadMesh) {
        const segs = layout.roadSegments;
        for (let i = 0; i < segs.length; i += 1) {
          const seg = segs[i];
          const surfY = sampleRoadTileSurfaceY(
            getTerrainHeight,
            worldOrigin[0],
            worldOrigin[1],
            worldGroundY,
            worldScale,
            seg.x,
            seg.z,
            layout.surfaceOffset,
          );
          _roadTmpObj.position.set(seg.x, surfY, seg.z);
          _roadTmpObj.rotation.set(0, seg.rotationY, 0);
          _roadTmpObj.scale.set(seg.length, 1, seg.width);
          _roadTmpObj.updateMatrix();
          roadMesh.setMatrixAt(i, _roadTmpObj.matrix);

          if (isSciFi) {
            if (seg.kind === 'cardinal_avenue') _roadTmpColor.set('#9aa5b4');
            else if (seg.kind === 'plaza_ring') _roadTmpColor.set('#aab5c4');
            else if (seg.kind === 'ring_alley') _roadTmpColor.set('#8d99a8');
            else _roadTmpColor.set('#7f8c9c');
          } else {
            if (seg.kind === 'cardinal_avenue') _roadTmpColor.set('#c4b49a');
            else if (seg.kind === 'plaza_ring') _roadTmpColor.set('#cbbba0');
            else if (seg.kind === 'ring_alley') _roadTmpColor.set('#b7a68d');
            else _roadTmpColor.set('#ab9a82');
          }
          roadMesh.setColorAt(i, _roadTmpColor);
        }
        roadMesh.count = segs.length;
        roadMesh.instanceMatrix.needsUpdate = true;
        if (roadMesh.instanceColor) roadMesh.instanceColor.needsUpdate = true;
      }

      const curbMesh = curbMeshRef.current;
      if (curbMesh) {
        const curbs = layout.curbSegments;
        for (let i = 0; i < curbs.length; i += 1) {
          const curb = curbs[i];
          const surfY = sampleRoadTileSurfaceY(
            getTerrainHeight,
            worldOrigin[0],
            worldOrigin[1],
            worldGroundY,
            worldScale,
            curb.x,
            curb.z,
            layout.surfaceOffset + curb.height * 0.35,
          );
          _roadTmpObj.position.set(curb.x, surfY, curb.z);
          _roadTmpObj.rotation.set(0, curb.rotationY, 0);
          _roadTmpObj.scale.set(curb.length, curb.height, curb.width);
          _roadTmpObj.updateMatrix();
          curbMesh.setMatrixAt(i, _roadTmpObj.matrix);
        }
        curbMesh.count = curbs.length;
        curbMesh.instanceMatrix.needsUpdate = true;
      }
    }, [layout, getTerrainHeight, worldOrigin, worldGroundY, worldScale, isSciFi]);

    return (
      <group name="settlement_road_network">
        {layout.roadSegments.length > 0 && (
          <instancedMesh
            key={`roads_${layout.roadSegments.length}`}
            ref={roadMeshRef}
            args={[resources.roadGeo, resources.roadMat, layout.roadSegments.length]}
            receiveShadow
            renderOrder={1}
          />
        )}
        {layout.curbSegments.length > 0 && (
          <instancedMesh
            key={`curbs_${layout.curbSegments.length}`}
            ref={curbMeshRef}
            args={[resources.curbGeo, resources.curbMat, layout.curbSegments.length]}
            receiveShadow
            renderOrder={2}
          />
        )}
      </group>
    );
  },
);
SettlementRoadNetwork3D.displayName = 'SettlementRoadNetwork3D';

/**
 * نمایش پایگاه تکامل‌یابنده بازیکن با ارگ مرکزی GLB (باستانی یا علمی/سایبورگ)
 * با مقیاس متناسب با درخت‌ها و کاراکترها و حلقه منظم خانه‌های روستایی، انبارها، فانوس‌ها و مزارع پیرامون ارگ
 * به همراه انیمیشن رشد ملایم و افکت ذرات نوری هنگام ارتقای سطح دهکده
 */
export const PlayerSettlement3D: React.FC<PlayerSettlement3DProps> = ({
  planetId,
  playerLevel,
  houseUpgradeLevel = 1,
  extraBuildingAnchors,
  civilizationName,
  seedSkin,
  race,
  prefersReducedMotion = false,
  nightIntensity = 0,
  focusTargetRef,
  worldOrigin = [0, 600],
  worldGroundY = 0,
  worldScale = 10,
  getTerrainHeight,
  graphicsQuality = 'high',
  language = 'fa',
  townHallLevel,
  onSelectTownHall,
  builtWorkplaceKeys,
}) => {
  const safeLevel = Math.max(1, Math.floor(playerLevel || 1));
  const safeHouseLevel = Math.max(1, Math.floor(houseUpgradeLevel || 1));
  const safeTownHallLevel = Math.max(1, Math.floor(townHallLevel ?? safeLevel));
  const tier = resolveSettlementTier(safeLevel);
  const isSciFi = useMemo(() => isSciFiCivilization(seedSkin, race), [seedSkin, race]);
  const plazaTexture = useMemo(() => createWarmCobblestonePlazaTexture(isSciFi), [isSciFi]);

  useEffect(() => {
    return () => {
      plazaTexture?.dispose();
    };
  }, [plazaTexture]);

  // مقیاس پایه ثابت در سطح ۱ تا رشد تالار کاملاً پیوسته و روان باشد
  const baseLocalSpan = getCitadelTargetWorldSpan(1) / Math.max(0.001, worldScale);
  const targetLocalSpan = getCitadelTargetWorldSpan(safeLevel) / Math.max(0.001, worldScale);
  const targetCitadelRatio = targetLocalSpan / Math.max(0.001, baseLocalSpan);
  const baseApronRadius = baseLocalSpan * 0.56;
  const targetMaturityScale = getBuildingMaturityScale(safeLevel);

  const settlementRootRef = useRef<THREE.Group | null>(null);
  const citadelAnimGroupRef = useRef<THREE.Group | null>(null);
  const apronMeshRef = useRef<THREE.Mesh | null>(null);
  const plinthMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const apronMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const badgeGroupRef = useRef<THREE.Group | null>(null);

  useEffect(() => {
    applyProceduralPbrMapsToMaterial(plinthMatRef.current, 'building_adobe_stone', graphicsQuality, {
      applyAlbedoMap: true,
      applyRoughnessMap: true,
      applyNormalMap: true,
    });
    applyProceduralPbrMapsToMaterial(apronMatRef.current, 'road_cobblestone', graphicsQuality, {
      applyAlbedoMap: !plazaTexture,
      applyRoughnessMap: true,
      applyNormalMap: true,
    });
  }, [graphicsQuality, plazaTexture, isSciFi]);
  const livingCityHostRef = useRef<THREE.Group | null>(null);
  const livingCityGroupRef = useRef<THREE.Group | null>(null);
  const cityDistrictsHostRef = useRef<THREE.Group | null>(null);
  const cityDistrictsGroupRef = useRef<THREE.Group | null>(null);
  const cityDistrictCullPoolsRef = useRef<
    Array<{ mesh: THREE.InstancedMesh; pool: InstancedCullingLayerHandle }>
  >([]);
  const cityDayNightLightRef = useRef<THREE.PointLight | null>(null);
  const lastCityLightColorRef = useRef<string>('');

  const cottageGroupRefs = useRef<Record<string, THREE.Group | null>>({});
  const warehouseGroupRefs = useRef<Record<string, THREE.Group | null>>({});
  const farmGroupRefs = useRef<Record<string, THREE.Group | null>>({});
  const lanternGroupRefs = useRef<Record<string, THREE.Group | null>>({});

  const [baseModelHeight, setBaseModelHeight] = useState<number>(1.35);
  const [upgradeTriggerVersion, setUpgradeTriggerVersion] = useState(0);
  const [activeThermalPresetId, setActiveThermalPresetId] = useState<ThermalPresetId>(
    () => resolveInitialThermalProfile().presetId,
  );
  const thermalPresetRef = useRef<ThermalPresetId>(activeThermalPresetId);
  thermalPresetRef.current = activeThermalPresetId;

  const chunkStreamingRef = useRef<WorldChunkStreamingController | null>(null);
  if (!chunkStreamingRef.current) {
    chunkStreamingRef.current = createWorldChunkStreamingController({
      presetId: activeThermalPresetId,
      worldRadiusChunks: 12,
    });
  }

  const safeWorldScaleForChunk = Math.max(0.001, worldScale || 10);
  const settlementChunkCoord = useMemo(
    () =>
      worldPosToChunkCoord(
        worldOrigin[0] / safeWorldScaleForChunk,
        worldOrigin[1] / safeWorldScaleForChunk,
        32,
      ),
    [worldOrigin, safeWorldScaleForChunk],
  );

  useEffect(() => {
    chunkStreamingRef.current?.setThermalPreset(activeThermalPresetId);
  }, [activeThermalPresetId]);

  useEffect(() => {
    return () => {
      chunkStreamingRef.current?.disposeAll();
      chunkStreamingRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleThermalChange = (event: Event) => {
      const customEvent = event as CustomEvent<ThermalPresetId | undefined>;
      const detail = customEvent?.detail;
      const nextPreset = isThermalPresetId(detail)
        ? detail
        : resolveInitialThermalProfile().presetId;
      thermalPresetRef.current = nextPreset;
      chunkStreamingRef.current?.setThermalPreset(nextPreset);
      setActiveThermalPresetId(nextPreset);
    };
    window.addEventListener(THERMAL_PROFILE_CHANGE_EVENT, handleThermalChange);
    return () => {
      window.removeEventListener(THERMAL_PROFILE_CHANGE_EVENT, handleThermalChange);
    };
  }, []);

  const prevPlanetIdRef = useRef<string | undefined>(planetId);
  const prevLevelRef = useRef<number>(safeLevel);
  const prevHouseLevelRef = useRef<number>(safeHouseLevel);
  const prevTownHallLevelRef = useRef<number>(safeTownHallLevel);
  const townHallHoveredRef = useRef<boolean>(false);
  const townHallHoverRingRef = useRef<THREE.Mesh | null>(null);
  const townHallHoverOpacityRef = useRef<number>(0);
  const townHallPointerDownRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    return () => {
      if (townHallHoveredRef.current && typeof document !== 'undefined') {
        document.body.style.cursor = 'auto';
        townHallHoveredRef.current = false;
      }
    };
  }, []);
  const currentCitadelRatioRef = useRef<number>(targetCitadelRatio);
  const currentApronRatioRef = useRef<number>(targetCitadelRatio);
  const currentMaturityRef = useRef<number>(targetMaturityScale);

  const upgradeAnimRef = useRef<SettlementUpgradeAnimState>({
    active: false,
    elapsed: 0,
    duration: 2.75,
    isMajor: true,
    fromCitadelRatio: targetCitadelRatio,
    toCitadelRatio: targetCitadelRatio,
    fromMaturity: targetMaturityScale,
    toMaturity: targetMaturityScale,
    newlyUnlockedIds: new Set<string>(),
  });

  const handleTownHallHeightComputed = useCallback((computedHeight: number) => {
    const nextHeight =
      Number.isFinite(computedHeight) && computedHeight > 0.1
        ? computedHeight
        : 1.35;
    setBaseModelHeight((prev) => (Math.abs(prev - nextHeight) > 0.03 ? nextHeight : prev));
  }, []);

  const sampleLocalGroundY = useCallback(
    (lx: number, lz: number, clampToPlateau = true): number => {
      if (!getTerrainHeight) return 0;
      const wx = worldOrigin[0] + lx * worldScale;
      const wz = worldOrigin[1] + lz * worldScale;
      const terrainWorldY = getTerrainHeight(wx, wz);
      const localY = (terrainWorldY - worldGroundY) / Math.max(0.001, worldScale);
      return clampToPlateau ? Math.max(0, localY) : localY;
    },
    [getTerrainHeight, worldOrigin, worldGroundY, worldScale],
  );

  // قفل دقیق کف ارگ مرکزی روی بیشینه ارتفاع شیب زمین + کرسی سنگی پیوسته
  const townHallFoundation = useMemo(
    () =>
      computeBuildingTerraceFoundation(
        getTerrainHeight,
        worldOrigin[0],
        worldOrigin[1],
        Math.max(1.2, baseApronRadius * 0.9) * Math.max(0.001, worldScale),
        {
          floorMargin: 0.08,
          plinthDepthMargin: 0.45,
          sampleCount: 8,
          referenceWorldY: worldGroundY,
          localScale: Math.max(0.001, worldScale),
        },
      ),
    [getTerrainHeight, worldOrigin, worldGroundY, worldScale, baseApronRadius],
  );
  const groundLocalY = useMemo(
    () => Math.max(0, townHallFoundation.floorY),
    [townHallFoundation.floorY],
  );
  const sampleBuildingTerrace = useCallback(
    (lx: number, lz: number, localFootprint: number) => {
      const safeScale = Math.max(0.001, worldScale);
      const sample = computeBuildingTerraceFoundation(
        getTerrainHeight,
        worldOrigin[0] + lx * safeScale,
        worldOrigin[1] + lz * safeScale,
        localFootprint * safeScale,
        {
          floorMargin: 0.08,
          plinthDepthMargin: 0.45,
          sampleCount: 8,
          referenceWorldY: worldGroundY,
          localScale: safeScale,
        },
      );
      const floorY = Math.max(0, sample.floorY);
      const plinthHeight = Math.max(0.45, sample.plinthHeight + Math.max(0, floorY - sample.floorY));
      return { floorY, plinthHeight };
    },
    [getTerrainHeight, worldOrigin, worldGroundY, worldScale],
  );

  const livingCityPopulation = safeLevel * 120 + safeHouseLevel * 65;
  const livingCityRadius = 9.5;
  const settlementRadius = livingCityRadius;
  const cityLevel = safeLevel;
  const currentCitadelApronRadius = targetLocalSpan * 0.56;
  const natureSeed = useMemo(
    () => computeSettlementNatureSeed(planetId, seedSkin?.id),
    [planetId, seedSkin?.id],
  );

  const rawCityDistrictLayout = useMemo<ScalableCityDistrictLayout>(
    () =>
      computeScalableCityDistrictLayout({
        cityLevel,
        population: livingCityPopulation,
        settlementRadius,
        innerClearRadius: settlementRadius * 0.44,
        seed: natureSeed,
      }),
    [cityLevel, livingCityPopulation, settlementRadius, natureSeed],
  );

  const builtPlayerStructuresCount = extraBuildingAnchors?.length ?? 0;
  const ambientDistrictHouseCap = useMemo(
    () => resolveGradualAmbientDistrictHouseCap(safeTownHallLevel, builtPlayerStructuresCount),
    [safeTownHallLevel, builtPlayerStructuresCount],
  );

  const cityDistrictLayout = useMemo<ScalableCityDistrictLayout>(() => {
    const sampledHouses = selectEvenlyDistributedItems(
      rawCityDistrictLayout.houses,
      ambientDistrictHouseCap,
    );
    const gradualWalls =
      safeTownHallLevel >= 4 ? rawCityDistrictLayout.wallSegments : [];
    return {
      eraTier: rawCityDistrictLayout.eraTier,
      houseCount: sampledHouses.length,
      houses: sampledHouses,
      wallSegments: gradualWalls,
    };
  }, [rawCityDistrictLayout, ambientDistrictHouseCap, safeTownHallLevel]);

  // چیدمان شهری بدون هم‌پوشانی با لیست اشغال فضایی قطعی، حفظ کریدورهای ۴ جاده اصلی و جهت‌گیری تمیز به سمت خیابان یا میدان مرکزی
  const plannedSettlementLayout = useMemo(() => {
    const wallInfo = extractWallGeometryInfo(
      cityDistrictLayout.wallSegments,
      cityDistrictLayout.eraTier,
      settlementRadius,
    );

    const centralPlazaRadius = Math.max(
      DEFAULT_URBAN_LAYOUT_CONSTRAINTS.centralPlazaRadius,
      currentCitadelApronRadius * 1.02,
    );

    const urbanConstraints: UrbanLayoutConstraints = {
      ...DEFAULT_URBAN_LAYOUT_CONSTRAINTS,
      centralPlazaRadius,
      perimeterWallRadius: Math.min(settlementRadius, wallInfo.perimeterWallRadius),
    };

    const registry = new UrbanSpatialOccupancyRegistry(
      urbanConstraints,
      wallInfo.curtainObstacles,
    );

    // 1. ثبت تالار مرکزی (Town Hall) در مرکز میدان
    const townHallSpec = URBAN_FOOTPRINT_SPECS.town_hall;
    registry.registerOccupied({
      id: 'town_hall_central',
      type: 'town_hall',
      x: 0,
      z: 0,
      radius: Math.max(townHallSpec.radius, currentCitadelApronRadius * 0.94),
      clearanceMargin: townHallSpec.clearanceMargin,
    });

    // 2. ثبت برج‌های دیوار پیرامونی به عنوان مانع فضایی
    const towerSpec = URBAN_FOOTPRINT_SPECS.wall_tower;
    for (let i = 0; i < wallInfo.towers.length; i += 1) {
      const t = wallInfo.towers[i];
      const tx = Number.isFinite(t.x) ? t.x : 0;
      const tz = Number.isFinite(t.z) ? t.z : 0;
      const radiusScale = Number.isFinite(t.length) && t.length > 0 ? t.length : 0.8;
      registry.registerOccupied({
        id: `settlement_wall_tower_${i}`,
        type: 'wall_tower',
        x: tx,
        z: tz,
        radius: Math.max(towerSpec.radius * 0.72, radiusScale * 0.56),
        clearanceMargin: towerSpec.clearanceMargin,
      });
    }

    // 3. ثبت لنگرهای احتمالی ساختمان‌های بیرونی برای جلوگیری از تداخل
    if (extraBuildingAnchors && extraBuildingAnchors.length > 0) {
      const extraSpec = URBAN_FOOTPRINT_SPECS.house;
      for (let i = 0; i < extraBuildingAnchors.length; i += 1) {
        const anchor = extraBuildingAnchors[i];
        if (!Number.isFinite(anchor.x) || !Number.isFinite(anchor.z)) continue;
        registry.registerOccupied(
          {
            id: `extra_anchor_${i}`,
            type: 'house',
            x: anchor.x,
            z: anchor.z,
            radius: extraSpec.radius,
            clearanceMargin: extraSpec.clearanceMargin,
          },
          true,
        );
      }
    }

    // 4. جانمایی بناهای شاخص ناحیه‌ای: در Lv.1 تا Lv.3 پیش‌ساخته‌ها مخفی می‌مانند تا بناهای خود بازیکن به چشم بیایند
    const functionalTierLevel = Math.min(MAX_BUILDING_LEVEL, cityLevel);
    const houseTierLevel = Math.min(MAX_BUILDING_LEVEL, safeHouseLevel);
    const placedWarehouses: Array<
      RingPropSpec & {
        y: number;
        plinthHeight: number;
        buildingType: UrbanFootprintType;
        tierBuildingType: string;
      }
    > = [];
    const maxOuterWarehouses =
      safeTownHallLevel <= 3 ? 0 : safeTownHallLevel === 4 ? 3 : SETTLEMENT_OUTER_WAREHOUSES.length;
    if (maxOuterWarehouses > 0) {
      for (let i = 0; i < SETTLEMENT_OUTER_WAREHOUSES.length && placedWarehouses.length < maxOuterWarehouses; i += 1) {
        const spec = SETTLEMENT_OUTER_WAREHOUSES[i];
        if (spec.minTier > tier) continue;
        // academy_east (گنبد آبی) فقط از سطح ۴ خانه اصلی به بعد نمایش داده می‌شود
        const minTownHallForWarehouse =
          spec.id === 'academy_east' ? 4 : spec.minTier >= 2 ? 4 : 4;
        if (safeTownHallLevel < minTownHallForWarehouse) continue;
        const bType: UrbanFootprintType = spec.buildingType ?? 'market';
        const tierType = spec.tierBuildingType ?? bType;
        const tierSpec = getBuildingTierSpec(tierType, functionalTierLevel);
        const fpSpec = URBAN_FOOTPRINT_SPECS[bType];
        const placed = registry.tryPlaceCandidate({
          id: spec.id,
          type: bType,
          x: spec.x,
          z: spec.z,
          radius: fpSpec.radius * spec.scale * tierSpec.visualFootprintScale,
          clearanceMargin: fpSpec.clearanceMargin,
          lockQuadrant: true,
          maxShiftAttempts: 8,
        });
        if (!placed.accepted) continue;
        const terrace = sampleBuildingTerrace(placed.x, placed.z, 0.85 * spec.scale);
        placedWarehouses.push({
          ...spec,
          buildingType: bType,
          tierBuildingType: tierType,
          x: placed.x,
          z: placed.z,
          rotationY: computeRoadOrPlazaFacingYaw(placed.x, placed.z, centralPlazaRadius),
          y: terrace.floorY,
          plinthHeight: terrace.plinthHeight,
        });
      }
    }

    // 5. جانمایی خانه‌های مسکونی در ربع‌های داخلی: رشد کاملاً پلکانی متناسب با سطح خانه اصلی
    const placedCottages: Array<
      RingPropSpec & { y: number; plinthHeight: number; tierBuildingType: string }
    > = [];
    const houseSpec = URBAN_FOOTPRINT_SPECS.house;
    const maxOuterCottages =
      safeTownHallLevel <= 2
        ? 0
        : safeTownHallLevel === 3
          ? 2
          : safeTownHallLevel === 4
            ? 6
            : SETTLEMENT_OUTER_COTTAGES.length;
    if (maxOuterCottages > 0) {
      for (let i = 0; i < SETTLEMENT_OUTER_COTTAGES.length && placedCottages.length < maxOuterCottages; i += 1) {
        const spec = SETTLEMENT_OUTER_COTTAGES[i];
        if (spec.minTier > tier) continue;
        const minTownHallForCottage =
          spec.minTier >= 3 ? 4 : spec.minTier >= 2 ? 3 : 3;
        if (safeTownHallLevel < minTownHallForCottage) continue;
        const tierType = spec.tierBuildingType ?? 'house';
        const tierSpec = getBuildingTierSpec(tierType, houseTierLevel);
        const placed = registry.tryPlaceCandidate({
          id: spec.id,
          type: 'house',
          x: spec.x,
          z: spec.z,
          radius: houseSpec.radius * spec.scale * tierSpec.visualFootprintScale,
          clearanceMargin: houseSpec.clearanceMargin,
          enforcePlotDedupe: true,
          lockQuadrant: true,
          maxShiftAttempts: 8,
        });
        if (!placed.accepted) continue;
        const terrace = sampleBuildingTerrace(placed.x, placed.z, 0.65 * spec.scale);
        placedCottages.push({
          ...spec,
          tierBuildingType: tierType,
          x: placed.x,
          z: placed.z,
          rotationY: computeRoadOrPlazaFacingYaw(placed.x, placed.z, centralPlazaRadius),
          y: terrace.floorY,
          plinthHeight: terrace.plinthHeight,
        });
      }
    }

    // 6. جانمایی مزارع پیش‌ساخته در حاشیه بیرونی: در Lv.1 تا Lv.3 کاملاً خلوت تا بازیکن خودش مزرعه بسازد
    const placedFarms: Array<RingPropSpec & { y: number }> = [];
    const farmSpec = URBAN_FOOTPRINT_SPECS.farm;
    const farmTierSpec = getBuildingTierSpec('farm', functionalTierLevel);
    const maxOuterFarms =
      safeTownHallLevel <= 3 ? 0 : safeTownHallLevel === 4 ? 2 : SETTLEMENT_OUTER_FARMS.length;
    if (maxOuterFarms > 0) {
      for (let i = 0; i < SETTLEMENT_OUTER_FARMS.length && placedFarms.length < maxOuterFarms; i += 1) {
        const spec = SETTLEMENT_OUTER_FARMS[i];
        if (spec.minTier > tier) continue;
        const placed = registry.tryPlaceCandidate({
          id: spec.id,
          type: 'farm',
          x: spec.x,
          z: spec.z,
          radius: farmSpec.radius * spec.scale * farmTierSpec.visualFootprintScale,
          clearanceMargin: farmSpec.clearanceMargin,
          lockQuadrant: true,
          maxShiftAttempts: 6,
        });
        if (!placed.accepted) continue;
        placedFarms.push({
          ...spec,
          x: placed.x,
          z: placed.z,
          rotationY: computeRoadOrPlazaFacingYaw(placed.x, placed.z, centralPlazaRadius),
          y: sampleLocalGroundY(placed.x, placed.z, false),
        });
      }
    }

    // 7. جانمایی فانوس‌های حاشیه خیابان و میدان بدون تداخل با بناها (در سطح ۱ کاملاً خلوت)
    const rawLanternSpots =
      safeTownHallLevel <= 1
        ? []
        : graphicsQuality === 'medium'
          ? SETTLEMENT_LANTERN_SPOTS.filter((l) => l.ring === 'inner')
          : SETTLEMENT_LANTERN_SPOTS;
    const placedLanterns: Array<{ id: string; x: number; y: number; z: number; ring: 'inner' | 'outer' }> = [];
    const lanternSpec = URBAN_FOOTPRINT_SPECS.lantern;
    for (let i = 0; i < rawLanternSpots.length; i += 1) {
      const spot = rawLanternSpots[i];
      const placed = registry.tryPlaceCandidate({
        id: spot.id,
        type: 'lantern',
        x: spot.x,
        z: spot.z,
        radius: lanternSpec.radius,
        clearanceMargin: lanternSpec.clearanceMargin,
        allowRoadside: true,
        lockQuadrant: true,
        maxShiftAttempts: 2,
        shiftStep: 0.32,
      });
      if (!placed.accepted) continue;
      placedLanterns.push({
        ...spot,
        x: placed.x,
        z: placed.z,
        y: sampleLocalGroundY(placed.x, placed.z, true),
      });
    }

    const preOccupied: OccupiedFootprint[] = [...registry.getOccupied()];

    return {
      visibleCottages: placedCottages,
      visibleWarehouses: placedWarehouses,
      visibleFarms: placedFarms,
      visibleLanterns: placedLanterns,
      preOccupied,
      urbanConstraints,
    };
  }, [
    cityDistrictLayout,
    settlementRadius,
    currentCitadelApronRadius,
    extraBuildingAnchors,
    tier,
    cityLevel,
    safeHouseLevel,
    safeTownHallLevel,
    graphicsQuality,
    sampleLocalGroundY,
    sampleBuildingTerrace,
  ]);

  const {
    visibleCottages,
    visibleWarehouses,
    visibleFarms,
    visibleLanterns,
    preOccupied,
    urbanConstraints,
  } = plannedSettlementLayout;

  // همگام‌سازی اولیه مقیاس‌ها پیش از نخستین رندر تا هیچ پرش تک‌فریمی رخ ندهد
  useLayoutEffect(() => {
    const r = currentCitadelRatioRef.current;
    if (citadelAnimGroupRef.current) {
      citadelAnimGroupRef.current.scale.set(r, r, r);
    }
    if (apronMeshRef.current) {
      const ar = currentApronRatioRef.current;
      apronMeshRef.current.scale.set(ar, 1, ar);
    }
    if (badgeGroupRef.current) {
      badgeGroupRef.current.position.y = groundLocalY + baseModelHeight * r + 0.85;
    }
    const mat = currentMaturityRef.current;
    for (let i = 0; i < visibleCottages.length; i += 1) {
      const c = visibleCottages[i];
      if (!upgradeAnimRef.current.newlyUnlockedIds.has(c.id)) {
        cottageGroupRefs.current[c.id]?.scale.setScalar(c.scale * mat);
      }
    }
    for (let i = 0; i < visibleWarehouses.length; i += 1) {
      const w = visibleWarehouses[i];
      if (!upgradeAnimRef.current.newlyUnlockedIds.has(w.id)) {
        warehouseGroupRefs.current[w.id]?.scale.setScalar(w.scale * mat);
      }
    }
    for (let i = 0; i < visibleFarms.length; i += 1) {
      const f = visibleFarms[i];
      if (!upgradeAnimRef.current.newlyUnlockedIds.has(f.id)) {
        farmGroupRefs.current[f.id]?.scale.setScalar(f.scale);
      }
    }
  }, [groundLocalY, baseModelHeight, visibleCottages, visibleWarehouses, visibleFarms]);

  // تشخیص ارتقای سطح دهکده (یا ارتقای مسکن) به صورت هم‌زمان پیش از رندر فریم جدید
  useLayoutEffect(() => {
    if (planetId !== prevPlanetIdRef.current) {
      prevPlanetIdRef.current = planetId;
      prevLevelRef.current = safeLevel;
      prevHouseLevelRef.current = safeHouseLevel;
      prevTownHallLevelRef.current = safeTownHallLevel;
      currentCitadelRatioRef.current = targetCitadelRatio;
      currentApronRatioRef.current = targetCitadelRatio;
      currentMaturityRef.current = targetMaturityScale;
      upgradeAnimRef.current.active = false;
      upgradeAnimRef.current.newlyUnlockedIds.clear();
      if (citadelAnimGroupRef.current) {
        citadelAnimGroupRef.current.scale.setScalar(targetCitadelRatio);
      }
      if (apronMeshRef.current) {
        apronMeshRef.current.scale.set(targetCitadelRatio, 1, targetCitadelRatio);
      }
      return;
    }

    const levelUp = safeLevel > prevLevelRef.current;
    const houseUp = safeHouseLevel > prevHouseLevelRef.current;
    const townHallUp = safeTownHallLevel > prevTownHallLevelRef.current;

    if (levelUp || houseUp || townHallUp) {
      const prevTier = resolveSettlementTier(prevLevelRef.current);
      const nextTier = resolveSettlementTier(safeLevel);
      const unlocked = new Set<string>();
      if (nextTier > prevTier) {
        SETTLEMENT_OUTER_COTTAGES.forEach((c) => {
          if (c.minTier > prevTier && c.minTier <= nextTier) unlocked.add(c.id);
        });
        SETTLEMENT_OUTER_WAREHOUSES.forEach((w) => {
          if (w.minTier > prevTier && w.minTier <= nextTier) unlocked.add(w.id);
        });
        SETTLEMENT_OUTER_FARMS.forEach((f) => {
          if (f.minTier > prevTier && f.minTier <= nextTier) unlocked.add(f.id);
        });
      }

      // ساختمان‌های تازه بازشده در Tier جدید از مقیاس ۰.۰۱ آغاز شوند تا با انیمیشن رشد از زمین بالا بیایند
      unlocked.forEach((id) => {
        cottageGroupRefs.current[id]?.scale.setScalar(0.01);
        warehouseGroupRefs.current[id]?.scale.setScalar(0.01);
        farmGroupRefs.current[id]?.scale.setScalar(0.01);
      });

      upgradeAnimRef.current = {
        active: true,
        elapsed: 0,
        duration: levelUp ? 2.75 : 2.15,
        isMajor: levelUp,
        fromCitadelRatio: currentCitadelRatioRef.current,
        toCitadelRatio: targetCitadelRatio,
        fromMaturity: currentMaturityRef.current,
        toMaturity: targetMaturityScale,
        newlyUnlockedIds: unlocked,
      };
      setUpgradeTriggerVersion((v) => v + 1);
    } else if (safeLevel < prevLevelRef.current) {
      // همگام‌سازی فوری در صورت بازنشانی یا بارگذاری ذخیره با سطح کمتر
      currentCitadelRatioRef.current = targetCitadelRatio;
      currentApronRatioRef.current = targetCitadelRatio;
      currentMaturityRef.current = targetMaturityScale;
      upgradeAnimRef.current.active = false;
      if (citadelAnimGroupRef.current) {
        citadelAnimGroupRef.current.scale.setScalar(targetCitadelRatio);
      }
      if (apronMeshRef.current) {
        apronMeshRef.current.scale.set(targetCitadelRatio, 1, targetCitadelRatio);
      }
    }

    prevLevelRef.current = safeLevel;
    prevHouseLevelRef.current = safeHouseLevel;
    prevTownHallLevelRef.current = safeTownHallLevel;
  }, [
    planetId,
    safeLevel,
    safeHouseLevel,
    safeTownHallLevel,
    targetCitadelRatio,
    targetMaturityScale,
  ]);

  // فهرست مختصات تمام ساختمان‌های اطراف برای انتشار یکپارچه ذرات نوری
  const allBuildingAnchors = useMemo<SettlementBuildingAnchor[]>(() => {
    const list: SettlementBuildingAnchor[] = [];
    for (let i = 0; i < visibleCottages.length; i += 1) {
      list.push({ x: visibleCottages[i].x, y: visibleCottages[i].y, z: visibleCottages[i].z });
    }
    for (let i = 0; i < visibleWarehouses.length; i += 1) {
      list.push({ x: visibleWarehouses[i].x, y: visibleWarehouses[i].y, z: visibleWarehouses[i].z });
    }
    for (let i = 0; i < visibleFarms.length; i += 1) {
      list.push({ x: visibleFarms[i].x, y: visibleFarms[i].y, z: visibleFarms[i].z });
    }
    if (extraBuildingAnchors && extraBuildingAnchors.length > 0) {
      for (let i = 0; i < extraBuildingAnchors.length; i += 1) {
        list.push(extraBuildingAnchors[i]);
      }
    }
    return list;
  }, [visibleCottages, visibleWarehouses, visibleFarms, extraBuildingAnchors]);

  const livingCityBuildingCount = allBuildingAnchors.length;
  const livingCityEfficiencyPercent = Math.min(100, 45 + safeLevel * 5 + safeHouseLevel * 4);
  const livingCityDaoAccentHex = seedSkin?.accentColor || (isSciFi ? '#38bdf8' : '#fbbf24');

  const livingCityProfile = useMemo<LivingCityProfile>(
    () =>
      computeLivingCityProfile({
        population: livingCityPopulation,
        buildingCount: livingCityBuildingCount,
        efficiencyPercent: livingCityEfficiencyPercent,
        cityRadius: livingCityRadius,
        daoAccentHex: livingCityDaoAccentHex,
      }),
    [
      livingCityPopulation,
      livingCityBuildingCount,
      livingCityEfficiencyPercent,
      livingCityRadius,
      livingCityDaoAccentHex,
    ],
  );
  const livingCityProfileRef = useRef<LivingCityProfile>(livingCityProfile);
  livingCityProfileRef.current = livingCityProfile;

  useEffect(() => {
    const host = livingCityHostRef.current;
    if (!host) return;
    if (safeTownHallLevel <= 1) {
      if (livingCityGroupRef.current) {
        const staleGroup = livingCityGroupRef.current;
        host.remove(staleGroup);
        livingCityGroupRef.current = null;
        disposeLivingCityDynamicsGroup(staleGroup);
      }
      return;
    }
    const builtGroup = buildLivingCityDynamicsGroup(livingCityProfileRef.current);
    // PlayerSettlement3D renders its own StylizedVillageWalkers3D and compact courtyard bollards,
    // so hide duplicate instanced walkers, bare orange caravan blocks, floating motes, and scattered road poles from the dynamics layer.
    const hiddenLayerNames = [
      'city_walkers_instanced',
      'city_walker_heads_instanced',
      'city_walker_shadows_instanced',
      'city_walker_features_instanced',
      'city_walker_tools_instanced',
      'city_caravans_instanced',
      'city_lantern_posts_instanced',
      'city_lanterns_instanced',
      'city_ambient_motes_instanced',
    ];
    for (let i = 0; i < hiddenLayerNames.length; i += 1) {
      const obj = builtGroup.getObjectByName(hiddenLayerNames[i]);
      if (obj) obj.visible = false;
    }
    host.add(builtGroup);
    livingCityGroupRef.current = builtGroup;
    return () => {
      host.remove(builtGroup);
      if (livingCityGroupRef.current === builtGroup) {
        livingCityGroupRef.current = null;
      }
      disposeLivingCityDynamicsGroup(builtGroup);
    };
  }, [
    safeTownHallLevel,
    livingCityProfile.cityRadius,
    livingCityProfile.walkerCount,
    livingCityProfile.caravanCount,
    livingCityProfile.cloudCount,
    livingCityProfile.lanternCount,
    livingCityProfile.ambientMoteCount,
    livingCityProfile.lanternAccentHex,
  ]);

  useEffect(() => {
    const host = cityDistrictsHostRef.current;
    if (!host) return;
    // در سطح ۱ خانه اصلی هیچ کلبه پیرامونی رندر نمی‌شود و در سطوح بالاتر سقف تدریجی اعمال می‌گردد
    if (safeTownHallLevel <= 1 || cityDistrictLayout.houses.length === 0) {
      if (cityDistrictCullPoolsRef.current.length > 0) {
        for (let i = 0; i < cityDistrictCullPoolsRef.current.length; i += 1) {
          cityDistrictCullPoolsRef.current[i].pool.dispose();
        }
        cityDistrictCullPoolsRef.current = [];
      }
      if (cityDistrictsGroupRef.current) {
        const staleGroup = cityDistrictsGroupRef.current;
        host.remove(staleGroup);
        cityDistrictsGroupRef.current = null;
        disposeScalableCityArchitectureGroup(staleGroup);
      }
      return;
    }
    const builtGroup = buildScalableCityDistrictsGroup(cityDistrictLayout, {
      preOccupied,
      constraints: urbanConstraints,
      orientHousesToRoadOrPlaza: true,
      maxBuildings: ambientDistrictHouseCap,
    });
    host.add(builtGroup);
    builtGroup.updateWorldMatrix(true, true);
    cityDistrictsGroupRef.current = builtGroup;

    // Register Lv.4-5 city district InstancedMeshes for zero-allocation frustum culling & shadow LOD
    const nextPools: Array<{ mesh: THREE.InstancedMesh; pool: InstancedCullingLayerHandle }> = [];
    for (let i = 0; i < builtGroup.children.length; i += 1) {
      const child = builtGroup.children[i] as THREE.InstancedMesh;
      if (child && child.isInstancedMesh && child.count > 0) {
        const pool = createInstancedCullingLayer(child.count, {
          defaultLocalRadius: 1.5,
          defaultFrustumPadding: 28,
          useParentWorldMatrix: true,
        });
        pool.captureFromMesh(child);
        nextPools.push({ mesh: child, pool });
      }
    }
    cityDistrictCullPoolsRef.current = nextPools;

    return () => {
      for (let i = 0; i < nextPools.length; i += 1) {
        nextPools[i].pool.dispose();
      }
      if (cityDistrictCullPoolsRef.current === nextPools) {
        cityDistrictCullPoolsRef.current = [];
      }
      host.remove(builtGroup);
      if (cityDistrictsGroupRef.current === builtGroup) {
        cityDistrictsGroupRef.current = null;
      }
      disposeScalableCityArchitectureGroup(builtGroup);
    };
  }, [cityDistrictLayout, preOccupied, urbanConstraints, safeTownHallLevel, ambientDistrictHouseCap]);

  // حلقه فریم‌به‌فریم: کنترل نمایش بر اساس فاصله + انیمیشن رشد ملایم ارگ و ساختمان‌های اطراف
  useFrame((state, delta) => {
    const { camera } = state;
    const fx = focusTargetRef ? focusTargetRef.current.x : camera.position.x;
    const fz = focusTargetRef ? focusTargetRef.current.z : camera.position.z;
    const distSq = (worldOrigin[0] - fx) ** 2 + (worldOrigin[1] - fz) ** 2;
    const maxSettlementDistSq = graphicsQuality === 'medium' ? 620 * 620 : 860 * 860;

    const chunkController = chunkStreamingRef.current;
    let settlementChunkLod: 'high' | 'medium' | 'low' | 'unloaded' = 'high';
    if (chunkController) {
      chunkController.updateFocus(
        fx / safeWorldScaleForChunk,
        fz / safeWorldScaleForChunk,
        { presetId: thermalPresetRef.current },
      );
      settlementChunkLod = chunkController.getChunkLod(
        settlementChunkCoord.cx,
        settlementChunkCoord.cz,
      );
    }

    const showRoot = distSq <= maxSettlementDistSq && settlementChunkLod !== 'unloaded';

    if (settlementRootRef.current && settlementRootRef.current.visible !== showRoot) {
      settlementRootRef.current.visible = showRoot;
    }
    if (cityDistrictsHostRef.current) {
      const showDistricts = showRoot && settlementChunkLod !== 'unloaded';
      if (cityDistrictsHostRef.current.visible !== showDistricts) {
        cityDistrictsHostRef.current.visible = showDistricts;
      }
      if (showDistricts && cityDistrictsGroupRef.current) {
        const cityShadowCfg =
          graphicsQuality === 'high' ? _CITY_SHADOW_LOD_HIGH : _CITY_SHADOW_LOD_OFF;
        applyGroupInstancedShadowLodInPlace(
          cityDistrictsGroupRef.current,
          camera.position.x,
          camera.position.y,
          camera.position.z,
          cityShadowCfg,
        );
        const pools = cityDistrictCullPoolsRef.current;
        for (let i = 0; i < pools.length; i += 1) {
          pools[i].pool.update(
            camera,
            pools[i].mesh,
            null,
            _CITY_DISTRICT_CULL_OPTS,
            cityShadowCfg,
          );
        }
      }
    }
    if (livingCityHostRef.current) {
      const showLivingCity =
        safeTownHallLevel >= 2 &&
        showRoot &&
        (settlementChunkLod === 'high' || settlementChunkLod === 'medium');
      if (livingCityHostRef.current.visible !== showLivingCity) {
        livingCityHostRef.current.visible = showLivingCity;
      }
    }
    if (!showRoot) {
      return;
    }

    const dt = Math.min(delta, 0.05);
    const anim = upgradeAnimRef.current;

    let citadelScaleXZ = targetCitadelRatio;
    let citadelScaleY = targetCitadelRatio;

    if (anim.active) {
      anim.elapsed += dt;
      const elapsed = anim.elapsed;

      if (prefersReducedMotion) {
        currentCitadelRatioRef.current = THREE.MathUtils.damp(
          currentCitadelRatioRef.current,
          anim.toCitadelRatio,
          5.5,
          dt,
        );
        currentApronRatioRef.current = THREE.MathUtils.damp(
          currentApronRatioRef.current,
          anim.toCitadelRatio,
          5.5,
          dt,
        );
        currentMaturityRef.current = THREE.MathUtils.damp(
          currentMaturityRef.current,
          anim.toMaturity,
          5.5,
          dt,
        );
        citadelScaleXZ = currentCitadelRatioRef.current;
        citadelScaleY = currentCitadelRatioRef.current;
      } else {
        // رشد ملایم و ارگانیک ارگ مرکزی با شکوفایی نرم و فرود آرام روی مقیاس جدید
        const growProgress = easeOutCubic(Math.min(1, elapsed / 1.35));
        const baseRatio = THREE.MathUtils.lerp(
          anim.fromCitadelRatio,
          anim.toCitadelRatio,
          growProgress,
        );
        const bloomP = Math.min(1, elapsed / 1.65);
        const bloomWave = Math.sin(bloomP * Math.PI) * Math.exp(-bloomP * 1.35);
        const xzBloom = anim.isMajor ? 0.055 : 0.032;
        const yBloom = anim.isMajor ? 0.1 : 0.055;

        citadelScaleXZ = baseRatio * (1 + bloomWave * xzBloom);
        citadelScaleY = baseRatio * (1 + bloomWave * yBloom);
        currentCitadelRatioRef.current = baseRatio;
        currentApronRatioRef.current = THREE.MathUtils.damp(
          currentApronRatioRef.current,
          baseRatio,
          5.2,
          dt,
        );
        currentMaturityRef.current = THREE.MathUtils.lerp(
          anim.fromMaturity,
          anim.toMaturity,
          growProgress,
        );
      }

      if (elapsed >= anim.duration) {
        anim.active = false;
        anim.newlyUnlockedIds.clear();
        currentCitadelRatioRef.current = anim.toCitadelRatio;
        currentApronRatioRef.current = anim.toCitadelRatio;
        currentMaturityRef.current = anim.toMaturity;
        citadelScaleXZ = anim.toCitadelRatio;
        citadelScaleY = anim.toCitadelRatio;
      }
    } else {
      // همگام‌سازی نرم در حالت عادی
      currentCitadelRatioRef.current = THREE.MathUtils.damp(
        currentCitadelRatioRef.current,
        targetCitadelRatio,
        6,
        dt,
      );
      currentApronRatioRef.current = THREE.MathUtils.damp(
        currentApronRatioRef.current,
        targetCitadelRatio,
        6,
        dt,
      );
      currentMaturityRef.current = THREE.MathUtils.damp(
        currentMaturityRef.current,
        targetMaturityScale,
        6,
        dt,
      );
      citadelScaleXZ = currentCitadelRatioRef.current;
      citadelScaleY = currentCitadelRatioRef.current;
    }

    if (citadelAnimGroupRef.current) {
      citadelAnimGroupRef.current.scale.set(citadelScaleXZ, citadelScaleY, citadelScaleXZ);
    }

    if (apronMeshRef.current) {
      const ar = currentApronRatioRef.current;
      apronMeshRef.current.scale.set(ar, 1, ar);
    }

    if (townHallHoverRingRef.current) {
      const targetOpacity = townHallHoveredRef.current ? 0.85 : 0;
      const nextOpacity = THREE.MathUtils.damp(
        townHallHoverOpacityRef.current,
        targetOpacity,
        10,
        dt,
      );
      townHallHoverOpacityRef.current = nextOpacity;
      const visible = nextOpacity > 0.02;
      if (townHallHoverRingRef.current.visible !== visible) {
        townHallHoverRingRef.current.visible = visible;
      }
      if (visible) {
        const pulse = prefersReducedMotion
          ? 1
          : 1 + Math.sin(state.clock.elapsedTime * 3.8) * 0.035;
        townHallHoverRingRef.current.scale.setScalar(pulse);
        const mat = townHallHoverRingRef.current
          .material as THREE.MeshBasicMaterial;
        mat.opacity = nextOpacity;
      }
    }

    if (badgeGroupRef.current) {
      badgeGroupRef.current.position.y = groundLocalY + baseModelHeight * citadelScaleY + 0.85;
    }

    // انیمیشن رشد موجی و ملایم برای ساختمان‌های اطراف بدون تخصیص حافظه در حلقه فریم
    const currentMaturity = currentMaturityRef.current;
    for (let i = 0; i < visibleCottages.length; i += 1) {
      const c = visibleCottages[i];
      applySettlementBuildingGrowth(
        c.id,
        cottageGroupRefs.current[c.id] ?? null,
        c.x,
        c.z,
        c.scale,
        true,
        anim,
        currentMaturity,
        prefersReducedMotion,
      );
    }
    for (let i = 0; i < visibleWarehouses.length; i += 1) {
      const w = visibleWarehouses[i];
      applySettlementBuildingGrowth(
        w.id,
        warehouseGroupRefs.current[w.id] ?? null,
        w.x,
        w.z,
        w.scale,
        true,
        anim,
        currentMaturity,
        prefersReducedMotion,
      );
    }
    for (let i = 0; i < visibleFarms.length; i += 1) {
      const f = visibleFarms[i];
      applySettlementBuildingGrowth(
        f.id,
        farmGroupRefs.current[f.id] ?? null,
        f.x,
        f.z,
        f.scale,
        false,
        anim,
        currentMaturity,
        prefersReducedMotion,
      );
    }
    for (let i = 0; i < visibleLanterns.length; i += 1) {
      const l = visibleLanterns[i];
      applySettlementBuildingGrowth(
        l.id,
        lanternGroupRefs.current[l.id] ?? null,
        l.x,
        l.z,
        1,
        false,
        anim,
        currentMaturity,
        prefersReducedMotion,
      );
    }

    if (livingCityGroupRef.current) {
      const elapsed = prefersReducedMotion ? 0 : state.clock.getElapsedTime();
      const safeWorldScale = Math.max(0.001, worldScale || 10);
      const localCamX = (fx - worldOrigin[0]) / safeWorldScale;
      const localCamZ = (fz - worldOrigin[1]) / safeWorldScale;
      const lightingState = updateLivingCityDynamicsGroup(
        livingCityGroupRef.current,
        livingCityProfileRef.current,
        elapsed,
        undefined,
        {
          presetId: thermalPresetRef.current,
          cameraX: localCamX,
          cameraZ: localCamZ,
        },
      );
      if (cityDayNightLightRef.current) {
        cityDayNightLightRef.current.intensity =
          0.35 + lightingState.sunIntensity * 0.45 + lightingState.lanternGlowIntensity * 0.35;
        if (lastCityLightColorRef.current !== lightingState.sunColorHex) {
          lastCityLightColorRef.current = lightingState.sunColorHex;
          cityDayNightLightRef.current.color.set(lightingState.sunColorHex);
        }
      }
    }
  });

  const badgeTitle = formatSettlementBadgeTitle(tier, civilizationName, safeLevel, language);
  const badgeDirection = getLanguageDirection(language);
  const currentVisualCitadelHeight = baseModelHeight * targetCitadelRatio;

  const badgeAccentBorder =
    tier === 3
      ? 'border-amber-400/80 shadow-[0_6px_22px_rgba(250,204,21,0.35)]'
      : tier === 2
        ? 'border-sky-400/75 shadow-[0_6px_20px_rgba(56,189,248,0.3)]'
        : 'border-emerald-400/70 shadow-[0_6px_18px_rgba(16,185,129,0.28)]';

  const badgeDotColor =
    tier === 3 ? 'bg-amber-400' : tier === 2 ? 'bg-sky-400' : 'bg-emerald-400';

  return (
    <group ref={settlementRootRef}>
      {/* برچسب شناور نام و وضعیت تکامل تمدن بالای ارگ مرکزی (روی موبایل <768px در نوار بالای شیشه‌ای نمایش داده می‌شود تا با چیپ دائو همپوشانی نداشته باشد) */}
      <group ref={badgeGroupRef}>
        <WorldHtml
          position={[0, 0, 0]}
          center
          distanceFactor={300}
          zIndexRange={[8, 0]}
          minScreenY={96}
          style={{ pointerEvents: 'none' }}
        >
          <div
            dir={badgeDirection}
            className={`hidden md:block pointer-events-none select-none whitespace-nowrap rounded-xl bg-[#090d1e]/95 border-2 px-3 py-1.5 text-center ${badgeAccentBorder}`}
          >
            <div className="flex items-center justify-center gap-1.5">
              <span className={`inline-block w-2 h-2 rounded-full ${badgeDotColor}`} />
              <span className="text-xs font-extrabold text-white tracking-tight">
                {badgeTitle}
              </span>
            </div>
          </div>
        </WorldHtml>
      </group>

      {graphicsQuality === 'high' && nightIntensity > 0.08 && (
        <pointLight
          position={[0, groundLocalY + currentVisualCitadelHeight * 0.72, 0]}
          color={isSciFi ? '#38bdf8' : seedSkin.accentColor || '#fbbf24'}
          intensity={0.95 + nightIntensity * 1.3}
          distance={78}
        />
      )}

      {/* نور پویای چرخه شبانه‌روز شهر زنده (روی موبایل/متوسط برای سبک‌سازی شیدر خاموش می‌شود) */}
      {graphicsQuality === 'high' && (
        <pointLight
          ref={cityDayNightLightRef}
          position={[0, groundLocalY + 11, 0]}
          color="#fff7ed"
          intensity={0.9}
          distance={42}
          decay={1.4}
        />
      )}

      {/* ناحیه شهری مقیاس‌پذیر (۶۰ تا ۱۲۰۰+ خانه و دیوارهای دفاعی متناسب با سطح شهر) */}
      <group ref={cityDistrictsHostRef} position={[0, groundLocalY, 0]} />

      {/* لایه شهر زنده سه‌بعدی (رهگذران، کاروان‌ها، فانوس‌ها، ابرها و ذرات محیطی) */}
      <group ref={livingCityHostRef} position={[0, groundLocalY + 0.04, 0]} />

      {/* شبکه واقعی جاده، ۴ خیابان شعاعی، حلقه کوچه پیرامونی سنگ‌فرش با جدول سنگی و اتصال کارگاه‌ها */}
      <SettlementRoadNetwork3D
        townHallLevel={safeTownHallLevel}
        plazaRadius={Math.max(2.15, baseApronRadius * 1.06)}
        builtWorkplaceKeys={builtWorkplaceKeys}
        extraBuildingAnchors={extraBuildingAnchors}
        isSciFi={isSciFi}
        worldOrigin={worldOrigin}
        worldGroundY={worldGroundY}
        worldScale={worldScale}
        getTerrainHeight={getTerrainHeight}
        graphicsQuality={graphicsQuality}
      />

      {/* افکت ذرات نوری صعودی و موج نورانی ارتقای سطح دهکده */}
      <SettlementUpgradeEffects3D
        animStateRef={upgradeAnimRef}
        triggerVersion={upgradeTriggerVersion}
        groundLocalY={groundLocalY}
        citadelRadius={currentCitadelApronRadius}
        citadelHeight={currentVisualCitadelHeight}
        buildingAnchors={allBuildingAnchors}
        isSciFi={isSciFi}
        accentColor={seedSkin.accentColor}
        worldScale={worldScale}
        prefersReducedMotion={prefersReducedMotion}
        graphicsQuality={graphicsQuality}
      />

      {/* کرسی سنگی پیوسته زیر میدان و تالار مرکزی برای حذف کامل معلق ماندن یا فرورفتگی در شیب */}
      <mesh
        position={[0, groundLocalY - townHallFoundation.plinthHeight * 0.5 + 0.02, 0]}
        receiveShadow
      >
        <cylinderGeometry
          args={[
            baseApronRadius * 1.06,
            baseApronRadius * 1.14,
            Math.max(0.45, townHallFoundation.plinthHeight),
            24,
          ]}
        />
        <meshStandardMaterial
          ref={plinthMatRef}
          color={isSciFi ? '#475569' : '#645c52'}
          roughness={0.94}
          metalness={isSciFi ? 0.14 : 0.04}
        />
      </mesh>

      {/* سنگفرش گرم و کم‌کنتراست میدان تالار مرکزی هم‌سطح کرسی سنگی */}
      <mesh
        ref={apronMeshRef}
        position={[0, groundLocalY + 0.028, 0]}
        receiveShadow
      >
        <cylinderGeometry args={[baseApronRadius * 1.04, baseApronRadius * 1.08, 0.028, 32]} />
        <meshStandardMaterial
          ref={apronMatRef}
          map={plazaTexture ?? undefined}
          color={plazaTexture ? '#ffffff' : isSciFi ? '#a8b2be' : '#bdb29d'}
          roughness={isSciFi ? 0.82 : 0.94}
          metalness={isSciFi ? 0.12 : 0.02}
          transparent={Boolean(plazaTexture)}
          opacity={plazaTexture ? 0.95 : 1}
          polygonOffset
          polygonOffsetFactor={-1}
          polygonOffsetUnits={-1}
        />
      </mesh>

      {/* تالار مرکزی ۵-مرحله‌ای با تکامل پلکانی رو به میدان مرکزی و بلوار جنوبی */}
      <group
        ref={citadelAnimGroupRef}
        name="town_hall_central_interactive"
        position={[0, groundLocalY + 0.022, 0]}
        rotation={[0, 0, 0]}
        onPointerDown={(e) => {
          if (!onSelectTownHall) return;
          townHallPointerDownRef.current = { x: e.clientX, y: e.clientY };
        }}
        onClick={(e) => {
          if (!onSelectTownHall) return;
          const downPos = townHallPointerDownRef.current;
          townHallPointerDownRef.current = null;
          if (downPos) {
            const dx = e.clientX - downPos.x;
            const dy = e.clientY - downPos.y;
            if (dx * dx + dy * dy > 14 * 14) {
              return;
            }
          }
          e.stopPropagation();
          onSelectTownHall();
        }}
        onPointerOver={(e) => {
          if (!onSelectTownHall) return;
          e.stopPropagation();
          townHallHoveredRef.current = true;
          if (typeof document !== 'undefined') {
            document.body.style.cursor = 'pointer';
          }
        }}
        onPointerOut={() => {
          if (!townHallHoveredRef.current) return;
          townHallHoveredRef.current = false;
          if (typeof document !== 'undefined') {
            document.body.style.cursor = 'auto';
          }
        }}
      >
        {/* محدوده لمس و کلیک نامرئی گسترده برای انتخاب مطمئن تالار مرکزی */}
        {onSelectTownHall && (
          <mesh position={[0, 1.45, 0]}>
            <cylinderGeometry args={[Math.max(1.35, baseApronRadius * 0.92), Math.max(1.5, baseApronRadius * 1.02), 3.1, 16]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        )}

        {/* حلقه نشانگر هاور دور تالار مرکزی (انیمیشن بدون تخصیص در useFrame) */}
        <mesh
          ref={townHallHoverRingRef}
          position={[0, 0.04, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          visible={false}
        >
          <ringGeometry args={[Math.max(1.05, baseApronRadius * 0.72), Math.max(1.25, baseApronRadius * 0.86), 32]} />
          <meshBasicMaterial
            color="#fbbf24"
            transparent
            opacity={0}
            depthWrite={false}
            side={THREE.DoubleSide}
          />
        </mesh>

        <CapitalModelSlot3D
          spec={resolveCapitalAssetSpec({
            buildingType: 'town_hall',
            tier:
              safeTownHallLevel <= 1
                ? 1
                : Math.min(MAX_BUILDING_LEVEL, Math.max(cityLevel, safeTownHallLevel)),
          })}
          upgradeKey={
            safeTownHallLevel <= 1
              ? 1
              : Math.min(MAX_BUILDING_LEVEL, Math.max(cityLevel, safeTownHallLevel))
          }
          prefersReducedMotion={prefersReducedMotion}
        >
          <TieredBuildingVisual
            buildingType="town_hall"
            level={
              safeTownHallLevel <= 1
                ? 1
                : Math.min(MAX_BUILDING_LEVEL, Math.max(cityLevel, safeTownHallLevel))
            }
            scale={1.18}
            prefersReducedMotion={prefersReducedMotion}
            onHeightComputed={handleTownHallHeightComputed}
          />
        </CapitalModelSlot3D>
      </group>

      {/* حلقه خانه‌های شاخص پیرامون دهکده با معماری ۵-مرحله‌ای */}
      {visibleCottages.map((cottage) => (
        <group
          key={cottage.id}
          ref={(el) => {
            cottageGroupRefs.current[cottage.id] = el;
          }}
          position={[cottage.x, cottage.y, cottage.z]}
        >
          <mesh position={[0, -cottage.plinthHeight * 0.5 + 0.02, 0]} receiveShadow>
            <boxGeometry args={[1.08, cottage.plinthHeight, 1.08]} />
            <meshStandardMaterial
              color={isSciFi ? '#475569' : '#5e564d'}
              roughness={0.94}
              metalness={0.04}
            />
          </mesh>
          <group rotation={[0, cottage.rotationY, 0]}>
            <CapitalModelSlot3D
              spec={resolveCapitalAssetSpec({
                buildingType: cottage.tierBuildingType,
                tier: Math.min(MAX_BUILDING_LEVEL, safeHouseLevel),
              })}
              upgradeKey={Math.min(MAX_BUILDING_LEVEL, safeHouseLevel)}
              prefersReducedMotion={prefersReducedMotion}
            >
              <TieredBuildingVisual
                buildingType={cottage.tierBuildingType}
                level={Math.min(MAX_BUILDING_LEVEL, safeHouseLevel)}
                scale={0.42}
                prefersReducedMotion={prefersReducedMotion}
              />
            </CapitalModelSlot3D>
          </group>
        </group>
      ))}

      {/* پهنه‌های برنامه‌ریزی‌شده شهر: بازار، نانوایی، آهنگری، آکادمی، مدرسه، آزمایشگاه و پادگان */}
      {visibleWarehouses.map((wh) => (
        <group
          key={wh.id}
          ref={(el) => {
            warehouseGroupRefs.current[wh.id] = el;
          }}
          position={[wh.x, wh.y, wh.z]}
        >
          <mesh position={[0, -wh.plinthHeight * 0.5 + 0.02, 0]} receiveShadow>
            <boxGeometry args={[1.38, wh.plinthHeight, 1.38]} />
            <meshStandardMaterial
              color={isSciFi ? '#475569' : '#5e564d'}
              roughness={0.94}
              metalness={0.05}
            />
          </mesh>
          <group rotation={[0, wh.rotationY, 0]}>
            <CapitalModelSlot3D
              spec={resolveCapitalAssetSpec({
                buildingType: wh.tierBuildingType,
                tier: Math.min(MAX_BUILDING_LEVEL, cityLevel),
              })}
              upgradeKey={Math.min(MAX_BUILDING_LEVEL, cityLevel)}
              prefersReducedMotion={prefersReducedMotion}
            >
              <TieredBuildingVisual
                buildingType={wh.tierBuildingType}
                level={Math.min(MAX_BUILDING_LEVEL, cityLevel)}
                scale={wh.buildingType === 'academy' ? 0.5 : 0.48}
                prefersReducedMotion={prefersReducedMotion}
              />
            </CapitalModelSlot3D>
          </group>
        </group>
      ))}

      {/* مزارع روستایی در چهار گوشه حاشیه بیرونی دهکده */}
      {visibleFarms.map((farm) => (
        <group
          key={farm.id}
          ref={(el) => {
            farmGroupRefs.current[farm.id] = el;
          }}
          position={[farm.x, farm.y, farm.z]}
        >
          <CapitalModelSlot3D
            spec={resolveCapitalAssetSpec({
              buildingType: 'farm',
              tier: Math.min(MAX_BUILDING_LEVEL, cityLevel),
            })}
            upgradeKey={Math.min(MAX_BUILDING_LEVEL, cityLevel)}
            prefersReducedMotion={prefersReducedMotion}
          >
            <VillageCropPatchMesh
              position={[0, 0, 0]}
              rotationY={farm.rotationY}
              scale={1}
              level={Math.min(MAX_BUILDING_LEVEL, cityLevel)}
              isSciFi={isSciFi}
              accentColor={seedSkin.accentColor}
            />
          </CapitalModelSlot3D>
        </group>
      ))}

      {/* فانوس‌های نورانی پیرامون حیاط ارگ مرکزی و ورودی‌های دهکده */}
      {visibleLanterns.map((lantern) => (
        <group
          key={lantern.id}
          ref={(el) => {
            lanternGroupRefs.current[lantern.id] = el;
          }}
          position={[lantern.x, lantern.y, lantern.z]}
        >
          <VillageLanternPostMesh
            position={[0, 0, 0]}
            isSciFi={isSciFi}
            nightIntensity={nightIntensity}
          />
        </group>
      ))}
    </group>
  );
};
