import { describe, expect, it } from 'vitest';
import { ALL_RACES, RACE_CATEGORIES } from '../../data/raceData';
import {
  RACE_CATALOG_CATEGORY_PILLS,
  filterRacesCatalog,
  getRaceCategoryCounts,
  normalizeRaceSearchText,
} from '../raceCatalogFilterEngine';

describe('raceCatalogFilterEngine (Phase 7 — 100-Race Category Filter & Search)', () => {
  it('returns all 100 races for category "all" with empty or whitespace query without mutating input', () => {
    const snapshotIds = ALL_RACES.map((r) => r.id);

    const defaultResult = filterRacesCatalog(ALL_RACES);
    const allEmptyResult = filterRacesCatalog(ALL_RACES, { category: 'all', query: '' });
    const whitespaceResult = filterRacesCatalog(ALL_RACES, {
      category: 'all',
      query: '   \t\n  ',
    });

    expect(defaultResult).toHaveLength(100);
    expect(allEmptyResult).toHaveLength(100);
    expect(whitespaceResult).toHaveLength(100);
    expect(allEmptyResult).not.toBe(ALL_RACES);
    expect(ALL_RACES.map((r) => r.id)).toEqual(snapshotIds);
  });

  it('returns exact 20 races for each of the 5 canonical categories and getRaceCategoryCounts sums to 100', () => {
    const counts = getRaceCategoryCounts(ALL_RACES);

    expect(counts.total).toBe(100);
    expect(counts.all).toBe(100);
    expect(RACE_CATALOG_CATEGORY_PILLS).toHaveLength(6);

    let categorySum = 0;
    for (const category of RACE_CATEGORIES) {
      const filtered = filterRacesCatalog(ALL_RACES, { category, query: '' });
      expect(filtered).toHaveLength(20);
      expect(filtered.every((race) => race.category === category)).toBe(true);
      expect(counts.byCategory[category]).toBe(20);
      categorySum += counts.byCategory[category];
    }

    expect(categorySum).toBe(100);
  });

  it('normalizes Persian/Arabic characters (ي vs ی, ك vs ک), digits, and ZWNJ deterministically', () => {
    expect(normalizeRaceSearchText('  كيهاني  ')).toBe('کیهانی');
    expect(normalizeRaceSearchText('يک ۲۳ ٤٥')).toBe('یک 23 45');
    expect(normalizeRaceSearchText('  RACE_100  ')).toBe('race_100');

    // Arabic ك and ي match Persian ک and ی in race names & bonuses
    const withPersianChars = filterRacesCatalog(ALL_RACES, {
      category: 'all',
      query: 'اورک',
    });
    const withArabicKaf = filterRacesCatalog(ALL_RACES, {
      category: 'all',
      query: 'اورك',
    });
    expect(withPersianChars.length).toBeGreaterThan(0);
    expect(withArabicKaf.map((r) => r.id)).toEqual(withPersianChars.map((r) => r.id));

    const withPersianYeh = filterRacesCatalog(ALL_RACES, {
      category: 'all',
      query: 'کیهانی',
    });
    const withArabicYehAndKaf = filterRacesCatalog(ALL_RACES, {
      category: 'all',
      query: 'كيهاني',
    });
    expect(withPersianYeh.length).toBeGreaterThanOrEqual(20);
    expect(withArabicYehAndKaf.map((r) => r.id)).toEqual(withPersianYeh.map((r) => r.id));

    // Persian and Arabic-Indic digits match ASCII digits in IDs and bonuses
    const byAsciiId = filterRacesCatalog(ALL_RACES, { query: 'RACE_100' });
    const byPersianDigitsId = filterRacesCatalog(ALL_RACES, { query: 'race_۱۰۰' });
    const byArabicDigitsId = filterRacesCatalog(ALL_RACES, { query: 'race_١٠٠' });
    expect(byAsciiId).toHaveLength(1);
    expect(byAsciiId[0].id).toBe('race_100');
    expect(byPersianDigitsId.map((r) => r.id)).toEqual(['race_100']);
    expect(byArabicDigitsId.map((r) => r.id)).toEqual(['race_100']);

    // Category filter also normalizes ZWNJ / Arabic chars
    const mutantWithSpace = filterRacesCatalog(ALL_RACES, { category: 'جهش يافته' });
    expect(mutantWithSpace).toHaveLength(20);
  });

  it('matches English/ID names, title/archetype, trait summary, and supports combined category + query filters', () => {
    const syntheticRaces = [
      {
        id: 'race_alpha',
        name: 'ستاره‌نوردان',
        nameEn: 'Starfarers',
        category: 'کیهانی',
        title: 'نگهبانان سحابی',
        archetype: 'celestial',
        traitSummary: 'سرعت سفر میان‌ستاره‌ای بالا',
      },
      {
        id: 'race_beta',
        name: 'آهن‌تنان',
        nameEn: 'Ironborn',
        category: 'علمی-تخیلی',
        title: 'استادان کوره',
        archetype: 'cybernetic',
        traitSummary: 'تولید انرژی صنعتی پایدار',
      },
    ];

    expect(filterRacesCatalog(syntheticRaces, { query: 'STARFARERS' })).toHaveLength(1);
    expect(filterRacesCatalog(syntheticRaces, { query: 'cybernetic' })).toHaveLength(1);
    expect(filterRacesCatalog(syntheticRaces, { query: 'سفر میان ستاره ای' })).toHaveLength(1);
    expect(
      filterRacesCatalog(syntheticRaces, { category: 'کیهانی', query: 'cybernetic' })
    ).toHaveLength(0);

    // Combined category + query on canonical 100-race catalog
    const dragonInMythic = filterRacesCatalog(ALL_RACES, {
      category: 'اساطیری',
      query: 'اژدها',
    });
    expect(dragonInMythic.length).toBeGreaterThan(0);
    expect(dragonInMythic.every((r) => r.category === 'اساطیری')).toBe(true);

    // Non-matching query yields empty result safely
    const noMatches = filterRacesCatalog(ALL_RACES, {
      category: 'فانتزی',
      query: 'عبارت-ناموجود-۹۹۹۹',
    });
    expect(noMatches).toEqual([]);
  });
});
