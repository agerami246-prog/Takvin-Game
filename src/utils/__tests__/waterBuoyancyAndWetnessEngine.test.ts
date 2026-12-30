import { describe, expect, it } from 'vitest';
import {
  GERSTNER_MAX_BUOYANCY_ANGLE_RAD,
  GERSTNER_WAVE_PARAMS,
  STATIC_BATCH_WEATHER_CACHE_KEY,
  SURFACE_SNOW_NORMAL_MIN,
  SURFACE_WET_MIN_ROUGHNESS,
  buildGerstnerWavesVertexGlsl,
  computeBuoyancyPoseInPlace,
  computeSurfaceWeatherResponse,
  createBuoyancyPoseOut,
  createGerstnerWaveSampleOut,
  createSharedWeatherSurfaceUniforms,
  createSurfaceWeatherResponseOut,
  evaluateGerstnerWaveAtInPlace,
  patchWeatherSurfaceIntoShader,
  resolveGerstnerWaveCount,
  updateSharedWeatherSurfaceUniforms,
} from '../waterBuoyancyAndWetnessEngine';
import {
  WATER_MAX_FOAM_ALPHA,
  WATER_MAX_OPEN_ALPHA,
  createAdaptiveWaterPlaneGeometry,
  createStylizedWaterShaderMaterial,
  disposeStylizedWaterMaterial,
  updateStylizedWaterUniforms,
} from '../stylizedWaterShader';
import {
  UNDERWATER_TOP_SURFACE_MARGIN,
  evaluateUnderwaterCityVisibility,
} from '../worldWaterBehaviorHelpers';

describe('waterBuoyancyAndWetnessEngine', () => {
  it('freezes 4 Gerstner waves and resolves wave count accurately by quality/thermal tier', () => {
    expect(Object.isFrozen(GERSTNER_WAVE_PARAMS)).toBe(true);
    expect(GERSTNER_WAVE_PARAMS.length).toBe(4);
    for (const wave of GERSTNER_WAVE_PARAMS) {
      expect(Object.isFrozen(wave)).toBe(true);
      const len = Math.hypot(wave.dirX, wave.dirZ);
      expect(len).toBeCloseTo(1, 5);
      expect(wave.wavelength).toBeGreaterThan(0);
      expect(wave.amplitude).toBeGreaterThan(0);
      expect(wave.speed).toBeGreaterThan(0);
    }

    expect(resolveGerstnerWaveCount('low', false, null)).toBe(2);
    expect(resolveGerstnerWaveCount('high', true, null)).toBe(2);
    expect(resolveGerstnerWaveCount('high', false, 'hot')).toBe(2);
    expect(resolveGerstnerWaveCount('medium', false, null)).toBe(3);
    expect(resolveGerstnerWaveCount('high', false, 'cool')).toBe(4);
  });

  it('evaluates finite, unit-normal, deterministic Gerstner waves in-place and respects calm underwater clearance', () => {
    const out = createGerstnerWaveSampleOut();
    const outRef = evaluateGerstnerWaveAtInPlace(42.5, -18.2, 3.7, 0.25, 4, out);
    expect(outRef).toBe(out);

    const out2 = createGerstnerWaveSampleOut();
    evaluateGerstnerWaveAtInPlace(42.5, -18.2, 3.7, 0.25, 4, out2);
    expect(out2).toEqual(out);

    // Sample a grid across calm & stormy seas
    let calmMaxAbsY = 0;
    let stormMaxAbsY = 0;
    let calmFoamSum = 0;
    let stormFoamSum = 0;
    let samples = 0;

    for (let ix = -10; ix <= 10; ix += 2) {
      for (let iz = -10; iz <= 10; iz += 2) {
        const x = ix * 17.3;
        const z = iz * 13.7;
        evaluateGerstnerWaveAtInPlace(x, z, 5.1, 0, 4, out);
        expect(Number.isFinite(out.dx)).toBe(true);
        expect(Number.isFinite(out.y)).toBe(true);
        expect(Number.isFinite(out.dz)).toBe(true);
        expect(Math.hypot(out.nx, out.ny, out.nz)).toBeCloseTo(1, 5);
        expect(out.ny).toBeGreaterThan(0);
        expect(out.foamFactor).toBeGreaterThanOrEqual(0);
        expect(out.foamFactor).toBeLessThanOrEqual(1);
        calmMaxAbsY = Math.max(calmMaxAbsY, Math.abs(out.y));
        calmFoamSum += out.foamFactor;

        evaluateGerstnerWaveAtInPlace(x, z, 5.1, 1, 4, out);
        expect(Math.hypot(out.nx, out.ny, out.nz)).toBeCloseTo(1, 5);
        expect(out.ny).toBeGreaterThan(0);
        expect(out.foamFactor).toBeGreaterThanOrEqual(0);
        expect(out.foamFactor).toBeLessThanOrEqual(1);
        stormMaxAbsY = Math.max(stormMaxAbsY, Math.abs(out.y));
        stormFoamSum += out.foamFactor;
        samples += 1;
      }
    }

    // Calm waves stay strictly within UnderwaterDomeCitadel3D surface clearance margin (0.35)
    expect(calmMaxAbsY).toBeLessThan(UNDERWATER_TOP_SURFACE_MARGIN);
    expect(stormMaxAbsY).toBeGreaterThan(calmMaxAbsY * 1.8);
    expect(stormFoamSum / samples).toBeGreaterThan(calmFoamSum / samples);
  });

  it('sanitizes NaN, Infinity, and out-of-range inputs in Gerstner wave evaluation', () => {
    const out = createGerstnerWaveSampleOut();
    evaluateGerstnerWaveAtInPlace(
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      99,
      -5,
      out,
    );
    expect(Number.isFinite(out.dx)).toBe(true);
    expect(Number.isFinite(out.y)).toBe(true);
    expect(Number.isFinite(out.dz)).toBe(true);
    expect(Math.hypot(out.nx, out.ny, out.nz)).toBeCloseTo(1, 5);
    expect(out.ny).toBeGreaterThan(0);
    expect(out.foamFactor).toBeGreaterThanOrEqual(0);
    expect(out.foamFactor).toBeLessThanOrEqual(1);
  });

  it('computes bounded 4-point buoyancy pose around waterLevel and freezes completely under reducedMotion', () => {
    const pose = createBuoyancyPoseOut();
    const waterLevel = -8.5;

    let maxCalmTilt = 0;
    let maxStormTilt = 0;
    for (let t = 0; t < 12; t += 0.7) {
      const ref = computeBuoyancyPoseInPlace(
        180,
        -95,
        waterLevel,
        t,
        0,
        3.5,
        1.6,
        pose,
        { headingRad: 0.65, waveCount: 4 },
      );
      expect(ref).toBe(pose);
      expect(Math.abs(pose.y - waterLevel)).toBeLessThan(UNDERWATER_TOP_SURFACE_MARGIN);
      expect(Math.abs(pose.pitch)).toBeLessThanOrEqual(GERSTNER_MAX_BUOYANCY_ANGLE_RAD);
      expect(Math.abs(pose.roll)).toBeLessThanOrEqual(GERSTNER_MAX_BUOYANCY_ANGLE_RAD);
      maxCalmTilt = Math.max(maxCalmTilt, Math.abs(pose.pitch) + Math.abs(pose.roll));

      computeBuoyancyPoseInPlace(
        180,
        -95,
        waterLevel,
        t,
        1,
        3.5,
        1.6,
        pose,
        { headingRad: 0.65, waveCount: 4 },
      );
      expect(Math.abs(pose.y - waterLevel)).toBeLessThan(1.2);
      expect(Math.abs(pose.pitch)).toBeLessThanOrEqual(GERSTNER_MAX_BUOYANCY_ANGLE_RAD);
      expect(Math.abs(pose.roll)).toBeLessThanOrEqual(GERSTNER_MAX_BUOYANCY_ANGLE_RAD);
      maxStormTilt = Math.max(maxStormTilt, Math.abs(pose.pitch) + Math.abs(pose.roll));
    }

    expect(maxStormTilt).toBeGreaterThan(maxCalmTilt * 1.5);

    // Reduced motion MUST lock boat flat at waterLevel
    computeBuoyancyPoseInPlace(
      180,
      -95,
      waterLevel,
      99.5,
      1,
      3.5,
      1.6,
      pose,
      { headingRad: 1.2, waveCount: 4, reducedMotion: true },
    );
    expect(pose.y).toBe(waterLevel);
    expect(pose.pitch).toBe(0);
    expect(pose.roll).toBe(0);
    expect(pose.foamFactor).toBe(0);

    // Non-finite inputs must stay safe
    computeBuoyancyPoseInPlace(
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NaN,
      Number.NaN,
      Number.NaN,
      -10,
      0,
      pose,
    );
    expect(Number.isFinite(pose.y)).toBe(true);
    expect(Number.isFinite(pose.pitch)).toBe(true);
    expect(Number.isFinite(pose.roll)).toBe(true);
  });

  it('computes physically grounded rain wetness darkening/roughness and upward-only snow accumulation', () => {
    const out = createSurfaceWeatherResponseOut();

    // Dry clear weather
    computeSurfaceWeatherResponse(0, 0, 1.0, 0.86, out);
    expect(out.albedoDarken).toBeCloseTo(1, 5);
    expect(out.wetRoughness).toBeCloseTo(0.86, 5);
    expect(out.snowCoverage).toBe(0);
    expect(out.rippleFactor).toBe(0);

    // Heavy rain on flat ground: darkens ~25-35%, drops roughness sharply toward 0.12
    computeSurfaceWeatherResponse(1, 0, 1.0, 0.88, out);
    expect(out.albedoDarken).toBeLessThanOrEqual(0.75);
    expect(out.albedoDarken).toBeGreaterThanOrEqual(0.65);
    expect(out.wetRoughness).toBeLessThan(0.25);
    expect(out.wetRoughness).toBeGreaterThanOrEqual(SURFACE_WET_MIN_ROUGHNESS * 0.8);
    expect(out.snowCoverage).toBe(0);
    expect(out.rippleFactor).toBeGreaterThan(0.9);

    // Heavy snow on horizontal roof/ground (normalY = 1.0)
    computeSurfaceWeatherResponse(0, 1, 1.0, 0.65, out);
    expect(out.snowCoverage).toBeCloseTo(1, 5);
    expect(out.wetRoughness).toBeGreaterThan(0.72);
    expect(out.rippleFactor).toBe(0);

    // Snow MUST NOT accumulate on vertical walls (normalY = 0.0) or steep cliffs (normalY = 0.5)
    computeSurfaceWeatherResponse(0, 1, 0.0, 0.82, out);
    expect(out.snowCoverage).toBe(0);
    computeSurfaceWeatherResponse(0, 1, SURFACE_SNOW_NORMAL_MIN - 0.05, 0.82, out);
    expect(out.snowCoverage).toBe(0);

    // Non-finite input guard
    computeSurfaceWeatherResponse(Number.NaN, Number.POSITIVE_INFINITY, Number.NaN, -5, out);
    expect(Number.isFinite(out.albedoDarken)).toBe(true);
    expect(Number.isFinite(out.wetRoughness)).toBe(true);
    expect(Number.isFinite(out.snowCoverage)).toBe(true);
  });

  it('updates shared weather surface uniforms with thermal/reducedMotion/hell guards and patches shaders idempotently', () => {
    const uniforms = createSharedWeatherSurfaceUniforms();

    updateSharedWeatherSurfaceUniforms(
      {
        rainWeight: 0.8,
        stormWeight: 0.9,
        snowWeight: 0,
        elapsedSeconds: 12.5,
        graphicsQuality: 'high',
        prefersReducedMotion: false,
      },
      uniforms,
    );
    expect(uniforms.uRainWetness.value).toBeCloseTo(0.8, 5);
    expect(uniforms.uWeatherTime.value).toBeCloseTo(12.5, 5);
    expect(uniforms.uRainRippleStrength.value).toBeGreaterThan(0.5);

    // Low/medium/hot disables raindrop ripples
    updateSharedWeatherSurfaceUniforms(
      {
        rainWeight: 1,
        stormWeight: 0,
        snowWeight: 0,
        elapsedSeconds: 14,
        graphicsQuality: 'medium',
      },
      uniforms,
    );
    expect(uniforms.uRainRippleStrength.value).toBe(0);

    // Reduced motion freezes weatherTime and disables ripples
    updateSharedWeatherSurfaceUniforms(
      {
        rainWeight: 1,
        snowWeight: 0,
        elapsedSeconds: 99,
        graphicsQuality: 'high',
        prefersReducedMotion: true,
      },
      uniforms,
    );
    expect(uniforms.uWeatherTime.value).toBeCloseTo(14, 5);
    expect(uniforms.uRainRippleStrength.value).toBe(0);

    // Hell mode resets wetness & snow strictly to 0
    updateSharedWeatherSurfaceUniforms(
      { rainWeight: 1, snowWeight: 1, isHellMode: true },
      uniforms,
    );
    expect(uniforms.uRainWetness.value).toBe(0);
    expect(uniforms.uSnowCover.value).toBe(0);
    expect(uniforms.uRainRippleStrength.value).toBe(0);

    // Idempotent shader patch
    const mockShader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n}',
      fragmentShader:
        '#include <common>\nvoid main() {\n#include <color_fragment>\n#include <roughnessmap_fragment>\n}',
    };
    patchWeatherSurfaceIntoShader(mockShader, uniforms, { includeRipples: false });
    const firstFragLen = mockShader.fragmentShader.length;
    patchWeatherSurfaceIntoShader(mockShader, uniforms, { includeRipples: false });
    expect(mockShader.fragmentShader.length).toBe(firstFragLen);
    expect(mockShader.uniforms.uRainWetness).toBe(uniforms.uRainWetness);
    expect(STATIC_BATCH_WEATHER_CACHE_KEY).toContain('takvin-static-weather');
  });

  it('preserves underwater dome visibility alpha caps, Gerstner vertex GLSL, and adaptive water geometry across tiers', () => {
    expect(WATER_MAX_OPEN_ALPHA).toBeLessThanOrEqual(0.55);
    expect(WATER_MAX_FOAM_ALPHA).toBeLessThanOrEqual(0.78);

    const visibility = evaluateUnderwaterCityVisibility({
      seabedY: -24,
      waterLevel: -8.5,
      domeRadius: 8,
      waterAlpha: WATER_MAX_OPEN_ALPHA,
      waterDepthWrite: false,
      horizonSkirtY: -13.1,
      horizonSkirtCoversBasin: false,
    });
    expect(visibility.valid).toBe(true);
    expect(visibility.visibleThroughWater).toBe(true);

    const glsl4 = buildGerstnerWavesVertexGlsl(4);
    expect(glsl4).toContain('evaluateGerstnerWaves');
    expect(glsl4).toContain('cross(tz, tx)');

    for (const tier of ['low', 'medium', 'high'] as const) {
      const mat = createStylizedWaterShaderMaterial({ quality: tier });
      expect(mat.transparent).toBe(true);
      expect(mat.depthWrite).toBe(false);
      expect(mat.vertexShader).toContain('evaluateGerstnerWaves');
      expect(mat.fragmentShader).toContain('uStormIntensity');
      expect(Number.isFinite(mat.uniforms.uStormIntensity.value)).toBe(true);

      updateStylizedWaterUniforms(mat, { stormIntensity: 0.75 });
      expect(mat.uniforms.uStormIntensity.value).toBeCloseTo(0.75, 5);
      updateStylizedWaterUniforms(mat, { stormIntensity: Number.NaN });
      expect(mat.uniforms.uStormIntensity.value).toBeCloseTo(0.75, 5);
      updateStylizedWaterUniforms(mat, { stormIntensity: 4 });
      expect(mat.uniforms.uStormIntensity.value).toBe(1);

      disposeStylizedWaterMaterial(mat);
    }

    const geo = createAdaptiveWaterPlaneGeometry(2400, 13200, 32);
    const pos = geo.getAttribute('position');
    let insideCount = 0;
    let maxCoord = 0;
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      expect(Number.isFinite(x)).toBe(true);
      expect(Number.isFinite(y)).toBe(true);
      maxCoord = Math.max(maxCoord, Math.abs(x), Math.abs(y));
      if (Math.abs(x) <= 1200.1 && Math.abs(y) <= 1200.1) {
        insideCount += 1;
      }
    }
    expect(maxCoord).toBeCloseTo(6600, 1);
    expect(insideCount / pos.count).toBeGreaterThan(0.5);
    geo.dispose();
  });
});
