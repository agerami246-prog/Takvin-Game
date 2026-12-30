export type AuctionItemCategory =
  | 'rare_resource'
  | 'ship_blueprint'
  | 'ancient_relic';

export type AuctionItemRarity = 'rare' | 'epic' | 'legendary';

export interface AuctionListing {
  id: string;
  titleFa: string;
  titleEn: string;
  category: AuctionItemCategory;
  rarity: AuctionItemRarity;
  sellerTag: string;
  currentBid: number;
  buyoutPrice: number;
  highestBidderTag: string | null;
  isPlayerListing: boolean;
  turnsRemaining: number;
  resolved: boolean;
  rewardEnergy: number;
  rewardMaterials: number;
  bonusPower: number;
}

export interface BlackMarketTradeLog {
  id: string;
  titleFa: string;
  titleEn: string;
  goldDelta: number;
  year: number;
}

export interface BlackMarketAuctionState {
  reputationLevel: number;
  brokerFeePercent: number;
  listings: AuctionListing[];
  wonItemsCount: number;
  soldItemsCount: number;
  totalVolumeGold: number;
  recentLogs: BlackMarketTradeLog[];
}

export interface BlackMarketSummaryReport {
  rankFa: string;
  rankEn: string;
  activeListingsCount: number;
  playerActiveBids: number;
  playerActiveListings: number;
  brokerFeePercent: number;
  totalDeals: number;
}

export interface PlaceAuctionBidResult {
  success: boolean;
  updatedState: BlackMarketAuctionState;
  updatedGold: number;
  reasonFa: string;
  reasonEn: string;
}

export interface BuyoutAuctionListingResult {
  success: boolean;
  updatedState: BlackMarketAuctionState;
  updatedGold: number;
  acquiredListing: AuctionListing | null;
  reasonFa: string;
  reasonEn: string;
}

export interface PlayerAuctionItemInput {
  titleFa: string;
  titleEn: string;
  category: AuctionItemCategory;
  rarity: AuctionItemRarity;
  startingBid: number;
  buyoutPrice: number;
}

export interface ListPlayerAuctionItemResult {
  success: boolean;
  updatedState: BlackMarketAuctionState;
  createdListing: AuctionListing | null;
  reasonFa: string;
  reasonEn: string;
}

export interface RefreshBlackMarketResult {
  success: boolean;
  updatedState: BlackMarketAuctionState;
  updatedGold: number;
  reasonFa: string;
  reasonEn: string;
}

export interface AdvanceBlackMarketTickResult {
  updatedState: BlackMarketAuctionState;
  payoutGold: number;
  wonRewards: {
    energy: number;
    materials: number;
    bonusPower: number;
  };
  summary: BlackMarketSummaryReport;
}

export const BLACK_MARKET_CONFIG = {
  minBidIncrement: 10,
  refreshMarketCost: 25,
  maxPlayerActiveListings: 4,
  maxRecentLogs: 10,
  minPlayerStartingBid: 20,
  defaultRivalListingsCount: 4,
  minReputationLevel: 1,
  maxReputationLevel: 10,
  minBrokerFeePercent: 5,
  maxBrokerFeePercent: 12,
} as const;

interface SeedTemplateItem {
  key: string;
  titleFa: string;
  titleEn: string;
  category: AuctionItemCategory;
  rarity: AuctionItemRarity;
  baseBid: number;
  buyoutMultiplier: number;
  rewardEnergy: number;
  rewardMaterials: number;
  bonusPower: number;
}

const RIVAL_CATALOG_TEMPLATES: readonly SeedTemplateItem[] = [
  {
    key: 'plasma_core',
    titleFa: 'هسته پلاسمای کمیاب',
    titleEn: 'Rare Plasma Core',
    category: 'rare_resource',
    rarity: 'rare',
    baseBid: 80,
    buyoutMultiplier: 1.9,
    rewardEnergy: 120,
    rewardMaterials: 45,
    bonusPower: 8,
  },
  {
    key: 'phantom_cruiser',
    titleFa: 'نقشه ناو شبح',
    titleEn: 'Phantom Cruiser Blueprint',
    category: 'ship_blueprint',
    rarity: 'epic',
    baseBid: 160,
    buyoutMultiplier: 2.0,
    rewardEnergy: 40,
    rewardMaterials: 95,
    bonusPower: 28,
  },
  {
    key: 'lost_seal',
    titleFa: 'مهر تمدن گمشده',
    titleEn: 'Lost Civilization Seal',
    category: 'ancient_relic',
    rarity: 'legendary',
    baseBid: 240,
    buyoutMultiplier: 2.1,
    rewardEnergy: 150,
    rewardMaterials: 110,
    bonusPower: 42,
  },
  {
    key: 'astral_alloy',
    titleFa: 'بسته آلیاژ ستاره‌ای',
    titleEn: 'Astral Alloy Pack',
    category: 'rare_resource',
    rarity: 'epic',
    baseBid: 110,
    buyoutMultiplier: 1.85,
    rewardEnergy: 55,
    rewardMaterials: 140,
    bonusPower: 14,
  },
  {
    key: 'void_frigate',
    titleFa: 'طرح رزم‌ناو خلأ',
    titleEn: 'Void Frigate Schematic',
    category: 'ship_blueprint',
    rarity: 'rare',
    baseBid: 125,
    buyoutMultiplier: 1.9,
    rewardEnergy: 30,
    rewardMaterials: 80,
    bonusPower: 22,
  },
  {
    key: 'chronos_astrolabe',
    titleFa: 'اسطرلاب زمانی کهن',
    titleEn: 'Ancient Chronos Astrolabe',
    category: 'ancient_relic',
    rarity: 'epic',
    baseBid: 190,
    buyoutMultiplier: 2.05,
    rewardEnergy: 135,
    rewardMaterials: 65,
    bonusPower: 34,
  },
  {
    key: 'quantum_crystal',
    titleFa: 'کریستال کوانتومی خالص',
    titleEn: 'Pure Quantum Crystal',
    category: 'rare_resource',
    rarity: 'legendary',
    baseBid: 210,
    buyoutMultiplier: 2.0,
    rewardEnergy: 220,
    rewardMaterials: 85,
    bonusPower: 24,
  },
  {
    key: 'sovereign_dreadnought',
    titleFa: 'نقشه دریدنوت امپراتور',
    titleEn: 'Imperial Dreadnought Blueprint',
    category: 'ship_blueprint',
    rarity: 'legendary',
    baseBid: 290,
    buyoutMultiplier: 2.15,
    rewardEnergy: 60,
    rewardMaterials: 160,
    bonusPower: 55,
  },
];

function sanitizeSeed(seed: number): number {
  if (typeof seed !== 'number' || !Number.isFinite(seed)) {
    return 32;
  }
  const intSeed = Math.floor(Math.abs(seed));
  return intSeed === 0 ? 32 : intSeed;
}

function createPrng(seed: number): () => number {
  let state = (sanitizeSeed(seed) ^ 0x9e3779b9) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sanitizeFiniteNumber(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return value;
}

function sanitizeNonNegativeInt(value: unknown, fallback = 0): number {
  const num = sanitizeFiniteNumber(value, fallback);
  if (num < 0) return fallback;
  return Math.floor(num);
}

function sanitizeYear(year: unknown): number {
  return sanitizeNonNegativeInt(year, 1);
}

function sanitizePlayerTag(playerTag: unknown): string {
  if (typeof playerTag !== 'string') {
    return '#ARC-0000';
  }
  const trimmed = playerTag.trim();
  if (trimmed.length === 0) {
    return '#ARC-0000';
  }
  return trimmed.slice(0, 24);
}

function clampReputation(level: number): number {
  const safe = sanitizeNonNegativeInt(level, 1);
  return Math.max(
    BLACK_MARKET_CONFIG.minReputationLevel,
    Math.min(BLACK_MARKET_CONFIG.maxReputationLevel, safe),
  );
}

export function computeBrokerFeePercent(reputationLevel: number): number {
  const rep = clampReputation(reputationLevel);
  return Math.max(
    BLACK_MARKET_CONFIG.minBrokerFeePercent,
    Math.min(BLACK_MARKET_CONFIG.maxBrokerFeePercent, 13 - rep),
  );
}

function computeReputationLevel(
  wonItemsCount: number,
  soldItemsCount: number,
  totalVolumeGold: number,
): number {
  const totalDeals =
    sanitizeNonNegativeInt(wonItemsCount, 0) +
    sanitizeNonNegativeInt(soldItemsCount, 0);
  const safeVol = sanitizeNonNegativeInt(totalVolumeGold, 0);
  return clampReputation(1 + totalDeals + Math.floor(safeVol / 1500));
}

function appendTradeLog(
  logs: BlackMarketTradeLog[],
  entry: BlackMarketTradeLog,
): BlackMarketTradeLog[] {
  const safeLogs = Array.isArray(logs) ? logs : [];
  return [entry, ...safeLogs].slice(0, BLACK_MARKET_CONFIG.maxRecentLogs);
}

function sanitizeListing(raw: AuctionListing): AuctionListing {
  const currentBid = Math.max(1, sanitizeNonNegativeInt(raw.currentBid, 20));
  const buyoutPrice = Math.max(
    currentBid,
    sanitizeNonNegativeInt(raw.buyoutPrice, currentBid * 2),
  );
  const turnsRemaining = Math.max(
    0,
    Math.min(5, sanitizeNonNegativeInt(raw.turnsRemaining, 0)),
  );
  return {
    ...raw,
    currentBid,
    buyoutPrice,
    turnsRemaining,
    rewardEnergy: sanitizeNonNegativeInt(raw.rewardEnergy, 0),
    rewardMaterials: sanitizeNonNegativeInt(raw.rewardMaterials, 0),
    bonusPower: sanitizeNonNegativeInt(raw.bonusPower, 0),
    sellerTag: sanitizePlayerTag(raw.sellerTag),
    highestBidderTag:
      typeof raw.highestBidderTag === 'string' &&
      raw.highestBidderTag.trim().length > 0
        ? raw.highestBidderTag.trim()
        : null,
  };
}

function sanitizeState(
  state: BlackMarketAuctionState,
): BlackMarketAuctionState {
  const wonItemsCount = sanitizeNonNegativeInt(state?.wonItemsCount, 0);
  const soldItemsCount = sanitizeNonNegativeInt(state?.soldItemsCount, 0);
  const totalVolumeGold = sanitizeNonNegativeInt(state?.totalVolumeGold, 0);
  const reputationLevel = clampReputation(
    sanitizeNonNegativeInt(state?.reputationLevel, 1),
  );
  const brokerFeePercent = computeBrokerFeePercent(reputationLevel);
  const listings = Array.isArray(state?.listings)
    ? state.listings.map(sanitizeListing)
    : [];
  const recentLogs = Array.isArray(state?.recentLogs)
    ? state.recentLogs.slice(0, BLACK_MARKET_CONFIG.maxRecentLogs)
    : [];

  return {
    reputationLevel,
    brokerFeePercent,
    listings,
    wonItemsCount,
    soldItemsCount,
    totalVolumeGold,
    recentLogs,
  };
}

function generateRivalListings(
  count: number,
  seed: number,
  salt = 0,
): AuctionListing[] {
  const safeCount = Math.max(0, Math.floor(count));
  const safeSeed = sanitizeSeed(seed);
  const rng = createPrng(safeSeed + salt * 7919);

  // Ensure initial 3 categories are always represented when count >= 3
  const guaranteedByCategory: AuctionItemCategory[] = [
    'rare_resource',
    'ship_blueprint',
    'ancient_relic',
  ];

  const offset = Math.floor(rng() * RIVAL_CATALOG_TEMPLATES.length);
  const usedKeys = new Set<string>();
  const results: AuctionListing[] = [];

  for (let i = 0; i < safeCount; i += 1) {
    let template: SeedTemplateItem | undefined;

    if (i < guaranteedByCategory.length) {
      const targetCategory = guaranteedByCategory[i];
      const candidates = RIVAL_CATALOG_TEMPLATES.filter(
        (t) => t.category === targetCategory && !usedKeys.has(t.key),
      );
      if (candidates.length > 0) {
        const pickIdx = Math.floor(rng() * candidates.length);
        template = candidates[pickIdx];
      }
    }

    if (!template) {
      const remaining = RIVAL_CATALOG_TEMPLATES.filter(
        (t) => !usedKeys.has(t.key),
      );
      const pool = remaining.length > 0 ? remaining : RIVAL_CATALOG_TEMPLATES;
      const pickIdx = (Math.floor(rng() * pool.length) + offset) % pool.length;
      template = pool[pickIdx];
    }

    usedKeys.add(template.key);

    const priceJitter = 0.9 + rng() * 0.25;
    const currentBid = Math.max(
      20,
      Math.round((template.baseBid * priceJitter) / 5) * 5,
    );
    const buyoutPrice = Math.max(
      currentBid + 40,
      Math.round((currentBid * template.buyoutMultiplier) / 5) * 5,
    );
    const sellerCode = 1000 + Math.floor(rng() * 8999);
    const turnsRemaining = 2 + Math.floor(rng() * 4); // 2 to 5 turns

    results.push({
      id: `lot_${safeSeed}_${salt}_${i}_${template.key}`,
      titleFa: template.titleFa,
      titleEn: template.titleEn,
      category: template.category,
      rarity: template.rarity,
      sellerTag: `#ARC-${sellerCode}`,
      currentBid,
      buyoutPrice,
      highestBidderTag: null,
      isPlayerListing: false,
      turnsRemaining,
      resolved: false,
      rewardEnergy: template.rewardEnergy,
      rewardMaterials: template.rewardMaterials,
      bonusPower: template.bonusPower,
    });
  }

  return results;
}

export function createInitialBlackMarketState(
  seed = 32,
): BlackMarketAuctionState {
  const safeSeed = sanitizeSeed(seed);
  const reputationLevel = 1;
  return {
    reputationLevel,
    brokerFeePercent: computeBrokerFeePercent(reputationLevel),
    listings: generateRivalListings(
      BLACK_MARKET_CONFIG.defaultRivalListingsCount,
      safeSeed,
      1,
    ),
    wonItemsCount: 0,
    soldItemsCount: 0,
    totalVolumeGold: 0,
    recentLogs: [],
  };
}

export function placeAuctionBid(
  state: BlackMarketAuctionState,
  listingId: string,
  bidAmount: number,
  playerTag: string,
  resources: { gold: number },
  currentYear: number,
): PlaceAuctionBidResult {
  const safeState = sanitizeState(state);
  const safeGold = sanitizeNonNegativeInt(resources?.gold, 0);
  const safeYear = sanitizeYear(currentYear);
  const sanitizedTag = sanitizePlayerTag(playerTag);

  if (typeof listingId !== 'string' || listingId.trim().length === 0) {
    return {
      success: false,
      updatedState: safeState,
      updatedGold: safeGold,
      reasonFa: 'شناسه حراجی نامعتبر است.',
      reasonEn: 'Invalid auction listing ID.',
    };
  }

  if (typeof bidAmount !== 'number' || !Number.isFinite(bidAmount)) {
    return {
      success: false,
      updatedState: safeState,
      updatedGold: safeGold,
      reasonFa: 'مبلغ پیشنهاد نامعتبر است.',
      reasonEn: 'Invalid bid amount.',
    };
  }

  const normalizedBid = Math.floor(bidAmount);
  const target = safeState.listings.find((l) => l.id === listingId);

  if (!target) {
    return {
      success: false,
      updatedState: safeState,
      updatedGold: safeGold,
      reasonFa: 'آیتم مورد نظر در بازار سیاه یافت نشد.',
      reasonEn: 'Auction listing not found in the black market.',
    };
  }

  if (target.resolved || target.turnsRemaining <= 0) {
    return {
      success: false,
      updatedState: safeState,
      updatedGold: safeGold,
      reasonFa: 'این حراجی پیش‌تر بسته شده است.',
      reasonEn: 'This auction listing is already closed.',
    };
  }

  if (target.isPlayerListing) {
    return {
      success: false,
      updatedState: safeState,
      updatedGold: safeGold,
      reasonFa: 'امکان ثبت پیشنهاد روی حراجی خودتان وجود ندارد.',
      reasonEn: 'You cannot bid on your own listing.',
    };
  }

  const minRequiredBid =
    target.currentBid + BLACK_MARKET_CONFIG.minBidIncrement;
  if (normalizedBid < minRequiredBid) {
    return {
      success: false,
      updatedState: safeState,
      updatedGold: safeGold,
      reasonFa: `حداقل پیشنهاد باید ${minRequiredBid} طلا باشد.`,
      reasonEn: `Minimum valid bid is ${minRequiredBid} gold.`,
    };
  }

  if (safeGold < normalizedBid) {
    return {
      success: false,
      updatedState: safeState,
      updatedGold: safeGold,
      reasonFa: 'طلای خزانه برای ثبت این پیشنهاد کافی نیست.',
      reasonEn: 'Insufficient gold to place this bid.',
    };
  }

  const updatedListings = safeState.listings.map((l) =>
    l.id === target.id
      ? {
          ...l,
          currentBid: normalizedBid,
          highestBidderTag: sanitizedTag,
        }
      : l,
  );

  const logEntry: BlackMarketTradeLog = {
    id: `bid_${target.id}_${safeYear}_${normalizedBid}`,
    titleFa: `ثبت پیشنهاد ${normalizedBid} طلا برای «${target.titleFa}»`,
    titleEn: `Placed ${normalizedBid} gold bid on "${target.titleEn}"`,
    goldDelta: -normalizedBid,
    year: safeYear,
  };

  const updatedState: BlackMarketAuctionState = {
    ...safeState,
    listings: updatedListings,
    recentLogs: appendTradeLog(safeState.recentLogs, logEntry),
  };

  return {
    success: true,
    updatedState,
    updatedGold: safeGold - normalizedBid,
    reasonFa: `پیشنهاد شما با مبلغ ${normalizedBid} طلا ثبت شد.`,
    reasonEn: `Your bid of ${normalizedBid} gold has been placed.`,
  };
}

export function buyoutAuctionListing(
  state: BlackMarketAuctionState,
  listingId: string,
  playerTag: string,
  resources: { gold: number },
  currentYear: number,
): BuyoutAuctionListingResult {
  const safeState = sanitizeState(state);
  const safeGold = sanitizeNonNegativeInt(resources?.gold, 0);
  const safeYear = sanitizeYear(currentYear);
  const sanitizedTag = sanitizePlayerTag(playerTag);

  if (typeof listingId !== 'string' || listingId.trim().length === 0) {
    return {
      success: false,
      updatedState: safeState,
      updatedGold: safeGold,
      acquiredListing: null,
      reasonFa: 'شناسه حراجی نامعتبر است.',
      reasonEn: 'Invalid auction listing ID.',
    };
  }

  const target = safeState.listings.find((l) => l.id === listingId);
  if (!target) {
    return {
      success: false,
      updatedState: safeState,
      updatedGold: safeGold,
      acquiredListing: null,
      reasonFa: 'آیتم مورد نظر یافت نشد.',
      reasonEn: 'Auction listing not found.',
    };
  }

  if (target.resolved) {
    return {
      success: false,
      updatedState: safeState,
      updatedGold: safeGold,
      acquiredListing: null,
      reasonFa: 'این محموله پیش‌تر به فروش رفته است.',
      reasonEn: 'This listing has already been resolved.',
    };
  }

  if (target.isPlayerListing) {
    return {
      success: false,
      updatedState: safeState,
      updatedGold: safeGold,
      acquiredListing: null,
      reasonFa: 'امکان خرید فوری حراجی خودتان وجود ندارد.',
      reasonEn: 'You cannot buyout your own listing.',
    };
  }

  if (safeGold < target.buyoutPrice) {
    return {
      success: false,
      updatedState: safeState,
      updatedGold: safeGold,
      acquiredListing: null,
      reasonFa: 'طلای کافی برای خرید فوری وجود ندارد.',
      reasonEn: 'Insufficient gold for instant buyout.',
    };
  }

  const acquiredListing: AuctionListing = {
    ...target,
    currentBid: target.buyoutPrice,
    highestBidderTag: sanitizedTag,
    resolved: true,
    turnsRemaining: 0,
  };

  const updatedListings = safeState.listings.map((l) =>
    l.id === target.id ? acquiredListing : l,
  );

  const nextWonCount = safeState.wonItemsCount + 1;
  const nextVolume = safeState.totalVolumeGold + target.buyoutPrice;
  const nextRep = computeReputationLevel(
    nextWonCount,
    safeState.soldItemsCount,
    nextVolume,
  );
  const nextFee = computeBrokerFeePercent(nextRep);

  const logEntry: BlackMarketTradeLog = {
    id: `buyout_${target.id}_${safeYear}`,
    titleFa: `خرید فوری «${target.titleFa}»`,
    titleEn: `Instant buyout of "${target.titleEn}"`,
    goldDelta: -target.buyoutPrice,
    year: safeYear,
  };

  const updatedState: BlackMarketAuctionState = {
    ...safeState,
    reputationLevel: nextRep,
    brokerFeePercent: nextFee,
    listings: updatedListings,
    wonItemsCount: nextWonCount,
    totalVolumeGold: nextVolume,
    recentLogs: appendTradeLog(safeState.recentLogs, logEntry),
  };

  return {
    success: true,
    updatedState,
    updatedGold: safeGold - target.buyoutPrice,
    acquiredListing,
    reasonFa: `«${target.titleFa}» با موفقیت خریداری شد.`,
    reasonEn: `Successfully acquired "${target.titleEn}" via buyout.`,
  };
}

function getCategoryRewards(
  category: AuctionItemCategory,
  rarity: AuctionItemRarity,
  seed: number,
): { rewardEnergy: number; rewardMaterials: number; bonusPower: number } {
  const rng = createPrng(sanitizeSeed(seed));
  const rarityMult = rarity === 'legendary' ? 2.0 : rarity === 'epic' ? 1.45 : 1.0;
  const jitter = 0.95 + rng() * 0.15;

  if (category === 'rare_resource') {
    return {
      rewardEnergy: Math.round(90 * rarityMult * jitter),
      rewardMaterials: Math.round(110 * rarityMult * jitter),
      bonusPower: Math.round(10 * rarityMult),
    };
  }
  if (category === 'ship_blueprint') {
    return {
      rewardEnergy: Math.round(40 * rarityMult * jitter),
      rewardMaterials: Math.round(85 * rarityMult * jitter),
      bonusPower: Math.round(25 * rarityMult),
    };
  }
  return {
    rewardEnergy: Math.round(125 * rarityMult * jitter),
    rewardMaterials: Math.round(70 * rarityMult * jitter),
    bonusPower: Math.round(32 * rarityMult),
  };
}

export function listPlayerAuctionItem(
  state: BlackMarketAuctionState,
  item: PlayerAuctionItemInput,
  playerTag: string,
  currentYear: number,
  seed: number,
): ListPlayerAuctionItemResult {
  const safeState = sanitizeState(state);
  const safeYear = sanitizeYear(currentYear);
  const safeSeed = sanitizeSeed(seed);
  const sanitizedTag = sanitizePlayerTag(playerTag);

  const titleFa = typeof item?.titleFa === 'string' ? item.titleFa.trim() : '';
  const titleEn = typeof item?.titleEn === 'string' ? item.titleEn.trim() : '';

  if (titleFa.length === 0 || titleEn.length === 0) {
    return {
      success: false,
      updatedState: safeState,
      createdListing: null,
      reasonFa: 'عنوان فارسی و انگلیسی کالا نمی‌تواند خالی باشد.',
      reasonEn: 'Both Persian and English item titles are required.',
    };
  }

  if (
    typeof item.startingBid !== 'number' ||
    !Number.isFinite(item.startingBid) ||
    typeof item.buyoutPrice !== 'number' ||
    !Number.isFinite(item.buyoutPrice)
  ) {
    return {
      success: false,
      updatedState: safeState,
      createdListing: null,
      reasonFa: 'مبالغ پایه و خرید فوری باید عدد معتبر باشند.',
      reasonEn: 'Starting bid and buyout price must be finite numbers.',
    };
  }

  const startingBid = Math.floor(item.startingBid);
  const buyoutPrice = Math.floor(item.buyoutPrice);

  if (startingBid < BLACK_MARKET_CONFIG.minPlayerStartingBid) {
    return {
      success: false,
      updatedState: safeState,
      createdListing: null,
      reasonFa: `قیمت پایه حراجی باید حداقل ${BLACK_MARKET_CONFIG.minPlayerStartingBid} طلا باشد.`,
      reasonEn: `Starting bid must be at least ${BLACK_MARKET_CONFIG.minPlayerStartingBid} gold.`,
    };
  }

  if (buyoutPrice < startingBid) {
    return {
      success: false,
      updatedState: safeState,
      createdListing: null,
      reasonFa: 'قیمت خرید فوری نباید کمتر از قیمت پایه باشد.',
      reasonEn: 'Buyout price cannot be lower than the starting bid.',
    };
  }

  const activePlayerListings = safeState.listings.filter(
    (l) => l.isPlayerListing && !l.resolved,
  ).length;

  if (activePlayerListings >= BLACK_MARKET_CONFIG.maxPlayerActiveListings) {
    return {
      success: false,
      updatedState: safeState,
      createdListing: null,
      reasonFa: `حداکثر ${BLACK_MARKET_CONFIG.maxPlayerActiveListings} حراجی فعال همزمان مجاز است.`,
      reasonEn: `Maximum of ${BLACK_MARKET_CONFIG.maxPlayerActiveListings} active player listings reached.`,
    };
  }

  const rewards = getCategoryRewards(item.category, item.rarity, safeSeed);
  const createdListing: AuctionListing = {
    id: `player_lot_${safeSeed}_${safeYear}_${activePlayerListings + 1}`,
    titleFa,
    titleEn,
    category: item.category,
    rarity: item.rarity,
    sellerTag: sanitizedTag,
    currentBid: startingBid,
    buyoutPrice,
    highestBidderTag: null,
    isPlayerListing: true,
    turnsRemaining: 3,
    resolved: false,
    rewardEnergy: rewards.rewardEnergy,
    rewardMaterials: rewards.rewardMaterials,
    bonusPower: rewards.bonusPower,
  };

  const logEntry: BlackMarketTradeLog = {
    id: `list_${createdListing.id}`,
    titleFa: `ثبت حراجی «${titleFa}» با پایه ${startingBid} طلا`,
    titleEn: `Listed "${titleEn}" starting at ${startingBid} gold`,
    goldDelta: 0,
    year: safeYear,
  };

  const updatedState: BlackMarketAuctionState = {
    ...safeState,
    listings: [...safeState.listings, createdListing],
    recentLogs: appendTradeLog(safeState.recentLogs, logEntry),
  };

  return {
    success: true,
    updatedState,
    createdListing,
    reasonFa: `محموله «${titleFa}» در بازار سیاه ثبت شد.`,
    reasonEn: `"${titleEn}" has been listed on the black market.`,
  };
}

export function refreshBlackMarketListings(
  state: BlackMarketAuctionState,
  resources: { gold: number },
  currentYear: number,
  seed: number,
): RefreshBlackMarketResult {
  const safeState = sanitizeState(state);
  const safeGold = sanitizeNonNegativeInt(resources?.gold, 0);
  const safeYear = sanitizeYear(currentYear);
  const safeSeed = sanitizeSeed(seed);

  if (safeGold < BLACK_MARKET_CONFIG.refreshMarketCost) {
    return {
      success: false,
      updatedState: safeState,
      updatedGold: safeGold,
      reasonFa: `برای نوسازی بازار به ${BLACK_MARKET_CONFIG.refreshMarketCost} طلا نیاز دارید.`,
      reasonEn: `${BLACK_MARKET_CONFIG.refreshMarketCost} gold is required to refresh the market.`,
    };
  }

  const preservedListings = safeState.listings.filter(
    (l) =>
      !l.resolved &&
      (l.isPlayerListing || (!l.isPlayerListing && l.highestBidderTag !== null)),
  );

  const freshRivalListings = generateRivalListings(
    BLACK_MARKET_CONFIG.defaultRivalListingsCount,
    safeSeed,
    safeYear + preservedListings.length + 11,
  );

  const logEntry: BlackMarketTradeLog = {
    id: `refresh_${safeSeed}_${safeYear}`,
    titleFa: 'نوسازی محموله‌های مخفی بازار سیاه',
    titleEn: 'Refreshed black market contraband lots',
    goldDelta: -BLACK_MARKET_CONFIG.refreshMarketCost,
    year: safeYear,
  };

  const updatedState: BlackMarketAuctionState = {
    ...safeState,
    listings: [...preservedListings, ...freshRivalListings],
    recentLogs: appendTradeLog(safeState.recentLogs, logEntry),
  };

  return {
    success: true,
    updatedState,
    updatedGold: safeGold - BLACK_MARKET_CONFIG.refreshMarketCost,
    reasonFa: 'فهرست بازار سیاه با محموله‌های جدید به‌روزرسانی شد.',
    reasonEn: 'Black market listings refreshed with fresh lots.',
  };
}

export function advanceBlackMarketTick(
  state: BlackMarketAuctionState,
  playerTag: string,
  currentYear: number,
  seed: number,
): AdvanceBlackMarketTickResult {
  const safeState = sanitizeState(state);
  const safeYear = sanitizeYear(currentYear);
  const safeSeed = sanitizeSeed(seed);
  const sanitizedTag = sanitizePlayerTag(playerTag);
  const rng = createPrng(safeSeed + safeYear * 131);

  let payoutGold = 0;
  let wonEnergy = 0;
  let wonMaterials = 0;
  let wonBonusPower = 0;

  let nextWonCount = safeState.wonItemsCount;
  let nextSoldCount = safeState.soldItemsCount;
  let nextVolume = safeState.totalVolumeGold;
  let nextRep = safeState.reputationLevel;
  let nextFee = safeState.brokerFeePercent;
  let nextLogs = [...safeState.recentLogs];

  const activeRemaining: AuctionListing[] = [];

  for (const listing of safeState.listings) {
    if (listing.resolved) {
      continue;
    }

    const decrementedTurns = Math.max(0, listing.turnsRemaining - 1);

    if (decrementedTurns > 0) {
      activeRemaining.push({
        ...listing,
        turnsRemaining: decrementedTurns,
      });
      continue;
    }

    // Resolve listing with turnsRemaining <= 0
    if (listing.isPlayerListing) {
      const repFactor = (nextRep - 1) / 9; // 0..1
      const spread = Math.max(0, listing.buyoutPrice - listing.currentBid);
      const luckRoll = 0.2 + rng() * 0.5 + repFactor * 0.3;
      const clampedRoll = Math.min(1, Math.max(0, luckRoll));
      const salePrice = Math.min(
        listing.buyoutPrice,
        Math.max(
          listing.currentBid,
          Math.round(listing.currentBid + spread * clampedRoll),
        ),
      );
      const brokerFee = Math.floor((salePrice * nextFee) / 100);
      const netPayout = Math.max(0, salePrice - brokerFee);

      payoutGold += netPayout;
      nextSoldCount += 1;
      nextVolume += salePrice;
      nextRep = computeReputationLevel(nextWonCount, nextSoldCount, nextVolume);
      nextFee = computeBrokerFeePercent(nextRep);

      nextLogs = appendTradeLog(nextLogs, {
        id: `sold_${listing.id}_${safeYear}`,
        titleFa: `فروش «${listing.titleFa}» با کسر ${brokerFee} طلا کارمزد`,
        titleEn: `Sold "${listing.titleEn}" (fee: ${brokerFee} gold)`,
        goldDelta: netPayout,
        year: safeYear,
      });
    } else if (listing.highestBidderTag === sanitizedTag) {
      nextWonCount += 1;
      wonEnergy += listing.rewardEnergy;
      wonMaterials += listing.rewardMaterials;
      wonBonusPower += listing.bonusPower;
      nextVolume += listing.currentBid;
      nextRep = computeReputationLevel(nextWonCount, nextSoldCount, nextVolume);
      nextFee = computeBrokerFeePercent(nextRep);

      nextLogs = appendTradeLog(nextLogs, {
        id: `won_${listing.id}_${safeYear}`,
        titleFa: `برنده حراجی «${listing.titleFa}»`,
        titleEn: `Won auction for "${listing.titleEn}"`,
        goldDelta: 0,
        year: safeYear,
      });
    }
    // Resolved rival listings without player winning are pruned
  }

  const activeRivalsCount = activeRemaining.filter(
    (l) => !l.isPlayerListing && !l.resolved,
  ).length;
  const neededRivals = Math.max(
    0,
    BLACK_MARKET_CONFIG.defaultRivalListingsCount - activeRivalsCount,
  );
  const replenishedRivals =
    neededRivals > 0
      ? generateRivalListings(
          neededRivals,
          safeSeed,
          safeYear + activeRemaining.length + 37,
        )
      : [];

  const updatedState: BlackMarketAuctionState = {
    reputationLevel: nextRep,
    brokerFeePercent: nextFee,
    listings: [...activeRemaining, ...replenishedRivals],
    wonItemsCount: nextWonCount,
    soldItemsCount: nextSoldCount,
    totalVolumeGold: nextVolume,
    recentLogs: nextLogs,
  };

  return {
    updatedState,
    payoutGold,
    wonRewards: {
      energy: wonEnergy,
      materials: wonMaterials,
      bonusPower: wonBonusPower,
    },
    summary: evaluateBlackMarketSummary(updatedState, sanitizedTag),
  };
}

export function evaluateBlackMarketSummary(
  state: BlackMarketAuctionState,
  playerTag: string,
): BlackMarketSummaryReport {
  const safeState = sanitizeState(state);
  const sanitizedTag = sanitizePlayerTag(playerTag);

  const activeListings = safeState.listings.filter((l) => !l.resolved);
  const activeListingsCount = activeListings.length;
  const playerActiveBids = activeListings.filter(
    (l) => !l.isPlayerListing && l.highestBidderTag === sanitizedTag,
  ).length;
  const playerActiveListings = activeListings.filter(
    (l) => l.isPlayerListing,
  ).length;
  const totalDeals = safeState.wonItemsCount + safeState.soldItemsCount;

  let rankFa = 'معامله‌گر تازه‌کار';
  let rankEn = 'Novice Trader';

  if (totalDeals >= 10 || safeState.reputationLevel >= 7) {
    rankFa = 'سلطان بازار سیاه';
    rankEn = 'Shadow Market Sovereign';
  } else if (totalDeals >= 3 || safeState.reputationLevel >= 3) {
    rankFa = 'دلال کهکشانی';
    rankEn = 'Galactic Broker';
  }

  return {
    rankFa,
    rankEn,
    activeListingsCount,
    playerActiveBids,
    playerActiveListings,
    brokerFeePercent: safeState.brokerFeePercent,
    totalDeals,
  };
}
