import { describe, expect, it, vi } from 'vitest';
import {
  buildDeterministicOrderId,
  detectActiveGatewayConfig,
  executeMonetizationRequest,
  getGatewayStatusLabel,
  resolveStoreSku,
  type GatewayConfig,
  type MonetizationBridgeHost,
} from '../monetizationGateway';
import { SHOP_CATALOG, type ShopCatalogItem } from '../monetizationShopEngine';

function getCatalogItem(id: string): ShopCatalogItem {
  const found = SHOP_CATALOG.find((item) => item.id === id);
  if (!found) {
    throw new Error(`Missing test catalog item: ${id}`);
  }
  return found;
}

const FIXED_NOW_MS = 1_760_000_000_000;

describe('monetizationGateway', () => {
  it('1. detectActiveGatewayConfig defaults to sandbox when no bridges exist', () => {
    expect(detectActiveGatewayConfig()).toEqual({
      paymentProvider: 'sandbox',
      adProvider: 'sandbox',
      tapsellZoneId: 'takvin_rewarded_default',
      sandboxDelayMs: 0,
    });
    expect(detectActiveGatewayConfig(null)).toEqual({
      paymentProvider: 'sandbox',
      adProvider: 'sandbox',
      tapsellZoneId: 'takvin_rewarded_default',
      sandboxDelayMs: 0,
    });
    expect(detectActiveGatewayConfig({})).toEqual({
      paymentProvider: 'sandbox',
      adProvider: 'sandbox',
      tapsellZoneId: 'takvin_rewarded_default',
      sandboxDelayMs: 0,
    });
  });

  it('2. detectActiveGatewayConfig auto-detects cafebazaar+tapsell, myket, zarinpal, and crazygames', () => {
    const bazaarAndTapsellHost: MonetizationBridgeHost = {
      cafebazaar: { purchaseSku: vi.fn() },
      myket: { purchaseSku: vi.fn() },
      zarinpal: { startCheckout: vi.fn() },
      tapsell: { showRewardedAd: vi.fn() },
      crazygames: { showRewardedAd: vi.fn() },
    };
    const bazaarConfig = detectActiveGatewayConfig(bazaarAndTapsellHost);
    expect(bazaarConfig.paymentProvider).toBe('cafebazaar');
    expect(bazaarConfig.adProvider).toBe('tapsell');

    const myketConfig = detectActiveGatewayConfig({
      myket: { purchaseSku: vi.fn() },
      crazygames: { showRewardedAd: vi.fn() },
    });
    expect(myketConfig.paymentProvider).toBe('myket');
    expect(myketConfig.adProvider).toBe('crazygames');

    const zarinpalConfig = detectActiveGatewayConfig({
      zarinpal: { startCheckout: vi.fn() },
    });
    expect(zarinpalConfig.paymentProvider).toBe('zarinpal');
    expect(zarinpalConfig.adProvider).toBe('sandbox');
  });

  it('3. resolveStoreSku produces deterministic store-safe SKUs per provider and sanitizes strange characters', () => {
    expect(resolveStoreSku('pack_diamonds_starter', 'cafebazaar')).toBe(
      'takvin_iap_pack_diamonds_starter',
    );
    expect(resolveStoreSku('pack_diamonds_starter', 'myket')).toBe(
      'takvin_iap_pack_diamonds_starter',
    );
    expect(resolveStoreSku('pass_cosmic_monthly', 'zarinpal')).toBe(
      'takvin_web_pass_cosmic_monthly',
    );
    expect(resolveStoreSku('unlock_full_architect', 'sandbox')).toBe(
      'sandbox_unlock_full_architect',
    );
    expect(resolveStoreSku('  Weird!! Item@Name#2026  ', 'cafebazaar')).toBe(
      'takvin_iap_weird_item_name_2026',
    );
    expect(resolveStoreSku('   ', 'zarinpal')).toBe(
      'takvin_web_unknown_item',
    );
  });

  it('4. executeMonetizationRequest resolves diamonds items immediately with mode in_game_currency', async () => {
    const diamondItem = getCatalogItem('cosmetic_obsidian_planet');
    const config: GatewayConfig = {
      paymentProvider: 'cafebazaar',
      adProvider: 'tapsell',
      tapsellZoneId: 'zone_1',
      sandboxDelayMs: 0,
    };

    const result = await executeMonetizationRequest({
      item: diamondItem,
      config,
      nowMs: FIXED_NOW_MS,
      sequence: 4,
    });

    expect(result.ok).toBe(true);
    expect(result.mode).toBe('in_game_currency');
    expect(result.sku).toBe('sandbox_cosmetic_obsidian_planet');
    expect(result.transactionId).toBe(
      `gem_ord_cosmetic_obsidian_planet_${FIXED_NOW_MS}_4`,
    );
  });

  it('5. executeMonetizationRequest succeeds in sandbox mode for both free_ad and real_money items', async () => {
    const adItem = getCatalogItem('ad_dao_insight');
    const paidItem = getCatalogItem('pass_cosmic_monthly');
    const sandboxConfig = detectActiveGatewayConfig(null);

    const adResult = await executeMonetizationRequest({
      item: adItem,
      config: sandboxConfig,
      nowMs: FIXED_NOW_MS,
      sequence: 1,
    });
    expect(adResult).toEqual({
      ok: true,
      provider: 'sandbox',
      transactionId: `ad_sbx_ord_ad_dao_insight_${FIXED_NOW_MS}_1`,
      sku: 'sandbox_ad_dao_insight',
      mode: 'sandbox',
    });

    const paidResult = await executeMonetizationRequest({
      item: paidItem,
      config: sandboxConfig,
      nowMs: FIXED_NOW_MS,
      sequence: 2,
    });
    expect(paidResult).toEqual({
      ok: true,
      provider: 'sandbox',
      transactionId: `pay_sbx_ord_pass_cosmic_monthly_${FIXED_NOW_MS}_2`,
      sku: 'sandbox_pass_cosmic_monthly',
      mode: 'sandbox',
    });
  });

  it('6. executeMonetizationRequest invokes cafebazaar and myket IAP bridges with exact SKU and returns purchaseToken', async () => {
    const paidItem = getCatalogItem('pack_diamonds_architect');
    const bazaarPurchaseSku = vi.fn().mockResolvedValue({
      ok: true,
      purchaseToken: 'bazaar_tok_9911',
    });
    const myketPurchaseSku = vi.fn().mockResolvedValue({
      ok: true,
      purchaseToken: 'myket_tok_7722',
    });

    const bazaarRes = await executeMonetizationRequest({
      item: paidItem,
      config: {
        paymentProvider: 'cafebazaar',
        adProvider: 'sandbox',
        tapsellZoneId: 'z1',
        sandboxDelayMs: 0,
      },
      host: { cafebazaar: { purchaseSku: bazaarPurchaseSku } },
      nowMs: FIXED_NOW_MS,
      sequence: 3,
    });

    expect(bazaarPurchaseSku).toHaveBeenCalledTimes(1);
    expect(bazaarPurchaseSku).toHaveBeenCalledWith(
      'takvin_iap_pack_diamonds_architect',
      JSON.stringify({
        orderId: `ord_pack_diamonds_architect_${FIXED_NOW_MS}_3`,
        itemId: 'pack_diamonds_architect',
        nowMs: FIXED_NOW_MS,
      }),
    );
    expect(bazaarRes).toEqual({
      ok: true,
      provider: 'cafebazaar',
      transactionId: 'bazaar_tok_9911',
      sku: 'takvin_iap_pack_diamonds_architect',
      mode: 'iap',
    });

    const myketRes = await executeMonetizationRequest({
      item: paidItem,
      config: {
        paymentProvider: 'myket',
        adProvider: 'sandbox',
        tapsellZoneId: 'z1',
        sandboxDelayMs: 0,
      },
      host: { myket: { purchaseSku: myketPurchaseSku } },
      nowMs: FIXED_NOW_MS,
      sequence: 4,
    });

    expect(myketPurchaseSku).toHaveBeenCalledTimes(1);
    expect(myketPurchaseSku.mock.calls[0]?.[0]).toBe(
      'takvin_iap_pack_diamonds_architect',
    );
    expect(myketRes).toEqual({
      ok: true,
      provider: 'myket',
      transactionId: 'myket_tok_7722',
      sku: 'takvin_iap_pack_diamonds_architect',
      mode: 'iap',
    });
  });

  it('7. executeMonetizationRequest invokes zarinpal checkout with exact amountToman and handles user cancellation cleanly', async () => {
    const paidItem = getCatalogItem('unlock_full_architect');
    const startCheckoutSuccess = vi.fn().mockResolvedValue({
      ok: true,
      authority: 'A00000000000000000000000000492184',
    });

    const okRes = await executeMonetizationRequest({
      item: paidItem,
      config: {
        paymentProvider: 'zarinpal',
        adProvider: 'sandbox',
        tapsellZoneId: 'z1',
        sandboxDelayMs: 0,
      },
      host: { zarinpal: { startCheckout: startCheckoutSuccess } },
      nowMs: FIXED_NOW_MS,
      sequence: 7,
    });

    expect(startCheckoutSuccess).toHaveBeenCalledWith({
      sku: 'takvin_web_unlock_full_architect',
      amountToman: 149000,
      description: paidItem.titleFa,
      orderId: `ord_unlock_full_architect_${FIXED_NOW_MS}_7`,
    });
    expect(okRes).toEqual({
      ok: true,
      provider: 'zarinpal',
      transactionId: 'A00000000000000000000000000492184',
      sku: 'takvin_web_unlock_full_architect',
      mode: 'web_checkout',
    });

    const startCheckoutCancelled = vi.fn().mockResolvedValue({
      ok: false,
      errorCode: 'user_cancelled',
    });
    const cancelRes = await executeMonetizationRequest({
      item: paidItem,
      config: {
        paymentProvider: 'zarinpal',
        adProvider: 'sandbox',
        tapsellZoneId: 'z1',
        sandboxDelayMs: 0,
      },
      host: { zarinpal: { startCheckout: startCheckoutCancelled } },
      nowMs: FIXED_NOW_MS,
    });

    expect(cancelRes).toEqual({
      ok: false,
      provider: 'zarinpal',
      transactionId: '',
      sku: 'takvin_web_unlock_full_architect',
      mode: 'web_checkout',
      errorCode: 'user_cancelled',
    });
  });

  it('8. executeMonetizationRequest invokes tapsell and crazygames rewarded ad bridges and rejects early ad dismissal', async () => {
    const adItem = getCatalogItem('ad_energy_refill');
    const tapsellShow = vi.fn().mockResolvedValue({
      completed: true,
      rewardToken: 'tapsell_rw_55',
    });

    const tapsellRes = await executeMonetizationRequest({
      item: adItem,
      config: {
        paymentProvider: 'sandbox',
        adProvider: 'tapsell',
        tapsellZoneId: 'zone_energy_01',
        sandboxDelayMs: 0,
      },
      host: { tapsell: { showRewardedAd: tapsellShow } },
      nowMs: FIXED_NOW_MS,
    });

    expect(tapsellShow).toHaveBeenCalledWith('zone_energy_01');
    expect(tapsellRes).toEqual({
      ok: true,
      provider: 'tapsell',
      transactionId: 'tapsell_rw_55',
      sku: 'sandbox_ad_energy_refill',
      mode: 'rewarded_ad',
    });

    const crazyShowCompleted = vi.fn().mockResolvedValue({ completed: true });
    const crazyOkRes = await executeMonetizationRequest({
      item: adItem,
      config: {
        paymentProvider: 'sandbox',
        adProvider: 'crazygames',
        tapsellZoneId: 'z1',
        sandboxDelayMs: 0,
      },
      host: { crazygames: { showRewardedAd: crazyShowCompleted } },
      nowMs: FIXED_NOW_MS,
      sequence: 9,
    });
    expect(crazyOkRes.ok).toBe(true);
    expect(crazyOkRes.provider).toBe('crazygames');
    expect(crazyOkRes.mode).toBe('rewarded_ad');

    const crazyShowDismissed = vi.fn().mockResolvedValue({ completed: false });
    const crazyFailRes = await executeMonetizationRequest({
      item: adItem,
      config: {
        paymentProvider: 'sandbox',
        adProvider: 'crazygames',
        tapsellZoneId: 'z1',
        sandboxDelayMs: 0,
      },
      host: { crazygames: { showRewardedAd: crazyShowDismissed } },
      nowMs: FIXED_NOW_MS,
    });
    expect(crazyFailRes).toEqual({
      ok: false,
      provider: 'crazygames',
      transactionId: '',
      sku: 'sandbox_ad_energy_refill',
      mode: 'rewarded_ad',
      errorCode: 'ad_not_completed',
    });
  });

  it('9. Missing bridges return bridge_unavailable and thrown SDK errors are caught safely as gateway_error', async () => {
    const paidItem = getCatalogItem('pack_diamonds_starter');
    const adItem = getCatalogItem('ad_gold_treasury');

    const missingPaymentRes = await executeMonetizationRequest({
      item: paidItem,
      config: {
        paymentProvider: 'cafebazaar',
        adProvider: 'sandbox',
        tapsellZoneId: 'z1',
        sandboxDelayMs: 0,
      },
      host: {},
      nowMs: FIXED_NOW_MS,
    });
    expect(missingPaymentRes.ok).toBe(false);
    expect(missingPaymentRes.errorCode).toBe('bridge_unavailable');

    const missingAdRes = await executeMonetizationRequest({
      item: adItem,
      config: {
        paymentProvider: 'sandbox',
        adProvider: 'tapsell',
        tapsellZoneId: 'z1',
        sandboxDelayMs: 0,
      },
      host: null,
      nowMs: FIXED_NOW_MS,
    });
    expect(missingAdRes.ok).toBe(false);
    expect(missingAdRes.errorCode).toBe('bridge_unavailable');

    const thrownPaymentRes = await executeMonetizationRequest({
      item: paidItem,
      config: {
        paymentProvider: 'myket',
        adProvider: 'sandbox',
        tapsellZoneId: 'z1',
        sandboxDelayMs: 0,
      },
      host: {
        myket: {
          purchaseSku: vi.fn().mockRejectedValue(new Error('SDK crash')),
        },
      },
      nowMs: FIXED_NOW_MS,
    });
    expect(thrownPaymentRes.ok).toBe(false);
    expect(thrownPaymentRes.errorCode).toBe('gateway_error');

    const thrownAdRes = await executeMonetizationRequest({
      item: adItem,
      config: {
        paymentProvider: 'sandbox',
        adProvider: 'tapsell',
        tapsellZoneId: 'z1',
        sandboxDelayMs: 0,
      },
      host: {
        tapsell: {
          showRewardedAd: vi.fn().mockRejectedValue(new Error('Network down')),
        },
      },
      nowMs: FIXED_NOW_MS,
    });
    expect(thrownAdRes.ok).toBe(false);
    expect(thrownAdRes.errorCode).toBe('gateway_error');
  });

  it('10. getGatewayStatusLabel returns pure English and non-empty Persian, and buildDeterministicOrderId guards NaN/negative inputs', () => {
    const configs: GatewayConfig[] = [
      {
        paymentProvider: 'sandbox',
        adProvider: 'sandbox',
        tapsellZoneId: 'z1',
        sandboxDelayMs: 0,
      },
      {
        paymentProvider: 'cafebazaar',
        adProvider: 'tapsell',
        tapsellZoneId: 'z1',
        sandboxDelayMs: 0,
      },
      {
        paymentProvider: 'myket',
        adProvider: 'crazygames',
        tapsellZoneId: 'z1',
        sandboxDelayMs: 0,
      },
      {
        paymentProvider: 'zarinpal',
        adProvider: 'sandbox',
        tapsellZoneId: 'z1',
        sandboxDelayMs: 0,
      },
    ];

    const persianRegex = /[\u0600-\u06FF]/;
    for (const cfg of configs) {
      const en = getGatewayStatusLabel(cfg, 'en');
      const fa = getGatewayStatusLabel(cfg, 'fa');
      expect(en.trim().length).toBeGreaterThan(0);
      expect(persianRegex.test(en)).toBe(false);
      expect(fa.trim().length).toBeGreaterThan(0);
      expect(persianRegex.test(fa)).toBe(true);
    }

    expect(buildDeterministicOrderId('pack_diamonds_starter', Number.NaN, -5)).toBe(
      'ord_pack_diamonds_starter_0_1',
    );
    expect(
      buildDeterministicOrderId('pack_diamonds_starter', Number.POSITIVE_INFINITY, 0),
    ).toBe('ord_pack_diamonds_starter_0_1');
    expect(buildDeterministicOrderId('  ', -100, Number.NaN)).toBe(
      'ord_item_0_1',
    );
    expect(buildDeterministicOrderId('pass_cosmic_monthly', 123456.9, 5.7)).toBe(
      'ord_pass_cosmic_monthly_123456_5',
    );
  });
});
