import { describe, expect, it } from 'vitest';
import {
  NAV_CATEGORIES,
  filterNavTabs,
  getAvailableCategories,
  getCategoryBadgeTotal,
  getNextTabForCategory,
  getTabsByCategory,
  groupTabsByCategory,
  resolveCategoryForTab,
  type ModalNavTabItem,
  type NavCategoryId,
} from '../modalNavigationEngine';

const SAMPLE_TABS: ModalNavTabItem[] = [
  {
    id: 'overview',
    category: 'galaxy_fleet',
    labelFa: 'نمای کلی',
    labelEn: 'Overview',
  },
  {
    id: 'fleets',
    category: 'galaxy_fleet',
    labelFa: 'ناوگان‌ها',
    labelEn: 'Fleets',
    badge: 3,
  },
  {
    id: 'macro_economy',
    category: 'empire_economy',
    labelFa: 'اقتصاد کلان',
    labelEn: 'Macro Economy',
    badge: 2,
  },
  {
    id: 'war',
    category: 'combat_secrets',
    labelFa: 'نبرد فضایی',
    labelEn: 'Space Combat',
    alert: true,
    badge: 'NEW',
  },
  {
    id: 'terraforming',
    category: 'evolution_climate',
    labelFa: 'زمینی‌سازی و اقلیم',
    labelEn: 'Terraforming & Climate',
  },
  {
    id: 'language',
    category: 'system_settings',
    labelFa: 'زبان و چیدمان',
    labelEn: 'Language & Layout',
  },
];

describe('modalNavigationEngine', () => {
  it('defines all 7 canonical bilingual categories in priority order', () => {
    expect(NAV_CATEGORIES.map((c) => c.id)).toEqual([
      'galaxy_fleet',
      'empire_economy',
      'combat_secrets',
      'evolution_climate',
      'cosmos_crisis',
      'online_studio',
      'system_settings',
    ]);

    for (const category of NAV_CATEGORIES) {
      expect(category.labelFa.trim().length).toBeGreaterThan(0);
      expect(category.labelEn.trim().length).toBeGreaterThan(0);
      expect(category.accentClass.trim().length).toBeGreaterThan(0);
    }
  });

  it('hides empty categories in getAvailableCategories while preserving canonical order', () => {
    const reversedInput = [...SAMPLE_TABS].reverse();
    const available = getAvailableCategories(reversedInput);

    expect(available.map((c) => c.id)).toEqual([
      'galaxy_fleet',
      'empire_economy',
      'combat_secrets',
      'evolution_climate',
      'system_settings',
    ]);
  });

  it('returns matching tabs for a category in getTabsByCategory', () => {
    const galaxyTabs = getTabsByCategory(SAMPLE_TABS, 'galaxy_fleet');
    expect(galaxyTabs.map((t) => t.id)).toEqual(['overview', 'fleets']);

    const emptyCategoryTabs = getTabsByCategory(SAMPLE_TABS, 'cosmos_crisis');
    expect(emptyCategoryTabs).toEqual([]);

    const unknownCategoryTabs = getTabsByCategory(
      SAMPLE_TABS,
      'nonexistent' as NavCategoryId,
    );
    expect(unknownCategoryTabs).toEqual([]);
  });

  it('resolves category for known and unknown tab IDs safely', () => {
    expect(resolveCategoryForTab(SAMPLE_TABS, 'war')).toBe('combat_secrets');
    expect(resolveCategoryForTab(SAMPLE_TABS, 'language')).toBe('system_settings');
    expect(resolveCategoryForTab(SAMPLE_TABS, 'unknown_tab')).toBe('galaxy_fleet');
    expect(resolveCategoryForTab([], 'overview')).toBe('galaxy_fleet');
  });

  it('keeps current tab if inside target category or jumps to first tab of new category', () => {
    expect(getNextTabForCategory(SAMPLE_TABS, 'galaxy_fleet', 'fleets')).toBe(
      'fleets',
    );
    expect(getNextTabForCategory(SAMPLE_TABS, 'empire_economy', 'fleets')).toBe(
      'macro_economy',
    );
    expect(getNextTabForCategory(SAMPLE_TABS, 'online_studio', 'fleets')).toBeNull();
  });

  it('filters tabs with Persian queries accurately', () => {
    const results = filterNavTabs(SAMPLE_TABS, 'ناوگان');
    expect(results.map((t) => t.id)).toEqual(['fleets']);

    const climateResults = filterNavTabs(SAMPLE_TABS, 'اقلیم');
    expect(climateResults.map((t) => t.id)).toEqual(['terraforming']);
  });

  it('filters tabs with English case-insensitive queries, IDs, and empty/whitespace queries', () => {
    expect(filterNavTabs(SAMPLE_TABS, 'SPACE COMBAT').map((t) => t.id)).toEqual([
      'war',
    ]);
    expect(filterNavTabs(SAMPLE_TABS, 'MACRO_ECONOMY').map((t) => t.id)).toEqual([
      'macro_economy',
    ]);
    expect(filterNavTabs(SAMPLE_TABS, '   ').length).toBe(SAMPLE_TABS.length);
    expect(filterNavTabs(SAMPLE_TABS, '').length).toBe(SAMPLE_TABS.length);
  });

  it('sums finite positive numeric badges and ignores NaN, Infinity, negative, and string values', () => {
    const mixedBadgeTabs: ModalNavTabItem[] = [
      {
        id: 't1',
        category: 'galaxy_fleet',
        labelFa: 'یک',
        labelEn: 'One',
        badge: 4,
      },
      {
        id: 't2',
        category: 'galaxy_fleet',
        labelFa: 'دو',
        labelEn: 'Two',
        badge: Number.NaN,
      },
      {
        id: 't3',
        category: 'galaxy_fleet',
        labelFa: 'سه',
        labelEn: 'Three',
        badge: Number.POSITIVE_INFINITY,
      },
      {
        id: 't4',
        category: 'galaxy_fleet',
        labelFa: 'چهار',
        labelEn: 'Four',
        badge: -5,
      },
      {
        id: 't5',
        category: 'galaxy_fleet',
        labelFa: 'پنج',
        labelEn: 'Five',
        badge: 'HOT',
      },
      {
        id: 't6',
        category: 'galaxy_fleet',
        labelFa: 'شش',
        labelEn: 'Six',
        badge: 6,
      },
    ];

    expect(getCategoryBadgeTotal(mixedBadgeTabs, 'galaxy_fleet')).toBe(10);
    expect(getCategoryBadgeTotal(mixedBadgeTabs, 'cosmos_crisis')).toBe(0);
  });

  it('groups tabs cleanly under available categories in canonical order', () => {
    const grouped = groupTabsByCategory(SAMPLE_TABS);

    expect(grouped.map((g) => g.category.id)).toEqual([
      'galaxy_fleet',
      'empire_economy',
      'combat_secrets',
      'evolution_climate',
      'system_settings',
    ]);
    expect(grouped[0].tabs.map((t) => t.id)).toEqual(['overview', 'fleets']);
    expect(grouped[1].tabs.map((t) => t.id)).toEqual(['macro_economy']);
  });

  it('guards cleanly against empty arrays and null/undefined inputs', () => {
    const nullTabs = null as unknown as ModalNavTabItem[];
    const undefinedTabs = undefined as unknown as ModalNavTabItem[];

    expect(getAvailableCategories([])).toEqual([]);
    expect(getAvailableCategories(nullTabs)).toEqual([]);
    expect(getTabsByCategory(undefinedTabs, 'galaxy_fleet')).toEqual([]);
    expect(resolveCategoryForTab(nullTabs, 'overview')).toBe('galaxy_fleet');
    expect(getNextTabForCategory([], 'galaxy_fleet', 'overview')).toBeNull();
    expect(filterNavTabs(nullTabs, 'test')).toEqual([]);
    expect(filterNavTabs(SAMPLE_TABS, undefined as unknown as string).length).toBe(
      SAMPLE_TABS.length,
    );
    expect(getCategoryBadgeTotal(nullTabs, 'galaxy_fleet')).toBe(0);
    expect(groupTabsByCategory([])).toEqual([]);
    expect(groupTabsByCategory(undefinedTabs)).toEqual([]);
  });
});
