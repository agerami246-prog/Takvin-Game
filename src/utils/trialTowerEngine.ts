export const TOWER_MAX_FLOORS = 100;
export const TOWER_LEADERBOARD_LIMIT = 10;
export const TOWER_RECENT_RUNS_LIMIT = 10;

export type EnvironmentalTrapType =
  | 'none'
  | 'lava_vents'
  | 'void_gravity'
  | 'frost_spikes'
  | 'arc_lightning';

export interface TowerFloorConfig {
  floor: number;
  isBossFloor: boolean;
  recommendedPower: number;
  trap: EnvironmentalTrapType;
  trapNameFa: string;
  trapNameEn: string;
  trapPenaltyPercent: number;
  rewardGold: number;
  rewardEnergy: number;
}

export interface WeeklyBossConfig {
  weekIndex: number;
  id: string;
  nameFa: string;
  nameEn: string;
  requiredPower: number;
  rewardGold: number;
  rewardEnergy: number;
  scoreBonus: number;
}

export interface HeroTowerRankEntry {
  id: string;
  heroNameFa: string;
  heroNameEn: string;
  highestFloor: number;
  totalScore: number;
  weeklyBossesSlain: number;
}

export interface TowerRunLog {
  id: string;
  floorOrBossFa: string;
  floorOrBossEn: string;
  victory: boolean;
  rewardGold: number;
  rewardEnergy: number;
  year: number;
}

export interface TrialTowerState {
  currentFloor: number;
  highestFloorCleared: number;
  totalAttempts: number;
  weeklyBossesDefeated: number;
  lastDefeatedBossWeek: number;
  leaderboard: HeroTowerRankEntry[];
  recentRuns: TowerRunLog[];
}

export interface TowerSummaryReport {
  progressPercent: number;
  rankTitleFa: string;
  rankTitleEn: string;
  nextFloor: TowerFloorConfig;
  weeklyBossAvailable: boolean;
}

export interface TowerHeroCandidate {
  id: string;
  nameFa: string;
  nameEn: string;
  power: number;
}

export interface TowerFloorChallengeResult {
  success: boolean;
  victory: boolean;
  updatedState: TrialTowerState;
  rewardGold: number;
  rewardEnergy: number;
  floorConfig: TowerFloorConfig;
  summaryFa: string;
  summaryEn: string;
}

export interface WeeklyBossChallengeResult {
  success: boolean;
  victory: boolean;
  updatedState: TrialTowerState;
  rewardGold: number;
  rewardEnergy: number;
  boss: WeeklyBossConfig;
  summaryFa: string;
  summaryEn: string;
}

interface TrapMetadata {
  type: EnvironmentalTrapType;
  nameFa: string;
  nameEn: string;
}

const NONE_TRAP: TrapMetadata = {
  type: 'none',
  nameFa: 'بدون تله محیطی',
  nameEn: 'No Environmental Trap',
};

const ACTIVE_TRAPS: readonly TrapMetadata[] = [
  {
    type: 'lava_vents',
    nameFa: 'دریچه‌های گدازه',
    nameEn: 'Lava Vents',
  },
  {
    type: 'void_gravity',
    nameFa: 'گرانش خلأ',
    nameEn: 'Void Gravity',
  },
  {
    type: 'frost_spikes',
    nameFa: 'تیغه‌های یخ‌زده',
    nameEn: 'Frost Spikes',
  },
  {
    type: 'arc_lightning',
    nameFa: 'آذرخش قوسی',
    nameEn: 'Arc Lightning',
  },
];

interface WeeklyBossTemplate {
  id: string;
  nameFa: string;
  nameEn: string;
  basePower: number;
  baseGold: number;
  baseEnergy: number;
  baseScoreBonus: number;
}

const WEEKLY_BOSS_TEMPLATES: readonly WeeklyBossTemplate[] = [
  {
    id: 'void_eye',
    nameFa: 'چشم خلأ',
    nameEn: 'Void Eye',
    basePower: 900,
    baseGold: 650,
    baseEnergy: 280,
    baseScoreBonus: 500,
  },
  {
    id: 'molten_titan',
    nameFa: 'تایتان مذاب',
    nameEn: 'Molten Titan',
    basePower: 1100,
    baseGold: 800,
    baseEnergy: 340,
    baseScoreBonus: 600,
  },
  {
    id: 'chrono_warden',
    nameFa: 'نگهبان زمان',
    nameEn: 'Chrono Warden',
    basePower: 1300,
    baseGold: 950,
    baseEnergy: 400,
    baseScoreBonus: 700,
  },
  {
    id: 'astral_wyrm',
    nameFa: 'اژدهای اختر',
    nameEn: 'Astral Wyrm',
    basePower: 1500,
    baseGold: 1100,
    baseEnergy: 460,
    baseScoreBonus: 800,
  },
];

function sanitizeFinite(value: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function sanitizePositiveInt(value: number, min: number, max: number, fallback: number): number {
  const finite = sanitizeFinite(value, fallback);
  return clamp(Math.floor(finite), min, max);
}

/**
 * Deterministic PRNG mapping (seed, salt) -> [0, 1).
 * Pure and safe for NaN, Infinity, or negative seeds.
 */
function deterministicUnit(seed: number, salt: number): number {
  const s = Math.floor(sanitizeFinite(seed, 0)) | 0;
  const k = Math.floor(sanitizeFinite(salt, 0)) | 0;
  let h = (Math.imul(s ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(k + 0x7f4a7c15, 0xc2b2ae35)) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) / 0x100000000;
}

function sortAndCapLeaderboard(entries: readonly HeroTowerRankEntry[]): HeroTowerRankEntry[] {
  const sanitized = entries.map((entry) => ({
    id: typeof entry.id === 'string' && entry.id.trim().length > 0 ? entry.id.trim() : 'unknown',
    heroNameFa:
      typeof entry.heroNameFa === 'string' && entry.heroNameFa.trim().length > 0
        ? entry.heroNameFa.trim()
        : 'قهرمان ناشناس',
    heroNameEn:
      typeof entry.heroNameEn === 'string' && entry.heroNameEn.trim().length > 0
        ? entry.heroNameEn.trim()
        : 'Unknown Hero',
    highestFloor: sanitizePositiveInt(entry.highestFloor, 0, TOWER_MAX_FLOORS, 0),
    totalScore: Math.max(0, Math.round(sanitizeFinite(entry.totalScore, 0))),
    weeklyBossesSlain: Math.max(0, Math.floor(sanitizeFinite(entry.weeklyBossesSlain, 0))),
  }));

  sanitized.sort((a, b) => {
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    if (b.highestFloor !== a.highestFloor) return b.highestFloor - a.highestFloor;
    if (b.weeklyBossesSlain !== a.weeklyBossesSlain) {
      return b.weeklyBossesSlain - a.weeklyBossesSlain;
    }
    return a.id.localeCompare(b.id);
  });

  return sanitized.slice(0, TOWER_LEADERBOARD_LIMIT);
}

function upsertLeaderboardEntry(
  leaderboard: readonly HeroTowerRankEntry[],
  hero: { id: string; nameFa: string; nameEn: string },
  updates: {
    floorCleared?: number;
    scoreDelta: number;
    bossSlainDelta?: number;
  },
): HeroTowerRankEntry[] {
  const safeList = Array.isArray(leaderboard) ? [...leaderboard] : [];
  const existingIndex = safeList.findIndex((entry) => entry.id === hero.id);
  const safeScoreDelta = Math.max(0, Math.round(sanitizeFinite(updates.scoreDelta, 0)));
  const safeBossDelta = Math.max(0, Math.floor(sanitizeFinite(updates.bossSlainDelta ?? 0, 0)));
  const safeFloor =
    updates.floorCleared !== undefined
      ? sanitizePositiveInt(updates.floorCleared, 0, TOWER_MAX_FLOORS, 0)
      : undefined;

  if (existingIndex >= 0) {
    const existing = safeList[existingIndex];
    safeList[existingIndex] = {
      id: hero.id,
      heroNameFa: hero.nameFa,
      heroNameEn: hero.nameEn,
      highestFloor:
        safeFloor !== undefined
          ? Math.max(sanitizePositiveInt(existing.highestFloor, 0, TOWER_MAX_FLOORS, 0), safeFloor)
          : sanitizePositiveInt(existing.highestFloor, 0, TOWER_MAX_FLOORS, 0),
      totalScore: Math.max(0, Math.round(sanitizeFinite(existing.totalScore, 0))) + safeScoreDelta,
      weeklyBossesSlain:
        Math.max(0, Math.floor(sanitizeFinite(existing.weeklyBossesSlain, 0))) + safeBossDelta,
    };
  } else {
    safeList.push({
      id: hero.id,
      heroNameFa: hero.nameFa,
      heroNameEn: hero.nameEn,
      highestFloor: safeFloor ?? 0,
      totalScore: safeScoreDelta,
      weeklyBossesSlain: safeBossDelta,
    });
  }

  return sortAndCapLeaderboard(safeList);
}

function prependRunLog(runs: readonly TowerRunLog[], entry: TowerRunLog): TowerRunLog[] {
  const safeRuns = Array.isArray(runs) ? runs : [];
  return [entry, ...safeRuns].slice(0, TOWER_RECENT_RUNS_LIMIT);
}

function sanitizeHero(hero: TowerHeroCandidate): {
  id: string;
  nameFa: string;
  nameEn: string;
  power: number;
} {
  const id =
    hero && typeof hero.id === 'string' && hero.id.trim().length > 0
      ? hero.id.trim()
      : 'player_hero';
  const nameFa =
    hero && typeof hero.nameFa === 'string' && hero.nameFa.trim().length > 0
      ? hero.nameFa.trim()
      : 'قهرمان ناشناس';
  const nameEn =
    hero && typeof hero.nameEn === 'string' && hero.nameEn.trim().length > 0
      ? hero.nameEn.trim()
      : 'Unknown Hero';
  const power = Math.max(1, sanitizeFinite(hero?.power, 1));
  return { id, nameFa, nameEn, power };
}

/**
 * Initializes the Trial Tower state with 3 seeded rival leaderboard entries.
 */
export function createInitialTrialTowerState(): TrialTowerState {
  const initialRivals: HeroTowerRankEntry[] = [
    {
      id: 'rival_arash',
      heroNameFa: 'آرش ستارهشکن',
      heroNameEn: 'Arash Starbreaker',
      highestFloor: 15,
      totalScore: 2300,
      weeklyBossesSlain: 1,
    },
    {
      id: 'rival_leila',
      heroNameFa: 'لیلا نگهبان',
      heroNameEn: 'Leila Warden',
      highestFloor: 35,
      totalScore: 5200,
      weeklyBossesSlain: 2,
    },
    {
      id: 'rival_kian',
      heroNameFa: 'کیان خلأپیما',
      heroNameEn: 'Kian Voidwalker',
      highestFloor: 60,
      totalScore: 9200,
      weeklyBossesSlain: 4,
    },
  ];

  return {
    currentFloor: 1,
    highestFloorCleared: 0,
    totalAttempts: 0,
    weeklyBossesDefeated: 0,
    lastDefeatedBossWeek: -1,
    leaderboard: sortAndCapLeaderboard(initialRivals),
    recentRuns: [],
  };
}

/**
 * Deterministically generates floor configuration, boss flag, environmental trap,
 * recommended power, and rewards for any floor in 1..100.
 */
export function getTowerFloorConfig(floor: number, seed: number): TowerFloorConfig {
  const clampedFloor = sanitizePositiveInt(floor, 1, TOWER_MAX_FLOORS, 1);
  const safeSeed = Math.floor(sanitizeFinite(seed, 0));
  const isBossFloor = clampedFloor % 10 === 0;

  let trapMeta: TrapMetadata = NONE_TRAP;
  let trapPenaltyPercent = 0;

  if (clampedFloor > 1) {
    const trapRoll = deterministicUnit(safeSeed, clampedFloor * 31 + 7);
    const trapIndex = Math.floor(trapRoll * ACTIVE_TRAPS.length) % ACTIVE_TRAPS.length;
    trapMeta = ACTIVE_TRAPS[trapIndex] ?? ACTIVE_TRAPS[0];

    const depthTier = Math.floor((clampedFloor / TOWER_MAX_FLOORS) * 6); // 0..6
    const penaltyJitter = Math.floor(deterministicUnit(safeSeed, clampedFloor * 97 + 13) * 5); // 0..4
    const bossTrapBonus = isBossFloor ? 2 : 0;
    trapPenaltyPercent = clamp(8 + depthTier + penaltyJitter + bossTrapBonus, 8, 20);
  }

  const basePower =
    100 + (clampedFloor - 1) * 45 + Math.pow(clampedFloor - 1, 1.35) * 8;
  const recommendedPower = Math.max(
    100,
    Math.round(basePower * (isBossFloor ? 1.35 : 1)),
  );

  const rewardGold = Math.max(
    50,
    Math.round((80 + clampedFloor * 25) * (isBossFloor ? 2.5 : 1)),
  );
  const rewardEnergy = Math.max(
    20,
    Math.round((30 + clampedFloor * 12) * (isBossFloor ? 2 : 1)),
  );

  return {
    floor: clampedFloor,
    isBossFloor,
    recommendedPower,
    trap: trapMeta.type,
    trapNameFa: trapMeta.nameFa,
    trapNameEn: trapMeta.nameEn,
    trapPenaltyPercent,
    rewardGold,
    rewardEnergy,
  };
}

/**
 * Deterministically resolves the rotating weekly boss configuration for any week >= 1.
 */
export function getWeeklyBossConfig(weekIndex: number): WeeklyBossConfig {
  const safeWeek = Math.max(1, Math.floor(sanitizeFinite(weekIndex, 1)));
  const templateIndex = (safeWeek - 1) % WEEKLY_BOSS_TEMPLATES.length;
  const template = WEEKLY_BOSS_TEMPLATES[templateIndex] ?? WEEKLY_BOSS_TEMPLATES[0];
  const scalingStep = Math.min(500, safeWeek - 1);

  return {
    weekIndex: safeWeek,
    id: template.id,
    nameFa: template.nameFa,
    nameEn: template.nameEn,
    requiredPower: Math.round(template.basePower + scalingStep * 220),
    rewardGold: Math.round(template.baseGold + scalingStep * 150),
    rewardEnergy: Math.round(template.baseEnergy + scalingStep * 70),
    scoreBonus: Math.round(template.baseScoreBonus + scalingStep * 100),
  };
}

/**
 * Resolves a deterministic floor challenge against the hero's current tower floor.
 */
export function challengeTowerFloor(
  state: TrialTowerState,
  hero: TowerHeroCandidate,
  currentYear: number,
  seed: number,
): TowerFloorChallengeResult {
  const safeHighest = sanitizePositiveInt(state.highestFloorCleared, 0, TOWER_MAX_FLOORS, 0);
  const safeCurrentFloor = sanitizePositiveInt(state.currentFloor, 1, TOWER_MAX_FLOORS, 1);
  const safeAttempts = Math.max(0, Math.floor(sanitizeFinite(state.totalAttempts, 0)));
  const safeBossesDefeated = Math.max(0, Math.floor(sanitizeFinite(state.weeklyBossesDefeated, 0)));
  const safeLastBossWeek = Number.isFinite(state.lastDefeatedBossWeek)
    ? Math.floor(state.lastDefeatedBossWeek)
    : -1;
  const safeYear = Math.max(0, Math.floor(sanitizeFinite(currentYear, 0)));
  const safeSeed = Math.floor(sanitizeFinite(seed, 0));
  const safeHero = sanitizeHero(hero);

  if (safeHighest >= TOWER_MAX_FLOORS) {
    const maxFloorConfig = getTowerFloorConfig(TOWER_MAX_FLOORS, safeSeed);
    return {
      success: false,
      victory: false,
      updatedState: {
        ...state,
        currentFloor: TOWER_MAX_FLOORS,
        highestFloorCleared: TOWER_MAX_FLOORS,
        totalAttempts: safeAttempts,
        weeklyBossesDefeated: safeBossesDefeated,
        lastDefeatedBossWeek: safeLastBossWeek,
        leaderboard: sortAndCapLeaderboard(state.leaderboard ?? []),
        recentRuns: (state.recentRuns ?? []).slice(0, TOWER_RECENT_RUNS_LIMIT),
      },
      rewardGold: 0,
      rewardEnergy: 0,
      floorConfig: maxFloorConfig,
      summaryFa: 'تمامی ۱۰۰ طبقه برج آزمون پیش‌تر فتح شده است.',
      summaryEn: 'All 100 floors of the Trial Tower have already been cleared.',
    };
  }

  const floorConfig = getTowerFloorConfig(safeCurrentFloor, safeSeed);
  const varianceRoll = deterministicUnit(safeSeed, safeCurrentFloor * 53 + safeAttempts * 17 + 29);
  const varianceMultiplier = 0.95 + varianceRoll * 0.15; // -5% to +10%
  const trapMultiplier = 1 - floorConfig.trapPenaltyPercent / 100;
  const effectivePower = safeHero.power * trapMultiplier * varianceMultiplier;
  const victory = effectivePower >= floorConfig.recommendedPower;
  const nextAttempts = safeAttempts + 1;

  const logEntry: TowerRunLog = {
    id: `floor_${floorConfig.floor}_a${nextAttempts}_y${safeYear}`,
    floorOrBossFa: floorConfig.isBossFloor
      ? `طبقه ${floorConfig.floor} (باس)`
      : `طبقه ${floorConfig.floor}`,
    floorOrBossEn: floorConfig.isBossFloor
      ? `Floor ${floorConfig.floor} (Boss)`
      : `Floor ${floorConfig.floor}`,
    victory,
    rewardGold: victory ? floorConfig.rewardGold : 0,
    rewardEnergy: victory ? floorConfig.rewardEnergy : 0,
    year: safeYear,
  };

  if (victory) {
    const nextHighest = Math.max(safeHighest, floorConfig.floor);
    const nextCurrent = Math.min(TOWER_MAX_FLOORS, floorConfig.floor + 1);
    const scoreGain = floorConfig.floor * 120 + (floorConfig.isBossFloor ? 300 : 0);
    const updatedLeaderboard = upsertLeaderboardEntry(state.leaderboard ?? [], safeHero, {
      floorCleared: nextHighest,
      scoreDelta: scoreGain,
    });

    const updatedState: TrialTowerState = {
      currentFloor: nextCurrent,
      highestFloorCleared: nextHighest,
      totalAttempts: nextAttempts,
      weeklyBossesDefeated: safeBossesDefeated,
      lastDefeatedBossWeek: safeLastBossWeek,
      leaderboard: updatedLeaderboard,
      recentRuns: prependRunLog(state.recentRuns ?? [], logEntry),
    };

    return {
      success: true,
      victory: true,
      updatedState,
      rewardGold: floorConfig.rewardGold,
      rewardEnergy: floorConfig.rewardEnergy,
      floorConfig,
      summaryFa: `پیروزی در طبقه ${floorConfig.floor}! +${floorConfig.rewardGold} طلا و +${floorConfig.rewardEnergy} انرژی دریافت شد.`,
      summaryEn: `Victory on Floor ${floorConfig.floor}! Earned +${floorConfig.rewardGold} Gold and +${floorConfig.rewardEnergy} Energy.`,
    };
  }

  const updatedState: TrialTowerState = {
    currentFloor: safeCurrentFloor,
    highestFloorCleared: safeHighest,
    totalAttempts: nextAttempts,
    weeklyBossesDefeated: safeBossesDefeated,
    lastDefeatedBossWeek: safeLastBossWeek,
    leaderboard: sortAndCapLeaderboard(state.leaderboard ?? []),
    recentRuns: prependRunLog(state.recentRuns ?? [], logEntry),
  };

  return {
    success: true,
    victory: false,
    updatedState,
    rewardGold: 0,
    rewardEnergy: 0,
    floorConfig,
    summaryFa: `شکست در طبقه ${floorConfig.floor}. قدرت مؤثر (${Math.round(effectivePower)}) کمتر از قدرت پیشنهادی (${floorConfig.recommendedPower}) بود.`,
    summaryEn: `Defeated on Floor ${floorConfig.floor}. Effective power (${Math.round(effectivePower)}) fell short of required (${floorConfig.recommendedPower}).`,
  };
}

/**
 * Resolves a deterministic weekly boss arena battle for the specified week.
 */
export function challengeWeeklyBoss(
  state: TrialTowerState,
  hero: TowerHeroCandidate,
  currentWeek: number,
  currentYear: number,
  seed: number,
): WeeklyBossChallengeResult {
  const safeWeek = Math.max(1, Math.floor(sanitizeFinite(currentWeek, 1)));
  const safeYear = Math.max(0, Math.floor(sanitizeFinite(currentYear, 0)));
  const safeSeed = Math.floor(sanitizeFinite(seed, 0));
  const safeHighest = sanitizePositiveInt(state.highestFloorCleared, 0, TOWER_MAX_FLOORS, 0);
  const safeCurrentFloor = sanitizePositiveInt(state.currentFloor, 1, TOWER_MAX_FLOORS, 1);
  const safeAttempts = Math.max(0, Math.floor(sanitizeFinite(state.totalAttempts, 0)));
  const safeBossesDefeated = Math.max(0, Math.floor(sanitizeFinite(state.weeklyBossesDefeated, 0)));
  const safeLastBossWeek = Number.isFinite(state.lastDefeatedBossWeek)
    ? Math.floor(state.lastDefeatedBossWeek)
    : -1;
  const safeHero = sanitizeHero(hero);

  const boss = getWeeklyBossConfig(safeWeek);

  if (safeLastBossWeek === safeWeek) {
    return {
      success: false,
      victory: false,
      updatedState: {
        currentFloor: safeCurrentFloor,
        highestFloorCleared: safeHighest,
        totalAttempts: safeAttempts,
        weeklyBossesDefeated: safeBossesDefeated,
        lastDefeatedBossWeek: safeLastBossWeek,
        leaderboard: sortAndCapLeaderboard(state.leaderboard ?? []),
        recentRuns: (state.recentRuns ?? []).slice(0, TOWER_RECENT_RUNS_LIMIT),
      },
      rewardGold: 0,
      rewardEnergy: 0,
      boss,
      summaryFa: `باس هفتگی «${boss.nameFa}» در هفته ${safeWeek} پیش‌تر شکست خورده است.`,
      summaryEn: `Weekly boss "${boss.nameEn}" has already been defeated in Week ${safeWeek}.`,
    };
  }

  const varianceRoll = deterministicUnit(safeSeed, safeWeek * 71 + safeAttempts * 19 + 41);
  const varianceMultiplier = 0.95 + varianceRoll * 0.15; // -5% to +10%
  const effectivePower = safeHero.power * varianceMultiplier;
  const victory = effectivePower >= boss.requiredPower;
  const nextAttempts = safeAttempts + 1;

  const logEntry: TowerRunLog = {
    id: `boss_${boss.id}_w${safeWeek}_a${nextAttempts}_y${safeYear}`,
    floorOrBossFa: `باس هفتگی: ${boss.nameFa}`,
    floorOrBossEn: `Weekly Boss: ${boss.nameEn}`,
    victory,
    rewardGold: victory ? boss.rewardGold : 0,
    rewardEnergy: victory ? boss.rewardEnergy : 0,
    year: safeYear,
  };

  if (victory) {
    const updatedLeaderboard = upsertLeaderboardEntry(state.leaderboard ?? [], safeHero, {
      floorCleared: safeHighest,
      scoreDelta: boss.scoreBonus,
      bossSlainDelta: 1,
    });

    const updatedState: TrialTowerState = {
      currentFloor: safeCurrentFloor,
      highestFloorCleared: safeHighest,
      totalAttempts: nextAttempts,
      weeklyBossesDefeated: safeBossesDefeated + 1,
      lastDefeatedBossWeek: safeWeek,
      leaderboard: updatedLeaderboard,
      recentRuns: prependRunLog(state.recentRuns ?? [], logEntry),
    };

    return {
      success: true,
      victory: true,
      updatedState,
      rewardGold: boss.rewardGold,
      rewardEnergy: boss.rewardEnergy,
      boss,
      summaryFa: `باس هفتگی «${boss.nameFa}» شکست خورد! +${boss.rewardGold} طلا، +${boss.rewardEnergy} انرژی و +${boss.scoreBonus} امتیاز.`,
      summaryEn: `Defeated weekly boss "${boss.nameEn}"! Earned +${boss.rewardGold} Gold, +${boss.rewardEnergy} Energy, and +${boss.scoreBonus} score.`,
    };
  }

  const updatedState: TrialTowerState = {
    currentFloor: safeCurrentFloor,
    highestFloorCleared: safeHighest,
    totalAttempts: nextAttempts,
    weeklyBossesDefeated: safeBossesDefeated,
    lastDefeatedBossWeek: safeLastBossWeek,
    leaderboard: sortAndCapLeaderboard(state.leaderboard ?? []),
    recentRuns: prependRunLog(state.recentRuns ?? [], logEntry),
  };

  return {
    success: true,
    victory: false,
    updatedState,
    rewardGold: 0,
    rewardEnergy: 0,
    boss,
    summaryFa: `شکست در برابر باس هفتگی «${boss.nameFa}». قدرت مؤثر (${Math.round(effectivePower)}) کمتر از قدرت مورد نیاز (${boss.requiredPower}) بود.`,
    summaryEn: `Defeated by weekly boss "${boss.nameEn}". Effective power (${Math.round(effectivePower)}) fell short of required (${boss.requiredPower}).`,
  };
}

/**
 * Computes bilingual progress summary, rank title, next floor preview, and weekly boss readiness.
 */
export function evaluateTowerSummary(
  state: TrialTowerState,
  currentWeek: number,
  seed: number,
): TowerSummaryReport {
  const safeHighest = sanitizePositiveInt(state.highestFloorCleared, 0, TOWER_MAX_FLOORS, 0);
  const safeCurrentFloor = sanitizePositiveInt(state.currentFloor, 1, TOWER_MAX_FLOORS, 1);
  const safeWeek = Math.max(1, Math.floor(sanitizeFinite(currentWeek, 1)));
  const safeLastBossWeek = Number.isFinite(state.lastDefeatedBossWeek)
    ? Math.floor(state.lastDefeatedBossWeek)
    : -1;
  const safeSeed = Math.floor(sanitizeFinite(seed, 0));

  const progressPercent = clamp(Math.round((safeHighest / TOWER_MAX_FLOORS) * 100), 0, 100);

  let rankTitleFa = 'تازهکار برج';
  let rankTitleEn = 'Tower Initiate';

  if (safeHighest >= 70) {
    rankTitleFa = 'فاتح برج آزمون';
    rankTitleEn = 'Trial Conqueror';
  } else if (safeHighest >= 20) {
    rankTitleFa = 'شکارچی طبقات';
    rankTitleEn = 'Floor Hunter';
  }

  return {
    progressPercent,
    rankTitleFa,
    rankTitleEn,
    nextFloor: getTowerFloorConfig(safeCurrentFloor, safeSeed),
    weeklyBossAvailable: safeLastBossWeek !== safeWeek,
  };
}
