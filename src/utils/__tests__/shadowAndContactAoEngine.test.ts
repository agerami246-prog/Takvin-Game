import { describe, expect, it } from 'vitest';
import {
  computeTexelSnappedShadowCenter,
  DECAL_ATLAS_UV_REGIONS,
  generateContactAoAndDecalAtlas,
  resolveShadowQualityConfig,
  SurfaceDecalRingBuffer,
  type SurfaceDecalSlotSnapshot,
  type TexelSnappedCenterOut,
} from '../shadowAndContactAoEngine';

function createSnapshot(): SurfaceDecalSlotSnapshot {
  return {
    active: false,
    kind: 'wear',
    kindCode: 1,
    x: 0,
    y: 0,
    z: 0,
    scaleX: 1,
    scaleZ: 1,
    rotY: 0,
    age: 0,
    lifetime: 0,
    alpha: 0,
    r: 0,
    g: 0,
    b: 0,
  };
}

describe('shadowAndContactAoEngine', () => {
  describe('resolveShadowQualityConfig', () => {
    it('returns crisp 2048 texel-snapped PCFSoft settings and 64 decals on high/cool', () => {
      const cfg = resolveShadowQualityConfig('high', false, 'cool');
      expect(cfg.tier).toBe('high');
      expect(cfg.shadowsEnabled).toBe(true);
      expect(cfg.mapSize).toBe(2048);
      expect(cfg.useTexelSnapping).toBe(true);
      expect(cfg.bias).toBeCloseTo(-0.0004, 6);
      expect(cfg.normalBias).toBeCloseTo(0.035, 6);
      expect(cfg.contactAoEnabled).toBe(true);
      expect(cfg.maxDecals).toBe(64);
    });

    it('returns balanced 1024 shadow settings and 32 decals on medium', () => {
      const cfg = resolveShadowQualityConfig('medium', false, 'warm');
      expect(cfg.tier).toBe('medium');
      expect(cfg.shadowsEnabled).toBe(true);
      expect(cfg.mapSize).toBe(1024);
      expect(cfg.useTexelSnapping).toBe(true);
      expect(cfg.contactAoEnabled).toBe(true);
      expect(cfg.maxDecals).toBe(32);
    });

    it('disables dynamic shadows and boosts Contact AO with 16 decals on low, Auto-Lite, and hot thermal tier', () => {
      const cases = [
        resolveShadowQualityConfig('low', false, 'cool'),
        resolveShadowQualityConfig('high', true, 'cool'),
        resolveShadowQualityConfig('high', false, 'hot'),
        resolveShadowQualityConfig('medium', false, 'hot'),
      ];
      for (const cfg of cases) {
        expect(cfg.tier).toBe('low');
        expect(cfg.shadowsEnabled).toBe(false);
        expect(cfg.mapSize).toBe(0);
        expect(cfg.useTexelSnapping).toBe(false);
        expect(cfg.contactAoEnabled).toBe(true);
        expect(cfg.contactAoOpacity).toBeGreaterThanOrEqual(0.4);
        expect(cfg.maxDecals).toBe(16);
      }
    });

    it('falls back safely on unknown/null inputs', () => {
      const cfg = resolveShadowQualityConfig(null, false, 'unknown');
      expect(cfg.tier).toBe('medium');
      expect(cfg.mapSize).toBe(1024);
      expect(cfg.maxDecals).toBe(32);
    });
  });

  describe('computeTexelSnappedShadowCenter', () => {
    it('snaps coordinates to exact integer multiples of texelSize in-place without allocating', () => {
      const out: TexelSnappedCenterOut = { x: 0, z: 0, texelSize: 0 };
      const frustumHalfSize = 320;
      const mapSize = 2048;
      const expectedTexel = (frustumHalfSize * 2) / mapSize; // 0.3125

      const returned = computeTexelSnappedShadowCenter(123.47, -89.62, frustumHalfSize, mapSize, out);
      expect(returned).toBe(out);
      expect(out.texelSize).toBeCloseTo(expectedTexel, 8);
      expect(Math.abs(out.x / expectedTexel - Math.round(out.x / expectedTexel))).toBeLessThan(1e-6);
      expect(Math.abs(out.z / expectedTexel - Math.round(out.z / expectedTexel))).toBeLessThan(1e-6);
    });

    it('stays strictly locked for sub-half-texel camera jitter to prevent shadow swimming', () => {
      const out: TexelSnappedCenterOut = { x: 0, z: 0, texelSize: 0 };
      const half = 256;
      const map = 1024;
      const texel = (half * 2) / map; // 0.5
      const anchorX = 40 * texel;
      const anchorZ = -22 * texel;

      computeTexelSnappedShadowCenter(anchorX + texel * 0.28, anchorZ - texel * 0.31, half, map, out);
      expect(out.x).toBeCloseTo(anchorX, 6);
      expect(out.z).toBeCloseTo(anchorZ, 6);

      computeTexelSnappedShadowCenter(anchorX - texel * 0.42, anchorZ + texel * 0.19, half, map, out);
      expect(out.x).toBeCloseTo(anchorX, 6);
      expect(out.z).toBeCloseTo(anchorZ, 6);
    });

    it('handles NaN, Infinity, and non-positive frustum/mapSize safely', () => {
      const out: TexelSnappedCenterOut = { x: 99, z: 99, texelSize: 99 };
      computeTexelSnappedShadowCenter(Number.NaN, Number.POSITIVE_INFINITY, 320, 2048, out);
      expect(Number.isFinite(out.x)).toBe(true);
      expect(Number.isFinite(out.z)).toBe(true);
      expect(out.x).toBe(0);
      expect(out.z).toBe(0);

      computeTexelSnappedShadowCenter(12.5, -7.25, 0, 1024, out);
      expect(out.x).toBe(12.5);
      expect(out.z).toBe(-7.25);
      expect(out.texelSize).toBe(0);

      computeTexelSnappedShadowCenter(12.5, -7.25, 320, -512, out);
      expect(out.texelSize).toBe(0);
    });
  });

  describe('generateContactAoAndDecalAtlas', () => {
    it('generates deterministic RGBA buffers within [0..255] with soft faded AO edges', () => {
      const a = generateContactAoAndDecalAtlas(64);
      const b = generateContactAoAndDecalAtlas(64);

      expect(a.size).toBe(64);
      expect(a.contactAoData.length).toBe(64 * 64 * 4);
      expect(a.decalAtlasData.length).toBe(64 * 64 * 4);
      expect(a.contactAoData).toEqual(b.contactAoData);
      expect(a.decalAtlasData).toEqual(b.decalAtlasData);

      for (let i = 0; i < a.contactAoData.length; i += 1) {
        expect(a.contactAoData[i]).toBeGreaterThanOrEqual(0);
        expect(a.contactAoData[i]).toBeLessThanOrEqual(255);
      }
      for (let i = 0; i < a.decalAtlasData.length; i += 1) {
        expect(a.decalAtlasData[i]).toBeGreaterThanOrEqual(0);
        expect(a.decalAtlasData[i]).toBeLessThanOrEqual(255);
      }

      const centerAlpha = a.contactAoData[(32 * 64 + 32) * 4 + 3];
      const topLeftAlpha = a.contactAoData[3];
      const topEdgeAlpha = a.contactAoData[32 * 4 + 3];
      const rightEdgeAlpha = a.contactAoData[(32 * 64 + 63) * 4 + 3];

      expect(centerAlpha).toBeGreaterThan(180);
      expect(topLeftAlpha).toBe(0);
      expect(topEdgeAlpha).toBe(0);
      expect(rightEdgeAlpha).toBe(0);
    });

    it('populates all 4 decal atlas quadrants cleanly with zero border bleeding', () => {
      const atlas = generateContactAoAndDecalAtlas(64);
      const regions = Object.values(DECAL_ATLAS_UV_REGIONS);
      expect(regions).toHaveLength(4);

      for (const region of regions) {
        const x0 = Math.round(region.u0 * atlas.size);
        const x1 = Math.round(region.u1 * atlas.size);
        const y0 = Math.round(region.v0 * atlas.size);
        const y1 = Math.round(region.v1 * atlas.size);

        let maxAlpha = 0;
        for (let y = y0; y < y1; y += 1) {
          for (let x = x0; x < x1; x += 1) {
            const alpha = atlas.decalAtlasData[(y * atlas.size + x) * 4 + 3];
            if (alpha > maxAlpha) maxAlpha = alpha;
          }
        }
        expect(maxAlpha).toBeGreaterThan(90);

        // Outer corners of each quadrant cell must be fully transparent (no hard box outline)
        expect(atlas.decalAtlasData[(y0 * atlas.size + x0) * 4 + 3]).toBe(0);
        expect(atlas.decalAtlasData[(y0 * atlas.size + (x1 - 1)) * 4 + 3]).toBe(0);
        expect(atlas.decalAtlasData[((y1 - 1) * atlas.size + x0) * 4 + 3]).toBe(0);
        expect(atlas.decalAtlasData[((y1 - 1) * atlas.size + (x1 - 1)) * 4 + 3]).toBe(0);
      }
    });

    it('clamps non-finite or odd requested sizes safely', () => {
      expect(generateContactAoAndDecalAtlas(Number.NaN).size).toBe(128);
      expect(generateContactAoAndDecalAtlas(7).size).toBe(16);
      expect(generateContactAoAndDecalAtlas(33).size).toBe(32);
      expect(generateContactAoAndDecalAtlas(2048).size).toBe(512);
    });
  });

  describe('SurfaceDecalRingBuffer', () => {
    it('fills up to capacity and overwrites oldest entries in ring order without growing memory', () => {
      const ring = new SurfaceDecalRingBuffer(4);
      const posXRef = ring.posX;
      const snap = createSnapshot();

      for (let i = 0; i < 6; i += 1) {
        expect(
          ring.pushDecal({
            kind: 'wear',
            x: i * 10,
            y: 0,
            z: i * -5,
            scaleX: 4,
            lifetime: 0,
            alpha: 0.5,
            townHallLevel: 3,
          }),
        ).toBe(true);
      }

      expect(ring.count).toBe(4);
      expect(ring.writeIndex).toBe(2);
      expect(ring.posX).toBe(posXRef); // strictly same backing TypedArray reference

      // Slots 0 and 1 were overwritten by pushes 4 and 5
      expect(ring.readSlotInto(0, snap)).toBe(true);
      expect(snap.x).toBe(40);
      expect(ring.readSlotInto(1, snap)).toBe(true);
      expect(snap.x).toBe(50);
      expect(ring.readSlotInto(2, snap)).toBe(true);
      expect(snap.x).toBe(20);
      expect(ring.readSlotInto(3, snap)).toBe(true);
      expect(snap.x).toBe(30);
    });

    it('blocks scorch decals on calm Lv.1 settlements while allowing them at Lv.2+', () => {
      const ring = new SurfaceDecalRingBuffer(8);
      expect(
        ring.pushDecal({
          kind: 'scorch',
          x: 10,
          y: 0,
          z: 10,
          scaleX: 5,
          townHallLevel: 1,
        }),
      ).toBe(false);
      expect(ring.count).toBe(0);

      expect(
        ring.pushDecal({
          kind: 'scorch',
          x: 10,
          y: 0,
          z: 10,
          scaleX: 5,
          townHallLevel: 2,
        }),
      ).toBe(true);
      expect(ring.count).toBe(1);
    });

    it('decays timed decals smoothly, preserves persistent decals, and supports clear()', () => {
      const ring = new SurfaceDecalRingBuffer(4);
      const snap = createSnapshot();

      ring.pushDecal({
        kind: 'wear',
        x: 0,
        y: 0,
        z: 0,
        scaleX: 5,
        lifetime: 0, // persistent
        alpha: 0.6,
        townHallLevel: 3,
      });
      ring.pushDecal({
        kind: 'scorch',
        x: 20,
        y: 0,
        z: 20,
        scaleX: 8,
        lifetime: 2.0,
        alpha: 0.8,
        townHallLevel: 3,
      });

      expect(ring.count).toBe(2);
      expect(ring.consumeDirty()).toBe(true);
      expect(ring.consumeDirty()).toBe(false);

      // Step into fade window (>55% of 2.0s)
      ring.stepDecay(1.0);
      ring.stepDecay(0.6); // age = 1.6s -> 80% progress
      ring.readSlotInto(1, snap);
      expect(snap.active).toBe(true);
      expect(snap.alpha).toBeLessThan(0.8);
      expect(snap.alpha).toBeGreaterThan(0);

      // Expire timed decal
      ring.stepDecay(0.5);
      expect(ring.count).toBe(1);
      ring.readSlotInto(1, snap);
      expect(snap.active).toBe(false);
      expect(snap.alpha).toBe(0);

      // Persistent decal remains untouched
      ring.readSlotInto(0, snap);
      expect(snap.active).toBe(true);
      expect(snap.alpha).toBeCloseTo(0.6, 5);

      ring.clear();
      expect(ring.count).toBe(0);
      expect(ring.writeIndex).toBe(0);
      expect(ring.consumeDirty()).toBe(true);
    });

    it('rejects non-finite coordinates and clamps NaN decay deltas safely', () => {
      const ring = new SurfaceDecalRingBuffer(4);
      expect(
        ring.pushDecal({
          kind: 'trail_dust',
          x: Number.NaN,
          y: 0,
          z: 5,
          scaleX: 3,
        }),
      ).toBe(false);
      expect(
        ring.pushDecal({
          kind: 'trail_dust',
          x: 5,
          y: 0,
          z: Number.NEGATIVE_INFINITY,
          scaleX: 3,
        }),
      ).toBe(false);
      expect(ring.count).toBe(0);

      expect(ring.stepDecay(Number.NaN)).toBe(0);
      expect(ring.stepDecay(-1)).toBe(0);
    });
  });
});
