import { afterEach, describe, expect, it } from 'vitest';
import { createInitialGameSave } from '../../services/gameService';
import {
  buildWorldQuickAccessSummary,
  clearProgressiveUnlockState,
  detectLegacySaveForProgressiveUnlock,
  evaluateProgressiveUnlock,
  evaluateStarterNextStepChain,
  getNotifiedUnlockTierStorageKey,
  getStarterStepsStorageKey,
  getUnlockNotificationForTierChange,
  isGalaxyModalTabUnlocked,
  isMobileHubActionUnlocked,
  loadCompletedStarterStepIds,
  loadNotifiedUnlockTier,
  saveCompletedStarterStepIds,
  saveNotifiedUnlockTier,
} from '../progressiveUnlockEngine';

describe('progressiveUnlockEngine', () => {
  afterEach(() => {
    clearProgressiveUnlockState('save_alpha');
    clearProgressiveUnlockState('save_beta');
  });

  describe('createInitialGameSave integration & Tier 0 calm starter state', () => {
    it('initializes new saves with schemaVersion 2 and progressiveUnlockTier 0', () => {
      const save = createInitialGameSave('save_new_1', 'owner_1', 'آریا', 'seed_1');
      expect(save.schemaVersion).toBe(2);
      expect(save.progressiveUnlockTier).toBe(0);
    });

    it('hides all mid/advanced HUD panels on a new save and shows only 3 core panels (+ Iran-Shahr on seed_21)', () => {
      const evalNormal = evaluateProgressiveUnlock({
        saveId: 'new_save_1',
        playerLevel: 1,
        constructedPlotsCount: 0,
        progressiveUnlockTier: 0,
        isIranShahrActive: false,
      });

      expect(evalNormal.tier).toBe(0);
      expect(evalNormal.isLegacyGrandfathered).toBe(false);
      expect(evalNormal.isStarterPhase).toBe(true);
      expect(evalNormal.showSideAdvisorAndCompass).toBe(false);
      expect(evalNormal.showPlanetViewToggle).toBe(false);
      expect(evalNormal.visiblePanels.terraforming).toBe(true);
      expect(evalNormal.visiblePanels.build).toBe(true);
      expect(evalNormal.visiblePanels.cards).toBe(true);
      expect(evalNormal.visiblePanels.iran_shahr_geography).toBe(false);

      // Advanced & mid-game panels strictly hidden at start
      expect(evalNormal.visiblePanels.hunter_guild).toBe(false);
      expect(evalNormal.visiblePanels.dungeon).toBe(false);
      expect(evalNormal.visiblePanels.market).toBe(false);
      expect(evalNormal.visiblePanels.planet).toBe(false);
      expect(evalNormal.visiblePanels.quests).toBe(false);
      expect(evalNormal.visiblePanels.army).toBe(false);
      expect(evalNormal.visiblePanels.evolution).toBe(false);
      expect(evalNormal.visiblePanels.diplomacy).toBe(false);
      expect(evalNormal.visiblePanels.dao_laws).toBe(false);
      expect(evalNormal.visiblePanels.galaxy).toBe(false);
      expect(evalNormal.visiblePanels.fleets).toBe(false);
      expect(evalNormal.visiblePanels.shipyard).toBe(false);
      expect(evalNormal.visiblePanels.hell).toBe(false);
      expect(evalNormal.visiblePanels.alchemy).toBe(false);
      expect(evalNormal.visiblePanels.genetics).toBe(false);
      expect(evalNormal.visiblePanels.archaeology).toBe(false);
      expect(evalNormal.visiblePanels.clan).toBe(false);
      expect(evalNormal.visiblePanels.pvp).toBe(false);

      const evalIran = evaluateProgressiveUnlock({
        saveId: 'new_save_iran',
        playerLevel: 1,
        constructedPlotsCount: 0,
        progressiveUnlockTier: 0,
        isIranShahrActive: true,
      });
      expect(evalIran.tier).toBe(0);
      expect(evalIran.visiblePanels.iran_shahr_geography).toBe(true);
      expect(evalIran.visiblePanels.galaxy).toBe(false);
    });
  });

  describe('step-by-step progressive unlocks & notifications', () => {
    it('unlocks Tier 1 (Hunter Guild, Dungeon, Market, Planet, Quests) after building 1 structure', () => {
      const tier1 = evaluateProgressiveUnlock({
        playerLevel: 1,
        constructedPlotsCount: 1,
        progressiveUnlockTier: 0,
      });

      expect(tier1.tier).toBe(1);
      expect(tier1.visiblePanels.hunter_guild).toBe(true);
      expect(tier1.visiblePanels.dungeon).toBe(true);
      expect(tier1.visiblePanels.market).toBe(true);
      expect(tier1.visiblePanels.planet).toBe(true);
      expect(tier1.visiblePanels.quests).toBe(true);
      expect(tier1.visiblePanels.diplomacy).toBe(false);
      expect(tier1.visiblePanels.galaxy).toBe(false);
      expect(isMobileHubActionUnlocked('market', tier1)).toBe(true);
      expect(isMobileHubActionUnlocked('hunter_guild', tier1)).toBe(true);
      expect(isMobileHubActionUnlocked('council_hall', tier1)).toBe(false);
      expect(isMobileHubActionUnlocked('diplomacy', tier1)).toBe(false);
    });

    it('unlocks Tier 2 (Army, Battle, Evolution, Hotel, Council, Store) at Level 2 or 2 buildings + card', () => {
      const tier2 = evaluateProgressiveUnlock({
        playerLevel: 2,
        constructedPlotsCount: 1,
        progressiveUnlockTier: 1,
      });
      expect(tier2.tier).toBe(2);
      expect(tier2.showSideAdvisorAndCompass).toBe(true);
      expect(tier2.visiblePanels.army).toBe(true);
      expect(tier2.visiblePanels.evolution).toBe(true);
      expect(tier2.visiblePanels.council_hall).toBe(true);
      expect(tier2.visiblePanels.hotel).toBe(true);
      expect(tier2.visiblePanels.store_hub).toBe(true);
      expect(tier2.visiblePanels.dao_laws).toBe(false);
      expect(isMobileHubActionUnlocked('council_hall', tier2)).toBe(true);
      expect(isMobileHubActionUnlocked('cosmetics', tier2)).toBe(true);
    });

    it('unlocks Tier 3 (Diplomacy & Dao Laws) at Level 3 and Tier 4 (Galaxy & Fleets) at Level 4 or fleet', () => {
      const tier3 = evaluateProgressiveUnlock({
        playerLevel: 3,
        progressiveUnlockTier: 2,
      });
      expect(tier3.tier).toBe(3);
      expect(tier3.visiblePanels.diplomacy).toBe(true);
      expect(tier3.visiblePanels.dao_laws).toBe(true);
      expect(tier3.visiblePanels.galaxy).toBe(false);
      expect(isGalaxyModalTabUnlocked('diplomacy', tier3)).toBe(true);
      expect(isGalaxyModalTabUnlocked('three_thousand_daos', tier3)).toBe(true);
      expect(isGalaxyModalTabUnlocked('galaxy', tier3)).toBe(false);
      expect(isGalaxyModalTabUnlocked('alchemy_runes', tier3)).toBe(false);

      const tier4 = evaluateProgressiveUnlock({
        playerLevel: 4,
        progressiveUnlockTier: 3,
      });
      expect(tier4.tier).toBe(4);
      expect(tier4.visiblePanels.galaxy).toBe(true);
      expect(tier4.visiblePanels.fleets).toBe(true);
      expect(tier4.visiblePanels.shipyard).toBe(true);
      expect(tier4.visiblePanels.colonies).toBe(true);
      expect(isGalaxyModalTabUnlocked('galaxy', tier4)).toBe(true);
      expect(isGalaxyModalTabUnlocked('shipyard', tier4)).toBe(true);
      expect(isGalaxyModalTabUnlocked('clan_federation', tier4)).toBe(false);
      expect(isGalaxyModalTabUnlocked('async_pvp', tier4)).toBe(false);
    });

    it('unlocks Tier 5 (Hell, Alchemy, Genetics, Archaeology, Clan, PvP) at Level 5 or Hell active', () => {
      const tier5 = evaluateProgressiveUnlock({
        playerLevel: 5,
        progressiveUnlockTier: 4,
      });
      expect(tier5.tier).toBe(5);
      expect(tier5.visiblePanels.hell).toBe(true);
      expect(tier5.visiblePanels.alchemy).toBe(true);
      expect(tier5.visiblePanels.genetics).toBe(true);
      expect(tier5.visiblePanels.archaeology).toBe(true);
      expect(tier5.visiblePanels.clan).toBe(true);
      expect(tier5.visiblePanels.pvp).toBe(true);
      expect(isGalaxyModalTabUnlocked('alchemy_runes', tier5)).toBe(true);
      expect(isGalaxyModalTabUnlocked('clan_federation', tier5)).toBe(true);
      expect(isGalaxyModalTabUnlocked('async_pvp', tier5)).toBe(true);
    });

    it('never downgrades a persisted higher tier and produces single tier-up notifications', () => {
      const keptTier3 = evaluateProgressiveUnlock({
        playerLevel: 1,
        constructedPlotsCount: 0,
        progressiveUnlockTier: 3,
      });
      expect(keptTier3.tier).toBe(3);

      expect(getUnlockNotificationForTierChange(0, 1, false)?.tier).toBe(1);
      expect(getUnlockNotificationForTierChange(1, 1, false)).toBeNull();
      expect(getUnlockNotificationForTierChange(2, 1, false)).toBeNull();
      expect(getUnlockNotificationForTierChange(0, 5, true)).toBeNull();
    });
  });

  describe('legacy save backward compatibility', () => {
    it('keeps all panels unlocked for older saves without progressiveUnlockTier that had prior progress', () => {
      const legacyInput = {
        saveId: 'old_save_2025',
        playerLevel: 2,
        totalActions: 12,
        tutorialCompleted: true,
        progressiveUnlockTier: undefined,
      };
      expect(detectLegacySaveForProgressiveUnlock(legacyInput)).toBe(true);

      const evaluated = evaluateProgressiveUnlock(legacyInput);
      expect(evaluated.isLegacyGrandfathered).toBe(true);
      expect(evaluated.tier).toBe(5);
      expect(evaluated.unlockNotification).toBeNull();
      expect(evaluated.visiblePanels.galaxy).toBe(true);
      expect(evaluated.visiblePanels.hell).toBe(true);
      expect(evaluated.visiblePanels.diplomacy).toBe(true);
      expect(evaluated.visiblePanels.pvp).toBe(true);
      expect(isGalaxyModalTabUnlocked('alchemy_runes', evaluated)).toBe(true);
      expect(isMobileHubActionUnlocked('diplomacy', evaluated)).toBe(true);
    });

    it('does NOT misclassify a new save whose tutorialCompleted flipped to true when progressiveUnlockTier is 0', () => {
      const newSaveAfterTutorial = {
        saveId: 'fresh_save_after_spotlight',
        playerLevel: 1,
        totalActions: 2,
        tutorialCompleted: true,
        progressiveUnlockTier: 0,
      };
      expect(detectLegacySaveForProgressiveUnlock(newSaveAfterTutorial)).toBe(false);
      const evaluated = evaluateProgressiveUnlock(newSaveAfterTutorial);
      expect(evaluated.tier).toBe(0);
      expect(evaluated.visiblePanels.galaxy).toBe(false);
    });
  });

  describe('8-step calm starter Next-Step chain (evaluateStarterNextStepChain)', () => {
    it('advances deterministically through all 8 starter milestones and marks completion cleanly', () => {
      const s1 = evaluateStarterNextStepChain({});
      expect(s1.activeStep?.id).toBe('starter_terraform_planet');
      expect(s1.activeStep?.targetAction).toBe('terraform');
      expect(s1.completedCount).toBe(0);
      expect(s1.totalSteps).toBe(8);

      const s2 = evaluateStarterNextStepChain({ terraformingRevision: 1 });
      expect(s2.activeStep?.id).toBe('starter_build_first');
      expect(s2.activeStep?.targetAction).toBe('build');

      const s3 = evaluateStarterNextStepChain({
        terraformingRevision: 1,
        constructedPlotsCount: 1,
      });
      expect(s3.activeStep?.id).toBe('starter_first_card');
      expect(s3.activeStep?.targetAction).toBe('cards');

      const s4 = evaluateStarterNextStepChain({
        terraformingRevision: 1,
        constructedPlotsCount: 1,
        cardsAnswered: 1,
      });
      expect(s4.activeStep?.id).toBe('starter_hunter_guild');
      expect(s4.activeStep?.targetAction).toBe('hunter_guild');

      const s5 = evaluateStarterNextStepChain({
        terraformingRevision: 1,
        constructedPlotsCount: 1,
        cardsAnswered: 1,
        hunterDispatchesCount: 1,
      });
      expect(s5.activeStep?.id).toBe('starter_market_economy');
      expect(s5.activeStep?.targetAction).toBe('market_shop');

      const s6 = evaluateStarterNextStepChain({
        terraformingRevision: 1,
        constructedPlotsCount: 1,
        cardsAnswered: 1,
        hunterDispatchesCount: 1,
        marketVisited: true,
      });
      expect(s6.activeStep?.id).toBe('starter_first_dungeon');
      expect(s6.activeStep?.targetAction).toBe('dungeon');

      const s7 = evaluateStarterNextStepChain({
        terraformingRevision: 1,
        constructedPlotsCount: 1,
        cardsAnswered: 1,
        hunterDispatchesCount: 1,
        marketVisited: true,
        totalBattles: 1,
      });
      expect(s7.activeStep?.id).toBe('starter_council_growth');
      expect(s7.activeStep?.targetAction).toBe('council_hall');

      const s8 = evaluateStarterNextStepChain({
        terraformingRevision: 1,
        constructedPlotsCount: 2,
        cardsAnswered: 1,
        hunterDispatchesCount: 1,
        marketVisited: true,
        totalBattles: 1,
        playerLevel: 2,
        activeDecreeSelected: true,
      });
      expect(s8.activeStep?.id).toBe('starter_laws_diplomacy');
      expect(s8.activeStep?.targetAction).toBe('laws_hall');

      const done = evaluateStarterNextStepChain({
        terraformingRevision: 1,
        constructedPlotsCount: 2,
        cardsAnswered: 1,
        hunterDispatchesCount: 1,
        marketVisited: true,
        totalBattles: 1,
        playerLevel: 3,
        activeDecreeSelected: true,
        comprehendedDaoCount: 1,
      });
      expect(done.isAllStarterStepsCompleted).toBe(true);
      expect(done.activeStep).toBeNull();
      expect(done.completedCount).toBe(8);
    });
  });

  describe('per-saveId persistence helpers & world quick summary', () => {
    it('isolates notified tier and completed starter step ids strictly by saveId', () => {
      // Safe when window is absent or present
      expect(getNotifiedUnlockTierStorageKey('save_alpha')).toBe('takvin_prog_unlock_tier_save_alpha');
      expect(getStarterStepsStorageKey('save_alpha')).toBe('takvin_starter_steps_save_alpha');

      if (typeof window !== 'undefined' && window.localStorage) {
        saveNotifiedUnlockTier('save_alpha', 2);
        saveNotifiedUnlockTier('save_beta', 4);
        expect(loadNotifiedUnlockTier('save_alpha')).toBe(2);
        expect(loadNotifiedUnlockTier('save_beta')).toBe(4);

        saveCompletedStarterStepIds('save_alpha', ['starter_market_economy', 'starter_market_economy']);
        expect(loadCompletedStarterStepIds('save_alpha')).toEqual(['starter_market_economy']);
        expect(loadCompletedStarterStepIds('save_beta')).toEqual([]);

        clearProgressiveUnlockState('save_alpha');
        expect(loadNotifiedUnlockTier('save_alpha')).toBeNull();
        expect(loadCompletedStarterStepIds('save_alpha')).toEqual([]);
        expect(loadNotifiedUnlockTier('save_beta')).toBe(4);
      }
    });

    it('builds quick world summary accurately with ownedPlanets switching list', () => {
      const save = createInitialGameSave('save_iran_1', 'owner_1', 'کیان', 'seed_21');
      save.ownedPlanets = {
        home_planet: {
          id: 'home_planet',
          name: 'ایران‌شهر',
          seedId: 'seed_21',
          era: 1,
          isHome: true,
        } as NonNullable<typeof save.ownedPlanets>[string],
        colony_2: {
          id: 'colony_2',
          name: 'پارس جدید',
          seedId: 'seed_2',
          era: 2,
          isHome: false,
        } as NonNullable<typeof save.ownedPlanets>[string],
      };
      save.activePlanetId = 'home_planet';

      const summary = buildWorldQuickAccessSummary(save, {
        syncLabel: 'ذخیره ابری',
        resolveSeedTitle: (sid) => (sid === 'seed_21' ? 'ایران‌شهر' : 'سیاره آب'),
      });

      expect(summary.planetName).toBe('ایران‌شهر');
      expect(summary.seedTitleFa).toBe('ایران‌شهر');
      expect(summary.totalWorldsCount).toBe(2);
      expect(summary.syncLabel).toBe('ذخیره ابری');
      expect(summary.ownedPlanets[0]?.isActive).toBe(true);
      expect(summary.ownedPlanets[1]?.seedTitleFa).toBe('سیاره آب');
    });

    it('handles NaN, Infinity, negative numbers, and malformed inputs safely', () => {
      const weirdEval = evaluateProgressiveUnlock({
        playerLevel: Number.NaN,
        houseUpgradeLevel: -5,
        constructedPlotsCount: Number.POSITIVE_INFINITY,
        totalActions: Number.NEGATIVE_INFINITY,
        progressiveUnlockTier: Number.NaN,
      });
      expect(Number.isFinite(weirdEval.tier)).toBe(true);
      expect(weirdEval.tier).toBe(0);
      expect(weirdEval.visiblePanels.terraforming).toBe(true);

      const weirdSummary = buildWorldQuickAccessSummary({
        id: '   ',
        playerLevel: Number.NaN,
        planet: {
          name: '',
          seedId: '',
          era: -10,
        } as never,
        activePlanetId: '',
        ownedPlanets: undefined,
      });
      expect(weirdSummary.saveId).toBe('default');
      expect(weirdSummary.playerLevel).toBe(1);
      expect(weirdSummary.era).toBe(1);
      expect(weirdSummary.ownedPlanets.length).toBe(1);
    });
  });
});
