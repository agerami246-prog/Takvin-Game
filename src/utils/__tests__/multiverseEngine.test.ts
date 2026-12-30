import { describe, it, expect } from 'vitest';
import {
  createInitialMultiverseState,
  openParallelRealm,
  challengeRivalArchitect,
  enactCosmicLaw,
  calculateMultiverseBonuses,
  advanceMultiverseTick,
} from '../multiverseEngine';

describe('multiverseEngine', () => {
  it('1. creates initial multiverse state with expected realms, rivals, and laws', () => {
    const state = createInitialMultiverseState();
    expect(state.dimensionalEssence).toBe(10);
    expect(state.realms).toHaveLength(3);
    expect(state.realms.every((r) => !r.opened)).toBe(true);
    expect(state.rivals).toHaveLength(3);
    expect(state.rivals.every((r) => !r.defeated)).toBe(true);
    expect(state.laws).toHaveLength(4);
    expect(state.laws.every((l) => !l.enacted)).toBe(true);
  });

  it('2. opens a parallel realm when affordable and grants discovery essence bonus', () => {
    const state = createInitialMultiverseState();
    const target = state.realms[0];
    const result = openParallelRealm(state, target.id, { energy: 200, gold: 100 });

    expect(result.success).toBe(true);
    expect(result.updatedResources).toEqual({
      energy: 200 - target.openCost.energy,
      gold: 100 - target.openCost.gold,
    });
    expect(result.updatedState.realms[0].opened).toBe(true);
    expect(result.updatedState.dimensionalEssence).toBeGreaterThan(state.dimensionalEssence);
  });

  it('3. rejects opening a parallel realm when resources are insufficient', () => {
    const state = createInitialMultiverseState();
    const result = openParallelRealm(state, state.realms[0].id, { energy: 20, gold: 10 });

    expect(result.success).toBe(false);
    expect(result.updatedState.realms[0].opened).toBe(false);
    expect(result.updatedResources).toEqual({ energy: 20, gold: 10 });
  });

  it('4. rejects duplicate opening of an already opened parallel realm', () => {
    const state = createInitialMultiverseState();
    const firstOpen = openParallelRealm(state, state.realms[0].id, { energy: 300, gold: 300 });
    const duplicateOpen = openParallelRealm(
      firstOpen.updatedState,
      state.realms[0].id,
      firstOpen.updatedResources
    );

    expect(duplicateOpen.success).toBe(false);
    expect(duplicateOpen.updatedResources).toEqual(firstOpen.updatedResources);
  });

  it('5. resolves rival architect challenge with deterministic victory and rewards', () => {
    const state = createInitialMultiverseState();
    const rival = state.rivals[0]; // powerRating 120
    const res = challengeRivalArchitect(state, rival.id, 150, 42);

    expect(res.success).toBe(true);
    expect(res.victory).toBe(true);
    expect(res.goldEarned).toBe(rival.goldReward);
    expect(res.updatedState.rivals[0].defeated).toBe(true);
    expect(res.updatedState.dimensionalEssence).toBe(state.dimensionalEssence + rival.essenceReward);
  });

  it('6. resolves rival architect challenge with defeat when player power is too low', () => {
    const state = createInitialMultiverseState();
    const rival = state.rivals[1]; // powerRating 260
    const res = challengeRivalArchitect(state, rival.id, 50, 42);

    expect(res.success).toBe(true);
    expect(res.victory).toBe(false);
    expect(res.goldEarned).toBe(0);
    expect(res.updatedState.rivals[1].defeated).toBe(false);
  });

  it('7. rejects challenging an already defeated rival architect', () => {
    const state = createInitialMultiverseState();
    const rival = state.rivals[0];
    const first = challengeRivalArchitect(state, rival.id, 200, 7);
    const second = challengeRivalArchitect(first.updatedState, rival.id, 200, 7);

    expect(second.success).toBe(false);
    expect(second.victory).toBe(false);
    expect(second.goldEarned).toBe(0);
  });

  it('8. enacts cosmic law when dimensional essence is sufficient and rejects duplicate or insufficient essence', () => {
    const initial = createInitialMultiverseState();
    // initial essence is 10, law-absolute-abundance costs 15 -> should fail first
    const insufficient = enactCosmicLaw(initial, 'law-absolute-abundance');
    expect(insufficient.success).toBe(false);

    // Boost essence to 40
    const richState = { ...initial, dimensionalEssence: 40 };
    const enacted = enactCosmicLaw(richState, 'law-absolute-abundance');
    expect(enacted.success).toBe(true);
    expect(enacted.updatedState.dimensionalEssence).toBe(25);
    expect(enacted.updatedState.laws[0].enacted).toBe(true);

    // Duplicate enactment rejected
    const duplicate = enactCosmicLaw(enacted.updatedState, 'law-absolute-abundance');
    expect(duplicate.success).toBe(false);
  });

  it('9. calculates aggregate bonuses and accumulates dimensional essence on advanceMultiverseTick', () => {
    let state = createInitialMultiverseState();
    state = openParallelRealm(state, state.realms[0].id, { energy: 500, gold: 500 }).updatedState;
    state = { ...state, dimensionalEssence: 50 };
    state = enactCosmicLaw(state, 'law-light-speed').updatedState;

    const bonuses = calculateMultiverseBonuses(state);
    expect(bonuses.openedRealmsCount).toBe(1);
    expect(bonuses.enactedLawsCount).toBe(1);
    expect(bonuses.essencePerTick).toBe(4);
    expect(bonuses.energyBonusPerTick).toBe(15);
    expect(bonuses.economyBonusPercent).toBe(10);
    expect(bonuses.combatBonusPercent).toBe(10);

    const essenceBeforeTick = state.dimensionalEssence;
    const tickResult = advanceMultiverseTick(state);
    expect(tickResult.updatedState.dimensionalEssence).toBe(essenceBeforeTick + 4);
  });

  it('10. guards against NaN, Infinity, and negative values safely', () => {
    const state = createInitialMultiverseState();
    const badState = { ...state, dimensionalEssence: Number.NaN };

    const openRes = openParallelRealm(badState, state.realms[0].id, {
      energy: -50,
      gold: Number.NaN,
    });
    expect(openRes.success).toBe(false);
    expect(openRes.updatedResources).toEqual({ energy: 0, gold: 0 });

    const duelRes = challengeRivalArchitect(badState, state.rivals[0].id, Number.NaN, Number.POSITIVE_INFINITY);
    expect(duelRes.victory).toBe(false);

    const tickRes = advanceMultiverseTick(badState);
    expect(Number.isFinite(tickRes.updatedState.dimensionalEssence)).toBe(true);
    expect(tickRes.updatedState.dimensionalEssence).toBe(0);
  });
});
