import type { ConcreteSeedId } from '../types/game';

export type ConquestTier = 'planet' | 'interstellar' | 'galactic';

export type GalaxyPlanetId =
  | 'home'
  | 'continent_1'
  | 'continent_2'
  | 'continent_3'
  | 'continent_4'
  | 'continent_5'
  | 'moon'
  | 'mars'
  | 'venus'
  | 'alpha_centauri'
  | 'kepler_unknown'
  | 'galactic_core';

export interface GalaxyPlanetRewards {
  population: number;
  energy: number;
  gold: number;
  diamonds: number;
}

export interface GalaxyPlanetEnemy {
  guardianName: string;
  race: string;
  seedId: ConcreteSeedId;
  baseHp: number;
  attackPower: number;
}

export interface GalaxyPlanetVisual {
  primaryColor: string;
  accentColor: string;
  surfaceGradient: string;
  ringColor?: string;
  sizePx: number;
}

export interface GalaxyPlanetNode {
  id: GalaxyPlanetId;
  tier: ConquestTier;
  order: number;
  name: string;
  subtitle: string;
  description: string;
  isHome?: boolean;
  requiredPower: number;
  requiredWisdom: number;
  /** هزینه انرژی برای اتحاد مسالمت‌آمیز (تب ۱) یا ضمیمه‌سازی مداری (تب ۲) */
  unifyEnergyCost?: number;
  /** هزینه طلا برای اتحاد مسالمت‌آمیز (تب ۱) */
  unifyGoldCost?: number;
  /** شماره مدار اطراف سیاره مادری در تب ۲ */
  orbitIndex?: 1 | 2 | 3;
  rewards: GalaxyPlanetRewards;
  enemy: GalaxyPlanetEnemy;
  visual: GalaxyPlanetVisual;
  position: {
    xPct: number;
    yPct: number;
  };
}

export const PLANET_CONTINENT_NODES: readonly GalaxyPlanetNode[] = [
  {
    id: 'continent_1',
    tier: 'planet',
    order: 1,
    name: 'قاره زرین‌دشت',
    subtitle: 'قبیله خورشید · قاره نخست',
    description:
      'دشت‌های حاصلخیز شرقی که قبیله خورشید بر معادن سطحی آن فرمان می‌راند. اتحاد با این قاره نخستین گام یکپارچگی سیاره است.',
    requiredPower: 25,
    requiredWisdom: 0,
    unifyEnergyCost: 40,
    unifyGoldCost: 60,
    rewards: {
      population: 140,
      energy: 65,
      gold: 90,
      diamonds: 3,
    },
    enemy: {
      guardianName: 'سالار قبیله خورشید',
      race: 'انسان',
      seedId: 'magic',
      baseHp: 85,
      attackPower: 12,
    },
    visual: {
      primaryColor: '#f59e0b',
      accentColor: '#fde68a',
      surfaceGradient: 'radial-gradient(circle at 30% 28%, #fde68a, #d97706 58%, #451a03 100%)',
      sizePx: 60,
    },
    position: { xPct: 22, yPct: 74 },
  },
  {
    id: 'continent_2',
    tier: 'planet',
    order: 2,
    name: 'کوهستان آهنین',
    subtitle: 'قبیله سنگ · قاره دوم',
    description:
      'رشته‌کوه‌های آهنی و دژهای صخره‌ای با ذخایر عظیم انرژی زمین‌گرمایی که توسط جنگجویان سرسخت محافظت می‌شود.',
    requiredPower: 75,
    requiredWisdom: 30,
    unifyEnergyCost: 90,
    unifyGoldCost: 130,
    rewards: {
      population: 220,
      energy: 110,
      gold: 150,
      diamonds: 5,
    },
    enemy: {
      guardianName: 'رییس قبیله سنگ',
      race: 'اورک جنگجو',
      seedId: 'apocalyptic',
      baseHp: 135,
      attackPower: 18,
    },
    visual: {
      primaryColor: '#ef4444',
      accentColor: '#fca5a5',
      surfaceGradient: 'radial-gradient(circle at 30% 28%, #fca5a5, #b91c1c 56%, #2b0909 100%)',
      sizePx: 62,
    },
    position: { xPct: 76, yPct: 76 },
  },
  {
    id: 'continent_3',
    tier: 'planet',
    order: 3,
    name: 'مجمع‌الجزایر کریستال',
    subtitle: 'قبیله موج · قاره سوم',
    description:
      'جزایر شناور بلورین در اقیانوس میانی که دانشمندان الف در برج‌های مرجانی آن به نگهبانی مشغولند.',
    requiredPower: 150,
    requiredWisdom: 75,
    unifyEnergyCost: 150,
    unifyGoldCost: 220,
    rewards: {
      population: 340,
      energy: 170,
      gold: 210,
      diamonds: 6,
    },
    enemy: {
      guardianName: 'نگهبانان برج مرجانی',
      race: 'الف والا',
      seedId: 'science',
      baseHp: 190,
      attackPower: 25,
    },
    visual: {
      primaryColor: '#06b6d4',
      accentColor: '#67e8f9',
      surfaceGradient: 'radial-gradient(circle at 30% 28%, #a5f3fc, #0891b2 56%, #083344 100%)',
      sizePx: 64,
    },
    position: { xPct: 78, yPct: 40 },
  },
  {
    id: 'continent_4',
    tier: 'planet',
    order: 4,
    name: 'فلات یخ‌های شمالی',
    subtitle: 'قبیله برف · قاره چهارم',
    description:
      'سرزمین یخ‌زده قطب شمال که گونه‌های کیتینی زیر یخ‌ها کندوهای عظیم انرژی را در اختیار گرفته‌اند.',
    requiredPower: 260,
    requiredWisdom: 145,
    unifyEnergyCost: 240,
    unifyGoldCost: 340,
    rewards: {
      population: 480,
      energy: 230,
      gold: 290,
      diamonds: 8,
    },
    enemy: {
      guardianName: 'ملکه کندوی یخ‌بندان',
      race: 'حشره‌گونگان کندو (مانتیس)',
      seedId: 'cyberpunk',
      baseHp: 250,
      attackPower: 32,
    },
    visual: {
      primaryColor: '#38bdf8',
      accentColor: '#e0f2fe',
      surfaceGradient: 'radial-gradient(circle at 30% 28%, #e0f2fe, #0284c7 56%, #0c192c 100%)',
      sizePx: 64,
    },
    position: { xPct: 22, yPct: 38 },
  },
  {
    id: 'continent_5',
    tier: 'planet',
    order: 5,
    name: 'دژ آتشفشان مرکزی',
    subtitle: 'قبیله شعله · قاره پنجم',
    description:
      'آخرین دژ مقاوم سیاره بر فراز دهانه آتشفشان مرکزی؛ فتح یا اتحاد این قاره تمام سیاره را زیر یک پرچم متحد می‌کند.',
    requiredPower: 400,
    requiredWisdom: 220,
    unifyEnergyCost: 350,
    unifyGoldCost: 480,
    rewards: {
      population: 700,
      energy: 320,
      gold: 420,
      diamonds: 12,
    },
    enemy: {
      guardianName: 'اژدهای نگهبان دژ مرکزی',
      race: 'اژدها',
      seedId: 'shadow',
      baseHp: 330,
      attackPower: 40,
    },
    visual: {
      primaryColor: '#f97316',
      accentColor: '#fde047',
      surfaceGradient: 'radial-gradient(circle at 30% 28%, #fde047, #ea580c 54%, #3b0712 100%)',
      sizePx: 70,
    },
    position: { xPct: 50, yPct: 18 },
  },
] as const;

export const INTERSTELLAR_HOME_ANCHOR: GalaxyPlanetNode = {
  id: 'home',
  tier: 'interstellar',
  order: 0,
  name: 'سیاره مادری',
  subtitle: 'مرکز فرماندهی منظومه',
  description:
    'سیاره متحدشده شما در مرکز منظومه که سفینه‌ها و ناوگان‌های بین‌سیاره‌ای از مدار آن به سوی ماه، مریخ و زهره پرتاب می‌شوند.',
  isHome: true,
  requiredPower: 0,
  requiredWisdom: 0,
  rewards: {
    population: 0,
    energy: 0,
    gold: 0,
    diamonds: 0,
  },
  enemy: {
    guardianName: 'نگهبانان بومی',
    race: 'انسان',
    seedId: 'magic',
    baseHp: 100,
    attackPower: 14,
  },
  visual: {
    primaryColor: '#38bdf8',
    accentColor: '#fbbf24',
    surfaceGradient: 'radial-gradient(circle at 30% 28%, #7dd3fc, #0284c7 58%, #0c1445 100%)',
    sizePx: 76,
  },
  position: { xPct: 50, yPct: 50 },
};

export const INTERSTELLAR_ORBIT_PLANETS: readonly GalaxyPlanetNode[] = [
  {
    id: 'moon',
    tier: 'interstellar',
    order: 1,
    orbitIndex: 1,
    name: 'ماه',
    subtitle: 'مدار اول · قمر نقره‌ای',
    description:
      'نزدیک‌ترین جرم مداری به سیاره مادری با معادن هلیوم-۳. با ساخت سفینه یا رسیدن به دانش کافی می‌توانید آن را ضمیمه یا فتح کنید.',
    requiredPower: 500,
    requiredWisdom: 300,
    unifyEnergyCost: 420,
    rewards: {
      population: 1000,
      energy: 350,
      gold: 300,
      diamonds: 12,
    },
    enemy: {
      guardianName: 'لژیون نقره‌ای ماه',
      race: 'سایبورگ',
      seedId: 'cyberpunk',
      baseHp: 380,
      attackPower: 44,
    },
    visual: {
      primaryColor: '#e2e8f0',
      accentColor: '#94a3b8',
      surfaceGradient: 'radial-gradient(circle at 32% 28%, #f8fafc, #94a3b8 56%, #1e293b 100%)',
      sizePx: 58,
    },
    position: { xPct: 68, yPct: 33 },
  },
  {
    id: 'mars',
    tier: 'interstellar',
    order: 2,
    orbitIndex: 2,
    name: 'مریخ',
    subtitle: 'مدار دوم · سیاره سرخ',
    description:
      'سرزمین دره‌های آهنین و گنبدهای سرخ؛ ضمیمه‌کردن مریخ ظرفیت جمعیتی و قدرت نظامی امپراتوری را دوچندان می‌کند.',
    requiredPower: 1050,
    requiredWisdom: 650,
    unifyEnergyCost: 760,
    rewards: {
      population: 2000,
      energy: 650,
      gold: 550,
      diamonds: 20,
    },
    enemy: {
      guardianName: 'فرمانده دژ سرخ',
      race: 'اورک جنگجو',
      seedId: 'apocalyptic',
      baseHp: 560,
      attackPower: 62,
    },
    visual: {
      primaryColor: '#f97316',
      accentColor: '#fdba74',
      surfaceGradient: 'radial-gradient(circle at 32% 28%, #fed7aa, #ea580c 54%, #450a0a 100%)',
      sizePx: 66,
    },
    position: { xPct: 19, yPct: 48 },
  },
  {
    id: 'venus',
    tier: 'interstellar',
    order: 3,
    orbitIndex: 3,
    name: 'زهره',
    subtitle: 'مدار سوم · نگین ابرهای زرین',
    description:
      'سیاره پوشیده از ابرهای پلاسمایی و راکتورهای خورشیدی طبیعی؛ فتح یا ضمیمه کردن زهره منظومه شمسی را تکمیل می‌کند.',
    requiredPower: 1700,
    requiredWisdom: 1050,
    unifyEnergyCost: 1100,
    rewards: {
      population: 3000,
      energy: 950,
      gold: 800,
      diamonds: 28,
    },
    enemy: {
      guardianName: 'ملکه ابرهای زهره',
      race: 'حشره‌گونگان کندو (مانتیس)',
      seedId: 'science',
      baseHp: 740,
      attackPower: 80,
    },
    visual: {
      primaryColor: '#eab308',
      accentColor: '#fef08a',
      surfaceGradient: 'radial-gradient(circle at 32% 28%, #fef08a, #ca8a04 54%, #422006 100%)',
      ringColor: 'rgba(250, 204, 21, 0.45)',
      sizePx: 68,
    },
    position: { xPct: 76, yPct: 78 },
  },
] as const;

export const GALACTIC_TIER_PLANETS: readonly GalaxyPlanetNode[] = [
  {
    id: 'alpha_centauri',
    tier: 'galactic',
    order: 1,
    name: 'آلفا قنطورس',
    subtitle: 'منظومه دوتایی نور و آتش',
    description:
      'نخستین ستاره دوردست پس از خروج از منظومه شمسی؛ پاسداران فرشته‌گون در مدار دو خورشید دوقلو با نبردی سنگین انتظار می‌کشند.',
    requiredPower: 2500,
    requiredWisdom: 1600,
    rewards: {
      population: 4000,
      energy: 1400,
      gold: 1000,
      diamonds: 38,
    },
    enemy: {
      guardianName: 'سپاه بال‌طلایی قنطورس',
      race: 'فرشته',
      seedId: 'celestial',
      baseHp: 940,
      attackPower: 96,
    },
    visual: {
      primaryColor: '#fbbf24',
      accentColor: '#fde68a',
      surfaceGradient: 'radial-gradient(circle at 32% 28%, #fef08a, #d97706 52%, #3b0764 100%)',
      ringColor: 'rgba(251, 191, 36, 0.55)',
      sizePx: 72,
    },
    position: { xPct: 26, yPct: 79 },
  },
  {
    id: 'kepler_unknown',
    tier: 'galactic',
    order: 2,
    name: 'سیاره ناشناخته کپلر-X',
    subtitle: 'سرزمین مه‌آلود فضای عمیق',
    description:
      'جهانی مرموز و ثبت‌نشده در نقشه‌های کهن که گونه‌های بیگانه سایه‌نشین با فناوری خلاء از هسته آن محافظت می‌کنند.',
    requiredPower: 3700,
    requiredWisdom: 2400,
    rewards: {
      population: 5500,
      energy: 1950,
      gold: 1450,
      diamonds: 52,
    },
    enemy: {
      guardianName: 'ناظران خلاء کپلر',
      race: 'حشره‌گونگان کندو (مانتیس)',
      seedId: 'cyberpunk',
      baseHp: 1220,
      attackPower: 118,
    },
    visual: {
      primaryColor: '#14b8a6',
      accentColor: '#5eead4',
      surfaceGradient: 'radial-gradient(circle at 32% 28%, #99f6e4, #0f766e 52%, #042f2e 100%)',
      ringColor: 'rgba(94, 234, 212, 0.5)',
      sizePx: 74,
    },
    position: { xPct: 75, yPct: 50 },
  },
  {
    id: 'galactic_core',
    tier: 'galactic',
    order: 3,
    name: 'هسته کهکشان',
    subtitle: 'تاج کیهانی و تخت اژدهایان',
    description:
      'قلب تپنده کهکشان که باستانی‌ترین اژدهایان کیهانی از آن محافظت می‌کنند. فتح آن شما را به فرمانروای مطلق کهکشان بدل می‌کند.',
    requiredPower: 5200,
    requiredWisdom: 3500,
    rewards: {
      population: 8000,
      energy: 3000,
      gold: 2500,
      diamonds: 80,
    },
    enemy: {
      guardianName: 'اژدهای اعظم هسته کهکشان',
      race: 'اژدها',
      seedId: 'shadow',
      baseHp: 1580,
      attackPower: 142,
    },
    visual: {
      primaryColor: '#c084fc',
      accentColor: '#22d3ee',
      surfaceGradient:
        'radial-gradient(circle at 34% 30%, #f0abfc, #7e22ce 50%, #090314 100%)',
      ringColor: 'rgba(34, 211, 238, 0.65)',
      sizePx: 84,
    },
    position: { xPct: 48, yPct: 19 },
  },
] as const;

export const ALL_CONQUERABLE_NODES: readonly GalaxyPlanetNode[] = [
  ...PLANET_CONTINENT_NODES,
  ...INTERSTELLAR_ORBIT_PLANETS,
  ...GALACTIC_TIER_PLANETS,
];

export const GALAXY_CONQUEST_PLANETS: readonly GalaxyPlanetNode[] = [
  INTERSTELLAR_HOME_ANCHOR,
  ...ALL_CONQUERABLE_NODES,
];

export const DEFAULT_CONQUERED_PLANETS: readonly GalaxyPlanetId[] = ['home'];

const VALID_PLANET_IDS = new Set<string>(GALAXY_CONQUEST_PLANETS.map((p) => p.id));

export function sanitizeConqueredPlanets(raw: unknown): GalaxyPlanetId[] {
  const result = new Set<GalaxyPlanetId>(['home']);
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && VALID_PLANET_IDS.has(item)) {
        result.add(item as GalaxyPlanetId);
      }
    }
  }
  return Array.from(result);
}

export const HOME_PLANET_ID = 'home_planet' as const;

export const STANDALONE_PLANET_IDS: readonly GalaxyPlanetId[] = [
  'moon',
  'mars',
  'venus',
  'alpha_centauri',
  'kepler_unknown',
  'galactic_core',
];

const STANDALONE_PLANET_ID_SET = new Set<string>(STANDALONE_PLANET_IDS);

export function isStandalonePlanetId(id: string): boolean {
  return STANDALONE_PLANET_ID_SET.has(id);
}

const PLANET_SEED_CANDIDATES: Record<string, readonly ConcreteSeedId[]> = {
  moon: ['cyberpunk', 'science', 'mystic', 'norse'],
  mars: ['apocalyptic', 'steampunk', 'mythic', 'shadow'],
  venus: ['science', 'egyptian', 'atlantis', 'dreams'],
  alpha_centauri: ['celestial', 'mythic', 'dreams', 'magic'],
  kepler_unknown: ['cthulhu', 'atlantis', 'mystic', 'cyberpunk'],
  galactic_core: ['shadow', 'magic', 'celestial', 'apocalyptic'],
};

export function resolveConqueredPlanetSeedId(
  planetId: string,
  excludedSeedIds: Iterable<string> = [],
): ConcreteSeedId {
  const excluded = new Set(excludedSeedIds);
  const node = getGalaxyPlanetById(planetId);
  const candidates: ConcreteSeedId[] = [
    ...(PLANET_SEED_CANDIDATES[planetId] ?? []),
    ...(node ? [node.enemy.seedId] : []),
    'science',
    'magic',
    'mythic',
    'cyberpunk',
    'apocalyptic',
    'celestial',
  ];

  for (const candidate of candidates) {
    if (!excluded.has(candidate)) {
      return candidate;
    }
  }
  return candidates[0] ?? 'science';
}

export function getGalaxyPlanetById(id: string): GalaxyPlanetNode | undefined {
  return GALAXY_CONQUEST_PLANETS.find((p) => p.id === id);
}

export interface EmpireProgressionSummary {
  conqueredContinentsCount: number;
  totalContinentsCount: number;
  isPlanetUnified: boolean;
  conqueredSolarCount: number;
  totalSolarCount: number;
  isSolarSystemConquered: boolean;
  conqueredGalacticCount: number;
  totalGalacticCount: number;
  conqueredTotalCount: number;
  totalStagesCount: number;
  overallProgressPct: number;
  currentPhaseLabel: string;
}

export function computeEmpireProgression(
  conqueredPlanets: readonly string[] | undefined,
): EmpireProgressionSummary {
  const conqueredSet = new Set(sanitizeConqueredPlanets(conqueredPlanets));

  const conqueredContinentsCount = PLANET_CONTINENT_NODES.filter((n) =>
    conqueredSet.has(n.id),
  ).length;
  const totalContinentsCount = PLANET_CONTINENT_NODES.length;
  const isPlanetUnified = conqueredContinentsCount >= totalContinentsCount;

  const conqueredSolarCount = INTERSTELLAR_ORBIT_PLANETS.filter((n) =>
    conqueredSet.has(n.id),
  ).length;
  const totalSolarCount = INTERSTELLAR_ORBIT_PLANETS.length;
  const isSolarSystemConquered =
    isPlanetUnified && conqueredSolarCount >= totalSolarCount;

  const conqueredGalacticCount = GALACTIC_TIER_PLANETS.filter((n) =>
    conqueredSet.has(n.id),
  ).length;
  const totalGalacticCount = GALACTIC_TIER_PLANETS.length;

  const conqueredTotalCount =
    conqueredContinentsCount + conqueredSolarCount + conqueredGalacticCount;
  const totalStagesCount =
    totalContinentsCount + totalSolarCount + totalGalacticCount;

  const overallProgressPct = Math.min(
    100,
    Math.round((conqueredTotalCount / Math.max(1, totalStagesCount)) * 100),
  );

  let currentPhaseLabel = 'در حال اتحاد سیاره';
  if (conqueredTotalCount >= totalStagesCount) {
    currentPhaseLabel = 'امپراتور مطلق کهکشان';
  } else if (isSolarSystemConquered) {
    currentPhaseLabel = 'در حال فتح کهکشان';
  } else if (isPlanetUnified) {
    currentPhaseLabel = 'در حال گسترش بین‌سیاره‌ای';
  }

  return {
    conqueredContinentsCount,
    totalContinentsCount,
    isPlanetUnified,
    conqueredSolarCount,
    totalSolarCount,
    isSolarSystemConquered,
    conqueredGalacticCount,
    totalGalacticCount,
    conqueredTotalCount,
    totalStagesCount,
    overallProgressPct,
    currentPhaseLabel,
  };
}
