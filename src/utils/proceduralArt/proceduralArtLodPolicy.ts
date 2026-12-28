/**
 * سیاست سطح جزئیات (LOD) و بودجه Draw Call برای مدلسازی رویه‌ای (فاز ۱۹ از نقشه‌راه ۷ — فاز ۲۳۹ کل)
 *
 * تضمین می‌کند حتی در حالت ultra_cool نیز آدم‌ها هرگز به مخروط یا مکعب برنگردند
 * و مجموع Draw Callهای لایه هنری زیر سقف موبایل باقی بماند.
 */

export type ProceduralArtLodTier = 'high' | 'medium' | 'ultra_cool';

export const MAX_PROCEDURAL_ART_DRAW_CALLS = 32 as const;

export interface ProceduralLodProfile {
  readonly tier: ProceduralArtLodTier;
  readonly radialSegments: number;
  readonly sphereWidthSegments: number;
  readonly sphereHeightSegments: number;
  readonly includeCapeDetail: boolean;
  readonly includeBeltAndPauldrons: boolean;
  readonly includeArchitecturalTrim: boolean;
}

export function resolveProceduralArtLod(
  graphicsQuality?: string,
  thermalPresetId?: string,
): ProceduralLodProfile {
  if (thermalPresetId === 'ultra_cool' || graphicsQuality === 'low') {
    return {
      tier: 'ultra_cool',
      radialSegments: 6,
      sphereWidthSegments: 8,
      sphereHeightSegments: 6,
      includeCapeDetail: false,
      includeBeltAndPauldrons: true,
      includeArchitecturalTrim: false,
    };
  }
  if (graphicsQuality === 'medium') {
    return {
      tier: 'medium',
      radialSegments: 8,
      sphereWidthSegments: 10,
      sphereHeightSegments: 8,
      includeCapeDetail: true,
      includeBeltAndPauldrons: true,
      includeArchitecturalTrim: true,
    };
  }
  return {
    tier: 'high',
    radialSegments: 10,
    sphereWidthSegments: 12,
    sphereHeightSegments: 10,
    includeCapeDetail: true,
    includeBeltAndPauldrons: true,
    includeArchitecturalTrim: true,
  };
}
