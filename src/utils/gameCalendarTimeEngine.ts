/**
 * Pure Real-Time to Game-Calendar & Day/Night Engine
 *
 * Conversion Rules:
 * - 1 real-world 24h day (86,400,000 ms) = 2 in-game days
 * - 1 full in-game day = 12 real-world hours (43,200,000 ms)
 * - 4 seasons per year (spring, summer, autumn, winter), 30 game days each = 120 game days per year
 */

export const REAL_DAY_MS = 86_400_000;
export const GAME_DAYS_PER_REAL_DAY = 2;
export const GAME_DAY_DURATION_MS = REAL_DAY_MS / GAME_DAYS_PER_REAL_DAY; // 43_200_000 ms (12 real hours)

export const DAYS_PER_SEASON = 30;
export const SEASONS_PER_YEAR = 4;
export const DAYS_PER_YEAR = DAYS_PER_SEASON * SEASONS_PER_YEAR; // 120 game days

/** Maximum single real-time step jump clamped to 7 real days to prevent clock-skew glitches */
const MAX_DELTA_REAL_MS = REAL_DAY_MS * 7;

export type GameSeasonId = 'spring' | 'summer' | 'autumn' | 'winter';

export interface GameCalendarSnapshot {
  totalGameDays: number;
  year: number;
  season: GameSeasonId;
  seasonNameFa: string;
  dayOfSeason: number;
  hourOfDay: number;
  minuteOfHour: number;
  dayProgress01: number;
  isDaytime: boolean;
}

const SEASON_ORDER: readonly GameSeasonId[] = ['spring', 'summer', 'autumn', 'winter'];

const SEASON_NAMES_FA: Record<GameSeasonId, string> = {
  spring: 'بهار',
  summer: 'تابستان',
  autumn: 'پاییز',
  winter: 'زمستان',
};

/**
 * Advances fractional `totalGameDays` deterministically based on elapsed real-world milliseconds.
 * Guards against NaN, negative elapsed time, and extreme system clock jumps.
 */
export function advanceGameDaysFromRealMs(
  currentTotalGameDays: number,
  deltaRealMs: number,
): number {
  const safeBase =
    Number.isFinite(currentTotalGameDays) && currentTotalGameDays >= 0
      ? currentTotalGameDays
      : 0;

  if (!Number.isFinite(deltaRealMs) || deltaRealMs <= 0) {
    return safeBase;
  }

  const clampedDeltaMs = Math.min(deltaRealMs, MAX_DELTA_REAL_MS);
  const deltaGameDays = clampedDeltaMs / GAME_DAY_DURATION_MS;

  return safeBase + deltaGameDays;
}

/**
 * Computes a complete calendar & time-of-day snapshot from a fractional `totalGameDays` counter.
 * - `year` starts at 1
 * - `dayOfSeason` is in `1..30`
 * - `dayProgress01` is in `[0, 1)`
 * - `isDaytime` is true when `hourOfDay` is within `[6, 18)`
 */
export function getGameCalendarSnapshot(totalGameDays: number): GameCalendarSnapshot {
  const safeTotalDays =
    Number.isFinite(totalGameDays) && totalGameDays >= 0 ? totalGameDays : 0;

  const wholeDays = Math.floor(safeTotalDays);
  const rawProgress = safeTotalDays - wholeDays;
  const dayProgress01 = Math.min(0.999999, Math.max(0, rawProgress));

  const yearIndex = Math.floor(wholeDays / DAYS_PER_YEAR);
  const year = yearIndex + 1;

  const dayOfYearIndex = wholeDays % DAYS_PER_YEAR; // 0..119
  const seasonIndex = Math.min(
    SEASONS_PER_YEAR - 1,
    Math.floor(dayOfYearIndex / DAYS_PER_SEASON),
  );
  const season = SEASON_ORDER[seasonIndex];
  const seasonNameFa = SEASON_NAMES_FA[season];

  const dayOfSeason = (dayOfYearIndex % DAYS_PER_SEASON) + 1; // 1..30

  const totalMinutesInDay = Math.floor(dayProgress01 * 24 * 60);
  const hourOfDay = Math.min(23, Math.floor(totalMinutesInDay / 60));
  const minuteOfHour = totalMinutesInDay % 60;

  const isDaytime = hourOfDay >= 6 && hourOfDay < 18;

  return {
    totalGameDays: safeTotalDays,
    year,
    season,
    seasonNameFa,
    dayOfSeason,
    hourOfDay,
    minuteOfHour,
    dayProgress01,
    isDaytime,
  };
}

/**
 * Seamlessly migrates legacy `year` saves (or preserves valid `existingTotalGameDays`).
 * Defaults new/legacy year-1 saves to morning (08:00 -> +8/24 day offset) so the player starts in daylight.
 */
export function migrateLegacyYearToTotalGameDays(
  legacyYear?: number,
  existingTotalGameDays?: number,
): number {
  if (
    typeof existingTotalGameDays === 'number' &&
    Number.isFinite(existingTotalGameDays) &&
    existingTotalGameDays >= 0
  ) {
    return existingTotalGameDays;
  }

  const safeYear =
    typeof legacyYear === 'number' && Number.isFinite(legacyYear) && legacyYear >= 1
      ? Math.floor(legacyYear)
      : 1;

  const defaultMorningOffset = 8 / 24; // 08:00 AM daylight start
  return (safeYear - 1) * DAYS_PER_YEAR + defaultMorningOffset;
}
