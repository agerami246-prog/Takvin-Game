import { afterEach, describe, expect, it } from 'vitest';
import { WILDLIFE_SPECIES } from '../../data/wildlifeSpecies';
import { BEAST_SPECIES } from '../beastTamingEngine';
import {
  ANIMAL_BIOME_AFFINITIES,
  ANIMAL_LOCOMOTION_TYPES,
  ANIMAL_RARITY_TIERS,
  CANONICAL_ANIMAL_CATALOG,
  DEFAULT_AVAILABLE_ANIMAL_GLB_PATHS,
  DEFAULT_CANONICAL_ANIMAL_ID,
  MAX_ANIMAL_GLB_SIZE_KB,
  clearAnimalGlbOverrides,
  evaluateAnimalGlbBudget,
  filterAnimalsByBiome,
  getMythicalAnimals,
  normalizeAnimalId,
  registerAnimalGlbOverride,
  resolveAnimalGlbBudgetPolicy,
  resolveAnimalVisualProfile,
  resolveHybridAnimalRenderPlan,
  type AnimalBiomeAffinity,
} from '../animalVisualRegistryEngine';

const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

describe('animalVisualRegistryEngine (Phase 21 — 100-Animal & Mythical Creature Visual Registry)', () => {
  afterEach(() => {
    clearAnimalGlbOverrides();
  });

  it('exposes at least 100 unique canonical animals with valid Persian names, hex colors, finite scales, and <= 500 KB budgets', () => {
    expect(CANONICAL_ANIMAL_CATALOG.length).toBeGreaterThanOrEqual(100);

    const uniqueIds = new Set<string>();
    const rarityCoverage = new Set<string>();
    const locomotionCoverage = new Set<string>();

    for (const entry of CANONICAL_ANIMAL_CATALOG) {
      expect(entry.animalId.trim().length).toBeGreaterThan(0);
      expect(uniqueIds.has(entry.animalId)).toBe(false);
      uniqueIds.add(entry.animalId);

      expect(entry.nameFa.trim().length).toBeGreaterThan(0);
      expect(ANIMAL_RARITY_TIERS).toContain(entry.rarity);
      expect(ANIMAL_BIOME_AFFINITIES).toContain(entry.biome);
      expect(ANIMAL_LOCOMOTION_TYPES).toContain(entry.locomotion);

      rarityCoverage.add(entry.rarity);
      locomotionCoverage.add(entry.locomotion);

      expect(entry.primaryColorHex).toMatch(HEX_COLOR_PATTERN);
      expect(entry.secondaryColorHex).toMatch(HEX_COLOR_PATTERN);
      expect(entry.accentColorHex).toMatch(HEX_COLOR_PATTERN);

      expect(Number.isFinite(entry.scaleMultiplier)).toBe(true);
      expect(entry.scaleMultiplier).toBeGreaterThan(0);
      expect(entry.scaleMultiplier).toBeLessThanOrEqual(2.5);

      expect(Number.isFinite(entry.maxGlbSizeKb)).toBe(true);
      expect(entry.maxGlbSizeKb).toBeGreaterThan(0);
      expect(entry.maxGlbSizeKb).toBeLessThanOrEqual(500);
      expect(entry.maxGlbSizeKb).toBeLessThanOrEqual(MAX_ANIMAL_GLB_SIZE_KB);
    }

    expect(uniqueIds.size).toBe(CANONICAL_ANIMAL_CATALOG.length);
    expect(rarityCoverage.size).toBe(ANIMAL_RARITY_TIERS.length);
    expect(locomotionCoverage.size).toBe(ANIMAL_LOCOMOTION_TYPES.length);

    // Respects all existing canonical IDs from WILDLIFE_SPECIES and BEAST_SPECIES without breaking them
    for (const species of WILDLIFE_SPECIES) {
      const resolved = resolveAnimalVisualProfile(species.id);
      expect(resolved.animalId).toBe(species.id);
      expect(resolved.nameFa).toBe(species.name);
    }
    for (const beast of BEAST_SPECIES) {
      const resolved = resolveAnimalVisualProfile(beast.id);
      expect(resolved.animalId).toBe(beast.id);
      expect(resolved.isMythical).toBe(true);
      expect(resolved.rarity).toBe('mythical');
    }
  });

  it('resolves iconic mythical creatures (phoenix / ققنوس, dragon, griffin, simurgh, leviathan, unicorn) with mythical rarity and aura', () => {
    const mythicalLookups = [
      'phoenix',
      'ققنوس',
      'fire_dragon',
      'اژدهای آتشین',
      'dragon',
      'griffin',
      'گریفین',
      'simurgh',
      'سیمرغ',
      'leviathan',
      'لویاتان',
      'unicorn',
      'تک‌شاخ',
      'star_phoenix',
      'solar_dragon',
    ];

    for (const idOrName of mythicalLookups) {
      const profile = resolveAnimalVisualProfile(idOrName);
      expect(profile.isMythical).toBe(true);
      expect(profile.rarity).toBe('mythical');
      expect(profile.hasAura).toBe(true);
      expect(profile.nameFa.trim().length).toBeGreaterThan(0);
    }

    const phoenixById = resolveAnimalVisualProfile('phoenix');
    const phoenixByFa = resolveAnimalVisualProfile('ققنوس');
    expect(phoenixByFa).toEqual(phoenixById);
    expect(phoenixById.hasWings).toBe(true);
    expect(phoenixById.locomotion).toBe('avian');

    const fireDragon = resolveAnimalVisualProfile('fire_dragon');
    const dragonAlias = resolveAnimalVisualProfile('dragon');
    expect(dragonAlias).toEqual(fireDragon);
    expect(fireDragon.hasWings).toBe(true);
    expect(fireDragon.hasTail).toBe(true);
  });

  it('filters fauna accurately across all 8 biomes and returns canonical mythical creatures', () => {
    for (const biome of ANIMAL_BIOME_AFFINITIES) {
      const animals = filterAnimalsByBiome(biome);
      expect(animals.length).toBeGreaterThan(0);
      for (const animal of animals) {
        expect(animal.biome).toBe(biome);
      }
    }

    // Invalid biome degrades safely to empty array
    expect(filterAnimalsByBiome('invalid_biome' as AnimalBiomeAffinity)).toEqual([]);

    const mythical = getMythicalAnimals();
    expect(mythical.length).toBeGreaterThanOrEqual(10);
    const mythicalIds = new Set(mythical.map((entry) => entry.animalId));
    expect(mythicalIds.has('phoenix')).toBe(true);
    expect(mythicalIds.has('fire_dragon')).toBe(true);
    expect(mythicalIds.has('griffin')).toBe(true);
    expect(mythicalIds.has('simurgh')).toBe(true);
    expect(mythicalIds.has('leviathan')).toBe(true);
    expect(mythicalIds.has('unicorn')).toBe(true);

    for (const creature of mythical) {
      expect(creature.isMythical).toBe(true);
      expect(creature.rarity).toBe('mythical');
      expect(creature.hasAura).toBe(true);
    }
  });

  it('resolves hybrid glb_asset vs procedural_fallback plans cleanly, honoring overrides, availability, and thermal budgets', () => {
    // 1. Configured GLB present in Set -> glb_asset
    const phoenixPlan = resolveHybridAnimalRenderPlan('phoenix', {
      availableGlbPaths: DEFAULT_AVAILABLE_ANIMAL_GLB_PATHS,
      thermalPresetId: 'balanced',
    });
    expect(phoenixPlan.mode).toBe('glb_asset');
    expect(phoenixPlan.glbPath).toBe('/models/animal_bird.glb');
    expect(phoenixPlan.fallbackReason).toBeUndefined();

    // 2. Configured GLB present in Array -> glb_asset
    const dragonPlan = resolveHybridAnimalRenderPlan('fire_dragon', {
      availableGlbPaths: ['/models/dragon_beast.glb'],
      thermalPresetId: 'high_quality',
    });
    expect(dragonPlan.mode).toBe('glb_asset');
    expect(dragonPlan.glbPath).toBe('/models/dragon_beast.glb');
    expect(dragonPlan.fallbackReason).toBeUndefined();

    // 3. Configured GLB missing from availableGlbPaths -> GLB_UNAVAILABLE
    const missingGlbPlan = resolveHybridAnimalRenderPlan('fire_dragon', {
      availableGlbPaths: new Set<string>(['/models/animal_turtle.glb']),
    });
    expect(missingGlbPlan.mode).toBe('procedural_fallback');
    expect(missingGlbPlan.glbPath).toBeNull();
    expect(missingGlbPlan.fallbackReason).toBe('GLB_UNAVAILABLE');

    // 4. Animal with no configured GLB -> NO_GLB_CONFIGURED
    const simurghDefault = resolveHybridAnimalRenderPlan('simurgh');
    expect(simurghDefault.mode).toBe('procedural_fallback');
    expect(simurghDefault.glbPath).toBeNull();
    expect(simurghDefault.fallbackReason).toBe('NO_GLB_CONFIGURED');

    // 5. forceProcedural: true overrides even available GLBs -> THERMAL_FORCE_PROCEDURAL
    const thermalForced = resolveHybridAnimalRenderPlan('phoenix', {
      availableGlbPaths: DEFAULT_AVAILABLE_ANIMAL_GLB_PATHS,
      thermalPresetId: 'ultra_cool',
      forceProcedural: true,
    });
    expect(thermalForced.mode).toBe('procedural_fallback');
    expect(thermalForced.glbPath).toBeNull();
    expect(thermalForced.fallbackReason).toBe('THERMAL_FORCE_PROCEDURAL');

    // 6. Runtime override immediately enables glb_asset for a procedural-only creature
    registerAnimalGlbOverride('  SIMURGH  ', ' /models/animals/simurgh_custom.glb ');
    const simurghOverridden = resolveHybridAnimalRenderPlan('simurgh', {
      availableGlbPaths: ['/models/animals/simurgh_custom.glb'],
    });
    expect(simurghOverridden.mode).toBe('glb_asset');
    expect(simurghOverridden.glbPath).toBe('/models/animals/simurgh_custom.glb');
    expect(simurghOverridden.fallbackReason).toBeUndefined();

    // Persian name resolves the same override
    expect(resolveAnimalVisualProfile('سیمرغ').glbPath).toBe('/models/animals/simurgh_custom.glb');

    // Passing null disables GLB for a previously GLB-backed animal
    registerAnimalGlbOverride('phoenix', null);
    const phoenixDisabled = resolveHybridAnimalRenderPlan('phoenix', {
      availableGlbPaths: DEFAULT_AVAILABLE_ANIMAL_GLB_PATHS,
    });
    expect(phoenixDisabled.mode).toBe('procedural_fallback');
    expect(phoenixDisabled.fallbackReason).toBe('NO_GLB_CONFIGURED');

    // clearAnimalGlbOverrides cleanly restores defaults
    clearAnimalGlbOverrides();
    expect(resolveHybridAnimalRenderPlan('simurgh').fallbackReason).toBe('NO_GLB_CONFIGURED');
    expect(
      resolveHybridAnimalRenderPlan('phoenix', {
        availableGlbPaths: DEFAULT_AVAILABLE_ANIMAL_GLB_PATHS,
      }).mode,
    ).toBe('glb_asset');

    // 7. Thermal GLB metadata budget enforcement
    const ultraCoolPolicy = resolveAnimalGlbBudgetPolicy('ultra_cool');
    expect(ultraCoolPolicy.maxFileSizeKb).toBeLessThanOrEqual(500);

    const oversizedPlan = resolveHybridAnimalRenderPlan('phoenix', {
      availableGlbPaths: DEFAULT_AVAILABLE_ANIMAL_GLB_PATHS,
      thermalPresetId: 'ultra_cool',
      glbMetadata: {
        path: '/models/animal_bird.glb',
        fileSizeKb: 420,
        triangles: 1200,
        drawCalls: 2,
      },
    });
    expect(oversizedPlan.mode).toBe('procedural_fallback');
    expect(oversizedPlan.fallbackReason).toBe('THERMAL_FORCE_PROCEDURAL');

    const okBudget = evaluateAnimalGlbBudget(
      'phoenix',
      { path: '/models/animal_bird.glb', fileSizeKb: 280, triangles: 1100, drawCalls: 2 },
      'ultra_cool',
    );
    expect(okBudget.allowed).toBe(true);
  });

  it('handles null, undefined, empty, whitespace, and unknown animal IDs deterministically without throwing', () => {
    expect(normalizeAnimalId(undefined)).toBe(DEFAULT_CANONICAL_ANIMAL_ID);
    expect(normalizeAnimalId(null)).toBe(DEFAULT_CANONICAL_ANIMAL_ID);
    expect(normalizeAnimalId('')).toBe(DEFAULT_CANONICAL_ANIMAL_ID);
    expect(normalizeAnimalId('   \t\n  ')).toBe(DEFAULT_CANONICAL_ANIMAL_ID);
    expect(normalizeAnimalId('  Phoenix  ')).toBe('phoenix');

    expect(() => resolveAnimalVisualProfile(undefined)).not.toThrow();
    expect(() => resolveAnimalVisualProfile(null)).not.toThrow();
    expect(() => resolveAnimalVisualProfile('')).not.toThrow();
    expect(() => resolveHybridAnimalRenderPlan(null)).not.toThrow();
    expect(() => resolveHybridAnimalRenderPlan(undefined, { forceProcedural: true })).not.toThrow();
    expect(() => registerAnimalGlbOverride('   ', '/models/ignored.glb')).not.toThrow();

    const defaultProfile = resolveAnimalVisualProfile(null);
    expect(defaultProfile.animalId).toBe(DEFAULT_CANONICAL_ANIMAL_ID);
    expect(defaultProfile.nameFa.trim().length).toBeGreaterThan(0);

    // Deterministic synthetic fallback for unknown/custom IDs
    const unknownA = resolveAnimalVisualProfile('custom_frost_wyrm_77');
    const unknownB = resolveAnimalVisualProfile('custom_frost_wyrm_77');
    expect(unknownA).toEqual(unknownB);
    expect(unknownA.animalId).toBe('custom_frost_wyrm_77');
    expect(unknownA.nameFa.trim().length).toBeGreaterThan(0);
    expect(unknownA.primaryColorHex).toMatch(HEX_COLOR_PATTERN);
    expect(unknownA.secondaryColorHex).toMatch(HEX_COLOR_PATTERN);
    expect(unknownA.accentColorHex).toMatch(HEX_COLOR_PATTERN);
    expect(Number.isFinite(unknownA.scaleMultiplier)).toBe(true);
    expect(unknownA.maxGlbSizeKb).toBeLessThanOrEqual(500);
    expect(unknownA.glbPath).toBeNull();

    const unknownPlan = resolveHybridAnimalRenderPlan('custom_unknown_critter_xyz');
    expect(unknownPlan.mode).toBe('procedural_fallback');
    expect(unknownPlan.fallbackReason).toBe('NO_GLB_CONFIGURED');
    expect(unknownPlan.profile.animalId).toBe('custom_unknown_critter_xyz');
  });
});
