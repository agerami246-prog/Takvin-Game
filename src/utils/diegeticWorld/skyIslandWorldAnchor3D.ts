/**
 * موتور لنگرگاه اتر و حضور دائمی جزیره شناور در آسمان سیاره (فاز ۴ از نقشه‌راه ۶ — فاز ۲۰۴ کل)
 *
 * مشکل پیشین: جزیره شناور پیش از ساخت فقط یک دکمه مخفی در منوی سه‌خطی بود.
 * اصلاح: حتی پیش از ساخت، «سکوی صعود و لنگرگاه اتر» به همراه حلقه معلق در آسمان سیاره
 * به‌صورت سه‌بعدی دیده و کلیک می‌شود؛ پس از ساخت، به خود سیتادل معلق در ابرها متصل است.
 */

import type { ThermalPresetId } from '../thermalPerformanceEngine';

export interface SkyIslandAnchorRenderState {
  readonly shouldRenderAnchorPlinth: boolean;
  readonly isConstructed: boolean;
  readonly pylonCount: number;
  readonly crystalRingCount: number;
  readonly beamOpacity: number;
  readonly hoverAltitude: number;
  readonly lodTier: 'high' | 'medium' | 'ultra_cool';
  readonly estimatedDrawCalls: number;
  readonly badgeTitleFa: string;
  readonly badgeSubtitleFa: string;
}

export interface SkyIslandAnchorInput {
  readonly isConstructed: boolean;
  readonly isHellModeActive: boolean;
  readonly isUnderwater: boolean;
  readonly graphicsQuality: 'high' | 'medium' | 'low';
  readonly thermalPresetId: ThermalPresetId;
}

export function computeSkyIslandAnchorRenderState(
  input: SkyIslandAnchorInput,
): SkyIslandAnchorRenderState {
  if (input.isHellModeActive || input.isUnderwater) {
    return {
      shouldRenderAnchorPlinth: false,
      isConstructed: input.isConstructed,
      pylonCount: 0,
      crystalRingCount: 0,
      beamOpacity: 0,
      hoverAltitude: 0,
      lodTier: 'ultra_cool',
      estimatedDrawCalls: 0,
      badgeTitleFa: 'لنگرگاه اتر جزیره شناور',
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

  const pylonCount = lodTier === 'ultra_cool' ? 3 : 6;
  const crystalRingCount = lodTier === 'ultra_cool' ? 4 : 8;

  return {
    shouldRenderAnchorPlinth: true,
    isConstructed: input.isConstructed,
    pylonCount,
    crystalRingCount,
    beamOpacity: input.isConstructed ? 0.55 : 0.34,
    hoverAltitude: input.isConstructed ? 28 : 18,
    lodTier,
    estimatedDrawCalls: 3, // 1 plinth/pylons InstancedMesh + 1 floating crystals InstancedMesh + 1 aether beam mesh
    badgeTitleFa: input.isConstructed ? 'جزیره شناور اتر' : 'لنگرگاه اتر جزیره شناور',
    badgeSubtitleFa: input.isConstructed
      ? 'فعال در آسمان · برای مدیریت کلیک کنید'
      : 'آماده احداث · برای ساخت روی سکوی اتر کلیک کنید',
  };
}

/**
 * تولید ماتریس‌های ساده (x, y, z, scale) برای پیلون‌ها و بلورهای معلق در بافر از پیش تخصیص‌یافته.
 * Stride = 4 floats per instance: [x, y, z, scale]
 */
export function fillSkyIslandPylonInstances(
  outBuffer: Float32Array,
  pylonCount: number,
  radius = 12,
): number {
  const safeCount = Math.min(pylonCount, Math.floor(outBuffer.length / 4));
  for (let i = 0; i < safeCount; i += 1) {
    const angle = (i / Math.max(1, safeCount)) * Math.PI * 2;
    const base = i * 4;
    outBuffer[base] = Math.cos(angle) * radius;
    outBuffer[base + 1] = 3.2;
    outBuffer[base + 2] = Math.sin(angle) * radius;
    outBuffer[base + 3] = 1.0;
  }
  return safeCount;
}

export function fillSkyIslandCrystalRingInstances(
  outBuffer: Float32Array,
  crystalCount: number,
  hoverAltitude: number,
  radius = 15,
  elapsedSec = 0,
  prefersReducedMotion = false,
): number {
  const safeCount = Math.min(crystalCount, Math.floor(outBuffer.length / 4));
  const spin = prefersReducedMotion ? 0 : elapsedSec * 0.35;
  for (let i = 0; i < safeCount; i += 1) {
    const angle = (i / Math.max(1, safeCount)) * Math.PI * 2 + spin;
    const bob = prefersReducedMotion ? 0 : Math.sin(elapsedSec * 1.4 + i * 0.9) * 1.1;
    const base = i * 4;
    outBuffer[base] = Math.cos(angle) * radius;
    outBuffer[base + 1] = hoverAltitude + bob;
    outBuffer[base + 2] = Math.sin(angle) * radius;
    outBuffer[base + 3] = 0.85 + (i % 2) * 0.25;
  }
  return safeCount;
}
