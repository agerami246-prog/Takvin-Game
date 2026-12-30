import { describe, expect, it } from 'vitest';
import {
  advanceBlackMarketTick,
  BLACK_MARKET_CONFIG,
  buyoutAuctionListing,
  createInitialBlackMarketState,
  evaluateBlackMarketSummary,
  listPlayerAuctionItem,
  placeAuctionBid,
  refreshBlackMarketListings,
  type BlackMarketAuctionState,
} from '../blackMarketAuctionEngine';

describe('blackMarketAuctionEngine', () => {
  it('1. creates initial state with 4 deterministic seeded rival listings across all categories', () => {
    const stateA = createInitialBlackMarketState(42);
    const stateB = createInitialBlackMarketState(42);

    expect(stateA).toEqual(stateB);
    expect(stateA.reputationLevel).toBe(1);
    expect(stateA.brokerFeePercent).toBe(12);
    expect(stateA.wonItemsCount).toBe(0);
    expect(stateA.soldItemsCount).toBe(0);
    expect(stateA.totalVolumeGold).toBe(0);
    expect(stateA.recentLogs).toEqual([]);
    expect(stateA.listings).toHaveLength(4);

    const categories = new Set(stateA.listings.map((l) => l.category));
    expect(categories.has('rare_resource')).toBe(true);
    expect(categories.has('ship_blueprint')).toBe(true);
    expect(categories.has('ancient_relic')).toBe(true);
    expect(stateA.listings.every((l) => !l.isPlayerListing && !l.resolved)).toBe(true);
  });

  it('2. places a valid auction bid, deducts gold, updates highestBidderTag, and caps logs at 10', () => {
    let state = createInitialBlackMarketState(32);
    const target = state.listings[0];
    let gold = 5000;

    // Place 12 sequential valid bids to verify log capping at 10
    for (let i = 1; i <= 12; i += 1) {
      const nextBid = target.currentBid + i * 10;
      const res = placeAuctionBid(
        state,
        target.id,
        nextBid,
        '#ARC-7777',
        { gold },
        10 + i,
      );
      expect(res.success).toBe(true);
      expect(res.updatedGold).toBe(gold - nextBid);
      state = res.updatedState;
      gold = res.updatedGold;
    }

    const updatedTarget = state.listings.find((l) => l.id === target.id);
    expect(updatedTarget?.highestBidderTag).toBe('#ARC-7777');
    expect(updatedTarget?.currentBid).toBe(target.currentBid + 120);
    expect(state.recentLogs).toHaveLength(BLACK_MARKET_CONFIG.maxRecentLogs);
    expect(state.recentLogs[0].year).toBe(22);
  });

  it('3. rejects invalid bids (too low, insufficient gold, and bidding on own listing)', () => {
    const initial = createInitialBlackMarketState(32);
    const target = initial.listings[0];

    const lowBid = placeAuctionBid(
      initial,
      target.id,
      target.currentBid + 5,
      '#ARC-1111',
      { gold: 1000 },
      5,
    );
    expect(lowBid.success).toBe(false);
    expect(lowBid.updatedGold).toBe(1000);

    const brokeBid = placeAuctionBid(
      initial,
      target.id,
      target.currentBid + 20,
      '#ARC-1111',
      { gold: 10 },
      5,
    );
    expect(brokeBid.success).toBe(false);
    expect(brokeBid.updatedGold).toBe(10);

    const listed = listPlayerAuctionItem(
      initial,
      {
        titleFa: 'بسته تست',
        titleEn: 'Test Pack',
        category: 'rare_resource',
        rarity: 'rare',
        startingBid: 50,
        buyoutPrice: 150,
      },
      '#ARC-1111',
      5,
      99,
    );
    expect(listed.success).toBe(true);
    const ownLotId = listed.createdListing!.id;

    const selfBid = placeAuctionBid(
      listed.updatedState,
      ownLotId,
      80,
      '#ARC-1111',
      { gold: 1000 },
      6,
    );
    expect(selfBid.success).toBe(false);
  });

  it('4. executes instant buyout, deducts gold, resolves listing, and scales reputation/broker fee', () => {
    const initial = createInitialBlackMarketState(32);
    const target = initial.listings[1];

    const res = buyoutAuctionListing(
      initial,
      target.id,
      '#ARC-9001',
      { gold: 2000 },
      14,
    );

    expect(res.success).toBe(true);
    expect(res.updatedGold).toBe(2000 - target.buyoutPrice);
    expect(res.acquiredListing?.resolved).toBe(true);
    expect(res.acquiredListing?.highestBidderTag).toBe('#ARC-9001');
    expect(res.updatedState.wonItemsCount).toBe(1);
    expect(res.updatedState.totalVolumeGold).toBe(target.buyoutPrice);
    expect(res.updatedState.reputationLevel).toBeGreaterThan(
      initial.reputationLevel,
    );
    expect(res.updatedState.brokerFeePercent).toBeLessThan(
      initial.brokerFeePercent,
    );
    expect(res.updatedState.recentLogs[0].goldDelta).toBe(-target.buyoutPrice);
  });

  it('5. lists player auction items and enforces the max 4 active player listings cap', () => {
    let state = createInitialBlackMarketState(32);

    for (let i = 1; i <= 4; i += 1) {
      const res = listPlayerAuctionItem(
        state,
        {
          titleFa: `محموله ${i}`,
          titleEn: `Cargo ${i}`,
          category: i % 2 === 0 ? 'ship_blueprint' : 'ancient_relic',
          rarity: 'epic',
          startingBid: 40 + i * 10,
          buyoutPrice: 120 + i * 20,
        },
        '#ARC-5555',
        10 + i,
        200 + i,
      );
      expect(res.success).toBe(true);
      expect(res.createdListing?.isPlayerListing).toBe(true);
      expect(res.createdListing?.turnsRemaining).toBe(3);
      state = res.updatedState;
    }

    const fifth = listPlayerAuctionItem(
      state,
      {
        titleFa: 'محموله ۵',
        titleEn: 'Cargo 5',
        category: 'rare_resource',
        rarity: 'rare',
        startingBid: 50,
        buyoutPrice: 100,
      },
      '#ARC-5555',
      15,
      205,
    );

    expect(fifth.success).toBe(false);
    expect(fifth.createdListing).toBeNull();
    expect(
      fifth.updatedState.listings.filter((l) => l.isPlayerListing && !l.resolved),
    ).toHaveLength(4);
  });

  it('6. refreshes market listings for 25 gold while preserving player listings and active bids', () => {
    let state = createInitialBlackMarketState(32);
    const bidTarget = state.listings[0];

    const bidRes = placeAuctionBid(
      state,
      bidTarget.id,
      bidTarget.currentBid + 25,
      '#ARC-2222',
      { gold: 1000 },
      12,
    );
    expect(bidRes.success).toBe(true);
    state = bidRes.updatedState;

    const listRes = listPlayerAuctionItem(
      state,
      {
        titleFa: 'مهر اختصاصی',
        titleEn: 'Custom Seal',
        category: 'ancient_relic',
        rarity: 'legendary',
        startingBid: 100,
        buyoutPrice: 250,
      },
      '#ARC-2222',
      12,
      500,
    );
    expect(listRes.success).toBe(true);
    state = listRes.updatedState;

    const failRefresh = refreshBlackMarketListings(state, { gold: 10 }, 13, 88);
    expect(failRefresh.success).toBe(false);

    const refreshRes = refreshBlackMarketListings(
      state,
      { gold: 500 },
      13,
      88,
    );
    expect(refreshRes.success).toBe(true);
    expect(refreshRes.updatedGold).toBe(475);
    expect(
      refreshRes.updatedState.listings.some((l) => l.id === bidTarget.id),
    ).toBe(true);
    expect(
      refreshRes.updatedState.listings.some(
        (l) => l.id === listRes.createdListing!.id,
      ),
    ).toBe(true);
    // 2 preserved + 4 fresh rival lots
    expect(refreshRes.updatedState.listings).toHaveLength(6);
  });

  it('7. advanceBlackMarketTick resolves player sale with broker fee deduction and net payout', () => {
    const initial = createInitialBlackMarketState(32);
    const listed = listPlayerAuctionItem(
      initial,
      {
        titleFa: 'قطعه نایاب',
        titleEn: 'Rare Part',
        category: 'rare_resource',
        rarity: 'epic',
        startingBid: 100,
        buyoutPrice: 200,
      },
      '#ARC-3030',
      20,
      777,
    );
    expect(listed.success).toBe(true);

    let state = listed.updatedState;
    // Player listings start with 3 turnsRemaining
    const tick1 = advanceBlackMarketTick(state, '#ARC-3030', 21, 777);
    expect(tick1.payoutGold).toBe(0);
    state = tick1.updatedState;

    const tick2 = advanceBlackMarketTick(state, '#ARC-3030', 22, 777);
    expect(tick2.payoutGold).toBe(0);
    state = tick2.updatedState;

    const tick3 = advanceBlackMarketTick(state, '#ARC-3030', 23, 777);
    expect(tick3.payoutGold).toBeGreaterThanOrEqual(88); // 100 - 12% fee
    expect(tick3.payoutGold).toBeLessThanOrEqual(200);
    expect(tick3.updatedState.soldItemsCount).toBe(1);
    expect(tick3.updatedState.totalVolumeGold).toBeGreaterThanOrEqual(100);
    expect(
      tick3.updatedState.listings.some(
        (l) => l.id === listed.createdListing!.id,
      ),
    ).toBe(false);
  });

  it('8. advanceBlackMarketTick awards wonRewards when player leads a rival listing at expiration', () => {
    const base = createInitialBlackMarketState(32);
    const expiringRival = {
      ...base.listings[0],
      turnsRemaining: 1,
    };
    const stateWithExpiring: BlackMarketAuctionState = {
      ...base,
      listings: [expiringRival, ...base.listings.slice(1)],
    };

    const bidRes = placeAuctionBid(
      stateWithExpiring,
      expiringRival.id,
      expiringRival.currentBid + 20,
      '#ARC-8080',
      { gold: 1000 },
      30,
    );
    expect(bidRes.success).toBe(true);

    const tickRes = advanceBlackMarketTick(
      bidRes.updatedState,
      '#ARC-8080',
      31,
      909,
    );

    expect(tickRes.wonRewards.energy).toBe(expiringRival.rewardEnergy);
    expect(tickRes.wonRewards.materials).toBe(expiringRival.rewardMaterials);
    expect(tickRes.wonRewards.bonusPower).toBe(expiringRival.bonusPower);
    expect(tickRes.updatedState.wonItemsCount).toBe(1);
    expect(tickRes.updatedState.listings.length).toBeGreaterThanOrEqual(4);
  });

  it('9. evaluates bilingual summary ranks accurately across tiers', () => {
    const noviceState = createInitialBlackMarketState(32);
    const novice = evaluateBlackMarketSummary(noviceState, '#ARC-1000');
    expect(novice.rankFa).toBe('معامله‌گر تازه‌کار');
    expect(novice.rankEn).toBe('Novice Trader');
    expect(novice.totalDeals).toBe(0);

    const brokerState: BlackMarketAuctionState = {
      ...noviceState,
      reputationLevel: 3,
      brokerFeePercent: 10,
      wonItemsCount: 2,
      soldItemsCount: 1,
    };
    const broker = evaluateBlackMarketSummary(brokerState, '#ARC-1000');
    expect(broker.rankFa).toBe('دلال کهکشانی');
    expect(broker.rankEn).toBe('Galactic Broker');
    expect(broker.totalDeals).toBe(3);

    const sovereignState: BlackMarketAuctionState = {
      ...noviceState,
      reputationLevel: 7,
      brokerFeePercent: 6,
      wonItemsCount: 6,
      soldItemsCount: 4,
    };
    const sovereign = evaluateBlackMarketSummary(sovereignState, '#ARC-1000');
    expect(sovereign.rankFa).toBe('سلطان بازار سیاه');
    expect(sovereign.rankEn).toBe('Shadow Market Sovereign');
    expect(sovereign.totalDeals).toBe(10);
  });

  it('10. safely guards against NaN, Infinity, negative, and empty inputs', () => {
    const safeInit = createInitialBlackMarketState(Number.NaN);
    expect(safeInit.listings).toHaveLength(4);

    const targetId = safeInit.listings[0].id;

    const nanBid = placeAuctionBid(
      safeInit,
      targetId,
      Number.NaN,
      '   ',
      { gold: Number.POSITIVE_INFINITY },
      -5,
    );
    expect(nanBid.success).toBe(false);
    expect(nanBid.updatedGold).toBe(0);

    const emptyIdBuyout = buyoutAuctionListing(
      safeInit,
      '',
      '#ARC-1',
      { gold: -100 },
      Number.NaN,
    );
    expect(emptyIdBuyout.success).toBe(false);
    expect(emptyIdBuyout.updatedGold).toBe(0);

    const badListing = listPlayerAuctionItem(
      safeInit,
      {
        titleFa: '   ',
        titleEn: '',
        category: 'rare_resource',
        rarity: 'rare',
        startingBid: Number.POSITIVE_INFINITY,
        buyoutPrice: -10,
      },
      '',
      Number.NaN,
      Number.NEGATIVE_INFINITY,
    );
    expect(badListing.success).toBe(false);
    expect(badListing.createdListing).toBeNull();

    const badTick = advanceBlackMarketTick(
      safeInit,
      '',
      Number.NaN,
      Number.POSITIVE_INFINITY,
    );
    expect(badTick.updatedState.listings.length).toBeGreaterThanOrEqual(4);
    expect(Number.isFinite(badTick.payoutGold)).toBe(true);
  });
});
