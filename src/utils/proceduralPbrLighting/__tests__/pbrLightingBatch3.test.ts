/**
 * تست‌های واحد جامع دسته سوم و ممیزی کل ۳۰ فاز نقشه‌راه ۷ (فازهای ۲۱ تا ۳۰ — فازهای ۲۴۱ تا ۲۵۰ کل)
 */

import { describe, it, expect, afterEach } from 'vitest';
import {
  computeCinematicLightingDirective,
  disposeProceduralPbrCache,
  getOrCreateCachedPbrMapSet,
  getProceduralPbrCacheSize,
  resolveClimateTintFromTempAndMoisture,
  resolvePbrResolutionForPreset,
  runRoadmap7UnifiedAudit,
  synthesizeProceduralPbrMaps,
  type ProceduralPbrMaterialFamily,
} from '../index';

const ALL_FAMILIES: readonly ProceduralPbrMaterialFamily[] = [
  'carved_stone',
  'aged_timber',
  'woven_fabric',
  'forged_bronze',
  'desert_sandstone',
  'aether_crystal',
];

describe('Procedural PBR & Cinematic Lighting Batch 3 (Phases 241–250)', () => {
  afterEach(() => {
    disposeProceduralPbrCache();
  });

  it('synthesizes offline PBR albedo, bump, and roughness maps for all 6 material families', () => {
    for (const family of ALL_FAMILIES) {
      const maps = synthesizeProceduralPbrMaps(family, 32, '#ffffff');
      expect(maps.albedoMap).toBeDefined();
      expect(maps.bumpMap).toBeDefined();
      expect(maps.roughnessMap).toBeDefined();
      expect(maps.recommendedRoughness).toBeGreaterThan(0);
      expect(maps.recommendedRoughness).toBeLessThanOrEqual(1);
      maps.dispose();
    }
  });

  it('caches PBR textures by family/resolution/climate and disposes cleanly', () => {
    expect(resolvePbrResolutionForPreset('low', 'ultra_cool')).toBe(64);
    expect(resolveClimateTintFromTempAndMoisture(38, 0.2)).toBe('arid');
    expect(resolveClimateTintFromTempAndMoisture(-20, 0.5)).toBe('polar');
    expect(resolveClimateTintFromTempAndMoisture(88, 0.1)).toBe('volcanic');

    const a = getOrCreateCachedPbrMapSet('carved_stone', {
      thermalPresetId: 'ultra_cool',
      climateTint: 'arid',
    });
    const b = getOrCreateCachedPbrMapSet('carved_stone', {
      thermalPresetId: 'ultra_cool',
      climateTint: 'arid',
    });
    expect(a).toBe(b);
    expect(getProceduralPbrCacheSize()).toBe(1);

    disposeProceduralPbrCache();
    expect(getProceduralPbrCacheSize()).toBe(0);
  });

  it('computes cinematic 3-point + rim + night accent lighting directives linked to TakvinGenesisAI moods', () => {
    const goldenDay = computeCinematicLightingDirective({
      nightIntensity: 0.1,
      mood: 'golden_age',
    });
    expect(goldenDay.rimLightEnabled).toBe(true);
    expect(goldenDay.rimLightIntensity).toBeGreaterThan(0);
    expect(goldenDay.toneMappingExposure).toBeGreaterThan(1.0);

    const siegeNight = computeCinematicLightingDirective({
      nightIntensity: 0.9,
      mood: 'war_siege',
    });
    expect(siegeNight.warmNightAccentIntensity).toBeGreaterThan(0.5);

    const ultraCool = computeCinematicLightingDirective({
      nightIntensity: 0.2,
      mood: 'tranquil',
      thermalPresetId: 'ultra_cool',
    });
    expect(ultraCool.isUltraCool).toBe(true);
    expect(ultraCool.rimLightEnabled).toBe(false);
    expect(ultraCool.rimLightIntensity).toBe(0);
  });

  it('passes unified 30-phase Roadmap 7 audit across onboarding, humanoids, landmarks, PBR, lighting, and Draw Calls', () => {
    const report = runRoadmap7UnifiedAudit();
    expect(report.onboardingWordLimitOk).toBe(true);
    expect(report.humanoidsNonPrimitiveOk).toBe(true);
    expect(report.landmarksSculptedOk).toBe(true);
    expect(report.pbrMapsSynthesizedOk).toBe(true);
    expect(report.lightingDirectorOk).toBe(true);
    expect(report.drawCallBudgetUnder100).toBe(true);
    expect(report.allPassed).toBe(true);
  });
});
