/**
 * Pure, deterministic, SSR/test-safe Progressive Disclosure, Starter Next-Step
 * Quest Chain, and Quick World Summary engine for «تکوین: معمار سیارات».
 *
 * Design guarantees:
 * - Zero side effects on import; zero mandatory `window`/`document`/`WebGL` deps.
 * - All numeric inputs guarded with `Number.isFinite` and safely clamped.
 * - Preserves `schemaVersion: 2` and `saveId` isolation.
 * - Backward compatible: legacy saves with prior progress retain all unlocked panels.
 */

import type { GameSave, OwnedPlanetState } from '../types/game';
import type { VisibleHudFeatures } from './hudUnlockRules';

export type ProgressiveUnlockTier = 0 | 1 | 2 | 3 | 4 | 5;

export type ProgressivePanelId =
  | 'terraforming'
  | 'build'
  | 'cards'
  | 'iran_shahr_geography'
  | 'hunter_guild'
  | 'dungeon'
  | 'market'
  | 'planet'
  | 'quests'
  | 'army'
  | 'battle'
  | 'evolution'
  | 'hotel'
  | 'council_hall'
  | 'conquest_roadmap'
  | 'store_hub'
  | 'diplomacy'
  | 'dao_laws'
  | 'galaxy'
  | 'shipyard'
  | 'fleets'
  | 'colonies'
  | 'hell'
  | 'alchemy'
  | 'genetics'
  | 'archaeology'
  | 'clan'
  | 'pvp'
  | 'world_boss'
  | 'megastructures';

export interface ProgressiveUnlockNotification {
  readonly tier: ProgressiveUnlockTier;
  readonly id: string;
  readonly titleFa: string;
  readonly messageFa: string;
  readonly badgeIcon: string;
  readonly unlockedPanelsFa: readonly string[];
}

export interface ProgressiveUnlockInput {
  readonly saveId?: string | null;
  readonly playerLevel?: number | null;
  readonly houseUpgradeLevel?: number | null;
  readonly constructedPlotsCount?: number | null;
  readonly totalActions?: number | null;
  readonly cardsAnswered?: number | null;
  readonly terraformingRevision?: number | null;
  readonly clearedDungeonsCount?: number | null;
  readonly coloniesCount?: number | null;
  readonly shipsCount?: number | null;
  readonly fleetsCount?: number | null;
  readonly hasFleet?: boolean | null;
  readonly heroesCount?: number | null;
  readonly comprehendedDaoCount?: number | null;
  readonly unlockedHellLayer?: number | null;
  readonly isHellActive?: boolean | null;
  readonly era?: number | null;
  readonly tutorialCompleted?: boolean | null;
  readonly progressiveUnlockTier?: number | null;
  readonly isIranShahrActive?: boolean | null;
  readonly hunterDispatchesCount?: number | null;
  readonly marketVisited?: boolean | null;
  readonly totalBattles?: number | null;
  readonly activeDecreeSelected?: boolean | null;
  readonly diplomacyActionsCount?: number | null;
  readonly completedStarterStepIds?: readonly string[] | null;
}

export interface ProgressiveUnlockEvaluation {
  readonly tier: ProgressiveUnlockTier;
  readonly isLegacyGrandfathered: boolean;
  readonly isStarterPhase: boolean;
  readonly visiblePanels: Readonly<Record<ProgressivePanelId, boolean>>;
  readonly hudFeatures: VisibleHudFeatures;
  readonly showPlanetViewToggle: boolean;
  readonly showSecondaryHubAdvancedServices: boolean;
  readonly showSideAdvisorAndCompass: boolean;
  readonly unlockNotification: ProgressiveUnlockNotification | null;
}

export type NextStepTargetAction =
  | 'terraform'
  | 'build'
  | 'cards'
  | 'hunter_guild'
  | 'market_shop'
  | 'dungeon'
  | 'council_hall'
  | 'laws_hall';

export interface StarterNextStepQuest {
  readonly id: string;
  readonly stepNumber: number;
  readonly totalSteps: number;
  readonly titleFa: string;
  readonly oneLineFa: string;
  readonly ctaLabelFa: string;
  readonly targetAction: NextStepTargetAction;
  readonly targetTutorialId: string | null;
  readonly completed: boolean;
}

export interface NextStepQuestEvaluation {
  readonly activeStep: StarterNextStepQuest | null;
  readonly completedCount: number;
  readonly totalSteps: number;
  readonly isAllStarterStepsCompleted: boolean;
  readonly steps: readonly StarterNextStepQuest[];
}

export interface WorldQuickPlanetItem {
  readonly id: string;
  readonly name: string;
  readonly seedId: string;
  readonly seedTitleFa: string;
  readonly icon: string;
  readonly isHome: boolean;
  readonly isActive: boolean;
  readonly era: number;
}

export interface WorldQuickAccessSummary {
  readonly saveId: string;
  readonly planetName: string;
  readonly seedTitleFa: string;
  readonly playerLevel: number;
  readonly era: number;
  readonly mainHouseLevel?: number;
  readonly population?: number;
  readonly buildingsCount?: number;
  readonly syncLabel: string;
  readonly totalWorldsCount: number;
  readonly ownedPlanets: readonly WorldQuickPlanetItem[];
}

function safeNonNegInt(value: number | null | undefined, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return Math.floor(value);
}

function safePositiveInt(value: number | null | undefined, fallback = 1): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 1) {
    return fallback;
  }
  return Math.floor(value);
}

function clampTier(raw: number | null | undefined): ProgressiveUnlockTier {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
  const floored = Math.floor(raw);
  if (floored <= 0) return 0;
  if (floored >= 5) return 5;
  return floored as ProgressiveUnlockTier;
}

const TIER_NOTIFICATIONS: Readonly<Record<Exclude<ProgressiveUnlockTier, 0>, ProgressiveUnlockNotification>> =
  Object.freeze({
    1: {
      tier: 1,
      id: 'unlock_tier_1_foundation',
      titleFa: 'انجمن شکارچیان، بازار و ابزار حفر باز شد',
      messageFa: 'انجمن شکارچیان، سیاهچال، بازار و ابزار «حفر» در نوار پایین ← «شکل‌دهی زمین» در دسترس است.',
      badgeIcon: '⚔️',
      unlockedPanelsFa: ['انجمن شکارچیان', 'سیاهچال', 'بازار شهر', 'ابزار حفر (شکل‌دهی زمین)'],
    },
    2: {
      tier: 2,
      id: 'unlock_tier_2_city_institutions',
      titleFa: 'نهادهای شهر و ابزار چشمه باز شد',
      messageFa: 'ارتش، نبرد، تکامل، شورا و ابزار «چشمه» در نوار پایین ← «شکل‌دهی زمین» فعال شدند.',
      badgeIcon: '🏛️',
      unlockedPanelsFa: ['ارتش و نبرد', 'تکامل', 'تالار شورا', 'ابزار چشمه (شکل‌دهی زمین)'],
    },
    3: {
      tier: 3,
      id: 'unlock_tier_3_laws_diplomacy',
      titleFa: 'تالار قوانین دائو و دیپلماسی گشوده شد',
      messageFa: 'اکنون می‌توانید قوانین کیهانی دائو و پیمان‌های دیپلماسی با تمدن‌ها را مدیریت کنید.',
      badgeIcon: '⚖️',
      unlockedPanelsFa: ['تالار قوانین دائو', 'دیپلماسی و مکاتب'],
    },
    4: {
      tier: 4,
      id: 'unlock_tier_4_galaxy_fleet',
      titleFa: 'نقشه کهکشان و ناوگان فضایی فعال شد',
      messageFa: 'کارخانه سفینه‌سازی، ناوگان فضایی، مستعمرات و نقشه کهکشان در دسترس قرار گرفتند.',
      badgeIcon: '🚀',
      unlockedPanelsFa: ['نقشه کهکشان', 'سفینه‌سازی و ناوگان', 'مستعمرات'],
    },
    5: {
      tier: 5,
      id: 'unlock_tier_5_cosmic_mastery',
      titleFa: 'تمام تالارهای پیشرفته کیهانی گشوده شد',
      messageFa: 'دروازه جهنم، کیمیاگری، ژنتیک، باستان‌شناسی، کلن، PvP و ابَرسازه‌ها اکنون آزاد هستند.',
      badgeIcon: '🔥',
      unlockedPanelsFa: ['دروازه جهنم', 'کیمیاگری و ژنتیک', 'باستان‌شناسی', 'کلن و PvP'],
    },
  });

/**
 * Determines whether a save came from an older game version before progressive
 * disclosure existed and already has meaningful progress that must NOT be re-locked.
 */
export function detectLegacySaveForProgressiveUnlock(
  input: ProgressiveUnlockInput,
): boolean {
  if (
    typeof input.progressiveUnlockTier === 'number' &&
    Number.isFinite(input.progressiveUnlockTier)
  ) {
    return false;
  }

  const playerLevel = safePositiveInt(input.playerLevel, 1);
  const houseUpgradeLevel = safePositiveInt(input.houseUpgradeLevel, 1);
  const totalActions = safeNonNegInt(input.totalActions, 0);
  const clearedDungeonsCount = safeNonNegInt(input.clearedDungeonsCount, 0);
  const coloniesCount = safeNonNegInt(input.coloniesCount, 0);
  const shipsCount = safeNonNegInt(input.shipsCount, 0);
  const fleetsCount = safeNonNegInt(input.fleetsCount, 0);
  const heroesCount = safeNonNegInt(input.heroesCount, 0);
  const comprehendedDaoCount = safeNonNegInt(input.comprehendedDaoCount, 0);
  const unlockedHellLayer = safePositiveInt(input.unlockedHellLayer, 1);
  const era = safePositiveInt(input.era, 1);

  return Boolean(
    input.tutorialCompleted === true ||
      playerLevel >= 2 ||
      totalActions >= 8 ||
      era >= 2 ||
      clearedDungeonsCount >= 1 ||
      coloniesCount >= 1 ||
      shipsCount >= 1 ||
      fleetsCount >= 1 ||
      input.hasFleet === true ||
      heroesCount >= 2 ||
      houseUpgradeLevel >= 2 ||
      comprehendedDaoCount >= 1 ||
      unlockedHellLayer >= 2 ||
      input.isHellActive === true,
  );
}

/**
 * Computes progressive visibility for all HUD docks, top hub services,
 * and Galaxy modal sub-panels while preserving backward compatibility.
 */
export function evaluateProgressiveUnlock(
  input: ProgressiveUnlockInput,
): ProgressiveUnlockEvaluation {
  const isLegacyGrandfathered = detectLegacySaveForProgressiveUnlock(input);
  const playerLevel = safePositiveInt(input.playerLevel, 1);
  const constructedPlotsCount = safeNonNegInt(input.constructedPlotsCount, 0);
  const cardsAnswered = safeNonNegInt(input.cardsAnswered, 0);
  const clearedDungeonsCount = safeNonNegInt(input.clearedDungeonsCount, 0);
  const coloniesCount = safeNonNegInt(input.coloniesCount, 0);
  const shipsCount = safeNonNegInt(input.shipsCount, 0);
  const fleetsCount = safeNonNegInt(input.fleetsCount, 0);
  const hasFleet = Boolean(input.hasFleet) || shipsCount >= 1 || fleetsCount >= 1;
  const comprehendedDaoCount = safeNonNegInt(input.comprehendedDaoCount, 0);
  const unlockedHellLayer = safePositiveInt(input.unlockedHellLayer, 1);
  const isHellActive = Boolean(input.isHellActive);
  const totalBattles = safeNonNegInt(input.totalBattles, 0);

  let computedTier: ProgressiveUnlockTier = 0;

  if (isLegacyGrandfathered) {
    computedTier = 5;
  } else {
    const persistedTier = clampTier(input.progressiveUnlockTier);
    let earnedTier: ProgressiveUnlockTier = 0;

    if (
      playerLevel >= 5 ||
      isHellActive ||
      unlockedHellLayer >= 2
    ) {
      earnedTier = 5;
    } else if (
      playerLevel >= 4 ||
      hasFleet ||
      coloniesCount >= 1
    ) {
      earnedTier = 4;
    } else if (
      playerLevel >= 3 ||
      comprehendedDaoCount >= 1
    ) {
      earnedTier = 3;
    } else if (
      playerLevel >= 2 ||
      (constructedPlotsCount >= 2 && cardsAnswered >= 1) ||
      totalBattles >= 1
    ) {
      earnedTier = 2;
    } else if (
      constructedPlotsCount >= 1 ||
      clearedDungeonsCount >= 1
    ) {
      earnedTier = 1;
    }

    computedTier = Math.max(persistedTier, earnedTier) as ProgressiveUnlockTier;
  }

  const tier = clampTier(computedTier);
  const tier1 = tier >= 1;
  const tier2 = tier >= 2;
  const tier3 = tier >= 3;
  const tier4 = tier >= 4;
  const tier5 = tier >= 5;

  const visiblePanels: Record<ProgressivePanelId, boolean> = {
    // Starter 3–4 core panels (always visible from Tier 0)
    terraforming: true,
    build: true,
    cards: true,
    iran_shahr_geography: Boolean(input.isIranShahrActive),

    // Tier 1: First building constructed -> Hunter Guild, Dungeon, Market, Planet, Quests
    hunter_guild: tier1,
    dungeon: tier1,
    market: tier1,
    planet: tier1,
    quests: tier1,

    // Tier 2: Level 2 or second building + card -> Army, Battle, Evolution, City Services & Store
    army: tier2,
    battle: tier2,
    evolution: tier2,
    hotel: tier2,
    council_hall: tier2,
    conquest_roadmap: tier2,
    store_hub: tier2,

    // Tier 3: Level 3 -> Diplomacy & Advanced Dao Laws
    diplomacy: tier3,
    dao_laws: tier3,

    // Tier 4: Level 4 or Fleet -> Galaxy, Shipyard, Fleets, Colonies
    galaxy: tier4,
    shipyard: tier4,
    fleets: tier4,
    colonies: tier4,

    // Tier 5: Level 5 or Hell -> Hell Gate, Alchemy, Genetics, Archaeology, Clan, PvP, etc.
    hell: tier5 || isHellActive,
    alchemy: tier5,
    genetics: tier5,
    archaeology: tier5,
    clan: tier5,
    pvp: tier5,
    world_boss: tier5,
    megastructures: tier5,
  };

  const hudFeatures: VisibleHudFeatures = {
    showPlanetButton: visiblePanels.planet,
    showArmyAndBattle: visiblePanels.army,
    showDaoLaws: visiblePanels.dao_laws,
    showEvolutionTab: visiblePanels.evolution,
    showGalaxyTab: visiblePanels.galaxy,
    showHellTab: visiblePanels.hell,
    showFleetWidgets: visiblePanels.fleets,
  };

  const unlockNotification =
    !isLegacyGrandfathered && tier >= 1
      ? TIER_NOTIFICATIONS[tier as Exclude<ProgressiveUnlockTier, 0>]
      : null;

  return {
    tier,
    isLegacyGrandfathered,
    isStarterPhase: tier <= 1,
    visiblePanels,
    hudFeatures,
    showPlanetViewToggle: visiblePanels.planet,
    showSecondaryHubAdvancedServices: tier1,
    showSideAdvisorAndCompass: tier2,
    unlockNotification,
  };
}

/**
 * Returns an unlock notification if and only if the player genuinely stepped up
 * to a higher tier on a non-legacy save.
 */
export function getUnlockNotificationForTierChange(
  previousNotifiedTier: number,
  currentTier: ProgressiveUnlockTier,
  isLegacyGrandfathered: boolean,
): ProgressiveUnlockNotification | null {
  if (isLegacyGrandfathered) return null;
  const safePrev = clampTier(previousNotifiedTier);
  const safeCurr = clampTier(currentTier);
  if (safeCurr <= safePrev || safeCurr === 0) return null;
  return TIER_NOTIFICATIONS[safeCurr as Exclude<ProgressiveUnlockTier, 0>] ?? null;
}

const GALAXY_TAB_TIER_MAP: Readonly<Record<string, ProgressivePanelId>> = Object.freeze({
  // Tier 3 (Diplomacy & Dao Laws)
  diplomacy: 'diplomacy',
  trade: 'diplomacy',
  justice_security: 'diplomacy',
  culture_tourism: 'diplomacy',
  sects: 'diplomacy',
  three_thousand_daos: 'dao_laws',

  // Tier 4 (Galaxy, Fleet, Colonies, Tech)
  galaxy: 'galaxy',
  star: 'galaxy',
  colonies: 'colonies',
  shipyard: 'shipyard',
  fleets: 'fleets',
  exploration: 'galaxy',
  space_combat: 'galaxy',
  trial_tower: 'galaxy',
  orbital_teleport: 'galaxy',
  tech_evolution: 'galaxy',
  terraforming_climate: 'galaxy',
  dynamic_world: 'galaxy',

  // Tier 5 (Advanced Cosmic Endgame)
  alchemy_runes: 'alchemy',
  genetic_engineering: 'genetics',
  archaeology: 'archaeology',
  beast_taming: 'alchemy',
  clan_federation: 'clan',
  async_pvp: 'pvp',
  black_market: 'pvp',
  world_boss: 'world_boss',
  macro_economy: 'megastructures',
  megastructures: 'megastructures',
  ascension: 'megastructures',
  chronicle_lineage: 'megastructures',
  apocalypse_crisis: 'megastructures',
  multiverse: 'megastructures',
});

/**
 * Checks whether a tab inside the Galaxy modal should be shown for the current unlock tier.
 */
export function isGalaxyModalTabUnlocked(
  tabId: string,
  evaluation: ProgressiveUnlockEvaluation,
): boolean {
  if (evaluation.isLegacyGrandfathered) return true;
  const mappedPanel = GALAXY_TAB_TIER_MAP[tabId];
  if (!mappedPanel) return true;
  return Boolean(evaluation.visiblePanels[mappedPanel]);
}

/**
 * Checks whether a MobileHudHubSheet / Top Hub tile is unlocked.
 */
export function isMobileHubActionUnlocked(
  action: string,
  evaluation: ProgressiveUnlockEvaluation,
): boolean {
  if (evaluation.isLegacyGrandfathered) return true;
  switch (action) {
    case 'market':
      return evaluation.visiblePanels.market;
    case 'hunter_guild':
      return evaluation.visiblePanels.hunter_guild;
    case 'hotel':
      return evaluation.visiblePanels.hotel;
    case 'council_hall':
      return evaluation.visiblePanels.council_hall;
    case 'diplomacy':
      return evaluation.visiblePanels.diplomacy;
    case 'cosmetics':
    case 'battle_pass':
    case 'rewarded_ads':
    case 'payment_packs':
    case 'referral':
      return evaluation.visiblePanels.store_hub;
    default:
      return true;
  }
}

/**
 * Evaluates the 8-step calm "Next Step" (قدم بعدی) onboarding mission chain.
 * Continues smoothly past the initial 4 Spotlight steps so the player always sees
 * ONE concrete next action and can click the pill directly to go there.
 */
export function evaluateStarterNextStepChain(
  input: ProgressiveUnlockInput,
): NextStepQuestEvaluation {
  const terraformingRevision = safeNonNegInt(input.terraformingRevision, 0);
  const constructedPlotsCount = safeNonNegInt(input.constructedPlotsCount, 0);
  const cardsAnswered = safeNonNegInt(input.cardsAnswered, 0);
  const hunterDispatchesCount = safeNonNegInt(input.hunterDispatchesCount, 0);
  const clearedDungeonsCount = safeNonNegInt(input.clearedDungeonsCount, 0);
  const totalBattles = safeNonNegInt(input.totalBattles, 0);
  const totalActions = safeNonNegInt(input.totalActions, 0);
  const playerLevel = safePositiveInt(input.playerLevel, 1);
  const comprehendedDaoCount = safeNonNegInt(input.comprehendedDaoCount, 0);
  const diplomacyActionsCount = safeNonNegInt(input.diplomacyActionsCount, 0);
  const completedSet = new Set(
    Array.isArray(input.completedStarterStepIds)
      ? input.completedStarterStepIds.filter((s): s is string => typeof s === 'string')
      : [],
  );

  const rawSteps: Array<Omit<StarterNextStepQuest, 'stepNumber' | 'totalSteps'>> = [
    {
      id: 'starter_terraform_planet',
      titleFa: 'شکل‌دهی سیاره',
      oneLineFa: 'روی «شکل‌دهی» بزن و بخشی از سطح سیاره را بساز',
      ctaLabelFa: 'شکل‌دهی',
      targetAction: 'terraform',
      targetTutorialId: 'btn-terraform',
      completed:
        terraformingRevision > 0 || completedSet.has('starter_terraform_planet'),
    },
    {
      id: 'starter_build_first',
      titleFa: 'ساخت اولین بنا',
      oneLineFa: 'وارد «ساخت بنا» شو و اولین خانه یا مزرعه شهر را بساز',
      ctaLabelFa: 'ساخت بنا',
      targetAction: 'build',
      targetTutorialId: 'btn-build',
      completed:
        constructedPlotsCount >= 1 || completedSet.has('starter_build_first'),
    },
    {
      id: 'starter_first_card',
      titleFa: 'اولین کارت تصمیم',
      oneLineFa: 'پنل «رویدادها» را باز کن و اولین تصمیم تمدن را ثبت کن',
      ctaLabelFa: 'رویدادها',
      targetAction: 'cards',
      targetTutorialId: 'btn-cards',
      completed:
        cardsAnswered >= 1 || completedSet.has('starter_first_card'),
    },
    {
      id: 'starter_hunter_guild',
      titleFa: 'انجمن شکارچیان',
      oneLineFa: 'انجمن شکارچیان باز شد؛ اولین قرارداد یا اعزام را انجام بده',
      ctaLabelFa: 'انجمن شکارچیان',
      targetAction: 'hunter_guild',
      targetTutorialId: null,
      completed:
        hunterDispatchesCount >= 1 ||
        clearedDungeonsCount >= 1 ||
        completedSet.has('starter_hunter_guild'),
    },
    {
      id: 'starter_market_economy',
      titleFa: 'رونق بازار شهر',
      oneLineFa: 'به بازار شهر سر بزن یا دومین بنای شهر را برای رشد اقتصاد بساز',
      ctaLabelFa: 'بازار شهر',
      targetAction: 'market_shop',
      targetTutorialId: null,
      completed:
        Boolean(input.marketVisited) ||
        constructedPlotsCount >= 2 ||
        totalActions >= 6 ||
        completedSet.has('starter_market_economy'),
    },
    {
      id: 'starter_first_dungeon',
      titleFa: 'کاوش سیاهچال',
      oneLineFa: 'وارد سیاهچال یا میدان نبرد شو و اولین پیروزی را کسب کن',
      ctaLabelFa: 'سیاهچال',
      targetAction: 'dungeon',
      targetTutorialId: 'btn-dungeon',
      completed:
        clearedDungeonsCount >= 1 ||
        totalBattles >= 1 ||
        completedSet.has('starter_first_dungeon'),
    },
    {
      id: 'starter_council_growth',
      titleFa: 'تالار شورا و سطح ۲',
      oneLineFa: 'به سطح ۲ برس و اولین فرمان شهر را در تالار شورا صادر کن',
      ctaLabelFa: 'تالار شورا',
      targetAction: 'council_hall',
      targetTutorialId: null,
      completed:
        (playerLevel >= 2 &&
          (Boolean(input.activeDecreeSelected) ||
            constructedPlotsCount >= 3 ||
            completedSet.has('starter_council_growth'))) ||
        playerLevel >= 3,
    },
    {
      id: 'starter_laws_diplomacy',
      titleFa: 'قوانین کیهانی و دیپلماسی',
      oneLineFa: 'در سطح ۳ اولین قانون دائو را درک کن یا با یک شهر پیمان ببند',
      ctaLabelFa: 'قوانین دائو',
      targetAction: 'laws_hall',
      targetTutorialId: null,
      completed:
        comprehendedDaoCount >= 1 ||
        diplomacyActionsCount >= 1 ||
        playerLevel >= 4 ||
        completedSet.has('starter_laws_diplomacy'),
    },
  ];

  const totalSteps = rawSteps.length;
  const steps: StarterNextStepQuest[] = rawSteps.map((step, idx) => ({
    ...step,
    stepNumber: idx + 1,
    totalSteps,
  }));

  const completedCount = steps.filter((s) => s.completed).length;
  const activeStep = steps.find((s) => !s.completed) ?? null;

  return {
    activeStep,
    completedCount,
    totalSteps,
    isAllStarterStepsCompleted: activeStep === null,
    steps,
  };
}

/**
 * Builds a clean, null-safe summary of the active save & owned worlds for the
 * top of GameMainMenuModal and Quick-Access World Switcher.
 */
export function buildWorldQuickAccessSummary(
  save: Pick<GameSave, 'id' | 'playerLevel' | 'planet' | 'activePlanetId' | 'ownedPlanets'> & {
    readonly houseUpgradeLevel?: number;
    readonly villagePlots?: readonly unknown[];
  },
  options: {
    readonly syncLabel?: string;
    readonly mainHouseLevel?: number;
    readonly population?: number;
    readonly buildingsCount?: number;
    readonly resolveSeedTitle?: (seedId: string) => string;
    readonly resolveWorldIcon?: (planet: OwnedPlanetState) => string;
  } = {},
): WorldQuickAccessSummary {
  const safeSaveId =
    typeof save?.id === 'string' && save.id.trim().length > 0 ? save.id.trim() : 'default';
  const safePlayerLevel = safePositiveInt(save?.playerLevel, 1);
  const safePlanetName =
    typeof save?.planet?.name === 'string' && save.planet.name.trim().length > 0
      ? save.planet.name.trim()
      : 'سیاره بی‌نام';
  const safeSeedId =
    typeof save?.planet?.seedId === 'string' && save.planet.seedId.trim().length > 0
      ? save.planet.seedId
      : 'seed_1';
  const safeEra = safePositiveInt(save?.planet?.era, 1);
  const activeId =
    typeof save?.activePlanetId === 'string' && save.activePlanetId.trim().length > 0
      ? save.activePlanetId
      : 'home_planet';

  const ownedMap = save?.ownedPlanets && typeof save.ownedPlanets === 'object' ? save.ownedPlanets : {};
  const ownedList = Object.values(ownedMap)
    .filter((item): item is OwnedPlanetState => Boolean(item && typeof item.id === 'string'))
    .map((item) => {
      const seedId = typeof item.seedId === 'string' ? item.seedId : safeSeedId;
      return {
        id: item.id,
        name:
          typeof item.name === 'string' && item.name.trim().length > 0
            ? item.name.trim()
            : safePlanetName,
        seedId,
        seedTitleFa: options.resolveSeedTitle ? options.resolveSeedTitle(seedId) : seedId,
        icon: options.resolveWorldIcon
          ? options.resolveWorldIcon(item)
          : item.isHome || item.id === 'home_planet'
            ? '🏠'
            : '🪐',
        isHome: Boolean(item.isHome || item.id === 'home_planet'),
        isActive: item.id === activeId,
        era: safePositiveInt(item.era, safeEra),
      };
    });

  const fallbackList: WorldQuickPlanetItem[] =
    ownedList.length > 0
      ? ownedList
      : [
          {
            id: activeId,
            name: safePlanetName,
            seedId: safeSeedId,
            seedTitleFa: options.resolveSeedTitle ? options.resolveSeedTitle(safeSeedId) : safeSeedId,
            icon: '🏠',
            isHome: true,
            isActive: true,
            era: safeEra,
          },
        ];

  const activeOwnedItem =
    fallbackList.find((item) => item.isActive) ?? fallbackList[0];
  const resolvedPlanetName = activeOwnedItem?.name ?? safePlanetName;
  const resolvedSeedId = activeOwnedItem?.seedId ?? safeSeedId;
  const resolvedEra = activeOwnedItem?.era ?? safeEra;

  const resolvedPopulationRaw =
    typeof options.population === 'number'
      ? options.population
      : save?.planet?.resources?.population;
  const resolvedHouseRaw =
    typeof options.mainHouseLevel === 'number'
      ? options.mainHouseLevel
      : save?.houseUpgradeLevel;
  const resolvedBuildingsRaw =
    typeof options.buildingsCount === 'number'
      ? options.buildingsCount
      : Array.isArray(save?.villagePlots)
        ? save.villagePlots.length
        : 0;

  return {
    saveId: safeSaveId,
    planetName: resolvedPlanetName,
    seedTitleFa: options.resolveSeedTitle ? options.resolveSeedTitle(resolvedSeedId) : resolvedSeedId,
    playerLevel: safePlayerLevel,
    era: resolvedEra,
    mainHouseLevel: safePositiveInt(resolvedHouseRaw, 1),
    population: safeNonNegInt(resolvedPopulationRaw, 0),
    buildingsCount: safeNonNegInt(resolvedBuildingsRaw, 0),
    syncLabel:
      typeof options.syncLabel === 'string' && options.syncLabel.trim().length > 0
        ? options.syncLabel.trim()
        : 'ذخیره خودکار فعال',
    totalWorldsCount: fallbackList.length,
    ownedPlanets: fallbackList,
  };
}

// ---- Per-saveId persistence helpers for unlock notifications & starter step flags ----

export function getNotifiedUnlockTierStorageKey(saveId: string): string {
  const clean = typeof saveId === 'string' ? saveId.trim() : '';
  return `takvin_prog_unlock_tier_${clean}`;
}

export function getStarterStepsStorageKey(saveId: string): string {
  const clean = typeof saveId === 'string' ? saveId.trim() : '';
  return `takvin_starter_steps_${clean}`;
}

export function loadNotifiedUnlockTier(saveId: string): ProgressiveUnlockTier | null {
  const clean = typeof saveId === 'string' ? saveId.trim() : '';
  if (!clean) return null;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(getNotifiedUnlockTierStorageKey(clean));
    if (raw === null) return null;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return null;
    return clampTier(parsed);
  } catch {
    return null;
  }
}

export function saveNotifiedUnlockTier(saveId: string, tier: ProgressiveUnlockTier): void {
  const clean = typeof saveId === 'string' ? saveId.trim() : '';
  if (!clean) return;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(getNotifiedUnlockTierStorageKey(clean), String(clampTier(tier)));
  } catch {
    // Ignore storage quota/access errors
  }
}

export function loadCompletedStarterStepIds(saveId: string): string[] {
  const clean = typeof saveId === 'string' ? saveId.trim() : '';
  if (!clean) return [];
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(getStarterStepsStorageKey(clean));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}

export function saveCompletedStarterStepIds(saveId: string, stepIds: readonly string[]): void {
  const clean = typeof saveId === 'string' ? saveId.trim() : '';
  if (!clean) return;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const unique = Array.from(
      new Set(stepIds.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)),
    );
    window.localStorage.setItem(getStarterStepsStorageKey(clean), JSON.stringify(unique));
  } catch {
    // Ignore storage quota/access errors
  }
}

export function clearProgressiveUnlockState(saveId: string): void {
  const clean = typeof saveId === 'string' ? saveId.trim() : '';
  if (!clean) return;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(getNotifiedUnlockTierStorageKey(clean));
    window.localStorage.removeItem(getStarterStepsStorageKey(clean));
  } catch {
    // Ignore storage cleanup errors
  }
}
