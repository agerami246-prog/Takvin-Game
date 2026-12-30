import { DAYS_PER_YEAR, type GameSeasonId } from './gameCalendarTimeEngine';

export type LifeStageId = 'child' | 'adult' | 'elder';

export type DeathCauseId = 'old_age' | 'seasonal_illness' | 'starvation' | 'combat';

export interface DeceasedSoulRecord {
  id: string;
  nameFa: string;
  raceId: string;
  ageYears: number;
  cause: DeathCauseId;
  causeFa: string;
  inheritedSkillPct: number;
  gameDay: number;
}

export interface LifecycleStepResult {
  births: number;
  deaths: number;
  deathsByCause: Record<DeathCauseId, number>;
  stageDistribution: Record<LifeStageId, number>;
  generationalSkillBonus: number;
  notableDeceased: DeceasedSoulRecord[];
}

const DEATH_CAUSE_LABELS_FA: Record<DeathCauseId, string> = {
  old_age: 'کهولت سن',
  seasonal_illness: 'بیماری فصلی',
  starvation: 'قحطی',
  combat: 'نبرد',
};

const PERSIAN_FIRST_NAMES = [
  'آرش',
  'سروش',
  'مهرناز',
  'کیان',
  'آناهیتا',
  'فرهاد',
  'روشنک',
  'بهرام',
  'ستاره',
  'داراب',
  'نیلوفر',
  'کاوه',
] as const;

const PERSIAN_EPITHETS = [
  'خردمند',
  'تلاشگر',
  'سنگ‌تراش',
  'کشاورز',
  'نگهبان',
  'ستاره‌شناس',
  'آهنگر',
  'شفاگر',
] as const;

function safeFinite(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  const v = safeFinite(value, min);
  return Math.min(max, Math.max(min, v));
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Maps race identifiers deterministically to average lifespan in years.
 */
export function getRaceLifespanYears(raceId: string): number {
  const norm = (raceId || '').trim().toLowerCase();
  if (!norm) return 80;

  if (norm.includes('celestial') || norm.includes('angel') || norm.includes('آسمانی')) {
    return 240;
  }
  if (norm.includes('elf') || norm.includes('fae') || norm.includes('الف') || norm.includes('پری')) {
    return 200;
  }
  if (norm.includes('dwarf') || norm.includes('golem') || norm.includes('کوتوله') || norm.includes('سنگی')) {
    return 140;
  }
  if (norm.includes('human') || norm.includes('nomad') || norm.includes('انسان')) {
    return 75;
  }
  if (
    norm.includes('orc') ||
    norm.includes('beast') ||
    norm.includes('goblin') ||
    norm.includes('ارک') ||
    norm.includes('حیوان')
  ) {
    return 55;
  }

  const h = hashSeed(norm);
  return 70 + (h % 41); // 70..110 deterministic fallback
}

/**
 * Returns localized Persian label for each death cause.
 */
export function getDeathCauseLabelFa(cause: DeathCauseId): string {
  return DEATH_CAUSE_LABELS_FA[cause] ?? DEATH_CAUSE_LABELS_FA.old_age;
}

/**
 * Pure deterministic simulation of population births, deaths by cause, life stage distribution,
 * generational knowledge transfer, and notable deceased souls over `deltaGameDays`.
 */
export function simulatePopulationLifecycleStep(params: {
  population: number;
  housingCapacity: number;
  foodRatio01: number;
  season: GameSeasonId;
  raceId: string;
  deltaGameDays: number;
  currentGameDay: number;
  combatLosses?: number;
}): LifecycleStepResult {
  const pop = Math.max(0, Math.floor(safeFinite(params.population, 0)));
  const housing = Math.max(1, Math.floor(safeFinite(params.housingCapacity, Math.max(10, pop))));
  const foodRatio = clamp(params.foodRatio01, 0, 1);
  const deltaDays = clamp(params.deltaGameDays, 0, DAYS_PER_YEAR);
  const currentDay = Math.max(0, Math.floor(safeFinite(params.currentGameDay, 0)));
  const rawCombatLosses = Math.max(0, Math.floor(safeFinite(params.combatLosses ?? 0, 0)));
  const raceId = (params.raceId || 'human').trim() || 'human';
  const season: GameSeasonId = params.season || 'spring';

  if (pop <= 0) {
    return {
      births: 0,
      deaths: 0,
      deathsByCause: {
        old_age: 0,
        seasonal_illness: 0,
        starvation: 0,
        combat: 0,
      },
      stageDistribution: {
        child: 0,
        adult: 0,
        elder: 0,
      },
      generationalSkillBonus: 0,
      notableDeceased: [],
    };
  }

  const lifespanYears = Math.max(30, getRaceLifespanYears(raceId));
  const yearFraction = deltaDays / DAYS_PER_YEAR;
  const seed = hashSeed(`${raceId}:${currentDay}:${season}:${pop}`);

  // 1. Births (boosted in spring, constrained by housing headroom and food ratio)
  const seasonBirthMultiplier =
    season === 'spring' ? 1.45 : season === 'summer' ? 1.15 : season === 'autumn' ? 0.9 : 0.55;
  const housingHeadroomRatio = clamp((housing - pop) / Math.max(1, housing), 0, 1);
  const foodFertilityFactor = foodRatio < 0.3 ? 0 : clamp((foodRatio - 0.25) / 0.75, 0, 1.2);
  const baseAnnualBirthRate = clamp(85 / lifespanYears, 0.45, 1.65) * 0.22;
  const expectedBirths =
    pop *
    baseAnnualBirthRate *
    seasonBirthMultiplier *
    (0.25 + 0.75 * housingHeadroomRatio) *
    foodFertilityFactor *
    yearFraction;

  const fractionalNoise = (seed % 100) / 100;
  const births =
    pop >= housing
      ? 0
      : Math.min(
          Math.max(0, housing - pop),
          Math.floor(expectedBirths + (expectedBirths > 0.08 ? fractionalNoise * 0.65 : 0)),
        );

  // 2. Deaths by cause
  const annualOldAgeRate = clamp(1 / lifespanYears, 0.003, 0.035);
  const expectedOldAge = pop * annualOldAgeRate * yearFraction * 2.4;
  const oldAgeDeaths = Math.min(
    pop,
    Math.floor(expectedOldAge + (((seed >>> 4) % 100) / 100) * 0.45),
  );

  const winterIllnessRate =
    season === 'winter'
      ? (1 - foodRatio * 0.7) * 0.09
      : season === 'autumn' && foodRatio < 0.45
        ? 0.025
        : 0.004;
  const expectedIllness = pop * winterIllnessRate * yearFraction;
  const illnessDeaths = Math.min(
    Math.max(0, pop - oldAgeDeaths),
    Math.floor(expectedIllness + (((seed >>> 8) % 100) / 100) * 0.4),
  );

  const starvationSeverity = foodRatio < 0.25 ? (0.25 - foodRatio) / 0.25 : 0;
  const expectedStarvation = pop * starvationSeverity * 0.28 * yearFraction;
  const starvationDeaths =
    foodRatio < 0.25
      ? Math.min(
          Math.max(0, pop - oldAgeDeaths - illnessDeaths),
          Math.max(
            starvationSeverity > 0.6 && deltaDays >= 0.5 ? 1 : 0,
            Math.floor(expectedStarvation + (((seed >>> 12) % 100) / 100) * 0.5),
          ),
        )
      : 0;

  const remainingAfterNatural = Math.max(0, pop - oldAgeDeaths - illnessDeaths - starvationDeaths);
  const combatDeaths = Math.min(remainingAfterNatural, rawCombatLosses);

  const deathsByCause: Record<DeathCauseId, number> = {
    old_age: oldAgeDeaths,
    seasonal_illness: illnessDeaths,
    starvation: starvationDeaths,
    combat: combatDeaths,
  };

  const deaths = oldAgeDeaths + illnessDeaths + starvationDeaths + combatDeaths;
  const nextPop = Math.max(0, pop + births - deaths);

  // 3. Stage distribution (child, adult, elder)
  const childShare = clamp(0.18 + (births > 0 ? 0.06 : 0) + (foodRatio - 0.5) * 0.08, 0.1, 0.34);
  const elderShare = clamp(0.12 + (lifespanYears > 120 ? 0.06 : 0) - starvationSeverity * 0.05, 0.08, 0.26);
  const childCount = Math.min(nextPop, Math.round(nextPop * childShare));
  const elderCount = Math.min(Math.max(0, nextPop - childCount), Math.round(nextPop * elderShare));
  const adultCount = Math.max(0, nextPop - childCount - elderCount);

  const stageDistribution: Record<LifeStageId, number> = {
    child: childCount,
    adult: adultCount,
    elder: elderCount,
  };

  // 4. Generational skill bonus (elder wisdom passed to children/youth)
  const rawBonus =
    nextPop > 0
      ? (elderCount / Math.max(1, nextPop)) * 0.04 * clamp(deltaDays, 0.05, 10) +
        oldAgeDeaths * 0.008
      : 0;
  const generationalSkillBonus = Number(clamp(rawBonus, 0, 0.25).toFixed(4));

  // 5. Up to 3 deterministic notableDeceased records
  const notableDeceased: DeceasedSoulRecord[] = [];
  const causeOrder: DeathCauseId[] = ['combat', 'old_age', 'seasonal_illness', 'starvation'];

  for (const cause of causeOrder) {
    const count = deathsByCause[cause];
    for (let i = 0; i < count && notableDeceased.length < 3; i += 1) {
      const idx = notableDeceased.length;
      const soulHash = hashSeed(`${raceId}:${currentDay}:${cause}:${i}:${idx}`);
      const firstName = PERSIAN_FIRST_NAMES[soulHash % PERSIAN_FIRST_NAMES.length];
      const epithet = PERSIAN_EPITHETS[(soulHash >>> 5) % PERSIAN_EPITHETS.length];

      const ageYears =
        cause === 'old_age'
          ? Math.max(25, Math.round(lifespanYears * (0.88 + ((soulHash % 24) / 100))))
          : Math.max(16, Math.round(lifespanYears * (0.28 + ((soulHash % 52) / 100))));

      const inheritedSkillPct = Number(
        clamp(
          (cause === 'old_age' ? 6 : 3) + (soulHash % 10) + (lifespanYears > 120 ? 3 : 0),
          2,
          25,
        ).toFixed(1),
      );

      notableDeceased.push({
        id: `soul-${currentDay}-${cause}-${idx}`,
        nameFa: `${firstName} ${epithet}`,
        raceId,
        ageYears,
        cause,
        causeFa: getDeathCauseLabelFa(cause),
        inheritedSkillPct,
        gameDay: currentDay,
      });
    }
  }

  return {
    births,
    deaths,
    deathsByCause,
    stageDistribution,
    generationalSkillBonus,
    notableDeceased,
  };
}
