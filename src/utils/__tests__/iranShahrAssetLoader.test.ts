/**
 * @file iranShahrAssetLoader.test.ts
 * @description Unit tests for Iran-Shahr 2D texture & portrait asset loader engine (Roadmap 3, Phase 4).
 */

import { describe, it, expect } from 'vitest';
import {
  IRANSHAHR_ASSET_REGISTRY,
  IRANSHAHR_EXTENDED_PORTRAIT_CATALOG,
  IRANSHAHR_EXTENDED_PORTRAIT_IDS,
  IRANSHAHR_PORTRAIT_IDS,
  getIranShahrAsset,
  isIranShahrPortraitPathAvailable,
  resolveIranShahrAssetFallbackStyle,
} from '../iranShahrAssetLoaderEngine';

describe('IranShahrAssetLoaderEngine (Phase 4)', () => {
  it('contains essential asset definitions', () => {
    expect(IRANSHAHR_ASSET_REGISTRY.brick_clay).toBeDefined();
    expect(IRANSHAHR_ASSET_REGISTRY.turquoise_tile).toBeDefined();
    expect(IRANSHAHR_ASSET_REGISTRY.rostam_portrait).toBeDefined();
    expect(IRANSHAHR_ASSET_REGISTRY.simorgh_emblem).toBeDefined();
  });

  it('retrieves asset safely with fallback for unknown IDs', () => {
    const known = getIranShahrAsset('turquoise_tile');
    expect(known.nameFa).toContain('کاشی فیروزه‌ای');

    const unknown = getIranShahrAsset('non_existent_asset');
    expect(unknown.id).toBe('non_existent_asset');
    expect(unknown.fallbackColor).toBe('#78350f');
  });

  it('resolves valid fallback CSS styles deterministically', () => {
    const style = resolveIranShahrAssetFallbackStyle('rostam_portrait');
    expect(style.backgroundColor).toBe('#d97706');
    expect(style.borderColor).toBe('#fbbf24');
  });

  it('registers all extended portraits and keeps registry flags synced with catalog availability', () => {
    expect(IRANSHAHR_PORTRAIT_IDS.length).toBe(9);
    expect(IRANSHAHR_EXTENDED_PORTRAIT_IDS).toContain('gundishapur_sage');
    expect(IRANSHAHR_EXTENDED_PORTRAIT_IDS).toContain('white_demon');
    expect(IRANSHAHR_EXTENDED_PORTRAIT_IDS).toContain('siavash');
    expect(IRANSHAHR_EXTENDED_PORTRAIT_IDS).toContain('zal');
    expect(IRANSHAHR_EXTENDED_PORTRAIT_IDS).toContain('kaveh');
    expect(IRANSHAHR_EXTENDED_PORTRAIT_IDS).toContain('arash');

    for (const id of IRANSHAHR_EXTENDED_PORTRAIT_IDS) {
      const meta = IRANSHAHR_EXTENDED_PORTRAIT_CATALOG[id];
      const reg = IRANSHAHR_ASSET_REGISTRY[`${id}_portrait`];
      expect(meta).toBeDefined();
      expect(reg).toBeDefined();
      expect(reg.isLoaded).toBe(meta.isAvailable);
      expect(isIranShahrPortraitPathAvailable(meta.assetPath)).toBe(meta.isAvailable);
    }

    // Files confirmed missing on disk stay disabled to prevent 404 network errors
    expect(isIranShahrPortraitPathAvailable('/assets/iran_shahr/portraits/kaveh.png')).toBe(false);
    expect(isIranShahrPortraitPathAvailable('/assets/iran_shahr/portraits/arash.png')).toBe(false);
    expect(isIranShahrPortraitPathAvailable('/assets/iran_shahr/portraits/gundishapur_sage.png')).toBe(false);
    expect(isIranShahrPortraitPathAvailable('/assets/iran_shahr/portraits/siavash.png')).toBe(false);
    expect(isIranShahrPortraitPathAvailable('/assets/iran_shahr/portraits/zal.png')).toBe(false);

    // Files confirmed present on disk are enabled
    expect(isIranShahrPortraitPathAvailable('/assets/iran_shahr/portraits/white_demon.png')).toBe(true);
    expect(isIranShahrPortraitPathAvailable('/assets/iran_shahr/portraits/master_architect.png')).toBe(true);
  });
});

