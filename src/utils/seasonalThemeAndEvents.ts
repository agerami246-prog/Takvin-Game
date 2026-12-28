import type { GameSeasonId } from './gameCalendarTimeEngine';

export type SeasonalParticleKind = 'blossoms' | 'sunmotes' | 'leaves' | 'snow';

export interface SeasonalVisualTheme {
  season: GameSeasonId;
  particleKind: SeasonalParticleKind;
  particleColorHex: string;
  particleSecondaryColorHex: string;
  daylightTintHex: string;
  foliageTintHex: string;
  groundAccentTintHex: string;
  badgeGradientClass: string;
  atmosphereLabelFa: string;
}

export interface SeasonalGameplayModifiers {
  season: GameSeasonId;
  growthMultiplier: number;
  harvestMultiplier: number;
  tradeGoldMultiplier: number;
  energyCostMultiplier: number;
  summaryFa: string;
}

export interface SeasonalTimedEvent {
  id: string;
  season: GameSeasonId;
  startDay: number;
  endDay: number;
  titleFa: string;
  shortEffectFa: string;
  bonusMultiplier: number;
}

const SEASONAL_VISUAL_THEMES: Record<GameSeasonId, SeasonalVisualTheme> = {
  spring: {
    season: 'spring',
    particleKind: 'blossoms',
    particleColorHex: '#fbcfe8',
    particleSecondaryColorHex: '#f472b6',
    daylightTintHex: '#fff7ed',
    foliageTintHex: '#34d399',
    groundAccentTintHex: '#6ee7b7',
    badgeGradientClass: 'from-pink-500/20 to-emerald-500/20',
    atmosphereLabelFa: 'نسیم شکوفه‌های بهاری',
  },
  summer: {
    season: 'summer',
    particleKind: 'sunmotes',
    particleColorHex: '#fde68a',
    particleSecondaryColorHex: '#f59e0b',
    daylightTintHex: '#fef3c7',
    foliageTintHex: '#10b981',
    groundAccentTintHex: '#fbbf24',
    badgeGradientClass: 'from-amber-500/20 to-yellow-500/20',
    atmosphereLabelFa: 'آفتاب زرین تابستان',
  },
  autumn: {
    season: 'autumn',
    particleKind: 'leaves',
    particleColorHex: '#fb923c',
    particleSecondaryColorHex: '#d97706',
    daylightTintHex: '#ffedd5',
    foliageTintHex: '#d97706',
    groundAccentTintHex: '#b45309',
    badgeGradientClass: 'from-orange-500/20 to-amber-600/20',
    atmosphereLabelFa: 'برگ‌ریزان طلایی پاییز',
  },
  winter: {
    season: 'winter',
    particleKind: 'snow',
    particleColorHex: '#f8fafc',
    particleSecondaryColorHex: '#bae6fd',
    daylightTintHex: '#e0f2fe',
    foliageTintHex: '#cbd5e1',
    groundAccentTintHex: '#e2e8f0',
    badgeGradientClass: 'from-sky-500/20 to-slate-400/20',
    atmosphereLabelFa: 'بارش آرام برف زمستانی',
  },
};

const SEASONAL_GAMEPLAY_MODIFIERS: Record<GameSeasonId, SeasonalGameplayModifiers> = {
  spring: {
    season: 'spring',
    growthMultiplier: 1.25,
    harvestMultiplier: 1.1,
    tradeGoldMultiplier: 1.0,
    energyCostMultiplier: 0.9,
    summaryFa: '+۲۵٪ سرعت رشد مزارع و -۱۰٪ مصرف انرژی',
  },
  summer: {
    season: 'summer',
    growthMultiplier: 1.15,
    harvestMultiplier: 1.25,
    tradeGoldMultiplier: 1.05,
    energyCostMultiplier: 1.05,
    summaryFa: '+۲۵٪ محصول برداشت و +۱۵٪ رشد در آفتاب تابستان',
  },
  autumn: {
    season: 'autumn',
    growthMultiplier: 0.95,
    harvestMultiplier: 1.15,
    tradeGoldMultiplier: 1.25,
    energyCostMultiplier: 1.0,
    summaryFa: '+۲۵٪ سود بازرگانی و +۱۵٪ برکت برداشت پاییزی',
  },
  winter: {
    season: 'winter',
    growthMultiplier: 0.75,
    harvestMultiplier: 0.85,
    tradeGoldMultiplier: 1.15,
    energyCostMultiplier: 1.15,
    summaryFa: '+۱۵٪ ارزش کالاهای کمیاب؛ کندی رشد در سرمای زمستان',
  },
};

const SEASONAL_TIMED_EVENTS: readonly SeasonalTimedEvent[] = [
  {
    id: 'spring_blossom_festival',
    season: 'spring',
    startDay: 8,
    endDay: 14,
    titleFa: 'جشنواره شکوفه‌های بهاری',
    shortEffectFa: '+۱۵٪ روحیه، برکت رشد و پاداش همسایگی',
    bonusMultiplier: 1.15,
  },
  {
    id: 'summer_golden_harvest',
    season: 'summer',
    startDay: 12,
    endDay: 18,
    titleFa: 'موسم برداشت طلایی',
    shortEffectFa: '+۲۰٪ بازده درو و غلات زرین',
    bonusMultiplier: 1.2,
  },
  {
    id: 'autumn_grand_bazaar',
    season: 'autumn',
    startDay: 10,
    endDay: 16,
    titleFa: 'بازار بزرگ پاییزی',
    shortEffectFa: '+۲۰٪ سکه بیشتر در کاروان‌ها و سفارش‌های تجاری',
    bonusMultiplier: 1.2,
  },
  {
    id: 'winter_cheleh_frost_trial',
    season: 'winter',
    startDay: 18,
    endDay: 25,
    titleFa: 'شب چله و آزمون سرما',
    shortEffectFa: '+۲۵٪ پاداش پایداری و همبستگی قلمرو در برابر یخبندان',
    bonusMultiplier: 1.25,
  },
];

export function getSeasonalVisualTheme(season: GameSeasonId): SeasonalVisualTheme {
  return SEASONAL_VISUAL_THEMES[season] ?? SEASONAL_VISUAL_THEMES.spring;
}

export function getSeasonalGameplayModifiers(season: GameSeasonId): SeasonalGameplayModifiers {
  return SEASONAL_GAMEPLAY_MODIFIERS[season] ?? SEASONAL_GAMEPLAY_MODIFIERS.spring;
}

export function getActiveSeasonalEvent(
  season: GameSeasonId,
  dayOfSeason: number,
): SeasonalTimedEvent | null {
  const safeDay = Number.isFinite(dayOfSeason) ? Math.floor(dayOfSeason) : 1;
  for (const event of SEASONAL_TIMED_EVENTS) {
    if (event.season === season && safeDay >= event.startDay && safeDay <= event.endDay) {
      return event;
    }
  }
  return null;
}
