/**
 * Pure Galactic Trade & Spot Market Engine (Phase 7 · Module 7.2).
 *
 * Pure, deterministic, side-effect-free engine for galactic spot market
 * pricing, buy/sell quotes with tariffs, spot market execution, and
 * interplanetary trade caravan routes with alien factions.
 */

import type { AlienFaction } from './diplomacyEngine';

export type TradeResourceType = 'food' | 'materials' | 'energy';

export interface GalacticMarketPrices {
  food: number;
  materials: number;
  energy: number;
}

export interface TradeResourcesBag {
  food: number;
  materials: number;
  energy: number;
  gold: number;
}

export interface TradeRouteState {
  id: string;
  factionId: string;
  factionNameFa: string;
  exportResource: TradeResourceType;
  volumePerTick: number;
  tariffRate: number;
  active: boolean;
}

export interface TradeQuote {
  unitPrice: number;
  grossGold: number;
  tariffGold: number;
  netGold: number;
}

export interface MarketTradeResult {
  success: boolean;
  updatedResources: TradeResourcesBag;
  quote: TradeQuote;
  reasonFa: string;
}

export interface CreateTradeRouteResult {
  success: boolean;
  route: TradeRouteState | null;
  reasonFa: string;
}

export interface TradeRoutesTickResult {
  updatedRoutes: TradeRouteState[];
  goldEarned: number;
  exportedTotals: Record<TradeResourceType, number>;
  activeRouteCount: number;
}

export const VALID_TRADE_RESOURCES: readonly TradeResourceType[] = [
  'food',
  'materials',
  'energy',
] as const;

export const GALACTIC_TRADE_CONFIG = {
  initialPrices: {
    food: 2,
    materials: 4,
    energy: 5,
  } as const,
  minPrices: {
    food: 1,
    materials: 2,
    energy: 2,
  } as const,
  maxPrices: {
    food: 6,
    materials: 10,
    energy: 12,
  } as const,
  defaultSpotTariffRate: 0.1,
  baseRouteTariffRate: 0.16,
  minTariffRate: 0.02,
  maxTariffRate: 0.3,
  maxRouteVolumePerTick: 500,
} as const;

const RESOURCE_LABELS_FA: Readonly<Record<TradeResourceType, string>> = {
  food: 'غذا',
  materials: 'مصالح',
  energy: 'انرژی',
};

function toSafeFinite(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return value;
}

function toSafeNonNegative(value: unknown, fallback = 0): number {
  return Math.max(0, toSafeFinite(value, fallback));
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function isValidTradeResource(value: unknown): value is TradeResourceType {
  return (
    typeof value === 'string' &&
    (VALID_TRADE_RESOURCES as readonly string[]).includes(value)
  );
}

function sanitizePrices(prices?: Partial<GalacticMarketPrices> | null): GalacticMarketPrices {
  const init = GALACTIC_TRADE_CONFIG.initialPrices;
  const min = GALACTIC_TRADE_CONFIG.minPrices;
  const max = GALACTIC_TRADE_CONFIG.maxPrices;

  return {
    food: Math.round(clamp(toSafeFinite(prices?.food, init.food), min.food, max.food)),
    materials: Math.round(
      clamp(toSafeFinite(prices?.materials, init.materials), min.materials, max.materials),
    ),
    energy: Math.round(clamp(toSafeFinite(prices?.energy, init.energy), min.energy, max.energy)),
  };
}

function sanitizeResourcesBag(bag?: Partial<TradeResourcesBag> | null): TradeResourcesBag {
  return {
    food: Math.floor(toSafeNonNegative(bag?.food, 0)),
    materials: Math.floor(toSafeNonNegative(bag?.materials, 0)),
    energy: Math.floor(toSafeNonNegative(bag?.energy, 0)),
    gold: Math.floor(toSafeNonNegative(bag?.gold, 0)),
  };
}

function deterministicStep(seed: number, salt: number): number {
  const safeSeed = Math.trunc(toSafeFinite(seed, 1));
  // Deterministic 32-bit integer hash mix
  let h = (safeSeed ^ Math.imul(salt, 0x9e3779b9)) | 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  const mixed = ((h ^ (h >>> 16)) >>> 0) % 3;
  // Maps 0 -> -1, 1 -> 0, 2 -> +1
  return mixed - 1;
}

/**
 * Creates the baseline galactic spot market prices.
 */
export function createInitialMarketPrices(): GalacticMarketPrices {
  return {
    food: GALACTIC_TRADE_CONFIG.initialPrices.food,
    materials: GALACTIC_TRADE_CONFIG.initialPrices.materials,
    energy: GALACTIC_TRADE_CONFIG.initialPrices.energy,
  };
}

/**
 * Deterministically updates galactic market prices using a numeric seed.
 * Prices fluctuate within bounded [min, max] limits without Math.random().
 */
export function updateMarketPrices(
  prices: GalacticMarketPrices,
  seed: number,
): GalacticMarketPrices {
  const current = sanitizePrices(prices);
  const min = GALACTIC_TRADE_CONFIG.minPrices;
  const max = GALACTIC_TRADE_CONFIG.maxPrices;

  const foodDelta = deterministicStep(seed, 101);
  const materialsDelta = deterministicStep(seed, 202);
  const energyDelta = deterministicStep(seed, 303);

  return {
    food: Math.round(clamp(current.food + foodDelta, min.food, max.food)),
    materials: Math.round(
      clamp(current.materials + materialsDelta, min.materials, max.materials),
    ),
    energy: Math.round(clamp(current.energy + energyDelta, min.energy, max.energy)),
  };
}

/**
 * Calculates a deterministic buy or sell quote for a given resource, quantity,
 * market prices, and tariff rate.
 */
export function calculateTradeQuote(
  resource: TradeResourceType,
  quantity: number,
  side: 'buy' | 'sell',
  prices: GalacticMarketPrices,
  tariffRate: number = GALACTIC_TRADE_CONFIG.defaultSpotTariffRate,
): TradeQuote {
  const safePrices = sanitizePrices(prices);
  const safeResource: TradeResourceType = isValidTradeResource(resource)
    ? resource
    : 'food';
  const safeQuantity = Math.max(0, Math.floor(toSafeFinite(quantity, 0)));
  const safeTariff = clamp(
    toSafeFinite(tariffRate, GALACTIC_TRADE_CONFIG.defaultSpotTariffRate),
    0,
    GALACTIC_TRADE_CONFIG.maxTariffRate,
  );

  const unitPrice = safePrices[safeResource];
  if (safeQuantity === 0) {
    return {
      unitPrice,
      grossGold: 0,
      tariffGold: 0,
      netGold: 0,
    };
  }

  const grossGold = Math.round(safeQuantity * unitPrice);
  const tariffGold = Math.round(grossGold * safeTariff);
  const netGold =
    side === 'buy'
      ? grossGold + tariffGold
      : Math.max(0, grossGold - tariffGold);

  return {
    unitPrice,
    grossGold,
    tariffGold,
    netGold,
  };
}

/**
 * Executes a spot market trade (buy or sell) against the player's resource bag.
 */
export function executeMarketTrade(
  resources: TradeResourcesBag,
  resource: TradeResourceType,
  quantity: number,
  side: 'buy' | 'sell',
  prices: GalacticMarketPrices,
  tariffRate: number = GALACTIC_TRADE_CONFIG.defaultSpotTariffRate,
): MarketTradeResult {
  const safeResources = sanitizeResourcesBag(resources);
  const safePrices = sanitizePrices(prices);

  if (!isValidTradeResource(resource)) {
    return {
      success: false,
      updatedResources: safeResources,
      quote: { unitPrice: 0, grossGold: 0, tariffGold: 0, netGold: 0 },
      reasonFa: 'نوع منبع تجاری معتبر نیست.',
    };
  }

  const safeQuantity = Math.floor(toSafeFinite(quantity, 0));
  if (safeQuantity <= 0) {
    return {
      success: false,
      updatedResources: safeResources,
      quote: calculateTradeQuote(resource, 0, side, safePrices, tariffRate),
      reasonFa: 'مقدار معامله باید بیشتر از صفر باشد.',
    };
  }

  const quote = calculateTradeQuote(resource, safeQuantity, side, safePrices, tariffRate);
  const labelFa = RESOURCE_LABELS_FA[resource];

  if (side === 'buy') {
    if (safeResources.gold < quote.netGold) {
      return {
        success: false,
        updatedResources: safeResources,
        quote,
        reasonFa: `طلای کافی برای خرید ${safeQuantity} واحد ${labelFa} وجود ندارد (نیاز: ${quote.netGold} طلا).`,
      };
    }

    return {
      success: true,
      updatedResources: {
        ...safeResources,
        [resource]: safeResources[resource] + safeQuantity,
        gold: safeResources.gold - quote.netGold,
      },
      quote,
      reasonFa: `${safeQuantity} واحد ${labelFa} به ارزش ${quote.netGold} طلا خریداری شد.`,
    };
  }

  // side === 'sell'
  if (safeResources[resource] < safeQuantity) {
    return {
      success: false,
      updatedResources: safeResources,
      quote,
      reasonFa: `موجودی ${labelFa} برای فروش ${safeQuantity} واحد کافی نیست.`,
    };
  }

  return {
    success: true,
    updatedResources: {
      ...safeResources,
      [resource]: safeResources[resource] - safeQuantity,
      gold: safeResources.gold + quote.netGold,
    },
    quote,
    reasonFa: `${safeQuantity} واحد ${labelFa} فروخته شد و ${quote.netGold} طلا دریافت گردید.`,
  };
}

/**
 * Computes the effective tariff rate for a faction trade route.
 * Discounts apply for `trade_pact`, `'allied'` / `'friendly'` stance, or `'traders'` archetype.
 */
export function computeFactionTariffRate(faction: AlienFaction): number {
  let rate = GALACTIC_TRADE_CONFIG.baseRouteTariffRate;

  if (Array.isArray(faction?.treaties) && faction.treaties.includes('trade_pact')) {
    rate -= 0.06;
  }
  if (faction?.stance === 'allied') {
    rate -= 0.04;
  } else if (faction?.stance === 'friendly') {
    rate -= 0.02;
  }
  if (faction?.archetype === 'traders') {
    rate -= 0.03;
  }

  const clamped = clamp(
    rate,
    GALACTIC_TRADE_CONFIG.minTariffRate,
    GALACTIC_TRADE_CONFIG.maxTariffRate,
  );
  return Math.round(clamped * 100) / 100;
}

/**
 * Creates a new trade caravan route to an alien faction.
 * Rejects if the faction is at war or hostile, or if volume is invalid.
 */
export function createTradeRoute(
  id: string,
  faction: AlienFaction,
  exportResource: TradeResourceType,
  volumePerTick: number,
): CreateTradeRouteResult {
  if (!faction || typeof faction !== 'object') {
    return {
      success: false,
      route: null,
      reasonFa: 'جناح مقصد برای ایجاد مسیر تجاری معتبر نیست.',
    };
  }

  if (faction.atWar || faction.stance === 'war') {
    return {
      success: false,
      route: null,
      reasonFa: `ایجاد مسیر تجاری با ${faction.nameFa || 'این جناح'} در زمان جنگ امکان‌پذیر نیست.`,
    };
  }

  if (faction.stance === 'hostile' || toSafeFinite(faction.relation, 0) <= -40) {
    return {
      success: false,
      route: null,
      reasonFa: `${faction.nameFa || 'این جناح'} خصمانه است و اجازه تردد کاروان تجاری را نمی‌دهد.`,
    };
  }

  if (!isValidTradeResource(exportResource)) {
    return {
      success: false,
      route: null,
      reasonFa: 'منبع صادراتی انتخاب‌شده معتبر نیست.',
    };
  }

  const safeVolume = Math.min(
    GALACTIC_TRADE_CONFIG.maxRouteVolumePerTick,
    Math.floor(toSafeFinite(volumePerTick, 0)),
  );
  if (safeVolume <= 0) {
    return {
      success: false,
      route: null,
      reasonFa: 'حجم صادرات کاروان باید بیشتر از صفر باشد.',
    };
  }

  const safeId =
    typeof id === 'string' && id.trim().length > 0 ? id.trim() : `route_${faction.id}`;
  const tariffRate = computeFactionTariffRate(faction);

  const route: TradeRouteState = {
    id: safeId,
    factionId: faction.id,
    factionNameFa: faction.nameFa || 'جناح ناشناس',
    exportResource,
    volumePerTick: safeVolume,
    tariffRate,
    active: true,
  };

  return {
    success: true,
    route,
    reasonFa: `مسیر کاروان تجاری با ${route.factionNameFa} با تعرفه ${Math.round(tariffRate * 100)}٪ فعال شد.`,
  };
}

/**
 * Advances all trade routes by one yearly tick:
 * - Auto-suspends any route whose target faction is currently `atWar` (or `stance === 'war'`).
 * - Sums net gold earned and exported resource volumes across active routes.
 */
export function advanceTradeRoutesTick(
  routes: readonly TradeRouteState[],
  factions: readonly AlienFaction[],
  prices: GalacticMarketPrices,
): TradeRoutesTickResult {
  const safeRoutes = Array.isArray(routes) ? routes : [];
  const safeFactions = Array.isArray(factions) ? factions : [];
  const safePrices = sanitizePrices(prices);

  const factionMap = new Map<string, AlienFaction>();
  for (const faction of safeFactions) {
    if (faction && typeof faction.id === 'string') {
      factionMap.set(faction.id, faction);
    }
  }

  let goldEarned = 0;
  let activeRouteCount = 0;
  const exportedTotals: Record<TradeResourceType, number> = {
    food: 0,
    materials: 0,
    energy: 0,
  };

  const updatedRoutes: TradeRouteState[] = safeRoutes.map((rawRoute) => {
    const safeResource: TradeResourceType = isValidTradeResource(rawRoute?.exportResource)
      ? rawRoute.exportResource
      : 'food';
    const safeVolume = Math.max(
      1,
      Math.min(
        GALACTIC_TRADE_CONFIG.maxRouteVolumePerTick,
        Math.floor(toSafeNonNegative(rawRoute?.volumePerTick, 10)),
      ),
    );
    const safeTariff = clamp(
      toSafeFinite(rawRoute?.tariffRate, GALACTIC_TRADE_CONFIG.baseRouteTariffRate),
      GALACTIC_TRADE_CONFIG.minTariffRate,
      GALACTIC_TRADE_CONFIG.maxTariffRate,
    );

    const faction = factionMap.get(rawRoute?.factionId);
    const isAtWar = Boolean(faction?.atWar || faction?.stance === 'war');
    const nextActive = isAtWar ? false : Boolean(rawRoute?.active);

    const sanitizedRoute: TradeRouteState = {
      id:
        typeof rawRoute?.id === 'string' && rawRoute.id.trim().length > 0
          ? rawRoute.id.trim()
          : 'route_unknown',
      factionId:
        typeof rawRoute?.factionId === 'string' ? rawRoute.factionId : 'faction_unknown',
      factionNameFa:
        faction?.nameFa ||
        (typeof rawRoute?.factionNameFa === 'string' && rawRoute.factionNameFa.trim().length > 0
          ? rawRoute.factionNameFa.trim()
          : 'جناح ناشناس'),
      exportResource: safeResource,
      volumePerTick: safeVolume,
      tariffRate: safeTariff,
      active: nextActive,
    };

    if (sanitizedRoute.active) {
      const quote = calculateTradeQuote(
        sanitizedRoute.exportResource,
        sanitizedRoute.volumePerTick,
        'sell',
        safePrices,
        sanitizedRoute.tariffRate,
      );
      goldEarned += quote.netGold;
      exportedTotals[sanitizedRoute.exportResource] += sanitizedRoute.volumePerTick;
      activeRouteCount += 1;
    }

    return sanitizedRoute;
  });

  return {
    updatedRoutes,
    goldEarned,
    exportedTotals,
    activeRouteCount,
  };
}
