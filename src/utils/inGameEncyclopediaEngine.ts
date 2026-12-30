export type EncyclopediaCategory =
  | 'all'
  | 'building'
  | 'panel'
  | 'combat'
  | 'lifecycle';

export type EncyclopediaIconKey =
  | 'capital'
  | 'market'
  | 'hall_of_laws'
  | 'council'
  | 'hunter_guild'
  | 'hotel'
  | 'dungeon'
  | 'reincarnation'
  | 'evolution';

export interface EncyclopediaEntry {
  id: string;
  category: Exclude<EncyclopediaCategory, 'all'>;
  iconKey: EncyclopediaIconKey;
  accentHex: string;
  titleFa: string;
  subtitleFa: string;
  usageFa: string;
  goldenTipFa: string;
  relatedIds: readonly string[];
}

export interface FilterEncyclopediaEntriesParams {
  category?: EncyclopediaCategory;
  query?: string;
}

export interface EncyclopediaCategoryMeta {
  id: EncyclopediaCategory;
  labelFa: string;
}

export const ENCYCLOPEDIA_CATEGORIES: readonly EncyclopediaCategoryMeta[] = Object.freeze([
  Object.freeze({ id: 'all', labelFa: 'همه' }),
  Object.freeze({ id: 'building', labelFa: 'بناها' }),
  Object.freeze({ id: 'panel', labelFa: 'پنل‌ها' }),
  Object.freeze({ id: 'combat', labelFa: 'نبرد و دانجن' }),
  Object.freeze({ id: 'lifecycle', labelFa: 'چرخه حیات' }),
]);

const VALID_NON_ALL_CATEGORIES: ReadonlySet<Exclude<EncyclopediaCategory, 'all'>> = new Set([
  'building',
  'panel',
  'combat',
  'lifecycle',
]);

export const ENCYCLOPEDIA_ENTRIES: readonly EncyclopediaEntry[] = Object.freeze([
  Object.freeze({
    id: 'capital',
    category: 'building',
    iconKey: 'capital',
    accentHex: '#F59E0B',
    titleFa: 'تالار شهر و ارتقای ۵ سطحی',
    subtitleFa: 'قلب مدیریت تمدن و کلید باز شدن سازه‌های پیشرفته',
    usageFa:
      'مرکز فرماندهی شهر است که سقف جمعیت، ظرفیت انبار و سطح مجاز سایر بناها را تعیین می‌کند. هر یک از ۵ سطح ارتقا، چهره معماری شهر را باشکوه‌تر کرده و قابلیت‌های تازه آزاد می‌سازد.',
    goldenTipFa:
      'پیش از ساخت بناهای پرهزینه، تالار شهر را یک سطح ارتقا دهید تا ضریب تولید کل شهر هم‌زمان جهش کند.',
    relatedIds: Object.freeze(['council', 'market', 'evolution']),
  }),
  Object.freeze({
    id: 'market',
    category: 'building',
    iconKey: 'market',
    accentHex: '#10B981',
    titleFa: 'بازار و فروشگاه',
    subtitleFa: 'مبادله منابع مازاد، تجارت طلا و خرید اقلام نایاب',
    usageFa:
      'منابع اضافی شهر را به طلا تبدیل کنید و کمبودهای حیاتی انرژی، غذا یا تجهیزات قهرمانان را بی‌درنگ از غرفه‌های ویژه تأمین نمایید.',
    goldenTipFa:
      'مازاد منابع را پیش از پر شدن انبار بفروشید تا جریان طلا برای ارتقاهای پیاپی هرگز متوقف نشود.',
    relatedIds: Object.freeze(['capital', 'hotel', 'council']),
  }),
  Object.freeze({
    id: 'hall_of_laws',
    category: 'panel',
    iconKey: 'hall_of_laws',
    accentHex: '#FBBF24',
    titleFa: 'تالار قوانین دائو',
    subtitleFa: 'درک قوانین کیهانی و تقویت دائمی کل سیاره',
    usageFa:
      'از میان شاخه‌های سه‌هزار دائو، قوانین بنیادی را درک و فعال کنید تا پاداش‌های دائمی به تولید انرژی، رشد جمعیت و قدرت نبرد نژاد شما افزوده شود.',
    goldenTipFa:
      'دو قانون مکمل را در یک شاخه هم‌زمان فعال کنید تا هم‌افزایی دائو بازدهی کل سیاره را چندبرابر کند.',
    relatedIds: Object.freeze(['evolution', 'council', 'reincarnation']),
  }),
  Object.freeze({
    id: 'council',
    category: 'panel',
    iconKey: 'council',
    accentHex: '#6366F1',
    titleFa: 'تالار شورا و مالیات',
    subtitleFa: 'تنظیم نرخ مالیات، تصویب فرمان‌ها و تعادل روحیه',
    usageFa:
      'فرمان‌های کلان شهر را تصویب کنید و نرخ مالیات را میان درآمد خزانه و رضایت شهروندان تنظیم نگه دارید تا بهره‌وری سازه‌ها در اوج بماند.',
    goldenTipFa:
      'اگر روحیه شهروندان افت کرد، یک درجه کاهش مالیات سریع‌تر از هر بنایی تولید کل شهر را احیا می‌کند.',
    relatedIds: Object.freeze(['capital', 'market', 'hall_of_laws']),
  }),
  Object.freeze({
    id: 'hunter_guild',
    category: 'combat',
    iconKey: 'hunter_guild',
    accentHex: '#EF4444',
    titleFa: 'انجمن شکارچیان',
    subtitleFa: 'پذیرش قراردادهای نبرد، آموزش مهارت و کسب غنیمت',
    usageFa:
      'قراردادهای شکار هیولاها را متناسب با توان ارتش و قهرمانان بپذیرید و با درآمد آن، مهارت‌های دائمی نبرد و رتبه شکارچیان را ارتقا دهید.',
    goldenTipFa:
      'قراردادهای پی‌درپی با ریسک متوسط، پایدارترین منبع طلا و تجربه برای آماده شدن پیش از باس‌ها هستند.',
    relatedIds: Object.freeze(['dungeon', 'hotel', 'market']),
  }),
  Object.freeze({
    id: 'hotel',
    category: 'building',
    iconKey: 'hotel',
    accentHex: '#38BDF8',
    titleFa: 'هتل و مهمان‌خانه',
    subtitleFa: 'بازیابی انرژی قهرمانان، مسافران نایاب و شایعات مخفی',
    usageFa:
      'قهرمانان خسته را با بسته‌های استراحت آماده نبرد کنید، با مسافران کمیاب معامله نمایید و از شایعات محلی نقشه اتاق‌های پنهان دانجن را بیابید.',
    goldenTipFa:
      'پیش از هر یورش به دانجن، شایعات مهمان‌خانه را بررسی کنید تا گنجینه‌های مخفی طبقه آشکار شوند.',
    relatedIds: Object.freeze(['dungeon', 'hunter_guild', 'market']),
  }),
  Object.freeze({
    id: 'dungeon',
    category: 'combat',
    iconKey: 'dungeon',
    accentHex: '#A855F7',
    titleFa: 'دانجن چنداتاقی',
    subtitleFa: 'پیشروی طبقه به طبقه، کشف اتاق مخفی و نبرد با باس',
    usageFa:
      'اتاق‌های به‌هم‌پیوسته را یکی‌یکی پاک‌سازی کنید، وضعیت نیروها را با مینی‌مپ بسنجید و پس از شکست نگهبان نهایی، الماس و عتیقه‌های نایاب بردارید.',
    goldenTipFa:
      'ابتدا اتاق‌های جانبی و تله‌ها را بررسی کنید؛ غنایم فرعی شانس پیروزی بی‌تلفات برابر باس را دوچندان می‌کند.',
    relatedIds: Object.freeze(['hunter_guild', 'hotel', 'reincarnation']),
  }),
  Object.freeze({
    id: 'reincarnation',
    category: 'lifecycle',
    iconKey: 'reincarnation',
    accentHex: '#2DD4BF',
    titleFa: 'آرامستان و تناسخ',
    subtitleFa: 'تطهیر ارواح گذشتگان، برداشت جوهره روح و تولد دوباره',
    usageFa:
      'ارواح رفتگان را در آرامستان تبرک کنید تا جوهره روح و میراث کهن آزاد شود؛ سپس آنان را از پل تناسخ بگذرانید تا نوابغ نیرومندتر به تمدن بازگردند.',
    goldenTipFa:
      'برگزاری آیین یادبود پیش از تناسخ، کیفیت کارما و استعداد نسل تازه متولدشده را به‌طور محسوس بالا می‌برد.',
    relatedIds: Object.freeze(['evolution', 'hall_of_laws', 'dungeon']),
  }),
  Object.freeze({
    id: 'evolution',
    category: 'lifecycle',
    iconKey: 'evolution',
    accentHex: '#34D399',
    titleFa: 'تکامل ۶ مرحله‌ای سیاره',
    subtitleFa: 'جهش از بذر آغازین تا ابرسیاره کیهانی در ۶ عصر',
    usageFa:
      'روند رشد جمعیت، انرژی و اقلیم را در نمودارها پایش کنید و با عبور از ۶ مرحله تکامل، ظاهر سه‌بعدی سیاره، گونه‌ها و فناوری‌های کیهانی را متحول سازید.',
    goldenTipFa:
      'هرگاه نمودار یکی از منابع مسطح شد، پیش از صعود به مرحله بعد همان گلوگاه را با بنا یا قانون جدید برطرف کنید.',
    relatedIds: Object.freeze(['capital', 'hall_of_laws', 'reincarnation']),
  }),
]);

const ENTRY_BY_ID: ReadonlyMap<string, EncyclopediaEntry> = new Map(
  ENCYCLOPEDIA_ENTRIES.map((entry) => [entry.id.toLowerCase(), entry]),
);

function normalizeSearchText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\u200c/g, ' ')
    .replace(/\s+/g, ' ');
}

export function clampEncyclopediaIndex(index: number, length: number): number {
  const safeLength =
    typeof length === 'number' && Number.isFinite(length) && length > 0
      ? Math.floor(length)
      : 0;
  if (safeLength <= 0) {
    return 0;
  }
  const safeIndex =
    typeof index === 'number' && Number.isFinite(index) ? Math.floor(index) : 0;
  return Math.min(safeLength - 1, Math.max(0, safeIndex));
}

export function getEncyclopediaCategoryLabelFa(category: EncyclopediaCategory): string {
  const found = ENCYCLOPEDIA_CATEGORIES.find((item) => item.id === category);
  return found ? found.labelFa : 'همه';
}

export function getEncyclopediaEntry(id?: string | null): EncyclopediaEntry | null {
  if (typeof id !== 'string') {
    return null;
  }
  const normalized = id.trim().toLowerCase();
  if (!normalized) {
    return null;
  }
  return ENTRY_BY_ID.get(normalized) ?? null;
}

export function filterEncyclopediaEntries(
  params?: FilterEncyclopediaEntriesParams | null,
): EncyclopediaEntry[] {
  const safeCategory = params?.category ?? 'all';
  const normalizedQuery =
    typeof params?.query === 'string' ? normalizeSearchText(params.query) : '';

  if (
    safeCategory !== 'all' &&
    !VALID_NON_ALL_CATEGORIES.has(safeCategory as Exclude<EncyclopediaCategory, 'all'>)
  ) {
    return [];
  }

  const results: EncyclopediaEntry[] = [];

  for (const entry of ENCYCLOPEDIA_ENTRIES) {
    if (safeCategory !== 'all' && entry.category !== safeCategory) {
      continue;
    }

    if (normalizedQuery.length > 0) {
      const searchable = normalizeSearchText(
        `${entry.id} ${entry.category} ${entry.titleFa} ${entry.subtitleFa} ${entry.usageFa} ${entry.goldenTipFa}`,
      );
      if (!searchable.includes(normalizedQuery)) {
        continue;
      }
    }

    results.push(entry);
  }

  return results;
}
