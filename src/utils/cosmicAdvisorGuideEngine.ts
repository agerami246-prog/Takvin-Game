export type AdvisorTopicId =
  | 'city_build'
  | 'market_shop'
  | 'hunter_guild'
  | 'hotel'
  | 'dungeon'
  | 'laws_hall'
  | 'hell'
  | 'cemetery'
  | 'reincarnation'
  | 'council_hall'
  | 'diplomacy';

export interface AdvisorQuickHelpCard {
  topicId: AdvisorTopicId;
  titleFa: string;
  purposeFa: string;
  inputOutputFa: string;
  goldenTipFa: string;
  accentHex: string;
}

export interface JustInTimeGuideTip {
  topicId: AdvisorTopicId;
  titleFa: string;
  oneLinerFa: string;
  actionHintFa: string;
  durationSec: number;
}

export interface SmartCompassMission {
  id: string;
  titleFa: string;
  oneLinerFa: string;
  targetTopic: AdvisorTopicId;
  ctaLabelFa: string;
}

export interface DeadlockAlert {
  id: string;
  severity: 'warn' | 'critical';
  messageFa: string;
  recoveryCtaFa: string;
  targetTopic: AdvisorTopicId;
}

export interface AdvisorProgressStorage {
  seenJitTopics: AdvisorTopicId[];
  dismissedTipIds: string[];
  guideMuted: boolean;
}

export interface SmartCompassInput {
  gold: number;
  energy: number;
  population: number;
  armyPower: number;
  hasHotelRumor: boolean;
  purifiedSoulsCount: number;
  soulEssence: number;
  activeGangCount: number;
  unlockedLawsCount: number;
}

export interface DeadlockDetectionInput {
  gold: number;
  energy: number;
  moralePct: number;
  armyPower: number;
  cityLevel: number;
  activeGangCount: number;
}

export const ADVISOR_GUIDE_STORAGE_KEY = 'takvin_advisor_guide_v1';

const ALL_TOPICS: readonly AdvisorTopicId[] = [
  'city_build',
  'market_shop',
  'hunter_guild',
  'hotel',
  'dungeon',
  'laws_hall',
  'hell',
  'cemetery',
  'reincarnation',
  'council_hall',
  'diplomacy',
] as const;

const VALID_TOPIC_SET: ReadonlySet<string> = new Set<string>(ALL_TOPICS);

const DEFAULT_PROGRESS: AdvisorProgressStorage = {
  seenJitTopics: [],
  dismissedTipIds: [],
  guideMuted: false,
};

function safeFinite(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

function isAdvisorTopicId(value: unknown): value is AdvisorTopicId {
  return typeof value === 'string' && VALID_TOPIC_SET.has(value);
}

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

function normalizeProgress(raw: unknown): AdvisorProgressStorage {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PROGRESS, seenJitTopics: [], dismissedTipIds: [] };
  }
  const obj = raw as Record<string, unknown>;
  const seenSet = new Set<AdvisorTopicId>();
  if (Array.isArray(obj.seenJitTopics)) {
    for (const item of obj.seenJitTopics) {
      if (isAdvisorTopicId(item)) {
        seenSet.add(item);
      }
    }
  }
  const dismissedSet = new Set<string>();
  if (Array.isArray(obj.dismissedTipIds)) {
    for (const item of obj.dismissedTipIds) {
      if (typeof item === 'string' && item.trim().length > 0) {
        dismissedSet.add(item);
      }
    }
  }
  return {
    seenJitTopics: Array.from(seenSet),
    dismissedTipIds: Array.from(dismissedSet),
    guideMuted: obj.guideMuted === true,
  };
}

function persistProgress(progress: AdvisorProgressStorage): AdvisorProgressStorage {
  const storage = getSafeLocalStorage();
  if (storage) {
    try {
      storage.setItem(ADVISOR_GUIDE_STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Ignore quota/privacy errors in restricted environments
    }
  }
  return progress;
}

export function loadAdvisorProgress(): AdvisorProgressStorage {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return { seenJitTopics: [], dismissedTipIds: [], guideMuted: false };
  }
  try {
    const raw = storage.getItem(ADVISOR_GUIDE_STORAGE_KEY);
    if (!raw) {
      return { seenJitTopics: [], dismissedTipIds: [], guideMuted: false };
    }
    return normalizeProgress(JSON.parse(raw));
  } catch {
    return { seenJitTopics: [], dismissedTipIds: [], guideMuted: false };
  }
}

export function markJitTopicSeen(topicId: AdvisorTopicId): AdvisorProgressStorage {
  const current = loadAdvisorProgress();
  if (!isAdvisorTopicId(topicId) || current.seenJitTopics.includes(topicId)) {
    return current;
  }
  const updated: AdvisorProgressStorage = {
    ...current,
    seenJitTopics: [...current.seenJitTopics, topicId],
  };
  return persistProgress(updated);
}

export function setAdvisorGuideMuted(muted: boolean): AdvisorProgressStorage {
  const current = loadAdvisorProgress();
  const nextMuted = Boolean(muted);
  if (current.guideMuted === nextMuted) {
    return current;
  }
  const updated: AdvisorProgressStorage = {
    ...current,
    guideMuted: nextMuted,
  };
  return persistProgress(updated);
}

const QUICK_HELP_CATALOG: readonly AdvisorQuickHelpCard[] = [
  {
    topicId: 'city_build',
    titleFa: 'ساخت‌وساز شهر',
    purposeFa: 'توسعه زیرساخت، مسکن و تولید پایدار انرژی و جمعیت.',
    inputOutputFa: 'ورودی: طلا و انرژی ← خروجی: جمعیت، انرژی و سطح شهر',
    goldenTipFa: 'همیشه ظرفیت انرژی را یک پله جلوتر از ساخت سازه‌های جدید نگه دارید.',
    accentHex: '#38BDF8',
  },
  {
    topicId: 'market_shop',
    titleFa: 'بازار و فروشگاه',
    purposeFa: 'تبادل غنایم، خرید تجهیزات و تأمین نقدینگی فوری خزانه.',
    inputOutputFa: 'ورودی: منابع و غنایم ← خروجی: طلا و آیتم‌های کلیدی',
    goldenTipFa: 'در افت نقدینگی، ابتدا غنایم مازاد دانجن را برای احیای خزانه بفروشید.',
    accentHex: '#F59E0B',
  },
  {
    topicId: 'hunter_guild',
    titleFa: 'صنف شکارچیان',
    purposeFa: 'جذب مبارزان، پاکسازی باندهای حومه و اجرای قراردادهای شکار.',
    inputOutputFa: 'ورودی: طلا و نیرو ← خروجی: قدرت ارتش، امنیت و پاداش شکار',
    goldenTipFa: 'باندهای حومه را پیش از رسیدن به ۳ گروه پاکسازی کنید تا افت روحیه رخ ندهد.',
    accentHex: '#EF4444',
  },
  {
    topicId: 'hotel',
    titleFa: 'هتل و مهمان‌خانه',
    purposeFa: 'جذب مسافران، جمع‌آوری شایعات ارزشمند و بهبود روحیه شهر.',
    inputOutputFa: 'ورودی: میزبانی و طلا ← خروجی: شایعه گنج، سرنخ دانجن و رفاه',
    goldenTipFa: 'هر زمان علامت شایعه جدید ظاهر شد، سرنخ آن را پیش از انقضا بررسی کنید.',
    accentHex: '#EC4899',
  },
  {
    topicId: 'dungeon',
    titleFa: 'دانجن و اکتشاف',
    purposeFa: 'نبرد در تالارهای زیرزمینی برای کسب گنج نادر و جوهره روح.',
    inputOutputFa: 'ورودی: قدرت ارتش و انرژی ← خروجی: غنایم کمیاب و جوهره روح',
    goldenTipFa: 'تنها زمانی به طبقه عمیق‌تر بروید که قدرت ارتش از سطح شهر جلوتر باشد.',
    accentHex: '#8B5CF6',
  },
  {
    topicId: 'laws_hall',
    titleFa: 'تالار قوانین کیهانی',
    purposeFa: 'گشودن قوانین دائمی دائو برای جهش تولید، نبرد و تکامل تمدن.',
    inputOutputFa: 'ورودی: جوهره روح ← خروجی: ضرایب دائمی اقتصاد و ارتش',
    goldenTipFa: 'قوانین پایه‌ای اقتصاد و انرژی در اوایل بازی بیشترین بازدهی مرکب را دارند.',
    accentHex: '#06B6D4',
  },
  {
    topicId: 'hell',
    titleFa: 'برزخ و دوزخ',
    purposeFa: 'پالایش ارواح سرکش و استخراج جوهره خالص از چرخه کیفر.',
    inputOutputFa: 'ورودی: ارواح ناپاک ← خروجی: روح پاک‌سازی‌شده و جوهره روح',
    goldenTipFa: 'ارواح پالایش‌شده را راکد نگذارید؛ بلافاصله به چرخه تناسخ هدایت کنید.',
    accentHex: '#F97316',
  },
  {
    topicId: 'cemetery',
    titleFa: 'گورستان و یادمان',
    purposeFa: 'بزرگداشت درگذشتگان و بازیابی پژواک ارواح برای چرخه حیات.',
    inputOutputFa: 'ورودی: ارواح آرام‌گرفته ← خروجی: ثبات روحیه و هدایت به برزخ',
    goldenTipFa: 'رسیدگی منظم به یادمان‌ها مانع افت ناگهانی روحیه پس از نبردهای سنگین می‌شود.',
    accentHex: '#64748B',
  },
  {
    topicId: 'reincarnation',
    titleFa: 'تالار تناسخ',
    purposeFa: 'بازگرداندن ارواح پاک‌سازی‌شده در قالب شهروندان و قهرمانان نخبه.',
    inputOutputFa: 'ورودی: ارواح پاک‌سازی‌شده ← خروجی: جمعیت بااستعداد و جهش قدرت',
    goldenTipFa: 'تناسخ دسته‌جمعی پس از انباشت حداقل ۳ روح پاک، بیشترین اثر نسلی را دارد.',
    accentHex: '#10B981',
  },
  {
    topicId: 'council_hall',
    titleFa: 'تالار شورا',
    purposeFa: 'تصویب فرمان‌های شهری، تنظیم مالیات و مهار بحران‌های اجتماعی.',
    inputOutputFa: 'ورودی: نفوذ و تصمیم سیاسی ← خروجی: روحیه بالا و بهره‌وری پایدار',
    goldenTipFa: 'اگر روحیه زیر ۵۰٪ افت کرد، پیش از هر توسعه‌ای یک فرمان رفاهی صادر کنید.',
    accentHex: '#6366F1',
  },
  {
    topicId: 'diplomacy',
    titleFa: 'دیپلماسی و فرقه‌ها',
    purposeFa: 'پیمان تجاری، اتحاد استراتژیک یا رقابت با شهرها و فرقه‌های رقیب.',
    inputOutputFa: 'ورودی: اعتبار و هدایا ← خروجی: تجارت امن، اتحاد و دسترسی ویژه',
    goldenTipFa: 'با شهرهای هم‌تراز پیمان تجاری ببندید تا درآمد غیرفعال شما تضمین شود.',
    accentHex: '#14B8A6',
  },
] as const;

const QUICK_HELP_BY_TOPIC: Readonly<Record<AdvisorTopicId, AdvisorQuickHelpCard>> =
  QUICK_HELP_CATALOG.reduce(
    (acc, card) => {
      acc[card.topicId] = card;
      return acc;
    },
    {} as Record<AdvisorTopicId, AdvisorQuickHelpCard>,
  );

const JIT_GUIDES_BY_TOPIC: Readonly<Record<AdvisorTopicId, JustInTimeGuideTip>> = {
  city_build: {
    topicId: 'city_build',
    titleFa: 'ورود به ساخت‌وساز شهر',
    oneLinerFa: 'اینجا قلب تپنده تمدن شماست؛ مسکن و نیروگاه بسازید تا جمعیت و انرژی پایدار بمانند.',
    actionHintFa: 'یک سازه تولید انرژی یا مسکن انتخاب کرده و در زمین آزاد بنا کنید.',
    durationSec: 15,
  },
  market_shop: {
    topicId: 'market_shop',
    titleFa: 'ورود به بازار و فروشگاه',
    oneLinerFa: 'غنایم مازاد را به طلای نقد تبدیل کنید و تجهیزات کلیدی برای ارتش بخرید.',
    actionHintFa: 'پیشنهادهای روز را ببینید یا یک کالای مازاد را برای تأمین بودجه بفروشید.',
    durationSec: 15,
  },
  hunter_guild: {
    topicId: 'hunter_guild',
    titleFa: 'ورود به صنف شکارچیان',
    oneLinerFa: 'قراردادهای شکار و پاکسازی حومه از همین‌جا برای تقویت ارتش و امنیت اجرا می‌شوند.',
    actionHintFa: 'یک قرارداد فعال را بپذیرید یا شکارچی جدید به صفوف خود اضافه کنید.',
    durationSec: 15,
  },
  hotel: {
    topicId: 'hotel',
    titleFa: 'ورود به هتل و مهمان‌خانه',
    oneLinerFa: 'مسافران این تالار شایعات محرمانه‌ای درباره گنج‌ها و مسیرهای دانجن می‌آورند.',
    actionHintFa: 'شایعه فعال را بررسی کنید تا مأموریت ویژه یا سرنخ تازه آزاد شود.',
    durationSec: 15,
  },
  dungeon: {
    topicId: 'dungeon',
    titleFa: 'ورود به دانجن و اکتشاف',
    oneLinerFa: 'نیروهای خود را برای کشف غنایم نادر و جمع‌آوری جوهره روح به اعماق بفرستید.',
    actionHintFa: 'قدرت ارتش را با سطح خطر بسنجید و اولین یورش اکتشافی را آغاز کنید.',
    durationSec: 15,
  },
  laws_hall: {
    topicId: 'laws_hall',
    titleFa: 'ورود به تالار قوانین کیهانی',
    oneLinerFa: 'با مصرف جوهره روح، قوانین دائمی دائو را برای تقویت کل تمدن فعال کنید.',
    actionHintFa: 'یک قانون آماده گشایش را برگزینید تا ضریب دائمی آن فعال شود.',
    durationSec: 15,
  },
  hell: {
    topicId: 'hell',
    titleFa: 'ورود به برزخ و دوزخ',
    oneLinerFa: 'ارواح ناپاک در اینجا پالایش می‌شوند و جوهره روح ارزشمندی تولید می‌کنند.',
    actionHintFa: 'فرآیند پالایش را بررسی کرده و ارواح آماده را برای تناسخ جمع‌آوری کنید.',
    durationSec: 15,
  },
  cemetery: {
    topicId: 'cemetery',
    titleFa: 'ورود به گورستان و یادمان',
    oneLinerFa: 'یادمان درگذشتگان آرامش شهر را حفظ می‌کند و ارواح را به چرخه بعدی می‌فرستد.',
    actionHintFa: 'وضعیت ارواح آرام‌گرفته را ببینید و آیین یادمان را اجرا کنید.',
    durationSec: 15,
  },
  reincarnation: {
    topicId: 'reincarnation',
    titleFa: 'ورود به تالار تناسخ',
    oneLinerFa: 'ارواح پاک‌سازی‌شده در اینجا به نسل جدیدی از شهروندان و نخبگان بدل می‌شوند.',
    actionHintFa: 'آیین تناسخ را اجرا کنید تا جمعیت کیفی و استعداد شهر جهش کند.',
    durationSec: 15,
  },
  council_hall: {
    topicId: 'council_hall',
    titleFa: 'ورود به تالار شورا',
    oneLinerFa: 'با صدور فرمان‌های هوشمندانه، روحیه، نظم و مسیر رشد اقتصادی شهر را هدایت کنید.',
    actionHintFa: 'شاخص روحیه را ببینید و مناسب‌ترین سیاست شهری را تصویب کنید.',
    durationSec: 15,
  },
  diplomacy: {
    topicId: 'diplomacy',
    titleFa: 'ورود به دیپلماسی و فرقه‌ها',
    oneLinerFa: 'روابط با همسایگان و فرقه‌های قدرتمند را برای تجارت، اتحاد یا بازدارندگی مدیریت کنید.',
    actionHintFa: 'یک همسایه هم‌سطح انتخاب کرده و پیشنهاد پیمان تجاری بفرستید.',
    durationSec: 15,
  },
};

export function getQuickHelpCatalog(): readonly AdvisorQuickHelpCard[] {
  return QUICK_HELP_CATALOG;
}

export function getQuickHelpCard(topicId: AdvisorTopicId): AdvisorQuickHelpCard {
  return QUICK_HELP_BY_TOPIC[topicId] ?? QUICK_HELP_CATALOG[0];
}

export function getJustInTimeGuide(topicId: AdvisorTopicId): JustInTimeGuideTip {
  return JIT_GUIDES_BY_TOPIC[topicId] ?? JIT_GUIDES_BY_TOPIC.city_build;
}

export function computeSmartCompassMission(params: SmartCompassInput): SmartCompassMission {
  const gold = safeFinite(params.gold, 0);
  const energy = safeFinite(params.energy, 0);
  const population = safeFinite(params.population, 0);
  const armyPower = safeFinite(params.armyPower, 0);
  const hasHotelRumor = Boolean(params.hasHotelRumor);
  const purifiedSoulsCount = safeFinite(params.purifiedSoulsCount, 0);
  const soulEssence = safeFinite(params.soulEssence, 0);
  const activeGangCount = safeFinite(params.activeGangCount, 0);
  const unlockedLawsCount = safeFinite(params.unlockedLawsCount, 0);

  if (activeGangCount > 0) {
    return {
      id: 'compass_clear_outskirt_gangs',
      titleFa: 'پاکسازی باندهای حومه',
      oneLinerFa: 'باندهای راهزن امنیت حومه را تهدید می‌کنند؛ پیش از گسترش بحران آن‌ها را مهار کنید.',
      targetTopic: 'hunter_guild',
      ctaLabelFa: 'ورود به صنف شکارچیان',
    };
  }

  if (energy < 20) {
    return {
      id: 'compass_restore_energy',
      titleFa: 'تقویت شبکه انرژی شهر',
      oneLinerFa: 'انرژی شهر پایین است؛ با احداث یا ارتقای سازه انرژی، چرخه تولید را پایدار کنید.',
      targetTopic: 'city_build',
      ctaLabelFa: 'ساخت سازه انرژی',
    };
  }

  if (gold < 120) {
    return {
      id: 'compass_boost_treasury',
      titleFa: 'تأمین نقدینگی خزانه',
      oneLinerFa: 'موجودی طلا محدود است؛ از طریق فروش غنایم و معاملات بازار سرمایه بسازید.',
      targetTopic: 'market_shop',
      ctaLabelFa: 'باز کردن بازار و فروشگاه',
    };
  }

  if (population < 25) {
    return {
      id: 'compass_grow_population',
      titleFa: 'گسترش جمعیت و مسکن',
      oneLinerFa: 'برای شکوفایی اقتصاد و ارتش، ظرفیت مسکن شهر را در ساخت‌وساز افزایش دهید.',
      targetTopic: 'city_build',
      ctaLabelFa: 'توسعه مسکن شهر',
    };
  }

  if (hasHotelRumor) {
    return {
      id: 'compass_follow_hotel_rumor',
      titleFa: 'پیگیری شایعه داغ هتل',
      oneLinerFa: 'مسافران هتل سرنخ تازه‌ای آورده‌اند؛ آن را بررسی کنید تا فرصت ویژه از دست نرود.',
      targetTopic: 'hotel',
      ctaLabelFa: 'بررسی شایعه در هتل',
    };
  }

  if (purifiedSoulsCount >= 3) {
    return {
      id: 'compass_reincarnate_souls',
      titleFa: 'اجرای آیین تناسخ نخبگان',
      oneLinerFa: 'ارواح پاک‌سازی‌شده آماده بازگشت‌اند؛ با تناسخ، نسل قدرتمندتری وارد شهر کنید.',
      targetTopic: 'reincarnation',
      ctaLabelFa: 'ورود به تالار تناسخ',
    };
  }

  if (soulEssence >= 50 && unlockedLawsCount < 6) {
    return {
      id: 'compass_unlock_cosmic_law',
      titleFa: 'گشایش قانون کیهانی جدید',
      oneLinerFa: 'جوهره روح کافی دارید؛ یک قانون دائو باز کنید تا کل تمدن جهش دائمی بگیرد.',
      targetTopic: 'laws_hall',
      ctaLabelFa: 'باز کردن تالار قوانین',
    };
  }

  if (armyPower < 60) {
    return {
      id: 'compass_strengthen_army',
      titleFa: 'تقویت ارتش و شکارچیان',
      oneLinerFa: 'پیش از اعزام به دانجن‌های عمیق، قدرت رزمی خود را در صنف شکارچیان بالا ببرید.',
      targetTopic: 'hunter_guild',
      ctaLabelFa: 'تجهیز نیروها در صنف',
    };
  }

  if (soulEssence < 50) {
    return {
      id: 'compass_raid_dungeon',
      titleFa: 'اکتشاف دانجن برای جوهره روح',
      oneLinerFa: 'ارتش شما آماده است؛ به دانجن یورش ببرید تا غنایم کمیاب و جوهره روح کسب کنید.',
      targetTopic: 'dungeon',
      ctaLabelFa: 'اعزام به دانجن',
    };
  }

  if (unlockedLawsCount >= 6) {
    return {
      id: 'compass_expand_diplomacy',
      titleFa: 'گسترش نفوذ دیپلماتیک',
      oneLinerFa: 'زیرساخت و قوانین شما مستحکم است؛ با شهرها و فرقه‌ها پیمان تجاری و اتحاد ببندید.',
      targetTopic: 'diplomacy',
      ctaLabelFa: 'ورود به دیپلماسی',
    };
  }

  return {
    id: 'compass_council_strategy',
    titleFa: 'هماهنگی سیاست‌های کلان شورا',
    oneLinerFa: 'در تالار شورا فرمان بهینه‌ای تصویب کنید تا روند رشد تمدن شتاب بگیرد.',
    targetTopic: 'council_hall',
    ctaLabelFa: 'ورود به تالار شورا',
  };
}

export function detectPlayerDeadlock(params: DeadlockDetectionInput): DeadlockAlert | null {
  const gold = safeFinite(params.gold, 0);
  const energy = safeFinite(params.energy, 0);
  const moralePct = safeFinite(params.moralePct, 100);
  const armyPower = safeFinite(params.armyPower, 0);
  const cityLevel = Math.max(1, safeFinite(params.cityLevel, 1));
  const activeGangCount = safeFinite(params.activeGangCount, 0);

  if (gold <= 0) {
    return {
      id: 'deadlock_zero_gold',
      severity: 'critical',
      messageFa: 'خزانه طلا صفر شده است؛ فوراً غنایم مازاد را در بازار بفروشید تا چرخه شهر از توقف خارج شود.',
      recoveryCtaFa: 'فروش فوری در بازار',
      targetTopic: 'market_shop',
    };
  }

  if (energy <= 5) {
    return {
      id: 'deadlock_exhausted_energy',
      severity: 'critical',
      messageFa: 'انرژی شهر در وضعیت بحرانی است؛ بلافاصله یک سازه تولید انرژی بسازید یا ارتقا دهید.',
      recoveryCtaFa: 'احداث نیروگاه در شهر',
      targetTopic: 'city_build',
    };
  }

  if (moralePct < 30) {
    return {
      id: 'deadlock_severe_unrest',
      severity: 'critical',
      messageFa: 'روحیه شهر به سطح شورش سقوط کرده است؛ همین حالا در تالار شورا فرمان رفاهی صادر کنید.',
      recoveryCtaFa: 'صدور فرمان رفاهی شورا',
      targetTopic: 'council_hall',
    };
  }

  if (activeGangCount >= 3) {
    return {
      id: 'deadlock_crime_wave',
      severity: 'critical',
      messageFa: 'موج باندهای حومه شهر را محاصره کرده است؛ شکارچیان صنف را فوراً برای پاکسازی اعزام کنید.',
      recoveryCtaFa: 'پاکسازی فوری باندها',
      targetTopic: 'hunter_guild',
    };
  }

  if (gold < 50) {
    return {
      id: 'deadlock_low_gold',
      severity: 'warn',
      messageFa: 'موجودی طلا بسیار کم شده است؛ پیش از قفل شدن ساخت‌وساز، بخشی از منابع مازاد را در بازار نقد کنید.',
      recoveryCtaFa: 'تأمین نقدینگی در بازار',
      targetTopic: 'market_shop',
    };
  }

  if (energy < 15) {
    return {
      id: 'deadlock_low_energy',
      severity: 'warn',
      messageFa: 'ذخیره انرژی رو به اتمام است؛ پیش از توسعه جدید، ظرفیت انرژی شهر را تقویت کنید.',
      recoveryCtaFa: 'افزایش ظرفیت انرژی',
      targetTopic: 'city_build',
    };
  }

  if (moralePct < 50) {
    return {
      id: 'deadlock_low_morale',
      severity: 'warn',
      messageFa: 'افت روحیه بهره‌وری شهر را کاهش داده است؛ در تالار شورا یک سیاست حمایتی فعال کنید.',
      recoveryCtaFa: 'بهبود روحیه در شورا',
      targetTopic: 'council_hall',
    };
  }

  if (activeGangCount >= 1) {
    return {
      id: 'deadlock_active_gangs',
      severity: 'warn',
      messageFa: 'باندهای فعال در حومه تهدید رو‌به‌رشدی هستند؛ یک قرارداد پاکسازی در صنف شکارچیان اجرا کنید.',
      recoveryCtaFa: 'اعزام گشت شکارچیان',
      targetTopic: 'hunter_guild',
    };
  }

  const requiredArmyPower = cityLevel * 25;
  if (armyPower < requiredArmyPower) {
    return {
      id: 'deadlock_underpowered_army',
      severity: 'warn',
      messageFa: 'قدرت ارتش از سطح فعلی شهر عقب مانده است؛ برای پیشگیری از یورش، در صنف شکارچیان نیرو تقویت کنید.',
      recoveryCtaFa: 'تقویت ارتش در صنف',
      targetTopic: 'hunter_guild',
    };
  }

  return null;
}
