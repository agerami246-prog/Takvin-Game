import { describe, expect, it } from 'vitest';
import {
  applyShopPurchase,
  createInitialShopEntitlementState,
  equipCosmeticItem,
  formatShopPriceLabel,
  getRewardedAdAvailability,
  isCosmicPassActive,
  SHOP_CATALOG,
  type ShopCategoryId,
} from '../monetizationShopEngine';

const PERSIAN_UNICODE_REGEX = /[\u0600-\u06FF]/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

describe('monetizationShopEngine', () => {
  it('1. SHOP_CATALOG covers all 4 categories with pure English and non-empty Persian copy', () => {
    const categories: ShopCategoryId[] = [
      'rewarded_ads',
      'passes_unlock',
      'cosmetics_3d',
      'diamond_packs',
    ];

    for (const category of categories) {
      const items = SHOP_CATALOG.filter((item) => item.category === category);
      expect(items.length).toBeGreaterThan(0);
    }

    for (const item of SHOP_CATALOG) {
      expect(item.titleFa.trim().length).toBeGreaterThan(0);
      expect(item.descriptionFa.trim().length).toBeGreaterThan(0);
      expect(item.titleEn.trim().length).toBeGreaterThan(0);
      expect(item.descriptionEn.trim().length).toBeGreaterThan(0);

      expect(PERSIAN_UNICODE_REGEX.test(item.titleEn)).toBe(false);
      expect(PERSIAN_UNICODE_REGEX.test(item.descriptionEn)).toBe(false);
      if (item.badgeEn !== undefined) {
        expect(item.badgeEn.trim().length).toBeGreaterThan(0);
        expect(PERSIAN_UNICODE_REGEX.test(item.badgeEn)).toBe(false);
      }
      if (item.badgeFa !== undefined) {
        expect(item.badgeFa.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('2. formatShopPriceLabel formats Toman in fa, USD in en, Diamonds, and Free Ad labels', () => {
    const passItem = SHOP_CATALOG.find((i) => i.id === 'pass_cosmic_monthly')!;
    const cosmeticItem = SHOP_CATALOG.find(
      (i) => i.id === 'cosmetic_obsidian_planet',
    )!;
    const adItem = SHOP_CATALOG.find((i) => i.id === 'ad_dao_insight')!;

    expect(formatShopPriceLabel(passItem, 'fa')).toBe('۴۹٬۰۰۰ تومان');
    expect(formatShopPriceLabel(passItem, 'en')).toBe('$2.99');

    expect(formatShopPriceLabel(cosmeticItem, 'fa')).toBe('۱۸۰ الماس');
    expect(formatShopPriceLabel(cosmeticItem, 'en')).toBe('180 Diamonds');

    expect(formatShopPriceLabel(adItem, 'fa')).toBe('تماشای ویدیو (رایگان)');
    expect(formatShopPriceLabel(adItem, 'en')).toBe('Watch Ad (Free)');
  });

  it('3. Rewarded ad claim grants exact rewards, increments daily count, sets cooldown, and blocks re-claim during cooldown', () => {
    const initial = createInitialShopEntitlementState('2026-06-01');
    const nowMs = 1_700_000_000_000;

    const firstClaim = applyShopPurchase({
      state: initial,
      itemId: 'ad_dao_insight',
      currentDiamonds: 0,
      nowMs,
      dayStamp: '2026-06-01',
    });

    expect(firstClaim.success).toBe(true);
    expect(firstClaim.diamondsDelta).toBe(15);
    expect(firstClaim.goldDelta).toBe(600);
    expect(firstClaim.energyDelta).toBe(0);
    expect(firstClaim.nextState.adDailyCounts.ad_dao_insight).toBe(1);
    expect(firstClaim.nextState.totalOrdersCompleted).toBe(1);

    const duringCooldown = getRewardedAdAvailability(
      firstClaim.nextState,
      'ad_dao_insight',
      nowMs + 60_000,
      '2026-06-01',
    );
    expect(duringCooldown.available).toBe(false);
    expect(duringCooldown.remainingCooldownSeconds).toBe(120);
    expect(duringCooldown.remainingToday).toBe(7);

    const blockedClaim = applyShopPurchase({
      state: firstClaim.nextState,
      itemId: 'ad_dao_insight',
      currentDiamonds: 15,
      nowMs: nowMs + 60_000,
      dayStamp: '2026-06-01',
    });
    expect(blockedClaim.success).toBe(false);
    expect(blockedClaim.reason).toBe('ad_on_cooldown');
    expect(blockedClaim.diamondsDelta).toBe(0);
    expect(blockedClaim.goldDelta).toBe(0);
  });

  it('4. Rewarded ad daily limit resets cleanly when dayStamp advances to a new day', () => {
    let state = createInitialShopEntitlementState('2026-06-01');
    let nowMs = 1_700_000_000_000;

    // Claim ad_energy_refill up to its daily limit (5)
    for (let i = 0; i < 5; i += 1) {
      const res = applyShopPurchase({
        state,
        itemId: 'ad_energy_refill',
        currentDiamonds: 0,
        nowMs,
        dayStamp: '2026-06-01',
      });
      expect(res.success).toBe(true);
      expect(res.energyDelta).toBe(10);
      state = res.nextState;
      nowMs += 301_000; // Past 300s cooldown
    }

    const exhaustedToday = getRewardedAdAvailability(
      state,
      'ad_energy_refill',
      nowMs,
      '2026-06-01',
    );
    expect(exhaustedToday.available).toBe(false);
    expect(exhaustedToday.remainingToday).toBe(0);

    const blockedLimit = applyShopPurchase({
      state,
      itemId: 'ad_energy_refill',
      currentDiamonds: 0,
      nowMs,
      dayStamp: '2026-06-01',
    });
    expect(blockedLimit.success).toBe(false);
    expect(blockedLimit.reason).toBe('ad_daily_limit_reached');

    // Advance to next day
    const nextDayAvail = getRewardedAdAvailability(
      state,
      'ad_energy_refill',
      nowMs,
      '2026-06-02',
    );
    expect(nextDayAvail.available).toBe(true);
    expect(nextDayAvail.remainingToday).toBe(5);

    const nextDayClaim = applyShopPurchase({
      state,
      itemId: 'ad_energy_refill',
      currentDiamonds: 0,
      nowMs,
      dayStamp: '2026-06-02',
    });
    expect(nextDayClaim.success).toBe(true);
    expect(nextDayClaim.nextState.adDayStamp).toBe('2026-06-02');
    expect(nextDayClaim.nextState.adDailyCounts.ad_energy_refill).toBe(1);
  });

  it('5. Purchasing a 3D cosmetic with sufficient diamonds deducts diamonds, marks owned, auto-equips, and blocks duplicates', () => {
    const initial = createInitialShopEntitlementState('2026-06-01');
    const nowMs = 1_700_000_000_000;

    const buyResult = applyShopPurchase({
      state: initial,
      itemId: 'cosmetic_obsidian_planet',
      currentDiamonds: 250,
      nowMs,
      dayStamp: '2026-06-01',
    });

    expect(buyResult.success).toBe(true);
    expect(buyResult.diamondsDelta).toBe(-180);
    expect(buyResult.goldDelta).toBe(0);
    expect(buyResult.energyDelta).toBe(0);
    expect(buyResult.nextState.ownedCosmeticIds).toContain(
      'cosmetic_obsidian_planet',
    );
    expect(buyResult.nextState.equippedCosmetics.planet_skin).toBe(
      'cosmetic_obsidian_planet',
    );

    const duplicateResult = applyShopPurchase({
      state: buyResult.nextState,
      itemId: 'cosmetic_obsidian_planet',
      currentDiamonds: 500,
      nowMs: nowMs + 1000,
      dayStamp: '2026-06-01',
    });

    expect(duplicateResult.success).toBe(false);
    expect(duplicateResult.reason).toBe('already_owned');
    expect(duplicateResult.diamondsDelta).toBe(0);
  });

  it('6. Purchasing a 3D cosmetic with insufficient diamonds fails cleanly with zero deltas', () => {
    const initial = createInitialShopEntitlementState('2026-06-01');
    const res = applyShopPurchase({
      state: initial,
      itemId: 'cosmetic_jade_skycity',
      currentDiamonds: 249,
      nowMs: 1_700_000_000_000,
      dayStamp: '2026-06-01',
    });

    expect(res.success).toBe(false);
    expect(res.reason).toBe('insufficient_diamonds');
    expect(res.diamondsDelta).toBe(0);
    expect(res.goldDelta).toBe(0);
    expect(res.energyDelta).toBe(0);
    expect(res.nextState.ownedCosmeticIds).toEqual([]);
    expect(res.nextState.totalOrdersCompleted).toBe(0);
  });

  it('7. Purchasing pass_cosmic_monthly activates Cosmic Pass for 30 days and extends cleanly when already active', () => {
    const initial = createInitialShopEntitlementState('2026-06-01');
    const nowMs = 1_700_000_000_000;

    expect(isCosmicPassActive(initial, nowMs)).toBe(false);

    const firstPass = applyShopPurchase({
      state: initial,
      itemId: 'pass_cosmic_monthly',
      currentDiamonds: 0,
      nowMs,
      dayStamp: '2026-06-01',
    });

    expect(firstPass.success).toBe(true);
    expect(firstPass.diamondsDelta).toBe(250);
    expect(firstPass.goldDelta).toBe(3000);
    expect(firstPass.nextState.cosmicPassExpiresAtMs).toBe(
      nowMs + 30 * MS_PER_DAY,
    );
    expect(isCosmicPassActive(firstPass.nextState, nowMs + 15 * MS_PER_DAY)).toBe(
      true,
    );
    expect(isCosmicPassActive(firstPass.nextState, nowMs + 30 * MS_PER_DAY)).toBe(
      false,
    );

    // Extend while still active (10 days in)
    const renewAtMs = nowMs + 10 * MS_PER_DAY;
    const extendedPass = applyShopPurchase({
      state: firstPass.nextState,
      itemId: 'pass_cosmic_monthly',
      currentDiamonds: 250,
      nowMs: renewAtMs,
      dayStamp: '2026-06-11',
    });

    expect(extendedPass.success).toBe(true);
    expect(extendedPass.nextState.cosmicPassExpiresAtMs).toBe(
      nowMs + 60 * MS_PER_DAY,
    );
  });

  it('8. Purchasing unlock_full_architect sets hasFullEdition and blocks double-purchase', () => {
    const initial = createInitialShopEntitlementState('2026-06-01');
    const nowMs = 1_700_000_000_000;

    const unlockRes = applyShopPurchase({
      state: initial,
      itemId: 'unlock_full_architect',
      currentDiamonds: 0,
      nowMs,
      dayStamp: '2026-06-01',
    });

    expect(unlockRes.success).toBe(true);
    expect(unlockRes.diamondsDelta).toBe(500);
    expect(unlockRes.goldDelta).toBe(10000);
    expect(unlockRes.nextState.hasFullEdition).toBe(true);

    const secondUnlock = applyShopPurchase({
      state: unlockRes.nextState,
      itemId: 'unlock_full_architect',
      currentDiamonds: 500,
      nowMs: nowMs + 5000,
      dayStamp: '2026-06-01',
    });

    expect(secondUnlock.success).toBe(false);
    expect(secondUnlock.reason).toBe('already_owned');
    expect(secondUnlock.diamondsDelta).toBe(0);
    expect(secondUnlock.goldDelta).toBe(0);
  });

  it('9. equipCosmeticItem equips owned cosmetics cleanly and ignores unowned or invalid items', () => {
    const initial = createInitialShopEntitlementState('2026-06-01');

    // Attempt to equip unowned cosmetic
    const unownedAttempt = equipCosmeticItem(initial, 'cosmetic_aurora_avatar');
    expect(unownedAttempt.equippedCosmetics).toEqual({});

    // Own cosmetic then un-equip slot manually in state and re-equip via function
    const bought = applyShopPurchase({
      state: initial,
      itemId: 'cosmetic_aurora_avatar',
      currentDiamonds: 300,
      nowMs: 1_700_000_000_000,
      dayStamp: '2026-06-01',
    });
    const clearedEquipState = {
      ...bought.nextState,
      equippedCosmetics: {},
    };

    const reequipped = equipCosmeticItem(
      clearedEquipState,
      'cosmetic_aurora_avatar',
    );
    expect(reequipped.equippedCosmetics.avatar_aura).toBe(
      'cosmetic_aurora_avatar',
    );

    // Non-cosmetic or empty ID should be ignored cleanly
    const nonCosmeticAttempt = equipCosmeticItem(
      reequipped,
      'pack_diamonds_starter',
    );
    expect(nonCosmeticAttempt).toEqual(reequipped);
  });

  it('10. Guards against NaN/Infinity/negative/empty inputs and maintains deterministic repeatability', () => {
    const initial = createInitialShopEntitlementState('   ');
    expect(initial.adDayStamp).toBe('2026-01-01');

    // Empty and unknown item IDs
    const emptyPurchase = applyShopPurchase({
      state: initial,
      itemId: '   ',
      currentDiamonds: Number.NaN,
      nowMs: Number.POSITIVE_INFINITY,
      dayStamp: '',
    });
    expect(emptyPurchase.success).toBe(false);
    expect(emptyPurchase.reason).toBe('not_found');
    expect(emptyPurchase.diamondsDelta).toBe(0);

    // Negative/NaN currentDiamonds should fail diamond purchase cleanly
    const nanDiamonds = applyShopPurchase({
      state: initial,
      itemId: 'cosmetic_obsidian_planet',
      currentDiamonds: -50,
      nowMs: -100,
      dayStamp: '2026-06-01',
    });
    expect(nanDiamonds.success).toBe(false);
    expect(nanDiamonds.reason).toBe('insufficient_diamonds');

    // Ad availability on invalid/NaN inputs
    const invalidAvail = getRewardedAdAvailability(
      initial,
      'non_existent_id',
      Number.NaN,
      '',
    );
    expect(invalidAvail).toEqual({
      available: false,
      remainingCooldownSeconds: 0,
      remainingToday: 0,
    });

    expect(isCosmicPassActive(initial, Number.NaN)).toBe(false);
    expect(isCosmicPassActive(initial, Number.POSITIVE_INFINITY)).toBe(false);

    // Deterministic repeatability: identical inputs yield strictly equal outputs
    const input = {
      state: initial,
      itemId: 'pack_diamonds_architect',
      currentDiamonds: 100,
      nowMs: 1_700_000_000_000,
      dayStamp: '2026-06-01',
    };
    const runA = applyShopPurchase(input);
    const runB = applyShopPurchase(input);
    expect(runA).toEqual(runB);
  });
});
