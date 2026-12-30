import { ALL_RACES, type RaceDataItem } from '../data/raceData';
import { ALL_SEEDS, type SeedDataItem } from '../data/seedData';
import {
  resolveRaceCardVisualMeta,
  resolveSeedBranchTheme,
} from './creationMenuVisualCatalog';

export type CreationCardEmblemKey =
  | 'celestial'
  | 'forge'
  | 'verdant'
  | 'void'
  | 'martial'
  | 'arcane';

export type CreationCardAccent = {
  primaryHex: string;
  borderHex: string;
  glowBgClass: string;
  badgeBgClass: string;
  badgeTextFa: string;
  emblemKey: CreationCardEmblemKey;
};

export type CreationCardStatBar = {
  labelFa: string;
  valuePct: number;
  barColorClass: string;
};

export interface ResolveRaceCardArtParams {
  raceId?: string;
  raceCategory?: string;
  nameFa?: string;
}

export interface ResolveSeedCardArtParams {
  seedId?: string;
  nameFa?: string;
}

export interface CreationCardArtResult {
  accent: CreationCardAccent;
  stats: readonly CreationCardStatBar[];
}

interface EmblemPalette {
  primaryHex: string;
  borderHex: string;
  glowBgClass: string;
  badgeBgClass: string;
  raceBadgeFa: string;
  seedBadgeFa: string;
  seedPrimaryBarClass: string;
  raceBaseStats: readonly [number, number, number]; // [growth, combat, daoWisdom]
  seedBaseStats: readonly [number, number, number]; // [daoPower, climateSync, evolution]
}

const STAT_MIN_PCT = 15;
const STAT_MAX_PCT = 100;

const EMBLEM_ORDER: readonly CreationCardEmblemKey[] = [
  'celestial',
  'forge',
  'verdant',
  'void',
  'martial',
  'arcane',
];

const EMBLEM_PALETTES: Readonly<Record<CreationCardEmblemKey, EmblemPalette>> = {
  celestial: {
    primaryHex: '#FACC15',
    borderHex: '#FDE68A',
    glowBgClass: 'from-amber-400/20 via-yellow-500/10 to-transparent',
    badgeBgClass: 'bg-amber-400/15 text-amber-200 border-amber-300/40',
    raceBadgeFa: 'تبار آسمانی',
    seedBadgeFa: 'دائوی آسمانی',
    seedPrimaryBarClass: 'bg-amber-400',
    raceBaseStats: [60, 56, 86],
    seedBaseStats: [84, 72, 78],
  },
  forge: {
    primaryHex: '#FB923C',
    borderHex: '#FDBA74',
    glowBgClass: 'from-orange-500/20 via-amber-500/10 to-transparent',
    badgeBgClass: 'bg-orange-500/15 text-orange-200 border-orange-400/40',
    raceBadgeFa: 'استادان کوره',
    seedBadgeFa: 'دائوی کوره و مدار',
    seedPrimaryBarClass: 'bg-orange-400',
    raceBaseStats: [58, 76, 66],
    seedBaseStats: [78, 68, 86],
  },
  verdant: {
    primaryHex: '#34D399',
    borderHex: '#6EE7B7',
    glowBgClass: 'from-emerald-500/20 via-teal-500/10 to-transparent',
    badgeBgClass: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/40',
    raceBadgeFa: 'زایش و طبیعت',
    seedBadgeFa: 'دائوی زیست‌سپهر',
    seedPrimaryBarClass: 'bg-emerald-400',
    raceBaseStats: [86, 54, 66],
    seedBaseStats: [72, 90, 74],
  },
  void: {
    primaryHex: '#818CF8',
    borderHex: '#A5B4FC',
    glowBgClass: 'from-indigo-500/22 via-violet-500/10 to-transparent',
    badgeBgClass: 'bg-indigo-500/18 text-indigo-200 border-indigo-400/45',
    raceBadgeFa: 'نگهبانان خلأ',
    seedBadgeFa: 'دائوی خلأ و کوانتوم',
    seedPrimaryBarClass: 'bg-indigo-400',
    raceBaseStats: [48, 66, 88],
    seedBaseStats: [90, 58, 80],
  },
  martial: {
    primaryHex: '#FB7185',
    borderHex: '#FDA4AF',
    glowBgClass: 'from-rose-500/20 via-red-500/10 to-transparent',
    badgeBgClass: 'bg-rose-500/15 text-rose-200 border-rose-400/40',
    raceBadgeFa: 'تبار رزمجو',
    seedBadgeFa: 'دائوی نبرد و حماسه',
    seedPrimaryBarClass: 'bg-rose-400',
    raceBaseStats: [56, 90, 52],
    seedBaseStats: [86, 64, 70],
  },
  arcane: {
    primaryHex: '#C084FC',
    borderHex: '#D8B4FE',
    glowBgClass: 'from-purple-500/22 via-fuchsia-500/10 to-transparent',
    badgeBgClass: 'bg-purple-500/18 text-purple-200 border-purple-400/45',
    raceBadgeFa: 'آرکین و اسرار',
    seedBadgeFa: 'دائوی آرکین و حکمت',
    seedPrimaryBarClass: 'bg-purple-400',
    raceBaseStats: [54, 60, 90],
    seedBaseStats: [88, 70, 82],
  },
};

const RACE_ID_TO_EMBLEM: Readonly<Record<string, CreationCardEmblemKey>> = {
  race_1: 'verdant',
  race_2: 'celestial',
  race_3: 'martial',
  race_4: 'forge',
  race_5: 'verdant',
  race_6: 'void',
  race_7: 'verdant',
  race_8: 'forge',
  race_9: 'martial',
  race_10: 'arcane',
  race_11: 'martial',
  race_12: 'celestial',
  race_13: 'forge',
  race_14: 'void',
  race_15: 'celestial',
  race_16: 'martial',
  race_17: 'martial',
  race_18: 'celestial',
  race_19: 'arcane',
  race_20: 'martial',
  race_21: 'forge',
  race_22: 'void',
  race_23: 'forge',
  race_24: 'arcane',
  race_25: 'verdant',
  race_26: 'forge',
  race_27: 'martial',
  race_28: 'arcane',
  race_29: 'martial',
  race_30: 'forge',
  race_31: 'celestial',
  race_32: 'void',
  race_33: 'void',
  race_34: 'arcane',
  race_35: 'celestial',
  race_36: 'void',
  race_37: 'arcane',
  race_38: 'void',
  race_39: 'martial',
  race_40: 'void',
  race_41: 'verdant',
  race_42: 'martial',
  race_43: 'forge',
  race_44: 'verdant',
  race_45: 'void',
  race_46: 'verdant',
  race_47: 'verdant',
  race_48: 'forge',
  race_49: 'martial',
  race_50: 'arcane',
  human: 'verdant',
  mantis: 'verdant',
  titan: 'forge',
  starborn: 'celestial',
};

const LEGACY_SEED_EMBLEM_MAP: Readonly<Record<string, CreationCardEmblemKey>> = {
  magic: 'arcane',
  science: 'forge',
  mystic: 'arcane',
  mythic: 'celestial',
  steampunk: 'forge',
  cyberpunk: 'forge',
  norse: 'martial',
  egyptian: 'celestial',
  cthulhu: 'void',
  atlantis: 'verdant',
  apocalyptic: 'martial',
  dreams: 'celestial',
  celestial: 'celestial',
  shadow: 'void',
  random: 'arcane',
};

const RACE_BY_ID: ReadonlyMap<string, RaceDataItem> = new Map(
  ALL_RACES.map((race) => [race.id.toLowerCase(), race])
);

const SEED_BY_ID: ReadonlyMap<string, SeedDataItem> = new Map(
  ALL_SEEDS.map((seed) => [seed.id.toLowerCase(), seed])
);

const PERSIAN_DIGITS: Readonly<Record<string, string>> = {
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

function safeFinite(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clampStatPct(value: number, fallback: number): number {
  const safeFallback = Number.isFinite(fallback) ? fallback : 55;
  const safeVal = safeFinite(value, safeFallback);
  return Math.max(STAT_MIN_PCT, Math.min(STAT_MAX_PCT, Math.round(safeVal)));
}

function normalizeText(input?: string): string {
  if (typeof input !== 'string') return '';
  return input
    .trim()
    .toLowerCase()
    .replace(/[۰-۹]/g, (ch) => PERSIAN_DIGITS[ch] ?? ch)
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

function resolveEmblemFromKeywords(text: string): CreationCardEmblemKey | null {
  if (!text) return null;
  const stripped = text.replace(/[\s-]+/g, '');

  const rules: ReadonlyArray<readonly [CreationCardEmblemKey, readonly string[]]> = [
    [
      'forge',
      [
        'کوره',
        'صنعتی',
        'سایبر',
        'مکانیک',
        'بخار',
        'فولاد',
        'اتوماتون',
        'اندروید',
        'سایبورگ',
        'کوتوله',
        'دورف',
        'دایسون',
        'مداری',
        'دیزل',
        'forge',
        'mech',
        'cyber',
        'steam',
        'iron',
        'dwarf',
        'android',
      ],
    ],
    [
      'void',
      [
        'خلاء',
        'خلا',
        'تکینگی',
        'سیاهچاله',
        'افق رویداد',
        'کوانتوم',
        'گوتیک',
        'ترسناک',
        'سایه',
        'نکرومانسر',
        'کثولفو',
        'خونآشام',
        'تاریک',
        'void',
        'quantum',
        'shadow',
        'abyss',
        'singularity',
        'dark',
        'gothic',
      ],
    ],
    [
      'martial',
      [
        'اژدها',
        'اورک',
        'والکیری',
        'والهالا',
        'گرگینه',
        'کیمرا',
        'جنگجو',
        'لژیون',
        'رزم',
        'نبرد',
        'آتش',
        'جهنم',
        'آخرالزمان',
        'برهوت',
        'سامورایی',
        'دیو',
        'پلاسما',
        'martial',
        'dragon',
        'orc',
        'war',
        'flame',
        'valkyrie',
        'apocalyptic',
      ],
    ],
    [
      'verdant',
      [
        'طبیعت',
        'زیست',
        'جنگل',
        'پریان',
        'قارچ',
        'میسلیوم',
        'حشره',
        'کندو',
        'اقیانوس',
        'مرجان',
        'نیلوفر',
        'درخت',
        'هابیت',
        'لیزارد',
        'دوزیست',
        'انسان',
        'verdant',
        'nature',
        'forest',
        'bio',
        'flora',
        'druid',
        'mantis',
        'human',
      ],
    ],
    [
      'celestial',
      [
        'آسمانی',
        'فرشته',
        'خورشید',
        'ستاره',
        'بهشت',
        'اساطیر',
        'المپ',
        'اهورایی',
        'عاشقانه',
        'رویا',
        'مهتاب',
        'شفق',
        'ققنوس',
        'الف',
        'celestial',
        'angel',
        'solar',
        'star',
        'mythic',
        'heaven',
        'dream',
      ],
    ],
    [
      'arcane',
      [
        'آرکین',
        'جادو',
        'مانا',
        'بلور',
        'منشور',
        'فانتزی',
        'فلسفی',
        'انتزاعی',
        'کیمیا',
        'هندسه',
        'منطق',
        'سایونیک',
        'ماتریکس',
        'آنوبیس',
        'پارادوکس',
        'arcane',
        'magic',
        'crystal',
        'mystic',
        'fantasy',
        'psionic',
        'alchemy',
      ],
    ],
  ];

  for (const [key, keywords] of rules) {
    for (const kw of keywords) {
      if (text.includes(kw) || stripped.includes(kw)) {
        return key;
      }
    }
  }
  return null;
}

function buildAccent(
  emblemKey: CreationCardEmblemKey,
  badgeTextFa: string
): CreationCardAccent {
  const palette = EMBLEM_PALETTES[emblemKey] ?? EMBLEM_PALETTES.arcane;
  return {
    primaryHex: palette.primaryHex,
    borderHex: palette.borderHex,
    glowBgClass: palette.glowBgClass,
    badgeBgClass: palette.badgeBgClass,
    badgeTextFa,
    emblemKey,
  };
}

export function resolveRaceCardArt(
  params: ResolveRaceCardArtParams = {}
): CreationCardArtResult {
  const safeParams = params ?? {};
  const normalizedId = normalizeText(safeParams.raceId);
  const normalizedName = normalizeText(safeParams.nameFa);
  const normalizedCategory = normalizeText(safeParams.raceCategory);

  const matchedRace: RaceDataItem | null =
    (normalizedId ? RACE_BY_ID.get(normalizedId) : undefined) ??
    (normalizedName
      ? ALL_RACES.find((r) => normalizeText(r.name) === normalizedName)
      : undefined) ??
    null;

  const effectiveId = matchedRace?.id ?? safeParams.raceId;
  const effectiveName = matchedRace?.name ?? safeParams.nameFa;
  const effectiveCategory = matchedRace?.category ?? safeParams.raceCategory;

  const compactId = normalizeText(effectiveId).replace(/[\s-]+/g, '_');
  const combinedText = normalizeText(`${effectiveName ?? ''} ${effectiveCategory ?? ''}`);

  let emblemKey: CreationCardEmblemKey | undefined = RACE_ID_TO_EMBLEM[compactId];
  if (!emblemKey) {
    emblemKey = resolveEmblemFromKeywords(combinedText) ?? undefined;
  }
  if (!emblemKey) {
    const hashSeed = compactId || combinedText || 'default_race';
    const idx = Math.abs(stableHash(hashSeed)) % EMBLEM_ORDER.length;
    emblemKey = EMBLEM_ORDER[Number.isFinite(idx) ? idx : 0] ?? 'verdant';
  }

  const palette = EMBLEM_PALETTES[emblemKey];
  const visualMeta = resolveRaceCardVisualMeta(
    effectiveId ?? effectiveName,
    matchedRace?.bonus
  );

  const hashInput = `${compactId}|${normalizeText(effectiveName)}|${normalizeText(effectiveCategory)}`;
  const hash = stableHash(hashInput || 'race');
  const jitter0 = (hash % 7) - 3;
  const jitter1 = ((hash >>> 3) % 7) - 3;
  const jitter2 = ((hash >>> 6) % 7) - 3;

  const rawGrowth =
    visualMeta.statBars.growth * 0.65 + palette.raceBaseStats[0] * 0.35 + jitter0;
  const rawCombat =
    visualMeta.statBars.combat * 0.65 + palette.raceBaseStats[1] * 0.35 + jitter1;
  const rawDaoWisdom =
    ((visualMeta.statBars.wisdom + visualMeta.statBars.energy) * 0.5) * 0.65 +
    palette.raceBaseStats[2] * 0.35 +
    jitter2;

  const badgeTextFa =
    typeof effectiveCategory === 'string' && effectiveCategory.trim().length > 0
      ? effectiveCategory.trim()
      : palette.raceBadgeFa;

  const stats: readonly CreationCardStatBar[] = [
    {
      labelFa: 'رشد',
      valuePct: clampStatPct(rawGrowth, palette.raceBaseStats[0]),
      barColorClass: 'bg-emerald-400',
    },
    {
      labelFa: 'رزم',
      valuePct: clampStatPct(rawCombat, palette.raceBaseStats[1]),
      barColorClass: 'bg-rose-400',
    },
    {
      labelFa: 'حکمت دائو',
      valuePct: clampStatPct(rawDaoWisdom, palette.raceBaseStats[2]),
      barColorClass: 'bg-violet-400',
    },
  ];

  return {
    accent: buildAccent(emblemKey, badgeTextFa),
    stats,
  };
}

export function resolveSeedCardArt(
  params: ResolveSeedCardArtParams = {}
): CreationCardArtResult {
  const safeParams = params ?? {};
  const normalizedId = normalizeText(safeParams.seedId);
  const normalizedName = normalizeText(safeParams.nameFa);

  const matchedSeed: SeedDataItem | null =
    (normalizedId ? SEED_BY_ID.get(normalizedId) : undefined) ??
    (normalizedName
      ? ALL_SEEDS.find((s) => normalizeText(s.name) === normalizedName)
      : undefined) ??
    null;

  const effectiveId = matchedSeed?.id ?? safeParams.seedId;
  const effectiveName = matchedSeed?.name ?? safeParams.nameFa;
  const effectiveCategory = matchedSeed?.category ?? '';

  let emblemKey: CreationCardEmblemKey | undefined =
    LEGACY_SEED_EMBLEM_MAP[normalizedId];

  if (!emblemKey && matchedSeed) {
    const catNorm = normalizeText(matchedSeed.category);
    if (catNorm.includes('سایبرنتیک') || catNorm.includes('صنعتی')) {
      emblemKey = 'forge';
    } else if (catNorm.includes('طبیعت')) {
      emblemKey = 'verdant';
    } else if (catNorm.includes('ترسناک') || catNorm.includes('گوتیک')) {
      emblemKey = 'void';
    } else if (catNorm.includes('آخرالزمان')) {
      emblemKey = 'martial';
    } else if (catNorm.includes('باستانی')) {
      emblemKey = 'martial';
    } else if (catNorm.includes('عاشقانه') || catNorm.includes('اساطیر')) {
      emblemKey = 'celestial';
    } else if (catNorm.includes('فانتزی') || catNorm.includes('فلسفی')) {
      emblemKey = 'arcane';
    } else if (catNorm.includes('علمی')) {
      const seedNameKey = resolveEmblemFromKeywords(normalizeText(matchedSeed.name));
      emblemKey = seedNameKey ?? 'forge';
    }
  }

  if (!emblemKey) {
    const keywordSource = normalizeText(`${effectiveName ?? ''} ${effectiveCategory} ${effectiveId ?? ''}`);
    emblemKey = resolveEmblemFromKeywords(keywordSource) ?? undefined;
  }

  if (!emblemKey) {
    const branch = resolveSeedBranchTheme(effectiveCategory || effectiveName || effectiveId);
    const branchToEmblem: Readonly<Record<string, CreationCardEmblemKey>> = {
      scifi: 'forge',
      fantasy: 'arcane',
      cosmic: 'void',
      mythic: 'celestial',
      nature: 'verdant',
      mechanical: 'forge',
    };
    emblemKey = branchToEmblem[branch.branchKey];
  }

  if (!emblemKey) {
    const idx = Math.abs(stableHash(normalizedId || normalizedName || 'seed')) % EMBLEM_ORDER.length;
    emblemKey = EMBLEM_ORDER[Number.isFinite(idx) ? idx : 0] ?? 'void';
  }

  const palette = EMBLEM_PALETTES[emblemKey];
  const hashKey = `${normalizeText(effectiveId)}|${normalizeText(effectiveName)}|${normalizeText(effectiveCategory)}`;
  const hash = stableHash(hashKey || 'seed');

  const delta0 = (hash % 17) - 8;
  const delta1 = ((hash >>> 5) % 17) - 8;
  const delta2 = ((hash >>> 10) % 17) - 8;

  const rawDaoPower = palette.seedBaseStats[0] + delta0;
  const rawClimateSync = palette.seedBaseStats[1] + delta1;
  const rawEvolution = palette.seedBaseStats[2] + delta2;

  const badgeTextFa =
    effectiveCategory.trim().length > 0 ? effectiveCategory.trim() : palette.seedBadgeFa;

  const stats: readonly CreationCardStatBar[] = [
    {
      labelFa: 'قدرت دائو',
      valuePct: clampStatPct(rawDaoPower, palette.seedBaseStats[0]),
      barColorClass: palette.seedPrimaryBarClass,
    },
    {
      labelFa: 'تطابق اقلیمی',
      valuePct: clampStatPct(rawClimateSync, palette.seedBaseStats[1]),
      barColorClass: 'bg-sky-400',
    },
    {
      labelFa: 'انرژی کیهانی',
      valuePct: clampStatPct(rawEvolution, palette.seedBaseStats[2]),
      barColorClass: 'bg-amber-400',
    },
  ];

  return {
    accent: buildAccent(emblemKey, badgeTextFa),
    stats,
  };
}
