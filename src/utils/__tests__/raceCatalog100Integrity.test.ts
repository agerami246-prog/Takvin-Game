import { describe, expect, it } from 'vitest';
import {
  ALL_RACES,
  RACE_CATEGORIES,
  findRaceData,
  resolveRaceBonus,
} from '../../data/raceData';
import {
  CANONICAL_100_RACE_IDS,
  DEFAULT_AVAILABLE_RACE_GLB_PATHS,
  MAX_RACE_GLB_SIZE_KB,
  RACE_VISUAL_ARCHETYPES,
  resolveHybridRaceRenderPlan,
  resolveRaceVisualProfile,
} from '../raceVisualRegistryEngine';
import { filterRacesByTab } from '../creationCarouselFilterEngine';

const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;
const PERSIAN_SCRIPT_PATTERN = /[\u0600-\u06FF]/;

describe('raceCatalog100Integrity (Phase 6 — Full 100 Unique Races & Visual Registry Mapping)', () => {
  it('contains exact length 100 with 100 unique IDs, 100 unique non-empty Persian names, and balanced categories', () => {
    expect(ALL_RACES).toHaveLength(100);

    const uniqueIds = new Set<string>();
    const uniqueNames = new Set<string>();
    const categoryCounts = new Map<string, number>();

    for (const race of ALL_RACES) {
      expect(typeof race.id).toBe('string');
      expect(race.id.trim().length).toBeGreaterThan(0);
      uniqueIds.add(race.id);

      expect(typeof race.name).toBe('string');
      expect(race.name.trim().length).toBeGreaterThan(0);
      expect(PERSIAN_SCRIPT_PATTERN.test(race.name)).toBe(true);
      uniqueNames.add(race.name.trim());

      expect(RACE_CATEGORIES).toContain(race.category);
      categoryCounts.set(race.category, (categoryCounts.get(race.category) ?? 0) + 1);

      expect(race.description.trim().length).toBeGreaterThan(0);
      expect(PERSIAN_SCRIPT_PATTERN.test(race.description)).toBe(true);
      expect(race.bonus.trim().length).toBeGreaterThan(0);
      expect(race.icon.trim().length).toBeGreaterThan(0);

      // Every race resolves a valid finite gameplay bonus
      const bonus = resolveRaceBonus(race.id);
      expect(bonus.raceId).toBe(race.id);
      expect(bonus.raceName).toBe(race.name);
      expect(Number.isFinite(bonus.multiplier)).toBe(true);
      expect(bonus.multiplier).toBeGreaterThan(1);
      expect(Number.isFinite(bonus.flatTickBonus)).toBe(true);
      expect(bonus.flatTickBonus).toBeGreaterThanOrEqual(1);
    }

    expect(uniqueIds.size).toBe(100);
    expect(uniqueNames.size).toBe(100);

    // Every canonical ID race_1..race_100 is present and intact (preserving all legacy race_1..race_50 saves)
    for (const canonicalId of CANONICAL_100_RACE_IDS) {
      expect(uniqueIds.has(canonicalId)).toBe(true);
      expect(findRaceData(canonicalId).id).toBe(canonicalId);
    }

    // Balanced distribution across all 5 canonical categories (20 races per category)
    for (const category of RACE_CATEGORIES) {
      expect(categoryCounts.get(category)).toBe(20);
    }

    // Wizard filter list returns all 100 selectable races on 'all' tab without truncation
    expect(filterRacesByTab(ALL_RACES, 'all')).toHaveLength(100);
  });

  it('resolves every single one of the 100 race IDs and Persian names deterministically through raceVisualRegistryEngine with finite properties', () => {
    const representedArchetypes = new Set<string>();
    const paletteSignatures = new Set<string>();

    for (const race of ALL_RACES) {
      const profileByIdA = resolveRaceVisualProfile(race.id);
      const profileByIdB = resolveRaceVisualProfile(race.id);
      const profileByName = resolveRaceVisualProfile(race.name);

      // Deterministic and identical whether queried by ID or Persian name
      expect(profileByIdA).toEqual(profileByIdB);
      expect(profileByName).toEqual(profileByIdA);
      expect(profileByIdA.raceId).toBe(race.id);

      // Valid archetype and valid hex palette with zero undefined values
      expect(RACE_VISUAL_ARCHETYPES).toContain(profileByIdA.archetype);
      representedArchetypes.add(profileByIdA.archetype);

      expect(profileByIdA.primaryColorHex).toMatch(HEX_COLOR_PATTERN);
      expect(profileByIdA.secondaryColorHex).toMatch(HEX_COLOR_PATTERN);
      expect(profileByIdA.accentColorHex).toMatch(HEX_COLOR_PATTERN);
      paletteSignatures.add(
        `${profileByIdA.primaryColorHex}|${profileByIdA.secondaryColorHex}|${profileByIdA.accentColorHex}`,
      );

      // Valid traits (no undefined / NaN)
      const { traits } = profileByIdA;
      expect(typeof traits.hasWings).toBe('boolean');
      expect(typeof traits.hasHorns).toBe('boolean');
      expect(typeof traits.hasCape).toBe('boolean');
      expect(typeof traits.hasArmor).toBe('boolean');
      expect(typeof traits.hasAura).toBe('boolean');
      expect(Number.isFinite(traits.scaleMultiplier)).toBe(true);
      expect(Number.isNaN(traits.scaleMultiplier)).toBe(false);
      expect(traits.scaleMultiplier).toBeGreaterThanOrEqual(0.72);
      expect(traits.scaleMultiplier).toBeLessThanOrEqual(1.38);

      // Valid GLB size ceiling and hybrid render plan resolution
      expect(Number.isFinite(profileByIdA.maxGlbSizeKb)).toBe(true);
      expect(profileByIdA.maxGlbSizeKb).toBeGreaterThan(0);
      expect(profileByIdA.maxGlbSizeKb).toBeLessThanOrEqual(MAX_RACE_GLB_SIZE_KB);

      if (profileByIdA.glbPath !== null) {
        expect(DEFAULT_AVAILABLE_RACE_GLB_PATHS.has(profileByIdA.glbPath)).toBe(true);
      }

      const renderPlan = resolveHybridRaceRenderPlan(race.id, {
        availableGlbPaths: DEFAULT_AVAILABLE_RACE_GLB_PATHS,
        thermalPresetId: 'balanced',
      });
      expect(renderPlan.raceId).toBe(race.id);
      expect(renderPlan.profile).toEqual(profileByIdA);
      if (profileByIdA.glbPath !== null) {
        expect(renderPlan.mode).toBe('glb_asset');
        expect(renderPlan.glbPath).toBe(profileByIdA.glbPath);
      } else {
        expect(renderPlan.mode).toBe('procedural_fallback');
        expect(renderPlan.glbPath).toBeNull();
        expect(renderPlan.fallbackReason).toBe('NO_GLB_CONFIGURED');
      }
    }

    // All 10 archetypes represented and high palette variety across all 100 races
    expect(representedArchetypes.size).toBe(RACE_VISUAL_ARCHETYPES.length);
    expect(paletteSignatures.size).toBeGreaterThanOrEqual(95);
  });
});
