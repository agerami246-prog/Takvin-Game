import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computeWorldLabelSafeZoneOpacity,
  evaluateVolcanoLavaThermalFactor,
  generateSoftRadialMistTextureData,
  resolveMobileCrispRenderConfig,
} from '../visualPolishPassHelpers';

describe('visualPolishPassHelpers', () => {
  describe('resolveMobileCrispRenderConfig', () => {
    it('returns crisp mobile DPR ranges and enables antialias on all normal modes', () => {
      const high = resolveMobileCrispRenderConfig('high', false, 'cool');
      expect(high.dprRange).toEqual([1.25, 1.75]);
      expect(high.minDpr).toBe(1.25);
      expect(high.maxDpr).toBe(1.75);
      expect(high.antialias).toBe(true);

      const medium = resolveMobileCrispRenderConfig('medium', false, 'warm');
      expect(medium.dprRange).toEqual([1.1, 1.5]);
      expect(medium.antialias).toBe(true);

      const low = resolveMobileCrispRenderConfig('low', false, 'warm');
      expect(low.dprRange).toEqual([1.0, 1.25]);
      expect(low.antialias).toBe(true);

      const autoLite = resolveMobileCrispRenderConfig('high', true, 'cool');
      expect(autoLite.dprRange).toEqual([1.0, 1.25]);
      expect(autoLite.antialias).toBe(true);
    });

    it('disables antialias and drops DPR only when thermalTier === hot', () => {
      const hotHigh = resolveMobileCrispRenderConfig('high', false, 'hot');
      expect(hotHigh.dprRange).toEqual([0.9, 1.0]);
      expect(hotHigh.minDpr).toBe(0.9);
      expect(hotHigh.maxDpr).toBe(1.0);
      expect(hotHigh.antialias).toBe(false);

      const hotAutoLite = resolveMobileCrispRenderConfig('low', true, 'hot');
      expect(hotAutoLite.dprRange).toEqual([0.9, 1.0]);
      expect(hotAutoLite.antialias).toBe(false);
    });

    it('handles unknown/null inputs safely without throwing or NaN', () => {
      const fallback = resolveMobileCrispRenderConfig(null, false, null);
      expect(Number.isFinite(fallback.minDpr)).toBe(true);
      expect(Number.isFinite(fallback.maxDpr)).toBe(true);
      expect(fallback.antialias).toBe(true);
    });
  });

  describe('computeWorldLabelSafeZoneOpacity', () => {
    it('returns 0 inside top header/Sage zone (ndcY > 0.62) and bottom bar (ndcY < -0.72)', () => {
      expect(computeWorldLabelSafeZoneOpacity(0, 0.63)).toBe(0);
      expect(computeWorldLabelSafeZoneOpacity(0.5, 0.9)).toBe(0);
      expect(computeWorldLabelSafeZoneOpacity(-0.3, -0.73)).toBe(0);
      expect(computeWorldLabelSafeZoneOpacity(0, -1.0)).toBe(0);
    });

    it('returns 1 in the center safe viewport area', () => {
      expect(computeWorldLabelSafeZoneOpacity(0, 0)).toBe(1);
      expect(computeWorldLabelSafeZoneOpacity(0.25, 0.25)).toBe(1);
      expect(computeWorldLabelSafeZoneOpacity(-0.4, -0.3)).toBe(1);
    });

    it('transitions smoothly across top and bottom safe margins and guards non-finite values', () => {
      const topMid = computeWorldLabelSafeZoneOpacity(0, 0.53);
      expect(topMid).toBeGreaterThan(0);
      expect(topMid).toBeLessThan(1);

      const bottomMid = computeWorldLabelSafeZoneOpacity(0, -0.63);
      expect(bottomMid).toBeGreaterThan(0);
      expect(bottomMid).toBeLessThan(1);

      const sideFade = computeWorldLabelSafeZoneOpacity(0.95, 0);
      expect(sideFade).toBeGreaterThan(0);
      expect(sideFade).toBeLessThan(1);

      expect(computeWorldLabelSafeZoneOpacity(Number.NaN, 0)).toBe(0);
      expect(computeWorldLabelSafeZoneOpacity(0, Number.POSITIVE_INFINITY)).toBe(0);
      expect(computeWorldLabelSafeZoneOpacity(Number.NEGATIVE_INFINITY, 0)).toBe(0);
    });
  });

  describe('evaluateVolcanoLavaThermalFactor', () => {
    it('is hotter near crater center and cooler dark basalt crust near rim', () => {
      const center = evaluateVolcanoLavaThermalFactor(0.05, 0.5);
      const mid = evaluateVolcanoLavaThermalFactor(0.55, 0.5);
      const rim = evaluateVolcanoLavaThermalFactor(0.98, 0.2);

      expect(center).toBeGreaterThan(mid);
      expect(mid).toBeGreaterThan(rim);
      expect(center).toBeGreaterThan(0.65);
      expect(rim).toBeLessThan(0.2);
    });

    it('responds to fissure noise and clamps cleanly for non-finite inputs', () => {
      const lowNoise = evaluateVolcanoLavaThermalFactor(0.45, 0.05);
      const highNoise = evaluateVolcanoLavaThermalFactor(0.45, 0.95);
      expect(highNoise).toBeGreaterThan(lowNoise);

      const nanOut = evaluateVolcanoLavaThermalFactor(Number.NaN, Number.NaN);
      expect(nanOut).toBeGreaterThanOrEqual(0);
      expect(nanOut).toBeLessThanOrEqual(1);

      const infOut = evaluateVolcanoLavaThermalFactor(Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY);
      expect(infOut).toBeGreaterThanOrEqual(0);
      expect(infOut).toBeLessThanOrEqual(1);
    });
  });

  describe('generateSoftRadialMistTextureData', () => {
    it('produces deterministic RGBA data with opaque soft center and zero-alpha outer border', () => {
      const a = generateSoftRadialMistTextureData(32);
      const b = generateSoftRadialMistTextureData(32);
      expect(a).toEqual(b);
      expect(a.length).toBe(32 * 32 * 4);

      const centerAlpha = a[(16 * 32 + 16) * 4 + 3];
      const cornerAlpha = a[3];
      const edgeMidAlpha = a[16 * 4 + 3];
      expect(centerAlpha).toBeGreaterThan(200);
      expect(cornerAlpha).toBe(0);
      expect(edgeMidAlpha).toBe(0);
    });
  });

  describe('shader precision regression guard', () => {
    it('ensures no manual precision mediump float qualifier exists inside custom shaders', () => {
      const planetPath = path.resolve(process.cwd(), 'src/components/Planet3D.tsx');
      const landmarksPath = path.resolve(process.cwd(), 'src/components/WorldLandmarks3D.tsx');
      const planetSrc = fs.readFileSync(planetPath, 'utf8');
      const landmarksSrc = fs.readFileSync(landmarksPath, 'utf8');

      const volcanoStart = planetSrc.indexOf('const VOLCANO_LAVA_VERTEX_SHADER');
      const volcanoEnd = planetSrc.indexOf('const ActiveVolcanoAndPhoenix');
      expect(volcanoStart).toBeGreaterThan(-1);
      expect(volcanoEnd).toBeGreaterThan(volcanoStart);
      expect(planetSrc.slice(volcanoStart, volcanoEnd)).not.toMatch(/precision\s+mediump\s+float\s*;/);

      const waterfallStart = landmarksSrc.indexOf('const SKY_WATERFALL_VERTEX_SHADER');
      const waterfallEnd = landmarksSrc.indexOf('const BLACK_HOLE_DISK_VERTEX_SHADER');
      expect(waterfallStart).toBeGreaterThan(-1);
      expect(waterfallEnd).toBeGreaterThan(waterfallStart);
      expect(landmarksSrc.slice(waterfallStart, waterfallEnd)).not.toMatch(
        /precision\s+mediump\s+float\s*;/,
      );
    });
  });
});
