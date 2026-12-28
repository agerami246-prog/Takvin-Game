import { describe, expect, it } from 'vitest';
import {
  CIVILIZATION_CYCLE_COUNT,
  CIVILIZATION_CYCLE_MIN_EFFICIENCY_FLOOR,
  CIVILIZATION_CYCLE_ORDER,
  FAITH_TEMPLE_KEEPER_ROLE,
  RESEARCH_LAB_SUBGROUP_TAB_IDS,
  computeCivilizationCyclesSnapshot,
  computeCivilizationCyclesSnapshotInto,
  computeLv1StarterQuestState,
  createCivilizationCyclesSnapshot,
  getLv1QuestDismissStorageKey,
  isEndgameMenuUnlockedForTownHall,
} from '../civilizationCyclesEngine';
import {
  MANA_STONE_SAFE_EXCHANGE_CONFIG,
  createDefaultManaStoneExchangeState,
  createDefaultShopInventory,
  evaluateManaStoneSafeExchange,
  executeManaStoneSafeExchange,
  formatManaStoneExchangeDayStamp,
  getManaStoneExchangeStorageKey,
} from '../cityMarketAndShopEngine';
import { resolveCausalCrisisPriority } from '../realTimeCrisisLifecycleEngine';
import { TOWN_HALL_MANA_STONES_HINT_FA } from '../townHallUpgradeRequirementsEngine';

describe('civilizationCyclesEngine — 6 living cycles', () => {
  it('evaluates exactly 6 canonical cycles and keeps Temple Keeper outside the 16-role registry', () => {
    const snap = computeCivilizationCyclesSnapshot({ mainHouseLevel: 1 });
    expect(snap.cycles).toHaveLength(CIVILIZATION_CYCLE_COUNT);
    expect(snap.cycles.map((c) => c.id)).toEqual(CIVILIZATION_CYCLE_ORDER);
    expect(FAITH_TEMPLE_KEEPER_ROLE.id).toBe('faith_temple_keeper');
    expect(FAITH_TEMPLE_KEEPER_ROLE.titleFa).toBe('خادم معبد');
    expect(FAITH_TEMPLE_KEEPER_ROLE.unlockMainHouseLevel).toBe(4);
  });

  it('unlocks cycles progressively from Lv.1 through Lv.5', () => {
    const lv1 = computeCivilizationCyclesSnapshot({ mainHouseLevel: 1 });
    expect(lv1.unlockedCount).toBe(1);
    expect(lv1.cycles.find((c) => c.id === 'food')?.unlocked).toBe(true);
    expect(lv1.cycles.find((c) => c.id === 'economy')?.unlocked).toBe(false);
    expect(lv1.cycles.find((c) => c.id === 'weapons')?.unlocked).toBe(false);
    expect(lv1.cycles.find((c) => c.id === 'knowledge')?.unlocked).toBe(false);
    expect(lv1.cycles.find((c) => c.id === 'faith')?.unlocked).toBe(false);
    expect(lv1.cycles.find((c) => c.id === 'crisis')?.unlocked).toBe(false);
    expect(lv1.hasHeaderAlert).toBe(false);

    const lv2 = computeCivilizationCyclesSnapshot({ mainHouseLevel: 2 });
    expect(lv2.unlockedCount).toBe(3);
    expect(lv2.cycles.find((c) => c.id === 'economy')?.unlocked).toBe(true);
    expect(lv2.cycles.find((c) => c.id === 'weapons')?.unlocked).toBe(true);
    expect(lv2.cycles.find((c) => c.id === 'knowledge')?.unlocked).toBe(false);
    expect(lv2.cycles.find((c) => c.id === 'crisis')?.unlocked).toBe(false);

    const lv3 = computeCivilizationCyclesSnapshot({ mainHouseLevel: 3 });
    expect(lv3.unlockedCount).toBe(5);
    expect(lv3.cycles.find((c) => c.id === 'knowledge')?.unlocked).toBe(true);
    expect(lv3.cycles.find((c) => c.id === 'crisis')?.unlocked).toBe(true);
    expect(lv3.cycles.find((c) => c.id === 'faith')?.unlocked).toBe(false);

    const lv4 = computeCivilizationCyclesSnapshot({ mainHouseLevel: 4 });
    expect(lv4.unlockedCount).toBe(6);
    expect(lv4.cycles.find((c) => c.id === 'faith')?.unlocked).toBe(true);

    const lv5 = computeCivilizationCyclesSnapshot({ mainHouseLevel: 5 });
    expect(lv5.unlockedCount).toBe(6);
    expect(lv5.mainHouseLevel).toBe(5);
  });

  it('mutates the pre-allocated snapshot buffer in place (Zero-Allocation path)', () => {
    const buffer = createCivilizationCyclesSnapshot();
    const cyclesRef = buffer.cycles;
    const entryRefs = buffer.cycles.map((c) => c);

    const returned = computeCivilizationCyclesSnapshotInto(
      {
        mainHouseLevel: 4,
        farmCount: 3,
        waterMillCount: 2,
        bakeryCount: 2,
        marketCount: 1,
        warehouseCount: 1,
        mineShaftCount: 1,
        craftsmanCount: 1,
        blacksmithCount: 1,
        barracksCount: 2,
        schoolCount: 1,
        labCount: 1,
        universityCount: 1,
        templeCount: 1,
        templeKeeperCount: 1,
        hasCemetery: true,
        fallenSoulsCount: 2,
        artsPavilionCount: 1,
        moralePct: 90,
      },
      buffer,
    );

    expect(returned).toBe(buffer);
    expect(buffer.cycles).toBe(cyclesRef);
    for (let i = 0; i < CIVILIZATION_CYCLE_COUNT; i += 1) {
      expect(buffer.cycles[i]).toBe(entryRefs[i]);
    }
    expect(buffer.cycles.find((c) => c.id === 'food')?.health).toBe('healthy');
    expect(buffer.cycles.find((c) => c.id === 'faith')?.health).toBe('healthy');
    expect(buffer.crisisPressurePct).toBeLessThan(35);
    expect(buffer.hasHeaderAlert).toBe(false);
  });

  it('produces causal crisis pressure from the weakest unlocked cycle (Lv.3+)', () => {
    const starvedLv3 = computeCivilizationCyclesSnapshot({
      mainHouseLevel: 3,
      population: 250,
      farmCount: 0,
      waterMillCount: 0,
      bakeryCount: 0,
      mineShaftCount: 1,
      craftsmanCount: 1,
      marketCount: 1,
      warehouseCount: 1,
      minerCount: 1,
      blacksmithCount: 1,
      barracksCount: 2,
      schoolCount: 1,
      labCount: 1,
      universityCount: 1,
    });

    expect(starvedLv3.weakestCycleId).toBe('food');
    expect(starvedLv3.recommendedCrisisTemplateId).toBe('crisis_famine_collapse');
    expect(starvedLv3.crisisPressurePct).toBeGreaterThanOrEqual(35);
    expect(starvedLv3.hasHeaderAlert).toBe(true);
    expect(
      resolveCausalCrisisPriority(
        3,
        starvedLv3.crisisPressurePct,
        starvedLv3.recommendedCrisisTemplateId,
      ),
    ).toBe('crisis_famine_collapse');

    // Gated below Lv.3 and below 35 pressure threshold, and rejects unknown templates
    expect(resolveCausalCrisisPriority(2, 90, 'crisis_famine_collapse')).toBeNull();
    expect(resolveCausalCrisisPriority(4, 20, 'crisis_famine_collapse')).toBeNull();
    expect(resolveCausalCrisisPriority(4, 80, 'nonexistent_template')).toBeNull();
    expect(resolveCausalCrisisPriority(Number.NaN, Number.NaN, 'crisis_famine_collapse')).toBeNull();
  });

  it('enforces the >= 0.7 anti-soft-lock floor on every gameplay multiplier even under total collapse', () => {
    expect(CIVILIZATION_CYCLE_MIN_EFFICIENCY_FLOOR).toBe(0.7);
    const collapsed = computeCivilizationCyclesSnapshot({
      mainHouseLevel: 5,
      population: 5000,
      moralePct: 0,
      farmCount: 0,
      bakeryCount: 0,
      marketCount: 0,
      barracksCount: 0,
      schoolCount: 0,
      labCount: 0,
      templeCount: 0,
    });

    for (const cycle of collapsed.cycles) {
      expect(cycle.efficiencyMultiplier).toBeGreaterThanOrEqual(
        CIVILIZATION_CYCLE_MIN_EFFICIENCY_FLOOR,
      );
      expect(Number.isFinite(cycle.scorePct)).toBe(true);
    }

    expect(collapsed.populationGrowthMultiplier).toBeGreaterThanOrEqual(
      CIVILIZATION_CYCLE_MIN_EFFICIENCY_FLOOR,
    );
    expect(collapsed.economyFlowMultiplier).toBeGreaterThanOrEqual(
      CIVILIZATION_CYCLE_MIN_EFFICIENCY_FLOOR,
    );
    expect(collapsed.combatPowerMultiplier).toBeGreaterThanOrEqual(
      CIVILIZATION_CYCLE_MIN_EFFICIENCY_FLOOR,
    );
    expect(collapsed.researchSpeedMultiplier).toBeGreaterThanOrEqual(
      CIVILIZATION_CYCLE_MIN_EFFICIENCY_FLOOR,
    );
    expect(collapsed.moraleStabilityMultiplier).toBeGreaterThanOrEqual(
      CIVILIZATION_CYCLE_MIN_EFFICIENCY_FLOOR,
    );
  });

  it('prevents newly-unlocked cycles from immediately collapsing to critical before their buildings exist', () => {
    const freshLv2 = computeCivilizationCyclesSnapshot({
      mainHouseLevel: 2,
      farmCount: 1,
      waterMillCount: 1,
      bakeryCount: 1,
      marketCount: 0,
      mineShaftCount: 0,
      craftsmanCount: 0,
      blacksmithCount: 0,
      barracksCount: 0,
    });
    const lv2Economy = freshLv2.cycles.find((c) => c.id === 'economy');
    const lv2Weapons = freshLv2.cycles.find((c) => c.id === 'weapons');
    expect(lv2Economy?.health).not.toBe('critical');
    expect(lv2Weapons?.health).not.toBe('critical');
    expect(lv2Economy?.scorePct).toBeGreaterThanOrEqual(45);
    expect(lv2Weapons?.scorePct).toBeGreaterThanOrEqual(45);

    const freshLv4 = computeCivilizationCyclesSnapshot({
      mainHouseLevel: 4,
      templeCount: 0,
      artsPavilionCount: 0,
      hasCemetery: false,
      moralePct: 75,
    });
    const faithCycle = freshLv4.cycles.find((c) => c.id === 'faith');
    expect(faithCycle?.unlocked).toBe(true);
    expect(faithCycle?.health).not.toBe('critical');
    expect(faithCycle?.scorePct).toBeGreaterThanOrEqual(45);
  });

  it('guards against NaN, Infinity, and negative numeric inputs deterministically', () => {
    const dirty = computeCivilizationCyclesSnapshot({
      mainHouseLevel: Number.NaN,
      population: Number.NEGATIVE_INFINITY,
      moralePct: Number.POSITIVE_INFINITY,
      farmCount: -10,
      waterMillCount: Number.NaN,
      bakeryCount: Number.POSITIVE_INFINITY,
      mineShaftCount: -5,
      craftsmanCount: Number.NaN,
      marketCount: -1,
      blacksmithCount: Number.NaN,
      barracksCount: -3,
      schoolCount: Number.NaN,
      labCount: Number.NEGATIVE_INFINITY,
      universityCount: -2,
      templeCount: Number.NaN,
      templeKeeperCount: -1,
      fallenSoulsCount: Number.NaN,
      artsPavilionCount: Number.NaN,
    });

    expect(dirty.mainHouseLevel).toBe(1);
    expect(Number.isFinite(dirty.crisisPressurePct)).toBe(true);
    expect(Number.isFinite(dirty.weakestCycleScorePct)).toBe(true);
    for (const c of dirty.cycles) {
      expect(Number.isFinite(c.scorePct)).toBe(true);
      expect(Number.isFinite(c.efficiencyMultiplier)).toBe(true);
      expect(c.scorePct).toBeGreaterThanOrEqual(0);
      expect(c.scorePct).toBeLessThanOrEqual(100);
    }
  });

  it('drives the Lv.1 3-step starter quest strictly when mainHouseLevel === 1 and not dismissed', () => {
    const step1 = computeLv1StarterQuestState({
      mainHouseLevel: 1,
      farmCount: 0,
      bakeryCount: 0,
    });
    expect(step1.visible).toBe(true);
    expect(step1.currentStepNumber).toBe(1);
    expect(step1.stepId).toBe('build_farm');
    expect(step1.targetAction).toBe('open_build_plots');

    const step2 = computeLv1StarterQuestState({
      mainHouseLevel: 1,
      farmCount: 1,
      bakeryCount: 0,
    });
    expect(step2.visible).toBe(true);
    expect(step2.currentStepNumber).toBe(2);
    expect(step2.stepId).toBe('build_bakery');
    expect(step2.targetAction).toBe('open_build_workplaces');

    const step3 = computeLv1StarterQuestState({
      mainHouseLevel: 1,
      farmCount: 1,
      bakeryCount: 1,
    });
    expect(step3.visible).toBe(true);
    expect(step3.currentStepNumber).toBe(3);
    expect(step3.stepId).toBe('upgrade_town_hall_lv2');
    expect(step3.targetAction).toBe('open_town_hall');

    const dismissed = computeLv1StarterQuestState({
      mainHouseLevel: 1,
      farmCount: 0,
      bakeryCount: 0,
      dismissed: true,
    });
    expect(dismissed.visible).toBe(false);

    const lv2Hidden = computeLv1StarterQuestState({
      mainHouseLevel: 2,
      farmCount: 0,
      bakeryCount: 0,
    });
    expect(lv2Hidden.visible).toBe(false);
    expect(lv2Hidden.completedAll).toBe(true);

    expect(getLv1QuestDismissStorageKey('slot_a')).not.toBe(
      getLv1QuestDismissStorageKey('slot_b'),
    );
  });

  it('prunes endgame menus before Lv.4/5 while grandfathering legacy high-level saves', () => {
    expect(isEndgameMenuUnlockedForTownHall('clan_federation', 1)).toBe(false);
    expect(isEndgameMenuUnlockedForTownHall('async_pvp', 3)).toBe(false);
    expect(isEndgameMenuUnlockedForTownHall('world_boss', 3)).toBe(false);
    expect(isEndgameMenuUnlockedForTownHall('trial_tower', 3)).toBe(false);
    expect(isEndgameMenuUnlockedForTownHall('colonies', 3)).toBe(false);
    expect(isEndgameMenuUnlockedForTownHall('fleets', 3)).toBe(false);

    expect(isEndgameMenuUnlockedForTownHall('trial_tower', 4)).toBe(true);
    expect(isEndgameMenuUnlockedForTownHall('colonies', 4)).toBe(true);
    expect(isEndgameMenuUnlockedForTownHall('fleets', 4)).toBe(true);
    expect(isEndgameMenuUnlockedForTownHall('clan_federation', 4)).toBe(false);
    expect(isEndgameMenuUnlockedForTownHall('clan_federation', 5)).toBe(true);
    expect(isEndgameMenuUnlockedForTownHall('async_pvp', 5)).toBe(true);
    expect(isEndgameMenuUnlockedForTownHall('world_boss', 5)).toBe(true);

    // Legacy grandfathered saves keep full access
    expect(isEndgameMenuUnlockedForTownHall('clan_federation', 1, true)).toBe(true);
    expect(isEndgameMenuUnlockedForTownHall('world_boss', 2, true)).toBe(true);

    // Alchemy & Genetics grouped in Lab subgroup
    expect(RESEARCH_LAB_SUBGROUP_TAB_IDS.has('alchemy_runes')).toBe(true);
    expect(RESEARCH_LAB_SUBGROUP_TAB_IDS.has('genetic_engineering')).toBe(true);
  });
});

describe('cityMarketAndShopEngine — safe anti-soft-lock manaStones exchange', () => {
  it('exposes the exact dual-path Persian manaStones hint for Town Hall upgrades', () => {
    expect(TOWN_HALL_MANA_STONES_HINT_FA).toBe(
      'سریع‌ترین راه: شکست هیولاهای دانجن · راه جایگزین: مبادله در بازارچه',
    );
  });

  it('enforces gold cost, cooldown, daily cap, day rollover, and saveId isolation', () => {
    expect(MANA_STONE_SAFE_EXCHANGE_CONFIG.goldCostPerStone).toBe(95);
    expect(MANA_STONE_SAFE_EXCHANGE_CONFIG.cooldownMs).toBe(20 * 60 * 1000);
    const t0 = Date.UTC(2026, 11, 21, 10, 0, 0);
    const day1 = formatManaStoneExchangeDayStamp(t0);
    const inv = createDefaultShopInventory();
    const initialState = createDefaultManaStoneExchangeState(day1);

    // Insufficient gold rejected without mutating state
    const poor = executeManaStoneSafeExchange(inv, 50, initialState, t0, day1);
    expect(poor.ok).toBe(false);
    expect(poor.nextGold).toBe(50);
    expect(poor.nextInventory.manaStones).toBe(inv.manaStones);

    // Successful exchange #1
    const first = executeManaStoneSafeExchange(inv, 500, initialState, t0, day1);
    expect(first.ok).toBe(true);
    expect(first.nextGold).toBe(500 - MANA_STONE_SAFE_EXCHANGE_CONFIG.goldCostPerStone);
    expect(first.nextInventory.manaStones).toBe(
      inv.manaStones + MANA_STONE_SAFE_EXCHANGE_CONFIG.stonesGranted,
    );
    expect(first.nextState.exchangesToday).toBe(1);

    // Blocked during cooldown
    const tooSoon = evaluateManaStoneSafeExchange(
      500,
      first.nextState,
      t0 + 5 * 60 * 1000,
      day1,
    );
    expect(tooSoon.canExchange).toBe(false);
    expect(tooSoon.cooldownRemainingMs).toBeGreaterThan(0);

    // Exhaust daily cap cleanly across cooldown windows
    const t1 = t0 + MANA_STONE_SAFE_EXCHANGE_CONFIG.cooldownMs;
    const second = executeManaStoneSafeExchange(
      first.nextInventory,
      first.nextGold,
      first.nextState,
      t1,
      day1,
    );
    expect(second.ok).toBe(true);

    const t2 = t1 + MANA_STONE_SAFE_EXCHANGE_CONFIG.cooldownMs;
    const third = executeManaStoneSafeExchange(
      second.nextInventory,
      second.nextGold,
      second.nextState,
      t2,
      day1,
    );
    expect(third.ok).toBe(true);

    const t3 = t2 + MANA_STONE_SAFE_EXCHANGE_CONFIG.cooldownMs;
    const fourth = executeManaStoneSafeExchange(
      third.nextInventory,
      1000,
      third.nextState,
      t3,
      day1,
    );
    expect(fourth.ok).toBe(false);
    expect(fourth.nextState.exchangesToday).toBe(MANA_STONE_SAFE_EXCHANGE_CONFIG.dailyCap);

    // Day rollover resets daily cap
    const day2 = formatManaStoneExchangeDayStamp(t3 + 24 * 60 * 60 * 1000);
    const nextDayEval = evaluateManaStoneSafeExchange(
      1000,
      third.nextState,
      t3 + 24 * 60 * 60 * 1000,
      day2,
    );
    expect(nextDayEval.canExchange).toBe(true);
    expect(nextDayEval.remainingDailyCap).toBe(MANA_STONE_SAFE_EXCHANGE_CONFIG.dailyCap);

    // NaN/Infinity safety
    const badEval = evaluateManaStoneSafeExchange(Number.NaN, null, Number.NaN);
    expect(badEval.canExchange).toBe(false);
    expect(Number.isFinite(badEval.cooldownRemainingMs)).toBe(true);

    // saveId isolation
    expect(getManaStoneExchangeStorageKey('save_1')).not.toBe(
      getManaStoneExchangeStorageKey('save_2'),
    );
  });
});
