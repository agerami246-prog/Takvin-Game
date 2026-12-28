/**
 * Phase 7 — Lightweight Category Filter & Search Engine for the 100-Race Selection Wizard.
 *
 * Pure, deterministic, zero-side-effect, SSR/test-safe helpers with Persian/Arabic
 * character normalization so searching 100 races in Persian or English is instant and accurate.
 */

import { RACE_CATEGORIES, type RaceCategory } from '../data/raceData';

export type RaceCatalogCategoryFilter = 'all' | RaceCategory;

export interface RaceCatalogCategoryPillOption {
  id: RaceCatalogCategoryFilter;
  labelFa: string;
  icon: string;
}

export interface CatalogFilterableRace {
  id?: string;
  name?: string;
  nameFa?: string;
  nameEn?: string;
  category?: string;
  title?: string;
  archetype?: string;
  traitSummary?: string;
  bonus?: string;
  description?: string;
}

export interface RaceCatalogFilterOptions {
  category?: string | 'all';
  query?: string;
}

export interface RaceCategoryCounts {
  total: number;
  all: number;
  byCategory: Record<RaceCategory, number>;
}

export const RACE_CATALOG_CATEGORY_PILLS: readonly RaceCatalogCategoryPillOption[] = Object.freeze([
  Object.freeze({ id: 'all' as const, labelFa: 'همه', icon: '🌌' }),
  Object.freeze({ id: 'فانتزی' as const, labelFa: 'فانتزی', icon: '🧝' }),
  Object.freeze({ id: 'اساطیری' as const, labelFa: 'اساطیری', icon: '🐉' }),
  Object.freeze({ id: 'علمی-تخیلی' as const, labelFa: 'علمی-تخیلی', icon: '🤖' }),
  Object.freeze({ id: 'کیهانی' as const, labelFa: 'کیهانی', icon: '✨' }),
  Object.freeze({ id: 'جهش‌یافته' as const, labelFa: 'جهش‌یافته', icon: '🧬' }),
]);

const DIGIT_NORMALIZATION_MAP: Readonly<Record<string, string>> = Object.freeze({
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
});

/**
 * Normalizes Persian/Arabic text and Latin input for deterministic substring matching:
 * - Maps Arabic ي/ى to Persian ی and Arabic ك to Persian ک
 * - Strips Arabic diacritics and kashida/tatweel
 * - Converts Persian (۰-۹) and Arabic-Indic (٠-٩) digits to ASCII (0-9)
 * - Trims, lowercases, and collapses repeated whitespace
 */
export function normalizeRaceSearchText(input: unknown): string {
  if (typeof input !== 'string' || input.length === 0) {
    return '';
  }

  return input
    .trim()
    .toLowerCase()
    .replace(/[\u064A\u0649]/g, 'ی')
    .replace(/\u0643/g, 'ک')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[۰-۹٠-٩]/g, (ch) => DIGIT_NORMALIZATION_MAP[ch] ?? ch)
    .replace(/\u200c/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function toCompactSearchText(normalizedText: string): string {
  if (!normalizedText) return '';
  return normalizedText.replace(/[\s\-_‌]+/g, '');
}

const CANONICAL_CATEGORY_LOOKUP: ReadonlyMap<string, RaceCategory> = new Map(
  RACE_CATEGORIES.flatMap((category) => {
    const normalized = normalizeRaceSearchText(category);
    const compact = toCompactSearchText(normalized);
    return [
      [normalized, category],
      [compact, category],
    ] as [string, RaceCategory][];
  })
);

function resolveNormalizedCategoryKey(category: unknown): string {
  const normalized = normalizeRaceSearchText(category);
  if (!normalized || normalized === 'all' || normalized === 'همه') {
    return 'all';
  }
  const canonical =
    CANONICAL_CATEGORY_LOOKUP.get(normalized) ??
    CANONICAL_CATEGORY_LOOKUP.get(toCompactSearchText(normalized));
  return canonical ? normalizeRaceSearchText(canonical) : normalized;
}

/**
 * Filters a race catalog by canonical category ('all' or one of the 5 categories)
 * and optional search query across Persian name, English/ID name, category,
 * title/archetype, and trait summary/bonus/description.
 *
 * Pure and non-mutating.
 */
export function filterRacesCatalog<T extends CatalogFilterableRace>(
  races: readonly T[],
  options: RaceCatalogFilterOptions = {}
): T[] {
  if (!Array.isArray(races) || races.length === 0) {
    return [];
  }

  const targetCategoryKey = resolveNormalizedCategoryKey(options.category);
  const targetCategoryCompact =
    targetCategoryKey === 'all' ? '' : toCompactSearchText(targetCategoryKey);

  const normalizedQuery = normalizeRaceSearchText(options.query);
  const compactQuery = toCompactSearchText(normalizedQuery);

  // Fast path: no category restriction and empty/whitespace query
  if (targetCategoryKey === 'all' && normalizedQuery.length === 0) {
    return races.slice();
  }

  const results: T[] = [];

  for (let i = 0; i < races.length; i += 1) {
    const race = races[i];
    if (!race || typeof race !== 'object') {
      continue;
    }

    if (targetCategoryKey !== 'all') {
      const raceCategoryKey = resolveNormalizedCategoryKey(race.category);
      const raceCategoryCompact = toCompactSearchText(raceCategoryKey);
      if (
        raceCategoryKey !== targetCategoryKey &&
        raceCategoryCompact !== targetCategoryCompact
      ) {
        continue;
      }
    }

    if (normalizedQuery.length > 0) {
      const searchableNormalized = normalizeRaceSearchText(
        `${race.name ?? ''} ${race.nameFa ?? ''} ${race.nameEn ?? ''} ${race.id ?? ''} ${race.category ?? ''} ${race.title ?? ''} ${race.archetype ?? ''} ${race.traitSummary ?? ''} ${race.bonus ?? ''} ${race.description ?? ''}`
      );
      const searchableCompact = toCompactSearchText(searchableNormalized);

      const matched =
        searchableNormalized.includes(normalizedQuery) ||
        (compactQuery.length > 0 && searchableCompact.includes(compactQuery));

      if (!matched) {
        continue;
      }
    }

    results.push(race);
  }

  return results;
}

/**
 * Computes total race count and exact per-category counts for the 5 canonical categories
 * so filter pill badges remain accurate and deterministic.
 */
export function getRaceCategoryCounts<T extends { category?: string }>(
  races: readonly T[]
): RaceCategoryCounts {
  const byCategory: Record<RaceCategory, number> = {
    'فانتزی': 0,
    'اساطیری': 0,
    'علمی-تخیلی': 0,
    'کیهانی': 0,
    'جهش‌یافته': 0,
  };

  if (!Array.isArray(races) || races.length === 0) {
    return {
      total: 0,
      all: 0,
      byCategory,
    };
  }

  let validTotal = 0;

  for (let i = 0; i < races.length; i += 1) {
    const race = races[i];
    if (!race || typeof race !== 'object') {
      continue;
    }

    validTotal += 1;
    const normalized = normalizeRaceSearchText(race.category);
    const canonical =
      CANONICAL_CATEGORY_LOOKUP.get(normalized) ??
      CANONICAL_CATEGORY_LOOKUP.get(toCompactSearchText(normalized));

    if (canonical) {
      byCategory[canonical] += 1;
    }
  }

  return {
    total: validTotal,
    all: validTotal,
    byCategory,
  };
}
