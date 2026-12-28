import { describe, expect, it } from 'vitest';
import {
  advanceDayNightAndWeather,
  createInitialDynamicWorldState,
  DynamicResourceBag,
  evaluateCitizenReaction,
  hostCityFestival,
  resolveEventChoice,
  triggerChainedEvent,
} from '../dynamicWorldEngine';

describe('dynamicWorldEngine (Phase 15 Part 1)', () => {
  it('1. creates initial dynamic world state with expected defaults', () => {
    const state = createInitialDynamicWorldState();
    expect(state.timeOfDay).toBe('day');
    expect(state.weather).toBe('clear');
    expect(state.moraleScore).toBe(72);
    expect(state.citizenMood).toBe('content');
    expect(state.festivalTicksRemaining).toBe(0);
    expect(state.activeEvent).toBeNull();
    expect(state.recentFeedFa).toEqual(['آسمان شهر آرام و مردم در حال کار روزمره هستند.']);
  });

  it('2. cycles day/night progression in order and selects deterministic weather from seed', () => {
    let state = createInitialDynamicWorldState(); // starts at 'day'
    state = advanceDayNightAndWeather(state, 42);
    expect(state.timeOfDay).toBe('dusk');

    const repeated = advanceDayNightAndWeather(createInitialDynamicWorldState(), 42);
    expect(repeated.weather).toBe(state.weather);

    state = advanceDayNightAndWeather(state, 43);
    expect(state.timeOfDay).toBe('night');
    state = advanceDayNightAndWeather(state, 44);
    expect(state.timeOfDay).toBe('dawn');
    state = advanceDayNightAndWeather(state, 45);
    expect(state.timeOfDay).toBe('day');
  });

  it('3. decrements festivalTicksRemaining during cycle advance without dropping below zero', () => {
    const initial = {
      ...createInitialDynamicWorldState(),
      festivalTicksRemaining: 2,
    };
    const afterOne = advanceDayNightAndWeather(initial, 10);
    expect(afterOne.festivalTicksRemaining).toBe(1);

    const afterTwo = advanceDayNightAndWeather(afterOne, 11);
    expect(afterTwo.festivalTicksRemaining).toBe(0);

    const afterThree = advanceDayNightAndWeather(afterTwo, 12);
    expect(afterThree.festivalTicksRemaining).toBe(0);
  });

  it('4. lowers morale and shifts citizen mood under war and crisis in evaluateCitizenReaction', () => {
    const initial = {
      ...createInitialDynamicWorldState(),
      moraleScore: 55,
      weather: 'storm' as const,
      timeOfDay: 'night' as const,
    };
    const reacted = evaluateCitizenReaction(initial, { atWar: true, activeCrisis: true });
    expect(reacted.moraleScore).toBeLessThan(30);
    expect(reacted.citizenMood).toBe('panicked');
    expect(reacted.reactionSummaryFa.length).toBeGreaterThan(5);
  });

  it('5. boosts morale into celebrating mood when festival and aurora weather are active', () => {
    const initial = {
      ...createInitialDynamicWorldState(),
      moraleScore: 70,
      weather: 'aurora' as const,
      festivalTicksRemaining: 2,
    };
    const reacted = evaluateCitizenReaction(initial, { atWar: false, activeCrisis: false });
    expect(reacted.moraleScore).toBeGreaterThanOrEqual(80);
    expect(reacted.citizenMood).toBe('celebrating');
  });

  it('6. prioritizes wartime_rally chained event when atWar or activeCrisis is true, and peacetime events otherwise', () => {
    const base = createInitialDynamicWorldState();
    const wartimeState = triggerChainedEvent(base, 100, { atWar: true, activeCrisis: false });
    expect(wartimeState.activeEvent).not.toBeNull();
    expect(wartimeState.activeEvent?.chainKey).toBe('wartime_rally');
    expect(wartimeState.activeEvent?.stage).toBe(1);

    const peacetimeEven = triggerChainedEvent(base, 2, { atWar: false, activeCrisis: false });
    expect(peacetimeEven.activeEvent?.chainKey).toBe('harvest_festival');

    const peacetimeOdd = triggerChainedEvent(base, 3, { atWar: false, activeCrisis: false });
    expect(peacetimeOdd.activeEvent?.chainKey).toBe('aurora_phenomenon');
  });

  it('7. advances chained event stages 1 -> 2 -> 3 and closes chain on final stage resolution', () => {
    const base = triggerChainedEvent(createInitialDynamicWorldState(), 2, {
      atWar: false,
      activeCrisis: false,
    });
    expect(base.activeEvent?.chainKey).toBe('harvest_festival');
    expect(base.activeEvent?.stage).toBe(1);

    const resources: DynamicResourceBag = { food: 200, materials: 100, energy: 100, gold: 200 };

    // Stage 1 -> Stage 2
    const step1 = resolveEventChoice(base, 'harvest_s1_sponsor', resources);
    expect(step1.success).toBe(true);
    expect(step1.updatedState.activeEvent?.stage).toBe(2);

    // Stage 2 -> Stage 3
    const step2 = resolveEventChoice(
      step1.updatedState,
      'harvest_s2_feast',
      step1.updatedResources
    );
    expect(step2.success).toBe(true);
    expect(step2.updatedState.activeEvent?.stage).toBe(3);

    // Stage 3 -> null (closed)
    const step3 = resolveEventChoice(
      step2.updatedState,
      'harvest_s3_trade_pact',
      step2.updatedResources
    );
    expect(step3.success).toBe(true);
    expect(step3.updatedState.activeEvent).toBeNull();
    expect(step3.updatedResources.gold).toBeGreaterThan(step2.updatedResources.gold);
  });

  it('8. rejects event choice when player lacks required gold or food', () => {
    const base = triggerChainedEvent(createInitialDynamicWorldState(), 100, {
      atWar: true,
      activeCrisis: false,
    });
    const poorResources: DynamicResourceBag = { food: 5, materials: 50, energy: 50, gold: 10 };

    const result = resolveEventChoice(base, 'rally_s1_full_support', poorResources);
    expect(result.success).toBe(false);
    expect(result.updatedState.activeEvent?.stage).toBe(1);
    expect(result.updatedResources.gold).toBe(10);
    expect(result.updatedResources.food).toBe(5);
  });

  it('9. hosts city festival when resources are sufficient and rejects when insufficient', () => {
    const base = createInitialDynamicWorldState();
    const rich: DynamicResourceBag = { food: 100, materials: 50, energy: 50, gold: 100 };

    const okResult = hostCityFestival(base, rich);
    expect(okResult.success).toBe(true);
    expect(okResult.updatedResources.food).toBe(60);
    expect(okResult.updatedResources.gold).toBe(40);
    expect(okResult.updatedState.festivalTicksRemaining).toBe(3);
    expect(okResult.updatedState.moraleScore).toBe(90);
    expect(okResult.updatedState.citizenMood).toBe('celebrating');

    const poor: DynamicResourceBag = { food: 20, materials: 50, energy: 50, gold: 50 };
    const failResult = hostCityFestival(base, poor);
    expect(failResult.success).toBe(false);
    expect(failResult.updatedState.festivalTicksRemaining).toBe(0);
  });

  it('10. caps recentFeedFa at 15 entries and guards against NaN/Infinity/negative inputs', () => {
    let state = {
      ...createInitialDynamicWorldState(),
      moraleScore: Number.NaN,
      festivalTicksRemaining: -10,
    };

    for (let i = 0; i < 20; i += 1) {
      state = advanceDayNightAndWeather(state, Number.NaN);
    }

    expect(state.recentFeedFa.length).toBe(15);
    expect(Number.isFinite(state.moraleScore)).toBe(true);
    expect(state.moraleScore).toBeGreaterThanOrEqual(0);
    expect(state.moraleScore).toBeLessThanOrEqual(100);
    expect(state.festivalTicksRemaining).toBe(0);

    const brokenBag: DynamicResourceBag = {
      food: Number.NaN,
      materials: -50,
      energy: Number.POSITIVE_INFINITY,
      gold: -10,
    };
    const festAttempt = hostCityFestival(state, brokenBag);
    expect(festAttempt.success).toBe(false);
    expect(festAttempt.updatedResources.food).toBe(0);
    expect(festAttempt.updatedResources.gold).toBe(0);
  });
});
