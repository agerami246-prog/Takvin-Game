import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  createTerraformingGpuFrameSample,
  recordTerraformingGpuFrameInPlace,
  setTerraformingGpuBudgetPresetInPlace,
  type TerraformingGpuBudgetState,
} from '../utils/terraformingGpuBudgetEngine';
import {
  resolveEffectiveDpr,
  type ThermalProfileConfig,
} from '../utils/thermalPerformanceEngine';
import {
  stepAdaptiveMobileQualityInPlace,
  type AdaptiveMobileQualityState,
} from '../utils/adaptiveMobileQualityEngine';

export interface TerraformingGpuAuditor3DProps {
  readonly budgetState: TerraformingGpuBudgetState;
  readonly thermalProfile: ThermalProfileConfig;
  readonly activeLayerCount: number;
  readonly activePointLightCount: number;
  readonly prefersReducedMotion: boolean;
  readonly adaptiveQualityState?: AdaptiveMobileQualityState;
}

/**
 * Lightweight, 100% Zero-Allocation Three.js GPU & memory probe inside the terraforming Canvas.
 * Reads live WebGLRenderer.info counters in-place (zero React setState, zero per-frame allocations),
 * syncs renderer DPR/shadowMap with the active thermal preset or adaptive mobile quality engine,
 * and clears renderLists on unmount.
 */
export const TerraformingGpuAuditor3D: React.FC<TerraformingGpuAuditor3DProps> = ({
  budgetState,
  thermalProfile,
  activeLayerCount,
  activePointLightCount,
  prefersReducedMotion,
  adaptiveQualityState,
}) => {
  const { gl } = useThree();
  const sampleRef = useRef(createTerraformingGpuFrameSample());
  const activeLayerCountRef = useRef(activeLayerCount);
  const activePointLightCountRef = useRef(activePointLightCount);
  const prefersReducedMotionRef = useRef(prefersReducedMotion);

  activeLayerCountRef.current = activeLayerCount;
  activePointLightCountRef.current = activePointLightCount;
  prefersReducedMotionRef.current = prefersReducedMotion;

  // Sync WebGLRenderer pixel ratio & shadowMap dynamically when thermal profile or adaptive state changes
  useEffect(() => {
    const isAuto = adaptiveQualityState && adaptiveQualityState.mode === 'auto';
    const effectivePreset = isAuto ? adaptiveQualityState.currentTier : thermalProfile.presetId;
    setTerraformingGpuBudgetPresetInPlace(budgetState, effectivePreset);

    const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio : 1;
    const effectiveDpr = isAuto
      ? adaptiveQualityState.effectiveDpr
      : resolveEffectiveDpr(rawDpr, thermalProfile);

    if (typeof gl.setPixelRatio === 'function') {
      gl.setPixelRatio(effectiveDpr);
    }
    if (gl.shadowMap) {
      const nextShadows = isAuto
        ? adaptiveQualityState.enableShadows
        : thermalProfile.enableShadows;
      if (gl.shadowMap.enabled !== nextShadows) {
        gl.shadowMap.enabled = nextShadows;
        gl.shadowMap.needsUpdate = true;
      }
    }
  }, [adaptiveQualityState, budgetState, gl, thermalProfile]);

  // Deterministic WebGL render-list cleanup on unmount
  useEffect(() => {
    return () => {
      try {
        gl.renderLists?.dispose?.();
      } catch {
        // Ignore renderer cleanup errors if context was already lost
      }
    };
  }, [gl]);

  useFrame((_, delta) => {
    const info = gl.info;
    const sample = sampleRef.current;
    sample.drawCalls = info?.render?.calls ?? 0;
    sample.triangles = info?.render?.triangles ?? 0;
    sample.geometries = info?.memory?.geometries ?? 0;
    sample.textures = info?.memory?.textures ?? 0;
    sample.frameDeltaSec = delta;
    sample.activeLayerCount = activeLayerCountRef.current;
    sample.activePointLightCount = activePointLightCountRef.current;
    sample.prefersReducedMotion = prefersReducedMotionRef.current;

    recordTerraformingGpuFrameInPlace(budgetState, sample);

    if (adaptiveQualityState && !adaptiveQualityState.disposed) {
      const rawDpr = typeof window !== 'undefined' ? window.devicePixelRatio : 1;
      const changed = stepAdaptiveMobileQualityInPlace(
        adaptiveQualityState,
        delta,
        budgetState.status,
        rawDpr,
      );

      if (changed && adaptiveQualityState.mode === 'auto') {
        if (typeof gl.setPixelRatio === 'function') {
          gl.setPixelRatio(adaptiveQualityState.effectiveDpr);
        }
        if (gl.shadowMap && gl.shadowMap.enabled !== adaptiveQualityState.enableShadows) {
          gl.shadowMap.enabled = adaptiveQualityState.enableShadows;
          gl.shadowMap.needsUpdate = true;
        }
        budgetState.thermalPresetId = adaptiveQualityState.currentTier;
      }
    }
  });

  return <group name="terraforming_gpu_budget_auditor" visible={false} />;
};

export default TerraformingGpuAuditor3D;
