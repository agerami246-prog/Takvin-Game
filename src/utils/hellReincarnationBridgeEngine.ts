export type HellSoulPenanceTier = 'ash_penance' | 'ember_trial' | 'abyssal_redemption';

export interface TrappedHellSoul {
  soulId: string;
  layerNumber: number;
  nameFa: string;
  sinSummaryFa: string;
  karmaDebt: number;
  penanceTier: HellSoulPenanceTier;
  rescueEssenceReward: number;
  heroPowerBoon: number;
}

export interface HellRescueOutcome {
  soulId: string;
  rescuedFromLayer: number;
  redeemedTitleFa: string;
  returnedToReincarnation: boolean;
  soulEssenceGained: number;
  karmaPurified: number;
  messageFa: string;
}

const MIN_HELL_LAYER = 1;
const MAX_HELL_LAYER = 8;

const TRAPPED_HELL_SOULS: readonly TrappedHellSoul[] = [
  {
    soulId: 'hell_soul_l1_ash_commander',
    layerNumber: 1,
    nameFa: 'سردار پشیمان خاکستر',
    sinSummaryFa: 'پیمان‌شکنی در آستانه دروازه نخست و رها کردن هم‌رزمان در مه گوگرد',
    karmaDebt: -25,
    penanceTier: 'ash_penance',
    rescueEssenceReward: 12,
    heroPowerBoon: 2,
  },
  {
    soulId: 'hell_soul_l2_molten_smith',
    layerNumber: 2,
    nameFa: 'آهنگر توبه‌کار کوره‌های مذاب',
    sinSummaryFa: 'ساخت سلاح‌های نفرین‌شده از طمع و برافروختن آتش جنگ در دره‌های باستان',
    karmaDebt: -35,
    penanceTier: 'ash_penance',
    rescueEssenceReward: 16,
    heroPowerBoon: 3,
  },
  {
    soulId: 'hell_soul_l3_crimson_oracle',
    layerNumber: 3,
    nameFa: 'کاهن گمشده رودخانه ارغوانی',
    sinSummaryFa: 'افشای اسرار ممنوعه برزخ و فریب دادن ارواح سرگشته در مه بنفش',
    karmaDebt: -45,
    penanceTier: 'ash_penance',
    rescueEssenceReward: 21,
    heroPowerBoon: 4,
  },
  {
    soulId: 'hell_soul_l4_charred_chronicler',
    layerNumber: 4,
    nameFa: 'راوی اسیر بیشه سوخته',
    sinSummaryFa: 'حسادت و دسیسه‌چینی که باغ مقدس فانیان را به بیشه‌ای ذغال‌شده بدل کرد',
    karmaDebt: -55,
    penanceTier: 'ember_trial',
    rescueEssenceReward: 26,
    heroPowerBoon: 6,
  },
  {
    soulId: 'hell_soul_l5_chained_monarch',
    layerNumber: 5,
    nameFa: 'شهریار در بند زنجیرهای ابدی',
    sinSummaryFa: 'ستمگری بر زیردستان و به بند کشیدن بی‌گناهان در سیاهچال‌های تاریک',
    karmaDebt: -65,
    penanceTier: 'ember_trial',
    rescueEssenceReward: 32,
    heroPowerBoon: 7,
  },
  {
    soulId: 'hell_soul_l6_storm_vanguard',
    layerNumber: 6,
    nameFa: 'پهلوان آرمیده در طوفان سایه',
    sinSummaryFa: 'سوگند به نبرد بی‌پایان و برانگیختن کینه‌ای که طوفان سایه را گشود',
    karmaDebt: -75,
    penanceTier: 'ember_trial',
    rescueEssenceReward: 38,
    heroPowerBoon: 9,
  },
  {
    soulId: 'hell_soul_l7_obsidian_knight',
    layerNumber: 7,
    nameFa: 'شوالیه پیمان‌فروش قلعه ابسیدین',
    sinSummaryFa: 'فروختن سوگند وفاداری به گارد سلطنتی دوزخ به بهای جاودانگی دروغین',
    karmaDebt: -85,
    penanceTier: 'abyssal_redemption',
    rescueEssenceReward: 44,
    heroPowerBoon: 10,
  },
  {
    soulId: 'hell_soul_l8_fallen_architect',
    layerNumber: 8,
    nameFa: 'معمار سقوط‌کرده تختگاه تاریکی',
    sinSummaryFa: 'طغیان علیه توازن آفرینش و بنا کردن ستون‌های پیمان‌خون در قلب دوزخ',
    karmaDebt: -95,
    penanceTier: 'abyssal_redemption',
    rescueEssenceReward: 50,
    heroPowerBoon: 12,
  },
] as const;

function normalizeHellLayerNumber(layerNumber: number): number {
  const safe = Number.isFinite(layerNumber) ? Math.floor(layerNumber) : MIN_HELL_LAYER;
  return Math.max(MIN_HELL_LAYER, Math.min(MAX_HELL_LAYER, safe));
}

function getRedeemedTitleForTier(
  tier: HellSoulPenanceTier,
  architectWillUsed: boolean,
  isLayerCleared: boolean,
): string {
  const suffix = architectWillUsed && !isLayerCleared ? ' (با اراده معمار)' : '';

  switch (tier) {
    case 'ash_penance':
      return `روح آمرزیده‌شده از خاکستر${suffix}`;
    case 'ember_trial':
      return `روح تطهیرشده از آزمون اخگر${suffix}`;
    case 'abyssal_redemption':
      return `روح رستگارشده از ژرفای هاویه${suffix}`;
  }
}

export function getTrappedSoulForHellLayer(layerNumber: number): TrappedHellSoul {
  const normalizedLayer = normalizeHellLayerNumber(layerNumber);
  const soul = TRAPPED_HELL_SOULS[normalizedLayer - 1] ?? TRAPPED_HELL_SOULS[0];
  return { ...soul };
}

export function resolveHellSoulRescue(params: {
  layerNumber: number;
  isLayerCleared: boolean;
  architectWillUsed: boolean;
}): HellRescueOutcome {
  const soul = getTrappedSoulForHellLayer(params.layerNumber);
  const isLayerCleared = Boolean(params.isLayerCleared);
  const architectWillUsed = Boolean(params.architectWillUsed);

  if (isLayerCleared || architectWillUsed) {
    const karmaPurified = Number.isFinite(soul.karmaDebt) ? Math.abs(soul.karmaDebt) : 0;
    const soulEssenceGained = Number.isFinite(soul.rescueEssenceReward)
      ? Math.max(0, soul.rescueEssenceReward)
      : 0;

    return {
      soulId: soul.soulId,
      rescuedFromLayer: soul.layerNumber,
      redeemedTitleFa: getRedeemedTitleForTier(soul.penanceTier, architectWillUsed, isLayerCleared),
      returnedToReincarnation: true,
      soulEssenceGained,
      karmaPurified,
      messageFa: `✨ روح از طبقه ${soul.layerNumber} آزاد شد و به پل فراموشی بازگشت (+${soulEssenceGained} گوهر روح)`,
    };
  }

  return {
    soulId: soul.soulId,
    rescuedFromLayer: soul.layerNumber,
    redeemedTitleFa: 'روح هنوز در بند دوزخ',
    returnedToReincarnation: false,
    soulEssenceGained: 0,
    karmaPurified: 0,
    messageFa: 'ابتدا باس این طبقه را شکست دهید یا از اراده معمار استفاده کنید',
  };
}
