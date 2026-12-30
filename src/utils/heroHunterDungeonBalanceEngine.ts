/**
 * Phase 25: Hero/Army Race Inheritance, Combat HP/Power Rebalancing,
 * Endless Hunter Dispatch Missions & 10-Room Dungeon Progress Engine.
 *
 * Pure, deterministic, SSR/test-safe engine with zero import side effects
 * and strict Number.isFinite guards.
 */

import {
  DEFAULT_CANONICAL_RACE_ID,
  normalizeRaceId,
  resolveRaceVisualProfile,
  type RaceVisualArchetype,
  type RaceVisualProfile,
} from './raceVisualRegistryEngine';

export type HeroRankTier = 'F' | 'E' | 'D' | 'C' | 'B' | 'A' | 'S';

export interface HeroRankVisualSpec {
  readonly rank: HeroRankTier;
  readonly raceId: string;
  readonly archetype: RaceVisualArchetype;
  readonly auraColorHex: string;
  readonly badgeLabelFa: string;
  readonly scaleMultiplier: number;
  readonly profile: RaceVisualProfile;
}

export type CombatDifficultyTier = 'normal' | 'elite' | 'mini_boss' | 'boss';

export interface BalancedCombatEncounterStats {
  readonly enemyHp: number;
  readonly enemyAttack: number;
  readonly enemyDefense: number;
  readonly recommendedPower: number;
  readonly difficultyLabelFa: string;
  readonly winChanceEstimate: number;
}

export type HunterTacticalApproach =
  | 'stealth_recon'
  | 'balanced_assault'
  | 'all_out_blitz';

export interface EndlessHunterMission {
  readonly missionId: string;
  readonly titleFa: string;
  readonly rank: HeroRankTier;
  readonly durationSec: number;
  readonly recommendedPower: number;
  readonly rewardGold: number;
  readonly rewardXp: number;
  readonly isEndlessGenerated: boolean;
}

export interface HunterDispatchProgress {
  readonly missionId: string;
  readonly startedAtMs: number;
  readonly durationSec: number;
  readonly approach: HunterTacticalApproach;
  readonly remainingSec: number;
  readonly progressPercent: number;
  readonly isReadyToClaim: boolean;
  readonly successChance: number;
}

export type DungeonRoomKind =
  | 'combat'
  | 'trap'
  | 'treasure'
  | 'shrine'
  | 'elite'
  | 'mini_boss'
  | 'boss';

export interface DungeonRoomNode {
  readonly roomNumber: number;
  readonly kind: DungeonRoomKind;
  readonly labelFa: string;
  readonly status: 'cleared' | 'current' | 'upcoming';
}

export interface DungeonTenRoomProgress {
  readonly totalRooms: 10;
  readonly currentRoom: number;
  readonly clearedCount: number;
  readonly progressPercent: number;
  readonly rooms: ReadonlyArray<DungeonRoomNode>;
  readonly summaryFa: string;
}

const GENERIC_UNIT_RACE_KEYS: ReadonlySet<string> = new Set([
  '',
  'default',
  'generic',
  'none',
  'null',
  'undefined',
  'unknown',
  'unit',
  'hero',
  'hunter',
  'soldier',
  'warrior',
  'archer',
  'mage',
  'guardian',
  'npc',
  'citizen',
  'mercenary',
  'base',
  'standard',
  'normal',
  'auto',
  'human',
  'انسان',
  'نژاد پایه',
  'نژاد پیش‌فرض',
  'پیش‌فرض',
  'عمومی',
  'نامشخص',
  'سرباز',
  'قهرمان',
  'شکارچی',
  'جنگجو',
  'مزدور',
  'شهروند',
]);

const GENERIC_CIV_RACE_KEYS: ReadonlySet<string> = new Set([
  '',
  'default',
  'generic',
  'none',
  'null',
  'undefined',
  'unknown',
  'base',
  'standard',
  'normal',
  'auto',
]);

const HERO_RANK_ORDER: readonly HeroRankTier[] = ['F', 'E', 'D', 'C', 'B', 'A', 'S'];

const HERO_RANK_VISUAL_TABLE: Readonly<
  Record<
    HeroRankTier,
    {
      readonly auraColorHex: string;
      readonly badgeLabelFa: string;
      readonly rankScaleMultiplier: number;
    }
  >
> = Object.freeze({
  F: Object.freeze({
    auraColorHex: '#94a3b8',
    badgeLabelFa: 'رتبه F • تازه‌نفس',
    rankScaleMultiplier: 1.0,
  }),
  E: Object.freeze({
    auraColorHex: '#4ade80',
    badgeLabelFa: 'رتبه E • ردیاب',
    rankScaleMultiplier: 1.05,
  }),
  D: Object.freeze({
    auraColorHex: '#38bdf8',
    badgeLabelFa: 'رتبه D • مرزبان',
    rankScaleMultiplier: 1.1,
  }),
  C: Object.freeze({
    auraColorHex: '#a855f7',
    badgeLabelFa: 'رتبه C • نقره‌ای',
    rankScaleMultiplier: 1.16,
  }),
  B: Object.freeze({
    auraColorHex: '#f59e0b',
    badgeLabelFa: 'رتبه B • سلحشور',
    rankScaleMultiplier: 1.22,
  }),
  A: Object.freeze({
    auraColorHex: '#f43f5e',
    badgeLabelFa: 'رتبه A • استاد',
    rankScaleMultiplier: 1.3,
  }),
  S: Object.freeze({
    auraColorHex: '#fde047',
    badgeLabelFa: 'رتبه S • اسطوره',
    rankScaleMultiplier: 1.38,
  }),
});

const APPROACH_MODIFIERS: Readonly<
  Record<
    HunterTacticalApproach,
    {
      readonly durationMultiplier: number;
      readonly successDelta: number;
    }
  >
> = Object.freeze({
  stealth_recon: Object.freeze({
    durationMultiplier: 1.15,
    successDelta: 0.12,
  }),
  balanced_assault: Object.freeze({
    durationMultiplier: 1.0,
    successDelta: 0,
  }),
  all_out_blitz: Object.freeze({
    durationMultiplier: 0.85,
    successDelta: -0.06,
  }),
});

const MISSION_ACTIONS_FA: readonly string[] = [
  'ردیابی و شکار',
  'پاکسازی قلمرو',
  'کمین تاکتیکی بر',
  'مقابله با یورش',
  'ماموریت ویژه شکار',
  'محاصره و انهدام',
];

const MISSION_TARGETS_BY_RANK: Readonly<Record<HeroRankTier, readonly string[]>> = Object.freeze({
  F: Object.freeze(['گرگ خاکستری دشت', 'خفاش غارنورد', 'مار شنی حاشیه', 'کفتار سایه‌رو']),
  E: Object.freeze(['گراز دندان‌آهنین', 'گرگ آلفای بیشه', 'عنکبوت خزنده معدن', 'شغال زره‌پوش']),
  D: Object.freeze(['عقرب کریستالی', 'خرس سنگی کوهستان', 'شیر دوزخی وادی', 'غول صخره‌ای جوان']),
  C: Object.freeze(['گارگویل بال‌سنگی', 'وایورن دره‌های سرخ', 'کیمرای طوفان', 'شوالیه استخوانی']),
  B: Object.freeze(['اژدهای جوان آتشین', 'تایتان یخی قله', 'ببر آذرخش باستانی', 'درویش تاریکی']),
  A: Object.freeze(['ارباب سایه‌های دشت', 'فینیکس خاکسترین', 'کوسه‌هیولای ژرفا', 'گولم کوره مانا']),
  S: Object.freeze([
    'بهیموث دروازه تاریک',
    'اژدهای اسطوره‌ای کیهان',
    'لویاثان اقیانوس مانا',
    'پادشاه سایه‌خواران',
  ]),
});

const MISSION_LOCATIONS_FA: readonly string[] = [
  'دره خاکستر',
  'کوهستان سولاریس',
  'بیشه تاریک غربی',
  'معدن کریستال کهن',
  'دشت بادهای سرخ',
  'ویرانه‌های دژ قدیم',
  'تنگه آتشفشان',
  'ساحل مه گرفته',
];

const RANK_MISSION_CONFIG: Readonly<
  Record<
    HeroRankTier,
    {
      readonly minDurationSec: number;
      readonly maxDurationSec: number;
      readonly basePower: number;
      readonly baseGold: number;
      readonly baseXp: number;
    }
  >
> = Object.freeze({
  F: Object.freeze({ minDurationSec: 15, maxDurationSec: 25, basePower: 45, baseGold: 95, baseXp: 40 }),
  E: Object.freeze({ minDurationSec: 25, maxDurationSec: 40, basePower: 85, baseGold: 160, baseXp: 70 }),
  D: Object.freeze({ minDurationSec: 40, maxDurationSec: 60, basePower: 145, baseGold: 265, baseXp: 115 }),
  C: Object.freeze({ minDurationSec: 60, maxDurationSec: 90, basePower: 230, baseGold: 420, baseXp: 180 }),
  B: Object.freeze({ minDurationSec: 90, maxDurationSec: 120, basePower: 350, baseGold: 660, baseXp: 265 }),
  A: Object.freeze({ minDurationSec: 120, maxDurationSec: 150, basePower: 520, baseGold: 1020, baseXp: 390 }),
  S: Object.freeze({ minDurationSec: 150, maxDurationSec: 180, basePower: 760, baseGold: 1580, baseXp: 580 }),
});

const DUNGEON_ROOM_LABELS_FA: Readonly<Record<DungeonRoomKind, string>> = Object.freeze({
  combat: 'نبرد نگهبانان',
  trap: 'تله باستانی',
  treasure: 'گنجینه پنهان',
  shrine: 'زیارتگاه آرامش',
  elite: 'نگهبان نخبه',
  mini_boss: 'مینی‌باس تالار میانی',
  boss: 'تالار باس نهایی',
});

function clampFinite(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function clampInt(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  const rounded = Math.floor(value);
  if (rounded < min) return min;
  if (rounded > max) return max;
  return rounded;
}

function roundToTwo(value: number): number {
  return Math.round(value * 100) / 100;
}

function hashStep(seed: number, step: number): number {
  let h = (seed ^ Math.imul(step + 1, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

function resolveCanonicalCivilizationRace(civilizationRaceId: string | null | undefined): string {
  if (typeof civilizationRaceId !== 'string') {
    return DEFAULT_CANONICAL_RACE_ID;
  }
  const trimmed = civilizationRaceId.trim();
  const lowered = trimmed.toLowerCase();
  if (GENERIC_CIV_RACE_KEYS.has(lowered)) {
    return DEFAULT_CANONICAL_RACE_ID;
  }
  if (lowered === 'human' || lowered === 'انسان') {
    return DEFAULT_CANONICAL_RACE_ID;
  }
  const normalized = normalizeRaceId(trimmed);
  if (!normalized) {
    return DEFAULT_CANONICAL_RACE_ID;
  }
  return resolveRaceVisualProfile(normalized).raceId || normalized;
}

function sanitizeHeroRank(rank: string | null | undefined): HeroRankTier {
  if (typeof rank === 'string') {
    const upper = rank.trim().toUpperCase() as HeroRankTier;
    if (HERO_RANK_ORDER.includes(upper)) {
      return upper;
    }
  }
  return 'F';
}

function sanitizeDifficultyTier(
  tier: string | null | undefined,
): CombatDifficultyTier {
  if (tier === 'elite' || tier === 'mini_boss' || tier === 'boss' || tier === 'normal') {
    return tier;
  }
  return 'normal';
}

function sanitizeApproach(
  approach: string | null | undefined,
): HunterTacticalApproach {
  if (
    approach === 'stealth_recon' ||
    approach === 'balanced_assault' ||
    approach === 'all_out_blitz'
  ) {
    return approach;
  }
  return 'balanced_assault';
}

/**
 * A. Mandatory Hero & Army `raceId` Inheritance.
 * Ensures every spawned hero, hunter, and soldier inherits the civilization's canonical
 * `raceId` whenever `unitRaceId` is missing or generic.
 */
export function resolveInheritedUnitRaceId(
  unitRaceId: string | null | undefined,
  civilizationRaceId: string | null | undefined,
): string {
  const canonicalCivRaceId = resolveCanonicalCivilizationRace(civilizationRaceId);

  if (typeof unitRaceId !== 'string') {
    return canonicalCivRaceId;
  }

  const trimmed = unitRaceId.trim();
  const lowered = trimmed.toLowerCase();
  if (GENERIC_UNIT_RACE_KEYS.has(lowered)) {
    return canonicalCivRaceId;
  }

  const normalizedUnit = normalizeRaceId(trimmed);
  if (!normalizedUnit || GENERIC_UNIT_RACE_KEYS.has(normalizedUnit.toLowerCase())) {
    return canonicalCivRaceId;
  }

  return resolveRaceVisualProfile(normalizedUnit).raceId || normalizedUnit;
}

/**
 * Resolves deterministic rank aura color, Persian badge label, and visual scale
 * from F to S while preserving the unit's inherited `raceId` archetype.
 */
export function resolveHeroRankVisualSpec(
  rank: HeroRankTier,
  raceId: string,
): HeroRankVisualSpec {
  const safeRank = sanitizeHeroRank(rank);
  const resolvedRaceId = resolveInheritedUnitRaceId(raceId, DEFAULT_CANONICAL_RACE_ID);
  const profile = resolveRaceVisualProfile(resolvedRaceId);
  const rankMeta = HERO_RANK_VISUAL_TABLE[safeRank];
  const combinedScale = roundToTwo(
    clampFinite(
      profile.traits.scaleMultiplier * rankMeta.rankScaleMultiplier,
      0.75,
      1.95,
      rankMeta.rankScaleMultiplier,
    ),
  );

  return Object.freeze({
    rank: safeRank,
    raceId: profile.raceId,
    archetype: profile.archetype,
    auraColorHex: rankMeta.auraColorHex,
    badgeLabelFa: rankMeta.badgeLabelFa,
    scaleMultiplier: combinedScale,
    profile,
  });
}

/**
 * B. Combat HP & Power Rebalancing.
 * Clamps enemy HP tightly against `playerHp` (`0.75x–3.2x` for normal/elite,
 * up to `4.5x` for mini-boss/boss) to eliminate 169k vs 541 HP mismatches.
 */
export function computeBalancedEnemyStats(options: {
  playerPower: number;
  playerHp: number;
  stageLevel: number;
  difficultyTier?: CombatDifficultyTier;
}): BalancedCombatEncounterStats {
  const safePlayerPower = clampFinite(
    options?.playerPower > 0 ? options.playerPower : 80,
    15,
    10_000_000,
    80,
  );
  const safePlayerHp = clampFinite(
    options?.playerHp > 0 ? options.playerHp : 220,
    40,
    10_000_000,
    220,
  );
  const safeStageLevel = clampInt(
    options?.stageLevel > 0 ? options.stageLevel : 1,
    1,
    1000,
    1,
  );
  const tier = sanitizeDifficultyTier(options?.difficultyTier);

  // Smooth sublinear progression in [0, 1] across stages 1..100+
  const stageCurve = Math.min(
    1,
    Math.log1p(safeStageLevel - 1) / Math.log1p(99),
  );

  let minHpMult: number;
  let maxHpMult: number;
  let tierAttackFactor: number;
  let tierDefenseFactor: number;
  let tierPowerMultiplier: number;

  switch (tier) {
    case 'boss':
      minHpMult = 2.05;
      maxHpMult = 4.5;
      tierAttackFactor = 0.145;
      tierDefenseFactor = 0.28;
      tierPowerMultiplier = 1.18 + stageCurve * 0.34;
      break;
    case 'mini_boss':
      minHpMult = 1.55;
      maxHpMult = 3.85;
      tierAttackFactor = 0.125;
      tierDefenseFactor = 0.24;
      tierPowerMultiplier = 1.06 + stageCurve * 0.28;
      break;
    case 'elite':
      minHpMult = 1.15;
      maxHpMult = 3.2;
      tierAttackFactor = 0.11;
      tierDefenseFactor = 0.2;
      tierPowerMultiplier = 0.96 + stageCurve * 0.24;
      break;
    case 'normal':
    default:
      minHpMult = 0.75;
      maxHpMult = 2.4;
      tierAttackFactor = 0.092;
      tierDefenseFactor = 0.16;
      tierPowerMultiplier = 0.84 + stageCurve * 0.22;
      break;
  }

  const hpMultiplier = clampFinite(
    minHpMult + (maxHpMult - minHpMult) * stageCurve,
    minHpMult,
    maxHpMult,
    minHpMult,
  );
  const enemyHp = Math.max(
    Math.ceil(safePlayerHp * minHpMult),
    Math.min(
      Math.floor(safePlayerHp * maxHpMult),
      Math.round(safePlayerHp * hpMultiplier),
    ),
  );

  const stageAttackScale = 0.9 + stageCurve * 0.42;
  const rawAttack = safePlayerHp * tierAttackFactor * stageAttackScale;
  const enemyAttack = Math.max(
    8,
    Math.round(
      clampFinite(
        rawAttack,
        Math.max(8, safePlayerHp * 0.05),
        Math.max(16, safePlayerHp * 0.32),
        Math.max(10, safePlayerHp * 0.1),
      ),
    ),
  );

  const recommendedPower = Math.max(
    15,
    Math.round(safePlayerPower * tierPowerMultiplier + (safeStageLevel - 1) * 1.5),
  );

  const enemyDefense = Math.max(
    4,
    Math.round(recommendedPower * tierDefenseFactor),
  );

  const powerRatio = safePlayerPower / Math.max(1, recommendedPower);
  const tierPenalty =
    tier === 'boss'
      ? 0.12
      : tier === 'mini_boss'
        ? 0.07
        : tier === 'elite'
          ? 0.03
          : 0;
  const rawWinChance = 0.56 + (powerRatio - 1) * 0.65 - tierPenalty;
  const winChanceEstimate = roundToTwo(clampFinite(rawWinChance, 0.12, 0.96, 0.5));

  let difficultyLabelFa: string;
  if (tier === 'boss') {
    difficultyLabelFa = 'باس افسانه‌ای';
  } else if (powerRatio >= 1.02) {
    difficultyLabelFa = 'مناسب';
  } else if (powerRatio >= 0.8) {
    difficultyLabelFa = 'چالش‌برانگیز';
  } else {
    difficultyLabelFa = 'خطرناک';
  }

  return Object.freeze({
    enemyHp,
    enemyAttack,
    enemyDefense,
    recommendedPower,
    difficultyLabelFa,
    winChanceEstimate,
  });
}

/**
 * C. Endless Hunter Mission Generator.
 * Deterministically generates fresh, endless Persian hunter contracts
 * including Rank A & S contracts as guild level and completions advance.
 */
export function generateEndlessHunterMissions(options: {
  hunterGuildLevel: number;
  completedCount: number;
  seed?: number;
  count?: number;
}): ReadonlyArray<EndlessHunterMission> {
  const safeGuildLevel = clampInt(
    options?.hunterGuildLevel > 0 ? options.hunterGuildLevel : 1,
    1,
    100,
    1,
  );
  const safeCompleted = clampInt(
    options?.completedCount >= 0 ? options.completedCount : 0,
    0,
    1_000_000,
    0,
  );
  const safeSeed = clampInt(options?.seed ?? 1, 0, 2_147_483_647, 1);
  const safeCount = clampInt(options?.count ?? 6, 1, 20, 6);

  // Build available rank ladder based on guild progression
  const availableRanks: HeroRankTier[] = ['F', 'E', 'D'];
  if (safeGuildLevel >= 2 || safeCompleted >= 2) availableRanks.push('C');
  if (safeGuildLevel >= 3 || safeCompleted >= 4) availableRanks.push('B');
  if (safeGuildLevel >= 4 || safeCompleted >= 6) availableRanks.push('A');
  if (safeGuildLevel >= 5 || safeCompleted >= 10) availableRanks.push('S');

  const batchSalt = hashStep(safeSeed ^ (safeCompleted * 31 + safeGuildLevel * 97), 7);
  const missions: EndlessHunterMission[] = [];

  for (let i = 0; i < safeCount; i += 1) {
    const h1 = hashStep(batchSalt, i * 3 + 1);
    const h2 = hashStep(batchSalt, i * 3 + 2);
    const h3 = hashStep(batchSalt, i * 3 + 3);

    // Guarantee high-tier A & S slots appear reliably at high progression
    let rank: HeroRankTier;
    if (availableRanks.includes('S') && i === safeCount - 1) {
      rank = 'S';
    } else if (availableRanks.includes('A') && safeCount >= 3 && i === safeCount - 2) {
      rank = 'A';
    } else {
      const idx = (i + (h1 % availableRanks.length)) % availableRanks.length;
      rank = availableRanks[idx];
    }

    const spec = RANK_MISSION_CONFIG[rank];
    const durationSpan = Math.max(0, spec.maxDurationSec - spec.minDurationSec);
    const durationSec = clampInt(
      spec.minDurationSec + (durationSpan > 0 ? h1 % (durationSpan + 1) : 0),
      15,
      180,
      spec.minDurationSec,
    );

    const targets = MISSION_TARGETS_BY_RANK[rank];
    const targetName = targets[h2 % targets.length];
    const actionLabel = MISSION_ACTIONS_FA[h1 % MISSION_ACTIONS_FA.length];
    const locationLabel = MISSION_LOCATIONS_FA[h3 % MISSION_LOCATIONS_FA.length];
    const titleFa = `${actionLabel} ${targetName} در ${locationLabel}`;

    const progressionScale = 1 + (safeGuildLevel - 1) * 0.1 + Math.min(1.5, safeCompleted * 0.03);
    const variance = 0.92 + ((h3 % 17) / 100);
    const recommendedPower = Math.max(
      20,
      Math.round(spec.basePower * progressionScale * variance),
    );
    const rewardGold = Math.max(
      40,
      Math.round(spec.baseGold * progressionScale * variance),
    );
    const rewardXp = Math.max(
      20,
      Math.round(spec.baseXp * (1 + (safeGuildLevel - 1) * 0.06)),
    );

    missions.push(
      Object.freeze({
        missionId: `endless_${rank}_g${safeGuildLevel}_c${safeCompleted}_s${safeSeed}_${i}`,
        titleFa,
        rank,
        durationSec,
        recommendedPower,
        rewardGold,
        rewardXp,
        isEndlessGenerated: true,
      }),
    );
  }

  return Object.freeze(missions);
}

/**
 * Evaluates live dispatch progress for an active hunter mission.
 * Strictly keeps `isReadyToClaim: false` until `elapsedSec >= durationSec`.
 */
export function evaluateHunterDispatchProgress(
  mission: EndlessHunterMission,
  startedAtMs: number,
  nowMs: number,
  approach: HunterTacticalApproach,
  squadPower: number,
): HunterDispatchProgress {
  const safeApproach = sanitizeApproach(approach);
  const mod = APPROACH_MODIFIERS[safeApproach];

  const baseDuration = clampFinite(mission?.durationSec, 15, 600, 30);
  const adjustedDurationSec = clampInt(
    Math.round(baseDuration * mod.durationMultiplier),
    15,
    240,
    30,
  );

  const safeStarted = Number.isFinite(startedAtMs) ? Math.max(0, startedAtMs) : 0;
  const safeNow = Number.isFinite(nowMs) ? Math.max(safeStarted, nowMs) : safeStarted;
  const elapsedSec = Math.max(0, (safeNow - safeStarted) / 1000);

  const isReadyToClaim = elapsedSec >= adjustedDurationSec;
  const remainingSec = isReadyToClaim
    ? 0
    : Math.max(1, Math.ceil(adjustedDurationSec - elapsedSec));
  const progressPercent = isReadyToClaim
    ? 100
    : Math.max(0, Math.min(99, Math.round((elapsedSec / adjustedDurationSec) * 100)));

  const safeSquadPower = clampFinite(squadPower, 1, 10_000_000, 1);
  const safeRecommendedPower = clampFinite(mission?.recommendedPower, 1, 10_000_000, 50);
  const powerRatio = safeSquadPower / safeRecommendedPower;
  const rawSuccess = 0.58 + (powerRatio - 1) * 0.45 + mod.successDelta;
  const successChance = roundToTwo(clampFinite(rawSuccess, 0.15, 0.98, 0.58));

  return Object.freeze({
    missionId: typeof mission?.missionId === 'string' ? mission.missionId : 'unknown_mission',
    startedAtMs: safeStarted,
    durationSec: adjustedDurationSec,
    approach: safeApproach,
    remainingSec,
    progressPercent,
    isReadyToClaim,
    successChance,
  });
}

/**
 * D. 10-Room Dungeon Progress & Room Variety.
 * Deterministically builds a 10-room sequence (`roomNumber` 1..10) with
 * Room 5 as `mini_boss`, Room 10 as `boss`, and varied intermediate rooms.
 */
export function buildTenRoomDungeonProgress(
  currentRoom: number,
  seed = 1,
): DungeonTenRoomProgress {
  const safeCurrentRoom = clampInt(currentRoom, 1, 10, 1);
  const safeSeed = clampInt(seed, 0, 2_147_483_647, 1);

  // Guaranteed variety across intermediate rooms [2,3,4,6,7,8,9]
  // With default seed=1 (rot=0), Room 3 is 'trap' ("تله باستانی")
  const baseIntermediateKinds: readonly DungeonRoomKind[] = [
    'combat',
    'trap',
    'treasure',
    'shrine',
    'combat',
    'elite',
    'treasure',
  ];

  // Rotate only rooms [2,4,6,7,8,9] or shift by seed cleanly while ensuring all 5 kinds exist
  const offset = safeSeed <= 1 ? 0 : hashStep(safeSeed, 11) % baseIntermediateKinds.length;
  const intermediateKinds: DungeonRoomKind[] = baseIntermediateKinds.map((_, idx) => {
    return baseIntermediateKinds[(idx + offset) % baseIntermediateKinds.length];
  });

  const intermediateSlots = [2, 3, 4, 6, 7, 8, 9];
  const kindByRoom = new Map<number, DungeonRoomKind>();
  kindByRoom.set(1, 'combat');
  kindByRoom.set(5, 'mini_boss');
  kindByRoom.set(10, 'boss');
  intermediateSlots.forEach((roomNum, idx) => {
    kindByRoom.set(roomNum, intermediateKinds[idx]);
  });

  const rooms: DungeonRoomNode[] = [];
  for (let roomNumber = 1; roomNumber <= 10; roomNumber += 1) {
    const kind = kindByRoom.get(roomNumber) ?? 'combat';
    const labelFa =
      roomNumber === 1 && kind === 'combat'
        ? 'ورودی نگهبانان'
        : DUNGEON_ROOM_LABELS_FA[kind];
    const status: DungeonRoomNode['status'] =
      roomNumber < safeCurrentRoom
        ? 'cleared'
        : roomNumber === safeCurrentRoom
          ? 'current'
          : 'upcoming';

    rooms.push(
      Object.freeze({
        roomNumber,
        kind,
        labelFa,
        status,
      }),
    );
  }

  const clearedCount = Math.max(0, safeCurrentRoom - 1);
  const progressPercent = Math.max(10, Math.min(100, Math.round((safeCurrentRoom / 10) * 100)));
  const currentNode = rooms[safeCurrentRoom - 1];
  const summaryFa = `اتاق ${safeCurrentRoom.toLocaleString('fa-IR')} از ۱۰ — ${currentNode.labelFa}`;

  return Object.freeze({
    totalRooms: 10 as const,
    currentRoom: safeCurrentRoom,
    clearedCount,
    progressPercent,
    rooms: Object.freeze(rooms),
    summaryFa,
  });
}
