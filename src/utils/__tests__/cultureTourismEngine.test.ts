import { describe, expect, it } from 'vitest';
import {
  CultureTourismState,
  HUNTER_TOURNAMENT_COST_GOLD,
  MAX_CULTURE_EVENT_LOGS,
  MAX_CULTURE_VENUE_LEVEL,
  MAX_MORALE_BONUS_PERCENT,
  SEASONAL_FESTIVAL_COST_GOLD,
  advanceCultureTourismTick,
  createInitialCultureTourismState,
  evaluateTourismSummary,
  getCultureVenueUpgradeCost,
  hostHunterTournament,
  launchSeasonalFestival,
  upgradeCultureVenue,
} from '../cultureTourismEngine';

describe('cultureTourismEngine', () => {
  it('1. creates the expected initial culture and tourism state', () => {
    const state = createInitialCultureTourismState();
    expect(state).toEqual({
      stadiumLevel: 1,
      theaterLevel: 1,
      resortLevel: 1,
      culturalPrestige: 20,
      moraleBonusPercent: 5,
      interplanetaryTourists: 120,
      activeFestival: null,
      tournamentsHosted: 0,
      recentEvents: [],
    });
  });

  it('2. upgrades stadium, theater, and resort with scaling costs and venue-specific bonuses', () => {
    const initial = createInitialCultureTourismState();
    const stadiumCost = getCultureVenueUpgradeCost(initial, 'stadium');
    const stadiumRes = upgradeCultureVenue(initial, 'stadium', {
      materials: 1000,
      gold: 1000,
    });

    expect(stadiumRes.success).toBe(true);
    expect(stadiumRes.updatedState.stadiumLevel).toBe(2);
    expect(stadiumRes.updatedState.culturalPrestige).toBe(initial.culturalPrestige + 10);
    expect(stadiumRes.updatedResources).toEqual({
      materials: 1000 - stadiumCost.materials,
      gold: 1000 - stadiumCost.gold,
    });
    expect(getCultureVenueUpgradeCost(stadiumRes.updatedState, 'stadium').gold).toBeGreaterThan(
      stadiumCost.gold,
    );

    const theaterRes = upgradeCultureVenue(stadiumRes.updatedState, 'theater', {
      materials: 1000,
      gold: 1000,
    });
    expect(theaterRes.success).toBe(true);
    expect(theaterRes.updatedState.theaterLevel).toBe(2);
    expect(theaterRes.updatedState.culturalPrestige).toBe(
      stadiumRes.updatedState.culturalPrestige + 8,
    );
    expect(theaterRes.updatedState.moraleBonusPercent).toBe(
      stadiumRes.updatedState.moraleBonusPercent + 3,
    );

    const resortRes = upgradeCultureVenue(theaterRes.updatedState, 'resort', {
      materials: 1000,
      gold: 1000,
    });
    expect(resortRes.success).toBe(true);
    expect(resortRes.updatedState.resortLevel).toBe(2);
    expect(resortRes.updatedState.interplanetaryTourists).toBe(
      theaterRes.updatedState.interplanetaryTourists + 80,
    );
  });

  it('3. rejects venue upgrades on insufficient resources and at max level 10 cap', () => {
    const initial = createInitialCultureTourismState();
    const poorRes = upgradeCultureVenue(initial, 'stadium', { materials: 10, gold: 10 });
    expect(poorRes.success).toBe(false);
    expect(poorRes.updatedState).toEqual(initial);
    expect(poorRes.updatedResources).toEqual({ materials: 10, gold: 10 });
    expect(poorRes.reasonFa.length).toBeGreaterThan(0);
    expect(poorRes.reasonEn.length).toBeGreaterThan(0);

    const maxedState: CultureTourismState = {
      ...initial,
      stadiumLevel: MAX_CULTURE_VENUE_LEVEL,
      theaterLevel: MAX_CULTURE_VENUE_LEVEL,
      resortLevel: MAX_CULTURE_VENUE_LEVEL,
      moraleBonusPercent: MAX_MORALE_BONUS_PERCENT,
    };
    const maxRes = upgradeCultureVenue(maxedState, 'resort', { materials: 99999, gold: 99999 });
    expect(maxRes.success).toBe(false);
    expect(maxRes.updatedState.resortLevel).toBe(MAX_CULTURE_VENUE_LEVEL);
    expect(maxRes.updatedResources).toEqual({ materials: 99999, gold: 99999 });
  });

  it('4. hosts a deterministic Hunter Tournament with >= 95 revenue, prestige, and bilingual log', () => {
    const initial = createInitialCultureTourismState();
    const runA = hostHunterTournament(initial, { gold: 200 }, 12, 4242);
    const runB = hostHunterTournament(initial, { gold: 200 }, 12, 4242);

    expect(runA).toEqual(runB);
    expect(runA.success).toBe(true);
    expect(runA.ticketRevenueGold).toBeGreaterThanOrEqual(95);
    expect(runA.updatedGold).toBe(200 - HUNTER_TOURNAMENT_COST_GOLD + runA.ticketRevenueGold);
    expect(runA.updatedState.tournamentsHosted).toBe(1);
    expect(runA.updatedState.culturalPrestige).toBeGreaterThan(initial.culturalPrestige);
    expect(runA.updatedState.interplanetaryTourists).toBeGreaterThan(
      initial.interplanetaryTourists,
    );
    expect(runA.updatedState.moraleBonusPercent).toBeGreaterThan(initial.moraleBonusPercent);
    expect(runA.updatedState.recentEvents).toHaveLength(1);
    expect(runA.updatedState.recentEvents[0].year).toBe(12);
    expect(runA.updatedState.recentEvents[0].titleFa).toContain('تورنمنت');
    expect(runA.updatedState.recentEvents[0].titleEn).toContain('Tournament');

    const upgraded = { ...initial, stadiumLevel: 7 };
    const highLevelRun = hostHunterTournament(upgraded, { gold: 200 }, 12, 4242);
    expect(highLevelRun.ticketRevenueGold).toBeGreaterThan(runA.ticketRevenueGold);
  });

  it('5. rejects Hunter Tournament when gold < 80 and caps recentEvents at 10 entries', () => {
    const initial = createInitialCultureTourismState();
    const rejected = hostHunterTournament(initial, { gold: 79 }, 5, 99);
    expect(rejected.success).toBe(false);
    expect(rejected.ticketRevenueGold).toBe(0);
    expect(rejected.updatedGold).toBe(79);
    expect(rejected.updatedState.tournamentsHosted).toBe(0);

    let state = initial;
    let gold = 500;
    for (let i = 1; i <= 14; i += 1) {
      const res = hostHunterTournament(state, { gold }, 10 + i, 1000 + i);
      expect(res.success).toBe(true);
      state = res.updatedState;
      gold = res.updatedGold;
    }

    expect(state.tournamentsHosted).toBe(14);
    expect(state.recentEvents).toHaveLength(MAX_CULTURE_EVENT_LOGS);
    expect(state.recentEvents[0].year).toBe(24);
    expect(state.moraleBonusPercent).toBeLessThanOrEqual(MAX_MORALE_BONUS_PERCENT);
  });

  it('6. launches seasonal festivals and boosts prestige, tourists, morale, and recentEvents', () => {
    const initial = createInitialCultureTourismState();
    const res = launchSeasonalFestival(initial, 'starlight_carnival', { gold: 150 }, 9);

    expect(res.success).toBe(true);
    expect(res.updatedGold).toBe(150 - SEASONAL_FESTIVAL_COST_GOLD);
    expect(res.updatedState.activeFestival).toBe('starlight_carnival');
    expect(res.updatedState.culturalPrestige).toBeGreaterThan(initial.culturalPrestige);
    expect(res.updatedState.interplanetaryTourists).toBeGreaterThan(
      initial.interplanetaryTourists,
    );
    expect(res.updatedState.moraleBonusPercent).toBeGreaterThan(initial.moraleBonusPercent);
    expect(res.updatedState.recentEvents).toHaveLength(1);
    expect(res.updatedState.recentEvents[0].titleFa).toBe('کارناوال نورستاره');
    expect(res.updatedState.recentEvents[0].titleEn).toBe('Starlight Carnival');
  });

  it('7. rejects duplicate active seasonal festival and insufficient gold for festivals', () => {
    const initial = createInitialCultureTourismState();
    const first = launchSeasonalFestival(initial, 'spring_arts', { gold: 200 }, 3);
    expect(first.success).toBe(true);

    const duplicate = launchSeasonalFestival(
      first.updatedState,
      'spring_arts',
      { gold: first.updatedGold },
      3,
    );
    expect(duplicate.success).toBe(false);
    expect(duplicate.updatedGold).toBe(first.updatedGold);
    expect(duplicate.updatedState.recentEvents).toHaveLength(1);

    const poor = launchSeasonalFestival(first.updatedState, 'harvest_gala', { gold: 59 }, 4);
    expect(poor.success).toBe(false);
    expect(poor.updatedGold).toBe(59);
    expect(poor.updatedState.activeFestival).toBe('spring_arts');
  });

  it('8. advances yearly tourism tick deterministically with gold generation, festival reset, and morale normalization', () => {
    const base = createInitialCultureTourismState();
    const festivalLaunch = launchSeasonalFestival(base, 'hunter_games', { gold: 200 }, 8);
    const boostedState: CultureTourismState = {
      ...festivalLaunch.updatedState,
      moraleBonusPercent: 45,
    };

    const tickA = advanceCultureTourismTick(boostedState, 777);
    const tickB = advanceCultureTourismTick(boostedState, 777);
    const noFestivalTick = advanceCultureTourismTick(
      { ...boostedState, activeFestival: null },
      777,
    );

    expect(tickA).toEqual(tickB);
    expect(tickA.updatedState.activeFestival).toBeNull();
    expect(tickA.updatedState.interplanetaryTourists).toBeGreaterThan(
      boostedState.interplanetaryTourists,
    );
    expect(tickA.yearlyTourismGold).toBeGreaterThan(0);
    expect(tickA.yearlyTourismGold).toBeGreaterThan(noFestivalTick.yearlyTourismGold);
    expect(tickA.updatedState.moraleBonusPercent).toBeLessThan(boostedState.moraleBonusPercent);
    expect(tickA.summary.moraleBonusPercent).toBe(tickA.updatedState.moraleBonusPercent);
  });

  it('9. classifies bilingual tourism summary across Emerging, Vibrant, and Galactic Hub tiers', () => {
    const emerging = evaluateTourismSummary(createInitialCultureTourismState());
    expect(emerging.statusFa).toBe('فرهنگ نوپا');
    expect(emerging.statusEn).toBe('Emerging Culture');
    expect(emerging.expectedYearlyTourismGold).toBeGreaterThan(0);
    expect(emerging.culturePowerScore).toBeGreaterThan(0);

    const vibrant = evaluateTourismSummary({
      ...createInitialCultureTourismState(),
      interplanetaryTourists: 350,
      culturalPrestige: 50,
    });
    expect(vibrant.statusFa).toBe('مقصد فرهنگی پویا');
    expect(vibrant.statusEn).toBe('Vibrant Cultural Destination');

    const galacticByPrestige = evaluateTourismSummary({
      ...createInitialCultureTourismState(),
      interplanetaryTourists: 200,
      culturalPrestige: 185,
    });
    expect(galacticByPrestige.statusFa).toBe('قطب توریسم کهکشانی');
    expect(galacticByPrestige.statusEn).toBe('Galactic Tourism Hub');

    const galacticByTourists = evaluateTourismSummary({
      ...createInitialCultureTourismState(),
      interplanetaryTourists: 850,
      culturalPrestige: 40,
    });
    expect(galacticByTourists.statusFa).toBe('قطب توریسم کهکشانی');
    expect(galacticByTourists.statusEn).toBe('Galactic Tourism Hub');
  });

  it('10. guards all engine functions against NaN, Infinity, and negative inputs', () => {
    const corruptedState: CultureTourismState = {
      stadiumLevel: Number.NaN,
      theaterLevel: Number.POSITIVE_INFINITY,
      resortLevel: -5,
      culturalPrestige: Number.NEGATIVE_INFINITY,
      moraleBonusPercent: 999,
      interplanetaryTourists: -200,
      activeFestival: null,
      tournamentsHosted: Number.NaN,
      recentEvents: [],
    };

    const cost = getCultureVenueUpgradeCost(corruptedState, 'stadium');
    expect(Number.isFinite(cost.materials)).toBe(true);
    expect(Number.isFinite(cost.gold)).toBe(true);
    expect(cost.materials).toBeGreaterThan(0);

    const upg = upgradeCultureVenue(corruptedState, 'theater', {
      materials: Number.NaN,
      gold: -500,
    });
    expect(upg.success).toBe(false);
    expect(upg.updatedResources).toEqual({ materials: 0, gold: 0 });
    expect(upg.updatedState.moraleBonusPercent).toBe(MAX_MORALE_BONUS_PERCENT);

    const tourn = hostHunterTournament(
      corruptedState,
      { gold: 150 },
      Number.NaN,
      Number.POSITIVE_INFINITY,
    );
    expect(tourn.success).toBe(true);
    expect(Number.isFinite(tourn.ticketRevenueGold)).toBe(true);
    expect(tourn.ticketRevenueGold).toBeGreaterThanOrEqual(95);
    expect(Number.isFinite(tourn.updatedGold)).toBe(true);

    const fest = launchSeasonalFestival(
      corruptedState,
      'spring_arts',
      { gold: Number.NEGATIVE_INFINITY },
      -10,
    );
    expect(fest.success).toBe(false);
    expect(fest.updatedGold).toBe(0);

    const tick = advanceCultureTourismTick(corruptedState, Number.NaN);
    expect(Number.isFinite(tick.yearlyTourismGold)).toBe(true);
    expect(tick.yearlyTourismGold).toBeGreaterThanOrEqual(0);
    expect(tick.updatedState.stadiumLevel).toBeGreaterThanOrEqual(1);
    expect(tick.updatedState.stadiumLevel).toBeLessThanOrEqual(MAX_CULTURE_VENUE_LEVEL);
    expect(tick.updatedState.moraleBonusPercent).toBeGreaterThanOrEqual(0);
    expect(tick.updatedState.moraleBonusPercent).toBeLessThanOrEqual(MAX_MORALE_BONUS_PERCENT);
    expect(tick.updatedState.interplanetaryTourists).toBeGreaterThanOrEqual(0);
  });
});
