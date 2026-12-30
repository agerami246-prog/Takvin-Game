import { describe, expect, it } from 'vitest';
import {
  AD_NETWORKS,
  IAP_PACKAGES,
  MARKET_STORES,
  advanceStudioMonetizationTick,
  createInitialStudioMonetizationState,
  evaluateMonetizationKpis,
  getEffectivePackagePrice,
  launchUaCampaign,
  purchaseIapPackage,
  redeemFriendReferral,
  selectAdNetwork,
  selectStorefront,
  setPricingAbVariant,
  toggleSeasonalLiveOpsSale,
  watchRewardedAd,
  type AdNetworkId,
  type StorefrontId,
  type StudioMonetizationState,
} from '../studioMonetizationEngine';

describe('studioMonetizationEngine (Phase 41)', () => {
  it('1. initializes deterministic state with 3 storefronts, 3 opt-in ad networks, and 4 IAP packages', () => {
    const stateA = createInitialStudioMonetizationState(41);
    const stateB = createInitialStudioMonetizationState(41);
    const stateOther = createInitialStudioMonetizationState(999);

    expect(stateA).toEqual(stateB);
    expect(stateA.referralCode).toMatch(/^TKV-REF-[A-Z0-9]{4}$/);
    expect(stateA.referralCode).not.toBe(stateOther.referralCode);

    expect(stateA.activeStorefront).toBe('cafebazaar');
    expect(stateA.activeAdNetwork).toBe('tapsell');
    expect(stateA.seniorArchitectSubActive).toBe(false);
    expect(stateA.subMonthsActive).toBe(0);
    expect(stateA.dailyRewardedAdsWatched).toBe(0);
    expect(stateA.maxDailyRewardedAds).toBe(5);
    expect(stateA.abPricingVariant).toBe('A');
    expect(stateA.seasonalSaleActive).toBe(false);
    expect(stateA.seasonalSaleDiscountPercent).toBe(0);
    expect(stateA.asoOptimizationScore).toBe(55);
    expect(stateA.activeUsersCount).toBe(250);
    expect(stateA.payingUsersCount).toBe(12);
    expect(stateA.totalRevenueUsd).toBe(96);
    expect(stateA.retentionD1Percent).toBe(44);
    expect(stateA.retentionD7Percent).toBe(21);
    expect(stateA.retentionD30Percent).toBe(10);

    expect(MARKET_STORES).toHaveLength(3);
    expect(MARKET_STORES.map((s) => s.id)).toEqual(['cafebazaar', 'myket', 'google_play']);
    expect(AD_NETWORKS).toHaveLength(3);
    expect(AD_NETWORKS.map((n) => n.id)).toEqual(['tapsell', 'adivery', 'admob']);
    expect(IAP_PACKAGES).toHaveLength(4);
    expect(IAP_PACKAGES.find((p) => p.id === 'senior_architect_monthly')?.isSubscription).toBe(true);
  });

  it('2. computes effective package price across IRT vs USD storefronts, Variant B (-10%), and seasonal sale (-25%)', () => {
    const subPkg = IAP_PACKAGES.find((p) => p.id === 'senior_architect_monthly')!;

    const baseIrt = getEffectivePackagePrice(subPkg, {
      activeStorefront: 'cafebazaar',
      abPricingVariant: 'A',
      seasonalSaleActive: false,
      seasonalSaleDiscountPercent: 0,
    });
    expect(baseIrt.currencyCode).toBe('IRT');
    expect(baseIrt.amount).toBe(subPkg.priceIrt);
    expect(baseIrt.discounted).toBe(false);

    const variantBIrt = getEffectivePackagePrice(subPkg, {
      activeStorefront: 'myket',
      abPricingVariant: 'B',
      seasonalSaleActive: false,
      seasonalSaleDiscountPercent: 0,
    });
    expect(variantBIrt.amount).toBe(Math.round(subPkg.priceIrt * 0.9));
    expect(variantBIrt.discounted).toBe(true);

    const saleAndVariantBUsd = getEffectivePackagePrice(subPkg, {
      activeStorefront: 'google_play',
      abPricingVariant: 'B',
      seasonalSaleActive: true,
      seasonalSaleDiscountPercent: 25,
    });
    expect(saleAndVariantBUsd.currencyCode).toBe('USD');
    expect(saleAndVariantBUsd.currencySymbol).toBe('$');
    expect(saleAndVariantBUsd.amount).toBe(Number((subPkg.priceUsd * 0.9 * 0.75).toFixed(2)));
    expect(saleAndVariantBUsd.discounted).toBe(true);
  });

  it('3. activates Senior Architect monthly subscription on purchase and updates revenue, payingUsers, and D30 retention', () => {
    const initial = createInitialStudioMonetizationState(41);
    const result = purchaseIapPackage(initial, 'senior_architect_monthly', 2026);

    expect(result.success).toBe(true);
    expect(result.subscriptionActivated).toBe(true);
    expect(result.stardustGranted).toBe(300);
    expect(result.revenueUsd).toBe(4.99);
    expect(result.updatedState.seniorArchitectSubActive).toBe(true);
    expect(result.updatedState.subMonthsActive).toBe(1);
    expect(result.updatedState.payingUsersCount).toBe(13);
    expect(result.updatedState.totalRevenueUsd).toBeCloseTo(100.99, 2);
    expect(result.updatedState.retentionD30Percent).toBe(11);
    expect(result.updatedState.recentLogs).toHaveLength(1);

    const invalid = purchaseIapPackage(initial, 'non_existent_pack', 2026);
    expect(invalid.success).toBe(false);
    expect(invalid.stardustGranted).toBe(0);
    expect(invalid.revenueUsd).toBe(0);
  });

  it('4. grants practical opt-in rewarded ad payouts up to daily cap 5, rejects 6th attempt, and enforces zero forced ads', () => {
    let state = createInitialStudioMonetizationState(41);

    const battleAd = watchRewardedAd(state, 'battle_energy', 10);
    expect(battleAd.success).toBe(true);
    expect(battleAd.rewardEnergy).toBe(45);
    expect(battleAd.rewardMaterials).toBe(0);
    expect(battleAd.rewardStardust).toBe(0);
    expect(battleAd.updatedState.totalRevenueUsd).toBeGreaterThan(state.totalRevenueUsd);
    state = battleAd.updatedState;

    const expAd = watchRewardedAd(state, 'expedition_boost', 10);
    expect(expAd.success).toBe(true);
    expect(expAd.rewardMaterials).toBe(40);
    expect(expAd.rewardEnergy).toBe(25);
    state = expAd.updatedState;

    const dustAd = watchRewardedAd(state, 'stardust_drop', 10);
    expect(dustAd.success).toBe(true);
    expect(dustAd.rewardStardust).toBe(35);
    state = dustAd.updatedState;

    // 4th and 5th ads succeed
    state = watchRewardedAd(state, 'battle_energy', 10).updatedState;
    const fifth = watchRewardedAd(state, 'stardust_drop', 10);
    expect(fifth.success).toBe(true);
    expect(fifth.updatedState.dailyRewardedAdsWatched).toBe(5);
    expect(fifth.updatedState.totalRewardedAdsWatched).toBe(5);

    // 6th ad is rejected by daily cap
    const sixth = watchRewardedAd(fifth.updatedState, 'battle_energy', 10);
    expect(sixth.success).toBe(false);
    expect(sixth.rewardEnergy).toBe(0);
    expect(sixth.updatedState.dailyRewardedAdsWatched).toBe(5);

    // Zero Forced Ads invariant
    expect(evaluateMonetizationKpis(sixth.updatedState).forcedAdsCount).toBe(0);
  });

  it('5. switches storefronts and ad networks cleanly and rejects invalid IDs', () => {
    const initial = createInitialStudioMonetizationState(41);

    const storeOk = selectStorefront(initial, 'google_play');
    expect(storeOk.success).toBe(true);
    expect(storeOk.store?.currencyCode).toBe('USD');
    expect(storeOk.updatedState.activeStorefront).toBe('google_play');

    const storeBad = selectStorefront(storeOk.updatedState, 'unknown_store' as StorefrontId);
    expect(storeBad.success).toBe(false);
    expect(storeBad.store).toBeNull();
    expect(storeBad.updatedState.activeStorefront).toBe('google_play');

    const adOk = selectAdNetwork(storeOk.updatedState, 'admob');
    expect(adOk.success).toBe(true);
    expect(adOk.network?.region).toBe('global');
    expect(adOk.updatedState.activeAdNetwork).toBe('admob');

    const adBad = selectAdNetwork(adOk.updatedState, 'bad_sdk' as AdNetworkId);
    expect(adBad.success).toBe(false);
    expect(adBad.network).toBeNull();
    expect(adBad.updatedState.activeAdNetwork).toBe('admob');
  });

  it('6. toggles LiveOps 25% seasonal sale and switches A/B pricing variants cleanly', () => {
    const initial = createInitialStudioMonetizationState(41);

    const variantB = setPricingAbVariant(initial, 'B');
    expect(variantB.abPricingVariant).toBe('B');

    const saleOn = toggleSeasonalLiveOpsSale(variantB, 15);
    expect(saleOn.seasonalSaleActive).toBe(true);
    expect(saleOn.updatedState.seasonalSaleActive).toBe(true);
    expect(saleOn.updatedState.seasonalSaleDiscountPercent).toBe(25);
    expect(saleOn.updatedState.recentLogs).toHaveLength(1);

    const saleOff = toggleSeasonalLiveOpsSale(saleOn.updatedState, 16);
    expect(saleOff.seasonalSaleActive).toBe(false);
    expect(saleOff.updatedState.seasonalSaleDiscountPercent).toBe(0);
    expect(saleOff.updatedState.recentLogs).toHaveLength(2);
  });

  it('7. launches UA campaigns (9:16 trailer & ASO polish) for 60 gold and rejects insufficient gold', () => {
    const initial = createInitialStudioMonetizationState(41);

    const rejected = launchUaCampaign(initial, 'vertical_trailer_9_16', { gold: 59 }, 20, 7);
    expect(rejected.success).toBe(false);
    expect(rejected.updatedGold).toBe(59);
    expect(rejected.newUsersAcquired).toBe(0);

    const trailerRun = launchUaCampaign(initial, 'vertical_trailer_9_16', { gold: 150 }, 20, 7);
    expect(trailerRun.success).toBe(true);
    expect(trailerRun.updatedGold).toBe(90);
    expect(trailerRun.newUsersAcquired).toBeGreaterThan(0);
    expect(trailerRun.updatedState.verticalTrailersPublished).toBe(1);
    expect(trailerRun.updatedState.asoOptimizationScore).toBe(58);
    expect(trailerRun.updatedState.activeUsersCount).toBe(
      initial.activeUsersCount + trailerRun.newUsersAcquired,
    );

    const asoRun = launchUaCampaign(
      trailerRun.updatedState,
      'store_aso_polish',
      { gold: trailerRun.updatedGold },
      21,
      7,
    );
    expect(asoRun.success).toBe(true);
    expect(asoRun.updatedGold).toBe(30);
    expect(asoRun.updatedState.asoOptimizationScore).toBe(66);
    expect(asoRun.updatedState.retentionD1Percent).toBeGreaterThan(
      trailerRun.updatedState.retentionD1Percent,
    );
  });

  it('8. redeems valid friend referrals with dual-sided rewards and rejects self-referral or short codes', () => {
    const initial = createInitialStudioMonetizationState(41);

    const selfAttempt = redeemFriendReferral(initial, initial.referralCode, 12);
    expect(selfAttempt.success).toBe(false);
    expect(selfAttempt.rewardGold).toBe(0);

    const shortAttempt = redeemFriendReferral(initial, ' AB ', 12);
    expect(shortAttempt.success).toBe(false);
    expect(shortAttempt.rewardStardust).toBe(0);

    const valid = redeemFriendReferral(initial, 'tkv-ref-9999', 12);
    expect(valid.success).toBe(true);
    expect(valid.rewardGold).toBe(80);
    expect(valid.rewardEnergy).toBe(40);
    expect(valid.rewardStardust).toBe(50);
    expect(valid.updatedState.referralsRedeemed).toBe(1);
    expect(valid.updatedState.activeUsersCount).toBe(initial.activeUsersCount + 2);
  });

  it('9. evaluates exact ARPU, ARPPU, conversion %, and all 3 growth stage tiers', () => {
    const early = createInitialStudioMonetizationState(41);
    const earlyKpi = evaluateMonetizationKpis(early);
    expect(earlyKpi.conversionRatePercent).toBe(4.8);
    expect(earlyKpi.arpuUsd).toBe(0.38);
    expect(earlyKpi.arppuUsd).toBe(8);
    expect(earlyKpi.forcedAdsCount).toBe(0);
    expect(earlyKpi.growthStageEn).toBe('Early Launch');

    const steady: StudioMonetizationState = {
      ...early,
      totalRevenueUsd: 150,
      asoOptimizationScore: 65,
    };
    expect(evaluateMonetizationKpis(steady).growthStageEn).toBe('Steady Growth');

    const selfSustaining: StudioMonetizationState = {
      ...early,
      totalRevenueUsd: 320,
      asoOptimizationScore: 80,
    };
    const topKpi = evaluateMonetizationKpis(selfSustaining);
    expect(topKpi.growthStageEn).toBe('Self-Sustaining Studio (Ready for Phases 42–80)');
    expect(topKpi.growthStageFa).toBe('استودیوی خودکفا (آماده فاز ۴۲ تا ۸۰)');
  });

  it('10. advances yearly tick resetting daily ads, growing organically, guarding NaN/Infinity/negatives, and capping logs at 10', () => {
    let state = createInitialStudioMonetizationState(41);
    // Generate 12 log entries to verify cap at 10
    for (let i = 0; i < 12; i += 1) {
      state = purchaseIapPackage(state, 'stardust_starter', 100 + i).updatedState;
    }
    expect(state.recentLogs).toHaveLength(10);

    // Watch ads then advance tick to confirm daily reset & deterministic growth
    state = watchRewardedAd(state, 'battle_energy', 120).updatedState;
    expect(state.dailyRewardedAdsWatched).toBe(1);

    const tick1 = advanceStudioMonetizationTick(state, 77);
    const tick2 = advanceStudioMonetizationTick(state, 77);
    expect(tick1).toEqual(tick2);
    expect(tick1.updatedState.dailyRewardedAdsWatched).toBe(0);
    expect(tick1.organicUsersAdded).toBeGreaterThan(0);
    expect(tick1.recurringRevenueUsd).toBeGreaterThan(0);
    expect(tick1.summary.forcedAdsCount).toBe(0);

    // Guard against NaN / Infinity / negative corrupted state inputs
    const corrupt: StudioMonetizationState = {
      ...state,
      activeUsersCount: -50,
      payingUsersCount: Number.POSITIVE_INFINITY,
      totalRevenueUsd: Number.NaN,
      asoOptimizationScore: 999,
      dailyRewardedAdsWatched: -10,
      retentionD1Percent: Number.NaN,
      retentionD7Percent: -5,
      retentionD30Percent: 500,
    };
    const recoveredTick = advanceStudioMonetizationTick(corrupt, Number.NaN);
    expect(Number.isFinite(recoveredTick.updatedState.totalRevenueUsd)).toBe(true);
    expect(recoveredTick.updatedState.activeUsersCount).toBeGreaterThanOrEqual(1);
    expect(recoveredTick.updatedState.asoOptimizationScore).toBeLessThanOrEqual(100);
    expect(recoveredTick.summary.arpuUsd).toBeGreaterThanOrEqual(0);
    expect(recoveredTick.summary.conversionRatePercent).toBeLessThanOrEqual(100);
  });
});
