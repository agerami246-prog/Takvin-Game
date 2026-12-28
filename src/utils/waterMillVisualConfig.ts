/**
 * Canonical Build-Plot Menu Catalog & Low-Poly 3D Water Mill Visual Configuration.
 *
 * Pure, side-effect-free module (safe to import in headless Vitest suites without WebGL/DOM).
 * Consumed by `Planet3D.tsx` (build-plot modal) and `ProceduralWaterMillMesh.tsx` (3D mesh + wheel animation).
 */

import type { VillageBuildingKind } from '../types/game';
import type { ThermalPresetId } from './thermalPerformanceEngine';
import {
  CANONICAL_VILLAGE_BUILDINGS,
  WATER_MILL_BUILDING_DEFINITION,
  WATER_MILL_ECONOMY_CONFIG,
  computeWaterMillOutput,
} from './waterMillEconomyEngine';

export interface BuildPlotCatalogEntry {
  readonly kind: VillageBuildingKind;
  readonly title: string;
  readonly subtitle: string;
  readonly goldCost: number;
  readonly energyCost: number;
  readonly diamondCost: number;
  readonly effectText: string;
  readonly tooltipBenefit: string;
  readonly tooltipDetail: string;
  readonly waterSupplyBonusPerTick?: number;
}

export interface WaterMill3DWheelConfig {
  /** Base rotational speed around the wheel axle in radians/second. */
  readonly baseAngularVelocityRadPerSec: number;
  /** Maximum per-frame delta clamped in seconds to prevent jump spikes after tab switch. */
  readonly maxDeltaSec: number;
  /** Rotational axle axis in local mesh space ('x' mounts the wheel vertically on the +X tower flank). */
  readonly axleAxis: 'x' | 'y' | 'z';
  /** Number of evenly distributed wooden paddle blades around the rim. */
  readonly bladeCount: number;
  /** Wheel rim radius in local city plot units. */
  readonly wheelRadius: number;
  /** Wheel axial width in local city plot units. */
  readonly wheelWidth: number;
  /** Subtle splash foam pulse frequency (rad/sec). */
  readonly splashPulseFrequency: number;
  /** Subtle splash foam scale amplitude (fraction). */
  readonly splashPulseAmplitude: number;
  /** Per-thermal-preset speed multipliers respecting framePacerEngine / ThermalPresetId. */
  readonly thermalSpeedMultipliers: Readonly<Record<ThermalPresetId, number>>;
  /** Low-poly material palette for tower, roof, wooden wheel, and turquoise water trough. */
  readonly palette: {
    readonly foundationStoneHex: string;
    readonly towerBrickHex: string;
    readonly roofTerracottaHex: string;
    readonly timberTrimHex: string;
    readonly wheelWoodHex: string;
    readonly bladeWoodHex: string;
    readonly axleIronHex: string;
    readonly troughStoneHex: string;
    readonly waterTurquoiseHex: string;
    readonly waterEmissiveHex: string;
    readonly splashFoamHex: string;
    readonly windowGlowHex: string;
  };
}

export const WATER_MILL_3D_WHEEL_CONFIG: WaterMill3DWheelConfig = Object.freeze({
  baseAngularVelocityRadPerSec: 1.45,
  maxDeltaSec: 0.05,
  axleAxis: 'x',
  bladeCount: 8,
  wheelRadius: 0.22,
  wheelWidth: 0.1,
  splashPulseFrequency: 5.0,
  splashPulseAmplitude: 0.06,
  thermalSpeedMultipliers: Object.freeze({
    ultra_cool: 0.65,
    balanced: 0.9,
    high_quality: 1.0,
  }),
  palette: Object.freeze({
    foundationStoneHex: '#64748b',
    towerBrickHex: '#d6c7ae',
    roofTerracottaHex: '#9f4636',
    timberTrimHex: '#5c3a21',
    wheelWoodHex: '#7c4a21',
    bladeWoodHex: '#9a5b28',
    axleIronHex: '#475569',
    troughStoneHex: '#475569',
    waterTurquoiseHex: '#06b6d4',
    waterEmissiveHex: '#0891b2',
    splashFoamHex: '#a5f3fc',
    windowGlowHex: '#fde047',
  }),
});

/**
 * Formats a Water Mill's live water supply bonus as a crisp Persian badge string.
 */
export function formatWaterMillSupplyBonusFa(
  waterSupplyPerTick: number = computeWaterMillOutput(1, 1),
): string {
  const safeOutput =
    typeof waterSupplyPerTick === 'number' && Number.isFinite(waterSupplyPerTick) && waterSupplyPerTick > 0
      ? Math.round(waterSupplyPerTick * 10) / 10
      : WATER_MILL_ECONOMY_CONFIG.baseWaterOutputPerMill;
  return `+${safeOutput.toLocaleString('fa-IR')} آب/سال`;
}

/**
 * Canonical selectable build-plot menu list rendered in the City Build-Plot Modal
 * (`ساخت‌وساز در زمین ...`), including the 4 original structures plus `'water_mill'`.
 */
export const BUILD_PLOT_CATALOG: readonly BuildPlotCatalogEntry[] = Object.freeze([
  Object.freeze({
    kind: 'house',
    title: CANONICAL_VILLAGE_BUILDINGS.house.nameFa,
    subtitle: 'اقامتگاه نژادی شهروندان',
    goldCost: CANONICAL_VILLAGE_BUILDINGS.house.goldCost,
    energyCost: CANONICAL_VILLAGE_BUILDINGS.house.energyCost,
    diamondCost: CANONICAL_VILLAGE_BUILDINGS.house.diamondCost,
    effectText: 'سقف جمعیت (Max Population) ۵۰ نفر بیشتر می‌شود.',
    tooltipBenefit: 'سقف جمعیت را ۵۰ واحد افزایش می‌دهد (Increases population cap by 50).',
    tooltipDetail: 'پاداش ساخت: +۵۰ XP بازیکن · افزایش ظرفیت اسکان شهروندان',
  }),
  Object.freeze({
    kind: 'barracks',
    title: CANONICAL_VILLAGE_BUILDINGS.barracks.nameFa,
    subtitle: 'مرکز آموزش و تجهیز نیروها',
    goldCost: CANONICAL_VILLAGE_BUILDINGS.barracks.goldCost,
    energyCost: CANONICAL_VILLAGE_BUILDINGS.barracks.energyCost,
    diamondCost: CANONICAL_VILLAGE_BUILDINGS.barracks.diamondCost,
    effectText: 'دکمه ساخت سرباز در دهکده فعال می‌شود.',
    tooltipBenefit: 'قابلیت آموزش سربازان نگهبان را در دهکده فعال می‌کند (Unlocks soldier training).',
    tooltipDetail: 'پاداش ساخت: +۵۰ XP بازیکن · تقویت دفاع و ارتش سیاره',
  }),
  Object.freeze({
    kind: 'lab',
    title: CANONICAL_VILLAGE_BUILDINGS.lab.nameFa,
    subtitle: 'پژوهشکده پیشرفته کیهانی',
    goldCost: CANONICAL_VILLAGE_BUILDINGS.lab.goldCost,
    energyCost: CANONICAL_VILLAGE_BUILDINGS.lab.energyCost,
    diamondCost: CANONICAL_VILLAGE_BUILDINGS.lab.diamondCost,
    effectText: 'سرعت تولید دانش (Wisdom) دو برابر می‌شود.',
    tooltipBenefit: 'ضریب سرعت تولید دانش را ۱ برابر دیگر افزایش می‌دهد (Boosts wisdom speed).',
    tooltipDetail: 'پاداش ساخت: +۵۰ XP بازیکن · تسریع رسیدن به رتبه استاد بزرگ',
  }),
  Object.freeze({
    kind: 'farm',
    title: CANONICAL_VILLAGE_BUILDINGS.farm.nameFa,
    subtitle: 'مولد زیستی و کریستالی انرژی',
    goldCost: CANONICAL_VILLAGE_BUILDINGS.farm.goldCost,
    energyCost: CANONICAL_VILLAGE_BUILDINGS.farm.energyCost,
    diamondCost: CANONICAL_VILLAGE_BUILDINGS.farm.diamondCost,
    effectText: 'تولید خودکار انرژی را افزایش می‌دهد (+۴ در سال).',
    tooltipBenefit: 'تولید خودکار انرژی سیاره را ۴ واحد در سال افزایش می‌دهد (+4 Energy/yr).',
    tooltipDetail: 'پاداش ساخت: +۵۰ XP بازیکن · جلوگیری از قحطی انرژی جمعیت',
  }),
  Object.freeze({
    kind: 'water_mill',
    title: WATER_MILL_BUILDING_DEFINITION.nameFa,
    subtitle: 'تأمین آب پایدار و آبیاری شهر',
    goldCost: WATER_MILL_BUILDING_DEFINITION.goldCost,
    energyCost: WATER_MILL_BUILDING_DEFINITION.energyCost,
    diamondCost: WATER_MILL_BUILDING_DEFINITION.diamondCost,
    effectText: 'تأمین آب پایدار شهر، رفع بحران کم‌آبی و افزایش رشد جمعیت',
    tooltipBenefit: `عرضه آب شهر را ${WATER_MILL_BUILDING_DEFINITION.baseWaterOutputPerTick.toLocaleString('fa-IR')} واحد در سال افزایش می‌دهد (+${WATER_MILL_BUILDING_DEFINITION.baseWaterOutputPerTick} Water/yr) و بحران کم‌آبی را رفع می‌کند.`,
    tooltipDetail: 'پاداش ساخت: +۵۰ XP بازیکن · +۲ انرژی آبیاری · رفع بحران کم‌آبی مستعمره',
    waterSupplyBonusPerTick: WATER_MILL_BUILDING_DEFINITION.baseWaterOutputPerTick,
  }),
]);

/**
 * Pure, zero-allocation scalar rotation increment for the 3D waterwheel per animation tick.
 * Guards non-finite/negative deltas, respects `prefersReducedMotion`, and adapts smoothly to `ThermalPresetId`.
 */
export function resolveWaterWheelAngularStep(
  deltaSec: number,
  thermalPresetId: ThermalPresetId = 'balanced',
  prefersReducedMotion = false,
): number {
  if (prefersReducedMotion) return 0;
  if (typeof deltaSec !== 'number' || !Number.isFinite(deltaSec) || deltaSec <= 0) {
    return 0;
  }
  const clampedDelta = Math.min(deltaSec, WATER_MILL_3D_WHEEL_CONFIG.maxDeltaSec);
  const thermalMultiplier =
    WATER_MILL_3D_WHEEL_CONFIG.thermalSpeedMultipliers[thermalPresetId] ??
    WATER_MILL_3D_WHEEL_CONFIG.thermalSpeedMultipliers.balanced;
  return clampedDelta * WATER_MILL_3D_WHEEL_CONFIG.baseAngularVelocityRadPerSec * thermalMultiplier;
}
