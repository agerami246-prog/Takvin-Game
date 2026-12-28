import { describe, expect, it } from 'vitest';
import { generateDescendantHero, generateHero, buildHeroBirthStory } from '../../data/heroes';
import { ALL_RACES, RACE_CATEGORIES, type RaceCategory } from '../../data/raceData';
import { normalizeLoadedGameSave } from '../../services/gameService';
import type { GameSave, Hero } from '../../types/game';
import {
  pickRecruitableRaceId,
  resolveHeroDisplayRaceProfile,
  resolveHeroRaceProfile,
  summarizeArmyRaceRoster,
} from '../heroRaceSyncEngine';

const PERSIAN_SCRIPT_REGEX = /[\u0600-\u06FF]/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

function createMinimalSchemaV2Hero(overrides: Partial<Hero> = {}): Hero {
  return {
    id: 'hero_legacy_v2',
    name: 'آرش کمانگیر',
    title: 'نگهبان مرزها',
    race: 'نورس شمالی',
    heroClass: 'نگهبان دژ',
    role: 'guardian',
    level: 3,
    maxLevel: 10,
    xp: 45,
    power: 120,
    age: 28,
    ability: 'سپر یخی',
    rarity: 'rare',
    seedId: 'norse',
    knowledgeLevelAtCreation: 4,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('heroRaceSyncEngine — Phase 8 full 100-race sync', () => {
  it('resolves all 100 canonical race IDs (race_1..race_100) with unique non-empty Persian names and finite modifiers', () => {
    expect(ALL_RACES).toHaveLength(100);

    const seenNames = new Set<string>();
    const categoryTotals: Record<RaceCategory, number> = {
      'فانتزی': 0,
      'اساطیری': 0,
      'علمی-تخیلی': 0,
      'کیهانی': 0,
      'جهش‌یافته': 0,
    };

    for (let i = 1; i <= 100; i += 1) {
      const id = `race_${i}`;
      const expectedRace = ALL_RACES.find((r) => r.id === id);
      expect(expectedRace).toBeDefined();

      const profile = resolveHeroRaceProfile(id);

      expect(profile.isCanonical).toBe(true);
      expect(profile.raceId).toBe(id);
      expect(profile.persianName).toBe(expectedRace?.name);
      expect(profile.persianName.trim().length).toBeGreaterThan(0);
      expect(PERSIAN_SCRIPT_REGEX.test(profile.persianName)).toBe(true);
      expect(profile.persianName).not.toMatch(/^race_\d+$/i);
      expect(seenNames.has(profile.persianName)).toBe(false);
      seenNames.add(profile.persianName);

      expect(RACE_CATEGORIES).toContain(profile.category);
      categoryTotals[profile.category] += 1;

      expect(profile.icon.trim().length).toBeGreaterThan(0);
      expect(profile.bonusText.trim().length).toBeGreaterThan(0);
      expect(HEX_COLOR_REGEX.test(profile.primaryColorHex)).toBe(true);
      expect(HEX_COLOR_REGEX.test(profile.secondaryColorHex)).toBe(true);
      expect(HEX_COLOR_REGEX.test(profile.accentColorHex)).toBe(true);

      const numericModifiers = [
        profile.statModifier,
        profile.powerModifier,
        profile.energyModifier,
        profile.wisdomModifier,
        profile.populationModifier,
      ];
      for (const value of numericModifiers) {
        expect(Number.isFinite(value)).toBe(true);
        expect(value).toBeGreaterThan(0);
      }
    }

    expect(seenNames.size).toBe(100);
    for (const cat of RACE_CATEGORIES) {
      expect(categoryTotals[cat]).toBe(20);
    }
  });

  it('normalizes race ID variants, Persian names, and falls back deterministically for unknown legacy IDs', () => {
    const race75 = ALL_RACES[74];
    expect(resolveHeroRaceProfile('  RACE-75  ').persianName).toBe(race75.name);
    expect(resolveHeroRaceProfile('race_۷۵').raceId).toBe('race_75');
    expect(resolveHeroRaceProfile(race75.name).raceId).toBe('race_75');

    const unknown1 = resolveHeroRaceProfile('unknown_legacy_id_xyz');
    const unknown2 = resolveHeroRaceProfile('unknown_legacy_id_xyz');
    expect(unknown1.isCanonical).toBe(false);
    expect(unknown1).toEqual(unknown2);
    expect(unknown1.persianName).toBe('انسان');
    expect(Number.isFinite(unknown1.statModifier)).toBe(true);

    const outOfRange = resolveHeroRaceProfile('race_101');
    expect(outOfRange.isCanonical).toBe(false);
    expect(outOfRange.raceId).toBe('race_1');

    const legacyPersian = resolveHeroRaceProfile('نورس شمالی');
    expect(legacyPersian.isCanonical).toBe(false);
    expect(legacyPersian.persianName).toBe('نورس شمالی');
    expect(legacyPersian.category).toBe('اساطیری');
    expect(Number.isFinite(legacyPersian.powerModifier)).toBe(true);
  });

  it('pickRecruitableRaceId reaches both race_1..race_50 and race_51..race_100 and guards NaN/negative seeds', () => {
    const firstHalf = new Set<string>();
    const secondHalf = new Set<string>();
    const allReached = new Set<string>();

    for (let seed = 0; seed < 100; seed += 1) {
      const picked = pickRecruitableRaceId(seed);
      const match = /^race_(\d+)$/.exec(picked);
      expect(match).not.toBeNull();
      const idx = Number(match?.[1] ?? 0);
      expect(idx).toBeGreaterThanOrEqual(1);
      expect(idx).toBeLessThanOrEqual(100);

      allReached.add(picked);
      if (idx <= 50) firstHalf.add(picked);
      else secondHalf.add(picked);
    }

    expect(firstHalf.size).toBe(50);
    expect(secondHalf.size).toBe(50);
    expect(allReached.size).toBe(100);

    // Honors preferred canonical races across race_51..race_100
    expect(pickRecruitableRaceId(12, 'race_75')).toBe('race_75');
    expect(pickRecruitableRaceId(12, 'race_۹۹')).toBe('race_99');
    expect(pickRecruitableRaceId(12, ALL_RACES[87].name)).toBe(ALL_RACES[87].id);

    // Unsafe seeds (NaN, Infinity, negative) resolve deterministically to canonical race IDs
    const unsafeSeeds = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -1, -50, -9999];
    const negativeSecondHalfReached = new Set<string>();
    for (const seed of unsafeSeeds) {
      const picked = pickRecruitableRaceId(seed);
      expect(picked).toMatch(/^race_([1-9]|[1-9][0-9]|100)$/);
      expect(pickRecruitableRaceId(seed)).toBe(picked);
      const num = Number(picked.replace('race_', ''));
      if (num >= 51) negativeSecondHalfReached.add(picked);
    }
    expect(negativeSecondHalfReached.size).toBeGreaterThanOrEqual(1);
  });

  it('resolves race_51..race_100 hero labels cleanly without showing raw IDs or falling back to default race', () => {
    const race75 = ALL_RACES[74];
    const race92 = ALL_RACES[91];

    const heroWithRawRaceId = createMinimalSchemaV2Hero({
      id: 'hero_75',
      race: 'race_75',
      raceId: 'race_75',
    });
    const profile75 = resolveHeroDisplayRaceProfile(heroWithRawRaceId);
    expect(profile75.raceId).toBe('race_75');
    expect(profile75.persianName).toBe(race75.name);
    expect(profile75.category).toBe(race75.category);

    const heroWithDefaultLabelAndCanonicalId = createMinimalSchemaV2Hero({
      id: 'hero_92',
      race: 'انسان',
      raceId: 'race_92',
    });
    const profile92 = resolveHeroDisplayRaceProfile(heroWithDefaultLabelAndCanonicalId);
    expect(profile92.raceId).toBe('race_92');
    expect(profile92.persianName).toBe(race92.name);
    expect(profile92.category).toBe(race92.category);

    // Army roster summary covers all 100 distinct races with no 50-race cap
    const full100Army: Hero[] = ALL_RACES.map((r, idx) =>
      createMinimalSchemaV2Hero({
        id: `hero_${r.id}`,
        name: `قهرمان_${idx + 1}`,
        race: r.id,
        raceId: r.id,
        power: 100 + idx,
      }),
    );
    const summary = summarizeArmyRaceRoster(full100Army);
    expect(summary.totalHeroes).toBe(100);
    expect(summary.distinctRacesCount).toBe(100);
    expect(summary.representedCategoriesCount).toBe(5);
    expect(summary.entries).toHaveLength(100);
    expect(summary.entries.every((e) => !/^race_\d+$/i.test(e.persianName))).toBe(true);
  });

  it('keeps schemaVersion: 2 saves and hero generation 100% compatible across all 100 races', () => {
    const legacyHero = createMinimalSchemaV2Hero({
      id: 'hero_legacy_norse',
      race: 'نورس شمالی',
    });
    const race85 = ALL_RACES[84];
    const modernRace85Hero = createMinimalSchemaV2Hero({
      id: 'hero_modern_85',
      race: 'race_85',
      raceId: 'race_85',
    });

    const saveV2 = {
      id: 'save_test_phase8',
      userId: 'user_test_phase8',
      schemaVersion: 2,
      planet: {
        name: 'آسمان‌شهر',
        stage: 'civilized',
        era: 4,
        year: 320,
        seedId: 'seed_85',
        race: race85.name,
        raceId: race85.id,
        resources: { population: 150, energy: 70, power: 80, wisdom: 75 },
        history: [],
      },
      heroes: [legacyHero, modernRace85Hero],
      gold: 500,
      diamonds: 20,
      score: 1200,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    } as unknown as GameSave;

    const normalized = normalizeLoadedGameSave(saveV2);
    expect(normalized.schemaVersion).toBe(2);
    expect(normalized.heroes).toHaveLength(2);

    const savedLegacy = normalized.heroes.find((h) => h.id === 'hero_legacy_norse');
    expect(savedLegacy?.race).toBe('نورس شمالی');

    const savedRace85 = normalized.heroes.find((h) => h.id === 'hero_modern_85');
    expect(savedRace85?.raceId).toBe('race_85');
    expect(savedRace85?.race).toBe(race85.name);

    // generateHero honors canonical race_51..race_100 hints and never exposes raw IDs in hero.race or story
    const generated = generateHero('seed_75', 6, {
      planetName: 'سیاره آزمایشی',
      era: 3,
      civilizationRaceId: 'race_75',
    });
    expect(generated.raceId).toBe('race_75');
    expect(generated.race).toBe(ALL_RACES[74].name);
    expect(generated.backstory).toContain(ALL_RACES[74].name);
    expect(generated.backstory).not.toContain('race_75');

    // Legacy hero without backstory still builds a clean story
    const generatedStory = buildHeroBirthStory(modernRace85Hero, 'سیاره آزمایشی', 3);
    expect(generatedStory).toContain(race85.name);
    expect(generatedStory).not.toContain('race_85');

    // Descendant inherits parent's canonical race_85 smoothly
    const child = generateDescendantHero(generated, 7, { planetName: 'سیاره آزمایشی', era: 4 });
    expect(child.raceId).toBe('race_75');
    expect(child.race).toBe(ALL_RACES[74].name);
  });
});
