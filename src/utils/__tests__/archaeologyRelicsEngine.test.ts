import { describe, expect, it } from 'vitest';
import {
  MAX_ARCHAEOLOGY_INSTITUTE_LEVEL,
  MAX_ARCHAEOLOGY_LOGS,
  PURIFY_RELIC_ENERGY_COST,
  PURIFY_RELIC_GOLD_COST,
  advanceArchaeologyTick,
  createInitialArchaeologyState,
  evaluateArchaeologySummary,
  excavateRuinSite,
  getInstituteUpgradeCost,
  purifyForbiddenRelic,
  upgradeArchaeologyInstitute,
  type ArchaeologyState,
  type ForbiddenRelicEntity,
  type RuinSiteId,
} from '../archaeologyRelicsEngine';

describe('archaeologyRelicsEngine', () => {
  it('initializes state with 4 distinct bilingual extinct-civilization ruin sites', () => {
    const state = createInitialArchaeologyState();

    expect(state.instituteLevel).toBe(1);
    expect(state.relics).toEqual([]);
    expect(state.excavationsPerformed).toBe(0);
    expect(state.ancientKnowledgePoints).toBe(0);
    expect(state.recentLogs).toEqual([]);
    expect(state.sites).toHaveLength(4);
    expect(state.sites.map((s) => s.id)).toEqual([
      'sunken_observatory',
      'obsidian_vault',
      'astral_necropolis',
      'precursor_spire',
    ]);
    expect(state.sites.map((s) => s.maxDepthMeters)).toEqual([100, 150, 200, 300]);

    for (const site of state.sites) {
      expect(site.nameFa.length).toBeGreaterThan(0);
      expect(site.nameEn.length).toBeGreaterThan(0);
      expect(site.depthMeters).toBe(0);
      expect(site.completed).toBe(false);
      expect(site.curseRiskPercent).toBeGreaterThanOrEqual(5);
      expect(site.curseRiskPercent).toBeLessThanOrEqual(60);
    }
  });

  it('upgrades archaeology institute, rejects insufficient funds, and enforces max level 10', () => {
    const initial = createInitialArchaeologyState();
    const cost1 = getInstituteUpgradeCost(1);
    const cost2 = getInstituteUpgradeCost(2);
    expect(cost2.materials).toBeGreaterThan(cost1.materials);
    expect(cost2.gold).toBeGreaterThan(cost1.gold);

    const insufficient = upgradeArchaeologyInstitute(initial, {
      materials: cost1.materials - 1,
      gold: cost1.gold,
    });
    expect(insufficient.success).toBe(false);
    expect(insufficient.updatedState.instituteLevel).toBe(1);
    expect(insufficient.updatedResources.materials).toBe(cost1.materials - 1);

    const upgraded = upgradeArchaeologyInstitute(initial, {
      materials: cost1.materials + 100,
      gold: cost1.gold + 50,
    });
    expect(upgraded.success).toBe(true);
    expect(upgraded.updatedState.instituteLevel).toBe(2);
    expect(upgraded.updatedResources).toEqual({ materials: 100, gold: 50 });

    const maxState: ArchaeologyState = {
      ...initial,
      instituteLevel: MAX_ARCHAEOLOGY_INSTITUTE_LEVEL,
    };
    const capped = upgradeArchaeologyInstitute(maxState, {
      materials: 999999,
      gold: 999999,
    });
    expect(capped.success).toBe(false);
    expect(capped.updatedState.instituteLevel).toBe(MAX_ARCHAEOLOGY_INSTITUTE_LEVEL);
  });

  it('deterministically excavates ruin sites, gains depth and knowledge, and caps recentLogs at 10', () => {
    const initial = createInitialArchaeologyState();
    const first = excavateRuinSite(
      initial,
      'precursor_spire',
      { energy: 500, gold: 500 },
      12,
      42,
    );
    const firstRepeat = excavateRuinSite(
      initial,
      'precursor_spire',
      { energy: 500, gold: 500 },
      12,
      42,
    );
    expect(first).toEqual(firstRepeat);
    expect(first.success).toBe(true);
    expect(first.depthGained).toBeGreaterThanOrEqual(30);
    expect(first.depthGained).toBeLessThanOrEqual(40);
    expect(first.knowledgeGained).toBe(18);
    expect(first.updatedState.excavationsPerformed).toBe(1);

    // Run 12 digs across sites to verify log capping at 10
    let state = createInitialArchaeologyState();
    let energy = 5000;
    let gold = 5000;
    const siteCycle: RuinSiteId[] = ['precursor_spire', 'astral_necropolis'];
    let digCount = 0;

    for (let i = 0; i < 12; i += 1) {
      const targetSite = siteCycle[i % siteCycle.length];
      const res = excavateRuinSite(state, targetSite, { energy, gold }, 20 + i, 100 + i);
      if (res.success) {
        digCount += 1;
        state = res.updatedState;
        energy = res.updatedResources.energy;
        gold = res.updatedResources.gold;
      }
    }

    expect(digCount).toBeGreaterThanOrEqual(11);
    expect(state.recentLogs).toHaveLength(MAX_ARCHAEOLOGY_LOGS);
    expect(state.recentLogs[0].year).toBeGreaterThanOrEqual(30);
  });

  it('completes a ruin site and guarantees discovery of a cursed forbidden relic', () => {
    let state: ArchaeologyState = {
      ...createInitialArchaeologyState(),
      instituteLevel: 5,
    };
    const site = state.sites.find((s) => s.id === 'sunken_observatory')!;
    // Advance near completion (depthMeters = 75 of 100)
    state = {
      ...state,
      sites: state.sites.map((s) =>
        s.id === 'sunken_observatory' ? { ...s, depthMeters: 75 } : s,
      ),
    };

    const result = excavateRuinSite(
      state,
      'sunken_observatory',
      { energy: 200, gold: 200 },
      55,
      7,
    );

    expect(result.success).toBe(true);
    const updatedSite = result.updatedState.sites.find((s) => s.id === 'sunken_observatory')!;
    expect(updatedSite.depthMeters).toBe(site.maxDepthMeters);
    expect(updatedSite.completed).toBe(true);
    expect(result.knowledgeGained).toBe((15 + 5 * 3) * 2);
    expect(result.discoveredRelic).not.toBeNull();
    expect(result.discoveredRelic?.rarity).toBe('forbidden');
    expect(result.discoveredRelic?.cursed).toBe(true);
    expect(result.discoveredRelic?.purified).toBe(false);
    expect(result.updatedState.relics.length).toBeGreaterThanOrEqual(1);
    expect(result.curseEnergyDrain).toBeGreaterThanOrEqual(5);
    expect(result.updatedResources.energy).toBe(
      200 - site.excavationCostEnergy - result.curseEnergyDrain,
    );
  });

  it('rejects excavation on already-completed sites or with insufficient resources', () => {
    const base = createInitialArchaeologyState();
    const obs = base.sites.find((s) => s.id === 'sunken_observatory')!;

    const lowEnergy = excavateRuinSite(
      base,
      'sunken_observatory',
      { energy: obs.excavationCostEnergy - 1, gold: 500 },
      10,
      1,
    );
    expect(lowEnergy.success).toBe(false);
    expect(lowEnergy.depthGained).toBe(0);

    const lowGold = excavateRuinSite(
      base,
      'sunken_observatory',
      { energy: 500, gold: obs.excavationCostGold - 1 },
      10,
      1,
    );
    expect(lowGold.success).toBe(false);
    expect(lowGold.updatedState.excavationsPerformed).toBe(0);

    const completedState: ArchaeologyState = {
      ...base,
      sites: base.sites.map((s) =>
        s.id === 'sunken_observatory'
          ? { ...s, depthMeters: s.maxDepthMeters, completed: true }
          : s,
      ),
    };
    const alreadyDone = excavateRuinSite(
      completedState,
      'sunken_observatory',
      { energy: 500, gold: 500 },
      10,
      1,
    );
    expect(alreadyDone.success).toBe(false);
    expect(alreadyDone.updatedResources).toEqual({ energy: 500, gold: 500 });
  });

  it('purifies a cursed forbidden relic, boosts bonus by +5, grants knowledge, and rejects re-purification', () => {
    const cursedRelic: ForbiddenRelicEntity = {
      id: 'relic-test-1',
      nameFa: 'کدکس خلقت ممنوعه',
      nameEn: 'Forbidden Codex of Genesis',
      siteId: 'astral_necropolis',
      rarity: 'forbidden',
      domain: 'research',
      bonusPercent: 24,
      cursed: true,
      purified: false,
      discoveredYear: 30,
    };

    const state: ArchaeologyState = {
      ...createInitialArchaeologyState(),
      relics: [cursedRelic],
    };

    const insufficient = purifyForbiddenRelic(
      state,
      'relic-test-1',
      { energy: PURIFY_RELIC_ENERGY_COST - 1, gold: PURIFY_RELIC_GOLD_COST },
      31,
    );
    expect(insufficient.success).toBe(false);
    expect(insufficient.updatedState.relics[0].cursed).toBe(true);

    const purified = purifyForbiddenRelic(
      state,
      'relic-test-1',
      { energy: 120, gold: 150 },
      31,
    );
    expect(purified.success).toBe(true);
    expect(purified.updatedResources).toEqual({
      energy: 120 - PURIFY_RELIC_ENERGY_COST,
      gold: 150 - PURIFY_RELIC_GOLD_COST,
    });
    expect(purified.updatedState.relics[0].cursed).toBe(false);
    expect(purified.updatedState.relics[0].purified).toBe(true);
    expect(purified.updatedState.relics[0].bonusPercent).toBe(29);
    expect(purified.updatedState.ancientKnowledgePoints).toBe(20);
    expect(purified.updatedState.recentLogs).toHaveLength(1);

    const repeat = purifyForbiddenRelic(
      purified.updatedState,
      'relic-test-1',
      { energy: 200, gold: 200 },
      32,
    );
    expect(repeat.success).toBe(false);
    expect(repeat.updatedResources).toEqual({ energy: 200, gold: 200 });
  });

  it('halves bonuses of unpurified cursed relics and unlocks full clamped bonuses upon purification', () => {
    const cursedCombat: ForbiddenRelicEntity = {
      id: 'relic-c1',
      nameFa: 'تاج تیغهای خلاء',
      nameEn: 'Crown of Void Blades',
      siteId: 'obsidian_vault',
      rarity: 'forbidden',
      domain: 'combat',
      bonusPercent: 21,
      cursed: true,
      purified: false,
      discoveredYear: 15,
    };
    const purifiedDao: ForbiddenRelicEntity = {
      id: 'relic-d1',
      nameFa: 'قلب دائوی شکسته',
      nameEn: 'Shattered Dao Heart',
      siteId: 'precursor_spire',
      rarity: 'forbidden',
      domain: 'dao',
      bonusPercent: 30,
      cursed: false,
      purified: true,
      discoveredYear: 18,
    };

    const state: ArchaeologyState = {
      ...createInitialArchaeologyState(),
      relics: [cursedCombat, purifiedDao],
    };

    const before = evaluateArchaeologySummary(state);
    expect(before.unpurifiedForbiddenCount).toBe(1);
    expect(before.combatBonusPercent).toBe(Math.floor(21 / 2));
    expect(before.daoBonusPercent).toBe(30);

    const afterPurify = purifyForbiddenRelic(
      state,
      'relic-c1',
      { energy: 100, gold: 100 },
      20,
    );
    const after = evaluateArchaeologySummary(afterPurify.updatedState);
    expect(after.unpurifiedForbiddenCount).toBe(0);
    expect(after.combatBonusPercent).toBe(26);
  });

  it('grants passive ancient knowledge and research gold on advanceArchaeologyTick', () => {
    const base = createInitialArchaeologyState();
    const state: ArchaeologyState = {
      ...base,
      instituteLevel: 4,
      sites: base.sites.map((s, idx) =>
        idx === 0 ? { ...s, depthMeters: s.maxDepthMeters, completed: true } : s,
      ),
      relics: [
        {
          id: 'r1',
          nameFa: 'اسطرلاب',
          nameEn: 'Astrolabe',
          siteId: 'sunken_observatory',
          rarity: 'rare',
          domain: 'research',
          bonusPercent: 10,
          cursed: false,
          purified: true,
          discoveredYear: 5,
        },
        {
          id: 'r2',
          nameFa: 'کدکس',
          nameEn: 'Codex',
          siteId: 'obsidian_vault',
          rarity: 'forbidden',
          domain: 'dao',
          bonusPercent: 25,
          cursed: true,
          purified: false,
          discoveredYear: 6,
        },
      ],
    };

    const tick = advanceArchaeologyTick(state, 5);
    const tickRepeat = advanceArchaeologyTick(state, 5);
    expect(tick).toEqual(tickRepeat);
    // 2 + 4 + (5 % 3 = 2) = 8
    expect(tick.knowledgeAdded).toBe(8);
    expect(tick.updatedState.ancientKnowledgePoints).toBe(8);
    // 1 purified relic * 12 + 1 completed site * 15 = 27
    expect(tick.relicResearchGold).toBe(27);
    expect(tick.summary.completedSites).toBe(1);
  });

  it('assigns all three bilingual archaeologist rank tiers based on site completions and relics', () => {
    const starter = evaluateArchaeologySummary(createInitialArchaeologyState());
    expect(starter.rankFa).toBe('کاوشگر خرابهها');
    expect(starter.rankEn).toBe('Ruin Explorer');

    const oneSiteState: ArchaeologyState = {
      ...createInitialArchaeologyState(),
      sites: createInitialArchaeologyState().sites.map((s, idx) =>
        idx === 0 ? { ...s, depthMeters: s.maxDepthMeters, completed: true } : s,
      ),
    };
    const mid = evaluateArchaeologySummary(oneSiteState);
    expect(mid.rankFa).toBe('باستانشناس کهکشانی');
    expect(mid.rankEn).toBe('Galactic Archaeologist');

    const fiveRelicsState: ArchaeologyState = {
      ...createInitialArchaeologyState(),
      relics: Array.from({ length: 5 }, (_, idx) => ({
        id: `r-${idx}`,
        nameFa: `عتیقه ${idx}`,
        nameEn: `Relic ${idx}`,
        siteId: 'sunken_observatory' as const,
        rarity: 'rare' as const,
        domain: 'economy' as const,
        bonusPercent: 10,
        cursed: false,
        purified: true,
        discoveredYear: idx + 1,
      })),
    };
    const top = evaluateArchaeologySummary(fiveRelicsState);
    expect(top.rankFa).toBe('نگهبان اسرار ممنوعه');
    expect(top.rankEn).toBe('Keeper of Forbidden Secrets');
  });

  it('guards against NaN, Infinity, negative inputs, and preserves immutability', () => {
    const costNaN = getInstituteUpgradeCost(Number.NaN);
    const costNeg = getInstituteUpgradeCost(-10);
    const costInf = getInstituteUpgradeCost(Number.POSITIVE_INFINITY);
    expect(Number.isFinite(costNaN.materials)).toBe(true);
    expect(Number.isFinite(costNeg.gold)).toBe(true);
    expect(Number.isFinite(costInf.materials)).toBe(true);

    const corrupted: ArchaeologyState = {
      instituteLevel: Number.NaN,
      sites: createInitialArchaeologyState().sites.map((s) => ({
        ...s,
        depthMeters: Number.NaN,
        curseRiskPercent: 500,
      })),
      relics: [
        {
          id: 'bad-r',
          nameFa: 'عتیقه',
          nameEn: 'Relic',
          siteId: 'sunken_observatory',
          rarity: 'forbidden',
          domain: 'research',
          bonusPercent: Number.POSITIVE_INFINITY,
          cursed: true,
          purified: false,
          discoveredYear: -5,
        },
      ],
      excavationsPerformed: -3,
      ancientKnowledgePoints: Number.NEGATIVE_INFINITY,
      recentLogs: [],
    };
    const snapshot = structuredClone(corrupted);

    const summary = evaluateArchaeologySummary(corrupted);
    expect(summary.researchBonusPercent).toBe(2); // clamped fallback 5 -> floor(5/2) = 2
    expect(summary.totalSites).toBe(4);

    const badUpgrade = upgradeArchaeologyInstitute(corrupted, {
      materials: Number.NaN,
      gold: Number.NEGATIVE_INFINITY,
    });
    expect(badUpgrade.success).toBe(false);
    expect(badUpgrade.updatedResources).toEqual({ materials: 0, gold: 0 });

    const badDig = excavateRuinSite(
      corrupted,
      'invalid_site' as RuinSiteId,
      { energy: -20, gold: Number.NaN },
      Number.NaN,
      Number.POSITIVE_INFINITY,
    );
    expect(badDig.success).toBe(false);
    expect(badDig.updatedResources).toEqual({ energy: 0, gold: 0 });

    const safeTick = advanceArchaeologyTick(corrupted, Number.NaN);
    expect(safeTick.knowledgeAdded).toBe(3); // 2 + level 1 + (0 % 3)
    expect(corrupted).toEqual(snapshot);
  });
});
