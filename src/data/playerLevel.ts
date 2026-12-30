export const PLAYER_XP_REWARDS = {
  CARD_SWIPE: 10,
  BUILD_STRUCTURE: 50,
  WORKSHOP_UPGRADE: 35,
  TRAIN_SOLDIER: 25,
  COLONIZE: 120,
  GALACTIC_EXPEDITION: 60,
  CRISIS_RESOLVE: 40,
  DAILY_QUEST_CLAIM: 75,
  BATTLE_VICTORY: 200,
  BATTLE_PARTICIPATION: 40,
} as const;

export type PlayerXpActivity = keyof typeof PLAYER_XP_REWARDS;

export const BASE_LEVEL_XP_REQUIREMENT = 500;
export const XP_EXPONENTIAL_GROWTH_FACTOR = 2;
export const BASE_LEVEL_GOLD_REWARD = 500;
export const BASE_LEVEL_DIAMOND_REWARD = 10;

/**
 * فرمول رشد تصاعدی تجربه مورد نیاز برای صعود به سطح بعدی:
 * XP_next(L) = 500 * 2^(L - 1)
 * لول ۱ -> ۲: ۵۰۰ | لول ۲ -> ۳: ۱۰۰۰ | لول ۳ -> ۴: ۲۰۰۰ | لول ۴ -> ۵: ۴۰۰۰ ...
 */
export function getXpRequiredForNextLevel(currentLevel: number): number {
  const safeLevel = Math.max(1, Math.floor(currentLevel));
  const scaled =
    BASE_LEVEL_XP_REQUIREMENT * Math.pow(XP_EXPONENTIAL_GROWTH_FACTOR, safeLevel - 1);
  return Math.min(10_000_000, Math.round(scaled));
}

export function getXpGainForActivity(activity: PlayerXpActivity, multiplier = 1): number {
  const base = PLAYER_XP_REWARDS[activity];
  return Math.max(0, Math.round(base * Math.max(0.1, multiplier)));
}

export interface PlayerLevelReward {
  gold: number;
  diamonds: number;
}

export function getLevelUpRewards(targetLevel: number): PlayerLevelReward {
  const tier = Math.max(1, Math.floor(targetLevel) - 1);
  return {
    gold: BASE_LEVEL_GOLD_REWARD * tier,
    diamonds: BASE_LEVEL_DIAMOND_REWARD * tier,
  };
}

export interface PlayerLevelProgress {
  level: number;
  currentXp: number;
  requiredXp: number;
  remainingXp: number;
  progressPercent: number;
  isReadyToLevelUp: boolean;
  excessXp: number;
}

export function resolvePlayerLevelProgress(
  playerLevel?: number,
  playerXp?: number,
): PlayerLevelProgress {
  const level =
    typeof playerLevel === 'number' && Number.isFinite(playerLevel)
      ? Math.max(1, Math.floor(playerLevel))
      : 1;
  const currentXp =
    typeof playerXp === 'number' && Number.isFinite(playerXp)
      ? Math.max(0, Math.floor(playerXp))
      : 0;
  const requiredXp = getXpRequiredForNextLevel(level);
  const remainingXp = Math.max(0, requiredXp - currentXp);
  const progressPercent = Math.min(
    100,
    Math.max(0, Math.round((currentXp / Math.max(1, requiredXp)) * 100)),
  );
  const isReadyToLevelUp = currentXp >= requiredXp;
  const excessXp = Math.max(0, currentXp - requiredXp);

  return {
    level,
    currentXp,
    requiredXp,
    remainingXp,
    progressPercent,
    isReadyToLevelUp,
    excessXp,
  };
}

export interface PlayerXpGainResult {
  level: number;
  currentXp: number;
  gainedXp: number;
  requiredXp: number;
  isReadyToLevelUp: boolean;
}

export function applyPlayerXpGain(
  currentLevel: number | undefined,
  currentXp: number | undefined,
  activity: PlayerXpActivity,
  multiplier = 1,
): PlayerXpGainResult {
  const safeLevel =
    typeof currentLevel === 'number' && Number.isFinite(currentLevel)
      ? Math.max(1, Math.floor(currentLevel))
      : 1;
  const safeXp =
    typeof currentXp === 'number' && Number.isFinite(currentXp)
      ? Math.max(0, Math.floor(currentXp))
      : 0;
  const gainedXp = getXpGainForActivity(activity, multiplier);
  const nextXp = safeXp + gainedXp;
  const requiredXp = getXpRequiredForNextLevel(safeLevel);

  return {
    level: safeLevel,
    currentXp: nextXp,
    gainedXp,
    requiredXp,
    isReadyToLevelUp: nextXp >= requiredXp,
  };
}
