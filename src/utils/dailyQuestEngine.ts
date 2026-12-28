import {
  evaluateActiveDailyQuests,
  getTodayUtcDateKey,
  incrementDailyQuestCounter,
  incrementDailyQuestProgress,
  mergeDailyQuestCounters,
  readPersistedDailyQuestsProgress,
  sanitizeDailyQuestsState,
  VALID_ACTIVE_DAILY_QUEST_KEYS,
  type ActiveDailyQuestKey,
  type DailyQuestCounterKey,
} from '../data/dailyQuests';
import type {
  DailyQuestCounters,
  DailyQuestId,
  DailyQuestsState,
  GameSave,
  OwnedPlanetState,
  PersistedDailyQuestsProgress,
  PlanetResources,
  ResourceKey,
} from '../types/game';

/**
 * Canonical gameplay action types routed into the Daily Quests engine.
 * Every core gameplay mutation dispatches one of these actions so neither
 * active v2 counters nor backward-compatible legacy quest items drift.
 */
export type DailyQuestActionType =
  | 'battle_victory'
  | 'battle_defeat'
  | 'dungeon_floor_clear'
  | 'dungeon_boss_clear'
  | 'hero_upgrade'
  | 'build_structure'
  | 'settlement_upgrade'
  | 'card_swipe'
  | 'resource_sync';

export interface RecordDailyQuestActionOptions {
  /** Updated resources snapshot to sync resource-bound quests against. */
  resources?: Partial<PlanetResources>;
  /** Positive population gain from the action (for legacy grow_population sync). */
  populationDelta?: number;
}

export interface DailyQuestReward {
  gold: number;
  diamonds: number;
  xp: number;
  points: number;
  resourceKey?: ResourceKey;
  resourceAmount?: number;
}

export interface ClaimDailyQuestRewardOptions {
  nowDate?: Date;
  activePlanet?: OwnedPlanetState;
  extraClaimedIds?: readonly string[];
  baselineClearedDungeonsOverride?: number;
  dailyCountersOverride?: DailyQuestCounters;
}

export interface ClaimDailyQuestRewardResult<T extends GameSave = GameSave> {
  nextState: T;
  reward: DailyQuestReward | null;
  claimed: boolean;
  questTitle?: string;
  reason?: 'not_found' | 'not_completed' | 'already_claimed';
}

export interface DailyQuestSummary {
  completedCount: number;
  claimedCount: number;
  totalCount: number;
  unclaimedCount: number;
  hasUnclaimedRewards: boolean;
}

export interface GetDailyQuestSummaryOptions {
  nowDate?: Date;
  activePlanet?: OwnedPlanetState;
  claimedIdsOverride?: readonly string[];
  baselineClearedDungeonsOverride?: number;
  dailyCountersOverride?: DailyQuestCounters;
}

interface ActionMapping {
  counterKey?: DailyQuestCounterKey;
  legacyQuestIds: readonly DailyQuestId[];
}

const ACTION_MAPPINGS: Readonly<Record<DailyQuestActionType, ActionMapping>> = {
  battle_victory: {
    counterKey: 'battles',
    legacyQuestIds: ['play_battle'],
  },
  battle_defeat: {
    // Defeat must NOT complete battlefield_conqueror (victory-only quest).
    legacyQuestIds: [],
  },
  dungeon_floor_clear: {
    counterKey: 'battles',
    legacyQuestIds: ['play_battle'],
  },
  dungeon_boss_clear: {
    counterKey: 'battles',
    legacyQuestIds: ['play_battle'],
  },
  hero_upgrade: {
    counterKey: 'builds',
    legacyQuestIds: ['build_structure'],
  },
  build_structure: {
    counterKey: 'builds',
    legacyQuestIds: ['build_structure'],
  },
  settlement_upgrade: {
    counterKey: 'builds',
    legacyQuestIds: ['build_structure'],
  },
  card_swipe: {
    counterKey: 'cardSwipes',
    legacyQuestIds: ['swipe_cards'],
  },
  resource_sync: {
    legacyQuestIds: [],
  },
};

function resolveSafeDate(nowDate?: Date): Date {
  if (nowDate instanceof Date && Number.isFinite(nowDate.getTime())) {
    return nowDate;
  }
  return new Date();
}

function resolveSafeAmount(amount: number): number {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) {
    return 0;
  }
  return Math.max(0, Math.floor(amount));
}

function resolveEffectiveResources(
  state: GameSave,
  override?: Partial<PlanetResources>,
): Partial<PlanetResources> {
  if (override) return override;
  const activeOwnedPlanet =
    (state.activePlanetId ? state.ownedPlanets?.[state.activePlanetId] : undefined) ??
    state.ownedPlanets?.home_planet;
  return activeOwnedPlanet?.resources ?? state.planet?.resources ?? {};
}

function ensureRolledOverProgress(
  state: Pick<GameSave, 'dailyQuestsProgress' | 'clearedDungeons'>,
  safeNow: Date,
): PersistedDailyQuestsProgress {
  const todayUtcKey = getTodayUtcDateKey(safeNow);
  const clearedDungeonsCount = Array.isArray(state.clearedDungeons)
    ? state.clearedDungeons.length
    : 0;
  const existing = readPersistedDailyQuestsProgress(
    state.dailyQuestsProgress,
    todayUtcKey,
    clearedDungeonsCount,
  );
  if (existing) {
    return existing;
  }
  return {
    dateKey: todayUtcKey,
    claimedIds: [],
    baselineClearedDungeons: clearedDungeonsCount,
    dailyCounters: {
      builds: 0,
      battles: 0,
      cardSwipes: 0,
    },
    updatedAt: safeNow.toISOString(),
  };
}

function filterValidActiveClaimedIds(ids: readonly string[] | undefined): ActiveDailyQuestKey[] {
  if (!Array.isArray(ids)) return [];
  return Array.from(
    new Set(
      ids.filter((id): id is ActiveDailyQuestKey =>
        VALID_ACTIVE_DAILY_QUEST_KEYS.has(id as ActiveDailyQuestKey),
      ),
    ),
  );
}

/**
 * Pure, deterministic dispatcher for all gameplay actions that contribute to daily quests.
 * - Automatically handles UTC day-rollover resets BEFORE applying the new increment.
 * - Updates both canonical v2 `dailyQuestsProgress` counters and backward-compatible
 *   `dailyQuests` items, clamped strictly to each quest's target.
 * - Never mutates the input state or alters `schemaVersion: 2` shape.
 */
export function recordDailyQuestAction<T extends GameSave>(
  state: T,
  actionType: DailyQuestActionType,
  amount = 1,
  nowDate: Date = new Date(),
  options?: RecordDailyQuestActionOptions,
): T {
  const safeNow = resolveSafeDate(nowDate);
  const safeAmount = resolveSafeAmount(amount);
  const mapping = ACTION_MAPPINGS[actionType];
  const resources = resolveEffectiveResources(state, options?.resources);

  // 1. Roll over & update canonical v2 dailyQuestsProgress
  const nextDailyQuestsProgress: PersistedDailyQuestsProgress =
    mapping.counterKey && safeAmount > 0
      ? incrementDailyQuestCounter(state, mapping.counterKey, safeAmount, safeNow)
      : ensureRolledOverProgress(state, safeNow);

  // 2. Roll over & update backward-compatible dailyQuests items (clamped to target)
  let nextDailyQuests: DailyQuestsState = sanitizeDailyQuestsState(
    state.dailyQuests,
    resources,
    safeNow,
  );

  if (safeAmount > 0) {
    for (const questId of mapping.legacyQuestIds) {
      nextDailyQuests = incrementDailyQuestProgress(
        nextDailyQuests,
        questId,
        safeAmount,
        resources,
        safeNow,
      );
    }
  }

  const safePopDelta = resolveSafeAmount(options?.populationDelta ?? 0);
  if (safePopDelta > 0) {
    nextDailyQuests = incrementDailyQuestProgress(
      nextDailyQuests,
      'grow_population',
      safePopDelta,
      resources,
      safeNow,
    );
  }

  return {
    ...state,
    dailyQuests: nextDailyQuests,
    dailyQuestsProgress: nextDailyQuestsProgress,
  };
}

/**
 * Pure, deterministic, idempotent reward claim handler.
 * - Validates UTC day state, completion, and non-claimed status before awarding.
 * - Prevents claiming incomplete quests and prevents double-claiming.
 * - Supports canonical active v2 quests (`wealth_accumulation`, `civilization_growth`,
 *   `battlefield_conqueror`) as well as legacy `DailyQuestId` quests for backward compatibility.
 * - Never mutates the input state.
 */
export function claimDailyQuestReward<T extends GameSave>(
  state: T,
  questId: ActiveDailyQuestKey | DailyQuestId | string,
  options?: ClaimDailyQuestRewardOptions,
): ClaimDailyQuestRewardResult<T> {
  const safeNow = resolveSafeDate(options?.nowDate);
  const todayKey = getTodayUtcDateKey(safeNow);
  const clearedCount = Array.isArray(state.clearedDungeons) ? state.clearedDungeons.length : 0;

  // Canonical active v2 quests
  if (VALID_ACTIVE_DAILY_QUEST_KEYS.has(questId as ActiveDailyQuestKey)) {
    const persistedToday = readPersistedDailyQuestsProgress(
      state.dailyQuestsProgress,
      todayKey,
      clearedCount,
    );

    const mergedClaimedIds = filterValidActiveClaimedIds([
      ...(persistedToday?.claimedIds ?? []),
      ...(options?.extraClaimedIds ?? []),
    ]);

    const resolvedBaseline =
      typeof options?.baselineClearedDungeonsOverride === 'number' &&
      Number.isFinite(options.baselineClearedDungeonsOverride)
        ? Math.max(0, Math.floor(options.baselineClearedDungeonsOverride))
        : (persistedToday?.baselineClearedDungeons ?? clearedCount);

    const mergedCounters = mergeDailyQuestCounters(
      persistedToday?.dailyCounters,
      options?.dailyCountersOverride,
    );

    const evaluated = evaluateActiveDailyQuests(state, {
      dateKey: todayKey,
      activePlanet: options?.activePlanet,
      claimedIdsOverride: mergedClaimedIds,
      baselineClearedDungeonsOverride: resolvedBaseline,
      dailyCountersOverride: mergedCounters,
    });

    const targetQuest = evaluated.find((q) => q.id === questId);
    if (!targetQuest) {
      return {
        nextState: state,
        reward: null,
        claimed: false,
        reason: 'not_found',
      };
    }

    if (targetQuest.claimed) {
      return {
        nextState: state,
        reward: null,
        claimed: false,
        questTitle: targetQuest.title,
        reason: 'already_claimed',
      };
    }

    if (!targetQuest.completed) {
      return {
        nextState: state,
        reward: null,
        claimed: false,
        questTitle: targetQuest.title,
        reason: 'not_completed',
      };
    }

    const rewardGold = Math.max(0, Math.floor(targetQuest.rewardGold));
    const rewardDiamonds = Math.max(0, Math.floor(targetQuest.rewardDiamonds));
    const nextClaimedIds = filterValidActiveClaimedIds([...mergedClaimedIds, targetQuest.id]);

    const nextProgress: PersistedDailyQuestsProgress = {
      dateKey: todayKey,
      claimedIds: nextClaimedIds,
      baselineClearedDungeons: resolvedBaseline,
      ...(mergedCounters ? { dailyCounters: mergedCounters } : {}),
      updatedAt: safeNow.toISOString(),
    };

    const currentGold = Math.max(0, Math.floor(state.gold ?? 0));
    const currentDiamonds = Math.max(0, Math.floor(state.diamonds ?? 0));

    const nextState: T = {
      ...state,
      gold: currentGold + rewardGold,
      diamonds: currentDiamonds + rewardDiamonds,
      dailyQuestsProgress: nextProgress,
    };

    return {
      nextState,
      reward: {
        gold: rewardGold,
        diamonds: rewardDiamonds,
        xp: 0,
        points: 0,
      },
      claimed: true,
      questTitle: targetQuest.title,
    };
  }

  // Backward-compatible legacy DailyQuestId claiming
  const resources = resolveEffectiveResources(state);
  const normalizedLegacy = sanitizeDailyQuestsState(state.dailyQuests, resources, safeNow);
  const targetLegacy = normalizedLegacy.quests.find((q) => q.id === questId);
  if (!targetLegacy) {
    return {
      nextState: state,
      reward: null,
      claimed: false,
      reason: 'not_found',
    };
  }

  if (targetLegacy.claimed) {
    return {
      nextState: state,
      reward: null,
      claimed: false,
      questTitle: targetLegacy.title,
      reason: 'already_claimed',
    };
  }

  if (targetLegacy.current < targetLegacy.target) {
    return {
      nextState: state,
      reward: null,
      claimed: false,
      questTitle: targetLegacy.title,
      reason: 'not_completed',
    };
  }

  const rewardGold = Math.max(0, Math.floor(targetLegacy.rewardGold ?? 0));
  const rewardDiamonds = Math.max(0, Math.floor(targetLegacy.rewardDiamonds ?? 0));
  const rewardXp = Math.max(0, Math.floor(targetLegacy.rewardXp ?? 0));
  const rewardPoints = Math.max(0, Math.floor(targetLegacy.rewardPoints ?? 0));
  const rewardResourceKey = targetLegacy.rewardResourceKey;
  const rewardResourceAmount = Math.max(0, Math.floor(targetLegacy.rewardResourceAmount ?? 0));

  const nextLegacyQuests: DailyQuestsState = {
    ...normalizedLegacy,
    quests: normalizedLegacy.quests.map((q) =>
      q.id === targetLegacy.id ? { ...q, claimed: true } : q,
    ),
  };

  const currentGold = Math.max(0, Math.floor(state.gold ?? 0));
  const currentDiamonds = Math.max(0, Math.floor(state.diamonds ?? 0));
  const currentXp = Math.max(0, Math.floor(state.playerXp ?? 0));
  const currentPoints = Math.max(0, Math.floor(state.questPoints ?? 0));

  const nextState: T = {
    ...state,
    gold: currentGold + rewardGold,
    diamonds: currentDiamonds + rewardDiamonds,
    playerXp: currentXp + rewardXp,
    questPoints: currentPoints + rewardPoints,
    dailyQuests: nextLegacyQuests,
  };

  return {
    nextState,
    reward: {
      gold: rewardGold,
      diamonds: rewardDiamonds,
      xp: rewardXp,
      points: rewardPoints,
      resourceKey: rewardResourceKey,
      resourceAmount: rewardResourceAmount,
    },
    claimed: true,
    questTitle: targetLegacy.title,
  };
}

/**
 * Pure badge/UI indicator helper summarizing today's active daily quest progress.
 */
export function getDailyQuestSummary(
  state: GameSave,
  options?: GetDailyQuestSummaryOptions,
): DailyQuestSummary {
  const safeNow = resolveSafeDate(options?.nowDate);
  const todayKey = getTodayUtcDateKey(safeNow);

  const quests = evaluateActiveDailyQuests(state, {
    dateKey: todayKey,
    activePlanet: options?.activePlanet,
    claimedIdsOverride: options?.claimedIdsOverride,
    baselineClearedDungeonsOverride: options?.baselineClearedDungeonsOverride,
    dailyCountersOverride: options?.dailyCountersOverride,
  });

  const totalCount = quests.length;
  const claimedCount = quests.filter((q) => q.claimed).length;
  const completedCount = quests.filter((q) => q.completed || q.claimed).length;
  const unclaimedCount = quests.filter((q) => q.completed && !q.claimed).length;

  return {
    completedCount,
    claimedCount,
    totalCount,
    unclaimedCount,
    hasUnclaimedRewards: unclaimedCount > 0,
  };
}
