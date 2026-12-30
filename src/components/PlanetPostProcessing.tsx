/**
 * Lazy-loaded lightweight High-Tier Post-Processing Pipeline for `Planet3D`.
 *
 * Uses `postprocessing@6.39.6` directly (EffectComposer + RenderPass + single merged EffectPass)
 * to stay ultra-lightweight, strictly code-split into its own async chunk, and fully
 * compatible with `frameloop="never"` + custom frame pacing (`advance`).
 *
 * Effects (merged into ONE EffectPass):
 * - Volumetric Sun God Rays (`GodRaysEffect`, strictly gated to daylight/golden hour)
 * - Selective HDR Mipmap Bloom (luminanceThreshold: 0.90, intensity: 0.38)
 * - Ultra-subtle cinematic Vignette (offset: 0.34, darkness: 0.34)
 * - ACES Filmic Tone Mapping (preserves color fidelity inside HalfFloatType composer)
 *
 * Deterministic `.dispose()` cleanup on unmount + safe WebGL context loss handling.
 */
import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  BlendFunction,
  BloomEffect,
  EffectComposer,
  EffectPass,
  GodRaysEffect,
  KernelSize,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';

import type { GodRaysRuntimeRef } from '../utils/stylizedMeadowAndCloudShadowEngine';
import type { AtmosphereRuntimeCalibrationRef } from '../utils/cinematicAtmosphereAndStormEngine';
import {
  computeCinematicExposure,
  resolveRendererToneMappingMode,
} from '../utils/stylizedWaterShader';
export { computeGodRaysExposure, type GodRaysExposureInput, type GodRaysRuntimeRef } from '../utils/stylizedMeadowAndCloudShadowEngine';

export interface PlanetPostProcessingProps {
  /** Whether the scene is in active gameplay mode with a healthy GPU context. */
  enabled?: boolean;
  /** Selective bloom intensity (clamped gently between 0.20 and 0.55). */
  bloomIntensity?: number;
  /** High threshold so only glowing braziers, mana crystals, night windows, and water glints bloom. */
  luminanceThreshold?: number;
  /** Fallback exposure restored onto `gl.toneMappingExposure` when post-processing disables/unmounts. */
  fallbackExposure?: number;
  /** Prefer AgX tone mapping when supported by `postprocessing` (safe fallback to ACES_FILMIC). */
  preferAgx?: boolean;
  /** Mutable zero-allocation sun world position & exposure ref updated by VillageScene useFrame. */
  godRaysRuntimeRef?: React.MutableRefObject<GodRaysRuntimeRef>;
  /** Mutable zero-allocation bloom/threshold calibration ref updated by VillageScene useFrame. */
  atmosphereRuntimeRef?: React.MutableRefObject<AtmosphereRuntimeCalibrationRef>;
}

interface ComposerBundle {
  composer: EffectComposer;
  renderPass: RenderPass;
  effectPass: EffectPass;
  bloomEffect: BloomEffect;
  vignetteEffect: VignetteEffect;
  toneMappingEffect: ToneMappingEffect;
  godRaysEffect: GodRaysEffect | null;
  sunProxyMesh: THREE.Mesh | null;
  sunProxyGeo: THREE.BufferGeometry | null;
  sunProxyMat: THREE.MeshBasicMaterial | null;
}

function clampNum(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function disposeBundle(bundle: ComposerBundle | null, scene?: THREE.Scene): void {
  if (!bundle) return;
  if (bundle.sunProxyMesh && scene) {
    try {
      scene.remove(bundle.sunProxyMesh);
    } catch {
      // Ignore removal errors during unmount
    }
  }
  const disposables: Array<{ dispose?: () => void } | null> = [
    bundle.effectPass,
    bundle.renderPass,
    bundle.godRaysEffect,
    bundle.bloomEffect,
    bundle.vignetteEffect,
    bundle.toneMappingEffect,
    bundle.sunProxyGeo,
    bundle.sunProxyMat,
    bundle.composer,
  ];
  for (let i = 0; i < disposables.length; i += 1) {
    try {
      disposables[i]?.dispose?.();
    } catch {
      // Ignore disposal errors during context loss teardown
    }
  }
}

const PlanetPostProcessing: React.FC<PlanetPostProcessingProps> = ({
  enabled = true,
  bloomIntensity = 0.38,
  luminanceThreshold = 0.9,
  fallbackExposure,
  preferAgx = true,
  godRaysRuntimeRef,
  atmosphereRuntimeRef,
}) => {
  const { gl, scene, camera, size } = useThree();
  const bundleRef = useRef<ComposerBundle | null>(null);
  const isContextLostRef = useRef(false);
  const widthRef = useRef(size.width);
  const heightRef = useRef(size.height);
  const lastColorHexRef = useRef<string>('#fde68a');
  const fallbackExposureRef = useRef<number>(
    Number.isFinite(fallbackExposure)
      ? clampNum(fallbackExposure as number, 0.9, 1.32, 1.05)
      : computeCinematicExposure({}),
  );
  fallbackExposureRef.current = Number.isFinite(fallbackExposure)
    ? clampNum(fallbackExposure as number, 0.9, 1.32, 1.05)
    : computeCinematicExposure({});

  useEffect(() => {
    const restoreRendererToneMapping = () => {
      gl.toneMapping = resolveRendererToneMappingMode(false, { preferAgx });
      gl.toneMappingExposure = fallbackExposureRef.current;
    };

    if (!enabled) {
      disposeBundle(bundleRef.current, scene);
      bundleRef.current = null;
      restoreRendererToneMapping();
      return;
    }

    // Per pmndrs/postprocessing standard: disable renderer toneMapping while
    // ToneMappingEffect (AGX / ACES_FILMIC) executes at the end of EffectComposer.
    gl.toneMapping = resolveRendererToneMappingMode(true);

    const canvas = gl.domElement;
    const handleContextLost = () => {
      isContextLostRef.current = true;
    };
    const handleContextRestored = () => {
      isContextLostRef.current = false;
      if (bundleRef.current) {
        bundleRef.current.composer.setSize(widthRef.current, heightRef.current, false);
      }
    };

    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    const ctx = gl.getContext?.();
    if (ctx && typeof ctx.isContextLost === 'function' && ctx.isContextLost()) {
      isContextLostRef.current = true;
    }

    const safeThreshold = clampNum(luminanceThreshold, 0.88, 1.5, 0.9);
    const safeIntensity = clampNum(bloomIntensity, 0.15, 0.55, 0.38);

    const composer = new EffectComposer(gl, {
      depthBuffer: true,
      stencilBuffer: false,
      multisampling: 0,
      frameBufferType: THREE.HalfFloatType,
    });

    const renderPass = new RenderPass(scene, camera);

    // Lightweight transparent non-depth-writing sun proxy required by `postprocessing` GodRaysEffect
    let sunProxyGeo: THREE.BufferGeometry | null = null;
    let sunProxyMat: THREE.MeshBasicMaterial | null = null;
    let sunProxyMesh: THREE.Mesh | null = null;
    let godRaysEffect: GodRaysEffect | null = null;

    if (godRaysRuntimeRef) {
      sunProxyGeo = new THREE.SphereGeometry(56, 12, 12);
      sunProxyMat = new THREE.MeshBasicMaterial({
        color: '#fde68a',
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        fog: false,
      });
      sunProxyMesh = new THREE.Mesh(sunProxyGeo, sunProxyMat);
      sunProxyMesh.name = 'takvin_god_rays_sun_proxy';
      sunProxyMesh.frustumCulled = false;
      sunProxyMesh.visible = false;
      sunProxyMesh.position.set(
        godRaysRuntimeRef.current.sunWorldX,
        godRaysRuntimeRef.current.sunWorldY,
        godRaysRuntimeRef.current.sunWorldZ,
      );
      scene.add(sunProxyMesh);

      godRaysEffect = new GodRaysEffect(camera, sunProxyMesh, {
        blendFunction: BlendFunction.SCREEN,
        samples: 36,
        density: 0.92,
        decay: 0.91,
        weight: 0.28,
        exposure: 0,
        clampMax: 0.72,
        resolutionScale: 0.45,
        kernelSize: KernelSize.SMALL,
        blur: true,
      });
    }

    const bloomEffect = new BloomEffect({
      mipmapBlur: true,
      luminanceThreshold: safeThreshold,
      luminanceSmoothing: 0.08,
      intensity: safeIntensity,
      radius: 0.55,
      levels: 5,
    });
    const vignetteEffect = new VignetteEffect({
      offset: 0.34,
      darkness: 0.34,
    });
    const agxMode = (ToneMappingMode as { AGX?: ToneMappingMode }).AGX;
    const resolvedToneMappingMode =
      preferAgx && typeof agxMode === 'number' ? agxMode : ToneMappingMode.ACES_FILMIC;
    const toneMappingEffect = new ToneMappingEffect({
      mode: resolvedToneMappingMode,
    });

    const effectPass = godRaysEffect
      ? new EffectPass(camera, godRaysEffect, bloomEffect, vignetteEffect, toneMappingEffect)
      : new EffectPass(camera, bloomEffect, vignetteEffect, toneMappingEffect);

    composer.addPass(renderPass);
    composer.addPass(effectPass);
    composer.setSize(Math.max(1, size.width), Math.max(1, size.height), false);

    const bundle: ComposerBundle = {
      composer,
      renderPass,
      effectPass,
      bloomEffect,
      vignetteEffect,
      toneMappingEffect,
      godRaysEffect,
      sunProxyMesh,
      sunProxyGeo,
      sunProxyMat,
    };
    bundleRef.current = bundle;

    return () => {
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      if (bundleRef.current === bundle) {
        bundleRef.current = null;
      }
      disposeBundle(bundle, scene);
      restoreRendererToneMapping();
    };
    // Intentionally rebuild composer only when renderer, scene, camera, enabled, or AgX mode flips
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, gl, scene, camera, preferAgx]);

  // Keep bloom parameters in sync without rebuilding composer or render targets
  useEffect(() => {
    const bundle = bundleRef.current;
    if (!bundle) return;
    bundle.bloomEffect.intensity = clampNum(bloomIntensity, 0.15, 0.55, 0.38);
    bundle.bloomEffect.luminanceMaterial.threshold = clampNum(luminanceThreshold, 0.88, 1.5, 0.9);
  }, [bloomIntensity, luminanceThreshold]);

  // Sync composer buffer size smoothly on viewport resize
  useEffect(() => {
    widthRef.current = Math.max(1, size.width);
    heightRef.current = Math.max(1, size.height);
    if (bundleRef.current && !isContextLostRef.current) {
      bundleRef.current.composer.setSize(widthRef.current, heightRef.current, false);
    }
  }, [size.width, size.height]);

  // Take over final render pass with zero per-frame allocations
  useFrame((_state, delta) => {
    const bundle = bundleRef.current;
    if (!enabled || !bundle || isContextLostRef.current) return;
    const ctx = gl.getContext?.();
    if (ctx && typeof ctx.isContextLost === 'function' && ctx.isContextLost()) {
      isContextLostRef.current = true;
      return;
    }

    if (bundle.godRaysEffect && bundle.sunProxyMesh && godRaysRuntimeRef) {
      const gr = godRaysRuntimeRef.current;
      const safeExp = clampNum(gr.exposure, 0, 0.36, 0);
      const showRays = gr.visible && safeExp > 0.005;
      bundle.sunProxyMesh.visible = showRays;
      bundle.godRaysEffect.godRaysMaterial.exposure = showRays ? safeExp : 0;
      if (showRays) {
        bundle.sunProxyMesh.position.set(
          Number.isFinite(gr.sunWorldX) ? gr.sunWorldX : 800,
          Number.isFinite(gr.sunWorldY) ? gr.sunWorldY : 520,
          Number.isFinite(gr.sunWorldZ) ? gr.sunWorldZ : -280,
        );
        if (bundle.sunProxyMat && gr.colorHex && gr.colorHex !== lastColorHexRef.current) {
          lastColorHexRef.current = gr.colorHex;
          bundle.sunProxyMat.color.set(gr.colorHex);
        }
      }
    }

    if (atmosphereRuntimeRef) {
      const atm = atmosphereRuntimeRef.current;
      const targetIntensity = clampNum(atm.bloomIntensity, 0.18, 0.55, 0.38);
      const targetThreshold = clampNum(atm.bloomThreshold, 0.88, 1.25, 0.92);
      if (Math.abs(bundle.bloomEffect.intensity - targetIntensity) > 0.002) {
        bundle.bloomEffect.intensity = targetIntensity;
      }
      if (Math.abs(bundle.bloomEffect.luminanceMaterial.threshold - targetThreshold) > 0.002) {
        bundle.bloomEffect.luminanceMaterial.threshold = targetThreshold;
      }
    }

    const safeDelta = Number.isFinite(delta) ? Math.min(0.1, Math.max(0, delta)) : 0.016;
    bundle.composer.render(safeDelta);
  }, 1);

  return null;
};

export default PlanetPostProcessing;
