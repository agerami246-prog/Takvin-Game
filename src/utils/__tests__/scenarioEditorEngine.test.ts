import { describe, expect, it } from 'vitest';
import {
  CUSTOM_BIOMES,
  CUSTOM_RACE_ARCHETYPES,
  MAX_RECENT_LOGS,
  MAX_SAVED_SCENARIOS,
  activateCustomScenario,
  advanceScenarioCommunityTick,
  classifyScenarioDifficulty,
  createInitialScenarioEditorState,
  deleteSavedScenario,
  evaluateScenarioEditorSummary,
  importScenarioByShareCode,
  likeCommunityScenario,
  publishScenarioToCommunity,
  saveDraftAsScenario,
  updateScenarioDraft,
} from '../scenarioEditorEngine';

describe('scenarioEditorEngine', () => {
  it('initializes clean draft and 3 deterministic community scenarios with TKV share codes', () => {
    const stateA = createInitialScenarioEditorState(37);
    const stateB = createInitialScenarioEditorState(37);

    expect(stateA).toEqual(stateB);
    expect(stateA.draft.biome).toBe('verdant_garden');
    expect(stateA.draft.raceArchetype).toBe('celestial_cultivators');
    expect(stateA.savedScenarios).toEqual([]);
    expect(stateA.activeScenarioId).toBeNull();
    expect(stateA.totalPublished).toBe(0);
    expect(stateA.recentLogs).toEqual([]);

    expect(CUSTOM_BIOMES).toHaveLength(5);
    expect(CUSTOM_RACE_ARCHETYPES).toHaveLength(4);
    expect(stateA.communityScenarios).toHaveLength(3);

    const codes = new Set(stateA.communityScenarios.map((s) => s.shareCode));
    expect(codes.size).toBe(3);
    for (const scenario of stateA.communityScenarios) {
      expect(scenario.shareCode).toMatch(/^TKV-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
      expect(scenario.publishedToCommunity).toBe(true);
      expect(scenario.isPlayerCreated).toBe(false);
    }
  });

  it('classifies scenario difficulty deterministically across all 4 tiers', () => {
    expect(
      classifyScenarioDifficulty({
        resourceMultiplier: 2.5,
        disasterFrequencyPercent: 5,
        startingGold: 1000,
        startingEnergy: 1000,
        daoGrowthRate: 2.5,
        pvpEnabled: false,
      }),
    ).toBe('relaxed');

    expect(
      classifyScenarioDifficulty({
        resourceMultiplier: 1.0,
        disasterFrequencyPercent: 25,
        startingGold: 500,
        startingEnergy: 500,
        daoGrowthRate: 1.0,
        pvpEnabled: false,
      }),
    ).toBe('balanced');

    expect(
      classifyScenarioDifficulty({
        resourceMultiplier: 0.8,
        disasterFrequencyPercent: 60,
        startingGold: 300,
        startingEnergy: 300,
        daoGrowthRate: 0.9,
        pvpEnabled: true,
      }),
    ).toBe('hardcore');

    expect(
      classifyScenarioDifficulty({
        resourceMultiplier: 0.5,
        disasterFrequencyPercent: 95,
        startingGold: 50,
        startingEnergy: 50,
        daoGrowthRate: 0.5,
        pvpEnabled: true,
      }),
    ).toBe('cataclysm');
  });

  it('updates draft immutably with bounds clamping and NaN/Infinity/negative guards', () => {
    const initial = createInitialScenarioEditorState(37);
    const updated = updateScenarioDraft(initial, {
      title: 'امپراتوری آتش',
      planetName: 'آذرآباد',
      biome: 'obsidian_volcanic',
      raceName: 'آذرین‌ها',
      raceArchetype: 'mecha_forgers',
      rulesPatch: {
        resourceMultiplier: 9.5,
        disasterFrequencyPercent: -25,
        startingGold: 99999,
        startingEnergy: 10,
        daoGrowthRate: 0.1,
        pvpEnabled: true,
      },
    });

    expect(initial.draft.biome).toBe('verdant_garden');
    expect(updated.draft.biome).toBe('obsidian_volcanic');
    expect(updated.draft.raceArchetype).toBe('mecha_forgers');
    expect(updated.draft.rules).toEqual({
      resourceMultiplier: 3.0,
      disasterFrequencyPercent: 0,
      startingGold: 5000,
      startingEnergy: 50,
      daoGrowthRate: 0.5,
      pvpEnabled: true,
    });

    const guarded = updateScenarioDraft(updated, {
      biome: 'invalid_biome' as never,
      raceArchetype: 'invalid_race' as never,
      rulesPatch: {
        resourceMultiplier: Number.NaN,
        disasterFrequencyPercent: Number.POSITIVE_INFINITY,
        startingGold: Number.NEGATIVE_INFINITY,
        daoGrowthRate: Number.NaN,
      },
    });

    expect(guarded.draft.biome).toBe('obsidian_volcanic');
    expect(guarded.draft.raceArchetype).toBe('mecha_forgers');
    expect(guarded.draft.rules).toEqual(updated.draft.rules);
  });

  it('saves draft with deterministic shareCode, rejects invalid names, and enforces 12-scenario cap', () => {
    const author = { displayName: 'معمار بزرگ', architectTag: 'ARC-777' };
    let state = createInitialScenarioEditorState(37);

    const badTitleState = updateScenarioDraft(state, { title: 'ا' });
    const rejected = saveDraftAsScenario(badTitleState, author, 10, 101);
    expect(rejected.success).toBe(false);
    expect(rejected.createdScenario).toBeNull();

    const emptyPlanetState = updateScenarioDraft(state, { planetName: '  ' });
    expect(saveDraftAsScenario(emptyPlanetState, author, 10, 101).success).toBe(false);

    const saveA = saveDraftAsScenario(state, author, 12, 4242);
    const saveB = saveDraftAsScenario(state, author, 12, 4242);
    expect(saveA.success).toBe(true);
    expect(saveA.createdScenario?.shareCode).toMatch(/^TKV-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(saveA.createdScenario?.shareCode).toBe(saveB.createdScenario?.shareCode);

    for (let i = 0; i < MAX_SAVED_SCENARIOS; i++) {
      state = updateScenarioDraft(state, { title: `سناریو ${i + 1}` });
      const res = saveDraftAsScenario(state, author, 20 + i, 500 + i);
      expect(res.success).toBe(true);
      state = res.updatedState;
    }
    expect(state.savedScenarios).toHaveLength(MAX_SAVED_SCENARIOS);

    const overflow = saveDraftAsScenario(state, author, 99, 999);
    expect(overflow.success).toBe(false);
    expect(overflow.updatedState.savedScenarios).toHaveLength(MAX_SAVED_SCENARIOS);
  });

  it('publishes saved scenario to community and rejects duplicate publishing', () => {
    const author = { displayName: 'سروش', architectTag: 'ARC-123' };
    const initial = createInitialScenarioEditorState(37);
    const saved = saveDraftAsScenario(initial, author, 15, 888);
    expect(saved.success).toBe(true);
    const scenarioId = saved.createdScenario!.id;

    const pub1 = publishScenarioToCommunity(saved.updatedState, scenarioId, 16);
    expect(pub1.success).toBe(true);
    expect(pub1.shareCode).toBe(saved.createdScenario!.shareCode);
    expect(pub1.updatedState.totalPublished).toBe(1);
    expect(pub1.updatedState.savedScenarios[0].publishedToCommunity).toBe(true);
    expect(pub1.updatedState.communityScenarios).toHaveLength(4);

    const pub2 = publishScenarioToCommunity(pub1.updatedState, scenarioId, 17);
    expect(pub2.success).toBe(false);
    expect(pub2.updatedState.totalPublished).toBe(1);
    expect(pub2.updatedState.communityScenarios).toHaveLength(4);
  });

  it('imports scenario by case-insensitive shareCode, increments downloads, and rejects unknown or duplicate codes', () => {
    const initial = createInitialScenarioEditorState(37);
    const target = initial.communityScenarios[0];
    const lowercaseCode = `  ${target.shareCode.toLowerCase()}  `;

    const imported = importScenarioByShareCode(initial, lowercaseCode, 25);
    expect(imported.success).toBe(true);
    expect(imported.importedScenario?.isPlayerCreated).toBe(false);
    expect(imported.importedScenario?.shareCode).toBe(target.shareCode);
    expect(imported.updatedState.savedScenarios).toHaveLength(1);
    expect(imported.updatedState.communityScenarios[0].downloads).toBe(
      target.downloads + 1,
    );

    const duplicate = importScenarioByShareCode(imported.updatedState, target.shareCode, 26);
    expect(duplicate.success).toBe(false);

    const unknown = importScenarioByShareCode(imported.updatedState, 'TKV-0000-0000', 27);
    expect(unknown.success).toBe(false);

    const empty = importScenarioByShareCode(imported.updatedState, '   ', 27);
    expect(empty.success).toBe(false);
  });

  it('likes community scenarios immutably and rejects unknown IDs', () => {
    const initial = createInitialScenarioEditorState(37);
    const target = initial.communityScenarios[1];

    const liked = likeCommunityScenario(initial, target.id);
    expect(liked.success).toBe(true);
    expect(liked.updatedState.communityScenarios[1].likes).toBe(target.likes + 1);
    expect(initial.communityScenarios[1].likes).toBe(target.likes);

    const missing = likeCommunityScenario(initial, 'non_existent');
    expect(missing.success).toBe(false);
  });

  it('activates custom scenarios, reverts to null, and clears activeScenarioId when deleted', () => {
    const author = { displayName: 'پویا', architectTag: 'ARC-555' };
    const initial = createInitialScenarioEditorState(37);
    const saved = saveDraftAsScenario(initial, author, 10, 321);
    const scenarioId = saved.createdScenario!.id;

    const activated = activateCustomScenario(saved.updatedState, scenarioId, 11);
    expect(activated.success).toBe(true);
    expect(activated.updatedState.activeScenarioId).toBe(scenarioId);
    expect(activated.activeScenario?.id).toBe(scenarioId);

    const deleted = deleteSavedScenario(activated.updatedState, scenarioId);
    expect(deleted.success).toBe(true);
    expect(deleted.updatedState.savedScenarios).toHaveLength(0);
    expect(deleted.updatedState.activeScenarioId).toBeNull();

    const commAct = activateCustomScenario(
      deleted.updatedState,
      deleted.updatedState.communityScenarios[0].id,
      12,
    );
    expect(commAct.success).toBe(true);
    expect(commAct.updatedState.activeScenarioId).toBe(
      deleted.updatedState.communityScenarios[0].id,
    );

    const cleared = activateCustomScenario(commAct.updatedState, null, 13);
    expect(cleared.success).toBe(true);
    expect(cleared.updatedState.activeScenarioId).toBeNull();
    expect(cleared.activeScenario).toBeNull();
  });

  it('advances yearly community tick deterministically with passive downloads and creator royalty gold', () => {
    const author = { displayName: 'آوا', architectTag: 'ARC-900' };
    let state = createInitialScenarioEditorState(37);

    const idleTick = advanceScenarioCommunityTick(state, 100);
    expect(idleTick.newDownloads).toBe(0);
    expect(idleTick.creatorRoyaltyGold).toBe(0);

    const saved = saveDraftAsScenario(state, author, 5, 707);
    const pub = publishScenarioToCommunity(saved.updatedState, saved.createdScenario!.id, 6);
    state = pub.updatedState;

    const tickA = advanceScenarioCommunityTick(state, 2026);
    const tickB = advanceScenarioCommunityTick(state, 2026);

    expect(tickA).toEqual(tickB);
    expect(tickA.newDownloads).toBeGreaterThanOrEqual(1);
    expect(tickA.newDownloads).toBeLessThanOrEqual(5);
    expect(tickA.creatorRoyaltyGold).toBe(tickA.newDownloads * 4);
    expect(tickA.summary.totalCommunityDownloads).toBe(tickA.newDownloads);
  });

  it('evaluates bilingual rank milestones accurately and caps recentLogs at 10', () => {
    const author = { displayName: 'معمار', architectTag: 'ARC-37' };
    let state = createInitialScenarioEditorState(37);

    const novice = evaluateScenarioEditorSummary(state);
    expect(novice.rankEn).toBe('Novice Designer');
    expect(novice.rankFa).toBe('طراح تازه‌کار');

    const firstSave = saveDraftAsScenario(state, author, 1, 10);
    state = firstSave.updatedState;
    const crafter = evaluateScenarioEditorSummary(state);
    expect(crafter.rankEn).toBe('Scenario Crafter');
    expect(crafter.rankFa).toBe('سازنده سناریو');

    for (let i = 0; i < 6; i++) {
      state = updateScenarioDraft(state, { title: `جهان ${i + 1}` });
      const s = saveDraftAsScenario(state, author, 10 + i, 100 + i);
      state = s.updatedState;
      const p = publishScenarioToCommunity(state, s.createdScenario!.id, 20 + i);
      state = p.updatedState;
    }

    const legend = evaluateScenarioEditorSummary(state);
    expect(legend.rankEn).toBe('Legendary Worldwright');
    expect(legend.rankFa).toBe('معمار افسانه‌ای جهان‌ها');
    expect(state.recentLogs.length).toBeLessThanOrEqual(MAX_RECENT_LOGS);
    expect(state.recentLogs).toHaveLength(10);
  });
});
