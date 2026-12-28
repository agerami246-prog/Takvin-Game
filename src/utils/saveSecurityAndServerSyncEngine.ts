/**
 * Phase 19: Save Security, Anti-Tamper Integrity & Online Server Validation Readiness
 * Pure, deterministic client-side integrity verification, anomaly detection, and server-sync packaging.
 * Stores seal strictly in its own localStorage key ('takvin_save_integrity_v1').
 * Zero private server secrets embedded in client code; 100% SSR/test-safe.
 */

export type SaveIntegrityStatus =
  | 'verified'
  | 'unsealed_legacy'
  | 'tamper_detected'
  | 'anomaly_warning';

export interface SaveAuditSnapshotInput {
  schemaVersion: number;
  gold: number;
  energy: number;
  population: number;
  cityLevel: number;
  cosmicShards: number;
  verifiedReceiptsCount: number;
}

export interface SaveIntegritySeal {
  sealVersion: 1;
  payloadHash: string;
  sealedAtIso: string;
  snapshotSummary: SaveAuditSnapshotInput;
}

export interface SaveIntegrityReport {
  status: SaveIntegrityStatus;
  statusLabelFa: string;
  warningsFa: string[];
  lastSealedAtIso: string | null;
  isServerSyncReady: boolean;
}

export interface ServerSyncValidationEnvelope {
  envelopeVersion: 1;
  clientSchemaVersion: number;
  generatedAtIso: string;
  snapshot: SaveAuditSnapshotInput;
  integrityHash: string;
  receiptSignatures: string[];
}

export const SAVE_INTEGRITY_STORAGE_KEY = 'takvin_save_integrity_v1';

const BACKUP_PREFIX = 'TKV19:';

function safeNum(val: unknown, fallback = 0): number {
  return typeof val === 'number' && Number.isFinite(val) ? Math.floor(val) : fallback;
}

export function canonicalizeSnapshot(snapshot: SaveAuditSnapshotInput): SaveAuditSnapshotInput {
  return {
    schemaVersion: safeNum(snapshot?.schemaVersion, 0),
    gold: safeNum(snapshot?.gold, 0),
    energy: safeNum(snapshot?.energy, 0),
    population: safeNum(snapshot?.population, 0),
    cityLevel: safeNum(snapshot?.cityLevel, 1),
    cosmicShards: safeNum(snapshot?.cosmicShards, 0),
    verifiedReceiptsCount: safeNum(snapshot?.verifiedReceiptsCount, 0),
  };
}

/**
 * Computes a deterministic 64-bit dual-pass FNV-1a hex digest over the canonicalized snapshot.
 */
export function computeDeterministicIntegrityHash(snapshot: SaveAuditSnapshotInput): string {
  const c = canonicalizeSnapshot(snapshot);
  const canonicalPayload = [
    `v:${c.schemaVersion}`,
    `g:${c.gold}`,
    `e:${c.energy}`,
    `p:${c.population}`,
    `l:${c.cityLevel}`,
    `s:${c.cosmicShards}`,
    `r:${c.verifiedReceiptsCount}`,
  ].join('|');

  let h1 = 0x811c9dc5;
  let h2 = 0xcbf29ce4;

  for (let i = 0; i < canonicalPayload.length; i++) {
    const code = canonicalPayload.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;

    h2 ^= (code ^ ((i * 31) & 0xff));
    h2 = Math.imul(h2, 0x01000193) >>> 0;
  }

  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${hex1}${hex2}`;
}

/**
 * Purely checks for non-finite values, negative resources, impossible client-edited spikes,
 * or invalid schemaVersion, returning crisp Persian warning strings.
 */
export function auditSaveForAnomalies(snapshot: SaveAuditSnapshotInput): string[] {
  const warnings: string[] = [];

  if (!snapshot || typeof snapshot !== 'object') {
    warnings.push('ساختار داده‌های ذخیره نامعتبر است.');
    return warnings;
  }

  const rawFields: Array<[keyof SaveAuditSnapshotInput, string]> = [
    ['schemaVersion', 'نسخه طرح‌واره'],
    ['gold', 'طلا'],
    ['energy', 'انرژی'],
    ['population', 'جمعیت'],
    ['cityLevel', 'سطح شهر'],
    ['cosmicShards', 'شظیه‌های کیهانی'],
    ['verifiedReceiptsCount', 'تعداد رسیدهای معتبر'],
  ];

  for (const [key, labelFa] of rawFields) {
    const val = snapshot[key];
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      warnings.push(`مقدار غیرعددی یا نامتناهی در فیلد «${labelFa}» شناسایی شد.`);
    }
  }

  if (Number.isFinite(snapshot.schemaVersion) && snapshot.schemaVersion < 1) {
    warnings.push('نسخه طرح‌واره ذخیره نامعتبر یا منقضی است.');
  }

  if (
    (Number.isFinite(snapshot.gold) && snapshot.gold < 0) ||
    (Number.isFinite(snapshot.energy) && snapshot.energy < 0) ||
    (Number.isFinite(snapshot.population) && snapshot.population < 0) ||
    (Number.isFinite(snapshot.cosmicShards) && snapshot.cosmicShards < 0) ||
    (Number.isFinite(snapshot.verifiedReceiptsCount) && snapshot.verifiedReceiptsCount < 0)
  ) {
    warnings.push('مقادیر منفی غیرمجاز در منابع ذخیره شناسایی شد.');
  }

  if (Number.isFinite(snapshot.cityLevel) && (snapshot.cityLevel < 1 || snapshot.cityLevel > 500)) {
    warnings.push('سطح شهر خارج از محدوده مجاز کیهانی (۱ تا ۵۰۰) است.');
  }

  if (Number.isFinite(snapshot.gold) && snapshot.gold > 1e12) {
    warnings.push('جهش غیرطبیعی در مقدار طلا (بیش از حد مجاز 1e12) شناسایی شد.');
  }

  if (Number.isFinite(snapshot.cosmicShards) && snapshot.cosmicShards > 1e7) {
    warnings.push('جهش غیرطبیعی در شظیه‌های کیهانی (بیش از حد مجاز 1e7) شناسایی شد.');
  }

  if (Number.isFinite(snapshot.energy) && snapshot.energy > 1e12) {
    warnings.push('جهش غیرطبیعی در مقدار انرژی شناسایی شد.');
  }

  if (Number.isFinite(snapshot.population) && snapshot.population > 1e10) {
    warnings.push('جهش غیرطبیعی در جمعیت شهر شناسایی شد.');
  }

  return warnings;
}

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // SSR or restricted storage environment
  }
  return null;
}

export function sealLocalSaveSnapshot(
  snapshot: SaveAuditSnapshotInput,
  nowIso: string = new Date().toISOString()
): SaveIntegritySeal {
  const cleanSnapshot = canonicalizeSnapshot(snapshot);
  const seal: SaveIntegritySeal = {
    sealVersion: 1,
    payloadHash: computeDeterministicIntegrityHash(cleanSnapshot),
    sealedAtIso: nowIso,
    snapshotSummary: cleanSnapshot,
  };

  const storage = getSafeLocalStorage();
  if (storage) {
    try {
      storage.setItem(SAVE_INTEGRITY_STORAGE_KEY, JSON.stringify(seal));
    } catch {
      // Ignore quota errors in constrained webviews
    }
  }

  return seal;
}

export function loadSaveIntegritySeal(): SaveIntegritySeal | null {
  const storage = getSafeLocalStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(SAVE_INTEGRITY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SaveIntegritySeal>;
    if (
      parsed &&
      parsed.sealVersion === 1 &&
      typeof parsed.payloadHash === 'string' &&
      typeof parsed.sealedAtIso === 'string' &&
      parsed.snapshotSummary &&
      typeof parsed.snapshotSummary === 'object'
    ) {
      return {
        sealVersion: 1,
        payloadHash: parsed.payloadHash,
        sealedAtIso: parsed.sealedAtIso,
        snapshotSummary: canonicalizeSnapshot(parsed.snapshotSummary as SaveAuditSnapshotInput),
      };
    }
  } catch {
    // Corrupt seal payload
  }
  return null;
}

export function verifyLocalSaveIntegrity(
  currentSnapshot: SaveAuditSnapshotInput
): SaveIntegrityReport {
  const warningsFa = auditSaveForAnomalies(currentSnapshot);
  const existingSeal = loadSaveIntegritySeal();

  if ( existingSeal ) {
    const expectedSealHash = computeDeterministicIntegrityHash(existingSeal.snapshotSummary);
    const currentHash = computeDeterministicIntegrityHash(currentSnapshot);

    // Check if the stored seal itself was tampered with or if current snapshot diverged from sealed state
    if (existingSeal.payloadHash !== expectedSealHash || existingSeal.payloadHash !== currentHash) {
      return {
        status: 'tamper_detected',
        statusLabelFa: '⛔ هشدار دستکاری ذخیره سمت کاربر',
        warningsFa: [
          'عدم تطابق امضای دیجیتال ذخیره با مهر امنیتی ثبت‌شده.',
          ...warningsFa,
        ],
        lastSealedAtIso: existingSeal.sealedAtIso,
        isServerSyncReady: false,
      };
    }
  }

  if (warningsFa.length > 0) {
    return {
      status: 'anomaly_warning',
      statusLabelFa: '⚠ ناهماهنگی آماری در ذخیره',
      warningsFa,
      lastSealedAtIso: existingSeal?.sealedAtIso ?? null,
      isServerSyncReady: false,
    };
  }

  if (!existingSeal) {
    return {
      status: 'unsealed_legacy',
      statusLabelFa: 'ذخیره قدیمی — آماده مهر امنیتی',
      warningsFa: [],
      lastSealedAtIso: null,
      isServerSyncReady: true,
    };
  }

  return {
    status: 'verified',
    statusLabelFa: '✓ سلامت ذخیره تأیید شد',
    warningsFa: [],
    lastSealedAtIso: existingSeal.sealedAtIso,
    isServerSyncReady: true,
  };
}

export function buildServerSyncValidationEnvelope(params: {
  snapshot: SaveAuditSnapshotInput;
  receiptSignatures: readonly string[];
  nowIso?: string;
}): ServerSyncValidationEnvelope {
  const cleanSnapshot = canonicalizeSnapshot(params.snapshot);
  const generatedAtIso = params.nowIso ?? new Date().toISOString();
  const cleanSignatures = Array.isArray(params.receiptSignatures)
    ? params.receiptSignatures.filter((sig): sig is string => typeof sig === 'string' && sig.trim().length > 0)
    : [];

  return {
    envelopeVersion: 1,
    clientSchemaVersion: cleanSnapshot.schemaVersion,
    generatedAtIso,
    snapshot: cleanSnapshot,
    integrityHash: computeDeterministicIntegrityHash(cleanSnapshot),
    receiptSignatures: cleanSignatures,
  };
}

function encodeBase64Safe(str: string): string {
  if (typeof btoa === 'function') {
    return btoa(encodeURIComponent(str));
  }
  return str;
}

function decodeBase64Safe(encoded: string): string {
  if (typeof atob === 'function') {
    return decodeURIComponent(atob(encoded));
  }
  return encoded;
}

export function exportSignedBackupString(snapshot: SaveAuditSnapshotInput): string {
  const cleanSnapshot = canonicalizeSnapshot(snapshot);
  const hash = computeDeterministicIntegrityHash(cleanSnapshot);
  const payload = JSON.stringify({ s: cleanSnapshot, h: hash });
  return `${BACKUP_PREFIX}${encodeBase64Safe(payload)}`;
}

export function verifySignedBackupString(rawBackup: string): {
  ok: boolean;
  snapshot?: SaveAuditSnapshotInput;
  messageFa: string;
} {
  if (typeof rawBackup !== 'string' || !rawBackup.trim().startsWith(BACKUP_PREFIX)) {
    return {
      ok: false,
      messageFa: 'رشته پشتیبان نامعتبر است یا پیشوند امنیتی TKV19 ندارد.',
    };
  }

  try {
    const base64Body = rawBackup.trim().slice(BACKUP_PREFIX.length);
    const decodedJson = decodeBase64Safe(base64Body);
    const parsed = JSON.parse(decodedJson) as { s?: SaveAuditSnapshotInput; h?: string };

    if (!parsed || !parsed.s || typeof parsed.h !== 'string') {
      return {
        ok: false,
        messageFa: 'ساختار داده پشتیبان ناقص است.',
      };
    }

    const expectedHash = computeDeterministicIntegrityHash(parsed.s);
    if (parsed.h !== expectedHash) {
      return {
        ok: false,
        messageFa: '⛔ امضای دیجیتال پشتیبان نامعتبر است (احتمال دستکاری).',
      };
    }

    const anomalies = auditSaveForAnomalies(parsed.s);
    if (anomalies.length > 0) {
      return {
        ok: false,
        messageFa: `⚠ پشتیبان حاوی مقادیر غیرمجاز است: ${anomalies[0]}`,
      };
    }

    return {
      ok: true,
      snapshot: canonicalizeSnapshot(parsed.s),
      messageFa: '✓ نسخه پشتیبان با موفقیت تأیید و اعتبارسنجی شد.',
    };
  } catch {
    return {
      ok: false,
      messageFa: 'خطا در رمزگشایی رشته پشتیبان؛ لطفاً متن کامل را بررسی کنید.',
    };
  }
}

export const FULL_SIGNED_BACKUP_FORMAT = 'takvin_signed_backup_v1' as const;

export interface FullSignedBackupFileV1<TSave = Record<string, unknown>> {
  readonly format: typeof FULL_SIGNED_BACKUP_FORMAT;
  readonly schemaVersion: 2;
  readonly exportedAtIso: string;
  readonly signedCode: string;
  readonly payloadChecksum: string;
  readonly savePayload?: TSave;
}

export interface VerifyFullBackupResult<TSave = Record<string, unknown>> {
  readonly ok: boolean;
  readonly mode?: 'full_save' | 'snapshot_only';
  readonly snapshot?: SaveAuditSnapshotInput;
  readonly signedCode?: string;
  readonly savePayload?: TSave;
  readonly exportedAtIso?: string;
  readonly messageFa: string;
}

function computePayloadChecksumHex(serialized: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < serialized.length; i += 1) {
    hash ^= serialized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Builds a complete, integrity-checked JSON backup file containing both the
 * signed `TKV19:...` verification string and the sanitized full save payload.
 */
export function buildFullSignedBackupFile<TSave extends Record<string, unknown>>(params: {
  snapshot: SaveAuditSnapshotInput;
  savePayload?: TSave;
  nowIso?: string;
}): FullSignedBackupFileV1<TSave> {
  const cleanSnapshot = canonicalizeSnapshot(params.snapshot);
  const signedCode = exportSignedBackupString(cleanSnapshot);
  const exportedAtIso =
    typeof params.nowIso === 'string' && params.nowIso.trim().length > 0
      ? params.nowIso.trim()
      : new Date().toISOString();

  const payloadForHash =
    params.savePayload && isPlainRecord(params.savePayload)
      ? JSON.stringify(params.savePayload)
      : JSON.stringify(cleanSnapshot);
  const payloadChecksum = computePayloadChecksumHex(payloadForHash);

  return {
    format: FULL_SIGNED_BACKUP_FORMAT,
    schemaVersion: 2,
    exportedAtIso,
    signedCode,
    payloadChecksum,
    ...(params.savePayload && isPlainRecord(params.savePayload)
      ? { savePayload: params.savePayload }
      : {}),
  };
}

export function serializeFullSignedBackupFile<TSave extends Record<string, unknown>>(
  backup: FullSignedBackupFileV1<TSave>,
): string {
  return JSON.stringify(backup, null, 2);
}

/**
 * Verifies either a raw `TKV19:...` signed backup string OR a downloaded `.json`
 * backup file built by `buildFullSignedBackupFile`, rejecting any tampered,
 * malformed, or anomalous content without mutating active game state.
 */
export function verifyFullSignedBackupInput<TSave = Record<string, unknown>>(
  rawInput: string,
): VerifyFullBackupResult<TSave> {
  if (typeof rawInput !== 'string') {
    return {
      ok: false,
      messageFa: 'ورودی بکاپ نامعتبر است.',
    };
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ok: false,
      messageFa: 'لطفاً کد پشتیبان TKV19 یا محتوای فایل JSON را وارد کنید.',
    };
  }

  // Case 1: Raw TKV19 signed string
  if (trimmed.startsWith(BACKUP_PREFIX)) {
    const res = verifySignedBackupString(trimmed);
    if (!res.ok || !res.snapshot) {
      return {
        ok: false,
        messageFa: res.messageFa,
      };
    }
    return {
      ok: true,
      mode: 'snapshot_only',
      snapshot: res.snapshot,
      signedCode: trimmed,
      messageFa: '✓ امضای کد پشتیبان TKV19 تأیید شد (این کد فقط خلاصه آماری دارد؛ برای بازیابی کامل شهر از فایل JSON استفاده کنید).',
    };
  }

  // Case 2: JSON backup file containing TKV19 signedCode + full savePayload
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      ok: false,
      messageFa: 'ساختار فایل یا کد بکاپ معتبر نیست (JSON یا TKV19 نامعتبر).',
    };
  }

  if (!isPlainRecord(parsed)) {
    return {
      ok: false,
      messageFa: 'ساختار بسته بکاپ باید یک شیء JSON معتبر باشد.',
    };
  }

  if (parsed.format !== FULL_SIGNED_BACKUP_FORMAT) {
    return {
      ok: false,
      messageFa: 'فرمت فایل بکاپ ناشناخته است یا متعلق به «تکوین» نیست.',
    };
  }

  if (typeof parsed.schemaVersion !== 'number' || !Number.isFinite(parsed.schemaVersion) || parsed.schemaVersion > 2 || parsed.schemaVersion < 1) {
    return {
      ok: false,
      messageFa: 'نسخه طرح‌واره فایل بکاپ پشتیبانی نمی‌شود.',
    };
  }

  if (typeof parsed.signedCode !== 'string' || !parsed.signedCode.startsWith(BACKUP_PREFIX)) {
    return {
      ok: false,
      messageFa: 'فایل بکاپ فاقد امضای امنیتی TKV19 است.',
    };
  }

  const sigCheck = verifySignedBackupString(parsed.signedCode);
  if (!sigCheck.ok || !sigCheck.snapshot) {
    return {
      ok: false,
      messageFa: sigCheck.messageFa,
    };
  }

  if (typeof parsed.payloadChecksum !== 'string' || !/^[0-9a-f]{8}$/.test(parsed.payloadChecksum)) {
    return {
      ok: false,
      messageFa: 'چک‌سام یکپارچگی فایل بکاپ ناقص یا نامعتبر است.',
    };
  }

  if ('savePayload' in parsed && parsed.savePayload !== undefined) {
    if (!isPlainRecord(parsed.savePayload)) {
      return {
        ok: false,
        messageFa: 'داده ذخیره داخل فایل بکاپ نامعتبر است.',
      };
    }
    const serializedPayload = JSON.stringify(parsed.savePayload);
    const expectedChecksum = computePayloadChecksumHex(serializedPayload);
    if (expectedChecksum !== parsed.payloadChecksum) {
      return {
        ok: false,
        messageFa: '⛔ محتوای ذخیره داخل فایل بکاپ دستکاری یا خراب شده است (عدم تطابق چک‌سام).',
      };
    }

    const saveObj = parsed.savePayload;
    if (!isPlainRecord(saveObj.planet) || typeof saveObj.id !== 'string' || !saveObj.id.trim()) {
      return {
        ok: false,
        messageFa: 'اطلاعات اصلی سیاره در فایل بکاپ ناقص است.',
      };
    }

    if (typeof saveObj.gold === 'number' && (!Number.isFinite(saveObj.gold) || saveObj.gold < 0)) {
      return {
        ok: false,
        messageFa: '⚠ مقدار طلای فایل بکاپ غیرمجاز است.',
      };
    }

    return {
      ok: true,
      mode: 'full_save',
      snapshot: sigCheck.snapshot,
      signedCode: parsed.signedCode,
      savePayload: saveObj as TSave,
      exportedAtIso: typeof parsed.exportedAtIso === 'string' ? parsed.exportedAtIso : undefined,
      messageFa: '✓ فایل بکاپ کامل با امضای TKV19 و چک‌سام یکپارچه تأیید شد.',
    };
  }

  const snapshotChecksum = computePayloadChecksumHex(JSON.stringify(sigCheck.snapshot));
  if (snapshotChecksum !== parsed.payloadChecksum) {
    return {
      ok: false,
      messageFa: '⛔ چک‌سام خلاصه پشتیبان دستکاری شده است.',
    };
  }

  return {
    ok: true,
    mode: 'snapshot_only',
    snapshot: sigCheck.snapshot,
    signedCode: parsed.signedCode,
    exportedAtIso: typeof parsed.exportedAtIso === 'string' ? parsed.exportedAtIso : undefined,
    messageFa: '✓ امضای فایل خلاصه پشتیبان تأیید شد.',
  };
}
