/**
 * موتور لشکرگاه محاصره و دژ مرزی سه‌بعدی روی سطح سیاره (فاز ۵ از نقشه‌راه ۶ — فاز ۲۰۵ کل)
 *
 * جایگزین فیزیکی دکمه «فرماندهی تاکتیکی و محاصره (۵۰۰ یگان)» در منوی سه‌خطی.
 * شامل خیمه‌های فرماندهی، منجنیق‌های آماده شلیک، پرچم‌های متحرک سپاه و دیوار دژ مرزی
 * با استفاده از بافرهای SoA (Zero-Allocation) و سقف ۴ Draw Call کل.
 */

import type { ThermalPresetId } from '../thermalPerformanceEngine';

export interface TacticalSiegeCampRenderState {
  readonly shouldRender: boolean;
  readonly tentCount: number;
  readonly bannerCount: number;
  readonly siegeEngineCount: number;
  readonly palisadeTowerCount: number;
  readonly lodTier: 'high' | 'medium' | 'ultra_cool';
  readonly estimatedDrawCalls: number;
  readonly badgeTitleFa: string;
  readonly badgeSubtitleFa: string;
}

export interface TacticalSiegeCampInput {
  readonly isHellModeActive: boolean;
  readonly isUnderwater: boolean;
  readonly graphicsQuality: 'high' | 'medium' | 'low';
  readonly thermalPresetId: ThermalPresetId;
}

export function computeTacticalSiegeCampRenderState(
  input: TacticalSiegeCampInput,
): TacticalSiegeCampRenderState {
  if (input.isHellModeActive || input.isUnderwater) {
    return {
      shouldRender: false,
      tentCount: 0,
      bannerCount: 0,
      siegeEngineCount: 0,
      palisadeTowerCount: 0,
      lodTier: 'ultra_cool',
      estimatedDrawCalls: 0,
      badgeTitleFa: 'لشکرگاه محاصره و دژ مرزی',
      badgeSubtitleFa: 'غیرفعال در حالت زیرآب یا جهنم',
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
    tentCount: lodTier === 'ultra_cool' ? 4 : 8,
    bannerCount: lodTier === 'ultra_cool' ? 4 : 10,
    siegeEngineCount: lodTier === 'ultra_cool' ? 2 : 4,
    palisadeTowerCount: lodTier === 'ultra_cool' ? 4 : 6,
    lodTier,
    estimatedDrawCalls: 4, // 1 tents InstancedMesh + 1 banners InstancedMesh + 1 siege engines InstancedMesh + 1 towers/walls InstancedMesh
    badgeTitleFa: 'لشکرگاه محاصره ۵۰۰ یگانی',
    badgeSubtitleFa: 'برای آرایش سپاه و نبرد سه‌بعدی کلیک کنید',
  };
}

/**
 * Stride = 4 floats: [x, y, z, rotY]
 */
export function fillSiegeCampTentInstances(outBuffer: Float32Array, count: number): number {
  const safeCount = Math.min(count, Math.floor(outBuffer.length / 4));
  for (let i = 0; i < safeCount; i += 1) {
    const row = Math.floor(i / 4);
    const col = i % 4;
    const base = i * 4;
    outBuffer[base] = (col - 1.5) * 8.5;
    outBuffer[base + 1] = 2.0;
    outBuffer[base + 2] = 7.5 + row * 9.0;
    outBuffer[base + 3] = row === 0 ? 0 : Math.PI;
  }
  return safeCount;
}

export function fillSiegeCampBannerInstances(
  outBuffer: Float32Array,
  count: number,
  elapsedSec = 0,
  prefersReducedMotion = false,
): number {
  const safeCount = Math.min(count, Math.floor(outBuffer.length / 4));
  for (let i = 0; i < safeCount; i += 1) {
    const angle = (i / Math.max(1, safeCount)) * Math.PI * 2;
    const radius = 19.5;
    const flutter = prefersReducedMotion ? 0 : Math.sin(elapsedSec * 3.1 + i * 1.3) * 0.14;
    const base = i * 4;
    outBuffer[base] = Math.cos(angle) * radius;
    outBuffer[base + 1] = 5.4;
    outBuffer[base + 2] = Math.sin(angle) * radius;
    outBuffer[base + 3] = angle + flutter;
  }
  return safeCount;
}

export function fillSiegeEngineInstances(outBuffer: Float32Array, count: number): number {
  const safeCount = Math.min(count, Math.floor(outBuffer.length / 4));
  for (let i = 0; i < safeCount; i += 1) {
    const base = i * 4;
    outBuffer[base] = (i - (safeCount - 1) / 2) * 10.5;
    outBuffer[base + 1] = 2.6;
    outBuffer[base + 2] = -9.5;
    outBuffer[base + 3] = 0;
  }
  return safeCount;
}

export function fillPalisadeTowerInstances(outBuffer: Float32Array, count: number): number {
  const safeCount = Math.min(count, Math.floor(outBuffer.length / 4));
  for (let i = 0; i < safeCount; i += 1) {
    const angle = (i / Math.max(1, safeCount)) * Math.PI * 2 + Math.PI / 6;
    const radius = 23.0;
    const base = i * 4;
    outBuffer[base] = Math.cos(angle) * radius;
    outBuffer[base + 1] = 4.2;
    outBuffer[base + 2] = Math.sin(angle) * radius;
    outBuffer[base + 3] = angle;
  }
  return safeCount;
}
