export type JitSystemId =
  | 'market'
  | 'hunter_guild'
  | 'hotel'
  | 'dungeon'
  | 'cemetery_reincarnation'
  | 'council'
  | 'hall_of_laws'
  | 'evolution';

export interface JitTutorialStep {
  stepIndex: number;
  headlineFa: string;
  tipFa: string;
  durationSec: number;
}

export interface JitTutorialGuide {
  systemId: JitSystemId;
  titleFa: string;
  badgeFa: string;
  accentHex: string;
  totalDurationSec: number;
  steps: readonly JitTutorialStep[];
}

export interface ResolveJustInTimeTutorialParams {
  systemId?: JitSystemId | null;
  seenSystemIds?: readonly string[];
  isMuted?: boolean;
}

export interface JitTutorialProgress {
  activeStepIndex: number;
  progress01: number;
  remainingSec: number;
  isComplete: boolean;
}

export const JIT_TUTORIAL_SEEN_STORAGE_KEY = 'takvin_jit_system_tutorials_seen_v1';

const VALID_SYSTEM_IDS: readonly JitSystemId[] = [
  'market',
  'hunter_guild',
  'hotel',
  'dungeon',
  'cemetery_reincarnation',
  'council',
  'hall_of_laws',
  'evolution',
];

export const JIT_TUTORIAL_CATALOG: Readonly<Record<JitSystemId, JitTutorialGuide>> = {
  market: {
    systemId: 'market',
    titleFa: 'بازار و تجارت شهر',
    badgeFa: 'راهنمای ۱۵ ثانیه‌ای',
    accentHex: '#F59E0B',
    totalDurationSec: 15,
    steps: [
      {
        stepIndex: 0,
        headlineFa: 'تبدیل مازاد به طلا',
        tipFa: 'منابع اضافی شهر را بفروشید تا خزانه برای ارتقاهای کلیدی همیشه پر بماند.',
        durationSec: 5,
      },
      {
        stepIndex: 1,
        headlineFa: 'شکار اقلام کمیاب',
        tipFa: 'پیشنهادهای ویژه فروشگاه را برای خرید تجهیزات و مواد نایاب بررسی کنید.',
        durationSec: 5,
      },
      {
        stepIndex: 2,
        headlineFa: 'تعادل عرضه و تقاضا',
        tipFa: 'پیش از کمبود انرژی یا غذا، خرید هوشمندانه انجام دهید تا رشد شهر متوقف نشود.',
        durationSec: 5,
      },
    ],
  },
  hunter_guild: {
    systemId: 'hunter_guild',
    titleFa: 'انجمن شکارچیان',
    badgeFa: 'راهنمای ۱۵ ثانیه‌ای',
    accentHex: '#EF4444',
    totalDurationSec: 15,
    steps: [
      {
        stepIndex: 0,
        headlineFa: 'انتخاب قرارداد مناسب',
        tipFa: 'قراردادهایی را بپذیرید که با قدرت فعلی ارتش و قهرمانان شما هم‌تراز باشد.',
        durationSec: 5,
      },
      {
        stepIndex: 1,
        headlineFa: 'آموزش مهارت‌های شکار',
        tipFa: 'درآمد مأموریت‌ها را صرف آموزش مهارت‌های دائمی برای افزایش قدرت نبرد کنید.',
        durationSec: 5,
      },
      {
        stepIndex: 2,
        headlineFa: 'جمع‌آوری غنایم مستمر',
        tipFa: 'تکمیل پیاپی قراردادها طلا و منابع نبرد را بدون ریسک بالا تأمین می‌کند.',
        durationSec: 5,
      },
    ],
  },
  hotel: {
    systemId: 'hotel',
    titleFa: 'مسافرخانه و هتل شهر',
    badgeFa: 'راهنمای ۱۵ ثانیه‌ای',
    accentHex: '#38BDF8',
    totalDurationSec: 15,
    steps: [
      {
        stepIndex: 0,
        headlineFa: 'بازیابی سریع نیروها',
        tipFa: 'با بسته‌های استراحت، انرژی و آمادگی قهرمانان را پیش از اعزام تازه کنید.',
        durationSec: 5,
      },
      {
        stepIndex: 1,
        headlineFa: 'دیدار با مسافران کمیاب',
        tipFa: 'گفت‌وگو با مهمانان ویژه فرصت‌های تجاری و پاداش‌های غیرمنتظره باز می‌کند.',
        durationSec: 5,
      },
      {
        stepIndex: 2,
        headlineFa: 'کشف شایعات دانجن',
        tipFa: 'شایعات محلی را باز کنید تا اتاق‌های مخفی و گنج‌های ارزشمند دانجن آشکار شوند.',
        durationSec: 5,
      },
    ],
  },
  dungeon: {
    systemId: 'dungeon',
    titleFa: 'اعماق دانجن و غنایم',
    badgeFa: 'راهنمای ۱۵ ثانیه‌ای',
    accentHex: '#A855F7',
    totalDurationSec: 15,
    steps: [
      {
        stepIndex: 0,
        headlineFa: 'پیشروی طبقه به طبقه',
        tipFa: 'اتاق‌ها را به ترتیب پاک‌سازی کنید تا پاداش طلا و تجربه بدون تلفات جمع شود.',
        durationSec: 5,
      },
      {
        stepIndex: 1,
        headlineFa: 'بررسی دشمنان و باس',
        tipFa: 'پیش از درگیری با نگهبان نهایی، وضعیت نیروها و غنایم اتاق‌های جانبی را بسنجید.',
        durationSec: 5,
      },
      {
        stepIndex: 2,
        headlineFa: 'برداشت صندوقچه نهایی',
        tipFa: 'شکست باس دانجن الماس، عتیقه و جوهره کمیاب برای جهش تمدن آزاد می‌کند.',
        durationSec: 5,
      },
    ],
  },
  cemetery_reincarnation: {
    systemId: 'cemetery_reincarnation',
    titleFa: 'آرامستان و چرخه تناسخ',
    badgeFa: 'راهنمای ۱۵ ثانیه‌ای',
    accentHex: '#2DD4BF',
    totalDurationSec: 15,
    steps: [
      {
        stepIndex: 0,
        headlineFa: 'تطهیر ارواح گذشتگان',
        tipFa: 'در آرامستان ارواح را تبرک کنید تا جوهره روح و میراث ارزشمند آزاد شود.',
        durationSec: 5,
      },
      {
        stepIndex: 1,
        headlineFa: 'برگزاری آیین یادبود',
        tipFa: 'آیین‌های جمعی روحیه شهر را بالا می‌برد و پیوند نسل‌های تمدن را تقویت می‌کند.',
        durationSec: 5,
      },
      {
        stepIndex: 2,
        headlineFa: 'تولد دوباره در تناسخ',
        tipFa: 'ارواح تطهیرشده را به مسیر تناسخ بفرستید تا نوابغ قدرتمندتر به جهان بازگردند.',
        durationSec: 5,
      },
    ],
  },
  council: {
    systemId: 'council',
    titleFa: 'تالار شورا و فرمان‌ها',
    badgeFa: 'راهنمای ۱۵ ثانیه‌ای',
    accentHex: '#6366F1',
    totalDurationSec: 15,
    steps: [
      {
        stepIndex: 0,
        headlineFa: 'تصویب سیاست هدفمند',
        tipFa: 'فرمانی را برگزینید که بیشترین نیاز فعلی شهر در تولید یا امنیت را پوشش دهد.',
        durationSec: 5,
      },
      {
        stepIndex: 1,
        headlineFa: 'پایش روحیه شهروندان',
        tipFa: 'موازنه میان مالیات و رفاه، بهره‌وری کل سازه‌ها را به‌طور پایدار بالا نگه می‌دارد.',
        durationSec: 5,
      },
      {
        stepIndex: 2,
        headlineFa: 'تغییر راهبرد در بحران',
        tipFa: 'با رشد جمعیت یا بروز تهدیدها، سیاست‌های شورا را متناسب با شرایط بازتنظیم کنید.',
        durationSec: 5,
      },
    ],
  },
  hall_of_laws: {
    systemId: 'hall_of_laws',
    titleFa: 'تالار قوانین کیهانی',
    badgeFa: 'راهنمای ۱۵ ثانیه‌ای',
    accentHex: '#FBBF24',
    totalDurationSec: 15,
    steps: [
      {
        stepIndex: 0,
        headlineFa: 'درک نخستین قانون دائو',
        tipFa: 'قوانین بنیادی را برگزینید تا پاداش‌های دائمی به کل سیاره و نژاد شما افزوده شود.',
        durationSec: 5,
      },
      {
        stepIndex: 1,
        headlineFa: 'هم‌افزایی شاخه‌های قانون',
        tipFa: 'ترکیب قوانین مکمل، سرعت تولید انرژی، رشد جمعیت و قدرت نبرد را چندبرابر می‌کند.',
        durationSec: 5,
      },
      {
        stepIndex: 2,
        headlineFa: 'ارتقای پله‌ای درک کیهانی',
        tipFa: 'با هر جهش تمدن به تالار بازگردید و لایه‌های عمیق‌تر قوانین را بیدار کنید.',
        durationSec: 5,
      },
    ],
  },
  evolution: {
    systemId: 'evolution',
    titleFa: 'رصدخانه تکامل سیاره',
    badgeFa: 'راهنمای ۱۵ ثانیه‌ای',
    accentHex: '#34D399',
    totalDurationSec: 15,
    steps: [
      {
        stepIndex: 0,
        headlineFa: 'خوانش روند رشد تمدن',
        tipFa: 'نمودارها نشان می‌دهند جمعیت، انرژی و منابع شما در کدام شاخه سریع‌تر رشد کرده‌اند.',
        durationSec: 5,
      },
      {
        stepIndex: 1,
        headlineFa: 'شناسایی گلوگاه‌های توسعه',
        tipFa: 'افت یا توقف هر شاخص علامت زمان مناسب برای ساخت‌وساز یا تصویب قانون جدید است.',
        durationSec: 5,
      },
      {
        stepIndex: 2,
        headlineFa: 'ثبت تاریخچه دستاوردها',
        tipFa: 'مرور تاریخچه تکامل به شما کمک می‌کند برای عصرهای بعدی دقیق‌تر برنامه‌ریزی کنید.',
        durationSec: 5,
      },
    ],
  },
};

function isJitSystemId(value: unknown): value is JitSystemId {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(JIT_TUTORIAL_CATALOG, value)
  );
}

function resolveFinitePositive(value: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return fallback;
  }
  return value;
}

export function resolveJustInTimeTutorial(
  params: ResolveJustInTimeTutorialParams,
): JitTutorialGuide | null {
  if (!params || params.isMuted === true) {
    return null;
  }

  const { systemId, seenSystemIds } = params;
  if (!isJitSystemId(systemId)) {
    return null;
  }

  if (Array.isArray(seenSystemIds)) {
    for (const seenId of seenSystemIds) {
      if (seenId === systemId) {
        return null;
      }
    }
  }

  return JIT_TUTORIAL_CATALOG[systemId];
}

export function evaluateJitTutorialProgress(
  elapsedSec: number,
  guide: JitTutorialGuide,
): JitTutorialProgress {
  const safeElapsed =
    typeof elapsedSec === 'number' && Number.isFinite(elapsedSec)
      ? Math.max(0, elapsedSec)
      : 0;

  const steps = Array.isArray(guide?.steps) ? guide.steps : [];
  if (steps.length === 0) {
    return {
      activeStepIndex: 0,
      progress01: 1,
      remainingSec: 0,
      isComplete: true,
    };
  }

  let computedStepsDuration = 0;
  const stepDurations: number[] = [];
  for (const step of steps) {
    const dur = resolveFinitePositive(step?.durationSec, 5);
    stepDurations.push(dur);
    computedStepsDuration += dur;
  }

  const totalDurationSec = resolveFinitePositive(
    guide?.totalDurationSec,
    computedStepsDuration > 0 ? computedStepsDuration : 15,
  );

  const clampedElapsed = Math.min(safeElapsed, totalDurationSec);
  const rawProgress = totalDurationSec > 0 ? clampedElapsed / totalDurationSec : 1;
  const progress01 = Number.isFinite(rawProgress)
    ? Math.min(1, Math.max(0, Number(rawProgress.toFixed(6))))
    : 0;

  const rawRemaining = Math.max(0, totalDurationSec - clampedElapsed);
  const remainingSec = Number.isFinite(rawRemaining)
    ? Number(rawRemaining.toFixed(4))
    : 0;

  const isComplete = safeElapsed >= totalDurationSec;

  let activeStepIndex = steps.length - 1;
  if (!isComplete) {
    let accumulated = 0;
    for (let i = 0; i < stepDurations.length; i += 1) {
      accumulated += stepDurations[i];
      if (safeElapsed < accumulated) {
        activeStepIndex = i;
        break;
      }
    }
  }

  return {
    activeStepIndex,
    progress01,
    remainingSec,
    isComplete,
  };
}

export function loadSeenJitSystemIds(): JitSystemId[] {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
      return [];
    }
    const raw = window.localStorage.getItem(JIT_TUTORIAL_SEEN_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const seen = new Set<JitSystemId>();
    for (const item of parsed) {
      if (isJitSystemId(item)) {
        seen.add(item);
      }
    }
    return Array.from(seen);
  } catch {
    return [];
  }
}

export function saveSeenJitSystemIds(seenIds: readonly string[]): void {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
      return;
    }
    const sanitized = Array.isArray(seenIds)
      ? Array.from(new Set(seenIds.filter((id): id is JitSystemId => VALID_SYSTEM_IDS.includes(id as JitSystemId))))
      : [];
    window.localStorage.setItem(JIT_TUTORIAL_SEEN_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage errors in SSR, headless tests, or restricted privacy contexts
  }
}
