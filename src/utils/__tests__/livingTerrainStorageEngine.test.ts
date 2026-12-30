import { describe, expect, it } from 'vitest';
import {
  TERRAIN_SOIL_TYPE,
  createLivingTerrainGrid,
} from '../livingTerrainGridEngine';
import { generateLivingTerrainPreset } from '../livingTerrainPresetEngine';
import {
  TERRAIN_SAVE_FORMAT_VERSION,
  compressLivingTerrainGrid,
  computeTerrainSnapshotChecksum,
  decodeBase64ToBytes,
  decompressLivingTerrainGrid,
  encodeBytesToBase64,
  estimateCompressedTerrainBytes,
  loadCompressedTerrainFromStorage,
  saveCompressedTerrainToStorage,
} from '../livingTerrainStorageEngine';

describe('livingTerrainStorageEngine (Phase 6: Compact Terrain Grid Compression & Save-Safe Serialization)', () => {
  it('encodes and decodes arbitrary byte arrays via zero-dependency SSR-safe Base64', () => {
    const sample = new Uint8Array([0, 1, 2, 127, 128, 254, 255, 42, 99]);
    const encoded = encodeBytesToBase64(sample);
    expect(encoded.length).toBeGreaterThan(0);

    const decoded = decodeBase64ToBytes(encoded);
    expect(decoded).not.toBeNull();
    expect(Array.from(decoded!)).toEqual(Array.from(sample));

    // Rejects invalid Base64 strings cleanly
    expect(decodeBase64ToBytes('')).toBeNull();
    expect(decodeBase64ToBytes('abc')).toBeNull();
    expect(decodeBase64ToBytes('$$$=' )).toBeNull();
  });

  it('round-trips a 32x32 terraced preset grid with |h_restored - h_orig| <= 0.001 and 100% exact soilTypes', () => {
    const original = generateLivingTerrainPreset({
      presetId: 'terraced_plateau',
      width: 32,
      height: 32,
      seed: 1337,
    });

    // Paint a few grass cells to verify all 5 soil types round-trip 100% identically
    original.soilTypes[100] = TERRAIN_SOIL_TYPE.GRASS;
    original.soilTypes[101] = TERRAIN_SOIL_TYPE.GRASS;
    original.soilTypes[102] = TERRAIN_SOIL_TYPE.SNOW;

    const snapshot = compressLivingTerrainGrid(original);
    expect(snapshot.formatVersion).toBe(TERRAIN_SAVE_FORMAT_VERSION);
    expect(snapshot.schemaVersion).toBe(2);
    expect(snapshot.width).toBe(32);
    expect(snapshot.height).toBe(32);

    const restored = decompressLivingTerrainGrid(snapshot);
    expect(restored.ok).toBe(true);
    expect(restored.reasonFa).toBe('زمین با موفقیت بازیابی شد');
    expect(restored.grid).not.toBeNull();

    const restoredGrid = restored.grid!;
    expect(restoredGrid.width).toBe(original.width);
    expect(restoredGrid.height).toBe(original.height);
    expect(restoredGrid.cellSize).toBe(original.cellSize);
    expect(restoredGrid.minHeight).toBe(original.minHeight);
    expect(restoredGrid.maxHeight).toBe(original.maxHeight);

    const cellCount = original.width * original.height;
    let maxAbsHeightError = 0;

    for (let i = 0; i < cellCount; i += 1) {
      const err = Math.abs(restoredGrid.heights[i] - original.heights[i]);
      if (err > maxAbsHeightError) {
        maxAbsHeightError = err;
      }
      expect(err).toBeLessThanOrEqual(0.001);
      expect(restoredGrid.soilTypes[i]).toBe(original.soilTypes[i]);
      expect(Number.isFinite(restoredGrid.slopes[i])).toBe(true);
    }

    expect(maxAbsHeightError).toBeLessThanOrEqual(0.001);
  });

  it('heals non-finite heights to minHeight during compression and reports significant payload reduction', () => {
    const grid = generateLivingTerrainPreset({
      presetId: 'central_valley',
      width: 32,
      height: 32,
      seed: 2026,
    });

    grid.heights[0] = Number.NaN;
    grid.heights[1] = Number.POSITIVE_INFINITY;
    grid.heights[2] = Number.NEGATIVE_INFINITY;

    const snapshot = compressLivingTerrainGrid(grid);
    const sizeReport = estimateCompressedTerrainBytes(snapshot);

    expect(sizeReport.compressedBytes).toBeGreaterThan(0);
    expect(sizeReport.compressedBytes).toBeLessThan(sizeReport.rawJsonBytesEstimate);
    expect(sizeReport.compressionRatio).toBeGreaterThan(0);
    expect(sizeReport.compressionRatio).toBeLessThan(0.35);

    const restored = decompressLivingTerrainGrid(snapshot);
    expect(restored.ok).toBe(true);
    expect(restored.grid!.heights[0]).toBeCloseTo(grid.minHeight, 4);
    expect(restored.grid!.heights[1]).toBeCloseTo(grid.minHeight, 4);
    expect(restored.grid!.heights[2]).toBeCloseTo(grid.minHeight, 4);
  });

  it('deterministically rejects tampered checksum, wrong schemaVersion, truncated heightsB64, malformed soilRle, and garbage inputs without throwing', () => {
    const grid = createLivingTerrainGrid({ width: 16, height: 16, initialHeight: 2.5 });
    const valid = compressLivingTerrainGrid(grid);

    // 1. Tampered checksum
    const tamperedChecksum = decompressLivingTerrainGrid({
      ...valid,
      checksum: '00000000ffffffff',
    });
    expect(tamperedChecksum.ok).toBe(false);
    expect(tamperedChecksum.grid).toBeNull();

    // 2. Tampered height data with old checksum
    const tamperedHeights = decompressLivingTerrainGrid({
      ...valid,
      heightsB64: `AAAA${valid.heightsB64.slice(4)}`,
    });
    expect(tamperedHeights.ok).toBe(false);
    expect(tamperedHeights.grid).toBeNull();

    // 3. Wrong schemaVersion
    const wrongSchema = decompressLivingTerrainGrid({
      ...valid,
      schemaVersion: 1,
    });
    expect(wrongSchema.ok).toBe(false);
    expect(wrongSchema.grid).toBeNull();

    // 4. Truncated heightsB64 even with recalculated checksum
    const truncatedB64 = valid.heightsB64.slice(0, 16);
    const truncatedSnapshot = {
      ...valid,
      heightsB64: truncatedB64,
      checksum: computeTerrainSnapshotChecksum({
        ...valid,
        heightsB64: truncatedB64,
      }),
    };
    const truncatedRes = decompressLivingTerrainGrid(truncatedSnapshot);
    expect(truncatedRes.ok).toBe(false);
    expect(truncatedRes.grid).toBeNull();

    // 5. Malformed soilRle (wrong total count or invalid soil type) even with valid checksum
    const badSoilRle = '0:10,9:5';
    const badSoilSnapshot = {
      ...valid,
      soilRle: badSoilRle,
      checksum: computeTerrainSnapshotChecksum({
        ...valid,
        soilRle: badSoilRle,
      }),
    };
    const badSoilRes = decompressLivingTerrainGrid(badSoilSnapshot);
    expect(badSoilRes.ok).toBe(false);
    expect(badSoilRes.grid).toBeNull();

    // 6. Out-of-bounds dimensions
    const badDimRes = decompressLivingTerrainGrid({
      ...valid,
      width: 64,
    });
    expect(badDimRes.ok).toBe(false);
    expect(badDimRes.grid).toBeNull();

    // 7. Null, primitive, and malformed JSON strings never throw
    expect(decompressLivingTerrainGrid(null).ok).toBe(false);
    expect(decompressLivingTerrainGrid(undefined).ok).toBe(false);
    expect(decompressLivingTerrainGrid(12345).ok).toBe(false);
    expect(decompressLivingTerrainGrid('{broken-json').ok).toBe(false);
    expect(decompressLivingTerrainGrid('').ok).toBe(false);
  });

  it('handles SSR-safe localStorage persistence when localStorage is absent, functional, or throws quota errors', () => {
    const grid = generateLivingTerrainPreset({
      presetId: 'arid_island',
      width: 16,
      height: 16,
      seed: 42,
    });
    const storageKey = 'test_living_terrain_v2';

    const originalWindow = (globalThis as Record<string, unknown>).window;

    try {
      // Case A: SSR environment (window is undefined)
      delete (globalThis as Record<string, unknown>).window;
      const ssrSave = saveCompressedTerrainToStorage(storageKey, grid);
      expect(ssrSave.ok).toBe(false);
      expect(ssrSave.bytesWritten).toBe(0);

      const ssrLoad = loadCompressedTerrainFromStorage(storageKey);
      expect(ssrLoad.ok).toBe(false);
      expect(ssrLoad.grid).toBeNull();

      // Case B: Functional browser localStorage mock
      const store = new Map<string, string>();
      (globalThis as Record<string, unknown>).window = {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => {
            store.set(k, v);
          },
          removeItem: (k: string) => {
            store.delete(k);
          },
          clear: () => store.clear(),
          key: () => null,
          length: 0,
        },
      };

      const saved = saveCompressedTerrainToStorage(storageKey, grid);
      expect(saved.ok).toBe(true);
      expect(saved.bytesWritten).toBeGreaterThan(100);

      const loaded = loadCompressedTerrainFromStorage(storageKey);
      expect(loaded.ok).toBe(true);
      expect(loaded.grid).not.toBeNull();
      expect(loaded.grid!.width).toBe(16);
      expect(loaded.grid!.height).toBe(16);
      expect(loaded.grid!.heights[45]).toBeCloseTo(grid.heights[45], 2);

      // Case C: QuotaExceededError / SecurityError throwing localStorage
      (globalThis as Record<string, unknown>).window = {
        localStorage: {
          getItem: () => {
            throw new Error('SecurityError');
          },
          setItem: () => {
            throw new Error('QuotaExceededError');
          },
        },
      };

      const quotaSave = saveCompressedTerrainToStorage(storageKey, grid);
      expect(quotaSave.ok).toBe(false);
      expect(quotaSave.bytesWritten).toBe(0);

      const securityLoad = loadCompressedTerrainFromStorage(storageKey);
      expect(securityLoad.ok).toBe(false);
      expect(securityLoad.grid).toBeNull();
    } finally {
      if (originalWindow === undefined) {
        delete (globalThis as Record<string, unknown>).window;
      } else {
        (globalThis as Record<string, unknown>).window = originalWindow;
      }
    }
  });
});
