import { ALL_SEEDS, SEED_CATEGORIES, type SeedDataItem } from '../data/seedData';
import type { ConcreteSeedId, LegacySeedId, SeedId, SeedSkin } from '../types/game';

export { ALL_SEEDS, SEED_CATEGORIES };
export type { SeedDataItem };

export const LEGACY_SEED_IDS: readonly LegacySeedId[] = [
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

export const CONCRETE_SEED_IDS: readonly ConcreteSeedId[] = ALL_SEEDS.map((seed) => seed.id);

function convertSeedDataToSkin(item: SeedDataItem): SeedSkin {
  return {
    id: item.id,
    title: item.name,
    subtitle: `دسته: ${item.category}`,
    category: item.category,
    icon: item.icon,
    description: `جهانی شکل‌گرفته بر پایه قانون «${item.name}» از شاخه ${item.category}؛ جایی که ${item.populationName} با تکیه بر ${item.energyName}، ${item.powerName} و ${item.wisdomName} تمدن خود را می‌سازند.`,
    primaryColor: item.colors.primary,
    accentColor: item.colors.secondary,
    isRandom: false,
    variables: {
      energy: { key: 'energy', name: item.energyName, color: item.colors.primary },
      population: { key: 'population', name: item.populationName, color: item.colors.secondary },
      power: { key: 'power', name: item.powerName, color: '#F59E0B' },
      wisdom: { key: 'wisdom', name: item.wisdomName, color: '#38BDF8' },
    },
  };
}

const LEGACY_SEED_SKINS: Record<LegacySeedId, SeedSkin> = {
  magic: {
    id: 'magic',
    title: 'بذر جادو',
    subtitle: 'نظم آرکین و کیمیاگری',
    category: 'فانتزی',
    icon: '🔮',
    description: 'جهانی بافته شده از جریان‌های مانا، برج‌های جادوگری و طومارهای باستانی.',
    primaryColor: '#8B5CF6',
    accentColor: '#EC4899',
    isRandom: false,
    variables: {
      energy: { key: 'energy', name: 'مانا', color: '#A855F7' },
      population: { key: 'population', name: 'جادوزادگان', color: '#EC4899' },
      power: { key: 'power', name: 'قدرت طلسم', color: '#EF4444' },
      wisdom: { key: 'wisdom', name: 'حکمت آرکین', color: '#3B82F6' },
    },
  },
  science: {
    id: 'science',
    title: 'بذر علمی',
    subtitle: 'عقلانیت کوانتومی و کیهان‌نوردی',
    category: 'علمی-تخیلی',
    icon: '🚀',
    description: 'سیاره‌ای بناشده بر رآکتورهای همجوشی، آزمایشگاه‌های مداری و داده‌پردازی محض.',
    primaryColor: '#06B6D4',
    accentColor: '#3B82F6',
    isRandom: false,
    variables: {
      energy: { key: 'energy', name: 'انرژی کوانتومی', color: '#06B6D4' },
      population: { key: 'population', name: 'شهروندان', color: '#10B981' },
      power: { key: 'power', name: 'قدرت فناوری', color: '#F59E0B' },
      wisdom: { key: 'wisdom', name: 'دانش تجربی', color: '#3B82F6' },
    },
  },
  mystic: {
    id: 'mystic',
    title: 'بذر عرفانی',
    subtitle: 'اشراق درونی و هارمونی کیهانی',
    category: 'انتزاعی و فلسفی',
    icon: '🧘',
    description: 'سرزمینی آرام با معابد معلق، چاکراهای سیاره‌ای و سالکان حقیقت.',
    primaryColor: '#14B8A6',
    accentColor: '#A78BFA',
    isRandom: false,
    variables: {
      energy: { key: 'energy', name: 'پرانا', color: '#2DD4BF' },
      population: { key: 'population', name: 'سالکان', color: '#34D399' },
      power: { key: 'power', name: 'اراده روح', color: '#F472B6' },
      wisdom: { key: 'wisdom', name: 'اشراق', color: '#818CF8' },
    },
  },
  mythic: {
    id: 'mythic',
    title: 'بذر اسطوره‌ای',
    subtitle: 'حماسه‌های کهن و پهلوانان',
    category: 'اساطیری',
    icon: '🐉',
    description: 'دنیایی سرشار از اژدهایان، دژهای سر به فلک کشیده و افسانه‌های جاودان.',
    primaryColor: '#D97706',
    accentColor: '#DC2626',
    isRandom: false,
    variables: {
      energy: { key: 'energy', name: 'شعله جاویدان', color: '#F59E0B' },
      population: { key: 'population', name: 'قبایل', color: '#84CC16' },
      power: { key: 'power', name: 'هیبت نبرد', color: '#DC2626' },
      wisdom: { key: 'wisdom', name: 'روایت کهن', color: '#6366F1' },
    },
  },
  steampunk: {
    id: 'steampunk',
    title: 'بذر استیمپانک',
    subtitle: 'عصر بخار، برنج و چرخ‌دنده',
    category: 'سایبرنتیک و صنعتی',
    icon: '⚙️',
    description: 'تمدنی پرهیاهو از کشتی‌های هوایی، دیگ‌های فشار بالا و ساعت‌سازان نابغه.',
    primaryColor: '#B45309',
    accentColor: '#0D9488',
    isRandom: false,
    variables: {
      energy: { key: 'energy', name: 'فشار بخار', color: '#F97316' },
      population: { key: 'population', name: 'صنعتگران', color: '#CA8A04' },
      power: { key: 'power', name: 'نیروی مکانیکی', color: '#B91C1C' },
      wisdom: { key: 'wisdom', name: 'مهندسی دقیق', color: '#0D9488' },
    },
  },
  cyberpunk: {
    id: 'cyberpunk',
    title: 'بذر سایبرپانک',
    subtitle: 'نئون، کروم و شبکه عصبی',
    category: 'سایبرنتیک و صنعتی',
    icon: '🌃',
    description: 'ابرشهرهای بارانی با آسمان‌خراش‌های هولوگرافیک و هکرهای سایبری.',
    primaryColor: '#E11D48',
    accentColor: '#22D3EE',
    isRandom: false,
    variables: {
      energy: { key: 'energy', name: 'ولت شبکه', color: '#22D3EE' },
      population: { key: 'population', name: 'سایبورگ‌ها', color: '#F43F5E' },
      power: { key: 'power', name: 'قدرت کروم', color: '#FACC15' },
      wisdom: { key: 'wisdom', name: 'داده عصبی', color: '#A855F7' },
    },
  },
  norse: {
    id: 'norse',
    title: 'بذر نورس',
    subtitle: 'رون‌های یخ‌زده و تالار والهالا',
    category: 'اساطیری',
    icon: '🌩️',
    description: 'اقلیم طوفان‌های برفی، درخت جهان ایگدراسیل و جنگجویان بی‌باک شمال.',
    primaryColor: '#38BDF8',
    accentColor: '#94A3B8',
    isRandom: false,
    variables: {
      energy: { key: 'energy', name: 'نیروی آذرخش', color: '#38BDF8' },
      population: { key: 'population', name: 'وایکینگ‌ها', color: '#CBD5E1' },
      power: { key: 'power', name: 'خشم نبرد', color: '#EF4444' },
      wisdom: { key: 'wisdom', name: 'جادوی رون', color: '#60A5FA' },
    },
  },
  egyptian: {
    id: 'egyptian',
    title: 'بذر مصر باستان',
    subtitle: 'اهرام خورشیدی و اسرار ابدیت',
    category: 'باستانی و تاریخی',
    icon: '🌅',
    description: 'شن‌های زرین، ابلیسک‌های خورشیدی و کاهنان نگهبان ترازوی حقیقت.',
    primaryColor: '#EAB308',
    accentColor: '#0284C7',
    isRandom: false,
    variables: {
      energy: { key: 'energy', name: 'نور رع', color: '#FACC15' },
      population: { key: 'population', name: 'رعایای نیل', color: '#D97706' },
      power: { key: 'power', name: 'اقتدار فرعون', color: '#EA580C' },
      wisdom: { key: 'wisdom', name: 'لوح تحوت', color: '#0284C7' },
    },
  },
  cthulhu: {
    id: 'cthulhu',
    title: 'بذر کثولفو',
    subtitle: 'وحشت کیهانی و اعماق ناشناخته',
    category: 'ترسناک و گوتیک',
    icon: '🐙',
    description: 'قاره‌های غرق‌شده، ستارگان کژتراز و زمزمه‌های خواب‌زده خدایان کهن.',
    primaryColor: '#059669',
    accentColor: '#7C3AED',
    isRandom: false,
    variables: {
      energy: { key: 'energy', name: 'اِتِر تاریک', color: '#10B981' },
      population: { key: 'population', name: 'پیروان آیین', color: '#6D28D9' },
      power: { key: 'power', name: 'وحشت ژرفا', color: '#BE123C' },
      wisdom: { key: 'wisdom', name: 'دانش ممنوعه', color: '#14B8A6' },
    },
  },
  atlantis: {
    id: 'atlantis',
    title: 'بذر آتلانتیس',
    subtitle: 'بلورهای اقیانوسی و تمدن گمشده',
    category: 'طبیعت و کیهانی',
    icon: '🔱',
    description: 'شهرهای مرجانی زیرآبی با نیروگاه‌های اوریکالکوم و نگهبانان دریاها.',
    primaryColor: '#0EA5E9',
    accentColor: '#2DD4BF',
    isRandom: false,
    variables: {
      energy: { key: 'energy', name: 'تپش بلور', color: '#38BDF8' },
      population: { key: 'population', name: 'دریامردان', color: '#2DD4BF' },
      power: { key: 'power', name: 'قدرت سه‌شاخه', color: '#2563EB' },
      wisdom: { key: 'wisdom', name: 'بایگانی ژرفا', color: '#67E8F9' },
    },
  },
  apocalyptic: {
    id: 'apocalyptic',
    title: 'بذر آخرالزمانی',
    subtitle: 'خاکستر، بقا و فولاد زنگ‌زده',
    category: 'آخرالزمانی و تاریک',
    icon: '☢️',
    description: 'ویرانه‌های رادیواکتیو، کاروان‌های زرهی و اراده تسلیم‌ناپذیر بازماندگان.',
    primaryColor: '#EA580C',
    accentColor: '#84CC16',
    isRandom: false,
    variables: {
      energy: { key: 'energy', name: 'سوخت هسته‌ای', color: '#84CC16' },
      population: { key: 'population', name: 'بازماندگان', color: '#FB923C' },
      power: { key: 'power', name: 'سلطه آهنین', color: '#DC2626' },
      wisdom: { key: 'wisdom', name: 'غریزه بقا', color: '#FBBF24' },
    },
  },
  dreams: {
    id: 'dreams',
    title: 'بذر رویاها',
    subtitle: 'ابرهای خیال و معماری سیال',
    category: 'عاشقانه و رویایی',
    icon: '☁️',
    description: 'جهانی میان بیداری و خواب که با آرزوها، خاطرات و سراب‌ها شکل می‌گیرد.',
    primaryColor: '#C084FC',
    accentColor: '#F472B6',
    isRandom: false,
    variables: {
      energy: { key: 'energy', name: 'اثیر خیال', color: '#E879F9' },
      population: { key: 'population', name: 'رویاپردازان', color: '#F472B6' },
      power: { key: 'power', name: 'شکل‌دهی رویا', color: '#FB7185' },
      wisdom: { key: 'wisdom', name: 'خاطره کیهانی', color: '#A78BFA' },
    },
  },
  celestial: {
    id: 'celestial',
    title: 'بذر آسمانی',
    subtitle: 'نور ستارگان و شکوه افلاک',
    category: 'طبیعت و کیهانی',
    icon: '✨',
    description: 'تختگاه‌های نورانی در مدار کهکشان، سرود فرشتگان و نظم ازلی ستارگان.',
    primaryColor: '#FDE047',
    accentColor: '#93C5FD',
    isRandom: false,
    variables: {
      energy: { key: 'energy', name: 'نور اختری', color: '#FDE047' },
      population: { key: 'population', name: 'ستاره‌زادگان', color: '#E0F2FE' },
      power: { key: 'power', name: 'داوری نور', color: '#F59E0B' },
      wisdom: { key: 'wisdom', name: 'تقدیر افلاک', color: '#93C5FD' },
    },
  },
  shadow: {
    id: 'shadow',
    title: 'بذر سایه',
    subtitle: 'سکوت ابسیدین و تیغ‌های پنهان',
    category: 'آخرالزمانی و تاریک',
    icon: '🌑',
    description: 'سرزمین گرگ‌ومیش ابدی، محافل پنهان و تسلط کامل بر تاریکی.',
    primaryColor: '#475569',
    accentColor: '#9333EA',
    isRandom: false,
    variables: {
      energy: { key: 'energy', name: 'جوهر ظلمت', color: '#7E22CE' },
      population: { key: 'population', name: 'سایه‌نشینان', color: '#64748B' },
      power: { key: 'power', name: 'تیغ پنهان', color: '#BE185D' },
      wisdom: { key: 'wisdom', name: 'اسرار شب', color: '#4F46E5' },
    },
  },
};

const RANDOM_SEED_SKIN: SeedSkin = {
  id: 'random',
  title: 'بذر سرنوشت (تصادفی)',
  subtitle: 'شگفتی آفرینش از میان ۱۰۰ بذر کیهانی',
  category: 'تصادفی',
  icon: '🎲',
  description: 'قانون آغازین سیاره هنگام تکوین به دست بخت کیهانی از میان ۱۰۰ بذر قانون برگزیده می‌شود.',
  primaryColor: '#EC4899',
  accentColor: '#14B8A6',
  isRandom: true,
  variables: {
    energy: { key: 'energy', name: 'جرقه تکوین', color: '#F43F5E' },
    population: { key: 'population', name: 'پیشگامان بخت', color: '#14B8A6' },
    power: { key: 'power', name: 'نیروی تصادف', color: '#F59E0B' },
    wisdom: { key: 'wisdom', name: 'معمای سرنوشت', color: '#8B5CF6' },
  },
};

const BASE_SEED_SKINS: Record<string, SeedSkin> = {
  ...LEGACY_SEED_SKINS,
  random: RANDOM_SEED_SKIN,
};

export const ALL_SEED_LIST: SeedSkin[] = ALL_SEEDS.map(convertSeedDataToSkin);

for (const skin of ALL_SEED_LIST) {
  BASE_SEED_SKINS[skin.id] = skin;
}

const DEFAULT_FALLBACK_SKIN: SeedSkin = ALL_SEED_LIST[0] ?? LEGACY_SEED_SKINS.magic;

export const SEED_SKINS: Record<SeedId, SeedSkin> = new Proxy(BASE_SEED_SKINS, {
  get(target, prop: string | symbol) {
    if (typeof prop === 'string') {
      return target[prop] ?? DEFAULT_FALLBACK_SKIN;
    }
    return Reflect.get(target, prop);
  },
});

export function resolveSeedId(seedId: SeedId): ConcreteSeedId {
  if (seedId && seedId !== 'random' && BASE_SEED_SKINS[seedId]) {
    return seedId;
  }
  const index = Math.floor(Math.random() * CONCRETE_SEED_IDS.length);
  return CONCRETE_SEED_IDS[index] ?? 'seed_1';
}

export function getSeedSkin(seedId: SeedId): SeedSkin {
  return BASE_SEED_SKINS[seedId] ?? DEFAULT_FALLBACK_SKIN;
}

/**
 * Maps any of the 100 seeds (or legacy seeds) to one of the 14 rich archetype IDs
 * used by procedural generators (events, hero pools, prophecies, ambient synth).
 */
export function toArchetypeSeedId(seedId: SeedId): LegacySeedId {
  if ((LEGACY_SEED_IDS as readonly string[]).includes(seedId)) {
    return seedId as LegacySeedId;
  }

  const skin = BASE_SEED_SKINS[seedId];
  const numMatch = typeof seedId === 'string' ? /^seed_(\d+)$/.exec(seedId) : null;
  const seedNum = numMatch ? parseInt(numMatch[1], 10) : 1;
  const parity = seedNum % 2 === 0;

  switch (skin?.category) {
    case 'علمی-تخیلی':
      return parity ? 'science' : 'cyberpunk';
    case 'فانتزی':
      return parity ? 'magic' : 'mythic';
    case 'اساطیری':
      if (seedNum % 3 === 0) return 'egyptian';
      return parity ? 'norse' : 'mythic';
    case 'ترسناک و گوتیک':
      return parity ? 'cthulhu' : 'shadow';
    case 'عاشقانه و رویایی':
      return parity ? 'dreams' : 'celestial';
    case 'انتزاعی و فلسفی':
      return parity ? 'mystic' : 'dreams';
    case 'سایبرنتیک و صنعتی':
      return parity ? 'steampunk' : 'cyberpunk';
    case 'طبیعت و کیهانی':
      return parity ? 'atlantis' : 'celestial';
    case 'باستانی و تاریخی':
      return parity ? 'egyptian' : 'mythic';
    case 'آخرالزمانی و تاریک':
      return parity ? 'apocalyptic' : 'shadow';
    default:
      return LEGACY_SEED_IDS[seedNum % LEGACY_SEED_IDS.length] ?? 'magic';
  }
}
