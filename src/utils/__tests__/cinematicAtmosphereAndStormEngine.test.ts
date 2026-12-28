import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  DEFAULT_LIGHTNING_MAX_SEGMENTS,
  HEIGHT_FOG_CACHE_VERSION,
  computeHeightFogFactor,
  createFinalToneMappingCalibrationOut,
  createSharedHeightFogUniforms,
  createVolumetricCloudParamsOut,
  generateFractalLightningBoltInPlace,
  patchHeightFogIntoShader,
  resolveFinalToneMappingCalibration,
  resolveVolumetricCloudParamsInPlace,
  shouldRenderFractalLightning,
  updateSharedHeightFogUniforms,
} from '../cinematicAtmosphereAndStormEngine';
import {
  computeCinematicExposure,
  resolveRendererToneMappingMode,
  supportsAgxToneMapping,
} from '../stylizedWaterShader';

describe('cinematicAtmosphereAndStormEngine — 3D Fractal Lightning', () => {
  it('produces deterministic, bounded bolt geometry with exact start and end trunk connection', () => {
    const bufA = new Float32Array(DEFAULT_LIGHTNING_MAX_SEGMENTS * 6);
    const bufB = new Float32Array(DEFAULT_LIGHTNING_MAX_SEGMENTS * 6);

    const countA = generateFractalLightningBoltInPlace(
      10,
      240,
      -20,
      45,
      -4,
      30,
      42,
      DEFAULT_LIGHTNING_MAX_SEGMENTS,
      bufA,
    );
    const countB = generateFractalLightningBoltInPlace(
      10,
      240,
      -20,
      45,
      -4,
      30,
      42,
      DEFAULT_LIGHTNING_MAX_SEGMENTS,
      bufB,
    );

    expect(countA).toBeGreaterThan(8);
    expect(countA).toBeLessThanOrEqual(DEFAULT_LIGHTNING_MAX_SEGMENTS);
    expect(countA).toBe(countB);

    // Bit-identical determinism for same seed
    for (let i = 0; i < countA * 6; i += 1) {
      expect(bufA[i]).toBe(bufB[i]);
      expect(Number.isFinite(bufA[i])).toBe(true);
    }

    // First vertex strictly matches start point
    expect(bufA[0]).toBeCloseTo(10, 5);
    expect(bufA[1]).toBeCloseTo(240, 5);
    expect(bufA[2]).toBeCloseTo(-20, 5);

    // At least one trunk segment endpoint strictly matches target end point
    let foundEnd = false;
    for (let s = 0; s < countA; s += 1) {
      const base = s * 6;
      if (
        Math.abs(bufA[base + 3] - 45) < 1e-4 &&
        Math.abs(bufA[base + 4] - -4) < 1e-4 &&
        Math.abs(bufA[base + 5] - 30) < 1e-4
      ) {
        foundEnd = true;
        break;
      }
    }
    expect(foundEnd).toBe(true);

    // Different seed changes internal fractal shape
    const bufC = new Float32Array(DEFAULT_LIGHTNING_MAX_SEGMENTS * 6);
    const countC = generateFractalLightningBoltInPlace(
      10,
      240,
      -20,
      45,
      -4,
      30,
      99,
      DEFAULT_LIGHTNING_MAX_SEGMENTS,
      bufC,
    );
    expect(countC).toBeGreaterThan(8);
    let anyDiff = false;
    for (let i = 3; i < Math.min(countA, countC) * 6; i += 1) {
      if (Math.abs(bufA[i] - bufC[i]) > 0.01) {
        anyDiff = true;
        break;
      }
    }
    expect(anyDiff).toBe(true);
  });

  it('guards against non-finite inputs, tiny buffers, and caps strictly at maxSegments', () => {
    const smallBuf = new Float32Array(12 * 6);
    const count = generateFractalLightningBoltInPlace(
      Number.NaN,
      Number.POSITIVE_INFINITY,
      0,
      50,
      Number.NEGATIVE_INFINITY,
      10,
      Number.NaN,
      999,
      smallBuf,
    );
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThanOrEqual(12);
    for (let i = 0; i < count * 6; i += 1) {
      expect(Number.isFinite(smallBuf[i])).toBe(true);
    }

    expect(
      generateFractalLightningBoltInPlace(0, 100, 0, 0, 0, 0, 1, 0, smallBuf),
    ).toBe(0);
    expect(
      generateFractalLightningBoltInPlace(0, 100, 0, 0, 0, 0, 1, 8, new Float32Array(3)),
    ).toBe(0);
  });

  it('enforces all hard safety guards on shouldRenderFractalLightning', () => {
    const base = {
      targetMode: 'storm_lightning',
      stormWeight: 0.85,
      lightningFlashIntensity: 0.42,
      prefersReducedMotion: false,
      mainHouseLevel: 2,
      graphicsQuality: 'high',
      isAutoLite: false,
      thermalTier: 'cool',
      isModalOverlayOpen: false,
      isHellModeActive: false,
      isUnderwater: false,
      isOrbitalSpace: false,
    };

    expect(shouldRenderFractalLightning(base)).toBe(true);
    expect(shouldRenderFractalLightning({ ...base, targetMode: 'rain' })).toBe(false);
    expect(shouldRenderFractalLightning({ ...base, targetMode: 'clear' })).toBe(false);
    expect(shouldRenderFractalLightning({ ...base, prefersReducedMotion: true })).toBe(false);
    expect(shouldRenderFractalLightning({ ...base, mainHouseLevel: 1 })).toBe(false);
    expect(shouldRenderFractalLightning({ ...base, graphicsQuality: 'low' })).toBe(false);
    expect(shouldRenderFractalLightning({ ...base, isAutoLite: true })).toBe(false);
    expect(shouldRenderFractalLightning({ ...base, thermalTier: 'hot' })).toBe(false);
    expect(shouldRenderFractalLightning({ ...base, isModalOverlayOpen: true })).toBe(false);
    expect(shouldRenderFractalLightning({ ...base, isHellModeActive: true })).toBe(false);
    expect(shouldRenderFractalLightning({ ...base, isUnderwater: true })).toBe(false);
    expect(shouldRenderFractalLightning({ ...base, isOrbitalSpace: true })).toBe(false);
    expect(shouldRenderFractalLightning({ ...base, lightningFlashIntensity: 0 })).toBe(false);
    expect(shouldRenderFractalLightning({ ...base, stormWeight: 0.1 })).toBe(false);
    expect(shouldRenderFractalLightning(null)).toBe(false);
  });
});

describe('cinematicAtmosphereAndStormEngine — Height-Based Fog', () => {
  it('peaks in valleys/water level, fades completely on mountain peaks, and stays clamped', () => {
    const valley = computeHeightFogFactor(-12, -6, 44, 0.32);
    const shore = computeHeightFogFactor(-6, -6, 44, 0.32);
    const midSlope = computeHeightFogFactor(16, -6, 44, 0.32);
    const highRidge = computeHeightFogFactor(38, -6, 44, 0.32);
    const peak = computeHeightFogFactor(90, -6, 44, 0.32);

    expect(valley).toBeCloseTo(0.32, 5);
    expect(shore).toBeCloseTo(0.32, 5);
    expect(midSlope).toBeGreaterThan(0);
    expect(midSlope).toBeLessThan(shore);
    expect(highRidge).toBeCloseTo(0, 5);
    expect(peak).toBe(0);

    // Non-finite and negative guards
    expect(computeHeightFogFactor(Number.NaN, -6, 0, 0.35)).toBeGreaterThanOrEqual(0);
    expect(computeHeightFogFactor(Number.NEGATIVE_INFINITY, -6, 40, -1)).toBe(0);
    expect(computeHeightFogFactor(-10, -6, 40, 2.5)).toBeLessThanOrEqual(1);
  });

  it('patches height fog idempotently and suppresses density in Hell, Underwater, and Orbital modes', () => {
    const uniforms = createSharedHeightFogUniforms();
    const mockShader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: '#include <common>\nvoid main() {\n#include <project_vertex>\n}',
      fragmentShader: '#include <common>\nvoid main() {\n#include <fog_fragment>\n}',
    };

    patchHeightFogIntoShader(mockShader, uniforms);
    const fragOnce = mockShader.fragmentShader;
    const vertOnce = mockShader.vertexShader;
    patchHeightFogIntoShader(mockShader, uniforms);

    expect(mockShader.fragmentShader).toBe(fragOnce);
    expect(mockShader.vertexShader).toBe(vertOnce);
    expect(mockShader.fragmentShader).toContain('uHeightFogMaxDensity');
    expect(mockShader.uniforms.uHeightFogMaxDensity).toBe(uniforms.uHeightFogMaxDensity);
    expect(HEIGHT_FOG_CACHE_VERSION).toBe('hf1');

    updateSharedHeightFogUniforms({
      baseHeight: -6,
      falloffHeight: 44,
      colorR: 0.7,
      colorG: 0.8,
      colorB: 0.9,
      fogNear: 420,
      fogFar: 1680,
      stormWeight: 0.6,
      rainWeight: 0.5,
    }, uniforms);
    expect(uniforms.uHeightFogMaxDensity.value).toBeGreaterThan(0.2);

    updateSharedHeightFogUniforms({ isHellMode: true }, uniforms);
    expect(uniforms.uHeightFogMaxDensity.value).toBe(0);

    updateSharedHeightFogUniforms({ isUnderwater: true }, uniforms);
    expect(uniforms.uHeightFogMaxDensity.value).toBe(0);

    updateSharedHeightFogUniforms({ isOrbitalSpace: true }, uniforms);
    expect(uniforms.uHeightFogMaxDensity.value).toBe(0);
  });
});

describe('cinematicAtmosphereAndStormEngine — Volumetric Cloud Params', () => {
  it('scales octave counts across low/medium/high and darkens clouds during storm with zero allocations', () => {
    const out = createVolumetricCloudParamsOut();

    const refLow = resolveVolumetricCloudParamsInPlace(0.25, 0, 0, 'low', out);
    expect(refLow).toBe(out);
    expect(out.octaveCount).toBe(1);
    const sunnyCoverage = out.coverage;
    const sunnyDarkening = out.darkening;
    const sunnySilver = out.silverLiningIntensity;

    resolveVolumetricCloudParamsInPlace(0.25, 0, 0, 'medium', out);
    expect(out.octaveCount).toBe(2);

    resolveVolumetricCloudParamsInPlace(0.8, 0.9, 0.1, 'high', out);
    expect(out.octaveCount).toBe(3);
    expect(out.coverage).toBeGreaterThan(sunnyCoverage);
    expect(out.darkening).toBeGreaterThan(sunnyDarkening);

    resolveVolumetricCloudParamsInPlace(0.3, 0, 1.0, 'high', out);
    expect(out.silverLiningIntensity).toBeLessThan(sunnySilver);

    // Non-finite inputs stay safely bounded
    resolveVolumetricCloudParamsInPlace(Number.NaN, Number.POSITIVE_INFINITY, -5, 'invalid', out);
    expect(Number.isFinite(out.coverage)).toBe(true);
    expect(Number.isFinite(out.density)).toBe(true);
    expect(Number.isFinite(out.erosion)).toBe(true);
    expect(Number.isFinite(out.darkening)).toBe(true);
    expect(Number.isFinite(out.silverLiningIntensity)).toBe(true);
    expect(out.octaveCount).toBe(2);
  });
});

describe('cinematicAtmosphereAndStormEngine — Single-Pass AgX/ACES Final Calibration', () => {
  it('never enables tone mapping on both renderer and PostProcessing simultaneously', () => {
    const out = createFinalToneMappingCalibrationOut();
    const tiers = ['low', 'medium', 'high'] as const;
    const booleans = [false, true] as const;

    for (const tier of tiers) {
      for (const pp of booleans) {
        for (const agx of booleans) {
          resolveFinalToneMappingCalibration(tier, pp, agx, 0.4, 0.6, out);
          const bothActive = out.rendererMode !== 'none' && out.postProcessingMode !== 'none';
          const bothOff = out.rendererMode === 'none' && out.postProcessingMode === 'none';
          expect(bothActive).toBe(false);
          expect(bothOff).toBe(false);
          expect(Number.isFinite(out.exposure)).toBe(true);
          expect(Number.isFinite(out.bloomIntensity)).toBe(true);
          expect(Number.isFinite(out.bloomThreshold)).toBe(true);
        }
      }
    }
  });

  it('uses AgX on high tier when supported, falls back safely to ACESFilmic otherwise, and avoids daytime blowout', () => {
    const out = createFinalToneMappingCalibrationOut();

    // High tier + AgX supported + PostProcessing active
    resolveFinalToneMappingCalibration('high', true, true, 0, 0, out);
    expect(out.rendererMode).toBe('none');
    expect(out.postProcessingMode).toBe('agx');
    const dayBloom = out.bloomIntensity;
    const dayThreshold = out.bloomThreshold;

    // Fallback to ACESFilmic when AgX is unsupported
    resolveFinalToneMappingCalibration('high', true, false, 0, 0, out);
    expect(out.rendererMode).toBe('none');
    expect(out.postProcessingMode).toBe('aces_filmic');

    // Low tier always sticks with ACESFilmic on renderer when PP is off
    resolveFinalToneMappingCalibration('low', false, true, 0, 0, out);
    expect(out.rendererMode).toBe('aces_filmic');
    expect(out.postProcessingMode).toBe('none');

    // Sunset & Night expand bloom gently with lower threshold than daylight
    resolveFinalToneMappingCalibration('high', true, true, 0.9, 0.2, out);
    expect(out.bloomIntensity).toBeGreaterThan(dayBloom);
    expect(out.bloomThreshold).toBeLessThan(dayThreshold);

    // Sync with stylizedWaterShader helpers
    expect(supportsAgxToneMapping()).toBe(true);
    expect(resolveRendererToneMappingMode(true, { preferAgx: true })).toBe(THREE.NoToneMapping);
    expect(resolveRendererToneMappingMode(false)).toBe(THREE.ACESFilmicToneMapping);
    expect(resolveRendererToneMappingMode(false, { preferAgx: true })).toBe(
      (THREE as { AgXToneMapping: THREE.ToneMapping }).AgXToneMapping,
    );

    const agxDayExp = computeCinematicExposure({ rawNight: 0, twilightPeak: 0, preferAgx: true });
    const acesDayExp = computeCinematicExposure({ rawNight: 0, twilightPeak: 0, preferAgx: false });
    expect(agxDayExp).toBeGreaterThan(acesDayExp);
    expect(agxDayExp).toBeLessThanOrEqual(1.32);
  });
});
