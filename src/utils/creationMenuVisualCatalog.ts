import {
  resolveRaceVisualProfile,
  type RaceVisualArchetypeId,
} from './raceArchetypeVisuals';

export type SeedEmblemKind = 'orbit' | 'crystal' | 'flame' | 'leaf' | 'void' | 'gear';

export interface SeedBranchTheme {
  branchKey: string;
  labelFa: string;
  accentHex: string;
  planetSurfaceHex: string;
  planetSecondaryHex: string;
  atmosphereHex: string;
  ringHex: string | null;
  hasOrbitalRing: boolean;
  hasEnergyGrid: boolean;
  emblemKind: SeedEmblemKind;
}

export interface RaceCardVisualMeta {
  archetype: RaceVisualArchetypeId;
  archetypeLabelFa: string;
  accentHex: string;
  silhouetteKind:
    | 'humanoid'
    | 'elven_celestial'
    | 'dwarven_heavy'
    | 'quadruped_beast'
    | 'elemental_spirit'
    | 'insectoid_chitin';
  statBars: {
    growth: number;
    combat: number;
    wisdom: number;
    energy: number;
  };
}

type BranchKey = 'scifi' | 'fantasy' | 'cosmic' | 'mythic' | 'nature' | 'mechanical';

const SEED_BRANCH_THEMES: Readonly<Record<BranchKey, SeedBranchTheme>> = {
  scifi: {
    branchKey: 'scifi',
    labelFa: 'علمی-تخیلی و مداری',
    accentHex: '#38BDF8',
    planetSurfaceHex: '#0F2B46',
    planetSecondaryHex: '#1D4ED8',
    atmosphereHex: '#22D3EE',
    ringHex: '#7DD3FC',
    hasOrbitalRing: true,
    hasEnergyGrid: true,
    emblemKind: 'orbit',
  },
  fantasy: {
    branchKey: 'fantasy',
    labelFa: 'فانتزی و آرکین',
    accentHex: '#C084FC',
    planetSurfaceHex: '#311B54',
    planetSecondaryHex: '#5B21B6',
    atmosphereHex: '#A855F7',
    ringHex: null,
    hasOrbitalRing: false,
    hasEnergyGrid: false,
    emblemKind: 'crystal',
  },
  cosmic: {
    branchKey: 'cosmic',
    labelFa: 'کیهانی و کوانتومی',
    accentHex: '#818CF8',
    planetSurfaceHex: '#151230',
    planetSecondaryHex: '#312E81',
    atmosphereHex: '#6366F1',
    ringHex: '#A5B4FC',
    hasOrbitalRing: true,
    hasEnergyGrid: false,
    emblemKind: 'void',
  },
  mythic: {
    branchKey: 'mythic',
    labelFa: 'اساطیری و الهی',
    accentHex: '#F59E0B',
    planetSurfaceHex: '#451A03',
    planetSecondaryHex: '#9A3412',
    atmosphereHex: '#FB923C',
    ringHex: '#FCD34D',
    hasOrbitalRing: true,
    hasEnergyGrid: false,
    emblemKind: 'flame',
  },
  nature: {
    branchKey: 'nature',
    labelFa: 'طبیعت و زیستی',
    accentHex: '#34D399',
    planetSurfaceHex: '#0F3D2E',
    planetSecondaryHex: '#15803D',
    atmosphereHex: '#10B981',
    ringHex: null,
    hasOrbitalRing: false,
    hasEnergyGrid: false,
    emblemKind: 'leaf',
  },
  mechanical: {
    branchKey: 'mechanical',
    labelFa: 'مکانیکی و صنعتی',
    accentHex: '#FB923C',
    planetSurfaceHex: '#2C2522',
    planetSecondaryHex: '#57534E',
    atmosphereHex: '#EA580C',
    ringHex: null,
    hasOrbitalRing: false,
    hasEnergyGrid: true,
    emblemKind: 'gear',
  },
};

const BRANCH_ORDER: readonly BranchKey[] = [
  'scifi',
  'fantasy',
  'cosmic',
  'mythic',
  'nature',
  'mechanical',
];

const SEED_BRANCH_RULES: ReadonlyArray<readonly [BranchKey, readonly string[]]> = [
  [
    'mechanical',
    [
      'مکانیک',
      'صنعتی',
      'سایبرنتیک',
      'کوره',
      'بخار',
      'آهن',
      'فولاد',
      'اتوماتون',
      'ربات',
      'forge',
      'mech',
      'cyber',
      'industrial',
      'steampunk',
      'gear',
      'clockwork',
      'iron',
      'metal',
    ],
  ],
  [
    'scifi',
    [
      'علمی-تخیلی',
      'علمیتخیلی',
      'کهکشانی',
      'مداری',
      'فناوری',
      'ترابشر',
      'دایسون',
      'فضایی',
      'ماتریکس',
      'علم',
      'sci-fi',
      'scifi',
      'science',
      'tech',
      'orbital',
      'galactic',
      'starship',
      'dyson',
      'matrix',
    ],
  ],
  [
    'nature',
    [
      'طبیعت',
      'زیست',
      'جنگل',
      'حیات',
      'اقیانوس',
      'بوم',
      'گیاه',
      'قارچ',
      'nature',
      'bio',
      'organic',
      'flora',
      'forest',
      'life',
      'eco',
      'druid',
      'verdant',
    ],
  ],
  [
    'cosmic',
    [
      'کیهانی',
      'کوانتوم',
      'تکینگی',
      'کرمچاله',
      'خلأ',
      'خلاء',
      'انتزاعی',
      'فلسفی',
      'گوتیک',
      'ترسناک',
      'آخرالزمان',
      'تاریک',
      'سایه',
      'cosmic',
      'quantum',
      'void',
      'astral',
      'nebula',
      'singularity',
      'abyss',
      'dark',
      'gothic',
      'shadow',
    ],
  ],
  [
    'mythic',
    [
      'اساطیر',
      'الهی',
      'باستانی',
      'تاریخی',
      'شعله',
      'آتش',
      'خورشید',
      'اژدها',
      'تایتان',
      'رزمی',
      'myth',
      'divine',
      'ancient',
      'flame',
      'fire',
      'solar',
      'dragon',
      'martial',
      'olympus',
    ],
  ],
  [
    'fantasy',
    [
      'فانتزی',
      'جادو',
      'مانا',
      'آرکین',
      'رویایی',
      'عاشقانه',
      'افسون',
      'بلور',
      'اثیر',
      'fantasy',
      'magic',
      'mana',
      'arcane',
      'mystic',
      'dream',
      'crystal',
      'aether',
      'fairy',
    ],
  ],
];

const ARCHETYPE_BASE_STATS: Readonly<
  Record<RaceVisualArchetypeId, RaceCardVisualMeta['statBars']>
> = {
  humanoid: { growth: 68, combat: 58, wisdom: 64, energy: 58 },
  elven_celestial: { growth: 56, combat: 54, wisdom: 82, energy: 70 },
  dwarven_heavy: { growth: 50, combat: 76, wisdom: 58, energy: 78 },
  quadruped_beast: { growth: 60, combat: 84, wisdom: 44, energy: 62 },
  elemental_spirit: { growth: 46, combat: 62, wisdom: 78, energy: 86 },
  insectoid_chitin: { growth: 84, combat: 68, wisdom: 52, energy: 58 },
};

const PERSIAN_TO_LATIN_DIGITS: Readonly<Record<string, string>> = {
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
};

function normalizeText(input?: string): string {
  if (typeof input !== 'string' || input.trim().length === 0) {
    return '';
  }
  return input
    .trim()
    .toLowerCase()
    .replace(/[۰-۹]/g, (ch) => PERSIAN_TO_LATIN_DIGITS[ch] ?? ch)
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\u200c/g, '')
    .replace(/\s+/g, ' ');
}

function stableHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const unsigned = hash >>> 0;
  return Number.isFinite(unsigned) ? unsigned : 0;
}

function clampStat(value: number, fallback: number): number {
  const safeFallback = Number.isFinite(fallback) ? fallback : 50;
  const safeValue = Number.isFinite(value) ? value : safeFallback;
  return Math.max(0, Math.min(100, Math.round(safeValue)));
}

function cloneTheme(theme: SeedBranchTheme): SeedBranchTheme {
  return {
    branchKey: theme.branchKey,
    labelFa: theme.labelFa,
    accentHex: theme.accentHex,
    planetSurfaceHex: theme.planetSurfaceHex,
    planetSecondaryHex: theme.planetSecondaryHex,
    atmosphereHex: theme.atmosphereHex,
    ringHex: theme.ringHex,
    hasOrbitalRing: Boolean(theme.hasOrbitalRing),
    hasEnergyGrid: Boolean(theme.hasEnergyGrid),
    emblemKind: theme.emblemKind,
  };
}

function extractBonusMagnitude(normalizedBonus: string): number {
  const match = normalizedBonus.match(/([+-]?\d+(?:\.\d+)?)/);
  if (!match) {
    return 12;
  }
  const parsed = Number.parseFloat(match[1]);
  if (!Number.isFinite(parsed)) {
    return 12;
  }
  const magnitude = Math.abs(parsed);
  const scaled = Math.round(magnitude * 1.1);
  if (!Number.isFinite(scaled)) {
    return 12;
  }
  return Math.max(6, Math.min(28, scaled));
}

export function resolveSeedBranchTheme(categoryOrName?: string): SeedBranchTheme {
  const normalized = normalizeText(categoryOrName);
  if (normalized.length === 0) {
    return cloneTheme(SEED_BRANCH_THEMES.cosmic);
  }

  const stripped = normalized.replace(/[\s-]+/g, '');
  for (const [branchKey, keywords] of SEED_BRANCH_RULES) {
    for (const keyword of keywords) {
      if (normalized.includes(keyword) || stripped.includes(keyword)) {
        return cloneTheme(SEED_BRANCH_THEMES[branchKey]);
      }
    }
  }

  const index = stableHash(normalized) % BRANCH_ORDER.length;
  const safeIndex = Number.isFinite(index) ? Math.abs(index) % BRANCH_ORDER.length : 0;
  return cloneTheme(SEED_BRANCH_THEMES[BRANCH_ORDER[safeIndex]]);
}

export function resolveRaceCardVisualMeta(
  raceIdOrName?: string,
  bonusText?: string
): RaceCardVisualMeta {
  const profile = resolveRaceVisualProfile(raceIdOrName);
  const base = ARCHETYPE_BASE_STATS[profile.archetype] ?? ARCHETYPE_BASE_STATS.humanoid;

  const normalizedId = normalizeText(raceIdOrName);
  const hash = normalizedId.length > 0 ? stableHash(normalizedId) : 0;

  const offsetGrowth = normalizedId.length > 0 ? (hash % 11) - 5 : 0;
  const offsetCombat = normalizedId.length > 0 ? ((hash >>> 4) % 11) - 5 : 0;
  const offsetWisdom = normalizedId.length > 0 ? ((hash >>> 8) % 11) - 5 : 0;
  const offsetEnergy = normalizedId.length > 0 ? ((hash >>> 12) % 11) - 5 : 0;

  let growth = base.growth + offsetGrowth;
  let combat = base.combat + offsetCombat;
  let wisdom = base.wisdom + offsetWisdom;
  let energy = base.energy + offsetEnergy;

  const normalizedBonus = normalizeText(bonusText);
  if (normalizedBonus.length > 0) {
    const boost = extractBonusMagnitude(normalizedBonus);
    const strippedBonus = normalizedBonus.replace(/\s+/g, '');

    if (
      normalizedBonus.includes('جمعیت') ||
      normalizedBonus.includes('رشد') ||
      normalizedBonus.includes('زایش') ||
      strippedBonus.includes('growth') ||
      strippedBonus.includes('population')
    ) {
      growth += boost;
    }

    if (
      normalizedBonus.includes('حمله') ||
      normalizedBonus.includes('قدرت') ||
      normalizedBonus.includes('رزم') ||
      normalizedBonus.includes('نبرد') ||
      normalizedBonus.includes('دفاع') ||
      strippedBonus.includes('combat') ||
      strippedBonus.includes('attack') ||
      strippedBonus.includes('power') ||
      strippedBonus.includes('military')
    ) {
      combat += boost;
    }

    if (
      normalizedBonus.includes('خرد') ||
      normalizedBonus.includes('دانش') ||
      normalizedBonus.includes('علم') ||
      normalizedBonus.includes('پژوهش') ||
      normalizedBonus.includes('فناوری') ||
      strippedBonus.includes('wisdom') ||
      strippedBonus.includes('research') ||
      strippedBonus.includes('knowledge') ||
      strippedBonus.includes('science')
    ) {
      wisdom += boost;
    }

    if (
      normalizedBonus.includes('انرژی') ||
      normalizedBonus.includes('تولید') ||
      normalizedBonus.includes('مانا') ||
      normalizedBonus.includes('طلا') ||
      normalizedBonus.includes('معدن') ||
      strippedBonus.includes('energy') ||
      strippedBonus.includes('mana') ||
      strippedBonus.includes('production') ||
      strippedBonus.includes('resource')
    ) {
      energy += boost;
    }
  }

  return {
    archetype: profile.archetype,
    archetypeLabelFa: profile.labelFa,
    accentHex: profile.accentHex,
    silhouetteKind: profile.archetype,
    statBars: {
      growth: clampStat(growth, base.growth),
      combat: clampStat(combat, base.combat),
      wisdom: clampStat(wisdom, base.wisdom),
      energy: clampStat(energy, base.energy),
    },
  };
}
