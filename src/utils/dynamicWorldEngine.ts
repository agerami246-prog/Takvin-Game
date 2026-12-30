export type TimeOfDay = 'dawn' | 'day' | 'dusk' | 'night';

export type WeatherCondition = 'clear' | 'rain' | 'storm' | 'aurora';

export type CitizenMood = 'celebrating' | 'content' | 'anxious' | 'panicked';

export type WorldContextInput = {
  atWar: boolean;
  activeCrisis: boolean;
};

export type DynamicResourceBag = {
  food: number;
  materials: number;
  energy: number;
  gold: number;
};

export type EventChoiceOption = {
  id: string;
  labelFa: string;
  costGold: number;
  costFood: number;
  moraleDelta: number;
  goldReward: number;
  energyReward: number;
  continuesChain: boolean;
};

export type ActiveChainedEvent = {
  id: string;
  chainKey: 'harvest_festival' | 'wartime_rally' | 'aurora_phenomenon';
  stage: 1 | 2 | 3;
  titleFa: string;
  descriptionFa: string;
  choices: EventChoiceOption[];
};

export type DynamicWorldState = {
  timeOfDay: TimeOfDay;
  weather: WeatherCondition;
  moraleScore: number;
  citizenMood: CitizenMood;
  reactionSummaryFa: string;
  festivalTicksRemaining: number;
  activeEvent: ActiveChainedEvent | null;
  recentFeedFa: string[];
};

const MAX_RECENT_FEED = 15;
const FESTIVAL_COST_FOOD = 40;
const FESTIVAL_COST_GOLD = 60;
const FESTIVAL_MORALE_BOOST = 18;
const FESTIVAL_DURATION_TICKS = 3;

const TIME_ORDER: TimeOfDay[] = ['dawn', 'day', 'dusk', 'night'];
const WEATHER_POOL: WeatherCondition[] = ['clear', 'rain', 'storm', 'aurora'];

function sanitizeNonNegative(value: number, fallback = 0): number {
  if (!Number.isFinite(value) || Number.isNaN(value)) {
    return fallback;
  }
  return Math.max(0, value);
}

function clampMorale(score: number): number {
  if (!Number.isFinite(score) || Number.isNaN(score)) {
    return 72;
  }
  return Math.max(0, Math.min(100, Math.round(score)));
}

function normalizeSeed(seed: number): number {
  if (!Number.isFinite(seed) || Number.isNaN(seed)) {
    return 1;
  }
  return Math.abs(Math.trunc(seed));
}

function sanitizeResourceBag(resources: DynamicResourceBag): DynamicResourceBag {
  return {
    food: sanitizeNonNegative(resources?.food, 0),
    materials: sanitizeNonNegative(resources?.materials, 0),
    energy: sanitizeNonNegative(resources?.energy, 0),
    gold: sanitizeNonNegative(resources?.gold, 0),
  };
}

function deriveCitizenMood(moraleScore: number): CitizenMood {
  const clamped = clampMorale(moraleScore);
  if (clamped >= 80) return 'celebrating';
  if (clamped >= 55) return 'content';
  if (clamped >= 30) return 'anxious';
  return 'panicked';
}

function buildReactionSummaryFa(
  mood: CitizenMood,
  timeOfDay: TimeOfDay,
  weather: WeatherCondition,
  festivalActive: boolean,
  context: WorldContextInput
): string {
  if (context.activeCrisis && context.atWar) {
    return 'شهروندان زیر سایه جنگ و بحران کیهانی به پناهگاه‌ها پناه برده‌اند.';
  }
  if (context.activeCrisis) {
    return 'مردم با نگرانی تحولات بحران را دنبال می‌کنند و آماده شرایط اضطراری هستند.';
  }
  if (context.atWar) {
    return 'فضای شهر نظامی است و مردم برای پشتیبانی از جبهه‌ها بسیج شده‌اند.';
  }
  if (festivalActive) {
    return 'خیابان‌ها غرق در نور و موسیقی جشن شهری است و روحیه مردم در اوج قرار دارد.';
  }
  if (weather === 'aurora') {
    return 'شفق کیهانی آسمان را روشن کرده و مردم با شگفتی و امید به آسمان می‌نگرند.';
  }
  if (weather === 'storm') {
    return 'طوفان شدید باعث خلوت شدن معابر و احتیاط بیشتر خانواده‌ها شده است.';
  }
  if (mood === 'celebrating') {
    return 'شادی و امید در سراسر شهر موج می‌زند و بازارها پررونق هستند.';
  }
  if (mood === 'anxious') {
    return 'زمزمه‌های نگرانی در میان مردم شنیده می‌شود و فعالیت‌ها محتاطانه است.';
  }
  if (mood === 'panicked') {
    return 'ترس و التهاب بر شهر حاکم شده و مردم خواستار اقدام فوری رهبران هستند.';
  }
  if (timeOfDay === 'night') {
    return 'شهر در آرامش شبانه فرو رفته و نگهبانان در حال گشت‌زنی هستند.';
  }
  return 'آسمان شهر آرام و مردم در حال کار روزمره هستند.';
}

function prependFeed(feed: string[], entryFa: string): string[] {
  const safeFeed = Array.isArray(feed) ? feed.filter((item) => typeof item === 'string' && item.trim().length > 0) : [];
  return [entryFa, ...safeFeed].slice(0, MAX_RECENT_FEED);
}

function buildChainedEventStage(
  chainKey: ActiveChainedEvent['chainKey'],
  stage: 1 | 2 | 3,
  seed: number
): ActiveChainedEvent {
  const safeSeed = normalizeSeed(seed);
  const eventId = `chain_${chainKey}_s${stage}_${safeSeed}`;

  if (chainKey === 'wartime_rally') {
    if (stage === 1) {
      return {
        id: eventId,
        chainKey,
        stage: 1,
        titleFa: 'فراخوان تدارکات دفاعی',
        descriptionFa: 'فرماندهان خط مقدم درخواست ارسال فوری آذوقه و تجهیزات برای تقویت سنگرها دارند.',
        choices: [
          {
            id: 'rally_s1_full_support',
            labelFa: 'ارسال کاروان کامل تدارکات',
            costGold: 30,
            costFood: 25,
            moraleDelta: 8,
            goldReward: 0,
            energyReward: 15,
            continuesChain: true,
          },
          {
            id: 'rally_s1_hold_reserves',
            labelFa: 'حفظ ذخایر داخل شهر',
            costGold: 0,
            costFood: 0,
            moraleDelta: -6,
            goldReward: 10,
            energyReward: 0,
            continuesChain: false,
          },
        ],
      };
    }
    if (stage === 2) {
      return {
        id: eventId,
        chainKey,
        stage: 2,
        titleFa: 'سخنرانی میدان مرکزی',
        descriptionFa: 'با رسیدن تدارکات، مردم در میدان شهر جمع شده‌اند تا پیام پایداری بشنوند.',
        choices: [
          {
            id: 'rally_s2_inspire',
            labelFa: 'برگزاری مراسم رژه و امیدبخشی',
            costGold: 20,
            costFood: 10,
            moraleDelta: 10,
            goldReward: 0,
            energyReward: 20,
            continuesChain: true,
          },
          {
            id: 'rally_s2_dismiss',
            labelFa: 'پراکنده کردن تجمع برای امنیت',
            costGold: 0,
            costFood: 0,
            moraleDelta: -4,
            goldReward: 0,
            energyReward: 5,
            continuesChain: false,
          },
        ],
      };
    }
    return {
      id: eventId,
      chainKey,
      stage: 3,
      titleFa: 'پیمان اتحاد آهنین',
      descriptionFa: 'روحیه شهروندان و سربازان به اوج رسیده و داوطلبان آماده تولید فوق‌العاده هستند.',
      choices: [
        {
          id: 'rally_s3_mobilize',
          labelFa: 'فعالسازی کارگاه‌های شبانه‌روزی',
          costGold: 15,
          costFood: 15,
          moraleDelta: 12,
          goldReward: 45,
          energyReward: 35,
          continuesChain: false,
        },
        {
          id: 'rally_s3_rest',
          labelFa: 'اعطای مرخصی و پاداش به خانواده‌ها',
          costGold: 10,
          costFood: 20,
          moraleDelta: 16,
          goldReward: 15,
          energyReward: 10,
          continuesChain: false,
        },
      ],
    };
  }

  if (chainKey === 'aurora_phenomenon') {
    if (stage === 1) {
      return {
        id: eventId,
        chainKey,
        stage: 1,
        titleFa: 'طنین شفق کیهانی',
        descriptionFa: 'امواج نورانی شفق در آسمان پدیدار شده و حسگرهای انرژی نوسانات غیرعادی ثبت می‌کنند.',
        choices: [
          {
            id: 'aurora_s1_research',
            labelFa: 'اعزام گروه پژوهشی به رصدخانه',
            costGold: 25,
            costFood: 10,
            moraleDelta: 6,
            goldReward: 0,
            energyReward: 20,
            continuesChain: true,
          },
          {
            id: 'aurora_s1_ignore',
            labelFa: 'تماشای عمومی بدون صرف بودجه',
            costGold: 0,
            costFood: 0,
            moraleDelta: 4,
            goldReward: 0,
            energyReward: 0,
            continuesChain: false,
          },
        ],
      };
    }
    if (stage === 2) {
      return {
        id: eventId,
        chainKey,
        stage: 2,
        titleFa: 'هم‌نوایی بلورهای اتر',
        descriptionFa: 'پژوهشگران راهی برای جذب تابش شفق در شبکه انرژی شهر یافته‌اند.',
        choices: [
          {
            id: 'aurora_s2_amplify',
            labelFa: 'تنظیم دکل‌های جذب انرژی',
            costGold: 20,
            costFood: 0,
            moraleDelta: 7,
            goldReward: 15,
            energyReward: 30,
            continuesChain: true,
          },
          {
            id: 'aurora_s2_safe_close',
            labelFa: 'ثبت داده‌ها و پایان آزمایش',
            costGold: 0,
            costFood: 0,
            moraleDelta: 3,
            goldReward: 20,
            energyReward: 10,
            continuesChain: false,
          },
        ],
      };
    }
    return {
      id: eventId,
      chainKey,
      stage: 3,
      titleFa: 'بارش ذرات نورانی',
      descriptionFa: 'شبکه انرژی در اوج ظرفیت قرار دارد و می‌توان این دستاورد را به جشن یا ذخیره استراتژیک تبدیل کرد.',
      choices: [
        {
          id: 'aurora_s3_harvest',
          labelFa: 'ذخیره حداکثری در خزانه و باتری‌ها',
          costGold: 10,
          costFood: 0,
          moraleDelta: 8,
          goldReward: 40,
          energyReward: 50,
          continuesChain: false,
        },
        {
          id: 'aurora_s3_illuminate',
          labelFa: 'نورپردازی کیهانی در سراسر شهر',
          costGold: 0,
          costFood: 10,
          moraleDelta: 15,
          goldReward: 20,
          energyReward: 25,
          continuesChain: false,
        },
      ],
    };
  }

  // harvest_festival
  if (stage === 1) {
    return {
      id: eventId,
      chainKey: 'harvest_festival',
      stage: 1,
      titleFa: 'کاروان برداشت بزرگ',
      descriptionFa: 'کشاورزان با محصولاتی فراتر از انتظار به دروازه‌های شهر رسیده‌اند و پیشنهاد برپایی بازارچه فصلی دارند.',
      choices: [
        {
          id: 'harvest_s1_sponsor',
          labelFa: 'حمایت مالی از غرفه‌های محلی',
          costGold: 20,
          costFood: 15,
          moraleDelta: 7,
          goldReward: 15,
          energyReward: 5,
          continuesChain: true,
        },
        {
          id: 'harvest_s1_tax',
          labelFa: 'دریافت عوارض فوری و بستن پرونده',
          costGold: 0,
          costFood: 0,
          moraleDelta: -4,
          goldReward: 25,
          energyReward: 0,
          continuesChain: false,
        },
      ],
    };
  }
  if (stage === 2) {
    return {
      id: eventId,
      chainKey: 'harvest_festival',
      stage: 2,
      titleFa: 'رقابت آشپزان و صنعتگران',
      descriptionFa: 'بازارچه فصلی رونق گرفته و اصناف خواستار برگزاری مسابقه بزرگ مهارت هستند.',
      choices: [
        {
          id: 'harvest_s2_feast',
          labelFa: 'تأمین مواد اولیه ضیافت همگانی',
          costGold: 15,
          costFood: 20,
          moraleDelta: 9,
          goldReward: 20,
          energyReward: 10,
          continuesChain: true,
        },
        {
          id: 'harvest_s2_modest',
          labelFa: 'اهدا جوایز نمادین و پایان مراسم',
          costGold: 5,
          costFood: 0,
          moraleDelta: 3,
          goldReward: 15,
          energyReward: 0,
          continuesChain: false,
        },
      ],
    };
  }
  return {
    id: eventId,
    chainKey: 'harvest_festival',
    stage: 3,
    titleFa: 'شب شکرگزاری و رونق',
    descriptionFa: 'جشنواره برداشت به اوج خود رسیده و بازرگانان آماده امضای قراردادهای پرمنفعت هستند.',
    choices: [
      {
        id: 'harvest_s3_trade_pact',
        labelFa: 'عقد پیمان تجاری با کاروان‌ها',
        costGold: 10,
        costFood: 10,
        moraleDelta: 10,
        goldReward: 55,
        energyReward: 20,
        continuesChain: false,
      },
      {
        id: 'harvest_s3_charity',
        labelFa: 'توزیع رایگان آذوقه میان خانواده‌ها',
        costGold: 0,
        costFood: 25,
        moraleDelta: 16,
        goldReward: 20,
        energyReward: 15,
        continuesChain: false,
      },
    ],
  };
}

export function createInitialDynamicWorldState(): DynamicWorldState {
  return {
    timeOfDay: 'day',
    weather: 'clear',
    moraleScore: 72,
    citizenMood: 'content',
    reactionSummaryFa: 'آسمان شهر آرام و مردم در حال کار روزمره هستند.',
    festivalTicksRemaining: 0,
    activeEvent: null,
    recentFeedFa: ['آسمان شهر آرام و مردم در حال کار روزمره هستند.'],
  };
}

export function advanceDayNightAndWeather(
  state: DynamicWorldState,
  seed: number
): DynamicWorldState {
  const safeSeed = normalizeSeed(seed);
  const currentIdx = TIME_ORDER.indexOf(state.timeOfDay);
  const nextTimeOfDay = TIME_ORDER[(currentIdx >= 0 ? currentIdx + 1 : 1) % TIME_ORDER.length];

  const weatherIndex = (safeSeed * 7 + TIME_ORDER.indexOf(nextTimeOfDay) * 3) % WEATHER_POOL.length;
  const nextWeather = WEATHER_POOL[weatherIndex];

  const currentFestivalTicks = sanitizeNonNegative(state.festivalTicksRemaining, 0);
  const nextFestivalTicks = currentFestivalTicks > 0 ? currentFestivalTicks - 1 : 0;

  const weatherLabelFa: Record<WeatherCondition, string> = {
    clear: 'آفتابی و صاف',
    rain: 'بارانی',
    storm: 'طوفانی',
    aurora: 'شفق کیهانی',
  };
  const timeLabelFa: Record<TimeOfDay, string> = {
    dawn: 'سپیده‌دم',
    day: 'روز',
    dusk: 'غروب',
    night: 'شب',
  };

  const entryFa = `چرخه به «${timeLabelFa[nextTimeOfDay]}» تغییر یافت؛ وضعیت هوا: ${weatherLabelFa[nextWeather]}.`;

  return {
    ...state,
    timeOfDay: nextTimeOfDay,
    weather: nextWeather,
    moraleScore: clampMorale(state.moraleScore),
    festivalTicksRemaining: nextFestivalTicks,
    recentFeedFa: prependFeed(state.recentFeedFa, entryFa),
  };
}

export function evaluateCitizenReaction(
  state: DynamicWorldState,
  context: WorldContextInput
): DynamicWorldState {
  const safeContext: WorldContextInput = {
    atWar: Boolean(context?.atWar),
    activeCrisis: Boolean(context?.activeCrisis),
  };

  let delta = 0;

  if (safeContext.atWar) {
    delta -= 12;
  }
  if (safeContext.activeCrisis) {
    delta -= 15;
  }

  const festivalTicks = sanitizeNonNegative(state.festivalTicksRemaining, 0);
  if (festivalTicks > 0) {
    delta += 10;
  }

  if (state.weather === 'storm') {
    delta -= 6;
  } else if (state.weather === 'aurora') {
    delta += 8;
  } else if (state.weather === 'clear') {
    delta += 2;
  }

  if (state.timeOfDay === 'dawn' || state.timeOfDay === 'day') {
    delta += 1;
  } else if (state.timeOfDay === 'night' && (safeContext.atWar || safeContext.activeCrisis)) {
    delta -= 3;
  }

  const baseMorale = clampMorale(state.moraleScore);
  const nextMorale = clampMorale(baseMorale + delta);
  const nextMood = deriveCitizenMood(nextMorale);
  const summaryFa = buildReactionSummaryFa(
    nextMood,
    state.timeOfDay,
    state.weather,
    festivalTicks > 0,
    safeContext
  );

  return {
    ...state,
    moraleScore: nextMorale,
    citizenMood: nextMood,
    festivalTicksRemaining: festivalTicks,
    reactionSummaryFa: summaryFa,
    recentFeedFa: prependFeed(state.recentFeedFa, summaryFa),
  };
}

export function triggerChainedEvent(
  state: DynamicWorldState,
  seed: number,
  context: WorldContextInput
): DynamicWorldState {
  if (state.activeEvent !== null) {
    return {
      ...state,
      moraleScore: clampMorale(state.moraleScore),
      festivalTicksRemaining: sanitizeNonNegative(state.festivalTicksRemaining, 0),
    };
  }

  const safeSeed = normalizeSeed(seed);
  const safeContext: WorldContextInput = {
    atWar: Boolean(context?.atWar),
    activeCrisis: Boolean(context?.activeCrisis),
  };

  let chainKey: ActiveChainedEvent['chainKey'];
  if (safeContext.atWar || safeContext.activeCrisis) {
    chainKey = 'wartime_rally';
  } else if (state.weather === 'aurora' || safeSeed % 2 === 1) {
    chainKey = 'aurora_phenomenon';
  } else {
    chainKey = 'harvest_festival';
  }

  const spawnedEvent = buildChainedEventStage(chainKey, 1, safeSeed);
  const feedEntry = `رویداد زنجیره‌ای جدید آغاز شد: «${spawnedEvent.titleFa}» (مرحله ۱ از ۳).`;

  return {
    ...state,
    moraleScore: clampMorale(state.moraleScore),
    festivalTicksRemaining: sanitizeNonNegative(state.festivalTicksRemaining, 0),
    activeEvent: spawnedEvent,
    recentFeedFa: prependFeed(state.recentFeedFa, feedEntry),
  };
}

export function resolveEventChoice(
  state: DynamicWorldState,
  choiceId: string,
  resources: DynamicResourceBag
): {
  success: boolean;
  updatedState: DynamicWorldState;
  updatedResources: DynamicResourceBag;
  reasonFa: string;
} {
  const safeResources = sanitizeResourceBag(resources);

  if (!state.activeEvent) {
    return {
      success: false,
      updatedState: state,
      updatedResources: safeResources,
      reasonFa: 'هیچ رویداد فعالی برای تصمیم‌گیری وجود ندارد.',
    };
  }

  const choice = state.activeEvent.choices.find((c) => c.id === choiceId);
  if (!choice) {
    return {
      success: false,
      updatedState: state,
      updatedResources: safeResources,
      reasonFa: 'گزینه انتخاب‌شده معتبر نیست.',
    };
  }

  const costGold = sanitizeNonNegative(choice.costGold, 0);
  const costFood = sanitizeNonNegative(choice.costFood, 0);

  if (safeResources.gold < costGold || safeResources.food < costFood) {
    return {
      success: false,
      updatedState: state,
      updatedResources: safeResources,
      reasonFa: 'منابع کافی (طلا یا غذا) برای اجرای این تصمیم وجود ندارد.',
    };
  }

  const goldReward = sanitizeNonNegative(choice.goldReward, 0);
  const energyReward = sanitizeNonNegative(choice.energyReward, 0);

  const updatedResources: DynamicResourceBag = {
    ...safeResources,
    gold: sanitizeNonNegative(safeResources.gold - costGold + goldReward, 0),
    food: sanitizeNonNegative(safeResources.food - costFood, 0),
    energy: sanitizeNonNegative(safeResources.energy + energyReward, 0),
  };

  const nextMorale = clampMorale(clampMorale(state.moraleScore) + choice.moraleDelta);
  const nextMood = deriveCitizenMood(nextMorale);

  const currentStage = state.activeEvent.stage;
  let nextActiveEvent: ActiveChainedEvent | null = null;
  let feedSummaryFa: string;

  if (choice.continuesChain && currentStage < 3) {
    const nextStage = (currentStage + 1) as 2 | 3;
    nextActiveEvent = buildChainedEventStage(
      state.activeEvent.chainKey,
      nextStage,
      nextMorale + nextStage * 13
    );
    feedSummaryFa = `تصمیم «${choice.labelFa}» اجرا شد و رویداد به مرحله ${nextStage} («${nextActiveEvent.titleFa}») رسید.`;
  } else {
    nextActiveEvent = null;
    feedSummaryFa = `زنجیره رویداد «${state.activeEvent.titleFa}» با انتخاب «${choice.labelFa}» با موفقیت پایان یافت.`;
  }

  const updatedState: DynamicWorldState = {
    ...state,
    moraleScore: nextMorale,
    citizenMood: nextMood,
    reactionSummaryFa: feedSummaryFa,
    activeEvent: nextActiveEvent,
    recentFeedFa: prependFeed(state.recentFeedFa, feedSummaryFa),
  };

  return {
    success: true,
    updatedState,
    updatedResources,
    reasonFa: feedSummaryFa,
  };
}

export function hostCityFestival(
  state: DynamicWorldState,
  resources: DynamicResourceBag
): {
  success: boolean;
  updatedState: DynamicWorldState;
  updatedResources: DynamicResourceBag;
  reasonFa: string;
} {
  const safeResources = sanitizeResourceBag(resources);

  if (safeResources.food < FESTIVAL_COST_FOOD || safeResources.gold < FESTIVAL_COST_GOLD) {
    return {
      success: false,
      updatedState: state,
      updatedResources: safeResources,
      reasonFa: 'منابع کافی برای برگزاری جشن شهری وجود ندارد (نیاز به ۴۰ غذا و ۶۰ طلا).',
    };
  }

  const updatedResources: DynamicResourceBag = {
    ...safeResources,
    food: sanitizeNonNegative(safeResources.food - FESTIVAL_COST_FOOD, 0),
    gold: sanitizeNonNegative(safeResources.gold - FESTIVAL_COST_GOLD, 0),
  };

  const nextMorale = clampMorale(clampMorale(state.moraleScore) + FESTIVAL_MORALE_BOOST);
  const nextMood = deriveCitizenMood(nextMorale);
  const summaryFa = 'جشن بزرگ شهری آغاز شد! مردم در خیابان‌ها پایکوبی می‌کنند و روحیه عمومی اوج گرفته است.';

  const updatedState: DynamicWorldState = {
    ...state,
    moraleScore: nextMorale,
    citizenMood: nextMood,
    festivalTicksRemaining: FESTIVAL_DURATION_TICKS,
    reactionSummaryFa: summaryFa,
    recentFeedFa: prependFeed(state.recentFeedFa, summaryFa),
  };

  return {
    success: true,
    updatedState,
    updatedResources,
    reasonFa: summaryFa,
  };
}
