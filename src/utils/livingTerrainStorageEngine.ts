import {
  DEFAULT_MAX_TERRAIN_HEIGHT,
  DEFAULT_MIN_TERRAIN_HEIGHT,
  DEFAULT_TERRAIN_CELL_SIZE,
  DEFAULT_TERRAIN_GRID_SIZE,
  LivingTerrainGrid,
  MAX_TERRAIN_GRID_SIZE,
  MIN_TERRAIN_GRID_SIZE,
  TERRAIN_SOIL_TYPE,
  createLivingTerrainGrid,
  recomputeTerrainSlopesAndSoil,
} from './livingTerrainGridEngine';

export const TERRAIN_SAVE_FORMAT_VERSION = 1;

export interface CompressedLivingTerrainSnapshot {
  formatVersion: number;
  schemaVersion: 2;
  width: number;
  height: number;
  cellSize: number;
  minHeight: number;
  maxHeight: number;
  heightsB64: string;
  soilRle: string;
  checksum: string;
}

export interface TerrainDecompressResult {
  ok: boolean;
  grid: LivingTerrainGrid | null;
  reasonFa: string;
}

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const BASE64_LOOKUP: Int16Array = (() => {
  const table = new Int16Array(128);
  table.fill(-1);
  for (let i = 0; i < BASE64_ALPHABET.length; i += 1) {
    table[BASE64_ALPHABET.charCodeAt(i)] = i;
  }
  return table;
})();

/**
 * Pure, zero-dependency, SSR/browser-safe Base64 byte encoder.
 * Works identically in Bun, Node, and browser without relying on btoa or Buffer.
 */
export function encodeBytesToBase64(bytes: Uint8Array): string {
  if (!(bytes instanceof Uint8Array) || bytes.length === 0) {
    return '';
  }
  const len = bytes.length;
  const parts: string[] = [];
  let i = 0;

  while (i + 2 < len) {
    const b0 = bytes[i];
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    const triplet = (b0 << 16) | (b1 << 8) | b2;
    parts.push(
      BASE64_ALPHABET[(triplet >>> 18) & 0x3f],
      BASE64_ALPHABET[(triplet >>> 12) & 0x3f],
      BASE64_ALPHABET[(triplet >>> 6) & 0x3f],
      BASE64_ALPHABET[triplet & 0x3f],
    );
    i += 3;
  }

  const remaining = len - i;
  if (remaining === 1) {
    const b0 = bytes[i];
    const triplet = b0 << 16;
    parts.push(
      BASE64_ALPHABET[(triplet >>> 18) & 0x3f],
      BASE64_ALPHABET[(triplet >>> 12) & 0x3f],
      '=',
      '=',
    );
  } else if (remaining === 2) {
    const b0 = bytes[i];
    const b1 = bytes[i + 1];
    const triplet = (b0 << 16) | (b1 << 8);
    parts.push(
      BASE64_ALPHABET[(triplet >>> 18) & 0x3f],
      BASE64_ALPHABET[(triplet >>> 12) & 0x3f],
      BASE64_ALPHABET[(triplet >>> 6) & 0x3f],
      '=',
    );
  }

  return parts.join('');
}

/**
 * Pure, zero-dependency, SSR/browser-safe Base64 byte decoder.
 * Returns null if the input string is malformed, unaligned, or contains invalid characters.
 */
export function decodeBase64ToBytes(b64: string): Uint8Array | null {
  if (typeof b64 !== 'string' || b64.length === 0 || b64.length % 4 !== 0) {
    return null;
  }

  const len = b64.length;
  let padCount = 0;
  if (b64.charCodeAt(len - 1) === 61 /* '=' */) {
    padCount += 1;
  }
  if (b64.charCodeAt(len - 2) === 61 /* '=' */) {
    if (padCount === 0) {
      // '=' at second-to-last index without '=' at last index is invalid Base64
      return null;
    }
    padCount += 1;
  }

  const outLen = (len / 4) * 3 - padCount;
  if (outLen <= 0) {
    return null;
  }

  const out = new Uint8Array(outLen);
  let outIdx = 0;

  for (let i = 0; i < len; i += 4) {
    const isLastBlock = i + 4 === len;
    const c0 = b64.charCodeAt(i);
    const c1 = b64.charCodeAt(i + 1);
    const c2 = b64.charCodeAt(i + 2);
    const c3 = b64.charCodeAt(i + 3);

    const v0 = c0 < 128 ? BASE64_LOOKUP[c0] : -1;
    const v1 = c1 < 128 ? BASE64_LOOKUP[c1] : -1;
    if (v0 < 0 || v1 < 0) {
      return null;
    }

    let v2 = 0;
    if (isLastBlock && padCount === 2) {
      if (c2 !== 61 || c3 !== 61) return null;
    } else {
      v2 = c2 < 128 ? BASE64_LOOKUP[c2] : -1;
      if (v2 < 0) return null;
    }

    let v3 = 0;
    if (isLastBlock && padCount >= 1) {
      if (c3 !== 61) return null;
    } else {
      v3 = c3 < 128 ? BASE64_LOOKUP[c3] : -1;
      if (v3 < 0) return null;
    }

    const triplet = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3;
    if (outIdx < outLen) out[outIdx++] = (triplet >>> 16) & 0xff;
    if (outIdx < outLen) out[outIdx++] = (triplet >>> 8) & 0xff;
    if (outIdx < outLen) out[outIdx++] = triplet & 0xff;
  }

  return out;
}

function clampGridDim(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const rounded = Math.round(value);
  if (rounded < MIN_TERRAIN_GRID_SIZE) return MIN_TERRAIN_GRID_SIZE;
  if (rounded > MAX_TERRAIN_GRID_SIZE) return MAX_TERRAIN_GRID_SIZE;
  return rounded;
}

function isValidSoilType(value: number): boolean {
  return (
    Number.isInteger(value) &&
    value >= TERRAIN_SOIL_TYPE.DRY_SOIL &&
    value <= TERRAIN_SOIL_TYPE.SNOW
  );
}

function encodeSoilTypesRle(soilTypes: Uint8Array, cellCount: number): string {
  if (cellCount <= 0) {
    return '';
  }
  const segments: string[] = [];
  const firstRaw = soilTypes && soilTypes.length > 0 ? soilTypes[0] : TERRAIN_SOIL_TYPE.DRY_SOIL;
  let currentType = isValidSoilType(firstRaw) ? firstRaw : TERRAIN_SOIL_TYPE.DRY_SOIL;
  let currentCount = 1;

  for (let i = 1; i < cellCount; i += 1) {
    const raw = soilTypes && i < soilTypes.length ? soilTypes[i] : TERRAIN_SOIL_TYPE.DRY_SOIL;
    const safeType = isValidSoilType(raw) ? raw : TERRAIN_SOIL_TYPE.DRY_SOIL;
    if (safeType === currentType) {
      currentCount += 1;
    } else {
      segments.push(`${currentType}:${currentCount}`);
      currentType = safeType;
      currentCount = 1;
    }
  }
  segments.push(`${currentType}:${currentCount}`);
  return segments.join(',');
}

function decodeSoilTypesRle(rle: string, expectedCellCount: number): Uint8Array | null {
  if (typeof rle !== 'string' || rle.trim().length === 0 || expectedCellCount <= 0) {
    return null;
  }

  const out = new Uint8Array(expectedCellCount);
  const parts = rle.split(',');
  let writeIdx = 0;

  for (let i = 0; i < parts.length; i += 1) {
    const token = parts[i];
    const colonIdx = token.indexOf(':');
    if (colonIdx <= 0 || colonIdx !== token.lastIndexOf(':')) {
      return null;
    }
    const typeStr = token.slice(0, colonIdx);
    const countStr = token.slice(colonIdx + 1);
    if (!/^\d+$/.test(typeStr) || !/^\d+$/.test(countStr)) {
      return null;
    }

    const soilType = Number(typeStr);
    const count = Number(countStr);
    if (
      !Number.isFinite(soilType) ||
      !Number.isFinite(count) ||
      !isValidSoilType(soilType) ||
      !Number.isInteger(count) ||
      count < 1
    ) {
      return null;
    }

    if (writeIdx + count > expectedCellCount) {
      return null;
    }

    out.fill(soilType, writeIdx, writeIdx + count);
    writeIdx += count;
  }

  if (writeIdx !== expectedCellCount) {
    return null;
  }

  return out;
}

/**
 * Computes a deterministic 64-bit hex integrity checksum (dual 32-bit FNV-1a lanes)
 * over the snapshot header + heightsB64 + soilRle.
 */
export function computeTerrainSnapshotChecksum(params: {
  formatVersion: number;
  schemaVersion: number;
  width: number;
  height: number;
  cellSize: number;
  minHeight: number;
  maxHeight: number;
  heightsB64: string;
  soilRle: string;
}): string {
  const canonical = [
    `v=${params.formatVersion}`,
    `s=${params.schemaVersion}`,
    `w=${params.width}`,
    `h=${params.height}`,
    `cs=${params.cellSize}`,
    `min=${params.minHeight}`,
    `max=${params.maxHeight}`,
    `hb=${params.heightsB64}`,
    `sr=${params.soilRle}`,
  ].join('|');

  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < canonical.length; i += 1) {
    const code = canonical.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }

  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${hex1}${hex2}`;
}

export function compressLivingTerrainGrid(
  grid: LivingTerrainGrid,
): CompressedLivingTerrainSnapshot {
  const safeGrid =
    grid && typeof grid === 'object' ? grid : createLivingTerrainGrid();

  const width = clampGridDim(safeGrid.width, DEFAULT_TERRAIN_GRID_SIZE);
  const height = clampGridDim(safeGrid.height, width);
  const cellSize =
    typeof safeGrid.cellSize === 'number' &&
    Number.isFinite(safeGrid.cellSize) &&
    safeGrid.cellSize > 0
      ? safeGrid.cellSize
      : DEFAULT_TERRAIN_CELL_SIZE;

  const rawMin =
    typeof safeGrid.minHeight === 'number' && Number.isFinite(safeGrid.minHeight)
      ? safeGrid.minHeight
      : DEFAULT_MIN_TERRAIN_HEIGHT;
  const rawMax =
    typeof safeGrid.maxHeight === 'number' && Number.isFinite(safeGrid.maxHeight)
      ? safeGrid.maxHeight
      : DEFAULT_MAX_TERRAIN_HEIGHT;

  const minHeight = Math.min(rawMin, rawMax);
  const maxHeight = Math.max(rawMin, rawMax);
  const span = maxHeight - minHeight;

  const cellCount = width * height;
  const heightBytes = new Uint8Array(cellCount * 2);
  const heights = safeGrid.heights;

  for (let i = 0; i < cellCount; i += 1) {
    const rawH = heights && i < heights.length ? heights[i] : minHeight;
    const healedH =
      typeof rawH === 'number' && Number.isFinite(rawH)
        ? Math.max(minHeight, Math.min(maxHeight, rawH))
        : minHeight;

    const norm01 = span > 0 ? (healedH - minHeight) / span : 0;
    const quantized = Math.max(0, Math.min(65535, Math.round(norm01 * 65535)));

    const byteOffset = i * 2;
    heightBytes[byteOffset] = quantized & 0xff;
    heightBytes[byteOffset + 1] = (quantized >>> 8) & 0xff;
  }

  const heightsB64 = encodeBytesToBase64(heightBytes);
  const soilRle = encodeSoilTypesRle(safeGrid.soilTypes, cellCount);
  const formatVersion = TERRAIN_SAVE_FORMAT_VERSION;
  const schemaVersion = 2 as const;

  const checksum = computeTerrainSnapshotChecksum({
    formatVersion,
    schemaVersion,
    width,
    height,
    cellSize,
    minHeight,
    maxHeight,
    heightsB64,
    soilRle,
  });

  return {
    formatVersion,
    schemaVersion,
    width,
    height,
    cellSize,
    minHeight,
    maxHeight,
    heightsB64,
    soilRle,
    checksum,
  };
}

export function decompressLivingTerrainGrid(raw: unknown): TerrainDecompressResult {
  try {
    let candidate: unknown = raw;
    if (typeof raw === 'string') {
      if (raw.trim().length === 0) {
        return {
          ok: false,
          grid: null,
          reasonFa: 'داده ذخیره زمین خالی است',
        };
      }
      try {
        candidate = JSON.parse(raw);
      } catch {
        return {
          ok: false,
          grid: null,
          reasonFa: 'ساختار JSON داده زمین نامعتبر است',
        };
      }
    }

    if (!candidate || typeof candidate !== 'object') {
      return {
        ok: false,
        grid: null,
        reasonFa: 'ورودی داده زمین نامعتبر است',
      };
    }

    const record = candidate as Record<string, unknown>;

    if (record.schemaVersion !== 2) {
      return {
        ok: false,
        grid: null,
        reasonFa: 'نسخه طرحواره زمین نامعتبر است',
      };
    }

    if (record.formatVersion !== TERRAIN_SAVE_FORMAT_VERSION) {
      return {
        ok: false,
        grid: null,
        reasonFa: 'نسخه فرمت فشرده‌سازی زمین پشتیبانی نمی‌شود',
      };
    }

    const width = record.width;
    const height = record.height;
    if (
      typeof width !== 'number' ||
      !Number.isFinite(width) ||
      !Number.isInteger(width) ||
      width < MIN_TERRAIN_GRID_SIZE ||
      width > MAX_TERRAIN_GRID_SIZE ||
      typeof height !== 'number' ||
      !Number.isFinite(height) ||
      !Number.isInteger(height) ||
      height < MIN_TERRAIN_GRID_SIZE ||
      height > MAX_TERRAIN_GRID_SIZE
    ) {
      return {
        ok: false,
        grid: null,
        reasonFa: 'ابعاد شبکه زمین خارج از محدوده مجاز (۸ تا ۴۸) است',
      };
    }

    const cellSize = record.cellSize;
    if (
      typeof cellSize !== 'number' ||
      !Number.isFinite(cellSize) ||
      cellSize <= 0 ||
      cellSize > 100
    ) {
      return {
        ok: false,
        grid: null,
        reasonFa: 'اندازه سلول شبکه زمین نامعتبر است',
      };
    }

    const minHeight = record.minHeight;
    const maxHeight = record.maxHeight;
    if (
      typeof minHeight !== 'number' ||
      !Number.isFinite(minHeight) ||
      typeof maxHeight !== 'number' ||
      !Number.isFinite(maxHeight) ||
      minHeight > maxHeight
    ) {
      return {
        ok: false,
        grid: null,
        reasonFa: 'محدوده ارتفاع حداقل و حداکثر زمین نامعتبر است',
      };
    }

    const heightsB64 = record.heightsB64;
    const soilRle = record.soilRle;
    const checksum = record.checksum;

    if (
      typeof heightsB64 !== 'string' ||
      heightsB64.length === 0 ||
      typeof soilRle !== 'string' ||
      soilRle.length === 0 ||
      typeof checksum !== 'string' ||
      checksum.length === 0
    ) {
      return {
        ok: false,
        grid: null,
        reasonFa: 'فیلدهای فشرده زمین ناقص هستند',
      };
    }

    const expectedChecksum = computeTerrainSnapshotChecksum({
      formatVersion: TERRAIN_SAVE_FORMAT_VERSION,
      schemaVersion: 2,
      width,
      height,
      cellSize,
      minHeight,
      maxHeight,
      heightsB64,
      soilRle,
    });

    if (checksum !== expectedChecksum) {
      return {
        ok: false,
        grid: null,
        reasonFa: 'عدم تطابق امضای دیجیتال؛ داده زمین دستکاری یا خراب شده است',
      };
    }

    const cellCount = width * height;
    const expectedByteLength = cellCount * 2;
    const decodedHeightBytes = decodeBase64ToBytes(heightsB64);

    if (!decodedHeightBytes || decodedHeightBytes.length !== expectedByteLength) {
      return {
        ok: false,
        grid: null,
        reasonFa: 'طول بایت‌های ارتفاع زمین با ابعاد شبکه همخوانی ندارد',
      };
    }

    const decodedSoilTypes = decodeSoilTypesRle(soilRle, cellCount);
    if (!decodedSoilTypes || decodedSoilTypes.length !== cellCount) {
      return {
        ok: false,
        grid: null,
        reasonFa: 'داده فشرده بافت خاک نامعتبر یا ناقص است',
      };
    }

    const grid = createLivingTerrainGrid({
      width,
      height,
      cellSize,
      minHeight,
      maxHeight,
    });

    const span = maxHeight - minHeight;
    for (let i = 0; i < cellCount; i += 1) {
      const byteOffset = i * 2;
      const lo = decodedHeightBytes[byteOffset];
      const hi = decodedHeightBytes[byteOffset + 1];
      const quantized = lo | (hi << 8);
      const restoredH = minHeight + (quantized / 65535) * span;
      grid.heights[i] = Number.isFinite(restoredH)
        ? Math.max(minHeight, Math.min(maxHeight, restoredH))
        : minHeight;
    }

    recomputeTerrainSlopesAndSoil(grid);
    grid.soilTypes.set(decodedSoilTypes);

    return {
      ok: true,
      grid,
      reasonFa: 'زمین با موفقیت بازیابی شد',
    };
  } catch {
    return {
      ok: false,
      grid: null,
      reasonFa: 'خطای غیرمنتظره در بازیابی داده زمین',
    };
  }
}

export function estimateCompressedTerrainBytes(
  snapshot: CompressedLivingTerrainSnapshot,
): {
  compressedBytes: number;
  rawJsonBytesEstimate: number;
  compressionRatio: number;
} {
  if (!snapshot || typeof snapshot !== 'object') {
    return {
      compressedBytes: 0,
      rawJsonBytesEstimate: 0,
      compressionRatio: 1,
    };
  }

  let serialized = '';
  try {
    serialized = JSON.stringify(snapshot);
  } catch {
    serialized = '';
  }

  const compressedBytes = serialized.length;
  const width = clampGridDim(snapshot.width, DEFAULT_TERRAIN_GRID_SIZE);
  const height = clampGridDim(snapshot.height, width);
  const cellCount = width * height;

  // Uncompressed JSON representation of LivingTerrainGrid stores 3 numeric arrays
  // (heights floats ~9 chars, slopes floats ~9 chars, soilTypes ints ~2 chars + commas/keys)
  const rawJsonBytesEstimate = Math.max(compressedBytes + 1, cellCount * 24 + 140);
  const rawRatio = rawJsonBytesEstimate > 0 ? compressedBytes / rawJsonBytesEstimate : 1;
  const compressionRatio = Number.isFinite(rawRatio)
    ? Math.max(0, Math.min(1, Number(rawRatio.toFixed(4))))
    : 1;

  return {
    compressedBytes,
    rawJsonBytesEstimate,
    compressionRatio,
  };
}

function getSafeBrowserLocalStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

export function saveCompressedTerrainToStorage(
  storageKey: string,
  grid: LivingTerrainGrid,
): { ok: boolean; bytesWritten: number } {
  if (typeof storageKey !== 'string' || storageKey.trim().length === 0 || !grid) {
    return { ok: false, bytesWritten: 0 };
  }

  const storage = getSafeBrowserLocalStorage();
  if (!storage) {
    return { ok: false, bytesWritten: 0 };
  }

  try {
    const snapshot = compressLivingTerrainGrid(grid);
    const payload = JSON.stringify(snapshot);
    storage.setItem(storageKey, payload);
    return {
      ok: true,
      bytesWritten: payload.length,
    };
  } catch {
    return {
      ok: false,
      bytesWritten: 0,
    };
  }
}

export function loadCompressedTerrainFromStorage(
  storageKey: string,
): TerrainDecompressResult {
  if (typeof storageKey !== 'string' || storageKey.trim().length === 0) {
    return {
      ok: false,
      grid: null,
      reasonFa: 'کلید ذخیره‌سازی زمین نامعتبر است',
    };
  }

  const storage = getSafeBrowserLocalStorage();
  if (!storage) {
    return {
      ok: false,
      grid: null,
      reasonFa: 'فضای ذخیره‌سازی مرورگر در دسترس نیست',
    };
  }

  try {
    const rawPayload = storage.getItem(storageKey);
    if (typeof rawPayload !== 'string' || rawPayload.trim().length === 0) {
      return {
        ok: false,
        grid: null,
        reasonFa: 'داده ذخیره‌شده‌ای برای زمین یافت نشد',
      };
    }
    return decompressLivingTerrainGrid(rawPayload);
  } catch {
    return {
      ok: false,
      grid: null,
      reasonFa: 'خطا در خواندن داده زمین از حافظه مرورگر',
    };
  }
}
