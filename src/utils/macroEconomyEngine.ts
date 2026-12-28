export type MarketCommodityId = 'food' | 'materials' | 'energy';

export interface CommodityQuote {
  id: MarketCommodityId;
  nameFa: string;
  priceGold: number;
  changePercent: number;
  sharesOwned: number;
}

export type FinancialCrisisStatus = 'stable' | 'inflationary' | 'financial_crisis';

export interface MacroEconomyState {
  inflationRatePercent: number;
  exchangeRateIndex: number;
  activeLoanDebt: number;
  loanInterestRatePercent: number;
  totalCoinsMinted: number;
  commodities: CommodityQuote[];
}

export interface FinancialStabilityReport {
  status: FinancialCrisisStatus;
  statusFa: string;
  yearlyDebtServiceGold: number;
  portfolioValueGold: number;
}

export const MAX_MINT_PER_ACTION = 2000;
export const MAX_EMPIRE_LOAN_DEBT = 5000;

function sanitizeNumber(val: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    return fallback;
  }
  return val;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function roundToTwo(val: number): number {
  return Math.round(val * 100) / 100;
}

function deterministicUnit(seed: number, salt: number): number {
  const safeSeed = Math.floor(Math.abs(sanitizeNumber(seed, 1))) + 1;
  const x = Math.sin(safeSeed * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function createInitialMacroEconomyState(): MacroEconomyState {
  return {
    inflationRatePercent: 4,
    exchangeRateIndex: 1.0,
    activeLoanDebt: 0,
    loanInterestRatePercent: 8,
    totalCoinsMinted: 0,
    commodities: [
      { id: 'food', nameFa: 'بورس غذا', priceGold: 12, changePercent: 0, sharesOwned: 0 },
      { id: 'materials', nameFa: 'بورس مصالح', priceGold: 18, changePercent: 0, sharesOwned: 0 },
      { id: 'energy', nameFa: 'بورس انرژی', priceGold: 25, changePercent: 0, sharesOwned: 0 },
    ],
  };
}

export function mintCoins(
  state: MacroEconomyState,
  amountGold: number
): {
  success: boolean;
  updatedState: MacroEconomyState;
  goldMinted: number;
  reasonFa: string;
} {
  const cleanAmount = Math.floor(sanitizeNumber(amountGold, 0));
  if (cleanAmount <= 0) {
    return {
      success: false,
      updatedState: state,
      goldMinted: 0,
      reasonFa: 'مقدار ضرب سکه باید بیشتر از صفر باشد.',
    };
  }

  const goldMinted = Math.min(cleanAmount, MAX_MINT_PER_ACTION);
  const inflationDelta = roundToTwo((goldMinted / 100) * 1.2);
  const currentInflation = clamp(sanitizeNumber(state.inflationRatePercent, 4), 0, 100);
  const nextInflation = clamp(roundToTwo(currentInflation + inflationDelta), 0, 100);

  const currentExchange = clamp(sanitizeNumber(state.exchangeRateIndex, 1.0), 0.25, 4.0);
  const exchangeDelta = (goldMinted / 1000) * 0.08;
  const nextExchange = clamp(roundToTwo(currentExchange - exchangeDelta), 0.25, 4.0);

  const currentTotalMinted = Math.max(0, Math.floor(sanitizeNumber(state.totalCoinsMinted, 0)));

  return {
    success: true,
    updatedState: {
      ...state,
      inflationRatePercent: nextInflation,
      exchangeRateIndex: nextExchange,
      totalCoinsMinted: currentTotalMinted + goldMinted,
    },
    goldMinted,
    reasonFa: `${goldMinted} سکه طلا ضرب شد و نرخ تورم به ${nextInflation}٪ رسید.`,
  };
}

export function takeEmpireLoan(
  state: MacroEconomyState,
  principalGold: number
): {
  success: boolean;
  updatedState: MacroEconomyState;
  goldReceived: number;
  reasonFa: string;
} {
  const cleanPrincipal = Math.floor(sanitizeNumber(principalGold, 0));
  if (cleanPrincipal <= 0) {
    return {
      success: false,
      updatedState: state,
      goldReceived: 0,
      reasonFa: 'مبلغ وام درخواستی نامعتبر است.',
    };
  }

  const currentDebt = Math.max(0, Math.floor(sanitizeNumber(state.activeLoanDebt, 0)));
  if (currentDebt + cleanPrincipal > MAX_EMPIRE_LOAN_DEBT) {
    return {
      success: false,
      updatedState: state,
      goldReceived: 0,
      reasonFa: `سقف بدهی کلان (${MAX_EMPIRE_LOAN_DEBT} طلا) تکمیل شده است.`,
    };
  }

  const nextDebt = currentDebt + cleanPrincipal;

  return {
    success: true,
    updatedState: {
      ...state,
      activeLoanDebt: nextDebt,
    },
    goldReceived: cleanPrincipal,
    reasonFa: `وام ${cleanPrincipal} طلا دریافت شد. بدهی کل: ${nextDebt} طلا.`,
  };
}

export function repayEmpireLoan(
  state: MacroEconomyState,
  paymentGold: number,
  currentGold: number
): {
  success: boolean;
  updatedState: MacroEconomyState;
  goldPaid: number;
  updatedGold: number;
  reasonFa: string;
} {
  const safeGold = Math.max(0, Math.floor(sanitizeNumber(currentGold, 0)));
  const safeDebt = Math.max(0, Math.floor(sanitizeNumber(state.activeLoanDebt, 0)));
  const cleanPayment = Math.floor(sanitizeNumber(paymentGold, 0));

  if (safeDebt <= 0) {
    return {
      success: false,
      updatedState: state,
      goldPaid: 0,
      updatedGold: safeGold,
      reasonFa: 'بدهی فعالی برای بازپرداخت وجود ندارد.',
    };
  }

  if (cleanPayment <= 0 || safeGold <= 0) {
    return {
      success: false,
      updatedState: state,
      goldPaid: 0,
      updatedGold: safeGold,
      reasonFa: 'موجودی طلا برای بازپرداخت وام کافی نیست.',
    };
  }

  const goldPaid = Math.min(cleanPayment, safeDebt, safeGold);
  const nextDebt = Math.max(0, safeDebt - goldPaid);
  const updatedGold = Math.max(0, safeGold - goldPaid);

  const currentInflation = clamp(sanitizeNumber(state.inflationRatePercent, 4), 0, 100);
  const inflationCooling = roundToTwo((goldPaid / 500) * 0.6);
  const nextInflation = clamp(roundToTwo(currentInflation - inflationCooling), 0, 100);

  return {
    success: true,
    updatedState: {
      ...state,
      activeLoanDebt: nextDebt,
      inflationRatePercent: nextInflation,
    },
    goldPaid,
    updatedGold,
    reasonFa: `${goldPaid} طلا از بدهی تسویه شد. بدهی باقیمانده: ${nextDebt} طلا.`,
  };
}

export function tradeResourceStock(
  state: MacroEconomyState,
  commodityId: MarketCommodityId,
  action: 'buy' | 'sell',
  quantity: number,
  currentGold: number
): {
  success: boolean;
  updatedState: MacroEconomyState;
  updatedGold: number;
  totalTradeGold: number;
  reasonFa: string;
} {
  const safeGold = Math.max(0, Math.floor(sanitizeNumber(currentGold, 0)));
  const safeQuantity = Math.floor(sanitizeNumber(quantity, 0));

  if (safeQuantity < 1) {
    return {
      success: false,
      updatedState: state,
      updatedGold: safeGold,
      totalTradeGold: 0,
      reasonFa: 'تعداد سهام مورد معامله باید حداقل ۱ باشد.',
    };
  }

  const target = state.commodities.find((c) => c.id === commodityId);
  if (!target) {
    return {
      success: false,
      updatedState: state,
      updatedGold: safeGold,
      totalTradeGold: 0,
      reasonFa: 'نماد بورسی مورد نظر یافت نشد.',
    };
  }

  const unitPrice = Math.max(2, Math.round(sanitizeNumber(target.priceGold, 10)));
  const totalTradeGold = unitPrice * safeQuantity;

  if (action === 'buy') {
    if (safeGold < totalTradeGold) {
      return {
        success: false,
        updatedState: state,
        updatedGold: safeGold,
        totalTradeGold: 0,
        reasonFa: 'طلای کافی برای خرید این سهام وجود ندارد.',
      };
    }

    const updatedCommodities = state.commodities.map((c) =>
      c.id === commodityId
        ? { ...c, sharesOwned: Math.max(0, Math.floor(sanitizeNumber(c.sharesOwned, 0))) + safeQuantity }
        : c
    );

    return {
      success: true,
      updatedState: {
        ...state,
        commodities: updatedCommodities,
      },
      updatedGold: safeGold - totalTradeGold,
      totalTradeGold,
      reasonFa: `${safeQuantity} سهم از ${target.nameFa} به ارزش ${totalTradeGold} طلا خریداری شد.`,
    };
  }

  const currentShares = Math.max(0, Math.floor(sanitizeNumber(target.sharesOwned, 0)));
  if (currentShares < safeQuantity) {
    return {
      success: false,
      updatedState: state,
      updatedGold: safeGold,
      totalTradeGold: 0,
      reasonFa: 'تعداد سهام کافی برای فروش در اختیار ندارید.',
    };
  }

  const updatedCommodities = state.commodities.map((c) =>
    c.id === commodityId
      ? { ...c, sharesOwned: currentShares - safeQuantity }
      : c
  );

  return {
    success: true,
    updatedState: {
      ...state,
      commodities: updatedCommodities,
    },
    updatedGold: safeGold + totalTradeGold,
    totalTradeGold,
    reasonFa: `${safeQuantity} سهم از ${target.nameFa} به ارزش ${totalTradeGold} طلا فروخته شد.`,
  };
}

export function evaluateFinancialStability(
  state: MacroEconomyState
): FinancialStabilityReport {
  const inflation = clamp(sanitizeNumber(state.inflationRatePercent, 0), 0, 100);
  const debt = Math.max(0, Math.floor(sanitizeNumber(state.activeLoanDebt, 0)));
  const rate = clamp(sanitizeNumber(state.loanInterestRatePercent, 8), 0, 100);

  let status: FinancialCrisisStatus = 'stable';
  let statusFa = 'پایدار';

  if (inflation >= 35 || debt >= 3500) {
    status = 'financial_crisis';
    statusFa = 'بحران مالی';
  } else if (inflation >= 15 || debt >= 1500) {
    status = 'inflationary';
    statusFa = 'فشار تورمی';
  }

  const yearlyDebtServiceGold = Math.round((debt * rate) / 100);
  const portfolioValueGold = (state.commodities || []).reduce((acc, item) => {
    const price = Math.max(0, Math.round(sanitizeNumber(item.priceGold, 0)));
    const shares = Math.max(0, Math.floor(sanitizeNumber(item.sharesOwned, 0)));
    return acc + price * shares;
  }, 0);

  return {
    status,
    statusFa,
    yearlyDebtServiceGold,
    portfolioValueGold,
  };
}

export function advanceMarketTick(
  state: MacroEconomyState,
  seed: number
): {
  updatedState: MacroEconomyState;
  debtInterestGold: number;
  stability: FinancialStabilityReport;
} {
  const safeInflation = clamp(sanitizeNumber(state.inflationRatePercent, 4), 0, 100);
  const safeExchange = clamp(sanitizeNumber(state.exchangeRateIndex, 1.0), 0.25, 4.0);
  const safeDebt = Math.max(0, Math.floor(sanitizeNumber(state.activeLoanDebt, 0)));
  const safeInterestRate = clamp(sanitizeNumber(state.loanInterestRatePercent, 8), 0, 100);

  const updatedCommodities: CommodityQuote[] = state.commodities.map((c, idx) => {
    const unit = deterministicUnit(seed, idx + 11);
    const swing = (unit - 0.48) * 0.22; // -10.5% to +11.4%
    const inflationDrift = (safeInflation / 100) * 0.05;
    const rawPercent = (swing + inflationDrift) * 100;
    const changePercent = roundToTwo(clamp(rawPercent, -25, 30));

    const currentPrice = Math.max(2, Math.round(sanitizeNumber(c.priceGold, 10)));
    const nextPrice = Math.max(2, Math.round(currentPrice * (1 + changePercent / 100)));

    return {
      ...c,
      priceGold: nextPrice,
      changePercent,
      sharesOwned: Math.max(0, Math.floor(sanitizeNumber(c.sharesOwned, 0))),
    };
  });

  const fxSignal = (deterministicUnit(seed, 97) - 0.5) * 0.1;
  const inflationPenalty = safeInflation > 15 ? -0.02 : 0.005;
  const nextExchange = clamp(roundToTwo(safeExchange + fxSignal + inflationPenalty), 0.25, 4.0);

  const naturalCooling = safeInflation < 35 ? 0.4 : 0.1;
  const nextInflation = clamp(roundToTwo(Math.max(1, safeInflation - naturalCooling)), 0, 100);

  const debtInterestGold = Math.round((safeDebt * safeInterestRate) / 100);

  const updatedState: MacroEconomyState = {
    ...state,
    inflationRatePercent: nextInflation,
    exchangeRateIndex: nextExchange,
    activeLoanDebt: safeDebt,
    loanInterestRatePercent: safeInterestRate,
    commodities: updatedCommodities,
  };

  const stability = evaluateFinancialStability(updatedState);

  return {
    updatedState,
    debtInterestGold,
    stability,
  };
}
