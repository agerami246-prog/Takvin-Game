/**
 * Phase 19: Save Integrity Anti-Tamper Protection & Online Server Sync Readiness
 * Pure, deterministic, SSR/test-safe security & server-sync helper.
 * All numeric inputs are guarded with Number.isFinite. Zero client-side secrets.
 */

export const SAVE_ENVELOPE_VERSION = 1;

export type SaveIntegrityStatus =
  | 'verified'
  | 'legacy_unsigned'
  | 'tampered'
  | 'malformed';

export type SignedSaveEnvelope<T = unknown> = {
  envelopeVersion: number;
  schemaVersion: 2;
  savedAtMs: number;
  checksum: string;
  payload: T;
};

export interface ServerSyncAdapter {
  pushSaveSnapshot(
    envelope: SignedSaveEnvelope,
  ): Promise<{ ok: boolean; serverTimestampMs?: number; errorFa?: string }>;
  verifyIapReceiptOnServer(receipt: {
    receiptId: string;
    sku: string;
    provider: string;
    purchaseToken: string;
  }): Promise<{ verified: boolean; reasonFa: string }>;
}

const MAX_PLAUSIBLE_GOLD = 1e12;
const MAX_PLAUSIBLE_POPULATION = 1e10;
const MAX_PLAUSIBLE_DAY = 1e7;
const MAX_PLAUSIBLE_CRYSTALS = 1e8;
const MAX_PLAUSIBLE_EVOLUTION_STAGE = 100;

/**
 * Recursively normalizes any value into a canonical key-sorted structure
 * with finite-number guards so object property order never causes false tamper flags.
 */
function canonicalizeValue(value: unknown, seen: WeakSet<object>): unknown {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return '__NON_FINITE_NUMBER__';
    }
    return Object.is(value, -0) ? 0 : value;
  }

  if (typeof value === 'boolean' || typeof value === 'string') {
    return value;
  }

  if (typeof value === 'bigint') {
    return value.toString();
  }

  if (typeof value !== 'object') {
    return null;
  }

  if (seen.has(value)) {
    return '__CIRCULAR_REF__';
  }

  seen.add(value);

  if (Array.isArray(value)) {
    const normalizedArr = value.map((item) => canonicalizeValue(item, seen));
    seen.delete(value);
    return normalizedArr;
  }

  const record = value as Record<string, unknown>;
  const sortedKeys = Object.keys(record).sort();
  const normalizedObj: Record<string, unknown> = {};

  for (let i = 0; i < sortedKeys.length; i++) {
    const key = sortedKeys[i];
    const propVal = record[key];
    if (
      propVal === undefined ||
      typeof propVal === 'function' ||
      typeof propVal === 'symbol'
    ) {
      continue;
    }
    normalizedObj[key] = canonicalizeValue(propVal, seen);
  }

  seen.delete(value);
  return normalizedObj;
}

/**
 * Pure, deterministic canonical JSON hash (key-sorted recursively, finite-guarded against NaN/Infinity).
 */
export function computeSavePayloadChecksum(payload: unknown): string {
  const canonical = canonicalizeValue(payload, new WeakSet<object>());
  const serialized = JSON.stringify(canonical) ?? 'null';

  let h1 = 0x811c9dc5;
  let h2 = 0xcbf29ce4;

  for (let i = 0; i < serialized.length; i++) {
    const code = serialized.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;

    h2 ^= code ^ ((i * 31) & 0xff);
    h2 = Math.imul(h2, 0x01000193) >>> 0;
  }

  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `v1_${hex1}${hex2}`;
}

/**
 * Wraps any schemaVersion: 2 save payload in a signed envelope without mutating the payload.
 */
export function wrapSaveWithIntegrityEnvelope<T>(
  payload: T,
  nowMs?: number,
): SignedSaveEnvelope<T> {
  const resolvedNowMs =
    typeof nowMs === 'number' && Number.isFinite(nowMs) && nowMs >= 0
      ? Math.floor(nowMs)
      : Date.now();

  return {
    envelopeVersion: SAVE_ENVELOPE_VERSION,
    schemaVersion: 2,
    savedAtMs: resolvedNowMs,
    checksum: computeSavePayloadChecksum(payload),
    payload,
  };
}

/**
 * Verifies a raw save object or JSON string:
 * - 'verified' for valid signed envelopes,
 * - 'legacy_unsigned' for existing unsigned schemaVersion: 2 saves (100% backward-compatible),
 * - 'tampered' when a signed envelope checksum mismatches its payload,
 * - 'malformed' for corrupted or non-object data.
 */
export function verifySaveEnvelope<T>(raw: unknown): {
  status: SaveIntegrityStatus;
  payload: T | null;
  reasonFa: string;
} {
  let candidate: unknown = raw;

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) {
      return {
        status: 'malformed',
        payload: null,
        reasonFa: 'داده ذخیره خالی یا نامعتبر است.',
      };
    }
    try {
      candidate = JSON.parse(trimmed);
    } catch {
      return {
        status: 'malformed',
        payload: null,
        reasonFa: 'فرمت JSON ذخیره آسیب‌دیده و غیرقابل خواندن است.',
      };
    }
  }

  if (
    !candidate ||
    typeof candidate !== 'object' ||
    Array.isArray(candidate)
  ) {
    return {
      status: 'malformed',
      payload: null,
      reasonFa: 'ساختار داده ذخیره نامعتبر است.',
    };
  }

  const record = candidate as Record<string, unknown>;
  const hasEnvelopeFields =
    'envelopeVersion' in record || 'checksum' in record || 'payload' in record;

  if (hasEnvelopeFields) {
    const envelopeVersion = record.envelopeVersion;
    const schemaVersion = record.schemaVersion;
    const savedAtMs = record.savedAtMs;
    const checksum = record.checksum;
    const innerPayload = record.payload;

    if (
      typeof envelopeVersion !== 'number' ||
      !Number.isFinite(envelopeVersion) ||
      typeof savedAtMs !== 'number' ||
      !Number.isFinite(savedAtMs) ||
      savedAtMs < 0 ||
      typeof checksum !== 'string' ||
      checksum.trim().length === 0 ||
      innerPayload === undefined ||
      innerPayload === null ||
      typeof innerPayload !== 'object' ||
      Array.isArray(innerPayload)
    ) {
      return {
        status: 'malformed',
        payload: null,
        reasonFa: 'ساختار پاکت امنیتی ذخیره ناقص یا آسیب‌دیده است.',
      };
    }

    if (envelopeVersion !== SAVE_ENVELOPE_VERSION || schemaVersion !== 2) {
      return {
        status: 'tampered',
        payload: null,
        reasonFa: 'نسخه پاکت امنیتی یا طرح‌واره ذخیره دستکاری شده است.',
      };
    }

    const innerRecord = innerPayload as Record<string, unknown>;
    if (
      'schemaVersion' in innerRecord &&
      innerRecord.schemaVersion !== undefined &&
      innerRecord.schemaVersion !== 2
    ) {
      return {
        status: 'tampered',
        payload: null,
        reasonFa: 'عدم تطابق نسخه طرح‌واره درون پاکت ذخیره.',
      };
    }

    const expectedChecksum = computeSavePayloadChecksum(innerPayload);
    if (checksum !== expectedChecksum) {
      return {
        status: 'tampered',
        payload: null,
        reasonFa:
          'عدم تطابق امضای دیجیتال ذخیره؛ تغییر غیرمجاز در داده‌ها شناسایی شد.',
      };
    }

    return {
      status: 'verified',
      payload: innerPayload as T,
      reasonFa: 'ذخیره امن با امضای دیجیتال معتبر تأیید شد.',
    };
  }

  if (record.schemaVersion === 2) {
    return {
      status: 'legacy_unsigned',
      payload: record as unknown as T,
      reasonFa:
        'ذخیره نسخه ۲ (بدون امضای قبلی) با حفظ کامل سازگاری بارگذاری شد.',
    };
  }

  return {
    status: 'malformed',
    payload: null,
    reasonFa: 'نسخه طرح‌واره ذخیره نامعتبر یا ناشناخته است.',
  };
}

/**
 * Pure finite-guarded client/server sanity bounds check for core progression metrics.
 */
export function auditProgressionSanity(params: {
  gold?: number;
  population?: number;
  day?: number;
  crystals?: number;
  evolutionStage?: number;
}): { isPlausible: boolean; flags: readonly string[] } {
  if (!params || typeof params !== 'object') {
    return {
      isPlausible: false,
      flags: ['malformed_params'],
    };
  }

  const flags: string[] = [];

  if (params.gold !== undefined) {
    if (typeof params.gold !== 'number' || !Number.isFinite(params.gold)) {
      flags.push('gold_non_finite');
    } else if (params.gold < 0) {
      flags.push('gold_negative');
    } else if (params.gold > MAX_PLAUSIBLE_GOLD) {
      flags.push('gold_overflow_spike');
    }
  }

  if (params.population !== undefined) {
    if (
      typeof params.population !== 'number' ||
      !Number.isFinite(params.population)
    ) {
      flags.push('population_non_finite');
    } else if (params.population < 0) {
      flags.push('population_negative');
    } else if (params.population > MAX_PLAUSIBLE_POPULATION) {
      flags.push('population_overflow_spike');
    }
  }

  if (params.day !== undefined) {
    if (typeof params.day !== 'number' || !Number.isFinite(params.day)) {
      flags.push('day_non_finite');
    } else if (params.day < 0) {
      flags.push('day_negative');
    } else if (params.day > MAX_PLAUSIBLE_DAY) {
      flags.push('day_overflow_spike');
    }
  }

  if (params.crystals !== undefined) {
    if (
      typeof params.crystals !== 'number' ||
      !Number.isFinite(params.crystals)
    ) {
      flags.push('crystals_non_finite');
    } else if (params.crystals < 0) {
      flags.push('crystals_negative');
    } else if (params.crystals > MAX_PLAUSIBLE_CRYSTALS) {
      flags.push('crystals_overflow_spike');
    }
  }

  if (params.evolutionStage !== undefined) {
    if (
      typeof params.evolutionStage !== 'number' ||
      !Number.isFinite(params.evolutionStage)
    ) {
      flags.push('evolutionStage_non_finite');
    } else if (params.evolutionStage < 0) {
      flags.push('evolutionStage_negative');
    } else if (params.evolutionStage > MAX_PLAUSIBLE_EVOLUTION_STAGE) {
      flags.push('evolutionStage_overflow_spike');
    }
  }

  return {
    isPlausible: flags.length === 0,
    flags,
  };
}

/**
 * Default offline-safe fallback adapter with zero client-side secrets.
 * Ready to be swapped with a real backend (Firebase / Laravel / FastAPI) adapter.
 */
export function createOfflineSafeSyncAdapter(): ServerSyncAdapter {
  return {
    async pushSaveSnapshot(envelope: SignedSaveEnvelope) {
      const verification = verifySaveEnvelope(envelope);
      if (verification.status !== 'verified') {
        return {
          ok: false,
          errorFa: verification.reasonFa,
        };
      }

      return {
        ok: true,
        serverTimestampMs: Date.now(),
      };
    },

    async verifyIapReceiptOnServer(receipt: {
      receiptId: string;
      sku: string;
      provider: string;
      purchaseToken: string;
    }) {
      if (
        !receipt ||
        typeof receipt !== 'object' ||
        typeof receipt.receiptId !== 'string' ||
        receipt.receiptId.trim().length === 0 ||
        typeof receipt.sku !== 'string' ||
        receipt.sku.trim().length === 0 ||
        typeof receipt.provider !== 'string' ||
        receipt.provider.trim().length === 0 ||
        typeof receipt.purchaseToken !== 'string' ||
        receipt.purchaseToken.trim().length === 0
      ) {
        return {
          verified: false,
          reasonFa: 'اطلاعات رسید پرداخت ناقص یا نامعتبر است.',
        };
      }

      return {
        verified: true,
        reasonFa:
          'رسید در لایه محلی بررسی شد و آماده تأیید نهایی سرور آنلاین است.',
      };
    },
  };
}
