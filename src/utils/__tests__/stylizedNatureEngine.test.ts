import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  STYLIZED_FOLIAGE_ALPHA_TEST,
  STYLIZED_WILDFLOWER_PALETTE,
  displaceMountainConeVerticesInPlace,
  generateAlphaCutFoliageTextureData,
  generateStylizedWildflowerPlacements,
  resolveFoliageTextureSize,
  resolveWildflowerCountForQuality,
} from '../stylizedNatureEngine';
import {
  TREE_SPECIES_LIST,
  acquireAlphaCutFoliageDataTexture,
  createTreeArchetypeGeometrySet,
  disposeAllAlphaCutFoliageTextures,
  releaseAlphaCutFoliageDataTexture,
} from '../proceduralTreeArchetypeEngine';
import { buildStaticBatchFromGroup, disposeStaticBatchResult } from '../staticMeshBatcher';

function createBaseZeroConeBuffers(radius: number, height: number, radialSegs: number, heightSegs: number): {
  positions: Float32Array;
  colors: Float32Array;
} {
  const verts: number[] = [];
  for (let iy = 0; iy <= heightSegs; iy += 1) {
    const t = iy / heightSegs;
    const y = t * height;
    const r = radius * (1 - t);
    for (let ix = 0; ix < radialSegs; ix += 1) {
      const ang = (ix / radialSegs) * Math.PI * 2;
      verts.push(Math.cos(ang) * r, y, Math.sin(ang) * r);
    }
  }
  const positions = new Float32Array(verts);
  const colors = new Float32Array(verts.length);
  return { positions, colors };
}

describe('stylizedNatureEngine (Level 6 — Stylized Nature Leap)', () => {
  describe('1. displaceMountainConeVerticesInPlace', () => {
    it('is deterministic, strictly locks y <= 0 base vertices, and creates warm ridge/snow vertex colors', () => {
      const coneA = createBaseZeroConeBuffers(8, 12, 16, 8);
      const coneB = createBaseZeroConeBuffers(8, 12, 16, 8);
      const origA = new Float32Array(coneA.positions);

      const summaryA = displaceMountainConeVerticesInPlace(
        coneA.positions,
        coneA.colors,
        8,
        12,
        42,
        0.34,
      );
      const summaryB = displaceMountainConeVerticesInPlace(
        coneB.positions,
        coneB.colors,
        8,
        12,
        42,
        0.34,
      );

      expect(summaryA).toEqual(summaryB);
      expect(Array.from(coneA.positions)).toEqual(Array.from(coneB.positions));
      expect(Array.from(coneA.colors)).toEqual(Array.from(coneB.colors));
      expect(summaryA.lockedBaseCount).toBe(16);
      expect(summaryA.snowVertexCount).toBeGreaterThan(0);

      let movedMidVertices = 0;
      for (let i = 0; i < summaryA.vertexCount; i += 1) {
        const idx = i * 3;
        const origY = origA[idx + 1];
        expect(Number.isFinite(coneA.positions[idx])).toBe(true);
        expect(Number.isFinite(coneA.positions[idx + 1])).toBe(true);
        expect(Number.isFinite(coneA.positions[idx + 2])).toBe(true);

        if (origY <= 0) {
          // Strict zero gap lock on base ring
          expect(coneA.positions[idx]).toBe(origA[idx]);
          expect(coneA.positions[idx + 1]).toBe(origA[idx + 1]);
          expect(coneA.positions[idx + 2]).toBe(origA[idx + 2]);
        } else if (origY > 2 && origY < 10) {
          const dist = Math.hypot(
            coneA.positions[idx] - origA[idx],
            coneA.positions[idx + 1] - origA[idx + 1],
            coneA.positions[idx + 2] - origA[idx + 2],
          );
          if (dist > 0.05) movedMidVertices += 1;
        }

        // All vertex colors must be finite and clamped [0..1]
        for (let c = 0; c < 3; c += 1) {
          const ch = coneA.colors[idx + c];
          expect(Number.isFinite(ch)).toBe(true);
          expect(ch).toBeGreaterThanOrEqual(0);
          expect(ch).toBeLessThanOrEqual(1);
        }
      }
      expect(movedMidVertices).toBeGreaterThan(20);
    });

    it('locks the bottom ring on centered Three.js ConeGeometry and produces irregular snowlines', () => {
      const geo = new THREE.ConeGeometry(6, 10, 20, 8);
      const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
      const origPos = new Float32Array(posAttr.array as Float32Array);
      const colors = new Float32Array(posAttr.count * 3);

      const summary = displaceMountainConeVerticesInPlace(
        posAttr.array as Float32Array,
        colors,
        6,
        10,
        77,
        0.36,
        { mode: 'alpine' },
      );

      expect(summary.lockedBaseCount).toBeGreaterThan(0);
      expect(summary.snowVertexCount).toBeGreaterThan(0);

      for (let i = 0; i < posAttr.count; i += 1) {
        const oy = origPos[i * 3 + 1];
        if (oy <= -4.9) {
          expect(posAttr.getX(i)).toBe(origPos[i * 3]);
          expect(posAttr.getY(i)).toBe(origPos[i * 3 + 1]);
          expect(posAttr.getZ(i)).toBe(origPos[i * 3 + 2]);
        }
      }
      geo.dispose();
    });

    it('handles non-finite inputs, empty buffers, and alternate volcano/rock modes safely', () => {
      expect(displaceMountainConeVerticesInPlace([], null, Number.NaN, -5, Number.POSITIVE_INFINITY, 99)).toEqual({
        vertexCount: 0,
        lockedBaseCount: 0,
        snowVertexCount: 0,
      });

      const cone = createBaseZeroConeBuffers(4, 6, 8, 4);
      displaceMountainConeVerticesInPlace(
        cone.positions,
        cone.colors,
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.NaN,
        Number.NEGATIVE_INFINITY,
        { mode: 'volcano' },
      );
      for (let i = 0; i < cone.positions.length; i += 1) {
        expect(Number.isFinite(cone.positions[i])).toBe(true);
        expect(Number.isFinite(cone.colors[i])).toBe(true);
      }

      const rock = createBaseZeroConeBuffers(1, 2, 8, 4);
      displaceMountainConeVerticesInPlace(rock.positions, rock.colors, 1, 2, 13, 0.28, { mode: 'rock' });
      for (let i = 0; i < rock.colors.length; i += 3) {
        // Warm rock tone: red >= blue (avoid dead cold slate-gray)
        expect(rock.colors[i]).toBeGreaterThanOrEqual(rock.colors[i + 2]);
      }
    });
  });

  describe('2. generateAlphaCutFoliageTextureData & cached DataTexture lifecycle', () => {
    it('generates deterministic RGBA leaf textures with opaque cores (alpha > 128) and zero-alpha outer gaps', () => {
      expect(STYLIZED_FOLIAGE_ALPHA_TEST).toBe(0.45);
      expect(resolveFoliageTextureSize('low', false)).toBe(128);
      expect(resolveFoliageTextureSize('medium', false)).toBe(128);
      expect(resolveFoliageTextureSize('high', true)).toBe(128);
      expect(resolveFoliageTextureSize('high', false)).toBe(256);

      for (const style of ['cypress', 'broadleaf'] as const) {
        const dataA = generateAlphaCutFoliageTextureData(128, style);
        const dataB = generateAlphaCutFoliageTextureData(128, style);
        expect(dataA.length).toBe(128 * 128 * 4);
        expect(dataA).toEqual(dataB);

        let opaqueCount = 0;
        let transparentCount = 0;
        for (let i = 0; i < dataA.length; i += 4) {
          const a = dataA[i + 3];
          if (a > 128) opaqueCount += 1;
          else if (a === 0) transparentCount += 1;
        }
        expect(opaqueCount).toBeGreaterThan(2500);
        expect(transparentCount).toBeGreaterThan(2500);

        // Center pixel must be solidly opaque foliage
        const centerIdx = (64 * 128 + 64) * 4;
        expect(dataA[centerIdx + 3]).toBeGreaterThan(128);
        // Corner pixel must be fully cut out (alpha === 0)
        expect(dataA[3]).toBe(0);
      }

      // 256x256 and non-finite size fallback
      const hi = generateAlphaCutFoliageTextureData(256, 'cypress');
      expect(hi.length).toBe(256 * 256 * 4);
      const safe = generateAlphaCutFoliageTextureData(Number.NaN, 'broadleaf');
      expect(safe.length).toBe(128 * 128 * 4);
    });

    it('provides valid UVs on all tree canopies and caches/disposes alpha-cut DataTextures cleanly', () => {
      disposeAllAlphaCutFoliageTextures();
      const set = createTreeArchetypeGeometrySet('LOD0');
      for (const species of TREE_SPECIES_LIST) {
        const uvAttr = set.archetypes[species].canopyGeometry.getAttribute('uv');
        expect(uvAttr).toBeDefined();
        expect(uvAttr.count).toBe(set.archetypes[species].canopyGeometry.getAttribute('position').count);
        for (let i = 0; i < uvAttr.array.length; i += 1) {
          expect(Number.isFinite(uvAttr.array[i])).toBe(true);
          expect(uvAttr.array[i]).toBeGreaterThanOrEqual(0);
          expect(uvAttr.array[i]).toBeLessThanOrEqual(1);
        }
      }
      set.dispose();

      const t1 = acquireAlphaCutFoliageDataTexture(128, 'cypress');
      const t2 = acquireAlphaCutFoliageDataTexture(128, 'cypress');
      expect(t1).toBe(t2); // cached instance reused
      expect(t1.colorSpace).toBe(THREE.NoColorSpace);

      const disposeSpy = vi.spyOn(t1, 'dispose');
      releaseAlphaCutFoliageDataTexture(t1);
      expect(disposeSpy).toHaveBeenCalledTimes(0); // still held by t2
      releaseAlphaCutFoliageDataTexture(t2);
      expect(disposeSpy).toHaveBeenCalledTimes(1); // disposed deterministically when refCount hits 0
    });
  });

  describe('3. resolveWildflowerCountForQuality & scatter rules', () => {
    it('returns exact Level 6 wildflower budgets (260 / 140 / 60 / 0)', () => {
      expect(resolveWildflowerCountForQuality('high', false, 'cool', false)).toBe(260);
      expect(resolveWildflowerCountForQuality('high', false, null, false)).toBe(260);
      expect(resolveWildflowerCountForQuality('medium', false, 'cool', false)).toBe(140);
      expect(resolveWildflowerCountForQuality('high', false, 'warm', false)).toBe(140);
      expect(resolveWildflowerCountForQuality('low', false, 'cool', false)).toBe(60);
      expect(resolveWildflowerCountForQuality('high', true, 'cool', false)).toBe(60);
      expect(resolveWildflowerCountForQuality('high', false, 'hot', false)).toBe(60);
      expect(resolveWildflowerCountForQuality('high', false, 'cool', true)).toBe(0);
    });

    it('keeps wildflowers outside water, roads, rivers, and Lv.1 halo with warm palette colors', () => {
      const waterLevel = -8.5;
      const villageX = 0;
      const villageZ = 260;

      const placements = generateStylizedWildflowerPlacements({
        seedKey: 'iran-shahr-test',
        graphicsQuality: 'high',
        isAutoLite: false,
        thermalTier: 'cool',
        isHellMode: false,
        isTownHallLv1: true,
        waterLevel,
        snowLineY: 56,
        playerVillageX: villageX,
        playerVillageZ: villageZ,
        villageClearRadius: 285,
        getGroundY: (x, z) => (x > 450 && z > 450 ? waterLevel - 5 : 10),
        isOnRoad: (x) => Math.abs(x) < 40,
        isInRiver: (_x, z) => Math.abs(z - 120) < 18,
      });

      expect(placements.length).toBe(260);
      const allowedColors = new Set(STYLIZED_WILDFLOWER_PALETTE);
      for (const wf of placements) {
        expect(Number.isFinite(wf.x) && Number.isFinite(wf.y) && Number.isFinite(wf.z)).toBe(true);
        expect(wf.y).toBeGreaterThan(waterLevel);
        expect(Math.hypot(wf.x - villageX, wf.z - villageZ)).toBeGreaterThanOrEqual(310);
        expect(Math.abs(wf.x)).toBeGreaterThanOrEqual(40);
        expect(Math.abs(wf.z - 120)).toBeGreaterThanOrEqual(18);
        expect(allowedColors.has(wf.colorHex)).toBe(true);
      }

      const hellPlacements = generateStylizedWildflowerPlacements({
        graphicsQuality: 'high',
        isHellMode: true,
        getGroundY: () => 10,
      });
      expect(hellPlacements).toEqual([]);
    });
  });

  describe('4. StaticMergedGroup vertex color preservation & waterfall shader precision regression', () => {
    it('preserves per-vertex colors when staticMeshBatcher batches vertexColors meshes', () => {
      const group = new THREE.Group();
      const geoA = new THREE.ConeGeometry(2, 4, 6, 2);
      const posA = geoA.getAttribute('position');
      const colA = new Float32Array(posA.count * 3);
      for (let i = 0; i < posA.count; i += 1) {
        // Distinctive warm ivory top vs lapis bottom
        const isTop = posA.getY(i) > 0.5;
        colA[i * 3] = isTop ? 0.98 : 0.22;
        colA[i * 3 + 1] = isTop ? 0.95 : 0.31;
        colA[i * 3 + 2] = isTop ? 0.90 : 0.45;
      }
      geoA.setAttribute('color', new THREE.BufferAttribute(colA, 3));
      const meshA = new THREE.Mesh(
        geoA,
        new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.8 }),
      );

      const geoB = new THREE.BoxGeometry(1, 1, 1);
      const meshB = new THREE.Mesh(
        geoB,
        new THREE.MeshStandardMaterial({ color: '#c48f65', roughness: 0.8 }),
      );
      group.add(meshA, meshB);
      group.updateMatrixWorld(true);

      const batch = buildStaticBatchFromGroup(group, { preserveUv: false });
      expect(batch.entries.length).toBe(1);
      const mergedColors = batch.entries[0].geometry.getAttribute('color');
      expect(mergedColors).toBeDefined();

      // Verify both top ivory and bottom lapis survived inside the merged matte bucket
      let hasSnow = false;
      let hasLapis = false;
      for (let i = 0; i < mergedColors.count; i += 1) {
        const r = mergedColors.getX(i);
        const b = mergedColors.getZ(i);
        if (r > 0.9 && b > 0.85) hasSnow = true;
        if (r < 0.3 && b > 0.4) hasLapis = true;
      }
      expect(hasSnow).toBe(true);
      expect(hasLapis).toBe(true);

      disposeStaticBatchResult(batch, true);
      geoA.dispose();
      geoB.dispose();
      (meshA.material as THREE.Material).dispose();
      (meshB.material as THREE.Material).dispose();
    });

    it('contains NO manual precision mediump float declarations in waterfall shaders', () => {
      const worldLandmarksSrc = fs.readFileSync(
        path.resolve(process.cwd(), 'src/components/WorldLandmarks3D.tsx'),
        'utf8',
      );
      const shushtarSrc = fs.readFileSync(
        path.resolve(process.cwd(), 'src/components/ShushtarWatermills3D.tsx'),
        'utf8',
      );

      expect(worldLandmarksSrc).toContain('SKY_WATERFALL_FRAGMENT_SHADER');
      expect(worldLandmarksSrc).not.toMatch(/precision\s+mediump\s+float\s*;/);
      expect(shushtarSrc).not.toMatch(/precision\s+mediump\s+float\s*;/);

      // Verify upgraded flow highlights and crest/base foam remain wired
      expect(worldLandmarksSrc).toContain('flowHeight');
      expect(worldLandmarksSrc).toContain('baseSplashFoam');
      expect(shushtarSrc).toContain('uShushtarFlowTime');
    });
  });
});
