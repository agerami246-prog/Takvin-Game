import { describe, expect, it } from 'vitest';
import { createAlienFaction, declareWar, proposeTreaty } from '../diplomacyEngine';
import {
  advanceTradeRoutesTick,
  calculateTradeQuote,
  createInitialMarketPrices,
  createTradeRoute,
  executeMarketTrade,
  GALACTIC_TRADE_CONFIG,
  updateMarketPrices,
  type TradeResourcesBag,
} from '../galacticTradeEngine';

describe('galacticTradeEngine (Phase 7 · Module 7.2)', () => {
  it('1. returns deterministic baseline initial market prices', () => {
    const prices = createInitialMarketPrices();
    expect(prices).toEqual({
      food: 2,
      materials: 4,
      energy: 5,
    });
  });

  it('2. deterministically updates market prices with a numeric seed and clamps bounds', () => {
    const initial = createInitialMarketPrices();
    const firstRun = updateMarketPrices(initial, 42);
    const secondRun = updateMarketPrices(initial, 42);

    expect(firstRun).toEqual(secondRun);
    expect(firstRun.food).toBeGreaterThanOrEqual(GALACTIC_TRADE_CONFIG.minPrices.food);
    expect(firstRun.food).toBeLessThanOrEqual(GALACTIC_TRADE_CONFIG.maxPrices.food);
    expect(firstRun.materials).toBeGreaterThanOrEqual(
      GALACTIC_TRADE_CONFIG.minPrices.materials,
    );
    expect(firstRun.materials).toBeLessThanOrEqual(
      GALACTIC_TRADE_CONFIG.maxPrices.materials,
    );
    expect(firstRun.energy).toBeGreaterThanOrEqual(GALACTIC_TRADE_CONFIG.minPrices.energy);
    expect(firstRun.energy).toBeLessThanOrEqual(GALACTIC_TRADE_CONFIG.maxPrices.energy);

    // Extreme values are clamped safely
    const clampedHigh = updateMarketPrices(
      { food: 999, materials: 999, energy: 999 },
      100,
    );
    expect(clampedHigh.food).toBeLessThanOrEqual(GALACTIC_TRADE_CONFIG.maxPrices.food);
    expect(clampedHigh.materials).toBeLessThanOrEqual(
      GALACTIC_TRADE_CONFIG.maxPrices.materials,
    );
    expect(clampedHigh.energy).toBeLessThanOrEqual(GALACTIC_TRADE_CONFIG.maxPrices.energy);
  });

  it('3. calculates accurate buy and sell quotes including tariff rates', () => {
    const prices = { food: 2, materials: 4, energy: 5 };

    // Buy 50 materials @ 4 = 200 gross + 10% tariff (20) = 220 net cost
    const buyQuote = calculateTradeQuote('materials', 50, 'buy', prices, 0.1);
    expect(buyQuote).toEqual({
      unitPrice: 4,
      grossGold: 200,
      tariffGold: 20,
      netGold: 220,
    });

    // Sell 50 energy @ 5 = 250 gross - 10% tariff (25) = 225 net proceeds
    const sellQuote = calculateTradeQuote('energy', 50, 'sell', prices, 0.1);
    expect(sellQuote).toEqual({
      unitPrice: 5,
      grossGold: 250,
      tariffGold: 25,
      netGold: 225,
    });
  });

  it('4. executes a successful spot market buy and deducts netGold', () => {
    const prices = createInitialMarketPrices(); // food = 2
    const bag: TradeResourcesBag = { food: 100, materials: 50, energy: 40, gold: 300 };

    // Buy 50 food @ 2 = 100 gross + 10 tariff = 110 gold
    const res = executeMarketTrade(bag, 'food', 50, 'buy', prices, 0.1);

    expect(res.success).toBe(true);
    expect(res.updatedResources.food).toBe(150);
    expect(res.updatedResources.gold).toBe(190);
    expect(res.quote.netGold).toBe(110);
  });

  it('5. rejects a spot market buy when gold is insufficient', () => {
    const prices = createInitialMarketPrices(); // energy = 5
    const bag: TradeResourcesBag = { food: 100, materials: 50, energy: 40, gold: 100 };

    // Buy 50 energy @ 5 = 250 + 25 = 275 gold needed
    const res = executeMarketTrade(bag, 'energy', 50, 'buy', prices, 0.1);

    expect(res.success).toBe(false);
    expect(res.updatedResources).toEqual(bag);
    expect(res.reasonFa).toContain('طلای کافی');
  });

  it('6. executes a successful spot market sell and credits netGold', () => {
    const prices = createInitialMarketPrices(); // materials = 4
    const bag: TradeResourcesBag = { food: 100, materials: 80, energy: 40, gold: 50 };

    // Sell 50 materials @ 4 = 200 gross - 20 tariff = 180 gold earned
    const res = executeMarketTrade(bag, 'materials', 50, 'sell', prices, 0.1);

    expect(res.success).toBe(true);
    expect(res.updatedResources.materials).toBe(30);
    expect(res.updatedResources.gold).toBe(230);
    expect(res.quote.netGold).toBe(180);
  });

  it('7. rejects a spot market sell when resource stock is insufficient', () => {
    const prices = createInitialMarketPrices();
    const bag: TradeResourcesBag = { food: 20, materials: 10, energy: 5, gold: 100 };

    const res = executeMarketTrade(bag, 'food', 50, 'sell', prices, 0.1);

    expect(res.success).toBe(false);
    expect(res.updatedResources).toEqual(bag);
    expect(res.reasonFa).toContain('موجودی');
  });

  it('8. rejects trade route creation with warring or hostile factions', () => {
    const baseFaction = createAlienFaction('f_warriors', 'امپراتوری آهن', 'warriors', 3, -55);
    expect(baseFaction.stance).toBe('hostile');

    const hostileAttempt = createTradeRoute('r1', baseFaction, 'materials', 30);
    expect(hostileAttempt.success).toBe(false);
    expect(hostileAttempt.route).toBeNull();

    const warringFaction = declareWar(
      createAlienFaction('f_hive', 'کندوی تاریک', 'hive', 2, 10),
    );
    const warAttempt = createTradeRoute('r2', warringFaction, 'food', 25);
    expect(warAttempt.success).toBe(false);
    expect(warAttempt.route).toBeNull();
  });

  it('9. applies lower tariffRate for trade_pact, allied stance, and traders archetype', () => {
    const neutralScholars = createAlienFaction('f_sch', 'محققان نوری', 'scholars', 2, 10);
    const baseRoute = createTradeRoute('r_base', neutralScholars, 'energy', 20);
    expect(baseRoute.success).toBe(true);

    let alliedTraders = createAlienFaction('f_trd', 'اتحادیه بازرگانان', 'traders', 3, 75);
    const pactRes = proposeTreaty(alliedTraders, 'trade_pact');
    expect(pactRes.accepted).toBe(true);
    alliedTraders = pactRes.updatedFaction;

    const discountedRoute = createTradeRoute('r_disc', alliedTraders, 'energy', 20);
    expect(discountedRoute.success).toBe(true);
    expect(discountedRoute.route!.tariffRate).toBeLessThan(baseRoute.route!.tariffRate);
  });

  it('10. calculates yearly trade route yields and auto-suspends routes when war breaks out', () => {
    const prices = { food: 2, materials: 4, energy: 5 };
    const traders = createAlienFaction('f_1', 'کاروان وگا', 'traders', 2, 40);
    const scholars = createAlienFaction('f_2', 'حکیمان اوریون', 'scholars', 3, 30);

    const r1 = createTradeRoute('route_1', traders, 'materials', 25).route!;
    const r2 = createTradeRoute('route_2', scholars, 'energy', 20).route!;

    // Normal tick with both factions at peace
    const tick1 = advanceTradeRoutesTick([r1, r2], [traders, scholars], prices);
    expect(tick1.activeRouteCount).toBe(2);
    expect(tick1.goldEarned).toBeGreaterThan(0);
    expect(tick1.exportedTotals).toEqual({
      food: 0,
      materials: 25,
      energy: 20,
    });

    // Now war breaks out with scholars -> route_2 must auto-suspend
    const warringScholars = declareWar(scholars);
    const tick2 = advanceTradeRoutesTick(
      tick1.updatedRoutes,
      [traders, warringScholars],
      prices,
    );

    expect(tick2.activeRouteCount).toBe(1);
    const suspendedRoute = tick2.updatedRoutes.find((r) => r.id === 'route_2');
    expect(suspendedRoute?.active).toBe(false);
    expect(tick2.exportedTotals.energy).toBe(0);
    expect(tick2.exportedTotals.materials).toBe(25);
  });
});
