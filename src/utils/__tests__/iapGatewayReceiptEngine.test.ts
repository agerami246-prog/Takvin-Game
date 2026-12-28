import { describe, expect, it } from 'vitest';
import {
  computeReceiptIntegrityHash,
  createWebSandboxBillingAdapter,
  DEFAULT_IAP_LEDGER_STATE,
  formatIapPriceFa,
  IAP_STORE_CATALOG,
  loadIapLedgerState,
  sanitizeIapLedgerState,
  validateAndApplyPurchaseReceipt,
  type PurchaseReceiptPayload,
} from '../iapGatewayReceiptEngine';

describe('iapGatewayReceiptEngine (Phase 34)', () => {
  it('exposes fair, transparent catalog with starter packs, crystal bundles, and Phase 32 SKUs', () => {
    const starterPacks = IAP_STORE_CATALOG.filter((item) => item.kind === 'starter_pack');
    const crystalBundles = IAP_STORE_CATALOG.filter((item) => item.kind === 'crystal_bundle');
    const masterSub = IAP_STORE_CATALOG.find(
      (item) => item.sku === 'sku_master_architect_monthly',
    );
    const premiumPass = IAP_STORE_CATALOG.find(
      (item) => item.sku === 'sku_season1_premium_pass',
    );

    expect(starterPacks).toHaveLength(2);
    expect(starterPacks.every((pack) => pack.oneTimeOnly === true)).toBe(true);
    expect(crystalBundles).toHaveLength(2);
    expect(masterSub?.grantsMasterSub).toBe(true);
    expect(premiumPass?.grantsPremiumPass).toBe(true);
    expect(IAP_STORE_CATALOG.every((item) => item.isFairMonetization === true)).toBe(true);
  });

  it('computes deterministic receipt integrity hashes and guards non-finite timestamps', () => {
    const hashA = computeReceiptIntegrityHash({
      receiptId: 'rcpt_test_0001',
      sku: 'sku_starter_architect',
      provider: 'cafebazaar',
      purchaseToken: 'tok_bazaar_1234567890abcd',
      timestampMs: 1_750_000_000_000,
    });
    const hashB = computeReceiptIntegrityHash({
      receiptId: 'rcpt_test_0001',
      sku: 'sku_starter_architect',
      provider: 'cafebazaar',
      purchaseToken: 'tok_bazaar_1234567890abcd',
      timestampMs: 1_750_000_000_000,
    });
    const hashDifferentSku = computeReceiptIntegrityHash({
      receiptId: 'rcpt_test_0001',
      sku: 'sku_starter_galactic',
      provider: 'cafebazaar',
      purchaseToken: 'tok_bazaar_1234567890abcd',
      timestampMs: 1_750_000_000_000,
    });
    const hashNanTs = computeReceiptIntegrityHash({
      receiptId: 'rcpt_test_0001',
      sku: 'sku_starter_architect',
      provider: 'cafebazaar',
      purchaseToken: 'tok_bazaar_1234567890abcd',
      timestampMs: Number.NaN,
    });

    expect(hashA).toBe(hashB);
    expect(hashA).not.toBe(hashDifferentSku);
    expect(hashNanTs.startsWith('rcpt_v2_')).toBe(true);
  });

  it('validates and applies genuine receipts, prevents replay, and blocks repeat one-time starter packs', () => {
    const nowMs = 1_750_000_100_000;
    const makeReceipt = (
      receiptId: string,
      sku: string,
      provider: PurchaseReceiptPayload['provider'] = 'cafebazaar',
    ): PurchaseReceiptPayload => {
      const purchaseToken = `tok_${provider}_${receiptId}_verified9999`;
      const signatureHash = computeReceiptIntegrityHash({
        receiptId,
        sku,
        provider,
        purchaseToken,
        timestampMs: nowMs,
      });
      return {
        receiptId,
        sku,
        provider,
        purchaseToken,
        timestampMs: nowMs,
        signatureHash,
      };
    };

    const starterReceipt = makeReceipt('rcpt_starter_01', 'sku_starter_architect', 'cafebazaar');
    const firstResult = validateAndApplyPurchaseReceipt({
      receipt: starterReceipt,
      ledger: DEFAULT_IAP_LEDGER_STATE,
      nowMs,
    });

    expect(firstResult.ok).toBe(true);
    expect(firstResult.crystalsAwarded).toBe(300);
    expect(firstResult.unlockMasterSub).toBe(false);
    expect(firstResult.unlockPremiumPass).toBe(false);
    expect(firstResult.nextLedger.processedReceiptIds).toContain('rcpt_starter_01');
    expect(firstResult.nextLedger.purchasedOneTimeSkus).toContain('sku_starter_architect');

    // Replay same receiptId -> blocked
    const replayResult = validateAndApplyPurchaseReceipt({
      receipt: starterReceipt,
      ledger: firstResult.nextLedger,
      nowMs,
    });
    expect(replayResult.ok).toBe(false);
    expect(replayResult.crystalsAwarded).toBe(0);

    // Second distinct receipt for same oneTimeOnly starter pack -> blocked
    const duplicateStarter = makeReceipt('rcpt_starter_02', 'sku_starter_architect', 'myket');
    const oneTimeBlocked = validateAndApplyPurchaseReceipt({
      receipt: duplicateStarter,
      ledger: firstResult.nextLedger,
      nowMs,
    });
    expect(oneTimeBlocked.ok).toBe(false);
    expect(oneTimeBlocked.crystalsAwarded).toBe(0);

    // Phase 32 subscription & premium pass receipts unlock their respective flags
    const subReceipt = makeReceipt('rcpt_sub_01', 'sku_master_architect_monthly', 'myket');
    const subResult = validateAndApplyPurchaseReceipt({
      receipt: subReceipt,
      ledger: firstResult.nextLedger,
      nowMs,
    });
    expect(subResult.ok).toBe(true);
    expect(subResult.unlockMasterSub).toBe(true);
    expect(subResult.unlockPremiumPass).toBe(false);
    expect(subResult.nextLedger.preferredProvider).toBe('myket');

    const passReceipt = makeReceipt('rcpt_pass_01', 'sku_season1_premium_pass', 'google_play');
    const passResult = validateAndApplyPurchaseReceipt({
      receipt: passReceipt,
      ledger: subResult.nextLedger,
      nowMs,
    });
    expect(passResult.ok).toBe(true);
    expect(passResult.unlockPremiumPass).toBe(true);
    expect(passResult.nextLedger.preferredProvider).toBe('google_play');
  });

  it('blocks malformed tokens, tampered signatures, non-finite timestamps, and future-skewed receipts', () => {
    const nowMs = 1_750_000_500_000;
    const validToken = 'tok_valid_purchase_token_123456';
    const validSig = computeReceiptIntegrityHash({
      receiptId: 'rcpt_good_100',
      sku: 'sku_crystals_pouch',
      provider: 'cafebazaar',
      purchaseToken: validToken,
      timestampMs: nowMs,
    });

    const badTokenRes = validateAndApplyPurchaseReceipt({
      receipt: {
        receiptId: 'rcpt_good_100',
        sku: 'sku_crystals_pouch',
        provider: 'cafebazaar',
        purchaseToken: 'short',
        timestampMs: nowMs,
        signatureHash: validSig,
      },
      ledger: DEFAULT_IAP_LEDGER_STATE,
      nowMs,
    });
    expect(badTokenRes.ok).toBe(false);

    const badSigRes = validateAndApplyPurchaseReceipt({
      receipt: {
        receiptId: 'rcpt_good_100',
        sku: 'sku_crystals_pouch',
        provider: 'cafebazaar',
        purchaseToken: validToken,
        timestampMs: nowMs,
        signatureHash: 'rcpt_v2_tampered_signature',
      },
      ledger: DEFAULT_IAP_LEDGER_STATE,
      nowMs,
    });
    expect(badSigRes.ok).toBe(false);

    const nanTsRes = validateAndApplyPurchaseReceipt({
      receipt: {
        receiptId: 'rcpt_good_100',
        sku: 'sku_crystals_pouch',
        provider: 'cafebazaar',
        purchaseToken: validToken,
        timestampMs: Number.POSITIVE_INFINITY,
        signatureHash: validSig,
      },
      ledger: DEFAULT_IAP_LEDGER_STATE,
      nowMs,
    });
    expect(nanTsRes.ok).toBe(false);

    const futureTs = nowMs + 10 * 60 * 1000;
    const futureSig = computeReceiptIntegrityHash({
      receiptId: 'rcpt_future_101',
      sku: 'sku_crystals_pouch',
      provider: 'cafebazaar',
      purchaseToken: validToken,
      timestampMs: futureTs,
    });
    const futureRes = validateAndApplyPurchaseReceipt({
      receipt: {
        receiptId: 'rcpt_future_101',
        sku: 'sku_crystals_pouch',
        provider: 'cafebazaar',
        purchaseToken: validToken,
        timestampMs: futureTs,
        signatureHash: futureSig,
      },
      ledger: DEFAULT_IAP_LEDGER_STATE,
      nowMs,
    });
    expect(futureRes.ok).toBe(false);
  });

  it('produces valid sandbox receipts via BillingGatewayAdapter and formats Toman vs USD cleanly', async () => {
    const fixedNow = 1_750_001_000_000;
    const adapter = createWebSandboxBillingAdapter({
      delayMs: 0,
      nowProvider: () => fixedNow,
    });

    const response = await adapter.purchaseSku('sku_crystals_chest', 'google_play');
    expect(response.cancelled).toBe(false);
    expect(response.receipt).toBeDefined();

    const applied = validateAndApplyPurchaseReceipt({
      receipt: response.receipt!,
      ledger: DEFAULT_IAP_LEDGER_STATE,
      nowMs: fixedNow,
    });
    expect(applied.ok).toBe(true);
    expect(applied.crystalsAwarded).toBe(1000);

    const cancelled = await adapter.purchaseSku('sku_does_not_exist', 'cafebazaar');
    expect(cancelled.cancelled).toBe(true);
    expect(cancelled.receipt).toBeUndefined();

    const pouch = IAP_STORE_CATALOG.find((item) => item.sku === 'sku_crystals_pouch')!;
    expect(formatIapPriceFa(pouch, 'cafebazaar')).toContain('تومان');
    expect(formatIapPriceFa(pouch, 'myket')).toContain('تومان');
    expect(formatIapPriceFa(pouch, 'google_play')).toBe('$1.49');

    // SSR-safe load & sanitize
    expect(loadIapLedgerState().preferredProvider).toBe('cafebazaar');
    expect(sanitizeIapLedgerState(null)).toEqual({
      processedReceiptIds: [],
      purchasedOneTimeSkus: [],
      preferredProvider: 'cafebazaar',
    });
  });
});
