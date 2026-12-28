export interface HotelRestPackage {
  id: 'common_room' | 'warm_suite' | 'royal_chamber';
  titleFa: string;
  shortEffectFa: string;
  goldCost: number;
  energyRestore: number;
  moraleBoostPct: number;
}

export interface RareTravelerSpec {
  id: string;
  nameFa: string;
  titleFa: string;
  giftDescFa: string;
  goldCost: number;
  rewardType: 'wisdom' | 'mana_stone' | 'army_power';
  rewardAmount: number;
}

export interface DungeonRumorSpec {
  id: string;
  titleFa: string;
  hintFa: string;
  secretBossNameFa: string;
  goldCost: number;
  bonusLootPct: number;
}

export interface CityHotelState {
  discoveredRumorIds: string[];
  greetedTravelerIds: string[];
  lastRestGameDay: number;
}

function safeFinite(value: unknown, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function safeNonNegativeInt(value: unknown, fallback: number): number {
  const finite = safeFinite(value, fallback);
  return Math.max(0, Math.floor(finite));
}

function clampCityLevel(cityLevel: number): number {
  const level = safeNonNegativeInt(cityLevel, 1);
  return Math.max(1, Math.min(20, level));
}

interface RareTravelerTemplate {
  id: string;
  nameFa: string;
  titleFa: string;
  rewardType: 'wisdom' | 'mana_stone' | 'army_power';
  baseGoldCost: number;
  baseRewardAmount: number;
  rewardStepPerLevel: number;
}

// Ordered so any 3 consecutive travelers span all 3 reward types.
const RARE_TRAVELER_POOL: readonly RareTravelerTemplate[] = [
  {
    id: 'traveler_wandering_alchemist',
    nameFa: 'کیمیاگر سیار',
    titleFa: 'استاد تقطیر گوهر مانا',
    rewardType: 'mana_stone',
    baseGoldCost: 85,
    baseRewardAmount: 2,
    rewardStepPerLevel: 0.4,
  },
  {
    id: 'traveler_sword_master',
    nameFa: 'استاد شمشیرزن',
    titleFa: 'آموزگار فنون نبرد کهن',
    rewardType: 'army_power',
    baseGoldCost: 110,
    baseRewardAmount: 25,
    rewardStepPerLevel: 8,
  },
  {
    id: 'traveler_cosmic_chronicler',
    nameFa: 'تاریخ‌نگار کیهانی',
    titleFa: 'راوی کتیبه‌های فراموش‌شده',
    rewardType: 'wisdom',
    baseGoldCost: 95,
    baseRewardAmount: 30,
    rewardStepPerLevel: 10,
  },
  {
    id: 'traveler_crystal_forger',
    nameFa: 'تراشنده بلورهای شب',
    titleFa: 'جوینده رگه‌های مانا',
    rewardType: 'mana_stone',
    baseGoldCost: 130,
    baseRewardAmount: 3,
    rewardStepPerLevel: 0.5,
  },
  {
    id: 'traveler_shadow_tactician',
    nameFa: 'راهبرددان سایه‌ها',
    titleFa: 'فرمانده پیشین دژ شمالی',
    rewardType: 'army_power',
    baseGoldCost: 145,
    baseRewardAmount: 35,
    rewardStepPerLevel: 10,
  },
  {
    id: 'traveler_astral_sage',
    nameFa: 'حکیم ستاره‌شناس',
    titleFa: 'نگهبان اسرار افلاک',
    rewardType: 'wisdom',
    baseGoldCost: 125,
    baseRewardAmount: 40,
    rewardStepPerLevel: 12,
  },
];

interface DungeonRumorTemplate {
  id: string;
  titleFa: string;
  hintFa: string;
  secretBossNameFa: string;
  baseGoldCost: number;
  baseBonusLootPct: number;
}

const DUNGEON_RUMOR_POOL: readonly DungeonRumorTemplate[] = [
  {
    id: 'rumor_sunken_vault',
    titleFa: 'شایعه خزانه غرق‌شده',
    hintFa: 'پشت آبشار تالار سوم، دریچه مخفی به اتاق گنج و لانه نگهبان سنگی باز می‌شود.',
    secretBossNameFa: 'گولم مرجانی اعماق',
    baseGoldCost: 60,
    baseBonusLootPct: 18,
  },
  {
    id: 'rumor_ember_catacomb',
    titleFa: 'نقشه دخمه خاکستر',
    hintFa: 'مشعل‌های خاموش راهرو غربی را به ترتیب روشن کنید تا مهر باس آتشین بشکند.',
    secretBossNameFa: 'ققنوس خاکسترپوش',
    baseGoldCost: 80,
    baseBonusLootPct: 24,
  },
  {
    id: 'rumor_whispering_crypt',
    titleFa: 'زمزمه سرداب فراموشی',
    hintFa: 'با حمل یک سنگ مانا، توهم دیوار شمالی محو شده و غنیمت باستانی آشکار می‌شود.',
    secretBossNameFa: 'شوالیه بی‌نام سایه',
    baseGoldCost: 95,
    baseBonusLootPct: 28,
  },
  {
    id: 'rumor_obsidian_rift',
    titleFa: 'شکاف ابسیدین پنهان',
    hintFa: 'در طبقه پایانی سیاه‌چال، پیش از شکستن کریستال مرکزی، محافظان جانبی را مهار کنید.',
    secretBossNameFa: 'نگهبان شکاف ابسیدین',
    baseGoldCost: 115,
    baseBonusLootPct: 32,
  },
  {
    id: 'rumor_frozen_sanctum',
    titleFa: 'محراب یخ‌زده کهن',
    hintFa: 'آتش‌پاره‌های گوشه تالار یخ را ذوب کرده و صندوقچه مخفی فرمانروا را نمایان می‌سازند.',
    secretBossNameFa: 'اژدهای بلورین یخبندان',
    baseGoldCost: 130,
    baseBonusLootPct: 35,
  },
  {
    id: 'rumor_astral_labyrinth',
    titleFa: 'هزارتوی ستارگان گمشده',
    hintFa: 'سایه ستون میانی مسیر کوتاه به محفظه گنج و حاکم کیهانی سیاه‌چال را نشان می‌دهد.',
    secretBossNameFa: 'طالع‌بین تاریکی کیهانی',
    baseGoldCost: 150,
    baseBonusLootPct: 40,
  },
];

function formatTravelerGiftDesc(
  rewardType: RareTravelerSpec['rewardType'],
  rewardAmount: number
): string {
  switch (rewardType) {
    case 'mana_stone':
      return `+${rewardAmount} سنگ مانا خالص`;
    case 'army_power':
      return `+${rewardAmount} قدرت ارتش و نبرد`;
    case 'wisdom':
      return `+${rewardAmount} امتیاز خرد و دانش`;
  }
}

export function createDefaultCityHotelState(): CityHotelState {
  return {
    discoveredRumorIds: [],
    greetedTravelerIds: [],
    lastRestGameDay: 0,
  };
}

export function getHotelRestPackages(cityLevel: number): readonly HotelRestPackage[] {
  const level = clampCityLevel(cityLevel);
  const tierOffset = level - 1;

  const commonCost = Math.max(15, Math.round(30 + tierOffset * 6));
  const commonEnergy = Math.min(100, 35 + Math.floor(tierOffset * 2));
  const commonMorale = Math.min(25, 8 + Math.floor(tierOffset * 0.8));

  const warmCost = Math.max(40, Math.round(75 + tierOffset * 14));
  const warmEnergy = Math.min(140, 70 + Math.floor(tierOffset * 3));
  const warmMorale = Math.min(45, 18 + Math.floor(tierOffset * 1.4));

  const royalCost = Math.max(90, Math.round(160 + tierOffset * 28));
  const royalEnergy = Math.min(200, 120 + Math.floor(tierOffset * 5));
  const royalMorale = Math.min(75, 32 + Math.floor(tierOffset * 2.2));

  return [
    {
      id: 'common_room',
      titleFa: 'اتاق ساده',
      shortEffectFa: `بازیابی ${commonEnergy} انرژی و +${commonMorale}٪ روحیه`,
      goldCost: commonCost,
      energyRestore: commonEnergy,
      moraleBoostPct: commonMorale,
    },
    {
      id: 'warm_suite',
      titleFa: 'سوئیت گرم',
      shortEffectFa: `بازیابی ${warmEnergy} انرژی و +${warmMorale}٪ روحیه`,
      goldCost: warmCost,
      energyRestore: warmEnergy,
      moraleBoostPct: warmMorale,
    },
    {
      id: 'royal_chamber',
      titleFa: 'تالار شاهانه',
      shortEffectFa: `بازیابی ${royalEnergy} انرژی و +${royalMorale}٪ روحیه`,
      goldCost: royalCost,
      energyRestore: royalEnergy,
      moraleBoostPct: royalMorale,
    },
  ];
}

export function getHotelRareTravelers(
  cityLevel: number,
  currentGameDay: number
): readonly RareTravelerSpec[] {
  const level = clampCityLevel(cityLevel);
  const day = safeNonNegativeInt(currentGameDay, 1);
  const poolSize = RARE_TRAVELER_POOL.length;
  const startIndex = (day + level * 2) % poolSize;
  const tierOffset = level - 1;

  const selected: RareTravelerSpec[] = [];
  for (let i = 0; i < 3; i++) {
    const tpl = RARE_TRAVELER_POOL[(startIndex + i) % poolSize];
    const goldCost = Math.max(20, Math.round(tpl.baseGoldCost + tierOffset * 15));
    const rewardAmount = Math.max(
      1,
      Math.floor(tpl.baseRewardAmount + tierOffset * tpl.rewardStepPerLevel)
    );
    selected.push({
      id: tpl.id,
      nameFa: tpl.nameFa,
      titleFa: tpl.titleFa,
      giftDescFa: formatTravelerGiftDesc(tpl.rewardType, rewardAmount),
      goldCost,
      rewardType: tpl.rewardType,
      rewardAmount,
    });
  }

  return selected;
}

export function getHotelDungeonRumors(
  cityLevel: number,
  currentGameDay: number
): readonly DungeonRumorSpec[] {
  const level = clampCityLevel(cityLevel);
  const day = safeNonNegativeInt(currentGameDay, 1);
  const poolSize = DUNGEON_RUMOR_POOL.length;
  const startIndex = (day * 2 + level) % poolSize;
  const tierOffset = level - 1;

  const selected: DungeonRumorSpec[] = [];
  for (let i = 0; i < 3; i++) {
    const tpl = DUNGEON_RUMOR_POOL[(startIndex + i) % poolSize];
    const goldCost = Math.max(20, Math.round(tpl.baseGoldCost + tierOffset * 12));
    const bonusLootPct = Math.min(80, Math.round(tpl.baseBonusLootPct + tierOffset * 2));
    selected.push({
      id: tpl.id,
      titleFa: tpl.titleFa,
      hintFa: tpl.hintFa,
      secretBossNameFa: tpl.secretBossNameFa,
      goldCost,
      bonusLootPct,
    });
  }

  return selected;
}

export interface HotelRestEnergyContext {
  readonly battleEnergy?: number;
  readonly maxBattleEnergy?: number;
  readonly planetEnergy?: number;
  readonly planetEnergyCap?: number;
  readonly moralePct?: number;
}

export type HotelRestAvailabilityReason =
  | 'ok'
  | 'insufficient_gold'
  | 'already_full'
  | 'invalid';

export interface HotelRestAvailabilityResult {
  readonly allowed: boolean;
  readonly reason: HotelRestAvailabilityReason;
  readonly energyAlreadyFull: boolean;
  readonly moraleAlreadyFull: boolean;
  readonly messageFa: string;
}

function formatFaInt(value: number): string {
  return Math.max(0, Math.floor(safeFinite(value, 0))).toLocaleString('fa-IR');
}

export function evaluateHotelRestAvailability(
  pkg: HotelRestPackage,
  currentGold: number,
  energyContext?: HotelRestEnergyContext,
): HotelRestAvailabilityResult {
  if (
    !pkg ||
    !pkg.id ||
    !Number.isFinite(currentGold) ||
    !Number.isFinite(pkg.goldCost) ||
    !Number.isFinite(pkg.energyRestore) ||
    !Number.isFinite(pkg.moraleBoostPct)
  ) {
    return {
      allowed: false,
      reason: 'invalid',
      energyAlreadyFull: false,
      moraleAlreadyFull: false,
      messageFa: 'مقادیر مالی یا اقامتی نامعتبر است.',
    };
  }

  const safeGold = safeNonNegativeInt(currentGold, 0);
  const goldCost = safeNonNegativeInt(pkg.goldCost, 0);

  if (safeGold < goldCost) {
    return {
      allowed: false,
      reason: 'insufficient_gold',
      energyAlreadyFull: false,
      moraleAlreadyFull: false,
      messageFa: `سکه طلای کافی برای «${pkg.titleFa}» ندارید (نیاز: ${formatFaInt(goldCost)} طلا، موجودی: ${formatFaInt(safeGold)} طلا).`,
    };
  }

  const hasBattleCap =
    energyContext !== undefined &&
    Number.isFinite(energyContext.battleEnergy) &&
    Number.isFinite(energyContext.maxBattleEnergy) &&
    (energyContext.maxBattleEnergy as number) > 0;
  const battleFull = hasBattleCap
    ? (energyContext!.battleEnergy as number) >= (energyContext!.maxBattleEnergy as number)
    : null;

  const hasPlanetCap =
    energyContext !== undefined &&
    Number.isFinite(energyContext.planetEnergy) &&
    Number.isFinite(energyContext.planetEnergyCap) &&
    (energyContext.planetEnergyCap as number) > 0;
  const planetFull = hasPlanetCap
    ? (energyContext!.planetEnergy as number) >= (energyContext!.planetEnergyCap as number)
    : null;

  const energyAlreadyFull =
    battleFull === null && planetFull === null
      ? false
      : (battleFull ?? true) && (planetFull ?? true);

  const hasMorale =
    energyContext !== undefined && Number.isFinite(energyContext.moralePct);
  const moraleAlreadyFull = hasMorale
    ? (energyContext!.moralePct as number) >= 100
    : false;

  if (energyAlreadyFull && moraleAlreadyFull) {
    return {
      allowed: false,
      reason: 'already_full',
      energyAlreadyFull: true,
      moraleAlreadyFull: true,
      messageFa: 'انرژی و روحیه شما هم‌اکنون کامل است؛ نیازی به اقامت در هتل نیست.',
    };
  }

  return {
    allowed: true,
    reason: 'ok',
    energyAlreadyFull,
    moraleAlreadyFull,
    messageFa: '',
  };
}

export function applyHotelRest(
  state: CityHotelState,
  pkg: HotelRestPackage,
  currentGold: number,
  currentGameDay: number,
  energyContext?: HotelRestEnergyContext,
): {
  ok: boolean;
  reason: HotelRestAvailabilityReason;
  nextState: CityHotelState;
  nextGold: number;
  energyGained: number;
  moraleBoostPct: number;
  messageFa: string;
} {
  const normalizedState: CityHotelState = {
    discoveredRumorIds: Array.isArray(state?.discoveredRumorIds)
      ? [...state.discoveredRumorIds]
      : [],
    greetedTravelerIds: Array.isArray(state?.greetedTravelerIds)
      ? [...state.greetedTravelerIds]
      : [],
    lastRestGameDay: safeNonNegativeInt(state?.lastRestGameDay, 0),
  };

  const safeGold = safeNonNegativeInt(currentGold, 0);
  const safeDay = Math.max(1, safeNonNegativeInt(currentGameDay, 1));

  if (!pkg || !pkg.id) {
    return {
      ok: false,
      reason: 'invalid',
      nextState: normalizedState,
      nextGold: safeGold,
      energyGained: 0,
      moraleBoostPct: 0,
      messageFa: 'بسته اقامت انتخاب‌شده معتبر نیست.',
    };
  }

  const availability = evaluateHotelRestAvailability(
    pkg,
    currentGold,
    energyContext,
  );
  if (!availability.allowed) {
    return {
      ok: false,
      reason: availability.reason,
      nextState: normalizedState,
      nextGold: safeGold,
      energyGained: 0,
      moraleBoostPct: 0,
      messageFa: availability.messageFa,
    };
  }

  const goldCost = safeNonNegativeInt(pkg.goldCost, 0);
  const energyRestore = safeNonNegativeInt(pkg.energyRestore, 0);
  const moraleBoostPct = safeNonNegativeInt(pkg.moraleBoostPct, 0);

  const nextGold = Math.max(0, safeGold - goldCost);
  const nextState: CityHotelState = {
    ...normalizedState,
    lastRestGameDay: safeDay,
  };

  const messageFa = availability.energyAlreadyFull
    ? `اقامت در «${pkg.titleFa}» انجام شد (${formatFaInt(goldCost)} طلا کسر شد). انرژی شما پیش‌تر پر بود و +${formatFaInt(moraleBoostPct)}٪ روحیه افزایش یافت.`
    : `اقامت در «${pkg.titleFa}» انجام شد (${formatFaInt(goldCost)} طلا کسر شد، +${formatFaInt(energyRestore)} انرژی و +${formatFaInt(moraleBoostPct)}٪ روحیه).`;

  return {
    ok: true,
    reason: 'ok',
    nextState,
    nextGold,
    energyGained: availability.energyAlreadyFull ? 0 : energyRestore,
    moraleBoostPct,
    messageFa,
  };
}

