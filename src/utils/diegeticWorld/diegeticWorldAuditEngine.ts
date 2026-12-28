/**
 * موتور ممیزی عملکرد، فضای آزاد سیاره و Draw Call (فازهای ۱۸ و ۱۹ — ۲۱۸ و ۲۱۹ کل)
 *
 * تضمین می‌کند:
 * 1. کل Draw Call لایه لندمارک‌های زنده <= 20 و کل سیاره < 100 باشد.
 * 2. حداقل ۷۵٪ نمای صفحه در موبایل (۳۶۰ تا ۴۳۰ پیکسل) و دسکتاپ در اختیار سیاره سه‌بعدی بماند.
 * 3. حالت ultra_cool تعداد نمونه‌ها و Draw Call را کاهش دهد.
 */

import type { ThermalPresetId } from '../thermalPerformanceEngine';
import { computeSkyIslandAnchorRenderState } from './skyIslandWorldAnchor3D';
import { computeTacticalSiegeCampRenderState } from './tacticalSiegeCampWorld3D';
import { computeBatch2DistrictsRenderState } from './diegeticWorldDistricts3D';

export interface DiegeticViewportClearanceInput {
  readonly viewportWidthPx: number;
  readonly viewportHeightPx: number;
  readonly topHudHeightPx: number;
  readonly bottomDockHeightPx: number;
  readonly compassCollapsedWidthPx: number;
  readonly compassCollapsedHeightPx: number;
}

export interface DiegeticViewportClearanceReport {
  readonly totalAreaPx: number;
  readonly hudOccupiedAreaPx: number;
  readonly freePlanetViewportRatio: number;
  readonly meetsSeventyFivePercentLock: boolean;
}

export function auditDiegeticViewportClearance(
  input: DiegeticViewportClearanceInput,
): DiegeticViewportClearanceReport {
  const safeW = Math.max(320, input.viewportWidthPx);
  const safeH = Math.max(480, input.viewportHeightPx);
  const totalAreaPx = safeW * safeH;
  const topArea = safeW * Math.max(0, input.topHudHeightPx);
  const bottomArea = safeW * Math.max(0, input.bottomDockHeightPx);
  const compassArea =
    Math.max(0, input.compassCollapsedWidthPx) * Math.max(0, input.compassCollapsedHeightPx);
  const hudOccupiedAreaPx = Math.min(totalAreaPx, topArea + bottomArea + compassArea);
  const freePlanetViewportRatio = (totalAreaPx - hudOccupiedAreaPx) / totalAreaPx;

  return {
    totalAreaPx,
    hudOccupiedAreaPx,
    freePlanetViewportRatio,
    meetsSeventyFivePercentLock: freePlanetViewportRatio >= 0.75,
  };
}

export interface DiegeticDrawCallAuditReport {
  readonly skyAnchorDrawCalls: number;
  readonly siegeCampDrawCalls: number;
  readonly batch2DistrictsDrawCalls: number;
  readonly totalDiegeticLayerDrawCalls: number;
  readonly baselinePlanetDrawCalls: number;
  readonly estimatedTotalSceneDrawCalls: number;
  readonly withinBudgetUnder100: boolean;
}

export function auditDiegeticWorldDrawCalls(options: {
  graphicsQuality: 'high' | 'medium' | 'low';
  thermalPresetId: ThermalPresetId;
  baselinePlanetDrawCalls?: number;
}): DiegeticDrawCallAuditReport {
  const sky = computeSkyIslandAnchorRenderState({
    isConstructed: true,
    isHellModeActive: false,
    isUnderwater: false,
    graphicsQuality: options.graphicsQuality,
    thermalPresetId: options.thermalPresetId,
  });
  const siege = computeTacticalSiegeCampRenderState({
    isHellModeActive: false,
    isUnderwater: false,
    graphicsQuality: options.graphicsQuality,
    thermalPresetId: options.thermalPresetId,
  });
  const districts = computeBatch2DistrictsRenderState({
    isHellModeActive: false,
    isUnderwater: false,
    graphicsQuality: options.graphicsQuality,
    thermalPresetId: options.thermalPresetId,
  });

  const totalDiegeticLayerDrawCalls =
    sky.estimatedDrawCalls + siege.estimatedDrawCalls + districts.estimatedDrawCalls;
  const baselinePlanetDrawCalls = options.baselinePlanetDrawCalls ?? 68;
  const estimatedTotalSceneDrawCalls = baselinePlanetDrawCalls + totalDiegeticLayerDrawCalls;

  return {
    skyAnchorDrawCalls: sky.estimatedDrawCalls,
    siegeCampDrawCalls: siege.estimatedDrawCalls,
    batch2DistrictsDrawCalls: districts.estimatedDrawCalls,
    totalDiegeticLayerDrawCalls,
    baselinePlanetDrawCalls,
    estimatedTotalSceneDrawCalls,
    withinBudgetUnder100: estimatedTotalSceneDrawCalls < 100 && totalDiegeticLayerDrawCalls <= 20,
  };
}
