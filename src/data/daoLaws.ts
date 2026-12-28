import { ALL_RACES, RACE_CATEGORIES, type RaceCategory } from './raceData';
import { ALL_SEEDS } from './seedData';

export type DaoLawTier = 'supreme' | 'major' | 'minor';

export type DaoLawCategory =
  | 'elemental'
  | 'space_time'
  | 'combat'
  | 'life_soul'
  | 'creation';

export type DaoLawBuffType =
  | 'power'
  | 'wisdom'
  | 'population'
  | 'energy'
  | 'gold';

export type DaoAffinityRaceCategory = RaceCategory;

export interface DaoLaw {
  id: string;
  number: number;
  name: string;
  tier: DaoLawTier;
  category: DaoLawCategory;
  originSeedIndex: number;
  affinityRaceCategory: DaoAffinityRaceCategory;
  wisdomCostPerLevel: number;
  buffType: DaoLawBuffType;
  buffValue: number;
  description: string;
}

export interface DaoLawQueryOptions {
  query?: string;
  tier?: DaoLawTier | 'all';
  category?: DaoLawCategory | 'all';
  buffType?: DaoLawBuffType | 'all';
  originSeedIndex?: number | 'all';
  affinityRaceCategory?: string | 'all';
  alliedRaceCategories?: readonly string[];
  page?: number;
  pageSize?: number;
}

export interface PaginatedDaoLawsResult {
  items: DaoLaw[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export const TOTAL_DAO_LAWS = 3000;

export const DAO_TIER_LABELS: Record<DaoLawTier, string> = {
  supreme: 'قانون اعظم',
  major: 'قانون بزرگ',
  minor: 'قانون فرعی',
};

export const DAO_CATEGORY_LABELS: Record<DaoLawCategory, string> = {
  elemental: 'عناصر و طبیعت',
  space_time: 'زمان و فضا',
  combat: 'نبرد و سلاح',
  life_soul: 'حیات و روح',
  creation: 'آفرینش و نظم',
};

export const DAO_BUFF_LABELS: Record<DaoLawBuffType, string> = {
  power: 'قدرت رزمی',
  wisdom: 'تولید خرد',
  population: 'رشد جمعیت',
  energy: 'تولید انرژی',
  gold: 'درآمد طلا',
};

const CATEGORIES: readonly DaoLawCategory[] = [
  'elemental',
  'space_time',
  'combat',
  'life_soul',
  'creation',
];

const CATEGORY_DEFAULT_BUFFS: Record<
  DaoLawCategory,
  readonly DaoLawBuffType[]
> = {
  elemental: ['energy', 'power', 'gold'],
  space_time: ['wisdom', 'energy', 'power'],
  combat: ['power', 'energy', 'gold'],
  life_soul: ['population', 'wisdom', 'power'],
  creation: ['gold', 'population', 'wisdom'],
};

const CATEGORY_RACE_AFFINITY_WEIGHTS: Record<
  DaoLawCategory,
  readonly DaoAffinityRaceCategory[]
> = {
  elemental: [
    'فانتزی',
    'فانتزی',
    'اساطیری',
    'اساطیری',
    'کیهانی',
    'کیهانی',
    'جهش‌یافته',
    'علمی-تخیلی',
  ],
  space_time: [
    'علمی-تخیلی',
    'علمی-تخیلی',
    'کیهانی',
    'کیهانی',
    'اساطیری',
    'فانتزی',
    'جهش‌یافته',
    'کیهانی',
  ],
  combat: [
    'جهش‌یافته',
    'جهش‌یافته',
    'اساطیری',
    'اساطیری',
    'فانتزی',
    'فانتزی',
    'علمی-تخیلی',
    'کیهانی',
  ],
  life_soul: [
    'اساطیری',
    'اساطیری',
    'فانتزی',
    'فانتزی',
    'جهش‌یافته',
    'جهش‌یافته',
    'کیهانی',
    'علمی-تخیلی',
  ],
  creation: [
    'کیهانی',
    'کیهانی',
    'علمی-تخیلی',
    'علمی-تخیلی',
    'فانتزی',
    'اساطیری',
    'جهش‌یافته',
    'فانتزی',
  ],
};

const SUPREME_LAW_SPECS: readonly Omit<
  DaoLaw,
  'id' | 'number' | 'tier' | 'originSeedIndex'
>[] = [
  {
    name: 'قانون اعظم زمان',
    category: 'space_time',
    affinityRaceCategory: 'کیهانی',
    wisdomCostPerLevel: 2500,
    buffType: 'wisdom',
    buffValue: 15,
    description:
      'فرمانروایی بر جریان لحظه‌ها، شتاب بخشیدن به تکامل تمدن و خوانش پژواک گذشته و آینده در هستی.',
  },
  {
    name: 'قانون اعظم فضا',
    category: 'space_time',
    affinityRaceCategory: 'علمی-تخیلی',
    wisdomCostPerLevel: 2400,
    buffType: 'energy',
    buffValue: 14,
    description:
      'تسلط بر ابعاد کیهانی، درهم‌تنیدن فواصل ستاره‌ای و گشودن گذرگاه‌های میان‌جهانی.',
  },
  {
    name: 'قانون اعظم خلقت',
    category: 'creation',
    affinityRaceCategory: 'کیهانی',
    wisdomCostPerLevel: 2350,
    buffType: 'population',
    buffValue: 14,
    description:
      'دمیدن شکل و معنا در ماده خام کیهانی و برپایی بنیان‌های جاودان برای پیدایش جهان‌ها و نژادها.',
  },
  {
    name: 'قانون اعظم نابودی',
    category: 'combat',
    affinityRaceCategory: 'جهش‌یافته',
    wisdomCostPerLevel: 2300,
    buffType: 'power',
    buffValue: 15,
    description:
      'اصل بازگشت ماده و انرژی به نیستی مطلق؛ نیرویی که هر مانع، سد و تمدن متخاصمی را در هم می‌شکند.',
  },
  {
    name: 'قانون اعظم حیات و مرگ',
    category: 'life_soul',
    affinityRaceCategory: 'اساطیری',
    wisdomCostPerLevel: 2200,
    buffType: 'population',
    buffValue: 13,
    description:
      'چرخه ابدی زایش، رشد و زوال در تمام سیارات زنده و تسلط بر مرز باریک میان بقا و فنا.',
  },
  {
    name: 'قانون اعظم سرنوشت',
    category: 'creation',
    affinityRaceCategory: 'اساطیری',
    wisdomCostPerLevel: 2150,
    buffType: 'gold',
    buffValue: 13,
    description:
      'بافتن رشته‌های نامرئی بخت و پیشامد در تاریخ تمدن‌ها و هدایت جریان ثروت و فرصت‌های کیهانی.',
  },
  {
    name: 'قانون اعظم کارما',
    category: 'life_soul',
    affinityRaceCategory: 'فانتزی',
    wisdomCostPerLevel: 2050,
    buffType: 'wisdom',
    buffValue: 12,
    description:
      'ترازوی دقیق علت و معلول در کیهان که هر کنش تمدن‌ها را با بازتابی هم‌وزن پاسخ می‌دهد.',
  },
  {
    name: 'قانون اعظم روح',
    category: 'life_soul',
    affinityRaceCategory: 'فانتزی',
    wisdomCostPerLevel: 1950,
    buffType: 'wisdom',
    buffValue: 12,
    description:
      'شناخت ژرف‌ترین لایه آگاهی موجودات زنده، تقویت اراده جمعی و صعود معنوی نژادها.',
  },
  {
    name: 'قانون اعظم آشوب',
    category: 'combat',
    affinityRaceCategory: 'جهش‌یافته',
    wisdomCostPerLevel: 1900,
    buffType: 'power',
    buffValue: 13,
    description:
      'قدرت نخستین پیش از شکل‌گیری نظم؛ انرژی مهارناپذیری که بر همه‌چیز پیشی می‌گیرد.',
  },
  {
    name: 'قانون اعظم پنج عنصر',
    category: 'elemental',
    affinityRaceCategory: 'علمی-تخیلی',
    wisdomCostPerLevel: 1850,
    buffType: 'energy',
    buffValue: 12,
    description:
      'هم‌آوایی بنیادین آتش، آب، خاک، فلز و چوب که شالوده مادی تمام سیارات عالم را می‌سازد.',
  },
];

const MAJOR_LAW_TITLES_BY_CATEGORY: Record<DaoLawCategory, readonly string[]> = {
  elemental: [
    'آتش ابدی',
    'یخبندان مطلق',
    'رعد آسمانی',
    'طوفان نخستین',
    'زمین ستبر',
    'فلز کیهانی',
    'نور آغازین',
    'سایه ژرف',
    'گدازه هستی',
    'دریای بی‌کران',
    'باد بُرنده آسمان',
    'جنگل جاودان',
    'آذرخش بنفش',
    'بلور یخین',
    'توازن چهار عنصر',
    'مه جادویی',
    'جوشش ماگما',
    'پرتو خورشیدی',
    'طوفان شن ستاره‌ای',
    'شعله ققنوس',
  ],
  space_time: [
    'شکاف ابعادی',
    'شتاب زمان',
    'جاذبه سیاهچاله',
    'دروازه کهکشانی',
    'ایستایی لحظه',
    'پژواک آینده',
    'انحنای فضا',
    'افق رویداد',
    'سفر در خلأ',
    'تکینگی مطلق',
    'تأخیر زمانی',
    'مدار ستاره‌ای',
    'هم‌پوشانی ابعاد',
    'تثبیت مکان',
    'طوفان فضایی',
    'تونل کوانتومی',
    'بازگشت زمان',
    'نقطه صفر کیهان',
    'گسترش افق',
    'قفل ابعادی',
  ],
  combat: [
    'شمشیر بی‌همتا',
    'نیزه آسمان‌شکاف',
    'دژ شکست‌ناپذیر',
    'اراده رزمنده',
    'فوران خون نبرد',
    'تکنیک هزار ضربه',
    'سپر کیهانی',
    'خشم تایتان',
    'تیر سرنوشت',
    'استحکام اژدها',
    'برش خلأ',
    'گام شبح',
    'شکستن آرایش دشمن',
    'هاله فرماندهی',
    'ضربه ویرانگر',
    'دفاع مطلق',
    'غرش نبرد',
    'تسلط بر میدان',
    'لبه بی‌رحم',
    'عزم پولادین',
  ],
  life_soul: [
    'باززایی جاودان',
    'پالایش روح',
    'چشمه حیات',
    'بیداری آگاهی',
    'زنجیره تناسخ',
    'قلب تپنده سیاره',
    'رویای جمعی',
    'تحول دودمان',
    'پیوند جان‌ها',
    'مقاومت زیستی',
    'درخشش جوهره',
    'الهام خردمندان',
    'احیای خاکستر',
    'نفس جاودانگی',
    'تعادل زیست‌بوم',
    'حفاظت از ذهن',
    'تکامل شتابان',
    'چشم بصیرت',
    'جریان خون باستانی',
    'شکوفایی نسل‌ها',
  ],
  creation: [
    'نظم کیهانی',
    'کوره آفرینش',
    'بنیان‌گذاری تمدن',
    'الگوی هندسه مقدس',
    'بافت سرنوشت مادی',
    'تبدیل ماده به انرژی',
    'طلوع ستارگان',
    'تکوین قاره‌ها',
    'معماری باستانی',
    'هماهنگی کائنات',
    'پیدایش منابع کمیاب',
    'ثبات ساختار عالم',
    'طلسم‌سازی بنیادین',
    'کیمیاگری کیهانی',
    'رونق قلمرو',
    'مهر آفرینش',
    'شکل‌گیری اقلیم',
    'چرخه تولید پایدار',
    'نخستین جرقه هوش',
    'تاج حاکمیت تمدن',
  ],
};

const MAJOR_DESCRIPTIONS_BY_CATEGORY: Record<DaoLawCategory, string> = {
  elemental:
    'قانونی بنیادین در رده میانی که بر تمرکز، دگرگونی و مهار نیروهای طبیعی و عنصری سیاره نظارت دارد.',
  space_time:
    'قانونی پیشرفته که به تمدن‌ها امکان می‌دهد از محدودیت‌های فاصله و گذر خطی زمان فراتر روند.',
  combat:
    'اصل رزمی والا که قدرت تهاجمی، انسجام دفاعی و برتری استراتژیک نیروها را در نبردهای کیهانی افزایش می‌دهد.',
  life_soul:
    'قانونی ژرف برای رشد جمعیت، ارتقای سطح هوشیاری نژادها و پایداری چرخه زیستی در جهان.',
  creation:
    'قانونی سازنده که بهره‌وری ساختارهای تمدن، استخراج ثروت و نظم بنیادین سیاره را تثبیت می‌کند.',
};

interface MinorWordBank {
  forms: readonly string[];
  cores: readonly string[];
  modifiers: readonly string[];
  descriptionTemplates: readonly string[];
}

const MINOR_WORD_BANKS: Record<DaoLawCategory, MinorWordBank> = {
  elemental: {
    forms: [
      'موج',
      'جریان',
      'هاله',
      'جرقه',
      'طوفان',
      'بلور',
      'پالس',
      'گرداب',
      'لایه',
      'تراکم',
    ],
    cores: [
      'آتش',
      'یخ',
      'باد',
      'رعد',
      'خاک',
      'فلز',
      'نور',
      'تاریکی',
      'ماگما',
      'شبنم',
    ],
    modifiers: [
      'نخستین',
      'متمرکز',
      'سوزان',
      'بی‌پایان',
      'خالص',
      'وحشی',
      'کیهانی',
      'درخشان',
    ],
    descriptionTemplates: [
      'شاخه‌ای ظریف از قوانین عنصری که انرژی حاصل از {core} را در قالب {form} {modifier} متمرکز می‌کند.',
      'درک این قانون فرعی به تمدن کمک می‌کند از {form} {core} {modifier} برای تقویت ساختارهای سیاره بهره ببرد.',
    ],
  },
  space_time: {
    forms: [
      'شکاف',
      'موج',
      'گره',
      'پژواک',
      'دروازه',
      'محور',
      'انحنای',
      'لرزش',
      'گسست',
      'چینش',
    ],
    cores: [
      'زمان',
      'فضا',
      'بعد',
      'جاذبه',
      'افق',
      'مکان',
      'کرم‌چاله',
      'تکینگی',
      'خلا',
      'مدار',
    ],
    modifiers: [
      'پنهان',
      'گمشده',
      'فراگیر',
      'پایدار',
      'ابدی',
      'موازی',
      'معکوس',
      'ژرف',
    ],
    descriptionTemplates: [
      'اصلی تخصصی در هندسه کیهان که بر {form} {core} {modifier} و کارایی انتقال انرژی اثر می‌گذارد.',
      'شناخت {form} {core} {modifier} افق‌های تازه‌ای از پژوهش و دانش را به روی فرزانگان می‌گشاید.',
    ],
  },
  combat: {
    forms: [
      'ضرباهنگ',
      'فوران',
      'هاله',
      'تکنیک',
      'موج',
      'لبه',
      'طنین',
      'پویش',
      'آرایش',
      'فشار',
    ],
    cores: [
      'شمشیر',
      'نیزه',
      'سپر',
      'نبرد',
      'تیر',
      'ضربه',
      'خشم',
      'دفاع',
      'پیکار',
      'تیغ',
    ],
    modifiers: [
      'برنده',
      'سریع',
      'شکست‌ناپذیر',
      'مرگبار',
      'پرشتاب',
      'بی‌رحم',
      'فولادین',
      'قاهر',
    ],
    descriptionTemplates: [
      'قانونی فرعی در هنر رزم که {form} {core} {modifier} را در پیکارهای تمدن‌ها به اوج می‌رساند.',
      'به‌کارگیری {form} {core} {modifier} توان رزمی قهرمانان و نیروهای دفاعی سیاره را تقویت می‌کند.',
    ],
  },
  life_soul: {
    forms: [
      'نبض',
      'تپش',
      'هاله',
      'بیداری',
      'ریشه',
      'پیوند',
      'پژواک',
      'جریان',
      'شکوفایی',
      'تابش',
    ],
    cores: [
      'حیات',
      'روح',
      'خون',
      'ذهن',
      'تناسخ',
      'جان',
      'نفس',
      'رویا',
      'وجدان',
      'جوهره',
    ],
    modifiers: [
      'جاودان',
      'آرام',
      'بیدار',
      'تجدیدشونده',
      'نورانی',
      'اصیل',
      'ژرف',
      'مقدس',
    ],
    descriptionTemplates: [
      'رشته‌ای لطیف از دائو که با تنظیم {form} {core} {modifier}، بقا و رشد نژادها را تضمین می‌کند.',
      'تسلط بر {form} {core} {modifier} پیوند معنوی و سرزندگی جمعیت سیاره را افزایش می‌دهد.',
    ],
  },
  creation: {
    forms: [
      'بنیاد',
      'الگوی',
      'تراش',
      'نقطه',
      'منشور',
      'چرخ',
      'کوره',
      'توازن',
      'نقش',
      'بذر',
    ],
    cores: [
      'آفرینش',
      'کیهان',
      'تکوین',
      'نظم',
      'تمدن',
      'بنیان',
      'ساختار',
      'الگو',
      'سرشت',
      'پیدایش',
    ],
    modifiers: [
      'نخستین',
      'کیهانی',
      'هماهنگ',
      'زنده',
      'پویا',
      'ماندگار',
      'اصلی',
      'پربار',
    ],
    descriptionTemplates: [
      'قانونی کارآمد در معماری هستی که از طریق {form} {core} {modifier} به شکوفایی تمدن می‌انجامد.',
      'پژوهش در {form} {core} {modifier} بازدهی منابع، ساخت‌وساز و توسعه اقتصادی قلمرو را بالا می‌برد.',
    ],
  },
};

function deterministicHash(seed: number): number {
  let x = (seed ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

function resolveOriginSeedIndex(lawNumber: number): number {
  return Math.floor((lawNumber - 1) / 30);
}

function resolveAffinityRaceCategory(
  category: DaoLawCategory,
  hashValue: number,
): DaoAffinityRaceCategory {
  const pool = CATEGORY_RACE_AFFINITY_WEIGHTS[category];
  return pool[(hashValue >>> 3) % pool.length];
}

function buildAllDaoLaws(): DaoLaw[] {
  const laws: DaoLaw[] = [];
  const usedNames = new Set<string>();

  // 1. 10 Supreme Laws (numbers 1..10)
  for (let i = 0; i < SUPREME_LAW_SPECS.length; i++) {
    const spec = SUPREME_LAW_SPECS[i];
    const number = i + 1;
    usedNames.add(spec.name);
    laws.push({
      id: `dao_${number}`,
      number,
      tier: 'supreme',
      originSeedIndex: resolveOriginSeedIndex(number),
      ...spec,
    });
  }

  // 2. 100 Major Laws (numbers 11..110), 20 per category interleaved
  for (let majorIdx = 0; majorIdx < 100; majorIdx++) {
    const category = CATEGORIES[majorIdx % CATEGORIES.length];
    const titleIndex = Math.floor(majorIdx / CATEGORIES.length);
    const title = MAJOR_LAW_TITLES_BY_CATEGORY[category][titleIndex];
    const name = `قانون بزرگ ${title}`;
    const number = 11 + majorIdx;
    const h = deterministicHash(number * 7919);
    const buffPool = CATEGORY_DEFAULT_BUFFS[category];
    const buffType = buffPool[h % buffPool.length];
    const wisdomCostPerLevel = 280 + (h % 9) * 40; // 280 .. 600
    const buffValue = Number((3 + (h % 7) * 0.5).toFixed(1)); // 3.0 .. 6.0

    usedNames.add(name);
    laws.push({
      id: `dao_${number}`,
      number,
      name,
      tier: 'major',
      category,
      originSeedIndex: resolveOriginSeedIndex(number),
      affinityRaceCategory: resolveAffinityRaceCategory(category, h),
      wisdomCostPerLevel,
      buffType,
      buffValue,
      description: `${MAJOR_DESCRIPTIONS_BY_CATEGORY[category]} تمرکز ویژه این قانون بر «${title}» است.`,
    });
  }

  // 3. 2,890 Minor Laws (numbers 111..3000), 578 per category interleaved
  // Total combo space per category = 10 forms * 10 cores * 8 modifiers = 800.
  // Stride 317 is coprime to 800 (gcd(317, 800) = 1), guaranteeing 578 unique combinations per category.
  const TOTAL_COMBOS_PER_CAT = 800;
  const COPRIME_STRIDE = 317;
  const MINOR_COUNT = TOTAL_DAO_LAWS - 110; // 2890

  for (let minorIdx = 0; minorIdx < MINOR_COUNT; minorIdx++) {
    const catIdx = minorIdx % CATEGORIES.length;
    const category = CATEGORIES[catIdx];
    const k = Math.floor(minorIdx / CATEGORIES.length); // 0..577
    const comboIdx = (k * COPRIME_STRIDE + catIdx * 97) % TOTAL_COMBOS_PER_CAT;

    const formIdx = comboIdx % 10;
    const coreIdx = Math.floor(comboIdx / 10) % 10;
    const modIdx = Math.floor(comboIdx / 100);

    const bank = MINOR_WORD_BANKS[category];
    const form = bank.forms[formIdx];
    const core = bank.cores[coreIdx];
    const modifier = bank.modifiers[modIdx];

    const name = `قانون فرعی ${form} ${core} ${modifier}`;
    if (usedNames.has(name)) {
      throw new Error(`Duplicate DaoLaw name generated: ${name}`);
    }
    usedNames.add(name);

    const number = 111 + minorIdx;
    const h = deterministicHash(number * 104729 + comboIdx);
    const buffPool = CATEGORY_DEFAULT_BUFFS[category];
    const buffType = buffPool[h % buffPool.length];
    const wisdomCostPerLevel = 15 + (h % 15) * 5; // 15 .. 85
    const buffValue = Number((0.5 + (h % 4) * 0.5).toFixed(1)); // 0.5 .. 2.0

    const template =
      bank.descriptionTemplates[h % bank.descriptionTemplates.length];
    const description = template
      .replace('{form}', form)
      .replace('{core}', core)
      .replace('{modifier}', modifier);

    laws.push({
      id: `dao_${number}`,
      number,
      name,
      tier: 'minor',
      category,
      originSeedIndex: resolveOriginSeedIndex(number),
      affinityRaceCategory: resolveAffinityRaceCategory(category, h),
      wisdomCostPerLevel,
      buffType,
      buffValue,
      description,
    });
  }

  return laws;
}

export const ALL_DAO_LAWS: DaoLaw[] = buildAllDaoLaws();

export const DAO_LAW_MAP: ReadonlyMap<string, DaoLaw> = new Map(
  ALL_DAO_LAWS.map((law) => [law.id, law])
);

export function getDaoLawById(id: string): DaoLaw | undefined {
  return DAO_LAW_MAP.get(id);
}

export function getDaoLawByNumber(lawNumber: number): DaoLaw | undefined {
  if (!Number.isInteger(lawNumber) || lawNumber < 1 || lawNumber > TOTAL_DAO_LAWS) {
    return undefined;
  }
  return ALL_DAO_LAWS[lawNumber - 1];
}

function normalizeRaceCategoryText(value: string): string {
  return value
    .trim()
    .replace(/\u200c/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function resolveNormalizedRaceCategory(input: string): string {
  const normalized = normalizeRaceCategoryText(input);
  if (!normalized) return '';
  const matchedRace = ALL_RACES.find(
    (race) =>
      normalizeRaceCategoryText(race.id) === normalized ||
      normalizeRaceCategoryText(race.name) === normalized,
  );
  return matchedRace
    ? normalizeRaceCategoryText(matchedRace.category)
    : normalized;
}

function normalizeQueryDigits(query: string): string {
  const ascii = query
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .trim()
    .toLowerCase();
  return /^#\d+$/.test(ascii) ? ascii.slice(1) : ascii;
}

export function getLawsByPlanetSeed(seedIndex: number): DaoLaw[] {
  if (!Number.isInteger(seedIndex) || seedIndex < 0 || seedIndex > 99) {
    return [];
  }
  const start = seedIndex * 30;
  return ALL_DAO_LAWS.slice(start, start + 30);
}

export function getLawsByRaceAffinity(
  raceCategory: string,
  alliedRaceCategories: readonly string[] = [],
): DaoLaw[] {
  const targetCategories = new Set<string>();
  const primary = resolveNormalizedRaceCategory(raceCategory);
  if (primary) {
    targetCategories.add(primary);
  }
  for (const allied of alliedRaceCategories) {
    const resolved = resolveNormalizedRaceCategory(allied);
    if (resolved) {
      targetCategories.add(resolved);
    }
  }
  if (targetCategories.size === 0) {
    return [];
  }
  return ALL_DAO_LAWS.filter((law) =>
    targetCategories.has(normalizeRaceCategoryText(law.affinityRaceCategory)),
  );
}

export function filterDaoLaws(
  options: Omit<DaoLawQueryOptions, 'page' | 'pageSize'> = {}
): DaoLaw[] {
  const {
    query = '',
    tier = 'all',
    category = 'all',
    buffType = 'all',
    originSeedIndex = 'all',
    affinityRaceCategory = 'all',
    alliedRaceCategories = [],
  } = options;

  const normalizedQuery = normalizeQueryDigits(query);

  const raceFilterSet = new Set<string>();
  if (affinityRaceCategory !== 'all') {
    const resolved = resolveNormalizedRaceCategory(affinityRaceCategory);
    if (resolved) raceFilterSet.add(resolved);
  }
  for (const allied of alliedRaceCategories) {
    const resolved = resolveNormalizedRaceCategory(allied);
    if (resolved) raceFilterSet.add(resolved);
  }

  return ALL_DAO_LAWS.filter((law) => {
    if (tier !== 'all' && law.tier !== tier) return false;
    if (category !== 'all' && law.category !== category) return false;
    if (buffType !== 'all' && law.buffType !== buffType) return false;
    if (
      originSeedIndex !== 'all' &&
      law.originSeedIndex !== originSeedIndex
    ) {
      return false;
    }
    if (
      raceFilterSet.size > 0 &&
      !raceFilterSet.has(normalizeRaceCategoryText(law.affinityRaceCategory))
    ) {
      return false;
    }

    if (normalizedQuery.length > 0) {
      const matchesName = law.name.toLowerCase().includes(normalizedQuery);
      const matchesDesc = law.description.toLowerCase().includes(normalizedQuery);
      const matchesId = law.id.toLowerCase().includes(normalizedQuery);
      const matchesNumber = String(law.number) === normalizedQuery;
      const matchesAffinity = law.affinityRaceCategory
        .toLowerCase()
        .includes(normalizedQuery);
      return (
        matchesName ||
        matchesDesc ||
        matchesId ||
        matchesNumber ||
        matchesAffinity
      );
    }

    return true;
  });
}

export function paginateDaoLaws(
  laws: readonly DaoLaw[],
  page = 1,
  pageSize = 20
): PaginatedDaoLawsResult {
  const safePageSize = Math.max(1, Math.floor(pageSize));
  const total = laws.length;
  const totalPages = Math.max(1, Math.ceil(total / safePageSize));
  const safePage = Math.min(Math.max(1, Math.floor(page)), totalPages);
  const startIndex = (safePage - 1) * safePageSize;

  return {
    items: laws.slice(startIndex, startIndex + safePageSize),
    total,
    page: safePage,
    pageSize: safePageSize,
    totalPages,
    hasNextPage: safePage < totalPages,
    hasPrevPage: safePage > 1,
  };
}

export function queryDaoLaws(
  options: DaoLawQueryOptions = {}
): PaginatedDaoLawsResult {
  const { page = 1, pageSize = 20, ...filterOptions } = options;
  const filtered = filterDaoLaws(filterOptions);
  return paginateDaoLaws(filtered, page, pageSize);
}

export function searchAndPaginateDaos(
  options?: DaoLawQueryOptions
): PaginatedDaoLawsResult;
export function searchAndPaginateDaos(
  query: string,
  page?: number,
  tier?: DaoLawTier | 'all',
  pageSize?: number
): PaginatedDaoLawsResult;
export function searchAndPaginateDaos(
  optionsOrQuery: DaoLawQueryOptions | string = {},
  page = 1,
  tier: DaoLawTier | 'all' = 'all',
  pageSize = 20
): PaginatedDaoLawsResult {
  if (typeof optionsOrQuery === 'string') {
    return queryDaoLaws({
      query: optionsOrQuery,
      page,
      tier,
      pageSize,
    });
  }
  return queryDaoLaws({
    pageSize: 20,
    ...optionsOrQuery,
  });
}

export function getDaoLawsByTier(tier: DaoLawTier): DaoLaw[] {
  return ALL_DAO_LAWS.filter((law) => law.tier === tier);
}

export function getDaoLawsByCategory(category: DaoLawCategory): DaoLaw[] {
  return ALL_DAO_LAWS.filter((law) => law.category === category);
}

export function getDaoLawStats(): {
  total: number;
  byTier: Record<DaoLawTier, number>;
  byCategory: Record<DaoLawCategory, number>;
} {
  const byTier: Record<DaoLawTier, number> = {
    supreme: 0,
    major: 0,
    minor: 0,
  };
  const byCategory: Record<DaoLawCategory, number> = {
    elemental: 0,
    space_time: 0,
    combat: 0,
    life_soul: 0,
    creation: 0,
  };

  for (const law of ALL_DAO_LAWS) {
    byTier[law.tier] += 1;
    byCategory[law.category] += 1;
  }

  return {
    total: ALL_DAO_LAWS.length,
    byTier,
    byCategory,
  };
}

export const DAO_ACTIVE_DOMAIN_THRESHOLD = 50;

const TIER_RANK: Record<DaoLawTier, number> = {
  supreme: 3,
  major: 2,
  minor: 1,
};

export interface ComprehendedDaoEntry {
  law: DaoLaw;
  comprehension: number;
  effectiveBonusPercent: number;
}

export interface BattleDaoDomainSummary {
  activeLawCount: number;
  combatAndElementalCount: number;
  combatAndElementalBonusPercent: number;
  combatDamageMultiplier: number;
  strongestLaw: ComprehendedDaoEntry | null;
  strongestInProgressLaw: ComprehendedDaoEntry | null;
}

function isBetterComprehendedLaw(
  candidate: ComprehendedDaoEntry,
  currentBest: ComprehendedDaoEntry | null,
): boolean {
  if (!currentBest) return true;
  if (
    Math.abs(candidate.effectiveBonusPercent - currentBest.effectiveBonusPercent) >
    1e-6
  ) {
    return candidate.effectiveBonusPercent > currentBest.effectiveBonusPercent;
  }
  const tierDiff = TIER_RANK[candidate.law.tier] - TIER_RANK[currentBest.law.tier];
  if (tierDiff !== 0) return tierDiff > 0;
  if (candidate.comprehension !== currentBest.comprehension) {
    return candidate.comprehension > currentBest.comprehension;
  }
  return candidate.law.number < currentBest.law.number;
}

export function getBattleDaoDomainSummary(
  comprehendedDaos?: Record<string, number>,
): BattleDaoDomainSummary {
  if (!comprehendedDaos) {
    return {
      activeLawCount: 0,
      combatAndElementalCount: 0,
      combatAndElementalBonusPercent: 0,
      combatDamageMultiplier: 1,
      strongestLaw: null,
      strongestInProgressLaw: null,
    };
  }

  let activeLawCount = 0;
  let combatAndElementalCount = 0;
  let combatAndElementalBonusPercent = 0;
  let strongestLaw: ComprehendedDaoEntry | null = null;
  let strongestInProgressLaw: ComprehendedDaoEntry | null = null;

  for (const [lawId, rawPct] of Object.entries(comprehendedDaos)) {
    if (typeof rawPct !== 'number' || !Number.isFinite(rawPct) || rawPct <= 0) {
      continue;
    }
    const law = DAO_LAW_MAP.get(lawId);
    if (!law) continue;

    const comprehension = Math.min(100, Math.max(0, rawPct));
    const effectiveBonusPercent = Number(
      ((law.buffValue * comprehension) / 100).toFixed(2),
    );
    const entry: ComprehendedDaoEntry = {
      law,
      comprehension,
      effectiveBonusPercent,
    };

    if (comprehension >= DAO_ACTIVE_DOMAIN_THRESHOLD) {
      activeLawCount += 1;
      if (law.category === 'combat' || law.category === 'elemental') {
        combatAndElementalCount += 1;
        combatAndElementalBonusPercent += effectiveBonusPercent;
      }
      if (isBetterComprehendedLaw(entry, strongestLaw)) {
        strongestLaw = entry;
      }
    } else if (isBetterComprehendedLaw(entry, strongestInProgressLaw)) {
      strongestInProgressLaw = entry;
    }
  }

  const roundedCombatBonus = Number(combatAndElementalBonusPercent.toFixed(2));
  const combatDamageMultiplier = Number(
    (1 + roundedCombatBonus / 100).toFixed(4),
  );

  return {
    activeLawCount,
    combatAndElementalCount,
    combatAndElementalBonusPercent: roundedCombatBonus,
    combatDamageMultiplier,
    strongestLaw,
    strongestInProgressLaw,
  };
}

export type HeroDaoClassKey = 'warrior' | 'mage' | 'researcher' | 'guardian';

export interface HeroDaoAlignmentBonus {
  law: DaoLaw;
  comprehension: number;
  heroClassKey: HeroDaoClassKey;
  heroClassLabelFa: string;
  affinityMultiplier: number;
  affinityLevel: 'high' | 'medium' | 'base';
  affinityLabelFa: string;
  alignedBonusPercent: number;
  addedPower: number;
  totalEffectivePower: number;
  hasRaceMultiplier2x?: boolean;
  raceCategory?: DaoAffinityRaceCategory | null;
  empoweringLawsCount?: number;
}

const HERO_CLASS_LABELS_FA: Record<HeroDaoClassKey, string> = {
  warrior: 'جنگجو',
  mage: 'جادوگر',
  researcher: 'محقق',
  guardian: 'محافظ',
};

const DAO_KEYWORD_RACE_RULES: readonly {
  category: DaoAffinityRaceCategory;
  keywords: readonly string[];
}[] = [
  {
    category: 'علمی-تخیلی',
    keywords: [
      'پلاسما',
      'اندروید',
      'آندروئید',
      'سایبر',
      'سایبورگ',
      'ای ای',
      'آی‌ای',
      'نانو',
      'کوانتوم',
      'تکینگی',
      'بخار',
      'کوکی',
      'مخترع',
      'مهندس',
      'ترابشر',
      'مکانیک',
      'ربات',
      'زیرزمینی',
      'فولاد',
      'مداری',
      'فاز',
      'دایسون',
    ],
  },
  {
    category: 'کیهانی',
    keywords: [
      'ستاره',
      'اختری',
      'کهکشان',
      'سحابی',
      'خورشید',
      'افق',
      'خلاء',
      'خلا',
      'اشراق',
      'مدار',
      'گرگومیش',
      'کسوف',
      'اثیر',
      'تقدیر',
      'لویاتان',
      'منشور',
    ],
  },
  {
    category: 'اساطیری',
    keywords: [
      'سیکلوپ',
      'سانتور',
      'قنطورس',
      'سنتور',
      'المپ',
      'تایتان',
      'آسیر',
      'رونی',
      'نیل',
      'مدجای',
      'شغال',
      'کاهن',
      'فرشته',
      'ققنوس',
      'تریتون',
      'اوریکالکوم',
      'راهب',
      'پرانا',
      'خدا',
      'ایزد',
      'والکیری',
      'سیرن',
      'سایرن',
      'اژدها',
      'آنوبیس',
      'پهلوان',
      'موبد',
      'اساطیر',
      'سرافیم',
    ],
  },
  {
    category: 'جهش‌یافته',
    keywords: [
      'جهش',
      'گرگ',
      'شببال',
      'ژرفا',
      'دریا',
      'سوسمار',
      'قارچ',
      'گدازه',
      'دیو',
      'خون',
      'حشره',
      'رادیو',
      'دوزیست',
      'زنگار',
      'برهوت',
      'تاریک',
      'سایه',
      'کیمرا',
    ],
  },
  {
    category: 'فانتزی',
    keywords: [
      'الف',
      'کوتوله',
      'دورف',
      'پری',
      'جادو',
      'آرکین',
      'کیمیا',
      'گولم',
      'گالم',
      'شوالیه',
      'غول',
      'انسان',
      'اورک',
      'گابلین',
      'ترول',
      'هابیت',
      'مرجان',
      'رویا',
      'طلسم',
    ],
  },
];

const LEGACY_SEED_CATEGORY_MAP: Record<string, string> = {
  magic: 'فانتزی',
  science: 'علمی-تخیلی',
  mystic: 'انتزاعی و فلسفی',
  mythic: 'اساطیری',
  steampunk: 'سایبرنتیک و صنعتی',
  cyberpunk: 'سایبرنتیک و صنعتی',
  norse: 'اساطیری',
  egyptian: 'باستانی و تاریخی',
  cthulhu: 'ترسناک و گوتیک',
  atlantis: 'طبیعت و کیهانی',
  apocalyptic: 'آخرالزمانی و تاریک',
  dreams: 'عاشقانه و رویایی',
  celestial: 'طبیعت و کیهانی',
  shadow: 'آخرالزمانی و تاریک',
};

const LEGACY_SEED_ORDER = [
  'magic',
  'science',
  'mystic',
  'mythic',
  'steampunk',
  'cyberpunk',
  'norse',
  'egyptian',
  'cthulhu',
  'atlantis',
  'apocalyptic',
  'dreams',
  'celestial',
  'shadow',
] as const;

function normalizeDaoMatchText(value: string): string {
  return value
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .trim()
    .replace(/\u200c/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function mapSeedCategoryToRaceCategory(seedCategory?: string): DaoAffinityRaceCategory | null {
  switch (seedCategory) {
    case 'علمی-تخیلی':
    case 'سایبرنتیک و صنعتی':
      return 'علمی-تخیلی';
    case 'فانتزی':
    case 'عاشقانه و رویایی':
    case 'باستانی و تاریخی':
      return 'فانتزی';
    case 'اساطیری':
    case 'انتزاعی و فلسفی':
      return 'اساطیری';
    case 'طبیعت و کیهانی':
      return 'کیهانی';
    case 'آخرالزمانی و تاریک':
    case 'ترسناک و گوتیک':
      return 'جهش‌یافته';
    default:
      return null;
  }
}

export function resolveOriginSeedIndexFromSeedId(seedId?: string): number {
  if (!seedId) return 0;
  const trimmed = seedId.trim();
  const numericMatch = /^seed_(\d+)$/.exec(trimmed);
  if (numericMatch) {
    const num = parseInt(numericMatch[1], 10);
    if (Number.isFinite(num)) {
      return Math.min(99, Math.max(0, num - 1));
    }
  }
  const seedCategory = LEGACY_SEED_CATEGORY_MAP[trimmed];
  if (seedCategory) {
    const matchingIndices: number[] = [];
    for (let i = 0; i < ALL_SEEDS.length; i += 1) {
      if (ALL_SEEDS[i].category === seedCategory) {
        matchingIndices.push(i);
      }
    }
    if (matchingIndices.length > 0) {
      const legacyIdx = Math.max(
        0,
        LEGACY_SEED_ORDER.indexOf(trimmed as (typeof LEGACY_SEED_ORDER)[number]),
      );
      return matchingIndices[legacyIdx % matchingIndices.length];
    }
  }
  return 0;
}

export function resolveRaceCategoryForDao(
  raceInput?: string,
  seedId?: string,
): DaoAffinityRaceCategory | null {
  const normalized = raceInput ? normalizeDaoMatchText(raceInput) : '';
  if (normalized) {
    for (const cat of RACE_CATEGORIES) {
      if (normalizeDaoMatchText(cat) === normalized) {
        return cat;
      }
    }

    const exactRace = ALL_RACES.find(
      (race) =>
        normalizeDaoMatchText(race.id) === normalized ||
        normalizeDaoMatchText(race.name) === normalized,
    );
    if (exactRace) return exactRace.category;

    const partialRace = ALL_RACES.find((race) => {
      const raceNorm = normalizeDaoMatchText(race.name);
      return raceNorm.includes(normalized) || normalized.includes(raceNorm);
    });
    if (partialRace) return partialRace.category;

    for (const rule of DAO_KEYWORD_RACE_RULES) {
      if (rule.keywords.some((kw) => normalized.includes(normalizeDaoMatchText(kw)))) {
        return rule.category;
      }
    }
  }

  if (seedId) {
    const trimmedSeed = seedId.trim();
    const numericMatch = /^seed_(\d+)$/.exec(trimmedSeed);
    if (numericMatch) {
      const seedIdx = Math.min(99, Math.max(0, parseInt(numericMatch[1], 10) - 1));
      const mapped = mapSeedCategoryToRaceCategory(ALL_SEEDS[seedIdx]?.category);
      if (mapped) return mapped;
    }
    const legacyCat = LEGACY_SEED_CATEGORY_MAP[trimmedSeed];
    const mappedLegacy = mapSeedCategoryToRaceCategory(legacyCat);
    if (mappedLegacy) return mappedLegacy;
  }

  return null;
}

function resolveClassAffinity(
  heroClassKey: HeroDaoClassKey,
  law: DaoLaw,
): { multiplier: number; level: 'high' | 'medium' | 'base'; labelFa: string } {
  switch (heroClassKey) {
    case 'warrior':
      if (law.category === 'combat' || law.buffType === 'power') {
        return { multiplier: 1.5, level: 'high', labelFa: 'هم‌سویی کامل رزمی (۱٫۵×)' };
      }
      if (law.category === 'elemental') {
        return { multiplier: 1.2, level: 'medium', labelFa: 'هم‌سویی پشتیبان (۱٫۲×)' };
      }
      return { multiplier: 1.0, level: 'base', labelFa: 'طنین پایه تمدن (۱٫۰×)' };
    case 'mage':
      if (
        law.category === 'elemental' ||
        law.category === 'space_time' ||
        law.buffType === 'energy'
      ) {
        return { multiplier: 1.5, level: 'high', labelFa: 'هم‌سویی کامل جادویی (۱٫۵×)' };
      }
      if (law.category === 'life_soul') {
        return { multiplier: 1.2, level: 'medium', labelFa: 'هم‌سویی پشتیبان (۱٫۲×)' };
      }
      return { multiplier: 1.0, level: 'base', labelFa: 'طنین پایه تمدن (۱٫۰×)' };
    case 'researcher':
      if (
        law.category === 'space_time' ||
        law.category === 'creation' ||
        law.buffType === 'wisdom'
      ) {
        return { multiplier: 1.5, level: 'high', labelFa: 'هم‌سویی کامل پژوهشی (۱٫۵×)' };
      }
      if (law.category === 'elemental') {
        return { multiplier: 1.2, level: 'medium', labelFa: 'هم‌سویی پشتیبان (۱٫۲×)' };
      }
      return { multiplier: 1.0, level: 'base', labelFa: 'طنین پایه تمدن (۱٫۰×)' };
    case 'guardian':
      if (
        law.category === 'life_soul' ||
        law.category === 'creation' ||
        law.buffType === 'population'
      ) {
        return { multiplier: 1.5, level: 'high', labelFa: 'هم‌سویی کامل حفاظتی (۱٫۵×)' };
      }
      if (law.category === 'combat') {
        return { multiplier: 1.2, level: 'medium', labelFa: 'هم‌سویی پشتیبان (۱٫۲×)' };
      }
      return { multiplier: 1.0, level: 'base', labelFa: 'طنین پایه تمدن (۱٫۰×)' };
  }
}

export interface BattleDaoEvaluationHeroInput {
  id: string;
  race?: string;
  seedId?: string;
}

export interface BattleDaoEvaluationInput {
  comprehendedDaos?: Record<string, number>;
  planetSeedId: string;
  planetName?: string;
  planetRace?: string;
  heroes: readonly BattleDaoEvaluationHeroInput[];
  activeSoldierRaces?: readonly string[];
}

export interface BattleDaoEvaluationResult {
  activeLawsAt50Plus: ComprehendedDaoEntry[];
  strongestActiveLaw: ComprehendedDaoEntry | null;
  strongestLawSpecialtyLabel: string | null;
  activeDaoBannerText: string | null;
  heroMultipliers: Record<string, number>;
  soldierMultiplier: number;
  hasAny2xBoost: boolean;
  boostedRaceLabels: string[];
}

export function evaluateBattleDaoEffects(
  input: BattleDaoEvaluationInput,
): BattleDaoEvaluationResult {
  const {
    comprehendedDaos,
    planetSeedId,
    planetName,
    planetRace,
    heroes,
    activeSoldierRaces = [],
  } = input;

  const emptyHeroMultipliers: Record<string, number> = {};
  for (const h of heroes) {
    emptyHeroMultipliers[h.id] = 1;
  }

  if (!comprehendedDaos) {
    return {
      activeLawsAt50Plus: [],
      strongestActiveLaw: null,
      strongestLawSpecialtyLabel: null,
      activeDaoBannerText: null,
      heroMultipliers: emptyHeroMultipliers,
      soldierMultiplier: 1,
      hasAny2xBoost: false,
      boostedRaceLabels: [],
    };
  }

  const activeLawsAt50Plus: ComprehendedDaoEntry[] = [];
  for (const law of ALL_DAO_LAWS) {
    const rawPct = comprehendedDaos[law.id];
    if (typeof rawPct !== 'number' || !Number.isFinite(rawPct) || rawPct < DAO_ACTIVE_DOMAIN_THRESHOLD) {
      continue;
    }
    const comprehension = Math.min(100, Math.max(0, rawPct));
    const effectiveBonusPercent = Number(
      ((law.buffValue * comprehension) / 100).toFixed(2),
    );
    activeLawsAt50Plus.push({
      law,
      comprehension,
      effectiveBonusPercent,
    });
  }

  if (activeLawsAt50Plus.length === 0) {
    return {
      activeLawsAt50Plus: [],
      strongestActiveLaw: null,
      strongestLawSpecialtyLabel: null,
      activeDaoBannerText: null,
      heroMultipliers: emptyHeroMultipliers,
      soldierMultiplier: 1,
      hasAny2xBoost: false,
      boostedRaceLabels: [],
    };
  }

  const currentPlanetSeedIndex = resolveOriginSeedIndexFromSeedId(planetSeedId);
  const planetRaceCategory = resolveRaceCategoryForDao(planetRace, planetSeedId);

  const categoryToRaceNames = new Map<DaoAffinityRaceCategory, string[]>();
  const registerRaceLabel = (cat: DaoAffinityRaceCategory | null, label?: string) => {
    if (!cat) return;
    const clean = label?.trim();
    if (!clean) return;
    const list = categoryToRaceNames.get(cat) ?? [];
    if (!list.includes(clean)) {
      list.push(clean);
      categoryToRaceNames.set(cat, list);
    }
  };

  registerRaceLabel(planetRaceCategory, planetRace);
  for (const soldierRace of activeSoldierRaces) {
    registerRaceLabel(resolveRaceCategoryForDao(soldierRace, planetSeedId), soldierRace);
  }
  for (const hero of heroes) {
    registerRaceLabel(resolveRaceCategoryForDao(hero.race, hero.seedId), hero.race);
  }

  const soldierCategories = new Set<DaoAffinityRaceCategory>();
  if (planetRaceCategory) soldierCategories.add(planetRaceCategory);
  for (const soldierRace of activeSoldierRaces) {
    const cat = resolveRaceCategoryForDao(soldierRace, planetSeedId);
    if (cat) soldierCategories.add(cat);
  }

  const soldierMultiplier = activeLawsAt50Plus.some(
    ({ law }) =>
      law.originSeedIndex === currentPlanetSeedIndex ||
      soldierCategories.has(law.affinityRaceCategory),
  )
    ? 2
    : 1;

  const heroMultipliers: Record<string, number> = {};
  const boostedRaceSet = new Set<string>();

  if (soldierMultiplier === 2) {
    if (planetRace?.trim()) boostedRaceSet.add(planetRace.trim());
    for (const sr of activeSoldierRaces) {
      if (sr.trim()) boostedRaceSet.add(sr.trim());
    }
  }

  for (const hero of heroes) {
    const heroRaceCat = resolveRaceCategoryForDao(hero.race, hero.seedId);
    const heroMatchesPlanet =
      hero.seedId === planetSeedId ||
      Boolean(planetRaceCategory && heroRaceCat === planetRaceCategory);

    const isHeroBoosted = activeLawsAt50Plus.some(
      ({ law }) =>
        (heroRaceCat && law.affinityRaceCategory === heroRaceCat) ||
        (law.originSeedIndex === currentPlanetSeedIndex && heroMatchesPlanet),
    );

    heroMultipliers[hero.id] = isHeroBoosted ? 2 : 1;
    if (isHeroBoosted && hero.race?.trim()) {
      boostedRaceSet.add(hero.race.trim());
    }
  }

  const battlefieldHeroCategories = new Set<DaoAffinityRaceCategory>();
  for (const hero of heroes) {
    const cat = resolveRaceCategoryForDao(hero.race, hero.seedId);
    if (cat) battlefieldHeroCategories.add(cat);
  }

  let strongestAlignedLaw: ComprehendedDaoEntry | null = null;
  let strongestOverallLaw: ComprehendedDaoEntry | null = null;

  for (const entry of activeLawsAt50Plus) {
    if (isBetterComprehendedLaw(entry, strongestOverallLaw)) {
      strongestOverallLaw = entry;
    }
    const isAlignedWithBattlefield =
      entry.law.originSeedIndex === currentPlanetSeedIndex ||
      soldierCategories.has(entry.law.affinityRaceCategory) ||
      battlefieldHeroCategories.has(entry.law.affinityRaceCategory);

    if (isAlignedWithBattlefield && isBetterComprehendedLaw(entry, strongestAlignedLaw)) {
      strongestAlignedLaw = entry;
    }
  }

  const strongestActiveLaw = strongestAlignedLaw ?? strongestOverallLaw;
  let strongestLawSpecialtyLabel: string | null = null;
  let activeDaoBannerText: string | null = null;

  if (strongestActiveLaw) {
    const matchedNames = categoryToRaceNames.get(strongestActiveLaw.law.affinityRaceCategory);
    if (matchedNames && matchedNames.length > 0) {
      strongestLawSpecialtyLabel = `تخصص نژاد ${matchedNames[0]}`;
    } else if (strongestActiveLaw.law.originSeedIndex === currentPlanetSeedIndex) {
      strongestLawSpecialtyLabel = planetName?.trim()
        ? `تخصص سیاره ${planetName.trim()}`
        : `تخصص نژاد ${strongestActiveLaw.law.affinityRaceCategory}`;
    } else {
      strongestLawSpecialtyLabel = `تخصص نژاد ${strongestActiveLaw.law.affinityRaceCategory}`;
    }

    activeDaoBannerText = `${strongestActiveLaw.law.name} [${strongestLawSpecialtyLabel}]`;
  }

  const hasAny2xBoost =
    soldierMultiplier === 2 || Object.values(heroMultipliers).some((mult) => mult >= 2);

  return {
    activeLawsAt50Plus,
    strongestActiveLaw,
    strongestLawSpecialtyLabel,
    activeDaoBannerText,
    heroMultipliers,
    soldierMultiplier,
    hasAny2xBoost,
    boostedRaceLabels: Array.from(boostedRaceSet),
  };
}

export interface HeroEmpoweringDaoLawItem {
  law: DaoLaw;
  comprehension: number;
  effectiveBonusPercent: number;
  matchesRace: boolean;
  matchesClass: boolean;
  classAffinityLevel: 'high' | 'medium' | 'base';
  classAffinityMultiplier: number;
  classAffinityLabelFa: string;
  combinedBonusPercent: number;
  matchReasonLabelFa: string;
}

export interface HeroEmpoweringDaosSummary {
  heroRaceCategory: DaoAffinityRaceCategory | null;
  heroClassKey: HeroDaoClassKey;
  heroClassLabelFa: string;
  hasRaceMultiplier2x: boolean;
  empoweringLaws: HeroEmpoweringDaoLawItem[];
  totalClassBonusPercent: number;
  addedClassPower: number;
  effectiveBattlePower: number;
}

export function getHeroEmpoweringDaoLaws(options: {
  heroClassKey: HeroDaoClassKey;
  heroPower: number;
  heroRace?: string;
  heroSeedId?: string;
  comprehendedDaos?: Record<string, number>;
}): HeroEmpoweringDaosSummary {
  const { heroClassKey, heroPower, heroRace, heroSeedId, comprehendedDaos } = options;
  const heroRaceCategory = resolveRaceCategoryForDao(heroRace, heroSeedId);
  const heroClassLabelFa = HERO_CLASS_LABELS_FA[heroClassKey];
  const safePower = Math.max(0, Math.round(heroPower));

  if (!comprehendedDaos) {
    return {
      heroRaceCategory,
      heroClassKey,
      heroClassLabelFa,
      hasRaceMultiplier2x: false,
      empoweringLaws: [],
      totalClassBonusPercent: 0,
      addedClassPower: 0,
      effectiveBattlePower: safePower,
    };
  }

  const empoweringLaws: HeroEmpoweringDaoLawItem[] = [];

  for (const law of ALL_DAO_LAWS) {
    const rawPct = comprehendedDaos[law.id];
    if (typeof rawPct !== 'number' || !Number.isFinite(rawPct) || rawPct < DAO_ACTIVE_DOMAIN_THRESHOLD) {
      continue;
    }

    const comprehension = Math.min(100, Math.max(0, rawPct));
    const effectiveBonusPercent = Number(((law.buffValue * comprehension) / 100).toFixed(2));
    const matchesRace = Boolean(heroRaceCategory && law.affinityRaceCategory === heroRaceCategory);
    const classAffinity = resolveClassAffinity(heroClassKey, law);
    const matchesClass = classAffinity.level === 'high' || classAffinity.level === 'medium';

    if (!matchesRace && !matchesClass) {
      continue;
    }

    const combinedBonusPercent = Number(
      (effectiveBonusPercent * classAffinity.multiplier).toFixed(1),
    );

    const matchReasonLabelFa =
      matchesRace && matchesClass
        ? `هم‌سویی دوگانه نژاد و کلاس (۲× نبرد + ${classAffinity.multiplier}× کلاس)`
        : matchesRace
          ? `تخصص نژاد ${heroRace?.trim() || heroRaceCategory} (۲× قدرت در نبرد)`
          : classAffinity.labelFa;

    empoweringLaws.push({
      law,
      comprehension,
      effectiveBonusPercent,
      matchesRace,
      matchesClass,
      classAffinityLevel: classAffinity.level,
      classAffinityMultiplier: classAffinity.multiplier,
      classAffinityLabelFa: classAffinity.labelFa,
      combinedBonusPercent,
      matchReasonLabelFa,
    });
  }

  empoweringLaws.sort((a, b) => {
    const aDual = a.matchesRace && a.matchesClass ? 1 : 0;
    const bDual = b.matchesRace && b.matchesClass ? 1 : 0;
    if (aDual !== bDual) return bDual - aDual;
    if (a.matchesRace !== b.matchesRace) return a.matchesRace ? -1 : 1;
    if (a.classAffinityMultiplier !== b.classAffinityMultiplier) {
      return b.classAffinityMultiplier - a.classAffinityMultiplier;
    }
    if (Math.abs(a.combinedBonusPercent - b.combinedBonusPercent) > 1e-6) {
      return b.combinedBonusPercent - a.combinedBonusPercent;
    }
    const tierDiff = TIER_RANK[b.law.tier] - TIER_RANK[a.law.tier];
    if (tierDiff !== 0) return tierDiff;
    return a.law.number - b.law.number;
  });

  const hasRaceMultiplier2x = empoweringLaws.some((item) => item.matchesRace);
  const strongestClassLaw = empoweringLaws
    .filter((item) => item.matchesClass)
    .sort((a, b) => b.combinedBonusPercent - a.combinedBonusPercent)[0];
  const totalClassBonusPercent = strongestClassLaw ? strongestClassLaw.combinedBonusPercent : 0;
  const addedClassPower =
    safePower > 0 && totalClassBonusPercent > 0
      ? Math.max(1, Math.round((safePower * totalClassBonusPercent) / 100))
      : 0;
  const effectiveBattlePower = (safePower + addedClassPower) * (hasRaceMultiplier2x ? 2 : 1);

  return {
    heroRaceCategory,
    heroClassKey,
    heroClassLabelFa,
    hasRaceMultiplier2x,
    empoweringLaws,
    totalClassBonusPercent,
    addedClassPower,
    effectiveBattlePower,
  };
}

export function getHeroDaoAlignmentBonus(
  heroClassKey: HeroDaoClassKey,
  heroPower: number,
  comprehendedDaos?: Record<string, number>,
  heroRace?: string,
  heroSeedId?: string,
): HeroDaoAlignmentBonus | null {
  const empoweringSummary = getHeroEmpoweringDaoLaws({
    heroClassKey,
    heroPower,
    heroRace,
    heroSeedId,
    comprehendedDaos,
  });

  const primaryItem = empoweringSummary.empoweringLaws[0];
  if (!primaryItem) return null;

  const { law, comprehension } = primaryItem;
  const affinity = resolveClassAffinity(heroClassKey, law);
  const alignedBonusPercent = empoweringSummary.totalClassBonusPercent;
  const addedPower = empoweringSummary.addedClassPower;

  return {
    law,
    comprehension,
    heroClassKey,
    heroClassLabelFa: HERO_CLASS_LABELS_FA[heroClassKey],
    affinityMultiplier: affinity.multiplier,
    affinityLevel: affinity.level,
    affinityLabelFa: primaryItem.matchReasonLabelFa,
    alignedBonusPercent,
    addedPower,
    totalEffectivePower: empoweringSummary.effectiveBattlePower,
    hasRaceMultiplier2x: empoweringSummary.hasRaceMultiplier2x,
    raceCategory: empoweringSummary.heroRaceCategory,
    empoweringLawsCount: empoweringSummary.empoweringLaws.length,
  };
}
