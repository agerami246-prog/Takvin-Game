export type CultureVenueType = 'stadium' | 'theater' | 'resort';

export type SeasonalFestivalType =
  | 'spring_arts'
  | 'hunter_games'
  | 'harvest_gala'
  | 'starlight_carnival';

export interface CultureEventLog {
  id: string;
  titleFa: string;
  titleEn: string;
  revenueGold: number;
  prestigeGained: number;
  year: number;
}

export interface CultureTourismState {
  stadiumLevel: number;
  theaterLevel: number;
  resortLevel: number;
  culturalPrestige: number;
  moraleBonusPercent: number;
  interplanetaryTourists: number;
  activeFestival: SeasonalFestivalType | null;
  tournamentsHosted: number;
  recentEvents: CultureEventLog[];
}

export interface TourismSummaryReport {
  statusFa: string;
  statusEn: string;
  expectedYearlyTourismGold: number;
  culturePowerScore: number;
  moraleBonusPercent: number;
}

export interface CultureVenueUpgradeCost {
  materials: number;
  gold: number;
}

export interface UpgradeCultureVenueResult {
  success: boolean;
  updatedState: CultureTourismState;
  updatedResources: { materials: number; gold: number };
  reasonFa: string;
  reasonEn: string;
}

export interface HostHunterTournamentResult {
  success: boolean;
  updatedState: CultureTourismState;
  updatedGold: number;
  ticketRevenueGold: number;
  summaryFa: string;
  summaryEn: string;
}

export interface LaunchSeasonalFestivalResult {
  success: boolean;
  updatedState: CultureTourismState;
  updatedGold: number;
  reasonFa: string;
  reasonEn: string;
}

export interface CultureTourismTickResult {
  updatedState: CultureTourismState;
  yearlyTourismGold: number;
  summary: TourismSummaryReport;
}

export const MAX_CULTURE_VENUE_LEVEL = 10;
export const MAX_MORALE_BONUS_PERCENT = 50;
export const MAX_CULTURE_EVENT_LOGS = 10;
export const HUNTER_TOURNAMENT_COST_GOLD = 80;
export const SEASONAL_FESTIVAL_COST_GOLD = 60;

interface FestivalConfig {
  titleFa: string;
  titleEn: string;
  prestigeGain: number;
  touristGain: number;
  moraleGain: number;
  tourismMultiplier: number;
}

export const SEASONAL_FESTIVAL_CONFIG: Record<
  SeasonalFestivalType,
  FestivalConfig
> = {
  spring_arts: {
    titleFa: 'جشنواره هنرهای بهاری',
    titleEn: 'Spring Arts Festival',
    prestigeGain: 14,
    touristGain: 60,
    moraleGain: 6,
    tourismMultiplier: 1.25,
  },
  hunter_games: {
    titleFa: 'بازی‌های فصلی شکارچیان',
    titleEn: 'Seasonal Hunter Games',
    prestigeGain: 16,
    touristGain: 75,
    moraleGain: 5,
    tourismMultiplier: 1.3,
  },
  harvest_gala: {
    titleFa: 'جشنواره شکوه برداشت',
    titleEn: 'Harvest Gala Festival',
    prestigeGain: 12,
    touristGain: 55,
    moraleGain: 8,
    tourismMultiplier: 1.2,
  },
  starlight_carnival: {
    titleFa: 'کارناوال نورستاره',
    titleEn: 'Starlight Carnival',
    prestigeGain: 18,
    touristGain: 95,
    moraleGain: 7,
    tourismMultiplier: 1.4,
  },
};

const VALID_FESTIVALS = new Set<SeasonalFestivalType>([
  'spring_arts',
  'hunter_games',
  'harvest_gala',
  'starlight_carnival',
]);

function sanitizeFiniteNumber(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Object.is(value, -0) ? 0 : value;
}

function clamp(value: number, min: number, max: number): number {
  const safe = sanitizeFiniteNumber(value, min);
  if (safe < min) return min;
  if (safe > max) return max;
  return safe;
}

function sanitizeVenueLevel(value: unknown): number {
  return clamp(Math.floor(sanitizeFiniteNumber(value, 1)), 1, MAX_CULTURE_VENUE_LEVEL);
}

function sanitizeNonNegative(value: unknown, fallback = 0): number {
  return Math.max(0, sanitizeFiniteNumber(value, fallback));
}

function sanitizeNonNegativeInt(value: unknown, fallback = 0): number {
  return Math.max(0, Math.floor(sanitizeFiniteNumber(value, fallback)));
}

function sanitizeFestival(value: unknown): SeasonalFestivalType | null {
  if (typeof value === 'string' && VALID_FESTIVALS.has(value as SeasonalFestivalType)) {
    return value as SeasonalFestivalType;
  }
  return null;
}

function sanitizeEventLogs(events: unknown): CultureEventLog[] {
  if (!Array.isArray(events)) {
    return [];
  }
  return events.slice(0, MAX_CULTURE_EVENT_LOGS).map((entry, idx) => {
    const raw = (entry ?? {}) as Partial<CultureEventLog>;
    return {
      id: typeof raw.id === 'string' && raw.id.length > 0 ? raw.id : `culture-event-${idx + 1}`,
      titleFa: typeof raw.titleFa === 'string' ? raw.titleFa : 'رویداد فرهنگی',
      titleEn: typeof raw.titleEn === 'string' ? raw.titleEn : 'Cultural Event',
      revenueGold: sanitizeNonNegativeInt(raw.revenueGold, 0),
      prestigeGained: sanitizeNonNegativeInt(raw.prestigeGained, 0),
      year: sanitizeNonNegativeInt(raw.year, 0),
    };
  });
}

function sanitizeState(state: CultureTourismState): CultureTourismState {
  const raw = (state ?? {}) as Partial<CultureTourismState>;
  return {
    stadiumLevel: sanitizeVenueLevel(raw.stadiumLevel),
    theaterLevel: sanitizeVenueLevel(raw.theaterLevel),
    resortLevel: sanitizeVenueLevel(raw.resortLevel),
    culturalPrestige: sanitizeNonNegativeInt(raw.culturalPrestige, 0),
    moraleBonusPercent: clamp(
      Math.round(sanitizeFiniteNumber(raw.moraleBonusPercent, 0)),
      0,
      MAX_MORALE_BONUS_PERCENT,
    ),
    interplanetaryTourists: sanitizeNonNegativeInt(raw.interplanetaryTourists, 0),
    activeFestival: sanitizeFestival(raw.activeFestival),
    tournamentsHosted: sanitizeNonNegativeInt(raw.tournamentsHosted, 0),
    recentEvents: sanitizeEventLogs(raw.recentEvents),
  };
}

/**
 * Pure deterministic PRNG mapping (seed, salt) -> [0, 1).
 * Safely handles NaN, Infinity, -Infinity, and negative numbers.
 */
function deterministicUnit(seed: number, salt: number): number {
  const safeSeed = Number.isFinite(seed) ? Math.floor(Math.abs(seed)) : 0;
  const safeSalt = Number.isFinite(salt) ? Math.floor(Math.abs(salt)) : 0;
  let h =
    (Math.imul(safeSeed ^ 0x9e3779b9, 0x85ebca6b) ^
      Math.imul((safeSalt + 1) ^ 0x7f4a7c15, 0xc2b2ae35)) >>>
    0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) / 0x100000000;
}

function getVenueLevel(state: CultureTourismState, venue: CultureVenueType): number {
  switch (venue) {
    case 'stadium':
      return state.stadiumLevel;
    case 'theater':
      return state.theaterLevel;
    case 'resort':
      return state.resortLevel;
  }
}

export function createInitialCultureTourismState(): CultureTourismState {
  return {
    stadiumLevel: 1,
    theaterLevel: 1,
    resortLevel: 1,
    culturalPrestige: 20,
    moraleBonusPercent: 5,
    interplanetaryTourists: 120,
    activeFestival: null,
    tournamentsHosted: 0,
    recentEvents: [],
  };
}

export function getCultureVenueUpgradeCost(
  state: CultureTourismState,
  venue: CultureVenueType,
): CultureVenueUpgradeCost {
  const cleanState = sanitizeState(state);
  const level = getVenueLevel(cleanState, venue);

  switch (venue) {
    case 'stadium':
      return {
        materials: 60 + level * 45,
        gold: 50 + level * 40,
      };
    case 'theater':
      return {
        materials: 50 + level * 35,
        gold: 45 + level * 35,
      };
    case 'resort':
      return {
        materials: 70 + level * 50,
        gold: 65 + level * 45,
      };
  }
}

export function upgradeCultureVenue(
  state: CultureTourismState,
  venue: CultureVenueType,
  resources: { materials: number; gold: number },
): UpgradeCultureVenueResult {
  const cleanState = sanitizeState(state);
  const safeMaterials = sanitizeNonNegative(resources?.materials, 0);
  const safeGold = sanitizeNonNegative(resources?.gold, 0);
  const currentLevel = getVenueLevel(cleanState, venue);

  if (currentLevel >= MAX_CULTURE_VENUE_LEVEL) {
    return {
      success: false,
      updatedState: cleanState,
      updatedResources: { materials: safeMaterials, gold: safeGold },
      reasonFa: 'این بنای فرهنگی به حداکثر سطح ۱۰ رسیده است.',
      reasonEn: 'This cultural venue has already reached the maximum level of 10.',
    };
  }

  const cost = getCultureVenueUpgradeCost(cleanState, venue);
  if (safeMaterials < cost.materials || safeGold < cost.gold) {
    return {
      success: false,
      updatedState: cleanState,
      updatedResources: { materials: safeMaterials, gold: safeGold },
      reasonFa: 'مصالح یا طلای کافی برای ارتقای این بنا وجود ندارد.',
      reasonEn: 'Insufficient materials or gold to upgrade this cultural venue.',
    };
  }

  const updatedResources = {
    materials: safeMaterials - cost.materials,
    gold: safeGold - cost.gold,
  };

  if (venue === 'stadium') {
    const nextLevel = cleanState.stadiumLevel + 1;
    const updatedState: CultureTourismState = {
      ...cleanState,
      stadiumLevel: nextLevel,
      culturalPrestige: cleanState.culturalPrestige + 10,
    };
    return {
      success: true,
      updatedState,
      updatedResources,
      reasonFa: `استادیوم به سطح ${nextLevel} ارتقا یافت (+۱۰ اعتبار فرهنگی).`,
      reasonEn: `Stadium upgraded to level ${nextLevel} (+10 cultural prestige).`,
    };
  }

  if (venue === 'theater') {
    const nextLevel = cleanState.theaterLevel + 1;
    const updatedState: CultureTourismState = {
      ...cleanState,
      theaterLevel: nextLevel,
      culturalPrestige: cleanState.culturalPrestige + 8,
      moraleBonusPercent: clamp(
        cleanState.moraleBonusPercent + 3,
        0,
        MAX_MORALE_BONUS_PERCENT,
      ),
    };
    return {
      success: true,
      updatedState,
      updatedResources,
      reasonFa: `تئاتر به سطح ${nextLevel} ارتقا یافت (+۸ اعتبار فرهنگی و +۳٪ روحیه).`,
      reasonEn: `Theater upgraded to level ${nextLevel} (+8 cultural prestige, +3% morale).`,
    };
  }

  const nextLevel = cleanState.resortLevel + 1;
  const updatedState: CultureTourismState = {
    ...cleanState,
    resortLevel: nextLevel,
    interplanetaryTourists: cleanState.interplanetaryTourists + 80,
  };
  return {
    success: true,
    updatedState,
    updatedResources,
    reasonFa: `اقامتگاه توریستی به سطح ${nextLevel} ارتقا یافت (+۸۰ گردشگر بین‌سیاره‌ای).`,
    reasonEn: `Resort upgraded to level ${nextLevel} (+80 interplanetary tourists).`,
  };
}

export function hostHunterTournament(
  state: CultureTourismState,
  resources: { gold: number },
  currentYear: number,
  seed: number,
): HostHunterTournamentResult {
  const cleanState = sanitizeState(state);
  const safeGold = sanitizeNonNegative(resources?.gold, 0);
  const safeYear = sanitizeNonNegativeInt(currentYear, 1);
  const safeSeed = sanitizeFiniteNumber(seed, 0);

  if (safeGold < HUNTER_TOURNAMENT_COST_GOLD) {
    return {
      success: false,
      updatedState: cleanState,
      updatedGold: safeGold,
      ticketRevenueGold: 0,
      summaryFa: 'طلای کافی برای برگزاری تورنمنت شکارچیان وجود ندارد (نیاز: ۸۰ طلا).',
      summaryEn: 'Insufficient gold to host a Hunter Tournament (requires 80 gold).',
    };
  }

  const revenueRoll = deterministicUnit(
    safeSeed,
    cleanState.tournamentsHosted * 19 + cleanState.stadiumLevel * 7 + safeYear * 31,
  );
  const prestigeRoll = deterministicUnit(
    safeSeed,
    cleanState.tournamentsHosted * 37 + cleanState.stadiumLevel * 11 + 101,
  );

  const baseRevenue = 95 + (cleanState.stadiumLevel - 1) * 28;
  const bonusRevenue = Math.floor(revenueRoll * (25 + cleanState.stadiumLevel * 8));
  const ticketRevenueGold = baseRevenue + bonusRevenue;

  const prestigeGained =
    12 + cleanState.stadiumLevel * 3 + Math.floor(prestigeRoll * 6);
  const touristsGained =
    35 + cleanState.stadiumLevel * 15 + Math.floor(revenueRoll * 20);
  const moraleGain = 4;
  const nextTournamentCount = cleanState.tournamentsHosted + 1;

  const newEvent: CultureEventLog = {
    id: `tournament-${safeYear}-${nextTournamentCount}-${Math.floor(revenueRoll * 10000)}`,
    titleFa: `تورنمنت بزرگ شکارچیان #${nextTournamentCount}`,
    titleEn: `Grand Hunter Tournament #${nextTournamentCount}`,
    revenueGold: ticketRevenueGold,
    prestigeGained,
    year: safeYear,
  };

  const updatedState: CultureTourismState = {
    ...cleanState,
    tournamentsHosted: nextTournamentCount,
    culturalPrestige: cleanState.culturalPrestige + prestigeGained,
    interplanetaryTourists: cleanState.interplanetaryTourists + touristsGained,
    moraleBonusPercent: clamp(
      cleanState.moraleBonusPercent + moraleGain,
      0,
      MAX_MORALE_BONUS_PERCENT,
    ),
    recentEvents: [newEvent, ...cleanState.recentEvents].slice(0, MAX_CULTURE_EVENT_LOGS),
  };

  const updatedGold = safeGold - HUNTER_TOURNAMENT_COST_GOLD + ticketRevenueGold;

  return {
    success: true,
    updatedState,
    updatedGold,
    ticketRevenueGold,
    summaryFa: `تورنمنت شکارچیان #${nextTournamentCount} با درآمد بلیت ${ticketRevenueGold} طلا و +${prestigeGained} اعتبار برگزار شد.`,
    summaryEn: `Hunter Tournament #${nextTournamentCount} generated ${ticketRevenueGold} gold in ticket revenue and +${prestigeGained} prestige.`,
  };
}

export function launchSeasonalFestival(
  state: CultureTourismState,
  festival: SeasonalFestivalType,
  resources: { gold: number },
  currentYear: number,
): LaunchSeasonalFestivalResult {
  const cleanState = sanitizeState(state);
  const safeGold = sanitizeNonNegative(resources?.gold, 0);
  const safeYear = sanitizeNonNegativeInt(currentYear, 1);
  const validFestival = sanitizeFestival(festival);

  if (!validFestival) {
    return {
      success: false,
      updatedState: cleanState,
      updatedGold: safeGold,
      reasonFa: 'نوع جشنواره فصلی نامعتبر است.',
      reasonEn: 'Invalid seasonal festival type.',
    };
  }

  if (cleanState.activeFestival === validFestival) {
    return {
      success: false,
      updatedState: cleanState,
      updatedGold: safeGold,
      reasonFa: 'این جشنواره فصلی هم‌اکنون در حال برگزاری است.',
      reasonEn: 'This seasonal festival is already active.',
    };
  }

  if (safeGold < SEASONAL_FESTIVAL_COST_GOLD) {
    return {
      success: false,
      updatedState: cleanState,
      updatedGold: safeGold,
      reasonFa: 'طلای کافی برای آغاز جشنواره فصلی وجود ندارد (نیاز: ۶۰ طلا).',
      reasonEn: 'Insufficient gold to launch a seasonal festival (requires 60 gold).',
    };
  }

  const config = SEASONAL_FESTIVAL_CONFIG[validFestival];
  const updatedGold = safeGold - SEASONAL_FESTIVAL_COST_GOLD;

  const newEvent: CultureEventLog = {
    id: `festival-${validFestival}-${safeYear}-${cleanState.recentEvents.length + 1}`,
    titleFa: config.titleFa,
    titleEn: config.titleEn,
    revenueGold: 0,
    prestigeGained: config.prestigeGain,
    year: safeYear,
  };

  const updatedState: CultureTourismState = {
    ...cleanState,
    activeFestival: validFestival,
    culturalPrestige: cleanState.culturalPrestige + config.prestigeGain,
    interplanetaryTourists: cleanState.interplanetaryTourists + config.touristGain,
    moraleBonusPercent: clamp(
      cleanState.moraleBonusPercent + config.moraleGain,
      0,
      MAX_MORALE_BONUS_PERCENT,
    ),
    recentEvents: [newEvent, ...cleanState.recentEvents].slice(0, MAX_CULTURE_EVENT_LOGS),
  };

  return {
    success: true,
    updatedState,
    updatedGold,
    reasonFa: `${config.titleFa} با شکوه آغاز شد (+${config.prestigeGain} اعتبار و +${config.touristGain} گردشگر).`,
    reasonEn: `${config.titleEn} launched (+${config.prestigeGain} prestige, +${config.touristGain} tourists).`,
  };
}

export function evaluateTourismSummary(
  state: CultureTourismState,
): TourismSummaryReport {
  const cleanState = sanitizeState(state);
  const festivalMultiplier = cleanState.activeFestival
    ? SEASONAL_FESTIVAL_CONFIG[cleanState.activeFestival].tourismMultiplier
    : 1;

  const goldPerTourist = 0.25 + cleanState.resortLevel * 0.08;
  const expectedYearlyTourismGold = Math.max(
    0,
    Math.round(cleanState.interplanetaryTourists * goldPerTourist * festivalMultiplier),
  );

  const venuePower =
    (cleanState.stadiumLevel + cleanState.theaterLevel + cleanState.resortLevel) * 15;
  const culturePowerScore = Math.max(
    0,
    Math.round(
      venuePower +
        cleanState.culturalPrestige * 1.5 +
        cleanState.interplanetaryTourists * 0.2 +
        cleanState.moraleBonusPercent * 2 +
        cleanState.tournamentsHosted * 10,
    ),
  );

  let statusFa = 'فرهنگ نوپا';
  let statusEn = 'Emerging Culture';

  if (cleanState.interplanetaryTourists >= 800 || cleanState.culturalPrestige >= 180) {
    statusFa = 'قطب توریسم کهکشانی';
    statusEn = 'Galactic Tourism Hub';
  } else if (cleanState.interplanetaryTourists >= 300 || cleanState.culturalPrestige >= 70) {
    statusFa = 'مقصد فرهنگی پویا';
    statusEn = 'Vibrant Cultural Destination';
  }

  return {
    statusFa,
    statusEn,
    expectedYearlyTourismGold,
    culturePowerScore,
    moraleBonusPercent: cleanState.moraleBonusPercent,
  };
}

export function advanceCultureTourismTick(
  state: CultureTourismState,
  seed: number,
): CultureTourismTickResult {
  const cleanState = sanitizeState(state);
  const safeSeed = sanitizeFiniteNumber(seed, 0);

  const roll = deterministicUnit(
    safeSeed,
    cleanState.stadiumLevel * 13 +
      cleanState.theaterLevel * 29 +
      cleanState.resortLevel * 43 +
      cleanState.tournamentsHosted * 7 +
      cleanState.culturalPrestige,
  );

  const venueAttraction =
    cleanState.stadiumLevel * 8 +
    cleanState.theaterLevel * 7 +
    cleanState.resortLevel * 16;
  const prestigeAttraction = Math.floor(cleanState.culturalPrestige * 0.25);
  const festivalTouristBonus = cleanState.activeFestival
    ? Math.round(SEASONAL_FESTIVAL_CONFIG[cleanState.activeFestival].touristGain * 0.5)
    : 0;
  const deterministicVariance = Math.floor(roll * 21) - 5;

  const nextTourists = Math.max(
    0,
    Math.round(
      cleanState.interplanetaryTourists +
        venueAttraction +
        prestigeAttraction +
        festivalTouristBonus +
        deterministicVariance,
    ),
  );

  const activeTickReport = evaluateTourismSummary({
    ...cleanState,
    interplanetaryTourists: nextTourists,
  });
  const yearlyTourismGold = activeTickReport.expectedYearlyTourismGold;

  const venueMoraleFloor = clamp(
    4 +
      cleanState.theaterLevel * 2 +
      cleanState.stadiumLevel +
      cleanState.resortLevel,
    0,
    MAX_MORALE_BONUS_PERCENT,
  );

  let nextMorale = cleanState.moraleBonusPercent;
  if (cleanState.moraleBonusPercent > venueMoraleFloor) {
    const decay = Math.min(
      3,
      Math.max(1, Math.round((cleanState.moraleBonusPercent - venueMoraleFloor) * 0.25)),
    );
    nextMorale = Math.max(venueMoraleFloor, cleanState.moraleBonusPercent - decay);
  } else if (cleanState.moraleBonusPercent < venueMoraleFloor) {
    nextMorale = Math.min(venueMoraleFloor, cleanState.moraleBonusPercent + 1);
  }

  const updatedState: CultureTourismState = {
    ...cleanState,
    interplanetaryTourists: nextTourists,
    activeFestival: null,
    moraleBonusPercent: clamp(nextMorale, 0, MAX_MORALE_BONUS_PERCENT),
  };

  const summary = evaluateTourismSummary(updatedState);

  return {
    updatedState,
    yearlyTourismGold,
    summary,
  };
}
