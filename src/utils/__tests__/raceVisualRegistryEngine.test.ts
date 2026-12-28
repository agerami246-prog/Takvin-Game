import { afterEach, describe, expect, it } from 'vitest';
import { ALL_RACES } from '../../data/raceData';
import {
  mapRaceToCharacterRecipe,
  resolveCharacterHybridRenderPlan,
} from '../../data/characterRigConfig';
import {
  resolveCanonicalRaceRenderPlan,
  resolveRaceVisualProfile as resolveLegacyArchetypeProfile,
} from '../raceArchetypeVisuals';
import {
  CANONICAL_100_RACE_IDS,
  DEFAULT_AVAILABLE_RACE_GLB_PATHS,
  DEFAULT_CANONICAL_RACE_ID,
  MAX_RACE_GLB_SIZE_KB,
  RACE_VISUAL_ARCHETYPES,
  clearRaceGlbOverrides,
  getAllRegisteredRaceVisualProfiles,
  normalizeRaceId,
  registerRaceGlbOverride,
  resolveHybridRaceRenderPlan,
  resolveRaceVisualProfile,
} from '../raceVisualRegistryEngine';

const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

describe('raceVisualRegistryEngine (Phase 16 — 100-Race Visual Registry & Hybrid Fallback)', () => {
  afterEach(() => {
    clearRaceGlbOverrides();
  });

  it('deterministically resolves valid visual profiles across all 100 canonical races plus custom IDs', () => {
    const raceIds105 = [
      ...CANONICAL_100_RACE_IDS,
      'custom_nebula_nomad',
      'obsidian_sentinel',
      'solar_seraphim',
      'void_crawler_99',
      'emerald_alchemist',
    ];

    const firstPass = getAllRegisteredRaceVisualProfiles(raceIds105);
    const secondPass = getAllRegisteredRaceVisualProfiles(raceIds105);

    expect(firstPass).toHaveLength(105);
    expect(firstPass).toEqual(secondPass);

    const archetypeCoverage = new Set<string>();
    const colorSignatures = new Set<string>();

    for (const profile of firstPass) {
      expect(profile.raceId.trim().length).toBeGreaterThan(0);
      expect(RACE_VISUAL_ARCHETYPES).toContain(profile.archetype);
      archetypeCoverage.add(profile.archetype);

      expect(profile.primaryColorHex).toMatch(HEX_COLOR_PATTERN);
      expect(profile.secondaryColorHex).toMatch(HEX_COLOR_PATTERN);
      expect(profile.accentColorHex).toMatch(HEX_COLOR_PATTERN);
      colorSignatures.add(
        `${profile.primaryColorHex}|${profile.secondaryColorHex}|${profile.accentColorHex}`,
      );

      expect(Number.isFinite(profile.traits.scaleMultiplier)).toBe(true);
      expect(profile.traits.scaleMultiplier).toBeGreaterThan(0.5);
      expect(profile.traits.scaleMultiplier).toBeLessThan(1.6);

      expect(Number.isFinite(profile.maxGlbSizeKb)).toBe(true);
      expect(profile.maxGlbSizeKb).toBeGreaterThan(0);
      expect(profile.maxGlbSizeKb).toBeLessThanOrEqual(500);
      expect(profile.maxGlbSizeKb).toBe(MAX_RACE_GLB_SIZE_KB);
    }

    // All 10 archetypes should be actively represented across the 100-race roster
    expect(archetypeCoverage.size).toBe(RACE_VISUAL_ARCHETYPES.length);
    // Substantial palette diversity across 105 races
    expect(colorSignatures.size).toBeGreaterThanOrEqual(90);

    // Every canonical race in ALL_RACES is covered by both ID and Persian name
    for (const race of ALL_RACES) {
      const byId = resolveRaceVisualProfile(race.id);
      const byName = resolveRaceVisualProfile(race.name);
      expect(byId.raceId).toBe(race.id);
      expect(byName.raceId).toBe(race.id);
      expect(byName).toEqual(byId);
    }
  });

  it('matches thematic races to lore-accurate archetypes and traits', () => {
    const vampireById = resolveRaceVisualProfile('race_45');
    expect(vampireById.archetype).toBe('undead');
    expect(vampireById.traits.hasCape).toBe(true);
    expect(vampireById.traits.hasAura).toBe(true);

    const vampireCustom = resolveRaceVisualProfile('Vampire_Lord');
    expect(vampireCustom.archetype).toBe('undead');
    expect(vampireCustom.traits.hasCape).toBe(true);
    expect(vampireCustom.traits.hasAura).toBe(true);

    const dragonById = resolveRaceVisualProfile('race_11');
    expect(dragonById.archetype).toBe('draconic');
    expect(dragonById.traits.hasWings).toBe(true);
    expect(dragonById.traits.hasHorns).toBe(true);

    const draconicCustom = resolveRaceVisualProfile('draconic_wyrm_elder');
    expect(draconicCustom.archetype).toBe('draconic');
    expect(draconicCustom.traits.hasWings).toBe(true);
    expect(draconicCustom.traits.hasHorns).toBe(true);

    const mechanicalById = resolveRaceVisualProfile('race_21');
    expect(mechanicalById.archetype).toBe('mechanical');
    expect(mechanicalById.traits.hasArmor).toBe(true);

    const mechanicalCustom = resolveRaceVisualProfile('mechanical_automaton_v2');
    expect(mechanicalCustom.archetype).toBe('mechanical');
    expect(mechanicalCustom.traits.hasArmor).toBe(true);

    const aquaticById = resolveRaceVisualProfile('race_18');
    expect(aquaticById.archetype).toBe('aquatic');

    const aquaticCustom = resolveRaceVisualProfile('aquatic_triton_guard');
    expect(aquaticCustom.archetype).toBe('aquatic');

    const wingedAngel = resolveRaceVisualProfile('race_12');
    expect(wingedAngel.archetype).toBe('winged');
    expect(wingedAngel.traits.hasWings).toBe(true);

    const hornedDemon = resolveRaceVisualProfile('race_20');
    expect(hornedDemon.archetype).toBe('horned');
    expect(hornedDemon.traits.hasHorns).toBe(true);

    const beastWerewolf = resolveRaceVisualProfile('race_42');
    expect(beastWerewolf.archetype).toBe('beastkin');

    const elementalGiant = resolveRaceVisualProfile('race_48');
    expect(elementalGiant.archetype).toBe('elemental');
    expect(elementalGiant.traits.hasAura).toBe(true);

    const etherealSpirit = resolveRaceVisualProfile('race_14');
    expect(etherealSpirit.archetype).toBe('ethereal');
    expect(etherealSpirit.traits.hasAura).toBe(true);
  });

  it('resolves hybrid glb_asset vs procedural_fallback plans cleanly and honors forceProcedural and overrides', () => {
    // 1. Configured GLB present in availableGlbPaths (Set & Array) -> glb_asset
    const humanWithSet = resolveHybridRaceRenderPlan('race_1', {
      availableGlbPaths: DEFAULT_AVAILABLE_RACE_GLB_PATHS,
      thermalPresetId: 'balanced',
    });
    expect(humanWithSet.mode).toBe('glb_asset');
    expect(humanWithSet.glbPath).toBe('/models/humanoid_knight.glb');
    expect(humanWithSet.fallbackReason).toBeUndefined();

    const dragonWithArray = resolveHybridRaceRenderPlan('race_11', {
      availableGlbPaths: ['/models/dragon_beast.glb'],
      thermalPresetId: 'high_quality',
    });
    expect(dragonWithArray.mode).toBe('glb_asset');
    expect(dragonWithArray.glbPath).toBe('/models/dragon_beast.glb');
    expect(dragonWithArray.fallbackReason).toBeUndefined();

    // 2. Configured GLB missing from availableGlbPaths -> GLB_UNAVAILABLE
    const dragonMissing = resolveHybridRaceRenderPlan('race_11', {
      availableGlbPaths: new Set<string>(['/models/humanoid_base.glb']),
    });
    expect(dragonMissing.mode).toBe('procedural_fallback');
    expect(dragonMissing.glbPath).toBeNull();
    expect(dragonMissing.fallbackReason).toBe('GLB_UNAVAILABLE');
    expect(dragonMissing.profile.archetype).toBe('draconic');

    // 3. Race with no configured GLB -> NO_GLB_CONFIGURED
    const werewolfDefault = resolveHybridRaceRenderPlan('race_42');
    expect(werewolfDefault.mode).toBe('procedural_fallback');
    expect(werewolfDefault.glbPath).toBeNull();
    expect(werewolfDefault.fallbackReason).toBe('NO_GLB_CONFIGURED');

    // 4. forceProcedural overrides even available GLBs -> THERMAL_FORCE_PROCEDURAL
    const thermalForced = resolveHybridRaceRenderPlan('race_1', {
      availableGlbPaths: DEFAULT_AVAILABLE_RACE_GLB_PATHS,
      thermalPresetId: 'ultra_cool',
      forceProcedural: true,
    });
    expect(thermalForced.mode).toBe('procedural_fallback');
    expect(thermalForced.glbPath).toBeNull();
    expect(thermalForced.fallbackReason).toBe('THERMAL_FORCE_PROCEDURAL');

    // 5. Runtime override immediately enables glb_asset for any race without altering gameplay logic
    registerRaceGlbOverride('  RACE_42  ', ' /models/races/werewolf_v1.glb ');
    const werewolfOverridden = resolveHybridRaceRenderPlan('race_42', {
      availableGlbPaths: ['/models/races/werewolf_v1.glb'],
    });
    expect(werewolfOverridden.mode).toBe('glb_asset');
    expect(werewolfOverridden.glbPath).toBe('/models/races/werewolf_v1.glb');
    expect(werewolfOverridden.fallbackReason).toBeUndefined();

    // Passing null override explicitly disables GLB for a previously GLB-backed race
    registerRaceGlbOverride('race_1', null);
    const humanDisabled = resolveHybridRaceRenderPlan('race_1', {
      availableGlbPaths: DEFAULT_AVAILABLE_RACE_GLB_PATHS,
    });
    expect(humanDisabled.mode).toBe('procedural_fallback');
    expect(humanDisabled.fallbackReason).toBe('NO_GLB_CONFIGURED');

    // clearRaceGlbOverrides cleanly restores defaults
    clearRaceGlbOverrides();
    expect(resolveHybridRaceRenderPlan('race_42').fallbackReason).toBe('NO_GLB_CONFIGURED');
    expect(
      resolveHybridRaceRenderPlan('race_1', {
        availableGlbPaths: DEFAULT_AVAILABLE_RACE_GLB_PATHS,
      }).mode,
    ).toBe('glb_asset');
  });

  it('degrades safely on null, undefined, empty, whitespace, and unknown raceId inputs without throwing', () => {
    expect(normalizeRaceId(undefined)).toBe(DEFAULT_CANONICAL_RACE_ID);
    expect(normalizeRaceId(null)).toBe(DEFAULT_CANONICAL_RACE_ID);
    expect(normalizeRaceId('')).toBe(DEFAULT_CANONICAL_RACE_ID);
    expect(normalizeRaceId('   \t\n  ')).toBe(DEFAULT_CANONICAL_RACE_ID);
    expect(normalizeRaceId('  RACE_77  ')).toBe('race_77');

    expect(() => resolveRaceVisualProfile(undefined)).not.toThrow();
    expect(() => resolveRaceVisualProfile(null)).not.toThrow();
    expect(() => resolveRaceVisualProfile('')).not.toThrow();
    expect(() => resolveHybridRaceRenderPlan(null)).not.toThrow();
    expect(() => resolveHybridRaceRenderPlan(undefined, { forceProcedural: true })).not.toThrow();
    expect(() => registerRaceGlbOverride('   ', '/models/ignored.glb')).not.toThrow();

    const defaultProfile = resolveRaceVisualProfile(null);
    expect(defaultProfile.raceId).toBe(DEFAULT_CANONICAL_RACE_ID);
    expect(defaultProfile.primaryColorHex).toMatch(HEX_COLOR_PATTERN);
    expect(Number.isFinite(defaultProfile.traits.scaleMultiplier)).toBe(true);

    const unknownProfile = resolveRaceVisualProfile('completely_unregistered_xyz_999');
    expect(unknownProfile.raceId).toBe('completely_unregistered_xyz_999');
    expect(RACE_VISUAL_ARCHETYPES).toContain(unknownProfile.archetype);
    expect(unknownProfile.primaryColorHex).toMatch(HEX_COLOR_PATTERN);
    expect(unknownProfile.secondaryColorHex).toMatch(HEX_COLOR_PATTERN);
    expect(unknownProfile.accentColorHex).toMatch(HEX_COLOR_PATTERN);
    expect(unknownProfile.maxGlbSizeKb).toBeLessThanOrEqual(500);
  });

  it('integrates cleanly with raceArchetypeVisuals and characterRigConfig for race_51..race_100', () => {
    const planFromArchetypeHelper = resolveCanonicalRaceRenderPlan('race_12', {
      availableGlbPaths: DEFAULT_AVAILABLE_RACE_GLB_PATHS,
    });
    expect(planFromArchetypeHelper.mode).toBe('glb_asset');
    expect(planFromArchetypeHelper.profile.archetype).toBe('winged');

    const planFromRigConfig = resolveCharacterHybridRenderPlan('race_84', {
      forceProcedural: true,
    });
    expect(planFromRigConfig.mode).toBe('procedural_fallback');
    expect(planFromRigConfig.fallbackReason).toBe('THERMAL_FORCE_PROCEDURAL');

    const wave2LegacyProfile = resolveLegacyArchetypeProfile('race_73');
    expect(wave2LegacyProfile.primaryHex).toMatch(HEX_COLOR_PATTERN);
    expect(wave2LegacyProfile.accentHex).toMatch(HEX_COLOR_PATTERN);

    const wave2Recipe = mapRaceToCharacterRecipe({ raceId: 'race_73' });
    expect(wave2Recipe.raceId).toBe('race_73');
    expect(wave2Recipe.outfitColor).toMatch(HEX_COLOR_PATTERN);
    expect(wave2Recipe.emissiveColor).toMatch(HEX_COLOR_PATTERN);
  });
});
