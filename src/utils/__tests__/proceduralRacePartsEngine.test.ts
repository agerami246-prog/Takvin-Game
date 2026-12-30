import { describe, expect, it } from 'vitest';
import {
  buildProceduralRacePartsPlan,
  resolvePartColorHex,
  resolveProceduralLodForThermal,
  type ProceduralPartSpec,
} from '../proceduralRacePartsEngine';
import {
  CANONICAL_100_RACE_IDS,
  resolveRaceVisualProfile,
  type RaceVisualProfile,
} from '../raceVisualRegistryEngine';

const HEX_COLOR_REGEX = /^#[0-9a-f]{6}$/;

function assertValidPartSpec(part: ProceduralPartSpec, profile: RaceVisualProfile): void {
  expect(part.id.trim().length).toBeGreaterThan(0);
  expect(part.geometryCacheKey.trim().length).toBeGreaterThan(0);
  expect(part.geometryCacheKey.startsWith('geo|')).toBe(true);
  expect(part.materialCacheKey.trim().length).toBeGreaterThan(0);
  expect(part.materialCacheKey.startsWith('mat|')).toBe(true);

  expect(part.offset).toHaveLength(3);
  expect(part.rotationRad).toHaveLength(3);
  expect(part.scale).toHaveLength(3);

  for (let i = 0; i < 3; i += 1) {
    expect(Number.isFinite(part.offset[i])).toBe(true);
    expect(Number.isFinite(part.rotationRad[i])).toBe(true);
    expect(Number.isFinite(part.scale[i])).toBe(true);
    expect(part.scale[i]).toBeGreaterThan(0);
  }

  expect(Number.isFinite(part.emissiveIntensity)).toBe(true);
  expect(part.emissiveIntensity).toBeGreaterThanOrEqual(0);

  const resolvedHex = resolvePartColorHex(profile, part.colorRole);
  expect(resolvedHex).toMatch(HEX_COLOR_REGEX);
}

describe('proceduralRacePartsEngine (Phase 18 — Procedural Race Body Parts & Silhouette Accessories)', () => {
  describe('resolveProceduralLodForThermal', () => {
    it('maps thermal presets to expected procedural LOD tiers with balanced fallback', () => {
      expect(resolveProceduralLodForThermal('ultra_cool')).toBe('low');
      expect(resolveProceduralLodForThermal('balanced')).toBe('medium');
      expect(resolveProceduralLodForThermal('high_quality')).toBe('high');
      expect(resolveProceduralLodForThermal(undefined)).toBe('medium');
    });
  });

  describe('resolvePartColorHex', () => {
    it('resolves normalized #rrggbb colors for primary, secondary, and accent roles', () => {
      const profile = resolveRaceVisualProfile('race_11');
      expect(resolvePartColorHex(profile, 'primary')).toBe('#991b1b');
      expect(resolvePartColorHex(profile, 'secondary')).toBe('#450a0a');
      expect(resolvePartColorHex(profile, 'accent')).toBe('#f97316');
    });

    it('expands 3-digit hexes and safely falls back on malformed color strings', () => {
      const customProfile: RaceVisualProfile = {
        ...resolveRaceVisualProfile('race_1'),
        primaryColorHex: '#ABC',
        secondaryColorHex: 'not-a-color',
        accentColorHex: '',
      };

      expect(resolvePartColorHex(customProfile, 'primary')).toBe('#aabbcc');
      expect(resolvePartColorHex(customProfile, 'secondary')).toMatch(HEX_COLOR_REGEX);
      expect(resolvePartColorHex(customProfile, 'accent')).toMatch(HEX_COLOR_REGEX);
    });
  });

  describe('buildProceduralRacePartsPlan — traits & archetype silhouettes', () => {
    it('generates wings, horns, armor, aura, and tail for draconic profiles', () => {
      const draconicProfile = resolveRaceVisualProfile('race_11');
      const plan = buildProceduralRacePartsPlan(draconicProfile, { presetId: 'high_quality' });

      expect(plan.raceId).toBe('race_11');
      expect(plan.archetype).toBe('draconic');
      expect(plan.lodLevel).toBe('high');

      const wings = plan.parts.filter((p) => p.kind === 'wing_pair');
      const horns = plan.parts.filter((p) => p.kind === 'horn_pair');
      const tails = plan.parts.filter((p) => p.kind === 'tail');
      const chest = plan.parts.filter((p) => p.kind === 'chest_plate');
      const shoulders = plan.parts.filter((p) => p.kind === 'shoulder_armor');
      const auras = plan.parts.filter((p) => p.kind === 'halo_or_aura');

      expect(wings).toHaveLength(2);
      expect(wings.every((w) => w.attachSocket === 'back')).toBe(true);
      expect(wings[0].offset[0]).toBe(-wings[1].offset[0]);
      expect(wings[0].geometryCacheKey).toBe(wings[1].geometryCacheKey);
      expect(wings[0].materialCacheKey).toBe(wings[1].materialCacheKey);

      expect(horns).toHaveLength(2);
      expect(horns.every((h) => h.attachSocket === 'head')).toBe(true);
      expect(horns[0].offset[0]).toBe(-horns[1].offset[0]);
      expect(horns[0].geometryCacheKey).toBe(horns[1].geometryCacheKey);

      expect(tails).toHaveLength(1);
      expect(chest).toHaveLength(1);
      expect(chest[0].attachSocket).toBe('torso');
      expect(shoulders).toHaveLength(2);
      expect(shoulders.every((s) => s.attachSocket === 'shoulders')).toBe(true);
      expect(auras).toHaveLength(1);
      expect(auras[0].emissiveIntensity).toBeGreaterThan(0);

      for (const part of plan.parts) {
        assertValidPartSpec(part, draconicProfile);
      }
    });

    it('produces distinct wing silhouettes for winged, draconic, and undead/vampire profiles', () => {
      const angelPlan = buildProceduralRacePartsPlan(resolveRaceVisualProfile('race_12'), {
        detailLevel: 'high',
      });
      const dragonPlan = buildProceduralRacePartsPlan(resolveRaceVisualProfile('race_11'), {
        detailLevel: 'high',
      });
      const vampirePlan = buildProceduralRacePartsPlan(resolveRaceVisualProfile('race_45'), {
        detailLevel: 'high',
      });

      const angelWing = angelPlan.parts.find((p) => p.kind === 'wing_pair');
      const dragonWing = dragonPlan.parts.find((p) => p.kind === 'wing_pair');
      const vampireWing = vampirePlan.parts.find((p) => p.kind === 'wing_pair');

      expect(angelWing).toBeDefined();
      expect(dragonWing).toBeDefined();
      expect(vampireWing).toBeDefined();

      expect(angelWing!.geometryCacheKey).not.toBe(dragonWing!.geometryCacheKey);
      expect(angelWing!.geometryCacheKey).not.toBe(vampireWing!.geometryCacheKey);
      expect(dragonWing!.geometryCacheKey).not.toBe(vampireWing!.geometryCacheKey);

      // Vampire also carries a cape and subtle aura
      expect(vampirePlan.parts.some((p) => p.kind === 'cape' && p.attachSocket === 'back')).toBe(
        true,
      );
      expect(vampirePlan.parts.some((p) => p.kind === 'halo_or_aura')).toBe(true);

      // Winged angel gets a head halo
      expect(
        angelPlan.parts.some((p) => p.kind === 'halo_or_aura' && p.attachSocket === 'head'),
      ).toBe(true);
    });

    it('generates archetype-specific mechanical_core, fin_crest, and beastkin tail accents', () => {
      const mechProfile = resolveRaceVisualProfile('race_21');
      const mechPlan = buildProceduralRacePartsPlan(mechProfile, { detailLevel: 'high' });
      const mechCore = mechPlan.parts.find((p) => p.kind === 'mechanical_core');
      expect(mechCore).toBeDefined();
      expect(mechCore!.attachSocket).toBe('torso');
      expect(mechCore!.emissiveIntensity).toBeGreaterThan(0);

      const aquaticProfile = resolveRaceVisualProfile('race_18');
      const aquaticPlan = buildProceduralRacePartsPlan(aquaticProfile, { detailLevel: 'high' });
      const finCrest = aquaticPlan.parts.find((p) => p.kind === 'fin_crest');
      expect(finCrest).toBeDefined();
      expect(finCrest!.attachSocket).toBe('head');

      const beastProfile = resolveRaceVisualProfile('race_17');
      const beastPlan = buildProceduralRacePartsPlan(beastProfile, { detailLevel: 'high' });
      expect(beastPlan.parts.some((p) => p.kind === 'tail')).toBe(true);
      expect(beastPlan.parts.some((p) => p.kind === 'cape')).toBe(true);

      const elfProfile = resolveRaceVisualProfile('race_2');
      const elfPlan = buildProceduralRacePartsPlan(elfProfile, { detailLevel: 'high' });
      expect(elfPlan.parts.some((p) => p.kind === 'cape')).toBe(true);
      expect(elfPlan.parts.some((p) => p.kind === 'halo_or_aura')).toBe(true);
    });
  });

  describe('thermal LOD budgets & numeric invariants', () => {
    it('keeps ultra_cool / low LOD strictly lighter and tightly bounded vs high_quality / high', () => {
      const showcaseRaceIds = [
        'race_1', // armored humanoid
        'race_11', // draconic
        'race_12', // winged angel
        'race_18', // aquatic
        'race_21', // mechanical
        'race_45', // undead vampire
      ];

      for (const raceId of showcaseRaceIds) {
        const profile = resolveRaceVisualProfile(raceId);
        const lowPlan = buildProceduralRacePartsPlan(profile, { presetId: 'ultra_cool' });
        const highPlan = buildProceduralRacePartsPlan(profile, { presetId: 'high_quality' });

        expect(lowPlan.lodLevel).toBe('low');
        expect(highPlan.lodLevel).toBe('high');

        expect(lowPlan.parts.length).toBeLessThanOrEqual(highPlan.parts.length);
        expect(lowPlan.parts.length).toBeLessThanOrEqual(4);
        expect(lowPlan.estimatedTriangles).toBeLessThan(highPlan.estimatedTriangles);
        expect(lowPlan.estimatedTriangles).toBeLessThanOrEqual(120);

        // Armor on 'low' omits shoulder pauldrons to conserve triangles
        expect(lowPlan.parts.some((p) => p.kind === 'shoulder_armor')).toBe(false);
      }
    });

    it('produces finite, deterministic, cache-keyed parts across all 100 canonical races without splitting pairs', () => {
      for (const raceId of CANONICAL_100_RACE_IDS) {
        const profile = resolveRaceVisualProfile(raceId);
        const lowA = buildProceduralRacePartsPlan(profile, { presetId: 'ultra_cool' });
        const lowB = buildProceduralRacePartsPlan(profile, { detailLevel: 'low' });
        const high = buildProceduralRacePartsPlan(profile, { presetId: 'high_quality' });

        expect(lowA).toEqual(lowB);
        expect(lowA.parts.length).toBeLessThanOrEqual(high.parts.length);
        expect(lowA.estimatedTriangles).toBeLessThanOrEqual(high.estimatedTriangles);
        expect(lowA.estimatedTriangles).toBeLessThanOrEqual(120);

        // Symmetric pairs must never be half-emitted
        for (const plan of [lowA, high]) {
          expect(plan.parts.filter((p) => p.kind === 'wing_pair').length % 2).toBe(0);
          expect(plan.parts.filter((p) => p.kind === 'horn_pair').length % 2).toBe(0);
          expect(plan.parts.filter((p) => p.kind === 'shoulder_armor').length % 2).toBe(0);

          for (const part of plan.parts) {
            assertValidPartSpec(part, profile);
          }
        }
      }
    });

    it('guards against non-finite scaleMultiplier and corrupted inputs safely', () => {
      const corruptedProfile: RaceVisualProfile = {
        ...resolveRaceVisualProfile('race_11'),
        raceId: '   ',
        traits: {
          hasWings: true,
          hasHorns: true,
          hasCape: true,
          hasArmor: true,
          hasAura: true,
          scaleMultiplier: Number.NaN,
        },
      };

      const plan = buildProceduralRacePartsPlan(corruptedProfile, { presetId: 'balanced' });
      expect(plan.raceId).toBe('race_1');
      expect(Number.isFinite(plan.estimatedTriangles)).toBe(true);
      expect(plan.parts.length).toBeGreaterThan(0);

      for (const part of plan.parts) {
        assertValidPartSpec(part, corruptedProfile);
      }
    });
  });
});
