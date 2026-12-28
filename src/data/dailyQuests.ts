import type {
  DailyQuestCounters,
  DailyQuestId,
  DailyQuestItem,
  DailyQuestsState,
  GameSave,
  OwnedPlanetState,
  PersistedDailyQuestsProgress,
  PlanetResources,
  ResourceKey,
} from '../types/game';

import {
  BATTLE_ENERGY_CONFIG,
  resolveBattleEnergyState,
  type ResolvedBattleEnergy,
} from '../utils/rpgProgression';

export const INITIAL_DIAMONDS = 50;
export const INITIAL_GOLD = 1500;
export const BATTLE_WIN_DIAMOND_REWARD = 2;
export const BATTLE_WIN_GOLD_REWARD_BASE = 150;
export const maxBattleEnergy = BATTLE_ENERGY_CONFIG.maxEnergy;
export const MAX_BATTLE_ENERGY = BATTLE_ENERGY_CONFIG.maxEnergy;
export const BATTLE_ENERGY_RECHARGE_MS = BATTLE_ENERGY_CONFIG.regenIntervalMs;
export const BATTLE_ENERGY_REFILL_DIAMOND_COST = BATTLE_ENERGY_CONFIG.refillDiamondCost;

export { resolveBattleEnergyState };
export type { ResolvedBattleEnergy };

export function getTodayUtcDateKey(referenceDate = new Date()): string {
  const safeDate = Number.isFinite(referenceDate.getTime()) ? referenceDate : new Date();
  return safeDate.toISOString().split('T')[0];
}

export function getTodayDateKey(referenceDate = new Date()): string {
  return getTodayUtcDateKey(referenceDate);
}

interface DailyQuestTemplate {
  id: DailyQuestId;
  title: string;
  description: string;
  target: number;
  rewardDiamonds: number;
  rewardGold: number;
  rewardXp: number;
  rewardPoints: number;
  rewardResourceKey: ResourceKey;
  rewardResourceAmount: number;
  resourceBoundKey?: ResourceKey;
}

const RESOURCE_MILESTONE_POOL: readonly DailyQuestTemplate[] = [
  {
    id: 'grow_population',
    title: 'رشد جمعیت به ۵۰۰',
    description: 'جمعیت سیاره خود را به ۵۰۰ واحد برسانید یا ۵۰۰ واحد رشد دهید',
    target: 500,
    rewardDiamonds: 6,
    rewardGold: 180,
    rewardXp: 75,
    rewardPoints: 100,
    rewardResourceKey: 'power',
    rewardResourceAmount: 100,
    resourceBoundKey: 'population',
  },
  {
    id: 'reach_energy',
    title: 'ذخیره ۶۰۰ انرژی',
    description: 'ذخیره انرژی سیاره را به حداقل ۶۰۰ واحد برسانید',
    target: 600,
    rewardDiamonds: 6,
    rewardGold: 160,
    rewardXp: 70,
    rewardPoints: 100,
    rewardResourceKey: 'wisdom',
    rewardResourceAmount: 90,
    resourceBoundKey: 'energy',
  },
  {
    id: 'reach_power',
    title: 'قدرت نظامی ۳۰۰',
    description: 'قدرت نظامی سیاره را به ۳۰۰ واحد برسانید',
    target: 300,
    rewardDiamonds: 7,
    rewardGold: 200,
    rewardXp: 85,
    rewardPoints: 120,
    rewardResourceKey: 'energy',
    rewardResourceAmount: 180,
    resourceBoundKey: 'power',
  },
  {
    id: 'reach_wisdom',
    title: 'گنجینه ۴۰۰ دانش',
    description: 'دانش تمدن را به ۴۰۰ واحد برسانید',
    target: 400,
    rewardDiamonds: 7,
    rewardGold: 220,
    rewardXp: 90,
    rewardPoints: 120,
    rewardResourceKey: 'population',
    rewardResourceAmount: 80,
    resourceBoundKey: 'wisdom',
  },
];

const ACTION_QUEST_POOL: readonly DailyQuestTemplate[] = [
  {
    id: 'swipe_cards',
    title: '۱۰ بار کارت بزن',
    description: '۱۰ کارت رویداد را بررسی کن و تصمیم بگیر',
    target: 10,
    rewardDiamonds: 5,
    rewardGold: 150,
    rewardXp: 65,
    rewardPoints: 90,
    rewardResourceKey: 'energy',
    rewardResourceAmount: 150,
  },
  {
    id: 'play_battle',
    title: '۱ نبرد در کلسیوم',
    description: 'با تیم قهرمانان خود در ۱ نبرد کلسیوم شرکت کن',
    target: 1,
    rewardDiamonds: 6,
    rewardGold: 200,
    rewardXp: 85,
    rewardPoints: 110,
    rewardResourceKey: 'wisdom',
    rewardResourceAmount: 80,
  },
  {
    id: 'build_structure',
    title: 'توسعه دهکده (۱ ساخت‌وساز)',
    description: 'حداقل ۱ ساختمان یا ارتقای ساخت‌وساز در سیاره انجام دهید',
    target: 1,
    rewardDiamonds: 8,
    rewardGold: 250,
    rewardXp: 95,
    rewardPoints: 130,
    rewardResourceKey: 'energy',
    rewardResourceAmount: 200,
  },
];

const ALL_TEMPLATES_BY_ID: ReadonlyMap<DailyQuestId, DailyQuestTemplate> = new Map(
  [...RESOURCE_MILESTONE_POOL, ...ACTION_QUEST_POOL].map((tpl) => [tpl.id, tpl]),
);

function hashDateKey(dateKey: string): number {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i += 1) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function templateToQuestItem(
  tpl: DailyQuestTemplate,
  resources?: Partial<PlanetResources>,
): DailyQuestItem {
  const initialResValue =
    tpl.resourceBoundKey && resources
      ? Math.max(0, Math.floor(resources[tpl.resourceBoundKey] ?? 0))
      : 0;
  return {
    id: tpl.id,
    title: tpl.title,
    description: tpl.description,
    current: Math.min(tpl.target, initialResValue),
    target: tpl.target,
    rewardDiamonds: tpl.rewardDiamonds,
    rewardGold: tpl.rewardGold,
    rewardXp: tpl.rewardXp,
    rewardPoints: tpl.rewardPoints,
    rewardResourceKey: tpl.rewardResourceKey,
    rewardResourceAmount: tpl.rewardResourceAmount,
    claimed: false,
  };
}

export function createDefaultDailyQuests(
  dateKey = getTodayDateKey(),
  resources?: Partial<PlanetResources>,
): DailyQuestsState {
  const seed = hashDateKey(dateKey);

  // هر روز بر اساس تاریخ، ۱ ماموریت منبع + ۲ ماموریت متنوع دیگر (یا ۲ منبع + ۱ اکشن) تولید می‌شود
  const resIdxA = seed % RESOURCE_MILESTONE_POOL.length;
  const resIdxB = (resIdxA + 1 + ((seed >>> 3) % (RESOURCE_MILESTONE_POOL.length - 1))) %
    RESOURCE_MILESTONE_POOL.length;
  const actIdxA = (seed >>> 5) % ACTION_QUEST_POOL.length;
  const actIdxB = (actIdxA + 1 + ((seed >>> 7) % (ACTION_QUEST_POOL.length - 1))) %
    ACTION_QUEST_POOL.length;

  const useTwoResources = (seed & 1) === 1;
  const selectedTemplates: DailyQuestTemplate[] = useTwoResources
    ? [
        RESOURCE_MILESTONE_POOL[resIdxA],
        RESOURCE_MILESTONE_POOL[resIdxB],
        ACTION_QUEST_POOL[actIdxA],
      ]
    : [
        ACTION_QUEST_POOL[actIdxA],
        ACTION_QUEST_POOL[actIdxB],
        RESOURCE_MILESTONE_POOL[resIdxA],
      ];

  return {
    dateKey,
    quests: selectedTemplates.map((tpl) => templateToQuestItem(tpl, resources)),
  };
}

function resolveResourceSyncValue(
  questId: DailyQuestId,
  currentOrPopulation: number | Partial<PlanetResources>,
): number {
  if (typeof currentOrPopulation === 'number') {
    return questId === 'grow_population'
      ? Math.max(0, Math.floor(currentOrPopulation))
      : 0;
  }
  const tpl = ALL_TEMPLATES_BY_ID.get(questId);
  if (!tpl?.resourceBoundKey) return 0;
  return Math.max(0, Math.floor(currentOrPopulation[tpl.resourceBoundKey] ?? 0));
}

export function sanitizeDailyQuestsState(
  raw: DailyQuestsState | undefined,
  currentPopulationOrResources: number | Partial<PlanetResources> = 0,
  referenceDate = new Date(),
): DailyQuestsState {
  const today = getTodayDateKey(referenceDate);
  const resourceMap: Partial<PlanetResources> | undefined =
    typeof currentPopulationOrResources === 'number'
      ? { population: currentPopulationOrResources }
      : currentPopulationOrResources;

  const generatedToday = createDefaultDailyQuests(today, resourceMap);

  if (
    !raw ||
    typeof raw !== 'object' ||
    raw.dateKey !== today ||
    !Array.isArray(raw.quests) ||
    raw.quests.length === 0
  ) {
    return generatedToday;
  }

  const rawById = new Map<string, DailyQuestItem>();
  for (const item of raw.quests) {
    if (item && typeof item.id === 'string' && ALL_TEMPLATES_BY_ID.has(item.id as DailyQuestId)) {
      rawById.set(item.id, item);
    }
  }

  const orderedIds = generatedToday.quests.map((q) => q.id);
  const mergedQuests: DailyQuestItem[] = orderedIds.map((id, idx) => {
    const def = generatedToday.quests[idx];
    const existing = rawById.get(id);
    if (!existing) {
      return def;
    }

    const rawCurrent =
      typeof existing.current === 'number' && Number.isFinite(existing.current)
        ? Math.max(0, Math.floor(existing.current))
        : 0;
    const resourceSynced = resolveResourceSyncValue(id, currentPopulationOrResources);
    const syncedCurrent = Math.min(def.target, Math.max(rawCurrent, resourceSynced));

    return {
      ...def,
      current: syncedCurrent,
      claimed: Boolean(existing.claimed),
    };
  });

  return {
    dateKey: today,
    quests: mergedQuests,
  };
}

export function incrementDailyQuestProgress(
  state: DailyQuestsState | undefined,
  questId: DailyQuestId,
  delta: number,
  currentPopulationOrResources: number | Partial<PlanetResources> = 0,
  referenceDate = new Date(),
): DailyQuestsState {
  const normalized = sanitizeDailyQuestsState(state, currentPopulationOrResources, referenceDate);
  const safeDelta = Number.isFinite(delta) ? Math.max(0, Math.floor(delta)) : 0;

  return {
    ...normalized,
    quests: normalized.quests.map((quest) => {
      const resourceVal = resolveResourceSyncValue(quest.id, currentPopulationOrResources);
      if (quest.id !== questId) {
        if (resourceVal > quest.current) {
          return {
            ...quest,
            current: Math.min(quest.target, resourceVal),
          };
        }
        return quest;
      }

      const nextCurrent = Math.min(
        quest.target,
        Math.max(quest.current + safeDelta, resourceVal),
      );

      return {
        ...quest,
        current: nextCurrent,
      };
    }),
  };
}

export type DailyQuestCounterKey = keyof DailyQuestCounters;

export type ActiveDailyQuestKey =
  | 'wealth_accumulation'
  | 'civilization_growth'
  | 'battlefield_conqueror';

export const VALID_ACTIVE_DAILY_QUEST_KEYS: ReadonlySet<ActiveDailyQuestKey> = new Set([
  'wealth_accumulation',
  'civilization_growth',
  'battlefield_conqueror',
]);

export interface EvaluatedActiveDailyQuest {
  id: ActiveDailyQuestKey;
  title: string;
  description: string;
  icon: 'gold' | 'civilization' | 'battle';
  current: number;
  target: number;
  progressLabel: string;
  rewardGold: number;
  rewardDiamonds: number;
  completed: boolean;
  claimed: boolean;
}

export interface EvaluateActiveDailyQuestsOptions {
  activePlanet?: OwnedPlanetState;
  dateKey?: string;
  claimedIdsOverride?: readonly string[];
  baselineClearedDungeonsOverride?: number;
  dailyCountersOverride?: DailyQuestCounters;
}

const MAX_DAILY_COUNTER_VALUE = 100_000;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function safeNonNegativeInt(value: unknown, fallback = 0, max = Number.MAX_SAFE_INTEGER): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : fallback;
  return Math.min(max, Math.max(0, num));
}

function normalizeCounterRecord(raw: unknown): DailyQuestCounters | undefined {
  if (!isPlainRecord(raw)) return undefined;
  const hasAnyValid =
    (typeof raw.builds === 'number' && Number.isFinite(raw.builds)) ||
    (typeof raw.battles === 'number' && Number.isFinite(raw.battles)) ||
    (typeof raw.cardSwipes === 'number' && Number.isFinite(raw.cardSwipes));
  if (!hasAnyValid) return undefined;

  return {
    builds: safeNonNegativeInt(raw.builds, 0, MAX_DAILY_COUNTER_VALUE),
    battles: safeNonNegativeInt(raw.battles, 0, MAX_DAILY_COUNTER_VALUE),
    cardSwipes: safeNonNegativeInt(raw.cardSwipes, 0, MAX_DAILY_COUNTER_VALUE),
  };
}

export function mergeDailyQuestCounters(
  ...sources: Array<DailyQuestCounters | undefined>
): DailyQuestCounters | undefined {
  let hasAny = false;
  let builds = 0;
  let battles = 0;
  let cardSwipes = 0;

  for (const src of sources) {
    if (!src) continue;
    hasAny = true;
    builds = Math.max(builds, safeNonNegativeInt(src.builds, 0, MAX_DAILY_COUNTER_VALUE));
    battles = Math.max(battles, safeNonNegativeInt(src.battles, 0, MAX_DAILY_COUNTER_VALUE));
    cardSwipes = Math.max(
      cardSwipes,
      safeNonNegativeInt(src.cardSwipes, 0, MAX_DAILY_COUNTER_VALUE),
    );
  }

  return hasAny ? { builds, battles, cardSwipes } : undefined;
}

export function readPersistedDailyQuestsProgress(
  rawProgress: GameSave['dailyQuestsProgress'] | unknown,
  expectedUtcDateKey?: string,
  fallbackBaselineClearedDungeons = 0,
): PersistedDailyQuestsProgress | null {
  if (!isPlainRecord(rawProgress)) return null;
  const rawDateKey = typeof rawProgress.dateKey === 'string' ? rawProgress.dateKey.trim() : '';
  if (!rawDateKey) return null;
  if (expectedUtcDateKey && rawDateKey !== expectedUtcDateKey) return null;

  const claimedIds = Array.isArray(rawProgress.claimedIds)
    ? Array.from(
        new Set(
          rawProgress.claimedIds
            .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
            .map((id) => id.trim()),
        ),
      )
    : [];

  const baselineClearedDungeons =
    typeof rawProgress.baselineClearedDungeons === 'number' &&
    Number.isFinite(rawProgress.baselineClearedDungeons)
      ? safeNonNegativeInt(rawProgress.baselineClearedDungeons, 0, 1000)
      : safeNonNegativeInt(fallbackBaselineClearedDungeons, 0, 1000);

  const dailyCounters = normalizeCounterRecord(rawProgress.dailyCounters);
  const updatedAt =
    typeof rawProgress.updatedAt === 'string' && rawProgress.updatedAt.trim().length > 0
      ? rawProgress.updatedAt.trim()
      : new Date().toISOString();

  return {
    dateKey: rawDateKey,
    claimedIds,
    baselineClearedDungeons,
    ...(dailyCounters ? { dailyCounters } : {}),
    updatedAt,
  };
}

export function incrementDailyQuestCounter(
  save: Pick<GameSave, 'dailyQuestsProgress' | 'clearedDungeons'>,
  counterKey: DailyQuestCounterKey,
  delta = 1,
  referenceDate = new Date(),
): PersistedDailyQuestsProgress {
  const safeDate = Number.isFinite(referenceDate.getTime()) ? referenceDate : new Date();
  const todayUtcKey = getTodayUtcDateKey(safeDate);
  const nowIso = safeDate.toISOString();
  const clearedDungeonsCount = Array.isArray(save.clearedDungeons)
    ? save.clearedDungeons.length
    : 0;
  const safeDelta = safeNonNegativeInt(delta, 0, MAX_DAILY_COUNTER_VALUE);

  const existing = readPersistedDailyQuestsProgress(
    save.dailyQuestsProgress,
    todayUtcKey,
    clearedDungeonsCount,
  );

  if (existing) {
    const baseCounters: DailyQuestCounters = existing.dailyCounters ?? {
      builds: 0,
      battles: 0,
      cardSwipes: 0,
    };
    const nextCounters: DailyQuestCounters = {
      ...baseCounters,
      [counterKey]: Math.min(MAX_DAILY_COUNTER_VALUE, baseCounters[counterKey] + safeDelta),
    };
    return {
      dateKey: todayUtcKey,
      claimedIds: existing.claimedIds,
      baselineClearedDungeons: existing.baselineClearedDungeons,
      dailyCounters: nextCounters,
      updatedAt: nowIso,
    };
  }

  const freshCounters: DailyQuestCounters = {
    builds: 0,
    battles: 0,
    cardSwipes: 0,
    [counterKey]: Math.min(MAX_DAILY_COUNTER_VALUE, safeDelta),
  };

  return {
    dateKey: todayUtcKey,
    claimedIds: [],
    baselineClearedDungeons: clearedDungeonsCount,
    dailyCounters: freshCounters,
    updatedAt: nowIso,
  };
}

export function evaluateActiveDailyQuests(
  gameSave: GameSave,
  options?: EvaluateActiveDailyQuestsOptions,
): EvaluatedActiveDailyQuest[] {
  const todayKey = options?.dateKey ?? getTodayUtcDateKey();
  const seed = hashDateKey(todayKey);
  const clearedDungeonsCount = Array.isArray(gameSave.clearedDungeons)
    ? gameSave.clearedDungeons.length
    : 0;

  const persistedToday = readPersistedDailyQuestsProgress(
    gameSave.dailyQuestsProgress,
    todayKey,
    clearedDungeonsCount,
  );

  const claimedSet = new Set<string>(
    options?.claimedIdsOverride ?? persistedToday?.claimedIds ?? [],
  );

  const baselineClearedDungeons =
    typeof options?.baselineClearedDungeonsOverride === 'number' &&
    Number.isFinite(options.baselineClearedDungeonsOverride)
      ? Math.max(0, Math.floor(options.baselineClearedDungeonsOverride))
      : (persistedToday?.baselineClearedDungeons ?? clearedDungeonsCount);

  const effectiveCounters = mergeDailyQuestCounters(
    persistedToday?.dailyCounters,
    options?.dailyCountersOverride,
  );
  const hasDailyCounters = Boolean(effectiveCounters);

  const currentGold = Math.max(0, Math.floor(gameSave.gold ?? 0));
  const resolvedActivePlanet =
    options?.activePlanet ??
    (gameSave.activePlanetId ? gameSave.ownedPlanets?.[gameSave.activePlanetId] : undefined) ??
    gameSave.ownedPlanets?.home_planet;
  const currentPopulation = Math.max(
    0,
    Math.floor(
      resolvedActivePlanet?.resources.population ?? gameSave.planet.resources.population ?? 0,
    ),
  );
  const logs = gameSave.activityLogs ?? [];

  // ۱) انباشت ثروت: هدف سکه طلا بر اساس تاریخ UTC امروز
  const goldTargets = [1500, 1800, 2000, 2500];
  const goldTarget = goldTargets[seed % goldTargets.length];
  const wealthRewardGold = 250 + (seed % 4) * 50;
  const wealthRewardDiamonds = 5 + (seed % 3);
  const wealthCurrent = Math.min(goldTarget, currentGold);
  const wealthCompleted = currentGold >= goldTarget;

  // ۲) توسعه تمدن: ارتقای ساختمان یا رسیدن به جمعیت هدف
  const popTargets = [150, 200, 250, 300];
  const popTarget = popTargets[(seed >>> 2) % popTargets.length];
  const civRewardGold = 300 + ((seed >>> 3) % 4) * 50;
  const civRewardDiamonds = 6 + ((seed >>> 2) % 3);

  const todayBuildLogsCount = logs.filter(
    (entry) =>
      entry.kind === 'build' &&
      typeof entry.createdAt === 'string' &&
      entry.createdAt.startsWith(todayKey),
  ).length;

  // fallback ایمن فقط در نبود dailyCounters روی ذخیره‌های قدیمی
  const legacyBuildProgress =
    !hasDailyCounters && gameSave.dailyQuests && gameSave.dailyQuests.dateKey === todayKey
      ? (gameSave.dailyQuests.quests.find((q) => q.id === 'build_structure')?.current ?? 0)
      : 0;

  const buildsToday = Math.max(
    effectiveCounters?.builds ?? 0,
    todayBuildLogsCount,
    legacyBuildProgress,
  );
  const hasUpgradedBuildingToday = buildsToday >= 1;
  const civCompleted = hasUpgradedBuildingToday || currentPopulation >= popTarget;
  const civCurrent = civCompleted ? popTarget : Math.min(popTarget, currentPopulation);
  const civProgressLabel = hasUpgradedBuildingToday
    ? 'ساختمان ارتقا یافت ✓'
    : `${civCurrent.toLocaleString('fa-IR')} / ${popTarget.toLocaleString('fa-IR')} جمعیت`;

  // ۳) فاتح میدان: پیروزی در حداقل یک نبرد یا دانجن
  const battleTarget = 1;
  const battleRewardGold = 350 + ((seed >>> 4) % 4) * 50;
  const battleRewardDiamonds = 7 + ((seed >>> 3) % 4);

  const todayVictoryLogsCount = logs.filter(
    (entry) =>
      entry.kind === 'battle' &&
      !entry.id.includes('defeat') &&
      typeof entry.createdAt === 'string' &&
      entry.createdAt.startsWith(todayKey),
  ).length;

  const legacyBattleProgress =
    !hasDailyCounters && gameSave.dailyQuests && gameSave.dailyQuests.dateKey === todayKey
      ? (gameSave.dailyQuests.quests.find((q) => q.id === 'play_battle')?.current ?? 0)
      : 0;

  const newDungeonsToday = Math.max(0, clearedDungeonsCount - baselineClearedDungeons);

  const battlesWonToday = Math.max(
    effectiveCounters?.battles ?? 0,
    todayVictoryLogsCount,
    newDungeonsToday,
    legacyBattleProgress,
  );
  const battleCurrent = Math.min(battleTarget, battlesWonToday);
  const battleCompleted = battlesWonToday >= battleTarget;

  return [
    {
      id: 'wealth_accumulation',
      title: 'انباشت ثروت',
      description: `موجودی سکه طلای سیاره خود را به ${goldTarget.toLocaleString('fa-IR')} سکه برسانید.`,
      icon: 'gold',
      current: wealthCurrent,
      target: goldTarget,
      progressLabel: `${wealthCurrent.toLocaleString('fa-IR')} / ${goldTarget.toLocaleString('fa-IR')} طلا`,
      rewardGold: wealthRewardGold,
      rewardDiamonds: wealthRewardDiamonds,
      completed: wealthCompleted,
      claimed: claimedSet.has('wealth_accumulation'),
    },
    {
      id: 'civilization_growth',
      title: 'توسعه تمدن',
      description: `یک ساختمان را ارتقا دهید/بسازید یا جمعیت سیاره را به ${popTarget.toLocaleString('fa-IR')} نفر برسانید.`,
      icon: 'civilization',
      current: civCurrent,
      target: popTarget,
      progressLabel: civProgressLabel,
      rewardGold: civRewardGold,
      rewardDiamonds: civRewardDiamonds,
      completed: civCompleted,
      claimed: claimedSet.has('civilization_growth'),
    },
    {
      id: 'battlefield_conqueror',
      title: 'فاتح میدان',
      description: 'در حداقل ۱ نبرد (کلسیوم، فتح کهکشانی، جهنم) یا دانجن پیروز شوید.',
      icon: 'battle',
      current: battleCurrent,
      target: battleTarget,
      progressLabel: `${battleCurrent.toLocaleString('fa-IR')} / ${battleTarget.toLocaleString('fa-IR')} پیروزی`,
      rewardGold: battleRewardGold,
      rewardDiamonds: battleRewardDiamonds,
      completed: battleCompleted,
      claimed: claimedSet.has('battlefield_conqueror'),
    },
  ];
}

export function hasClaimableActiveDailyQuest(
  gameSave: GameSave,
  options?: EvaluateActiveDailyQuestsOptions,
): boolean {
  return evaluateActiveDailyQuests(gameSave, options).some(
    (quest) => quest.completed && !quest.claimed,
  );
}
