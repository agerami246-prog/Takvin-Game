/**
 * Phase 24 — Smart Filters, Touch Carousel & Mobile Ergonomics Engine
 *
 * Pure, deterministic, 100% SSR/test-safe helpers for race archetype filtering
 * and finite-guarded RTL touch carousel pagination bounds.
 */

export type RaceFilterTab = 'all' | 'balanced' | 'martial' | 'arcane' | 'economy';

export interface RaceFilterTabOption {
  id: RaceFilterTab;
  labelFa: string;
  icon: string;
}

export interface FilterableRaceLike {
  id?: string;
  category?: string;
  nameFa?: string;
  name?: string;
  bonus?: string;
  description?: string;
}

export interface CarouselPageBounds {
  safeIndex: number;
  canPrev: boolean;
  canNext: boolean;
  counterFa: string;
}

export const RACE_FILTER_TABS: readonly { id: RaceFilterTab; labelFa: string; icon: string }[] =
  Object.freeze([
    Object.freeze({ id: 'all' as const, labelFa: 'همه', icon: '🌌' }),
    Object.freeze({ id: 'balanced' as const, labelFa: 'متعادل', icon: '⚖️' }),
    Object.freeze({ id: 'martial' as const, labelFa: 'رزمی', icon: '⚔️' }),
    Object.freeze({ id: 'arcane' as const, labelFa: 'دائو و جادو', icon: '✨' }),
    Object.freeze({ id: 'economy' as const, labelFa: 'توسعه و تجارت', icon: '🏛️' }),
  ]);

const PERSIAN_DIGITS_ARRAY = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'] as const;

const PERSIAN_TO_ASCII_DIGITS: Readonly<Record<string, string>> = Object.freeze({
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

// Explicit deterministic archetype mapping for all 50 canonical races (race_1..race_50)
const CANONICAL_RACE_TAB_BY_ID: Readonly<Record<string, Exclude<RaceFilterTab, 'all'>>> =
  Object.freeze({
    // Balanced / Growth & Adaptability
    race_1: 'balanced',
    race_5: 'balanced',
    race_7: 'balanced',
    race_17: 'balanced',
    race_18: 'balanced',
    race_25: 'balanced',
    race_27: 'balanced',
    race_41: 'balanced',
    race_44: 'balanced',
    race_46: 'balanced',
    race_47: 'balanced',
    human: 'balanced',
    mantis: 'balanced',

    // Martial / Combat & Conquest
    race_3: 'martial',
    race_6: 'martial',
    race_9: 'martial',
    race_11: 'martial',
    race_13: 'martial',
    race_16: 'martial',
    race_20: 'martial',
    race_29: 'martial',
    race_36: 'martial',
    race_39: 'martial',
    race_42: 'martial',
    race_45: 'martial',
    race_48: 'martial',
    race_49: 'martial',
    titan: 'martial',

    // Arcane / Dao, Magic & Cosmic Wisdom
    race_2: 'arcane',
    race_10: 'arcane',
    race_12: 'arcane',
    race_19: 'arcane',
    race_22: 'arcane',
    race_24: 'arcane',
    race_28: 'arcane',
    race_32: 'arcane',
    race_34: 'arcane',
    race_38: 'arcane',
    race_40: 'arcane',
    race_50: 'arcane',
    starborn: 'arcane',

    // Economy / Development, Energy & Industry
    race_4: 'economy',
    race_8: 'economy',
    race_14: 'economy',
    race_15: 'economy',
    race_21: 'economy',
    race_23: 'economy',
    race_26: 'economy',
    race_30: 'economy',
    race_31: 'economy',
    race_33: 'economy',
    race_35: 'economy',
    race_37: 'economy',
    race_43: 'economy',
  });

const MARTIAL_KEYWORDS: readonly string[] = [
  'martial',
  'war',
  'warrior',
  'combat',
  'attack',
  'military',
  'dragon',
  'orc',
  'titan',
  'valkyrie',
  'vampire',
  'werewolf',
  'chimera',
  'leviathan',
  'رزم',
  'نبرد',
  'حمله',
  'جنگجو',
  'اژدها',
  'اورک',
  'تایتان',
  'والکیری',
  'دیو',
  'پلاسما',
  'ترول',
  'گرگینه',
  'خونآشام',
  'کیمرا',
  'لویاتان',
  'گدازه',
  'سایهنشین',
  'شکارچی',
];

const ARCANE_KEYWORDS: readonly string[] = [
  'arcane',
  'magic',
  'dao',
  'mystic',
  'wisdom',
  'mana',
  'quantum',
  'psionic',
  'celestial',
  'cosmic',
  'angel',
  'elf',
  'void',
  'جادو',
  'دائو',
  'آرکین',
  'خرد',
  'دانش',
  'مانا',
  'کوانتوم',
  'فرشته',
  'تکینگی',
  'افق رویداد',
  'رویا',
  'اثیر',
  'سایونیک',
  'آنوبیس',
  'ماتریکس',
  'بعد چهارم',
  'الف والا',
  'کیهانی',
];

const ECONOMY_KEYWORDS: readonly string[] = [
  'economy',
  'trade',
  'merchant',
  'industry',
  'forge',
  'energy',
  'craft',
  'builder',
  'engineer',
  'cyber',
  'android',
  'mech',
  'steam',
  'dwarf',
  'goblin',
  'اقتصاد',
  'تجارت',
  'توسعه',
  'انرژی',
  'صنعت',
  'کوره',
  'تولید',
  'آهنگری',
  'معدن',
  'مهندس',
  'معمار',
  'کوتوله',
  'دورف',
  'گابلین',
  'سایبورگ',
  'اندروید',
  'مکانیکوس',
  'مداری',
  'بلورزاد',
  'خورشید',
  'ستارهزاد',
  'سحابی',
  'ققنوس',
  'رادیواکتیو',
  'علمیتخیلی',
];

const BALANCED_KEYWORDS: readonly string[] = [
  'balanced',
  'human',
  'adapt',
  'growth',
  'population',
  'nature',
  'verdant',
  'bio',
  'متعادل',
  'انسان',
  'جمعیت',
  'رشد',
  'طبیعت',
  'پریان',
  'هابیت',
  'سنتور',
  'سیرن',
  'نانو',
  'کلون',
  'لیزارد',
  'حشره',
  'قارچ',
  'دوزیست',
  'سازگار',
];

function toPersianDigits(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  return String(safe).replace(/\d/g, (digit) => PERSIAN_DIGITS_ARRAY[Number(digit)] ?? digit);
}

function normalizeSearchText(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input
    .trim()
    .toLowerCase()
    .replace(/[۰-۹٠-٩]/g, (ch) => PERSIAN_TO_ASCII_DIGITS[ch] ?? ch)
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\u200c/g, '')
    .replace(/\s+/g, ' ');
}

function hasAnyKeyword(haystack: string, compactHaystack: string, keywords: readonly string[]): boolean {
  for (let i = 0; i < keywords.length; i += 1) {
    const kw = keywords[i];
    if (haystack.includes(kw) || compactHaystack.includes(kw)) {
      return true;
    }
  }
  return false;
}

function classifyRaceArchetype(race: FilterableRaceLike): Exclude<RaceFilterTab, 'all'> {
  const normalizedCategory = normalizeSearchText(race.category);
  const compactCategory = normalizedCategory.replace(/[\s_-]+/g, '');

  // 1. Direct explicit archetype category match (ideal for typed or test inputs)
  if (
    compactCategory === 'balanced' ||
    compactCategory === 'متعادل'
  ) {
    return 'balanced';
  }
  if (
    compactCategory === 'martial' ||
    compactCategory === 'رزمی'
  ) {
    return 'martial';
  }
  if (
    compactCategory === 'arcane' ||
    compactCategory === 'دائووجادو' ||
    compactCategory === 'جادو'
  ) {
    return 'arcane';
  }
  if (
    compactCategory === 'economy' ||
    compactCategory === 'توسعهوتجارت' ||
    compactCategory === 'تجارت'
  ) {
    return 'economy';
  }

  // 2. Canonical ID lookup for all 50 game races
  const normalizedId = normalizeSearchText(race.id).replace(/[\s-]+/g, '_');
  const canonicalTab = CANONICAL_RACE_TAB_BY_ID[normalizedId];
  if (canonicalTab) {
    return canonicalTab;
  }

  // 3. Bonus text signal (when RaceDataItem.bonus is present)
  const normalizedBonus = normalizeSearchText(race.bonus);
  if (normalizedBonus) {
    if (normalizedBonus.includes('قدرت') || normalizedBonus.includes('حمله') || normalizedBonus.includes('نبرد')) {
      return 'martial';
    }
    if (normalizedBonus.includes('خرد') || normalizedBonus.includes('دانش') || normalizedBonus.includes('دائو')) {
      return 'arcane';
    }
    if (normalizedBonus.includes('انرژی') || normalizedBonus.includes('تجارت') || normalizedBonus.includes('تولید')) {
      return 'economy';
    }
    if (normalizedBonus.includes('جمعیت') || normalizedBonus.includes('رشد')) {
      return 'balanced';
    }
  }

  // 4. Deterministic keyword classification over id / name / nameFa / category / description
  const combined = normalizeSearchText(
    `${race.nameFa ?? ''} ${race.name ?? ''} ${race.category ?? ''} ${race.id ?? ''} ${race.description ?? ''}`
  );
  const compactCombined = combined.replace(/[\s_-]+/g, '');

  if (hasAnyKeyword(combined, compactCombined, MARTIAL_KEYWORDS)) {
    return 'martial';
  }
  if (hasAnyKeyword(combined, compactCombined, ARCANE_KEYWORDS)) {
    return 'arcane';
  }
  if (hasAnyKeyword(combined, compactCombined, ECONOMY_KEYWORDS)) {
    return 'economy';
  }
  if (hasAnyKeyword(combined, compactCombined, BALANCED_KEYWORDS)) {
    return 'balanced';
  }

  return 'balanced';
}

/**
 * Deterministic, case-insensitive race filter by smart archetype tab and optional search query.
 * Never mutates the input array.
 */
export function filterRacesByTab<
  T extends { id?: string; category?: string; nameFa?: string; name?: string },
>(races: readonly T[], tab: RaceFilterTab, searchQuery?: string): T[] {
  if (!Array.isArray(races) || races.length === 0) {
    return [];
  }

  const normalizedQuery = normalizeSearchText(searchQuery);
  const compactQuery = normalizedQuery.replace(/[\s_-]+/g, '');
  const result: T[] = [];

  for (let i = 0; i < races.length; i += 1) {
    const item = races[i];
    if (!item || typeof item !== 'object') continue;

    const raceLike = item as FilterableRaceLike;

    if (tab !== 'all') {
      const archetype = classifyRaceArchetype(raceLike);
      if (archetype !== tab) {
        continue;
      }
    }

    if (normalizedQuery.length > 0) {
      const searchable = normalizeSearchText(
        `${raceLike.nameFa ?? ''} ${raceLike.name ?? ''} ${raceLike.category ?? ''} ${raceLike.id ?? ''} ${raceLike.bonus ?? ''} ${raceLike.description ?? ''}`
      );
      const compactSearchable = searchable.replace(/[\s_-]+/g, '');
      const matches =
        searchable.includes(normalizedQuery) ||
        (compactQuery.length > 0 && compactSearchable.includes(compactQuery));
      if (!matches) {
        continue;
      }
    }

    result.push(item);
  }

  return result;
}

/**
 * Pure finite-guarded helper for prev/next touch carousel controls and RTL counter badges.
 */
export function computeCarouselPageBounds(
  totalItems: number,
  activeIndex: number
): CarouselPageBounds {
  const safeTotal = Number.isFinite(totalItems) ? Math.max(0, Math.floor(totalItems)) : 0;

  if (safeTotal <= 0) {
    return {
      safeIndex: 0,
      canPrev: false,
      canNext: false,
      counterFa: `${toPersianDigits(0)} از ${toPersianDigits(0)}`,
    };
  }

  const rawIndex = Number.isFinite(activeIndex) ? Math.floor(activeIndex) : 0;
  const safeIndex = Math.max(0, Math.min(safeTotal - 1, rawIndex));
  const canPrev = safeIndex > 0;
  const canNext = safeIndex < safeTotal - 1;
  const counterFa = `${toPersianDigits(safeIndex + 1)} از ${toPersianDigits(safeTotal)}`;

  return {
    safeIndex,
    canPrev,
    canNext,
    counterFa,
  };
}
