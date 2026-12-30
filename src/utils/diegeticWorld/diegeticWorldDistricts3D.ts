/**
 * موتور سه‌بعدی ۶ مکان زنده دسته دوم روی سیاره و مدار آسمان (فازهای ۱۱ تا ۱۶ — ۲۱۱ تا ۲۱۶ کل)
 *
 * شامل:
 * - فاز ۱۱: محراب شکل‌دهی اقلیم (Terraforming Monolith)
 * - فاز ۱۲: بازارچه و کاروانسرای زنده (Bazaar & Trade Pavilion)
 * - فاز ۱۳: بندرگاه مداری ناوگان و ابرسازه‌ها (Orbital Shipyard & Fleet Ring)
 * - فاز ۱۴: اسطرلاب دائو و آزمایشگاه یکپارچه (Dao Astrolabe & Lab Hub)
 * - فاز ۱۵: تالار شورا و انجمن شکارچیان (Council & Guild Precinct)
 * - فاز ۱۶: باغ آرامستان و محراب تناسخ (Ancestral Cemetery & Reincarnation Shrine)
 *
 * تمام موقعیت‌های اجزای تکرارشونده در بافرهای Float32Array (Zero-Allocation) تولید می‌شوند
 * و کل این ۶ مکان روی هم با اشتراک هندسه حداکثر ۱۲ Draw Call مصرف می‌کنند.
 */

import type { ThermalPresetId } from '../thermalPerformanceEngine';
import type { DiegeticLandmarkId } from './diegeticLandmarkRegistry';

export type Batch2DistrictLandmarkId = Exclude<
  DiegeticLandmarkId,
  'sky_island_anchor' | 'tactical_siege_camp'
>;

export interface Batch2DistrictsRenderState {
  readonly shouldRender: boolean;
  readonly lodTier: 'high' | 'medium' | 'ultra_cool';
  readonly orbitalDockNodes: number;
  readonly bazaarCanopies: number;
  readonly astrolabeRings: number;
  readonly councilPillars: number;
  readonly cemeteryLanterns: number;
  readonly terraformingCrystals: number;
  readonly estimatedDrawCalls: number;
}

export interface Batch2DistrictsInput {
  readonly isHellModeActive: boolean;
  readonly isUnderwater: boolean;
  readonly graphicsQuality: 'high' | 'medium' | 'low';
  readonly thermalPresetId: ThermalPresetId;
}

export function computeBatch2DistrictsRenderState(
  input: Batch2DistrictsInput,
): Batch2DistrictsRenderState {
  if (input.isHellModeActive || input.isUnderwater) {
    return {
      shouldRender: false,
      lodTier: 'ultra_cool',
      orbitalDockNodes: 0,
      bazaarCanopies: 0,
      astrolabeRings: 0,
      councilPillars: 0,
      cemeteryLanterns: 0,
      terraformingCrystals: 0,
      estimatedDrawCalls: 0,
    };
  }

  const isUltraCool =
    input.thermalPresetId === 'ultra_cool' || input.graphicsQuality === 'low';
  const lodTier: 'high' | 'medium' | 'ultra_cool' = isUltraCool
    ? 'ultra_cool'
    : input.graphicsQuality === 'high'
      ? 'high'
      : 'medium';

  return {
    shouldRender: true,
    lodTier,
    orbitalDockNodes: lodTier === 'ultra_cool' ? 4 : 8,
    bazaarCanopies: lodTier === 'ultra_cool' ? 4 : 6,
    astrolabeRings: lodTier === 'ultra_cool' ? 2 : 3,
    councilPillars: lodTier === 'ultra_cool' ? 4 : 8,
    cemeteryLanterns: lodTier === 'ultra_cool' ? 4 : 6,
    terraformingCrystals: lodTier === 'ultra_cool' ? 3 : 5,
    // با اشتراک هندسه و InstancedMesh، مجموع ۶ مکان حداکثر ۱۲ Draw Call است
    estimatedDrawCalls: lodTier === 'ultra_cool' ? 9 : 12,
  };
}

/**
 * Stride = 4 floats per instance: [x, y, z, rotY]
 */
export function fillRingInstancesInPlace(
  outBuffer: Float32Array,
  count: number,
  radius: number,
  baseY: number,
  elapsedSec = 0,
  spinSpeed = 0,
  prefersReducedMotion = false,
): number {
  const safeCount = Math.min(count, Math.floor(outBuffer.length / 4));
  const spin = prefersReducedMotion ? 0 : elapsedSec * spinSpeed;
  for (let i = 0; i < safeCount; i += 1) {
    const angle = (i / Math.max(1, safeCount)) * Math.PI * 2 + spin;
    const b = i * 4;
    outBuffer[b] = Math.cos(angle) * radius;
    outBuffer[b + 1] = baseY;
    outBuffer[b + 2] = Math.sin(angle) * radius;
    outBuffer[b + 3] = angle;
  }
  return safeCount;
}

export function fillOrbitalDockInstances(
  outBuffer: Float32Array,
  count: number,
  elapsedSec = 0,
  prefersReducedMotion = false,
): number {
  return fillRingInstancesInPlace(outBuffer, count, 22, 0, elapsedSec, 0.22, prefersReducedMotion);
}

export function fillBazaarCanopyInstances(outBuffer: Float32Array, count: number): number {
  return fillRingInstancesInPlace(outBuffer, count, 11.5, 2.2, 0, 0, true);
}

export function fillCouncilPillarInstances(outBuffer: Float32Array, count: number): number {
  return fillRingInstancesInPlace(outBuffer, count, 12.5, 4.0, 0, 0, true);
}

export function fillCemeteryLanternInstances(
  outBuffer: Float32Array,
  count: number,
  elapsedSec = 0,
  prefersReducedMotion = false,
): number {
  const safeCount = fillRingInstancesInPlace(outBuffer, count, 10.5, 3.0, 0, 0, true);
  if (!prefersReducedMotion) {
    for (let i = 0; i < safeCount; i += 1) {
      outBuffer[i * 4 + 1] = 3.0 + Math.sin(elapsedSec * 1.6 + i * 1.1) * 0.45;
    }
  }
  return safeCount;
}

export function fillTerraformingCrystalInstances(
  outBuffer: Float32Array,
  count: number,
  elapsedSec = 0,
  prefersReducedMotion = false,
): number {
  return fillRingInstancesInPlace(outBuffer, count, 9.5, 5.2, elapsedSec, 0.3, prefersReducedMotion);
}
