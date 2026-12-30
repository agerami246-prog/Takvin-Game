import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  TREE_LOD_TRIANGLE_BUDGETS,
  TREE_SPECIES_LIST,
  TREE_SPECIES_PROFILES,
  countGeometryTriangles,
  createTreeArchetypeGeometry,
  createTreeArchetypeGeometrySet,
  resolveTreeLodLevel,
  resolveTreeSpeciesForPlacement,
} from '../proceduralTreeArchetypeEngine';
import {
  DEFAULT_WIND_BASE_STRENGTH,
  MAX_WIND_STRENGTH,
  applyLivingWindShaderToMaterial,
  buildLivingWindVertexChunk,
  createLivingWindController,
  disposeLivingWindMaterial,
  getLivingWindProgramCacheKey,
  resolveWindStrengthFromSensory,
  sanitizeWindStrength,
  shouldEnableLivingWindShader,
} from '../livingWindShader';

function assertFiniteBufferAttributes(geometry: THREE.BufferGeometry): void {
  const pos = geometry.getAttribute('position');
  const norm = geometry.getAttribute('normal');
  expect(pos).toBeDefined();
  expect(norm).toBeDefined();
  expect(pos.count).toBeGreaterThan(0);
  expect(norm.count).toBe(pos.count);

  const posArr = pos.array as ArrayLike<number>;
  for (let i = 0; i < posArr.length; i += 1) {
    expect(Number.isFinite(posArr[i])).toBe(true);
  }
  const normArr = norm.array as ArrayLike<number>;
  for (let i = 0; i < normArr.length; i += 1) {
    expect(Number.isFinite(normArr[i])).toBe(true);
  }
}

describe('proceduralTreeArchetypeEngine', () => {
  it('generates all 3 species for LOD0 and LOD1 strictly within triangle budgets and grounded pivot', () => {
    for (const lod of ['LOD0', 'LOD1'] as const) {
      const set = createTreeArchetypeGeometrySet(lod);
      expect(set.lod).toBe(lod);
      expect(set.isDisposed()).toBe(false);

      for (const species of TREE_SPECIES_LIST) {
        const tree = set.archetypes[species];
        expect(tree.species).toBe(species);
        expect(tree.lod).toBe(lod);
        expect(tree.trunkTriangles).toBeGreaterThan(0);
        expect(tree.canopyTriangles).toBeGreaterThan(0);
        expect(tree.totalTriangles).toBe(
          countGeometryTriangles(tree.trunkGeometry) + countGeometryTriangles(tree.canopyGeometry),
        );
        expect(tree.totalTriangles).toBeLessThanOrEqual(TREE_LOD_TRIANGLE_BUDGETS[lod]);

        // Grounded collar slightly below y=0 prevents floating roots on steep terrain
        expect(tree.minY).toBeLessThanOrEqual(0);
        expect(tree.minY).toBeGreaterThanOrEqual(-0.2);
        expect(tree.maxY).toBeGreaterThan(1.8);

        assertFiniteBufferAttributes(tree.trunkGeometry);
        assertFiniteBufferAttributes(tree.canopyGeometry);
        expect(tree.canopyGeometry.getAttribute('color')).toBeDefined();
      }

      set.dispose();
      expect(set.isDisposed()).toBe(true);
      // Idempotent second dispose
      expect(() => set.dispose()).not.toThrow();
    }
  });

  it('guarantees LOD1 is strictly lighter than LOD0 for every tree species', () => {
    for (const species of TREE_SPECIES_LIST) {
      const hi = createTreeArchetypeGeometry(species, 'LOD0');
      const lo = createTreeArchetypeGeometry(species, 'LOD1');
      expect(lo.totalTriangles).toBeLessThan(hi.totalTriangles);
      expect(lo.canopyTriangles).toBeLessThan(hi.canopyTriangles);

      const trunkDisposeSpy = vi.spyOn(hi.trunkGeometry, 'dispose');
      const canopyDisposeSpy = vi.spyOn(hi.canopyGeometry, 'dispose');
      hi.dispose();
      hi.dispose();
      expect(trunkDisposeSpy).toHaveBeenCalledTimes(1);
      expect(canopyDisposeSpy).toHaveBeenCalledTimes(1);
      lo.dispose();
    }
  });

  it('selects correct biome species for Iran-Shahr, cold climates (ET/Dfc), and tropical/oasis (Af)', () => {
    // Iran-Shahr temperate plains favor Persian cypress/plane trees
    expect(
      resolveTreeSpeciesForPlacement({
        isIranShahr: true,
        climateCode: 'Csa',
        biomeTheme: 'balanced',
        elevationY: 16,
        oceanLevel: 0,
        snowLineY: 70,
        arcticWeight: 0,
        desertWeight: 0.05,
        riverBankBlend: 0.05,
        sampleIndex: 3,
      }),
    ).toBe('temperate_cypress_plane');

    // Cold climates ET & Dfc always pick alpine_pine
    expect(
      resolveTreeSpeciesForPlacement({
        isIranShahr: true,
        climateCode: 'ET',
        elevationY: 22,
        oceanLevel: 0,
        snowLineY: 70,
      }),
    ).toBe('alpine_pine');
    expect(
      resolveTreeSpeciesForPlacement({
        isIranShahr: false,
        climateCode: 'Dfc',
        elevationY: 14,
        oceanLevel: 0,
        snowLineY: 70,
      }),
    ).toBe('alpine_pine');

    // High elevation ridge near snowline picks alpine_pine
    expect(
      resolveTreeSpeciesForPlacement({
        isIranShahr: false,
        climateCode: 'Csa',
        elevationY: 56,
        oceanLevel: 0,
        snowLineY: 70,
      }),
    ).toBe('alpine_pine');

    // Tropical climate Af & desert riverbank oasis pick tropical_palm
    expect(
      resolveTreeSpeciesForPlacement({
        isIranShahr: false,
        climateCode: 'Af',
        elevationY: 8,
        oceanLevel: 0,
        snowLineY: 70,
        sampleIndex: 2,
      }),
    ).toBe('tropical_palm');
    expect(
      resolveTreeSpeciesForPlacement({
        isIranShahr: false,
        climateCode: 'BWh',
        elevationY: 7,
        oceanLevel: 0,
        snowLineY: 70,
        desertWeight: 0.65,
        riverBankBlend: 0.25,
        sampleIndex: 1,
      }),
    ).toBe('tropical_palm');
  });

  it('guards non-finite inputs and resolves LOD1 on low/Auto-Lite', () => {
    expect(resolveTreeLodLevel('high', false)).toBe('LOD0');
    expect(resolveTreeLodLevel('medium', false)).toBe('LOD0');
    expect(resolveTreeLodLevel('low', false)).toBe('LOD1');
    expect(resolveTreeLodLevel('high', true)).toBe('LOD1');

    const safeSpecies = resolveTreeSpeciesForPlacement({
      elevationY: Number.NaN,
      oceanLevel: Number.POSITIVE_INFINITY,
      snowLineY: Number.NEGATIVE_INFINITY,
      arcticWeight: Number.NaN,
      desertWeight: -5,
      riverBankBlend: Number.POSITIVE_INFINITY,
      sampleIndex: Number.NaN,
    });
    expect(TREE_SPECIES_LIST).toContain(safeSpecies);
    expect(TREE_SPECIES_PROFILES[safeSpecies].approxHeight).toBeGreaterThan(2);
  });

  it('produces identical deterministic geometry vertices across repeated calls', () => {
    for (const species of TREE_SPECIES_LIST) {
      const a = createTreeArchetypeGeometry(species, 'LOD0');
      const b = createTreeArchetypeGeometry(species, 'LOD0');
      expect(a.totalTriangles).toBe(b.totalTriangles);
      expect(Array.from(a.canopyGeometry.getAttribute('position').array)).toEqual(
        Array.from(b.canopyGeometry.getAttribute('position').array),
      );
      a.dispose();
      b.dispose();
    }
  });
});

describe('livingWindShader', () => {
  it('freezes uWindTime completely when prefersReducedMotion is true', () => {
    const ctrl = createLivingWindController(0.5);
    ctrl.update(0.016, { prefersReducedMotion: false, enabled: true, windStrength: 0.6 });
    const pausedTime = ctrl.getElapsedTime();
    expect(pausedTime).toBeCloseTo(0.016, 6);
    expect(ctrl.getStrength()).toBeCloseTo(0.6, 6);

    for (let i = 0; i < 60; i += 1) {
      ctrl.update(0.033, { prefersReducedMotion: true, enabled: true, windStrength: 1.2 });
    }
    expect(ctrl.getElapsedTime()).toBe(pausedTime);
    expect(ctrl.getStrength()).toBe(0);
    expect(shouldEnableLivingWindShader('high', false, true)).toBe(false);
    expect(shouldEnableLivingWindShader('low', false, false)).toBe(false);
    expect(shouldEnableLivingWindShader('high', true, false)).toBe(false);
    expect(shouldEnableLivingWindShader('medium', false, false)).toBe(true);
  });

  it('sanitizes NaN, Infinity, and negative windStrength and dt safely', () => {
    expect(sanitizeWindStrength(Number.NaN)).toBe(DEFAULT_WIND_BASE_STRENGTH);
    expect(sanitizeWindStrength(Number.POSITIVE_INFINITY)).toBe(DEFAULT_WIND_BASE_STRENGTH);
    expect(sanitizeWindStrength(-3)).toBe(0);
    expect(sanitizeWindStrength(99)).toBe(MAX_WIND_STRENGTH);

    expect(resolveWindStrengthFromSensory(Number.NaN, 0.3)).toBeCloseTo(0.3, 6);
    expect(resolveWindStrengthFromSensory(-1, 0.3)).toBeCloseTo(0.3, 6);
    expect(resolveWindStrengthFromSensory(0.065, 0.28)).toBeGreaterThan(1.0);
    expect(resolveWindStrengthFromSensory(10, 0.28)).toBeLessThanOrEqual(MAX_WIND_STRENGTH);

    const ctrl = createLivingWindController(0.4);
    ctrl.update(Number.NaN, { windStrength: Number.NaN, dirX: Number.NaN, dirZ: Number.POSITIVE_INFINITY });
    expect(ctrl.getElapsedTime()).toBe(0);
    expect(Number.isFinite(ctrl.getStrength())).toBe(true);
    expect(ctrl.getStrength()).toBeCloseTo(0.4, 6);

    ctrl.update(Number.POSITIVE_INFINITY, { windStrength: Number.POSITIVE_INFINITY });
    expect(ctrl.getElapsedTime()).toBe(0);
    expect(ctrl.getStrength()).toBeCloseTo(0.4, 6);

    ctrl.update(-0.5, { windStrength: -4 });
    expect(ctrl.getElapsedTime()).toBe(0);
    expect(ctrl.getStrength()).toBe(0);
  });

  it('mutates shared uniform refs in-place with zero object replacement (Zero-Allocation)', () => {
    const ctrl = createLivingWindController(0.35);
    const timeRef = ctrl.uniforms.uWindTime;
    const strengthRef = ctrl.uniforms.uWindStrength;
    const dirXRef = ctrl.uniforms.uWindDirX;
    const dirZRef = ctrl.uniforms.uWindDirZ;

    const options = {
      prefersReducedMotion: false,
      enabled: true,
      windStrength: 0.72,
      dirX: 1,
      dirZ: 1,
    };

    for (let i = 0; i < 200; i += 1) {
      ctrl.update(0.016, options);
    }

    expect(ctrl.uniforms.uWindTime).toBe(timeRef);
    expect(ctrl.uniforms.uWindStrength).toBe(strengthRef);
    expect(ctrl.uniforms.uWindDirX).toBe(dirXRef);
    expect(ctrl.uniforms.uWindDirZ).toBe(dirZRef);
    expect(timeRef.value).toBeCloseTo(200 * 0.016, 4);
    expect(strengthRef.value).toBeCloseTo(0.72, 6);
    expect(Math.hypot(dirXRef.value, dirZRef.value)).toBeCloseTo(1, 5);
  });

  it('injects PBR-safe vertex sway via onBeforeCompile for foliage, grass, and flag modes and disposes cleanly', () => {
    const ctrl = createLivingWindController(0.5);
    for (const mode of ['foliage', 'grass', 'flag'] as const) {
      const mat = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.8 });
      applyLivingWindShaderToMaterial(mat, ctrl, { mode, enabled: true });

      expect(mat.customProgramCacheKey()).toBe(getLivingWindProgramCacheKey(mode, true));

      const mockShader = {
        uniforms: {} as Record<string, { value: number }>,
        vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n}',
        fragmentShader: 'void main() {}',
      };
      mat.onBeforeCompile(mockShader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);

      expect(mockShader.uniforms.uWindTime).toBe(ctrl.uniforms.uWindTime);
      expect(mockShader.uniforms.uWindStrength).toBe(ctrl.uniforms.uWindStrength);
      expect(mockShader.vertexShader).toContain('uniform float uWindTime;');
      expect(mockShader.vertexShader).toContain('USE_INSTANCING');
      expect(buildLivingWindVertexChunk(mode)).toContain('transformed.');

      const disposeSpy = vi.spyOn(mat, 'dispose');
      disposeLivingWindMaterial(mat);
      expect(disposeSpy).toHaveBeenCalledTimes(1);
      expect(mat.userData.livingWindEnabled).toBe(false);
    }

    // Disabled mode skips GLSL injection cleanly
    const offMat = new THREE.MeshStandardMaterial();
    applyLivingWindShaderToMaterial(offMat, ctrl, { mode: 'foliage', enabled: false });
    expect(offMat.customProgramCacheKey()).toBe(getLivingWindProgramCacheKey('foliage', false));
    const untouchedShader = {
      uniforms: {} as Record<string, { value: number }>,
      vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n}',
    };
    offMat.onBeforeCompile(
      untouchedShader as unknown as THREE.WebGLProgramParametersWithUniforms,
      null as unknown as THREE.WebGLRenderer,
    );
    expect(untouchedShader.uniforms.uWindTime).toBeUndefined();
    disposeLivingWindMaterial(offMat);
  });
});
