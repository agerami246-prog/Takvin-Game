/**
 * Phase 8 — Canonical 100-Race Sync Engine for Hero Cards, Recruitment & Army Roster.
 *
 * Pure, deterministic, SSR/test-safe helper with zero import side effects and
 * strict Number.isFinite guards. Eliminates all legacy 50-race caps or
 * hardcoded race fallback assumptions across hero generation, Hero Council UI,
 * and army roster summaries.
 */

import {
  ALL_RACES,
  RACE_CATEGORIES,
  resolveRaceBonus,
  type RaceCategory,
  type RaceDataItem,
} from '../data/raceData';
import type { Hero, ResourceKey } from '../types/game';
import { deriveRaceMechanicalProfile } from './civilizationProgressionEngine';
import {
  DEFAULT_CANONICAL_RACE_ID,
  resolveRaceVisualProfile,
  type RaceVisualArchetype,
} from './raceVisualRegistryEngine';

export interface HeroRaceProfile {
  readonly raceId: string;
  readonly persianName: string;
  readonly category: RaceCategory;
  readonly icon: string;
  readonly bonusText: string;
  readonly isCanonical: boolean;
  readonly archetype: RaceVisualArchetype;
  readonly archetypeLabelFa: string;
  readonly categoryBadgeIcon: string;
  readonly categoryBadgeClass: string;
  readonly primaryColorHex: string;
  readonly secondaryColorHex: string;
  readonly accentColorHex: string;
  readonly statModifier: number;
  readonly powerModifier: number;
  readonly energyModifier: number;
  readonly wisdomModifier: number;
  readonly populationModifier: number;
  readonly targetResource: ResourceKey;
  readonly summaryFa: string;
}

export interface ArmyRaceRosterEntry {
  readonly raceId: string;
  readonly persianName: string;
  readonly category: RaceCategory;
  readonly icon: string;
  readonly categoryBadgeIcon: string;
  readonly categoryBadgeClass: string;
  readonly count: number;
  readonly totalPower: number;
  readonly isCanonical: boolean;
}

export interface ArmyRaceRosterSummary {
  readonly totalHeroes: number;
  readonly distinctRacesCount: number;
  readonly representedCategoriesCount: number;
  readonly entries: readonly ArmyRaceRosterEntry[];
  readonly categoryCounts: Readonly<Record<RaceCategory, number>>;
}

interface CategoryVisualMeta {
  readonly badgeIcon: string;
  readonly badgeClass: string;
}

const CATEGORY_VISUAL_META: Readonly<Record<RaceCategory, CategoryVisualMeta>> = Object.freeze({
  'فانتزی': Object.freeze({
    badgeIcon: '🧝',
    badgeClass: 'bg-emerald-950/80 border-emerald-400/50 text-emerald-200',
  }),
  'اساطیری': Object.freeze({
    badgeIcon: '🐉',
    badgeClass: 'bg-amber-950/80 border-amber-400/50 text-amber-200',
  }),
  'علمی-تخیلی': Object.freeze({
    badgeIcon: '🤖',
    badgeClass: 'bg-cyan-950/80 border-cyan-400/50 text-cyan-200',
  }),
  'کیهانی': Object.freeze({
    badgeIcon: '✨',
    badgeClass: 'bg-indigo-950/80 border-indigo-400/50 text-indigo-200',
  }),
  'جهش‌یافته': Object.freeze({
    badgeIcon: '🧬',
    badgeClass: 'bg-rose-950/80 border-rose-400/50 text-rose-200',
  }),
});

const ARCHETYPE_LABELS_FA: Readonly<Record<RaceVisualArchetype, string>> = Object.freeze({
  humanoid: 'انسان‌نما',
  winged: 'بال‌دار',
  horned: 'شاخ‌دار',
  aquatic: 'آبزی و اقیانوسی',
  mechanical: 'مکانیکی و سایبرنتیک',
  ethereal: 'اثیری و کیهانی',
  beastkin: 'ددتبار',
  elemental: 'عنصری',
  draconic: 'اژدهازاد',
  undead: 'نامیرا و شب‌رو',
});

const DIGIT_MAP: Readonly<Record<string, string>> = Object.freeze({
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

const PERSIAN_SCRIPT_REGEX = /[\u0600-\u06FF]/;
const RAW_RACE_ID_REGEX = /^race[\s_-]*(\d+)$/i;

const GENERIC_RACE_PLACEHOLDERS: ReadonlySet<string> = new Set([
  '',
  'default',
  'generic',
  'none',
  'null',
  'undefined',
  'unknown',
  'auto',
  'random',
  'all',
  'base',
  'standard',
  'normal',
  'unit',
  'hero',
  'soldier',
  'warrior',
  'hunter',
  'تصادفی',
  'پیش‌فرض',
  'پيشفرض',
  'پیشفرض',
  'عمومی',
  'نامشخص',
  'همه',
]);

const GENERIC_FALLBACK_LABELS: ReadonlySet<string> = new Set([
  ...GENERIC_RACE_PLACEHOLDERS,
  'human',
  'انسان',
]);

const LEGACY_CATEGORY_KEYWORD_RULES: ReadonlyArray<
  readonly [RaceCategory, readonly string[]]
> = [
  [
    'علمی-تخیلی',
    [
      'سایبورگ',
      'سایبر',
      'اندروید',
      'سینتتیک',
      'اتوماتون',
      'ترابشر',
      'مکانیک',
      'رپلیکانت',
      'هکر',
      'برنجی',
      'بخار',
      'چرخدنده',
      'آسماننورد',
      'فیزیک',
      'راکتور',
      'مداری',
      'نانو',
      'پادمایه',
      'لیزر',
      'هولوگرام',
      'robot',
      'cyborg',
      'android',
      'mech',
      'steampunk',
      'cyber',
    ],
  ],
  [
    'کیهانی',
    [
      'ستاره',
      'اختری',
      'کهکشان',
      'سحابی',
      'خورشید',
      'افق',
      'خلاء',
      'خلا',
      'کیهان',
      'اثیر',
      'اتر',
      'رویا',
      'مهتاب',
      'لویاتان',
      'تکینگی',
      'ابرنواختر',
      'تپاختر',
      'کرمچاله',
      'cosmic',
      'astral',
      'starborn',
      'nebula',
      'void',
      'dream',
    ],
  ],
  [
    'اساطیری',
    [
      'نورس',
      'والکیری',
      'آنوبیس',
      'ابوالهول',
      'نیل',
      'نفر',
      'سنتور',
      'قنطورس',
      'اژدها',
      'فرشته',
      'تایتان',
      'سیرن',
      'ققنوس',
      'نیمهخدا',
      'پهلوان',
      'اساطیر',
      'المپ',
      'سیکلوپ',
      'سیمرغ',
      'کیتسونه',
      'گریفین',
      'ناگا',
      'تریتون',
      'پگاسوس',
      'اسورا',
      'آتلانتی',
      'دریامرد',
      'دیو',
      'norse',
      'myth',
      'olymp',
      'atlant',
      'angel',
      'dragon',
      'titan',
    ],
  ],
  [
    'جهش‌یافته',
    [
      'جهش',
      'گرگ',
      'سوسمار',
      'لیزارد',
      'برهوت',
      'زنگار',
      'رادیو',
      'خونآشام',
      'ومپایر',
      'شبح',
      'ژرفانشین',
      'دوزیست',
      'حشره',
      'مانتیس',
      'قارچ',
      'میسلیوم',
      'گدازه',
      'کیمرا',
      'هیبرید',
      'طلسمشده',
      'سایه',
      'پلنگ',
      'عنکبوت',
      'عقرب',
      'ویورن',
      'اسکلت',
      'mutant',
      'vampire',
      'werewolf',
      'abyss',
      'cthulhu',
    ],
  ],
];

function normalizeText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .trim()
    .toLowerCase()
    .replace(/[۰-۹٠-٩]/g, (ch) => DIGIT_MAP[ch] ?? ch)
    .replace(/[\u064A\u0649]/g, 'ی')
    .replace(/\u0643/g, 'ک')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/\u200c/g, '')
    .replace(/\s+/g, ' ');
}

function normalizeCompact(value: unknown): string {
  return normalizeText(value).replace(/[\s\-_()]+/g, '');
}

function finiteOr(value: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function roundToThree(value: number, fallback = 1): number {
  const safe = finiteOr(value, fallback);
  const rounded = Math.round(safe * 1000) / 1000;
  return Number.isFinite(rounded) ? rounded : fallback;
}

const CANONICAL_RACES_BY_ID: ReadonlyMap<string, RaceDataItem> = new Map(
  ALL_RACES.map((race) => [race.id.trim().toLowerCase(), race]),
);

const CANONICAL_RACES_BY_NAME: ReadonlyMap<string, RaceDataItem> = (() => {
  const map = new Map<string, RaceDataItem>();
  for (const race of ALL_RACES) {
    const normFull = normalizeText(race.name);
    if (normFull) {
      map.set(normFull, race);
    }
    const compactFull = normalizeCompact(race.name);
    if (compactFull) {
      map.set(compactFull, race);
    }
    const strippedParen = normalizeText(race.name.replace(/\([^)]*\)/g, ''));
    if (strippedParen && !map.has(strippedParen)) {
      map.set(strippedParen, race);
    }
  }
  return map;
})();

function findCanonicalRace(rawInput: string): RaceDataItem | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const norm = normalizeText(trimmed);
  const rawIdMatch = RAW_RACE_ID_REGEX.exec(norm);
  if (rawIdMatch) {
    const canonicalId = `race_${parseInt(rawIdMatch[1], 10)}`;
    const byId = CANONICAL_RACES_BY_ID.get(canonicalId);
    if (byId) return byId;
  }

  const directId = CANONICAL_RACES_BY_ID.get(norm);
  if (directId) return directId;

  const byExactName = CANONICAL_RACES_BY_NAME.get(norm);
  if (byExactName) return byExactName;

  const byCompactName = CANONICAL_RACES_BY_NAME.get(normalizeCompact(trimmed));
  if (byCompactName) return byCompactName;

  return null;
}

function inferLegacyCategory(raceLabel: string): RaceCategory {
  const norm = normalizeText(raceLabel);
  const compact = normalizeCompact(raceLabel);
  for (let i = 0; i < LEGACY_CATEGORY_KEYWORD_RULES.length; i += 1) {
    const [category, keywords] = LEGACY_CATEGORY_KEYWORD_RULES[i];
    for (let k = 0; k < keywords.length; k += 1) {
      const kw = normalizeText(keywords[k]);
      const kwCompact = kw.replace(/[\s\-_()]+/g, '');
      if (norm.includes(kw) || (kwCompact.length > 0 && compact.includes(kwCompact))) {
        return category;
      }
    }
  }
  return 'فانتزی';
}

function buildCanonicalProfile(race: RaceDataItem): HeroRaceProfile {
  const visual = resolveRaceVisualProfile(race.id);
  const bonus = resolveRaceBonus(race.id);
  const mechanical = deriveRaceMechanicalProfile(race.id);
  const categoryMeta = CATEGORY_VISUAL_META[race.category] ?? CATEGORY_VISUAL_META['فانتزی'];

  const statModifier = roundToThree(bonus.multiplier, 1.1);
  const powerModifier = roundToThree(mechanical.combatMod, 1);
  const energyModifier = roundToThree(mechanical.economyMod, 1);
  const wisdomModifier = roundToThree(mechanical.researchMod, 1);
  const populationModifier = roundToThree(mechanical.populationGrowthMod, 1);

  return Object.freeze({
    raceId: race.id,
    persianName: race.name,
    category: race.category,
    icon: race.icon,
    bonusText: race.bonus,
    isCanonical: true,
    archetype: visual.archetype,
    archetypeLabelFa: ARCHETYPE_LABELS_FA[visual.archetype] ?? 'انسان‌نما',
    categoryBadgeIcon: categoryMeta.badgeIcon,
    categoryBadgeClass: categoryMeta.badgeClass,
    primaryColorHex: visual.primaryColorHex,
    secondaryColorHex: visual.secondaryColorHex,
    accentColorHex: visual.accentColorHex,
    statModifier,
    powerModifier,
    energyModifier,
    wisdomModifier,
    populationModifier,
    targetResource: bonus.targetResource,
    summaryFa: `${race.name} · ${race.category} (${race.bonus})`,
  });
}

const CANONICAL_PROFILE_CACHE: ReadonlyMap<string, HeroRaceProfile> = new Map(
  ALL_RACES.map((race) => [race.id, buildCanonicalProfile(race)]),
);

/**
 * Deterministically resolves any of the 100 canonical race IDs (`race_1`..`race_100`)
 * or Persian race names to its exact Persian race name, category, and visual/stat
 * descriptor. Falls back deterministically only for unknown/legacy identifiers.
 */
export function resolveHeroRaceProfile(raceId: string): HeroRaceProfile {
  const raw = typeof raceId === 'string' ? raceId.trim() : '';

  if (raw.length > 0) {
    const canonical = findCanonicalRace(raw);
    if (canonical) {
      return CANONICAL_PROFILE_CACHE.get(canonical.id) ?? buildCanonicalProfile(canonical);
    }

    // Legacy Persian race labels (e.g. 'نورس شمالی', 'سیکلوپ‌ها') that are not raw IDs
    // preserve their Persian label while receiving deterministic category & finite descriptors.
    const norm = normalizeText(raw);
    const isRawNumericId = RAW_RACE_ID_REGEX.test(norm);
    const hasPersianLabel = PERSIAN_SCRIPT_REGEX.test(raw);

    if (hasPersianLabel && !isRawNumericId && !GENERIC_RACE_PLACEHOLDERS.has(norm)) {
      const category = inferLegacyCategory(raw);
      const categoryMeta = CATEGORY_VISUAL_META[category];
      const visual = resolveRaceVisualProfile(raw);
      const mechanical = deriveRaceMechanicalProfile(raw);

      return Object.freeze({
        raceId: visual.raceId || DEFAULT_CANONICAL_RACE_ID,
        persianName: raw.slice(0, 80),
        category,
        icon: categoryMeta.badgeIcon,
        bonusText: '+۱۰٪ پاداش دودمان بومی',
        isCanonical: false,
        archetype: visual.archetype,
        archetypeLabelFa: ARCHETYPE_LABELS_FA[visual.archetype] ?? 'انسان‌نما',
        categoryBadgeIcon: categoryMeta.badgeIcon,
        categoryBadgeClass: categoryMeta.badgeClass,
        primaryColorHex: visual.primaryColorHex,
        secondaryColorHex: visual.secondaryColorHex,
        accentColorHex: visual.accentColorHex,
        statModifier: 1.1,
        powerModifier: roundToThree(mechanical.combatMod, 1),
        energyModifier: roundToThree(mechanical.economyMod, 1),
        wisdomModifier: roundToThree(mechanical.researchMod, 1),
        populationModifier: roundToThree(mechanical.populationGrowthMod, 1),
        targetResource: 'power',
        summaryFa: `${raw.slice(0, 80)} · ${category}`,
      });
    }
  }

  // Deterministic safe fallback for empty, out-of-range, or unknown legacy ASCII IDs
  const baseDefault =
    CANONICAL_PROFILE_CACHE.get(DEFAULT_CANONICAL_RACE_ID) ?? buildCanonicalProfile(ALL_RACES[0]);

  return Object.freeze({
    ...baseDefault,
    isCanonical: false,
  });
}

function isGenericOrHumanPlaceholder(value?: string | null): boolean {
  if (typeof value !== 'string') return true;
  const norm = normalizeText(value);
  return GENERIC_FALLBACK_LABELS.has(norm) || RAW_RACE_ID_REGEX.test(norm);
}

/**
 * Resolves a hero's display race profile safely from both `hero.raceId` and `hero.race`.
 * Ensures heroes belonging to `race_51`..`race_100` always display their exact Persian
 * race name and category (even if `hero.race` held a raw ID, empty string, or `'انسان'`),
 * while preserving authentic legacy `schemaVersion: 2` hero race labels when `raceId` is absent.
 */
export function resolveHeroDisplayRaceProfile(
  hero: Pick<Hero, 'race'> & Partial<Pick<Hero, 'raceId'>>,
): HeroRaceProfile {
  const rawRaceId = typeof hero?.raceId === 'string' ? hero.raceId.trim() : '';
  const rawRace = typeof hero?.race === 'string' ? hero.race.trim() : '';

  if (rawRaceId) {
    const byRaceId = findCanonicalRace(rawRaceId);
    if (byRaceId) {
      if (
        byRaceId.id !== DEFAULT_CANONICAL_RACE_ID ||
        !rawRace ||
        isGenericOrHumanPlaceholder(rawRace)
      ) {
        return CANONICAL_PROFILE_CACHE.get(byRaceId.id) ?? buildCanonicalProfile(byRaceId);
      }
      // Native/legacy non-human Persian race paired with default race_1 fallback
      const byRaceLabel = findCanonicalRace(rawRace);
      if (byRaceLabel) {
        return CANONICAL_PROFILE_CACHE.get(byRaceLabel.id) ?? buildCanonicalProfile(byRaceLabel);
      }
      return resolveHeroRaceProfile(rawRace);
    }
  }

  if (rawRace) {
    const byRace = findCanonicalRace(rawRace);
    if (byRace) {
      return CANONICAL_PROFILE_CACHE.get(byRace.id) ?? buildCanonicalProfile(byRace);
    }
    if (!GENERIC_RACE_PLACEHOLDERS.has(normalizeText(rawRace))) {
      return resolveHeroRaceProfile(rawRace);
    }
  }

  if (rawRaceId) {
    return resolveHeroRaceProfile(rawRaceId);
  }

  return resolveHeroRaceProfile(DEFAULT_CANONICAL_RACE_ID);
}

/**
 * Deterministically draws a recruitable canonical race ID (`race_1`..`race_100`)
 * across the full 100-race pool. Honors a valid canonical `preferredRaceId`
 * (or exact Persian race name) when supplied, and guards `NaN`, non-finite,
 * and negative seeds safely.
 */
export function pickRecruitableRaceId(seed: number, preferredRaceId?: string): string {
  if (typeof preferredRaceId === 'string') {
    const trimmedPref = preferredRaceId.trim();
    const normPref = normalizeText(trimmedPref);
    if (trimmedPref.length > 0 && !GENERIC_RACE_PLACEHOLDERS.has(normPref)) {
      const canonicalPref = findCanonicalRace(trimmedPref);
      if (canonicalPref) {
        return canonicalPref.id;
      }
    }
  }

  const poolLength = ALL_RACES.length;
  if (poolLength === 0) {
    return DEFAULT_CANONICAL_RACE_ID;
  }

  if (typeof seed !== 'number' || !Number.isFinite(seed)) {
    return ALL_RACES[0].id;
  }

  const truncated = Math.trunc(seed);
  const absInt = Math.abs(truncated);
  // Coprime strides (37 & 73 relative to 100) visit all 100 races across consecutive seeds
  const rawIndex = truncated < 0 ? (absInt * 73 + 51) % poolLength : (absInt * 37) % poolLength;
  const safeIndex = ((rawIndex % poolLength) + poolLength) % poolLength;

  return ALL_RACES[safeIndex]?.id ?? DEFAULT_CANONICAL_RACE_ID;
}

/**
 * Aggregates active heroes across ALL 100 races with zero slice caps or legacy fallbacks
 * for Hero Council («ارتش و شورای متخصصان») army roster summaries.
 */
export function summarizeArmyRaceRoster(
  heroes: ReadonlyArray<Pick<Hero, 'race' | 'power'> & Partial<Pick<Hero, 'raceId'>>>,
): ArmyRaceRosterSummary {
  const categoryCounts: Record<RaceCategory, number> = {
    'فانتزی': 0,
    'اساطیری': 0,
    'علمی-تخیلی': 0,
    'کیهانی': 0,
    'جهش‌یافته': 0,
  };

  if (!Array.isArray(heroes) || heroes.length === 0) {
    return Object.freeze({
      totalHeroes: 0,
      distinctRacesCount: 0,
      representedCategoriesCount: 0,
      entries: Object.freeze([]),
      categoryCounts: Object.freeze(categoryCounts),
    });
  }

  const grouped = new Map<
    string,
    {
      raceId: string;
      persianName: string;
      category: RaceCategory;
      icon: string;
      categoryBadgeIcon: string;
      categoryBadgeClass: string;
      count: number;
      totalPower: number;
      isCanonical: boolean;
    }
  >();

  for (let i = 0; i < heroes.length; i += 1) {
    const hero = heroes[i];
    if (!hero) continue;
    const profile = resolveHeroDisplayRaceProfile(hero);
    categoryCounts[profile.category] += 1;

    const powerVal =
      typeof hero.power === 'number' && Number.isFinite(hero.power)
        ? Math.max(0, Math.round(hero.power))
        : 0;

    const groupKey = `${profile.raceId}::${profile.persianName}`;
    const existing = grouped.get(groupKey);
    if (existing) {
      existing.count += 1;
      existing.totalPower += powerVal;
    } else {
      grouped.set(groupKey, {
        raceId: profile.raceId,
        persianName: profile.persianName,
        category: profile.category,
        icon: profile.icon,
        categoryBadgeIcon: profile.categoryBadgeIcon,
        categoryBadgeClass: profile.categoryBadgeClass,
        count: 1,
        totalPower: powerVal,
        isCanonical: profile.isCanonical,
      });
    }
  }

  const entries = Array.from(grouped.values())
    .sort((a, b) => b.count - a.count || b.totalPower - a.totalPower)
    .map((entry) => Object.freeze(entry));

  const representedCategoriesCount = RACE_CATEGORIES.reduce(
    (sum, cat) => sum + (categoryCounts[cat] > 0 ? 1 : 0),
    0,
  );

  return Object.freeze({
    totalHeroes: heroes.length,
    distinctRacesCount: entries.length,
    representedCategoriesCount,
    entries: Object.freeze(entries),
    categoryCounts: Object.freeze(categoryCounts),
  });
}
