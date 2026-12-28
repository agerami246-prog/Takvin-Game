/**
 * تست‌های واحد جامع دسته دوم نقشه‌راه ۷ (فازهای ۱۱ تا ۲۰ — فازهای ۲۳۱ تا ۲۴۰ کل)
 *
 * بررسی کالبد انسانی چندبخشی در تمام ۷ نقش و ۳ سطح LOD (حتی در ultra_cool بدون بازگشت به مخروط)،
 * انطباق مورفولوژی و معماری با ژنوم TakvinGenesisAI، انیمیشن SoA بدون تخصیص حافظه و هر ۸ لندمارک.
 */

import { describe, it, expect } from 'vitest';
import {
  HUMANOID_ROLE_ATTIRE,
  buildArticulatedHumanoidGeometry,
  buildSculptedLandmarkGeometry,
  createHumanoidMotionPoolSoA,
  deriveArchitecturePaletteFromAi,
  deriveHumanoidMorphologyFromAi,
  resolveProceduralArtLod,
  stepHumanoidMotionPoolInPlace,
  type HumanoidRoleKind,
} from '../index';
import type { DiegeticLandmarkId } from '../../diegeticWorld/diegeticLandmarkRegistry';

const ALL_ROLES: readonly HumanoidRoleKind[] = [
  'farmer',
  'builder',
  'soldier',
  'scholar',
  'merchant',
  'hunter',
  'commander',
];

const ALL_LANDMARKS: readonly DiegeticLandmarkId[] = [
  'sky_island_anchor',
  'tactical_siege_camp',
  'terraforming_monolith',
  'bazaar_pavilion',
  'orbital_shipyard_ring',
  'dao_astrolabe_hub',
  'council_guild_precinct',
  'ancestral_cemetery_shrine',
];

describe('Procedural Art Batch 2 (Phases 231–240)', () => {
  it('builds genuine multi-part vertex-colored articulated humanoids across all 7 roles (never primitive cones)', () => {
    for (const role of ALL_ROLES) {
      expect(HUMANOID_ROLE_ATTIRE[role]).toBeDefined();
      const geo = buildArticulatedHumanoidGeometry({ role, targetHeight: 5.4 });
      const pos = geo.getAttribute('position');
      const color = geo.getAttribute('color');
      const normal = geo.getAttribute('normal');

      expect(pos).toBeDefined();
      expect(color).toBeDefined();
      expect(normal).toBeDefined();
      // یک مخروط ساده ۵ ضلعی فقط ~۳۰ رأس دارد؛ کالبد چندبخشی ما صدها رأس دارد
      expect(pos.count).toBeGreaterThan(250);
      expect(color.count).toBe(pos.count);
      geo.dispose();
    }
  });

  it('preserves full humanoid silhouette even under ultra_cool LOD with reduced polygon count', () => {
    const highLod = resolveProceduralArtLod('high', undefined);
    const ultraLod = resolveProceduralArtLod('low', 'ultra_cool');
    expect(ultraLod.tier).toBe('ultra_cool');

    const highGeo = buildArticulatedHumanoidGeometry({ role: 'soldier', lod: highLod });
    const ultraGeo = buildArticulatedHumanoidGeometry({ role: 'soldier', lod: ultraLod });

    expect(ultraGeo.getAttribute('position').count).toBeGreaterThan(200);
    expect(ultraGeo.getAttribute('position').count).toBeLessThan(
      highGeo.getAttribute('position').count,
    );

    highGeo.dispose();
    ultraGeo.dispose();
  });

  it('adapts humanoid morphology and architectural palette to TakvinGenesisAI planet physics & climate', () => {
    const highGravityCold = deriveHumanoidMorphologyFromAi({
      gravityG: 2.3,
      avgTempC: -35,
      moisture: 0.4,
      eraLevel: 2,
      raceSeed: 3,
    });
    const lowGravityArid = deriveHumanoidMorphologyFromAi({
      gravityG: 0.6,
      avgTempC: 42,
      moisture: 0.15,
      eraLevel: 3,
      raceSeed: 11,
    });

    // جاذبه بالا -> کوتاه‌تر و پهن‌تر از جاذبه پایین
    expect(highGravityCold.heightScale).toBeLessThan(lowGravityArid.heightScale);
    expect(highGravityCold.shoulderWidthScale).toBeGreaterThan(
      lowGravityArid.shoulderWidthScale,
    );
    expect(highGravityCold.heavyCloakForCold).toBe(true);
    expect(lowGravityArid.headgearStyle).toBe('turban');

    const desertArch = deriveArchitecturePaletteFromAi({
      gravityG: 1.0,
      avgTempC: 38,
      moisture: 0.2,
      eraLevel: 2,
      raceSeed: 5,
    });
    expect(desertArch.roofStyle).toBe('persian_dome');

    const volcanicArch = deriveArchitecturePaletteFromAi({
      gravityG: 0.8,
      avgTempC: 95,
      moisture: 0.1,
      eraLevel: 2,
      raceSeed: 9,
    });
    expect(volcanicArch.roofStyle).toBe('stepped_ziggurat');
  });

  it('steps procedural limb animation SoA pool in-place with reduced motion support', () => {
    const pool = createHumanoidMotionPoolSoA(12, 'march');
    expect(pool.count).toBe(12);
    const initialPhase0 = pool.phases[0];

    stepHumanoidMotionPoolInPlace(pool, 0.016, 'march', false);
    expect(pool.phases[0]).not.toBe(initialPhase0);
    expect(Number.isFinite(pool.bobY[0])).toBe(true);
    expect(Number.isFinite(pool.swayRoll[0])).toBe(true);

    const reducedPool = createHumanoidMotionPoolSoA(12, 'march');
    stepHumanoidMotionPoolInPlace(reducedPool, 0.016, 'march', true);
    expect(Math.abs(reducedPool.bobY[0])).toBeLessThanOrEqual(Math.abs(pool.bobY[0]) + 0.001);
  });

  it('builds sculpted multi-part vertex-colored architecture for all 8 diegetic landmarks', () => {
    for (const id of ALL_LANDMARKS) {
      const geo = buildSculptedLandmarkGeometry(id);
      const pos = geo.getAttribute('position');
      const color = geo.getAttribute('color');
      expect(pos).toBeDefined();
      expect(color).toBeDefined();
      expect(pos.count).toBeGreaterThan(100);
      expect(color.count).toBe(pos.count);
      geo.dispose();
    }
  });
});
