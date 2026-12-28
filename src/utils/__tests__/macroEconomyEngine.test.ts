import { describe, it, expect } from 'vitest';
import {
  createInitialMacroEconomyState,
  mintCoins,
  takeEmpireLoan,
  repayEmpireLoan,
  tradeResourceStock,
  evaluateFinancialStability,
  advanceMarketTick,
} from '../macroEconomyEngine';

describe('macroEconomyEngine', () => {
  it('1. creates valid initial macro economy state with 3 resource stock commodities', () => {
    const state = createInitialMacroEconomyState();
    expect(state.inflationRatePercent).toBe(4);
    expect(state.exchangeRateIndex).toBe(1.0);
    expect(state.activeLoanDebt).toBe(0);
    expect(state.loanInterestRatePercent).toBe(8);
    expect(state.totalCoinsMinted).toBe(0);
    expect(state.commodities).toHaveLength(3);
    expect(state.commodities.map((c) => c.id)).toEqual(['food', 'materials', 'energy']);
  });

  it('2. mints coins, raises inflation rate, weakens exchange rate, and caps single mint action at 2000', () => {
    const initial = createInitialMacroEconomyState();
    const res = mintCoins(initial, 5000);
    expect(res.success).toBe(true);
    expect(res.goldMinted).toBe(2000);
    expect(res.updatedState.totalCoinsMinted).toBe(2000);
    expect(res.updatedState.inflationRatePercent).toBeGreaterThan(initial.inflationRatePercent);
    expect(res.updatedState.exchangeRateIndex).toBeLessThan(initial.exchangeRateIndex);
  });

  it('3. takes an empire loan within debt cap and rejects loans exceeding the 5000 debt cap', () => {
    const initial = createInitialMacroEconomyState();
    const loan1 = takeEmpireLoan(initial, 3000);
    expect(loan1.success).toBe(true);
    expect(loan1.goldReceived).toBe(3000);
    expect(loan1.updatedState.activeLoanDebt).toBe(3000);

    const loan2 = takeEmpireLoan(loan1.updatedState, 2500);
    expect(loan2.success).toBe(false);
    expect(loan2.goldReceived).toBe(0);
    expect(loan2.updatedState.activeLoanDebt).toBe(3000);
  });

  it('4. repays empire loan partially or fully and cools inflation', () => {
    const initial = createInitialMacroEconomyState();
    const withLoan = takeEmpireLoan(initial, 1000).updatedState;
    const repay = repayEmpireLoan(withLoan, 600, 1500);

    expect(repay.success).toBe(true);
    expect(repay.goldPaid).toBe(600);
    expect(repay.updatedGold).toBe(900);
    expect(repay.updatedState.activeLoanDebt).toBe(400);
    expect(repay.updatedState.inflationRatePercent).toBeLessThan(withLoan.inflationRatePercent);
  });

  it('5. rejects loan repayment when active debt is 0 or player gold is 0', () => {
    const initial = createInitialMacroEconomyState();
    const noDebtRepay = repayEmpireLoan(initial, 500, 1000);
    expect(noDebtRepay.success).toBe(false);

    const withLoan = takeEmpireLoan(initial, 1000).updatedState;
    const brokeRepay = repayEmpireLoan(withLoan, 500, 0);
    expect(brokeRepay.success).toBe(false);
    expect(brokeRepay.goldPaid).toBe(0);
  });

  it('6. buys and sells resource stock shares accurately', () => {
    const initial = createInitialMacroEconomyState();
    // Food price is 12 gold
    const buyRes = tradeResourceStock(initial, 'food', 'buy', 3, 100);
    expect(buyRes.success).toBe(true);
    expect(buyRes.totalTradeGold).toBe(36);
    expect(buyRes.updatedGold).toBe(64);
    expect(buyRes.updatedState.commodities.find((c) => c.id === 'food')?.sharesOwned).toBe(3);

    const sellRes = tradeResourceStock(buyRes.updatedState, 'food', 'sell', 2, buyRes.updatedGold);
    expect(sellRes.success).toBe(true);
    expect(sellRes.totalTradeGold).toBe(24);
    expect(sellRes.updatedGold).toBe(88);
    expect(sellRes.updatedState.commodities.find((c) => c.id === 'food')?.sharesOwned).toBe(1);
  });

  it('7. rejects buying stock with insufficient gold or selling stock with insufficient shares', () => {
    const initial = createInitialMacroEconomyState();
    const failedBuy = tradeResourceStock(initial, 'energy', 'buy', 2, 10);
    expect(failedBuy.success).toBe(false);
    expect(failedBuy.updatedGold).toBe(10);

    const failedSell = tradeResourceStock(initial, 'energy', 'sell', 1, 100);
    expect(failedSell.success).toBe(false);
    expect(failedSell.updatedGold).toBe(100);
  });

  it('8. classifies financial stability into stable, inflationary, and financial_crisis', () => {
    const initial = createInitialMacroEconomyState();
    expect(evaluateFinancialStability(initial).status).toBe('stable');

    const inflationaryState = { ...initial, inflationRatePercent: 18 };
    expect(evaluateFinancialStability(inflationaryState).status).toBe('inflationary');

    const crisisState = { ...initial, activeLoanDebt: 4000 };
    const report = evaluateFinancialStability(crisisState);
    expect(report.status).toBe('financial_crisis');
    expect(report.yearlyDebtServiceGold).toBe(320);
  });

  it('9. deterministically advances market tick prices and exchange rate from numeric seed', () => {
    const initial = createInitialMacroEconomyState();
    const tickA = advanceMarketTick(initial, 4242);
    const tickB = advanceMarketTick(initial, 4242);

    expect(tickA.updatedState).toEqual(tickB.updatedState);
    expect(tickA.updatedState.commodities.every((c) => c.priceGold >= 2)).toBe(true);
    expect(tickA.updatedState.exchangeRateIndex).toBeGreaterThanOrEqual(0.25);
    expect(tickA.updatedState.exchangeRateIndex).toBeLessThanOrEqual(4.0);
  });

  it('10. guards against NaN, Infinity, and negative inputs across all engine operations', () => {
    const initial = createInitialMacroEconomyState();
    expect(mintCoins(initial, Number.NaN).success).toBe(false);
    expect(mintCoins(initial, -200).success).toBe(false);
    expect(takeEmpireLoan(initial, Number.POSITIVE_INFINITY).success).toBe(false);
    expect(repayEmpireLoan(initial, -50, Number.NaN).success).toBe(false);
    expect(tradeResourceStock(initial, 'food', 'buy', -3, 500).success).toBe(false);

    const tick = advanceMarketTick(initial, Number.NaN);
    expect(Number.isFinite(tick.updatedState.inflationRatePercent)).toBe(true);
    expect(Number.isFinite(tick.updatedState.exchangeRateIndex)).toBe(true);
  });
});
