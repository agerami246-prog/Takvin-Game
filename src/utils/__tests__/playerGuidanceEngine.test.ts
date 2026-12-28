import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  GAME_MACRO_GOAL_FA,
  GUIDANCE_JIT_TIPS,
  GUIDANCE_TIPS_STORAGE_PREFIX,
  MODAL_QUICK_HELP_SPECS,
  VALID_GUIDANCE_TIP_IDS,
  clearGuidanceTipsStorage,
  computePlayerGuidanceState,
  getGuidanceTipsStorageKey,
  hasSeenGuidanceTip,
  loadSeenGuidanceTips,
  markGuidanceTipSeen,
  sanitizeSeenGuidanceTips,
} from '../playerGuidanceEngine';
import {
  CIVILIZATION_CYCLE_REMEDY_FA,
  computeCivilizationCyclesSnapshot,
  getCivilizationCycleRemedyFa,
} from '../civilizationCyclesEngine';
import { clearSaveLocalCaches } from '../../services/gameService';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('playerGuidanceEngine — Lv.1 to Lv.4 progression', () => {
  it('guides players sequentially through all Lv.1 steps', () => {
    const s1 = computePlayerGuidanceState({
      mainHouseLevel: 1,
      farmCount: 0,
      bakeryCount: 0,
    });
    expect(s1.visible).toBe(true);
    expect(s1.phaseLevel).toBe(1);
    expect(s1.currentStepNumber).toBe(1);
    expect(s1.totalSteps).toBe(3);
    expect(s1.stepId).toBe('lv1_build_farm');
    expect(s1.targetAction).toBe('open_build_plots');

    const s2 = computePlayerGuidanceState({
      mainHouseLevel: 1,
      farmCount: 1,
      bakeryCount: 0,
    });
    expect(s2.visible).toBe(true);
    expect(s2.currentStepNumber).toBe(2);
    expect(s2.stepId).toBe('lv1_build_bakery');
    expect(s2.targetAction).toBe('open_build_workplaces');

    const s3 = computePlayerGuidanceState({
      mainHouseLevel: 1,
      farmCount: 1,
      bakeryCount: 1,
    });
    expect(s3.visible).toBe(true);
    expect(s3.currentStepNumber).toBe(3);
    expect(s3.stepId).toBe('lv1_upgrade_lv2');
    expect(s3.targetAction).toBe('open_town_hall');
  });

  it('guides players through Lv.2 (forge/market -> livestock & Lv.3)', () => {
    const s1 = computePlayerGuidanceState({
      mainHouseLevel: 2,
      blacksmithCount: 0,
      marketCount: 0,
      domesticLivestockCount: 0,
    });
    expect(s1.visible).toBe(true);
    expect(s1.phaseLevel).toBe(2);
    expect(s1.currentStepNumber).toBe(1);
    expect(s1.stepId).toBe('lv2_forge_or_market');
    expect(s1.targetAction).toBe('open_build_workplaces');

    const s2NoLivestock = computePlayerGuidanceState({
      mainHouseLevel: 2,
      blacksmithCount: 1,
      marketCount: 0,
      domesticLivestockCount: 0,
    });
    expect(s2NoLivestock.visible).toBe(true);
    expect(s2NoLivestock.currentStepNumber).toBe(2);
    expect(s2NoLivestock.stepId).toBe('lv2_livestock_upgrade_lv3');
    expect(s2NoLivestock.titleFa).toContain('دامداری');

    const s2WithLivestock = computePlayerGuidanceState({
      mainHouseLevel: 2,
      blacksmithCount: 0,
      marketCount: 1,
      domesticLivestockCount: 2,
    });
    expect(s2WithLivestock.visible).toBe(true);
    expect(s2WithLivestock.stepId).toBe('lv2_livestock_upgrade_lv3');
    expect(s2WithLivestock.targetAction).toBe('open_town_hall');
  });

  it('guides players through Lv.3 (mana stone -> crisis or Lv.4)', () => {
    const s1 = computePlayerGuidanceState({
      mainHouseLevel: 3,
      manaStones: 0,
    });
    expect(s1.visible).toBe(true);
    expect(s1.phaseLevel).toBe(3);
    expect(s1.currentStepNumber).toBe(1);
    expect(s1.stepId).toBe('lv3_mana_stone');
    expect(s1.targetAction).toBe('open_mana_source');

    const s2ActiveCrisis = computePlayerGuidanceState({
      mainHouseLevel: 3,
      manaStones: 2,
      hasActiveCrisis: true,
      resolvedCrisesCount: 0,
    });
    expect(s2ActiveCrisis.visible).toBe(true);
    expect(s2ActiveCrisis.currentStepNumber).toBe(2);
    expect(s2ActiveCrisis.stepId).toBe('lv3_crisis_or_lv4');
    expect(s2ActiveCrisis.targetAction).toBe('open_crisis');

    const s2Upgrade = computePlayerGuidanceState({
      mainHouseLevel: 3,
      manaStones: 1,
      hasActiveCrisis: false,
      resolvedCrisesCount: 1,
    });
    expect(s2Upgrade.visible).toBe(true);
    expect(s2Upgrade.targetAction).toBe('open_town_hall');
    expect(s2Upgrade.titleFa).toContain('۴');
  });

  it('guides players through Lv.4 and auto-hides after completion or at Lv.5', () => {
    const s1 = computePlayerGuidanceState({
      mainHouseLevel: 4,
      cemeteryCeremonyCount: 0,
      universityCount: 0,
      hasCouncilActivity: false,
    });
    expect(s1.visible).toBe(true);
    expect(s1.phaseLevel).toBe(4);
    expect(s1.currentStepNumber).toBe(1);
    expect(s1.stepId).toBe('lv4_cemetery_ritual');
    expect(s1.targetAction).toBe('open_cemetery');

    const s2 = computePlayerGuidanceState({
      mainHouseLevel: 4,
      cemeteryCeremonyCount: 1,
      universityCount: 0,
      hasCouncilActivity: false,
    });
    expect(s2.visible).toBe(true);
    expect(s2.currentStepNumber).toBe(2);
    expect(s2.stepId).toBe('lv4_university_or_council');

    const lv4CompleteUni = computePlayerGuidanceState({
      mainHouseLevel: 4,
      cemeteryCeremonyCount: 1,
      universityCount: 1,
    });
    expect(lv4CompleteUni.visible).toBe(false);
    expect(lv4CompleteUni.completedAll).toBe(true);

    const lv4CompleteCouncil = computePlayerGuidanceState({
      mainHouseLevel: 4,
      cemeteryCeremonyCount: 2,
      hasCouncilActivity: true,
    });
    expect(lv4CompleteCouncil.visible).toBe(false);
    expect(lv4CompleteCouncil.completedAll).toBe(true);

    const lv5 = computePlayerGuidanceState({
      mainHouseLevel: 5,
      cemeteryCeremonyCount: 0,
      universityCount: 0,
    });
    expect(lv5.visible).toBe(false);
    expect(lv5.completedAll).toBe(true);
    expect(lv5.phaseLevel).toBe(5);
  });

  it('keeps titles compact (<= 22 chars) for 360px screens and respects dismissed & invalid inputs', () => {
    const sampleStates = [
      computePlayerGuidanceState({ mainHouseLevel: 1 }),
      computePlayerGuidanceState({ mainHouseLevel: 1, farmCount: 1 }),
      computePlayerGuidanceState({ mainHouseLevel: 1, farmCount: 1, bakeryCount: 1 }),
      computePlayerGuidanceState({ mainHouseLevel: 2 }),
      computePlayerGuidanceState({ mainHouseLevel: 2, marketCount: 1 }),
      computePlayerGuidanceState({ mainHouseLevel: 3 }),
      computePlayerGuidanceState({ mainHouseLevel: 3, manaStones: 1 }),
      computePlayerGuidanceState({ mainHouseLevel: 4 }),
      computePlayerGuidanceState({ mainHouseLevel: 4, cemeteryCeremonyCount: 1 }),
    ];

    for (const st of sampleStates) {
      expect(st.titleFa.length).toBeGreaterThan(0);
      expect(st.titleFa.length).toBeLessThanOrEqual(22);
      expect(st.ctaLabelFa.length).toBeGreaterThan(0);
      expect(st.ctaLabelFa.length).toBeLessThanOrEqual(12);
    }

    const dismissed = computePlayerGuidanceState({
      mainHouseLevel: 2,
      dismissed: true,
    });
    expect(dismissed.visible).toBe(false);
    expect(dismissed.completedAll).toBe(false);

    const invalid = computePlayerGuidanceState({
      mainHouseLevel: Number.NaN,
      farmCount: -5,
      bakeryCount: Number.POSITIVE_INFINITY,
      manaStones: Number.NEGATIVE_INFINITY,
      cemeteryCeremonyCount: Number.NaN,
      resolvedCrisesCount: -1,
    });
    expect(invalid.visible).toBe(true);
    expect(invalid.phaseLevel).toBe(1);
    expect(invalid.stepId).toBe('lv1_build_farm');

    expect(GAME_MACRO_GOAL_FA).toBe(
      'مسیر معمار: از نخستین کلبه خاکی تا شکوفایی ۶ چرخه تمدن و صعود به عصر ستارگان.',
    );
    expect(Object.keys(MODAL_QUICK_HELP_SPECS)).toEqual(['town_hall', 'build', 'cemetery']);
    for (const tipId of VALID_GUIDANCE_TIP_IDS) {
      expect(GUIDANCE_JIT_TIPS[tipId].textFa.length).toBeGreaterThan(10);
      expect(GUIDANCE_JIT_TIPS[tipId].dismissLabelFa).toBe('متوجه شدم');
    }
  });
});

describe('playerGuidanceEngine — saveId-scoped seenTips & clearSaveLocalCaches', () => {
  const originalWindow = (globalThis as { window?: unknown }).window;

  beforeEach(() => {
    (globalThis as { window?: unknown }).window = {
      localStorage: createMemoryStorage(),
    };
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  });

  it('persists seen tips once per saveId, isolates saves, and clears safely via clearSaveLocalCaches', () => {
    const key1 = getGuidanceTipsStorageKey('save_1');
    const key10 = getGuidanceTipsStorageKey('save_10');
    expect(key1).toBe(`${GUIDANCE_TIPS_STORAGE_PREFIX}save_1`);
    expect(key10).toBe(`${GUIDANCE_TIPS_STORAGE_PREFIX}save_10`);
    expect(key1).not.toBe(key10);

    expect(hasSeenGuidanceTip('save_1', 'terraforming')).toBe(false);
    expect(hasSeenGuidanceTip('save_1', 'cemetery')).toBe(false);
    expect(hasSeenGuidanceTip('save_1', 'dungeon')).toBe(false);

    markGuidanceTipSeen('save_1', 'terraforming');
    markGuidanceTipSeen('save_1', 'terraforming'); // idempotent
    markGuidanceTipSeen('save_1', 'cemetery');
    markGuidanceTipSeen('save_10', 'dungeon');

    expect(loadSeenGuidanceTips('save_1')).toEqual(['terraforming', 'cemetery']);
    expect(hasSeenGuidanceTip('save_1', 'terraforming')).toBe(true);
    expect(hasSeenGuidanceTip('save_1', 'cemetery')).toBe(true);
    expect(hasSeenGuidanceTip('save_1', 'dungeon')).toBe(false);

    // Other save remains completely isolated
    expect(loadSeenGuidanceTips('save_10')).toEqual(['dungeon']);
    expect(hasSeenGuidanceTip('save_10', 'terraforming')).toBe(false);

    // Clearing save_1 deletes save_1 tips without touching save_10
    clearSaveLocalCaches('save_1');
    expect(window.localStorage.getItem(key1)).toBeNull();
    expect(hasSeenGuidanceTip('save_1', 'terraforming')).toBe(false);
    expect(loadSeenGuidanceTips('save_10')).toEqual(['dungeon']);

    // Direct helper cleanup
    clearGuidanceTipsStorage('save_10');
    expect(loadSeenGuidanceTips('save_10')).toEqual([]);
  });

  it('handles corrupted localStorage JSON and invalid tip IDs safely', () => {
    const key = getGuidanceTipsStorageKey('corrupt_save');
    window.localStorage.setItem(key, '{bad json');
    expect(loadSeenGuidanceTips('corrupt_save')).toEqual([]);

    expect(
      sanitizeSeenGuidanceTips(['terraforming', 'unknown', 42, null, 'terraforming', 'dungeon']),
    ).toEqual(['terraforming', 'dungeon']);
    expect(sanitizeSeenGuidanceTips('not-an-array')).toEqual([]);
  });
});

describe('civilizationCyclesEngine — actionable remedies for warning/critical cycles', () => {
  it('provides concise Persian remedies for all 5 core cycles in warning and critical states', () => {
    const coreCycles = ['food', 'economy', 'weapons', 'knowledge', 'faith'] as const;
    for (const id of coreCycles) {
      expect(CIVILIZATION_CYCLE_REMEDY_FA[id].length).toBeGreaterThan(8);
      expect(getCivilizationCycleRemedyFa(id, 'warning')).toBe(CIVILIZATION_CYCLE_REMEDY_FA[id]);
      expect(getCivilizationCycleRemedyFa(id, 'critical')).toBe(CIVILIZATION_CYCLE_REMEDY_FA[id]);
      expect(getCivilizationCycleRemedyFa(id, 'healthy')).toBe('');
      expect(getCivilizationCycleRemedyFa(id, 'locked')).toBe('');
    }

    expect(getCivilizationCycleRemedyFa('crisis', 'warning', 'food')).toBe(
      CIVILIZATION_CYCLE_REMEDY_FA.food,
    );
    expect(getCivilizationCycleRemedyFa('crisis', 'critical', 'faith')).toBe(
      CIVILIZATION_CYCLE_REMEDY_FA.faith,
    );
    expect(getCivilizationCycleRemedyFa('crisis', 'healthy', 'food')).toBe('');
  });

  it('populates remedyFa on snapshot entries only when warning or critical', () => {
    const collapsed = computeCivilizationCyclesSnapshot({
      mainHouseLevel: 5,
      population: 300,
      moralePct: 20,
    });
    for (const cycle of collapsed.cycles) {
      if (cycle.health === 'warning' || cycle.health === 'critical') {
        expect(cycle.remedyFa.length).toBeGreaterThan(8);
      } else {
        expect(cycle.remedyFa).toBe('');
      }
    }

    const healthy = computeCivilizationCyclesSnapshot({
      mainHouseLevel: 5,
      population: 50,
      moralePct: 95,
      farmCount: 3,
      waterMillCount: 2,
      bakeryCount: 2,
      mineShaftCount: 2,
      craftsmanCount: 2,
      marketCount: 2,
      warehouseCount: 2,
      minerCount: 2,
      blacksmithCount: 2,
      barracksCount: 2,
      hunterGuildCount: 1,
      schoolCount: 2,
      labCount: 2,
      universityCount: 1,
      templeCount: 1,
      templeKeeperCount: 1,
      hasCemetery: true,
      fallenSoulsCount: 3,
      artsPavilionCount: 1,
    });
    for (const cycle of healthy.cycles) {
      expect(cycle.health).toBe('healthy');
      expect(cycle.remedyFa).toBe('');
    }
  });
});
