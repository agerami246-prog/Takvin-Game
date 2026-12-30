import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  buildWaterShoreDepthTexture,
  clampFinite,
  computeAtmosphericFogBoundsInPlace,
  computeCinematicExposure,
  createStylizedWaterShaderMaterial,
  disposeStylizedWaterMaterial,
  normalizeWaterQualityTier,
  resolveStylizedWaterPalette,
  shouldEnablePostProcessing,
  shouldUseStylizedWaterShader,
  updateStylizedWaterUniforms,
  type AtmosphericFogBounds,
} from '../stylizedWaterShader';

function assertColorFinite(color: THREE.Color): void {
  expect(Number.isFinite(color.r)).toBe(true);
  expect(Number.isFinite(color.g)).toBe(true);
  expect(Number.isFinite(color.b)).toBe(true);
  expect(color.r).toBeGreaterThanOrEqual(0);
  expect(color.g).toBeGreaterThanOrEqual(0);
  expect(color.b).toBeGreaterThanOrEqual(0);
}

describe('stylizedWaterShader', () => {
  it('creates valid WebGL ShaderMaterial & finite uniforms across low, medium, and high tiers', () => {
    const tiers = ['low', 'medium', 'high'] as const;

    for (const tier of tiers) {
      const mat = createStylizedWaterShaderMaterial({
        quality: tier,
        oceanColor: '#2d6e8e',
        biomeTheme: 'balanced',
        isIranShahr: false,
        worldSize: 2400,
        nightIntensity: 0.25,
        opacity: 0.72,
      });

      expect(mat).toBeInstanceOf(THREE.ShaderMaterial);
      expect(mat.userData.stylizedWater).toBe(true);
      expect(mat.userData.waterQualityTier).toBe(tier);
      expect(mat.transparent).toBe(true);
      expect(mat.depthWrite).toBe(false);
      expect(mat.vertexShader).toContain('gl_Position');
      expect(mat.fragmentShader).toContain('gl_FragColor');
      expect(mat.fragmentShader).toContain(
        tier === 'low'
          ? 'WATER_TIER_LOW'
          : tier === 'medium'
            ? 'WATER_TIER_MEDIUM'
            : 'WATER_TIER_HIGH',
      );

      // Finite uniform assertions
      expect(Number.isFinite(mat.uniforms.uTime.value)).toBe(true);
      expect(Number.isFinite(mat.uniforms.uNight.value)).toBe(true);
      expect(Number.isFinite(mat.uniforms.uTwilight.value)).toBe(true);
      expect(Number.isFinite(mat.uniforms.uOpacity.value)).toBe(true);
      expect(Number.isFinite(mat.uniforms.uSheen.value)).toBe(true);
      expect(Number.isFinite(mat.uniforms.uFogNear.value)).toBe(true);
      expect(Number.isFinite(mat.uniforms.uFogFar.value)).toBe(true);
      expect(mat.uniforms.uFogFar.value).toBeGreaterThan(mat.uniforms.uFogNear.value);

      assertColorFinite(mat.uniforms.uDeepColor.value);
      assertColorFinite(mat.uniforms.uShallowColor.value);
      assertColorFinite(mat.uniforms.uFoamColor.value);
      assertColorFinite(mat.uniforms.uSkyReflectColor.value);
      assertColorFinite(mat.uniforms.uGlintColor.value);
      assertColorFinite(mat.uniforms.uFogColor.value);

      expect(Number.isFinite(mat.uniforms.uSunDir.value.x)).toBe(true);
      expect(Number.isFinite(mat.uniforms.uSunDir.value.y)).toBe(true);
      expect(Number.isFinite(mat.uniforms.uSunDir.value.z)).toBe(true);

      // Must NOT dispose shared 1x1 fallback map
      const fallbackTex = mat.uniforms.uShoreMap.value;
      const disposeSpy = vi.spyOn(fallbackTex!, 'dispose');
      disposeStylizedWaterMaterial(mat, null);
      expect(disposeSpy).not.toHaveBeenCalled();
      disposeSpy.mockRestore();
    }
  });

  it('resolves distinct turquoise-lapis palette for Iran-Shahr and adapts cleanly from day to night', () => {
    const iranDay = resolveStylizedWaterPalette({
      oceanColor: '#1298a8',
      isIranShahr: true,
      nightIntensity: 0,
    });
    const iranNight = resolveStylizedWaterPalette({
      oceanColor: '#1298a8',
      isIranShahr: true,
      nightIntensity: 1,
    });
    const defaultDay = resolveStylizedWaterPalette({
      oceanColor: '#2d6e8e',
      isIranShahr: false,
      nightIntensity: 0,
    });

    expect(iranDay.sheenIntensity).toBeGreaterThan(defaultDay.sheenIntensity);
    expect(iranDay.shallowColorHex).not.toBe(defaultDay.shallowColorHex);
    expect(iranDay.deepColorHex).not.toBe(iranNight.deepColorHex);
    expect(iranDay.skyReflectHex).not.toBe(iranNight.skyReflectHex);
  });

  it('sanitizes non-finite, negative, and malformed inputs without producing NaN', () => {
    expect(clampFinite(Number.NaN, 0, 1, 0.5)).toBe(0.5);
    expect(clampFinite(Number.POSITIVE_INFINITY, 0, 1, 0.5)).toBe(0.5);
    expect(clampFinite(-42, 0, 1, 0.5)).toBe(0);
    expect(clampFinite(99, 0, 1, 0.5)).toBe(1);
    expect(normalizeWaterQualityTier('invalid')).toBe('medium');

    const mat = createStylizedWaterShaderMaterial({
      quality: 'high',
      oceanColor: 'not-a-hex-color',
      fogColor: '',
      nightIntensity: Number.NaN,
      opacity: -5,
      worldSize: Number.POSITIVE_INFINITY,
      fogNear: Number.NaN,
      fogFar: 5,
    });

    expect(Number.isFinite(mat.uniforms.uNight.value)).toBe(true);
    expect(mat.uniforms.uOpacity.value).toBeGreaterThanOrEqual(0.15);
    expect(mat.uniforms.uFogFar.value).toBeGreaterThan(mat.uniforms.uFogNear.value);
    assertColorFinite(mat.uniforms.uDeepColor.value);
    assertColorFinite(mat.uniforms.uFogColor.value);

    updateStylizedWaterUniforms(mat, {
      elapsedSeconds: Number.NaN,
      nightIntensity: Number.POSITIVE_INFINITY,
      twilightPeak: -1,
      opacity: Number.NaN,
      sunDirX: Number.NaN,
      sunDirY: 0,
      sunDirZ: Number.NEGATIVE_INFINITY,
      fogNear: -100,
      fogFar: -50,
    });

    expect(Number.isFinite(mat.uniforms.uTime.value)).toBe(true);
    expect(Number.isFinite(mat.uniforms.uNight.value)).toBe(true);
    expect(Number.isFinite(mat.uniforms.uTwilight.value)).toBe(true);
    expect(Number.isFinite(mat.uniforms.uSunDir.value.x)).toBe(true);
    expect(Number.isFinite(mat.uniforms.uSunDir.value.y)).toBe(true);
    expect(Number.isFinite(mat.uniforms.uSunDir.value.z)).toBe(true);
    expect(mat.uniforms.uFogFar.value).toBeGreaterThan(mat.uniforms.uFogNear.value);

    disposeStylizedWaterMaterial(mat);
  });

  it('freezes uTime when reducedMotion is true and mutates uniforms in-place (zero allocation)', () => {
    const mat = createStylizedWaterShaderMaterial({ quality: 'high' });

    const deepRef = mat.uniforms.uDeepColor.value;
    const shallowRef = mat.uniforms.uShallowColor.value;
    const skyRef = mat.uniforms.uSkyReflectColor.value;
    const glintRef = mat.uniforms.uGlintColor.value;
    const fogRef = mat.uniforms.uFogColor.value;
    const sunDirRef = mat.uniforms.uSunDir.value;

    const sunColor = new THREE.Color('#fff1c2');
    const fogColor = new THREE.Color('#8ec5e8');
    const deepColor = new THREE.Color('#092944');
    const shallowColor = new THREE.Color('#20c9c6');
    const skyColor = new THREE.Color('#7be0f0');

    // Normal motion advances uTime
    updateStylizedWaterUniforms(mat, {
      elapsedSeconds: 4.5,
      reducedMotion: false,
      nightIntensity: 0.3,
      twilightPeak: 0.4,
      opacity: 0.78,
      sunDirX: 120,
      sunDirY: 80,
      sunDirZ: 60,
      sunColor,
      deepColor,
      shallowColor,
      skyReflectColor: skyColor,
      fogColor,
      fogNear: 450,
      fogFar: 1750,
    });
    expect(mat.uniforms.uTime.value).toBeCloseTo(4.5, 5);

    // Reduced motion MUST freeze uTime
    updateStylizedWaterUniforms(mat, {
      elapsedSeconds: 19.25,
      reducedMotion: true,
      nightIntensity: 0.8,
    });
    expect(mat.uniforms.uTime.value).toBeCloseTo(4.5, 5);
    expect(mat.uniforms.uNight.value).toBeCloseTo(0.8, 5);

    // Object identity preserved -> zero allocations
    expect(mat.uniforms.uDeepColor.value).toBe(deepRef);
    expect(mat.uniforms.uShallowColor.value).toBe(shallowRef);
    expect(mat.uniforms.uSkyReflectColor.value).toBe(skyRef);
    expect(mat.uniforms.uGlintColor.value).toBe(glintRef);
    expect(mat.uniforms.uFogColor.value).toBe(fogRef);
    expect(mat.uniforms.uSunDir.value).toBe(sunDirRef);

    disposeStylizedWaterMaterial(mat);
  });

  it('builds shoreline depth/foam DataTexture and disposes owned texture cleanly', () => {
    const tex = buildWaterShoreDepthTexture(
      (x, z) => (Math.hypot(x, z) < 300 ? 6 : -24),
      { worldSize: 2400, waterLevel: -8.5, resolution: 64 },
    );

    expect(tex).toBeInstanceOf(THREE.DataTexture);
    expect(tex!.image.width).toBe(64);
    expect(tex!.image.height).toBe(64);
    expect(tex!.userData.sharedResource).toBeUndefined();

    const mat = createStylizedWaterShaderMaterial({
      quality: 'medium',
      shoreMap: tex,
    });
    expect(mat.uniforms.uHasShoreMap.value).toBe(1);
    expect(mat.uniforms.uShoreMap.value).toBe(tex);

    const texDisposeSpy = vi.spyOn(tex!, 'dispose');
    const matDisposeSpy = vi.spyOn(mat, 'dispose');
    disposeStylizedWaterMaterial(mat, tex);
    expect(texDisposeSpy).toHaveBeenCalledTimes(1);
    expect(matDisposeSpy).toHaveBeenCalledTimes(1);
  });

  it('keeps stylized water off in Hell mode so lava shader/texture stays intact', () => {
    expect(shouldUseStylizedWaterShader({ isHellMode: true, graphicsQuality: 'high' })).toBe(false);
    expect(shouldUseStylizedWaterShader({ isHellMode: false, graphicsQuality: 'low' })).toBe(true);
    expect(shouldUseStylizedWaterShader({ isHellMode: false, graphicsQuality: 'high' })).toBe(true);
  });

  it('guards lazy post-processing strictly to high quality outside Auto-Lite, reducedMotion, modals, ultra_cool, and software WebGL', () => {
    const base = {
      graphicsQuality: 'high' as const,
      isAutoLite: false,
      isLowSafeMode: false,
      thermalPresetId: 'high_quality' as const,
      reducedMotion: false,
      isModalOverlayOpen: false,
      isSoftwareWebGL: false,
      isContextLost: false,
    };

    expect(shouldEnablePostProcessing(base)).toBe(true);
    expect(shouldEnablePostProcessing({ ...base, thermalPresetId: 'balanced' })).toBe(true);
    expect(shouldEnablePostProcessing({ ...base, graphicsQuality: 'medium' })).toBe(false);
    expect(shouldEnablePostProcessing({ ...base, graphicsQuality: 'low' })).toBe(false);
    expect(shouldEnablePostProcessing({ ...base, isAutoLite: true })).toBe(false);
    expect(shouldEnablePostProcessing({ ...base, isLowSafeMode: true })).toBe(false);
    expect(shouldEnablePostProcessing({ ...base, thermalPresetId: 'ultra_cool' })).toBe(false);
    expect(shouldEnablePostProcessing({ ...base, reducedMotion: true })).toBe(false);
    expect(shouldEnablePostProcessing({ ...base, isModalOverlayOpen: true })).toBe(false);
    expect(shouldEnablePostProcessing({ ...base, isSoftwareWebGL: true })).toBe(false);
    expect(shouldEnablePostProcessing({ ...base, isContextLost: true })).toBe(false);
  });

  it('computes balanced ACESFilmic exposure and in-place atmospheric fog bounds', () => {
    const dayExp = computeCinematicExposure({ rawNight: 0, twilightPeak: 0 });
    const sunsetExp = computeCinematicExposure({ rawNight: 0.1, twilightPeak: 0.9 });
    const nightExp = computeCinematicExposure({ rawNight: 1, twilightPeak: 0 });
    const hellExp = computeCinematicExposure({ isHellMode: true });
    const waterExp = computeCinematicExposure({ isUnderwater: true });

    expect(dayExp).toBeGreaterThanOrEqual(0.95);
    expect(dayExp).toBeLessThanOrEqual(1.1);
    expect(sunsetExp).toBeGreaterThan(dayExp);
    expect(nightExp).toBeGreaterThan(dayExp);
    expect(nightExp).toBeLessThanOrEqual(1.32);
    expect(Number.isFinite(hellExp)).toBe(true);
    expect(Number.isFinite(waterExp)).toBe(true);

    const out: AtmosphericFogBounds = { near: 0, far: 0 };
    const ref = computeAtmosphericFogBoundsInPlace(
      { zoomFogFactor: 0, rawNight: 0, twilightPeak: 0 },
      out,
    );
    expect(ref).toBe(out);
    expect(out.near).toBeCloseTo(420, 2);
    expect(out.far).toBeCloseTo(1680, 2);

    const dayNear = out.near;
    computeAtmosphericFogBoundsInPlace(
      { zoomFogFactor: 0, rawNight: 1, twilightPeak: 0 },
      out,
    );
    expect(out.near).toBeLessThan(dayNear);

    computeAtmosphericFogBoundsInPlace({ isCameraUnderwater: true }, out);
    expect(out.near).toBe(26);
    expect(out.far).toBe(360);

    computeAtmosphericFogBoundsInPlace({ isOrbitalSpace: true }, out);
    expect(out.near).toBe(4200);
    expect(out.far).toBe(9600);
  });

  it('keeps matching vertex and fragment float precision across all water tiers to avoid WebGL link errors', () => {
    for (const quality of ['low', 'medium', 'high'] as const) {
      const mat = createStylizedWaterShaderMaterial({ quality });
      const vPrec = mat.vertexShader.match(/precision\s+(lowp|mediump|highp)\s+float\s*;/);
      const fPrec = mat.fragmentShader.match(/precision\s+(lowp|mediump|highp)\s+float\s*;/);
      expect(fPrec?.[1] ?? 'default').toBe(vPrec?.[1] ?? 'default');
      disposeStylizedWaterMaterial(mat);
    }
  });
});
