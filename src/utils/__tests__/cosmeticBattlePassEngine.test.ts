import { describe, expect, it } from 'vitest';
import {
  BATTLE_PASS_TIERS,
  COSMETIC_CATALOG,
  FAIR_PLAY_BADGE_EN,
  FAIR_PLAY_BADGE_FA,
  MAX_BATTLE_PASS_XP,
  MAX_COSMETIC_LOG_ENTRIES,
  PREMIUM_COSMETIC_PASS_COST,
  addBattlePassXp,
  advanceCosmeticBattlePassTick,
  claimBattlePassTierReward,
  createInitialCosmeticBattlePassState,
  equipCosmeticItem,
  evaluateCosmeticBattlePassSummary,
  getBattlePassTierFromXp,
  purchaseCosmeticItem,
  unlockPremiumCosmeticTrack,
} from '../cosmeticBattlePassEngine';

describe('cosmeticBattlePassEngine (Phase 39 — Fair-Play Cosmetic Store & Battle Pass)', () => {
  it('1. initializes Season 1 state cleanly and strictly enforces Zero Pay-to-Win across all 8 catalog items', () => {
    const initial = createInitialCosmeticBattlePassState();

    expect(initial.seasonNumber).toBe(1);
    expect(initial.seasonNameFa).toBe('فصل سپیده‌دم معماران');
    expect(initial.seasonNameEn).toBe('Season of the Dawn Architects');
    expect(initial.stardustBalance).toBe(150);
    expect(initial.battlePassXp).toBe(0);
    expect(initial.premiumPassUnlocked).toBe(false);
    expect(initial.ownedCosmeticIds).toEqual([]);
    expect(initial.equippedByCategory).toEqual({
      architecture_skin: null,
      dao_vfx: null,
      planet_emblem: null,
    });
    expect(initial.claimedFreeTiers).toEqual([]);
    expect(initial.claimedPremiumTiers).toEqual([]);
    expect(initial.recentLogs).toEqual([]);

    expect(COSMETIC_CATALOG).toHaveLength(8);
    expect(BATTLE_PASS_TIERS).toHaveLength(10);

    const archCount = COSMETIC_CATALOG.filter((i) => i.category === 'architecture_skin').length;
    const vfxCount = COSMETIC_CATALOG.filter((i) => i.category === 'dao_vfx').length;
    const emblemCount = COSMETIC_CATALOG.filter((i) => i.category === 'planet_emblem').length;
    expect(archCount).toBe(3);
    expect(vfxCount).toBe(3);
    expect(emblemCount).toBe(2);

    for (const item of COSMETIC_CATALOG) {
      expect(item.combatPowerBonus).toBe(0);
      expect(item.resourceBonusPercent).toBe(0);
      expect(item.stardustCost).toBeGreaterThanOrEqual(0);
      expect(item.nameFa.length).toBeGreaterThan(0);
      expect(item.nameEn.length).toBeGreaterThan(0);
    }
  });

  it('2. purchases a cosmetic item, deducts stardust, auto-equips empty slot, and rejects duplicates or insufficient balance', () => {
    const initial = createInitialCosmeticBattlePassState(); // 150 stardust

    // Buy Emerald Cosmic Sparks (100 stardust)
    const buy1 = purchaseCosmeticItem(initial, 'vfx_emerald_cosmic_sparks', 1020);
    expect(buy1.success).toBe(true);
    expect(buy1.purchasedItem?.id).toBe('vfx_emerald_cosmic_sparks');
    expect(buy1.updatedState.stardustBalance).toBe(50);
    expect(buy1.updatedState.ownedCosmeticIds).toEqual(['vfx_emerald_cosmic_sparks']);
    expect(buy1.updatedState.equippedByCategory.dao_vfx).toBe('vfx_emerald_cosmic_sparks');
    expect(buy1.updatedState.recentLogs).toHaveLength(1);

    // Reject duplicate purchase
    const dup = purchaseCosmeticItem(buy1.updatedState, 'vfx_emerald_cosmic_sparks', 1020);
    expect(dup.success).toBe(false);
    expect(dup.purchasedItem).toBeNull();
    expect(dup.updatedState.stardustBalance).toBe(50);

    // Reject insufficient stardust (Golden Persepolis costs 220)
    const tooExpensive = purchaseCosmeticItem(buy1.updatedState, 'arch_golden_persepolis', 1021);
    expect(tooExpensive.success).toBe(false);
    expect(tooExpensive.purchasedItem).toBeNull();
    expect(tooExpensive.updatedState.ownedCosmeticIds).toEqual(['vfx_emerald_cosmic_sparks']);
  });

  it('3. equips and unequips cosmetics by category while rejecting unowned items and category mismatches', () => {
    let state = {
      ...createInitialCosmeticBattlePassState(),
      stardustBalance: 500,
    };

    state = purchaseCosmeticItem(state, 'arch_obsidian_citadel', 1010).updatedState;
    state = purchaseCosmeticItem(state, 'arch_astral_crystal', 1011).updatedState;

    // First purchase auto-equipped obsidian; second should not overwrite non-null slot
    expect(state.equippedByCategory.architecture_skin).toBe('arch_obsidian_citadel');

    // Equip Astral Crystal Spires
    const equipRes = equipCosmeticItem(state, 'arch_astral_crystal', 'architecture_skin');
    expect(equipRes.success).toBe(true);
    expect(equipRes.updatedState.equippedByCategory.architecture_skin).toBe('arch_astral_crystal');

    // Reject unowned item
    const unownedRes = equipCosmeticItem(
      equipRes.updatedState,
      'vfx_golden_dao_aura',
      'dao_vfx',
    );
    expect(unownedRes.success).toBe(false);

    // Reject category mismatch
    const mismatchRes = equipCosmeticItem(
      equipRes.updatedState,
      'arch_astral_crystal',
      'dao_vfx',
    );
    expect(mismatchRes.success).toBe(false);

    // Unequip slot with null
    const unequipRes = equipCosmeticItem(equipRes.updatedState, null, 'architecture_skin');
    expect(unequipRes.success).toBe(true);
    expect(unequipRes.updatedState.equippedByCategory.architecture_skin).toBeNull();
  });

  it('4. calculates battle pass tiers via getBattlePassTierFromXp and caps addBattlePassXp at 1000 XP (Tier 10)', () => {
    expect(getBattlePassTierFromXp(0)).toBe(0);
    expect(getBattlePassTierFromXp(99)).toBe(0);
    expect(getBattlePassTierFromXp(100)).toBe(1);
    expect(getBattlePassTierFromXp(540)).toBe(5);
    expect(getBattlePassTierFromXp(1000)).toBe(10);
    expect(getBattlePassTierFromXp(9999)).toBe(10);

    const initial = createInitialCosmeticBattlePassState();
    const res1 = addBattlePassXp(initial, 250, 1050);
    expect(res1.xpAdded).toBe(250);
    expect(res1.previousTier).toBe(0);
    expect(res1.newTier).toBe(2);
    expect(res1.tieredUp).toBe(true);
    expect(res1.updatedState.battlePassXp).toBe(250);
    expect(res1.updatedState.recentLogs).toHaveLength(1);

    const res2 = addBattlePassXp(res1.updatedState, 2000, 1051);
    expect(res2.xpAdded).toBe(750);
    expect(res2.newTier).toBe(10);
    expect(res2.tieredUp).toBe(true);
    expect(res2.updatedState.battlePassXp).toBe(MAX_BATTLE_PASS_XP);

    // Further XP adds 0
    const res3 = addBattlePassXp(res2.updatedState, 100, 1052);
    expect(res3.xpAdded).toBe(0);
    expect(res3.tieredUp).toBe(false);
  });

  it('5. claims unlocked Free Battle Pass rewards including milestone cosmetics and rejects locked or duplicate claims', () => {
    let state = createInitialCosmeticBattlePassState();
    state = addBattlePassXp(state, 500, 1100).updatedState; // Tier 5 unlocked

    // Locked tier 6 must fail
    const lockedClaim = claimBattlePassTierReward(state, 6, 'free', 1100);
    expect(lockedClaim.success).toBe(false);
    expect(lockedClaim.stardustAwarded).toBe(0);

    // Claim Free Tier 5 (50 stardust + arch_obsidian_citadel)
    const claim5 = claimBattlePassTierReward(state, 5, 'free', 1100);
    expect(claim5.success).toBe(true);
    expect(claim5.stardustAwarded).toBe(50);
    expect(claim5.unlockedCosmeticId).toBe('arch_obsidian_citadel');
    expect(claim5.updatedState.stardustBalance).toBe(200);
    expect(claim5.updatedState.ownedCosmeticIds).toContain('arch_obsidian_citadel');
    expect(claim5.updatedState.claimedFreeTiers).toEqual([5]);

    // Duplicate claim must fail
    const dupClaim = claimBattlePassTierReward(claim5.updatedState, 5, 'free', 1101);
    expect(dupClaim.success).toBe(false);
    expect(dupClaim.stardustAwarded).toBe(0);
  });

  it('6. unlocks the Premium Cosmetic Track for 300 stardust and gates Premium tier claims until unlocked', () => {
    let state = createInitialCosmeticBattlePassState(); // 150 stardust
    state = addBattlePassXp(state, 350, 1200).updatedState; // Tier 3 unlocked

    // Premium claim rejected before unlock
    const blockedPremium = claimBattlePassTierReward(state, 3, 'premium', 1200);
    expect(blockedPremium.success).toBe(false);

    // Unlock fails with insufficient stardust (150 < 300)
    const unlockFail = unlockPremiumCosmeticTrack(state, 1200);
    expect(unlockFail.success).toBe(false);

    // Fund with 350 stardust and unlock
    const funded = { ...state, stardustBalance: 350 };
    const unlockOk = unlockPremiumCosmeticTrack(funded, 1201);
    expect(unlockOk.success).toBe(true);
    expect(unlockOk.updatedState.premiumPassUnlocked).toBe(true);
    expect(unlockOk.updatedState.stardustBalance).toBe(350 - PREMIUM_COSMETIC_PASS_COST);

    // Duplicate unlock fails
    const unlockAgain = unlockPremiumCosmeticTrack(unlockOk.updatedState, 1202);
    expect(unlockAgain.success).toBe(false);

    // Now claim Premium Tier 3 (50 stardust + vfx_emerald_cosmic_sparks)
    const claim3 = claimBattlePassTierReward(unlockOk.updatedState, 3, 'premium', 1202);
    expect(claim3.success).toBe(true);
    expect(claim3.stardustAwarded).toBe(50);
    expect(claim3.unlockedCosmeticId).toBe('vfx_emerald_cosmic_sparks');
    expect(claim3.updatedState.stardustBalance).toBe(100);
    expect(claim3.updatedState.ownedCosmeticIds).toContain('vfx_emerald_cosmic_sparks');
    expect(claim3.updatedState.claimedPremiumTiers).toEqual([3]);
  });

  it('7. advances yearly Battle Pass tick by +25 XP and +10 Stardust and triggers tier-up cleanly', () => {
    let state = createInitialCosmeticBattlePassState();

    // 4 yearly ticks -> +100 XP (Tier 1), +40 Stardust (190 total)
    let lastTick = advanceCosmeticBattlePassTick(state, 1001);
    expect(lastTick.xpAdded).toBe(25);
    expect(lastTick.stardustAdded).toBe(10);
    expect(lastTick.tieredUp).toBe(false);

    lastTick = advanceCosmeticBattlePassTick(lastTick.updatedState, 1002);
    lastTick = advanceCosmeticBattlePassTick(lastTick.updatedState, 1003);
    lastTick = advanceCosmeticBattlePassTick(lastTick.updatedState, 1004);

    expect(lastTick.tieredUp).toBe(true);
    expect(lastTick.updatedState.battlePassXp).toBe(100);
    expect(lastTick.updatedState.stardustBalance).toBe(190);
    expect(lastTick.summary.currentTier).toBe(1);
    expect(lastTick.summary.claimableFreeCount).toBe(1);
  });

  it('8. evaluates summary counts accurately and enforces payToWinPowerDelta === 0 with bilingual badges', () => {
    let state = {
      ...createInitialCosmeticBattlePassState(),
      stardustBalance: 500,
    };
    state = addBattlePassXp(state, 340, 1300).updatedState; // Tier 3, 40 XP into tier
    state = claimBattlePassTierReward(state, 1, 'free', 1300).updatedState;

    const beforePremium = evaluateCosmeticBattlePassSummary(state);
    expect(beforePremium.currentTier).toBe(3);
    expect(beforePremium.maxTier).toBe(10);
    expect(beforePremium.xpIntoCurrentTier).toBe(40);
    expect(beforePremium.claimableFreeCount).toBe(2); // tiers 2 & 3
    expect(beforePremium.claimablePremiumCount).toBe(0);
    expect(beforePremium.totalCatalogCount).toBe(8);
    expect(beforePremium.payToWinPowerDelta).toBe(0);
    expect(beforePremium.fairPlayBadgeFa).toBe(FAIR_PLAY_BADGE_FA);
    expect(beforePremium.fairPlayBadgeEn).toBe(FAIR_PLAY_BADGE_EN);

    state = unlockPremiumCosmeticTrack(state, 1301).updatedState;
    state = claimBattlePassTierReward(state, 3, 'premium', 1301).updatedState;

    const afterPremium = evaluateCosmeticBattlePassSummary(state);
    expect(afterPremium.claimablePremiumCount).toBe(2); // tiers 1 & 2
    expect(afterPremium.ownedCount).toBe(1);
    expect(afterPremium.payToWinPowerDelta).toBe(0);
  });

  it('9. caps recentLogs strictly at 10 entries in newest-first order', () => {
    let state = {
      ...createInitialCosmeticBattlePassState(),
      stardustBalance: 1000,
    };
    state = addBattlePassXp(state, 1000, 1400).updatedState; // 1 log
    state = unlockPremiumCosmeticTrack(state, 1401).updatedState; // 2 logs

    for (let tier = 1; tier <= 10; tier += 1) {
      state = claimBattlePassTierReward(state, tier, 'free', 1401 + tier).updatedState;
    }

    expect(state.recentLogs).toHaveLength(MAX_COSMETIC_LOG_ENTRIES);
    expect(state.recentLogs[0].year).toBe(1411);
    expect(state.recentLogs[0].titleEn).toContain('Tier 10');
  });

  it('10. guards safely against NaN, Infinity, negative, and empty inputs without throwing or corrupting state', () => {
    expect(getBattlePassTierFromXp(Number.NaN)).toBe(0);
    expect(getBattlePassTierFromXp(Number.POSITIVE_INFINITY)).toBe(0);
    expect(getBattlePassTierFromXp(Number.NEGATIVE_INFINITY)).toBe(0);
    expect(getBattlePassTierFromXp(-250)).toBe(0);

    const initial = createInitialCosmeticBattlePassState();

    const nanXp = addBattlePassXp(initial, Number.NaN, Number.NaN);
    expect(nanXp.xpAdded).toBe(0);
    expect(nanXp.updatedState.battlePassXp).toBe(0);

    const infXp = addBattlePassXp(initial, Number.POSITIVE_INFINITY, -10);
    expect(infXp.xpAdded).toBe(0);

    const negXp = addBattlePassXp(initial, -100, 1000);
    expect(negXp.xpAdded).toBe(0);

    const emptyPurchase = purchaseCosmeticItem(initial, '', 1000);
    expect(emptyPurchase.success).toBe(false);

    const badTierClaim = claimBattlePassTierReward(initial, Number.NaN, 'free', 1000);
    expect(badTierClaim.success).toBe(false);

    const badEquip = equipCosmeticItem(initial, '', 'architecture_skin');
    expect(badEquip.success).toBe(false);

    // Corrupted state fields are sanitized gracefully
    const corruptedSummary = evaluateCosmeticBattlePassSummary({
      ...initial,
      stardustBalance: Number.NaN,
      battlePassXp: Number.NEGATIVE_INFINITY,
      seasonNumber: -5,
    });
    expect(corruptedSummary.currentTier).toBe(0);
    expect(corruptedSummary.xpIntoCurrentTier).toBe(0);
    expect(corruptedSummary.payToWinPowerDelta).toBe(0);
  });
});
