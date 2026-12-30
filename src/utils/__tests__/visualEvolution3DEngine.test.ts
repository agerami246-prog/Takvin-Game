import { describe, expect, it } from 'vitest';
import {
  classifyVisualEvolutionTier,
  computeVisualEvolution3DProfile,
  generateSettlementAnchors,
  type VisualEvolutionTier,
} from '../visualEvolution3DEngine';
import { getDaoLawById } from '../threeThousandDaosEngine';

describe('visualEvolution3DEngine (Phase 44)', () => {
  it('1. classifies all 5 VisualEvolutionTier progressions from primordial to celestial_skycity', () => {
    expect(classifyVisualEvolutionTier({ evolutionStage: 1, population: 30 })).toEqual({
      tier: 'primordial',
      tierIndex: 0,
    });
    expect(classifyVisualEvolutionTier({ evolutionStage: 2, population: 150 })).toEqual({
      tier: 'stone_citadel',
      tierIndex: 1,
    });
    expect(classifyVisualEvolutionTier({ evolutionStage: 3, population: 600 })).toEqual({
      tier: 'industrial_nexus',
      tierIndex: 2,
    });
    expect(classifyVisualEvolutionTier({ evolutionStage: 4, population: 1800 })).toEqual({
      tier: 'crystal_ascension',
      tierIndex: 3,
    });
    expect(classifyVisualEvolutionTier({ evolutionStage: 5, population: 6000 })).toEqual({
      tier: 'celestial_skycity',
      tierIndex: 4,
    });
    expect(classifyVisualEvolutionTier({ evolutionStage: 6, population: 12000 })).toEqual({
      tier: 'celestial_skycity',
      tierIndex: 4,
    });
  });

  it('2. distributes settlement anchors with golden-angle spacing and marks index 0 as capital', () => {
    const anchors = generateSettlementAnchors(8, 'industrial_nexus', 44);
    expect(anchors).toHaveLength(8);
    expect(anchors[0].isCapital).toBe(true);

    for (let i = 1; i < anchors.length; i += 1) {
      expect(anchors[i].isCapital).toBe(false);
    }

    for (const anchor of anchors) {
      expect(anchor.latDeg).toBeGreaterThanOrEqual(-55);
      expect(anchor.latDeg).toBeLessThanOrEqual(55);
      expect(anchor.lonDeg).toBeGreaterThanOrEqual(-180);
      expect(anchor.lonDeg).toBeLessThanOrEqual(180);
      expect(anchor.scale).toBeGreaterThanOrEqual(0.6);
      expect(anchor.scale).toBeLessThanOrEqual(1.8);
    }

    // Ensure no two settlements clump on the exact same coordinates
    for (let i = 0; i < anchors.length; i += 1) {
      for (let j = i + 1; j < anchors.length; j += 1) {
        const angularDist = Math.hypot(
          anchors[i].latDeg - anchors[j].latDeg,
          anchors[i].lonDeg - anchors[j].lonDeg,
        );
        expect(angularDist).toBeGreaterThan(15);
      }
    }
  });

  it('3. assigns floatingAltitude > 0 exclusively when tier is celestial_skycity', () => {
    const groundedTiers: VisualEvolutionTier[] = [
      'primordial',
      'stone_citadel',
      'industrial_nexus',
      'crystal_ascension',
    ];

    for (const tier of groundedTiers) {
      const anchors = generateSettlementAnchors(5, tier, 44);
      expect(anchors.every((a) => a.floatingAltitude === 0)).toBe(true);
    }

    const skyAnchors = generateSettlementAnchors(6, 'celestial_skycity', 44);
    for (const anchor of skyAnchors) {
      expect(anchor.floatingAltitude).toBeGreaterThanOrEqual(0.14);
      expect(anchor.floatingAltitude).toBeLessThanOrEqual(0.24);
    }
  });

  it('4. enables hasEnergyConduits only in crystal_ascension and celestial_skycity, and hasFloatingSkyCities only in celestial_skycity', () => {
    const p0 = computeVisualEvolution3DProfile({ evolutionStage: 1, population: 20 });
    const p1 = computeVisualEvolution3DProfile({ evolutionStage: 2, population: 150 });
    const p2 = computeVisualEvolution3DProfile({ evolutionStage: 3, population: 600 });
    const p3 = computeVisualEvolution3DProfile({ evolutionStage: 4, population: 2000 });
    const p4 = computeVisualEvolution3DProfile({ evolutionStage: 5, population: 6000 });

    expect(p0.hasEnergyConduits).toBe(false);
    expect(p1.hasEnergyConduits).toBe(false);
    expect(p2.hasEnergyConduits).toBe(false);
    expect(p3.hasEnergyConduits).toBe(true);
    expect(p4.hasEnergyConduits).toBe(true);

    expect(p0.hasFloatingSkyCities).toBe(false);
    expect(p1.hasFloatingSkyCities).toBe(false);
    expect(p2.hasFloatingSkyCities).toBe(false);
    expect(p3.hasFloatingSkyCities).toBe(false);
    expect(p4.hasFloatingSkyCities).toBe(true);
  });

  it('5. adopts dominant active Dao law primaryHex for beaconGlowHex and falls back to era signature glow when no law is active', () => {
    const timeLaw = getDaoLawById(1); // #38bdf8
    const lifeLaw = getDaoLawById(3); // #10b981
    const flameLaw = getDaoLawById(5); // #f97316

    const withTime = computeVisualEvolution3DProfile({
      evolutionStage: 3,
      population: 700,
      activeLaws: [timeLaw],
    });
    const withLife = computeVisualEvolution3DProfile({
      evolutionStage: 3,
      population: 700,
      activeLaws: [lifeLaw, flameLaw],
    });
    const withoutLaws = computeVisualEvolution3DProfile({
      evolutionStage: 2,
      population: 180,
      activeLaws: [],
    });

    expect(withTime.beaconGlowHex).toBe(timeLaw.visualDna.primaryHex.toLowerCase());
    expect(withLife.beaconGlowHex).toBe(lifeLaw.visualDna.primaryHex.toLowerCase());
    expect(withLife.beaconGlowHex).not.toBe(withTime.beaconGlowHex);
    expect(withoutLaws.beaconGlowHex).toBe('#f59e0b');
  });

  it('6. clamps settlementCount within mobile-safe bounds [2..10] across all inputs', () => {
    expect(generateSettlementAnchors(0, 'primordial')).toHaveLength(2);
    expect(generateSettlementAnchors(-50, 'primordial')).toHaveLength(2);
    expect(generateSettlementAnchors(999, 'celestial_skycity')).toHaveLength(10);

    const earlyProfile = computeVisualEvolution3DProfile({ evolutionStage: 1, population: 0 });
    const hugeProfile = computeVisualEvolution3DProfile({
      evolutionStage: 6,
      population: 9999999,
    });

    expect(earlyProfile.settlementCount).toBeGreaterThanOrEqual(2);
    expect(earlyProfile.settlementCount).toBeLessThanOrEqual(10);
    expect(hugeProfile.settlementCount).toBe(10);
    expect(hugeProfile.anchors).toHaveLength(10);
  });

  it('7. guarantees strict repeatable determinism for identical inputs', () => {
    const input = {
      evolutionStage: 4,
      population: 2450,
      currentYear: 950,
      activeLaws: [getDaoLawById(9)],
    };
    const first = computeVisualEvolution3DProfile(input);
    const second = computeVisualEvolution3DProfile(input);

    expect(first).toEqual(second);
  });

  it('8. progressively increases spireHeightScale from primordial (0.4..0.7) to celestial_skycity (2.0..2.2)', () => {
    const scales = [1, 2, 3, 4, 5].map(
      (stage) =>
        computeVisualEvolution3DProfile({
          evolutionStage: stage,
          population: stage * 100,
        }).spireHeightScale,
    );

    for (let i = 1; i < scales.length; i += 1) {
      expect(scales[i]).toBeGreaterThan(scales[i - 1]);
    }
    expect(scales[0]).toBeGreaterThanOrEqual(0.4);
    expect(scales[scales.length - 1]).toBeLessThanOrEqual(2.2);
  });

  it('9. guards against NaN, Infinity, and negative numeric inputs without throwing or producing NaN', () => {
    const profile = computeVisualEvolution3DProfile({
      evolutionStage: Number.NaN,
      population: Number.NEGATIVE_INFINITY,
      currentYear: -9999,
    });

    expect(profile.tier).toBe('primordial');
    expect(profile.tierIndex).toBe(0);
    expect(Number.isFinite(profile.settlementCount)).toBe(true);
    expect(Number.isFinite(profile.spireHeightScale)).toBe(true);
    expect(Number.isFinite(profile.beaconIntensity)).toBe(true);
    expect(profile.anchors).toHaveLength(profile.settlementCount);

    const infAnchors = generateSettlementAnchors(
      Number.POSITIVE_INFINITY,
      'celestial_skycity',
      Number.NaN,
    );
    expect(infAnchors).toHaveLength(2);
    expect(Number.isFinite(infAnchors[0].latDeg)).toBe(true);
    expect(Number.isFinite(infAnchors[0].lonDeg)).toBe(true);
  });

  it('10. handles empty, undefined, or null inputs safely with primordial defaults', () => {
    const emptyA = computeVisualEvolution3DProfile();
    const emptyB = computeVisualEvolution3DProfile(undefined);
    const emptyC = computeVisualEvolution3DProfile(null);

    expect(emptyA.tier).toBe('primordial');
    expect(emptyA.tierIndex).toBe(0);
    expect(emptyA.settlementCount).toBe(2);
    expect(emptyA.hasEnergyConduits).toBe(false);
    expect(emptyA.hasFloatingSkyCities).toBe(false);
    expect(emptyA).toEqual(emptyB);
    expect(emptyA).toEqual(emptyC);
  });
});
