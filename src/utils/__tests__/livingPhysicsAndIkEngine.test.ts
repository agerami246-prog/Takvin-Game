import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  MAX_TRAMPLE_POINTS,
  computeFoliageBendOffsetInPlace,
  computeFresnelRimFactor,
  computeSubsurfaceScatterIntensity,
  createFoliageBendOffsetOut,
  createTramplePointBuffer,
  createTwoBoneIkOut,
  resolveLivingPhysicsQualityConfig,
  solveTwoBoneIkInPlace,
  writeTramplePointInPlace,
} from '../livingPhysicsAndIkEngine';
import {
  applyLivingWindShaderToMaterial,
  buildLivingWindVertexChunk,
  buildSubsurfaceScatterFragmentChunk,
  createLivingWindController,
  disposeLivingWindMaterial,
  patchClothAndSssIntoMaterial,
  patchFresnelRimIntoMaterial,
} from '../livingWindShader';

function dist3(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): number {
  return Math.hypot(bx - ax, by - ay, bz - az);
}

function createMockShader() {
  return {
    uniforms: {} as Record<string, { value: unknown }>,
    vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n}',
    fragmentShader:
      '#include <common>\nvoid main() {\n#include <emissivemap_fragment>\n}',
  };
}

describe('livingPhysicsAndIkEngine — Level 4 pure math & solvers', () => {
  describe('solveTwoBoneIkInPlace', () => {
    it('preserves exact bone lengths and reaches target inside reachable workspace', () => {
      const out = createTwoBoneIkOut();
      const lenUpper = 1.4;
      const lenLower = 1.1;
      const ret = solveTwoBoneIkInPlace(
        0, 2, 0, // root
        1.2, 1.3, 0.7, // target
        lenUpper,
        lenLower,
        0, 2.5, 2, // pole
        out,
      );

      // Zero-allocation: exact same object reference returned
      expect(ret).toBe(out);
      expect(dist3(0, 2, 0, out.jointX, out.jointY, out.jointZ)).toBeCloseTo(lenUpper, 5);
      expect(dist3(out.jointX, out.jointY, out.jointZ, out.endX, out.endY, out.endZ)).toBeCloseTo(
        lenLower,
        5,
      );
      expect(dist3(out.endX, out.endY, out.endZ, 1.2, 1.3, 0.7)).toBeLessThan(1e-3);
      expect(Number.isFinite(out.upperAngle)).toBe(true);
      expect(Number.isFinite(out.lowerAngle)).toBe(true);
    });

    it('clamps smoothly to full extension for unreachable far targets without NaN', () => {
      const out = createTwoBoneIkOut();
      const lenUpper = 1.0;
      const lenLower = 0.8;
      solveTwoBoneIkInPlace(0, 0, 0, 10, 0, 0, lenUpper, lenLower, 0, 1, 0, out);

      expect(out.clampedDistance).toBeLessThanOrEqual(lenUpper + lenLower);
      expect(out.clampedDistance).toBeCloseTo(lenUpper + lenLower, 3);
      expect(dist3(0, 0, 0, out.jointX, out.jointY, out.jointZ)).toBeCloseTo(lenUpper, 4);
      expect(dist3(out.jointX, out.jointY, out.jointZ, out.endX, out.endY, out.endZ)).toBeCloseTo(
        lenLower,
        4,
      );
      expect(out.endX).toBeCloseTo(lenUpper + lenLower, 3);
      expect(out.upperAngle).toBeGreaterThanOrEqual(0);
      expect(out.upperAngle).toBeLessThan(0.02);
      expect(Number.isFinite(out.lowerAngle)).toBe(true);
    });

    it('clamps smoothly for too-close targets below |L1 - L2| without NaN', () => {
      const out = createTwoBoneIkOut();
      const lenUpper = 1.5;
      const lenLower = 0.7;
      solveTwoBoneIkInPlace(0, 0, 0, 0.05, 0, 0, lenUpper, lenLower, 0, 1, 0, out);

      expect(out.clampedDistance).toBeGreaterThanOrEqual(Math.abs(lenUpper - lenLower));
      expect(out.clampedDistance).toBeCloseTo(Math.abs(lenUpper - lenLower), 3);
      expect(dist3(0, 0, 0, out.jointX, out.jointY, out.jointZ)).toBeCloseTo(lenUpper, 4);
      expect(dist3(out.jointX, out.jointY, out.jointZ, out.endX, out.endY, out.endZ)).toBeCloseTo(
        lenLower,
        4,
      );
    });

    it('handles collinear pole vectors and corrupt NaN/Infinity/negative inputs safely', () => {
      const out = createTwoBoneIkOut();

      // Collinear pole along root -> target axis
      solveTwoBoneIkInPlace(0, 0, 0, 0, 1.2, 0, 1.0, 1.0, 0, 5, 0, out);
      expect(dist3(0, 0, 0, out.jointX, out.jointY, out.jointZ)).toBeCloseTo(1.0, 4);
      expect(dist3(out.jointX, out.jointY, out.jointZ, out.endX, out.endY, out.endZ)).toBeCloseTo(
        1.0,
        4,
      );

      // Corrupt inputs
      solveTwoBoneIkInPlace(
        Number.NaN,
        Number.POSITIVE_INFINITY,
        0,
        Number.NEGATIVE_INFINITY,
        Number.NaN,
        1,
        -1.2,
        Number.NaN,
        Number.NaN,
        Number.NaN,
        Number.NaN,
        out,
      );
      expect(Number.isFinite(out.jointX)).toBe(true);
      expect(Number.isFinite(out.jointY)).toBe(true);
      expect(Number.isFinite(out.jointZ)).toBe(true);
      expect(Number.isFinite(out.endX)).toBe(true);
      expect(Number.isFinite(out.endY)).toBe(true);
      expect(Number.isFinite(out.endZ)).toBe(true);
      expect(Number.isFinite(out.upperAngle)).toBe(true);
      expect(Number.isFinite(out.lowerAngle)).toBe(true);
    });
  });

  describe('computeFoliageBendOffsetInPlace', () => {
    it('bends strictly away from actor inside radius and returns zero outside radius', () => {
      const buf = createTramplePointBuffer();
      const out = createFoliageBendOffsetOut();
      writeTramplePointInPlace(buf, 0, 10, 20, 8, 1.0);

      // Foliage at +X relative to actor -> must bend +X, press down slightly (-Y)
      const ret = computeFoliageBendOffsetInPlace(12, 20, buf.data, 1, 1.2, out);
      expect(ret).toBe(out);
      expect(out.x).toBeGreaterThan(0);
      expect(Math.abs(out.z)).toBeLessThan(1e-5);
      expect(out.y).toBeLessThan(0);
      expect(out.magnitude).toBeGreaterThan(0);
      expect(out.magnitude).toBeLessThanOrEqual(1);

      // Foliage strictly outside radius -> zero displacement
      computeFoliageBendOffsetInPlace(25, 20, buf.data, 1, 1.2, out);
      expect(out.x).toBe(0);
      expect(out.y).toBe(0);
      expect(out.z).toBe(0);
      expect(out.magnitude).toBe(0);
    });

    it('clamps horizontal displacement to maxBend across overlapping trample points', () => {
      const buf = createTramplePointBuffer();
      const out = createFoliageBendOffsetOut();
      for (let i = 0; i < MAX_TRAMPLE_POINTS; i += 1) {
        writeTramplePointInPlace(buf, i, 0, 0, 12, 2.0);
      }
      const maxBend = 1.15;
      computeFoliageBendOffsetInPlace(0.5, 0.25, buf.data, MAX_TRAMPLE_POINTS, maxBend, out);
      expect(Math.hypot(out.x, out.z)).toBeLessThanOrEqual(maxBend + 1e-5);
      expect(out.magnitude).toBeCloseTo(1, 5);
    });

    it('handles empty buffers and NaN/Infinity inputs without corrupting output', () => {
      const out = createFoliageBendOffsetOut();
      computeFoliageBendOffsetInPlace(Number.NaN, Number.POSITIVE_INFINITY, [], 6, 1.0, out);
      expect(out.x).toBe(0);
      expect(out.y).toBe(0);
      expect(out.z).toBe(0);
      expect(out.magnitude).toBe(0);

      computeFoliageBendOffsetInPlace(0, 0, [Number.NaN, 0, -5, Number.POSITIVE_INFINITY], 1, -2, out);
      expect(Number.isFinite(out.x)).toBe(true);
      expect(Number.isFinite(out.y)).toBe(true);
      expect(Number.isFinite(out.z)).toBe(true);
      expect(out.magnitude).toBe(0);
    });
  });

  describe('computeSubsurfaceScatterIntensity & computeFresnelRimFactor', () => {
    it('peaks SSS during backlighting and stays clamped in [0..1]', () => {
      const backlit = computeSubsurfaceScatterIntensity(-1, -1, 1);
      const frontlit = computeSubsurfaceScatterIntensity(1, 1, 1);
      const opaque = computeSubsurfaceScatterIntensity(-1, -1, 0);
      const corrupt = computeSubsurfaceScatterIntensity(Number.NaN, Number.POSITIVE_INFINITY, 99);

      expect(backlit).toBeCloseTo(1, 5);
      expect(frontlit).toBeLessThan(0.15);
      expect(backlit).toBeGreaterThan(frontlit);
      expect(opaque).toBe(0);
      expect(corrupt).toBeGreaterThanOrEqual(0);
      expect(corrupt).toBeLessThanOrEqual(1);
    });

    it('computes Fresnel rim 0 at facing, 1 at grazing, clamped safely', () => {
      expect(computeFresnelRimFactor(1, 2.5)).toBeCloseTo(0, 5);
      expect(computeFresnelRimFactor(0, 2.5)).toBeCloseTo(1, 5);
      expect(computeFresnelRimFactor(-0.5, 2.5)).toBeCloseTo(1, 5);
      expect(computeFresnelRimFactor(0.5, 2.0)).toBeCloseTo(0.25, 5);
      expect(Number.isFinite(computeFresnelRimFactor(Number.NaN, Number.NaN))).toBe(true);
    });
  });

  describe('resolveLivingPhysicsQualityConfig', () => {
    it('matches exact Level 4 quality tiers, Auto-Lite, hot thermal tier, and reduced motion', () => {
      const high = resolveLivingPhysicsQualityConfig('high', false, 'cool', false);
      expect(high).toEqual({
        enableCloth: true,
        clothTwoFrequency: true,
        enableSss: true,
        sssFullSunDir: true,
        enableFoliageBend: true,
        maxTramplePoints: 6,
        enableFresnelRim: true,
        fresnelIntensityScale: 1.0,
        enableAnalyticalIk: true,
      });

      const medium = resolveLivingPhysicsQualityConfig('medium', false, 'cool', false);
      expect(medium).toEqual({
        enableCloth: true,
        clothTwoFrequency: false,
        enableSss: true,
        sssFullSunDir: false,
        enableFoliageBend: true,
        maxTramplePoints: 4,
        enableFresnelRim: true,
        fresnelIntensityScale: 0.9,
        enableAnalyticalIk: true,
      });

      const low = resolveLivingPhysicsQualityConfig('low', false, 'cool', false);
      expect(low.enableCloth).toBe(true);
      expect(low.clothTwoFrequency).toBe(false);
      expect(low.enableSss).toBe(false);
      expect(low.enableFoliageBend).toBe(false);
      expect(low.maxTramplePoints).toBe(0);
      expect(low.enableFresnelRim).toBe(true);
      expect(low.enableAnalyticalIk).toBe(false);

      const autoLite = resolveLivingPhysicsQualityConfig('high', true, 'cool', false);
      expect(autoLite).toEqual(low);

      const hot = resolveLivingPhysicsQualityConfig('high', false, 'hot', false);
      expect(hot).toEqual(low);

      const reduced = resolveLivingPhysicsQualityConfig('high', false, 'cool', true);
      expect(reduced.enableCloth).toBe(false);
      expect(reduced.enableFoliageBend).toBe(false);
      expect(reduced.maxTramplePoints).toBe(0);
      expect(reduced.enableAnalyticalIk).toBe(false);
      expect(reduced.enableFresnelRim).toBe(true);
    });
  });
});

describe('livingWindShader — Level 4 cloth, SSS, trample & Fresnel integration', () => {
  it('mutates trample points & sun direction zero-allocation and freezes on prefersReducedMotion', () => {
    const controller = createLivingWindController(0.35);
    const slotRef = controller.uniforms.uTramplePoints.value[2];
    const sunRef = controller.uniforms.uSunDir.value;

    controller.setTramplePointInPlace(2, 14, -8, 11, 1.1);
    controller.setTrampleCount(3);
    controller.setSunDirection(0, 3, 4);

    // Exact same object identities retained (zero allocation)
    expect(controller.uniforms.uTramplePoints.value[2]).toBe(slotRef);
    expect(controller.uniforms.uSunDir.value).toBe(sunRef);
    expect(slotRef.x).toBe(14);
    expect(slotRef.y).toBe(-8);
    expect(slotRef.z).toBe(11);
    expect(slotRef.w).toBeCloseTo(1.1, 5);
    expect(controller.uniforms.uTrampleCount.value).toBe(3);
    expect(sunRef.length()).toBeCloseTo(1, 5);

    const timeBefore = controller.getElapsedTime();
    controller.update(0.016, { prefersReducedMotion: true, trampleCount: 5, windStrength: 0.9 });
    expect(controller.getElapsedTime()).toBe(timeBefore);
    expect(controller.getStrength()).toBe(0);
    expect(controller.uniforms.uTrampleCount.value).toBe(0);
  });

  it('injects uTramplePoints into grass vertex shader and SSS into foliage/flag fragment shader', () => {
    const grassChunk = buildLivingWindVertexChunk('grass', { enableFoliageBend: true });
    expect(grassChunk).toContain('uTramplePoints');
    expect(grassChunk).toContain('uTrampleCount');
    expect(grassChunk).toContain('takvinInstScaleXZ');

    const sssFrag = buildSubsurfaceScatterFragmentChunk();
    expect(sssFrag).toContain('vTakvinSunView');
    expect(sssFrag).toContain('totalEmissiveRadiance');

    const controller = createLivingWindController();
    const mat = new THREE.MeshStandardMaterial();
    applyLivingWindShaderToMaterial(mat, controller, {
      mode: 'foliage',
      enableSss: true,
    });
    const shader = createMockShader();
    mat.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
    expect(shader.uniforms.uSunDir).toBe(controller.uniforms.uSunDir);
    expect(shader.vertexShader).toContain('vTakvinSunView');
    expect(shader.fragmentShader).toContain('uSssStrength');
    disposeLivingWindMaterial(mat);
  });

  it('patches cloth simulation + optional sail height/luminance masks + SSS', () => {
    const mat = new THREE.MeshStandardMaterial();
    const refs = patchClothAndSssIntoMaterial(mat, {
      pinAxis: 'y',
      pinStart: 1.05,
      pinEnd: 3.65,
      minLocalY: 1.05,
      minColorLuminance: 0.55,
      enableSss: true,
      twoFrequency: true,
      sssStrength: 0.4,
    });

    const shader = createMockShader();
    mat.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);

    expect(shader.uniforms.uClothTime).toBe(refs.uClothTime);
    expect(shader.vertexShader).toContain('position.y');
    expect(shader.vertexShader).toContain('takvinClothYMask');
    expect(shader.vertexShader).toContain('takvinClothLum');
    expect(shader.fragmentShader).toContain('vTakvinClothMask');
    expect(shader.fragmentShader).toContain('uSssColor');
    disposeLivingWindMaterial(mat);
    expect(mat.userData.takvinClothRefs).toBeUndefined();
  });

  it('patches Fresnel Rim idempotently and chains existing onBeforeCompile safely', () => {
    const mat = new THREE.MeshStandardMaterial();
    let prevCalled = 0;
    mat.onBeforeCompile = () => {
      prevCalled += 1;
    };

    patchFresnelRimIntoMaterial(mat, {
      rimColorHex: '#38bdf8',
      rimPower: 2.6,
      rimIntensity: 0.5,
    });
    // Second call must be a no-op (idempotent)
    patchFresnelRimIntoMaterial(mat, {
      rimColorHex: '#f43f5e',
      rimPower: 3.0,
      rimIntensity: 0.9,
    });

    expect(mat.userData.takvinFresnelColor).toBe('#38bdf8');
    const shader = createMockShader();
    mat.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
    expect(prevCalled).toBe(1);
    expect(shader.fragmentShader).toContain('uTakvinRimColor');
    expect(shader.fragmentShader).toContain('uTakvinRimPower');
    expect(shader.fragmentShader).toContain('uTakvinRimIntensity');
    disposeLivingWindMaterial(mat);
    expect(mat.userData.takvinFresnelPatched).toBe(false);
  });
});
